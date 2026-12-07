"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../contexts/AuthContext";
import { Toaster } from "@/components/ui/toaster";
import { CommandPalette } from "./components/CommandPalette";

/** Auth guard + app-wide pieces (toasts, ⌘K). Each page renders its own <AppShell>. */
export default function LibraryLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return <div className="flex h-screen items-center justify-center bg-background text-sm text-subtle">Loading…</div>;
  }

  return (
    <>
      {children}
      <Toaster />
      <CommandPalette isAdmin={user.role === "admin"} />
    </>
  );
}
