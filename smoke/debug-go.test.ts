/**
 * Debugging the Go fixture's HTTP server with Delve, the way the editor does, on a free port:
 * a breakpoint in the `GET /notes` handler, a request from localhost, the query in the paused
 * frame, Step Over, Resume and the HTTP response, then Stop. Debugging it again on the same
 * port shows Stop released the port, and nothing Delve started outlives the session.
 * `debug.test.ts` covers the first stop on the fixture's default port.
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { createServer, connect } from "node:net";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { Channel } from "@tauri-apps/api/core";
import { commands, type InstallEvent } from "@/bindings";
import { executeAction } from "@/platform/actions";
import { call, nextRequestId, onIdeEvent } from "@/platform/ipc";
import { openProject, useProject } from "@/platform/project";
import { activate as activateDebugger } from "@/features/debugger";
import { addBreakpoint } from "@/features/debugger/breakpoints/store";
import { activeSession, evaluate, rootOf, useDebug } from "@/features/debugger/state";
import { activate as activateRun } from "@/features/run";
import { resetRuns } from "@/features/run/store";
import { activateWorkbench } from "@/workbench/activate";
import { useNotifications } from "@/workbench/notificationStore";
import { connectDesktop } from "./desktop";
import { repoRoot, Server } from "./server";

const FILE = "cmd/server/main.go";

let deactivate: (() => void) | null = null;
let server: Server | null = null;
let disconnect: (() => void) | null = null;
let base = "";

const events: string[] = [];
beforeAll(() => {
  onIdeEvent("*", (e) => events.push(e.type === "debug" ? `debug ${e.session} ${e.event.kind}` : e.type));
  const disposers = [activateWorkbench(), activateRun(), activateDebugger()];
  deactivate = () => disposers.reverse().forEach((d) => d());
});
afterAll(() => deactivate?.());

afterEach(async () => {
  resetRuns();
  disconnect?.();
  disconnect = null;
  await server?.close();
  server = null;
  // A test that timed out may leave the program Delve built behind: it runs from the project copy.
  if (base) {
    for (const p of processesUnder(base)) {
      try {
        process.kill(p.pid, "SIGKILL");
      } catch {
        // Already gone.
      }
    }
    rmSync(base, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 200,
    });
  }
  base = "";
});

/** The process table: pid and command line. */
function processes(): { pid: number; args: string }[] {
  if (process.platform === "win32") return [];
  const out = execFileSync("ps", ["-axo", "pid=,args="], { encoding: "utf8" });
  return out
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(.*)$/.exec(line))
    .filter((m): m is RegExpExecArray => !!m && Number(m[1]) !== process.pid && !m[2]!.startsWith("ps "))
    .map((m) => ({ pid: Number(m[1]), args: m[2]! }));
}

/** Processes whose command line names `dir` (Delve builds and runs `__debug_bin…` there). */
const processesUnder = (dir: string) => processes().filter((p) => p.args.includes(dir));

/** Delve processes not in `before`. */
const newDelves = (before: Set<number>) =>
  processes().filter((p) => !before.has(p.pid) && /(^|\/)dlv(\.exe)?(\s|$)/.test(p.args));

function shown(): string {
  const { sessions, console } = useDebug.getState();
  const debug = Object.values(sessions).map(
    (s) =>
      `debug ${s.id} ${s.name} ${s.status} ${s.stopReason ?? ""}\n` +
      (console[s.id] ?? [])
        .slice(-40)
        .map((l) => `  ${l.text}`)
        .join(""),
  );
  const notes = useNotifications.getState().items.map((n) => `${n.level}: ${n.title} ${n.body ?? ""}`);
  return [...debug, ...notes, `events: ${events.slice(-60).join(", ")}`, server?.log() ?? ""].join("\n");
}

async function until<T>(what: string, value: () => T | null | undefined | false, timeoutMs = 60_000): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = value();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}\n${shown()}`);
    // oxlint-disable-next-line no-await-in-loop -- deliberate polling delay before re-reading the store.
    await new Promise((r) => setTimeout(r, 200));
  }
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });

/** Whether something accepts connections on `port`. */
const listening = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, "127.0.0.1");
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

interface Response {
  status: number;
  body: string;
}

/**
 * GETs `url` once the debugged server accepts connections; the response waits for Resume.
 * Rejects when the server never listens or the response never comes.
 */
async function requestWhenListening(url: string, port: number, timeoutMs = 5 * 60_000): Promise<Response> {
  const end = Date.now() + timeoutMs;
  // oxlint-disable-next-line no-await-in-loop -- probe until the debugged program listens.
  while (!(await listening(port))) {
    if (Date.now() > end) throw new Error(`nothing listened on ${port}`);
    // oxlint-disable-next-line no-await-in-loop -- deliberate backoff before the next probe.
    await new Promise((r) => setTimeout(r, 500));
  }
  return new Promise<Response>((resolve, reject) => {
    const req = get(url, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.setTimeout(Math.max(end - Date.now(), 1), () => req.destroy(new Error(`no response from ${url}`)));
    req.on("error", reject);
  });
}

const paused = () => {
  const s = activeSession();
  return s?.status === "paused" && s.frames.length > 0 ? s : null;
};

const ended = () => Object.values(useDebug.getState().sessions).every((d) => d.status === "terminated");

/** Debug, stop at the handler's breakpoint, inspect, Step Over, Resume, check the response, Stop. */
async function debugOnce(root: string, port: number, query: string, round: number) {
  const path = join(root, FILE);
  const content = readFileSync(path, "utf8");
  const line = content.split("\n").findIndex((l) => l.includes("Set a breakpoint here")) + 1;
  const seen = new Set(Object.values(useDebug.getState().sessions).map((d) => d.id));
  const delvesBefore = new Set(processes().map((p) => p.pid));

  await executeAction("run.debugContext", { path, content });
  const response = requestWhenListening(`http://127.0.0.1:${port}/notes?q=${query}`, port);
  // Surface a failed request at the await below, not as an unhandled rejection meanwhile.
  response.catch(() => {});

  const s = await until(
    `the breakpoint (round ${round})`,
    () => {
      const fresh = Object.values(useDebug.getState().sessions).filter((d) => !seen.has(d.id));
      if (fresh.length > 0 && fresh.every((d) => d.status === "terminated"))
        throw new Error(`the debugger ended before the breakpoint (round ${round})\n${shown()}`);
      const p = paused();
      return p && !seen.has(p.id) && p;
    },
    5 * 60_000,
  );
  expect(s.stopReason, shown()).toBe("breakpoint");
  expect(rootOf(s).adapter, shown()).toBe("delve");
  const top = s.frames[0]!;
  expect([top.path, top.line], shown()).toEqual([path, line]);

  const scopes = await call(commands.debugScopes(s.id, top.id));
  const locals = await call(commands.debugVariables(s.id, scopes[0]!.variablesReference));
  expect(
    locals.map((v) => v.name),
    shown(),
  ).toContain("r");
  expect((await evaluate("r.Method", "repl", s)).value).toBe('"GET"');
  expect((await evaluate("r.URL.RawQuery", "repl", s)).value).toBe(`"q=${query}"`);
  // What the checks after Stop look for: the program Delve built, running from the project.
  expect(processesUnder(root).length, "the debugged program while paused").toBeGreaterThan(0);
  expect(newDelves(delvesBefore).length, "Delve while paused").toBeGreaterThan(0);

  const stops = useDebug.getState().stopSeq;
  await executeAction("debug.stepOver");
  const after = await until("Step Over", () => useDebug.getState().stopSeq > stops && paused());
  expect(after.stopReason, shown()).toBe("step");
  expect(after.frames[0]!.line, shown()).toBeGreaterThan(line);

  await executeAction("debug.resume");
  const res = await response;
  expect(res.status, res.body).toBe(200);
  const notes = JSON.parse(res.body) as { ID: number; Title: string }[];
  expect(notes.map((n) => n.Title)).toEqual(["Welcome"]);

  await until("the request to be served", () => useDebug.getState().sessions[s.id]?.status === "running");
  await executeAction("debug.stop");
  await until(`the end (round ${round})`, ended);

  // Stop ends the program, not only the debugger: the port is free and nothing runs from the project.
  const released = await eventually(async () => !(await listening(port)), 15_000);
  expect(released, `port ${port} still accepts connections after Stop\n${shown()}`).toBe(true);
  await eventually(async () => processesUnder(root).length === 0, 15_000);
  expect(processesUnder(root), `processes left running from ${root} after Stop`).toEqual([]);
  await eventually(async () => newDelves(delvesBefore).length === 0, 15_000);
  expect(newDelves(delvesBefore), "Delve processes left running after Stop").toEqual([]);
}

/** Polls `check` until it holds or `timeoutMs` passes; returns its last answer. */
async function eventually(check: () => Promise<boolean>, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- each check reads the system's state after the previous one.
    if (await check()) return true;
    if (Date.now() > end) return false;
    // oxlint-disable-next-line no-await-in-loop -- deliberate delay between checks.
    await new Promise((r) => setTimeout(r, 200));
  }
}

test("go: debug the server on a free port, stop, debug again on the same port", async () => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "openidea-smoke-go-")));
  const root = join(base, "go-app");
  cpSync(join(repoRoot, "fixtures", "go-app"), root, { recursive: true });
  const port = await freePort();
  // The server's environment reaches the program Delve launches: the fixture reads PORT.
  server = await Server.start(join(base, "home"), { PORT: String(port) });
  disconnect = connectDesktop(server);
  await openProject(root);
  const trusted = await commands.projectTrustSet(root, true, false);
  if (trusted.status !== "ok") throw new Error(trusted.error.message);
  useProject.setState({
    project: { ...useProject.getState().project!, trusted: true },
  });

  const tools = await call(commands.toolsList());
  const status = tools.find((t) => t.name === "delve")?.status;
  if (status !== "installed" && status !== "onPath") {
    const info = await call(commands.toolsInstall("delve", nextRequestId(), new Channel<InstallEvent>()));
    expect(info.status, "delve installs").toBe("installed");
  }

  const path = join(root, FILE);
  const line = readFileSync(path, "utf8")
    .split("\n")
    .findIndex((l) => l.includes("Set a breakpoint here"));
  addBreakpoint(path, line + 1);

  const started = Date.now();
  await debugOnce(root, port, "openidea", 1);
  const first = Date.now() - started;
  await debugOnce(root, port, "welcome", 2);
  console.info(
    `go: port ${port}; first round ${(first / 1000).toFixed(1)} s, second ${((Date.now() - started - first) / 1000).toFixed(1)} s`,
  );
});
