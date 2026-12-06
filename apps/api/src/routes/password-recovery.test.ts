// Account-bound email OTP password recovery through the real HTTP routes. planner_test only (test-setup.ts refuses any
// other database). The mail transport is replaced by a spy: no email is sent and no real address is used.
// Numbers in the test names refer to the required security tests (7–31, 40) of the 2026-11-28 recovery audit.
import { createHash } from "node:crypto";
import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ calls: [] as { to: string; name: string; code: string; minutes: number }[], fail: false, ready: true, delayMs: 0 }));
vi.mock("../lib/mailer.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/mailer.js")>();
  return {
    ...actual,
    // The real readiness check would contact a mail server; here it is a switch.
    mailReadiness: { check: vi.fn(async () => sent.ready), noteSend: vi.fn(), reset: vi.fn() },
    sendPasswordResetCode: vi.fn(async (to: string, name: string, code: string, minutes: number) => {
      if (sent.delayMs) await new Promise((r) => setTimeout(r, sent.delayMs)); // a slow mail server
      if (sent.fail) throw new Error("SMTP unavailable (test)");
      sent.calls.push({ to, name, code, minutes });
    }),
  };
});

import { createApp } from "../app.js";
import { passwordResetCodeEmail } from "../lib/mailer.js";
import { prisma } from "../lib/prisma.js";
import { loginThrottle } from "../middleware/login-throttle.js";
import { REQUEST_ACCEPTED, resetRecoveryState } from "./password-reset.js";
import { cleanTestData, issueTestToken, seedTestData, setupTestDatabase, testPrisma, type TestSeed } from "../test-setup.js";

const app = createApp();
let seed: TestSeed;
let emp01: { userId: number }, emp02: { userId: number }, noEmail: { userId: number };
let emp01Token: string;
// id: the Login ID; email: the address registered on that account.
const ACC = {
  admin: { id: "test-admin", email: "admin@example.test" },
  supervisor: { id: "test-supervisor", email: "supervisor@example.test" },
  employee: { id: "test-employee", email: "employee@example.test" },
  emp01: { id: "employee-01", email: "employee01@example.test" },
  emp02: { id: "employee-02", email: "employee02@example.test" },
  noEmail: { id: "employee-no-email", email: "" },
};
const INVALID = "The code is incorrect or has expired. Check the latest email, or request a new code.";
const GRANT_INVALID = "Your verification has expired or was already used. Request a new code.";

beforeAll(async () => {
  await setupTestDatabase();
});
beforeEach(async () => {
  await cleanTestData();
  seed = await seedTestData();
  await testPrisma.appUser.update({ where: { userId: seed.admin.userId }, data: { email: ACC.admin.email } });
  await testPrisma.appUser.update({ where: { userId: seed.viewer.userId }, data: { email: ACC.supervisor.email } });
  await testPrisma.appUser.update({ where: { userId: seed.noPerms.userId }, data: { email: ACC.employee.email } });
  const make = (loginIdentifier: string, email: string | null) =>
    testPrisma.appUser.create({ data: { roleId: seed.employeeRole.roleId, loginIdentifier, passwordHash: seed.noPerms.passwordHash, accountStatus: "active", email } });
  emp01 = await make(ACC.emp01.id, ACC.emp01.email);
  emp02 = await make(ACC.emp02.id, ACC.emp02.email);
  noEmail = await make(ACC.noEmail.id, null);
  emp01Token = await issueTestToken(emp01.userId, 0);
  sent.calls.length = 0;
  sent.fail = false;
  sent.ready = true;
  sent.delayMs = 0;
  resetRecoveryState();
  loginThrottle.reset();
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await cleanTestData();
  await testPrisma.$disconnect();
});

type Acc = { id: string; email: string };
const ask = (loginIdentifier: unknown, email: unknown) => request(app).post("/api/auth/forgot-password").send({ loginIdentifier, email });
const verify = (a: Acc, code: string) => request(app).post("/api/auth/verify-otp").send({ loginIdentifier: a.id, email: a.email, code });
const reset = (resetToken: string, newPassword = "N3w-Passw0rd-2026", extra: object = {}) =>
  request(app).post("/api/auth/reset-password").send({ resetToken, newPassword, ...extra });
const login = (id: string, password: string) => request(app).post("/api/auth/login").send({ loginIdentifier: id, password });
const settle = () => new Promise((r) => setTimeout(r, 400)); // the code is issued after the response
async function codeFor(a: Acc): Promise<string> {
  const before = sent.calls.length;
  expect((await ask(a.id, a.email)).status).toBe(202);
  for (let i = 0; i < 40 && sent.calls.length === before; i++) await new Promise((r) => setTimeout(r, 50));
  expect(sent.calls.length).toBe(before + 1);
  return sent.calls.at(-1)!.code;
}
async function grantFor(a: Acc): Promise<string> {
  const res = await verify(a, await codeFor(a));
  expect(res.status).toBe(200);
  return res.body.resetToken as string;
}
const wrongCode = (code: string) => (code === "000000" ? "111111" : "000000");
const openRows = (userId: number) => testPrisma.passwordResetToken.count({ where: { userId, usedAt: null } });

describe("which account receives a code (login ID + registered email)", () => {
  it("7: Supervisor Login ID + the Supervisor's registered email: a six-digit code goes to the REGISTERED address", async () => {
    const res = await ask(ACC.supervisor.id, ACC.supervisor.email);
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: REQUEST_ACCEPTED, expiresInSeconds: 300, resendAfterSeconds: 60 });
    await settle();
    expect(sent.calls).toHaveLength(1);
    expect(sent.calls[0].to).toBe(ACC.supervisor.email);
    expect(sent.calls[0].code).toMatch(/^\d{6}$/);
    expect(sent.calls[0].minutes).toBe(5);
  });

  it("the Login ID and email are read like sign-in and stored emails (spaces, letter case)", async () => {
    expect((await ask("  TEST-Supervisor ", " Supervisor@EXAMPLE.test ")).status).toBe(202);
    await settle();
    expect(sent.calls.map((c) => c.to)).toEqual([ACC.supervisor.email]);
  });

  it.each([
    ["8: Supervisor Login ID + the Administrator's email", ACC.supervisor.id, ACC.admin.email],
    ["9: Supervisor Login ID + an unrelated external email", ACC.supervisor.id, "attacker@evil.example"],
    ["10: Employee 01 Login ID + Employee 02's email", ACC.emp01.id, ACC.emp02.email],
    ["11: an unknown Login ID + a registered email", "no-such-user", ACC.supervisor.email],
    ["12: an account without a registered email", ACC.noEmail.id, "employee-no-email@example.test"],
  ])("%s: no code, no database row, the same answer (17)", async (_name, loginId, email) => {
    const reference = await ask(ACC.emp02.id, ACC.emp02.email); // a matching pair, for comparison
    const res = await ask(loginId, email);
    expect(res.status).toBe(reference.status);
    expect(res.body).toEqual(reference.body);
    await settle();
    expect(sent.calls.map((c) => c.to)).toEqual([ACC.emp02.email]); // only the matching pair got a code
    expect(await testPrisma.passwordResetToken.count({ where: { userId: { not: emp02.userId } } })).toBe(0);
  });

  it("an inactive account receives no code", async () => {
    await testPrisma.appUser.update({ where: { userId: seed.viewer.userId }, data: { accountStatus: "inactive" } });
    expect((await ask(ACC.supervisor.id, ACC.supervisor.email)).status).toBe(202);
    await settle();
    expect(sent.calls).toHaveLength(0);
  });

  it("13: an address shared by two accounts (different letter case) never receives a code", async () => {
    await testPrisma.appUser.update({ where: { userId: emp01.userId }, data: { email: "Shared@Example.test" } });
    await testPrisma.appUser.update({ where: { userId: emp02.userId }, data: { email: "shared@example.test" } });
    expect((await ask(ACC.emp01.id, "shared@example.test")).status).toBe(202);
    expect((await ask(ACC.emp02.id, "shared@example.test")).status).toBe(202);
    await settle();
    expect(sent.calls).toHaveLength(0);
    expect(await testPrisma.passwordResetToken.count()).toBe(0);
  });

  it("the email records are never created or changed by recovery", async () => {
    const before = await testPrisma.appUser.findMany({ orderBy: { userId: "asc" }, select: { userId: true, email: true } });
    await ask(ACC.noEmail.id, "new-address@example.test");
    await ask(ACC.supervisor.id, ACC.admin.email);
    await settle();
    expect(await testPrisma.appUser.findMany({ orderBy: { userId: "asc" }, select: { userId: true, email: true } })).toEqual(before);
  });
});

describe("input validation", () => {
  it("both the Login ID and the email are required", async () => {
    const noId = await ask("   ", ACC.supervisor.email);
    expect(noId.status).toBe(400);
    expect(JSON.stringify(noId.body)).toContain("Please enter your Login ID before recovering your password.");
    expect((await ask(ACC.supervisor.id, "")).status).toBe(400);
    expect((await request(app).post("/api/auth/forgot-password").send({ email: ACC.supervisor.email })).status).toBe(400);
    expect((await request(app).post("/api/auth/forgot-password").send({ loginIdentifier: ACC.supervisor.id })).status).toBe(400);
  });

  it("14: invalid email syntax is rejected", async () => {
    for (const bad of ["not-an-email", "a@b", "a b@example.test", "@example.test", "a@@example.test", "x".repeat(250) + "@example.test"])
      expect((await ask(ACC.supervisor.id, bad)).status, bad).toBe(400);
  });

  it("15: control characters and header injection are rejected, and nothing is sent", async () => {
    for (const bad of [
      `${ACC.supervisor.email}\r\nBcc: attacker@evil.example`,
      `${ACC.supervisor.email}\nBcc: attacker@evil.example`,
      `${ACC.supervisor.email}\n`,
      `\t${ACC.supervisor.email}`,
      `${ACC.supervisor.email}\u0000`,
      `${ACC.supervisor.email} `,
    ])
      expect((await ask(ACC.supervisor.id, bad)).status, JSON.stringify(bad)).toBe(400);
    for (const bad of ["test-supervisor\r\n", "test\u0000supervisor", "test-supervisor\u0085"]) expect((await ask(bad, ACC.supervisor.email)).status).toBe(400);
    await settle();
    expect(sent.calls).toHaveLength(0);
  });

  it("rejects unexpected field types and oversized input", async () => {
    for (const body of [{ loginIdentifier: 5, email: ACC.supervisor.email }, { loginIdentifier: ["test-supervisor"], email: ACC.supervisor.email }, { loginIdentifier: ACC.supervisor.id, email: { $ne: "" } }, { loginIdentifier: "x".repeat(101), email: ACC.supervisor.email }])
      expect((await request(app).post("/api/auth/forgot-password").send(body)).status, JSON.stringify(body)).toBe(400);
  });

  it("a malformed email is refused with the exact message, nothing is stored or sent", async () => {
    for (const bad of ["incorrect-email", "no-at-sign.example", "a@b", "two@@example.test", "spaces in@example.test", "x@example..test"]) {
      const res = await ask(ACC.supervisor.id, bad);
      expect(res.status, bad).toBe(400);
      expect(JSON.stringify(res.body), bad).toContain("Please enter a valid email address.");
    }
    await settle();
    expect(sent.calls).toHaveLength(0);
    expect(await testPrisma.passwordResetToken.count()).toBe(0);
  });

  it("a well-formed email that is not registered to the Login ID is NOT told apart from a matching one: same status, body and shape, and no code is sent", async () => {
    const match = await ask(ACC.supervisor.id, ACC.supervisor.email);
    await settle();
    expect(sent.calls).toHaveLength(1);
    sent.calls.length = 0;
    resetRecoveryState();
    for (const [id, email] of [
      [ACC.supervisor.id, "someone@example.com"], // valid syntax, nobody's address
      [ACC.supervisor.id, ACC.admin.email], // another account's registered address
      ["no-such-user", ACC.supervisor.email], // unknown Login ID
    ] as const) {
      resetRecoveryState();
      const res = await ask(id, email);
      expect(res.status, email).toBe(match.status);
      expect(res.body, email).toEqual(match.body);
      expect(Object.keys(res.headers).filter((h) => /^x-|set-cookie|location/i.test(h)).sort()).toEqual(Object.keys(match.headers).filter((h) => /^x-|set-cookie|location/i.test(h)).sort());
    }
    await settle();
    expect(sent.calls).toHaveLength(0); // never an OTP for a pair that does not belong together, and never to the typed address
  });

  it("the public answer never claims that an email was sent", async () => {
    for (const [id, email] of [[ACC.supervisor.id, ACC.supervisor.email], [ACC.supervisor.id, "someone@example.com"]] as const) {
      resetRecoveryState();
      const res = await ask(id, email);
      expect(res.body.message).toBe("If these details match a registered account, a verification code will be sent to the registered email address.");
      expect(res.body.message).not.toMatch(/has been sent|was sent|we sent|sent to you/i);
    }
  });

  it("the SMTP sender address is never used as a recipient, and only registered addresses ever receive mail", async () => {
    const sender = (process.env.SMTP_USER ?? "").toLowerCase();
    for (const [id, email] of [[ACC.supervisor.id, ACC.supervisor.email], [ACC.admin.id, ACC.admin.email], [ACC.supervisor.id, "someone@example.com"], [ACC.supervisor.id, "smtp-sender@mail.example.test"]] as const) {
      resetRecoveryState();
      await ask(id, email);
    }
    await settle();
    const registered = Object.values(ACC).map((a) => a.email).filter(Boolean);
    for (const c of sent.calls) {
      expect(registered).toContain(c.to);
      if (sender) expect(c.to).not.toBe(sender);
    }
  });

  it("the examples from the bug report are all rejected with 400 before any account is looked up, and nothing is created or sent", async () => {
    const findUnique = vi.spyOn(prisma.appUser, "findUnique");
    const findMany = vi.spyOn(prisma.appUser, "findMany");
    const findFirst = vi.spyOn(prisma.appUser, "findFirst");
    const create = vi.spyOn(prisma.passwordResetToken, "create");
    for (const bad of ["supervisor", "supervisor@", "supervisorgmail.com", "supervisor@gmail", "supervisor@.com", "supervisor gmail.com", "supervisor@@gmail.com", "@gmail.com", "supervisor@gmail.c", "supervisor@gmail..com", "supervisor@-gmail.com", "a@b"]) {
      resetRecoveryState(); // the IP limiter counts every request, valid or not; start each probe from zero
      const res = await ask(ACC.supervisor.id, bad);
      expect(res.status, bad).toBe(400);
      expect(JSON.stringify(res.body), bad).toContain("Please enter a valid email address.");
    }
    expect(findUnique).not.toHaveBeenCalled(); // validation runs first: no account lookup, so nothing about any account can leak
    expect(findMany).not.toHaveBeenCalled();
    expect(findFirst).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    await settle();
    expect(sent.calls).toHaveLength(0);
    expect(await testPrisma.passwordResetToken.count()).toBe(0);
    vi.restoreAllMocks();
  });

  it("a well-formed address then goes to the account-binding check (the account IS looked up) and the answer is unchanged", async () => {
    const findUnique = vi.spyOn(prisma.appUser, "findUnique");
    const res = await ask(ACC.supervisor.id, "someone@example.com");
    expect(res.status).toBe(202);
    await settle();
    expect(findUnique).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("legitimate addresses with other extensions are accepted by the format check (.my, .org, .edu, .co.uk)", async () => {
    for (const ok of ["student@university.edu", "a.b@example.org", "x@mail.example.my", "first+work@example.co.uk"]) {
      resetRecoveryState();
      expect((await ask(ACC.supervisor.id, ok)).status, ok).toBe(202);
    }
  });

  it("the answer arrives before any mail work: a matching pair with a slow mail server is as fast as a non-matching pair (timing does not reveal a match)", async () => {
    sent.delayMs = 700;
    const time = async (id: string, email: string) => {
      resetRecoveryState();
      const t = process.hrtime.bigint();
      const res = await ask(id, email);
      expect(res.status).toBe(202);
      return Number(process.hrtime.bigint() - t) / 1e6;
    };
    const matching = await time(ACC.supervisor.id, ACC.supervisor.email);
    const unrelated = await time(ACC.supervisor.id, "someone@example.com");
    const unknown = await time("no-such-user", "nobody@example.com");
    expect(matching).toBeLessThan(450); // would be >= 700 ms if the response waited for the mail server
    expect(Math.abs(matching - unrelated)).toBeLessThan(350);
    expect(Math.abs(matching - unknown)).toBeLessThan(350);
    await new Promise((r) => setTimeout(r, 900)); // let the slow send finish before the next test
  });

  it("mismatching pairs leave no usable code or reset authorization: no row exists, every code and every made-up authorization is refused", async () => {
    for (const [id, email] of [
      [ACC.supervisor.id, "someone@example.com"],
      [ACC.supervisor.id, ACC.admin.email],
      [ACC.emp01.id, ACC.emp02.email],
      ["no-such-user", ACC.supervisor.email],
    ] as const) {
      resetRecoveryState();
      expect((await ask(id, email)).status).toBe(202);
    }
    await settle();
    expect(sent.calls).toHaveLength(0);
    expect(await testPrisma.passwordResetToken.count()).toBe(0);
    for (const code of ["000000", "123456"]) {
      expect((await verify({ id: ACC.supervisor.id, email: "someone@example.com" }, code)).status).toBe(400);
    }
    resetRecoveryState(); // five wrong codes for one Login ID would (rightly) lock verification
    for (const code of ["000000", "123456"]) expect((await verify({ id: ACC.supervisor.id, email: ACC.supervisor.email }, code)).status).toBe(400);
    for (const token of ["A".repeat(43), "x".repeat(43), "0".repeat(43)]) expect((await reset(token)).status).toBe(400);
    expect(await testPrisma.passwordResetToken.count()).toBe(0);
    expect((await login(ACC.supervisor.id, "TestPass1")).status).toBe(200); // nothing changed
  });

  it("16: legitimate email characters (. _ - + ' and sub-domains) are accepted", async () => {
    const email = "first.last+recovery_tag-1@mail.sub.example.test";
    await testPrisma.appUser.update({ where: { userId: emp01.userId }, data: { email } });
    expect((await ask(ACC.emp01.id, email)).status).toBe(202);
    expect((await ask(ACC.emp02.id, "o'brien@example.test")).status).toBe(202); // valid syntax, not registered: no code
    await settle();
    expect(sent.calls.map((c) => c.to)).toEqual([email]);
  });

  it("malformed codes are rejected", async () => {
    for (const bad of ["12345", "1234567", "abcdef", "12 345", "", "123456\n7"]) expect((await verify(ACC.supervisor, bad)).status, bad).toBe(400);
  });
});

describe("the code", () => {
  it("18: six digits, stored only as a keyed hash (not the code, not a plain SHA-256), valid 5 minutes", async () => {
    const code = await codeFor(ACC.supervisor);
    expect(code).toMatch(/^\d{6}$/);
    const rows = await testPrisma.passwordResetToken.findMany({ where: { userId: seed.viewer.userId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].tokenHash).not.toContain(code);
    expect(rows[0].tokenHash).not.toBe(createHash("sha256").update(code).digest("hex"));
    expect(rows[0].expiresAt.getTime() - Date.now()).toBeGreaterThan(290_000);
    expect(rows[0].expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(300_000);
  });

  it("20: an incorrect code is rejected; a wrong email or Login ID with the right code gets the same answer", async () => {
    const code = await codeFor(ACC.supervisor);
    const wrong = await verify(ACC.supervisor, wrongCode(code));
    expect(wrong.status).toBe(400);
    expect(wrong.body).toEqual({ error: INVALID });
    expect((await verify({ id: ACC.supervisor.id, email: "other@example.test" }, code)).body).toEqual({ error: INVALID });
    expect((await verify({ id: "no-such-user", email: ACC.supervisor.email }, code)).body).toEqual({ error: INVALID });
  });

  it("19 & 22: the code works until 5 minutes and is rejected afterwards", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const code = await codeFor(ACC.supervisor);
    vi.advanceTimersByTime(5 * 60_000);
    const res = await verify(ACC.supervisor, code);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: INVALID });
    vi.advanceTimersByTime(61_000);
    const fresh = await codeFor(ACC.supervisor);
    vi.advanceTimersByTime(4 * 60_000 + 59_000);
    expect((await verify(ACC.supervisor, fresh)).status).toBe(200);
  });

  it("21: five incorrect codes cancel the code: even the right code is then refused until a new one is requested", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const code = await codeFor(ACC.supervisor);
    for (let i = 1; i <= 4; i++) expect((await verify(ACC.supervisor, wrongCode(code))).status).toBe(400);
    const fifth = await verify(ACC.supervisor, wrongCode(code));
    expect(fifth.status).toBe(429);
    expect(fifth.body.error).toBe("Too many incorrect codes. Request a new code.");
    expect((await verify(ACC.supervisor, code)).status).toBe(429);
    expect(await openRows(seed.viewer.userId)).toBe(0);
    vi.advanceTimersByTime(61_000);
    const fresh = await codeFor(ACC.supervisor);
    expect((await verify(ACC.supervisor, fresh)).status).toBe(200);
  });

  it("23: a code works once (verifying it again is refused)", async () => {
    const code = await codeFor(ACC.supervisor);
    expect((await verify(ACC.supervisor, code)).status).toBe(200);
    expect((await verify(ACC.supervisor, code)).status).toBe(400);
  });

  it("24 & 25: resend waits 60 seconds; a new code replaces the old one (and cancels an open reset authorization)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const first = await codeFor(ACC.supervisor);
    vi.advanceTimersByTime(30_000);
    expect((await ask(ACC.supervisor.id, ACC.supervisor.email)).status).toBe(202);
    await settle();
    expect(sent.calls).toHaveLength(1); // within the cooldown: nothing sent
    vi.advanceTimersByTime(30_000);
    const second = await codeFor(ACC.supervisor);
    if (second !== first) expect((await verify(ACC.supervisor, first)).status).toBe(400);
    const grant = (await verify(ACC.supervisor, second)).body.resetToken;
    vi.advanceTimersByTime(61_000);
    await codeFor(ACC.supervisor); // a third code
    expect((await reset(grant)).status).toBe(400); // the earlier authorization no longer works
  });

  it("at most five codes per hour per Login ID", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 5; i++) {
      await codeFor(ACC.supervisor);
      vi.advanceTimersByTime(61_000);
    }
    expect((await ask(ACC.supervisor.id, ACC.supervisor.email)).status).toBe(202);
    await settle();
    expect(sent.calls).toHaveLength(5);
  });

  it("26: a code for one account cannot be used for another", async () => {
    const supervisorCode = await codeFor(ACC.supervisor);
    expect((await verify(ACC.admin, supervisorCode)).status).toBe(400);
    expect((await verify({ id: ACC.admin.id, email: ACC.supervisor.email }, supervisorCode)).status).toBe(400);
    expect((await verify({ id: ACC.supervisor.id, email: ACC.admin.email }, supervisorCode)).status).toBe(400);
    expect((await verify(ACC.supervisor, supervisorCode)).status).toBe(200); // still valid for its own account
  });

  it("if the email cannot be sent, the code is cancelled", async () => {
    sent.fail = true;
    expect((await ask(ACC.supervisor.id, ACC.supervisor.email)).status).toBe(202);
    await settle();
    expect(await openRows(seed.viewer.userId)).toBe(0);
  });

  it("never writes the code or the reset authorization to the application log", async () => {
    const out: string[] = [];
    const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => (out.push(String(chunk)), true));
    const errSpy = vi.spyOn(process.stderr, "write").mockImplementation((chunk: string | Uint8Array) => (out.push(String(chunk)), true));
    try {
      const code = await codeFor(ACC.supervisor);
      const res = await verify(ACC.supervisor, code);
      await reset(res.body.resetToken);
      const log = out.join("");
      expect(log).not.toContain(code);
      expect(log).not.toContain(res.body.resetToken);
    } finally {
      spy.mockRestore();
      errSpy.mockRestore();
    }
  });

  it("when the mail service is not ready (not configured, not running, login refused): 503, the same for every request, nothing stored or sent", async () => {
    sent.ready = false;
    const known = await ask(ACC.supervisor.id, ACC.supervisor.email);
    const unknown = await ask("no-such-user", "nobody@example.test");
    const mismatch = await ask(ACC.supervisor.id, ACC.admin.email);
    expect(known.status).toBe(503);
    expect(known.body.error).toMatch(/not configured or cannot be reached/);
    expect(unknown.body).toEqual(known.body);
    expect(mismatch.body).toEqual(known.body);
    expect(known.headers["set-cookie"]).toBeUndefined();
    await settle();
    expect(sent.calls).toHaveLength(0);
    expect(await testPrisma.passwordResetToken.count()).toBe(0);
    // It recovers by itself once the service is back.
    sent.ready = true;
    expect((await ask(ACC.supervisor.id, ACC.supervisor.email)).status).toBe(202);
    await settle();
    expect(sent.calls).toHaveLength(1);
  });

  it("the sign-in options report the mail service's real state, and the sign-in page's own request is unaffected", async () => {
    sent.ready = false;
    const off = await request(app).get("/api/auth/options");
    expect(off.status).toBe(200);
    expect(off.body.passwordRecoveryByEmail).toBe(false);
    sent.ready = true;
    expect((await request(app).get("/api/auth/options")).body.passwordRecoveryByEmail).toBe(true);
    expect((await login(ACC.supervisor.id, "TestPass1")).status).toBe(200); // sign-in never depends on mail
    sent.ready = false;
    expect((await login(ACC.supervisor.id, "TestPass1")).status).toBe(200);
  });
});


describe("the reset authorization and the reset", () => {
  it("31: changes the password (bcrypt), old fails, new works, no automatic sign-in", async () => {
    const grant = await grantFor(ACC.supervisor);
    const res = await reset(grant, "N3w-Passw0rd-2026");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Your password has been successfully reset. Please sign in using your new password." });
    expect(res.headers["set-cookie"]).toBeUndefined();
    const user = await testPrisma.appUser.findUniqueOrThrow({ where: { userId: seed.viewer.userId } });
    expect(user.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    expect(await bcrypt.compare("N3w-Passw0rd-2026", user.passwordHash)).toBe(true);
    expect((await login(ACC.supervisor.id, "TestPass1")).status).toBe(401);
    expect((await login(ACC.supervisor.id, "N3w-Passw0rd-2026")).status).toBe(200);
  });

  it("31: the password rules apply, and the current password cannot be reused; the authorization survives those refusals", async () => {
    const grant = await grantFor(ACC.supervisor);
    for (const weak of ["short1", "no-digits-here", "12345678", "x".repeat(73) + "1"]) expect((await reset(grant, weak)).status, weak).toBe(400);
    const same = await reset(grant, "TestPass1");
    expect(same.status).toBe(400);
    expect(same.body.error).toBe("Choose a new password that is different from your current password.");
    expect((await reset(grant, "Valid-Passw0rd")).status).toBe(200);
  });

  it("28: the authorization is single-use", async () => {
    const grant = await grantFor(ACC.supervisor);
    expect((await reset(grant, "First-Passw0rd")).status).toBe(200);
    const again = await reset(grant, "Second-Passw0rd");
    expect(again.status).toBe(400);
    expect(again.body).toEqual({ error: GRANT_INVALID });
    expect((await login(ACC.supervisor.id, "First-Passw0rd")).status).toBe(200);
  });

  it("28: the authorization is short-lived (10 minutes)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const grant = await grantFor(ACC.supervisor);
    vi.advanceTimersByTime(10 * 60_000);
    expect((await reset(grant)).status).toBe(400);
    expect((await login(ACC.supervisor.id, "TestPass1")).status).toBe(200);
  });

  it("unknown, malformed or code-shaped authorizations are refused", async () => {
    const code = await codeFor(ACC.supervisor);
    for (const bad of ["x".repeat(43), "short", code, "", "A".repeat(44)]) expect((await reset(bad)).status, bad).toBe(400);
    expect((await login(ACC.supervisor.id, "TestPass1")).status).toBe(200);
  });

  it("27: client-supplied user id, Login ID or email cannot redirect the reset to another account", async () => {
    const grant = await grantFor(ACC.supervisor);
    const adminBefore = await testPrisma.appUser.findUniqueOrThrow({ where: { userId: seed.admin.userId } });
    const res = await reset(grant, "Redirect-Passw0rd", { userId: seed.admin.userId, loginIdentifier: ACC.admin.id, email: ACC.admin.email });
    expect(res.status).toBe(200);
    const adminAfter = await testPrisma.appUser.findUniqueOrThrow({ where: { userId: seed.admin.userId } });
    expect(adminAfter.passwordHash).toBe(adminBefore.passwordHash);
    expect(adminAfter.sessionVersion).toBe(adminBefore.sessionVersion);
    expect((await login(ACC.supervisor.id, "Redirect-Passw0rd")).status).toBe(200);
    expect((await login(ACC.admin.id, "Redirect-Passw0rd")).status).toBe(401);
  });

  it("29 & 30: every session of that account ends; other accounts' sessions stay valid", async () => {
    const me = (t: string) => request(app).get("/api/auth/me").set("Cookie", `jrp_session=${t}`);
    const grant = await grantFor(ACC.emp01);
    expect((await me(emp01Token)).status).toBe(200);
    expect((await reset(grant)).status).toBe(200);
    expect((await me(emp01Token)).status).toBe(401);
    expect(await testPrisma.userSession.count({ where: { userId: emp01.userId, revokedAt: null } })).toBe(0);
    for (const t of [seed.adminToken, seed.viewerToken, seed.noPermsToken]) expect((await me(t)).status).toBe(200);
  });

  it("Employee 01 cannot reset Employee 02 (and vice versa): each reset changes exactly one account", async () => {
    const before = await testPrisma.appUser.findMany({ orderBy: { userId: "asc" }, select: { userId: true, passwordHash: true } });
    const g1 = await grantFor(ACC.emp01);
    expect((await reset(g1, "Emp01-Passw0rd")).status).toBe(200);
    const g2 = await grantFor(ACC.emp02);
    expect((await reset(g2, "Emp02-Passw0rd")).status).toBe(200);
    const after = await testPrisma.appUser.findMany({ orderBy: { userId: "asc" }, select: { userId: true, passwordHash: true } });
    const changed = after.filter((a) => a.passwordHash !== before.find((b) => b.userId === a.userId)!.passwordHash).map((a) => a.userId);
    expect(changed.sort()).toEqual([emp01.userId, emp02.userId].sort());
    expect((await login(ACC.emp01.id, "Emp01-Passw0rd")).status).toBe(200);
    expect((await login(ACC.emp02.id, "Emp02-Passw0rd")).status).toBe(200);
    expect((await login(ACC.emp01.id, "Emp02-Passw0rd")).status).toBe(401);
    expect(noEmail.userId).toBeGreaterThan(0);
  });

  it.each([
    ["admin", "Administrator"],
    ["supervisor", "Supervisor"],
    ["employee", "Employee"],
  ] as const)("40: %s resets only their own password; role, permissions and authorization boundaries are unchanged", async (key, role) => {
    const a = ACC[key];
    const meBefore = (await request(app).get("/api/auth/me").set("Cookie", `jrp_session=${{ admin: seed.adminToken, supervisor: seed.viewerToken, employee: seed.noPermsToken }[key]}`)).body;
    const rows = await testPrisma.appUser.findMany({ orderBy: { userId: "asc" }, select: { userId: true, roleId: true, passwordHash: true, email: true, loginIdentifier: true } });
    const grantsBefore = await testPrisma.rolePermission.findMany({ orderBy: [{ roleId: "asc" }, { permissionKey: "asc" }] });
    expect((await reset(await grantFor(a), "Own-Passw0rd-1")).status).toBe(200);
    const signIn = await login(a.id, "Own-Passw0rd-1");
    expect(signIn.status).toBe(200);
    expect(signIn.body.role).toBe(role);
    expect(signIn.body.permissions).toEqual(meBefore.permissions);
    const cookie = String(signIn.headers["set-cookie"]).split(";")[0];
    // settings.manage: Administrator only in the test grants; settings.view: Administrator and Supervisor.
    const write = await request(app).patch("/api/constraint-rules/999999").set("Cookie", cookie).send({});
    const read = await request(app).get("/api/constraint-rules").set("Cookie", cookie);
    expect(read.status).toBe(role === "Employee" ? 403 : 200);
    expect(write.status === 403).toBe(role !== "Administrator");
    for (const r of await testPrisma.appUser.findMany({ select: { userId: true, roleId: true, passwordHash: true, email: true, loginIdentifier: true } })) {
      const b = rows.find((x) => x.userId === r.userId)!;
      expect(r.roleId).toBe(b.roleId);
      expect(r.email).toBe(b.email);
      if (r.loginIdentifier !== a.id) expect(r.passwordHash).toBe(b.passwordHash);
    }
    expect(await testPrisma.rolePermission.findMany({ orderBy: [{ roleId: "asc" }, { permissionKey: "asc" }] })).toEqual(grantsBefore);
  });
});

describe("the email", () => {
  it("has a clear subject, the code, the 5-minute expiry and a do-not-share notice", () => {
    const m = passwordResetCodeEmail("Test User", "042517", 5);
    expect(m.subject).toBe("Your Job Rotation Planner password reset code");
    for (const body of [m.text, m.html]) {
      expect(body).toMatch(/5 minutes/);
      expect(body).toMatch(/never share this code/i);
    }
    expect(m.text).toContain("042517");
    expect(m.html.replace(/<[^>]+>/g, "")).toContain("042517");
  });
  it("escapes the account name in the HTML (no markup injection)", () => {
    const m = passwordResetCodeEmail('<img src=x onerror="alert(1)">', "042517", 5);
    expect(m.html).not.toContain("<img src=x");
    expect(m.html).toContain("&lt;img");
  });
});
