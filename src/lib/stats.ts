import type { LibraryEntry, DiaryEntry } from "./store";
import type { Kind } from "./types";

export function computeStats(library: Record<string, LibraryEntry>, diary: DiaryEntry[], year = new Date().getFullYear()) {
  const entries = Object.values(library);
  const minutesFor = (e: LibraryEntry) => {
    const rt = e.media.runtime ?? (e.media.kind === "movie" ? 110 : e.media.kind === "anime" ? 24 : 45);
    if (e.media.kind === "movie") return e.status === "completed" ? rt * (1 + e.rewatches) : 0;
    return e.progress * rt;
  };
  const byKind = (["anime", "movie", "tv"] as Kind[]).map((k) => {
    const es = entries.filter((e) => e.media.kind === k);
    return {
      kind: k,
      titles: es.length,
      completed: es.filter((e) => e.status === "completed").length,
      minutes: es.reduce((s, e) => s + minutesFor(e), 0),
      episodes: k === "movie" ? 0 : es.reduce((s, e) => s + e.progress, 0),
    };
  });
  const rated = entries.filter((e) => e.rating != null);
  const ratingDist = Array.from({ length: 10 }, (_, i) => rated.filter((e) => e.rating === i + 1).length);
  const genreCount = new Map<string, number>();
  for (const e of entries) if (e.status !== "planning") for (const g of e.media.genres ?? []) genreCount.set(g, (genreCount.get(g) ?? 0) + 1);
  const genres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const months = Array.from({ length: 12 }, (_, m) =>
    diary.filter((d) => d.date.startsWith(`${year}-${String(m + 1).padStart(2, "0")}`)).length);
  const thisYear = diary.filter((d) => d.date.startsWith(String(year)));
  return {
    totalMinutes: byKind.reduce((s, k) => s + k.minutes, 0),
    episodes: byKind.reduce((s, k) => s + k.episodes, 0),
    completed: entries.filter((e) => e.status === "completed").length,
    titles: entries.length,
    meanRating: rated.length ? rated.reduce((s, e) => s + (e.rating ?? 0), 0) / rated.length : null,
    rated: rated.length,
    byKind, ratingDist, genres, months,
    yearLogs: thisYear.length,
    yearReviews: thisYear.filter((d) => d.review).length,
    year,
  };
}

export const fmtHours = (min: number) => {
  const h = min / 60;
  return h >= 100 ? `${Math.round(h)}` : h >= 10 ? h.toFixed(0) : h.toFixed(1);
};
