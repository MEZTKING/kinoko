// A synchronous localStorage for React Native, backed by AsyncStorage.
// The shared store and sync engine use localStorage; reads come from memory, writes go to disk in the background.
//
// - Writes are coalesced: many quick changes to a key cause one disk write (and any pending writes are flushed
//   when the app goes to the background).
// - Large values are split into ~512 KB parts, because Android's AsyncStorage can't read back a single row
//   over about 2 MB, which a big imported library easily exceeds.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";

const KEYS = ["kinoko-v1", "kinoko-pending"];
const PART = 512 * 1024;
const MARK = "\u0000parts:";
const mem = new Map<string, string>();
const dirty = new Set<string>();
const partsOnDisk = new Map<string, number>();
let loaded: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let writing: Promise<void> = Promise.resolve();

/** The last error writing to disk, if any (shown on the Profile tab). */
export let storageError: string | null = null;

async function writeKey(k: string) {
  const v = mem.get(k);
  const had = partsOnDisk.get(k) ?? 0;
  if (v == null) {
    await AsyncStorage.multiRemove([k, ...Array.from({ length: had }, (_, i) => `${k}#${i}`)]);
    partsOnDisk.set(k, 0);
    return;
  }
  if (v.length <= PART) {
    await AsyncStorage.setItem(k, v);
  } else {
    const n = Math.ceil(v.length / PART);
    // Parts are written in one multiSet, then the marker that points at them.
    await AsyncStorage.multiSet(Array.from({ length: n }, (_, i) => [`${k}#${i}`, v.slice(i * PART, (i + 1) * PART)] as [string, string]));
    await AsyncStorage.setItem(k, MARK + n);
    if (had > n) await AsyncStorage.multiRemove(Array.from({ length: had - n }, (_, i) => `${k}#${n + i}`));
    partsOnDisk.set(k, n);
    return;
  }
  if (had) await AsyncStorage.multiRemove(Array.from({ length: had }, (_, i) => `${k}#${i}`));
  partsOnDisk.set(k, 0);
}

/** Write every changed key to disk now. */
export function flushStorage(): Promise<void> {
  if (timer) { clearTimeout(timer); timer = null; }
  const keys = [...dirty];
  dirty.clear();
  writing = writing.then(async () => {
    for (const k of keys) {
      try {
        await writeKey(k);
        storageError = null;
      } catch (e) {
        storageError = e instanceof Error ? e.message : "Couldn't save to this device";
        console.warn("Kinoko: saving failed", storageError);
        dirty.add(k);  // try again on the next change or background
      }
    }
  });
  return writing;
}

const touch = (k: string) => {
  dirty.add(k);
  timer ??= setTimeout(() => void flushStorage(), 250);
};

const shim = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, String(v)); touch(k); },
  removeItem: (k: string) => { mem.delete(k); touch(k); },
  clear: () => { for (const k of [...mem.keys()]) { mem.delete(k); touch(k); } },
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};

const g = globalThis as unknown as { localStorage?: Storage };
const native = !g.localStorage;
if (native) {
  g.localStorage = shim as unknown as Storage;
  AppState.addEventListener("change", (s) => { if (s !== "active") void flushStorage(); });
}

async function load() {
  const pairs = await AsyncStorage.multiGet(KEYS);
  for (const [k, v] of pairs) {
    if (v == null || mem.has(k)) continue;
    if (v.startsWith(MARK)) {
      const n = Number(v.slice(MARK.length));
      const parts = await AsyncStorage.multiGet(Array.from({ length: n }, (_, i) => `${k}#${i}`));
      if (parts.some(([, p]) => p == null)) throw new Error(`Saved data for ${k} is incomplete`);
      mem.set(k, parts.map(([, p]) => p).join(""));
      partsOnDisk.set(k, n);
    } else {
      mem.set(k, v);
    }
  }
}

/** Resolves once saved data is in memory; rejects if it couldn't be read (call again to retry). */
export function storageReady(): Promise<void> {
  if (!native) return Promise.resolve();
  loaded ??= load().catch((e) => { loaded = null; throw e; });
  return loaded;
}
