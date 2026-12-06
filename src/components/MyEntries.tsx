"use client";
import { useState } from "react";
import { diaryEpisode } from "@/lib/episodes";
import { useStore, useHydrated, stars, type DiaryEntry } from "@/lib/store";
import { LogModal } from "./LogModal";
import { IconHeart, IconRepeat, IconPen } from "./icons";

export function fmtDate(d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, opts);
}

export function ReviewBody({ e }: { e: DiaryEntry }) {
  const [show, setShow] = useState(!e.spoiler);
  if (!e.review) return null;
  return show ? (
    <p className="prose-review mt-2 text-[16px] leading-relaxed text-ink/90">{e.review}</p>
  ) : (
    <button onClick={() => setShow(true)} className="mt-2 text-[15px] text-muted underline decoration-dotted underline-offset-4 hover:text-ink">
      This review contains spoilers. Show it anyway.
    </button>
  );
}

export function MyEntries({ mediaKey }: { mediaKey: string }) {
  const hydrated = useHydrated();
  const all = useStore((s) => s.diary);
  const [edit, setEdit] = useState<DiaryEntry | null>(null);
  if (!hydrated) return null;
  const entries = all.filter((d) => d.key === mediaKey).sort((a, b) => b.date.localeCompare(a.date));
  if (!entries.length) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-3 border-b border-line pb-2 font-display text-[19px] font-bold">Your diary</h2>
      <ul className="divide-y divide-line">
        {entries.map((e) => (
          <li key={e.id} className="py-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-muted">
              <span className="font-medium text-ink">{fmtDate(e.date)}</span>
              {e.rating != null && <span className="text-accent">{stars(e.rating)}</span>}
              {e.liked && <IconHeart size={15} filled className="text-accent" />}
              {e.rewatch && <span className="flex items-center gap-1"><IconRepeat size={15} /> Rewatch</span>}
              {diaryEpisode(e, "Up to ep.") && <span>{diaryEpisode(e, "Up to ep.")}</span>}
              <button onClick={() => setEdit(e)} className="ml-auto flex items-center gap-1 hover:text-ink"><IconPen size={15} /> Edit</button>
            </div>
            <ReviewBody e={e} />
          </li>
        ))}
      </ul>
      {edit && <LogModal media={edit.media} edit={edit} open onClose={() => setEdit(null)} />}
    </section>
  );
}
