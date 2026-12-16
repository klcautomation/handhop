/* HandHop Crew: booking setup (Dec 16, 2026). Owner/admin pick which of the crew's own services customers can book
   online (with an optional typical length) and the crew's weekly hours. The customer booking page (/book/) reads these
   through the public_booking_catalog view (workspace_services + workspace_availability_rules). Reads and saves go through
   hh_get_booking_setup / hh_save_booking_setup (staged migration 20261216_hh_booking_setup.sql); the server re-checks the
   role on every call. Crew members see the same screen read-only. All text goes in with textContent via h(). */
(function () {
  "use strict";
  const A = () => window.HHAppAPI;
  const isEs = () => { try { return !!(window.HH_I18N && window.HH_I18N.getLang && window.HH_I18N.getLang() === "es"); } catch (e) { return false; } };
  const ES = {
    "Services and hours": "Servicios y horario",
    "Pick what customers can book online and when you work. Customers only see open start times inside these hours.": "Elige qué pueden reservar los clientes en línea y cuándo trabajas. Los clientes solo ven horas de inicio disponibles dentro de este horario.",
    "Bookable services": "Servicios que se pueden reservar",
    "Typical length (optional)": "Duración típica (opcional)",
    "Customers see a custom quote, never a set price. You set the final price.": "Los clientes ven una cotización personalizada, nunca un precio fijo. Tú fijas el precio final.",
    "Weekly hours": "Horario semanal",
    "Open": "Abierto", "Closed": "Cerrado", "Start": "Inicio", "End": "Fin",
    "Save services and hours": "Guardar servicios y horario",
    "Services and hours saved": "Servicios y horario guardados",
    "Customers can pick a time now.": "Los clientes ya pueden elegir una hora.",
    "Customers can't pick a time until you choose at least one service and one open day.": "Los clientes no pueden elegir una hora hasta que elijas al menos un servicio y un día abierto.",
    "End time must be after the start time on {day}.": "La hora de fin debe ser después de la hora de inicio el {day}.",
    "Open at least 30 minutes on {day}.": "Abre al menos 30 minutos el {day}.",
    "Only the owner or an admin can change this.": "Solo el dueño o un administrador puede cambiar esto.",
    "Online booking is off. Turn it on in Settings so customers can see these times.": "Las reservas en línea están apagadas. Actívalas en Ajustes para que los clientes vean estas horas.",
    "Open Settings": "Abrir Ajustes",
    "Your crew has no services yet.": "Tu cuadrilla todavía no tiene servicios.",
    "Your crew has not saved its services yet, so these are the standard HandHop services. Pick the ones you do.": "Tu cuadrilla todavía no ha guardado sus servicios, así que estos son los servicios estándar de HandHop. Elige los que haces.",
    "This screen needs a HandHop update before it can save. Try again later.": "Esta pantalla necesita una actualización de HandHop antes de poder guardar. Intenta más tarde.",
    "Set services and hours": "Configurar servicios y horario",
    "{s} bookable services · {d} open days": "{s} servicios para reservar · {d} días abiertos",
    "Pick the services customers can book and your weekly hours.": "Elige los servicios que los clientes pueden reservar y tu horario semanal.",
    "Loading…": "Cargando…", "Saving…": "Guardando…",
    "Something went wrong. Try again.": "Algo salió mal. Intenta de nuevo.",
    "{n} min": "{n} min", "1 hour": "1 hora", "{n} hours": "{n} horas",
    "Start times shown to customers": "Horas de inicio que ven los clientes",
    "Every 60 minutes": "Cada 60 minutos", "Every 30 minutes": "Cada 30 minutos",
    "When you save with services picked, your crew's services list becomes exactly those services. If you save with none picked, the list stays as it is.": "Cuando guardas con servicios elegidos, la lista de servicios de tu cuadrilla queda exactamente con esos servicios. Si guardas sin elegir ninguno, la lista se queda como está."
  };
  const L = (s, v) => String((isEs() && ES[s]) || s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : ""));
  const svcLabel = (name) => { try { return A().t(name); } catch (e) { return name; } }; // service names already translated in the app
  const rpc = (fn, args) => A().server._rpc(A().client.token, fn, args || {});
  const errMsg = (e) => (e && e.code === "unavailable") ? L("This screen needs a HandHop update before it can save. Try again later.") : ((e && e.message) || L("Something went wrong. Try again."));
  const DAYS = [1, 2, 3, 4, 5, 6, 0]; // Monday first; 0 = Sunday, same numbers as the database (extract dow)
  const DURATIONS = [30, 60, 90, 120, 180, 240, 360, 480];
  const DEFAULT_DURATION = 120;
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  function dayName(wd) {
    const s = new Date(2026, 0, 4 + wd, 12).toLocaleDateString(isEs() ? "es-US" : "en-US", { weekday: "long" }); // Jan 4 2026 is a Sunday
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function durLabel(m) { return m < 60 ? L("{n} min", { n: m }) : m === 60 ? L("1 hour") : L("{n} hours", { n: String(m / 60) }); }
  const mins = (t) => { const p = String(t).split(":"); return +p[0] * 60 + +p[1]; };

  // Pure check used by the screen (and the tests): returns an error string or "".
  function validate(services, hours) {
    for (const r of hours) {
      if (!TIME_RE.test(r.start) || !TIME_RE.test(r.end) || mins(r.end) <= mins(r.start)) return L("End time must be after the start time on {day}.", { day: isEs() ? dayName(r.weekday).toLowerCase() : dayName(r.weekday) });
      if (mins(r.end) - mins(r.start) < 30) return L("Open at least 30 minutes on {day}.", { day: isEs() ? dayName(r.weekday).toLowerCase() : dayName(r.weekday) });
    }
    return "";
  }

  async function view() {
    const { h, show, back, toast, go, bottomBar } = A();
    const body = h("div", { id: "bsetup-body" }, h("p", { class: "small muted" }, L("Loading…")));
    show(back(), h("h1", { id: "bsetup-title" }, L("Services and hours")),
      h("p", { class: "small muted" }, L("Pick what customers can book online and when you work. Customers only see open start times inside these hours.")), body, bottomBar());
    let d;
    try { d = await rpc("hh_get_booking_setup", { ws: A().wsId() }); }
    catch (e) { body.replaceChildren(h("p", { class: "err", id: "bsetup-load-err" }, errMsg(e))); return; }
    const can = !!(d && d.canChange);
    const offered = (d && d.offered) || [];
    const byName = {}; ((d && d.services) || []).forEach((s) => { byName[s.name] = s; });
    const hoursBy = {}; ((d && d.hours) || []).forEach((r) => { if (!hoursBy[r.weekday]) hoursBy[r.weekday] = r; });

    const svcRows = offered.map((name, i) => {
      const cur = byName[name];
      const box = h("input", { type: "checkbox", id: "bs-svc-" + i, checked: !!(cur && cur.active), disabled: !can });
      const sel = h("select", { id: "bs-dur-" + i, disabled: !can, "aria-label": L("Typical length (optional)") + ": " + svcLabel(name) },
        DURATIONS.map((m) => h("option", { value: String(m), selected: m === ((cur && cur.durationMinutes) || DEFAULT_DURATION) }, durLabel(m))));
      if (cur && DURATIONS.indexOf(cur.durationMinutes) === -1) sel.append(h("option", { value: String(cur.durationMinutes), selected: true }, durLabel(cur.durationMinutes)));
      return { name, box, sel, el: h("li", { class: "bs-svc" }, h("label", { for: "bs-svc-" + i, class: "bs-check" }, box, h("span", {}, svcLabel(name))), sel) };
    });
    const dayRows = DAYS.map((wd) => {
      const cur = hoursBy[wd];
      const open = h("input", { type: "checkbox", id: "bs-open-" + wd, checked: !!cur, disabled: !can });
      const start = h("input", { type: "time", id: "bs-start-" + wd, step: "1800", value: cur ? cur.start : "08:00", disabled: !can || !cur, "aria-label": dayName(wd) + " " + L("Start") });
      const end = h("input", { type: "time", id: "bs-end-" + wd, step: "1800", value: cur ? cur.end : "17:00", disabled: !can || !cur, "aria-label": dayName(wd) + " " + L("End") });
      const state = h("span", { class: "small muted bs-closed", id: "bs-closed-" + wd, hidden: !!cur }, L("Closed"));
      const times = h("span", { class: "bs-times", hidden: !cur }, start, h("span", { "aria-hidden": "true" }, " - "), end);
      open.addEventListener("change", () => { const on = open.checked; start.disabled = end.disabled = !can || !on; times.hidden = !on; state.hidden = on; });
      return { wd, open, start, end, el: h("li", { class: "bs-day" }, h("label", { for: "bs-open-" + wd, class: "bs-check" }, open, h("span", {}, dayName(wd))), times, state) };
    });
    const slotNow = d && (d.slotMinutes === 30) ? 30 : 60;
    const slotSel = h("select", { id: "bs-slot", disabled: !can },
      [60, 30].map((m) => h("option", { value: String(m), selected: m === slotNow }, m === 30 ? L("Every 30 minutes") : L("Every 60 minutes"))));
    const err = h("p", { class: "err", id: "bsetup-err", role: "alert", hidden: true });
    const status = h("p", { class: "small", id: "bsetup-status", role: "status" });
    const collect = () => ({
      services: svcRows.filter((r) => r.box.checked).map((r) => ({ name: r.name, durationMinutes: +r.sel.value || DEFAULT_DURATION })),
      hours: dayRows.filter((r) => r.open.checked).map((r) => ({ weekday: r.wd, start: r.start.value, end: r.end.value }))
    });
    const paintStatus = (dd) => {
      const ready = ((dd.services || []).some((s) => s.active)) && (dd.hours || []).length > 0;
      status.textContent = ready ? L("Customers can pick a time now.") : L("Customers can't pick a time until you choose at least one service and one open day.");
      status.className = "small " + (ready ? "ok" : "muted");
    };
    let save = null;
    if (can) {
      save = h("button", { type: "button", class: "primary", id: "bsetup-save" }, L("Save services and hours"));
      save.addEventListener("click", async () => {
        const c = collect(); const v = validate(c.services, c.hours);
        if (v) { err.hidden = false; err.textContent = v; return; }
        err.hidden = true; save.disabled = true; save.textContent = L("Saving…");
        try {
          d = await rpc("hh_save_booking_setup", { ws: A().wsId(), p_services: c.services, p_hours: c.hours, p_slot_minutes: +slotSel.value === 30 ? 30 : 60 });
          toast(L("Services and hours saved")); paintStatus(d || c);
        } catch (e) { err.hidden = false; err.textContent = errMsg(e); }
        save.disabled = false; save.textContent = L("Save services and hours");
      });
    }
    body.replaceChildren(...[
      d && d.bookingEnabled === false ? h("p", { class: "small hh-bs-off", id: "bsetup-booking-off" },
        L("Online booking is off. Turn it on in Settings so customers can see these times."), " ",
        h("button", { type: "button", class: "link", id: "bsetup-open-settings", onclick: () => go("#/settings") }, L("Open Settings"))) : null,
      h("section", { class: "hh2-card", id: "bsetup-services" }, h("h2", {}, L("Bookable services")),
        d && d.offeredFrom === "standard" ? h("p", { class: "small muted", id: "bsetup-standard" }, L("Your crew has not saved its services yet, so these are the standard HandHop services. Pick the ones you do.")) : null,
        offered.length ? h("ul", { class: "bs-list" }, svcRows.map((r) => r.el)) : h("p", { class: "small muted", id: "bsetup-no-services" }, L("Your crew has no services yet.")),
        h("p", { class: "small muted" }, L("Typical length (optional)") + ". " + L("Customers see a custom quote, never a set price. You set the final price.")),
        can ? h("p", { class: "small muted", id: "bsetup-crew-list-note" }, L("When you save with services picked, your crew's services list becomes exactly those services. If you save with none picked, the list stays as it is.")) : null),
      h("section", { class: "hh2-card", id: "bsetup-hours" }, h("h2", {}, L("Weekly hours")), h("ul", { class: "bs-list" }, dayRows.map((r) => r.el)),
        h("div", { class: "bs-slot-row" }, h("label", { for: "bs-slot" }, L("Start times shown to customers")), slotSel)),
      can ? null : h("p", { class: "small muted", id: "bsetup-owner-only" }, L("Only the owner or an admin can change this.")),
      err, save, status].filter((k) => k != null));
    paintStatus({ services: (d && d.services) || [], hours: (d && d.hours) || [] });
  }

  // Card for Settings, right after the Online booking card. Counts come from hh_get_booking_setting (already live).
  function settingsCard() {
    const { h, go } = A();
    const sum = h("p", { class: "small muted", id: "bsetup-card-sum" }, L("Pick the services customers can book and your weekly hours."));
    const card = h("section", { class: "hh2-card", id: "bsetup-card" }, h("h2", {}, L("Services and hours")), sum,
      h("button", { type: "button", id: "bsetup-open", onclick: () => go("#/booking-setup") }, L("Set services and hours")));
    rpc("hh_get_booking_setting", { ws: A().wsId() }).then((s) => {
      if (s && typeof s.services === "number") sum.textContent = L("{s} bookable services · {d} open days", { s: s.services, d: s.hours });
    }).catch(() => {});
    return card;
  }

  window.HHBookingSetup = { view, settingsCard, validate };
})();
