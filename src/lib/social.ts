"use client";
import { getSupabase } from "./supabase/client";
import { cleanMedia, type DiaryRow, type ListItemRow, type ListRow, type ProfileRow, type LibraryRow } from "./db";

// Other people's rows are rendered as-is, so normalise their media snapshots defensively (the database checks them too).
const safeReviews = (rows: ReviewRow[]) => rows.map((r) => ({ ...r, media: cleanMedia(r.media) }));

export type Author = Pick<ProfileRow, "id" | "username" | "display_name">;
export type ReviewRow = DiaryRow & {
  profiles: Author | null;
  review_likes: { count: number }[];
  review_comments: { count: number }[];
};
export type CommentRow = { id: string; diary_id: string; user_id: string; body: string; created_at: string; profiles: Author | null };

const REVIEW = "*, profiles(id, username, display_name), review_likes(count), review_comments(count)";
const sb = () => {
  const c = getSupabase();
  if (!c) throw new Error("Accounts aren't set up");
  return c;
};
const unwrap = <T,>({ data, error }: { data: T | null; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data as T;
};

export const likeCount = (r: ReviewRow) => r.review_likes?.[0]?.count ?? 0;
export const commentCount = (r: ReviewRow) => r.review_comments?.[0]?.count ?? 0;
export const displayName = (a?: Pick<ProfileRow, "username" | "display_name"> | null) => (a ? a.display_name || a.username : "Someone");

export async function profileByUsername(username: string) {
  return unwrap(await sb().from("profiles").select("*").eq("username", username.toLowerCase()).maybeSingle()) as ProfileRow | null;
}

export async function profileSummary(id: string, me: string | null) {
  const c = sb();
  const [followers, following, logged, isFollowing] = await Promise.all([
    c.from("follows").select("*", { count: "exact", head: true }).eq("followee_id", id),
    c.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", id),
    c.from("diary_entries").select("*", { count: "exact", head: true }).eq("user_id", id),
    me && me !== id ? c.from("follows").select("followee_id").eq("follower_id", me).eq("followee_id", id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return { followers: followers.count ?? 0, following: following.count ?? 0, logged: logged.count ?? 0, isFollowing: !!isFollowing.data };
}

export async function setFollow(followee: string, on: boolean) {
  const c = sb();
  const r = on ? await c.from("follows").insert({ followee_id: followee }) : await c.from("follows").delete().eq("followee_id", followee).eq("follower_id", (await c.auth.getUser()).data.user?.id ?? "");
  if (r.error && r.error.code !== "23505") throw new Error(r.error.message);
}

export async function userReviews(userId: string, limit = 20) {
  return safeReviews(unwrap(await sb().from("diary_entries").select(REVIEW).eq("user_id", userId).order("watched_on", { ascending: false }).order("created_at", { ascending: false }).limit(limit)) as ReviewRow[]);
}
export async function userFavorites(userId: string) {
  const rows = unwrap(await sb().from("library_entries").select("*").eq("user_id", userId).eq("favorite", true).limit(4)) as LibraryRow[];
  return rows.map((r) => ({ ...r, media: cleanMedia(r.media) }));
}
export async function userLists(userId: string) {
  const rows = unwrap(await sb().from("lists").select("*, list_items(media, position)").eq("user_id", userId).order("updated_at", { ascending: false }).limit(12)) as (ListRow & { list_items: ListItemRow[] })[];
  return rows.map((l) => ({ ...l, list_items: l.list_items.map((i) => ({ ...i, media: cleanMedia(i.media) })) }));
}
export async function listById(id: string) {
  const l = unwrap(await sb().from("lists").select("*, list_items(*), profiles(id, username, display_name)").eq("id", id).maybeSingle()) as (ListRow & { list_items: ListItemRow[]; profiles: Author | null }) | null;
  return l && { ...l, list_items: l.list_items.map((i) => ({ ...i, media: cleanMedia(i.media) })) };
}

/** Recent diary entries from people you follow. */
export async function feed(me: string, before?: string) {
  const c = sb();
  const ids = (unwrap(await c.from("follows").select("followee_id").eq("follower_id", me)) as { followee_id: string }[]).map((f) => f.followee_id);
  if (!ids.length) return { rows: [] as ReviewRow[], following: 0 };
  let q = c.from("diary_entries").select(REVIEW).in("user_id", ids.slice(0, 500)).order("created_at", { ascending: false }).limit(30);
  if (before) q = q.lt("created_at", before);
  return { rows: safeReviews(unwrap(await q) as ReviewRow[]), following: ids.length };
}

/** Everyone's latest reviews (non-empty review text). */
export async function recentReviews(limit = 20) {
  return safeReviews(unwrap(await sb().from("diary_entries").select(REVIEW).neq("review", "").order("created_at", { ascending: false }).limit(limit)) as ReviewRow[]);
}
export async function reviewsForMedia(mediaKey: string, limit = 12) {
  return safeReviews(unwrap(await sb().from("diary_entries").select(REVIEW).eq("media_key", mediaKey).neq("review", "").order("created_at", { ascending: false }).limit(limit)) as ReviewRow[]);
}
export async function reviewById(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const row = unwrap(await sb().from("diary_entries").select(REVIEW).eq("id", id).maybeSingle()) as ReviewRow | null;
  return row && safeReviews([row])[0];
}

export async function myLikes(me: string, diaryIds: string[]) {
  if (!diaryIds.length) return new Set<string>();
  const rows = unwrap(await sb().from("review_likes").select("diary_id").eq("user_id", me).in("diary_id", diaryIds)) as { diary_id: string }[];
  return new Set(rows.map((r) => r.diary_id));
}
export async function setLike(diaryId: string, on: boolean, me: string) {
  const c = sb();
  const r = on ? await c.from("review_likes").insert({ diary_id: diaryId }) : await c.from("review_likes").delete().eq("diary_id", diaryId).eq("user_id", me);
  if (r.error && r.error.code !== "23505") throw new Error(r.error.message);
}

export async function comments(diaryId: string) {
  return unwrap(await sb().from("review_comments").select("*, profiles(id, username, display_name)").eq("diary_id", diaryId).order("created_at").limit(500)) as CommentRow[];
}
export async function addComment(diaryId: string, body: string) {
  return unwrap(await sb().from("review_comments").insert({ diary_id: diaryId, body: body.trim().slice(0, 2000) }).select("*, profiles(id, username, display_name)").single()) as CommentRow;
}
export async function deleteComment(id: string) {
  unwrap(await sb().from("review_comments").delete().eq("id", id).select("id"));
}

/** Search people by username or display name. Input is reduced to safe characters for the filter syntax. */
export async function searchMembers(q: string) {
  const term = q.toLowerCase().replace(/[^a-z0-9_ ]/g, "").trim().slice(0, 30);
  const c = sb().from("profiles").select("id, username, display_name, bio, created_at");
  const res = term ? await c.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).limit(30) : await c.order("created_at", { ascending: false }).limit(30);
  return unwrap(res) as Pick<ProfileRow, "id" | "username" | "display_name" | "bio" | "created_at">[];
}
