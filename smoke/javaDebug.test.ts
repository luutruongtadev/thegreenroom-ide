/** A stopped Java launch must leave the same project ready to debug again. */
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, onTestFinished, test, vi } from "vitest";
import { Channel } from "@tauri-apps/api/core";
import { commands, type InstallEvent } from "@/bindings";
import { executeAction } from "@/platform/actions";
import { useBuildModel } from "@/platform/buildModel";
import { call, nextRequestId } from "@/platform/ipc";
import { openProject, useProject } from "@/platform/project";
import { activate as activateBuild } from "@/features/build";
import { activate as activateBuildTools } from "@/features/build-tools";
import { useBuild } from "@/features/build-tools/store";
import { activate as activateDebugger } from "@/features/debugger";
import { addBreakpoint, flushBreakpoints } from "@/features/debugger/breakpoints/store";
import { activeSession, evaluate, resetSessions, rootOf, useDebug } from "@/features/debugger/state";
import { activate as activateRun } from "@/features/run";
import { resetRuns, runtime, useRun } from "@/features/run/store";
import { activateWorkbench } from "@/workbench/activate";
import { connectDesktop } from "./desktop";
import { repoRoot, Server } from "./server";

beforeAll(() => {
  const disposers = [activateWorkbench(), activateBuildTools(), activateBuild(), activateRun(), activateDebugger()];
  return () => disposers.reverse().forEach((dispose) => dispose());
});

const launch = { timeout: 180_000, interval: 100 };
const ended = () => Object.values(useDebug.getState().sessions).every((s) => s.status === "terminated");

test.each(["java-analyzer", "java-debug"])("%s: stop, relaunch and step into revenueCents", async (adapter) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "openidea-java-")));
  onTestFinished(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const root = join(base, "java-app");
  const fixture = join(repoRoot, "fixtures/java-app");
  cpSync(fixture, root, { recursive: true, filter: (path) => path !== join(fixture, "target") });
  const server = await Server.start(join(base, "home"));
  const disconnect = connectDesktop(server);
  onTestFinished(async () => {
    resetRuns();
    resetSessions();
    disconnect();
    await server.close();
  });

  const disabled = adapter === "java-debug" ? "java-analyzer" : "jdtls";
  await call(commands.settingsSet("global", `languageServers.${disabled}.enabled`, "false"));
  await openProject(root);
  await call(commands.projectTrustSet(root, true, false));
  useProject.setState({ project: { ...useProject.getState().project!, trusted: true } });
  await vi.waitUntil(() => {
    const { error } = useBuild.getState();
    if (error) throw new Error(String(error));
    const model = useBuildModel.getState();
    return model.root === root && model.model;
  }, launch);
  const status = (await call(commands.toolsList())).find((t) => t.name === adapter)?.status;
  if (status !== "installed" && status !== "onPath") {
    const tool = await call(commands.toolsInstall(adapter, nextRequestId(), new Channel<InstallEvent>()));
    expect(tool.status).toBe("installed");
  }

  const dir = join(root, "src/main/java/com/example/orders");
  const path = join(dir, "App.java");
  const content = readFileSync(path, "utf8");
  await executeAction("run.runContext", { path, content });
  const run = await vi.waitUntil(
    () => useRun.getState().sessions.find((s) => s.status === "finished" || s.status === "failed"),
    launch,
  );
  const lines = runtime(run.id)!.console.lines;
  expect(run.exitCode, lines.map((l) => l.text).join("\n")).toBe(0);
  const expected = lines
    .filter((l) => l.kind === "stdout")
    .map((l) => l.text)
    .join("\n")
    .trim();
  expect(expected).toContain("3 orders");

  const line = content.split("\n").findIndex((l) => l.includes("book.revenueCents()"));
  expect(line).toBeGreaterThanOrEqual(0);
  addBreakpoint(path, line);
  await flushBreakpoints();
  async function hitBreakpoint() {
    const previous = activeSession()?.id;
    await executeAction("run.debugContext", { path, content });
    const session = await vi.waitUntil(() => {
      const s = activeSession();
      if (!s || s.id === previous) return false;
      if (s.status === "terminated") {
        const log = useDebug.getState().console[s.id] ?? [];
        throw new Error(`Debug ended before the breakpoint\n${log.map((l) => l.text).join("")}`);
      }
      return s.status === "paused" && s.frames.length > 0 && s;
    }, launch);
    expect(rootOf(session).adapter).toBe(adapter);
    expect(session.stopReason).toBe("breakpoint");
    expect(session.frames[0]).toMatchObject({ path, line });
    return session;
  }

  await hitBreakpoint();
  await executeAction("debug.stop");
  await vi.waitUntil(ended, launch);

  const second = await hitBreakpoint();
  expect((await evaluate("book.size()", "repl", second)).value).toBe("3");
  await executeAction("debug.stepInto");
  await expect
    .poll(() => activeSession()?.frames[0], launch)
    .toMatchObject({
      path: join(dir, "OrderBook.java"),
      name: expect.stringContaining("revenueCents"),
    });
  await executeAction("debug.resume");
  await vi.waitUntil(ended, launch);
  await expect
    .poll(() =>
      (useDebug.getState().console[second.id] ?? [])
        .filter((l) => l.category === "stdout")
        .map((l) => l.text)
        .join("")
        .replaceAll("\r\n", "\n")
        .trim(),
    )
    .toBe(expected);
});
