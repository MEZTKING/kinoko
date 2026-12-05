"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore, useHydrated, type UserList } from "@/lib/store";
import { mediaHref, mediaKey } from "@/lib/types";
import { Poster } from "./Poster";
import { PosterCard } from "./PosterCard";
import { Empty } from "./Rail";
import { IconPlus, IconTrash, IconX } from "./icons";

function Stack({ l }: { l: UserList }) {
  const items = l.items.slice(0, 5);
  return (
    <div className="relative flex h-[132px] items-end">
      {Array.from({ length: 5 }, (_, i) => {
        const m = items[i];
        return (
          <div key={i} className="w-[88px] shrink-0 shadow-[6px_0_14px_-4px_rgba(0,0,0,.8)]" style={{ marginLeft: i ? -34 : 0, zIndex: 5 - i }}>
            {m ? <Poster src={m.poster} title={m.title} kind={m.kind} /> : <div className="aspect-[2/3] rounded-[6px] bg-raised ring-1 ring-inset ring-white/5" />}
          </div>
        );
      })}
    </div>
  );
}

export function ListsView() {
  const hydrated = useHydrated();
  const lists = useStore((s) => s.lists);
  const create = useStore((s) => s.createList);
  const router = useRouter();
  const [name, setName] = useState("");
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-[clamp(32px,4.6vw,48px)] font-extrabold leading-none tracking-[-0.02em]">Lists</h1>
        <form className="flex w-full max-w-[420px] gap-2" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) router.push(`/lists/${create(n)}`); }}>
          <input id="list-name" aria-label="New list name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name a new list"
            className="h-11 flex-1 rounded-lg border border-line bg-surface px-3 text-[16px] placeholder:text-faint" />
          <button className="flex h-11 items-center gap-1.5 rounded-lg bg-accent px-4 font-semibold text-accent-ink"><IconPlus size={16} /> Create</button>
        </form>
      </div>
      <div className="mt-8">
        {!hydrated ? <div className="skeleton h-48 rounded-xl" /> : !lists.length ? (
          <Empty title="No lists yet">Lists can mix films, series and anime. Try “Best openings” or “Start here for newcomers”.</Empty>
        ) : (
          <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {lists.map((l) => (
              <Link key={l.id} href={`/lists/${l.id}`} className="group">
                <Stack l={l} />
                <h2 className="mt-3 font-display text-[18px] font-bold group-hover:text-accent">{l.name}</h2>
                <p className="text-[14px] text-faint">{l.items.length} title{l.items.length === 1 ? "" : "s"}{l.ranked ? " · ranked" : ""}</p>
                {l.description && <p className="mt-1 line-clamp-2 text-[15px] text-muted">{l.description}</p>}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ListDetail({ id }: { id: string }) {
  const hydrated = useHydrated();
  const l = useStore((s) => s.lists.find((x) => x.id === id));
  const update = useStore((s) => s.updateList);
  const del = useStore((s) => s.deleteList);
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  if (!hydrated) return <div className="mx-auto max-w-[1240px] px-4 py-8"><div className="skeleton h-64 rounded-xl" /></div>;
  if (!l) return <div className="mx-auto max-w-[720px] px-4 py-16"><Empty title="List not found">It may have been deleted. <Link href="/lists" className="text-accent">Back to lists</Link></Empty></div>;

  const move = (i: number, d: number) => {
    const items = [...l.items];
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    update(l.id, { items });
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <Link href="/lists" className="text-[14px] text-muted hover:text-ink">← Lists</Link>
      {editing ? (
        <form className="mt-3 grid max-w-[640px] gap-3" onSubmit={(e) => { e.preventDefault(); setEditing(false); }}>
          <input id="list-edit-name" aria-label="List name" value={l.name} onChange={(e) => update(l.id, { name: e.target.value })} className="h-12 rounded-lg border border-line bg-surface px-3 font-display text-[22px] font-bold" />
          <textarea id="list-edit-desc" aria-label="List description" value={l.description} onChange={(e) => update(l.id, { description: e.target.value })} rows={3} placeholder="What ties this list together?"
            className="rounded-lg border border-line bg-surface px-3 py-2 text-[16px] placeholder:text-faint" />
          <label className="flex min-h-11 items-center gap-2"><input id="list-ranked" type="checkbox" checked={l.ranked} onChange={(e) => update(l.id, { ranked: e.target.checked })} className="h-4 w-4 accent-[var(--color-accent)]" /> Ranked list (show numbers and let me reorder)</label>
          <div className="flex gap-2">
            <button className="h-11 rounded-lg bg-accent px-5 font-semibold text-accent-ink">Done</button>
            <button type="button" onClick={() => { del(l.id); router.push("/lists"); }} className="ml-auto flex h-11 items-center gap-1.5 rounded-lg px-4 text-bad hover:bg-bad/10"><IconTrash size={16} /> Delete list</button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-[clamp(30px,4.2vw,44px)] font-extrabold leading-tight tracking-[-0.02em]">{l.name}</h1>
            <p className="text-[14px] text-faint">{l.items.length} title{l.items.length === 1 ? "" : "s"}{l.ranked ? " · ranked" : ""}</p>
            {l.description && <p className="mt-2 max-w-[65ch] text-[17px] text-muted">{l.description}</p>}
          </div>
          <button onClick={() => setEditing(true)} className="h-11 rounded-lg border border-line px-4 font-medium hover:border-muted">Edit list</button>
        </div>
      )}
      <div className="mt-8">
        {!l.items.length ? (
          <Empty title="This list is empty">Open any title and choose “Add to lists…”.</Empty>
        ) : (
          <ol className="poster-grid">
            {l.items.map((m, i) => (
              <li key={mediaKey(m)} className="relative">
                {l.ranked && <span className="absolute -left-1 -top-2 z-10 grid h-8 min-w-8 place-items-center rounded-full bg-accent px-1.5 font-display text-[15px] font-extrabold text-accent-ink tabular-nums">{i + 1}</span>}
                <PosterCard m={m} />
                {editing && (
                  <div className="mt-1 flex gap-1">
                    {l.ranked && <>
                      <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier" className="h-9 flex-1 rounded bg-raised disabled:opacity-30">←</button>
                      <button onClick={() => move(i, 1)} disabled={i === l.items.length - 1} aria-label="Move later" className="h-9 flex-1 rounded bg-raised disabled:opacity-30">→</button>
                    </>}
                    <button onClick={() => update(l.id, { items: l.items.filter((_, j) => j !== i) })} aria-label={`Remove ${m.title}`} className="grid h-9 w-9 place-items-center rounded bg-raised text-muted hover:text-bad"><IconX size={15} /></button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="mt-6 text-[13px] text-faint">Tip: lists mix every medium. <Link className="text-muted hover:text-ink" href={l.items[0] ? mediaHref(l.items[0]) : "/"}>Browse titles</Link> to add more.</p>
    </div>
  );
}
