import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { InputDialogsHost } from "@/workbench/inputDialogs";
import { ContextMenuHost } from "@/ui";
import { TestTreeView } from "../TestTreeView";
import { goParser } from "./go";
import {
  benchmarkDifferences,
  benchmarkSamples,
  compareBenchmarks,
  formatChange,
  formatMetric,
  parseBenchmarkLine,
  usePinnedBenchmark,
  type BenchmarkResult,
} from "./goBenchmarks";
import { TestResults } from "./results";

const record = (Package: string, Action: string, Test?: string, rest = {}) =>
  JSON.stringify({ Package, Action, ...(Test ? { Test } : {}), ...rest });

/** `go test -json -bench` of one package, with the measurement lines `lines`. */
function run(lines: string[], bench = "BenchmarkParse/small"): TestResults {
  const parser = goParser();
  const results = new TestResults();
  const top = bench.split("/")[0]!;
  const events = [
    record("acme/parse", "run", top),
    ...(bench !== top ? [record("acme/parse", "run", bench)] : []),
    // Quiet benchmarks print their line without a Test field, under the package.
    ...lines.map((Output) => record("acme/parse", "output", undefined, { Output: `${Output}\n` })),
    record("acme/parse", "pass"),
  ];
  for (const e of events) results.apply(parser.feed(e));
  results.finish(0);
  return results;
}

const result = (over: Partial<BenchmarkResult>): BenchmarkResult => ({
  name: "BenchmarkParse",
  package: "acme/parse",
  config: "go test parse",
  command: "go test -json -run ^$ -bench ^BenchmarkParse$",
  samples: [{ procs: 8, iterations: 1, metrics: [{ unit: "ns/op", value: 100 }] }],
  ...over,
});

describe("Go benchmark results", () => {
  it("reads every metric of a measurement line, with or without GOMAXPROCS", () => {
    expect(
      parseBenchmarkLine(
        "BenchmarkParse/small-8   \t 1000000\t      1053 ns/op\t     128 B/op\t       2 allocs/op",
        "BenchmarkParse/small",
      ),
    ).toEqual({
      procs: 8,
      iterations: 1000000,
      metrics: [
        { value: 1053, unit: "ns/op" },
        { value: 128, unit: "B/op" },
        { value: 2, unit: "allocs/op" },
      ],
    });
    expect(
      parseBenchmarkLine("BenchmarkCopy \t 50\t 21.5 ns/op\t 4650.12 MB/s\t 3.00 hits/op", "BenchmarkCopy"),
    ).toEqual({
      procs: null,
      iterations: 50,
      metrics: [
        { value: 21.5, unit: "ns/op" },
        { value: 4650.12, unit: "MB/s" },
        { value: 3, unit: "hits/op" },
      ],
    });
    // Another benchmark whose name starts the same, and output that isn't a measurement.
    expect(parseBenchmarkLine("BenchmarkParseAll-8 \t 10\t 5 ns/op", "BenchmarkParse")).toBeNull();
    expect(parseBenchmarkLine("    bench_test.go:4: logged", "BenchmarkParse")).toBeNull();
    expect(parseBenchmarkLine("BenchmarkParse-8 \t 10\t fast ns/op", "BenchmarkParse")).toBeNull();
  });

  it("finds a sub-benchmark's measurements in its package's output", () => {
    const results = run([
      "BenchmarkParse/small-8  \t 100\t 210 ns/op\t 32 B/op",
      "BenchmarkParse/small-8  \t 100\t 230 ns/op\t 32 B/op",
    ]);
    const node = results.get("acme/parse\0BenchmarkParse\0small")!;
    expect(benchmarkSamples(results, node).map((s) => s.metrics[0]!.value)).toEqual([210, 230]);
  });

  it("compares the mean of each metric; lower is better per op, higher for rates", () => {
    const pinned = result({
      samples: [
        {
          procs: 8,
          iterations: 1,
          metrics: [
            { unit: "ns/op", value: 200 },
            { unit: "B/op", value: 64 },
            { unit: "MB/s", value: 100 },
          ],
        },
      ],
    });
    const current = result({
      samples: [
        {
          procs: 8,
          iterations: 1,
          metrics: [
            { unit: "ns/op", value: 140 },
            { unit: "B/op", value: 64 },
            { unit: "MB/s", value: 90 },
          ],
        },
        {
          procs: 8,
          iterations: 1,
          metrics: [
            { unit: "ns/op", value: 160 },
            { unit: "B/op", value: 64 },
            { unit: "MB/s", value: 90 },
          ],
        },
      ],
    });
    expect(compareBenchmarks(pinned, current)).toEqual([
      { unit: "ns/op", pinned: 200, current: 150, change: -25, better: true },
      { unit: "B/op", pinned: 64, current: 64, change: 0, better: null },
      { unit: "MB/s", pinned: 100, current: 90, change: -10, better: false },
    ]);
    // A metric only one run has (-benchmem in one of them).
    const withMem = result({ samples: [{ procs: 8, iterations: 1, metrics: [{ unit: "allocs/op", value: 2 }] }] });
    expect(compareBenchmarks(result({}), withMem).map((r) => [r.unit, r.change])).toEqual([
      ["ns/op", null],
      ["allocs/op", null],
    ]);
    expect([formatChange(-25), formatChange(3.04), formatChange(null)]).toEqual(["-25.0%", "+3.0%", "—"]);
    expect([formatMetric(1053), formatMetric(21.456), formatMetric(4650.12)]).toEqual(["1053", "21.46", "4650.1"]);
  });

  it("lists what differs besides the measurements", () => {
    expect(benchmarkDifferences(result({}), result({}))).toEqual([]);
    expect(
      benchmarkDifferences(
        result({}),
        result({
          name: "BenchmarkParseFast",
          command: "go test -json -run ^$ -bench . -benchtime 5s",
          samples: [{ procs: 4, iterations: 1, metrics: [] }],
        }),
      ).map((d) => [d.what, d.pinned, d.current]),
    ).toEqual([
      ["benchmark", "BenchmarkParse", "BenchmarkParseFast"],
      ["command", "go test -json -run ^$ -bench ^BenchmarkParse$", "go test -json -run ^$ -bench . -benchtime 5s"],
      ["procs", "8", "4"],
    ]);
  });
});

describe("Pin and compare in the test tree", () => {
  beforeEach(() => {
    usePinnedBenchmark.setState({ pinned: null });
    localStorage.setItem("openidea.run.testFilters", JSON.stringify({ showPassed: true }));
  });
  afterEach(cleanup);

  const tree = (results: TestResults, command: string) =>
    render(
      <>
        <TestTreeView
          results={results}
          version={1}
          cwd="/p"
          selected={null}
          onSelect={() => {}}
          running={false}
          name="parse benchmarks"
          command={command}
        />
        <ContextMenuHost />
      </>,
    );

  it("copies the failed Go test name and its output", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      const parser = goParser();
      const results = new TestResults();
      for (const event of [
        record("acme/parse", "run", "TestParse"),
        record("acme/parse", "output", "TestParse", { Output: "parse_test.go:8: unexpected token\n" }),
        record("acme/parse", "fail", "TestParse"),
      ]) {
        results.apply(parser.feed(event));
      }
      results.finish(1);
      tree(results, "go test -json");
      fireEvent.contextMenu(screen.getByText("TestParse"));
      fireEvent.click(screen.getByRole("menuitem", { name: "Copy Test Failure Details" }));
      await waitFor(() =>
        expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/TestParse[\s\S]*unexpected token/)),
      );
    } finally {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("pins a result, then compares the next run with it", () => {
    const first = tree(run(["BenchmarkParse-8 \t 100\t 200 ns/op\t 64 B/op"], "BenchmarkParse"), "go test -bench .");
    fireEvent.contextMenu(screen.getByText("BenchmarkParse"));
    expect(screen.getByRole("menuitem", { name: "Compare with Pinned Result" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Pin Benchmark Result" }));
    expect(usePinnedBenchmark.getState().pinned?.samples[0]?.metrics).toEqual([
      { value: 200, unit: "ns/op" },
      { value: 64, unit: "B/op" },
    ]);
    first.unmount();

    tree(run(["BenchmarkParse-4 \t 100\t 150 ns/op\t 64 B/op"], "BenchmarkParse"), "go test -bench . -cpu 4");
    fireEvent.contextMenu(screen.getByText("BenchmarkParse"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Compare with Pinned Result" }));
    const dialog = screen.getByRole("dialog", { name: "Compare Benchmark Results" });
    // The settings that differ come first.
    const differences = within(dialog).getByRole("region", { name: "Differences between the runs" });
    expect(within(differences).getByRole("row", { name: /Command line/ }).textContent).toContain("-cpu 4");
    expect(within(differences).getByRole("row", { name: /GOMAXPROCS/ }).textContent).toBe("GOMAXPROCS84");
    const metrics = within(dialog).getByRole("table", { name: "Benchmark metrics" });
    expect(within(metrics).getByRole("row", { name: /ns\/op/ }).textContent).toBe("ns/op200150-25.0%");
    expect(within(metrics).getByRole("row", { name: /B\/op/ }).textContent).toBe("B/op64640.0%");

    fireEvent.click(within(dialog).getByRole("button", { name: "Pin Current Result" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(usePinnedBenchmark.getState().pinned?.command).toBe("go test -bench . -cpu 4");
  });

  it("reruns a benchmark with the measurement flags typed for it", async () => {
    const onRunBenchmark = vi.fn();
    render(
      <>
        <TestTreeView
          results={run(["BenchmarkParse-8 \t 100\t 200 ns/op"], "BenchmarkParse")}
          version={1}
          cwd="/p"
          selected={null}
          onSelect={() => {}}
          running={false}
          command="go test -bench ."
          onRunTests={() => {}}
          onRunBenchmark={onRunBenchmark}
        />
        <ContextMenuHost />
        <InputDialogsHost />
      </>,
    );
    fireEvent.contextMenu(screen.getByText("BenchmarkParse"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Run Benchmark with Options…" }));
    const field = await screen.findByRole("textbox", { name: "Benchmark flags" });
    expect((field as HTMLInputElement).value).toBe("-count=5 -benchmem");
    fireEvent.change(field, { target: { value: "-run=." } });
    expect(screen.getByRole("button", { name: "OK" }).getAttribute("disabled")).not.toBeNull();
    fireEvent.change(field, { target: { value: "-count=10 -benchmem" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    await waitFor(() => expect(onRunBenchmark).toHaveBeenCalledWith([expect.any(String)], ["-count=10", "-benchmem"]));
  });

  it("offers nothing for tests or benchmarks without a measurement", () => {
    tree(run([], "BenchmarkParse"), "go test -bench .");
    fireEvent.contextMenu(screen.getByText("BenchmarkParse"));
    expect(screen.queryByRole("menuitem", { name: "Pin Benchmark Result" })).toBeNull();
  });
});
