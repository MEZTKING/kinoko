import { Link, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, KIND_COLOR, STATUS_COLOR } from "../../lib/theme";
import { Chip, Poster, ProgressBar, Stars, s, Empty } from "../../components/ui";
import { Plus } from "../../components/icons";
import { useStore, STATUS_LABEL, STATUS_ORDER, totalUnits, type Status, type LibraryEntry } from "@/lib/store";
import { mediaHref, type Kind } from "@/lib/types";

const KINDS: { k: "all" | Kind; label: string }[] = [{ k: "all", label: "Everything" }, { k: "anime", label: "Anime" }, { k: "movie", label: "Films" }, { k: "tv", label: "Series" }];

function Row({ e }: { e: LibraryEntry }) {
  const upsert = useStore((st) => st.upsert);
  const bump = useStore((st) => st.bumpProgress);
  const total = totalUnits(e.media);
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <Link href={mediaHref(e.media) as Href} asChild><Pressable accessibilityRole="link" accessibilityLabel={e.media.title}><Poster m={e.media} width={56} /></Pressable></Link>
      <View style={{ flex: 1, gap: 5 }}>
        <Link href={mediaHref(e.media) as Href} asChild><Pressable><Text style={{ color: C.ink, fontSize: 15, fontWeight: "600" }} numberOfLines={2}>{e.media.title}</Text></Pressable></Link>
        <Text style={{ fontSize: 12, color: C.faint }}>
          <Text style={{ color: KIND_COLOR[e.media.kind] }}>{e.media.kind === "anime" ? "Anime" : e.media.kind === "movie" ? "Film" : "Series"}</Text>
          {e.media.year ? `  ${e.media.year}` : ""}  <Text style={{ color: STATUS_COLOR[e.status] }}>{STATUS_LABEL[e.status]}</Text>
        </Text>
        {e.media.kind !== "movie" && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}><ProgressBar value={total ? e.progress / total : 0} /></View>
            <Text style={{ color: C.muted, fontSize: 12, fontVariant: ["tabular-nums"] }}>{e.progress}/{total || "?"}</Text>
            <Pressable onPress={() => bump(e.key, 1)} disabled={!!total && e.progress >= total} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Add an episode to ${e.media.title}`}
              style={({ pressed }) => ({ width: 36, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.accent : C.raised, opacity: total && e.progress >= total ? 0.3 : 1 })}>
              <Plus size={15} color={C.ink} />
            </Pressable>
          </View>
        )}
        <Stars value={e.rating} size={22} onChange={(r) => upsert(e.media, { rating: r })} />
      </View>
    </View>
  );
}

export default function Library() {
  const insets = useSafeAreaInsets();
  const library = useStore((st) => st.library);
  const [status, setStatus] = useState<Status | "all">("all");
  const [kind, setKind] = useState<"all" | Kind>("all");
  const all = useMemo(() => Object.values(library).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [library]);
  const byKind = all.filter((e) => kind === "all" || e.media.kind === kind);
  const shown = byKind.filter((e) => status === "all" || e.status === status);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 12 }}>
      <Text style={[s.h1, { paddingHorizontal: 16 }]}>Library</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {KINDS.map(({ k, label }) => <Chip key={k} label={label} active={kind === k} color={C.ink} onPress={() => setKind(k)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 8 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {(["all", ...STATUS_ORDER] as const).map((st) => (
          <Chip key={st} label={`${st === "all" ? "All" : STATUS_LABEL[st]} ${st === "all" ? byKind.length : byKind.filter((e) => e.status === st).length}`}
            active={status === st} color={st === "all" ? C.accent : STATUS_COLOR[st]} onPress={() => setStatus(st)} />
        ))}
      </ScrollView>
      <FlatList data={shown} keyExtractor={(e) => e.key} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        renderItem={({ item }) => <Row e={item} />}
        ListEmptyComponent={<View style={{ marginTop: 24 }}><Empty title={all.length ? "No titles match" : "Nothing here yet"} body={all.length ? "Try another status or type." : "Search for something you've watched and add it."} /></View>} />
    </View>
  );
}
