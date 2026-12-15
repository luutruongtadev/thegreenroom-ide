import { expect, ipcCalls, stubDesktop, test } from "./fixtures";

interface Saved {
  configs: {
    name: string;
    params: Record<string, string>;
    env: Record<string, string>;
    cwd: string | null;
  }[];
}

test("Copy Configuration keeps the original and the copy apart through saving", async ({ workbench: page }) => {
  await stubDesktop(page);
  await page.evaluate(async () => {
    // The backend's store: what was saved is what the next load (and a reopened project) reads.
    let stored: unknown[] = [];
    window.__ipc.handlers.run_save_configs = ({ configs }) => {
      stored = configs as unknown[];
      return null;
    };
    window.__ipc.handlers.run_configs = () => stored;
    window.__ipc.handlers.find_files = () => [];
    const runModule = "/src/features/run/store.ts";
    const { useRun } = await import(/* @vite-ignore */ runModule);
    useRun.setState({
      configs: [
        {
          id: "app:orders",
          name: "Orders",
          kind: "application",
          command: "java",
          args: [],
          params: { mainClass: "com.acme.Orders", programArgs: "--port 8080" },
          env: { MODE: "dev" },
          cwd: "/dev/acme-api",
          detected: false,
          isTest: false,
          debugAdapter: "java-debug",
        },
      ],
      editTarget: "app:orders",
      loaded: true,
      editorOpen: true,
    });
  });
  const dialog = page.getByRole("dialog", { name: "Run/Debug Configurations", exact: true });
  await dialog.getByRole("button", { name: "Copy Configuration" }).click();
  await expect(dialog.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Orders (copy)");

  await dialog.getByRole("textbox", { name: "Program arguments", exact: true }).fill("--port 9090");
  const env = dialog.getByRole("textbox", { name: "Environment variables", exact: true });
  await env.fill("MODE=staging");
  await env.press("Tab");
  const cwd = dialog.getByRole("textbox", { name: "Working directory", exact: true });
  await cwd.fill("/dev/acme-api/orders");
  await cwd.press("Tab");

  // The original is unchanged.
  await dialog.getByRole("treeitem", { name: /^Orders user$/ }).click();
  await expect(dialog.getByRole("textbox", { name: "Program arguments", exact: true })).toHaveValue("--port 8080");

  await dialog.getByRole("button", { name: "OK" }).click();
  await expect(dialog).toBeHidden();
  const saved = (await ipcCalls(page, "run_save_configs")).at(-1) as unknown as Saved;
  const byName = Object.fromEntries(saved.configs.map((c) => [c.name, c]));
  expect(byName.Orders).toMatchObject({
    params: { programArgs: "--port 8080" },
    env: { MODE: "dev" },
    cwd: "/dev/acme-api",
  });
  expect(byName["Orders (copy)"]).toMatchObject({
    params: { programArgs: "--port 9090" },
    env: { MODE: "staging" },
    cwd: "/dev/acme-api/orders",
  });

  // Reopening the project reads them back from what was saved; each launches with its own values.
  const reloaded = await page.evaluate(async () => {
    const runModule = "/src/features/run/store.ts";
    const typesModule = "/src/features/run/jvmTypes.ts";
    const { loadConfigs, useRun } = await import(/* @vite-ignore */ runModule);
    const { applicationType } = await import(/* @vite-ignore */ typesModule);
    useRun.setState({ configs: [], loaded: false });
    await loadConfigs();
    return useRun
      .getState()
      .configs.map((c: { name: string; params: Record<string, string>; env: object; cwd: string }) => [
        c.name,
        applicationType.commandLine(c.params).args.join(" "),
        c.env,
        c.cwd,
      ]);
  });
  expect(reloaded).toEqual([
    ["Orders", "-cp ${classpath} com.acme.Orders --port 8080", { MODE: "dev" }, "/dev/acme-api"],
    ["Orders (copy)", "-cp ${classpath} com.acme.Orders --port 9090", { MODE: "staging" }, "/dev/acme-api/orders"],
  ]);
});
