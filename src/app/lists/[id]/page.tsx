import { Suspense } from "react";
import type { Metadata } from "next";
import { ListDetail } from "@/components/ListsView";
export const metadata: Metadata = { title: "List" };
export default function Page({ params }: PageProps<"/lists/[id]">) {
  return <Suspense fallback={null}><Inner params={params} /></Suspense>;
}
async function Inner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListDetail id={id} />;
}
