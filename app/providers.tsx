"use client";

import { ConvexProvider } from "../components/ConvexProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  return <ConvexProvider>{children}</ConvexProvider>;
}
