// Runs in every page and frame. Watches <video> elements; when one is mostly played, reports what it
// was. On the Kinoko site itself, hands the finished episodes over to the app.
import { combine } from "../../src/lib/scrobble";
import { detect, fromSelection } from "./page";
import { openPicker } from "./picker";
import { getSettings, originOf, type Msg, type Settings } from "./settings";

let settings: Settings | null = null;
const load = async () => { settings = await getSettings(); };
/** Spots picked for this site with "Pick on page", if any. */
const rule = () => settings?.rules?.[location.hostname.replace(/^www\./, "")];
void load();
chrome.storage.onChanged.addListener((c) => { if (c.settings) void load(); });

type Track = { key: string; watched: number; last: number; reported: boolean };
const tracks = new WeakMap<HTMLVideoElement, Track>();

/** All videos, including ones inside open shadow roots (some players use them). */
function videos(root: Document | ShadowRoot = document, out: HTMLVideoElement[] = []): HTMLVideoElement[] {
  root.querySelectorAll("video").forEach((v) => out.push(v));
  root.querySelectorAll("*").forEach((el) => { if (el.shadowRoot) videos(el.shadowRoot, out); });
  return out;
}

function tick() {
  const s = settings;
  if (!s?.enabled || s.paused.includes(location.hostname.replace(/^www\./, ""))) return;
  // The Kinoko site itself is never tracked.
  if (originOf(s.kinokoUrl) === location.origin) return;
  for (const v of videos()) {
    const d = v.duration;
    if (!isFinite(d) || d < s.minMinutes * 60) continue;
    // A new episode in the same player (sites that move to the next episode without reloading).
    const key = `${location.href}|${Math.round(d)}|${v.currentSrc}`;
    let t = tracks.get(v);
    if (!t || t.key !== key) { t = { key, watched: 0, last: v.currentTime, reported: false }; tracks.set(v, t); }
    const step = v.currentTime - t.last;
    // Count only real playback, not jumps: a skip to the end doesn't count as watching.
    if (!v.paused && step > 0 && step < 5) t.watched += step;
    t.last = v.currentTime;
    if (!t.reported && t.watched >= d * 0.4 && v.currentTime >= d * s.threshold) {
      t.reported = true;
      report(d);
    }
  }
}

function report(duration: number) {
  // Inside a player frame the page around it knows the title; the background script asks it.
  const info = detect(rule());
  const msg: Msg = { type: "watched", info, duration, url: location.href };
  chrome.runtime.sendMessage(msg).catch(() => {});
}

setInterval(tick, 1000);

chrome.runtime.onMessage.addListener((msg: Msg, _sender, reply) => {
  // Highlighted text counts first: you chose it.
  if (msg.type === "pageInfo") { reply(window === window.top ? combine(fromSelection(), detect(rule())) : null); return; }
  if (msg.type === "pick" && window === window.top) void openPicker();
  if (msg.type === "deliver") void handOver();
});

// --- On the Kinoko site: pass finished episodes to the app -----------------------------------------

const isKinoko = () => !!settings && originOf(settings.kinokoUrl) === location.origin && !!document.querySelector('meta[name="kinoko-app"]');

async function handOver() {
  if (!isKinoko()) return;
  const items = await chrome.runtime.sendMessage({ type: "pull" } satisfies Msg).catch(() => []);
  window.postMessage({ source: "kinoko-ext", type: "scrobbles", items: items ?? [], version: chrome.runtime.getManifest().version }, location.origin);
}

if (window === window.top) {
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const d = e.data as { source?: string; type?: string; ids?: unknown };
    if (d?.source !== "kinoko-app") return;
    if (d.type === "hello") void load().then(handOver);
    if (d.type === "ack" && Array.isArray(d.ids)) chrome.runtime.sendMessage({ type: "ack", ids: d.ids.map(String) } satisfies Msg).catch(() => {});
  });
  // The app may have loaded before this script: say hello from this side too.
  void load().then(handOver);
}
