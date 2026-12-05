"use client";
import Link from "next/link";
import { useState } from "react";
import { readLetterboxd, readMal, type LbExport, type MalEntry } from "@/lib/importers";
import { useStore, type LibraryEntry, type DiaryEntry, type Status } from "@/lib/store";
import { mediaKey, type MediaSnap } from "@/lib/types";

type Plan = {
  source: "Letterboxd" | "MyAnimeList";
  items: { media: MediaSnap; patch: Partial<Omit<LibraryEntry, "key" | "media">> }[];
  logs: Omit<DiaryEntry, "id" | "createdAt" | "key">[];
  lists: { name: string; description: string; items: MediaSnap[] }[];
  unmatched: string[];
};

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

async function post<T>(body: object): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch("/api/match", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    // Busy or upstream hiccup: wait and retry (honouring Retry-After) rather than reporting titles as unmatched.
    if ((r.status === 429 || r.status >= 500) && attempt < 4) {
      const wait = Number(r.headers.get("retry-after")) || 10 * (attempt + 1);
      await new Promise((res) => setTimeout(res, Math.min(wait, 120) * 1000));
      continue;
    }
    const j = await r.json().catch(() => ({ error: "Matching failed" }));
    if (!r.ok) throw new Error(j.error ?? "Matching failed");
    return j as T;
  }
}

/** Keep what's already in the library; imports fill gaps. */
function fill(existing: LibraryEntry | undefined, patch: Partial<LibraryEntry>): Partial<LibraryEntry> {
  if (!existing) return patch;
  const out: Partial<LibraryEntry> = {};
  if (existing.rating == null && patch.rating != null) out.rating = patch.rating;
  if (!existing.liked && patch.liked) out.liked = true;
  if (existing.status === "planning" && patch.status && patch.status !== "planning") out.status = patch.status;
  if (patch.progress != null && patch.progress > existing.progress) out.progress = patch.progress;
  if (patch.rewatches && patch.rewatches > existing.rewatches) out.rewatches = patch.rewatches;
  return out;
}

async function planLetterboxd(ex: LbExport, onProgress: (d: number, t: number) => void): Promise<Plan> {
  const library = useStore.getState().library;
  const wanted = new Map<string, { title: string; year?: number }>();
  for (const f of ex.films) wanted.set(`${f.title.toLowerCase()}|${f.year ?? ""}`, { title: f.title, year: f.year });
  for (const l of ex.lists) for (const i of l.items) wanted.set(`${i.title.toLowerCase()}|${i.year ?? ""}`, i);
  const keys = [...wanted.keys()];
  const matched = new Map<string, MediaSnap>();
  let done = 0;
  for (const part of chunk(keys, 40)) {
    const { results } = await post<{ results: (MediaSnap | null)[] }>({ type: "tmdb", items: part.map((k) => wanted.get(k)) });
    part.forEach((k, i) => results[i] && matched.set(k, results[i]!));
    onProgress((done += part.length), keys.length);
  }
  const plan: Plan = { source: "Letterboxd", items: [], logs: [], lists: [], unmatched: [] };
  for (const f of ex.films) {
    const m = matched.get(`${f.title.toLowerCase()}|${f.year ?? ""}`);
    if (!m) { plan.unmatched.push(`${f.title}${f.year ? ` (${f.year})` : ""}`); continue; }
    const status: Status = f.watched || f.diary.length || f.rating ? "completed" : "planning";
    const rewatches = f.diary.filter((d) => d.rewatch).length;
    plan.items.push({ media: m, patch: fill(library[mediaKey(m)], { status, rating: f.rating, liked: f.liked, rewatches, progress: status === "completed" ? 1 : 0 }) });
    for (const d of f.diary) plan.logs.push({ media: m, date: d.date, rating: d.rating, liked: f.liked, rewatch: d.rewatch, review: d.review.slice(0, 20000), spoiler: false });
  }
  for (const l of ex.lists) {
    const items = l.items.flatMap((i) => matched.get(`${i.title.toLowerCase()}|${i.year ?? ""}`) ?? []);
    if (items.length) plan.lists.push({ name: l.name, description: l.description, items });
  }
  return plan;
}

async function planMal(entries: MalEntry[], addDiary: boolean, onProgress: (d: number, t: number) => void): Promise<Plan> {
  const library = useStore.getState().library;
  const found: Record<number, MediaSnap> = {};
  let done = 0;
  for (const part of chunk(entries.map((e) => e.malId), 50)) {
    const { results } = await post<{ results: Record<number, MediaSnap> }>({ type: "mal", ids: part });
    Object.assign(found, results);
    onProgress((done += part.length), entries.length);
  }
  const plan: Plan = { source: "MyAnimeList", items: [], logs: [], lists: [], unmatched: [] };
  for (const e of entries) {
    const m = found[e.malId];
    if (!m) { plan.unmatched.push(e.title || `MAL #${e.malId}`); continue; }
    plan.items.push({ media: m, patch: fill(library[mediaKey(m)], { status: e.status, progress: e.progress, rating: e.rating, rewatches: e.rewatches, ...(e.finished ? { completedAt: `${e.finished}T12:00:00.000Z` } : {}) }) });
    if (addDiary && e.status === "completed" && e.finished) plan.logs.push({ media: m, date: e.finished, rating: e.rating, liked: false, rewatch: false, review: "", spoiler: false });
  }
  return plan;
}

export function ImportView() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [addDiary, setAddDiary] = useState(true);

  const run = async (fn: () => Promise<Plan>) => {
    setError(""); setPlan(null); setDone(null); setProgress("Reading file…");
    try { setPlan(await fn()); } catch (e) { setError(e instanceof Error ? e.message : "Import failed."); }
    setProgress(null);
  };
  const onLb = (files: FileList | null) => files?.length && run(async () => {
    const ex = await readLetterboxd([...files]);
    if (!ex.films.length) throw new Error("No films found. Choose the .zip from Letterboxd (Settings → Import & Export → Export your data), or its CSV files.");
    return planLetterboxd(ex, (d, t) => setProgress(`Matching films ${d} of ${t}…`));
  });
  const onMal = (files: FileList | null) => files?.[0] && run(async () => {
    const entries = await readMal(files[0]);
    return planMal(entries, addDiary, (d, t) => setProgress(`Matching anime ${d} of ${t}…`));
  });
  const apply = () => {
    if (!plan) return;
    const st = useStore.getState();
    st.bulkApply(plan.items, plan.logs);
    for (const l of plan.lists) {
      // Importing the same export again adds to the list of that name instead of making a copy.
      const existing = useStore.getState().lists.find((x) => x.name === l.name);
      if (existing) {
        const have = new Set(existing.items.map(mediaKey));
        useStore.getState().updateList(existing.id, { items: [...existing.items, ...l.items.filter((m) => !have.has(mediaKey(m)))] });
      } else {
        const id = st.createList(l.name, l.description);
        useStore.getState().updateList(id, { items: l.items });
      }
    }
    setDone(`Imported ${plan.items.length} titles, ${plan.logs.length} diary entries${plan.lists.length ? ` and ${plan.lists.length} lists` : ""} from ${plan.source}.`);
    setPlan(null);
  };

  const card = "rounded-xl border border-line bg-surface p-5";
  const fileBtn = "relative inline-flex h-11 cursor-pointer items-center rounded-lg bg-accent px-4 font-semibold text-accent-ink focus-within:outline focus-within:outline-2 focus-within:outline-accent hover:brightness-110";
  return (
    <div className="mx-auto max-w-[900px] px-4 py-8 sm:px-6">
      <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">Import</h1>
      <p className="mt-2 max-w-[62ch] text-muted">Bring your history from other apps. Nothing changes until you review the matches and press Import. Titles already in your library keep your ratings and statuses; imports only fill gaps.</p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className={card}>
          <h2 className="font-display text-[19px] font-bold">Letterboxd</h2>
          <p className="mt-1 text-[15px] text-muted">On letterboxd.com go to Settings → Import &amp; Export → Export your data. Choose the .zip here. Brings in films, ratings, likes, the watchlist, diary dates, reviews and lists.</p>
          <label className={`${fileBtn} mt-4`}>Choose Letterboxd export
            <input id="lb-file" type="file" accept=".zip,.csv" multiple className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { onLb(e.target.files); e.target.value = ""; }} />
          </label>
        </section>
        <section className={card}>
          <h2 className="font-display text-[19px] font-bold">MyAnimeList</h2>
          <p className="mt-1 text-[15px] text-muted">On myanimelist.net open Profile → Export lists and download the anime list (.xml.gz). Brings in statuses, episode progress, scores and rewatches.</p>
          <label className="mt-3 flex min-h-11 items-center gap-2 text-[15px]"><input id="mal-diary" type="checkbox" checked={addDiary} onChange={(e) => setAddDiary(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" /> Add finish dates to my diary</label>
          <label className={`${fileBtn} mt-2`}>Choose MAL export
            <input id="mal-file" type="file" accept=".xml,.gz,application/xml,application/gzip" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { onMal(e.target.files); e.target.value = ""; }} />
          </label>
        </section>
      </div>

      <div aria-live="polite" className="mt-6">
        {progress && <div className={`${card} flex items-center gap-3`}><span className="h-3 w-3 animate-pulse rounded-full bg-accent" /> {progress}</div>}
        {error && <div className={`${card} border-bad/40 text-bad`} role="alert">{error}</div>}
        {done && <div className={`${card} border-good/40`}><p className="text-good">{done}</p><p className="mt-2 text-[15px]"><Link href="/library" className="text-accent">Open your library</Link> · <Link href="/diary" className="text-accent">Diary</Link> · <Link href="/stats" className="text-accent">Stats</Link></p></div>}
        {plan && (
          <div className={card}>
            <h2 className="font-display text-[19px] font-bold">Ready to import from {plan.source}</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[["Titles", plan.items.length], ["Diary entries", plan.logs.length], ["Lists", plan.lists.length], ["Not matched", plan.unmatched.length]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-bg p-3"><dd className="font-display text-[24px] font-extrabold tabular-nums">{v}</dd><dt className="text-[14px] text-muted">{k}</dt></div>
              ))}
            </dl>
            {plan.unmatched.length > 0 && (
              <details className="mt-3 text-[15px]">
                <summary className="cursor-pointer text-muted">Show the {plan.unmatched.length} we couldn&apos;t match</summary>
                <ul className="mt-2 max-h-48 overflow-y-auto columns-1 text-faint sm:columns-2">{plan.unmatched.map((u, i) => <li key={i}>{u}</li>)}</ul>
              </details>
            )}
            <div className="mt-4 flex gap-2">
              <button onClick={apply} disabled={!plan.items.length} className="h-11 rounded-lg bg-accent px-5 font-semibold text-accent-ink disabled:opacity-50">Import {plan.items.length} titles</button>
              <button onClick={() => setPlan(null)} className="h-11 rounded-lg px-4 text-muted hover:text-ink">Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
