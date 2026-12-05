# Kinoko

A diary for everything you watch: films, series and anime in one place.

- **Letterboxd-style:** half-star ratings, a dated diary with rewatches and reviews (with spoiler hiding), likes, a top four, and ranked or unranked lists.
- **MyAnimeList / AniList-style:** episode progress, the five statuses (Watching, Completed, Watchlist, On hold, Dropped), a seasonal chart, airing countdowns, and stats.

## Run it

```bash
npm install
cp .env.example .env.local   # add your TMDB key to switch on films and series
npm run dev                  # http://localhost:3000
```

Anime works without any key (AniList's public API). Films and series need a free TMDB key.

## How it's built

- Next.js 16 (App Router, Cache Components) + Tailwind 4 + TypeScript
- `src/lib/anilist.ts`, `src/lib/tmdb.ts`: server-side API clients, cached with `"use cache"`. The TMDB key never reaches the browser.
- `src/lib/store.ts`: the user's library, diary, lists and profile (Zustand, saved to localStorage). Export and import live on the profile page.
- Japanese animation is taken from AniList and filtered out of TMDB results, so the same show isn't listed twice.

## Next steps

1. Accounts and a real database (Supabase: auth + Postgres). Replace the store's actions with server actions.
2. Social: follow people, an activity feed, likes and comments on reviews.
3. Import from Letterboxd (CSV) and MyAnimeList (XML export).
4. Mobile app (Expo / React Native) that reuses the same API.
