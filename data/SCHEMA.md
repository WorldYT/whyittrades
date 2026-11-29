# site.json contract

`app.js` reads only `data/site.json`. Rebuild it with `python3 build_data.py`.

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
