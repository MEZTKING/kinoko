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
let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing: Promise<void> | null = null;
let failures = 0;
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
  const uid = userId;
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
      const keys = items.map((i) => `${i.media.kind}:${i.media.id}`);
      let del = sb.from("list_items").delete().eq("list_id", l.id);
      if (keys.length) del = del.not("media_key", "in", `(${keys.map((k) => `"${k}"`).join(",")})`);
      const d = await del;
      if (d.error) throw d.error;
      dropped += await upsertRows("list_items", items, "list_id,media_key");
    }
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
    failures++;
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message ?? "Sync failed";
    useAuth.getState().set({ sync: "error", syncError: msg });
    schedule(Math.min(60_000, 2_000 * 2 ** failures));
  }
}

function stillChangedSince(kind: keyof Pending, id: string) {
  return touchedDuringFlush.has(`${kind}:${id}`);
}

function subscribe() {
  unsub?.();
  unsub = useStore.subscribe((s, prev) => {
    if (applying || !userId) return;
    const lib = diffMap(s.library, prev.library);
    const di = diffMap(byId(s.diary), byId(prev.diary));
    const li = diffMap(byId(s.lists), byId(prev.lists));
    if (flushing) for (const [k, ids] of [["lib", lib.changed], ["diary", di.changed], ["lists", li.changed]] as const) ids.forEach((id) => touchedDuringFlush.add(`${k}:${id}`));
    mark("lib", lib.changed); mark("libDel", lib.removed);
    mark("diary", di.changed); mark("diaryDel", di.removed);
    mark("lists", li.changed); mark("listDel", li.removed);
    if (lib.changed.length + lib.removed.length + di.changed.length + di.removed.length + li.changed.length + li.removed.length) schedule();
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

async function pull(uid: string) {
  const [lib, diary, lists] = await Promise.all([
    selectAll<LibraryRow>("library_entries", "*", uid, "media_key"),
    selectAll<DiaryRow>("diary_entries", "*", uid, "id"),
    selectAll<ListRow & { list_items: ListItemRow[] }>("lists", "*, list_items(*)", uid, "id"),
  ]);
  return {
    library: Object.fromEntries(lib.map((r) => { const e = rowToLib(r); return [e.key, e]; })) as Record<string, LibraryEntry>,
    diary: diary.map(rowToDiary) as DiaryEntry[],
    lists: lists.map(rowToList) as UserList[],
  };
}

function applyRemote(remote: Awaited<ReturnType<typeof pull>>, profile: ProfileRow | null) {
  applying = true;
  try {
    const s = useStore.getState();
    useStore.setState({
      library: remote.library, diary: remote.diary, lists: remote.lists, owner: userId,
      profile: profile ? { name: profile.display_name || profile.username, handle: profile.username, bio: profile.bio } : s.profile,
    });
  } finally {
    applying = false;
  }
}

/** Start syncing for a signed-in user. Merges guest data on first sign-in. */
export async function startSync(client: SupabaseClient, uid: string, profile: ProfileRow | null) {
  stopSync();
  sb = client;
  userId = uid;
  useAuth.getState().set({ sync: "syncing", syncError: null });
  const st = useStore.getState();
  try {
    if (st.owner && st.owner !== uid) {
      // Another account's data is on this device: drop it (and its queue) before loading ours.
      savePending(emptyPending());
    } else if (!st.owner) {
      // Guest data: queue all of it so it's added to the account.
      mark("lib", Object.keys(st.library));
      mark("diary", st.diary.map((d) => d.id));
      mark("lists", st.lists.map((l) => l.id));
    }
    useStore.setState({ owner: uid });
    await flush();
    if (hasPending(loadPending()) && useAuth.getState().sync === "error") throw new Error(useAuth.getState().syncError ?? "Sync failed");
    applyRemote(await pull(uid), profile);
    subscribe();
    useAuth.getState().set({ sync: "synced" });
  } catch (e) {
    subscribe();
    useAuth.getState().set({ sync: "error", syncError: e instanceof Error ? e.message : "Couldn't load your account" });
    schedule(5_000);
  }
}

export function stopSync() {
  unsub?.(); unsub = null;
  if (timer) clearTimeout(timer);
  timer = null; sb = null; userId = null;
  useAuth.getState().set({ sync: "off" });
}

/** Sign-out: stop syncing and clear this account's data from the device. */
export function clearLocalAccountData() {
  stopSync();
  savePending(emptyPending());
  useStore.getState().reset();
}

// Browsers only; React Native defines `window` without event listeners.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("online", () => userId && schedule(100));

/** Let a host (e.g. the mobile app on resume) ask for a sync attempt. */
export const nudgeSync = () => { if (userId) schedule(100); };
