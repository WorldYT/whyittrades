(() => {
"use strict";
const RAW = "https://raw.githubusercontent.com/WorldYT/whyittrades/main/data/";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CT = "America/Chicago";
const fmtT = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, hour: "numeric", minute: "2-digit" }).format(d);
const fmtDT = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d) + " CT";
const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: CT }).format(d);
const dayLabel = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "long", month: "short", day: "numeric" }).format(d);
const ago = (d) => { const m = Math.round((Date.now() - d.getTime()) / 60000); if (m < 1) return "just now"; if (m < 60) return m + " min ago"; const h = Math.round(m / 60); if (h < 48) return h + " h ago"; return Math.round(h / 24) + " d ago"; };
const pct = (v) => (v > 0 ? "+" : "") + v.toFixed(2) + "%";
const cls = (v) => (v > 0.005 ? "up" : v < -0.005 ? "down" : "flat");
const arrow = (v) => (v > 0.005 ? "▲" : v < -0.005 ? "▼" : "•");
const num = (v, k) => (k === "rate" ? v.toFixed(2) + "%" : k === "commodity" ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : k === "crypto" ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 0 }) : v.toLocaleString("en-US", { maximumFractionDigits: 2 }));

async function newest(file) {
  const tries = [RAW + file + "?t=" + Math.floor(Date.now() / 120000), "data/" + file + "?t=" + Math.floor(Date.now() / 120000)];
  const out = [];
  await Promise.all(tries.map(async (u) => { try { const r = await fetch(u, { cache: "no-store" }); if (r.ok) out.push(await r.json()); } catch (e) {} }));
  out.sort((a, b) => new Date(b.generated_at || 0) - new Date(a.generated_at || 0));
  return out[0] || null;
}

const MEANING = [
  [/core cpi|cpi|ppi|pce|inflation|price index/i, "Inflation prints steer Fed odds. Hotter than forecast could lift hike odds: pressure on growth stocks (QQQ), crypto and gold, support for the dollar. Cooler could do the reverse."],
  [/retail sales/i, "Consumer-spending gauge. Strong could back the dollar and yields but also keep hike odds high; weak raises growth worries for retail (XRT) and cyclicals."],
  [/non-farm|nfp|employment change|unemployment rate|average hourly/i, "The big jobs print. Hot jobs and wages could push hike odds up and hit rate-sensitive assets; a miss could lift bonds and gold while worrying equities."],
  [/jobless claims|jolts|adp/i, "Labor-market read. Low claims = tight labor (hawkish tilt); a jump can signal cooling and ease rate fears."],
  [/fomc|federal funds|rate decision|fed chair|powell|press conference|dot plot/i, "The Fed itself. Surprises versus market odds move everything: indices, the dollar, gold, BTC. Watch the statement and projections more than the headline rate."],
  [/pmi|ism|philly|empire|manufacturing|services/i, "Activity gauge: above 50 (or above 0 for regional Fed surveys) = expansion. Prices-paid sub-indexes can matter more than the headline for Fed odds."],
  [/michigan|consumer sentiment|consumer confidence|inflation expectations/i, "Sentiment plus inflation expectations. Rising expected inflation could add to hike pricing; falling sentiment can weigh on consumer names."],
  [/gdp/i, "Growth scorecard. A big miss could fuel recession talk (bonds, gold up); a beat supports cyclicals and the dollar."],
  [/crude oil inventor|eia/i, "Weekly US oil stocks. A bigger draw than forecast could support WTI and energy (XLE); a build could weigh on them."],
  [/housing|home sales|building permits|housing starts/i, "Rate-sensitive housing data. Weak numbers show higher mortgage rates biting (homebuilders, ITB)."],
  [/auction|treasury|bond|note/i, "Weak demand at Treasury auctions can push yields up quickly, which tends to pressure equities and crypto."],
];
const meaningFor = (name) => (MEANING.find(([re]) => re.test(name)) || [0, "A scheduled US data release. The surprise versus forecast is what moves prices, not the number alone."])[1];

const WHY_KEYS = { oil: /crude|oil|wti|brent|hormuz/i, gold: /gold/i, btc: /bitcoin|btc|crypto/i, eth: /ether|crypto/i, idx: /s&p|nasdaq|stocks|dow|russell/i, dxy: /dollar|dxy/i, vix: /volatil|vix/i };

function renderNotice(live, site) {
  const box = $("notice"); let h = "";
  const age = live ? (Date.now() - new Date(live.generated_at)) / 3600000 : 99;
  if (!live) h += '<div class="warn">Live market data could not load. Showing nothing rather than guessing.</div>';
  else if (age > 3) h += '<div class="warn">Live data is ' + esc(ago(new Date(live.generated_at))) + ' old, so the automatic refresh is delayed. Numbers below carry their own timestamps.</div>';
  if (site) { const eage = (Date.now() - new Date(site.export.generated_at)) / 3600000; if (eage > 20) h += '<div class="warn">Headlines and the daily brief were last refreshed ' + esc(site.export.generated_at_ct) + ' (' + esc(ago(new Date(site.export.generated_at))) + ').</div>'; }
  box.innerHTML = h;
}

function renderFresh(live) {
  const el = $("fresh");
  if (!live) { el.className = "pill pill-stale"; el.textContent = "Data unavailable"; return; }
  const d = new Date(live.generated_at), stale = Date.now() - d > 3 * 3600000;
  el.className = "pill " + (stale ? "pill-stale" : "pill-ok");
  el.textContent = (stale ? "Delayed · " : "Live · ") + fmtT(d) + " CT";
  el.title = "Live data generated " + live.generated_at_ct + " (" + ago(d) + ")";
}

function renderTop3(live, site) {
  const rows = (live?.snapshot || []).filter((r) => !["yield", "vix"].includes(r.key) && typeof r.change_pct === "number");
  const stories = site?.brief?.stories || [];
  const grp = (r) => (r.kind === "crypto" ? "crypto" : r.kind === "index" ? "index" : r.key);
  const seen = new Set(), top = [];
  rows.slice().sort((a, b) => Math.abs(b.change_pct) - Math.abs(a.change_pct)).forEach((r) => { if (top.length < 3 && !seen.has(grp(r))) { seen.add(grp(r)); top.push(r); } });
  if (!top.length) { $("top3").innerHTML = '<div class="empty">No live movers right now.</div>'; return; }
  $("top3").innerHTML = top.map((r) => {
    const st = stories.find((s) => (WHY_KEYS[r.key] || /$^/).test(s.text));
    const why = st ? "<b>At brief time:</b> " + esc(st.text) + "<small>Source: " + esc(st.sources || "see brief") + " · from the " + esc(site.brief.posted_at_ct) + " brief</small>" : "Moved " + pct(r.change_pct) + " vs the prior close. No sourced reason on file yet. Check the brief below.";
    return '<article class="mover"><div class="nm">' + esc(r.name) + '</div><div class="big ' + cls(r.change_pct) + '">' + arrow(r.change_pct) + " " + pct(r.change_pct) + '</div><div class="px">' + esc(num(r.price, r.kind)) + '</div><p class="why">' + why + "</p></article>";
  }).join("");
}

function renderSnap(live) {
  const rows = live?.snapshot || [];
  if (!rows.length) { $("snap-panel").innerHTML = '<div class="empty">No market data loaded.</div>'; return; }
  $("snap-sub").textContent = "Change vs prior close (crypto: last 24h). Updated " + live.generated_at_ct + ".";
  $("snap-panel").innerHTML = "<table><thead><tr><th>Market</th><th>Last</th><th>Change</th><th class=\"hide-sm\">As of</th></tr></thead><tbody>" + rows.map((r) =>
    "<tr><td>" + esc(r.name) + (r.stale ? ' <span class="stale-tag">stale</span>' : "") + "</td><td>" + esc(num(r.price, r.kind)) + '</td><td class="' + cls(r.change_pct) + '">' + arrow(r.change_pct) + " " + pct(r.change_pct) + '</td><td class="hide-sm">' + esc(fmtDT(new Date(r.as_of))) + "<small>" + esc(r.source) + "</small></td></tr>").join("") + "</tbody></table>";
}

function bars(outs) {
  return outs.map((o, i) => '<div class="bar' + (o.prob < 10 ? " low" : "") + '"><div class="lab"><span>' + esc(o.label) + "</span><b>" + o.prob.toFixed(0) + '%</b></div><div class="track"><div class="fill" style="width:' + Math.max(1, Math.min(100, o.prob)) + '%"></div></div></div>').join("");
}
function renderFed(live) {
  const f = live?.fed_odds;
  if (!f) { $("fed-panel").innerHTML = '<div class="empty">Fed odds are unavailable right now.</div>'; return; }
  $("fed-sub").textContent = (f.sub_title || "") + " · fetched " + fmtDT(new Date(f.fetched_at)) + ". Market-implied, not our forecast.";
  const top = f.outcomes[0];
  const read = "The market leans <b>" + esc(top.label) + "</b> at about " + top.prob.toFixed(0) + "%. Hotter inflation or jobs data could push it higher and pressure growth stocks, crypto and gold; soft data could pull it back. Possibilities, not calls.";
  let h = '<div class="card odds"><h3>Kalshi · ' + esc(f.title) + '</h3><p class="src"><a href="' + esc(f.url) + '">kalshi.com</a> · bid/ask midpoint</p>' + bars(f.outcomes) + '<p class="read">' + read + "</p></div>";
  if (f.polymarket) h += '<div class="card odds"><h3>Polymarket · ' + esc(f.polymarket.title) + '</h3><p class="src"><a href="' + esc(f.polymarket.url) + '">polymarket.com</a> · market price</p>' + bars(f.polymarket.outcomes) + '<p class="read">A second, independent market. When Kalshi and Polymarket agree, the pricing is more trustworthy.</p></div>';
  $("fed-panel").innerHTML = h;
}

function renderCal(live) {
  const evs = (live?.calendar || []).filter((e) => new Date(e.time) > Date.now() - 3 * 3600000);
  if (!evs.length) { $("cal-panel").innerHTML = '<div class="empty">No High or Medium impact US events found in the next 7 days. Next week\'s calendar is usually published by Forex Factory late in the week.</div>'; return; }
  const days = {};
  evs.forEach((e) => { const d = new Date(e.time); (days[dayKey(d)] ||= { d, items: [] }).items.push(e); });
  $("cal-panel").innerHTML = Object.values(days).map((g) => '<div class="day"><h3>' + esc(dayLabel(g.d)) + "</h3>" + g.items.map((e) =>
    '<details class="ev"><summary><span class="t">' + esc(fmtT(new Date(e.time))) + '</span><span class="n">' + esc(e.event) + "<small>" + (e.forecast ? "Forecast " + esc(e.forecast) : "No forecast") + (e.prior ? " · Prior " + esc(e.prior) : "") + '</small></span><span class="imp ' + esc(e.impact) + '">' + esc(e.impact.toUpperCase()) + '</span></summary><div class="mean">' + esc(meaningFor(e.event)) + "<small>General guide, not a prediction. Source: Forex Factory.</small></div></details>").join("") + "</div>").join("");
}

function renderBrief(site) {
  const b = site?.brief;
  if (!b) { $("brief-panel").innerHTML = '<div class="empty">No brief published yet.</div>'; return; }
  $("brief-sub").innerHTML = "From the " + esc(b.posted_at_ct) + " reel" + (b.url ? ' · <a href="' + esc(b.url) + '">watch it</a>' : "") + ". Figures are as of that time; live numbers are above.";
  const li = b.stories.map((s) => '<li><span class="ic">' + esc(s.icon) + "</span><span>" + esc(s.text) + (s.sources ? '<span class="src">' + esc(s.sources) + "</span>" : "") + "</span></li>").join("");
  const call = [];
  if (b.could_move) call.push("<b>What it could move.</b> " + esc(b.could_move.replace(/^what it could move \(possibilities, not calls\):\s*/i, "")));
  if (b.watch) call.push("<b>Watch.</b> " + esc(b.watch.replace(/^watch:\s*/i, "")));
  $("brief-panel").innerHTML = '<div class="card brief"><ul>' + li + "</ul>" + (call.length ? '<div class="callout">' + call.join("<br><br>") + "</div>" : "") + "</div>";
}

function renderMovers(site) {
  const mv = site?.stock_movers || [], news = site?.news || [];
  $("movers-panel").innerHTML = mv.length ? '<div class="chips">' + mv.map((m) => { const neg = /\s-\d/.test(m.text); return '<div class="chip"><b class="' + (neg ? "down" : "up") + '">' + esc(m.text.split(" ")[0]) + " " + esc((m.text.match(/[-+][\d.]+%/) || [""])[0]) + "</b><span>" + esc((m.text.match(/last [\d.]+/) || [""])[0]) + " · Yahoo Finance</span></div>"; }).join("") + "</div>" : "";
  $("news-panel").innerHTML = news.length ? news.map((n) => '<article class="news"><h3>' + (n.url ? '<a href="' + esc(n.url) + '">' + esc(n.title) + "</a>" : esc(n.title)) + '</h3><div class="meta">' + esc(n.source || "") + (n.time ? " · " + esc(fmtDT(new Date(n.time))) : "") + "</div>" + (n.tickers || []).map((t) => '<span class="tk">' + esc(t) + "</span>").join("") + "</article>").join("") : '<div class="empty">No headlines in the latest export.</div>';
}

function renderLevels(site) {
  const L = site?.levels || [];
  $("levels-sub").textContent = site?.levels_caption || "";
  $("levels-panel").innerHTML = L.length ? "<table><thead><tr><th>Coin</th><th>24h low</th><th>Last</th><th>24h high</th></tr></thead><tbody>" + L.map((l) => {
    const f = (v) => "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: v < 1 ? 4 : v < 100 ? 2 : 0 });
    return "<tr><td>" + esc(l.symbol) + "</td><td>" + f(l.support) + "</td><td>" + (l.last ? f(l.last) : "–") + "</td><td>" + f(l.resistance) + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">No range data in the latest export.</div>';
}

function renderReels(site) {
  const posts = site?.posts || [];
  if (!posts.length) { $("reels-panel").innerHTML = '<div class="empty">Nothing published yet.</div>'; return; }
  const latest = posts.find((p) => p.type === "reel") || posts[0];
  const code = (latest.url.match(/\/(?:p|reel)\/([\w-]+)/) || [])[1];
  const rest = posts.filter((p) => p !== latest);
  const card = (p) => '<a class="post" href="' + esc(p.url) + '"><small>' + esc(p.type) + " · " + esc(p.date) + "</small>" + esc(p.title) + "</a>";
  $("reels-panel").innerHTML = '<div class="reel-main"><div class="embed" id="embed"><div><p><b>Latest ' + esc(latest.type) + "</b><br>" + esc(latest.title) + '</p><button class="btn" id="play">Play here</button> <a class="btn ghost" href="' + esc(latest.url) + '">Open on Instagram</a></div></div><div class="posts" id="posts-a">' + rest.slice(0, 6).map(card).join("") + "</div></div>" +
    (rest.length > 6 ? '<details><summary class="btn ghost" style="display:inline-block;margin-bottom:10px">Show ' + (rest.length - 6) + ' older</summary><div class="posts">' + rest.slice(6).map(card).join("") + "</div></details>" : "");
  const pl = $("play");
  if (pl && code) pl.addEventListener("click", () => { $("embed").innerHTML = '<iframe src="https://www.instagram.com/' + (latest.type === "reel" ? "reel" : "p") + "/" + esc(code) + '/embed" loading="lazy" allowfullscreen title="Instagram post"></iframe>'; });
}

async function main() {
  $("today").textContent = new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const [live, site] = await Promise.all([newest("live.json"), newest("site.json")]);
  renderFresh(live); renderNotice(live, site); renderTop3(live, site); renderSnap(live); renderFed(live); renderCal(live);
  renderBrief(site); renderMovers(site); renderLevels(site); renderReels(site);
  $("footer-disclaimer").textContent = site?.disclaimer || "Not financial advice. This is market information, not a recommendation to buy or sell anything.";
  setInterval(async () => { const l = await newest("live.json"); if (l) { renderFresh(l); renderNotice(l, site); renderTop3(l, site); renderSnap(l); renderFed(l); renderCal(l); } }, 300000);
}
main();
})();
