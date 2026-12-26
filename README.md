# Why It Trades

Public site for **Why It Trades** (@whyittrades). Live: https://worldyt.github.io/whyittrades/

Info only, not financial advice. Every number carries a source and a timestamp.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Live market catalyst terminal |
| `/prop-firms/` | Prop firm news rail and deals by trader type |
| `/quiz/` | Six-step trader type and rule-difficulty quiz |
| `/methodology/` | Sources, quiz math, affiliate disclosure |

`PROP_FIRM_NEWS_URL` in `js/config.js` is the sister-desk link. It currently points at `https://prop-firm-news.apps.grok.bot`.

## How it updates

The page reads the newest JSON from this repo and falls back to the copy shipped with the page. A Delayed banner shows if the market file is more than 3 hours old.

| What | How often | Source |
| --- | --- | --- |
| Quotes, sector heatmap, charts, Fed odds, economic calendar, crypto ranges | About every 30 minutes (`refresh-live.yml`) | Yahoo Finance, Coinbase, Kalshi, Polymarket, Forex Factory |
| Headlines and the daily brief | Six times a day, at 00:20, 04:20, 08:20, 12:20, 16:20 and 20:20 UTC (`refresh-editorial.yml`) | CNBC, Yahoo Finance, MarketWatch, Investing.com, Federal Reserve |
| Reels | Same editorial run | Public Instagram profile `@whyittrades` when it answers, otherwise `data/posts.json` |
| Prop firm files | Edited by hand | Official firm pages; validated by `scripts/test_prop_data.py` |

GitHub's free scheduler can start a few minutes late. Both refresh workflows can also be run by hand.

## Why the live `/data/` copy went stale

The live URL is **not** GitHub Pages on this repository. It is the `whyittrades/` folder of [WorldYT/WorldYT.github.io](https://github.com/WorldYT/WorldYT.github.io). That folder was last copied on 16 Dec 2026.

Two separate failures kept it stale after that:

1. `refresh-live.yml` and `refresh-editorial.yml` kept committing fresh JSON to this repo's `main`. Those commits used `GITHUB_TOKEN`, which does not start another workflow, and they never copied files to the user Pages repo.
2. `pages.yml` tried to turn on project Pages for this repo and failed every run with `Create Pages site failed. Error: Resource not accessible by integration`. This repo still has `has_pages: false`.

The page JavaScript already prefers the newer of `raw.githubusercontent.com` and the Pages `/data/` copy, so quotes could still update in the browser. The HTML, CSS, and the Pages `/data/` files themselves stayed on the 16 Dec publish.

`pages.yml` now publishes **only** `whyittrades/` on the user Pages site after pushes to `main`, after a successful refresh workflow, and hourly as a safety net. It needs a `PAGES_DEPLOY_TOKEN` secret with write access to `WorldYT/WorldYT.github.io`. Never touch the root or other folders of that repo.

Headlines are the feed titles, copied exactly, each linked to the article. The daily brief is a template. `scripts/test_editorial.py` rejects a brief that contains a number from outside those inputs.

Newsletter, affiliate, coffee, YouTube, and Prop Firm News links are constants in `js/config.js`. An empty string hides that block.

`scripts/build_site.py` is the old trading-box export. The scheduled job does not run it.
