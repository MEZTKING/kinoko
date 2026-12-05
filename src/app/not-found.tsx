import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="text-[14px] font-semibold uppercase tracking-[0.12em] text-accent">404</p>
      <h1 className="mt-2 font-display text-[clamp(28px,4vw,40px)] font-extrabold leading-tight">We couldn&apos;t find that</h1>
      <p className="mt-3 text-muted">The page or title may have moved, or the link is wrong. Try searching for it.</p>
      <form action="/search" role="search" className="mx-auto mt-6 flex max-w-sm gap-2">
        <input name="q" type="search" aria-label="Search titles" placeholder="Search films, series, anime"
          className="h-12 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-[16px] placeholder:text-faint" />
        <button className="h-12 rounded-full bg-accent px-5 font-semibold text-accent-ink hover:brightness-110">Search</button>
      </form>
      <Link href="/" className="mt-6 inline-block text-muted underline underline-offset-2 hover:text-ink">Back to Discover</Link>
    </div>
  );
}
