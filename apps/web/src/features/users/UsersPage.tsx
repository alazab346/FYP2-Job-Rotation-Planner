import { useMemo, useState } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AppUser, RoleName } from "@job-planner/shared";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { notifyError, useEditDialog, useListFilter } from "@/components/crud/hooks";
import { EmptyRow, ListToolbar, LoadingRows, RowActions, RowNumberCell, RowNumberHead } from "@/components/crud/kit";
import { useEmployees, useRoles, useSetUserActive, useUsers } from "@/api/queries";
import { useAuth, useCan } from "@/auth/auth-context";
import { employeeCode, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { UserDialog } from "./UserDialog";
import { ResetPasswordDialog } from "./ResetPasswordDialog";
import { DeleteUserDialog } from "./DeleteUserDialog";
import { SortableHead } from "@/components/crud/SortableHead";
import { useSort } from "@/components/crud/sorting";

const roleTone: Record<RoleName, string> = {
  Administrator: "bg-primary text-primary-foreground",
  Supervisor: "bg-info-soft text-info",
  Employee: "bg-success-soft text-success",
};

export interface UserRow {
  user: AppUser;
  /** For search/sort: the login ID. */
  name: string;
  isActive: boolean;
  roleName: RoleName;
  employee: { employeeId: number; name: string } | null;
}

/** FR-1 to FR-3: Administrators create, update, deactivate and assign roles to accounts. */
export function UsersPage() {
  const canManage = useCan()("users.manage");
  const { user: me } = useAuth();
  const users = useUsers();
  const roles = useRoles();
  const employees = useEmployees();
  const setActive = useSetUserActive();
  const dialog = useEditDialog<UserRow>();
  const [resetting, setResetting] = useState<AppUser | null>(null);
  const [deleting, setDeleting] = useState<UserRow | null>(null);

  const rows = useMemo<UserRow[] | undefined>(() => {
    if (!users.data || !roles.data) return undefined;
    return users.data.map((user) => {
      const employee = employees.data?.find((e) => e.userId === user.userId);
      return {
        user,
        name: user.loginIdentifier,
        isActive: user.accountStatus === "active",
        roleName: roles.data.find((r) => r.roleId === user.roleId)?.roleName ?? "Employee",
        employee: employee ? { employeeId: employee.employeeId, name: employee.name } : null,
      };
    });
  }, [users.data, roles.data, employees.data]);

  const list = useListFilter(
    rows,
    (row) => `${row.roleName} ${row.employee?.name ?? ""} ${row.user.fullName ?? ""} ${row.user.email ?? ""}`,
  );
  const sorting = useSort(list.visible, {
    name: (r) => r.name,
    role: (r) => r.roleName,
    employee: (r) => r.employee?.name,
    status: (r) => r.isActive,
  });

  function toggleActive(row: UserRow) {
    if (!me) return;
    setActive.mutate(
      { id: row.user.userId, isActive: !row.isActive, actingUserId: me.userId },
      {
        onSuccess: () => toast.success(`${row.name} ${row.isActive ? "deactivated" : "reactivated"}.`),
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <PageHeader
        kicker="ADMINISTRATION"
        title="User accounts"
        description="Create accounts, assign roles, reset passwords and deactivate access. Deactivated accounts can no longer sign in and can be reactivated later."
      />

      <Card>
        <CardContent>
          <ListToolbar
            search={list.search}
            onSearchChange={list.setSearch}
            searchPlaceholder="Search accounts"
            showInactive={list.showInactive}
            onShowInactiveChange={list.setShowInactive}
            addLabel="Add account"
            onAdd={canManage ? dialog.openCreate : undefined}
          />
          <Table className="min-w-[720px] table-fixed">
            <TableHeader>
              <TableRow>
                <RowNumberHead />
                <SortableHead column="name" sort={sorting.sort} onSort={sorting.toggle} className="w-[28%]">
              Account
            </SortableHead>
                <SortableHead column="role" sort={sorting.sort} onSort={sorting.toggle} className="w-[20%]">
              Role
            </SortableHead>
                <SortableHead column="employee" sort={sorting.sort} onSort={sorting.toggle} className="w-[30%]">
              Linked employee record
            </SortableHead>
                <SortableHead column="status" sort={sorting.sort} onSort={sorting.toggle} className="w-[16%]">
              Status
            </SortableHead>
                <TableHead className="w-14" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {!list.visible.length && (users.isPending || roles.isPending) ? (
                <LoadingRows columns={6} />
              ) : list.visible.length === 0 ? (
                <EmptyRow columns={6} message="No accounts match." />
              ) : (
                sorting.sorted.map((row, index) => (
                  <TableRow key={row.user.userId} className={row.isActive ? undefined : "text-muted-foreground"}>
                    <RowNumberCell index={index} />
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold">
                          {initials(row.employee?.name ?? row.name)}
                        </span>
                        <span className="min-w-0 leading-tight">
                          <span className="block truncate font-semibold">
                            {row.name}
                            {row.user.userId === me?.userId && (
                              <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>
                            )}
                          </span>
                          {(row.user.fullName || row.user.email) && (
                            <span className="block truncate text-xs text-muted-foreground">
                              {[row.user.fullName, row.user.email].filter(Boolean).join(" · ")}
                            </span>
                          )}
                          {row.user.mustChangePassword && row.isActive && (
                            <span className="block text-xs text-warning">Must set a new password</span>
                          )}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold select-none", roleTone[row.roleName])}>
                        {row.roleName}
                      </span>
                    </TableCell>
                    <TableCell>
                      {row.employee ? (
                        <span className="block truncate">
                          {row.employee.name}
                          <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">
                            {employeeCode(row.employee.employeeId)}
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge active={row.isActive} />
                    </TableCell>
                    <TableCell>
                      <RowActions
                        hidden={!canManage}
                        label={row.name}
                        isActive={row.isActive}
                        pending={setActive.isPending && setActive.variables?.id === row.user.userId}
                        onEdit={() => dialog.openEdit(row)}
                        onToggleActive={() => toggleActive(row)}
                        extraItems={
                          row.user.userId === me?.userId
                            ? []
                            : [
                                { label: "Reset password", icon: <KeyRound />, onSelect: () => setResetting(row.user) },
                                { label: "Delete…", icon: <Trash2 />, onSelect: () => setDeleting(row), destructive: true },
                              ]
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {deleting && (
        <DeleteUserDialog
          account={deleting.user}
          onClose={() => setDeleting(null)}
          onToggleActive={() => {
            toggleActive(deleting);
            setDeleting(null);
          }}
        />
      )}
      <ResetPasswordDialog key={`reset-${resetting?.userId ?? 0}`} account={resetting} onOpenChange={(open) => !open && setResetting(null)} />
      <UserDialog
        key={`edit-${dialog.version}`}
        open={dialog.open}
        onOpenChange={dialog.setOpen}
        editing={dialog.editing}
        roles={roles.data ?? []}
        employees={employees.data ?? []}
      />
    </>
  );
}
