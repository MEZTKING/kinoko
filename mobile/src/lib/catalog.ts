// Catalogue data. Anime comes straight from AniList; films and series go through the Kinoko web API,
// which holds the TMDB key. Set EXPO_PUBLIC_API_URL to your deployed web app to enable them.
import { airingSchedule, animeDetail, searchAnime, trendingAnime } from "@/lib/anilist-core";
import type { AiringItem, MediaCard, MediaDetail } from "@/lib/types";

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

async function api<T>(path: string): Promise<T | null> {
  if (!API_URL) return null;
  try {
    const r = await fetch(API_URL + path);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function discover(): Promise<{ anime: MediaCard[]; airing: AiringItem[]; films: MediaCard[]; series: MediaCard[] }> {
  const remote = await api<{ anime: MediaCard[]; airing: AiringItem[]; films: MediaCard[]; series: MediaCard[] }>("/api/discover");
  if (remote) return remote;
  const [anime, airing] = await Promise.all([trendingAnime(), airingSchedule()]);
  return { anime, airing, films: [], series: [] };
}

export async function search(q: string): Promise<MediaCard[]> {
  const remote = await api<{ anime: MediaCard[]; other: MediaCard[] }>(`/api/search?q=${encodeURIComponent(q)}`);
  if (!remote) return searchAnime(q);
  const out: MediaCard[] = [];
  for (let i = 0; i < Math.max(remote.anime.length, remote.other.length); i++) {
    if (remote.other[i]) out.push(remote.other[i]);
    if (remote.anime[i]) out.push(remote.anime[i]);
  }
  return out;
}

export async function detail(kind: string, id: string): Promise<MediaDetail | null> {
  if (kind === "anime") return animeDetail(id);
  if (kind !== "movie" && kind !== "tv") return null;
  return api<MediaDetail>(`/api/media/${kind}/${encodeURIComponent(id)}`);
}

export const filmsEnabled = Boolean(API_URL);
