"use client";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/useAsync";
import { reviewsForMedia, myLikes } from "@/lib/social";
import { supabaseEnabled } from "@/lib/supabase/config";
import { ReviewCard } from "./Social";

export function CommunityReviews({ mediaKey }: { mediaKey: string }) {
  const me = useAuth((s) => s.user?.id ?? null);
  const ready = useAuth((s) => s.ready);
  const { data } = useAsync(async () => {
    if (!supabaseEnabled || !ready) return null;
    const rows = await reviewsForMedia(mediaKey);
    return { rows, liked: me ? await myLikes(me, rows.map((r) => r.id)) : new Set<string>() };
  }, [mediaKey, me, ready]);
  if (!data?.rows.length) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-1 border-b border-line pb-2 font-display text-[19px] font-bold">Reviews from members</h2>
      <div className="divide-y divide-line">{data.rows.map((r) => <ReviewCard key={r.id} r={r} liked={data.liked.has(r.id)} showPoster={false} />)}</div>
    </section>
  );
}
