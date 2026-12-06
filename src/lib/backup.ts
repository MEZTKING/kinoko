// A Kinoko backup and how to combine two of them (this device and another one, via Google Drive).
// Framework-free: shared by the web app and the mobile app.
import type { DiaryEntry, LibraryEntry, Profile, UserList } from "./store";

export interface Backup {
  app: "kinoko";
  version: 2;
  savedAt: string;
  profile: Profile;
  library: Record<string, LibraryEntry>;
  diary: DiaryEntry[];
  lists: UserList[];
  deleted: Record<string, string>;
}

type Data = Pick<Backup, "profile" | "library" | "diary" | "lists" | "deleted">;

export const toBackup = (d: Data): Backup => ({
  app: "kinoko", version: 2, savedAt: new Date().toISOString(),
  profile: d.profile, library: d.library, diary: d.diary, lists: d.lists, deleted: d.deleted ?? {},
});

/** Accepts this format and the older export files (version 1, no deletions). */
export function parseBackup(raw: unknown): Backup | null {
  const d = raw as Partial<Backup> | null;
  if (!d || d.app !== "kinoko" || typeof d.library !== "object" || !Array.isArray(d.diary)) return null;
  return {
    app: "kinoko", version: 2, savedAt: d.savedAt ?? "",
    profile: d.profile ?? { name: "You", handle: "you", bio: "" },
    library: d.library ?? {}, diary: d.diary, lists: Array.isArray(d.lists) ? d.lists : [], deleted: d.deleted ?? {},
  };
}

const newer = (a: string | undefined, b: string | undefined) => (a ?? "") >= (b ?? "");
const DAY = 864e5;

/**
 * Combine two copies. For each title, diary entry and list the most recently changed version wins,
 * and anything deleted after its last change stays deleted. Deletion records older than 180 days are dropped.
 */
export function mergeBackups(a: Data, b: Data): Data {
  const deleted: Record<string, string> = {};
  const cutoff = new Date(Date.now() - 180 * DAY).toISOString();
  for (const src of [a.deleted ?? {}, b.deleted ?? {}]) {
    for (const [k, t] of Object.entries(src)) if (t > cutoff && newer(t, deleted[k])) deleted[k] = t;
  }
  const gone = (tag: string, changedAt: string | undefined) => {
    const t = deleted[tag];
    return !!t && t >= (changedAt ?? "");
  };

  const library: Record<string, LibraryEntry> = {};
  for (const k of new Set([...Object.keys(a.library), ...Object.keys(b.library)])) {
    const x = a.library[k], y = b.library[k];
    const pick = !y ? x : !x ? y : newer(x.updatedAt, y.updatedAt) ? x : y;
    if (!gone(`lib:${k}`, pick.updatedAt)) library[k] = pick;
  }

  const stamp = (d: DiaryEntry) => d.updatedAt ?? d.createdAt;
  const diaryMap = new Map<string, DiaryEntry>();
  for (const d of [...a.diary, ...b.diary]) {
    const prev = diaryMap.get(d.id);
    if (!prev || newer(stamp(d), stamp(prev))) diaryMap.set(d.id, d);
  }
  const diary = [...diaryMap.values()]
    .filter((d) => !gone(`diary:${d.id}`, stamp(d)))
    .sort((x, y) => y.date.localeCompare(x.date) || y.createdAt.localeCompare(x.createdAt));

  const listMap = new Map<string, UserList>();
  for (const l of [...a.lists, ...b.lists]) {
    const prev = listMap.get(l.id);
    if (!prev || newer(l.updatedAt, prev.updatedAt)) listMap.set(l.id, l);
  }
  const lists = [...listMap.values()]
    .filter((l) => !gone(`list:${l.id}`, l.updatedAt))
    .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));

  // Profile: keep this device's unless it's still the default.
  const isDefault = (p: Profile) => p.name === "You" && p.handle === "you" && !p.bio;
  const profile = isDefault(a.profile) ? b.profile : a.profile;

  return { profile, library, diary, lists, deleted };
}

/** Do two copies hold the same data? (Used to skip writes that would change nothing.) */
export function sameData(a: Data, b: Data) {
  const canon = (d: Data) => JSON.stringify([
    d.profile,
    Object.keys(d.library).sort().map((k) => [k, d.library[k]]),
    [...d.diary].sort((x, y) => x.id.localeCompare(y.id)),
    [...d.lists].sort((x, y) => x.id.localeCompare(y.id)),
    Object.keys(d.deleted ?? {}).sort().map((k) => [k, d.deleted[k]]),
  ]);
  return canon(a) === canon(b);
}
