// What the browser extension sends to Kinoko when you finish watching something, and how a page's
// text is read to find the show, season and episode. Framework-free: used by the extension and the app.

export interface Scrobble {
  id: string;
  /** Show or film name as the site wrote it. Empty when the page gave nothing usable. */
  title: string;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  year?: number;
  /** A guess from the site and page: "anime" on anime sites, "movie" for long videos with no episode. */
  kind?: "anime" | "tv" | "movie";
  /** "netflix.com" */
  site: string;
  url: string;
  watchedAt: string;
  /** Seconds. */
  duration?: number;
}

export type Detected = Pick<Scrobble, "title" | "season" | "episode" | "episodeTitle" | "year" | "kind">;

const num = (s: string | undefined) => (s ? Number(s) : undefined);

// Each pattern finds an episode marker; the text before it is the show's name.
const MARKERS: { re: RegExp; season?: number; episode: number; after?: number }[] = [
  { re: /\bS(\d{1,2})\s*[:.\-·|]?\s*E(?:p(?:isode)?\.?)?\s*(\d{1,4})\b/i, season: 1, episode: 2 },          // S02E05, S2:E5, S2 · E5, S2 Ep 5
  { re: /\b(\d{1,2})x(\d{2,3})\b/i, season: 1, episode: 2 },                                              // 2x05
  { re: /\bSeason\s*(\d{1,2})\s*[,:\-–|]?\s*(?:Ep(?:isode)?\.?|E)\s*(\d{1,4})\b/i, season: 1, episode: 2 }, // Season 2, Episode 5 / Season 1, Ep. 3
  { re: /\b(\d{1,2})(?:st|nd|rd|th)\s+Season\s*[,:\-–|]?\s*(?:Ep(?:isode)?\.?|E)\s*(\d{1,4})\b/i, season: 1, episode: 2 }, // 2nd Season Episode 5
  { re: /\bSeason\s*(\d{1,2})\b.*?\b(?:Ep(?:isode)?\.?|E)\s*(\d{1,4})\b/i, season: 1, episode: 2 },        // Season 2 (Dub) Episode 5
  { re: /\b(?:Episode|Ep\.?|Eps\.?)\s*(\d{1,4})\b/i, episode: 1 },                                          // Episode 12, Ep. 12
  { re: /(?:^|\s)E(\d{1,4})(?=\s*[-–—:|]|\s*$)/, episode: 1 },                                              // "E5 - Title" (Crunchyroll)
  { re: /第\s*(\d{1,4})\s*[話话集]/, episode: 1 },                                                            // 第5話
  { re: /\s[-–]\s*(\d{1,4})(?:\s*(?:v\d)?\s*(?:[[(].*)?)?$/, episode: 1 },                                  // "Show - 05 [1080p]"
];

const JUNK = [
  /^\s*(?:\[[^\]]*\]\s*)+/,  // [SubsPlease] release-group tags
  /^\s*(?:now\s+)?(?:watch(?:ing)?|stream)\s+/i,
  /(?:^|\s+)(?:online|for free|free|in hd|hd|full episodes?|english (?:sub(?:bed)?|dub(?:bed)?)|eng sub|(?:sub|dub)(?:bed)?|streaming|subtitles?)\b/gi,
  /\s*[([](?:sub|dub|eng|english|1080p|720p|480p|hd|uncensored)[)\]]/gi,
];

/** Tidy a show name: drop "Watch …", "… English Sub", trailing separators and the site's own name. */
export function cleanTitle(s: string, siteWords: string[] = []): string {
  let t = s.replace(/\s+/g, " ").trim();
  // "Show | Netflix", "Show - Crunchyroll": drop parts that are just the site's name.
  const parts = t.split(/\s+[|–—-]\s+|\s+\|\s*/);
  if (parts.length > 1) {
    const keep = parts.filter((p) => !siteWords.some((w) => p.toLowerCase().replace(/[^a-z0-9]/g, "").includes(w)));
    if (keep.length) t = keep.join(" - ");
  }
  for (const re of JUNK) t = t.replace(re, " ");
  return t.replace(/\s+/g, " ").replace(/^[\s:|–—\-·,.]+|[\s:|–—\-·,.]+$/g, "").trim();
}

/** Find show, season and episode in one string, e.g. "Watch Frieren Season 2 Episode 3 English Sub - AnimeSite". */
export function parseText(raw: string | null | undefined, siteWords: string[] = []): Detected | null {
  if (!raw) return null;
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return null;
  for (const m of MARKERS) {
    const hit = m.re.exec(s);
    if (!hit) continue;
    const episode = num(hit[m.episode])!;
    if (!episode || episode > 3000) continue;
    const before = cleanTitle(s.slice(0, hit.index), siteWords);
    const after = cleanTitle(s.slice(hit.index + hit[0].length), siteWords);
    return {
      title: before,
      season: m.season ? num(hit[m.season]) : seasonIn(before),
      episode,
      episodeTitle: after && !siteWords.some((w) => after.toLowerCase().replace(/[^a-z0-9]/g, "") === w) ? after : undefined,
    };
  }
  const year = /\((\d{4})\)/.exec(s)?.[1];
  const title = cleanTitle(s.replace(/\(\d{4}\)/, ""), siteWords);
  return title ? { title, year: num(year) } : null;
}

/** "Attack on Titan Season 3" → 3. Used when the season is part of the show's name. */
function seasonIn(title: string): number | undefined {
  const m = /\bSeason\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+Season\b/i.exec(title);
  return m ? Number(m[1] ?? m[2]) : undefined;
}

/** Lower-case, no punctuation or season words: for comparing names from different places. */
export function normTitle(s: string): string {
  return s.toLowerCase()
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/\b(?:season\s*\d+|\d+(?:st|nd|rd|th)\s+season|part\s*\d+|cour\s*\d+)\b/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\bthe\b/g, " ")
    .replace(/\s+/g, " ").trim();
}

/** How alike two names are, 0 to 1. */
export function similarity(a: string, b: string): number {
  const x = normTitle(a), y = normTitle(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.startsWith(y + " ") || y.startsWith(x + " ")) return 0.85;
  const A = new Set(x.split(" ")), B = new Set(y.split(" "));
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return (2 * both) / (A.size + B.size) * 0.8;
}

/** Combine what different parts of a page say; earlier sources win, later ones fill gaps. */
export function combine(...found: (Detected | null | undefined)[]): Detected | null {
  const all = found.filter((f): f is Detected => !!f);
  if (!all.length) return null;
  // The first source that names the show decides which show it is (sources come best first).
  // Others fill in what it left out, as long as they don't name a different show.
  const out: Detected = { ...(all.find((f) => f.title) ?? all[0]) };
  for (const f of all) {
    if (f.title && out.title && similarity(f.title, out.title) < 0.8) continue;
    if (out.episode == null && f.episode != null) out.episode = f.episode;
    if (out.season == null && f.season != null) out.season = f.season;
    if (!out.episodeTitle && f.episodeTitle && f.episode === out.episode) out.episodeTitle = f.episodeTitle;
    if (!out.year && f.year) out.year = f.year;
    if (!out.kind && f.kind) out.kind = f.kind;
  }
  return out;
}

/**
 * Episode (and season) from a page address: ?ep=10, ?episode=10, /episode-10, /ep-10, /episode/10,
 * /season-2/episode-3, /s2e3. Many anime sites only show the episode number there.
 */
export function episodeFromUrl(url: string): { season?: number; episode: number } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const q = u.searchParams;
  for (const k of ["ep", "episode", "e", "episodeNumber", "episode_number"]) {
    const v = q.get(k);
    if (v && /^\d{1,4}$/.test(v)) {
      const s = q.get("season") ?? q.get("s");
      return { episode: Number(v), ...(s && /^\d{1,2}$/.test(s) ? { season: Number(s) } : {}) };
    }
  }
  const path = decodeURIComponent(u.pathname + u.hash).toLowerCase();
  const se = /(?:^|[/\-_])s(\d{1,2})[-_]?e(\d{1,4})(?=$|[/\-_.?#])/.exec(path);
  if (se) return { season: Number(se[1]), episode: Number(se[2]) };
  const ep = /(?:^|[/\-_])(?:episode|ep|eps)[/\-_]?(\d{1,4})(?=$|[/\-_.?#])/.exec(path);
  if (!ep) return null;
  const season = /(?:^|[/\-_])season[/\-_]?(\d{1,2})(?=$|[/\-_])/.exec(path);
  return { episode: Number(ep[1]), ...(season ? { season: Number(season[1]) } : {}) };
}
