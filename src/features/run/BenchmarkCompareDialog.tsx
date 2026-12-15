/**
 * Compare with Pinned Result: a Go benchmark's metrics in the pinned run and this one. What else
 * differs (benchmark, run configuration, command line, GOMAXPROCS, sample count) comes first.
 */
import { tx } from "@/platform/i18n";
import { Dialog, T } from "@/ui";
import {
  benchmarkDifferences,
  compareBenchmarks,
  formatChange,
  formatMetric,
  type BenchmarkDifference,
  type BenchmarkResult,
} from "./testing/goBenchmarks";
import styles from "./Run.module.css";

const DIFFERENCE_LABELS: Record<BenchmarkDifference["what"], string> = {
  benchmark: "Benchmark",
  package: "Package",
  config: "Run configuration",
  command: "Command line",
  procs: "GOMAXPROCS",
  samples: "Samples",
};

export function BenchmarkCompareDialog({
  pinned,
  current,
  onPinCurrent,
  onClose,
}: {
  pinned: BenchmarkResult;
  current: BenchmarkResult;
  onPinCurrent: () => void;
  onClose: () => void;
}) {
  const differences = benchmarkDifferences(pinned, current);
  const rows = compareBenchmarks(pinned, current);
  return (
    <Dialog
      open
      title="Compare Benchmark Results"
      onClose={onClose}
      width={620}
      buttons={[
        { label: "Pin Current Result", onClick: onPinCurrent },
        { label: "Close", role: "default", autoFocus: true, onClick: onClose },
      ]}
    >
      <div className={styles.benchCompare}>
        {differences.length > 0 && (
          <section className={styles.benchDifferences} aria-label={tx("Differences between the runs")}>
            <p className={styles.benchWarning}>
              <T>These results come from different benchmarks or run settings:</T>
            </p>
            <table className={styles.benchTable}>
              <thead>
                <tr>
                  <th scope="col">
                    <T>Setting</T>
                  </th>
                  <th scope="col">
                    <T>Pinned</T>
                  </th>
                  <th scope="col">
                    <T>Current</T>
                  </th>
                </tr>
              </thead>
              <tbody>
                {differences.map((d) => (
                  <tr key={d.what}>
                    <th scope="row">{tx(DIFFERENCE_LABELS[d.what])}</th>
                    <td className={styles.benchText}>{d.pinned || "—"}</td>
                    <td className={styles.benchText}>{d.current || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        <p className={styles.benchTitle}>
          {current.name === pinned.name ? current.name : `${pinned.name} → ${current.name}`}
        </p>
        <table className={styles.benchTable} aria-label={tx("Benchmark metrics")}>
          <thead>
            <tr>
              <th scope="col">
                <T>Metric</T>
              </th>
              <th scope="col" className={styles.benchNumber}>
                <T>Pinned</T>
              </th>
              <th scope="col" className={styles.benchNumber}>
                <T>Current</T>
              </th>
              <th scope="col" className={styles.benchNumber}>
                <T>Change</T>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.unit}>
                <th scope="row">{r.unit}</th>
                <td className={styles.benchNumber}>{formatMetric(r.pinned)}</td>
                <td className={styles.benchNumber}>{formatMetric(r.current)}</td>
                <td
                  className={styles.benchNumber}
                  data-better={r.better === null ? undefined : String(r.better)}
                  title={r.better === null ? undefined : r.better ? tx("Better") : tx("Worse")}
                >
                  {formatChange(r.change)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(pinned.samples.length > 1 || current.samples.length > 1) && (
          <p className={styles.benchNote}>
            <T>With several samples (-count, -cpu), each value is their mean.</T>
          </p>
        )}
      </div>
    </Dialog>
  );
}
