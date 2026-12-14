"""Builds every team-season scenario for 2011-2025 from nflverse files.

Usage: python3 -I build_all.py <raw_dir> <out_dir>
Writes <out_dir>/<year>/season.json and <out_dir>/<year>/<TEAM>.json, plus <out_dir>/index.json.
All choices are generated from data:
  - offseason slots: the team's most important real veteran additions, each with alternatives
    at the same position who also changed teams that offseason
  - draft: players taken near the team's real first pick
  - deadline: real mid-season movers league-wide plus good players on losing teams
Values are EPA-per-play adjustments the game engine adds to team units ("paper" = known before, "real" = what happened).
"""
import sys, os, json, math
import pandas as pd
import numpy as np

RAW, OUT = sys.argv[1], sys.argv[2]
YEARS = list(range(2011, 2026))
FIX = {'OAK': 'LV', 'SD': 'LAC', 'STL': 'LA'}
CAP = {2011: 120.0, 2012: 120.6, 2013: 123.0, 2014: 133.0, 2015: 143.28, 2016: 155.27, 2017: 167.0, 2018: 177.2, 2019: 188.2,
       2020: 198.2, 2021: 182.5, 2022: 208.2, 2023: 224.8, 2024: 255.4, 2025: 279.2}
DEADLINE_WEEK = {2011: 7, 2012: 8, 2013: 8, 2014: 8, 2015: 8, 2016: 8, 2017: 8, 2018: 8, 2019: 8, 2020: 8, 2021: 8, 2022: 8, 2023: 8, 2024: 9, 2025: 9}
GROUP = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'HB': 'RB', 'WR': 'WR', 'TE': 'TE',
         'DE': 'DL', 'DT': 'DL', 'NT': 'DL', 'DL': 'DL', 'OLB': 'LB', 'ILB': 'LB', 'MLB': 'LB', 'LB': 'LB',
         'CB': 'DB', 'S': 'DB', 'SS': 'DB', 'FS': 'DB', 'SAF': 'DB', 'DB': 'DB'}
REP = {'qb': -0.12, 'ru': -0.12, 're_wr': -0.08, 're_te': -0.05, 're_rb': -0.10, 'sk': 0.15, 'cov': 0.35, 'tkl': 4.0}
# share of cap by position for an elite player (est. cap hit = lo + (hi-lo) * value percentile^1.6)
CAPPCT = {'QB': (0.006, 0.20), 'RB': (0.004, 0.07), 'WR': (0.004, 0.12), 'TE': (0.004, 0.08), 'DL': (0.004, 0.13), 'LB': (0.004, 0.09), 'DB': (0.004, 0.10)}

games = pd.read_csv(f'{RAW}/games.csv')
prev_rec = {}
for r in games[(games.game_type == 'REG')].itertuples():
    for t, f, a in ((FIX.get(r.home_team, r.home_team), r.home_score, r.away_score), (FIX.get(r.away_team, r.away_team), r.away_score, r.home_score)):
        if pd.isna(f): continue
        x = prev_rec.setdefault((int(r.season), t), {'w': 0, 'l': 0, 't': 0, 'pf': 0, 'pa': 0}); x['pf'] += int(f); x['pa'] += int(a)
        x['w' if f > a else 'l' if f < a else 't'] += 1
COACH = {}
for r in games.sort_values(['season', 'week']).itertuples():
    for t, c in ((FIX.get(r.home_team, r.home_team), r.home_coach), (FIX.get(r.away_team, r.away_team), r.away_coach)):
        COACH.setdefault((int(r.season), t), c)
games = games[games.season.isin([y for y in YEARS])].copy()
for c in ('home_team', 'away_team'):
    games[c] = games[c].replace(FIX)
draft = pd.read_csv(f'{RAW}/draft_picks.csv', low_memory=False)
DFIX = {**FIX, 'GNB': 'GB', 'KAN': 'KC', 'LAR': 'LA', 'LVR': 'LV', 'NOR': 'NO', 'NWE': 'NE', 'SDG': 'LAC', 'SFO': 'SF', 'TAM': 'TB'}
draft['team'] = draft['team'].replace(DFIX)
comb = pd.read_csv(f'{RAW}/combine.csv')

def load_week(y):
    w = pd.read_csv(f'{RAW}/stats_player_week_{y}.csv', low_memory=False)
    w = w[w.season_type == 'REG'].copy()
    for c in ('team', 'opponent_team'):
        w[c] = w[c].replace(FIX)
    num = w.select_dtypes('number').columns
    w[num] = w[num].fillna(0)
    w = w.copy(); w['grp'] = w.position.map(GROUP).fillna('X')
    return w

def roster(y):
    r = pd.read_csv(f'{RAW}/roster_{y}.csv', low_memory=False)
    r['team'] = r['team'].replace(FIX)
    return r.drop_duplicates('gsis_id').set_index('gsis_id')

def ordinal(n):
    return f"{n}{'th' if 11 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"

def shrink(v, n, prior, k):
    return prior if v is None or (isinstance(v, float) and math.isnan(v)) else (v * n + prior * k) / (n + k)

def r3(x):
    return None if x is None else round(float(x), 4)

def season_lines(w):
    """per player-season totals from weekly rows"""
    a = w.groupby('player_id').agg(
        name=('player_display_name', 'last'), pos=('position', 'last'), grp=('grp', 'last'),
        g=('week', 'nunique'), att=('attempts', 'sum'), cmp=('completions', 'sum'), pyds=('passing_yards', 'sum'), ptd=('passing_tds', 'sum'),
        pint=('passing_interceptions', 'sum'), sk=('sacks_suffered', 'sum'), pepa=('passing_epa', 'sum'),
        car=('carries', 'sum'), ruyds=('rushing_yards', 'sum'), rutd=('rushing_tds', 'sum'), ruepa=('rushing_epa', 'sum'),
        tgt=('targets', 'sum'), rec=('receptions', 'sum'), reyds=('receiving_yards', 'sum'), retd=('receiving_tds', 'sum'), reepa=('receiving_epa', 'sum'),
        dsk=('def_sacks', 'sum'), dqbh=('def_qb_hits', 'sum'), dint=('def_interceptions', 'sum'), dpd=('def_pass_defended', 'sum'),
        dtkl=('def_tackles_solo', 'sum'), dast=('def_tackle_assists', 'sum'), dtfl=('def_tackles_for_loss', 'sum'), dff=('def_fumbles_forced', 'sum'))
    first = w.sort_values('week').groupby('player_id').team.first()
    last = w.sort_values('week').groupby('player_id').team.last()
    main = w.groupby(['player_id', 'team']).size().reset_index().sort_values(0).groupby('player_id').team.last()
    a['team_first'], a['team_last'], a['team'] = first, last, main
    return a

def value(r, games_ctx=None):
    """per-game unit adjustments vs replacement for one player-season line (a Series from season_lines)"""
    if r is None or r.g == 0:
        return None
    g = max(1, r.g)
    v = {'pass': 0.0, 'run': 0.0, 'dpass': 0.0, 'drun': 0.0, 'sack': 0.0}
    grp = r.grp
    if grp == 'QB' and r.att >= 30:
        db = r.att + r.sk
        e = shrink(r.pepa / db, db, REP['qb'], 120)
        v['pass'] = 0.85 * (e - REP['qb']) * min(1, db / g / 32)
    if grp in ('RB', 'WR', 'TE') or (grp != 'QB' and r.tgt > 10):
        if r.car >= 10:
            e = shrink(r.ruepa / r.car, r.car, REP['ru'], 60)
            v['run'] += 0.8 * min(0.75, r.car / g / 26) * (e - REP['ru'])
        if r.tgt >= 5:
            rep = REP['re_te'] if grp == 'TE' else REP['re_rb'] if grp == 'RB' else REP['re_wr']
            e = shrink(r.reepa / r.tgt, r.tgt, rep, 30)
            v['pass'] += 0.5 * min(0.35, r.tgt / g / 33) * (e - rep)
    if grp in ('DL', 'LB', 'DB'):
        s = r.dsk / g
        if r.dsk > 0 or grp == 'DL':
            v['dpass'] -= 0.03 * (s - REP['sk'])
            v['sack'] += 0.028 * (s - REP['sk'])
        if grp in ('DB', 'LB'):
            cov = (r.dint * 2 + r.dpd) / g
            v['dpass'] -= 0.02 * (cov - REP['cov'])
        if grp in ('LB', 'DL'):
            v['drun'] -= 0.002 * ((r.dtkl + r.dast) / g - REP['tkl'])
    return {k: round(x, 4) for k, x in v.items()}

def vtotal(v):
    return 0 if not v else v['pass'] + v['run'] - v['dpass'] - v['drun'] + v['sack'] * 0.5

def line(r):
    """compact display line"""
    if r is None:
        return None
    grp = r.grp
    if grp == 'QB':
        rtg = None
        if r.att:
            cl = lambda x: max(0, min(2.375, x))
            rtg = round((cl((r.cmp / r.att - .3) * 5) + cl((r.pyds / r.att - 3) * .25) + cl(r.ptd / r.att * 20) + cl(2.375 - r.pint / r.att * 25)) / 6 * 100, 1)
        return {'g': int(r.g), 'cmp': int(r.cmp), 'att': int(r.att), 'yds': int(r.pyds), 'td': int(r.ptd), 'int': int(r.pint), 'rtg': rtg}
    if grp in ('RB', 'WR', 'TE'):
        return {'g': int(r.g), 'car': int(r.car), 'ruyds': int(r.ruyds), 'rutd': int(r.rutd), 'rec': int(r.rec), 'reyds': int(r.reyds), 'retd': int(r.retd)}
    return {'g': int(r.g), 'tkl': int(r.dtkl + r.dast), 'sk': float(r.dsk), 'qbh': int(r.dqbh), 'int': int(r.dint), 'pd': int(r.dpd), 'tfl': int(r.dtfl)}

def age_at(rost, pid, y):
    try:
        b = rost.loc[pid].birth_date
        return int((pd.Timestamp(f'{y}-09-01') - pd.Timestamp(b)).days // 365.25)
    except Exception:
        return None

def team_units(w):
    """team offense/defense EPA from player weekly rows"""
    out = {}
    for t, o in w.groupby('team'):
        d = w[w.opponent_team == t]
        db_o = o.attempts.sum() + o.sacks_suffered.sum(); db_d = d.attempts.sum() + d.sacks_suffered.sum()
        car_o = o[o.grp != 'QB'].carries.sum(); car_d = d[d.grp != 'QB'].carries.sum()
        out[t] = {'off_pass': round(o.passing_epa.sum() / db_o, 4), 'off_run': round(o[o.grp != 'QB'].rushing_epa.sum() / car_o, 4),
                  'def_pass': round(d.passing_epa.sum() / db_d, 4), 'def_run': round(d[d.grp != 'QB'].rushing_epa.sum() / car_d, 4),
                  'pass_rate': round(db_o / (db_o + o.carries.sum()), 3),
                  'sack_off': round(o.sacks_suffered.sum() / db_o, 4), 'sack_def': round(d.sacks_suffered.sum() / db_d, 4),
                  'car_g': round(car_o / o.week.nunique(), 1), 'tgt_g': round(o.targets.sum() / o.week.nunique(), 1)}
    return out

def names_for(w):
    lines = season_lines(w)
    out = {}
    for t, tw in w.groupby('team'):
        g = tw.groupby(['player_id']).agg(n=('player_display_name', 'last'), grp=('grp', 'last'), games=('week', 'nunique'), att=('attempts', 'sum'),
                                          car=('carries', 'sum'), tgt=('targets', 'sum'), sk=('def_sacks', 'sum'), cov=('def_pass_defended', 'sum'), ints=('def_interceptions', 'sum')).reset_index()
        top = lambda df, col, n: [{'id': r.player_id, 'n': r.n, 'v': round(float(r[col]), 1), 'g': int(r.games)} for _, r in df.sort_values(col, ascending=False).head(n).iterrows() if r[col] > 0]
        out[t] = {'qb': top(g[g.grp == 'QB'], 'att', 2), 'rb': top(g[g.grp == 'RB'], 'car', 3), 'rec': top(g[g.grp.isin(['WR', 'TE', 'RB'])], 'tgt', 6),
                  'rush': top(g, 'sk', 5), 'cover': [{'id': r.player_id, 'n': r.n} for _, r in g.assign(c=g['ints'] * 3 + g['cov']).sort_values('c', ascending=False).head(4).iterrows()]}
    return out

def est_cost(grp, tot, pool, y):
    lo, hi = CAPPCT.get(grp, (0.004, 0.08))
    vals = sorted(pool) or [0]
    p = sum(1 for x in vals if x <= tot) / len(vals)
    return round(CAP[y] * (lo + (hi - lo) * p ** 1.6), 1)

def pick_round_for(tot, pool):
    vals = sorted(pool) or [0]
    p = sum(1 for x in vals if x <= tot) / len(vals)
    return 1 if p > .93 else 2 if p > .82 else 3 if p > .65 else 4 if p > .45 else 5 if p > .25 else 6

os.makedirs(OUT, exist_ok=True)
index = {'years': {}}
prev_w = load_week(2010)
prev2_lines = season_lines(load_week(2009)) if os.path.exists(f'{RAW}/stats_player_week_2009.csv') else None
reg_cache = {}
def reg_lines(y):
    """season lines from regular-season files (for history before 2010)"""
    if y not in reg_cache:
        p = f'{RAW}/stats_player_reg_{y}.csv'
        if not os.path.exists(p):
            reg_cache[y] = None
        else:
            r = pd.read_csv(p, low_memory=False).fillna(0)
            r['grp'] = r.position.map(GROUP).fillna('X')
            reg_cache[y] = r.set_index('player_id')
    return reg_cache[y]

def hist(pid, grp, y):
    """display lines for the three seasons before y"""
    out = []
    for yy in range(y - 3, y):
        r = reg_lines(yy)
        if r is None or pid not in r.index:
            out.append({'yr': yy, 'dnp': True}); continue
        s = r.loc[pid]
        if isinstance(s, pd.DataFrame): s = s.iloc[0]
        if grp == 'QB':
            att = s.attempts; cl = lambda x: max(0, min(2.375, x))
            rtg = round((cl((s.completions / att - .3) * 5) + cl((s.passing_yards / att - 3) * .25) + cl(s.passing_tds / att * 20) + cl(2.375 - s.passing_interceptions / att * 25)) / 6 * 100, 1) if att else None
            out.append({'yr': yy, 'team': FIX.get(s.recent_team, s.recent_team), 'g': int(s.games), 'yds': int(s.passing_yards), 'td': int(s.passing_tds), 'int': int(s.passing_interceptions), 'rtg': rtg})
        elif grp in ('RB', 'WR', 'TE'):
            out.append({'yr': yy, 'team': FIX.get(s.recent_team, s.recent_team), 'g': int(s.games), 'car': int(s.carries), 'ruyds': int(s.rushing_yards), 'rec': int(s.receptions), 'reyds': int(s.receiving_yards), 'td': int(s.rushing_tds + s.receiving_tds)})
        else:
            out.append({'yr': yy, 'team': FIX.get(s.recent_team, s.recent_team), 'g': int(s.games), 'tkl': int(s.def_tackles_solo + s.def_tackle_assists), 'sk': float(s.def_sacks), 'int': int(s.def_interceptions), 'pd': int(s.def_pass_defended)})
    return out

for y in YEARS:
    w = load_week(y)
    L = season_lines(w)
    P1 = season_lines(prev_w)                    # last season
    rost = roster(y)
    units = team_units(w)
    nm = names_for(w)
    lp = w.passing_epa.sum() / (w.attempts.sum() + w.sacks_suffered.sum()); lr = w[w.grp != 'QB'].rushing_epa.sum() / w[w.grp != 'QB'].carries.sum()
    g = games[games.season == y]
    reg = g[g.game_type == 'REG']
    gl = [[int(r.week), r.game_type, r.home_team, r.away_team, int(r.home_score) if not pd.isna(r.home_score) else None, int(r.away_score) if not pd.isna(r.away_score) else None, r.location == 'Neutral'] for r in g.itertuples()]
    rec = {}
    for r in reg.itertuples():
        for t, f, a in ((r.home_team, r.home_score, r.away_score), (r.away_team, r.away_score, r.home_score)):
            x = rec.setdefault(t, {'w': 0, 'l': 0, 't': 0, 'pf': 0, 'pa': 0}); x['pf'] += int(f); x['pa'] += int(a)
            x['w' if f > a else 'l' if f < a else 't'] += 1
    for t in units:
        units[t].update(rec.get(t, {}))
    D = DEADLINE_WEEK[y]
    # paper / real values for every player this season
    val_real = {pid: value(r) for pid, r in L.iterrows()}
    val_prev = {pid: value(r) for pid, r in P1.iterrows()}
    def paper_val(pid):
        return val_prev.get(pid)
    # offseason movers: on a different team than last season
    movers = []
    for pid, r in L.iterrows():
        if pid not in P1.index: continue
        pr = P1.loc[pid]
        if pr.team_last == r.team_first: continue
        pv = val_prev.get(pid); rv = val_real.get(pid)
        starter_qb = r.grp == 'QB' and (r.att >= 200 or pr.att >= 250)
        imp = abs(vtotal(rv)) * r.g + max(0, vtotal(pv) * pr.g) + (40 if starter_qb else 0) + (r.g * 0.05 if r.grp != 'QB' else 0)
        movers.append({'id': pid, 'grp': r.grp, 'from': pr.team_last, 'to': r.team_first, 'ptot': vtotal(pv) * pr.g, 'imp': imp, 'name': r['name']})
    mv = pd.DataFrame(movers)
    pools = {gname: [m['ptot'] for m in movers if m['grp'] == gname] for gname in CAPPCT}
    # deadline movers (real): team changes between the first half and the rest of the season
    wk = w.sort_values('week')
    tfirst = wk.groupby('player_id').team.first(); tlast = wk.groupby('player_id').team.last()
    switch_wk = {}
    for pid in tfirst.index[tfirst != tlast]:
        pw = wk[wk.player_id == pid]
        sw = int(pw[pw.team == tlast[pid]].week.min())
        if 4 <= sw <= D + 2: switch_wk[pid] = sw
    dl_movers = list(switch_wk)
    before = tfirst; after = tlast
    on_first = wk[wk.apply(lambda r: r.player_id in switch_wk and r.team == tfirst[r.player_id], axis=1)] if switch_wk else wk.iloc[0:0]
    first_half = pd.concat([season_lines(wk[(wk.week <= D) & ~wk.player_id.isin(dl_movers)]), season_lines(on_first) if len(on_first) else season_lines(wk.iloc[0:0])])
    on_second = wk[(wk.week > D) | wk.apply(lambda r: r.player_id in switch_wk and r.team == tlast[r.player_id], axis=1)]
    second_half = season_lines(on_second[~(on_second.player_id.isin(dl_movers) & (on_second.team != on_second.player_id.map(tlast)))])
    rost_exp = rost.years_exp if 'years_exp' in rost.columns else None
    standings_mid = {}
    for r in reg[reg.week <= D].itertuples():
        for t, f, a in ((r.home_team, r.home_score, r.away_score), (r.away_team, r.away_score, r.home_score)):
            x = standings_mid.setdefault(t, [0, 0]); x[0 if f > a else 1] += 1 if f != a else 0
    losing = {t for t, (ww, ll) in standings_mid.items() if ww <= max(2, (ww + ll) * 0.3)}
    sh_pool = [vtotal(value(r)) * r.g for _, r in first_half.iterrows()]

    def cand(pid, kind, extra=None):
        r = L.loc[pid] if pid in L.index else None
        pr = P1.loc[pid] if pid in P1.index else None
        grp = (r.grp if r is not None else pr.grp)
        prev_team = pr.team_last if pr is not None else None
        c = {'prev_coach': COACH.get((y - 1, prev_team)) if prev_team else None, 'prev_pos': pr.pos if pr is not None else None,
             'ypa': round(float(pr.pyds / pr.att), 2) if pr is not None and pr.att >= 100 else None,
             'rush_g': round(float(pr.ruyds / pr.g), 1) if pr is not None and pr.g else None,
             'id': pid, 'name': (r['name'] if r is not None else pr['name']), 'grp': grp, 'pos': (r.pos if r is not None else pr.pos),
             'age': age_at(rost, pid, y), 'hist': hist(pid, grp, y), 'paper': paper_val(pid), 'real': val_real.get(pid),
             'yline': line(r), 'yteam': r.team if r is not None else None}
        if extra: c.update(extra)
        return c

    season_out = {'year': y, 'cap': CAP[y], 'deadline_week': D, 'games_per_team': int(reg.groupby('home_team').size().sum() * 2 / 32),
                  'playoff_teams': 7 if y >= 2020 else 6, 'league_epa': {'pass': round(lp, 4), 'run': round(lr, 4)}, 'teams': units, 'names': nm, 'games': gl}
    os.makedirs(f'{OUT}/{y}', exist_ok=True)
    json.dump(season_out, open(f'{OUT}/{y}/season.json', 'w'), separators=(',', ':'))
    # every player's team, games and per-game value this season (lets moves carry into later seasons)
    pl = {}
    for pid, r in L.iterrows():
        v = val_real.get(pid)
        if not v or r.g < 1: continue
        if all(abs(x) < 0.0005 for x in v.values()): continue
        pl[pid] = [r.team, int(r.g), v['pass'], v['run'], v['dpass'], v['drun'], v['sack'], r.grp, r['name']]
    json.dump(pl, open(f'{OUT}/{y}/players.json', 'w'), separators=(',', ':'))
    index['years'][y] = {}

    groups = ['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB']
    def rank_table(vals):   # vals[team][grp] -> rank (1 = best)
        out = {t: {} for t in vals}
        for gname in groups:
            order = sorted(vals, key=lambda t: -vals[t].get(gname, 0))
            for i, t in enumerate(order): out[t][gname] = i + 1
        return out
    ret, lost_top, mid = {}, {}, {}
    for T in units:
        ret[T] = {gname: 0.0 for gname in groups}; lost_top[T] = {}; mid[T] = {gname: 0.0 for gname in groups}
        for pid, pr in P1[P1.team_last == T].iterrows():
            if pr.grp not in groups: continue
            v = vtotal(val_prev.get(pid)) * pr.g
            stays = pid in L.index and L.loc[pid].team_first == T
            if stays: ret[T][pr.grp] += v
            elif v > lost_top[T].get(pr.grp, ('', 0))[1]: lost_top[T][pr.grp] = (pr['name'], v)
        for pid, fr in first_half[first_half.team == T].iterrows():
            if fr.grp in groups: mid[T][fr.grp] += vtotal(value(fr)) * fr.g
    ret_rank, mid_rank = rank_table(ret), rank_table(mid)
    for T in sorted(units):
        team_rows = L[L.team == T]
        sched = []
        for r in reg[(reg.home_team == T) | (reg.away_team == T)].sort_values('week').itertuples():
            home = r.home_team == T
            sched.append({'week': int(r.week), 'opp': r.away_team if home else r.home_team, 'home': int(home), 'neutral': bool(r.location == 'Neutral'),
                          'pts': int(r.home_score if home else r.away_score), 'opp_pts': int(r.away_score if home else r.home_score)})
        coach = None
        cg = g[(g.home_team == T)]
        if len(cg): coach = cg.iloc[0].home_coach
        # --- offseason slots: the most important real veteran additions ---
        adds = [m for m in movers if m['to'] == T and m['grp'] in CAPPCT]
        adds.sort(key=lambda m: -m['imp'])
        slots = []
        for m in adds[:2]:
            same = [x for x in movers if x['grp'] == m['grp'] and x['to'] != T and x['id'] != m['id']]
            same.sort(key=lambda x: abs(x['ptot'] - m['ptot']))
            better = sorted([x for x in same if x['ptot'] > m['ptot'] * 1.15 + 0.5], key=lambda x: x['ptot'])[:1]
            similar = [x for x in same if x not in better][:2]
            cheaper = sorted([x for x in same if x['ptot'] < m['ptot'] * 0.6 and x not in similar], key=lambda x: -x['ptot'])[:1]
            alts = (better + similar + cheaper)[:3]
            cands = [cand(x['id'], 'fa', {'from': x['from'], 'went': x['to'], 'cost': est_cost(m['grp'], x['ptot'], pools[m['grp']], y)}) for x in [m] + alts]
            slots.append({'grp': m['grp'], 'real': m['id'], 'cands': cands})
        # --- draft: the team's first pick ---
        dp = draft[(draft.season == y) & (draft.team == T)].sort_values('pick')
        dslot = None
        if len(dp):
            p0 = dp.iloc[0]; lo, hi = int(p0.pick) - 4, int(p0.pick) + 6
            board = draft[(draft.season == y) & (draft.pick.between(lo, hi))].sort_values('pick')
            dc = []
            for b in board.itertuples():
                pid = b.gsis_id if isinstance(b.gsis_id, str) else None
                cb = comb[(comb.season == y) & (comb.player_name == b.pfr_player_name)]
                cbd = cb.iloc[0][['ht', 'wt', 'forty', 'vertical', 'bench']].replace({np.nan: None}).to_dict() if len(cb) else {}
                grp = GROUP.get(b.position, 'X')
                rv = val_real.get(pid) if pid else None
                rl = line(L.loc[pid]) if pid and pid in L.index else None
                dc.append({'id': pid or f'd{y}_{b.pick}', 'name': b.pfr_player_name, 'pos': b.position, 'grp': grp, 'college': b.college, 'pick': int(b.pick), 'went': b.team,
                           'combine': cbd, 'real': rv, 'yline': rl, 'paper': None})
            dslot = {'pick': int(p0.pick), 'round': int(p0['round']), 'real': next((c['id'] for c in dc if c['pick'] == int(p0.pick)), None), 'cands': dc}
        # --- deadline ---
        dlc = []
        for pid in dl_movers:
            if pid not in first_half.index: continue
            fr = first_half.loc[pid]
            tot = vtotal(value(fr)) * fr.g
            notable = fr.tgt >= 15 or fr.car >= 40 or fr.dsk >= 1.5 or fr.att >= 100 or (fr.dtkl + fr.dast) >= 25 or (fr.dint + fr.dpd) >= 4
            if not notable or fr.grp not in CAPPCT or before[pid] == T or after[pid] == T: continue
            dlc.append((pid, tot, 'real'))
        for t in losing:
            if t == T: continue
            for pid, fr in first_half[first_half.team == t].iterrows():
                if pid in dl_movers or fr.grp not in CAPPCT or fr.grp == 'QB': continue
                tot = vtotal(value(fr)) * fr.g
                exp = rost_exp.get(pid) if rost_exp is not None else None
                if exp is not None and not pd.isna(exp) and int(exp) <= 2: continue   # young players on rookie deals aren't for sale
                if tot > np.percentile(sh_pool, 93): dlc.append((pid, tot, 'shopped'))
        dlc.sort(key=lambda x: (x[2] != 'real', -x[1]))
        seen, dsel = set(), []
        for pid, tot, k in dlc:
            if pid in seen: continue
            seen.add(pid); dsel.append((pid, tot, k))
            if len([x for x in dsel if x[2] == 'real']) >= 8 and len(dsel) >= 12: break
        reals = [x for x in dsel if x[2] == 'real'][:8]; shop = [x for x in dsel if x[2] == 'shopped'][:max(4, 12 - len(reals))]
        dsel = reals + shop
        dl_out = []
        ranked = sorted(dsel, key=lambda x: -x[1]); rnd_of = {x[0]: [1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6][i] if i < 12 else 6 for i, x in enumerate(ranked)}
        for pid, tot, k in dsel:
            fr = first_half.loc[pid]; sr = second_half.loc[pid] if pid in second_half.index else None
            c = cand(pid, 'dl', {'cur_coach': COACH.get((y, before[pid])), 'kind': k, 'from': before[pid], 'went': after[pid] if pid in after.index else None, 'round': rnd_of[pid],
                                 'first': line(fr), 'second': line(sr), 'paper_dl': value(fr), 'real_dl': value(sr) if sr is not None else None, 'second_g': int(sr.g) if sr is not None else 0})
            dl_out.append(c)
        # players this team really traded away at the deadline: you can keep them
        keeps = []
        for pid in dl_movers:
            if before[pid] != T: continue
            fr = first_half.loc[pid]; sr = second_half.loc[pid] if pid in second_half.index else None
            if not (fr.tgt >= 15 or fr.car >= 40 or fr.dsk >= 1.5 or fr.att >= 100 or (fr.dtkl + fr.dast) >= 25 or (fr.dint + fr.dpd) >= 4): continue
            keeps.append(cand(pid, 'keep', {'went': after[pid], 'first': line(fr), 'second': line(sr), 'paper_dl': value(fr), 'real_dl': value(sr) if sr is not None else None}))
        acquired = []
        for pid in dl_movers:
            if after[pid] != T or pid not in first_half.index: continue
            fr = first_half.loc[pid]; sr = second_half.loc[pid] if pid in second_half.index else None
            if not (fr.tgt >= 15 or fr.car >= 40 or fr.dsk >= 1.5 or fr.att >= 100 or (fr.dtkl + fr.dast) >= 25 or (fr.dint + fr.dpd) >= 4): continue
            acquired.append(cand(pid, 'acq', {'from': before[pid], 'went': T, 'round': pick_round_for(vtotal(value(fr)) * fr.g, sh_pool), 'first': line(fr), 'second': line(sr),
                                             'paper_dl': value(fr), 'real_dl': value(sr) if sr is not None else None, 'second_g': int(sr.g) if sr is not None else 0}))
        # --- team needs: pregame from returning production, midseason from first-half production ---
        groups = ['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB']
        lev = lambda rk: 'Critical' if rk >= 29 else 'High' if rk >= 24 else 'Medium' if rk >= 17 else 'Low'
        needs_pre, needs_mid = [], []
        for gname in groups:
            rk = ret_rank[T].get(gname); lost = lost_top[T].get(gname)
            why = f"Lost {lost[0]}" if lost and lost[1] > 0.15 else f"{ordinal(rk)} in the league in returning production"
            needs_pre.append({'grp': gname, 'level': lev(rk), 'rank': rk, 'why': why})
            rk2 = mid_rank[T].get(gname)
            needs_mid.append({'grp': gname, 'level': lev(rk2), 'rank': rk2, 'why': f"{ordinal(rk2)} in the league through Week {D}"})
        # key players for injuries (real per-game value, games played)
        keys = []
        tr = team_rows.copy(); tr['vt'] = [vtotal(val_real.get(pid)) for pid in tr.index]
        for grp, n in (('QB', 1), ('RB', 1), ('WR', 3), ('TE', 1), ('DL', 2), ('LB', 2), ('DB', 3)):
            sub = tr[tr.grp == grp].sort_values('g' if grp == 'QB' else 'vt', ascending=False)
            if grp == 'QB': sub = tr[tr.grp == 'QB'].sort_values('att', ascending=False)
            for pid, r in sub.head(n).iterrows():
                keys.append({'id': pid, 'name': r['name'], 'grp': grp, 'g': int(r.g), 'real': val_real.get(pid)})
        # head-line context
        rushers = P1[(P1.team_last == T) & (P1.dsk >= 2)]
        olb = int(rushers.pos.isin(['OLB', 'LB']).sum()); de = int(rushers.pos.isin(['DE']).sum())
        front = '3-4' if olb > de else '4-3' if de > olb else None
        team_out = {'front': front, 'team': T, 'year': y, 'coach': coach, 'prev': prev_rec.get((y - 1, T)), 'schedule': sched, 'record': rec.get(T), 'slots': slots, 'draft': dslot,
                    'deadline': dl_out, 'keeps': keeps, 'acquired': acquired, 'needs_pre': needs_pre, 'needs_mid': needs_mid, 'keys': keys,
                    'units': {'car_g': units[T]['car_g'], 'tgt_g': units[T]['tgt_g']}}
        json.dump(team_out, open(f'{OUT}/{y}/{T}.json', 'w'), separators=(',', ':'), default=lambda o: o.item() if hasattr(o, 'item') else str(o))
        r0 = rec.get(T, {})
        index['years'][y][T] = {'w': r0.get('w'), 'l': r0.get('l'), 't': r0.get('t'), 'slots': [s['grp'] for s in slots], 'qb': (nm[T]['qb'][0]['n'] if nm[T]['qb'] else None)}
    prev_w = w
    print(y, 'done', len(movers), 'movers', len(dl_movers), 'deadline movers', flush=True)

json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
