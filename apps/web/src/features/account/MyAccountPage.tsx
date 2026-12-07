import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { LoaderCircle, Save } from "lucide-react";
import type { AppUser } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { FormField } from "@/components/FormField";
import { PageHeader } from "@/components/PageHeader";
import { notifyError } from "@/components/crud/hooks";
import { useAccount, useUpdateAccount } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { profileBody, profileSchema, type ProfileValues } from "@/features/users/schemas";
import { PasswordChangeForm } from "./PasswordChangeForm";
import { PrivacyDataSection } from "./PrivacyDataSection";

/** D-35: every signed-in user maintains their own details and password. */
export function MyAccountPage() {
  const { user } = useAuth();
  const account = useAccount();

  return (
    <>
      <PageHeader
        kicker="MY ACCOUNT"
        title="My account"
        description="Your sign-in details. Changing your password signs you out on every other device."
      />
      <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              Login ID <span className="font-semibold text-foreground">{user?.loginIdentifier}</span> · Role{" "}
              <span className="font-semibold text-foreground">{user?.role}</span>. Only an administrator can change these.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {account.isPending ? (
              <div className="space-y-3">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : account.isError ? (
              <p className="text-sm text-destructive">{account.error.message}</p>
            ) : (
              <ProfileForm key={account.data.userId} account={account.data} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>Enter your current password, then choose a new one.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordChangeForm onDone={() => toast.success("Password changed. Other sessions were signed out.")} />
          </CardContent>
        </Card>
      </div>
      <PrivacyDataSection />
      </div>
    </>
  );
}

function ProfileForm({ account }: { account: AppUser }) {
  const update = useUpdateAccount();
  const { refresh } = useAuth();
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: account.fullName ?? "", email: account.email ?? "", phone: account.phone ?? "" },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    update.mutate(profileBody(values), {
      onSuccess: async (saved) => {
        form.reset({ fullName: saved.fullName ?? "", email: saved.email ?? "", phone: saved.phone ?? "" });
        await refresh();
        toast.success("Profile saved.");
      },
      onError: notifyError,
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormField label="Full name" htmlFor="acc-name" error={errors.fullName?.message}>
        <Input id="acc-name" autoComplete="name" aria-invalid={!!errors.fullName} {...form.register("fullName")} />
      </FormField>
      <FormField label="Email" htmlFor="acc-email" error={errors.email?.message} hint="Needed to reset a forgotten password by email.">
        <Input id="acc-email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
      </FormField>
      <FormField label="Phone" htmlFor="acc-phone" error={errors.phone?.message}>
        <Input id="acc-phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...form.register("phone")} />
      </FormField>
      <Button type="submit" disabled={!isDirty || update.isPending}>
        {update.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
        Save profile
      </Button>
    </form>
  );
}
