import type {
  ActivationMilestone,
  AdminLifecycleOverview,
  BrandCreativeProject,
  CmsBlogPost,
  ContextualGuidanceItem,
  CultureResourceDrop,
  GuidanceDismissalRecord,
  IdentityType,
  LifecycleContinueWorkItem,
  LifecycleEventRecord,
  LifecycleRecentDeliverableItem,
  LifecycleStateName,
  LifecycleStateRecord,
  LifecycleWorkspaceSummary,
  MembershipDiscoverySummary,
  OnboardingDraftRecord,
  UserCulturePreferences,
  WorkspaceNotificationPreferences,
} from "../../src/types";
import type {
  ArtistDNARecord,
  AssetRecord,
  BrandCoreRecord,
  BrandDNARecord,
  CreativeMemoryItemRecord,
  CreativeRequestRecord,
  GeneratedDocumentRecord,
  NotificationOutboxRecord,
  ProductionJobRecord,
  ProjectRecord,
  ReleaseRecord,
  SubscriptionRecord,
  UserRecord,
  WorkspaceRecord,
} from "../db";
import { buildMergedPlanCatalog, type CatalogPlanDefinition, type EvaluatedEntitlementState } from "./membershipBilling";

export const LIFECYCLE_STATES: readonly LifecycleStateName[] = [
  "registered",
  "onboarding_incomplete",
  "activated",
  "exploring",
  "active_project",
  "awaiting_customer_action",
  "awaiting_production",
  "deliverable_available",
  "dormant",
  "returning",
  "membership_eligible",
  "membership_active",
] as const;

export const DORMANCY_THRESHOLD_DAYS = 14;
export const DEFAULT_MAX_WEEKLY_LIFECYCLE_EMAILS = 2;

export interface WorkspaceLifecycleEvaluationInput {
  workspace: WorkspaceRecord;
  user?: UserRecord | null;
  onboardingDraft?: OnboardingDraftRecord | null;
  existingState?: LifecycleStateRecord | null;
  artistDna?: (ArtistDNARecord & Record<string, any>) | null;
  brandDna?: (BrandDNARecord & Record<string, any>) | null;
  brandCore?: BrandCoreRecord | null;
  releases: ReleaseRecord[];
  projects: ProjectRecord[];
  creativeRequests: CreativeRequestRecord[];
  productionJobs: ProductionJobRecord[];
  assets: AssetRecord[];
  generatedDocuments: GeneratedDocumentRecord[];
  memoryItems: CreativeMemoryItemRecord[];
  brandCreativeProjects: BrandCreativeProject[];
  culturePrefs?: UserCulturePreferences | null;
  entitlements: EvaluatedEntitlementState;
  usageMetrics: {
    storageBytesUsed: number;
    assetCount: number;
    requestsUsedThisCycle: number;
    activeRequestCount: number;
  };
  dismissals: GuidanceDismissalRecord[];
  publishedPosts: CmsBlogPost[];
  publishedDrops: CultureResourceDrop[];
  lifecycleEvents: LifecycleEventRecord[];
  now?: Date;
}

function nonEmpty(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
}

export function computeIdentityCompleteness(params: {
  identityType: IdentityType;
  workspace: WorkspaceRecord;
  artistDna?: (ArtistDNARecord & Record<string, any>) | null;
  brandDna?: (BrandDNARecord & Record<string, any>) | null;
  brandCore?: BrandCoreRecord | null;
}): { missingEssentialFields: string[]; completenessPct: number } {
  const { identityType, workspace, artistDna, brandDna, brandCore } = params;

  if (identityType === "artist") {
    const checks = [
      {
        label: "Artist or Stage Name",
        ok: nonEmpty(artistDna?.artistIdentity || artistDna?.artistName || artistDna?.stageName || workspace.name),
      },
      {
        label: "Genre / Sonic Direction",
        ok: nonEmpty(artistDna?.genre || artistDna?.soundDescription || workspace.genreOrNiche),
      },
      {
        label: "Artist Bio / Story",
        ok: nonEmpty(artistDna?.story || artistDna?.bio || workspace.bio),
      },
      {
        label: "Primary Goal",
        ok: nonEmpty(artistDna?.goals || (workspace.settings as any)?.primaryGoal),
      },
      {
        label: "Visual Direction",
        ok: nonEmpty(
          artistDna?.visualDirection ||
            artistDna?.visualPersonality ||
            artistDna?.creativeDirection?.visualMood ||
            artistDna?.creativeDirection?.preferredImagery ||
            artistDna?.creativeDirection?.directionNotes
        ),
      },
      {
        label: "Target Platforms",
        ok:
          (Array.isArray(artistDna?.platforms) && artistDna.platforms.length > 0) ||
          (Array.isArray((workspace.settings as any)?.platforms) &&
            (workspace.settings as any).platforms.length > 0),
      },
    ];
    const done = checks.filter((c) => c.ok).length;
    return {
      missingEssentialFields: checks.filter((c) => !c.ok).map((c) => c.label),
      completenessPct: Math.round((done / checks.length) * 100),
    };
  }

  const checks = [
    {
      label: "Brand Name",
      ok: nonEmpty(brandCore?.brandName || brandDna?.identity || workspace.name),
    },
    {
      label: "Industry / Category",
      ok: nonEmpty(brandCore?.industry || brandDna?.businessCategory || workspace.genreOrNiche),
    },
    {
      label: "Positioning / Bio",
      ok: nonEmpty(
        brandCore?.positioning?.positioningStatement ||
          brandCore?.positioning?.valueProposition ||
          brandDna?.positioning ||
          workspace.bio
      ),
    },
    {
      label: "Target Audience (ICP)",
      ok: nonEmpty(
        brandCore?.audience?.primaryICP ||
          brandDna?.audience ||
          (workspace.settings as any)?.targetAudience
      ),
    },
    {
      label: "Visual Direction & Palette",
      ok:
        (Array.isArray(brandCore?.colorPalette) && brandCore.colorPalette.length > 0) ||
        nonEmpty(brandCore?.visualDirection?.imageryGuidelines || brandDna?.visualIdentity),
    },
    {
      label: "Primary Channels",
      ok:
        (Array.isArray(brandDna?.platforms) && brandDna.platforms.length > 0) ||
        (Array.isArray((workspace.settings as any)?.platforms) &&
          (workspace.settings as any).platforms.length > 0),
    },
  ];
  const done = checks.filter((c) => c.ok).length;
  return {
    missingEssentialFields: checks.filter((c) => !c.ok).map((c) => c.label),
    completenessPct: Math.round((done / checks.length) * 100),
  };
}

export function evaluateActivationMilestones(
  input: WorkspaceLifecycleEvaluationInput
): {
  milestones: ActivationMilestone[];
  score: number;
  completedCount: number;
  totalCount: number;
  isActivated: boolean;
} {
  const { workspace, artistDna, brandDna, brandCore, releases, projects, creativeRequests, productionJobs, assets, generatedDocuments, memoryItems, brandCreativeProjects, culturePrefs } =
    input;
  const identity = workspace.identityType === "brand" ? "brand" : "artist";
  const completeness = computeIdentityCompleteness({
    identityType: identity,
    workspace,
    artistDna,
    brandDna,
    brandCore,
  });

  const onboardingCompleted = Boolean((workspace.settings as any)?.onboardingCompleted);
  const savedResourcesCount =
    (culturePrefs?.savedArticleSlugs?.length || 0) +
    (culturePrefs?.savedDropIds?.length || 0) +
    (culturePrefs?.savedRadarIds?.length || 0) +
    memoryItems.filter((m) => m.tags?.includes("culture-tool") || m.tags?.includes("handoff")).length;

  const hasStudioOrCreativeAction =
    creativeRequests.length > 0 ||
    productionJobs.length > 0 ||
    assets.length > 0 ||
    generatedDocuments.length > 0 ||
    brandCreativeProjects.length > 0;

  let milestones: ActivationMilestone[];

  if (identity === "artist") {
    const hasCoreArtistIdentity = onboardingCompleted || completeness.completenessPct >= 50;
    const hasReleaseOrProject = releases.some((r) => r.status !== "archived") || projects.length > 0;
    const hasCreativeBriefOrAsset = hasStudioOrCreativeAction;
    const hasVisualOrMemoryContext =
      nonEmpty(
        artistDna?.visualDirection ||
          artistDna?.visualPersonality ||
          artistDna?.creativeDirection?.visualMood ||
          artistDna?.creativeDirection?.preferredImagery ||
          artistDna?.creativeDirection?.directionNotes
      ) || memoryItems.length > 0;
    const hasSavedCultureOrTool = savedResourcesCount > 0;

    milestones = [
      {
        id: "artist_core_identity",
        title: "Initialize Artist Identity & Genre",
        description: "Set your artist name, sonic lane, and primary platforms in Artist DNA.",
        completed: hasCoreArtistIdentity,
        actionSection: "profile",
        actionLabel: "Open Artist DNA",
        weight: 25,
      },
      {
        id: "artist_first_release",
        title: "Create First Release or Active Project",
        description: "Register a single, EP, album, or workspace project to anchor your rollout.",
        completed: hasReleaseOrProject,
        actionSection: "releases",
        actionLabel: "Plan Release",
        weight: 25,
      },
      {
        id: "artist_creative_brief_or_asset",
        title: "Commission Studio Asset or Upload Master",
        description: "Submit a studio brief, artwork request, EPK doc request, or upload a catalog file.",
        completed: hasCreativeBriefOrAsset,
        actionSection: "requests",
        actionLabel: "Open Studio Requests",
        weight: 25,
      },
      {
        id: "artist_visual_memory",
        title: "Define Visual Direction & Memory",
        description: "Pin visual notes or Creative Memory so artwork and motion kits stay cohesive.",
        completed: hasVisualOrMemoryContext,
        actionSection: "profile",
        actionLabel: "Update Direction",
        weight: 15,
      },
      {
        id: "artist_culture_resource",
        title: "Save an Editorial Guide or Lab Output",
        description: "Save a Release Strategy playbook, Resource Drop, or interactive planner to your workspace.",
        completed: hasSavedCultureOrTool,
        actionSection: "home",
        actionLabel: "Explore KH / Culture",
        weight: 10,
      },
    ];
  } else {
    const hasCoreBrandIdentity = onboardingCompleted || completeness.completenessPct >= 50;
    const hasBrandDirection =
      nonEmpty(brandCore?.positioning?.positioningStatement || brandDna?.positioning) ||
      nonEmpty(brandCore?.audience?.primaryICP || brandDna?.audience);
    const hasProjectOrCampaign = projects.length > 0 || brandCreativeProjects.length > 0;
    const hasBriefOrDeliverable =
      creativeRequests.length > 0 ||
      productionJobs.length > 0 ||
      generatedDocuments.length > 0 ||
      assets.length > 0;
    const hasSavedCultureOrTool = savedResourcesCount > 0;

    milestones = [
      {
        id: "brand_core_identity",
        title: "Initialize Brand Profile & Industry",
        description: "Set your brand name, category, and core market channels in Brand DNA.",
        completed: hasCoreBrandIdentity,
        actionSection: "brand-profile",
        actionLabel: "Open Brand DNA",
        weight: 25,
      },
      {
        id: "brand_positioning_audience",
        title: "Lock Positioning & Target Audience",
        description: "Define who you serve and your primary value proposition for studio briefs.",
        completed: hasBrandDirection,
        actionSection: "brand-profile",
        actionLabel: "Refine Positioning",
        weight: 20,
      },
      {
        id: "brand_first_creative_action",
        title: "Launch a Creative Studio Kit or Project",
        description: "Start a campaign project or adapt an industry template in Creative Studio.",
        completed: hasProjectOrCampaign,
        actionSection: "creative-department",
        actionLabel: "Open Creative Studio",
        weight: 25,
      },
      {
        id: "brand_brief_or_doc",
        title: "Commission a Studio Brief or Document",
        description: "Submit a studio brief, request an executive profile, or upload brand assets.",
        completed: hasBriefOrDeliverable,
        actionSection: "requests",
        actionLabel: "Submit Brief",
        weight: 20,
      },
      {
        id: "brand_culture_resource",
        title: "Save a Brand Audit or Resource Drop",
        description: "Run the Brand Strategy Audit or bookmark an article from KH / Culture.",
        completed: hasSavedCultureOrTool,
        actionSection: "home",
        actionLabel: "Open Growth Lab",
        weight: 10,
      },
    ];
  }

  const score = milestones.reduce((acc, m) => acc + (m.completed ? m.weight : 0), 0);
  const completedCount = milestones.filter((m) => m.completed).length;
  // Defensible activation definition: core identity initialized + at least one meaningful workspace action (score >= 50)
  const isActivated =
    milestones[0].completed &&
    score >= 50 &&
    (milestones[1].completed || milestones[2].completed || hasStudioOrCreativeAction);

  return {
    milestones,
    score: Math.min(100, score),
    completedCount,
    totalCount: milestones.length,
    isActivated,
  };
}

export function deriveLifecycleState(
  input: WorkspaceLifecycleEvaluationInput
): {
  state: LifecycleStateName;
  reason: string;
  lastActivityAt: string;
  dormantSince?: string;
} {
  const now = input.now || new Date();
  const nowMs = now.getTime();
  const { workspace, onboardingDraft, existingState, creativeRequests, productionJobs, releases, projects, assets, generatedDocuments, brandCreativeProjects, entitlements, usageMetrics, lifecycleEvents } =
    input;

  const onboardingCompleted = Boolean((workspace.settings as any)?.onboardingCompleted);
  const onboardingSkipped = Boolean((workspace.settings as any)?.onboardingSkipped || onboardingDraft?.skipped);
  const activation = evaluateActivationMilestones(input);

  // Determine genuine latest activity timestamp across workspace entities
  const timestamps: number[] = [];
  const pushIso = (iso?: string) => {
    if (!iso) return;
    const ms = new Date(iso).getTime();
    if (Number.isFinite(ms)) timestamps.push(ms);
  };
  pushIso(workspace.updatedAt);
  pushIso(workspace.createdAt);
  pushIso(onboardingDraft?.updatedAt);
  for (const r of releases) pushIso(r.updatedAt || r.createdAt);
  for (const p of projects) pushIso(p.updatedAt || p.createdAt);
  for (const req of creativeRequests) pushIso(req.updatedAt || req.createdAt);
  for (const job of productionJobs) pushIso(job.updatedAt || job.createdAt);
  for (const a of assets) pushIso(a.createdAt);
  for (const g of generatedDocuments) pushIso(g.updatedAt || g.createdAt);
  for (const bcp of brandCreativeProjects) pushIso(bcp.updatedAt || bcp.createdAt);
  for (const ev of lifecycleEvents) pushIso(ev.createdAt);

  const latestActivityMs = timestamps.length > 0 ? Math.max(...timestamps) : nowMs;
  const lastActivityAt = new Date(latestActivityMs).toISOString();
  const daysSinceActivity = (nowMs - latestActivityMs) / (1000 * 60 * 60 * 24);

  // Check active workflow signals
  const jobsAwaitingClientReview = productionJobs.filter((j) =>
    ["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(String(j.status || "").toUpperCase())
  );
  const requestsNeedsClarification = creativeRequests.filter(
    (r: any) =>
      String(r.lifecycleStatus || r.status || "").toUpperCase() === "CLARIFICATION_REQUESTED" ||
      String(r.briefReadiness?.status || "") === "clarification_requested"
  );
  const deliveredJobs = productionJobs.filter(
    (j) => j.status === "DELIVERED" || j.status === "APPROVED"
  );
  const activeProduction = productionJobs.filter((j) =>
    ["QUEUED", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_QC", "INTERNAL_REVIEW", "REVISION_REQUESTED"].includes(
      String(j.status || "").toUpperCase()
    )
  );
  const openRequests = creativeRequests.filter(
    (r: any) =>
      !["DELIVERED", "COMPLETED", "CANCELLED"].includes(
        String(r.lifecycleStatus || r.status || "").toUpperCase()
      )
  );

  const storagePct =
    entitlements.limits.storageBytes > 0
      ? Math.round((usageMetrics.storageBytesUsed / entitlements.limits.storageBytes) * 100)
      : 0;
  const requestsPct =
    entitlements.limits.productionRequests > 0
      ? Math.round((usageMetrics.requestsUsedThisCycle / entitlements.limits.productionRequests) * 100)
      : 0;

  // 1. Returning from prior dormant state when recent activity happens within last 48h
  const hasRecentReturnEvent = lifecycleEvents.some(
    (e) =>
      e.eventType === "member.returned" &&
      nowMs - new Date(e.createdAt).getTime() <= 48 * 60 * 60 * 1000
  );
  if (
    hasRecentReturnEvent ||
    (existingState?.state === "dormant" && daysSinceActivity < 2)
  ) {
    return {
      state: "returning",
      reason: "Member resumed activity after an inactive window.",
      lastActivityAt,
    };
  }

  // 2. Paid membership active takes precedence for commercial lifecycle tracking unless awaiting urgent review/action?
  // Wait: prioritize action/delivery states if genuinely blocking, otherwise check dormancy/active work/membership.
  if (jobsAwaitingClientReview.length > 0 || requestsNeedsClarification.length > 0) {
    return {
      state: "awaiting_customer_action",
      reason:
        jobsAwaitingClientReview.length > 0
          ? `${jobsAwaitingClientReview.length} studio deliverable proof(s) awaiting client approval.`
          : `${requestsNeedsClarification.length} creative brief(s) awaiting client clarification.`,
      lastActivityAt,
    };
  }

  // 3. Dormant if >= 14 days with zero recent activity (and no pending review blocker)
  if (daysSinceActivity >= DORMANCY_THRESHOLD_DAYS) {
    return {
      state: "dormant",
      reason: `No workspace activity recorded in ${Math.floor(daysSinceActivity)} days.`,
      lastActivityAt,
      dormantSince: existingState?.dormantSince || now.toISOString(),
    };
  }

  // 4. Deliverable available if delivered assets/docs exist and nothing active in production
  if (
    (deliveredJobs.length > 0 || generatedDocuments.some((d) => d.downloadAllowed)) &&
    activeProduction.length === 0 &&
    openRequests.length === 0
  ) {
    return {
      state: "deliverable_available",
      reason: "Approved studio deliverables or generated documents are ready in your library.",
      lastActivityAt,
    };
  }

  // 5. Awaiting studio production
  if (activeProduction.length > 0 || openRequests.length > 0) {
    return {
      state: "awaiting_production",
      reason: `${Math.max(activeProduction.length, openRequests.length)} brief(s) or production job(s) in studio pipeline.`,
      lastActivityAt,
    };
  }

  // 6. Active paid Pro membership
  if (entitlements.hasPaidEntitlement) {
    return {
      state: "membership_active",
      reason: `Active ${entitlements.effectivePlanCode} membership with Pro capabilities.`,
      lastActivityAt,
    };
  }

  // 7. Membership eligible (Starter tier hitting >= 65% usage or using Pro-adjacent workflows)
  if (
    activation.isActivated &&
    (storagePct >= 65 || requestsPct >= 65 || brandCreativeProjects.length >= 3 || releases.length >= 2)
  ) {
    return {
      state: "membership_eligible",
      reason: "Activated workspace approaching Starter allowances or operating multi-project workflows.",
      lastActivityAt,
    };
  }

  // 8. Onboarding incomplete vs registered vs active_project vs activated vs exploring
  if (!onboardingCompleted && !activation.isActivated) {
    const hasStartedOnboarding =
      Boolean(onboardingDraft && (onboardingDraft.currentStep > 1 || onboardingDraft.skipped)) ||
      onboardingSkipped;
    return {
      state: hasStartedOnboarding ? "onboarding_incomplete" : "registered",
      reason: hasStartedOnboarding
        ? "Onboarding was started or skipped before foundational setup finished."
        : "Workspace registered; awaiting initial Creative OS onboarding.",
      lastActivityAt,
    };
  }

  if (projects.some((p) => p.status !== "completed") || releases.some((r) => r.status !== "cancelled" && r.status !== "archived") || brandCreativeProjects.length > 0) {
    return {
      state: "active_project",
      reason: "Workspace has active creative projects, releases, or studio kits in progress.",
      lastActivityAt,
    };
  }

  if (activation.isActivated) {
    return {
      state: "activated",
      reason: `Activated with ${activation.score}% milestone completion.`,
      lastActivityAt,
    };
  }

  return {
    state: "exploring",
    reason: "Onboarding completed; member is exploring tools and creative setup.",
    lastActivityAt,
  };
}

export function isGuidanceDismissed(
  dismissals: GuidanceDismissalRecord[],
  guidanceId: string,
  nowMs: number = Date.now()
): boolean {
  const match = dismissals.find((d) => d.guidanceId === guidanceId);
  if (!match) return false;
  if (match.action === "dismissed" || match.action === "completed") return true;
  if (match.action === "snoozed" && match.snoozeUntil) {
    return new Date(match.snoozeUntil).getTime() > nowMs;
  }
  return false;
}

export function buildContextualGuidance(
  input: WorkspaceLifecycleEvaluationInput,
  derivedState: LifecycleStateName
): ContextualGuidanceItem[] {
  const nowMs = (input.now || new Date()).getTime();
  const { workspace, dismissals, releases, projects, creativeRequests, productionJobs, generatedDocuments, culturePrefs, entitlements, usageMetrics, publishedDrops, publishedPosts, onboardingDraft } =
    input;
  const identity = workspace.identityType === "brand" ? "brand" : "artist";
  const completeness = computeIdentityCompleteness({
    identityType: identity,
    workspace,
    artistDna: input.artistDna,
    brandDna: input.brandDna,
    brandCore: input.brandCore,
  });

  const candidates: ContextualGuidanceItem[] = [];

  // 1. Unfinished onboarding prompt
  if (
    !((workspace.settings as any)?.onboardingCompleted) ||
    Boolean((workspace.settings as any)?.onboardingSkipped)
  ) {
    candidates.push({
      id: "guidance_resume_onboarding",
      category: "onboarding",
      priority: 100,
      title: onboardingDraft?.skipped
        ? "Finish setting up your Creative OS identity"
        : "Complete your quick Creative OS setup",
      summary:
        identity === "artist"
          ? "Add your genre, primary release goal, and visual direction so Studio briefs auto-populate cleanly."
          : "Confirm your industry, positioning, and ideal customer so Brand Studio kits adapt automatically.",
      reason: "Core workspace onboarding has not been marked complete yet.",
      ctaLabel: "Resume Setup",
      targetSection: "__open_onboarding__",
      dismissible: true,
      badge: "Setup",
    });
  }

  // 2. Client review / clarification urgent attention
  const reviewJob = productionJobs.find((j) =>
    ["CLIENT_REVIEW", "IN_REVIEW", "AWAITING_REVIEW"].includes(String(j.status || "").toUpperCase())
  );
  if (reviewJob) {
    candidates.push({
      id: `guidance_review_${reviewJob.id}`,
      category: "review",
      priority: 98,
      title: `Review deliverable proof: ${reviewJob.serviceName}`,
      summary: "A studio production proof is ready for your approval or structured revision feedback.",
      reason: `Production job status is ${reviewJob.status.replace(/_/g, " ")}.`,
      ctaLabel: "Open Review Room",
      targetSection: "review",
      entityId: reviewJob.id,
      dismissible: false,
      badge: "Action Needed",
    });
  }

  const clarificationReq = creativeRequests.find(
    (r: any) =>
      String(r.lifecycleStatus || r.status || "").toUpperCase() === "CLARIFICATION_REQUESTED"
  );
  if (clarificationReq) {
    candidates.push({
      id: `guidance_clarify_${clarificationReq.id}`,
      category: "review",
      priority: 97,
      title: `Clarification requested on "${clarificationReq.title}"`,
      summary: "Studio producers asked for additional detail before moving your brief into production.",
      reason: "Brief clarification status is open in your Studio Requests queue.",
      ctaLabel: "Reply to Brief",
      targetSection: "requests",
      entityId: clarificationReq.id,
      dismissible: false,
      badge: "Clarification",
    });
  }

  // 3. Identity DNA missing essential fields
  if (completeness.missingEssentialFields.length > 0) {
    candidates.push({
      id: `guidance_dna_${identity}`,
      category: "activation",
      priority: 82,
      title:
        identity === "artist"
          ? `Add ${completeness.missingEssentialFields[0]} to Artist DNA`
          : `Complete ${completeness.missingEssentialFields[0]} in Brand DNA`,
      summary: `Your identity profile is ${completeness.completenessPct}% calibrated. Filling missing context eliminates repeated briefing questions.`,
      reason: `Missing fields detected: ${completeness.missingEssentialFields.slice(0, 3).join(", ")}.`,
      ctaLabel: identity === "artist" ? "Update Artist DNA" : "Update Brand DNA",
      targetSection: identity === "artist" ? "profile" : "brand-profile",
      dismissible: true,
      badge: `${completeness.completenessPct}% DNA`,
    });
  }

  // 4. First workflow action guidance (identity-strict)
  if (identity === "artist" && releases.length === 0) {
    candidates.push({
      id: "guidance_artist_first_release",
      category: "activation",
      priority: 88,
      title: "Register your next Single, EP, or Album",
      summary: "Unlock KeedoHub's cover-first rollout timeline, audio LUFS checks, and asset kits.",
      reason: "No active releases exist in this Artist workspace yet.",
      ctaLabel: "Create Release",
      targetSection: "releases",
      dismissible: true,
      badge: "First Value",
    });
  } else if (identity === "brand" && projects.length === 0 && input.brandCreativeProjects.length === 0) {
    candidates.push({
      id: "guidance_brand_creative_studio",
      category: "activation",
      priority: 88,
      title: "Launch your first on-brand Campaign Kit",
      summary: "Generate industry-tuned visual layouts and multi-format campaign assets inside Creative Studio.",
      reason: "No Brand Creative projects or studio campaigns have been started yet.",
      ctaLabel: "Open Creative Studio",
      targetSection: "creative-department",
      dismissible: true,
      badge: "First Value",
    });
  }

  // 5. Recent document ready to download
  const approvedDoc = generatedDocuments.find((d) => d.downloadAllowed);
  if (approvedDoc) {
    candidates.push({
      id: `guidance_doc_${approvedDoc.id}`,
      category: "continuation",
      priority: 75,
      title: `Approved document ready: ${approvedDoc.title}`,
      summary: "Open Documents Hub to review or export your authorized deliverable.",
      reason: "An approved document with active download permissions is in your workspace.",
      ctaLabel: "Open Documents",
      targetSection: "documents",
      entityId: approvedDoc.id,
      dismissible: true,
      badge: "Document",
    });
  }

  // 6. Contextual KH / Culture tool & drop guidance (track-matched)
  const matchingDrop = publishedDrops.find(
    (d) => (d.track === "all" || d.track === identity) && !(culturePrefs?.savedDropIds || []).includes(d.id)
  );
  if (matchingDrop) {
    candidates.push({
      id: `guidance_drop_${matchingDrop.id}`,
      category: "resource",
      priority: 60,
      title: `Resource Drop: ${matchingDrop.title}`,
      summary: matchingDrop.summary,
      reason: `Matched to ${identity === "artist" ? "Artist OS" : "Brand OS"} workflows in KH / Culture.`,
      ctaLabel: "View in Culture",
      targetTab: "journal",
      targetSlug: matchingDrop.id,
      dismissible: true,
      badge: "Resource",
    });
  }

  const matchingArticle = publishedPosts.find(
    (p) =>
      p.status === "published" &&
      (p.pillar === "creative_intelligence" || p.pillar === identity) &&
      !(culturePrefs?.savedArticleSlugs || []).includes(p.slug)
  );
  if (matchingArticle) {
    candidates.push({
      id: `guidance_article_${matchingArticle.slug}`,
      category: "editorial",
      priority: 52,
      title: matchingArticle.title,
      summary: matchingArticle.excerpt,
      reason: `Editorial intelligence aligned with your ${identity} workspace.`,
      ctaLabel: "Read Guide",
      targetTab: "journal",
      targetSlug: matchingArticle.slug,
      dismissible: true,
      badge: "KH / Culture",
    });
  }

  // 7. Contextual Membership upgrade guidance ONLY when genuinely relevant (not forced)
  const requestsPct =
    entitlements.limits.productionRequests > 0
      ? Math.round((usageMetrics.requestsUsedThisCycle / entitlements.limits.productionRequests) * 100)
      : 0;
  const storagePct =
    entitlements.limits.storageBytes > 0
      ? Math.round((usageMetrics.storageBytesUsed / entitlements.limits.storageBytes) * 100)
      : 0;

  if (!entitlements.hasPaidEntitlement && (derivedState === "membership_eligible" || requestsPct >= 65 || storagePct >= 65)) {
    candidates.push({
      id: "guidance_membership_headroom",
      category: "membership",
      priority: 70,
      title: `Expand your ${identity === "artist" ? "Artist" : "Brand"} OS capacity`,
      summary: `You have used ${Math.max(requestsPct, storagePct)}% of a Starter cycle limit. Pro unlocks 50 GB vault storage, 5 revision rounds, and Pro workflows.`,
      reason: `Usage threshold reached (${requestsPct}% briefs, ${storagePct}% vault storage).`,
      ctaLabel: "Compare Plans",
      targetSection: "membership",
      dismissible: true,
      badge: "Membership",
    });
  }

  return candidates
    .filter((item) => !item.dismissible || !isGuidanceDismissed(dismissals, item.id, nowMs))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6);
}

export function buildWorkspaceLifecycleSummary(
  input: WorkspaceLifecycleEvaluationInput
): LifecycleWorkspaceSummary {
  const now = input.now || new Date();
  const identity: IdentityType = input.workspace.identityType === "brand" ? "brand" : "artist";
  const activation = evaluateActivationMilestones(input);
  const derived = deriveLifecycleState(input);
  const completeness = computeIdentityCompleteness({
    identityType: identity,
    workspace: input.workspace,
    artistDna: input.artistDna,
    brandDna: input.brandDna,
    brandCore: input.brandCore,
  });

  const existing = input.existingState;
  const prevState = existing?.state;
  const nowIso = now.toISOString();
  const transitionHistory = [...(existing?.transitionHistory || [])];
  if (!existing || prevState !== derived.state) {
    transitionHistory.unshift({
      from: prevState || null,
      to: derived.state,
      reason: derived.reason,
      triggerEvent: existing ? "lifecycle.evaluated" : "lifecycle.initialized",
      at: nowIso,
    });
  }

  const lifecycle: LifecycleStateRecord = {
    id: existing?.id || `lcs_${input.workspace.id}`,
    workspaceId: input.workspace.id,
    userId: existing?.userId || input.workspace.ownerId,
    identityType: identity,
    state: derived.state,
    previousState: prevState && prevState !== derived.state ? prevState : existing?.previousState,
    activationScore: activation.score,
    isActivated: activation.isActivated,
    activatedAt: existing?.activatedAt || (activation.isActivated ? nowIso : undefined),
    milestonesCompleted: activation.milestones.filter((m) => m.completed).map((m) => m.id),
    lastTransitionReason: derived.reason,
    stateEnteredAt: !existing || prevState !== derived.state ? nowIso : existing.stateEnteredAt,
    lastMemberActivityAt: derived.lastActivityAt,
    dormantSince: derived.dormantSince,
    transitionHistory: transitionHistory.slice(0, 25),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  // Continue unfinished work items (real workspace items only)
  const continueWork: LifecycleContinueWorkItem[] = [];
  for (const job of input.productionJobs) {
    if (job.status === "CLIENT_REVIEW" || job.status === "REVISION_REQUESTED") {
      continueWork.push({
        id: job.id,
        kind: "review",
        title: job.serviceName,
        subtitle: "Proof ready for review in Review Room",
        status: job.status,
        targetSection: "review",
        entityId: job.id,
        updatedAt: job.updatedAt || job.createdAt,
      });
    }
  }
  for (const req of input.creativeRequests) {
    const st = String((req as any).lifecycleStatus || req.status || "").toUpperCase();
    if (!["DELIVERED", "COMPLETED", "CANCELLED"].includes(st)) {
      continueWork.push({
        id: req.id,
        kind: "request",
        title: req.title,
        subtitle: "Studio production brief",
        status: st || "SUBMITTED",
        targetSection: "requests",
        entityId: req.id,
        updatedAt: req.updatedAt || req.createdAt,
      });
    }
  }
  if (identity === "artist") {
    for (const rel of input.releases) {
      if (rel.status !== "cancelled" && rel.status !== "archived") {
        continueWork.push({
          id: rel.id,
          kind: "release",
          title: rel.title,
          subtitle: `${rel.releaseType.toUpperCase()} rollout`,
          status: rel.status,
          targetSection: "releases",
          entityId: rel.id,
          updatedAt: rel.updatedAt || rel.createdAt,
        });
      }
    }
  } else {
    for (const bcp of input.brandCreativeProjects) {
      continueWork.push({
        id: bcp.id,
        kind: "creative_project",
        title: bcp.title,
        subtitle: `Creative Studio (${bcp.activeFormatId})`,
        status: bcp.exportCount > 0 ? "exported" : "active",
        targetSection: "creative-department",
        entityId: bcp.id,
        updatedAt: bcp.updatedAt || bcp.createdAt,
      });
    }
  }
  for (const proj of input.projects) {
    if (proj.status !== "completed") {
      continueWork.push({
        id: proj.id,
        kind: "project",
        title: proj.title,
        subtitle: proj.category || "Workspace project",
        status: proj.status,
        targetSection: "projects",
        entityId: proj.id,
        updatedAt: proj.updatedAt || proj.createdAt,
      });
    }
  }
  continueWork.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  // Recent deliverables (assets + approved docs)
  const recentDeliverables: LifecycleRecentDeliverableItem[] = [
    ...input.generatedDocuments
      .filter((d) => d.downloadAllowed)
      .map((d) => ({
        id: d.id,
        title: d.title,
        kind: "document" as const,
        format: d.pageFormat,
        createdAt: d.updatedAt || d.createdAt,
        targetSection: "documents",
      })),
    ...input.assets.map((a) => ({
      id: a.id,
      title: a.name,
      kind: "asset" as const,
      url: a.url,
      format: a.category || a.assetKind || "asset",
      createdAt: a.createdAt,
      targetSection: "library",
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  const savedArticleSlugs = new Set(input.culturePrefs?.savedArticleSlugs || []);
  const savedDropIds = new Set(input.culturePrefs?.savedDropIds || []);
  const savedArticles = input.publishedPosts
    .filter((p) => savedArticleSlugs.has(p.slug))
    .slice(0, 6)
    .map((p) => ({ id: p.id, slug: p.slug, title: p.title, category: p.pillarLabel || p.pillar }));
  const savedDrops = input.publishedDrops
    .filter((d) => savedDropIds.has(d.id))
    .slice(0, 6)
    .map((d) => ({ id: d.id, title: d.title, resourceType: d.category || d.format }));

  const storagePct =
    input.entitlements.limits.storageBytes > 0
      ? Math.min(100, Math.round((input.usageMetrics.storageBytesUsed / input.entitlements.limits.storageBytes) * 100))
      : 0;
  const requestsPct =
    input.entitlements.limits.productionRequests > 0
      ? Math.min(100, Math.round((input.usageMetrics.requestsUsedThisCycle / input.entitlements.limits.productionRequests) * 100))
      : 0;

  const upgradeRecommended =
    !input.entitlements.hasPaidEntitlement &&
    (storagePct >= 65 || requestsPct >= 65 || derived.state === "membership_eligible");

  const guidance = buildContextualGuidance(input, derived.state);
  const bannerDismissed = isGuidanceDismissed(
    input.dismissals,
    "activation_checklist_banner",
    now.getTime()
  );

  return {
    lifecycle,
    activation: {
      ...activation,
      bannerDismissed,
    },
    onboarding: {
      completed: Boolean((input.workspace.settings as any)?.onboardingCompleted),
      skipped: Boolean((input.workspace.settings as any)?.onboardingSkipped || input.onboardingDraft?.skipped),
      currentStep: input.onboardingDraft?.currentStep || 1,
      hasDraft: Boolean(input.onboardingDraft && !input.onboardingDraft.completed),
      missingEssentialFields: completeness.missingEssentialFields,
      completenessPct: completeness.completenessPct,
    },
    guidance,
    continueWork: continueWork.slice(0, 6),
    recentDeliverables,
    savedCulture: {
      savedArticles,
      savedDrops,
      followedFranchises: input.culturePrefs?.followedFranchises || [],
    },
    membershipContext: {
      effectiveTier: input.entitlements.effectiveTier,
      effectivePlanCode: input.entitlements.effectivePlanCode,
      planLabel:
        input.entitlements.effectivePlanCode === "artist_premier"
          ? "Artist Premier"
          : input.entitlements.effectivePlanCode === "artist_pro"
          ? "Artist Pro"
          : input.entitlements.effectivePlanCode === "brand_pro"
          ? "Brand Pro"
          : identity === "brand"
          ? "Brand Starter"
          : "Legacy Free",
      usage: {
        storagePct,
        requestsPct,
        generationsPct: 0,
        exportsPct: 0,
      },
      upgradeRecommended,
      upgradeReason: upgradeRecommended
        ? requestsPct >= 65
          ? `Using ${requestsPct}% of monthly Starter studio brief allowance.`
          : storagePct >= 65
          ? `Using ${storagePct}% of Starter vault storage.`
          : "Eligible for Pro Creative OS tools, 50 GB vault storage, and 5 revision rounds."
        : undefined,
      proValueHighlights:
        identity === "artist"
          ? [
              "50 GB master audio & release asset vault",
              "Pro EPK packaging, motion tools & bulk DSP exports",
              "5 revision rounds + priority Studio queue",
            ]
          : [
              "50 GB governed Brand Library & multi-format packs",
              "Pro pitch decks, brand profiles & team review flows",
              "5 revision rounds + priority Studio queue",
            ],
    },
  };
}

export function buildMembershipDiscoverySummary(params: {
  workspaceId: string;
  identityType: IdentityType;
  entitlements: EvaluatedEntitlementState;
  usageMetrics: {
    storageBytesUsed: number;
    requestsUsedThisCycle: number;
    generationsUsed?: number;
    exportsUsed?: number;
  };
  platformPlanConfigs?: any[];
}): MembershipDiscoverySummary {
  const { workspaceId, identityType, entitlements, usageMetrics, platformPlanConfigs } = params;
  const identity: IdentityType = identityType === "brand" ? "brand" : "artist";
  const catalog: CatalogPlanDefinition[] = buildMergedPlanCatalog(platformPlanConfigs, identity);

  const storagePct =
    entitlements.limits.storageBytes > 0
      ? Math.min(100, Math.round((usageMetrics.storageBytesUsed / entitlements.limits.storageBytes) * 100))
      : 0;
  const requestsPct =
    entitlements.limits.productionRequests > 0
      ? Math.min(100, Math.round((usageMetrics.requestsUsedThisCycle / entitlements.limits.productionRequests) * 100))
      : 0;
  const generationsPct =
    entitlements.limits.generations > 0
      ? Math.min(100, Math.round(((usageMetrics.generationsUsed || 0) / entitlements.limits.generations) * 100))
      : 0;
  const exportsPct =
    entitlements.limits.exports > 0
      ? Math.min(100, Math.round(((usageMetrics.exportsUsed || 0) / entitlements.limits.exports) * 100))
      : 0;

  const nearLimitReasons: string[] = [];
  if (storagePct >= 70) nearLimitReasons.push(`Vault storage at ${storagePct}% of current plan.`);
  if (requestsPct >= 70) nearLimitReasons.push(`Monthly Studio brief quota at ${requestsPct}%.`);
  if (generationsPct >= 70) nearLimitReasons.push(`Creative generations at ${generationsPct}%.`);
  if (exportsPct >= 70) nearLimitReasons.push(`Export volume at ${exportsPct}%.`);

  return {
    workspaceId,
    identityType: identity,
    effectiveTier: entitlements.effectiveTier,
    effectivePlanCode: entitlements.effectivePlanCode,
    plans: catalog.map((p) => ({
      plan: p.plan,
      name: p.name,
      tier: p.tier,
      availability: p.availability,
      purchasable: p.purchasable,
      tagline: p.tagline,
      storageMB: p.storageMB,
      generations: p.generations,
      exports: p.exports,
      productionRequests: p.productionRequests,
      revisions: p.revisions,
      pricing: p.pricing,
      features: p.features,
    })),
    breakdown: {
      includedInCurrentPlan:
        identity === "artist"
          ? [
              { label: "Artist DNA & Creative Memory", detail: "Persistent artist identity, sonic direction, and creative memory pins." },
              { label: "Release Rollout Tracker", detail: "Manage release dates, tasks, asset vault, and 3000px artwork specs." },
              { label: "Documents & Starter Studio Briefs", detail: `Up to ${entitlements.limits.productionRequests} studio briefs/cycle and ${entitlements.limits.revisions} revision rounds.` },
            ]
          : [
              { label: "Brand DNA & Business Moments", detail: "Centralized brand voice, positioning, products catalog, and moment tracking." },
              { label: "Creative Studio Starter Access", detail: `Up to ${entitlements.limits.generations} generations and ${entitlements.limits.exports} exports per cycle.` },
              { label: "Governed Documents & Briefs", detail: `Up to ${entitlements.limits.productionRequests} studio briefs/cycle and ${entitlements.limits.revisions} revision rounds.` },
            ],
      unlockedWithPro:
        identity === "artist"
          ? [
              { label: "50 GB Master Asset Vault", detail: "25x storage expansion for high-resolution stems, masters, and video loops." },
              { label: "Pro EPK, Motion & Bulk Export", detail: "Unlock Pro templates, multi-format DSP asset packs, and priority intake." },
              { label: "5 Structured Revision Rounds", detail: "Expanded feedback cycles per Studio production job and higher brief volume." },
            ]
          : [
              { label: "50 GB Brand Vault & Batch Packs", detail: "Generate coordinated multi-format campaign packs and batch exports." },
              { label: "Executive Decks & Pro Documents", detail: "Unlock Pro company profiles, sponsorship decks, and pitch documentation." },
              { label: "5 Structured Revision Rounds", detail: "Expanded feedback cycles per Studio production job + priority producer routing." },
            ],
      bespokeStudioServices: [
        {
          label: "Custom Human-Directed Production",
          detail: "Bespoke cover artwork, motion teasers, campaign shoots, and executive decks are quoted transparently per brief.",
        },
        {
          label: "Independent from Self-Serve Subscription",
          detail: "Membership equips your Creative OS infrastructure and allowances; commissioned Studio deliverables are approved and invoiced by scope.",
        },
      ],
      futureExpansionRoadmap: [
        { label: "Team & Agency Multi-Seat Governance", detail: "Shared internal seats, multi-client workspace switching, and approval routing (Coming Soon)." },
        { label: "Label & Enterprise Roster Ops", detail: "Multi-artist release calendars, dedicated pods, and SAML/SSO (Coming Soon)." },
      ],
    },
    usageHeadroom: {
      storagePct,
      requestsPct,
      generationsPct,
      exportsPct,
      nearLimitReasons,
    },
  };
}

export function evaluateRetentionNotificationEligibility(params: {
  prefs: WorkspaceNotificationPreferences;
  userEmail?: string;
  outboxRecords: NotificationOutboxRecord[];
  now?: Date;
}): {
  allowedInApp: boolean;
  allowedEmail: boolean;
  suppressionReason?: string;
  recentWeeklyEmailsCount: number;
} {
  const nowMs = (params.now || new Date()).getTime();
  const oneWeekAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;

  if (params.prefs.unsubscribedAt) {
    return {
      allowedInApp: false,
      allowedEmail: false,
      suppressionReason: "suppressed:unsubscribed",
      recentWeeklyEmailsCount: 0,
    };
  }
  if (params.prefs.quietMode) {
    return {
      allowedInApp: false,
      allowedEmail: false,
      suppressionReason: "suppressed:quiet_mode",
      recentWeeklyEmailsCount: 0,
    };
  }

  const allowedInApp = Boolean(params.prefs.lifecycleUpdates);
  const recentWeeklyEmailsCount = params.outboxRecords.filter((o) => {
    if (o.channel !== "email") return false;
    if (!String(o.eventType || "").startsWith("lifecycle.") && !String(o.eventType || "").startsWith("retention.")) {
      return false;
    }
    const createdMs = new Date(o.createdAt).getTime();
    return Number.isFinite(createdMs) && createdMs >= oneWeekAgoMs;
  }).length;

  const maxPerWeek = Math.max(
    0,
    Math.min(7, Number(params.prefs.maxWeeklyLifecycleEmails ?? DEFAULT_MAX_WEEKLY_LIFECYCLE_EMAILS))
  );

  if (!params.prefs.emailNotifications || params.prefs.weeklyDigestOptIn === false || params.prefs.digestFrequency === "off") {
    return {
      allowedInApp,
      allowedEmail: false,
      suppressionReason: "suppressed:email_preferences_disabled",
      recentWeeklyEmailsCount,
    };
  }
  if (!params.userEmail) {
    return {
      allowedInApp,
      allowedEmail: false,
      suppressionReason: "suppressed:missing_email",
      recentWeeklyEmailsCount,
    };
  }
  if (recentWeeklyEmailsCount >= maxPerWeek) {
    return {
      allowedInApp,
      allowedEmail: false,
      suppressionReason: "suppressed:weekly_frequency_cap",
      recentWeeklyEmailsCount,
    };
  }

  return {
    allowedInApp,
    allowedEmail: true,
    recentWeeklyEmailsCount,
  };
}

export function buildAdminLifecycleOverview(params: {
  users: UserRecord[];
  workspaces: WorkspaceRecord[];
  lifecycleStates: LifecycleStateRecord[];
  lifecycleEvents: LifecycleEventRecord[];
  onboardingDrafts: OnboardingDraftRecord[];
  subscriptions: SubscriptionRecord[];
  releases: ReleaseRecord[];
  projects: ProjectRecord[];
  creativeRequests: CreativeRequestRecord[];
  generatedDocuments: GeneratedDocumentRecord[];
  brandCreativeProjects: BrandCreativeProject[];
  outboxHealth: {
    providerReadiness: string;
    activeProvider: string;
    workerActive: boolean;
    stats: {
      totalOutbox: number;
      delivered: number;
      failed: number;
      deadLetter: number;
      pending: number;
      disabled: number;
    };
  };
  optedOutWorkspaces: number;
}): AdminLifecycleOverview {
  const {
    users,
    workspaces,
    lifecycleStates,
    lifecycleEvents,
    onboardingDrafts,
    subscriptions,
    releases,
    projects,
    creativeRequests,
    generatedDocuments,
    brandCreativeProjects,
    outboxHealth,
    optedOutWorkspaces,
  } = params;

  const totalWorkspaces = workspaces.length;
  const artistWorkspaces = workspaces.filter((w) => w.identityType === "artist").length;
  const brandWorkspaces = workspaces.filter((w) => w.identityType === "brand").length;

  const stateByWs = new Map<string, LifecycleStateRecord>();
  for (const s of lifecycleStates) {
    stateByWs.set(s.workspaceId, s);
  }

  const onboardingCompleted = workspaces.filter((w) => Boolean((w.settings as any)?.onboardingCompleted)).length;
  const onboardingSkipped = workspaces.filter(
    (w) =>
      Boolean((w.settings as any)?.onboardingSkipped) ||
      onboardingDrafts.some((d) => d.workspaceId === w.id && d.skipped && !d.completed)
  ).length;
  const onboardingIncomplete = Math.max(0, totalWorkspaces - onboardingCompleted);
  const onboardingCompletionRatePct =
    totalWorkspaces > 0 ? Math.round((onboardingCompleted / totalWorkspaces) * 100) : 0;

  const activatedWorkspaces = lifecycleStates.filter((s) => s.isActivated).length;
  const activationRatePct =
    totalWorkspaces > 0 ? Math.round((activatedWorkspaces / totalWorkspaces) * 100) : 0;
  const dormantWorkspaces = lifecycleStates.filter((s) => s.state === "dormant").length;
  const returningWorkspaces = lifecycleStates.filter((s) => s.state === "returning").length;
  const activeMembershipWorkspaces = lifecycleStates.filter((s) => s.state === "membership_active").length;
  const membershipEligibleWorkspaces = lifecycleStates.filter((s) => s.state === "membership_eligible").length;

  const stateDistribution = LIFECYCLE_STATES.map((state) => {
    const matching = lifecycleStates.filter((s) => s.state === state);
    return {
      state,
      count: matching.length,
      artistCount: matching.filter((s) => s.identityType === "artist").length,
      brandCount: matching.filter((s) => s.identityType === "brand").length,
    };
  });

  const withCreativeAction = workspaces.filter(
    (w) =>
      creativeRequests.some((r) => r.workspaceId === w.id) ||
      releases.some((r) => r.workspaceId === w.id) ||
      projects.some((p) => p.workspaceId === w.id) ||
      brandCreativeProjects.some((b) => b.workspaceId === w.id)
  ).length;

  const pct = (count: number) => (totalWorkspaces > 0 ? Math.round((count / totalWorkspaces) * 100) : 0);

  const activationFunnel = [
    { stage: "Registered Workspaces", count: totalWorkspaces, ratePct: totalWorkspaces > 0 ? 100 : 0 },
    { stage: "Onboarding Completed", count: onboardingCompleted, ratePct: pct(onboardingCompleted) },
    { stage: "First Creative Action", count: withCreativeAction, ratePct: pct(withCreativeAction) },
    { stage: "Activated (Milestone >= 50%)", count: activatedWorkspaces, ratePct: pct(activatedWorkspaces) },
    { stage: "Active Pro Subscription", count: activeMembershipWorkspaces, ratePct: pct(activeMembershipWorkspaces) },
  ];

  const distinctWs = (rows: Array<{ workspaceId: string }>) => new Set(rows.map((r) => r.workspaceId)).size;
  const featureAdoption = [
    { feature: "Releases (Artist OS)", workspacesUsing: distinctWs(releases), adoptionRatePct: artistWorkspaces > 0 ? Math.round((distinctWs(releases) / artistWorkspaces) * 100) : 0 },
    { feature: "Creative Studio Kits (Brand OS)", workspacesUsing: distinctWs(brandCreativeProjects), adoptionRatePct: brandWorkspaces > 0 ? Math.round((distinctWs(brandCreativeProjects) / brandWorkspaces) * 100) : 0 },
    { feature: "Studio Production Requests", workspacesUsing: distinctWs(creativeRequests), adoptionRatePct: pct(distinctWs(creativeRequests)) },
    { feature: "Workspace Projects", workspacesUsing: distinctWs(projects), adoptionRatePct: pct(distinctWs(projects)) },
    { feature: "Generated Business Docs", workspacesUsing: distinctWs(generatedDocuments), adoptionRatePct: pct(distinctWs(generatedDocuments)) },
  ];

  // Conversion attribution grouped by explicit attribution source on recorded lifecycle events
  const proWorkspaceIds = new Set(
    subscriptions
      .filter((s) => (s.tier === "pro" || s.tier === "premier") && s.status === "active")
      .map((s) => s.workspaceId)
  );
  const sourceGroups = new Map<string, { events: number; wsIds: Set<string> }>();
  for (const ev of lifecycleEvents) {
    const src =
      ev.attribution?.channel ||
      ev.attribution?.toolId ||
      ev.attribution?.cultureSlug ||
      ev.source ||
      "direct_workspace";
    const entry = sourceGroups.get(src) || { events: 0, wsIds: new Set<string>() };
    entry.events += 1;
    if (ev.workspaceId) entry.wsIds.add(ev.workspaceId);
    sourceGroups.set(src, entry);
  }
  const conversionAttribution = Array.from(sourceGroups.entries())
    .map(([source, g]) => {
      let activated = 0;
      let proCount = 0;
      for (const wsId of g.wsIds) {
        if (stateByWs.get(wsId)?.isActivated) activated++;
        if (proWorkspaceIds.has(wsId)) proCount++;
      }
      return {
        source,
        events: g.events,
        activatedWorkspaces: activated,
        proSubscriptions: proCount,
      };
    })
    .sort((a, b) => b.events - a.events)
    .slice(0, 10);

  const frequencyCappedEvents = lifecycleEvents.filter(
    (e) => e.payload && String((e.payload as any).suppressionReason || "").includes("frequency_cap")
  ).length;

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      totalUsers: users.length,
      totalWorkspaces,
      artistWorkspaces,
      brandWorkspaces,
      onboardingCompleted,
      onboardingIncomplete,
      onboardingSkipped,
      onboardingCompletionRatePct,
      activatedWorkspaces,
      activationRatePct,
      dormantWorkspaces,
      returningWorkspaces,
      activeMembershipWorkspaces,
      membershipEligibleWorkspaces,
    },
    stateDistribution,
    activationFunnel,
    featureAdoption,
    conversionAttribution,
    notificationHealth: {
      providerReadiness: outboxHealth.providerReadiness,
      activeProvider: outboxHealth.activeProvider,
      workerActive: outboxHealth.workerActive,
      totalOutbox: outboxHealth.stats.totalOutbox,
      delivered: outboxHealth.stats.delivered,
      failed: outboxHealth.stats.failed,
      deadLetter: outboxHealth.stats.deadLetter,
      disabled: outboxHealth.stats.disabled,
      pending: outboxHealth.stats.pending,
      optedOutWorkspaces,
      frequencyCappedEvents,
    },
    recentEvents: lifecycleEvents.slice(0, 25),
    automationFailures: lifecycleEvents.filter((e) => e.status === "failed").slice(0, 20),
  };
}
