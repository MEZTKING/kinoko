// Per-client budgets for the public API routes.
// In-memory, so each server instance counts separately: good enough to stop casual abuse of the TMDB key.
// Behind a CDN or on serverless, put a shared limiter (e.g. your platform's edge rate limiting) in front as well.
type Bucket = { used: number; reset: number };
const buckets = new Map<string, Bucket>();

// The client address as seen by the nearest trusted proxy. x-real-ip is set (not appended) by Vercel, nginx and most hosts;
// otherwise use the last x-forwarded-for hop, which the proxy appended, rather than the first, which the client controls.
export function clientIp(req: Request): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const hops = req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return hops?.length ? hops[hops.length - 1] : "local";
}

/** Spend `cost` from `name`'s budget for this client. Returns seconds to wait if over, else 0. */
export function spend(req: Request, name: string, cost: number, budget: number, windowMs: number): number {
  const now = Date.now();
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  const key = name + ":" + clientIp(req);
  let b = buckets.get(key);
  if (!b || b.reset <= now) { b = { used: 0, reset: now + windowMs }; buckets.set(key, b); }
  if (b.used + cost > budget) return Math.ceil((b.reset - now) / 1000);
  b.used += cost;
  return 0;
}

export function tooMany(wait: number) {
  return Response.json({ error: `Too many requests. Try again in ${wait}s.` }, { status: 429, headers: { "retry-after": String(wait) } });
}

/** Read a JSON body of at most `max` bytes. */
export async function readJson(req: Request, max: number): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const text = await req.text().catch(() => "");
  if (text.length > max) return null;
  try { return JSON.parse(text); } catch { return null; }
}
