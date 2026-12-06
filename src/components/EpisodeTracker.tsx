"use client";
import { useState } from "react";
import { useStore, useHydrated, snap, isFilmLike } from "@/lib/store";
import { mediaKey, type MediaDetail } from "@/lib/types";
import { epKey, seasonList, watchedMap } from "@/lib/episodes";

/** Tick off episodes season by season. Shown for series with a known episode count. */
export function EpisodeTracker({ media }: { media: MediaDetail }) {
  const hydrated = useHydrated();
  const s = snap(media);
  const entry = useStore((st) => st.library[mediaKey(media)]);
  const setEpisodes = useStore((st) => st.setEpisodes);
  const seasons = seasonList(s);
  const [picked, setPicked] = useState<number | null>(null);

  if (isFilmLike(s) || !seasons.length || !hydrated) return null;
  const watched = watchedMap(s, entry?.progress ?? 0, entry?.watched);
  const has = (season: number, ep: number) => epKey(season, ep) in watched;
  // Open on the first season with something left to watch.
  const firstOpen = seasons.findIndex((n, i) => Array.from({ length: n }, (_, j) => has(i + 1, j + 1)).some((w) => !w));
  const season = picked ?? (firstOpen >= 0 ? firstOpen + 1 : seasons.length);
  const count = seasons[season - 1];
  const eps = Array.from({ length: count }, (_, j) => ({ season, episode: j + 1 }));
  const seen = eps.filter((e) => has(e.season, e.episode)).length;
  const names = media.seasons?.map((x) => x.name) ?? [];

  return (
    <section className="mt-10" aria-labelledby="eps-h">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 id="eps-h" className="font-display text-[20px] font-bold">Episodes</h2>
        <span className="text-[14px] text-muted">{entry?.progress ?? 0} of {seasons.reduce((a, b) => a + b, 0)} watched</span>
      </div>
      {seasons.length > 1 && (
        <div className="rail mb-3 gap-1.5" role="tablist" aria-label="Seasons">
          {seasons.map((n, i) => {
            const all = Array.from({ length: n }, (_, j) => has(i + 1, j + 1));
            const done = all.every(Boolean);
            return (
              <button key={i} role="tab" aria-selected={season === i + 1} onClick={() => setPicked(i + 1)}
                className={`h-9 shrink-0 rounded-full px-3.5 text-[14px] font-medium ${season === i + 1 ? "bg-ink text-bg" : "bg-raised text-muted hover:text-ink"}`}>
                {names[i] && !/^season \d+$/i.test(names[i]!) ? names[i] : `Season ${i + 1}`}{done ? " ✓" : ""}
              </button>
            );
          })}
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-1.5">
        {eps.map(({ episode }) => {
          const on = has(season, episode);
          return (
            <button key={episode} aria-pressed={on} onClick={() => setEpisodes(s, [{ season, episode }], !on)}
              aria-label={`${seasons.length > 1 ? `Season ${season}, episode` : "Episode"} ${episode}${on ? ", watched" : ""}`}
              className={`h-11 rounded-lg text-[15px] font-semibold tabular-nums ${on ? "bg-good/85 text-bg hover:bg-good" : "bg-surface text-muted hover:bg-raised hover:text-ink"}`}>
              {episode}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-4 text-[14px]">
        {seen < count
          ? <button className="text-muted hover:text-ink" onClick={() => setEpisodes(s, eps, true)}>Mark {seasons.length > 1 ? "season" : "all"} watched</button>
          : <button className="text-muted hover:text-ink" onClick={() => setEpisodes(s, eps, false)}>Unmark {seasons.length > 1 ? "season" : "all"}</button>}
      </div>
    </section>
  );
}
