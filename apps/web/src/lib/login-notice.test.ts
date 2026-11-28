import { describe, expect, it } from "vitest";
import { clearLoginIdChange, peekLoginIdChange, rememberLoginIdChange } from "./login-notice";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("login ID change notice", () => {
  it("is remembered, read without being removed (safe while rendering), then cleared", () => {
    const s = mem();
    expect(peekLoginIdChange(s)).toBeNull();
    rememberLoginIdChange("chief.admin", s);
    expect(peekLoginIdChange(s)).toBe("chief.admin");
    expect(peekLoginIdChange(s)).toBe("chief.admin");
    clearLoginIdChange(s);
    expect(peekLoginIdChange(s)).toBeNull();
  });
  it("ignores an absurd stored value and survives storage that throws", () => {
    const s = mem();
    s.setItem("jrp.loginIdChangedTo", "x".repeat(500));
    expect(peekLoginIdChange(s)).toBeNull();
    const boom = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(() => rememberLoginIdChange("a.b.c", boom)).not.toThrow();
    expect(peekLoginIdChange(boom)).toBeNull();
    expect(() => clearLoginIdChange(boom)).not.toThrow();
  });
});
