"use client";

import {
  ConvexProvider as ConvexProviderBase,
  ConvexReactClient,
} from "convex/react";

const client = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

export function ConvexProvider({ children }: { children: React.ReactNode }) {
  return <ConvexProviderBase client={client}>{children}</ConvexProviderBase>;
}
