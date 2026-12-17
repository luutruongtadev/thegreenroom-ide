import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useProject } from "@/platform/project";
import { registerAction } from "@/platform/actions";
import { endpointsChanged, provideEditorService, registerEndpointProvider } from "@/workbench/contributions";
import type { RunConfig } from "@/platform/ipc";
import { SpringDashboard } from "./SpringDashboard";
import { useRun, startRun } from "./store";
import { stopServiceSessions } from "./serviceSessions";

vi.mock("./store", async (original) => ({ ...(await original<typeof import("./store")>()), startRun: vi.fn() }));
vi.mock("./serviceSessions", async (original) => ({
  ...(await original<typeof import("./serviceSessions")>()),
  stopServiceSessions: vi.fn(),
}));

const app = (name: string, kind: string, args: string[] = []): RunConfig => ({
  id: name,
  name,
  kind,
  command: kind,
  args,
  cwd: null,
  env: {},
  detected: true,
  isTest: false,
  debugAdapter: null,
});
const accounts = app("accounts", "spring-boot");
const billing = app("billing", "maven", ["spring-boot:run"]);
const mail = app("mail", "gradle", [":mail:bootRun"]);
beforeEach(() => {
  useProject.setState({ project: { root: "/app" } as NonNullable<ReturnType<typeof useProject.getState>["project"]> });
  useRun.setState({
    loaded: true,
    configs: [accounts, billing, mail, app("other", "maven", ["test"])],
    sessions: [accounts, billing].map((config, i) => ({
      id: config.id,
      config,
      runId: null,
      status: "running",
      exitCode: null,
      startedAt: i,
      endedAt: null,
      stdinClosed: false,
      httpPort: 8080 + i,
    })),
  });
});
afterEach(() => {
  cleanup();
  provideEditorService(undefined);
  useProject.setState({ project: null });
  useRun.setState({ configs: [], sessions: [], loaded: false });
});

it("targets only the selected service across native, Maven and Gradle configurations", ({ onTestFinished }) => {
  const debug = vi.fn();
  onTestFinished(registerAction({ id: "run.debugConfig", title: "Debug", run: ({ arg }) => debug(arg) }));
  render(<SpringDashboard />);
  expect(screen.queryByText("other")).toBeNull();
  const row = (name: string) => within(screen.getByRole("group", { name }));
  expect(row("billing").getByText(/8081/)).toBeTruthy();
  fireEvent.click(row("billing").getByText("Restart"));
  expect(startRun).toHaveBeenCalledWith(billing, "billing", undefined, { show: false });
  fireEvent.click(row("accounts").getByText("Stop"));
  expect(stopServiceSessions).toHaveBeenCalledWith([expect.objectContaining({ config: accounts })]);
  fireEvent.click(row("mail").getByText("Debug"));
  expect(debug).toHaveBeenCalledWith({ config: mail, show: true });
  fireEvent.click(row("mail").getByText("Start"));
  expect(startRun).toHaveBeenCalledWith(mail, undefined, undefined, { show: false });
});

it("filters Spring mappings, opens the exact source and delegates request editing to HTTP Client", async ({
  onTestFinished,
}) => {
  const openFile = vi.fn();
  provideEditorService({ openFile } as unknown as Parameters<typeof provideEditorService>[0]);
  const request = vi.fn();
  onTestFinished(
    registerAction({ id: "http.openEndpoint", title: "Open in HTTP Client", run: ({ arg }) => request(arg) }),
  );
  const route = {
    url: "/users/{id}",
    method: "GET",
    controller: "Users",
    methodName: "find",
    path: "/app/Users.java",
    rel: "Users.java",
    line: 9,
    col: 3,
  };
  let routes = [route, { ...route, method: "POST" }];
  onTestFinished(registerEndpointProvider({ id: "http.spring", endpoints: async () => routes }));
  onTestFinished(
    registerEndpointProvider({ id: "http.python", endpoints: async () => [{ ...route, method: "DELETE" }] }),
  );
  render(<SpringDashboard />);
  fireEvent.click(screen.getByText("Spring API Explorer"));
  await screen.findByText("POST");
  expect(screen.queryByText("DELETE")).toBeNull();
  fireEvent.change(screen.getByLabelText("Search Spring endpoints"), { target: { value: "get users" } });
  expect(screen.queryByText("POST")).toBeNull();
  fireEvent.click(screen.getByText("Go to Controller"));
  expect(openFile).toHaveBeenCalledWith(route.path, { focus: true, selection: { line: 9, col: 3 } });
  fireEvent.click(screen.getByText("Open in HTTP Client"));
  expect(request).toHaveBeenCalledWith(route);
  routes = [];
  await act(async () => endpointsChanged());
  expect(screen.getByText("No Spring controllers found")).toBeTruthy();
  fireEvent.click(screen.getByText("Services"));
});

it("imports from the dashboard and routes Run and Debug to the selected environment", ({ onTestFinished }) => {
  const imported = vi.fn();
  const debug = vi.fn();
  onTestFinished(registerAction({ id: "plugin.greenroom.spring-repos.import-repos", title: "Import", run: imported }));
  onTestFinished(registerAction({ id: "run.debugConfig", title: "Debug", run: ({ arg }) => debug(arg) }));
  useProject.setState({ project: { ...useProject.getState().project!, trusted: true } });
  const local = {
    ...accounts,
    id: "greenroom:spring:orders:environment:local",
    name: "Orders [local]",
    env: { SPRING_PROFILES_ACTIVE: "local" },
  };
  const staging = {
    ...local,
    id: "greenroom:spring:orders:environment:staging",
    name: "Orders [staging]",
    env: { SPRING_PROFILES_ACTIVE: "staging" },
  };
  useRun.setState({ configs: [local, staging], sessions: [] });
  render(<SpringDashboard />);
  fireEvent.click(screen.getByRole("button", { name: "Import Spring Repositories" }));
  expect(imported).toHaveBeenCalledOnce();
  expect(screen.getByText(local.name)).toBeTruthy();
  expect(screen.queryByText(staging.name)).toBeNull();
  fireEvent.click(screen.getByLabelText("Environment"));
  fireEvent.click(screen.getByRole("option", { name: "staging" }));
  expect(screen.queryByText(local.name)).toBeNull();
  const row = within(screen.getByRole("group", { name: staging.name }));
  fireEvent.click(row.getByText("Start"));
  expect(startRun).toHaveBeenLastCalledWith(staging, undefined, undefined, { show: false });
  fireEvent.click(row.getByText("Debug"));
  expect(debug).toHaveBeenCalledWith({ config: staging, show: true });
});
