# Why It Trades

Public site for **Why It Trades** (@whyittrades). Live: https://worldyt.github.io/whyittrades/

Info only, not financial advice. Every number carries a source and a timestamp.

## How it updates
The page reads the newest JSON from this repo and falls back to the copy shipped with the page. A Delayed banner shows if the market file is more than 3 hours old.

| What | How often | Source |
| --- | --- | --- |
| Quotes, sector heatmap, charts, Fed odds, economic calendar, crypto ranges | About every 30 minutes (`refresh-live.yml`) | Yahoo Finance, Coinbase, Kalshi, Polymarket, Forex Factory |
| Headlines and the daily brief | Six times a day, at 00:20, 04:20, 08:20, 12:20, 16:20 and 20:20 UTC (`refresh-editorial.yml`) | CNBC, Yahoo Finance, MarketWatch, Investing.com, Federal Reserve |
| Reels | Same editorial run | Public Instagram profile `@whyittrades` when it answers, otherwise `data/posts.json` |

GitHub's free scheduler can start a few minutes late. Both workflows can also be run by hand.

Headlines are the feed titles, copied exactly, each linked to the article. Reuters and AP do not publish an open RSS feed this runner can read (Reuters returns 401, AP returns 403). When Investing.com credits Reuters or AP on an item, the card says so and links to that Investing.com article.

The daily brief is a template. It may repeat a live quote, a Fed probability, a calendar forecast, or a headline title. It does not add any other figure. `scripts/test_editorial.py` rejects a brief that contains a number from outside those inputs.

Newsletter, affiliate, and the coffee link are constants at the top of `app.js` (`NEWSLETTER_URL`, `AFFILIATE_URL`, `AFFILIATE_LABEL`, `SUPPORT_URL`). An empty string hides that block. No addresses are stored on this site.

`scripts/build_site.py` is the old trading-box export. The scheduled job does not run it.

Hosted free on GitHub Pages as the `whyittrades/` folder of WorldYT/WorldYT.github.io. Never touch the root or other folders of that repo.
