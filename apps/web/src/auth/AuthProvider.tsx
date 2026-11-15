import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SessionUser } from "@job-planner/shared";
import { login as apiLogin } from "@/api/mock/server";
import { AuthContext, type AuthContextValue } from "./auth-context";

// Mock session only. With the real API the session lives in an httpOnly JWT
// cookie (TECH_STACK.md §3) and the server enforces every role check
// (AGENTS.md rule 13); the client-side checks here are for navigation only.
const STORAGE_KEY = "jrp.session";

function readStoredSession(): SessionUser | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(readStoredSession);
  const queryClient = useQueryClient();

  const login = useCallback(async (loginIdentifier: string, password: string) => {
    const sessionUser = await apiLogin(loginIdentifier, password);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(sessionUser));
    setUser(sessionUser);
    return sessionUser;
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => ({ user, login, logout }), [user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
