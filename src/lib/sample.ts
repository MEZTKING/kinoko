"use client";
import { useStore, snap, type Status } from "./store";
import type { Kind, MediaDetail } from "./types";

type Seed = {
  kind: Kind; id: string; status: Status; progress?: number; rating?: number; liked?: boolean; favorite?: boolean;
  log?: { daysAgo: number; review?: string; rewatch?: boolean; episode?: number }[];
  lists?: string[];
};

const SEEDS: Seed[] = [
  { kind: "anime", id: "154587", status: "completed", rating: 10, liked: true, favorite: true, lists: ["Comfort rewatches"],
    log: [{ daysAgo: 3, review: "A fantasy about the time after the adventure. Every episode is quiet, and somehow the quiet hits harder than any battle." }] },
  { kind: "anime", id: "1", status: "completed", rating: 10, liked: true, favorite: true, lists: ["Comfort rewatches", "Start here"],
    log: [{ daysAgo: 41, rewatch: true, review: "Still the coolest opening credits ever made. Session 20 wrecked me all over again." }] },
  { kind: "anime", id: "171018", status: "watching", progress: 7, rating: 8, log: [{ daysAgo: 1, episode: 7, review: "Episode 7 is the best thing on TV this year." }] },
  { kind: "anime", id: "21507", status: "watching", progress: 18, rating: 9, liked: true },
  { kind: "anime", id: "101348", status: "paused", progress: 14, rating: 8 },
  { kind: "anime", id: "9253", status: "planning" },
  { kind: "anime", id: "128547", status: "completed", rating: 9, lists: ["Start here"], log: [{ daysAgo: 64 }] },
  { kind: "anime", id: "199", status: "completed", rating: 9, liked: true, lists: ["Start here"], log: [{ daysAgo: 20, rewatch: true }] },
  { kind: "anime", id: "437", status: "planning" },
  { kind: "movie", id: "496243", status: "completed", rating: 10, liked: true, favorite: true, lists: ["Start here"],
    log: [{ daysAgo: 9, rewatch: true, review: "Watched it for the third time and noticed the staircases for the first time. Every single shot is going up or down." }] },
  { kind: "movie", id: "666277", status: "completed", rating: 9, liked: true, log: [{ daysAgo: 15, review: "In-yun. I'm not okay." }] },
  { kind: "movie", id: "693134", status: "completed", rating: 8, log: [{ daysAgo: 28 }] },
  { kind: "movie", id: "545611", status: "completed", rating: 9, liked: true, lists: ["Comfort rewatches"], log: [{ daysAgo: 52 }] },
  { kind: "movie", id: "976893", status: "planning" },
  { kind: "tv", id: "95396", status: "watching", progress: 12, rating: 9, liked: true, favorite: true },
  { kind: "tv", id: "136315", status: "completed", rating: 8, log: [{ daysAgo: 33 }] },
  { kind: "tv", id: "126308", status: "planning" },
];

const ymd = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export async function loadSampleLibrary(onProgress?: (done: number, total: number) => void) {
  const st = useStore.getState();
  const listIds: Record<string, string> = {};
  let done = 0;
  const results = await Promise.all(
    SEEDS.map(async (s) => {
      const res = await fetch(`/api/media/${s.kind}/${s.id}`).catch(() => null);
      onProgress?.(++done, SEEDS.length);
      return res?.ok ? ([s, (await res.json()) as MediaDetail] as const) : null;
    }),
  );
  for (const r of results) {
    if (!r) continue;
    const [s, m] = r;
    const media = snap(m);
    for (const l of s.log ?? []) {
      st.log({ media, date: ymd(l.daysAgo), rating: s.rating ?? null, liked: !!s.liked, rewatch: !!l.rewatch, review: l.review ?? "", spoiler: false, episode: l.episode });
    }
    useStore.getState().upsert(media, {
      status: s.status, progress: s.progress ?? 0, rating: s.rating ?? null, liked: !!s.liked, favorite: !!s.favorite,
    });
    for (const name of s.lists ?? []) {
      listIds[name] ??= useStore.getState().createList(name, name === "Start here" ? "Five titles I give anyone who asks where to begin." : "What I put on when the week has been long.", name === "Start here");
      useStore.getState().toggleInList(listIds[name], media);
    }
  }
  return results.filter(Boolean).length;
}
