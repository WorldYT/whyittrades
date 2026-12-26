#!/usr/bin/env python3
"""Write the shared prop-firm JSON files from figures checked on official pages.
Unknown values stay null. This script does not invent discounts or pass rates."""
import json, os
from datetime import datetime
from zoneinfo import ZoneInfo

CT = ZoneInfo("America/Chicago")
NOW = datetime(2026, 12, 22, 18, 40, tzinfo=CT).isoformat()
ROOT = os.path.join(os.path.dirname(__file__), "..", "data")

NONE_AFF = {
    "program_url": None,
    "status": "none",
    "url": None,
    "code": None,
    "commission_note": "No approved affiliate program on file.",
    "cookie_note": "not stated",
}

def firm(**kw):
    kw.setdefault("published_stats", [])
    kw.setdefault("affiliate", dict(NONE_AFF))
    return kw

firms = {
    "schema_version": 1,
    "generated_at": NOW,
    "updated_by": "whyittrades",
    "firms": [
        firm(
            id="ftmo", name="FTMO", markets=["cfd"],
            site_url="https://ftmo.com/",
            rules_url="https://ftmo.com/en/trading-objectives/",
            plans=[
                {
                    "id": "ftmo-2step", "name": "FTMO Challenge: 2-Step",
                    "account_size": None, "price": None, "currency": "EUR",
                    "profit_target_pct": 10, "max_drawdown_pct": 10, "drawdown_type": "static",
                    "daily_loss_pct": 5, "min_trading_days": 4, "consistency_rule": None,
                    "news_trading": "restricted", "overnight_holding": "restricted",
                    "payout_split_pct": 80,
                    "source_url": "https://ftmo.com/en/comparison-table/",
                    "checked_at": NOW,
                    "notes": "Comparison table: 2-Step profit target 10% then 5%, max daily loss 5%, max loss 10% static, 4 min days, rewards 80%. News and overnight restrictions apply to the Standard FTMO Account, not the evaluation. Size-level fees were not copied because the official price grid was not fully readable on the pages checked; the comparison table says 2-Step starts from €89.",
                },
                {
                    "id": "ftmo-1step", "name": "FTMO Challenge: 1-Step",
                    "account_size": None, "price": None, "currency": "EUR",
                    "profit_target_pct": 10, "max_drawdown_pct": 10, "drawdown_type": "eod_trailing",
                    "daily_loss_pct": 3, "min_trading_days": None, "consistency_rule": "Best day at most 50% of total profit",
                    "news_trading": "restricted", "overnight_holding": "restricted",
                    "payout_split_pct": 90,
                    "source_url": "https://ftmo.com/en/trading-objectives/",
                    "checked_at": NOW,
                    "notes": "1-Step: 10% profit target, 3% max daily loss, 10% end-of-day trailing max loss, 50% consistency. Comparison table lists 90% rewards and no minimum trading days. Starts from €79.",
                },
            ],
            fit_tags=["scalper", "swing_macro", "budget_eval"],
            affiliate={**NONE_AFF, "program_url": "https://ftmo.com/en/affiliate-programme/"},
            notes="CFD evaluation firm. Official pages checked 23 Dec 2026.",
        ),
        firm(
            id="fundednext", name="FundedNext", markets=["cfd", "futures"],
            site_url="https://fundednext.com/",
            rules_url="https://fundednext.com/cfds/stellar-2-step",
            plans=[{
                "id": "fn-stellar-2step-6k", "name": "Stellar 2-Step $6K",
                "account_size": 6000, "price": 59.99, "currency": "USD",
                "profit_target_pct": 8, "max_drawdown_pct": 10, "drawdown_type": "static",
                "daily_loss_pct": 5, "min_trading_days": 5, "consistency_rule": None,
                "news_trading": "allowed", "overnight_holding": "allowed",
                "payout_split_pct": 80,
                "source_url": "https://fundednext.com/cfds/stellar-2-step",
                "checked_at": NOW,
                "notes": "Official page: Phase 1 target 8%, Phase 2 5%, daily loss 5%, max loss 10% static, 5 min days per phase, news and weekend holding allowed. Key-features table lists reward share up to 80%. The same page also advertises up to 95% with options. Price $59.99 for the $6K account.",
            }],
            fit_tags=["swing_macro", "budget_eval"],
            notes="Stellar 2-Step figures read on the official challenge page.",
        ),
        firm(
            id="the5ers", name="The5ers", markets=["cfd"],
            site_url="https://the5ers.com/",
            rules_url="https://the5ers.com/",
            plans=[{
                "id": "the5ers-2step", "name": "2 Steps program",
                "account_size": None, "price": 89, "currency": "USD",
                "profit_target_pct": 10, "max_drawdown_pct": 10, "drawdown_type": None,
                "daily_loss_pct": 3, "min_trading_days": None, "consistency_rule": None,
                "news_trading": None, "overnight_holding": None,
                "payout_split_pct": None,
                "source_url": "https://the5ers.com/",
                "checked_at": NOW,
                "notes": "Homepage program table: 2 Steps, unlimited duration, max loss 10%, max daily loss 3%, step targets 10% then 5%, price $89. Account size for that $89 row was not labeled in the fetched page, so account_size stays null. Drawdown type, news, overnight, and payout split were not stated in the fetched table.",
            }],
            fit_tags=["swing_macro", "budget_eval"],
            notes="Only figures visible on the official homepage table were recorded.",
        ),
        firm(
            id="tradeify", name="Tradeify", markets=["futures"],
            site_url="https://tradeify.co/",
            rules_url="https://tradeify.co/",
            plans=[{
                "id": "tradeify-select-50k", "name": "Select 1-step evaluation $50,000",
                "account_size": 50000, "price": None, "currency": "USD",
                "profit_target_pct": 6, "max_drawdown_pct": 4, "drawdown_type": "eod_trailing",
                "daily_loss_pct": None, "min_trading_days": None,
                "consistency_rule": "40% consistency on the evaluation",
                "news_trading": None, "overnight_holding": None,
                "payout_split_pct": None,
                "source_url": "https://tradeify.co/",
                "checked_at": NOW,
                "notes": "Homepage for the $50,000 Select evaluation: profit target $3,000 (6%), trailing max drawdown EOD $2,000 (4%), daily loss limit none, consistency 40%. Price widgets on the fetched page were ambiguous, so price stays null. Homepage also advertised 40% off Tradeify Perps with code LAUNCH.",
            }],
            fit_tags=["intraday_futures", "scalper"],
            notes="Futures firm. Price omitted where the official page scrape was ambiguous.",
        ),
        firm(
            id="myfundedfutures", name="MyFundedFutures", markets=["futures"],
            site_url="https://myfundedfutures.com/",
            rules_url="https://myfundedfutures.com/",
            plans=[
                {
                    "id": "mffu-signature-5k", "name": "Signature 5K",
                    "account_size": 5000, "price": 62.50, "currency": "USD",
                    "profit_target_pct": 10, "max_drawdown_pct": 5, "drawdown_type": "static",
                    "daily_loss_pct": None, "min_trading_days": 1, "consistency_rule": None,
                    "news_trading": None, "overnight_holding": None,
                    "payout_split_pct": 80,
                    "source_url": "https://myfundedfutures.com/",
                    "checked_at": NOW,
                    "notes": "Homepage: Signature 5K profit target $500, static max loss $250, no daily loss, no consistency, 1 day to pass, sim-funded split 80%. Promotional price $62.50 shown beside $125.",
                },
                {
                    "id": "mffu-rapid-50k", "name": "Rapid (example $50K)",
                    "account_size": 50000, "price": 125, "currency": "USD",
                    "profit_target_pct": 6, "max_drawdown_pct": 4, "drawdown_type": "intraday_trailing",
                    "daily_loss_pct": None, "min_trading_days": 2, "consistency_rule": None,
                    "news_trading": None, "overnight_holding": None,
                    "payout_split_pct": 90,
                    "source_url": "https://myfundedfutures.com/",
                    "checked_at": NOW,
                    "notes": "Homepage Rapid card: days to pass 2, profit target 3,000, max drawdown 2,000, sim-funded split 90/10, drawdown type Intraday. The $50K size is the worked example on the same page. Promotional price $125 shown beside $209.",
                },
            ],
            published_stats=[
                {"label": "of all evaluation participants completed the required objectives and advanced beyond the evaluation stage", "value_pct": 19.97, "source_url": "https://myfundedfutures.com/", "checked_at": NOW},
                {"label": "of participants who reached the simulated Funded Stage earned at least one payout", "value_pct": 39.2, "source_url": "https://myfundedfutures.com/", "checked_at": NOW},
            ],
            fit_tags=["intraday_futures", "scalper", "budget_eval"],
            notes="Program performance figures are printed on the official homepage.",
        ),
        firm(
            id="myfundedperpetuals", name="MyFundedPerpetuals", markets=["perps", "crypto"],
            site_url="https://myfundedperpetuals.com/",
            rules_url="https://docs.myfundedperpetuals.com/guides/challenges-and-rules",
            plans=[{
                "id": "mfp-elite-5k", "name": "Elite $5,000 · 3% daily loss",
                "account_size": 5000, "price": 43, "currency": "USD",
                "profit_target_pct": 10, "max_drawdown_pct": 5, "drawdown_type": "static",
                "daily_loss_pct": 3, "min_trading_days": None, "consistency_rule": None,
                "news_trading": "restricted", "overnight_holding": "allowed",
                "payout_split_pct": 90,
                "source_url": "https://myfundedperpetuals.com/",
                "checked_at": NOW,
                "notes": "Homepage Elite $5,000 card: profit target 10%, max drawdown 5% static, daily loss 3%, consistency none, profit split up to 90%. Sale price $43, list price $58. Docs: news restriction applies to funded accounts; evaluations have no minimum days. Crypto, stocks, commodities, indices trade 24/7.",
            }],
            fit_tags=["crypto_perps", "budget_eval", "scalper"],
            notes="Separate company from MyFundedFutures. Pass rates from MFFU do not apply.",
        ),
        firm(
            id="takeprofittrader", name="Take Profit Trader", markets=["futures"],
            site_url="https://takeprofittrader.com/",
            rules_url="https://takeprofittrader.com/",
            plans=[{
                "id": "tpt-intraday", "name": "Intraday path",
                "account_size": None, "price": None, "currency": "USD",
                "profit_target_pct": None, "max_drawdown_pct": None, "drawdown_type": "intraday_trailing",
                "daily_loss_pct": None, "min_trading_days": 3, "consistency_rule": "Consistency rule in test: Yes",
                "news_trading": "restricted", "overnight_holding": None,
                "payout_split_pct": 80,
                "source_url": "https://takeprofittrader.com/",
                "checked_at": NOW,
                "notes": "Homepage: 3 days to pass test, PRO split 80/20, PRO+ 90/10, news rule none on Test and Yes on PRO/PRO+. Account prices rendered as placeholders on the fetched page, so price and dollar targets stay null. PRO account one-time $130 fee is published separately from the test price.",
            }],
            published_stats=[
                {"label": "of currently registered users successfully passed a trading test, 1 Jan 2023 – 31 Aug 2023", "value_pct": 20.37, "source_url": "https://takeprofittrader.com/", "checked_at": NOW},
            ],
            fit_tags=["intraday_futures", "scalper"],
            notes="Pass statistic is the firm's own FAQ figure for that 2023 window.",
        ),
        firm(
            id="apex", name="Apex Trader Funding", markets=["futures"],
            site_url="https://apextraderfunding.com/",
            rules_url="https://apextraderfunding.com/",
            plans=[{
                "id": "apex-new", "name": "New Apex evaluation",
                "account_size": None, "price": None, "currency": "USD",
                "profit_target_pct": None, "max_drawdown_pct": None, "drawdown_type": None,
                "daily_loss_pct": None, "min_trading_days": 1, "consistency_rule": "50% consistency",
                "news_trading": None, "overnight_holding": None,
                "payout_split_pct": None,
                "source_url": "https://apextraderfunding.com/",
                "checked_at": NOW,
                "notes": "Homepage lists EOD drawdown options, one day to pass, 50% consistency, one-time fees. Account-level prices were not readable in the fetched page.",
            }],
            fit_tags=["intraday_futures"],
            affiliate={**NONE_AFF, "status": "do_not_promote"},
            notes="Held out of rankings pending review, per the upgrade spec.",
        ),
        firm(
            id="topstep", name="Topstep", markets=["futures"],
            site_url="https://www.topstep.com/",
            rules_url="https://www.topstep.com/trading-combine",
            plans=[{
                "id": "topstep-combine-50k", "name": "Trading Combine $50K",
                "account_size": 50000, "price": 49, "currency": "USD",
                "profit_target_pct": None, "max_drawdown_pct": None, "drawdown_type": None,
                "daily_loss_pct": None, "min_trading_days": None, "consistency_rule": None,
                "news_trading": None, "overnight_holding": None,
                "payout_split_pct": 90,
                "source_url": "https://www.topstep.com/trading-combine",
                "checked_at": NOW,
                "notes": "Official Combine page: start a $50K account for $49; keep 90% of qualifying payouts; pass in as little as two days. Profit target and drawdown amounts were not listed on the fetched page, so those fields stay null.",
            }],
            fit_tags=["intraday_futures", "budget_eval"],
            affiliate={**NONE_AFF, "status": "hold"},
            notes="Affiliate status hold, per the upgrade spec.",
        ),
    ],
}

deals = {
    "schema_version": 1,
    "generated_at": NOW,
    "updated_by": "whyittrades",
    "deals": [
        {
            "id": "mffu-signature-5k-promo",
            "firm_id": "myfundedfutures",
            "plan_id": "mffu-signature-5k",
            "title": "Signature 5K one-time payment $62.50, list $125, based on current promotions",
            "discount_pct": 50,
            "code": None,
            "price_after": 62.50,
            "trader_types": ["intraday_futures", "budget_eval", "scalper"],
            "starts_at": None,
            "ends_at": None,
            "source_url": "https://myfundedfutures.com/",
            "checked_at": NOW,
        },
        {
            "id": "mfp-elite-5k-sale",
            "firm_id": "myfundedperpetuals",
            "plan_id": "mfp-elite-5k",
            "title": "Elite $5,000 sale price $43, list price $58",
            "discount_pct": None,
            "code": None,
            "price_after": 43,
            "trader_types": ["crypto_perps", "budget_eval"],
            "starts_at": None,
            "ends_at": None,
            "source_url": "https://myfundedperpetuals.com/",
            "checked_at": NOW,
        },
        {
            "id": "tradeify-perps-launch",
            "firm_id": "tradeify",
            "plan_id": None,
            "title": "Get 40% OFF of any Tradeify Perps account. Use code LAUNCH",
            "discount_pct": 40,
            "code": "LAUNCH",
            "price_after": None,
            "trader_types": ["crypto_perps"],
            "starts_at": None,
            "ends_at": None,
            "source_url": "https://tradeify.co/",
            "checked_at": NOW,
        },
    ],
}

news = {
    "schema_version": 1,
    "generated_at": NOW,
    "items": [],
}

os.makedirs(ROOT, exist_ok=True)
for name, obj in (("prop_firms.json", firms), ("deals.json", deals), ("prop_news.json", news)):
    with open(os.path.join(ROOT, name), "w") as f:
        json.dump(obj, f, indent=1)
        f.write("\n")
print("wrote prop data")
