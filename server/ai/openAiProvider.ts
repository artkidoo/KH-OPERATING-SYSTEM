export const DEFAULT_OPENAI_TEXT_MODEL = "gpt-4.1-mini";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_OPENAI_TIMEOUT_MS = 25_000;

export type OpenAiFailureCategory =
  | "request_rate_limit"
  | "token_rate_limit"
  | "daily_or_project_quota"
  | "billing_or_credit_exhausted"
  | "provider_auth_failed"
  | "invalid_request"
  | "safety_refusal"
  | "provider_timeout"
  | "provider_unavailable"
  | "invalid_output"
  | "provider_unconfigured"
  | "provider_error";

export interface OpenAiErrorClassification {
  category: OpenAiFailureCategory;
  code:
    | "PROVIDER_UNCONFIGURED"
    | "QUOTA_EXCEEDED"
    | "BILLING_EXHAUSTED"
    | "PROVIDER_AUTH_FAILED"
    | "INVALID_REQUEST"
    | "SAFETY_REFUSAL"
    | "PROVIDER_TIMEOUT"
    | "PROVIDER_UNAVAILABLE"
    | "INVALID_OUTPUT"
    | "PROVIDER_ERROR";
  status: number;
  retryable: boolean;
  retryAfterMs?: number;
  resetAt?: string;
  message: string;
}

export type OpenAiFetchFn = typeof fetch;

let openAiFetchOverride: OpenAiFetchFn | null = null;

export function setOpenAiFetchForTesting(fn: OpenAiFetchFn | null): void {
  openAiFetchOverride = fn;
}

function getOpenAiFetch(): OpenAiFetchFn {
  return openAiFetchOverride || globalThis.fetch;
}

export function getOpenAiTextModel(): string {
  const configured = (process.env.OPENAI_TEXT_MODEL || "").trim();
  return configured || DEFAULT_OPENAI_TEXT_MODEL;
}

export function isOpenAiConfigured(): boolean {
  return Boolean((process.env.OPENAI_API_KEY || "").trim());
}

export function getOpenAiBaseUrl(): string {
  const raw = (process.env.OPENAI_BASE_URL || "").trim();
  if (!raw) return DEFAULT_OPENAI_BASE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:") {
      return parsed.toString().replace(/\/$/, "");
    }
  } catch {
    // Fall back to canonical endpoint
  }
  return DEFAULT_OPENAI_BASE_URL;
}

export function getOpenAiTimeoutMs(overrideMs?: number): number {
  const raw = Number(overrideMs ?? process.env.OPENAI_TIMEOUT_MS ?? DEFAULT_OPENAI_TIMEOUT_MS);
  if (!Number.isFinite(raw)) return DEFAULT_OPENAI_TIMEOUT_MS;
  return Math.max(1_000, Math.min(45_000, Math.floor(raw)));
}

/**
 * Strips potential API keys, bearer tokens, emails, and verbose stack fragments
 * before returning error strings or storing diagnostics.
 */
export function sanitizeAiDiagnosticString(raw: unknown, maxLen = 220): string {
  let text = String(raw ?? "").replace(/[\r\n]+/g, " ").trim();
  if (!text) return "";
  text = text
    .replace(/sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{12,}/g, "[REDACTED_KEY]")
    .replace(/AIza[0-9A-Za-z\-_]{16,}/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._\-+/=]{10,}/gi, "Bearer [REDACTED]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]");
  return text.slice(0, maxLen);
}

/**
 * Recursively normalizes GenAI uppercase schema types ("OBJECT", "STRING", "ARRAY")
 * into standard lowercase JSON Schema so both strict/descriptive validation and OpenAI
 * prompt guidance share one canonical structure.
 */
export function normalizeJsonSchemaForOpenAi(schema: Record<string, any>): Record<string, any> {
  if (!schema || typeof schema !== "object") return { type: "object" };
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === "type" && typeof value === "string") {
      out.type = value.toLowerCase();
    } else if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
      const nextProps: Record<string, any> = {};
      for (const [propKey, propSchema] of Object.entries(value)) {
        nextProps[propKey] =
          propSchema && typeof propSchema === "object"
            ? normalizeJsonSchemaForOpenAi(propSchema as Record<string, any>)
            : propSchema;
      }
      out.properties = nextProps;
    } else if (key === "items" && value && typeof value === "object") {
      out.items = normalizeJsonSchemaForOpenAi(value as Record<string, any>);
    } else if (Array.isArray(value)) {
      out[key] = value.map((item) =>
        item && typeof item === "object" && !Array.isArray(item)
          ? normalizeJsonSchemaForOpenAi(item as Record<string, any>)
          : item
      );
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Validates parsed structured JSON against a normalized schema before accepting output.
 * Ensures malformed or incomplete AI responses are rejected instead of corrupting workflows.
 */
export function validateStructuredJsonAgainstSchema(
  data: unknown,
  rawSchema?: Record<string, any>
): { ok: true } | { ok: false; reason: string } {
  if (data === null || data === undefined) {
    return { ok: false, reason: "Structured output was empty." };
  }
  if (!rawSchema || typeof rawSchema !== "object") {
    return typeof data === "object" ? { ok: true } : { ok: false, reason: "Expected JSON object output." };
  }
  const schema = normalizeJsonSchemaForOpenAi(rawSchema);
  const expectedType = String(schema.type || "").toLowerCase();

  if (expectedType === "object" || (!expectedType && schema.properties)) {
    if (typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, reason: "Expected JSON object at root." };
    }
    const obj = data as Record<string, any>;
    const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
    for (const reqKey of required) {
      if (!(reqKey in obj) || obj[reqKey] === undefined || obj[reqKey] === null) {
        return { ok: false, reason: `Missing required structured field: ${reqKey}` };
      }
      if (typeof obj[reqKey] === "string" && obj[reqKey].trim().length === 0) {
        return { ok: false, reason: `Required structured field '${reqKey}' was empty.` };
      }
    }
    if (schema.properties && typeof schema.properties === "object") {
      for (const [propKey, propSchema] of Object.entries(schema.properties)) {
        if (!(propKey in obj) || obj[propKey] === undefined || obj[propKey] === null) continue;
        const propType = String((propSchema as any)?.type || "").toLowerCase();
        if (propType === "array" && !Array.isArray(obj[propKey])) {
          return { ok: false, reason: `Field '${propKey}' must be an array.` };
        }
        if (propType === "string" && typeof obj[propKey] !== "string") {
          return { ok: false, reason: `Field '${propKey}' must be a string.` };
        }
        if ((propType === "number" || propType === "integer") && typeof obj[propKey] !== "number") {
          return { ok: false, reason: `Field '${propKey}' must be numeric.` };
        }
        if (propType === "boolean" && typeof obj[propKey] !== "boolean") {
          return { ok: false, reason: `Field '${propKey}' must be a boolean.` };
        }
        if (propType === "object" && (typeof obj[propKey] !== "object" || Array.isArray(obj[propKey]))) {
          return { ok: false, reason: `Field '${propKey}' must be an object.` };
        }
      }
    }
    return { ok: true };
  }

  if (expectedType === "array") {
    return Array.isArray(data) ? { ok: true } : { ok: false, reason: "Expected JSON array output." };
  }

  return { ok: true };
}

export function parseRetryAfterHeader(headers?: Headers | Record<string, string | undefined> | null): {
  retryAfterMs?: number;
  resetAt?: string;
} {
  if (!headers) return {};
  const getHeader = (name: string): string | undefined => {
    if (typeof (headers as Headers).get === "function") {
      return (headers as Headers).get(name) || undefined;
    }
    const rec = headers as Record<string, string | undefined>;
    return rec[name] ?? rec[name.toLowerCase()];
  };

  const retryAfter = getHeader("retry-after");
  if (retryAfter) {
    const secs = Number(retryAfter.trim());
    if (Number.isFinite(secs) && secs >= 0) {
      const clampedMs = Math.min(300_000, Math.round(secs * 1000));
      return {
        retryAfterMs: clampedMs,
        resetAt: new Date(Date.now() + clampedMs).toISOString(),
      };
    }
    const parsedDate = Date.parse(retryAfter);
    if (Number.isFinite(parsedDate)) {
      const delta = Math.max(0, Math.min(300_000, parsedDate - Date.now()));
      return {
        retryAfterMs: delta,
        resetAt: new Date(parsedDate).toISOString(),
      };
    }
  }

  const resetReq = getHeader("x-ratelimit-reset-requests") || getHeader("x-ratelimit-reset-tokens");
  if (resetReq) {
    const m = resetReq.trim().match(/^(\d+(?:\.\d+)?)(ms|s|m)?$/i);
    if (m) {
      const val = Number(m[1]);
      const unit = (m[2] || "s").toLowerCase();
      const mult = unit === "ms" ? 1 : unit === "m" ? 60_000 : 1000;
      const ms = Math.min(300_000, Math.round(val * mult));
      return {
        retryAfterMs: ms,
        resetAt: new Date(Date.now() + ms).toISOString(),
      };
    }
  }

  return {};
}

export function classifyOpenAiError(params: {
  status?: number;
  errorCode?: string;
  errorType?: string;
  message?: string;
  headers?: Headers | Record<string, string | undefined> | null;
  isTimeout?: boolean;
}): OpenAiErrorClassification {
  const status = Number(params.status || 0);
  const errCode = String(params.errorCode || "").toLowerCase();
  const errType = String(params.errorType || "").toLowerCase();
  const msg = String(params.message || "");
  const lower = msg.toLowerCase();
  const retryTiming = parseRetryAfterHeader(params.headers);

  if (params.isTimeout || status === 504 || lower.includes("timed out") || lower.includes("abort")) {
    return {
      category: "provider_timeout",
      code: "PROVIDER_TIMEOUT",
      status: 504,
      retryable: true,
      message: "Backup AI provider timed out before returning a response.",
    };
  }

  if (status === 401 || status === 403 || errCode === "invalid_api_key" || lower.includes("incorrect api key")) {
    return {
      category: "provider_auth_failed",
      code: "PROVIDER_AUTH_FAILED",
      status: 503,
      retryable: false,
      message: "Backup AI provider authentication failed. Verify OPENAI_API_KEY.",
    };
  }

  if (
    errCode === "insufficient_quota" ||
    errType === "insufficient_quota" ||
    lower.includes("exceeded your current quota") ||
    lower.includes("billing") ||
    lower.includes("credit balance")
  ) {
    return {
      category: "billing_or_credit_exhausted",
      code: "BILLING_EXHAUSTED",
      status: 429,
      retryable: false,
      ...retryTiming,
      message: "Backup AI provider billing quota or credits are exhausted.",
    };
  }

  if (status === 429 || errCode === "rate_limit_exceeded" || errType === "rate_limit_error") {
    const isDaily = lower.includes("requests per day") || lower.includes("rpd") || lower.includes("daily");
    const isTpm = lower.includes("tokens per min") || lower.includes("tpm");
    return {
      category: isDaily
        ? "daily_or_project_quota"
        : isTpm
        ? "token_rate_limit"
        : "request_rate_limit",
      code: "QUOTA_EXCEEDED",
      status: 429,
      retryable: false,
      ...retryTiming,
      message: "Backup AI provider rate limit reached.",
    };
  }

  if (
    errCode === "content_policy_violation" ||
    errType === "content_policy_violation" ||
    lower.includes("safety") ||
    lower.includes("refusal")
  ) {
    return {
      category: "safety_refusal",
      code: "SAFETY_REFUSAL",
      status: 422,
      retryable: false,
      message: "Request was declined by AI content safety filters.",
    };
  }

  if (status === 400 || status === 404 || status === 422) {
    return {
      category: "invalid_request",
      code: "INVALID_REQUEST",
      status,
      retryable: false,
      message: sanitizeAiDiagnosticString(msg, 160) || "Backup AI provider rejected the request parameters.",
    };
  }

  if (status >= 500 || status === 0 || lower.includes("fetch failed") || lower.includes("network")) {
    return {
      category: "provider_unavailable",
      code: "PROVIDER_UNAVAILABLE",
      status: 503,
      retryable: true,
      ...retryTiming,
      message: "Backup AI provider is temporarily unavailable.",
    };
  }

  return {
    category: "provider_error",
    code: "PROVIDER_ERROR",
    status: 502,
    retryable: false,
    message: sanitizeAiDiagnosticString(msg, 160) || "Backup AI provider request failed.",
  };
}

export function estimateOpenAiCostUsd(model: string, inputTokens: number, outputTokens: number): {
  estimatedCostUsd: number | null;
  pricingNote: string;
} {
  if (inputTokens <= 0 && outputTokens <= 0) {
    return {
      estimatedCostUsd: null,
      pricingNote: "Provider did not return token usage counts; cost unmeasured.",
    };
  }
  const normalized = model.toLowerCase();
  // Conservative indicative reference rates (non-authoritative estimates only)
  const [inPer1M, outPer1M] = normalized.includes("mini") || normalized.includes("nano")
    ? [0.4, 1.6]
    : [2.0, 8.0];
  const usd = Number(((inputTokens / 1_000_000) * inPer1M + (outputTokens / 1_000_000) * outPer1M).toFixed(6));
  return {
    estimatedCostUsd: usd,
    pricingNote: "Estimated from provider-reported token usage using approximate reference pricing.",
  };
}

export async function generateOpenAiTextOrJson(params: {
  systemInstruction?: string;
  userContent: string;
  expectJson: boolean;
  schema?: Record<string, any>;
  maxOutputTokens?: number;
  timeoutMs?: number;
  modelOverride?: string;
}): Promise<
  | {
      ok: true;
      text: string;
      parsedJson?: any;
      model: string;
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number | null;
      pricingNote: string;
    }
  | {
      ok: false;
      classification: OpenAiErrorClassification;
    }
> {
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      classification: {
        category: "provider_unconfigured",
        code: "PROVIDER_UNCONFIGURED",
        status: 503,
        retryable: false,
        message: "OPENAI_API_KEY is not configured on the server.",
      },
    };
  }

  const model = (params.modelOverride || "").trim() || getOpenAiTextModel();
  const timeoutMs = getOpenAiTimeoutMs(params.timeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const normalizedSchema = params.schema ? normalizeJsonSchemaForOpenAi(params.schema) : undefined;
  const messages: Array<{ role: "system" | "user"; content: string }> = [];

  const systemParts: string[] = [];
  if (params.systemInstruction && params.systemInstruction.trim()) {
    systemParts.push(params.systemInstruction.trim());
  }
  if (params.expectJson) {
    systemParts.push("Return ONLY valid JSON matching the requested keys and types. Do not wrap in markdown fences.");
    if (normalizedSchema) {
      systemParts.push(`Expected JSON schema:\n${JSON.stringify(normalizedSchema)}`);
    }
  }
  if (systemParts.length > 0) {
    messages.push({ role: "system", content: systemParts.join("\n\n") });
  }
  messages.push({ role: "user", content: params.userContent });

  const body: Record<string, any> = {
    model,
    messages,
    max_tokens: Math.max(128, Math.min(4096, Number(params.maxOutputTokens || 1600))),
    temperature: params.expectJson ? 0.2 : 0.6,
  };
  if (params.expectJson) {
    body.response_format = { type: "json_object" };
  }

  try {
    const fetchFn = getOpenAiFetch();
    const res = await fetchFn(`${getOpenAiBaseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawBody = await res.text();
    let json: any = null;
    try {
      json = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      const errObj = json?.error || {};
      return {
        ok: false,
        classification: classifyOpenAiError({
          status: res.status,
          errorCode: errObj.code,
          errorType: errObj.type,
          message: errObj.message || rawBody,
          headers: res.headers,
        }),
      };
    }

    const choice = json?.choices?.[0];
    if (choice?.message?.refusal || choice?.finish_reason === "content_filter") {
      return {
        ok: false,
        classification: {
          category: "safety_refusal",
          code: "SAFETY_REFUSAL",
          status: 422,
          retryable: false,
          message: "Backup AI provider declined output due to safety policy.",
        },
      };
    }

    const rawText = String(choice?.message?.content || "").trim();
    if (!rawText) {
      return {
        ok: false,
        classification: {
          category: "invalid_output",
          code: "INVALID_OUTPUT",
          status: 502,
          retryable: false,
          message: "Backup AI provider returned an empty response.",
        },
      };
    }

    let parsedJson: any;
    if (params.expectJson) {
      const cleaned = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      try {
        parsedJson = JSON.parse(cleaned);
      } catch {
        return {
          ok: false,
          classification: {
            category: "invalid_output",
            code: "INVALID_OUTPUT",
            status: 502,
            retryable: false,
            message: "Backup AI provider returned malformed JSON output.",
          },
        };
      }

      if (normalizedSchema) {
        const check = validateStructuredJsonAgainstSchema(parsedJson, normalizedSchema);
        if (check.ok === false) {
          return {
            ok: false,
            classification: {
              category: "invalid_output",
              code: "INVALID_OUTPUT",
              status: 502,
              retryable: false,
              message: `Backup AI provider output failed schema validation: ${check.reason}`,
            },
          };
        }
      }
    }

    const inputTokens = Math.max(0, Number(json?.usage?.prompt_tokens || 0));
    const outputTokens = Math.max(0, Number(json?.usage?.completion_tokens || 0));
    const costInfo = estimateOpenAiCostUsd(model, inputTokens, outputTokens);

    return {
      ok: true,
      text: params.expectJson ? JSON.stringify(parsedJson) : rawText,
      parsedJson,
      model: String(json?.model || model),
      inputTokens,
      outputTokens,
      estimatedCostUsd: costInfo.estimatedCostUsd,
      pricingNote: costInfo.pricingNote,
    };
  } catch (err: any) {
    const isAbort = err?.name === "AbortError" || err?.code === "ABORT_ERR";
    return {
      ok: false,
      classification: classifyOpenAiError({
        status: Number(err?.status || 0),
        message: err?.message || "OpenAI request error",
        isTimeout: isAbort,
      }),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Safe low-cost connectivity check (GET /v1/models — zero text generation tokens).
 */
export async function testOpenAiConnectivity(): Promise<{
  ok: boolean;
  configured: boolean;
  status: number;
  latencyMs: number | null;
  category: string;
  message: string;
  model: string;
}> {
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  const model = getOpenAiTextModel();
  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      status: 503,
      latencyMs: null,
      category: "provider_unconfigured",
      message: "OPENAI_API_KEY is not configured.",
      model,
    };
  }

  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const fetchFn = getOpenAiFetch();
    const res = await fetchFn(`${getOpenAiBaseUrl()}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - start;
    if (res.ok) {
      return {
        ok: true,
        configured: true,
        status: res.status,
        latencyMs,
        category: "healthy",
        message: `OpenAI API reachable via low-cost metadata check (${latencyMs}ms).`,
        model,
      };
    }
    const raw = await res.text().catch(() => "");
    const classified = classifyOpenAiError({
      status: res.status,
      message: raw,
      headers: res.headers,
    });
    return {
      ok: false,
      configured: true,
      status: classified.status,
      latencyMs,
      category: classified.category,
      message: classified.message,
      model,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - start;
    const isAbort = err?.name === "AbortError" || err?.code === "ABORT_ERR";
    const classified = classifyOpenAiError({
      status: 0,
      message: err?.message,
      isTimeout: isAbort,
    });
    return {
      ok: false,
      configured: true,
      status: classified.status,
      latencyMs,
      category: classified.category,
      message: classified.message,
      model,
    };
  } finally {
    clearTimeout(timer);
  }
}
