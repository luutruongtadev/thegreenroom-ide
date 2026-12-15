/**
 * Go benchmark results read from the test tree's output (`BenchmarkX-8  1000  214 ns/op  32 B/op`),
 * a result pinned to compare a later run against, and the comparison of the two.
 */
import { create } from "zustand";
import { nodeOutput, type TestNode, type TestResults } from "./results";

/** One measurement line: the metrics Go printed for it (`ns/op`, `B/op`, `allocs/op`, `MB/s`, custom ones). */
export interface BenchmarkSample {
  /** GOMAXPROCS of the line (`-8`); null when Go printed none (`-cpu 1`). */
  procs: number | null;
  iterations: number;
  metrics: ReadonlyArray<{ unit: string; value: number }>;
}

export interface BenchmarkResult {
  /** `BenchmarkParse/small`, without the GOMAXPROCS suffix. */
  name: string;
  package: string;
  samples: readonly BenchmarkSample[];
  /** The run configuration and its command line. */
  config: string;
  command: string;
}

const NUMBER = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;

/** The sample `line` reports for benchmark `name`, or null when it is not a measurement of it. */
export function parseBenchmarkLine(line: string, name: string): BenchmarkSample | null {
  const fields = line.trim().split(/\s+/);
  const [label, iterations, ...rest] = fields;
  if (!label || !iterations || !/^\d+$/.test(iterations) || rest.length < 2 || rest.length % 2) return null;
  let procs: number | null = null;
  if (label !== name) {
    const m = /-(\d+)$/.exec(label);
    if (!m || label.slice(0, m.index) !== name) return null;
    procs = Number(m[1]);
  }
  const metrics: { unit: string; value: number }[] = [];
  for (let i = 0; i < rest.length; i += 2) {
    if (!NUMBER.test(rest[i]!)) return null;
    metrics.push({ value: Number(rest[i]), unit: rest[i + 1]! });
  }
  return { procs, iterations: Number(iterations), metrics };
}

/** The benchmark a test tree node stands for (`[package, "BenchmarkX", "sub"]`), or null for any other node. */
export function benchmarkName(node: TestNode): string | null {
  return node.path.length >= 2 && node.path[1]!.startsWith("Benchmark") ? node.path.slice(1).join("/") : null;
}

/**
 * The node's measurements. Go prints a quiet benchmark's line under its package, not under the
 * benchmark, so the whole package's output is read.
 */
export function benchmarkSamples(results: TestResults, node: TestNode): BenchmarkSample[] {
  const name = benchmarkName(node);
  if (!name) return [];
  const pkg = results.roots.find((r) => r.path[0] === node.path[0]) ?? node;
  return nodeOutput(pkg).flatMap((line) => parseBenchmarkLine(line, name) ?? []);
}

/** The mean of each metric over the samples, in the order Go prints them. */
export function meanMetrics(samples: readonly BenchmarkSample[]): Map<string, number> {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const s of samples)
    for (const m of s.metrics) {
      const acc = sums.get(m.unit) ?? { sum: 0, n: 0 };
      acc.sum += m.value;
      acc.n++;
      sums.set(m.unit, acc);
    }
  return new Map([...sums].map(([unit, { sum, n }]) => [unit, sum / n]));
}

const procsOf = (r: BenchmarkResult) =>
  [...new Set(r.samples.map((s) => (s.procs === null ? "1" : String(s.procs))))].join(",");

/** What differs between the two runs besides the measurements: shown before them. */
export interface BenchmarkDifference {
  what: "benchmark" | "package" | "config" | "command" | "procs" | "samples";
  pinned: string;
  current: string;
}

export function benchmarkDifferences(pinned: BenchmarkResult, current: BenchmarkResult): BenchmarkDifference[] {
  const pairs: [BenchmarkDifference["what"], string, string][] = [
    ["benchmark", pinned.name, current.name],
    ["package", pinned.package, current.package],
    ["config", pinned.config, current.config],
    ["command", pinned.command, current.command],
    ["procs", procsOf(pinned), procsOf(current)],
    ["samples", String(pinned.samples.length), String(current.samples.length)],
  ];
  return pairs.filter(([, a, b]) => a !== b).map(([what, a, b]) => ({ what, pinned: a, current: b }));
}

export interface BenchmarkRow {
  unit: string;
  pinned: number | null;
  current: number | null;
  /** (current − pinned) / pinned in percent; null when either side lacks the metric or pinned is 0. */
  change: number | null;
  /** Whether the change is an improvement: lower is better for `…/op`, higher for rates such as `MB/s`. */
  better: boolean | null;
}

export function compareBenchmarks(pinned: BenchmarkResult, current: BenchmarkResult): BenchmarkRow[] {
  const a = meanMetrics(pinned.samples);
  const b = meanMetrics(current.samples);
  const units = [...new Set([...a.keys(), ...b.keys()])];
  return units.map((unit) => {
    const before = a.get(unit) ?? null;
    const after = b.get(unit) ?? null;
    const change = before !== null && after !== null && before !== 0 ? ((after - before) / before) * 100 : null;
    const lowerIsBetter = unit.endsWith("/op");
    const better = change === null || change === 0 ? null : lowerIsBetter ? change < 0 : change > 0;
    return { unit, pinned: before, current: after, change, better };
  });
}

/** A metric value as Go prints it: integers stay whole, others keep up to three significant decimals. */
export function formatMetric(value: number | null): string {
  if (value === null) return "—";
  if (Number.isInteger(value)) return String(value);
  return value >= 100 ? value.toFixed(1) : Number(value.toPrecision(4)).toString();
}

export function formatChange(change: number | null): string {
  if (change === null) return "—";
  const rounded = Math.round(change * 10) / 10;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}

/** The pinned result, kept for this window across runs and run tabs. */
export const usePinnedBenchmark = create<{ pinned: BenchmarkResult | null }>(() => ({ pinned: null }));
