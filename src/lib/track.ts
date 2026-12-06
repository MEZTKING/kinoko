"use client";
// Turns what the browser extension reports ("Severance S2E4 on tv.apple.com") into diary entries.
// Titles are matched against the catalogue; sure matches are saved straight away and remembered,
// unsure ones wait on the Tracked page for you to pick the right show.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { isFilmLike, snap, today, useStore } from "./store";
import { normTitle, similarity, type Scrobble } from "./scrobble";
import { epKey, normaliseEpisode } from "./episodes";
import type { MediaCard, MediaDetail, MediaSnap } from "./types";
import { mediaKey } from "./types";

/** A show name from a site, linked to a catalogue entry. */
export interface Alias {
  media: MediaSnap;
  /** True when the entry is one season of the show (anime lists each season separately). */
  perSeason: boolean;
}

export interface Pending { item: Scrobble; candidates: MediaCard[]; reason: string }
export interface Saved { item: Scrobble; key: string; title: string; label: string; diaryId?: string; season?: number; episode?: number; at: string }

interface TrackState {
  aliases: Record<string, Alias>;
  inbox: Pending[];
  recent: Saved[];
  /** Version of the extension last seen on this page, and when. */
  extension: { version: string; seenAt: string } | null;
}

export const useTrack = create<TrackState>()(
  persist(() => ({ aliases: {}, inbox: [], recent: [], extension: null }) as TrackState, { name: "kinoko-track" }),
);

const aliasKeys = (title: string, season?: number) => [`${normTitle(title)}#${season ?? 1}`, `${normTitle(title)}#*`];

/** Local calendar date of a timestamp. */
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? today() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const epText = (season?: number, episode?: number) =>
  episode == null ? "" : season ? `S${season} · E${episode}` : `Episode ${episode}`;

async function search(q: string): Promise<MediaCard[]> {
  const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(r.status === 429 ? "Too many lookups. Try again in a minute." : "The catalogue didn't answer.");
  const j = (await r.json()) as { anime: MediaCard[]; other: MediaCard[] };
  return [...j.anime, ...j.other];
}

async function detail(m: MediaCard): Promise<MediaDetail> {
  const r = await fetch(`/api/media/${m.kind}/${m.id}`);
  if (!r.ok) throw new Error("The catalogue didn't answer.");
  return r.json();
}

const ROMAN: Record<string, number> = { II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 };
/** The season a catalogue title is named after ("Season 2", "2nd Season", "… II"), if any. */
export function seasonNamed(title: string): number | undefined {
  const m = /\bseason\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i.exec(title);
  if (m) return Number(m[1] ?? m[2]);
  const r = /\s(II|III|IV|V|VI|VII|VIII)$/.exec(title.trim());
  return r ? ROMAN[r[1]] : undefined;
}

/** Rank catalogue results for a report. Returns the best few, best first, with how sure we are. */
export function rank(item: Scrobble, found: MediaCard[]): { cands: MediaCard[]; sure: boolean } {
  const series = item.episode != null;
  const seen = new Set<string>();
  const scored = found
    .filter((m) => { const k = mediaKey(m); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((m) => {
      let s = similarity(item.title, m.title);
      const film = m.kind === "movie" || m.format === "MOVIE" || m.format === "Movie";
      if (series && film) s -= 0.5;
      if (!series && item.kind === "movie" && !film) s -= 0.2;
      if (item.kind === "anime" && m.kind === "anime") s += 0.05;
      if (item.kind && item.kind !== "anime" && m.kind === "anime") s -= 0.05;
      // Anime: a later season is a separate catalogue entry, named after its season.
      // Anime: each season is a separate catalogue entry, usually named after its season.
      if (m.kind === "anime") {
        const want = item.season ?? 1, named = seasonNamed(m.title) ?? 1;
        if (named !== want) s -= 0.15;
        else if (want > 1) s += 0.15;
      }
      if (item.year && m.year && Math.abs(item.year - m.year) > 1) s -= 0.3;
      return { m, s };
    })
    .sort((a, b) => b.s - a.s);
  const [a, b] = scored;
  const sure = !!a && a.s >= 0.9 && (!b || a.s - b.s >= 0.1);
  return { cands: scored.slice(0, 6).map((x) => x.m), sure };
}

/** Save a report against a catalogue entry. Returns what was saved, or null if it was already logged. */
export async function save(item: Scrobble, card: MediaCard | MediaSnap, perSeason?: boolean): Promise<Saved | null> {
  const full = "overview" in card ? (card as MediaDetail) : await detail(card);
  const media = snap(full);
  const st = useStore.getState();
  const date = dayOf(item.watchedAt);
  const key = mediaKey(media);
  const one = perSeason ?? media.kind === "anime";
  const title = media.title;
  if (isFilmLike(media) || item.episode == null) {
    if (st.diary.some((d) => d.key === key && d.date === date)) return null;
    const lib = st.library[key];
    st.log({ media, date, rating: null, liked: false, rewatch: lib?.status === "completed", review: "", spoiler: false, source: item.site });
    return { item, key, title, label: "Watched", diaryId: useStore.getState().diary[0]?.id, at: new Date().toISOString() };
  }
  const season = one ? undefined : item.season;
  if (!st.trackEpisode(media, season, item.episode, { date, source: item.site })) return null;
  const ep = normaliseEpisode(media, season, item.episode);
  return {
    item, key, title, diaryId: useStore.getState().diary[0]?.id, season: ep.season, episode: ep.episode,
    label: (media.seasons?.length ?? 0) > 1 ? epText(ep.season, ep.episode) : `Episode ${ep.episode}`, at: new Date().toISOString(),
  };
}

function remember(item: Scrobble, media: MediaSnap, perSeason: boolean) {
  const [one, all] = aliasKeys(item.title, item.season);
  useTrack.setState((s) => ({ aliases: { ...s.aliases, [perSeason ? one : all]: { media, perSeason } } }));
}

function record(saved: Saved | null) {
  if (saved) useTrack.setState((s) => ({ recent: [saved, ...s.recent].slice(0, 50) }));
}

/** Handle one report from the extension: save it, or park it in the inbox. */
export async function receive(item: Scrobble): Promise<Saved | null> {
  const t = useTrack.getState();
  if (!item.title) {
    useTrack.setState((s) => ({ inbox: [{ item, candidates: [], reason: "Couldn't tell what was playing" }, ...s.inbox] }));
    return null;
  }
  const known = aliasKeys(item.title, item.season).map((k) => t.aliases[k]).find(Boolean);
  if (known) {
    const saved = await save(item, known.media, known.perSeason);
    record(saved);
    return saved;
  }
  const queries = [item.title];
  // Anime lists each season as its own entry: look for that season by name too.
  if (item.kind === "anime" && item.season && item.season > 1) queries.unshift(`${item.title} season ${item.season}`);
  const found = (await Promise.all(queries.map(search))).flat();
  const { cands, sure } = rank(item, found);
  if (!sure) {
    useTrack.setState((s) => ({ inbox: [{ item, candidates: cands, reason: cands.length ? "Which one is it?" : "No match found" }, ...s.inbox] }));
    return null;
  }
  const full = await detail(cands[0]);
  const saved = await save(item, full);
  remember(item, snap(full), full.kind === "anime");
  record(saved);
  return saved;
}

/** You picked the right show for an inbox item. Later reports with the same name go there too. */
export async function resolve(item: Scrobble, card: MediaCard) {
  const full = await detail(card);
  const perSeason = full.kind === "anime";
  remember(item, snap(full), perSeason);
  useTrack.setState((s) => ({ inbox: s.inbox.filter((p) => p.item.id !== item.id) }));
  record(await save(item, full, perSeason));
  // Anything else waiting under the same name can go to the same place now.
  for (const p of useTrack.getState().inbox) {
    if (p.item.title && normTitle(p.item.title) === normTitle(item.title)) {
      useTrack.setState((s) => ({ inbox: s.inbox.filter((x) => x.item.id !== p.item.id) }));
      record(await save(p.item, full, perSeason));
    }
  }
}

export const dismiss = (id: string) => useTrack.setState((s) => ({ inbox: s.inbox.filter((p) => p.item.id !== id) }));

/** Take back a saved report: remove its diary entry and episode tick. With `wrong`, it goes back to the inbox. */
export async function undo(saved: Saved, wrong = false) {
  const st = useStore.getState();
  if (saved.diaryId) st.deleteLog(saved.diaryId);
  const lib = st.library[saved.key];
  if (lib && saved.episode != null && lib.watched?.[epKey(saved.season ?? 1, saved.episode)] !== undefined) {
    st.setEpisodes(lib.media, [{ season: saved.season ?? 1, episode: saved.episode }], false);
  }
  useTrack.setState((s) => {
    const aliases = { ...s.aliases };
    if (wrong) for (const k of aliasKeys(saved.item.title, saved.item.season)) delete aliases[k];
    return {
      aliases,
      recent: s.recent.filter((r) => r !== saved),
      inbox: wrong ? [{ item: saved.item, candidates: [], reason: "Pick the right one" }, ...s.inbox] : s.inbox,
    };
  });
}

export { search as searchCatalogue };
