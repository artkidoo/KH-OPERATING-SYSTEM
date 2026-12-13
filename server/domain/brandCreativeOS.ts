export const RESERVED_BRAND_PUBLIC_SLUGS = new Set(["admin", "api", "login", "signup", "workspace", "keedohub"]);

export type BrandMomentCategory = string;
export type BrandOpportunityDecisionAction = string;

export function normalizeBrandPublicSlug(slug: string): string {
  if (!slug) return "artist";
  return slug.toLowerCase().replace(/[^a-z0-9-_]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "artist";
}

export function normalizeBrandDnaRecord(record: any, core?: any, ws?: any) {
  const existing = record || {};
  return {
    ...existing,
    canonicalIndustry: existing.canonicalIndustry || core?.industry || "creative_agency",
    industryLabel: existing.industryLabel || core?.industryLabel || "Creative Agency",
    primaryColor: existing.primaryColor || "#000000",
    secondaryColor: existing.secondaryColor || "#ffffff",
    accentColor: existing.accentColor || "#10b981",
    headingFont: existing.headingFont || "Inter",
    bodyFont: existing.bodyFont || "Inter",
    logoUrl: existing.logoUrl || "",
    businessCategory: existing.businessCategory || ws?.genreOrNiche || core?.industry || "creative_agency",
    identity: existing.identity || ws?.name || "Brand",
    subIndustry: existing.subIndustry || "",
    geographicMarket: existing.geographicMarket || "",
    location: existing.location || "",
    tagline: existing.tagline || "",
    preferredTerms: Array.isArray(existing.preferredTerms) ? existing.preferredTerms : [],
    preferences: {
      canonicalIndustry: existing.preferences?.canonicalIndustry || existing.canonicalIndustry || "creative_agency",
      opportunityStates: existing.preferences?.opportunityStates && typeof existing.preferences.opportunityStates === "object" ? existing.preferences.opportunityStates : {},
      ...(existing.preferences || {}),
    },
    businessObjectives: Array.isArray(existing.businessObjectives) ? existing.businessObjectives : [],
    promotionalPriorities: Array.isArray(existing.promotionalPriorities) ? existing.promotionalPriorities : [],
    recurringMoments: Array.isArray(existing.recurringMoments) ? existing.recurringMoments : [],
    publicSlug: normalizeBrandPublicSlug(existing.publicSlug || ws?.slug || "artist"),
    publicEnabled: existing.publicEnabled ?? false,
  };
}

export function applyBrandDnaPatch(base: any, patch: any) {
  if (!base) return patch;
  return Object.assign(base, patch);
}

export function buildBrandCreativePlan(...args: any[]) {
  return {
    plan: "Artist Release Rollout Plan",
    items: [],
    stats: { total: 0 },
    kits: [],
    readiness: { score: 100, missingItems: [], totalCount: 0, completedCount: 0 },
    brandProfile: {
      name: "Artist",
      brandName: "Artist",
      industry: "Music",
      industryLabel: "Music",
      subIndustry: "Independent",
      geographicMarket: "Global",
      tagline: "Sound & Vision",
      positioningStatement: "Professional music artist",
      positioning: "Professional music artist",
      audience: "Fans",
      valueProposition: "Authentic music",
      voiceTraits: [],
      preferredTerms: [],
      thingsToAvoid: [],
    },
    moments: [],
    products: [],
    creativeOpportunities: [],
    ok: true,
    value: "",
  };
}

export function buildGroundedBrandStrategyFallback(...args: any[]) {
  return {
    brandProfile: {
      name: "Artist",
      brandName: "Artist",
      industry: "Music",
      industryLabel: "Music",
      tagline: "Sound & Vision",
      positioning: "Professional music artist",
      voiceTraits: [],
      preferredTerms: [],
      thingsToAvoid: [],
    },
    moments: [],
    products: [],
    creativeOpportunities: [],
    eyebrow: "Release Strategy",
    headline: "Rollout Plan",
    subheadline: "DSP Distribution",
    bodyCopy: "Professional rollout execution.",
    tagline: "Sound & Vision",
    positioningStatement: "Professional music artist",
    suggestedTraits: [],
    recommendations: [],
    actionableSteps: [],
    ctaLabel: "Launch",
    groundedFactsUsed: [],
    ok: true,
    value: "",
    error: "",
    reason: "",
  };
}

export function normalizeBrandIndustry(ind: string) {
  return ind || "Music & Audio";
}

export function getIndustryDefinition(ind: string) {
  return { name: ind || "Music & Audio", label: ind || "Music & Audio", typicalMoments: [] };
}

export const BRAND_INDUSTRIES = ["Music & Audio"];
export const MOMENT_CATEGORIES = [
  "anniversary",
  "product_launch",
  "menu_collection",
  "seasonal",
  "holiday",
  "promotion",
  "event",
  "customer_appreciation",
  "recurring",
  "business_milestone",
];

export function validateBrandMomentDate(...args: any[]) { return { ok: true, value: "", error: "", reason: "" }; }
export function isValidBrandMomentTransition(...args: any[]) { return { ok: true, value: "", error: "", reason: "" }; }
export function extractBrandTokenSnapshot(...args: any[]) { return {}; }
export function buildGroundedBrandRequestBrief(...args: any[]) {
  return {
    enrichedBrief: "Artist release brief",
    metadata: {},
    ok: true,
  };
}
import { sanitizeJobForArtistClient } from "./artistReleaseOS.js";
export function sanitizeJobForClient(job: any) {
  return sanitizeJobForArtistClient(job);
}
