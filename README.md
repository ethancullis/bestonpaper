# Best on Paper

A sports "what if" GM game. Take over a real team in a real offseason, make the calls with every player's name hidden, then play the season snap by snap and see how your roster does against what really happened.

First scenario: Denver, 2022 offseason.

## What's here

| Path | What it is |
|---|---|
| `index.html` | The whole site in one file. This is what gets hosted. |
| `src/head.html` | Page markup and styles |
| `src/engine.js` | Play-by-play game engine, calibrated to 2022 NFL play-by-play |
| `src/app2.js` | Game screens, roster logic, season sim |
| `data/den2022.json` | Full pipeline output for the Denver 2022 scenario |
| `data/den2022.slim.json` | The subset the page embeds |
| `pipeline/build_data.py` | Builds the scenario data from nflverse files |
| `build.py` | Assembles `index.html` from `src/` and `data/` |

## Rebuilding

1. Download the nflverse files into a folder (e.g. `raw/`) from `https://github.com/nflverse/nflverse-data/releases/download/`:
   `stats_player/stats_player_reg_{2018..2022}.csv`, `stats_player/stats_player_week_2022.csv`,
   `combine/combine.csv`, `draft_picks/draft_picks.csv`, `pbp/play_by_play_2022.csv.gz`
2. `python3 pipeline/build_data.py raw data/den2022.json`
3. Trim to the slim file (players, Denver + opponents in `teams`, `schedule`, `den_targets`, `den_carries`, `league`)
4. `python3 build.py`

## Data notes

NFL stats, team strengths and the play model come from nflverse. College stat lines, cap figures and scheme-fit grades are hand-entered. A few sack totals from play-by-play differ slightly from official counts.

## Hosting

Static site, no build step needed on the host. On Cloudflare Pages: connect this repo, framework preset "None", build command empty, output directory `/`.
