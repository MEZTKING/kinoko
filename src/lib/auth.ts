"use client";
import { create } from "zustand";
import type { ProfileRow } from "./db";

export type SyncStatus = "off" | "syncing" | "synced" | "error" | "offline";

interface AuthState {
  ready: boolean;
  user: { id: string; email?: string } | null;
  profile: ProfileRow | null;
  sync: SyncStatus;
  syncError: string | null;
  set: (p: Partial<Omit<AuthState, "set">>) => void;
}

export const useAuth = create<AuthState>()((set) => ({
  ready: false, user: null, profile: null, sync: "off", syncError: null,
  set: (p) => set(p),
}));
