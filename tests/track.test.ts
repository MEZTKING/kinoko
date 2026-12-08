import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "@/lib/store";
import { rank, receive, resolve, undo, useTrack } from "@/lib/track";
import type { Scrobble } from "@/lib/scrobble";
import type { MediaCard } from "@/lib/types";

const sc = (over: Partial<Scrobble>): Scrobble => ({ id: Math.random().toString(36), title: "", site: "example.com", url: "https://example.com/w", watchedAt: "2026-12-06T20:00:00.000Z", ...over });
const anime = (id: string, title: string, format = "TV"): MediaCard => ({ kind: "anime", id, title, format });
const tv = (id: string, title: string, year?: number): MediaCard => ({ kind: "tv", id, title, year });

describe("rank", () => {
  it("is sure about an exact name", () => {
    const r = rank(sc({ title: "Frieren: Beyond Journey's End", episode: 3, kind: "anime" }), [anime("1", "Frieren: Beyond Journey’s End"), anime("2", "Frieren Movie", "MOVIE")]);
    expect(r.sure).toBe(true);
    expect(r.cands[0].id).toBe("1");
  });
  it("picks the anime entry for the right season", () => {
    const r = rank(sc({ title: "Jujutsu Kaisen", season: 2, episode: 5, kind: "anime" }), [anime("10", "JUJUTSU KAISEN"), anime("20", "JUJUTSU KAISEN Season 2")]);
    expect(r.cands[0].id).toBe("20");
    expect(r.sure).toBe(true);
  });
  it("prefers the first season's entry when no season is given", () => {
    const r = rank(sc({ title: "Frieren: Beyond Journey's End", episode: 3 }), [anime("1", "Frieren: Beyond Journey’s End"), anime("2", "Frieren: Beyond Journey’s End Season 2"), anime("3", "Sousou no Frieren 3rd Season")]);
    expect(r.cands[0].id).toBe("1");
    expect(r.sure).toBe(true);
  });
  it("matches the romaji name sites often use", () => {
    const r = rank(sc({ title: "Code Geass: Hangyaku no Lelouch", episode: 10 }), [
      { ...anime("1575", "Code Geass: Lelouch of the Rebellion"), altTitles: ["Code Geass: Hangyaku no Lelouch"] },
      { ...anime("2904", "Code Geass: Lelouch of the Rebellion R2"), altTitles: ["Code Geass: Hangyaku no Lelouch R2", "Code Geass: Hangyaku no Lelouch 2nd Season"] },
    ]);
    expect(r.cands[0].id).toBe("1575");
    expect(r.sure).toBe(true);
  });
  it("asks when two shows share a name", () => {
    const r = rank(sc({ title: "The Office", season: 2, episode: 1 }), [tv("1", "The Office", 2005), tv("2", "The Office", 2001)]);
    expect(r.sure).toBe(false);
  });
  it("doesn't match an episode to a film", () => {
    const r = rank(sc({ title: "Dune", episode: 2 }), [{ kind: "movie", id: "9", title: "Dune" }, tv("3", "Dune: Prophecy")]);
    expect(r.cands[0].kind).toBe("tv");
  });
});

describe("receive", () => {
  const show = { kind: "tv", id: "77", title: "Severance", year: 2022, overview: "", genres: [], creators: [], cast: [], recommendations: [], episodes: 19, seasons: [{ number: 1, episodes: 9 }, { number: 2, episodes: 10 }] };
  let searches = 0;
  beforeEach(() => {
    searches = 0;
    useStore.setState({ library: {}, diary: [], lists: [], deleted: {} });
    useTrack.setState({ aliases: {}, inbox: [], recent: [], extension: null });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.startsWith("/api/search")) { searches++; return Response.json({ anime: [], other: [tv("77", "Severance", 2022), tv("5", "Severance Pay")] }); }
      if (url.startsWith("/api/media/tv/77")) return Response.json(show);
      return new Response("", { status: 404 });
    }));
  });

  it("saves a sure match with its season and remembers the name", async () => {
    const saved = await receive(sc({ title: "Severance", season: 2, episode: 4, site: "tv.apple.com" }));
    expect(saved?.label).toBe("S2 · E4");
    const e = useStore.getState().library["tv:77"];
    expect(e.watched).toHaveProperty("s2e4");
    expect(useStore.getState().diary[0]).toMatchObject({ season: 2, episode: 4, source: "tv.apple.com", date: expect.any(String) });
    await receive(sc({ title: "Severance", season: 2, episode: 5 }));
    expect(searches).toBe(1);
    expect(useStore.getState().library["tv:77"].progress).toBe(2);
  });

  it("parks unsure ones, then saves everything with that name once you pick", async () => {
    await receive(sc({ title: "Sevrance", season: 1, episode: 1 }));
    await receive(sc({ title: "Sevrance", season: 1, episode: 2 }));
    expect(useTrack.getState().inbox).toHaveLength(2);
    await resolve(useTrack.getState().inbox[1].item, tv("77", "Severance"));
    expect(useTrack.getState().inbox).toHaveLength(0);
    expect(useStore.getState().library["tv:77"].progress).toBe(2);
  });

  it("undoes a wrong match and asks again", async () => {
    const saved = (await receive(sc({ title: "Severance", season: 1, episode: 1 })))!;
    await undo(useTrack.getState().recent[0], true);
    expect(useStore.getState().diary).toHaveLength(0);
    expect(useStore.getState().library["tv:77"].progress).toBe(0);
    expect(useTrack.getState().inbox[0].item.id).toBe(saved.item.id);
    expect(useTrack.getState().aliases).toEqual({});
  });

  it("asks which episode instead of marking a series finished", async () => {
    expect(await receive(sc({ title: "Severance" }))).toBeNull();
    expect(await receive(sc({ title: "Severance", episode: 4567 }))).toBeNull();
    const inbox = useTrack.getState().inbox;
    expect(inbox.map((p) => p.reason)).toEqual(["Which episode?", "Which episode?"]);
    expect(inbox[0].candidates[0].id).toBe("77");
    expect(useStore.getState().diary).toHaveLength(0);
    await resolve({ ...inbox[0].item, season: 1, episode: 2 }, inbox[0].candidates[0]);
    expect(useStore.getState().library["tv:77"].watched).toHaveProperty("s1e2");
  });
});
