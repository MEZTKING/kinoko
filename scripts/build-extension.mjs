// Builds the browser extension into extension/dist (load it unpacked) and dist/kinoko-extension.zip.
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";

const out = "extension/dist";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  entryPoints: { background: "extension/src/background.ts", content: "extension/src/content.ts", popup: "extension/src/popup.ts" },
  outdir: out,
  bundle: true,
  format: "iife",
  target: ["chrome120", "firefox121"],
  minify: process.argv.includes("--minify"),
  logLevel: "warning",
});
for (const f of ["manifest.json", "popup.html", "icons"]) cpSync(`extension/${f}`, `${out}/${f}`, { recursive: true });

mkdirSync("dist", { recursive: true });
rmSync("dist/kinoko-extension.zip", { force: true });
execFileSync("zip", ["-qr", "../../dist/kinoko-extension.zip", "."], { cwd: out });
console.log("Built extension/dist and dist/kinoko-extension.zip");
