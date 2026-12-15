/**
 * Spring Boot Actuator: health, beans and info of a running Spring Boot application, read from
 * its Actuator endpoints on the host it runs on. Endpoints the application doesn't expose say so.
 */
import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { call, commands, nextRequestId, type HttpResponse } from "@/platform/ipc";
import { tx } from "@/platform/i18n";
import { Button, Dialog, SearchField, T, Tabs } from "@/ui";
import {
  beanRows,
  filterBeans,
  healthRows,
  infoText,
  type ActuatorEndpoint,
  type BeanRow,
  type HealthRow,
} from "./springActuator";
import styles from "./Run.module.css";

export interface ActuatorTarget {
  name: string;
  port: number;
  /** The context path the server announced (`/api`), or "". */
  path: string;
}

type Loaded =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "missing"; status: number }
  | { kind: "health"; rows: HealthRow[] }
  | { kind: "beans"; rows: BeanRow[] }
  | { kind: "info"; text: string };

export const useSpringActuator = create<{ target: ActuatorTarget | null }>(() => ({ target: null }));

export function showSpringActuator(target: ActuatorTarget) {
  useSpringActuator.setState({ target });
}

function closeSpringActuator() {
  useSpringActuator.setState({ target: null });
}

function read(endpoint: ActuatorEndpoint, response: HttpResponse): Loaded {
  const body = response.body ?? "";
  // A DOWN application answers /health with 503 and the same document.
  if (response.status === 404 || (response.status >= 400 && !(endpoint === "health" && response.status === 503)))
    return { kind: "missing", status: response.status };
  if (endpoint === "health") {
    const rows = healthRows(body);
    return rows ? { kind: "health", rows } : { kind: "missing", status: response.status };
  }
  if (endpoint === "beans") {
    const rows = beanRows(body);
    return rows ? { kind: "beans", rows } : { kind: "missing", status: response.status };
  }
  const text = infoText(body);
  return text === null ? { kind: "missing", status: response.status } : { kind: "info", text };
}

function useEndpoint(target: ActuatorTarget, endpoint: ActuatorEndpoint, generation: number): Loaded {
  const key = `${endpoint}:${generation}`;
  const [answer, setAnswer] = useState<{ key: string; loaded: Loaded } | null>(null);
  useEffect(() => {
    let live = true;
    const request = nextRequestId();
    call(commands.springActuator(target.port, target.path, endpoint, request)).then(
      (response) => live && setAnswer({ key, loaded: read(endpoint, response) }),
      (e: unknown) => live && setAnswer({ key, loaded: { kind: "error", message: String(e) } }),
    );
    return () => {
      live = false;
      void commands.cancelRequest(request);
    };
  }, [target, endpoint, key]);
  return answer?.key === key ? answer.loaded : { kind: "loading" };
}

const TABS: ReadonlyArray<{ id: ActuatorEndpoint; label: string }> = [
  { id: "health", label: "Health" },
  { id: "beans", label: "Beans" },
  { id: "info", label: "Info" },
];

export function SpringActuatorOverlay() {
  const target = useSpringActuator((s) => s.target);
  if (!target) return null;
  return <SpringActuatorDialog key={`${target.name}:${target.port}${target.path}`} target={target} />;
}

function SpringActuatorDialog({ target }: { target: ActuatorTarget }) {
  const [tab, setTab] = useState<ActuatorEndpoint>("health");
  const [generation, setGeneration] = useState(0);
  const loaded = useEndpoint(target, tab, generation);
  const { name } = target;
  return (
    <Dialog
      open
      title={tx`Spring Boot Actuator: ${name}`}
      onClose={closeSpringActuator}
      width={680}
      resizable="both"
      footerStart={
        <Button size="small" onClick={() => setGeneration((g) => g + 1)}>
          <T>Refresh</T>
        </Button>
      }
      buttons={[{ label: "Close", role: "default", autoFocus: true, onClick: closeSpringActuator }]}
    >
      <div className={styles.actuator}>
        <Tabs
          aria-label={tx("Actuator endpoints")}
          variant="compact"
          items={TABS.map((t) => ({ id: t.id, label: t.label }))}
          activeId={tab}
          onSelect={(id) => setTab(id as ActuatorEndpoint)}
        />
        <div className={styles.actuatorBody}>
          <EndpointView endpoint={tab} loaded={loaded} />
        </div>
      </div>
    </Dialog>
  );
}

function EndpointView({ endpoint, loaded }: { endpoint: ActuatorEndpoint; loaded: Loaded }) {
  const [query, setQuery] = useState("");
  const beans = useMemo(() => (loaded.kind === "beans" ? filterBeans(loaded.rows, query) : []), [loaded, query]);
  switch (loaded.kind) {
    case "loading":
      return (
        <p role="status">
          <T>Loading…</T>
        </p>
      );
    case "error":
      return <p role="alert">{tx`Could not reach the application: ${loaded.message}`}</p>;
    case "missing":
      return (
        <p role="alert">
          {tx`The application does not expose /actuator/${endpoint}. Add spring-boot-starter-actuator and include it in management.endpoints.web.exposure.include.`}
        </p>
      );
    case "health":
      return (
        <table className={styles.actuatorTable} aria-label={tx("Health")}>
          <tbody>
            {loaded.rows.map((row) => (
              <tr key={row.name || "/"}>
                <th scope="row">{row.name || tx("Application")}</th>
                <td className={row.status === "UP" ? styles.actuatorUp : styles.actuatorDown}>{row.status}</td>
                <td className={styles.actuatorDetails}>{row.details.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "beans": {
      const count = beans.length;
      return (
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={tx("Find a bean by name or type…")}
            aria-label={tx("Find a bean")}
          />
          <p className={styles.actuatorCount}>{tx`${count} beans`}</p>
          <table className={styles.actuatorTable} aria-label={tx("Beans")}>
            <tbody>
              {beans.map((bean) => (
                <tr key={`${bean.context}/${bean.name}`}>
                  <th scope="row">{bean.name}</th>
                  <td className={styles.actuatorDetails}>{bean.type}</td>
                  <td className={styles.actuatorDetails}>{bean.scope}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }
    case "info":
      return <pre className={styles.actuatorInfo}>{loaded.text}</pre>;
  }
}
