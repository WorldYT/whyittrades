# Why It Trades

Public site for **Why It Trades** (@whyittrades). Live: https://worldyt.github.io/whyittrades/

Info only, not financial advice. Every number carries a source and a timestamp.

## How it updates
- **Live data** (`data/live.json`: market snapshot, Kalshi/Polymarket Fed odds, 7-day calendar) is refreshed by the GitHub Action `refresh-live.yml` every 30 minutes (live.json plus charts.json for the interactive charts) using free public sources (`scripts/fetch_live.py`). The page reads the newest copy from this repo and falls back to its own copy.
- **Editorial data** (`data/site.json`: headlines, today's reel brief, posts) is built on the trading box by `scripts/build_site.py` from the daily export (~6:30 AM and ~4:30 PM CT) and the posted-reels log. Run `./deploy.sh`, then publish the files.
- The page shows a Delayed banner if live data is more than 3 hours old.

Hosted free on GitHub Pages as the `whyittrades/` folder of WorldYT/WorldYT.github.io. Never touch the root or other folders of that repo.
