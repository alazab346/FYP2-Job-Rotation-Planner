import { createContext, useContext } from "react";
import type { PermissionKey, SessionUser } from "@job-planner/shared";
import { firstAllowedPath } from "@/app/routes-config";

export interface AuthContextValue {
  user: SessionUser | null;
  /** False until the saved session has been checked on page load. */
  ready: boolean;
  login: (loginIdentifier: string, password: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
  /** Re-reads the session from the server (e.g. after permissions change). */
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

/** Landing page after sign-in: the first page the user may open. */
export function homePathFor(user: SessionUser): string {
  return firstAllowedPath(user);
}

/** Navigation-level permission check. The server enforces every permission again. */
export function useCan(): (key: PermissionKey) => boolean {
  const { user } = useAuth();
  return (key) => !!user?.permissions.includes(key);
}
