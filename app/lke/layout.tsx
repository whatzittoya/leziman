"use client";

import { useEffect, useState } from "react";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../contexts/AuthContext";
import Link from "next/link";
import { Search } from "lucide-react";
import { SearchDialog } from "./components/searchable";
import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import { SearchResult } from "./components/searchable";
import { BRANDING } from "@/config/branding";

export default function LKELayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // No formId at the layout level; show search against the newest year across all forms.
  const allYears = useQuery(api.lke.getAllYears, {});
  const latestYear = allYears && allYears.length > 0 ? allYears[0] : null;

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  // Reset search query when dialog closes
  const prevSearchOpen = React.useRef(searchOpen);
  React.useEffect(() => {
    if (prevSearchOpen.current && !searchOpen) {
      setSearchQuery("");
    }
    prevSearchOpen.current = searchOpen;
  }, [searchOpen]);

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
    <div className="min-h-screen bg-zinc-50">
      <nav className="bg-white border-b border-zinc-200">
        <div className="w-full px-4">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-black">{BRANDING.appName}</h1>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSearchOpen(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium text-zinc-700 hover:text-black hover:bg-zinc-100 border border-zinc-300 bg-white"
              >
                <Search className="h-4 w-4" />
                Search
                <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border border-zinc-300 bg-zinc-100 px-1.5 font-mono text-[10px] font-medium text-zinc-600">
                  <span>⌘</span>K
                </kbd>
              </button>
              <Link
                href="/library"
                className="px-3 py-2 rounded-md text-sm font-medium text-zinc-700 hover:text-black hover:bg-zinc-100"
              >
                Library
              </Link>
              <Link
                href="/telegram"
                className="px-3 py-2 rounded-md text-sm font-medium text-zinc-700 hover:text-black hover:bg-zinc-100"
              >
                Telegram
              </Link>
              <span className="text-sm text-zinc-700">
                {user.username} ({user.role})
              </span>
              {user.role === "admin" && (
                <Link
                  href="/admin"
                  className="px-3 py-2 rounded-md text-sm font-medium text-zinc-700 hover:text-black hover:bg-zinc-100"
                >
                  Admin
                </Link>
              )}
              <button
                onClick={() => {
                  localStorage.removeItem("user");
                  router.push("/login");
                }}
                className="px-4 py-2 text-sm font-medium text-zinc-700 hover:text-black"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>
      <main>{children}</main>

      <SearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        year={latestYear?.year || null}
        onNavigate={(result: SearchResult) => {
          // Dispatch custom event for navigation
          window.dispatchEvent(
            new CustomEvent("searchNavigate", { detail: result })
          );
        }}
      />
    </div>
  );
}
