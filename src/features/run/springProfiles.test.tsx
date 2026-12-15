import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

/** Directory → file names of a fake project. */
const tree = vi.hoisted(() => new Map<string, string[]>());

vi.mock("@/platform/ipc", async (importOriginal) => {
  const ipc = await importOriginal<typeof import("@/platform/ipc")>();
  return {
    ...ipc,
    commands: {
      ...ipc.commands,
      fsReadDir: (path: string) => ({ readDir: path }),
    },
    call: (request: unknown) => {
      const dir = (request as { readDir?: string }).readDir;
      if (dir === undefined) return ipc.call(request as never);
      const names = tree.get(dir);
      if (!names) return Promise.reject(new Error(`not found: ${dir}`));
      return Promise.resolve(
        names.map((name) => ({
          name,
          path: `${dir}/${name}`,
          kind: name.includes(".") ? "file" : "dir",
        })),
      );
    },
  };
});

import type { RunConfig } from "@/platform/ipc";
import { useProject } from "@/platform/project";
import { useBuildPresentation } from "@/platform/projectPresentation";
import { ConfigForm } from "./ConfigForm";
import { springBootType } from "./jvmTypes";
import { profileModuleDirs, profileOfFile, springProfileChoices, toggleProfile } from "./springProfiles";

const ROOT = "/work/shop";

const boot = (params: Record<string, string>): RunConfig => ({
  id: "boot",
  name: "Shop",
  kind: "spring-boot",
  command: "java",
  args: [],
  cwd: null,
  env: {},
  detected: false,
  isTest: false,
  debugAdapter: "java-debug",
  params: { mainClass: "shop.App", ...params },
});

beforeEach(() => {
  tree.clear();
  tree.set(`${ROOT}/api/src/main/resources`, ["application.yml", "application-dev.yml", "application-prod.properties"]);
  tree.set(`${ROOT}/api/src/main/resources/config`, ["application-local.yaml", "logback.xml"]);
  tree.set(`${ROOT}/api`, ["pom.xml", "src"]);
  tree.set(`${ROOT}/worker/src/main/resources`, ["application-batch.yml"]);
  useProject.setState({ project: { root: ROOT } as never });
  useBuildPresentation.setState({
    modules: new Map([
      ["api", "maven"],
      ["worker", "maven"],
    ]),
  });
});

afterEach(cleanup);

describe("Spring profile files", () => {
  it("reads the profile from application-<profile> configuration files only", () => {
    expect(profileOfFile("application-dev.yml")).toBe("dev");
    expect(profileOfFile("application-us-east.properties")).toBe("us-east");
    expect(profileOfFile("application.yaml")).toBe("");
    expect(profileOfFile("application-dev.xml")).toBeNull();
    expect(profileOfFile("bootstrap-dev.yml")).toBeNull();
  });

  it("toggles a profile in the comma-separated text, keeping the others", () => {
    expect(toggleProfile("", "dev")).toBe("dev");
    expect(toggleProfile("dev, local", "prod")).toBe("dev,local,prod");
    expect(toggleProfile(" dev , local", "dev")).toBe("local");
  });

  it("looks in the configuration's module, else its working directory, else every module", () => {
    expect(profileModuleDirs(boot({ module: "api" }), ROOT, ["api", "worker"])).toEqual([`${ROOT}/api`]);
    expect(profileModuleDirs(boot({ module: "." }), ROOT, ["api"])).toEqual([ROOT]);
    expect(profileModuleDirs({ params: {}, cwd: "/other/app" }, ROOT, ["api"])).toEqual(["/other/app"]);
    expect(profileModuleDirs({ params: {}, cwd: "$MODULE_DIR$" }, ROOT, ["", "api"])).toEqual([ROOT, `${ROOT}/api`]);
    expect(profileModuleDirs({ params: {}, cwd: null }, ROOT, [])).toEqual([ROOT]);
  });

  it("offers the module's profiles and its configuration files, base file first", async () => {
    const { values, files } = await springProfileChoices(boot({ module: "api" }));
    expect(values).toEqual(["dev", "local", "prod"]);
    expect(files).toEqual([
      { path: `${ROOT}/api/src/main/resources/application.yml`, value: null },
      {
        path: `${ROOT}/api/src/main/resources/application-dev.yml`,
        value: "dev",
      },
      {
        path: `${ROOT}/api/src/main/resources/config/application-local.yaml`,
        value: "local",
      },
      {
        path: `${ROOT}/api/src/main/resources/application-prod.properties`,
        value: "prod",
      },
    ]);
  });

  it("offers every module's profiles when the configuration finds its module by main class", async () => {
    expect((await springProfileChoices(boot({}))).values).toEqual(["batch", "dev", "local", "prod"]);
  });
});

describe("Active profiles field", () => {
  const renderForm = (params: Record<string, string>) => {
    const onChange = vi.fn();
    const onOpenFile = vi.fn();
    render(
      <ConfigForm
        config={boot(params)}
        all={[]}
        type={springBootType}
        errors={{}}
        onChange={onChange}
        onOpenFile={onOpenFile}
        modifyRequest={0}
      />,
    );
    return { onChange, onOpenFile };
  };

  it("lists the found profiles, checked when active, and toggles one on click", async () => {
    const { onChange } = renderForm({
      module: "api",
      activeProfiles: "dev,custom",
    });
    fireEvent.click(screen.getByRole("button", { name: "Choose Active profiles" }));
    const dev = await screen.findByRole("menuitemcheckbox", { name: /dev/ });
    expect(dev.getAttribute("aria-checked")).toBe("true");
    // A typed profile without a file stays listed, so it can be unchecked here too.
    expect(screen.getByRole("menuitemcheckbox", { name: /custom/ }).getAttribute("aria-checked")).toBe("true");
    const prod = screen.getByRole("menuitemcheckbox", { name: /prod/ });
    expect(prod.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(prod);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({
          params: expect.objectContaining({
            activeProfiles: "dev,custom,prod",
          }),
        }),
      ),
    );
  });

  it("opens a profile's configuration file", async () => {
    const { onOpenFile } = renderForm({ module: "api", activeProfiles: "dev" });
    fireEvent.click(screen.getByRole("button", { name: "Choose Active profiles" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /Open Configuration File/ }));
    fireEvent.click(
      await screen.findByRole("menuitemcheckbox", {
        name: /application-dev\.yml/,
      }),
    );
    expect(onOpenFile).toHaveBeenCalledWith(`${ROOT}/api/src/main/resources/application-dev.yml`);
  });

  it("says when the module has no profile files", async () => {
    tree.clear();
    renderForm({ module: "api" });
    fireEvent.click(screen.getByRole("button", { name: "Choose Active profiles" }));
    expect(await screen.findByText("No profiles found")).toBeTruthy();
  });
});
