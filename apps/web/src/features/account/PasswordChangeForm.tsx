import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { LoaderCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/FormField";
import { notifyError } from "@/components/crud/hooks";
import { useChangePassword } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { passwordField } from "@/features/users/schemas";

const schema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password."), newPassword: passwordField, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: "Choose a password different from the current one.",
    path: ["newPassword"],
  });
type Values = z.infer<typeof schema>;

/** D-35: change one's own password (current password required). Other sessions are signed out. */
export function PasswordChangeForm({ currentLabel = "Current password", onDone }: { currentLabel?: string; onDone: () => void }) {
  const change = useChangePassword();
  const { refresh } = useAuth();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(({ currentPassword, newPassword }) =>
    change.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: async () => {
          await refresh();
          form.reset();
          onDone();
        },
        onError: notifyError,
      },
    ),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormField label={currentLabel} htmlFor="pw-current" error={errors.currentPassword?.message}>
        <Input id="pw-current" type="password" autoComplete="current-password" aria-invalid={!!errors.currentPassword} {...form.register("currentPassword")} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="New password" htmlFor="pw-new" error={errors.newPassword?.message} hint="8+ characters with a letter and a number.">
          <Input id="pw-new" type="password" autoComplete="new-password" aria-invalid={!!errors.newPassword} {...form.register("newPassword")} />
        </FormField>
        <FormField label="Confirm new password" htmlFor="pw-confirm" error={errors.confirmPassword?.message}>
          <Input id="pw-confirm" type="password" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
        </FormField>
      </div>
      <Button type="submit" disabled={change.isPending}>
        {change.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
        Change password
      </Button>
    </form>
  );
}
