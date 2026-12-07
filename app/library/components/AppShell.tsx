"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardList, FolderPlus, LayoutDashboard, Library, LogOut, Plus, Search, Send, Settings, Upload } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/app/contexts/AuthContext";
import { BRANDING } from "@/config/branding";
import { LIBRARY_NEW_COLLECTION_EVENT, LIBRARY_UPLOAD_EVENT, OPEN_PALETTE_EVENT } from "./CommandPalette";

/**
 * Google Drive-like shell: header (logo · pill search · account), left column
 * (+ New · navigation · page-specific extras), main content in a white rounded
 * panel and an optional details panel beside it.
 */
export function AppShell({
  search,
  sidebar,
  details,
  plain,
  children,
}: {
  search?: React.ReactNode;
  sidebar?: React.ReactNode;
  details?: React.ReactNode;
  /** Render children without the white panel (for pages made of cards). */
  plain?: boolean;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const nav = [
    { href: "/library", label: "Library", icon: Library, active: pathname === "/library" },
    { href: "/library/overview", label: "Overview", icon: LayoutDashboard, active: pathname === "/library/overview" },
    { href: "/lke", label: "Assessment", icon: ClipboardList, active: false },
    { href: "/telegram", label: "Telegram", icon: Send, active: false },
    ...(user?.role === "admin" ? [{ href: "/admin", label: "Admin", icon: Settings, active: false }] : []),
  ];

  // Upload / new collection are handled by the library page; elsewhere go there first.
  const libraryAction = (event: string) => {
    if (pathname === "/library") window.dispatchEvent(new Event(event));
    else router.push("/library");
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <header className="flex h-16 shrink-0 items-center gap-4 px-4">
        <Link href="/library" className="flex w-60 shrink-0 items-center gap-2.5 pl-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-xs font-bold text-white">
            {BRANDING.shortName}
          </span>
          <span className="text-[22px] font-normal tracking-tight text-muted">Library</span>
        </Link>
        <div className="min-w-0 max-w-3xl flex-1">
          {search ?? (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
              className="flex h-12 w-full items-center gap-3 rounded-full bg-secondary px-5 text-left text-base text-muted hover:bg-[#dde3ea]"
            >
              <Search className="h-5 w-5" aria-hidden />
              Search in library
              <kbd className="ml-auto rounded border border-input bg-surface px-1.5 font-mono text-[11px]">⌘K</kbd>
            </button>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
            className="hidden h-10 items-center gap-1 rounded-full px-3 text-sm text-muted hover:bg-hover md:flex"
            title="Quick find"
          >
            <kbd className="font-mono text-xs">⌘K</kbd>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#7b5ea7] text-sm font-medium uppercase text-white ring-offset-2 hover:ring-4 hover:ring-hover"
                aria-label={`Account: ${user?.username ?? ""}`}
              >
                {user?.username?.[0] ?? "?"}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="text-sm font-medium">{user?.username}</div>
                <div className="text-xs text-subtle">{user?.role === "admin" ? "Administrator" : "User"}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  logout();
                  router.push("/login");
                }}
              >
                <LogOut className="mr-2 h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-64 shrink-0 flex-col overflow-y-auto px-3 pb-4" aria-label="Navigation">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="mb-4 ml-1 mt-1 flex h-14 w-fit items-center gap-3 rounded-2xl bg-surface pl-4 pr-6 text-sm font-medium shadow-[0_1px_3px_rgba(0,0,0,0.3),0_4px_8px_3px_rgba(0,0,0,0.15)] hover:bg-[#edf2fa]"
              >
                <Plus className="h-6 w-6" aria-hidden /> New
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuItem onSelect={() => libraryAction(LIBRARY_UPLOAD_EVENT)}>
                <Upload className="mr-2 h-4 w-4" /> File upload
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => libraryAction(LIBRARY_NEW_COLLECTION_EVENT)}>
                <FolderPlus className="mr-2 h-4 w-4" /> New folder
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <nav className="space-y-0.5">
            {nav.map(({ href, label, icon: Icon, active }) => (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-8 items-center gap-4 rounded-full px-4 text-sm ${
                  active ? "bg-accent font-semibold text-accent-foreground" : "text-foreground hover:bg-hover"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
          {sidebar}
        </aside>

        <main className="flex min-w-0 flex-1 gap-4 pb-4 pr-4">
          {plain ? (
            <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-surface">{children}</div>
          )}
          {details}
        </main>
      </div>
    </div>
  );
}
