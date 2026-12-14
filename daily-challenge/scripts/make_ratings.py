"""Write Best on Paper ratings as static files the Worker reads (no database writes needed).

daily-challenge/ratings/<season>.json maps each player id (gsis) to [rating2, ovr]:
  rating2  the value the season is played on (75% how he really played, 25% his rating going in)
  ovr      the 40-99 rating shown on the page (last season against his position; rookies projected)
These files are static assets the public can't reach (/daily-challenge/* is a 404).
Built from data/seed.sql, which prep_data.py writes.
"""
import json, os, sqlite3, collections
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
db = sqlite3.connect(":memory:")
db.executescript(open(os.path.join(here, "schema.sql")).read())
db.executescript(open(os.path.join(here, "data", "seed.sql")).read())
out = collections.defaultdict(dict)
for season, gsis, r2, ovr in db.execute("SELECT season, gsis, rating2, ovr FROM challenge_players"):
    if r2 is None and ovr is None:
        continue
    out[season][gsis] = [None if r2 is None else round(r2, 5), ovr]
d = os.path.join(here, "ratings")
os.makedirs(d, exist_ok=True)
for season, m in sorted(out.items()):
    with open(os.path.join(d, f"{season}.json"), "w") as f:
        json.dump(m, f, separators=(",", ":"), sort_keys=True)
k = db.execute("SELECT value FROM config WHERE key = 'ppg_per_value_v2'").fetchone()
print("seasons", len(out), "players", sum(len(m) for m in out.values()), "k_v2", k and k[0])
