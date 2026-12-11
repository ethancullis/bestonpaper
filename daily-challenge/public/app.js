const $ = (s) => document.querySelector(s);
const GROUPS = ["ALL", "QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K", "P"];
const ORDER = Object.fromEntries(GROUPS.map((g, i) => [g, i]));
const money = (m) => (m >= 1 ? `$${m.toFixed(1)}M` : `$${Math.round(m * 1000)}K`);
const rec = (r) => `${r.wins}-${r.losses}${r.ties ? "-" + r.ties : ""}`;

let data, state, qstate, gm = "full", filter = "ALL", pane = "roster";
const QUICK_MAX = 3;

const per = (n, d, dp = 1) => (d ? (n / d).toFixed(dp) : "0");
const num = (n) => (n ?? 0).toLocaleString("en-US");
function statText(p) {
  const s = p.prev || {};
  const g = s.g || p.prevGames || 0;
  const parts = [];
  if (p.prevGames === 0 && p.pos !== "QB") return "Did not play last season";
  switch (p.pos) {
    case "QB":
      if (!s.att) return "Didn't throw a pass last season";
      parts.push(`${s.cmp}/${s.att} (${per(100 * s.cmp, s.att)}%), ${num(s.yds)} yds, ${per(s.yds, s.att)} per att, ${per(s.yds, g, 0)} per game`, `${s.td} TD, ${s.int} INT`);
      if (s.rush) parts.push(`${num(s.rush)} rush yds`);
      break;
    case "RB":
      parts.push(`${num(s.rush)} rush yds on ${s.car} car (${per(s.rush, s.car)} avg), ${s.rtd} TD`);
      if (s.rec) parts.push(`${s.rec} rec, ${num(s.ryds)} yds (${per(s.ryds, s.rec)} avg)`);
      parts.push(`${per((s.rush || 0) + (s.ryds || 0), g, 0)} yds per game`);
      break;
    case "WR": case "TE":
      parts.push(`${s.rec} rec on ${s.tgt} tgt, ${num(s.ryds)} yds (${per(s.ryds, s.rec)} avg), ${per(s.ryds, g, 0)} per game, ${s.td} TD`); break;
    case "DL": case "LB":
      parts.push(`${s.tkl} tkl (${per(s.tkl, g)} per game), ${s.sck} sacks, ${s.tfl} TFL, ${s.qbh} QB hits`); break;
    case "CB": case "S":
      parts.push(`${s.tkl} tkl (${per(s.tkl, g)} per game), ${s.int} INT, ${s.pd} passes defended`); break;
    case "K": parts.push(`${s.fgm}/${s.fga} FG (${per(100 * s.fgm, s.fga, 0)}%)`); break;
    case "P": parts.push(`${s.punts} punts`); break;
    case "OL": parts.push(`Played ${Math.round((p.prevSnap || 0) * 100)}% of snaps in ${p.prevGames} games`, `rated on his line's sacks allowed and run game`); break;
  }
  return parts.filter((x) => x && !x.includes("undefined") && !x.includes("NaN")).join(" · ") || "No stats";
}
const gradeClass = (o) => (o >= 90 ? "g-elite" : o >= 75 ? "g-good" : o >= 60 ? "g-avg" : "g-low");
const rating = (p) => (p.ovr == null ? `<span class="muted small">-</span>` : `<span class="grade ${gradeClass(p.ovr)}" title="Best on Paper rating, last season">${p.ovr}</span>`);
const snap = (p) => (p.prevSnap ? `${Math.round(p.prevSnap * 100)}%` : "0%");
const years = (p) => (p.exp === 0 ? "Rookie" : p.exp == null ? "" : `${p.exp} yr${p.exp === 1 ? "" : "s"}`);

function key() { return `bop-${data.day}`; }
function save() {
  localStorage.setItem(key(), JSON.stringify({ gm, cut: [...state.cut], sign: [...state.sign], draft: state.draft, quick: { sign: qstate.sign, first: qstate.first } }));
}
function restore() {
  const s = JSON.parse(localStorage.getItem(key()) || "null");
  // Drop saved picks that no longer fit today's lists, so an earlier version of the page can't block a submit.
  const onRoster = new Set(data.roster.map((p) => p.id)), onMarket = new Set(data.freeAgents.map((p) => p.id));
  state = { cut: new Set((s?.cut || []).filter((x) => onRoster.has(x))), sign: new Set((s?.sign || []).filter((x) => onMarket.has(x))), draft: s?.draft || { ...data.draft.realPicks } };
  const first = data.draft.ourPicks[0];
  qstate = { sign: (s?.quick?.sign || []).filter((x) => onMarket.has(x)).slice(0, QUICK_MAX), first: s?.quick && "first" in s.quick ? s.quick.first : (first != null ? data.draft.realPicks[first] ?? null : null) };
  gm = s?.gm === "quick" && data.quick ? "quick" : "full";
}

const faById = () => (faById.m ||= Object.fromEntries(data.freeAgents.map((p) => [p.id, p])));
const proById = () => (proById.m ||= Object.fromEntries(data.draft.prospects.map((p) => [p.id, p])));
// Quick mode: each signing replaces the lowest-rated player at his position (the server uses the same rule).
function quickCuts(signIds) {
  const cut = new Set(), replaced = {};
  for (const id of signIds) {
    const s = faById()[id];
    const same = data.roster.filter((p) => p.pos === s.pos && !cut.has(p.id))
      .sort((a, b) => (a.ovr ?? 50) - (b.ovr ?? 50) || (a.prevSnap ?? 0) - (b.prevSnap ?? 0) || b.cost - a.cost);
    if (same.length) { cut.add(same[0].id); replaced[id] = same[0]; }
  }
  return { cut, replaced };
}
// The moves the current mode would submit, in one shape for payroll, needs and the cap bar.
function effective() {
  if (gm !== "quick") return { cut: state.cut, sign: state.sign, draft: state.draft };
  const draft = { ...data.draft.realPicks };
  const first = data.draft.ourPicks[0];
  if (first != null) draft[first] = qstate.first;
  return { cut: quickCuts(qstate.sign).cut, sign: new Set(qstate.sign), draft };
}
function payroll(m = effective()) {
  let t = 0;
  for (const p of data.roster) if (!m.cut.has(p.id)) t += p.cost;
  for (const p of data.freeAgents) if (m.sign.has(p.id)) t += p.cost;
  for (const id of Object.values(m.draft)) if (proById()[id]) t += proById()[id].cost;
  return t;
}
function headcount(m = effective()) {
  return data.roster.length - m.cut.size + m.sign.size + Object.values(m.draft).filter(Boolean).length;
}
function currentTeam(m = effective()) {
  return [
    ...data.roster.filter((p) => !m.cut.has(p.id)),
    ...data.freeAgents.filter((p) => m.sign.has(p.id)),
    ...Object.values(m.draft).map((id) => proById()[id]).filter(Boolean),
  ];
}

// ---------- team needs ----------
// Starters per position and what a typical team's starters rate going into a season (median and a weak 10th
// percentile, from every team-season in the game). Needs update as you make moves.
const NEEDS = {
  QB: { n: 1, mid: 86, low: 75, w: 1.5 }, RB: { n: 1, mid: 93, low: 85, w: 0.6 }, WR: { n: 3, mid: 86, low: 80, w: 1 },
  TE: { n: 1, mid: 92, low: 80, w: 0.7 }, OL: { n: 5, mid: 84, low: 76, w: 1 }, DL: { n: 4, mid: 86, low: 78, w: 1 },
  LB: { n: 3, mid: 89, low: 81, w: 0.8 }, CB: { n: 3, mid: 87, low: 79, w: 1 }, S: { n: 2, mid: 86, low: 78, w: 0.8 },
};
function teamNeeds() {
  const m = effective(), team = currentTeam(m), out = [];
  for (const [pos, b] of Object.entries(NEEDS)) {
    const rated = team.filter((p) => p.pos === pos).map((p) => p.ovr ?? 50).sort((a, b) => b - a);
    const short = Math.max(0, b.n - rated.length);
    const top = [...rated.slice(0, b.n), ...Array(short).fill(40)];
    const avg = top.reduce((s, x) => s + x, 0) / b.n;
    const lost = data.freeAgents.filter((p) => p.tag === "left" && p.pos === pos && (p.prevSnap || 0) >= 0.5 && !m.sign.has(p.id)).length;
    const score = ((b.mid - avg) / (b.mid - b.low)) * b.w + (lost ? 0.15 * lost : 0);
    if (score >= 0.5) out.push({ pos, score, avg: Math.round(avg), mid: b.mid, lost, short });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 4);
}
function renderNeeds() {
  const needs = teamNeeds();
  const items = needs.map((x) => {
    const level = x.score >= 1 ? `<span class="need big">Big need</span>` : `<span class="need mid">Need</span>`;
    const starters = NEEDS[x.pos].n === 1 ? `Starter rates ${x.avg}; a typical starter rates ${x.mid}.` : `Starters rate ${x.avg} on average; typical starters rate ${x.mid}.`;
    const extra = [x.short ? `${x.short} starting spot${x.short > 1 ? "s" : ""} empty` : "", x.lost ? `lost ${x.lost} regular${x.lost > 1 ? "s" : ""} from last season` : ""].filter(Boolean).join(", ");
    return `<li><strong>${x.pos}</strong>${level}${starters}${extra ? ` ${extra[0].toUpperCase() + extra.slice(1)}.` : ""}</li>`;
  }).join("");
  $("#needs").innerHTML = `<h3>Team needs</h3>${items ? `<ul class="needs">${items}</ul>` : `<p class="muted">No big holes on this roster. Look for upgrades where you can afford them.</p>`}`;
  return new Set(needs.map((x) => x.pos));
}

function labels() {
  const byGroup = {};
  for (const p of data.roster) (byGroup[p.pos] ||= []).push(p);
  for (const list of Object.values(byGroup)) list.sort((a, b) => b.prevSnap - a.prevSnap).forEach((p, i) => (p.label = `${p.pos}${i + 1}`));
}

function renderCap() {
  const pay = payroll(), space = data.cap - pay, over = space < -0.005;
  $("#payroll").textContent = money(pay);
  $("#space").textContent = (over ? "-" : "") + money(Math.abs(space));
  $("#space").classList.toggle("over", over);
  $("#count").textContent = headcount();
  const fill = $("#meter-fill");
  fill.style.width = Math.min(100, (pay / data.cap) * 100) + "%";
  fill.classList.toggle("over", over);
  $("#play").disabled = over;
  $("#play").title = over ? "Get under the cap first" : "";
  const n = gm === "quick" ? 0 : state.sign.size;
  $("#signed-n").textContent = n; $("#signed-n").classList.toggle("hidden", !n);
}

let needPos = new Set();
function filterChips() {
  const groups = new Set([...data.roster, ...data.freeAgents, ...data.draft.prospects].map((p) => p.pos));
  return GROUPS.filter((g) => g === "ALL" || groups.has(g))
    .map((g) => `<button class="chip ${g === filter ? "active" : ""} ${needPos.has(g) ? "need-pos" : ""}" data-f="${g}" ${needPos.has(g) ? 'title="Team need"' : ""}>${g === "ALL" ? "All" : g}</button>`).join("");
}
function renderFilters() {
  $("#filters").innerHTML = pane === "draft" ? "" : filterChips();
}
const visible = (p) => filter === "ALL" || p.pos === filter;
const sortPlayers = (a, b) => (ORDER[a.pos] ?? 99) - (ORDER[b.pos] ?? 99) || (b.ovr ?? 0) - (a.ovr ?? 0) || b.prevSnap - a.prevSnap || b.cost - a.cost;

function renderRoster() {
  const rows = data.roster.filter(visible).sort(sortPlayers).map((p) => {
    const cut = state.cut.has(p.id);
    return `<tr class="${cut ? "cut" : ""}">
      <td><span class="tag">${p.label}</span>${p.tag === "new" ? ` <span class="tag new">New</span>` : ""}</td>
      <td>${p.age ?? "?"}<span class="muted small"> · ${years(p)}</span></td>
      <td class="num">${rating(p)}</td>
      <td class="stats">${statText(p)}</td>
      <td class="num hide-sm">${p.prevGames} g · ${snap(p)}</td>
      <td class="num">${money(p.cost)}</td>
      <td class="num"><button class="act ${cut ? "on" : ""}" data-cut="${p.id}">${cut ? "Undo" : "Cut"}</button></td></tr>`;
  }).join("");
  $("#pane-roster").innerHTML = `<p class="note">This is the team as it really lined up after the offseason: the players it kept, plus the free agents it really signed (marked New). Keep it as is and you'll play out what really happened. Keeping a player costs what that player really earned this season. Cut anyone to free up cap.</p>
    <div class="scroll"><table><thead><tr><th>Player</th><th>Age</th><th class="num">Rating</th><th>Last season</th><th class="num hide-sm">Games · snaps</th><th class="num">Cap hit</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderFA() {
  const rows = data.freeAgents.filter(visible).sort((a, b) => (b.tag === "left") - (a.tag === "left") || b.cost - a.cost).map((p) => {
    const on = state.sign.has(p.id);
    return `<tr class="${on ? "signed" : ""}">
      <td><span class="tag">${p.pos}</span>${p.tag === "left" ? ` <span class="tag left">Left</span>` : ""}</td>
      <td>${p.age ?? "?"}<span class="muted small"> · ${years(p)}</span></td>
      <td class="num">${rating(p)}</td>
      <td class="stats">${statText(p)}</td>
      <td class="num hide-sm">${p.prevGames} g · ${snap(p)}</td>
      <td class="num">${money(p.cost)}</td>
      <td class="num"><button class="act ${on ? "on" : ""}" data-sign="${p.id}">${on ? "Signed" : p.tag === "left" ? "Bring back" : "Sign"}</button></td></tr>`;
  }).join("");
  $("#pane-fa").innerHTML = `<p class="note">Players marked Left were on this team last season and really played somewhere else this year. You can bring them back. Everyone else really changed teams this offseason. The price is the cap hit of the deal each player really signed.</p>
    <div class="scroll"><table><thead><tr><th>Pos</th><th>Age</th><th class="num">Rating</th><th>Last season</th><th class="num hide-sm">Games · snaps</th><th class="num">Cap hit</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderDraft() {
  const picks = data.draft.ourPicks;
  if (!picks.length) { $("#pane-draft").innerHTML = `<p class="note">This team had no picks in this draft.</p>`; return; }
  const taken = new Set(Object.values(state.draft));
  const pros = [...data.draft.prospects].sort((a, b) => a.pick - b.pick);
  const html = picks.map((pk) => {
    const mine = state.draft[pk];
    const opts = pros.filter((p) => p.pick >= pk && (!taken.has(p.id) || p.id === mine))
      .map((p) => `<option value="${p.id}" ${p.id === mine ? "selected" : ""}>Went #${p.pick} · ${p.pos} · projected ${p.ovr ?? "?"} · age ${p.age ?? "?"} · ${money(p.cost)}${data.draft.realPicks[pk] === p.id ? " · the real pick" : ""}</option>`).join("");
    return `<div class="pick-row"><div><strong>Pick ${pk}</strong><div class="muted small">Round ${roundOf(pk)}</div></div>
      <select data-pick="${pk}"><option value="">Trade it away (no player)</option>${opts}</select></div>`;
  }).join("");
  $("#pane-draft").innerHTML = `<p class="note">You hold this team's real picks. At each pick you can take anyone who was still on the board, meaning anyone the real draft took at that spot or later. Each starts on the player this team really took.</p>${html}`;
}
function renderQuick() {
  const { replaced } = quickCuts(qstate.sign);
  const used = qstate.sign.length;
  const moves = qstate.sign.map((id) => {
    const p = faById()[id], r = replaced[id];
    return `<div class="move"><div><span class="tag">${p.pos}</span> ${rating(p)} ${money(p.cost)}<div class="muted small">${r ? `Replaces your lowest-rated ${p.pos}, rated ${r.ovr ?? "-"} (${money(r.cost)})` : `Adds a ${p.pos}`}</div></div><button class="act on" data-qsign="${id}">Undo</button></div>`;
  }).join("");
  const first = data.draft.ourPicks[0];
  let pickHtml = `<p class="muted small">This team had no picks in this draft.</p>`;
  if (first != null) {
    const pros = [...data.draft.prospects].sort((a, b) => a.pick - b.pick).filter((p) => p.pick >= first).slice(0, 40);
    const opts = pros.map((p) => `<option value="${p.id}" ${p.id === qstate.first ? "selected" : ""}>Went #${p.pick} · ${p.pos} · projected ${p.ovr ?? "?"} · ${money(p.cost)}${data.draft.realPicks[first] === p.id ? " · the real pick" : ""}</option>`).join("");
    pickHtml = `<select data-qpick="${first}"><option value="" ${!qstate.first ? "selected" : ""}>Trade it away (no player)</option>${opts}</select>`;
  }
  const space = data.cap - payroll();
  const list = data.freeAgents.filter(visible).filter((p) => !qstate.sign.includes(p.id))
    .sort((a, b) => (b.ovr ?? 0) - (a.ovr ?? 0) || b.cost - a.cost).slice(0, 30).map((p) => {
      const trial = quickCuts([...qstate.sign, p.id]);
      const r = trial.replaced[p.id];
      const fits = payroll({ cut: trial.cut, sign: new Set([...qstate.sign, p.id]), draft: effective().draft }) <= data.cap + 0.005;
      const can = used < QUICK_MAX && fits;
      return `<tr><td><span class="tag">${p.pos}</span>${p.tag === "left" ? ` <span class="tag left">Left</span>` : ""}</td>
        <td>${p.age ?? "?"}</td><td class="num">${rating(p)}</td><td class="stats">${statText(p)}</td>
        <td class="num hide-sm">${r ? `${r.ovr ?? "-"}` : "-"}</td><td class="num">${money(p.cost)}</td>
        <td class="num"><button class="act" data-qsign="${p.id}" ${can ? "" : "disabled"} title="${used >= QUICK_MAX ? "You've used all 3 moves" : !fits ? "Not enough cap space" : ""}">${p.tag === "left" ? "Bring back" : "Sign"}</button></td></tr>`;
    }).join("");
  $("#quick").innerHTML = `<p class="note">Make up to ${QUICK_MAX} signings and choose your first pick. Each signing replaces the lowest-rated player at his position. Everything else stays as the real team had it. Cap space left: <strong>${money(Math.max(0, space))}</strong>.</p>
    <h3>Your moves (${used} of ${QUICK_MAX})</h3><div class="quick-moves">${moves || `<p class="muted small">No moves yet. Pick from the best free agents below.</p>`}</div>
    <h3>Your first pick${first != null ? ` (pick ${first})` : ""}</h3><div class="quick-pick">${pickHtml}</div>
    <h3>Best free agents</h3><div class="filters">${filterChips()}</div>
    <div class="scroll"><table><thead><tr><th>Pos</th><th>Age</th><th class="num">Rating</th><th>Last season</th><th class="num hide-sm">Replaces</th><th class="num">Cap hit</th><th></th></tr></thead><tbody>${list}</tbody></table></div>`;
}

const roundOf = (pk) => (pk <= 32 ? 1 : pk <= 64 ? 2 : pk <= 100 ? 3 : pk <= 138 ? 4 : pk <= 176 ? 5 : pk <= 215 ? 6 : 7);

function render() {
  needPos = renderNeeds();
  renderCap();
  document.querySelectorAll("[data-gm]").forEach((b) => b.classList.toggle("active", b.dataset.gm === gm));
  $("#mode-note").textContent = gm === "quick"
    ? "Quick GM: a few big moves, and the rest of the roster fills in as it really was. Ranked against other Quick GMs."
    : "Full GM: cut, sign and draft anyone you like. Ranked against other Full GMs.";
  $("#quick").classList.toggle("hidden", gm !== "quick");
  $("#full").classList.toggle("hidden", gm === "quick");
  if (gm === "quick") { renderQuick(); return; }
  renderFilters();
  for (const n of ["roster", "fa", "draft"]) $(`#pane-${n}`).classList.toggle("hidden", n !== pane);
  if (pane === "roster") renderRoster(); else if (pane === "fa") renderFA(); else renderDraft();
}

function countdown() {
  const end = new Date(data.nextResetAt).getTime();
  const tick = () => {
    const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
    $("#countdown").textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, "0")).join(":");
    if (s === 0) setTimeout(() => location.reload(), 1500);
  };
  tick(); setInterval(tick, 1000);
}

function luckLine(r) {
  const l = r.sim.featured.luck;
  if (l == null || Math.abs(l) < 2) return "";
  return l > 0 ? `<p class="muted">Health and breaks went your way in the featured season, worth about ${l.toFixed(1)} points a game.</p>`
    : `<p class="muted">Injuries and bad breaks cost you about ${Math.abs(l).toFixed(1)} points a game in the featured season.</p>`;
}

function renderResults(r) {
  $("#builder").classList.add("hidden");
  const f = r.sim.featured, real = r.team.real;
  const diff = r.sim.avgWins - (real.wins + real.ties / 2);
  const verdict = diff >= 0.5 ? `<span class="good">You beat the real ${r.team.season} team on paper.</span>`
    : diff <= -0.5 ? `<span class="bad">The real ${r.team.season} team did better.</span>` : "About the same as the real team.";
  const rk = r.ranking || {};
  const who = r.mode === "quick" ? "Quick GMs" : "Full GMs";
  let rankLine = rk.players > 1 && rk.betterThanPct != null
    ? `Better than ${rk.betterThanPct}% of today's ${rk.players} ${who}. Today's average: ${rk.averageWins} wins.`
    : `You're the first of today's ${who} to finish. Check back later to see how you rank.`;
  if (r.saved === false) rankLine = `We couldn't save this season on our side, so it won't count in today's rankings. Your result is below and stays on this device.`;
  const games = f.games.map((g) => `<div class="game ${g.res}"><strong>${g.res} ${g.ours}-${g.theirs}</strong> ${g.home ? "vs" : "at"} ${g.opp}<div class="real">Wk ${g.week} · really ${g.real.ours}-${g.real.theirs}</div></div>`).join("");
  const table = (title, list, showTeam = true) => !list.length ? "" : `<h3>${title}</h3><div class="scroll"><table><thead><tr><th>Player</th><th>Pos</th><th class="num">Cap hit</th>${showTeam ? "<th>Really played for</th>" : ""}<th>How the season went</th></tr></thead><tbody>${
    list.map((p) => `<tr><td>${p.name}${p.pick ? ` <span class="muted small">#${p.pick}</span>` : ""}</td><td>${p.pos}</td><td class="num">${money(p.cost)}</td>${showTeam ? `<td>${p.realTeam || "Nobody"}</td>` : ""}<td>${p.outcome}${p.realGames ? ` <span class="muted small">(${p.realGames} g)</span>` : ""}</td></tr>`).join("")}</tbody></table></div>`;

  $("#results").innerHTML = `
    <div class="card">
      <p class="verdict">${verdict}</p>
      <p class="muted">${rankLine}</p>
      <div class="score">
        <div class="box"><div class="muted small">Your season</div><div class="big">${rec(f)}</div><div class="muted small">The featured season, same bounces for everyone today</div></div>
        <div class="box"><div class="muted small">Your average over 1,000 seasons</div><div class="big">${r.sim.avgWins} wins</div><div class="muted small">Usually ${r.sim.low} to ${r.sim.high} wins</div></div>
        <div class="box"><div class="muted small">The real ${r.team.season} team</div><div class="big">${rec(real)}</div><div class="muted small">They ${real.playoffs}</div></div>
      </div>
      <p>You went ${rec(f)}. The ${r.similar.season} ${r.similar.name} went ${r.similar.record}${r.similar.coach ? ` under ${r.similar.coach}` : ""} and ${r.similar.playoffs}.</p>
      ${luckLine(r)}
      <p class="muted small">Payroll ${money(r.payroll)} of ${money(r.cap)}. Your changes were worth ${r.pointsPerGame >= 0 ? "+" : ""}${r.pointsPerGame} points a game ${r.model === 1 ? "against the real roster" : "compared with what the real team did"}.</p>
    </div>
    <div class="card"><h2>Your featured season</h2><div class="games">${games}</div></div>
    <div class="card"><h2>The reveal</h2>
      ${table("Who you signed", r.reveal.signed)}
      ${table("Who you drafted", r.reveal.drafted)}
      ${table("Who you cut", r.reveal.cut)}
      ${table("Who you kept", r.reveal.kept)}
    </div>
    <div class="card center"><p>Come back after midnight Eastern for a new team.</p><p class="muted small">Sign up to keep your results is coming soon.</p></div>`;
  $("#results").classList.remove("hidden");
}

async function play() {
  const payload = gm === "quick"
    ? { mode: "quick", sign: qstate.sign, draft: data.draft.ourPicks.length ? { [data.draft.ourPicks[0]]: qstate.first || "" } : {} }
    : { cut: [...state.cut], sign: [...state.sign], draft: state.draft };
  const res = await fetch("/api/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  let body = {};
  try { body = await res.json(); } catch {}
  if (!res.ok || !body.result) { alert(body.error || "That didn't work. Try again in a minute."); return; }
  localStorage.removeItem(key());
  if (body.result.saved === false) localStorage.setItem(`${key()}-result`, JSON.stringify(body.result));
  renderResults(body.result);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function wire() {
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.cut) { state.cut.has(t.dataset.cut) ? state.cut.delete(t.dataset.cut) : state.cut.add(t.dataset.cut); save(); render(); }
    else if (t.dataset.sign) { state.sign.has(t.dataset.sign) ? state.sign.delete(t.dataset.sign) : state.sign.add(t.dataset.sign); save(); render(); }
    else if (t.dataset.qsign) {
      const id = t.dataset.qsign, i = qstate.sign.indexOf(id);
      if (i >= 0) qstate.sign.splice(i, 1); else if (qstate.sign.length < QUICK_MAX) qstate.sign.push(id);
      save(); render();
    }
    else if (t.dataset.gm) { gm = t.dataset.gm; save(); render(); }
    else if (t.dataset.f) { filter = t.dataset.f; render(); }
    else if (t.dataset.pane) { pane = t.dataset.pane; document.querySelectorAll(".subtab").forEach((b) => b.classList.toggle("active", b === t)); render(); }
    else if (t.dataset.mode) {
      document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b === t));
      $("#daily").classList.toggle("hidden", t.dataset.mode !== "daily");
      $("#build-mode").classList.toggle("hidden", t.dataset.mode !== "build");
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.dataset.pick) { state.draft[e.target.dataset.pick] = e.target.value || null; save(); render(); }
    if (e.target.dataset.qpick) { qstate.first = e.target.value || null; save(); render(); }
  });
  $("#play").addEventListener("click", () => $("#confirm").showModal());
  $("#confirm").addEventListener("close", () => { if ($("#confirm").returnValue === "ok") play(); });
  $("#signin").addEventListener("click", () => alert("Accounts are coming soon. For now you can play without one."));
}

async function main() {
  wire();
  try {
    const res = await fetch("/api/today");
    if (!res.ok) throw new Error();
    data = await res.json();
  } catch {
    $("#loading").classList.add("hidden");
    $("#error").textContent = "Today's team didn't load. Try refreshing in a minute.";
    $("#error").classList.remove("hidden");
    return;
  }
  $("#loading").classList.add("hidden");
  $("#daily").classList.remove("hidden");
  $("#day").textContent = new Date(data.day + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  $("#team-name").textContent = `${data.team.season} ${data.team.name}`;
  $("#team-real").textContent = `The real team went ${rec(data.team.real)} and ${data.team.real.playoffs}. Can you do better?`;
  countdown();
  if (data.result) { renderResults(data.result); return; }
  const unsaved = JSON.parse(localStorage.getItem(`${key()}-result`) || "null");
  if (unsaved) { renderResults(unsaved); return; }
  labels(); restore(); render();
}
main();
