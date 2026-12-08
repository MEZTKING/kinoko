import { describe, expect, it } from "vitest";
import { combine, episodeFromUrl, parseText, similarity } from "@/lib/scrobble";

const cases: [string, string[], { title: string; season?: number; episode?: number; episodeTitle?: string }][] = [
  ["Breaking Bad S02E05 - Breakage", [], { title: "Breaking Bad", season: 2, episode: 5, episodeTitle: "Breakage" }],
  ["The Bear S3:E2 Next", [], { title: "The Bear", season: 3, episode: 2, episodeTitle: "Next" }],
  ["Severance: Season 2, Episode 4 – Woe's Hollow", [], { title: "Severance", season: 2, episode: 4, episodeTitle: "Woe's Hollow" }],
  ["Reacher Season 1, Ep. 3 Spoonful", [], { title: "Reacher", season: 1, episode: 3, episodeTitle: "Spoonful" }],
  ["Watch Frieren: Beyond Journey's End Episode 12 English Sub - AnimeSite", ["animesite"], { title: "Frieren: Beyond Journey's End", episode: 12, episodeTitle: undefined }],
  ["Watch Jujutsu Kaisen Season 2 Episode 5 Online Free", [], { title: "Jujutsu Kaisen", season: 2, episode: 5 }],
  ["Spy x Family 2nd Season Episode 7", [], { title: "Spy x Family", season: 2, episode: 7 }],
  ["Dandadan Season 1 (Dub) Episode 3", [], { title: "Dandadan", season: 1, episode: 3 }],
  ["[SubsPlease] Kaiju No. 8 - 05 (1080p) [ABCD1234].mkv", [], { title: "Kaiju No. 8", episode: 5 }],
  ["Mushishi 1x07", [], { title: "Mushishi", season: 1, episode: 7 }],
  ["葬送のフリーレン 第5話", [], { title: "葬送のフリーレン", episode: 5 }],
  ["Attack on Titan Season 3 Ep 4", [], { title: "Attack on Titan", season: 3, episode: 4 }],
  ["Dune: Part Two (2024) | Netflix", ["netflix"], { title: "Dune: Part Two" }],
];

describe("parseText", () => {
  for (const [input, site, want] of cases) {
    it(input, () => expect(parseText(input, site)).toMatchObject(want));
  }
  it("doesn't take a year for an episode number", () => {
    expect(parseText("Oppenheimer (2023)")).toEqual({ title: "Oppenheimer", year: 2023 });
  });
});

describe("matching helpers", () => {
  it("compares names loosely", () => {
    expect(similarity("Frieren: Beyond Journey's End", "Frieren - Beyond Journey’s End")).toBeGreaterThan(0.8);
    expect(similarity("Jujutsu Kaisen Season 2", "JUJUTSU KAISEN")).toBe(1);
    expect(similarity("The Bear", "Bear Grylls")).toBeLessThan(0.9);
  });
  it("fills gaps from later sources", () => {
    expect(combine({ title: "Show" }, { title: "", season: 2, episode: 3 }, { title: "Other", episode: 9 })).toMatchObject({ title: "Show", season: 2, episode: 3 });
  });
});

describe("episodeFromUrl", () => {
  it("reads common address patterns", () => {
    expect(episodeFromUrl("https://www.miruro.tv/watch?id=1575&ep=10")).toEqual({ episode: 10 });
    expect(episodeFromUrl("https://site.to/watch/code-geass/episode-10")).toEqual({ episode: 10 });
    expect(episodeFromUrl("https://site.to/anime/jjk/season-2/episode-5")).toEqual({ season: 2, episode: 5 });
    expect(episodeFromUrl("https://site.to/show/breaking-bad-s02e05")).toEqual({ season: 2, episode: 5 });
    expect(episodeFromUrl("https://site.to/watch/one-piece-ep-1100")).toEqual({ episode: 1100 });
  });
  it("ignores addresses without an episode", () => {
    expect(episodeFromUrl("https://www.netflix.com/watch/81234567")).toBeNull();
    expect(episodeFromUrl("https://site.to/watch/steps-of-love")).toBeNull();
  });
});
