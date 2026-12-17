import { it, expect } from "vitest";
import { springConfigs } from "./springRepos";

const entry = { path: "services/accounts", mainClass: "example.Accounts" };
const other = { path: "billing", mainClass: "example.Billing" };
const manifest = { format: "greenroom.spring.v1", configurations: [entry, other] };

it("creates native Java debug configurations and resolves variables by path, independent of order", () => {
  const source = {
    env: { PORT: "8080", HOST: "localhost" },
    repos: [{ path: other.path }, { path: entry.path, name: "Accounts", env: { PORT: "9090", EMPTY: "" } }],
  };
  const [accounts, billing] = springConfigs(manifest, source);
  expect(accounts).toMatchObject({
    name: "Accounts",
    module: entry.path,
    cwd: entry.path,
    kind: "spring-boot",
    debugAdapter: "java-debug",
    detected: true,
    command: "java",
    args: ["-cp", "${classpath}", entry.mainClass],
    env: { HOST: "localhost", PORT: "9090", EMPTY: "" },
  });
  expect(billing?.env).toEqual(source.env);
  expect(springConfigs(manifest, [entry, other]).map((c) => c.id)).toEqual([accounts?.id, billing?.id]);
});
it("rejects stale manifests, invalid variables, traversal and duplicates", () => {
  for (const bad of [{ ...entry, mainClass: "-jar" }, { ...entry, path: "../outside" }, other]) {
    expect(() => springConfigs({ ...manifest, configurations: [bad, other] }, [bad, other])).toThrow();
  }
  for (const bad of [
    { ...entry, mainClass: "x.Main" },
    { ...entry, env: { "BAD=KEY": "private" } },
    { ...entry, env: { X: 1 } },
  ]) {
    expect(() => springConfigs(manifest, [bad, other])).toThrow(/repos.json/);
  }
});

it("keeps environments isolated and applies overrides from workspace through service", () => {
  const source = { env: { SHARED: "base", PORT: "80" }, repos: [entry, { ...other, env: { PORT: "81" } }] };
  const profiles = {
    env: { SHARED: "workspace" },
    environments: {
      local: { env: { PORT: "8080" }, repos: { [entry.path]: { PORT: "9090" } } },
      staging: { env: { SPRING_PROFILES_ACTIVE: "staging" } },
    },
  };
  const configs = springConfigs(manifest, source, profiles);
  expect(new Set(configs.map((c) => c.id)).size).toBe(4);
  expect(configs.map((c) => c.env)).toEqual([
    { SHARED: "workspace", PORT: "9090" },
    { SHARED: "workspace", PORT: "80", SPRING_PROFILES_ACTIVE: "staging" },
    { SHARED: "workspace", PORT: "8080" },
    { SHARED: "workspace", PORT: "81", SPRING_PROFILES_ACTIVE: "staging" },
  ]);
  expect(() => springConfigs(manifest, source, { environments: { local: { repos: { typo: {} } } } })).toThrow(
    /env\/env.json/,
  );
});
