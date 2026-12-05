// A synchronous localStorage for React Native, backed by AsyncStorage.
// The shared store and sync engine use localStorage; reads come from memory, writes go through to disk.
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = ["kinoko-v1", "kinoko-pending"];
const mem = new Map<string, string>();
let loaded: Promise<void> | null = null;

const shim = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, String(v)); void AsyncStorage.setItem(k, String(v)); },
  removeItem: (k: string) => { mem.delete(k); void AsyncStorage.removeItem(k); },
  clear: () => { mem.clear(); void AsyncStorage.multiRemove(KEYS); },
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};

const g = globalThis as unknown as { localStorage?: Storage };
const native = !g.localStorage;
if (native) g.localStorage = shim as unknown as Storage;

/** Resolves once saved data is in memory. On the web build the browser's own storage is used. */
export function storageReady(): Promise<void> {
  if (!native) return Promise.resolve();
  loaded ??= AsyncStorage.multiGet(KEYS).then((pairs) => {
    for (const [k, v] of pairs) if (v != null && !mem.has(k)) mem.set(k, v);
  });
  return loaded;
}
