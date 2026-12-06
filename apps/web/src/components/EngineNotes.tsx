import { Lock, TriangleAlert } from "lucide-react";
import type { EngineWarning } from "@job-planner/planner-engine";
import { Card, CardContent } from "@/components/ui/card";

/** A calculation the API or engine refused (e.g. invalid configuration), with its safe message. */
export function EngineErrorCard({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 py-6 text-sm">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" />
        <p>
          <span className="font-semibold">Could not calculate. </span>
          <span className="text-muted-foreground">{message}</span>
        </p>
      </CardContent>
    </Card>
  );
}

/** Permission required to view data; shown instead of the content when access is denied. */
export function PermissionRequiredCard({ permission }: { permission: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 py-6 text-sm">
        <Lock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <p className="text-muted-foreground">
          This section requires the{" "}
          <span className="font-mono font-semibold text-foreground">{permission}</span> permission.
          Contact your Administrator to request access.
        </p>
      </CardContent>
    </Card>
  );
}

/** Missing-data and configuration warnings returned with an engine result. */
export function EngineWarnings({ warnings }: { warnings: EngineWarning[] }) {
  if (!warnings.length) return null;
  return (
    <div className="rounded-lg border border-l-4 border-l-warning bg-card px-4 py-3 text-sm">
      <p className="mb-1 font-semibold">Data and configuration notes</p>
      <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
        {warnings.map((w, i) => (
          <li key={`${w.code}-${i}`}>{w.message}</li>
        ))}
      </ul>
    </div>
  );
}
