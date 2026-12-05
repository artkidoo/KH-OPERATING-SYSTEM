import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_TEXT_MODEL = "gemini-2.5-flash";

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

/**
 * Returns the configured Gemini model alias for text/reasoning workflows.
 * Controlled centrally via GEMINI_TEXT_MODEL environment variable.
 */
export function getGeminiTextModel(): string {
  const configured = (process.env.GEMINI_TEXT_MODEL || "").trim();
  return configured || DEFAULT_GEMINI_TEXT_MODEL;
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
      httpOptions: { headers: { "Client-Info": "aistudio-build" } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export function isGeminiConfigured(): boolean {
  return Boolean((process.env.GEMINI_API_KEY || "").trim());
}

/**
 * Safe provider configuration summary for internal admin diagnostics.
 * Never returns secrets or raw keys.
 */
export function getGeminiProviderSummary(): {
  configured: boolean;
  activeTextModel: string;
} {
  return {
    configured: isGeminiConfigured(),
    activeTextModel: getGeminiTextModel(),
  };
}

/**
 * Sanitizes generation config to respect model-family constraints
 * (e.g., gemini-4-* rejects temperature/topP/topK overrides).
 */
export function buildSafeGenerationConfig(
  model: string,
  config?: Record<string, any>
): Record<string, any> | undefined {
  if (!config) return undefined;
  const copy: Record<string, any> = { ...config };
  if (model.toLowerCase().startsWith("gemini-4")) {
    delete copy.temperature;
    delete copy.topP;
    delete copy.topK;
  }
  return copy;
}

/**
 * Centralized wrapper for Gemini text/JSON generation across all KeedoHub server modules.
 */
export async function generateGeminiContent(params: {
  contents: any;
  config?: Record<string, any>;
  modelOverride?: string;
}) {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  const model = (params.modelOverride || "").trim() || getGeminiTextModel();
  const safeConfig = buildSafeGenerationConfig(model, params.config);
  return ai.models.generateContent({
    model,
    contents: params.contents,
    ...(safeConfig ? { config: safeConfig } : {}),
  });
}
