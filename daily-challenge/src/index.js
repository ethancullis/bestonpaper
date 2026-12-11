// Best on Paper: daily challenge API.
// Serves the whole site: the daily challenge at /daily, the original game at /classic, and /api/*.
// Player names never leave the server until the season has been played.

const SLOTS = {
  QB: [4.0], RB: [0.8], WR: [1.0, 0.9, 0.7], TE: [0.7], OL: [0.8, 0.8, 0.8, 0.8, 0.8],
  DL: [0.8, 0.8, 0.7, 0.6], LB: [0.7, 0.6, 0.4], CB: [0.9, 0.8, 0.5], S: [0.7, 0.6],
};
const TZ = "America/New_York";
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
async function loadChallenge(env, day) {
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
  const rows = people.results;
  const rosterIds = new Set(rows.filter((r) => r.kind === "roster").map((r) => r.gsis));
  const roster = rows.filter((r) => r.kind === "roster");
  const fa = rows.filter((r) => r.kind === "fa" && !rosterIds.has(r.gsis));
  const draft = rows.filter((r) => r.kind === "draft");
  const ourPicks = draft.filter((r) => r.team === team).map((r) => r.pick).sort((a, b) => a - b);

  // Daily anonymous ids: shuffle everyone with a seed only the server knows.
  const everyone = [...new Set(rows.map((r) => r.gsis))].sort();
  const r = rng(await seedFrom(`${env.ID_SALT || "local-dev-salt"}|${day}`));
  for (let i = everyone.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [everyone[i], everyone[j]] = [everyone[j], everyone[i]];
  }
  const idOf = new Map(everyone.map((g, i) => [g, "p" + (i + 1).toString(36)]));
  for (const row of rows) row.id = idOf.get(row.gsis);

  return {
    day, season, team, ts: ts.results[0], cap: cap.results[0].cap, minSalary: cap.results[0].min_salary,
    k: parseFloat(config.ppg_per_value), roster, fa, draft, ourPicks,
  };
}

function publicPlayer(p) {
  return {
    id: p.id, pos: p.pos, age: p.age, exp: p.exp, cost: p.cost,
    prevGames: p.prev_games, prevSnap: p.prev_snap, prev: JSON.parse(p.prev || "{}"), pick: p.pick,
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

  const played = await env.DB.prepare("SELECT moves FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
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
  };
  if (played) body.result = await buildResult(env, c, JSON.parse(played.moves), id, false);
  return json(body, 200, headers);
}

// ---------- POST /api/submit ----------
async function submit(request, env) {
  const id = anonId(request);
  if (!id) return json({ error: "Load today's team first." }, 400);
  const day = easternDay();
  const c = await loadChallenge(env, day);
  const existing = await env.DB.prepare("SELECT moves FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
  if (existing) {
    return json({ alreadyPlayed: true, result: await buildResult(env, c, JSON.parse(existing.moves), id, false) });
  }

  let input;
  try { input = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  const moves = validate(c, input);
  if (moves.error) return json({ error: moves.error }, 400);

  const result = await buildResult(env, c, moves, id, true);
  const ins = await env.DB.prepare(
    "INSERT OR IGNORE INTO results (day, anon_id, user_id, season, team, avg_wins, fw, fl, ft, roster_value, moves, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
  ).bind(day, id, null, c.season, c.team, result.sim.avgWins, result.sim.featured.wins, result.sim.featured.losses, result.sim.featured.ties,
    result.rosterValue, JSON.stringify(moves), new Date().toISOString()).run();
  if (!ins.meta.changes) {
    const first = await env.DB.prepare("SELECT moves FROM results WHERE day = ? AND anon_id = ?").bind(day, id).first();
    return json({ alreadyPlayed: true, result: await buildResult(env, c, JSON.parse(first.moves), id, false) });
  }
  result.ranking = await ranking(env, day, result.sim.avgWins);
  delete result.rosterValue;
  return json({ result });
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
  const sd = parseFloat(env.SIM_SD || "6");
  const runs = parseInt(env.SIM_RUNS || "1000", 10);
  const r = rng(await seedFrom(`sim|${c.day}|${Math.round(delta * 100)}`));
  const winCounts = [];
  let total = 0;
  for (let i = 0; i < runs; i++) {
    let w = 0;
    for (const g of games) {
      const m = g[3] - g[4] + delta + sd * normal(r);
      w += m > 0 ? 1 : m === 0 ? 0.5 : 0;
    }
    winCounts.push(w);
    total += w;
  }
  winCounts.sort((a, b) => a - b);
  // Featured season: everyone shares the same bounces today.
  const fr = rng(await seedFrom(`featured|${c.day}`));
  const featured = { wins: 0, losses: 0, ties: 0, games: [] };
  for (const [week, opp, home, us, them] of games) {
    const m = us - them + delta + sd * normal(fr);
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
  const delta = c.k * (value - c.ts.real_value);
  const sim = await simulate(env, c, delta);
  const similar = await similarSeason(env, c, sim.featured);
  const grade = (p) => (p.real_games === 0 ? "Did not play" : p.rating >= 0.9 ? "Star season" : p.rating >= 0.6 ? "Solid starter" : p.rating >= 0.3 ? "Part-time" : "Little impact");
  const reveal = (p, how) => ({
    id: p.id, name: p.name, pos: p.pos, how, cost: p.cost, pick: p.pick,
    realTeam: p.real_team, realGames: p.real_games, outcome: grade(p),
  });
  const out = {
    day: c.day, rosterValue: value,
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
  if (!fresh) out.ranking = await ranking(env, c.day, (await env.DB.prepare("SELECT avg_wins FROM results WHERE day = ? AND anon_id = ?").bind(c.day, id).first())?.avg_wins ?? sim.avgWins);
  return out; // rosterValue is stripped by json() before anything reaches the browser
}

async function ranking(env, day, avgWins) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n, SUM(CASE WHEN avg_wins < ? THEN 1 ELSE 0 END) AS below, AVG(avg_wins) AS avg FROM results WHERE day = ?",
  ).bind(avgWins, day).first();
  const others = Math.max(row.n - 1, 0);
  return {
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
