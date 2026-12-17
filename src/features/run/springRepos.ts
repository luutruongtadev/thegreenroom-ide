import { toBase64 } from "@/platform/base64";
import { call, commands, isErrorKind, type RunConfig } from "@/platform/ipc";
import { tx } from "@/platform/i18n";
import { notifications } from "@/workbench/contributions";

const INVALID_REPOS = "Check env/repos.json and import Spring repositories again.";

function invalid(): never {
  throw new Error(tx(INVALID_REPOS));
}

function parseConfig(text: string, message: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // JSON.parse errors can quote environment values from the source.
    throw new Error(tx(message));
  }
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function variables(value: unknown): Record<string, string> {
  if (value === undefined) return {};
  return Object.fromEntries(
    Object.entries(record(value)).map(([key, val]) => {
      if (!key || /[=\0]/.test(key) || typeof val !== "string" || val.includes("\0")) invalid();
      return [key, val];
    }),
  );
}

export const SPRING_ENV_FILE = "env/env.json";
export const SPRING_IMPORT_ACTION = "plugin.greenroom.spring-repos.import-repos";
const CONFIG_PREFIX = "greenroom:spring:";
const ENV_SEPARATOR = ":environment:";
const INVALID_ENV = "Check env/env.json. Use named environments and string values.";

export async function ensureSpringEnvFile(root: string): Promise<string> {
  const path = root + "/" + SPRING_ENV_FILE;
  const template = { env: {}, environments: { local: {}, staging: {}, production: {} } };
  const bytes = new TextEncoder().encode(JSON.stringify(template, null, 2) + "\n");
  try {
    await call(commands.fsCreateFileBytes(path, toBase64(bytes)));
  } catch (error) {
    if (!isErrorKind(error, "alreadyExists")) throw error;
  }
  return path;
}

export function springEnvironment(id: string): string | undefined {
  if (id.startsWith(CONFIG_PREFIX) && id.includes(ENV_SEPARATOR)) return id.split(ENV_SEPARATOR)[1];
}

function environments(settings: unknown, paths: ReadonlyMap<unknown, unknown>) {
  if (settings === undefined) return [{ name: "", shared: {}, modules: new Map<string, Record<string, string>>() }];
  try {
    const file = record(settings);
    const shared = variables(file.env);
    const entries = Object.entries(record(file.environments));
    if (!entries.length) invalid();
    return entries.map(([name, value]) => {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name)) invalid();
      const profile = record(value);
      const modules = new Map(
        Object.entries(profile.repos === undefined ? {} : record(profile.repos)).map(([path, env]) => {
          if (!paths.has(path)) invalid();
          return [path, variables(env)] as const;
        }),
      );
      return { name, shared: { ...shared, ...variables(profile.env) }, modules };
    });
  } catch {
    throw new Error(tx(INVALID_ENV));
  }
}

export function springConfigs(manifest: unknown, source: unknown, settings?: unknown): RunConfig[] {
  const file = record(manifest);
  const repos = Array.isArray(source) ? source : record(source).repos;
  if (
    file.format !== "greenroom.spring.v1" ||
    !Array.isArray(file.configurations) ||
    !Array.isArray(repos) ||
    !repos.length ||
    repos.length !== file.configurations.length
  )
    invalid();
  const common = Array.isArray(source) ? {} : variables(record(source).env);
  const byPath = new Map(repos.map((r) => [record(r).path, record(r)]));
  const profiles = environments(settings, byPath);
  const seen = new Set<string>();
  return file.configurations.flatMap((entry): RunConfig[] => {
    const { path, mainClass } = record(entry);
    if (
      typeof path !== "string" ||
      path
        .split("/")
        .some((part) => !/^[-a-zA-Z0-9_ .]+$/.test(part) || part === "." || part === ".." || part.trim() !== part) ||
      typeof mainClass !== "string" ||
      !/^[$A-Za-z_][$\w]*(\.[$A-Za-z_][$\w]*)*$/.test(mainClass) ||
      seen.has(path.toLowerCase())
    )
      invalid();
    seen.add(path.toLowerCase());
    const repo = byPath.get(path);
    if (!repo || (repo.mainClass !== undefined && repo.mainClass !== mainClass)) invalid();
    const base = { ...common, ...variables(repo.env) };
    const name = typeof repo.name === "string" && repo.name.trim() ? repo.name.trim() : path;
    return profiles.map((profile) => ({
      id: CONFIG_PREFIX + path + (profile.name ? ENV_SEPARATOR + profile.name : ""),
      name: profile.name ? `${name} [${profile.name}]` : name,
      kind: "spring-boot",
      command: "java",
      args: ["-cp", "${classpath}", mainClass],
      module: path,
      cwd: path,
      params: { module: path, mainClass },
      env: { ...base, ...profile.shared, ...profile.modules.get(path) },
      detected: true,
      isTest: false,
      debugAdapter: "java-debug",
    }));
  });
}

async function readSpringEnvironment(read: (path: string) => Promise<string>): Promise<unknown> {
  try {
    return parseConfig(await read(SPRING_ENV_FILE), INVALID_ENV);
  } catch (error) {
    if (isErrorKind(error, "notFound")) return undefined;
    throw new Error(tx(INVALID_ENV), { cause: error });
  }
}

export async function readSpringConfigs(root: string, required = false): Promise<RunConfig[]> {
  const read = (file: string) => call(commands.fsReadText(root + "/" + file));
  let text: string;
  try {
    text = await read(".run/greenroom-spring.json");
  } catch {
    if (required) invalid();
    return [];
  }
  try {
    const [source, settings] = await Promise.all([read("env/repos.json"), readSpringEnvironment(read)]);
    const configs = springConfigs(parseConfig(text, INVALID_REPOS), parseConfig(source, INVALID_REPOS), settings);
    return await call(commands.runApplySettings(configs));
  } catch (error) {
    if (required) throw error;
    notifications().notify({
      key: "spring-repos-invalid",
      level: "warning",
      title: error instanceof Error ? error.message : tx(INVALID_REPOS),
    });
    return [];
  }
}
