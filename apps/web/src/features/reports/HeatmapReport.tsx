import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HeatmapLegend, SkillHeatmap, type HeatmapMode } from "@/components/competency/SkillHeatmap";
import { PermissionRequiredCard } from "@/components/EngineNotes";
import { useCompetencies, useEmployees, useProcesses } from "@/api/queries";

/** FR-41: Skill Heatmap report (read-only view of the competency matrix). */
export function HeatmapReport() {
  const employees = useEmployees();
  const processes = useProcesses();
  const competencies = useCompetencies();
  const [mode, setMode] = useState<HeatmapMode>("current");

  const activeEmployees = useMemo(
    () => (employees.data ?? []).filter((e) => e.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [employees.data],
  );
  const activeProcesses = useMemo(
    () => (processes.data ?? []).filter((p) => p.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [processes.data],
  );

  if (competencies.isError) return <PermissionRequiredCard permission="competency.view" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">Skill heatmap</CardTitle>
        <CardDescription>Employee × process competency matrix, levels 0–4.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={mode} onValueChange={(v) => setMode(v as HeatmapMode)}>
            <TabsList>
              <TabsTrigger value="current">Current level</TabsTrigger>
              <TabsTrigger value="target">Target level</TabsTrigger>
              <TabsTrigger value="gap">Skill gap</TabsTrigger>
            </TabsList>
          </Tabs>
          <HeatmapLegend mode={mode} />
        </div>
        {employees.isPending || processes.isPending || competencies.isPending ? (
          <Skeleton className="h-80 w-full" />
        ) : (
          <SkillHeatmap employees={activeEmployees} processes={activeProcesses} competencies={competencies.data ?? []} mode={mode} />
        )}
      </CardContent>
    </Card>
  );
}
