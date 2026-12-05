import { searchAnime } from "@/lib/anilist";
import { searchTmdb, tmdbEnabled } from "@/lib/tmdb";
import { spend, tooMany } from "@/lib/ratelimit";

// Catalogue search for the mobile app (keeps the TMDB key on the server).
export async function GET(req: Request) {
  // Normalised so the search cache isn't keyed on trivial variations.
  const q = (new URL(req.url).searchParams.get("q") ?? "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 100);
  if (q.length < 2) return Response.json({ anime: [], other: [], tmdb: tmdbEnabled() });
  const wait = spend(req, "search", 1, 60, 60_000);
  if (wait) return tooMany(wait);
  const [anime, other] = await Promise.all([searchAnime(q), tmdbEnabled() ? searchTmdb(q) : Promise.resolve([])]);
  return Response.json({ anime, other, tmdb: tmdbEnabled() });
}
