// Google sign-in on the phone, used only for Drive backup. Asks for access to Kinoko's own hidden
// Drive folder, nothing else. The long-lived refresh token is kept in the phone's secure storage.
import * as AuthSession from "expo-auth-session";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { DRIVE_SCOPE, type TokenSource } from "@/lib/drive";

WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? "";
export const driveEnabled = !!GOOGLE_CLIENT_ID;

const discovery = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
  revocationEndpoint: "https://oauth2.googleapis.com/revoke",
};
// Google sends Android apps back to <package name>:/oauthredirect.
const redirectUri = "app.kinoko.mobile:/oauthredirect";
const KEY = "kinoko.google.refresh";

let token: { value: string; expires: number } | null = null;

const remember = async (r: AuthSession.TokenResponse) => {
  token = { value: r.accessToken, expires: Date.now() + (r.expiresIn ?? 3600) * 1000 };
  if (r.refreshToken) await SecureStore.setItemAsync(KEY, r.refreshToken);
  return token.value;
};

async function refresh(): Promise<string | null> {
  const rt = await SecureStore.getItemAsync(KEY);
  if (!rt) return null;
  try {
    return await remember(await AuthSession.refreshAsync({ clientId: GOOGLE_CLIENT_ID, refreshToken: rt }, discovery));
  } catch (e) {
    // Access was removed in the Google account: forget the token so the app asks to sign in again.
    if (/invalid_grant/i.test(String(e))) await SecureStore.deleteItemAsync(KEY);
    return null;
  }
}

export const mobileTokenSource: TokenSource = async (interactive) => {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  if (!driveEnabled) return null;
  const t = await refresh();
  if (t || !interactive) return t;
  const req = new AuthSession.AuthRequest({
    clientId: GOOGLE_CLIENT_ID, redirectUri, scopes: [DRIVE_SCOPE], usePKCE: true,
    extraParams: { access_type: "offline", prompt: "consent" },
  });
  const res = await req.promptAsync(discovery);
  if (res.type !== "success" || !res.params.code) return null;
  return remember(await AuthSession.exchangeCodeAsync(
    { clientId: GOOGLE_CLIENT_ID, code: res.params.code, redirectUri, extraParams: { code_verifier: req.codeVerifier ?? "" } },
    discovery,
  ));
};

/** Forget the Google sign-in on this phone and tell Google to drop the access. */
export async function forgetGoogle() {
  const rt = await SecureStore.getItemAsync(KEY);
  token = null;
  await SecureStore.deleteItemAsync(KEY);
  if (rt) await AuthSession.revokeAsync({ clientId: GOOGLE_CLIENT_ID, token: rt }, discovery).catch(() => {});
}
