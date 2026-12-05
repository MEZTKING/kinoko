"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useStore, useHydrated, isFilmLike, STATUS_LABEL, STATUS_ORDER, totalUnits, type Status, type LibraryEntry } from "@/lib/store";
import { mediaHref, type Kind } from "@/lib/types";
import { PosterCard } from "./PosterCard";
import { Poster, KindTag } from "./Poster";
import { StarRating } from "./StarRating";
import { Empty } from "./Rail";
import { IconGrid, IconRows, IconPlus, IconSearch } from "./icons";

type Sort = "updated" | "rating" | "title" | "year" | "added";
const KINDS: { k: "all" | Kind; label: string }[] = [{ k: "all", label: "Everything" }, { k: "anime", label: "Anime" }, { k: "movie", label: "Films" }, { k: "tv", label: "Series" }];

export function LibraryView() {
  const hydrated = useHydrated();
  const library = useStore((s) => s.library);
  const [status, setStatus] = useState<Status | "all">("all");
  const [kind, setKind] = useState<"all" | Kind>("all");
  const [sort, setSort] = useState<Sort>("updated");
  const [view, setView] = useState<"grid" | "rows">("grid");
  const [q, setQ] = useState("");

  const all = useMemo(() => Object.values(library), [library]);
  const byKind = all.filter((e) => kind === "all" || e.media.kind === kind);
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, byKind.filter((e) => e.status === s).length])) as Record<Status, number>;
  const shown = byKind
    .filter((e) => (status === "all" || e.status === status) && (!q || e.media.title.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) =>
      sort === "rating" ? (b.rating ?? 0) - (a.rating ?? 0)
      : sort === "title" ? a.media.title.localeCompare(b.media.title)
      : sort === "year" ? (b.media.year ?? 0) - (a.media.year ?? 0)
      : sort === "added" ? b.addedAt.localeCompare(a.addedAt)
      : b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">Library</h1>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Type">
          {KINDS.map(({ k, label }) => (
            <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k}
              className={`h-10 rounded-full px-4 text-[15px] ${kind === k ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink"}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {(["all", ...STATUS_ORDER] as const).map((s) => (
          <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
            className={`-mb-px flex h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-[15px] font-medium ${status === s ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {s === "all" ? "All" : STATUS_LABEL[s]}
            <span className="text-[13px] tabular-nums text-faint">{hydrated ? (s === "all" ? byKind.length : counts[s]) : ""}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex h-10 w-full max-w-[260px] items-center gap-2 rounded-lg border border-line bg-surface px-3 focus-within:border-accent/70 focus-within:ring-2 focus-within:ring-accent/60">
          <IconSearch size={16} className="text-faint" />
          <input id="library-filter" aria-label="Filter your library by title" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by title" className="w-full bg-transparent text-[16px] outline-none placeholder:text-faint" />
        </label>
        <label className="ml-auto flex items-center gap-2 text-[14px] text-muted">
          Sort
          <select id="library-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 rounded-lg border border-line bg-surface px-2 text-[15px] text-ink">
            <option value="updated">Last updated</option><option value="added">Date added</option><option value="rating">Your rating</option>
            <option value="title">Title</option><option value="year">Release year</option>
          </select>
        </label>
        <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label="View">
          <button onClick={() => setView("grid")} aria-pressed={view === "grid"} aria-label="Poster grid" className={`grid h-9 w-9 place-items-center rounded-md ${view === "grid" ? "bg-raised text-ink" : "text-faint"}`}><IconGrid size={17} /></button>
          <button onClick={() => setView("rows")} aria-pressed={view === "rows"} aria-label="Detailed list" className={`grid h-9 w-9 place-items-center rounded-md ${view === "rows" ? "bg-raised text-ink" : "text-faint"}`}><IconRows size={17} /></button>
        </div>
      </div>

      <div className="mt-6">
        {!hydrated ? (
          <div className="poster-grid">{Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton aspect-[2/3] rounded-md" />)}</div>
        ) : !all.length ? (
          <Empty title="Nothing here yet">Find something you&apos;ve watched with the search box, or <Link href="/" className="text-accent">load a sample library</Link> from the home page.</Empty>
        ) : !shown.length ? (
          <Empty title="No titles match">Try another status, type or filter.</Empty>
        ) : view === "grid" ? (
          <div className="poster-grid">{shown.map((e) => <PosterCard key={e.key} m={e.media} />)}</div>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">{shown.map((e) => <Row key={e.key} e={e} />)}</ul>
        )}
      </div>
    </div>
  );
}

function Row({ e }: { e: LibraryEntry }) {
  const upsert = useStore((s) => s.upsert);
  const bump = useStore((s) => s.bumpProgress);
  const total = totalUnits(e.media);
  const series = !isFilmLike(e.media);
  return (
    <li className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 bg-surface/50 p-3 sm:grid-cols-[52px_minmax(0,1fr)_auto_auto]">
      <Link href={mediaHref(e.media)} aria-label={e.media.title} className="row-span-2 sm:row-span-1"><Poster src={e.media.poster} title={e.media.title} kind={e.media.kind} /></Link>
      <div>
        <Link href={mediaHref(e.media)} className="line-clamp-1 font-medium hover:text-accent">{e.media.title}</Link>
        <p className="flex flex-wrap gap-x-2 text-[13px] text-faint"><KindTag kind={e.media.kind} format={e.media.format} />{e.media.year}<span>{STATUS_LABEL[e.status]}</span></p>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:contents">
        {series ? (
          <div className="flex w-full items-center gap-2 sm:w-[170px]">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised"><div className="h-full bg-good" style={{ width: total ? `${(e.progress / total) * 100}%` : "0%" }} /></div>
            <span className="w-[4.5em] text-right text-[13px] tabular-nums text-muted">{e.progress}/{total || "?"}</span>
            <button onClick={() => bump(e.key, 1)} disabled={!!total && e.progress >= total} aria-label={`Add an episode to ${e.media.title}`}
              className="grid h-11 w-11 place-items-center rounded-lg bg-raised sm:h-9 sm:w-9 hover:bg-accent hover:text-accent-ink disabled:opacity-30"><IconPlus size={15} /></button>
          </div>
        ) : <div className="hidden sm:block sm:w-[170px]" />}
        <StarRating size={26} value={e.rating} onChange={(r) => upsert(e.media, { rating: r })} label={`Rating for ${e.media.title}`} />
      </div>
    </li>
  );
}
