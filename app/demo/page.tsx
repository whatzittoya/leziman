"use client";

import Link from "next/link";
import { BRANDING } from "@/config/branding";

export default function DemoPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-100 p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
        <h1 className="text-xl font-semibold text-zinc-800 mb-2">{BRANDING.appName} demo</h1>
        <p className="text-zinc-600 mb-6">
          File and folder viewing is disabled in this demo. You cannot access
          real documents here.
        </p>
        <Link
          href="/lke"
          className="inline-flex items-center justify-center rounded-lg bg-zinc-800 text-white px-4 py-2 text-sm font-medium hover:bg-zinc-700"
        >
          Back to forms
        </Link>
      </div>
    </div>
  );
}
