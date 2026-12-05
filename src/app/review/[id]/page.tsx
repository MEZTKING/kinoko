import { Suspense } from "react";
import type { Metadata } from "next";
import { ReviewPage } from "@/components/ReviewPage";
export const metadata: Metadata = { title: "Review" };
export default function Page({ params }: PageProps<"/review/[id]">) {
  return <Suspense fallback={null}><Inner params={params} /></Suspense>;
}
async function Inner({ params }: { params: Promise<{ id: string }> }) {
  return <ReviewPage id={(await params).id} />;
}
