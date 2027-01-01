import { db } from "../db";
import {
  generateGeminiStructuredJson,
  getGeminiProviderSummary,
} from "../ai/geminiClient";
import { estimateTextUsageCostUsd } from "../ai/creativeIntelligenceRegistry";
import type {
  OpportunityDecisionStatus,
  OpportunityScoringRubric,
  ProductIntelligenceDomain,
  ProductOpportunityRecord,
  ProductResearchRecord,
  ProductResearchSourceRef,
  ProductRoadmapItemRecord,
  ResearchEvidenceType,
  RoadmapHorizon,
  RoadmapItemStatus,
} from "../../src/types";

export const PRODUCT_INTELLIGENCE_DOMAINS: Array<{
  id: ProductIntelligenceDomain;
  label: string;
  description: string;
}> = [
  { id: "independent_distribution", label: "Independent Distribution", description: "DSP delivery, metadata quality, release operations" },
  { id: "artist_promotion_marketing", label: "Artist Promotion & Marketing", description: "Campaign workflows, rollouts, social storytelling" },
  { id: "streaming_ecosystems", label: "Streaming Ecosystems", description: "Playlist ecosystems, editorial pitching, retention" },
  { id: "creator_economy", label: "Creator Economy", description: "Short-form media, direct-to-fan creator tooling" },
  { id: "music_monetisation", label: "Music Monetisation", description: "Fan memberships, merchandise, sync, revenue streams" },
  { id: "ai_music_production", label: "AI-Powered Music Production", description: "Assistive creative tooling with artist ownership safeguards" },
  { id: "artist_management", label: "Artist Management", description: "Scheduling, splits, team workflows, career ops" },
  { id: "publishing_and_rights", label: "Publishing & Rights", description: "ISRC/UPC, metadata accuracy, royalty awareness" },
  { id: "fan_engagement", label: "Fan Engagement", description: "Direct fan lists, communities, release participation" },
  { id: "music_discovery", label: "Music Discovery", description: "Editorial curation, emerging artist visibility" },
  { id: "music_education_career", label: "Education & Career Development", description: "Guidance, readiness checklists, skill building" },
  { id: "music_technology", label: "Music Technology", description: "Infrastructure, audio formats, studio interoperability" },
];

export const VALID_PRODUCT_DOMAINS = new Set<ProductIntelligenceDomain>(
  PRODUCT_INTELLIGENCE_DOMAINS.map((d) => d.id)
);

export const VALID_EVIDENCE_TYPES = new Set<ResearchEvidenceType>([
  "verified_research",
  "observed_pattern",
  "hypothesis",
  "ai_suggestion",
]);

export const VALID_DECISION_STATUSES = new Set<OpportunityDecisionStatus>([
  "under_consideration",
  "research_required",
  "approved",
  "rejected",
  "deferred",
  "existing_feature_improvement",
]);

export const VALID_ROADMAP_HORIZONS = new Set<RoadmapHorizon>([
  "immediate",
  "medium_term",
  "long_term",
]);

export const VALID_ROADMAP_STATUSES = new Set<RoadmapItemStatus>([
  "planned",
  "in_progress",
  "on_hold",
  "completed",
  "cancelled",
]);

export const EVIDENCE_TYPE_LABELS: Record<ResearchEvidenceType, string> = {
  verified_research: "Verified Research",
  observed_pattern: "Observed Pattern",
  hypothesis: "Hypothesis",
  ai_suggestion: "AI Suggestion",
};

export const DECISION_STATUS_LABELS: Record<OpportunityDecisionStatus, string> = {
  under_consideration: "Under Consideration",
  research_required: "Research Required",
  approved: "Approved",
  rejected: "Rejected",
  deferred: "Deferred",
  existing_feature_improvement: "Existing Feature Improvement",
};

function clampScore(value: unknown, fallback = 5): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(10, Math.round(n)));
}

export function normalizeOpportunityScoring(
  raw?: Partial<OpportunityScoringRubric> | null
): OpportunityScoringRubric {
  return {
    artistValue: clampScore(raw?.artistValue, 5),
    marketDemand: clampScore(raw?.marketDemand, 5),
    competitiveDifferentiation: clampScore(raw?.competitiveDifferentiation, 5),
    technicalFeasibility: clampScore(raw?.technicalFeasibility, 5),
    implementationCost: clampScore(raw?.implementationCost, 5),
    operationalComplexity: clampScore(raw?.operationalComplexity, 5),
    revenuePotential: clampScore(raw?.revenuePotential, 5),
    visionFit: clampScore(raw?.visionFit, 5),
  };
}

/**
 * Deterministic 0-100 composite strategic priority score across all 8 criteria.
 * Cost and operational complexity are inverted so lower cost/complexity score higher.
 */
export function computeOpportunityWeightedScore(scoring: OpportunityScoringRubric): {
  weightedScore: number;
  rankingReasoning: string;
} {
  const costEfficiency = 11 - scoring.implementationCost;
  const simplicity = 11 - scoring.operationalComplexity;

  const raw =
    scoring.artistValue * 0.22 +
    scoring.marketDemand * 0.16 +
    scoring.competitiveDifferentiation * 0.12 +
    scoring.technicalFeasibility * 0.12 +
    costEfficiency * 0.08 +
    simplicity * 0.08 +
    scoring.revenuePotential * 0.10 +
    scoring.visionFit * 0.12;

  const weightedScore = Math.max(0, Math.min(100, Math.round(raw * 10)));

  const strengths: string[] = [];
  const tradeOffs: string[] = [];

  if (scoring.artistValue >= 8) strengths.push("strong artist value");
  if (scoring.marketDemand >= 8) strengths.push("high demand signal");
  if (scoring.competitiveDifferentiation >= 8) strengths.push("clear differentiation");
  if (scoring.technicalFeasibility >= 8) strengths.push("high feasibility");
  if (scoring.visionFit >= 8) strengths.push("tight vision alignment");
  if (scoring.revenuePotential >= 8) strengths.push("meaningful revenue potential");

  if (scoring.implementationCost >= 7) tradeOffs.push("higher build cost");
  if (scoring.operationalComplexity >= 7) tradeOffs.push("elevated operational complexity");
  if (scoring.technicalFeasibility <= 4) tradeOffs.push("technical uncertainty");
  if (scoring.marketDemand <= 4) tradeOffs.push("unproven demand");

  const strengthLine = strengths.length ? `Strengths: ${strengths.join(", ")}.` : "Balanced profile across criteria.";
  const tradeOffLine = tradeOffs.length ? ` Trade-offs: ${tradeOffs.join(", ")}.` : "";

  return {
    weightedScore,
    rankingReasoning: `Composite ${weightedScore}/100. ${strengthLine}${tradeOffLine}`,
  };
}

export function sanitizeResearchSources(raw: unknown): ProductResearchSourceRef[] {
  if (!Array.isArray(raw)) return [];
  const out: ProductResearchSourceRef[] = [];
  for (const item of raw.slice(0, 12)) {
    const title = String((item as any)?.title || "").trim().slice(0, 220);
    if (!title) continue;
    const rawUrl = String((item as any)?.url || "").trim().slice(0, 600);
    let safeUrl: string | undefined;
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          safeUrl = parsed.toString();
        }
      } catch {
        safeUrl = undefined;
      }
    }
    out.push({
      title,
      url: safeUrl,
      publisher: String((item as any)?.publisher || "").trim().slice(0, 140) || undefined,
      publishedDate: String((item as any)?.publishedDate || "").trim().slice(0, 40) || undefined,
      notes: String((item as any)?.notes || "").trim().slice(0, 400) || undefined,
    });
  }
  return out;
}

export interface ProductIntelligenceSummary {
  totalResearchRecords: number;
  verifiedResearchCount: number;
  observedPatternCount: number;
  hypothesisCount: number;
  aiSuggestionCount: number;
  totalOpportunities: number;
  opportunitiesByDecision: Record<OpportunityDecisionStatus, number>;
  roadmapCount: number;
  roadmapByHorizon: Record<RoadmapHorizon, number>;
  prefersExistingImprovementsCount: number;
  providerSummary: ReturnType<typeof getGeminiProviderSummary>;
  externalResearchCapability: {
    liveWebSearchConfigured: false;
    status: "manual_sources_plus_optional_ai_synthesis";
    note: string;
  };
}

export function buildProductIntelligenceSummary(): ProductIntelligenceSummary {
  const research = db.getProductResearchRecords();
  const opportunities = db.getProductOpportunities();
  const roadmap = db.getProductRoadmapItems();

  const byDecision: Record<OpportunityDecisionStatus, number> = {
    under_consideration: 0,
    research_required: 0,
    approved: 0,
    rejected: 0,
    deferred: 0,
    existing_feature_improvement: 0,
  };
  for (const opp of opportunities) {
    if (opp.decisionStatus in byDecision) byDecision[opp.decisionStatus] += 1;
  }

  const byHorizon: Record<RoadmapHorizon, number> = {
    immediate: 0,
    medium_term: 0,
    long_term: 0,
  };
  for (const item of roadmap) {
    if (item.horizon in byHorizon) byHorizon[item.horizon] += 1;
  }

  return {
    totalResearchRecords: research.length,
    verifiedResearchCount: research.filter((r) => r.evidenceType === "verified_research").length,
    observedPatternCount: research.filter((r) => r.evidenceType === "observed_pattern").length,
    hypothesisCount: research.filter((r) => r.evidenceType === "hypothesis").length,
    aiSuggestionCount: research.filter((r) => r.evidenceType === "ai_suggestion").length,
    totalOpportunities: opportunities.length,
    opportunitiesByDecision: byDecision,
    roadmapCount: roadmap.length,
    roadmapByHorizon: byHorizon,
    prefersExistingImprovementsCount: opportunities.filter((o) => o.prefersExistingImprovement).length,
    providerSummary: getGeminiProviderSummary(),
    externalResearchCapability: {
      liveWebSearchConfigured: false,
      status: "manual_sources_plus_optional_ai_synthesis",
      note: "Log verified human-cited sources directly. Optional server-side Gemini synthesis produces labeled AI suggestions and never invents citations or live market metrics.",
    },
  };
}

export interface ProductIntelligenceAiSynthesisOutput {
  problemStatement: string;
  targetAudience: string;
  existingSolutions: string;
  limitationsOfExisting: string;
  proposedSolution: string;
  existingFeatureTarget: string;
  prefersExistingImprovement: boolean;
  technicalImplications: string;
  financialImplications: string;
  caveat: string;
  suggestedScoring: OpportunityScoringRubric;
}

const SYNTHESIS_SCHEMA = {
  type: "object",
  properties: {
    problemStatement: { type: "string" },
    targetAudience: { type: "string" },
    existingSolutions: { type: "string" },
    limitationsOfExisting: { type: "string" },
    proposedSolution: { type: "string" },
    existingFeatureTarget: { type: "string" },
    prefersExistingImprovement: { type: "boolean" },
    technicalImplications: { type: "string" },
    financialImplications: { type: "string" },
    caveat: { type: "string" },
    suggestedScoring: {
      type: "object",
      properties: {
        artistValue: { type: "number" },
        marketDemand: { type: "number" },
        competitiveDifferentiation: { type: "number" },
        technicalFeasibility: { type: "number" },
        implementationCost: { type: "number" },
        operationalComplexity: { type: "number" },
        revenuePotential: { type: "number" },
        visionFit: { type: "number" },
      },
      required: [
        "artistValue",
        "marketDemand",
        "competitiveDifferentiation",
        "technicalFeasibility",
        "implementationCost",
        "operationalComplexity",
        "revenuePotential",
        "visionFit",
      ],
    },
  },
  required: [
    "problemStatement",
    "targetAudience",
    "existingSolutions",
    "limitationsOfExisting",
    "proposedSolution",
    "prefersExistingImprovement",
    "technicalImplications",
    "financialImplications",
    "caveat",
    "suggestedScoring",
  ],
};

export type SynthesisRunnerFn = typeof generateGeminiStructuredJson<ProductIntelligenceAiSynthesisOutput>;
let synthesisRunnerOverride: SynthesisRunnerFn | null = null;

export function setProductSynthesisRunnerForTesting(fn: SynthesisRunnerFn | null): void {
  synthesisRunnerOverride = fn;
}

/**
 * Generates an explicitly labeled AI suggestion draft grounded ONLY in the human-provided
 * prompt and linked KeedoHub research records. Never invents URLs, statistics, or citations.
 */
export async function synthesizeOpportunityDraftWithAi(params: {
  domain: ProductIntelligenceDomain;
  question: string;
  linkedResearch: ProductResearchRecord[];
}) {
  const runner = synthesisRunnerOverride || generateGeminiStructuredJson<ProductIntelligenceAiSynthesisOutput>;

  const researchContext =
    params.linkedResearch.length > 0
      ? params.linkedResearch
          .map(
            (r, idx) =>
              `[${idx + 1}] (${EVIDENCE_TYPE_LABELS[r.evidenceType]}) ${r.title}: ${r.summary} | Sources: ${
                r.sources.length > 0 ? r.sources.map((s) => s.title).join(", ") : "none cited"
              }`
          )
          .join("\n")
      : "No linked human-verified research records were provided yet.";

  const systemInstruction = [
    "You are KeedoHub's internal Product Strategy assistant.",
    "KeedoHub is an Artist Career Operating Platform with 5 member destinations: Home, Creative Dept, My Work, Documents, Membership.",
    "Existing systems include Artist DNA, Creative Identity, Releases & Release Campaign Kits, Artist Presence Studio (My Plan, Creative Lab, My Content, Publishing Desk), Lyrics Studio, KH Sessions, Work Desk, Library, Billing, and Admin HQ.",
    "Prefer improving existing systems before proposing new standalone modules.",
    "CRITICAL HONESTY RULE: NEVER fabricate market statistics, percentages, user quotes, competitor pricing, or URLs. If evidence is missing, explicitly state in caveat that human research verification is required.",
  ].join(" ");

  const input = [
    `Domain: ${params.domain}`,
    `Strategic Question: ${params.question}`,
    "Internal Evidence Context:",
    researchContext,
    "Return a structured opportunity draft strictly marked as needing human review.",
  ].join("\n\n");

  const result = await runner({
    taskId: "product_intelligence_synthesis",
    systemInstruction,
    input,
    schema: SYNTHESIS_SCHEMA,
    useReasoningModel: true,
    timeoutMs: 30_000,
    maxRetries: 1,
  });

  if (result.ok === false) {
    const failed = result as {
      ok: false;
      configured: boolean;
      code: "PROVIDER_UNCONFIGURED" | import("../ai/geminiClient").ClassifiedGeminiErrorCode;
      error: string;
      status: number;
      attempts: number;
    };
    return {
      ok: false as const,
      configured: failed.configured,
      code: failed.code,
      status: failed.status,
      error: failed.error,
      attempts: failed.attempts,
      estimatedCostUsd: 0,
    };
  }

  const normalizedScoring = normalizeOpportunityScoring(result.data.suggestedScoring);
  const { weightedScore, rankingReasoning } = computeOpportunityWeightedScore(normalizedScoring);
  const estimatedCostUsd = estimateTextUsageCostUsd(
    result.estimatedInputTokens,
    result.estimatedOutputTokens
  );

  return {
    ok: true as const,
    model: result.model,
    provider: (result as any).provider || "google_gemini",
    usedFallback: Boolean((result as any).usedFallback),
    attempts: result.attempts,
    estimatedCostUsd,
    evidenceType: "ai_suggestion" as const,
    externalResearchStatus: "live_search_unavailable" as const,
    draft: {
      ...result.data,
      scoring: normalizedScoring,
      weightedScore,
      rankingReasoning,
    },
  };
}

export function getResearchLinksSnapshot(ids: string[]): ProductResearchRecord[] {
  const seen = new Set<string>();
  const list: ProductResearchRecord[] = [];
  for (const id of ids.slice(0, 20)) {
    const clean = String(id || "").trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    const rec = db.getProductResearchRecordById(clean);
    if (rec) list.push(rec);
  }
  return list;
}

export function sortOpportunitiesByScore(list: ProductOpportunityRecord[]): ProductOpportunityRecord[] {
  return [...list].sort((a, b) => b.weightedScore - a.weightedScore || b.updatedAt.localeCompare(a.updatedAt));
}

export function groupRoadmapByHorizon(items: ProductRoadmapItemRecord[]) {
  return {
    immediate: items.filter((i) => i.horizon === "immediate"),
    medium_term: items.filter((i) => i.horizon === "medium_term"),
    long_term: items.filter((i) => i.horizon === "long_term"),
  };
}
