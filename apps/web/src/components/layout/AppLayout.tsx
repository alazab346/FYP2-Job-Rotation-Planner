import { Outlet, useLocation } from "react-router";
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
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <PageFade key={pathname}>
            <BusinessDateGate>
              <Outlet />
            </BusinessDateGate>
          </PageFade>
        </main>
        <footer className="flex flex-wrap justify-between gap-2 border-t px-4 py-4 text-xs text-muted-foreground sm:px-8">
          <span>Job Rotation &amp; Multi-Skill Development Planner</span>
          <span>HICOM Engineering · Academic pilot interface</span>
        </footer>
      </div>
    </div>
  );
}
