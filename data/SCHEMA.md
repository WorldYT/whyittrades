# site.json contract

The site reads `data/site.json` (headlines, brief, reels), `data/live.json` (quotes, Fed odds, calendar, ranges) and `data/charts.json`. Prop Firm Edge and the quiz also read `data/prop_firms.json`, `data/deals.json`, and `data/prop_news.json`. The scheduled jobs rebuild them: `scripts/fetch_live.py` about every 30 minutes, `scripts/fetch_editorial.py` six times a day.

Headline `title` values are copied from the feed. `why` is a keyword template with no extra figures. `possible_direction` / `direction` is a keyword lean, not a call.

The trading-bot / pipeline export (`whyittrades.json`) may supply these fields, which overwrite the fallbacks:

```
{
  "generated_at": "ISO-8601 timestamp with offset",
  "headlines": [
    {
      "time": "ISO-8601",
      "title": "string",
      "source": "string",
      "url": "string or null",
      "tickers": ["SPY"],
      "possible_direction": "bullish|bearish|mixed|watch",
      "why": "string"
    }
  ],
  "calendar": [
    { "time_ct": "string, America/Chicago", "event": "string", "forecast": "string|null", "prior": "string|null" }
  ],
  "levels": [
    { "symbol": "ES", "support": 0, "resistance": 0, "note": "how the level was sourced" }
  ],
  "setups": [
    { "symbol": "TICKER", "type": "string", "entry": 0, "stop": 0, "target": 0, "status": "paper-only" }
  ]
}
```

Rules the builder enforces:

- Never invent a number. Missing data becomes an empty state with a reason.
- `possible_direction` is a possibility, not a call.
- Setups are forced to `status: "paper-only"` and `unproven: true`. Rejected PASS rows and account-sensitive notes are not published. The public list is capped.
- `data/posts.json` holds the public archive. Only published posts belong there.
