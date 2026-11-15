import { Navigate, Outlet, useLocation } from "react-router";
import { LoaderCircle } from "lucide-react";
import type { PermissionKey } from "@job-planner/shared";
import { homePathFor, useAuth } from "./auth-context";

/**
 * Route guard. Without `permission` it only requires a signed-in user (FR-1);
 * with `permission` the user's role must hold it (FR-2, D-34). This is
 * navigation only: the API enforces the same permission on every request.
 */
export function RequireAuth({ permission }: { permission?: PermissionKey }) {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="grid min-h-svh place-items-center text-muted-foreground" role="status">
        <LoaderCircle className="size-6 animate-spin" aria-label="Checking your session" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // D-35: a temporary password must be replaced before anything else.
  if (user.mustChangePassword && location.pathname !== "/account/password") return <Navigate to="/account/password" replace />;
  if (permission && !user.permissions.includes(permission)) {
    const home = homePathFor(user);
    // Avoid a redirect loop when the user may open nothing at all.
    return <Navigate to={home === location.pathname ? "/no-access" : home} replace />;
  }

  return <Outlet />;
}
