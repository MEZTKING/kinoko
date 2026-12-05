"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/useAsync";
import { feed, recentReviews, myLikes, searchMembers, displayName, type ReviewRow } from "@/lib/social";
import { supabaseEnabled } from "@/lib/supabase/config";
import { Empty } from "./Rail";
import { Avatar, NeedsAccounts, ReviewCard } from "./Social";
import { IconSearch } from "./icons";

export function FeedView() {
  const me = useAuth((s) => s.user?.id ?? null);
  const ready = useAuth((s) => s.ready);
  const [tab, setTab] = useState<"following" | "everyone">("following");
  const [more, setMore] = useState<ReviewRow[]>([]);
  const [end, setEnd] = useState(false);
  const { data, loading, error, reload } = useAsync(async () => {
    if (!supabaseEnabled || !ready) return null;
    setMore([]); setEnd(false);
    const rows = tab === "following" && me ? (await feed(me)) : { rows: await recentReviews(30), following: -1 };
    const liked = me ? await myLikes(me, rows.rows.map((r) => r.id)) : new Set<string>();
    return { ...rows, liked };
  }, [me, ready, tab]);

  if (!supabaseEnabled) return <NeedsAccounts />;
  const rows = [...(data?.rows ?? []), ...more];
  const loadMore = async () => {
    if (!me || !rows.length) return;
    const next = await feed(me, rows[rows.length - 1].created_at);
    const liked = await myLikes(me, next.rows.map((r) => r.id));
    liked.forEach((id) => data?.liked.add(id));
    setMore((m) => [...m, ...next.rows]);
    if (next.rows.length < 30) setEnd(true);
  };

  return (
    <div className="mx-auto max-w-[860px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">Feed</h1>
        <div className="flex gap-1.5" role="tablist">
          {(["following", "everyone"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`h-10 rounded-full px-4 text-[15px] ${tab === t ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink"}`}>{t === "following" ? "Following" : "Latest reviews"}</button>
          ))}
        </div>
      </div>
      <div className="mt-4">
        {!ready || loading ? <div className="skeleton mt-4 h-72 rounded-xl" />
          : error ? <Empty title="Couldn't load the feed">{error} <button onClick={reload} className="text-accent">Try again</button></Empty>
          : tab === "following" && !me ? <Empty title="Sign in to see your feed"><Link href="/signin" className="text-accent">Sign in</Link> and follow people to see what they watch.</Empty>
          : tab === "following" && data?.following === 0 ? <Empty title="You're not following anyone yet"><Link href="/members" className="text-accent">Find people to follow</Link>, or switch to Latest reviews.</Empty>
          : !rows.length ? <Empty title="Quiet in here">Nobody you follow has logged anything yet.</Empty>
          : (
            <>
              <div className="divide-y divide-line">{rows.map((r) => <ReviewCard key={r.id} r={r} liked={!!data?.liked.has(r.id)} />)}</div>
              {tab === "following" && !end && rows.length >= 30 && <button onClick={loadMore} className="mt-4 h-11 w-full rounded-lg bg-surface font-medium text-muted hover:text-ink">Load older</button>}
            </>
          )}
      </div>
    </div>
  );
}

export function MembersView() {
  const ready = useAuth((s) => s.ready);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const { data, loading, error } = useAsync(async () => (supabaseEnabled && ready ? searchMembers(term) : []), [term, ready]);
  if (!supabaseEnabled) return <NeedsAccounts />;
  return (
    <div className="mx-auto max-w-[860px] px-4 py-8 sm:px-6">
      <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">Members</h1>
      <form onSubmit={(e) => { e.preventDefault(); setTerm(q); }} className="mt-5 flex max-w-[480px] items-center gap-2 rounded-full border border-line bg-surface px-4" role="search">
        <IconSearch className="text-faint" />
        <input id="member-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @username" className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-faint" />
      </form>
      <p className="mt-3 text-[14px] text-faint">{term ? `Matches for “${term}”` : "Newest members"}</p>
      <ul className="mt-3 divide-y divide-line">
        {loading ? <li className="skeleton h-40 rounded-xl" /> : error ? <li className="py-4 text-bad">{error}</li>
          : !data?.length ? <li className="py-6 text-muted">No one matches that.</li>
          : data.map((m) => (
            <li key={m.id}>
              <Link href={`/u/${m.username}`} className="flex items-center gap-3 py-3 hover:text-accent">
                <Avatar a={m} size={44} />
                <span className="min-w-0">
                  <span className="block font-semibold">{displayName(m)}</span>
                  <span className="block truncate text-[14px] text-faint">@{m.username}{m.bio ? ` · ${m.bio}` : ""}</span>
                </span>
              </Link>
            </li>
          ))}
      </ul>
    </div>
  );
}
