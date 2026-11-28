// Sign-in backend. "api" (default) uses the real Express API with an httpOnly
// JWT cookie; "mock" keeps the in-browser demo (set VITE_AUTH_MODE=mock in .env).
import type { SessionUser } from "@job-planner/shared";
import { apiRequest, ApiError } from "./http";
import { login as mockLogin } from "./mock/server";

export const authMode: "api" | "mock" = import.meta.env.VITE_AUTH_MODE === "mock" ? "mock" : "api";

/**
 * Whether the sign-in page lists demo accounts: only in the offline mock build (VITE_AUTH_MODE=mock), whose accounts live
 * in the browser. Never when signing in through the API: real Login IDs can be renamed by an Administrator, so a fixed
 * list would go stale, and the sign-in page must not advertise real accounts.
 */
export const showDemoAccounts = authMode === "mock";

/** Public sign-in options from the API (self-registration is off unless the server enables it). */
export interface AuthOptions {
  selfRegistration: boolean;
  /** Whether the server has an email service configured, so a recovery code can actually be delivered. */
  passwordRecoveryByEmail: boolean;
}

export async function getAuthOptions(): Promise<AuthOptions> {
  if (authMode === "mock") return { selfRegistration: true, passwordRecoveryByEmail: false };
  return apiRequest<AuthOptions>("/auth/options");
}

const MOCK_KEY = "jrp.session";

export async function signIn(loginIdentifier: string, password: string): Promise<SessionUser> {
  if (authMode === "mock") {
    const user = await mockLogin(loginIdentifier, password);
    sessionStorage.setItem(MOCK_KEY, JSON.stringify(user));
    return user;
  }
  return apiRequest<SessionUser>("/auth/login", { method: "POST", body: { loginIdentifier, password } });
}

export async function signOut(): Promise<void> {
  if (authMode === "mock") {
    sessionStorage.removeItem(MOCK_KEY);
    return;
  }
  await apiRequest<void>("/auth/logout", { method: "POST" }).catch(() => undefined);
}

/** The current session after a page reload, or null if signed out. */
export async function restoreSession(): Promise<SessionUser | null> {
  if (authMode === "mock") {
    try {
      const raw = sessionStorage.getItem(MOCK_KEY);
      return raw ? (JSON.parse(raw) as SessionUser) : null;
    } catch {
      return null;
    }
  }
  try {
    return await apiRequest<SessionUser>("/auth/me");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    return null; // server unreachable: treat as signed out; the login page shows the error on submit
  }
}
