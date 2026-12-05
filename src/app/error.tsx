"use client";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="font-display text-[28px] font-bold">Something went wrong</h1>
      <p className="mt-3 text-muted">This page hit an error. Your library is safe: it&apos;s saved on this device.</p>
      {error.digest && <p className="mt-2 text-[13px] text-faint">Reference: {error.digest}</p>}
      <button onClick={reset} className="mt-6 h-12 rounded-full bg-accent px-6 font-semibold text-accent-ink hover:brightness-110">Try again</button>
    </main>
  );
}
