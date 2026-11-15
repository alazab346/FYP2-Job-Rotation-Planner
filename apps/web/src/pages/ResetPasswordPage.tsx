import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, KeyRound, LoaderCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/FormField";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { resetPassword } from "@/api/password-reset";
import { newPasswordSchema, type NewPasswordValues } from "@/features/users/schemas";
import { PasswordInput } from "@/components/PasswordInput";

/** The token from the emailed link (#token=...). The fragment is never sent to any server. */
const tokenFromUrl = (): string | null => new URLSearchParams(window.location.hash.slice(1)).get("token");

/** D-37: choose a new password from the emailed one-time link. */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [token] = useState(tokenFromUrl);
  // Remove the token from the address bar (and browser history) once it has been read.
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ newPassword }) => {
    if (!token) return;
    setError(null);
    try {
      const { message } = await resetPassword(token, newPassword);
      toast.success(message);
      navigate("/login", { replace: true });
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
            <CardTitle className="flex items-center gap-2 text-xl font-bold">
              <KeyRound className="size-5" />
              Choose a new password
            </CardTitle>
            <CardDescription>After this, you're signed out on every device and can sign in with the new password.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!token ? (
              <p className="text-sm text-destructive">
                This page needs the link from the reset email. <Link to="/forgot-password" className="underline">Ask for a new link</Link>.
              </p>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <FormField label="New password" htmlFor="reset-new" error={errors.newPassword?.message} hint="8+ characters with a letter and a number.">
                  <PasswordInput id="reset-new" autoComplete="new-password" autoFocus aria-invalid={!!errors.newPassword} {...form.register("newPassword")} />
                </FormField>
                <FormField label="Confirm new password" htmlFor="reset-confirm" error={errors.confirmPassword?.message}>
                  <PasswordInput id="reset-confirm" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
                </FormField>
                {error && (
                  <p className="text-sm text-destructive">
                    {error} <Link to="/forgot-password" className="underline">Ask for a new link</Link>.
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? <LoaderCircle className="animate-spin" /> : <Save />}
                  Set new password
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
