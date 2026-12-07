"use client";

/**
 * Tiny replacement for convex/react: `useQuery(action, args | "skip")` calls a
 * server action and caches the result; `useMutation(action)` calls one and then
 * refetches every mounted query, so the page reflects the change immediately.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

let version = 0;
const listeners = new Set<() => void>();

export function invalidateAll() {
  version++;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const getVersion = () => version;

const fnIds = new WeakMap<object, number>();
let nextFnId = 1;
function fnKey(fn: object) {
  let id = fnIds.get(fn);
  if (!id) {
    id = nextFnId++;
    fnIds.set(fn, id);
  }
  return id;
}

function handleError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (/Not signed in/i.test(msg) && typeof window !== "undefined") {
    localStorage.removeItem("user");
    if (!window.location.pathname.startsWith("/login")) window.location.href = "/login";
    return;
  }
  console.error(err);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAction = (...args: any[]) => Promise<any>;
type ArgsOf<F extends AnyAction> = Parameters<F>[0];
type ResultOf<F extends AnyAction> = Awaited<ReturnType<F>>;

export function useQuery<F extends AnyAction>(fn: F, args?: ArgsOf<F> | "skip"): ResultOf<F> | undefined {
  const v = useSyncExternalStore(subscribe, getVersion, getVersion);
  const skip = args === "skip";
  const key = skip ? null : `${fnKey(fn)}:${JSON.stringify(args ?? {})}`;
  const [state, setState] = useState<{ key: string; data: ResultOf<F> } | null>(null);

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    fn(args ?? {})
      .then((data) => {
        if (!cancelled) setState({ key, data });
      })
      .catch(handleError);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, v]);

  return state && state.key === key ? state.data : undefined;
}

export function useMutation<F extends AnyAction>(fn: F): (...args: Parameters<F>) => Promise<ResultOf<F>> {
  return useCallback(
    async (...args: Parameters<F>) => {
      try {
        return await fn(...args);
      } finally {
        invalidateAll();
      }
    },
    [fn],
  );
}
