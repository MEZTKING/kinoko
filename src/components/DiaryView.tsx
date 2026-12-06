"use client";
import Link from "next/link";
import { diaryEpisode } from "@/lib/episodes";
import { useState } from "react";
import { useStore, useHydrated, stars, type DiaryEntry } from "@/lib/store";
import { mediaHref } from "@/lib/types";
import { Poster, KindTag } from "./Poster";
import { Empty } from "./Rail";
import { LogModal } from "./LogModal";
import { ReviewBody } from "./MyEntries";
import { IconHeart, IconRepeat, IconText, IconPen, IconTrash } from "./icons";

export function DiaryView() {
  const hydrated = useHydrated();
  const diary = useStore((s) => s.diary);
  const del = useStore((s) => s.deleteLog);
  const [edit, setEdit] = useState<DiaryEntry | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [year, setYear] = useState<string>("all");
  const [confirm, setConfirm] = useState<string | null>(null);

  const years = [...new Set(diary.map((d) => d.date.slice(0, 4)))].sort().reverse();
  const sorted = diary.filter((d) => year === "all" || d.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const months: [string, DiaryEntry[]][] = [];
  for (const d of sorted) {
    const k = d.date.slice(0, 7);
    if (months.at(-1)?.[0] !== k) months.push([k, []]);
    months.at(-1)![1].push(d);
  }

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">Diary</h1>
        {years.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {["all", ...years].map((y) => (
              <button key={y} onClick={() => setYear(y)} aria-pressed={year === y}
                className={`h-10 rounded-full px-4 text-[15px] ${year === y ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink"}`}>{y === "all" ? "All years" : y}</button>
            ))}
          </div>
        )}
      </div>
      {hydrated && <p className="mt-2 text-[15px] text-muted">{sorted.length} entr{sorted.length === 1 ? "y" : "ies"}{sorted.filter((d) => d.review).length ? `, ${sorted.filter((d) => d.review).length} with reviews` : ""}.</p>}

      <div className="mt-6">
        {!hydrated ? <div className="skeleton h-80 rounded-xl" /> : !sorted.length ? (
          <Empty title="Your diary is empty">Open any title and choose “Review or log…” to add the date you watched it.</Empty>
        ) : months.map(([k, entries]) => {
          const [y, m] = k.split("-").map(Number);
          return (
            <section key={k} className="mb-8 grid gap-x-6 sm:grid-cols-[88px_minmax(0,1fr)]">
              <h2 className="mb-2 sm:sticky sm:top-24 sm:self-start">
                <span className="block font-display text-[22px] font-extrabold leading-none">{new Date(y, m - 1).toLocaleDateString(undefined, { month: "short" })}</span>
                <span className="text-[14px] text-faint">{y}</span>
              </h2>
              <ul className="divide-y divide-line border-t border-line">
                {entries.map((d) => (
                  <li key={d.id} className="py-3">
                    <div className="grid grid-cols-[36px_44px_minmax(0,1fr)_auto] items-center gap-3">
                      <span className="text-center font-display text-[24px] font-bold tabular-nums text-muted">{Number(d.date.slice(8))}</span>
                      <Link href={mediaHref(d.media)} aria-label={d.media.title}><Poster src={d.media.poster} title={d.media.title} kind={d.media.kind} /></Link>
                      <div>
                        <Link href={mediaHref(d.media)} className="line-clamp-1 font-medium hover:text-accent">{d.media.title}</Link>
                        <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-faint">
                          <KindTag kind={d.media.kind} format={d.media.format} />{d.media.year}
                          {diaryEpisode(d) && <span>{diaryEpisode(d)}</span>}
                        </p>
                        <p className="mt-0.5 flex items-center gap-2 text-[15px] sm:hidden">
                          <span className="text-accent">{stars(d.rating)}</span>
                          {d.liked && <IconHeart size={14} filled className="text-accent" />}
                          {d.rewatch && <IconRepeat size={14} className="text-muted" />}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 text-muted">
                        <span className="hidden w-[5.5em] text-[17px] text-accent sm:block">{stars(d.rating)}</span>
                        <span className="hidden w-6 sm:block">{d.liked && <IconHeart size={16} filled className="text-accent" />}</span>
                        <span className="hidden w-6 sm:block" title={d.rewatch ? "Rewatch" : undefined}>{d.rewatch && <IconRepeat size={16} />}</span>
                        <button onClick={() => setOpen(open === d.id ? null : d.id)} disabled={!d.review} aria-label="Show review" aria-expanded={open === d.id}
                          className={`grid h-9 w-9 place-items-center rounded-lg hover:bg-raised disabled:opacity-25 ${open === d.id ? "text-accent" : ""}`}><IconText size={17} /></button>
                        <button onClick={() => setEdit(d)} aria-label="Edit entry" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-raised hover:text-ink"><IconPen size={16} /></button>
                        {confirm === d.id ? (
                          <button onClick={() => { del(d.id); setConfirm(null); }} className="h-9 rounded-lg bg-bad/15 px-2 text-[13px] font-semibold text-bad">Delete?</button>
                        ) : (
                          <button onClick={() => { setConfirm(d.id); setTimeout(() => setConfirm((c) => (c === d.id ? null : c)), 4000); }} aria-label="Delete entry" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-raised hover:text-bad"><IconTrash size={16} /></button>
                        )}
                      </div>
                    </div>
                    {open === d.id && <div className="ml-[92px] pb-1"><ReviewBody e={d} /></div>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {edit && <LogModal media={edit.media} edit={edit} open onClose={() => setEdit(null)} />}
    </div>
  );
}
