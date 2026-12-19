/* Hoppy - bilingual (EN + Latin American ES) public concierge.
   Self-contained. Zero dependencies. $0/month. KLC domain links only. */
(function () {
  "use strict";
  if (window.__HH_HANDHOPPIE__) return;
  window.__HH_HANDHOPPIE__ = true;

  var PHONE_DISPLAY = "(812) 940-3556";
  var PHONE_TEL = "tel:+18129403556";
  var EMAIL = "handhop@klcautomation.net";

  var TRADES = [
    { id: "Gutters", en: "Gutters", es: "Canaletas" },
    { id: "Yard work", en: "Yard work", es: "Jardín" },
    { id: "Handyman", en: "Handyman", es: "Arreglos" },
    { id: "Cleaning", en: "Cleaning", es: "Limpieza" },
    { id: "Hauling & Junk Removal", en: "Hauling & Junk Removal", es: "Acarreo y retiro de basura" },
    { id: "Local Moving & Delivery", en: "Local Moving & Delivery", es: "Mudanzas locales y entregas" },
    { id: "Mechanics / Mobile Mechanics", en: "Mechanics / Mobile Mechanics", es: "Mecánica / Mecánico móvil" },
    { id: "Roofing", en: "Roofing", es: "Techos" },
    { id: "Concrete", en: "Concrete", es: "Concreto" },
    { id: "Fence Building", en: "Fence Building", es: "Cercas" },
    { id: "Property maintenance", en: "Property maintenance", es: "Mantenimiento" },
    { id: "Other", en: "Other", es: "Otro" }
  ];
  var TOWNS = [
    { id: "Louisville", en: "Louisville", es: "Louisville" },
    { id: "Jeffersonville", en: "Jeffersonville", es: "Jeffersonville" },
    { id: "New Albany", en: "New Albany", es: "New Albany" },
    { id: "Clarksville", en: "Clarksville", es: "Clarksville" },
    { id: "Charlestown", en: "Charlestown", es: "Charlestown" },
    { id: "Other nearby", en: "Other nearby", es: "Otra cercana" }
  ];

  var I18N = {
    en: {
      btn: "Ask Hoppy",
      ariaBtn: "Ask Hoppy, your local HandHop helper",
      ariaDialog: "Hoppy",
      close: "Close",
      headerSub: "Local HandHop helper",
      greeting: "Hey! I'm Hoppy, your local HandHop helper for Louisville and Southern Indiana. What do you need a hand with today?",
      placeholder: "Type a question…",
      send: "Send",
      chipJob: "Post a job (20 sec)",
      chipMarkup: "Why no $50 markup?",
      chipCrew: "I'm a local contractor",
      chipCall: "Call Amelia, KLC's front desk",
      pickTrade: "What do you need help with?",
      pickTown: "Which town should the crew come to?",
      openForm: "Open 20-Second Form →",
      back: "Back",
      formReady: "Perfect! I'll open the 20-second form with that already filled in. You just add your name and a short description.",
      markup: "Big lead sites charge local crews $20–$50 just for your phone number, and that fee lands in your quote. HandHop charges crews zero lead fees, so you get honest local pricing. One local crew claims the job, nobody else gets your number, and it's 100% free for homeowners.",
      crew: "Your work. Your customers. Zero lead fees. Homeowners across Southern Indiana post the work they need done. One crew nearby claims each job, and nobody else gets the homeowner's number. Always free for homeowners.",
      crewCta: "See contractor sign-up →",
      appCta: "Open the crew app →",
      call: "Amelia, KLC's automated front desk, can help you post a job or answer questions any time, day or night.",
      callCta: "Call (812) 940-3556",
      emailCta: "Email handhop@klcautomation.net",
      fallback: "I've got you. You can post a job in 20 seconds, ask why there's no $50 markup, sign up as a local contractor, or call Amelia, KLC's automated front desk, at (812) 940-3556.",
      gutters: "Need gutters cleared or repaired? Local crews on HandHop handle gutter cleaning and fixes in Louisville and Southern Indiana. Post the job in 20 seconds. It's free for homeowners, and one local crew claims it.",
      yard: "Need yard work, cleanup, or mowing? Post it on HandHop in 20 seconds. A local crew in Louisville or Southern Indiana can claim the job, and homeowners stay 100% free.",
      wash: "Need pressure washing? Choose Property maintenance (or Other) on the 20-second form and describe the driveway, siding, or patio. One local crew claims the job, and nobody else gets your number.",
      handy: "Need a handyman for a fix around the house? Post it in 20 seconds on HandHop. One local crew claims the job, and it's free for homeowners.",
      clean: "Need a cleaning crew? Post the job in 20 seconds. HandHop is free for homeowners, and only one local crew gets your number.",
      maint: "Need property maintenance? Post the job in 20 seconds and a local crew in Louisville or Southern Indiana can claim it the same day they have an open slot.",
      haul: "Need junk hauled or a cleanout? Choose Hauling & Junk Removal on the 20-second form. A local crew claims the job, and nobody else gets your number.",
      move: "Need a local move or a furniture delivery? Choose Local Moving & Delivery on the 20-second form and a nearby crew can claim it.",
      mechanic: "Need a mobile mechanic for a car that will not start, a battery, or a repair at your place? Choose Mechanics / Mobile Mechanics and post the job in 20 seconds.",
      roof: "Need a roof leak checked or shingles fixed? Choose Roofing on the 20-second form and a local crew can claim the job.",
      concrete: "Need a driveway, patio, or other concrete work? Choose Concrete on the 20-second form and a local crew can quote the job.",
      fence: "Need a fence built or repaired? Choose Fence Building on the 20-second form. It is free for homeowners, and one local crew claims it.",
      spam: "Your number stays private. One local crew claims your job. We never sell your number to a bunch of strangers, so you don't get a flood of calls.",
      reviews: "HandHop Verified Crew Reviews come only from completed HandHop jobs, so you're seeing how local crews actually did for neighbors like you.",
      area: "HandHop is for Louisville and Southern Indiana, including Jeffersonville, New Albany, Clarksville, Sellersburg, and nearby towns. Post a job in 20 seconds and a local crew can claim it.",
      spanish: "Sí! The whole HandHop site is in English and Spanish. Tap ES at the top, or keep chatting with me in Spanish anytime.",
      phone: "Call Amelia, KLC's front desk at (812) 940-3556 any time, or email handhop@klcautomation.net. You can also post a job in 20 seconds right here.",
      email: "Email us anytime at handhop@klcautomation.net, or call Amelia, KLC's automated front desk, at (812) 940-3556.",
      cost: "HandHop is 100% free for homeowners. Crews pay zero lead fees, so you don't get a hidden $20–$50 markup baked into your quote. One local crew claims the job and you get honest local pricing.",
      postFree: "Post your job free",
      recommend: "I don't pick favorites or rank crews. Post your job free on HandHop, and local crews nearby can see it. Only the crew that claims it gets your contact details and can reach out. Nobody else gets your number, and it's free for homeowners.",
      materials: "Materials are only part of the job. On top of the parts, a crew's quote can cover their labor, the trip to your home, hauling away and disposal, insurance, and standing behind the work with any guarantee they offer. Each crew sets its own fair price. Post your job free, and the local crew that claims it will give you their quote.",
      gutterEstimate: "From a photo or description, common gutter problems are often clogs from leaves, loose hangers, or a downspout that has pulled away from the gutter. This is only an estimate, and the crew confirms what's going on when they see it on site. Gutter cleaning in Louisville and Southern Indiana typically runs $150 to $275 (typical local ranges, not HandHop prices). Post your job free and add up to 5 photos of the problem, so the crew that claims it can see it before coming out.",
      how: "Tell us what you need and your town. It takes about 20 seconds. We review the request, it appears on the local board, and one nearby crew claims the job. You'll hear from that crew shortly. Homeowners stay free."
    },
    es: {
      btn: "Pregunte a Hoppy",
      ariaBtn: "Pregunte a Hoppy, su ayudante local de HandHop",
      ariaDialog: "Hoppy",
      close: "Cerrar",
      headerSub: "Ayudante local de HandHop",
      greeting: "¡Hola! Soy Hoppy, su ayudante local de HandHop en Louisville y el sur de Indiana. ¿En qué podemos ayudarle hoy?",
      placeholder: "Escriba una pregunta…",
      send: "Enviar",
      chipJob: "Publicar un trabajo (20 seg)",
      chipMarkup: "¿Por qué no hay recargo de $50?",
      chipCrew: "Tengo una cuadrilla local",
      chipCall: "Llame a Amelia, la recepción de KLC",
      pickTrade: "¿En qué necesita ayuda?",
      pickTown: "¿A qué pueblo debe ir la cuadrilla?",
      openForm: "Abrir el formulario de 20 segundos →",
      back: "Atrás",
      formReady: "¡Perfecto! Voy a abrir el formulario de 20 segundos con eso ya anotado. Solo agregue su nombre y una breve descripción.",
      markup: "Otros sitios cobran a las cuadrillas locales entre $20 y $50 solo por su número de teléfono, y ese costo termina en su cotización. HandHop no cobra cuotas por contacto, así que recibe un precio local honesto. Una sola cuadrilla local toma el trabajo, nadie más recibe su número, y para los dueños de casa es 100% gratis.",
      crew: "Tu trabajo. Tus clientes. Cero cargos por contacto. Los dueños de casa en el sur de Indiana publican los trabajos que necesitan. Una sola cuadrilla cercana toma cada trabajo, y nadie más recibe el número del cliente. Siempre gratis para dueños de casa.",
      crewCta: "Ver registro de cuadrillas →",
      appCta: "Abrir la app de cuadrillas →",
      call: "Amelia, la recepción automatizada de KLC, puede ayudarle a publicar un trabajo o resolver dudas a cualquier hora.",
      callCta: "Llamar al (812) 940-3556",
      emailCta: "Escribir a handhop@klcautomation.net",
      fallback: "Con gusto le ayudo. Puede publicar un trabajo en 20 segundos, preguntar por qué no hay recargo de $50, unirte como cuadrilla, o llamar a Amelia, la recepción automatizada de KLC, al (812) 940-3556.",
      gutters: "¿Necesita limpiar o reparar canaletas? Las cuadrillas locales en HandHop lo hacen en Louisville y el sur de Indiana. Publique el trabajo en 20 segundos. Es gratis para dueños de casa, y una sola cuadrilla local lo toma.",
      yard: "¿Necesita trabajo de jardín, limpieza del patio o corte de césped? Publíquelo en HandHop en 20 segundos. Una cuadrilla local en Louisville o el sur de Indiana puede tomar el trabajo, y para los dueños de casa es 100% gratis.",
      wash: "¿Necesita lavado a presión? Elija Mantenimiento (u Otro) en el formulario de 20 segundos y describa la entrada, la fachada o el patio. Una sola cuadrilla local toma el trabajo y nadie más recibe su número.",
      handy: "¿Necesita un arreglo en casa? Publíquelo en 20 segundos en HandHop. Una sola cuadrilla local toma el trabajo, y es gratis para dueños de casa.",
      clean: "¿Necesita una cuadrilla de limpieza? Publique el trabajo en 20 segundos. HandHop es gratis para dueños de casa, y solo una cuadrilla local recibe su número.",
      maint: "¿Necesita mantenimiento de la propiedad? Publique el trabajo en 20 segundos y una cuadrilla local en Louisville o el sur de Indiana puede tomarlo cuando tenga un horario libre.",
      haul: "¿Necesita acarreo o un vaciado? Elija Acarreo y retiro de basura en el formulario de 20 segundos. Una sola cuadrilla local toma el trabajo y nadie más recibe su número.",
      move: "¿Necesita una mudanza local o una entrega de muebles? Elija Mudanzas locales y entregas en el formulario de 20 segundos y una cuadrilla cercana puede tomarlo.",
      mechanic: "¿Necesita un mecánico móvil porque el auto no arranca, o una reparación en su casa? Elija Mecánica / Mecánico móvil y publique el trabajo en 20 segundos.",
      roof: "¿Necesita revisar una gotera o reparar tejas? Elija Techos en el formulario de 20 segundos y una cuadrilla local puede tomar el trabajo.",
      concrete: "¿Necesita trabajo de concreto en la entrada, el patio u otra losa? Elija Concreto en el formulario de 20 segundos y una cuadrilla local puede cotizarlo.",
      fence: "¿Necesita construir o reparar una cerca? Elija Cercas en el formulario de 20 segundos. Es gratis para dueños de casa, y una sola cuadrilla local lo toma.",
      spam: "Su número se queda en privado. Una sola cuadrilla local toma su trabajo. Nunca vendemos su número a un montón de desconocidos, así que no le llegan llamadas de más.",
      reviews: "Las reseñas verificadas de HandHop provienen solo de trabajos completados en HandHop, así puede ver cómo les fue de verdad a las cuadrillas locales con vecinos como usted.",
      area: "HandHop es para Louisville y el sur de Indiana, incluyendo Jeffersonville, New Albany, Clarksville, Sellersburg y pueblos cercanos. Publique un trabajo en 20 segundos y una cuadrilla local puede tomarlo.",
      spanish: "¡Sí! Todo el sitio de HandHop está en inglés y en español. Toque ES arriba, o siga hablando conmigo en español cuando quiera.",
      phone: "Llame a Amelia, la recepción de KLC, al (812) 940-3556 a cualquier hora, o escriba a handhop@klcautomation.net. También puede publicar un trabajo en 20 segundos aquí mismo.",
      email: "Escríbanos cuando quiera a handhop@klcautomation.net, o llame a Amelia, la recepción automatizada de KLC, al (812) 940-3556.",
      cost: "HandHop es 100% gratis para dueños de casa. Las cuadrillas no pagan por cada contacto, así que no le agregan un recargo oculto de $20 a $50 en la cotización. Una sola cuadrilla local toma el trabajo y recibe un precio local honesto.",
      postFree: "Publique su trabajo gratis",
      recommend: "No tengo favoritos ni clasifico cuadrillas. Publique su trabajo gratis en HandHop, y las cuadrillas locales cercanas pueden verlo. Solo la cuadrilla que lo toma recibe sus datos de contacto y puede comunicarse con usted. Nadie más recibe su número, y es gratis para dueños de casa.",
      materials: "Los materiales son solo una parte del trabajo. Además de las piezas, la cotización de una cuadrilla puede incluir la mano de obra, el viaje a su casa, el retiro y desecho de escombros, el seguro y cualquier garantía que ofrezcan. Cada cuadrilla fija su propio precio justo. Publique su trabajo gratis, y la cuadrilla local que lo tome le dará su cotización.",
      gutterEstimate: "Por una foto o una descripción, los problemas comunes de canaletas suelen ser tapones de hojas, soportes flojos o un bajante que se separó de la canaleta. Esto es solo un estimado, y la cuadrilla confirma qué pasa cuando lo ve en persona. La limpieza de canaletas en Louisville y el sur de Indiana suele costar entre $150 y $275 (rangos típicos de la zona, no precios de HandHop). Publique su trabajo gratis y agregue hasta 5 fotos del problema, para que la cuadrilla que lo tome lo vea antes de ir.",
      how: "Díganos qué necesita y su pueblo. Toma unos 20 segundos. Revisamos la solicitud, aparece en el tablero local y una cuadrilla cercana toma el trabajo. Enseguida le escribe esa cuadrilla. Para los dueños de casa es gratis."
    }
  };


  // ---------- crew mode (round 4): crew app /app/, /join/ and /features/ ----------
  // Home and /post-a-job/ stay in homeowner mode and are not changed by this block.
  var CREW_PAGE = (function () {
    var path = "";
    try { path = String(window.location.pathname || "").toLowerCase(); } catch (e) {}
    if (/^\/app(\/|$)/.test(path)) return "app";
    if (/^\/(join|features)(\/|$)/.test(path)) return "public";
    return "";
  })();

  function crewSignedIn() {
    if (CREW_PAGE !== "app") return false;
    try { return !!window.localStorage.getItem("hh-session"); } catch (e) { return false; }
  }

  var CREW = {
    en: {
      greeting: "Hey! I'm Hoppy, here to help your crew with HandHop. Ask me about claiming jobs, the free trial, alerts, booking setup, photos or releasing a job.",
      chipClaim: "How does claiming work?",
      chipTrial: "Free trial and card",
      chipAlerts: "Job alerts",
      chipBooking: "Booking setup",
      claim: "Open jobs show on your crew's job board without the homeowner's contact details. When your crew claims a job, it is yours, and no other crew can claim it. The homeowner's name, phone, email, address and photos unlock for your crew once you claim it.",
      trial: "Crews on a free trial that still has time left can claim jobs without a card. If the trial has ended, or the plan is canceled or past due, a card is needed to claim.",
      planSignedIn: "The crew plan is $99 a month, with zero lead fees. There is no cancel button in the crew app yet. To cancel, email handhop@klcautomation.net. If you cancel during your trial, you won't be charged. If you cancel after the trial, your plan stays active until the end of the month you already paid for and won't renew.",
      planPublic: "$0 per lead, no lead fees. Plan details show after you create your login.",
      noLeadFees: "HandHop charges crews zero lead fees: $0 per lead and $0 fees per job. Big lead sites charge local crews $20 to $50 just for a homeowner's phone number. On HandHop, only the crew that claims a job gets the homeowner's contact details.",
      servicesTowns: "You pick the services you take and the towns you serve when you create your crew workspace. For online booking, open Settings, then Services and hours, to pick the services customers can book and your weekly hours.",
      alerts: "Open Settings to find New lead alerts. Turn on email alerts, add your alert email and tap Save alerts. Alerts include a lead summary only until you claim it. You can also turn the alert chime on or off there.",
      booking: "Open Settings to set up online booking. Turn Online booking on, then open Services and hours to pick the services customers can book and your weekly hours. Slots are 60 minutes by default, and you can choose 30.",
      photos: "Homeowners can add up to 5 photos of the problem when they post a job. Photos stay crew-only. Only the crew that claims the job can see them. Other crews see only that photos are attached, and they unlock if that crew claims the job.",
      release: "A crew owner or admin can tap Release back to pool on a claimed job. The claim clears, your crew no longer sees the homeowner's contact details or photos, and another crew can claim the job.",
      fallback: "I can help with claiming jobs, the free trial and card, lead fees, services and towns, job alerts, booking setup, photos and releasing a job. You can also email handhop@klcautomation.net.",
      emailCta: "Email handhop@klcautomation.net"
    },
    es: {
      greeting: "¡Hola! Soy Hoppy y estoy aquí para ayudar a tu cuadrilla con HandHop. Pregúntame sobre cómo tomar trabajos, la prueba gratis, las alertas, la configuración de reservas, las fotos o cómo liberar un trabajo.",
      chipClaim: "¿Cómo tomo un trabajo?",
      chipTrial: "Prueba gratis y tarjeta",
      chipAlerts: "Alertas de solicitudes",
      chipBooking: "Configurar reservas",
      claim: "Los trabajos abiertos aparecen en el tablero de tu cuadrilla sin los datos de contacto del dueño de casa. Cuando tu cuadrilla toma un trabajo, es tuyo, y ninguna otra cuadrilla puede tomarlo. El nombre, el teléfono, el correo, la dirección y las fotos del dueño de casa se desbloquean para tu cuadrilla cuando lo tomas.",
      trial: "Las cuadrillas con una prueba gratis que todavía tiene tiempo pueden tomar trabajos sin tarjeta. Si la prueba terminó, o el plan está cancelado o con pago pendiente, se necesita una tarjeta para tomar trabajos.",
      planSignedIn: "El plan para cuadrillas cuesta $99 al mes, sin cargos por contacto. Todavía no hay un botón para cancelar en la app de cuadrillas. Para cancelar, escribe a handhop@klcautomation.net. Si cancelas durante tu prueba, no se te cobrará. Si cancelas después de la prueba, tu plan sigue activo hasta el final del mes que ya pagaste y no se renovará.",
      planPublic: "$0 por contacto, sin cargos por contacto. Los detalles del plan aparecen después de crear tu acceso.",
      noLeadFees: "HandHop no cobra a las cuadrillas por contacto: $0 por contacto y $0 por trabajo. Otros sitios cobran a las cuadrillas locales entre $20 y $50 solo por el número de teléfono de un dueño de casa. En HandHop, solo la cuadrilla que toma un trabajo recibe los datos de contacto del dueño de casa.",
      servicesTowns: "Eliges los servicios que haces y los pueblos donde trabajas cuando creas el espacio de trabajo de tu cuadrilla. Para las reservas en línea, abre Ajustes y luego Servicios y horario para elegir los servicios que los clientes pueden reservar y tu horario semanal.",
      alerts: "Abre Ajustes para encontrar Alertas de solicitudes. Activa las alertas por correo, agrega tu correo para alertas y toca Guardar alertas. Las alertas incluyen solo un resumen de la solicitud hasta que la tomas. Ahí también puedes activar o desactivar el sonido de alerta.",
      booking: "Abre Ajustes para preparar las reservas en línea. Activa las reservas en línea y luego abre Servicios y horario para elegir los servicios que los clientes pueden reservar y tu horario semanal. Los espacios son de 60 minutos por defecto, y puedes elegir 30.",
      photos: "Los dueños de casa pueden agregar hasta 5 fotos del problema cuando publican un trabajo. Las fotos son solo para cuadrillas. Solo la cuadrilla que toma el trabajo puede verlas. Las demás cuadrillas solo ven que hay fotos adjuntas, y se desbloquean si esa cuadrilla toma el trabajo.",
      release: "El dueño o un administrador de la cuadrilla puede tocar Liberar solicitud en un trabajo tomado. El trabajo queda libre, tu cuadrilla deja de ver los datos de contacto y las fotos del dueño de casa, y otra cuadrilla puede tomarlo.",
      fallback: "Puedo ayudarte con cómo tomar trabajos, la prueba gratis y la tarjeta, los cargos por contacto, los servicios y pueblos, las alertas de trabajos, la configuración de reservas, las fotos y cómo liberar un trabajo. También puedes escribir a handhop@klcautomation.net.",
      emailCta: "Escribir a handhop@klcautomation.net"
    }
  };

  function tc(key) {
    var pack = CREW[state.lang] || CREW.en;
    return pack[key] != null ? pack[key] : CREW.en[key];
  }

  function crewChips() {
    state.mode = "crew-home";
    clearActions();
    crewChipsAppend();
  }

  function crewChipsAppend() {
    addChip(tc("chipClaim"), "crewq:claim");
    addChip(tc("chipTrial"), "crewq:trial");
    addChip(tc("chipAlerts"), "crewq:alerts");
    addChip(tc("chipBooking"), "crewq:booking");
  }

  function crewAnswer(key) {
    addMsg(tc(key), "bot");
    state.mode = "crew-answer";
    clearActions();
    addLink(tc("emailCta"), "mailto:" + EMAIL, false);
    crewChipsAppend();
  }

  function answerCrewText(raw) {
    var q = norm(raw);
    if (!q) return "fallback";
    if (has(q, ["release", "give back", "back to pool", "back to the pool", "liberar", "libero", "devolver el trabajo", "regresar el trabajo"])) return "release";
    if (has(q, ["photo", "picture", "image", "foto"])) return "photos";
    if (has(q, ["cancel"])) return crewSignedIn() ? "planSignedIn" : "planPublic";
    if (has(q, ["trial", "prueba", "card", "tarjeta"])) return "trial";
    if (has(q, ["price", "pricing", "cost", "plan", "subscription", "how much", "$99", "$49", "precio", "costo", "cuanto", "cuánto", "cuesta", "suscripcion", "suscripción", "mensual"])) return crewSignedIn() ? "planSignedIn" : "planPublic";
    if (has(q, ["lead fee", "per lead", "per-lead", "fee", "cargo", "cobran por", "por contacto"])) return "noLeadFees";
    if (has(q, ["booking", "book", "hours", "reserva", "horario"])) return "booking";
    if (has(q, ["alert", "notification", "notify", "alerta", "aviso", "notificacion", "notificación"])) return "alerts";
    if (has(q, ["service", "town", "area", "servicio", "pueblo", "zona"])) return "servicesTowns";
    if (has(q, ["claim", "unlock", "contact", "phone number", "tomar", "tomo", "reclamar", "desbloque", "contacto", "numero", "número"])) return "claim";
    return "fallback";
  }

  var state = {
    open: false,
    mode: "home",
    trade: "",
    town: "",
    lang: "en"
  };

  function getLang() {
    try {
      var g = window.HH_I18N && window.HH_I18N.getLang;
      var v = typeof g === "function" ? g.call(window.HH_I18N) : "";
      return v === "es" ? "es" : "en";
    } catch (e) {
      return "en";
    }
  }

  function t(key) {
    var pack = I18N[state.lang] || I18N.en;
    return pack[key] != null ? pack[key] : (I18N.en[key] || key);
  }

  function el(id) { return document.getElementById(id); }

  function tradeLabel(id) {
    for (var i = 0; i < TRADES.length; i++) if (TRADES[i].id === id) return TRADES[i][state.lang] || TRADES[i].en;
    return id;
  }
  function townLabel(id) {
    for (var i = 0; i < TOWNS.length; i++) if (TOWNS[i].id === id) return TOWNS[i][state.lang] || TOWNS[i].en;
    return id;
  }

  function css() {
    if (CREW_PAGE === "app") {
      // The crew app blocks inline styles, so load the same styles from a file.
      document.documentElement.classList.add("hh-hoppie-crew-app");
      if (!document.getElementById("hh-handhoppie-css")) {
        var l = document.createElement("link");
        l.id = "hh-handhoppie-css";
        l.rel = "stylesheet";
        l.href = "/handhoppie.css?v=20261216g";
        document.head.appendChild(l);
      }
      return;
    }
    var s = document.createElement("style");
    s.id = "hh-handhoppie-css";
    s.textContent = [
      "html.hh-hoppie-pad { padding-bottom: 5.5rem; }",
      CREW_PAGE === "app" ? "#hh-handhoppie-btn, #hh-handhoppie-drawer { bottom: calc(80px + env(safe-area-inset-bottom, 0px)); }" : "",
      "#hh-handhoppie-btn,#hh-handhoppie-drawer,#hh-handhoppie-drawer * { box-sizing: border-box; }",
      "#hh-handhoppie-btn {",
      "  position: fixed; z-index: 9999;",
      "  right: calc(16px + env(safe-area-inset-right, 0px));",
      "  bottom: calc(16px + env(safe-area-inset-bottom, 0px));",
      "  display: inline-flex; align-items: center; gap: 0.55rem;",
      "  margin: 0; padding: 0.45rem 0.9rem 0.45rem 0.45rem;",
      "  border: 1px solid #f3ece3; border-radius: 999px;",
      "  background: linear-gradient(180deg, #9b1c1c 0%, #8f1d1d 100%);",
      "  color: #fdf7e7; font: 600 0.95rem/1.1 var(--sans, 'Source Sans Pro', 'Segoe UI', system-ui, sans-serif);",
      "  letter-spacing: 0.01em; cursor: pointer;",
      "  box-shadow: 0 8px 24px rgba(80, 18, 18, 0.35), 0 0 0 1px rgba(253, 247, 231, 0.35) inset;",
      "  max-width: calc(100vw - 32px);",
      "}",
      "#hh-handhoppie-btn:hover { background: linear-gradient(180deg, #a52424 0%, #7a1818 100%); }",
      "#hh-handhoppie-btn:focus-visible { outline: 3px solid #fdf7e7; outline-offset: 3px; }",
      "#hh-handhoppie-btn[hidden] { display: none !important; }",
      "#hh-handhoppie-btn .hh-hop-mark { width: 32px; height: 32px; flex: none; display: block; }",
      "#hh-handhoppie-btn .hh-hop-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
      "#hh-handhoppie-drawer {",
      "  position: fixed; z-index: 10000;",
      "  right: calc(16px + env(safe-area-inset-right, 0px));",
      "  bottom: calc(16px + env(safe-area-inset-bottom, 0px));",
      "  width: min(392px, calc(100vw - 24px));",
      "  max-height: min(640px, calc(100dvh - 24px - env(safe-area-inset-top, 0px)));",
      "  display: flex; flex-direction: column;",
      "  background: #fffdf9; color: #1a1210;",
      "  border: 1px solid #e4d8cc; border-radius: 18px;",
      "  box-shadow: 0 18px 48px rgba(26, 18, 16, 0.28), 0 0 0 1px rgba(253, 247, 231, 0.8) inset;",
      "  overflow: hidden; font: 1rem/1.45 var(--sans, 'Source Sans Pro', 'Segoe UI', system-ui, sans-serif);",
      "}",
      "#hh-handhoppie-drawer[hidden] { display: none !important; }",
      "#hh-handhoppie-drawer .hh-hop-head {",
      "  display: flex; align-items: center; gap: 0.65rem;",
      "  padding: 0.7rem 0.75rem 0.7rem 0.9rem;",
      "  background: linear-gradient(180deg, #9b1c1c 0%, #8f1d1d 100%);",
      "  color: #fdf7e7; flex: none;",
      "}",
      "#hh-handhoppie-drawer .hh-hop-head .hh-hop-mark { width: 36px; height: 36px; flex: none; }",
      "#hh-handhoppie-drawer .hh-hop-id { min-width: 0; flex: 1; }",
      "#hh-handhoppie-drawer .hh-hop-name { font-weight: 700; font-size: 1.02rem; letter-spacing: 0.01em; }",
      "#hh-handhoppie-drawer .hh-hop-sub { font-size: 0.78rem; opacity: 0.9; }",
      "#hh-handhoppie-close {",
      "  appearance: none; border: 0; background: rgba(253,247,231,0.14);",
      "  color: #fdf7e7; width: 36px; height: 36px; border-radius: 999px;",
      "  font-size: 1.35rem; line-height: 1; cursor: pointer; flex: none;",
      "}",
      "#hh-handhoppie-close:hover, #hh-handhoppie-close:focus-visible { background: rgba(253,247,231,0.28); }",
      "#hh-handhoppie-close:focus-visible { outline: 2px solid #fdf7e7; outline-offset: 2px; }",
      "#hh-handhoppie-log {",
      "  flex: 1 1 auto; overflow-y: auto; padding: 0.85rem 0.85rem 0.4rem;",
      "  display: flex; flex-direction: column; gap: 0.65rem;",
      "  min-height: 140px;",
      "}",
      "#hh-handhoppie-drawer .hh-hop-msg {",
      "  max-width: 100%; margin: 0; padding: 0.7rem 0.85rem;",
      "  border-radius: 14px; background: #f3ece3; color: #1a1210;",
      "}",
      "#hh-handhoppie-drawer .hh-hop-msg.is-user {",
      "  align-self: flex-end; background: #8f1d1d; color: #fdf7e7;",
      "  border-bottom-right-radius: 6px;",
      "}",
      "#hh-handhoppie-drawer .hh-hop-msg.is-bot { border-bottom-left-radius: 6px; }",
      "#hh-handhoppie-actions { padding: 0.15rem 0.85rem 0.55rem; display: flex; flex-wrap: wrap; gap: 0.4rem; flex: none; }",
      "#hh-handhoppie-drawer .hh-hop-chip,",
      "#hh-handhoppie-drawer .hh-hop-cta {",
      "  appearance: none; display: inline-flex; align-items: center; justify-content: center;",
      "  margin: 0; padding: 0.42rem 0.7rem; border-radius: 999px; cursor: pointer;",
      "  font: 600 0.86rem/1.2 inherit; text-decoration: none; text-align: center;",
      "  border: 1px solid #e4d8cc; background: #fffdf9; color: #8f1d1d;",
      "}",
      "#hh-handhoppie-drawer .hh-hop-chip:hover, #hh-handhoppie-drawer .hh-hop-cta:hover { background: #fdf7e7; }",
      "#hh-handhoppie-drawer .hh-hop-chip:focus-visible, #hh-handhoppie-drawer .hh-hop-cta:focus-visible,",
      "#hh-handhoppie-send:focus-visible, #hh-handhoppie-input:focus-visible { outline: 2px solid #8f1d1d; outline-offset: 2px; }",
      "#hh-handhoppie-drawer .hh-hop-cta {",
      "  background: #8f1d1d; color: #fdf7e7; border-color: #8f1d1d; font-weight: 700;",
      "  width: 100%; padding: 0.7rem 0.85rem; border-radius: 12px;",
      "}",
      "#hh-handhoppie-drawer .hh-hop-cta.hh-hop-secondary { background: #fffdf9; color: #8f1d1d; }",
      "#hh-handhoppie-form {",
      "  display: flex; gap: 0.4rem; padding: 0.55rem 0.75rem calc(0.7rem + env(safe-area-inset-bottom, 0px));",
      "  border-top: 1px solid #e4d8cc; background: #fffdf9; flex: none;",
      "}",
      "#hh-handhoppie-input {",
      "  flex: 1; min-width: 0; margin: 0; padding: 0.6rem 0.75rem;",
      "  border: 1px solid #e4d8cc; border-radius: 12px; background: #fff; color: #1a1210;",
      "  font: inherit; font-size: 1rem;",
      "}",
      "#hh-handhoppie-send {",
      "  appearance: none; border: 0; border-radius: 12px; padding: 0.6rem 0.85rem;",
      "  background: #8f1d1d; color: #fdf7e7; font: 700 0.9rem/1 inherit; cursor: pointer; flex: none;",
      "}",
      "#hh-handhoppie-send:hover { background: #7a1818; }",
      "@media (max-width: 420px) {",
      "  #hh-handhoppie-drawer {",
      "    right: 12px; left: 12px; width: auto;",
      "    bottom: calc(12px + env(safe-area-inset-bottom, 0px));",
      "    max-height: calc(100dvh - 16px - env(safe-area-inset-top, 0px));",
      "  }",
      "}",
      "@media (prefers-reduced-motion: reduce) {",
      "  #hh-handhoppie-btn, #hh-handhoppie-drawer { transition: none; }",
      "}"
    ].join("");
    document.head.appendChild(s);
  }

  function markSvg() {
    return '<svg class="hh-hop-mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
      '<circle cx="20" cy="20" r="19" fill="#fdf7e7"/>' +
      '<path d="M13 29V12.5h3.3v6.2h7.4V12.5H27V29h-3.3v-6.7h-7.4V29H13z" fill="#8f1d1d"/>' +
      '<path d="M29.2 8.2c2.2 1 3.6 2.8 3.8 5.2" fill="none" stroke="#8f1d1d" stroke-width="1.8" stroke-linecap="round"/>' +
      '<circle cx="33.2" cy="7.4" r="1.35" fill="#8f1d1d"/>' +
      "</svg>";
  }

  // Crew app: keep the launcher and chat panel above the RATES ticker and the bottom nav.
  function placeCrewApp() {
    if (CREW_PAGE !== "app") return;
    var gap = 10;
    function vis(e) {
      if (!e || e.hidden) return false;
      var cs = window.getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      var r = e.getBoundingClientRect();
      return r.height > 0 && r.width > 0;
    }
    function place() {
      var nav = document.querySelector("nav.bar, .bar");
      var ticker = document.getElementById("hh-rates-ticker");
      var navOn = vis(nav), tickOn = vis(ticker);
      var px = 0;
      // The bottom-most fixed bar carries the safe-area padding, so its height already includes it.
      if (navOn) px += Math.ceil(nav.getBoundingClientRect().height);
      if (tickOn) px += Math.ceil(ticker.getBoundingClientRect().height);
      var val = (navOn || tickOn)
        ? (px + gap) + "px"
        : "calc(16px + env(safe-area-inset-bottom, 0px))";
      document.documentElement.style.setProperty("--hh-hop-bottom", val);
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("hashchange", function () { setTimeout(place, 50); });
    window.addEventListener("orientationchange", function () { setTimeout(place, 150); });
    try {
      var ro = new ResizeObserver(place);
      var t = document.getElementById("hh-rates-ticker"); if (t) ro.observe(t);
      var n = document.querySelector("nav.bar, .bar"); if (n) ro.observe(n);
      ro.observe(document.body);
    } catch (e) {}
    if (window.MutationObserver) {
      new MutationObserver(place).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
      new MutationObserver(place).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
    }
    setInterval(place, 1000);
  }

  function build() {
    css();
    document.documentElement.classList.add("hh-hoppie-pad");

    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "hh-handhoppie-btn";
    btn.innerHTML = markSvg() + '<span class="hh-hop-label"></span>';
    btn.addEventListener("click", openDrawer);

    var drawer = document.createElement("div");
    drawer.id = "hh-handhoppie-drawer";
    drawer.hidden = true;
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-label", "Hoppy");
    drawer.setAttribute("aria-labelledby", "hh-handhoppie-title");
    drawer.innerHTML =
      '<div class="hh-hop-head">' +
        markSvg() +
        '<div class="hh-hop-id"><div class="hh-hop-name" id="hh-handhoppie-title">Hoppy</div>' +
        '<div class="hh-hop-sub" id="hh-handhoppie-sub"></div></div>' +
        '<button type="button" id="hh-handhoppie-close" aria-label="Close">×</button>' +
      "</div>" +
      '<div id="hh-handhoppie-log" aria-live="polite"></div>' +
      '<div id="hh-handhoppie-actions"></div>' +
      '<form id="hh-handhoppie-form" autocomplete="off">' +
        (CREW_PAGE === "app" ? '<label class="skip hh-hop-skip" for="hh-handhoppie-input">Question</label>' : '<label class="skip" for="hh-handhoppie-input" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;">Question</label>') +
        '<input id="hh-handhoppie-input" name="q" type="text" maxlength="400" enterkeyhint="send">' +
        '<button type="submit" id="hh-handhoppie-send"></button>' +
      "</form>";

    document.body.appendChild(btn);
    document.body.appendChild(drawer);

    el("hh-handhoppie-close").addEventListener("click", closeDrawer);
    el("hh-handhoppie-form").addEventListener("submit", onSubmit);
    el("hh-handhoppie-actions").addEventListener("click", onActionClick);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && state.open) {
        e.preventDefault();
        closeDrawer();
      }
    });

    paintChrome();
    resetChat(false);
  }

  function paintChrome() {
    state.lang = getLang();
    var btn = el("hh-handhoppie-btn");
    var label = btn && btn.querySelector(".hh-hop-label");
    if (label) label.textContent = t("btn");
    if (btn) btn.setAttribute("aria-label", t("ariaBtn"));
    if (btn) btn.setAttribute("aria-expanded", state.open ? "true" : "false");
    var drawer = el("hh-handhoppie-drawer");
    if (drawer) drawer.setAttribute("aria-label", t("ariaDialog"));
    var sub = el("hh-handhoppie-sub");
    if (sub) sub.textContent = t("headerSub");
    var close = el("hh-handhoppie-close");
    if (close) close.setAttribute("aria-label", t("close"));
    var input = el("hh-handhoppie-input");
    if (input) input.setAttribute("placeholder", t("placeholder"));
    var send = el("hh-handhoppie-send");
    if (send) send.textContent = t("send");
    paintActions();
  }

  function openDrawer() {
    state.open = true;
    var drawer = el("hh-handhoppie-drawer");
    var btn = el("hh-handhoppie-btn");
    if (drawer) drawer.hidden = false;
    if (btn) btn.hidden = true;
    paintChrome();
    var log = el("hh-handhoppie-log");
    if (log) log.scrollTop = log.scrollHeight;
    var input = el("hh-handhoppie-input");
    if (input) {
      try { input.focus(); } catch (e) {}
    }
  }

  function closeDrawer() {
    state.open = false;
    var drawer = el("hh-handhoppie-drawer");
    var btn = el("hh-handhoppie-btn");
    if (drawer) drawer.hidden = true;
    if (btn) {
      btn.hidden = false;
      try { btn.focus(); } catch (e) {}
    }
    paintChrome();
  }

  function addMsg(text, who) {
    var log = el("hh-handhoppie-log");
    if (!log || !text) return;
    var p = document.createElement("p");
    p.className = "hh-hop-msg is-" + (who || "bot");
    p.textContent = text;
    log.appendChild(p);
    log.scrollTop = log.scrollHeight;
  }

  function clearActions() {
    var box = el("hh-handhoppie-actions");
    if (box) box.innerHTML = "";
  }

  function addChip(label, action, primary) {
    var box = el("hh-handhoppie-actions");
    if (!box) return;
    var b = document.createElement("button");
    b.type = "button";
    b.className = primary ? "hh-hop-cta" : "hh-hop-chip";
    b.textContent = label;
    b.setAttribute("data-hh-act", action);
    box.appendChild(b);
  }

  function addLink(label, href, primary) {
    var box = el("hh-handhoppie-actions");
    if (!box) return;
    var a = document.createElement("a");
    a.className = primary ? "hh-hop-cta" : "hh-hop-cta hh-hop-secondary";
    a.textContent = label;
    a.href = href;
    if (href.indexOf("tel:") === 0 || href.indexOf("mailto:") === 0) {
      a.rel = "nofollow";
    }
    box.appendChild(a);
  }

  function homeChips() {
    state.mode = "home";
    state.trade = "";
    state.town = "";
    clearActions();
    addChip(t("chipJob"), "job");
    addChip(t("chipMarkup"), "markup");
    addChip(t("chipCrew"), "crew");
    addChip(t("chipCall"), "call");
  }

  function tradeChips() {
    state.mode = "job-trade";
    clearActions();
    for (var i = 0; i < TRADES.length; i++) {
      addChip(TRADES[i][state.lang] || TRADES[i].en, "trade:" + TRADES[i].id);
    }
    addChip(t("back"), "home");
  }

  function townChips() {
    state.mode = "job-town";
    clearActions();
    for (var i = 0; i < TOWNS.length; i++) {
      addChip(TOWNS[i][state.lang] || TOWNS[i].en, "town:" + TOWNS[i].id);
    }
    addChip(t("back"), "job-back");
  }

  function formCtas() {
    state.mode = "job-ready";
    clearActions();
    addLink(t("openForm"), jobFormUrl(), true);
    addChip(t("back"), "job");
  }

  function jobFormUrl() {
    var lang = state.lang === "es" ? "es" : "en";
    var url = "/post-a-job/?lang=" + encodeURIComponent(lang);
    if (state.trade) url += "&type=" + encodeURIComponent(state.trade);
    if (state.town) url += "&town=" + encodeURIComponent(state.town);
    return url;
  }

  function paintActions() {
    if (CREW_PAGE && state.mode === "crew-home") crewChips();
    else if (CREW_PAGE && state.mode === "crew-answer") {
      clearActions();
      addLink(tc("emailCta"), "mailto:" + EMAIL, false);
      crewChipsAppend();
    }
    else if (state.mode === "job-trade") tradeChips();
    else if (state.mode === "job-town") townChips();
    else if (state.mode === "job-ready") formCtas();
    else if (state.mode === "markup") {
      clearActions();
      addChip(t("chipJob"), "job");
      addChip(t("chipCall"), "call");
    } else if (state.mode === "crew") {
      clearActions();
      addLink(t("crewCta"), "/#contractors", true);
      addLink(t("appCta"), "/app/", false);
    } else if (state.mode === "call") {
      clearActions();
      addLink(t("callCta"), PHONE_TEL, true);
      addLink(t("emailCta"), "mailto:" + EMAIL, false);
    } else {
      homeChips();
    }
  }

  function resetChat(openAfter) {
    var log = el("hh-handhoppie-log");
    if (log) log.innerHTML = "";
    state.mode = "home";
    state.trade = "";
    state.town = "";
    if (CREW_PAGE) {
      addMsg(tc("greeting"), "bot");
      crewChips();
    } else {
      addMsg(t("greeting"), "bot");
      homeChips();
    }
    if (openAfter) openDrawer();
  }

  function onActionClick(e) {
    var node = e.target && e.target.closest ? e.target.closest("[data-hh-act]") : null;
    if (!node) return;
    e.preventDefault();
    handleAct(node.getAttribute("data-hh-act"), true);
  }

  function handleAct(act, fromChip) {
    if (!act) return;
    if (CREW_PAGE && act.indexOf("crewq:") === 0) {
      var key = act.slice(6);
      if (fromChip) addMsg(tc("chip" + key.charAt(0).toUpperCase() + key.slice(1)), "user");
      crewAnswer(key);
      return;
    }
    if (act === "home") {
      if (fromChip) addMsg(t("back"), "user");
      addMsg(t("greeting"), "bot");
      homeChips();
      return;
    }
    if (act === "job" || act === "job-back") {
      if (fromChip && act === "job") addMsg(t("chipJob"), "user");
      state.town = "";
      if (act === "job-back") state.trade = "";
      addMsg(t("pickTrade"), "bot");
      tradeChips();
      return;
    }
    if (act.indexOf("trade:") === 0) {
      state.trade = act.slice(6);
      if (fromChip) addMsg(tradeLabel(state.trade), "user");
      addMsg(t("pickTown"), "bot");
      townChips();
      return;
    }
    if (act.indexOf("town:") === 0) {
      state.town = act.slice(5);
      if (fromChip) addMsg(townLabel(state.town), "user");
      addMsg(t("formReady"), "bot");
      formCtas();
      return;
    }
    if (act === "markup") {
      if (fromChip) addMsg(t("chipMarkup"), "user");
      addMsg(t("markup"), "bot");
      state.mode = "markup";
      paintActions();
      return;
    }
    if (act === "crew") {
      if (fromChip) addMsg(t("chipCrew"), "user");
      addMsg(t("crew"), "bot");
      state.mode = "crew";
      paintActions();
      return;
    }
    if (act === "call") {
      if (fromChip) addMsg(t("chipCall"), "user");
      addMsg(t("call"), "bot");
      state.mode = "call";
      paintActions();
      return;
    }
  }

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[¿?¡!.,]/g, " ").replace(/\s+/g, " ").trim();
  }

  function has(s, words) {
    for (var i = 0; i < words.length; i++) if (s.indexOf(words[i]) !== -1) return true;
    return false;
  }

  function answerFreeText(raw) {
    var q = norm(raw);
    if (!q) return null;

    if (has(q, ["post a job", "post job", "20 sec", "20-second", "20 segundos", "publicar", "publica un trabajo", "publicar un trabajo"])) {
      return { text: t("pickTrade"), after: "job-silent" };
    }
    if (has(q, ["markup", "lead fee", "lead-fee", "recargo", "cuota", "$50", "50 dollar", "50 dólares", "50 dolares"])) {
      return { text: t("markup"), after: "markup" };
    }
    // Homeowner questions that mention "contractor" must be answered before the crew sign-up check below.
    if (has(q, ["recommend", "recomend", "recomiend", "sugier", "best contractor", "best company", "best gutter", "good contractor", "who should i hire", "who should i call for", "suggest a", "sugerir", "sugiere", "sugieres", "mejor contratista", "mejor empresa", "mejor compania", "mejor compañía", "a quien contrato", "a quién contrato", "quien me puede", "quién me puede"])) {
      return { text: t("recommend"), after: "post-free" };
    }
    if (has(q, ["material", "materiales"]) && has(q, ["contractor", "contratista", "crew", "cuadrilla", "charge", "charges", "labor", "quote", "cobra", "cobran", "mano de obra", "cotiz"])) {
      return { text: t("materials"), after: "post-free" };
    }
    if (has(q, ["gutter", "canaleta", "downspout", "bajante"]) && has(q, ["cost", "price", "how much", "photo", "picture", "image", "estimate", "broken", "wrong with", "diagnos", "cuanto", "cuánto", "cuesta", "costo", "precio", "foto", "imagen", "estimado", "rota", "roto", "que tiene", "qué tiene", "que le pasa", "qué le pasa", "que pasa", "qué pasa"])) {
      return { text: t("gutterEstimate"), after: "post-free", trade: "Gutters" };
    }
    if (has(q, ["contractor", "contratista", "join as a crew", "join as crew", "tengo una cuadrilla", "somos una cuadrilla", "tenemos una cuadrilla", "we're a crew", "we are a crew", "we’re a crew", "founding", "fundador", "crew app", "sign up", "signup", "registr", "trial", "prueba", "$49", "$99", "49/mo", "99/mo"])) {
      return { text: t("crew"), after: "crew" };
    }
    if (has(q, ["24/7", "24-7", "front desk", "amelia", "phone", "call", "llamar", "llama", "telefono", "teléfono", "812", "940-3556", "9403556"])) {
      return { text: t("phone"), after: "call" };
    }
    if (has(q, ["email", "correo", "@", "handhop@"])) {
      return { text: t("email"), after: "call" };
    }
    if (has(q, ["pressure wash", "pressure washing", "power wash", "power washing", "lavado a presion", "lavado a presión", "hidrolav"])) {
      return { text: t("wash"), after: "job-offer" };
    }
    if (has(q, ["mechanic", "mecánico", "mecanico", "auto repair", "car repair", "mobile mechanic", "mecánico móvil", "mecanico movil"])) {
      return { text: t("mechanic"), after: "job-offer", trade: "Mechanics / Mobile Mechanics" };
    }
    if (has(q, ["roof", "roofer", "roofing", "shingle", "techo", "techos", "gotera"])) {
      return { text: t("roof"), after: "job-offer", trade: "Roofing" };
    }
    if (has(q, ["concrete", "flatwork", "concreto", "cement"])) {
      return { text: t("concrete"), after: "job-offer", trade: "Concrete" };
    }
    if (has(q, ["fence", "fencing", "cerca", "cercas"])) {
      return { text: t("fence"), after: "job-offer", trade: "Fence Building" };
    }
    if (has(q, ["haul", "junk", "acarreo", "escombro", "cleanout", "clean-out"])) {
      return { text: t("haul"), after: "job-offer", trade: "Hauling & Junk Removal" };
    }
    if (has(q, ["moving", "movers", "delivery", "mudanza", "entrega"])) {
      return { text: t("move"), after: "job-offer", trade: "Local Moving & Delivery" };
    }
    if (has(q, ["gutter", "canaleta"])) {
      return { text: t("gutters"), after: "job-offer", trade: "Gutters" };
    }
    if (has(q, ["yard", "lawn", "mow", "jardin", "jardín", "cesped", "césped"])) {
      return { text: t("yard"), after: "job-offer", trade: "Yard work" };
    }
    if (has(q, ["handyman", "arreglo", "arreglar", "fix", "repair", "repar"])) {
      return { text: t("handy"), after: "job-offer", trade: "Handyman" };
    }
    if (has(q, ["clean", "limpieza", "limpiar"])) {
      return { text: t("clean"), after: "job-offer", trade: "Cleaning" };
    }
    if (has(q, ["maintenance", "mantenimiento", "property"])) {
      return { text: t("maint"), after: "job-offer", trade: "Property maintenance" };
    }
    if (has(q, ["free", "cost", "price", "pricing", "fee", "gratis", "costo", "precio", "cuanto", "cuánto"])) {
      return { text: t("cost"), after: "markup" };
    }
    if (has(q, ["spam", "stranger", "privacy", "private", "sell my number", "sold", "desconocido", "privado", "privacidad", "venden", "vender"])) {
      return { text: t("spam"), after: "home" };
    }
    if (has(q, ["review", "rating", "reseña", "resena", "calific"])) {
      return { text: t("reviews"), after: "home" };
    }
    if (has(q, ["spanish", "espanol", "español", "ingles", "inglés", "language", "idioma"])) {
      return { text: t("spanish"), after: "home" };
    }
    if (has(q, ["louisville", "jeffersonville", "new albany", "clarksville", "charlestown", "sellersburg", "southern indiana", "sur de indiana", "area", "área", "town", "pueblo"])) {
      return { text: t("area"), after: "job-offer" };
    }
    if (has(q, ["how it work", "how does it", "como funciona", "cómo funciona", "how do i", "como puedo", "cómo puedo"])) {
      return { text: t("how"), after: "job-offer" };
    }
    return { text: t("fallback"), after: "home" };
  }

  function applyAfter(hit) {
    if (!hit) return;
    if (hit.trade) state.trade = hit.trade;
    if (hit.after === "job-silent" || hit.after === "job-offer") {
      if (hit.after === "job-offer") {
        clearActions();
        addChip(t("chipJob"), "job");
        state.mode = "home";
      } else {
        tradeChips();
      }
    } else if (hit.after === "post-free") {
      clearActions();
      addLink(t("postFree"), jobFormUrl(), true);
      state.mode = "home";
    } else if (hit.after === "markup") {
      state.mode = "markup";
      paintActions();
    } else if (hit.after === "crew") {
      state.mode = "crew";
      paintActions();
    } else if (hit.after === "call") {
      state.mode = "call";
      paintActions();
    } else {
      homeChips();
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    var input = el("hh-handhoppie-input");
    var raw = input ? String(input.value || "").trim() : "";
    if (!raw) return;
    if (input) input.value = "";
    addMsg(raw, "user");
    if (CREW_PAGE) {
      crewAnswer(answerCrewText(raw));
      return;
    }
    var hit = answerFreeText(raw) || { text: t("fallback"), after: "home" };
    addMsg(hit.text, "bot");
    applyAfter(hit);
  }

  function boot() {
    if (el("hh-handhoppie-btn")) return;
    build();
    placeCrewApp();
    try {
      if (window.HH_I18N && typeof window.HH_I18N.onChange === "function") {
        window.HH_I18N.onChange(function () {
          paintChrome();
        });
      }
    } catch (e) {}
    document.addEventListener("hh:langchange", function () { paintChrome(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
