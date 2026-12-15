/**
 * Language server lifecycle on the Go and Java fixtures, counted in processes: the server
 * process tree under `openidea-server`, by kind (server, helper, debugger) and zombies.
 *
 * - Ten rounds: open the Go project, two of its files, close one (completion still works),
 *   switch the window to the Java project (same steps), close it. After each switch or close
 *   the previous project's servers are gone, none is duplicated and none is left a zombie.
 * - A project open in two windows shares one gopls: closing one window keeps it serving the other.
 * - Closing while the server imports the project, after it crashed, and while a debug session
 *   is paused leaves nothing behind.
 *
 * Writes every sample to `LSP_LIFECYCLE_LOG` (JSON lines) when set.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { get } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { Channel } from "@tauri-apps/api/core";
import { commands, type DocId, type InstallEvent, type Pos, type ServerInfo } from "@/bindings";
import { executeAction } from "@/platform/actions";
import { call, nextRequestId } from "@/platform/ipc";
import { closeProject, openProject, useProject } from "@/platform/project";
import { activate as activateDebugger } from "@/features/debugger";
import { addBreakpoint } from "@/features/debugger/breakpoints/store";
import { activeSession, useDebug } from "@/features/debugger/state";
import { activate as activateRun } from "@/features/run";
import { resetRuns } from "@/features/run/store";
import { activateWorkbench } from "@/workbench/activate";
import { connectDesktop } from "./desktop";
import { repoRoot, Server } from "./server";

const ROUNDS = Number(process.env.LSP_LIFECYCLE_ROUNDS ?? 10);
const LOG = process.env.LSP_LIFECYCLE_LOG;
const SECOND_WINDOW = "second";

let deactivate: (() => void) | null = null;
let server: Server | null = null;
let disconnect: (() => void) | null = null;
let base = "";

beforeAll(() => {
  const disposers = [activateWorkbench(), activateRun(), activateDebugger()];
  deactivate = () => disposers.reverse().forEach((d) => d());
});
afterAll(() => deactivate?.());

afterEach(async () => {
  resetRuns();
  disconnect?.();
  disconnect = null;
  // Kills the server's process groups and waits for them.
  await server?.close();
  server = null;
  // Something that left its group (a timed-out test's debuggee) still runs from the copies.
  if (base) {
    for (const p of table().filter((row) => row.args.includes(base))) {
      try {
        process.kill(p.pid, "SIGKILL");
      } catch {
        // Already gone.
      }
    }
    rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  base = "";
});

interface Proc {
  pid: number;
  ppid: number;
  stat: string;
  args: string;
}

function table(): Proc[] {
  const out = execFileSync("ps", ["-axo", "pid=,ppid=,stat=,args="], { encoding: "utf8" });
  return out
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), stat: m[3]!, args: m[4]! }));
}

/**
 * The processes below this test's worker (the server and everything it started), and those
 * run from the test's directory (its tools and projects): one orphaned by its parent's exit
 * leaves the tree.
 */
function tree(): Proc[] {
  const rows = table();
  const below = new Set([process.pid]);
  for (let size = 0; size !== below.size;) {
    size = below.size;
    for (const row of rows) if (below.has(row.ppid)) below.add(row.pid);
  }
  const ours = (row: Proc) => below.has(row.pid) || (base !== "" && row.args.includes(base));
  return rows.filter((row) => row.pid !== process.pid && ours(row) && !row.args.startsWith("ps "));
}

type Kind = "gopls" | "java-analyzer" | "debugger" | "helper" | "zombie";

function kindOf(p: Proc): Kind | null {
  if (p.stat.startsWith("Z")) return "zombie";
  const exe = basename(p.args.split(/\s+/)[0] ?? "");
  if (exe === "openidea-server") return null;
  // gopls forks its telemetry uploader (`gopls ** telemetry **`): a helper, not a second server.
  if (p.args.includes("** telemetry **")) return "helper";
  if (exe === "gopls" || exe === "java-analyzer") return exe;
  if (exe === "dlv" || exe.startsWith("__debug_bin")) return "debugger";
  return "helper";
}

type Counts = Record<Kind, number> & { pids: Record<string, number[]> };

function counts(): Counts {
  const c: Counts = { gopls: 0, "java-analyzer": 0, debugger: 0, helper: 0, zombie: 0, pids: {} };
  for (const p of tree()) {
    const kind = kindOf(p);
    if (!kind) continue;
    c[kind]++;
    (c.pids[kind] ??= []).push(p.pid);
  }
  return c;
}

function record(step: string, extra: Record<string, unknown> = {}): Counts {
  const c = counts();
  if (LOG) {
    const procs = tree()
      .filter((p) => kindOf(p))
      .map((p) => `${p.pid}<${p.ppid} ${p.stat} ${p.args.replaceAll(base, "<base>").slice(0, 160)}`);
    appendFileSync(LOG, JSON.stringify({ step, ...c, ...extra, procs }) + "\n");
  }
  return c;
}

async function eventually<T>(what: string, check: () => T | null | undefined | false, timeoutMs = 30_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = check();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}: ${JSON.stringify(counts())}`);
    // oxlint-disable-next-line no-await-in-loop -- deliberate delay before reading the process table again.
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** Waits until exactly `n` processes of `kind` run (and no zombie stays), and records the sample. */
async function expectCount(step: string, kind: Kind, n: number, timeoutMs = 30_000) {
  try {
    await eventually(
      `${n} ${kind}`,
      () => {
        const c = counts();
        return c[kind] === n && c.zombie === 0;
      },
      timeoutMs,
    );
  } finally {
    const c = record(step);
    expect({ [kind]: c[kind], zombie: c.zombie }, `${step}: ${JSON.stringify(c)}`).toEqual({ [kind]: n, zombie: 0 });
  }
}

const copy = (fixture: string, name = fixture) => {
  const root = join(base, name);
  cpSync(join(repoRoot, "fixtures", fixture), root, { recursive: true });
  return root;
};

async function start(env: Record<string, string> = {}) {
  base = realpathSync(mkdtempSync(join(tmpdir(), "openidea-smoke-lsp-")));
  server = await Server.start(join(base, "home"), env);
  disconnect = connectDesktop(server);
  // java-analyzer serves Java here (T03 covers both servers).
  await call(commands.settingsSet("global", "languageServers.jdtls.enabled", "false"));
}

async function open(root: string) {
  await openProject(root);
  const trusted = await commands.projectTrustSet(root, true, false);
  if (trusted.status !== "ok") throw new Error(trusted.error.message);
  useProject.setState({ project: { ...useProject.getState().project!, trusted: true } });
}

async function install(tool: string) {
  const tools = await call(commands.toolsList());
  const status = tools.find((t) => t.name === tool)?.status;
  if (status === "installed" || status === "onPath") return;
  const info = await call(commands.toolsInstall(tool, nextRequestId(), new Channel<InstallEvent>()));
  expect(info.status, `${tool} installs`).toBe("installed");
}

/** The position just after `text`'s `marker` in `path`. */
function after(path: string, marker: string): Pos {
  const lines = readFileSync(path, "utf8").split("\n");
  const line = lines.findIndex((l) => l.includes(marker));
  if (line < 0) throw new Error(`${marker} not in ${path}`);
  return { line, col: lines[line]!.indexOf(marker) + marker.length };
}

/** Completion at `pos` once the server answers with `expected` among the items. */
async function completes(doc: DocId, pos: Pos, expected: string, timeoutMs = 5 * 60_000, window?: string) {
  const end = Date.now() + timeoutMs;
  let last = "";
  for (;;) {
    try {
      const ask = window
        ? (server!.invoke("lsp_completion", { request: nextRequestId(), doc, pos, trigger: null }, window) as Promise<{
            items: { label: string }[];
          }>)
        : call(commands.lspCompletion(nextRequestId(), doc, pos, null));
      // oxlint-disable-next-line no-await-in-loop -- the server may still be starting: ask again until it answers.
      const list = await ask;
      const labels = list.items.map((i) => i.label);
      if (labels.some((l) => l.startsWith(expected))) return;
      last = `${labels.length} items: ${labels.slice(0, 10).join(", ")}`;
    } catch (e) {
      last = JSON.stringify(e);
    }
    if (Date.now() > end) throw new Error(`no ${expected} completion at ${JSON.stringify(pos)}: ${last}`);
    // oxlint-disable-next-line no-await-in-loop -- deliberate delay before asking again.
    await new Promise((r) => setTimeout(r, 1000));
  }
}

const servers = async (): Promise<ServerInfo[]> => call(commands.lspServers());

interface Project {
  root: string;
  files: [string, string];
  /** Where completion is asked in the first file, and an item it offers. */
  complete: [string, string];
  server: "gopls" | "java-analyzer";
}

const GO = (root: string): Project => ({
  root,
  files: [join(root, "cmd/server/main.go"), join(root, "internal/store/store.go")],
  complete: ["writeJSON(w, s.", "Search"],
  server: "gopls",
});

const JAVA = (root: string): Project => ({
  root,
  files: [
    join(root, "src/main/java/com/example/orders/App.java"),
    join(root, "src/main/java/com/example/orders/OrderBook.java"),
  ],
  complete: ["long revenue = book.", "revenueCents"],
  server: "java-analyzer",
});

/** Opens `p` in the window, two of its files, completes, closes one file, completes again. */
async function work(p: Project, round: string) {
  await open(p.root);
  const [first, second] = await Promise.all(p.files.map((f) => call(commands.docOpen(f))));
  const pos = after(p.files[0], p.complete[0]);
  await completes(first!.id, pos, p.complete[1]);
  await expectCount(`${round} ${p.server}: two files`, p.server, 1);
  await call(commands.docClose(second!.id));
  await completes(first!.id, pos, p.complete[1], 30_000);
  await expectCount(`${round} ${p.server}: one file closed`, p.server, 1);
}

test("switching between Go projects and closing leaves one gopls per workspace, then none", async () => {
  await start();
  await install("gopls");
  const a = GO(copy("go-app", "go-app-a"));
  const b = GO(copy("go-app", "go-app-b"));
  for (let round = 1; round <= ROUNDS; round++) {
    const r = `round ${round}`;
    // oxlint-disable-next-line no-await-in-loop -- each round opens, switches and closes the window's project in order.
    await work(a, `${r} A`);
    const first = counts().pids.gopls ?? [];
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await work(b, `${r} B`);
    // The switch stopped A's gopls: the one running is B's.
    expect(counts().pids.gopls, `${r}: A's gopls ${first.join(",")} still runs after the switch`).not.toEqual(first);
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await closeProject();
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await expectCount(`${r} after closing the last window`, "gopls", 0);
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await expectCount(`${r} helpers after close`, "helper", 0);
  }
});

test("switching and closing projects leaves one server per workspace, then none", async () => {
  await start();
  await install("gopls");
  await install("java-analyzer");
  const go = GO(copy("go-app"));
  const java = JAVA(copy("java-app"));
  for (let round = 1; round <= ROUNDS; round++) {
    const r = `round ${round}`;
    // oxlint-disable-next-line no-await-in-loop -- each round opens, switches and closes the window's project in order.
    await work(go, r);
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await work(java, r);
    // The switch stopped gopls.
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await expectCount(`${r} after switching to Java`, "gopls", 0);
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await closeProject();
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await expectCount(`${r} after closing the last window`, "java-analyzer", 0);
    // oxlint-disable-next-line no-await-in-loop -- see above.
    await expectCount(`${r} helpers after close`, "helper", 0);
  }
});

test("a project open in two windows keeps its gopls while one of them stays", async () => {
  await start();
  await install("gopls");
  const go = GO(copy("go-app"));
  await open(go.root);
  const pos = after(go.files[0], go.complete[0]);
  const doc = await call(commands.docOpen(go.files[0]));
  await completes(doc.id, pos, go.complete[1]);
  await expectCount("main window", "gopls", 1);

  await server!.invoke("open_project", { path: go.root }, SECOND_WINDOW);
  const second = (await server!.invoke("doc_open", { path: go.files[1] }, SECOND_WINDOW)) as { id: DocId };
  await completes(doc.id, pos, go.complete[1], 60_000, SECOND_WINDOW);
  await expectCount("both windows", "gopls", 1);
  expect(
    (await servers()).filter((s) => s.name === "gopls"),
    "one gopls route",
  ).toHaveLength(1);

  await server!.invoke("doc_close", { doc: second.id }, SECOND_WINDOW);
  await server!.invoke("close_project", {}, SECOND_WINDOW);
  await completes(doc.id, pos, go.complete[1], 30_000);
  await expectCount("second window closed", "gopls", 1);

  await closeProject();
  await expectCount("both closed", "gopls", 0);
});

test("closing while java-analyzer imports the project stops it", async () => {
  await start();
  await install("java-analyzer");
  const java = JAVA(copy("java-app"));
  await open(java.root);
  await call(commands.docOpen(java.files[0]));
  // Started, not yet answering.
  await eventually("java-analyzer to start", () => counts()["java-analyzer"] === 1, 60_000);
  const status = (await servers()).find((s) => s.name === "java-analyzer")?.status;
  record("importing", { status });
  await closeProject();
  await expectCount("closed while importing", "java-analyzer", 0);
  await expectCount("helpers after close while importing", "helper", 0);
});

test("a crashed gopls is started once again, and closing stops it", async () => {
  await start();
  await install("gopls");
  const go = GO(copy("go-app"));
  await open(go.root);
  const doc = await call(commands.docOpen(go.files[0]));
  const pos = after(go.files[0], go.complete[0]);
  await completes(doc.id, pos, go.complete[1]);
  await expectCount("before the crash", "gopls", 1);
  const pid = counts().pids.gopls![0]!;
  process.kill(pid, "SIGKILL");
  await eventually(
    "gopls to restart",
    () => {
      const now = counts().pids.gopls ?? [];
      return now.length === 1 && now[0] !== pid;
    },
    60_000,
  );
  await completes(doc.id, pos, go.complete[1], 60_000);
  await expectCount("after the restart", "gopls", 1);
  await closeProject();
  await expectCount("closed after a crash", "gopls", 0);
});

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });

test("closing while a Go debug session is paused stops gopls, Delve and the program", async () => {
  const port = await freePort();
  await start({ PORT: String(port) });
  await install("gopls");
  await install("delve");
  const go = GO(copy("go-app"));
  await open(go.root);
  const doc = await call(commands.docOpen(go.files[0]));
  await completes(doc.id, after(go.files[0], go.complete[0]), go.complete[1]);

  const content = readFileSync(go.files[0], "utf8");
  const line = content.split("\n").findIndex((l) => l.includes("Set a breakpoint here")) + 1;
  addBreakpoint(go.files[0], line);
  await executeAction("run.debugContext", { path: go.files[0], content });
  // The breakpoint is in a handler: request it once the program listens.
  const end = Date.now() + 5 * 60_000;
  void (async () => {
    while (Date.now() < end && !activeSession()?.frames.length) {
      // oxlint-disable-next-line no-await-in-loop -- probe until the debugged server answers or pauses.
      await new Promise<void>((resolve) => {
        const req = get(`http://127.0.0.1:${port}/notes?q=x`, (res) => {
          res.resume();
          resolve();
        });
        req.setTimeout(1000, () => req.destroy());
        req.on("error", () => resolve());
        req.on("close", () => resolve());
      });
      // oxlint-disable-next-line no-await-in-loop -- deliberate backoff between probes.
      await new Promise((r) => setTimeout(r, 500));
    }
  })();
  await eventually(
    "the breakpoint",
    () => {
      const s = activeSession();
      return s?.status === "paused" && s.frames.length > 0;
    },
    5 * 60_000,
  );
  const paused = record("paused");
  expect(paused.debugger, "Delve and the program while paused").toBeGreaterThanOrEqual(2);
  expect(paused.gopls).toBe(1);

  await closeProject();
  await expectCount("closed while debugging: debugger", "debugger", 0);
  await expectCount("closed while debugging: gopls", "gopls", 0);
  await expectCount("closed while debugging: helpers", "helper", 0);
  await eventually("the debug session to end", () =>
    Object.values(useDebug.getState().sessions).every((s) => s.status === "terminated"),
  );
});
