import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowLeft, LoaderCircle, MailWarning, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/FormField";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { requestPasswordReset } from "@/api/password-reset";
import { useAuthOptions } from "@/api/queries";
import { loadRecovery, recoveryAfterRequest, recoveryEmailSchema, recoveryLoginIdSchema, saveRecovery } from "@/lib/password-recovery";

const schema = z.object({ loginIdentifier: recoveryLoginIdSchema, email: recoveryEmailSchema });
type Values = z.input<typeof schema>;

/**
 * D-37 (revised), step 1 of 3: the Login ID of the account to recover (filled in from the sign-in page, editable) and
 * the email address registered on that account. The server sends a code only when both belong to the same account, and
 * only to the address stored for it. The answer and the next screen are the same in every case (no enumeration).
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const options = useAuthOptions();
  const unavailable = options.data?.passwordRecoveryByEmail === false;
  const [error, setError] = useState<string | null>(null);
  const [initial] = useState(() => {
    const stored = loadRecovery();
    const fromLogin = (location.state as { loginIdentifier?: string } | null)?.loginIdentifier;
    return { loginIdentifier: fromLogin ?? stored?.loginIdentifier ?? "", email: stored?.email ?? "" };
  });
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const { loginIdentifier, email } = schema.parse(values);
    setError(null);
    try {
      const answer = await requestPasswordReset(loginIdentifier, email);
      saveRecovery(recoveryAfterRequest(loginIdentifier, email, answer.expiresInSeconds, answer.resendAfterSeconds));
      navigate("/forgot-password/verify", { state: { sentMessage: answer.message } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
  });

  return (
    <div className="grid min-h-svh place-items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <BrandLockup tone="dark" />
        <Card>
          <CardHeader>
            <CardTitle className="text-xl font-bold">Forgot your password?</CardTitle>
            <CardDescription>
              Enter your Login ID and the email address registered on your account. We'll send a six-digit verification code
              to that registered address.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {unavailable && (
              <div role="alert" className="flex gap-3 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
                <MailWarning className="mt-0.5 size-5 shrink-0" aria-hidden />
                <p>
                  Password recovery by email is not available right now because the server's email service is not configured or
                  cannot be reached. Ask an administrator to reset your password.
                </p>
              </div>
            )}
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <FormField label="Login ID" htmlFor="forgot-login" error={errors.loginIdentifier?.message}>
                <Input
                  id="forgot-login"
                  autoComplete="username"
                  autoFocus={!initial.loginIdentifier}
                  disabled={unavailable}
                  aria-invalid={!!errors.loginIdentifier}
                  {...form.register("loginIdentifier")}
                />
              </FormField>
              <FormField label="Registered email address" htmlFor="forgot-email" error={errors.email?.message}>
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  autoFocus={!!initial.loginIdentifier}
                  disabled={unavailable}
                  aria-invalid={!!errors.email}
                  {...form.register("email")}
                />
              </FormField>
              {error && (
                <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={isSubmitting || unavailable}>
                {isSubmitting ? <LoaderCircle className="animate-spin" /> : <Send />}
                Send verification code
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
