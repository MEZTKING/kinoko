import type { Detected, Scrobble } from "../../src/lib/scrobble";
import { getSettings, hostOf, setSettings, type Msg } from "./settings";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const send = (m: Msg) => chrome.runtime.sendMessage(m);

const label = (x: Pick<Scrobble, "season" | "episode">) =>
  x.episode == null ? "" : x.season ? `S${x.season} · E${x.episode}` : `Episode ${x.episode}`;

async function render() {
  const s = await getSettings();
  $("enabled").checked = s.enabled;
  $("url").value = s.kinokoUrl;
  const { queue } = await chrome.storage.local.get("queue");
  const q = (queue as Scrobble[] | undefined) ?? [];
  const ul = $<HTMLUListElement>("queue");
  ul.replaceChildren(...[...q].reverse().map((x) => {
    const li = document.createElement("li");
    const div = document.createElement("div");
    const a = document.createElement("p"); a.textContent = x.title || "Unknown title";
    const b = document.createElement("p"); b.className = "muted";
    b.textContent = [label(x), x.site, new Date(x.watchedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })].filter(Boolean).join(" · ");
    div.append(a, b);
    const del = document.createElement("button");
    del.className = "link"; del.textContent = "✕"; del.setAttribute("aria-label", `Don't save ${x.title}`);
    del.onclick = async () => { await send({ type: "drop", id: x.id }); void render(); };
    li.append(div, del);
    return li;
  }));
  $("empty").hidden = q.length > 0;
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const host = hostOf(tab?.url ?? "");
  const s = await getSettings();
  $("site").textContent = host || "Not a web page";
  $("pause").checked = s.paused.includes(host);
  const info: Detected | null = tab?.id != null
    ? await chrome.tabs.sendMessage(tab.id, { type: "pageInfo" } satisfies Msg, { frameId: 0 }).catch(() => null)
    : null;
  if (info) {
    $("title").value = info.title ?? "";
    if (info.season) $("season").value = String(info.season);
    if (info.episode) $("episode").value = String(info.episode);
  }
  if (!info?.title) $("hint").textContent = "Couldn't tell what's playing here. Type it in, or use Pick on page.";
  if (!host) $("pick").hidden = true;

  $("save").onclick = async () => {
    if (tab?.id == null) return;
    const n = (v: string) => (v ? Number(v) : undefined);
    const title = $("title").value.trim();
    if (!title) { $("title").focus(); return; }
    await send({ type: "saveNow", tabId: tab.id, edit: { title, season: n($("season").value), episode: n($("episode").value) } });
    $("hint").textContent = "Saved. It goes to Kinoko next time it's open."; $("hint").className = "ok";
    void render();
  };
  $("pick").onclick = async () => {
    if (tab?.id == null) return;
    await chrome.tabs.sendMessage(tab.id, { type: "pick" } satisfies Msg, { frameId: 0 }).catch(() => {});
    window.close();
  };
  $("pause").onchange = async () => {
    const cur = (await getSettings()).paused.filter((h) => h !== host);
    await setSettings({ paused: $("pause").checked ? [...cur, host] : cur });
  };
  $("enabled").onchange = () => setSettings({ enabled: $("enabled").checked });
  $("saveUrl").onclick = async () => {
    try {
      const u = new URL($("url").value.trim());
      await setSettings({ kinokoUrl: u.origin });
      $("url").value = u.origin;
    } catch { $("url").focus(); }
  };
  $("open").onclick = async () => {
    const { kinokoUrl } = await getSettings();
    await chrome.tabs.create({ url: `${kinokoUrl}/tracked` });
    window.close();
  };
  void render();
}

void init();
