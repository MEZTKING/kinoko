import { Link, router, type Href } from "expo-router";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C } from "../../lib/theme";
import { Button, Poster, SectionTitle, s } from "../../components/ui";
import { getSupabase, supabaseEnabled } from "../../lib/supabase";
import { useStore, STATUS_LABEL, STATUS_ORDER } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { clearLocalAccountData, flush, pendingCount } from "@/lib/sync";
import { flushStorage, storageError } from "../../lib/storage";
import { computeStats, fmtHours } from "@/lib/stats";
import { mediaHref } from "@/lib/types";
import { DriveCard } from "../../components/DriveCard";

const SYNC = { off: "Not syncing", syncing: "Saving…", synced: "Saved to your account", error: "Sync problem", offline: "Offline. Will sync later." } as const;

export default function Profile() {
  const insets = useSafeAreaInsets();
  const st = useStore();
  const { user, profile, sync, syncError } = useAuth();
  const stats = computeStats(st.library, st.diary);
  const favs = Object.values(st.library).filter((e) => e.favorite).slice(0, 4);
  const name = profile?.display_name || profile?.username || st.profile.name;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 48 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: C.accentInk, fontSize: 28, fontWeight: "800" }}>{name[0]?.toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.h1, { fontSize: 28 }]} numberOfLines={1}>{name}</Text>
          <Text style={s.muted}>@{profile?.username ?? st.profile.handle}</Text>
        </View>
      </View>
      {user ? (
        <View style={{ marginTop: 14, gap: 10 }}>
          <Text style={{ color: sync === "error" ? C.bad : C.muted, fontSize: 14 }}>{user.email} · {sync === "error" && syncError ? (/network|fetch/i.test(syncError) ? SYNC.offline : syncError) : SYNC[sync]}</Text>
          {storageError && <Text style={{ color: C.bad, fontSize: 14 }}>Couldn’t save to this device: {storageError}</Text>}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label="Feed" onPress={() => router.push("/feed")} style={{ flex: 1 }} />
            <Button label="Sign out" kind="ghost" onPress={signOut} style={{ flex: 1 }} />
          </View>
        </View>
      ) : supabaseEnabled ? (
        <View style={{ marginTop: 14, gap: 8 }}>
          <Text style={s.muted}>Sign in to back up your diary and follow friends.</Text>
          <Button label="Sign in or create account" onPress={() => router.push("/signin")} />
        </View>
      ) : (
        <Text style={[s.muted, { marginTop: 12 }]}>Your library is saved on this device.</Text>
      )}

      <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 20, borderWidth: 1, borderColor: C.line, borderRadius: 12, overflow: "hidden" }}>
        {[["Hours", fmtHours(stats.totalMinutes)], ["Titles", stats.titles], ["Episodes", stats.episodes], [`In ${stats.year}`, stats.yearLogs]].map(([k, v]) => (
          <View key={k} style={{ width: "50%", padding: 14, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.line }}>
            <Text style={{ color: C.ink, fontSize: 26, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{v}</Text>
            <Text style={s.muted}>{k}</Text>
          </View>
        ))}
      </View>

      <SectionTitle title="Top four" />
      <View style={{ flexDirection: "row", gap: 10 }}>
        {Array.from({ length: 4 }, (_, i) => favs[i] ? (
          <Link key={favs[i].key} href={mediaHref(favs[i].media) as Href} asChild><Pressable style={{ flex: 1 }} accessibilityRole="link" accessibilityLabel={favs[i].media.title}><Poster m={favs[i].media} /></Pressable></Link>
        ) : <View key={i} style={{ flex: 1, aspectRatio: 2 / 3, borderRadius: 6, borderWidth: 1, borderStyle: "dashed", borderColor: C.line }} />)}
      </View>

      <SectionTitle title="By status" />
      <View style={{ gap: 8 }}>
        {STATUS_ORDER.map((k) => (
          <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={s.body}>{STATUS_LABEL[k]}</Text>
            <Text style={[s.body, { fontVariant: ["tabular-nums"], color: C.muted }]}>{Object.values(st.library).filter((e) => e.status === k).length}</Text>
          </View>
        ))}
      </View>
      <DriveCard />
      <Text style={[s.muted, { marginTop: 24, fontSize: 13 }]}>To import from Letterboxd or MyAnimeList, use Import on the Kinoko website, then connect the same Google Drive on both to sync.</Text>
    </ScrollView>
  );
}

/** Push unsynced changes first; signing out clears this device's copy of the account's data. */
async function signOut() {
  await flush().catch(() => {});
  const go = async () => { await getSupabase()?.auth.signOut(); clearLocalAccountData(); await flushStorage(); };
  const left = pendingCount();
  if (!left) return go();
  Alert.alert("Unsaved changes", `${left} change${left > 1 ? "s haven't" : " hasn't"} reached your account yet (you may be offline). Signing out now loses ${left > 1 ? "them" : "it"}.`, [
    { text: "Stay signed in", style: "cancel" },
    { text: "Sign out", style: "destructive", onPress: () => void go() },
  ]);
}
