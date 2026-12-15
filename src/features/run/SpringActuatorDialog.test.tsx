import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const springActuator = vi.hoisted(() => vi.fn());
vi.mock("@/platform/ipc", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/platform/ipc")>();
  return { ...real, commands: { ...real.commands, springActuator, cancelRequest: vi.fn(async () => {}) } };
});

import { showSpringActuator, SpringActuatorOverlay, useSpringActuator } from "./SpringActuatorDialog";

const response = (status: number, body: unknown) =>
  Promise.resolve({
    status: "ok" as const,
    data: {
      status,
      statusText: "",
      version: "HTTP/1.1",
      headers: [],
      contentType: "application/json",
      body: typeof body === "string" ? body : JSON.stringify(body),
      size: null,
      truncated: false,
      ttfbMs: null,
      totalMs: null,
    },
  });

describe("Spring Boot Actuator dialog", () => {
  afterEach(() => {
    act(() => useSpringActuator.setState({ target: null }));
    cleanup();
    springActuator.mockReset();
  });

  it("shows health from the application's port and context path, DOWN included", async () => {
    springActuator.mockReturnValue(
      response(503, { status: "DOWN", components: { db: { status: "DOWN", details: { error: "refused" } } } }),
    );
    render(<SpringActuatorOverlay />);
    act(() => showSpringActuator({ name: "shop", port: 8081, path: "/api" }));
    const dialog = await screen.findByRole("dialog", { name: "Spring Boot Actuator: shop" });
    const table = await within(dialog).findByRole("table", { name: "Health" });
    expect(springActuator).toHaveBeenCalledWith(8081, "/api", "health", expect.any(Number));
    expect(
      within(table)
        .getAllByRole("row")
        .map((r) => r.textContent),
    ).toEqual(["ApplicationDOWN", "dbDOWNerror: refused"]);
  });

  it("finds beans by name or type", async () => {
    springActuator.mockImplementation((_port: number, _path: string, endpoint: string) =>
      endpoint === "beans"
        ? response(200, {
            contexts: {
              application: {
                beans: {
                  orderService: { type: "com.example.OrderService", scope: "singleton" },
                  dataSource: { type: "com.zaxxer.hikari.HikariDataSource", scope: "singleton" },
                },
              },
            },
          })
        : response(200, { status: "UP" }),
    );
    render(<SpringActuatorOverlay />);
    act(() => showSpringActuator({ name: "shop", port: 8080, path: "" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Beans" }));
    expect(await screen.findByText("2 beans")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Find a bean" }), { target: { value: "hikari" } });
    const table = screen.getByRole("table", { name: "Beans" });
    expect(
      within(table)
        .getAllByRole("row")
        .map((r) => r.textContent),
    ).toEqual(["dataSourcecom.zaxxer.hikari.HikariDataSourcesingleton"]);
  });

  it("explains an endpoint the application doesn't expose", async () => {
    springActuator.mockImplementation((_port: number, _path: string, endpoint: string) =>
      endpoint === "info" ? response(404, "") : response(200, { status: "UP" }),
    );
    render(<SpringActuatorOverlay />);
    act(() => showSpringActuator({ name: "shop", port: 8080, path: "" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Info" }));
    expect((await screen.findByRole("alert")).textContent).toContain("does not expose /actuator/info");
  });
});
