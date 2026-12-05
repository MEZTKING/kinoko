import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { startSync, flush, stopSync, clearLocalAccountData, pendingCount } from "@/lib/sync";
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
const mediaKeyOf = (r: Row) => { const m = r.media as { kind: string; id: string }; return `${m.kind}:${m.id}`; };

/** A tiny in-memory stand-in for the parts of supabase-js the sync engine uses. */
function fakeSupabase() {
  const db: Record<string, Row[]> = { library_entries: [], diary_entries: [], lists: [], list_items: [] };
  const log: string[] = [];
  let failNext = 0;
  const keyOf = (t: string, r: Row) =>
    t === "library_entries" ? `${r.user_id}|${mediaKeyOf(r)}` : t === "list_items" ? `${r.list_id}|${mediaKeyOf(r)}` : String(r.id);
  const withKey = (t: string, r: Row) => (t === "library_entries" || t === "list_items" || t === "diary_entries" ? { ...r, media_key: mediaKeyOf(r) } : r);
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let op: "select" | "delete" | "upsert" = "select";
    let payload: Row[] = [];
    let range: [number, number] | null = null;
    const b = {
      select: () => b,
      upsert: (rows: Row | Row[]) => { op = "upsert"; payload = Array.isArray(rows) ? rows : [rows]; return b; },
      delete: () => { op = "delete"; return b; },
      eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v); return b; },
      in: (c: string, v: unknown[]) => { filters.push((r) => v.includes(r[c])); return b; },
      not: (c: string, _op: string, list: string) => { const vals = list.slice(1, -1).split(",").map((s) => s.replace(/^"|"$/g, "")); filters.push((r) => !vals.includes(String(r[c]))); return b; },
      order: () => b,
      range: (a: number, z: number) => { range = [a, z]; return b; },
      then: (res: (v: unknown) => void) => {
        if (failNext > 0) { failNext--; return Promise.resolve({ data: null, error: { message: "network down", code: "PGRST000" } }).then(res); }
        log.push(`${op}:${table}`);
        const match = (r: Row) => filters.every((f) => f(r));
        if (op === "delete") { db[table] = db[table].filter((r) => !match(r)); return Promise.resolve({ data: null, error: null }).then(res); }
        if (op === "upsert") {
          for (const raw of payload) {
            const r = withKey(table, raw);
            const i = db[table].findIndex((x) => keyOf(table, x) === keyOf(table, r));
            if (i >= 0) db[table][i] = { ...db[table][i], ...r }; else db[table].push(r);
          }
          return Promise.resolve({ data: null, error: null }).then(res);
        }
        let rows = db[table].filter(match);
        if (table === "lists") rows = rows.map((l) => ({ ...l, list_items: db.list_items.filter((i) => i.list_id === l.id) }));
        if (range) rows = rows.slice(range[0], range[1] + 1);
        return Promise.resolve({ data: rows, error: null }).then(res);
      },
    };
    return b;
  };
  return { client: { from } as unknown as SupabaseClient, db, log, failOnce: (n = 1) => { failNext = n; } };
}

const anime = (id: string, title = `Anime ${id}`) => ({ kind: "anime" as const, id, title, poster: "https://s4.anilist.co/x.jpg", episodes: 12 });
const libRow = (uid: string, id: string, extra: Row = {}) => ({ user_id: uid, media: anime(id), media_key: `anime:${id}`, status: "planning", progress: 0, rating: null, liked: false, favorite: false, rewatches: 0, added_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", completed_at: null, ...extra });
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  stopSync();
  localStorage.clear();
  useStore.setState({ owner: null, library: {}, diary: [], lists: [], profile: { name: "You", handle: "you", bio: "" } });
  useAuth.setState({ sync: "off", syncError: null });
});

describe("sync", () => {
  it("adds guest data to the account on first sign-in", async () => {
    const st = useStore.getState();
    st.upsert(anime("1"), { status: "watching", progress: 3, rating: 8 });
    st.log({ media: anime("1"), date: "2026-12-01", rating: 8, liked: true, rewatch: false, review: "Good", spoiler: false, episode: 3 });
    const listId = st.createList("Faves");
    useStore.getState().toggleInList(listId, anime("1"));
    const fake = fakeSupabase();
    await startSync(fake.client, "u1", null);
    expect(fake.db.library_entries).toHaveLength(1);
    expect(fake.db.library_entries[0]).toMatchObject({ user_id: "u1", status: "watching", progress: 3, rating: 8 });
    expect(fake.db.diary_entries).toHaveLength(1);
    expect(fake.db.lists).toHaveLength(1);
    expect(fake.db.list_items).toHaveLength(1);
    expect(useStore.getState().owner).toBe("u1");
    expect(Object.keys(useStore.getState().library)).toEqual(["anime:1"]);
    expect(useAuth.getState().sync).toBe("synced");
  });

  it("pushes later edits and deletions, and list item removals", async () => {
    const fake = fakeSupabase();
    await startSync(fake.client, "u1", null);
    useStore.getState().upsert(anime("2"), { status: "planning" });
    const id = useStore.getState().createList("L");
    useStore.getState().toggleInList(id, anime("2"));
    useStore.getState().toggleInList(id, anime("3"));
    await flush();
    expect(fake.db.library_entries.map(mediaKeyOf)).toEqual(["anime:2"]);
    expect(fake.db.list_items).toHaveLength(2);
    useStore.getState().toggleInList(id, anime("2"));
    useStore.getState().remove("anime:2");
    await flush();
    expect(fake.db.library_entries).toHaveLength(0);
    expect(fake.db.list_items.map(mediaKeyOf)).toEqual(["anime:3"]);
    expect(JSON.parse(localStorage.getItem("kinoko-pending")!)).toEqual({ lib: [], libDel: [], diary: [], diaryDel: [], lists: [], listDel: [] });
  });

  it("keeps changes queued when the network fails, then retries", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fake = fakeSupabase();
    await startSync(fake.client, "u1", null);
    useStore.getState().upsert(anime("9"), { status: "completed", rating: 10 });
    fake.failOnce();
    await flush();
    expect(useAuth.getState().sync).toBe("error");
    expect(JSON.parse(localStorage.getItem("kinoko-pending")!).lib).toEqual(["anime:9"]);
    await vi.advanceTimersByTimeAsync(5_000);
    await tick();
    expect(fake.db.library_entries).toHaveLength(1);
    expect(useAuth.getState().sync).toBe("synced");
    vi.useRealTimers();
  });

  it("replaces another account's data instead of merging it", async () => {
    useStore.setState({ owner: "someone-else" });
    useStore.getState().upsert(anime("7"), { status: "completed" });
    const fake = fakeSupabase();
    fake.db.library_entries.push({ user_id: "u1", media: anime("1"), media_key: "anime:1", status: "planning", progress: 0, rating: null, liked: false, favorite: false, rewatches: 0, added_at: "2026-01-01", updated_at: "2026-01-01", completed_at: null });
    await startSync(fake.client, "u1", null);
    expect(fake.db.library_entries.map(mediaKeyOf)).toEqual(["anime:1"]);
    expect(Object.keys(useStore.getState().library)).toEqual(["anime:1"]);
  });

  it("strips poster URLs the database would reject", async () => {
    const fake = fakeSupabase();
    await startSync(fake.client, "u1", null);
    useStore.getState().upsert({ ...anime("4"), poster: "https://evil.example/x.png" }, { status: "planning" });
    await flush();
    expect((fake.db.library_entries[0].media as { poster?: string }).poster).toBeUndefined();
  });
  // Regression tests from the audit.
  it("keeps edits made while the first sync is still loading", async () => {
    useStore.setState({ owner: "u1" });
    const fake = fakeSupabase();
    fake.db.library_entries.push(libRow("u1", "1", { status: "watching", progress: 2 }));
    const started = startSync(fake.client, "u1", null);
    useStore.getState().upsert(anime("5"), { status: "watching", progress: 1 });
    await started;
    expect(Object.keys(useStore.getState().library).sort()).toEqual(["anime:1", "anime:5"]);
    await flush();
    expect(fake.db.library_entries.map(mediaKeyOf).sort()).toEqual(["anime:1", "anime:5"]);
  });

  it("queues edits made while signed out of the same account, and pushes them on sign-in", async () => {
    const fake = fakeSupabase();
    await startSync(fake.client, "u1", null);
    stopSync();  // session expired / offline launch
    useStore.getState().upsert(anime("6"), { status: "completed", rating: 9 });
    expect(pendingCount()).toBe(1);
    await startSync(fake.client, "u1", null);
    expect(fake.db.library_entries[0]).toMatchObject({ rating: 9 });
    expect(useStore.getState().library["anime:6"]?.rating).toBe(9);
  });

  it("merges a guest entry into the account's without overwriting it", async () => {
    useStore.getState().upsert(anime("1"), { status: "planning" });
    useStore.getState().upsert(anime("2"), { status: "watching", progress: 4 });
    const fake = fakeSupabase();
    fake.db.library_entries.push(libRow("u1", "1", { status: "completed", progress: 12, rating: 9, favorite: true }));
    await startSync(fake.client, "u1", null);
    const row = fake.db.library_entries.find((r) => mediaKeyOf(r) === "anime:1")!;
    expect(row).toMatchObject({ status: "completed", rating: 9, favorite: true, progress: 12 });
    expect(useStore.getState().library["anime:1"]).toMatchObject({ status: "completed", rating: 9 });
    expect(useStore.getState().library["anime:2"]).toMatchObject({ status: "watching", progress: 4 });
    expect(fake.db.library_entries).toHaveLength(2);
  });

  it("doesn't bring account data back after signing out mid-sync", async () => {
    useStore.setState({ owner: "u1" });
    const fake = fakeSupabase();
    fake.db.library_entries.push(libRow("u1", "1"));
    const started = startSync(fake.client, "u1", null);
    clearLocalAccountData();
    await started;
    expect(useStore.getState().owner).toBeNull();
    expect(useStore.getState().library).toEqual({});
  });

  it("removes many list items without one giant filter", async () => {
    const fake = fakeSupabase();
    await startSync(fake.client, "u1", null);
    const id = useStore.getState().createList("Big");
    useStore.getState().updateList(id, { items: Array.from({ length: 450 }, (_, i) => anime(String(i + 1))) });
    await flush();
    expect(fake.db.list_items).toHaveLength(450);
    useStore.getState().updateList(id, { items: [anime("1")] });
    await flush();
    expect(fake.db.list_items.map(mediaKeyOf)).toEqual(["anime:1"]);
  });
});
