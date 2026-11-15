import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { LoaderCircle, Lock, RotateCcw, Save } from "lucide-react";
import type { PermissionInfo, PermissionKey } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { notifyError } from "@/components/crud/hooks";
import { usePermissions, useSaveRolePermissions } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { cn } from "@/lib/utils";

/**
 * D-34 / FR-2: the Administrator decides what each role may see and do.
 * Changes apply on the users' next request; the API enforces every permission.
 */
export function RolesPage() {
  const overview = usePermissions();
  const save = useSaveRolePermissions();
  const { user, refresh } = useAuth();
  // Unsaved edits per role id. Absent = unchanged.
  const [draft, setDraft] = useState<Record<number, Set<PermissionKey>>>({});

  const roles = useMemo(() => overview.data?.roles ?? [], [overview.data]);
  const groups = useMemo(() => {
    const map = new Map<string, PermissionInfo[]>();
    for (const p of overview.data?.permissions ?? []) map.set(p.category, [...(map.get(p.category) ?? []), p]);
    return [...map.entries()];
  }, [overview.data]);

  const granted = (roleId: number, key: PermissionKey) =>
    draft[roleId]?.has(key) ?? roles.find((r) => r.roleId === roleId)?.permissionKeys.includes(key) ?? false;

  function toggle(roleId: number, key: PermissionKey, on: boolean) {
    const role = roles.find((r) => r.roleId === roleId)!;
    const next = new Set(draft[roleId] ?? role.permissionKeys);
    if (on) next.add(key);
    else next.delete(key);
    const same = next.size === role.permissionKeys.length && role.permissionKeys.every((k) => next.has(k));
    setDraft((d) => {
      const copy = { ...d };
      if (same) delete copy[roleId];
      else copy[roleId] = next;
      return copy;
    });
  }

  const changedRoleIds = Object.keys(draft).map(Number);

  async function saveAll() {
    try {
      for (const roleId of changedRoleIds) {
        await save.mutateAsync({ roleId, permissionKeys: [...draft[roleId]] });
      }
      setDraft({});
      toast.success("Permissions saved. They apply from the users' next action.");
      if (user && changedRoleIds.includes(roles.find((r) => r.roleName === user.role)?.roleId ?? -1)) await refresh();
    } catch (e) {
      notifyError(e);
    }
  }

  return (
    <>
      <PageHeader
        kicker="ADMINISTRATION"
        title="Roles & permissions"
        description="Tick what each role may see and do. Pages and buttons follow these settings, and the server refuses anything a role is not allowed to do."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" disabled={!changedRoleIds.length || save.isPending} onClick={() => setDraft({})}>
              <RotateCcw />
              Discard
            </Button>
            <Button disabled={!changedRoleIds.length || save.isPending} onClick={saveAll}>
              {save.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
              Save changes{changedRoleIds.length ? ` (${changedRoleIds.length})` : ""}
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="overflow-x-auto">
          {overview.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : overview.isError ? (
            <p className="text-sm text-destructive">{overview.error.message}</p>
          ) : (
            <Table className="min-w-[720px] table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[52%]">Permission</TableHead>
                  {roles.map((r) => (
                    <TableHead key={r.roleId} className="text-center">
                      {r.roleName}
                      {draft[r.roleId] && <span className="ml-1 text-warning" title="Unsaved changes">●</span>}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map(([category, perms]) => (
                  <CategoryRows key={category} category={category} span={roles.length + 1}>
                    {perms.map((p) => (
                      <TableRow key={p.permissionKey}>
                        <TableCell className="whitespace-normal">
                          <span className="block font-medium">{p.description}</span>
                          <code className="text-xs text-muted-foreground">{p.permissionKey}</code>
                        </TableCell>
                        {roles.map((r) => {
                          const locked = r.lockedKeys.includes(p.permissionKey);
                          const id = `perm-${r.roleId}-${p.permissionKey}`;
                          return (
                            <TableCell key={r.roleId} className="text-center">
                              <span className="inline-flex items-center gap-1">
                                <Checkbox
                                  id={id}
                                  checked={granted(r.roleId, p.permissionKey)}
                                  disabled={locked || save.isPending}
                                  onCheckedChange={(v) => toggle(r.roleId, p.permissionKey, v === true)}
                                  aria-label={`${r.roleName}: ${p.description}`}
                                />
                                {locked && (
                                  <Lock
                                    className="size-3.5 text-muted-foreground"
                                    aria-label="Always granted to Administrators so nobody is locked out"
                                  />
                                )}
                              </span>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </CategoryRows>
                ))}
              </TableBody>
            </Table>
          )}
          <p className={cn("mt-4 text-xs text-muted-foreground")}>
            <Lock className="mr-1 inline size-3" />
            User and role management always stay with the Administrator role, so the system can never be locked.
          </p>
        </CardContent>
      </Card>
    </>
  );
}

function CategoryRows({ category, span, children }: { category: string; span: number; children: ReactNode }) {
  return (
    <>
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={span} className="bg-muted/50 pt-4 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          {category}
        </TableCell>
      </TableRow>
      {children}
    </>
  );
}
