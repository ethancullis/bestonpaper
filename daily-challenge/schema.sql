-- Best on Paper D1 schema
DROP TABLE IF EXISTS config;
DROP TABLE IF EXISTS caps;
DROP TABLE IF EXISTS team_seasons;
DROP TABLE IF EXISTS daily_order;
DROP TABLE IF EXISTS challenge_players;

CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE caps (season INTEGER PRIMARY KEY, cap REAL, min_salary REAL);

-- Every real team-season: record, playoff result, head coach, real roster value and game-by-game scores
CREATE TABLE team_seasons (
  season INTEGER, team TEXT, name TEXT, wins INTEGER, losses INTEGER, ties INTEGER,
  pf INTEGER, pa INTEGER, playoff_code INTEGER, playoff_text TEXT, coach TEXT,
  real_value REAL, games TEXT,
  PRIMARY KEY (season, team)
);

-- The shuffled list of team-seasons; day N of the game uses row N (wrapping around)
CREATE TABLE daily_order (idx INTEGER PRIMARY KEY, season INTEGER, team TEXT);

-- Everyone a GM can touch in a challenge: kind = roster (team's roster at the end of the prior season),
-- fa (free agents who signed a new deal elsewhere that offseason, team = '*'), draft (that year's class).
-- rating = what the player really did that season. Never sent to the browser before the reveal.
CREATE TABLE challenge_players (
  season INTEGER, team TEXT, kind TEXT, gsis TEXT, name TEXT, pos TEXT, grp TEXT,
  age INTEGER, exp INTEGER, cost REAL, prev_games INTEGER, prev_snap REAL, prev TEXT,
  pick INTEGER, rating REAL, rating2 REAL, ovr INTEGER, real_team TEXT, real_games INTEGER
);
CREATE INDEX cp_lookup ON challenge_players(season, team);

-- Player results (kept when data is reloaded)
CREATE TABLE IF NOT EXISTS results (
  day TEXT, anon_id TEXT, user_id TEXT, season INTEGER, team TEXT,
  avg_wins REAL, fw INTEGER, fl INTEGER, ft INTEGER, roster_value REAL,
  moves TEXT, created_at TEXT,
  PRIMARY KEY (day, anon_id)
);
CREATE INDEX IF NOT EXISTS results_day ON results(day, avg_wins);

-- Survivor and 3-Year runs (one row per run; nickname only, no account needed yet)
CREATE TABLE IF NOT EXISTS mode_runs (
  run_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,          -- 'survivor' or '3year'
  anon_id TEXT NOT NULL,       -- bop_id cookie
  user_id TEXT,                -- for sign-in later
  nickname TEXT NOT NULL,
  score REAL NOT NULL,         -- survivor: seasons survived; 3year: wins above the real team
  seasons TEXT NOT NULL,       -- JSON [{y,T,w,l,t}]
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS mode_runs_rank ON mode_runs (mode, score DESC, created_at);
CREATE INDEX IF NOT EXISTS mode_runs_anon ON mode_runs (mode, anon_id);
