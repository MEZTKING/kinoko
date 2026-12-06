import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { isRealDate } from "@/lib/dates";
import { detail } from "../../../lib/catalog";
import { C, KIND_COLOR, STATUS_COLOR } from "../../../lib/theme";
import { EpisodeGrid } from "../../../components/EpisodeGrid";
import { Button, Chip, Poster, PosterTile, SectionTitle, Stars, s, Empty, ProgressBar } from "../../../components/ui";
import { Clock, Eye, Heart, Minus, Plus } from "../../../components/icons";
import { useStore, snap, today, STATUS_LABEL, STATUS_ORDER, totalUnits, type Status } from "@/lib/store";
import { mediaKey, type MediaDetail, type MediaSnap } from "@/lib/types";

const tap = () => { if (Platform.OS !== "web") void Haptics.selectionAsync(); };

function LogSheet({ media, onClose }: { media: MediaSnap; onClose: () => void }) {
  const key = mediaKey(media);
  const lib = useStore((st) => st.library[key]);
  const prior = useStore((st) => st.diary.some((d) => d.key === key));
  const log = useStore((st) => st.log);
  const [date, setDate] = useState(today());
  const [rating, setRating] = useState<number | null>(lib?.rating ?? null);
  const [liked, setLiked] = useState(lib?.liked ?? false);
  const [rewatch, setRewatch] = useState(prior);
  const [spoiler, setSpoiler] = useState(false);
  const [review, setReview] = useState("");
  const valid = isRealDate(date) && date <= today();
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: C.surface }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
          <Text style={[s.h1, { fontSize: 24 }]}>Log {media.title}</Text>
          <View style={{ gap: 6 }}>
            <Text style={s.muted}>Watched on (YYYY-MM-DD)</Text>
            <TextInput value={date} onChangeText={setDate} style={[s.input, !valid && { borderColor: C.bad }]} keyboardType="numbers-and-punctuation" accessibilityLabel="Date watched" />
            {!valid && <Text style={{ color: C.bad, fontSize: 13 }}>Use a date like {today()}, not in the future.</Text>}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Stars value={rating} onChange={(r) => { tap(); setRating(r); }} size={36} />
            <Pressable onPress={() => { tap(); setLiked(!liked); }} accessibilityRole="switch" accessibilityState={{ checked: liked }} accessibilityLabel="Like" hitSlop={8}>
              <Heart size={30} color={liked ? C.accent : C.muted} filled={liked} />
            </Pressable>
          </View>
          <TextInput value={review} onChangeText={setReview} placeholder="Write a review (optional)" placeholderTextColor={C.faint} multiline maxLength={20000}
            style={[s.input, { height: 140, paddingTop: 12, textAlignVertical: "top" }]} accessibilityLabel="Review" />
          {[["I've seen this before", rewatch, setRewatch], ["Contains spoilers", spoiler, setSpoiler]].map(([label, v, set]) => (
            <View key={label as string} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={s.body}>{label as string}</Text>
              <Switch value={v as boolean} onValueChange={set as (b: boolean) => void} trackColor={{ true: C.accent, false: C.line }} accessibilityLabel={label as string} />
            </View>
          ))}
          <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
            <Button label="Cancel" kind="ghost" onPress={onClose} style={{ flex: 1 }} />
            <Button label="Save" disabled={!valid} onPress={() => { log({ media, date, rating, liked, rewatch, spoiler, review: review.trim() }); onClose(); }} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Actions({ m }: { m: MediaDetail }) {
  const media = snap(m);
  const key = mediaKey(m);
  const e = useStore((st) => st.library[key]);
  const upsert = useStore((st) => st.upsert);
  const remove = useStore((st) => st.remove);
  const bump = useStore((st) => st.bumpProgress);
  const [logOpen, setLogOpen] = useState(false);
  const isMovie = m.kind === "movie";
  const total = totalUnits(media);
  const done = e?.status === "completed";
  const big = (active: boolean, color: string, label: string, icon: React.ReactNode, onPress: () => void) => (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 4, paddingVertical: 12, borderRadius: 10, backgroundColor: pressed ? C.raised : "transparent" })}>
      {icon}<Text style={{ color: active ? color : C.muted, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: C.line, marginTop: 18 }}>
      <View style={{ flexDirection: "row", padding: 6 }}>
        {big(done, C.good, done ? (isMovie ? "Watched" : "Completed") : isMovie ? "Watch" : "Complete", <Eye size={26} color={done ? C.good : C.muted} />,
          () => (done ? upsert(media, { status: isMovie ? "planning" : "watching", completedAt: undefined }) : upsert(media, { status: "completed" })))}
        {big(!!e?.liked, C.accent, e?.liked ? "Liked" : "Like", <Heart size={26} color={e?.liked ? C.accent : C.muted} filled={e?.liked} />,
          () => upsert(media, { liked: !e?.liked, ...(e ? {} : { status: "completed" as Status }) }))}
        {big(e?.status === "planning", C.series, "Watchlist", <Clock size={26} color={e?.status === "planning" ? C.series : C.muted} />,
          () => (e?.status === "planning" ? remove(key) : upsert(media, { status: "planning" })))}
      </View>
      {!isMovie && (
        <View style={{ borderTopWidth: 1, borderTopColor: C.line, padding: 14, gap: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {STATUS_ORDER.map((st) => <Chip key={st} label={STATUS_LABEL[st]} active={e?.status === st} color={STATUS_COLOR[st]} onPress={() => { tap(); upsert(media, { status: st }); }} />)}
          </ScrollView>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text style={[s.muted, { flex: 1 }]}>Episode <Text style={{ color: C.ink, fontWeight: "700" }}>{e?.progress ?? 0}</Text> of {total || "?"}</Text>
            <Pressable onPress={() => { tap(); if (e) bump(key, -1); }} disabled={!e?.progress} accessibilityRole="button" accessibilityLabel="Previous episode"
              style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: C.raised, alignItems: "center", justifyContent: "center", opacity: e?.progress ? 1 : 0.4 }}><Minus size={18} color={C.ink} /></Pressable>
            <Pressable onPress={() => { tap(); if (e) bump(key, 1); else upsert(media, { status: "watching", progress: 1 }); }} accessibilityRole="button" accessibilityLabel="Next episode"
              style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}><Plus size={18} color={C.accentInk} /></Pressable>
          </View>
          {total > 0 && <ProgressBar value={(e?.progress ?? 0) / total} />}
        </View>
      )}
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, padding: 14, gap: 6 }}>
        <Text style={s.muted}>{e?.rating ? `Your rating · ${e.rating}/10` : "Rate"}</Text>
        <Stars value={e?.rating ?? null} onChange={(r) => { tap(); upsert(media, { rating: r, ...(e ? {} : { status: "completed" as Status }) }); }} />
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, padding: 12 }}>
        <Button label="Log or review" onPress={() => setLogOpen(true)} />
      </View>
      {logOpen && <LogSheet media={media} onClose={() => setLogOpen(false)} />}
    </View>
  );
}

export default function TitleScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const insets = useSafeAreaInsets();
  const [loaded, setLoaded] = useState<{ key: string; m: MediaDetail | null } | null>(null);
  useEffect(() => {
    let live = true;
    const key = `${kind}:${id}`;
    detail(kind, id).then((m) => live && setLoaded({ key, m }), () => live && setLoaded({ key, m: null }));
    return () => { live = false; };
  }, [kind, id]);
  const m = loaded?.key === `${kind}:${id}` ? loaded.m : undefined;
  if (m === undefined) return <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={C.accent} /></View>;
  if (!m) return <View style={{ flex: 1, backgroundColor: C.bg, padding: 16, paddingTop: insets.top + 60 }}><Empty title="Couldn't load this title" body={kind === "anime" ? "Check your connection and try again." : "Films and series need the app to be connected to a Kinoko web server."} /></View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 48 }}>
      <View style={{ height: 230 }}>
        {(m.backdrop || m.poster) && <Image source={m.backdrop ?? m.poster} alt="" style={{ position: "absolute", inset: 0, opacity: m.backdrop ? 0.75 : 0.35 }} contentFit="cover" blurRadius={m.backdrop ? 0 : 20} />}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 140, backgroundColor: C.bg, opacity: 0.6 }} />
      </View>
      <View style={{ paddingHorizontal: 16, marginTop: -110 }}>
        <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-end" }}>
          <Poster m={m} width={120} />
          <View style={{ flex: 1, paddingBottom: 4 }}>
            <Text style={{ color: KIND_COLOR[m.kind], fontSize: 13, fontWeight: "700" }}>{m.kind === "anime" ? `Anime${m.format && m.format !== "TV" ? ` · ${m.format}` : ""}` : m.kind === "movie" ? "Film" : "Series"} <Text style={{ color: C.faint }}>· {m.year ?? "TBA"}</Text></Text>
            <Text style={{ color: C.ink, fontSize: 26, fontWeight: "800", letterSpacing: -0.5, lineHeight: 29 }}>{m.title}</Text>
            {m.score ? <Text style={[s.muted, { marginTop: 4 }]}>{(m.score / 10).toFixed(1)} community score</Text> : null}
          </View>
        </View>
        {m.creators.length > 0 && <Text style={[s.muted, { marginTop: 12 }]}>{m.creators.map((c) => c.name).join(", ")}</Text>}
        <Actions m={m} />
        <EpisodeGrid m={m} />
        <Text style={[s.body, { marginTop: 18, color: "#dfe3ea" }]}>{m.overview || "No synopsis yet."}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
          {m.genres.map((g) => <View key={g} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ color: C.muted, fontSize: 13 }}>{g}</Text></View>)}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 16, rowGap: 10 }}>
          {([["Episodes", m.kind !== "movie" ? m.episodes : undefined], ["Runtime", m.runtime ? `${m.runtime} min` : undefined], ["Status", m.status], [m.kind === "tv" ? "Network" : "Studio", m.studio], ["Season", m.season]] as [string, string | number | undefined][])
            .filter(([, v]) => v).map(([k, v]) => (
              <View key={k} style={{ width: "50%" }}><Text style={{ color: C.faint, fontSize: 12 }}>{k}</Text><Text style={{ color: C.ink, fontSize: 15, textTransform: "capitalize" }}>{String(v)}</Text></View>
            ))}
        </View>
      </View>
      {m.recommendations.length > 0 && (
        <>
          <View style={{ paddingHorizontal: 16 }}><SectionTitle title="If you liked this" /></View>
          <FlatList horizontal data={m.recommendations} keyExtractor={(r) => r.kind + r.id} showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} renderItem={({ item }) => <PosterTile m={item} width={110} />} />
        </>
      )}
    </ScrollView>
  );
}
