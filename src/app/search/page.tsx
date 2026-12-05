import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { searchAnime } from "@/lib/anilist";
import { searchTmdb, tmdbEnabled } from "@/lib/tmdb";
import type { Kind, MediaCard } from "@/lib/types";
import { PosterCard } from "@/components/PosterCard";
import { Empty } from "@/components/Rail";

export const metadata: Metadata = { title: "Search" };
type Props = { searchParams: Promise<{ q?: string; type?: string }> };

export default function Page({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <Suspense fallback={<GridSkeleton />}><Results searchParams={searchParams} /></Suspense>
    </div>
  );
}

const TABS: { key: "all" | Kind; label: string }[] = [
  { key: "all", label: "All" }, { key: "anime", label: "Anime" }, { key: "movie", label: "Films" }, { key: "tv", label: "Series" },
];

/** Interleave sources so the best match from each shows near the top. */
function blend(a: MediaCard[], b: MediaCard[]) {
  const out: MediaCard[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}

async function Results({ searchParams }: Props) {
  const { q = "", type = "all" } = await searchParams;
  const query = q.trim();
  if (!query) return <Empty title="Search films, series and anime">Type a title in the search box at the top.</Empty>;
  const [anime, other] = await Promise.all([searchAnime(query), tmdbEnabled() ? searchTmdb(query) : Promise.resolve([])]);
  const all = blend(other, anime);
  const counts = { all: all.length, anime: anime.length, movie: other.filter((m) => m.kind === "movie").length, tv: other.filter((m) => m.kind === "tv").length };
  const shown = type === "all" ? all : all.filter((m) => m.kind === type);
  return (
    <>
      <h1 className="font-display text-[clamp(28px,4vw,40px)] font-extrabold leading-tight tracking-[-0.02em]">
        Results for “{query}”
      </h1>
      <nav className="mt-4 flex flex-wrap gap-2 border-b border-line pb-3" aria-label="Filter by type">
        {TABS.map((t) => (
          <Link key={t.key} href={`/search?q=${encodeURIComponent(query)}${t.key === "all" ? "" : `&type=${t.key}`}`}
            className={`flex h-10 items-center gap-2 rounded-full px-4 text-[15px] ${type === t.key ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink"}`}>
            {t.label} <span className="text-[13px] tabular-nums opacity-70">{counts[t.key]}</span>
          </Link>
        ))}
      </nav>
      {!tmdbEnabled() && <p className="mt-3 text-[14px] text-faint">Films and series need a TMDB key, so only anime is searched.</p>}
      {shown.length ? (
        <div className="poster-grid mt-6">{shown.map((m) => <PosterCard key={m.kind + m.id} m={m} />)}</div>
      ) : (
        <div className="mt-6"><Empty title="No matches">Try a shorter title or the original-language name.</Empty></div>
      )}
    </>
  );
}

function GridSkeleton() {
  return (
    <div className="poster-grid mt-16">
      {Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton aspect-[2/3] rounded-md" />)}
    </div>
  );
}
