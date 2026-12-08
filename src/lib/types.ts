export type Kind = "movie" | "tv" | "anime";

export interface MediaCard {
  kind: Kind;
  id: string;
  title: string;
  year?: number;
  poster?: string;
  /** 0–100 community score */
  score?: number;
  format?: string;
  /** Other names for matching (anime: romaji and synonyms). Not shown. */
  altTitles?: string[];
}

export interface Person {
  name: string;
  role?: string;
  image?: string;
}

export interface MediaDetail extends MediaCard {
  altTitle?: string;
  backdrop?: string;
  overview: string;
  genres: string[];
  /** minutes per movie or per episode */
  runtime?: number;
  episodes?: number;
  /** Episode counts per season (TV), season 1 first. Specials are left out. */
  seasons?: { number: number; episodes: number; name?: string }[];
  status?: string;
  creators: Person[];
  studio?: string;
  cast: Person[];
  nextEpisode?: { episode: number; airingAt: number };
  season?: string;
  trailer?: string;
  recommendations: MediaCard[];
  externalUrl?: string;
  externalLabel?: string;
  tagline?: string;
}

/** Snapshot stored with library / diary / list entries so they render offline. */
export interface MediaSnap extends MediaCard {
  runtime?: number;
  episodes?: number;
  /** Episodes in each season, season 1 first (TV only). */
  seasons?: number[];
  genres?: string[];
}

export interface AiringItem {
  media: MediaCard;
  episode: number;
  airingAt: number;
  totalEpisodes?: number;
}

export interface SeasonalItem extends MediaCard {
  overview: string;
  genres: string[];
  studio?: string;
  episodes?: number;
  nextEpisode?: { episode: number; airingAt: number };
  startDate?: string;
}

export const KIND_LABEL: Record<Kind, string> = { movie: "Film", tv: "Series", anime: "Anime" };

export const mediaKey = (m: { kind: Kind; id: string }) => `${m.kind}:${m.id}`;
export const mediaHref = (m: { kind: Kind; id: string }) => `/title/${m.kind}/${m.id}`;
