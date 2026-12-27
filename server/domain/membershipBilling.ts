import type { IdentityType, ProductionPlanConfigRecord } from "../db";
import type { BillingCurrency, PaymentProviderId } from "../billing/paymentProviders";

export type MembershipTier = "free" | "pro" | "premier";
export type CanonicalPlanCode =
  | "artist_free"
  | "artist_pro"
  | "artist_premier"
  | "brand_free"
  | "brand_pro";
export type FutureExpansionPlanCode = "team" | "agency" | "label" | "enterprise";
export type AnyPlanCode = CanonicalPlanCode | FutureExpansionPlanCode;

export type ReleaseActivationTierKey = "single" | "two_track" | "ep" | "album";

export interface ReleaseActivationPricingTier {
  key: ReleaseActivationTierKey;
  label: string;
  trackRangeLabel: string;
  priceUSD: number;
  priceNGN: number;
  isFromPrice?: boolean;
  summary: string;
  deliverables: string[];
  excludesNote: string;
}

export interface ReleaseActivationOverride {
  priceUSD?: number;
  priceNGN?: number;
}

export type ReleaseActivationPricingOverrides = Partial<
  Record<ReleaseActivationTierKey, ReleaseActivationOverride>
>;

export type SubscriptionStatus =
  | "inactive"
  | "pending"
  | "active"
  | "past_due"
  | "grace_period"
  | "cancelled"
  | "expired"
  | "suspended"
  | "refunded";

export type BillingInterval = "monthly" | "annual";

export type EntitlementCapability =
  | "ai_tools"
  | "ai_brain_advanced"
  | "release_builder"
  | "release_packages"
  | "motion_builder"
  | "epk_pro"
  | "bulk_export"
  | "brand_documents_advanced"
  | "brand_kits"
  | "sharing_advanced"
  | "multi_collaborator"
  | "priority_production"
  | "expanded_capacity"
  | "premier_studio_collections"
  | "growth_intelligence_advanced"
  | "fan_crm_segments_export"
  | "unlimited_playlist_submissions"
  | "utm_campaign_analytics";

export interface PlanPricingSpec {
  monthlyUSD: number;
  annualUSD: number;
  monthlyNGN: number;
  annualNGN: number;
}

export interface CatalogPlanDefinition {
  plan: AnyPlanCode;
  identityType: IdentityType | "shared";
  tier: "free" | "pro" | "premier" | "expansion";
  availability: "active" | "legacy" | "coming_soon";
  purchasable: boolean;
  name: string;
  label: string;
  tagline: string;
  audienceDescription: string;
  pricing: PlanPricingSpec;
  storageMB: number;
  generations: number;
  exports: number;
  productionRequests: number;
  revisions: number;
  contentStudioMonthlyLimit: number;
  capabilities: EntitlementCapability[];
  features: string[];
  studioServicesNote: string;
  downgradePolicy: string;
}

export interface SubscriptionOverrideRecord {
  tier: MembershipTier;
  planCode: CanonicalPlanCode;
  reason: string;
  grantedByUserId: string;
  grantedByEmail: string;
  grantedAt: string;
  expiresAt?: string;
}

export interface CanonicalSubscriptionRecord {
  id: string;
  workspaceId: string;
  userId: string;
  identityType: IdentityType;
  planCode: CanonicalPlanCode;
  tier: MembershipTier;
  status: SubscriptionStatus;
  provider?: PaymentProviderId | "manual" | "legacy_migration";
  billingInterval?: BillingInterval;
  currency?: BillingCurrency;
  amount?: number;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  gracePeriodEndsAt?: string;
  cancelAtPeriodEnd?: boolean;
  cancelledAt?: string;
  cancellationReason?: string;
  providerCustomerId?: string;
  providerSubscriptionCode?: string;
  providerPlanCode?: string;
  providerEmailToken?: string;
  autoRenew?: boolean;
  recurringStatus?:
    | "active"
    | "pending_authorization"
    | "non_renewing"
    | "cancelled"
    | "disabled"
    | "fixed_term";
  nextPaymentDate?: string;
  renewalMode?: "auto_renew" | "fixed_period";
  lastVerifiedTransactionId?: string;
  paymentMode?: "live" | "test";
  isTestEntitlement?: boolean;
  manualOverride?: SubscriptionOverrideRecord | null;
  createdAt: string;
  updatedAt: string;
}

export interface EvaluatedEntitlementState {
  workspaceId: string;
  identityType: IdentityType;
  freePlanCode: CanonicalPlanCode;
  proPlanCode: CanonicalPlanCode;
  premierPlanCode?: CanonicalPlanCode;
  effectivePlanCode: CanonicalPlanCode;
  effectiveTier: MembershipTier;
  subscriptionStatus: SubscriptionStatus;
  hasPaidEntitlement: boolean;
  inGracePeriod: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: string;
  gracePeriodEndsAt?: string;
  paymentMode?: "live" | "test";
  isTestEntitlement?: boolean;
  autoRenew?: boolean;
  recurringStatus?:
    | "active"
    | "pending_authorization"
    | "non_renewing"
    | "cancelled"
    | "disabled"
    | "fixed_term";
  renewalMode?: "auto_renew" | "fixed_period";
  nextPaymentDate?: string;
  capabilities: EntitlementCapability[];
  limits: {
    storageMB: number;
    storageBytes: number;
    generations: number;
    exports: number;
    productionRequests: number;
    revisions: number;
    contentStudioMonthlyLimit: number;
  };
  entitlementReason: string;
  renewalSummary: string;
  nextStatusIfExpired?: SubscriptionStatus;
}

export const DEFAULT_RELEASE_ACTIVATION_TIERS: ReleaseActivationPricingTier[] = [
  {
    key: "single",
    label: "Single Release Kit",
    trackRangeLabel: "1 track",
    priceUSD: 10,
    priceNGN: 15000,
    summary: "Unlock full-resolution campaign assets, 10-post Promo Pack, and rollout copy for one single.",
    deliverables: [
      "30-day release rollout structure & milestone sequence",
      "Full-resolution square & portrait campaign deliverables",
      "10-post Promo Pack visual suite tailored to your cover art",
      "Platform-ready caption pack & hashtag copy deck",
      "Release readiness & metadata checklist inside Releases",
    ],
    excludesNote: "Covers KeedoHub campaign kit activation only. DSP audio distribution is managed separately via your distributor.",
  },
  {
    key: "two_track",
    label: "Two-Track Release Kit",
    trackRangeLabel: "2 tracks",
    priceUSD: 15,
    priceNGN: 22500,
    summary: "Expanded rollout kit covering both A-side and B-side focus moments with dual-track spotlights.",
    deliverables: [
      "30-day dual-track rollout sequence & spotlight schedule",
      "Full-resolution campaign visuals across both tracks",
      "10-post Promo Pack styled from your approved release artwork",
      "Lead & focus-track caption packs + announcement copy",
      "Release readiness & metadata checklist inside Releases",
    ],
    excludesNote: "Covers KeedoHub campaign kit activation only. DSP audio distribution is managed separately via your distributor.",
  },
  {
    key: "ep",
    label: "EP Release Kit",
    trackRangeLabel: "3–6 tracks",
    priceUSD: 20,
    priceNGN: 30000,
    summary: "Multi-track EP launch campaign covering tracklist storytelling, teaser waves, and post-drop momentum.",
    deliverables: [
      "30-day EP rollout calendar with focus-track cadence",
      "Full-resolution EP campaign kit & tracklist spotlight assets",
      "10-post Promo Pack adapted for multi-track EP storytelling",
      "EP announcement copy deck, press angle & platform captions",
      "Release readiness & metadata checklist inside Releases",
    ],
    excludesNote: "Covers KeedoHub campaign kit activation only. DSP audio distribution is managed separately via your distributor.",
  },
  {
    key: "album",
    label: "Album Release Kit",
    trackRangeLabel: "7+ tracks",
    priceUSD: 30,
    priceNGN: 45000,
    isFromPrice: true,
    summary: "Full-length album era activation kit built for lead singles, tracklist reveals, and sustained post-release push.",
    deliverables: [
      "Extended album era rollout framework & launch milestones",
      "Full-resolution album campaign kit & tracklist visual frames",
      "10-post Promo Pack styled around your album cover identity",
      "Album narrative captions, listening-party & rollout copy",
      "Release readiness & metadata checklist inside Releases",
    ],
    excludesNote: "Starting at $30 for standard album kits. Bespoke Studio commissions are quoted separately. DSP audio distribution is not included.",
  },
];

export function buildReleaseActivationCatalog(
  overrides?: ReleaseActivationPricingOverrides
): ReleaseActivationPricingTier[] {
  return DEFAULT_RELEASE_ACTIVATION_TIERS.map((tier) => {
    const ov = overrides?.[tier.key];
    return {
      ...tier,
      priceUSD:
        typeof ov?.priceUSD === "number" && Number.isFinite(ov.priceUSD) && ov.priceUSD > 0
          ? Number(ov.priceUSD)
          : tier.priceUSD,
      priceNGN:
        typeof ov?.priceNGN === "number" && Number.isFinite(ov.priceNGN) && ov.priceNGN > 0
          ? Math.round(ov.priceNGN)
          : tier.priceNGN,
    };
  });
}

export function sanitizeReleaseActivationPricing(
  incoming: unknown,
  existing?: ReleaseActivationPricingOverrides
): ReleaseActivationPricingOverrides {
  const out: ReleaseActivationPricingOverrides = { ...(existing || {}) };
  if (!incoming || typeof incoming !== "object") return out;
  const raw = incoming as Record<string, unknown>;
  for (const tier of DEFAULT_RELEASE_ACTIVATION_TIERS) {
    const entry = raw[tier.key];
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const next: ReleaseActivationOverride = { ...(out[tier.key] || {}) };
    if (typeof e.priceUSD === "number" && Number.isFinite(e.priceUSD) && e.priceUSD > 0) {
      next.priceUSD = Math.round(e.priceUSD * 100) / 100;
    }
    if (typeof e.priceNGN === "number" && Number.isFinite(e.priceNGN) && e.priceNGN > 0) {
      next.priceNGN = Math.round(e.priceNGN);
    }
    out[tier.key] = next;
  }
  return out;
}

export function inferReleaseActivationTier(release: {
  releaseType?: string;
  tracks?: Array<unknown>;
  trackCount?: number;
}): ReleaseActivationTierKey {
  const typeNorm = String(release.releaseType || "").trim().toLowerCase();
  const tracksLen = Array.isArray(release.tracks)
    ? release.tracks.length
    : Number(release.trackCount || 0);

  if (typeNorm.includes("album") || typeNorm.includes("lp") || tracksLen >= 7) {
    return "album";
  }
  if (typeNorm.includes("ep") || typeNorm.includes("mixtape") || (tracksLen >= 3 && tracksLen <= 6)) {
    return "ep";
  }
  if (
    typeNorm.includes("two") ||
    typeNorm.includes("2-track") ||
    typeNorm.includes("2 track") ||
    typeNorm.includes("maxi") ||
    tracksLen === 2
  ) {
    return "two_track";
  }
  return "single";
}

export function getReleaseActivationPrice(
  tier: ReleaseActivationPricingTier,
  currency: BillingCurrency
): number {
  return currency === "NGN" ? tier.priceNGN : tier.priceUSD;
}

export function getMemberReleaseActivationDiscountPercent(
  membershipTier?: MembershipTier | string | null
): number {
  if (membershipTier === "premier") return 50;
  if (membershipTier === "pro") return 25;
  return 0;
}

export function getReleaseActivationPriceForTier(
  tier: ReleaseActivationPricingTier,
  currency: BillingCurrency,
  membershipTier?: MembershipTier | string | null
): {
  listAmount: number;
  discountPercent: number;
  amount: number;
} {
  const listAmount = getReleaseActivationPrice(tier, currency);
  const discountPercent = getMemberReleaseActivationDiscountPercent(membershipTier);
  if (discountPercent <= 0) {
    return { listAmount, discountPercent: 0, amount: listAmount };
  }
  const factor = (100 - discountPercent) / 100;
  const amount =
    currency === "NGN"
      ? Math.round(listAmount * factor)
      : Math.round(listAmount * factor * 100) / 100;
  return { listAmount, discountPercent, amount };
}

export function computeAnnualSavings(
  pricing: PlanPricingSpec,
  currency: BillingCurrency
): { fullYearCost: number; annualPrice: number; savingsAmount: number; savingsPercent: number } {
  const monthly = currency === "NGN" ? pricing.monthlyNGN : pricing.monthlyUSD;
  const annual = currency === "NGN" ? pricing.annualNGN : pricing.annualUSD;
  const fullYearCost = Math.round(monthly * 12 * 100) / 100;
  const savingsAmount = Math.max(0, Math.round((fullYearCost - annual) * 100) / 100);
  const savingsPercent = fullYearCost > 0 ? Math.round((savingsAmount / fullYearCost) * 100) : 0;
  return { fullYearCost, annualPrice: annual, savingsAmount, savingsPercent };
}

export const ARTIST_FREE_CAPABILITIES: EntitlementCapability[] = [
  "ai_tools",
  "release_builder",
];

export const ARTIST_PRO_CAPABILITIES: EntitlementCapability[] = [
  "ai_tools",
  "ai_brain_advanced",
  "release_builder",
  "release_packages",
  "motion_builder",
  "epk_pro",
  "bulk_export",
  "priority_production",
  "growth_intelligence_advanced",
  "fan_crm_segments_export",
  "unlimited_playlist_submissions",
  "utm_campaign_analytics",
];

export const ARTIST_PREMIER_CAPABILITIES: EntitlementCapability[] = [
  ...ARTIST_PRO_CAPABILITIES,
  "expanded_capacity",
  "premier_studio_collections",
  "multi_collaborator",
  "sharing_advanced",
];

export const BRAND_FREE_CAPABILITIES: EntitlementCapability[] = [
  "ai_tools",
];

export const BRAND_PRO_CAPABILITIES: EntitlementCapability[] = [
  "ai_tools",
  "ai_brain_advanced",
  "brand_documents_advanced",
  "brand_kits",
  "sharing_advanced",
  "multi_collaborator",
  "priority_production",
];

export const BASE_MEMBERSHIP_CATALOG: CatalogPlanDefinition[] = [
  {
    plan: "artist_free",
    identityType: "artist",
    tier: "free",
    availability: "legacy",
    purchasable: false,
    name: "Artist Starter (Legacy)",
    label: "Artist Starter (Legacy)",
    tagline: "Free workspace foundation for setting up your Artist DNA and planning releases.",
    audienceDescription: "Read-only historical reference; new artist memberships choose Pro or Premier.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 2048,
    generations: 20,
    exports: 20,
    productionRequests: 3,
    revisions: 2,
    contentStudioMonthlyLimit: 0,
    capabilities: ARTIST_FREE_CAPABILITIES,
    features: [
      "Build your Artist DNA and plan upcoming releases",
      "Browse opportunities and preview Release Campaign Kits",
      "Standard pay-per-release activation when you drop a song",
    ],
    studioServicesNote:
      "Release campaign kits can be activated one release at a time. Upgrade to Pro or Premier for full Content Studio access and member release kit discounts.",
    downgradePolicy:
      "Your projects, releases, Artist DNA, and delivered work remain permanently accessible.",
  },
  {
    plan: "artist_pro",
    identityType: "artist",
    tier: "pro",
    availability: "active",
    purchasable: true,
    name: "Artist Pro",
    label: "Artist Pro",
    tagline: "Your everyday Artist OS — plus 25% off every Release Campaign Kit.",
    audienceDescription: "For independent artists dropping singles and EPs while building consistent everyday content and audience momentum.",
    pricing: { monthlyUSD: 14.99, annualUSD: 149, monthlyNGN: 20000, annualNGN: 200000 },
    storageMB: 51200,
    generations: 1000,
    exports: 1000,
    productionRequests: 10,
    revisions: 5,
    contentStudioMonthlyLimit: 25,
    capabilities: ARTIST_PRO_CAPABILITIES,
    features: [
      "Artist Content Studio (25 saved creations every month)",
      "Unlimited playlist & curator submissions",
      "Fan CRM with segment exports & campaign link tracking",
      "Pro EPK, press kits & release rollout workspace",
      "10 Creative Dept briefs / month · 5 revision rounds",
      "25% member discount on every Release Campaign Kit (Single $7.50 · 2-Track $11.25 · EP $15 · Album from $22.50)",
    ],
    studioServicesNote:
      "Covers your everyday career workspace, Content Studio, audience tools, and 25% off every Release Campaign Kit. Custom studio commissions are quoted separately.",
    downgradePolicy:
      "All releases, Artist DNA, saved content, and delivered work stay safe if your plan pauses or changes.",
  },
  {
    plan: "artist_premier",
    identityType: "artist",
    tier: "premier",
    availability: "active",
    purchasable: true,
    name: "Artist Premier",
    label: "Artist Premier",
    tagline: "Expanded team & launch OS — plus 50% off every Release Campaign Kit.",
    audienceDescription: "For active artists and teams running frequent drops who want priority Creative Dept output and half-price release launches.",
    pricing: { monthlyUSD: 24.99, annualUSD: 249, monthlyNGN: 34000, annualNGN: 340000 },
    storageMB: 153600,
    generations: 3000,
    exports: 3000,
    productionRequests: 30,
    revisions: 8,
    contentStudioMonthlyLimit: 100,
    capabilities: ARTIST_PREMIER_CAPABILITIES,
    features: [
      "Everything in Artist Pro, plus:",
      "Expanded Artist Content Studio (100 saved creations / month)",
      "30 Creative Dept briefs / month · 8 revision rounds",
      "Priority Creative Dept queue & collaborator sharing",
      "50% member discount on every Release Campaign Kit (Single $5 · 2-Track $7.50 · EP $10 · Album from $15)",
    ],
    studioServicesNote:
      "Built for high-output eras and teams: higher Content Studio and Creative Dept capacity, priority turnaround, and 50% off every Release Campaign Kit.",
    downgradePolicy:
      "Switching from Premier to Pro preserves every release, file, and saved creation; limits adjust cleanly at the next billing cycle.",
  },
  {
    plan: "brand_free",
    identityType: "brand",
    tier: "free",
    availability: "legacy",
    purchasable: false,
    name: "Brand Starter (Legacy)",
    label: "Brand Free",
    tagline: "Retired legacy brand workspace record.",
    audienceDescription: "Retained strictly for historical record integrity.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 2048,
    generations: 20,
    exports: 20,
    productionRequests: 3,
    revisions: 2,
    contentStudioMonthlyLimit: 0,
    capabilities: BRAND_FREE_CAPABILITIES,
    features: ["Historical archive access preserved"],
    studioServicesNote: "Legacy brand plans are retired.",
    downgradePolicy: "Preserves historical records.",
  },
  {
    plan: "brand_pro",
    identityType: "brand",
    tier: "pro",
    availability: "legacy",
    purchasable: false,
    name: "Brand Pro (Legacy)",
    label: "Brand Pro",
    tagline: "Retired legacy brand workspace record.",
    audienceDescription: "Retained strictly for historical record integrity.",
    pricing: { monthlyUSD: 49, annualUSD: 490, monthlyNGN: 65000, annualNGN: 650000 },
    storageMB: 51200,
    generations: 1000,
    exports: 1000,
    productionRequests: 100,
    revisions: 5,
    contentStudioMonthlyLimit: 0,
    capabilities: BRAND_PRO_CAPABILITIES,
    features: ["Historical archive access preserved"],
    studioServicesNote: "Legacy brand plans are retired.",
    downgradePolicy: "Preserves historical records.",
  },
  {
    plan: "team",
    identityType: "shared",
    tier: "expansion",
    availability: "coming_soon",
    purchasable: false,
    name: "Team (Coming Soon)",
    label: "Team (soon)",
    tagline: "Shared department seats + multi-stage client review workflows.",
    audienceDescription: "Scheduled expansion tier for internal creative teams.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 204800,
    generations: 5000,
    exports: 5000,
    productionRequests: 500,
    revisions: 8,
    contentStudioMonthlyLimit: 250,
    capabilities: [...BRAND_PRO_CAPABILITIES, ...ARTIST_PREMIER_CAPABILITIES],
    features: ["Multi-seat governance", "Approval routing templates", "200 GB pooled library"],
    studioServicesNote: "Coming soon — contact KeedoHub Ops for pilot availability.",
    downgradePolicy: "Preserves workspace data.",
  },
  {
    plan: "agency",
    identityType: "shared",
    tier: "expansion",
    availability: "coming_soon",
    purchasable: false,
    name: "Agency (Coming Soon)",
    label: "Agency (soon)",
    tagline: "Multi-client creative operations and roster white-labeling.",
    audienceDescription: "Scheduled expansion tier for creative agencies.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 512000,
    generations: 20000,
    exports: 20000,
    productionRequests: 2000,
    revisions: 10,
    contentStudioMonthlyLimit: 500,
    capabilities: [...BRAND_PRO_CAPABILITIES, ...ARTIST_PREMIER_CAPABILITIES],
    features: ["Client sub-workspaces", "Dedicated producer pods", "500 GB library"],
    studioServicesNote: "Coming soon — contact KeedoHub Ops for multi-client onboarding.",
    downgradePolicy: "Preserves workspace data.",
  },
  {
    plan: "label",
    identityType: "artist",
    tier: "expansion",
    availability: "coming_soon",
    purchasable: false,
    name: "Label (Coming Soon)",
    label: "Label (soon)",
    tagline: "Roster-wide release operations, DSP kits, and executive reporting.",
    audienceDescription: "Scheduled expansion tier for independent record labels and management collectives.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 512000,
    generations: 20000,
    exports: 20000,
    productionRequests: 2000,
    revisions: 10,
    contentStudioMonthlyLimit: 500,
    capabilities: ARTIST_PREMIER_CAPABILITIES,
    features: ["Roster release calendar", "Label A&R oversight", "500 GB catalog vault"],
    studioServicesNote: "Coming soon — contact KeedoHub Ops for roster pilots.",
    downgradePolicy: "Preserves workspace data.",
  },
  {
    plan: "enterprise",
    identityType: "shared",
    tier: "expansion",
    availability: "coming_soon",
    purchasable: false,
    name: "Enterprise (Coming Soon)",
    label: "Enterprise (soon)",
    tagline: "SSO, dedicated SLAs, custom billing terms, and dedicated creative capacity.",
    audienceDescription: "Scheduled expansion tier for large organizations.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 2097152,
    generations: 100000,
    exports: 100000,
    productionRequests: 10000,
    revisions: 15,
    contentStudioMonthlyLimit: 1000,
    capabilities: [...BRAND_PRO_CAPABILITIES, ...ARTIST_PREMIER_CAPABILITIES],
    features: ["Custom SAML/SSO", "Dedicated creative director", "2 TB asset archive"],
    studioServicesNote: "Coming soon — custom commercial terms via KeedoHub Ops.",
    downgradePolicy: "Preserves workspace data.",
  },
];

export function buildMergedPlanCatalog(
  platformPlanConfigs?: ProductionPlanConfigRecord[],
  identityFilter?: IdentityType
): CatalogPlanDefinition[] {
  const byPlan = new Map<string, ProductionPlanConfigRecord>();
  for (const cfg of platformPlanConfigs || []) {
    if (cfg?.plan) byPlan.set(cfg.plan, cfg);
  }

  const merged = BASE_MEMBERSHIP_CATALOG.map((base) => {
    const override = byPlan.get(base.plan);
    const pricingOverride = (override as any)?.pricing as Partial<PlanPricingSpec> | undefined;
    const csLimit = (override as any)?.contentStudioMonthlyLimit;
    return {
      ...base,
      label: override?.label || base.label,
      tagline: override?.blurb || base.tagline,
      storageMB:
        typeof override?.storageMB === "number" && override.storageMB > 0
          ? override.storageMB
          : base.storageMB,
      generations:
        typeof override?.generations === "number" && override.generations >= 0
          ? override.generations
          : base.generations,
      exports:
        typeof override?.exports === "number" && override.exports >= 0
          ? override.exports
          : base.exports,
      productionRequests:
        typeof override?.productionRequests === "number" && override.productionRequests > 0
          ? override.productionRequests
          : base.productionRequests,
      revisions:
        typeof override?.revisions === "number" && override.revisions > 0
          ? override.revisions
          : base.revisions,
      contentStudioMonthlyLimit:
        typeof csLimit === "number" && Number.isFinite(csLimit) && csLimit >= 0
          ? Math.round(csLimit)
          : base.contentStudioMonthlyLimit,
      pricing: {
        monthlyUSD:
          typeof pricingOverride?.monthlyUSD === "number" && pricingOverride.monthlyUSD >= 0
            ? pricingOverride.monthlyUSD
            : base.pricing.monthlyUSD,
        annualUSD:
          typeof pricingOverride?.annualUSD === "number" && pricingOverride.annualUSD >= 0
            ? pricingOverride.annualUSD
            : base.pricing.annualUSD,
        monthlyNGN:
          typeof pricingOverride?.monthlyNGN === "number" && pricingOverride.monthlyNGN >= 0
            ? pricingOverride.monthlyNGN
            : base.pricing.monthlyNGN,
        annualNGN:
          typeof pricingOverride?.annualNGN === "number" && pricingOverride.annualNGN >= 0
            ? pricingOverride.annualNGN
            : base.pricing.annualNGN,
      },
    };
  });

  if (!identityFilter) return merged;
  return merged.filter((item) => item.identityType === identityFilter || item.identityType === "shared");
}

export function getDefaultCanonicalPlan(identity: IdentityType, tier: MembershipTier): CanonicalPlanCode {
  if (identity === "brand") {
    return tier === "free" ? "brand_free" : "brand_pro";
  }
  if (tier === "premier") return "artist_premier";
  return tier === "pro" ? "artist_pro" : "artist_free";
}

export function tierFromPlanCode(planCode: string | undefined): MembershipTier {
  if (planCode === "artist_premier") return "premier";
  if (planCode === "artist_pro" || planCode === "brand_pro") return "pro";
  return "free";
}

export function isPaidPlanCode(planCode: string | undefined): boolean {
  return planCode === "artist_pro" || planCode === "artist_premier" || planCode === "brand_pro";
}

export function isPlanValidForIdentity(planCode: string, identity: IdentityType): planCode is CanonicalPlanCode {
  if (identity === "artist") {
    return planCode === "artist_free" || planCode === "artist_pro" || planCode === "artist_premier";
  }
  return planCode === "brand_free" || planCode === "brand_pro";
}

export function getPlanPrice(
  plan: CatalogPlanDefinition,
  interval: BillingInterval,
  currency: BillingCurrency
): number {
  if (currency === "NGN") {
    return interval === "annual" ? plan.pricing.annualNGN : plan.pricing.monthlyNGN;
  }
  return interval === "annual" ? plan.pricing.annualUSD : plan.pricing.monthlyUSD;
}

export const GRACE_PERIOD_DAYS = 5;

export function addBillingInterval(fromIso: string, interval: BillingInterval): string {
  const date = new Date(fromIso);
  const start = Number.isNaN(date.getTime()) ? new Date() : date;
  const days = interval === "annual" ? 365 : 30;
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function isTestEntitlementRuntimeAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  const paystackMode = (env.PAYSTACK_MODE || "").trim().toLowerCase();
  if (paystackMode === "live") return false;
  const testFlag = (env.PAYSTACK_TEST_MODE || "").trim().toLowerCase() === "true";
  if (paystackMode === "test" || testFlag) return true;
  const isProd = (env.NODE_ENV || "").trim().toLowerCase() === "production";
  return !isProd;
}

export function evaluateSubscriptionEntitlementState(params: {
  workspaceId: string;
  identityType: IdentityType;
  legacyMembershipTier?: unknown;
  subscription?: CanonicalSubscriptionRecord | null;
  platformPlanConfigs?: ProductionPlanConfigRecord[];
  now?: Date;
  env?: NodeJS.ProcessEnv;
}): EvaluatedEntitlementState {
  const now = params.now || new Date();
  const nowMs = now.getTime();
  const runtimeEnv = params.env || process.env;
  const identity: IdentityType = params.identityType === "brand" ? "brand" : "artist";
  const freePlan = getDefaultCanonicalPlan(identity, "free");
  const proPlan = getDefaultCanonicalPlan(identity, "pro");
  const premierPlan: CanonicalPlanCode | undefined = identity === "artist" ? "artist_premier" : undefined;
  const catalog = buildMergedPlanCatalog(params.platformPlanConfigs);

  const sub = params.subscription;
  let effectiveTier: MembershipTier = "free";
  let effectiveStatus: SubscriptionStatus = "inactive";
  let inGracePeriod = false;
  let entitlementReason =
    identity === "artist"
      ? "Legacy workspace access active. Choose Artist Pro or Artist Premier to unlock full Creative Studio capacity."
      : "Legacy brand workspace record preserved.";
  let renewalSummary = "No paid billing cycle active.";
  let nextStatusIfExpired: SubscriptionStatus | undefined;

  const subPaidTier = (s: CanonicalSubscriptionRecord): MembershipTier => {
    if (s.tier === "premier" || s.planCode === "artist_premier") {
      return identity === "artist" ? "premier" : "pro";
    }
    if (s.tier === "pro" || s.planCode === "artist_pro" || s.planCode === "brand_pro") {
      return "pro";
    }
    return "free";
  };

  if (sub) {
    effectiveStatus = sub.status;
    const override = sub.manualOverride;
    const overrideActive =
      override &&
      (override.tier === "pro" || override.tier === "premier") &&
      (!override.expiresAt || new Date(override.expiresAt).getTime() > nowMs);
    const isTestSub = Boolean(sub.isTestEntitlement === true || sub.paymentMode === "test");

    if (sub.status === "suspended") {
      effectiveTier = "free";
      entitlementReason =
        "Paid subscription is suspended; workspace preserves all data with restricted access until resolved.";
      renewalSummary = "Suspended by billing/admin action.";
    } else if (sub.status === "refunded") {
      effectiveTier = "free";
      entitlementReason =
        "Transaction was refunded; paid entitlements were revoked and workspace assets remain safe.";
      renewalSummary = "Refunded — no active paid cycle.";
    } else if (overrideActive) {
      effectiveTier = override!.tier === "premier" && identity === "artist" ? "premier" : "pro";
      entitlementReason = `${effectiveTier === "premier" ? "Premier" : "Pro"} access granted by audited admin override (${override!.reason}).`;
      renewalSummary = override!.expiresAt
        ? `Manual override active until ${override!.expiresAt.slice(0, 10)}.`
        : "Manual override active (no expiration set).";
    } else if (isTestSub && !isTestEntitlementRuntimeAllowed(runtimeEnv)) {
      effectiveTier = "free";
      entitlementReason =
        "Test-mode subscription entitlement is isolated and inactive in live mode.";
      renewalSummary = "Isolated test-mode record (inactive in live mode).";
    } else if (sub.status === "active") {
      const periodEndMs = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : Infinity;
      if (periodEndMs > nowMs) {
        effectiveTier = subPaidTier(sub);
        entitlementReason =
          effectiveTier === "premier"
            ? "Active verified Artist Premier subscription."
            : effectiveTier === "pro"
            ? "Active verified Pro subscription."
            : "Historical free workspace record preserved.";
        renewalSummary =
          sub.cancelAtPeriodEnd && sub.currentPeriodEnd
            ? `Scheduled to end at period close (${sub.currentPeriodEnd.slice(0, 10)}).`
            : sub.recurringStatus === "active" && sub.autoRenew && sub.providerSubscriptionCode && sub.currentPeriodEnd
            ? `Auto-renewing via Paystack through ${sub.currentPeriodEnd.slice(0, 10)}.`
            : sub.recurringStatus === "pending_authorization" && sub.currentPeriodEnd
            ? `Active through ${sub.currentPeriodEnd.slice(0, 10)} (awaiting recurring subscription confirmation).`
            : sub.currentPeriodEnd
            ? `Fixed-period access through ${sub.currentPeriodEnd.slice(0, 10)} (no automatic renewal).`
            : "Active subscription.";
      } else {
        effectiveTier = "free";
        effectiveStatus = "expired";
        nextStatusIfExpired = "expired";
        entitlementReason =
          "Billing period ended without renewal verification; paid features paused safely while all data remains intact.";
        renewalSummary = `Expired on ${sub.currentPeriodEnd?.slice(0, 10) || "period end"}.`;
      }
    } else if (sub.status === "grace_period") {
      const graceEndMs = sub.gracePeriodEndsAt ? new Date(sub.gracePeriodEndsAt).getTime() : 0;
      const paidTier = subPaidTier(sub);
      if (graceEndMs > nowMs && paidTier !== "free") {
        effectiveTier = paidTier;
        inGracePeriod = true;
        entitlementReason = `Renewal payment requires attention — ${paidTier === "premier" ? "Premier" : "Pro"} access remains active during your grace window.`;
        renewalSummary = `Grace window ends ${sub.gracePeriodEndsAt!.slice(0, 10)}. Verify payment to prevent pause.`;
      } else {
        effectiveTier = "free";
        effectiveStatus = "expired";
        nextStatusIfExpired = "expired";
        entitlementReason =
          "Grace period ended; paid features paused safely without losing files or briefs.";
        renewalSummary = "Grace window expired.";
      }
    } else if (sub.status === "cancelled") {
      const periodEndMs = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0;
      const paidTier = subPaidTier(sub);
      if (sub.cancelAtPeriodEnd && periodEndMs > nowMs && paidTier !== "free") {
        effectiveTier = paidTier;
        entitlementReason = `Cancellation scheduled; ${paidTier === "premier" ? "Premier" : "Pro"} entitlements remain active until the paid period finishes.`;
        renewalSummary = `Access continues until ${sub.currentPeriodEnd!.slice(0, 10)}.`;
      } else {
        effectiveTier = "free";
        entitlementReason =
          "Subscription cancelled; all releases, files, and Artist DNA remain safely preserved.";
        renewalSummary = sub.cancelledAt ? `Cancelled on ${sub.cancelledAt.slice(0, 10)}.` : "Cancelled.";
      }
    } else if (sub.status === "past_due") {
      const graceEndMs = sub.gracePeriodEndsAt ? new Date(sub.gracePeriodEndsAt).getTime() : 0;
      const paidTier = subPaidTier(sub);
      if (graceEndMs > nowMs && paidTier !== "free") {
        effectiveTier = paidTier;
        inGracePeriod = true;
        entitlementReason = "Payment is past due — temporary grace coverage active.";
        renewalSummary = `Complete payment verification before ${sub.gracePeriodEndsAt!.slice(0, 10)}.`;
      } else {
        effectiveTier = "free";
        entitlementReason =
          "Payment past due — paid features paused until payment is verified. Your data stays safe.";
        renewalSummary = "Payment required to restore access.";
      }
    } else if (sub.status === "pending") {
      effectiveTier = "free";
      entitlementReason = "Checkout is pending provider verification; paid features unlock once confirmed.";
      renewalSummary = "Awaiting payment verification.";
    } else {
      effectiveTier = "free";
      entitlementReason = "Subscription expired or inactive; all workspace data remains preserved.";
      renewalSummary = "No active paid period.";
    }
  } else if (params.legacyMembershipTier === "premier" && identity === "artist") {
    effectiveTier = "premier";
    effectiveStatus = "active";
    entitlementReason = "Active Artist Premier entitlement.";
    renewalSummary = "Server-managed Premier tier active.";
  } else if (params.legacyMembershipTier === "pro") {
    effectiveTier = "pro";
    effectiveStatus = "active";
    entitlementReason = "Active Pro entitlement.";
    renewalSummary = "Server-managed Pro tier active.";
  }

  const effectivePlanCode = getDefaultCanonicalPlan(identity, effectiveTier);
  const planSpec = catalog.find((p) => p.plan === effectivePlanCode) || catalog[0];

  return {
    workspaceId: params.workspaceId,
    identityType: identity,
    freePlanCode: freePlan,
    proPlanCode: proPlan,
    ...(premierPlan ? { premierPlanCode: premierPlan } : {}),
    effectivePlanCode,
    effectiveTier,
    subscriptionStatus: effectiveStatus,
    hasPaidEntitlement: effectiveTier === "pro" || effectiveTier === "premier",
    inGracePeriod,
    cancelAtPeriodEnd: Boolean(sub?.cancelAtPeriodEnd),
    currentPeriodEnd: sub?.currentPeriodEnd,
    gracePeriodEndsAt: sub?.gracePeriodEndsAt,
    ...(sub?.paymentMode ? { paymentMode: sub.paymentMode } : {}),
    ...(sub?.isTestEntitlement || sub?.paymentMode === "test" ? { isTestEntitlement: true } : {}),
    ...(typeof sub?.autoRenew === "boolean" ? { autoRenew: sub.autoRenew } : {}),
    ...(sub?.recurringStatus ? { recurringStatus: sub.recurringStatus } : {}),
    ...(sub?.renewalMode ? { renewalMode: sub.renewalMode } : {}),
    ...(sub?.nextPaymentDate ? { nextPaymentDate: sub.nextPaymentDate } : {}),
    capabilities: planSpec.capabilities,
    limits: {
      storageMB: planSpec.storageMB,
      storageBytes: planSpec.storageMB * 1024 * 1024,
      generations: planSpec.generations,
      exports: planSpec.exports,
      productionRequests: planSpec.productionRequests,
      revisions: planSpec.revisions,
      contentStudioMonthlyLimit: planSpec.contentStudioMonthlyLimit,
    },
    entitlementReason,
    renewalSummary,
    nextStatusIfExpired,
  };
}

const VALID_SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  inactive: ["pending", "active", "cancelled"],
  pending: ["active", "past_due", "grace_period", "cancelled", "expired"],
  active: ["active", "past_due", "grace_period", "cancelled", "expired", "suspended", "refunded"],
  past_due: ["active", "grace_period", "cancelled", "expired", "suspended", "refunded"],
  grace_period: ["active", "past_due", "cancelled", "expired", "suspended", "refunded"],
  cancelled: ["active", "expired", "suspended", "refunded", "pending"],
  expired: ["pending", "active", "cancelled"],
  suspended: ["active", "cancelled", "expired", "refunded"],
  refunded: ["pending", "cancelled", "expired"],
};

export function canTransitionSubscriptionStatus(from: SubscriptionStatus, to: SubscriptionStatus): boolean {
  if (from === to) return true;
  return (VALID_SUBSCRIPTION_TRANSITIONS[from] || []).includes(to);
}

export function sanitizePlanConfigUpdates(
  incoming: unknown,
  existing: ProductionPlanConfigRecord[]
): ProductionPlanConfigRecord[] {
  if (!Array.isArray(incoming)) return existing;
  const map = new Map<string, ProductionPlanConfigRecord>();
  for (const item of existing) {
    if (item?.plan) map.set(item.plan, { ...item });
  }
  for (const row of incoming) {
    if (!row || typeof row !== "object") continue;
    const raw = row as Record<string, unknown>;
    const planKey = typeof raw.plan === "string" ? raw.plan.trim() : "";
    if (!planKey) continue;
    const prev = map.get(planKey);
    if (!prev && !BASE_MEMBERSHIP_CATALOG.some((c) => c.plan === planKey)) continue;

    const base = BASE_MEMBERSHIP_CATALOG.find((c) => c.plan === planKey);
    const nextRecord: ProductionPlanConfigRecord & {
      pricing?: Partial<PlanPricingSpec>;
      contentStudioMonthlyLimit?: number;
    } = {
      plan: planKey,
      label:
        typeof raw.label === "string" && raw.label.trim()
          ? raw.label.trim().slice(0, 80)
          : prev?.label || base?.label || planKey,
      blurb:
        typeof raw.blurb === "string"
          ? raw.blurb.trim().slice(0, 280)
          : prev?.blurb || base?.tagline || "",
      storageMB:
        typeof raw.storageMB === "number" && Number.isFinite(raw.storageMB) && raw.storageMB >= 100
          ? Math.round(raw.storageMB)
          : prev?.storageMB || base?.storageMB || 2048,
      generations:
        typeof raw.generations === "number" && Number.isFinite(raw.generations) && raw.generations >= 0
          ? Math.round(raw.generations)
          : prev?.generations || base?.generations || 20,
      exports:
        typeof raw.exports === "number" && Number.isFinite(raw.exports) && raw.exports >= 0
          ? Math.round(raw.exports)
          : prev?.exports || base?.exports || 20,
      productionRequests:
        typeof raw.productionRequests === "number" &&
        Number.isFinite(raw.productionRequests) &&
        raw.productionRequests >= 1
          ? Math.round(raw.productionRequests)
          : prev?.productionRequests || base?.productionRequests || 3,
      revisions:
        typeof raw.revisions === "number" && Number.isFinite(raw.revisions) && raw.revisions >= 1
          ? Math.round(raw.revisions)
          : prev?.revisions || base?.revisions || 2,
      capabilities: Array.isArray(raw.capabilities)
        ? raw.capabilities.map((c) => String(c))
        : prev?.capabilities || [],
    };

    if (
      typeof raw.contentStudioMonthlyLimit === "number" &&
      Number.isFinite(raw.contentStudioMonthlyLimit) &&
      raw.contentStudioMonthlyLimit >= 0
    ) {
      nextRecord.contentStudioMonthlyLimit = Math.round(raw.contentStudioMonthlyLimit);
    } else if (typeof (prev as any)?.contentStudioMonthlyLimit === "number") {
      nextRecord.contentStudioMonthlyLimit = (prev as any).contentStudioMonthlyLimit;
    } else if (base) {
      nextRecord.contentStudioMonthlyLimit = base.contentStudioMonthlyLimit;
    }

    if (raw.pricing && typeof raw.pricing === "object") {
      const p = raw.pricing as Record<string, unknown>;
      const prevP =
        (prev as any)?.pricing ||
        base?.pricing || { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 };
      nextRecord.pricing = {
        monthlyUSD:
          typeof p.monthlyUSD === "number" && p.monthlyUSD >= 0
            ? Math.round(p.monthlyUSD * 100) / 100
            : prevP.monthlyUSD,
        annualUSD:
          typeof p.annualUSD === "number" && p.annualUSD >= 0
            ? Math.round(p.annualUSD * 100) / 100
            : prevP.annualUSD,
        monthlyNGN:
          typeof p.monthlyNGN === "number" && p.monthlyNGN >= 0
            ? Math.round(p.monthlyNGN)
            : prevP.monthlyNGN,
        annualNGN:
          typeof p.annualNGN === "number" && p.annualNGN >= 0
            ? Math.round(p.annualNGN)
            : prevP.annualNGN,
      };
    } else if ((prev as any)?.pricing) {
      nextRecord.pricing = (prev as any).pricing;
    }

    map.set(planKey, nextRecord);
  }
  return Array.from(map.values());
}

export interface ReleaseCampaignAccessResult {
  unlocked: boolean;
  reason:
    | "demo_sandbox"
    | "active_activation"
    | "admin_granted"
    | "legacy_delivered"
    | "refunded"
    | "revoked"
    | "test_entitlement_isolated"
    | "pending_payment"
    | "activation_required";
  statusLabel: string;
}

/**
 * Single source of truth for whether a release's full-resolution campaign kit
 * assets and downloads are unlocked for the artist workspace.
 *
 * - Refunded (`refunded`) and revoked (`revoked`) activations always lock the kit immediately.
 * - Demo sandbox releases (`ws_demo_*` or `demo_sandbox`) unlock ONLY in non-production
 *   or when ALLOW_DEMO_MODE=true is explicitly enabled.
 * - Paid one-time release activations (`active`) and audited Admin grants (`admin_granted`) unlock the kit,
 *   while test-mode activations (`isTestEntitlement` / `paymentMode === "test"`) remain isolated from live mode.
 * - In production, `legacy_delivered` MUST NOT bypass activation payment. Founder approval
 *   or delivered status alone never substitutes for a verified payment or audited Admin grant.
 * - In non-production dev/test environments, legacy delivered/approved packages remain accessible
 *   unless explicitly refunded or revoked.
 */
export function evaluateReleaseCampaignAccess(params: {
  workspaceId: string;
  release: {
    campaignActivation?: {
      status?: string;
      paymentMode?: string;
      isTestEntitlement?: boolean;
    } | null;
    campaignPackage?: {
      status?: string;
      deliverables?: Array<{ approvalStatus?: string }>;
      promoPack?: { posts?: Array<{ approvalStatus?: string }> };
    } | null;
  } | null | undefined;
  env?: NodeJS.ProcessEnv;
}): ReleaseCampaignAccessResult {
  const { workspaceId, release, env = process.env } = params;
  const isProd = (env.NODE_ENV || "").toLowerCase().trim() === "production";
  const demoAllowed = !isProd || (env.ALLOW_DEMO_MODE || "").toLowerCase().trim() === "true";
  const activation = release?.campaignActivation;
  const activationStatus = activation?.status;

  if (activationStatus === "refunded") {
    return {
      unlocked: false,
      reason: "refunded",
      statusLabel: "Activation Refunded",
    };
  }
  if (activationStatus === "revoked") {
    return {
      unlocked: false,
      reason: "revoked",
      statusLabel: "Access Revoked",
    };
  }
  if (activationStatus === "demo_sandbox" || workspaceId.startsWith("ws_demo_")) {
    if (demoAllowed) {
      return {
        unlocked: true,
        reason: "demo_sandbox",
        statusLabel: "Demo Sandbox Preview",
      };
    }
    return {
      unlocked: false,
      reason: "activation_required",
      statusLabel: "Activation Required",
    };
  }
  if (activationStatus === "admin_granted") {
    return {
      unlocked: true,
      reason: "admin_granted",
      statusLabel: "Admin Granted",
    };
  }
  if (activationStatus === "active") {
    const isTestActivation = Boolean(
      activation?.isTestEntitlement === true || activation?.paymentMode === "test"
    );
    if (isTestActivation && !isTestEntitlementRuntimeAllowed(env)) {
      return {
        unlocked: false,
        reason: "test_entitlement_isolated",
        statusLabel: "Test Activation (Isolated in Live Mode)",
      };
    }
    return {
      unlocked: true,
      reason: "active_activation",
      statusLabel: isTestActivation ? "Campaign Activated (Test Mode)" : "Campaign Activated",
    };
  }
  if (activationStatus === "pending_payment") {
    return {
      unlocked: false,
      reason: "pending_payment",
      statusLabel: "Payment Pending",
    };
  }

  // Production strictly requires verified payment or an explicit audited admin grant.
  if (isProd) {
    return {
      unlocked: false,
      reason: "activation_required",
      statusLabel: "Activation Required",
    };
  }

  const pkg = release?.campaignPackage;
  const hasDeliveredLegacy = pkg?.status === "delivered";
  const hasApprovedDeliverable =
    Array.isArray(pkg?.deliverables) && pkg!.deliverables.some((d) => d?.approvalStatus === "approved");
  const hasApprovedPromo =
    Array.isArray(pkg?.promoPack?.posts) && pkg!.promoPack!.posts.some((p) => p?.approvalStatus === "approved");

  if (hasDeliveredLegacy || hasApprovedDeliverable || hasApprovedPromo) {
    return {
      unlocked: true,
      reason: "legacy_delivered",
      statusLabel: "Approved & Delivered",
    };
  }

  return {
    unlocked: false,
    reason: "activation_required",
    statusLabel: "Activation Required",
  };
}

