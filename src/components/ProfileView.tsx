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
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase/client";
import { clearLocalAccountData, flush, pendingCount } from "@/lib/sync";
import type { ProfileRow } from "@/lib/db";

function AccountEditor({ profile, onDone }: { profile: ProfileRow; onDone: () => void }) {
  const [f, setF] = useState({ username: profile.username, display_name: profile.display_name, bio: profile.bio, is_private: profile.is_private });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = f.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return setErr("Usernames are 3–20 letters, numbers or underscores.");
    setBusy(true); setErr("");
    const sb = getSupabase()!;
    const { data, error } = await sb.from("profiles").update({ ...f, username, display_name: f.display_name.slice(0, 50), bio: f.bio.slice(0, 300) }).eq("id", profile.id).select().single();
    setBusy(false);
    if (error) return setErr(error.code === "23505" ? "That username is taken." : error.message);
    useAuth.getState().set({ profile: data as ProfileRow });
    useStore.getState().setProfile({ name: (data as ProfileRow).display_name || username, handle: username, bio: (data as ProfileRow).bio });
    onDone();
  };
  const field = "h-11 rounded-lg border border-line bg-surface px-3 text-[16px]";
  return (
    <form className="grid flex-1 gap-2 sm:max-w-[460px]" onSubmit={save}>
      <input id="acct-display" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} placeholder="Display name" aria-label="Display name" className={`${field} text-[18px] font-semibold`} />
      <label className="flex items-center rounded-lg border border-line bg-surface pl-3 text-faint">@
        <input id="acct-username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} aria-label="Username" className="h-11 flex-1 bg-transparent px-1 text-[16px] text-ink outline-none" />
      </label>
      <textarea id="acct-bio" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} rows={2} placeholder="A line about your taste" aria-label="Bio" className="rounded-lg border border-line bg-surface px-3 py-2 text-[16px] placeholder:text-faint" />
      <label className="flex min-h-11 items-center gap-2 text-[15px]"><input id="acct-private" type="checkbox" checked={f.is_private} onChange={(e) => setF({ ...f, is_private: e.target.checked })} className="h-4 w-4 accent-[var(--color-accent)]" /> Private: only I can see my diary, library and lists</label>
      {err && <p className="text-[15px] text-bad" role="alert">{err}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="h-11 rounded-lg bg-accent px-5 font-semibold text-accent-ink disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onDone} className="h-11 rounded-lg px-4 text-muted">Cancel</button>
      </div>
    </form>
  );
}

export function ProfileView() {
  const ok = useHydrated();
  const st = useStore();
  const user = useAuth((s) => s.user);
  const account = useAuth((s) => s.profile);
  const syncError = useAuth((s) => s.syncError);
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
        {editing && account ? (
          <AccountEditor profile={account} onDone={() => setEditing(false)} />
        ) : editing ? (
          <form className="grid flex-1 gap-2 sm:max-w-[460px]" onSubmit={(e) => { e.preventDefault(); setEditing(false); }}>
            <input id="profile-name" value={st.profile.name} onChange={(e) => st.setProfile({ name: e.target.value })} aria-label="Display name" className="h-11 rounded-lg border border-line bg-surface px-3 text-[18px] font-semibold" />
            <input id="profile-handle" value={st.profile.handle} onChange={(e) => st.setProfile({ handle: e.target.value.replace(/[^a-z0-9_]/gi, "").toLowerCase() })} aria-label="Handle" className="h-11 rounded-lg border border-line bg-surface px-3 text-[16px]" />
            <textarea id="profile-bio" value={st.profile.bio} onChange={(e) => st.setProfile({ bio: e.target.value })} rows={2} placeholder="A line about your taste" aria-label="Bio" className="rounded-lg border border-line bg-surface px-3 py-2 text-[16px] placeholder:text-faint" />
            <button className="h-11 justify-self-start rounded-lg bg-accent px-5 font-semibold text-accent-ink">Save</button>
          </form>
        ) : (
          <div className="flex-1">
            <h1 className="font-display text-[clamp(28px,4vw,40px)] font-extrabold leading-tight tracking-[-0.02em]">{st.profile.name}</h1>
            <p className="text-[15px] text-faint">
              @{account?.username ?? st.profile.handle}
              {account && <> · <Link href={`/u/${account.username}`} className="text-muted hover:text-ink">Public profile</Link></>}
              {account?.is_private && <> · Private</>}
            </p>
            {st.profile.bio && <p className="mt-1 max-w-[60ch] text-muted">{st.profile.bio}</p>}
          </div>
        )}
        {!editing && (
          <div className="flex gap-2">
            <button onClick={() => setEditing(true)} className="h-11 rounded-lg border border-line px-4 font-medium hover:border-muted">Edit profile</button>
            {user && <button onClick={signOut} className="h-11 rounded-lg px-4 font-medium text-muted hover:text-ink">Sign out</button>}
            {!user && getSupabase() && <Link href="/signin" className="flex h-11 items-center rounded-lg bg-accent px-4 font-semibold text-accent-ink">Sign in to sync</Link>}
          </div>
        )}
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {[["Titles", stats.titles], [`This year`, stats.yearLogs], ["Lists", st.lists.length], ["Hours", fmtHours(stats.totalMinutes)]].map(([k, v]) => (
          <div key={k} className="bg-surface px-4 py-3"><dd className="font-display text-[26px] font-extrabold tabular-nums">{v}</dd><dt className="text-[14px] text-muted">{k}</dt></div>
        ))}
      </dl>

      <Section title="Top four" aside={<span className="text-faint">Pick from any title page</span>}>
        <div className="grid grid-cols-4 gap-3 sm:max-w-[720px]">
          {Array.from({ length: 4 }, (_, i) => favs[i] ? (
            <Link key={favs[i].key} href={mediaHref(favs[i].media)} className="group" aria-label={favs[i].media.title}><Poster src={favs[i].media.poster} title={favs[i].media.title} kind={favs[i].media.kind} className="group-hover:ring-2 group-hover:ring-accent" /></Link>
          ) : <div key={i} className="aspect-[2/3] rounded-[6px] border border-dashed border-line" />)}
        </div>
      </Section>

      <Section title="Recent reviews" href="/diary" hrefLabel="Diary">
        {reviews.length ? (
          <ul className="divide-y divide-line">
            {reviews.map((d) => (
              <li key={d.id} className="grid grid-cols-[64px_minmax(0,1fr)] gap-4 py-4">
                <Link href={mediaHref(d.media)} aria-label={d.media.title}><Poster src={d.media.poster} title={d.media.title} kind={d.media.kind} /></Link>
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
        <p className="max-w-[65ch] text-[15px] text-muted">{user ? `Saved to your account (${user.email}) and this browser.` : "Everything is saved in this browser."} Export a backup file any time. <Link href="/import" className="text-accent">Import from Letterboxd or MyAnimeList</Link>.</p>
        {syncError && <p className="mt-2 text-[15px] text-bad" role="alert">{syncError}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={exportData} className="h-11 rounded-lg bg-raised px-4 font-medium hover:bg-line">Export backup</button>
          <button onClick={() => file.current?.click()} className="h-11 rounded-lg bg-raised px-4 font-medium hover:bg-line">Import backup</button>
          <input ref={file} id="import-file" type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          {confirmReset ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] text-bad">Erase everything?</span>
              <button onClick={() => { st.importAll({ profile: st.profile, library: {}, diary: [], lists: [] }); setConfirmReset(false); setMsg("Library cleared."); }} className="h-11 rounded-lg bg-bad px-4 font-semibold text-black">Yes, erase</button>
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

/** Push any unsynced changes before signing out; signing out clears this device's copy. */
async function signOut() {
  await flush().catch(() => {});
  const left = pendingCount();
  if (left && !confirm(`${left} change${left > 1 ? "s haven't" : " hasn't"} been saved to your account yet (you may be offline). Sign out anyway and lose ${left > 1 ? "them" : "it"}?`)) return;
  await getSupabase()?.auth.signOut();
  clearLocalAccountData();
}
