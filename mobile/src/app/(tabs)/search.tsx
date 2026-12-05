import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { search } from "../../lib/catalog";
import { C } from "../../lib/theme";
import { PosterTile, s, Empty } from "../../components/ui";
import { Search as SearchIcon } from "../../components/icons";
import type { MediaCard } from "@/lib/types";

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cols = width > 700 ? 5 : 3;
  const tile = (width - 32 - (cols - 1) * 12) / cols;
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ term: string; items: MediaCard[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    const n = ++seq.current;
    if (term.length < 2) return;
    const t = setTimeout(async () => {
      setBusy(true);
      const items = await search(term).catch(() => null);
      if (n === seq.current) { setFound({ term, items: items ?? [] }); setFailed(items === null); setBusy(false); }
    }, 350);
    return () => clearTimeout(t);
  }, [q]);
  const results = q.trim().length < 2 ? null : found?.items ?? null;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 12 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <Text style={s.h1}>Search</Text>
        <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 24, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, paddingHorizontal: 14 }}>
          <SearchIcon size={18} color={C.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder="Films, series, anime…" placeholderTextColor={C.faint} autoCorrect={false} returnKeyType="search"
            accessibilityLabel="Search titles" style={{ flex: 1, height: 48, color: C.ink, fontSize: 16 }} />
          {busy && q.trim().length >= 2 && <ActivityIndicator color={C.accent} />}
        </View>
      </View>
      <FlatList data={results ?? []} key={cols} numColumns={cols} keyExtractor={(m) => m.kind + m.id}
        contentContainerStyle={{ padding: 16, gap: 16 }} columnWrapperStyle={{ gap: 12 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <PosterTile m={item} width={tile} />}
        ListEmptyComponent={results && failed ? <Empty title="Can't search right now" body="Check your connection and try again." /> : results ? <Empty title="No matches" body="Try a shorter title or the original-language name." /> : <Text style={[s.muted, { textAlign: "center", marginTop: 24 }]}>Type at least two letters.</Text>} />
    </View>
  );
}
