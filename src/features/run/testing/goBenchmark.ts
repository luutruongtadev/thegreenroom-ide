/**
 * Go benchmark results read from `go test -bench` output, for pinning one result in the test
 * tree and comparing a later run of the same benchmark with it.
 */
import { tx } from "@/platform/i18n";
import type { TestNode } from "./results";

export interface BenchmarkResult {
  /** The benchmark's full name, sub-benchmarks joined with `/`, without the GOMAXPROCS suffix. */
  name: string;
  /** Run configuration the result came from. */
  config: string;
  /** GOMAXPROCS values of the measurements (`-cpu`), in the order Go printed them. */
  procs: number[];
  /** Measurement lines read (`-count`, `-cpu`). */
  samples: number;
  /** Mean value per unit (`ns/op`, `B/op`, `allocs/op`, `MB/s`, custom `b.ReportMetric` units). */
  metrics: Record<string, number>;
}

interface Measurement {
  name: string;
  procs: number;
  metrics: Record<string, number>;
}

const LINE_RE = /^(Benchmark\S*)\s+(\d+)\s+(.+)$/;
const PROCS_RE = /^(.*)-(\d+)$/;
const METRIC_RE = /([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s+([^\s\d][^\s]*)/g;

/** One measurement line: `BenchmarkParse-8   1000000   1234 ns/op   512 B/op   3 allocs/op`. */
export function parseBenchmarkLine(line: string): Measurement | null {
  const m = LINE_RE.exec(line.trim());
  if (!m) return null;
  const metrics: Record<string, number> = {};
  for (const [, value, unit] of m[3]!.matchAll(METRIC_RE)) metrics[unit!] = Number(value);
  if (!Object.keys(metrics).length) return null;
  const suffix = PROCS_RE.exec(m[1]!);
  return suffix ? { name: suffix[1]!, procs: Number(suffix[2]), metrics } : { name: m[1]!, procs: 1, metrics };
}

/** The benchmark name a test tree node stands for: its path below the package. */
export function benchmarkName(node: TestNode): string | null {
  const name = node.path.slice(1).join("/");
  return name.startsWith("Benchmark") ? name : null;
}

/**
 * The result of `node` from the lines Go printed: the node's own output, then its package's
 * (quiet benchmarks print their measurements without a test name). A benchmark measured with
 * `-cpu 1` has no GOMAXPROCS suffix, so a name ending in `-<n>` matches either way.
 */
export function benchmarkResult(
  node: TestNode,
  packageOutput: readonly string[],
  config: string,
): BenchmarkResult | null {
  const name = benchmarkName(node);
  if (!name) return null;
  const found: Measurement[] = [];
  for (const line of [...node.output, ...packageOutput]) {
    const m = parseBenchmarkLine(line);
    if (!m) continue;
    if (m.name === name) found.push(m);
    else if (`${m.name}-${m.procs}` === name) found.push({ ...m, name, procs: 1 });
  }
  if (!found.length) return null;
  // Own output and package output can carry the same line: count each line once.
  const unique = [...new Map(found.map((m) => [JSON.stringify(m), m])).values()];
  const sums: Record<string, { total: number; count: number }> = {};
  for (const m of unique)
    for (const [unit, value] of Object.entries(m.metrics)) {
      const s = (sums[unit] ??= { total: 0, count: 0 });
      s.total += value;
      s.count++;
    }
  return {
    name,
    config,
    procs: [...new Set(unique.map((m) => m.procs))],
    samples: unique.length,
    metrics: Object.fromEntries(Object.entries(sums).map(([unit, s]) => [unit, s.total / s.count])),
  };
}

const UNIT_ORDER = ["ns/op", "B/op", "allocs/op", "MB/s"];

function units(a: BenchmarkResult, b: BenchmarkResult): string[] {
  const all = new Set([...Object.keys(a.metrics), ...Object.keys(b.metrics)]);
  const known = UNIT_ORDER.filter((u) => all.has(u));
  const custom = [...all].filter((u) => !UNIT_ORDER.includes(u)).sort();
  return [...known, ...custom];
}

/** What differs between the two runs besides the numbers, shown before them. */
export function benchmarkMismatches(pinned: BenchmarkResult, current: BenchmarkResult): string[] {
  const lines: string[] = [];
  const names = { from: pinned.name, to: current.name };
  if (names.from !== names.to) lines.push(tx`Different benchmarks: ${names.from} and ${names.to}`);
  const configs = { from: pinned.config, to: current.config };
  if (configs.from !== configs.to) lines.push(tx`Different run configurations: ${configs.from} and ${configs.to}`);
  const procs = { from: pinned.procs.join(", "), to: current.procs.join(", ") };
  if (procs.from !== procs.to) lines.push(tx`Different GOMAXPROCS: ${procs.from} and ${procs.to}`);
  return lines;
}

/** Relative change from `base` to `value`, `+12.5%` / `-3.0%`; `null` when there is no base. */
export function formatDelta(base: number, value: number): string | null {
  if (base === 0) return value === 0 ? "+0.0%" : null;
  const pct = ((value - base) / Math.abs(base)) * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function formatValue(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(v >= 100 ? 1 : 3).replace(/\.?0+$/, "");
}

/** The two sides of a comparison as text: header, then one line per unit (current with its change). */
export function benchmarkComparisonTexts(
  pinned: BenchmarkResult,
  current: BenchmarkResult,
): { left: string; right: string } {
  const header = benchmarkMismatches(pinned, current);
  const side = (r: BenchmarkResult) => [r.name, tx`Run configuration: ${r.config}`, tx`Samples: ${r.samples}`];
  const left = [...header, ...side(pinned), ""];
  const right = [...header, ...side(current), ""];
  for (const unit of units(pinned, current)) {
    const base = pinned.metrics[unit];
    const value = current.metrics[unit];
    left.push(base === undefined ? `${unit}\t—` : `${unit}\t${formatValue(base)}`);
    if (value === undefined) right.push(`${unit}\t—`);
    else {
      const delta = base === undefined ? null : formatDelta(base, value);
      right.push(`${unit}\t${formatValue(value)}${delta ? `\t(${delta})` : ""}`);
    }
  }
  return { left: left.join("\n") + "\n", right: right.join("\n") + "\n" };
}

let pinned: BenchmarkResult | null = null;

/** The pinned result, kept until another is pinned or the app restarts. */
export function pinnedBenchmark(): BenchmarkResult | null {
  return pinned;
}

export function pinBenchmark(result: BenchmarkResult | null): void {
  pinned = result;
}
