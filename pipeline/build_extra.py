"""Adds names, all 2022 results and trade-deadline data to the scenario JSON.

Usage: python3 -I build_extra.py <raw_dir> <scenario_json>
"""
import sys, json
import pandas as pd

RAW, OUT = sys.argv[1], sys.argv[2]
d = json.load(open(OUT))
w = pd.read_csv(f'{RAW}/stats_player_week_2022.csv', low_memory=False)
w = w[w.season_type == 'REG'].fillna(0)
reg21 = pd.read_csv(f'{RAW}/stats_player_reg_2021.csv', low_memory=False).fillna(0)

# ---- key players per team (by team they played for), real names ----
g = w.groupby(['team', 'player_display_name', 'position']).agg(
    games=('week', 'nunique'), att=('attempts', 'sum'), car=('carries', 'sum'), tgt=('targets', 'sum'),
    sk=('def_sacks', 'sum'), ints=('def_interceptions', 'sum'), pd=('def_pass_defended', 'sum'), tkl=('def_tackles_solo', 'sum')).reset_index()
names = {}
for t, tg in g.groupby('team'):
    top = lambda col, n, pos=None: [{'n': r.player_display_name, 'pos': r.position, 'v': round(float(r[col]), 1), 'g': int(r.games)}
                                    for _, r in (tg[tg.position.isin(pos)] if pos else tg).sort_values(col, ascending=False).head(n).iterrows() if r[col] > 0]
    names[t] = {'qb': top('att', 2, ['QB']), 'rb': top('car', 3, ['RB']), 'rec': top('tgt', 5, ['WR', 'TE', 'RB']),
                'rush': top('sk', 4), 'cover': [{'n': r.player_display_name, 'pos': r.position}
                                                 for _, r in tg.assign(c=tg.ints * 3 + tg.pd).sort_values('c', ascending=False).head(4).iterrows()]}
d['names'] = names

# ---- every 2022 regular-season result (for standings) ----
pbp = pd.read_csv(f'{RAW}/play_by_play_2022.csv.gz', low_memory=False, usecols=['game_id', 'season_type', 'week', 'home_team', 'away_team', 'home_score', 'away_score'])
games = pbp[pbp.season_type == 'REG'].drop_duplicates('game_id')
d['games'] = [[int(r.week), r.home_team, r.away_team, int(r.home_score), int(r.away_score)] for r in games.itertuples()]

# ---- trade deadline (after week 8) ----
def split(name, before_team=None):
    p = w[w.player_display_name == name]
    first = p[p.week <= 8] if before_team is None else p[(p.week <= 8) & (p.team == before_team)]
    second = p[p.week >= 10]
    def line(x):
        if not len(x):
            return None
        s = x.sum(numeric_only=True)
        return {'g': int(x.week.nunique()), 'car': int(s.carries), 'ruyds': int(s.rushing_yards), 'rutd': int(s.rushing_tds), 'tgt': int(s.targets), 'rec': int(s.receptions),
                'reyds': int(s.receiving_yards), 'retd': int(s.receiving_tds), 'sk': float(s.def_sacks), 'tkl': int(s.def_tackles_solo + s.def_tackle_assists), 'int': int(s.def_interceptions),
                'pd': int(s.def_pass_defended), 'qbh': int(s.def_qb_hits),
                'ru_epa': round(float(s.rushing_epa / s.carries), 3) if s.carries else None, 're_epa': round(float(s.receiving_epa / s.targets), 3) if s.targets else None,
                'teams': sorted(set(x.team))}
    r21 = reg21[reg21.player_display_name == name]
    y21 = None
    if len(r21):
        r = r21.iloc[0]
        y21 = {'g': int(r.games), 'car': int(r.carries), 'ruyds': int(r.rushing_yards), 'rutd': int(r.rushing_tds), 'tgt': int(r.targets), 'rec': int(r.receptions), 'reyds': int(r.receiving_yards),
               'retd': int(r.receiving_tds), 'sk': float(r.def_sacks), 'tkl': int(r.def_tackles_solo + r.def_tackle_assists), 'int': int(r.def_interceptions), 'qbh': int(r.def_qb_hits)}
    return {'name': name, 'y2021': y21, 'first': line(first), 'second': line(second), 'weeks2nd': sorted(int(x) for x in second.week.unique())}

d['deadline'] = {
    'cmc': split('Christian McCaffrey', 'CAR'), 'hock': split('T.J. Hockenson'), 'roquan': split('Roquan Smith'), 'claypool': split('Chase Claypool'),
    'quinn': split('Robert Quinn', 'CHI'), 'toney': split('Kadarius Toney'), 'cooks': split('Brandin Cooks'), 'chubb': split('Bradley Chubb'),
    # available or shopped at the 2022 deadline but not traded (plus two smaller real deals)
    'burns': split('Brian Burns'), 'djmoore': split('DJ Moore'), 'hunt': split('Kareem Hunt'), 'gesicki': split('Mike Gesicki'),
    'emoore': split('Elijah Moore'), 'jwilson': split('Jeff Wilson', 'SF'), 'hines': split('Nyheim Hines', 'IND'),
}
# Denver baselines the newcomers would replace (whole 2022 season)
den = w[w.team == 'DEN']
rb = den[den.position == 'RB'].sum(numeric_only=True)
te = den[den.position == 'TE'].sum(numeric_only=True)
wr = den[(den.position == 'WR') & ~den.player_display_name.isin(['Courtland Sutton', 'Jerry Jeudy'])].sum(numeric_only=True)
d['den_base'] = {'rb_ru_epa': round(float(rb.rushing_epa / rb.carries), 3), 'rb_re_epa': round(float(rb.receiving_epa / rb.targets), 3),
                 'te_re_epa': round(float(te.receiving_epa / te.targets), 3), 'wr3_re_epa': round(float(wr.receiving_epa / wr.targets), 3),
                 'team_car_g': round(float(den.carries.sum() / 17), 1), 'team_tgt_g': round(float(den.targets.sum() / 17), 1)}
json.dump(d, open(OUT, 'w'), indent=1)
print('ok', len(d['games']), 'games')
