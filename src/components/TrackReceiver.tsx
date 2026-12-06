"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { receive, useTrack, type Saved } from "@/lib/track";
import type { Scrobble } from "@/lib/scrobble";

type FromExtension = { source: "kinoko-ext"; type: "scrobbles"; items: Scrobble[]; version?: string };

/**
 * Receives finished episodes from the Kinoko browser extension (it runs on this page) and saves them.
 * Shows a short notice for each one saved.
 */
export function TrackReceiver() {
  const [toast, setToast] = useState<{ text: string; href?: string } | null>(null);

  useEffect(() => {
    const busy = new Set<string>();
    let chain = Promise.resolve();
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== location.origin) return;
      const d = e.data as FromExtension;
      if (d?.source !== "kinoko-ext" || d.type !== "scrobbles" || !Array.isArray(d.items)) return;
      useTrack.setState({ extension: { version: String(d.version ?? "?"), seenAt: new Date().toISOString() } });
      const items = d.items.filter((x) => x && typeof x.id === "string" && !busy.has(x.id));
      if (!items.length) return;
      items.forEach((x) => busy.add(x.id));
      chain = chain.then(async () => {
        const done: string[] = [];
        let shown: Saved | null = null, parked = 0;
        for (const item of items) {
          try {
            const saved = await receive(item);
            if (saved) shown = saved; else parked++;
            done.push(item.id);
          } catch {
            // Catalogue unreachable: leave it with the extension and try again next time.
            busy.delete(item.id);
          }
        }
        if (done.length) window.postMessage({ source: "kinoko-app", type: "ack", ids: done }, location.origin);
        const inbox = useTrack.getState().inbox.length;
        if (shown) setToast({ text: `Saved ${shown.title}${shown.label !== "Watched" ? ` · ${shown.label}` : ""}`, href: `/tracked` });
        else if (parked && inbox) setToast({ text: `${inbox} watched ${inbox > 1 ? "titles need" : "title needs"} a match`, href: "/tracked" });
      });
    };
    window.addEventListener("message", onMessage);
    const hello = () => window.postMessage({ source: "kinoko-app", type: "hello" }, location.origin);
    // Wait for saved data to load before accepting anything, so nothing is written over it.
    let unsub = () => {};
    if (useStore.persist.hasHydrated()) hello(); else unsub = useStore.persist.onFinishHydration(hello);
    return () => { window.removeEventListener("message", onMessage); unsub(); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  return (
    <div role="status" className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-line bg-raised px-4 py-3 text-[15px] shadow-2xl">
      <span className="h-2 w-2 shrink-0 rounded-full bg-good" />
      {toast.href ? <Link href={toast.href} className="hover:text-accent">{toast.text}</Link> : <span>{toast.text}</span>}
      <button onClick={() => setToast(null)} aria-label="Dismiss" className="ml-1 text-muted hover:text-ink">✕</button>
    </div>
  );
}
