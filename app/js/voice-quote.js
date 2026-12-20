/* HandHop Crew: Voice to Quote / Voz a Presupuesto (Dec 20, 2026).
   A crew speaks or types rough job notes ("Clean gutters on two-story house $250, replace two downspouts $180") and this
   screen turns them into editable line items with a live total, then a clean estimate the crew can copy or open as a
   text or email draft. Speech uses the browser's own speech recognition when it has it; every browser can type instead.
   Nothing leaves the phone from this screen: no server calls, no outside services. Text goes in with textContent via h(). */
(function () {
  "use strict";
  const A = () => window.HHAppAPI;
  const isEs = () => { try { return !!(window.HH_I18N && window.HH_I18N.getLang && window.HH_I18N.getLang() === "es"); } catch (e) { return false; } };
  const ES = {
    "Voice to Quote": "Voz a Presupuesto",
    "Speak your job notes or type them, check the lines, and send a clean estimate to your customer.": "Diga sus notas del trabajo o escríbalas, revise las líneas y envíe un presupuesto claro a su cliente.",
    "Tap to speak": "Toque para hablar",
    "Stop listening": "Dejar de escuchar",
    "Listening. Speak your job notes now.": "Escuchando. Diga ahora sus notas del trabajo.",
    "Your job notes": "Sus notas del trabajo",
    "Example: Clean gutters on two-story house $250, replace two downspouts $180, haul away debris $60": "Ejemplo: Limpiar canaletas casa de dos pisos 250 dólares, cambiar dos bajantes 180, retirar escombros 60",
    "Make line items": "Crear líneas",
    "Speech input is not available in this browser. Type your job notes below instead.": "Este navegador no tiene entrada por voz. Escriba sus notas del trabajo abajo.",
    "The microphone was not allowed. You can type your job notes below.": "No se permitió el micrófono. Puede escribir sus notas del trabajo abajo.",
    "Could not hear anything. Try again or type your job notes below.": "No se escuchó nada. Intente otra vez o escriba sus notas del trabajo abajo.",
    "Speech input did not start. Type your job notes below.": "La entrada por voz no inició. Escriba sus notas del trabajo abajo.",
    "Type or speak your job notes first.": "Primero escriba o diga sus notas del trabajo.",
    "Quick start": "Inicio rápido",
    "Tap a sample to fill in a starting estimate, then change any line.": "Toque un ejemplo para llenar un presupuesto inicial y luego cambie cualquier línea.",
    "Gutters": "Canaletas",
    "Water heater": "Calentador de agua",
    "Plumbing repair": "Reparación de plomería",
    "Fence or deck": "Cerca o terraza",
    "Estimate": "Presupuesto",
    "Customer or job name (optional)": "Nombre del cliente o del trabajo (opcional)",
    "Line items": "Líneas del presupuesto",
    "Description": "Descripción",
    "Amount": "Monto",
    "Remove line {n}": "Quitar línea {n}",
    "Remove": "Quitar",
    "Add a line": "Agregar una línea",
    "No lines yet. Speak or type your job notes, or tap a quick start sample.": "Todavía no hay líneas. Diga o escriba sus notas del trabajo, o toque un ejemplo de inicio rápido.",
    "Suggested upgrade": "Mejora sugerida",
    "Add upgrade": "Agregar mejora",
    "Notes for the customer (optional)": "Notas para el cliente (opcional)",
    "Total": "Total",
    "Estimate preview": "Vista previa del presupuesto",
    "Copy estimate": "Copiar presupuesto",
    "Open SMS draft": "Abrir borrador de SMS",
    "Open email draft": "Abrir borrador de correo",
    "Estimate copied": "Presupuesto copiado",
    "Copy did not work. Press and hold the preview to copy it.": "No se pudo copiar. Mantenga presionada la vista previa para copiarla.",
    "Add at least one line first.": "Primero agregue al menos una línea.",
    "Check every line and price before you send it. You set the final price.": "Revise cada línea y precio antes de enviarlo. Usted fija el precio final.",
    "Job": "Trabajo",
    "Thank you for the opportunity to quote your job.": "Gracias por la oportunidad de cotizar su trabajo.",
    "Sent with HandHop": "Enviado con HandHop"
  };
  const L = (s, v) => String((isEs() && ES[s]) || s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : ""));

  // ---------- number words (EN + ES), so spoken "two hundred fifty dollars" becomes 250 ----------
  const EN_UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const ES_UNITS = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
    trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21,
    veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
    treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
    cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400,
    quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800,
    novecientos: 900, novecientas: 900 };
  const strip = (w) => String(w).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const isNumWord = (w) => { const s = strip(w); return s in EN_UNITS || s in EN_TENS || s === "hundred" || s === "thousand" || s in ES_UNITS || s === "mil"; };
  function wordsToNumber(words) {
    let total = 0, cur = 0, any = false;
    for (let i = 0; i < words.length; i++) {
      const s = strip(words[i]);
      if (s === "and" || s === "y") continue;
      any = true;
      if (s === "hundred" || (s in ES_UNITS && ES_UNITS[s] >= 100)) { const m = s === "hundred" ? 100 : ES_UNITS[s]; cur = (cur || 1) * m; }
      else if (s === "thousand" || s === "mil") { total += (cur || 1) * 1000; cur = 0; }
      else if (s in EN_UNITS) cur += EN_UNITS[s];
      else if (s in EN_TENS) cur += EN_TENS[s];
      else if (s in ES_UNITS) cur += ES_UNITS[s];
    }
    return any ? total + cur : null;
  }
  // Replace runs of number words with digits ONLY where they are a price: followed by a currency word, written with $\$,
  // or closing a clause ("haul away debris sixty"). Counts inside a description ("two downspouts", "casa de dos pisos") stay words.
  function normalizeNumbers(text) {
    const toks = String(text).split(/(\s+|[,;:.!?\n])/);
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const tk = toks[i];
      if (!tk || !isNumWord(tk)) { out.push(tk); continue; }
      const run = [tk]; let j = i + 1;
      while (j < toks.length) {
        if (/^\s+$/.test(toks[j]) || toks[j] === "-") {
          let k = j + 1;
          while (k < toks.length && toks[k] === "") k++;
          if (k < toks.length && isNumWord(toks[k])) { run.push(toks[k]); j = k + 1; continue; }
          if (k < toks.length && /^(and|y)$/i.test(toks[k])) {
            let m = k + 1; while (m < toks.length && (/^\s+$/.test(toks[m]) || toks[m] === "")) m++;
            if (m < toks.length && isNumWord(toks[m])) { run.push(toks[k], toks[m]); j = m + 1; continue; }
          }
          break;
        }
        if (toks[j] === "") { j++; continue; }
        break;
      }
      const n = wordsToNumber(run);
      const after = toks.slice(j).join("");
      const before = out.join("");
      const currencyNext = /^\s*(dollars?|bucks|d[oó]lares|usd|pesos?|cents|centavos)\b/i.test(after);
      const endsClause = /^\s*([,;:.\n]|$)/.test(after);
      const dollarBefore = /\$\s*$/.test(before);
      if (n != null && (currencyNext || endsClause || dollarBefore)) out.push(String(n)); else out.push(toks.slice(i, j).join(""));
      i = j - 1;
    }
    return out.join("");
  }

  // ---------- parser ----------
  const CUR = "(?:dollars?|bucks|d[oó]lares?|usd|pesos?)";
  const NUM = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)";
  const PRICE_RE = new RegExp("(\\$\\s*" + NUM + "(?:\\s*" + CUR + ")?|\\b" + NUM + "\\s*" + CUR + "\\b|\\b" + NUM + "(?=\\s*(?:[,;.\\n]|$|\\b(?:and|y|then|plus|luego|m[aá]s)\\b)))", "gi");
  const LEAD_PRICE_WORD = /(?:^|\s)(?:for|at|por|a|de|cuesta|cost|costs|price|precio|charge|cobro)\s*$/i;
  function toAmount(s) {
    let v = String(s).replace(/[$\s]/g, "").replace(new RegExp(CUR, "i"), "");
    if (/,\d{1,2}$/.test(v) && !/,\d{3}/.test(v)) v = v.replace(",", ".");
    v = v.replace(/,/g, "");
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  function cleanDesc(s) {
    let d = String(s).replace(/^[\s,;:.]+|[\s,;:.]+$/g, "");
    d = d.replace(/^(?:and|then|plus|also|next|y|luego|tambi[eé]n|despu[eé]s|m[aá]s)\s+/i, "");
    d = d.replace(/\s*\b(?:and|then|plus|y|luego)\s*$/i, "");
    d = d.replace(LEAD_PRICE_WORD, "");
    d = d.replace(/^[\s,;:.]+|[\s,;:.]+$/g, "").replace(/\s+/g, " ");
    return d ? d.charAt(0).toUpperCase() + d.slice(1) : d;
  }
  // Returns { title, items: [{ desc, amount }], notes }
  function parse(text) {
    const raw = normalizeNumbers(String(text || "").replace(/\r/g, ""));
    let title = "";
    let body = raw;
    const tm = /^\s*(?:customer|client|cliente|job for|quote for|estimate for|trabajo para|presupuesto para|para)\s*:?\s+([^,;:\n]{1,60}?)\s*[:\n,]\s*/i.exec(body);
    if (tm && !/\d/.test(tm[1])) { title = tm[1].trim(); body = body.slice(tm[0].length); }
    // "250 dollars and 50 cents"
    body = body.replace(new RegExp(NUM + "\\s*" + CUR + "?\\s*(?:and|con|y)\\s*(\\d{1,2})\\s*(?:cents|centavos)\\b", "gi"), (_, a, c) => String(toAmount(a) + Number(c) / 100));
    const items = []; const notes = [];
    const re = new RegExp(PRICE_RE.source, "gi");
    let last = 0, m;
    while ((m = re.exec(body))) {
      const desc = cleanDesc(body.slice(last, m.index));
      const amount = toAmount(m[0]);
      if (desc || amount != null) items.push({ desc: desc || "", amount: amount == null ? 0 : amount });
      last = m.index + m[0].length;
    }
    let tail = body.slice(last);
    if (!items.length) {
      const whole = cleanDesc(body);
      if (whole) items.push({ desc: whole, amount: 0 });
    } else {
      tail = tail.replace(/^[\s,;.]+/, "");
      // drop leftover separators like "and" alone
      tail.split(/\s*(?:[,;\n]|\.(?!\d))\s*/).map((s) => cleanDesc(s)).filter(Boolean).forEach((s) => notes.push(s));
    }
    return { title, items, notes: notes.join(". ") };
  }

  // ---------- quick start samples (starting points the crew edits; not fixed prices) ----------
  const SAMPLES = {
    gutters: {
      en: { title: "Gutter cleaning", items: [["Clean gutters on two-story house", 250], ["Replace two downspouts", 180], ["Haul away debris", 60]], upgrade: ["Install gutter guards", 350] },
      es: { title: "Limpieza de canaletas", items: [["Limpiar canaletas en casa de dos pisos", 250], ["Cambiar dos bajantes", 180], ["Retirar escombros", 60]], upgrade: ["Instalar protectores de canaletas", 350] }
    },
    heater: {
      en: { title: "Water heater replacement", items: [["Remove and haul away old water heater", 150], ["Install replacement 50 gallon water heater", 1200], ["Replace water shutoff valve", 95]], upgrade: ["Add expansion tank", 175] },
      es: { title: "Cambio de calentador de agua", items: [["Retirar y llevarse el calentador de agua viejo", 150], ["Instalar calentador de agua de reemplazo de 50 galones", 1200], ["Cambiar la llave de paso del agua", 95]], upgrade: ["Agregar tanque de expansión", 175] }
    },
    plumbing: {
      en: { title: "Plumbing repair", items: [["Service call and diagnosis", 95], ["Repair leaking kitchen faucet", 145], ["Replace supply lines", 60]], upgrade: ["Replace shutoff valves under the sink", 120] },
      es: { title: "Reparación de plomería", items: [["Visita de servicio y diagnóstico", 95], ["Reparar fuga en llave de la cocina", 145], ["Cambiar mangueras de suministro", 60]], upgrade: ["Cambiar llaves de paso debajo del fregadero", 120] }
    },
    fence: {
      en: { title: "Fence and deck repair", items: [["Replace three fence posts", 330], ["Replace damaged deck boards", 240], ["Haul away old wood", 60]], upgrade: ["Stain and seal the deck", 400] },
      es: { title: "Reparación de cerca y terraza", items: [["Cambiar tres postes de la cerca", 330], ["Cambiar tablas dañadas de la terraza", 240], ["Retirar madera vieja", 60]], upgrade: ["Teñir y sellar la terraza", 400] }
    }
  };

  // ---------- draft state (kept while the crew moves around the app) ----------
  const state = { text: "", title: "", titleFromSample: false, items: [], notes: "", upgrade: null, listening: false, msg: "" };
  let rec = null;
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const money = (n) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const total = () => Math.round(state.items.reduce((s, it) => s + (Number(it.amount) || 0), 0) * 100) / 100;

  function estimateText() {
    const lines = [L("Estimate") + (state.title.trim() ? ": " + state.title.trim() : "")];
    state.items.forEach((it, i) => lines.push((i + 1) + ". " + (it.desc.trim() || L("Description")) + ": " + money(it.amount)));
    lines.push(L("Total") + ": " + money(total()));
    if (state.notes.trim()) lines.push("", L("Notes for the customer (optional)").replace(/\s*\(.*\)$/, "") + ": " + state.notes.trim());
    lines.push("", L("Thank you for the opportunity to quote your job."));
    return lines.join("\n");
  }

  function stopListening() { if (rec) { try { rec.stop(); } catch (e) {} } state.listening = false; }

  function view() {
    const { h, show, back, bottomBar, toast } = A();
    const srOk = !!SR();

    // dictation
    const interim = h("p", { class: "small muted vq-interim", id: "vq-interim", "aria-live": "polite" });
    const msg = h("p", { class: "small vq-msg", id: "vq-msg", role: "status" }, state.msg || (srOk ? "" : L("Speech input is not available in this browser. Type your job notes below instead.")));
    const mic = h("button", { type: "button", class: "primary vq-mic", id: "vq-mic", "aria-pressed": "false", hidden: !srOk },
      h("span", { class: "vq-mic-ico", "aria-hidden": "true" }, micSvg()), h("span", { id: "vq-mic-label" }, L("Tap to speak")));
    const ta = h("textarea", { id: "vq-text", rows: "4", placeholder: L("Example: Clean gutters on two-story house $250, replace two downspouts $180, haul away debris $60") });
    ta.value = state.text;
    ta.addEventListener("input", () => { state.text = ta.value; });

    const setMic = (on) => {
      state.listening = on;
      mic.setAttribute("aria-pressed", on ? "true" : "false");
      mic.classList.toggle("vq-listening", on);
      mic.querySelector("#vq-mic-label").textContent = on ? L("Stop listening") : L("Tap to speak");
    };
    mic.addEventListener("click", () => {
      if (state.listening) { stopListening(); setMic(false); return; }
      const R = SR(); if (!R) return;
      try {
        rec = new R();
        rec.lang = isEs() ? "es-MX" : "en-US";
        rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
        let finalText = "";
        const base = state.text.trim();
        rec.onstart = () => { setMic(true); msg.textContent = L("Listening. Speak your job notes now."); };
        rec.onresult = (ev) => {
          let live = "";
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const r = ev.results[i];
            if (r.isFinal) finalText += (finalText ? " " : "") + r[0].transcript.trim(); else live += r[0].transcript;
          }
          if (finalText) { state.text = (base ? base + " " : "") + finalText; ta.value = state.text; }
          interim.textContent = live;
        };
        rec.onerror = (ev) => {
          const e = ev && ev.error;
          msg.textContent = e === "not-allowed" || e === "service-not-allowed" ? L("The microphone was not allowed. You can type your job notes below.")
            : e === "no-speech" ? L("Could not hear anything. Try again or type your job notes below.") : L("Speech input did not start. Type your job notes below.");
          state.msg = msg.textContent;
        };
        rec.onend = () => { setMic(false); interim.textContent = ""; if (msg.textContent === L("Listening. Speak your job notes now.")) msg.textContent = ""; rec = null; };
        rec.start();
      } catch (e) { msg.textContent = L("Speech input did not start. Type your job notes below."); setMic(false); }
    });

    // estimate pieces that update live
    const totalEl = h("strong", { id: "vq-total" }, money(total()));
    const preview = h("textarea", { id: "vq-preview", class: "vq-preview", rows: "9", readonly: true, "aria-label": L("Estimate preview") });
    const rows = h("ul", { class: "vq-rows", id: "vq-rows" });
    const refresh = () => { totalEl.textContent = money(total()); preview.value = state.items.length ? estimateText() : ""; };
    const paintRows = () => {
      rows.replaceChildren();
      if (!state.items.length) { rows.append(h("li", { class: "small muted", id: "vq-empty" }, L("No lines yet. Speak or type your job notes, or tap a quick start sample."))); refresh(); return; }
      state.items.forEach((it, i) => {
        const d = h("input", { type: "text", id: "vq-desc-" + i, value: it.desc, "aria-label": L("Description") + " " + (i + 1), placeholder: L("Description") });
        d.value = it.desc;
        d.addEventListener("input", () => { it.desc = d.value; refresh(); });
        const a = h("input", { type: "number", id: "vq-amt-" + i, inputmode: "decimal", min: "0", step: "0.01", "aria-label": L("Amount") + " " + (i + 1) });
        a.value = it.amount == null ? "" : String(it.amount);
        a.addEventListener("input", () => { it.amount = a.value === "" ? 0 : Math.max(0, Number(a.value) || 0); refresh(); });
        const rm = h("button", { type: "button", class: "link vq-remove", id: "vq-remove-" + i, "aria-label": L("Remove line {n}", { n: i + 1 }), onclick: () => { state.items.splice(i, 1); paintRows(); } }, L("Remove"));
        rows.append(h("li", { class: "vq-row", "data-row": String(i) }, d, h("span", { class: "vq-amt" }, h("span", { "aria-hidden": "true" }, "$"), a), rm));
      });
      refresh();
    };

    const build = h("button", { type: "button", class: "primary block", id: "vq-build" }, L("Make line items"));
    build.addEventListener("click", () => {
      state.text = ta.value;
      if (!state.text.trim()) { msg.textContent = L("Type or speak your job notes first."); if (!srOk) ta.focus(); return; }
      const p = parse(state.text);
      state.items = p.items.map((it) => ({ desc: it.desc, amount: it.amount }));
      if (p.title) { state.title = p.title; titleIn.value = p.title; }
      else if (state.titleFromSample) { state.title = ""; titleIn.value = ""; }
      state.titleFromSample = false;
      if (p.notes) { state.notes = p.notes; notesIn.value = p.notes; }
      state.upgrade = null; upgradeBox.replaceChildren();
      msg.textContent = ""; state.msg = "";
      paintRows();
    });

    const titleIn = h("input", { type: "text", id: "vq-title", autocomplete: "off" }); titleIn.value = state.title;
    titleIn.addEventListener("input", () => { state.title = titleIn.value; state.titleFromSample = false; refresh(); });
    const notesIn = h("textarea", { id: "vq-notes", rows: "2" }); notesIn.value = state.notes;
    notesIn.addEventListener("input", () => { state.notes = notesIn.value; refresh(); });

    const upgradeBox = h("div", { id: "vq-upgrade-box" });
    const paintUpgrade = () => {
      upgradeBox.replaceChildren();
      if (!state.upgrade) return;
      const u = state.upgrade;
      upgradeBox.append(h("div", { class: "vq-upgrade", id: "vq-upgrade" },
        h("span", { class: "small vq-upgrade-label" }, L("Suggested upgrade")),
        h("span", { class: "vq-upgrade-text", id: "vq-upgrade-text" }, u[0] + ": " + money(u[1])),
        h("button", { type: "button", id: "vq-upgrade-add", onclick: () => { state.items.push({ desc: u[0], amount: u[1] }); state.upgrade = null; paintUpgrade(); paintRows(); } }, L("Add upgrade"))));
    };

    const samples = h("div", { class: "vq-samples", id: "vq-samples" }, [["gutters", "Gutters"], ["heater", "Water heater"], ["plumbing", "Plumbing repair"], ["fence", "Fence or deck"]].map(([k, label]) =>
      h("button", { type: "button", class: "vq-sample", id: "vq-sample-" + k, onclick: () => {
        const s = SAMPLES[k][isEs() ? "es" : "en"];
        state.title = s.title; titleIn.value = s.title; state.titleFromSample = true;
        state.items = s.items.map(([desc, amount]) => ({ desc, amount }));
        state.upgrade = s.upgrade.slice(); state.notes = ""; notesIn.value = "";
        paintUpgrade(); paintRows();
      } }, L(label))));

    const addLine = h("button", { type: "button", id: "vq-add", onclick: () => { state.items.push({ desc: "", amount: 0 }); paintRows(); const el = document.getElementById("vq-desc-" + (state.items.length - 1)); if (el) el.focus(); } }, L("Add a line"));

    const needLines = () => { if (state.items.length) return false; toast(L("Add at least one line first.")); return true; };
    const copyBtn = h("button", { type: "button", class: "primary", id: "vq-copy", onclick: async () => {
      if (needLines()) return;
      const txt = estimateText();
      try { await navigator.clipboard.writeText(txt); toast(L("Estimate copied")); }
      catch (e) {
        try { preview.focus(); preview.select(); const ok = document.execCommand && document.execCommand("copy"); toast(ok ? L("Estimate copied") : L("Copy did not work. Press and hold the preview to copy it.")); }
        catch (e2) { toast(L("Copy did not work. Press and hold the preview to copy it.")); }
      }
    } }, L("Copy estimate"));
    const sms = h("a", { class: "btn vq-link-btn", id: "vq-sms", role: "button" }, L("Open SMS draft"));
    const mail = h("a", { class: "btn vq-link-btn", id: "vq-mail", role: "button" }, L("Open email draft"));
    const setLinks = () => {
      const txt = state.items.length ? estimateText() : "";
      sms.setAttribute("href", "sms:?body=" + encodeURIComponent(txt));
      mail.setAttribute("href", "mailto:?subject=" + encodeURIComponent(L("Estimate") + (state.title.trim() ? ": " + state.title.trim() : "")) + "&body=" + encodeURIComponent(txt));
    };
    [sms, mail].forEach((a) => a.addEventListener("click", (ev) => { if (needLines()) { ev.preventDefault(); return; } setLinks(); }));

    paintRows(); paintUpgrade(); setLinks();
    const origRefresh = refresh;
    const refreshAll = () => { origRefresh(); setLinks(); };

    show(back(),
      h("h1", { id: "vq-heading" }, L("Voice to Quote")),
      h("p", { class: "muted" }, L("Speak your job notes or type them, check the lines, and send a clean estimate to your customer.")),
      h("section", { class: "hh2-card", id: "vq-dictate" },
        h("div", { class: "vq-mic-wrap" }, mic), msg, interim,
        h("label", { for: "vq-text" }, L("Your job notes")), ta, build),
      h("section", { class: "hh2-card", id: "vq-quick" },
        h("h2", {}, L("Quick start")), h("p", { class: "small muted" }, L("Tap a sample to fill in a starting estimate, then change any line.")), samples),
      h("section", { class: "hh2-card", id: "vq-estimate" },
        h("h2", {}, L("Estimate")),
        h("label", { for: "vq-title" }, L("Customer or job name (optional)")), titleIn,
        h("h3", { class: "vq-h3" }, L("Line items")), rows, upgradeBox,
        h("div", { class: "vq-add-row" }, addLine),
        h("label", { for: "vq-notes" }, L("Notes for the customer (optional)")), notesIn,
        h("p", { class: "vq-total-row", id: "vq-total-row" }, h("span", {}, L("Total")), totalEl),
        h("p", { class: "small muted" }, L("Check every line and price before you send it. You set the final price.")),
        h("label", { for: "vq-preview" }, L("Estimate preview")), preview,
        h("div", { class: "vq-actions", id: "vq-actions" }, copyBtn, sms, mail)),
      bottomBar());
    // refresh total + preview + links whenever rows change
    const sec = document.getElementById("vq-estimate");
    if (sec) sec.addEventListener("input", () => refreshAll());
    sec && sec.addEventListener("click", () => setTimeout(refreshAll, 0));
  }

  function micSvg() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    Object.entries({ viewBox: "0 0 24 24", width: "26", height: "26", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }).forEach(([k, v]) => svg.setAttribute(k, v));
    [["rect", { x: "9", y: "3", width: "6", height: "11", rx: "3" }], ["path", { d: "M5 11a7 7 0 0 0 14 0" }], ["path", { d: "M12 18v3" }]].forEach(([tag, at]) => {
      const n = document.createElementNS(NS, tag); Object.entries(at).forEach(([k, v]) => n.setAttribute(k, v)); svg.appendChild(n);
    });
    return svg;
  }

  if (typeof window.addEventListener === "function") window.addEventListener("hashchange", () => { if (!/^#\/voice-quote/.test(location.hash)) stopListening(); });
  try { if (window.HH_I18N && window.HH_I18N.onChange) window.HH_I18N.onChange(() => stopListening()); } catch (e) {}

  if (typeof window.addEventListener === "function") window.addEventListener("hashchange", () => { if (!/^#\/voice-quote/.test(location.hash)) stopListening(); });
  try { if (window.HH_I18N && window.HH_I18N.onChange) window.HH_I18N.onChange(() => stopListening()); } catch (e) {}

  window.HHVoiceQuote = { view, parse, normalizeNumbers, estimateText, _state: state };
})();
