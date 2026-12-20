// HandHop Crew: Snap and Spot (Foto y Detecta) Edge Function.
// Crew-only photo-to-parts, typical local estimate ranges, and suggested upgrades.
// Requires a valid Supabase JWT and active or trialing workspace membership.
// Branch only until GEMINI_API_KEY is configured and deployment is approved.

const SITE = "https://handhop.klcautomation.net";
const ALLOWED_TRADES = new Set([
  "water_heater",
  "hvac",
  "gutters",
  "electrical",
  "plumbing",
  "deck_drywall",
  "other",
]);
const ACTIVE_STATUSES = new Set(["active", "trialing", "trial", "founding", ""]);
const DEFAULT_MODEL = "gemini-3.1-flash-lite-preview";
const DEFAULT_MONTHLY_CAP = 1000;
const DEFAULT_DAILY_CAP = 100;
const MAX_IMAGE_CHARS = 600_000;

export interface PhotoSpotPart {
  name: string;
  why: string;
  typicalPrice: number;
}

export interface PhotoSpotResult {
  equipmentType: string;
  tradeId: string;
  confidence: "high" | "medium" | "low";
  visibleClues: string[];
  typicalRangeLow: number;
  typicalRangeHigh: number;
  parts: PhotoSpotPart[];
  upgrades: PhotoSpotPart[];
}

export interface AuthMembership {
  userId: string;
  workspaceId: string;
  role: string;
  workspaceStatus: string;
}

export interface CapCheckResult {
  allowed: boolean;
  monthlyUsed: number;
  monthlyLimit: number;
  dailyUsed: number;
  dailyLimit: number;
}

export interface PhotoSpotDeps {
  getEnv?: (key: string) => string | undefined;
  verifyAuth?: (token: string, workspaceId: string | null) => Promise<AuthMembership | null>;
  checkAndIncrementCap?: (workspaceId: string, monthlyLimit: number, dailyLimit: number) => Promise<CapCheckResult>;
  fetchFn?: typeof fetch;
}

const cors = (origin: string | null): Record<string, string> => ({
  "Access-Control-Allow-Origin": origin === SITE ? SITE : SITE,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json" },
  });

const cleanText = (v: unknown, maxLen = 160): string =>
  String(v ?? "")
    .replace(/[–—]/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);

const clampMoney = (v: unknown, fallback: number): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.round(n), 25_000);
};

export function sanitizeResult(raw: unknown, tradeHint: string): PhotoSpotResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const equipmentType = cleanText(r.equipmentType, 120);
  if (!equipmentType) return null;

  const rawTrade = String(r.tradeId || tradeHint || "other").toLowerCase().trim();
  const tradeId = ALLOWED_TRADES.has(rawTrade) ? rawTrade : "other";
  const rawConf = String(r.confidence || "medium").toLowerCase();
  const confidence: "high" | "medium" | "low" =
    rawConf === "high" || rawConf === "low" ? rawConf : "medium";

  const visibleClues = Array.isArray(r.visibleClues)
    ? r.visibleClues.map((c) => cleanText(c, 140)).filter(Boolean).slice(0, 4)
    : [];

  const low = clampMoney(r.typicalRangeLow, 150);
  const high = Math.max(low + 25, clampMoney(r.typicalRangeHigh, low + 120));

  const mapItems = (arr: unknown, maxCount: number, defPrice: number): PhotoSpotPart[] => {
    if (!Array.isArray(arr)) return [];
    const out: PhotoSpotPart[] = [];
    for (const item of arr) {
      if (!item || typeof item !== "object") continue;
      const it = item as Record<string, unknown>;
      const name = cleanText(it.name, 100);
      if (!name) continue;
      out.push({
        name,
        why: cleanText(it.why, 150),
        typicalPrice: clampMoney(it.typicalPrice, defPrice),
      });
      if (out.length >= maxCount) break;
    }
    return out;
  };

  const parts = mapItems(r.parts, 6, 45);
  const upgrades = mapItems(r.upgrades, 3, 180);

  return {
    equipmentType,
    tradeId,
    confidence,
    visibleClues,
    typicalRangeLow: low,
    typicalRangeHigh: high,
    parts,
    upgrades,
  };
}

// Per-isolate memory cap tracker used as a safe fallback before a dedicated usage table is migrated.
const memMonthly = new Map<string, number>();
const memDaily = new Map<string, number>();

async function defaultCapCheck(
  workspaceId: string,
  monthlyLimit: number,
  dailyLimit: number,
): Promise<CapCheckResult> {
  const now = new Date();
  const ym = now.toISOString().slice(0, 7);
  const ymd = now.toISOString().slice(0, 10);
  const mKey = workspaceId + ":" + ym;
  const dKey = workspaceId + ":" + ymd;
  const mUsed = memMonthly.get(mKey) || 0;
  const dUsed = memDaily.get(dKey) || 0;
  if (mUsed >= monthlyLimit || dUsed >= dailyLimit) {
    return { allowed: false, monthlyUsed: mUsed, monthlyLimit, dailyUsed: dUsed, dailyLimit };
  }
  memMonthly.set(mKey, mUsed + 1);
  memDaily.set(dKey, dUsed + 1);
  return { allowed: true, monthlyUsed: mUsed + 1, monthlyLimit, dailyUsed: dUsed + 1, dailyLimit };
}

async function defaultVerifyAuth(
  token: string,
  requestedWorkspaceId: string | null,
  getEnv: (k: string) => string | undefined,
): Promise<AuthMembership | null> {
  const url = getEnv("SUPABASE_URL");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return null;
  const { createClient } = await import("npm:@supabase/supabase-js@2");
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: ud, error: ue } = await admin.auth.getUser(token);
  if (ue || !ud?.user) return null;
  const userId = ud.user.id;

  let q = admin.from("memberships").select("workspace_id,role").eq("user_id", userId);
  if (requestedWorkspaceId) q = q.eq("workspace_id", requestedWorkspaceId);
  const memRes = await q.limit(1).maybeSingle();
  if (memRes.error || !memRes.data) return null;

  const role = String(memRes.data.role || "");
  if (!["owner", "admin", "crew"].includes(role)) return null;
  const wsId = String(memRes.data.workspace_id || "");

  const wsRes = await admin
    .from("workspaces")
    .select("id,subscription_status,billing_status")
    .eq("id", wsId)
    .maybeSingle();
  const wsStatus = String(
    wsRes.data?.subscription_status || wsRes.data?.billing_status || "active",
  ).toLowerCase();

  return { userId, workspaceId: wsId, role, workspaceStatus: wsStatus };
}

function buildGeminiPayload(imageDataUrl: string, tradeHint: string, notes: string, lang: string) {
  const languageNote = lang === "es"
    ? "Respond in formal Latin American Spanish (usted). Use 'cuadrilla' for crew. Never use emojis, em-dashes, en-dashes, or the word AI."
    : "Respond in plain American English. Never use emojis, em-dashes, en-dashes, or the word AI.";

  const prompt = [
    "You are helping a local residential service crew in Louisville, KY and Southern Indiana inspect a job photo.",
    languageNote,
    "Identify the equipment or job type, list 2 to 4 visible clues, give a typical local base labor/service range in USD, list 2 to 4 likely replacement parts with typical USD prices, and suggest 2 to 3 high-margin optional upgrades the homeowner may want.",
    tradeHint ? "Crew selected trade hint: " + tradeHint : "",
    notes ? "Crew notes: " + notes : "",
    "Return JSON only matching the schema.",
  ].filter(Boolean).join("\n");

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(imageDataUrl);
  if (m) {
    parts.push({ inline_data: { mime_type: m[1].toLowerCase(), data: m[2] } });
  }

  return {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        required: [
          "equipmentType",
          "tradeId",
          "confidence",
          "visibleClues",
          "typicalRangeLow",
          "typicalRangeHigh",
          "parts",
          "upgrades",
        ],
        properties: {
          equipmentType: { type: "STRING" },
          tradeId: {
            type: "STRING",
            enum: ["water_heater", "hvac", "gutters", "electrical", "plumbing", "deck_drywall", "other"],
          },
          confidence: { type: "STRING", enum: ["high", "medium", "low"] },
          visibleClues: { type: "ARRAY", items: { type: "STRING" } },
          typicalRangeLow: { type: "NUMBER" },
          typicalRangeHigh: { type: "NUMBER" },
          parts: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: ["name", "why", "typicalPrice"],
              properties: {
                name: { type: "STRING" },
                why: { type: "STRING" },
                typicalPrice: { type: "NUMBER" },
              },
            },
          },
          upgrades: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: ["name", "why", "typicalPrice"],
              properties: {
                name: { type: "STRING" },
                why: { type: "STRING" },
                typicalPrice: { type: "NUMBER" },
              },
            },
          },
        },
      },
    },
  };
}

export function createHandler(deps: PhotoSpotDeps = {}) {
  const getEnv = deps.getEnv || ((k: string) => Deno.env.get(k));
  const fetchFn = deps.fetchFn || fetch;
  const verifyAuth = deps.verifyAuth || ((t, w) => defaultVerifyAuth(t, w, getEnv));
  const checkAndIncrementCap = deps.checkAndIncrementCap || defaultCapCheck;

  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405, origin);

    // 1) Authenticate signed-in crew member JWT
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m || !m[1].trim()) return json({ ok: false, error: "unauthorized" }, 401, origin);

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400, origin);
    }

    const reqWsId = typeof body.workspaceId === "string" && body.workspaceId.trim()
      ? body.workspaceId.trim()
      : null;

    const auth = await verifyAuth(m[1].trim(), reqWsId);
    if (!auth) return json({ ok: false, error: "unauthorized" }, 401, origin);

    // 2) Require active or trialing workspace membership
    if (!ACTIVE_STATUSES.has(String(auth.workspaceStatus || "").toLowerCase())) {
      return json({ ok: false, error: "workspace_inactive" }, 403, origin);
    }

    // 3) Check GEMINI_API_KEY configuration cleanly before touching usage caps
    const apiKey = (getEnv("GEMINI_API_KEY") || "").trim();
    if (!apiKey) {
      return json(
        {
          ok: false,
          configured: false,
          error: "not_configured",
          message: "Live photo lookup is not connected yet.",
        },
        200,
        origin,
      );
    }

    // 4) Validate payload size
    const imageDataUrl = typeof body.imageDataUrl === "string" ? body.imageDataUrl : "";
    if (imageDataUrl.length > MAX_IMAGE_CHARS) {
      return json({ ok: false, error: "image_too_large" }, 413, origin);
    }
    const tradeHint = cleanText(body.tradeHint, 40).toLowerCase();
    const notes = cleanText(body.notes, 400);
    const lang = body.lang === "es" ? "es" : "en";

    if (!imageDataUrl && !tradeHint && !notes) {
      return json({ ok: false, error: "missing_input" }, 400, origin);
    }

    // 5) Enforce hard monthly and daily request cap so spend stays under $4/mo
    const monthlyLimit = Math.max(1, Number(getEnv("HH_PHOTO_SPOT_MONTHLY_CAP")) || DEFAULT_MONTHLY_CAP);
    const dailyLimit = Math.max(1, Number(getEnv("HH_PHOTO_SPOT_DAILY_CAP")) || DEFAULT_DAILY_CAP);
    const cap = await checkAndIncrementCap(auth.workspaceId, monthlyLimit, dailyLimit);
    if (!cap.allowed) {
      return json(
        {
          ok: false,
          error: "cap_reached",
          monthlyUsed: cap.monthlyUsed,
          monthlyLimit: cap.monthlyLimit,
          dailyUsed: cap.dailyUsed,
          dailyLimit: cap.dailyLimit,
        },
        429,
        origin,
      );
    }

    // 6) Call Gemini 3.1 Flash-Lite with strict JSON schema
    const model = (getEnv("GEMINI_MODEL") || DEFAULT_MODEL).trim();
    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent";
    const payload = buildGeminiPayload(imageDataUrl, tradeHint, notes, lang);

    let resp: Response;
    try {
      resp = await fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      return json({ ok: false, error: "upstream_network_error" }, 502, origin);
    }

    if (!resp.ok) {
      return json({ ok: false, error: "upstream_error", status: resp.status }, 502, origin);
    }

    let rawOuter: Record<string, unknown>;
    try {
      rawOuter = (await resp.json()) as Record<string, unknown>;
    } catch {
      return json({ ok: false, error: "upstream_invalid_json" }, 502, origin);
    }

    const candidates = Array.isArray(rawOuter.candidates) ? rawOuter.candidates : [];
    const first = candidates[0] as Record<string, unknown> | undefined;
    const content = first?.content as Record<string, unknown> | undefined;
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    const textPart = parts[0] as Record<string, unknown> | undefined;
    const text = typeof textPart?.text === "string" ? textPart.text : "";

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      return json({ ok: false, error: "model_invalid_json" }, 502, origin);
    }

    const result = sanitizeResult(parsed, tradeHint);
    if (!result) {
      return json({ ok: false, error: "model_empty_result" }, 502, origin);
    }

    return json(
      {
        ok: true,
        configured: true,
        result,
        usage: {
          monthlyUsed: cap.monthlyUsed,
          monthlyLimit: cap.monthlyLimit,
          dailyUsed: cap.dailyUsed,
          dailyLimit: cap.dailyLimit,
        },
      },
      200,
      origin,
    );
  };
}

if (import.meta.main) {
  Deno.serve(createHandler());
}
