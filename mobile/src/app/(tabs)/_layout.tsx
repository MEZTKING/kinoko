import { Tabs } from "expo-router";
import { C } from "../../lib/theme";
import { Compass, Search, Stack, Book, User } from "../../components/icons";

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: C.accent,
      tabBarInactiveTintColor: C.faint,
      tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line },
      tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      sceneStyle: { backgroundColor: C.bg },
    }}>
      <Tabs.Screen name="index" options={{ title: "Discover", tabBarIcon: ({ color }) => <Compass color={String(color)} /> }} />
      <Tabs.Screen name="search" options={{ title: "Search", tabBarIcon: ({ color }) => <Search color={String(color)} /> }} />
      <Tabs.Screen name="library" options={{ title: "Library", tabBarIcon: ({ color }) => <Stack color={String(color)} /> }} />
      <Tabs.Screen name="diary" options={{ title: "Diary", tabBarIcon: ({ color }) => <Book color={String(color)} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color }) => <User color={String(color)} /> }} />
    </Tabs>
  );
}
