import type { Metadata } from "next";
import { ListsView } from "@/components/ListsView";
export const metadata: Metadata = { title: "Lists" };
export default function Page() {
  return <ListsView />;
}
