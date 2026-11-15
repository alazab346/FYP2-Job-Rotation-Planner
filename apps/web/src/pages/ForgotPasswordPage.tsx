import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router";
import { ArrowLeft, LoaderCircle, MailCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/FormField";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { requestPasswordReset } from "@/api/password-reset";

const schema = z.object({ email: z.string().trim().email("Enter a valid email address.") });

/** D-37: ask for a one-time reset link by email. The answer never reveals whether the email is registered. */
export function ForgotPasswordPage() {
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setError(null);
    try {
      setSentMessage((await requestPasswordReset(email)).message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  });

  return (
    <div className="grid min-h-svh place-items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <BrandLockup tone="dark" />
        <Card>
          <CardHeader>
            <CardTitle className="text-xl font-bold">Forgot your password?</CardTitle>
            <CardDescription>Enter the email address saved on your account. We'll send a link to choose a new password.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sentMessage ? (
              <div className="flex gap-3 rounded-lg border border-success/30 bg-success-soft p-3 text-sm" role="status">
                <MailCheck className="mt-0.5 size-5 shrink-0 text-success" />
                <p>
                  {sentMessage} The link works once, for 5 minutes. No email? Check the address, or ask an administrator to
                  reset your password.
                </p>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <FormField label="Email" htmlFor="forgot-email" error={errors.email?.message}>
                  <Input id="forgot-email" type="email" autoComplete="email" autoFocus aria-invalid={!!errors.email} {...form.register("email")} />
                </FormField>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? <LoaderCircle className="animate-spin" /> : <Send />}
                  Send reset link
                </Button>
              </form>
            )}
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
