import { Navigate, useNavigate } from "react-router";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { homePathFor, useAuth } from "@/auth/auth-context";
import { PasswordChangeForm } from "@/features/account/PasswordChangeForm";

/** D-35: required after an Administrator created the account or reset its password. */
export function ChangePasswordPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (user && !user.mustChangePassword) return <Navigate to={homePathFor(user)} replace />;

  return (
    <div className="grid min-h-svh place-items-center px-4 py-10">
      <div className="w-full max-w-lg space-y-6">
        <BrandLockup tone="dark" />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-bold">
              <KeyRound className="size-5" />
              Choose your own password
            </CardTitle>
            <CardDescription>
              {user?.loginIdentifier}: you signed in with a temporary password from an administrator. Choose a new one to
              continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <PasswordChangeForm
              currentLabel="Temporary password"
              onDone={() => navigate(user ? homePathFor(user) : "/", { replace: true })}
            />
            <Button variant="ghost" size="sm" onClick={() => void logout()}>
              Sign out instead
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
