import { createHandler, sanitizeResult } from "./index.ts";

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error("Assertion failed: " + msg);
}

function makeReq(body: unknown, authHeader?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authHeader) headers["Authorization"] = authHeader;
  return new Request("https://qxyhgtzyvwzjdpreszvk.supabase.co/functions/v1/hh-photo-spot", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

Deno.test("rejects missing or invalid JWT with 401", async () => {
  const handler = createHandler({
    verifyAuth: async () => null,
    getEnv: () => "fake-key",
  });

  const r1 = await handler(makeReq({ tradeHint: "water_heater" }));
  assert(r1.status === 401, "expected 401 without Authorization header");

  const r2 = await handler(makeReq({ tradeHint: "water_heater" }, "Bearer bad-token"));
  assert(r2.status === 401, "expected 401 with invalid JWT");
});

Deno.test("rejects inactive workspace with 403", async () => {
  const handler = createHandler({
    verifyAuth: async () => ({
      userId: "u1",
      workspaceId: "ws1",
      role: "owner",
      workspaceStatus: "canceled",
    }),
    getEnv: () => "fake-key",
  });

  const r = await handler(makeReq({ tradeHint: "hvac" }, "Bearer valid-token"));
  assert(r.status === 403, "expected 403 for canceled workspace");
  const j = await r.json();
  assert(j.error === "workspace_inactive", "expected workspace_inactive error");
});

Deno.test("returns clean configured:false response when GEMINI_API_KEY is unset", async () => {
  const handler = createHandler({
    verifyAuth: async () => ({
      userId: "u1",
      workspaceId: "ws1",
      role: "crew",
      workspaceStatus: "trialing",
    }),
    getEnv: () => undefined,
  });

  const r = await handler(makeReq({ tradeHint: "gutters" }, "Bearer valid-token"));
  assert(r.status === 200, "expected 200 for graceful unconfigured response");
  const j = await r.json();
  assert(j.ok === false && j.configured === false && j.error === "not_configured", "expected not_configured payload");
});

Deno.test("enforces HH_PHOTO_SPOT_MONTHLY_CAP with 429", async () => {
  let count = 0;
  const handler = createHandler({
    verifyAuth: async () => ({
      userId: "u1",
      workspaceId: "ws-cap",
      role: "owner",
      workspaceStatus: "active",
    }),
    getEnv: (k) => {
      if (k === "GEMINI_API_KEY") return "test-key";
      if (k === "HH_PHOTO_SPOT_MONTHLY_CAP") return "2";
      return undefined;
    },
    checkAndIncrementCap: async (_ws, monthlyLimit, dailyLimit) => {
      if (count >= monthlyLimit) {
        return { allowed: false, monthlyUsed: count, monthlyLimit, dailyUsed: count, dailyLimit };
      }
      count++;
      return { allowed: true, monthlyUsed: count, monthlyLimit, dailyUsed: count, dailyLimit };
    },
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      equipmentType: "Gas tank water heater",
                      tradeId: "water_heater",
                      confidence: "high",
                      visibleClues: ["Rust at drain valve"],
                      typicalRangeLow: 185,
                      typicalRangeHigh: 340,
                      parts: [{ name: "T&P relief valve", why: "Stops weeping", typicalPrice: 58 }],
                      upgrades: [
                        { name: "Expansion tank", why: "Protects plumbing", typicalPrice: 260 },
                        { name: "Drain pan", why: "Protects basement floor", typicalPrice: 95 },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
  });

  const ok1 = await handler(makeReq({ tradeHint: "water_heater" }, "Bearer valid"));
  assert(ok1.status === 200, "1st request should succeed");
  const ok2 = await handler(makeReq({ tradeHint: "water_heater" }, "Bearer valid"));
  assert(ok2.status === 200, "2nd request should succeed");
  const blocked = await handler(makeReq({ tradeHint: "water_heater" }, "Bearer valid"));
  assert(blocked.status === 429, "3rd request should hit cap with 429");
  const bj = await blocked.json();
  assert(bj.error === "cap_reached" && bj.monthlyLimit === 2, "expected cap_reached with limit 2");
});

Deno.test("parses and sanitizes mocked Gemini JSON response", async () => {
  const sample = sanitizeResult(
    {
      equipmentType: "Gas tank water heater — 50 gal",
      tradeId: "water_heater",
      confidence: "high",
      visibleClues: ["Rust near bottom – 10+ years old"],
      typicalRangeLow: 190,
      typicalRangeHigh: 350,
      parts: [{ name: "Brass drain valve", why: "Stops leak", typicalPrice: 42 }],
      upgrades: [
        { name: "Thermal expansion tank", why: "Handles pressure spikes", typicalPrice: 260 },
        { name: "Leak alarm sensor", why: "Early basement warning", typicalPrice: 145 },
      ],
    },
    "water_heater",
  );
  assert(sample !== null, "expected parsed result");
  assert(!sample!.equipmentType.includes("—"), "em-dash should be stripped");
  assert(!sample!.visibleClues[0].includes("–"), "en-dash should be stripped");
  assert(sample!.upgrades.length === 2, "expected 2 upgrades");
});

Deno.test("returns 502 on malformed Gemini JSON", async () => {
  const handler = createHandler({
    verifyAuth: async () => ({
      userId: "u1",
      workspaceId: "ws1",
      role: "owner",
      workspaceStatus: "active",
    }),
    getEnv: (k) => (k === "GEMINI_API_KEY" ? "test-key" : undefined),
    checkAndIncrementCap: async (_w, m, d) => ({
      allowed: true,
      monthlyUsed: 1,
      monthlyLimit: m,
      dailyUsed: 1,
      dailyLimit: d,
    }),
    fetchFn: async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "not valid json {" }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
  });

  const r = await handler(makeReq({ tradeHint: "plumbing" }, "Bearer valid"));
  assert(r.status === 502, "expected 502 on malformed model JSON");
  const j = await r.json();
  assert(j.error === "model_invalid_json", "expected model_invalid_json");
});
