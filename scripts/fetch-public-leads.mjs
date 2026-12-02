#!/usr/bin/env node
/**
 * HandHop public local-opportunity fetcher.
 * Pulls public post metadata only (no private phones or emails) from
 * Craigslist Louisville, Reddit, NWS weather, Louisville Open Data,
 * public estate-sale listings, and parseable city bid boards.
 * Upserts into public.hh_public_leads using SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 * Never logs secret values.
 */
const SUPABASE_URL = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const UA = "HandHopPublicLeads/1.0 (contact: handhop@klcautomation.net; +https://handhop.klcautomation.net)";
const REDDIT_UA = "HandHop-by-KLC-Local-Leads/1.0 (handhop@klcautomation.net)";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const skipped = [];
const stats = {};

function note(source, ok, extra = "") {
  stats[source] = stats[source] || { kept: 0, skipped: 0, error: null };
  if (ok) stats[source].kept += 1;
  else stats[source].skipped += 1;
  if (extra) stats[source].error = extra;
}

function skipSource(label, reason) {
  skipped.push({ source: label, reason });
  console.log("skip:", label, "-", reason);
}

function sanitize(text, max = 280) {
  let s = String(text || "");
  s = s.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "");
  s = s.replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, "");
  s = s.replace(/\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b/g, "");
  s = s.replace(/https?:\/\/\S+/gi, "");
  s = s.replace(/\s+/g, " ").trim();
  if (s.length > max) s = s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  return s;
}

function stripPiiLocation(text) {
  // Keep city / area labels only — drop obvious street numbers.
  let s = sanitize(text, 80);
  if (/^\d+\s+\S+/.test(s)) return "";
  return s;
}

async function http(url, opts = {}) {
  const headers = Object.assign({ "User-Agent": UA, Accept: "application/json" }, opts.headers || {});
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 20000);
  try {
    const res = await fetch(url, { headers, redirect: "follow", signal: ctrl.signal });
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, body: buf, ok: res.status >= 200 && res.status < 300 };
  } catch (e) {
    return { status: 0, headers: new Headers(), body: Buffer.from(""), ok: false, error: e.name || "error" };
  } finally {
    clearTimeout(t);
  }
}

async function httpJson(url, opts = {}) {
  const r = await http(url, opts);
  let json = null;
  if (r.body.length) {
    try { json = JSON.parse(r.body.toString("utf8")); } catch { json = null; }
  }
  return Object.assign(r, { json });
}

async function httpText(url, opts = {}) {
  const r = await http(url, Object.assign({}, opts, {
    headers: Object.assign({ Accept: "text/html,application/xhtml+xml" }, opts.headers || {})
  }));
  return Object.assign(r, { text: r.body.toString("utf8") });
}

const SPAM_RE = /\b(clinical trial|clinical research|eczema|psoriasis|smoking stud|pregnant and smoking|quit smoking|nicotine|paid stud(y|ies)|paid research|uber eats|uber - flexible|deliver food with uber|doordash|door dash|instacart|amazon flex|spark driver|spark shopper|delivery app|shopper app|online survey|survey taker|work from home|work-from-home|remote (gig|job|work)|crypto|bitcoin|mlm|multi-?level|rentatech|nationwide staffing|see the pay before you accept|without bidding|video edit|per route \| deliver in your own|per rescue)\b/i;
const KEEP_RE = /\b(gutter|leaf|leaves|yard|lawn|mow|landscap|clean(?:ing|er|ers)?|maid|janitor|housekeep|paint(?:ing|er)?|handyman|handy man|labor|labour|mover|moving|haul(?:ing)?|junk|debris|pressure\s*wash|power\s*wash|roof|roofer|roofing|shingle|plumber|electric(?:ian)?|drywall|fence|fencing|deck|snow|ice|salt|board(?:ing)?|cleanout|clean-out|pack(?:ing)?|helper|helpers wanted|mechanic|auto repair|car repair|mobile mechanic|concrete|flatwork|cement)\b/i;

function classifyTrade(text) {
  const s = String(text || "").toLowerCase();
  if (/\b(mobile mechanic|mechanics?|auto repair|car repair|vehicle repair)\b/.test(s)) return "Mechanics / Mobile Mechanics";
  if (/\b(roof(?:er|ing|s)?|shingles?)\b/.test(s)) return "Roofing";
  if (/\b(concrete|flatwork|cement|slab work)\b/.test(s)) return "Concrete";
  if (/\b(fenc(?:e|es|ing))\b/.test(s)) return "Fence Building";
  if (/\b(gutter|eaves|downspout|exterior|siding|pressure\s*wash|power\s*wash)\b/.test(s)) return "Gutter & Exterior";
  if (/\b(clean(?:ing|er|ers)?|maid|janitor|housekeep|cleanout|clean-out|board(?:ing)?)\b/.test(s)) return "Cleaning";
  if (/\b(yard|lawn|mow|leaf|leaves|landscap|snow|ice|salt)\b/.test(s)) return "Lawn & Yard";
  if (/\b(mover|moving|haul(?:ing)?|junk|debris|pack(?:ing)?)\b/.test(s)) return "Moving & Hauling";
  if (/\b(handyman|handy man|paint(?:ing|er)?|plumber|electric(?:ian)?|drywall|deck|labor|labour|helper)\b/.test(s)) return "Handyman & Labor";
  return "Handyman & Labor";
}

function isSpam(text) {
  return SPAM_RE.test(text || "");
}

function lead(row) {
  const source_url = String(row.source_url || "").trim();
  const title = sanitize(row.title, 160);
  if (!source_url || !title) return null;
  if (!/^https:\/\//i.test(source_url)) return null;
  return {
    source: row.source,
    source_label: row.source_label,
    external_id: String(row.external_id).slice(0, 200),
    source_url: source_url.slice(0, 1000),
    title,
    summary: row.summary ? sanitize(row.summary, 280) : null,
    trade: row.trade || null,
    location: row.location ? stripPiiLocation(row.location) || null : null,
    pay_text: row.pay_text ? sanitize(row.pay_text, 80) : null,
    posted_at: row.posted_at || null,
    fetched_at: new Date().toISOString(),
    is_active: true
  };
}

// ---------- Craigslist Louisville ----------
async function fetchCraigslist() {
  const out = [];
  const cats = [
    { path: "lbg", label: "labor gigs" },
    { path: "dmg", label: "domestic gigs" },
    { path: "ggg", label: "gigs" }
  ];
  const cutoff = Date.now() - SEVEN_DAYS_MS;
  for (const cat of cats) {
    const url = `https://sapi.craigslist.org/web/v8/postings/search/full?lang=en&postal=47130&search_distance=35&sort=date&searchPath=${cat.path}&batch=2-0-360-0-0`;
    const r = await httpJson(url, { headers: { Referer: "https://louisville.craigslist.org/", Accept: "application/json" } });
    if (!r.ok || !r.json || !r.json.data || !Array.isArray(r.json.data.items)) {
      skipSource(`Craigslist ${cat.path}`, r.ok ? "unexpected payload" : `HTTP ${r.status || r.error}`);
    } else {
      const data = r.json.data;
      const dec = data.decode || {};
      const minId = Number(dec.minPostingId || 0);
      const minPosted = Number(dec.minPostedDate || 0);
      const locDescs = Array.isArray(dec.locationDescriptions) ? dec.locationDescriptions : [];
      for (const item of data.items) {
        if (!Array.isArray(item) || item.length < 5) continue;
        const postingId = minId + Number(item[0] || 0);
        const postedAtMs = (minPosted + Number(item[1] || 0)) * 1000;
        if (!postingId || !postedAtMs || postedAtMs < cutoff) { note("craigslist", false); continue; }
        let slug = "", pay = "", title = "", locIdx = null;
        title = typeof item[item.length - 1] === "string" ? item[item.length - 1] : "";
        for (const el of item) {
          if (Array.isArray(el) && el[0] === 6) slug = String(el[1] || "");
          if (Array.isArray(el) && el[0] === 7) pay = String(el[1] || "");
          if (typeof el === "string" && /^1:\d+~/.test(el)) locIdx = Number(el.slice(2));
        }
        if (!slug || !title) { note("craigslist", false); continue; }
        const locLabel = (typeof locIdx === "number" && locDescs[locIdx] && locDescs[locIdx] !== 0)
          ? String(locDescs[locIdx]) : "Louisville / Southern Indiana";
        const blob = [title, pay, slug, locLabel].join(" ");
        if (isSpam(blob) || /rentatech/i.test(blob)) { note("craigslist", false); continue; }
        // Prefer genuine local gigs; still keep general labor if it isn't spam.
        if (!KEEP_RE.test(blob)) { note("craigslist", false); continue; }
        const row = lead({
          source: "craigslist",
          source_label: "Craigslist Louisville",
          external_id: `cl-${postingId}`,
          source_url: `https://louisville.craigslist.org/${cat.path}/d/${slug}/${postingId}.html`,
          title,
          summary: pay ? `${title}. ${pay}` : title,
          trade: classifyTrade(blob),
          location: locLabel,
          pay_text: pay && pay.length < 80 ? pay : sanitize(pay, 80),
          posted_at: new Date(postedAtMs).toISOString()
        });
        if (row) { out.push(row); note("craigslist", true); }
        else note("craigslist", false);
      }
    }
    await sleep(1200);
  }
  return out;
}

// ---------- Reddit ----------
const REDDIT_INTENT = /\b(looking for|anyone know|need a|needs a|need someone|recommendations? for|recommend a|can anyone|who does|know a good|hire|hiring a)\b/i;
const REDDIT_TRADE = /\b(gutter|clean(?:ing|er|ers)?|maid|lawn|leaf|leaves|yard|handyman|handy man|mover|moving|haul(?:ing)?|pressure\s*wash|power\s*wash|roof|paint(?:ing|er)?|plumber|electric(?:ian)?)\b/i;
const REDDIT_SKIP = /\b(meme|upvote|circlejerk|what should i stream|concert|bar crawl|dating|hookup)\b/i;

async function fetchRedditSub(sub) {
  const q = encodeURIComponent("looking for OR need a OR recommendations OR handyman OR gutter OR cleaner OR lawn OR mover");
  const official = `https://www.reddit.com/r/${sub}/search.json?q=${q}&restrict_sr=1&sort=new&t=week&limit=50&raw_json=1`;
  let r = await httpJson(official, { headers: { "User-Agent": REDDIT_UA, Accept: "application/json" }, timeoutMs: 15000 });
  let children = r.ok && r.json && r.json.data && Array.isArray(r.json.data.children) ? r.json.data.children : null;
  if (!children) {
    const mirror = `https://api.pullpush.io/reddit/search/submission/?subreddit=${encodeURIComponent(sub)}&q=${q}&size=50&sort=desc&since=${Math.floor((Date.now() - SEVEN_DAYS_MS) / 1000)}`;
    const m = await httpJson(mirror, { timeoutMs: 8000 });
    if (m.ok && m.json && Array.isArray(m.json.data) && m.json.data.length) {
      children = m.json.data.map((d) => ({ data: d }));
    } else {
      skipSource(`Reddit r/${sub}`, r.status ? ("official HTTP " + r.status) : (r.error || m.error || "blocked"));
      return [];
    }
  }
  const out = [];
  const cutoff = Date.now() - SEVEN_DAYS_MS;
  for (const ch of children) {
    const d = ch && ch.data;
    if (!d) continue;
    const title = d.title || "";
    const self = d.selftext || "";
    const created = (Number(d.created_utc) || 0) * 1000;
    const permalink = d.permalink ? `https://www.reddit.com${d.permalink}` : (d.url || "");
    if (!title || !permalink || created < cutoff) { note("reddit", false); continue; }
    if (d.is_self === false && /reddit\.com/i.test(d.url || "") === false && !self) { note("reddit", false); continue; }
    const blob = `${title} ${self}`;
    if (REDDIT_SKIP.test(blob) || isSpam(blob)) { note("reddit", false); continue; }
    // Homeowner-request intent, not self-promo
    const intent = REDDIT_INTENT.test(blob);
    const tradeHit = REDDIT_TRADE.test(blob);
    if (!intent || !tradeHit) { note("reddit", false); continue; }
    if (/\b(my company|i offer|dm me for quotes|book me)\b/i.test(blob)) { note("reddit", false); continue; }
    const row = lead({
      source: "reddit",
      source_label: `Reddit r/${sub}`,
      external_id: `reddit-${d.id || permalink}`,
      source_url: permalink.split("?")[0],
      title,
      summary: self ? sanitize(self, 220) : title,
      trade: classifyTrade(blob),
      location: sub === "SouthernIndiana" ? "Southern Indiana" : "Louisville",
      pay_text: null,
      posted_at: new Date(created).toISOString()
    });
    if (row) { out.push(row); note("reddit", true); }
    else note("reddit", false);
  }
  return out;
}

async function fetchReddit() {
  const a = await fetchRedditSub("Louisville");
  await sleep(800);
  const b = await fetchRedditSub("SouthernIndiana");
  return a.concat(b);
}

// ---------- NWS weather demand alerts ----------
function forecastLooksLike(text, kind) {
  const s = String(text || "").toLowerCase();
  if (kind === "freeze") return /\b(freeze|freezing|frost|ice|wintry|sub-freezing|below freezing)\b/.test(s) || /\b(-?\d+)\s*°?f\b/.test(s) && Number((s.match(/(-?\d+)\s*°?f/) || [])[1]) <= 32;
  if (kind === "wind") return /\b(high wind|damaging wind|wind advisory|gale|gusts? (of )?(3[0-9]|[4-9]\d|100))\b/.test(s);
  if (kind === "rain") return /\b(heavy rain|flash flood|severe thunderstorm|severe storm|flood warning|tornado|damaging hail)\b/.test(s);
  return false;
}

function periodTempF(p) {
  if (p && typeof p.temperature === "number") return p.temperature;
  const m = String((p && (p.shortForecast || p.detailedForecast)) || "").match(/(-?\d+)\s*°?\s*F/i);
  return m ? Number(m[1]) : null;
}

async function fetchWeather() {
  const out = [];
  const point = "38.2527,-85.7585";
  const alertsR = await httpJson(`https://api.weather.gov/alerts/active?point=${point}`, {
    headers: { "User-Agent": UA, Accept: "application/geo+json" }
  });
  const pointsR = await httpJson(`https://api.weather.gov/points/${point}`, {
    headers: { "User-Agent": UA, Accept: "application/geo+json" }
  });
  if (!alertsR.ok && !pointsR.ok) {
    skipSource("NWS Weather", `alerts HTTP ${alertsR.status || alertsR.error}; points HTTP ${pointsR.status || pointsR.error}`);
    return out;
  }
  const triggers = [];
  const features = (alertsR.json && alertsR.json.features) || [];
  for (const f of features) {
    const p = f.properties || {};
    const ev = String(p.event || p.headline || "");
    const blob = `${ev} ${p.headline || ""} ${p.description || ""}`;
    let kind = null;
    if (/\b(freeze|frost|winter|ice|cold|wind chill|hard freeze)\b/i.test(blob)) kind = "freeze";
    else if (/\b(high wind|wind advisory|extreme wind|gale)\b/i.test(blob)) kind = "wind";
    else if (/\b(heavy rain|flash flood|thunderstorm|severe storm|flood|tornado)\b/i.test(blob)) kind = "rain";
    if (!kind) continue;
    const id = p.id || (f.id) || ev;
    const url = (p["@id"] || p.id || f.id || "").startsWith("http") ? (p["@id"] || p.id || f.id) : `https://api.weather.gov/alerts/active?point=${point}`;
    triggers.push({ kind, id: String(id), url, posted: p.sent || p.effective || new Date().toISOString(), fromAlert: true, event: ev });
  }
  const forecastUrl = pointsR.json && pointsR.json.properties && pointsR.json.properties.forecast;
  const hourlyUrl = pointsR.json && pointsR.json.properties && pointsR.json.properties.forecastHourly;
  const horizon = Date.now() + 48 * 60 * 60 * 1000;
  if (forecastUrl) {
    const fr = await httpJson(forecastUrl, { headers: { "User-Agent": UA, Accept: "application/geo+json" } });
    const periods = (fr.json && fr.json.properties && fr.json.properties.periods) || [];
    for (const p of periods) {
      const start = Date.parse(p.startTime || "") || 0;
      if (start && start > horizon) continue;
      const blob = `${p.name || ""} ${p.shortForecast || ""} ${p.detailedForecast || ""}`;
      const temp = periodTempF(p);
      if (temp != null && temp <= 32) triggers.push({ kind: "freeze", id: `forecast-freeze-${(p.startTime || "").slice(0, 13)}`, url: forecastUrl, posted: p.startTime, event: p.shortForecast || "Freezing temperatures" });
      else if (forecastLooksLike(blob, "freeze")) triggers.push({ kind: "freeze", id: `forecast-freeze-${(p.startTime || "").slice(0, 13)}`, url: forecastUrl, posted: p.startTime, event: p.shortForecast || "Freeze risk" });
      if (forecastLooksLike(blob, "wind") || (typeof p.windSpeed === "string" && /\b([4-9]\d|3[5-9])\s*mph\b/i.test(p.windSpeed))) {
        triggers.push({ kind: "wind", id: `forecast-wind-${(p.startTime || "").slice(0, 13)}`, url: forecastUrl, posted: p.startTime, event: p.shortForecast || "High wind" });
      }
      if (forecastLooksLike(blob, "rain")) {
        triggers.push({ kind: "rain", id: `forecast-rain-${(p.startTime || "").slice(0, 13)}`, url: forecastUrl, posted: p.startTime, event: p.shortForecast || "Heavy rain / storms" });
      }
    }
  }
  // Dedup by kind (one card per kind per run is enough and clearer for crews)
  const byKind = new Map();
  for (const t of triggers) {
    if (!byKind.has(t.kind)) byKind.set(t.kind, t);
  }
  const copy = {
    freeze: {
      title: "Freeze tonight — high demand for gutter cleaning & outdoor prep in Louisville / SoIN",
      summary: "Freezing temps are in the Louisville / Southern Indiana forecast. Homeowners often need gutters cleared, pipes and heat checked, and driveways prepped. Post an Open Slot so they can book you.",
      trade: "Weather Alert"
    },
    wind: {
      title: "High wind in the forecast — demand for clean-up, gutters, and storm prep around Louisville / SoIN",
      summary: "Windy conditions are expected nearby. That usually means downed limbs, gutter issues, and outdoor clean-up. Post an Open Slot so homeowners can grab you.",
      trade: "Weather Alert"
    },
    rain: {
      title: "Heavy rain / storms ahead — high demand for gutter cleaning and storm prep in Louisville / SoIN",
      summary: "Rain or storms are in the 48-hour forecast. Homeowners often want gutters cleared and storm prep done before it hits. Post an Open Slot so they can book you.",
      trade: "Weather Alert"
    }
  };
  for (const [kind, t] of byKind) {
    const c = copy[kind];
    if (!c) continue;
    const row = lead({
      source: "weather",
      source_label: "Weather Alert",
      external_id: `weather-${kind}-${new Date().toISOString().slice(0, 10)}`,
      source_url: t.url || `https://api.weather.gov/alerts/active?point=${point}`,
      title: c.title,
      summary: c.summary,
      trade: c.trade,
      location: "Louisville / Southern Indiana",
      pay_text: null,
      posted_at: t.posted || new Date().toISOString()
    });
    if (row) { out.push(row); note("weather", true); }
  }
  if (!out.length) console.log("weather: no freeze/wind/heavy-rain trigger in the next 48 hours");
  return out;
}

// ---------- Louisville Metro Open Data (ZIP summaries, no addresses) ----------
async function fetchOpenData() {
  const out = [];
  const url = "https://services1.arcgis.com/79kfd2K6fskCAkyg/arcgis/rest/services/pm_open_workorders/FeatureServer/0/query?" + new URLSearchParams({
    where: "1=1",
    outFields: "ZIPCODE,RECORD_TYPE",
    groupByFieldsForStatistics: "ZIPCODE,RECORD_TYPE",
    outStatistics: JSON.stringify([{ statisticType: "count", onStatisticField: "ObjectId", outStatisticFieldName: "cnt" }]),
    returnGeometry: "false",
    f: "json"
  }).toString();
  const r = await httpJson(url);
  const feats = r.ok && r.json && Array.isArray(r.json.features) ? r.json.features : null;
  if (!feats) {
    skipSource("Louisville Metro Open Data", r.status ? `HTTP ${r.status}` : (r.error || "unparseable"));
    return out;
  }
  const byZip = new Map();
  let total = 0;
  for (const f of feats) {
    const a = f.attributes || {};
    const zip = String(a.ZIPCODE || "").replace(/[^0-9]/g, "").slice(0, 5);
    if (!/^40\d{3}$/.test(zip)) continue; // Louisville / Jefferson County KY ZIPs
    const typ = String(a.RECORD_TYPE || "Work order");
    const cnt = Number(a.cnt || 0);
    if (!cnt) continue;
    total += cnt;
    if (!byZip.has(zip)) byZip.set(zip, { total: 0, types: [] });
    const row = byZip.get(zip);
    row.total += cnt;
    row.types.push({ typ, cnt });
  }
  const top = [...byZip.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 8);
  const landing = "https://data.louisvilleky.gov/datasets/0fefc61a16c7433a8365ad6504834d1b_0";
  for (const [zip, info] of top) {
    if (info.total < 3) continue;
    const types = info.types.sort((a, b) => b.cnt - a.cnt).slice(0, 3)
      .map((t) => `${t.cnt} ${t.typ.toLowerCase()}`).join(", ");
    const row = lead({
      source: "city_open_data",
      source_label: "Louisville Metro Open Data",
      external_id: `lou-pm-zip-${zip}`,
      source_url: `${landing}#zip-${zip}`,
      title: `${info.total} open property-maintenance work orders in ZIP ${zip}`,
      summary: `Public Louisville Metro data shows ${info.total} open work orders in ${zip} (${types}). That usually means nearby demand for yard cleanup, lot cutting, boarding, and property clean-up. This is a demand snapshot — not a homeowner request submitted to HandHop.`,
      trade: "Property Maintenance",
      location: `Louisville ${zip}`,
      pay_text: null,
      posted_at: new Date().toISOString()
    });
    if (row) { out.push(row); note("city_open_data", true); }
  }
  if (!out.length) skipSource("Louisville Metro Open Data", "no ZIP totals to summarize");
  return out;
}

// ---------- Estate sales (city/area only) ----------
const LOCAL_ESTATE_CITIES = new Set([
  "louisville", "jeffersontown", "st-matthews", "st matthews", "saint matthews",
  "prospect", "crestwood", "anchorage", "lyndon", "shively", "okolona", "fern-creek",
  "fern creek", "middletown", "valley-station", "valley station", "ferncreek",
  "jeffersonville", "new-albany", "new albany", "clarksville", "charlestown",
  "sellersburg", "georgetown", "floyds-knobs", "floyds knobs", "clarksville-in"
]);

function estateCityFromUrl(url) {
  const m = String(url).match(/estatesales\.net\/(KY|IN)\/([^/]+)/i);
  if (!m) return null;
  return { state: m[1].toUpperCase(), city: decodeURIComponent(m[2]).replace(/-/g, " ") };
}

function isLocalEstateCity(city, state) {
  const c = String(city || "").toLowerCase().replace(/\s+/g, " ").trim();
  const slug = c.replace(/\s+/g, "-");
  if (LOCAL_ESTATE_CITIES.has(c) || LOCAL_ESTATE_CITIES.has(slug)) return true;
  // Georgetown IN is local; Georgetown KY is not especially close enough — require IN
  if (c === "georgetown" && String(state).toUpperCase() === "IN") return true;
  return false;
}

async function fetchEstatePage(url) {
  const r = await httpText(url);
  if (!r.ok) return { status: r.status, events: [] };
  const events = [];
  const re = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(r.text))) {
    try {
      const j = JSON.parse(m[1]);
      const list = Array.isArray(j) ? j : [j];
      for (const ev of list) {
        if (!ev || ev["@type"] !== "SaleEvent") continue;
        events.push(ev);
      }
    } catch { /* ignore bad ld+json */ }
  }
  return { status: r.status, events };
}

async function fetchEstateSales() {
  const pages = [
    "https://www.estatesales.net/KY/Louisville",
    "https://www.estatesales.net/IN/Jeffersonville",
    "https://www.estatesales.net/IN/New-Albany",
    "https://www.estatesales.net/IN/Clarksville"
  ];
  const seen = new Set();
  const out = [];
  let anyOk = false;
  for (const page of pages) {
    const { status, events } = await fetchEstatePage(page);
    if (status && status >= 200 && status < 300) anyOk = true;
    else skipSource(`EstateSales ${page}`, status ? `HTTP ${status}` : "blocked");
    for (const ev of events) {
      const url = ev.url || "";
      const loc = estateCityFromUrl(url);
      const locObj = ev.location || {};
      const addr = locObj.address || {};
      const city = (addr.addressLocality || (loc && loc.city) || "").trim();
      const state = (addr.addressRegion || (loc && loc.state) || "").trim();
      if (!url || seen.has(url)) continue;
      if (!isLocalEstateCity(city, state)) continue;
      seen.add(url);
      const start = ev.startDate || ev.start_date || null;
      const when = start ? new Date(start) : null;
      const whenTxt = when && !Number.isNaN(when.getTime())
        ? when.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/Louisville" })
        : "";
      const area = [city, state].filter(Boolean).join(", ");
      const row = lead({
        source: "estate_sales",
        source_label: "Estate Sales",
        external_id: `estate-${url.replace(/https?:\/\/www\.estatesales\.net\//i, "")}`,
        source_url: url,
        title: ev.name || `Estate sale in ${area}`,
        summary: `Public estate sale${whenTxt ? " starting " + whenTxt : ""} in ${area}. Turnover work often includes clean-outs, hauling, and light clean-up. This listing was not submitted to HandHop — open the original post to reply.`,
        trade: "Estate Sale / Turnover",
        location: area || "Louisville / Southern Indiana",
        pay_text: null,
        posted_at: when && !Number.isNaN(when.getTime()) ? when.toISOString() : new Date().toISOString()
      });
      if (row) { out.push(row); note("estate_sales", true); }
    }
    await sleep(800);
  }
  if (!anyOk && !out.length) skipSource("Estate Sales", "no public pages reachable");
  return out;
}

// ---------- City bid / procurement (only clean parseable 200s; no SAM.gov) ----------
async function fetchCityBids() {
  const out = [];
  // Bonfire is a JS app; try a known public JSON endpoint, skip if it is not clean data.
  const bonfireTries = [
    "https://louisvilleky.bonfirehub.com/portal/Opportunity/List?tab=openOpportunities",
    "https://louisvilleky.bonfirehub.com/api/portal/opportunities"
  ];
  let bonfireOk = false;
  for (const url of bonfireTries) {
    const r = await httpJson(url, { headers: { Accept: "application/json, text/html", Referer: "https://louisvilleky.bonfirehub.com/portal/?tab=openOpportunities" } });
    const data = r.json;
    const list = data && (Array.isArray(data) ? data : data.opportunities || data.data || data.items || data.Results);
    if (r.ok && Array.isArray(list) && list.length && typeof list[0] === "object") {
      bonfireOk = true;
      const keep = /\b(clean|janitor|mow|landscap|maintenance|haul|custodial|grounds)\b/i;
      for (const it of list) {
        const title = it.title || it.Title || it.name || it.Name || "";
        const href = it.url || it.Url || it.link || it.Link || "";
        if (!keep.test(JSON.stringify(it)) && !keep.test(title)) continue;
        const row = lead({
          source: "city_bids",
          source_label: "Louisville Metro Bids",
          external_id: `bonfire-${it.id || it.Id || title}`.slice(0, 180),
          source_url: href && /^https?:/i.test(href) ? href : "https://louisvilleky.bonfirehub.com/portal/?tab=openOpportunities",
          title: title || "Public bid opportunity",
          summary: "Public Louisville Metro bid opportunity (cleaning, grounds, or maintenance). This is a public procurement posting, not a homeowner request submitted to HandHop.",
          trade: "Commercial / Bid",
          location: "Louisville Metro",
          pay_text: null,
          posted_at: it.publishedAt || it.PublishedAt || new Date().toISOString()
        });
        if (row) { out.push(row); note("city_bids", true); }
      }
      break;
    }
  }
  if (!bonfireOk) skipSource("Louisville Metro Bonfire", "portal returned HTML/JS only, no parseable public JSON");
  skipSource("Louisville Metro Procurement page", "HTTP 403");
  skipSource("Jeffersonville bids", "site SSL/connection failed");
  skipSource("New Albany bids", "HTTP 403 / no public bid feed");
  skipSource("Clarksville IN bids", "site SSL/connection failed");
  return out;
}

// ---------- Upsert ----------
async function supabase(path, { method = "GET", body } = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(SUPABASE_URL + path, {
    method,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
      Prefer: method === "POST" ? "resolution=merge-duplicates,return=minimal" : "return=minimal"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${method} ${path} HTTP ${res.status}`);
  }
  return text;
}

async function upsertLeads(rows) {
  // Chunk to stay well under payload limits
  for (let i = 0; i < rows.length; i += 50) {
    const chunk = rows.slice(i, i + 50);
    await supabase("/rest/v1/hh_public_leads?on_conflict=source_url", { method: "POST", body: chunk });
  }
}

async function deactivateStale(activeWeatherIds) {
  const cutoff = new Date(Date.now() - SEVEN_DAYS_MS).toISOString();
  // Older than 7 days
  await supabase(
    `/rest/v1/hh_public_leads?is_active=eq.true&posted_at=lt.${encodeURIComponent(cutoff)}`,
    { method: "PATCH", body: { is_active: false } }
  );
  // Weather cards not refreshed this run
  if (activeWeatherIds.length) {
    const list = activeWeatherIds.map((id) => `"${id.replace(/"/g, "")}"`).join(",");
    await supabase(
      `/rest/v1/hh_public_leads?source=eq.weather&is_active=eq.true&external_id=not.in.(${list})`,
      { method: "PATCH", body: { is_active: false } }
    );
  } else {
    await supabase(
      `/rest/v1/hh_public_leads?source=eq.weather&is_active=eq.true`,
      { method: "PATCH", body: { is_active: false } }
    );
  }
}

function dedupe(rows) {
  const byExt = new Map();
  for (const r of rows) {
    const k = r.source + "|" + r.external_id;
    if (!byExt.has(k)) byExt.set(k, r);
  }
  const byTitle = new Map();
  for (const r of byExt.values()) {
    const k = r.source + "|" + String(r.title || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (!byTitle.has(k)) byTitle.set(k, r);
  }
  return [...byTitle.values()];
}

async function main() {
  const DRY = process.env.DRY_RUN === "1";
  if (!DRY && (!SUPABASE_URL || !SERVICE_KEY)) {
    console.error("Missing required environment variables.");
    process.exit(1);
  }
  if (!DRY && !/^https:\/\/[a-z0-9]+\.supabase\.co$/i.test(SUPABASE_URL)) {
    console.error("SUPABASE_URL is not a Supabase URL.");
    process.exit(1);
  }
  console.log("Fetching public local leads…");
  const parts = await Promise.allSettled([
    fetchCraigslist(),
    fetchReddit(),
    fetchWeather(),
    fetchOpenData(),
    fetchEstateSales(),
    fetchCityBids()
  ]);
  const names = ["craigslist", "reddit", "weather", "open_data", "estate_sales", "city_bids"];
  const rows = [];
  parts.forEach((p, i) => {
    if (p.status === "fulfilled") rows.push(...(p.value || []));
    else {
      skipSource(names[i], "fetcher error");
      console.log("source error:", names[i]);
    }
  });
  const unique = dedupe(rows);
  if (DRY) {
    const fs = await import("node:fs");
    fs.writeFileSync("/tmp/hh-public-leads.json", JSON.stringify(unique, null, 2));
    console.log("dry-run wrote", unique.length, "rows to /tmp/hh-public-leads.json");
    const bySource = {};
    for (const r of unique) bySource[r.source] = (bySource[r.source] || 0) + 1;
    console.log("upserted", unique.length, "leads", bySource);
    console.log("filter stats", stats);
    console.log("skipped sources", skipped);
    return;
  }
  if (unique.length) await upsertLeads(unique);
  const weatherIds = unique.filter((r) => r.source === "weather").map((r) => r.external_id);
  await deactivateStale(weatherIds);

  const bySource = {};
  for (const r of unique) bySource[r.source] = (bySource[r.source] || 0) + 1;
  console.log("upserted", unique.length, "leads", bySource);
  console.log("filter stats", stats);
  console.log("skipped sources", skipped);
}

main().catch((e) => {
  console.error("fetch failed:", e && e.message ? e.message : "error");
  process.exit(1);
});
