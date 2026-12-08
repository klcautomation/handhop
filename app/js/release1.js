/* Opt-in crew workspace. All marketplace changes go through authenticated RPCs. */
(function (root) {
  "use strict";
  const strings = Object.freeze({
    today:["Today","Hoy"], leads:["Leads","Prospectos"], jobs:["Jobs","Trabajos"], me:["Account","Mi cuenta"],
    nav:["Crew navigation","Navegación de la cuadrilla"], loading:["Loading…","Cargando…"], tryAgain:["Try again","Intentar de nuevo"],
    fetchError:["Couldn't load this screen. Check your connection and try again.","No pudimos cargar esta pantalla. Revisa tu conexión e inténtalo de nuevo."],
    saveError:["Couldn't save this change. Check your connection and try again.","No pudimos guardar el cambio. Revisa tu conexión e inténtalo de nuevo."],
    changed:["This item changed. Refresh before trying again.","Este elemento cambió. Actualiza la pantalla antes de intentarlo de nuevo."],
    cardRequired:["A card is required for your crew account before claiming a lead. There are no lead fees.","Tu cuadrilla debe tener una tarjeta en su cuenta antes de tomar un prospecto. No hay cargos por contacto."],
    accountPlan:["Crew account and plan","Cuenta y plan de la cuadrilla"],
    todo:["Next step","Siguiente paso"], lookLeads:["See leads","Ver prospectos"], seeJobs:["See jobs","Ver trabajos"],
    todaysJobs:["Today's jobs","Trabajos de hoy"], noToday:["No jobs scheduled for today.","No hay trabajos programados para hoy."],
    noLeads:["No unscheduled leads to show.","No hay prospectos sin programar."], noJobs:["No scheduled or finished jobs to show.","No hay trabajos programados ni terminados."],
    leadIntro:["Unscheduled requests. Claim a lead, then pick a date and time.","Prospectos sin programar. Toma uno y elige la fecha y la hora."],
    jobsIntro:["Scheduled and finished work.","Trabajos programados y terminados."],
    claim:["Claim lead","Tomar prospecto"], schedule:["Schedule job","Programar trabajo"], reviewJob:["Open job","Abrir trabajo"],
    available:["Available","Disponible"], claimed:["Claimed","Tomada"], scheduled:["Scheduled","Programado"], done:["Finished","Terminado"],
    reschedule:["Reschedule","Cambiar horario"], release:["Return lead to the board","Devolver prospecto al tablón"],
    confirmRelease:["Return this lead to the board so another crew can claim it?","¿Devolver este prospecto al tablón para que otra cuadrilla pueda tomarlo?"],
    back:["Back","Volver"], date:["Date","Fecha"], time:["Time","Hora"], setSchedule:["Save schedule","Guardar horario"],
    scheduleZone:["Times are Eastern.","Hora del Este."], past:["Choose today or a future date and time.","Elige hoy o una fecha y hora futuras."],
    scheduleHint:["Agree on a time with the homeowner before scheduling.","Acuerda un horario con el dueño de casa antes de programar el trabajo."],
    estimate:["Estimate","Cotización"], createEstimate:["Write estimate","Preparar cotización"], reviseEstimate:["Revise estimate","Modificar cotización"],
    amount:["Total","Total"], line:["Description","Descripción"], qty:["Qty","Cant."], price:["Price each ($)","Precio unitario ($)"],
    addLine:["Add item","Agregar partida"], removeLine:["Remove item","Quitar partida"], sendEstimate:["Publish estimate","Publicar cotización"],
    estimateHint:["Publish it to the homeowner's status page, then send them their private link.","Publica la cotización en la página de seguimiento y luego envíale su enlace privado al dueño de casa."],
    invalidLines:["Add at least one item with a description, a valid quantity and a price.","Agrega al menos una partida con descripción, cantidad válida y precio."],
    sent:["Waiting for approval","Pendiente de aprobación"], approved:["Approved","Aprobada"], declined:["Declined","Rechazada"],
    shareEstimate:["Share estimate link","Compartir enlace de cotización"], shareInvoice:["Share invoice link","Compartir enlace de factura"],
    linkCopied:["Link copied.","Enlace copiado."], copyLink:["Copy link","Copiar enlace"], emailLink:["Open email draft","Abrir borrador de correo"],
    textLink:["Open text draft","Abrir borrador de mensaje"], shareHint:["Send this private link only to the homeowner.","Envía este enlace privado solo al dueño de casa."],
    privateLink:["Private status link","Enlace privado de seguimiento"],
    estimateNote:["Your HandHop estimate is ready to review: ","Tu cotización de HandHop está lista para revisar: "],
    invoiceNote:["Your HandHop invoice is ready: ","Tu factura de HandHop está lista: "],
    finish:["Mark finished","Marcar como terminado"], makeInvoice:["Create invoice","Crear factura"], invoice:["Invoice","Factura"],
    paid:["Paid","Pagada"], unpaid:["Unpaid","Pendiente de pago"], markPaid:["Mark paid","Marcar como pagada"],
    confirmPaid:["Mark paid only after the crew receives the money. Confirm?","Marca la factura como pagada solo cuando la cuadrilla reciba el dinero. ¿Confirmas?"],
    noLink:["Save your crew's payment link before creating the invoice.","Guarda el enlace de pago de tu cuadrilla antes de crear la factura."],
    paymentLink:["Crew payment link","Enlace de pago de la cuadrilla"], manageLink:["Manage payment link","Administrar enlace de pago"],
    linkHint:["Paste your crew's HTTPS payment link. Homeowners pay your crew directly. HandHop does not hold the money.","Pega el enlace HTTPS de pago de tu cuadrilla. Los dueños de casa le pagan directamente a tu cuadrilla. HandHop no recibe el dinero."],
    saveLink:["Save payment link","Guardar enlace de pago"], linkSaved:["Payment link saved.","Se guardó el enlace de pago."],
    invalidLink:["Enter a valid HTTPS payment link.","Ingresa un enlace de pago HTTPS válido."],
    noManage:["Your crew owner or admin manages estimates, invoices and the payment link.","El dueño o administrador de tu cuadrilla gestiona las cotizaciones, facturas y el enlace de pago."],
    legacy:["Existing crew jobs","Trabajos existentes de la cuadrilla"], settings:["Crew settings","Configuración de la cuadrilla"],
    signOut:["Sign out","Cerrar sesión"], switchWorkspace:["Switch workspace","Cambiar de espacio de trabajo"],
    parts:["Parts run","Ir por materiales"], partsError:["Couldn't open Parts run.","No pudimos abrir Ir por materiales."],
    missingJob:["This request isn't available to your crew.","Esta solicitud no está disponible para tu cuadrilla."],
    language:["Language","Idioma"], noEstimate:["No approved estimate is available for this finished job.","Este trabajo terminado no tiene una cotización aprobada."],
    waiting:["Waiting for the homeowner. Open the job again to check for their decision.","Estamos esperando al dueño de casa. Vuelve a abrir el trabajo para ver su decisión."],
    refresh:["Check for a response","Ver si hay respuesta"],
    signIn:["Sign in again to continue.","Vuelve a iniciar sesión para continuar."],
    inactive:["This action is not available for your crew.","Esta acción no está disponible para tu cuadrilla."],
    payState:["Check your payment provider before marking an invoice paid.","Confirma el pago con tu proveedor antes de marcar la factura como pagada."],
    supportLegacy:["Manage your crew's existing work in its current view.","Administra los trabajos existentes de tu cuadrilla en su vista actual."],
    withdrawn:["Withdrawn","Retirada"], withdraw:["Withdraw estimate","Retirar cotización"],
    confirmWithdraw:["Withdraw this estimate? The homeowner can no longer approve it. You can send a new one or return the lead to the board.","¿Retirar esta cotización? El dueño de casa ya no podrá aprobarla. Puedes enviar una nueva o devolver el prospecto al tablón."],
    withdrawnHint:["Estimate withdrawn. Send a new one or return the lead to the board.","Cotización retirada. Envía una nueva o devuelve el prospecto al tablón."],
    call:["Call homeowner","Llamar al dueño de casa"],
    errScheduleFirst:["Schedule the job before writing an estimate.","Programa el trabajo antes de preparar la cotización."],
    errAlreadySent:["An estimate is already waiting for the homeowner. Withdraw it to send a different one.","Ya hay una cotización esperando al dueño de casa. Retírala para enviar otra."],
    errApproveFirst:["The homeowner has to approve the estimate first. If plans changed, withdraw the estimate.","El dueño de casa tiene que aprobar la cotización primero. Si los planes cambiaron, retira la cotización."],
    errCannotRelease:["Withdraw the estimate before returning this lead to the board.","Retira la cotización antes de devolver el prospecto al tablón."],
    errFinishFirst:["Mark the job finished before creating the invoice.","Marca el trabajo como terminado antes de crear la factura."],
    errNothingToWithdraw:["There is no open estimate to withdraw.","No hay una cotización abierta para retirar."]
  });
  const locale = lang => lang === "es" ? "es-US" : "en-US";
  function cash(cents, lang) {
    return new Intl.NumberFormat(locale(lang), {style:"currency",currency:"USD"}).format(Number(cents || 0) / 100);
  }
  function paymentURL(value) {
    try {
      const v = String(value || "").trim();
      if (v.length > 2048 || /[\s\u0000-\u001f\u007f\\]/u.test(v)) return "";
      const u = new URL(v);
      if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return "";
      return v;
    } catch (_) { return ""; }
  }
  function lineInput(desc, qty, price) {
    const description = String(desc || "").trim();
    const quantity = String(qty || "").trim().replace(",", ".");
    const dollars = String(price ?? "").trim().replace(",", ".");
    if (!description || description.length > 160 || !/^\d{1,4}(?:\.\d{1,2})?$/.test(quantity)
      || !/^\d{1,6}(?:\.\d{1,2})?$/.test(dollars)) return null;
    const q = Number(quantity), cents = Math.round(Number(dollars) * 100);
    return q > 0 && q <= 9999 && cents <= 99999999 ? {description, qty:q, unitCents:cents} : null;
  }
  const previewLine = l => Math.round(Math.round(l.qty*100)*l.unitCents/100);
  function isOngoing(status) { return status === "claimed" || status === "scheduled"; }
  function workspaceRows(rows, ws, stage) {
    const all = Array.isArray(rows) ? rows : [];
    const mine = r => r.claimedByWorkspaceId === ws;
    const open = r => !r.claimedByWorkspaceId && ["pending_review","approved"].includes(r.status);
    const leads = all.filter(r => open(r) || mine(r) && stage(r) === "claimed");
    const jobs = all.filter(r => mine(r) && ["scheduled","completed"].includes(stage(r)))
      .sort((a,b) => (stage(a)==="completed") - (stage(b)==="completed") || (stage(a)==="completed" ? -1 : 1) *
        (String(a.scheduledDate || "") + String(a.scheduledTime || "")).localeCompare(String(b.scheduledDate || "") + String(b.scheduledTime || "")));
    const owned = all.filter(mine);
    return {leads,jobs,owned};
  }
  const mappings = {
    config: ["hh_r1_config", w => ({p_workspace_id:w})],
    finance: ["hh_r1_finance", (w,id) => ({p_workspace_id:w,p_request_id:id})],
    sendEstimate: ["hh_r1_send_estimate", (w,id,lines) => ({p_workspace_id:w,p_request_id:id,p_lines:lines})],
    savePayment: ["hh_r1_set_payment_link", (w,link) => ({p_workspace_id:w,p_payment_link:link})],
    createInvoice: ["hh_r1_create_invoice", (w,id) => ({p_workspace_id:w,p_request_id:id})],
    markPaid: ["hh_r1_mark_paid", (w,id) => ({p_workspace_id:w,p_request_id:id})],
    withdraw: ["hh_r1_withdraw_estimate", (w,id) => ({p_workspace_id:w,p_request_id:id})]
  };
  function attachServer(Server) {
    for (const [key,[fn,args]] of Object.entries(mappings)) {
      Server.prototype["r1_"+key] = function (token,...params) { return this._rpc(token,fn,args(...params)); };
    }
  }
  function mount(el, ctx) {
    const {h,lang,ws,go,rest,screen,id,perm,stage,trad,day,clock,config} = ctx;
    const L = k => strings[k]?.[lang==="es" ? 1 : 0] || k;
    const refresh = () => { if (el.isConnected) ctx.refresh(); };
    const get = (method,...args) => ctx.read(method,...args);
    const change = (method,...args) => ctx.change(method,...args);
    const partOf = (key, suffix="") => "#/r1/" + key + (suffix ? "/" + encodeURIComponent(suffix) : "");
    const btn = (key, fn, primary=false, extras={}) => h("button",{type:"button",class:primary?"r1-primary":"r1-secondary",onclick:fn,...extras},L(key));
    const link = (key, hash, primary=false, attrs={}) => h("a",{class:primary?"r1-primary":"r1-secondary",href:hash,...attrs},L(key));
    const card = (...k) => h("section",{class:"r1-card"},k);
    const message = (key,attrs={}) => h("p",{class:"r1-muted",...attrs},L(key));
    const warn = (key) => h("p",{class:"r1-warning",role:"alert"},L(key));
    const headerKey = screen === "schedule" ? "schedule" : screen === "estimate" ? "estimate" : screen === "share" ? "privateLink" : screen === "parts" ? "parts" : screen === "job" ? "jobs" : screen;
    const stageKey = screen === "schedule" ? "leads" : ["job","estimate","share","parts"].includes(screen) ? "jobs" : screen;
    const panel = h("div",{class:"r1-panel","aria-busy":"true"},message("loading",{role:"status"}));
    const nav = h("nav",{class:"r1-nav","aria-label":L("nav")},
      [["today","calendar-days"],["leads","inbox"],["jobs","briefcase-business"],["me","user-round"]].map(([key,icon]) =>
        h("a",{href:partOf(key),"aria-current":stageKey===key?"page":null},
          h("img",{src:"vendor/lucide/"+icon+".svg",alt:"",width:20,height:20}),L(key))));
    const backTo = ["estimate","share"].includes(screen) ? partOf("job",id) : screen === "schedule" ? partOf("leads") : screen === "job" ? partOf("jobs") : "";
    el.replaceChildren(...[h("header",{class:"r1-header"},
      h("p",{class:"r1-brand"},ctx.workspaceName || "HandHop by KLC"),
      h("div",{class:"r1-lang",role:"group","aria-label":L("language")},
        ["en","es"].map(code => h("button",{type:"button","data-hh-lang":code,"aria-pressed":String(code === lang)},code.toUpperCase())))),
      backTo ? link("back",backTo,false,{class:"r1-back"}) : null,
      screen !== "parts" ? h("h1",{},L(headerKey)) : null,panel,nav].filter(Boolean));
    // replaceChildren() would print null/false as text, so drop empty slots first.
    const paint = (...items) => { if (el.isConnected) { panel.setAttribute("aria-busy","false"); panel.replaceChildren(...items.flat().filter(x => x != null && x !== false)); } };
    const r1Errors = {r1_schedule_first:"errScheduleFirst",r1_estimate_already_sent:"errAlreadySent",r1_approve_first:"errApproveFirst",
      r1_cannot_release_estimated_job:"errCannotRelease",r1_finish_first:"errFinishFirst",r1_nothing_to_withdraw:"errNothingToWithdraw",
      r1_payment_link_required:"noLink",r1_invalid_payment_link:"invalidLink",r1_invalid_lines:"invalidLines",
      r1_estimate_changed:"changed",r1_estimate_decided:"changed",r1_not_allowed:"inactive"};
    const errorKey = (e, defaultKey) => {
      const m = String(e?.message || "").match(/\br1_[a-z_]+\b/);
      if (m && r1Errors[m[0]]) return r1Errors[m[0]];
      return e?.code === "unauthenticated" ? "signIn" : e?.code === "card_required" ? "cardRequired" : e?.code === "conflict" ? "changed" : e?.code === "forbidden" ? "inactive" : defaultKey;
    };
    const telLink = phone => { const d=String(phone||"").replace(/\D/g,""); const n=d.length===10 ? "+1"+d : /^1\d{10}$/.test(d) ? "+"+d : "";
      return n ? h("a",{class:"r1-secondary r1-tel",href:"tel:"+n},L("call")+" · "+(d.length===11?d.slice(1):d).replace(/(\d{3})(\d{3})(\d{4})/,"($1) $2-$3")) : null; };
    function action(key, fn, opts={}) {
      const note = h("div",{role:"status"});
      const b = btn(key,async () => {
        if (b.disabled) return;
        b.disabled = true; note.textContent="";
        try { await fn(note); }
        catch(e) { if (el.isConnected) { const k=errorKey(e,"saveError"); note.replaceChildren(warn(k)); if(k==="cardRequired") note.append(link("accountPlan",ctx.cardUrl)); } }
        finally { b.disabled=false; }
      },opts.primary!==false,opts.attributes||{});
      return h("div",{class:"r1-action"},b,note);
    }
    const title = r => r.title || (r.category ? trad(r.category) : L("jobs"));
    function summary(r,key,href) {
      const st=stage(r);
      return card(h("h2",{},title(r)), h("p",{class:"r1-muted"},[r.townOrZip,r.customerName].filter(Boolean).join(" / ")),
        h("p",{class:"r1-tag"},L(st==="completed"?"done":st==="scheduled"?"scheduled":st==="claimed"?"claimed":"available")),
        r.scheduledDate ? h("p",{},day(r.scheduledDate)+" / "+clock(r.scheduledTime)) : null,
        key==="claim" && perm("request:act") ? action("claim",async()=>{ await change("claimJobRequest",ws,r.id); go(partOf("schedule",r.id)); })
          : href ? link(key,href,true) : null);
    }
    function editor(r, old) {
      const rows = h("div",{class:"r1-lines"});
      const err = h("div",{role:"status"});
      const total = h("strong",{},cash(0,lang));
      function values() { return [...rows.children].map(el => lineInput(el.children[0].lastChild.value,el.children[1].lastChild.value,el.children[2].lastChild.value)); }
      function update() { total.textContent=cash(values().reduce((n,l)=>n+(l?previewLine(l):0),0),lang); }
      function add(defaults={}) {
        if (rows.children.length >= 25) return;
        const f = (k, attrs) => h("label",{},L(k),h("input",attrs));
        const remove = btn("removeLine",()=>{ if(rows.children.length>1) { row.remove(); update(); } },false);
        const row = h("div",{class:"r1-line",oninput:update},
          f("line",{type:"text",maxlength:160,value:defaults.description || ""}),
          f("qty",{type:"text",inputmode:"decimal",value:defaults.qty ?? "1"}),
          f("price",{type:"text",inputmode:"decimal",value:defaults.unitCents == null ? "" : (defaults.unitCents/100).toFixed(2)}),
          remove);
        rows.append(row); update(); return row;
      }
      (old?.lines?.length ? old.lines : [{}]).forEach(add);
      paint(card(h("h2",{},title(r)),message("estimateHint"),rows,
        btn("addLine",()=>add()?.querySelector("input").focus()),h("p",{class:"r1-total"},L("amount"),total),
        err,action("sendEstimate",async()=>{
          err.textContent="";
          const lines=values();
          if (!lines.length || lines.some(x=>!x) || lines.reduce((n,l)=>n+previewLine(l),0)<=0 || lines.reduce((n,l)=>n+previewLine(l),0)>100000000) { err.replaceChildren(warn("invalidLines")); return; }
          await change("r1_sendEstimate",ws,r.id,lines);
          go(partOf("share",r.id));
        })));
    }
    function showShare(r,fin) {
      if (!fin.statusToken || (!fin.estimate && !fin.invoice)) return paint(warn("missingJob"));
      const url=new URL("/post-a-job/",location.origin);
      url.searchParams.set("status",fin.statusToken);
      const value=url.href, msg=L(fin.invoice?"invoiceNote":"estimateNote")+value;
      const mail=String(r.customerEmail||"").trim(), phone=String(r.customerPhone||"").replace(/\D/g,"");
      const digits=phone.length===10 ? "+1"+phone : /^1\d{10}$/.test(phone) ? "+"+phone : "";
      const field=h("input",{type:"url",value,readonly:true,"aria-label":L("privateLink")});
      const smsJoin=/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "&" : "?";
      paint(card(h("h2",{},title(r)),message("shareHint"),field,
        action("copyLink",async(note)=>{
          try { await navigator.clipboard.writeText(value); note.textContent=L("linkCopied"); }
          catch (_) { field.focus(); field.select(); throw _; }
        }),
        /^[^\s@?&#,;]+@[^\s@?&#,;]+\.[^\s@?&#,;]+$/.test(mail) ? link("emailLink","mailto:"+encodeURIComponent(mail)+"?subject="+encodeURIComponent(L(fin.invoice?"invoice":"estimate"))+"&body="+encodeURIComponent(msg)) : null,
        digits ? link("textLink","sms:"+digits+smsJoin+"body="+encodeURIComponent(msg)) : null));
    }
    function amounts(item) {
      return h("div",{class:"r1-amounts"},(item.lines || []).map(l => h("p",{class:"r1-amount-row"},
        h("span",{},l.description,h("small",{},String(l.qty)+" × "+cash(l.unitCents,lang))),h("strong",{},cash(l.lineCents,lang)))),
        h("p",{class:"r1-total"},L("amount"),h("strong",{},cash(item.totalCents,lang))));
    }
    function jobDetail(r, fin) {
      const e=fin.estimate, inv=fin.invoice, completed=stage(r)==="completed", manage=config.canManageMoney===true;
      const shareOK=manage && !!fin.statusToken;
      const next = !manage ? (!completed && e?.status==="approved" && perm("request:act") ? action("finish",async()=>{ await change("completeJobRequest",ws,r.id); refresh(); }) : message("noManage"))
        : inv?.status === "unpaid" ? action("markPaid",async()=>{
          if (!root.confirm(L("confirmPaid"))) return;
          await change("r1_markPaid",ws,r.id); refresh();
        }) : inv?.status === "paid" ? null
        : completed && e?.status === "approved" ? (config.paymentLink ? action("makeInvoice",async()=>{
          await change("r1_createInvoice",ws,r.id); go(partOf("share",r.id));
        }) : h("div",{},message("noLink"),link("manageLink",partOf("me"),true)))
        : completed ? message("noEstimate")
        : !e || e.status==="declined" || e.status==="withdrawn" ? h("div",{},e?.status==="withdrawn" ? message("withdrawnHint") : null,link(e?"reviseEstimate":"createEstimate",partOf("estimate",r.id),true))
        : e.status==="approved" ? action("finish",async()=>{ await change("completeJobRequest",ws,r.id); refresh(); })
        : h("div",{},message("waiting"),btn("refresh",refresh));
      const canWithdraw = manage && !completed && !inv && (e?.status==="sent" || e?.status==="approved");
      const withdraw = canWithdraw ? action("withdraw",async()=>{
          if (!root.confirm(L("confirmWithdraw"))) return;
          await change("r1_withdraw",ws,r.id); refresh();
        },{primary:false}) : null;
      paint(card(h("h2",{},title(r)), h("p",{class:"r1-tag"},L(completed?"done":"scheduled")),
        h("p",{},[r.scheduledDate ? day(r.scheduledDate) : "",clock(r.scheduledTime),r.customerName].filter(Boolean).join(" / ")),
        r.streetAddress ? h("p",{class:"r1-muted"},r.streetAddress) : null, !completed ? telLink(r.customerPhone) : null),
      card(h("h2",{},L(inv?"invoice":"estimate")),inv || e ? h("p",{class:"r1-tag"},L((inv || e).status)) : null,
        inv || e ? amounts(inv || e) : null,
        next,inv?.status==="unpaid" ? message("payState") : null,
        shareOK && (inv || e?.status==="sent") ? link(inv?"shareInvoice":"shareEstimate",partOf("share",r.id)) : null, withdraw),
      link("parts",partOf("parts",r.id)),
      ...(!completed && perm("request:act") ? [link("reschedule",partOf("schedule",r.id))] : []));
    }
    async function main() {
      if (screen === "me") {
        const input=h("input",{type:"url",id:"r1-pay",maxlength:2048,value:config.paymentLink||"",autocomplete:"off"});
        const feedback=h("div",{role:"status"});
        return paint(card(h("h2",{},L("paymentLink")),message("linkHint"), config.canManageMoney ? h("div",{},
          h("label",{for:"r1-pay"},L("paymentLink")),input,feedback,action("saveLink",async()=>{
            const link=paymentURL(input.value);
            if (!link) { feedback.replaceChildren(warn("invalidLink")); return; }
            await change("r1_savePayment",ws,link); ctx.configChanged(link); feedback.textContent=L("linkSaved");
          })) : message("noManage")),
          card(message("supportLegacy"),link("legacy","#/list"),link("settings","#/settings"),
            link("switchWorkspace","#/ws"),btn("signOut",ctx.signOut)));
      }
      const data=workspaceRows(await get("listJobRequests",ws),ws,stage);
      if (screen==="leads") return paint(message("leadIntro"),...(data.leads.length ? data.leads.map(r =>
        summary(r,stage(r)==="claimed"?"schedule":"claim",stage(r)==="claimed" && perm("request:act")?partOf("schedule",r.id):"")) : [message("noLeads")]));
      if (screen==="jobs") return paint(message("jobsIntro"),...(data.jobs.length ? data.jobs.map(r=>summary(r,"reviewJob",partOf("job",r.id))) : [message("noJobs")]));
      if (screen==="today") {
        const jobs=data.jobs.filter(r=>r.scheduledDate===ctx.today() && stage(r)!=="completed");
        return paint(card(h("h2",{},L("todo")),data.leads.length && !jobs.length ? link("lookLeads",partOf("leads"),true) : link("seeJobs",partOf("jobs"),true)),
          h("h2",{},L("todaysJobs")), ...(jobs.length ? jobs.map(r=>summary(r,"reviewJob",partOf("job",r.id))) : [message("noToday")]));
      }
      const r=data.owned.find(o=>o.id===id);
      if (!r || (!isOngoing(stage(r)) && stage(r)!=="completed")) return paint(warn("missingJob"));
      if (screen==="schedule") {
        if (!perm("request:act") || !isOngoing(stage(r))) return paint(warn("inactive"),link("seeJobs",partOf("jobs")));
        const d=h("input",{type:"date",id:"r1-date",min:ctx.today(),value:r.scheduledDate||""});
        const tm=h("input",{type:"time",id:"r1-time",value:r.scheduledTime||""});
        const error=h("div",{role:"status"});
        return paint(card(h("h2",{},title(r)),message("scheduleHint"),
          telLink(r.customerPhone),
          h("label",{for:"r1-date"},L("date")),d,h("label",{for:"r1-time"},L("time")),tm,message("scheduleZone"),error,
          action("setSchedule",async()=>{
            if(!d.value || d.value<ctx.today() || !tm.value) { error.replaceChildren(warn("past")); return; }
            await change("scheduleJobRequest",ws,r.id,{date:d.value,time:tm.value,quote:r.crewQuote||"",note:r.crewNote||""});
            go(partOf("job",r.id));
          }),
          stage(r)==="claimed" && perm("request:release") ? action("release",async()=>{
            if(!root.confirm(L("confirmRelease"))) return;
            await change("releaseJobRequest",ws,r.id);
            go(partOf("leads"));
          },{primary:false}) : null));
      }
      if (!data.jobs.some(x=>x.id===id)) return paint(warn("missingJob"));
      if (screen==="parts") {
        const host=h("section",{class:"r1-parts-host"});
        paint(host);
        if (root.HandHopR1Parts) {
          const onBack=()=>go(partOf("job",id)); await root.HandHopR1Parts.mount(host,{lang,onBack,town:r.townOrZip});
        }
        else paint(warn("partsError"),btn("tryAgain",refresh));
        return;
      }
      const finance=await get("r1_finance",ws,r.id);
      if (screen==="estimate") {
        if (!config.canManageMoney || stage(r)!=="scheduled" || finance.invoice || ["sent","approved"].includes(finance.estimate?.status))
          return paint(warn("inactive"),link("reviewJob",partOf("job",id)));
        return editor(r,finance.estimate);
      }
      if (screen==="share" && config.canManageMoney) return showShare(r,finance);
      return jobDetail(r,finance);
    }
    return main().catch(e=>paint(warn(errorKey(e,"fetchError")),btn("tryAgain",refresh)));
  }
  const api={attachServer,mount,strings,lineInput,paymentURL,workspaceRows};
  if(typeof module!=="undefined") module.exports=api;
  else { root.HHRelease1=Object.freeze(api); if (root.HHSupabase?.SupabaseServer) attachServer(root.HHSupabase.SupabaseServer); }
})(typeof window==="undefined" ? globalThis : window);
