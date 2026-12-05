import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { C } from "../lib/theme";
import { useBoot } from "../lib/useBoot";

export default function RootLayout() {
  const ready = useBoot();
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {!ready ? (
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
