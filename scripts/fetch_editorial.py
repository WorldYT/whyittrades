#!/usr/bin/env python3
"""Headlines, a templated daily brief, and the reels list -> data/site.json.

Stdlib only. Quotes headline titles exactly and links to the article we read.
The brief may use only figures already present in data/live.json, the headline
titles, and the economic calendar. If a check finds any other number, the
previous brief is kept.

Reuters and AP do not offer a working open RSS feed from this runner (the old
Reuters feeds return 401, AP returns 403). Reuters-credited items are taken
from Investing.com's stock-market feed, and the link points at that article.
Instagram's public profile is tried once per run; if it does not answer, the
reels list stays data/posts.json.
"""
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from fetch_live import CT, now_ct, yahoo  # noqa: E402

D = os.path.join(HERE, "..", "data")
SITE_PATH = os.path.join(D, "site.json")
POSTS_PATH = os.path.join(D, "posts.json")
LIVE_PATH = os.path.join(D, "live.json")
UA = {"User-Agent": "Mozilla/5.0 (compatible; WhyItTradesBot/1.0; +https://worldyt.github.io/whyittrades/)"}
DELETED = {"Dg4_oIYkeQK"}  # clipped carousel, removed from Instagram
MAX_AGE = timedelta(hours=72)
FED_AGE = timedelta(days=14)

FEEDS = [
    ("CNBC", "Top", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114"),
    ("CNBC", "Finance", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664"),
    ("CNBC", "Economy", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258"),
    ("Yahoo Finance", "Markets", "https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC,%5EIXIC,%5EDJI,CL%3DF,GC%3DF,BTC-USD,%5ETNX&region=US&lang=en-US"),
    ("Yahoo Finance", "Names", "https://feeds.finance.yahoo.com/rss/2.0/headline?s=NVDA,AAPL,MSFT,TSLA,AMZN,META&region=US&lang=en-US"),
    ("MarketWatch", "Pulse", "https://feeds.marketwatch.com/marketwatch/marketpulse/"),
    ("Investing.com", "Stocks", "https://www.investing.com/rss/news_25.rss"),
    ("Federal Reserve", "Press", "https://www.federalreserve.gov/feeds/press_all.xml"),
]

MARKET_RE = re.compile(
    r"\b(stock|stocks|market|markets|fed|fomc|powell|rate|rates|inflation|cpi|ppi|pce|"
    r"jobs|payroll|oil|crude|gold|bitcoin|crypto|nasdaq|dow|s&p|yield|treasury|bank|"
    r"shares|futures|recession|tariff|earnings|nvidia|chip|bond|dollar|index|etf|"
    r"rally|slump|wall street|investor)\b",
    re.I,
)
FED_RE = re.compile(r"\b(fomc|federal funds|monetary policy|interest rate|inflation|beige book|financial stability)\b", re.I)
DOWN_RE = re.compile(
    r"\b(plunge[sd]?|crash(?:es|ed)?|tumble[sd]?|slump[sd]?|sinks?|fell|falls?|falling|"
    r"drop(?:s|ped)?|slides?|sliding|slid|sell-?off|losses|miss(?:es|ed)?|layoffs?|"
    r"recession|bearish|lows?|warning|fears|halt(?:s|ed)?|bankruptcy)\b",
    re.I,
)
UP_RE = re.compile(
    r"\b(surge[sd]?|soar(?:s|ed)?|jump(?:s|ed)?|rally|rallies|gains?|rises?|rising|rose|"
    r"record|beats?|upgrade[sd]?|highs?|bullish)\b",
    re.I,
)
TICKER_OK = {
    "NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "GOOGL", "META", "NFLX", "AVGO", "AMD",
    "INTC", "ORCL", "CRM", "PLTR", "COIN", "MSTR", "BA", "JPM", "GS", "XOM", "CVX",
    "WMT", "DIS", "UBER", "ASML", "TSM", "CRWV", "NBIS", "CEG", "IREN", "APLD",
    "DLR", "EQIX", "GEV", "QQQ", "SPY", "XLE", "XLF",
}
NAME_TICKER = [
    ("nvidia", "NVDA"), ("apple", "AAPL"), ("microsoft", "MSFT"), ("tesla", "TSLA"),
    ("amazon", "AMZN"), ("alphabet", "GOOGL"), ("google", "GOOGL"), ("meta platforms", "META"),
    ("broadcom", "AVGO"), ("oracle", "ORCL"), ("palantir", "PLTR"), ("coinbase", "COIN"),
    ("microstrategy", "MSTR"), ("jpmorgan", "JPM"), ("goldman", "GS"), ("exxon", "XOM"),
    ("chevron", "CVX"), ("coreweave", "CRWV"), ("constellation energy", "CEG"),
    ("taiwan semiconductor", "TSM"), ("tsmc", "TSM"), ("asml", "ASML"),
]
RULES = [
    ("oil", re.compile(r"\b(oil|crude|wti|brent|opec)\b", re.I), ["CL=F"],
     "The headline mentions oil. Moves in crude can carry energy stocks one way and fuel users such as airlines the other way."),
    ("inflation", re.compile(r"\b(cpi|ppi|pce|inflation)\b", re.I), ["^TNX", "GC=F"],
     "The headline mentions inflation. A surprise versus the forecast can move Fed odds, and with them growth stocks, the dollar, gold and crypto."),
    ("jobs", re.compile(r"\b(payrolls?|nonfarm|non-farm|jobless|unemployment|jobs report)\b", re.I), ["^TNX"],
     "The headline mentions the labor market. Hotter jobs data can push Fed odds up and pressure rate-sensitive assets; a softer print can do the reverse."),
    ("fed", re.compile(r"\b(fed|fomc|powell|rate hike|rate cut|interest rates?)\b", re.I), ["^TNX", "GC=F"],
     "The headline mentions the Fed or interest rates. That can move bond yields, the dollar, gold, stocks and crypto together."),
    ("crypto", re.compile(r"\b(bitcoin|ether|ethereum|crypto)\b", re.I), ["BTC-USD", "ETH-USD"],
     "The headline mentions crypto. Any follow-through would be in the coins and in listed proxies."),
    ("tech", re.compile(r"\b(nvidia|semiconductor|chipmakers?|chips?|artificial intelligence|nasdaq)\b", re.I), ["^IXIC"],
     "The headline mentions tech or chips. Those stories often show up in the Nasdaq."),
    ("banks", re.compile(r"\b(banks?|jpmorgan|goldman|yields?|treasur(?:y|ies)|bonds?)\b", re.I), ["^TNX"],
     "The headline mentions banks, bonds or yields. Those can move financials and rate-sensitive stocks."),
    ("trade", re.compile(r"\b(tariffs?|trade war|sanctions)\b", re.I), ["^GSPC"],
     "The headline mentions trade policy. That can move the broad indexes and the companies named in the story."),
]
WIRE = {"reuters": "Reuters", "associated press": "AP", "ap": "AP"}


def fmt_num(n, places=4):
    s = f"{abs(float(n)):.{places}f}".rstrip("0").rstrip(".")
    return s if s else "0"


def shown_price(n, kind):
    places = 3 if kind == "rate" else (2 if abs(float(n)) >= 1 else 4)
    return fmt_num(n, places)


def fmt_signed(n):
    n = float(n)
    sign = "+" if n > 0 else ("-" if n < 0 else "")
    return sign + fmt_num(n)


def fmt_price(n, kind):
    s = shown_price(n, kind)
    whole, _, frac = s.partition(".")
    body = f"{int(whole):,}" + (("." + frac) if frac else "")
    if kind == "rate":
        return body + "%"
    if kind in ("commodity", "crypto"):
        return "$" + body
    return body


def fmt_ct(dt):
    local = dt.astimezone(CT)
    hour = local.strftime("%I").lstrip("0") or "12"
    return f"{local.strftime('%b')} {local.day}, {local.year}, {hour}:{local.strftime('%M %p')} CT"


def load_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def local(tag):
    return tag.rsplit("}", 1)[-1] if tag else ""


def child_text(item, name):
    for el in item:
        if local(el.tag) == name and el.text:
            return el.text.strip()
    return ""


def parse_time(raw):
    if not raw:
        return None
    raw = raw.strip()
    try:
        dt = parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(CT)
    except Exception:
        pass
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%SZ"):
        try:
            dt = datetime.strptime(raw, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(CT)
        except Exception:
            continue
    return None


def clean_title(raw):
    text = html.unescape(raw or "")
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\s+", " ", text).strip()


def relevant(title, source, feed_name):
    if source == "Federal Reserve":
        return bool(FED_RE.search(title))
    if MARKET_RE.search(title):
        return True
    return source == "CNBC" and feed_name in ("Finance", "Economy")


def publisher(url, fallback):
    host = urllib.parse.urlparse(url).netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    known = {
        "cnbc.com": "CNBC",
        "finance.yahoo.com": "Yahoo Finance",
        "uk.finance.yahoo.com": "Yahoo Finance",
        "news.yahoo.com": "Yahoo Finance",
        "marketwatch.com": "MarketWatch",
        "investing.com": "Investing.com",
        "federalreserve.gov": "Federal Reserve",
    }
    return known.get(host, host or fallback)


def source_label(feed_source, author, url):
    wire = WIRE.get((author or "").strip().lower())
    where = publisher(url, feed_source)
    if wire:
        return f"{wire} via {where}"
    return where


def parse_rss(raw, feed_source, feed_name, now):
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    root = ET.fromstring(raw)
    items = []
    for item in root.iter():
        if local(item.tag) != "item":
            continue
        title = clean_title(child_text(item, "title"))
        link = child_text(item, "link")
        if len(title) < 12 or not link.lower().startswith("http"):
            continue
        if "news.google.com" in link:
            continue
        when = parse_time(child_text(item, "pubDate") or child_text(item, "date"))
        author = child_text(item, "author") or child_text(item, "creator")
        label = source_label(feed_source, author, link)
        age_limit = FED_AGE if feed_source == "Federal Reserve" else MAX_AGE
        if when is not None and now - when > age_limit:
            continue
        if not relevant(title, feed_source, feed_name):
            continue
        items.append({
            "title": title,
            "url": link,
            "source": label,
            "time": when.isoformat(timespec="seconds") if when else None,
            "_feed": feed_source,
        })
    items.sort(key=lambda r: r["time"] or "", reverse=True)
    return items[:25]


def fetch_bytes(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(2_000_000)


def fetch_headlines(now):
    groups = {}
    errors = []
    for source, name, url in FEEDS:
        try:
            got = parse_rss(fetch_bytes(url), source, name, now)
        except Exception as e:
            errors.append(f"{source} {name}: {type(e).__name__}")
            continue
        groups.setdefault(source, [])
        seen = {re.sub(r"[^a-z0-9]+", "", x["title"].lower()) for x in groups[source]}
        for item in got:
            key = re.sub(r"[^a-z0-9]+", "", item["title"].lower())
            if key in seen:
                continue
            seen.add(key)
            groups[source].append(item)
    # Round-robin so one wire does not fill the page, then newest first.
    picked, seen = [], set()
    for bucket in groups.values():
        bucket.sort(key=lambda r: r["time"] or "", reverse=True)
    ordered = []
    for source, _, _ in FEEDS:
        if groups.get(source) and groups[source] not in ordered:
            ordered.append(groups[source])
    while len(picked) < 12 and any(ordered):
        nxt = []
        for bucket in ordered:
            if bucket and len(picked) < 12:
                item = bucket.pop(0)
                key = re.sub(r"[^a-z0-9]+", "", item["title"].lower())
                if key not in seen:
                    seen.add(key)
                    picked.append(item)
            if bucket:
                nxt.append(bucket)
        ordered = nxt
    picked.sort(key=lambda r: r["time"] or "", reverse=True)
    for item in picked:
        item.pop("_feed", None)
    return picked, errors


def direction_for(title):
    down, up = bool(DOWN_RE.search(title)), bool(UP_RE.search(title))
    if up and down:
        return "mixed"
    if up:
        return "up"
    if down:
        return "down"
    return "unclear"


def classify(title):
    for topic, cre, syms, sentence in RULES:
        if cre.search(title):
            return topic, syms, sentence
    return "none", [], "No clear market link in the title. This note does not add a trade."


def mentioned_tickers(title):
    found = []
    low = title.lower()
    for name, ticker in NAME_TICKER:
        if re.search(r"\b" + re.escape(name) + r"\b", low) and ticker not in found:
            found.append(ticker)
    for m in re.finditer(r"\$([A-Z]{1,5})\b", title):
        t = m.group(1)
        if t in TICKER_OK and t not in found:
            found.append(t)
    for m in re.finditer(r"\b([A-Z]{2,5})\b", title):
        t = m.group(1)
        if t in TICKER_OK and t not in found:
            found.append(t)
    return found[:6]


def number_tokens(text):
    return [m.group(0).replace(",", "") for m in re.finditer(r"\d[\d,]*(?:\.\d+)?", text or "")]


def allow_from(live, headlines):
    allow = set()

    def add_text(s):
        for tok in number_tokens(s):
            allow.add(tok)

    def add_num(n):
        if isinstance(n, (int, float)) and not isinstance(n, bool):
            allow.add(fmt_num(n))

    for row in live.get("snapshot") or []:
        if isinstance(row.get("price"), (int, float)):
            allow.add(shown_price(row["price"], row.get("kind")))
        add_num(row.get("change_pct"))
        add_num(row.get("prev_close"))
        add_text(row.get("name"))
    fed = live.get("fed_odds") or {}
    add_text(fed.get("title"))
    add_text(fed.get("sub_title"))
    for o in fed.get("outcomes") or []:
        add_num(o.get("prob"))
        add_text(o.get("label"))
    poly = fed.get("polymarket") or {}
    add_text(poly.get("title"))
    for o in poly.get("outcomes") or []:
        add_num(o.get("prob"))
        add_text(o.get("label"))
    for ev in live.get("calendar") or []:
        add_text(ev.get("event"))
        add_text(ev.get("forecast"))
        add_text(ev.get("prior"))
        add_text(ev.get("impact"))
    for h in headlines:
        add_text(h.get("title"))
        add_text(h.get("source"))
    return allow


def offending(text, allow):
    return [t for t in number_tokens(text) if t not in allow]


def snapshot_rows(live):
    rows = []
    for r in live.get("snapshot") or []:
        if isinstance(r.get("price"), (int, float)) and isinstance(r.get("change_pct"), (int, float)):
            rows.append(r)
    return rows


def build_brief(live, headlines, posts, now):
    """Templated brief. Returns (brief, errors). errors non-empty means do not publish it."""
    stories = []
    rows = snapshot_rows(live)
    for r in sorted(rows, key=lambda x: abs(x["change_pct"]), reverse=True)[:4]:
        icon = "▲" if r["change_pct"] > 0 else ("▼" if r["change_pct"] < 0 else "•")
        stories.append({
            "icon": icon,
            "text": f"{r['name']} {fmt_signed(r['change_pct'])}% to {fmt_price(r['price'], r.get('kind'))} versus the prior close",
            "sources": r.get("source") or "market data",
        })
    fed = live.get("fed_odds") or {}
    outs = [o for o in (fed.get("outcomes") or []) if isinstance(o.get("prob"), (int, float)) and o.get("label")]
    if outs:
        top = outs[0]
        extra = ""
        if len(outs) > 1:
            extra = f"; {outs[1]['label']} {fmt_num(outs[1]['prob'])}%"
        stories.append({
            "icon": "%",
            "text": f"Kalshi, {fed.get('title') or 'Fed decision'}: {top['label']} {fmt_num(top['prob'])}%{extra}",
            "sources": fed.get("source") or "Kalshi",
        })
    poly = fed.get("polymarket") or {}
    pouts = [o for o in (poly.get("outcomes") or []) if isinstance(o.get("prob"), (int, float)) and o.get("label")]
    if pouts:
        stories.append({
            "icon": "%",
            "text": f"Polymarket, {poly.get('title') or 'Fed decision'}: {pouts[0]['label']} {fmt_num(pouts[0]['prob'])}%",
            "sources": poly.get("source") or "Polymarket",
        })
    for h in headlines[:3]:
        stories.append({"icon": "“", "text": h["title"], "url": h["url"], "sources": h["source"]})

    snap = {r["symbol"]: r for r in rows}
    bits, used = [], set()
    for h in headlines:
        topic, syms, sentence = classify(h["title"])
        if topic == "none" or topic in used:
            continue
        rel = next((snap[s] for s in syms if s in snap), None)
        if rel:
            bits.append(
                f"{sentence} {rel['name']} is {fmt_signed(rel['change_pct'])}% versus the prior close ({rel.get('source') or 'market data'}). Possibility, not a call."
            )
        else:
            bits.append(sentence + " Possibility, not a call.")
        used.add(topic)
        if len(bits) >= 2:
            break
    if outs and "fed" not in used:
        bits.append(
            f"Kalshi prices {outs[0]['label']} at {fmt_num(outs[0]['prob'])}%. A data surprise could change that price. Possibility, not a call."
        )
    if not bits:
        if rows:
            top = max(rows, key=lambda r: abs(r["change_pct"]))
            bits.append(
                f"The largest move in the snapshot is {top['name']} at {fmt_signed(top['change_pct'])}% versus the prior close ({top.get('source') or 'market data'}). That is the tape, not a forecast."
            )
        else:
            bits.append("No live quotes were available, so this brief does not state a price.")

    watch = "No high or medium impact US release is on the calendar feed right now."
    upcoming = []
    for ev in live.get("calendar") or []:
        try:
            t = datetime.fromisoformat(ev["time"])
        except Exception:
            continue
        if t.tzinfo is None:
            t = t.replace(tzinfo=CT)
        if t >= now - timedelta(hours=3):
            upcoming.append(ev)
    if upcoming:
        ev = upcoming[0]
        watch = f"Next on the US calendar: {ev.get('event')} ({ev.get('impact')} impact, Forex Factory)."
        if ev.get("forecast"):
            watch += f" Forecast {ev['forecast']}."
        if ev.get("prior"):
            watch += f" Prior {ev['prior']}."

    lead_bits = []
    if rows:
        a = max(rows, key=lambda r: abs(r["change_pct"]))
        lead_bits.append(f"{a['name']} {fmt_signed(a['change_pct'])}% to {fmt_price(a['price'], a.get('kind'))}")
    if outs:
        lead_bits.append(f"Kalshi {outs[0]['label']} {fmt_num(outs[0]['prob'])}%")
    if not lead_bits and headlines:
        lead_bits.append(headlines[0]["title"])
    headline = ". ".join(lead_bits) + ("." if lead_bits else "Market brief")

    reel = next((p.get("url") for p in posts if p.get("url")), None)
    brief = {
        "item": "auto-brief",
        "kind": "template",
        "headline": headline,
        "stories": stories,
        "could_move": " ".join(bits),
        "watch": watch,
        "posted_at": now.isoformat(timespec="seconds"),
        "posted_at_ct": fmt_ct(now),
        "url": reel,
        "note": "Templated from live quotes and RSS titles. No figure is added beyond those sources.",
    }
    allow = allow_from(live, headlines)
    bad = []
    for field in (brief["headline"], brief["could_move"], brief["watch"]):
        bad += offending(field, allow)
    for s in stories:
        bad += offending(s.get("text"), allow)
    if bad:
        return None, ["brief rejected, unsourced number(s): " + ", ".join(sorted(set(bad)))]
    return brief, []


def quote_movers(headlines, now):
    wanted = []
    for h in headlines:
        for t in mentioned_tickers(h["title"]):
            if t not in wanted:
                wanted.append(t)
            if len(wanted) >= 5:
                break
        if len(wanted) >= 5:
            break
    movers = []
    for t in wanted:
        try:
            q = yahoo(t)
        except Exception:
            continue
        text = f"{t} {fmt_signed(q['change_pct'])}% (last {fmt_price(q['price'], 'stock')})"
        allow = {fmt_num(q["change_pct"]), shown_price(q["price"], "stock")}
        if offending(text, allow):
            continue
        movers.append({
            "ticker": t,
            "text": text,
            "source": q.get("source") or "Yahoo Finance",
            "as_of": q.get("as_of") or now.isoformat(timespec="seconds"),
            "direction": "down" if q["change_pct"] < 0 else ("up" if q["change_pct"] > 0 else "flat"),
        })
    return movers


def sector_movers(live):
    rows = []
    for r in live.get("sectors") or []:
        if not isinstance(r.get("change_pct"), (int, float)) or not isinstance(r.get("price"), (int, float)):
            continue
        text = f"{r['symbol']} {fmt_signed(r['change_pct'])}% (last {fmt_price(r['price'], 'stock')})"
        allow = {fmt_num(r["change_pct"]), shown_price(r["price"], "stock")}
        if offending(text, allow):
            continue
        rows.append({
            "ticker": r["symbol"],
            "text": text,
            "source": "Yahoo Finance (S&P sector ETF)",
            "as_of": r.get("as_of"),
            "direction": "down" if r["change_pct"] < 0 else ("up" if r["change_pct"] > 0 else "flat"),
            "_abs": abs(r["change_pct"]),
        })
    rows.sort(key=lambda r: r["_abs"], reverse=True)
    for r in rows:
        r.pop("_abs", None)
    return rows


def annotate(headlines, live):
    snap = {r["symbol"]: r for r in snapshot_rows(live)}
    out = []
    for h in headlines:
        topic, syms, sentence = classify(h["title"])
        related = []
        for s in syms:
            r = snap.get(s)
            if not r:
                continue
            related.append({
                "name": r["name"],
                "symbol": r["symbol"],
                "change_pct": r["change_pct"],
                "price": r["price"],
                "kind": r.get("kind"),
                "source": r.get("source"),
                "as_of": r.get("as_of"),
            })
        out.append({
            "title": h["title"],
            "url": h["url"],
            "source": h["source"],
            "time": h.get("time"),
            "tickers": mentioned_tickers(h["title"]),
            "direction": direction_for(h["title"]),
            "why": "Possibility, not a call. " + sentence,
            "related": related[:2],
        })
    return out


def code_of(url):
    m = re.search(r"/(?:p|reel)/([\w-]+)", url or "")
    return m.group(1) if m else None


def merge_posts(existing, fresh):
    """Union by shortcode. An empty or missing fetch keeps the file on disk."""
    if not fresh:
        return list(existing)
    by = {}
    for p in existing:
        c = code_of(p.get("url"))
        if c and c not in DELETED:
            by[c] = p
    for p in fresh:
        c = code_of(p.get("url"))
        if not c or c in DELETED:
            continue
        old = by.get(c, {})
        merged = dict(old)
        merged.update({k: v for k, v in p.items() if v not in (None, "")})
        if old.get("title") and (not p.get("title") or p.get("title") == c):
            merged["title"] = old["title"]
        if old.get("caption") and not p.get("caption"):
            merged["caption"] = old["caption"]
        by[c] = merged
    out = [p for p in by.values() if code_of(p.get("url")) not in DELETED]
    out.sort(key=lambda p: p.get("ts") or "", reverse=True)
    return out[:30]


def fetch_instagram():
    url = "https://i.instagram.com/api/v1/users/web_profile_info/?username=whyittrades"
    headers = dict(UA)
    headers["X-IG-App-ID"] = "936619743392459"
    headers["Accept"] = "application/json"
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
    except Exception as e:
        return None, f"instagram: {type(e).__name__}"
    user = (data.get("data") or {}).get("user") or {}
    edges = ((user.get("edge_owner_to_timeline_media") or {}).get("edges")) or []
    posts = []
    for edge in edges:
        node = edge.get("node") or {}
        short = node.get("shortcode")
        taken = node.get("taken_at_timestamp")
        if not short or not taken or short in DELETED:
            continue
        caps = ((node.get("edge_media_to_caption") or {}).get("edges")) or []
        caption = ""
        if caps:
            caption = ((caps[0].get("node") or {}).get("text")) or ""
        title = caption.strip().splitlines()[0].strip() if caption.strip() else short
        at = datetime.fromtimestamp(int(taken), timezone.utc).astimezone(CT)
        product = node.get("product_type") or ""
        is_video = bool(node.get("is_video"))
        if product == "clips" or (is_video and node.get("__typename") == "GraphVideo"):
            kind, path = "reel", "reel"
        elif node.get("__typename") == "GraphSidecar":
            kind, path = "carousel", "p"
        else:
            kind, path = ("reel" if is_video else "post"), ("reel" if is_video else "p")
        posts.append({
            "title": title[:240],
            "url": f"https://www.instagram.com/{path}/{short}/",
            "date": f"{at.strftime('%b')} {at.day}, {at.year}",
            "ts": at.isoformat(timespec="seconds"),
            "type": kind,
            "caption": " ".join(caption.split())[:220] if caption else None,
        })
    if not posts:
        return None, "instagram: empty profile"
    return posts, None


def coinbase_ranges(now):
    out = []
    for sym, prod in (("BTC", "BTC-USD"), ("ETH", "ETH-USD"), ("SOL", "SOL-USD"), ("XRP", "XRP-USD"), ("DOGE", "DOGE-USD")):
        try:
            raw = fetch_bytes(f"https://api.exchange.coinbase.com/products/{prod}/stats", timeout=15)
            s = json.loads(raw.decode("utf-8", "replace"))
            hi, lo, last = float(s["high"]), float(s["low"]), float(s["last"])
        except Exception:
            continue
        if hi <= lo:
            continue
        out.append({
            "symbol": sym,
            "support": lo,
            "resistance": hi,
            "last": last,
            "note": "Coinbase session low and high. Range extremes from the exchange stats, not tested support or resistance.",
            "source": "Coinbase Exchange",
            "as_of": now.isoformat(timespec="seconds"),
        })
    return out


def ranges_from_live(live, prev, now):
    got = live.get("ranges")
    if isinstance(got, list) and got:
        return got
    fresh = coinbase_ranges(now)
    if fresh:
        return fresh
    return prev.get("levels") or []


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=1, ensure_ascii=False)
        f.write("\n")


def main():
    now = now_ct()
    prev = load_json(SITE_PATH, {})
    live = load_json(LIVE_PATH, {})
    post_file = load_json(POSTS_PATH, {})
    existing_posts = post_file.get("posts") or prev.get("posts") or []

    headlines, errors = fetch_headlines(now)
    headlines_stale = False
    if headlines:
        news_at = now
    elif prev.get("news"):
        headlines = [{k: h.get(k) for k in ("title", "url", "source", "time")} for h in prev["news"]]
        headlines = [h for h in headlines if h.get("title") and h.get("url")]
        headlines_stale = True
        raw_at = prev.get("news_fetched_at") or prev.get("generated_at")
        try:
            news_at = datetime.fromisoformat(raw_at)
        except Exception:
            news_at = now
        errors.append("headlines: kept previous")
    else:
        news_at = now
        headlines_stale = True

    ig_posts, ig_err = fetch_instagram()
    if ig_err:
        errors.append(ig_err)
    posts = merge_posts(existing_posts, ig_posts)
    reels_source = (
        "Instagram public profile @whyittrades"
        if ig_posts
        else "data/posts.json (Instagram public profile did not respond)"
    )

    brief, brief_errs = build_brief(live, headlines, posts, now)
    errors += brief_errs
    if brief is None:
        brief = prev.get("brief")
        errors.append("brief: kept previous")

    try:
        named = quote_movers(headlines, now)
    except Exception as e:
        named = []
        errors.append(f"movers: {type(e).__name__}")
    sectors = sector_movers(live)
    # Named quotes first, then the largest sector moves, capped.
    seen_t, movers = set(), []
    for row in named + sectors:
        if row["ticker"] in seen_t:
            continue
        seen_t.add(row["ticker"])
        movers.append(row)
        if len(movers) >= 8:
            break

    news = annotate(headlines, live) if not headlines_stale else prev.get("news") or annotate(headlines, live)
    if headlines_stale and prev.get("news"):
        news = prev["news"]

    levels = ranges_from_live(live, prev, now)
    disclaimer = prev.get("disclaimer") or (
        "Info only, not financial advice. Headline titles are quoted from the named source. "
        "The note under each headline is a keyword template, not a forecast. "
        "Figures in the brief are copied from the live market file, the calendar, or the headline title."
    )
    site = {
        "generated_at": now.isoformat(timespec="seconds"),
        "generated_at_ct": fmt_ct(now),
        "export": {
            "generated_at": now.isoformat(timespec="seconds"),
            "generated_at_ct": fmt_ct(now),
            "source": "Public RSS and the live market file. Headlines and the brief refresh several times a day.",
        },
        "disclaimer": disclaimer,
        "brief": brief,
        "stock_movers": movers,
        "news": news,
        "news_fetched_at": news_at.isoformat(timespec="seconds") if isinstance(news_at, datetime) else news_at,
        "news_fetched_at_ct": fmt_ct(news_at) if isinstance(news_at, datetime) else prev.get("news_fetched_at_ct"),
        "headlines_stale": headlines_stale,
        "levels": levels,
        "levels_caption": "Range extremes from Coinbase Exchange stats (session high and low), not tested support or resistance.",
        "reels_source": reels_source,
        "posts": posts,
        "errors": errors,
    }
    write_json(SITE_PATH, site)
    write_json(POSTS_PATH, {"posts": posts})
    print(
        f"headlines {len(news)} stale {headlines_stale} movers {len(movers)} "
        f"posts {len(posts)} reels {reels_source.split('(')[0].strip()} errors {len(errors)}"
    )
    for e in errors:
        print(" -", e)


if __name__ == "__main__":
    main()
