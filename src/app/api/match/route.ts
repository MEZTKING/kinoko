import { animeByMalIds } from "@/lib/anilist";
import { matchMovie, tmdbEnabled } from "@/lib/tmdb";

import { readJson, spend, tooMany } from "@/lib/ratelimit";

// Matches imported titles to catalogue entries. Each title costs one unit of a per-client budget
// (enough for a few thousand titles every ten minutes), so it can't be used as an open TMDB proxy.
async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (e) {
    // Upstream failure: tell the importer to retry rather than report titles as unmatched.
    console.warn("match:", e instanceof Error ? e.message : e);
    return Response.json({ error: "The catalogue didn't answer. Try again shortly." }, { status: 502, headers: { "retry-after": "15" } });
  }
}

async function handle(req: Request) {
  const body = (await readJson(req, 32_000)) as { type?: string; ids?: unknown[]; items?: unknown[] } | null;
  if (body?.type === "mal" && Array.isArray(body.ids)) {
    const ids = body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 50);
    const wait = spend(req, "match-mal", 1, 200, 600_000);  // one AniList call per batch
    if (wait) return tooMany(wait);
    return Response.json({ results: await animeByMalIds(ids) });
  }
  if (body?.type === "tmdb" && Array.isArray(body.items)) {
    if (!tmdbEnabled()) return Response.json({ error: "Film matching needs a TMDB key on the server." }, { status: 503 });
    const items = (body.items as { title?: unknown; year?: unknown }[]).slice(0, 40)
      .map((x) => ({ title: String(x.title ?? "").replace(/\s+/g, " ").trim().slice(0, 200), year: Number(x.year) || undefined }));
    const wait = spend(req, "match-tmdb", items.length, 3000, 600_000);
    if (wait) return tooMany(wait);
    const results = await pool(items, 6, (x) => (x.title ? matchMovie(x.title, x.year) : Promise.resolve(null)));
    return Response.json({ results });
  }
  return Response.json({ error: "Bad request" }, { status: 400 });
}
