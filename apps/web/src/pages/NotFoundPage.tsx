import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-bold tracking-[0.14em] text-accent-foreground">404</p>
      <h1 className="text-2xl font-extrabold">Page not found</h1>
      <p className="text-muted-foreground">The page you are looking for does not exist.</p>
      <Button asChild className="mt-2">
        <Link to="/">Go to the start page</Link>
      </Button>
    </main>
  );
}
