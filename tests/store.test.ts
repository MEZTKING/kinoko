import { beforeEach, describe, expect, it } from "vitest";
import { useStore } from "@/lib/store";

const show = { kind: "anime" as const, id: "1", title: "Show", episodes: 12 };
const film = { kind: "anime" as const, id: "2", title: "Anime film", episodes: 1, format: "MOVIE" };
const base = { date: "2026-12-01", rating: null, liked: false, rewatch: false, review: "", spoiler: false };

beforeEach(() => useStore.setState({ owner: null, library: {}, diary: [], lists: [] }));

describe("store (audit regressions)", () => {
  it("lets a finished series be moved back to Watching", () => {
    useStore.getState().upsert(show, { status: "completed" });
    useStore.getState().upsert(show, { status: "watching" });
    expect(useStore.getState().library["anime:1"].status).toBe("watching");
  });

  it("still completes a series when progress reaches the last episode", () => {
    useStore.getState().upsert(show, { status: "watching", progress: 11 });
    useStore.getState().bumpProgress("anime:1", 1);
    expect(useStore.getState().library["anime:1"].status).toBe("completed");
  });

  it("logging an episode moves progress forward", () => {
    useStore.getState().upsert(show, { status: "planning" });
    useStore.getState().log({ ...base, media: show, episode: 5 });
    expect(useStore.getState().library["anime:1"]).toMatchObject({ status: "watching", progress: 5 });
  });

  it("logging a series without an episode marks it finished", () => {
    useStore.getState().log({ ...base, media: show });
    expect(useStore.getState().library["anime:1"]).toMatchObject({ status: "completed", progress: 12 });
  });

  it("treats anime films as films", () => {
    useStore.getState().log({ ...base, media: film });
    expect(useStore.getState().library["anime:2"].status).toBe("completed");
  });

  it("imported diary entries keep their own dates", () => {
    useStore.getState().bulkApply([], [{ ...base, media: show, date: "2019-05-05" }]);
    expect(useStore.getState().diary[0].createdAt).toBe("2019-05-05T12:00:00.000Z");
  });
});
