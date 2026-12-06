import type { Metadata } from "next";
import { TrackedView } from "@/components/TrackedView";
export const metadata: Metadata = { title: "Tracked" };
export default function Page() {
  return <TrackedView />;
}
