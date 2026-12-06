import { isValidEmail } from "@/lib/email-policy";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { LoaderCircle, Lock, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { FormField } from "@/components/FormField";
import { PageHeader } from "@/components/PageHeader";
import { notifyError } from "@/components/crud/hooks";
import { useMyProfile, useUpdateMyProfile } from "@/api/queries";
import type { MyProfileView as MyProfile } from "@job-planner/shared";
import { useAuth } from "@/auth/auth-context";
import { employeeCode } from "@/lib/format";
import { NotLinked } from "./shared";

const contactSchema = z.object({
  contactPhone: z
    .string()
    .trim()
    .max(20, "20 characters or fewer.")
    .regex(/^[+\d\s()-]*$/, "Use digits, spaces, +, - or brackets."),
  contactEmail: z.union([z.literal(""), z.string().trim().max(100, "Enter a valid email address.").refine(isValidEmail, "Enter a valid email address.")]),
});
type ContactValues = z.infer<typeof contactSchema>;

/** FR-11, FR-12: view your profile and maintain the details you are allowed to change. */
export function MyProfilePage() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? null;
  const profile = useMyProfile(employeeId);
  if (employeeId === null) return <NotLinked />;

  return (
    <>
      <PageHeader kicker="SELF-SERVICE" title="My profile" description="Your employee record. You can update your contact details; other fields are maintained by the administrator." />
      {profile.isPending ? (
        <Skeleton className="h-80 w-full rounded-xl" />
      ) : profile.isError ? (
        <NotLinked />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-bold">Employee record</CardTitle>
              <CardDescription className="flex items-center gap-1.5">
                <Lock className="size-3.5" /> Managed by the administrator
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-4 gap-y-3 text-sm">
                <dt className="text-muted-foreground">Full name</dt>
                <dd className="font-medium">{profile.data.name}</dd>
                <dt className="text-muted-foreground">Employee number</dt>
                <dd className="font-medium tabular-nums">{employeeCode(profile.data.employeeId)}</dd>
                <dt className="text-muted-foreground">Department</dt>
                <dd className="font-medium">{profile.data.departmentName}</dd>
                <dt className="text-muted-foreground">Login ID</dt>
                <dd className="font-medium">{profile.data.loginIdentifier ?? "—"}</dd>
                <dt className="text-muted-foreground">Role</dt>
                <dd className="font-medium">{user?.role}</dd>
              </dl>
            </CardContent>
          </Card>
          <ContactForm key={profile.dataUpdatedAt} profile={profile.data} employeeId={employeeId} />
        </div>
      )}
    </>
  );
}

function ContactForm({ profile, employeeId }: { profile: MyProfile; employeeId: number }) {
  const save = useUpdateMyProfile(employeeId);
  const form = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { contactPhone: profile.contactPhone, contactEmail: profile.contactEmail },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit((input) =>
    save.mutate(input, {
      onSuccess: () => toast.success("Contact details saved."),
      onError: notifyError,
    }),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Contact details</CardTitle>
        <CardDescription>Used by your supervisor to reach you about training and rotations.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <FormField label="Phone" htmlFor="contactPhone" error={errors.contactPhone?.message}>
            <Input id="contactPhone" type="tel" autoComplete="tel" aria-invalid={!!errors.contactPhone} {...form.register("contactPhone")} />
          </FormField>
          <FormField label="Email" htmlFor="contactEmail" error={errors.contactEmail?.message}>
            <Input id="contactEmail" type="email" autoComplete="email" aria-invalid={!!errors.contactEmail} {...form.register("contactEmail")} />
          </FormField>
          <div className="flex justify-end">
            <Button type="submit" disabled={!isDirty || save.isPending}>
              {save.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
              Save
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
