/**
 * The module requirement graph of `go mod graph`, shown as a tree from the main module, and the
 * version Go selects for each module path (the highest one required anywhere in the graph).
 */
import type { GoModuleRequirement } from "@/platform/ipc";

export interface GoModuleGraph {
  /** The main module (no `@version`); null for an empty graph. */
  root: string | null;
  /** `path@version` → what it requires, in `go mod graph` order. */
  requires: ReadonlyMap<string, readonly string[]>;
  /** `path@version` → the modules that require it. */
  requiredBy: ReadonlyMap<string, readonly string[]>;
  /** Module path → the version Go selects. */
  selected: ReadonlyMap<string, string>;
}

export interface GoModuleTreeNode {
  /** Unique per row: the chain of modules from the root. */
  key: string;
  module: string;
  path: string;
  version: string | null;
  /** Requires a module already above it in the chain; not expanded again. */
  cycle: boolean;
}

export function splitModule(module: string): { path: string; version: string | null } {
  const at = module.lastIndexOf("@");
  return at < 0 ? { path: module, version: null } : { path: module.slice(0, at), version: module.slice(at + 1) };
}

const SEMVER = /^v(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Semantic version order of Go module versions (pseudo-versions are pre-releases); unparsable ones sort first. */
export function compareGoVersions(a: string, b: string): number {
  const x = SEMVER.exec(a);
  const y = SEMVER.exec(b);
  if (!x || !y) return x ? 1 : y ? -1 : a.localeCompare(b);
  for (let i = 1; i <= 3; i++) {
    const d = Number(x[i]) - Number(y[i]);
    if (d) return d;
  }
  const [p, q] = [x[4], y[4]];
  if (!p || !q) return p ? -1 : q ? 1 : 0;
  const ps = p.split(".");
  const qs = q.split(".");
  for (let i = 0; i < Math.min(ps.length, qs.length); i++) {
    const [m, n] = [ps[i]!, qs[i]!];
    const numeric = /^\d+$/.test(m) && /^\d+$/.test(n);
    const d = numeric ? Number(m) - Number(n) : m < n ? -1 : m > n ? 1 : 0;
    if (d) return d;
  }
  return ps.length - qs.length;
}

export function goModuleGraph(edges: readonly GoModuleRequirement[]): GoModuleGraph {
  const requires = new Map<string, string[]>();
  const requiredBy = new Map<string, string[]>();
  const selected = new Map<string, string>();
  for (const { from, to } of edges) {
    requires.set(from, [...(requires.get(from) ?? []), to]);
    requiredBy.set(to, [...(requiredBy.get(to) ?? []), from]);
    const { path, version } = splitModule(to);
    const chosen = selected.get(path);
    if (version && (!chosen || compareGoVersions(version, chosen) > 0)) selected.set(path, version);
  }
  const root = edges.find(({ from }) => !from.includes("@"))?.from ?? edges[0]?.from ?? null;
  return { root, requires, requiredBy, selected };
}

function node(module: string, parent: string | null, cycle: boolean): GoModuleTreeNode {
  return { key: parent === null ? module : `${parent}>${module}`, module, ...splitModule(module), cycle };
}

export function rootNode(graph: GoModuleGraph): GoModuleTreeNode | null {
  return graph.root === null ? null : node(graph.root, null, false);
}

export function childNodes(graph: GoModuleGraph, parent: GoModuleTreeNode): GoModuleTreeNode[] {
  if (parent.cycle) return [];
  const above = new Set(parent.key.split(">"));
  return (graph.requires.get(parent.module) ?? []).map((m) => node(m, parent.key, above.has(m)));
}

/** The modules whose `path@version` contains `query` (case-insensitive), in path then version order. */
export function matchingModules(graph: GoModuleGraph, query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return [...graph.requiredBy.keys()]
    .filter((m) => m.toLowerCase().includes(q))
    .sort((a, b) => {
      const [x, y] = [splitModule(a), splitModule(b)];
      return x.path.localeCompare(y.path) || compareGoVersions(x.version ?? "", y.version ?? "");
    });
}
