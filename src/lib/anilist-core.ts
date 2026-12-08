// AniList queries with no framework dependencies. Shared by the web server and the mobile app.
import type { AiringItem, MediaCard, MediaDetail, SeasonalItem } from "./types";

const ENDPOINT = "https://graphql.anilist.co";

/** Run a query. Returns null when AniList says "not found"; throws on network or server errors, so callers
 * (and caches) can tell "nothing there" from "couldn't ask". */
async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T | null> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`AniList error ${res.status}`);
  const json = await res.json();
  return (json.data as T) ?? null;
}

const CARD = `id format seasonYear startDate{year} averageScore title{userPreferred english romaji} synonyms coverImage{large extraLarge}`;

type RawCard = {
  id: number;
  format?: string;
  seasonYear?: number;
  startDate?: { year?: number };
  averageScore?: number;
  title: { userPreferred: string; english?: string; romaji?: string };
  synonyms?: string[];
  coverImage: { large?: string; extraLarge?: string };
};

const FORMAT: Record<string, string> = {
  TV: "TV", TV_SHORT: "TV Short", MOVIE: "Movie", SPECIAL: "Special", OVA: "OVA", ONA: "ONA", MUSIC: "Music",
};

function toCard(m: RawCard): MediaCard {
  return {
    kind: "anime",
    id: String(m.id),
    title: m.title.english || m.title.userPreferred,
    year: m.seasonYear ?? m.startDate?.year ?? undefined,
    poster: m.coverImage.extraLarge || m.coverImage.large,
    score: m.averageScore ?? undefined,
    format: m.format ? FORMAT[m.format] ?? m.format : undefined,
    ...alt(m),
  };
}

/** Other names (romaji, synonyms), so names sites use, like "Hangyaku no Lelouch", still match. */
function alt(m: RawCard): { altTitles?: string[] } {
  const main = m.title.english || m.title.userPreferred;
  const names = [...new Set([m.title.romaji, m.title.userPreferred, m.title.english, ...(m.synonyms ?? []).slice(0, 6)])]
    .filter((x): x is string => !!x && x !== main && /[a-z]/i.test(x));
  return names.length ? { altTitles: names } : {};
}

const stripHtml = (s?: string | null) =>
  (s ?? "").split(/\(Source:|<br>\s*<br>\s*Notes?:|\nNotes?:/i)[0].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim();

export function currentSeason(d = new Date()): { season: Season; year: number } {
  const m = d.getMonth();
  const season: Season = m < 3 ? "WINTER" : m < 6 ? "SPRING" : m < 9 ? "SUMMER" : "FALL";
  return { season, year: d.getFullYear() };
}
export type Season = "WINTER" | "SPRING" | "SUMMER" | "FALL";

export async function trendingAnime(): Promise<MediaCard[]> {
  const d = await gql<{ Page: { media: RawCard[] } }>(
    `query{Page(perPage:20){media(type:ANIME,sort:TRENDING_DESC,isAdult:false){${CARD}}}}`,
  );
  return d?.Page.media.map(toCard) ?? [];
}

export async function popularAllTimeAnime(): Promise<MediaCard[]> {
  const d = await gql<{ Page: { media: RawCard[] } }>(
    `query{Page(perPage:20){media(type:ANIME,sort:SCORE_DESC,isAdult:false,popularity_greater:100000){${CARD}}}}`,
  );
  return d?.Page.media.map(toCard) ?? [];
}

/** Episodes airing in the next 7 days. */
export async function airingSchedule(): Promise<AiringItem[]> {
  const now = Math.floor(Date.now() / 1000);
  const fromSec = now;
  const toSec = now + 7 * 86400;
  const d = await gql<{
    Page: { airingSchedules: { episode: number; airingAt: number; media: RawCard & { episodes?: number; isAdult?: boolean; popularity?: number } }[] };
  }>(
    `query($a:Int,$b:Int){Page(perPage:50){airingSchedules(airingAt_greater:$a,airingAt_lesser:$b,sort:TIME){episode airingAt media{${CARD} episodes isAdult popularity}}}}`,
    { a: fromSec, b: toSec },
  );
  return (
    d?.Page.airingSchedules
      .filter((s) => !s.media.isAdult && (s.media.popularity ?? 0) > 2000)
      .map((s) => ({ media: toCard(s.media), episode: s.episode, airingAt: s.airingAt, totalEpisodes: s.media.episodes ?? undefined })) ?? []
  );
}

export async function searchAnime(q: string): Promise<MediaCard[]> {
  const d = await gql<{ Page: { media: RawCard[] } }>(
    `query($q:String){Page(perPage:24){media(type:ANIME,search:$q,isAdult:false,sort:SEARCH_MATCH){${CARD}}}}`,
    { q },
  );
  return d?.Page.media.map(toCard) ?? [];
}

export async function seasonalAnime(season: Season, year: number): Promise<SeasonalItem[]> {
  const d = await gql<{
    Page: {
      media: (RawCard & {
        description?: string; genres: string[]; episodes?: number;
        studios: { nodes: { name: string }[] };
        nextAiringEpisode?: { episode: number; airingAt: number };
        startDate?: { year?: number; month?: number; day?: number };
      })[];
    };
  }>(
    `query($s:MediaSeason,$y:Int){Page(perPage:50){media(type:ANIME,season:$s,seasonYear:$y,isAdult:false,sort:POPULARITY_DESC,format_in:[TV,TV_SHORT,ONA,MOVIE]){${CARD} description(asHtml:false) genres episodes studios(isMain:true){nodes{name}} nextAiringEpisode{episode airingAt} startDate{year month day}}}}`,
    { s: season, y: year },
  );
  return (
    d?.Page.media.map((m) => ({
      ...toCard(m),
      overview: stripHtml(m.description),
      genres: m.genres,
      studio: m.studios.nodes[0]?.name,
      episodes: m.episodes ?? undefined,
      nextEpisode: m.nextAiringEpisode ?? undefined,
      startDate: m.startDate?.month
        ? new Date(Date.UTC(m.startDate.year ?? year, m.startDate.month - 1, m.startDate.day ?? 1)).toLocaleDateString("en-US", { month: "short", day: m.startDate.day ? "numeric" : undefined, timeZone: "UTC" })
        : undefined,
    })) ?? []
  );
}

export async function animeDetail(id: string): Promise<MediaDetail | null> {
  if (!/^\d+$/.test(id)) return null;
  const d = await gql<{
    Media: RawCard & {
      title: { userPreferred: string; english?: string; native?: string };
      bannerImage?: string; description?: string; genres: string[]; duration?: number; episodes?: number;
      status?: string; season?: string; siteUrl: string;
      trailer?: { id: string; site: string };
      studios: { nodes: { name: string }[] };
      staff: { edges: { role: string; node: { name: { full: string }; image: { medium?: string } } }[] };
      characters: { edges: { role: string; node: { name: { full: string }; image: { medium?: string } }; voiceActors: { name: { full: string } }[] }[] };
      nextAiringEpisode?: { episode: number; airingAt: number };
      recommendations: { nodes: { mediaRecommendation: RawCard | null }[] };
    };
  }>(
    `query($id:Int){Media(id:$id,type:ANIME){${CARD} title{userPreferred english native} bannerImage description(asHtml:false) genres duration episodes status season siteUrl
      trailer{id site} studios(isMain:true){nodes{name}}
      staff(perPage:6,sort:RELEVANCE){edges{role node{name{full} image{medium}}}}
      characters(perPage:12,sort:[ROLE,RELEVANCE]){edges{role node{name{full} image{medium}} voiceActors(language:JAPANESE){name{full}}}}
      nextAiringEpisode{episode airingAt}
      recommendations(perPage:12,sort:RATING_DESC){nodes{mediaRecommendation{${CARD}}}}}}`,
    { id: Number(id) },
  );
  const m = d?.Media;
  if (!m) return null;
  const card = toCard(m);
  const directors = m.staff.edges.filter((e) => /director|original creator|story/i.test(e.role));
  return {
    ...card,
    altTitle: m.title.native && m.title.native !== card.title ? m.title.native : undefined,
    backdrop: m.bannerImage ?? undefined,
    overview: stripHtml(m.description),
    genres: m.genres,
    runtime: m.duration ?? undefined,
    episodes: m.episodes ?? undefined,
    status: m.status ? m.status.replace(/_/g, " ").toLowerCase() : undefined,
    season: m.season && m.seasonYear ? `${m.season[0]}${m.season.slice(1).toLowerCase()} ${m.seasonYear}` : undefined,
    studio: m.studios.nodes[0]?.name,
    creators: directors.slice(0, 3).map((e) => ({ name: e.node.name.full, role: e.role })),
    cast: m.characters.edges.map((e) => ({
      name: e.node.name.full,
      role: e.voiceActors[0]?.name.full ?? (e.role === "MAIN" ? "Main" : "Supporting"),
      image: e.node.image.medium,
    })),
    nextEpisode: m.nextAiringEpisode ?? undefined,
    trailer: m.trailer?.site === "youtube" ? m.trailer.id : undefined,
    recommendations: m.recommendations.nodes.flatMap((n) => (n.mediaRecommendation ? [toCard(n.mediaRecommendation)] : [])),
    externalUrl: m.siteUrl,
    externalLabel: "AniList",
  };
}

/** AniList entries for a batch of MyAnimeList ids (used by imports). */
export async function animeByMalIds(ids: number[]): Promise<Record<number, MediaCard & { episodes?: number; genres: string[]; runtime?: number }>> {
  const d = await gql<{ Page: { media: (RawCard & { idMal: number; episodes?: number; genres: string[]; duration?: number })[] } }>(
    `query($ids:[Int]){Page(perPage:50){media(idMal_in:$ids,type:ANIME){${CARD} idMal episodes genres duration}}}`,
    { ids },
  );
  const out: Record<number, MediaCard & { episodes?: number; genres: string[]; runtime?: number }> = {};
  for (const m of d?.Page.media ?? []) out[m.idMal] = { ...toCard(m), episodes: m.episodes ?? undefined, genres: m.genres, runtime: m.duration ?? undefined };
  return out;
}
