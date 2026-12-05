"use client";
import { useState } from "react";
import { Modal } from "./Modal";
import { useStore } from "@/lib/store";
import { mediaKey, type MediaSnap } from "@/lib/types";
import { IconCheck, IconPlus } from "./icons";

export function ListModal({ media, open, onClose }: { media: MediaSnap; open: boolean; onClose: () => void }) {
  const lists = useStore((s) => s.lists);
  const toggle = useStore((s) => s.toggleInList);
  const create = useStore((s) => s.createList);
  const [name, setName] = useState("");
  const key = mediaKey(media);
  return (
    <Modal open={open} onClose={onClose} title="Add to lists">
      <ul className="grid max-h-[50vh] gap-1 overflow-y-auto">
        {lists.length === 0 && <li className="py-3 text-[15px] text-muted">You have no lists yet. Start one below.</li>}
        {lists.map((l) => {
          const has = l.items.some((i) => mediaKey(i) === key);
          return (
            <li key={l.id}>
              <button onClick={() => toggle(l.id, media)} aria-pressed={has}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-raised">
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${has ? "border-accent bg-accent text-accent-ink" : "border-faint"}`}>
                  {has && <IconCheck size={14} />}
                </span>
                <span className="flex-1 truncate">{l.name}</span>
                <span className="text-[13px] text-faint tabular-nums">{l.items.length}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <form className="mt-4 flex gap-2 border-t border-line pt-4"
        onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (!n) return; const id = create(n); toggle(id, media); setName(""); }}>
        <input id="new-list-name" aria-label="New list name" value={name} onChange={(e) => setName(e.target.value)} placeholder="New list name"
          className="h-11 flex-1 rounded-lg border border-line bg-bg px-3 text-[16px] placeholder:text-faint" />
        <button className="flex h-11 items-center gap-1.5 rounded-lg bg-raised px-4 font-medium hover:bg-line"><IconPlus size={16} /> Create</button>
      </form>
    </Modal>
  );
}
