import type { Metadata } from "next";
import { DiaryView } from "@/components/DiaryView";
export const metadata: Metadata = { title: "Diary" };
export default function Page() {
  return <DiaryView />;
}
