import { describe, expect, it } from "vitest";
import { userUpdateSchemaFor } from "./schemas";

const base = { fullName: "", email: "", phone: "", roleId: 2, employeeId: null };
const parse = (current: string, loginIdentifier: string, extra: object = {}) =>
  userUpdateSchemaFor(current).safeParse({ ...base, loginIdentifier, ...extra });
const message = (r: ReturnType<typeof parse>) => (r.success ? null : r.error.issues[0].message);

describe("edit-account form: Login ID", () => {
  it("accepts the unchanged Login ID, even one that predates today's rules (other details stay editable)", () => {
    expect(parse("test-supervisor", "test-supervisor").success).toBe(true);
    expect(parse("Legacy.Name@Old", "legacy.name@old").success).toBe(true); // unchanged after trimming and lower-casing
  });

  it("normalises a new Login ID the way the server does (trim, lower case)", () => {
    const r = parse("test-supervisor", "  New.Name-01 ");
    expect(r.success && r.data.loginIdentifier).toBe("new.name-01");
  });

  it("accepts a new Login ID that follows the account rules", () => {
    for (const ok of ["abc", "a.b_c-d", "supervisor.02", "a".repeat(30)]) expect(parse("test-supervisor", ok).success, ok).toBe(true);
  });

  it("rejects blank, too short, too long and unsafe new Login IDs with a clear message", () => {
    expect(message(parse("test-supervisor", ""))).toBe("Enter a login ID.");
    expect(message(parse("test-supervisor", "   "))).toBe("Enter a login ID.");
    for (const bad of ["ab", "a".repeat(31), "has space", "alice<script>", "name@example.test", "alicé", "line\nbreak", "nul\u0000l"])
      expect(message(parse("test-supervisor", bad)), JSON.stringify(bad)).toBe("3–30 characters: letters, numbers, dot, dash or underscore.");
  });

  it("still applies the other form rules (an Employee account must keep its employee link)", () => {
    expect(parse("test-employee", "test-employee", { roleId: 3, employeeId: null }).success).toBe(false);
    expect(parse("test-employee", "test-employee", { roleId: 3, employeeId: 1 }).success).toBe(true);
  });
});

describe("edit-account form: registered email follows the same policy", () => {
  const withEmail = (email: string) => userUpdateSchemaFor("test-supervisor").safeParse({ ...base, loginIdentifier: "test-supervisor", email });
  it("accepts an empty email (optional) and well-formed addresses of any extension", () => {
    for (const ok of ["", "first.last@example.com", "first+work@example.org", "a@b.my", "student@university.edu", "x@mail.example.co.uk"]) expect(withEmail(ok).success, ok).toBe(true);
  });
  it("rejects incomplete addresses with an inline message", () => {
    for (const bad of ["supervisor", "supervisor@", "supervisorgmail.com", "supervisor@gmail", "supervisor@.com", "supervisor gmail.com", "supervisor@@gmail.com"]) {
      const r = withEmail(bad);
      expect(r.success, bad).toBe(false);
      expect(r.success ? "" : r.error.issues[0].message, bad).toBe("Enter a valid email address.");
    }
  });
});
