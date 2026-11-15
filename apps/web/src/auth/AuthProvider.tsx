import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SessionUser } from "@job-planner/shared";
import { restoreSession, signIn, signOut } from "@/api/auth";
import { AuthContext, type AuthContextValue } from "./auth-context";

// The session lives in an httpOnly JWT cookie set by the API (TECH_STACK.md §3);
// the server enforces every role check (AGENTS.md rule 13). The client-side
// checks are for navigation only.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;
    restoreSession().then((sessionUser) => {
      if (!active) return;
      setUser(sessionUser);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (loginIdentifier: string, password: string) => {
    const sessionUser = await signIn(loginIdentifier, password);
    setUser(sessionUser);
    return sessionUser;
  }, []);

  const logout = useCallback(async () => {
    await signOut();
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => ({ user, ready, login, logout }), [user, ready, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
