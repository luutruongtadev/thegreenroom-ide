import { describe, expect, it } from "vitest";
import {
  benchmarkComparisonTexts,
  benchmarkMismatches,
  benchmarkResult,
  formatDelta,
  parseBenchmarkLine,
} from "./goBenchmark";
import type { TestNode } from "./results";

const node = (path: string[], output: string[] = []): TestNode => ({
  id: path.join("\0"),
  name: path.at(-1)!,
  path,
  children: [],
  own: "passed",
  output,
});

describe("parseBenchmarkLine", () => {
  it("reads the GOMAXPROCS suffix and every unit", () => {
    expect(
      parseBenchmarkLine("BenchmarkParse-8   \t 1000000\t      1234 ns/op\t     512 B/op\t       3 allocs/op"),
    ).toEqual({
      name: "BenchmarkParse",
      procs: 8,
      metrics: { "ns/op": 1234, "B/op": 512, "allocs/op": 3 },
    });
  });

  it("keeps fractional and custom metrics", () => {
    expect(parseBenchmarkLine("BenchmarkCopy-4  \t 500\t 2.5 ns/op\t 410.25 MB/s\t 7.0 hits/op")?.metrics).toEqual({
      "ns/op": 2.5,
      "MB/s": 410.25,
      "hits/op": 7,
    });
  });

  it("ignores lines that are not measurements", () => {
    expect(parseBenchmarkLine("    bench_test.go:4: logged")).toBeNull();
    expect(parseBenchmarkLine("BenchmarkParse")).toBeNull();
    expect(parseBenchmarkLine("PASS")).toBeNull();
  });
});

describe("benchmarkResult", () => {
  it("finds a quiet benchmark's lines in its package output and averages -count samples", () => {
    const bench = node(["example.com/p", "BenchmarkParse"]);
    const result = benchmarkResult(
      bench,
      [
        "goos: linux",
        "BenchmarkParse-8  \t 100\t 1000 ns/op\t 64 B/op",
        "BenchmarkOther-8  \t 100\t 9 ns/op",
        "BenchmarkParse-8  \t 100\t 1200 ns/op\t 64 B/op",
      ],
      "Go Bench",
    );
    expect(result).toEqual({
      name: "BenchmarkParse",
      config: "Go Bench",
      procs: [8],
      samples: 2,
      metrics: { "ns/op": 1100, "B/op": 64 },
    });
  });

  it("joins sub-benchmark names and matches a trailing number measured without a suffix", () => {
    const sub = node(["p", "BenchmarkSize", "n-1024"], ["BenchmarkSize/n-1024  \t 10\t 50 ns/op"]);
    expect(benchmarkResult(sub, [], "c")).toMatchObject({
      name: "BenchmarkSize/n-1024",
      procs: [1],
      samples: 1,
    });
  });

  it("counts a line once when both the node and its package carry it", () => {
    const line = "BenchmarkParse-8  \t 100\t 1000 ns/op";
    expect(benchmarkResult(node(["p", "BenchmarkParse"], [line]), [line], "c")?.samples).toBe(1);
  });

  it("is null for tests and for benchmarks without a measurement", () => {
    expect(benchmarkResult(node(["p", "TestParse"], ["BenchmarkParse-8 \t 1\t 1 ns/op"]), [], "c")).toBeNull();
    expect(benchmarkResult(node(["p", "BenchmarkParse"], ["--- FAIL"]), [], "c")).toBeNull();
  });
});

describe("comparison", () => {
  const pinned = {
    name: "BenchmarkParse",
    config: "A",
    procs: [8],
    samples: 1,
    metrics: { "ns/op": 1000, "B/op": 64 },
  };

  it("formats relative changes", () => {
    expect(formatDelta(1000, 900)).toBe("-10.0%");
    expect(formatDelta(64, 64)).toBe("+0.0%");
    expect(formatDelta(0, 5)).toBeNull();
  });

  it("lists name, configuration and GOMAXPROCS differences before the numbers", () => {
    const current = {
      ...pinned,
      name: "BenchmarkParseFast",
      config: "B",
      procs: [4],
    };
    const mismatches = benchmarkMismatches(pinned, current);
    expect(mismatches).toEqual([
      "Different benchmarks: BenchmarkParse and BenchmarkParseFast",
      "Different run configurations: A and B",
      "Different GOMAXPROCS: 8 and 4",
    ]);
    const { left, right } = benchmarkComparisonTexts(pinned, current);
    expect(left.split("\n").slice(0, 3)).toEqual(mismatches);
    expect(right.split("\n").slice(0, 3)).toEqual(mismatches);
  });

  it("shows each unit with its change, and units only one side has", () => {
    const current = { ...pinned, metrics: { "ns/op": 900, "allocs/op": 2 } };
    const { left, right } = benchmarkComparisonTexts(pinned, current);
    expect(benchmarkMismatches(pinned, current)).toEqual([]);
    expect(left).toContain("ns/op\t1000\nB/op\t64\nallocs/op\t—");
    expect(right).toContain("ns/op\t900\t(-10.0%)\nB/op\t—\nallocs/op\t2");
  });
});
