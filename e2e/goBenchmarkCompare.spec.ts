import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Shows a finished `go test -bench` run with measurement `line` in the Run tool window. */
async function showRun(page: Page, line: string, args: string[]) {
  await page.evaluate(
    async ({ line, args }) => {
      const storePath = "/src/features/run/store.ts";
      const goPath = "/src/features/run/testing/go.ts";
      const resultsPath = "/src/features/run/testing/index.ts";
      const run = await import(storePath);
      const { goParser } = await import(goPath);
      const { TestResults } = await import(resultsPath);
      localStorage.setItem("openidea.run.testFilters", JSON.stringify({ showPassed: true, showIgnored: true }));
      if (!run.useRun.getState().activeSession) await run.startSampleOutput(0, 1);
      const id = run.useRun.getState().activeSession;
      const parser = goParser();
      const results = new TestResults();
      const record = (o: object) => JSON.stringify({ Package: "acme/parse", ...o });
      for (const e of [
        record({ Action: "run", Test: "BenchmarkParse" }),
        record({ Action: "run", Test: "BenchmarkParse/small" }),
        record({ Action: "output", Output: `${line}\n` }),
        record({ Action: "pass" }),
      ])
        results.apply(parser.feed(e));
      results.finish(0);
      run.runtime(id).tests = results;
      const state = run.useRun.getState();
      run.useRun.setState({
        sessions: state.sessions.map((s: { id: string; config: object }) =>
          s.id === id
            ? {
                ...s,
                status: "exited",
                config: { ...s.config, name: "parse benchmarks", command: "go", args, isTest: true },
              }
            : s,
        ),
        versions: { ...state.versions, [id]: (state.versions[id] ?? 0) + 1 },
      });
    },
    { line, args },
  );
  const tree = page.getByRole("region", { name: "Run", exact: true }).getByRole("tree", { name: "Test results" });
  await tree
    .getByRole("treeitem", { name: /acme\/parse/ })
    .first()
    .waitFor();
  const showPassed = page
    .getByRole("region", { name: "Run", exact: true })
    .getByRole("button", { name: "Show Passed" });
  if ((await showPassed.getAttribute("aria-pressed")) !== "true") await showPassed.click();
  const parent = tree.getByRole("treeitem", { name: /BenchmarkParse/ });
  if ((await parent.getAttribute("aria-expanded")) !== "true") {
    await parent.click();
    await page.keyboard.press("ArrowRight");
  }
  return tree;
}

for (const theme of ["light", "dark"] as const) {
  test(`pins a Go benchmark result and compares the next run with it (${theme})`, async ({ workbench: page }, info) => {
    await page.evaluate(async (theme) => {
      const themePath = "/src/workbench/theme.ts";
      (await import(themePath)).previewTheme(theme);
    }, theme);
    const bench = ["test", "-json", "-run", "^$", "-bench", "^BenchmarkParse$", "./parse"];
    let tree = await showRun(page, "BenchmarkParse/small-8 \t 1000000\t 1053 ns/op\t 128 B/op\t 2 allocs/op", bench);
    await tree.getByText("small", { exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Pin Benchmark Result" }).click();

    tree = await showRun(page, "BenchmarkParse/small-8 \t 1200000\t 912.5 ns/op\t 96 B/op\t 1 allocs/op", [
      ...bench,
      "-benchtime",
      "2s",
    ]);
    await tree.getByText("small", { exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Compare with Pinned Result" }).click();

    const dialog = page.getByRole("dialog", { name: "Compare Benchmark Results" });
    const differences = dialog.getByRole("region", { name: "Differences between the runs" });
    await expect(differences.getByRole("row", { name: /Command line/ })).toContainText("-benchtime 2s");
    const metrics = dialog.getByRole("table", { name: "Benchmark metrics" });
    await expect(metrics.getByRole("row")).toHaveText([
      "MetricPinnedCurrentChange",
      "ns/op1053912.5-13.3%",
      "B/op12896-25.0%",
      "allocs/op21-50.0%",
    ]);
    await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
    await page.screenshot({ path: info.outputPath(`compare-${theme}.png`), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
}
