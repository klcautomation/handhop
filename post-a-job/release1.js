(() => {
  "use strict";

  const strings = Object.freeze({
    en: Object.freeze({
      finance: "Estimate and invoice",
      estimate: "Estimate",
      invoice: "Invoice",
      waiting: "The crew has not shared an estimate yet.",
      loading: "Loading estimate and invoice…",
      loadError: "We couldn’t load the estimate and invoice. Refresh the status to try again.",
      decisionError: "We couldn’t confirm your choice. Refresh the status before trying again.",
      waitingInvoice: "Your invoice will show here after the crew finishes the job.",
      qtyPrice: "{qty} × {price}",
      estimateTotal: "Estimate total",
      invoiceTotal: "Invoice total",
      sent: "Awaiting your decision",
      approved: "Approved",
      declined: "Declined",
      withdrawn: "Withdrawn by the crew",
      withdrawnNext: "The crew withdrew this estimate. They can share an updated one here.",
      account: "See all your requests in your HandHop account",
      unpaid: "Unpaid",
      paid: "Paid",
      approve: "Approve estimate",
      decline: "Decline estimate",
      saving: "Saving your choice…",
      declinedNext: "The crew can share an updated estimate here.",
      paymentNote: "You pay the crew directly. The crew updates the invoice after they receive payment.",
      paymentMissing: "The crew has not added a payment link. Contact the crew to arrange payment.",
      pay: "Pay the crew",
      receiptLoading: "Loading request status…",
      receiptError: "We couldn’t load your request status. Refresh to try again."
    }),
    es: Object.freeze({
      finance: "Cotización y factura",
      estimate: "Cotización",
      invoice: "Factura",
      waiting: "La cuadrilla todavía no ha compartido una cotización.",
      loading: "Cargando la cotización y la factura…",
      loadError: "No pudimos cargar la cotización y la factura. Actualiza el estado para volver a intentar.",
      decisionError: "No pudimos confirmar tu decisión. Actualiza el estado antes de volver a intentar.",
      waitingInvoice: "Tu factura aparecerá aquí cuando la cuadrilla termine el trabajo.",
      qtyPrice: "{qty} × {price}",
      estimateTotal: "Total de la cotización",
      invoiceTotal: "Total de la factura",
      sent: "Pendiente de tu decisión",
      approved: "Aprobada",
      declined: "Rechazada",
      withdrawn: "Retirada por la cuadrilla",
      withdrawnNext: "La cuadrilla retiró esta cotización. Puede compartir una actualizada aquí.",
      account: "Ve todas tus solicitudes en tu cuenta de HandHop",
      unpaid: "Pendiente de pago",
      paid: "Pagada",
      approve: "Aprobar cotización",
      decline: "Rechazar cotización",
      saving: "Guardando tu decisión…",
      declinedNext: "La cuadrilla puede compartir una cotización actualizada aquí.",
      paymentNote: "Le pagas directamente a la cuadrilla. La cuadrilla actualiza la factura cuando recibe el pago.",
      paymentMissing: "La cuadrilla todavía no agregó un enlace de pago. Comunícate con ella para acordar el pago.",
      pay: "Pagar a la cuadrilla",
      receiptLoading: "Cargando el estado de la solicitud…",
      receiptError: "No pudimos cargar el estado de tu solicitud. Actualiza para volver a intentar."
    })
  });

  function lang() { return window.HH_I18N?.getLang?.() === "es" ? "es" : "en"; }
  function t(key, values = {}) {
    return (strings[lang()][key] || "").replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");
  }

  function node(tag, content, style) {
    const el = document.createElement(tag);
    if (content != null) el.textContent = content;
    if (style) el.className = style;
    return el;
  }

  function currency(cents) {
    return new Intl.NumberFormat(lang() === "es" ? "es-US" : "en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  }

  function validMoney(value) { return Number.isSafeInteger(value) && value >= 0; }

  function validDocument(value, statuses) {
    return value && typeof value.id === "string" && statuses.includes(value.status)
      && validMoney(value.totalCents) && Array.isArray(value.lines)
      && value.lines.every(line => line && typeof line.description === "string"
        && Number.isFinite(Number(line.qty)) && Number(line.qty) > 0
        && validMoney(line.unitCents) && validMoney(line.lineCents));
  }

  function paymentUrl(raw) {
    if (typeof raw !== "string" || !/^https:\/\//i.test(raw.trim())) return "";
    try {
      const url = new URL(raw.trim());
      if (url.protocol === "https:" && url.hostname && !url.username && !url.password) return url.href;
    } catch (_) { /* Unusable payment links are never rendered. */ }
    return "";
  }

  async function rpc(cfg, name, args) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(cfg.url + "/rest/v1/rpc/" + name, {
        method: "POST",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        headers: {
          apikey: cfg.key,
          Authorization: "Bearer " + cfg.key,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(args),
        signal: controller.signal
      });
      const body = await response.json();
      if (!response.ok) throw new Error("finance request failed");
      return Array.isArray(body) ? body[0] : body;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function create(mount, token) {
    let data = null;
    let signature = "";
    let config = null;
    let sequence = 0;
    let busy = false;
    let loading = false;
    let failure = "";
    let accountsOn = false;

    function remember(payload) {
      const estimate = validDocument(payload?.estimate, ["sent", "approved", "declined", "withdrawn"]) ? payload.estimate : null;
      const invoice = validDocument(payload?.invoice, ["unpaid", "paid"]) ? payload.invoice : null;
      data = payload?.enabled === true || estimate || invoice ? { estimate, invoice } : null;
    }

    function showNotice(card, label) {
      card.append(node("p", t(label), "hh-r1-home-note"));
    }

    function documentCard(doc, kind) {
      const article = node("article", null, "hh-r1-home-card");
      const header = node("header", null, "hh-r1-home-card-header");
      header.append(node("h3", t(kind)), node("span", t(doc.status), "hh-r1-home-state"));
      article.append(header);
      const items = node("ul", null, "hh-r1-home-lines");
      const fmtQty = new Intl.NumberFormat(lang() === "es" ? "es-US" : "en-US", { maximumFractionDigits: 6 });
      for (const line of doc.lines) {
        const li = node("li");
        const detail = node("span", line.description);
        detail.append(node("small", t("qtyPrice", { qty: fmtQty.format(Number(line.qty)), price: currency(line.unitCents) })));
        li.append(detail, node("strong", currency(line.lineCents)));
        items.append(li);
      }
      article.append(items);
      const total = node("p", null, "hh-r1-home-total");
      total.append(node("span", t(kind + "Total")), node("strong", currency(doc.totalCents)));
      article.append(total);
      return article;
    }

    function render(force) {
      const key = JSON.stringify([data, lang(), busy, loading, failure, accountsOn]);
      if (!force && key === signature) return;
      signature = key;
      const active = document.activeElement;
      const focusKey = mount.contains(active) ? active?.dataset?.decision : null;
      mount.replaceChildren();
      mount.hidden = !data;
      if (!data) return;
      mount.setAttribute("aria-busy", String(busy || loading));
      mount.append(node("h2", t("finance"), "hh-r1-home-title"));
      if (loading || busy) {
        const state = node("p", t(busy ? "saving" : "loading"), "hh-r1-home-note");
        state.setAttribute("role", "status");
        mount.append(state);
      }
      if (failure) {
        const error = node("p", t(failure), "hh-r1-home-error");
        error.setAttribute("role", "alert");
        mount.append(error);
      }
      if (!data.estimate && !data.invoice && !loading && !failure) showNotice(mount, "waiting");
      if (data.estimate) {
        const estimate = data.estimate;
        const article = documentCard(estimate, "estimate");
        if (estimate.status === "sent") {
          const actions = node("div", null, "hh-r1-home-actions");
          for (const [label, decision] of [["approve", "approved"], ["decline", "declined"]]) {
            const button = node("button", t(label), "hh-r1-home-action " + (decision === "approved" ? "is-primary" : ""));
            button.type = "button";
            button.dataset.decision = decision;
            button.disabled = busy || loading || Boolean(failure);
            button.addEventListener("click", () => decide(estimate.id, decision));
            actions.append(button);
          }
          article.append(actions);
        } else if (estimate.status === "declined") showNotice(article, "declinedNext");
        else if (estimate.status === "withdrawn") showNotice(article, "withdrawnNext");
        else if (!data.invoice) showNotice(article, "waitingInvoice");
        mount.append(article);
      }
      if (data.invoice) {
        const invoice = data.invoice;
        const article = documentCard(invoice, "invoice");
        if (invoice.status === "unpaid") {
          const href = paymentUrl(invoice.paymentLink);
          if (href) {
            const anchor = node("a", t("pay"), "hh-r1-home-action is-primary");
            anchor.href = href;
            anchor.target = "_blank";
            anchor.rel = "noopener noreferrer";
            anchor.referrerPolicy = "no-referrer";
            const actions = node("div", null, "hh-r1-home-actions");
            actions.append(anchor);
            article.append(actions);
            showNotice(article, "paymentNote");
          } else showNotice(article, "paymentMissing");
        }
        mount.append(article);
      }
      if (accountsOn) {
        const p = node("p", null, "hh-r1-home-account");
        const a = node("a", t("account"));
        a.href = "/account/";
        p.append(a);
        mount.append(p);
      }
      if (focusKey) {
        const replacement = mount.querySelector('[data-decision="' + focusKey + '"]:not(:disabled)');
        if (replacement) replacement.focus();
        else if (!busy && !loading) {
          const heading = mount.querySelector("h2");
          heading.tabIndex = -1;
          heading.focus();
        }
      }
    }

    async function refresh(cfg, { quiet = false } = {}) {
      config = cfg;
      if (busy) return;
      const mine = ++sequence;
      if (!quiet && data) { loading = true; failure = ""; render(); }
      try {
        const payload = await rpc(cfg, "hh_r1_public_finance", { p_token: token });
        if (mine !== sequence) return;
        remember(payload);
        failure = "";
        if (data && !accountsOn) { try { accountsOn = (await rpc(cfg, "hh_r1_home_enabled", {})) === true; } catch (_) { accountsOn = false; } }
      } catch (_) {
        if (mine !== sequence) return;
        // Absent schema or first-load errors leave the legacy receipt usable.
        if (data) failure = "loadError";
      } finally {
        if (mine === sequence) { loading = false; render(); }
      }
    }

    async function decide(estimateId, decision) {
      if (busy || loading || failure || !config || data?.estimate?.id !== estimateId || data.estimate.status !== "sent") return;
      const mine = ++sequence;
      busy = true;
      render();
      try {
        const payload = await rpc(config, "hh_r1_public_decide", { p_token: token, p_estimate_id: estimateId, p_decision: decision });
        if (mine !== sequence) return;
        if (!validDocument(payload?.estimate, ["approved", "declined"]) || payload.estimate.status !== decision) throw new Error("decision not confirmed");
        remember(payload);
        failure = "";
      } catch (_) {
        if (mine === sequence) failure = "decisionError";
      } finally {
        if (mine === sequence) {
          busy = false;
          render();
          const target = mount.querySelector(failure ? '[role="alert"]' : "h2");
          if (target) { target.tabIndex = -1; target.focus(); }
        }
      }
    }

    function reset() {
      ++sequence;
      data = null;
      loading = false;
      busy = false;
      failure = "";
      render(true);
    }

    return Object.freeze({
      refresh,
      reset,
      render,
      needsUpdate: () => Boolean(data && data.invoice?.status !== "paid")
    });
  }

  window.HandHopHomeRelease1 = Object.freeze({ create, t });
})();
