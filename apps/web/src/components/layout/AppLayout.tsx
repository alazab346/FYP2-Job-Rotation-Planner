import { Link, Outlet, useLocation } from "react-router";
import { PageFade } from "@/components/motion/Motion";
import { SmoothScroll } from "@/components/motion/SmoothScroll";
import { AppSidebar } from "./AppSidebar";
import { BusinessDateGate } from "./BusinessDateGate";
import { Topbar } from "./Topbar";
import { authMode } from "@/api/auth";

export function AppLayout() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-svh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>
      <SmoothScroll />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[276px] select-none lg:block print:hidden">
        <AppSidebar />
      </aside>

      <div className="flex min-h-svh flex-col lg:pl-[276px] print:pl-0">
        <Topbar />
        {authMode === "mock" && (
          <div role="status" className="border-b border-warning/40 bg-warning-soft px-4 py-2 text-center text-xs font-semibold text-warning print:hidden">
            Offline demonstration (mock sign-in): synthetic data kept in this browser only. Not connected to any server.
          </div>
        )}
        <main id="main-content" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <PageFade key={pathname}>
            <BusinessDateGate>
              <Outlet />
            </BusinessDateGate>
          </PageFade>
        </main>
        <footer className="border-t px-4 py-4 text-xs text-muted-foreground sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <span>Job Rotation &amp; Multi-Skill Development Planner</span>
            <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-1">
              <Link to="/privacy" className="transition-colors hover:text-foreground">Privacy Policy</Link>
              <Link to="/terms" className="transition-colors hover:text-foreground">Terms of Service</Link>
              <Link to="/cookies" className="transition-colors hover:text-foreground">Cookie Policy</Link>
            </nav>
            <span>HICOM Engineering · Academic pilot interface</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
