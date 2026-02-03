/**
 * Demo mode: when NEXT_PUBLIC_DEMO_MODE=true, file/folder IDs and view links
 * are hidden; clicking file/folder links redirects to /demo instead.
 * Set NEXT_PUBLIC_DEMO_MODE=true in .env.local, then restart dev server (NEXT_PUBLIC_ vars are inlined at build).
 */
export const isDemoMode = (): boolean =>
  String(process.env.NEXT_PUBLIC_DEMO_MODE ?? "").trim().toLowerCase() === "true";

export const DEMO_FILE_PAGE = "/demo";
