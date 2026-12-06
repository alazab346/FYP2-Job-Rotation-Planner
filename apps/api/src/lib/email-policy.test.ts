import { describe, expect, it } from "vitest";
import { isValidEmail } from "./email-policy.js";

const L64 = "a".repeat(64), L65 = "a".repeat(65), D63 = "b".repeat(63), D64 = "b".repeat(64);

describe("email policy", () => {
  it.each([
    "supervisor@gmail.com",
    "first.last@example.com",
    "first_last@example.com",
    "first+work@example.com",
    "first-last@example.com",
    "o'brien@example.com",
    "a%b&c=d@example.com",
    "UPPER@Example.COM",
    "a@b.my",
    "x@sub.example.org",
    "student@university.edu",
    "a@b.co.uk",
    "a@xn--bcher-kva.example",
    "a@example.xn--p1ai",
    `${L64}@example.com`,
    `a@${D63}.com`,
    "1234@123.example.com",
  ])("accepts %s", (e) => expect(isValidEmail(e)).toBe(true));

  it.each([
    ["", "empty"],
    ["supervisor", "no @"],
    ["supervisor@", "no domain"],
    ["@gmail.com", "no local part"],
    ["supervisorgmail.com", "no @ (dot only)"],
    ["supervisor@gmail", "no extension"],
    ["supervisor@.com", "empty first label"],
    ["supervisor@gmail.", "trailing dot"],
    ["supervisor@gmail..com", "doubled dot in the domain"],
    ["supervisor gmail.com", "space instead of @"],
    ["super visor@gmail.com", "space in the local part"],
    ["supervisor@gmail .com", "space in the domain"],
    [" supervisor@gmail.com", "leading space (callers trim first)"],
    ["supervisor@@gmail.com", "two @"],
    ["a@b@gmail.com", "two @ in the middle"],
    [".supervisor@gmail.com", "leading dot"],
    ["supervisor.@gmail.com", "trailing dot in the local part"],
    ["super..visor@gmail.com", "doubled dot in the local part"],
    ["supervisor@-gmail.com", "label starts with a hyphen"],
    ["supervisor@gmail-.com", "label ends with a hyphen"],
    ["supervisor@gmail.c", "one-letter extension"],
    ["supervisor@gmail.123", "numeric extension"],
    ["supervisor@gmail.com1", "digit in the extension"],
    ["supervisor@exa_mple.com", "underscore in the domain"],
    ["supervisor@localhost", "single label"],
    ['"quoted"@example.com', "quoted local part"],
    ["Name <supervisor@gmail.com>", "display name and brackets"],
    ["supervisor@gmail.com\r\nBcc: x@evil.example", "header injection"],
    ["supervisor@gmail.com\n", "line break"],
    ["super\tvisor@gmail.com", "tab"],
    ["supervisor@gmail.com\u0000", "NUL"],
    ["supervisor@gmail.com\u2028", "line separator"],
    ["super<script>@gmail.com", "angle brackets"],
    ["аlice@example.com", "non-ASCII (Cyrillic) letter in the local part"],
    [`${L65}@example.com`, "local part over 64"],
    [`a@${D64}.com`, "domain label over 63"],
    [`a@${"b.".repeat(130)}com`, "total length over 254"],
    ["a@b.c", "too short"],
  ])("rejects %s (%s)", (e) => expect(isValidEmail(e as string)).toBe(false));

  it("measures the total length limit exactly (254 accepted, 255 rejected)", () => {
    const base = `${L64}@`; // 65 chars
    const domain254 = `${"d".repeat(63)}.${"e".repeat(63)}.${"f".repeat(57)}.com`; // 63+1+63+1+57+1+3 = 189 -> pad below
    const pad = (n: number) => `${base}${"x".repeat(63)}.${"y".repeat(63)}.${"z".repeat(n)}.com`;
    const exact = pad(254 - (base.length + 63 + 1 + 63 + 1 + 1 + 3)); // z label length that makes 254
    expect(exact.length).toBe(254);
    expect(isValidEmail(exact)).toBe(true);
    expect(isValidEmail(exact + "m")).toBe(false);
    expect(domain254.length).toBeGreaterThan(0);
  });
});
