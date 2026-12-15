/**
 * When xterm loads: not with the views prefetched after start-up, but when the Terminal
 * tool window is first shown, or when the project has live PTYs to show (restored sessions,
 * or ones another window opened).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setContext } from "@/platform/context";
import { useProject } from "@/platform/project";
import { prefetchLazyComponents } from "@/ui";
import { useContributions } from "@/workbench/contributions";
import { activate } from "./index";

const runtime = vi.hoisted(() => ({ TerminalView: () => null, syncTerminalProject: () => {} }));
const loader = vi.hoisted(() => ({ load: vi.fn() }));
const ipc = vi.hoisted(() => ({
  tauri: false,
  termList: vi.fn(async (): Promise<{ id: number; shown: boolean }[]> => []),
}));

vi.mock("./loader", () => ({
  loadTerminalRuntime: () => {
    loader.load();
    return Promise.resolve(runtime);
  },
  terminalRuntime: () => null,
}));
vi.mock("@/platform/ipc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/platform/ipc")>();
  return {
    ...actual,
    isTauri: () => ipc.tauri,
    commands: { ...actual.commands, termList: () => ipc.termList() },
  };
});

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  setContext("projectOpen", true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  ipc.tauri = false;
  useProject.setState({ project: null, settings: null });
});

describe("terminal runtime loading", () => {
  it("is not prefetched after start-up, with or without a project", async () => {
    vi.useFakeTimers();
    const deactivate = activate();
    const stop = prefetchLazyComponents();
    try {
      await vi.advanceTimersByTimeAsync(30_000);
      useProject.setState({ project: { root: "/repo" } as never });
      await vi.advanceTimersByTimeAsync(30_000);
      expect(loader.load).not.toHaveBeenCalled();
    } finally {
      stop();
      deactivate();
    }
  });

  it("loads when the tool window's view is first needed", async () => {
    const deactivate = activate();
    try {
      const view = useContributions.getState().toolWindows.get("terminal")?.component as unknown as {
        preload(): Promise<unknown>;
      };
      await view.preload();
      expect(loader.load).toHaveBeenCalledTimes(1);
    } finally {
      deactivate();
    }
  });

  it("loads at once for a project with live terminals to show", async () => {
    ipc.tauri = true;
    ipc.termList.mockResolvedValue([{ id: 7, shown: false }]);
    useProject.setState({ project: { root: "/repo" } as never });
    const deactivate = activate();
    try {
      await flush();
      expect(loader.load).toHaveBeenCalledTimes(1);
    } finally {
      deactivate();
    }
  });

  it("stays unloaded when the project's terminals are all shown elsewhere", async () => {
    ipc.tauri = true;
    ipc.termList.mockResolvedValue([{ id: 7, shown: true }]);
    useProject.setState({ project: { root: "/repo" } as never });
    const deactivate = activate();
    try {
      await flush();
      expect(ipc.termList).toHaveBeenCalled();
      expect(loader.load).not.toHaveBeenCalled();
    } finally {
      deactivate();
    }
  });
});
