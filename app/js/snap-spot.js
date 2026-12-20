/* HandHop Crew: Snap and Spot (Foto y Detecta).
   Crew-only photo-to-parts, typical local estimate ranges, and suggested upgrades.
   Calls hh-photo-spot Edge Function when signed in and configured; falls back cleanly to the
   structured Louisville and Southern Indiana local catalog when offline or not yet configured. */
(function () {
  "use strict";

  const A = () => window.HHAppAPI;
  const isEs = () => {
    try { return !!(window.HH_I18N && window.HH_I18N.getLang && window.HH_I18N.getLang() === "es"); }
    catch (e) { return false; }
  };

  const COPY = {
    en: {
      title: "Snap and Spot",
      subtitle: "Crew-only photo check for likely parts, typical local estimate ranges, and upgrade options.",
      step1Title: "1. Photo and job details",
      step1Lead: "Snap a photo of the equipment or problem area. Photos are resized on this phone and GPS location data is removed.",
      pickPhoto: "Take or pick a photo",
      changePhoto: "Change photo",
      clearPhoto: "Remove",
      photoReady: "Photo ready",
      photoStripped: "Resized on device, EXIF location removed.",
      photoErr: "Could not read that photo. Please try another image.",
      tradeLabel: "Equipment or job type",
      tradeAuto: "Auto-detect from photo (or pick below)",
      notesLabel: "Quick crew notes (optional)",
      notesPlaceholder: "Example: rust near bottom drain valve, 12-year-old tank, slow drip",
      runBtn: "Check photo and build estimate",
      runningBtn: "Checking photo...",
      step2Title: "2. Parts, local range, and upgrades",
      badgeLive: "Photo check match",
      badgeLocal: "Local catalog checklist",
      fallbackNote: "Live photo lookup is offline right now, so we loaded the local parts and upgrade checklist. Confirm the job type below and adjust any price.",
      rangeLabel: "Typical local range, crew sets final price",
      basePriceLabel: "Your base job price ($)",
      cluesTitle: "Visible clues and check items",
      partsTitle: "Likely parts",
      partsHint: "Tick the parts you plan to include. Edit any price to match your supply cost.",
      upgradesTitle: "Suggested upgrades for the customer",
      upgradesHint: "Optional high-margin add-ons. Tick the ones you want to offer on this estimate.",
      basePlusParts: "Base job + selected parts",
      upgradesTotal: "Selected optional upgrades",
      combinedTotal: "Total if customer approves upgrades",
      step3Title: "3. Customer-ready estimate message",
      step3Lead: "Ready to paste into a text or email. Review all numbers before sending.",
      copyBtn: "Copy crew estimate & upgrade options",
      copiedToast: "Estimate copied.",
      copiedMsg: "Copied to your clipboard. Paste it into your message to the customer.",
      copyFailMsg: "Could not copy automatically. Select the text above and copy it.",
      disclaimer: "Crew guidance only. Your crew confirms equipment fit, parts, safety, and final pricing before quoting. Follow manufacturer instructions and local codes.",
      safety: "Safety first: shut off power, gas, or water before opening equipment, and perform only work you are licensed to do.",
      msgGreeting: "Hi there, here is your estimate from {crew}:",
      msgJob: "Job: {job}",
      msgBase: "Base service & selected parts: {amount}",
      msgPartsIncluded: "Included parts: {list}",
      msgUpgradesHead: "Optional upgrades you can add:",
      msgUpgradeLine: "- {name}: +{amount} ({why})",
      msgCombined: "Total with all listed upgrades: {amount}",
      msgFooter: "Reply to let us know if you want the base job only or would like to add any upgrade. Final price is confirmed on site."
    },
    es: {
      title: "Foto y Detecta",
      subtitle: "Herramienta solo para cuadrillas: piezas probables, rangos locales típicos y mejoras opcionales.",
      step1Title: "1. Foto y detalles del trabajo",
      step1Lead: "Tome una foto del equipo o zona del problema. La foto se reduce en este teléfono y se borran los datos de ubicación.",
      pickPhoto: "Tomar o elegir una foto",
      changePhoto: "Cambiar foto",
      clearPhoto: "Quitar",
      photoReady: "Foto lista",
      photoStripped: "Reducida en el teléfono, datos EXIF eliminados.",
      photoErr: "No se pudo leer esa foto. Intente con otra imagen.",
      tradeLabel: "Equipo o tipo de trabajo",
      tradeAuto: "Detectar desde la foto (o elija abajo)",
      notesLabel: "Notas rápidas de su cuadrilla (opcional)",
      notesPlaceholder: "Ejemplo: óxido cerca de la válvula inferior, tanque de 12 años, goteo lento",
      runBtn: "Revisar foto y armar presupuesto",
      runningBtn: "Revisando foto...",
      step2Title: "2. Piezas, rango local y mejoras",
      badgeLive: "Coincidencia de revisión",
      badgeLocal: "Lista del catálogo local",
      fallbackNote: "La revisión de foto en vivo no está conectada ahora, así que cargamos la lista local de piezas y mejoras. Confirme el tipo de trabajo abajo y ajuste cualquier precio.",
      rangeLabel: "Rango local típico, su cuadrilla fija el precio final",
      basePriceLabel: "Su precio base del trabajo ($)",
      cluesTitle: "Señales visibles y puntos a revisar",
      partsTitle: "Piezas probables",
      partsHint: "Marque las piezas que planea incluir. Edite cualquier precio según su costo.",
      upgradesTitle: "Mejoras sugeridas para el cliente",
      upgradesHint: "Adicionales opcionales de buen margen. Marque los que desea ofrecer en este presupuesto.",
      basePlusParts: "Trabajo base + piezas marcadas",
      upgradesTotal: "Mejoras opcionales marcadas",
      combinedTotal: "Total si el cliente aprueba las mejoras",
      step3Title: "3. Mensaje de presupuesto listo para el cliente",
      step3Lead: "Listo para pegar en un mensaje de texto o correo. Revise todos los montos antes de enviar.",
      copyBtn: "Copiar presupuesto y mejoras para el cliente",
      copiedToast: "Presupuesto copiado.",
      copiedMsg: "Copiado al portapapeles. Péguelo en su mensaje para el cliente.",
      copyFailMsg: "No se pudo copiar de forma directa. Seleccione el texto de arriba y cópielo.",
      disclaimer: "Guía solo para cuadrillas. Su cuadrilla confirma el equipo, las piezas, la seguridad y el precio final antes de cotizar. Siga las instrucciones del fabricante y el código local.",
      safety: "Primero la seguridad: corte la electricidad, el gas o el agua antes de abrir un equipo y realice solo el trabajo para el que tiene licencia.",
      msgGreeting: "Hola, aquí tiene su presupuesto de {crew}:",
      msgJob: "Trabajo: {job}",
      msgBase: "Servicio base y piezas seleccionadas: {amount}",
      msgPartsIncluded: "Piezas incluidas: {list}",
      msgUpgradesHead: "Mejoras opcionales que usted puede agregar:",
      msgUpgradeLine: "- {name}: +{amount} ({why})",
      msgCombined: "Total con todas las mejoras listadas: {amount}",
      msgFooter: "Responda para indicarnos si desea solo el trabajo base o si le gustaría agregar alguna mejora. El precio final se confirma en el sitio."
    }
  };

  // Structured local catalog for Louisville and Southern Indiana residential jobs.
  const CATALOG = [
    {
      id: "water_heater",
      label: { en: "Water heater (gas or electric)", es: "Calentador de agua (gas o eléctrico)" },
      rangeLow: 185,
      rangeHigh: 340,
      basePrice: 245,
      clues: {
        en: ["Check tank date code and bottom pan for rust or moisture", "Inspect T&P relief valve and shutoff valve condition"],
        es: ["Revise la fecha del tanque y la bandeja inferior por óxido o humedad", "Inspeccione la válvula de alivio T&P y la válvula de cierre"]
      },
      parts: [
        { id: "wh_tp", name: { en: "T&P temperature and pressure relief valve", es: "Válvula de alivio T&P de temperatura y presión" }, why: { en: "Stops slow weeping and keeps tank pressure safe", es: "Detiene goteos lentos y mantiene segura la presión del tanque" }, price: 58, on: true },
        { id: "wh_drain", name: { en: "Full-port brass drain valve", es: "Válvula de drenaje de latón de paso completo" }, why: { en: "Replaces brittle plastic factory valve", es: "Reemplaza la válvula plástica frágil de fábrica" }, price: 42, on: false },
        { id: "wh_flex", name: { en: "Braided stainless supply connectors (pair)", es: "Conectores trenzados de acero inoxidable (par)" }, why: { en: "Prevents pinhole leaks at top inlet and outlet", es: "Evita fugas pequeñas en las conexiones superiores" }, price: 46, on: false },
        { id: "wh_anode", name: { en: "Magnesium anode rod", es: "Varilla de ánodo de magnesio" }, why: { en: "Slows tank corrosion in hard Kentuckiana water", es: "Reduce la corrosión del tanque por agua dura en Kentuckiana" }, price: 85, on: false }
      ],
      upgrades: [
        { id: "wh_exp", name: { en: "Thermal expansion tank and drain pan", es: "Tanque de expansión térmica y bandeja de drenaje" }, why: { en: "Protects plumbing from pressure spikes and floors from leaks", es: "Protege la plomería contra picos de presión y el piso contra fugas" }, price: 260, on: true },
        { id: "wh_flush", name: { en: "Full sediment flush and quarter-turn shutoff valve", es: "Lavado completo de sedimentos y válvula de cierre de cuarto de vuelta" }, why: { en: "Restores recovery speed and gives a reliable shutoff", es: "Recupera la rapidez de calentamiento y da un cierre confiable" }, price: 175, on: true },
        { id: "wh_alarm", name: { en: "Water leak sensor and auto-shutoff alarm", es: "Sensor de fugas de agua con alarma" }, why: { en: "Alerts the homeowner before a small drip damages the basement", es: "Avisa al propietario antes de que un goteo dañe el sótano" }, price: 145, on: false }
      ]
    },
    {
      id: "hvac",
      label: { en: "HVAC unit or thermostat", es: "Unidad de aire acondicionado, calefacción o termostato" },
      rangeLow: 125,
      rangeHigh: 265,
      basePrice: 175,
      clues: {
        en: ["Check capacitor top for bulging and contactor points for pitting", "Verify condensate drain line and air filter restriction"],
        es: ["Revise si el capacitor está inflado y si el contactor tiene desgaste", "Verifique la línea de drenaje de condensado y el filtro de aire"]
      },
      parts: [
        { id: "hv_cap", name: { en: "Dual run capacitor", es: "Capacitor dual de marcha" }, why: { en: "Common cause of hard starts or fan not spinning", es: "Causa común de arranques difíciles o ventilador detenido" }, price: 65, on: true },
        { id: "hv_cont", name: { en: "Single or two-pole contactor relay", es: "Relé contactor de uno o dos polos" }, why: { en: "Replaces pitted contacts that stick or buzz", es: "Reemplaza contactos desgastados que se pegan o zumban" }, price: 78, on: false },
        { id: "hv_float", name: { en: "Condensate pan float safety switch", es: "Interruptor flotador de seguridad para drenaje" }, why: { en: "Prevents ceiling or closet overflow if drain clogs", es: "Evita derrames si la línea de drenaje se tapa" }, price: 54, on: false }
      ],
      upgrades: [
        { id: "hv_tstat", name: { en: "Programmable digital thermostat upgrade", es: "Actualización a termostato digital programable" }, why: { en: "Steadier indoor comfort and lower monthly utility bills", es: "Mayor comodidad interior y menor consumo mensual de energía" }, price: 245, on: true },
        { id: "hv_hard", name: { en: "Compressor hard-start kit", es: "Kit de arranque asistido para compresor" }, why: { en: "Reduces startup amp draw and extends older unit life", es: "Reduce el pico eléctrico al arrancar y alarga la vida de equipos mayores" }, price: 185, on: true },
        { id: "hv_coil", name: { en: "Outdoor coil wash and drain line treatment", es: "Lavado de serpentín exterior y limpieza de línea de drenaje" }, why: { en: "Improves cooling efficiency during humid Louisville summers", es: "Mejora la eficiencia de enfriamiento en veranos húmedos de Louisville" }, price: 135, on: false }
      ]
    },
    {
      id: "gutters",
      label: { en: "Gutters and downspouts", es: "Canaletas y bajantes" },
      rangeLow: 165,
      rangeHigh: 320,
      basePrice: 225,
      clues: {
        en: ["Check sagging runs, loose spikes, and clogged downspout elbows", "Inspect miter corners for seam leaks after heavy rain"],
        es: ["Revise tramos caídos, clavos sueltos y codos de bajante tapados", "Inspeccione las esquinas por fugas en las uniones después de lluvias fuertes"]
      },
      parts: [
        { id: "gt_hang", name: { en: "Hidden screw-in gutter hangers (pack)", es: "Soportes ocultos con tornillo para canaleta (paquete)" }, why: { en: "Pulls sagging gutter tight to the fascia board", es: "Ajusta con firmeza la canaleta caída contra la fascia" }, price: 48, on: true },
        { id: "gt_seal", name: { en: "Tri-polymer gutter seam sealant", es: "Sellador tri-polímero para uniones de canaleta" }, why: { en: "Stops corner and end-cap drips", es: "Detiene goteos en esquinas y tapas finales" }, price: 32, on: false },
        { id: "gt_elbow", name: { en: "Aluminum downspout elbow and straps", es: "Codo de bajante de aluminio y abrazaderas" }, why: { en: "Replaces crushed or detached lower downspout section", es: "Reemplaza tramos inferiores aplastados o sueltos" }, price: 44, on: false }
      ],
      upgrades: [
        { id: "gt_guard", name: { en: "Aluminum mesh gutter guards (per section)", es: "Protectores de malla de aluminio para canaletas (por sección)" }, why: { en: "Keeps oak leaves and shingle grit out year-round", es: "Evita la acumulación de hojas de roble y residuos todo el año" }, price: 420, on: true },
        { id: "gt_ext", name: { en: "Extended downspout drainage run away from foundation", es: "Extensión de bajante para alejar el agua de los cimientos" }, why: { en: "Moves roof runoff away from basement walls", es: "Aleja el agua del techo de las paredes del sótano" }, price: 285, on: true },
        { id: "gt_pitch", name: { en: "Full corner reseal and pitch tune-up", es: "Resellado completo de esquinas y ajuste de pendiente" }, why: { en: "Eliminates standing water that rusts gutters", es: "Elimina agua estancada que deteriora las canaletas" }, price: 160, on: false }
      ]
    },
    {
      id: "electrical",
      label: { en: "Electrical panel or outlet", es: "Tablero eléctrico o tomacorriente" },
      rangeLow: 150,
      rangeHigh: 310,
      basePrice: 210,
      clues: {
        en: ["Check for warm breakers, loose neutral lugs, or ungrounded outlets", "Verify kitchen, bath, garage, and exterior GFCI protection"],
        es: ["Revise si hay interruptores calientes, terminales flojos o tomas sin tierra", "Verifique la protección GFCI en cocina, baño, garaje y exterior"]
      },
      parts: [
        { id: "el_gfci", name: { en: "Tamper-resistant GFCI outlet receptacle", es: "Tomacorriente GFCI resistente a manipulación" }, why: { en: "Restores shock protection in wet areas", es: "Restaura la protección contra descargas en zonas húmedas" }, price: 42, on: true },
        { id: "el_brk", name: { en: "15A or 20A standard branch breaker", es: "Interruptor térmico estándar de 15A o 20A" }, why: { en: "Replaces weak or nuisance-tripping breaker", es: "Reemplaza interruptores desgastados que se disparan con facilidad" }, price: 52, on: false },
        { id: "el_cover", name: { en: "Weather-resistant in-use outdoor cover", es: "Cubierta exterior resistente a la intemperie" }, why: { en: "Keeps rain out of exterior porch or patio outlets", es: "Protege de la lluvia los tomacorrientes exteriores" }, price: 36, on: false }
      ],
      upgrades: [
        { id: "el_surge", name: { en: "Whole-panel surge protector", es: "Protector contra sobretensiones para todo el tablero" }, why: { en: "Shields appliances and HVAC electronics from storm surges", es: "Protege electrodomésticos y equipos de aire acondicionado ante tormentas" }, price: 340, on: true },
        { id: "el_gfci_pack", name: { en: "Kitchen and bath GFCI safety upgrade (up to 3 outlets)", es: "Actualización de seguridad GFCI en cocina y baño (hasta 3 tomas)" }, why: { en: "Brings older wet-area outlets up to modern safety standards", es: "Actualiza tomacorrientes antiguos en zonas húmedas a estándares modernos" }, price: 195, on: true },
        { id: "el_label", name: { en: "Full circuit directory labeling and thermal check", es: "Etiquetado completo de circuitos y revisión térmica" }, why: { en: "Makes shutoffs clear in an emergency and spots hot connections", es: "Facilita identificar cada circuito y detecta conexiones calientes" }, price: 120, on: false }
      ]
    },
    {
      id: "plumbing",
      label: { en: "Plumbing leak or faucet", es: "Fuga de plomería o llave de agua" },
      rangeLow: 140,
      rangeHigh: 290,
      basePrice: 195,
      clues: {
        en: ["Check shutoff valve stem, braided supply line, and P-trap slip nuts", "Inspect cabinet floor for swelling or active drips"],
        es: ["Revise el vástago de la válvula de cierre, mangueras trenzadas y tuercas del sifón", "Inspeccione el piso del gabinete por hinchazón o goteo activo"]
      },
      parts: [
        { id: "pl_stop", name: { en: "Quarter-turn brass angle stop valve", es: "Válvula angular de latón de cuarto de vuelta" }, why: { en: "Replaces corroded multi-turn valve that will not shut off cleanly", es: "Reemplaza válvulas viejas que ya no cierran bien" }, price: 45, on: true },
        { id: "pl_line", name: { en: "Braided stainless faucet supply line", es: "Manguera trenzada de acero inoxidable para llave" }, why: { en: "Replaces aging plastic or rubber line prone to bursting", es: "Reemplaza mangueras viejas de plástico o goma propensas a romperse" }, price: 28, on: false },
        { id: "pl_cart", name: { en: "Replacement faucet cartridge and O-ring kit", es: "Cartucho de repuesto para llave y empaques" }, why: { en: "Stops constant handle or spout drip", es: "Detiene el goteo constante en la manija o boquilla" }, price: 55, on: false }
      ],
      upgrades: [
        { id: "pl_shutoffs", name: { en: "Upgrade both hot and cold under-sink shutoff valves", es: "Actualizar ambas válvulas de cierre (fría y caliente) bajo el lavabo" }, why: { en: "Smooth quarter-turn shutoff prevents future emergency leaks", es: "Cierre suave de cuarto de vuelta que previene futuras emergencias" }, price: 165, on: true },
        { id: "pl_faucet", name: { en: "Pull-down sprayer kitchen faucet installation", es: "Instalación de llave de cocina con rociador extraíble" }, why: { en: "Fresh look and reliable ceramic cartridge in one visit", es: "Mejor apariencia y cartucho cerámico duradero en la misma visita" }, price: 265, on: true },
        { id: "pl_alarm", name: { en: "Under-sink moisture alarm and drip mat", es: "Alarma de humedad y tapete protector bajo el fregadero" }, why: { en: "Protects wood cabinets from slow unseen leaks", es: "Protege los gabinetes de madera contra fugas lentas" }, price: 115, on: false }
      ]
    },
    {
      id: "deck_drywall",
      label: { en: "Deck, porch, or drywall repair", es: "Reparación de terraza, porche o panel de yeso" },
      rangeLow: 180,
      rangeHigh: 390,
      basePrice: 265,
      clues: {
        en: ["Check soft or split deck boards, loose railing posts, or water-stained drywall", "Verify structural fastener condition before patching finish surfaces"],
        es: ["Revise tablas blandas o rajadas, postes flojos o yeso manchado por humedad", "Verifique la firmeza de los sujetadores antes del acabado final"]
      },
      parts: [
        { id: "dd_board", name: { en: "Pressure-treated deck boards and coated structural screws", es: "Tablas tratadas para terraza y tornillos estructurales recubiertos" }, why: { en: "Replaces rotted or splintered boards safely", es: "Reemplaza tablas podridas o astilladas con seguridad" }, price: 85, on: true },
        { id: "dd_patch", name: { en: "Drywall patch panel, tape, and setting compound", es: "Panel de yeso para parche, cinta y pasta de fraguado" }, why: { en: "Smooth seamless repair for holes or water damage", es: "Reparación lisa y uniforme para huecos o daños por humedad" }, price: 48, on: false },
        { id: "dd_prime", name: { en: "Stain-blocking primer and exterior caulk", es: "Imprimador bloqueador de manchas y sellador exterior" }, why: { en: "Seals water marks and prevents future moisture intrusion", es: "Sella manchas de agua y evita nueva entrada de humedad" }, price: 38, on: false }
      ],
      upgrades: [
        { id: "dd_seal", name: { en: "Full deck wash and weatherproofing seal", es: "Lavado completo de terraza y sellado contra el clima" }, why: { en: "Protects wood against Louisville sun, rain, and freeze-thaw cycles", es: "Protege la madera contra sol, lluvia y heladas de la zona" }, price: 380, on: true },
        { id: "dd_rail", name: { en: "Railing reinforcement and ledger bolt safety check", es: "Refuerzo de barandal y revisión de pernos de soporte" }, why: { en: "Eliminates wobbly railings and keeps steps solid", es: "Elimina barandales flojos y mantiene los escalones firmes" }, price: 240, on: true },
        { id: "dd_paint", name: { en: "Texture match and two-coat finish paint", es: "Igualado de textura y dos manos de pintura de acabado" }, why: { en: "Leaves the repaired wall ready with no visible patch", es: "Deja la pared reparada lista y sin marcas visibles" }, price: 195, on: false }
      ]
    }
  ];

  const state = {
    photoDataUrl: "",
    photoName: "",
    trade: "auto",
    notes: "",
    running: false,
    result: null, // { tradeId, name, source: "live"|"local", fallbackReason, rangeLow, rangeHigh, basePrice, clues, parts, upgrades }
    copyStatus: "",
    copyErr: false
  };

  function tr(key, vars) {
    const dict = isEs() ? COPY.es : COPY.en;
    let out = dict[key] || COPY.en[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        out = out.split("{" + k + "}").join(String(vars[k]));
      });
    }
    return out;
  }

  function L(v) {
    if (typeof v === "string") return v;
    if (!v || typeof v !== "object") return "";
    return isEs() ? (v.es || v.en || "") : (v.en || v.es || "");
  }

  function fmtUsd(n) {
    const val = Number.isFinite(n) ? Math.max(0, n) : 0;
    return "$" + Math.round(val).toLocaleString("en-US");
  }

  function parsePrice(v) {
    const n = parseFloat(String(v || "").replace(/[^0-9.]/g, ""));
    return Number.isFinite(n) && n >= 0 ? Math.min(n, 99999) : 0;
  }

  // Client-side resize + canvas re-encode strips EXIF metadata (including GPS coordinates).
  function preparePhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type || "image/")) return reject(new Error("not_image"));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxSide = 1024;
          const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round((img.width || 1) * scale));
          c.height = Math.max(1, Math.round((img.height || 1) * scale));
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          let q = 0.78;
          let dataUrl = c.toDataURL("image/jpeg", q);
          while (dataUrl.length > 360000 && q > 0.35) {
            q -= 0.12;
            dataUrl = c.toDataURL("image/jpeg", q);
          }
          resolve(dataUrl);
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("bad_image"));
      };
      img.src = url;
    });
  }

  function findCatalog(tradeId) {
    return CATALOG.find((c) => c.id === tradeId) || CATALOG[0];
  }

  function buildFromCatalog(tradeId, fallbackReason) {
    const item = findCatalog(tradeId === "auto" ? "water_heater" : tradeId);
    return {
      tradeId: item.id,
      name: item.label,
      source: "local",
      fallbackReason: fallbackReason || "",
      rangeLow: item.rangeLow,
      rangeHigh: item.rangeHigh,
      basePrice: item.basePrice,
      clues: item.clues,
      parts: item.parts.map((p) => ({
        id: p.id,
        name: p.name,
        why: p.why,
        price: p.price,
        on: !!p.on
      })),
      upgrades: item.upgrades.map((u) => ({
        id: u.id,
        name: u.name,
        why: u.why,
        price: u.price,
        on: !!u.on
      }))
    };
  }

  function buildFromLive(raw, tradeHint) {
    const fallback = findCatalog(raw.tradeId || tradeHint || "water_heater");
    const low = Number(raw.typicalRangeLow) > 0 ? Math.round(Number(raw.typicalRangeLow)) : fallback.rangeLow;
    const high = Number(raw.typicalRangeHigh) >= low ? Math.round(Number(raw.typicalRangeHigh)) : Math.max(low + 60, fallback.rangeHigh);
    const parts = Array.isArray(raw.parts) && raw.parts.length
      ? raw.parts.slice(0, 6).map((p, i) => ({
          id: "live_p_" + i,
          name: String(p.name || "").trim() || L(fallback.parts[0].name),
          why: String(p.why || "").trim(),
          price: parsePrice(p.typicalPrice || p.price || 45),
          on: i === 0
        }))
      : fallback.parts.map((p) => ({ id: p.id, name: p.name, why: p.why, price: p.price, on: !!p.on }));
    const upgrades = Array.isArray(raw.upgrades) && raw.upgrades.length
      ? raw.upgrades.slice(0, 4).map((u, i) => ({
          id: "live_u_" + i,
          name: String(u.name || "").trim() || L(fallback.upgrades[0].name),
          why: String(u.why || "").trim(),
          price: parsePrice(u.typicalPrice || u.price || 175),
          on: i < 2
        }))
      : fallback.upgrades.map((u) => ({ id: u.id, name: u.name, why: u.why, price: u.price, on: !!u.on }));
    const clues = Array.isArray(raw.visibleClues) && raw.visibleClues.length
      ? raw.visibleClues.slice(0, 4).map((c) => String(c || "").trim()).filter(Boolean)
      : fallback.clues;
    return {
      tradeId: fallback.id,
      name: String(raw.equipmentType || "").trim() || fallback.label,
      source: "live",
      fallbackReason: "",
      rangeLow: low,
      rangeHigh: high,
      basePrice: Math.round((low + high) / 2),
      clues,
      parts,
      upgrades
    };
  }

  function calcTotals(r) {
    const partsSum = r.parts.filter((p) => p.on).reduce((s, p) => s + parsePrice(p.price), 0);
    const upSum = r.upgrades.filter((u) => u.on).reduce((s, u) => s + parsePrice(u.price), 0);
    const baseAndParts = parsePrice(r.basePrice) + partsSum;
    return {
      partsSum,
      upSum,
      baseAndParts,
      combined: baseAndParts + upSum
    };
  }

  function buildCustomerMessage(r) {
    const api = A();
    const ws = api && api.ws ? api.ws() : null;
    const crewName = (ws && (ws.legalBusinessName || ws.name)) || "HandHop Crew";
    const totals = calcTotals(r);
    const tickedParts = r.parts.filter((p) => p.on);
    const tickedUpgrades = r.upgrades.filter((u) => u.on);
    const lines = [
      tr("msgGreeting", { crew: crewName }),
      "",
      tr("msgJob", { job: L(r.name) }),
      tr("msgBase", { amount: fmtUsd(totals.baseAndParts) })
    ];
    if (tickedParts.length) {
      lines.push(tr("msgPartsIncluded", { list: tickedParts.map((p) => L(p.name)).join(", ") }));
    }
    if (tickedUpgrades.length) {
      lines.push("");
      lines.push(tr("msgUpgradesHead"));
      tickedUpgrades.forEach((u) => {
        lines.push(tr("msgUpgradeLine", { name: L(u.name), amount: fmtUsd(u.price), why: L(u.why) }));
      });
      lines.push("");
      lines.push(tr("msgCombined", { amount: fmtUsd(totals.combined) }));
    }
    lines.push("");
    lines.push(tr("msgFooter"));
    return lines.join("\n");
  }

  async function runPhotoCheck() {
    const api = A();
    state.running = true;
    state.copyStatus = "";
    state.copyErr = false;
    render();

    const tradeHint = state.trade === "auto" ? "" : state.trade;
    const lang = isEs() ? "es" : "en";
    let usedLive = false;
    let fallbackReason = "";

    if (api && api.client && api.client.online && api.client.token && api.server && typeof api.server.spotPhoto === "function") {
      try {
        const resp = await api.server.spotPhoto(api.client.token, {
          workspaceId: api.wsId ? api.wsId() : null,
          imageDataUrl: state.photoDataUrl || "",
          tradeHint,
          notes: String(state.notes || "").slice(0, 400),
          lang
        });
        if (resp && resp.ok && resp.result) {
          state.result = buildFromLive(resp.result, tradeHint);
          usedLive = true;
        } else {
          fallbackReason = (resp && resp.error) || "not_configured";
        }
      } catch (err) {
        fallbackReason = (err && err.code) || "unavailable";
      }
    } else {
      fallbackReason = "offline";
    }

    if (!usedLive) {
      state.result = buildFromCatalog(state.trade, fallbackReason);
    }
    state.running = false;
    render();
  }

  function updateTotalsAndPreview() {
    if (!state.result) return;
    const totals = calcTotals(state.result);
    const elBase = document.getElementById("ss-tot-base");
    const elUp = document.getElementById("ss-tot-up");
    const elAll = document.getElementById("ss-tot-all");
    const elMsg = document.getElementById("ss-copy-preview");
    if (elBase) elBase.textContent = fmtUsd(totals.baseAndParts);
    if (elUp) elUp.textContent = fmtUsd(totals.upSum);
    if (elAll) elAll.textContent = fmtUsd(totals.combined);
    if (elMsg) elMsg.value = buildCustomerMessage(state.result);
  }

  function renderChecklistItem(item, kind) {
    const { h } = A();
    const cbId = "ss-cb-" + kind + "-" + item.id;
    const prId = "ss-pr-" + kind + "-" + item.id;
    const row = h("div", { class: "ss-item" + (item.on ? " ss-item-on" : ""), "data-kind": kind });
    const cb = h("input", { type: "checkbox", id: cbId });
    cb.checked = !!item.on;
    cb.addEventListener("change", () => {
      item.on = cb.checked;
      row.classList.toggle("ss-item-on", item.on);
      updateTotalsAndPreview();
    });
    const pr = h("input", {
      type: "text",
      inputmode: "decimal",
      class: "ss-price-input",
      id: prId,
      value: String(Math.round(parsePrice(item.price))),
      "aria-label": L(item.name)
    });
    pr.addEventListener("input", () => {
      item.price = parsePrice(pr.value);
      updateTotalsAndPreview();
    });
    pr.addEventListener("blur", () => {
      pr.value = String(Math.round(parsePrice(item.price)));
    });
    row.appendChild(cb);
    row.appendChild(
      h("label", { class: "ss-item-label", for: cbId },
        h("div", { class: "ss-item-name" }, L(item.name)),
        L(item.why) ? h("div", { class: "ss-item-why" }, L(item.why)) : null)
    );
    row.appendChild(h("div", { class: "ss-price-wrap" }, h("span", { "aria-hidden": "true" }, "$"), pr));
    return row;
  }

  function render() {
    const api = A();
    if (!api) return;
    const { h, show, back, syncBar, bottomBar, toast } = api;

    const photoErr = h("p", { class: "err", id: "ss-photo-err", role: "alert" });
    const fileInput = h("input", {
      type: "file",
      id: "ss-photo-input",
      accept: "image/*",
      capture: "environment"
    });
    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      photoErr.textContent = "";
      try {
        state.photoDataUrl = await preparePhoto(f);
        state.photoName = f.name || "job-photo.jpg";
        render();
      } catch (e) {
        photoErr.textContent = tr("photoErr");
      }
    });

    const tradeSelect = h("select", { id: "ss-trade" },
      h("option", { value: "auto" }, tr("tradeAuto")),
      ...CATALOG.map((c) => h("option", { value: c.id }, L(c.label)))
    );
    tradeSelect.value = state.trade;
    tradeSelect.addEventListener("change", () => {
      state.trade = tradeSelect.value;
    });

    const notesInput = h("textarea", {
      id: "ss-notes",
      placeholder: tr("notesPlaceholder"),
      maxlength: "400"
    });
    notesInput.value = state.notes;
    notesInput.addEventListener("input", () => {
      state.notes = notesInput.value;
    });

    const runBtn = h("button", {
      type: "button",
      class: "primary block",
      id: "ss-run",
      disabled: state.running,
      onclick: () => runPhotoCheck()
    }, state.running ? tr("runningBtn") : tr("runBtn"));

    const step1 = h("section", { class: "ss-card", id: "ss-step-1" },
      h("h2", {}, tr("step1Title")),
      h("p", { class: "ss-lead" }, tr("step1Lead")),
      h("div", { class: "ss-photo-row" },
        h("label", { class: "ss-file-btn", for: "ss-photo-input" },
          state.photoDataUrl ? tr("changePhoto") : tr("pickPhoto"),
          fileInput),
        state.photoDataUrl ? h("button", {
          type: "button",
          class: "ss-clear-btn",
          id: "ss-clear-photo",
          onclick: () => { state.photoDataUrl = ""; state.photoName = ""; render(); }
        }, tr("clearPhoto")) : null
      ),
      state.photoDataUrl ? h("div", { class: "ss-preview-box", id: "ss-preview-box" },
        h("img", { class: "ss-preview-img", src: state.photoDataUrl, alt: tr("photoReady") }),
        h("div", { class: "ss-preview-meta" },
          h("strong", {}, tr("photoReady")),
          h("span", {}, tr("photoStripped")))
      ) : null,
      photoErr,
      h("div", { class: "ss-field" },
        h("label", { for: "ss-trade" }, tr("tradeLabel")),
        tradeSelect),
      h("div", { class: "ss-field" },
        h("label", { for: "ss-notes" }, tr("notesLabel")),
        notesInput),
      runBtn
    );

    let step2 = null;
    let step3 = null;
    if (state.result) {
      const r = state.result;
      const totals = calcTotals(r);
      const cluesList = Array.isArray(r.clues) ? r.clues : (L(r.clues) || []);

      const baseInput = h("input", {
        type: "text",
        inputmode: "decimal",
        class: "ss-price-input",
        id: "ss-base-price",
        value: String(Math.round(parsePrice(r.basePrice)))
      });
      baseInput.addEventListener("input", () => {
        r.basePrice = parsePrice(baseInput.value);
        updateTotalsAndPreview();
      });
      baseInput.addEventListener("blur", () => {
        baseInput.value = String(Math.round(parsePrice(r.basePrice)));
      });

      const tradePills = h("div", { class: "ss-trade-pills", role: "group", "aria-label": tr("tradeLabel") },
        ...CATALOG.map((c) => h("button", {
          type: "button",
          class: "ss-trade-pill" + (r.tradeId === c.id ? " on" : ""),
          onclick: () => {
            state.trade = c.id;
            state.result = buildFromCatalog(c.id, r.fallbackReason);
            state.copyStatus = "";
            render();
          }
        }, L(c.label)))
      );

      step2 = h("section", { class: "ss-card", id: "ss-step-2" },
        h("h2", {}, tr("step2Title")),
        r.source === "local" ? h("div", { class: "ss-notice", id: "ss-fallback-notice" }, tr("fallbackNote")) : null,
        r.source === "local" ? tradePills : null,
        h("div", { class: "ss-result-head" },
          state.photoDataUrl ? h("img", { class: "ss-preview-img", src: state.photoDataUrl, alt: tr("photoReady") }) : null,
          h("div", {},
            h("h3", { class: "ss-result-title", id: "ss-result-name" }, L(r.name)),
            h("span", { class: "ss-badge" + (r.source === "local" ? " ss-badge-local" : ""), id: "ss-result-badge" },
              r.source === "live" ? tr("badgeLive") : tr("badgeLocal")))
        ),
        h("div", { class: "ss-range-box", id: "ss-range-box" },
          h("div", { class: "ss-range-label" }, tr("rangeLabel")),
          h("div", { class: "ss-range-val", id: "ss-range-val" }, fmtUsd(r.rangeLow) + (isEs() ? " a " : " to ") + fmtUsd(r.rangeHigh)),
          h("div", { class: "ss-base-row" },
            h("label", { for: "ss-base-price" }, tr("basePriceLabel")),
            h("div", { class: "ss-price-wrap" }, h("span", { "aria-hidden": "true" }, "$"), baseInput))
        ),
        cluesList.length ? h("div", {},
          h("h3", { class: "ss-list-title" }, tr("cluesTitle")),
          h("ul", { class: "ss-clues" }, ...cluesList.map((cl) => h("li", {}, cl)))
        ) : null,
        h("h3", { class: "ss-list-title" }, tr("partsTitle")),
        h("p", { class: "ss-list-hint" }, tr("partsHint")),
        h("div", { id: "ss-parts-list" }, ...r.parts.map((p) => renderChecklistItem(p, "part"))),
        h("h3", { class: "ss-list-title" }, tr("upgradesTitle")),
        h("p", { class: "ss-list-hint" }, tr("upgradesHint")),
        h("div", { id: "ss-upgrades-list" }, ...r.upgrades.map((u) => renderChecklistItem(u, "upgrade"))),
        h("div", { class: "ss-totals", id: "ss-totals" },
          h("div", { class: "ss-total-row" }, h("span", {}, tr("basePlusParts")), h("strong", { id: "ss-tot-base" }, fmtUsd(totals.baseAndParts))),
          h("div", { class: "ss-total-row" }, h("span", {}, tr("upgradesTotal")), h("strong", { id: "ss-tot-up" }, fmtUsd(totals.upSum))),
          h("div", { class: "ss-total-row ss-total-main" }, h("span", {}, tr("combinedTotal")), h("strong", { id: "ss-tot-all" }, fmtUsd(totals.combined)))
        )
      );

      const msgBox = h("textarea", { class: "ss-copy-preview", id: "ss-copy-preview", readonly: "readonly" });
      msgBox.value = buildCustomerMessage(r);

      const copyBtn = h("button", {
        type: "button",
        class: "primary block",
        id: "ss-copy-btn",
        onclick: async () => {
          const text = msgBox.value;
          let ok = false;
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(text);
              ok = true;
            }
          } catch (e) { ok = false; }
          if (!ok) {
            try {
              msgBox.focus();
              msgBox.select();
              ok = document.execCommand("copy");
            } catch (e) { ok = false; }
          }
          state.copyStatus = ok ? tr("copiedMsg") : tr("copyFailMsg");
          state.copyErr = !ok;
          if (ok && toast) toast(tr("copiedToast"));
          const st = document.getElementById("ss-copy-status");
          if (st) {
            st.textContent = state.copyStatus;
            st.className = state.copyErr ? "err" : "ss-copy-status";
          }
        }
      }, tr("copyBtn"));

      step3 = h("section", { class: "ss-card", id: "ss-step-3" },
        h("h2", {}, tr("step3Title")),
        h("p", { class: "ss-lead" }, tr("step3Lead")),
        msgBox,
        copyBtn,
        h("p", { class: state.copyErr ? "err" : "ss-copy-status", id: "ss-copy-status", role: "status" }, state.copyStatus || "")
      );
    }

    const footerCard = h("section", { class: "ss-card" },
      h("p", { class: "ss-disclaimer" }, tr("disclaimer")),
      h("p", { class: "ss-disclaimer ss-disclaimer-gap" }, tr("safety"))
    );

    show(
      back(),
      syncBar(),
      h("h1", { id: "snap-spot-title" }, tr("title")),
      h("p", { class: "muted small" }, tr("subtitle")),
      h("div", { class: "ss-wrap" }, step1, step2, step3, footerCard),
      bottomBar()
    );
  }

  window.HHSnapSpot = {
    view: async function () {
      render();
    },
    CATALOG: CATALOG
  };
})();
