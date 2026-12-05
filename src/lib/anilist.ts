// Cached wrappers around the shared AniList queries for the web server.
import { cacheLife } from "next/cache";
import * as core from "./anilist-core";
import type { Season } from "./anilist-core";
import type { AiringItem, MediaCard, MediaDetail, SeasonalItem } from "./types";
export { currentSeason, type Season } from "./anilist-core";

export async function trendingAnime(): Promise<MediaCard[]> {
  "use cache";
  cacheLife("hours");
  return core.trendingAnime();
}

export async function popularAllTimeAnime(): Promise<MediaCard[]> {
  "use cache";
  cacheLife("days");
  return core.popularAllTimeAnime();
}

export async function airingSchedule(): Promise<AiringItem[]> {
  "use cache";
  cacheLife("minutes");
  return core.airingSchedule();
}

export async function searchAnime(q: string): Promise<MediaCard[]> {
  "use cache";
  cacheLife("hours");
  return core.searchAnime(q);
}

export async function seasonalAnime(season: Season, year: number): Promise<SeasonalItem[]> {
  "use cache";
  cacheLife("hours");
  return core.seasonalAnime(season, year);
}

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
