(() => {
  "use strict";
  const W = window.WIT;
  const { $, esc, money, dash, fmtDT, label, when } = W;
  let FIRMS = null, DEALS = null, NEWS = null;
  let trader = "intraday_futures", firmFilter = "", topicFilter = "", sortKey = "price", sortDir = 1;

  const TYPES = [
    ["scalper", "Scalper"],
    ["intraday_futures", "Intraday Futures"],
    ["swing_macro", "Swing/Macro"],
    ["crypto_perps", "Crypto Perps"],
    ["budget_eval", "Budget Eval"]
  ];

  function firmById(id) { return (FIRMS?.firms || []).find((f) => f.id === id); }
  function planById(firm, id) { return (firm?.plans || []).find((p) => p.id === id); }

  function staleDeal(d) {
    if (!d.checked_at) return true;
    return (Date.now() - new Date(d.checked_at)) > 7 * 86400000;
  }
  function liveDeal(d) {
    if (d.ends_at && new Date(d.ends_at) < new Date()) return false;
    if (d.starts_at && new Date(d.starts_at) > new Date()) return false;
    return true;
  }

  function renderNews() {
    const items = (NEWS?.items || []).filter((n) => {
      if (firmFilter && !(n.firm_ids || []).includes(firmFilter)) return false;
      if (topicFilter && n.topic !== topicFilter) return false;
      return true;
    });
    $("news-meta").textContent = NEWS?.generated_at ? "Feed generated " + fmtDT(new Date(NEWS.generated_at)) : "";
    if (!items.length) {
      $("news-feed").innerHTML = '<div class="empty">No prop firm updates published yet.</div>';
      return;
    }
    $("news-feed").innerHTML = items.map((n) => {
      const firms = (n.firm_ids || []).map((id) => firmById(id)?.name || id).join(", ");
      return '<details class="news-row"><summary><time datetime="' + esc(n.published_at) + '">' + esc(fmtDT(new Date(n.published_at))) + '</time><div><span class="tag">' + esc(firms) + " · " + esc(label(n.topic)) + "</span><div>" + esc(n.title) + '</div><div class="src">' + esc(n.source) + "</div></div></summary>" +
        (n.our_read ? '<p class="muted"><b>Our read.</b> ' + esc(n.our_read) + "</p>" : "") +
        '<p><a href="' + esc(n.url) + '">Source</a></p></details>';
    }).join("");
  }

  function rowsForTab() {
    const firms = FIRMS?.firms || [];
    const deals = (DEALS?.deals || []).filter(liveDeal);
    const rows = [];
    firms.forEach((f) => {
      if (f.affiliate?.status === "do_not_promote") return;
      (f.plans || []).forEach((p) => {
        const tags = f.fit_tags || [];
        if (!tags.includes(trader) && trader !== "budget_eval") return;
        if (trader === "budget_eval" && !(tags.includes("budget_eval") || (p.price != null && p.price < 100))) return;
        const deal = deals.find((d) => d.firm_id === f.id && (!d.plan_id || d.plan_id === p.id) && (d.trader_types || []).includes(trader));
        rows.push({ firm: f, plan: p, deal });
      });
    });
    rows.sort((a, b) => {
      const av = sortKey === "size" ? (a.plan.account_size ?? 1e15) : (a.deal?.price_after ?? a.plan.price ?? 1e15);
      const bv = sortKey === "size" ? (b.plan.account_size ?? 1e15) : (b.deal?.price_after ?? b.plan.price ?? 1e15);
      return (av - bv) * sortDir;
    });
    return rows;
  }

  function renderDeals() {
    $("type-tabs").innerHTML = TYPES.map(([id, label]) => '<button class="tab' + (id === trader ? " on" : "") + '" role="tab" aria-selected="' + (id === trader) + '" data-type="' + id + '">' + label + "</button>").join("");
    const rows = rowsForTab();
    $("deals-meta").textContent = (FIRMS?.generated_at ? "Firms checked from files generated " + fmtDT(new Date(FIRMS.generated_at)) + ". " : "") + "Unknown values render as —. Rankings follow Methodology, not commission.";
    if (!rows.length) { $("deals-table").innerHTML = '<div class="empty">No plans match this trader type in the current file.</div>'; return; }
    $("deals-table").innerHTML = '<div class="table-scroll"><table class="deals"><thead><tr>' +
      "<th>Firm</th><th>Plan</th><th><button class=\"sort\" type=\"button\" data-sort=\"size\" aria-sort=\"" + (sortKey === "size" ? (sortDir > 0 ? "ascending" : "descending") : "none") + "\">Size</button></th>" +
      "<th><button class=\"sort\" type=\"button\" data-sort=\"price\" aria-sort=\"" + (sortKey === "price" ? (sortDir > 0 ? "ascending" : "descending") : "none") + "\">Price</button></th>" +
      "<th>Offer</th><th>Drawdown</th><th>Daily</th><th>News</th><th>Split</th><th>Checked</th><th>Link</th></tr></thead><tbody>" +
      rows.map((r, i) => {
        const link = W.firmLink(r.firm);
        const price = r.deal?.price_after ?? r.plan.price;
        const stale = r.deal ? staleDeal(r.deal) : (r.plan.checked_at && (Date.now() - new Date(r.plan.checked_at) > 7 * 86400000));
        const disc = r.deal ? ((r.deal.discount_pct != null ? r.deal.discount_pct + "%" : "") + (r.deal.code ? (r.deal.discount_pct != null ? " · " : "") + r.deal.code : "") || "Offer") : "—";
        return '<tr class="clk" data-i="' + i + '"><td>' + esc(r.firm.name) + (r.firm.affiliate?.status === "hold" ? '<small>Affiliate hold</small>' : "") + "</td><td>" + esc(r.plan.name) + "</td><td>" + (r.plan.account_size != null ? "$" + Number(r.plan.account_size).toLocaleString("en-US") : "—") + "</td><td>" + esc(money(price, r.plan.currency)) + (stale ? '<small class="deal-note">Check current price</small>' : "") + "</td><td>" + esc(disc) + "</td><td>" + esc(label(r.plan.drawdown_type)) + "</td><td>" + (r.plan.daily_loss_pct != null ? r.plan.daily_loss_pct + "%" : "—") + "</td><td>" + esc(label(r.plan.news_trading)) + "</td><td>" + (r.plan.payout_split_pct != null ? r.plan.payout_split_pct + "%" : "—") + "</td><td>" + esc(when(r.plan.checked_at)) + '</td><td><a href="' + esc(link.href) + '" target="_blank" rel="' + (link.affiliate ? "sponsored noopener noreferrer" : "noopener noreferrer") + '">' + (link.affiliate ? "Affiliate link" : "View firm") + "</a>" + (link.affiliate ? '<small class="aff-label">affiliate link</small>' : "") + "</td></tr>" +
          '<tr class="detail" hidden data-d="' + i + '"><td colspan="11"><p>' + esc(r.plan.notes || r.firm.notes || "") + '</p><p class="src">Rules: <a href="' + esc(r.plan.source_url || r.firm.rules_url || r.firm.site_url) + '">source</a> · checked ' + esc(when(r.plan.checked_at)) + (r.deal ? ' · Deal source: <a href="' + esc(r.deal.source_url) + '">' + esc(r.deal.title) + "</a>" : "") + "</p></td></tr>";
      }).join("") + "</tbody></table></div>";
    $("deals-table").querySelectorAll("tr.clk").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        const d = $("deals-table").querySelector('tr.detail[data-d="' + tr.dataset.i + '"]');
        if (d) d.hidden = !d.hidden;
      });
    });
  }

  function renderMatrix() {
    const firms = (FIRMS?.firms || []).filter((f) => f.affiliate?.status !== "do_not_promote");
    $("matrix").innerHTML = '<div class="table-scroll"><table><thead><tr><th>Firm</th><th>Markets</th><th>Best for</th><th>Pass stats</th></tr></thead><tbody>' +
      firms.map((f) => {
        const stats = (f.published_stats || []).length ? f.published_stats.map((s) => s.value_pct + "% " + s.label).join("; ") : "Not disclosed by firm";
        return "<tr><td>" + esc(f.name) + "</td><td>" + esc((f.markets || []).map(label).join(", ")) + "</td><td>" + esc((f.fit_tags || []).map(label).join(", ")) + "</td><td>" + esc(stats) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-type]"); if (t) { trader = t.dataset.type; renderDeals(); }
    const s = e.target.closest("[data-sort]"); if (s) { const k = s.dataset.sort; if (sortKey === k) sortDir *= -1; else { sortKey = k; sortDir = 1; } renderDeals(); }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "firm-filter") { firmFilter = e.target.value; renderNews(); }
    if (e.target.id === "topic-filter") { topicFilter = e.target.value; renderNews(); }
  });

  async function main() {
    [FIRMS, DEALS, NEWS] = await Promise.all([W.localJson("prop_firms.json"), W.localJson("deals.json"), W.localJson("prop_news.json")]);
    const firms = FIRMS?.firms || [];
    $("firm-filter").innerHTML = '<option value="">All firms</option>' + firms.map((f) => '<option value="' + esc(f.id) + '">' + esc(f.name) + "</option>").join("");
    renderNews(); renderDeals(); renderMatrix();
    const live = await W.newest("live.json");
    W.setFresh(live); W.renderTape(live);
  }
  main();
})();
