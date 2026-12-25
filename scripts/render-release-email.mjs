#!/usr/bin/env node
/* HandHop contractor release email DRAFT generator. Staging branch feat/contractor-update-notifications.
   Reads the same release manifest the crew app reads (app/data/releases.json) and writes ready-to-approve
   plain-text and HTML drafts in English and Spanish. It never sends anything and never reads any contact list.

   Usage:
     node scripts/render-release-email.mjs [--release <id>] [--all] [--out <dir>] [--manifest <path>]

   Default output: <repo>/../release-email-drafts/<release id>/ (outside the repo, so drafts are never committed by accident).
   Pass --out to choose another folder.
*/
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const manifestPath = path.resolve(opt("--manifest") || path.join(repo, "app", "data", "releases.json"));
const outRoot = path.resolve(opt("--out") || path.join(repo, "..", "release-email-drafts"));
const wantAll = args.includes("--all");
const wantId = opt("--release");

const SITE = "https://handhop.klcautomation.net";
const APP = SITE + "/app/";
// TEAM-FACTS: public mailing address is a PO box, number pending from Jacob. Keep the placeholder until he gives it.
const POSTAL_PLACEHOLDER = "[PO BOX ADDRESS - PENDING]";

const COPY = {
  en: {
    lang: "en",
    subject: (r) => "HandHop update: " + r.title.en,
    preheader: "What changed in HandHop and how it helps your crew.",
    greeting: "Hello,",
    intro: (r) => "Here is what changed in HandHop, released " + fmtDate(r.date, "en") + ", and how it helps your crew.",
    earlierHead: "Earlier updates",
    cta: "Open the crew app",
    ctaPlain: "go to handhop.klcautomation.net and open the crew app",
    history: "You can also open Updates in the More menu of the crew app to see every update any time.",
    questions: "Questions? Just reply to this email.",
    signoff: "Thank you,",
    team: "The HandHop team, KLC Automation LLC",
    why: "You are getting this email because your crew has a HandHop contractor login.",
    stop: "To stop update emails, reply with STOP UPDATES.",
    postal: "Mailing address: " + POSTAL_PLACEHOLDER,
    linkNote: "Crew app",
  },
  es: {
    lang: "es",
    subject: (r) => "Actualización de HandHop: " + r.title.es,
    preheader: "Lo que cambió en HandHop y cómo ayuda a su cuadrilla.",
    greeting: "Hola:",
    intro: (r) => "Esto es lo que cambió en HandHop, publicado el " + fmtDate(r.date, "es") + ", y cómo ayuda a su cuadrilla.",
    earlierHead: "Actualizaciones anteriores",
    cta: "Abrir la aplicación de la cuadrilla",
    ctaPlain: "vaya a handhop.klcautomation.net y abra la aplicación de la cuadrilla",
    history: "También puede abrir Actualizaciones en el menú Más de la aplicación de la cuadrilla para ver todas las actualizaciones cuando quiera.",
    questions: "¿Tiene preguntas? Solo responda a este correo.",
    signoff: "Gracias,",
    team: "El equipo de HandHop, KLC Automation LLC",
    why: "Usted recibe este correo porque su cuadrilla tiene una cuenta de contratista en HandHop.",
    stop: "Para dejar de recibir correos de actualizaciones, responda con NO MÁS ACTUALIZACIONES.",
    postal: "Dirección postal: " + POSTAL_PLACEHOLDER,
    linkNote: "Aplicación de la cuadrilla",
  },
};

function fmtDate(iso, lang) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return String(iso || "");
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toLocaleDateString(lang === "es" ? "es-US" : "en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function validate(m) {
  const errs = [];
  if (!m || !Array.isArray(m.releases) || !m.releases.length) errs.push("manifest has no releases");
  const ids = new Set();
  (m.releases || []).forEach((r, i) => {
    if (!r.id) errs.push("release " + i + " has no id");
    if (ids.has(r.id)) errs.push("duplicate release id " + r.id);
    ids.add(r.id);
    if (i > 0 && !(String(m.releases[i - 1].id) > String(r.id))) errs.push("release " + r.id + " is not older than the one above it; keep newest first");
    for (const L of ["en", "es"]) {
      if (!r.title || !r.title[L]) errs.push(r.id + " missing title." + L);
      (r.items || []).forEach((it, j) => { if (!it[L] || !it[L].title || !it[L].body) errs.push(r.id + " item " + j + " missing " + L + " title or body"); });
    }
    if (!r.items || !r.items.length) errs.push(r.id + " has no items");
  });
  return errs;
}

function renderText(r, lang, earlier) {
  const c = COPY[lang];
  const L = [];
  L.push(c.greeting, "", c.intro(r), "");
  L.push(r.title[lang].toUpperCase(), "");
  for (const it of r.items) { L.push("- " + it[lang].title + ": " + it[lang].body); }
  L.push("", c.cta + ": " + c.ctaPlain, "", c.history);
  if (earlier.length) {
    L.push("", c.earlierHead + ":");
    for (const e of earlier) L.push("- " + fmtDate(e.date, lang) + ": " + e.title[lang]);
  }
  L.push("", c.questions, "", c.signoff, c.team, "", "--", c.why, c.stop, "KLC Automation LLC, Louisville / Southern Indiana", c.postal, "");
  return L.join("\n");
}

function renderHtml(r, lang, earlier) {
  const c = COPY[lang];
  const items = r.items.map((it) =>
    '<tr><td style="padding:10px 0;border-left:3px solid #99331f;padding-left:12px;">' +
    '<div style="font-weight:700;color:#16120f;">' + esc(it[lang].title) + "</div>" +
    '<div style="color:#16120f;line-height:1.5;">' + esc(it[lang].body) + "</div></td></tr>").join("");
  const earlierHtml = earlier.length
    ? '<p style="margin:22px 0 6px;font-weight:700;">' + esc(c.earlierHead) + '</p><ul style="margin:0;padding-left:20px;color:#4a423d;">' +
      earlier.map((e) => "<li>" + esc(fmtDate(e.date, lang)) + ": " + esc(e.title[lang]) + "</li>").join("") + "</ul>"
    : "";
  return [
    "<!DOCTYPE html>",
    '<html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(c.subject(r)) + "</title></head>",
    '<body style="margin:0;padding:0;background:#fbf8f4;font-family:Arial,Helvetica,sans-serif;color:#16120f;">',
    '<div style="display:none;max-height:0;overflow:hidden;">' + esc(c.preheader) + "</div>",
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf8f4;"><tr><td align="center" style="padding:20px 12px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fffdf9;border:1px solid #e7e2de;border-radius:14px;">',
    '<tr><td style="padding:18px 22px;background:#99331f;border-radius:14px 14px 0 0;color:#ffffff;font-weight:700;font-size:18px;">HandHop by KLC</td></tr>',
    '<tr><td style="padding:20px 22px 6px;">',
    '<p style="margin:0 0 12px;">' + esc(c.greeting) + "</p>",
    '<p style="margin:0 0 14px;line-height:1.5;">' + esc(c.intro(r)) + "</p>",
    '<h1 style="margin:0 0 6px;font-size:20px;line-height:1.3;">' + esc(r.title[lang]) + "</h1>",
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + items + "</table>",
    '<p style="margin:20px 0;"><a href="' + APP + '" style="display:inline-block;background:#99331f;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;">' + esc(c.cta) + "</a></p>",
    '<p style="margin:0 0 8px;line-height:1.5;">' + esc(c.history) + "</p>",
    earlierHtml,
    '<p style="margin:18px 0 4px;">' + esc(c.questions) + "</p>",
    '<p style="margin:12px 0 0;">' + esc(c.signoff) + "<br>" + esc(c.team) + "</p>",
    "</td></tr>",
    '<tr><td style="padding:14px 22px 18px;border-top:1px solid #e7e2de;color:#4a423d;font-size:12px;line-height:1.5;">',
    "<div>" + esc(c.why) + "</div><div>" + esc(c.stop) + "</div><div>KLC Automation LLC, Louisville / Southern Indiana</div><div>" + esc(c.postal) + "</div>",
    "</td></tr></table></td></tr></table></body></html>",
    "",
  ].join("\n");
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const errs = validate(manifest);
  if (errs.length) { console.error("Manifest problems:\n- " + errs.join("\n- ")); process.exit(1); }
  const rs = manifest.releases;
  let targets;
  if (wantAll) targets = rs;
  else if (wantId) { const r = rs.find((x) => x.id === wantId); if (!r) { console.error("No release with id " + wantId); process.exit(1); } targets = [r]; }
  else targets = [rs[0]];
  const written = [];
  for (const r of targets) {
    const idx = rs.indexOf(r);
    const earlier = rs.slice(idx + 1, idx + 4);
    const dir = path.join(outRoot, r.id);
    fs.mkdirSync(dir, { recursive: true });
    for (const lang of ["en", "es"]) {
      const base = path.join(dir, "release-" + r.id + "-" + lang);
      fs.writeFileSync(base + ".txt", "Subject: " + COPY[lang].subject(r) + "\n\n" + renderText(r, lang, earlier));
      fs.writeFileSync(base + ".html", renderHtml(r, lang, earlier));
      written.push(base + ".txt", base + ".html");
    }
    fs.writeFileSync(path.join(dir, "APPROVAL.txt"),
      "DRAFT ONLY. Not sent.\nRelease: " + r.id + " (" + r.title.en + ")\n" +
      "Before any contractor gets this email, Jacob must approve: (1) the EN and ES copy, (2) the recipient list of active contractors, " +
      "(3) the From address, and (4) the mailing address in the footer. The footer keeps the placeholder " + POSTAL_PLACEHOLDER +
      " until Jacob gives the PO box number.\n");
  }
  console.log("Draft only. Nothing was sent. Wrote " + written.length + " files:");
  for (const w of written) console.log("  " + w);
}
main();
