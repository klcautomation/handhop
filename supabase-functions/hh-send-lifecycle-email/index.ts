// HandHop lifecycle email sender. Requires a signed-in crew member (owner or admin of the job's workspace).
// The recipient is always read from the database, never from the request, so this can never be an open relay.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://handhop.klcautomation.net";
const ALLOWED_ORIGIN = SITE;
const FOOTER = "KLC Automation LLC, 1946 Fisher Ln, Jeffersonville, IN 47130";
const STRIPE_RE = /^https:\/\/(buy|checkout)\.stripe\.com\/[A-Za-z0-9\/_#?=&.%-]+$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,80}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = ["booking_confirmed", "arrival_update", "on_the_way", "running_late", "job_completed", "review_request", "crew_new_booking"];
// crew members may send these for jobs assigned to them (the field clock); everything else is owner/admin only
const CREW_TYPES = ["on_the_way", "running_late", "job_completed"];
const RESERVED_MAIL = /@(example\.(com|org|net)|[^@]*\.(test|invalid|example|localhost))$/i;
const TZ = "America/Kentucky/Louisville";

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clean = (s: unknown) => String(s ?? "").replace(/\u2014/g, ", ").replace(/\s+/g, " ").trim();

function fmtWindow(a?: string | null, b?: string | null): string {
  if (!a) return "";
  const s = new Date(a);
  const day = s.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: TZ });
  const t = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  return day + ", " + t(s) + (b ? " to " + t(new Date(b)) : "");
}
async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

type Ctx = { crew: string; first: string; service: string; windowText: string; note: string; portal: string; pay: string; amount: string; ref: string; review?: string; neighbor?: string };
type Block = { p?: string; btn?: { label: string; url: string } };

function render(type: string, c: Ctx) {
  const hi = c.first ? "Hi " + c.first + "," : "Hi,";
  const B: Block[] = [{ p: hi }];
  let subject = "";
  if (type === "slot_claimed") {
    subject = "You are booked with " + c.crew;
    B.push({ p: "You claimed the opening with " + c.crew + (c.service ? " for " + c.service : "") + ". You are on the schedule." });
    if (c.windowText) B.push({ p: "Time window: " + c.windowText });
    if (c.ref) B.push({ p: "Your reference: " + c.ref });
    B.push({ p: "Need to change something? Just reply to this email." });
  } else if (type === "booking_confirmed" || type === "booking_received") {
    subject = "We got your request, " + c.crew;
    B.push({ p: "Thanks for reaching out to " + c.crew + ". We received your request" + (c.service ? " for " + c.service : "") + " and will be in touch to confirm the details." });
    if (c.windowText) B.push({ p: "Time window: " + c.windowText });
    if (c.ref) B.push({ p: "Your reference: " + c.ref });
    if (c.portal) B.push({ p: "You can check on your job any time with your private link.", btn: { label: "Open your job page", url: c.portal } });
  } else if (type === "arrival_update") {
    subject = "Your arrival window from " + c.crew;
    B.push({ p: c.windowText ? "Here is your arrival window: " + c.windowText + "." : "We will share your arrival window soon." });
    if (c.note) B.push({ p: "A note from your crew: " + c.note });
    if (c.portal) B.push({ p: "Check the latest any time with your private link.", btn: { label: "Open your job page", url: c.portal } });
  } else if (type === "on_the_way") {
    subject = c.crew + " is on the way";
    B.push({ p: "Good news. " + c.crew + " is on the way" + (c.service ? " for your " + c.service : "") + "." });
    if (c.windowText) B.push({ p: "Arrival window: " + c.windowText + "." });
    if (c.portal) B.push({ p: "Check the latest any time with your private link.", btn: { label: "Open your job page", url: c.portal } });
  } else if (type === "running_late") {
    subject = "Running a little late, " + c.crew;
    B.push({ p: c.crew + " is running a little behind schedule today. Thank you for your patience. We will be there as soon as we can." });
    if (c.note) B.push({ p: "A note from your crew: " + c.note });
    if (c.portal) B.push({ p: "Check the latest any time with your private link.", btn: { label: "Open your job page", url: c.portal } });
  } else if (type === "review_request") {
    subject = "How did we do?";
    B.push({ p: "Thank you for choosing " + c.crew + (c.service ? " for your " + c.service : "") + ". How did we do? We would love to hear about your experience." });
    if (c.review) B.push({ p: "It only takes a minute and helps a local business.", btn: { label: "Leave a quick review", url: c.review } });
    else if (c.portal) B.push({ p: "You can share your feedback from your job page.", btn: { label: "Share your feedback", url: c.portal } });
    else B.push({ p: "Just reply to this email and let us know." });
  } else if (type === "job_completed") {
    subject = "Your job is complete, thank you";
    B.push({ p: "Your job with " + c.crew + (c.service ? " (" + c.service + ")" : "") + " is complete. Thank you for your business." });
    if (c.amount) B.push({ p: "Final amount: " + c.amount });
    if (c.portal) B.push({ p: "View your job summary and photos.", btn: { label: "View your job summary", url: c.portal } });
    if (c.pay) B.push({ p: "Pay online securely with Stripe.", btn: { label: "Pay securely online", url: c.pay } });
    if (c.neighbor) B.push({ p: "Know a neighbor who wants the same work? Share this link with them.", btn: { label: "Share with a neighbor", url: c.neighbor } });
  } else if (type === "crew_slot_claimed") {
    subject = "Your open hour was claimed";
    B.length = 0;
    B.push({ p: "Hi," });
    B.push({ p: "A homeowner claimed your open hour" + (c.service ? " for " + c.service : "") + (c.windowText ? " (" + c.windowText + ")" : "") + (c.ref ? ", reference " + c.ref : "") + ". It is already on your schedule.", btn: { label: "Open your schedule", url: SITE + "/app/" } });
  } else {
    subject = "Booking request waiting in your HandHop inbox";
    B.length = 0;
    B.push({ p: "Hi," });
    B.push({ p: "A customer sent a booking request" + (c.service ? " for " + c.service : "") + (c.ref ? " (reference " + c.ref + ")" : "") + ".", btn: { label: "Open your booking requests", url: SITE + "/app/" } });
  }
  const sign = c.crew === "your crew" ? "HandHop" : c.crew;
  const tl: string[] = [];
  for (const x of B) { if (x.p) tl.push(x.p); if (x.btn) tl.push(x.btn.label + ": " + x.btn.url); tl.push(""); }
  const text = tl.join("\n") + "\nThank you,\n" + sign + "\n\n" + FOOTER + "\n";
  const body = B.map((x) =>
    (x.p ? "<p style=\"margin:0 0 14px 0;font-size:16px;line-height:1.5;color:#1b2a3a\">" + esc(x.p) + "</p>" : "") +
    (x.btn ? "<p style=\"margin:0 0 18px 0\"><a href=\"" + esc(x.btn.url) + "\" style=\"display:inline-block;background:#1f6feb;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px;font-size:16px\">" + esc(x.btn.label) + "</a></p>" : "")
  ).join("");
  const html = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + esc(subject) + "</title></head>" +
    "<body style=\"margin:0;padding:0;background:#f4f6f9\"><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f4f6f9\"><tr><td align=\"center\" style=\"padding:16px\">" +
    "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;background:#ffffff;border-radius:10px;font-family:Arial,Helvetica,sans-serif\"><tr><td style=\"padding:24px\">" +
    body + "<p style=\"margin:0;font-size:16px;line-height:1.5;color:#1b2a3a\">Thank you,<br>" + esc(sign) + "</p>" +
    "<hr style=\"border:none;border-top:1px solid #dde3ea;margin:22px 0 12px 0\"><p style=\"margin:0;font-size:12px;line-height:1.4;color:#5b6b7c\">" + esc(FOOTER) + "</p>" +
    "</td></tr></table></td></tr></table></body></html>";
  return { subject, text, html };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405, origin);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM") || "HandHop <noreply@send.klcautomation.net>";
  const send = async (to: string, mail: { subject: string; text: string; html: string }, replyTo?: string) => {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: mail.subject, text: mail.text, html: mail.html, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    let rj: any = {}; try { rj = await resp.json(); } catch { /* ignore */ }
    return { ok: resp.ok, id: rj.id };
  };
  // Activity feed row for the crew app (job_email_logs). Never blocks or fails the send.
  const logMail = async (row: Record<string, unknown>) => {
    try { await admin.from("job_email_logs").insert({ ...row, subject: String(row.subject || "").slice(0, 200), to_email: String(row.to_email || "").slice(0, 200) }); } catch { /* ignore */ }
  };

  // Public path: booking received. Anyone who just submitted the booking form can trigger exactly one
  // confirmation to the address already stored on that booking (ref + email must match), never to a typed address.
  let pub: any = null;
  try { pub = await req.clone().json(); } catch { /* handled below */ }
  if (pub && pub.type === "booking_received") {
    const okReply = json({ ok: true }, 200, origin);
    if (!key) return json({ ok: false, configured: false, message: "Automated email is ready once Resend is connected." }, 200, origin);
    const ref = String(pub.booking_ref || ""), em = String(pub.email || "").trim().toLowerCase();
    if (!/^[A-Za-z0-9-]{4,40}$/.test(ref) || !em) return okReply;
    const row = (await admin.from("booking_requests").select("id,workspace_id,booking_ref,service_name,slot_start,slot_end,first_name,email,created_at,source").eq("booking_ref", ref).maybeSingle()).data;
    if (!row || String(row.email || "").trim().toLowerCase() !== em) return okReply;
    if (Date.now() - new Date(row.created_at).getTime() > 15 * 60 * 1000) return okReply;
    const ws = (await admin.from("workspaces").select("name,legal_business_name,booking_enabled,owner_id").eq("id", row.workspace_id).maybeSingle()).data;
    if (!ws?.booking_enabled) return okReply;
    const day = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const recent = await admin.from("hh_email_log").select("id", { count: "exact", head: true }).eq("to_email", em).gt("created_at", day);
    if ((recent.count || 0) >= 3) return okReply;
    const ins = await admin.from("hh_email_log").insert({ kind: "booking_received", booking_request_id: row.id, to_email: em });
    if (ins.error) return okReply; // already sent once
    const crew = clean(ws.legal_business_name || ws.name) || "your crew";
    let ownerEmail = "";
    try { const o = await admin.auth.admin.getUserById(ws.owner_id); ownerEmail = clean(o.data?.user?.email); } catch { /* ignore */ }
    const ok1 = !!ownerEmail && !RESERVED_MAIL.test(ownerEmail);
    const isSlot = row.source === "open_slot";
    const brMail = render(isSlot ? "slot_claimed" : "booking_received", { crew, first: clean(row.first_name), service: clean(row.service_name), windowText: row.slot_start ? fmtWindow(row.slot_start, row.slot_end) : "", note: "", portal: "", pay: "", amount: "", ref: clean(row.booking_ref) });
    // Reserved test domains are never handed to the mail provider: logged as skipped so QA can run end to end.
    const sr = RESERVED_MAIL.test(em) ? { ok: true, id: undefined, skipped: true } : { ...(await send(em, brMail, ok1 ? ownerEmail : undefined)), skipped: false };
    await logMail({ workspace_id: row.workspace_id, booking_request_id: row.id, kind: "booking_received", subject: brMail.subject, to_email: em, status: sr.skipped ? "skipped" : sr.ok ? "sent" : "failed", provider_id: sr.id || null });
    if (ownerEmail) {
      const al = await admin.from("hh_email_log").insert({ kind: "crew_alert", booking_request_id: row.id, to_email: ownerEmail });
      if (!al.error) {
        const cm = render(isSlot ? "crew_slot_claimed" : "crew_new_booking", { crew, first: "", service: clean(row.service_name), windowText: isSlot && row.slot_start ? fmtWindow(row.slot_start, row.slot_end) : "", note: "", portal: "", pay: "", amount: "", ref: clean(row.booking_ref) });
        const cr = ok1 ? { ...(await send(ownerEmail, cm)), skipped: false } : { ok: true, id: undefined, skipped: true };
        await logMail({ workspace_id: row.workspace_id, booking_request_id: row.id, kind: "crew_new_booking", subject: cm.subject, to_email: ownerEmail, status: cr.skipped ? "skipped" : cr.ok ? "sent" : "failed", provider_id: cr.id || null });
      }
    }
    return okReply;
  }

  // 1) authenticate (all other types)
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
  if (!m) return json({ ok: false, error: "unauthorized" }, 401, origin);
  const { data: ud, error: ue } = await admin.auth.getUser(m[1]);
  if (ue || !ud?.user) return json({ ok: false, error: "unauthorized" }, 401, origin);
  const user = ud.user;

  // 2) validate input
  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, error: "bad_request" }, 400, origin); }
  const type = String(body?.type || "");
  if (!TYPES.includes(type)) return json({ ok: false, error: "bad_type" }, 400, origin);
  const jobId = body?.job_id ? String(body.job_id) : "";
  const brId = body?.booking_request_id ? String(body.booking_request_id) : "";
  if ((jobId && !UUID_RE.test(jobId)) || (brId && !UUID_RE.test(brId)) || (!jobId && !brId)) return json({ ok: false, error: "bad_request" }, 400, origin);

  // 3) resolve workspace and verify membership (owner or admin)
  let wsId = "", job: any = null, br: any = null;
  if (jobId) {
    const r = await admin.from("jobs").select("id,workspace_id,customer_id,customer_name,service,job_date,start_time,price_cents,status").eq("id", jobId).maybeSingle();
    job = r.data; if (!job) return json({ ok: false, error: "forbidden" }, 403, origin);
    wsId = job.workspace_id;
  } else {
    const r = await admin.from("booking_requests").select("id,workspace_id,booking_ref,service_name,slot_start,slot_end,first_name,email,job_id").eq("id", brId).maybeSingle();
    br = r.data; if (!br) return json({ ok: false, error: "forbidden" }, 403, origin);
    wsId = br.workspace_id;
  }
  const mem = await admin.from("memberships").select("role").eq("workspace_id", wsId).eq("user_id", user.id).maybeSingle();
  const role = String(mem.data?.role || "");
  const crewOk = role === "crew" && !!job && CREW_TYPES.includes(type) && (await admin.from("jobs").select("assigned_to").eq("id", job.id).maybeSingle()).data?.assigned_to === user.id;
  if (!mem.data || !(["owner", "admin"].includes(role) || crewOk)) return json({ ok: false, error: "forbidden" }, 403, origin);

  // 4) Resend configured?
  if (!key) return json({ ok: false, configured: false, message: "Automated email is ready once Resend is connected." }, 200, origin);

  // 5) gather context from the database only
  const ws = (await admin.from("workspaces").select("name,legal_business_name,booking_enabled").eq("id", wsId).maybeSingle()).data;
  const crew = clean(ws?.legal_business_name || ws?.name) || "your crew";
  let to = "", first = "", service = "", windowText = "", note = "", pay = "", amount = "", ref = "", portal = "";
  let jid = job?.id || br?.job_id || "";
  if (job) {
    service = clean(job.service); first = clean(job.customer_name).split(" ")[0] || "";
    if (job.customer_id) {
      const c = (await admin.from("customers").select("email").eq("id", job.customer_id).eq("workspace_id", wsId).maybeSingle()).data;
      to = clean(c?.email);
    }
  } else {
    service = clean(br.service_name); first = clean(br.first_name); ref = clean(br.booking_ref); to = clean(br.email);
    if (br.slot_start) windowText = fmtWindow(br.slot_start, br.slot_end);
  }
  if (jid) {
    const d = (await admin.from("job_portal_details").select("arrival_window_start,arrival_window_end,quote_cents,stripe_pay_url,status_note").eq("job_id", jid).maybeSingle()).data;
    if (d) {
      if (type === "arrival_update" || !windowText) windowText = fmtWindow(d.arrival_window_start, d.arrival_window_end) || windowText;
      note = clean(d.status_note);
      if (d.stripe_pay_url && STRIPE_RE.test(d.stripe_pay_url)) pay = d.stripe_pay_url;
      const cents = d.quote_cents ?? job?.price_cents;
      if (cents) amount = "$" + (Number(cents) / 100).toFixed(2);
    }
    const tok = body?.portal_token ? String(body.portal_token) : "";
    if (tok && TOKEN_RE.test(tok) && ws?.booking_enabled) {
      const th = await sha256Hex(tok);
      const t = (await admin.from("job_portal_tokens").select("id").eq("job_id", jid).eq("token_hash", th).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle()).data;
      if (t) portal = SITE + "/j/#" + tok;
    }
  }
  if (type === "crew_new_booking") to = clean(user.email);
  if (type !== "job_completed") pay = "";
  let review = "";
  if (type === "review_request") {
    const pr = (await admin.from("hh_crew_alert_prefs").select("google_review_url").eq("workspace_id", wsId).maybeSingle()).data;
    const u = clean(pr?.google_review_url);
    if (/^https:\/\/[A-Za-z0-9.-]+(\/[^\s"<>]*)?$/.test(u)) review = u;
  }
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ ok: false, configured: true, error: "no_recipient_email", message: "There is no customer email on file for this job." }, 200, origin);

  let neighbor = "";
  if (type === "job_completed" && jid) {
    try { const nr = await admin.rpc("hh_x_referral_link", { p_job: jid }); const u = clean((nr.data as any)?.url); if (u.startsWith(SITE + "/book/?c=")) neighbor = u; } catch { /* no link */ }
  }
  const mail = render(type, { crew, first, service, windowText, note, portal, pay, amount, ref, review, neighbor });
  const logBase = { workspace_id: wsId, job_id: jid || null, booking_request_id: br?.id || null, kind: type, subject: mail.subject, to_email: to, sent_by: user.id };
  // Reserved test domains (example.com, .test, .invalid) are never handed to the mail provider: logged as skipped so QA can run end to end without sending.
  if (RESERVED_MAIL.test(to)) { await logMail({ ...logBase, status: "skipped" }); return json({ ok: true, skipped: true, test: true, subject: mail.subject }, 200, origin); }
  const r = await send(to, mail, type === "crew_new_booking" ? undefined : clean(user.email) || undefined);
  await logMail({ ...logBase, status: r.ok ? "sent" : "failed", provider_id: r.id || null });
  if (!r.ok) return json({ ok: false, configured: true, error: "send_failed", message: "The email could not be sent. Copy the job link and send it yourself." }, 200, origin);
  return json({ ok: true, id: r.id }, 200, origin);
});
