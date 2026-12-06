"use client";
// Google sign-in for the browser (Google Identity Services, token model). Only asks for access to
// Kinoko's own hidden folder in Drive. Tokens live in memory and last about an hour.
import { DRIVE_SCOPE, type TokenSource } from "./drive";

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
export const driveEnabled = !!GOOGLE_CLIENT_ID;

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: TokenResponse) => void };
type GoogleGlobal = { accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: unknown) => void }) => TokenClient } } };

let script: Promise<void> | null = null;
let token: { value: string; expires: number } | null = null;

function loadScript(): Promise<void> {
  script ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { script = null; reject(new Error("Couldn't load Google sign-in")); };
    document.head.appendChild(s);
  });
  return script;
}

export const webTokenSource: TokenSource = async (interactive) => {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  // Getting a new token opens a Google window, which browsers only allow right after a click.
  if (!interactive || !driveEnabled) return null;
  await loadScript();
  const g = (window as unknown as { google: GoogleGlobal }).google;
  return new Promise((resolve) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        if (!r.access_token) return resolve(null);
        token = { value: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 };
        resolve(token.value);
      },
      error_callback: () => resolve(null),
    });
    client.requestAccessToken({ prompt: "" });
  });
};
