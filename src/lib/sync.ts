"use client";
// Local-first sync. The Zustand store stays the source of truth for the UI; every change is
// recorded in a persisted pending queue and pushed to Supabase in the background.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useStore, type DiaryEntry, type LibraryEntry, type UserList } from "./store";
import { useAuth } from "./auth";
import { cleanMedia, diaryToRow, libToRow, listToRow, rowToDiary, rowToLib, rowToList, type DiaryRow, type LibraryRow, type ListRow, type ListItemRow, type ProfileRow } from "./db";

type Pending = { lib: string[]; libDel: string[]; diary: string[]; diaryDel: string[]; lists: string[]; listDel: string[] };
const PENDING_KEY = "kinoko-pending";
const emptyPending = (): Pending => ({ lib: [], libDel: [], diary: [], diaryDel: [], lists: [], listDel: [] });

let sb: SupabaseClient | null = null;
let userId: string | null = null;
let applying = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing: Promise<void> | null = null;
let failures = 0;
// Bumped whenever sync starts or stops, so work from an earlier session can tell it's stale and bail out.
let gen = 0;
let watching: (() => void) | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let lastPull = 0;
// Items edited while a flush is in flight; they stay queued after it finishes.
const touchedDuringFlush = new Set<string>();

function loadPending(): Pending {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? { ...emptyPending(), ...JSON.parse(raw) } : emptyPending();
  } catch {
    return emptyPending();
  }
}
function savePending(p: Pending) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(p)); } catch { /* storage full or blocked */ }
}
function mark(kind: keyof Pending, ids: string[]) {
  if (!ids.length) return;
  const p = loadPending();
  const opposite: Partial<Record<keyof Pending, keyof Pending>> = { lib: "libDel", libDel: "lib", diary: "diaryDel", diaryDel: "diary", lists: "listDel", listDel: "lists" };
  const o = opposite[kind]!;
  p[kind] = [...new Set([...p[kind], ...ids])];
  p[o] = p[o].filter((x) => !ids.includes(x));
  savePending(p);
}
const hasPending = (p: Pending) => Object.values(p).some((a) => a.length);

function diffMap<T>(next: Record<string, T>, prev: Record<string, T>) {
  const changed: string[] = [], removed: string[] = [];
  for (const k in next) if (next[k] !== prev[k]) changed.push(k);
  for (const k in prev) if (!(k in next)) removed.push(k);
  return { changed, removed };
}
const byId = <T extends { id: string }>(a: T[]) => Object.fromEntries(a.map((x) => [x.id, x]));

function schedule(delay = 700) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
}

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const isDataError = (code?: string) => !!code && (code.startsWith("22") || code.startsWith("23"));

/** Upsert rows in batches. Rows the database rejects as invalid are dropped (reported) so they can't block sync forever. */
async function upsertRows(table: string, rows: object[], onConflict: string): Promise<number> {
  if (!sb) return 0;
  let dropped = 0;
  for (const part of chunk(rows, 500)) {
    const { error } = await sb!.from(table).upsert(part, { onConflict });
    if (!error) continue;
    if (!isDataError(error.code)) throw error;
    for (const row of part) {
      const r = await sb!.from(table).upsert(row, { onConflict });
      if (r.error && !isDataError(r.error.code)) throw r.error;
      if (r.error) { dropped++; console.warn(`Kinoko: ${table} row rejected`, r.error.message, row); }
    }
  }
  return dropped;
}

export function flush(): Promise<void> {
  if (flushing) return flushing.then(() => flush());
  flushing = doFlush().finally(() => { flushing = null; });
  return flushing;
}

async function doFlush() {
  if (!sb || !userId) return;
  const p = loadPending();
  if (!hasPending(p)) { useAuth.getState().set({ sync: "synced", syncError: null }); return; }
  if (typeof navigator !== "undefined" && navigator.onLine === false) { useAuth.getState().set({ sync: "offline" }); return; }
  useAuth.getState().set({ sync: "syncing" });
  touchedDuringFlush.clear();
  const st = useStore.getState();
  const uid = userId, myGen = gen, client = sb;
  try {
    let dropped = 0;
    // Deletions first, so a delete-then-recreate lands in the right order.
    for (const keys of chunk(p.libDel, 200)) {
      const { error } = await sb.from("library_entries").delete().eq("user_id", uid).in("media_key", keys);
      if (error) throw error;
    }
    for (const ids of chunk(p.diaryDel, 200)) {
      const { error } = await sb.from("diary_entries").delete().in("id", ids);
      if (error) throw error;
    }
    for (const ids of chunk(p.listDel, 200)) {
      const { error } = await sb.from("lists").delete().in("id", ids);
      if (error) throw error;
    }
    dropped += await upsertRows("library_entries", p.lib.flatMap((k) => (st.library[k] ? [libToRow(st.library[k], uid)] : [])), "user_id,media_key");
    const diary = byId(st.diary);
    dropped += await upsertRows("diary_entries", p.diary.flatMap((id) => (diary[id] ? [diaryToRow(diary[id], uid)] : [])), "id");
    const lists = byId(st.lists);
    for (const id of p.lists) {
      const l = lists[id];
      if (!l) continue;
      const { error } = await sb.from("lists").upsert(listToRow(l, uid), { onConflict: "id" });
      if (error) throw error;
      const items = l.items.map((m, i) => ({ list_id: l.id, media: cleanMedia(m), position: i }));
      // Remove items no longer in the list: look up what's stored, then delete the difference in small batches
      // (a single "not in (…)" filter with every key can overflow the URL for big lists).
      const keep = new Set(items.map((i) => `${i.media.kind}:${i.media.id}`));
      const stored = await sb.from("list_items").select("media_key").eq("list_id", l.id);
      if (stored.error) throw stored.error;
      const gone = ((stored.data ?? []) as { media_key: string }[]).map((r) => r.media_key).filter((k) => !keep.has(k));
      for (const keys of chunk(gone, 100)) {
        const d = await sb.from("list_items").delete().eq("list_id", l.id).in("media_key", keys);
        if (d.error) throw d.error;
      }
      dropped += await upsertRows("list_items", items, "list_id,media_key");
    }
    // Signed out or switched account meanwhile: leave the queue alone.
    if (myGen !== gen || client !== sb) return;
    // Clear only what we pushed; anything changed meanwhile stays queued.
    const now = loadPending();
    const sent = p;
    for (const k of Object.keys(now) as (keyof Pending)[]) now[k] = now[k].filter((x) => !sent[k].includes(x) || stillChangedSince(k, x));
    savePending(now);
    failures = 0;
    useAuth.getState().set({
      sync: hasPending(now) ? "syncing" : "synced",
      syncError: dropped ? `${dropped} item${dropped > 1 ? "s" : ""} couldn't be saved to your account.` : null,
    });
    if (hasPending(now)) schedule(200);
  } catch (e) {
    if (myGen !== gen) return;
    failures++;
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message ?? "Sync failed";
    useAuth.getState().set({ sync: "error", syncError: msg });
    schedule(Math.min(60_000, 2_000 * 2 ** failures));
  }
}

function stillChangedSince(kind: keyof Pending, id: string) {
  return touchedDuringFlush.has(`${kind}:${id}`);
}

/**
 * Record every local change in the pending queue while the data belongs to an account (owner is set),
 * whether or not sync is running right now. Edits made while offline, while the session is being restored,
 * or during the first pull are therefore never lost. Safe to call more than once.
 */
export function watchLocalChanges() {
  if (watching) return;
  watching = useStore.subscribe((s, prev) => {
    if (applying || !s.owner || s.owner !== prev.owner) return;
    const lib = diffMap(s.library, prev.library);
    const di = diffMap(byId(s.diary), byId(prev.diary));
    const li = diffMap(byId(s.lists), byId(prev.lists));
    if (flushing) for (const [k, ids] of [["lib", lib.changed], ["diary", di.changed], ["lists", li.changed]] as const) ids.forEach((id) => touchedDuringFlush.add(`${k}:${id}`));
    mark("lib", lib.changed); mark("libDel", lib.removed);
    mark("diary", di.changed); mark("diaryDel", di.removed);
    mark("lists", li.changed); mark("listDel", li.removed);
    if (userId && lib.changed.length + lib.removed.length + di.changed.length + di.removed.length + li.changed.length + li.removed.length) schedule();
  });
}

async function selectAll<T>(table: string, select: string, uid: string, order: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb!.from(table).select(select).eq("user_id", uid).order(order).range(from, from + 999);
    if (error) throw error;
    out.push(...(data as T[]));
    if (!data || data.length < 1000) return out;
  }
}

type Remote = { library: Record<string, LibraryEntry>; diary: DiaryEntry[]; lists: UserList[] };

async function pull(uid: string): Promise<Remote> {
  const [lib, diary, lists] = await Promise.all([
    selectAll<LibraryRow>("library_entries", "*", uid, "media_key"),
    selectAll<DiaryRow>("diary_entries", "*", uid, "id"),
    selectAll<ListRow & { list_items: ListItemRow[] }>("lists", "*, list_items(*)", uid, "id"),
  ]);
  lastPull = Date.now();
  return {
    library: Object.fromEntries(lib.map((r) => { const e = rowToLib(r); return [e.key, e]; })),
    diary: diary.map(rowToDiary),
    lists: lists.map(rowToList),
  };
}

/** Server data, with local changes that haven't been pushed yet laid on top. */
function overlayPending(remote: Remote): Remote {
  const p = loadPending(), st = useStore.getState();
  const library = { ...remote.library };
  for (const k of p.libDel) delete library[k];
  for (const k of p.lib) if (st.library[k]) library[k] = st.library[k];
  const localDiary = byId(st.diary), localLists = byId(st.lists);
  const overlay = <T extends { id: string }>(rows: T[], changed: string[], removed: string[], local: Record<string, T>) => {
    const m = byId(rows);
    for (const id of removed) delete m[id];
    for (const id of changed) if (local[id]) m[id] = local[id];
    return Object.values(m);
  };
  const diary = overlay(remote.diary, p.diary, p.diaryDel, localDiary)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const lists = overlay(remote.lists, p.lists, p.listDel, localLists).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { library, diary, lists };
}

function applyRemote(remote: Remote, profile: ProfileRow | null) {
  applying = true;
  try {
    const s = useStore.getState();
    useStore.setState({
      ...overlayPending(remote), owner: userId,
      profile: profile ? { name: profile.display_name || profile.username, handle: profile.username, bio: profile.bio } : s.profile,
    });
  } finally {
    applying = false;
  }
}

/** Combine a guest's entry with the account's: the account's data wins, the guest's fills gaps. */
function mergeEntry(acct: LibraryEntry, guest: LibraryEntry): LibraryEntry {
  return {
    ...acct,
    status: acct.status === "planning" && guest.status !== "planning" ? guest.status : acct.status,
    progress: Math.max(acct.progress, guest.progress),
    rating: acct.rating ?? guest.rating,
    liked: acct.liked || guest.liked,
    rewatches: Math.max(acct.rewatches, guest.rewatches),
    completedAt: acct.completedAt ?? guest.completedAt,
  };
}

/** Start syncing for a signed-in user. Guest data on the device is merged into the account. */
export async function startSync(client: SupabaseClient, uid: string, profile: ProfileRow | null) {
  stopSync();
  watchLocalChanges();
  const myGen = gen;
  sb = client;
  userId = uid;
  useAuth.getState().set({ sync: "syncing", syncError: null });
  const st = useStore.getState();
  try {
    if (st.owner !== uid) {
      // Claim the data before any await, so edits made during the first sync are queued.
      const guest = st.owner ? null : { library: st.library, diary: st.diary, lists: st.lists };
      // Another account's data is on this device: drop it and its queue.
      savePending(emptyPending());
      useStore.setState(guest ? { owner: uid } : { owner: uid, library: {}, diary: [], lists: [] });
      if (guest) {
        // Merge per title rather than overwrite: pull the account first, then queue only what the guest adds.
        const remote = await pull(uid);
        if (myGen !== gen) return;
        const library: Record<string, LibraryEntry> = {};
        for (const [k, g] of Object.entries(guest.library)) {
          const a = remote.library[k];
          const merged = a ? mergeEntry(a, g) : g;
          if (!a || JSON.stringify(merged) !== JSON.stringify(a)) library[k] = { ...merged, updatedAt: new Date().toISOString() };
        }
        const knownDiary = new Set(remote.diary.map((d) => `${d.key}|${d.date}|${d.review}`));
        const diary = guest.diary.filter((d) => !knownDiary.has(`${d.key}|${d.date}|${d.review}`));
        const knownLists = new Set(remote.lists.map((l) => l.id));
        const lists = guest.lists.filter((l) => !knownLists.has(l.id));
        // Titles edited during the pull are already queued with their newest local version; leave those alone.
        const editing = new Set(loadPending().lib);
        for (const k of editing) delete library[k];
        mark("lib", Object.keys(library));
        mark("diary", diary.map((d) => d.id));
        mark("lists", lists.map((l) => l.id));
        // The overlay reads queued items from the store, so put the merged versions there first.
        applying = true;
        try { useStore.setState({ library: { ...useStore.getState().library, ...library } }); }
        finally { applying = false; }
        applyRemote(remote, profile);
      }
    }
    await flush();
    if (myGen !== gen) return;
    if (hasPending(loadPending()) && useAuth.getState().sync === "error") throw new Error(useAuth.getState().syncError ?? "Sync failed");
    const remote = await pull(uid);
    if (myGen !== gen) return;
    applyRemote(remote, profile);
    useAuth.getState().set({ sync: hasPending(loadPending()) ? "syncing" : "synced" });
    if (hasPending(loadPending())) schedule(200);
  } catch (e) {
    if (myGen !== gen) return;
    useAuth.getState().set({ sync: "error", syncError: e instanceof Error ? e.message : "Couldn't load your account" });
    // Retry the whole start (including the pull), with backoff.
    failures++;
    retryTimer = setTimeout(() => { if (myGen === gen) void startSync(client, uid, profile); }, Math.min(60_000, 2_000 * 2 ** failures));
  }
}

/** Fetch changes made on other devices (e.g. when the tab regains focus). Pending local changes are kept. */
export async function refresh(minAgeMs = 60_000) {
  if (!sb || !userId || Date.now() - lastPull < minAgeMs) return;
  const myGen = gen, uid = userId;
  try {
    await flush();
    if (myGen !== gen) return;
    const remote = await pull(uid);
    if (myGen !== gen) return;
    applyRemote(remote, null);
  } catch { /* the next refresh or edit will try again */ }
}

export function stopSync() {
  gen++;
  if (timer) clearTimeout(timer);
  if (retryTimer) clearTimeout(retryTimer);
  timer = null; retryTimer = null; sb = null; userId = null;
  useAuth.getState().set({ sync: "off" });
}

/** How many changes haven't reached the account yet. */
export const pendingCount = () => Object.values(loadPending()).reduce((n, a) => n + a.length, 0);

/** Sign-out: stop syncing and clear this account's data from the device. */
export function clearLocalAccountData() {
  stopSync();
  savePending(emptyPending());
  useStore.getState().reset();
}

// Browsers only; React Native defines `window` without event listeners.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("online", () => userId && schedule(100));
  window.addEventListener("focus", () => void refresh());
}

/** Let a host (e.g. the mobile app on resume) ask for a sync attempt. */
export const nudgeSync = () => { if (userId) { schedule(100); void refresh(); } };
