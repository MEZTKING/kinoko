import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { C } from "../lib/theme";
import { Button, s } from "../components/ui";
import { getSupabase } from "../lib/supabase";
import { useStore } from "@/lib/store";

export default function SignIn() {
  const sb = getSupabase();
  const guest = useStore((st) => (st.owner ? 0 : Object.keys(st.library).length));
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!sb) return <View style={{ flex: 1, backgroundColor: C.bg, padding: 20 }}><Text style={s.body}>Accounts aren&apos;t set up in this build.</Text></View>;
  const submit = async () => {
    setBusy(true); setMsg(null);
    try {
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        router.back();
      } else {
        const u = username.trim().toLowerCase();
        if (!/^[a-z0-9_]{3,20}$/.test(u)) throw new Error("Usernames are 3–20 letters, numbers or underscores.");
        const { data: taken } = await sb.from("profiles").select("id").eq("username", u).maybeSingle();
        if (taken) throw new Error("That username is taken.");
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { data: { username: u } } });
        if (error) throw error;
        if (data.session) router.back();
        else setMsg({ ok: true, text: `Check ${email} to confirm your account, then sign in.` });
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
    } finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Text style={[s.h1, { fontSize: 28 }]}>{mode === "signin" ? "Welcome back" : "Create your account"}</Text>
        {guest > 0 && <Text style={{ color: C.good, fontSize: 14 }}>The {guest} title{guest > 1 ? "s" : ""} on this device will be added to your account.</Text>}
        <View style={{ flexDirection: "row", backgroundColor: C.surface, borderRadius: 10, padding: 4 }}>
          {(["signin", "signup"] as const).map((m) => (
            <Pressable key={m} onPress={() => { setMode(m); setMsg(null); }} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
              style={{ flex: 1, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: mode === m ? C.raised : "transparent" }}>
              <Text style={{ color: mode === m ? C.ink : C.muted, fontWeight: "600" }}>{m === "signin" ? "Sign in" : "New account"}</Text>
            </Pressable>
          ))}
        </View>
        {mode === "signup" && <TextInput value={username} onChangeText={setUsername} placeholder="Username" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} textContentType="username" style={s.input} accessibilityLabel="Username" />}
        <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={C.faint} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" autoComplete="email" style={s.input} accessibilityLabel="Email" />
        <TextInput value={password} onChangeText={setPassword} placeholder="Password (8+ characters)" placeholderTextColor={C.faint} secureTextEntry textContentType={mode === "signup" ? "newPassword" : "password"} style={s.input} accessibilityLabel="Password" />
        <Button label={mode === "signin" ? "Sign in" : "Create account"} busy={busy} disabled={!email || password.length < 8} onPress={submit} />
        {msg && <Text style={{ color: msg.ok ? C.good : C.bad, fontSize: 15 }} accessibilityLiveRegion="polite">{msg.text}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
