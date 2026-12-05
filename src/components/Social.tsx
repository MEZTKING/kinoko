"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { setFollow, setLike, likeCount, commentCount, displayName, type ReviewRow, type Author } from "@/lib/social";
import { stars } from "@/lib/store";
import { mediaHref } from "@/lib/types";
import { supabaseEnabled } from "@/lib/supabase/config";
import { Poster, KindTag } from "./Poster";
import { Empty } from "./Rail";
import { IconHeart, IconRepeat, IconText } from "./icons";
import { ReviewBody, fmtDate } from "./MyEntries";
import type { DiaryEntry } from "@/lib/store";

const HUES = ["#ff6247", "#b98cff", "#5cb8ff", "#f6b93b", "#4fd18b", "#ff7eb6"];
export function Avatar({ a, size = 36 }: { a: Pick<Author, "username" | "display_name"> | null; size?: number }) {
  const name = displayName(a);
  let h = 0;
  for (const c of a?.username ?? "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-display font-extrabold text-[#14100e]"
      style={{ width: size, height: size, fontSize: size * 0.44, background: HUES[h % HUES.length] }} aria-hidden>
      {name[0]?.toUpperCase()}
    </span>
  );
}

export function NeedsAccounts() {
  return (
    <div className="mx-auto max-w-[720px] px-4 py-16">
      <Empty title="Accounts aren't set up">Following people and sharing reviews needs a Supabase project. See the README for the two settings to add.</Empty>
    </div>
  );
}

export function RelTime({ iso }: { iso: string }) {
  const [s, setS] = useState("");
  useEffect(() => {
    const sec = (Date.now() - Date.parse(iso)) / 1000;
    setS(sec < 60 ? "just now" : sec < 3600 ? `${Math.floor(sec / 60)}m ago` : sec < 86400 ? `${Math.floor(sec / 3600)}h ago` : sec < 7 * 86400 ? `${Math.floor(sec / 86400)}d ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }));
  }, [iso]);
  return <time dateTime={iso} className="whitespace-nowrap">{s}</time>;
}

export function LikeButton({ id, count, liked: initial, onSignedOut }: { id: string; count: number; liked: boolean; onSignedOut?: () => void }) {
  const user = useAuth((s) => s.user);
  const [liked, setLiked] = useState(initial);
  const [n, setN] = useState(count);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setLiked(initial); setN(count); }, [initial, count]);
  const toggle = async () => {
    if (!user) return onSignedOut?.();
    if (busy) return;
    setBusy(true);
    const next = !liked;
    setLiked(next); setN((x) => x + (next ? 1 : -1));
    try { await setLike(id, next, user.id); } catch { setLiked(!next); setN((x) => x + (next ? -1 : 1)); }
    setBusy(false);
  };
  return (
    <button onClick={toggle} aria-pressed={liked} aria-label={liked ? "Unlike review" : "Like review"}
      className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[14px] tabular-nums ${liked ? "text-accent" : "text-muted hover:text-ink"}`}>
      <IconHeart size={16} filled={liked} /> {n}
    </button>
  );
}

export function FollowButton({ id, initial, onChange }: { id: string; initial: boolean; onChange?: (on: boolean) => void }) {
  const user = useAuth((s) => s.user);
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setOn(initial), [initial]);
  if (!user) return <Link href="/signin" className="flex h-11 items-center rounded-full bg-accent px-5 font-semibold text-accent-ink">Sign in to follow</Link>;
  if (user.id === id) return <Link href="/profile" className="flex h-11 items-center rounded-full border border-line px-5 font-semibold">Edit profile</Link>;
  return (
    <button disabled={busy} aria-pressed={on}
      onClick={async () => { setBusy(true); try { await setFollow(id, !on); setOn(!on); onChange?.(!on); } finally { setBusy(false); } }}
      className={`h-11 rounded-full px-5 font-semibold disabled:opacity-60 ${on ? "border border-line text-ink hover:border-bad hover:text-bad" : "bg-accent text-accent-ink hover:brightness-110"}`}>
      {on ? "Following" : "Follow"}
    </button>
  );
}

const toEntry = (r: ReviewRow): DiaryEntry => ({
  id: r.id, key: `${r.media.kind}:${r.media.id}`, media: r.media, date: r.watched_on, rating: r.rating, liked: r.liked,
  rewatch: r.rewatch, review: r.review, spoiler: r.spoiler, episode: r.episode ?? undefined, createdAt: r.created_at,
});

/** One diary entry by someone, with its review, likes and comment count. */
export function ReviewCard({ r, liked, showAuthor = true, showPoster = true }: { r: ReviewRow; liked: boolean; showAuthor?: boolean; showPoster?: boolean }) {
  const [hint, setHint] = useState(false);
  const author = r.profiles;
  return (
    <article className={`grid gap-4 py-5 ${showPoster ? "grid-cols-[64px_minmax(0,1fr)] sm:grid-cols-[80px_minmax(0,1fr)]" : ""}`}>
      {showPoster && <Link href={mediaHref(r.media)} aria-label={r.media.title}><Poster src={r.media.poster} title={r.media.title} kind={r.media.kind} /></Link>}
      <div>
        {showAuthor && author && (
          <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
            <Link href={`/u/${author.username}`} className="flex items-center gap-2 font-semibold text-ink hover:text-accent"><Avatar a={author} size={24} />{displayName(author)}</Link>
            <span>{r.rewatch ? "rewatched" : r.review ? "reviewed" : "watched"}</span>
            <span className="text-faint">· <RelTime iso={r.created_at} /></span>
          </p>
        )}
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <Link href={mediaHref(r.media)} className="font-display text-[18px] font-bold leading-snug hover:text-accent">{r.media.title}</Link>
          <span className="text-[14px] text-faint">{r.media.year}</span>
          <KindTag kind={r.media.kind} format={r.media.format} />
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[14px] text-muted">
          {r.rating != null && <span className="text-[16px] text-accent">{stars(r.rating)}</span>}
          {r.liked && <IconHeart size={14} filled className="text-accent" />}
          {r.rewatch && <IconRepeat size={14} />}
          <span>Watched {fmtDate(r.watched_on)}</span>
          {r.episode && <span>· to ep. {r.episode}</span>}
        </p>
        <ReviewBody e={toEntry(r)} />
        <div className="-ml-2.5 mt-2 flex items-center gap-1">
          <LikeButton id={r.id} count={likeCount(r)} liked={liked} onSignedOut={() => setHint(true)} />
          <Link href={`/review/${r.id}`} className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[14px] tabular-nums text-muted hover:text-ink" aria-label={`${commentCount(r)} comments`}>
            <IconText size={16} /> {commentCount(r)}
          </Link>
          {hint && <Link href="/signin" className="text-[14px] text-accent">Sign in to like reviews</Link>}
        </div>
      </div>
    </article>
  );
}

export const socialOn = supabaseEnabled;
