"use client";
import { useEffect } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth";
import { startSync, stopSync, watchLocalChanges } from "@/lib/sync";
import type { ProfileRow } from "@/lib/db";
import { useStore } from "@/lib/store";

export function AuthProvider() {
  useEffect(() => {
    const sb = getSupabase();
    const set = useAuth.getState().set;
    if (!sb) { set({ ready: true }); return; }
    // Queue edits to account data even before (or without) a live session, e.g. offline.
    watchLocalChanges();
    let current: string | null = null;

    const handle = async (user: { id: string; email?: string } | null) => {
      if (user?.id === current) return;
      current = user?.id ?? null;
      if (!user) { stopSync(); set({ user: null, profile: null, ready: true }); return; }
      set({ user: { id: user.id, email: user.email }, ready: true });
      const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
      set({ profile: (data as ProfileRow) ?? null });
      // Wait for the persisted store before merging, so guest data isn't missed.
      if (!useStore.persist.hasHydrated()) await new Promise<void>((r) => { const u = useStore.persist.onFinishHydration(() => { u(); r(); }); });
      await startSync(sb, user.id, (data as ProfileRow) ?? null);
    };

    sb.auth.getUser().then(({ data, error }) => {
      // A network failure isn't a sign-out: keep the session onAuthStateChange restored.
      if (error && (error.status === 0 || /fetch|network/i.test(error.name + error.message))) return;
      void handle(data.user);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      // Defer: Supabase warns against awaiting other calls inside this callback.
      setTimeout(() => handle(session?.user ?? null), 0);
    });
    return () => { sub.subscription.unsubscribe(); stopSync(); };
  }, []);
  return null;
}

export function SyncBadge() {
  const { user, sync, syncError } = useAuth();
  if (!user) return null;
  const map = { off: ["bg-faint", "Not syncing"], syncing: ["bg-warn animate-pulse", "Saving to your account…"], synced: ["bg-good", "Saved to your account"], error: ["bg-bad", syncError ?? "Sync problem"], offline: ["bg-faint", "Offline. Changes will sync when you reconnect."] } as const;
  const [dot, label] = map[sync];
  return <span title={label} aria-label={label} role="status" className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-bg ${dot}`} />;
}
