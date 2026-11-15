import { Controller, useForm, type Control, type FieldErrors, type FieldValues, type Path, type UseFormRegister } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { Employee, Role } from "@job-planner/shared";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/FormField";
import { notifyError } from "@/components/crud/hooks";
import { FormDialog, NumberSelect } from "@/components/crud/kit";
import { useCreateUser, useUpdateUser } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { employeeCode } from "@/lib/format";
import {
  EMPLOYEE_ROLE_ID,
  emptyProfile,
  profileBody,
  type ProfileValues,
  userCreateSchema,
  userUpdateSchema,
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
  const { user: me } = useAuth();
  const update = useUpdateUser();
  const form = useForm<UserUpdateValues>({
    resolver: zodResolver(userUpdateSchema),
    defaultValues: {
      roleId: editing.user.roleId,
      employeeId: editing.employee?.employeeId ?? null,
      fullName: editing.user.fullName ?? "",
      email: editing.user.email ?? "",
      phone: editing.user.phone ?? "",
    },
  });
  const { errors } = form.formState;
  const roleId = form.watch("roleId");

  const onSubmit = form.handleSubmit((input) => {
    if (!me) return;
    update.mutate(
      {
        id: editing.user.userId,
        input: { roleId: input.roleId, employeeId: input.employeeId, ...profileBody(input) },
        actingUserId: me.userId,
      },
      {
        onSuccess: (user) => {
          toast.success(`Account ${user.loginIdentifier} updated.`);
          onOpenChange(false);
        },
        onError: notifyError,
      },
    );
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit ${editing.name}`}
      description="Change the person's details, role or linked employee record. The login ID cannot be changed."
      submitting={update.isPending}
      submitLabel="Save changes"
      onSubmit={onSubmit}
    >
      <FormField label="Login ID" htmlFor="user-login">
        <Input id="user-login" value={editing.name} disabled readOnly />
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
  );
}

/** Full name, email and phone (D-35). */
function ProfileFields({ register, errors }: { register: UseFormRegister<ProfileValues>; errors: FieldErrors<ProfileValues> }) {
  return (
    <>
      <FormField label="Full name" htmlFor="user-fullname" error={errors.fullName?.message}>
        <Input id="user-fullname" autoComplete="off" aria-invalid={!!errors.fullName} {...register("fullName")} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Email (optional)" htmlFor="user-email" error={errors.email?.message} hint="Used for password reset emails.">
          <Input id="user-email" type="email" autoComplete="off" aria-invalid={!!errors.email} {...register("email")} />
        </FormField>
        <FormField label="Phone (optional)" htmlFor="user-phone" error={errors.phone?.message}>
          <Input id="user-phone" type="tel" autoComplete="off" aria-invalid={!!errors.phone} {...register("phone")} />
        </FormField>
      </div>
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
