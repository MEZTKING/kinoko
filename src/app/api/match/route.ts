import { animeByMalIds } from "@/lib/anilist";
import { matchMovie, tmdbEnabled } from "@/lib/tmdb";

// Matches imported titles to catalogue entries. Small batches per request; a light per-IP limit keeps it from being used as an open proxy.
const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > 60_000) { hits.set(ip, { n: 1, t: now }); return false; }
  h.n++;
  if (hits.size > 5000) hits.clear();
  return h.n > 120;
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (body?.type === "mal" && Array.isArray(body.ids)) {
    const ids = body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, 50);
    return Response.json({ results: await animeByMalIds(ids) });
  }
  if (body?.type === "tmdb" && Array.isArray(body.items)) {
    if (!tmdbEnabled()) return Response.json({ error: "Film matching needs a TMDB key on the server." }, { status: 503 });
    const items = (body.items as { title?: unknown; year?: unknown }[]).slice(0, 40)
      .map((x) => ({ title: String(x.title ?? "").slice(0, 200), year: Number(x.year) || undefined }));
    const results = await pool(items, 6, (x) => (x.title ? matchMovie(x.title, x.year) : Promise.resolve(null)));
    return Response.json({ results });
  }
  return Response.json({ error: "Bad request" }, { status: 400 });
}
