import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, Navigate, useNavigate } from "react-router";
import { ArrowLeft, KeyRound, LoaderCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/FormField";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { ApiError } from "@/api/http";
import { resetPasswordWithToken } from "@/api/password-reset";
import { newPasswordSchema, type NewPasswordValues } from "@/features/users/schemas";
import { PasswordInput } from "@/components/PasswordInput";
import { clearRecovery, forgetResetGrant, hasRequestedCode, loadRecovery, resetGrantFor } from "@/lib/password-recovery";

const RELOADED =
  "For your security, the verification ends when the new-password page is reloaded or left. Request a new code to continue.";

/**
 * D-37 (revised), step 3 of 3: choose a new password with the one-time reset authorization the server returned for the
 * verified code (held in memory only). The server changes only the account that authorization was issued for (same
 * rules and hashing as everywhere else), ends every session of that account and does NOT sign the user in: they return
 * to the sign-in page and use the new password.
 */
export function ResetPasswordPage() {
  const [ctx] = useState(() => {
    const recovery = loadRecovery();
    const token = recovery ? resetGrantFor(recovery.loginIdentifier) : null;
    return recovery && token ? { loginIdentifier: recovery.loginIdentifier, token } : null;
  });
  if (!ctx) {
    // No authorization in memory: the page was opened directly, reloaded, or left and re-entered.
    const recovery = loadRecovery();
    if (!hasRequestedCode(recovery)) return <Navigate to="/forgot-password" replace />;
    return <Navigate to="/forgot-password/verify" replace state={recovery.codeUsed ? { notice: RELOADED } : null} />;
  }
  return <ResetForm loginIdentifier={ctx.loginIdentifier} token={ctx.token} />;
}

function ResetForm({ loginIdentifier, token }: { loginIdentifier: string; token: string }) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [grantGone, setGrantGone] = useState(false);
  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ newPassword }) => {
    setError(null);
    try {
      await resetPasswordWithToken(token, newPassword);
      clearRecovery(); // the authorization is used up; nothing about the flow is kept
      navigate("/login", { replace: true, state: { passwordReset: true } });
    } catch (e) {
      // A 400 about the verification (expired or already used) ends this screen; a password-rule 400 does not.
      const gone = e instanceof ApiError && (e.status === 429 || (e.status === 400 && /verification/i.test(e.message)));
      if (gone) forgetResetGrant();
      setGrantGone(gone);
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
  });

  return (
    <div className="grid min-h-svh place-items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <BrandLockup tone="dark" />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-bold">
              <KeyRound className="size-5" aria-hidden />
              Choose a new password
            </CardTitle>
            <CardDescription>
              For Login ID <span className="font-medium text-foreground" data-testid="reset-login-id">{loginIdentifier}</span>. After
              this you are signed out on every device, and you sign in again with the new password.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <FormField label="New password" htmlFor="reset-new" error={errors.newPassword?.message} hint="8+ characters with a letter and a number.">
                <PasswordInput id="reset-new" autoComplete="new-password" autoFocus aria-invalid={!!errors.newPassword} {...form.register("newPassword")} />
              </FormField>
              <FormField label="Confirm new password" htmlFor="reset-confirm" error={errors.confirmPassword?.message}>
                <PasswordInput id="reset-confirm" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
              </FormField>
              {error && (
                <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" data-testid="reset-error">
                  {error}{" "}
                  {grantGone && (
                    <Link to="/forgot-password/verify" className="font-medium underline">
                      Request a new code
                    </Link>
                  )}
                </p>
              )}
              <Button type="submit" size="lg" className="h-10 w-full" disabled={isSubmitting || grantGone}>
                {isSubmitting ? <LoaderCircle className="animate-spin" /> : <Save />}
                Reset password
              </Button>
            </form>
            <Link to="/login" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" />
              Back to sign in
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
