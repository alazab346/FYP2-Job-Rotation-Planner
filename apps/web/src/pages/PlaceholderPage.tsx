import { Construction } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/PageHeader";
import type { AppPage } from "@/app/routes-config";

/** Shown for modules that are planned but not built yet. */
export function PlaceholderPage({ page }: { page: AppPage }) {
  return (
    <>
      <PageHeader kicker={page.roles.join(" · ").toUpperCase()} title={page.title} description={page.description} />
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
          <div className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground">
            <Construction className="size-6" />
          </div>
          <p className="font-heading text-lg font-bold">Coming in a later step</p>
          <p className="max-w-md text-sm text-muted-foreground">
            This module is planned but not implemented yet. It will cover the following FYP1 requirements:
          </p>
          {page.requirements.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {page.requirements.map((id) => (
                <Badge key={id} variant="secondary">
                  {id}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
