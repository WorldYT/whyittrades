#!/usr/bin/env python3
"""Fetch free public market data for the Why It Trades site -> data/live.json.
Stdlib only. Runs on GitHub Actions (cron) or by hand. Never invents numbers:
if a source fails, the previous value is kept and flagged stale via its own as_of."""
import json, os, sys, time, urllib.request, urllib.parse
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

CT = ZoneInfo("America/Chicago")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data", "live.json")
UA = {"User-Agent": "Mozilla/5.0 (compatible; WhyItTradesBot/1.0; +https://www.instagram.com/whyittrades/)"}

def get(url, timeout=20, tries=2):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except Exception as e:
            last = e
            time.sleep(1.5)
    raise last

def now_ct():
    return datetime.now(CT)

SYMS = [
    ("S&P 500", "^GSPC", "index", "idx"), ("Nasdaq", "^IXIC", "index", "idx"),
    ("Dow", "^DJI", "index", "idx"), ("Russell 2000", "^RUT", "index", "idx"),
    ("VIX", "^VIX", "volatility", "vix"), ("10-yr yield", "^TNX", "rate", "yield"),
    ("Dollar index", "DX-Y.NYB", "fx", "dxy"), ("Gold", "GC=F", "commodity", "gold"),
    ("WTI crude", "CL=F", "commodity", "oil"), ("Bitcoin", "BTC-USD", "crypto", "btc"),
    ("Ether", "ETH-USD", "crypto", "eth"),
]

def yahoo(sym):
    q = urllib.parse.quote(sym)
    last = None
    for host in ("query1", "query2"):
        try:
            j = get(f"https://{host}.finance.yahoo.com/v8/finance/chart/{q}?range=5d&interval=1d", tries=1)
            res = j["chart"]["result"][0]
            meta = res["meta"]
            ts = res["timestamp"]
            closes = res["indicators"]["quote"][0]["close"]
            pairs = [(t, c) for t, c in zip(ts, closes) if c is not None]
            price = meta.get("regularMarketPrice") or pairs[-1][1]
            off = meta.get("gmtoffset", 0)
            mt = meta.get("regularMarketTime", pairs[-1][0])
            same_day = (pairs[-1][0] + off) // 86400 == (mt + off) // 86400
            prev = pairs[-2][1] if same_day and len(pairs) > 1 else pairs[-1][1]
            if prev in (None, 0):
                raise ValueError("no prior close")
            return {"price": round(price, 4), "prev_close": round(prev, 4),
                    "change_pct": round((price - prev) / prev * 100, 2),
                    "as_of": datetime.fromtimestamp(mt, timezone.utc).astimezone(CT).isoformat(timespec="seconds"),
                    "source": "Yahoo Finance"}
        except Exception as e:
            last = e
    raise last

def coinbase(prod):
    s = get(f"https://api.exchange.coinbase.com/products/{prod}/stats")
    price, open24 = float(s["last"]), float(s["open"])
    return {"price": round(price, 2), "prev_close": round(open24, 2),
            "change_pct": round((price - open24) / open24 * 100, 2),
            "as_of": now_ct().isoformat(timespec="seconds"), "source": "Coinbase Exchange (24h)"}

def load_prev():
    try:
        return json.load(open(OUT))
    except Exception:
        return {}

def snapshot(prev):
    old = {r["key"]: r for r in prev.get("snapshot", [])}
    rows, errs = [], []
    for name, sym, kind, key in SYMS:
        row = {"key": key, "name": name, "symbol": sym, "kind": kind}
        try:
            row.update(yahoo(sym))
        except Exception as e:
            fb = None
            if sym in ("BTC-USD", "ETH-USD"):
                try:
                    fb = coinbase(sym)
                except Exception as e2:
                    errs.append(f"{sym}: {e2}")
            if fb:
                row.update(fb)
            elif key in old:
                row.update({k: old[key].get(k) for k in ("price", "prev_close", "change_pct", "as_of", "source")})
                row["stale"] = True
                errs.append(f"{sym}: kept previous ({e})")
            else:
                errs.append(f"{sym}: {e}")
                continue
        rows.append(row)
    return rows, errs

def kalshi_fed(prev):
    base = "https://api.elections.kalshi.com/trade-api/v2"
    ev = None
    try:
        lst = get(f"{base}/events?series_ticker=KXFEDDECISION&status=open&with_nested_markets=true&limit=10")["events"]
        lst = [e for e in lst if e.get("markets")]
        lst.sort(key=lambda e: min((m.get("expiration_time") or m.get("close_time") or "9") for m in e["markets"]))
        ev = lst[0]
    except Exception as e:
        return prev.get("fed_odds"), f"kalshi: {e}"
    def cents(m, k):
        v = m.get(k + "_dollars")
        if v not in (None, ""):
            return float(v) * 100
        v = m.get(k)
        return None if v in (None, "") else float(v)
    outs = []
    for m in ev["markets"]:
        bid, ask, last = cents(m, "yes_bid"), cents(m, "yes_ask"), cents(m, "last_price")
        mid = (bid + ask) / 2 if bid is not None and ask is not None and ask > 0 else last
        if mid is None:
            continue
        outs.append({"label": m.get("yes_sub_title") or m.get("subtitle") or m.get("title"),
                     "prob": round(mid, 1), "bid": bid, "ask": ask, "last": last})
    outs.sort(key=lambda o: -o["prob"])
    tk = ev["event_ticker"]
    return {"title": ev.get("title"), "sub_title": ev.get("sub_title"), "event_ticker": tk,
            "url": f"https://kalshi.com/markets/kxfeddecision/{tk.lower()}",
            "outcomes": outs, "fetched_at": now_ct().isoformat(timespec="seconds"),
            "source": "Kalshi public trade API", "polymarket": polymarket()}, None

def polymarket():
    def pick(e):
        outs = []
        for m in e.get("markets", []):
            if m.get("closed"):
                continue
            try:
                p = json.loads(m["outcomePrices"])[0] if isinstance(m.get("outcomePrices"), str) else None
            except Exception:
                p = None
            if p is not None:
                outs.append({"label": m.get("groupItemTitle") or m.get("question"), "prob": round(float(p) * 100, 1)})
        outs.sort(key=lambda o: -o["prob"])
        return {"title": e["title"], "url": "https://polymarket.com/event/" + e.get("slug", ""),
                "outcomes": outs[:5], "source": "Polymarket Gamma API"} if outs else None
    try:
        for slug in ("fed-decision-in-january", "fed-decision-in-january-2027"):
            try:
                j = get("https://gamma-api.polymarket.com/events?slug=" + slug, tries=1)
                if j and not j[0].get("closed"):
                    r = pick(j[0])
                    if r: return r
            except Exception:
                pass
        j = get("https://gamma-api.polymarket.com/public-search?q=" + urllib.parse.quote("fed decision in january") + "&limit_per_type=5", tries=1)
        for e in j.get("events", []):
            t = (e.get("title") or "").lower()
            if "fed" in t and "decision" in t and "dissent" not in t and not e.get("closed"):
                r = pick(e)
                if r: return r
    except Exception:
        pass
    return None

def calendar():
    evs = []
    for wk in ("thisweek", "nextweek"):
        try:
            evs += get(f"https://nfs.faireconomy.media/ff_calendar_{wk}.json", tries=1)
        except Exception as e:
            print("ff", wk, e, file=sys.stderr)
    out = []
    start = now_ct().replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=8)
    for e in evs:
        try:
            if e.get("country") != "USD" or e.get("impact") not in ("High", "Medium"):
                continue
            t = datetime.fromisoformat(e["date"]).astimezone(CT)
            if not (start <= t < end):
                continue
            out.append({"time": t.isoformat(timespec="minutes"), "event": e["title"], "impact": e["impact"],
                        "forecast": e.get("forecast") or None, "prior": e.get("previous") or None})
        except Exception:
            continue
    out.sort(key=lambda r: r["time"])
    return out


SECTORS = [("Tech","XLK"),("Energy","XLE"),("Financials","XLF"),("Health care","XLV"),("Cons. disc.","XLY"),("Cons. staples","XLP"),
           ("Industrials","XLI"),("Utilities","XLU"),("Materials","XLB"),("Real estate","XLRE"),("Comm. svcs","XLC")]

def sectors(prev):
    old = {r["symbol"]: r for r in prev.get("sectors", [])}
    out = []
    for name, sym in SECTORS:
        try:
            y = yahoo(sym)
            out.append({"name": name, "symbol": sym, "change_pct": y["change_pct"], "price": y["price"], "as_of": y["as_of"]})
        except Exception:
            if sym in old: out.append(dict(old[sym], stale=True))
    return out

def series(sym, rng, iv):
    q = urllib.parse.quote(sym)
    for host in ("query1", "query2"):
        try:
            j = get(f"https://{host}.finance.yahoo.com/v8/finance/chart/{q}?range={rng}&interval={iv}", tries=1)
            res = j["chart"]["result"][0]
            pts = [[t, c] for t, c in zip(res["timestamp"], res["indicators"]["quote"][0]["close"]) if c is not None]
            dp = 4 if (pts and pts[-1][1] < 10) else 2
            return [[t, round(c, dp)] for t, c in pts]
        except Exception:
            pass
    return None

def charts(prev_charts):
    out = {"generated_at": now_ct().isoformat(timespec="seconds"), "series": {}}
    old = (prev_charts or {}).get("series", {})
    for name, sym, kind, key in SYMS:
        entry = {}
        for tf, rng, iv in (("1D", "1d", "15m"), ("5D", "5d", "60m"), ("1M", "1mo", "1d")):
            s = series(sym, rng, iv)
            if s is None and sym in old and tf in old[sym]:
                s = old[sym][tf]
            if s: entry[tf] = s
        if entry: out["series"][sym] = entry
    return out

def fed_history(fed):
    """Daily Kalshi bid/ask midpoint for the two leading outcomes, last 30 days."""
    if not fed: return None
    base = "https://api.elections.kalshi.com/trade-api/v2"
    tk = fed["event_ticker"]
    try:
        ev = get(f"{base}/events/{tk}?with_nested_markets=true")["event"]
    except Exception:
        return None
    lab2t = {(m.get("yes_sub_title") or m.get("subtitle")): m["ticker"] for m in ev["markets"]}
    end = int(time.time()); res = {}
    for o in fed["outcomes"][:2]:
        t = lab2t.get(o["label"])
        if not t: continue
        try:
            c = get(f"{base}/series/KXFEDDECISION/markets/{t}/candlesticks?start_ts={end-30*86400}&end_ts={end}&period_interval=1440")["candlesticks"]
        except Exception:
            continue
        pts = []
        for k in c:
            try:
                b = float(k["yes_bid"]["close_dollars"]); a = float(k["yes_ask"]["close_dollars"])
                p = float(k["price"].get("close_dollars") or 0)
                mid = (a + b) / 2 if a > 0 else p
                pts.append([k["end_period_ts"], round(mid * 100, 1)])
            except Exception:
                continue
        if pts: res[o["label"]] = pts
    return res or None

RANGES = [("BTC", "BTC-USD"), ("ETH", "ETH-USD"), ("SOL", "SOL-USD"), ("XRP", "XRP-USD"), ("DOGE", "DOGE-USD")]

def ranges(prev):
    """Coinbase 24h high/low. Kept off the brief; the page draws them as a range."""
    old = {r["symbol"]: r for r in prev.get("ranges") or prev.get("levels") or [] if r.get("symbol")}
    out = []
    for sym, prod in RANGES:
        try:
            s = get(f"https://api.exchange.coinbase.com/products/{prod}/stats")
            hi, lo, last = float(s["high"]), float(s["low"]), float(s["last"])
            if hi <= lo:
                raise ValueError("empty range")
            out.append({"symbol": sym, "support": lo, "resistance": hi, "last": last,
                        "source": "Coinbase Exchange", "as_of": now_ct().isoformat(timespec="seconds"),
                        "note": "Coinbase session low and high. Range extremes from the exchange stats, not tested support or resistance."})
        except Exception:
            if sym in old:
                out.append(dict(old[sym], stale=True))
    return out

def main():
    prev = load_prev()
    snap, errs = snapshot(prev)
    fed, ferr = kalshi_fed(prev)
    if ferr:
        errs.append(ferr)
    cal = calendar()
    if not cal and prev.get("calendar"):
        cal = prev["calendar"]; errs.append("calendar: kept previous")
    sec = sectors(prev)
    rng = ranges(prev)
    try:
        prev_charts = json.load(open(os.path.join(os.path.dirname(OUT), "charts.json")))
    except Exception:
        prev_charts = None
    ch = charts(prev_charts)
    ch["fed_history"] = fed_history(fed) or (prev_charts or {}).get("fed_history")
    json.dump(ch, open(os.path.join(os.path.dirname(OUT), "charts.json"), "w"), separators=(",", ":"))
    n = now_ct()
    out = {"generated_at": n.isoformat(timespec="seconds"), "generated_at_ct": n.strftime("%b %-d, %Y, %-I:%M %p CT"),
           "snapshot": snap, "sectors": sec, "ranges": rng, "fed_odds": fed, "calendar": cal, "errors": errs}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w"), indent=1)
    print(f"snapshot {len(snap)}/{len(SYMS)} calendar {len(cal)} fed {'ok' if fed else 'none'} errors {len(errs)}")
    for e in errs: print(" -", e)

if __name__ == "__main__":
    main()
