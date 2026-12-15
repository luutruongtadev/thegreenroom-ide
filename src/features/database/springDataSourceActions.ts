import { registerActions } from "@/platform/actions";
import { call, commands } from "@/platform/ipc";
import { tx } from "@/platform/i18n";
import { maybeEditorService, notifications, registerMenuGroup } from "@/workbench/contributions";
import { isSpringConfigFile, springDataSource } from "./springDataSources";
import { openSourceDialog } from "./store";

const ACTION = "db.springDataSource";

function targetPath(arg: unknown): string {
  if (typeof arg === "string") return arg;
  if (arg && typeof arg === "object" && "path" in arg && typeof arg.path === "string") return arg.path;
  return maybeEditorService()?.activePath() ?? "";
}

/** Add Data Source from Spring Config: the right-click menu of `application*.properties` / `application*.yml`. */
export function registerSpringDataSourceActions(): () => void {
  const actions = registerActions([
    {
      id: ACTION,
      title: "Add Data Source from Spring Config",
      category: "Database",
      icon: "db-table",
      keywords: ["spring", "datasource", "database"],
      when: "projectOpen",
      run: async ({ arg }) => {
        const path = targetPath(arg);
        if (!isSpringConfigFile(path)) return;
        const file = path.split("/").at(-1)!;
        let found = null;
        try {
          found = springDataSource(path, await call(commands.fsReadText(path)));
        } catch {
          // Unreadable: reported like a file without settings.
        }
        if (found) openSourceDialog(null, found.source, found.password);
        else
          notifications().notify({
            level: "info",
            title: "No data source in this file",
            body: tx`${file} has no spring.datasource.url with a value.`,
            key: "db-spring-config",
          });
      },
    },
  ]);
  const menu = registerMenuGroup({
    id: "database.springConfig",
    menus: ["projectView", "editorTab", "editor"],
    items: (_menu, ctx) =>
      ctx.paths.length === 1 && isSpringConfigFile(ctx.paths[0]!)
        ? [{ kind: "action" as const, action: ACTION, arg: { path: ctx.paths[0]! } }]
        : [],
  });
  return () => {
    menu();
    actions();
  };
}
