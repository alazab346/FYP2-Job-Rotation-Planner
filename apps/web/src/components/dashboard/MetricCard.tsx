import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { AnimatedValue } from "@/components/motion/Motion";

const tones = {
  info: "bg-info-soft text-info",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
} as const;

export function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  tone: keyof typeof tones;
}) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <span className={cn("mb-3 grid size-10 place-items-center rounded-lg", tones[tone])}>
          <Icon className="size-5" />
        </span>
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className="font-heading text-3xl font-extrabold">
          <AnimatedValue text={value} />
        </p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}
