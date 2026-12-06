import { useState } from "react";
import { Text, View } from "react-native";
import { connectDrive, disconnectDrive, syncDrive, useDrive } from "@/lib/drive";
import { driveEnabled, forgetGoogle } from "../lib/google";
import { C } from "../lib/theme";
import { Button, SectionTitle, s } from "./ui";

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString();
};

/** Back up and sync this phone's library through the user's Google Drive. */
export function DriveCard() {
  const { connected, status, lastSync, error } = useDrive();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!driveEnabled) return null;

  const connect = async () => {
    setBusy(true); setMsg(null);
    const ok = await connectDrive().catch(() => false);
    setBusy(false);
    if (!ok) setMsg("Google sign-in was cancelled or didn’t finish.");
  };
  const text = !connected ? "Keep a copy in your Google Drive and sync it with your other devices."
    : status === "syncing" ? "Syncing…"
    : status === "needs-auth" ? "Sign in to Google again to keep syncing."
    : status === "error" ? (error ?? "Couldn’t reach Google Drive.") + " Your data is safe on this phone."
    : lastSync ? `Synced ${ago(lastSync)}` : "Connected";

  return (
    <View>
      <SectionTitle title="Google Drive backup" />
      <Text style={[s.muted, { color: status === "error" ? C.bad : C.muted, marginBottom: 10 }]}>{msg ?? text}</Text>
      {!connected ? <Button label="Connect Google Drive" onPress={connect} busy={busy} />
        : status === "needs-auth" ? <Button label="Sign in to Google" onPress={connect} busy={busy} />
        : (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label="Sync now" onPress={() => void syncDrive()} busy={status === "syncing"} style={{ flex: 1 }} />
            <Button label="Disconnect" kind="ghost" onPress={() => { disconnectDrive(); void forgetGoogle(); }} style={{ flex: 1 }} />
          </View>
        )}
    </View>
  );
}
