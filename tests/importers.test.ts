import { describe, expect, it } from "vitest";
import { zipSync, strToU8, gzipSync } from "fflate";
import { parseCSV, readLetterboxd, readMal } from "@/lib/importers";

const file = (name: string, data: string | Uint8Array) => new File([data as BlobPart], name);

describe("parseCSV", () => {
  it("handles quotes, commas, newlines in fields, CRLF and a BOM", () => {
    const rows = parseCSV('﻿a,b\r\n"x, y","line1\nline2"\r\n"say ""hi""",3\n');
    expect(rows).toEqual([["a", "b"], ["x, y", "line1\nline2"], ['say "hi"', "3"]]);
  });
});

describe("readLetterboxd", () => {
  const zip = zipSync({
    "watched.csv": strToU8("Date,Name,Year,Letterboxd URI\n2024-01-01,Parasite,2019,https://boxd.it/a\n2024-01-02,Heat,1995,https://boxd.it/b\n"),
    "ratings.csv": strToU8("Date,Name,Year,Letterboxd URI,Rating\n2024-01-01,Parasite,2019,https://boxd.it/a,4.5\n2024-01-03,Alien,1979,https://boxd.it/c,0.5\n"),
    "watchlist.csv": strToU8("Date,Name,Year,Letterboxd URI\n2024-02-01,Perfect Days,2023,https://boxd.it/d\n"),
    "diary.csv": strToU8("Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-03-02,Parasite,2019,https://boxd.it/e1,5,Yes,,2024-03-01\n"),
    "reviews.csv": strToU8('Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\n2024-03-02,Parasite,2019,https://boxd.it/e1,5,Yes,"Stairs, everywhere.",,2024-03-01\n2023-05-05,Heat,1995,https://boxd.it/e2,4,,Coffee scene.,,2023-05-04\n'),
    "likes/films.csv": strToU8("Date,Name,Year,Letterboxd URI\n2024-01-01,Parasite,2019,https://boxd.it/a\n"),
    "lists/best.csv": strToU8('Letterboxd list export v7\nDate,Name,Tags,URL,Description\n2024-01-01,Best ever,,https://boxd.it/l,"My, favourites"\n\nPosition,Name,Year,URL,Description\n1,Heat,1995,https://boxd.it/b,\n2,Parasite,2019,https://boxd.it/a,\n'),
  });

  it("merges every file into one record per film", async () => {
    const ex = await readLetterboxd([file("letterboxd.zip", zip)]);
    const parasite = ex.films.find((f) => f.title === "Parasite")!;
    expect(parasite).toMatchObject({ year: 2019, watched: true, liked: true, rating: 9 });
    expect(parasite.diary).toEqual([{ date: "2024-03-01", rating: 10, rewatch: true, review: "Stairs, everywhere." }]);
    expect(ex.films.find((f) => f.title === "Alien")!.rating).toBe(1);
    expect(ex.films.find((f) => f.title === "Perfect Days")).toMatchObject({ watchlist: true, watched: false });
    // A review without a diary row still becomes an entry.
    expect(ex.films.find((f) => f.title === "Heat")!.diary).toEqual([{ date: "2023-05-04", rating: 8, rewatch: false, review: "Coffee scene." }]);
    expect(ex.lists).toEqual([{ name: "Best ever", description: "My, favourites", items: [{ title: "Heat", year: 1995 }, { title: "Parasite", year: 2019 }] }]);
  });

  it("accepts loose CSV files too", async () => {
    const ex = await readLetterboxd([file("ratings.csv", "Date,Name,Year,Letterboxd URI,Rating\n2024-01-01,Heat,1995,x,3\n")]);
    expect(ex.films).toHaveLength(1);
    expect(ex.films[0].rating).toBe(6);
  });
});

describe("readMal", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><myanimelist><myinfo><user_export_type>1</user_export_type></myinfo>
    <anime><series_animedb_id>1</series_animedb_id><series_title><![CDATA[Cowboy Bebop]]></series_title><my_watched_episodes>26</my_watched_episodes>
      <my_start_date>2020-01-01</my_start_date><my_finish_date>2020-02-01</my_finish_date><my_score>10</my_score><my_status>Completed</my_status><my_times_watched>2</my_times_watched></anime>
    <anime><series_animedb_id>5114</series_animedb_id><series_title>FMA &amp; B</series_title><my_watched_episodes>10</my_watched_episodes>
      <my_start_date>0000-00-00</my_start_date><my_finish_date>0000-00-00</my_finish_date><my_score>0</my_score><my_status>On-Hold</my_status><my_times_watched>0</my_times_watched></anime>
  </myanimelist>`;

  it("parses plain and gzipped exports", async () => {
    for (const f of [file("animelist.xml", xml), file("animelist.xml.gz", gzipSync(strToU8(xml)))]) {
      const e = await readMal(f);
      expect(e).toEqual([
        { malId: 1, title: "Cowboy Bebop", status: "completed", progress: 26, rating: 10, rewatches: 2, finished: "2020-02-01", started: "2020-01-01" },
        { malId: 5114, title: "FMA & B", status: "paused", progress: 10, rating: null, rewatches: 0, finished: undefined, started: undefined },
      ]);
    }
  });

  it("explains a manga export", async () => {
    await expect(readMal(file("m.xml", "<myanimelist><manga><series_title>X</series_title></manga></myanimelist>"))).rejects.toThrow(/manga/);
  });
});

describe("audit regressions", () => {
  it("ignores Letterboxd's deleted/ and orphaned/ folders", async () => {
    const zip = zipSync({
      "deleted/diary.csv": strToU8("Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-01-01,Gone,2000,https://boxd.it/x,1,,,2024-01-01\n"),
      "deleted/lists/old.csv": strToU8("Date,Name,Tags,URL,Description\n2024-01-01,Old,,,\n\nPosition,Name,Year,URL,Description\n1,Gone,2000,,\n"),
      "diary.csv": strToU8("Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2024-02-02,Kept,2001,https://boxd.it/y,4,,,2024-02-01\n"),
    });
    const ex = await readLetterboxd([file("export.zip", zip)]);
    expect(ex.films.map((f) => f.title)).toEqual(["Kept"]);
    expect(ex.lists).toEqual([]);
  });

  it("rejects partial and impossible MAL dates", async () => {
    const xml = `<myanimelist><anime><series_animedb_id>1</series_animedb_id><series_title>X &#x110000;&#0;</series_title><my_status>Completed</my_status>
      <my_watched_episodes>1</my_watched_episodes><my_score>0</my_score><my_times_watched>0</my_times_watched>
      <my_finish_date>2021-00-00</my_finish_date><my_start_date>2025-02-31</my_start_date></anime></myanimelist>`;
    const [e] = await readMal(file("a.xml", xml));
    expect(e.finished).toBeUndefined();
    expect(e.started).toBeUndefined();
    expect(e.title).toBe("X");
  });
});
