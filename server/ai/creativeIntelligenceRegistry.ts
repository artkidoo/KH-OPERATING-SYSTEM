import { getGeminiProviderSummary } from "./geminiClient";
import { getOpenAiTextModel, isOpenAiConfigured } from "./openAiProvider";
import { resolveAiGovernanceConfig } from "./aiOrchestrator";

export type CanonicalDestinationId =
  | "home"
  | "creative-department"
  | "my-work"
  | "artist-dna"
  | "membership";

export type CreativeProductStatus = "active_milestone_1" | "foundation_ready" | "planned";

export type CreativeProductTier = "free" | "pro" | "premier";

export interface CreativeIntelligenceProductMeta {
  id: string;
  order: number;
  name: string;
  shortLabel: string;
  summary: string;
  destination: CanonicalDestinationId;
  destinationLabel: string;
  hostSurface: string;
  status: CreativeProductStatus;
  minimumTier: CreativeProductTier;
  requiresExplicitCreditConfirmation: boolean;
  estimatedTextBriefCostUsd: number;
  estimatedImageConceptCostUsd: number;
  supportedModalities: Array<"text" | "structured_json" | "image" | "audio" | "video">;
  approvalGateRequired: boolean;
}

export interface CreativeIntelligenceProviderCapability {
  id: string;
  label: string;
  role: "primary" | "roadmap";
  configured: boolean;
  models: {
    text?: string;
    reasoning?: string;
    image?: string;
  };
  modalities: {
    text: "available" | "unconfigured" | "roadmap";
    structuredJson: "available" | "unconfigured" | "roadmap";
    image: "available" | "unconfigured" | "roadmap";
    audioAnalysis: "roadmap";
    videoGeneration: "roadmap";
  };
  notes: string;
}

/**
 * Ten canonical Creative Intelligence products mapped strictly inside KeedoHub's
 * 5 existing member destinations (Home, Creative, My Work, Artist DNA, Member).
 * Never introduces a 6th top-level sidebar destination.
 */
export const CREATIVE_INTELLIGENCE_PRODUCTS: CreativeIntelligenceProductMeta[] = [
  {
    id: "music_cover_art_brain",
    order: 1,
    name: "Music Cover Art Brain",
    shortLabel: "Cover Art Brain",
    summary:
      "Art-directed 3-concept cover briefs grounded in Artist DNA plus controlled, likeness-consented raster concept proofs stored privately in R2.",
    destination: "creative-department",
    destinationLabel: "Creative Dept",
    hostSurface: "Creative Dept → Content Studio → Cover Art Brain",
    status: "active_milestone_1",
    minimumTier: "free",
    requiresExplicitCreditConfirmation: true,
    estimatedTextBriefCostUsd: 0.002,
    estimatedImageConceptCostUsd: 0.04,
    supportedModalities: ["text", "structured_json", "image"],
    approvalGateRequired: true,
  },
  {
    id: "artist_content_promo_studio",
    order: 2,
    name: "Artist Content & Promo Studio",
    shortLabel: "Content & Promo",
    summary:
      "On-brand rollout templates, caption vaults, and release promo drafts connected to active releases.",
    destination: "creative-department",
    destinationLabel: "Creative Dept",
    hostSurface: "Creative Dept → Content Studio",
    status: "foundation_ready",
    minimumTier: "free",
    requiresExplicitCreditConfirmation: false,
    estimatedTextBriefCostUsd: 0.002,
    estimatedImageConceptCostUsd: 0.04,
    supportedModalities: ["text", "structured_json", "image"],
    approvalGateRequired: true,
  },
  {
    id: "music_motion_studio",
    order: 3,
    name: "Music Motion Studio",
    shortLabel: "Motion Studio",
    summary:
      "Canvas loops, teaser reels, and visualizer motion storyboards paired with DSP vertical format specs.",
    destination: "creative-department",
    destinationLabel: "Creative Dept",
    hostSurface: "Creative Dept → Release Launch Room",
    status: "planned",
    minimumTier: "pro",
    requiresExplicitCreditConfirmation: true,
    estimatedTextBriefCostUsd: 0.003,
    estimatedImageConceptCostUsd: 0.08,
    supportedModalities: ["text", "structured_json", "video"],
    approvalGateRequired: true,
  },
  {
    id: "artist_audio_intelligence",
    order: 4,
    name: "Artist Audio Intelligence",
    shortLabel: "Audio Intelligence",
    summary:
      "Technical loudness/headroom critique and sonic positioning briefs based on master audio metadata.",
    destination: "creative-department",
    destinationLabel: "Creative Dept",
    hostSurface: "Creative Dept → Release Launch Room",
    status: "foundation_ready",
    minimumTier: "pro",
    requiresExplicitCreditConfirmation: false,
    estimatedTextBriefCostUsd: 0.002,
    estimatedImageConceptCostUsd: 0,
    supportedModalities: ["text", "structured_json", "audio"],
    approvalGateRequired: true,
  },
  {
    id: "kh_sessions",
    order: 5,
    name: "KH Sessions",
    shortLabel: "KH Sessions",
    summary:
      "Editorial 2D cartoon-style artist interview treatments, episode scripts, and visual shotlists.",
    destination: "creative-department",
    destinationLabel: "Creative Dept",
    hostSurface: "Creative Dept → Opportunities & Editorial",
    status: "planned",
    minimumTier: "pro",
    requiresExplicitCreditConfirmation: true,
    estimatedTextBriefCostUsd: 0.004,
    estimatedImageConceptCostUsd: 0.06,
    supportedModalities: ["text", "structured_json", "image", "video"],
    approvalGateRequired: true,
  },
  {
    id: "artist_career_intelligence",
    order: 6,
    name: "Artist Career Intelligence",
    shortLabel: "Career Intelligence",
    summary:
      "Personalized release cadence guidance, milestone sequencing, and honest growth diagnostics grounded in workspace records.",
    destination: "home",
    destinationLabel: "Home",
    hostSurface: "Home → Career Journey",
    status: "foundation_ready",
    minimumTier: "free",
    requiresExplicitCreditConfirmation: false,
    estimatedTextBriefCostUsd: 0.002,
    estimatedImageConceptCostUsd: 0,
    supportedModalities: ["text", "structured_json"],
    approvalGateRequired: false,
  },
  {
    id: "ai_epk_builder",
    order: 7,
    name: "AI EPK Builder",
    shortLabel: "EPK Builder",
    summary:
      "Fact-grounded press bios, short/long editorial copy, and release press kit drafts with zero fabricated accolades.",
    destination: "creative-department",
    destinationLabel: "Creative",
    hostSurface: "Creative → Documents → Artist Identity EPKs",
    status: "foundation_ready",
    minimumTier: "free",
    requiresExplicitCreditConfirmation: false,
    estimatedTextBriefCostUsd: 0.002,
    estimatedImageConceptCostUsd: 0,
    supportedModalities: ["text", "structured_json"],
    approvalGateRequired: true,
  },
  {
    id: "artist_merchandise_studio",
    order: 8,
    name: "Artist Merchandise Studio",
    shortLabel: "Merch Studio",
    summary:
      "Capsule apparel concepts, graphic colorway direction, and print-ready production briefs aligned to release eras.",
    destination: "my-work",
    destinationLabel: "My Work",
    hostSurface: "My Work → Requests & Library",
    status: "planned",
    minimumTier: "pro",
    requiresExplicitCreditConfirmation: true,
    estimatedTextBriefCostUsd: 0.003,
    estimatedImageConceptCostUsd: 0.05,
    supportedModalities: ["text", "structured_json", "image"],
    approvalGateRequired: true,
  },
  {
    id: "lyric_visual_studio",
    order: 9,
    name: "Lyric & Visual Studio",
    shortLabel: "Lyric & Visual",
    summary:
      "Lyric card typographic treatments, cadence cues, and visual motif pairings derived from artist-supplied lyrics.",
    destination: "creative-department",
    destinationLabel: "Creative Dept",
    hostSurface: "Creative Dept → Content Studio",
    status: "foundation_ready",
    minimumTier: "free",
    requiresExplicitCreditConfirmation: false,
    estimatedTextBriefCostUsd: 0.002,
    estimatedImageConceptCostUsd: 0.04,
    supportedModalities: ["text", "structured_json", "image"],
    approvalGateRequired: true,
  },
  {
    id: "artist_photoshoot_director",
    order: 10,
    name: "Artist Photoshoot Director",
    shortLabel: "Photoshoot Director",
    summary:
      "Lighting diagrams, wardrobe notes, lens focal lengths, and shotlists prepared for real photographers and studio shoots.",
    destination: "my-work",
    destinationLabel: "My Work",
    hostSurface: "My Work → Projects & Briefs",
    status: "planned",
    minimumTier: "premier",
    requiresExplicitCreditConfirmation: false,
    estimatedTextBriefCostUsd: 0.003,
    estimatedImageConceptCostUsd: 0.04,
    supportedModalities: ["text", "structured_json", "image"],
    approvalGateRequired: true,
  },
];

export interface IntelligenceQuotaPolicy {
  tier: CreativeProductTier;
  monthlyBriefLimit: number;
  monthlyImageConceptLimit: number;
  dailyImageConceptThrottle: number;
  allowLikenessReference: boolean;
}

export const INTELLIGENCE_QUOTA_POLICIES: Record<CreativeProductTier, IntelligenceQuotaPolicy> = {
  free: {
    tier: "free",
    monthlyBriefLimit: 6,
    monthlyImageConceptLimit: 2,
    dailyImageConceptThrottle: 2,
    allowLikenessReference: true,
  },
  pro: {
    tier: "pro",
    monthlyBriefLimit: 40,
    monthlyImageConceptLimit: 20,
    dailyImageConceptThrottle: 8,
    allowLikenessReference: true,
  },
  premier: {
    tier: "premier",
    monthlyBriefLimit: 120,
    monthlyImageConceptLimit: 60,
    dailyImageConceptThrottle: 20,
    allowLikenessReference: true,
  },
};

export function resolveIntelligenceQuotaPolicy(tier?: string | null): IntelligenceQuotaPolicy {
  if (tier === "premier") return INTELLIGENCE_QUOTA_POLICIES.premier;
  if (tier === "pro") return INTELLIGENCE_QUOTA_POLICIES.pro;
  return INTELLIGENCE_QUOTA_POLICIES.free;
}

export function getCreativeIntelligenceProviderCapabilities(): CreativeIntelligenceProviderCapability[] {
  const gemini = getGeminiProviderSummary();
  const openAiConfigured = isOpenAiConfigured();
  const gov = resolveAiGovernanceConfig();
  return [
    {
      id: "google_gemini",
      label: "Google Gemini (Primary Server-Side)",
      role: "primary",
      configured: gemini.configured,
      models: {
        text: gemini.activeTextModel,
        reasoning: gemini.activeReasoningModel,
        image: gemini.activeImageModel,
      },
      modalities: {
        text: gemini.configured ? "available" : "unconfigured",
        structuredJson: gemini.configured ? "available" : "unconfigured",
        image: gemini.configured ? "available" : "unconfigured",
        audioAnalysis: "roadmap",
        videoGeneration: "roadmap",
      },
      notes: gemini.configured
        ? "Server-side AI provider is active. Text, structured art-direction briefs, and controlled raster concept generation are enabled with explicit credit confirmation."
        : "AI generation is currently paused on this server. Endpoints report unavailable honestly without fabricating AI outputs.",
    },
    {
      id: "openai_fallback",
      label: "OpenAI (Optional Text/JSON Fallback)",
      role: "roadmap",
      configured: openAiConfigured,
      models: {
        text: getOpenAiTextModel(),
      },
      modalities: {
        text: openAiConfigured && gov.effectiveOpenAiFallbackEnabled ? "available" : "unconfigured",
        structuredJson: openAiConfigured && gov.effectiveOpenAiFallbackEnabled ? "available" : "unconfigured",
        image: "roadmap",
        audioAnalysis: "roadmap",
        videoGeneration: "roadmap",
      },
      notes: !openAiConfigured
        ? "Optional fallback is unconfigured (OPENAI_API_KEY unset). Primary remains Google Gemini."
        : gov.effectiveOpenAiFallbackEnabled
        ? "Optional fallback is enabled for eligible text and structured-JSON tasks only when Gemini is unavailable or rate-limited."
        : "Optional fallback key is configured but disabled by Admin HQ governance.",
    },
  ];
}

export function estimateTextUsageCostUsd(inputTokens: number, outputTokens: number): number {
  const inCost = (Math.max(0, inputTokens) / 1_000_000) * 0.3;
  const outCost = (Math.max(0, outputTokens) / 1_000_000) * 1.25;
  return Number((inCost + outCost).toFixed(6));
}
