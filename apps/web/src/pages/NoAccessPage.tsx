import { ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/auth/auth-context";

/** Shown when the signed-in user's role currently has no page it may open. */
export function NoAccessPage() {
  const { user, logout } = useAuth();
  return (
    <main className="grid min-h-svh place-items-center px-4">
      <div className="max-w-md space-y-4 text-center">
        <ShieldOff className="mx-auto size-10 text-muted-foreground" />
        <h1 className="text-xl font-bold">No access yet</h1>
        <p className="text-sm text-muted-foreground">
          Your account{user ? ` (${user.loginIdentifier}, ${user.role})` : ""} has no permissions at the moment. Ask an
          administrator to grant your role access on the Roles &amp; permissions page.
        </p>
        <Button variant="outline" onClick={() => void logout()}>
          Sign out
        </Button>
      </div>
    </main>
  );
}
