import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { SortState } from "./sorting";

/** A table header cell that sorts its column when clicked. */
export function SortableHead<K extends string>({
  column,
  sort,
  onSort,
  className,
  align = "left",
  children,
}: {
  column: K;
  sort: SortState<K> | null;
  onSort: (column: K) => void;
  className?: string;
  align?: "left" | "center";
  children: ReactNode;
}) {
  const active = sort?.key === column;
  const Icon = !active ? ChevronsUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead
      className={cn(align === "center" && "text-center", className)}
      aria-sort={!active ? "none" : sort.direction === "asc" ? "ascending" : "descending"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium whitespace-nowrap",
          "hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          active ? "text-foreground" : "text-foreground/90",
        )}
        title={!active ? "Sort ascending" : sort.direction === "asc" ? "Sort descending" : "Clear sorting"}
      >
        {children}
        <Icon className={cn("size-3.5 shrink-0", active ? "text-accent-foreground" : "text-muted-foreground/60")} />
      </button>
    </TableHead>
  );
}
