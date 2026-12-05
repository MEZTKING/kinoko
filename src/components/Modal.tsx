"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconX } from "./icons";

export function Modal({ open, onClose, title, children, wide = false }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Start on the first field rather than the Close button.
      d.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea, [role=slider]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref} onClose={onClose} aria-labelledby={titleId} onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto w-[calc(100%-24px)] ${wide ? "max-w-2xl" : "max-w-lg"} rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm`}
    >
      {open && (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={titleId} className="font-display text-[20px] font-bold leading-tight">{title}</h2>
            <button onClick={onClose} className="-m-2 grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink" aria-label="Close"><IconX /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
