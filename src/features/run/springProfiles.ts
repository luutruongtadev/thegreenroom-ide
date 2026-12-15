/**
 * Spring Boot profiles offered by a run configuration's "Active profiles" field: the
 * `application-<profile>.properties|yml|yaml` files where Spring Boot looks for them by default
 * (`classpath:/`, `classpath:/config/`, `./`, `./config/`) in the module the configuration runs.
 */
import { call, commands, type RunConfig } from "@/platform/ipc";
import { useProject } from "@/platform/project";
import { useBuildPresentation } from "@/platform/projectPresentation";
import type { RunConfigListChoices } from "@/workbench/contributions";

const CONFIG_FILE = /^application(?:-(.+))?\.(?:properties|ya?ml)$/;
const LOCATIONS = ["src/main/resources", "src/main/resources/config", "", "config"];

/** The profile a file name configures; "" for the base `application.*` file, null for any other file. */
export function profileOfFile(name: string): string | null {
  const m = CONFIG_FILE.exec(name);
  return m ? (m[1] ?? "") : null;
}

/** Profile names in a comma-separated field, trimmed, without blanks. */
export function parseProfiles(text: string | undefined): string[] {
  return (text ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

/** `text` with `profile` removed when it is listed, otherwise appended. */
export function toggleProfile(text: string | undefined, profile: string): string {
  const list = parseProfiles(text);
  return (list.includes(profile) ? list.filter((p) => p !== profile) : [...list, profile]).join(",");
}

const join = (dir: string, rel: string) => (rel ? `${dir.replace(/\/+$/, "")}/${rel}` : dir);
const absolute = (root: string, path: string) => (/^(\/|[A-Za-z]:[\\/])/.test(path) ? path : join(root, path));

/**
 * The module directories a configuration's profiles come from: its module (Spring Boot), its
 * project directory or working directory (Maven, Gradle), else every build module.
 */
export function profileModuleDirs(
  config: Pick<RunConfig, "cwd" | "params">,
  root: string,
  modules: Iterable<string>,
): string[] {
  const p = config.params ?? {};
  const module = p.module?.trim();
  if (module) return [module === "." ? root : absolute(root, module)];
  const dir = p.projectDir?.trim() || (config.cwd && !config.cwd.includes("$") ? config.cwd : "");
  if (dir) return [absolute(root, dir)];
  const all = [...modules].map((m) => (m ? join(root, m) : root));
  return all.length ? [...new Set(all)] : [root];
}

/** Spring configuration files under `dirs`, base files first, then by profile and path. */
export async function springConfigFiles(dirs: readonly string[]): Promise<{ profile: string; path: string }[]> {
  const found = await Promise.all(
    dirs.flatMap((dir) =>
      LOCATIONS.map(async (loc) => {
        const entries = await call(commands.fsReadDir(join(dir, loc))).catch(() => []);
        return entries.flatMap((e) => {
          const profile = e.kind === "dir" ? null : profileOfFile(e.name);
          return profile === null ? [] : [{ profile, path: e.path }];
        });
      }),
    ),
  );
  const seen = new Set<string>();
  return found
    .flat()
    .filter((f) => !seen.has(f.path) && !!seen.add(f.path))
    .sort((a, b) => a.profile.localeCompare(b.profile) || a.path.localeCompare(b.path));
}

/** The "Active profiles" field's choices: profiles of the configuration's module and their files. */
export const springProfileChoices: RunConfigListChoices = async (config) => {
  const root = useProject.getState().project?.root;
  if (!root) return { values: [], files: [] };
  const modules = useBuildPresentation.getState().modules.keys();
  const files = await springConfigFiles(profileModuleDirs(config, root, modules));
  const values = [...new Set(files.map((f) => f.profile).filter(Boolean))];
  return {
    values,
    files: files.map((f) => ({ path: f.path, value: f.profile || null })),
  };
};
