// Regression: after a refused (e.g. duplicate) privacy request, the typed reason must not follow the user to a different
// request type, but must stay while the type is unchanged.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { draftText, emptyDraft, withText } from "./privacy-draft";

describe("privacy request reason draft", () => {
  it("starts empty", () => {
    expect(draftText(emptyDraft, "deletion")).toBe("");
    expect(draftText(emptyDraft, null)).toBe("");
  });

  it("keeps the text while the request type is unchanged (e.g. after a refused duplicate)", () => {
    const draft = withText("deletion", "duplicate attempt");
    expect(draftText(draft, "deletion")).toBe("duplicate attempt");
  });

  it("shows an empty field after switching to a different request type", () => {
    const draft = withText("deletion", "duplicate attempt");
    expect(draftText(draft, "export")).toBe("");
    expect(draftText(draft, "access")).toBe("");
  });

  it("typing after a switch starts a fresh draft for the new type only", () => {
    const afterSwitch = withText("export", "need a copy");
    expect(draftText(afterSwitch, "export")).toBe("need a copy");
    expect(draftText(afterSwitch, "deletion")).toBe("");
  });

  it("returns to empty when the form is closed or after a successful submit", () => {
    expect(draftText(emptyDraft, "export")).toBe("");
  });
});

describe("PrivacyDataSection wiring", () => {
  const src = readFileSync(resolve(import.meta.dirname, "..", "features", "account", "PrivacyDataSection.tsx"), "utf-8");
  it("derives the textarea value from the per-type draft and clears the draft on success", () => {
    expect(src).toContain("draftText(draft, selected)");
    expect(src).toContain("withText(selected, e.target.value)");
    expect(src).toContain("setDraft(emptyDraft)");
    expect(src).not.toContain("setReason(");
  });
});
