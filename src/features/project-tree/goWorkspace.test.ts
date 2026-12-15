import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { goModPath, goWorkModuleDir, goWorkUses, loadGoWorkspace } from "./goWorkspace";
import { MemoryFs, setProjectFsForTests } from "./fs";
import * as store from "./store";

describe("go.work use directives", () => {
  it("reads single and block directives, quoted paths, and skips comments and other directives", () => {
    const work = [
      "go 1.22",
      "",
      "use ./api // the API",
      "use (",
      "\t./worker",
      '\t"./with space"',
      "\t`./raw`",
      "\t// ./commented",
      ")",
      "replace use => ./not-a-member",
      "use ./api",
    ].join("\n");
    expect(goWorkUses(work)).toEqual(["./api", "./worker", "./with space", "./raw"]);
  });

  it("an unclosed block or string reads as no modules, like go", () => {
    expect(goWorkUses("use (\n./missing-close\n")).toEqual([]);
    expect(goWorkUses('use "unterminated')).toEqual([]);
  });

  it("a bare use keeps the next line a directive", () => {
    expect(goWorkUses("use\nuse ./a\n")).toEqual(["./a"]);
  });

  it("module path and directory", () => {
    expect(goModPath("// c\nmodule example.com/api\n\ngo 1.22\n")).toBe("example.com/api");
    expect(goModPath('module "example.com/q"\n')).toBe("example.com/q");
    expect(goWorkModuleDir("/w", "./api")).toBe("/w/api");
    expect(goWorkModuleDir("/w", "../shared/./lib")).toBe("/shared/lib");
    expect(goWorkModuleDir("/w", "/abs/mod")).toBe("/abs/mod");
    expect(goWorkModuleDir("/w", ".")).toBe("/w");
  });

  it("loads modules with a go.mod; none without go.work", async () => {
    const files: Record<string, string> = {
      "/w/go.work": "go 1.22\nuse (\n./api\n./worker\n./missing\n./api/\n)\n",
      "/w/api/go.mod": "module example.com/api\n",
      "/w/worker/go.mod": "module example.com/worker\n",
    };
    const read = async (path: string) => {
      if (!(path in files)) throw new Error("not found");
      return files[path]!;
    };
    expect(await loadGoWorkspace("/w", read)).toEqual([
      { dir: "/w/api", use: "./api", module: "example.com/api" },
      { dir: "/w/worker", use: "./worker", module: "example.com/worker" },
    ]);
    expect(await loadGoWorkspace("/other", read)).toBeNull();
  });
});

describe("Go Workspace pane", () => {
  const root = "/w";
  const modules = [
    {
      dir: "/w/services/api",
      use: "./services/api",
      module: "example.com/api",
    },
    { dir: "/w/worker", use: "./worker", module: "worker" },
  ];

  beforeEach(async () => {
    localStorage.clear();
    setProjectFsForTests(
      new MemoryFs(
        {
          "/w/go.work": "go 1.22\n",
          "/w/README.md": "",
          "/w/services/api/go.mod": "module example.com/api\n",
          "/w/services/api/api_test.go": "package api\n",
          "/w/worker/go.mod": "module worker\n",
          "/w/worker/main.go": "package main\n",
        },
        root,
      ),
      root,
    );
    store.initProjectTree(root, "w");
    await store.loadDir(root);
  });

  afterEach(() => {
    store.setViewMode("project");
    store.initProjectTree(null);
    setProjectFsForTests(null);
  });

  it("is unavailable until go.work modules are known", () => {
    store.setViewMode("goWorkspace");
    expect(store.useProjectTree.getState().mode).toBe("project");
  });

  it("lists each module as a root with its module path, and its go.mod inside", async () => {
    store.setGoModules(root, modules);
    store.setViewMode("goWorkspace");
    await Promise.all(modules.map((m) => store.loadDir(m.dir)));
    const model = store.currentModel();
    expect(model.roots.map((r) => [r.label, r.detail, r.path])).toEqual([
      ["api", "example.com/api", "/w/services/api"],
      ["worker", undefined, "/w/worker"],
    ]);
    expect(store.useProjectTree.getState().expanded).toEqual(new Set(modules.map((m) => m.dir)));
    expect(model.children.get(model.roots[0]!.key)?.map((n) => n.label)).toContain("go.mod");
    expect(model.keyOfPath.has("/w/README.md")).toBe(false);
    expect(store.modeShows("/w/worker/go.mod", "goWorkspace")).toBe(true);
    expect(store.modeShows("/w/README.md", "goWorkspace")).toBe(false);
  });

  it("goes back to Project when go.work is removed", () => {
    store.setGoModules(root, modules);
    store.setViewMode("goWorkspace");
    store.setGoModules(root, null);
    expect(store.useProjectTree.getState().mode).toBe("project");
    expect(store.useProjectTree.getState().goModules).toBeNull();
  });

  it("a pane restored before go.work is read opens its modules once they load", () => {
    store.setGoModules(root, modules);
    store.setViewMode("goWorkspace");
    store.initProjectTree("/x", "x");
    store.initProjectTree(root, "w");
    expect(store.useProjectTree.getState().mode).toBe("goWorkspace");
    store.setGoModules(root, modules);
    expect(store.useProjectTree.getState().expanded).toEqual(new Set(modules.map((m) => m.dir)));
  });
});
