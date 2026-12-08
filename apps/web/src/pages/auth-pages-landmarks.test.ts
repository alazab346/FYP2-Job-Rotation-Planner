// Regression (accessibility): each sign-in page has exactly one <main> landmark and its title is a real <h1>.
// Source-level, like legal-pages.test.ts; the real-browser audit is described in docs of the E2E report.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(resolve(import.meta.dirname, f), "utf-8");
const count = (s: string, re: RegExp) => (s.match(re) || []).length;

describe("sign-in pages: landmarks and headings", () => {
  it("LoginPage: one <main>, title is the only <h1> (AuthHeading), decorative hero text is not a heading", () => {
    const src = read("LoginPage.tsx");
    expect(count(src, /<main[\s>]/g)).toBe(1);
    expect(count(src, /<\/main>/g)).toBe(1);
    expect(src).toContain("<AuthHeading>Sign in</AuthHeading>");
    expect(src).not.toMatch(/<h1[\s>]/);
    expect(src).not.toContain("<CardTitle");
  });

  it("ForgotPasswordPage: one <main> and an AuthHeading", () => {
    const src = read("ForgotPasswordPage.tsx");
    expect(count(src, /<main[\s>]/g)).toBe(1);
    expect(count(src, /<\/main>/g)).toBe(1);
    expect(src).toContain("<AuthHeading>Forgot your password?</AuthHeading>");
  });

  it.each([
    ["VerifyResetCodePage.tsx", "Enter your verification code"],
    ["ResetPasswordPage.tsx", "Choose a new password"],
    ["ChangePasswordPage.tsx", "Choose your own password"],
  ])("%s: one <main> and the title is an <h1> via AuthHeading", (file, title) => {
    const src = read(file);
    expect(count(src, /<main[\s>]/g)).toBe(1);
    expect(count(src, /<\/main>/g)).toBe(1);
    expect(src).toMatch(/<AuthHeading[^>]*>/);
    expect(src).toContain(title);
    expect(src).not.toContain("<CardTitle");
    expect(src).not.toMatch(/<div className="grid min-h-svh/);
  });

  it.each(["NoAccessPage.tsx", "NotFoundPage.tsx"])("%s: one <main> and exactly one <h1>", (file) => {
    const src = read(file);
    expect(count(src, /<main[\s>]/g)).toBe(1);
    expect(count(src, /<\/main>/g)).toBe(1);
    expect(count(src, /<h1[\s>]/g)).toBe(1);
  });

  it("RegisterPage: both states (registration disabled / enabled) render a <main> with an AuthHeading", () => {
    const src = read("RegisterPage.tsx");
    expect(count(src, /<main[\s>]/g)).toBe(2);
    expect(count(src, /<\/main>/g)).toBe(2);
    expect(count(src, /<AuthHeading>/g)).toBe(2);
    expect(src).not.toContain("<CardTitle");
  });
});
