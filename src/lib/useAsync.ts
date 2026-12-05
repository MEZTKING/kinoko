"use client";
import { useCallback, useEffect, useState } from "react";

/** Run an async loader on mount and whenever deps change. Ignores results from stale runs. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [n, setN] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    run().then(
      (data) => live && setState({ data, error: null, loading: false }),
      (e) => live && setState({ data: null, error: e instanceof Error ? e.message : "Something went wrong", loading: false }),
    );
    return () => { live = false; };
  }, [run, n]);
  return { ...state, reload: () => setN((x) => x + 1), setData: (d: T) => setState((s) => ({ ...s, data: d })) };
}
