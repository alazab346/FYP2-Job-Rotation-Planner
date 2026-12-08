import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { FileText, LoaderCircle, Send, ShieldCheck, Trash2 } from "lucide-react";
import type { PrivacyRequestType, PrivacyRequestView } from "@job-planner/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMyPrivacyRequests, useSubmitPrivacyRequest } from "@/api/queries";
import { notifyError } from "@/components/crud/hooks";
import { draftText, emptyDraft, withText, type ReasonDraft } from "@/lib/privacy-draft";

const REQUEST_LABELS: Record<PrivacyRequestType, { label: string; icon: typeof Trash2; description: string }> = {
  deletion: { label: "Data deletion", icon: Trash2, description: "Request removal of your personal data." },
  export: { label: "Data export", icon: FileText, description: "Request a copy of your data." },
  access: { label: "Data access", icon: ShieldCheck, description: "Request a summary of data held about you." },
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-warning-soft text-warning",
  approved: "bg-info-soft text-info",
  completed: "bg-success-soft text-success",
  rejected: "bg-danger-soft text-danger",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLES[status] ?? "bg-muted text-muted-foreground"}`}>
      {status}
    </span>
  );
}

export function PrivacyDataSection() {
  const requests = useMyPrivacyRequests();
  const submit = useSubmitPrivacyRequest();
  const [selected, setSelected] = useState<PrivacyRequestType | null>(null);
  const [draft, setDraft] = useState<ReasonDraft>(emptyDraft);
  const reason = draftText(draft, selected);

  function handleSubmit() {
    if (!selected) return;
    submit.mutate(
      { requestType: selected, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success("Privacy request submitted. An administrator will review it.");
          setSelected(null);
          setDraft(emptyDraft);
        },
        onError: notifyError,
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacy &amp; data</CardTitle>
        <CardDescription>
          Submit requests about your personal data. All requests are reviewed by an Administrator. See our{" "}
          <Link to="/privacy" className="text-primary underline">Privacy Policy</Link> for details.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <p className="mb-3 text-sm font-semibold">Submit a new request</p>
          <div className="flex flex-wrap gap-2">
            {(Object.entries(REQUEST_LABELS) as [PrivacyRequestType, typeof REQUEST_LABELS.deletion][]).map(
              ([type, { label, icon: Icon }]) => (
                <Button
                  key={type}
                  variant={selected === type ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelected(selected === type ? null : type)}
                >
                  <Icon className="size-4" />
                  {label}
                </Button>
              ),
            )}
          </div>
          {selected && (
            <div className="mt-4 space-y-3 rounded-lg border bg-muted/30 p-4">
              <p className="text-sm">{REQUEST_LABELS[selected].description}</p>
              <div className="space-y-1.5">
                <Label htmlFor="privacy-reason">Reason (optional)</Label>
                <Textarea
                  id="privacy-reason"
                  value={reason}
                  onChange={(e) => setDraft(withText(selected, e.target.value))}
                  maxLength={2000}
                  rows={3}
                  placeholder="Describe your request..."
                />
              </div>
              <Button size="sm" onClick={handleSubmit} disabled={submit.isPending}>
                {submit.isPending ? <LoaderCircle className="animate-spin" /> : <Send className="size-4" />}
                Submit request
              </Button>
            </div>
          )}
        </div>

        <div>
          <p className="mb-3 text-sm font-semibold">Your requests</p>
          {requests.isPending ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : requests.isError ? (
            <p className="text-sm text-destructive">{requests.error.message}</p>
          ) : requests.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No privacy requests submitted.</p>
          ) : (
            <div className="space-y-2">
              {requests.data.map((r: PrivacyRequestView) => (
                <div key={r.requestId} className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium capitalize">{r.requestType} request</p>
                    <p className="text-xs text-muted-foreground">
                      Submitted {new Date(r.createdAt).toLocaleDateString()}
                      {r.reason && <> — {r.reason}</>}
                    </p>
                    {r.reviewNote && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Review note: {r.reviewNote}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={r.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
