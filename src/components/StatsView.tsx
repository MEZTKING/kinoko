"use client";
import Link from "next/link";
import { useStore, useHydrated, STATUS_LABEL, STATUS_ORDER } from "@/lib/store";
import { computeStats, fmtHours } from "@/lib/stats";
import { KIND_LABEL } from "@/lib/types";
import { Empty } from "./Rail";

const KIND_BG = { anime: "bg-anime", movie: "bg-film", tv: "bg-series" } as const;
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

export function StatsView() {
  const ok = useHydrated();
  const library = useStore((s) => s.library);
  const diary = useStore((s) => s.diary);
  if (!ok) return <div className="mx-auto max-w-[1240px] px-4 py-8"><div className="skeleton h-96 rounded-xl" /></div>;
  const st = computeStats(library, diary);
  const statusCounts = STATUS_ORDER.map((s) => [s, Object.values(library).filter((e) => e.status === s).length] as const);

  if (!st.titles) {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16">
        <Empty title="No stats yet">Stats grow as you track titles. <Link href="/" className="text-accent">Load a sample library</Link> to preview them.</Empty>
      </div>
    );
  }
  const maxDist = Math.max(1, ...st.ratingDist);
  const maxMonth = Math.max(1, ...st.months);
  const maxGenre = Math.max(1, ...st.genres.map((g) => g[1]));
  const curMonth = new Date().getMonth();

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-[1.05] tracking-[-0.02em] [text-wrap:balance]">
        {fmtHours(st.totalMinutes)} hours watched across {st.titles} titles
      </h1>

      <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(9.5em,1fr))] gap-px overflow-hidden rounded-xl border border-line bg-line">
        {[
          ["Completed", st.completed],
          ["Episodes", st.episodes],
          [`Logged in ${st.year}`, st.yearLogs],
          [`Reviews in ${st.year}`, st.yearReviews],
          ["Average rating", st.meanRating ? `${(st.meanRating / 2).toFixed(1)}★` : "–"],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface px-4 py-4">
            <p className="font-display text-[clamp(26px,3vw,34px)] font-extrabold tabular-nums leading-none">{v}</p>
            <p className="mt-1.5 text-[14px] text-muted">{k}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Where the hours went">
          <div className="flex h-4 overflow-hidden rounded-full bg-raised">
            {st.byKind.map((k) => <div key={k.kind} className={KIND_BG[k.kind]} style={{ width: `${(k.minutes / Math.max(1, st.totalMinutes)) * 100}%` }} />)}
          </div>
          <table className="mt-4 w-full text-[15px]">
            <thead><tr className="text-left text-[13px] text-faint"><th className="pb-2 font-medium">Type</th><th className="pb-2 text-right font-medium">Titles</th><th className="pb-2 text-right font-medium">Episodes</th><th className="pb-2 text-right font-medium">Hours</th></tr></thead>
            <tbody>
              {st.byKind.map((k) => (
                <tr key={k.kind} className="border-t border-line">
                  <td className="py-2"><span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${KIND_BG[k.kind]}`} />{KIND_LABEL[k.kind]}</td>
                  <td className="py-2 text-right tabular-nums">{k.titles}</td>
                  <td className="py-2 text-right tabular-nums text-muted">{k.kind === "movie" ? "–" : k.episodes}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">{fmtHours(k.minutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title={`Ratings · ${st.rated} rated`}>
          <div className="flex h-[150px] items-end gap-1.5">
            {st.ratingDist.map((n, i) => (
              <div key={i} className="flex h-full flex-1 flex-col justify-end">
                <span className="mb-1 text-center text-[12px] tabular-nums text-faint">{n || ""}</span>
                <div className="rounded-t bg-accent/85" style={{ height: `${(n / maxDist) * 100}%`, minHeight: n ? 4 : 2, opacity: n ? 1 : 0.25 }} title={`${(i + 1) / 2} stars: ${n}`} />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between border-t border-line pt-1.5 text-[13px] text-accent"><span>½★</span><span>★★★★★</span></div>
        </Panel>

        <Panel title={`Diary entries by month, ${st.year}`}>
          <div className="flex h-[150px] items-end gap-1.5">
            {st.months.map((n, i) => (
              <div key={i} className="flex h-full flex-1 flex-col justify-end">
                <span className="mb-1 text-center text-[12px] tabular-nums text-faint">{n || ""}</span>
                <div className={`rounded-t ${i === curMonth ? "bg-good" : "bg-series/70"}`} style={{ height: `${(n / maxMonth) * 100}%`, minHeight: 2, opacity: i > curMonth ? 0.25 : 1 }} />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1.5 border-t border-line pt-1.5 text-center text-[13px] text-faint">{MONTHS.map((m, i) => <span key={i} className="flex-1">{m}</span>)}</div>
        </Panel>

        <Panel title="Genres you return to">
          <ul className="grid gap-2">
            {st.genres.map(([g, n]) => (
              <li key={g} className="grid grid-cols-[8.5em_minmax(0,1fr)_2em] items-center gap-3 text-[15px]">
                <span className="truncate">{g}</span>
                <span className="h-3 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-anime/80" style={{ width: `${(n / maxGenre) * 100}%` }} /></span>
                <span className="text-right tabular-nums text-muted">{n}</span>
              </li>
            ))}
            {!st.genres.length && <li className="text-muted">Genres appear once you mark titles as watching or completed.</li>}
          </ul>
        </Panel>
      </div>

      <Panel title="Library by status" className="mt-6">
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          {statusCounts.map(([s, n]) => (
            <Link key={s} href="/library" className="hover:text-accent">
              <span className="font-display text-[26px] font-extrabold tabular-nums">{n}</span>
              <span className="ml-2 text-[15px] text-muted">{STATUS_LABEL[s]}</span>
            </Link>
          ))}
        </div>
      </Panel>
      <p className="mt-4 text-[13px] text-faint">Hours use each title&apos;s listed runtime. Where it&apos;s missing, Kinoko assumes 24 min per anime episode, 45 min per series episode and 110 min per film.</p>
    </div>
  );
}

function Panel({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-5 ${className}`}>
      <h2 className="mb-4 font-display text-[17px] font-bold">{title}</h2>
      {children}
    </section>
  );
}
