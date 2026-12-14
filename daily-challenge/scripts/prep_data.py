"""Build the Best on Paper data from nflverse (CC-BY 4.0) and write data/seed.sql for D1.

Run:  python3 scripts/prep_data.py
Needs: pip install nflreadpy pandas pyarrow
"""
import json, math, random, os, sys
import numpy as np
import pandas as pd
import nflreadpy as nfl

FIRST_Y, LAST_Y = 2016, 2025          # challenge seasons (the season you play)
HIST_FIRST = 2002                     # team-seasons used for "similar season"
OUT = os.path.join(os.path.dirname(__file__), "..", "data")
os.makedirs(OUT, exist_ok=True)

CAP = {2016: 155.27, 2017: 167.0, 2018: 177.2, 2019: 188.2, 2020: 198.2,
       2021: 182.5, 2022: 208.2, 2023: 224.8, 2024: 255.4, 2025: 279.2}
MIN_SAL = {2016: .45, 2017: .465, 2018: .48, 2019: .495, 2020: .61, 2021: .66,
           2022: .705, 2023: .75, 2024: .795, 2025: .84}

FR = {"SL": "LA", "CLV": "CLE", "ARZ": "ARI", "BLT": "BAL", "HST": "HOU", "OAK": "LV", "LVR": "LV", "SD": "LAC", "SDG": "LAC", "STL": "LA", "LAR": "LA",
      "GNB": "GB", "KAN": "KC", "NOR": "NO", "NWE": "NE", "SFO": "SF", "TAM": "TB"}
fr = lambda t: FR.get(t, t)

NAMES = {"ARI": "Arizona Cardinals", "ATL": "Atlanta Falcons", "BAL": "Baltimore Ravens", "BUF": "Buffalo Bills",
         "CAR": "Carolina Panthers", "CHI": "Chicago Bears", "CIN": "Cincinnati Bengals", "CLE": "Cleveland Browns",
         "DAL": "Dallas Cowboys", "DEN": "Denver Broncos", "DET": "Detroit Lions", "GB": "Green Bay Packers",
         "HOU": "Houston Texans", "IND": "Indianapolis Colts", "JAX": "Jacksonville Jaguars", "KC": "Kansas City Chiefs",
         "MIA": "Miami Dolphins", "MIN": "Minnesota Vikings", "NE": "New England Patriots", "NO": "New Orleans Saints",
         "NYG": "New York Giants", "NYJ": "New York Jets", "PHI": "Philadelphia Eagles", "PIT": "Pittsburgh Steelers",
         "SEA": "Seattle Seahawks", "SF": "San Francisco 49ers", "TB": "Tampa Bay Buccaneers", "TEN": "Tennessee Titans"}

def team_name(t, y):
    if t == "LV": return "Oakland Raiders" if y <= 2019 else "Las Vegas Raiders"
    if t == "LAC": return "San Diego Chargers" if y <= 2016 else "Los Angeles Chargers"
    if t == "LA": return "St. Louis Rams" if y <= 2015 else "Los Angeles Rams"
    if t == "WAS": return "Washington Redskins" if y <= 2019 else ("Washington Football Team" if y <= 2021 else "Washington Commanders")
    return NAMES[t]

GROUP = {"QB": "QB", "RB": "RB", "FB": "RB", "HB": "RB", "WR": "WR", "TE": "TE",
         "T": "OL", "OT": "OL", "G": "OL", "OG": "OL", "C": "OL", "OL": "OL",
         "DE": "DL", "DT": "DL", "NT": "DL", "DL": "DL", "EDGE": "DL",
         "LB": "LB", "ILB": "LB", "OLB": "LB", "MLB": "LB",
         "CB": "CB", "DB": "CB", "S": "S", "FS": "S", "SS": "S", "SAF": "S",
         "K": "K", "P": "P", "LS": "LS"}
OFF = {"QB", "RB", "WR", "TE", "OL"}

seasons = list(range(FIRST_Y - 1, LAST_Y + 1))
print("loading...", file=sys.stderr)
players = nfl.load_players().to_pandas()
rosters = nfl.load_rosters(seasons).to_pandas()
snaps = nfl.load_snap_counts(seasons).to_pandas()
stats = nfl.load_player_stats(seasons, summary_level="reg").to_pandas()
contracts = nfl.load_contracts().to_pandas()
draft = nfl.load_draft_picks().to_pandas()
sched = nfl.load_schedules().to_pandas()

# ---------- ids ----------
pfr2gsis = {}
for df, a, b in [(players, "pfr_id", "gsis_id"), (rosters, "pfr_id", "gsis_id")]:
    for p, g in zip(df[a], df[b]):
        if isinstance(p, str) and isinstance(g, str): pfr2gsis.setdefault(p, g)
pinfo = players.set_index("gsis_id")
name_of = players.set_index("gsis_id")["display_name"].to_dict()
birth_of = {g: b for g, b in zip(players.gsis_id, players.birth_date) if isinstance(b, str)}
for g, b, n in zip(rosters.gsis_id, rosters.birth_date, rosters.full_name):
    if isinstance(g, str):
        if isinstance(b, str): birth_of.setdefault(g, b)
        if isinstance(n, str): name_of.setdefault(g, n)

# ---------- cap numbers per player-season (Over The Cap via nflverse) ----------
cap_parts = {} # (gsis, year) -> {team: cap number}; each contract row repeats the full history
signed_in = {} # (gsis, year) -> True if a non-rookie contract was signed that year
for g, hist, ch in zip(contracts.gsis_id, contracts.season_history, contracts.contract_history):
    if not isinstance(g, str): continue
    if hist is not None:
        for h in hist:
            try: y = int(h["year"])
            except Exception: continue
            c = h.get("cap_number")
            if c is not None and not (isinstance(c, float) and math.isnan(c)):
                cap_parts.setdefault((g, y), {})[h.get("team")] = float(c)
    if ch is not None:
        for c in ch:
            if c.get("contract_type") in ("UFA", "SFA") and c.get("year_signed"):
                signed_in[(g, int(c["year_signed"]))] = True

cap_num = {k: sum(v.values()) for k, v in cap_parts.items()}

def cost(g, y):
    v = cap_num.get((g, y))
    return round(max(v, MIN_SAL[y]) if v else MIN_SAL[y], 2)

# ---------- snap share per player-season (and per team) ----------
snaps = snaps[snaps.game_type == "REG"].copy()
snaps["gsis"] = snaps.pfr_player_id.map(pfr2gsis)
snaps["team"] = snaps.team.map(fr)
snaps["pct"] = np.where(snaps.offense_pct.fillna(0) >= snaps.defense_pct.fillna(0), snaps.offense_pct.fillna(0), snaps.defense_pct.fillna(0))
games_in = lambda y: 17 if y >= 2021 else 16
snaps["share"] = snaps.pct / snaps.season.map(games_in)
share = snaps.groupby(["gsis", "season"]).share.sum().clip(upper=1.0)
share_team = snaps.groupby(["gsis", "season", "team"]).share.sum().clip(upper=1.0)
st_games = snaps.groupby(["gsis", "season"]).game_id.nunique()

# ---------- positions ----------
pos_of = {}
for g, p in zip(players.gsis_id, players.position): 
    if isinstance(g, str) and isinstance(p, str): pos_of[g] = p
SAFETY = {"FS", "SS", "SAF", "S"}
rpos = {}
for g, y, p, d in zip(rosters.gsis_id, rosters.season, rosters.position, rosters.depth_chart_position):
    if not (isinstance(g, str) and isinstance(p, str)): continue
    if p == "DB":
        if isinstance(d, str) and d in SAFETY | {"CB"}: p = "S" if d in SAFETY else "CB"
        else: p = "S" if pos_of.get(g) in SAFETY else "CB"
    rpos[(g, y)] = p
def pos(g, y): return rpos.get((g, y)) or rpos.get((g, y - 1)) or pos_of.get(g) or "?"
def grp(p): return GROUP.get(p, "OTHER")

# ---------- production quality per player-season ----------
stats["gsis"] = stats.player_id
S = stats.set_index(["gsis", "season"])
def prod(g, y, gr):
    if (g, y) not in S.index: return None
    r = S.loc[(g, y)]
    if isinstance(r, pd.DataFrame): r = r.iloc[0]
    gm = max(r.games or 0, 1)
    f = lambda k: float(r.get(k) or 0) if not pd.isna(r.get(k)) else 0.0
    if gr == "QB":
        plays = f("attempts") + f("sacks_suffered") + f("carries")
        return (f("passing_epa") + f("rushing_epa")) / plays if plays >= 100 else None
    if gr == "RB": return (f("rushing_yards") + f("receiving_yards")) / gm
    if gr in ("WR", "TE"): return f("receiving_yards") / gm
    if gr in ("DL", "LB"): return (2 * f("def_sacks") + f("def_qb_hits") + f("def_tackles_for_loss") + 0.25 * (f("def_tackles_solo") + 0.5 * f("def_tackle_assists"))) / gm
    if gr in ("CB", "S"): return (f("def_pass_defended") + 2 * f("def_interceptions") + 0.1 * f("def_tackles_solo")) / gm
    return None

rating = {}   # (gsis, y) -> rating (hidden from players)
for y in seasons:
    rows = [(g, s) for (g, yy), s in share.items() if yy == y]
    by_g = {}
    for g, s in rows:
        gr = grp(pos(g, y)); by_g.setdefault(gr, []).append((g, s, prod(g, y, gr) if gr != "OL" else None))
    for gr, lst in by_g.items():
        vals = sorted(v for _, s, v in lst if v is not None and s >= 0.3)
        for g, s, v in lst:
            if gr in ("K", "P", "LS", "OTHER"): q = 0
            elif v is None or not vals: q = 1.0 if gr != "QB" else 0.7
            else:
                pct = np.searchsorted(vals, v) / max(len(vals), 1)
                q = (0.45 + 1.1 * pct) if gr == "QB" else (0.75 + 0.6 * pct)
            rating[(g, y)] = round(float(s) * q, 4)

# ---------- v2 player quality: Best on Paper's own rating ----------
# Built only from nflverse data (CC-BY 4.0): snap share times how well a player produced per game or per play,
# ranked against everyone at his position who played at least 30% of snaps that season.
# Offensive linemen get their unit's grade: the team's sack rate allowed (60%) and rushing EPA per carry (40%).
tstats = nfl.load_team_stats(seasons, summary_level="reg").to_pandas()
tstats = tstats[tstats.season_type == "REG"] if "season_type" in tstats.columns else tstats
tstats["team"] = tstats.team.map(fr)
ol_unit = {}  # (team, y) -> 0..1
for y in seasons:
    sub = tstats[tstats.season == y]
    if sub.empty: continue
    sack_rate = sub.sacks_suffered / (sub.attempts + sub.sacks_suffered).clip(lower=1)
    run_epa = sub.rushing_epa / sub.carries.clip(lower=1)
    sc = 0.6 * (1 - sack_rate.rank(pct=True)) + 0.4 * run_epa.rank(pct=True)
    for t, v in zip(sub.team, sc): ol_unit[(t, y)] = float(v)

def metrics(g, y, gr):  # list of (weight, value or None); higher is better
    if gr == "OL":
        t = team_y_all.get((g, y))
        return [(1.0, ol_unit.get((t, y)))] if t else []
    if (g, y) not in S.index: return []
    r = S.loc[(g, y)]
    if isinstance(r, pd.DataFrame): r = r.iloc[0]
    gm = max(r.games or 0, 1)
    f = lambda k: float(r.get(k) or 0) if not pd.isna(r.get(k)) else 0.0
    if gr == "QB":
        plays = f("attempts") + f("sacks_suffered") + f("carries")
        if plays < 100: return []
        cpoe = r.get("passing_cpoe")
        return [(0.75, (f("passing_epa") + f("rushing_epa")) / plays), (0.25, None if pd.isna(cpoe) else float(cpoe))]
    if gr == "RB":
        touches = f("carries") + f("targets")
        return [(0.5, (f("rushing_yards") + f("receiving_yards")) / gm), (0.5, (f("rushing_epa") + f("receiving_epa")) / touches if touches >= 50 else None)]
    if gr in ("WR", "TE"):
        return [(0.5, f("receiving_yards") / gm), (0.5, f("receiving_epa") / f("targets") if f("targets") >= 25 else None)]
    if gr in ("DL", "LB"): return [(1.0, (2 * f("def_sacks") + f("def_qb_hits") + f("def_tackles_for_loss") + 0.25 * (f("def_tackles_solo") + 0.5 * f("def_tackle_assists"))) / gm)]
    if gr in ("CB", "S"): return [(1.0, (f("def_pass_defended") + 2 * f("def_interceptions") + 0.1 * f("def_tackles_solo")) / gm)]
    if gr == "K": return [(1.0, f("fg_made") / f("fg_att") if f("fg_att") >= 10 else None)]
    return []

team_y_all = {}
for (g, y, t), s_ in share_team.sort_values().items(): team_y_all[(g, y)] = t

rating2 = {}   # (gsis, y) -> share x quality for that season, on the sim's scale
for y in seasons:
    by_g = {}
    for (g, yy), s_ in share.items():
        if yy != y: continue
        gr = grp(pos(g, y)); by_g.setdefault(gr, []).append((g, float(s_), metrics(g, y, gr)))
    for gr, lst in by_g.items():
        nm = max((len(m) for _, _, m in lst), default=0)
        pools = [sorted(m[i][1] for _, s_, m in lst if len(m) > i and m[i][1] is not None and s_ >= 0.3) for i in range(nm)]
        for g, s_, m in lst:
            if gr in ("LS", "OTHER"): rating2[(g, y)] = 0.0; continue
            num = den = 0.0
            for i, (w, v) in enumerate(m):
                if v is None or not pools[i]: continue
                num += w * np.searchsorted(pools[i], v) / len(pools[i]); den += w
            pct = num / den if den else 0.5
            if gr == "QB" and not den: pct = 0.25
            qq = (0.45 + 1.1 * pct) if gr == "QB" else (0.75 + 0.6 * pct)
            rating2[(g, y)] = round(s_ * qq, 4)

# What you see: a 40-99 rating from last season, ranked within the position (everyone who took a snap).
ovr = {}
for y in seasons:
    by_g = {}
    for (g, yy), v in rating2.items():
        if yy == y: by_g.setdefault(grp(pos(g, y)), []).append((g, v))
    for gr, lst in by_g.items():
        if gr in ("LS", "OTHER", "P"): continue  # punting isn't in the player stats, so punters get no rating
        if gr == "K":  # kickers: field-goal rate among kickers with 10+ tries
            km = {g: m[0][1] for g, m in ((g, metrics(g, y, "K")) for g, _ in lst) if m and m[0][1] is not None}
            lst = list(km.items())
            if not lst: continue
        vals = sorted(v for _, v in lst)
        for g, v in lst:
            mid = (np.searchsorted(vals, v, side="left") + np.searchsorted(vals, v, side="right")) / 2
            ovr[(g, y)] = int(round(40 + 59 * mid / len(vals)))

# The season plays 75% on how each player really played that year and 25% on his rating going in.
PAPER_W = 0.25
def sim_rating(g, y):
    real = rating2.get((g, y), 0.0)
    if (g, y - 1) not in rating2: return real
    return round((1 - PAPER_W) * real + PAPER_W * rating2[(g, y - 1)], 4)

SLOTS = {"QB": [4.0], "RB": [0.8], "WR": [1.0, 0.9, 0.7], "TE": [0.7], "OL": [0.8] * 5,
         "DL": [0.8, 0.8, 0.7, 0.6], "LB": [0.7, 0.6, 0.4], "CB": [0.9, 0.8, 0.5], "S": [0.7, 0.6]}
def team_value(items):  # items: list of (group, rating)
    v = 0.0
    for gr, ws in SLOTS.items():
        rs = sorted((r for g, r in items if g == gr), reverse=True)
        for i, w in enumerate(ws):
            v += w * (rs[i] if i < len(rs) else 0.0)
    return round(v, 4)

# ---------- team seasons (record, playoffs, coach, games) ----------
reg = sched[sched.home_score.notna()].copy()
reg["home_team"] = reg.home_team.map(fr); reg["away_team"] = reg.away_team.map(fr)
ts = {}
for _, g in reg.iterrows():
    for side, opp, us, them in [("home_team", "away_team", "home_score", "away_score"), ("away_team", "home_team", "away_score", "home_score")]:
        k = (int(g.season), g[side]); d = ts.setdefault(k, {"w": 0, "l": 0, "t": 0, "pf": 0, "pa": 0, "games": [], "po": None, "coach": None})
        coach = g.home_coach if side == "home_team" else g.away_coach
        if g.game_type == "REG":
            u, t = int(g[us]), int(g[them])
            d["w"] += u > t; d["l"] += u < t; d["t"] += u == t; d["pf"] += u; d["pa"] += t
            d["games"].append([int(g.week), g[opp], 1 if side == "home_team" else 0, u, t])
            d["coach"] = d["coach"] or coach
        else:
            won = int(g[us]) > int(g[them])
            order = ["WC", "DIV", "CON", "SB"]
            res = (g.game_type, won)
            if d["po"] is None or order.index(g.game_type) >= order.index(d["po"][0]): d["po"] = res
def po_text(po):
    if po is None: return "missed the playoffs"
    gt, won = po
    if gt == "SB": return "won the Super Bowl" if won else "lost in the Super Bowl"
    return {"WC": "lost in the Wild Card round", "DIV": "lost in the Divisional round", "CON": "lost in the conference championship"}[gt]
def po_code(po):
    if po is None: return 0
    gt, won = po
    return {"WC": 1, "DIV": 2, "CON": 3, "SB": 4}[gt] + (1 if gt == "SB" and won else 0)

# ---------- real roster value per team-season (for the sim baseline) ----------
real_value = {}
for y in range(FIRST_Y, LAST_Y + 1):
    for t in set(k[1] for k in ts if k[0] == y):
        items = []
        for (g, yy, tt), s in share_team.items():
            if yy == y and tt == t:
                gr = grp(pos(g, y))
                q = rating.get((g, y), 0) / max(share.get((g, y), 1e-9), 1e-9)
                items.append((gr, float(s) * q))
        real_value[(y, t)] = team_value(items)

# ---------- calibrate: points per game per unit of team value ----------
xs, ys = [], []
for (y, t), v in real_value.items():
    d = ts[(y, t)]; n = d["w"] + d["l"] + d["t"]
    xs.append(v); ys.append((d["pf"] - d["pa"]) / n)
k, b = np.polyfit(xs, ys, 1)
r2 = np.corrcoef(xs, ys)[0, 1] ** 2
print(f"calibration: ppg = {k:.2f} * value + {b:.2f}  (R^2={r2:.2f}, n={len(xs)})", file=sys.stderr)

real_value2 = {}
for y in range(FIRST_Y, LAST_Y + 1):
    for t in set(k_[1] for k_ in ts if k_[0] == y):
        items = []
        for (g, yy, tt), s_ in share_team.items():
            if yy == y and tt == t:
                tot = share.get((g, y), 1e-9)
                items.append((grp(pos(g, y)), sim_rating(g, y) * float(s_) / max(tot, 1e-9)))
        real_value2[(y, t)] = team_value(items)
xs2 = [real_value2[kk] for kk in real_value]
k2, b2 = np.polyfit(xs2, ys, 1)
r2b = np.corrcoef(xs2, ys)[0, 1] ** 2
print(f"calibration v2: ppg = {k2:.2f} * value + {b2:.2f}  (R^2={r2b:.2f})", file=sys.stderr)

# ---------- display stat line for the season before ----------
def statline(g, y, gr):
    if (g, y) not in S.index: return {}
    r = S.loc[(g, y)]
    if isinstance(r, pd.DataFrame): r = r.iloc[0]
    f = lambda k: int(round(float(r.get(k) or 0))) if not pd.isna(r.get(k)) else 0
    gm = {"g": f("games")}
    return {**gm, **_stat(r, f, gr)}

def _stat(r, f, gr):
    if gr == "QB": return {"cmp": f("completions"), "att": f("attempts"), "yds": f("passing_yards"), "td": f("passing_tds"), "int": f("passing_interceptions"), "rush": f("rushing_yards")}
    if gr == "RB": return {"car": f("carries"), "rush": f("rushing_yards"), "rtd": f("rushing_tds"), "rec": f("receptions"), "ryds": f("receiving_yards")}
    if gr in ("WR", "TE"): return {"tgt": f("targets"), "rec": f("receptions"), "ryds": f("receiving_yards"), "td": f("receiving_tds")}
    if gr in ("DL", "LB"): return {"tkl": f("def_tackles_solo") + f("def_tackle_assists"), "sck": round(float(r.get("def_sacks") or 0), 1), "tfl": f("def_tackles_for_loss"), "qbh": f("def_qb_hits")}
    if gr in ("CB", "S"): return {"tkl": f("def_tackles_solo") + f("def_tackle_assists"), "int": f("def_interceptions"), "pd": f("def_pass_defended")}
    if gr == "K": return {"fgm": f("fg_made"), "fga": f("fg_att")}
    if gr == "P": return {"punts": f("pt_att")}
    return {}

def age_on(g, y):
    b = birth_of.get(g)
    if not b: return None
    try: bd = pd.Timestamp(b)
    except Exception: return None
    return int((pd.Timestamp(f"{y}-09-01") - bd).days // 365.25)

exp_of = {(g, y): e for g, y, e in zip(rosters.gsis_id, rosters.season, rosters.years_exp)}
team_y = {}  # (gsis, y) -> team with most snaps that season
for (g, y, t), s in share_team.sort_values().items(): team_y[(g, y)] = t

def prow(g, y, kind, team, pick=None):
    p = pos(g, y - 1) if kind != "draft" else pos(g, y)
    gr = grp(p)
    if gr not in ("OTHER",): p = gr
    prev_share = float(share.get((g, y - 1), 0.0))
    return {"season": y, "team": team, "kind": kind, "gsis": g, "name": name_of.get(g, "Unknown"), "pos": p, "grp": gr,
            "age": age_on(g, y), "exp": (int(exp_of.get((g, y - 1))) + 1) if not pd.isna(exp_of.get((g, y - 1), np.nan)) else (0 if kind == "draft" else None),
            "cost": cost(g, y), "prev_games": int(st_games.get((g, y - 1), 0)), "prev_snap": round(prev_share, 3),
            "prev": json.dumps(statline(g, y - 1, gr), separators=(",", ":")), "pick": pick,
            "rating": rating.get((g, y), 0.0), "rating2": sim_rating(g, y), "ovr": ovr.get((g, y - 1)), "real_team": team_y.get((g, y)), "real_games": int(st_games.get((g, y), 0))}

rows = []
rosters["team"] = rosters.team.map(fr)
draft["team"] = draft.team.map(fr)
for y in range(FIRST_Y, LAST_Y + 1):
    prev = rosters[(rosters.season == y - 1) & rosters.status.isin(["ACT", "RES", "INA"]) & rosters.gsis_id.notna()]
    on_team_prev = dict(zip(prev.gsis_id, prev.team))
    for t, grpdf in prev.groupby("team"):
        for g in grpdf.gsis_id.unique():
            if grp(pos(g, y - 1)) == "LS": continue
            rows.append(prow(g, y, "roster", t))
    # free agents: changed teams, signed a new (non-rookie) deal that offseason, and mattered
    rk = rosters[rosters.season == y]
    rookies = set(rk[rk.rookie_year == y].gsis_id)
    seen = set()
    for g in set(on_team_prev) | set(k[0] for k in share.index if k[1] == y - 1):
        if g in rookies or g in seen or not isinstance(g, str): continue
        old = on_team_prev.get(g) or team_y.get((g, y - 1)); new = team_y.get((g, y))
        if not new or new == old or not signed_in.get((g, y)): continue
        if share.get((g, y - 1), 0) < 0.2 and cost(g, y) < 2.0: continue
        if grp(pos(g, y - 1)) in ("LS", "OTHER"): continue
        seen.add(g); rows.append(prow(g, y, "fa", "*"))
    # draft class
    dc = draft[(draft.season == y) & draft.gsis_id.notna()]
    for _, d in dc.iterrows():
        r = prow(d.gsis_id, y, "draft", d.team, int(d.pick)); r["age"] = int(d.age) if not pd.isna(d.age) else r["age"]
        if r["pos"] in ("?", "OTHER"):
            dp = {"DB": "CB"}.get(d.position, d.position); r["grp"] = grp(dp); r["pos"] = r["grp"] if r["grp"] != "OTHER" else dp
        rows.append(r)

# Rookies: projected rating = the average first-season rating of players taken around that pick (2016-2025 drafts)
def bucket(pk): return 0 if pk <= 10 else 1 if pk <= 32 else 2 if pk <= 64 else 3 if pk <= 100 else 4 if pk <= 150 else 5
hist = {}
for r in rows:
    if r["kind"] == "draft" and r["pick"]:
        hist.setdefault(bucket(r["pick"]), []).append(ovr.get((r["gsis"], r["season"]), 40))
proj = {b_: int(round(np.mean(v))) for b_, v in hist.items()}
print("rookie projections by pick bucket:", proj, file=sys.stderr)
for r in rows:
    if r["kind"] == "draft": r["ovr"] = proj.get(bucket(r["pick"] or 999), 40)

df = pd.DataFrame(rows)
print("challenge rows:", len(df), df.groupby("kind").size().to_dict(), file=sys.stderr)

# ---------- daily order: every challenge team-season, shuffled ----------
pool = sorted(k for k in real_value)
random.Random(20261211).shuffle(pool)

def q(v):
    if v is None or (isinstance(v, float) and math.isnan(v)): return "NULL"
    if isinstance(v, (int, np.integer)): return str(int(v))
    if isinstance(v, (float, np.floating)): return repr(round(float(v), 4))
    return "'" + str(v).replace("'", "''") + "'"

with open(os.path.join(OUT, "seed.sql"), "w") as f:
    f.write(open(os.path.join(os.path.dirname(__file__), "..", "schema.sql")).read() + "\n")
    f.write(f"INSERT INTO config(key,value) VALUES ('ppg_per_value',{q(k)}),('ppg_per_value_v2',{q(k2)}),('data_built','{pd.Timestamp.now("UTC").date()}');\n")
    caps = ",".join(f"({y},{CAP[y]},{MIN_SAL[y]})" for y in CAP)
    f.write(f"INSERT INTO caps(season,cap,min_salary) VALUES {caps};\n")
    tsrows = []
    for (y, t), d in sorted(ts.items()):
        if y < HIST_FIRST or y > LAST_Y: continue
        tsrows.append("(" + ",".join(q(x) for x in [y, t, team_name(t, y), d["w"], d["l"], d["t"], d["pf"], d["pa"], po_code(d["po"]), po_text(d["po"]), d["coach"], real_value.get((y, t)), json.dumps(sorted(d["games"]), separators=(",", ":"))]) + ")")
    for i in range(0, len(tsrows), 100):
        f.write("INSERT INTO team_seasons(season,team,name,wins,losses,ties,pf,pa,playoff_code,playoff_text,coach,real_value,games) VALUES " + ",\n".join(tsrows[i:i + 100]) + ";\n")
    f.write("INSERT INTO daily_order(idx,season,team) VALUES " + ",".join(f"({i},{y},'{t}')" for i, (y, t) in enumerate(pool)) + ";\n")
    cols = ["season", "team", "kind", "gsis", "name", "pos", "grp", "age", "exp", "cost", "prev_games", "prev_snap", "prev", "pick", "rating", "rating2", "ovr", "real_team", "real_games"]
    vals = ["(" + ",".join(q(r[c]) for c in cols) + ")" for r in rows]
    for i in range(0, len(vals), 200):
        f.write(f"INSERT INTO challenge_players({','.join(cols)}) VALUES " + ",\n".join(vals[i:i + 200]) + ";\n")
print("wrote data/seed.sql", file=sys.stderr)

# Migration for an already-loaded database: adds the v2 rating, the visible rating and the new stat lines.
with open(os.path.join(OUT, "v2_update.sql"), "w") as f:
    f.write("ALTER TABLE challenge_players ADD COLUMN rating2 REAL;\nALTER TABLE challenge_players ADD COLUMN ovr INTEGER;\n")
    f.write("DROP TABLE IF EXISTS _v2;\nCREATE TABLE _v2 (season INTEGER, team TEXT, kind TEXT, gsis TEXT, prev TEXT, rating2 REAL, ovr INTEGER);\n")
    v = ["(" + ",".join(q(r[c]) for c in ["season", "team", "kind", "gsis", "prev", "rating2", "ovr"]) + ")" for r in rows]
    for i in range(0, len(v), 200):
        f.write("INSERT INTO _v2 VALUES " + ",\n".join(v[i:i + 200]) + ";\n")
    f.write("UPDATE challenge_players AS c SET rating2 = v.rating2, ovr = v.ovr, prev = v.prev FROM _v2 AS v "
            "WHERE c.season = v.season AND c.team = v.team AND c.kind = v.kind AND c.gsis = v.gsis;\nDROP TABLE _v2;\n")
    f.write(f"INSERT OR REPLACE INTO config(key,value) VALUES ('ppg_per_value_v2',{q(k2)});\n")
print("wrote data/v2_update.sql", file=sys.stderr)

# quick self-check on the test team
den = ts[(2022, "DEN")]
print("2022 DEN real:", den["w"], den["l"], den["t"], "value", real_value[(2022, "DEN")], file=sys.stderr)
