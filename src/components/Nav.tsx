"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo, IconSearch, IconMenu, IconX } from "./icons";
import { useAuth } from "@/lib/auth";
import { supabaseEnabled } from "@/lib/supabase/config";
import { SyncBadge } from "./AuthProvider";

const LINKS = [
  { href: "/", label: "Discover" },
  ...(supabaseEnabled ? [{ href: "/feed", label: "Feed" }] : []),
  { href: "/seasonal", label: "Seasonal" },
  { href: "/library", label: "Library" },
  { href: "/diary", label: "Diary" },
  { href: "/tracked", label: "Tracked" },
  { href: "/lists", label: "Lists" },
  { href: "/stats", label: "Stats" },
];

export function Nav() {
  return (
    <Suspense fallback={<NavInner path={null} />}>
      <NavWithPath />
    </Suspense>
  );
}

function NavWithPath() {
  return <NavInner path={usePathname()} />;
}

function NavInner({ path }: { path: string | null }) {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const profile = useAuth((s) => s.profile);
  const ready = useAuth((s) => s.ready);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const active = (h: string) => (path == null ? false : h === "/" ? path === "/" : path.startsWith(h));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    if (v) { router.push(`/search?q=${encodeURIComponent(v)}`); setOpen(false); }
  };
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Kinoko home">
          <Logo />
          <span className="font-display text-[21px] font-extrabold tracking-tight">kinoko</span>
        </Link>
        <nav className="ml-4 hidden items-center gap-0.5 lg:flex" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href}
              className={`rounded-lg px-3 py-2 text-[15px] font-medium ${active(l.href) ? "text-ink" : "text-muted hover:text-ink"}`}>
              {l.label}
              {active(l.href) && <span className="mx-auto mt-0.5 block h-0.5 w-4 rounded bg-accent" />}
            </Link>
          ))}
        </nav>
        <form onSubmit={submit} role="search" className="ml-auto flex w-full max-w-[300px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 focus-within:border-accent/70 focus-within:ring-2 focus-within:ring-accent/60">
          <IconSearch className="shrink-0 text-faint" />
          <input
            id="global-search" value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Search"
            className="h-10 w-full bg-transparent text-[16px] outline-none placeholder:text-faint" aria-label="Search titles"
          />
        </form>
        {supabaseEnabled && ready && !user ? (
          <Link href="/signin" className="hidden h-10 shrink-0 items-center rounded-full bg-ink px-4 text-[15px] font-semibold text-bg sm:flex">Sign in</Link>
        ) : (
          <Link href="/profile" className={`relative hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-raised font-display text-[15px] font-bold sm:grid ${active("/profile") ? "ring-2 ring-accent" : ""}`} aria-label="Profile">
            {(profile?.display_name || profile?.username || "K")[0].toUpperCase()}
            <SyncBadge />
          </Link>
        )}
        <button className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted hover:text-ink lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open} aria-controls="mobile-nav">
          {open ? <IconX /> : <IconMenu />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" className="border-t border-line px-4 py-2 lg:hidden" aria-label="Main mobile" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
          {[...LINKS, ...(supabaseEnabled ? [{ href: "/members", label: "Members" }, { href: "/import", label: "Import" }] : [{ href: "/import", label: "Import" }]), supabaseEnabled && !user ? { href: "/signin", label: "Sign in" } : { href: "/profile", label: "Profile" }].map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)}
              className={`block rounded-lg px-3 py-3 text-[16px] font-medium ${active(l.href) ? "bg-raised text-ink" : "text-muted"}`}>
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
