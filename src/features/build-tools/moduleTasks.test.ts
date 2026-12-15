import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { registerActions } from "@/platform/actions";
import type { GradleModel, MavenModel, MavenProject, RunConfig } from "@/platform/ipc";
import { filterModuleTasks, moduleTasks } from "./model";
import { moduleTaskItems } from "./runAnything";
import { useBuild } from "./store";

function pom(over: Partial<MavenProject>): MavenProject {
  return {
    pom: "pom.xml",
    dir: "",
    groupId: "demo",
    artifactId: "shop",
    version: "1.0",
    packaging: "pom",
    displayName: "shop",
    parent: null,
    modules: [],
    aggregated: false,
    plugins: [],
    dependencies: [],
    profiles: [],
    javaVersion: 21,
    sourceEncoding: null,
    command: "/p/mvnw",
    options: [],
    env: {},
    ...over,
  };
}

const springBoot = {
  groupId: "org.springframework.boot",
  artifactId: "spring-boot-maven-plugin",
  version: "3.3.0",
  prefix: "spring-boot",
  goals: ["run"],
};

const maven = {
  projects: [
    pom({ modules: ["services/api/pom.xml", "web/pom.xml"] }),
    pom({
      pom: "services/api/pom.xml",
      dir: "services/api",
      artifactId: "api",
      displayName: "Shop API",
      packaging: "jar",
      aggregated: true,
      plugins: [springBoot],
    }),
    pom({ pom: "web/pom.xml", dir: "web", artifactId: "web", displayName: "web", packaging: "jar", aggregated: true }),
  ],
  profiles: [],
  syncedAt: null,
} as unknown as MavenModel;

const task = (name: string) => ({ name, group: "verification", description: null });
const gradle: GradleModel = {
  dir: "",
  projects: [
    { path: ":", name: "shop", dir: "", buildFile: "build.gradle.kts", tasks: [task("wrapper")] },
    { path: ":api", name: "api", dir: "api", buildFile: null, tasks: [task("test"), task("testClasses")] },
    { path: ":web", name: "web", dir: "web", buildFile: null, tasks: [task("test")] },
  ],
  javaVersion: 21,
  command: "/p/gradlew",
  env: {},
  syncedAt: null,
  stale: false,
  syncError: null,
};

describe("goals and tasks by module", () => {
  it("lists each module's phases and plugin goals, and each Gradle project's tasks, with the module path", () => {
    const all = moduleTasks({ maven, gradle: [gradle] });
    const tests = all.filter((t) => t.task === "test");
    expect(tests.map((t) => [t.tool, t.module, t.path])).toEqual([
      ["maven", "shop", "."],
      ["maven", "Shop API", "services/api"],
      ["maven", "web", "web"],
      ["gradle", ":api", "api"],
      ["gradle", ":web", "web"],
    ]);
    expect(all.some((t) => t.task === "spring-boot:run" && t.path === "services/api")).toBe(true);
    expect(all.some((t) => t.task === "spring-boot:run" && t.path === "web")).toBe(false);
  });

  it("filters by task name and by module name or path, exact names first", () => {
    const all = moduleTasks({ gradle: [gradle] });
    expect(filterModuleTasks(all, "test").map((t) => `${t.module}:${t.task}`)).toEqual([
      ":api:test",
      ":web:test",
      ":api:testClasses",
    ]);
    expect(filterModuleTasks(all, "web test").map((t) => `${t.module}:${t.task}`)).toEqual([":web:test"]);
    expect(filterModuleTasks(all, "TEST api").map((t) => `${t.module}:${t.task}`)).toEqual([
      ":api:test",
      ":api:testClasses",
    ]);
    // A module name alone matches no task.
    expect(filterModuleTasks(all, "web")).toEqual([]);
  });
});

describe("Run Anything rows by module", () => {
  const runs: RunConfig[] = [];
  let dispose: () => void = () => {};

  beforeEach(() => {
    runs.length = 0;
    dispose = registerActions([
      {
        id: "run.runConfig",
        title: "Run",
        run: ({ arg }) => void runs.push((arg as { config: RunConfig }).config),
      },
    ]);
  });

  afterEach(() => {
    dispose();
    useBuild.setState({ model: null });
  });

  it("two Maven modules with the same goal: shows each module's path and runs in the chosen one", async () => {
    useBuild.setState({ model: { maven, gradle: [] } as never });
    const items = moduleTaskItems("test").filter((i) => i.label === "mvn test");
    expect(items.map((i) => i.detail)).toEqual(["shop", "Shop API · services/api", "web"]);
    expect(new Set(items.map((i) => i.key)).size).toBe(3);
    expect(items.every((i) => i.addToHistory === false)).toBe(true);
    await items[2]!.run();
    await Promise.resolve();
    expect(runs.at(-1)).toMatchObject({ kind: "maven", cwd: "web", name: "web [test]" });
  });

  it("two Gradle projects with the same task: runs the chosen project's task path", async () => {
    useBuild.setState({ model: { gradle: [gradle] } as never });
    const items = moduleTaskItems("test");
    expect(items.slice(0, 2).map((i) => [i.label, i.detail])).toEqual([
      ["gradle :api:test", "api"],
      ["gradle :web:test", "web"],
    ]);
    await items[1]!.run();
    await Promise.resolve();
    expect(runs.at(-1)).toMatchObject({ kind: "gradle", args: [":web:test"], command: "/p/gradlew" });
  });

  it("nothing for one letter or without a build", () => {
    useBuild.setState({ model: { gradle: [gradle] } as never });
    expect(moduleTaskItems("t")).toEqual([]);
    useBuild.setState({ model: null });
    expect(moduleTaskItems("test")).toEqual([]);
  });
});
