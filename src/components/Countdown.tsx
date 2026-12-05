"use client";
import { useEffect, useState } from "react";

export function fmtCountdown(sec: number) {
  if (sec <= 0) return "Out now";
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

export function Countdown({ at, prefix = "" }: { at: number; prefix?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000);
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);
  if (now == null) return <span className="tabular-nums">&nbsp;</span>;
  return <span className="tabular-nums whitespace-nowrap">{at - now > 0 ? prefix : ""}{fmtCountdown(at - now)}</span>;
}

export function LocalTime({ at, opts }: { at: number; opts?: Intl.DateTimeFormatOptions }) {
  const [s, setS] = useState("");
  useEffect(() => setS(new Date(at * 1000).toLocaleString(undefined, opts ?? { weekday: "short", hour: "numeric", minute: "2-digit" })), [at, opts]);
  return <span className="whitespace-nowrap">{s || " "}</span>;
}
