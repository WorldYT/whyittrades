#!/usr/bin/env python3
"""Offline checks: the brief may only contain numbers that were handed to it, and titles stay verbatim."""
import os
import sys
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fetch_editorial as fe  # noqa: E402

CT = ZoneInfo("America/Chicago")
NOW = datetime(2026, 12, 16, 9, 0, tzinfo=CT)

LIVE = {
    "snapshot": [
        {"key": "idx", "name": "S&P 500", "symbol": "^GSPC", "kind": "index",
         "price": 6992.07, "prev_close": 6984.58, "change_pct": 0.11, "source": "Yahoo Finance"},
        {"key": "oil", "name": "WTI crude", "symbol": "CL=F", "kind": "commodity",
         "price": 76.67, "prev_close": 77.52, "change_pct": -1.1, "source": "Yahoo Finance"},
    ],
    "sectors": [
        {"name": "Energy", "symbol": "XLE", "change_pct": -0.4, "price": 58.32, "as_of": "2026-12-16T09:00:00-06:00"},
    ],
    "fed_odds": {
        "title": "Fed decision in Jan 2027?",
        "source": "Kalshi",
        "outcomes": [{"label": "Hike 25bps", "prob": 79.5}, {"label": "Fed maintains rate", "prob": 19.5}],
        "polymarket": {"title": "Fed Decision in January?", "source": "Polymarket",
                       "outcomes": [{"label": "25 bps increase", "prob": 79.5}]},
    },
    "calendar": [
        {"time": "2026-12-16T07:30:00-06:00", "event": "Retail Sales m/m", "impact": "High",
         "forecast": "-0.1%", "prior": "0.2%"},
    ],
}
HEADLINES = [
    {"title": "Oil holds near 4-mth lows amid supply glut concerns",
     "url": "https://finance.yahoo.com/energy/articles/oil.html", "source": "Yahoo Finance",
     "time": "2026-12-16T08:00:00-06:00"},
    {"title": "TSMC picks Texas for a new chip campus, governor says",
     "url": "https://www.example.com/tsmc", "source": "Reuters via Investing.com",
     "time": "2026-12-16T07:00:00-06:00"},
]


class BriefTests(unittest.TestCase):
    def test_brief_numbers_are_sourced_and_titles_are_exact(self):
        brief, errs = fe.build_brief(LIVE, HEADLINES, [], NOW)
        self.assertEqual(errs, [])
        self.assertIsNotNone(brief)
        quoted = [s["text"] for s in brief["stories"] if s.get("url")]
        self.assertIn(HEADLINES[0]["title"], quoted)
        self.assertIn(HEADLINES[1]["title"], quoted)
        blob = brief["headline"] + brief["could_move"] + brief["watch"]
        self.assertIn("WTI crude", blob)
        self.assertIn("-1.1%", blob)
        self.assertIn("79.5%", blob)
        self.assertIn("Forecast -0.1%.", brief["watch"])
        self.assertNotIn("99.9", blob)

    def test_unsourced_number_is_rejected(self):
        allow = fe.allow_from(LIVE, HEADLINES)
        self.assertEqual(fe.offending("WTI crude is -1.1% and Kalshi is 79.5%.", allow), [])
        self.assertEqual(fe.offending("Secret target 42.5%.", allow), ["42.5"])

    def test_direction_and_topic_do_not_invent_a_call(self):
        self.assertEqual(fe.direction_for("Oil holds near 4-mth lows"), "down")
        self.assertEqual(fe.direction_for("Stocks rally and then tumble"), "mixed")
        self.assertEqual(fe.direction_for("Governor speaks in Texas"), "unclear")
        topic, _, sentence = fe.classify("Oil holds near 4-mth lows")
        self.assertEqual(topic, "oil")
        self.assertNotRegex(sentence, r"\d")

    def test_rss_title_is_unescaped_not_rewritten(self):
        raw = b"""<?xml version="1.0"?><rss version="2.0"><channel><item>
            <title>Stock futures fall as S&amp;P 500 teeters</title>
            <link>https://www.cnbc.com/2026/12/16/markets.html</link>
            <pubDate>Wed, 16 Dec 2026 14:00:00 GMT</pubDate>
        </item></channel></rss>"""
        items = fe.parse_rss(raw, "CNBC", "Top", NOW)
        self.assertEqual(items[0]["title"], "Stock futures fall as S&P 500 teeters")
        self.assertEqual(items[0]["url"], "https://www.cnbc.com/2026/12/16/markets.html")

    def test_reuters_credit_keeps_the_article_link(self):
        raw = """<?xml version="1.0"?><rss version="2.0"><channel><item>
            <title>TSMC picks Texas for new $22.6 billion chip campus, governor says</title>
            <author>Reuters</author>
            <link>https://www.investing.com/news/stock-market-news/tsmc-example</link>
            <pubDate>2026-12-16 14:00:00</pubDate>
        </item></channel></rss>""".encode()
        items = fe.parse_rss(raw, "Investing.com", "Stocks", NOW)
        self.assertEqual(items[0]["source"], "Reuters via Investing.com")
        self.assertTrue(items[0]["url"].startswith("https://www.investing.com/"))
        self.assertIn("$22.6 billion", items[0]["title"])

    def test_merge_keeps_the_json_archive_when_instagram_is_empty(self):
        old = [{"title": "Week ahead", "url": "https://www.instagram.com/p/ABC123/", "ts": "2026-12-13T00:00:00-06:00", "type": "carousel"}]
        self.assertEqual(fe.merge_posts(old, None), old)
        self.assertEqual(fe.merge_posts(old, []), old)
        fresh = [{"title": "New reel", "url": "https://www.instagram.com/reel/NEWxyz/", "ts": "2026-12-16T00:00:00-06:00", "type": "reel"}]
        merged = fe.merge_posts(old, fresh)
        urls = [p["url"] for p in merged]
        self.assertIn(old[0]["url"], urls)
        self.assertIn(fresh[0]["url"], urls)

    def test_sector_chip_uses_only_its_own_quote(self):
        rows = fe.sector_movers(LIVE)
        self.assertEqual(rows[0]["ticker"], "XLE")
        self.assertIn("-0.4%", rows[0]["text"])
        self.assertNotIn("99", rows[0]["text"])


if __name__ == "__main__":
    unittest.main()
