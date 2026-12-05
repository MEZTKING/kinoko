"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth";
import { useStore, useHydrated } from "@/lib/store";
import { Logo } from "./icons";

type Mode = "signin" | "signup" | "magic";

export function SignInForm() {
  const sb = getSupabase();
  const router = useRouter();
  const params = useSearchParams();
  const user = useAuth((s) => s.user);
  const hydrated = useHydrated();
  const guestCount = useStore((s) => (s.owner ? 0 : Object.keys(s.library).length));
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(params.get("error") ? { ok: false, text: "That sign-in link has expired or was already used. Request a new one." } : null);

  if (!sb) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="font-display text-[26px] font-extrabold">Accounts aren&apos;t set up</h1>
        <p className="mt-2 text-muted">This copy of Kinoko runs without accounts, so your library stays in this browser. To turn on accounts, add <code className="text-ink">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="text-ink">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to <code className="text-ink">.env.local</code>.</p>
      </div>
    );
  }
  if (user) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="font-display text-[26px] font-extrabold">You&apos;re signed in</h1>
        <p className="mt-2 text-muted">{user.email}</p>
        <Link href="/profile" className="mt-5 inline-flex h-11 items-center rounded-full bg-accent px-5 font-semibold text-accent-ink">Go to your profile</Link>
      </div>
    );
  }

  const redirect = typeof window !== "undefined" ? `${window.location.origin}/auth/callback?next=/profile` : undefined;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/profile");
      } else if (mode === "signup") {
        const u = username.trim().toLowerCase();
        if (!/^[a-z0-9_]{3,20}$/.test(u)) throw new Error("Usernames are 3–20 letters, numbers or underscores.");
        const { data: taken } = await sb.from("profiles").select("id").eq("username", u).maybeSingle();
        if (taken) throw new Error("That username is taken.");
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username: u }, emailRedirectTo: redirect } });
        if (error) throw error;
        if (data.session) router.push("/profile");
        else setMsg({ ok: true, text: `Check ${email} for a link to confirm your account.` });
      } else {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setMsg({ ok: true, text: `We sent a sign-in link to ${email}.` });
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  };

  const field = "h-12 w-full rounded-lg border border-line bg-bg px-3 text-[16px] placeholder:text-faint focus:border-accent/70 outline-none";
  return (
    <div className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
      <Logo size={36} />
      <h1 className="mt-3 font-display text-[28px] font-extrabold leading-tight">{mode === "signup" ? "Create your account" : "Sign in to Kinoko"}</h1>
      <p className="mt-1 text-[15px] text-muted">Your diary on every device, and friends to follow.</p>
      {hydrated && guestCount > 0 && <p className="mt-3 rounded-lg bg-good/10 px-3 py-2 text-[14px] text-good">The {guestCount} title{guestCount > 1 ? "s" : ""} in this browser will be added to your account.</p>}
      <div className="mt-5 grid grid-cols-3 gap-1 rounded-lg bg-bg p-1" role="tablist">
        {([["signin", "Password"], ["magic", "Email link"], ["signup", "New account"]] as const).map(([m, l]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setMsg(null); }}
            className={`h-10 rounded-md text-[14px] font-medium ${mode === m ? "bg-raised text-ink" : "text-muted hover:text-ink"}`}>{l}</button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-3">
        {mode === "signup" && (
          <label className="grid gap-1 text-[14px] text-muted">Username
            <input id="signup-username" className={field} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" placeholder="e.g. cinephile_42" required />
          </label>
        )}
        <label className="grid gap-1 text-[14px] text-muted">Email
          <input id="auth-email" className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        {mode !== "magic" && (
          <label className="grid gap-1 text-[14px] text-muted">Password
            <input id="auth-password" className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8}
              autoComplete={mode === "signup" ? "new-password" : "current-password"} required />
          </label>
        )}
        <button disabled={busy} className="mt-1 h-12 rounded-full bg-accent font-semibold text-accent-ink hover:brightness-110 disabled:opacity-60">
          {busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Email me a link"}
        </button>
        {msg && <p role="status" className={`text-[15px] ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p>}
      </form>
    </div>
  );
}
