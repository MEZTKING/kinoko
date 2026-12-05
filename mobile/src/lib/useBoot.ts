import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { storageReady } from "./storage";
import { getSupabase } from "./supabase";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { startSync, stopSync, nudgeSync } from "@/lib/sync";
import type { ProfileRow } from "@/lib/db";

/** Load saved data, then connect the account (if accounts are configured). Returns true when the app can render. */
export function useBoot() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cleanup = () => {};
    (async () => {
      // Saved data must be in memory before anything can write to the store.
      await storageReady();
      await useStore.persist.rehydrate();
      setReady(true);
      const sb = getSupabase();
      const set = useAuth.getState().set;
      if (!sb) { set({ ready: true }); return; }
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
      const { data: { session } } = await sb.auth.getSession();
      await handle(session?.user ?? null);
      const { data: sub } = sb.auth.onAuthStateChange((_e, sess) => { setTimeout(() => handle(sess?.user ?? null), 0); });
      const app = AppState.addEventListener("change", (st) => st === "active" && nudgeSync());
      cleanup = () => { sub.subscription.unsubscribe(); app.remove(); stopSync(); };
    })();
    return () => cleanup();
  }, []);
  return ready;
}
