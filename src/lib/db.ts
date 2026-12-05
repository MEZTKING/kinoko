// Row shapes in Supabase and conversions to the app's local types.
import type { DiaryEntry, LibraryEntry, Status, UserList } from "./store";
import { mediaKey, type MediaSnap } from "./types";

export interface ProfileRow { id: string; username: string; display_name: string; bio: string; is_private: boolean; created_at: string }
export interface LibraryRow {
  user_id: string; media: MediaSnap; media_key?: string; status: Status; progress: number; rating: number | null;
  liked: boolean; favorite: boolean; rewatches: number; added_at: string; updated_at: string; completed_at: string | null;
}
export interface DiaryRow {
  id: string; user_id: string; media: MediaSnap; media_key?: string; watched_on: string; rating: number | null; liked: boolean;
  rewatch: boolean; review: string; spoiler: boolean; episode: number | null; created_at: string; updated_at?: string;
}
export interface ListRow { id: string; user_id: string; name: string; description: string; ranked: boolean; is_public: boolean; created_at: string; updated_at: string }
export interface ListItemRow { list_id: string; media: MediaSnap; media_key?: string; position: number }

const POSTER = /^https:\/\/(s4\.anilist\.co|image\.tmdb\.org)\//;

/** Only the fields the database accepts, with nothing undefined. */
// Matches the database's valid_media check: known keys only, each with its expected type.
export function cleanMedia(m: MediaSnap): MediaSnap {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v !== 0 ? v : undefined);
  const out: MediaSnap = { kind: m.kind, id: String(m.id), title: (String(m.title ?? "") || "Untitled").slice(0, 300) };
  const year = num(m.year), runtime = num(m.runtime), episodes = num(m.episodes), score = num(m.score);
  if (year) out.year = year;
  if (typeof m.poster === "string" && POSTER.test(m.poster)) out.poster = m.poster;
  if (typeof m.format === "string" && m.format) out.format = m.format.slice(0, 40);
  if (runtime) out.runtime = runtime;
  if (episodes) out.episodes = episodes;
  if (score) out.score = score;
  const genres = Array.isArray(m.genres) ? m.genres.filter((g): g is string => typeof g === "string").slice(0, 12) : [];
  if (genres.length) out.genres = genres;
  return out;
}

export const libToRow = (e: LibraryEntry, user_id: string): Omit<LibraryRow, "media_key"> => ({
  user_id, media: cleanMedia(e.media), status: e.status, progress: Math.max(0, Math.round(e.progress)), rating: e.rating,
  liked: e.liked, favorite: e.favorite, rewatches: e.rewatches, added_at: e.addedAt, updated_at: e.updatedAt, completed_at: e.completedAt ?? null,
});
export const rowToLib = (r: LibraryRow): LibraryEntry => ({
  key: mediaKey(r.media), media: r.media, status: r.status, progress: r.progress, rating: r.rating, liked: r.liked,
  favorite: r.favorite, rewatches: r.rewatches, addedAt: r.added_at, updatedAt: r.updated_at, completedAt: r.completed_at ?? undefined,
});

export const diaryToRow = (d: DiaryEntry, user_id: string): Omit<DiaryRow, "media_key" | "updated_at"> => ({
  id: d.id, user_id, media: cleanMedia(d.media), watched_on: d.date, rating: d.rating, liked: d.liked, rewatch: d.rewatch,
  review: d.review.slice(0, 20000), spoiler: d.spoiler, episode: d.episode ?? null, created_at: d.createdAt,
});
export const rowToDiary = (r: DiaryRow): DiaryEntry => ({
  id: r.id, key: mediaKey(r.media), media: r.media, date: r.watched_on, rating: r.rating, liked: r.liked, rewatch: r.rewatch,
  review: r.review, spoiler: r.spoiler, episode: r.episode ?? undefined, createdAt: r.created_at,
});

export const listToRow = (l: UserList, user_id: string): Omit<ListRow, "is_public"> & { is_public?: boolean } => ({
  id: l.id, user_id, name: l.name.slice(0, 100) || "Untitled list", description: l.description.slice(0, 1000), ranked: l.ranked,
  created_at: l.createdAt, updated_at: l.updatedAt,
});
export const rowToList = (r: ListRow & { list_items?: ListItemRow[] }): UserList => ({
  id: r.id, name: r.name, description: r.description, ranked: r.ranked, createdAt: r.created_at, updatedAt: r.updated_at,
  items: [...(r.list_items ?? [])].sort((a, b) => a.position - b.position).map((i) => i.media),
});
