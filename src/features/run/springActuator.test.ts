import { describe, expect, it } from "vitest";
import { beanRows, filterBeans, healthRows, infoText, isSpringBootRun } from "./springActuator";

describe("Spring Boot Actuator responses", () => {
  it("lists the application's health, then each component and nested component", () => {
    const body = JSON.stringify({
      status: "DOWN",
      components: {
        db: {
          status: "UP",
          components: {
            primary: { status: "UP", details: { database: "PostgreSQL", validationQuery: "isValid()" } },
            reports: { status: "DOWN", details: { error: "Connection refused" } },
          },
        },
        diskSpace: { status: "UP", details: { total: 100, free: 50, path: { nested: true } } },
        ping: { status: "UP" },
      },
    });
    expect(healthRows(body)).toEqual([
      { name: "", status: "DOWN", details: [] },
      { name: "db", status: "UP", details: [] },
      { name: "db.primary", status: "UP", details: ["database: PostgreSQL", "validationQuery: isValid()"] },
      { name: "db.reports", status: "DOWN", details: ["error: Connection refused"] },
      { name: "diskSpace", status: "UP", details: ["total: 100", "free: 50"] },
      { name: "ping", status: "UP", details: [] },
    ]);
    expect(healthRows("<html>Whitelabel Error Page</html>")).toBeNull();
    expect(healthRows('{"components":{}}')).toBeNull();
  });

  it("lists the beans of every context and finds them by name or type", () => {
    const body = JSON.stringify({
      contexts: {
        application: {
          beans: {
            orderService: {
              type: "com.example.shop.OrderService",
              scope: "singleton",
              dependencies: ["orderRepository"],
            },
            dataSource: { type: "com.zaxxer.hikari.HikariDataSource", scope: "singleton", dependencies: [] },
          },
        },
        management: { beans: { healthEndpoint: { type: "org.springframework.boot.actuate.health.HealthEndpoint" } } },
      },
    });
    const beans = beanRows(body)!;
    expect(beans.map((b) => [b.name, b.context, b.scope])).toEqual([
      ["dataSource", "application", "singleton"],
      ["healthEndpoint", "management", ""],
      ["orderService", "application", "singleton"],
    ]);
    expect(beans[2]!.dependencies).toEqual(["orderRepository"]);
    expect(filterBeans(beans, " HIKARI ").map((b) => b.name)).toEqual(["dataSource"]);
    expect(filterBeans(beans, "order").map((b) => b.name)).toEqual(["orderService"]);
    expect(beanRows("{}")).toBeNull();
  });

  it("pretty-prints info", () => {
    expect(infoText('{"app":{"version":"1.0"}}')).toBe('{\n  "app": {\n    "version": "1.0"\n  }\n}');
    expect(infoText("not json")).toBeNull();
  });

  it("recognises Spring Boot runs", () => {
    expect(isSpringBootRun({ kind: "spring-boot", args: [] })).toBe(true);
    expect(isSpringBootRun({ kind: "maven", args: ["-q", "spring-boot:run"] })).toBe(true);
    expect(isSpringBootRun({ kind: "gradle", args: [":app:bootRun"] })).toBe(true);
    expect(isSpringBootRun({ kind: "gradle", args: ["test"] })).toBe(false);
    expect(isSpringBootRun({ kind: "application", args: [] })).toBe(false);
  });
});
