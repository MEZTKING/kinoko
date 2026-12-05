import type { Metadata } from "next";
import { MembersView } from "@/components/FeedView";
export const metadata: Metadata = { title: "Members" };
export default function Page() {
  return <MembersView />;
}
