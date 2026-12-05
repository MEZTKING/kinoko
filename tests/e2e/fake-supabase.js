// In-memory stand-in for Supabase's auth + PostgREST HTTP APIs, served through Playwright routing.
const ALICE = "aaaaaaaa-0000-4000-8000-000000000001", BOB = "bbbbbbbb-0000-4000-8000-000000000002", CAROL = "cccccccc-0000-4000-8000-000000000003";
const iso = (d) => new Date(Date.now() - d * 864e5).toISOString();
const day = (d) => iso(d).slice(0, 10);
const m = (kind, id, title, poster, year) => ({ kind, id, title, poster, year });
const FRIEREN = m("anime", "154587", "Frieren: Beyond Journey’s End", "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg", 2023);
const BEBOP = m("anime", "1", "Cowboy Bebop", null, 1998);

function makeDb() {
  return {
    profiles: [
      { id: ALICE, username: "alice", display_name: "Alice", bio: "Anime on weekdays, films on weekends.", is_private: false, created_at: iso(30) },
      { id: BOB, username: "bob_watches", display_name: "Bob", bio: "Space westerns forever.", is_private: false, created_at: iso(20) },
      { id: CAROL, username: "carol", display_name: "Carol", bio: "", is_private: true, created_at: iso(10) },
    ],
    follows: [{ follower_id: BOB, followee_id: ALICE, created_at: iso(5) }],
    library_entries: [{ user_id: BOB, media: FRIEREN, media_key: "anime:154587", status: "completed", progress: 28, rating: 10, liked: true, favorite: true, rewatches: 0, added_at: iso(9), updated_at: iso(2), completed_at: iso(2) }],
    diary_entries: [
      { id: "dddddddd-0000-4000-8000-000000000001", user_id: BOB, media: FRIEREN, media_key: "anime:154587", watched_on: day(2), rating: 10, liked: true, rewatch: false, review: "Himmel would have wanted me to cry this much.", spoiler: false, episode: null, created_at: iso(2) },
      { id: "dddddddd-0000-4000-8000-000000000002", user_id: BOB, media: BEBOP, media_key: "anime:1", watched_on: day(4), rating: 9, liked: false, rewatch: true, review: "The ending hits harder every time.", spoiler: true, episode: null, created_at: iso(4) },
    ],
    lists: [{ id: "eeeeeeee-0000-4000-8000-000000000001", user_id: BOB, name: "Starter pack", description: "Where to begin.", ranked: true, is_public: true, created_at: iso(8), updated_at: iso(3) }],
    list_items: [{ list_id: "eeeeeeee-0000-4000-8000-000000000001", media: FRIEREN, media_key: "anime:154587", position: 0 }],
    review_likes: [{ user_id: CAROL, diary_id: "dddddddd-0000-4000-8000-000000000001", created_at: iso(1) }],
    review_comments: [{ id: "ffffffff-0000-4000-8000-000000000001", diary_id: "dddddddd-0000-4000-8000-000000000001", user_id: CAROL, body: "Episode 26 though.", created_at: iso(1) }],
  };
}

const USER = { id: ALICE, aud: "authenticated", role: "authenticated", email: "alice@example.com", app_metadata: { provider: "email" }, user_metadata: { username: "alice" }, created_at: iso(30) };

function parseFilters(params) {
  const fs = [];
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    if (k === "or") {
      const parts = v.slice(1, -1).split(",").map((p) => p.split("."));
      fs.push((r) => parts.some(([c, op, ...rest]) => op === "ilike" && String(r[c] ?? "").toLowerCase().includes(rest.join(".").replace(/%/g, "").toLowerCase())));
      continue;
    }
    const neg = v.startsWith("not.");
    const raw = neg ? v.slice(4) : v;
    const dot = raw.indexOf(".");
    const op = raw.slice(0, dot), val = raw.slice(dot + 1);
    let f;
    if (op === "eq") f = (r) => String(r[k]) === val;
    else if (op === "neq") f = (r) => String(r[k]) !== val;
    else if (op === "lt") f = (r) => String(r[k]) < val;
    else if (op === "in") { const vals = val.slice(1, -1).split(",").map((s) => s.replace(/^"|"$/g, "")); f = (r) => vals.includes(String(r[k])); }
    else if (op === "ilike") f = (r) => String(r[k]).toLowerCase().includes(val.replace(/[%*]/g, "").toLowerCase());
    else f = () => true;
    fs.push(neg ? (r) => !f(r) : f);
  }
  return fs;
}

function embed(db, table, rows, select) {
  return rows.map((r) => {
    const out = { ...r };
    if (/profiles\(/.test(select) && table !== "profiles") { const p = db.profiles.find((p) => p.id === r.user_id); out.profiles = p ? { id: p.id, username: p.username, display_name: p.display_name } : null; }
    if (/review_likes\(count\)/.test(select)) out.review_likes = [{ count: db.review_likes.filter((l) => l.diary_id === r.id).length }];
    if (/review_comments\(count\)/.test(select)) out.review_comments = [{ count: db.review_comments.filter((c) => c.diary_id === r.id).length }];
    if (/list_items\(/.test(select)) out.list_items = db.list_items.filter((i) => i.list_id === r.id);
    return out;
  });
}

const keyCols = { library_entries: ["user_id", "media_key"], list_items: ["list_id", "media_key"], follows: ["follower_id", "followee_id"], review_likes: ["user_id", "diary_id"] };
let n = 0;
const uuid = () => `99999999-0000-4000-8000-${String(++n).padStart(12, "0")}`;

async function handle(route, db, state) {
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();
  const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range", ...headers }, body: body == null ? "" : JSON.stringify(body) });
  if (method === "OPTIONS") return json(null, 204);
  const path = url.pathname;
  state.calls.push(`${method} ${path}${url.search ? "?" + decodeURIComponent(url.search.slice(1)).slice(0, 90) : ""}`);

  if (path.startsWith("/auth/v1/")) {
    if (path === "/auth/v1/token") return json({ access_token: "fake-access", refresh_token: "fake-refresh", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: USER });
    if (path === "/auth/v1/user") return (req.headers()["authorization"] ?? "").includes("fake-access") ? json(USER) : json({ message: "no session" }, 401);
    if (path === "/auth/v1/logout") return json(null, 204);
    return json({}, 200);
  }
  const table = path.replace("/rest/v1/", "");
  if (!db[table]) return json({ message: "no table" }, 404);
  const params = [...url.searchParams];
  const filters = parseFilters(params);
  const authed = (req.headers()["authorization"] ?? "").includes("fake-access");
  const me = authed ? ALICE : null;
  const accept = req.headers()["accept"] ?? "";
  const single = accept.includes("vnd.pgrst.object");
  const prefer = req.headers()["prefer"] ?? "";
  // Privacy, like the real policies: private users' rows hidden from others.
  const visible = (r) => !["library_entries", "diary_entries", "lists"].includes(table) || r.user_id === me || !db.profiles.find((p) => p.id === r.user_id)?.is_private;

  if (method === "GET" || method === "HEAD") {
    let rows = db[table].filter(visible).filter((r) => filters.every((f) => f(r)));
    const order = url.searchParams.get("order");
    if (order) { const [c, dir] = order.split(",")[0].split("."); rows = [...rows].sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : 1) * (dir === "desc" ? -1 : 1)); }
    const total = rows.length;
    const off = Number(url.searchParams.get("offset") ?? 0), lim = Number(url.searchParams.get("limit") ?? 1e9);
    rows = rows.slice(off, off + lim);
    const out = embed(db, table, rows, url.searchParams.get("select") ?? "*");
    const headers = { "content-range": `${off}-${off + out.length - 1}/${total}` };
    if (method === "HEAD") return route.fulfill({ status: 200, headers: { ...headers, "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" }, body: "" });
    if (single) return out.length ? json(out[0], 200, headers) : json({ code: "PGRST116", message: "no rows" }, 406);
    return json(out, 200, headers);
  }
  if (!me) return json({ code: "42501", message: "permission denied" }, 401);
  if (method === "POST") {
    let body = JSON.parse(req.postData() || "[]");
    body = Array.isArray(body) ? body : [body];
    const out = [];
    for (const raw of body) {
      const r = { ...raw };
      if (["library_entries", "diary_entries", "lists", "review_likes", "review_comments"].includes(table)) r.user_id ??= me;
      if (table === "follows") r.follower_id ??= me;
      if (r.user_id && r.user_id !== me && table !== "list_items") return json({ code: "42501", message: "row-level security" }, 403);
      if (r.media) r.media_key = `${r.media.kind}:${r.media.id}`;
      if (["diary_entries", "lists", "review_comments"].includes(table)) r.id ??= uuid();
      r.created_at ??= new Date().toISOString();
      const kc = keyCols[table] ?? ["id"];
      const i = db[table].findIndex((x) => kc.every((c) => x[c] === r[c]));
      if (i >= 0) {
        if (!prefer.includes("resolution=merge-duplicates")) return json({ code: "23505", message: "duplicate key" }, 409);
        db[table][i] = { ...db[table][i], ...r };
      } else db[table].push(r);
      out.push(r);
    }
    const rows = embed(db, table, out, url.searchParams.get("select") ?? "*");
    return prefer.includes("return=representation") ? json(single ? rows[0] : rows, 201) : json(null, 201);
  }
  if (method === "PATCH") {
    const patch = JSON.parse(req.postData() || "{}");
    const rows = db[table].filter((r) => filters.every((f) => f(r)) && (table !== "profiles" || r.id === me));
    rows.forEach((r) => Object.assign(r, patch));
    return single ? json(rows[0] ?? null) : json(rows);
  }
  if (method === "DELETE") {
    const gone = db[table].filter((r) => filters.every((f) => f(r)) && (r.user_id ?? r.follower_id ?? me) === me || (table === "list_items" && filters.every((f) => f(r))));
    db[table] = db[table].filter((r) => !gone.includes(r));
    return json(prefer.includes("return=representation") ? gone : null, 200);
  }
  return json({ message: "unsupported" }, 400);
}

module.exports = { makeDb, handle, ALICE, BOB };
