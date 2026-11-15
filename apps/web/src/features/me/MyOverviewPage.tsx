import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { LevelChip } from "@/components/competency/LevelChip";
import { useMyActions, useMyAssessments, useMyCompetencies, usePlanningSettings } from "@/api/queries";
import { useAuth } from "@/auth/auth-context";
import { gapCellClass, skillGap } from "@/lib/competency";
import { employeeCode } from "@/lib/format";
import { formatPeriod } from "@/lib/period";
import { actionText, executionMeta } from "./meta";
import { NotLinked, Pill, Stat } from "./shared";
import { Reveal } from "@/components/motion/Motion";

/** FR-12, FR-17: the employee's own overview. */
export function MyOverviewPage() {
  const { user } = useAuth();
  const employeeId = user?.employeeId ?? null;
  const competencies = useMyCompetencies(employeeId);
  const actions = useMyActions(employeeId);
  const assessments = useMyAssessments(employeeId);
  const settings = usePlanningSettings();
  if (employeeId === null) return <NotLinked />;

  const rows = competencies.data ?? [];
  const threshold = settings.data?.qualifiedBackupLevel ?? 3;
  const open = rows.filter((c) => skillGap(c.currentLevel, c.targetLevel) > 0);
  const totalGap = open.reduce((s, c) => s + skillGap(c.currentLevel, c.targetLevel), 0);
  const qualifiedIn = rows.filter((c) => c.currentLevel >= threshold).length;
  const active = (actions.data ?? []).filter((a) => a.executionStatus !== "completed" && a.executionStatus !== "not_completed");
  const recent = [...(assessments.data ?? [])].reverse().slice(0, 4);
  const firstName = user?.displayName.split(" ")[0] ?? "";

  return (
    <>
      <PageHeader
        kicker={`SELF-SERVICE · ${employeeCode(employeeId)}`}
        title={`Hello, ${firstName}`}
        description="Your competency levels, development needs and the actions your supervisor has approved for you."
      />
      <SyntheticDataNotice />

      <Reveal as="section" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Processes at target" value={competencies.isPending ? "…" : `${rows.length - open.length} of ${rows.length}`} tone={open.length ? undefined : "success"} />
        <Stat label="Levels still to develop" value={competencies.isPending ? "…" : totalGap} note={`${open.length} process${open.length === 1 ? "" : "es"} below target`} />
        <Stat label={`Qualified backup (level ${threshold}+)`} value={competencies.isPending ? "…" : qualifiedIn} note="Processes you can cover independently" tone="success" />
        <Stat label="Current development actions" value={actions.isPending ? "…" : active.length} tone={active.length ? "info" : undefined} />
      </Reveal>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-bold">My development needs</CardTitle>
            <CardDescription>Processes where your target is above your current level.</CardDescription>
            <CardAction>
              <Button asChild variant="outline" size="sm">
                <Link to="/me/competencies">
                  All competencies <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2">
            {competencies.isPending ? (
              <Skeleton className="h-32 w-full" />
            ) : open.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">You are at target in every process.</p>
            ) : (
              open
                .sort((a, b) => skillGap(b.currentLevel, b.targetLevel) - skillGap(a.currentLevel, a.targetLevel))
                .map((c) => {
                  const gap = skillGap(c.currentLevel, c.targetLevel);
                  return (
                    <div key={c.competencyId} className="flex items-center gap-3 rounded-lg border px-3 py-2">
                      <span className="flex-1 font-medium">{c.processName}</span>
                      <LevelChip level={c.currentLevel} />
                      <ArrowRight className="size-3.5 text-muted-foreground" />
                      <LevelChip level={c.targetLevel} />
                      <Pill className={gapCellClass(gap)}>+{gap}</Pill>
                    </div>
                  );
                })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-bold">My development actions</CardTitle>
            <CardDescription>Approved by your supervisor.</CardDescription>
            <CardAction>
              <Button asChild variant="outline" size="sm">
                <Link to="/me/actions">
                  All actions <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2">
            {actions.isPending ? (
              <Skeleton className="h-32 w-full" />
            ) : active.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No development actions assigned right now.</p>
            ) : (
              active.map((a) => {
                const meta = executionMeta[a.executionStatus ?? "scheduled"];
                return (
                  <div key={a.planItemId} className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {actionText[a.actionType]} · {a.processName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatPeriod(a.period)}
                        {a.trainerName && ` · with ${a.trainerName}`}
                      </p>
                    </div>
                    <Pill className={meta.className}>{meta.label}</Pill>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg font-bold">Recent assessments</CardTitle>
            <CardAction>
              <Button asChild variant="outline" size="sm">
                <Link to="/me/progress">
                  My progress <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {assessments.isPending ? (
              <Skeleton className="h-20 w-full" />
            ) : recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">No assessments yet.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {recent.map((a) => (
                  <li key={a.assessmentId} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
                    <span className="w-24 text-muted-foreground tabular-nums">{a.assessedDate}</span>
                    <span className="flex-1 font-medium">{a.processName}</span>
                    {a.previousLevel !== null && (
                      <>
                        <LevelChip level={a.previousLevel} />
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                      </>
                    )}
                    <LevelChip level={a.assessedLevel} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
