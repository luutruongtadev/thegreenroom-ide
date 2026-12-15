/**
 * Spring Boot Actuator responses (`/actuator/health`, `/actuator/beans`, `/actuator/info`) of a
 * running application, read into what the Actuator dialog shows.
 */

export type ActuatorEndpoint = "health" | "beans" | "info";

export interface HealthRow {
  /** `db`, `diskSpace`, `db.primary` for a nested component; "" for the application itself. */
  name: string;
  status: string;
  /** Short `key: value` details (`database: PostgreSQL`); nested objects are left out. */
  details: string[];
}

export interface BeanRow {
  name: string;
  type: string;
  scope: string;
  context: string;
  dependencies: readonly string[];
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function parse(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function scalarDetails(details: unknown): string[] {
  if (!isObject(details)) return [];
  return Object.entries(details).flatMap(([k, v]) =>
    v === null || isObject(v) || Array.isArray(v) ? [] : [`${k}: ${String(v)}`],
  );
}

/** The application's status, then each component (and nested component) with its own. */
export function healthRows(body: string): HealthRow[] | null {
  const json = parse(body);
  if (!isObject(json) || typeof json.status !== "string") return null;
  const rows: HealthRow[] = [{ name: "", status: json.status, details: scalarDetails(json.details) }];
  const visit = (components: unknown, prefix: string) => {
    if (!isObject(components)) return;
    for (const [name, value] of Object.entries(components)) {
      if (!isObject(value)) continue;
      const full = prefix ? `${prefix}.${name}` : name;
      rows.push({
        name: full,
        status: typeof value.status === "string" ? value.status : "UNKNOWN",
        details: scalarDetails(value.details),
      });
      visit(value.components, full);
    }
  };
  // Spring Boot 2.2 and later; components are only listed with show-components / show-details.
  visit(json.components, "");
  return rows;
}

/** Every bean of every application context, by name. */
export function beanRows(body: string): BeanRow[] | null {
  const json = parse(body);
  if (!isObject(json) || !isObject(json.contexts)) return null;
  const rows: BeanRow[] = [];
  for (const [context, value] of Object.entries(json.contexts)) {
    if (!isObject(value) || !isObject(value.beans)) continue;
    for (const [name, bean] of Object.entries(value.beans)) {
      if (!isObject(bean)) continue;
      rows.push({
        name,
        type: typeof bean.type === "string" ? bean.type : "",
        scope: typeof bean.scope === "string" ? bean.scope : "",
        context,
        dependencies: Array.isArray(bean.dependencies) ? bean.dependencies.filter((d) => typeof d === "string") : [],
      });
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** Beans whose name or type contains `query` (case-insensitive). */
export function filterBeans(beans: readonly BeanRow[], query: string): BeanRow[] {
  const q = query.trim().toLowerCase();
  return q ? beans.filter((b) => b.name.toLowerCase().includes(q) || b.type.toLowerCase().includes(q)) : [...beans];
}

/** `/actuator/info` pretty-printed; null when it is not JSON. */
export function infoText(body: string): string | null {
  const json = parse(body);
  return json === null ? null : JSON.stringify(json, null, 2);
}

/** Whether a run configuration starts a Spring Boot application (its own type, `spring-boot:run`, `bootRun`). */
export function isSpringBootRun(config: { kind: string; args: readonly string[] }): boolean {
  if (config.kind === "spring-boot") return true;
  if (config.kind === "maven")
    return config.args.some((a) => a === "spring-boot:run" || /:spring-boot-maven-plugin:[^:]*:run$/.test(a));
  if (config.kind === "gradle") return config.args.some((a) => /(^|:)bootRun$/.test(a));
  return false;
}
