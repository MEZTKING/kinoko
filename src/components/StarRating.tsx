"use client";
import { useId, useState } from "react";

/** Half-star input on a 1–10 scale. Click the left half of a star for ½. Click the current value to clear. */
export function StarRating({ value, onChange, size = 30 }: { value: number | null; onChange: (v: number | null) => void; size?: number }) {
  const gid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const set = (v: number) => onChange(v === value ? null : v);
  return (
    <div className="inline-flex items-center gap-3">
      <div
        role="slider" tabIndex={0} aria-label="Rating" aria-valuemin={0} aria-valuemax={10} aria-valuenow={value ?? 0}
        aria-valuetext={value ? `${value / 2} out of 5 stars` : "Not rated"}
        className="flex cursor-pointer" onMouseLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onChange(Math.min(10, (value ?? 0) + 1)); }
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); const v = (value ?? 0) - 1; onChange(v > 0 ? v : null); }
          if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") onChange(null);
        }}
      >
        {[1, 2, 3, 4, 5].map((i) => {
          const fill = shown >= i * 2 ? 1 : shown === i * 2 - 1 ? 0.5 : 0;
          return (
            <span key={i} className="relative" style={{ width: size, height: size }}>
              <svg viewBox="0 0 24 24" width={size} height={size} className="absolute inset-0">
                <defs>
                  <linearGradient id={`${gid}h${i}`}>
                    <stop offset={fill * 100 + "%"} stopColor="var(--color-accent)" />
                    <stop offset={fill * 100 + "%"} stopColor="var(--color-line)" />
                  </linearGradient>
                </defs>
                <path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2-4.6-4.4 6.3-.9L12 2.8Z" fill={`url(#${gid}h${i})`} />
              </svg>
              <button type="button" tabIndex={-1} aria-hidden className="absolute inset-y-0 left-0 w-1/2"
                onMouseEnter={() => setHover(i * 2 - 1)} onClick={() => set(i * 2 - 1)} />
              <button type="button" tabIndex={-1} aria-hidden className="absolute inset-y-0 right-0 w-1/2"
                onMouseEnter={() => setHover(i * 2)} onClick={() => set(i * 2)} />
            </span>
          );
        })}
      </div>
      <span className="w-[4.5em] text-[14px] tabular-nums text-muted">{shown ? `${shown}/10` : "Rate"}</span>
    </div>
  );
}
