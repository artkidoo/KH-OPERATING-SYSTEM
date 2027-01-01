import crypto from "crypto";
import {
  AI_TASK_REGISTRY,
  getAiTaskDefinition,
  listAiTasks,
  type AiTaskDefinition,
  type AiTaskId,
} from "./aiTaskRegistry";
import {
  generateOpenAiTextOrJson,
  getOpenAiTextModel,
  isOpenAiConfigured,
  parseRetryAfterHeader,
  sanitizeAiDiagnosticString,
  testOpenAiConnectivity,
  validateStructuredJsonAgainstSchema,
} from "./openAiProvider";

export type AiProviderId = "google_gemini" | "openai";

export type AiFailureCategory =
  | "request_rate_limit"
  | "token_rate_limit"
  | "daily_or_project_quota"
  | "billing_or_credit_exhausted"
  | "provider_auth_failed"
  | "invalid_request"
  | "model_unavailable"
  | "safety_refusal"
  | "provider_timeout"
  | "provider_unavailable"
  | "invalid_output"
  | "provider_unconfigured"
  | "cancelled"
  | "deadline_exhausted"
  | "provider_error";

export type AiCircuitState = "closed" | "open" | "half_open";

export interface AiProviderGovernanceConfig {
  openAiFallbackEnabled?: boolean;
  allowFallbackOnQuotaExhausted: boolean;
  allowFallbackOnBillingErrors: boolean;
  allowedFallbackTaskIds?: string[];
  disabledFallbackTaskIds?: string[];
  maxPrimaryRetries: number;
  cooldownSeconds: number;
  requestTimeoutMs: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AiExecutionTelemetryEvent {
  id: string;
  requestId: string;
  workspaceId?: string;
  taskId: AiTaskId;
  provider: AiProviderId | "deterministic_fallback";
  model: string;
  outcome: "success" | "fallback_success" | "failed" | "skipped";
  failureCategory?: AiFailureCategory;
  usedFallback: boolean;
  fallbackReasonCategory?: AiFailureCategory;
  attempts: number;
  durationMs: number;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd: number | null;
  costBasis: "estimated_from_reported_tokens" | "estimated_from_chars" | "not_reported" | "zero_cost";
  createdAt: string;
}

export interface AiProviderRuntimeSnapshot {
  provider: AiProviderId;
  label: string;
  role: "primary" | "optional_fallback";
  configured: boolean;
  enabled: boolean;
  models: {
    text: string;
    reasoning?: string;
    image?: string;
  };
  circuitState: AiCircuitState;
  consecutiveFailures: number;
  cooldownUntil: string | null;
  cooldownRemainingSeconds: number;
  lastErrorCategory: AiFailureCategory | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
  lastVerifiedAt: string | null;
  lastTestStatus: "healthy" | "error" | "unconfigured" | "untested";
  lastTestLatencyMs: number | null;
  lastTestMessage: string | null;
  resetAt: string | null;
}

export interface AiOrchestratorStoreAdapter {
  getConfig: () => AiProviderGovernanceConfig | undefined;
  recordEvent: (event: AiExecutionTelemetryEvent) => void;
  listEvents: (limit?: number) => AiExecutionTelemetryEvent[];
}

export interface PrimaryErrorClassification {
  category: AiFailureCategory;
  code:
    | "QUOTA_EXCEEDED"
    | "BILLING_EXHAUSTED"
    | "MODEL_UNAVAILABLE"
    | "PROVIDER_AUTH_FAILED"
    | "PROVIDER_TIMEOUT"
    | "PROVIDER_UNAVAILABLE"
    | "INVALID_REQUEST"
    | "SAFETY_REFUSAL"
    | "PROVIDER_ERROR"
    | "INVALID_OUTPUT";
  status: number;
  retryable: boolean;
  retryAfterMs?: number;
  resetAt?: string;
  message: string;
}

interface ProviderCircuitBucket {
  state: AiCircuitState;
  consecutiveFailures: number;
  openedAtMs: number | null;
  cooldownUntilMs: number | null;
  resetAt: string | null;
  lastErrorCategory: AiFailureCategory | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
  lastVerifiedAt: string | null;
  lastTestStatus: "healthy" | "error" | "unconfigured" | "untested";
  lastTestLatencyMs: number | null;
  lastTestMessage: string | null;
}

function createInitialBucket(): ProviderCircuitBucket {
  return {
    state: "closed",
    consecutiveFailures: 0,
    openedAtMs: null,
    cooldownUntilMs: null,
    resetAt: null,
    lastErrorCategory: null,
    lastErrorAt: null,
    lastSuccessAt: null,
    lastVerifiedAt: null,
    lastTestStatus: "untested",
    lastTestLatencyMs: null,
    lastTestMessage: null,
  };
}

const MAX_IN_MEMORY_TELEMETRY = 300;
const circuitBuckets: Record<AiProviderId, ProviderCircuitBucket> = {
  google_gemini: createInitialBucket(),
  openai: createInitialBucket(),
};
let inMemoryTelemetry: AiExecutionTelemetryEvent[] = [];
let storeAdapter: AiOrchestratorStoreAdapter | null = null;
let geminiConnectivityFetchOverride: typeof fetch | null = null;

export function registerAiOrchestratorStore(adapter: AiOrchestratorStoreAdapter): void {
  storeAdapter = adapter;
}

export function setGeminiConnectivityFetchForTesting(fn: typeof fetch | null): void {
  geminiConnectivityFetchOverride = fn;
}

export function resetAiOrchestratorStateForTesting(): void {
  circuitBuckets.google_gemini = createInitialBucket();
  circuitBuckets.openai = createInitialBucket();
  inMemoryTelemetry = [];
}

export function resolveAiGovernanceConfig(): AiProviderGovernanceConfig & {
  envFallbackFlag: boolean;
  effectiveOpenAiFallbackEnabled: boolean;
} {
  const saved = storeAdapter?.getConfig();
  const envFlag = (process.env.OPENAI_FALLBACK_ENABLED || "").toLowerCase().trim() === "true";
  const openAiKeyPresent = isOpenAiConfigured();

  // Explicit opt-in: disabled unless OPENAI_API_KEY is present AND
  // (admin explicitly toggled openAiFallbackEnabled=true OR env OPENAI_FALLBACK_ENABLED=true while admin didn't turn it off).
  const adminExplicit = saved?.openAiFallbackEnabled;
  const effectiveOpenAiFallbackEnabled =
    openAiKeyPresent &&
    (adminExplicit !== undefined ? Boolean(adminExplicit) : envFlag);

  const rawRetries = Number(saved?.maxPrimaryRetries);
  const rawCooldown = Number(saved?.cooldownSeconds);
  const rawTimeout = Number(saved?.requestTimeoutMs);

  return {
    ...(saved?.openAiFallbackEnabled !== undefined ? { openAiFallbackEnabled: saved.openAiFallbackEnabled } : {}),
    allowFallbackOnQuotaExhausted: saved?.allowFallbackOnQuotaExhausted !== false,
    allowFallbackOnBillingErrors: saved?.allowFallbackOnBillingErrors === true,
    ...(Array.isArray(saved?.allowedFallbackTaskIds)
      ? { allowedFallbackTaskIds: saved.allowedFallbackTaskIds }
      : {}),
    ...(Array.isArray(saved?.disabledFallbackTaskIds)
      ? { disabledFallbackTaskIds: saved.disabledFallbackTaskIds }
      : {}),
    maxPrimaryRetries: Number.isFinite(rawRetries)
      ? Math.max(0, Math.min(2, Math.floor(rawRetries)))
      : 1,
    cooldownSeconds: Number.isFinite(rawCooldown)
      ? Math.max(15, Math.min(600, Math.floor(rawTimeoutValidOrFallback(rawCooldown))))
      : 60,
    requestTimeoutMs: Number.isFinite(rawTimeout)
      ? Math.max(5_000, Math.min(45_000, Math.floor(rawTimeout)))
      : 25_000,
    ...(saved?.updatedAt ? { updatedAt: saved.updatedAt } : {}),
    ...(saved?.updatedBy ? { updatedBy: saved.updatedBy } : {}),
    envFallbackFlag: envFlag,
    effectiveOpenAiFallbackEnabled,
  };
}

function rawTimeoutValidOrFallback(v: number): number {
  return Number.isFinite(v) ? v : 60;
}

export function isTaskAllowedForOpenAiFallback(
  taskDef: AiTaskDefinition,
  cfg = resolveAiGovernanceConfig()
): { allowed: boolean; reason?: string } {
  if (!taskDef.openAiFallbackSupported) {
    return {
      allowed: false,
      reason: `Task '${taskDef.taskId}' (${taskDef.modality}) does not support OpenAI text fallback.`,
    };
  }
  if (Array.isArray(cfg.disabledFallbackTaskIds) && cfg.disabledFallbackTaskIds.includes(taskDef.taskId)) {
    return {
      allowed: false,
      reason: `Task '${taskDef.taskId}' is disabled for OpenAI fallback by Admin HQ.`,
    };
  }
  if (Array.isArray(cfg.allowedFallbackTaskIds) && cfg.allowedFallbackTaskIds.length > 0) {
    if (!cfg.allowedFallbackTaskIds.includes(taskDef.taskId)) {
      return {
        allowed: false,
        reason: `Task '${taskDef.taskId}' is outside the Admin HQ fallback allowlist.`,
      };
    }
  } else if (!taskDef.defaultAllowedForFallback) {
    return {
      allowed: false,
      reason: `Task '${taskDef.taskId}' is disabled by default for fallback.`,
    };
  }
  return { allowed: true };
}

export function getArtistSafeAiMessage(category?: AiFailureCategory | string): string {
  switch (category) {
    case "request_rate_limit":
    case "token_rate_limit":
    case "daily_or_project_quota":
    case "billing_or_credit_exhausted":
    case "QUOTA_EXCEEDED":
    case "BILLING_EXHAUSTED":
      return "AI generation is temporarily busy. Template Brain, drafts, and manual studio tools remain ready.";
    case "provider_timeout":
    case "PROVIDER_TIMEOUT":
      return "AI generation took too long to respond. Your drafts are safe and you can retry or use templates.";
    case "safety_refusal":
    case "SAFETY_REFUSAL":
      return "Please adjust your creative prompt wording and try again, or continue with templates.";
    case "invalid_request":
    case "INVALID_REQUEST":
      return "We could not process those creative inputs. Check your text fields and try again.";
    case "provider_unconfigured":
    case "PROVIDER_UNCONFIGURED":
      return "AI assistance is currently paused. Deterministic templates and manual uploads remain fully available.";
    default:
      return "AI assistance is temporarily unavailable. Your work is saved and templates remain fully operational.";
  }
}

export function classifyPrimaryGeminiFailure(err: unknown): PrimaryErrorClassification {
  const e = err as any;
  const codeRaw = String(e?.code || "").toUpperCase();
  const rawStatus = e?.status ?? e?.statusCode ?? e?.response?.status;
  const statusNum = Number(rawStatus);
  const status = Number.isFinite(statusNum) && statusNum >= 100 && statusNum <= 599 ? statusNum : undefined;
  const msg = String(e?.message || "");
  const lower = msg.toLowerCase();
  const headers = e?.response?.headers || e?.headers || null;
  const retryTiming = parseRetryAfterHeader(headers);

  if (codeRaw === "CANCELLED" || codeRaw === "ABORT_ERR" || lower === "cancelled") {
    return {
      category: "cancelled",
      code: "PROVIDER_ERROR",
      status: 499,
      retryable: false,
      message: "AI request was cancelled.",
    };
  }

  if (
    status === 402 ||
    codeRaw === "BILLING_EXHAUSTED" ||
    lower.includes("insufficient credits") ||
    lower.includes("billing account disabled") ||
    lower.includes("billing account deactivated") ||
    lower.includes("billing has been disabled") ||
    lower.includes("payment required")
  ) {
    return {
      category: "billing_or_credit_exhausted",
      code: "BILLING_EXHAUSTED",
      status: status === 402 ? 402 : 429,
      retryable: false,
      ...retryTiming,
      message:
        "Gemini billing or credit capacity is exhausted. Fallback on billing errors is disabled by default.",
    };
  }

  if (
    status === 429 ||
    codeRaw === "QUOTA_EXCEEDED" ||
    codeRaw === "RESOURCE_EXHAUSTED" ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota exceeded") ||
    lower.includes("rate limit") ||
    /\b429\b/.test(lower)
  ) {
    const isBilling =
      lower.includes("billing") ||
      lower.includes("credit") ||
      lower.includes("payment") ||
      lower.includes("account deactivated") ||
      lower.includes("free tier has been exhausted");
    const isTpm = lower.includes("token") && (lower.includes("per minute") || lower.includes("tpm"));
    const isRpm = lower.includes("per minute") || lower.includes("rpm") || lower.includes("too many requests");
    const category: AiFailureCategory = isBilling
      ? "billing_or_credit_exhausted"
      : isTpm
      ? "token_rate_limit"
      : isRpm
      ? "request_rate_limit"
      : "daily_or_project_quota";

    return {
      category,
      code: isBilling ? "BILLING_EXHAUSTED" : "QUOTA_EXCEEDED",
      status: 429,
      retryable: false,
      ...retryTiming,
      message:
        "Gemini API quota exceeded (429). Template Brain and manual uploads remain fully operational; zero AI cost was charged.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    codeRaw === "PROVIDER_AUTH_FAILED" ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied")
  ) {
    return {
      category: "provider_auth_failed",
      code: "PROVIDER_AUTH_FAILED",
      status: 503,
      retryable: false,
      message: "Gemini provider authentication failed. Verify GEMINI_API_KEY configuration.",
    };
  }

  if (
    status === 404 ||
    codeRaw === "MODEL_UNAVAILABLE" ||
    lower.includes("model is not found") ||
    lower.includes("not found for api version") ||
    lower.includes("model not found")
  ) {
    return {
      category: "model_unavailable",
      code: "MODEL_UNAVAILABLE",
      status: 503,
      retryable: false,
      message:
        "Configured Gemini model is unavailable on this API tier (404). No fallback paid model was auto-switched.",
    };
  }

  if (
    codeRaw === "SAFETY_REFUSAL" ||
    lower.includes("safety") ||
    lower.includes("blocked by") ||
    lower.includes("harm_category") ||
    lower.includes("prohibited_content")
  ) {
    return {
      category: "safety_refusal",
      code: "SAFETY_REFUSAL",
      status: 422,
      retryable: false,
      message: "AI request was declined by content safety policies.",
    };
  }

  if (status === 400 || status === 422 || codeRaw === "INVALID_INPUT" || codeRaw === "INVALID_ARGUMENT") {
    return {
      category: "invalid_request",
      code: "INVALID_REQUEST",
      status: status || 400,
      retryable: false,
      message: sanitizeAiDiagnosticString(msg, 160) || "AI request parameters were invalid.",
    };
  }

  if (codeRaw === "PROVIDER_TIMEOUT" || status === 504 || lower.includes("timed out") || lower.includes("timeout")) {
    return {
      category: "provider_timeout",
      code: "PROVIDER_TIMEOUT",
      status: 504,
      retryable: true,
      message: "AI provider timed out before returning a result. Template Brain remains ready.",
    };
  }

  if (
    (status !== undefined && status >= 500) ||
    codeRaw === "ECONNRESET" ||
    codeRaw === "EAI_AGAIN" ||
    codeRaw === "ECONNREFUSED" ||
    lower.includes("temporarily unavailable") ||
    lower.includes("service unavailable") ||
    lower.includes("fetch failed") ||
    lower.includes("network")
  ) {
    return {
      category: "provider_unavailable",
      code: "PROVIDER_UNAVAILABLE",
      status: 503,
      retryable: true,
      ...retryTiming,
      message: sanitizeAiDiagnosticString(msg, 180) || "Gemini provider is temporarily unavailable. Template Brain remains operational.",
    };
  }

  return {
    category: "provider_error",
    code: "PROVIDER_ERROR",
    status: status && status >= 400 && status < 600 ? status : 502,
    retryable: false,
    message: sanitizeAiDiagnosticString(msg, 180) || "AI provider request failed.",
  };
}

function shouldFallbackFromFailureCategory(
  category: AiFailureCategory,
  cfg: ReturnType<typeof resolveAiGovernanceConfig>
): boolean {
  switch (category) {
    case "provider_unavailable":
    case "provider_timeout":
      return true;
    case "request_rate_limit":
    case "token_rate_limit":
    case "daily_or_project_quota":
      return cfg.allowFallbackOnQuotaExhausted;
    case "billing_or_credit_exhausted":
      return cfg.allowFallbackOnBillingErrors;
    case "invalid_request":
    case "provider_auth_failed":
    case "safety_refusal":
    case "model_unavailable":
    case "cancelled":
    case "deadline_exhausted":
    case "provider_unconfigured":
    case "invalid_output":
    case "provider_error":
    default:
      return false;
  }
}

function getEffectiveCircuitState(provider: AiProviderId): AiCircuitState {
  const b = circuitBuckets[provider];
  if (b.state === "open" && b.cooldownUntilMs && Date.now() >= b.cooldownUntilMs) {
    b.state = "half_open";
  }
  return b.state;
}

function recordProviderSuccess(provider: AiProviderId): void {
  const b = circuitBuckets[provider];
  b.state = "closed";
  b.consecutiveFailures = 0;
  b.openedAtMs = null;
  b.cooldownUntilMs = null;
  b.resetAt = null;
  b.lastSuccessAt = new Date().toISOString();
}

function recordProviderFailure(
  provider: AiProviderId,
  category: AiFailureCategory,
  cooldownSeconds: number,
  retryAfterMs?: number,
  resetAt?: string
): void {
  const b = circuitBuckets[provider];
  b.consecutiveFailures += 1;
  b.lastErrorCategory = category;
  b.lastErrorAt = new Date().toISOString();

  // Open circuit immediately on quota/billing/auth/half_open probe failures,
  // or after 2 consecutive transient/5xx failures.
  const shouldOpen =
    b.state === "half_open" ||
    category === "request_rate_limit" ||
    category === "token_rate_limit" ||
    category === "daily_or_project_quota" ||
    category === "billing_or_credit_exhausted" ||
    category === "provider_auth_failed" ||
    b.consecutiveFailures >= 2;

  if (shouldOpen) {
    const durationMs = Math.max(
      1_000,
      Math.min(600_000, retryAfterMs && retryAfterMs > 0 ? retryAfterMs : cooldownSeconds * 1000)
    );
    b.state = "open";
    b.openedAtMs = Date.now();
    b.cooldownUntilMs = b.openedAtMs + durationMs;
    b.resetAt = resetAt || null;
  }
}

function recordTelemetryEvent(event: AiExecutionTelemetryEvent): void {
  inMemoryTelemetry.unshift(event);
  if (inMemoryTelemetry.length > MAX_IN_MEMORY_TELEMETRY) {
    inMemoryTelemetry = inMemoryTelemetry.slice(0, MAX_IN_MEMORY_TELEMETRY);
  }
  try {
    storeAdapter?.recordEvent(event);
  } catch {
    // Telemetry writes must never fail user requests
  }
}

export function getRecentAiTelemetryEvents(limit = 50): AiExecutionTelemetryEvent[] {
  const fromStore = storeAdapter?.listEvents(limit);
  if (fromStore && fromStore.length > 0) return fromStore;
  return inMemoryTelemetry.slice(0, limit);
}

/**
 * Normalizes and truncates unbounded prompt text safely before outbound provider dispatch.
 */
export function boundPromptInput(raw: string, maxChars: number): string {
  const text = String(raw || "");
  if (maxChars <= 0 || text.length <= maxChars) return text;
  return text.slice(0, maxChars);
}

export function extractTextFromGeminiContents(contents: any): string {
  if (typeof contents === "string") return contents;
  if (Array.isArray(contents)) {
    return contents
      .map((item) => extractTextFromGeminiContents(item))
      .filter(Boolean)
      .join("\n\n");
  }
  if (contents && typeof contents === "object") {
    if (typeof contents.text === "string") return contents.text;
    if (Array.isArray(contents.parts)) {
      return contents.parts
        .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
        .filter(Boolean)
        .join("\n");
    }
  }
  return String(contents ?? "");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface OrchestratedExecutionRequest<TPrimary> {
  taskId?: AiTaskId;
  workspaceId?: string;
  primaryModel: string;
  systemInstruction?: string;
  userContent: string;
  expectJson: boolean;
  schema?: Record<string, any>;
  timeoutMs?: number;
  maxRetries?: number;
  allowOpenAiFallback?: boolean;
  executePrimary: () => Promise<TPrimary>;
  extractPrimaryText: (res: TPrimary) => string;
  extractPrimaryTokens?: (res: TPrimary) => { inputTokens: number; outputTokens: number; basis: "estimated_from_reported_tokens" | "estimated_from_chars" };
}

export type OrchestratedExecutionResult<TData = any> =
  | {
      ok: true;
      provider: AiProviderId;
      model: string;
      usedFallback: boolean;
      fallbackReasonCategory?: AiFailureCategory;
      rawText: string;
      parsedJson?: TData;
      rawPrimaryResponse?: any;
      attempts: number;
      durationMs: number;
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number | null;
      costBasis: AiExecutionTelemetryEvent["costBasis"];
      pricingNote: string;
    }
  | {
      ok: false;
      configured: boolean;
      provider: AiProviderId;
      code: PrimaryErrorClassification["code"] | "PROVIDER_UNCONFIGURED";
      category: AiFailureCategory;
      status: number;
      error: string;
      artistSafeMessage: string;
      attempts: number;
      durationMs: number;
      usedFallback: boolean;
      fallbackReasonCategory?: AiFailureCategory;
    };

export async function executeProviderIndependentAiTask<TPrimary = any, TData = any>(
  req: OrchestratedExecutionRequest<TPrimary>
): Promise<OrchestratedExecutionResult<TData>> {
  const startedAt = Date.now();
  const requestId = `aireq_${crypto.randomUUID().slice(0, 10)}`;
  const taskDef = getAiTaskDefinition(req.taskId);
  const cfg = resolveAiGovernanceConfig();
  const effectiveTimeoutMs = Math.max(
    50,
    Math.min(45_000, Number(req.timeoutMs ?? cfg.requestTimeoutMs))
  );
  const deadlineMs = startedAt + effectiveTimeoutMs + 3_000;
  const maxPrimaryRetries = Math.max(
    0,
    Math.min(2, Number(req.maxRetries ?? cfg.maxPrimaryRetries))
  );

  const boundedSystem = req.systemInstruction ? boundPromptInput(req.systemInstruction, Math.min(8000, taskDef.maxInputChars)) : undefined;
  const boundedUser = boundPromptInput(req.userContent, taskDef.maxInputChars);

  const geminiCircuit = getEffectiveCircuitState("google_gemini");
  const fallbackAllowCheck = isTaskAllowedForOpenAiFallback(taskDef, cfg);
  const canConsiderFallback =
    req.allowOpenAiFallback !== false &&
    cfg.effectiveOpenAiFallbackEnabled &&
    fallbackAllowCheck.allowed &&
    getEffectiveCircuitState("openai") !== "open";

  let primaryAttempts = 0;
  let primaryFailure: PrimaryErrorClassification | null = null;

  // 1. Primary: Google Gemini (skip straight to fallback ONLY if circuit is OPEN & OpenAI fallback eligible)
  if (geminiCircuit === "open") {
    primaryFailure = {
      category: circuitBuckets.google_gemini.lastErrorCategory || "provider_unavailable",
      code: "PROVIDER_UNAVAILABLE",
      status: 503,
      retryable: false,
      message: "Gemini provider is temporarily in cooldown after repeated errors.",
    };
  } else {
    for (let attempt = 1; attempt <= maxPrimaryRetries + 1; attempt++) {
      primaryAttempts = attempt;
      const remainingBudget = Math.max(50, deadlineMs - Date.now());
      const attemptTimeout = Math.min(effectiveTimeoutMs, remainingBudget);

      let timer: NodeJS.Timeout | undefined;
      try {
        const rawPrimary = await Promise.race([
          req.executePrimary(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              reject(
                Object.assign(new Error(`AI provider request timed out after ${attemptTimeout}ms`), {
                  code: "PROVIDER_TIMEOUT",
                  status: 504,
                })
              );
            }, attemptTimeout);
          }),
        ]);
        if (timer) clearTimeout(timer);

        const rawText = String(req.extractPrimaryText(rawPrimary) || "").trim();
        if (!rawText) {
          primaryFailure = {
            category: "invalid_output",
            code: "INVALID_OUTPUT",
            status: 502,
            retryable: false,
            message: "AI provider returned an empty response.",
          };
          break;
        }

        let parsedJson: any;
        if (req.expectJson) {
          const cleaned = rawText
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/```\s*$/i, "")
            .trim();
          try {
            parsedJson = JSON.parse(cleaned);
          } catch {
            primaryFailure = {
              category: "invalid_output",
              code: "INVALID_OUTPUT",
              status: 502,
              retryable: false,
              message: "AI provider returned malformed structured output.",
            };
            break;
          }
          if (req.schema) {
            const check = validateStructuredJsonAgainstSchema(parsedJson, req.schema);
            if (check.ok === false) {
              primaryFailure = {
                category: "invalid_output",
                code: "INVALID_OUTPUT",
                status: 502,
                retryable: false,
                message: `AI provider returned incomplete structured output: ${check.reason}`,
              };
              break;
            }
          }
        }

        recordProviderSuccess("google_gemini");
        const tokens = req.extractPrimaryTokens
          ? req.extractPrimaryTokens(rawPrimary)
          : {
              inputTokens: Math.max(1, Math.ceil(((boundedSystem?.length || 0) + boundedUser.length) / 4)),
              outputTokens: Math.max(1, Math.ceil(rawText.length / 4)),
              basis: "estimated_from_chars" as const,
            };
        const estimatedCostUsd = Number(
          ((tokens.inputTokens / 1_000_000) * 0.3 + (tokens.outputTokens / 1_000_000) * 1.25).toFixed(6)
        );
        const durationMs = Date.now() - startedAt;

        recordTelemetryEvent({
          id: `aievt_${crypto.randomUUID().slice(0, 10)}`,
          requestId,
          workspaceId: req.workspaceId,
          taskId: taskDef.taskId,
          provider: "google_gemini",
          model: req.primaryModel,
          outcome: "success",
          usedFallback: false,
          attempts: attempt,
          durationMs,
          inputTokens: tokens.inputTokens,
          outputTokens: tokens.outputTokens,
          estimatedCostUsd,
          costBasis: tokens.basis,
          createdAt: new Date().toISOString(),
        });

        return {
          ok: true,
          provider: "google_gemini",
          model: req.primaryModel,
          usedFallback: false,
          rawText,
          parsedJson,
          rawPrimaryResponse: rawPrimary,
          attempts: attempt,
          durationMs,
          inputTokens: tokens.inputTokens,
          outputTokens: tokens.outputTokens,
          estimatedCostUsd,
          costBasis: tokens.basis,
          pricingNote:
            tokens.basis === "estimated_from_reported_tokens"
              ? "Estimated from provider-reported tokens."
              : "Estimated from character length.",
        };
      } catch (err: any) {
        if (timer) clearTimeout(timer);
        primaryFailure = classifyPrimaryGeminiFailure(err);

        const canRetry =
          attempt <= maxPrimaryRetries &&
          primaryFailure.retryable &&
          primaryFailure.category !== "provider_timeout" &&
          Date.now() + 120 < deadlineMs;

        if (!canRetry) {
          recordProviderFailure(
            "google_gemini",
            primaryFailure.category,
            cfg.cooldownSeconds,
            primaryFailure.retryAfterMs,
            primaryFailure.resetAt
          );
          break;
        }

        const backoff = Math.min(
          1_200,
          (primaryFailure.retryAfterMs && primaryFailure.retryAfterMs <= 1_200
            ? primaryFailure.retryAfterMs
            : 250 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 40)
        );
        await sleep(backoff);
      }
    }
  }

  const failure = primaryFailure || {
    category: "provider_error" as const,
    code: "PROVIDER_ERROR" as const,
    status: 502,
    retryable: false,
    message: "AI provider request failed.",
  };

  // 2. Optional Fallback: OpenAI (at most 1 attempt, strictly eligible tasks & failure categories)
  const fallbackEligibleForError = shouldFallbackFromFailureCategory(failure.category, cfg);
  const remainingForFallback = deadlineMs - Date.now();
  const fallbackTimeoutMs = Math.min(
    15_000,
    effectiveTimeoutMs,
    failure.category === "provider_timeout"
      ? Math.min(15_000, effectiveTimeoutMs)
      : Math.max(5_000, remainingForFallback)
  );

  if (canConsiderFallback && fallbackEligibleForError && fallbackTimeoutMs >= 1_000) {
    const openAiRes = await generateOpenAiTextOrJson({
      systemInstruction: boundedSystem,
      userContent: boundedUser,
      expectJson: req.expectJson,
      schema: req.schema,
      maxOutputTokens: taskDef.maxOutputTokens || 1600,
      timeoutMs: fallbackTimeoutMs,
    });

    if (openAiRes.ok) {
      recordProviderSuccess("openai");
      const durationMs = Date.now() - startedAt;
      recordTelemetryEvent({
        id: `aievt_${crypto.randomUUID().slice(0, 10)}`,
        requestId,
        workspaceId: req.workspaceId,
        taskId: taskDef.taskId,
        provider: "openai",
        model: openAiRes.model,
        outcome: "fallback_success",
        usedFallback: true,
        fallbackReasonCategory: failure.category,
        attempts: primaryAttempts + 1,
        durationMs,
        inputTokens: openAiRes.inputTokens,
        outputTokens: openAiRes.outputTokens,
        estimatedCostUsd: openAiRes.estimatedCostUsd,
        costBasis:
          openAiRes.inputTokens > 0 || openAiRes.outputTokens > 0
            ? "estimated_from_reported_tokens"
            : "not_reported",
        createdAt: new Date().toISOString(),
      });

      return {
        ok: true,
        provider: "openai",
        model: openAiRes.model,
        usedFallback: true,
        fallbackReasonCategory: failure.category,
        rawText: openAiRes.text,
        parsedJson: openAiRes.parsedJson,
        attempts: primaryAttempts + 1,
        durationMs,
        inputTokens: openAiRes.inputTokens,
        outputTokens: openAiRes.outputTokens,
        estimatedCostUsd: openAiRes.estimatedCostUsd,
        costBasis:
          openAiRes.inputTokens > 0 || openAiRes.outputTokens > 0
            ? "estimated_from_reported_tokens"
            : "not_reported",
        pricingNote: openAiRes.pricingNote,
      };
    }

    // OpenAI fallback also failed
    const openAiFail = openAiRes as { ok: false; classification: { category: AiFailureCategory; retryAfterMs?: number; resetAt?: string } };
    recordProviderFailure(
      "openai",
      openAiFail.classification.category,
      cfg.cooldownSeconds,
      openAiFail.classification.retryAfterMs,
      openAiFail.classification.resetAt
    );

    const durationMs = Date.now() - startedAt;
    recordTelemetryEvent({
      id: `aievt_${crypto.randomUUID().slice(0, 10)}`,
      requestId,
      workspaceId: req.workspaceId,
      taskId: taskDef.taskId,
      provider: "openai",
      model: getOpenAiTextModel(),
      outcome: "failed",
      failureCategory: openAiFail.classification.category,
      usedFallback: true,
      fallbackReasonCategory: failure.category,
      attempts: primaryAttempts + 1,
      durationMs,
      estimatedCostUsd: 0,
      costBasis: "zero_cost",
      createdAt: new Date().toISOString(),
    });

    return {
      ok: false,
      configured: true,
      provider: "google_gemini",
      code: failure.code,
      category: failure.category,
      status: failure.status,
      error: failure.message,
      artistSafeMessage: getArtistSafeAiMessage(failure.category),
      attempts: primaryAttempts + 1,
      durationMs,
      usedFallback: true,
      fallbackReasonCategory: failure.category,
    };
  }

  // 3. No fallback taken (ineligible task, disabled fallback, or non-fallback error category)
  const durationMs = Date.now() - startedAt;
  recordTelemetryEvent({
    id: `aievt_${crypto.randomUUID().slice(0, 10)}`,
    requestId,
    workspaceId: req.workspaceId,
    taskId: taskDef.taskId,
    provider: "google_gemini",
    model: req.primaryModel,
    outcome: "failed",
    failureCategory: failure.category,
    usedFallback: false,
    attempts: primaryAttempts,
    durationMs,
    estimatedCostUsd: 0,
    costBasis: "zero_cost",
    createdAt: new Date().toISOString(),
  });

  return {
    ok: false,
    configured: true,
    provider: "google_gemini",
    code: failure.code,
    category: failure.category,
    status: failure.status,
    error: failure.message,
    artistSafeMessage: getArtistSafeAiMessage(failure.category),
    attempts: primaryAttempts,
    durationMs,
    usedFallback: false,
  };
}

export function getAiProvidersStatusSnapshot(geminiInfo: {
  configured: boolean;
  activeTextModel: string;
  activeReasoningModel: string;
  activeImageModel: string;
}): {
  config: ReturnType<typeof resolveAiGovernanceConfig>;
  providers: AiProviderRuntimeSnapshot[];
  tasks: Array<AiTaskDefinition & { effectiveFallbackAllowed: boolean; effectiveBlockReason?: string }>;
  telemetry: AiExecutionTelemetryEvent[];
  summaryStats: {
    totalEvents: number;
    geminiSuccessCount: number;
    openAiFallbackSuccessCount: number;
    failureCount: number;
    rateLimitCount: number;
  };
} {
  const cfg = resolveAiGovernanceConfig();
  const now = Date.now();

  const buildSnapshot = (
    id: AiProviderId,
    label: string,
    role: "primary" | "optional_fallback",
    configured: boolean,
    enabled: boolean,
    models: AiProviderRuntimeSnapshot["models"]
  ): AiProviderRuntimeSnapshot => {
    const state = getEffectiveCircuitState(id);
    const b = circuitBuckets[id];
    const remainingSec =
      state === "open" && b.cooldownUntilMs && b.cooldownUntilMs > now
        ? Math.ceil((b.cooldownUntilMs - now) / 1000)
        : 0;
    return {
      provider: id,
      label,
      role,
      configured,
      enabled,
      models,
      circuitState: state,
      consecutiveFailures: b.consecutiveFailures,
      cooldownUntil: state === "open" && b.cooldownUntilMs ? new Date(b.cooldownUntilMs).toISOString() : null,
      cooldownRemainingSeconds: remainingSec,
      lastErrorCategory: b.lastErrorCategory,
      lastErrorAt: b.lastErrorAt,
      lastSuccessAt: b.lastSuccessAt,
      lastVerifiedAt: b.lastVerifiedAt,
      lastTestStatus: !configured ? "unconfigured" : b.lastTestStatus,
      lastTestLatencyMs: b.lastTestLatencyMs,
      lastTestMessage: b.lastTestMessage,
      resetAt: b.resetAt,
    };
  };

  const providers: AiProviderRuntimeSnapshot[] = [
    buildSnapshot(
      "google_gemini",
      "Google Gemini (Primary)",
      "primary",
      geminiInfo.configured,
      geminiInfo.configured,
      {
        text: geminiInfo.activeTextModel,
        reasoning: geminiInfo.activeReasoningModel,
        image: geminiInfo.activeImageModel,
      }
    ),
    buildSnapshot(
      "openai",
      "OpenAI (Optional Fallback)",
      "optional_fallback",
      isOpenAiConfigured(),
      cfg.effectiveOpenAiFallbackEnabled,
      {
        text: getOpenAiTextModel(),
      }
    ),
  ];

  const tasks = listAiTasks().map((task) => {
    const check = isTaskAllowedForOpenAiFallback(task, cfg);
    return {
      ...task,
      effectiveFallbackAllowed: check.allowed,
      ...(check.reason ? { effectiveBlockReason: check.reason } : {}),
    };
  });

  const telemetry = getRecentAiTelemetryEvents(50);
  const summaryStats = {
    totalEvents: telemetry.length,
    geminiSuccessCount: telemetry.filter((e) => e.provider === "google_gemini" && e.outcome === "success").length,
    openAiFallbackSuccessCount: telemetry.filter((e) => e.provider === "openai" && e.outcome === "fallback_success").length,
    failureCount: telemetry.filter((e) => e.outcome === "failed").length,
    rateLimitCount: telemetry.filter(
      (e) =>
        e.failureCategory === "request_rate_limit" ||
        e.failureCategory === "token_rate_limit" ||
        e.failureCategory === "daily_or_project_quota" ||
        e.fallbackReasonCategory === "request_rate_limit" ||
        e.fallbackReasonCategory === "token_rate_limit" ||
        e.fallbackReasonCategory === "daily_or_project_quota"
    ).length,
  };

  return {
    config: cfg,
    providers,
    tasks,
    telemetry,
    summaryStats,
  };
}

export function getGeminiHealthCheckSnapshot(geminiConfigured: boolean): {
  aiStatus: "healthy" | "unconfigured" | "error";
  aiLatencyMs: number | null;
} {
  if (!geminiConfigured) {
    return { aiStatus: "unconfigured", aiLatencyMs: null };
  }
  const bucket = circuitBuckets.google_gemini;
  const state = getEffectiveCircuitState("google_gemini");
  const isError = state === "open" || bucket.lastTestStatus === "error";
  return {
    aiStatus: isError ? "error" : "healthy",
    aiLatencyMs: bucket.lastTestLatencyMs,
  };
}

/**
 * Low-cost safe connectivity probe against Gemini & OpenAI metadata endpoints (/models).
 * Consumes zero text/image generation tokens.
 */
export async function testAiProviderConnectivity(target: "all" | AiProviderId = "all"): Promise<{
  google_gemini?: {
    ok: boolean;
    configured: boolean;
    status: number;
    latencyMs: number | null;
    category: string;
    message: string;
  };
  openai?: {
    ok: boolean;
    configured: boolean;
    status: number;
    latencyMs: number | null;
    category: string;
    message: string;
    model: string;
  };
}> {
  const results: any = {};

  if (target === "all" || target === "google_gemini") {
    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (!geminiKey) {
      circuitBuckets.google_gemini.lastTestStatus = "unconfigured";
      circuitBuckets.google_gemini.lastTestLatencyMs = null;
      circuitBuckets.google_gemini.lastTestMessage = "GEMINI_API_KEY is not configured.";
      results.google_gemini = {
        ok: false,
        configured: false,
        status: 503,
        latencyMs: null,
        category: "provider_unconfigured",
        message: "GEMINI_API_KEY is not configured.",
      };
    } else {
      const start = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5_000);
      try {
        const fetchFn = geminiConnectivityFetchOverride || globalThis.fetch;
        const res = await fetchFn(
          "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
          {
            method: "GET",
            headers: {
              "x-goog-api-key": geminiKey,
            },
            signal: controller.signal,
          }
        );
        const latencyMs = Date.now() - start;
        circuitBuckets.google_gemini.lastVerifiedAt = new Date().toISOString();
        circuitBuckets.google_gemini.lastTestLatencyMs = latencyMs;
        if (res.ok) {
          recordProviderSuccess("google_gemini");
          circuitBuckets.google_gemini.lastTestStatus = "healthy";
          circuitBuckets.google_gemini.lastTestMessage = `Gemini API reachable via low-cost metadata check (${latencyMs}ms).`;
          results.google_gemini = {
            ok: true,
            configured: true,
            status: res.status,
            latencyMs,
            category: "healthy",
            message: circuitBuckets.google_gemini.lastTestMessage,
          };
        } else {
          const rawErr = await res.text().catch(() => "");
          const classified = classifyPrimaryGeminiFailure({
            status: res.status,
            message: rawErr,
            headers: res.headers,
          });
          circuitBuckets.google_gemini.lastTestStatus = "error";
          circuitBuckets.google_gemini.lastTestMessage = sanitizeAiDiagnosticString(classified.message, 180);
          results.google_gemini = {
            ok: false,
            configured: true,
            status: classified.status,
            latencyMs,
            category: classified.category,
            message: circuitBuckets.google_gemini.lastTestMessage,
          };
        }
      } catch (err: any) {
        const latencyMs = Date.now() - start;
        const classified = classifyPrimaryGeminiFailure(
          err?.name === "AbortError" ? { code: "PROVIDER_TIMEOUT", status: 504, message: "Timed out" } : err
        );
        circuitBuckets.google_gemini.lastVerifiedAt = new Date().toISOString();
        circuitBuckets.google_gemini.lastTestLatencyMs = latencyMs;
        circuitBuckets.google_gemini.lastTestStatus = "error";
        circuitBuckets.google_gemini.lastTestMessage = sanitizeAiDiagnosticString(classified.message, 180);
        results.google_gemini = {
          ok: false,
          configured: true,
          status: classified.status,
          latencyMs,
          category: classified.category,
          message: circuitBuckets.google_gemini.lastTestMessage,
        };
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (target === "all" || target === "openai") {
    const oRes = await testOpenAiConnectivity();
    circuitBuckets.openai.lastVerifiedAt = new Date().toISOString();
    circuitBuckets.openai.lastTestLatencyMs = oRes.latencyMs;
    circuitBuckets.openai.lastTestStatus = !oRes.configured ? "unconfigured" : oRes.ok ? "healthy" : "error";
    circuitBuckets.openai.lastTestMessage = sanitizeAiDiagnosticString(oRes.message, 180);
    if (oRes.ok) {
      recordProviderSuccess("openai");
    }
    results.openai = oRes;
  }

  return results;
}
