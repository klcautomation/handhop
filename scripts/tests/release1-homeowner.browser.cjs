"use strict";
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { join, resolve, extname, sep } = require("node:path");
const { chromium } = require("playwright");

const root = resolve(__dirname, "../..");
const endpoint = "https://fakeexample.supabase.co";
const payLink = "https://payment.example.test/crew";
const token = "ab".repeat(16);
const estimateId = "a7096ee6-2735-48c7-9692-277e94bb8703";
const invoiceId = "673ed205-699c-414c-be8e-517f1654bf70";
const fixtureLines = [
  { description: "Fictional work <script>not markup</script>", qty: 2, unitCents: 2200, lineCents: 4400 },
  { description: "Fictional materials", qty: 1.5, unitCents: 2000, lineCents: 3000 }
];
const baseStatus = { status: "claimed", title: "Fictional fence repair", town_or_zip: "Example Town", category: "Handyman" };
const types = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };

async function main() {
  const server = createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, "http://127.0.0.1").pathname;
      if (pathname === "/app/config.js") {
        res.writeHead(200, { "Content-Type": types[".js"] });
        return res.end('const MOCK = {supabaseUrl:"' + endpoint + '",supabaseAnonKey:"synthetic-public-key"};');
      }
      const file = resolve(root, "." + pathname + (pathname.endsWith("/") ? "index.html" : ""));
      if (!file.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
      const bytes = await readFile(file);
      res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
      res.end(bytes);
    } catch (_) {
      res.writeHead(404); res.end("Not found");
    }
  });

  let browser;
  try {
    await new Promise((ok, fail) => { server.once("error", fail); server.listen(0, "127.0.0.1", ok); });
    const local = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch({
      ...(process.env.HH_CHROMIUM_PATH ? {executablePath: process.env.HH_CHROMIUM_PATH} : {}),
      headless: true, args: ["--no-sandbox"]
    });
    const context = await browser.newContext({viewport:{width:390,height:900}, serviceWorkers:"block"});
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    let model = { enabled: false, estimate: null, invoice: null };
    let status = { ...baseStatus, status: "pending_review" };
    let disallowedLink = false;
    let failDecision = false;
    let failStatus = false;
    let failFinance = false;
    let missingApi = false;
    let pauseFinance = null;
    let pauseStatus = null;
    let decisions = 0;
    let paymentHeaders = null;
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "authorization, apikey, content-type"
    };
    await context.route("**/*", async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === local) return route.continue();
      if (url.href === payLink) { paymentHeaders = req.headers(); return route.fulfill({body:"Fictional checkout"}); }
      if (url.origin !== endpoint) return route.abort();
      const name = url.pathname.split("/").pop();
      if (req.method() === "OPTIONS") return route.fulfill({status: 204, headers:cors});
      const send = (value, status = 200) => route.fulfill({status, headers:cors, json:value});
      if (name === "hh_submit_job_request") {
        assert.equal(req.postDataJSON().p_customer_email,"example@example.test");
        return send({id:estimateId,status_token:token});
      }
      if (name === "hh_r1_home_enabled") return send(false); // homeowner accounts stay off in this suite
      assert.equal(req.postDataJSON().p_token, token);
      assert.equal(req.headers().referer, undefined);
      assert.equal(url.search, "");
      if (name === "hh_get_job_request_status") {
        if (pauseStatus) await pauseStatus;
        return failStatus ? send({}, 503) : send(status ? [status] : []);
      }
      if (name === "hh_r1_public_finance") {
        if (pauseFinance) await pauseFinance;
        if (missingApi) return send({code:"PGRST202"},404);
        if (failFinance) return send({},503);
        return send(disallowedLink ? {...model, invoice:{...model.invoice,paymentLink:"javascript:alert(1)"}} : model);
      }
      if (name === "hh_r1_public_decide") {
        assert.equal(req.postDataJSON().p_estimate_id,estimateId);
        const decision = req.postDataJSON().p_decision;
        assert.ok(["approved","declined"].includes(decision));
        decisions++;
        if (failDecision) return send({},409);
        model.estimate.status = decision;
        return send(model);
      }
      if (name === "hh_submit_job_review") {
        assert.equal(req.postDataJSON().p_rating,5);
        return send({rating:5});
      }
      return route.abort();
    });
    const receipt = local + "/post-a-job/?status=" + token;
    const finance = page.locator("#hh-r1-home-finance");
    const refresh = page.locator("#status-refresh");
    const waitFor = (label) => finance.getByText(label, {exact:true}).first().waitFor();
    async function doRefresh(label) {
      await refresh.click();
      await page.waitForFunction(() => !document.getElementById("status-refresh").disabled);
      if (label) await waitFor(label);
    }

    // Submit through the original entry point, keep the private receipt and follow status.
    await page.goto(local + "/post-a-job/");
    await page.locator("#name").fill("Fictional Homeowner");
    await page.locator("#email").fill("example@example.test");
    await page.locator("#city").fill("Example Town");
    await page.locator("#jobType").selectOption("Handyman");
    await page.locator("#description").fill("Fictional work for a local test.");
    await page.locator("#agree").check();
    await page.waitForTimeout(2100);
    await page.locator("#submit").click();
    await page.locator("#view-status").click();
    await page.getByText("Request received: waiting on 1 local crew to claim", {exact:true}).waitFor();
    assert.equal(await finance.isVisible(), false);

    // Claim by a legacy crew, then a release-enabled eligible job with no estimate.
    status = {...baseStatus};
    missingApi = true;
    await doRefresh();
    assert.equal(await finance.isVisible(), false);
    missingApi = false;
    model.enabled = true;
    await doRefresh("The crew has not shared an estimate yet.");
    let releaseFinance;
    pauseFinance = new Promise(resolve => {releaseFinance=resolve;});
    await refresh.click();
    await waitFor("Loading estimate and invoice…");
    releaseFinance();
    pauseFinance = null;
    await waitFor("The crew has not shared an estimate yet.");
    failFinance = true;
    await doRefresh("We couldn’t load the estimate and invoice. Refresh the status to try again.");
    failFinance = false;
    model.estimate = {id:estimateId, status:"sent", lines:fixtureLines, totalCents:7400};
    await doRefresh("Awaiting your decision");
    assert.equal(await finance.locator("script").count(), 0);
    assert.match(await finance.locator(".hh-r1-home-lines").first().innerText(), /Fictional work <script>not markup<\/script>/);
    await waitFor("$74.00");
    for (const width of [390,320]) {
      await page.setViewportSize({width,height:900});
      const minTap = await finance.getByRole("button").first().evaluate(el => el.getBoundingClientRect().height);
      assert.ok(minTap >= 56, "every finance button should have a 56px touch target");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false, "status view should not overflow at " + width + "px");
    }

    // Switch languages in the existing receipt with no page reload.
    await page.locator('[data-hh-lang="es"]').first().click();
    await waitFor("Cotización y factura");
    await waitFor("Pendiente de tu decisión");
    await finance.getByRole("button",{name:"Rechazar cotización"}).click();
    await waitFor("Rechazada");
    assert.equal(decisions,1);
    model.estimate.status = "sent";
    await doRefresh("Pendiente de tu decisión");
    failDecision = true;
    await finance.getByRole("button",{name:"Aprobar cotización"}).click();
    await waitFor("No pudimos confirmar tu decisión. Actualiza el estado antes de volver a intentar.");
    assert.equal(await finance.getByRole("button",{name:"Aprobar cotización"}).isEnabled(),false);
    failDecision = false;
    await doRefresh("Pendiente de tu decisión");
    await finance.getByRole("button",{name:"Aprobar cotización"}).click();
    await waitFor("Aprobada");

    // Invoice and direct payment. Verify that payment navigation discloses no referrer
    // and clicking the link never marks the invoice as paid.
    status = {...baseStatus,status:"completed", can_review:true};
    model.invoice = {id:invoiceId,status:"unpaid",lines:fixtureLines,totalCents:7400,paymentLink:payLink};
    disallowedLink = true;
    await doRefresh("Pendiente de pago");
    await waitFor("La cuadrilla todavía no agregó un enlace de pago. Comunícate con ella para acordar el pago.");
    assert.equal(await finance.getByRole("link").count(),0);
    disallowedLink = false;
    await doRefresh("Pagar a la cuadrilla");
    const [checkout] = await Promise.all([context.waitForEvent("page"), finance.getByRole("link",{name:"Pagar a la cuadrilla"}).click()]);
    await checkout.waitForLoadState();
    assert.equal(checkout.url(),payLink);
    assert.ok(paymentHeaders && !paymentHeaders.referer);
    assert.equal(model.invoice.status,"unpaid");
    await checkout.close();
    await waitFor("Pendiente de pago");
    model.invoice.status = "paid";
    await doRefresh("Pagada");
    assert.equal(await finance.getByRole("link").count(), 0);

    // Review path remains available; an unreadable status is recoverable on refresh.
    await page.locator('.star-btn[data-rating="5"]').click();
    await page.locator("#review-submit").click();
    await page.locator("#review-received").waitFor();
    failStatus = true;
    let releaseStatus;
    pauseStatus = new Promise(resolve => {releaseStatus=resolve;});
    await page.goto(receipt);
    await page.getByText("Cargando el estado de la solicitud…",{exact:true}).waitFor();
    releaseStatus();
    pauseStatus = null;
    await page.getByText("No pudimos cargar el estado de tu solicitud. Actualiza para volver a intentar.",{exact:true}).waitFor();
    failStatus = false;
    await doRefresh("Pagada");
    status = null;
    await doRefresh();
    assert.equal(await finance.isVisible(),false);
    assert.deepEqual(errors, []);
    console.log("Homeowner browser tests passed at 390px and 320px: legacy post, status, review; enabled empty/loading/error, decline, approval, external pay privacy and paid.");
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
