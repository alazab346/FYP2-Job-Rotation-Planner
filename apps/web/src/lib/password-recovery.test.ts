import { beforeEach, describe, expect, it } from "vitest";
import {
  EMAIL_INVALID,
  LOGIN_ID_REQUIRED,
  RECOVERY_KEY,
  clearRecovery,
  codeInput,
  formatMinutesSeconds,
  hasRequestedCode,
  isCompleteCode,
  loadRecovery,
  loginIdProblem,
  recoveryAfterRequest,
  recoveryEmailSchema,
  rememberResetGrant,
  resetGrantFor,
  saveRecovery,
  secondsUntil,
  startRecovery,
} from "./password-recovery";

const memoryStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), raw: m };
};

beforeEach(() => clearRecovery(null));

describe("Forgot password from the sign-in page (Login ID required)", () => {
  it("1: a blank Login ID (empty or spaces only) blocks recovery with the required message", () => {
    expect(loginIdProblem("")).toBe(LOGIN_ID_REQUIRED);
    expect(loginIdProblem("   ")).toBe(LOGIN_ID_REQUIRED);
    expect(LOGIN_ID_REQUIRED).toBe("Please enter your Login ID before recovering your password.");
  });
  it("2 & 3: any non-blank Login ID allows recovery (no password needed; the login ID is not checked against accounts)", () => {
    for (const ok of ["test-supervisor", "  Test-Supervisor ", "no-such-user", "a"]) expect(loginIdProblem(ok)).toBeNull();
  });
  it("rejects control characters and absurd lengths", () => {
    for (const bad of ["test\u0000supervisor", "test-supervisor\n", "x".repeat(101)]) expect(loginIdProblem(bad)).not.toBeNull();
  });
  it("4 & 5: only the Login ID (normalised) is kept; nothing else from the sign-in page", () => {
    const s = memoryStorage();
    startRecovery("  Test-Supervisor ", s);
    const stored = s.raw.get(RECOVERY_KEY)!;
    expect(JSON.parse(stored)).toEqual({ loginIdentifier: "test-supervisor", email: "", expiresAt: 0, resendAt: 0 });
    expect(loadRecovery(s)?.loginIdentifier).toBe("test-supervisor");
    expect(hasRequestedCode(loadRecovery(s))).toBe(false); // no code requested yet: the code screen is not reachable
  });
  it("starting for another Login ID discards the previous flow; the same Login ID keeps it", () => {
    const s = memoryStorage();
    saveRecovery(recoveryAfterRequest("employee-01", "e1@example.test", 300, 60, 1_000), s);
    startRecovery("EMPLOYEE-01", s);
    expect(loadRecovery(s)?.email).toBe("e1@example.test");
    startRecovery("employee-02", s);
    expect(loadRecovery(s)).toEqual({ loginIdentifier: "employee-02", email: "", expiresAt: 0, resendAt: 0, codeUsed: false });
  });
});

describe("email rules", () => {
  it("accepts legitimate addresses (. _ - + ' and sub-domains), normalised to lower case", () => {
    for (const ok of ["first.last+tag_1-x@mail.sub.example.test", "o'brien@example.test", " Someone@Example.TEST "])
      expect(recoveryEmailSchema.safeParse(ok).success, ok).toBe(true);
    expect(recoveryEmailSchema.parse(" Someone@Example.TEST ")).toBe("someone@example.test");
  });
  it("rejects malformed addresses, control characters and header injection", () => {
    for (const bad of ["", "not-an-email", "a@b", "a b@example.test", "a@example.test\r\nBcc: x@evil.example", "a@example.test\n", "\ta@example.test", "a@example.test\u2028"])
      expect(recoveryEmailSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });
});

describe("malformed email feedback", () => {
  it("uses the exact message for every kind of malformed address, and says nothing about any account", () => {
    expect(EMAIL_INVALID).toBe("Please enter a valid email address.");
    for (const bad of ["incorrect-email", "a@b", "a b@example.test", "a@@example.test", "a@example.test\r\nBcc: x@evil.example", "x".repeat(250) + "@example.test"]) {
      const r = recoveryEmailSchema.safeParse(bad);
      expect(r.success, JSON.stringify(bad)).toBe(false);
      expect(r.success ? "" : r.error.issues[0].message, JSON.stringify(bad)).toBe(EMAIL_INVALID);
    }
  });
  it("asks for the address when it is empty", () => {
    const r = recoveryEmailSchema.safeParse("   ");
    expect(r.success ? "" : r.error.issues[0].message).toBe("Please enter your registered email address.");
  });
});

describe("code input", () => {
  it("keeps digits only, at most six (typed or pasted)", () => {
    expect(codeInput("123 456")).toBe("123456");
    expect(codeInput("12-34-56-78")).toBe("123456");
    expect(codeInput("abc")).toBe("");
    expect(codeInput("042517")).toBe("042517"); // a leading zero is kept
  });
  it("accepts exactly six digits", () => {
    expect(isCompleteCode("042517")).toBe(true);
    for (const bad of ["", "12345", "1234567", "12a456"]) expect(isCompleteCode(bad)).toBe(false);
  });
});

describe("validity and resend timers", () => {
  it("derives the deadlines from the server's answer", () => {
    expect(recoveryAfterRequest(" Test-Supervisor ", " Someone@Example.test ", 300, 60, 1_000)).toEqual({
      loginIdentifier: "test-supervisor",
      email: "someone@example.test",
      expiresAt: 301_000,
      resendAt: 61_000,
    });
  });
  it("counts whole seconds and formats mm:ss", () => {
    expect(secondsUntil(301_000, 1_000)).toBe(300);
    expect(secondsUntil(301_000, 1_001)).toBe(300);
    expect(secondsUntil(301_000, 301_000)).toBe(0);
    expect(formatMinutesSeconds(300)).toBe("05:00");
    expect(formatMinutesSeconds(299)).toBe("04:59");
    expect(formatMinutesSeconds(-1)).toBe("00:00");
  });
});

describe("flow state", () => {
  it("stores the Login ID, address and deadlines, but never the reset authorization", () => {
    const s = memoryStorage();
    saveRecovery(recoveryAfterRequest("test-supervisor", "someone@example.test", 300, 60, 1_000), s);
    rememberResetGrant("test-supervisor", "grant-token-value-for-tests", 600);
    expect(hasRequestedCode(loadRecovery(s))).toBe(true);
    expect(s.raw.get(RECOVERY_KEY)).not.toContain("grant-token-value-for-tests");
    expect(resetGrantFor("test-supervisor")).toBe("grant-token-value-for-tests");
  });
  it("a reset authorization belongs to one Login ID only and expires", () => {
    rememberResetGrant("employee-01", "token-1", 600, 0);
    expect(resetGrantFor("employee-02", 1)).toBeNull();
    expect(resetGrantFor("EMPLOYEE-01", 1)).toBe("token-1");
    expect(resetGrantFor("employee-01", 600_000)).toBeNull();
    saveRecovery(recoveryAfterRequest("employee-02", "e2@example.test", 300, 60, 0), null); // switching account forgets it
    expect(resetGrantFor("employee-01", 1)).toBeNull();
  });
  it("clearing ends the flow", () => {
    const s = memoryStorage();
    saveRecovery(recoveryAfterRequest("test-supervisor", "someone@example.test", 300, 60, 0), s);
    rememberResetGrant("test-supervisor", "token", 600);
    clearRecovery(s);
    expect(loadRecovery(s)).toBeNull();
    expect(resetGrantFor("test-supervisor")).toBeNull();
  });
  it("ignores damaged stored state (including the older email-only format)", () => {
    const s = memoryStorage();
    s.setItem(RECOVERY_KEY, "{oops");
    expect(loadRecovery(s)).toBeNull();
    s.setItem(RECOVERY_KEY, JSON.stringify({ email: "a@example.test", expiresAt: 1, resendAt: 1 }));
    expect(loadRecovery(s)).toBeNull();
  });
});
