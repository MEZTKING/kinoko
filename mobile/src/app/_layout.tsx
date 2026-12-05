import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Text, View } from "react-native";
import { Button, s } from "../components/ui";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { C } from "../lib/theme";
import { useBoot } from "../lib/useBoot";

export default function RootLayout() {
  const { ready, error, retry } = useBoot();
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {error ? (
        <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <Text style={[s.h1, { fontSize: 22, textAlign: "center" }]}>Couldn’t open your library</Text>
          <Text style={[s.muted, { textAlign: "center" }]}>Your saved data couldn’t be read ({error}). Nothing has been changed.</Text>
          <Button label="Try again" onPress={retry} />
        </View>
      ) : !ready ? (
        <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={C.accent} /></View>
      ) : (
        <Stack screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.ink, headerShadowVisible: false, contentStyle: { backgroundColor: C.bg }, headerBackButtonDisplayMode: "minimal" }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="title/[kind]/[id]" options={{ title: "", headerTransparent: true }} />
          <Stack.Screen name="signin" options={{ title: "Sign in", presentation: "modal" }} />
          <Stack.Screen name="feed" options={{ title: "Feed" }} />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}
