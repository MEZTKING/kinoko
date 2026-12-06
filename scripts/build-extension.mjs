// Builds the browser extension:
//   extension/dist/chrome, extension/dist/firefox  (load unpacked / temporary add-on)
//   dist/kinoko-extension-chrome.zip, dist/kinoko-extension-firefox.zip  (to install or upload)
//   dist/kinoko-extension-source.zip  (source for Firefox add-on review)
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const minify = process.argv.includes("--minify");
const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
const browsers = {
  // Chrome runs the background script as a service worker; Firefox as an event page.
  chrome: { ...manifest, background: { service_worker: "background.js" } },
  firefox: { ...manifest, background: { scripts: ["background.js"] } },
};
const zip = (cwd, out, files) => { rmSync(out, { force: true }); execFileSync("zip", ["-qr", out, ...files], { cwd }); };

rmSync("extension/dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
for (const [name, man] of Object.entries(browsers)) {
  const out = `extension/dist/${name}`;
  mkdirSync(out, { recursive: true });
  await build({
    entryPoints: { background: "extension/src/background.ts", content: "extension/src/content.ts", popup: "extension/src/popup.ts" },
    outdir: out, bundle: true, format: "iife", target: ["chrome120", "firefox140"],
    // Firefox reviewers read the built code: keep it readable there.
    minify: minify && name === "chrome", logLevel: "warning",
  });
  for (const f of ["popup.html", "icons"]) cpSync(`extension/${f}`, `${out}/${f}`, { recursive: true });
  if (name === "chrome") delete man.browser_specific_settings;
  writeFileSync(`${out}/manifest.json`, JSON.stringify(man, null, 2) + "\n");
  zip(out, `${process.cwd()}/dist/kinoko-extension-${name}.zip`, ["."]);
}
zip(".", `${process.cwd()}/dist/kinoko-extension-source.zip`, [
  "extension/src", "extension/manifest.json", "extension/popup.html", "extension/icons", "extension/tsconfig.json", "extension/BUILD.md",
  "src/lib/scrobble.ts", "scripts/build-extension.mjs", "package.json", "package-lock.json",
]);
console.log("Built extension/dist/{chrome,firefox} and dist/kinoko-extension-{chrome,firefox,source}.zip");
