import { trendingAnime, airingSchedule } from "@/lib/anilist";
import { trending, tmdbEnabled } from "@/lib/tmdb";

// Home-screen rails for the mobile app.
export async function GET() {
  const [anime, airing, films, series] = await Promise.all([
    trendingAnime(), airingSchedule(),
    tmdbEnabled() ? trending("movie") : Promise.resolve([]),
    tmdbEnabled() ? trending("tv") : Promise.resolve([]),
  ]);
  return Response.json({ anime, airing, films, series });
}
