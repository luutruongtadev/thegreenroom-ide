import { describe, expect, it } from "vitest";
import { isSpringConfigFile, springDataSource } from "./springDataSources";

describe("data sources of Spring Boot configuration", () => {
  it("recognises Spring configuration files", () => {
    for (const path of ["/p/src/main/resources/application.yml", "/p/application-dev.properties", "/p/bootstrap.yaml"])
      expect(isSpringConfigFile(path)).toBe(true);
    for (const path of ["/p/app.yml", "/p/application.json", "/p/myapplication.yml"])
      expect(isSpringConfigFile(path)).toBe(false);
  });

  it("reads spring.datasource from properties, resolving placeholder defaults", () => {
    const text = [
      "# local database",
      "spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/shop}",
      "spring.datasource.username = shop",
      "spring.datasource.password=${DB_PASSWORD}",
    ].join("\n");
    expect(springDataSource("/p/application.properties", text)).toEqual({
      source: expect.objectContaining({
        driver: "postgres",
        host: "localhost",
        port: 5432,
        database: "shop",
        user: "shop",
        name: "shop (application.properties)",
      }),
      password: null,
    });
  });

  it("reads nested and dotted YAML keys of the first document only", () => {
    const text = [
      "spring:",
      "  application:",
      "    name: shop",
      "  datasource:",
      '    url: "jdbc:mysql://db.local:3306/orders?useSSL=false"  # main',
      "    username: app",
      "    password: secret",
      "---",
      "spring.config.activate.on-profile: test",
      "spring.datasource.url: jdbc:h2:mem:test",
    ].join("\n");
    const found = springDataSource("/p/application.yml", text)!;
    expect(found.source).toMatchObject({ driver: "mysql", host: "db.local", database: "orders", user: "app" });
    expect(found.password).toBe("secret");
    expect(
      springDataSource("/p/application.yml", "spring.datasource.hikari.jdbc-url: jdbc:h2:mem:test\n")?.source,
    ).toEqual({
      driver: "jdbc",
      url: "jdbc:h2:mem:test",
      urlOnly: true,
      name: "application.yml",
    });
  });

  it("finds nothing without a usable url", () => {
    expect(springDataSource("/p/application.properties", "server.port=8080\n")).toBeNull();
    expect(springDataSource("/p/application.properties", "spring.datasource.url=${DB_URL}\n")).toBeNull();
  });
});
