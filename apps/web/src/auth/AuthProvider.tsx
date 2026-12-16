import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SessionUser } from "@job-planner/shared";
import { restoreSession, signIn, signOut } from "@/api/auth";
import { AuthContext, type AuthContextValue } from "./auth-context";

// The session lives in an httpOnly JWT cookie set by the API (TECH_STACK.md §3);
// the server enforces every role check (ENGINEERING_RULES.md rule 13). The client-side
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

  const refresh = useCallback(async () => {
    setUser(await restoreSession());
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, ready, login, logout, refresh }),
    [user, ready, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
