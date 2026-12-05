import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/components/SignInForm";
export const metadata: Metadata = { title: "Sign in" };
export default function Page() {
  return (
    <div className="mx-auto grid max-w-[440px] px-4 py-12">
      <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}><SignInForm /></Suspense>
    </div>
  );
}
