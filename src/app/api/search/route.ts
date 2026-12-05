import { searchAnime } from "@/lib/anilist";
import { searchTmdb, tmdbEnabled } from "@/lib/tmdb";

// Catalogue search for the mobile app (keeps the TMDB key on the server).
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (!q) return Response.json({ results: [] });
  const [anime, other] = await Promise.all([searchAnime(q), tmdbEnabled() ? searchTmdb(q) : Promise.resolve([])]);
  return Response.json({ anime, other, tmdb: tmdbEnabled() });
}
