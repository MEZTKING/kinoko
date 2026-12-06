import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { storageReady } from "./storage";
import { getSupabase } from "./supabase";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { startSync, stopSync, nudgeSync, watchLocalChanges } from "@/lib/sync";
import type { ProfileRow } from "@/lib/db";
import { setupDrive, syncDrive, useDrive } from "@/lib/drive";
import { mobileTokenSource } from "./google";

type Boot = { ready: boolean; error: string | null; retry: () => void };

/** Load saved data, then connect the account (if accounts are configured). */
export function useBoot(): Boot {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setError(null); setAttempt((n) => n + 1); }, []);

  useEffect(() => {
    let cleanup = () => {};
    let cancelled = false;
    (async () => {
      // Saved data must be in memory before anything can write to the store; if it can't be read,
      // stop here rather than start empty (which would overwrite the saved copy).
      try {
        await storageReady();
        await useStore.persist.rehydrate();
        await useDrive.persist.rehydrate();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't read saved data");
        return;
      }
      if (cancelled) return;
      setReady(true);
      // Google Drive backup: sync now, after each change, and whenever the app comes back to the front.
      setupDrive(mobileTokenSource);
      const driveApp = AppState.addEventListener("change", (st) => st === "active" && void syncDrive());
      cleanup = () => driveApp.remove();
      const sb = getSupabase();
      const set = useAuth.getState().set;
      if (!sb) { set({ ready: true }); return; }
      // Edits to account data are queued from now on, even before the session is restored or while offline.
      watchLocalChanges();
      let current: string | null = null;
      const handle = async (user: { id: string; email?: string } | null) => {
        if (user?.id === current) return;
        current = user?.id ?? null;
        if (!user) { stopSync(); set({ user: null, profile: null, ready: true }); return; }
        set({ user: { id: user.id, email: user.email }, ready: true });
        const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
        set({ profile: (data as ProfileRow) ?? null });
        await startSync(sb, user.id, (data as ProfileRow) ?? null);
      };
      // Listen first so no auth event is missed while the first sync runs.
      const { data: sub } = sb.auth.onAuthStateChange((event, sess) => {
        // With no network the token refresh fails and the session reads as empty: that isn't a sign-out.
        if (!sess && event !== "SIGNED_OUT") return;
        setTimeout(() => void handle(sess?.user ?? null), 0);
      });
      const app = AppState.addEventListener("change", (st) => st === "active" && nudgeSync());
      cleanup = () => { sub.subscription.unsubscribe(); app.remove(); driveApp.remove(); stopSync(); };
      const { data: { session }, error: err } = await sb.auth.getSession();
      if (!err) void handle(session?.user ?? null);
      else set({ ready: true });
    })();
    return () => { cancelled = true; cleanup(); };
  }, [attempt]);
  return { ready, error, retry };
}
