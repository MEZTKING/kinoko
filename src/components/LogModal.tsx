"use client";
import { useState } from "react";
import { Modal } from "./Modal";
import { StarRating } from "./StarRating";
import { IconHeart } from "./icons";
import { useStore, today, isFilmLike, type DiaryEntry } from "@/lib/store";
import { mediaKey, type MediaSnap } from "@/lib/types";

export function LogModal({ media, open, onClose, edit }: { media: MediaSnap; open: boolean; onClose: () => void; edit?: DiaryEntry }) {
  return (
    <Modal open={open} onClose={onClose} title={edit ? "Edit diary entry" : `Log ${media.title}`}>
      {open && <LogForm media={media} onDone={onClose} edit={edit} />}
    </Modal>
  );
}

function LogForm({ media, onDone, edit }: { media: MediaSnap; onDone: () => void; edit?: DiaryEntry }) {
  const key = mediaKey(media);
  const lib = useStore((s) => s.library[key]);
  const log = useStore((s) => s.log);
  const updateLog = useStore((s) => s.updateLog);
  const isSeries = !isFilmLike(media);

  const [date, setDate] = useState(edit?.date ?? today());
  const [rating, setRating] = useState<number | null>(edit ? edit.rating : lib?.rating ?? null);
  const [liked, setLiked] = useState(edit?.liked ?? lib?.liked ?? false);
  // Logging episodes of a first watch isn't a rewatch; logging something you've already finished is.
  const [rewatch, setRewatch] = useState(edit?.rewatch ?? lib?.status === "completed");
  const [review, setReview] = useState(edit?.review ?? "");
  const [spoiler, setSpoiler] = useState(edit?.spoiler ?? false);
  const [episode, setEpisode] = useState<string>(edit?.episode ? String(edit.episode) : isSeries && lib?.progress ? String(lib.progress) : "");

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const ep = episode ? Number(episode) : undefined;
    if (edit) updateLog(edit.id, { date, rating, liked, rewatch, review: review.trim(), spoiler, episode: ep });
    else log({ media, date, rating, liked, rewatch, review: review.trim(), spoiler, episode: ep });
    onDone();
  };

  return (
    <form onSubmit={save} className="grid gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-1 text-[14px] text-muted">
          Watched on
          <input id="log-date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required
            className="h-11 rounded-lg border border-line bg-bg px-3 text-[16px] text-ink [color-scheme:dark]" />
        </label>
        {isSeries && (
          <label className="grid gap-1 text-[14px] text-muted">
            Watched up to episode
            <input id="log-episode" type="number" min={1} max={media.episodes || undefined} value={episode} onChange={(e) => setEpisode(e.target.value)}
              placeholder="All (finished)" aria-describedby="log-episode-help" className="h-11 w-[9.5em] rounded-lg border border-line bg-bg px-3 text-[16px] text-ink" />
          </label>
        )}
      </div>
      {isSeries && <p id="log-episode-help" className="-mt-2 text-[13px] text-muted">Leave the episode empty if you finished it.{media.episodes ? ` It has ${media.episodes} episodes.` : ""}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StarRating value={rating} onChange={setRating} label={`Rating for ${media.title}`} />
        <button type="button" onClick={() => setLiked((l) => !l)} aria-pressed={liked}
          className={`flex h-11 items-center gap-2 rounded-lg border px-3 text-[15px] ${liked ? "border-accent/60 text-accent" : "border-line text-muted hover:text-ink"}`}>
          <IconHeart filled={liked} /> {liked ? "Liked" : "Like"}
        </button>
      </div>
      <label className="grid gap-1 text-[14px] text-muted">
        Review
        <textarea id="log-review" value={review} onChange={(e) => setReview(e.target.value)} rows={5} placeholder="What stayed with you?"
          className="resize-y rounded-lg border border-line bg-bg px-3 py-2.5 text-[16px] leading-relaxed text-ink placeholder:text-faint" />
      </label>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
        <label className="flex min-h-11 items-center gap-2"><input id="log-rewatch" type="checkbox" checked={rewatch} onChange={(e) => setRewatch(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" /> I&apos;ve seen this before</label>
        <label className="flex min-h-11 items-center gap-2"><input id="log-spoiler" type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" /> Contains spoilers</label>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="h-11 rounded-lg px-4 text-muted hover:text-ink">Cancel</button>
        <button className="h-11 rounded-lg bg-accent px-5 font-semibold text-accent-ink hover:brightness-110">{edit ? "Save changes" : "Save to diary"}</button>
      </div>
    </form>
  );
}
