// Keeps the list of finished episodes until a Kinoko tab picks them up.
import type { Detected, Scrobble } from "../../src/lib/scrobble";
import { combine, similarity } from "../../src/lib/scrobble";
import { getSettings, hostOf, originOf, type Msg } from "./settings";

const MAX = 500;

async function queue(): Promise<Scrobble[]> {
  const { queue } = await chrome.storage.local.get("queue");
  return (queue as Scrobble[] | undefined) ?? [];
}
async function saveQueue(q: Scrobble[]) {
  await chrome.storage.local.set({ queue: q.slice(-MAX) });
  await chrome.action.setBadgeText({ text: q.length ? String(q.length) : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#e8b04b" });
}
async function remember(items: Scrobble[]) {
  const { history } = await chrome.storage.local.get("history");
  await chrome.storage.local.set({ history: [...items, ...((history as Scrobble[] | undefined) ?? [])].slice(0, 30) });
}

const id = () => crypto.randomUUID();

/** Ask the tab's top page what's playing (a player in a frame often doesn't know). */
async function pageInfo(tabId: number): Promise<Detected | null> {
  try { return (await chrome.tabs.sendMessage(tabId, { type: "pageInfo" } satisfies Msg, { frameId: 0 })) ?? null; }
  catch { return null; }
}

async function add(item: Scrobble, force = false) {
  const q = await queue();
  // The same episode again within 6 hours is the same watch (a reload, or the end credits replayed).
  const recent = Date.now() - 6 * 3600_000;
  const { history } = await chrome.storage.local.get("history");
  const dup = [...q, ...((history as Scrobble[] | undefined) ?? [])].some((x) =>
    Date.parse(x.watchedAt) > recent && x.episode === item.episode && x.season === item.season && similarity(x.title, item.title) >= 0.9);
  if (dup && !force) return;
  await saveQueue([...q, item]);
  await deliver();
}

/** Tell any open Kinoko tab to collect the queue. */
async function deliver() {
  const s = await getSettings();
  const origin = originOf(s.kinokoUrl);
  if (!origin) return;
  const tabs = await chrome.tabs.query({ url: `${origin}/*` }).catch(() => []);
  for (const t of tabs) if (t.id != null) chrome.tabs.sendMessage(t.id, { type: "deliver" } satisfies Msg).catch(() => {});
}

async function fromTab(tabId: number, url: string, extra: Partial<Scrobble>, frameInfo: Detected | null, duration?: number): Promise<Scrobble> {
  const top = await pageInfo(tabId);
  const d = combine(top, frameInfo) ?? { title: "" };
  // A long video with no episode number is most likely a film.
  const kind = d.kind ?? (d.episode == null && duration && duration > 70 * 60 ? "movie" : undefined);
  return { id: id(), ...d, kind, site: hostOf(url), url, watchedAt: new Date().toISOString(), duration: duration ? Math.round(duration) : undefined, ...extra };
}

chrome.runtime.onMessage.addListener((msg: Msg, sender, reply) => {
  (async () => {
    switch (msg.type) {
      case "watched": {
        const tab = sender.tab;
        if (!tab?.id) return null;
        await add(await fromTab(tab.id, tab.url ?? msg.url, {}, (msg.info as Detected) ?? null, msg.duration));
        return null;
      }
      case "saveFromPage": {
        const tab = sender.tab;
        if (!tab?.id) return null;
        await add(await fromTab(tab.id, tab.url ?? "", msg.edit, null), true);
        return null;
      }
      case "saveNow": {
        const tab = await chrome.tabs.get(msg.tabId);
        await add(await fromTab(msg.tabId, tab.url ?? "", msg.edit ?? {}, null), true);
        return null;
      }
      case "pull": {
        // Only the Kinoko address chosen in settings may read what you watched.
        const s = await getSettings();
        if (!sender.url || originOf(sender.url) !== originOf(s.kinokoUrl)) return [];
        return queue();
      }
      case "ack": {
        const done = new Set(msg.ids);
        const q = await queue();
        await remember(q.filter((x) => done.has(x.id)));
        await saveQueue(q.filter((x) => !done.has(x.id)));
        return null;
      }
      case "edit": {
        const q = await queue();
        await saveQueue(q.map((x) => (x.id === msg.id ? { ...x, ...msg.patch } : x)));
        return null;
      }
      case "drop": {
        await saveQueue((await queue()).filter((x) => x.id !== msg.id));
        return null;
      }
      case "deliver": await deliver(); return null;
    }
    return null;
  })().then(reply, () => reply(null));
  return true;
});

chrome.runtime.onInstalled.addListener(async () => saveQueue(await queue()));
chrome.runtime.onStartup?.addListener(async () => saveQueue(await queue()));
