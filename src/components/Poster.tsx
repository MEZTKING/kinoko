/* eslint-disable @next/next/no-img-element */
import type { Kind } from "@/lib/types";

const TINT: Record<Kind, string> = { movie: "#f6b93b", tv: "#5cb8ff", anime: "#b98cff" };

export function Poster({ src, title, kind, className = "", eager = false }: {
  src?: string; title: string; kind: Kind; className?: string; eager?: boolean;
}) {
  return (
    <div className={`relative aspect-[2/3] overflow-hidden rounded-[6px] bg-surface ring-1 ring-inset ring-white/8 ${className}`}>
      {src ? (
        <img src={src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex items-end p-2.5 text-[13px] font-semibold leading-tight text-ink/85"
          style={{ background: `linear-gradient(160deg, ${TINT[kind]}33, #151922 70%)` }}>
          {title}
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 rounded-[6px] ring-1 ring-inset ring-white/10" />
    </div>
  );
}

export function KindTag({ kind, format }: { kind: Kind; format?: string }) {
  const c = kind === "movie" ? "text-film" : kind === "tv" ? "text-series" : "text-anime";
  const label = kind === "anime" ? (format && format !== "TV" ? `Anime · ${format}` : "Anime") : kind === "movie" ? "Film" : "Series";
  return <span className={`text-[12px] font-semibold ${c}`}>{label}</span>;
}
