import { toast } from "sonner";
import { LoaderCircle, Power, PowerOff, ShieldAlert, Trash2 } from "lucide-react";
import type { AppUser } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { notifyError } from "@/components/crud/hooks";
import { useDeleteUser, useDeletionCheck } from "@/api/queries";

/**
 * D-36: permanent deletion, with deactivation offered first. Accounts that
 * recorded assessments or plan decisions can only be deactivated (NFR-4).
 */
export function DeleteUserDialog({
  account,
  onClose,
  onToggleActive,
}: {
  account: AppUser;
  onClose: () => void;
  /** Deactivates an active account, or reactivates an inactive one. */
  onToggleActive: () => void;
}) {
  const check = useDeletionCheck(account.userId);
  const remove = useDeleteUser();
  const active = account.accountStatus === "active";

  function confirmDelete() {
    remove.mutate(account.userId, {
      onSuccess: () => {
        toast.success(`Account ${account.loginIdentifier} was deleted permanently.`);
        onClose();
      },
      onError: notifyError,
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="size-5 text-destructive" />
            Delete {account.loginIdentifier}?
          </DialogTitle>
          <DialogDescription>Deleting cannot be undone. In most cases deactivating is the better choice.</DialogDescription>
        </DialogHeader>

        {/* Recommendation first */}
        {active ? (
          <div className="space-y-2 rounded-lg border border-info/30 bg-info-soft p-3 text-sm">
            <p className="font-semibold text-info">Recommended: deactivate instead</p>
            <p className="text-muted-foreground">
              A deactivated account can't sign in, is hidden from the list, and can be reactivated later. Its history
              stays intact.
            </p>
            <Button size="sm" variant="outline" onClick={onToggleActive}>
              <PowerOff />
              Deactivate {account.loginIdentifier}
            </Button>
          </div>
        ) : (
          <div className="space-y-2 rounded-lg border border-info/30 bg-info-soft p-3 text-sm">
            <p className="font-semibold text-info">This account is deactivated</p>
            <p className="text-muted-foreground">
              It already can't sign in. If the person needs access again, reactivate it instead of creating a new account.
            </p>
            <Button size="sm" variant="outline" onClick={onToggleActive}>
              <Power />
              Reactivate {account.loginIdentifier}
            </Button>
          </div>
        )}

        {check.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : check.isError ? (
          <p className="text-sm text-destructive">{check.error.message}</p>
        ) : check.data.canDelete ? (
          <div className="space-y-3 rounded-lg border border-destructive/30 p-3 text-sm">
            <p className="font-semibold text-destructive">Delete permanently</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>The account and its sign-in are removed for good.</li>
              {check.data.linkedEmployee ? (
                <li>
                  The employee record <span className="font-medium text-foreground">{check.data.linkedEmployee.name}</span>{" "}
                  stays, without an account.
                </li>
              ) : (
                <li>No employee record is linked.</li>
              )}
              <li>This account has no recorded assessments or plan decisions.</li>
            </ul>
          </div>
        ) : (
          <div className="flex gap-3 rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
            <p>
              This account can't be deleted: it recorded{" "}
              <span className="font-semibold">{check.data.assessments} assessment(s)</span> and{" "}
              <span className="font-semibold">{check.data.decisions} plan decision(s)</span>. Deleting it would remove who
              did that work from the history, so it can only be deactivated.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {check.data?.canDelete && (
            <Button variant="destructive" disabled={remove.isPending} onClick={confirmDelete}>
              {remove.isPending ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
              Delete permanently
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
