"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useEffect, useState } from "react";
import { mediaKey, type MediaSnap, type MediaDetail, type MediaCard } from "./types";
import { absolute, allEpisodes, epKey, normaliseEpisode, progressOf, watchedMap } from "./episodes";

export type Status = "watching" | "completed" | "planning" | "paused" | "dropped";

export const STATUS_LABEL: Record<Status, string> = {
  watching: "Watching",
  completed: "Completed",
  planning: "Watchlist",
  paused: "On hold",
  dropped: "Dropped",
};
export const STATUS_ORDER: Status[] = ["watching", "completed", "planning", "paused", "dropped"];

export interface LibraryEntry {
  key: string;
  media: MediaSnap;
  status: Status;
  progress: number;
  /** 1–10, shown as half-stars (2 = ★, 9 = ★★★★½) */
  rating: number | null;
  liked: boolean;
  favorite: boolean;
  rewatches: number;
  addedAt: string;
  updatedAt: string;
  completedAt?: string;
  /** Watched episodes: "s1e3" → when (ISO date, or "" if not known). Absent on entries tracked only by count. */
  watched?: Record<string, string>;
}

export interface DiaryEntry {
  id: string;
  key: string;
  media: MediaSnap;
  /** YYYY-MM-DD local date */
  date: string;
  rating: number | null;
  liked: boolean;
  rewatch: boolean;
  review: string;
  spoiler: boolean;
  episode?: number;
  /** Season of `episode`, for shows with seasons (episode is then counted within that season). */
  season?: number;
  /** Where it was watched, when logged automatically ("netflix.com"). */
  source?: string;
  createdAt: string;
  /** Set when the entry is edited after logging. */
  updatedAt?: string;
}

export interface UserList {
  id: string;
  name: string;
  description: string;
  ranked: boolean;
  items: MediaSnap[];
  createdAt: string;
  updatedAt: string;
}

export interface Profile {
  name: string;
  handle: string;
  bio: string;
}

interface State {
  /** Supabase user id this data belongs to; null for guest data. */
  owner: string | null;
  profile: Profile;
  library: Record<string, LibraryEntry>;
  diary: DiaryEntry[];
  lists: UserList[];
  /**
   * When things were deleted, so a backup merged from another device doesn't bring them back.
   * Keys: "lib:<media key>", "diary:<id>", "list:<id>".
   */
  deleted: Record<string, string>;
  setProfile: (p: Partial<Profile>) => void;
  upsert: (media: MediaSnap, patch: Partial<Omit<LibraryEntry, "key" | "media">>) => void;
  remove: (key: string) => void;
  bumpProgress: (key: string, delta: number) => void;
  /** Tick or untick episodes. Doesn't write diary entries. */
  setEpisodes: (media: MediaSnap, eps: { season: number; episode: number }[], watched: boolean) => void;
  /**
   * Record that an episode was watched (from the browser extension): marks it, moves progress on and
   * adds a diary entry. Returns false if it was already logged that day.
   */
  trackEpisode: (media: MediaSnap, season: number | undefined, episode: number, opts?: { date?: string; source?: string }) => boolean;
  log: (e: Omit<DiaryEntry, "id" | "createdAt" | "key">) => void;
  updateLog: (id: string, patch: Partial<DiaryEntry>) => void;
  deleteLog: (id: string) => void;
  createList: (name: string, description?: string, ranked?: boolean) => string;
  updateList: (id: string, patch: Partial<Pick<UserList, "name" | "description" | "ranked" | "items">>) => void;
  deleteList: (id: string) => void;
  toggleInList: (id: string, media: MediaSnap) => void;
  importAll: (data: Pick<State, "profile" | "library" | "diary" | "lists"> & { deleted?: Record<string, string> }) => void;
  /** Erase the library, diary and lists (remembered as deletions, so backups don't restore them). */
  clearAll: () => void;
  /** Apply many library patches and diary entries in one write (imports). */
  bulkApply: (items: { media: MediaSnap; patch: Partial<Omit<LibraryEntry, "key" | "media">> }[], logs: Omit<DiaryEntry, "id" | "createdAt" | "key">[]) => void;
  setOwner: (owner: string | null) => void;
  reset: () => void;
}

const now = () => new Date().toISOString();
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export function snap(m: MediaCard | MediaDetail): MediaSnap {
  const d = m as MediaDetail;
  return {
    kind: m.kind, id: m.id, title: m.title, year: m.year, poster: m.poster, score: m.score, format: m.format,
    runtime: d.runtime, episodes: d.episodes, genres: d.genres,
    ...(d.seasons?.length ? { seasons: d.seasons.map((x) => x.episodes) } : {}),
  };
}

/** Films, including anime films and one-episode specials: tracked as watched/not watched, not by episode. */
export const isFilmLike = (m: MediaSnap) => m.kind === "movie" || m.format === "MOVIE" || m.format === "Movie" || m.episodes === 1;

/** Total units a title has: movies count as one. */
export const totalUnits = (m: MediaSnap) => (m.kind === "movie" ? 1 : m.episodes ?? 0);

const empty = {
  owner: null as string | null,
  profile: { name: "You", handle: "you", bio: "" },
  library: {} as Record<string, LibraryEntry>,
  diary: [] as DiaryEntry[],
  lists: [] as UserList[],
  deleted: {} as Record<string, string>,
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...empty,
      setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),
      upsert: (media, patch) =>
        set((s) => {
          const key = mediaKey(media);
          const prev = s.library[key];
          const base: LibraryEntry = prev ?? {
            key, media, status: "planning", progress: 0, rating: null, liked: false, favorite: false, rewatches: 0,
            addedAt: now(), updatedAt: now(),
          };
          const next: LibraryEntry = { ...base, media: { ...base.media, ...media }, ...patch, updatedAt: now() };
          const total = totalUnits(next.media);
          if (patch.status === "completed") {
            if (total) next.progress = total;
            next.completedAt ??= now();
          }
          // Reaching the last episode completes a show, but only when this change moved progress:
          // switching a finished show back to Watching (to rewatch it) must stick.
          if (patch.progress !== undefined && total && next.progress >= total && next.status === "watching") {
            next.progress = total;
            next.status = "completed";
            next.completedAt ??= now();
          }
          return { library: { ...s.library, [key]: next } };
        }),
      remove: (key) =>
        set((s) => {
          const lib = { ...s.library };
          delete lib[key];
          return { library: lib, deleted: { ...s.deleted, [`lib:${key}`]: now() } };
        }),
      bumpProgress: (key, delta) => {
        const e = get().library[key];
        if (!e) return;
        const total = totalUnits(e.media);
        const progress = Math.max(0, total ? Math.min(total, e.progress + delta) : e.progress + delta);
        // Keep episode ticks in step: +1 ticks the first unwatched episode, -1 unticks the furthest one.
        let watched = e.watched;
        if (watched && progress !== e.progress) {
          watched = { ...watched };
          const order = allEpisodes(e.media).map((x) => epKey(x.season, x.episode));
          for (let i = 0; i < Math.abs(progress - e.progress); i++) {
            if (progress > e.progress) { const k = order.find((x) => !(x in watched!)); if (k) watched[k] = now(); }
            else { const k = [...order].reverse().find((x) => x in watched!) ?? Object.keys(watched).pop(); if (k) delete watched[k]; }
          }
        }
        get().upsert(e.media, { progress, watched, status: e.status === "planning" && progress > 0 ? "watching" : e.status });
      },
      setEpisodes: (media, eps, on) => {
        const e = get().library[mediaKey(media)];
        const m = { ...e?.media, ...media };
        const watched = { ...watchedMap(m, e?.progress ?? 0, e?.watched) };
        for (const { season, episode } of eps) {
          if (on) watched[epKey(season, episode)] ||= now();
          else delete watched[epKey(season, episode)];
        }
        const progress = progressOf(watched);
        const total = totalUnits(m);
        const status: Status | undefined =
          total && progress >= total ? "completed"
          : progress > 0 && (!e || e.status === "planning" || e.status === "completed") ? "watching"
          : !e ? "planning" : undefined;
        get().upsert(m, { watched, progress, ...(status ? { status } : {}) });
      },
      trackEpisode: (media, season, episode, opts = {}) => {
        const key = mediaKey(media);
        const date = opts.date ?? today();
        const ep = normaliseEpisode(media, season, episode);
        const multi = (media.seasons?.length ?? 0) > 1;
        const already = get().diary.some((d) => d.key === key && d.date === date && d.episode === (multi ? ep.episode : absolute(media, ep.season, ep.episode)) && (d.season ?? 1) === (multi ? ep.season : 1));
        if (already) return false;
        get().setEpisodes(media, [ep], true);
        const lib = get().library[key];
        set((s) => ({
          diary: [{
            id: uid(), key, media: lib?.media ?? media, date, rating: null, liked: false, rewatch: false, review: "", spoiler: false,
            episode: multi ? ep.episode : absolute(media, ep.season, ep.episode), ...(multi ? { season: ep.season } : {}),
            ...(opts.source ? { source: opts.source } : {}), createdAt: now(),
          }, ...s.diary],
        }));
        return true;
      },
      log: (e) => {
        const key = mediaKey(e.media);
        set((s) => ({ diary: [{ ...e, key, id: uid(), createdAt: now() }, ...s.diary] }));
        const lib = get().library[key];
        const isMovie = isFilmLike(e.media);
        get().upsert(e.media, {
          rating: e.rating ?? lib?.rating ?? null,
          liked: e.liked || (lib?.liked ?? false),
          ...(isMovie ? { status: "completed" as Status } : {}),
          // A series logged without an episode number is a finished watch; with one, it's in progress.
          ...(!isMovie && !e.episode ? { status: "completed" as Status } : {}),
          ...(!isMovie && e.episode && (!lib || lib.status === "planning") ? { status: "watching" as Status } : {}),
          ...(!isMovie && e.episode && e.episode > (lib?.progress ?? 0) ? { progress: e.episode } : {}),
          ...(e.rewatch && lib ? { rewatches: lib.rewatches + 1 } : {}),
        });
      },
      updateLog: (id, patch) => set((s) => ({ diary: s.diary.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: now() } : d)) })),
      deleteLog: (id) => set((s) => ({ diary: s.diary.filter((d) => d.id !== id), deleted: { ...s.deleted, [`diary:${id}`]: now() } })),
      createList: (name, description = "", ranked = false) => {
        const id = uid();
        set((s) => ({ lists: [{ id, name, description, ranked, items: [], createdAt: now(), updatedAt: now() }, ...s.lists] }));
        return id;
      },
      updateList: (id, patch) =>
        set((s) => ({ lists: s.lists.map((l) => (l.id === id ? { ...l, ...patch, updatedAt: now() } : l)) })),
      deleteList: (id) => set((s) => ({ lists: s.lists.filter((l) => l.id !== id), deleted: { ...s.deleted, [`list:${id}`]: now() } })),
      toggleInList: (id, media) =>
        set((s) => ({
          lists: s.lists.map((l) => {
            if (l.id !== id) return l;
            const has = l.items.some((i) => mediaKey(i) === mediaKey(media));
            return { ...l, updatedAt: now(), items: has ? l.items.filter((i) => mediaKey(i) !== mediaKey(media)) : [...l.items, media] };
          }),
        })),
      importAll: (data) => set((s) => ({ profile: data.profile, library: data.library, diary: data.diary, lists: data.lists, deleted: data.deleted ?? s.deleted })),
      clearAll: () =>
        set((s) => {
          const t = now(), deleted = { ...s.deleted };
          for (const k of Object.keys(s.library)) deleted[`lib:${k}`] = t;
          for (const d of s.diary) deleted[`diary:${d.id}`] = t;
          for (const l of s.lists) deleted[`list:${l.id}`] = t;
          return { library: {}, diary: [], lists: [], deleted };
        }),
      bulkApply: (items, logs) =>
        set((s) => {
          const library = { ...s.library };
          for (const { media, patch } of items) {
            const key = mediaKey(media);
            const prev = library[key];
            library[key] = {
              ...(prev ?? { key, media, status: "planning" as Status, progress: 0, rating: null, liked: false, favorite: false, rewatches: 0, addedAt: now() }),
              media: { ...prev?.media, ...media },
              ...patch,
              updatedAt: now(),
            } as LibraryEntry;
          }
          const seen = new Set(s.diary.map((d) => `${d.key}|${d.date}`));
          const diary = [...s.diary];
          for (const l of logs) {
            const key = mediaKey(l.media);
            if (seen.has(`${key}|${l.date}`)) continue;
            seen.add(`${key}|${l.date}`);
            // Imported entries keep their own dates, so a big import doesn't flood followers' feeds as "just now".
            const at = `${l.date}T12:00:00.000Z`, n = now();
            diary.push({ ...l, key, id: uid(), createdAt: at < n ? at : n });
          }
          return { library, diary };
        }),
      setOwner: (owner) => set({ owner }),
      reset: () => set({ ...empty }),
    }),
    {
      name: "kinoko-v1",
      version: 2,
      // v1 used short random ids; the database needs UUIDs.
      migrate: (old, version) => {
        const s = old as State;
        if (version < 2) {
          s.owner = null;
          s.diary = (s.diary ?? []).map((d) => (isUuid(d.id) ? d : { ...d, id: uid() }));
          s.lists = (s.lists ?? []).map((l) => (isUuid(l.id) ? l : { ...l, id: uid() }));
        }
        return s;
      },
    },
  ),
);

/** True once the persisted store has loaded in the browser. Avoids hydration mismatches. */
export function useHydrated() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (useStore.persist.hasHydrated()) setOk(true);
    return useStore.persist.onFinishHydration(() => setOk(true));
  }, []);
  return ok;
}

export const stars = (r: number | null | undefined) =>
  r == null ? "" : "★".repeat(Math.floor(r / 2)) + (r % 2 ? "½" : "");
