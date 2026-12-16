(() => {
"use strict";
// ---- Config -------------------------------------------------------------
// Leave a string empty to hide that block. Only https links are shown.
// NEWSLETTER_URL may also be a mailto: link. Nothing here is collected on this site.
const SUPPORT_URL = "";
const NEWSLETTER_URL = "";
const AFFILIATE_URL = "";
const AFFILIATE_LABEL = "";
// -------------------------------------------------------------------------
const RAW = "https://raw.githubusercontent.com/WorldYT/whyittrades/main/data/";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CT = "America/Chicago";
const RM = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) || /[?&]still/.test(location.search);
const fmtT = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, hour: "numeric", minute: "2-digit" }).format(d);
const fmtDT = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d) + " CT";
const fmtD = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, month: "short", day: "numeric" }).format(d);
const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: CT }).format(d);
const dayLabel = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "long", month: "short", day: "numeric" }).format(d);
const dayShort = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "short" }).format(d);
const ago = (d) => { const m = Math.round((Date.now() - d.getTime()) / 60000); if (m < 1) return "just now"; if (m < 60) return m + " min ago"; const h = Math.round(m / 60); if (h < 48) return h + " h ago"; return Math.round(h / 24) + " d ago"; };
const pct = (v) => (v > 0 ? "+" : "") + v.toFixed(2) + "%";
const cls = (v) => (v > 0.005 ? "up" : v < -0.005 ? "down" : "flat");
const arrow = (v) => (v > 0.005 ? "▲" : v < -0.005 ? "▼" : "•");
const num = (v, k) => (k === "rate" ? v.toFixed(2) + "%" : k === "commodity" ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : k === "crypto" ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 0 }) : v.toLocaleString("en-US", { maximumFractionDigits: 2 }));
const NS = "http://www.w3.org/2000/svg";

async function newest(file) {
  const t = "?t=" + Math.floor(Date.now() / 120000), out = [];
  await Promise.all([RAW + file + t, "data/" + file + t].map(async (u) => { try { const r = await fetch(u, { cache: "no-store" }); if (r.ok) out.push(await r.json()); } catch (e) {} }));
  out.sort((a, b) => new Date(b.generated_at || 0) - new Date(a.generated_at || 0));
  return out[0] || null;
}

// ---- Effects: count-up + scroll reveal ----------------------------------
const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); e.target.querySelectorAll("[data-count]").forEach(countUp); io.unobserve(e.target); } }), { threshold: 0.08 }) : null;
function reveal(root) { (root || document).querySelectorAll(".reveal:not(.seen)").forEach((el) => { el.classList.add("seen"); if (io && !RM) io.observe(el); else { el.classList.add("in"); el.querySelectorAll("[data-count]").forEach(countUp); } }); }
function countUp(el) {
  const to = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0, pre = el.dataset.pre || "", suf = el.dataset.suf || "", sign = el.dataset.sign === "1";
  const show = (v) => { el.textContent = pre + (sign && v > 0 ? "+" : "") + v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf; };
  if (RM || !isFinite(to)) return show(to);
  const t0 = performance.now(), dur = 900;
  const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); show(to * e); if (p < 1) requestAnimationFrame(step); else show(to); };
  requestAnimationFrame(step);
}
const cu = (v, dec, o = {}) => '<span data-count="' + v + '" data-dec="' + dec + '"' + (o.pre ? ' data-pre="' + esc(o.pre) + '"' : "") + (o.suf ? ' data-suf="' + esc(o.suf) + '"' : "") + (o.sign ? ' data-sign="1"' : "") + ">" + (o.pre || "") + (o.sign && v > 0 ? "+" : "") + Number(v).toFixed(dec) + (o.suf || "") + "</span>";

// ---- SVG helpers --------------------------------------------------------
function spark(pts, w = 84, h = 28) {
  if (!pts || pts.length < 2) return "";
  const ys = pts.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), r = hi - lo || 1;
  const d = pts.map((p, i) => (i ? "L" : "M") + ((i / (pts.length - 1)) * w).toFixed(1) + " " + (h - 2 - ((p[1] - lo) / r) * (h - 4)).toFixed(1)).join("");
  return '<svg class="spark" viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" aria-hidden="true"><path d="' + d + 'L' + w + " " + h + "L0 " + h + 'Z" fill="url(#g-gold)" opacity=".35"/><path d="' + d + '" fill="none" stroke="#F5B700" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
function lineChart(el, pts, o = {}) {
  const w = el.clientWidth || 340, h = o.h || 250, pad = { l: 8, r: 54, t: 12, b: 24 };
  if (!pts || pts.length < 2) { el.innerHTML = '<div class="empty">No chart data for this range.</div>'; return; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  let lo = o.lo ?? Math.min(...ys), hi = o.hi ?? Math.max(...ys); const padY = (hi - lo || 1) * 0.08; lo -= padY; hi += padY;
  const X = (t) => pad.l + ((t - xs[0]) / (xs[xs.length - 1] - xs[0] || 1)) * (w - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);
  const line = pts.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("");
  const fmtY = o.fmtY || ((v) => v.toLocaleString("en-US", { maximumFractionDigits: hi - lo < 5 ? 2 : 0 }));
  let grid = "";
  for (let i = 0; i < 4; i++) { const v = lo + ((hi - lo) * i) / 3, y = Y(v); grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + y + '" y2="' + y + '" class="grid"/><text x="' + (w - pad.r + 6) + '" y="' + (y + 4) + '" class="ax">' + esc(fmtY(v)) + "</text>"; }
  const tl = (t) => (o.dateOnly || o.axisDate ? fmtD(new Date(t * 1000)) : fmtT(new Date(t * 1000)));
  const len = Math.ceil(pts.length * 1.6 + w * 2);
  el.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" width="100%" height="' + h + '" role="img" aria-label="' + esc(o.label || "chart") + '">' + grid +
    '<text x="' + pad.l + '" y="' + (h - 6) + '" class="ax">' + esc(tl(xs[0])) + '</text><text x="' + (w - pad.r) + '" y="' + (h - 6) + '" text-anchor="end" class="ax">' + esc(tl(xs[xs.length - 1])) + "</text>" +
    '<path d="' + line + "L" + X(xs[xs.length - 1]) + " " + (h - pad.b) + "L" + X(xs[0]) + " " + (h - pad.b) + 'Z" fill="url(#g-gold)" opacity=".5"/>' +
    '<path class="ln" d="' + line + '" fill="none" stroke="#F5B700" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"' + (RM ? "" : ' style="stroke-dasharray:' + 4000 + ";stroke-dashoffset:" + 4000 + '"') + "/>" +
    (o.second ? '<path d="' + o.second.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("") + '" fill="none" stroke="#8a8578" stroke-width="1.6" stroke-dasharray="4 3"/>' : "") +
    '<g class="xh" style="display:none"><line class="vl" y1="' + pad.t + '" y2="' + (h - pad.b) + '"/><circle r="4.5" class="dot"/></g></svg><div class="tip" style="display:none"></div>';
  const ln = el.querySelector(".ln"); if (ln && !RM) requestAnimationFrame(() => { ln.style.transition = "stroke-dashoffset 1s ease"; ln.style.strokeDashoffset = 0; });
  const svg = el.querySelector("svg"), xh = el.querySelector(".xh"), tip = el.querySelector(".tip"), vl = xh.querySelector(".vl"), dot = xh.querySelector(".dot");
  const move = (ev) => {
    const r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * w;
    let best = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.abs(X(p[0]) - px); if (d < bd) { bd = d; best = i; } });
    const p = pts[best], x = X(p[0]), y = Y(p[1]);
    xh.style.display = ""; vl.setAttribute("x1", x); vl.setAttribute("x2", x); dot.setAttribute("cx", x); dot.setAttribute("cy", y);
    tip.style.display = ""; tip.innerHTML = "<b>" + esc((o.fmtTip || fmtY)(p[1])) + "</b> " + esc(o.dateOnly ? fmtD(new Date(p[0] * 1000)) : fmtDT(new Date(p[0] * 1000)));
    tip.style.left = Math.min(Math.max(((x / w) * r.width) - 60, 0), r.width - 150) + "px";
  };
  svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", () => { xh.style.display = "none"; tip.style.display = "none"; });
}
function probDec(p) { return Math.abs(p - Math.round(p)) < 0.05 ? 0 : 1; }
function donut(p, label) {
  const r = 52, c = 2 * Math.PI * r, dec = probDec(p);
  return '<div class="donut"><svg viewBox="0 0 130 130" width="130" height="130" role="img" aria-label="' + esc(label) + " " + p.toFixed(dec) + ' percent"><circle cx="65" cy="65" r="' + r + '" class="d-bg"/><circle cx="65" cy="65" r="' + r + '" class="d-fg" transform="rotate(-90 65 65)" stroke-dasharray="' + c + '" stroke-dashoffset="' + (RM ? c * (1 - p / 100) : c) + '" data-to="' + c * (1 - p / 100) + '"/></svg><div class="d-in">' + cu(p, dec, { suf: "%" }) + "<small>" + esc(label) + "</small></div></div>";
}
function animateDonuts(root) { root.querySelectorAll(".d-fg").forEach((c) => { c.style.transition = "stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)"; setTimeout(() => (c.style.strokeDashoffset = c.dataset.to), 80); }); }

// ---- State --------------------------------------------------------------
let LIVE = null, SITE = null, CH = null, selKey = "^GSPC", selTF = "1D", selDay = null;
const WHY_KEYS = { oil: /crude|oil|wti|brent|hormuz/i, gold: /gold/i, btc: /bitcoin|btc|crypto/i, eth: /ether/i, idx: /s&p|nasdaq|stocks|dow|russell/i, dxy: /dollar|dxy/i, vix: /volatil|vix/i };
const MEANING = [
  [/core cpi|cpi|ppi|pce|inflation|price index/i, "Inflation prints steer Fed odds. Hotter than forecast could lift hike odds: pressure on growth stocks (QQQ), crypto and gold, support for the dollar. Cooler could do the reverse."],
  [/retail sales/i, "Consumer-spending gauge. Strong could back the dollar and yields but also keep hike odds high; weak raises growth worries for retail (XRT) and cyclicals."],
  [/non-farm|nfp|employment change|unemployment rate|average hourly/i, "The big jobs print. Hot jobs and wages could push hike odds up and hit rate-sensitive assets; a miss could lift bonds and gold while worrying equities."],
  [/jobless claims|jolts|adp/i, "Labor-market read. Low claims = tight labor (hawkish tilt); a jump can signal cooling and ease rate fears."],
  [/fomc|federal funds|rate decision|fed chair|powell|press conference|dot plot/i, "The Fed itself. Surprises versus market odds move everything: indices, the dollar, gold, BTC. Watch the statement and projections more than the headline rate."],
  [/pmi|ism|philly|empire|manufacturing|services/i, "Activity gauge: above 50 (or above 0 for regional Fed surveys) = expansion. Prices-paid sub-indexes can matter more than the headline for Fed odds."],
  [/michigan|uom|consumer sentiment|consumer confidence|inflation expectations/i, "Sentiment plus inflation expectations. Rising expected inflation could add to hike pricing; falling sentiment can weigh on consumer names."],
  [/gdp/i, "Growth scorecard. A big miss could fuel recession talk (bonds, gold up); a beat supports cyclicals and the dollar."],
  [/crude oil inventor|eia/i, "Weekly US oil stocks. A bigger draw than forecast could support WTI and energy (XLE); a build could weigh on them."],
  [/housing|home sales|building permits|housing starts/i, "Rate-sensitive housing data. Weak numbers show higher mortgage rates biting (homebuilders, ITB)."],
  [/auction|treasury|bond|note/i, "Weak demand at Treasury auctions can push yields up quickly, which tends to pressure equities and crypto."],
];
const meaningFor = (n) => (MEANING.find(([re]) => re.test(n)) || [0, "A scheduled US data release. The surprise versus forecast is what moves prices, not the number alone."])[1];
const seriesFor = (key, tf) => CH?.series?.[key]?.[tf];

// ---- Renderers ----------------------------------------------------------
function renderNotice() {
  let h = "";
  const age = LIVE ? (Date.now() - new Date(LIVE.generated_at)) / 3600000 : 99;
  if (!LIVE) h += '<div class="warn">Live market data could not load. Showing nothing rather than guessing.</div>';
  else if (age > 3) h += '<div class="warn">Live data is ' + esc(ago(new Date(LIVE.generated_at))) + " old, so the automatic refresh is delayed. Numbers below carry their own timestamps.</div>";
  if (SITE?.headlines_stale && SITE.news_fetched_at) h += '<div class="warn">Headline feeds did not respond. Showing the last good copy from ' + esc(SITE.news_fetched_at_ct || fmtDT(new Date(SITE.news_fetched_at))) + ".</div>";
  else if (SITE?.export?.generated_at) { const ea = (Date.now() - new Date(SITE.export.generated_at)) / 3600000; if (ea > 18) h += '<div class="warn">Headlines and the daily brief were last refreshed ' + esc(SITE.export.generated_at_ct) + " (" + esc(ago(new Date(SITE.export.generated_at))) + ").</div>"; }
  $("notice").innerHTML = h;
}
function renderFresh() {
  const el = $("fresh");
  if (!LIVE) { el.className = "pill pill-stale"; el.textContent = "Data unavailable"; return; }
  const d = new Date(LIVE.generated_at), st = Date.now() - d > 3 * 3600000;
  el.className = "pill " + (st ? "pill-stale" : "pill-ok"); el.textContent = (st ? "Delayed · " : "Live · ") + fmtT(d) + " CT"; el.title = "Live data generated " + LIVE.generated_at_ct + " (" + ago(d) + ")";
}
function renderTicker() {
  const rows = (LIVE?.snapshot || []).filter((r) => typeof r.change_pct === "number" && typeof r.price === "number");
  const bar = $("ticker");
  if (!bar) return;
  if (!rows.length) { bar.hidden = true; return; }
  const item = (r) => '<span><b>' + esc(r.name) + '</b> <span class="' + cls(r.change_pct) + '">' + arrow(r.change_pct) + " " + pct(r.change_pct) + "</span> " + esc(num(r.price, r.kind)) + "</span>";
  const once = rows.map(item).join("");
  $("ticker-track").innerHTML = once + once;
  bar.hidden = false;
}
function renderTop3() {
  const rows = (LIVE?.snapshot || []).filter((r) => !["yield", "vix"].includes(r.key) && typeof r.change_pct === "number");
  const stories = SITE?.brief?.stories || [];
  const grp = (r) => (r.kind === "crypto" ? "crypto" : r.kind === "index" ? "index" : r.key), seen = new Set(), top = [];
  rows.slice().sort((a, b) => Math.abs(b.change_pct) - Math.abs(a.change_pct)).forEach((r) => { if (top.length < 3 && !seen.has(grp(r))) { seen.add(grp(r)); top.push(r); } });
  if (!top.length) { $("top3").innerHTML = '<div class="empty">No live movers right now.</div>'; return; }
  $("top3").innerHTML = top.map((r) => {
    const st = stories.find((s) => (WHY_KEYS[r.key] || /$^/).test(s.text));
    const why = st ? "<b>At brief time:</b> " + esc(st.text) + "<small>Source: " + esc(st.sources || "see brief") + " · from the " + esc(SITE.brief.posted_at_ct) + " brief</small>" : "Moved " + pct(r.change_pct) + " vs the prior close. No sourced reason on file yet. See the brief below.";
    return '<article class="mover" tabindex="0" role="button" aria-expanded="false" data-key="' + esc(r.symbol) + '"><div class="mrow"><div><div class="nm">' + esc(r.name) + '</div><div class="big ' + cls(r.change_pct) + '">' + arrow(r.change_pct) + " " + cu(r.change_pct, 2, { sign: 1, suf: "%" }) + '</div><div class="px">' + esc(num(r.price, r.kind)) + "</div></div>" + spark(seriesFor(r.symbol, "5D"), 110, 44) + '</div><div class="more"><p class="why">' + why + '</p><div class="kv"><span>Prior close</span><b>' + esc(num(r.prev_close, r.kind)) + '</b><span>As of</span><b>' + esc(fmtDT(new Date(r.as_of))) + '</b></div><a href="#charts" class="btn ghost sm" data-chart="' + esc(r.symbol) + '">Open chart</a></div><span class="hint">Tap for details</span></article>';
  }).join("");
  document.querySelectorAll(".mover").forEach((m) => {
    const tg = () => { const o = m.classList.toggle("open"); m.setAttribute("aria-expanded", o); };
    m.addEventListener("click", (e) => { if (e.target.closest("[data-chart]")) return; tg(); });
    m.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tg(); } });
  });
}
function renderSnap() {
  const rows = LIVE?.snapshot || [];
  if (!rows.length) { $("snap-panel").innerHTML = '<div class="empty">No market data loaded.</div>'; return; }
  $("snap-sub").textContent = "Tap a row to chart it. Change vs prior close (crypto: last 24h). Updated " + LIVE.generated_at_ct + ".";
  $("snap-panel").innerHTML = '<table><thead><tr><th>Market</th><th>Last</th><th>Change</th><th class="hide-sm">5-day</th><th class="hide-sm">As of</th></tr></thead><tbody>' + rows.map((r) =>
    '<tr class="clk' + (r.symbol === selKey ? " sel" : "") + '" tabindex="0" data-key="' + esc(r.symbol) + '"><td>' + esc(r.name) + (r.stale ? ' <span class="stale-tag">stale</span>' : "") + "</td><td>" + esc(num(r.price, r.kind)) + '</td><td class="' + cls(r.change_pct) + '">' + arrow(r.change_pct) + " " + pct(r.change_pct) + '</td><td class="hide-sm sp">' + spark(seriesFor(r.symbol, "5D")) + '</td><td class="hide-sm">' + esc(fmtDT(new Date(r.as_of))) + "<small>" + esc(r.source) + "</small></td></tr>").join("") + "</tbody></table>";
  $("snap-panel").querySelectorAll("tr.clk").forEach((tr) => { const go = () => { selKey = tr.dataset.key; drawChart(); document.querySelectorAll("tr.clk").forEach((x) => x.classList.toggle("sel", x === tr)); $("chart-card").scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "nearest" }); }; tr.addEventListener("click", go); tr.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); }); });
}
function drawChart() {
  const row = (LIVE?.snapshot || []).find((r) => r.symbol === selKey); if (!row) return;
  const s = seriesFor(selKey, selTF);
  $("chart-tabs").innerHTML = (LIVE.snapshot || []).map((r) => '<button class="tab' + (r.symbol === selKey ? " on" : "") + '" data-k="' + esc(r.symbol) + '">' + esc(r.name) + "</button>").join("");
  $("tf").innerHTML = ["1D", "5D", "1M"].map((t) => '<button class="tab' + (t === selTF ? " on" : "") + '" data-tf="' + t + '"' + (seriesFor(selKey, t) ? "" : " disabled") + ">" + t + "</button>").join("");
  let chg = row.change_pct, last = row.price;
  if (s && s.length > 1) { if (selTF !== "1D") chg = ((s[s.length - 1][1] - s[0][1]) / s[0][1]) * 100; if (selTF !== "1D") last = s[s.length - 1][1]; }
  $("chart-head").innerHTML = "<div><b>" + esc(row.name) + '</b> <span class="mute">' + esc(selTF) + '</span></div><div class="cbig">' + esc(num(last, row.kind)) + ' <span class="' + cls(chg) + '">' + arrow(chg) + " " + pct(chg) + "</span></div>";
  const k = row.kind;
  lineChart($("chart-area"), s, { dateOnly: selTF === "1M", axisDate: selTF === "5D", label: row.name + " " + selTF, fmtY: (v) => num(v, k).replace(/\.\d+/, (m) => (Math.abs(v) < 100 ? m : "")), fmtTip: (v) => num(v, k) });
}
function renderHeat() {
  const tile = (name, sub, c, big) => { const a = Math.min(0.85, 0.18 + Math.abs(c) * 0.28), col = c >= 0 ? "127,200,160" : "224,122,114"; return '<div class="tile" style="background:rgba(' + col + "," + a.toFixed(2) + ");flex:" + (1 + Math.min(4, Math.abs(c)) * (big ? 1.2 : 0.8)) + ' 1 ' + (big ? 120 : 96) + 'px" tabindex="0" title="' + esc(name + " " + pct(c)) + '"><b>' + esc(name) + "</b><span>" + pct(c) + "</span><small>" + esc(sub) + "</small></div>"; };
  const m = (LIVE?.snapshot || []).filter((r) => r.key !== "yield");
  $("heat-markets").innerHTML = m.length ? m.map((r) => tile(r.name, r.symbol, r.change_pct, true)).join("") : '<div class="empty">No data.</div>';
  const s = (LIVE?.sectors || []).slice().sort((a, b) => b.change_pct - a.change_pct);
  $("heat-sectors").innerHTML = s.length ? s.map((r) => tile(r.name, r.symbol, r.change_pct, false)).join("") : '<div class="empty">Sector data unavailable.</div>';
  const best = s[0], worst = s[s.length - 1];
  $("heat-sub").textContent = s.length ? "Strongest sector: " + best.name + " " + pct(best.change_pct) + ". Weakest: " + worst.name + " " + pct(worst.change_pct) + ". Sectors are the S&P 500 sector ETFs, vs prior close." : "Colored by % change vs prior close.";
}
function bars(outs) { return outs.map((o) => '<div class="bar' + (o.prob < 10 ? " low" : "") + '"><div class="lab"><span>' + esc(o.label) + "</span><b>" + o.prob.toFixed(probDec(o.prob)) + '%</b></div><div class="track"><div class="fill" style="width:' + Math.max(1, Math.min(100, o.prob)) + '%"></div></div></div>').join(""); }
function renderFed() {
  const f = LIVE?.fed_odds;
  if (!f) { $("fed-panel").innerHTML = '<div class="empty">Fed odds are unavailable right now.</div>'; return; }
  $("fed-sub").textContent = (f.sub_title || "") + " · fetched " + fmtDT(new Date(f.fetched_at)) + ". Market-implied, not our forecast.";
  const top = f.outcomes[0];
  let h = '<div class="card odds"><h3>Kalshi · ' + esc(f.title) + '</h3><p class="src"><a href="' + esc(f.url) + '">kalshi.com</a> · bid/ask midpoint</p><div class="oddsrow">' + donut(top.prob, top.label) + "<div>" + bars(f.outcomes.slice(0, 3)) + '</div></div><div class="hist" id="fed-hist"></div><p class="read">The market leans <b>' + esc(top.label) + "</b> at " + top.prob.toFixed(probDec(top.prob)) + "%. Hotter inflation or jobs data could push it higher and pressure growth stocks, crypto and gold; soft data could pull it back. Possibilities, not calls.</p></div>";
  if (f.polymarket) { const pt = f.polymarket.outcomes[0]; h += '<div class="card odds"><h3>Polymarket · ' + esc(f.polymarket.title) + '</h3><p class="src"><a href="' + esc(f.polymarket.url) + '">polymarket.com</a> · market price</p><div class="oddsrow">' + donut(pt.prob, pt.label) + "<div>" + bars(f.polymarket.outcomes.slice(0, 3)) + '</div></div><p class="read">A second, independent market. When Kalshi and Polymarket agree, the pricing is more trustworthy.</p></div>'; }
  $("fed-panel").innerHTML = h;
  const fh = CH?.fed_history, keys = fh ? Object.keys(fh) : [];
  if (keys.length && fh[keys[0]].length > 2) {
    const el = $("fed-hist"); el.innerHTML = '<div class="hist-h"><b>30-day odds history</b><span><i class="lg g"></i>' + esc(keys[0]) + (keys[1] ? ' <i class="lg s"></i>' + esc(keys[1]) : "") + '</span></div><div id="fed-hist-c"></div>';
    lineChart($("fed-hist-c"), fh[keys[0]], { h: 150, dateOnly: true, lo: 0, hi: 100, second: keys[1] ? fh[keys[1]] : null, label: "Kalshi odds history", fmtY: (v) => Math.round(v) + "%", fmtTip: (v) => v.toFixed(1) + "% " + keys[0] });
  }
  animateDonuts($("fed-panel"));
}
let tick = null;
function renderCal() {
  const evs = (LIVE?.calendar || []).filter((e) => new Date(e.time) > Date.now() - 3 * 3600000);
  if (!evs.length) { $("cal-panel").innerHTML = '<div class="empty">No High or Medium impact US events found in the next 7 days. Next week\'s calendar is usually published by Forex Factory late in the week.</div>'; return; }
  const days = [], map = {}; const base = new Date();
  for (let i = 0; i < 8; i++) { const d = new Date(base.getTime() + i * 86400000), k = dayKey(d); map[k] = { k, d, items: [] }; days.push(map[k]); }
  evs.forEach((e) => { const g = map[dayKey(new Date(e.time))]; if (g) g.items.push(e); });
  if (!selDay || !map[selDay]) selDay = (days.find((d) => d.items.length) || days[0]).k;
  const nxt = evs.find((e) => new Date(e.time) > Date.now());
  $("cal-panel").innerHTML = (nxt ? '<div class="next card"><span class="eyebrow">Next up</span><b>' + esc(nxt.event) + '</b><span class="cd" id="cd" data-t="' + esc(nxt.time) + '"></span><span class="imp ' + esc(nxt.impact) + '">' + esc(nxt.impact.toUpperCase()) + "</span></div>" : "") +
    '<div class="daystrip" role="tablist">' + days.map((g) => { const hi = g.items.filter((e) => e.impact === "High").length, md = g.items.length - hi; return '<button class="dtab' + (g.k === selDay ? " on" : "") + '" data-day="' + g.k + '" role="tab"><small>' + esc(dayShort(g.d)) + "</small><b>" + esc(fmtD(g.d).split(" ")[1]) + '</b><span class="dots">' + "<i class=\"dt hi\"></i>".repeat(Math.min(hi, 4)) + "<i class=\"dt md\"></i>".repeat(Math.min(md, 4)) + (g.items.length ? "" : '<i class="dt none"></i>') + "</span></button>"; }).join("") + '</div><div id="day-list"></div>';
  $("cal-panel").querySelectorAll(".dtab").forEach((b) => b.addEventListener("click", () => { selDay = b.dataset.day; $("cal-panel").querySelectorAll(".dtab").forEach((x) => x.classList.toggle("on", x === b)); drawDay(map[selDay]); }));
  drawDay(map[selDay]);
  const upd = () => { const c = $("cd"); if (!c) return; const ms = new Date(c.dataset.t) - Date.now(); if (ms <= 0) { c.textContent = "now"; return; } const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); c.textContent = "in " + (d ? d + "d " : "") + h + "h " + (m % 60) + "m · " + fmtDT(new Date(c.dataset.t)); };
  upd(); clearInterval(tick); tick = setInterval(upd, 30000);
}
function drawDay(g) {
  $("day-list").innerHTML = g.items.length ? '<h3 class="dh">' + esc(dayLabel(g.d)) + "</h3>" + g.items.map((e) => '<details class="ev"><summary><span class="t">' + esc(fmtT(new Date(e.time))) + '</span><span class="n">' + esc(e.event) + "<small>" + (e.forecast ? "Forecast " + esc(e.forecast) : "No forecast") + (e.prior ? " · Prior " + esc(e.prior) : "") + '</small></span><span class="imp ' + esc(e.impact) + '">' + esc(e.impact.toUpperCase()) + '</span></summary><div class="mean">' + esc(meaningFor(e.event)) + "<small>General guide, not a prediction. Source: Forex Factory.</small></div></details>").join("") : '<div class="empty">No high or medium impact US events on ' + esc(dayLabel(g.d)) + ".</div>";
}
function renderBrief() {
  const b = SITE?.brief;
  if (!b) { $("brief-panel").innerHTML = '<div class="empty">No brief published yet.</div>'; return; }
  const sub = b.kind === "template"
    ? "Templated at " + esc(b.posted_at_ct) + " from the live quotes and the headline titles. Every figure is copied from those sources."
    : "From the " + esc(b.posted_at_ct) + " reel. Figures are as of that time; live numbers are above.";
  $("brief-sub").innerHTML = sub + (b.url ? ' · <a href="' + esc(b.url) + '">latest reel</a>' : "");
  const li = b.stories.map((s) => {
    const body = s.url ? '<a href="' + esc(s.url) + '">' + esc(s.text) + "</a>" : esc(s.text);
    return '<li><span class="ic">' + esc(s.icon) + "</span><span>" + body + (s.sources ? '<span class="src">' + esc(s.sources) + "</span>" : "") + "</span></li>";
  }).join("");
  const call = [];
  if (b.could_move) call.push("<b>What it could move.</b> " + esc(b.could_move.replace(/^what it could move \(possibilities, not calls\):\s*/i, "")));
  if (b.watch) call.push("<b>Watch.</b> " + esc(b.watch.replace(/^watch:\s*/i, "")));
  $("brief-panel").innerHTML = '<div class="card brief"><ul>' + li + "</ul>" + (call.length ? '<div class="callout">' + call.join("<br><br>") + "</div>" : "") + "</div>";
}
const DIR_LABEL = { up: "up-leaning", down: "down-leaning", mixed: "mixed", unclear: "unclear" };
function renderMovers() {
  const mv = SITE?.stock_movers || [], news = SITE?.news || [];
  const sub = $("news-sub");
  if (sub && SITE?.news_fetched_at_ct) sub.textContent = "Titles quoted " + (SITE.headlines_stale ? "from the last good fetch at " : "at ") + SITE.news_fetched_at_ct + ". Open a card for a keyword note. It is a possibility, not a call, and it does not add a number.";
  $("movers-panel").innerHTML = mv.length ? '<h3 class="mini">Quoted moves</h3><div class="chips">' + mv.map((m) => {
    const dir = m.direction || (/\s-\d/.test(m.text) ? "down" : "up");
    const clsName = dir === "down" ? "down" : dir === "up" ? "up" : "flat";
    return '<div class="chip"><b class="' + clsName + '">' + esc(m.text.split(" ")[0]) + " " + esc((m.text.match(/[-+][\d.]+%/) || [""])[0]) + "</b><span>" + esc((m.text.match(/last [\d.,]+/) || [""])[0]) + " · " + esc(m.source || "Yahoo Finance") + "</span></div>";
  }).join("") + "</div>" : "";
  $("news-panel").innerHTML = news.length ? news.map((n) => {
    const dir = DIR_LABEL[n.direction] ? n.direction : "unclear";
    const when = n.time ? " · " + esc(fmtDT(new Date(n.time))) : "";
    const rel = (n.related || []).map((r) => "<b>" + esc(r.name) + " " + pct(r.change_pct) + " · " + esc(r.source || "") + "</b>").join("");
    return '<article class="hcard"><h3>' + (n.url ? '<a href="' + esc(n.url) + '">' + esc(n.title) + "</a>" : esc(n.title)) + '</h3><div class="hmeta"><span>' + esc(n.source || "") + when + '</span><span class="dir ' + esc(dir) + '" title="From words in the title. Not a call.">' + esc(DIR_LABEL[dir]) + "</span>" + (n.tickers || []).map((t) => '<span class="tk">' + esc(t) + "</span>").join("") + '</div><details><summary>What this could mean for trades</summary><div class="mean">' + esc(n.why || "No keyword note on this headline.") + (rel ? '<div class="rel">' + rel + "</div>" : "") + "<small>The note is a template. The quote beside it, when shown, is the live change for that market.</small></div></details></article>";
  }).join("") : '<div class="empty">No headlines from the feeds yet.</div>';
}
function renderLevels() {
  const L = (LIVE?.ranges && LIVE.ranges.length ? LIVE.ranges : SITE?.levels) || [];
  $("levels-sub").textContent = (SITE?.levels_caption || "Session high and low from the exchange, not tested support or resistance.") + " The gold marker is the last price inside the range.";
  const f = (v) => "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: v < 1 ? 4 : v < 100 ? 2 : 0 });
  $("levels-panel").innerHTML = L.length ? '<div class="rng">' + L.map((l) => { const p = l.last ? Math.max(0, Math.min(100, ((l.last - l.support) / (l.resistance - l.support || 1)) * 100)) : 50; return '<div class="rrow"><b>' + esc(l.symbol) + '</b><div class="rbar"><span class="lo">' + f(l.support) + '</span><div class="rt"><i style="left:' + p.toFixed(1) + '%"></i></div><span class="hi">' + f(l.resistance) + "</span></div></div>"; }).join("") + "</div>" : '<div class="empty">No range data in the latest export.</div>';
}
function renderReels() {
  const posts = SITE?.posts || [];
  const note = document.querySelector("#reels .section-head p");
  if (note && SITE?.reels_source) note.innerHTML = 'Published on <a href="https://www.instagram.com/whyittrades/">@whyittrades</a>. List: ' + esc(SITE.reels_source) + ".";
  if (!posts.length) { $("reels-panel").innerHTML = '<div class="empty">Nothing published yet.</div>'; return; }
  const latest = posts.find((p) => p.type === "reel") || posts[0], code = (latest.url.match(/\/(?:p|reel)\/([\w-]+)/) || [])[1], rest = posts.filter((p) => p !== latest);
  const card = (p) => '<a class="post" href="' + esc(p.url) + '"><small>' + esc(p.type) + " · " + esc(p.date) + "</small>" + esc(p.title) + "</a>";
  $("reels-panel").innerHTML = '<div class="reel-main"><div class="embed" id="embed"><div><p><b>Latest ' + esc(latest.type) + "</b><br>" + esc(latest.title) + '</p><button class="btn" id="play">Play here</button> <a class="btn ghost" href="' + esc(latest.url) + '">Open on Instagram</a></div></div><div class="posts">' + rest.slice(0, 6).map(card).join("") + "</div></div>" +
    (rest.length > 6 ? '<details><summary class="btn ghost" style="display:inline-block;margin-bottom:10px">Show ' + (rest.length - 6) + ' older</summary><div class="posts">' + rest.slice(6).map(card).join("") + "</div></details>" : "");
  const pl = $("play"); if (pl && code) pl.addEventListener("click", () => { $("embed").innerHTML = '<iframe src="https://www.instagram.com/' + (latest.type === "reel" ? "reel" : "p") + "/" + esc(code) + '/embed" loading="lazy" allowfullscreen title="Instagram post"></iframe>'; });
}
function setupSupport() {
  const url = (SUPPORT_URL || "").trim(); const on = /^https:\/\//i.test(url);
  const b = $("support-btn"), s = $("support");
  if (!on) { b.hidden = true; s.hidden = true; document.querySelectorAll(".nav-support").forEach((x) => (x.hidden = true)); return; }
  b.href = url; b.hidden = false; s.hidden = false; $("support-link").href = url;
}
function setupLinks() {
  setupSupport();
  const news = (NEWSLETTER_URL || "").trim();
  const newsOn = /^(https:\/\/|mailto:)/i.test(news);
  const ns = $("newsletter");
  if (ns) {
    if (newsOn) { ns.hidden = false; $("newsletter-link").href = news; }
    else ns.hidden = true;
  }
  const aff = (AFFILIATE_URL || "").trim();
  const slot = $("affiliate");
  if (slot) {
    if (/^https:\/\//i.test(aff)) {
      slot.hidden = false;
      slot.innerHTML = 'Partner: <a rel="sponsored noopener noreferrer" target="_blank" href="' + esc(aff) + '">' + esc((AFFILIATE_LABEL || "").trim() || "Partner link") + "</a>";
    } else slot.hidden = true;
  }
}
function renderAll() {
  renderFresh(); renderNotice(); renderTicker(); renderTop3(); renderSnap(); drawChart(); renderHeat(); renderFed(); renderCal();
}
document.addEventListener("click", (e) => {
  const k = e.target.closest("[data-k]"); if (k) { selKey = k.dataset.k; drawChart(); document.querySelectorAll("tr.clk").forEach((x) => x.classList.toggle("sel", x.dataset.key === selKey)); return; }
  const t = e.target.closest("[data-tf]"); if (t && !t.disabled) { selTF = t.dataset.tf; drawChart(); return; }
  const c = e.target.closest("[data-chart]"); if (c) { selKey = c.dataset.chart; drawChart(); }
});
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { drawChart(); }, 200); });

async function main() {
  $("today").textContent = new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "long", month: "long", day: "numeric" }).format(new Date());
  setupLinks();
  const pause = $("ticker-pause");
  if (pause) pause.addEventListener("click", () => {
    const on = $("ticker").classList.toggle("paused");
    pause.setAttribute("aria-pressed", on ? "true" : "false");
    pause.textContent = on ? "Play" : "Pause";
  });
  [LIVE, SITE, CH] = await Promise.all([newest("live.json"), newest("site.json"), newest("charts.json")]);
  renderAll(); renderBrief(); renderMovers(); renderLevels(); renderReels();
  $("footer-disclaimer").textContent = SITE?.disclaimer || "Not financial advice. This is market information, not a recommendation to buy or sell anything.";
  reveal();
  setInterval(async () => { const [l, c] = await Promise.all([newest("live.json"), newest("charts.json")]); if (l) { LIVE = l; if (c) CH = c; renderAll(); reveal(); } }, 300000);
}
main();
})();
