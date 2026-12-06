/* eslint-disable @next/next/no-img-element */
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getDetail } from "@/lib/media";
import { tmdbEnabled } from "@/lib/tmdb";
import { KIND_LABEL, mediaKey } from "@/lib/types";
import { Poster, KindTag } from "@/components/Poster";
import { PosterCard } from "@/components/PosterCard";
import { TitleActions } from "@/components/TitleActions";
import { MyEntries } from "@/components/MyEntries";
import { EpisodeTracker } from "@/components/EpisodeTracker";
import { CommunityReviews } from "@/components/CommunityReviews";
import { Countdown, LocalTime } from "@/components/Countdown";
import { Section, Empty } from "@/components/Rail";
import { IconExternal, IconPlay } from "@/components/icons";

type Props = { params: Promise<{ kind: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind, id } = await params;
  const m = await getDetail(kind, id);
  return { title: m ? `${m.title}${m.year ? ` (${m.year})` : ""}` : "Not found", description: m?.overview.slice(0, 160) };
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<TitleSkeleton />}>
      <Title params={params} />
    </Suspense>
  );
}

async function Title({ params }: Props) {
  const { kind, id } = await params;
  if (kind !== "anime" && !tmdbEnabled()) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16">
        <Empty title="Film and series data isn't switched on">
          Add a free TMDB key as <code className="text-ink">TMDB_API_KEY</code> in <code className="text-ink">.env.local</code> and restart the server.
        </Empty>
      </div>
    );
  }
  const m = await getDetail(kind, id);
  if (!m) notFound();

  const facts: [string, string | undefined][] = [
    ["Format", m.format],
    [m.kind === "movie" ? "Runtime" : "Episodes", m.kind === "movie" ? (m.runtime ? `${Math.floor(m.runtime / 60)}h ${m.runtime % 60}m` : undefined) : m.episodes ? String(m.episodes) : m.status === "releasing" || m.status === "returning series" ? "Ongoing" : undefined],
    ...(m.kind !== "movie" ? ([["Episode length", m.runtime ? `${m.runtime} min` : undefined]] as [string, string | undefined][]) : []),
    ["Status", m.status ? m.status[0].toUpperCase() + m.status.slice(1) : undefined],
    [m.kind === "anime" ? "Season" : m.kind === "tv" ? "Seasons" : "Released", m.season ?? (m.year ? String(m.year) : undefined)],
    [m.kind === "tv" ? "Network" : "Studio", m.studio],
  ];

  return (
    <article className="fade-in">
      <div className="relative h-[clamp(180px,34vw,440px)] overflow-hidden">
        {m.backdrop ? (
          <img src={m.backdrop} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_25%]" />
        ) : m.poster ? (
          <img src={m.poster} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-bg/10" />
        <div className="absolute inset-0 bg-gradient-to-r from-bg/70 via-transparent to-bg/70" />
      </div>

      <div className="relative mx-auto -mt-[clamp(80px,12vw,180px)] grid max-w-[1240px] grid-cols-1 gap-x-8 gap-y-6 px-4 sm:px-6 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[230px_minmax(0,1fr)_300px]">
        <aside className="mx-auto w-[min(200px,52vw)] md:mx-0 md:w-auto">
          <div className="md:sticky md:top-24">
            <Poster src={m.poster} title={m.title} kind={m.kind} eager className="shadow-2xl shadow-black/60" />
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-surface py-2">
                <p className="font-display text-[22px] font-bold tabular-nums">{m.score ? (m.score / 10).toFixed(1) : "–"}</p>
                <p className="text-[12px] text-faint">{m.kind === "anime" ? "AniList" : "TMDB"} score</p>
              </div>
              {m.externalUrl ? (
                <a href={m.externalUrl} target="_blank" rel="noreferrer" className="flex flex-col items-center justify-center gap-0.5 rounded-lg bg-surface py-2 text-[13px] text-muted hover:text-ink">
                  <IconExternal size={17} /> {m.externalLabel}
                </a>
              ) : <div />}
            </div>
          </div>
        </aside>

        <div className="md:pt-[clamp(70px,10vw,150px)]">
          <p className="flex flex-wrap gap-x-2 text-[14px]"><KindTag kind={m.kind} format={m.format} /> <span className="text-faint">{KIND_LABEL[m.kind]} · {m.year ?? "TBA"}</span></p>
          <h1 className="mt-1 font-display text-[clamp(30px,4.6vw,50px)] font-extrabold leading-[1.04] tracking-[-0.02em] [text-wrap:balance]">{m.title}</h1>
          {m.altTitle && <p className="mt-1 text-[16px] text-muted">{m.altTitle}</p>}
          {m.creators.length > 0 && (
            <p className="mt-3 text-[16px] text-muted">
              {m.creators.map((c, i) => (<span key={c.name}>{i > 0 && ", "}<span className="text-ink">{c.name}</span></span>))}
              <span className="text-faint"> · {[...new Set(m.creators.map((c) => c.role?.replace(/\s*\(.*\)/, "")))].join(" / ")}</span>
            </p>
          )}

          {m.nextEpisode && m.nextEpisode.airingAt * 1000 > Date.now() - 864e5 && (
            <div className="mt-5 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-good/40 bg-good/10 px-3.5 py-2 text-[15px]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-good" />
              <span>Episode {m.nextEpisode.episode} in <b><Countdown at={m.nextEpisode.airingAt} /></b></span>
              <span className="text-muted"><LocalTime at={m.nextEpisode.airingAt} /></span>
            </div>
          )}

          {/* On small screens the actions come right after the title, not after the synopsis and cast. */}
          <div className="mt-6 lg:hidden"><TitleActions media={m} /></div>

          {m.tagline && <p className="mt-6 font-display text-[15px] font-semibold uppercase tracking-wide text-muted">{m.tagline}</p>}
          <div className="prose-review mt-3 max-w-[68ch] text-[17px] leading-[1.65] text-ink/90">{m.overview || "No synopsis yet."}</div>

          <div className="mt-5 flex flex-wrap gap-2">
            {m.genres.map((g) => (
              <span key={g} className="rounded-full border border-line px-3 py-1 text-[14px] text-muted">{g}</span>
            ))}
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-5 sm:grid-cols-3">
            {facts.filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><dt className="text-[13px] text-faint">{k}</dt><dd className="text-[15px]">{v}</dd></div>
            ))}
          </dl>

          {m.trailer && (
            <a href={`https://www.youtube.com/watch?v=${m.trailer}`} target="_blank" rel="noreferrer"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-raised px-4 text-[15px] font-medium hover:bg-line">
              <IconPlay size={16} className="text-accent" /> Watch trailer
            </a>
          )}


          <EpisodeTracker media={m} />
          <MyEntries mediaKey={mediaKey(m)} />
          <CommunityReviews mediaKey={mediaKey(m)} />

          {m.cast.length > 0 && (
            <Section title={m.kind === "anime" ? "Characters" : "Cast"}>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                {m.cast.map((c) => (
                  <div key={c.name + c.role} className="flex items-center gap-3 rounded-lg bg-surface p-2">
                    {c.image ? <img src={c.image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                      : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-raised font-display font-bold text-muted">{c.name[0]}</div>}
                    <div className="leading-tight">
                      <p className="line-clamp-2 text-[14px] font-medium">{c.name}</p>
                      {c.role && <p className="mt-0.5 line-clamp-2 text-[13px] text-faint">{c.role}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>

        <div className="hidden lg:block lg:pt-[clamp(70px,10vw,150px)]">
          <div className="sticky top-24"><TitleActions media={m} /></div>
        </div>
      </div>

      {m.recommendations.length > 0 && (
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
          <Section title="If you liked this">
            <div className="rail">{m.recommendations.map((r) => <PosterCard key={r.id} m={r} />)}</div>
          </Section>
        </div>
      )}
    </article>
  );
}

function TitleSkeleton() {
  return (
    <div>
      <div className="skeleton h-[clamp(180px,34vw,440px)]" />
      <div className="mx-auto -mt-24 grid max-w-[1240px] gap-8 px-4 sm:px-6 md:grid-cols-[200px_1fr] lg:grid-cols-[230px_1fr_300px]">
        <div className="skeleton mx-auto aspect-[2/3] w-[min(200px,52vw)] rounded-md md:w-auto" />
        <div className="grid content-start gap-3 md:pt-32">
          <div className="skeleton h-10 w-2/3 rounded" /><div className="skeleton h-4 w-1/3 rounded" />
          <div className="skeleton mt-4 h-24 rounded" />
        </div>
      </div>
    </div>
  );
}
