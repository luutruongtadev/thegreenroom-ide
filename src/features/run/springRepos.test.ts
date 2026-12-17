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
