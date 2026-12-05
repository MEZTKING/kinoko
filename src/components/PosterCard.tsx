"use client";
import Link from "next/link";
import { Poster, KindTag } from "./Poster";
import { mediaHref, mediaKey, type MediaCard } from "@/lib/types";
import { useStore, useHydrated, STATUS_LABEL, stars, totalUnits } from "@/lib/store";

const DOT: Record<string, string> = {
  watching: "bg-good", completed: "bg-accent", planning: "bg-series", paused: "bg-warn", dropped: "bg-bad",
};

export function PosterCard({ m, showMeta = true, eager = false, note }: { m: MediaCard; showMeta?: boolean; eager?: boolean; note?: string }) {
  const hydrated = useHydrated();
  const entry = useStore((s) => s.library[mediaKey(m)]);
  const e = hydrated ? entry : undefined;
  const total = e ? totalUnits(e.media) : 0;
  return (
    <Link href={mediaHref(m)} className="group block" prefetch={false}>
      <div className="relative transition-transform duration-200 group-hover:-translate-y-0.5">
        <Poster src={m.poster} title={m.title} kind={m.kind} eager={eager}
          className="group-hover:ring-2 group-hover:ring-accent/80" />
        {e && (
          <div className="absolute inset-x-0 bottom-0 rounded-b-[6px] bg-gradient-to-t from-black/90 via-black/60 to-transparent px-2 pb-1.5 pt-6 text-[12px] font-medium">
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[e.status]}`} />
              <span className="truncate">{STATUS_LABEL[e.status]}</span>
              {e.rating != null && <span className="ml-auto text-accent">{stars(e.rating)}</span>}
            </div>
            {e.status === "watching" && total > 1 && (
              <div className="mt-1 h-1 overflow-hidden rounded bg-white/15">
                <div className="h-full bg-good" style={{ width: `${(e.progress / total) * 100}%` }} />
              </div>
            )}
          </div>
        )}
        {e?.liked && <span className="absolute right-1.5 top-1.5 rounded-full bg-black/60 px-1.5 text-[12px] text-accent">♥</span>}
      </div>
      {showMeta && (
        <div className="mt-2 leading-tight">
          <p className="line-clamp-2 text-[14px] font-medium text-ink group-hover:text-accent">{m.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-faint">
            <KindTag kind={m.kind} format={m.format} />
            {m.year && <span>{m.year}</span>}
            {note && <span className="text-muted">{note}</span>}
          </p>
        </div>
      )}
    </Link>
  );
}
