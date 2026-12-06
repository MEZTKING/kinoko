// Episode bookkeeping: which episodes of which season are watched, and how that maps to the
// single "episodes watched" count. Framework-free: shared by the store, the web app and tests.
import type { MediaSnap } from "./types";

/** Key for one episode in LibraryEntry.watched: "s2e5". */
export const epKey = (season: number, episode: number) => `s${season}e${episode}`;

export function parseEpKey(k: string): { season: number; episode: number } | null {
  const m = /^s(\d+)e(\d+)$/.exec(k);
  return m ? { season: Number(m[1]), episode: Number(m[2]) } : null;
}

/** Episodes per season. Shows with no season data are treated as one season. */
export const seasonList = (m: MediaSnap): number[] =>
  m.seasons?.length ? m.seasons : m.episodes ? [m.episodes] : [];

/** Position of an episode counted from the very first one (S2E1 of a show with 10-episode seasons is 11). */
export function absolute(m: MediaSnap, season: number, episode: number): number {
  const s = seasonList(m);
  let before = 0;
  for (let i = 0; i < season - 1; i++) before += s[i] ?? 0;
  return before + episode;
}

/** The reverse of absolute(); past the known seasons it stays in the last one. */
export function fromAbsolute(m: MediaSnap, n: number): { season: number; episode: number } {
  const s = seasonList(m);
  let left = n;
  for (let i = 0; i < s.length; i++) {
    if (left <= s[i] || i === s.length - 1) return { season: i + 1, episode: left };
    left -= s[i];
  }
  return { season: 1, episode: n };
}

/**
 * A site might number episodes per season ("S2 E3") or count from the start ("Episode 27").
 * If the number is past the end of the season it names, read it as counted from the start.
 */
export function normaliseEpisode(m: MediaSnap, season: number | undefined, episode: number) {
  const s = seasonList(m);
  const se = season && season > 0 ? season : 1;
  if (s.length > 1 && s[se - 1] && episode > s[se - 1]) return fromAbsolute(m, episode);
  return { season: se, episode };
}

/**
 * Watched episodes for an entry. Entries tracked only with a count (older data, or the +1 button
 * before this existed) count as having watched the first `progress` episodes.
 */
export function watchedMap(m: MediaSnap, progress: number, watched?: Record<string, string>): Record<string, string> {
  if (watched) return watched;
  const out: Record<string, string> = {};
  for (let n = 1; n <= progress; n++) {
    const { season, episode } = fromAbsolute(m, n);
    out[epKey(season, episode)] = "";
  }
  return out;
}

/** The progress count for a set of watched episodes: how many there are. */
export const progressOf = (watched: Record<string, string>) => Object.keys(watched).filter((k) => parseEpKey(k)).length;

/** Every episode of a show in order, as far as the season data knows. */
export function allEpisodes(m: MediaSnap): { season: number; episode: number }[] {
  return seasonList(m).flatMap((n, i) => Array.from({ length: n }, (_, j) => ({ season: i + 1, episode: j + 1 })));
}

/** Label for an episode: "S2 · E5", or "Episode 5" for one-season shows. */
export const epLabel = (m: MediaSnap, season: number, episode: number) =>
  seasonList(m).length > 1 || season > 1 ? `S${season} · E${episode}` : `Episode ${episode}`;

/** How a diary entry names its episode: "S2 · E5 · netflix.com", or "to ep. 5" for a hand-logged count. */
export function diaryEpisode(d: { episode?: number; season?: number; source?: string }, upTo = "to ep."): string | null {
  if (!d.episode) return null;
  const ep = d.season ? `S${d.season} · E${d.episode}` : d.source ? `Episode ${d.episode}` : `${upTo} ${d.episode}`;
  return d.source ? `${ep} · ${d.source}` : ep;
}
