/**
 * Show Go Dependency Tree: the requirement graph of a module (`go mod graph`) as a tree from the
 * main module. A search lists the matching modules and what requires each of them.
 */
import { useMemo, useState } from "react";
import { create } from "zustand";
import { call, commands, nextRequestId } from "@/platform/ipc";
import { tx } from "@/platform/i18n";
import { Dialog, SearchField, T, Tree } from "@/ui";
import {
  childNodes,
  goModuleGraph,
  matchingModules,
  rootNode,
  splitModule,
  type GoModuleGraph,
  type GoModuleTreeNode,
} from "./goDependencyGraph";
import styles from "./Run.module.css";

type State =
  | { kind: "closed" }
  | { kind: "loading"; path: string; request: number }
  | { kind: "loaded"; path: string; graph: GoModuleGraph }
  | { kind: "failed"; path: string; error: string };

export const useGoDependencyTree = create<{ state: State }>(() => ({ state: { kind: "closed" } }));

/** Opens the tree for the module whose `go.mod` is `path` and reads its graph. */
export async function showGoDependencyTree(path: string): Promise<void> {
  closeGoDependencyTree();
  const request = nextRequestId();
  useGoDependencyTree.setState({ state: { kind: "loading", path, request } });
  const next: State = await call(commands.goModGraph(path, request)).then(
    (edges): State => ({ kind: "loaded", path, graph: goModuleGraph(edges) }),
    (e: unknown): State => ({ kind: "failed", path, error: String(e) }),
  );
  const current = useGoDependencyTree.getState().state;
  if (current.kind === "loading" && current.request === request) useGoDependencyTree.setState({ state: next });
}

export function closeGoDependencyTree() {
  const { state } = useGoDependencyTree.getState();
  if (state.kind === "loading") void commands.cancelRequest(state.request);
  useGoDependencyTree.setState({ state: { kind: "closed" } });
}

export function GoDependencyTreeOverlay() {
  const state = useGoDependencyTree((s) => s.state);
  if (state.kind === "closed") return null;
  return (
    <Dialog
      open
      title="Go Dependency Tree"
      onClose={closeGoDependencyTree}
      width={640}
      resizable="both"
      buttons={[{ label: "Close", role: "default", autoFocus: true, onClick: closeGoDependencyTree }]}
    >
      <div className={styles.goDeps}>
        <p className={styles.goDepsPath}>{state.path}</p>
        {state.kind === "loading" && (
          <p role="status">
            <T>Running go mod graph…</T>
          </p>
        )}
        {state.kind === "failed" && <p role="alert">{tx`Could not read the module graph: ${state.error}`}</p>}
        {state.kind === "loaded" && <GoDependencyTree graph={state.graph} />}
      </div>
    </Dialog>
  );
}

function versionDetail(graph: GoModuleGraph, module: string): string | undefined {
  const { path, version } = splitModule(module);
  const chosen = graph.selected.get(path);
  if (!version) return undefined;
  return chosen && chosen !== version ? tx`${version}, ${chosen} is used` : version;
}

function GoDependencyTree({ graph }: { graph: GoModuleGraph }) {
  const [query, setQuery] = useState("");
  const root = useMemo(() => rootNode(graph), [graph]);
  const matches = useMemo(() => matchingModules(graph, query), [graph, query]);
  if (!root)
    return (
      <p>
        <T>This module has no requirements.</T>
      </p>
    );
  return (
    <>
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder={tx("Find a module…")}
        aria-label={tx("Find a module")}
      />
      {query.trim() ? (
        <ul className={styles.goDepsMatches} aria-label={tx("Matching modules")}>
          {matches.length === 0 && (
            <li>
              <T>No module matches.</T>
            </li>
          )}
          {matches.map((m) => {
            const modules = (graph.requiredBy.get(m) ?? []).join(", ");
            return (
              <li key={m}>
                <span className={styles.goDepsModule}>{splitModule(m).path}</span>{" "}
                <span className={styles.goDepsVersion}>{versionDetail(graph, m)}</span>
                <div className={styles.goDepsRequiredBy}>{tx`Required by ${modules}`}</div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.goDepsTree}>
          <Tree<GoModuleTreeNode>
            aria-label={tx("Module requirements")}
            roots={[root]}
            defaultExpanded={[root.key]}
            getKey={(n) => n.key}
            getLabel={(n) => n.path}
            getChildren={(n) => (n.cycle ? undefined : childNodes(graph, n))}
            isExpandable={(n) => !n.cycle && (graph.requires.get(n.module)?.length ?? 0) > 0}
            getIcon={() => "project-go"}
            getDetail={(n) => {
              const version = n.version ?? "";
              return n.cycle ? tx`${version} (cycle)` : versionDetail(graph, n.module);
            }}
          />
        </div>
      )}
    </>
  );
}
