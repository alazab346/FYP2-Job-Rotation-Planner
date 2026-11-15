import { useSearchParams } from "react-router";
import { CalendarCheck, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { AvailabilityTab } from "./AvailabilityTab";
import { ConstraintRulesTab } from "./ConstraintRulesTab";
import { EligibilityTab } from "./EligibilityTab";

const tabs = [
  { value: "rules", label: "Hard-constraint rules", icon: SlidersHorizontal },
  { value: "availability", label: "Availability", icon: CalendarCheck },
  { value: "eligibility", label: "Eligibility", icon: ShieldCheck },
] as const;
type Tab = (typeof tabs)[number]["value"];

/** FR-30: hard-constraint rules and the feasibility data needed to evaluate them. */
export function ConstraintsPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = tabs.some((t) => t.value === requested) ? (requested as Tab) : "rules";

  return (
    <>
      <PageHeader
        kicker="ADMINISTRATION · CONSTRAINT FILTERING"
        title="Constraint rules"
        description="Every candidate action is checked against the active rules; one that fails any of them is removed before selection (FR-31, FR-32). Availability and eligibility are the data those checks use."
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
        <Card>
          <CardContent>
            <TabsContent value="rules">
              <ConstraintRulesTab />
            </TabsContent>
            <TabsContent value="availability">
              <AvailabilityTab />
            </TabsContent>
            <TabsContent value="eligibility">
              <EligibilityTab />
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>
    </>
  );
}
