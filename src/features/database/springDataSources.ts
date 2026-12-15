/**
 * Spring Boot's data source settings (`spring.datasource.url`, `username`, `password`) in an
 * `application*.properties` or `application*.yml` file, as a new data source for the Database
 * tool. Placeholders keep their default (`${DB_URL:jdbc:postgresql://localhost/app}`); one
 * without a default leaves the setting out.
 */
import { parseSourceUrl } from "./model";
import type { DataSource } from "@/bindings";

export interface SpringDataSource {
  source: Partial<DataSource>;
  password: string | null;
}

const KEYS = {
  url: ["spring.datasource.url", "spring.datasource.jdbc-url", "spring.datasource.hikari.jdbc-url"],
  username: ["spring.datasource.username", "spring.datasource.hikari.username"],
  password: ["spring.datasource.password", "spring.datasource.hikari.password"],
} as const;

/** Whether `path` names a Spring Boot configuration file (`application.yml`, `application-dev.properties`, …). */
export function isSpringConfigFile(path: string): boolean {
  return /(^|\/)(application|bootstrap)(-[^/]+)?\.(properties|ya?ml)$/.test(path);
}

function unquote(value: string): string {
  const v = value.trim();
  return v.length >= 2 && (v[0] === '"' || v[0] === "'") && v.at(-1) === v[0] ? v.slice(1, -1) : v;
}

/** `${NAME:default}` → `default`; null when a placeholder has no default. */
function resolvePlaceholders(value: string): string | null {
  let missing = false;
  const resolved = value.replace(/\$\{([^}:]*)(?::([^}]*))?\}/g, (_m, _name: string, fallback?: string) => {
    if (fallback === undefined) missing = true;
    return fallback ?? "";
  });
  return missing ? null : resolved;
}

/** `key=value` / `key: value` lines; later lines win, as in Spring. */
function propertiesSettings(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    const m = /^([^=:\s]+)\s*[=:]\s*(.*)$/.exec(line);
    if (m) out.set(m[1]!.toLowerCase(), m[2]!.trim());
  }
  return out;
}

/** Block-style YAML mappings flattened to dotted keys; only the first document, which applies without a profile. */
function yamlSettings(text: string): Map<string, string> {
  const out = new Map<string, string>();
  const stack: Array<{ indent: number; key: string }> = [];
  for (const raw of text.split(/\r?\n/)) {
    if (/^---/.test(raw) && (out.size || stack.length)) break;
    const content = raw.replace(/\s+#.*$/, "");
    if (!content.trim() || content.trimStart().startsWith("#") || content.trimStart().startsWith("-")) continue;
    const indent = content.length - content.trimStart().length;
    const m = /^([^:]+?):(?:\s+(.*))?$/.exec(content.trim());
    if (!m) continue;
    while (stack.length && stack.at(-1)!.indent >= indent) stack.pop();
    const key = [...stack.map((s) => s.key), unquote(m[1]!)].join(".").toLowerCase();
    const value = m[2]?.trim();
    if (value) out.set(key, unquote(value));
    else stack.push({ indent, key: unquote(m[1]!) });
  }
  return out;
}

function setting(settings: Map<string, string>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = settings.get(key);
    if (value !== undefined) return resolvePlaceholders(unquote(value));
  }
  return null;
}

/** The data source a Spring configuration file declares, or null without a usable `spring.datasource.url`. */
export function springDataSource(path: string, text: string): SpringDataSource | null {
  const settings = /\.ya?ml$/.test(path) ? yamlSettings(text) : propertiesSettings(text);
  const url = setting(settings, KEYS.url);
  if (!url) return null;
  const parsed = parseSourceUrl(url);
  const source: Partial<DataSource> = parsed?.source ?? { driver: "jdbc", url, urlOnly: true };
  const user = setting(settings, KEYS.username);
  const file = path.split("/").at(-1)!;
  return {
    source: { ...source, ...(user ? { user } : {}), name: source.database ? `${source.database} (${file})` : file },
    password: setting(settings, KEYS.password) || parsed?.password || null,
  };
}
