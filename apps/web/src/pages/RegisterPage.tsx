import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, LoaderCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/FormField";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { useAuthOptions, useRegisterEmployee } from "@/api/queries";
import { registrationSchema, type RegistrationValues } from "@/features/users/schemas";
import { parseEmployeeCode } from "@/lib/format";
import { PasswordInput } from "@/components/PasswordInput";

/**
 * FR-4: an Employee registers a self-service account linked to their
 * EXISTING employee record (matched by employee number + name). No new
 * employee record is created.
 */
export function RegisterPage() {
  const navigate = useNavigate();
  const register = useRegisterEmployee();
  const options = useAuthOptions();
  const form = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { employeeCode: "", fullName: "", loginIdentifier: "", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    register.mutate(
      {
        employeeId: parseEmployeeCode(values.employeeCode)!,
        fullName: values.fullName,
        loginIdentifier: values.loginIdentifier,
        password: values.password,
      },
      {
        onSuccess: ({ loginIdentifier }) => {
          toast.success(`Account ${loginIdentifier} created. You can sign in now.`);
          navigate("/login", { replace: true, state: { loginIdentifier } });
        },
      },
    ),
  );

  // The server refuses registration unless it is enabled; the page says so instead of offering a form that fails.
  // Fail closed: unless the server confirms that registration is enabled, no form is offered.
  if (!options.data?.selfRegistration)
    return (
      <div className="flex min-h-svh items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <BrandLockup tone="dark" />
          <Card>
            <CardHeader>
              <CardTitle className="text-xl font-bold">Accounts are created by your administrator</CardTitle>
              <CardDescription>
                {options.isPending ? "Checking whether self-service registration is available…" : "Self-service registration is not available. Ask your administrator to create your account."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link to="/login">
                  <ArrowLeft />
                  Back to sign in
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );

  return (
    <div className="flex min-h-svh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <BrandLockup tone="dark" />
        <Card>
          <CardHeader>
            <div className="mb-2 grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
              <UserPlus className="size-5" />
            </div>
            <CardTitle className="text-xl font-bold">Self-service registration</CardTitle>
            <CardDescription>
              Create your account using the employee number and name on your existing employee record. Ask your
              administrator if you don't know your employee number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <FormField label="Employee number" htmlFor="reg-code" error={errors.employeeCode?.message}>
                  <Input id="reg-code" placeholder="E-0001" autoFocus aria-invalid={!!errors.employeeCode} {...form.register("employeeCode")} />
                </FormField>
                <FormField label="Full name" htmlFor="reg-name" error={errors.fullName?.message}>
                  <Input id="reg-name" autoComplete="name" aria-invalid={!!errors.fullName} {...form.register("fullName")} />
                </FormField>
              </div>
              <FormField
                label="Choose a login ID"
                htmlFor="reg-login"
                error={errors.loginIdentifier?.message}
                hint="Lower-case letters, numbers, dot, dash or underscore."
              >
                <Input id="reg-login" autoComplete="username" aria-invalid={!!errors.loginIdentifier} {...form.register("loginIdentifier")} />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Password" htmlFor="reg-password" error={errors.password?.message}>
                  <PasswordInput id="reg-password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
                </FormField>
                <FormField label="Confirm password" htmlFor="reg-confirm" error={errors.confirmPassword?.message}>
                  <PasswordInput id="reg-confirm" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
                </FormField>
              </div>

              {register.error && (
                <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                  {register.error.message}
                </p>
              )}

              <p className="text-xs text-muted-foreground">
                By creating an account, you agree to the{" "}
                <Link to="/terms" className="text-primary underline" target="_blank" rel="noopener noreferrer">Terms of Service</Link>{" "}
                and acknowledge the{" "}
                <Link to="/privacy" className="text-primary underline" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>.
              </p>

              <Button type="submit" size="lg" className="h-10 w-full" disabled={register.isPending}>
                {register.isPending ? <LoaderCircle className="animate-spin" /> : <UserPlus />}
                Create my account
              </Button>
            </form>
          </CardContent>
        </Card>
        <Button asChild variant="ghost" className="w-full">
          <Link to="/login">
            <ArrowLeft />
            Back to sign in
          </Link>
        </Button>
      </div>
    </div>
  );
}
