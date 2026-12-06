import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ChevronDown, LogOut, Menu, UserCog } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { findPage } from "@/app/routes-config";
import { useAuth } from "@/auth/auth-context";
import { initials } from "@/lib/format";
import { ApiStatusBadge } from "./ApiStatusBadge";
import { AppSidebar } from "./AppSidebar";

export function Topbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) return null;
  const page = findPage(location.pathname);

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 select-none print:hidden items-center gap-3 border-b bg-background/90 px-4 backdrop-blur sm:px-8">
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
            <Menu />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-[276px] border-none p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <AppSidebar onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        <span className="hidden text-muted-foreground sm:inline">Workspace</span>
        <span className="hidden text-muted-foreground/60 sm:inline">/</span>
        <span className="truncate font-semibold">
          {page?.title ?? (location.pathname === "/account" ? "My account" : "Page")}
        </span>
      </nav>

      <div className="ml-auto flex items-center gap-3">
        <ApiStatusBadge />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-10 gap-2.5 px-2">
              <Avatar className="size-8">
                <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                  {initials(user.displayName)}
                </AvatarFallback>
              </Avatar>
              <span className="hidden text-left leading-tight md:block">
                <span className="block text-sm font-semibold">{user.displayName}</span>
                <span className="block text-xs text-muted-foreground">{user.role}</span>
              </span>
              <ChevronDown className="hidden text-muted-foreground md:block" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <span className="block font-semibold">{user.displayName}</span>
              <span className="block text-xs font-normal text-muted-foreground">
                {user.loginIdentifier} · {user.role}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate("/account")}>
              <UserCog />
              My account
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={handleLogout}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
