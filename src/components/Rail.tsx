import Link from "next/link";
import type { ReactNode } from "react";

export function Section({ title, href, hrefLabel = "See all", children, aside }: {
  title: string; href?: string; hrefLabel?: string; children: ReactNode; aside?: ReactNode;
}) {
  return (
    <section className="mt-10 first:mt-0">
      <div className="mb-3.5 flex items-baseline justify-between gap-4 border-b border-line pb-2">
        <h2 className="font-display text-[19px] font-bold tracking-tight">{title}</h2>
        <div className="flex items-baseline gap-4 text-[14px] text-muted">
          {aside}
          {href && <Link href={href} className="hover:text-accent">{hrefLabel} →</Link>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function RailSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="rail">
      {Array.from({ length: n }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[2/3] rounded-[6px]" />
          <div className="skeleton mt-2 h-3.5 w-3/4 rounded" />
        </div>
      ))}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface/40 px-6 py-10 text-center">
      <p className="font-display text-[18px] font-semibold">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-[15px] text-muted">{children}</div>}
    </div>
  );
}
