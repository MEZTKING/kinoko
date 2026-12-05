"use client";
import { useId, useState } from "react";
import { useStore, useHydrated, snap, isFilmLike, STATUS_LABEL, STATUS_ORDER, totalUnits, type Status } from "@/lib/store";
import { mediaKey, type MediaDetail } from "@/lib/types";
import { StarRating } from "./StarRating";
import { LogModal } from "./LogModal";
import { ListModal } from "./ListModal";
import { IconEye, IconHeart, IconClock, IconMinus, IconPlus, IconText, IconList, IconStar } from "./icons";

export function TitleActions({ media }: { media: MediaDetail }) {
  const hydrated = useHydrated();
  const s = snap(media);
  const key = mediaKey(media);
  const entry = useStore((st) => st.library[key]);
  const logs = useStore((st) => st.diary.filter((d) => d.key === key).length);
  const favCount = useStore((st) => Object.values(st.library).filter((e) => e.favorite).length);
  const upsert = useStore((st) => st.upsert);
  const remove = useStore((st) => st.remove);
  const bump = useStore((st) => st.bumpProgress);
  const uid = useId();
  const [logOpen, setLogOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);

  if (!hydrated) return <div className="skeleton h-[340px] rounded-xl" />;

  const isMovie = isFilmLike(s);
  // Rating or liking something you haven't tracked yet: a film counts as watched, a series as in progress.
  const impliedStatus: Status = isMovie ? "completed" : "watching";
  const hasData = !!entry && (entry.rating != null || entry.liked || entry.favorite || entry.progress > 0 || logs > 0);
  const removeEntry = () => {
    if (!hasData || confirm(`Remove ${media.title} from your library? Your rating, like and progress for it will be deleted. Diary entries stay.`)) remove(key);
  };
  const toggleWatchlist = () => {
    if (status === "planning") return removeEntry();
    if (status && !confirm(`Move ${media.title} to your watchlist? It's currently ${STATUS_LABEL[status].toLowerCase()}.`)) return;
    upsert(s, { status: "planning" });
  };
  const total = totalUnits(s);
  const status = entry?.status;
  const done = status === "completed";
  const big = "flex flex-col items-center gap-1 rounded-lg py-3 text-[13px] font-medium transition-colors";

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="grid grid-cols-3 gap-1 p-2">
        <button className={`${big} ${done ? "text-good" : "text-muted hover:bg-raised hover:text-ink"}`} aria-pressed={done}
          onClick={() => (done ? upsert(s, { status: isMovie ? "planning" : "watching", completedAt: undefined }) : upsert(s, { status: "completed" }))}>
          <IconEye size={26} /> {done ? (isMovie ? "Watched" : "Finished") : isMovie ? "Mark watched" : "Mark finished"}
        </button>
        <button className={`${big} ${entry?.liked ? "text-accent" : "text-muted hover:bg-raised hover:text-ink"}`} aria-pressed={!!entry?.liked}
          onClick={() => upsert(s, { liked: !entry?.liked, ...(entry ? {} : { status: impliedStatus }) })}>
          <IconHeart size={26} filled={entry?.liked} /> {entry?.liked ? "Liked" : "Like"}
        </button>
        <button className={`${big} ${status === "planning" ? "text-series" : "text-muted hover:bg-raised hover:text-ink"}`} aria-pressed={status === "planning"}
          onClick={toggleWatchlist}>
          <IconClock size={26} /> Watchlist
        </button>
      </div>

      {!isMovie && (
        <div className="border-t border-line px-4 py-3">
          <p className="text-[13px] text-muted">Status</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {STATUS_ORDER.map((st) => (
              <button key={st} onClick={() => upsert(s, { status: st })} aria-pressed={status === st}
                className={`h-9 rounded-full border px-3 text-[14px] ${status === st ? "border-accent bg-accent/15 text-ink" : "border-line text-muted hover:text-ink"}`}>
                {STATUS_LABEL[st]}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-[14px] text-muted">Progress</span>
            <div className="flex items-center gap-1">
              <button onClick={() => (entry ? bump(key, -1) : null)} disabled={!entry?.progress} aria-label="Previous episode"
                className="grid h-10 w-10 place-items-center rounded-lg bg-raised disabled:opacity-40"><IconMinus size={16} /></button>
              <input id={`progress${uid}`} type="number" min={0} max={total || undefined} value={entry?.progress ?? 0} aria-label="Episodes watched"
                onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); upsert(s, { progress: total ? Math.min(total, v) : v, status: status && status !== "planning" ? status : "watching" }); }}
                className="h-10 w-16 rounded-lg border border-line bg-bg text-center text-[16px] tabular-nums" />
              <span className="w-12 text-[14px] tabular-nums text-muted">/ {total || "?"}</span>
              <button onClick={() => (entry ? bump(key, 1) : upsert(s, { status: "watching", progress: 1 }))} aria-label="Next episode"
                className="grid h-10 w-10 place-items-center rounded-lg bg-accent text-accent-ink hover:brightness-110"><IconPlus size={16} /></button>
            </div>
          </div>
          {total > 0 && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-good transition-[width]" style={{ width: `${((entry?.progress ?? 0) / total) * 100}%` }} />
            </div>
          )}
        </div>
      )}

      <div className="border-t border-line px-4 py-3">
        <p className="text-[13px] text-muted">{entry?.rating ? "Your rating" : "Rate"}</p>
        <div className="mt-1"><StarRating value={entry?.rating ?? null} onChange={(r) => upsert(s, { rating: r, ...(entry ? {} : { status: impliedStatus }) })} label={`Rating for ${media.title}`} /></div>
      </div>

      <div className="grid border-t border-line">
        <button onClick={() => setLogOpen(true)} className="flex min-h-12 items-center gap-3 px-4 text-left hover:bg-raised">
          <IconText className="text-muted" /> {logs ? "Log again or review…" : "Review or log…"}
        </button>
        <button onClick={() => setListOpen(true)} className="flex min-h-12 items-center gap-3 border-t border-line px-4 text-left hover:bg-raised">
          <IconList className="text-muted" /> Add to lists…
        </button>
        <button onClick={() => upsert(s, { favorite: !entry?.favorite, ...(entry ? {} : { status: impliedStatus }) })}
          disabled={!entry?.favorite && favCount >= 4} aria-pressed={!!entry?.favorite}
          className="flex min-h-12 items-center gap-3 border-t border-line px-4 text-left hover:bg-raised disabled:opacity-50">
          <IconStar className={entry?.favorite ? "text-film" : "text-muted"} filled={entry?.favorite} />
          {entry?.favorite ? "In your top four" : favCount >= 4 ? "Top four is full" : "Add to top four"}
        </button>
      </div>

      {entry && (
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[13px] text-faint">
          <span>{logs ? `In your diary ${logs} time${logs > 1 ? "s" : ""}` : "Not in your diary yet"}</span>
          <button onClick={removeEntry} className="-my-2 min-h-11 px-2 hover:text-bad">Remove from library</button>
        </div>
      )}

      <LogModal media={s} open={logOpen} onClose={() => setLogOpen(false)} />
      <ListModal media={s} open={listOpen} onClose={() => setListOpen(false)} />
    </div>
  );
}
