const $ = (id) => document.getElementById(id);

const emptyHTML = (title, reason) =>
  `<div class="empty"><strong>${esc(title)}</strong>${esc(reason || "No sourced data is on file yet. We do not invent numbers.")}</div>`;

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function dirClass(d) {
  const v = (d || "watch").toLowerCase();
  if (v === "bullish" || v === "up") return "dir-bullish";
  if (v === "bearish" || v === "down") return "dir-bearish";
  return "dir-watch";
}

function dirLabel(d) {
  const v = (d || "watch").toLowerCase();
  if (v === "bullish" || v === "up") return "possible bullish";
  if (v === "bearish" || v === "down") return "possible bearish";
  if (v === "mixed") return "possible mixed";
  return "watch";
}

function fmtPct(n, alreadyPct = true) {
  if (n == null || n === "") return "—";
  const x = alreadyPct ? Number(n) : Number(n) * 100;
  if (!Number.isFinite(x)) return "—";
  const sign = x > 0 ? "+" : "";
  return `${sign}${x.toFixed(2)}%`;
}

function fmtNum(n, digits = 2) {
  if (n == null || n === "") return "—";
  const x = Number(n);
  if (!Number.isFinite(x)) return esc(n);
  return x.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

function formatCalTime(s) {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?:\s*CT)?/);
  if (!m) return s;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00-06:00`);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }) + " CT";
}

function renderHeadlines(data) {
  const root = $("headlines-list");
  const items = data.headlines || [];
  if (!items.length) {
    root.innerHTML = emptyHTML("No sourced headlines yet", data.empty_reasons?.headlines);
    return;
  }
  root.innerHTML = items
    .map((h) => {
      const title = h.url
        ? `<h3><a href="${esc(h.url)}" rel="noopener noreferrer">${esc(h.title)}</a></h3>`
        : `<h3>${esc(h.title)}</h3>`;
      const when = h.time_ct || h.as_of || h.time || "";
      const stale = h.stale_feed_note
        ? ` <span class="badge">as of ${esc(h.as_of || h.time || "")}</span>`
        : "";
      const chips = (h.could_move && h.could_move.length
        ? h.could_move
        : (h.tickers || []).map((t) => ({ ticker: t, direction: h.possible_direction, note: "Possibility only." }))
      )
        .map(
          (c) =>
            `<span class="chip" title="${esc(c.note || "Possibility only, not a trade call.")}"><strong>${esc(
              c.ticker
            )}</strong> <span class="dir ${dirClass(c.direction)}">${esc(dirLabel(c.direction))}</span></span>`
        )
        .join("");
      return `<article class="card">
        <div class="meta">${esc(when)} · ${esc(h.source || "Source on file")}${stale}${
          (h.direction_is_soft || ["bullish","bearish","mixed"].includes((h.possible_direction||"").toLowerCase()))
            ? ` · <span class="badge possible">${esc(dirLabel(h.possible_direction))}</span>`
            : ""
        }</div>
        ${title}
        ${h.why ? `<p class="why">${esc(h.why)}</p>` : ""}${
          h.stale_feed_note ? `<p class="source-line">${esc(h.stale_feed_note)}</p>` : ""
        }
        <div class="chips">${chips}</div>
      </article>`;
    })
    .join("");
}

function renderFed(data) {
  const panel = $("fed-panel");
  const fed = data.fed_odds || {};
  if (fed.empty || !(fed.outcomes || []).length) {
    panel.innerHTML = emptyHTML("Fed odds unavailable", fed.reason);
    return;
  }
  $("fed-sub").textContent = `${fed.meeting || "Next FOMC"} · market-implied probabilities, not our forecast.`;
  const max = Math.max(...fed.outcomes.map((o) => Number(o.last ?? o.mid ?? 0)), 0.01);
  const rows = fed.outcomes
    .map((o) => {
      const last = o.last != null ? Number(o.last) : o.mid;
      const width = Math.max(0, Math.min(100, (Number(last) / 1) * 100));
      const bidask =
        o.bid != null && o.ask != null
          ? `bid/ask ${Math.round(o.bid * 100)}–${Math.round(o.ask * 100)}¢`
          : "";
      const lead = last >= 0.5 ? " lead" : "";
      return `<div class="odd-row${lead}">
        <div>${esc(o.label)}</div>
        <div class="bar" aria-hidden="true"><span style="width:${width}%"></span></div>
        <div class="pct">${Math.round(Number(last) * 100)}% <span style="color:var(--muted)">${esc(bidask)}</span></div>
      </div>`;
    })
    .join("");
  const src = fed.fetched_at_ct
    ? `Fetched ${fed.fetched_at_ct} from ${fed.source}.`
    : `Source: ${fed.source || "Kalshi"}.`;
  panel.innerHTML = `<div class="card odds">${rows}<p class="source-line">${esc(src)} ${esc(
    fed.note || ""
  )} <a href="${esc(fed.url || "https://kalshi.com")}" rel="noopener noreferrer">Kalshi event</a></p></div>`;
}

function renderCalendar(data) {
  const panel = $("calendar-panel");
  const rows = data.calendar || [];
  if (!rows.length) {
    panel.innerHTML = emptyHTML("No sourced calendar yet", data.empty_reasons?.calendar);
    return;
  }
  const body = rows
    .map((r) => {
      const imp = r.impact ? `<span class="impact-${esc(r.impact)}">${esc(r.impact)}</span>` : "—";
      return `<tr>
        <td>${esc(formatCalTime(r.time_ct))}</td>
        <td>${esc(r.event)}${r.note ? `<div class="meta">${esc(r.note)}</div>` : ""}</td>
        <td>${imp}</td>
        <td class="num">${esc(r.forecast || "—")}</td>
        <td class="num">${esc(r.prior || "—")}</td>
      </tr>`;
    })
    .join("");
  const src = rows[0]?.source ? `Source: ${rows[0].source}${rows[0].as_of ? " · as of " + rows[0].as_of : ""}. Official FOMC dates come from the Federal Reserve calendar.` : "";
  panel.innerHTML = `<div class="card" style="padding:0;overflow:auto">
    <table>
      <thead><tr><th>Time (CT)</th><th>Event</th><th>Impact</th><th class="num">Forecast</th><th class="num">Prior</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
  </div><p class="source-line">${esc(src)}</p>`;
}

function renderLevels(data) {
  const panel = $("levels-panel");
  const rows = data.levels || [];
  if (data.levels_caption) $("levels-sub").textContent = data.levels_caption;
  if (!rows.length) {
    panel.innerHTML = emptyHTML("No sourced key levels yet", data.empty_reasons?.levels);
    return;
  }
  const body = rows
    .map(
      (r) => `<tr>
        <td>${esc(r.symbol)}</td>
        <td class="num">${fmtNum(r.last)}</td>
        <td class="num">${fmtNum(r.support)}</td>
        <td class="num">${fmtNum(r.resistance)}</td>
      </tr>`
    )
    .join("");
  const note = rows[0]?.source ? `${rows[0].source}${rows[0].as_of ? " · as of " + rows[0].as_of : ""}` : "";
  panel.innerHTML = `<div class="card" style="padding:0;overflow:auto"><table>
    <thead><tr><th>Symbol</th><th class="num">Last</th><th class="num">Low / support</th><th class="num">High / resistance</th></tr></thead>
    <tbody>${body}</tbody>
  </table></div><p class="source-line">${esc(data.levels_caption || "")} ${esc(note)}</p>`;
}

function renderTape(data) {
  const panel = $("tape-panel");
  const rows = data.tape || [];
  if (!rows.length) {
    panel.innerHTML = emptyHTML("No sourced tape yet", "Last closes will appear once a session print is on file.");
    return;
  }
  const body = rows
    .map((r) => {
      const cls = r.change_pct > 0 ? "chg-up" : r.change_pct < 0 ? "chg-down" : "";
      return `<tr>
        <td>${esc(r.symbol)}</td>
        <td class="num">${fmtNum(r.last)}</td>
        <td class="num ${cls}">${fmtPct(r.change_pct)}</td>
        <td>${esc(r.as_of)}</td>
      </tr>`;
    })
    .join("");
  panel.innerHTML = `<div class="card" style="padding:0;overflow:auto"><table>
    <thead><tr><th>Symbol</th><th class="num">Close</th><th class="num">Vs prior session</th><th>As of</th></tr></thead>
    <tbody>${body}</tbody>
  </table></div><p class="source-line">${esc(rows[0]?.source || "")} ${esc(rows[0]?.note || "")}</p>`;
}

function renderRates(data) {
  const panel = $("rates-panel");
  const rates = data.rates || {};
  if (rates.empty || !(rates.items || []).length) {
    panel.innerHTML = emptyHTML("No Treasury curve yet", rates.reason);
    return;
  }
  const body = rates.items
    .map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${fmtNum(r.value)}%</td></tr>`)
    .join("");
  let extra = "";
  if (rates.sofr?.rate != null) {
    extra += ` SOFR ${fmtNum(rates.sofr.rate)}% as of ${rates.sofr.effective_date}.`;
  }
  if (rates.effr?.rate != null) {
    extra += ` Effective fed funds ${fmtNum(rates.effr.rate)}% (target ${fmtNum(rates.effr.target_from)}–${fmtNum(
      rates.effr.target_to
    )}%) as of ${rates.effr.effective_date}.`;
  }
  panel.innerHTML = `<div class="card" style="padding:0;overflow:auto"><table>
    <thead><tr><th>Tenor</th><th class="num">Yield</th></tr></thead>
    <tbody>${body}</tbody>
  </table></div><p class="source-line">${esc(rates.source || "")}, as of ${esc(rates.as_of)}.${esc(extra)}</p>`;
}

function renderCongress(data) {
  const panel = $("congress-panel");
  const c = data.congress || {};
  const items = c.items || [];
  if (c.empty || !items.length) {
    panel.innerHTML = emptyHTML("No recent House filings listed", c.reason);
    return;
  }
  const body = items
    .slice(0, 12)
    .map((r) => `<tr><td>${esc(r.filed)}</td><td>${esc(r.name)}</td><td>${esc(r.office || "")}</td></tr>`)
    .join("");
  panel.innerHTML = `<div class="card" style="padding:0;overflow:auto"><table>
    <thead><tr><th>Filed</th><th>Filer</th><th>Office</th></tr></thead>
    <tbody>${body}</tbody>
  </table></div><p class="source-line">${esc(c.note || "")} <a href="${esc(c.url)}" rel="noopener noreferrer">House Clerk</a> · as of ${esc(
    c.as_of || ""
  )}.</p>`;
}

function renderEarnings(data) {
  const panel = $("earnings-panel");
  const rows = data.earnings || [];
  if (!rows.length) {
    panel.innerHTML = emptyHTML("No upcoming earnings on file", "Names appear when the Nasdaq calendar feed has them.");
    return;
  }
  const body = rows
    .map(
      (r) => `<tr>
        <td>${esc(r.date)}</td>
        <td>${esc(r.symbol)}</td>
        <td>${esc(r.name || "")}</td>
        <td>${esc((r.time || "").replace(/^time-/, "").replace(/-/g, " "))}</td>
        <td class="num">${esc(r.eps_consensus || "—")}</td>
      </tr>`
    )
    .join("");
  panel.innerHTML = `<div class="card" style="padding:0;overflow:auto"><table>
    <thead><tr><th>Date</th><th>Ticker</th><th>Name</th><th>Time</th><th class="num">Cons. EPS</th></tr></thead>
    <tbody>${body}</tbody>
  </table></div><p class="source-line">${esc(rows[0]?.source || "")} · as of ${esc(rows[0]?.as_of || "")}.</p>`;
}

function renderSetups(data) {
  const panel = $("setups-panel");
  const rows = data.setups || [];
  if (!rows.length) {
    panel.innerHTML = emptyHTML("No paper setups to show", data.empty_reasons?.setups);
    return;
  }
  const cards = rows
    .map((s) => {
      return `<article class="card setup">
        <div class="meta"><span class="badge">Paper-only · unproven</span> ${esc(s.as_of || "")} · ${esc(s.type || "")} · ${esc(
          s.side || ""
        )} ${s.grade ? "· grade " + esc(s.grade) : ""}</div>
        <h3>${esc(s.symbol)}</h3>
        <div class="vals">
          <div><span>Entry</span>${fmtNum(s.entry, 6)}</div>
          <div><span>Stop</span>${fmtNum(s.stop, 6)}</div>
          <div><span>Target</span>${fmtNum(s.target, 6)}</div>
        </div>
      </article>`;
    })
    .join("");
  const omitted = data.setups_omitted
    ? ` ${data.setups_omitted} additional paper takes were held to a short list.`
    : "";
  panel.innerHTML = `<div class="paper-banner"><strong>Paper-only and unproven.</strong> These are scanner research ideas, not live or winning signals, and not a recommendation to buy or sell.${esc(
    omitted
  )}</div><div class="setup-grid">${cards}</div>`;
}

function renderArchive(data) {
  const panel = $("archive-panel");
  const posts = data.posts || [];
  if (!posts.length) {
    panel.innerHTML = emptyHTML("No published posts yet", data.empty_reasons?.posts);
    return;
  }
  panel.innerHTML = posts
    .map((p) => {
      const title = p.url ? `<h3><a href="${esc(p.url)}" rel="noopener noreferrer">${esc(p.title)}</a></h3>` : `<h3>${esc(p.title)}</h3>`;
      return `<article class="card"><div class="meta">${esc(p.date || "")} · ${esc(p.type || "post")}</div>${title}${
        p.caption ? `<p class="why">${esc(p.caption)}</p>` : ""
      }</article>`;
    })
    .join("");
}

function render(data) {
  $("as-of").textContent = `Updated ${data.generated_at_ct || data.generated_at || ""} · America/Chicago`;
  $("footer-disclaimer").textContent = data.disclaimer || "Not financial advice.";
  renderHeadlines(data);
  renderFed(data);
  renderCalendar(data);
  renderLevels(data);
  renderTape(data);
  renderRates(data);
  renderCongress(data);
  renderEarnings(data);
  renderSetups(data);
  renderArchive(data);
}

function fail(err) {
  $("as-of").textContent = "Data file could not be loaded.";
  $("headlines-list").innerHTML = emptyHTML(
    "Could not load site data",
    "The page is static and reads data/site.json. If this is empty, rebuild the JSON and redeploy."
  );
  console.error(err);
}

fetch("data/site.json", { cache: "no-store" })
  .then((r) => {
    if (!r.ok) throw new Error("site.json " + r.status);
    return r.json();
  })
  .then(render)
  .catch(fail);
