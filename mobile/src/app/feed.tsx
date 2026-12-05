import { Link, type Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { C } from "../lib/theme";
import { Poster, starText, s, Empty } from "../components/ui";
import { Heart } from "../components/icons";
import { useAuth } from "@/lib/auth";
import { feed, myLikes, setLike, likeCount, displayName, type ReviewRow } from "@/lib/social";
import { mediaHref } from "@/lib/types";

function Card({ r, liked: initial, me }: { r: ReviewRow; liked: boolean; me: string }) {
  const [liked, setLiked] = useState(initial);
  const [n, setN] = useState(likeCount(r));
  const [reveal, setReveal] = useState(!r.spoiler);
  const toggle = async () => {
    const next = !liked;
    setLiked(next); setN((x) => x + (next ? 1 : -1));
    try { await setLike(r.id, next, me); } catch { setLiked(!next); setN((x) => x + (next ? -1 : 1)); }
  };
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <Link href={mediaHref(r.media) as Href} asChild><Pressable accessibilityRole="link" accessibilityLabel={r.media.title}><Poster m={r.media} width={60} /></Pressable></Link>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: C.muted, fontSize: 13 }}><Text style={{ color: C.ink, fontWeight: "700" }}>{displayName(r.profiles)}</Text> {r.rewatch ? "rewatched" : r.review ? "reviewed" : "watched"}</Text>
        <Text style={{ color: C.ink, fontSize: 16, fontWeight: "700" }} numberOfLines={2}>{r.media.title}</Text>
        {r.rating != null && <Text style={{ color: C.accent, fontSize: 15 }}>{starText(r.rating)}</Text>}
        {!!r.review && (reveal ? <Text style={s.body}>{r.review}</Text> : (
          <Pressable onPress={() => setReveal(true)} accessibilityRole="button"><Text style={{ color: C.muted, textDecorationLine: "underline" }}>Contains spoilers. Show it.</Text></Pressable>
        ))}
        <Pressable onPress={toggle} hitSlop={8} accessibilityRole="button" accessibilityLabel={liked ? "Unlike review" : "Like review"} accessibilityState={{ selected: liked }}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, alignSelf: "flex-start", minHeight: 32 }}>
          <Heart size={18} color={liked ? C.accent : C.muted} filled={liked} /><Text style={{ color: liked ? C.accent : C.muted }}>{n}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function Feed() {
  const me = useAuth((st) => st.user?.id ?? null);
  const [data, setData] = useState<{ rows: ReviewRow[]; following: number; liked: Set<string> } | null>(null);
  const [err, setErr] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const fetchFeed = useCallback(async () => {
    if (!me) return null;
    const f = await feed(me);
    return { ...f, liked: await myLikes(me, f.rows.map((r) => r.id)) };
  }, [me]);
  const load = useCallback(() => fetchFeed().then((d) => { setData(d); setErr(""); }, (e) => setErr(e instanceof Error ? e.message : "Couldn't load the feed")), [fetchFeed]);
  useEffect(() => {
    let live = true;
    fetchFeed().then((d) => live && setData(d), (e) => live && setErr(e instanceof Error ? e.message : "Couldn't load the feed"));
    return () => { live = false; };
  }, [fetchFeed]);
  if (!me) return <View style={{ flex: 1, backgroundColor: C.bg, padding: 16 }}><Empty title="Sign in to see your feed" /></View>;
  if (!data && !err) return <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={C.accent} /></View>;
  return (
    <FlatList style={{ backgroundColor: C.bg }} data={data?.rows ?? []} keyExtractor={(r) => r.id} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.accent} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      renderItem={({ item }) => <Card r={item} liked={!!data?.liked.has(item.id)} me={me} />}
      ListEmptyComponent={<View style={{ marginTop: 24 }}><Empty title={err ? "Couldn't load the feed" : data?.following ? "Quiet in here" : "You're not following anyone yet"} body={err || (data?.following ? "Nobody you follow has logged anything yet." : "Find people on the Kinoko website and follow them.")} /></View>} />
  );
}
