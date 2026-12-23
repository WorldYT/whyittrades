(() => {
  "use strict";
  const W = window.WIT;
  const { $, esc, money, label, when } = W;

  const QS = [
    { key: "m", title: "Primary market", opts: ["Index futures (ES/NQ)", "Forex/CFDs", "Crypto perpetuals", "Stocks/options", "Mixed"] },
    { key: "s", title: "Session / time window", opts: ["Asia", "London open", "New York open (8:30–11:00 ET)", "Midday/afternoon", "Evening/any time"] },
    { key: "h", title: "Typical hold duration", opts: ["Seconds–minutes (scalp)", "Minutes–hours (intraday)", "Days (swing)", "Weeks+ (position)"] },
    { key: "r", title: "Risk tolerance", opts: ["Low", "Medium", "High"] },
    { key: "d", title: "Drawdown comfort", opts: ["Prefer static/fixed drawdown", "OK with end-of-day trailing", "OK with intraday trailing"] },
    { key: "b", title: "Evaluation budget", opts: ["Under $50", "$50–$150", "$150–$300", "$300+"] }
  ];
  const MARKET_MAP = [["futures"], ["cfd"], ["perps", "crypto"], ["stocks"], ["futures", "cfd", "perps", "crypto", "stocks"]];
  const DD_MAP = ["static", "eod_trailing", "intraday_trailing"];
  const BUDGET = [[0, 50], [50, 150], [150, 300], [300, 1e9]];

  let FIRMS = null, step = 0, ans = {};

  function parseHash() {
    const h = new URLSearchParams(location.hash.replace(/^#/, ""));
    QS.forEach((q) => { if (h.has(q.key)) ans[q.key] = +h.get(q.key); });
  }
  function writeHash() {
    const h = new URLSearchParams();
    QS.forEach((q) => { if (ans[q.key] != null) h.set(q.key, ans[q.key]); });
    history.replaceState(null, "", "#" + h.toString());
  }
  function complete() { return QS.every((q) => ans[q.key] != null); }

  function archetype() {
    const m = ans.m, h = ans.h, s = ans.s, b = ans.b;
    if (b === 0) return { name: "Budget Evaluator", traits: ["Fee-sensitive first pass", "Prefers a published low entry price", "Will re-check rules before paying"] };
    if (m === 2) return { name: "Crypto Perps Trader", traits: ["Trades perpetual futures", "Needs a firm that actually lists perps", "News windows still matter around US data"] };
    if (h === 0 || (h === 1 && s === 2 && m === 0)) return { name: "NY Open Scalper", traits: ["Holds seconds to minutes", "Often active around the New York cash open", "Sensitive to news-trading bans"] };
    if (h <= 1 && m === 0) return { name: "Intraday Futures Grinder", traits: ["Index futures, same-day exits", "Watches daily loss and consistency rules", "Cares about payout cadence"] };
    if (h >= 2) return { name: "Swing/Macro Holder", traits: ["Holds days or longer", "Needs overnight or weekend permission", "Static or EOD drawdown is easier to live with"] };
    return { name: "Intraday Futures Grinder", traits: ["Session-based trading", "Rule fit matters more than marketing", "Budget still filters the shortlist"] };
  }

  function budgetOk(price) {
    if (price == null) return true;
    const [lo, hi] = BUDGET[ans.b] || [0, 1e9];
    return price >= lo && price < hi || (ans.b === 3 && price >= 300);
  }

  function scorePlan(firm, plan) {
    if (firm.affiliate?.status === "do_not_promote") return null;
    const markets = firm.markets || [];
    const want = MARKET_MAP[ans.m] || [];
    if (ans.m !== 4 && !want.some((m) => markets.includes(m))) return null;
    let score = 10;
    const reasons = [];
    if (want.some((m) => markets.includes(m))) { score += 8; reasons.push("Market listed by the firm"); }
    const ddWant = DD_MAP[ans.d];
    if (plan.drawdown_type && plan.drawdown_type === ddWant) { score += 6; reasons.push("Drawdown type matches"); }
    else if (plan.drawdown_type) { score -= 2; reasons.push("Drawdown type differs (" + label(plan.drawdown_type) + ")"); }
    if (ans.s === 2 && plan.news_trading === "banned") { score -= 6; reasons.push("News trading banned; NY open sits on US data times"); }
    else if (plan.news_trading === "allowed") { score += 3; reasons.push("News trading allowed"); }
    else if (plan.news_trading === "restricted") { reasons.push("News trading restricted"); }
    if (ans.h >= 2 && plan.overnight_holding === "banned") { score -= 6; reasons.push("Overnight holding banned"); }
    else if (ans.h >= 2 && plan.overnight_holding === "allowed") { score += 3; reasons.push("Overnight holding allowed"); }
    if (plan.price != null && budgetOk(plan.price)) { score += 4; reasons.push("Published price sits in the selected budget"); }
    else if (plan.price != null) { score -= 3; reasons.push("Published price is outside the selected budget"); }
    if ((firm.fit_tags || []).includes(ans.h === 0 ? "scalper" : ans.m === 2 ? "crypto_perps" : ans.h >= 2 ? "swing_macro" : "intraday_futures")) score += 2;
    return { firm, plan, score, reasons };
  }

  function difficulty(plan) {
    const parts = [];
    let score = 0, used = 0;
    if (plan.profit_target_pct != null && plan.max_drawdown_pct) {
      const ratio = plan.profit_target_pct / plan.max_drawdown_pct;
      score += ratio; used++;
      parts.push("profit target ÷ max drawdown = " + plan.profit_target_pct + " ÷ " + plan.max_drawdown_pct + " = " + ratio.toFixed(2));
    }
    if (plan.daily_loss_pct != null) {
      const t = Math.max(0, (6 - plan.daily_loss_pct) / 3);
      score += t; used++;
      parts.push("daily-loss tightness = max(0, (6 − " + plan.daily_loss_pct + ") ÷ 3) = " + t.toFixed(2));
    }
    if (plan.min_trading_days != null) {
      const t = plan.min_trading_days * 0.15;
      score += t; used++;
      parts.push("min days × 0.15 = " + t.toFixed(2));
    }
    if (plan.consistency_rule) { score += 1; used++; parts.push("consistency rule present = +1.00"); }
    const label = !used ? "Insufficient published inputs" : score < 1.6 ? "Low" : score < 2.6 ? "Medium" : "High";
    return { label, score, parts, used };
  }

  function renderStep() {
    $("results").hidden = true;
    $("quiz-step").hidden = false;
    const q = QS[step];
    $("progress").textContent = (step + 1) + " / 6";
    $("q-title").textContent = q.title;
    $("opts").innerHTML = q.opts.map((o, i) => '<button type="button" class="opt" data-i="' + i + '" aria-pressed="' + (ans[q.key] === i) + '">' + esc(o) + "<kbd>" + (i + 1) + "</kbd></button>").join("");
    $("back").hidden = step === 0;
    if (!W.RM && window.gsap) gsap.from("#quiz-step", { opacity: 0, y: 10, duration: 0.28, ease: "power2.out" });
  }

  function renderResults() {
    $("quiz-step").hidden = true;
    $("results").hidden = false;
    const A = archetype();
    const scored = [];
    (FIRMS?.firms || []).forEach((f) => (f.plans || []).forEach((p) => { const s = scorePlan(f, p); if (s) scored.push(s); }));
    scored.sort((a, b) => b.score - a.score);
    const top = [];
    const seen = new Set();
    scored.forEach((s) => { if (top.length < 3 && !seen.has(s.firm.id)) { seen.add(s.firm.id); top.push(s); } });
    $("results").innerHTML = '<div class="archetype"><p class="kicker">Trader archetype</p><h2>' + esc(A.name) + "</h2><ul>" + A.traits.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul></div>" +
      "<h3>Best-fit firms</h3><p class=\"fine\">Ranked by a transparent fit score from published markets, rules and prices. Not a recommendation to buy an evaluation.</p>" +
      (top.length ? top.map((s) => {
        const link = W.firmLink(s.firm);
        const diff = difficulty(s.plan);
        const stats = (s.firm.published_stats || []).length
          ? s.firm.published_stats.map((st) => esc(st.label) + ": <b>" + st.value_pct + "%</b> · <a href=\"" + esc(st.source_url) + "\">source</a> · " + esc(when(st.checked_at))).join("<br>")
          : "Not disclosed by firm";
        return '<article class="fit"><h3>' + esc(s.firm.name) + " · " + esc(s.plan.name) + "</h3><p>Fit score " + s.score + "</p><ul>" + s.reasons.map((r) => "<li>" + esc(r) + "</li>").join("") +
          "</ul><p>Drawdown " + esc(label(s.plan.drawdown_type)) + " · daily loss " + (s.plan.daily_loss_pct != null ? s.plan.daily_loss_pct + "%" : "—") + " · news " + esc(label(s.plan.news_trading)) + " · overnight " + esc(label(s.plan.overnight_holding)) + " · price " + esc(money(s.plan.price, s.plan.currency)) +
          '</p><p class="src">Rules source: <a href="' + esc(s.plan.source_url) + '">link</a> · checked ' + esc(when(s.plan.checked_at)) + "</p>" +
          "<p><b>Firm-published pass stats.</b> " + stats + "</p>" +
          "<p><b>Rule difficulty, not a prediction:</b> " + esc(diff.label) + (diff.used ? " (" + diff.score.toFixed(2) + ")" : "") + "</p>" +
          '<div class="formula">' + (diff.parts.length ? diff.parts.map(esc).join("<br>") : "No published numeric inputs for the formula.") + "<br>Index = target/drawdown + daily-loss tightness + min-days×0.15 + consistency. Low &lt; 1.6, Medium &lt; 2.6, else High.</div>" +
          '<p><a class="btn" href="' + esc(link.href) + '" target="_blank" rel="' + (link.affiliate ? "sponsored noopener noreferrer" : "noopener noreferrer") + '">' + (link.affiliate ? "Affiliate link" : "View firm") + "</a>" + (link.affiliate ? ' <span class="aff-label">affiliate link</span>' : "") + "</p></article>";
      }).join("") : '<div class="empty">No firm in the current file matches this market filter.</div>') +
      '<p><button type="button" class="btn ghost" id="copy-link">Copy result link</button> <button type="button" class="btn ghost" id="restart">Start over</button></p>' +
      '<p class="fine">Answers stay in the URL hash. Nothing is sent to a server. Rule difficulty is not a pass probability.</p>';
    $("copy-link").addEventListener("click", async () => { try { await navigator.clipboard.writeText(location.href); $("copy-link").textContent = "Copied"; } catch (e) {} });
    $("restart").addEventListener("click", () => { ans = {}; step = 0; writeHash(); renderStep(); });
  }

  function choose(i) {
    const q = QS[step];
    if (i < 0 || i >= q.opts.length) return;
    ans[q.key] = i; writeHash();
    if (step < 5) { step++; renderStep(); }
    else renderResults();
  }

  document.addEventListener("click", (e) => {
    const o = e.target.closest(".opt"); if (o) choose(+o.dataset.i);
    if (e.target.id === "back") { step = Math.max(0, step - 1); renderStep(); }
  });
  document.addEventListener("keydown", (e) => {
    if ($("quiz-step").hidden) return;
    if (e.key >= "1" && e.key <= "6") choose(+e.key - 1);
    if (e.key === "ArrowLeft" && step > 0) { step--; renderStep(); }
  });

  async function main() {
    FIRMS = await W.localJson("prop_firms.json");
    parseHash();
    if (complete()) renderResults();
    else { step = QS.findIndex((q) => ans[q.key] == null); if (step < 0) step = 0; renderStep(); }
    const live = await W.newest("live.json");
    W.setFresh(live); W.renderTape(live);
  }
  main();
})();
