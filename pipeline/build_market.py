"""Builds the league-wide player market for the daily challenge, one file per season.

Usage: python3 -I build_market.py <raw_dir> <out_dir> [first_year last_year]
Writes <out_dir>/<year>/market.json next to the scenario files that build_all.py writes.
Reuses build_all.py's helpers (values, stat lines, history, cap and pick pricing) so the numbers match the classic game.

market.json:
  fa     veterans who changed teams that offseason, league-wide (the free-agent board), with an estimated cap hit
  trade  good veterans on teams coming off a losing season who could be had in a trade, priced in draft picks
         (contenders don't sell, and young players still on rookie deals aren't for sale)
  dl     the deadline board: real mid-season movers plus good players on teams losing at the deadline
  ovr    the 40-99 rating going into the season for every player above and every draft prospect
"""
import sys, os, json, math
import pandas as pd
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RAW, OUT = sys.argv[1], sys.argv[2]
FIRST, LAST = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (2016, 2025)

# Reuse build_all.py's setup and helpers without running its per-year loop.
src = open(os.path.join(HERE, 'build_all.py')).read()
head, rest = src.split('\nos.makedirs(OUT, exist_ok=True)\n', 1)
helpers = rest.split('\nfor y in YEARS:\n', 1)[0]
helpers = '\n'.join(l for l in helpers.splitlines() if not l.startswith(('index =', 'prev_w =', 'prev2_lines =')))
ns = {'__name__': 'build_all_helpers'}
sys.argv = [sys.argv[0], RAW, OUT]
exec(compile(head + '\n' + helpers, 'build_all.py', 'exec'), ns)
g_ = ns
load_week, roster, season_lines, value, vtotal, line, age_at, hist = (g_[k] for k in ('load_week', 'roster', 'season_lines', 'value', 'vtotal', 'line', 'age_at', 'hist'))
est_cost, pick_round_for, CAPPCT, COACH, DEADLINE_WEEK, prev_rec, games = (g_[k] for k in ('est_cost', 'pick_round_for', 'CAPPCT', 'COACH', 'DEADLINE_WEEK', 'prev_rec', 'games'))

RATINGS = os.path.join(HERE, '..', 'daily-challenge', 'ratings')
FA_N = {'QB': 6, 'RB': 10, 'WR': 14, 'TE': 8, 'DL': 14, 'LB': 10, 'DB': 14}
NOTABLE = lambda fr: fr.tgt >= 15 or fr.car >= 40 or fr.dsk >= 1.5 or fr.att >= 100 or (fr.dtkl + fr.dast) >= 25 or (fr.dint + fr.dpd) >= 4

# real cap hits where the daily challenge data has them (nflverse contracts), else the classic estimate
import sqlite3
SEED_COST = {}
_seed = os.path.join(HERE, '..', 'daily-challenge', 'data', 'seed.sql')
if os.path.exists(_seed):
    _db = sqlite3.connect(':memory:')
    _db.executescript(open(os.path.join(HERE, '..', 'daily-challenge', 'schema.sql')).read())
    _db.executescript(open(_seed).read())
    for season, gsis, cost in _db.execute('SELECT season, gsis, MAX(cost) FROM challenge_players WHERE cost IS NOT NULL GROUP BY season, gsis'):
        SEED_COST[(season, gsis)] = cost

prev_w = load_week(FIRST - 1)
for y in range(FIRST, LAST + 1):
    w = load_week(y)
    L = season_lines(w)
    P1 = season_lines(prev_w)
    rost = roster(y)
    exp_of = rost.years_exp if 'years_exp' in rost.columns else None
    val_real = {pid: value(r) for pid, r in L.iterrows()}
    val_prev = {pid: value(r) for pid, r in P1.iterrows()}
    D = DEADLINE_WEEK[y]

    def cand(pid, extra=None):
        r = L.loc[pid] if pid in L.index else None
        pr = P1.loc[pid] if pid in P1.index else None
        grp = (r.grp if r is not None else pr.grp)
        prev_team = pr.team_last if pr is not None else None
        c = {'prev_coach': COACH.get((y - 1, prev_team)) if prev_team else None, 'prev_pos': pr.pos if pr is not None else None,
             'ypa': round(float(pr.pyds / pr.att), 2) if pr is not None and pr.att >= 100 else None,
             'rush_g': round(float(pr.ruyds / pr.g), 1) if pr is not None and pr.g else None,
             'id': pid, 'name': (r['name'] if r is not None else pr['name']), 'grp': grp, 'pos': (r.pos if r is not None else pr.pos),
             'age': age_at(rost, pid, y), 'hist': hist(pid, grp, y), 'paper': val_prev.get(pid), 'real': val_real.get(pid),
             'yline': line(r), 'yteam': r.team if r is not None else None}
        if extra: c.update(extra)
        return c

    def cost_of(pid, grp, tot, pool):
        c = SEED_COST.get((y, pid))
        return round(c, 1) if c else est_cost(grp, tot, pool, y)

    def price(lst):
        """draft-pick price: rank within the board by value, then older players cost less"""
        n = max(1, len(lst))
        by_val = {id(c): i / n for i, c in enumerate(sorted(lst, key=lambda c: -c['_tot']))}
        by_pay = {id(c): i / n for i, c in enumerate(sorted(lst, key=lambda c: -(c.get('cost') or 0)))}   # what his team pays him says how it values him
        for c in lst:
            q = .5 * by_val[id(c)] + .5 * by_pay[id(c)]
            rnd = 1 if q < .2 else 2 if q < .45 else 3 if q < .7 else 4 if q < .88 else 5
            a = c.get('age') or 27
            if a >= 33: rnd += 2
            elif a >= 30: rnd += 1
            elif a <= 25 and rnd > 1: rnd -= 1
            if c['grp'] == 'QB': rnd = max(1, rnd - 1)
            c['round'] = min(7, rnd)
        for c in lst: c.pop('_tot', None)

    def exp(pid):
        try:
            e = exp_of.get(pid) if exp_of is not None else None
            return None if e is None or pd.isna(e) else int(e)
        except Exception:
            return None

    # ---- free agents: veterans who changed teams this offseason ----
    movers = []
    for pid, r in L.iterrows():
        if pid not in P1.index: continue
        pr = P1.loc[pid]
        if pr.team_last == r.team_first or r.grp not in CAPPCT: continue
        movers.append({'id': pid, 'grp': r.grp, 'from': pr.team_last, 'to': r.team_first, 'ptot': vtotal(val_prev.get(pid)) * pr.g, 'pg': int(pr.g)})
    pools = {gname: [m['ptot'] for m in movers if m['grp'] == gname] for gname in CAPPCT}
    fa = []
    for gname, n in FA_N.items():
        sub = sorted([m for m in movers if m['grp'] == gname and m['pg'] >= 4], key=lambda m: -m['ptot'])[:n]
        for m in sub:
            fa.append(cand(m['id'], {'from': m['from'], 'went': m['to'], 'cost': cost_of(m['id'], gname, m['ptot'], pools[gname]), 'how': 'fa'}))

    # ---- offseason trade targets: good veterans on teams coming off a losing season ----
    sellers = {t for (yy, t), x in prev_rec.items() if yy == y - 1 and (x['w'] + x['t'] * .5) / max(1, x['w'] + x['l'] + x['t']) < .45}
    all_prev = [vtotal(val_prev.get(pid)) * pr.g for pid, pr in P1.iterrows() if pr.grp in CAPPCT]
    cut = np.percentile(all_prev, 84)
    mover_ids = {m['id'] for m in movers}
    trade = []
    for t in sorted(sellers):
        rows = []
        for pid, pr in P1[P1.team_last == t].iterrows():
            if pr.grp not in CAPPCT or pid not in L.index or pid in mover_ids: continue   # stayed and played that season
            e = exp(pid)
            if e is not None and e <= 2: continue                                           # still on a rookie deal
            a = age_at(rost, pid, y)
            if a is not None and a < (30 if pr.grp == 'QB' else 27): continue               # rebuilding teams keep their young core
            tot = vtotal(val_prev.get(pid)) * pr.g
            if tot < cut: continue
            rows.append((pid, tot, pr))
        rows.sort(key=lambda x: -x[1])
        for pid, tot, pr in rows[:5]:
            trade.append(cand(pid, {'from': t, 'went': t, 'cost': cost_of(pid, pr.grp, tot, pools.get(pr.grp) or all_prev), 'how': 'trade',
                                    'seller': prev_rec.get((y - 1, t)), '_tot': tot}))
    price(trade)

    # ---- deadline board: real movers plus good players on teams losing at the deadline ----
    wk = w.sort_values('week')
    tfirst = wk.groupby('player_id').team.first(); tlast = wk.groupby('player_id').team.last()
    switch_wk = {}
    for pid in tfirst.index[tfirst != tlast]:
        pw = wk[wk.player_id == pid]
        sw = int(pw[pw.team == tlast[pid]].week.min())
        if 4 <= sw <= D + 2: switch_wk[pid] = sw
    dl_movers = list(switch_wk)
    on_first = wk[wk.apply(lambda r: r.player_id in switch_wk and r.team == tfirst[r.player_id], axis=1)] if switch_wk else wk.iloc[0:0]
    first_half = pd.concat([season_lines(wk[(wk.week <= D) & ~wk.player_id.isin(dl_movers)]), season_lines(on_first) if len(on_first) else season_lines(wk.iloc[0:0])])
    on_second = wk[(wk.week > D) | wk.apply(lambda r: r.player_id in switch_wk and r.team == tlast[r.player_id], axis=1)]
    second_half = season_lines(on_second[~(on_second.player_id.isin(dl_movers) & (on_second.team != on_second.player_id.map(tlast)))])
    reg = games[(games.season == y) & (games.game_type == 'REG')]
    mid = {}
    for r in reg[reg.week <= D].itertuples():
        for t, f, a in ((r.home_team, r.home_score, r.away_score), (r.away_team, r.away_score, r.home_score)):
            x = mid.setdefault(t, [0, 0, 0]); x[0 if f > a else 1 if f < a else 2] += 1
    losing = {t for t, (ww, ll, tt) in mid.items() if (ww + tt * .5) / max(1, ww + ll + tt) <= .4}
    sh_pool = [vtotal(value(r)) * r.g for _, r in first_half.iterrows() if r.grp in CAPPCT]
    dcut = np.percentile(sh_pool, 85)
    dlc = []
    for pid in dl_movers:
        if pid not in first_half.index: continue
        fr = first_half.loc[pid]
        if fr.grp in CAPPCT and NOTABLE(fr): dlc.append((pid, vtotal(value(fr)) * fr.g, 'real'))
    for t in losing:
        for pid, fr in first_half[first_half.team == t].iterrows():
            if pid in switch_wk or fr.grp not in CAPPCT or fr.grp == 'QB': continue
            e = exp(pid)
            if e is not None and e <= 2: continue
            a = age_at(rost, pid, y)
            if a is not None and a < 26: continue
            tot = vtotal(value(fr)) * fr.g
            if tot > dcut: dlc.append((pid, tot, 'shopped'))
    dlc.sort(key=lambda x: (x[2] != 'real', -x[1]))
    seen, dl = set(), []
    for pid, tot, k in dlc:
        if pid in seen: continue
        seen.add(pid)
        fr = first_half.loc[pid]; sr = second_half.loc[pid] if pid in second_half.index else None
        frm = tfirst[pid] if k == 'real' else fr.team
        dl.append(cand(pid, {'cur_coach': COACH.get((y, frm)), 'kind': k, 'from': frm, 'went': tlast[pid] if k == 'real' else fr.team,
                             '_tot': tot, 'cost': cost_of(pid, fr.grp, tot, pools.get(fr.grp) or sh_pool), 'first': line(fr), 'second': line(sr), 'paper_dl': value(fr),
                             'real_dl': value(sr) if sr is not None else None, 'second_g': int(sr.g) if sr is not None else 0,
                             'seller': {'w': mid.get(frm, [0, 0, 0])[0], 'l': mid.get(frm, [0, 0, 0])[1], 't': mid.get(frm, [0, 0, 0])[2]}}))
        if len(dl) >= 60: break
    price(dl)

    # ---- ratings going in (40-99), for the cards ----
    ovr, costs = {}, {}
    rp = os.path.join(RATINGS, f'{y}.json')
    if os.path.exists(rp):
        rt = json.load(open(rp))
        ids = {c['id'] for c in fa + trade + dl}
        for f in os.listdir(os.path.join(OUT, str(y))):
            if f.endswith('.json') and f not in ('season.json', 'market.json'):
                tm = json.load(open(os.path.join(OUT, str(y), f)))
                ids |= {k['id'] for k in tm.get('keys', [])}
                if tm.get('draft'): ids |= {c['id'] for c in tm['draft']['cands']}
                for s in tm.get('slots', []): ids |= {c['id'] for c in s['cands']}
        ovr = {i: rt[i][1] for i in ids if i in rt and rt[i][1] is not None}
        costs = {i: round(SEED_COST[(y, i)], 1) for i in ids if (y, i) in SEED_COST}

    out = {'year': y, 'sellers': sorted(sellers), 'losing_at_deadline': sorted(losing), 'fa': fa, 'trade': trade, 'dl': dl, 'ovr': ovr, 'cost': costs}
    json.dump(out, open(f'{OUT}/{y}/market.json', 'w'), separators=(',', ':'), default=lambda o: o.item() if hasattr(o, 'item') else str(o))
    print(y, 'fa', len(fa), 'trade', len(trade), 'from', len(sellers), 'sellers', 'deadline', len(dl), 'ovr', len(ovr), flush=True)
    prev_w = w
