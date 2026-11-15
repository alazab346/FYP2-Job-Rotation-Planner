import { useSearchParams } from "react-router";
import { ShieldAlert, Target } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { BackupRiskTab } from "./BackupRiskTab";
import { TrainingGapsTab } from "./TrainingGapsTab";

const tabs = [
  { value: "risk", label: "Process backup risk", icon: ShieldAlert },
  { value: "gaps", label: "Individual training gaps", icon: Target },
] as const;
type Tab = (typeof tabs)[number]["value"];

/** FR-23 to FR-25, FR-42, FR-43: skill gaps per employee and qualified-operator coverage per process. */
export function GapsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = tabs.some((t) => t.value === requested) ? (requested as Tab) : "risk";

  return (
    <>
      <PageHeader
        kicker="SUPERVISOR · GAP & COVERAGE ANALYSIS"
        title="Gaps & backup risk"
        description="Calculated from the current competency matrix every time; nothing here is stored, so it updates as soon as an assessment, target or availability changes."
      />
      <SyntheticDataNotice />
      <Tabs value={tab} onValueChange={(value) => setParams({ tab: value }, { replace: true })}>
        <TabsList className="mb-4 h-auto flex-wrap">
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="gap-2">
              <t.icon />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="risk">
          <BackupRiskTab />
        </TabsContent>
        <TabsContent value="gaps">
          <TrainingGapsTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
