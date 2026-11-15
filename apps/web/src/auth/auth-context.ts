import { createContext, useContext } from "react";
import type { RoleName, SessionUser } from "@job-planner/shared";

export interface AuthContextValue {
  user: SessionUser | null;
  /** False until the saved session has been checked on page load. */
  ready: boolean;
  login: (loginIdentifier: string, password: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

/** Landing page for each role after sign-in. */
export function homePathFor(role: RoleName): string {
  return role === "Employee" ? "/me" : "/";
}
