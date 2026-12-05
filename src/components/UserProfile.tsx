"use client";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/useAsync";
import { profileByUsername, profileSummary, userReviews, userFavorites, userLists, myLikes, listById, displayName } from "@/lib/social";
import { supabaseEnabled } from "@/lib/supabase/config";
import { mediaHref } from "@/lib/types";
import { Poster } from "./Poster";
import { PosterCard } from "./PosterCard";
import { Section, Empty } from "./Rail";
import { Avatar, FollowButton, NeedsAccounts, ReviewCard } from "./Social";

export function UserProfile({ username }: { username: string }) {
  const me = useAuth((s) => s.user?.id ?? null);
  const ready = useAuth((s) => s.ready);
  const { data, loading, error, reload } = useAsync(async () => {
    if (!supabaseEnabled || !ready) return null;
    const p = await profileByUsername(username);
    if (!p) return { p: null } as const;
    const [summary, reviews, favs, lists] = await Promise.all([profileSummary(p.id, me), userReviews(p.id, 12), userFavorites(p.id), userLists(p.id)]);
    const liked = me ? await myLikes(me, reviews.map((r) => r.id)) : new Set<string>();
    return { p, summary, reviews, favs, lists, liked } as const;
  }, [username, me, ready]);

  if (!supabaseEnabled) return <NeedsAccounts />;
  if (loading || !ready || !data) return <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6"><div className="skeleton h-[420px] rounded-xl" /></div>;
  if (error) return <div className="mx-auto max-w-[720px] px-4 py-16"><Empty title="Couldn't load this profile">{error} <button onClick={reload} className="text-accent">Try again</button></Empty></div>;
  if (!data.p) return <div className="mx-auto max-w-[720px] px-4 py-16"><Empty title="No one here">There's no member called @{username}. <Link href="/members" className="text-accent">Find people</Link></Empty></div>;
  const { p, summary, reviews, favs, lists, liked } = data;
  const hidden = p.is_private && p.id !== me;

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center gap-5">
        <Avatar a={p} size={84} />
        <div className="min-w-[200px] flex-1">
          <h1 className="font-display text-[clamp(28px,4vw,42px)] font-extrabold leading-tight tracking-[-0.02em]">{displayName(p)}</h1>
          <p className="text-[15px] text-faint">@{p.username}{p.is_private && " · Private"}</p>
          {p.bio && <p className="mt-1 max-w-[60ch] text-muted">{p.bio}</p>}
        </div>
        <FollowButton id={p.id} initial={summary.isFollowing} onChange={() => reload()} />
      </header>
      <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2 border-y border-line py-3">
        {[["Logged", summary.logged], ["Followers", summary.followers], ["Following", summary.following], ["Lists", lists.length]].map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2"><dd className="font-display text-[22px] font-extrabold tabular-nums">{v}</dd><dt className="text-[14px] text-muted">{k}</dt></div>
        ))}
      </dl>

      {hidden ? (
        <div className="mt-8"><Empty title="This profile is private">@{p.username} keeps their diary, library and lists to themselves.</Empty></div>
      ) : (
        <>
          {favs.length > 0 && (
            <Section title="Top four">
              <div className="grid grid-cols-4 gap-3 sm:max-w-[720px]">
                {favs.map((f) => <Link key={f.media_key} href={mediaHref(f.media)} aria-label={f.media.title}><Poster src={f.media.poster} title={f.media.title} kind={f.media.kind} /></Link>)}
              </div>
            </Section>
          )}
          <Section title="Recent activity">
            {reviews.length ? <div className="divide-y divide-line">{reviews.map((r) => <ReviewCard key={r.id} r={r} liked={liked.has(r.id)} showAuthor={false} />)}</div>
              : <p className="text-muted">Nothing logged yet.</p>}
          </Section>
          {lists.length > 0 && (
            <Section title="Lists">
              <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                {lists.map((l) => {
                  const items = [...l.list_items].sort((a, b) => a.position - b.position).slice(0, 5);
                  return (
                    <Link key={l.id} href={`/l/${l.id}`} className="group">
                      <div className="flex">
                        {items.map((i, n) => <div key={n} className="w-[76px] shrink-0 shadow-[6px_0_14px_-4px_rgba(0,0,0,.8)]" style={{ marginLeft: n ? -28 : 0, zIndex: 5 - n }}><Poster src={i.media.poster} title={i.media.title} kind={i.media.kind} /></div>)}
                        {!items.length && <div className="aspect-[2/3] w-[76px] rounded bg-raised" />}
                      </div>
                      <p className="mt-2 font-display text-[17px] font-bold group-hover:text-accent">{l.name}</p>
                      <p className="text-[14px] text-faint">{l.list_items.length} title{l.list_items.length === 1 ? "" : "s"}</p>
                    </Link>
                  );
                })}
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  );
}

export function PublicList({ id }: { id: string }) {
  const ready = useAuth((s) => s.ready);
  const { data, loading, error } = useAsync(async () => (supabaseEnabled && ready && /^[0-9a-f-]{36}$/i.test(id) ? listById(id) : null), [id, ready]);
  if (!supabaseEnabled) return <NeedsAccounts />;
  if (loading || !ready) return <div className="mx-auto max-w-[1240px] px-4 py-8"><div className="skeleton h-64 rounded-xl" /></div>;
  if (error || !data) return <div className="mx-auto max-w-[720px] px-4 py-16"><Empty title="List not found">It may be private or deleted.</Empty></div>;
  const items = [...data.list_items].sort((a, b) => a.position - b.position);
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      {data.profiles && <Link href={`/u/${data.profiles.username}`} className="flex items-center gap-2 text-[15px] text-muted hover:text-ink"><Avatar a={data.profiles} size={26} /> {displayName(data.profiles)}</Link>}
      <h1 className="mt-2 font-display text-[clamp(30px,4.2vw,44px)] font-extrabold leading-tight tracking-[-0.02em]">{data.name}</h1>
      <p className="text-[14px] text-faint">{items.length} title{items.length === 1 ? "" : "s"}{data.ranked ? " · ranked" : ""}</p>
      {data.description && <p className="mt-2 max-w-[65ch] text-[17px] text-muted">{data.description}</p>}
      <ol className="poster-grid mt-8">
        {items.map((i, n) => (
          <li key={i.media_key ?? n} className="relative">
            {data.ranked && <span className="absolute -left-1 -top-2 z-10 grid h-8 min-w-8 place-items-center rounded-full bg-accent px-1.5 font-display text-[15px] font-extrabold text-accent-ink">{n + 1}</span>}
            <PosterCard m={i.media} />
          </li>
        ))}
      </ol>
    </div>
  );
}
