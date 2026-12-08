import type { PrivacyRequestType } from "@job-planner/shared";

/** The reason text typed for a privacy request, remembered together with the request type it was typed for. */
export interface ReasonDraft {
  type: PrivacyRequestType | null;
  text: string;
}

export const emptyDraft: ReasonDraft = { type: null, text: "" };

/** The text to show for the selected type: kept for the same type, empty after switching to a different one. */
export function draftText(draft: ReasonDraft, selected: PrivacyRequestType | null): string {
  return selected !== null && draft.type === selected ? draft.text : "";
}

export function withText(type: PrivacyRequestType, text: string): ReasonDraft {
  return { type, text };
}
