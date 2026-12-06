# Building the Kinoko tracker from source

Requirements: Node.js 20 or newer, npm, and the `zip` command (Linux or macOS).

```sh
npm ci
npm run build:extension
```

The Firefox build is written to `extension/dist/firefox` and `dist/kinoko-extension-firefox.zip`.
It is bundled with esbuild (`scripts/build-extension.mjs`) and not minified. Source files:

- `extension/src/*.ts`: the background script, content script, popup and page reading
- `src/lib/scrobble.ts`: title/season/episode parsing, shared with the Kinoko web app
