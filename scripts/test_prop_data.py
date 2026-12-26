#!/usr/bin/env python3
"""Validate shared prop-firm JSON. Unknown numbers must stay null; affiliate URLs need approval."""
import json, os, sys

ROOT = os.path.join(os.path.dirname(__file__), "..", "data")

def load(name):
    with open(os.path.join(ROOT, name)) as f:
        return json.load(f)

def need(cond, msg):
    if not cond:
        raise SystemExit(msg)

def main():
    firms = load("prop_firms.json")
    deals = load("deals.json")
    news = load("prop_news.json")
    need(firms.get("schema_version") == 1, "prop_firms schema_version")
    ids = set()
    for firm in firms["firms"]:
        need(firm.get("id") and firm.get("name") and firm.get("site_url"), "firm identity")
        ids.add(firm["id"])
        aff = firm.get("affiliate") or {}
        if aff.get("url"):
            need(aff.get("status") == "approved", firm["id"] + " affiliate.url requires approved status")
        for plan in firm.get("plans") or []:
            need(plan.get("source_url") and plan.get("checked_at"), plan.get("id", firm["id"]) + " needs source_url and checked_at")
            for key in ("price", "profit_target_pct", "max_drawdown_pct", "daily_loss_pct", "payout_split_pct", "account_size"):
                if plan.get(key) is not None:
                    need(isinstance(plan[key], (int, float)), plan["id"] + " " + key + " must be numeric or null")
        for st in firm.get("published_stats") or []:
            need(st.get("source_url") and st.get("checked_at") and st.get("label"), firm["id"] + " stat needs source")
            need(isinstance(st.get("value_pct"), (int, float)), firm["id"] + " stat value")
    for d in deals.get("deals") or []:
        need(d.get("source_url") and d.get("checked_at") and d.get("title"), "deal needs source, checked_at, title")
        need(d.get("firm_id") in ids, "deal firm_id " + str(d.get("firm_id")))
    for item in news.get("items") or []:
        need(item.get("url") and item.get("published_at") and item.get("title") and item.get("source"), "news item incomplete")
    print("prop data ok:", len(firms["firms"]), "firms,", len(deals.get("deals") or []), "deals,", len(news.get("items") or []), "news")

if __name__ == "__main__":
    main()
