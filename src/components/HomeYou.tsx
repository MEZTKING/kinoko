"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore, useHydrated, stars, totalUnits } from "@/lib/store";
import { loadSampleLibrary } from "@/lib/sample";
import { mediaHref } from "@/lib/types";
import { Poster } from "./Poster";
import { Section } from "./Rail";
import { IconPlus, IconHeart } from "./icons";
import { fmtDate } from "./MyEntries";

export function HomeYou() {
  const hydrated = useHydrated();
  const library = useStore((s) => s.library);
  const diary = useStore((s) => s.diary);
  const bump = useStore((s) => s.bumpProgress);
  const [loading, setLoading] = useState<string | null>(null);

  if (!hydrated) return <div className="skeleton h-[180px] rounded-xl" />;

  const watching = Object.values(library).filter((e) => e.status === "watching").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const recent = [...diary].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 8);

  if (!watching.length && !recent.length) {
    return (
      <div className="grid items-center gap-5 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[1fr_auto] sm:p-7">
        <div>
          <h2 className="font-display text-[22px] font-bold">Your diary starts with one title</h2>
          <p className="mt-1 max-w-[60ch] text-[16px] text-muted">
            Search for something you watched recently, rate it and log it. Or load a sample library to see how Kinoko looks once it fills up. You can clear it any time from your profile.
          </p>
        </div>
        <button
          disabled={!!loading}
          onClick={async () => { setLoading("Loading 0%"); await loadSampleLibrary((d, t) => setLoading(`Loading ${Math.round((d / t) * 100)}%`)); setLoading(null); }}
          className="h-12 rounded-full bg-accent px-6 font-semibold text-accent-ink hover:brightness-110 disabled:opacity-70">
          {loading ?? "Load a sample library"}
        </button>
      </div>
    );
  }

  return (
    <>
      {watching.length > 0 && (
        <Section title="Continue watching" href="/library" hrefLabel="Library">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {watching.slice(0, 6).map((e) => {
              const total = totalUnits(e.media);
              return (
                <div key={e.key} className="flex gap-3 rounded-xl bg-surface p-2.5">
                  <Link href={mediaHref(e.media)} className="w-[62px] shrink-0" aria-label={e.media.title}><Poster src={e.media.poster} title={e.media.title} kind={e.media.kind} /></Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link href={mediaHref(e.media)} className="line-clamp-2 font-medium leading-snug hover:text-accent">{e.media.title}</Link>
                    <p className="mt-auto text-[14px] tabular-nums text-muted">Episode {e.progress} of {total || "?"}</p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
                      <div className="h-full rounded-full bg-good" style={{ width: total ? `${(e.progress / total) * 100}%` : "8%" }} />
                    </div>
                  </div>
                  <button onClick={() => bump(e.key, 1)} aria-label={`Mark episode ${e.progress + 1} of ${e.media.title} watched`}
                    className="flex h-11 shrink-0 items-center gap-1 self-center rounded-lg bg-raised px-3 text-[14px] font-semibold hover:bg-accent hover:text-accent-ink">
                    <IconPlus size={15} /> Ep
                  </button>
                </div>
              );
            })}
          </div>
        </Section>
      )}
      {recent.length > 0 && (
        <Section title="Recently logged" href="/diary" hrefLabel="Diary">
          <div className="rail">
            {recent.map((d) => (
              <Link key={d.id} href={mediaHref(d.media)} className="group" aria-label={d.media.title}>
                <Poster src={d.media.poster} title={d.media.title} kind={d.media.kind} className="group-hover:ring-2 group-hover:ring-accent/80" />
                <p className="mt-1.5 flex items-center gap-1.5 text-[13px]">
                  <span className="text-accent">{stars(d.rating)}</span>
                  {d.liked && <IconHeart size={13} filled className="text-accent" />}
                  <span className="ml-auto text-faint">{fmtDate(d.date, { day: "numeric", month: "short" })}</span>
                </p>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
