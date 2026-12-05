// End-to-end check of the signed-in app against a fake Supabase (see fake-supabase.js).
// Build and start the app with NEXT_PUBLIC_SUPABASE_URL=https://kinoko-fake.supabase.co and any publishable key, then: node tests/e2e/signed-in.e2e.js
const { chromium } = require("playwright");
const fs = require("fs");
const { makeDb, handle, ALICE, BOB } = require("./fake-supabase");
const out = process.env.SHOTS ?? require("os").tmpdir() + "/";
const assert = (ok, label) => { if (!ok) throw new Error("ASSERT FAILED: " + label); console.log("ok -", label); };

(async () => {
  const db = makeDb(), state = { calls: [] };
  const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" }, args: ["--ignore-certificate-errors"] } : {});
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
  await ctx.route("https://kinoko-fake.supabase.co/**", (r) => handle(r, db, state));
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/404|Failed to load resource/.test(m.text()) && errs.push("console: " + m.text()));
  const go = async (p) => { await page.goto("http://localhost:3000" + p, { waitUntil: "networkidle", timeout: 60000 }); await page.waitForTimeout(700); };
  const shot = (name, full = false) => page.screenshot({ path: out + name + ".png", fullPage: full });

  // 1. Guest builds a small library.
  await go("/title/anime/171018");
  await page.locator('button:visible', { hasText: "Watchlist" }).first().click();
  await go("/");
  assert(await page.getByRole("link", { name: "Sign in" }).first().isVisible(), "signed-out nav shows Sign in");

  // 2. Sign in: guest data merges into the account.
  await go("/signin");
  await shot("signin");
  await page.fill("#auth-email", "alice@example.com");
  await page.fill("#auth-password", "correct-horse");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/profile", { timeout: 20000 });
  await page.waitForTimeout(2500);
  assert(db.library_entries.some((r) => r.user_id === ALICE && r.media_key === "anime:171018"), "guest watchlist item pushed to account");
  assert(await page.getByText("@alice").isVisible(), "profile shows account username");
  await shot("profile-signed-in");

  // 3. Changes sync.
  await go("/title/anime/171018");
  await page.locator('[aria-label="Next episode"]:visible').first().click();
  await page.waitForTimeout(2000);
  assert(db.library_entries.find((r) => r.user_id === ALICE && r.media_key === "anime:171018")?.progress === 1, "episode progress synced");

  // 4. Members + follow.
  await go("/members");
  assert(await page.getByText("@bob_watches").isVisible(), "members lists bob");
  await shot("members");
  await go("/u/bob_watches");
  assert(await page.getByText("Himmel would have wanted").isVisible(), "bob's review on his profile");
  assert(!(await page.getByText("The ending hits harder").isVisible()), "spoiler review hidden by default");
  await page.getByRole("button", { name: "Follow" }).click();
  await page.waitForTimeout(800);
  assert(db.follows.some((f) => f.follower_id === ALICE && f.followee_id === BOB), "follow saved");
  await shot("user-profile", true);
  await go("/u/carol");
  assert(await page.getByText("This profile is private").isVisible(), "private profile hidden");

  // 5. Feed, like, comment.
  await go("/feed");
  assert(await page.getByText("Himmel would have wanted").isVisible(), "feed shows followed user's review");
  await page.getByRole("button", { name: "Like review" }).first().click();
  await page.waitForTimeout(600);
  assert(db.review_likes.some((l) => l.user_id === ALICE), "like saved");
  await shot("feed", true);
  await go("/review/dddddddd-0000-4000-8000-000000000001");
  await page.fill("#comment-body", "Agreed, the flower field scene.");
  await page.getByRole("button", { name: "Post comment" }).click();
  await page.waitForTimeout(800);
  assert(await page.getByText("Agreed, the flower field scene.").isVisible(), "comment appears");
  assert(db.review_comments.length === 2, "comment saved");
  await shot("review", true);

  // 6. Import a MAL export (live AniList matching).
  const xml = `<?xml version="1.0"?><myanimelist>
    <anime><series_animedb_id>1</series_animedb_id><series_title><![CDATA[Cowboy Bebop]]></series_title><my_watched_episodes>26</my_watched_episodes><my_finish_date>2025-03-01</my_finish_date><my_score>10</my_score><my_status>Completed</my_status><my_times_watched>1</my_times_watched></anime>
    <anime><series_animedb_id>5114</series_animedb_id><series_title>Fullmetal Alchemist: Brotherhood</series_title><my_watched_episodes>30</my_watched_episodes><my_finish_date>0000-00-00</my_finish_date><my_score>9</my_score><my_status>Watching</my_status><my_times_watched>0</my_times_watched></anime>
    <anime><series_animedb_id>999999999</series_animedb_id><series_title>Not A Real Show</series_title><my_watched_episodes>0</my_watched_episodes><my_finish_date>0000-00-00</my_finish_date><my_score>0</my_score><my_status>Plan to Watch</my_status><my_times_watched>0</my_times_watched></anime>
  </myanimelist>`;
  fs.writeFileSync(out + "animelist.xml", xml);
  await go("/import");
  await page.setInputFiles("#mal-file", out + "animelist.xml");
  await page.getByText("Ready to import from MyAnimeList").waitFor({ timeout: 30000 });
  await shot("import-preview");
  await page.getByRole("button", { name: /Import 2 titles/ }).click();
  await page.waitForTimeout(2500);
  assert(await page.getByText(/Imported 2 titles, 1 diary entries/).isVisible(), "import summary");
  assert(db.library_entries.some((r) => r.user_id === ALICE && r.media_key === "anime:5114" && r.progress === 30), "imported entry synced");
  assert(db.diary_entries.some((r) => r.user_id === ALICE && r.media_key === "anime:1" && r.watched_on === "2025-03-01"), "imported finish date in diary");

  // 7. Sign out clears the device.
  await go("/profile");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForTimeout(1000);
  await go("/library");
  assert(await page.getByText("Nothing here yet").isVisible(), "sign-out cleared local library");

  // 8. Phone layout of the feed.
  await page.setViewportSize({ width: 390, height: 844 });
  await go("/u/bob_watches");
  await shot("m-user-profile");
  console.log(errs.length ? errs.join("\n") : "no page errors");
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
