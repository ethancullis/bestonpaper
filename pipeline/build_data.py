"""Best on Paper data pipeline.

Downloads nflverse files (run fetch first, see README) and builds data/den2022.json:
  - multi-season stat lines for every player the GM can choose (2018-2022)
  - real 2022 availability by week
  - team strength (EPA per play) for Denver and all 2022 opponents
  - league play-by-play calibration tables for the game engine

Usage: python3 -I build_data.py <raw_dir> <out_json>
"""
import sys, json, math
import pandas as pd
import numpy as np

RAW, OUT = sys.argv[1], sys.argv[2]
YEARS = range(2018, 2023)

QBS = {'lock': 'Drew Lock', 'teddy': 'Teddy Bridgewater', 'baker': 'Baker Mayfield', 'watson': 'Deshaun Watson', 'wilson': 'Russell Wilson'}
EDGES = {'gregory': 'Randy Gregory', 'reddick': 'Haason Reddick', 'von': 'Von Miller', 'zadarius': "Za'Darius Smith", 'chandler': 'Chandler Jones'}
DRAFT = {'gw': 'Garrett Wilson', 'olave': 'Chris Olave', 'jw': 'Jameson Williams', 'cross': 'Charles Cross', 'lloyd': 'Devin Lloyd', 'ham': 'Kyle Hamilton', 'davis': 'Jordan Davis'}


def rating(c, a, y, t, i):
    if a <= 0:
        return None
    cl = lambda v: max(0, min(2.375, v))
    return round((cl((c / a - .3) * 5) + cl((y / a - 3) * .25) + cl(t / a * 20) + cl(2.375 - i / a * 25)) / 6 * 100, 1)


reg = {y: pd.read_csv(f'{RAW}/stats_player_reg_{y}.csv', low_memory=False) for y in YEARS}
week = pd.read_csv(f'{RAW}/stats_player_week_2022.csv', low_memory=False)
week = week[week.season_type == 'REG']


def season_rows(name):
    out = []
    for y in YEARS:
        d = reg[y]
        r = d[d.player_display_name == name]
        if len(r):
            out.append((y, r.iloc[0]))
    return out


def qb_line(y, r):
    db = r.attempts + r.sacks_suffered
    return {'yr': y, 'team': r.recent_team, 'g': int(r.games), 'cmp': int(r.completions), 'att': int(r.attempts),
            'yds': int(r.passing_yards), 'td': int(r.passing_tds), 'int': int(r.passing_interceptions),
            'sk': int(r.sacks_suffered), 'rtg': rating(r.completions, r.attempts, r.passing_yards, r.passing_tds, r.passing_interceptions),
            'ruyds': int(r.rushing_yards), 'rutd': int(r.rushing_tds),
            'epa_db': round(float((r.passing_epa or 0) / db), 3) if db else None}


def def_line(y, r):
    return {'yr': y, 'team': r.recent_team, 'g': int(r.games), 'sk': float(r.def_sacks), 'qbh': int(r.def_qb_hits),
            'tfl': int(r.def_tackles_for_loss), 'tkl': int(r.def_tackles_solo + r.def_tackle_assists),
            'ff': int(r.def_fumbles_forced), 'int': int(r.def_interceptions), 'pd': int(r.def_pass_defended)}


def rec_line(y, r):
    return {'yr': y, 'team': r.recent_team, 'g': int(r.games), 'tgt': int(r.targets), 'rec': int(r.receptions),
            'yds': int(r.receiving_yards), 'td': int(r.receiving_tds), 'epa_t': round(float(r.receiving_epa / r.targets), 3) if r.targets else None}


def weeks_played(name):
    w = week[week.player_display_name == name]
    return sorted(int(x) for x in w.week.unique())


out = {'players': {}, 'meta': {'source': 'nflverse (stats_player, pbp 2022, combine, draft_picks)'}}
for pid, name in QBS.items():
    out['players'][pid] = {'name': name, 'kind': 'qb', 'seasons': [qb_line(y, r) for y, r in season_rows(name)], 'weeks2022': weeks_played(name)}
for pid, name in EDGES.items():
    out['players'][pid] = {'name': name, 'kind': 'edge', 'seasons': [def_line(y, r) for y, r in season_rows(name)], 'weeks2022': weeks_played(name)}

comb = pd.read_csv(f'{RAW}/combine.csv')
picks = pd.read_csv(f'{RAW}/draft_picks.csv', low_memory=False)
for pid, name in DRAFT.items():
    rows = season_rows(name)
    c = comb[(comb.player_name == name) & (comb.season == 2022)]
    p = picks[(picks.pfr_player_name == name) & (picks.season == 2022)]
    rec = {'name': name, 'kind': 'rookie', 'weeks2022': weeks_played(name),
           'combine': c.iloc[0][['pos', 'school', 'ht', 'wt', 'forty', 'bench', 'vertical']].replace({np.nan: None}).to_dict() if len(c) else None,
           'pick': int(p.iloc[0].pick) if len(p) else None, 'drafted_by': p.iloc[0].team if len(p) else None}
    if rows:
        y, r = rows[-1]
        rec['nfl2022'] = {**rec_line(y, r), **{k: v for k, v in def_line(y, r).items() if k not in ('yr', 'team', 'g')}}
    out['players'][pid] = rec

# ---------- play-by-play ----------
pbp = pd.read_csv(f'{RAW}/play_by_play_2022.csv.gz', low_memory=False)
pbp = pbp[pbp.season_type == 'REG']
plays = pbp[pbp.play_type.isin(['pass', 'run']) & pbp.epa.notna()]

teams = {}
for t in sorted(pbp.posteam.dropna().unique()):
    o = plays[plays.posteam == t]; d = plays[plays.defteam == t]
    g = pbp[(pbp.home_team == t) | (pbp.away_team == t)].drop_duplicates('game_id')
    pf = sum(r.home_score if r.home_team == t else r.away_score for r in g.itertuples())
    pa = sum(r.away_score if r.home_team == t else r.home_score for r in g.itertuples())
    teams[t] = {'g': len(g), 'pf': int(pf), 'pa': int(pa),
                'off_pass': round(o[o.pass_attempt == 1].epa.mean(), 3), 'off_run': round(o[o.rush_attempt == 1].epa.mean(), 3),
                'def_pass': round(d[d.pass_attempt == 1].epa.mean(), 3), 'def_run': round(d[d.rush_attempt == 1].epa.mean(), 3),
                'pass_rate': round(o.pass_attempt.mean(), 3),
                'sack_rate_off': round(o.sack.sum() / o.pass_attempt.sum(), 3), 'sack_rate_def': round(d.sack.sum() / d.pass_attempt.sum(), 3)}
out['teams'] = teams

den = pbp[((pbp.home_team == 'DEN') | (pbp.away_team == 'DEN'))].drop_duplicates('game_id').sort_values('week')
out['schedule'] = [{'week': int(r.week), 'opp': r.away_team if r.home_team == 'DEN' else r.home_team, 'home': int(r.home_team == 'DEN'),
                    'den': int(r.home_score if r.home_team == 'DEN' else r.away_score), 'opp_pts': int(r.away_score if r.home_team == 'DEN' else r.home_score)} for r in den.itertuples()]

# Denver 2022 skill players (target and carry shares), anonymized in the game
dp = plays[plays.posteam == 'DEN']
tg = dp[dp.pass_attempt == 1].groupby('receiver_player_name').agg(tgt=('play_id', 'size'), rec=('complete_pass', 'sum'), yds=('yards_gained', lambda s: s[dp.loc[s.index, 'complete_pass'] == 1].sum()), td=('pass_touchdown', 'sum')).sort_values('tgt', ascending=False)
ru = dp[(dp.rush_attempt == 1) & (dp.qb_scramble == 0)].groupby('rusher_player_name').agg(car=('play_id', 'size'), yds=('yards_gained', 'sum'), td=('rush_touchdown', 'sum')).sort_values('car', ascending=False)
out['den_targets'] = [{'name': n, **{k: int(v) for k, v in r.items()}} for n, r in tg.head(10).iterrows()]
out['den_carries'] = [{'name': n, **{k: int(v) for k, v in r.items()}} for n, r in ru.head(6).iterrows()]

# ---------- league calibration ----------
L = {}
dropbacks = plays[plays.pass_attempt == 1]
att = dropbacks[dropbacks.sack == 0]
L['sack_rate'] = round(dropbacks.sack.mean(), 4)
L['scramble_rate'] = round(dropbacks.qb_scramble.mean(), 4) if 'qb_scramble' in dropbacks else 0.04
true_att = att[att.qb_scramble == 0]
L['cmp_rate'] = round(true_att.complete_pass.mean(), 4)
L['int_rate'] = round(true_att.interception.mean(), 4)
q = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 98]
L['cmp_yds_q'] = [int(v) for v in np.percentile(true_att[true_att.complete_pass == 1].yards_gained, q)]
runs = plays[(plays.rush_attempt == 1) & (plays.qb_scramble == 0)]
L['run_yds_q'] = [int(v) for v in np.percentile(runs.yards_gained, q)]
L['q'] = q
L['fumble_lost_run'] = round(runs.fumble_lost.mean(), 4)
L['fumble_lost_rec'] = round(true_att[true_att.complete_pass == 1].fumble_lost.mean(), 4)
L['sack_yds'] = round(-dropbacks[dropbacks.sack == 1].yards_gained.mean(), 1)


def bucket(ydstogo):
    return 'S' if ydstogo <= 2 else ('M' if ydstogo <= 6 else 'L')


neutral = plays[(plays.score_differential.abs() <= 8) & (plays.qtr <= 3)]
L['pass_rate'] = {f'{int(d)}{b}': round(g.pass_attempt.mean(), 3) for (d, b), g in neutral.assign(b=neutral.ydstogo.map(bucket)).groupby(['down', 'b']) if d <= 3}
fg = pbp[pbp.play_type == 'field_goal']
L['fg'] = {str(k): round(g.field_goal_result.eq('made').mean(), 3) for k, g in fg.groupby((fg.kick_distance // 5) * 5) if len(g) >= 10}
L['punt_net'] = round((pbp[pbp.play_type == 'punt'].kick_distance - pbp[pbp.play_type == 'punt'].return_yards.fillna(0)).mean(), 1)
fourth = pbp[(pbp.down == 4) & pbp.play_type.isin(['pass', 'run', 'punt', 'field_goal'])]
fourth = fourth.assign(go=fourth.play_type.isin(['pass', 'run']), zone=(fourth.yardline_100 // 10) * 10, b=fourth.ydstogo.map(bucket))
L['go4'] = {f'{int(z)}{b}': round(g.go.mean(), 3) for (z, b), g in fourth[fourth.qtr <= 3].groupby(['zone', 'b']) if len(g) >= 8}
L['plays_per_game'] = round(len(plays) / pbp.game_id.nunique() / 2, 1)
L['pts_per_game'] = round((pbp.drop_duplicates('game_id').home_score.sum() + pbp.drop_duplicates('game_id').away_score.sum()) / pbp.game_id.nunique() / 2, 2)
L['league_epa'] = {'pass': round(plays[plays.pass_attempt == 1].epa.mean(), 3), 'run': round(plays[plays.rush_attempt == 1].epa.mean(), 3)}
out['league'] = L

with open(OUT, 'w') as f:
    json.dump(out, f, indent=1, default=lambda o: o.item() if hasattr(o, 'item') else str(o))
print('wrote', OUT)
