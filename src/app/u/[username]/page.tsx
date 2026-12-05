import { Suspense } from "react";
import type { Metadata } from "next";
import { UserProfile } from "@/components/UserProfile";

type Props = { params: Promise<{ username: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `@${(await params).username}` };
}
export default function Page({ params }: Props) {
  return <Suspense fallback={null}><Inner params={params} /></Suspense>;
}
async function Inner({ params }: Props) {
  const { username } = await params;
  return <UserProfile username={safeDecode(username)} />;
}

function safeDecode(s: string) {
  try { return decodeURIComponent(s); } catch { return s; }
}
