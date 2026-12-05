// Parsers for Letterboxd (CSV / zip) and MyAnimeList (XML / xml.gz) exports. Pure functions, no network.
import { unzipSync, gunzipSync, strFromU8 } from "fflate";
import type { Status } from "./store";

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}
const objects = (rows: string[][]) => {
  const [head, ...rest] = rows;
  if (!head) return [];
  return rest.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ""])) as Record<string, string>);
};

export interface LbDiary { date: string; rating: number | null; rewatch: boolean; review: string }
export interface LbFilm { title: string; year?: number; watched: boolean; watchlist: boolean; liked: boolean; rating: number | null; diary: LbDiary[] }
export interface LbList { name: string; description: string; items: { title: string; year?: number }[] }
export interface LbExport { films: LbFilm[]; lists: LbList[]; files: string[] }

const lbRating = (v: string) => { const n = parseFloat(v); return n > 0 ? Math.min(10, Math.max(1, Math.round(n * 2))) : null; };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar date (rejects MAL's 0000-00-00 and partial dates like 2021-00-00, and 2025-02-31). */
export const isRealDate = (v: string) => {
  if (!ISO.test(v) || v < "1900-01-01") return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

// Limits so a crafted file can't freeze the tab.
const MAX_FILE = 100_000_000, MAX_INFLATED = 300_000_000, MAX_ENTRIES = 5000;
const tooBig = () => new Error("That file is too large to import.");
// Letterboxd keeps removed entries in deleted/ and orphaned/ folders; they aren't part of your profile.
const skipped = (name: string) => /(^|\/)(deleted|orphaned)\//.test(name);

/** Read a Letterboxd export from its zip or from the individual CSV files. */
export async function readLetterboxd(files: File[]): Promise<LbExport> {
  const texts: Record<string, string> = {};
  for (const f of files) {
    if (f.size > MAX_FILE) throw tooBig();
    if (f.name.toLowerCase().endsWith(".zip")) {
      let total = 0, count = 0;
      const z = unzipSync(new Uint8Array(await f.arrayBuffer()), {
        filter: (e) => {
          const n = e.name.toLowerCase();
          if (!n.endsWith(".csv") || skipped(n)) return false;
          total += e.originalSize;
          if (++count > MAX_ENTRIES || total > MAX_INFLATED) throw tooBig();
          return true;
        },
      });
      for (const [name, data] of Object.entries(z)) texts[name.toLowerCase()] = strFromU8(data);
    } else if (f.name.toLowerCase().endsWith(".csv")) {
      texts[f.name.toLowerCase()] = await f.text();
    }
  }
  // Prefer the file at the top of the export over same-named files in subfolders.
  const get = (n: string) => texts[n] ?? Object.entries(texts).sort(([a], [b]) => a.split("/").length - b.split("/").length)
    .find(([k]) => k.endsWith("/" + n) && !skipped(k))?.[1];
  const films = new Map<string, LbFilm>();
  const film = (r: Record<string, string>) => {
    const title = (r.Name ?? "").trim();
    const year = Number(r.Year) || undefined;
    const k = `${title.toLowerCase()}|${year ?? ""}`;
    if (!films.has(k)) films.set(k, { title, year, watched: false, watchlist: false, liked: false, rating: null, diary: [] });
    return films.get(k)!;
  };
  for (const r of objects(parseCSV(get("watched.csv") ?? ""))) if (r.Name) film(r).watched = true;
  for (const r of objects(parseCSV(get("watchlist.csv") ?? ""))) if (r.Name) film(r).watchlist = true;
  for (const r of objects(parseCSV(get("ratings.csv") ?? ""))) if (r.Name) { const f = film(r); f.rating = lbRating(r.Rating); f.watched = true; }
  const likes = get("films.csv") ?? Object.entries(texts).find(([k]) => k.includes("likes/films.csv"))?.[1];
  for (const r of objects(parseCSV(likes ?? ""))) if (r.Name) film(r).liked = true;
  const reviewsByUri = new Map<string, Record<string, string>>();
  for (const r of objects(parseCSV(get("reviews.csv") ?? ""))) if (r.Name) reviewsByUri.set(r["Letterboxd URI"] || `${r.Name}|${r["Watched Date"]}`, r);
  for (const r of objects(parseCSV(get("diary.csv") ?? ""))) {
    if (!r.Name) continue;
    const key = r["Letterboxd URI"] || `${r.Name}|${r["Watched Date"]}`;
    const rev = reviewsByUri.get(key);
    reviewsByUri.delete(key);
    const date = isRealDate(r["Watched Date"]) ? r["Watched Date"] : r.Date;
    if (!isRealDate(date)) continue;
    const f = film(r);
    f.watched = true;
    f.diary.push({ date, rating: lbRating(r.Rating), rewatch: /yes/i.test(r.Rewatch), review: rev?.Review?.trim() ?? "" });
  }
  // Reviews with no matching diary row still become diary entries.
  for (const r of reviewsByUri.values()) {
    const date = isRealDate(r["Watched Date"]) ? r["Watched Date"] : r.Date;
    if (!isRealDate(date)) continue;
    const f = film(r);
    f.watched = true;
    f.diary.push({ date, rating: lbRating(r.Rating), rewatch: /yes/i.test(r.Rewatch), review: r.Review?.trim() ?? "" });
  }
  const lists: LbList[] = [];
  for (const [name, text] of Object.entries(texts)) {
    if (!/(^|\/)lists\//.test(name) || skipped(name)) continue;
    const rows = parseCSV(text);
    const metaHead = rows.findIndex((r) => r[0] === "Date" && r.includes("Name"));
    const meta = metaHead >= 0 ? Object.fromEntries(rows[metaHead].map((h, i) => [h, rows[metaHead + 1]?.[i] ?? ""])) : {};
    const itemsHead = rows.findIndex((r) => r[0] === "Position");
    if (itemsHead < 0) continue;
    const items = objects(rows.slice(itemsHead)).filter((r) => r.Name).map((r) => ({ title: r.Name.trim(), year: Number(r.Year) || undefined }));
    lists.push({ name: (meta.Name || name.split("/").pop()!.replace(/\.csv$/, "")).slice(0, 100), description: (meta.Description ?? "").slice(0, 1000), items });
  }
  return { films: [...films.values()].filter((f) => f.title), lists, files: Object.keys(texts) };
}

const codePoint = (n: number) => (n >= 1 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "");
const decodeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? codePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
    : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()]);

export interface MalEntry { malId: number; title: string; status: Status; progress: number; rating: number | null; rewatches: number; finished?: string; started?: string }

const MAL_STATUS: Record<string, Status> = { "watching": "watching", "completed": "completed", "on-hold": "paused", "dropped": "dropped", "plan to watch": "planning" };

/** Read a MyAnimeList anime export (.xml or .xml.gz). */
export async function readMal(file: File): Promise<MalEntry[]> {
  if (file.size > MAX_FILE) throw tooBig();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const gz = bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (gz) {
    // gzip stores the inflated size (mod 2^32) in its last four bytes.
    const n = bytes.length, size = (bytes[n - 4] | (bytes[n - 3] << 8) | (bytes[n - 2] << 16) | (bytes[n - 1] << 24)) >>> 0;
    if (size > MAX_INFLATED || size > bytes.length * 1100) throw tooBig();
  }
  const xml = gz ? strFromU8(gunzipSync(bytes)) : strFromU8(bytes);
  const anime = [...xml.matchAll(/<anime>([\s\S]*?)<\/anime>/g)].map((m) => m[1]);
  if (!anime.length) {
    if (/<manga>/.test(xml)) throw new Error("That's a manga list. Export your anime list instead.");
    throw new Error(/<myanimelist>/.test(xml) ? "No anime found in that file." : "That doesn't look like a MyAnimeList export.");
  }
  const t = (block: string, tag: string) => {
    const m = block.match(new RegExp(`<${tag}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${tag}>`));
    return decodeXml((m?.[1] ?? m?.[2] ?? "").trim());
  };
  const date = (v: string) => (isRealDate(v) ? v : undefined);
  return anime.map((a) => {
    const score = Number(t(a, "my_score"));
    return {
      malId: Number(t(a, "series_animedb_id")),
      title: t(a, "series_title"),
      status: MAL_STATUS[t(a, "my_status").toLowerCase()] ?? "planning",
      progress: Number(t(a, "my_watched_episodes")) || 0,
      rating: score >= 1 && score <= 10 ? score : null,
      rewatches: Number(t(a, "my_times_watched")) || 0,
      finished: date(t(a, "my_finish_date")),
      started: date(t(a, "my_start_date")),
    };
  }).filter((e) => e.malId > 0);
}
