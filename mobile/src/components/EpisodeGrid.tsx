import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useStore, snap, isFilmLike } from "@/lib/store";
import { epKey, seasonList, watchedMap } from "@/lib/episodes";
import { mediaKey, type MediaDetail } from "@/lib/types";
import { C } from "../lib/theme";
import { Chip, SectionTitle } from "./ui";

/** Tick off episodes season by season (same data as the website's grid). */
export function EpisodeGrid({ m }: { m: MediaDetail }) {
  const media = snap(m);
  const entry = useStore((st) => st.library[mediaKey(m)]);
  const setEpisodes = useStore((st) => st.setEpisodes);
  const [picked, setPicked] = useState<number | null>(null);
  const seasons = seasonList(media);
  if (isFilmLike(media) || !seasons.length) return null;

  const watched = watchedMap(media, entry?.progress ?? 0, entry?.watched);
  const has = (season: number, ep: number) => epKey(season, ep) in watched;
  const seasonDone = (i: number) => Array.from({ length: seasons[i] }, (_, j) => has(i + 1, j + 1)).every(Boolean);
  const firstOpen = seasons.findIndex((_, i) => !seasonDone(i));
  const season = picked ?? (firstOpen >= 0 ? firstOpen + 1 : seasons.length);
  const eps = Array.from({ length: seasons[season - 1] }, (_, j) => ({ season, episode: j + 1 }));
  const allSeen = eps.every((e) => has(e.season, e.episode));
  const names = m.seasons?.map((x) => x.name) ?? [];
  const total = seasons.reduce((a, b) => a + b, 0);
  const toggle = (eps: { season: number; episode: number }[], on: boolean) => {
    void Haptics.selectionAsync().catch(() => {});
    setEpisodes(media, eps, on);
  };

  return (
    <View>
      <SectionTitle title="Episodes" right={<Text style={{ color: C.muted, fontSize: 14 }}>{entry?.progress ?? 0} of {total}</Text>} />
      {seasons.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
          {seasons.map((_, i) => {
            const name = names[i] && !/^season \d+$/i.test(names[i]!) ? names[i]! : `Season ${i + 1}`;
            return <Chip key={i} label={`${name}${seasonDone(i) ? " ✓" : ""}`} active={season === i + 1} color={C.ink} onPress={() => setPicked(i + 1)} />;
          })}
        </ScrollView>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {eps.map(({ episode }) => {
          const on = has(season, episode);
          return (
            <Pressable key={episode} onPress={() => toggle([{ season, episode }], !on)}
              accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              accessibilityLabel={`${seasons.length > 1 ? `Season ${season}, episode` : "Episode"} ${episode}`}
              style={({ pressed }) => ({
                width: 48, height: 44, borderRadius: 9, alignItems: "center", justifyContent: "center",
                backgroundColor: on ? C.good : pressed ? C.raised : C.surface, borderWidth: on ? 0 : 1, borderColor: C.line,
              })}>
              <Text style={{ color: on ? C.bg : C.muted, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] }}>{episode}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={() => toggle(eps, !allSeen)} accessibilityRole="button" style={{ paddingVertical: 12 }}>
        <Text style={{ color: C.muted, fontSize: 14 }}>{allSeen ? "Unmark" : "Mark"} {seasons.length > 1 ? "season" : "all"} {allSeen ? "" : "watched"}</Text>
      </Pressable>
    </View>
  );
}
