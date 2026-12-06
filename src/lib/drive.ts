// Google Drive backup and sync. Your data stays on the device (local-first); when connected, a copy is kept
// in Google Drive's hidden app folder and merged with it, so phones and browsers signed in to the same Google
// account end up with the same library. Kinoko can only see its own file there, nothing else in your Drive.
// Framework-free: the web app and the mobile app each supply a way to get an access token.
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useStore } from "./store";
import { mergeBackups, parseBackup, sameData, toBackup, type Backup } from "./backup";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const FILE = "kinoko-backup.json";
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

/** Returns an access token, or null. With interactive=false it must not show any UI. */
export type TokenSource = (interactive: boolean) => Promise<string | null>;

type DriveState = {
  connected: boolean;
  status: "off" | "syncing" | "synced" | "error" | "needs-auth";
  lastSync: string | null;
  error: string | null;
};

export const useDrive = create<DriveState>()(
  persist(() => ({ connected: false, status: "off", lastSync: null, error: null }) as DriveState, {
    name: "kinoko-drive",
    storage: createJSONStorage(() => localStorage),
    partialize: (s) => ({ connected: s.connected, lastSync: s.lastSync }),
  }),
);

class AuthError extends Error {}

async function call(token: string, url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (res.status === 401 || res.status === 403) throw new AuthError("Google sign-in expired");
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  return res;
}

async function findFile(token: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${FILE}' and trashed=false`);
  const res = await call(token, `${API}?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`);
  const { files } = (await res.json()) as { files: { id: string }[] };
  return files[0]?.id ?? null;
}

async function download(token: string, id: string): Promise<Backup | null> {
  const res = await call(token, `${API}/${id}?alt=media`);
  return parseBackup(await res.json().catch(() => null));
}

async function upload(token: string, id: string | null, data: Backup) {
  const body = JSON.stringify(data);
  if (id) {
    await call(token, `${UPLOAD}/${id}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body });
    return;
  }
  const boundary = "kinoko" + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: FILE, parents: ["appDataFolder"], mimeType: "application/json" });
  const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  await call(token, `${UPLOAD}?uploadType=multipart`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body: multipart });
}

let source: TokenSource | null = null;
let running: Promise<void> | null = null;
let again = false;
let applying = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let unsub: (() => void) | null = null;

const localData = () => {
  const s = useStore.getState();
  return { profile: s.profile, library: s.library, diary: s.diary, lists: s.lists, deleted: s.deleted ?? {} };
};

/** Pull the Drive copy, merge it with this device's, save the result on both sides. */
export function syncDrive(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    const set = useDrive.setState;
    if (!source || !useDrive.getState().connected) return;
    const token = await source(false);
    if (!token) { set({ status: "needs-auth" }); return; }
    set({ status: "syncing", error: null });
    try {
      const id = await findFile(token);
      const remote = id ? await download(token, id) : null;
      const local = localData();
      const merged = remote ? mergeBackups(local, remote) : local;
      if (!sameData(merged, local)) {
        applying = true;
        try { useStore.getState().importAll(merged); } finally { applying = false; }
      }
      if (!remote || !sameData(merged, remote)) await upload(token, id, toBackup(merged));
      set({ status: "synced", lastSync: new Date().toISOString() });
    } catch (e) {
      if (e instanceof AuthError) set({ status: "needs-auth" });
      else set({ status: "error", error: e instanceof Error ? e.message : "Couldn't reach Google Drive" });
    }
  })().finally(() => {
    running = null;
    if (again) { again = false; schedule(1000); }
  });
  return running;
}

function schedule(ms = 4000) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void syncDrive(); }, ms);
}

/** Call once at startup with the platform's token source. Syncs now (if connected) and after each change. */
export function setupDrive(tokens: TokenSource) {
  source = tokens;
  unsub?.();
  unsub = useStore.subscribe((s, prev) => {
    if (applying || !useDrive.getState().connected) return;
    if (s.library !== prev.library || s.diary !== prev.diary || s.lists !== prev.lists || s.profile !== prev.profile || s.deleted !== prev.deleted) schedule();
  });
  if (useDrive.getState().connected) void syncDrive();
}

/** Ask the user to sign in to Google (must be called from a tap or click), then sync. */
export async function connectDrive(): Promise<boolean> {
  if (!source) return false;
  const token = await source(true).catch(() => null);
  if (!token) return false;
  useDrive.setState({ connected: true, status: "syncing", error: null });
  await syncDrive();
  return true;
}

/** Stop syncing. The copy in Drive is kept; data on this device is untouched. */
export function disconnectDrive() {
  if (timer) clearTimeout(timer);
  useDrive.setState({ connected: false, status: "off", error: null });
}

/** Exposed for tests. */
export const _internal = { findFile, download, upload };
