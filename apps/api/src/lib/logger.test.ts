import { describe, expect, it } from "vitest";
import { createLogger, redact } from "./logger.js";

describe("log redaction", () => {
  it("removes credentials at any depth and keeps safe fields", () => {
    const out = redact({
      userId: 7,
      password: "hunter2-secret",
      body: { newPassword: "x", token: "abc", nested: { authorization: "Bearer zzz", cookie: "jrp_session=..." } },
      headers: { "x-request-id": "req-12345678", Authorization: "Bearer zzz" },
      jwtSecret: "s",
      route: "/api/auth/login",
    }) as Record<string, any>;
    expect(out.userId).toBe(7);
    expect(out.route).toBe("/api/auth/login");
    expect(out.password).toBe("[REDACTED]");
    expect(out.jwtSecret).toBe("[REDACTED]");
    expect(out.body.newPassword).toBe("[REDACTED]");
    expect(out.body.token).toBe("[REDACTED]");
    expect(out.body.nested.authorization).toBe("[REDACTED]");
    expect(out.body.nested.cookie).toBe("[REDACTED]");
    expect(out.headers.Authorization).toBe("[REDACTED]");
    expect(out.headers["x-request-id"]).toBe("req-12345678");
  });

  it("truncates long strings, limits depth and summarises errors without extra properties", () => {
    expect((redact("x".repeat(2000)) as string).length).toBeLessThan(600);
    const deep = redact({ a: { b: { c: { d: { e: { f: 1 } } } } } }) as any;
    expect(deep.a.b.c.d.e).toBe("[depth limit]");
    const e = Object.assign(new Error("boom"), { password: "p" });
    expect(redact(e)).toEqual({ name: "Error", message: "boom" });
  });

  it("writes one JSON line per entry, respects the level and never prints a secret", () => {
    const lines: string[] = [];
    const log = createLogger("info", (l) => lines.push(l), { service: "test" });
    log.debug("hidden");
    log.info("sign-in failed", { userId: 3, password: "letmein" });
    log.error("db down", { connectionString: "postgresql://u:secretpw@h/db", token: "t" });
    expect(lines).toHaveLength(2);
    const first = JSON.parse(lines[0]);
    expect(first).toMatchObject({ level: "info", msg: "sign-in failed", service: "test", userId: 3, password: "[REDACTED]" });
    expect(lines.join("\n")).not.toContain("letmein");
    expect(lines[1]).not.toContain('"t"');
  });

  it("is silent at level silent", () => {
    const lines: string[] = [];
    createLogger("silent", (l) => lines.push(l)).error("x");
    expect(lines).toEqual([]);
  });
});
