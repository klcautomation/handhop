#!/usr/bin/env node
// Generates the Local Service Areas hub (/local/), the city + trade landing
// pages (/local/<town>-<trade>/), sitemap.xml and robots.txt.
// Usage (from repo root):  node scripts/generate-local-pages.mjs
// Re-running is safe: it rewrites /local/ from scratch and the two root files.
// The rates ticker markup is copied from index.html so ranges always match it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://handhop.klcautomation.net";
const LASTMOD = new Date().toISOString().slice(0, 10);

// ---- Trades (ranges match the LOCAL AVG RATES ticker in index.html) --------
const TRADES = {
  handyman: {
    name: "Handyman", slug: "handyman", tickerLabel: "Handyman Visit",
    range: "$125–$350", rangeNote: "per visit",
    lower: "handyman", needs: "a handyman", postType: "Handyman",
    summary: "small repairs, installs, and the to-do list that never gets shorter",
    includes: ["Drywall patches and caulking", "Door, lock, and hardware repair or install", "Shelves, curtain rods, TVs, and light fixtures hung", "Minor plumbing fixes such as faucets and toilet parts", "Fence, deck, and porch touch-ups", "Furniture assembly"],
    factors: ["How many tasks are bundled into one visit", "Materials the crew has to buy or you supply", "Height, access, and how old the work area is", "Same-week timing versus flexible scheduling"],
    tip: "Grouping several small jobs into one visit is usually the cheapest way to get them done."
  },
  cleaning: {
    name: "House Cleaning", slug: "house-cleaning", tickerLabel: null,
    range: "$120–$250", rangeNote: "per standard visit",
    lower: "house cleaning", postType: "Cleaning",
    summary: "recurring or one-time home cleaning",
    includes: ["Kitchen and bathroom cleaning", "Dusting, vacuuming, and mopping", "Bedrooms and living areas", "Inside microwave and wiped appliance fronts", "Optional add-ons such as inside the oven or fridge", "Move-in and move-out cleaning on request"],
    factors: ["Square footage, bedrooms, and bathrooms", "One-time deep clean versus weekly or biweekly visits", "Pets and how long since the last cleaning", "Add-ons like inside the oven, fridge, or windows"],
    tip: "Say if you want a one-time deep clean or a recurring schedule. Recurring visits are often quoted lower per visit."
  },
  gutters: {
    name: "Gutter Cleaning", slug: "gutter-cleaning", tickerLabel: "Gutter Cleaning",
    range: "$150–$275", rangeNote: "per home",
    lower: "gutter cleaning", postType: "Gutters",
    summary: "clearing gutters and downspouts before clogs cause water damage",
    includes: ["Debris scooped out of gutters", "Downspouts flushed and checked for clogs", "Cleanup of debris around the house", "A look at loose hangers and sagging sections", "Single-story and most two-story homes", "Seasonal or recurring cleanings"],
    factors: ["Home height and number of stories", "Linear feet of gutter", "Heavy leaf or tree coverage", "Gutter guards that need to be lifted"],
    tip: "Tell the crew how many stories your home is and whether you have gutter guards when you post."
  },
  pressure: {
    name: "Pressure Washing", slug: "pressure-washing", tickerLabel: "Pressure Washing",
    range: "$200–$450", rangeNote: "per job",
    lower: "pressure washing", postType: "Property maintenance",
    summary: "exterior cleaning for driveways, siding, decks, and patios",
    includes: ["Driveways and walkways", "Vinyl siding and exterior walls", "Decks, patios, and porches", "Fences and retaining walls", "Garage floors and pool surrounds", "Rinse-down and cleanup of the work area"],
    factors: ["Square footage of the surfaces", "Surface type, such as concrete, wood, or siding", "Mildew, algae, rust, or oil stains", "Water access and how far the crew has to reach"],
    tip: "List every surface you want cleaned in your post so crews can quote one price for the whole job."
  },
  windows: {
    name: "Window Cleaning", slug: "window-cleaning", tickerLabel: "Window Cleaning",
    range: "$175–$350", rangeNote: "per home",
    lower: "window cleaning", postType: "Cleaning",
    summary: "streak-free windows inside and out",
    includes: ["Exterior glass washed and squeegeed", "Interior glass on request", "Screens and tracks wiped", "Sills and frames cleaned", "Storm windows and sliding doors", "One-time or seasonal visits"],
    factors: ["Number of windows and panes", "Single-story versus multi-story access", "Interior and exterior versus exterior only", "Hard water spots or built-up grime"],
    tip: "Give a rough window count and say whether you want the inside cleaned too."
  },
  roof: {
    name: "Roof Repair", slug: "roof-repair", tickerLabel: "Roof Repair",
    range: "$350–$1,200", rangeNote: "for typical repairs",
    lower: "roof repair", postType: "Roofing",
    summary: "leak repairs, missing shingles, and flashing fixes",
    includes: ["Missing or damaged shingle replacement", "Leak tracing and patching", "Flashing and vent boot repair", "Sealing around chimneys and skylights", "Post-storm damage checks", "Honest recommendation if a repair will not hold"],
    factors: ["Roof pitch and height", "Size of the damaged area", "Roofing material and how easy it is to match", "Whether decking underneath is damaged"],
    tip: "Photos of the damage and any ceiling stains help crews give an accurate quote. Larger replacements are quoted separately."
  },
  hvac: {
    name: "HVAC Tune-Up & Repair", slug: "hvac-tune-up-repair", tickerLabel: "HVAC Tune-Up",
    range: "$89–$165", rangeNote: "for a seasonal tune-up",
    lower: "HVAC tune-up and repair", postType: "Other",
    summary: "seasonal furnace and A/C tune-ups and system repair",
    includes: ["Seasonal furnace or A/C tune-up", "Filter check and replacement", "Thermostat and airflow check", "Condensate drain and coil inspection", "Safety and performance check", "Repair estimate if something is failing"],
    factors: ["Heating, cooling, or both systems", "Age and make of the equipment", "Parts needed for repairs", "Weekend or after-hours scheduling"],
    tip: "Repairs are quoted after the crew diagnoses the problem. The range here is for a standard seasonal tune-up."
  },
  lawn: {
    name: "Lawn & Tree Service", slug: "lawn-tree-service", tickerLabel: "Lawn & Yard Cleanup",
    range: "$120–$300", rangeNote: "for yard cleanup",
    extraRange: "Tree trimming typically runs $300–$900.",
    lower: "lawn and tree service", postType: "Yard work",
    summary: "yard cleanups, brush and branch work, and tree trimming",
    includes: ["Leaf, branch, and brush cleanup", "Mowing, edging, and bed cleanup", "Overgrown yard recovery", "Tree and shrub trimming", "Storm debris cleanup", "Haul-away of yard waste"],
    factors: ["Lot size and how overgrown it is", "Tree height and how close it is to the house or power lines", "Whether debris is hauled away", "One-time cleanup versus recurring service"],
    tip: "Say whether you want debris hauled away. Tall trees near power lines are quoted by the crew after a look."
  },
  hauling: {
    name: "Hauling & Junk Removal", slug: "hauling-junk-removal", tickerLabel: "Hauling & Junk Removal",
    range: "$150–$450", rangeNote: "per load or job",
    lower: "hauling and junk removal", needs: "hauling or junk removal", postType: "Hauling & Junk Removal",
    summary: "haul-aways, cleanouts, and getting unwanted items out of the house, garage, or yard",
    includes: ["Furniture, mattress, and appliance haul-away", "Garage, basement, attic, and storage cleanouts", "Yard waste, brush, and construction debris pickup", "Estate and move-out cleanouts", "Equipment and large item hauling", "Loading, hauling, and lawful disposal or donation"],
    factors: ["Volume of items, often priced by the truckload", "Heavy items, stairs, and how far the crew has to carry", "Disposal and landfill fees", "Whether items need to be sorted or taken apart"],
    tip: "List the items and where they are in the house, and add a photo if you can. Crews price hauling by volume and effort.",
    hireNote: "Hauling providers are independent businesses responsible for their own vehicles, insurance, and lawful disposal. Ask about coverage for damage to your property before the crew starts."
  },
  moving: {
    name: "Local Moving & Delivery", slug: "local-moving-delivery", tickerLabel: "Local Moving & Delivery",
    range: "$85–$350", rangeNote: "for a single item delivery or small local move",
    extraRange: "Full-home moves are quoted separately by the crew.",
    lower: "local moving and delivery", needs: "local moving or delivery help", postType: "Local Moving & Delivery",
    summary: "furniture and equipment pickup and delivery, moving help, and short local moves",
    includes: ["Furniture pickup and delivery", "Appliance and equipment hauling", "Moving help with loading and unloading", "Short local moves for apartments and small homes", "Marketplace purchase pickups", "Truck and trailer runs within the Louisville area"],
    factors: ["Size, weight, and number of items", "Distance between pickup and drop-off", "Stairs, elevators, and narrow access", "Number of helpers and the time needed"],
    tip: "Give both addresses (town is enough to start), the item list, and any stairs or access issues so crews can quote one price.",
    hireNote: "Movers and delivery providers are independent businesses. HandHop is not a mover or carrier. Ask each provider about its license, registration, and cargo and auto insurance, and about coverage for damage to your items or property."
  },
  mechanics: {
    name: "Mechanics / Mobile Mechanics", slug: "mobile-mechanics", tickerLabel: "Mobile Mechanic",
    range: "$95–$225", rangeNote: "per service call",
    lower: "mobile mechanic service", needs: "a mobile mechanic", postType: "Mechanics / Mobile Mechanics",
    summary: "mobile auto repair, battery and no-start help, and service at your house or job site",
    includes: ["Mobile service calls at home or work", "Battery, jump-start, and no-start diagnosis", "Brakes, belts, and common repairs when they can be done on site", "Check-engine light diagnosis", "Fleet and personal vehicle service", "Honest recommendation if the job needs a shop"],
    factors: ["The repair itself versus a diagnostic visit", "Parts that have to be ordered", "Where the vehicle is and how easy it is to work on it there", "After-hours or weekend timing"],
    tip: "Say what the vehicle is doing, the make and year if you know them, and where it is parked so the mechanic can come prepared."
  },
  roofing: {
    name: "Roofing", slug: "roofing", tickerLabel: "Roof Repair",
    range: "$350–$1,200", rangeNote: "for typical repairs",
    lower: "roofing", needs: "roofing or a roof repair", postType: "Roofing",
    summary: "roof repairs, leak checks, shingle work, and flashing fixes",
    includes: ["Missing or damaged shingle replacement", "Leak tracing and patching", "Flashing and vent boot repair", "Sealing around chimneys and skylights", "Post-storm damage checks", "Honest recommendation if a repair will not hold"],
    factors: ["Roof pitch and height", "Size of the damaged area", "Roofing material and how easy it is to match", "Whether decking underneath is damaged"],
    tip: "Photos of the damage and any ceiling stains help crews give an accurate quote. Larger replacements are quoted separately."
  },
  concrete: {
    name: "Concrete", slug: "concrete", tickerLabel: "Concrete & Flatwork",
    range: "$450–$1,800", rangeNote: "for typical flatwork",
    lower: "concrete and flatwork", needs: "concrete work", postType: "Concrete",
    summary: "driveways, patios, sidewalks, and other concrete flatwork",
    includes: ["Driveway, patio, and sidewalk pours", "Steps, pads, and small slabs", "Crack repair and resurfacing", "Tear-out and replacement of failed sections", "Broom, smooth, or stamped finishes", "Cleanup of the work area"],
    factors: ["Square footage and thickness", "Tear-out of old concrete", "Access for a truck or wheelbarrow", "Finish, slope, and reinforcement"],
    tip: "Give the approximate size and say whether old concrete needs to come out. Larger or decorative jobs are quoted after a look."
  },
  fence: {
    name: "Fence Building", slug: "fence-building", tickerLabel: "Fence Building & Repair",
    range: "$350–$1,800", rangeNote: "for a typical repair or short run",
    lower: "fence building and repair", needs: "a fence built or repaired", postType: "Fence Building",
    summary: "new privacy and picket fences, post replacement, and fence repair",
    includes: ["New privacy, picket, or chain-link fence", "Broken post, rail, and panel repair", "Gate install or realignment", "Storm damage repairs", "Stain or paint on request", "Cleanup of old material"],
    factors: ["Linear feet and height", "Wood, vinyl, or chain-link material", "Slope, soil, and access", "How much of the run is new versus a repair"],
    tip: "Share the length, height, and material you want, plus photos of the line or the damage, so crews can quote one price."
  }
};

// ---- Towns -----------------------------------------------------------------
const TOWNS = {
  corydon: { name: "Corydon", st: "IN", state: "Indiana", county: "Harrison County", near: ["sellersburg", "floyds-knobs", "new-albany"] },
  charlestown: { name: "Charlestown", st: "IN", state: "Indiana", county: "Clark County", near: ["jeffersonville", "sellersburg", "clarksville"] },
  sellersburg: { name: "Sellersburg", st: "IN", state: "Indiana", county: "Clark County", near: ["charlestown", "clarksville", "jeffersonville"] },
  jeffersonville: { name: "Jeffersonville", st: "IN", state: "Indiana", county: "Clark County", near: ["clarksville", "charlestown", "louisville"] },
  "new-albany": { name: "New Albany", st: "IN", state: "Indiana", county: "Floyd County", near: ["floyds-knobs", "clarksville", "louisville"] },
  clarksville: { name: "Clarksville", st: "IN", state: "Indiana", county: "Clark County", near: ["jeffersonville", "new-albany", "sellersburg"] },
  "floyds-knobs": { name: "Floyds Knobs", st: "IN", state: "Indiana", county: "Floyd County", near: ["new-albany", "corydon", "clarksville"] },
  taylorsville: { name: "Taylorsville", st: "KY", state: "Kentucky", county: "Spencer County", near: ["la-grange", "shepherdsville", "louisville"] },
  "la-grange": { name: "La Grange", st: "KY", state: "Kentucky", county: "Oldham County", near: ["taylorsville", "louisville", "shepherdsville"] },
  shepherdsville: { name: "Shepherdsville", st: "KY", state: "Kentucky", county: "Bullitt County", near: ["louisville", "taylorsville", "la-grange"] },
  louisville: { name: "Louisville", st: "KY", state: "Kentucky", county: "Jefferson County", near: ["jeffersonville", "new-albany", "shepherdsville"] }
};

// ---- The 22 pages: [town, trade, local angle sentence] ---------------------
const PAGES = [
  ["corydon", "handyman", "Harrison County homes range from in-town houses to rural properties, and the small repairs tend to pile up between bigger projects."],
  ["corydon", "lawn", "Properties around Corydon often come with big yards and mature trees, so cleanup and trimming are some of the most common requests."],
  ["charlestown", "gutters", "With tree-lined streets around Charlestown, gutters fill with leaves fast, and a clogged gutter is easy to catch early."],
  ["charlestown", "handyman", "Charlestown homeowners post everything from a squeaky door to a punch list before listing a house."],
  ["sellersburg", "pressure", "Driveways, siding, and decks around Sellersburg pick up mildew and grime, and one afternoon of pressure washing makes a big difference."],
  ["sellersburg", "gutters", "Sellersburg homes sit under plenty of trees, so spring and fall gutter cleanings keep water moving away from the foundation."],
  ["jeffersonville", "handyman", "From older homes near downtown Jeffersonville to subdivisions further out, there is always a repair list waiting for a free Saturday."],
  ["jeffersonville", "cleaning", "Busy Jeffersonville households post recurring cleanings, one-time deep cleans, and move-out cleanings."],
  ["new-albany", "windows", "New Albany's older homes often have more windows than you expect, which makes a pro with a squeegee and a ladder worth it."],
  ["new-albany", "pressure", "Porches, patios, and driveways around New Albany collect algae and grime, and pressure washing brings them back."],
  ["clarksville", "roof", "After a storm or a long winter, Clarksville homeowners look for a quick, honest roof repair before a small leak becomes a ceiling problem."],
  ["clarksville", "cleaning", "Clarksville homeowners post weekly, biweekly, and one-time house cleanings, from small apartments to full homes."],
  ["floyds-knobs", "pressure", "Larger lots and bigger exteriors around Floyds Knobs mean decks, siding, and driveways that benefit from a professional exterior cleaning."],
  ["floyds-knobs", "lawn", "Floyds Knobs properties often have wooded lots, which means branch cleanup and tree trimming come up every season."],
  ["taylorsville", "handyman", "Spencer County properties vary widely, and homeowners in Taylorsville often want one pro who can handle a mixed list of repairs."],
  ["taylorsville", "lawn", "Larger Taylorsville lots mean yard cleanup, brush work, and tree trimming are among the most requested jobs."],
  ["la-grange", "handyman", "Oldham County homeowners around La Grange post small repairs, installs, and punch lists all year."],
  ["la-grange", "gutters", "Mature trees around La Grange keep gutters busy, so a seasonal cleaning helps protect fascia and foundations."],
  ["shepherdsville", "hvac", "Bullitt County summers and winters are hard on heating and cooling systems, and a tune-up before the season is cheaper than an emergency call."],
  ["shepherdsville", "pressure", "Driveways, siding, and decks around Shepherdsville get a fresh look after a good pressure wash."],
  ["louisville", "cleaning", "Louisville households post recurring cleanings, one-time deep cleans, and move-in or move-out cleanings across Jefferson County."],
  ["louisville", "windows", "Louisville homeowners post window cleaning before the holidays, after construction, and every spring."],
  ["louisville", "hauling", "Louisville homeowners post garage cleanouts, furniture haul-aways, and estate cleanouts across Jefferson County all year."],
  ["jeffersonville", "hauling", "Jeffersonville households post junk removal and haul-aways before a move, after a renovation, and during spring cleanouts."],
  ["new-albany", "moving", "New Albany homeowners and renters post furniture delivery, marketplace pickups, and short local moves into and out of Louisville."]
];

// ---- helpers ---------------------------------------------------------------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pageSlug = (t, r) => `${t}-${TOWNS[t].st.toLowerCase()}-${TRADES[r].slug}`;
const pagePath = (t, r) => `/local/${pageSlug(t, r)}/`;
const pageList = PAGES.map(([t, r, angle]) => ({ t, r, angle }));
const townLabel = (t) => `${TOWNS[t].name}, ${TOWNS[t].st}`;

// Ticker markup copied from the homepage so it stays in sync.
const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const tickerMatch = indexHtml.match(/<aside id="hh-rates-ticker"[\s\S]*?<\/aside>/);
if (!tickerMatch) throw new Error("rates ticker block not found in index.html");
const TICKER = tickerMatch[0];

// Guard: every trade with a ticker label must match the ticker's range.
for (const tr of Object.values(TRADES)) {
  if (!tr.tickerLabel) continue;
  const esc2 = tr.tickerLabel.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&").replace(/&/g, "&(?:amp;)?");
  const m = TICKER.match(new RegExp(`data-i18n="${esc2}">[^<]*</span> <span class="hh-rates-range">([^<]+)</span>`));
  if (!m || m[1] !== tr.range) throw new Error(`Ticker mismatch for ${tr.name}: ${m && m[1]} vs ${tr.range}`);
}

const HEAD_COMMON = (title, desc, canonical, jsonld) => `<!doctype html>
<html lang="en" data-view="customer">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${canonical}">
  <meta name="robots" content="index, follow">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="HandHop by KLC">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE}/images/banner.jpg">
  <meta property="og:image:width" content="1500">
  <meta property="og:image:height" content="500">
  <meta property="og:image:alt" content="HandHop: Pick a Pro, or pick up jobs. A Southern Indiana street at dusk, with a pickup truck parked at a porch.">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${SITE}/images/banner.jpg">
  <meta name="theme-color" content="#99331F">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
  <link rel="stylesheet" href="/styles.css">
  <style>
    .site-header .header-actions { max-width: none; flex-wrap: nowrap; }
    .local-hero { margin: 0 0 1.4rem; }
    .local-hero .lead { margin-bottom: 1rem; }
    .local-cta { margin: 1.2rem 0 0.4rem; }
    .local-cta .btn { font-size: 1.1rem; padding: 0.75rem 1.4rem; }
    .local-note { color: var(--muted); font-size: 0.92rem; margin: 0.5rem 0 0; }
    .rate-card { border: 1px solid var(--line); border-left: 4px solid var(--red); background: var(--cream); padding: 0.9rem 1.1rem; margin: 1.2rem 0; border-radius: 4px; }
    .rate-card .rate-figure { font-family: var(--serif); font-size: 1.9rem; line-height: 1.15; margin: 0.1rem 0 0.2rem; color: var(--red-dark); }
    .rate-card p { margin: 0 0 0.35rem; }
    .local-steps { list-style: none; counter-reset: step; padding: 0; margin: 0.6rem 0 1rem; }
    .local-steps li { counter-increment: step; padding: 0.7rem 0 0.7rem 2.6rem; position: relative; border-top: 1px solid var(--line); }
    .local-steps li:last-child { border-bottom: 1px solid var(--line); }
    .local-steps li::before { content: counter(step); position: absolute; left: 0; top: 0.7rem; width: 1.9rem; height: 1.9rem; border-radius: 50%; background: var(--red); color: #fffdf9; font-weight: 800; text-align: center; line-height: 1.9rem; }
    .local-steps strong { display: block; }
    .link-list { list-style: none; padding: 0 !important; display: flex; flex-wrap: wrap; gap: 0.4rem 1.1rem; }
    .link-list li { margin: 0 !important; }
    .hub-town { margin-top: 1.6rem; }
    .hub-town h3 { font-family: var(--serif); font-size: 1.15rem; margin: 0 0 0.2rem; }
    .hub-town .county { color: var(--muted); font-size: 0.92rem; margin: 0 0 0.4rem; }
    .crumbs { font-size: 0.92rem; color: var(--muted); margin: 0 0 0.8rem; }
    .crumbs a { color: var(--muted); }
  </style>
${jsonld.map((j) => `  <script type="application/ld+json">${JSON.stringify(j)}</script>`).join("\n")}
  <script>
    try { if (sessionStorage.getItem("hh-rates-ticker-dismissed") === "1") document.documentElement.classList.add("hh-rates-ticker-dismissed"); } catch (e) {}
  </script>
</head>`;

const HEADER = `<body>
  <a class="skip" href="#main">Skip to content</a>

  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="/#crews-map" aria-label="HandHop by KLC">
        <img class="brand-mark" src="/images/logo.png" width="40" height="40" alt="">
        <span class="brand-text">HandHop <small>by KLC</small></span>
      </a>
      <div class="header-tools">
        <div class="header-actions">
          <a class="btn btn-quiet" href="/local/">Service Areas</a>
          <a class="btn btn-primary" href="/post-a-job/">Post a Job Free</a>
        </div>
      </div>
    </div>
  </header>
`;

const FOOTER = `
  <footer class="site-footer">
    <p>HandHop by KLC. A Southern Indiana job board for crews and for people who need a hand around the house.</p>
    <p class="footer-contact">Questions? Email <a href="mailto:handhop@klcautomation.net">handhop@klcautomation.net</a></p>
    <p class="footer-disclaimer">HandHop by KLC Automation LLC is a neutral connection platform only. Service providers are independent businesses solely responsible for their own licensing, insurance, and work.</p>
    <p class="footer-links"><a href="/local/">Service Areas</a><span aria-hidden="true"> · </span><a href="/privacy/">Privacy Policy</a><span aria-hidden="true"> · </span><a href="/terms/">Terms of Service</a></p>
    <p class="footer-legal">© 2026 KLC Automation LLC. All rights reserved. HandHop™ is a product of KLC Automation LLC.</p>
  </footer>

  ${TICKER}

  <script src="/i18n.js" defer></script>
  <script src="/rates-ticker.js" defer></script>
  <script src="/back-nav.js" defer></script>
</body>
</html>
`;

const postLink = (t, r) => `/post-a-job/?type=${encodeURIComponent(TRADES[r].postType).replace(/%20/g, "+")}&amp;town=${encodeURIComponent(TOWNS[t].name).replace(/%20/g, "+")}`;

function cityTradePage({ t, r, angle }) {
  const T = TOWNS[t], R = TRADES[r];
  const url = SITE + pagePath(t, r);
  const label = townLabel(t);
  const title = `${R.name} in ${label}: Typical Prices & Free Job Posting | HandHop`;
  const desc = `${R.name} in ${label}: typical local price is ${R.range} ${R.rangeNote}. Post your job free on HandHop and get it in front of local pros serving ${T.county}.`;
  const jsonld = [
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: `${R.name} in ${label}`,
      serviceType: R.name,
      description: `Free job posting for ${R.lower} in ${label}. Typical Kentuckiana price range: ${R.range} ${R.rangeNote}.`,
      url,
      provider: { "@type": "Organization", name: "HandHop by KLC", url: SITE + "/", parentOrganization: { "@type": "Organization", name: "KLC Automation LLC" } },
      areaServed: [
        { "@type": "City", name: T.name, containedInPlace: { "@type": "AdministrativeArea", name: `${T.county}, ${T.state}` } },
        { "@type": "AdministrativeArea", name: `${T.county}, ${T.state}` }
      ],
      audience: { "@type": "Audience", audienceType: "Homeowners" },
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Posting a job on HandHop is always free for homeowners.", url: SITE + "/post-a-job/" }
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "HandHop", item: SITE + "/" },
        { "@type": "ListItem", position: 2, name: "Service Areas", item: SITE + "/local/" },
        { "@type": "ListItem", position: 3, name: `${R.name} in ${label}`, item: url }
      ]
    }
  ];

  const sameTownOther = pageList.filter((p) => p.t === t && p.r !== r);
  const sameTradeOther = pageList.filter((p) => p.r === r && p.t !== t);
  const nearbyPages = [];
  for (const n of T.near) for (const p of pageList.filter((q) => q.t === n)) nearbyPages.push(p);
  const nearbySameTrade = nearbyPages.filter((p) => p.r === r);
  const nearbyTownLinks = T.near.map((n) => {
    const pgs = pageList.filter((p) => p.t === n);
    const pick = pgs.find((p) => p.r === r) || pgs[0];
    return pick ? `<li><a href="${pagePath(pick.t, pick.r)}">${esc(TRADES[pick.r].name)} in ${esc(townLabel(pick.t))}</a></li>` : "";
  }).join("");
  const relatedTradeLinks = [...sameTownOther, ...sameTradeOther.filter((p) => !T.near.includes(p.t)).slice(0, 2)]
    .map((p) => `<li><a href="${pagePath(p.t, p.r)}">${esc(TRADES[p.r].name)} in ${esc(townLabel(p.t))}</a></li>`).join("");
  void nearbySameTrade;

  const body = `
  <main id="main" class="page">
    <div class="page-body">
      <p class="hh-back-row"><a class="hh-back" href="/local/" data-hh-back aria-label="Back"><svg class="hh-back-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span data-hh-back-en>Back</span><span data-hh-back-es lang="es" hidden>Volver</span></a></p>
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">HandHop</a> › <a href="/local/">Service Areas</a> › ${esc(R.name)} in ${esc(label)}</nav>

      <section class="local-hero">
        <h1>${esc(R.name)} in ${esc(label)}</h1>
        <p class="lead">Need ${esc(R.needs || R.lower)} in ${esc(T.name)}? Post your job free on HandHop and let local pros serving ${esc(T.county)} come to you. ${esc(angle)}</p>
        <p class="local-cta"><a class="btn btn-primary" href="${postLink(t, r)}">Post a Job Free</a></p>
        <p class="local-note">Always free for homeowners. No obligation to hire.</p>
      </section>

      <section class="rate-card" aria-labelledby="rate-title">
        <h2 id="rate-title" style="margin-top:0">Typical ${esc(R.lower)} prices in Kentuckiana</h2>
        <p class="rate-figure">${esc(R.range)}</p>
        <p>${esc(R.rangeNote.charAt(0).toUpperCase() + R.rangeNote.slice(1))}, based on typical Kentuckiana ranges.${R.extraRange ? " " + esc(R.extraRange) : ""} Actual quotes vary by job.</p>
      </section>

      <h2>What's typically included</h2>
      <p>Most ${esc(R.lower)} jobs in ${esc(T.name)} cover ${esc(R.summary)}. Typical work includes:</p>
      <ul>
${R.includes.map((i) => `        <li>${esc(i)}</li>`).join("\n")}
      </ul>

      <h2>What changes the price</h2>
      <ul>
${R.factors.map((i) => `        <li>${esc(i)}</li>`).join("\n")}
      </ul>
      <p>${esc(R.tip)}</p>

      <h2>How HandHop works for ${esc(T.name)} homeowners</h2>
      <ol class="local-steps">
        <li><strong>Post free</strong> Tell us what you need and where. It takes about two minutes and costs nothing.</li>
        <li><strong>Local pros respond</strong> We review your request, then crews who work around ${esc(T.name)} can see it on the board and reach out.</li>
        <li><strong>Pick your crew</strong> Compare responses and choose the pro you like. Homeowners never pay HandHop a fee.</li>
      </ol>
      <p class="local-cta"><a class="btn btn-primary" href="${postLink(t, r)}">Post a Job Free</a></p>

      <h2>Before you hire</h2>
      <p>HandHop is a neutral listing platform. Pros are independent businesses solely responsible for their own licensing, insurance, and work, and homeowners hire and pay them directly. Check each pro's license and insurance before you hire. ${esc(R.hireNote || "")} See our <a href="/terms/">Terms of Service</a>.</p>

      <h2>Nearby towns</h2>
      <ul class="link-list">${nearbyTownLinks}</ul>

      <h2>Related services</h2>
      <ul class="link-list">${relatedTradeLinks}
        <li><a href="/local/">All service areas</a></li>
      </ul>
    </div>
  </main>
`;
  return HEAD_COMMON(title, desc, url, jsonld) + "\n" + HEADER + body + FOOTER;
}

function hubPage() {
  const url = SITE + "/local/";
  const title = "Local Service Areas in Southern Indiana & Louisville | HandHop";
  const desc = "Find typical prices and post a job free in Corydon, Charlestown, Sellersburg, Jeffersonville, New Albany, Clarksville, Floyds Knobs, Taylorsville, La Grange, Shepherdsville, and Louisville.";
  const jsonld = [
    {
      "@context": "https://schema.org", "@type": "CollectionPage", name: "HandHop Local Service Areas", url,
      description: desc,
      isPartOf: { "@type": "WebSite", name: "HandHop by KLC", url: SITE + "/" },
      mainEntity: { "@type": "ItemList", itemListElement: pageList.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: `${TRADES[p.r].name} in ${townLabel(p.t)}`, url: SITE + pagePath(p.t, p.r) })) }
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "HandHop", item: SITE + "/" },
        { "@type": "ListItem", position: 2, name: "Service Areas", item: url }
      ]
    }
  ];
  const order = ["IN", "KY"];
  const sections = order.map((st) => {
    const towns = Object.keys(TOWNS).filter((k) => TOWNS[k].st === st);
    return `      <h2>${st === "IN" ? "Southern Indiana" : "Kentucky"}</h2>\n` + towns.map((k) => {
      const T = TOWNS[k];
      const pgs = pageList.filter((p) => p.t === k);
      return `      <div class="hub-town">
        <h3>${esc(T.name)}, ${T.st}</h3>
        <p class="county">${esc(T.county)}</p>
        <ul class="link-list">${pgs.map((p) => `<li><a href="${pagePath(p.t, p.r)}">${esc(TRADES[p.r].name)} in ${esc(T.name)} <span aria-hidden="true">(${esc(TRADES[p.r].range)})</span></a></li>`).join("")}</ul>
      </div>`;
    }).join("\n");
  }).join("\n");
  const body = `
  <main id="main" class="page">
    <div class="page-body">
      <p class="hh-back-row"><a class="hh-back" href="/" data-hh-back aria-label="Back"><svg class="hh-back-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span data-hh-back-en>Back</span><span data-hh-back-es lang="es" hidden>Volver</span></a></p>
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">HandHop</a> › Service Areas</nav>
      <section class="local-hero">
        <h1>Local Service Areas</h1>
        <p class="lead">HandHop is a Southern Indiana job board with homeowners across Kentuckiana in mind. Pick your town to see typical prices for the most requested jobs, then post yours free.</p>
        <p class="local-cta"><a class="btn btn-primary" href="/post-a-job/">Post a Job Free</a></p>
        <p class="local-note">Always free for homeowners. Typical Kentuckiana ranges; actual quotes vary by job.</p>
      </section>
${sections}
    </div>
  </main>
`;
  return HEAD_COMMON(title, desc, url, jsonld) + "\n" + HEADER + body + FOOTER;
}

// ---- write -----------------------------------------------------------------
const LOCAL = path.join(ROOT, "local");
fs.rmSync(LOCAL, { recursive: true, force: true });
fs.mkdirSync(LOCAL, { recursive: true });
fs.writeFileSync(path.join(LOCAL, "index.html"), hubPage());
const seen = new Set();
for (const p of pageList) {
  const s = pageSlug(p.t, p.r);
  if (seen.has(s)) throw new Error("duplicate " + s);
  seen.add(s);
  fs.mkdirSync(path.join(LOCAL, s), { recursive: true });
  fs.writeFileSync(path.join(LOCAL, s, "index.html"), cityTradePage(p));
}

const urls = [
  ["/", "1.0"], ["/local/", "0.9"],
  ...pageList.map((p) => [pagePath(p.t, p.r), "0.8"]),
  ["/privacy/", "0.2"], ["/terms/", "0.2"]
];
fs.writeFileSync(path.join(ROOT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(([u, pr]) => `  <url>\n    <loc>${SITE}${u}</loc>\n    <lastmod>${LASTMOD}</lastmod>\n    <priority>${pr}</priority>\n  </url>`).join("\n") +
  `\n</urlset>\n`);
fs.writeFileSync(path.join(ROOT, "robots.txt"),
  `User-agent: *\nAllow: /\nDisallow: /app/\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Wrote hub + ${pageList.length} pages, ${urls.length} sitemap URLs`);
