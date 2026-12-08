// Works out what's playing on the current page. Big streaming sites get their own rules; every other
// site is read from the information pages publish for search engines and the OS media controls.
import { cleanTitle, combine, episodeFromUrl, parseText, type Detected } from "../../src/lib/scrobble";
import type { SiteRule } from "./settings";

const ANIME_SITES = /(^|\.)(crunchyroll|hidive|funimation|9anime|aniwave|hianime|aniwatch|zoro|gogoanime|anitaku|animepahe|kickassanime|allanime|animekai|miruro|anix|animesuge|bilibili)\./i;

const text = (sel: string, root: ParentNode = document) => (root.querySelector(sel)?.textContent ?? "").replace(/\s+/g, " ").trim();
const first = (...sels: string[]) => sels.map((s) => text(s)).find(Boolean) ?? "";
const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[property="${name}"], meta[name="${name}"]`)?.content?.trim() ?? "";

/** Words for the site's own name, so "Show | Netflix" reads as "Show". */
export function siteWords(host = location.hostname): string[] {
  const base = host.replace(/^www\./, "").split(".");
  const name = base.length > 2 ? base[base.length - 2] : base[0];
  return [name.toLowerCase(), meta("og:site_name").toLowerCase().replace(/[^a-z0-9]/g, "")].filter(Boolean);
}

/** "Show" + "S1:E3 Pilot" → show, season, episode, episode name. */
function showAndLine(show: string, line: string): Detected | null {
  if (!show) return null;
  const ep = parseText(`${show} ${line}`);
  return ep?.episode ? { ...ep, title: show } : { title: show };
}

/** Rules for sites whose players hide the episode from the page title. */
const SITES: [RegExp, () => Detected | null][] = [
  [/netflix\.com$/, () => {
    const box = document.querySelector('[data-uia="video-title"]');
    if (!box) return null;
    const show = text("h4", box);
    const line = [...box.querySelectorAll("span")].map((s) => s.textContent?.trim()).filter(Boolean).join(" ");
    return show ? showAndLine(show, line) : { title: box.textContent?.trim() ?? "" };
  }],
  [/disneyplus\.com$/, () => showAndLine(first(".title-field", '[data-testid="playback-title"]', ".title-bug-container h1"), first(".subtitle-field", '[data-testid="playback-subtitle"]'))],
  [/(primevideo|amazon)\.[a-z.]+$/, () => showAndLine(first(".atvwebplayersdk-title-text"), first(".atvwebplayersdk-subtitle-text"))],
  [/(^|\.)max\.com$|hbomax\.com$/, () => showAndLine(first('[data-testid="player-ux-asset-title"]', '[data-testid="player-ux-asset-subtitle"]'), first('[data-testid="player-ux-season-episode"]'))],
  [/hulu\.com$/, () => showAndLine(first(".PlayerMetadata__titleText", '[data-testid="player-title"]'), first(".PlayerMetadata__subTitle", '[data-testid="player-subtitle"]'))],
  [/paramountplus\.com$/, () => showAndLine(first(".controls-top-bar .title", '[class*="top-menu-title"]'), first(".controls-top-bar .subtitle", '[class*="top-menu-subtitle"]'))],
  [/peacocktv\.com$/, () => showAndLine(first('[data-testid="playback-title"]', ".playback-header__title"), first('[data-testid="playback-subtitle"]', ".playback-header__subtitle"))],
  [/tv\.apple\.com$/, () => showAndLine(first('[data-testid="player-title"]', ".product-header__title"), first('[data-testid="player-subtitle"]'))],
  [/crunchyroll\.com$/, () => showAndLine(first(".show-title-link h4", '[data-t="show-title-link"] h4', ".current-media-parent-ref .title"), first("h1.title", '[data-t="episode-title"]', "h1"))],
  [/youtube\.com$/, () => parseText(first("h1.ytd-watch-metadata", "#title h1"), ["youtube"])],
];

/** schema.org data many sites include for search engines (TVEpisode, Movie). */
function fromJsonLd(): Detected | null {
  const items: Record<string, unknown>[] = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const j = JSON.parse(s.textContent ?? "");
      const walk = (x: unknown) => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === "object") {
          items.push(x as Record<string, unknown>);
          const g = (x as Record<string, unknown>)["@graph"];
          if (g) walk(g);
        }
      };
      walk(j);
    } catch { /* not valid JSON: skip */ }
  }
  const name = (x: unknown) => (x && typeof x === "object" ? String((x as { name?: unknown }).name ?? "") : "");
  const types = (x: Record<string, unknown>) => [x["@type"]].flat().map(String);
  const ep = items.find((x) => types(x).some((t) => /Episode$/.test(t)));
  if (ep) {
    const season = ep.partOfSeason as Record<string, unknown> | undefined;
    const series = name(ep.partOfSeries) || name(season?.partOfSeries);
    return {
      title: series,
      season: Number(season?.seasonNumber) || undefined,
      episode: Number(ep.episodeNumber) || undefined,
      episodeTitle: name(ep) || undefined,
    };
  }
  const film = items.find((x) => types(x).includes("Movie"));
  if (film) return { title: name(film), year: Number(String(film.dateCreated ?? film.datePublished ?? "").slice(0, 4)) || undefined, kind: "movie" };
  return null;
}

/** What the page told the OS media controls (lock screen, media keys). Most players set this. */
function fromMediaSession(): Detected | null {
  const md = navigator.mediaSession?.metadata;
  if (!md?.title) return null;
  const own = parseText(md.title, siteWords());
  const show = md.album || md.artist;
  if (own?.title && own.episode) return own;
  if (show && own?.episode) return { ...own, title: show };
  if (show) return { ...parseText(`${show} ${md.title}`, siteWords()), title: show, episodeTitle: md.title };
  return own;
}

function fromOpenGraph(): Detected | null {
  const t = meta("og:title");
  if (!t) return null;
  const p = parseText(t, siteWords());
  const type = meta("og:type");
  const series = meta("video:series");
  if (series && p) return { ...p, title: series };
  if (p && type === "video.movie") p.kind = "movie";
  return p;
}

/**
 * The episode highlighted in the site's episode list (the one playing). Only looks inside elements
 * whose class or id mentions "episode", at items marked current, active or selected.
 */
function fromEpisodeList(): Detected | null {
  const marked = document.querySelectorAll<HTMLElement>(
    '[class*="episode" i] [aria-current]:not([aria-current="false"]), [id*="episode" i] [aria-current]:not([aria-current="false"]),' +
    ' [class*="episode" i] .active, [class*="episode" i] .current, [class*="episode" i] .selected, [class*="episode" i] [aria-selected="true"],' +
    ' [id*="episode" i] .active, [id*="episode" i] .current, [id*="episode" i] [aria-selected="true"]');
  const nums = new Set<number>();
  for (const el of marked) {
    const m = /^\s*(?:ep(?:isode)?\.?\s*)?(\d{1,4})\b/i.exec(el.textContent ?? "");
    if (m) nums.add(Number(m[1]));
  }
  // Exactly one candidate, or it's not safe to guess.
  return nums.size === 1 ? { title: "", episode: [...nums][0] } : null;
}

const fromUrl = (): Detected | null => {
  const e = episodeFromUrl(location.href);
  return e ? { title: "", ...e } : null;
};

/** Read an episode number from text like "10 Guren Dances", "EP 10", "Episode 10", "S2 E5". */
export function episodeIn(text: string): { season?: number; episode?: number } {
  const p = parseText(`x ${text}`);
  if (p?.episode) return { season: p.season, episode: p.episode };
  const n = /(\d{1,4})/.exec(text);
  return n ? { episode: Number(n[1]) } : {};
}

/** What the spots you picked on this site say. */
function fromRule(rule: SiteRule | undefined): Detected | null {
  if (!rule) return null;
  const titleText = rule.title ? text(rule.title) : "";
  const epText = rule.episode ? text(rule.episode) : "";
  if (!titleText && !epText) return null;
  const fromTitle = titleText ? parseText(titleText, siteWords()) : null;
  const ep = epText ? episodeIn(epText) : {};
  return {
    title: fromTitle?.title ?? "",
    season: ep.season ?? fromTitle?.season,
    episode: ep.episode ?? fromTitle?.episode,
  };
}

/** A CSS selector that finds this element again on later pages of the same site. */
export function selectorFor(el: Element): string {
  const ok = (s: string) => { try { return document.querySelectorAll(s).length === 1 && document.querySelector(s) === el; } catch { return false; } };
  // Generated names ("css-1x2y3z", "sc-abc123") change between visits: skip them.
  const stable = (c: string) => /^[a-z][\w-]{1,40}$/i.test(c) && !/\d{3,}|^(css|sc|jsx|svelte|emotion)-|[A-Z0-9]{5,}/.test(c);
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur !== document.documentElement) {
    const id = cur.id && /^[a-z][\w-]*$/i.test(cur.id) && !/\d{3,}/.test(cur.id) ? `#${CSS.escape(cur.id)}` : "";
    if (id) { parts.unshift(id); if (ok(parts.join(" > "))) return parts.join(" > "); }
    else {
      const attr = ["data-testid", "data-uia", "data-t", "itemprop", "aria-label"].find((a) => cur!.getAttribute(a));
      let part = cur.tagName.toLowerCase();
      if (attr) part += `[${attr}="${CSS.escape(cur.getAttribute(attr)!)}"]`;
      else {
        const cls = [...cur.classList].filter(stable).slice(0, 2);
        if (cls.length) part += cls.map((c) => `.${CSS.escape(c)}`).join("");
      }
      const parent: Element | null = cur.parentElement;
      if (parent && !attr) {
        const same = [...parent.children].filter((c) => c.tagName === cur!.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`;
      }
      parts.unshift(part);
      if (ok(parts.join(" > "))) return parts.join(" > ");
    }
    cur = cur.parentElement;
  }
  return parts.join(" > ");
}

/** Text the user highlighted on the page, read as a title and episode. */
export function fromSelection(): Detected | null {
  const s = window.getSelection()?.toString().trim() ?? "";
  if (!s || s.length > 300) return null;
  const p = parseText(s, siteWords());
  return p ? { ...p, title: cleanTitle(p.title) } : null;
}

/** Everything this page says about what's playing, best source first. */
export function detect(rule?: SiteRule): Detected | null {
  const host = location.hostname;
  const words = siteWords();
  const site = SITES.find(([re]) => re.test(host));
  let fromSite: Detected | null = null;
  try { fromSite = site ? site[1]() : null; } catch { /* the site changed its page: use the general rules */ }
  const found = combine(
    fromRule(rule),
    fromSite,
    fromJsonLd(),
    fromMediaSession(),
    fromOpenGraph(),
    parseText(document.title, words),
    parseText(first("h1"), words),
    // Weakest hints last: only used when nothing above gave an episode number.
    fromUrl(),
    fromEpisodeList(),
  );
  if (!found) return null;
  if (!found.kind && ANIME_SITES.test(host + ".")) found.kind = "anime";
  // A title that's only the site's name means nothing was found.
  if (words.some((w) => found.title.toLowerCase().replace(/[^a-z0-9]/g, "") === w)) found.title = "";
  return found;
}
