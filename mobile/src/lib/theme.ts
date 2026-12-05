import type { Kind } from "@/lib/types";

export const C = {
  bg: "#0c0e13", surface: "#151922", raised: "#1d2230", line: "#262d3b",
  ink: "#eef1f6", muted: "#96a0b3", faint: "#687389",
  accent: "#ff6247", accentInk: "#1b0a06", good: "#4fd18b", warn: "#f6b93b", bad: "#ff5d6c",
  film: "#f6b93b", series: "#5cb8ff", anime: "#b98cff",
};
export const KIND_COLOR: Record<Kind, string> = { movie: C.film, tv: C.series, anime: C.anime };
export const STATUS_COLOR = { watching: C.good, completed: C.accent, planning: C.series, paused: C.warn, dropped: C.bad } as const;
