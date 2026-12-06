// State and input rules of the "forgot password" flow across its screens (Login ID + email -> code -> new password).
//
// Kept in sessionStorage (this tab only, gone when it closes): the Login ID and email typed, when the current code
// stops being valid, when another code may be requested, and whether the code has been used. These are display hints;
// the server decides everything. NOT stored anywhere: the password typed on the sign-in page (never carried over), the
// six-digit code, and the one-time reset authorization the server returns after verifying the code. The authorization
// is held in this module's memory only, so reloading the new-password screen asks for a new code.
import { z } from "zod";
import { isValidEmail } from "./email-policy";

export const RECOVERY_KEY = "jrp.passwordRecovery";

export interface RecoveryState {
  loginIdentifier: string;
  email: string;
  /** ms since the epoch (browser clock) */
  expiresAt: number;
  resendAt: number;
  /** The code was verified (and therefore used up on the server). */
  codeUsed?: boolean;
}

// ---------------------------------------------------------------- input rules (the server applies the same ones)
export const LOGIN_ID_REQUIRED = "Please enter your Login ID before recovering your password.";
/** Shown for a malformed email address (the API says the same). */
export const EMAIL_INVALID = "Please enter a valid email address.";

const isControl = (c: number) => c <= 0x1f || (c >= 0x7f && c <= 0x9f) || c === 0x2028 || c === 0x2029;
export const hasControlCharacters = (s: string) => [...s].some((ch) => isControl(ch.codePointAt(0)!));

/** Login ID as sign-in reads it: trimmed, lower case, 1–100 characters, no control characters. */
export const recoveryLoginIdSchema = z
  .string()
  .max(200, "Enter a valid Login ID.")
  .refine((s) => !hasControlCharacters(s), "Enter a valid Login ID.")
  .trim()
  .toLowerCase()
  .min(1, LOGIN_ID_REQUIRED)
  .max(100, "Enter a valid Login ID.");

/** Email as stored: trimmed, lower case, standard syntax (. _ - + ' allowed), at most 254 characters, no control characters. */
export const recoveryEmailSchema = z
  .string()
  .max(400, EMAIL_INVALID)
  .refine((s) => !hasControlCharacters(s), EMAIL_INVALID)
  .trim()
  .toLowerCase()
  .min(1, "Please enter your registered email address.")
  .max(254, EMAIL_INVALID)
  .refine(isValidEmail, EMAIL_INVALID);

/** The message to show when "Forgot password?" is chosen with this Login ID typed, or null when recovery may start. */
export function loginIdProblem(raw: string): string | null {
  const r = recoveryLoginIdSchema.safeParse(raw);
  return r.success ? null : r.error.issues[0].message;
}

// ---------------------------------------------------------------- storage
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const safeSession = (): StorageLike | null => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
};

let memoryState: RecoveryState | null = null; // used when sessionStorage is blocked
let grant: { loginIdentifier: string; token: string; expiresAt: number } | null = null;

export const normaliseEmail = (email: string) => email.trim().toLowerCase();
export const normaliseLoginId = (loginId: string) => loginId.trim().toLowerCase();

/** Keeps digits only, at most six: what the code box accepts, typed or pasted ("123 456" -> "123456"). */
export const codeInput = (value: string) => value.replace(/\D/g, "").slice(0, 6);
export const isCompleteCode = (value: string) => /^\d{6}$/.test(value);

/** The state after the server accepted a request for a code. */
export function recoveryAfterRequest(
  loginIdentifier: string,
  email: string,
  expiresInSeconds: number,
  resendAfterSeconds: number,
  now = Date.now(),
): RecoveryState {
  return {
    loginIdentifier: normaliseLoginId(loginIdentifier),
    email: normaliseEmail(email),
    expiresAt: now + expiresInSeconds * 1000,
    resendAt: now + resendAfterSeconds * 1000,
  };
}

export function saveRecovery(state: RecoveryState, storage: StorageLike | null = safeSession()): void {
  memoryState = state;
  if (grant && grant.loginIdentifier !== state.loginIdentifier) grant = null;
  try {
    storage?.setItem(RECOVERY_KEY, JSON.stringify(state));
  } catch {
    /* blocked: the in-memory copy is used */
  }
}

/** Starts a recovery for the Login ID typed on the sign-in page (only the Login ID; never the password). */
export function startRecovery(loginIdentifier: string, storage: StorageLike | null = safeSession()): void {
  const id = normaliseLoginId(loginIdentifier);
  const current = loadRecovery(storage);
  if (current?.loginIdentifier === id) return; // same account: keep the flow already in progress
  clearRecovery(storage);
  saveRecovery({ loginIdentifier: id, email: "", expiresAt: 0, resendAt: 0 }, storage);
}

export function loadRecovery(storage: StorageLike | null = safeSession()): RecoveryState | null {
  try {
    const raw = storage?.getItem(RECOVERY_KEY);
    if (raw) {
      const v: unknown = JSON.parse(raw);
      if (v && typeof v === "object") {
        const { loginIdentifier, email, expiresAt, resendAt, codeUsed } = v as Record<string, unknown>;
        if (typeof loginIdentifier === "string" && typeof email === "string" && typeof expiresAt === "number" && typeof resendAt === "number")
          return { loginIdentifier, email, expiresAt, resendAt, codeUsed: codeUsed === true };
      }
    }
  } catch {
    /* fall through */
  }
  return memoryState;
}

/** A started code flow (a code was requested for a Login ID and email). */
export const hasRequestedCode = (s: RecoveryState | null): s is RecoveryState => !!s && !!s.loginIdentifier && !!s.email && s.expiresAt > 0;

/** Ends the flow: forgets the Login ID, the address, the deadlines and any reset authorization. */
export function clearRecovery(storage: StorageLike | null = safeSession()): void {
  memoryState = null;
  grant = null;
  try {
    storage?.removeItem(RECOVERY_KEY);
  } catch {
    /* ignore */
  }
}

/** Holds the server's one-time reset authorization, in memory only, for the new-password screen. */
export function rememberResetGrant(loginIdentifier: string, token: string, expiresInSeconds: number, now = Date.now()): void {
  grant = { loginIdentifier: normaliseLoginId(loginIdentifier), token, expiresAt: now + expiresInSeconds * 1000 };
}
export function resetGrantFor(loginIdentifier: string, now = Date.now()): string | null {
  return grant && grant.loginIdentifier === normaliseLoginId(loginIdentifier) && grant.expiresAt > now ? grant.token : null;
}
export function forgetResetGrant(): void {
  grant = null;
}

/** Whole seconds until `deadline`, rounded up, never negative. */
export const secondsUntil = (deadline: number, now: number) => (deadline > now ? Math.ceil((deadline - now) / 1000) : 0);

/** "04:59", "00:07". */
export const formatMinutesSeconds = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
