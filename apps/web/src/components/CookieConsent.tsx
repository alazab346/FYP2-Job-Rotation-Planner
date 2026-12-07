import { useState } from "react";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getConsent, setConsent } from "@/lib/cookie-consent";

export function CookieConsent() {
  const [visible, setVisible] = useState(() => getConsent() === null);

  if (!visible) return null;

  function accept(choice: "accepted" | "essential-only") {
    setConsent(choice);
    setVisible(false);
  }

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-50 border-t bg-card p-4 shadow-lg sm:p-6 print:hidden"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Cookie className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">Cookie notice</p>
            <p className="text-muted-foreground">
              This platform uses one essential cookie for authentication and loads fonts from
              Google Fonts. No analytics or tracking cookies are used.{" "}
              <a href="/cookies" className="text-primary underline">Learn more</a>.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={() => accept("essential-only")}>
            Essential only
          </Button>
          <Button size="sm" onClick={() => accept("accepted")}>
            Accept all
          </Button>
        </div>
      </div>
    </div>
  );
}
