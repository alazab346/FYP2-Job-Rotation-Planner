import { NavLink } from "react-router";
import { cn } from "@/lib/utils";
import { pagesForRole } from "@/app/routes-config";
import { useAuth } from "@/auth/auth-context";
import { BrandLockup } from "./BrandLockup";

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  if (!user) return null;

  const pages = pagesForRole(user.role);

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto bg-sidebar px-5 pt-7 pb-5 text-sidebar-foreground">
      <BrandLockup />

      <div className="flex items-center gap-3 rounded-lg border border-sidebar-border bg-white/5 px-3 py-2.5">
        <div className="grid size-8 place-items-center rounded-md bg-sidebar-primary/20 text-xs font-bold text-sidebar-primary">
          JP
        </div>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-white">Job Rotation Planner</p>
          <p className="text-xs text-sidebar-foreground/70">Pilot workspace</p>
        </div>
      </div>

      <nav aria-label="Main navigation" className="flex flex-col gap-1">
        <p className="mb-1 px-3 text-[11px] font-semibold tracking-[0.12em] text-sidebar-foreground/55">
          {user.role === "Employee" ? "SELF-SERVICE" : user.role.toUpperCase()}
        </p>
        {pages.map((page) => (
          <NavLink
            key={page.path}
            to={page.path}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                "hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
                isActive && "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-ring)]",
              )
            }
          >
            {({ isActive }) => (
              <>
                <page.icon className={cn("size-[18px] shrink-0", isActive && "text-sidebar-primary")} />
                <span className="truncate">{page.title}</span>
                {!page.implemented && (
                  <span className="ml-auto rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-sidebar-foreground/70">
                    SOON
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-3 border-t border-sidebar-border pt-4 text-xs text-sidebar-foreground/60">
        <p className="leading-relaxed">
          Academic pilot environment. All records shown are synthetic sample data.
        </p>
        <p className="font-semibold tracking-[0.12em]">HICOM ENGINEERING · FYP PROJECT</p>
      </div>
    </div>
  );
}
