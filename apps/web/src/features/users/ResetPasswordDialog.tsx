import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/FormField";
import { notifyError } from "@/components/crud/hooks";
import { FormDialog } from "@/components/crud/kit";
import { useResetUserPassword } from "@/api/queries";
import { newPasswordSchema, type NewPasswordValues } from "./schemas";

/** D-35: an Administrator sets a temporary password; the user must change it at the next sign-in. */
export function ResetPasswordDialog({
  account,
  onOpenChange,
}: {
  account: { userId: number; loginIdentifier: string } | null;
  onOpenChange: (open: boolean) => void;
}) {
  const reset = useResetUserPassword();
  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(({ newPassword }) => {
    if (!account) return;
    reset.mutate(
      { id: account.userId, newPassword },
      {
        onSuccess: () => {
          toast.success(`Temporary password set for ${account.loginIdentifier}. They were signed out and must choose a new one.`);
          onOpenChange(false);
        },
        onError: notifyError,
      },
    );
  });

  return (
    <FormDialog
      open={account !== null}
      onOpenChange={onOpenChange}
      title={`Reset password${account ? ` for ${account.loginIdentifier}` : ""}`}
      description="Give the person this temporary password in person. Their open sessions end now, and they must choose their own password at the next sign-in."
      submitting={reset.isPending}
      submitLabel="Set temporary password"
      onSubmit={onSubmit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Temporary password" htmlFor="reset-password" error={errors.newPassword?.message}>
          <Input id="reset-password" type="password" autoComplete="new-password" autoFocus aria-invalid={!!errors.newPassword} {...form.register("newPassword")} />
        </FormField>
        <FormField label="Confirm password" htmlFor="reset-confirm" error={errors.confirmPassword?.message}>
          <Input id="reset-confirm" type="password" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
        </FormField>
      </div>
    </FormDialog>
  );
}
