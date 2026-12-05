import { Image } from "expo-image";
import { Link, type Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { discover, filmsEnabled } from "../../lib/catalog";
import { C } from "../../lib/theme";
import { Poster, PosterTile, ProgressBar, SectionTitle, s, Empty } from "../../components/ui";
import { Plus } from "../../components/icons";
import { useStore, totalUnits } from "@/lib/store";
import { mediaHref, type AiringItem, type MediaCard } from "@/lib/types";

function countdown(at: number) {
  const sec = at - Date.now() / 1000;
  if (sec <= 0) return "Out now";
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `in ${d}d ${h}h` : h ? `in ${h}h ${m}m` : `in ${m}m`;
}

function Rail({ items }: { items: MediaCard[] }) {
  return (
    <FlatList horizontal data={items} keyExtractor={(m) => m.kind + m.id} showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} renderItem={({ item }) => <PosterTile m={item} width={118} />} />
  );
}

export default function Discover() {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Awaited<ReturnType<typeof discover>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const library = useStore((st) => st.library);
  const bump = useStore((st) => st.bumpProgress);
  const load = useCallback(() => discover().then((d) => { setData(d); setFailed(false); }, () => setFailed(true)), []);
  useEffect(() => {
    let live = true;
    discover().then((d) => live && setData(d), () => live && setFailed(true));
    return () => { live = false; };
  }, []);
  const watching = Object.values(library).filter((e) => e.status === "watching").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const airing: AiringItem[] = data?.airing.filter((a, i, all) => all.findIndex((x) => x.media.id === a.media.id) === i).slice(0, 12) ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.accent} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <View style={{ paddingHorizontal: 16 }}>
        <Text style={[s.h1, { fontSize: 30 }]}>kinoko</Text>
        <Text style={[s.muted, { marginTop: 2 }]}>Films, series and anime in one diary.</Text>
      </View>

      {watching.length > 0 && (
        <View style={{ paddingHorizontal: 16 }}>
          <SectionTitle title="Continue watching" />
          <View style={{ gap: 10 }}>
            {watching.slice(0, 5).map((e) => {
              const total = totalUnits(e.media);
              return (
                <View key={e.key} style={{ flexDirection: "row", gap: 12, backgroundColor: C.surface, borderRadius: 12, padding: 10, alignItems: "center" }}>
                  <Link href={mediaHref(e.media) as Href} asChild><Pressable accessibilityRole="link" accessibilityLabel={e.media.title}><Poster m={e.media} width={52} /></Pressable></Link>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={{ color: C.ink, fontSize: 15, fontWeight: "600" }} numberOfLines={2}>{e.media.title}</Text>
                    <Text style={{ color: C.muted, fontSize: 13 }}>Episode {e.progress} of {total || "?"}</Text>
                    <ProgressBar value={total ? e.progress / total : 0.05} />
                  </View>
                  <Pressable onPress={() => bump(e.key, 1)} accessibilityRole="button" accessibilityLabel={`Mark episode ${e.progress + 1} of ${e.media.title} watched`}
                    style={({ pressed }) => ({ height: 44, paddingHorizontal: 12, borderRadius: 10, backgroundColor: pressed ? C.accent : C.raised, flexDirection: "row", alignItems: "center", gap: 4 })}>
                    <Plus size={16} color={C.ink} /><Text style={{ color: C.ink, fontWeight: "700" }}>Ep</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {failed && <View style={{ padding: 16 }}><Empty title="Couldn't reach the catalogue" body="Pull down to try again." /></View>}

      {airing.length > 0 && (
        <>
          <View style={{ paddingHorizontal: 16 }}><SectionTitle title="Airing soon" /></View>
          <FlatList horizontal data={airing} keyExtractor={(a) => a.media.id + ":" + a.episode} showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}
            renderItem={({ item: a }) => (
              <Link href={mediaHref(a.media) as Href} asChild>
                <Pressable style={{ width: 250, flexDirection: "row", gap: 10, backgroundColor: C.surface, borderRadius: 12, padding: 10 }}>
                  <Image source={a.media.poster} alt="" style={{ width: 52, aspectRatio: 2 / 3, borderRadius: 4 }} />
                  <View style={{ flex: 1, justifyContent: "space-between" }}>
                    <Text style={{ color: C.ink, fontWeight: "600", fontSize: 14 }} numberOfLines={2}>{a.media.title}</Text>
                    <Text style={{ color: C.muted, fontSize: 13 }}>Episode {a.episode}</Text>
                    <Text style={{ color: C.good, fontSize: 13, fontWeight: "700" }}>{countdown(a.airingAt)}</Text>
                  </View>
                </Pressable>
              </Link>
            )} />
        </>
      )}

      {data && (
        <>
          <View style={{ paddingHorizontal: 16 }}><SectionTitle title="Trending anime" /></View>
          <Rail items={data.anime} />
          {data.films.length > 0 && (<><View style={{ paddingHorizontal: 16 }}><SectionTitle title="Films people are watching" /></View><Rail items={data.films} /></>)}
          {data.series.length > 0 && (<><View style={{ paddingHorizontal: 16 }}><SectionTitle title="Series people are watching" /></View><Rail items={data.series} /></>)}
          {!filmsEnabled && <Text style={[s.muted, { padding: 16, fontSize: 13 }]}>Films and series appear once the app is connected to a Kinoko web server (EXPO_PUBLIC_API_URL).</Text>}
        </>
      )}
      {!data && !failed && <View style={{ padding: 16, gap: 12 }}>{[0, 1].map((i) => <View key={i} style={{ height: 180, borderRadius: 12, backgroundColor: C.surface }} />)}</View>}
    </ScrollView>
  );
}
