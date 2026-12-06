import { Link, type Href } from "expo-router";
import { diaryEpisode } from "@/lib/episodes";
import { useState } from "react";
import { Pressable, SectionList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C } from "../../lib/theme";
import { Poster, starText, s, Empty } from "../../components/ui";
import { Heart, Repeat } from "../../components/icons";
import { useStore, type DiaryEntry } from "@/lib/store";
import { mediaHref } from "@/lib/types";

const monthLabel = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1).toLocaleDateString(undefined, { month: "long", year: "numeric" }); };

export default function Diary() {
  const insets = useSafeAreaInsets();
  const diary = useStore((st) => st.diary);
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...diary].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const sections: { title: string; data: DiaryEntry[] }[] = [];
  for (const d of sorted) {
    const k = d.date.slice(0, 7);
    if (sections.at(-1)?.title !== k) sections.push({ title: k, data: [] });
    sections.at(-1)!.data.push(d);
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 12 }}>
      <Text style={[s.h1, { paddingHorizontal: 16 }]}>Diary</Text>
      <SectionList sections={sections} keyExtractor={(d) => d.id} stickySectionHeadersEnabled contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        renderSectionHeader={({ section }) => <Text style={{ color: C.ink, fontWeight: "800", fontSize: 16, backgroundColor: C.bg, paddingTop: 18, paddingBottom: 8 }}>{monthLabel(section.title)}</Text>}
        renderItem={({ item: d }) => (
          <Pressable onPress={() => d.review && setOpen(open === d.id ? null : d.id)} accessibilityHint={d.review ? "Shows the review" : undefined}
            style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }}>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Text style={{ width: 30, textAlign: "center", color: C.muted, fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{Number(d.date.slice(8))}</Text>
              <Link href={mediaHref(d.media) as Href} asChild><Pressable accessibilityRole="link" accessibilityLabel={d.media.title}><Poster m={d.media} width={40} /></Pressable></Link>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: C.ink, fontSize: 15, fontWeight: "600" }} numberOfLines={1}>{d.media.title}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ color: C.accent, fontSize: 15 }}>{starText(d.rating)}</Text>
                  {d.liked && <Heart size={14} color={C.accent} filled />}
                  {d.rewatch && <Repeat size={14} color={C.muted} />}
                  {!!d.review && <Text style={{ color: C.faint, fontSize: 12 }}>Review</Text>}
                  {!!diaryEpisode(d) && <Text style={{ color: C.faint, fontSize: 12 }} numberOfLines={1}>{diaryEpisode(d)}</Text>}
                </View>
              </View>
            </View>
            {open === d.id && <Text style={[s.body, { marginTop: 8, marginLeft: 42 }]}>{d.review}</Text>}
          </Pressable>
        )}
        ListEmptyComponent={<View style={{ marginTop: 24 }}><Empty title="Your diary is empty" body="Open any title and tap Log to record when you watched it." /></View>} />
    </View>
  );
}
