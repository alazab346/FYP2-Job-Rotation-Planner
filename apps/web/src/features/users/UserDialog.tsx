import { useMemo, useState } from "react";
import { KeyRound, LoaderCircle } from "lucide-react";
import { Controller, useForm, type Control, type FieldErrors, type FieldValues, type Path, type UseFormRegister } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { Employee, Role } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/api/http";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/FormField";
import { notifyError } from "@/components/crud/hooks";
import { FormDialog, NumberSelect } from "@/components/crud/kit";
import { useCreateUser, useUpdateUser } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { employeeCode } from "@/lib/format";
import { rememberLoginIdChange } from "@/lib/login-notice";
import {
  EMPLOYEE_ROLE_ID,
  emptyProfile,
  profileBody,
  type ProfileValues,
  userCreateSchema,
  userUpdateSchemaFor,
  type UserCreateValues,
  type UserUpdateValues,
} from "./schemas";
import type { UserRow } from "./UsersPage";
import { PasswordInput } from "@/components/PasswordInput";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: UserRow | null;
  roles: Role[];
  employees: Employee[];
}

export function UserDialog(props: Props) {
  return props.editing ? <EditUserDialog {...props} editing={props.editing} /> : <CreateUserDialog {...props} />;
}

/** Active employee records that have no account yet (plus the one already linked to this account). */
function linkableEmployees(employees: Employee[], userId: number | null) {
  return employees
    .filter((e) => e.isActive && (e.userId === null || e.userId === userId))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function CreateUserDialog({ open, onOpenChange, roles, employees }: Props) {
  const create = useCreateUser();
  const form = useForm<UserCreateValues>({
    resolver: zodResolver(userCreateSchema),
    defaultValues: {
      ...emptyProfile,
      loginIdentifier: "",
      roleId: undefined,
      employeeId: null,
      password: "",
      confirmPassword: "",
    },
  });
  const { errors } = form.formState;
  const roleId = form.watch("roleId");

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(
      {
        loginIdentifier: values.loginIdentifier,
        roleId: values.roleId,
        employeeId: values.employeeId,
        password: values.password,
        ...profileBody(values),
      },
      {
      onSuccess: (user) => {
        toast.success(`Account ${user.loginIdentifier} created.`);
        onOpenChange(false);
      },
      onError: notifyError,
      },
    ),
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add account"
      description="Create a sign-in account and assign its role. The user must replace the temporary password at the first sign-in."
      submitting={create.isPending}
      submitLabel="Create account"
      onSubmit={onSubmit}
    >
      <FormField
        label="Login ID"
        htmlFor="user-login"
        error={errors.loginIdentifier?.message}
        hint="Lower-case letters, numbers, dot, dash or underscore."
      >
        <Input id="user-login" autoFocus autoComplete="off" aria-invalid={!!errors.loginIdentifier} {...form.register("loginIdentifier")} />
      </FormField>
      <ProfileFields register={form.register as unknown as UseFormRegister<ProfileValues>} errors={errors} />
      <FormField label="Role" htmlFor="user-role" error={errors.roleId?.message}>
        <NumberSelect
          control={form.control}
          name="roleId"
          id="user-role"
          placeholder="Select a role"
          options={roles.map((r) => ({ value: r.roleId, label: r.roleName }))}
          invalid={!!errors.roleId}
        />
      </FormField>
      <EmployeeLinkField
        control={form.control}
        name="employeeId"
        employees={linkableEmployees(employees, null)}
        required={roleId === EMPLOYEE_ROLE_ID}
        error={errors.employeeId?.message}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Temporary password" htmlFor="user-password" error={errors.password?.message}>
          <PasswordInput id="user-password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
        </FormField>
        <FormField label="Confirm password" htmlFor="user-confirm" error={errors.confirmPassword?.message}>
          <PasswordInput id="user-confirm" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
        </FormField>
      </div>
    </FormDialog>
  );
}

function EditUserDialog({ open, onOpenChange, roles, employees, editing }: Props & { editing: UserRow }) {
  const { user: me, logout } = useAuth();
  const update = useUpdateUser();
  // Renaming is an Administrator-only action; the server enforces it too (this only decides what the form shows).
  const canRename = me?.role === "Administrator";
  const currentLoginId = editing.user.loginIdentifier;
  const currentNormalised = currentLoginId.trim().toLowerCase(); // what the form produces when the field is left alone
  const schema = useMemo(() => userUpdateSchemaFor(currentLoginId), [currentLoginId]);
  const form = useForm<UserUpdateValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      loginIdentifier: currentLoginId,
      roleId: editing.user.roleId,
      employeeId: editing.employee?.employeeId ?? null,
      fullName: editing.user.fullName ?? "",
      email: editing.user.email ?? "",
      phone: editing.user.phone ?? "",
    },
  });
  const { errors } = form.formState;
  const roleId = form.watch("roleId");
  // The values waiting for the Administrator's confirmation of a Login ID change (nothing is saved before that).
  const [confirming, setConfirming] = useState<UserUpdateValues | null>(null);
  const isSelf = me?.userId === editing.user.userId;

  function save(input: UserUpdateValues) {
    if (!me) return;
    const renamed = canRename && input.loginIdentifier !== currentNormalised;
    update.mutate(
      {
        id: editing.user.userId,
        // The Login ID is sent only when it was changed on purpose: a normal edit can never rename an account.
        input: { roleId: input.roleId, employeeId: input.employeeId, ...profileBody(input), ...(renamed ? { loginIdentifier: input.loginIdentifier } : {}) },
        actingUserId: me.userId,
      },
      {
        onSuccess: async (saved) => {
          setConfirming(null);
          onOpenChange(false);
          if (!saved.loginIdChanged) {
            toast.success(`Account ${saved.loginIdentifier} updated.`);
            return;
          }
          toast.success(`Login ID changed from ${currentLoginId} to ${saved.loginIdentifier}. The old Login ID no longer works.`);
          if (saved.sessionEnded) {
            // Their own session ended with the rename. Signing out sends the app to the sign-in page by itself; the
            // new Login ID travels in a one-time notice (a manual redirect with router state would be overwritten).
            rememberLoginIdChange(saved.loginIdentifier);
            await logout();
          }
        },
        onError: (e) => {
          setConfirming(null);
          if (e instanceof ApiError && e.status === 409 && /login id/i.test(e.message)) form.setError("loginIdentifier", { type: "server", message: e.message }, { shouldFocus: true });
          else notifyError(e);
        },
      },
    );
  }

  const onSubmit = form.handleSubmit((input) => {
    if (canRename && input.loginIdentifier !== currentNormalised) setConfirming(input);
    else save(input);
  });

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={`Edit ${editing.name}`}
        description={
          canRename
            ? "Change the person's details, role, linked employee record or Login ID."
            : "Change the person's details, role or linked employee record. Only an Administrator can change a Login ID."
        }
        submitting={update.isPending}
        submitLabel="Save changes"
        onSubmit={onSubmit}
      >
        <FormField
          label="Login ID"
          htmlFor="user-login"
          error={errors.loginIdentifier?.message}
          hint={
            canRename
              ? "Changing it signs this person out everywhere; they use the new Login ID from their next sign-in. Their password and records stay the same."
              : undefined
          }
        >
          <Input
            id="user-login"
            autoComplete="off"
            spellCheck={false}
            disabled={!canRename}
            aria-invalid={!!errors.loginIdentifier}
            {...form.register("loginIdentifier")}
          />
        </FormField>
        <ProfileFields register={form.register as unknown as UseFormRegister<ProfileValues>} errors={errors} />
        <FormField label="Role" htmlFor="user-role" error={errors.roleId?.message}>
          <NumberSelect
            control={form.control}
            name="roleId"
            id="user-role"
            placeholder="Select a role"
            options={roles.map((r) => ({ value: r.roleId, label: r.roleName }))}
            invalid={!!errors.roleId}
          />
        </FormField>
        <EmployeeLinkField
          control={form.control}
          name="employeeId"
          employees={linkableEmployees(employees, editing.user.userId)}
          required={roleId === EMPLOYEE_ROLE_ID}
          error={errors.employeeId?.message}
        />
      </FormDialog>

      <Dialog open={confirming !== null} onOpenChange={(o) => !o && !update.isPending && setConfirming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-5" aria-hidden />
              Change this Login ID?
            </DialogTitle>
            <DialogDescription>
              The Login ID changes from <strong className="text-foreground">{currentLoginId}</strong> to{" "}
              <strong className="text-foreground" data-testid="confirm-new-login-id">{confirming?.loginIdentifier}</strong>.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>The old Login ID stops working immediately; the new one works with the same password.</li>
            <li>{isSelf ? "You are changing your own Login ID: you will be signed out and must sign in again." : "The person is signed out on every device and must sign in again."}</li>
            <li>Their records, role and permissions do not change.</li>
          </ul>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={update.isPending} onClick={() => setConfirming(null)}>
              Go back
            </Button>
            <Button type="button" disabled={update.isPending} onClick={() => confirming && save(confirming)} data-testid="confirm-login-id-change">
              {update.isPending && <LoaderCircle className="animate-spin" />}
              Change Login ID
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Full name, email and phone (D-35). */
function ProfileFields({ register, errors }: { register: UseFormRegister<ProfileValues>; errors: FieldErrors<ProfileValues> }) {
  return (
    <>
      <FormField label="Full name" htmlFor="user-fullname" error={errors.fullName?.message}>
        <Input id="user-fullname" autoComplete="off" aria-invalid={!!errors.fullName} {...register("fullName")} />
      </FormField>
      {/* Email on its own full-width row: addresses are long, and a half-width column cut them off. The input scrolls
          inside itself for very long ones, so the dialog never grows sideways. */}
      <FormField label="Email (optional)" htmlFor="user-email" error={errors.email?.message} hint="The registered address for password recovery codes.">
        <Input
          id="user-email"
          type="email"
          inputMode="email"
          autoComplete="off"
          spellCheck={false}
          maxLength={255}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "user-email-error" : undefined}
          className="w-full min-w-0 text-ellipsis"
          {...register("email")}
        />
      </FormField>
      <FormField label="Phone (optional)" htmlFor="user-phone" error={errors.phone?.message}>
        <Input id="user-phone" type="tel" autoComplete="off" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "user-phone-error" : undefined} {...register("phone")} />
      </FormField>
    </>
  );
}

const NONE = "none";

function EmployeeLinkField<T extends FieldValues>({
  control,
  name,
  employees,
  required,
  error,
}: {
  control: Control<T>;
  name: Path<T>;
  employees: Employee[];
  required: boolean;
  error?: string;
}) {
  return (
    <FormField
      label={required ? "Linked employee record" : "Linked employee record (optional)"}
      htmlFor="user-employee"
      error={error}
      hint={
        required
          ? "Employee accounts see only this record's data."
          : "Only employees without an account are listed."
      }
    >
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            value={field.value === null || field.value === undefined ? NONE : String(field.value)}
            onValueChange={(value) => field.onChange(value === NONE ? null : Number(value))}
          >
            <SelectTrigger id="user-employee" className="w-full" aria-invalid={!!error} onBlur={field.onBlur}>
              <SelectValue placeholder="Select an employee" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No linked employee</SelectItem>
              {employees.map((e) => (
                <SelectItem key={e.employeeId} value={String(e.employeeId)}>
                  {e.name} · {employeeCode(e.employeeId)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </FormField>
  );
}
