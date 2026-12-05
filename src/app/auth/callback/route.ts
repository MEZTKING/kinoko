import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { supabaseEnabled } from "@/lib/supabase/config";

// Finishes magic-link and email-confirmation sign-ins.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/";
  // Only allow same-site redirects: resolve against our origin and keep just the path.
  let safeNext = "/";
  try {
    const u = new URL(next, url.origin);
    if (u.origin === url.origin) safeNext = u.pathname + u.search + u.hash;
  } catch {}
  if (supabaseEnabled && code) {
    const supabase = await getServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(url.origin + safeNext);
  }
  return NextResponse.redirect(new URL("/signin?error=link", url.origin));
}
