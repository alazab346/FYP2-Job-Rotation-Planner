import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { usePlanningSettings } from "@/api/queries";
import { demonstrationNotice } from "@/lib/demonstration";
import { realTodayIso } from "@/lib/period";

/**
 * Waits for the planning settings so every page starts with the server's business date (normal or demonstration),
 * and shows the demonstration notice. If the settings cannot be loaded the app continues with the browser's date.
 */
export function BusinessDateGate({ children }: { children: ReactNode }) {
  const settings = usePlanningSettings();
  if (settings.isPending)
    return (
      <div className="grid min-h-[40svh] place-items-center text-muted-foreground" role="status">
        <LoaderCircle className="size-6 animate-spin" aria-label="Loading settings" />
      </div>
    );
  const notice = demonstrationNotice(settings.data, realTodayIso());
  return (
    <>
      {notice && (
        <p role="status" className="mb-6 rounded-lg border border-l-4 border-l-warning bg-card px-4 py-2.5 text-sm print:hidden">
          <span className="font-semibold">Demonstration mode. </span>
          <span className="text-muted-foreground">{notice}</span>
        </p>
      )}
      {children}
    </>
  );
}
