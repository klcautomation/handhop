/* HandHop Crew, Phase 1 add-ons (owner/admin only):
   1) Booking requests inbox (approve creates a job through hh_create_job; decline with confirmation)
   2) One-Link customer job portal controls (issue/copy/revoke link, arrival window, status note, quote, Stripe link)
   3) Finish and get paid closeout (after photo, final amount, mark completed, copy final link)
   Every call goes through the same signed-in session and owner/admin-checked database functions.
   Emails are optional: the crew taps a button (or ticks a box) and hh-send-lifecycle-email sends it with their own session.
   Texts are never sent. The crew can always copy the link and send it themselves.
   All user data is placed with textContent (via h()), never innerHTML. */
(function () {
  "use strict";
  const SITE = "https://handhop.klcautomation.net";
  const TZ = "America/Kentucky/Louisville";
  const STRIPE_RE = /^https:\/\/(buy|checkout|invoice)\.stripe\.com\/[A-Za-z0-9/_#?=&.%-]+$/;
  const ES = {
    "Booking requests": "Solicitudes de reserva", "No booking requests right now.": "No hay solicitudes de reserva por ahora.",
    "Online booking requests from your booking page show up here. You decide on every one.": "Las solicitudes de su página de reservas aparecen aquí. Usted decide cada una.",
    "Approve": "Aprobar", "Decline": "Rechazar", "Pending review, $600+": "En revisión, $600 o más", "Approve this request and add it to your jobs? The customer is not contacted automatically.": "¿Aprobar esta solicitud y agregarla a sus trabajos? No se contacta al cliente automáticamente.", "Quote needed": "Necesita cotización",
    "Estimate": "Estimado", "Recent decisions": "Decisiones recientes", "Approved": "Aprobada", "Declined": "Rechazada",
    "Decline this booking request? The customer is not contacted automatically.": "¿Rechazar esta solicitud? No se contacta al cliente automáticamente.",
    "Approved. Job created.": "Aprobada. Trabajo creado.", "Declined.": "Rechazada.", "Open job": "Abrir trabajo",
    "Customer job link": "Enlace del trabajo para el cliente",
    "One private link your customer can open to see status, arrival window, quote, and pay you.": "Un enlace privado donde su cliente ve el estado, la ventana de llegada, la cotización y le paga.",
    "Customer links stay dark until online booking is switched on for your crew. You can set everything up now.": "Los enlaces del cliente quedan apagados hasta que se active la reserva en línea para su cuadrilla. Puede dejar todo listo ahora.",
    "Generate and copy customer link": "Crear y copiar enlace del cliente", "Revoke active links": "Desactivar enlaces activos",
    "Link copied. Paste it in a text or email to your customer.": "Enlace copiado. Péguelo en un mensaje o correo para su cliente.",
    "Copy this link:": "Copie este enlace:", "Active links": "Enlaces activos", "Revoke every active link for this job?": "¿Desactivar todos los enlaces activos de este trabajo?",
    "Links revoked": "Enlaces desactivados", "Arrival window": "Ventana de llegada", "Date": "Fecha", "From": "Desde", "To": "Hasta",
    "Status note for the customer (optional)": "Nota de estado para el cliente (opcional)", "Quote amount": "Monto de la cotización",
    "Stripe payment link (optional)": "Enlace de pago de Stripe (opcional)", "Save customer link details": "Guardar detalles del enlace",
    "Saved": "Guardado", "Payment link must be a Stripe link (https://buy.stripe.com/...)": "El enlace de pago debe ser de Stripe (https://buy.stripe.com/...)",
    "Arrival window must end after it starts": "La ventana de llegada debe terminar después de empezar", "Amount must look like 120 or 120.50": "El monto debe verse como 120 o 120.50",
    "Finish and get paid": "Terminar y cobrar", "After photo (optional)": "Foto de después (opcional)", "Final amount": "Monto final",
    "Mark job completed": "Marcar trabajo terminado", "Copy final customer link": "Copiar enlace final del cliente",
    "Job marked completed": "Trabajo marcado como terminado", "Photo added": "Foto agregada", "Payment link looks good": "El enlace de pago se ve bien",
    "No payment link yet. The customer can still see the final amount.": "Aún no hay enlace de pago. El cliente igual ve el monto final.",
    "Already completed": "Ya terminado", "Something went wrong. Try again.": "Algo salió mal. Inténtelo de nuevo.",
    "Email sent to your customer.": "Correo enviado a su cliente.", "Send update email": "Enviar correo de actualización", "Send closeout email": "Enviar correo de cierre",
    "Also email the customer a confirmation": "También enviar un correo de confirmación al cliente", "Email the customer when I mark it completed": "Enviar correo al cliente al marcar terminado",
    "Automated email will fire once Resend is connected. Copy the job link above to text or email it now.": "El correo automático se activará cuando se conecte Resend. Copie el enlace del trabajo de arriba para enviarlo ahora.",
    "The email could not be sent. Copy the job link and send it yourself.": "No se pudo enviar el correo. Copie el enlace del trabajo y envíelo usted.",
    "Live location is never shared. Customers see this window only.": "Nunca se comparte la ubicación en vivo. El cliente solo ve esta ventana."
  };
  const L = (s) => { try { return (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang() === "es" && ES[s]) || s; } catch (e) { return s; } };
  const A = () => window.HHAppAPI;
  const rpc = (fn, args) => A().server._rpc(A().client.token, fn, args || {});
  const money = (c) => "$" + (Number(c) / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const loc = () => (window.HH_I18N && HH_I18N.getLang && HH_I18N.getLang() === "es") ? "es-US" : "en-US";

  function cents(v) {
    const s = String(v || "").trim().replace(/[$,]/g, "");
    if (!s) return null;
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) throw new Error(L("Amount must look like 120 or 120.50"));
    const [w, f] = s.split("."); return Number(w) * 100 + Number((f || "").padEnd(2, "0"));
  }
  function parts(d) {
    const o = {}; new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
      .formatToParts(d).forEach((p) => { o[p.type] = p.value; }); return o;
  }
  function zoned(dateStr, timeStr) { // wall clock in Louisville -> Date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "") || !/^\d{2}:\d{2}$/.test(timeStr || "")) return null;
    const [y, m, d] = dateStr.split("-").map(Number), [hh, mm] = timeStr.split(":").map(Number);
    const guess = new Date(Date.UTC(y, m - 1, d, hh, mm)); const p = parts(guess);
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    return new Date(guess.getTime() - (asUtc - guess.getTime()));
  }
  function localDate(iso) { const p = parts(new Date(iso)); return p.year + "-" + p.month + "-" + p.day; }
  function localTime(iso) { const p = parts(new Date(iso)); return String(+p.hour % 24).padStart(2, "0") + ":" + p.minute; }
  function fmtSlot(a, b) {
    const s = new Date(a), e = b ? new Date(b) : null;
    return s.toLocaleDateString(loc(), { weekday: "short", month: "short", day: "numeric", timeZone: TZ }) + " · " +
      s.toLocaleTimeString(loc(), { hour: "numeric", minute: "2-digit", timeZone: TZ }) + (e ? " to " + e.toLocaleTimeString(loc(), { hour: "numeric", minute: "2-digit", timeZone: TZ }) : "");
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      try { const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e2) { return false; }
    }
  }
  const NOTE_OFF = "Automated email will fire once Resend is connected. Copy the job link above to text or email it now.";
  // Optional lifecycle email. Returns a short message for the crew; never throws.
  async function sendEmail(type, ids, token) {
    try {
      const r = await A().server._fn(A().client.token, "hh-send-lifecycle-email", Object.assign({ type }, ids, token ? { portal_token: token } : {}));
      if (r && r.ok) return L("Email sent to your customer.");
      if (r && r.configured === false) return L(NOTE_OFF);
      return L((r && r.message) || "The email could not be sent. Copy the job link and send it yourself.");
    } catch (e) { return L("The email could not be sent. Copy the job link and send it yourself."); }
  }
  function errMsg(e) { return (e && e.message) || L("Something went wrong. Try again."); }

  // ---------- dashboard button with live count ----------
  function dashButton(icon) {
    const { h, go } = A();
    const badge = h("span", { class: "badge", id: "bookings-badge", hidden: true });
    const btn = h("button", { id: "q-bookings", onclick: () => go("#/bookings") }, icon, h("span", { class: "q-label" }, L("Booking requests")), badge);
    rpc("hh_list_booking_requests", { p_ws: A().wsId() }).then((rows) => {
      const n = (rows || []).filter((r) => r.status === "new" || r.status === "scheduled").length;
      if (n) { badge.textContent = String(n); badge.hidden = false; btn.classList.add("attn"); }
    }).catch(() => {});
    return btn;
  }

  // ---------- 1) booking requests inbox ----------
  async function viewBookings() {
    const { h, show, back, inlineErr, toast, go, busy } = A();
    const err = inlineErr("bookings-err");
    let rows = [];
    try { rows = await rpc("hh_list_booking_requests", { p_ws: A().wsId() }) || []; } catch (e) { err.textContent = errMsg(e); }
    const open = rows.filter((r) => r.status === "new" || r.status === "scheduled");
    const done = rows.filter((r) => !(r.status === "new" || r.status === "scheduled"));
    const card = (r) => {
      const name = (r.firstName + " " + (r.lastName || "")).trim();
      const pend = r.pendingReview && /Pending Review/.test(r.marker || "");
      const quote = /Quote Needed/.test(r.marker || "");
      const actions = h("div", { class: "row" });
      const mailBox = h("input", { type: "checkbox", id: "bk-mail-" + r.id });
      if (r.status === "new" || r.status === "scheduled") {
        if (r.email) actions.append(h("label", { class: "small", for: "bk-mail-" + r.id }, mailBox, " " + L("Also email the customer a confirmation")));
        actions.append(
          h("button", { class: "primary", "data-act": "approve", onclick: async (e) => {
            if (!window.confirm(L("Approve this request and add it to your jobs? The customer is not contacted automatically."))) return;
            const b = e.currentTarget; busy(b, true, "…"); err.textContent = "";
            try { const res = await rpc("hh_decide_booking_request", { p_id: r.id, p_action: "approve" }); toast(L("Approved. Job created.")); if (mailBox.checked) toast(await sendEmail("booking_confirmed", { booking_request_id: r.id })); if (res && res.jobId) return go("#/job/" + encodeURIComponent(res.jobId)); viewBookings(); }
            catch (x) { err.textContent = errMsg(x); busy(b, false); }
          } }, L("Approve")),
          h("button", { "data-act": "decline", onclick: async (e) => {
            if (!window.confirm(L("Decline this booking request? The customer is not contacted automatically."))) return;
            const b = e.currentTarget; busy(b, true, "…"); err.textContent = "";
            try { await rpc("hh_decide_booking_request", { p_id: r.id, p_action: "decline" }); toast(L("Declined.")); viewBookings(); }
            catch (x) { err.textContent = errMsg(x); busy(b, false); }
          } }, L("Decline")));
      } else if (r.jobId) actions.append(h("button", { class: "link", onclick: () => go("#/job/" + encodeURIComponent(r.jobId)) }, L("Open job")));
      return h("li", { class: "card hh-booking", "data-booking": r.ref },
        h("p", {}, h("strong", { class: "wrap-any" }, name), " ", h("span", { class: "small muted" }, r.ref),
          pend ? h("span", { class: "tag hh-review" }, L("Pending review, $600+")) : null,
          quote ? h("span", { class: "tag hh-review" }, L("Quote needed")) : null,
          r.status === "converted" ? h("span", { class: "tag" }, L("Approved")) : null,
          r.status === "declined" ? h("span", { class: "tag" }, L("Declined")) : null),
        h("p", { class: "wrap-any" }, r.service + " · " + fmtSlot(r.slotStart, r.slotEnd)),
        h("p", { class: "small" }, L("Estimate") + ": " + (r.estimateCents != null ? money(r.estimateCents) : L("Quote needed"))),
        h("p", { class: "small wrap-any" }, r.address),
        h("p", { class: "small wrap-any" }, [r.phone, r.email].filter(Boolean).join(" · ")),
        r.notes ? h("p", { class: "small muted wrap-any" }, r.notes) : null,
        actions);
    };
    show(back(), h("h1", {}, L("Booking requests")),
      h("p", { class: "small muted" }, L("Online booking requests from your booking page show up here. You decide on every one.")), err,
      open.length ? h("ul", { class: "hh-bookings", id: "bookings-open" }, open.map(card)) : h("p", { class: "empty", id: "bookings-empty" }, L("No booking requests right now.")),
      done.length ? [h("h2", {}, L("Recent decisions")), h("ul", { class: "hh-bookings", id: "bookings-done" }, done.slice(0, 20).map(card))] : null);
  }

  // ---------- 2) + 3) job detail panel ----------
  function jobPanel(j) {
    const { h, inlineErr, toast, busy } = A();
    const err = inlineErr("portal-err");
    const status = h("p", { class: "small muted", id: "portal-status" }, "…");
    const dark = h("p", { class: "small hh-dark-note", id: "portal-dark", hidden: true }, L("Customer links stay dark until online booking is switched on for your crew. You can set everything up now."));
    const linkOut = h("input", { id: "portal-link-out", readonly: true, hidden: true, class: "wrap-any" });
    const dateIn = h("input", { type: "date", id: "pw-date" }); dateIn.value = j.date || "";
    const fromIn = h("input", { type: "time", id: "pw-from", step: 900 }); fromIn.value = j.start || "";
    const toIn = h("input", { type: "time", id: "pw-to", step: 900 });
    const noteIn = h("input", { id: "pw-note", maxlength: 140 });
    const quoteIn = h("input", { id: "pw-quote", inputmode: "decimal", placeholder: "0.00" });
    const payIn = h("input", { id: "pw-pay", type: "url", inputmode: "url", placeholder: "https://buy.stripe.com/...", maxlength: 430 });
    const finalIn = h("input", { id: "co-final", inputmode: "decimal", placeholder: "0.00" });
    const payCheck = h("p", { class: "small", id: "co-paycheck" });
    let cur = {};

    function refreshPayCheck() {
      const u = payIn.value.trim();
      payCheck.textContent = !u ? L("No payment link yet. The customer can still see the final amount.") : STRIPE_RE.test(u) ? "✓ " + L("Payment link looks good") : L("Payment link must be a Stripe link (https://buy.stripe.com/...)");
      payCheck.className = "small " + (u && !STRIPE_RE.test(u) ? "err" : "muted");
    }
    payIn.addEventListener("input", refreshPayCheck);

    async function load() {
      try {
        cur = await rpc("hh_get_job_portal_admin", { p_job: j.id }) || {};
        status.textContent = L("Active links") + ": " + (cur.activeLinks || 0) + (cur.linkExpires ? " · " + new Date(cur.linkExpires).toLocaleDateString(loc(), { month: "short", day: "numeric", timeZone: TZ }) : "");
        dark.hidden = !!cur.portalLive;
        if (cur.arrivalStart) { dateIn.value = localDate(cur.arrivalStart); fromIn.value = localTime(cur.arrivalStart); }
        if (cur.arrivalEnd) toIn.value = localTime(cur.arrivalEnd);
        noteIn.value = cur.statusNote || "";
        const q = cur.quoteCents != null ? cur.quoteCents : (j.price || null);
        if (q != null && q !== 0) { quoteIn.value = (q / 100).toFixed(2); finalIn.value = (q / 100).toFixed(2); }
        payIn.value = cur.stripePayUrl || "";
        refreshPayCheck();
      } catch (e) { status.textContent = ""; err.textContent = errMsg(e); }
    }

    async function save(quoteCentsOverride) {
      const u = payIn.value.trim();
      if (u && !STRIPE_RE.test(u)) throw new Error(L("Payment link must be a Stripe link (https://buy.stripe.com/...)"));
      const s = fromIn.value ? zoned(dateIn.value, fromIn.value) : null, e = toIn.value ? zoned(dateIn.value, toIn.value) : null;
      if (s && e && e <= s) throw new Error(L("Arrival window must end after it starts"));
      const q = quoteCentsOverride !== undefined ? quoteCentsOverride : cents(quoteIn.value);
      await rpc("hh_set_job_portal_details", { p_job: j.id, p_arrival_start: s ? s.toISOString() : null, p_arrival_end: e ? e.toISOString() : null,
        p_quote_cents: q, p_stripe_pay_url: u || null, p_status_note: noteIn.value.trim() || null });
    }

    async function issueAndCopy(btn) {
      busy(btn, true, "…"); err.textContent = "";
      try {
        const r = await rpc("hh_issue_job_portal_token", { p_job: j.id, p_valid_days: 30 });
        const url = SITE + "/j/#" + r.token;
        linkOut.value = url; linkOut.hidden = false;
        if (await copy(url)) toast(L("Link copied. Paste it in a text or email to your customer."));
        else { toast(L("Copy this link:")); linkOut.focus(); linkOut.select(); }
        await load();
      } catch (e) { err.textContent = errMsg(e); }
      busy(btn, false);
    }

    async function freshToken() { const r = await rpc("hh_issue_job_portal_token", { p_job: j.id, p_valid_days: 30 }); return r && r.token; }

    const linkSection = h("section", { id: "portal-section", class: "hh-portal" },
      h("h2", {}, L("Customer job link")),
      h("p", { class: "small muted" }, L("One private link your customer can open to see status, arrival window, quote, and pay you.")),
      dark, status,
      h("div", { class: "row" },
        h("button", { class: "primary", id: "portal-issue", onclick: (e) => issueAndCopy(e.currentTarget) }, L("Generate and copy customer link")),
        h("button", { id: "portal-revoke", onclick: async (e) => {
          if (!window.confirm(L("Revoke every active link for this job?"))) return;
          const b = e.currentTarget; busy(b, true, "…"); err.textContent = "";
          try { const r = await rpc("hh_revoke_job_portal_tokens", { p_job: j.id }); toast(L("Links revoked") + " (" + (r.revoked || 0) + ")"); linkOut.hidden = true; await load(); }
          catch (x) { err.textContent = errMsg(x); }
          busy(b, false);
        } }, L("Revoke active links"))),
      linkOut,
      h("h3", {}, L("Arrival window")),
      h("p", { class: "small muted" }, L("Live location is never shared. Customers see this window only.")),
      h("div", { class: "row hh-window" },
        h("label", { for: "pw-date" }, L("Date"), dateIn), h("label", { for: "pw-from" }, L("From"), fromIn), h("label", { for: "pw-to" }, L("To"), toIn)),
      h("label", { for: "pw-note" }, L("Status note for the customer (optional)")), noteIn,
      h("label", { for: "pw-quote" }, L("Quote amount")), quoteIn,
      h("label", { for: "pw-pay" }, L("Stripe payment link (optional)")), payIn,
      h("button", { id: "portal-save", onclick: async (e) => {
        const b = e.currentTarget; busy(b, true); err.textContent = "";
        try { await save(); toast(L("Saved")); await load(); } catch (x) { err.textContent = errMsg(x); }
        busy(b, false);
      } }, L("Save customer link details")),
      h("button", { id: "portal-email", onclick: async (e) => {
        const b = e.currentTarget; busy(b, true, "…"); err.textContent = "";
        try { await save(); const t = await freshToken(); await load(); toast(await sendEmail("arrival_update", { job_id: j.id }, t)); } catch (x) { err.textContent = errMsg(x); }
        busy(b, false);
      } }, L("Send update email")), err);

    // closeout
    const photoIn = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", capture: "environment", id: "co-photo", class: "file" });
    const preview = h("div", { class: "thumbs", id: "co-preview" });
    const cerr = inlineErr("closeout-err");
    photoIn.addEventListener("change", async () => {
      const f = photoIn.files && photoIn.files[0]; if (!f) return; cerr.textContent = "";
      if (!/^image\/(jpeg|png|webp)$/.test(f.type || "") || f.size > 15 * 1024 * 1024) { cerr.textContent = "JPG, PNG or WEBP under 15 MB"; photoIn.value = ""; return; }
      let dataUrl;
      try { dataUrl = await A().shrink(f); } catch (e) { cerr.textContent = L("Something went wrong. Try again."); return; } // canvas re-encode drops EXIF/GPS
      preview.replaceChildren(h("img", { src: dataUrl, alt: "After photo", class: "thumb" }));
      const mid = window.HHSync.rid("m_");
      const r = await A().client.write("addPhoto", [j.id, { kind: "after", dataUrl }], { mid, label: "After photo · " + j.customerName, jobId: j.id });
      if (A().settle(r, mid, cerr) !== "error") toast(L("Photo added"));
    });
    const doneAlready = j.status === "done";
    const mailDone = h("input", { type: "checkbox", id: "co-mail" });
    const closeout = h("section", { id: "closeout-section", class: "hh-closeout" },
      h("h2", {}, L("Finish and get paid")),
      h("label", { class: "btn file-btn", for: "co-photo" }, L("After photo (optional)"), photoIn), preview,
      h("label", { for: "co-final" }, L("Final amount")), finalIn, payCheck,
      h("label", { class: "small", for: "co-mail" }, mailDone, " " + L("Email the customer when I mark it completed")),
      h("div", { class: "row" },
        h("button", { class: "primary", id: "co-complete", disabled: doneAlready, onclick: async (e) => {
          const b = e.currentTarget; busy(b, true); cerr.textContent = "";
          try {
            const fc = cents(finalIn.value);
            if (fc != null) { quoteIn.value = (fc / 100).toFixed(2); await save(fc); }
            const mid = window.HHSync.rid("m_");
            const r = await A().client.write("updateJob", [j.id, { status: "done", expectedVersion: A().expectedVersion(j) }], { mid, label: "Status → Done · " + j.customerName, jobId: j.id });
            if (A().settle(r, mid, cerr) === "error") { busy(b, false); return; }
            toast(L("Job marked completed")); if (mailDone.checked) { const t = await freshToken(); toast(await sendEmail("job_completed", { job_id: j.id }, t)); } A().route();
          } catch (x) { cerr.textContent = errMsg(x); busy(b, false); }
        } }, doneAlready ? L("Already completed") : L("Mark job completed")),
        h("button", { id: "co-copy", onclick: async (e) => {
          const b = e.currentTarget; cerr.textContent = "";
          try { const fc = cents(finalIn.value); if (fc != null) await save(fc); } catch (x) { cerr.textContent = errMsg(x); return; }
          issueAndCopy(b);
        } }, L("Copy final customer link")),
        h("button", { id: "co-email", onclick: async (e) => {
          const b = e.currentTarget; busy(b, true, "…"); cerr.textContent = "";
          try { const fc = cents(finalIn.value); if (fc != null) await save(fc); const t = await freshToken(); toast(await sendEmail("job_completed", { job_id: j.id }, t)); } catch (x) { cerr.textContent = errMsg(x); }
          busy(b, false);
        } }, L("Send closeout email"))),
      cerr);
    load();
    return h("div", { id: "hh-phase1" }, linkSection, closeout);
  }

  window.HHPhase1 = { dashButton, viewBookings, jobPanel };
})();
