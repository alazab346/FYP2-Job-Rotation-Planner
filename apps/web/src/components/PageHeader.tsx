import type { ReactNode } from "react";

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        {kicker && <p className="mb-1 text-xs font-bold tracking-[0.14em] text-accent-foreground select-none">{kicker}</p>}
        <h1 className="text-2xl leading-tight font-bold select-none sm:text-[30px]">{title}</h1>
        {description && <p className="mt-2 font-serif text-sm leading-relaxed sm:text-[15px] text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </div>
  );
}
