"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { connectDrive, disconnectDrive, setupDrive, syncDrive, useDrive } from "@/lib/drive";
import { driveEnabled, webTokenSource } from "@/lib/google-web";
import { RelTime } from "./Social";

/** Starts Google Drive sync once saved data has loaded. Renders nothing. */
export function DriveProvider() {
  useEffect(() => {
    if (!driveEnabled) return;
    const start = () => setupDrive(webTokenSource);
    if (useStore.persist.hasHydrated()) start();
    else return useStore.persist.onFinishHydration(start);
  }, []);
  return null;
}

/** Profile card: connect, sync now, disconnect. */
export function DriveCard() {
  const { connected, status, lastSync, error } = useDrive();
  const [busy, setBusy] = useState(false);
  if (!driveEnabled) return null;
  const connect = async () => {
    setBusy(true);
    const ok = await connectDrive();
    setBusy(false);
    if (!ok) useDrive.setState({ status: "error", error: "Google sign-in was cancelled or blocked. Allow pop-ups for this site and try again." });
  };
  const line =
    !connected ? "Keep a copy of your library in your Google Drive and use it on all your devices."
    : status === "syncing" ? "Syncing…"
    : status === "needs-auth" ? "Sign in to Google again to keep syncing. Changes are saved on this device meanwhile."
    : status === "error" ? error ?? "Couldn't reach Google Drive."
    : null;
  return (
    <div className="mt-4 rounded-xl border border-line bg-surface p-4">
      <p className="font-semibold">Google Drive</p>
      <p className={`mt-1 text-[15px] ${status === "error" ? "text-bad" : "text-muted"}`} role="status">
        {line ?? <>Synced {lastSync ? <RelTime iso={lastSync} /> : ""}. Kinoko only sees its own hidden file in your Drive.</>}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {!connected ? (
          <button onClick={connect} disabled={busy} className="h-11 rounded-lg bg-accent px-4 font-semibold text-accent-ink hover:brightness-110 disabled:opacity-60">Connect Google Drive</button>
        ) : status === "needs-auth" ? (
          <button onClick={connect} disabled={busy} className="h-11 rounded-lg bg-accent px-4 font-semibold text-accent-ink hover:brightness-110 disabled:opacity-60">Sign in to Google</button>
        ) : (
          <button onClick={() => void syncDrive()} disabled={status === "syncing"} className="h-11 rounded-lg bg-raised px-4 font-medium hover:bg-line disabled:opacity-60">Sync now</button>
        )}
        {connected && <button onClick={disconnectDrive} className="h-11 rounded-lg px-4 font-medium text-muted hover:text-ink">Disconnect</button>}
      </div>
    </div>
  );
}
