// Best on Paper: daily challenge API.
// Serves the whole site: the daily challenge at /daily, the original game at /classic, and /api/*.
// Player names never leave the server until the season has been played.

const SLOTS = {
  QB: [4.0], RB: [0.8], WR: [1.0, 0.9, 0.7], TE: [0.7], OL: [0.8, 0.8, 0.8, 0.8, 0.8],
  DL: [0.8, 0.8, 0.7, 0.6], LB: [0.7, 0.6, 0.4], CB: [0.9, 0.8, 0.5], S: [0.7, 0.6],
};
const TZ = "America/New_York";
// Model 2 starts at MODEL2_AT (a Worker variable). Ratings come from static files, so no database rows are rewritten.
// Results saved before then keep the first model, so nobody's finished season changes.
// Model 2: the starting roster is the team's real offseason (who it kept plus who it really signed),
// moves are judged against that, and each simulated season gets its own health-and-luck swing.
const COOKIE = "bop_id";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path.startsWith("/api/")) {
        if (path === "/api/today" && request.method === "GET") return await today(request, env);
        if (path === "/api/submit" && request.method === "POST") return await submit(request, env);
        return json({ error: "Not found" }, 404);
      }
      return await site(request, env, url);
    } catch (err) {
      console.error(err);
      return json({ error: "Something went wrong on our side." }, 500);
    }
  },
};

// Ratings live in static files (daily-challenge/ratings/<season>.json: gsis -> [rating2, ovr]), not in D1,
// so loading or changing them never writes a database row. The public can't reach them (/daily-challenge/* is a 404).
const K_V2 = 2.2826; // points a game per unit of roster value on the new rating (fit on every real team-season)
const ratingCache = new Map();
async function ratingsFor(env, season) {
  if (ratingCache.has(season)) return ratingCache.get(season);
  let map = {};
  try {
    const res = await env.ASSETS.fetch(`https://assets.local/daily-challenge/ratings/${season}.json`);
    if (res.ok) map = await res.json();
  } catch (e) { console.error("ratings", e); }
  ratingCache.set(season, map);
  return map;
}

// ---------- pages ----------
// /daily      the daily challenge (daily-challenge/public)
// /classic    the original scenario game (index.html at the repo root, unchanged)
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
  if (path === "/daily") return asset(env, request, url, DAILY_DIR + "/");
  if (path.startsWith("/daily/")) return asset(env, request, url, DAILY_DIR + path.slice("/daily".length));
  if (path === "/classic") return redirect(url, "/classic/", 301);
  if (path === "/selectteam" || path === "/selectteam/") return redirect(url, "/classic/selectteam");
  if (path === "/classic/selectteam" || path === "/classic/selectteam/") return redirect(url, "/classic/#selectteam");
  if (path === "/classic/") {
    const res = await asset(env, request, url, "/");
    return new HTMLRewriter()
      .on('a[data-nav="random"]', { element: (el) => el.setAttribute("href", "/classic/") })
      .on('a[data-nav="select"]', { element: (el) => el.setAttribute("href", "/classic/selectteam") })
      .on('nav.topnav', { element: (el) => el.append('<a href="/daily">Daily challenge</a>', { html: true }) })
      .transform(res);
  }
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
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normal(r) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

// ---------- data ----------
async function loadChallenge(env, day, model) {
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM daily_order").first()).n;
  const idx = ((dayIndex(day, env.FIRST_DAY || day) % n) + n) % n;
  const pick = await env.DB.prepare("SELECT season, team FROM daily_order WHERE idx = ?").bind(idx).first();
  const { season, team } = pick;
  const [ts, cap, cfg, people] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM team_seasons WHERE season = ? AND team = ?").bind(season, team),
    env.DB.prepare("SELECT cap, min_salary FROM caps WHERE season = ?").bind(season),
    env.DB.prepare("SELECT key, value FROM config"),
    env.DB.prepare("SELECT * FROM challenge_players WHERE season = ? AND (team = ? OR kind IN ('fa','draft'))").bind(season, team),
  ]);
  const config = Object.fromEntries(cfg.results.map((r) => [r.key, r.value]));
  // MODEL2_AT (a Worker variable) is when model 2 started; results saved before it replay on model 1.
  const v2At = env.MODEL2_AT || config.v2_at || null;
  if (model == null) model = v2At ? 2 : 1;
  const rows = people.results;
  const ratings = await ratingsFor(env, season);
  for (const row of rows) {
    const r = ratings[row.gsis];
    if (r) { row.rating2 = r[0]; row.ovr = r[1]; }
  }
  // Model 2 plays on Best on Paper's own rating (unit grades for linemen, efficiency for skill players,
  // 75% how each player really played that year and 25% his rating going in).
  const v2 = model !== 1 && rows.some((x) => x.rating2 != null);
  if (v2) for (const row of rows) row.rating = row.rating2 ?? 0;
  // Daily anonymous ids: shuffle everyone with a seed only the server knows.
  const everyone = [...new Set(rows.map((r) => r.gsis))].sort();
  const r = rng(await seedFrom(`${env.ID_SALT || "local-dev-salt"}|${day}`));
  for (let i = everyone.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [everyone[i], everyone[j]] = [everyone[j], everyone[i]];
  }
  const idOf = new Map(everyone.map((g, i) => [g, "p" + (i + 1).toString(36)]));
  for (const row of rows) row.id = idOf.get(row.gsis);

  const lastYear = rows.filter((r) => r.kind === "roster");
  const rosterIds = new Set(lastYear.map((r) => r.gsis));
  const faAll = rows.filter((r) => r.kind === "fa" && !rosterIds.has(r.gsis));
  const draft = rows.filter((r) => r.kind === "draft");
  const ourPicks = draft.filter((r) => r.team === team).map((r) => r.pick).sort((a, b) => a - b);
  let roster, fa;
  if (model === 1) {
    roster = lastYear; fa = faAll;
  } else {
    // Who really stayed (or sat out the year), plus the free agents this team really signed.
    const stayed = lastYear.filter((r) => !r.real_team || r.real_team === team);
    const left = lastYear.filter((r) => r.real_team && r.real_team !== team).map((r) => ({ ...r, tag: "left" }));
    const signed = faAll.filter((r) => r.real_team === team).map((r) => ({ ...r, tag: "new" }));
    roster = [...stayed, ...signed];
    fa = [...left, ...faAll.filter((r) => r.real_team !== team)];
  }


  const c = {
    day, season, team, model, v2At, ts: ts.results[0], cap: cap.results[0].cap, minSalary: cap.results[0].min_salary,
    k: v2 ? parseFloat(config.ppg_per_value_v2 || K_V2) : parseFloat(config.ppg_per_value), roster, fa, draft, ourPicks,
  };
  const realPicks = Object.fromEntries(draft.filter((d) => d.team === team).map((d) => [d.pick, d.id]));
  const start = { cut: [], sign: [], draft: realPicks };
  c.startValue = teamValue([...roster, ...draft.filter((d) => d.team === team)]);
  // A few real teams went slightly over the cap with these numbers; you may go as far over as they did.
  if (model === 2) c.cap = Math.max(c.cap, Math.round(payrollOf(c, start) * 100) / 100);
  return c;
}

function publicPlayer(p) {
  return {
    id: p.id, tag: p.tag, pos: p.pos, age: p.age, exp: p.exp, cost: p.cost,
    prevGames: p.prev_games, prevSnap: p.prev_snap, ovr: p.ovr ?? null, prev: JSON.parse(p.prev || "{}"), pick: p.pick,
  };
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
async function today(request, env) {
  const day = easternDay();
  const c = await loadChallenge(env, day);
  let id = anonId(request);
  const headers = {};
  if (!id) { id = crypto.randomUUID(); headers["Set-Cookie"] = cookieHeader(id); }

  const played = await env.DB.prepare("SELECT moves, created_at FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
  const body = {
    day, nextResetAt: nextEasternMidnight().toISOString(),
    team: {
      season: c.season, abbr: c.team, name: c.ts.name, coach: c.ts.coach,
      real: { wins: c.ts.wins, losses: c.ts.losses, ties: c.ts.ties, playoffs: c.ts.playoff_text },
    },
    cap: c.cap, minSalary: c.minSalary,
    roster: c.roster.map(publicPlayer),
    freeAgents: c.fa.map(publicPlayer),
    draft: { ourPicks: c.ourPicks, prospects: c.draft.map(publicPlayer), realPicks: Object.fromEntries(c.draft.filter((d) => d.team === c.team).map((d) => [d.pick, d.id])) },
    quick: { moves: QUICK_MOVES },
  };
  if (played) body.result = await buildResult(env, await challengeFor(env, c, played), JSON.parse(played.moves), id, false);
  return json(body, 200, headers);
}

// ---------- POST /api/submit ----------
async function submit(request, env) {
  const id = anonId(request);
  if (!id) return json({ error: "Load today's team first." }, 400);
  const day = easternDay();
  const c = await loadChallenge(env, day);
  const existing = await env.DB.prepare("SELECT moves, created_at FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
  if (existing) {
    return json({ alreadyPlayed: true, result: await buildResult(env, await challengeFor(env, c, existing), JSON.parse(existing.moves), id, false) });
  }

  let input;
  try { input = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  const mode = input.mode === "quick" && c.model !== 1 ? "quick" : "full";
  const moves = mode === "quick" ? validate(c, expandQuick(c, input)) : validate(c, input);
  if (moves.error) return json({ error: moves.error }, 400);
  if (mode === "quick") moves.mode = "quick";

  const result = await buildResult(env, c, moves, id, true);
  // If the save fails (for example the database is refusing writes for the day), the player still gets
  // the season they just played; it just can't count in today's rankings.
  let ins;
  try {
    ins = await env.DB.prepare(
      "INSERT OR IGNORE INTO results (day, anon_id, user_id, season, team, avg_wins, fw, fl, ft, roster_value, moves, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    ).bind(day, id, null, c.season, c.team, result.sim.avgWins, result.sim.featured.wins, result.sim.featured.losses, result.sim.featured.ties,
      result.rosterValue, JSON.stringify(moves), new Date().toISOString()).run();
  } catch (e) {
    console.error("save failed", e);
    try { result.ranking = await ranking(env, day, result.sim.avgWins, mode, false); } catch { result.ranking = null; }
    result.saved = false;
    return json({ result });
  }
  if (!ins.meta.changes) {
    const first = await env.DB.prepare("SELECT moves, created_at FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
    return json({ alreadyPlayed: true, result: await buildResult(env, await challengeFor(env, c, first), JSON.parse(first.moves), id, false) });
  }
  result.ranking = await ranking(env, day, result.sim.avgWins, mode);
  delete result.rosterValue;
  return json({ result });
}

// A season saved under the first model is always shown with the first model.
async function challengeFor(env, c, row) {
  const cutoff = c.v2At;
  if (c.model !== 1 && cutoff && row.created_at && row.created_at < cutoff) return loadChallenge(env, c.day, 1);
  return c;
}

// Quick mode: up to QUICK_MOVES signings, each one replacing the lowest-rated player at his position,
// plus a choice at the team's first pick. Everything else stays as the real team had it.
// app.js mirrors this rule so the page shows the same roster the server plays.
const QUICK_MOVES = 3;
function expandQuick(c, input) {
  const faById = new Map(c.fa.map((p) => [p.id, p]));
  const sign = [...new Set(input.sign || [])].filter((x) => faById.has(x)).slice(0, QUICK_MOVES);
  const cut = quickCuts(c.roster, sign.map((x) => faById.get(x)));
  const draft = Object.fromEntries(c.draft.filter((d) => d.team === c.team).map((d) => [d.pick, d.id]));
  const first = c.ourPicks[0];
  if (first != null && input.draft && Object.prototype.hasOwnProperty.call(input.draft, first)) draft[first] = input.draft[first] || null;
  return { cut, sign, draft };
}
function quickCuts(roster, signings) {
  const cut = new Set();
  for (const s of signings) {
    const same = roster.filter((p) => p.pos === s.pos && !cut.has(p.id))
      .sort((a, b) => (a.ovr ?? 50) - (b.ovr ?? 50) || (a.prev_snap ?? 0) - (b.prev_snap ?? 0) || b.cost - a.cost);
    if (same.length) cut.add(same[0].id);
  }
  return [...cut];
}

function validate(c, input) {
  const rosterById = new Map(c.roster.map((p) => [p.id, p]));
  const faById = new Map(c.fa.map((p) => [p.id, p]));
  const draftById = new Map(c.draft.map((p) => [p.id, p]));
  const cut = [...new Set(input.cut || [])].filter((x) => rosterById.has(x));
  const sign = [...new Set(input.sign || [])];
  if (sign.some((x) => !faById.has(x))) return { error: "One of those free agents isn't available today." };
  const draft = {};
  const used = new Set();
  for (const pick of c.ourPicks) {
    const choice = (input.draft || {})[pick];
    if (!choice) continue;
    const p = draftById.get(choice);
    if (!p) return { error: "One of your draft picks isn't in this year's class." };
    if (p.pick < pick) return { error: `That player was gone before pick ${pick}.` };
    if (used.has(choice)) return { error: "You drafted the same player twice." };
    used.add(choice);
    draft[pick] = choice;
  }
  const payroll = payrollOf(c, { cut, sign, draft });
  if (payroll > c.cap + 0.005) return { error: `You're $${(payroll - c.cap).toFixed(1)}M over the cap.` };
  return { cut, sign, draft };
}

function finalRoster(c, moves) {
  const cut = new Set(moves.cut);
  const faById = new Map(c.fa.map((p) => [p.id, p]));
  const draftById = new Map(c.draft.map((p) => [p.id, p]));
  const kept = c.roster.filter((p) => !cut.has(p.id));
  const signed = moves.sign.map((x) => faById.get(x)).filter(Boolean);
  const drafted = Object.values(moves.draft).map((x) => draftById.get(x)).filter(Boolean);
  return { kept, signed, drafted, cutPlayers: c.roster.filter((p) => cut.has(p.id)) };
}
function payrollOf(c, moves) {
  const f = finalRoster(c, moves);
  return [...f.kept, ...f.signed, ...f.drafted].reduce((s, p) => s + p.cost, 0);
}
function teamValue(players) {
  let v = 0;
  for (const [grp, weights] of Object.entries(SLOTS)) {
    const rs = players.filter((p) => p.grp === grp).map((p) => p.rating).sort((a, b) => b - a);
    weights.forEach((w, i) => { v += w * (rs[i] || 0); });
  }
  return v;
}

// ---------- the season ----------
async function simulate(env, c, delta) {
  const games = JSON.parse(c.ts.games);
  const sd = c.model === 1 ? 6 : parseFloat(env.SIM_SD || "7");
  const luckSd = c.model === 1 ? 0 : parseFloat(env.SEASON_LUCK_SD || "4");
  const runs = parseInt(env.SIM_RUNS || "1000", 10);
  const r = rng(await seedFrom(`sim|${c.day}|${Math.round(delta * 100)}`));
  const winCounts = [];
  let total = 0;
  for (let i = 0; i < runs; i++) {
    let w = 0;
    const luck = luckSd ? luckSd * normal(r) : 0; // health and breaks: some seasons everything goes right
    for (const g of games) {
      const m = g[3] - g[4] + delta + luck + sd * normal(r);
      w += m > 0 ? 1 : m === 0 ? 0.5 : 0;
    }
    winCounts.push(w);
    total += w;
  }
  winCounts.sort((a, b) => a - b);
  // Featured season: everyone shares the same bounces today.
  const fr = rng(await seedFrom(`featured|${c.day}`));
  const featured = { wins: 0, losses: 0, ties: 0, games: [] };
  const fluck = luckSd ? luckSd * normal(fr) : 0;
  featured.luck = Math.round(fluck * 10) / 10;
  for (const [week, opp, home, us, them] of games) {
    const m = us - them + delta + fluck + sd * normal(fr);
    const totalPts = us + them;
    let ours = Math.max(0, Math.round((totalPts + m) / 2));
    let theirs = Math.max(0, Math.round((totalPts - m) / 2));
    if (ours === theirs) { if (m >= 0) ours += 3; else theirs += 3; }
    const res = ours > theirs ? "W" : "L";
    if (res === "W") featured.wins++; else featured.losses++;
    featured.games.push({ week, opp, home: !!home, ours, theirs, res, real: { ours: us, theirs: them } });
  }
  return {
    avgWins: Math.round((total / runs) * 10) / 10,
    low: winCounts[Math.floor(runs * 0.1)], high: winCounts[Math.floor(runs * 0.9)],
    games: games.length, featured,
  };
}

async function buildResult(env, c, moves, id, fresh) {
  const f = finalRoster(c, moves);
  const mine = [...f.kept, ...f.signed, ...f.drafted];
  const value = teamValue(mine);
  const delta = c.k * (value - (c.model === 1 ? c.ts.real_value : c.startValue));
  const sim = await simulate(env, c, delta);
  const similar = await similarSeason(env, c, sim.featured);
  const grade = (p) => (p.real_games === 0 ? "Did not play" : p.rating >= 0.9 ? "Star season" : p.rating >= 0.6 ? "Solid starter" : p.rating >= 0.3 ? "Part-time" : "Little impact");
  const reveal = (p, how) => ({
    id: p.id, name: p.name, pos: p.pos, how, tag: p.tag, cost: p.cost, pick: p.pick,
    realTeam: p.real_team, realGames: p.real_games, outcome: grade(p),
  });
  const out = {
    day: c.day, model: c.model, rosterValue: value,
    team: { season: c.season, name: c.ts.name, real: { wins: c.ts.wins, losses: c.ts.losses, ties: c.ts.ties, playoffs: c.ts.playoff_text } },
    pointsPerGame: Math.round(delta * 10) / 10,
    payroll: Math.round(payrollOf(c, moves) * 100) / 100, cap: c.cap,
    sim, similar,
    reveal: {
      kept: f.kept.map((p) => reveal(p, "kept")).sort((a, b) => b.cost - a.cost),
      signed: f.signed.map((p) => reveal(p, "signed")),
      drafted: f.drafted.map((p) => reveal(p, "drafted")).sort((a, b) => a.pick - b.pick),
      cut: f.cutPlayers.map((p) => reveal(p, "cut")).sort((a, b) => b.cost - a.cost),
    },
  };
  out.mode = moves.mode === "quick" ? "quick" : "full";
  if (!fresh) {
    const mineRow = await env.DB.prepare("SELECT avg_wins FROM results WHERE day = ? AND anon_id = ?").bind(c.day, id).first();
    out.ranking = await ranking(env, c.day, mineRow?.avg_wins ?? sim.avgWins, out.mode);
  }
  return out; // rosterValue is stripped by json() before anything reaches the browser
}

// Quick-mode and full-mode GMs are ranked separately, since quick mode allows far fewer moves.
// The mode is kept inside the saved moves, so no table change was needed.
async function ranking(env, day, avgWins, mode = "full", included = true) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n, SUM(CASE WHEN avg_wins < ? THEN 1 ELSE 0 END) AS below, AVG(avg_wins) AS avg FROM results WHERE day = ? AND COALESCE(json_extract(moves, '$.mode'), 'full') = ?",
  ).bind(avgWins, day, mode).first();
  if (!included) row.n += 1; // the player's own unsaved season, counted for the percentage below
  const others = Math.max(row.n - 1, 0);
  return {
    mode,
    players: row.n,
    betterThanPct: others ? Math.round((row.below / others) * 100) : null,
    averageWins: row.avg ? Math.round(row.avg * 10) / 10 : null,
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
  return new Response(JSON.stringify(body, (k, v) => (k === "rosterValue" ? undefined : v)), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}
