/* eslint-disable @next/next/no-img-element */
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { seasonalAnime, currentSeason, type Season } from "@/lib/anilist";
import { mediaHref, type SeasonalItem } from "@/lib/types";
import { Countdown } from "@/components/Countdown";
import { SeasonalAdd } from "@/components/SeasonalAdd";

export const metadata: Metadata = { title: "Seasonal anime" };
type Props = { searchParams: Promise<{ season?: string; year?: string }> };

const SEASONS: Season[] = ["WINTER", "SPRING", "SUMMER", "FALL"];
const label = (s: Season) => s[0] + s.slice(1).toLowerCase();

export default function Page({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <Suspense fallback={<div className="skeleton h-[60vh] rounded-xl" />}><Chart searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function Chart({ searchParams }: Props) {
  const sp = await searchParams;
  const cur = currentSeason();
  const season = (SEASONS.includes(sp.season?.toUpperCase() as Season) ? sp.season!.toUpperCase() : cur.season) as Season;
  const year = Number(sp.year) || cur.year;
  const items = await seasonalAnime(season, year);
  const idx = SEASONS.indexOf(season);
  const prev = idx === 0 ? { s: "FALL", y: year - 1 } : { s: SEASONS[idx - 1], y: year };
  const next = idx === 3 ? { s: "WINTER", y: year + 1 } : { s: SEASONS[idx + 1], y: year };
  const groups: [string, SeasonalItem[]][] = [
    ["TV", items.filter((m) => m.format === "TV" || m.format === "TV Short")],
    ["Streaming originals", items.filter((m) => m.format === "ONA")],
    ["Films", items.filter((m) => m.format === "Movie")],
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">{label(season)} {year}</h1>
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Season">
          <Link href={`/seasonal?season=${prev.s.toLowerCase()}&year=${prev.y}`} className="grid h-10 w-10 place-items-center rounded-full bg-surface text-muted hover:text-ink" aria-label="Previous season">←</Link>
          {SEASONS.map((s) => (
            <Link key={s} href={`/seasonal?season=${s.toLowerCase()}&year=${year}`}
              className={`flex h-10 items-center rounded-full px-4 text-[15px] ${s === season ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink"}`}>
              {label(s)}
            </Link>
          ))}
          <Link href={`/seasonal?season=${next.s.toLowerCase()}&year=${next.y}`} className="grid h-10 w-10 place-items-center rounded-full bg-surface text-muted hover:text-ink" aria-label="Next season">→</Link>
        </nav>
      </div>
      <p className="mt-2 text-[15px] text-muted">{items.length} titles, most popular first.</p>

      {groups.filter(([, g]) => g.length).map(([name, g]) => (
        <section key={name} className="mt-8">
          <h2 className="mb-3 border-b border-line pb-2 font-display text-[19px] font-bold">{name} <span className="text-[15px] font-medium text-faint">{g.length}</span></h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {g.map((m) => <SeasonCard key={m.id} m={m} />)}
          </div>
        </section>
      ))}
      {!items.length && <p className="mt-10 text-muted">Nothing announced for this season yet.</p>}
    </>
  );
}

function SeasonCard({ m }: { m: SeasonalItem }) {
  return (
    <article className="flex overflow-hidden rounded-xl bg-surface">
      <Link href={mediaHref(m)} tabIndex={-1} aria-hidden className="relative w-[120px] shrink-0 sm:w-[136px]">
        {m.poster && <img src={m.poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
        {m.nextEpisode && (
          <span className="absolute inset-x-0 bottom-0 bg-black/75 px-2 py-1 text-[12px] font-semibold text-good">
            Ep {m.nextEpisode.episode} · <Countdown at={m.nextEpisode.airingAt} />
          </span>
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col p-3.5">
        <Link href={mediaHref(m)} className="line-clamp-2 font-display text-[16px] font-bold leading-snug hover:text-accent">{m.title}</Link>
        <p className="mt-0.5 text-[13px] text-muted">
          {[m.studio, m.episodes ? `${m.episodes} eps` : null, m.startDate].filter(Boolean).join(" · ")}
          {m.score ? <span className="ml-1.5 font-semibold text-ink">{(m.score / 10).toFixed(1)}</span> : null}
        </p>
        <p className="mt-2 line-clamp-4 text-[14px] leading-relaxed text-ink/75">{m.overview}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <p className="line-clamp-1 text-[13px] text-faint">{m.genres.slice(0, 3).join(", ")}</p>
          <SeasonalAdd m={m} />
        </div>
      </div>
    </article>
  );
}
