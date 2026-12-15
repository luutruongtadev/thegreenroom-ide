import { executeAction, getAction, registerActions } from "@/platform/actions";
import { useProject } from "@/platform/project";
import type { RunConfig } from "@/platform/ipc";
import { registerMenuGroup, maybeEditorService, type MenuGroupContext } from "@/workbench/contributions";
import { promptInput } from "@/workbench/inputDialogs";
import { goGenerateConfig, goGenerateMenu } from "./goGenerate";
import { invalidateGoModules, loadGoModules } from "./goModules";
import { loadConfigs, startRun, useRun } from "./store";
import { showGoDependencyTree } from "./GoDependencyTreeDialog";

export type GoModuleOperation = "tidy" | "download" | "get" | "upgrade" | "sync" | "use";
const ACTIONS = {
  tidy: { id: "go.mod.tidy", title: "Go Mod Tidy" },
  get: { id: "go.mod.get", title: "Add Go Dependency…" },
  upgrade: { id: "go.mod.upgrade", title: "Upgrade Go Dependencies" },
  download: { id: "go.mod.download", title: "Download Go Modules", icon: "project-go" },
  sync: { id: "go.work.sync", title: "Sync Go Workspace" },
  use: { id: "go.work.use", title: "Add Directory to Go Workspace…" },
} as const;

function goArgs(operation: GoModuleOperation, input: string): string[] {
  switch (operation) {
    case "get":
      return ["get", "--", input];
    case "upgrade":
      return ["get", "-u", "./..."];
    case "use":
      return ["work", "use", "--", input];
    case "sync":
      return ["work", "sync"];
    default:
      return ["mod", operation];
  }
}

/**
 * The `go` command of a module operation on the selected `go.mod` / `go.work`. `input` is the
 * directory of `go work use` or the module query of `go get` (`example.com/m@v1.2.3`).
 */
export function goModuleCommand(operation: GoModuleOperation, path: string, input?: string): RunConfig | null {
  const workspace = operation === "sync" || operation === "use";
  if (!path.endsWith(workspace ? "/go.work" : "/go.mod") || path.includes("\0")) return null;
  const needsInput = operation === "use" || operation === "get";
  const value = input?.trim() ?? "";
  if (needsInput && (!value || value.includes("\0"))) return null;
  if (operation === "get" && /\s/.test(value)) return null;
  const args = goArgs(operation, operation === "use" ? input! : value);
  return {
    id: `go:${operation}:${path}`,
    name: `go ${args.filter((a) => a !== "--").join(" ")}`,
    kind: "go",
    command: "go",
    args,
    cwd: path.slice(0, path.lastIndexOf("/")),
    env: {},
    detected: true,
    isTest: false,
    debugAdapter: null,
  };
}

/** Download Go Modules is the shared install item (`run.installDependencies`). */
export function goModuleMenu(ctx: MenuGroupContext) {
  const path = ctx.paths.length === 1 ? ctx.paths[0]! : "";
  const operations: GoModuleOperation[] = path.endsWith("/go.mod")
    ? ["tidy", "get", "upgrade"]
    : path.endsWith("/go.work")
      ? ["sync", "use"]
      : [];
  return [
    ...operations.map((op) => ({ kind: "action" as const, action: ACTIONS[op].id, arg: { path } })),
    ...(path.endsWith("/go.mod") ? [{ kind: "action" as const, action: "go.mod.graph", arg: { path } }] : []),
  ];
}

export function registerGoActions(): () => void {
  const actions = registerActions([
    ...Object.entries(ACTIONS).map(([operation, spec]) => ({
      ...spec,
      category: "Go",
      when: "projectOpen",
      run: async ({ arg }: { arg?: unknown }) => {
        const params =
          arg && typeof arg === "object" ? (arg as { path?: string; directory?: string; module?: string }) : {};
        const path =
          typeof arg === "string"
            ? arg
            : typeof params.path === "string"
              ? params.path
              : (maybeEditorService()?.activePath() ?? "");
        let input = typeof params.directory === "string" ? params.directory : undefined;
        if (operation === "get" && typeof params.module === "string") input = params.module;
        if (operation === "use" && !input) {
          input =
            (await promptInput({
              title: "Add Directory to Go Workspace",
              label: "Module directory",
              initial: "./",
              hint: "Path relative to go.work, or an absolute directory containing go.mod",
            })) ?? undefined;
          if (!input) return;
        }
        if (operation === "get" && !input) {
          input =
            (await promptInput({
              title: "Add Go Dependency",
              label: "Module",
              hint: "A module path such as example.com/module, optionally with @version, @latest or @none to remove it",
              validate: (value) =>
                !value.trim() ? "Enter a module path" : /\s/.test(value.trim()) ? "A module path has no spaces" : null,
            })) ?? undefined;
          if (!input) return;
        }
        const config = goModuleCommand(operation as GoModuleOperation, path, input);
        if (!config) return;
        const root = useProject.getState().project?.root;
        await startRun(config, undefined, undefined, {
          onExit: () => {
            if (useProject.getState().project?.root !== root) return;
            invalidateGoModules();
            void loadGoModules(root ?? null, useRun.getState().configs);
            void loadConfigs();
            if (getAction("libraries.reload")) void executeAction("libraries.reload");
          },
        });
      },
    })),
    {
      id: "go.mod.graph",
      title: "Show Go Dependency Tree",
      category: "Go",
      when: "projectOpen",
      run: ({ arg }: { arg?: unknown }) => {
        const path =
          typeof arg === "string"
            ? arg
            : arg && typeof arg === "object" && "path" in arg && typeof arg.path === "string"
              ? arg.path
              : (maybeEditorService()?.activePath() ?? "");
        if (path.endsWith("/go.mod")) void showGoDependencyTree(path);
      },
    },
    ...(["file", "package"] as const).map((scope) => ({
      id: `go.generate.${scope}`,
      title: scope === "file" ? "Go Generate File" : "Go Generate Package",
      category: "Go",
      when: "projectOpen",
      run: async ({ arg }: { arg?: unknown }) => {
        const path =
          typeof arg === "string"
            ? arg
            : arg && typeof arg === "object" && "path" in arg && typeof arg.path === "string"
              ? arg.path
              : (maybeEditorService()?.activePath() ?? "");
        const config = goGenerateConfig(path, scope);
        if (config) await startRun(config);
      },
    })),
  ]);
  const menu = registerMenuGroup({
    id: "go.modules",
    menus: ["projectView", "editorTab", "editor"],
    items: (_menu, ctx) => [...goModuleMenu(ctx), ...goGenerateMenu(ctx)],
  });
  return () => {
    menu();
    actions();
  };
}
