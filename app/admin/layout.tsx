"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "../contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Users,
  Folder,
  FileText,
  Eye,
  Calendar,
  Upload,
  LogOut,
  ClipboardList,
  ClipboardCheck,
  Settings, Library } from "lucide-react";
import { BRANDING } from "@/config/branding";

const adminNavItems = [
  { title: "Dashboard", icon: LayoutDashboard, href: "/admin" },
  { title: "Forms", icon: Settings, href: "/admin/forms" },
  { title: "Users", icon: Users, href: "/admin/users" },
  { title: "Areas", icon: Folder, href: "/admin/areas" },
  { title: "Indicators", icon: FileText, href: "/admin/indicators" },
  { title: "View Indicators", icon: Eye, href: "/admin/view-indicators" },
  { title: "Years", icon: Calendar, href: "/admin/lke-years" },
  { title: "Import Submissions", icon: ClipboardCheck, href: "/admin/import-jawaban" },
  { title: "Library", icon: Library, href: "/library" },
  { title: "User View", icon: ClipboardList, href: "/lke" },
];

interface User {
  _id: string;
  username: string;
  role: "admin" | "user";
}

function AppSidebar({ user }: { user: User | null }) {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Sidebar variant="inset" className="border-r border-zinc-200 bg-white shadow-xl">
      <SidebarHeader className="border-b border-zinc-100 px-6 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md">
            <span className="text-lg font-bold">{BRANDING.appName.charAt(0)}</span>
          </div>
          <div className="flex flex-col">
            <h1 className="text-lg font-bold text-zinc-900 tracking-tight">
              {BRANDING.appName}
            </h1>
            <p className="text-xs text-zinc-500">Admin Panel</p>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent className="px-3 py-4">
        <SidebarGroup>
          <SidebarGroupLabel className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.title}
                      className={`
                        group relative rounded-lg transition-all duration-200 ease-in-out
                        ${
                          isActive
                            ? "bg-blue-50 text-blue-700 font-semibold shadow-sm border border-blue-200"
                            : "text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900"
                        }
                      `}
                    >
                      <a
                        href={item.href}
                        className="flex items-center gap-3 px-3 py-2.5"
                      >
                        <Icon
                          className={`h-5 w-5 transition-all ${
                            isActive
                              ? "text-blue-600"
                              : "text-zinc-500 group-hover:text-zinc-700"
                          }`}
                        />
                        <span className="text-sm">{item.title}</span>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-zinc-100 px-3 py-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-3 rounded-lg bg-zinc-50 px-3 py-2.5 border border-zinc-100">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-sm font-semibold shadow-sm">
                {user?.username?.charAt(0).toUpperCase() || "U"}
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-sm font-semibold text-zinc-900 truncate">
                  {user?.username}
                </span>
                <span className="text-xs text-zinc-500 capitalize">
                  {user?.role}
                </span>
              </div>
            </div>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => {
                localStorage.removeItem("userId");
                router.push("/login");
              }}
              className="mt-2 rounded-lg text-red-600 hover:bg-red-50 hover:text-red-700 border border-transparent hover:border-red-200 transition-all font-medium"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-zinc-600">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <SidebarProvider className="flex min-h-screen w-full">
      <AppSidebar user={user} />
      <SidebarInset className="flex-1 flex flex-col">
        <div className="flex h-16 items-center gap-4 border-b border-zinc-200 bg-white px-6 shadow-sm">
          <SidebarTrigger className="hover:bg-zinc-100" />
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm">
              <span className="text-sm font-bold">{BRANDING.appName.charAt(0)}</span>
            </div>
            <h1 className="text-lg font-bold text-zinc-900 tracking-tight">
              {BRANDING.appName}
            </h1>
            <span className="text-sm text-zinc-500">Admin Panel</span>
          </div>
        </div>
        <main className="flex-1 bg-zinc-50 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
