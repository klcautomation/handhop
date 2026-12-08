/* Run with NODE_PATH pointing at Playwright and CHROMIUM_BIN at a local Chromium. */
const assert = require("node:assert/strict");
const test = require("node:test");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { lineInput,paymentURL,workspaceRows }=require("../../app/js/release1.js");
const root=path.resolve(__dirname,"../..");
const mime={".html":"text/html",".js":"application/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".woff2":"font/woff2"};
test("line validation, HTTPS links, and scheduled vs unscheduled partition",()=>{
  assert.deepEqual(lineInput("Paint","2,5","12.50"),{description:"Paint",qty:2.5,unitCents:1250});
  assert.equal(lineInput("Paint","0","1"),null);
  assert.equal(lineInput("Paint","1","-1"),null);
  assert.equal(paymentURL("https://pay.example.com/crew"),"https://pay.example.com/crew");
  assert.equal(paymentURL("javascript:alert(1)"),"");
  assert.equal(paymentURL("https://me:pw@example.com/"),"");
  const src=[
    {id:"one",status:"approved"},
    {id:"two",status:"claimed",claimedByWorkspaceId:"w"},
    {id:"three",status:"scheduled",claimedByWorkspaceId:"w",scheduledDate:"2026-12-27"},
    {id:"four",status:"scheduled",claimedByWorkspaceId:"other"},
    {id:"five",status:"completed",claimedByWorkspaceId:"w",scheduledDate:"2026-12-26"}
  ];
  const rows=workspaceRows(src,"w",r=>r.status);
  assert.deepEqual(rows.leads.map(r=>r.id),["one","two"]);
  assert.deepEqual(rows.jobs.map(r=>r.id),["three","five"]);
});
test("actual crew and homeowner entries run against an intercepted, fake-only backend", {timeout:50000}, async()=>{
  const {chromium}=require("playwright");
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,"http://localhost");
    const target=path.resolve(root,"."+url.pathname+(url.pathname.endsWith("/")?"index.html":""));
    if (!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()) return res.writeHead(404).end();
    res.setHeader("Content-Type",mime[path.extname(target)]||"application/octet-stream"); fs.createReadStream(target).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  let browser;
  const log=[],errors=[];
  let enabled=false,forceError=false,holdList=null,paymentLink=null,estimate=null,invoice=null;
  let request=null;
  const token="a".repeat(32),ws="fixture-crew";
  const fakeClaim=(a)=>{assert.equal(a.p_workspace_id,ws); assert.equal(a.p_request_id,"fixture-request");};
  const models=()=>({enabled, estimate, invoice});
  async function mock(route){
    const u=new URL(route.request().url());
    if(u.origin===origin)return route.continue();
    if(!u.hostname.endsWith(".supabase.co"))return route.abort();
    const rpc=u.pathname.split("/").at(-1),a=route.request().postDataJSON()||{};
    log.push(rpc);
    let data;
    switch(rpc){
      case "hh_current_terms_version":data="2026-12-01";break;
      case "hh_me":data={id:"sample-person",name:"Sample Crew",memberships:[{workspaceId:ws,role:"owner",accessAllowed:true}]};break;
      case "hh_workspace":data={id:ws,name:"Sample Crew",accessAllowed:true,members:[],billing:{exempt:true}};break;
      case "hh_r1_config":data={enabled,canManageMoney:enabled,paymentLink};break;
      case "hh_list_job_requests":
        if (holdList) await holdList;
        if(forceError)return route.fulfill({status:503,json:{message:"fixture unavailable"}});
        data=request?[request]:[];break;
      case "hh_get_crew_alert_prefs":data={};break;
      case "hh_get_status":data={};break;
      case "hh_list_jobs":case "hh_list_open_slots":case "hh_notifications":case "hh_list_public_job_requests":data=[];break;
      case "hh_submit_job_request":
        request={id:"fixture-request",title:"Sample fence repair",townOrZip:"Example Town, IN",status:"approved"};
        data={id:request.id,status:"pending_review",status_token:token};break;
      case "hh_get_job_request_status":
        if(Object.values(a).includes(token))data={status:request?.status||"approved", title:"Sample fence repair",scheduled_date:request?.scheduledDate,scheduled_time:request?.scheduledTime};
        else data=null;
        break;
      case "hh_claim_job_request":fakeClaim(a);Object.assign(request,{status:"claimed",claimedByWorkspaceId:ws,customerEmail:"homeowner@example.com"});data={ok:true};break;
      case "hh_schedule_job_request":fakeClaim(a);Object.assign(request,{scheduledDate:a.p_date,scheduledTime:a.p_time});data={ok:true};break;
      case "hh_r1_finance":fakeClaim(a);data={...models(), ...(estimate?{statusToken:token}:{})};break;
      case "hh_r1_set_payment_link":paymentLink=a.p_payment_link;data={paymentLink};break;
      case "hh_r1_send_estimate":
        fakeClaim(a);
        assert.deepEqual(a.p_lines,[{description:"Fence work",qty:2,unitCents:1200}]);
        estimate={id:"sample-estimate",status:"sent",lines:a.p_lines.map(l=>({...l,lineCents:l.qty*l.unitCents})),totalCents:2400};
        data={...models(),statusToken:token};break;
      case "hh_r1_public_finance":assert.equal(a.p_token,token);data=models();break;
      case "hh_r1_public_decide":assert.equal(a.p_token,token);assert.equal(a.p_estimate_id,estimate.id);estimate.status=a.p_decision;data=models();break;
      case "hh_complete_job_request":
        assert.equal(a.ws,ws);assert.equal(a.p_id,request.id);assert.equal(estimate.status,"approved");request.status="completed";data={ok:true};break;
      case "hh_r1_create_invoice":fakeClaim(a);invoice={id:"sample-invoice",status:"unpaid",lines:estimate.lines,totalCents:estimate.totalCents,paymentLink};data={...models(),statusToken:token};break;
      case "hh_r1_mark_paid":fakeClaim(a);invoice={...invoice,status:"paid",paymentLink:null};data={...models(),statusToken:token};break;
      default:data=[];
    }
    return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(data??null),headers:{"access-control-allow-origin":"*"}});
  }
  try {
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||"/usr/bin/chromium",args:["--no-sandbox","--disable-dev-shm-usage"]});
    const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
    await c.route("**/*",mock);
    await c.addInitScript(()=>{
      if (!location.pathname.startsWith("/app/")) return;
      localStorage.setItem("hh-build","20261206f");
      localStorage.setItem("hh-session-user","sample-person");
      localStorage.setItem("hh-session",JSON.stringify({a:"fake",r:"fake",e:4102444800,id:"sample-person"}));
    });
    const crew=await c.newPage();crew.on("pageerror",e=>errors.push(e.message));
    await crew.goto(origin+"/app/");
    await crew.locator("#app h1").first().waitFor();
    assert.equal(await crew.locator("#hh-release1").count(),0);
    enabled=true;
    let unblock;
    holdList=new Promise(r=>{unblock=r;});
    await crew.reload({waitUntil:"domcontentloaded"});
    await crew.getByText("Loading…",{exact:true}).last().waitFor();
    unblock();holdList=null;
    await crew.getByText("No jobs scheduled for today.").waitFor();
    assert.equal(await crew.locator(".r1-nav a").count(),4);
    assert(await crew.locator(".r1-nav a").first().evaluate(x=>x.getBoundingClientRect().height>=56));
    await crew.setViewportSize({width:320,height:760});
    assert(await crew.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await crew.getByRole("button",{name:"ES",exact:true}).click();
    await crew.getByRole("heading",{name:"Hoy",exact:true}).waitFor();
    await crew.getByRole("button",{name:"EN",exact:true}).click();
    await crew.getByRole("heading",{name:"Today",exact:true}).waitFor();
    await crew.getByRole("link",{name:"Account",exact:true}).click();
    await crew.getByLabel("Crew payment link",{exact:true}).fill("https://pay.example.com/crew");
    await crew.getByRole("button",{name:"Save payment link"}).click();
    await crew.getByText("Payment link saved.").waitFor();
    forceError=true;
    await crew.getByRole("link",{name:"Leads",exact:true}).click();
    await crew.getByText("Couldn't load this screen. Check your connection and try again.").waitFor();
    forceError=false;
    await crew.getByRole("button",{name:"Try again"}).click();
    await crew.getByText("No unscheduled leads to show.").waitFor();
    const home=await c.newPage();home.on("pageerror",e=>errors.push(e.message));
    // The public post form is exercised in the dedicated homeowner test. Seed its fake submitted request here.
    request={id:"fixture-request",title:"Sample fence repair",townOrZip:"Example Town, IN",status:"approved"};
    await crew.reload();
    await crew.getByRole("button",{name:"Claim lead"}).click();
    await crew.getByLabel("Date",{exact:true}).fill("2030-12-28");
    await crew.getByLabel("Time",{exact:true}).fill("09:00");
    await crew.getByRole("button",{name:"Save schedule"}).click();
    await crew.getByRole("link",{name:"Write estimate"}).click();
    await crew.getByLabel("Description",{exact:true}).fill("Fence work");
    await crew.getByLabel("Qty",{exact:true}).fill("2");
    await crew.getByLabel("Price each ($)",{exact:true}).fill("12");
    await crew.getByRole("button",{name:"Publish estimate"}).click();
    const share=crew.getByRole("textbox",{name:"Private status link"});
    await share.waitFor();const statusURL=await share.inputValue();
    assert.equal(new URL(statusURL).searchParams.get("status"),token);
    await home.goto(statusURL);
    await home.getByRole("button",{name:"Approve estimate"}).click();
    await home.getByText("Approved",{exact:true}).waitFor();
    await crew.getByRole("link",{name:"Back",exact:true}).click();
    await crew.getByRole("button",{name:"Mark finished"}).click();
    await crew.getByRole("button",{name:"Create invoice"}).click();
    await crew.getByRole("link",{name:"Back",exact:true}).click();
    await crew.getByRole("button",{name:"Mark paid"}).waitFor();
    await home.reload();
    assert.equal(await home.getByRole("link",{name:"Pay the crew"}).getAttribute("href"),paymentLink);
    crew.once("dialog",d=>d.accept());
    await crew.getByRole("button",{name:"Mark paid"}).click();
    await crew.getByText("Paid",{exact:true}).waitFor();
    await home.reload();
    await home.getByText("Paid",{exact:true}).waitFor();
    assert.equal(await home.getByRole("link",{name:"Pay the crew"}).count(),0);
    await crew.getByRole("link",{name:"Parts run"}).click();
    await crew.getByRole("heading",{name:"Parts run"}).waitFor();
    await crew.getByLabel("Or choose a town").selectOption("jeffersonville");
    await crew.getByRole("link",{name:"Directions",exact:true}).first().waitFor();
    assert(await crew.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert(await crew.getByRole("link",{name:"Directions",exact:true}).first().evaluate(x=>x.getBoundingClientRect().height>=56));
    assert(!log.includes("hh_create_job")&&!log.includes("hh_update_job"));
    assert.deepEqual(errors,[]);
  } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
});
