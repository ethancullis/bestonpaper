// Best on Paper: daily challenge API.
// Serves the whole site: the daily challenge at /daily, the original game at /classic, and /api/*.
// The daily plays in the browser exactly like the classic game, on a seed from this server, so a reload replays the same season.
// The server picks today's team, hands out the seed, saves one finished season per player per day and ranks it.

const TZ = "America/New_York";
const COOKIE = "bop_id";
const MODE = "v3"; // the classic-style daily (Dec 14). Older rows (full, quick) stay in the table but aren't ranked with these.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path.startsWith("/api/")) {
        if (path === "/api/today" && request.method === "GET") return await today(request, env);
        if (path === "/api/finish" && request.method === "POST") return await finish(request, env);
        if (path === "/api/run" && request.method === "POST") return await saveRun(request, env);
        if (path === "/api/board" && request.method === "GET") return await board(request, env, url);
        return json({ error: "Not found" }, 404);
      }
      return await site(request, env, url);
    } catch (err) {
      console.error(err);
      return json({ error: "Something went wrong on our side." }, 500);
    }
  },
};

// ---------- pages ----------
// /daily      the daily challenge (daily-challenge/public)
// /classic    the original scenario game (index.html at the repo root, unchanged)
// The daily page is built by build.py from the classic game's code plus src/daily.js.
// /           sends people to /daily
// Everything else (seasons/, brand/, denver-2022) is served from the repo as before.
const DAILY_DIR = "/daily-challenge/public";

function redirect(url, to, status = 302) {
  return Response.redirect(new URL(to, url).toString(), status);
}

function asset(env, request, url, path) {
  const u = new URL(url);
  u.pathname = path;
  u.search = "";
  return env.ASSETS.fetch(new Request(u.toString(), { method: request.method === "HEAD" ? "HEAD" : "GET", headers: request.headers }));
}

async function site(request, env, url) {
  const path = url.pathname;
  if (path === "/" || path === "/index.html") return redirect(url, "/daily");
  if (path === "/daily/") return redirect(url, "/daily", 301);
  if (path.startsWith("/daily/")) return asset(env, request, url, DAILY_DIR + path.slice("/daily".length));
  if (path === "/survivor" || path === "/3-year") return modesPage(request);
  if (path === "/survivor/" || path === "/3-year/") return redirect(url, path.slice(0, -1), 301);
  if (/^\/seasons\/20(1[1-9]|2[0-5])\/players\.json$/.test(path)) return fromRepo(path.slice(1), "application/json; charset=utf-8", request);
  if (path === "/classic") return redirect(url, "/classic/", 301);
  if (path === "/selectteam" || path === "/selectteam/") return redirect(url, "/classic/selectteam");
  if (path === "/classic/selectteam" || path === "/classic/selectteam/") return redirect(url, "/classic/#selectteam");
  if (path === "/classic/") {
    const res = await fromRepo("index.html", HTML, request);
    if (!res.ok) return res;
    return new HTMLRewriter()
      .on('a[data-nav="random"]', { element: (el) => el.setAttribute("href", "/classic/") })
      .on('a[data-nav="select"]', { element: (el) => el.setAttribute("href", "/classic/selectteam") })
      .on('nav.topnav', { element: (el) => el.append('<a href="/daily">Daily challenge</a>' + MODE_LINKS, { html: true }) })
      .transform(res);
  }
  if (path === "/daily") {
    const res = await fromRepo("daily-challenge/public/index.html", HTML, request);
    if (!res.ok) return res;
    return new HTMLRewriter().on('nav.topnav', { element: (el) => el.append(MODE_LINKS, { html: true }) }).transform(res);
  }
  if (path === "/denver-2022" || path === "/denver-2022.html") return fromRepo("denver-2022.html", HTML, request);
  if (path.startsWith("/daily-challenge/")) return new Response("Not found", { status: 404 });
  return env.ASSETS.fetch(request);
}

// ---------- time ----------
function easternParts(date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map((x) => [x.type, x.value]));
  return p;
}
function easternDay(date = new Date()) {
  const p = easternParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}
function nextEasternMidnight(now = new Date()) {
  const p = easternParts(now);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const offset = asUtc - Math.floor(now.getTime() / 1000) * 1000; // Eastern minus UTC, in ms
  const midnightLocal = Date.UTC(+p.year, +p.month - 1, +p.day + 1, 0, 0, 0);
  return new Date(midnightLocal - offset);
}
function dayIndex(day, firstDay) {
  return Math.round((Date.parse(day + "T00:00:00Z") - Date.parse(firstDay + "T00:00:00Z")) / 86400000);
}

// ---------- seeded randomness ----------
async function seedFrom(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new DataView(buf).getUint32(0);
}

// ---------- today's team ----------
async function pickTeam(env, day) {
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM daily_order").first()).n;
  const idx = ((dayIndex(day, env.FIRST_DAY || day) % n) + n) % n;
  const { season, team } = await env.DB.prepare("SELECT season, team FROM daily_order WHERE idx = ?").bind(idx).first();
  const ts = await env.DB.prepare("SELECT season, team, name, wins, losses, ties, pf, pa, playoff_code, playoff_text, coach FROM team_seasons WHERE season = ? AND team = ?").bind(season, team).first();
  return { day, season, team, ts };
}
function teamOut(c) {
  return { season: c.season, abbr: c.team, name: c.ts.name, coach: c.ts.coach,
    real: { wins: c.ts.wins, losses: c.ts.losses, ties: c.ts.ties, playoffs: c.ts.playoff_text } };
}

// ---------- cookies ----------
function anonId(request) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp(`${COOKIE}=([a-f0-9-]{36})`));
  return m ? m[1] : null;
}
function cookieHeader(id) {
  return `${COOKIE}=${id}; Path=/; Max-Age=63072000; HttpOnly; Secure; SameSite=Lax`;
}

// ---------- GET /api/today ----------
// No database writes here: reading today's team and, if this player already finished, their saved season.
async function today(request, env) {
  const day = easternDay();
  const c = await pickTeam(env, day);
  let id = anonId(request);
  const headers = {};
  if (!id) { id = crypto.randomUUID(); headers["Set-Cookie"] = cookieHeader(id); }
  const row = await env.DB.prepare("SELECT * FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
  const body = {
    day, nextResetAt: nextEasternMidnight().toISOString(),
    seed: await seedFrom(`${env.ID_SALT || "local-dev-salt"}|seed|${day}|${id}`),
    team: teamOut(c),
  };
  if (row && modeOf(row) === MODE) body.result = await resultFor(env, c, row);
  return json(body, 200, headers);
}

// ---------- POST /api/finish ----------
// One row per player per day. A player who finished an older version of today's challenge can still save this one.
const PLAYOFF_TEXT = ["Missed the playoffs", "Lost in the Wild Card round", "Lost in the Divisional round", "Lost in the Conference Championship", "Lost the Super Bowl", "Won the Super Bowl"];
async function finish(request, env) {
  const id = anonId(request);
  if (!id) return json({ error: "Load today's team first." }, 400);
  const day = easternDay();
  let input;
  try { input = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  if (input.day && input.day !== day) return json({ error: "That challenge has ended. A new team is up." }, 409);
  const c = await pickTeam(env, day);
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const ng = (c.ts.wins + c.ts.losses + c.ts.ties) || 17;
  const { wins, losses, ties, po, pf, pa } = input;
  if (!int(wins, 0, 20) || !int(losses, 0, 20) || !int(ties, 0, 3) || wins + losses + ties !== ng || !int(po, 0, 5) || !int(pf, 0, 1500) || !int(pa, 0, 1500)) {
    return json({ error: "That season doesn't add up." }, 400);
  }
  const ids = (a, n) => (Array.isArray(a) ? a : []).filter((x) => typeof x === "string" && /^[\w-]{1,24}$/.test(x)).slice(0, n);
  const moves = { mode: MODE, adds: ids(input.adds, 3), draft: typeof input.draft === "string" ? ids([input.draft], 1)[0] || null : null,
    dl: ids(input.dl, 2), kept: ids(input.kept, 6), calledOff: ids(input.calledOff, 6), pf, pa, po };
  const score = wins + ties / 2 + po / 100; // wins first, then how far into January
  const now = new Date().toISOString();
  // INSERT, or replace a row saved by an older version of the daily; never overwrite a finished v3 season.
  await env.DB.prepare(
    `INSERT INTO results (day, anon_id, user_id, season, team, avg_wins, fw, fl, ft, roster_value, moves, created_at)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
     ON CONFLICT(day, anon_id) DO UPDATE SET season = excluded.season, team = excluded.team, avg_wins = excluded.avg_wins,
       fw = excluded.fw, fl = excluded.fl, ft = excluded.ft, roster_value = NULL, moves = excluded.moves, created_at = excluded.created_at
     WHERE COALESCE(json_extract(results.moves, '$.mode'), 'full') <> ?`,
  ).bind(day, id, c.season, c.team, score, wins, losses, ties, JSON.stringify(moves), now, MODE).run();
  const row = await env.DB.prepare("SELECT * FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
  const saved = !!row && modeOf(row) === MODE;
  return json({ result: await resultFor(env, c, saved ? row : { avg_wins: score, fw: wins, fl: losses, ft: ties, moves: JSON.stringify(moves) }, saved) });
}

function modeOf(row) {
  try { return JSON.parse(row.moves || "{}").mode || "full"; } catch { return "full"; }
}
async function resultFor(env, c, row, saved = true) {
  const m = JSON.parse(row.moves || "{}");
  const featured = { wins: row.fw, losses: row.fl, ties: row.ft };
  return {
    day: c.day, team: teamOut(c), saved,
    record: `${row.fw}-${row.fl}${row.ft ? "-" + row.ft : ""}`, wins: row.fw, losses: row.fl, ties: row.ft,
    playoffText: PLAYOFF_TEXT[m.po || 0],
    ranking: await ranking(env, c.day, row.avg_wins, saved),
    similar: await similarSeason(env, c, featured),
  };
}

// ---------- ranking ----------
async function ranking(env, day, score, included = true) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n, SUM(CASE WHEN avg_wins < ? THEN 1 ELSE 0 END) AS below, AVG(fw + ft / 2.0) AS avg FROM results WHERE day = ? AND json_extract(moves, '$.mode') = ?",
  ).bind(score, day, MODE).first();
  if (!included) row.n += 1; // this player's own season, if saving it failed
  const others = Math.max(row.n - 1, 0);
  return {
    players: row.n,
    betterThanPct: others ? Math.round(((row.below || 0) / others) * 100) : null,
    averageWins: row.avg != null ? Math.round(row.avg * 10) / 10 : null,
  };
}

async function similarSeason(env, c, featured) {
  const n = featured.wins + featured.losses + featured.ties;
  const pct = (featured.wins + featured.ties / 2) / n;
  const { results } = await env.DB.prepare(
    `SELECT season, name, wins, losses, ties, playoff_text, coach,
            ABS((wins + ties / 2.0) / (wins + losses + ties) - ?) AS gap
       FROM team_seasons WHERE NOT (season = ? AND team = ?)
      ORDER BY gap ASC LIMIT 12`,
  ).bind(pct, c.season, c.team).all();
  const best = results.filter((x) => Math.abs(x.gap - results[0].gap) < 1e-9);
  const pick = best[(await seedFrom(`similar|${c.day}|${featured.wins}`)) % best.length];
  const rec = `${pick.wins}-${pick.losses}${pick.ties ? "-" + pick.ties : ""}`;
  return { season: pick.season, name: pick.name, record: rec, coach: pick.coach, playoffs: pick.playoff_text };
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

// ---------- Survivor and 3-Year ----------
// The page (modes/index.html) and the per-season player files (seasons/*/players.json) come from the repo's "daily-challenge" branch.
// Runs live in mode_runs: one row per run, ranked by score (Survivor: seasons survived; 3-Year: wins above the real team).
const REPO = "https://raw.githubusercontent.com/ethancullis/bestonpaper/daily-challenge/";
const MODE_LINKS = '<a href="/survivor">Survivor</a><a href="/3-year">3-Year</a>';
async function fromRepo(file, type, request) {
  const res = await fetch(REPO + file, { cf: { cacheTtl: 300, cacheEverything: true } });
  if (!res.ok) return new Response(res.status === 404 ? "Not found" : "Updating, try again in a minute.", { status: res.status === 404 ? 404 : 503 });
  return new Response(request.method === "HEAD" ? null : res.body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=60", "X-Content-Type-Options": "nosniff" } });
}
// The HTML pages (daily, classic, Denver 2022, Survivor and 3-Year) come from the repo too, so a push updates them
// without a new asset upload. Season data and brand images stay in the static assets.
const HTML = "text/html; charset=utf-8";
function modesPage(request) { return fromRepo("modes/index.html", HTML, request); }

const RUN_MODES = { survivor: "survivor", "3year": "3year" };
function cleanNick(n) { return String(n || "").replace(/[^\p{L}\p{N} ._'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 20); }
async function saveRun(request, env) {
  let id = anonId(request);
  const headers = {};
  if (!id) { id = crypto.randomUUID(); headers["Set-Cookie"] = cookieHeader(id); }
  let b;
  try { b = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  const mode = RUN_MODES[b.mode], nickname = cleanNick(b.nickname), runId = String(b.runId || "");
  const seasons = Array.isArray(b.seasons) ? b.seasons : [];
  if (!mode || !nickname || !/^[\w-]{6,40}$/.test(runId) || !seasons.length || seasons.length > 60) return json({ error: "Bad request." }, 400);
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const real = [];
  for (const s of seasons) {
    if (!int(s.y, 2011, 2025) || typeof s.T !== "string" || !/^[A-Z]{2,3}$/.test(s.T) || !int(s.w, 0, 17) || !int(s.l, 0, 17) || !int(s.t, 0, 3)) return json({ error: "That run doesn't add up." }, 400);
    const ts = await env.DB.prepare("SELECT wins, losses, ties, name FROM team_seasons WHERE season = ? AND team = ?").bind(s.y, s.T).first();
    if (!ts || s.w + s.l + s.t !== ts.wins + ts.losses + ts.ties) return json({ error: "That run doesn't add up." }, 400);
    real.push(ts);
  }
  const pct = (w, l, t) => (w + t / 2) / (w + l + t);
  let score, detail;
  if (mode === "survivor") {
    const beat = seasons.map((s, i) => pct(s.w, s.l, s.t) > pct(real[i].wins, real[i].losses, real[i].ties));
    if (beat.slice(0, -1).some((x) => !x)) return json({ error: "That run doesn't add up." }, 400);
    score = beat.filter(Boolean).length;
    const best = seasons.map((s, i) => ({ s, gap: s.w - real[i].wins })).sort((a, b) => b.gap - a.gap)[0];
    detail = score ? `Best: ${best.s.y} ${real[seasons.indexOf(best.s)].name}, ${best.s.w}-${best.s.l}${best.s.t ? "-" + best.s.t : ""}` : `${seasons[0].y} ${real[0].name}`;
  } else {
    if (seasons.length !== 3 || seasons.some((s, i) => s.T !== seasons[0].T || s.y !== seasons[0].y + i)) return json({ error: "That run doesn't add up." }, 400);
    const mine = seasons.reduce((a, s) => a + s.w + s.t / 2, 0), theirs = real.reduce((a, r) => a + r.wins + r.ties / 2, 0);
    score = mine - theirs;
    detail = `${real[0].name} ${seasons[0].y}-${seasons[2].y % 100}: ${seasons.map((s) => s.w + "-" + s.l + (s.t ? "-" + s.t : "")).join(", ")}`;
  }
  const now = new Date().toISOString();
  const existing = await env.DB.prepare("SELECT anon_id FROM mode_runs WHERE run_id = ?").bind(runId).first();
  if (existing && existing.anon_id !== id) return json({ error: "That run belongs to someone else." }, 403);
  await env.DB.prepare(
    `INSERT INTO mode_runs (run_id, mode, anon_id, user_id, nickname, score, seasons, detail, created_at) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)
     ON CONFLICT(run_id) DO UPDATE SET nickname = excluded.nickname`,
  ).bind(runId, mode, id, nickname, score, JSON.stringify(seasons), detail, now).run();
  const row = await env.DB.prepare("SELECT score, created_at FROM mode_runs WHERE run_id = ?").bind(runId).first();
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM mode_runs WHERE mode = ? AND (score > ? OR (score = ? AND created_at < ?))").bind(mode, row.score, row.score, row.created_at).first();
  const total = (await env.DB.prepare("SELECT COUNT(*) AS n FROM mode_runs WHERE mode = ?").bind(mode).first()).n;
  return json({ ok: true, score: row.score, rank: r.n + 1, total }, 200, headers);
}
async function board(request, env, url) {
  const mode = RUN_MODES[url.searchParams.get("mode")];
  if (!mode) return json({ error: "Bad request." }, 400);
  const { results } = await env.DB.prepare("SELECT nickname, score, detail FROM mode_runs WHERE mode = ? ORDER BY score DESC, created_at ASC LIMIT 20").bind(mode).all();
  const total = (await env.DB.prepare("SELECT COUNT(*) AS n FROM mode_runs WHERE mode = ?").bind(mode).first()).n;
  let me = null;
  const id = anonId(request);
  if (id) {
    const row = await env.DB.prepare("SELECT score, created_at FROM mode_runs WHERE mode = ? AND anon_id = ? ORDER BY score DESC, created_at ASC LIMIT 1").bind(mode, id).first();
    if (row) {
      const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM mode_runs WHERE mode = ? AND (score > ? OR (score = ? AND created_at < ?))").bind(mode, row.score, row.score, row.created_at).first();
      me = { score: row.score, rank: r.n + 1 };
    }
  }
  return json({ top: results, total, me });
}
