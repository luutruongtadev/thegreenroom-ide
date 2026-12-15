import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const goModGraph = vi.hoisted(() => vi.fn());
const cancelRequest = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/platform/ipc", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/platform/ipc")>();
  return { ...real, commands: { ...real.commands, goModGraph, cancelRequest } };
});

import { closeGoDependencyTree, GoDependencyTreeOverlay, showGoDependencyTree } from "./GoDependencyTreeDialog";

const ok = <T,>(data: T) => Promise.resolve({ status: "ok" as const, data });
const edges = [
  { from: "example.com/app", to: "golang.org/x/text@v0.14.0" },
  { from: "example.com/app", to: "github.com/org/lib@v1.2.0" },
  { from: "github.com/org/lib@v1.2.0", to: "golang.org/x/text@v0.3.0" },
];

describe("Show Go Dependency Tree", () => {
  afterEach(() => {
    closeGoDependencyTree();
    cleanup();
  });

  it("shows the main module's requirements and the version Go uses", async () => {
    goModGraph.mockReturnValueOnce(ok(edges));
    render(<GoDependencyTreeOverlay />);
    await showGoDependencyTree("/p/app/go.mod");
    expect(goModGraph).toHaveBeenCalledWith("/p/app/go.mod", expect.any(Number));
    const dialog = await screen.findByRole("dialog", { name: "Go Dependency Tree" });
    const tree = within(dialog).getByRole("tree", { name: "Module requirements" });
    expect(within(tree).getByText("example.com/app")).toBeTruthy();
    expect(within(tree).getByText("golang.org/x/text")).toBeTruthy();
    for (const key of ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowRight"]) fireEvent.keyDown(tree, { key });
    expect(await within(tree).findByText("v0.3.0, v0.14.0 is used")).toBeTruthy();
  });

  it("lists matching modules with what requires them", async () => {
    goModGraph.mockReturnValueOnce(ok(edges));
    render(<GoDependencyTreeOverlay />);
    await showGoDependencyTree("/p/app/go.mod");
    fireEvent.change(await screen.findByRole("textbox", { name: "Find a module" }), { target: { value: "x/text" } });
    const list = screen.getByRole("list", { name: "Matching modules" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "golang.org/x/text v0.3.0, v0.14.0 is usedRequired by github.com/org/lib@v1.2.0",
      "golang.org/x/text v0.14.0Required by example.com/app",
    ]);
  });

  it("reports a failed go mod graph and cancels a pending one on close", async () => {
    goModGraph.mockReturnValueOnce(Promise.resolve({ status: "error" as const, error: "go: not found" }));
    render(<GoDependencyTreeOverlay />);
    await showGoDependencyTree("/p/app/go.mod");
    expect((await screen.findByRole("alert")).textContent).toContain("Could not read the module graph");

    goModGraph.mockReturnValueOnce(new Promise(() => {}));
    void showGoDependencyTree("/p/app/go.mod");
    expect(await screen.findByText("Running go mod graph…")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(cancelRequest).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
