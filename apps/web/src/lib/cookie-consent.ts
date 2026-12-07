const STORAGE_KEY = "jrp_cookie_consent";

export type ConsentChoice = "accepted" | "essential-only";

export interface ConsentRecord {
  choice: ConsentChoice;
  timestamp: string;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function getConsent(): ConsentRecord | null {
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConsentRecord;
    if (parsed.choice === "accepted" || parsed.choice === "essential-only") return parsed;
    return null;
  } catch {
    return null;
  }
}

export function setConsent(choice: ConsentChoice): void {
  try {
    const record: ConsentRecord = { choice, timestamp: new Date().toISOString() };
    storage()?.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage blocked — the banner will reappear next visit, which is acceptable.
  }
}

export function clearConsent(): void {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
