import { useState } from "react";
import { toast } from "sonner";
import { ClipboardList, FlaskConical, LoaderCircle, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { PeriodSelect } from "@/components/PeriodSelect";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { notifyError } from "@/components/crud/hooks";
import { useGenerateDraft, useSavedPlans } from "@/api/queries";
import { useCan } from "@/auth/auth-context";
import { formatPeriod } from "@/lib/period";
import { usePeriodParam } from "@/lib/period-param";
import { PreviewPanel } from "./preview/PlanPreviewPage";
import { SavedPlanPanel } from "./saved/SavedPlanPanel";

/**
 * API mode (FR-29 to FR-38): the live engine preview, and the saved monthly plan with the Supervisor's
 * approve / modify / reject workflow. Saving a draft is an explicit step; nothing is approved automatically.
 */
export function PlanWorkflowPage() {
  const [period, setPeriod] = usePeriodParam();
  const [tab, setTab] = useState<"saved" | "preview">("saved");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const can = useCan();
  const plans = useSavedPlans(period);
  const generate = useGenerateDraft(period);
  const active = plans.data?.items.find((p) => p.status !== "superseded") ?? null;

  function save(replaceDraft: boolean) {
    generate.mutate(replaceDraft, {
      onSuccess: (plan) => {
        setConfirmReplace(false);
        setTab("saved");
        toast.success(`Draft plan for ${formatPeriod(period)} saved with ${plan.counts.total} recommended action(s). Nothing is approved yet.`);
      },
      onError: notifyError,
    });
  }

  const canGenerate = can("planning.generate");
  const saveButton =
    !active ? (
      <Button onClick={() => save(false)} disabled={!canGenerate || generate.isPending || plans.isPending} title={canGenerate ? undefined : "You don't have permission to save plans"}>
        {generate.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
        Save as draft plan
      </Button>
    ) : active.status === "draft" ? (
      <Button variant="outline" onClick={() => setConfirmReplace(true)} disabled={!canGenerate || generate.isPending}>
        <RefreshCw />
        Regenerate draft
      </Button>
    ) : null;

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · RECOMMENDATION PLANNING"
        title="Monthly planning"
        description="Ranked, constraint-checked training and job-rotation recommendations from the planning engine. Save a draft, then approve, modify or reject each action; every approval and modification is re-checked against the hard constraints."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PeriodSelect value={period} onChange={setPeriod} />
            {saveButton}
          </div>
        }
      />
      <SyntheticDataNotice />

      <Tabs value={tab} onValueChange={(v) => setTab(v as "saved" | "preview")}>
        <TabsList className="mb-4 h-auto flex-wrap">
          <TabsTrigger value="saved" className="gap-2">
            <ClipboardList />
            Saved plan
          </TabsTrigger>
          <TabsTrigger value="preview" className="gap-2">
            <FlaskConical />
            Live preview
          </TabsTrigger>
        </TabsList>
        <TabsContent value="saved">
          <SavedPlanPanel period={period} plans={plans} active={active} onSave={() => save(false)} canGenerate={canGenerate} saving={generate.isPending} />
        </TabsContent>
        <TabsContent value="preview">
          <PreviewPanel period={period} />
        </TabsContent>
      </Tabs>

      {confirmReplace && (
        <Dialog open onOpenChange={(open) => !open && setConfirmReplace(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Regenerate the {formatPeriod(period)} draft?</DialogTitle>
              <DialogDescription>
                The planning engine runs again on the current data and the new result becomes the draft. The current draft has no decisions; it is
                kept as superseded for the audit trail.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmReplace(false)}>
                Cancel
              </Button>
              <Button onClick={() => save(true)} disabled={generate.isPending}>
                {generate.isPending && <LoaderCircle className="animate-spin" />}
                Regenerate draft
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
