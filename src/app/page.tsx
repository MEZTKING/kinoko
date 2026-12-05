/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Suspense } from "react";
import { trendingAnime, popularAllTimeAnime, airingSchedule } from "@/lib/anilist";
import { trending, topRated, tmdbEnabled } from "@/lib/tmdb";
import type { MediaCard } from "@/lib/types";
import { mediaHref } from "@/lib/types";
import { PosterCard } from "@/components/PosterCard";
import { Section, RailSkeleton } from "@/components/Rail";
import { HomeYou } from "@/components/HomeYou";
import { Countdown, LocalTime } from "@/components/Countdown";

export default function Home() {
  return (
    <>
      <Suspense fallback={<div className="h-[clamp(300px,38vw,440px)]" />}>
        <Hero />
      </Suspense>
      <div className="mx-auto max-w-[1240px] px-4 pt-8 sm:px-6">
        <HomeYou />
        <Section title="Airing soon" href="/seasonal" hrefLabel="This season">
          <Suspense fallback={<RailSkeleton />}><Airing /></Suspense>
        </Section>
        <Section title="Trending anime">
          <Suspense fallback={<RailSkeleton />}><CardRail load={trendingAnime} /></Suspense>
        </Section>
        {tmdbEnabled() ? (
          <>
            <Section title="Films people are watching">
              <Suspense fallback={<RailSkeleton />}><CardRail load={() => trending("movie")} /></Suspense>
            </Section>
            <Section title="Series people are watching">
              <Suspense fallback={<RailSkeleton />}><CardRail load={() => trending("tv")} /></Suspense>
            </Section>
          </>
        ) : (
          <TmdbNotice />
        )}
        <Section title="Highest-rated anime of all time">
          <Suspense fallback={<RailSkeleton />}><CardRail load={popularAllTimeAnime} /></Suspense>
        </Section>
        {tmdbEnabled() && (
          <Section title="Highest-rated films">
            <Suspense fallback={<RailSkeleton />}><CardRail load={() => topRated("movie")} /></Suspense>
          </Section>
        )}
      </div>
    </>
  );
}

async function Hero() {
  const [anime, films] = await Promise.all([trendingAnime(), tmdbEnabled() ? trending("movie") : Promise.resolve([] as MediaCard[])]);
  const wall: MediaCard[] = [];
  for (let i = 0; wall.length < 9 && i < 20; i++) {
    if (films[i]?.poster) wall.push(films[i]);
    if (anime[i]?.poster) wall.push(anime[i]);
  }
  const shown = wall.slice(0, 9);
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_10%,#ff624726,transparent_55%),radial-gradient(ellipse_at_10%_100%,#b98cff1f,transparent_50%)]" />
      <div className="relative mx-auto grid max-w-[1240px] items-center gap-8 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:py-14">
        <div>
          <h1 className="font-display text-[clamp(34px,5vw,54px)] font-extrabold leading-[1.03] tracking-[-0.025em] [text-wrap:balance]">
            Every film, series and anime you watch, in one diary.
          </h1>
          <p className="mt-4 max-w-[46ch] text-[17px] text-muted">
            Log what you watched and when. Rate in half-stars, track episodes as they air, and keep lists worth sharing.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/seasonal" className="flex h-12 items-center rounded-full bg-accent px-6 font-semibold text-accent-ink hover:brightness-110">Browse this season</Link>
            <Link href="/library" className="flex h-12 items-center rounded-full border border-line px-6 font-semibold hover:border-muted">Open your library</Link>
          </div>
        </div>
        <div aria-hidden className="relative h-[clamp(220px,30vw,340px)]">
          {shown.map((m, i) => {
            const mid = (shown.length - 1) / 2;
            const off = i - mid;
            return (
              <Link key={m.kind + m.id} href={mediaHref(m)} tabIndex={-1} aria-hidden
                className="absolute top-1/2 w-[clamp(96px,13vw,150px)] transition-transform duration-300 hover:z-20 hover:!-translate-y-[60%]"
                style={{ left: `${50 + off * 10.5}%`, transform: `translate(-50%, -50%) rotate(${off * 3.2}deg) translateY(${Math.abs(off) * 9}px)`, zIndex: 10 - Math.abs(Math.round(off)) }}>
                <img src={m.poster} alt="" className="aspect-[2/3] w-full rounded-md object-cover shadow-[0_18px_40px_-10px_rgba(0,0,0,.8)] ring-1 ring-white/10" />
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

async function CardRail({ load }: { load: () => Promise<MediaCard[]> }) {
  const items = await load();
  if (!items.length) return <p className="py-6 text-[15px] text-muted">Couldn&apos;t reach the catalogue right now. Try again in a minute.</p>;
  return <div className="rail">{items.map((m) => <PosterCard key={m.kind + m.id} m={m} />)}</div>;
}

async function Airing() {
  const all = await airingSchedule();
  const seen = new Set<string>();
  const items = all.filter((a) => (seen.has(a.media.id) ? false : (seen.add(a.media.id), true))).slice(0, 18);
  if (!items.length) return <p className="py-6 text-[15px] text-muted">Nothing scheduled in the next few days.</p>;
  return (
    <div className="rail" style={{ gridAutoColumns: "clamp(250px,26vw,300px)" }}>
      {items.map((a) => (
        <Link key={a.media.id + a.episode} href={mediaHref(a.media)} className="group flex gap-3 rounded-xl bg-surface p-2.5 hover:bg-raised">
          <img src={a.media.poster} alt="" loading="lazy" className="aspect-[2/3] w-[64px] shrink-0 rounded object-cover" />
          <div className="flex min-w-0 flex-col py-0.5">
            <p className="line-clamp-2 font-medium leading-snug group-hover:text-accent">{a.media.title}</p>
            <p className="mt-auto text-[14px] text-muted">Episode {a.episode}{a.totalEpisodes ? ` of ${a.totalEpisodes}` : ""}</p>
            <p className="text-[14px] font-semibold text-good"><Countdown at={a.airingAt} prefix="in " /></p>
            <p className="text-[13px] text-faint"><LocalTime at={a.airingAt} /></p>
          </div>
        </Link>
      ))}
    </div>
  );
}

function TmdbNotice() {
  return (
    <div className="mt-10 rounded-xl border border-film/30 bg-film/5 p-5 text-[15px]">
      <p className="font-semibold text-film">Films and series aren&apos;t available yet</p>
      <p className="mt-1 text-muted">This Kinoko is running anime-only for now. Everything anime works: search, seasonal charts, progress and your diary.</p>
      {process.env.NODE_ENV !== "production" && (
        <p className="mt-2 text-[14px] text-faint">Developer note: add <code className="text-ink">TMDB_API_KEY</code> to <code className="text-ink">.env.local</code> and restart.</p>
      )}
    </div>
  );
}
