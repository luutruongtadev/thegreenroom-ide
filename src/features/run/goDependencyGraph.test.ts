import { describe, expect, it } from "vitest";
import { childNodes, compareGoVersions, goModuleGraph, matchingModules, rootNode } from "./goDependencyGraph";

const graph = goModuleGraph([
  { from: "example.com/app", to: "golang.org/x/text@v0.14.0" },
  { from: "example.com/app", to: "github.com/org/lib@v1.2.0" },
  { from: "github.com/org/lib@v1.2.0", to: "golang.org/x/text@v0.3.0" },
  { from: "github.com/org/lib@v1.2.0", to: "github.com/org/util@v0.0.0-20230101000000-abcdef123456" },
  { from: "github.com/org/util@v0.0.0-20230101000000-abcdef123456", to: "github.com/org/lib@v1.2.0" },
]);

describe("Go dependency tree", () => {
  it("orders versions as Go does", () => {
    const sorted = ["v1.10.0", "v1.2.0", "v1.2.0-rc.1", "v0.0.0-20230101000000-abcdef123456", "v1.2.0-rc.10"].sort(
      compareGoVersions,
    );
    expect(sorted).toEqual(["v0.0.0-20230101000000-abcdef123456", "v1.2.0-rc.1", "v1.2.0-rc.10", "v1.2.0", "v1.10.0"]);
  });

  it("selects the highest version required anywhere", () => {
    expect(graph.root).toBe("example.com/app");
    expect(graph.selected.get("golang.org/x/text")).toBe("v0.14.0");
  });

  it("expands requirements from the main module and stops at cycles", () => {
    const root = rootNode(graph)!;
    const direct = childNodes(graph, root);
    expect(direct.map((n) => [n.path, n.version])).toEqual([
      ["golang.org/x/text", "v0.14.0"],
      ["github.com/org/lib", "v1.2.0"],
    ]);
    const util = childNodes(graph, direct[1]!)[1]!;
    expect(util.path).toBe("github.com/org/util");
    const back = childNodes(graph, util)[0]!;
    expect(back.cycle).toBe(true);
    expect(childNodes(graph, back)).toEqual([]);
    expect(new Set([root, ...direct, util, back].map((n) => n.key)).size).toBe(5);
  });

  it("finds modules by part of their path with what requires them", () => {
    expect(matchingModules(graph, " X/TEXT ")).toEqual(["golang.org/x/text@v0.3.0", "golang.org/x/text@v0.14.0"]);
    expect(graph.requiredBy.get("golang.org/x/text@v0.3.0")).toEqual(["github.com/org/lib@v1.2.0"]);
    expect(matchingModules(graph, "  ")).toEqual([]);
  });
});
