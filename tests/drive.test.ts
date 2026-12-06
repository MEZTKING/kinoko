import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/lib/store";
import { mergeBackups, parseBackup, toBackup, type Backup } from "@/lib/backup";
import { connectDrive, setupDrive, syncDrive, useDrive } from "@/lib/drive";

const show = (id: string) => ({ kind: "anime" as const, id, title: `Show ${id}`, episodes: 12 });
const entry = (id: string, updatedAt: string, extra = {}) => ({
  key: `anime:${id}`, media: show(id), status: "watching" as const, progress: 1, rating: null, liked: false, favorite: false,
  rewatches: 0, addedAt: "2026-01-01T00:00:00.000Z", updatedAt, ...extra,
});
const profile = { name: "You", handle: "you", bio: "" };
const data = (over: Partial<Backup> = {}) => ({ profile, library: {}, diary: [], lists: [], deleted: {}, ...over });

describe("mergeBackups", () => {
  it("keeps the most recently changed version of each title", () => {
    const a = data({ library: { "anime:1": entry("1", "2026-12-01T00:00:00Z", { progress: 3 }) } });
    const b = data({ library: { "anime:1": entry("1", "2026-12-02T00:00:00Z", { progress: 7 }), "anime:2": entry("2", "2026-12-01T00:00:00Z") } });
    const m = mergeBackups(a, b);
    expect(m.library["anime:1"].progress).toBe(7);
    expect(Object.keys(m.library).sort()).toEqual(["anime:1", "anime:2"]);
  });

  it("doesn't bring back something deleted on another device", () => {
    const a = data({ deleted: { "lib:anime:1": new Date().toISOString() } });
    const b = data({ library: { "anime:1": entry("1", "2026-01-01T00:00:00Z") } });
    expect(mergeBackups(a, b).library).toEqual({});
  });

  it("keeps a title re-added after it was deleted", () => {
    const a = data({ library: { "anime:1": entry("1", new Date().toISOString()) } });
    const b = data({ deleted: { "lib:anime:1": "2026-01-01T00:00:00Z" } });
    expect(Object.keys(mergeBackups(a, b).library)).toEqual(["anime:1"]);
  });

  it("reads old export files", () => {
    const old = { app: "kinoko", version: 1, profile, library: {}, diary: [], lists: [] };
    expect(parseBackup(old)?.deleted).toEqual({});
    expect(parseBackup({ app: "other" })).toBeNull();
  });
});

/** A fake of the four Drive endpoints Kinoko uses. */
function fakeDrive(initial: Backup | null) {
  let file: { id: string; body: string } | null = initial ? { id: "f1", body: JSON.stringify(initial) } : null;
  const calls: string[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    calls.push(`${method} ${url.split("?")[0]}`);
    if ((init.headers as Record<string, string>).Authorization !== "Bearer t0k") return new Response("", { status: 401 });
    if (method === "GET" && url.includes("alt=media")) return new Response(file!.body);
    if (method === "GET") return Response.json({ files: file ? [{ id: file.id }] : [] });
    if (method === "PATCH") { file = { id: file!.id, body: String(init.body) }; return Response.json({}); }
    if (method === "POST") {
      const body = String(init.body);
      const json = body.split("\r\n\r\n")[2].split("\r\n--")[0];
      file = { id: "f1", body: json };
      return Response.json({ id: "f1" });
    }
    return new Response("", { status: 400 });
  });
  return { fetchMock, calls, get file() { return file ? JSON.parse(file.body) as Backup : null; } };
}

beforeEach(() => {
  localStorage.clear();
  useStore.setState({ owner: null, library: {}, diary: [], lists: [], deleted: {}, profile });
  useDrive.setState({ connected: false, status: "off", lastSync: null, error: null });
});

describe("Google Drive sync", () => {
  it("creates the backup on first connect", async () => {
    const drive = fakeDrive(null);
    vi.stubGlobal("fetch", drive.fetchMock);
    useStore.getState().upsert(show("1"), { status: "watching", progress: 2 });
    setupDrive(async () => "t0k");
    expect(await connectDrive()).toBe(true);
    expect(drive.file?.library["anime:1"].progress).toBe(2);
    expect(useDrive.getState().status).toBe("synced");
  });

  it("merges another device's backup into this one", async () => {
    const other = toBackup(data({ library: { "anime:9": entry("9", "2026-12-01T00:00:00Z") } }));
    const drive = fakeDrive(other);
    vi.stubGlobal("fetch", drive.fetchMock);
    useStore.getState().upsert(show("1"), { status: "planning" });
    setupDrive(async () => "t0k");
    await connectDrive();
    expect(Object.keys(useStore.getState().library).sort()).toEqual(["anime:1", "anime:9"]);
    expect(Object.keys(drive.file!.library).sort()).toEqual(["anime:1", "anime:9"]);
  });

  it("skips the upload when nothing changed", async () => {
    const drive = fakeDrive(null);
    vi.stubGlobal("fetch", drive.fetchMock);
    setupDrive(async () => "t0k");
    await connectDrive();
    drive.calls.length = 0;
    await syncDrive();
    expect(drive.calls.some((c) => c.startsWith("PATCH") || c.startsWith("POST"))).toBe(false);
  });

  it("asks to sign in again when the token has expired, keeping local data", async () => {
    const drive = fakeDrive(null);
    vi.stubGlobal("fetch", drive.fetchMock);
    let tok = "t0k";
    setupDrive(async () => tok);
    await connectDrive();
    tok = "expired";
    useStore.getState().upsert(show("3"), { status: "planning" });
    await syncDrive();
    expect(useDrive.getState().status).toBe("needs-auth");
    expect(useStore.getState().library["anime:3"]).toBeDefined();
  });
});
