"use client";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/store";
import { dismiss, epText, resolve, searchCatalogue, undo, useTrack, type Pending } from "@/lib/track";
import type { MediaCard } from "@/lib/types";
import { Poster } from "./Poster";
import { IconExternal, IconSearch, IconX } from "./icons";

const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

export function TrackedView() {
  const hydrated = useHydrated();
  const { inbox, recent, extension } = useTrack();
  if (!hydrated) return <div className="mx-auto max-w-[1000px] px-4 py-8 sm:px-6"><div className="skeleton h-64 rounded-xl" /></div>;

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-8 sm:px-6">
      <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">Tracked</h1>
      <p className="mt-3 max-w-[62ch] text-muted">
        Episodes and films you finish in your browser, on any streaming site, saved to your diary with their season and episode.
      </p>

      <Extension seen={extension} />

      {inbox.length > 0 && (
        <section className="mt-10" aria-labelledby="inbox-h">
          <h2 id="inbox-h" className="font-display text-[22px] font-bold">Needs a match <span className="text-muted">· {inbox.length}</span></h2>
          <ul className="mt-3 space-y-3">{inbox.map((p) => <PendingItem key={p.item.id} p={p} />)}</ul>
        </section>
      )}

      <section className="mt-10" aria-labelledby="recent-h">
        <h2 id="recent-h" className="font-display text-[22px] font-bold">Recently saved</h2>
        {recent.length === 0 ? (
          <p className="mt-3 text-muted">Nothing yet. Play an episode to the end with the extension on and it shows up here.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {recent.map((r) => (
              <li key={r.item.id + r.at} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/title/${r.key.replace(":", "/")}`} className="font-medium hover:text-accent">{r.title}</Link>
                  <p className="text-[14px] text-muted">{r.label} · {r.item.site} · {when(r.item.watchedAt)}</p>
                </div>
                <button onClick={() => void undo(r, true)} className="text-[14px] text-muted hover:text-ink">Wrong show?</button>
                <button onClick={() => void undo(r)} className="text-[14px] text-muted hover:text-ink">Undo</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Extension({ seen }: { seen: { version: string; seenAt: string } | null }) {
  if (seen) {
    return (
      <p className="mt-6 inline-flex items-center gap-2 rounded-lg border border-good/40 bg-good/10 px-3.5 py-2 text-[15px]">
        <span className="h-2 w-2 rounded-full bg-good" /> Browser extension connected (version {seen.version})
      </p>
    );
  }
  return (
    <section className="mt-6 rounded-xl border border-line bg-surface p-5" aria-labelledby="ext-h">
      <h2 id="ext-h" className="font-display text-[19px] font-bold">Install the Kinoko tracker</h2>
      <p className="mt-1 text-[15px] text-muted">Works in Chrome, Edge, Brave, Opera and Firefox, on Netflix, Prime Video, Disney+, Max, Hulu, Crunchyroll, YouTube, Plex and most other sites.</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px]">
        <li>Firefox: install the signed <code className="rounded bg-raised px-1.5">.xpi</code> from addons.mozilla.org (or, to try it, open <code className="rounded bg-raised px-1.5">about:debugging#/runtime/this-firefox</code> and load <code className="rounded bg-raised px-1.5">kinoko-extension-firefox.zip</code> as a temporary add-on).</li>
        <li>Chrome, Edge or Brave: unzip <code className="rounded bg-raised px-1.5">kinoko-extension-chrome.zip</code>, open <code className="rounded bg-raised px-1.5">chrome://extensions</code>, turn on Developer mode and click <b>Load unpacked</b>.</li>
        <li>If Kinoko isn&apos;t at <code className="rounded bg-raised px-1.5">localhost:3000</code>, put its address in the extension&apos;s popup.</li>
        <li>Reload this page. This box turns green when it&apos;s connected.</li>
      </ol>
    </section>
  );
}

function PendingItem({ p }: { p: Pending }) {
  const [q, setQ] = useState(p.item.title);
  const [cands, setCands] = useState<MediaCard[]>(p.candidates);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [season, setSeason] = useState(p.item.season ? String(p.item.season) : "");
  const [episode, setEpisode] = useState(p.item.episode != null && p.reason !== "Which episode?" ? String(p.item.episode) : "");
  const askEp = p.reason === "Which episode?";
  const it = p.item;
  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true); setErr(null);
    try { setCands(await searchCatalogue(q.trim())); } catch (x) { setErr(x instanceof Error ? x.message : "Search failed"); }
    setBusy(false);
  };
  const pick = async (m: MediaCard) => {
    setBusy(true); setErr(null);
    const n = (v: string) => (/^\d+$/.test(v) ? Number(v) : undefined);
    if (askEp && !n(episode)) { setErr("Type the episode number first."); return; }
    try { await resolve({ ...it, season: n(season), episode: n(episode) }, m); } catch (x) { setErr(x instanceof Error ? x.message : "Couldn't save"); setBusy(false); }
  };
  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{it.title || "Unknown title"}{it.episode != null && <span className="text-muted"> · {epText(it.season, it.episode)}</span>}</p>
          <p className="text-[14px] text-muted">
            {p.reason} · <a href={it.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink">{it.site} <IconExternal size={13} /></a> · {when(it.watchedAt)}
          </p>
        </div>
        <button onClick={() => dismiss(it.id)} aria-label={`Don't save ${it.title || "this"}`} className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink"><IconX size={18} /></button>
      </div>
<div className="mt-3 flex flex-wrap gap-2">
        <form onSubmit={find} className="flex min-w-[220px] flex-1 gap-2" role="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search for the right title"
            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent" />
          <button className="flex h-10 items-center gap-1.5 rounded-lg bg-raised px-3 text-[15px] hover:bg-line" disabled={busy}><IconSearch size={16} /> Search</button>
        </form>
        <input value={season} onChange={(e) => setSeason(e.target.value)} inputMode="numeric" placeholder="Season" aria-label="Season"
          className="h-10 w-[84px] rounded-lg border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent" />
        <input value={episode} onChange={(e) => setEpisode(e.target.value)} inputMode="numeric" placeholder="Episode" aria-label="Episode" autoFocus={askEp}
          className={`h-10 w-[92px] rounded-lg border bg-bg px-3 text-[15px] outline-none focus:border-accent ${askEp && !episode ? "border-accent" : "border-line"}`} />
      </div>
      {cands.length > 0 && <p className="mt-3 text-[14px] text-muted">{askEp ? "Type the episode, then pick the show:" : "Pick the right one:"}</p>}
      {err && <p className="mt-2 text-[14px] text-bad">{err}</p>}
      {cands.length > 0 && (
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
          {cands.map((m) => (
            <button key={m.kind + m.id} disabled={busy} onClick={() => void pick(m)} className="group text-left disabled:opacity-60" title={`Save as ${m.title}`}>
              <Poster src={m.poster} title={m.title} kind={m.kind} className="transition group-hover:ring-2 group-hover:ring-accent" />
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-tight">{m.title}</p>
              <p className="text-[12px] text-faint">{m.kind === "anime" ? m.format ?? "Anime" : m.kind === "tv" ? "Series" : "Film"}{m.year ? ` · ${m.year}` : ""}</p>
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
