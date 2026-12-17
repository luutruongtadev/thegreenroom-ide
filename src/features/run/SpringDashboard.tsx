import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { executeAction, useActions } from "@/platform/actions";
import { useTx } from "@/platform/i18n";
import { useProject } from "@/platform/project";
import { Button, SearchField, Select, Tabs } from "@/ui";
import {
  editorService,
  onEndpointsChanged,
  searchEndpoints,
  toolWindowService,
  useDebugRunSessions,
  type EndpointEntry,
} from "@/workbench/contributions";
import { serviceSessions, liveServiceSession, serviceDebugger, currentServiceSessions } from "./serviceSessions";
import { serviceActions } from "./services";
import { isSpringBootRun } from "./springActuator";
import { loadConfigs, useRun } from "./store";
import { SPRING_IMPORT_ACTION, springEnvironment } from "./springRepos";
import styles from "./SpringDashboard.module.css";

type Page = "services" | "api";
const usePage = create<{ page: Page }>(() => ({ page: "services" }));

export function showSpring(page: Page) {
  usePage.setState({ page });
  toolWindowService().show("springBoot", true);
}

export function SpringDashboard() {
  const tx = useTx();
  const root = useProject((s) => s.project?.root);
  const page = usePage((s) => s.page);
  return (
    <div className={styles.panel}>
      <Tabs
        variant="compact"
        aria-label={tx("Spring Boot Dashboard")}
        activeId={page}
        items={[
          { id: "services", label: tx("Services") },
          { id: "api", label: tx("Spring API Explorer") },
        ]}
        onSelect={(id) => usePage.setState({ page: id as Page })}
      />
      {root && (page === "api" ? <Explorer key={root} root={root} /> : <Services key={root} />)}
    </div>
  );
}

function Services() {
  const tx = useTx();
  const canConfigure = useProject((s) => s.project?.trusted === true && !s.project.workspace);
  const pluginAvailable = useActions((s) => s.actions.has(SPRING_IMPORT_ACTION));
  const [selected, setSelected] = useState<string | null>(null);
  const configs = useRun((s) => s.configs);
  const loaded = useRun((s) => s.loaded);
  const runs = useRun((s) => s.sessions);
  const debug = useDebugRunSessions((s) => s.serviceSessions);
  useEffect(() => {
    if (!loaded && !configs.length) void loadConfigs();
  }, [loaded, configs.length]);
  const sessions = useMemo(() => currentServiceSessions(serviceSessions(runs, debug)), [runs, debug]);
  const apps = configs.filter(isSpringBootRun);
  const environments = [...new Set(apps.flatMap((config) => springEnvironment(config.id) ?? []))];
  const active = selected && environments.includes(selected) ? selected : (environments[0] ?? null);
  const visibleApps = apps.filter((config) => {
    const environment = springEnvironment(config.id);
    return environment === undefined || environment === active;
  });
  return (
    <>
      {canConfigure && (
        <div className={styles.bar}>
          <Button
            size="small"
            onClick={() => void executeAction(pluginAvailable ? SPRING_IMPORT_ACTION : "plugins.settings")}
          >
            {pluginAvailable ? tx("Import Spring Repositories") : tx("Install Spring Repositories…")}
          </Button>
          <Button size="small" onClick={() => void executeAction("run.editSpringEnvironment")}>
            {tx("Edit env.json")}
          </Button>
          <Button size="small" icon="refresh" onClick={() => void executeAction("run.reloadConfigs")}>
            {tx("Reload Run Configurations")}
          </Button>
        </div>
      )}
      <div className={styles.bar}>
        {active && (
          <Select
            aria-label={tx("Environment")}
            value={active}
            options={environments.map((name) => ({ value: name, label: name, verbatim: true }))}
            onChange={setSelected}
          />
        )}
        <Button size="small" onClick={() => void executeAction("run.editConfigs")}>
          {tx("Edit Configurations…")}
        </Button>
        {!apps.length && (
          <span>
            {loaded ? tx("Add a Spring Boot, Maven spring-boot:run or Gradle bootRun configuration.") : tx("Loading…")}
          </span>
        )}
      </div>
      <div className={styles.list}>
        {visibleApps.map((config) => {
          const session = sessions.get(config.id);
          const live = !!session && liveServiceSession(session);
          const run = session?.run;
          const debuggerSession = serviceDebugger(session);
          const web = live && run?.httpPort ? run : debuggerSession;
          const status =
            run?.status === "stopping"
              ? tx("Stopping…")
              : debuggerSession?.status === "paused"
                ? tx("Suspended")
                : live
                  ? run?.status === "starting" || debuggerSession?.status === "starting"
                    ? tx("Starting")
                    : tx("Running")
                  : run?.status === "failed" && !run.stopped
                    ? tx("Failed")
                    : tx("Stopped");
          const actions = serviceActions({ kind: config.kind, config, session, sessions: session ? [session] : [] });
          return (
            <div className={styles.row} key={config.id} role="group" aria-label={config.name}>
              <div className={styles.main}>
                <strong>{config.name}</strong>
                <div className={styles.meta}>
                  {[config.params?.module || config.params?.projectDir || config.cwd, config.params?.activeProfiles]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <span className={live ? styles.active : styles.meta}>
                {status} {web?.httpPort && `:${web.httpPort}${web.httpPath ?? ""}`}
              </span>
              {actions
                .filter(
                  (a) =>
                    a.id === "run" ||
                    (a.id === "debug" && !live) ||
                    a.id === "stop" ||
                    (a.id === "actuator" && !a.disabled),
                )
                .map((a) => (
                  <Button
                    key={a.id}
                    size="small"
                    icon={a.icon}
                    disabled={
                      a.disabled ||
                      run?.status === "stopping" ||
                      (a.id === "run" && (run?.status === "starting" || debuggerSession?.status === "starting"))
                    }
                    onClick={() =>
                      a.id === "debug" ? void executeAction("run.debugConfig", { config, show: true }) : a.run()
                    }
                  >
                    {a.id === "run" ? (live ? tx("Restart") : tx("Start")) : tx(a.title)}
                  </Button>
                ))}
              {run && (
                <Button
                  size="small"
                  onClick={() => {
                    useRun.setState({ activeSession: run.id });
                    toolWindowService().show("run", true);
                  }}
                >
                  {tx("Console")}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Explorer({ root }: { root: string }) {
  const tx = useTx();
  const [routes, setRoutes] = useState<EndpointEntry[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let version = 0;
    function refresh() {
      const request = ++version;
      void searchEndpoints(root, (id) => id === "http.spring").then((items) => {
        if (request === version)
          setRoutes(items.sort((a, b) => a.url.localeCompare(b.url) || a.method.localeCompare(b.method)));
      });
    }
    const unsubscribe = onEndpointsChanged(refresh);
    refresh();
    return () => {
      version++;
      unsubscribe();
    };
  }, [root]);
  const matches = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/);
    return (
      routes?.filter((r) => {
        const text = [r.method, r.url, r.controller, r.methodName, r.rel].join(" ").toLowerCase();
        return terms.every((t) => text.includes(t));
      }) ?? []
    );
  }, [routes, query]);
  const [limit, setLimit] = useState(100);
  return (
    <>
      <div className={styles.bar}>
        <SearchField
          value={query}
          onChange={(value) => {
            setQuery(value);
            setLimit(100);
          }}
          aria-label={tx("Search Spring endpoints")}
          placeholder={tx("Method, URL, controller or module…")}
        />
        <span className={styles.meta}>{routes ? `${matches.length} / ${routes.length}` : tx("Loading…")}</span>
      </div>
      <div className={styles.list} key={query}>
        {routes && !matches.length && (
          <div className={styles.bar}>
            {routes.length ? tx("No matching endpoints") : tx("No Spring controllers found")}
          </div>
        )}
        {matches.slice(0, limit).map((r) => (
          <div className={styles.row} key={JSON.stringify([r.path, r.line, r.col, r.method, r.url])}>
            <strong className={styles.active}>{r.method}</strong>
            <div className={styles.main}>
              <code>{r.url}</code>
              <div className={styles.meta}>
                {r.controller}.{r.methodName} · {r.rel}:{r.line + 1}
              </div>
            </div>
            <Button
              size="small"
              onClick={() =>
                void editorService().openFile(r.path, { focus: true, selection: { line: r.line, col: r.col } })
              }
            >
              {tx("Go to Controller")}
            </Button>
            <Button size="small" icon="file-http" onClick={() => void executeAction("http.openEndpoint", r)}>
              {tx("Open in HTTP Client")}
            </Button>
          </div>
        ))}
        {matches.length > limit && (
          <Button size="small" onClick={() => setLimit(limit + 100)}>
            {tx("Show More")}
          </Button>
        )}
      </div>
    </>
  );
}
