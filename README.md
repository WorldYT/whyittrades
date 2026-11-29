# Why It Trades

Public site for **Why It Trades** (`@whyittrades`): market-moving headlines with what they could move, an economic calendar, Fed hike/cut odds, range extremes, and an archive of published posts.

Live URL (working now): **https://raw.githack.com/WorldYT/whyittrades/main/index.html**

Intended GitHub Pages URL, once Pages is switched on for this repo: **https://worldyt.github.io/whyittrades/**

The site files are already on `main`. The first Actions deploys could not create the Pages site (`Resource not accessible by integration`). To turn on the github.io URL: in the repo, Settings → Pages → Build and deployment → Source: GitHub Actions, then re-run the “Deploy GitHub Pages” workflow. Until then, use the githack URL. Do not edit the Instagram bio from this repo.

This is market information, **not financial advice**. Every number on the page needs a source and a timestamp. If one is missing, the site shows a labelled empty state instead of inventing it. Directions are possibilities, not trade calls. Scanner ideas, when shown, are labelled paper-only and unproven.

## What is on the page

- Today’s sourced headlines, each with tickers and a possible direction
- Kalshi market-implied odds for the next FOMC decision
- An economic calendar in America/Chicago time (CPI, jobs, FOMC, ISM, and other high-impact prints when the source has them)
- Key levels / recent range extremes, only as the source labelled them
- A market tape of last regular-session closes
- Treasury curve, House periodic transaction report filings (who filed, not what they traded)
- Upcoming earnings, when the Nasdaq calendar has them
- A short paper-research list when the daily export includes it
- An archive of published reels and posts (empty until something is live)

## How the data updates

The site is static. The browser only reads `data/site.json`.

On the build box, from this folder:

```bash
./deploy.sh
```

That one command:

1. Rebuilds `data/site.json` from sourced inputs (never invents figures).
2. Publishes the static files to the `WorldYT/whyittrades` GitHub repository, which GitHub Pages serves.

`build_data.py` alone rebuilds the JSON without publishing.

The trading-bot export at `/workspace/intel/export/whyittrades.json` (read-only; never edit it in place) refreshes about **6:30 AM CT** and **4:30 PM CT**. To force a fresh copy: `cd /workspace/intel && python3 -m intel.export_whyittrades --force`. Then run `./deploy.sh`. `possible_direction` in that file is keyword-based and can be wrong; the builder keeps it only as a soft "possible" tag when the `why` field supports it, otherwise it is dropped.


Inputs, in order for headlines / calendar / levels / setups:

1. The trading-bot daily export at `/workspace/intel/export/whyittrades.json`, when it exists
2. `/workspace/fin-channel/pipeline/data/whyittrades.json`, when it exists
3. Public, sourced fields from the intel lab (read-only): Forex Factory calendar, Treasury yields, Yahoo daily closes, Farside ETF flows, CoinGecko, House Clerk PTR filings, official Fed calendar, Kalshi public API

Published posts are added to `data/posts.json` and picked up on the next rebuild. Do not list an unposted draft.

The Instagram bio is not changed by this repo or these scripts.

## Local preview

```bash
python3 -m http.server 8080 --directory /workspace/fin-channel/site
```

Then open `http://127.0.0.1:8080/`.
