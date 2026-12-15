import type { Page } from "@playwright/test";
import { expect, ipcCalls, stubDesktop, test } from "./fixtures";

const ROOT = "/dev/acme-api";
const RESOURCES = `${ROOT}/src/main/resources`;

async function openSpringBootConfiguration(page: Page, activeProfiles: string) {
  await stubDesktop(page);
  await page.evaluate(
    async ({ root, resources, activeProfiles }) => {
      const files = [
        `${resources}/application.yml`,
        `${resources}/application-dev.yml`,
        `${resources}/application-prod.yml`,
        `${resources}/config/application-local.properties`,
      ];
      window.__ipc.handlers.fs_read_dir = ({ path }) => {
        const dir = String(path);
        const names = new Set<string>();
        for (const f of files) {
          if (!f.startsWith(`${dir}/`)) continue;
          names.add(f.slice(dir.length + 1).split("/")[0]!);
        }
        return [...names].map((name) => ({
          path: `${dir}/${name}`,
          name,
          kind: name.includes(".") ? "file" : "dir",
          size: 0,
          mtimeMs: 0,
          ignored: false,
          excluded: false,
        }));
      };
      window.__ipc.handlers.run_save_configs = () => null;
      const runModule = "/src/features/run/store.ts";
      const { useRun } = await import(/* @vite-ignore */ runModule);
      useRun.setState({
        configs: [
          {
            id: "boot:shop",
            name: "ShopApplication",
            kind: "spring-boot",
            command: "java",
            args: [],
            params: { mainClass: "com.acme.ShopApplication", module: ".", activeProfiles },
            env: {},
            cwd: root,
            detected: false,
            isTest: false,
            debugAdapter: "java-debug",
          },
        ],
        editTarget: "boot:shop",
        loaded: true,
        editorOpen: true,
      });
    },
    { root: ROOT, resources: RESOURCES, activeProfiles },
  );
  return page.getByRole("dialog", { name: "Run/Debug Configurations", exact: true });
}

test("chooses Spring profiles found in application-<profile> files and keeps typed ones", async ({
  workbench: page,
}) => {
  const dialog = await openSpringBootConfiguration(page, "dev, custom");
  const field = dialog.getByRole("textbox", { name: "Active profiles", exact: true });
  await expect(field).toHaveValue("dev, custom");

  const choose = dialog.getByRole("button", { name: "Choose Active profiles", exact: true });
  await choose.click();
  const menu = page.getByRole("menu", { name: "Active profiles", exact: true });
  await expect(menu.getByRole("menuitemcheckbox")).toHaveText(["dev", "local", "prod", "custom"]);
  await expect(menu.getByRole("menuitemcheckbox", { name: "dev" })).toHaveAttribute("aria-checked", "true");
  await expect(menu.getByRole("menuitemcheckbox", { name: "custom" })).toHaveAttribute("aria-checked", "true");

  // A toggle leaves the menu open, like IDEA's multi-choice popups.
  await menu.getByRole("menuitemcheckbox", { name: "prod" }).click();
  await expect(field).toHaveValue("dev,custom,prod");
  await menu.getByRole("menuitemcheckbox", { name: "custom" }).click();
  await expect(field).toHaveValue("dev,prod");
  await expect(menu).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  // From the keyboard: Enter opens, the first profile is active, Enter toggles, Escape returns focus.
  await page.mouse.move(0, 0);
  await choose.focus();
  await page.keyboard.press("Enter");
  await expect(menu.getByRole("menuitemcheckbox", { name: "dev" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("prod");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(choose).toBeFocused();

  // Free text still works.
  await field.fill("prod,eu-west");
  await choose.click();
  await expect(menu.getByRole("menuitemcheckbox", { name: "eu-west" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
});

test("opens a profile's configuration file, applying the dialog first", async ({ workbench: page }) => {
  const dialog = await openSpringBootConfiguration(page, "dev");
  await dialog.getByRole("button", { name: "Choose Active profiles", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Active profiles", exact: true });
  await menu.getByRole("menuitemcheckbox", { name: "prod" }).click();
  await menu.getByRole("menuitem", { name: "Open Configuration File" }).click();
  const files = page.getByRole("menuitemcheckbox", { name: /application/ });
  await expect(files).toHaveText([
    "src/main/resources/application.yml",
    "src/main/resources/application-dev.yml",
    "src/main/resources/config/application-local.properties",
    "src/main/resources/application-prod.yml",
  ]);
  // Checked: read for this run (the base file always is).
  await expect(files.nth(0)).toHaveAttribute("aria-checked", "true");
  await expect(files.nth(2)).toHaveAttribute("aria-checked", "false");
  await files.nth(3).click();

  await expect(dialog).toBeHidden();
  const saved = (await ipcCalls(page, "run_save_configs")).at(-1) as { configs: { params: Record<string, string> }[] };
  expect(saved.configs[0]!.params.activeProfiles).toBe("dev,prod");
  await expect(page.getByRole("tab", { name: /application-prod\.yml/ })).toBeVisible();
});
