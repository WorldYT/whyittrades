#!/usr/bin/env python3
"""Box-side editorial build -> data/site.json and data/posts.json.
Inputs (read-only): /workspace/intel/export/whyittrades.json, the newest reel/carousel caption in
/workspace/fin-channel/pipeline/items, and pipeline/state/posted.jsonl. Public market numbers come from
scripts/fetch_live.py (data/live.json). Nothing is invented; every row keeps its source + as_of."""
import json, os, re, glob
from datetime import datetime
from zoneinfo import ZoneInfo
CT = ZoneInfo("America/Chicago")
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, "..", "data")
EXPORT = "/workspace/intel/export/whyittrades.json"
PIPE = "/workspace/fin-channel/pipeline"
DELETED = {"Dg4_oIYkeQK"}  # clipped carousel, deleted from Instagram Dec 13
def code(u):
    m = re.search(r"/(?:p|reel)/([\w-]+)", u or ""); return m.group(1) if m else None
def fmt(dt): return dt.astimezone(CT).strftime("%b %-d, %Y, %-I:%M %p CT")

def headlines(exp):
    movers, groups = [], {}
    for h in exp.get("headlines", []):
        t = h["title"]
        if re.match(r"^[A-Z0-9.]+ [-+]\d", t):
            movers.append({"ticker": t.split()[0], "text": t, "source": h.get("source"), "as_of": h.get("as_of") or h.get("time"), "direction": h.get("possible_direction")})
            continue
        m = re.match(r"^([A-Z0-9.]+): (.*)$", t)
        tick, body = (m.group(1), m.group(2)) if m else (None, t)
        key = body[:60].lower()
        g = groups.setdefault(key, {"title": body, "tickers": [], "source": h.get("source"), "url": h.get("url"), "time": h.get("time"), "why": h.get("why"), "direction": h.get("possible_direction")})
        if tick and tick not in g["tickers"]: g["tickers"].append(tick)
        for tk in h.get("tickers", []):
            if tk not in g["tickers"] and len(g["tickers"]) < 6: g["tickers"].append(tk)
    seen, mv = set(), []
    for x in movers:
        if x["ticker"] not in seen: seen.add(x["ticker"]); mv.append(x)
    return mv[:8], list(groups.values())[:10]

def latest_brief():
    best = None
    for d in sorted(glob.glob(PIPE + "/items/*-digest")) + sorted(glob.glob(PIPE + "/items/*-weekahead")):
        cap = os.path.join(d, "caption.txt")
        if os.path.exists(cap):
            if best is None or os.path.getmtime(cap) >= os.path.getmtime(best[1]):
                best = (d, cap)
    # only use briefs that were actually posted
    posted = {json.loads(l)["item"] for l in open(PIPE + "/state/posted.jsonl") if l.strip()}
    cands = [(os.path.getmtime(c), d, c) for d in glob.glob(PIPE + "/items/*") for c in [os.path.join(d, "caption.txt")] if os.path.exists(c) and os.path.basename(d) in posted and d.endswith("digest")]
    if not cands: return None
    _, d, cap = max(cands)
    txt = open(cap).read()
    lines = [l.strip() for l in txt.splitlines() if l.strip()]
    stories, could, watch, head = [], None, None, lines[0] if lines else ""
    for l in lines[1:]:
        if l.startswith("#") or l.lower().startswith(("market information", "follow @")): continue
        if l.lower().startswith("what it could move"): could = l; continue
        if l.startswith("\U0001F4C5"): watch = l.lstrip("\U0001F4C5 ").strip(); continue
        m = re.match(r"^(\S+)\s+(.*)$", l)
        if not m: continue
        body, src = m.group(2), None
        s = re.search(r"\s\(([^()]*)\)\.?$", body)
        if s: body, src = body[:s.start()], s.group(1)
        if not src and "Kalshi" in body: src = "Kalshi"
        stories.append({"icon": m.group(1), "text": body.strip(), "sources": src})
    post = next((json.loads(l) for l in open(PIPE + "/state/posted.jsonl") if os.path.basename(d) in l), None)
    url = None
    for l in open(PIPE + "/state/posted.jsonl"):
        j = json.loads(l)
        if j["item"] == os.path.basename(d): url = j["url"]; at = j["at"]
    return {"item": os.path.basename(d), "headline": head, "stories": stories, "could_move": could, "watch": watch,
            "posted_at": at, "posted_at_ct": fmt(datetime.fromisoformat(at)), "url": url}

def posts():
    try: old = json.load(open(os.path.join(D, "posts.json")))["posts"]
    except Exception: old = []
    by = {code(p["url"]): p for p in old if code(p["url"]) and code(p["url"]) not in DELETED}
    last_for_item = {}
    for l in open(PIPE + "/state/posted.jsonl"):
        j = json.loads(l); last_for_item[j["item"]] = code(j["url"])  # a repost replaces the earlier upload
    for l in open(PIPE + "/state/posted.jsonl"):
        j = json.loads(l); c = code(j["url"])
        if not c or c in DELETED or last_for_item.get(j["item"]) != c:
            by.pop(c, None); continue
        d = os.path.join(PIPE, "items", j["item"]); cap = os.path.join(d, "caption.txt")
        title = open(cap).read().splitlines()[0] if os.path.exists(cap) else (by.get(c) or {}).get("title") or j["item"]
        at = datetime.fromisoformat(j["at"])
        entry = by.get(c, {})
        entry.update({"title": entry.get("title") or title, "url": "https://www.instagram.com/" + ("p/" if "/p/" in j["url"] else "reel/") + c + "/",
                      "date": at.strftime("%b %-d, %Y"), "ts": at.isoformat(), "type": "carousel" if "/p/" in j["url"] else "reel"})
        if title and (not entry.get("caption")) and os.path.exists(cap):
            entry["caption"] = " ".join(open(cap).read().split("\n\n")[0].split())[:220]
        by[c] = entry
    out = list(by.values())
    for p in out: p.setdefault("ts", datetime.strptime(p["date"], "%b %d, %Y").replace(tzinfo=CT).isoformat())
    out.sort(key=lambda p: p["ts"], reverse=True)
    return out

def main():
    exp = json.load(open(EXPORT)); now = datetime.now(CT)
    movers, news = headlines(exp)
    gen = datetime.fromisoformat(exp["generated_at"])
    ps = posts()
    site = {"generated_at": now.isoformat(timespec="seconds"), "generated_at_ct": fmt(now),
            "export": {"generated_at": exp["generated_at"], "generated_at_ct": fmt(gen), "source": "trading-bot daily export (refreshes ~6:30 AM and ~4:30 PM CT)"},
            "disclaimer": exp.get("disclaimer"), "brief": latest_brief(),
            "stock_movers": movers, "news": news,
            "levels": [l for l in exp.get("levels", []) if l["symbol"] in ("BTC", "ETH", "SOL", "XRP", "DOGE")],
            "levels_caption": "Recent 24-hour range extremes as labelled by the source (OKX), not backtested support or resistance.",
            "posts": ps}
    json.dump(site, open(os.path.join(D, "site.json"), "w"), indent=1)
    json.dump({"posts": ps}, open(os.path.join(D, "posts.json"), "w"), indent=1)
    print("site.json:", len(movers), "movers,", len(news), "news,", len(ps), "posts; brief:", (site["brief"] or {}).get("item"), "; export", site["export"]["generated_at_ct"])
main()
