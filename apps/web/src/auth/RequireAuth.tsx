import { Navigate, Outlet, useLocation } from "react-router";
import { LoaderCircle } from "lucide-react";
import type { RoleName } from "@job-planner/shared";
import { homePathFor, useAuth } from "./auth-context";

/**
 * Route guard. Without `roles` it only requires a signed-in user (FR-1);
 * with `roles` it also restricts the route to those roles (FR-2).
 */
export function RequireAuth({ roles }: { roles?: RoleName[] }) {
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
  if (roles && !roles.includes(user.role)) return <Navigate to={homePathFor(user.role)} replace />;

  return <Outlet />;
}
