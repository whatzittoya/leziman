"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { signIn } from "@/lib/actions/users";
import { BRANDING } from "@/config/branding";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await signIn({ username, password });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      login(res.user);
      router.push(res.role === "admin" ? "/admin" : "/lke");
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
            {BRANDING.appName.charAt(0)}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Sign in to {BRANDING.appName}</h1>
            <p className="mt-1 text-sm text-muted">{BRANDING.tagline}</p>
          </div>
        </div>
        <form
          className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-sm"
          onSubmit={handleSubmit}
        >
          {error && (
            <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <label htmlFor="username" className="block text-sm font-medium text-foreground">
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="block h-11 w-full rounded-lg border border-input bg-white px-3 text-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-foreground">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="block h-11 w-full rounded-lg border border-input bg-white px-3 text-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15"
              required
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary font-semibold text-primary-foreground transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign in
          </button>
          <p className="text-center text-xs text-muted">Accounts are created by an administrator.</p>
        </form>
      </div>
    </div>
  );
}
