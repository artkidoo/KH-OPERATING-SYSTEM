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
  return configured || "gemini-3.1-flash-lite-image";
}

/**
 * Safe provider configuration summary for internal admin diagnostics.
 * Never returns secrets or raw keys.
 */
export function getGeminiProviderSummary(): {
  configured: boolean;
  activeTextModel: string;
  activeImageModel: string;
} {
  return {
    configured: isGeminiConfigured(),
    activeTextModel: getGeminiTextModel(),
    activeImageModel: getGeminiImageModel(),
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

/**
 * Server-side cover artwork draft generation for Admin Art Direction Console.
 * Fails honestly when GEMINI_API_KEY is absent — never simulates images.
 */
export async function generateGeminiCoverArtwork(params: {
  prompt: string;
  aspectRatio?: "1:1" | "4:5" | "16:9" | "9:16";
  modelOverride?: string;
}): Promise<
  | { ok: true; mimeType: string; buffer: Buffer; model: string; textNote?: string }
  | { ok: false; configured: boolean; error: string }
> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      configured: false,
      error:
        "Gemini image generation is unavailable because GEMINI_API_KEY is not configured on the server. Upload artwork directly or configure GEMINI_API_KEY to generate cover proofs.",
    };
  }

  const model = (params.modelOverride || "").trim() || getGeminiImageModel();
  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [{ text: params.prompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: params.aspectRatio || "1:1",
        },
      },
    });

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
      error: textNote
        ? `Gemini responded without image bytes: ${textNote}`
        : "Gemini did not return an image asset for this prompt. Adjust prompt guidance and retry.",
    };
  } catch (err: any) {
    return {
      ok: false,
      configured: true,
      error: err?.message || "Gemini image generation request failed.",
    };
  }
}
