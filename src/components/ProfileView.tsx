"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useStore, useHydrated, stars } from "@/lib/store";
import { computeStats, fmtHours } from "@/lib/stats";
import { mediaHref } from "@/lib/types";
import { Poster } from "./Poster";
import { Section } from "./Rail";
import { ReviewBody, fmtDate } from "./MyEntries";
import { IconHeart } from "./icons";

export function ProfileView() {
  const ok = useHydrated();
  const st = useStore();
  const [editing, setEditing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);
  if (!ok) return <div className="mx-auto max-w-[1240px] px-4 py-8"><div className="skeleton h-96 rounded-xl" /></div>;

  const stats = computeStats(st.library, st.diary);
  const favs = Object.values(st.library).filter((e) => e.favorite).slice(0, 4);
  const reviews = [...st.diary].filter((d) => d.review).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ app: "kinoko", version: 1, exportedAt: new Date().toISOString(), profile: st.profile, library: st.library, diary: st.diary, lists: st.lists }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kinoko-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importData = async (f: File) => {
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== "kinoko" || !d.library || !Array.isArray(d.diary)) throw new Error();
      st.importAll({ profile: d.profile ?? st.profile, library: d.library, diary: d.diary, lists: d.lists ?? [] });
      setMsg(`Imported ${Object.keys(d.library).length} titles and ${d.diary.length} diary entries.`);
    } catch {
      setMsg("That file isn't a Kinoko export.");
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center gap-5">
        <div className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent to-anime font-display text-[34px] font-extrabold text-accent-ink">
          {(st.profile.name || "?")[0].toUpperCase()}
        </div>
        {editing ? (
          <form className="grid flex-1 gap-2 sm:max-w-[460px]" onSubmit={(e) => { e.preventDefault(); setEditing(false); }}>
            <input id="profile-name" value={st.profile.name} onChange={(e) => st.setProfile({ name: e.target.value })} aria-label="Display name" className="h-11 rounded-lg border border-line bg-surface px-3 text-[18px] font-semibold" />
            <input id="profile-handle" value={st.profile.handle} onChange={(e) => st.setProfile({ handle: e.target.value.replace(/[^a-z0-9_]/gi, "").toLowerCase() })} aria-label="Handle" className="h-11 rounded-lg border border-line bg-surface px-3 text-[16px]" />
            <textarea id="profile-bio" value={st.profile.bio} onChange={(e) => st.setProfile({ bio: e.target.value })} rows={2} placeholder="A line about your taste" aria-label="Bio" className="rounded-lg border border-line bg-surface px-3 py-2 text-[16px] placeholder:text-faint" />
            <button className="h-11 justify-self-start rounded-lg bg-accent px-5 font-semibold text-accent-ink">Save</button>
          </form>
        ) : (
          <div className="flex-1">
            <h1 className="font-display text-[clamp(28px,4vw,40px)] font-extrabold leading-tight tracking-[-0.02em]">{st.profile.name}</h1>
            <p className="text-[15px] text-faint">@{st.profile.handle}</p>
            {st.profile.bio && <p className="mt-1 max-w-[60ch] text-muted">{st.profile.bio}</p>}
          </div>
        )}
        {!editing && <button onClick={() => setEditing(true)} className="h-11 rounded-lg border border-line px-4 font-medium hover:border-muted">Edit profile</button>}
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {[["Titles", stats.titles], [`This year`, stats.yearLogs], ["Lists", st.lists.length], ["Hours", fmtHours(stats.totalMinutes)]].map(([k, v]) => (
          <div key={k} className="bg-surface px-4 py-3"><dd className="font-display text-[26px] font-extrabold tabular-nums">{v}</dd><dt className="text-[14px] text-muted">{k}</dt></div>
        ))}
      </dl>

      <Section title="Top four" aside={<span className="text-faint">Pick from any title page</span>}>
        <div className="grid grid-cols-4 gap-3 sm:max-w-[720px]">
          {Array.from({ length: 4 }, (_, i) => favs[i] ? (
            <Link key={favs[i].key} href={mediaHref(favs[i].media)} className="group"><Poster src={favs[i].media.poster} title={favs[i].media.title} kind={favs[i].media.kind} className="group-hover:ring-2 group-hover:ring-accent" /></Link>
          ) : <div key={i} className="aspect-[2/3] rounded-[6px] border border-dashed border-line" />)}
        </div>
      </Section>

      <Section title="Recent reviews" href="/diary" hrefLabel="Diary">
        {reviews.length ? (
          <ul className="divide-y divide-line">
            {reviews.map((d) => (
              <li key={d.id} className="grid grid-cols-[64px_minmax(0,1fr)] gap-4 py-4">
                <Link href={mediaHref(d.media)}><Poster src={d.media.poster} title={d.media.title} kind={d.media.kind} /></Link>
                <div>
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <Link href={mediaHref(d.media)} className="font-display text-[17px] font-bold hover:text-accent">{d.media.title}</Link>
                    <span className="text-[14px] text-faint">{d.media.year}</span>
                  </p>
                  <p className="flex items-center gap-2 text-[14px] text-muted">
                    <span className="text-accent">{stars(d.rating)}</span>{d.liked && <IconHeart size={13} filled className="text-accent" />}
                    <span>{d.rewatch ? "Rewatched" : "Watched"} {fmtDate(d.date)}</span>
                  </p>
                  <ReviewBody e={d} />
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">Reviews you write in your diary appear here.</p>}
      </Section>

      <Section title="Your data">
        <p className="max-w-[65ch] text-[15px] text-muted">Everything is saved in this browser. Export a backup file to move it to another device or keep it safe.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={exportData} className="h-11 rounded-lg bg-raised px-4 font-medium hover:bg-line">Export backup</button>
          <button onClick={() => file.current?.click()} className="h-11 rounded-lg bg-raised px-4 font-medium hover:bg-line">Import backup</button>
          <input ref={file} id="import-file" type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          {confirmReset ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] text-bad">Erase everything?</span>
              <button onClick={() => { st.reset(); setConfirmReset(false); setMsg("Library cleared."); }} className="h-11 rounded-lg bg-bad px-4 font-semibold text-black">Yes, erase</button>
              <button onClick={() => setConfirmReset(false)} className="h-11 rounded-lg px-3 text-muted">Cancel</button>
            </span>
          ) : (
            <button onClick={() => setConfirmReset(true)} className="h-11 rounded-lg px-4 font-medium text-bad hover:bg-bad/10">Clear library</button>
          )}
        </div>
        {msg && <p className="mt-3 text-[15px] text-good" role="status">{msg}</p>}
      </Section>
    </div>
  );
}
