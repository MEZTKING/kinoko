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

## Accounts, sync and social (optional)

Without Supabase settings Kinoko runs in guest mode: everything stays in the browser. To switch on accounts:

1. Create a Supabase project.
2. Run `supabase/migrations/20261205000000_init.sql` in the SQL editor (or `supabase db push` with the CLI).
3. Under Authentication → URL configuration, add `http://localhost:3000/auth/callback` (and your production URL) as redirect URLs.
4. Put the project URL and publishable key in `.env.local`.

Signing in merges the guest library into the account. Changes are saved locally first and synced in the background, so the app keeps working offline.

Signed-in members get public profiles (`/u/name`), follows, an activity feed, likes and comments on reviews, and shareable lists. Private profiles are hidden from everyone but their owner by row-level security.

## Import

`/import` reads a Letterboxd export (the `.zip` or single CSVs) or a MyAnimeList export (`.xml` or `.xml.gz`). It matches titles, shows a preview, and only fills gaps: entries you already have are not overwritten.

## Mobile app

`mobile/` is an Expo app that shares the store, sync, social and AniList code with the web app.

```bash
cd mobile
npm install
EXPO_PUBLIC_API_URL=http://<your-computer-ip>:3000 \
EXPO_PUBLIC_SUPABASE_URL=... EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... \
npx expo start
```

Films and series come through the web app's API, so the TMDB key stays on the server. Without `EXPO_PUBLIC_API_URL` the app runs anime-only and talks to AniList directly.

### Building an Android APK yourself

```bash
cd mobile
npx expo prebuild --platform android      # generates mobile/android (not committed)
cd android && ./gradlew assembleRelease   # needs JDK 17+, the Android SDK (platform 37, build-tools 37, NDK 27.1)
# → android/app/build/outputs/apk/release/app-release.apk
```

Set the `EXPO_PUBLIC_*` variables before building: they're baked into the APK. A release build is signed with the debug key unless you configure your own keystore (needed for the Play Store).

## Tests

```bash
npm test          # parsers and sync (vitest)
npm run test:db   # schema + row-level security against a local Postgres (run as a Postgres superuser)
node tests/e2e/signed-in.e2e.js   # signed-in browser flows against a fake Supabase (build and start the app with `NEXT_PUBLIC_SUPABASE_URL=https://kinoko-fake.supabase.co` first)
```
