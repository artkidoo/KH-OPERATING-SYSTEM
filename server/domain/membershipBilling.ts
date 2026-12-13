import type { IdentityType, ProductionPlanConfigRecord } from "../db";
import type { BillingCurrency, PaymentProviderId } from "../billing/paymentProviders";

export type CanonicalPlanCode = "artist_free" | "artist_pro" | "brand_free" | "brand_pro";
export type FutureExpansionPlanCode = "team" | "agency" | "label" | "enterprise";
export type AnyPlanCode = CanonicalPlanCode | FutureExpansionPlanCode;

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
  tier: "free" | "pro" | "expansion";
  availability: "active" | "coming_soon";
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
  capabilities: EntitlementCapability[];
  features: string[];
  studioServicesNote: string;
  downgradePolicy: string;
}

export interface SubscriptionOverrideRecord {
  tier: "free" | "pro";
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
  tier: "free" | "pro";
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
  lastVerifiedTransactionId?: string;
  manualOverride?: SubscriptionOverrideRecord | null;
  createdAt: string;
  updatedAt: string;
}

export interface EvaluatedEntitlementState {
  workspaceId: string;
  identityType: IdentityType;
  freePlanCode: CanonicalPlanCode;
  proPlanCode: CanonicalPlanCode;
  effectivePlanCode: CanonicalPlanCode;
  effectiveTier: "free" | "pro";
  subscriptionStatus: SubscriptionStatus;
  hasPaidEntitlement: boolean;
  inGracePeriod: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: string;
  gracePeriodEndsAt?: string;
  capabilities: EntitlementCapability[];
  limits: {
    storageMB: number;
    storageBytes: number;
    generations: number;
    exports: number;
    productionRequests: number;
    revisions: number;
  };
  entitlementReason: string;
  renewalSummary: string;
  nextStatusIfExpired?: SubscriptionStatus;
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
    availability: "active",
    purchasable: false,
    name: "Artist Starter",
    label: "Artist Free",
    tagline: "Core creative workspace for independent releases and studio briefs.",
    audienceDescription: "For emerging artists organizing releases, creative DNA, and initial studio briefs.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 2048,
    generations: 20,
    exports: 20,
    productionRequests: 3,
    revisions: 2,
    capabilities: ARTIST_FREE_CAPABILITIES,
    features: [
      "Artist Creative OS & Sound/Visual DNA vault",
      "Release Builder with structured rollout checklists",
      "2 GB asset library storage & up to 3 active studio briefs",
      "2 structured revision rounds per studio request",
      "Pay-as-you-go access to KeedoHub Studio bespoke production quotes",
    ],
    studioServicesNote:
      "Workspace membership powers your Creative OS tools and allowances. Individual KeedoHub Studio commissions (cover art, rollouts, bespoke motion) are quoted transparently per brief.",
    downgradePolicy:
      "Your projects, releases, Creative DNA, uploaded files, and delivered Studio work remain permanently accessible.",
  },
  {
    plan: "artist_pro",
    identityType: "artist",
    tier: "pro",
    availability: "active",
    purchasable: true,
    name: "Artist Pro",
    label: "Artist Pro",
    tagline: "Expanded release infrastructure, motion suites, EPK packaging, and priority production.",
    audienceDescription: "For active recording artists shipping singles, EPs, albums, and campaign kits consistently.",
    pricing: { monthlyUSD: 19, annualUSD: 190, monthlyNGN: 25000, annualNGN: 250000 },
    storageMB: 51200,
    generations: 1000,
    exports: 1000,
    productionRequests: 100,
    revisions: 5,
    capabilities: ARTIST_PRO_CAPABILITIES,
    features: [
      "50 GB master release & asset library storage",
      "Pro EPK packaging, motion kit generator & bulk DSP asset exports",
      "5 structured revision rounds per studio production request",
      "Priority KeedoHub Studio producer intake & expanded monthly brief volume",
      "Advanced Creative Brain intelligence grounded in your release catalog",
    ],
    studioServicesNote:
      "Includes expanded infrastructure, priority queue placement, and 5 revision rounds. Custom bespoke studio production deliverables remain quoted per brief.",
    downgradePolicy:
      "If cancelled or downgraded, Pro features pause at period end. All releases, Creative DNA, and delivered assets stay safely stored.",
  },
  {
    plan: "brand_free",
    identityType: "brand",
    tier: "free",
    availability: "active",
    purchasable: false,
    name: "Brand Starter",
    label: "Brand Free",
    tagline: "Organized brand foundation for Brand DNA, creative briefs, and asset storage.",
    audienceDescription: "For founders and growing businesses centralizing brand guidelines and initial creative ops.",
    pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
    storageMB: 2048,
    generations: 20,
    exports: 20,
    productionRequests: 3,
    revisions: 2,
    capabilities: BRAND_FREE_CAPABILITIES,
    features: [
      "Brand Creative OS, Brand DNA & Business Moments tracker",
      "2 GB governed brand asset library & company profile docs",
      "Up to 3 active studio briefs with 2 revision rounds each",
      "Pay-as-you-go access to KeedoHub Studio bespoke production quotes",
    ],
    studioServicesNote:
      "Workspace membership governs your Creative OS infrastructure and brief allowances. Individual bespoke production deliverables are quoted per scope.",
    downgradePolicy:
      "Your Brand DNA, products catalog, documents, projects, and delivered Studio files stay intact.",
  },
  {
    plan: "brand_pro",
    identityType: "brand",
    tier: "pro",
    availability: "active",
    purchasable: true,
    name: "Brand Pro",
    label: "Brand Pro",
    tagline: "Full creative department infrastructure with multi-collaborator governance and priority studio ops.",
    audienceDescription: "For brands operating as a coordinated creative department across campaigns, moments, and launches.",
    pricing: { monthlyUSD: 49, annualUSD: 490, monthlyNGN: 65000, annualNGN: 650000 },
    storageMB: 51200,
    generations: 1000,
    exports: 1000,
    productionRequests: 100,
    revisions: 5,
    capabilities: BRAND_PRO_CAPABILITIES,
    features: [
      "50 GB central Brand Library & versioned visual kits",
      "Multi-collaborator workspace roles, review links & Brand Kits",
      "Advanced Brand Documents (media kits, pitch decks, launch briefs)",
      "5 structured revision rounds & priority KeedoHub Studio turnaround",
      "Brand Creative Brain strategic advisory grounded in your Brand DNA",
    ],
    studioServicesNote:
      "Includes full creative ops infrastructure, governance, and priority producer intake. Individual Studio production deliverables are quoted per brief.",
    downgradePolicy:
      "When downgrading, all Brand DNA, moments, products, and past Studio deliverables remain accessible with zero data loss.",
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
    capabilities: [...BRAND_PRO_CAPABILITIES, ...ARTIST_PRO_CAPABILITIES],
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
    capabilities: [...BRAND_PRO_CAPABILITIES, ...ARTIST_PRO_CAPABILITIES],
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
    capabilities: ARTIST_PRO_CAPABILITIES,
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
    capabilities: [...BRAND_PRO_CAPABILITIES, ...ARTIST_PRO_CAPABILITIES],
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
    return {
      ...base,
      label: override?.label || base.label,
      tagline: override?.blurb || base.tagline,
      storageMB: typeof override?.storageMB === "number" && override.storageMB > 0 ? override.storageMB : base.storageMB,
      generations: typeof override?.generations === "number" && override.generations >= 0 ? override.generations : base.generations,
      exports: typeof override?.exports === "number" && override.exports >= 0 ? override.exports : base.exports,
      productionRequests:
        typeof override?.productionRequests === "number" && override.productionRequests > 0
          ? override.productionRequests
          : base.productionRequests,
      revisions: typeof override?.revisions === "number" && override.revisions > 0 ? override.revisions : base.revisions,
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

export function getDefaultCanonicalPlan(identity: IdentityType, tier: "free" | "pro"): CanonicalPlanCode {
  if (identity === "brand") {
    return tier === "pro" ? "brand_pro" : "brand_free";
  }
  return tier === "pro" ? "artist_pro" : "artist_free";
}

export function isPlanValidForIdentity(planCode: string, identity: IdentityType): planCode is CanonicalPlanCode {
  if (identity === "artist") {
    return planCode === "artist_free" || planCode === "artist_pro";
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

export function evaluateSubscriptionEntitlementState(params: {
  workspaceId: string;
  identityType: IdentityType;
  legacyMembershipTier?: unknown;
  subscription?: CanonicalSubscriptionRecord | null;
  platformPlanConfigs?: ProductionPlanConfigRecord[];
  now?: Date;
}): EvaluatedEntitlementState {
  const now = params.now || new Date();
  const nowMs = now.getTime();
  const identity: IdentityType = params.identityType === "brand" ? "brand" : "artist";
  const freePlan = getDefaultCanonicalPlan(identity, "free");
  const proPlan = getDefaultCanonicalPlan(identity, "pro");
  const catalog = buildMergedPlanCatalog(params.platformPlanConfigs);

  const sub = params.subscription;
  let effectiveTier: "free" | "pro" = "free";
  let effectiveStatus: SubscriptionStatus = "inactive";
  let inGracePeriod = false;
  let entitlementReason = "Active on Starter (Free) infrastructure plan.";
  let renewalSummary = "No paid billing cycle active.";
  let nextStatusIfExpired: SubscriptionStatus | undefined;

  if (sub) {
    effectiveStatus = sub.status;
    const override = sub.manualOverride;
    const overrideActive =
      override &&
      override.tier === "pro" &&
      (!override.expiresAt || new Date(override.expiresAt).getTime() > nowMs);

    if (sub.status === "suspended") {
      effectiveTier = "free";
      entitlementReason = "Paid subscription is suspended; workspace safely runs on Starter allowances with all data preserved.";
      renewalSummary = "Suspended by billing/admin action.";
    } else if (sub.status === "refunded") {
      effectiveTier = "free";
      entitlementReason = "Transaction was refunded; Pro entitlements were revoked and workspace assets remain safe.";
      renewalSummary = "Refunded — no active paid cycle.";
    } else if (overrideActive) {
      effectiveTier = "pro";
      entitlementReason = `Pro access granted by audited admin override (${override!.reason}).`;
      renewalSummary = override!.expiresAt
        ? `Manual override active until ${override!.expiresAt.slice(0, 10)}.`
        : "Manual override active (no expiration set).";
    } else if (sub.status === "active") {
      const periodEndMs = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : Infinity;
      if (periodEndMs > nowMs) {
        effectiveTier = sub.tier === "pro" ? "pro" : "free";
        entitlementReason = effectiveTier === "pro"
          ? "Active verified Pro subscription."
          : "Active on Starter (Free) plan.";
        renewalSummary = sub.cancelAtPeriodEnd && sub.currentPeriodEnd
          ? `Scheduled to downgrade at period end (${sub.currentPeriodEnd.slice(0, 10)}).`
          : sub.currentPeriodEnd
          ? `Active through ${sub.currentPeriodEnd.slice(0, 10)}.`
          : "Active subscription.";
      } else {
        effectiveTier = "free";
        effectiveStatus = "expired";
        nextStatusIfExpired = "expired";
        entitlementReason = "Billing period ended without renewal verification; downgraded safely to Starter allowances.";
        renewalSummary = `Expired on ${sub.currentPeriodEnd?.slice(0, 10) || "period end"}.`;
      }
    } else if (sub.status === "grace_period") {
      const graceEndMs = sub.gracePeriodEndsAt ? new Date(sub.gracePeriodEndsAt).getTime() : 0;
      if (graceEndMs > nowMs && sub.tier === "pro") {
        effectiveTier = "pro";
        inGracePeriod = true;
        entitlementReason = "Renewal payment requires attention — Pro access remains active during your grace window.";
        renewalSummary = `Grace window ends ${sub.gracePeriodEndsAt!.slice(0, 10)}. Verify payment to prevent pause.`;
      } else {
        effectiveTier = "free";
        effectiveStatus = "expired";
        nextStatusIfExpired = "expired";
        entitlementReason = "Grace period ended; workspace reverted to Starter allowances without losing files or briefs.";
        renewalSummary = "Grace window expired.";
      }
    } else if (sub.status === "cancelled") {
      const periodEndMs = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0;
      if (sub.cancelAtPeriodEnd && periodEndMs > nowMs && sub.tier === "pro") {
        effectiveTier = "pro";
        entitlementReason = "Cancellation scheduled; Pro entitlements remain active until the paid period finishes.";
        renewalSummary = `Access continues until ${sub.currentPeriodEnd!.slice(0, 10)}, then switches to Starter.`;
      } else {
        effectiveTier = "free";
        entitlementReason = "Subscription cancelled; Starter plan active with all projects and files preserved.";
        renewalSummary = sub.cancelledAt ? `Cancelled on ${sub.cancelledAt.slice(0, 10)}.` : "Cancelled.";
      }
    } else if (sub.status === "past_due") {
      const graceEndMs = sub.gracePeriodEndsAt ? new Date(sub.gracePeriodEndsAt).getTime() : 0;
      if (graceEndMs > nowMs && sub.tier === "pro") {
        effectiveTier = "pro";
        inGracePeriod = true;
        entitlementReason = "Payment is past due — temporary grace coverage active.";
        renewalSummary = `Complete payment verification before ${sub.gracePeriodEndsAt!.slice(0, 10)}.`;
      } else {
        effectiveTier = "free";
        entitlementReason = "Payment past due — Pro features paused until payment is verified. Your data stays safe.";
        renewalSummary = "Payment required to restore Pro access.";
      }
    } else if (sub.status === "pending") {
      effectiveTier = "free";
      entitlementReason = "Checkout is pending provider verification; Starter plan remains active until confirmed.";
      renewalSummary = "Awaiting payment verification.";
    } else {
      effectiveTier = "free";
      entitlementReason = "Subscription expired or inactive; Starter plan active.";
      renewalSummary = "No active paid period.";
    }
  } else if (params.legacyMembershipTier === "pro") {
    // Legacy workspace.settings.membershipTier === "pro" compatibility (e.g. direct admin/legacy workspaces prior to migration)
    effectiveTier = "pro";
    effectiveStatus = "active";
    entitlementReason = "Active Pro entitlement.";
    renewalSummary = "Server-managed Pro tier active.";
  }

  const effectivePlanCode = effectiveTier === "pro" ? proPlan : freePlan;
  const planSpec = catalog.find((p) => p.plan === effectivePlanCode) || catalog[0];

  return {
    workspaceId: params.workspaceId,
    identityType: identity,
    freePlanCode: freePlan,
    proPlanCode: proPlan,
    effectivePlanCode,
    effectiveTier,
    subscriptionStatus: effectiveStatus,
    hasPaidEntitlement: effectiveTier === "pro",
    inGracePeriod,
    cancelAtPeriodEnd: Boolean(sub?.cancelAtPeriodEnd),
    currentPeriodEnd: sub?.currentPeriodEnd,
    gracePeriodEndsAt: sub?.gracePeriodEndsAt,
    capabilities: planSpec.capabilities,
    limits: {
      storageMB: planSpec.storageMB,
      storageBytes: planSpec.storageMB * 1024 * 1024,
      generations: planSpec.generations,
      exports: planSpec.exports,
      productionRequests: planSpec.productionRequests,
      revisions: planSpec.revisions,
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
    const nextRecord: ProductionPlanConfigRecord & { pricing?: Partial<PlanPricingSpec> } = {
      plan: planKey,
      label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 80) : prev?.label || base?.label || planKey,
      blurb: typeof raw.blurb === "string" ? raw.blurb.trim().slice(0, 280) : prev?.blurb || base?.tagline || "",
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
        typeof raw.productionRequests === "number" && Number.isFinite(raw.productionRequests) && raw.productionRequests >= 1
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

    if (raw.pricing && typeof raw.pricing === "object") {
      const p = raw.pricing as Record<string, unknown>;
      const prevP = (prev as any)?.pricing || base?.pricing || { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 };
      nextRecord.pricing = {
        monthlyUSD: typeof p.monthlyUSD === "number" && p.monthlyUSD >= 0 ? Number(p.monthlyUSD) : prevP.monthlyUSD,
        annualUSD: typeof p.annualUSD === "number" && p.annualUSD >= 0 ? Number(p.annualUSD) : prevP.annualUSD,
        monthlyNGN: typeof p.monthlyNGN === "number" && p.monthlyNGN >= 0 ? Number(p.monthlyNGN) : prevP.monthlyNGN,
        annualNGN: typeof p.annualNGN === "number" && p.annualNGN >= 0 ? Number(p.annualNGN) : prevP.annualNGN,
      };
    } else if ((prev as any)?.pricing) {
      nextRecord.pricing = (prev as any).pricing;
    }

    map.set(planKey, nextRecord);
  }
  return Array.from(map.values());
}
