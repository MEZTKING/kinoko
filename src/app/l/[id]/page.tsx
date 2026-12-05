import { Suspense } from "react";
import type { Metadata } from "next";
import { PublicList } from "@/components/UserProfile";
export const metadata: Metadata = { title: "List" };
export default function Page({ params }: PageProps<"/l/[id]">) {
  return <Suspense fallback={null}><Inner params={params} /></Suspense>;
}
async function Inner({ params }: { params: Promise<{ id: string }> }) {
  return <PublicList id={(await params).id} />;
}
