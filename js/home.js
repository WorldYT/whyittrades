(() => {
  "use strict";
  const W = window.WIT;
  const { $, esc, RM, fmtT, fmtDT, fmtD, dayKey, dayLabel, dayShort, pct, cls, sign, num, newest, spark } = W;

  let LIVE = null, SITE = null, CH = null, PROP = null, NEWS = null;
  let selKey = "^GSPC", selTF = "1D", selDay = null, heatMode = "equal", highOnly = false, watchSort = "default";
  let chart, series, markersApi, fedChart, fedA, fedB, crossIdx = 0, seriesPts = [];
  let tick = null;

  const MEANING = [
    [/core cpi|cpi|ppi|pce|inflation|price index/i, "Inflation prints steer Fed odds. Hotter than forecast could lift hike odds: pressure on growth stocks, crypto and gold, support for the dollar. Cooler could do the reverse."],
    [/retail sales/i, "Consumer-spending gauge. Strong could back the dollar and yields but also keep hike odds high; weak raises growth worries for retail and cyclicals."],
    [/non-farm|nfp|employment change|unemployment rate|average hourly/i, "The jobs print. Hot jobs and wages could push hike odds up and hit rate-sensitive assets; a miss could lift bonds and gold while worrying equities."],
    [/jobless claims|jolts|adp/i, "Labor-market read. Low claims can read as a tight labor market; a jump can signal cooling."],
    [/fomc|federal funds|rate decision|fed chair|powell|press conference|dot plot/i, "The Fed itself. Surprises versus market odds move indices, the dollar, gold and BTC."],
    [/pmi|ism|philly|empire|manufacturing|services/i, "Activity gauge. Prices-paid sub-indexes can matter more than the headline for Fed odds."],
    [/michigan|uom|consumer sentiment|consumer confidence|inflation expectations/i, "Sentiment plus inflation expectations."],
    [/gdp/i, "Growth scorecard. A big miss could fuel recession talk; a beat supports cyclicals and the dollar."],
    [/crude oil inventor|eia/i, "Weekly US oil stocks. A bigger draw than forecast could support WTI; a build could weigh on it."],
    [/housing|home sales|building permits|housing starts/i, "Rate-sensitive housing data."],
    [/auction|treasury|bond|note/i, "Weak demand at Treasury auctions can push yields up quickly."]
  ];
  const meaningFor = (n) => (MEANING.find(([re]) => re.test(n)) || [0, "A scheduled US data release. The surprise versus forecast is what moves prices, not the number alone."])[1];
  const seriesFor = (key, tf) => CH?.series?.[key]?.[tf];

  function notice() {
    let h = "";
    const age = LIVE ? (Date.now() - new Date(LIVE.generated_at)) / 3600000 : 99;
    if (!LIVE) h += '<div class="warn">Live market data could not load. Showing nothing rather than guessing.</div>';
    else if (age > 3) h += '<div class="warn">Live data was generated ' + esc(LIVE.generated_at_ct || W.fmtDT(new Date(LIVE.generated_at))) + " (" + esc(W.ago(new Date(LIVE.generated_at))) + "), so the automatic refresh is delayed. Numbers below carry their own timestamps.</div>";
    if (SITE?.headlines_stale && SITE.news_fetched_at) h += '<div class="warn">Headline feeds did not respond. Showing the last good copy from ' + esc(SITE.news_fetched_at_ct || fmtDT(new Date(SITE.news_fetched_at))) + ".</div>";
    $("notice").innerHTML = h;
  }

  function lead() {
    const rows = (LIVE?.snapshot || []).filter((r) => !["yield", "vix"].includes(r.key) && typeof r.change_pct === "number");
    const top = rows.slice().sort((a, b) => Math.abs(b.change_pct) - Math.abs(a.change_pct))[0];
    const el = $("lead");
    if (!top) { el.innerHTML = '<p class="empty">No live movers in the latest snapshot.</p>'; return; }
    const stories = SITE?.brief?.stories || [];
    const why = stories.find((s) => new RegExp(top.name.split(" ")[0], "i").test(s.text));
    el.innerHTML = '<div class="lead-line"><div><div class="kicker">Lead mover</div><strong>' + esc(top.name) + '</strong></div>' +
      '<div class="px ' + cls(top.change_pct) + '">' + pct(top.change_pct) + "</div>" +
      '<div class="muted">' + esc(num(top.price, top.kind)) + " · vs prior close · " + esc(fmtDT(new Date(top.as_of))) + " · " + esc(top.source) + "</div></div>" +
      '<p class="lede" style="margin-top:12px">' + (why ? esc(why.text) + ' <span class="src">Source: ' + esc(why.sources || "brief") + "</span>" : "Moved " + pct(top.change_pct) + " versus the prior close. No sourced reason is on file yet.") + "</p>";
  }

  function renderWatch() {
    const rows = (LIVE?.snapshot || []).slice();
    if (watchSort === "chg") rows.sort((a, b) => b.change_pct - a.change_pct);
    if (!rows.length) { $("watch").innerHTML = '<div class="empty">No market data loaded.</div>'; return; }
    $("watch-sub").textContent = "Updated " + (LIVE.generated_at_ct || "") + ". Click a row to load the chart.";
    $("watch").innerHTML = '<div class="table-scroll"><table><thead><tr><th>Market</th><th>Last</th><th><button class="sort" type="button" id="sort-chg">Chg %</button></th><th class="hide-sm">5D</th></tr></thead><tbody>' +
      rows.map((r) => '<tr class="clk' + (r.symbol === selKey ? " sel" : "") + '" tabindex="0" data-key="' + esc(r.symbol) + '"><td>' + esc(r.name) + (r.stale ? ' <span class="src">stale</span>' : "") + "<small>" + esc(r.source) + "</small></td><td>" + esc(num(r.price, r.kind)) + '</td><td class="' + cls(r.change_pct) + '">' + pct(r.change_pct) + '</td><td class="hide-sm">' + spark(seriesFor(r.symbol, "5D")) + "</td></tr>").join("") +
      "</tbody></table></div>";
    $("watch").querySelectorAll("tr.clk").forEach((tr) => {
      const go = () => { selKey = tr.dataset.key; drawChart(); renderWatch(); };
      tr.addEventListener("click", go);
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    });
    const sb = $("sort-chg");
    if (sb) sb.addEventListener("click", () => { watchSort = watchSort === "chg" ? "default" : "chg"; renderWatch(); });
  }

  function chartOptions(el) {
    return {
      layout: { background: { color: "#0D1017" }, textColor: "#A3A7B0", fontFamily: "IBM Plex Mono, monospace", attributionLogo: true },
      grid: { vertLines: { color: "rgba(255,255,255,0.06)" }, horzLines: { color: "rgba(255,255,255,0.06)" } },
      crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.16)" },
      timeScale: { borderColor: "rgba(255,255,255,0.16)", timeVisible: true, secondsVisible: false },
      width: el.clientWidth,
      height: el.clientHeight
    };
  }

  function ensureChart() {
    const el = $("chart-area");
    if (!window.LightweightCharts) { el.innerHTML = '<div class="empty">Chart library failed to load.</div>'; return false; }
    if (chart) { chart.applyOptions({ width: el.clientWidth, height: el.clientHeight }); return true; }
    chart = LightweightCharts.createChart(el, chartOptions(el));
    series = chart.addSeries(LightweightCharts.AreaSeries, {
      lineColor: "#E5A91A", topColor: "rgba(229,169,26,0.18)", bottomColor: "rgba(229,169,26,0.0)", lineWidth: 2, priceLineVisible: false
    });
    chart.subscribeCrosshairMove((param) => {
      const tip = $("chart-tip");
      if (!param || !param.time || !param.seriesData) { tip.hidden = true; return; }
      const pt = param.seriesData.get(series);
      if (!pt) { tip.hidden = true; return; }
      const row = (LIVE?.snapshot || []).find((r) => r.symbol === selKey);
      const px = pt.value ?? pt.close;
      const prev = row?.prev_close;
      const chg = prev ? ((px - prev) / prev) * 100 : null;
      tip.hidden = false;
      tip.innerHTML = fmtDT(new Date(param.time * 1000)) + "<br>" + esc(num(px, row?.kind)) + (chg == null ? "" : ' <span class="' + cls(chg) + '">' + pct(chg) + " vs prior close</span>");
      const x = param.point?.x || 0;
      tip.style.left = Math.min(Math.max(x + 12, 8), el.clientWidth - 180) + "px";
      tip.style.top = "8px";
    });
    el.tabIndex = 0;
    el.addEventListener("keydown", (e) => {
      if (!seriesPts.length) return;
      if (e.key === "ArrowRight") crossIdx = Math.min(seriesPts.length - 1, crossIdx + 1);
      else if (e.key === "ArrowLeft") crossIdx = Math.max(0, crossIdx - 1);
      else if (e.key === "Home") crossIdx = 0;
      else if (e.key === "End") crossIdx = seriesPts.length - 1;
      else return;
      e.preventDefault();
      const p = seriesPts[crossIdx];
      chart.setCrosshairPosition(p.value, p.time, series);
    });
    return true;
  }

  function drawChart() {
    const row = (LIVE?.snapshot || []).find((r) => r.symbol === selKey);
    if (!row) return;
    $("chart-tabs").innerHTML = (LIVE.snapshot || []).map((r) => '<button class="tab' + (r.symbol === selKey ? " on" : "") + '" data-k="' + esc(r.symbol) + '" role="tab" aria-selected="' + (r.symbol === selKey) + '">' + esc(r.name) + "</button>").join("");
    $("tf").innerHTML = ["1D", "5D", "1M"].map((t) => '<button class="tab' + (t === selTF ? " on" : "") + '" data-tf="' + t + '"' + (seriesFor(selKey, t) ? "" : " disabled") + ">" + t + "</button>").join("");
    const s = seriesFor(selKey, selTF) || [];
    let chg = row.change_pct, last = row.price;
    if (s.length > 1 && selTF !== "1D") { last = s[s.length - 1][1]; chg = ((last - s[0][1]) / s[0][1]) * 100; }
    $("chart-head").innerHTML = "<div><b>" + esc(row.name) + '</b> <span class="muted">' + esc(selTF) + '</span></div><div class="chart-readout">' + esc(num(last, row.kind)) + ' <span class="' + cls(chg) + '">' + pct(chg) + "</span></div>";
    $("chart-src").textContent = "Source: " + row.source + " · as of " + fmtDT(new Date(row.as_of)) + ". Delayed quotes, for information only.";
    if (!ensureChart()) return;
    seriesPts = s.map((p) => ({ time: p[0], value: p[1] }));
    series.setData(seriesPts);
    (series.priceLines?.() || []).forEach((ln) => series.removePriceLine(ln));
    if (row.prev_close) {
      series.createPriceLine({ price: row.prev_close, color: "#8B909A", lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: "Prior close" });
    }
    const t0 = seriesPts[0]?.time, t1 = seriesPts[seriesPts.length - 1]?.time;
    const marks = (LIVE?.calendar || []).filter((e) => e.impact === "High").map((e) => {
      const t = Math.floor(new Date(e.time).getTime() / 1000);
      return { time: t, position: "aboveBar", color: "#E5A91A", shape: "circle", text: e.event };
    }).filter((m) => t0 && m.time >= t0 && m.time <= t1);
    if (LightweightCharts.createSeriesMarkers) {
      if (markersApi) markersApi.setMarkers(marks);
      else markersApi = LightweightCharts.createSeriesMarkers(series, marks);
    }
    chart.timeScale().fitContent();
    crossIdx = Math.max(0, seriesPts.length - 1);
    $("chart-table").innerHTML = "<table><caption class='sr-only'>" + esc(row.name) + " " + selTF + " series</caption><thead><tr><th>Time CT</th><th>Value</th></tr></thead><tbody>" +
      seriesPts.map((p) => "<tr><td>" + esc(fmtDT(new Date(p.time * 1000))) + "</td><td>" + esc(num(p.value, row.kind)) + "</td></tr>").join("") + "</tbody></table>";
  }

  function heatColor(c) {
    const a = Math.min(0.72, 0.16 + Math.abs(c) * 0.22);
    return c >= 0 ? "rgba(95,181,138," + a.toFixed(2) + ")" : "rgba(217,112,106," + a.toFixed(2) + ")";
  }

  function renderHeat() {
    const s = (LIVE?.sectors || []).slice();
    $("heat-sub").textContent = s.length ? "S&P 500 sector ETFs, vs prior close. As of " + (LIVE.generated_at_ct || "") + "." : "Sector data unavailable.";
    const list = $("heat-bars");
    const sorted = s.slice().sort((a, b) => b.change_pct - a.change_pct);
    list.innerHTML = sorted.map((r) => {
      const w = Math.min(100, Math.abs(r.change_pct) * 18);
      return '<div class="barrow"><b>' + esc(r.name) + '</b><i><em style="width:' + w + "%;background:" + heatColor(r.change_pct) + '"></em></i><span class="' + cls(r.change_pct) + '">' + pct(r.change_pct) + "</span></div>";
    }).join("") || '<div class="empty">Sector data unavailable.</div>';
    const box = $("treemap");
    if (!s.length || !window.d3) { box.innerHTML = ""; return; }
    const w = box.clientWidth || 600, h = box.clientHeight || 280;
    const root = d3.hierarchy({ children: s.map((r) => ({ ...r, value: heatMode === "chg" ? Math.max(0.15, Math.abs(r.change_pct)) : 1 })) }).sum((d) => d.value);
    d3.treemap().size([w, h]).paddingInner(1)(root);
    box.innerHTML = root.leaves().map((n) => {
      const r = n.data;
      return '<div class="tm-tile" tabindex="0" title="' + esc(r.name + " " + pct(r.change_pct) + " · " + r.symbol) + '" style="left:' + n.x0 + "px;top:" + n.y0 + "px;width:" + (n.x1 - n.x0) + "px;height:" + (n.y1 - n.y0) + "px;background:" + heatColor(r.change_pct) + '"><b>' + esc(r.name) + "</b><span>" + pct(r.change_pct) + "</span><small>" + esc(r.symbol) + (r.price != null ? " · " + r.price : "") + "</small></div>";
    }).join("");
  }

  function renderFed() {
    const f = LIVE?.fed_odds;
    if (!f) { $("fed-panel").innerHTML = '<div class="empty">Fed odds are unavailable right now.</div>'; return; }
    $("fed-sub").textContent = (f.sub_title || "") + " · fetched " + fmtDT(new Date(f.fetched_at)) + ". Market-implied, not our forecast.";
    const bars = (outs) => outs.slice(0, 4).map((o) => '<div class="odds-row"><div>' + esc(o.label) + '<div class="meter"><span style="width:' + Math.max(1, Math.min(100, o.prob)) + '%"></span></div></div><b>' + o.prob.toFixed(1) + "%</b></div>").join("");
    let h = '<p class="src"><a href="' + esc(f.url) + '">Kalshi</a> · ' + esc(f.source || "Kalshi public trade API") + "</p>" + bars(f.outcomes);
    if (f.polymarket) h += '<p class="src" style="margin-top:12px"><a href="' + esc(f.polymarket.url) + '">Polymarket</a> · ' + esc(f.polymarket.source || "") + "</p>" + bars(f.polymarket.outcomes);
    $("fed-panel").innerHTML = h + '<div id="fed-hist" aria-label="Fed odds history"></div><p class="fine">History: Kalshi top outcomes from charts.json.</p>';
    const fh = CH?.fed_history, keys = fh ? Object.keys(fh) : [];
    const el = $("fed-hist");
    if (!keys.length || !window.LightweightCharts) return;
    if (fedChart) { fedChart.remove(); fedChart = null; }
    fedChart = LightweightCharts.createChart(el, { ...chartOptions(el), height: 160, attributionLogo: false });
    fedA = fedChart.addSeries(LightweightCharts.LineSeries, { color: "#E5A91A", lineWidth: 2 });
    fedA.setData((fh[keys[0]] || []).map((p) => ({ time: p[0], value: p[1] })));
    if (keys[1]) {
      fedB = fedChart.addSeries(LightweightCharts.LineSeries, { color: "#8B909A", lineWidth: 1 });
      fedB.setData((fh[keys[1]] || []).map((p) => ({ time: p[0], value: p[1] })));
    }
    fedChart.timeScale().fitContent();
  }

  function fmtCountdown(ms) {
    if (ms <= 0) return "now";
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return (d ? d + "d " : "") + pad(h) + ":" + pad(m) + ":" + pad(sec);
  }

  function renderCal() {
    const evs = (LIVE?.calendar || []).slice().filter((e) => !highOnly || e.impact === "High");
    if (!evs.length) { $("cal-panel").innerHTML = '<div class="empty">No matching US events in the next 7 days.</div>'; return; }
    const days = [], map = {};
    const base = new Date();
    for (let i = 0; i < 8; i++) { const d = new Date(base.getTime() + i * 86400000), k = dayKey(d); map[k] = { k, d, items: [] }; days.push(map[k]); }
    evs.forEach((e) => { const g = map[dayKey(new Date(e.time))]; if (g) g.items.push(e); });
    if (!selDay || !map[selDay]) selDay = (days.find((d) => d.items.length) || days[0]).k;
    const nxt = (LIVE.calendar || []).find((e) => new Date(e.time) > Date.now());
    $("cal-panel").innerHTML =
      (nxt ? '<div class="next-up"><span class="kicker">Next up</span><b>' + esc(nxt.event) + '</b><span class="countdown" id="cd" data-t="' + esc(nxt.time) + '"></span><span class="imp ' + esc(nxt.impact) + '">' + esc(nxt.impact) + "</span></div>" : "") +
      '<div class="heat-tools"><button type="button" class="tab' + (highOnly ? " on" : "") + '" id="high-only" aria-pressed="' + highOnly + '">High only</button></div>' +
      '<div class="daystrip" role="tablist">' + days.map((g) => '<button class="dtab' + (g.k === selDay ? " on" : "") + '" data-day="' + g.k + '" role="tab"><small>' + esc(dayShort(g.d)) + "</small><b>" + esc(fmtD(g.d).split(" ")[1]) + "</b></button>").join("") +
      '</div><div id="day-list"></div>';
    $("cal-panel").querySelectorAll(".dtab").forEach((b) => b.addEventListener("click", () => { selDay = b.dataset.day; renderCal(); }));
    $("high-only").addEventListener("click", () => { highOnly = !highOnly; renderCal(); });
    drawDay(map[selDay]);
    const upd = () => { const c = $("cd"); if (!c) return; c.textContent = fmtCountdown(new Date(c.dataset.t) - Date.now()); };
    upd();
    clearInterval(tick);
    tick = setInterval(upd, RM ? 30000 : 1000);
  }

  function drawDay(g) {
    if (!g) return;
    $("day-list").innerHTML = g.items.length ? g.items.map((e) => {
      const released = new Date(e.time) <= Date.now();
      return '<details class="ev"><summary><span class="t">' + esc(fmtT(new Date(e.time))) + '</span><span class="n">' + esc(e.event) + (released ? ' <span class="released">Released</span>' : "") + "<small>" + (e.forecast ? "Forecast " + esc(e.forecast) : "No forecast") + (e.prior ? " · Prior " + esc(e.prior) : "") + (e.actual ? " · Actual " + esc(e.actual) : "") + '</small></span><span class="imp ' + esc(e.impact) + '">' + esc(e.impact) + "</span></summary><div class=\"mean\">" + esc(meaningFor(e.event)) + "<small>General guide, not a prediction. Source: Forex Factory.</small></div></details>";
    }).join("") : '<div class="empty">No matching events on ' + esc(dayLabel(g.d)) + ".</div>";
  }

  function renderCatalysts() {
    const today = dayKey(new Date());
    const tom = dayKey(new Date(Date.now() + 86400000));
    const evs = (LIVE?.calendar || []).filter((e) => e.impact === "High" && (dayKey(new Date(e.time)) === today || dayKey(new Date(e.time)) === tom));
    const movers = (LIVE?.snapshot || []).filter((r) => typeof r.change_pct === "number").slice().sort((a, b) => Math.abs(b.change_pct) - Math.abs(a.change_pct)).slice(0, 3);
    let h = "";
    if (evs.length) h += evs.map((e) => '<article class="headline"><div class="kicker">' + esc(e.impact) + " · " + esc(fmtDT(new Date(e.time))) + "</div><strong>" + esc(e.event) + "</strong><p class=\"muted\">" + esc(meaningFor(e.event)) + '</p><p class="src">Source: Forex Factory' + (e.forecast ? " · Forecast " + esc(e.forecast) : "") + "</p></article>").join("");
    if (movers.length) h += movers.map((r) => '<article class="headline"><div class="kicker">Mover · ' + esc(r.source) + "</div><strong>" + esc(r.name) + '</strong> <span class="' + cls(r.change_pct) + '">' + pct(r.change_pct) + '</span><p class="src">As of ' + esc(fmtDT(new Date(r.as_of))) + "</p></article>").join("");
    $("catalysts").innerHTML = h || '<div class="empty">No high-impact events today or tomorrow, and no movers loaded.</div>';
  }

  function renderBrief() {
    const b = SITE?.brief;
    if (!b) { $("brief-panel").innerHTML = '<div class="empty">No brief published yet.</div>'; return; }
    $("brief-sub").textContent = (b.kind === "template" ? "Templated at " : "From ") + (b.posted_at_ct || "") + ". Every figure is copied from sourced inputs.";
    $("brief-panel").innerHTML = '<ul class="brief-list">' + (b.stories || []).map((s) => "<li>" + (s.url ? '<a href="' + esc(s.url) + '">' + esc(s.text) + "</a>" : esc(s.text)) + (s.sources ? '<span class="src">' + esc(s.sources) + "</span>" : "") + "</li>").join("") + "</ul>";
  }

  function renderNews() {
    const news = SITE?.news || [];
    $("news-sub").textContent = SITE?.news_fetched_at_ct ? "Titles quoted at " + SITE.news_fetched_at_ct + ". Notes are keyword templates, not calls." : "";
    $("news-panel").innerHTML = news.length ? news.map((n) => '<article class="headline"><h3>' + (n.url ? '<a href="' + esc(n.url) + '">' + esc(n.title) + "</a>" : esc(n.title)) + '</h3><div class="hmeta"><span>' + esc(n.source || "") + (n.time ? " · " + esc(fmtDT(new Date(n.time))) : "") + "</span></div><details><summary>What this could mean</summary><p class=\"muted\">" + esc(n.why || "No keyword note on this headline.") + "</p></details></article>").join("") : '<div class="empty">No headlines from the feeds yet.</div>';
  }

  function renderLevels() {
    const L = LIVE?.ranges || [];
    $("levels-sub").textContent = "Session high and low from Coinbase, not tested support or resistance.";
    const f = (v) => "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: v < 1 ? 4 : v < 100 ? 2 : 0 });
    $("levels-panel").innerHTML = L.length ? L.map((l) => {
      const p = l.last ? Math.max(0, Math.min(100, ((l.last - l.support) / (l.resistance - l.support || 1)) * 100)) : 50;
      return '<div class="rrow"><b>' + esc(l.symbol) + '</b><div class="rbar"><span>' + f(l.support) + '</span><div class="rt"><i style="left:' + p.toFixed(1) + '%"></i></div><span>' + f(l.resistance) + "</span></div></div>";
    }).join("") : '<div class="empty">No range data.</div>';
  }

  function renderReels() {
    const posts = SITE?.posts || [];
    $("reels-panel").innerHTML = posts.length ? posts.slice(0, 8).map((p) => '<a class="reel-row" href="' + esc(p.url) + '"><span class="src">' + esc(p.type) + " · " + esc(p.date) + "</span><span>" + esc(p.title) + "</span></a>").join("") : '<div class="empty">Nothing published yet.</div>';
  }

  function renderPropTeaser() {
    const items = NEWS?.items || [];
    $("prop-teaser").innerHTML = (items.length ? items.slice(0, 3).map((n) => '<article class="headline"><div class="src">' + esc(n.source) + "</div><a href=\"" + esc(n.url) + '">' + esc(n.title) + "</a></article>").join("") : '<p class="empty">No prop firm updates published yet.</p>') +
      '<p><a href="quiz/">Find your trader type</a> · <a href="prop-firms/">Open the Prop Firm Edge hub</a></p>';
  }

  function renderAll() {
    W.setFresh(LIVE); W.renderTape(LIVE); notice(); lead(); renderWatch(); drawChart(); renderHeat(); renderFed(); renderCal(); renderCatalysts();
  }

  document.addEventListener("click", (e) => {
    const k = e.target.closest("[data-k]"); if (k) { selKey = k.dataset.k; drawChart(); renderWatch(); return; }
    const t = e.target.closest("[data-tf]"); if (t && !t.disabled) { selTF = t.dataset.tf; drawChart(); }
    const hm = e.target.closest("[data-heat]"); if (hm) { heatMode = hm.dataset.heat; renderHeat(); }
  });
  window.addEventListener("resize", () => { if (chart) drawChart(); renderHeat(); });

  async function main() {
    $("today").textContent = new Intl.DateTimeFormat("en-US", { timeZone: W.CT, weekday: "long", month: "long", day: "numeric" }).format(new Date());
    [LIVE, SITE, CH, NEWS] = await Promise.all([newest("live.json"), newest("site.json"), newest("charts.json"), W.localJson("prop_news.json")]);
    renderAll(); renderBrief(); renderNews(); renderLevels(); renderReels(); renderPropTeaser();
    $("footer-disclaimer").textContent = SITE?.disclaimer || "Not financial advice. Market information only.";
    if (!RM && window.gsap) gsap.from(".hero h1, .hero .lede", { opacity: 0, y: 8, duration: 0.45, stagger: 0.08, ease: "power2.out" });
    setInterval(async () => {
      const [l, c] = await Promise.all([newest("live.json"), newest("charts.json")]);
      if (l) { LIVE = l; if (c) CH = c; renderAll(); }
    }, 300000);
  }
  main();
})();
