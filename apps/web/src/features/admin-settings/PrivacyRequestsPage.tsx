import { useState } from "react";
import { toast } from "sonner";
import { Check, LoaderCircle, X } from "lucide-react";
import type { PrivacyRequestAdminView, PrivacyRequestStatus } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/PageHeader";
import { notifyError } from "@/components/crud/hooks";
import { useAdminPrivacyRequests, useReviewPrivacyRequest } from "@/api/queries";
import { useCan } from "@/auth/auth-context";
import { PermissionRequiredCard } from "@/components/EngineNotes";

const STATUS_STYLES: Record<PrivacyRequestStatus, string> = {
  pending: "bg-warning-soft text-warning",
  approved: "bg-info-soft text-info",
  completed: "bg-success-soft text-success",
  rejected: "bg-danger-soft text-danger",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLES[status as PrivacyRequestStatus] ?? "bg-muted text-muted-foreground"}`}>
      {status}
    </span>
  );
}

export function PrivacyRequestsPage() {
  const canManage = useCan()("privacy.manage");
  const requests = useAdminPrivacyRequests(canManage);
  const review = useReviewPrivacyRequest();
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  if (!canManage) return <PermissionRequiredCard permission="privacy.manage" />;

  function handleReview(requestId: number, status: "approved" | "rejected" | "completed") {
    review.mutate(
      { requestId, status, reviewNote: reviewNote.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`Request ${status}.`);
          setReviewingId(null);
          setReviewNote("");
        },
        onError: notifyError,
      },
    );
  }

  return (
    <>
      <PageHeader
        kicker="ADMINISTRATION"
        title="Privacy requests"
        description="Review and process data-deletion, export, and access requests from users."
      />
      <Card>
        <CardContent className="p-0">
          {requests.isPending ? (
            <div className="space-y-2 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : requests.isError ? (
            <p className="p-6 text-sm text-destructive">{requests.error.message}</p>
          ) : requests.data.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No privacy requests have been submitted.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">#</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.data.map((r: PrivacyRequestAdminView) => (
                  <TableRow key={r.requestId}>
                    <TableCell className="font-mono text-xs">{r.requestId}</TableCell>
                    <TableCell>
                      <div>
                        <p className="text-sm font-medium">{r.userName}</p>
                        <p className="text-xs text-muted-foreground">{r.userRole}{r.userEmail ? ` · ${r.userEmail}` : ""}</p>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm capitalize">{r.requestType}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-sm text-muted-foreground">{r.reason ?? "—"}</TableCell>
                    <TableCell><StatusBadge status={r.status} /></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right">
                      {(r.status === "pending" || r.status === "approved") && (
                        <div className="flex items-center justify-end gap-1">
                          {reviewingId === r.requestId ? (
                            <div className="flex flex-col items-end gap-2">
                              <div className="w-56 space-y-1.5">
                                <Label htmlFor={`note-${r.requestId}`} className="text-xs">Review note</Label>
                                <Textarea
                                  id={`note-${r.requestId}`}
                                  value={reviewNote}
                                  onChange={(e) => setReviewNote(e.target.value)}
                                  maxLength={2000}
                                  rows={2}
                                  className="text-xs"
                                />
                              </div>
                              <div className="flex gap-1">
                                {r.status === "pending" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleReview(r.requestId, "approved")}
                                      disabled={review.isPending}
                                    >
                                      {review.isPending ? <LoaderCircle className="animate-spin size-3" /> : <Check className="size-3" />}
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive"
                                      onClick={() => handleReview(r.requestId, "rejected")}
                                      disabled={review.isPending}
                                    >
                                      <X className="size-3" />
                                      Reject
                                    </Button>
                                  </>
                                )}
                                {r.status === "approved" && (
                                  <Button
                                    size="sm"
                                    onClick={() => handleReview(r.requestId, "completed")}
                                    disabled={review.isPending || !reviewNote.trim()}
                                    title={!reviewNote.trim() ? "A note describing the action taken is required" : undefined}
                                  >
                                    {review.isPending ? <LoaderCircle className="animate-spin size-3" /> : <Check className="size-3" />}
                                    Mark completed
                                  </Button>
                                )}
                                <Button size="sm" variant="ghost" onClick={() => { setReviewingId(null); setReviewNote(""); }}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => setReviewingId(r.requestId)}>
                              Review
                            </Button>
                          )}
                        </div>
                      )}
                      {r.status === "completed" && r.reviewNote && (
                        <p className="text-xs text-muted-foreground">{r.reviewNote}</p>
                      )}
                      {r.status === "rejected" && r.reviewNote && (
                        <p className="text-xs text-destructive">{r.reviewNote}</p>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
