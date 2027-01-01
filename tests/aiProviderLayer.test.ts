import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-ai-layer-"));
const tempDbPath = path.join(tempDir, "ai_layer_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "ai_layer_test_audio_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@ai-layer.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AiLayerSuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;
delete process.env.OPENAI_API_KEY;
delete process.env.OPENAI_FALLBACK_ENABLED;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

const {
  getAiTaskDefinition,
  listAiTasks,
} = await import("../server/ai/aiTaskRegistry");

const {
  normalizeJsonSchemaForOpenAi,
  validateStructuredJsonAgainstSchema,
  sanitizeAiDiagnosticString,
  parseRetryAfterHeader,
  setOpenAiFetchForTesting,
} = await import("../server/ai/openAiProvider");

const {
  resetAiOrchestratorStateForTesting,
  setGeminiConnectivityFetchForTesting,
  getGeminiHealthCheckSnapshot,
  getAiProvidersStatusSnapshot,
  getRecentAiTelemetryEvents,
} = await import("../server/ai/aiOrchestrator");

const {
  generateGeminiContent,
  generateGeminiStructuredJson,
  getGeminiProviderSummary,
  setGeminiTextExecutorForTesting,
  setGeminiStructuredExecutorForTesting,
} = await import("../server/ai/geminiClient");

const {
  generateStructuredContentBrief,
  setContentProducerTextGeneratorForTesting,
} = await import("../server/domain/artistContentProducer");

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

function makeOpenAiChatJsonResponse(
  content: string,
  options: { status?: number; model?: string; promptTokens?: number; completionTokens?: number; headers?: Record<string, string> } = {}
): Response {
  const status = options.status ?? 200;
  if (status >= 400) {
    return new Response(
      JSON.stringify({ error: { message: content, type: "api_error" } }),
      {
        status,
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      }
    );
  }
  return new Response(
    JSON.stringify({
      id: "chatcmpl-test-123",
      model: options.model || "gpt-4.1-mini",
      choices: [{ message: { role: "assistant", content } }],
      usage: {
        prompt_tokens: options.promptTokens ?? 120,
        completion_tokens: options.completionTokens ?? 80,
      },
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }
  );
}

describe("Provider-Independent AI Layer (Gemini Primary + Optional OpenAI Fallback)", () => {
  let superToken = "";
  let adminToken = "";
  let supportToken = "";
  let artistToken = "";
  let artistWorkspaceId = "";

  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "superadmin@ai-layer.test", password: "AiLayerSuperPassword!99" },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    // Create artist account
    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist@ai-layer.test",
        password: "ArtistPassword!99",
        fullName: "Kora Pulse",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    artistWorkspaceId = artistSignup.json.workspaces?.[0]?.id || "";
    assert.ok(artistWorkspaceId, "Artist workspace should be created on signup");

    // Seed admin and support accounts directly via DB helper
    const adminUser = db.createUser("admin@ai-layer.test", "AdminPassword!99", "Ops Admin");
    adminUser.systemRole = "admin";
    const supportUser = db.createUser("support@ai-layer.test", "SupportPassword!99", "Support Viewer");
    supportUser.systemRole = "support";
    await db.flushPersistence();
    assert.ok(adminUser.id && supportUser.id);

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "admin@ai-layer.test", password: "AdminPassword!99" },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support@ai-layer.test", password: "SupportPassword!99" },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;
  });

  beforeEach(() => {
    resetAiOrchestratorStateForTesting();
    setGeminiTextExecutorForTesting(null);
    setGeminiStructuredExecutorForTesting(null);
    setOpenAiFetchForTesting(null);
    setGeminiConnectivityFetchForTesting(null);
    setContentProducerTextGeneratorForTesting(null);
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_FALLBACK_ENABLED;
    delete process.env.GEMINI_API_KEY;
    db.updateAiProviderConfig(
      {
        openAiFallbackEnabled: false,
        allowFallbackOnQuotaExhausted: true,
        allowFallbackOnBillingErrors: false,
        disabledFallbackTaskIds: [],
        maxPrimaryRetries: 1,
        cooldownSeconds: 60,
        requestTimeoutMs: 25000,
      },
      "test_reset"
    );
  });

  after(async () => {
    setGeminiTextExecutorForTesting(null);
    setGeminiStructuredExecutorForTesting(null);
    setOpenAiFetchForTesting(null);
    setGeminiConnectivityFetchForTesting(null);
    setContentProducerTextGeneratorForTesting(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("1. Startup safety: missing OPENAI_API_KEY keeps fallback cleanly disabled and unconfigured", () => {
    const snapshot = getAiProvidersStatusSnapshot(getGeminiProviderSummary());
    const openAi = snapshot.providers.find((p) => p.provider === "openai");
    assert.ok(openAi);
    assert.equal(openAi.configured, false);
    assert.equal(openAi.enabled, false);
    assert.equal(snapshot.config.effectiveOpenAiFallbackEnabled, false);
    assert.equal(snapshot.config.allowFallbackOnBillingErrors, false);
  });

  it("2. Gemini primary success never calls OpenAI even when OpenAI is configured and enabled", async () => {
    process.env.OPENAI_API_KEY = "sk-test-never-called-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true }, "admin_test");

    let openAiCalls = 0;
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("unexpected fallback");
    });
    setGeminiTextExecutorForTesting(async () => ({
      text: "Primary Gemini rollout plan",
      usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 30 },
    }));

    const res = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Write a short bio for Kora Pulse",
    });

    assert.equal(res.text, "Primary Gemini rollout plan");
    assert.equal(res._aiMeta?.provider, "google_gemini");
    assert.equal(res._aiMeta?.usedFallback, false);
    assert.equal(openAiCalls, 0);
  });

  it("3. Gemini 429 quota/rate-limit falls back to OpenAI when configured & opted-in, with honest attribution", async () => {
    process.env.OPENAI_API_KEY = "sk-test-valid-mock-key-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true, maxPrimaryRetries: 0 }, "admin_test");

    let openAiCalls = 0;
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("OpenAI fallback bio text", { model: "gpt-4.1-mini" });
    });
    setGeminiTextExecutorForTesting(async () => {
      throw Object.assign(new Error("RESOURCE_EXHAUSTED: Quota exceeded for requests per minute"), {
        status: 429,
      });
    });

    const res = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Write an EPK bio",
    });

    assert.equal(res.text, "OpenAI fallback bio text");
    assert.equal(res._aiMeta?.provider, "openai");
    assert.equal(res._aiMeta?.usedFallback, true);
    assert.equal(res._aiMeta?.model, "gpt-4.1-mini");
    assert.ok(
      ["request_rate_limit", "token_rate_limit", "daily_or_project_quota"].includes(
        String(res._aiMeta?.fallbackReasonCategory)
      )
    );
    assert.equal(openAiCalls, 1);
  });

  it("4. Gemini 429 with OpenAI unconfigured or disabled fails honestly without calling OpenAI", async () => {
    // OpenAI key absent
    let openAiCalls = 0;
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("should not run");
    });
    setGeminiTextExecutorForTesting(async () => {
      throw Object.assign(new Error("429 Too Many Requests"), { status: 429 });
    });

    await assert.rejects(
      () =>
        generateGeminiContent({
          taskId: "epk_bio",
          workspaceId: artistWorkspaceId,
          contents: "Write bio",
          maxRetries: 0,
        }),
      (err: any) => err?.code === "QUOTA_EXCEEDED" || err?.status === 429
    );
    assert.equal(openAiCalls, 0);

    // OpenAI key present, but admin fallback toggle is OFF
    resetAiOrchestratorStateForTesting();
    process.env.OPENAI_API_KEY = "sk-test-disabled-toggle-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: false }, "admin_test");
    await assert.rejects(
      () =>
        generateGeminiContent({
          taskId: "epk_bio",
          workspaceId: artistWorkspaceId,
          contents: "Write bio",
          maxRetries: 0,
        }),
      (err: any) => err?.code === "QUOTA_EXCEEDED" || err?.status === 429
    );
    assert.equal(openAiCalls, 0);
  });

  it("5. Gemini transient 503 retries once and recovers without calling OpenAI", async () => {
    process.env.OPENAI_API_KEY = "sk-test-retry-recovery-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true, maxPrimaryRetries: 1 }, "admin_test");

    let geminiCalls = 0;
    let openAiCalls = 0;
    setGeminiTextExecutorForTesting(async () => {
      geminiCalls++;
      if (geminiCalls === 1) {
        throw Object.assign(new Error("503 Service Unavailable"), { status: 503 });
      }
      return { text: "Recovered on Gemini retry" };
    });
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("should not fallback");
    });

    const res = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Retry test",
    });

    assert.equal(res.text, "Recovered on Gemini retry");
    assert.equal(geminiCalls, 2);
    assert.equal(openAiCalls, 0);
    assert.equal(res._aiMeta?.provider, "google_gemini");
    assert.equal(res._aiMeta?.usedFallback, false);
  });

  it("6. Gemini transient 503 exhausting retries falls back cleanly to OpenAI with single fallback attempt", async () => {
    process.env.OPENAI_API_KEY = "sk-test-retry-exhaust-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true, maxPrimaryRetries: 1 }, "admin_test");

    let geminiCalls = 0;
    let openAiCalls = 0;
    setGeminiTextExecutorForTesting(async () => {
      geminiCalls++;
      throw Object.assign(new Error("503 Service Unavailable"), { status: 503 });
    });
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("Fallback after 503 exhaustion");
    });

    const res = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Exhaust test",
    });

    assert.equal(res.text, "Fallback after 503 exhaustion");
    assert.equal(geminiCalls, 2); // initial + 1 retry
    assert.equal(openAiCalls, 1); // single fallback attempt, no storm
    assert.equal(res._aiMeta?.provider, "openai");
    assert.equal(res._aiMeta?.usedFallback, true);
  });

  it("7. Gemini 401/403 auth errors, 400 invalid requests, and safety refusals NEVER fall back to OpenAI", async () => {
    process.env.OPENAI_API_KEY = "sk-test-non-fallback-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true, maxPrimaryRetries: 0 }, "admin_test");

    let openAiCalls = 0;
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("must never run");
    });

    for (const errCase of [
      { msg: "401 API_KEY_INVALID", status: 401 },
      { msg: "403 Permission denied", status: 403 },
      { msg: "400 Invalid argument: bad prompt", status: 400 },
      { msg: "Blocked due to SAFETY policy violation", status: 400 },
    ]) {
      resetAiOrchestratorStateForTesting();
      setGeminiTextExecutorForTesting(async () => {
        throw Object.assign(new Error(errCase.msg), { status: errCase.status });
      });
      await assert.rejects(() =>
        generateGeminiContent({
          taskId: "epk_bio",
          workspaceId: artistWorkspaceId,
          contents: "Should fail without fallback",
          maxRetries: 0,
        })
      );
    }
    assert.equal(openAiCalls, 0);
  });

  it("8. Billing/credit exhaustion does NOT fall back by default, only when allowFallbackOnBillingErrors is true", async () => {
    process.env.OPENAI_API_KEY = "sk-test-billing-1234567890";
    db.updateAiProviderConfig(
      { openAiFallbackEnabled: true, allowFallbackOnBillingErrors: false, maxPrimaryRetries: 0 },
      "admin_test"
    );

    let openAiCalls = 0;
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("Billing fallback response");
    });
    setGeminiTextExecutorForTesting(async () => {
      throw Object.assign(new Error("Billing account disabled / insufficient credits"), { status: 402 });
    });

    await assert.rejects(() =>
      generateGeminiContent({
        taskId: "epk_bio",
        workspaceId: artistWorkspaceId,
        contents: "Billing test default off",
        maxRetries: 0,
      })
    );
    assert.equal(openAiCalls, 0);

    // Explicitly opt into billing fallback
    resetAiOrchestratorStateForTesting();
    db.updateAiProviderConfig(
      { openAiFallbackEnabled: true, allowFallbackOnBillingErrors: true, maxPrimaryRetries: 0 },
      "admin_test"
    );
    const res = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Billing test opted in",
      maxRetries: 0,
    });
    assert.equal(res.text, "Billing fallback response");
    assert.equal(res._aiMeta?.usedFallback, true);
    assert.equal(openAiCalls, 1);
  });

  it("9. Unsupported modalities and retired brand tasks NEVER route to OpenAI", async () => {
    const lockedIds = [
      "cover_art_image",
      "character_image",
      "content_studio_image",
      "marketing_visual_image",
      "brand_room_visual_image",
      "audio_analysis_roadmap",
      "video_generation_roadmap",
      "legacy_brand_ai_assist",
    ];
    for (const id of lockedIds) {
      const def = getAiTaskDefinition(id);
      assert.equal(def.openAiFallbackSupported, false, `${id} must disable OpenAI fallback`);
      assert.equal(def.defaultAllowedForFallback, false, `${id} must not allow fallback by default`);
    }

    // Attempting to execute legacy_brand_ai_assist on Gemini 429 must never call OpenAI
    process.env.OPENAI_API_KEY = "sk-test-locked-task-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true, maxPrimaryRetries: 0 }, "admin_test");
    let openAiCalls = 0;
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("must never run");
    });
    setGeminiTextExecutorForTesting(async () => {
      throw Object.assign(new Error("429 Quota exceeded"), { status: 429 });
    });

    await assert.rejects(() =>
      generateGeminiContent({
        taskId: "legacy_brand_ai_assist",
        workspaceId: artistWorkspaceId,
        contents: "Locked task test",
        maxRetries: 0,
      })
    );
    assert.equal(openAiCalls, 0);
  });

  it("10. Schema normalization converts uppercase GenAI types and validates structured JSON outputs", async () => {
    const upperSchema = {
      type: "OBJECT",
      required: ["title", "tags"],
      properties: {
        title: { type: "STRING" },
        tags: { type: "ARRAY", items: { type: "STRING" } },
      },
    };
    const normalized = normalizeJsonSchemaForOpenAi(upperSchema);
    assert.equal(normalized.type, "object");
    assert.equal(normalized.properties.title.type, "string");
    assert.equal(normalized.properties.tags.type, "array");
    assert.equal(normalized.properties.tags.items.type, "string");

    const okCheck = validateStructuredJsonAgainstSchema({ title: "Drop", tags: ["afro"] }, upperSchema);
    assert.equal(okCheck.ok, true);

    const badCheck = validateStructuredJsonAgainstSchema({ title: "Drop" }, upperSchema);
    assert.equal(badCheck.ok, false);

    // End-to-end structured JSON fallback rejects malformed/incomplete OpenAI output
    process.env.OPENAI_API_KEY = "sk-test-schema-validation-1234567890";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true, maxPrimaryRetries: 0 }, "admin_test");
    setGeminiStructuredExecutorForTesting(async () => {
      throw Object.assign(new Error("429 Quota exceeded"), { status: 429 });
    });
    setOpenAiFetchForTesting(async () =>
      makeOpenAiChatJsonResponse(JSON.stringify({ title: "Missing tags field" }))
    );

    const invalidRes = await generateGeminiStructuredJson({
      taskId: "marketing_campaign_plan",
      systemInstruction: "Return JSON",
      input: "Plan campaign",
      schema: upperSchema,
    });
    assert.equal(invalidRes.ok, false);

    // Valid normalized schema response succeeds
    resetAiOrchestratorStateForTesting();
    setOpenAiFetchForTesting(async () =>
      makeOpenAiChatJsonResponse(JSON.stringify({ title: "Launch Plan", tags: ["music", "indie"] }))
    );
    const validRes = await generateGeminiStructuredJson<{ title: string; tags: string[] }>({
      taskId: "marketing_campaign_plan",
      systemInstruction: "Return JSON",
      input: "Plan campaign",
      schema: upperSchema,
    });
    assert.equal(validRes.ok, true);
    if (validRes.ok) {
      assert.equal(validRes.provider, "openai");
      assert.equal(validRes.usedFallback, true);
      assert.equal(validRes.data.title, "Launch Plan");
    }
  });

  it("11. Circuit breaker opens on quota failure and routes subsequent eligible requests straight to OpenAI during cooldown", async () => {
    process.env.OPENAI_API_KEY = "sk-test-circuit-1234567890";
    db.updateAiProviderConfig(
      { openAiFallbackEnabled: true, maxPrimaryRetries: 0, cooldownSeconds: 60 },
      "admin_test"
    );

    let geminiCalls = 0;
    let openAiCalls = 0;
    setGeminiTextExecutorForTesting(async () => {
      geminiCalls++;
      throw Object.assign(new Error("429 daily quota exhausted"), { status: 429 });
    });
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse(`OpenAI served #${openAiCalls}`);
    });

    const first = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Call 1",
    });
    const second = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Call 2 during cooldown",
    });

    assert.equal(first.text, "OpenAI served #1");
    assert.equal(second.text, "OpenAI served #2");
    assert.equal(geminiCalls, 1, "Second call should short-circuit Gemini while circuit is open");
    assert.equal(openAiCalls, 2);

    const status = getAiProvidersStatusSnapshot(getGeminiProviderSummary());
    const gemini = status.providers.find((p) => p.provider === "google_gemini");
    assert.equal(gemini?.circuitState, "open");
    assert.ok((gemini?.cooldownRemainingSeconds || 0) > 0);
  });

  it("12. Retry-After parser and secret scrubber protect credentials, tokens, and emails", () => {
    const parsedSec = parseRetryAfterHeader({ "retry-after": "17" });
    assert.equal(parsedSec.retryAfterMs, 17_000);

    const raw =
      "Failed calling Bearer sk-proj-SECRET12345678901234567890 with AIzaSyDUMMYKEY1234567890123456789012345 for artist@example.com";
    const scrubbed = sanitizeAiDiagnosticString(raw, 400);
    assert.ok(!scrubbed.includes("sk-proj-SECRET"));
    assert.ok(!scrubbed.includes("AIzaSyDUMMYKEY"));
    assert.ok(!scrubbed.includes("artist@example.com"));
  });

  it("13. Content Studio deterministic fallback keeps working offline when both providers are unconfigured", async () => {
    const brief = await generateStructuredContentBrief({
      workspaceId: artistWorkspaceId,
      userId: "artist_test",
      title: "Studio Check-In",
      artistPrompt: "Share behind the scenes vocal recording mood",
      targetPlatforms: ["instagram"],
      preferredAspectRatios: ["4:5"],
    });
    assert.equal(brief.ok, true);
    if (brief.ok) {
      assert.equal(brief.source, "deterministic_fallback");
      assert.ok(brief.brief.captionDraft.length > 0);
    }
  });

  it("14. GET /api/admin/system/health does NOT execute a live generation ping", async () => {
    process.env.GEMINI_API_KEY = "AIzaSyFAKEKEYFORHEALTHCHECK12345678901234";
    let genCalls = 0;
    setGeminiTextExecutorForTesting(async () => {
      genCalls++;
      return { text: "PONG" };
    });

    const healthSnap = getGeminiHealthCheckSnapshot(true);
    assert.equal(healthSnap.aiStatus, "healthy");
    assert.equal(healthSnap.aiLatencyMs, null);

    const res = await apiFetch("/api/admin/system/health", { token: adminToken });
    assert.equal(res.status, 200);
    assert.equal(genCalls, 0, "System health endpoint must not fire a token-burning generation call");
  });

  it("15. Admin HQ RBAC: artist=403, support=read-only, admin/super_admin=mutate + audit log + zero secret leakage", async () => {
    process.env.OPENAI_API_KEY = "sk-super-secret-do-not-leak-999999999999";

    // Artist blocked
    const artistGet = await apiFetch("/api/admin/ai/providers/status", { token: artistToken });
    assert.equal(artistGet.status, 403);

    // Support can read, cannot mutate or probe
    const supportGet = await apiFetch("/api/admin/ai/providers/status", { token: supportToken });
    assert.equal(supportGet.status, 200);
    assert.ok(Array.isArray(supportGet.json.tasks));
    assert.ok(supportGet.json.tasks.length === listAiTasks().length);
    assert.ok(!JSON.stringify(supportGet.json).includes("sk-super-secret"));

    const supportPut = await apiFetch("/api/admin/ai/providers/config", {
      method: "PUT",
      token: supportToken,
      body: { openAiFallbackEnabled: true },
    });
    assert.equal(supportPut.status, 403);

    const supportTest = await apiFetch("/api/admin/ai/providers/test", {
      method: "POST",
      token: supportToken,
      body: { provider: "all" },
    });
    assert.equal(supportTest.status, 403);

    // Admin can update governance config (ignores untrusted provider/model overrides)
    const adminPut = await apiFetch("/api/admin/ai/providers/config", {
      method: "PUT",
      token: adminToken,
      body: {
        openAiFallbackEnabled: true,
        allowFallbackOnQuotaExhausted: true,
        allowFallbackOnBillingErrors: false,
        maxPrimaryRetries: 2,
        cooldownSeconds: 45,
        requestTimeoutMs: 20000,
        disabledFallbackTaskIds: ["dsp_pitch"],
        // Untrusted extra fields must be ignored
        provider: "openai",
        model: "gpt-4-turbo-override",
      },
    });
    assert.equal(adminPut.status, 200);
    assert.equal(adminPut.json.config.effectiveOpenAiFallbackEnabled, true);
    assert.equal(adminPut.json.config.maxPrimaryRetries, 2);
    assert.equal(adminPut.json.config.cooldownSeconds, 45);
    assert.ok(!JSON.stringify(adminPut.json).includes("gpt-4-turbo-override"));
    assert.ok(!JSON.stringify(adminPut.json).includes("sk-super-secret"));

    // Connectivity probe uses zero-generation metadata endpoints
    process.env.GEMINI_API_KEY = "AIzaSyPROBEKEY123456789012345678901234";
    const probedUrls: string[] = [];
    setGeminiConnectivityFetchForTesting(async (url: any) => {
      probedUrls.push(String(url));
      return new Response(JSON.stringify({ models: [{ name: "models/gemini-test" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    setOpenAiFetchForTesting(async (url: any) => {
      probedUrls.push(String(url));
      return new Response(JSON.stringify({ data: [{ id: "gpt-4.1-mini" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const probeRes = await apiFetch("/api/admin/ai/providers/test", {
      method: "POST",
      token: superToken,
      body: { provider: "all" },
    });
    assert.equal(probeRes.status, 200);
    assert.equal(probeRes.json.results.google_gemini.ok, true);
    assert.equal(probeRes.json.results.openai.ok, true);
    assert.ok(probedUrls.some((u) => u.includes("/models")));
    assert.ok(!probedUrls.some((u) => u.includes("generateContent") || u.includes("chat/completions")));

    // Audit logs recorded
    const logs = db.getAdminAuditLogs({ action: "AI_PROVIDER_CONFIG_UPDATED" });
    assert.ok(logs.length >= 1, "Config update must write an admin audit log");
  });

  it("16. Sanitized telemetry excludes prompts, outputs, and secrets", async () => {
    process.env.OPENAI_API_KEY = "sk-telemetry-secret-123456789012345";
    db.updateAiProviderConfig({ openAiFallbackEnabled: true, maxPrimaryRetries: 0 }, "admin_test");
    setGeminiTextExecutorForTesting(async () => ({ text: "CONFIDENTIAL_ARTIST_LYRIC_OUTPUT" }));

    await generateGeminiContent({
      taskId: "lyrics_assistant",
      workspaceId: artistWorkspaceId,
      contents: "SECRET_USER_PROMPT_DO_NOT_LOG",
    });

    const events = getRecentAiTelemetryEvents(10);
    assert.ok(events.length >= 1);
    const serialized = JSON.stringify(events);
    assert.ok(!serialized.includes("SECRET_USER_PROMPT_DO_NOT_LOG"));
    assert.ok(!serialized.includes("CONFIDENTIAL_ARTIST_LYRIC_OUTPUT"));
    assert.ok(!serialized.includes("sk-telemetry-secret"));
  });

  it("17. Gemini timeout avoids duplicate primary retry and falls back cleanly to OpenAI in 1 attempt", async () => {
    process.env.OPENAI_API_KEY = "sk-timeout-fallback-123456789012345";
    db.updateAiProviderConfig(
      { openAiFallbackEnabled: true, maxPrimaryRetries: 2 },
      "admin_test"
    );

    let geminiCalls = 0;
    let openAiCalls = 0;
    setGeminiTextExecutorForTesting(async () => {
      geminiCalls++;
      throw Object.assign(new Error("AI provider request timed out after 5000ms"), {
        code: "PROVIDER_TIMEOUT",
        status: 504,
      });
    });
    setOpenAiFetchForTesting(async () => {
      openAiCalls++;
      return makeOpenAiChatJsonResponse("OpenAI recovered after Gemini timeout");
    });

    const res = await generateGeminiContent({
      taskId: "epk_bio",
      workspaceId: artistWorkspaceId,
      contents: "Timeout fallback check",
    });

    assert.equal(res.text, "OpenAI recovered after Gemini timeout");
    assert.equal(geminiCalls, 1, "Timeout must not issue duplicate hung retries to Gemini");
    assert.equal(openAiCalls, 1, "Fallback must run at most 1 attempt");
    assert.equal(res._aiMeta?.provider, "openai");
    assert.equal(res._aiMeta?.usedFallback, true);
    assert.equal(res._aiMeta?.fallbackReasonCategory, "provider_timeout");
  });
});
