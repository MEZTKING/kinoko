// Cached wrappers around the shared AniList queries for the web server.
// Failures throw inside the cached functions (errors aren't cached), so a blip doesn't stick for hours.
// Rails and search degrade to empty lists; detail pages and import matching let the error through.
import { cacheLife } from "next/cache";
import * as core from "./anilist-core";
import type { Season } from "./anilist-core";
import type { AiringItem, MediaCard, MediaDetail, SeasonalItem } from "./types";
export { currentSeason, type Season } from "./anilist-core";

const orEmpty = async <T,>(p: Promise<T[]>): Promise<T[]> => {
  try { return await p; } catch (e) { console.warn("AniList:", e instanceof Error ? e.message : e); return []; }
};

async function trendingCached(): Promise<MediaCard[]> {
  "use cache";
  cacheLife("hours");
  return core.trendingAnime();
}
export const trendingAnime = () => orEmpty(trendingCached());

async function popularCached(): Promise<MediaCard[]> {
  "use cache";
  cacheLife("days");
  return core.popularAllTimeAnime();
}
export const popularAllTimeAnime = () => orEmpty(popularCached());

async function airingCached(): Promise<AiringItem[]> {
  "use cache";
  cacheLife("minutes");
  return core.airingSchedule();
}
export const airingSchedule = () => orEmpty(airingCached());

async function searchCached(q: string): Promise<MediaCard[]> {
  "use cache";
  cacheLife("hours");
  return core.searchAnime(q);
}
export const searchAnime = (q: string) => orEmpty(searchCached(q.trim().toLowerCase()));

async function seasonalCached(season: Season, year: number): Promise<SeasonalItem[]> {
  "use cache";
  cacheLife("hours");
  return core.seasonalAnime(season, year);
}
export const seasonalAnime = (season: Season, year: number) => orEmpty(seasonalCached(season, year));

export async function animeDetail(id: string): Promise<MediaDetail | null> {
  "use cache";
  cacheLife("hours");
  return core.animeDetail(id);
}

export async function animeByMalIds(ids: number[]): ReturnType<typeof core.animeByMalIds> {
  "use cache";
  cacheLife("days");
  return core.animeByMalIds(ids);
}
