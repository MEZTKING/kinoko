import { beforeEach, describe, expect, it } from "vitest";
import { useStore } from "@/lib/store";
import { absolute, fromAbsolute, normaliseEpisode, watchedMap } from "@/lib/episodes";

const show = { kind: "tv" as const, id: "1", title: "Show", episodes: 18, seasons: [10, 8] };
const anime = { kind: "anime" as const, id: "5", title: "Anime", episodes: 12 };
const key = "tv:1";

beforeEach(() => useStore.setState({ library: {}, diary: [], lists: [], deleted: {} }));

describe("episode numbering", () => {
  it("converts between season and overall numbers", () => {
    expect(absolute(show, 2, 3)).toBe(13);
    expect(fromAbsolute(show, 13)).toEqual({ season: 2, episode: 3 });
    expect(fromAbsolute(show, 10)).toEqual({ season: 1, episode: 10 });
  });
  it("reads overall numbering when a site uses it", () => {
    expect(normaliseEpisode(show, 1, 14)).toEqual({ season: 2, episode: 4 });
    expect(normaliseEpisode(show, 2, 4)).toEqual({ season: 2, episode: 4 });
    expect(normaliseEpisode(anime, undefined, 7)).toEqual({ season: 1, episode: 7 });
  });
  it("treats count-only progress as the first episodes watched", () => {
    expect(Object.keys(watchedMap(show, 11))).toContain("s2e1");
  });
});

describe("store", () => {
  it("ticks episodes and counts how many are watched", () => {
    const st = useStore.getState();
    st.setEpisodes(show, [{ season: 2, episode: 2 }], true);
    const e = useStore.getState().library[key];
    expect(e.progress).toBe(1);
    expect(e.status).toBe("watching");
    expect(Object.keys(e.watched!)).toEqual(["s2e2"]);
  });

  it("completes a show only when every episode is ticked", () => {
    const st = useStore.getState();
    st.setEpisodes(show, [{ season: 2, episode: 8 }], true);
    expect(useStore.getState().library[key].status).toBe("watching");
    const all = [...Array(10)].map((_, i) => ({ season: 1, episode: i + 1 })).concat([...Array(8)].map((_, i) => ({ season: 2, episode: i + 1 })));
    st.setEpisodes(show, all, true);
    expect(useStore.getState().library[key].status).toBe("completed");
    st.setEpisodes(show, [{ season: 1, episode: 4 }], false);
    expect(useStore.getState().library[key].status).toBe("watching");
  });

  it("logs a tracked episode once per day, with its season", () => {
    const st = useStore.getState();
    expect(st.trackEpisode(show, 2, 1, { date: "2026-12-06", source: "netflix.com" })).toBe(true);
    expect(st.trackEpisode(show, 2, 1, { date: "2026-12-06" })).toBe(false);
    const d = useStore.getState().diary;
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ season: 2, episode: 1, source: "netflix.com" });
    expect(useStore.getState().library[key].progress).toBe(1);
  });

  it("keeps ticks in step with the +1 and -1 buttons", () => {
    const st = useStore.getState();
    st.setEpisodes(anime, [{ season: 1, episode: 1 }], true);
    st.bumpProgress("anime:5", 1);
    expect(Object.keys(useStore.getState().library["anime:5"].watched!).sort()).toEqual(["s1e1", "s1e2"]);
    st.bumpProgress("anime:5", -1);
    expect(Object.keys(useStore.getState().library["anime:5"].watched!)).toEqual(["s1e1"]);
  });
});
