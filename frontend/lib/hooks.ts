"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";

type State<T> = { path: string | null; data?: T; error: ApiError | null };

/**
 * Fetch JSON from the API, optionally re-polling so group members see each other's changes.
 * Polling pauses while the tab is hidden. Call `reload()` after a change to refetch at once.
 */
export function useApi<T>(path: string | null, opts: { pollMs?: number } = {}) {
  const [state, setState] = useState<State<T>>({ path: null, error: null });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const { pollMs } = opts;

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    const run = async () => {
      try {
        const data = await api<T>(path);
        if (!cancelled) setState({ path, data, error: null });
      } catch (e) {
        if (cancelled) return;
        const error = e instanceof ApiError ? e : new ApiError(0, "Can't reach SplitPay. Check your connection.");
        // Keep showing the last good data for this path if a background poll fails.
        setState((s) => ({ path, data: s.path === path ? s.data : undefined, error }));
      }
    };
    run();
    const id = pollMs
      ? setInterval(() => {
          if (document.visibilityState === "visible") run();
        }, pollMs)
      : undefined;
    return () => {
      cancelled = true;
      if (id) clearInterval(id);
    };
  }, [path, pollMs, tick]);

  const current = state.path === path;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: path !== null && !current,
    reload,
  };
}
