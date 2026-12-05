"use client";
import { useId, useState } from "react";

const fmt = (v: number) => (v / 2).toString();

/**
 * Half-star input on a 1–10 scale, shown as 0.5–5 stars. Click the left half of a star for ½; click the current value to clear.
 * Keyboard: arrows step by half a star, Home/End jump to ½ and 5 stars, Backspace/Delete/0 clears.
 */
export function StarRating({ value, onChange, size = 30, label = "Rating" }: { value: number | null; onChange: (v: number | null) => void; size?: number; label?: string }) {
  const gid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const set = (v: number) => onChange(v === value ? null : v);
  return (
    <div className="inline-flex items-center gap-3">
      <div
        role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={10} aria-valuenow={value ?? 0}
        aria-valuetext={value ? `${fmt(value)} out of 5 stars` : "Not rated"}
        className="flex cursor-pointer rounded-md" onMouseLeave={() => setHover(null)}
        onKeyDown={(e) => {
          const k = e.key;
          if (k === "ArrowRight" || k === "ArrowUp") onChange(Math.min(10, (value ?? 0) + 1));
          else if (k === "ArrowLeft" || k === "ArrowDown") { const v = (value ?? 0) - 1; onChange(v > 0 ? v : null); }
          else if (k === "Home") onChange(1);
          else if (k === "End") onChange(10);
          else if (k === "Backspace" || k === "Delete" || k === "0") onChange(null);
          else return;
          e.preventDefault();
        }}
      >
        {[1, 2, 3, 4, 5].map((i) => {
          const fill = shown >= i * 2 ? 1 : shown === i * 2 - 1 ? 0.5 : 0;
          return (
            <span key={i} className="relative" style={{ width: size, height: size }}>
              <svg viewBox="0 0 24 24" width={size} height={size} className="absolute inset-0" aria-hidden>
                <defs>
                  <linearGradient id={`${gid}h${i}`}>
                    <stop offset={fill * 100 + "%"} stopColor="var(--color-accent)" />
                    <stop offset={fill * 100 + "%"} stopColor="transparent" />
                  </linearGradient>
                </defs>
                <path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2-4.6-4.4 6.3-.9L12 2.8Z" fill={`url(#${gid}h${i})`}
                  stroke={fill ? "var(--color-accent)" : "var(--color-faint)"} strokeWidth={1.3} strokeLinejoin="round" />
              </svg>
              {/* Pointer targets only; the slider itself handles keyboard and assistive tech. */}
              <span className="absolute inset-y-0 left-0 w-1/2" onMouseEnter={() => setHover(i * 2 - 1)} onClick={() => set(i * 2 - 1)} />
              <span className="absolute inset-y-0 right-0 w-1/2" onMouseEnter={() => setHover(i * 2)} onClick={() => set(i * 2)} />
            </span>
          );
        })}
      </div>
      <span className="w-[3em] text-[14px] tabular-nums text-muted" aria-hidden>{shown ? `${fmt(shown)} ★` : "Rate"}</span>
    </div>
  );
}
