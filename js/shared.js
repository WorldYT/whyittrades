(() => {
  "use strict";
  const C = window.WIT_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CT = "America/Chicago";
  const RM = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) || /[?&]still/.test(location.search);

  const depth = /\/(prop-firms|quiz|methodology)(\/|$)/.test(location.pathname) ? "../" : "";
  const page = (() => {
    if (/\/prop-firms(\/|$)/.test(location.pathname)) return "prop";
    if (/\/quiz(\/|$)/.test(location.pathname)) return "quiz";
    if (/\/methodology(\/|$)/.test(location.pathname)) return "method";
    return "markets";
  })();

  const fmtT = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, hour: "numeric", minute: "2-digit" }).format(d);
  const fmtDT = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d) + " CT";
  const fmtD = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, month: "short", day: "numeric" }).format(d);
  const fmtDY = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, month: "short", day: "numeric", year: "numeric" }).format(d);
  const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: CT }).format(d);
  const dayLabel = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "long", month: "short", day: "numeric" }).format(d);
  const dayShort = (d) => new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "short" }).format(d);
  const ago = (d) => {
    const m = Math.round((Date.now() - d.getTime()) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    const h = Math.round(m / 60);
    if (h < 48) return h + " h ago";
    return Math.round(h / 24) + " d ago";
  };
  const pct = (v) => (v > 0 ? "+" : "") + Number(v).toFixed(2) + "%";
  const cls = (v) => (v > 0.005 ? "up" : v < -0.005 ? "down" : "flat");
  const sign = (v) => (v > 0.005 ? "+" : v < -0.005 ? "−" : "");
  const num = (v, k) => {
    if (v == null || !isFinite(v)) return "—";
    if (k === "rate") return Number(v).toFixed(2) + "%";
    if (k === "commodity") return "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
    if (k === "crypto") return "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 0 });
    return Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
  };
  const money = (v, cur) => {
    if (v == null || v === "") return "—";
    const n = Number(v);
    if (!isFinite(n)) return "—";
    const whole = Math.abs(n - Math.round(n)) < 1e-9;
    const opts = whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    return (cur === "EUR" ? "€" : "$") + n.toLocaleString("en-US", opts);
  };
  const LABELS = {
    static: "Static",
    eod_trailing: "EOD Trailing",
    intraday_trailing: "Intraday Trailing",
    allowed: "Allowed",
    restricted: "Restricted",
    banned: "Banned",
    scalper: "Scalper",
    intraday_futures: "Intraday Futures",
    swing_macro: "Swing/Macro",
    crypto_perps: "Crypto Perps",
    budget_eval: "Budget Eval",
    rules: "Rules",
    payouts: "Payouts",
    pricing: "Pricing",
    platforms: "Platforms",
    legal: "Legal",
    other: "Other",
    cfd: "CFD",
    futures: "Futures",
    perps: "Perps",
    crypto: "Crypto",
    stocks: "Stocks"
  };
  const label = (v) => (v == null || v === "" ? "—" : (LABELS[v] || String(v).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())));
  const dash = (v) => (v == null || v === "" ? "—" : String(v));
  const when = (iso, withTime) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return withTime ? fmtDT(d) : fmtDY(d);
  };

  async function newest(file) {
    const t = "?t=" + Math.floor(Date.now() / 120000);
    const out = [];
    const urls = [C.RAW_DATA + file + t, depth + "data/" + file + t];
    await Promise.all(urls.map(async (u) => {
      try {
        const r = await fetch(u, { cache: "no-store" });
        if (r.ok) out.push(await r.json());
      } catch (e) {}
    }));
    out.sort((a, b) => new Date(b.generated_at || 0) - new Date(a.generated_at || 0));
    return out[0] || null;
  }

  async function localJson(file) {
    try {
      const r = await fetch(depth + "data/" + file + "?t=" + Math.floor(Date.now() / 120000), { cache: "no-store" });
      if (r.ok) return await r.json();
    } catch (e) {}
    return newest(file);
  }

  function spark(pts, w, h) {
    w = w || 84; h = h || 24;
    if (!pts || pts.length < 2) return "";
    const ys = pts.map((p) => p[1]);
    const lo = Math.min(...ys), hi = Math.max(...ys), r = hi - lo || 1;
    const d = pts.map((p, i) => (i ? "L" : "M") + ((i / (pts.length - 1)) * w).toFixed(1) + " " + (h - 2 - ((p[1] - lo) / r) * (h - 4)).toFixed(1)).join("");
    const up = ys[ys.length - 1] >= ys[0];
    return '<svg class="spark" viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" aria-hidden="true"><path d="' + d + '" fill="none" stroke="' + (up ? "#5FB58A" : "#D9706A") + '" stroke-width="1.4"/></svg>';
  }

  function setFresh(LIVE) {
    const el = $("fresh");
    if (!el) return;
    if (!LIVE) {
      el.className = "fresh delayed";
      el.innerHTML = '<span class="dot"></span>Data unavailable';
      return;
    }
    const d = new Date(LIVE.generated_at);
    const st = Date.now() - d > 3 * 3600000;
    el.className = "fresh" + (st ? " delayed" : "");
    el.innerHTML = '<span class="dot"></span>' + (st ? "Delayed · " : "Live · ") + fmtT(d) + " CT";
    el.title = "Live data generated " + (LIVE.generated_at_ct || fmtDT(d)) + " (" + ago(d) + ")";
  }

  function renderTape(LIVE) {
    const rows = (LIVE?.snapshot || []).filter((r) => typeof r.change_pct === "number" && typeof r.price === "number");
    const bar = $("tape");
    if (!bar) return;
    if (!rows.length) { bar.hidden = true; return; }
    const item = (r) => "<span><b>" + esc(r.name) + "</b> <span class=\"" + cls(r.change_pct) + "\">" + pct(r.change_pct) + "</span> " + esc(num(r.price, r.kind)) + "</span>";
    $("tape-track").innerHTML = rows.map(item).join("") + rows.map(item).join("");
    bar.hidden = false;
  }

  function fillChrome() {
    document.querySelectorAll("[data-nav]").forEach((a) => {
      if (a.dataset.nav === page) a.setAttribute("aria-current", "page");
    });
    const pfn = (C.PROP_FIRM_NEWS_URL || "").trim();
    document.querySelectorAll("[data-pfn]").forEach((el) => {
      if (/^https:\/\//i.test(pfn)) {
        el.hidden = false;
        if (el.tagName === "A") {
          el.href = pfn;
          el.target = "_blank";
          el.rel = "noopener noreferrer";
        }
      } else el.hidden = true;
    });
    const yt = (C.YOUTUBE_URL || "").trim();
    document.querySelectorAll("[data-yt]").forEach((el) => {
      if (/^https:\/\//i.test(yt)) { el.hidden = false; el.href = yt; }
      else el.hidden = true;
    });
    const ig = $("ig-link");
    if (ig && C.INSTAGRAM_URL) ig.href = C.INSTAGRAM_URL;
    const pause = $("tape-pause");
    if (pause) pause.addEventListener("click", () => {
      const on = $("tape").classList.toggle("paused");
      pause.setAttribute("aria-pressed", on ? "true" : "false");
      pause.textContent = on ? "Play" : "Pause";
    });
  }

  function firmLink(firm) {
    const aff = firm?.affiliate || {};
    if (aff.status === "approved" && /^https:\/\//i.test(aff.url || "")) {
      return { href: aff.url, affiliate: true, label: "affiliate link" };
    }
    return { href: firm?.site_url || "#", affiliate: false, label: "Official site" };
  }

  window.WIT = {
    C, $, esc, CT, RM, depth, page,
    fmtT, fmtDT, fmtD, fmtDY, dayKey, dayLabel, dayShort, ago,
    pct, cls, sign, num, money, dash, label, when, newest, localJson, spark,
    setFresh, renderTape, fillChrome, firmLink
  };

  document.addEventListener("DOMContentLoaded", fillChrome);
})();
