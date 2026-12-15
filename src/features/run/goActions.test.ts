import { describe, expect, it } from "vitest";
import { goModuleCommand, goModuleMenu } from "./goActions";

describe("Go module commands", () => {
  it("runs module operations from the selected manifest directory", () => {
    for (const operation of ["tidy", "download"] as const) {
      expect(goModuleCommand(operation, "/work/app/go.mod")).toMatchObject({
        kind: "go",
        command: "go",
        args: ["mod", operation],
        cwd: "/work/app",
        isTest: false,
      });
    }
    expect(goModuleCommand("get", "/work/app/go.mod", " example.com/m@v1.2.3 ")).toMatchObject({
      args: ["get", "--", "example.com/m@v1.2.3"],
      name: "go get example.com/m@v1.2.3",
      cwd: "/work/app",
    });
    expect(goModuleCommand("upgrade", "/work/app/go.mod")?.args).toEqual(["get", "-u", "./..."]);
    expect(goModuleCommand("sync", "/work/go.work")?.args).toEqual(["work", "sync"]);
    expect(goModuleCommand("use", "/work/go.work", "./module with spaces")?.args).toEqual([
      "work",
      "use",
      "--",
      "./module with spaces",
    ]);
  });
  it("does not reinterpret invalid manifests, missing directories or NULs", () => {
    expect(goModuleCommand("tidy", "/work/go.work")).toBeNull();
    expect(goModuleCommand("sync", "/work/go.mod")).toBeNull();
    expect(goModuleCommand("use", "/work/go.work")).toBeNull();
    expect(goModuleCommand("use", "/work/go.work", "x\0y")).toBeNull();
    expect(goModuleCommand("get", "/work/go.mod")).toBeNull();
    expect(goModuleCommand("get", "/work/go.mod", "a b")).toBeNull();
    expect(goModuleCommand("get", "/work/go.work", "example.com/m")).toBeNull();
    expect(goModuleCommand("upgrade", "/work/go.work")).toBeNull();
  });
  it("contributes stable action ids only to applicable manifest menus", () => {
    // Download Go Modules is the shared install item.
    expect(goModuleMenu({ paths: ["/p/go.mod"] }).map((m) => m.action)).toEqual([
      "go.mod.tidy",
      "go.mod.get",
      "go.mod.upgrade",
      "go.mod.graph",
    ]);
    expect(goModuleMenu({ paths: ["/p/go.work"] }).map((m) => m.action)).toEqual(["go.work.sync", "go.work.use"]);
    expect(goModuleMenu({ paths: ["/p/go.work", "/p/go.mod"] })).toEqual([]);
    expect(goModuleMenu({ paths: ["/p/main.go"] })).toEqual([]);
  });
});
