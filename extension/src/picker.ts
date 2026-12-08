// "Pick on page": click (or highlight) the show's name and the episode number on the page itself.
// The panel fills in what it reads, saves it as watched, and can remember those spots for this site,
// so later episodes there are captured automatically.
import { cleanTitle, parseText } from "../../src/lib/scrobble";
import { detect, episodeIn, fromSelection, selectorFor, siteWords } from "./page";
import { getSettings, setSettings, type Msg, type SiteRule } from "./settings";

const CSS = `
:host { all: initial; }
* { box-sizing: border-box; font: 14px/1.4 system-ui, sans-serif; }
.box { position: fixed; pointer-events: none; z-index: 2147483646; border: 2px solid #e8b04b; background: rgba(232,176,75,.15); border-radius: 4px; display: none; }
.tip { position: fixed; left: 50%; top: 14px; transform: translateX(-50%); z-index: 2147483647; background: #e8b04b; color: #1a1306; padding: 8px 14px; border-radius: 999px; font-weight: 600; display: none; box-shadow: 0 6px 24px rgba(0,0,0,.4); }
.panel { position: fixed; right: 16px; bottom: 16px; width: 320px; z-index: 2147483647; background: #0c0e13; color: #eef0f4; border: 1px solid #2a2f3c; border-radius: 14px; padding: 14px; box-shadow: 0 12px 40px rgba(0,0,0,.55); }
h2 { margin: 0 0 10px; font-size: 15px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; }
label { display: block; color: #9aa1b0; font-size: 12px; margin: 8px 0 4px; }
.row { display: flex; gap: 6px; align-items: center; }
input[type=text], input[type=number] { flex: 1; min-width: 0; background: #151821; color: #eef0f4; border: 1px solid #2a2f3c; border-radius: 8px; padding: 7px 8px; }
input:focus { outline: 2px solid #e8b04b; outline-offset: -1px; }
input[type=number] { width: 64px; flex: none; }
button { border: 0; border-radius: 8px; padding: 7px 10px; cursor: pointer; background: #1e222d; color: #eef0f4; white-space: nowrap; }
button:hover { filter: brightness(1.15); }
button.primary { background: #e8b04b; color: #1a1306; font-weight: 600; width: 100%; padding: 9px; margin-top: 12px; }
button.x { background: none; color: #9aa1b0; padding: 2px 6px; font-size: 16px; }
.check { display: flex; gap: 6px; align-items: center; color: #9aa1b0; font-size: 13px; margin-top: 10px; cursor: pointer; }
.note { color: #9aa1b0; font-size: 12px; margin-top: 8px; }
.ok { color: #5cc48a; }
.link { background: none; color: #9aa1b0; padding: 0; text-decoration: underline; font-size: 12px; }
`;

let open: (() => void) | null = null;

/** The panel's markup, built from fixed parts (no page text is ever parsed as HTML). */
function buildPanel(): DocumentFragment {
  const tpl = document.createElement("template");
  const html = `<div class="box"></div><div class="tip"></div>
    <div class="panel" role="dialog" aria-label="Kinoko: save what you watched">
      <h2>Save to Kinoko <button class="x" data-a="close" aria-label="Close">✕</button></h2>
      <label for="t">Show or film</label>
      <div class="row"><input id="t" type="text" placeholder="Click Pick, then the name on the page"><button data-a="pick-title">Pick</button></div>
      <label for="e">Season and episode</label>
      <div class="row"><input id="s" type="number" min="1" placeholder="S" aria-label="Season"><input id="e" type="number" min="1" placeholder="Ep" aria-label="Episode"><button data-a="pick-ep">Pick</button></div>
      <label class="check"><input id="r" type="checkbox" checked> Remember these spots on <span class="host"></span></label>
      <button class="primary" data-a="save">Save as watched</button>
      <p class="note" id="n">Tip: you can also drag across text to pick it.</p>
      <button class="link" data-a="forget">Forget the spots picked on <span class="host"></span></button>
    </div>`;
  const doc = new DOMParser().parseFromString(html, "text/html");
  tpl.content.append(...doc.body.childNodes);
  return tpl.content;
}

export async function openPicker() {
  if (open) return;
  const settings = await getSettings();
  const host = location.hostname.replace(/^www\./, "");
  const rule: SiteRule = { ...settings.rules[host] };
  const found = fromSelection() ?? detect(rule);

  const root = document.createElement("kinoko-picker");
  const shadow = root.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = CSS;
  shadow.append(style, buildPanel());
  shadow.querySelectorAll(".host").forEach((el) => { el.textContent = host; });
  (shadow.querySelector('[data-a="forget"]') as HTMLElement).hidden = !settings.rules[host];
  document.documentElement.append(root);
  const $ = <T extends HTMLElement>(sel: string) => shadow.querySelector(sel) as T;
  const box = $<HTMLDivElement>(".box"), tip = $<HTMLDivElement>(".tip"), note = $<HTMLParagraphElement>("#n");
  const title = $<HTMLInputElement>("#t"), season = $<HTMLInputElement>("#s"), episode = $<HTMLInputElement>("#e"), remember = $<HTMLInputElement>("#r");
  title.value = found?.title ?? "";
  if (found?.season) season.value = String(found.season);
  if (found?.episode) episode.value = String(found.episode);

  // --- picking -------------------------------------------------------------------------------------
  let mode: "title" | "ep" | null = null;
  const outline = (el: Element | null) => {
    if (!el || el === root) { box.style.display = "none"; return; }
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: "block", left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
  };
  const onMove = (e: MouseEvent) => { if (mode) outline(e.target as Element); };
  const onClick = (e: MouseEvent) => {
    if (!mode || e.composedPath().includes(root)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const sel = window.getSelection();
    const picked = sel?.toString().trim();
    const el = (picked && sel?.anchorNode?.parentElement) || (e.target as Element);
    const text = (picked || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (mode === "title") {
      const p = parseText(text, siteWords());
      title.value = cleanTitle(p?.title || text, siteWords());
      if (p?.episode && !episode.value) episode.value = String(p.episode);
      if (p?.season && !season.value) season.value = String(p.season);
      if (!picked) rule.title = selectorFor(el);
    } else {
      const p = episodeIn(text);
      if (p.episode) episode.value = String(p.episode);
      if (p.season) season.value = String(p.season);
      if (!picked) rule.episode = selectorFor(el);
      note.textContent = p.episode ? `Read episode ${p.episode} from "${text.slice(0, 40)}"` : `No number in "${text.slice(0, 40)}". Type it instead.`;
    }
    stopPicking();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { if (mode) stopPicking(); else close(); } };
  const startPicking = (m: "title" | "ep") => {
    mode = m;
    tip.textContent = m === "title" ? "Click the show's name on the page (Esc to cancel)" : "Click the episode number on the page (Esc to cancel)";
    tip.style.display = "block";
  };
  function stopPicking() { mode = null; tip.style.display = "none"; outline(null); }
  window.addEventListener("mousemove", onMove, true);
  window.addEventListener("click", onClick, true);
  window.addEventListener("keydown", onKey, true);

  function close() {
    window.removeEventListener("mousemove", onMove, true);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("keydown", onKey, true);
    root.remove();
    open = null;
  }
  open = close;

  shadow.addEventListener("click", async (e) => {
    const a = (e.target as HTMLElement).closest("[data-a]")?.getAttribute("data-a");
    if (a === "close") close();
    if (a === "pick-title") startPicking("title");
    if (a === "pick-ep") startPicking("ep");
    if (a === "forget") {
      const s = await getSettings();
      const rules = { ...s.rules };
      delete rules[host];
      await setSettings({ rules });
      note.textContent = `Forgot the spots on ${host}.`;
    }
    if (a === "save") {
      const t = title.value.trim();
      if (!t) { title.focus(); note.textContent = "Add the name first (type it or click Pick)."; return; }
      const n = (v: string) => (/^\d+$/.test(v) ? Number(v) : undefined);
      if (remember.checked && (rule.title || rule.episode)) {
        const s = await getSettings();
        await setSettings({ rules: { ...s.rules, [host]: { ...s.rules[host], ...rule } } });
      }
      await chrome.runtime.sendMessage({ type: "saveFromPage", edit: { title: t, season: n(season.value), episode: n(episode.value) } } satisfies Msg);
      note.className = "note ok";
      note.textContent = remember.checked && (rule.title || rule.episode)
        ? "Saved. Next episodes on this site are captured automatically."
        : "Saved. It goes to Kinoko next time it's open.";
      setTimeout(close, 2200);
    }
  });
}
