"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/useAsync";
import { reviewById, comments as loadComments, addComment, deleteComment, myLikes, displayName, type CommentRow } from "@/lib/social";
import { supabaseEnabled } from "@/lib/supabase/config";
import { Empty } from "./Rail";
import { Avatar, NeedsAccounts, ReviewCard, RelTime } from "./Social";

export function ReviewPage({ id }: { id: string }) {
  const me = useAuth((s) => s.user?.id ?? null);
  const ready = useAuth((s) => s.ready);
  const { data, loading, error, setData } = useAsync(async () => {
    if (!supabaseEnabled || !ready) return null;
    const r = await reviewById(id);
    if (!r) return { r: null } as const;
    const [cs, liked] = await Promise.all([loadComments(id), me ? myLikes(me, [id]) : Promise.resolve(new Set<string>())]);
    return { r, cs, liked: liked.has(id) } as const;
  }, [id, me, ready]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (!supabaseEnabled) return <NeedsAccounts />;
  if (loading || !ready || !data) return <div className="mx-auto max-w-[860px] px-4 py-8"><div className="skeleton h-72 rounded-xl" /></div>;
  if (error || !data.r) return <div className="mx-auto max-w-[720px] px-4 py-16"><Empty title="Review not found">It may be private or deleted.</Empty></div>;
  const { r, cs, liked } = data;
  const setComments = (next: CommentRow[]) => setData({ r, cs: next, liked });

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true); setErr("");
    try { setComments([...cs, await addComment(id, body)]); setBody(""); }
    catch (x) { setErr(x instanceof Error ? x.message : "Couldn't post that."); }
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-[860px] px-4 py-8 sm:px-6">
      <ReviewCard r={{ ...r, review_comments: [{ count: cs.length }] }} liked={liked} />
      <section className="border-t border-line pt-5">
        <h2 className="font-display text-[19px] font-bold">{cs.length} comment{cs.length === 1 ? "" : "s"}</h2>
        <ul className="mt-3 divide-y divide-line">
          {cs.map((c) => (
            <li key={c.id} className="flex gap-3 py-3">
              <Avatar a={c.profiles} size={32} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[14px]">
                  {c.profiles && <Link href={`/u/${c.profiles.username}`} className="font-semibold hover:text-accent">{displayName(c.profiles)}</Link>}
                  <span className="text-faint"><RelTime iso={c.created_at} /></span>
                  {me && (me === c.user_id || me === r.user_id) && (
                    <button onClick={async () => { await deleteComment(c.id).catch(() => {}); setComments(cs.filter((x) => x.id !== c.id)); }}
                      className="ml-auto text-[13px] text-faint hover:text-bad">Delete</button>
                  )}
                </p>
                <p className="prose-review mt-0.5 text-[16px]">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
        {me ? (
          <form onSubmit={post} className="mt-3 grid gap-2">
            <label htmlFor="comment-body" className="sr-only">Add a comment</label>
            <textarea id="comment-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={3} placeholder="Add a comment"
              className="rounded-lg border border-line bg-surface px-3 py-2 text-[16px] placeholder:text-faint" />
            {err && <p className="text-[15px] text-bad" role="alert">{err}</p>}
            <button disabled={busy || !body.trim()} className="h-11 justify-self-end rounded-lg bg-accent px-5 font-semibold text-accent-ink disabled:opacity-50">{busy ? "Posting…" : "Post comment"}</button>
          </form>
        ) : <p className="mt-3 text-muted"><Link href="/signin" className="text-accent">Sign in</Link> to comment.</p>}
      </section>
    </div>
  );
}
