import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { AnimatedValue } from "@/components/motion/Motion";

export function Pill({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold select-none whitespace-nowrap", className)}>{children}</span>;
}

export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: string; tone?: "success" | "danger" | "info" }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={cn("font-data text-2xl font-extrabold tabular-nums", tone === "success" && "text-success", tone === "danger" && "text-danger", tone === "info" && "text-info")}>
          {typeof value === "string" ? <AnimatedValue text={value} /> : typeof value === "number" ? <AnimatedValue text={String(value)} /> : value}
        </p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

/** Shown if an Employee account somehow has no linked employee record. */
export function NotLinked() {
  return (
    <Card>
      <CardContent className="py-12 text-center text-muted-foreground">
        Your account is not linked to an employee record yet. Please contact your administrator.
      </CardContent>
    </Card>
  );
}
