import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMailReadiness, isServiceError } from "./mail-readiness.js";

let clock = 1_000_000;
let configured = true;
const verify = vi.fn<() => Promise<void>>();
const changes: [boolean, string][] = [];
const make = (extra: Partial<Parameters<typeof createMailReadiness>[0]> = {}) =>
  createMailReadiness({ configured: () => configured, verify, now: () => clock, onChange: (r, why) => changes.push([r, why]), ...extra });
const serviceError = (code: string) => Object.assign(new Error("boom"), { code });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  clock = 1_000_000;
  configured = true;
  changes.length = 0;
  verify.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("mail readiness", () => {
  it("is not ready, and never contacts a server, when no mail server is configured", async () => {
    configured = false;
    const r = make();
    expect(await r.check()).toBe(false);
    expect(verify).not.toHaveBeenCalled();
  });

  it("is ready when the mail server accepts the login, and the answer is cached (one connection for many callers)", async () => {
    verify.mockResolvedValue(undefined);
    const r = make();
    expect(await r.check()).toBe(true);
    clock += 4 * 60_000;
    expect(await Promise.all([r.check(), r.check(), r.check()])).toEqual([true, true, true]);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(changes).toEqual([[true, "OK"]]);
  });

  it("is not ready when the server is unreachable (e.g. Mailpit not running), and re-checks after 30 seconds", async () => {
    verify.mockRejectedValue(serviceError("ECONNREFUSED"));
    const r = make();
    expect(await r.check()).toBe(false);
    expect(await r.check()).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(changes).toEqual([[false, "ECONNREFUSED"]]);
    clock += 30_000;
    verify.mockResolvedValue(undefined);
    expect(await r.check()).toBe(false); // stale answer returned at once; the fresh check runs in the background
    await vi.advanceTimersByTimeAsync(0);
    expect(await r.check()).toBe(true); // and recovery is picked up without a restart
    expect(changes.at(-1)).toEqual([true, "OK"]);
  });

  it("is not ready when the login is refused", async () => {
    verify.mockRejectedValue(Object.assign(new Error("535 auth"), { code: "EAUTH", responseCode: 535 }));
    expect(await make().check()).toBe(false);
    expect(changes[0]).toEqual([false, "EAUTH"]);
  });

  it("a stale 'ready' answer is returned immediately while a fresh check runs in the background (never blocks the page)", async () => {
    verify.mockResolvedValue(undefined);
    const r = make();
    await r.check();
    clock += 6 * 60_000;
    let release!: (v?: void) => void;
    verify.mockImplementationOnce(() => new Promise<void>((res) => (release = res)));
    expect(await r.check()).toBe(true); // returned at once although the new verification is still pending
    expect(verify).toHaveBeenCalledTimes(2);
    release();
  });

  it("with no answer yet, the wait is capped: a hanging mail server does not hang the caller", async () => {
    verify.mockImplementation(() => new Promise<void>(() => undefined)); // never answers
    const r = make({ waitMs: 2_500, verifyTimeoutMs: 6_000 });
    const pending = r.check();
    await vi.advanceTimersByTimeAsync(2_500);
    expect(await pending).toBe(false);
    await vi.advanceTimersByTimeAsync(3_500); // the verification itself times out after 6 s
    expect(changes).toEqual([[false, "TIMEOUT"]]);
  });

  it("a synchronous failure of the verifier is handled", async () => {
    verify.mockImplementation(() => {
      throw serviceError("ESOCKET");
    });
    expect(await make().check()).toBe(false);
  });

  it("a real send failure of the service marks it not ready at once; a rejected recipient does not; a success marks it ready", async () => {
    verify.mockResolvedValue(undefined);
    const r = make();
    expect(await r.check()).toBe(true);
    r.noteSend(Object.assign(new Error("550 no such user"), { code: "EENVELOPE", responseCode: 550 }));
    expect(await r.check()).toBe(true);
    r.noteSend(serviceError("ETIMEDOUT"));
    expect(await r.check()).toBe(false);
    r.noteSend();
    expect(await r.check()).toBe(true);
  });

  it("never exposes the mail server's error text (only a short code reaches the change callback)", async () => {
    verify.mockRejectedValue(Object.assign(new Error("Invalid login: 535 user someone@example.test pass hunter2"), { code: "EAUTH" }));
    await make().check();
    expect(JSON.stringify(changes)).not.toMatch(/someone|hunter2|Invalid login/);
  });

  it("recognises service-level errors only", () => {
    for (const code of ["ECONNREFUSED", "ETIMEDOUT", "EAUTH", "ECONNECTION", "ESOCKET", "ENOTFOUND"]) expect(isServiceError(serviceError(code))).toBe(true);
    expect(isServiceError({ responseCode: 535 })).toBe(true);
    for (const e of [new Error("x"), { code: "EENVELOPE", responseCode: 550 }, null, undefined, "str"]) expect(isServiceError(e)).toBe(false);
  });
});
