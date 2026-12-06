import type { Metadata, Viewport } from "next";
import { Archivo, Figtree } from "next/font/google";
import { Nav } from "@/components/Nav";
import { AuthProvider } from "@/components/AuthProvider";
import { DriveProvider } from "@/components/DriveSync";
import { TrackReceiver } from "@/components/TrackReceiver";
import "./globals.css";

const display = Archivo({ variable: "--font-display", subsets: ["latin"], axes: ["wdth"] });
const text = Figtree({ variable: "--font-text", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Kinoko", template: "%s · Kinoko" },
  description: "Track, rate and review films, series and anime in one diary.",
  // Lets the Kinoko browser extension recognise this site.
  other: { "kinoko-app": "1" },
};

export const viewport: Viewport = { themeColor: "#0c0e13", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans text-[16px] leading-[1.55]">
        <a href="#main" className="sr-only z-50 rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
        <AuthProvider />
        <DriveProvider />
        <TrackReceiver />
        <Nav />
        <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
        <footer className="mt-20 border-t border-line">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 py-6 text-[13px] text-faint sm:px-6">
            <p>Kinoko · Track, rate and share what you watch.</p>
            <p>
              Anime data from <a className="text-muted underline underline-offset-2 hover:text-ink" href="https://anilist.co">AniList</a>. Film and series data from{" "}
              <a className="text-muted underline underline-offset-2 hover:text-ink" href="https://www.themoviedb.org">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
