import { useId, type ReactNode } from "react";
import { Image } from "expo-image";
import { Link, type Href } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { C, KIND_COLOR } from "../lib/theme";
import { KIND_LABEL, mediaHref, type MediaCard } from "@/lib/types";

export function Poster({ m, width, style }: { m: Pick<MediaCard, "poster" | "title" | "kind">; width?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.poster, width ? { width } : { width: "100%" }, style]}>
      {m.poster ? (
        <Image source={m.poster} alt="" style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={m.poster} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: KIND_COLOR[m.kind] + "22", justifyContent: "flex-end", padding: 8 }]}>
          <Text style={{ color: C.ink, fontSize: 13, fontWeight: "600" }} numberOfLines={3}>{m.title}</Text>
        </View>
      )}
    </View>
  );
}

export function PosterTile({ m, width, note }: { m: MediaCard; width: number; note?: string }) {
  return (
    <Link href={mediaHref(m) as Href} asChild>
      <Pressable style={{ width }} accessibilityRole="link" accessibilityLabel={`${m.title}${m.year ? `, ${m.year}` : ""}`}>
        <Poster m={m} width={width} />
        <Text style={s.tileTitle} numberOfLines={2}>{m.title}</Text>
        <Text style={s.tileMeta} numberOfLines={1}>
          <Text style={{ color: KIND_COLOR[m.kind] }}>{m.kind === "anime" ? "Anime" : KIND_LABEL[m.kind]}</Text>
          {m.year ? `  ${m.year}` : ""}{note ? `  ${note}` : ""}
        </Text>
      </Pressable>
    </Link>
  );
}

const STAR = "m12 2.8 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2-4.6-4.4 6.3-.9L12 2.8Z";
function Star({ fill, size, id }: { fill: number; size: number; id: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <Stop offset={fill} stopColor={C.accent} />
          <Stop offset={fill} stopColor={C.line} />
        </LinearGradient>
      </Defs>
      <Path d={STAR} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Half-star rating on a 1–10 scale. Tap the left half of a star for ½; tap the current value to clear. */
export function Stars({ value, onChange, size = 34 }: { value: number | null; onChange?: (v: number | null) => void; size?: number }) {
  const v = value ?? 0;
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const press = (i: number) => (e: GestureResponderEvent) => {
    const half = e.nativeEvent.locationX < size / 2;
    const next = i * 2 - (half ? 1 : 0);
    onChange?.(next === value ? null : next);
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}
      accessible={!!onChange} accessibilityRole={onChange ? "adjustable" : "text"}
      accessibilityLabel={value ? `Rating ${value / 2} out of 5 stars` : "Not rated"}
      accessibilityActions={onChange ? [{ name: "increment" }, { name: "decrement" }] : undefined}
      onAccessibilityAction={(e) => onChange?.(e.nativeEvent.actionName === "increment" ? Math.min(10, v + 1) : v - 1 > 0 ? v - 1 : null)}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = v >= i * 2 ? 1 : v === i * 2 - 1 ? 0.5 : 0;
        const star = <Star fill={fill} size={size} id={`st${uid}${i}`} />;
        return onChange ? <Pressable key={i} onPress={press(i)} hitSlop={4}>{star}</Pressable> : <View key={i}>{star}</View>;
      })}
    </View>
  );
}
export const starText = (r: number | null | undefined) => (r == null ? "" : "★".repeat(Math.floor(r / 2)) + (r % 2 ? "½" : ""));

export function Chip({ label, active, onPress, color }: { label: string; active?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}
      style={({ pressed }) => [s.chip, active && { backgroundColor: (color ?? C.accent) + "26", borderColor: color ?? C.accent }, pressed && { opacity: 0.7 }]}>
      <Text style={[s.chipText, active && { color: C.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Button({ label, onPress, kind = "primary", disabled, busy, style }: { label: string; onPress: () => void; kind?: "primary" | "ghost" | "danger"; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = kind === "primary" ? C.accent : "transparent";
  const fg = kind === "primary" ? C.accentInk : kind === "danger" ? C.bad : C.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: kind === "ghost" ? C.line : bg }, (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.8 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {right}
    </View>
  );
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyTitle}>{title}</Text>
      {body && <Text style={s.emptyBody}>{body}</Text>}
      {children}
    </View>
  );
}

export function ProgressBar({ value, color = C.good }: { value: number; color?: string }) {
  return (
    <View style={s.bar}><View style={[s.barFill, { width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color }]} /></View>
  );
}

export const s = StyleSheet.create({
  poster: { aspectRatio: 2 / 3, borderRadius: 6, overflow: "hidden", backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: "#ffffff22" },
  tileTitle: { color: C.ink, fontSize: 14, fontWeight: "500", marginTop: 6, lineHeight: 18 },
  tileMeta: { color: C.faint, fontSize: 12, marginTop: 2 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: C.line, justifyContent: "center" },
  chipText: { color: C.muted, fontSize: 14 },
  btn: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  btnText: { fontSize: 16, fontWeight: "700" },
  section: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, paddingBottom: 8, marginTop: 28, marginBottom: 12 },
  sectionTitle: { color: C.ink, fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: C.line, borderRadius: 14, padding: 22, alignItems: "center", gap: 8 },
  emptyTitle: { color: C.ink, fontSize: 17, fontWeight: "700", textAlign: "center" },
  emptyBody: { color: C.muted, fontSize: 15, textAlign: "center", lineHeight: 21 },
  bar: { height: 5, borderRadius: 3, backgroundColor: C.raised, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 3 },
  h1: { color: C.ink, fontSize: 34, fontWeight: "800", letterSpacing: -0.8 },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 },
  muted: { color: C.muted, fontSize: 15 },
  input: { height: 48, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, color: C.ink, paddingHorizontal: 12, fontSize: 16 },
});
