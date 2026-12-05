import { animeDetail } from "./anilist";
import { tmdbDetail } from "./tmdb";
import type { Kind, MediaDetail } from "./types";

export const isKind = (k: string): k is Kind => k === "movie" || k === "tv" || k === "anime";

export async function getDetail(kind: string, id: string): Promise<MediaDetail | null> {
  if (!isKind(kind)) return null;
  return kind === "anime" ? animeDetail(id) : tmdbDetail(kind, id);
}
