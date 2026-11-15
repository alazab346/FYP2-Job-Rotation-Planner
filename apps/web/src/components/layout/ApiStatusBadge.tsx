import { useApiHealth } from "@/api/queries";
import { cn } from "@/lib/utils";

export function ApiStatusBadge() {
  const { isSuccess, isPending } = useApiHealth();
  const label = isPending ? "Checking API…" : isSuccess ? "API connected" : "API offline";

  return (
    <span
      className={cn(
        "hidden items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold sm:inline-flex",
        isPending && "bg-muted text-muted-foreground",
        isSuccess && "bg-success-soft text-success",
        !isPending && !isSuccess && "bg-warning-soft text-warning",
      )}
      role="status"
    >
      <span className={cn("size-2 rounded-full", isSuccess ? "bg-success" : isPending ? "bg-muted-foreground" : "bg-warning")} />
      {label}
    </span>
  );
}
