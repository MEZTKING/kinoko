import type { Scrobble } from "../../src/lib/scrobble";

export interface Settings {
  enabled: boolean;
  /** Where Kinoko runs; finished episodes are handed to tabs on this address. */
  kinokoUrl: string;
  /** Sites (hostnames) where nothing is tracked. */
  paused: string[];
  /** Videos shorter than this many minutes are ignored (trailers, clips, ads). */
  minMinutes: number;
  /** Count it once this share of the video has been reached. */
  threshold: number;
  /** Spots you picked on a site's page that hold the show's name and the episode number. */
  rules: Record<string, SiteRule>;
}

export interface SiteRule { title?: string; episode?: string }

export const DEFAULTS: Settings = { enabled: true, kinokoUrl: "http://localhost:3000", paused: [], minMinutes: 5, threshold: 0.85, rules: {} };

export async function getSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get("settings");
  return { ...DEFAULTS, ...(settings as Partial<Settings> | undefined) };
}

export const setSettings = async (patch: Partial<Settings>) =>
  chrome.storage.local.set({ settings: { ...(await getSettings()), ...patch } });

export const originOf = (url: string) => { try { return new URL(url).origin; } catch { return ""; } };
export const hostOf = (url: string) => {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "") : ""; } catch { return ""; }
};

export type Msg =
  | { type: "watched"; info: Partial<Scrobble> | null; duration: number; url: string }
  | { type: "pageInfo" }
  | { type: "pick" }
  | { type: "saveFromPage"; edit: Partial<Scrobble> }
  | { type: "status" }
  | { type: "pull" }
  | { type: "ack"; ids: string[] }
  | { type: "deliver" }
  | { type: "saveNow"; tabId: number; edit?: Partial<Scrobble> }
  | { type: "edit"; id: string; patch: Partial<Scrobble> }
  | { type: "drop"; id: string };
