/* HandHop Safe Job: Public Quick-Lock Builder, Homeowner Confirmation (?d=), and Live Safety Status (?s=) */
(function () {
  "use strict";

  const SYNC_KEY = "hh_safe_signed_sync_v1";
  const JOBS_KEY = "hh_safe_jobs_v1";
  const HO_REPORTS_KEY = "hh_safe_ho_reports_v1";

  const PRESETS = {
    moving: {
      en: { scope: "Local residential move: load truck, transport to destination, unload to main rooms. Stairs, heavy safes, or extra stops require written addendum.", rate: "$135/hr (3 hr minimum) + $65 truck fee", aw: "Today 1:00 PM to 3:00 PM", pr: "pre_unload", rg: true, da: "$100" },
      es: { scope: "Mudanza residencial local: carga en camión, traslado al destino y descarga en habitaciones principales. Escaleras adicionales o paradas extra requieren adenda por escrito.", rate: "$135/hora (mínimo 3 horas) + $65 camión", aw: "Hoy de 1:00 PM a 3:00 PM", pr: "pre_unload", rg: true, da: "$100" }
    },
    repair: {
      en: { scope: "General home repair visit: inspect, complete agreed repair, test work, and clean up work area. Parts billed at receipt cost.", rate: "$225 flat labor + parts", aw: "Tomorrow 9:00 AM to 11:00 AM", pr: "on_completion", rg: false, da: "" },
      es: { scope: "Visita de reparación general: revisión, reparación acordada, prueba de funcionamiento y limpieza del área. Piezas según recibo.", rate: "$225 mano de obra fija + piezas", aw: "Mañana de 9:00 AM a 11:00 AM", pr: "on_completion", rg: false, da: "" }
    },
    yard: {
      en: { scope: "Yard cleanup and haul away: cut, bag, load debris into trailer, and haul to licensed local disposal site.", rate: "$280 flat including disposal", aw: "Today 2:00 PM to 4:00 PM", pr: "deposit_dispatch", rg: true, da: "$75" },
      es: { scope: "Limpieza de jardín y acarreo: corte, embolsado, carga de escombros y traslado a sitio autorizado.", rate: "$280 precio fijo con disposición", aw: "Hoy de 2:00 PM a 4:00 PM", pr: "deposit_dispatch", rg: true, da: "$75" }
    },
    emergency: {
      en: { scope: "Priority emergency service call: immediate dispatch, stabilize active issue, and review permanent repair options before extra work.", rate: "$195 dispatch + first hour", aw: "Immediate dispatch (within 60 min)", pr: "upfront_100", rg: true, da: "$195" },
      es: { scope: "Llamada de emergencia prioritaria: salida inmediata, estabilización del problema y revisión de opciones antes de trabajo extra.", rate: "$195 salida + primera hora", aw: "Salida inmediata (dentro de 60 min)", pr: "upfront_100", rg: true, da: "$195" }
    }
  };

  const COPY = {
    en: {
      builderTitle: "HandHop Safe Job: Lock Any Outside Lead in 30 Seconds",
      builderLead: "Run outside leads (social groups, texts, calls, or referrals) through HandHop Safe Job before rolling. Lock written scope, price, and explicit payment rules, and share live safety check-ins with family or dispatch.",
      pageTitle: "HandHop Safe Job Confirmation",
      pageLead: "Review the written scope, price, and explicit payment rule before work begins. Safety and clear terms protect both homeowners and local crews.",
      statusTitle: "HandHop Live Safety Status (Read-Only)",
      statusLead: "Read-only live safety card shared for peace of mind with a spouse, partner, family member, or crew dispatcher.",
      presetMoving: "Moving / multi-hour",
      presetRepair: "General repair",
      presetYard: "Yard / haul away",
      presetEmergency: "Emergency call",
      bHeading: "Quick-Lock Safe Job Builder (No Account Needed)",
      crewName: "Crew or business name",
      crewPhone: "Crew phone",
      custName: "Homeowner name",
      jobAddr: "Job street address",
      scopeLabel: "Written scope of work",
      rateLabel: "Rate or total price",
      windowLabel: "Arrival window",
      payRuleLabel: "Explicit payment rule",
      genLinksHeading: "Your Ready-to-Share HandHop Safe Job Links",
      hoLinkLabel: "1. Homeowner Confirmation and Sign Link",
      statusLinkLabel: "2. Read-Only Live Safety Status Link (for spouse, partner, or dispatcher)",
      copyBtn: "Copy link",
      smsBtn: "Send by SMS",
      openHoBtn: "Open Homeowner View",
      openStatusBtn: "Open Live Status Card",
      copiedLink: "Link copied.",
      badgeScope: "Written scope locked",
      badgePhotos: "Before and after photos",
      badgeCrew: "Verified crew",
      scopeHeading: "1. Locked Written Scope and Payment Rule",
      jobId: "Job ID",
      crew: "Verified Crew",
      homeowner: "Homeowner",
      address: "Job Address",
      window: "Arrival Window",
      rate: "Rate or Total",
      scope: "Written Scope of Work",
      payRule: "Explicit Payment Rule",
      ruleDeposit: "Deposit before dispatch",
      rulePreUnload: "Balance due before final unload",
      ruleCompletion: "Due on completion",
      ruleUpfront: "100% upfront prepayment",
      depositNote: "Deposit or card-on-file hold requested: ",
      stripeReady: "Online deposit hold checkout is ready to connect when enabled; your signed scope and payment rule lock immediately below.",
      tlTitle: "Visual Job Timeline",
      tlScope: "Scope Signed",
      tlPay: "Payment Terms Locked",
      tlArrived: "Crew Arrived Safely",
      tlPreUnload: "Pre-Unload Balance Requested",
      tlDone: "Completed / Left Safely",
      tlPending: "Pending",
      signHeading: "2. Review, Sign, and Accept",
      nameLabel: "Your full legal name",
      namePh: "Type your full name to sign",
      agreeLabel: "I have reviewed and accept the written scope, rate, and explicit payment rule shown above.",
      signBtn: "Sign and Accept Scope",
      errName: "Please enter your full name to sign.",
      errAgree: "Please check the box confirming you accept the scope and payment rule.",
      signedTitle: "Scope and Payment Rule Accepted",
      signedBy: "Signed by: ",
      signedAt: "Timestamp: ",
      receiptLabel: "Confirmation receipt code (share with your crew if needed):",
      copyReceipt: "Copy receipt code",
      textReceipt: "Text receipt to crew",
      copied: "Receipt code copied.",
      safetyHeading: "3. Live Safety Panel: Verified Crew Arrived",
      crewArrivedYes: "Verified Crew Arrived at ",
      crewArrivedWait: "Waiting for crew arrival check-in. When your crew taps Arrived Safely, their arrival status and before/after photos appear here.",
      crewIdLine: "Crew on site: ",
      lockedScopeLine: "Locked scope: ",
      photosNone: "Before and after job photos will appear here once uploaded by your crew.",
      shareStatusBtn: "Share Live Safety Status",
      shareStatusCopied: "Read-only Live Safety Status link copied.",
      reportBtn: "Report Safety Issue",
      reportHeading: "Homeowner Safety Report",
      call911: "If you or anyone at your home is in immediate danger, call 911 right now.",
      repCatLabel: "Issue category",
      repUnsafe: "Unsafe or intimidating behavior",
      repProperty: "Property safety or damage concern",
      repScope: "Unapproved scope or billing pressure",
      repOther: "Other safety concern",
      repNoteLabel: "What happened (factual details)",
      repNotePh: "Share time, what happened, and whether the crew is still on site.",
      submitRepBtn: "Create Timestamped Safety Report",
      repErr: "Please describe what happened so HandHop support can act quickly.",
      repSaved: "Safety report logged with timestamp.",
      copyRepBtn: "Copy report summary",
      emailRepBtn: "Email HandHop Safety Support",
      repCopied: "Safety report summary copied.",
      stArrived: "Arrived Safely",
      stExpected: "Expected Finish",
      stCheckout: "Safe Check-Out",
      stFrozen: "Stop-Work Freeze Logged",
      stActive: "Job In Progress",
      stPending: "Scheduled / Not Checked In Yet",
      stCompleted: "Checked Out Safely"
    },
    es: {
      builderTitle: "HandHop Trabajo Seguro: Fije cualquier trabajo externo en 30 segundos",
      builderLead: "Pase sus trabajos externos (grupos locales, mensajes, llamadas o recomendaciones) por HandHop Trabajo Seguro antes de salir. Fije el alcance por escrito, el precio y la regla de pago, y comparta su estado de seguridad en vivo.",
      pageTitle: "Confirmación de Trabajo Seguro HandHop",
      pageLead: "Revise el alcance por escrito, el precio y la regla de pago antes de que comience el trabajo. La seguridad y los términos claros protegen tanto a dueños de casa como a cuadrillas locales.",
      statusTitle: "Estado de Seguridad en Vivo HandHop (Solo lectura)",
      statusLead: "Tarjeta de seguridad en vivo de solo lectura para compartir con pareja, familiar o despachador de cuadrilla.",
      presetMoving: "Mudanza / varias horas",
      presetRepair: "Reparación general",
      presetYard: "Jardín / acarreo",
      presetEmergency: "Llamada de emergencia",
      bHeading: "Creador rápido de Trabajo Seguro (Sin necesidad de cuenta)",
      crewName: "Nombre de su cuadrilla o negocio",
      crewPhone: "Teléfono de la cuadrilla",
      custName: "Nombre del dueño de casa",
      jobAddr: "Dirección del trabajo",
      scopeLabel: "Alcance del trabajo por escrito",
      rateLabel: "Tarifa o precio total",
      windowLabel: "Horario de llegada",
      payRuleLabel: "Regla de pago explícita",
      genLinksHeading: "Sus enlaces de Trabajo Seguro HandHop listos para compartir",
      hoLinkLabel: "1. Enlace de confirmación y firma para el dueño de casa",
      statusLinkLabel: "2. Enlace de estado de seguridad en vivo (solo lectura para pareja o despachador)",
      copyBtn: "Copiar enlace",
      smsBtn: "Enviar por SMS",
      openHoBtn: "Abrir vista del dueño de casa",
      openStatusBtn: "Abrir tarjeta de estado en vivo",
      copiedLink: "Enlace copiado.",
      badgeScope: "Alcance por escrito fijado",
      badgePhotos: "Fotos de antes y después",
      badgeCrew: "Cuadrilla verificada",
      scopeHeading: "1. Alcance por escrito y regla de pago fijados",
      jobId: "ID del trabajo",
      crew: "Cuadrilla verificada",
      homeowner: "Dueño de casa",
      address: "Dirección del trabajo",
      window: "Horario de llegada",
      rate: "Tarifa o total",
      scope: "Alcance del trabajo por escrito",
      payRule: "Regla de pago explícita",
      ruleDeposit: "Depósito antes de salir",
      rulePreUnload: "Saldo pendiente antes de la descarga final",
      ruleCompletion: "Pago al terminar",
      ruleUpfront: "Prepago del 100% por adelantado",
      depositNote: "Depósito o retención con tarjeta solicitada: ",
      stripeReady: "El pago en línea de depósito está listo para activarse; su firma del alcance y regla de pago queda registrada de inmediato abajo.",
      tlTitle: "Línea de tiempo del trabajo",
      tlScope: "Alcance firmado",
      tlPay: "Regla de pago fijada",
      tlArrived: "Cuadrilla llegó con bien",
      tlPreUnload: "Saldo antes de descarga solicitado",
      tlDone: "Completado / Salió con bien",
      tlPending: "Pendiente",
      signHeading: "2. Revisar, firmar y aceptar",
      nameLabel: "Su nombre completo",
      namePh: "Escriba su nombre completo para firmar",
      agreeLabel: "He revisado y acepto el alcance por escrito, la tarifa y la regla de pago explícita mostrados arriba.",
      signBtn: "Firmar y aceptar alcance",
      errName: "Por favor escriba su nombre completo para firmar.",
      errAgree: "Por favor marque la casilla para confirmar que acepta el alcance y la regla de pago.",
      signedTitle: "Alcance y regla de pago aceptados",
      signedBy: "Firmado por: ",
      signedAt: "Fecha y hora: ",
      receiptLabel: "Código de recibo de confirmación (compártalo con su cuadrilla si es necesario):",
      copyReceipt: "Copiar código de recibo",
      textReceipt: "Enviar recibo por SMS a la cuadrilla",
      copied: "Código de recibo copiado.",
      safetyHeading: "3. Panel de seguridad en vivo: Llegada de cuadrilla verificada",
      crewArrivedYes: "Cuadrilla verificada llegó a las ",
      crewArrivedWait: "En espera del registro de llegada de la cuadrilla. Cuando su cuadrilla toque Llegué con bien, su estado y las fotos de antes y después aparecerán aquí.",
      crewIdLine: "Cuadrilla en el sitio: ",
      lockedScopeLine: "Alcance fijado: ",
      photosNone: "Las fotos de antes y después aparecerán aquí cuando su cuadrilla las suba.",
      shareStatusBtn: "Compartir estado de seguridad en vivo",
      shareStatusCopied: "Enlace de estado de seguridad en vivo copiado.",
      reportBtn: "Reportar problema de seguridad",
      reportHeading: "Reporte de seguridad del dueño de casa",
      call911: "Si usted o alguien en su hogar corre peligro inmediato, llame al 911 ahora mismo.",
      repCatLabel: "Categoría del problema",
      repUnsafe: "Conducta insegura o intimidante",
      repProperty: "Problema de seguridad o daño a la propiedad",
      repScope: "Presión de cobro o alcance no aprobado",
      repOther: "Otro problema de seguridad",
      repNoteLabel: "Qué ocurrió (detalles objetivos)",
      repNotePh: "Indique la hora, qué ocurrió y si la cuadrilla sigue en el domicilio.",
      submitRepBtn: "Crear reporte de seguridad con hora",
      repErr: "Por favor describa lo ocurrido para que el equipo de soporte de HandHop pueda actuar rápido.",
      repSaved: "Reporte de seguridad registrado con marca de tiempo.",
      copyRepBtn: "Copiar resumen del reporte",
      emailRepBtn: "Enviar correo a soporte de seguridad HandHop",
      repCopied: "Resumen del reporte copiado.",
      stArrived: "Llegada segura",
      stExpected: "Salida estimada",
      stCheckout: "Salida segura",
      stFrozen: "Congelación de evidencia registrada",
      stActive: "Trabajo en curso",
      stPending: "Programado / Sin registro de llegada aún",
      stCompleted: "Salió con bien"
    }
  };

  function getLang() {
    const htmlLang = (document.documentElement.getAttribute("lang") || "en").toLowerCase();
    return htmlLang.startsWith("es") ? "es" : "en";
  }
  function tr(k) {
    const l = getLang();
    return (COPY[l] && COPY[l][k]) || COPY.en[k] || k;
  }
  function ruleText(code) {
    if (code === "deposit_dispatch") return tr("ruleDeposit");
    if (code === "pre_unload") return tr("rulePreUnload");
    if (code === "upfront_100") return tr("ruleUpfront");
    return tr("ruleCompletion");
  }
  function fromBase64Url(str) {
    const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
    const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function toBase64Url(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function nowStamp() {
    const d = new Date();
    const et = d.toLocaleString("en-US", {
      timeZone: "America/New_York", year: "numeric", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit", hour12: true
    }) + " ET";
    return { iso: d.toISOString(), et };
  }
  function readLS(k, fb) {
    try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fb; }
    catch (e) { return fb; }
  }
  function writeLS(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function findLocalCrewJob(id) {
    const list = readLS(JOBS_KEY, []);
    return Array.isArray(list) ? (list.find((j) => j.id === id) || null) : null;
  }
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") node.className = v;
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
        else if (k === "checked" || k === "disabled") node[k] = !!v;
        else node.setAttribute(k, String(v));
      });
    }
    if (Array.isArray(children)) {
      children.forEach((c) => {
        if (c === null || c === undefined || c === false) return;
        node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      });
    } else if (typeof children === "string") {
      node.textContent = children;
    }
    return node;
  }
  function copyStr(text, cb) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(cb, () => { fallbackCopy(text); cb(); });
    } else {
      fallbackCopy(text);
      cb();
    }
  }
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  function renderTimeline(steps) {
    return el("ol", { class: "sj-timeline", id: "ho-timeline" }, steps.map((st) =>
      el("li", { class: "sj-step" + (st.done ? " is-done" : "") }, [
        el("span", { class: "sj-step-dot", "aria-hidden": "true" }),
        el("div", {}, [
          el("div", { class: "sj-step-title" }, st.title),
          el("div", { class: "sj-step-time" }, st.time || tr("tlPending"))
        ])
      ])
    ));
  }

  const qs = new URLSearchParams(window.location.search);
  const sParam = qs.get("s");
  const dParam = qs.get("d");

  let mode = "builder";
  let parsedJob = null;
  let parsedStatus = null;

  if (sParam) {
    try {
      const st = fromBase64Url(sParam);
      if (st && st.id) { mode = "status"; parsedStatus = st; }
    } catch (e) {}
  } else if (dParam) {
    try {
      const jb = fromBase64Url(dParam);
      if (jb && jb.id) { mode = "homeowner"; parsedJob = jb; }
    } catch (e) {}
  }

  // Quick-Lock Builder state (for bare /safe-job/)
  const builderState = {
    preset: "moving",
    id: "SJ-2026-" + Math.random().toString(36).slice(2, 6).toUpperCase(),
    cn: "Local HandHop Crew",
    cp: "(502) 555-0148",
    hn: "",
    ad: "",
    sc: PRESETS.moving.en.scope,
    rt: PRESETS.moving.en.rate,
    aw: PRESETS.moving.en.aw,
    pr: PRESETS.moving.en.pr,
    rg: true,
    da: "$100"
  };
  let builderCopyNotice = "";

  // Homeowner view state
  let signerName = parsedJob ? (parsedJob.hn || "") : "";
  let agreed = false;
  let signErr = "";
  let copyNotice = "";
  let statusShareNotice = "";
  let showReport = false;
  let repCat = "unsafe";
  let repNote = "";
  let repErr = "";
  let savedReport = null;
  let repCopyNotice = "";

  function getSigned(id) {
    const map = readLS(SYNC_KEY, {});
    return (map && map[id]) || null;
  }

  function renderBuilder(root, titleEl, leadEl) {
    if (titleEl) titleEl.textContent = tr("builderTitle");
    if (leadEl) leadEl.textContent = tr("builderLead");

    const dEncoded = toBase64Url({
      v: 1, id: builderState.id, cn: builderState.cn, cp: builderState.cp,
      hn: builderState.hn, ad: builderState.ad, sc: builderState.sc,
      rt: builderState.rt, aw: builderState.aw, pr: builderState.pr,
      rg: builderState.rg, da: builderState.da, ar: "", pc: 0
    });
    const sEncoded = toBase64Url({
      v: 1, id: builderState.id, cn: builderState.cn, hn: builderState.hn,
      ad: builderState.ad, aw: builderState.aw, ar: "", ef: "", lf: "", sg: "", pu: "", fr: ""
    });
    const hoFull = "https://handhop.klcautomation.net/safe-job/?d=" + encodeURIComponent(dEncoded);
    const hoLocal = "/safe-job/?d=" + encodeURIComponent(dEncoded);
    const stFull = "https://handhop.klcautomation.net/safe-job/?s=" + encodeURIComponent(sEncoded);
    const stLocal = "/safe-job/?s=" + encodeURIComponent(sEncoded);

    const card = el("section", { class: "sj-card", id: "ql-builder-card" }, [
      el("h2", {}, tr("bHeading")),
      el("div", { class: "sj-badges", id: "ho-badges" }, [
        el("span", { class: "sj-badge" }, tr("badgeScope")),
        el("span", { class: "sj-badge" }, tr("badgePhotos")),
        el("span", { class: "sj-badge" }, tr("badgeCrew"))
      ]),
      el("div", { class: "sj-presets" }, [
        ["moving", tr("presetMoving")],
        ["repair", tr("presetRepair")],
        ["yard", tr("presetYard")],
        ["emergency", tr("presetEmergency")]
      ].map(([k, lbl]) => el("button", {
        type: "button",
        class: "sj-preset-btn" + (builderState.preset === k ? " is-active" : ""),
        onclick: () => {
          const p = PRESETS[k][getLang()] || PRESETS[k].en;
          builderState.preset = k;
          builderState.sc = p.scope;
          builderState.rt = p.rate;
          builderState.aw = p.aw;
          builderState.pr = p.pr;
          builderState.rg = p.rg;
          builderState.da = p.da;
          render();
        }
      }, lbl))),
      el("div", { class: "sj-grid-2" }, [
        el("div", { class: "sj-field" }, [
          el("label", { for: "ql-cn" }, tr("crewName")),
          el("input", { id: "ql-cn", type: "text", value: builderState.cn, oninput: (e) => { builderState.cn = e.target.value; } })
        ]),
        el("div", { class: "sj-field" }, [
          el("label", { for: "ql-cp" }, tr("crewPhone")),
          el("input", { id: "ql-cp", type: "text", value: builderState.cp, oninput: (e) => { builderState.cp = e.target.value; } })
        ]),
        el("div", { class: "sj-field" }, [
          el("label", { for: "ql-hn" }, tr("custName")),
          el("input", { id: "ql-hn", type: "text", value: builderState.hn, oninput: (e) => { builderState.hn = e.target.value; } })
        ]),
        el("div", { class: "sj-field" }, [
          el("label", { for: "ql-aw" }, tr("windowLabel")),
          el("input", { id: "ql-aw", type: "text", value: builderState.aw, oninput: (e) => { builderState.aw = e.target.value; } })
        ])
      ]),
      el("div", { class: "sj-field" }, [
        el("label", { for: "ql-ad" }, tr("jobAddr")),
        el("input", { id: "ql-ad", type: "text", value: builderState.ad, oninput: (e) => { builderState.ad = e.target.value; } })
      ]),
      el("div", { class: "sj-field" }, [
        el("label", { for: "ql-sc" }, tr("scopeLabel")),
        el("textarea", { id: "ql-sc", oninput: (e) => { builderState.sc = e.target.value; } }, builderState.sc)
      ]),
      el("div", { class: "sj-grid-2" }, [
        el("div", { class: "sj-field" }, [
          el("label", { for: "ql-rt" }, tr("rateLabel")),
          el("input", { id: "ql-rt", type: "text", value: builderState.rt, oninput: (e) => { builderState.rt = e.target.value; } })
        ]),
        el("div", { class: "sj-field" }, [
          el("label", { for: "ql-pr" }, tr("payRuleLabel")),
          el("select", { id: "ql-pr", onchange: (e) => { builderState.pr = e.target.value; render(); } }, [
            el("option", { value: "deposit_dispatch", selected: builderState.pr === "deposit_dispatch" }, tr("ruleDeposit")),
            el("option", { value: "pre_unload", selected: builderState.pr === "pre_unload" }, tr("rulePreUnload")),
            el("option", { value: "on_completion", selected: builderState.pr === "on_completion" }, tr("ruleCompletion")),
            el("option", { value: "upfront_100", selected: builderState.pr === "upfront_100" }, tr("ruleUpfront"))
          ])
        ])
      ])
    ]);

    const linksCard = el("section", { class: "sj-card", id: "ql-links-card" }, [
      el("h2", {}, tr("genLinksHeading")),
      el("strong", {}, tr("hoLinkLabel")),
      el("div", { class: "sj-link-box", id: "ql-ho-url" }, hoFull),
      el("div", { class: "sj-actions" }, [
        el("button", { type: "button", class: "sj-btn sj-btn-primary", id: "ql-copy-ho", onclick: () => copyStr(hoFull, () => { builderCopyNotice = tr("copiedLink"); render(); }) }, tr("copyBtn")),
        el("a", { class: "sj-btn", href: "sms:?body=" + encodeURIComponent(hoFull) }, tr("smsBtn")),
        el("a", { class: "sj-btn", id: "ql-open-ho", href: hoLocal }, tr("openHoBtn"))
      ]),
      el("strong", {}, tr("statusLinkLabel")),
      el("div", { class: "sj-link-box", id: "ql-status-url" }, stFull),
      el("div", { class: "sj-actions" }, [
        el("button", { type: "button", class: "sj-btn", id: "ql-copy-st", onclick: () => copyStr(stFull, () => { builderCopyNotice = tr("copiedLink"); render(); }) }, tr("copyBtn")),
        el("a", { class: "sj-btn", id: "ql-open-st", href: stLocal }, tr("openStatusBtn"))
      ]),
      builderCopyNotice ? el("div", { class: "sj-status-msg" }, builderCopyNotice) : null
    ]);

    root.appendChild(card);
    root.appendChild(linksCard);
  }

  function renderStatusView(root, titleEl, leadEl, st) {
    if (titleEl) titleEl.textContent = tr("statusTitle");
    if (leadEl) leadEl.textContent = tr("statusLead");

    const overall = st.fr ? tr("stFrozen") : st.lf ? tr("stCompleted") : st.ar ? tr("stActive") : tr("stPending");
    const steps = [
      { title: tr("tlScope"), time: st.sg || "", done: !!st.sg },
      { title: tr("tlArrived"), time: st.ar || "", done: !!st.ar },
      { title: tr("tlPreUnload"), time: st.pu || "", done: !!st.pu },
      { title: tr("tlDone"), time: st.lf || "", done: !!st.lf }
    ];

    const card = el("section", { class: "sj-card", id: "live-status-card" }, [
      el("div", { class: "sj-status-banner", id: "live-status-banner" }, overall),
      el("div", { class: "sj-dl" }, [
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("jobId")), el("div", { class: "sj-dl-val" }, st.id || "-")]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("crew")), el("div", { class: "sj-dl-val" }, st.cn || "-")]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("homeowner")), el("div", { class: "sj-dl-val" }, st.hn || "-")]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("window")), el("div", { class: "sj-dl-val" }, st.aw || "-")]),
        el("div", { class: "sj-dl-item is-wide" }, [el("span", { class: "sj-dl-label" }, tr("address")), el("div", { class: "sj-dl-val" }, st.ad || "-")]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("stArrived")), el("div", { class: "sj-dl-val" }, st.ar || tr("tlPending"))]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("stExpected")), el("div", { class: "sj-dl-val" }, st.ef || tr("tlPending"))]),
        el("div", { class: "sj-dl-item is-wide" }, [el("span", { class: "sj-dl-label" }, tr("stCheckout")), el("div", { class: "sj-dl-val" }, st.lf || tr("tlPending"))])
      ]),
      el("h2", {}, tr("tlTitle")),
      renderTimeline(steps),
      el("div", { class: "sj-911" }, tr("call911"))
    ]);
    root.appendChild(card);
  }

  function renderHomeownerView(root, titleEl, leadEl, job) {
    if (titleEl) titleEl.textContent = tr("pageTitle");
    if (leadEl) leadEl.textContent = tr("pageLead");

    const signed = getSigned(job.id);
    const localCrew = findLocalCrewJob(job.id);
    const arrivedAt = (localCrew && localCrew.checkIn && localCrew.checkIn.arrivedAt) || job.ar || "";
    const leftAt = (localCrew && localCrew.checkIn && localCrew.checkIn.leftAt) || "";
    const preUnloadAt = (localCrew && localCrew.preUnloadLogs && localCrew.preUnloadLogs[0] && localCrew.preUnloadLogs[0].atEt) || "";
    const photos = (localCrew && Array.isArray(localCrew.photos)) ? localCrew.photos.filter((p) => p.kind === "before" || p.kind === "after") : [];

    const liveStatusEncoded = toBase64Url({
      v: 1, id: job.id, cn: job.cn || "", hn: job.hn || "", ad: job.ad || "",
      aw: job.aw || "", ar: arrivedAt, ef: "", lf: leftAt,
      sg: signed ? signed.signedAtLocal : "", pu: preUnloadAt, fr: (localCrew && localCrew.frozen) ? localCrew.frozen.atEt : ""
    });
    const liveStatusFull = "https://handhop.klcautomation.net/safe-job/?s=" + encodeURIComponent(liveStatusEncoded);
    const liveStatusLocal = "/safe-job/?s=" + encodeURIComponent(liveStatusEncoded);

    const steps = [
      { title: tr("tlScope"), time: signed ? signed.signedAtLocal : "", done: !!signed },
      { title: tr("tlPay"), time: signed ? (ruleText(job.pr) + " | " + signed.signedAtLocal) : ruleText(job.pr), done: !!signed },
      { title: tr("tlArrived"), time: arrivedAt, done: !!arrivedAt },
      { title: tr("tlPreUnload"), time: preUnloadAt, done: !!preUnloadAt },
      { title: tr("tlDone"), time: leftAt, done: !!leftAt }
    ];

    const badges = el("div", { class: "sj-badges", id: "ho-badges" }, [
      el("span", { class: "sj-badge" }, tr("badgeScope")),
      el("span", { class: "sj-badge" }, tr("badgePhotos")),
      el("span", { class: "sj-badge" }, tr("badgeCrew"))
    ]);

    const card1 = el("section", { class: "sj-card", id: "ho-scope-card" }, [
      el("h2", {}, tr("scopeHeading")),
      badges,
      el("div", { class: "sj-dl" }, [
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("jobId")), el("div", { class: "sj-dl-val" }, job.id)]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("crew")), el("div", { class: "sj-dl-val" }, [job.cn, job.cp].filter(Boolean).join(" | ") || "-")]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("homeowner")), el("div", { class: "sj-dl-val" }, job.hn || "-")]),
        el("div", { class: "sj-dl-item" }, [el("span", { class: "sj-dl-label" }, tr("window")), el("div", { class: "sj-dl-val" }, job.aw || "-")]),
        el("div", { class: "sj-dl-item is-wide" }, [el("span", { class: "sj-dl-label" }, tr("address")), el("div", { class: "sj-dl-val" }, job.ad || "-")]),
        el("div", { class: "sj-dl-item is-wide" }, [el("span", { class: "sj-dl-label" }, tr("scope")), el("div", { class: "sj-dl-val" }, job.sc || "-")]),
        el("div", { class: "sj-dl-item is-wide" }, [el("span", { class: "sj-dl-label" }, tr("rate")), el("div", { class: "sj-dl-val" }, job.rt || "-")])
      ]),
      el("div", { class: "sj-rule-box" }, [
        el("strong", {}, tr("payRule") + ": " + ruleText(job.pr)),
        job.rg ? el("div", {}, tr("depositNote") + (job.da || "Yes") + ". " + tr("stripeReady")) : null
      ]),
      el("h3", {}, tr("tlTitle")),
      renderTimeline(steps)
    ]);

    const card2Children = [el("h2", {}, tr("signHeading"))];
    if (signed) {
      const smsText = "HandHop Safe Job " + job.id + " signed by " + signed.signedBy + " (" + signed.signedAtLocal + "). Receipt: " + signed.receiptCode;
      card2Children.push(
        el("div", { class: "sj-confirm-box", id: "ho-signed-confirm" }, [
          el("strong", {}, tr("signedTitle")),
          el("div", {}, tr("signedBy") + signed.signedBy),
          el("div", {}, tr("signedAt") + signed.signedAtLocal + " (" + signed.signedAt + ")"),
          el("div", {}, tr("receiptLabel")),
          el("div", { class: "sj-code", id: "ho-receipt-code" }, signed.receiptCode),
          el("div", { class: "sj-actions" }, [
            el("button", { type: "button", class: "sj-btn sj-btn-primary", id: "ho-copy-receipt", onclick: () => copyStr(signed.receiptCode, () => { copyNotice = tr("copied"); render(); }) }, tr("copyReceipt")),
            job.cp ? el("a", { class: "sj-btn", href: "sms:" + encodeURIComponent(job.cp) + "?body=" + encodeURIComponent(smsText) }, tr("textReceipt")) : null
          ]),
          copyNotice ? el("div", { class: "sj-status-msg" }, copyNotice) : null
        ])
      );
    } else {
      card2Children.push(
        el("div", { class: "sj-field" }, [
          el("label", { for: "ho-signer-name" }, tr("nameLabel")),
          el("input", { id: "ho-signer-name", type: "text", value: signerName, placeholder: tr("namePh"), oninput: (e) => { signerName = e.target.value; } })
        ]),
        el("label", { class: "sj-check-row" }, [
          el("input", { id: "ho-agree-check", type: "checkbox", checked: agreed, onchange: (e) => { agreed = e.target.checked; } }),
          el("span", {}, tr("agreeLabel"))
        ]),
        signErr ? el("div", { class: "sj-err-msg", role: "alert" }, signErr) : null,
        el("div", { class: "sj-actions" }, [
          el("button", {
            type: "button",
            class: "sj-btn sj-btn-primary",
            id: "ho-sign-btn",
            onclick: () => {
              const nm = String(signerName || "").trim();
              if (nm.length < 2) { signErr = tr("errName"); render(); return; }
              if (!agreed) { signErr = tr("errAgree"); render(); return; }
              signErr = "";
              const st = nowStamp();
              const receiptCode = "SJ-OK-" + toBase64Url({ j: job.id, n: nm, t: st.iso, l: st.et });
              const map = readLS(SYNC_KEY, {});
              map[job.id] = { signedBy: nm, signedAt: st.iso, signedAtLocal: st.et, acceptedPaymentRule: true, receiptCode };
              writeLS(SYNC_KEY, map);
              render();
            }
          }, tr("signBtn"))
        ])
      );
    }
    const card2 = el("section", { class: "sj-card", id: "ho-sign-card" }, card2Children);

    const photoBlock = photos.length
      ? el("div", { class: "sj-photo-grid" }, photos.map((p) =>
          el("div", { class: "sj-photo-card" }, [
            el("img", { src: p.dataUrl, alt: p.kind }),
            el("div", {}, (p.kind === "before" ? "Before" : "After") + " | " + p.atEt)
          ])
        ))
      : el("p", { class: "small" }, tr("photosNone"));

    const reportChildren = [];
    if (showReport) {
      reportChildren.push(
        el("div", { class: "sj-card", id: "ho-report-panel" }, [
          el("h3", {}, tr("reportHeading")),
          el("div", { class: "sj-911" }, tr("call911")),
          el("div", { class: "sj-field" }, [
            el("label", { for: "ho-rep-cat" }, tr("repCatLabel")),
            el("select", { id: "ho-rep-cat", onchange: (e) => { repCat = e.target.value; } }, [
              el("option", { value: "unsafe", selected: repCat === "unsafe" }, tr("repUnsafe")),
              el("option", { value: "property", selected: repCat === "property" }, tr("repProperty")),
              el("option", { value: "scope", selected: repCat === "scope" }, tr("repScope")),
              el("option", { value: "other", selected: repCat === "other" }, tr("repOther"))
            ])
          ]),
          el("div", { class: "sj-field" }, [
            el("label", { for: "ho-rep-note" }, tr("repNoteLabel")),
            el("textarea", { id: "ho-rep-note", placeholder: tr("repNotePh"), oninput: (e) => { repNote = e.target.value; } }, repNote)
          ]),
          repErr ? el("div", { class: "sj-err-msg", role: "alert" }, repErr) : null,
          el("div", { class: "sj-actions" }, [
            el("button", {
              type: "button",
              class: "sj-btn sj-btn-warn",
              id: "ho-rep-submit",
              onclick: () => {
                const txt = String(repNote || "").trim();
                if (!txt) { repErr = tr("repErr"); render(); return; }
                repErr = "";
                const st = nowStamp();
                savedReport = { id: "HSR-" + Date.now(), jobId: job.id, crewName: job.cn || "", address: job.ad || "", category: repCat, note: txt, atEt: st.et, atIso: st.iso };
                const existing = readLS(HO_REPORTS_KEY, []);
                existing.unshift(savedReport);
                writeLS(HO_REPORTS_KEY, existing);
                render();
              }
            }, tr("submitRepBtn"))
          ]),
          savedReport ? el("div", { class: "sj-confirm-box", id: "ho-rep-confirm" }, [
            el("strong", {}, tr("repSaved")),
            el("div", {}, savedReport.id + " | " + savedReport.atEt),
            el("div", { class: "sj-actions" }, [
              el("button", { type: "button", class: "sj-btn", id: "ho-rep-copy", onclick: () => {
                const summary = "HandHop Safety Report " + savedReport.id + " | Job " + savedReport.jobId + " | Crew: " + savedReport.crewName + " | Address: " + savedReport.address + " | Category: " + savedReport.category + " | Time: " + savedReport.atEt + " | Details: " + savedReport.note;
                copyStr(summary, () => { repCopyNotice = tr("repCopied"); render(); });
              } }, tr("copyRepBtn")),
              el("a", { class: "sj-btn sj-btn-primary", href: "mailto:support@handhop.klcautomation.net?subject=" + encodeURIComponent("HandHop Safety Report " + savedReport.jobId) + "&body=" + encodeURIComponent("Report ID: " + savedReport.id + "\nJob ID: " + savedReport.jobId + "\nCrew: " + savedReport.crewName + "\nAddress: " + savedReport.address + "\nCategory: " + savedReport.category + "\nTime: " + savedReport.atEt + "\nDetails: " + savedReport.note) }, tr("emailRepBtn"))
            ]),
            repCopyNotice ? el("div", { class: "sj-status-msg" }, repCopyNotice) : null
          ]) : null
        ])
      );
    }

    const card3 = el("section", { class: "sj-card", id: "ho-safety-card" }, [
      el("h2", {}, tr("safetyHeading")),
      el("p", {}, arrivedAt ? tr("crewArrivedYes") + arrivedAt : tr("crewArrivedWait")),
      el("p", {}, tr("crewIdLine") + (job.cn || "-")),
      el("p", {}, tr("lockedScopeLine") + (job.sc || "-")),
      photoBlock,
      el("div", { class: "sj-actions" }, [
        el("button", { type: "button", class: "sj-btn sj-btn-primary", id: "ho-share-status-btn", onclick: () => copyStr(liveStatusFull, () => { statusShareNotice = tr("shareStatusCopied"); render(); }) }, tr("shareStatusBtn")),
        el("a", { class: "sj-btn", id: "ho-open-status-btn", href: liveStatusLocal, target: "_blank", rel: "noopener" }, tr("openStatusBtn")),
        el("button", { type: "button", class: "sj-btn sj-btn-warn", id: "ho-report-toggle", onclick: () => { showReport = !showReport; render(); } }, tr("reportBtn"))
      ]),
      statusShareNotice ? el("div", { class: "sj-status-msg" }, statusShareNotice) : null
    ].concat(reportChildren));

    root.appendChild(card1);
    root.appendChild(card2);
    root.appendChild(card3);
  }

  function render() {
    const titleEl = document.getElementById("ho-title");
    const leadEl = document.getElementById("ho-lead");
    const root = document.getElementById("ho-root");
    if (!root) return;
    root.textContent = "";
    if (mode === "status" && parsedStatus) return renderStatusView(root, titleEl, leadEl, parsedStatus);
    if (mode === "homeowner" && parsedJob) return renderHomeownerView(root, titleEl, leadEl, parsedJob);
    return renderBuilder(root, titleEl, leadEl);
  }

  document.addEventListener("DOMContentLoaded", function () {
    render();
    document.querySelectorAll("[data-hh-lang]").forEach(function (btn) {
      btn.addEventListener("click", function () { setTimeout(render, 30); });
    });
  });
})();
