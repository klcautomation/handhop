/* HandHop Release 1: bounded, local-only ranking against an OSM store snapshot. */
(function (root) {
  "use strict";
  const source = typeof document !== "undefined" && document.currentScript
    ? new URL("../release1-store-data.json", document.currentScript.src).href : null;
  const places = {
    louisville: [38.2527,-85.7585], jeffersonville: [38.2776,-85.7372],
    newAlbany: [38.2856,-85.8241], clarksville: [38.2967,-85.7599],
    sellersburg: [38.3981,-85.7549], charlestown: [38.4531,-85.6702]
  };
  const strings = {
    en: {
      title:"Parts run",intro:"Find a supply store near you.",back:"Back to job",
      location:"Use my location",choose:"Or choose a town",load:"Loading stores…",
      locating:"Getting your location…",denied:"Location is unavailable. Choose a town to see nearby stores.",
      private:"Your location stays on this device.",failed:"Couldn’t load stores.",
      retry:"Try again",none:"No listed stores match. Clear the filter or choose another town.",
      outside:"This list covers Louisville and Southern Indiana. Choose a town in the service area.",
      count:"Stores nearby",all:"All stores",now:"Open now",late:"Open late",rental:"Tool rental",
      hoursUnknown:"Hours not listed or too complex to check",open:"Open now",closed:"Closed now",
      lateYes:"Open at 8 p.m. local time",rentalYes:"Tool rental listed",rentalNo:"No tool rental listed by the store",
      rentalUnknown:"Tool rental not confirmed",directions:"Directions",map:"Open in browser map",
      credit:"Map data from OpenStreetMap contributors",fine:"Distances are straight-line estimates. Hours follow the listed schedule, which may differ on holidays. Confirm hours and rentals with the store.",
      base:"Distances from",device:"your location",supplied:"the job area"
    },
    es: {
      title:"Ir por materiales",intro:"Encuentra una tienda de materiales cerca de ti.",back:"Volver al trabajo",
      location:"Usar mi ubicación",choose:"O elige una ciudad",load:"Cargando tiendas…",
      locating:"Buscando tu ubicación…",denied:"No pudimos obtener tu ubicación. Elige una ciudad para ver tiendas cercanas.",
      private:"Tu ubicación se queda en este dispositivo.",failed:"No pudimos cargar las tiendas.",
      retry:"Intentar de nuevo",none:"No hay tiendas que coincidan. Quita el filtro o elige otra ciudad.",
      outside:"La lista cubre Louisville y el sur de Indiana. Elige una ciudad dentro de esta zona.",
      count:"Tiendas cercanas",all:"Todas las tiendas",now:"Abiertas ahora",late:"Abiertas hasta tarde",rental:"Renta de herramientas",
      hoursUnknown:"Horario no disponible o sin confirmar",open:"Abierta ahora",closed:"Cerrada ahora",
      lateYes:"Abierta a las 8 p. m., hora local",rentalYes:"Ofrece renta de herramientas",rentalNo:"La tienda indica que no renta herramientas",
      rentalUnknown:"Renta de herramientas sin confirmar",directions:"Cómo llegar",map:"Abrir mapa en el navegador",
      credit:"Datos cartográficos de colaboradores de OpenStreetMap",fine:"Las distancias son aproximadas en línea recta. El horario indicado puede cambiar en días festivos. Confirma el horario y la renta con la tienda.",
      base:"Distancias desde",device:"tu ubicación",supplied:"la zona del trabajo"
    }
  };
  const townFromText = input => {
    const text=typeof input==="string" ? input.trim().toLowerCase() : "";
    const routes=[
      ["louisville",/\blouisville\b|\b402[0-9]{2}\b/],["jeffersonville",/\bjeffersonville\b|\b47130\b/],
      ["newAlbany",/\bnew albany\b|\b47150\b/],["clarksville",/\bclarksville\b|\b47129\b/],
      ["sellersburg",/\bsellersburg\b|\b47172\b/],["charlestown",/\bcharlestown\b|\b47111\b/]
    ];
    return routes.find(([,re])=>re.test(text))?.[0] ?? "";
  };
  const towns={louisville:"Louisville, KY",jeffersonville:"Jeffersonville, IN",newAlbany:"New Albany, IN",clarksville:"Clarksville, IN",sellersburg:"Sellersburg, IN",charlestown:"Charlestown, IN"};
  const chains = new Set(["Home Depot","Lowe's","Menards","Ace Hardware","Rural King","Walmart","Meijer"]);
  const DAYS = ["Su","Mo","Tu","We","Th","Fr","Sa"];
  const bounds = ([lat,lon]) => lat >= 37.97 && lat <= 38.62 && lon >= -86.10 && lon <= -85.30;
  const coordinates = (value) => {
    if (!value) return null;
    const lat = value.lat, lon = value.lon;
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat,lon] : null;
  };
  const radians = d => d * Math.PI / 180;
  function distance(a,b) {
    const h = Math.sin(radians((b[0]-a[0])/2)) ** 2 + Math.cos(radians(a[0])) * Math.cos(radians(b[0])) * Math.sin(radians((b[1]-a[1])/2)) ** 2;
    return 3958.76 * 2 * Math.asin(Math.sqrt(Math.min(1,h)));
  }

  // An intentionally conservative subset. If a selector or modifier is not
  // understood, do not label the store open or closed. Holiday overrides need
  // regional calendars and are not estimated.
  function schedule(raw) {
    if (typeof raw !== "string" || !raw.trim()) return null;
    if (raw.trim() === "24/7") return DAYS.map(() => [[0,1440]]);
    const selected = DAYS.map(() => []);
    const time = s => {
      const [h,m] = s.split(":").map(Number);
      return h <= 24 && m < 60 && (h !== 24 || m === 0) ? h * 60 + m : NaN;
    };
    for (const rule of raw.trim().split(/\s*;\s*/)) {
      const match = /^(?:(Su|Mo|Tu|We|Th|Fr|Sa)((?:[-,](?:Su|Mo|Tu|We|Th|Fr|Sa))*)\s+)?(\d{2}:\d{2}-\d{2}:\d{2}(?:,\s*\d{2}:\d{2}-\d{2}:\d{2})*)$/.exec(rule);
      if (!match) return null;
      const active = new Set();
      for (const selection of (match[1] ? match[1]+match[2] : "Su-Sa").split(",")) {
        const [from,to] = selection.split("-");
        const first = DAYS.indexOf(from);
        let day = first;
        if (first < 0 || (to && !DAYS.includes(to))) return null;
        do {
          active.add(day);
          if (!to || DAYS[day] === to) break;
          day=(day+1)%7;
        } while(day !== first);
      }
      for (const span of match[3].split(/,\s*/)) {
        const [from,to] = span.split("-").map(time);
        if (!Number.isFinite(from) || !Number.isFinite(to) || from >= 1440 || from === to) return null;
        for (const day of active) {
          if (to > from) selected[day].push([from,to]);
          else {
            selected[day].push([from,1440]);
            if (to > 0) selected[(day+1)%7].push([0,to]);
          }
        }
      }
    }
    return selected;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {timeZone:"America/Kentucky/Louisville",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  function availability(raw, date = new Date()) {
    const table = schedule(raw);
    if (!table) return {now:null,late:null};
    const parts = Object.fromEntries(formatter.formatToParts(date).map(({type,value})=>[type,value]));
    const intervals = table[DAYS.indexOf(parts.weekday.slice(0,2))];
    const at = Number(parts.hour) * 60 + Number(parts.minute);
    const contains = minute => intervals.some(([start,end]) => start <= minute && minute < end);
    return {now:contains(at),late:contains(1200)};
  }

  function ranked(data, base, date, filter="all") {
    return data.filter(row => chains.has(row.brand) && coordinates(row)).map(row => ({
      ...row, miles:distance(base,[row.lat,row.lon]), ...availability(row.hours,date)
    })).filter(row => filter === "all" || (filter === "rental" ? row.rental === true : row[filter] === true))
      .sort((a,b)=>a.miles-b.miles || a.brand.localeCompare(b.brand)).slice(0,15);
  }
  function maps(row, platform) {
    const to = row.lat + "," + row.lon;
    const marker = encodeURIComponent(row.brand);
    const apple = "https://maps.apple.com/?daddr=" + to + "&dirflg=d";
    const browser = "https://www.openstreetmap.org/?mlat=" + row.lat + "&mlon=" + row.lon + "#map=17/" + row.lat + "/" + row.lon;
    return { primary: /iPhone|iPad|iPod/i.test(platform) ? apple :
      /Android/i.test(platform) ? "geo:" + to + "?q=" + to + "(" + marker + ")" : browser, browser };
  }

  function mount(container, options = {}) {
    const lang = options.lang === "es" ? "es" : "en", t = strings[lang];
    const el = (tag, content, cls) => {
      const node = container.ownerDocument.createElement(tag);
      if (content) node.textContent = content;
      if (cls) node.className = cls;
      return node;
    };
    const button = (label, func, cls="r1-secondary") => {
      const b = el("button",label,cls); b.type="button"; b.addEventListener("click",func); return b;
    };
    const link = (label, href, cls) => {
      const a = el("a",label,cls); a.href=href; a.rel="noopener noreferrer"; return a;
    };
    let point = coordinates(options.origin), label=t.supplied, data=null, filter="all", issue="", loading=false, locating=false, locationRequest=0;
    if (point && !bounds(point)) { point=null; issue=t.outside; }
    const initialTown=point ? "" : townFromText(options.town);
    if (initialTown) { point=places[initialTown]; label=towns[initialTown]; }
    const frame = el("section","", "r1-parts");
    frame.append(el("h2",t.title),el("p",t.intro));
    if (options.onBack) frame.append(button(t.back,options.onBack));
    const ui=el("div"), results=el("div");
    results.setAttribute("aria-live","polite");
    frame.append(ui,results);
    container.replaceChildren(frame);

    const location = button(t.location, () => {
      if (!root.navigator?.geolocation) { issue=t.denied; render(); return; }
      const request=++locationRequest;
      locating=true; issue=""; render();
      root.navigator.geolocation.getCurrentPosition(position => {
        if (request!==locationRequest) return;
        locating=false;
        const next=coordinates({lat:position.coords.latitude,lon:position.coords.longitude});
        if (!next || !bounds(next)) issue=t.outside;
        else { point=next; label=t.device; select.value=""; }
        render();
      }, () => { if (request!==locationRequest) return; locating=false; issue=t.denied; render(); }, {maximumAge:300000, timeout:10000, enableHighAccuracy:false});
    });
    const townLabel=el("label",t.choose);
    const select=el("select"); select.append(el("option",t.choose));
    select.options[0].value="";
    for (const [key, text] of Object.entries(towns)) { const item=el("option",text); item.value=key; select.append(item); }
    if (initialTown) select.value=initialTown;
    select.addEventListener("change", () => {
      if (!places[select.value]) return;
      ++locationRequest; locating=false;
      point=places[select.value]; label=towns[select.value]; issue=""; render();
    });
    townLabel.append(select);
    ui.append(location,townLabel,el("p",t.private));
    const filters = el("div","","r1-parts-filters");
    frame.append(el("p",t.fine),link(t.credit,"https://www.openstreetmap.org/copyright"));
    const labels={all:t.all,now:t.now,late:t.late,rental:t.rental};
    function render() {
      results.replaceChildren();
      location.disabled=locating;
      location.textContent=locating?t.locating:t.location;
      if (issue) results.append(el("p",issue));
      if (loading) { results.append(el("p",t.load)); return; }
      if (!data) { results.append(el("p",t.failed),button(t.retry,load)); return; }
      if (!point) return;
      if (!filters.childElementCount) for (const [key,name] of Object.entries(labels)) {
        const b=button(name,()=>{filter=key;render();filters.querySelector("[aria-pressed=true]")?.focus();});
        b.dataset.filter=key; filters.append(b);
      }
      for (const b of filters.children) b.setAttribute("aria-pressed",String(filter===b.dataset.filter));
      results.append(el("p",t.base+" "+label), filters);
      const list=ranked(data,point,new Date(),filter);
      if (!list.length) { results.append(el("p",t.none)); return; }
      results.append(el("h3",t.count));
      const dist=new Intl.NumberFormat(lang === "es" ? "es-US" : "en-US",{maximumFractionDigits:1,minimumFractionDigits:1});
      const ua=root.navigator?.userAgent ?? "";
      const platform=/Macintosh/.test(ua) && root.navigator?.maxTouchPoints>1 ? "iPad" : ua;
      for (const row of list) {
        const card=el("article","","r1-card");
        card.append(el("h4",row.brand+" · "+dist.format(row.miles)+" mi"));
        if (row.address) card.append(el("p",row.address));
        card.append(el("p",row.now === null ? t.hoursUnknown : row.now ? t.open : t.closed));
        if (row.late) card.append(el("p",t.lateYes));
        card.append(el("p",row.rental === true ? t.rentalYes : row.rental === false ? t.rentalNo : t.rentalUnknown));
        // Do not pass a crew or job location to an external map. The map
        // app can choose a source from its own location permissions.
        const links=maps(row,platform);
        card.append(link(t.directions,links.primary,"r1-primary"));
        if (links.browser!==links.primary) card.append(link(t.map,links.browser,"r1-secondary"));
        results.append(card);
      }
    }
    async function load() {
      loading=true; render();
      try {
        const response=await root.fetch(source,{credentials:"same-origin",cache:"no-cache"});
        if (!response.ok) throw new Error("store snapshot unavailable");
        const payload=await response.json();
        if (!Array.isArray(payload.stores) || !payload.stores.length) throw new Error("store snapshot empty");
        data=payload.stores;
      } catch { data=null; }
      loading=false; render();
    }
    load();
  }
  const api=Object.freeze({mount,strings,schedule,availability,distance,ranked,maps,townFromText});
  root.HandHopR1Parts=api;
  if (typeof module !== "undefined") module.exports=api;
})(typeof window === "undefined" ? globalThis : window);
