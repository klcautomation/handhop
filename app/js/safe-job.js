/* HandHop Crew: Safe Job (Trabajo Seguro) Phase 1.
   Outside lead shield, two-way live safety check-in, objective trust badges,
   private Do-Not-Book + platform review queue, pre-unload balance trigger, and printable job evidence pack. */
(function () {
  "use strict";

  const KEYS = {
    jobs: "hh_safe_jobs_v1",
    dnb: "hh_safe_dnb_v1",
    queue: "hh_safe_queue_v1",
    contact: "hh_safe_contact_v1",
    signedSync: "hh_safe_signed_sync_v1"
  };

  const A = () => window.HHAppAPI;
  const isEs = () => {
    try { return !!(window.HH_I18N && window.HH_I18N.getLang && window.HH_I18N.getLang() === "es"); }
    catch (e) { return false; }
  };

  const COPY = {
    en: {
      title: "Safe Job",
      subtitle: "Protect your crew and every homeowner on outside leads (social groups, texts, calls, or referrals) before you roll.",
      jobSwitchLabel: "Active Safe Job",
      newJobBtn: "Start fresh Safe Job",
      markDoneBtn: "Mark job completed",
      completedTag: "Completed",
      p1Title: "1. Outside Lead Shield and Safe Job Link",
      p1Lead: "Lock the written scope, price, and payment rule in under 30 seconds before driving out.",
      presetsLabel: "Quick job presets",
      presetMoving: "Moving / multi-hour",
      presetRepair: "General repair",
      presetYard: "Yard / haul away",
      presetEmergency: "Emergency call",
      jobIdLabel: "Job ID",
      crewNameLabel: "Your crew or business name",
      crewPhoneLabel: "Crew phone",
      custNameLabel: "Customer full name",
      custPhoneLabel: "Customer phone",
      custEmailLabel: "Customer email (optional)",
      addrLabel: "Job street address",
      scopeLabel: "Written scope of work",
      scopePh: "Describe exactly what is included, floors/stairs, heavy items, or limits.",
      rateLabel: "Rate or total price",
      ratePh: "Example: $375 flat or $125/hr (3 hr minimum)",
      windowLabel: "Arrival window",
      windowPh: "Example: Today 1:00 PM to 3:00 PM",
      payRuleLabel: "Explicit payment rule",
      ruleDeposit: "Deposit before dispatch",
      rulePreUnload: "Balance due before final unload",
      ruleCompletion: "Due on completion",
      ruleUpfront: "100% upfront prepayment",
      gateToggle: "Require deposit or card-on-file hold before dispatch",
      depositAmtLabel: "Deposit or hold amount",
      depositAmtPh: "Example: $75",
      stripeStatus: "Deposit and card-on-file hold gate is ready to connect to live Stripe Checkout once the live key is enabled. Signed written scope and payment-rule lock are active right now.",
      dnbBannerTitle: "Private Do-Not-Book Match Found",
      dnbBannerLead: "Stop and review before rolling. This customer matches an entry on your private Do-Not-Book list:",
      linkHeading: "Shareable HandHop Safe Job Link",
      copyLinkBtn: "Copy link",
      smsLinkBtn: "Send by SMS",
      emailLinkBtn: "Send by email",
      openHoBtn: "Open homeowner view",
      linkCopied: "Safe Job link copied.",
      receiptLabel: "Homeowner signed receipt code (paste if signed on their phone)",
      receiptPh: "Paste SJ-OK-... code here",
      importReceiptBtn: "Verify receipt",
      receiptImported: "Homeowner signature recorded.",
      receiptBad: "Could not read that receipt code. Check the full code from the homeowner.",
      signedStatusOk: "Scope and payment rule signed by ",
      signedStatusAt: " on ",
      signedStatusPending: "Waiting for homeowner signature on scope and payment rule.",
      badgesTitle: "Objective Customer Record",
      badgePhoneOk: "Phone verified",
      badgePhoneNo: "Phone unverified",
      badgeScopeOk: "Scope signed",
      badgeScopeNo: "Scope pending",
      badgePayOk: "Payment rule accepted",
      badgePayNo: "Payment rule pending",
      badgeCompleted: "Completed jobs: ",
      badgeDisputesZero: "0 payment disputes",
      badgeDisputesSome: "Private flags on record: ",
      p2Title: "2. Live Safety Check-In and Discreet Escalation",
      p2Lead: "Track arrival, set a check-out timer, attach before/after photos, and alert your trusted contact in one tap if a site turns unsafe.",
      emgHeading: "Trusted Emergency Contact (saved on this device)",
      emgNameLabel: "Contact name (spouse, partner, or crew lead)",
      emgPhoneLabel: "Contact phone",
      emgSaved: "Trusted emergency contact saved.",
      saveEmgBtn: "Save contact",
      arrivedBtn: "Arrived Safely",
      leftBtn: "Left Safely",
      timerLabel: "Check-out timer",
      timerMin: " min",
      timerNotStarted: "Tap Arrived Safely when you reach the job site.",
      timerActive: "Checked in at ",
      timerEnds: ". Timer remaining: ",
      timerOverdue: "Check-out timer expired. Confirm you are safe or tap Left Safely now.",
      timerLeft: "Checked out safely at ",
      gpsRecorded: "GPS recorded: ",
      gpsFallback: "GPS unavailable or declined; timestamp logged cleanly.",
      photosHeading: "Before and After Photos (EXIF and GPS stripped on device)",
      addBeforeBtn: "Add Before Photo",
      addAfterBtn: "Add After Photo",
      photoBefore: "Before",
      photoAfter: "After",
      photoIncident: "Incident",
      removeBtn: "Remove",
      photoErr: "Could not process that image. Please try another photo.",
      discreetBtn: "Unsafe / Leaving Now",
      discreetHeading: "Discreet Safety Escalation",
      call911Note: "If you are in immediate physical danger, leave the property right now and call 911.",
      incNoteLabel: "Quick factual note (what happened)",
      incNotePh: "Example: Homeowner became hostile and refused agreed payment terms. Leaving site now.",
      voiceBtn: "Speak note",
      voiceListening: "Listening...",
      voiceUnsupported: "Voice input is not supported on this browser; type a brief note instead.",
      addIncPhotoBtn: "Optional incident photo",
      logIncBtn: "Log Incident and Prepare Alert",
      incLogged: "Incident logged with timestamp.",
      smsEmgBtn: "Text Emergency Contact (SMS)",
      callEmgBtn: "Call Emergency Contact",
      noEmgWarn: "Add a Trusted Emergency Contact above to enable one-tap SMS or call.",
      p4Title: "3. Safety / Non-Payment Flag, Do-Not-Book, and Platform Queue",
      p4Lead: "Flag verified issues factually. Flags immediately protect your private Do-Not-Book list and queue the case for HandHop platform review.",
      flagCatLabel: "Objective issue category",
      flagPay: "Payment refusal or runaround",
      flagHostile: "Hostile or unsafe behavior",
      flagBait: "Bait and switch scope",
      flagRecLabel: "Requested platform enforcement",
      flagRecPrepay: "100% upfront prepayment rule",
      flagRecBan: "Account ban review",
      flagNoteLabel: "Factual summary",
      flagNotePh: "State observable facts, times, and agreed scope details.",
      flagBtn: "Flag and Add to Do-Not-Book",
      flagSaved: "Added to private Do-Not-Book list and Platform Review Queue.",
      flagNeedInfo: "Enter at least a customer phone, email, or street address before flagging.",
      dnbTitle: "Private Do-Not-Book List",
      dnbEmpty: "No entries on your private Do-Not-Book list yet.",
      queueTitle: "HandHop Platform Review Queue",
      queueEmpty: "No cases queued for platform review.",
      queueStatus: "Pending platform review",
      termsNotice: "Draft Terms Notice (For licensed attorney review before live enforcement): Verified non-payment, chargeback abuse, or safety violations documented through HandHop Safe Job may result in account suspension or a mandatory 100% upfront prepayment rule on future bookings.",
      p5Title: "4. Pre-Unload Balance Trigger and Printable Job Evidence Pack",
      p5Lead: "Request payment before the final unload on moving or multi-hour jobs, and export a clean printable evidence packet for dispute protection.",
      preUnloadBtn: "Send Pre-Unload Balance Request",
      preUnloadLogged: "Pre-unload balance request logged with timestamp.",
      copyMsgBtn: "Copy message",
      smsMsgBtn: "Send by SMS",
      emailMsgBtn: "Send by email",
      msgCopied: "Message copied.",
      printPackBtn: "Print / Save Job Evidence Pack",
      printReady: "Opening printable Job Evidence Pack.",
      smsInvitePrefix: "Please review and sign our written scope and payment rule on HandHop Safe Job before arrival: ",
      emailInviteSubject: "HandHop Safe Job scope and payment terms: ",
      preUnloadSubject: "Pre-unload balance request for Job ",
      emgAlertPrefix: "SAFETY ALERT from HandHop crew. Leaving job site now.",
      tlTitle: "Visual Job Timeline",
      tlScope: "Scope Signed",
      tlPay: "Payment Terms Locked",
      tlArrived: "Crew Arrived Safely",
      tlPreUnload: "Pre-Unload Balance Requested",
      tlDone: "Completed / Left Safely",
      tlPending: "Pending",
      shareStatusHeading: "One-Tap Live Safety Status Link (for spouse, partner, or dispatcher)",
      copyStatusBtn: "Share Live Safety Status",
      smsStatusBtn: "Text Live Status (SMS)",
      openStatusBtn: "Open Status Card",
      statusCopied: "Live safety status link copied.",
      statusSmsPrefix: "Live HandHop Safe Job status (read-only): ",
      stopWorkBtn: "Unsafe / Payment Refusal (Stop-Work Freeze)",
      stopWorkTitle: "Stop-Work / Walk-Away Protection Active (Evidence Pack Frozen)",
      stopWorkLead: "This Safe Job record is now frozen read-only with exact timestamps, added to your private Do-Not-Book list, and queued for HandHop platform review.",
      stopWorkSaved: "Evidence Pack frozen, customer added to Do-Not-Book, and Platform Review Queue updated.",
      disputeTitle: "Factual Dispute Summary (ready to print or save)",
      copyDisputeBtn: "Copy dispute summary",
      disputeCopied: "Dispute summary copied."
    },
    es: {
      title: "Trabajo Seguro",
      subtitle: "Proteja a su cuadrilla y a cada dueño de casa en trabajos externos (grupos locales, mensajes, llamadas o recomendaciones) antes de salir.",
      jobSwitchLabel: "Trabajo Seguro activo",
      newJobBtn: "Iniciar otro Trabajo Seguro",
      markDoneBtn: "Marcar trabajo completado",
      completedTag: "Completado",
      p1Title: "1. Escudo para trabajos externos y Enlace de Trabajo Seguro",
      p1Lead: "Fije el alcance por escrito, el precio y la regla de pago en menos de 30 segundos antes de salir.",
      presetsLabel: "Plantillas rápidas",
      presetMoving: "Mudanza / varias horas",
      presetRepair: "Reparación general",
      presetYard: "Jardín / acarreo",
      presetEmergency: "Llamada de emergencia",
      jobIdLabel: "ID del trabajo",
      crewNameLabel: "Nombre de su cuadrilla o negocio",
      crewPhoneLabel: "Teléfono de la cuadrilla",
      custNameLabel: "Nombre completo del cliente",
      custPhoneLabel: "Teléfono del cliente",
      custEmailLabel: "Correo del cliente (opcional)",
      addrLabel: "Dirección del trabajo",
      scopeLabel: "Alcance del trabajo por escrito",
      scopePh: "Describa exactamente qué incluye, pisos o escaleras, artículos pesados o límites.",
      rateLabel: "Tarifa o precio total",
      ratePh: "Ejemplo: $375 fijo o $125/hora (mínimo 3 horas)",
      windowLabel: "Horario de llegada",
      windowPh: "Ejemplo: Hoy de 1:00 PM a 3:00 PM",
      payRuleLabel: "Regla de pago explícita",
      ruleDeposit: "Depósito antes de salir",
      rulePreUnload: "Saldo pendiente antes de la descarga final",
      ruleCompletion: "Pago al terminar",
      ruleUpfront: "Prepago del 100% por adelantado",
      gateToggle: "Pedir depósito o tarjeta en garantía antes de salir",
      depositAmtLabel: "Monto de depósito o garantía",
      depositAmtPh: "Ejemplo: $75",
      stripeStatus: "La retención con tarjeta o depósito en Stripe Checkout está lista para conectarse en cuanto se active la clave en vivo. La firma del alcance por escrito y la regla de pago ya están activas ahora mismo.",
      dnbBannerTitle: "Coincidencia en su lista privada de No Reservar",
      dnbBannerLead: "Deténgase y revise antes de salir. Este cliente coincide con un registro en su lista privada de No Reservar:",
      linkHeading: "Enlace de Trabajo Seguro HandHop para compartir",
      copyLinkBtn: "Copiar enlace",
      smsLinkBtn: "Enviar por SMS",
      emailLinkBtn: "Enviar por correo",
      openHoBtn: "Abrir vista del dueño de casa",
      linkCopied: "Enlace de Trabajo Seguro copiado.",
      receiptLabel: "Código de recibo firmado del dueño de casa (péguelo si firmó en su teléfono)",
      receiptPh: "Pegue aquí el código SJ-OK-...",
      importReceiptBtn: "Verificar recibo",
      receiptImported: "Firma del dueño de casa registrada.",
      receiptBad: "No se pudo leer ese código de recibo. Verifique el código completo del dueño de casa.",
      signedStatusOk: "Alcance y regla de pago firmados por ",
      signedStatusAt: " el ",
      signedStatusPending: "En espera de la firma del dueño de casa sobre el alcance y la regla de pago.",
      badgesTitle: "Historial objetivo del cliente",
      badgePhoneOk: "Teléfono verificado",
      badgePhoneNo: "Teléfono sin verificar",
      badgeScopeOk: "Alcance firmado",
      badgeScopeNo: "Alcance pendiente",
      badgePayOk: "Regla de pago aceptada",
      badgePayNo: "Regla de pago pendiente",
      badgeCompleted: "Trabajos completados: ",
      badgeDisputesZero: "0 disputas de pago",
      badgeDisputesSome: "Reportes privados en registro: ",
      p2Title: "2. Registro de seguridad en vivo y alerta discreta",
      p2Lead: "Registre su llegada, active el temporizador de salida, adjunte fotos de antes y después y avise a su contacto de confianza con un toque si el lugar se vuelve inseguro.",
      emgHeading: "Contacto de emergencia de confianza (guardado en este dispositivo)",
      emgNameLabel: "Nombre del contacto (pareja, familiar o líder de cuadrilla)",
      emgPhoneLabel: "Teléfono del contacto",
      emgSaved: "Contacto de emergencia guardado.",
      saveEmgBtn: "Guardar contacto",
      arrivedBtn: "Llegué con bien",
      leftBtn: "Salí con bien",
      timerLabel: "Temporizador de salida",
      timerMin: " min",
      timerNotStarted: "Toque Llegué con bien al llegar al lugar del trabajo.",
      timerActive: "Llegada registrada a las ",
      timerEnds: ". Tiempo restante: ",
      timerOverdue: "El temporizador de salida venció. Confirme que está bien o toque Salí con bien ahora.",
      timerLeft: "Salida registrada con bien a las ",
      gpsRecorded: "GPS registrado: ",
      gpsFallback: "GPS no disponible o denegado; la hora se registró sin problema.",
      photosHeading: "Fotos de antes y después (sin metadatos EXIF ni GPS)",
      addBeforeBtn: "Agregar foto de antes",
      addAfterBtn: "Agregar foto de después",
      photoBefore: "Antes",
      photoAfter: "Después",
      photoIncident: "Incidente",
      removeBtn: "Quitar",
      photoErr: "No se pudo procesar esa imagen. Pruebe con otra foto.",
      discreetBtn: "Inseguro / Saliendo ahora",
      discreetHeading: "Alerta de seguridad discreta",
      call911Note: "Si usted corre peligro físico inmediato, salga del lugar ahora mismo y llame al 911.",
      incNoteLabel: "Nota breve de hechos (qué ocurrió)",
      incNotePh: "Ejemplo: El cliente se volvió hostil y rechazó los términos de pago acordados. Salgo del lugar ahora.",
      voiceBtn: "Dictar nota",
      voiceListening: "Escuchando...",
      voiceUnsupported: "El dictado por voz no está disponible en este navegador; escriba una nota breve.",
      addIncPhotoBtn: "Foto opcional del incidente",
      logIncBtn: "Registrar incidente y preparar alerta",
      incLogged: "Incidente registrado con hora exacta.",
      smsEmgBtn: "Enviar SMS al contacto de emergencia",
      callEmgBtn: "Llamar al contacto de emergencia",
      noEmgWarn: "Agregue un contacto de emergencia arriba para activar SMS o llamada en un toque.",
      p4Title: "3. Reporte de seguridad o falta de pago, No Reservar y revisión",
      p4Lead: "Reporte incidentes con hechos verificables. El reporte protege de inmediato su lista privada de No Reservar y envía el caso a la cola de revisión de HandHop.",
      flagCatLabel: "Categoría objetiva del incidente",
      flagPay: "Negativa de pago o evasivas",
      flagHostile: "Conducta hostil o insegura",
      flagBait: "Cambio engañoso del alcance",
      flagRecLabel: "Medida solicitada a la plataforma",
      flagRecPrepay: "Regla de prepago del 100% por adelantado",
      flagRecBan: "Revisión de suspensión de cuenta",
      flagNoteLabel: "Resumen de hechos",
      flagNotePh: "Indique hechos observables, horas y detalles del alcance acordado.",
      flagBtn: "Reportar y agregar a No Reservar",
      flagSaved: "Agregado a la lista privada de No Reservar y a la cola de revisión de la plataforma.",
      flagNeedInfo: "Ingrese al menos un teléfono, correo o dirección del cliente antes de reportar.",
      dnbTitle: "Lista privada de No Reservar",
      dnbEmpty: "Aún no tiene registros en su lista privada de No Reservar.",
      queueTitle: "Cola de revisión de la plataforma HandHop",
      queueEmpty: "No hay casos en espera de revisión.",
      queueStatus: "Pendiente de revisión de plataforma",
      termsNotice: "Borrador de aviso de Términos (Para revisión de abogado con licencia antes de aplicar en vivo): La falta de pago verificada, el abuso de contracargos o las violaciones de seguridad documentadas mediante HandHop Trabajo Seguro pueden resultar en la suspensión de la cuenta o en una regla obligatoria de prepago del 100% en futuras reservas.",
      p5Title: "4. Cobro antes de la descarga final y paquete imprimible de evidencia",
      p5Lead: "Solicite el saldo antes de la descarga final en mudanzas o trabajos largos, e imprima un paquete de evidencia limpio para protegerse ante disputas.",
      preUnloadBtn: "Enviar solicitud de saldo antes de descarga",
      preUnloadLogged: "Solicitud de saldo antes de descarga registrada con hora exacta.",
      copyMsgBtn: "Copiar mensaje",
      smsMsgBtn: "Enviar por SMS",
      emailMsgBtn: "Enviar por correo",
      msgCopied: "Mensaje copiado.",
      printPackBtn: "Imprimir / Guardar paquete de evidencia",
      printReady: "Abriendo paquete imprimible de evidencia del trabajo.",
      smsInvitePrefix: "Por favor revise y firme nuestro alcance por escrito y regla de pago en HandHop Trabajo Seguro antes de nuestra llegada: ",
      emailInviteSubject: "HandHop Trabajo Seguro, alcance y regla de pago: ",
      preUnloadSubject: "Solicitud de saldo antes de la descarga final, Trabajo ",
      emgAlertPrefix: "ALERTA DE SEGURIDAD de cuadrilla HandHop. Saliendo del lugar ahora.",
      tlTitle: "Línea de tiempo del trabajo",
      tlScope: "Alcance firmado",
      tlPay: "Regla de pago fijada",
      tlArrived: "Cuadrilla llegó con bien",
      tlPreUnload: "Saldo antes de descarga solicitado",
      tlDone: "Completado / Salió con bien",
      tlPending: "Pendiente",
      shareStatusHeading: "Enlace de estado de seguridad en vivo (para pareja, familiar o despachador)",
      copyStatusBtn: "Compartir estado de seguridad en vivo",
      smsStatusBtn: "Enviar estado por SMS",
      openStatusBtn: "Abrir tarjeta de estado",
      statusCopied: "Enlace de estado de seguridad en vivo copiado.",
      statusSmsPrefix: "Estado de seguridad en vivo HandHop Trabajo Seguro (solo lectura): ",
      stopWorkBtn: "Inseguro / Negativa de pago (Congelar evidencia)",
      stopWorkTitle: "Modo de Protección de Detención / Retiro Activo (Paquete congelado)",
      stopWorkLead: "Este registro de Trabajo Seguro quedó congelado en solo lectura con marca de tiempo exacta, agregado a su lista privada de No Reservar y enviado a la cola de revisión de HandHop.",
      stopWorkSaved: "Paquete de evidencia congelado, cliente agregado a No Reservar y caso enviado a revisión.",
      disputeTitle: "Resumen objetivo para disputa (listo para imprimir o guardar)",
      copyDisputeBtn: "Copiar resumen de disputa",
      disputeCopied: "Resumen de disputa copiado."
    }
  };

  const PRESETS = {
    moving: {
      en: {
        scope: "Local residential move: load truck, transport to destination, unload to main rooms. Stairs, heavy safes, or extra stops require written addendum.",
        rate: "$135/hr (3 hr minimum) + $65 truck fee",
        window: "Today 1:00 PM to 3:00 PM",
        paymentRule: "pre_unload",
        requireGate: true,
        depositAmount: "$100"
      },
      es: {
        scope: "Mudanza residencial local: carga en camión, traslado al destino y descarga en habitaciones principales. Escaleras adicionales, cajas fuertes o paradas extra requieren adenda por escrito.",
        rate: "$135/hora (mínimo 3 horas) + $65 cargo de camión",
        window: "Hoy de 1:00 PM a 3:00 PM",
        paymentRule: "pre_unload",
        requireGate: true,
        depositAmount: "$100"
      }
    },
    repair: {
      en: {
        scope: "General home repair visit: inspect, complete agreed repair, test work, and clean up work area. Replacement parts billed at receipt cost.",
        rate: "$225 flat labor + parts",
        window: "Tomorrow 9:00 AM to 11:00 AM",
        paymentRule: "on_completion",
        requireGate: false,
        depositAmount: ""
      },
      es: {
        scope: "Visita de reparación general del hogar: revisión, reparación acordada, prueba de funcionamiento y limpieza del área. Las piezas de repuesto se cobran según recibo.",
        rate: "$225 mano de obra fija + piezas",
        window: "Mañana de 9:00 AM a 11:00 AM",
        paymentRule: "on_completion",
        requireGate: false,
        depositAmount: ""
      }
    },
    yard: {
      en: {
        scope: "Yard cleanup and haul away: cut, bag, load debris into trailer, and haul to licensed local disposal site. Hazardous waste excluded.",
        rate: "$280 flat including disposal",
        window: "Today 2:00 PM to 4:00 PM",
        paymentRule: "deposit_dispatch",
        requireGate: true,
        depositAmount: "$75"
      },
      es: {
        scope: "Limpieza de jardín y acarreo: corte, embolsado, carga de escombros en remolque y traslado a sitio autorizado. No incluye desechos peligrosos.",
        rate: "$280 precio fijo con disposición incluida",
        window: "Hoy de 2:00 PM a 4:00 PM",
        paymentRule: "deposit_dispatch",
        requireGate: true,
        depositAmount: "$75"
      }
    },
    emergency: {
      en: {
        scope: "Priority emergency service call: immediate dispatch, stabilize active issue, and review permanent repair options before extra work begins.",
        rate: "$195 dispatch + first hour",
        window: "Immediate dispatch (within 60 min)",
        paymentRule: "upfront_100",
        requireGate: true,
        depositAmount: "$195"
      },
      es: {
        scope: "Llamada de servicio de emergencia prioritaria: salida inmediata, estabilización del problema activo y revisión de opciones antes de trabajo adicional.",
        rate: "$195 salida + primera hora",
        window: "Salida inmediata (dentro de 60 min)",
        paymentRule: "upfront_100",
        requireGate: true,
        depositAmount: "$195"
      }
    }
  };

  function tr(k) {
    const lang = isEs() ? "es" : "en";
    return (COPY[lang] && COPY[lang][k]) || COPY.en[k] || k;
  }

  function ruleLabel(code) {
    if (code === "deposit_dispatch") return tr("ruleDeposit");
    if (code === "pre_unload") return tr("rulePreUnload");
    if (code === "upfront_100") return tr("ruleUpfront");
    return tr("ruleCompletion");
  }

  function flagLabel(code) {
    if (code === "hostile") return tr("flagHostile");
    if (code === "bait") return tr("flagBait");
    return tr("flagPay");
  }

  function recLabel(code) {
    return code === "ban" ? tr("flagRecBan") : tr("flagRecPrepay");
  }

  function normPhone(s) {
    return String(s || "").replace(/\D+/g, "").replace(/^1(?=\d{10}$)/, "");
  }
  function normEmail(s) {
    return String(s || "").trim().toLowerCase();
  }
  function normAddr(s) {
    return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function nowStamp() {
    const d = new Date();
    let et = d.toLocaleString("en-US", {
      timeZone: "America/New_York",
      year: "numeric", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit", hour12: true
    }) + " ET";
    return { iso: d.toISOString(), et, ms: d.getTime() };
  }

  function readLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeLS(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function genJobId() {
    const d = new Date();
    const y = d.getFullYear();
    const r = Math.random().toString(36).slice(2, 6).toUpperCase();
    return "SJ-" + y + "-" + r;
  }

  function toBase64Url(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(str) {
    const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
    const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function defaultCrewName() {
    try {
      const ws = A().ws && A().ws();
      const me = A().me && A().me();
      return (ws && (ws.businessName || ws.name)) || (me && (me.name || me.email)) || "Local HandHop Crew";
    } catch (e) {
      return "Local HandHop Crew";
    }
  }

  function blankJob(presetKey) {
    const pk = presetKey || "moving";
    const lang = isEs() ? "es" : "en";
    const p = (PRESETS[pk] && PRESETS[pk][lang]) || PRESETS.moving.en;
    return {
      id: genJobId(),
      preset: pk,
      crewName: defaultCrewName(),
      crewPhone: "",
      customerName: "",
      customerPhone: "",
      customerEmail: "",
      address: "",
      scope: p.scope,
      rate: p.rate,
      arrivalWindow: p.window,
      paymentRule: p.paymentRule,
      requireGate: p.requireGate,
      depositAmount: p.depositAmount,
      signed: null,
      completedAt: null,
      checkIn: {
        arrivedAt: null,
        arrivedIso: null,
        gps: null,
        gpsNote: "",
        timerMinutes: 90,
        timerExpiresMs: null,
        leftAt: null,
        leftIso: null
      },
      photos: [],
      preUnloadLogs: [],
      incidents: [],
      flags: [],
      frozen: null,
      createdAt: nowStamp().iso
    };
  }

  let jobs = [];
  let activeId = null;
  let dnbList = [];
  let reviewQueue = [];
  let emgContact = { name: "", phone: "" };
  let showIncidentPanel = false;
  let pendingIncidentPhoto = null;
  let timerInterval = null;
  let activePreUnloadMsg = "";
  let flagCatVal = "payment";
  let flagRecVal = "prepay_100";
  let flagNoteVal = "";
  let incNoteVal = "";
  let receiptInputVal = "";

  function loadState() {
    jobs = readLS(KEYS.jobs, []);
    dnbList = readLS(KEYS.dnb, []);
    reviewQueue = readLS(KEYS.queue, []);
    emgContact = readLS(KEYS.contact, { name: "", phone: "" });
    if (!Array.isArray(jobs) || jobs.length === 0) {
      const first = blankJob("moving");
      jobs = [first];
      writeLS(KEYS.jobs, jobs);
    }
    if (!activeId || !jobs.some((j) => j.id === activeId)) {
      activeId = jobs[0].id;
    }
    syncSignedFromLocal();
  }

  function saveJobs() {
    writeLS(KEYS.jobs, jobs);
  }

  function getActiveJob() {
    let j = jobs.find((x) => x.id === activeId);
    if (!j) {
      j = jobs[0] || blankJob("moving");
      if (!jobs.length) jobs.push(j);
      activeId = j.id;
    }
    return j;
  }

  function syncSignedFromLocal() {
    const map = readLS(KEYS.signedSync, {});
    if (!map || typeof map !== "object") return;
    let changed = false;
    jobs.forEach((j) => {
      if (map[j.id] && (!j.signed || j.signed.receiptCode !== map[j.id].receiptCode)) {
        j.signed = map[j.id];
        changed = true;
      }
    });
    if (changed) saveJobs();
  }

  function buildPayload(job) {
    return {
      v: 1,
      id: job.id,
      cn: job.crewName || "",
      cp: job.crewPhone || "",
      hn: job.customerName || "",
      hp: job.customerPhone || "",
      ad: job.address || "",
      sc: job.scope || "",
      rt: job.rate || "",
      aw: job.arrivalWindow || "",
      pr: job.paymentRule || "pre_unload",
      rg: !!job.requireGate,
      da: job.depositAmount || "",
      ar: job.checkIn && job.checkIn.arrivedAt ? job.checkIn.arrivedAt : "",
      pc: (job.photos || []).length
    };
  }

  function buildShareUrl(job, localRelative) {
    const d = toBase64Url(buildPayload(job));
    if (localRelative) return "/safe-job/?d=" + encodeURIComponent(d);
    return "https://handhop.klcautomation.net/safe-job/?d=" + encodeURIComponent(d);
  }

  function buildStatusPayload(job) {
    let expectedFinish = "";
    if (job.checkIn && job.checkIn.timerExpiresMs && !job.checkIn.leftAt) {
      expectedFinish = new Date(job.checkIn.timerExpiresMs).toLocaleTimeString("en-US", {
        timeZone: "America/New_York", hour: "numeric", minute: "2-digit", hour12: true
      }) + " ET";
    }
    return {
      v: 1,
      id: job.id,
      cn: job.crewName || "",
      hn: job.customerName || "",
      ad: job.address || "",
      aw: job.arrivalWindow || "",
      ar: (job.checkIn && job.checkIn.arrivedAt) || "",
      ef: expectedFinish,
      lf: (job.checkIn && job.checkIn.leftAt) || "",
      sg: (job.signed && job.signed.signedAtLocal) || "",
      pu: (job.preUnloadLogs && job.preUnloadLogs[0] && job.preUnloadLogs[0].atEt) || "",
      fr: job.frozen ? job.frozen.atEt : ""
    };
  }

  function buildStatusUrl(job, localRelative) {
    const sParam = toBase64Url(buildStatusPayload(job));
    if (localRelative) return "/safe-job/?s=" + encodeURIComponent(sParam);
    return "https://handhop.klcautomation.net/safe-job/?s=" + encodeURIComponent(sParam);
  }

  function buildTimelineSteps(job) {
    return [
      { key: "scope", title: tr("tlScope"), time: job.signed ? job.signed.signedAtLocal : "", done: !!(job.signed && job.signed.signedBy) },
      { key: "pay", title: tr("tlPay"), time: job.signed ? (ruleLabel(job.paymentRule) + " | " + job.signed.signedAtLocal) : ruleLabel(job.paymentRule), done: !!(job.signed && job.signed.acceptedPaymentRule) },
      { key: "arrived", title: tr("tlArrived"), time: (job.checkIn && job.checkIn.arrivedAt) || "", done: !!(job.checkIn && job.checkIn.arrivedAt) },
      { key: "preunload", title: tr("tlPreUnload"), time: (job.preUnloadLogs && job.preUnloadLogs[0] && job.preUnloadLogs[0].atEt) || "", done: !!(job.preUnloadLogs && job.preUnloadLogs.length) },
      { key: "done", title: tr("tlDone"), time: (job.checkIn && job.checkIn.leftAt) || (job.completedAt || ""), done: !!((job.checkIn && job.checkIn.leftAt) || job.completedAt) }
    ];
  }

  function buildDisputeSummary(job, st, note) {
    const es = isEs();
    const lines = [
      (es ? "RESUMEN OBJETIVO DE DISPUTA - HANDHOP TRABAJO SEGURO" : "FACTUAL DISPUTE SUMMARY - HANDHOP SAFE JOB"),
      (es ? "ID del trabajo: " : "Job ID: ") + job.id,
      (es ? "Paquete congelado: " : "Evidence Pack Frozen: ") + st.et + " (" + st.iso + ")",
      (es ? "Cuadrilla: " : "Crew: ") + (job.crewName || "-"),
      (es ? "Cliente: " : "Customer: ") + (job.customerName || "-") + (job.customerPhone ? " | " + job.customerPhone : ""),
      (es ? "Dirección: " : "Address: ") + (job.address || "-"),
      (es ? "Alcance acordado: " : "Agreed Scope: ") + (job.scope || "-"),
      (es ? "Tarifa / Total: " : "Rate / Total: ") + (job.rate || "-"),
      (es ? "Regla de pago: " : "Payment Rule: ") + ruleLabel(job.paymentRule),
      (es ? "Firma del cliente: " : "Customer Signature: ") + (job.signed ? (job.signed.signedBy + " | " + job.signed.signedAtLocal + " | " + job.signed.receiptCode) : (es ? "Pendiente" : "Pending")),
      (es ? "Llegada registrada: " : "Arrived Safely: ") + ((job.checkIn && job.checkIn.arrivedAt) || (es ? "No registrada" : "Not recorded")),
      (es ? "Solicitudes antes de descarga: " : "Pre-Unload Requests: ") + String((job.preUnloadLogs || []).length),
      (es ? "Fotos adjuntas: " : "Attached Photos: ") + String((job.photos || []).length),
      (es ? "Motivo de detención / retiro: " : "Stop-Work / Walk-Away Note: ") + (note || (es ? "Conducta insegura o negativa de pago verificada." : "Unsafe condition or payment refusal documented on site."))
    ];
    return lines.join("\n");
  }

  function findDnbMatches(job) {
    const p = normPhone(job.customerPhone);
    const e = normEmail(job.customerEmail);
    const a = normAddr(job.address);
    return dnbList.filter((entry) => {
      if (p && entry.phoneNorm && p === entry.phoneNorm) return true;
      if (e && entry.emailNorm && e === entry.emailNorm) return true;
      if (a && a.length >= 6 && entry.addrNorm && a === entry.addrNorm) return true;
      return false;
    });
  }

  function customerStats(job) {
    const p = normPhone(job.customerPhone);
    const e = normEmail(job.customerEmail);
    let completed = 0;
    let flagsCount = 0;
    jobs.forEach((x) => {
      const same = (p && normPhone(x.customerPhone) === p) || (e && normEmail(x.customerEmail) === e) || x.id === job.id;
      if (!same) return;
      if (x.completedAt) completed += 1;
      if (Array.isArray(x.flags)) flagsCount += x.flags.length;
    });
    const dnbMatches = findDnbMatches(job).length;
    return {
      phoneVerified: p.length >= 10,
      scopeSigned: !!(job.signed && job.signed.signedBy),
      payAccepted: !!(job.signed && job.signed.acceptedPaymentRule),
      completed,
      flagsCount: Math.max(flagsCount, dnbMatches)
    };
  }

  function resizeStripPhoto(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read_fail"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("img_fail"));
        img.onload = () => {
          const maxDim = 1024;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) return reject(new Error("dim_fail"));
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          try {
            const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
            resolve(dataUrl);
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function copyText(text, okMsg) {
    const toast = A().toast;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast(okMsg),
        () => fallbackCopy(text, okMsg)
      );
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "readonly");
    ta.className = "sr-only";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); A().toast(okMsg); } catch (e) {}
    document.body.removeChild(ta);
  }

  function formatCountdown(msLeft) {
    if (msLeft <= 0) return "00:00";
    const totalSec = Math.floor(msLeft / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const mm = String(mins).padStart(2, "0");
    const ss = String(secs).padStart(2, "0");
    return hrs > 0 ? hrs + ":" + mm + ":" + ss : mm + ":" + ss;
  }

  function buildPreUnloadMessage(job) {
    if (isEs()) {
      return "Hola " + (job.customerName || "cliente") + ", somos " + (job.crewName || "su cuadrilla HandHop") +
        ". Trabajo " + job.id + " (" + (job.address || "dirección acordada") + "). " +
        "Según nuestro alcance por escrito y la regla de pago aceptada (" + ruleLabel(job.paymentRule) + "), " +
        "el saldo pendiente (" + (job.rate || "monto acordado") + ") corresponde ahora antes de la descarga final. Muchas gracias.";
    }
    return "Hi " + (job.customerName || "there") + ", this is " + (job.crewName || "your HandHop crew") +
      ". For Job " + job.id + " (" + (job.address || "job address") + "), per our written scope and accepted payment rule (" +
      ruleLabel(job.paymentRule) + "), the balance (" + (job.rate || "agreed total") +
      ") is due now before final unload. Thank you.";
  }

  function buildEmergencySmsText(job, inc) {
    const parts = [
      tr("emgAlertPrefix"),
      "Job: " + job.id,
      "Address: " + (job.address || "Not listed"),
      "Customer: " + (job.customerName || "Not listed") + (job.customerPhone ? " (" + job.customerPhone + ")" : ""),
      "Time: " + (inc ? inc.atEt : nowStamp().et)
    ];
    if (inc && inc.gps) parts.push("GPS: " + inc.gps);
    if (inc && inc.note) parts.push("Note: " + inc.note);
    return parts.join(" | ");
  }

  function renderPrintPack(job) {
    let pack = document.getElementById("sj-print-pack");
    if (!pack) {
      pack = document.createElement("section");
      pack.id = "sj-print-pack";
      pack.className = "sj-print-pack";
      document.body.appendChild(pack);
    }
    const stamp = nowStamp();
    const es = isEs();
    const h = A().h;
    pack.textContent = "";

    const photosEl = (job.photos || []).length
      ? h("div", { class: "sjp-photos" },
          job.photos.map((p) =>
            h("div", {},
              h("img", { src: p.dataUrl, alt: p.kind }),
              h("p", {}, (p.kind === "before" ? tr("photoBefore") : p.kind === "after" ? tr("photoAfter") : tr("photoIncident")) + " | " + p.atEt)
            )
          )
        )
      : h("p", {}, es ? "No hay fotos adjuntas." : "No photos attached.");

    const preUnloadEl = (job.preUnloadLogs || []).length
      ? h("ul", {}, job.preUnloadLogs.map((l) => h("li", {}, l.atEt + " (" + l.atIso + "): " + l.message)))
      : h("p", {}, es ? "No se registró solicitud previa a descarga." : "No pre-unload balance requests logged.");

    const incEl = (job.incidents || []).length
      ? h("ul", {}, job.incidents.map((i) => h("li", {}, i.atEt + (i.gps ? " | GPS " + i.gps : "") + ": " + (i.note || "(no note)"))))
      : h("p", {}, es ? "Sin incidentes registrados." : "No safety incidents logged.");

    const flagEl = (job.flags || []).length
      ? h("ul", {}, job.flags.map((f) => h("li", {}, f.atEt + " | " + flagLabel(f.category) + " | " + (f.note || ""))))
      : h("p", {}, es ? "Sin reportes registrados." : "No flags recorded.");

    const body = [
      h("h1", {}, es ? "HandHop Trabajo Seguro: Paquete de Evidencia del Trabajo" : "HandHop Safe Job: Job Evidence Pack"),
      h("p", {}, (es ? "ID del trabajo: " : "Job ID: ") + job.id + " | " + (es ? "Generado: " : "Generated: ") + stamp.et + " (" + stamp.iso + ")"),
      h("div", { class: "sjp-grid" },
        h("div", { class: "sjp-box" },
          h("h2", {}, es ? "Cuadrilla" : "Crew"),
          h("p", {}, job.crewName || "-"),
          h("p", {}, job.crewPhone || "-")
        ),
        h("div", { class: "sjp-box" },
          h("h2", {}, es ? "Cliente y dirección" : "Customer and Address"),
          h("p", {}, job.customerName || "-"),
          h("p", {}, [job.customerPhone, job.customerEmail].filter(Boolean).join(" | ") || "-"),
          h("p", {}, job.address || "-")
        )
      ),
      h("div", { class: "sjp-box" },
        h("h2", {}, es ? "Alcance por escrito y regla de pago" : "Locked Written Scope and Payment Rule"),
        h("p", {}, (es ? "Alcance: " : "Scope: ") + (job.scope || "-")),
        h("p", {}, (es ? "Tarifa / total: " : "Rate / total: ") + (job.rate || "-")),
        h("p", {}, (es ? "Horario de llegada: " : "Arrival window: ") + (job.arrivalWindow || "-")),
        h("p", {}, (es ? "Regla de pago: " : "Payment rule: ") + ruleLabel(job.paymentRule)),
        job.requireGate ? h("p", {}, (es ? "Depósito / garantía solicitada: " : "Deposit / hold requested: ") + (job.depositAmount || "Yes")) : null,
        h("p", {}, job.signed
          ? (es ? "Firmado por: " : "Signed by: ") + job.signed.signedBy + " | " + job.signed.signedAtLocal + " (" + job.signed.signedAt + ") | " + (es ? "Recibo: " : "Receipt: ") + job.signed.receiptCode
          : (es ? "Firma del cliente: Pendiente" : "Customer signature: Pending"))
      ),
      h("div", { class: "sjp-box" },
        h("h2", {}, tr("tlTitle")),
        h("ul", {}, buildTimelineSteps(job).map((step) =>
          h("li", {}, (step.done ? "[DONE] " : "[PENDING] ") + step.title + (step.time ? " | " + step.time : ""))
        ))
      ),
      job.frozen ? h("div", { class: "sjp-box" },
        h("h2", {}, tr("stopWorkTitle")),
        h("p", {}, job.frozen.disputeSummary)
      ) : null,
      h("div", { class: "sjp-box" },
        h("h2", {}, es ? "Registro de llegada y salida" : "Safety Check-In and Check-Out Log"),
        h("p", {}, (es ? "Llegada: " : "Arrived Safely: ") + (job.checkIn.arrivedAt ? job.checkIn.arrivedAt + " (" + job.checkIn.arrivedIso + ")" : (es ? "No registrada" : "Not recorded"))),
        job.checkIn.gps ? h("p", {}, "GPS: " + job.checkIn.gps) : null,
        h("p", {}, (es ? "Salida: " : "Left Safely: ") + (job.checkIn.leftAt ? job.checkIn.leftAt + " (" + job.checkIn.leftIso + ")" : (es ? "No registrada" : "Not recorded")))
      ),
      h("div", { class: "sjp-box" },
        h("h2", {}, es ? "Fotos con marca de tiempo" : "Timestamped Photos"),
        photosEl
      ),
      h("div", { class: "sjp-box" },
        h("h2", {}, es ? "Solicitudes de saldo antes de descarga" : "Pre-Unload Balance Requests"),
        preUnloadEl
      ),
      h("div", { class: "sjp-box" },
        h("h2", {}, es ? "Incidentes y reportes" : "Incidents and Flags"),
        incEl,
        flagEl
      )
    ];
    body.filter(Boolean).forEach((el) => pack.appendChild(el));
  }

  function startTimerLoop() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      const strip = document.getElementById("sj-timer-strip");
      if (!strip) {
        clearInterval(timerInterval);
        timerInterval = null;
        return;
      }
      const job = getActiveJob();
      if (!job.checkIn || !job.checkIn.arrivedAt || job.checkIn.leftAt || !job.checkIn.timerExpiresMs) return;
      const leftMs = job.checkIn.timerExpiresMs - Date.now();
      if (leftMs <= 0) {
        strip.className = "sj-status-strip is-overdue";
        strip.textContent = tr("timerOverdue");
      } else {
        strip.className = "sj-status-strip";
        strip.textContent = tr("timerActive") + job.checkIn.arrivedAt + tr("timerEnds") + formatCountdown(leftMs);
      }
    }, 1000);
  }

  function render() {
    loadState();
    const { h, show, back, syncBar, bottomBar, toast } = A();
    const job = getActiveJob();
    const matches = findDnbMatches(job);
    const stats = customerStats(job);
    const shareUrl = buildShareUrl(job, false);
    const localUrl = buildShareUrl(job, true);
    const statusUrl = buildStatusUrl(job, false);
    const localStatusUrl = buildStatusUrl(job, true);
    const isFrozen = !!job.frozen;
    if (!activePreUnloadMsg) activePreUnloadMsg = buildPreUnloadMessage(job);

    function updateField(key, val) {
      if (job.frozen) return;
      job[key] = val;
      saveJobs();
    }

    // Job switcher bar
    const jobBar = h("div", { class: "sj-card" },
      h("div", { class: "sj-job-bar" },
        h("select", {
          id: "sj-job-select",
          class: "sj-job-select",
          "aria-label": tr("jobSwitchLabel"),
          onchange: (e) => { activeId = e.target.value; activePreUnloadMsg = ""; render(); }
        }, jobs.map((x) =>
          h("option", { value: x.id, selected: x.id === job.id },
            x.id + (x.customerName ? " - " + x.customerName : "") + (x.completedAt ? " (" + tr("completedTag") + ")" : "")
          )
        )),
        h("button", {
          type: "button",
          class: "sj-btn",
          id: "sj-new-job-btn",
          onclick: () => {
            const nj = blankJob("moving");
            jobs.unshift(nj);
            activeId = nj.id;
            activePreUnloadMsg = "";
            saveJobs();
            render();
          }
        }, tr("newJobBtn")),
        h("button", {
          type: "button",
          class: job.completedAt ? "sj-btn sj-btn-ok" : "sj-btn",
          id: "sj-complete-job-btn",
          onclick: () => {
            job.completedAt = nowStamp().iso;
            saveJobs();
            toast(tr("completedTag"));
            render();
          }
        }, job.completedAt ? tr("completedTag") : tr("markDoneBtn"))
      ),
      h("div", { class: "sj-field" }, h("label", {}, tr("badgesTitle"))),
      h("div", { class: "sj-badges", id: "sj-trust-badges" },
        h("span", { class: "sj-badge " + (stats.phoneVerified ? "sj-badge-ok" : "") }, stats.phoneVerified ? tr("badgePhoneOk") : tr("badgePhoneNo")),
        h("span", { class: "sj-badge " + (stats.scopeSigned ? "sj-badge-ok" : "sj-badge-warn") }, stats.scopeSigned ? tr("badgeScopeOk") : tr("badgeScopeNo")),
        h("span", { class: "sj-badge " + (stats.payAccepted ? "sj-badge-ok" : "sj-badge-warn") }, stats.payAccepted ? tr("badgePayOk") : tr("badgePayNo")),
        h("span", { class: "sj-badge sj-badge-ok" }, tr("badgeCompleted") + String(stats.completed)),
        h("span", { class: "sj-badge " + (stats.flagsCount === 0 ? "sj-badge-ok" : "sj-badge-flag") },
          stats.flagsCount === 0 ? tr("badgeDisputesZero") : tr("badgeDisputesSome") + String(stats.flagsCount)
        )
      ),
      isFrozen ? h("div", { class: "sj-frozen-banner", id: "sj-frozen-banner", role: "alert" },
        h("strong", {}, tr("stopWorkTitle")),
        h("div", {}, tr("stopWorkLead")),
        h("div", { class: "sj-dispute-box", id: "sj-dispute-summary" }, job.frozen.disputeSummary),
        h("div", { class: "sj-actions" },
          h("button", { type: "button", class: "sj-btn sj-btn-primary", id: "sj-copy-dispute", onclick: () => copyText(job.frozen.disputeSummary, tr("disputeCopied")) }, tr("copyDisputeBtn")),
          h("button", { type: "button", class: "sj-btn", onclick: () => { renderPrintPack(job); window.print(); } }, tr("printPackBtn"))
        )
      ) : null,
      h("h3", {}, tr("tlTitle")),
      h("ol", { class: "sj-timeline", id: "sj-timeline" }, buildTimelineSteps(job).map((step) =>
        h("li", { class: "sj-step" + (step.done ? " is-done" : "") },
          h("span", { class: "sj-step-dot", "aria-hidden": "true" }),
          h("div", { class: "sj-step-body" },
            h("div", { class: "sj-step-title" }, step.title),
            h("div", { class: "sj-step-time" }, step.time || tr("tlPending"))
          )
        )
      ))
    );

    // DNB warning banner
    const dnbBanner = matches.length
      ? h("div", { class: "sj-dnb-alert", id: "sj-dnb-warning", role: "alert" },
          h("strong", {}, tr("dnbBannerTitle")),
          h("div", {}, tr("dnbBannerLead")),
          h("ul", { class: "sj-list" }, matches.map((m) =>
            h("li", {}, flagLabel(m.reason) + " | " + [m.name, m.phone, m.address].filter(Boolean).join(" | ") + (m.note ? " | " + m.note : ""))
          ))
        )
      : null;

    // Pillar 1 Card
    const p1Card = h("section", { class: "sj-card", id: "sj-pillar-1" },
      h("h2", {}, tr("p1Title")),
      h("p", { class: "sj-lead" }, tr("p1Lead")),
      dnbBanner,
      h("div", { class: "sj-field" },
        h("label", {}, tr("presetsLabel")),
        h("div", { class: "sj-presets" },
          [
            ["moving", tr("presetMoving")],
            ["repair", tr("presetRepair")],
            ["yard", tr("presetYard")],
            ["emergency", tr("presetEmergency")]
          ].map(([k, lbl]) =>
            h("button", {
              type: "button",
              class: "sj-preset-btn" + (job.preset === k ? " is-active" : ""),
              "data-preset": k,
              onclick: () => {
                const lang = isEs() ? "es" : "en";
                const p = PRESETS[k][lang];
                job.preset = k;
                job.scope = p.scope;
                job.rate = p.rate;
                job.arrivalWindow = p.window;
                job.paymentRule = p.paymentRule;
                job.requireGate = p.requireGate;
                job.depositAmount = p.depositAmount;
                activePreUnloadMsg = buildPreUnloadMessage(job);
                saveJobs();
                render();
              }
            }, lbl)
          )
        )
      ),
      h("div", { class: "sj-grid sj-grid-2" },
        h("div", { class: "sj-field" },
          h("label", { for: "sj-id" }, tr("jobIdLabel")),
          h("input", { id: "sj-id", type: "text", value: job.id, readonly: true })
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-crew-name" }, tr("crewNameLabel")),
          h("input", { id: "sj-crew-name", type: "text", value: job.crewName, oninput: (e) => updateField("crewName", e.target.value) })
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-crew-phone" }, tr("crewPhoneLabel")),
          h("input", { id: "sj-crew-phone", type: "tel", value: job.crewPhone, oninput: (e) => updateField("crewPhone", e.target.value) })
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-cust-name" }, tr("custNameLabel")),
          h("input", { id: "sj-cust-name", type: "text", value: job.customerName, oninput: (e) => updateField("customerName", e.target.value) })
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-cust-phone" }, tr("custPhoneLabel")),
          h("input", {
            id: "sj-cust-phone",
            type: "tel",
            value: job.customerPhone,
            oninput: (e) => updateField("customerPhone", e.target.value),
            onblur: () => render()
          })
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-cust-email" }, tr("custEmailLabel")),
          h("input", {
            id: "sj-cust-email",
            type: "email",
            value: job.customerEmail,
            oninput: (e) => updateField("customerEmail", e.target.value),
            onblur: () => render()
          })
        )
      ),
      h("div", { class: "sj-field" },
        h("label", { for: "sj-addr" }, tr("addrLabel")),
        h("input", {
          id: "sj-addr",
          type: "text",
          value: job.address,
          oninput: (e) => updateField("address", e.target.value),
          onblur: () => render()
        })
      ),
      h("div", { class: "sj-field" },
        h("label", { for: "sj-scope" }, tr("scopeLabel")),
        h("textarea", {
          id: "sj-scope",
          placeholder: tr("scopePh"),
          oninput: (e) => updateField("scope", e.target.value)
        }, job.scope)
      ),
      h("div", { class: "sj-grid sj-grid-2" },
        h("div", { class: "sj-field" },
          h("label", { for: "sj-rate" }, tr("rateLabel")),
          h("input", { id: "sj-rate", type: "text", value: job.rate, placeholder: tr("ratePh"), oninput: (e) => updateField("rate", e.target.value) })
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-window" }, tr("windowLabel")),
          h("input", { id: "sj-window", type: "text", value: job.arrivalWindow, placeholder: tr("windowPh"), oninput: (e) => updateField("arrivalWindow", e.target.value) })
        )
      ),
      h("div", { class: "sj-field" },
        h("label", { for: "sj-pay-rule" }, tr("payRuleLabel")),
        h("select", {
          id: "sj-pay-rule",
          onchange: (e) => { updateField("paymentRule", e.target.value); activePreUnloadMsg = buildPreUnloadMessage(job); render(); }
        }, [
          ["deposit_dispatch", tr("ruleDeposit")],
          ["pre_unload", tr("rulePreUnload")],
          ["on_completion", tr("ruleCompletion")],
          ["upfront_100", tr("ruleUpfront")]
        ].map(([v, l]) => h("option", { value: v, selected: job.paymentRule === v }, l)))
      ),
      h("label", { class: "sj-check-row" },
        h("input", {
          id: "sj-gate-toggle",
          type: "checkbox",
          checked: !!job.requireGate,
          onchange: (e) => { updateField("requireGate", e.target.checked); render(); }
        }),
        h("span", {}, tr("gateToggle"))
      ),
      job.requireGate ? h("div", { class: "sj-field" },
        h("label", { for: "sj-deposit-amt" }, tr("depositAmtLabel")),
        h("input", { id: "sj-deposit-amt", type: "text", value: job.depositAmount, placeholder: tr("depositAmtPh"), oninput: (e) => updateField("depositAmount", e.target.value) })
      ) : null,
      h("div", { class: "sj-stripe-note" }, tr("stripeStatus")),
      h("div", { class: "sj-status-strip " + (job.signed ? "is-ok" : ""), id: "sj-signed-status" },
        job.signed
          ? tr("signedStatusOk") + job.signed.signedBy + tr("signedStatusAt") + job.signed.signedAtLocal + " (" + job.signed.receiptCode + ")"
          : tr("signedStatusPending")
      ),
      h("h3", {}, tr("linkHeading")),
      h("div", { class: "sj-link-box", id: "sj-share-url" }, shareUrl),
      h("div", { class: "sj-actions" },
        h("button", {
          type: "button",
          class: "sj-btn sj-btn-primary",
          id: "sj-copy-link",
          onclick: () => copyText(shareUrl, tr("linkCopied"))
        }, tr("copyLinkBtn")),
        h("a", {
          class: "sj-btn",
          id: "sj-sms-link",
          href: "sms:" + encodeURIComponent(job.customerPhone || "") + "?body=" + encodeURIComponent(tr("smsInvitePrefix") + shareUrl)
        }, tr("smsLinkBtn")),
        h("a", {
          class: "sj-btn",
          id: "sj-email-link",
          href: "mailto:" + encodeURIComponent(job.customerEmail || "") + "?subject=" + encodeURIComponent(tr("emailInviteSubject") + job.id) + "&body=" + encodeURIComponent(tr("smsInvitePrefix") + shareUrl)
        }, tr("emailLinkBtn")),
        h("a", {
          class: "sj-btn sj-btn-ok",
          id: "sj-open-ho",
          href: localUrl,
          target: "_blank",
          rel: "noopener"
        }, tr("openHoBtn"))
      ),
      h("div", { class: "sj-field" },
        h("label", { for: "sj-receipt-in" }, tr("receiptLabel")),
        h("div", { class: "sj-actions" },
          h("input", {
            id: "sj-receipt-in",
            type: "text",
            value: receiptInputVal,
            placeholder: tr("receiptPh"),
            oninput: (e) => { receiptInputVal = e.target.value; }
          }),
          h("button", {
            type: "button",
            class: "sj-btn",
            id: "sj-import-receipt",
            onclick: () => {
              const raw = String(receiptInputVal || "").trim();
              if (!raw.startsWith("SJ-OK-")) { toast(tr("receiptBad")); return; }
              try {
                const decoded = fromBase64Url(raw.slice(6));
                if (!decoded || !decoded.n || !decoded.t) throw new Error("bad");
                job.signed = {
                  signedBy: decoded.n,
                  signedAt: decoded.t,
                  signedAtLocal: decoded.l || decoded.t,
                  acceptedPaymentRule: true,
                  receiptCode: raw
                };
                saveJobs();
                receiptInputVal = "";
                toast(tr("receiptImported"));
                render();
              } catch (err) {
                toast(tr("receiptBad"));
              }
            }
          }, tr("importReceiptBtn"))
        )
      )
    );

    // Pillar 2 Card
    const ci = job.checkIn || { timerMinutes: 90 };
    let timerText = tr("timerNotStarted");
    let timerClass = "sj-status-strip";
    if (ci.leftAt) {
      timerText = tr("timerLeft") + ci.leftAt;
      timerClass = "sj-status-strip is-ok";
    } else if (ci.arrivedAt) {
      const leftMs = (ci.timerExpiresMs || 0) - Date.now();
      if (leftMs <= 0) {
        timerText = tr("timerOverdue");
        timerClass = "sj-status-strip is-overdue";
      } else {
        timerText = tr("timerActive") + ci.arrivedAt + tr("timerEnds") + formatCountdown(leftMs);
      }
    }

    const latestInc = (job.incidents || [])[0] || null;
    const emgSmsHref = emgContact.phone
      ? "sms:" + encodeURIComponent(emgContact.phone) + "?body=" + encodeURIComponent(buildEmergencySmsText(job, latestInc))
      : null;
    const emgTelHref = emgContact.phone ? "tel:" + encodeURIComponent(emgContact.phone) : null;

    const p2Card = h("section", { class: "sj-card", id: "sj-pillar-2" },
      h("h2", {}, tr("p2Title")),
      h("p", { class: "sj-lead" }, tr("p2Lead")),
      h("h3", {}, tr("emgHeading")),
      h("div", { class: "sj-grid sj-grid-2" },
        h("div", { class: "sj-field" },
          h("label", { for: "sj-emg-name" }, tr("emgNameLabel")),
          h("input", { id: "sj-emg-name", type: "text", value: emgContact.name, oninput: (e) => { emgContact.name = e.target.value; } })
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-emg-phone" }, tr("emgPhoneLabel")),
          h("input", { id: "sj-emg-phone", type: "tel", value: emgContact.phone, oninput: (e) => { emgContact.phone = e.target.value; } })
        )
      ),
      h("div", { class: "sj-actions" },
        h("button", {
          type: "button",
          class: "sj-btn",
          id: "sj-save-emg",
          onclick: () => { writeLS(KEYS.contact, emgContact); toast(tr("emgSaved")); render(); }
        }, tr("saveEmgBtn"))
      ),
      h("div", { class: "sj-timer-row" },
        h("span", {}, tr("timerLabel") + ":"),
        [60, 90, 120, 180].map((mins) =>
          h("button", {
            type: "button",
            class: "sj-timer-chip" + (ci.timerMinutes === mins ? " is-active" : ""),
            "data-timer": String(mins),
            onclick: () => {
              job.checkIn.timerMinutes = mins;
              if (job.checkIn.arrivedAt && !job.checkIn.leftAt) {
                job.checkIn.timerExpiresMs = Date.now() + mins * 60000;
              }
              saveJobs();
              render();
            }
          }, String(mins) + tr("timerMin"))
        )
      ),
      h("div", { class: timerClass, id: "sj-timer-strip" }, timerText),
      ci.gpsNote ? h("div", { class: "sj-lead", id: "sj-gps-note" }, ci.gpsNote) : null,
      h("div", { class: "sj-actions" },
        h("button", {
          type: "button",
          class: "sj-btn sj-btn-ok",
          id: "sj-arrived-btn",
          onclick: () => {
            const st = nowStamp();
            job.checkIn.arrivedAt = st.et;
            job.checkIn.arrivedIso = st.iso;
            job.checkIn.leftAt = null;
            job.checkIn.leftIso = null;
            job.checkIn.timerExpiresMs = st.ms + (job.checkIn.timerMinutes || 90) * 60000;
            job.checkIn.gpsNote = tr("gpsFallback");
            saveJobs();
            render();
            if (navigator.geolocation && navigator.geolocation.getCurrentPosition) {
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  const coords = pos.coords.latitude.toFixed(5) + ", " + pos.coords.longitude.toFixed(5);
                  job.checkIn.gps = coords;
                  job.checkIn.gpsNote = tr("gpsRecorded") + coords;
                  saveJobs();
                  render();
                },
                () => {},
                { timeout: 5000, maximumAge: 60000 }
              );
            }
          }
        }, tr("arrivedBtn")),
        h("button", {
          type: "button",
          class: "sj-btn",
          id: "sj-left-btn",
          onclick: () => {
            const st = nowStamp();
            job.checkIn.leftAt = st.et;
            job.checkIn.leftIso = st.iso;
            job.checkIn.timerExpiresMs = null;
            saveJobs();
            render();
          }
        }, tr("leftBtn")),
        h("button", {
          type: "button",
          class: "sj-btn sj-btn-discreet",
          id: "sj-unsafe-btn",
          onclick: () => { showIncidentPanel = !showIncidentPanel; render(); }
        }, tr("discreetBtn")),
        h("button", {
          type: "button",
          class: "sj-btn sj-btn-danger",
          id: "sj-stopwork-btn",
          onclick: () => {
            const st = nowStamp();
            const note = String(incNoteVal || flagNoteVal || "").trim() || (isEs() ? "Detención de trabajo por seguridad o negativa de pago." : "Stop-work walk-away triggered for safety or payment refusal.");
            const disputeSummary = buildDisputeSummary(job, st, note);
            job.frozen = { atEt: st.et, atIso: st.iso, gps: job.checkIn.gps || null, note, disputeSummary };
            job.incidents.unshift({ id: "SW-" + st.ms, atEt: st.et, atIso: st.iso, gps: job.checkIn.gps || null, note });
            job.flags.unshift({ id: "FLG-" + st.ms, category: "payment", recommendedAction: "prepay_100", note, atEt: st.et, atIso: st.iso });
            saveJobs();
            const pNorm = normPhone(job.customerPhone);
            const eNorm = normEmail(job.customerEmail);
            const aNorm = normAddr(job.address);
            if (pNorm || eNorm || aNorm) {
              dnbList.unshift({ id: "DNB-" + st.ms, jobId: job.id, name: job.customerName || "", phone: job.customerPhone || "", phoneNorm: pNorm, email: job.customerEmail || "", emailNorm: eNorm, address: job.address || "", addrNorm: aNorm, reason: "payment", note, createdAt: st.et });
              writeLS(KEYS.dnb, dnbList);
            }
            reviewQueue.unshift({ id: "PRQ-" + st.ms, jobId: job.id, customerName: job.customerName || "", phone: job.customerPhone || "", email: job.customerEmail || "", address: job.address || "", reason: "payment", recommendedAction: "prepay_100", note, status: "pending", createdAt: st.et });
            writeLS(KEYS.queue, reviewQueue);
            showIncidentPanel = true;
            toast(tr("stopWorkSaved"));
            render();
          }
        }, tr("stopWorkBtn"))
      ),
      h("h3", {}, tr("shareStatusHeading")),
      h("div", { class: "sj-actions" },
        h("button", { type: "button", class: "sj-btn sj-btn-primary", id: "sj-copy-status-link", onclick: () => copyText(statusUrl, tr("statusCopied")) }, tr("copyStatusBtn")),
        h("a", { class: "sj-btn", id: "sj-sms-status-link", href: "sms:" + encodeURIComponent(emgContact.phone || "") + "?body=" + encodeURIComponent(tr("statusSmsPrefix") + statusUrl) }, tr("smsStatusBtn")),
        h("a", { class: "sj-btn", id: "sj-open-status-link", href: localStatusUrl, target: "_blank", rel: "noopener" }, tr("openStatusBtn"))
      ),
      showIncidentPanel ? h("div", { class: "sj-incident-panel", id: "sj-incident-panel" },
        h("h3", {}, tr("discreetHeading")),
        h("div", { class: "sj-911-note" }, tr("call911Note")),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-inc-note" }, tr("incNoteLabel")),
          h("textarea", {
            id: "sj-inc-note",
            placeholder: tr("incNotePh"),
            oninput: (e) => { incNoteVal = e.target.value; }
          }, incNoteVal)
        ),
        h("div", { class: "sj-actions" },
          h("button", {
            type: "button",
            class: "sj-btn",
            id: "sj-inc-voice",
            onclick: () => {
              const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
              if (!SR) { toast(tr("voiceUnsupported")); return; }
              try {
                const rec = new SR();
                rec.lang = isEs() ? "es-MX" : "en-US";
                rec.interimResults = false;
                toast(tr("voiceListening"));
                rec.onresult = (ev) => {
                  const txt = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
                  if (txt) {
                    incNoteVal = (incNoteVal ? incNoteVal + " " : "") + txt;
                    render();
                  }
                };
                rec.start();
              } catch (e) {
                toast(tr("voiceUnsupported"));
              }
            }
          }, tr("voiceBtn")),
          h("label", { class: "sj-file-label" },
            tr("addIncPhotoBtn"),
            h("input", {
              type: "file",
              accept: "image/*",
              onchange: (e) => {
                const f = e.target.files && e.target.files[0];
                if (!f) return;
                resizeStripPhoto(f).then((dataUrl) => {
                  pendingIncidentPhoto = dataUrl;
                  toast(tr("photoIncident"));
                }, () => toast(tr("photoErr")));
              }
            })
          ),
          h("button", {
            type: "button",
            class: "sj-btn sj-btn-danger",
            id: "sj-log-inc-btn",
            onclick: () => {
              const st = nowStamp();
              const inc = {
                id: "INC-" + st.ms,
                atEt: st.et,
                atIso: st.iso,
                gps: job.checkIn.gps || null,
                note: String(incNoteVal || "").trim()
              };
              job.incidents.unshift(inc);
              if (pendingIncidentPhoto) {
                job.photos.push({ id: "P-" + st.ms, kind: "incident", atEt: st.et, dataUrl: pendingIncidentPhoto });
                pendingIncidentPhoto = null;
              }
              incNoteVal = "";
              saveJobs();
              toast(tr("incLogged"));
              render();
            }
          }, tr("logIncBtn"))
        ),
        emgSmsHref
          ? h("div", { class: "sj-actions" },
              h("a", { class: "sj-btn sj-btn-primary", id: "sj-emg-sms", href: emgSmsHref }, tr("smsEmgBtn")),
              h("a", { class: "sj-btn", id: "sj-emg-call", href: emgTelHref }, tr("callEmgBtn"))
            )
          : h("p", { class: "sj-lead" }, tr("noEmgWarn")),
        (job.incidents || []).length
          ? h("ul", { class: "sj-list", id: "sj-incident-list" }, job.incidents.map((i) =>
              h("li", {}, i.atEt + (i.gps ? " | GPS " + i.gps : "") + " | " + (i.note || "(logged)"))
            ))
          : null
      ) : null,
      h("h3", {}, tr("photosHeading")),
      h("div", { class: "sj-actions" },
        h("label", { class: "sj-file-label", id: "sj-before-label" },
          tr("addBeforeBtn"),
          h("input", {
            id: "sj-before-input",
            type: "file",
            accept: "image/*",
            onchange: (e) => {
              const f = e.target.files && e.target.files[0];
              if (!f) return;
              resizeStripPhoto(f).then((dataUrl) => {
                const st = nowStamp();
                job.photos.push({ id: "PB-" + st.ms, kind: "before", atEt: st.et, dataUrl });
                saveJobs();
                render();
              }, () => toast(tr("photoErr")));
            }
          })
        ),
        h("label", { class: "sj-file-label", id: "sj-after-label" },
          tr("addAfterBtn"),
          h("input", {
            id: "sj-after-input",
            type: "file",
            accept: "image/*",
            onchange: (e) => {
              const f = e.target.files && e.target.files[0];
              if (!f) return;
              resizeStripPhoto(f).then((dataUrl) => {
                const st = nowStamp();
                job.photos.push({ id: "PA-" + st.ms, kind: "after", atEt: st.et, dataUrl });
                saveJobs();
                render();
              }, () => toast(tr("photoErr")));
            }
          })
        )
      ),
      (job.photos || []).length
        ? h("div", { class: "sj-photo-grid", id: "sj-photo-grid" }, job.photos.map((p) =>
            h("div", { class: "sj-photo-item" },
              h("img", { src: p.dataUrl, alt: p.kind }),
              h("div", {}, (p.kind === "before" ? tr("photoBefore") : p.kind === "after" ? tr("photoAfter") : tr("photoIncident")) + " | " + p.atEt),
              h("button", {
                type: "button",
                class: "sj-photo-remove",
                onclick: () => {
                  job.photos = job.photos.filter((x) => x.id !== p.id);
                  saveJobs();
                  render();
                }
              }, tr("removeBtn"))
            )
          ))
        : null
    );

    // Pillar 4 Card: Flag + Private DNB + Platform Queue
    const p4Card = h("section", { class: "sj-card", id: "sj-pillar-4" },
      h("h2", {}, tr("p4Title")),
      h("p", { class: "sj-lead" }, tr("p4Lead")),
      h("div", { class: "sj-grid sj-grid-2" },
        h("div", { class: "sj-field" },
          h("label", { for: "sj-flag-cat" }, tr("flagCatLabel")),
          h("select", { id: "sj-flag-cat", onchange: (e) => { flagCatVal = e.target.value; } }, [
            ["payment", tr("flagPay")],
            ["hostile", tr("flagHostile")],
            ["bait", tr("flagBait")]
          ].map(([v, l]) => h("option", { value: v, selected: flagCatVal === v }, l)))
        ),
        h("div", { class: "sj-field" },
          h("label", { for: "sj-flag-rec" }, tr("flagRecLabel")),
          h("select", { id: "sj-flag-rec", onchange: (e) => { flagRecVal = e.target.value; } }, [
            ["prepay_100", tr("flagRecPrepay")],
            ["ban", tr("flagRecBan")]
          ].map(([v, l]) => h("option", { value: v, selected: flagRecVal === v }, l)))
        )
      ),
      h("div", { class: "sj-field" },
        h("label", { for: "sj-flag-note" }, tr("flagNoteLabel")),
        h("textarea", {
          id: "sj-flag-note",
          placeholder: tr("flagNotePh"),
          oninput: (e) => { flagNoteVal = e.target.value; }
        }, flagNoteVal)
      ),
      h("div", { class: "sj-actions" },
        h("button", {
          type: "button",
          class: "sj-btn sj-btn-warn",
          id: "sj-flag-submit",
          onclick: () => {
            const p = normPhone(job.customerPhone);
            const e = normEmail(job.customerEmail);
            const a = normAddr(job.address);
            if (!p && !e && !a) { toast(tr("flagNeedInfo")); return; }
            const st = nowStamp();
            const note = String(flagNoteVal || "").trim();
            job.flags.unshift({ id: "FLG-" + st.ms, category: flagCatVal, recommendedAction: flagRecVal, note, atEt: st.et, atIso: st.iso });
            saveJobs();
            dnbList.unshift({
              id: "DNB-" + st.ms,
              jobId: job.id,
              name: job.customerName || "",
              phone: job.customerPhone || "",
              phoneNorm: p,
              email: job.customerEmail || "",
              emailNorm: e,
              address: job.address || "",
              addrNorm: a,
              reason: flagCatVal,
              note,
              createdAt: st.et
            });
            writeLS(KEYS.dnb, dnbList);
            reviewQueue.unshift({
              id: "PRQ-" + st.ms,
              jobId: job.id,
              customerName: job.customerName || "",
              phone: job.customerPhone || "",
              email: job.customerEmail || "",
              address: job.address || "",
              reason: flagCatVal,
              recommendedAction: flagRecVal,
              note,
              status: "pending",
              createdAt: st.et
            });
            writeLS(KEYS.queue, reviewQueue);
            flagNoteVal = "";
            toast(tr("flagSaved"));
            render();
          }
        }, tr("flagBtn"))
      ),
      h("h3", {}, tr("dnbTitle") + " (" + dnbList.length + ")"),
      dnbList.length
        ? h("ul", { class: "sj-list", id: "sj-dnb-list" }, dnbList.map((d) =>
            h("li", {},
              h("div", { class: "sj-list-head" },
                h("strong", {}, flagLabel(d.reason) + " | " + (d.name || d.phone || d.address)),
                h("button", {
                  type: "button",
                  class: "sj-mini-btn",
                  onclick: () => {
                    dnbList = dnbList.filter((x) => x.id !== d.id);
                    writeLS(KEYS.dnb, dnbList);
                    render();
                  }
                }, tr("removeBtn"))
              ),
              h("div", {}, [d.phone, d.email, d.address].filter(Boolean).join(" | ")),
              d.note ? h("div", {}, d.note) : null
            )
          ))
        : h("p", { class: "sj-lead" }, tr("dnbEmpty")),
      h("h3", {}, tr("queueTitle") + " (" + reviewQueue.length + ")"),
      reviewQueue.length
        ? h("ul", { class: "sj-list", id: "sj-queue-list" }, reviewQueue.map((q) =>
            h("li", {},
              h("strong", {}, q.jobId + " | " + flagLabel(q.reason) + " | " + recLabel(q.recommendedAction)),
              h("div", {}, tr("queueStatus") + " | " + q.createdAt),
              q.note ? h("div", {}, q.note) : null
            )
          ))
        : h("p", { class: "sj-lead" }, tr("queueEmpty")),
      h("div", { class: "sj-terms-note" }, tr("termsNotice"))
    );

    // Pillar 5 Card: Pre-Unload Balance Trigger + Printable Evidence Pack
    const p5Card = h("section", { class: "sj-card", id: "sj-pillar-5" },
      h("h2", {}, tr("p5Title")),
      h("p", { class: "sj-lead" }, tr("p5Lead")),
      h("div", { class: "sj-actions" },
        h("button", {
          type: "button",
          class: "sj-btn sj-btn-primary",
          id: "sj-preunload-btn",
          onclick: () => {
            const st = nowStamp();
            activePreUnloadMsg = buildPreUnloadMessage(job);
            job.preUnloadLogs.unshift({ id: "PU-" + st.ms, atEt: st.et, atIso: st.iso, message: activePreUnloadMsg });
            saveJobs();
            toast(tr("preUnloadLogged"));
            render();
          }
        }, tr("preUnloadBtn")),
        h("button", {
          type: "button",
          class: "sj-btn",
          id: "sj-print-pack-btn",
          onclick: () => {
            renderPrintPack(job);
            toast(tr("printReady"));
            window.print();
          }
        }, tr("printPackBtn"))
      ),
      h("textarea", {
        id: "sj-preunload-msg",
        class: "sj-preview-msg",
        oninput: (e) => { activePreUnloadMsg = e.target.value; }
      }, activePreUnloadMsg),
      h("div", { class: "sj-actions" },
        h("button", {
          type: "button",
          class: "sj-btn",
          id: "sj-copy-preunload",
          onclick: () => copyText(activePreUnloadMsg, tr("msgCopied"))
        }, tr("copyMsgBtn")),
        h("a", {
          class: "sj-btn",
          id: "sj-sms-preunload",
          href: "sms:" + encodeURIComponent(job.customerPhone || "") + "?body=" + encodeURIComponent(activePreUnloadMsg)
        }, tr("smsMsgBtn")),
        h("a", {
          class: "sj-btn",
          id: "sj-email-preunload",
          href: "mailto:" + encodeURIComponent(job.customerEmail || "") + "?subject=" + encodeURIComponent(tr("preUnloadSubject") + job.id) + "&body=" + encodeURIComponent(activePreUnloadMsg)
        }, tr("emailMsgBtn"))
      ),
      (job.preUnloadLogs || []).length
        ? h("ul", { class: "sj-list", id: "sj-preunload-logs" }, job.preUnloadLogs.map((l) =>
            h("li", {}, l.atEt + " | " + l.message)
          ))
        : null
    );

    renderPrintPack(job);

    show(
      back(),
      syncBar(),
      h("h1", { id: "safe-job-title" }, tr("title")),
      h("p", { class: "muted small" }, tr("subtitle")),
      h("div", { class: "sj-wrap" }, jobBar, p1Card, p2Card, p4Card, p5Card),
      bottomBar()
    );

    if (job.checkIn && job.checkIn.arrivedAt && !job.checkIn.leftAt && job.checkIn.timerExpiresMs) {
      startTimerLoop();
    }
  }

  window.HHSafeJob = {
    view: async function () {
      render();
    },
    renderPrintPack: function () {
      loadState();
      renderPrintPack(getActiveJob());
    }
  };
})();
