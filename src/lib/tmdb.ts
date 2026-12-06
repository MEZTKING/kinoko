import { cacheLife } from "next/cache";
import type { Kind, MediaCard, MediaDetail } from "./types";

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";

export const tmdbEnabled = () => Boolean(process.env.TMDB_API_KEY);

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  // Supports both a v3 API key and a v4 read-access token.
  const isBearer = key.length > 40;
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!isBearer) url.searchParams.set("api_key", key);
  // Not found is a result; anything else (network, rate limit, outage) throws so it isn't cached.
  const res = await fetch(url, { headers: isBearer ? { Authorization: `Bearer ${key}` } : {} });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return (await res.json()) as T;
}

const orEmpty = async <T,>(p: Promise<T[]>): Promise<T[]> => {
  try { return await p; } catch (e) { console.warn("TMDB:", e instanceof Error ? e.message : e); return []; }
};

type Raw = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
  original_language?: string;
};

const img = (p: string | null | undefined, size: string) => (p ? `${IMG}/${size}${p}` : undefined);

// Japanese animation is AniList's territory: keep TMDB results for live-action & western animation.
const isJapaneseAnimation = (r: Raw) => r.original_language === "ja" && (r.genre_ids ?? []).includes(16);

function toCard(r: Raw, kind: "movie" | "tv"): MediaCard {
  const date = r.release_date || r.first_air_date;
  return {
    kind,
    id: String(r.id),
    title: r.title || r.name || "Untitled",
    year: date ? Number(date.slice(0, 4)) : undefined,
    poster: img(r.poster_path, "w500"),
    score: r.vote_count && r.vote_count > 20 && r.vote_average ? Math.round(r.vote_average * 10) : undefined,
    format: kind === "movie" ? "Film" : "Series",
  };
}

async function trendingCached(kind: "movie" | "tv"): Promise<MediaCard[]> {
  "use cache";
  cacheLife("hours");
  const d = await tmdb<{ results: Raw[] }>(`/trending/${kind}/week`);
  return d?.results.filter((r) => !isJapaneseAnimation(r)).map((r) => toCard(r, kind)) ?? [];
}

async function topRatedCached(kind: "movie" | "tv"): Promise<MediaCard[]> {
  "use cache";
  cacheLife("days");
  const d = await tmdb<{ results: Raw[] }>(`/${kind}/top_rated`);
  return d?.results.filter((r) => !isJapaneseAnimation(r)).map((r) => toCard(r, kind)) ?? [];
}

async function searchTmdbCached(q: string): Promise<MediaCard[]> {
  "use cache";
  cacheLife("hours");
  const d = await tmdb<{ results: Raw[] }>("/search/multi", { query: q, include_adult: "false" });
  return (
    d?.results
      .filter((r) => (r.media_type === "movie" || r.media_type === "tv") && !isJapaneseAnimation(r))
      .map((r) => toCard(r, r.media_type as "movie" | "tv")) ?? []
  );
}

export const trending = (kind: "movie" | "tv") => orEmpty(trendingCached(kind));
export const topRated = (kind: "movie" | "tv") => orEmpty(topRatedCached(kind));
export const searchTmdb = (q: string) => orEmpty(searchTmdbCached(q.trim().toLowerCase()));

type RawDetail = Raw & {
  backdrop_path?: string | null;
  overview?: string;
  tagline?: string;
  original_title?: string;
  original_name?: string;
  genres: { name: string }[];
  runtime?: number;
  episode_run_time?: number[];
  number_of_episodes?: number;
  number_of_seasons?: number;
  seasons?: { season_number: number; episode_count: number; name?: string }[];
  status?: string;
  imdb_id?: string;
  created_by?: { name: string; profile_path?: string | null }[];
  production_companies?: { name: string }[];
  networks?: { name: string }[];
  next_episode_to_air?: { episode_number: number; air_date: string } | null;
  credits?: {
    cast: { name: string; character?: string; profile_path?: string | null }[];
    crew: { name: string; job: string; profile_path?: string | null }[];
  };
  videos?: { results: { key: string; site: string; type: string; official?: boolean }[] };
  recommendations?: { results: Raw[] };
};

export async function tmdbDetail(kind: Exclude<Kind, "anime">, id: string): Promise<MediaDetail | null> {
  "use cache";
  cacheLife("hours");
  if (!/^\d+$/.test(id)) return null;
  const r = await tmdb<RawDetail>(`/${kind}/${id}`, { append_to_response: "credits,videos,recommendations" });
  if (!r) return null;
  const card = toCard(r, kind);
  const original = r.original_title || r.original_name;
  const trailer =
    r.videos?.results.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official) ??
    r.videos?.results.find((v) => v.site === "YouTube" && v.type === "Trailer");
  const creators =
    kind === "movie"
      ? (r.credits?.crew ?? []).filter((c) => c.job === "Director").map((c) => ({ name: c.name, role: "Director" }))
      : (r.created_by ?? []).map((c) => ({ name: c.name, role: "Creator" }));
  return {
    ...card,
    altTitle: original && original !== card.title ? original : undefined,
    backdrop: img(r.backdrop_path, "w1280"),
    overview: r.overview ?? "",
    tagline: r.tagline || undefined,
    genres: r.genres.map((g) => g.name),
    runtime: r.runtime ?? r.episode_run_time?.[0] ?? undefined,
    episodes: kind === "tv" ? r.number_of_episodes : undefined,
    seasons: kind === "tv"
      ? (r.seasons ?? []).filter((x) => x.season_number > 0 && x.episode_count > 0)
        .sort((a, b) => a.season_number - b.season_number)
        .map((x) => ({ number: x.season_number, episodes: x.episode_count, name: x.name }))
      : undefined,
    status: r.status?.toLowerCase(),
    season: kind === "tv" && r.number_of_seasons ? `${r.number_of_seasons} season${r.number_of_seasons > 1 ? "s" : ""}` : undefined,
    studio: (kind === "tv" ? r.networks?.[0]?.name : undefined) ?? r.production_companies?.[0]?.name,
    creators: creators.slice(0, 3),
    cast: (r.credits?.cast ?? []).slice(0, 12).map((c) => ({ name: c.name, role: c.character, image: img(c.profile_path, "w185") })),
    nextEpisode: r.next_episode_to_air
      ? { episode: r.next_episode_to_air.episode_number, airingAt: Math.floor(Date.parse(r.next_episode_to_air.air_date) / 1000) }
      : undefined,
    trailer: trailer?.key,
    recommendations: (r.recommendations?.results ?? []).slice(0, 12).map((x) => toCard(x, kind)),
    externalUrl: r.imdb_id ? `https://www.imdb.com/title/${r.imdb_id}/` : `https://www.themoviedb.org/${kind}/${id}`,
    externalLabel: r.imdb_id ? "IMDb" : "TMDB",
  };
}

const MOVIE_GENRES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama", 10751: "Family",
  14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Science Fiction",
  10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western",
};

/** Best TMDB film match for a title and year (used by imports). */
export const matchMovie = (title: string, year?: number) => matchMovieCached(title.replace(/\s+/g, " ").trim(), year);
async function matchMovieCached(title: string, year?: number): Promise<(MediaCard & { genres: string[] }) | null> {
  "use cache";
  cacheLife("days");
  const pick = async (params: Record<string, string>) => {
    const d = await tmdb<{ results: Raw[] }>("/search/movie", { query: title, include_adult: "false", ...params });
    const rs = d?.results ?? [];
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    return rs.find((r) => norm(r.title ?? "") === norm(title)) ?? rs[0];
  };
  const r = (year ? await pick({ year: String(year) }) : undefined) ?? (await pick({}));
  if (!r) return null;
  return { ...toCard(r, "movie"), genres: (r.genre_ids ?? []).map((g) => MOVIE_GENRES[g]).filter(Boolean) };
}
