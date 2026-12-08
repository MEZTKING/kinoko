# Kinoko

A diary for everything you watch: films, series and anime in one place.

- **Letterboxd-style:** half-star ratings, a dated diary with rewatches and reviews (with spoiler hiding), likes, a top four, and ranked or unranked lists.
- **MyAnimeList / AniList-style:** episode progress, the five statuses (Watching, Completed, Watchlist, On hold, Dropped), a seasonal chart, airing countdowns, and stats.

## Run it

**On Windows:** install Node.js 20+ from nodejs.org, download this repository, then double-click `start-kinoko.bat`. The first run installs and builds (about 5 minutes); later runs start in seconds. Keep the window open while you use Kinoko. `update-kinoko.bat` gets the latest version.

**Or host it free:** import this repository on vercel.com. Then put your Vercel address in the extension popup's "Kinoko address", and nothing needs to run on your computer. Your library is stored in the browser for each address, so use Google Drive sync to move it between them.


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

## Google Drive backup and sync (optional)

Your data is always saved on the device first. Connecting Google Drive keeps a copy in Drive's hidden app folder (Kinoko can't see any of your other files) and merges it with every device signed in to the same Google account. For each title, diary entry and list, the most recent change wins, and deletions carry across.

1. In Google Cloud Console, create a project and enable the **Google Drive API**.
2. Under APIs & Services → OAuth consent screen, add the scope `https://www.googleapis.com/auth/drive.appdata` and add yourself as a test user.
3. Credentials → Create OAuth client ID → **Web application**. Add `http://localhost:3000` (and your production URL) as authorized JavaScript origins. Put the ID in `.env.local` as `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
4. For the Android app: create another OAuth client ID of type **Android**, package `app.kinoko.mobile`, with your signing certificate's SHA-1 (`keytool -list -v -keystore android/app/debug.keystore -storepass android`). In its advanced settings, turn on **custom URI scheme**. Put the ID in `mobile/.env.local` as `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` and rebuild the APK.

Then use **Connect Google Drive** on the profile page (web) or the Profile tab (phone).

## Automatic episode tracking (browser extension)

`extension/` is a Chrome and Firefox extension that notices when you finish an episode or film on any site and saves it to your diary, with its season and episode.

- **How it decides:** a video longer than 5 minutes counts once you've actually played 40% of it and reached 85%. Skipping to the end doesn't count.
- **How it reads the page:** Netflix, Prime Video, Disney+, Max, Hulu, Paramount+, Peacock, Apple TV+, Crunchyroll and YouTube have their own rules. Every other site is read from its schema.org data, its media-controls info, its `og:title` and its page title. Players inside frames are handled.
- **Matching:** Kinoko looks the name up in the catalogue. Sure matches are saved and remembered; unsure ones wait on `/tracked` for you to pick. Anime seasons go to the right AniList entry. Episodes can be per season ("S2 E3") or counted from the start ("Episode 27").
- **Pick on page:** if a site isn't read correctly, open the popup, choose **Pick on page…**, and click the show's name and the episode number (or drag across text). With "Remember these spots" ticked, later episodes on that site are captured automatically. Highlighted text is also read when you open the popup.
- **Safety net:** a series that arrives without a usable episode number isn't marked finished. It waits on `/tracked` with "Which episode?".
- **Privacy:** nothing leaves your browser except to the Kinoko address set in the popup (default `http://localhost:3000`).

Build it with `npm run build:extension`. It writes:

- `dist/kinoko-extension-firefox.zip`: upload to addons.mozilla.org. Choose "On your own" to get a signed `.xpi` for your own Firefox, or "On this site" to list it publicly. Also upload `dist/kinoko-extension-source.zip` when asked for source code, since the scripts are bundled.
- `dist/kinoko-extension-chrome.zip` and `extension/dist/chrome`: for Chrome, Edge and Brave, open `chrome://extensions`, turn on Developer mode, then use Load unpacked.

`npx web-ext lint --source-dir extension/dist/firefox` runs the same checks as Mozilla's upload page. Film and series matching needs the TMDB key; anime works without it.

Every title page has an episode grid too, for ticking episodes by hand season by season.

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
