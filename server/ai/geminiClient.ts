import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_TEXT_MODEL = "gemini-helium";
export const DEFAULT_GEMINI_REASONING_MODEL = "gemini-4-neon";
export const DEFAULT_GEMINI_IMAGE_MODEL = "gemini-3.1-flash-lite-image";

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 2;

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

/**
 * Returns the configured Gemini model alias for text/creative workflows.
 * Controlled centrally via GEMINI_TEXT_MODEL environment variable.
 */
export function getGeminiTextModel(): string {
  const configured = (process.env.GEMINI_TEXT_MODEL || "").trim();
  return configured || DEFAULT_GEMINI_TEXT_MODEL;
}

/**
 * Returns the configured Gemini model alias for deep multi-step reasoning workflows.
 * Controlled centrally via GEMINI_REASONING_MODEL environment variable.
 */
export function getGeminiReasoningModel(): string {
  const configured = (process.env.GEMINI_REASONING_MODEL || "").trim();
  return configured || DEFAULT_GEMINI_REASONING_MODEL;
}

/**
 * Returns the shared server-side GoogleGenAI client instance.
 * Never exposes API keys to clients or browsers.
 */
export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    cachedClient = null;
    cachedApiKey = undefined;
    return null;
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "Client-Info": "aistudio-build",
          "User-Agent": "aistudio-build",
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export function isGeminiConfigured(): boolean {
  return Boolean((process.env.GEMINI_API_KEY || "").trim());
}

export function getGeminiImageModel(): string {
  const configured = (process.env.GEMINI_IMAGE_MODEL || "").trim();
  return configured || DEFAULT_GEMINI_IMAGE_MODEL;
}

/**
 * Safe provider configuration summary for internal admin diagnostics.
 * Never returns secrets or raw keys.
 */
export function getGeminiProviderSummary(): {
  configured: boolean;
  activeTextModel: string;
  activeReasoningModel: string;
  activeImageModel: string;
} {
  return {
    configured: isGeminiConfigured(),
    activeTextModel: getGeminiTextModel(),
    activeReasoningModel: getGeminiReasoningModel(),
    activeImageModel: getGeminiImageModel(),
  };
}

/**
 * Sanitizes generation config to respect model-family constraints
 * (e.g., gemini-4-* and gemini-helium* reject temperature/topP/topK overrides).
 */
export function buildSafeGenerationConfig(
  model: string,
  config?: Record<string, any>
): Record<string, any> | undefined {
  if (!config) return undefined;
  const copy: Record<string, any> = { ...config };
  const normalized = model.toLowerCase();
  if (normalized.startsWith("gemini-4") || normalized.startsWith("gemini-helium")) {
    delete copy.temperature;
    delete copy.topP;
    delete copy.top_p;
    delete copy.topK;
    delete copy.top_k;
  }
  return copy;
}

function extractHttpStatus(err: unknown): number | undefined {
  const e = err as any;
  const raw = e?.status ?? e?.statusCode ?? e?.response?.status ?? e?.code;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 100 && num <= 599 ? num : undefined;
}

export type ClassifiedGeminiErrorCode =
  | "QUOTA_EXCEEDED"
  | "MODEL_UNAVAILABLE"
  | "PROVIDER_AUTH_FAILED"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_ERROR"
  | "INVALID_OUTPUT";

export function classifyGeminiError(err: unknown): {
  code: ClassifiedGeminiErrorCode;
  status: number;
  retryable: boolean;
  message: string;
} {
  const e = err as any;
  const codeRaw = String(e?.code || "").toUpperCase();
  const status = extractHttpStatus(err);
  const msg = String(e?.message || "");
  const lower = msg.toLowerCase();

  if (
    status === 429 ||
    codeRaw === "QUOTA_EXCEEDED" ||
    codeRaw === "RESOURCE_EXHAUSTED" ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota exceeded") ||
    lower.includes("rate limit") ||
    /\b429\b/.test(lower)
  ) {
    return {
      code: "QUOTA_EXCEEDED",
      status: 429,
      retryable: false,
      message:
        "Gemini API quota exceeded (429). Template Brain and manual uploads remain fully operational; zero AI cost was charged.",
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
      code: "MODEL_UNAVAILABLE",
      status: 503,
      retryable: false,
      message:
        "Configured Gemini model is unavailable on this API tier (404). No fallback paid model was auto-switched.",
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
      code: "PROVIDER_AUTH_FAILED",
      status: 503,
      retryable: false,
      message: "Gemini provider authentication failed. Verify GEMINI_API_KEY configuration.",
    };
  }

  if (codeRaw === "PROVIDER_TIMEOUT" || status === 504 || lower.includes("timed out") || lower.includes("timeout")) {
    return {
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
    lower.includes("temporarily unavailable") ||
    lower.includes("service unavailable") ||
    lower.includes("fetch failed")
  ) {
    return {
      code: "PROVIDER_UNAVAILABLE",
      status: 503,
      retryable: true,
      message: msg || "Gemini provider is temporarily unavailable. Template Brain remains operational.",
    };
  }

  return {
    code: "PROVIDER_ERROR",
    status: status && status >= 400 && status < 600 ? status : 502,
    retryable: false,
    message: msg || "AI provider request failed.",
  };
}

export function isRetryableProviderError(err: unknown): boolean {
  const e = err as any;
  const code = String(e?.code || "").toUpperCase();
  if (code === "CANCELLED" || code === "ABORT_ERR" || code === "INVALID_INPUT") {
    return false;
  }
  const status = extractHttpStatus(err);
  if (status !== undefined) {
    if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422 || status === 429) {
      return false;
    }
  }
  return classifyGeminiError(err).retryable;
}

/**
 * Executes an async AI provider call with bounded timeout and exponential backoff
 * on transient upstream errors (5xx / network resets).
 * Never retries 4xx client/auth/quota (429) errors.
 */
export async function executeWithTimeoutAndRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options?: {
    timeoutMs?: number;
    maxRetries?: number;
    baseDelayMs?: number;
  }
): Promise<{ result: T; attempts: number }> {
  const timeoutMs = Math.max(50, Number(options?.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS));
  const maxRetries = Math.max(0, Math.min(4, Number(options?.maxRetries ?? DEFAULT_MAX_RETRIES)));
  const baseDelayMs = Math.max(10, Number(options?.baseDelayMs ?? 300));

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    let timer: NodeJS.Timeout | undefined;
    try {
      const result = await Promise.race([
        operation(attempt),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(
              Object.assign(new Error(`AI provider request timed out after ${timeoutMs}ms`), {
                code: "PROVIDER_TIMEOUT",
                status: 504,
              })
            );
          }, timeoutMs);
        }),
      ]);
      if (timer) clearTimeout(timer);
      return { result, attempts: attempt };
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastError = err;
      const canRetry = attempt <= maxRetries && isRetryableProviderError(err);
      if (!canRetry) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 50);
      const waitMs = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}

/**
 * Centralized wrapper for Gemini text/JSON generation across all KeedoHub server modules.
 */
export async function generateGeminiContent(params: {
  contents: any;
  config?: Record<string, any>;
  modelOverride?: string;
  timeoutMs?: number;
  maxRetries?: number;
}) {
  const ai = getGeminiClient();
  if (!ai) {
    throw Object.assign(new Error("GEMINI_API_KEY is not configured"), {
      code: "PROVIDER_UNCONFIGURED",
      status: 503,
    });
  }
  const model = (params.modelOverride || "").trim() || getGeminiTextModel();
  const safeConfig = buildSafeGenerationConfig(model, params.config);
  const { result } = await executeWithTimeoutAndRetry(
    () =>
      ai.models.generateContent({
        model,
        contents: params.contents,
        ...(safeConfig ? { config: safeConfig } : {}),
      }),
    {
      timeoutMs: params.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
      maxRetries: params.maxRetries ?? 1,
    }
  );
  return result;
}

/**
 * Structured JSON generation using the Gemini Interactions API (store: false).
 * Fails honestly when GEMINI_API_KEY is absent — never simulates outputs.
 */
export async function generateGeminiStructuredJson<T = Record<string, any>>(params: {
  systemInstruction: string;
  input: string;
  schema: Record<string, any>;
  modelOverride?: string;
  useReasoningModel?: boolean;
  timeoutMs?: number;
  maxRetries?: number;
}): Promise<
  | {
      ok: true;
      data: T;
      model: string;
      attempts: number;
      estimatedInputTokens: number;
      estimatedOutputTokens: number;
    }
  | {
      ok: false;
      configured: boolean;
      code: "PROVIDER_UNCONFIGURED" | ClassifiedGeminiErrorCode;
      error: string;
      status: number;
      attempts: number;
    }
> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      configured: false,
      code: "PROVIDER_UNCONFIGURED",
      error:
        "AI generation is unavailable because GEMINI_API_KEY is not configured on the server.",
      status: 503,
      attempts: 0,
    };
  }

  const model =
    (params.modelOverride || "").trim() ||
    (params.useReasoningModel ? getGeminiReasoningModel() : getGeminiTextModel());

  let attemptsUsed = 1;
  try {
    const exec = await executeWithTimeoutAndRetry(
      async (attempt) => {
        attemptsUsed = attempt;
        return ai.interactions.create({
          model,
          store: false,
          system_instruction: params.systemInstruction,
          input: params.input,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: params.schema,
          },
        });
      },
      {
        timeoutMs: params.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
        maxRetries: params.maxRetries ?? 1,
      }
    );

    const interaction = exec.result as any;
    const rawText = String(interaction?.output_text || "").trim();
    if (!rawText) {
      return {
        ok: false,
        configured: true,
        code: "INVALID_OUTPUT",
        error: "AI provider returned an empty response.",
        status: 502,
        attempts: exec.attempts,
      };
    }

    const parsed = JSON.parse(rawText) as T;
    const estimatedInputTokens = Math.max(
      1,
      Math.ceil((params.systemInstruction.length + params.input.length) / 4)
    );
    const estimatedOutputTokens = Math.max(1, Math.ceil(rawText.length / 4));

    return {
      ok: true,
      data: parsed,
      model,
      attempts: exec.attempts,
      estimatedInputTokens,
      estimatedOutputTokens,
    };
  } catch (err: any) {
    if (err instanceof SyntaxError) {
      return {
        ok: false,
        configured: true,
        code: "INVALID_OUTPUT",
        error: "AI provider returned malformed structured output.",
        status: 502,
        attempts: attemptsUsed,
      };
    }
    const classified = classifyGeminiError(err);
    return {
      ok: false,
      configured: true,
      code: classified.code,
      error: classified.message,
      status: classified.status,
      attempts: attemptsUsed,
    };
  }
}

/**
 * Server-side cover artwork draft generation for Admin Art Direction Console & AI Studio.
 * Fails honestly when GEMINI_API_KEY is absent or quota/model fails — never switches to paid models automatically.
 */
export async function generateGeminiCoverArtwork(params: {
  prompt: string;
  aspectRatio?: "1:1" | "4:5" | "16:9" | "9:16";
  modelOverride?: string;
  timeoutMs?: number;
}): Promise<
  | { ok: true; mimeType: string; buffer: Buffer; model: string; textNote?: string }
  | {
      ok: false;
      configured: boolean;
      code: "PROVIDER_UNCONFIGURED" | ClassifiedGeminiErrorCode;
      status: number;
      error: string;
    }
> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      configured: false,
      code: "PROVIDER_UNCONFIGURED",
      status: 503,
      error:
        "Gemini image generation is unavailable because GEMINI_API_KEY is not configured on the server. Template Brain and manual uploads remain active.",
    };
  }

  const model = (params.modelOverride || "").trim() || getGeminiImageModel();
  try {
    const exec = await executeWithTimeoutAndRetry(
      () =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [{ text: params.prompt }],
          },
          config: {
            imageConfig: {
              aspectRatio: params.aspectRatio || "1:1",
            },
          },
        }),
      {
        timeoutMs: params.timeoutMs ?? 45_000,
        maxRetries: 1,
      }
    );

    const response = exec.result as any;
    const parts = response.candidates?.[0]?.content?.parts ?? [];
    let textNote: string | undefined;
    for (const part of parts) {
      if ((part as any).thought) continue;
      if (part.inlineData?.data) {
        const mimeType = part.inlineData.mimeType || "image/png";
        const buffer = Buffer.from(part.inlineData.data, "base64");
        if (buffer.length > 0) {
          return { ok: true, mimeType, buffer, model, textNote };
        }
      } else if (part.text) {
        textNote = [textNote, part.text].filter(Boolean).join(" ").trim();
      }
    }

    return {
      ok: false,
      configured: true,
      code: "INVALID_OUTPUT",
      status: 502,
      error: textNote
        ? `Gemini responded without image bytes: ${textNote}`
        : "Gemini did not return an image asset for this prompt. Adjust prompt guidance or use Template Brain.",
    };
  } catch (err: any) {
    const classified = classifyGeminiError(err);
    return {
      ok: false,
      configured: true,
      code: classified.code,
      status: classified.status,
      error: classified.message,
    };
  }
}
