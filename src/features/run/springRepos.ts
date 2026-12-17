import { call, commands, type RunConfig } from "@/platform/ipc";
import { tx } from "@/platform/i18n";
import { notifications } from "@/workbench/contributions";

function invalid(): never {
  throw new Error(tx("Check env/repos.json and import Spring repositories again."));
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

export function springConfigs(manifest: unknown, source: unknown): RunConfig[] {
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
  const seen = new Set<string>();
  return file.configurations.map((entry) => {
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
    const env = { ...common, ...variables(repo.env) };
    const name = typeof repo.name === "string" && repo.name.trim() ? repo.name.trim() : path;
    return {
      id: "greenroom:spring:" + path,
      name,
      kind: "spring-boot",
      command: "java",
      args: ["-cp", "${classpath}", mainClass],
      module: path,
      cwd: path,
      params: { module: path, mainClass },
      env,
      detected: true,
      isTest: false,
      debugAdapter: "java-debug",
    };
  });
}

// Only the manifest is generated. Read current environment values from the original file.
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
    const configs = springConfigs(JSON.parse(text), JSON.parse(await read("env/repos.json")));
    return await call(commands.runApplySettings(configs));
  } catch {
    if (required) invalid();
    notifications().notify({
      key: "spring-repos-invalid",
      level: "warning",
      title: tx("Check env/repos.json and import Spring repositories again."),
    });
    return [];
  }
}
