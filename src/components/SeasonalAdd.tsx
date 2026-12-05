"use client";
import { useStore, useHydrated, snap, STATUS_LABEL } from "@/lib/store";
import { mediaKey, type SeasonalItem } from "@/lib/types";
import { IconPlus, IconCheck } from "./icons";

export function SeasonalAdd({ m }: { m: SeasonalItem }) {
  const ok = useHydrated();
  const e = useStore((s) => s.library[mediaKey(m)]);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  if (!ok) return <span className="h-9 w-24" />;
  return e ? (
    <button onClick={() => e.status === "planning" && remove(e.key)}
      className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-accent/15 px-3 text-[13px] font-semibold text-accent">
      <IconCheck size={14} /> {STATUS_LABEL[e.status]}
    </button>
  ) : (
    <button onClick={() => upsert({ ...snap(m), episodes: m.episodes, genres: m.genres }, { status: "planning" })}
      className="flex h-9 shrink-0 items-center gap-1 rounded-full border border-line px-3 text-[13px] font-semibold text-muted hover:border-accent hover:text-ink">
      <IconPlus size={14} /> Plan to watch
    </button>
  );
}
