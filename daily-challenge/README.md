# Best on Paper

The daily NFL GM challenge. One real team-season a day, the same for everyone, one try each, new team at midnight US Eastern.

## What's in here

- `public/` the site (plain HTML, CSS and JavaScript)
- `src/index.js` the Worker API: `/api/today` and `/api/submit`. Player names stay on the server until a season has been played.
- `schema.sql` the D1 tables
- `data/seed.sql` the game data, already built (320 team-seasons, 2016 to 2025)
- `scripts/prep_data.py` rebuilds `data/seed.sql` from nflverse (needs `pip install nflreadpy pandas pyarrow`)
- `wrangler.jsonc` points at the D1 database `bestonpaper-db` and the bestonpaper.com domains

## Commands

```
npm install
npm run dev         # loads the data into a local database and serves the game at http://localhost:8787
npm run load-data   # loads the data into the real bestonpaper-db database (does not touch the live site)
npm run preview     # uploads a preview version with its own link; the live site stays as it is
npm run deploy      # replaces what's live on bestonpaper.com with the game
```

`load-data` rewrites about 55,000 rows, so on the D1 free plan run it at most once a day. Player results are kept when the data is reloaded.

## How the season is simulated

1. Every player gets a rating for each season from the share of snaps he really played and how productive he was for his position (EPA per play for quarterbacks).
2. A roster's value is the weighted sum of its best players at each spot: 1 QB, 1 RB, 3 WR, 1 TE, 5 OL, 4 DL, 3 LB, 3 CB, 2 S. The QB counts most.
3. Your roster's value minus the real roster's value becomes points per game (2.47 points per unit, fit on all 320 team-seasons).
4. Each real game gets that change added to its real final margin, plus random noise (standard deviation 6 points), 1,000 times over. With no change, a team lands within about 0.7 wins of its real record on average.

Tuning knobs: `SIM_SD` and `SIM_RUNS` in `wrangler.jsonc`, the slot weights in `src/index.js` and `scripts/prep_data.py` (keep them the same in both).

Data: nflverse (CC-BY 4.0), contract figures via Over The Cap.
