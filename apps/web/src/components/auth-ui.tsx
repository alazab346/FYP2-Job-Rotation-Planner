// Small shared pieces of the sign-in and recovery pages: a real page heading and links with comfortable hit areas.
import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The page's main heading: a real <h1> (screen-reader users can jump to it and learn where they are), styled like the
 * card title it replaces.
 */
export function AuthHeading({ className, children, ...props }: ComponentProps<"h1">) {
  return (
    <h1 data-slot="card-title" className={cn("font-heading text-xl leading-snug font-bold", className)} {...props}>
      {children}
    </h1>
  );
}

// At least 24 x 24 CSS pixels, with a clear keyboard focus ring (WCAG 2.2 target size and focus visibility).
const target =
  "inline-flex min-h-6 min-w-6 items-center gap-1 rounded-sm px-1 py-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none";

/** A text link inside a form or paragraph (accent colour, underline on hover/focus). */
export function AuthLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={cn(target, "-mx-1 font-medium text-accent-foreground underline-offset-4 hover:underline focus-visible:underline", className)} {...props} />;
}

/** "← Back to sign in" style link. */
export function AuthBackLink({ to = "/login", children = "Back to sign in" }: { to?: string; children?: ReactNode }) {
  return (
    <Link to={to} className={cn(target, "-mx-1 text-sm text-muted-foreground hover:text-foreground")}>
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}
