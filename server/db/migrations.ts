import crypto from "node:crypto";
import type {
  CreativeMemoryItemRecord,
  DatabaseSchema,
  ProductionDeliverableRecord,
  ProductionJobRecord,
} from "../db";
import {
  normalizeJobStatusToLegacyRequestStatus,
  normalizeRequestStageToJobStatus,
} from "../domain/productionLifecycle";
import {
  extractReleaseAssetKeyFromInput,
  isCoverArtworkRequest,
  normalizeReleaseType,
} from "../domain/artistReleaseOS";
import {
  MOMENT_CATEGORIES,
  normalizeBrandDnaRecord,
} from "../domain/brandCreativeOS";
import { DEFAULT_CMS_BLOG_POSTS } from "../domain/brandRoom";
import { DEFAULT_BRAND_ROOM_MOTION_COMPOSITIONS } from "../domain/brandRoomStudio";
import {
  LEGACY_RETIRED_TEMPLATE_META,
  LEGACY_TEMPLATE_ID_MAP,
  defaultBusinessDocumentTemplates,
  normalizeDocumentTemplate,
} from "../../src/data/businessDocuments";
import {
  createInitialHomepageExperienceState,
  normalizeHomepageExperienceState,
} from "../domain/homepageManager";
import {
  DEFAULT_CULTURE_CHALLENGES,
  DEFAULT_CULTURE_DROPS,
  DEFAULT_CULTURE_RADAR_ITEMS,
  DEFAULT_NATIVE_PROMOTIONS,
  PHASE24_ADDITIONAL_ARTICLES,
  PHASE24_ARTICLE_ENRICHMENTS,
} from "../domain/cultureEngine";
import { buildStarterMarketingProgramme } from "../domain/khMarketingEngine";

export interface MigrationReport {
  version: number;
  appliedSteps: string[];
  changed: boolean;
  stats: {
    normalizedWorkspaces: number;
    reconciledJobsCreated: number;
    reconciledJobsDeduped: number;
    reconciledJobStatuses: number;
    relinkedCampaignChildren: number;
    syncedBrandRecords: number;
    backfilledMemoryItems: number;
    reconciledReleases: number;
    reconciledBrandOS: number;
  };
}

function buildFallbackDeliverables(serviceId: string, serviceName?: string, jobId = ""): ProductionDeliverableRecord[] {
  const norm = (serviceId || "").toLowerCase();
  if (norm.includes("cover") || norm.includes("artwork")) {
    return [
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId,
        title: "3000×3000px 300DPI Master Artwork",
        category: "cover",
        format: "PNG / JPG",
        specs: "3000×3000px RGB 300DPI DSP-compliant",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
      {
        id: "del_" + crypto.randomUUID().substring(0, 8),
        jobId,
        title: "Tracklist & Social Promo Cuts",
        category: "social",
        format: "PNG / ZIP",
        specs: "1:1, 4:5, 16:9 distribution crops",
        downloadAllowed: true,
        status: "pending",
        currentVersionNumber: 0,
        versions: [],
      },
    ];
  }

  return [
    {
      id: "del_" + crypto.randomUUID().substring(0, 8),
      jobId,
      title: `${serviceName || "Production Master"} Primary Asset`,
      category: norm.includes("video") || norm.includes("motion") ? "video" : norm.includes("brand") ? "brand" : "artwork",
      format: norm.includes("document") ? "PDF" : "High-Resolution Master",
      specs: "Production-grade deliverable asset",
      downloadAllowed: true,
      status: "pending",
      currentVersionNumber: 0,
      versions: [],
    },
  ];
}

/**
 * Deterministic, repeatable, non-destructive Phase 2 domain & workflow migrations.
 * - Preserves all legitimate existing user/workspace records (never deletes production rows).
 * - Idempotent: running twice produces `changed: false` and identical state.
 */
function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : stableJsonStringify(item))).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonStringify(obj[k])}`).join(",")}}`;
}

export function runDomainMigrations(data: DatabaseSchema): MigrationReport {
  const appliedSteps: string[] = [];
  const stats = {
    normalizedWorkspaces: 0,
    reconciledJobsCreated: 0,
    reconciledJobsDeduped: 0,
    reconciledJobStatuses: 0,
    relinkedCampaignChildren: 0,
    syncedBrandRecords: 0,
    backfilledMemoryItems: 0,
    reconciledReleases: 0,
    reconciledBrandOS: 0,
  };
  let changed = false;

  // 1. Ensure all domain arrays exist safely
  const arrayKeys: (keyof DatabaseSchema)[] = [
    "users",
    "sessions",
    "workspaces",
    "workspace_members",
    "artist_dna",
    "brand_dna",
    "brand_cores",
    "products",
    "projects",
    "folders",
    "milestones",
    "assets",
    "releases",
    "campaigns",
    "content_pillars",
    "content_items",
    "business_documents",
    "creative_memories",
    "creative_memory_items",
    "memory_candidates",
    "memory_block_rules",
    "notifications",
    "activity_logs",
    "creative_requests",
    "studio_requests",
    "studio_quotes",
    "studio_projects",
    "studio_deliverables",
    "studio_revisions",
    "studio_messages",
    "radar_signals",
    "performance_metrics",
    "growth_insights",
    "workspace_goals",
    "comments",
    "approval_requests",
    "revisions",
    "admin_audit_logs",
    "feature_flags",
    "support_tickets",
    "production_jobs",
    "password_resets",
    "notification_outbox",
    "document_requests",
    "document_template_versions",
    "generated_documents",
    "culture_radar_items",
    "culture_submissions",
    "culture_challenges",
    "culture_resource_drops",
    "native_promotions",
    "native_promotion_events",
    "newsletter_subscribers",
    "user_culture_preferences",
    "article_view_events",
    "onboarding_drafts",
    "lifecycle_states",
    "lifecycle_events",
    "guidance_dismissals",
  ] as any;

  for (const key of arrayKeys) {
    if (!Array.isArray((data as any)[key])) {
      (data as any)[key] = [];
      changed = true;
    }
  }

  // 2. Normalize workspace identityType strictly to 'artist' | 'brand'
  for (const ws of data.workspaces || []) {
    const raw = String((ws as any).identityType || "").toLowerCase().trim();
    if (raw !== "artist" && raw !== "brand") {
      continue;
    }
  }
  if (stats.normalizedWorkspaces > 0) {
    appliedSteps.push("normalize_workspace_identities");
  }

  // 3. Reconcile migrated campaigns -> projects child links idempotently
  const migratedProjectsByCampaignId = new Map<string, string>();
  for (const proj of data.projects || []) {
    const campId = (proj as any).migratedFromCampaignId || (proj as any).campaignId;
    if (campId) {
      migratedProjectsByCampaignId.set(`${proj.workspaceId}:${campId}`, proj.id);
    }
  }
  for (const camp of data.campaigns || []) {
    const key = `${camp.workspaceId}:${camp.id}`;
    const targetProjectId = camp.projectId || migratedProjectsByCampaignId.get(key);
    if (targetProjectId) {
      if (camp.projectId !== targetProjectId) {
        camp.projectId = targetProjectId;
        stats.relinkedCampaignChildren += 1;
        changed = true;
      }
      for (const item of data.content_items || []) {
        if (item.workspaceId === camp.workspaceId && item.campaignId === camp.id && !item.projectId) {
          item.projectId = targetProjectId;
          stats.relinkedCampaignChildren += 1;
          changed = true;
        }
      }
      for (const asset of data.assets || []) {
        if (asset.workspaceId === camp.workspaceId && (asset as any).campaignId === camp.id && !asset.projectId) {
          asset.projectId = targetProjectId;
          stats.relinkedCampaignChildren += 1;
          changed = true;
        }
      }
      for (const metric of data.performance_metrics || []) {
        if (metric.workspaceId === camp.workspaceId && metric.entityType === "campaign" && metric.entityId === camp.id) {
          metric.projectId = targetProjectId;
        }
      }
      for (const req of data.creative_requests || []) {
        if (req.workspaceId === camp.workspaceId && (req as any).campaignId === camp.id && !req.projectId) {
          req.projectId = targetProjectId;
          stats.relinkedCampaignChildren += 1;
          changed = true;
        }
      }
    }
  }
  if (stats.relinkedCampaignChildren > 0) {
    appliedSteps.push("relink_migrated_campaign_children");
  }

  // 4. Reconcile creative_requests <-> production_jobs 1:1 (merge any duplicate requestId jobs)
  const jobsByRequestId = new Map<string, ProductionJobRecord[]>();
  for (const job of data.production_jobs || []) {
    if (!job.requestId) continue;
    const list = jobsByRequestId.get(job.requestId) || [];
    list.push(job);
    jobsByRequestId.set(job.requestId, list);
  }

  const jobsToRemove = new Set<string>();
  for (const [_reqId, group] of jobsByRequestId.entries()) {
    if (group.length <= 1) continue;
    // Pick richest job as primary (prefer one with versions, approvals, or canonical pjob_<reqId>)
    const sorted = [...group].sort((a, b) => {
      const aVersions = (a.deliverables || []).reduce((s, d) => s + (d.versions?.length || 0), 0);
      const bVersions = (b.deliverables || []).reduce((s, d) => s + (d.versions?.length || 0), 0);
      if (bVersions !== aVersions) return bVersions - aVersions;
      if ((b.approvals?.length || 0) !== (a.approvals?.length || 0)) {
        return (b.approvals?.length || 0) - (a.approvals?.length || 0);
      }
      return (a.createdAt || "").localeCompare(b.createdAt || "");
    });
    const primary = sorted[0];
    for (let i = 1; i < sorted.length; i += 1) {
      const dup = sorted[i];
      // Preserve unique revisions/approvals before dropping redundant duplicate row
      for (const rev of dup.revisions || []) {
        if (!primary.revisions.some((r) => r.id === rev.id)) primary.revisions.push(rev);
      }
      for (const app of dup.approvals || []) {
        if (!primary.approvals.some((a) => a.id === app.id)) primary.approvals.push(app);
      }
      if (!primary.finalDelivery && dup.finalDelivery) {
        primary.finalDelivery = dup.finalDelivery;
      }
      jobsToRemove.add(dup.id);
      stats.reconciledJobsDeduped += 1;
      changed = true;
    }
  }
  if (jobsToRemove.size > 0) {
    data.production_jobs = data.production_jobs.filter((j) => !jobsToRemove.has(j.id));
  }

  // Ensure every creative_request has a canonical paired production_job and consistent identity/status
  for (const req of data.creative_requests || []) {
    const ws = (data.workspaces || []).find((w) => w.id === req.workspaceId);
    const user = (data.users || []).find((u) => u.id === req.userId);
    const proj = req.projectId ? (data.projects || []).find((p) => p.id === req.projectId) : undefined;
    const expectedIdentity: "artist" | "brand" =
      ws?.identityType === "brand" ? "brand" : ws?.identityType === "artist" ? "artist" : req.serviceId?.startsWith("brand") ? "brand" : "artist";

    let job = data.production_jobs.find((j) => j.requestId === req.id || j.id === "pjob_" + req.id);
    if (!job) {
      const normalizedStatus = normalizeRequestStageToJobStatus(req.lifecycleStatus || req.status);
      const jobId = "pjob_" + req.id;
      const deliverables = buildFallbackDeliverables(req.serviceId, req.serviceName || req.title, jobId);
      job = {
        id: jobId,
        requestId: req.id,
        workspaceId: req.workspaceId,
        userId: req.userId,
        customerName: user?.fullName || "Client",
        customerEmail: user?.email,
        identity: expectedIdentity,
        projectId: req.projectId,
        projectTitle: proj?.title,
        serviceId: req.serviceId || "custom-studio-request",
        serviceName: req.serviceName || req.title || "Studio Service",
        deliverables,
        assignedStudio: req.assignedStudio || "artwork",
        assignedProducer: req.assignedProducer && req.assignedProducer !== "Dare Balogun" ? req.assignedProducer : "",
        assignedAdminId: req.assignedAdminId,
        priority: (req.priority as any) || "medium",
        dueDate: req.deadline || "Flexible",
        status: normalizedStatus,
        internalNotes: req.internalNotes,
        clientVisibleNotes: req.clientVisibleNotes,
        revisions: [],
        approvals: [],
        createdAt: req.createdAt || new Date().toISOString(),
        updatedAt: req.updatedAt || req.createdAt || new Date().toISOString(),
      };
      if (normalizedStatus === "DELIVERED") {
        job.finalDelivery = {
          deliveredAt: req.updatedAt || req.createdAt || new Date().toISOString(),
          deliveredBy: "system_migration",
          deliveredByName: "Keedohub Studio Migration",
          note: "Reconciled historical delivered request.",
          createdAssetIds: req.deliverableIds || [],
        };
      }
      data.production_jobs.push(job);
      stats.reconciledJobsCreated += 1;
      changed = true;
    } else {
      if (!job.requestId) {
        job.requestId = req.id;
        changed = true;
      }
      if (ws && job.identity !== expectedIdentity) {
        job.identity = expectedIdentity;
        changed = true;
      }
      const reqNorm = normalizeRequestStageToJobStatus(req.lifecycleStatus || req.status);
      // Only update status if request explicitly moved to CANCELLED or DELIVERED while job lagged
      if ((reqNorm === "CANCELLED" || reqNorm === "DELIVERED") && job.status !== reqNorm) {
        job.status = reqNorm;
        req.status = normalizeJobStatusToLegacyRequestStatus(reqNorm);
        stats.reconciledJobStatuses += 1;
        changed = true;
      }
    }
  }
  if (stats.reconciledJobsCreated > 0 || stats.reconciledJobsDeduped > 0 || stats.reconciledJobStatuses > 0) {
    appliedSteps.push("reconcile_requests_and_production_jobs");
  }

  // 6. Deterministic Creative Memory legacy backfill -> creative_memory_items (idempotent via metadata.originKey)
  const defaultBoilerplateNarratives = new Set([
    "Building distinct creative vision with high-impact production and consistency.",
    "Building high-impact work",
    "",
  ]);
  for (const mem of data.creative_memories || []) {
    const existingForWs = (data.creative_memory_items || []).filter((item) => item.workspaceId === mem.workspaceId);
    const hasOrigin = (originKey: string) =>
      existingForWs.some((item) => item.metadata?.originKey === originKey);

    if (
      mem.coreNarrative &&
      !defaultBoilerplateNarratives.has(mem.coreNarrative.trim()) &&
      !hasOrigin("summary:narrative")
    ) {
      const item: CreativeMemoryItemRecord = {
        id: "mem_mig_" + crypto.createHash("sha1").update(`${mem.workspaceId}:narrative`).digest("hex").slice(0, 10),
        workspaceId: mem.workspaceId,
        category: "identity",
        scope: "workspace",
        title: "Core Narrative & Creative Identity",
        content: mem.coreNarrative.trim(),
        tags: ["migrated", "narrative"],
        source: "system_inferred",
        confidence: 95,
        status: "active",
        isPinned: true,
        metadata: { originKey: "summary:narrative", migratedFromMemoryId: mem.id },
        createdAt: mem.updatedAt || new Date().toISOString(),
        updatedAt: mem.updatedAt || new Date().toISOString(),
      };
      if (!data.creative_memory_items.some((x) => x.id === item.id)) {
        data.creative_memory_items.push(item);
        stats.backfilledMemoryItems += 1;
        changed = true;
      }
    }

    if (Array.isArray(mem.dontSay) && mem.dontSay.length > 0 && !hasOrigin("summary:donts")) {
      const filteredDonts = mem.dontSay.filter((d) => d && d !== "Generic clichés");
      if (filteredDonts.length > 0) {
        const item: CreativeMemoryItemRecord = {
          id: "mem_mig_" + crypto.createHash("sha1").update(`${mem.workspaceId}:donts`).digest("hex").slice(0, 10),
          workspaceId: mem.workspaceId,
          category: "rule",
          scope: "workspace",
          title: "Things to Avoid (Voice & Style Guardrails)",
          content: filteredDonts.join("; "),
          tags: ["migrated", "guardrail"],
          source: "system_inferred",
          confidence: 95,
          status: "active",
          isPinned: true,
          metadata: { originKey: "summary:donts", migratedFromMemoryId: mem.id },
          createdAt: mem.updatedAt || new Date().toISOString(),
          updatedAt: mem.updatedAt || new Date().toISOString(),
        };
        if (!data.creative_memory_items.some((x) => x.id === item.id)) {
          data.creative_memory_items.push(item);
          stats.backfilledMemoryItems += 1;
          changed = true;
        }
      }
    }
  }
  if (stats.backfilledMemoryItems > 0) {
    appliedSteps.push("backfill_structured_creative_memory");
  }

  // 7. Phase 3: Deterministic Release normalization & releaseId/releaseAssetKey link reconciliation
  for (const rel of data.releases || []) {
    let relChanged = false;
    const normType = normalizeReleaseType(rel.releaseType);
    if (rel.releaseType !== normType) {
      rel.releaseType = normType;
      relChanged = true;
    }
    if (!Array.isArray(rel.featuredArtists)) {
      rel.featuredArtists = [];
      relChanged = true;
    }
    if (!Array.isArray(rel.subgenres)) {
      rel.subgenres = [];
      relChanged = true;
    }
    if (!Array.isArray(rel.targetPlatforms)) {
      rel.targetPlatforms = [];
      relChanged = true;
    }
    if (!Array.isArray(rel.referenceImages)) {
      rel.referenceImages = [];
      relChanged = true;
    }
    if (!rel.assetKitStatus || typeof rel.assetKitStatus !== "object") {
      rel.assetKitStatus = {};
      relChanged = true;
    }
    if (!rel.coverStatus) {
      rel.coverStatus = rel.coverUrl ? "approved" : "not_requested";
      relChanged = true;
    }
    if (relChanged) {
      stats.reconciledReleases += 1;
      changed = true;
    }
  }

  for (const job of data.production_jobs || []) {
    const linkedReq = job.requestId ? (data.creative_requests || []).find((r) => r.id === job.requestId) : undefined;
    const relId = job.releaseId || linkedReq?.releaseId;
    if (relId && job.releaseId !== relId) {
      job.releaseId = relId;
      stats.reconciledReleases += 1;
      changed = true;
    }
    const assetKey =
      job.releaseAssetKey ||
      linkedReq?.releaseAssetKey ||
      extractReleaseAssetKeyFromInput({
        serviceId: job.serviceId,
        serviceName: job.serviceName,
        requestType: linkedReq?.requestType,
      });
    if (relId && assetKey && job.releaseAssetKey !== assetKey) {
      job.releaseAssetKey = assetKey;
      stats.reconciledReleases += 1;
      changed = true;
    }
    if (relId && job.finalDelivery?.createdAssetIds?.length) {
      for (const aid of job.finalDelivery.createdAssetIds) {
        const asset = (data.assets || []).find((a) => a.id === aid && a.workspaceId === job.workspaceId);
        if (asset && !asset.releaseId) {
          asset.releaseId = relId;
          stats.reconciledReleases += 1;
          changed = true;
        }
      }
    }
    if (relId && job.status === "DELIVERED" && isCoverArtworkRequest({ serviceId: job.serviceId, serviceName: job.serviceName, releaseAssetKey: assetKey })) {
      const rel = (data.releases || []).find((r) => r.id === relId && r.workspaceId === job.workspaceId);
      if (rel && rel.coverStatus !== "delivered") {
        rel.coverStatus = "delivered";
        stats.reconciledReleases += 1;
        changed = true;
      }
    }
  }
  if (stats.reconciledReleases > 0) {
    appliedSteps.push("reconcile_artist_release_links");
  }

  // Retired workspace records stay intact for audit/recovery; no longer normalize them.
  const brandWorkspaceIds = new Set<string>();

  for (const dna of data.brand_dna || []) {
    if (!brandWorkspaceIds.has(dna.workspaceId)) continue;
    const ws = (data.workspaces || []).find((w) => w.id === dna.workspaceId);
    const core = (data.brand_cores || []).find((c) => c.workspaceId === dna.workspaceId);
    const normalized = normalizeBrandDnaRecord(dna as any, core, ws);
    const dnaAny = dna as any;
    let dnaChanged = false;
    const keysToSync = [
      "canonicalIndustry",
      "industryLabel",
      "primaryColor",
      "secondaryColor",
      "accentColor",
      "headingFont",
      "bodyFont",
      "logoUrl",
      "businessCategory",
      "identity",
      "subIndustry",
      "geographicMarket",
      "location",
      "tagline",
      "preferredTerms",
    ] as const;
    for (const k of keysToSync) {
      if (dnaAny[k] !== (normalized as any)[k]) {
        dnaAny[k] = (normalized as any)[k];
        dnaChanged = true;
      }
    }
    if (!dnaAny.preferences || typeof dnaAny.preferences !== "object") {
      dnaAny.preferences = normalized.preferences;
      dnaChanged = true;
    } else {
      if (dnaAny.preferences.canonicalIndustry !== normalized.preferences.canonicalIndustry) {
        dnaAny.preferences.canonicalIndustry = normalized.preferences.canonicalIndustry;
        dnaChanged = true;
      }
      if (!dnaAny.preferences.opportunityStates || typeof dnaAny.preferences.opportunityStates !== "object") {
        dnaAny.preferences.opportunityStates = {};
        dnaChanged = true;
      }
    }
    if (!Array.isArray(dnaAny.businessObjectives)) {
      dnaAny.businessObjectives = normalized.businessObjectives;
      dnaChanged = true;
    }
    if (!Array.isArray(dnaAny.promotionalPriorities)) {
      dnaAny.promotionalPriorities = normalized.promotionalPriorities;
      dnaChanged = true;
    }
    if (!Array.isArray(dnaAny.recurringMoments)) {
      dnaAny.recurringMoments = normalized.recurringMoments;
      dnaChanged = true;
    }
    if (dnaChanged) {
      stats.reconciledBrandOS += 1;
      changed = true;
    }
  }

  for (const milestone of data.milestones || []) {
    if (!brandWorkspaceIds.has(milestone.workspaceId) || milestone.releaseId) continue;
    const mAny = milestone as any;
    let mChanged = false;
    if (!mAny.momentCategory || !MOMENT_CATEGORIES.includes(mAny.momentCategory)) {
      mAny.momentCategory = "business_milestone";
      mChanged = true;
    }
    if (!mAny.recurrence) {
      mAny.recurrence = "one_time";
      mChanged = true;
    }
    if (!Array.isArray(milestone.deliverables)) {
      milestone.deliverables = [];
      mChanged = true;
    }
    if (mChanged) {
      stats.reconciledBrandOS += 1;
      changed = true;
    }
  }

  for (const job of data.production_jobs || []) {
    if (!brandWorkspaceIds.has(job.workspaceId)) continue;
    const linkedReq = job.requestId ? (data.creative_requests || []).find((r) => r.id === job.requestId) : undefined;
    const jAny = job as any;
    const rAny = linkedReq as any;

    const resolvedMomentId = jAny.momentId || rAny?.momentId || jAny.metadata?.momentId || rAny?.metadata?.momentId;
    const resolvedProductId = jAny.productId || rAny?.productId || jAny.metadata?.productId || rAny?.metadata?.productId;
    const resolvedOppKey = jAny.brandOpportunityKey || rAny?.brandOpportunityKey || jAny.metadata?.brandOpportunityKey || rAny?.metadata?.brandOpportunityKey;
    const resolvedKitId = jAny.metadata?.kitId || rAny?.metadata?.kitId;

    if (resolvedMomentId && jAny.momentId !== resolvedMomentId) {
      jAny.momentId = resolvedMomentId;
      stats.reconciledBrandOS += 1;
      changed = true;
    }
    if (resolvedProductId && jAny.productId !== resolvedProductId) {
      jAny.productId = resolvedProductId;
      stats.reconciledBrandOS += 1;
      changed = true;
    }
    if (resolvedOppKey && jAny.brandOpportunityKey !== resolvedOppKey) {
      jAny.brandOpportunityKey = resolvedOppKey;
      stats.reconciledBrandOS += 1;
      changed = true;
    }
    if (resolvedKitId && jAny.metadata?.kitId !== resolvedKitId) {
      jAny.metadata = {
        ...(jAny.metadata && typeof jAny.metadata === "object" ? jAny.metadata : {}),
        kitId: resolvedKitId,
      };
      stats.reconciledBrandOS += 1;
      changed = true;
    }

    const createdAssetIdSet = new Set(job.finalDelivery?.createdAssetIds || []);
    const linkedAssets = (data.assets || []).filter(
      (a) =>
        a.workspaceId === job.workspaceId &&
        (createdAssetIdSet.has(a.id) || a.metadata?.deliveryFromJobId === job.id)
    );
    for (const asset of linkedAssets) {
      asset.metadata = asset.metadata || {};
      if (resolvedMomentId && !asset.metadata.momentId) {
        asset.metadata.momentId = resolvedMomentId;
        stats.reconciledBrandOS += 1;
        changed = true;
      }
      if (resolvedProductId && !asset.metadata.productId) {
        asset.metadata.productId = resolvedProductId;
        stats.reconciledBrandOS += 1;
        changed = true;
      }
      if (resolvedOppKey && !asset.metadata.brandOpportunityKey) {
        asset.metadata.brandOpportunityKey = resolvedOppKey;
        stats.reconciledBrandOS += 1;
        changed = true;
      }
      if (resolvedKitId && !asset.metadata.kitId) {
        asset.metadata.kitId = resolvedKitId;
        stats.reconciledBrandOS += 1;
        changed = true;
      }
    }
  }

  if (stats.reconciledBrandOS > 0) {
    appliedSteps.push("reconcile_brand_creative_os");
  }

  // ------------------------------------------------------------------------
  // 5. Phase 5: Creative Intelligence & Art Direction metadata reconciliation
  // ------------------------------------------------------------------------
  let phase5Updated = 0;
  for (const job of data.production_jobs || []) {
    const dir = (job as any).creativeDirection;
    if (dir && dir.compositionFamilyId && job.finalDelivery?.createdAssetIds?.length) {
      const idSet = new Set(job.finalDelivery.createdAssetIds);
      for (const asset of data.assets || []) {
        if (asset.workspaceId === job.workspaceId && (idSet.has(asset.id) || asset.metadata?.deliveryFromJobId === job.id)) {
          asset.metadata = asset.metadata || {};
          if (!asset.metadata.compositionFamilyId) {
            asset.metadata.compositionFamilyId = dir.compositionFamilyId;
            if (dir.compositionFamilyName) asset.metadata.compositionFamilyName = dir.compositionFamilyName;
            if (dir.aspectRatio) asset.metadata.aspectRatio = dir.aspectRatio;
            phase5Updated += 1;
            changed = true;
          }
        }
      }
    }
  }
  for (const mem of data.creative_memory_items || []) {
    if (!mem.status) {
      mem.status = "active";
      phase5Updated += 1;
      changed = true;
    }
    if (!Array.isArray(mem.tags)) {
      mem.tags = [];
      phase5Updated += 1;
      changed = true;
    }
  }
  if (phase5Updated > 0) {
    appliedSteps.push("reconcile_phase5_art_direction");
  }

  // ------------------------------------------------------------------------
  // 6. Phase 6: Studio Production Operations normalization & backfill
  // ------------------------------------------------------------------------
  let phase6Updated = 0;
  const legacyPriorityMap: Record<string, "low" | "medium" | "high" | "urgent"> = {
    normal: "medium",
    rush: "urgent",
  };
  const legacyStudioMap: Record<string, string> = {
    "design": "artwork",
    "visual art & artwork": "artwork",
    "motion & video": "motion",
    "brand design": "brand_asset",
    "content & social": "content",
    "editorial & press": "epk",
    "documents": "document",
  };

  for (const req of data.creative_requests || []) {
    const rAny = req as any;
    let rChanged = false;
    if (!rAny.originalBriefDetails && (req.briefDetails || req.description)) {
      rAny.originalBriefDetails = req.briefDetails || req.description;
      rChanged = true;
    }
    if (!Array.isArray(rAny.clarifications)) {
      rAny.clarifications = [];
      rChanged = true;
    }
    if (!Array.isArray(rAny.collaborators)) {
      rAny.collaborators = [];
      rChanged = true;
    }
    if (!rAny.version) {
      rAny.version = 1;
      rChanged = true;
    }
    if (rAny.assignedProducer === "Dare Balogun") {
      rAny.assignedProducer = "";
      rChanged = true;
    }
    if (rAny.dueDate === "2026-11-01") {
      rAny.dueDate = "";
      rChanged = true;
    }
    const rawReqPri = String(rAny.priority || "").toLowerCase();
    if (legacyPriorityMap[rawReqPri]) {
      rAny.priority = legacyPriorityMap[rawReqPri];
      rChanged = true;
    }
    const rawReqStudio = String(rAny.assignedStudio || "").toLowerCase();
    if (legacyStudioMap[rawReqStudio]) {
      rAny.assignedStudio = legacyStudioMap[rawReqStudio];
      rChanged = true;
    }
    if (rChanged) {
      phase6Updated += 1;
      changed = true;
    }
  }

  for (const job of data.production_jobs || []) {
    const jAny = job as any;
    let jChanged = false;
    const linkedReq = job.requestId ? (data.creative_requests || []).find((r) => r.id === job.requestId) : undefined;
    if (!jAny.version || typeof jAny.version !== "number") {
      jAny.version = 1;
      jChanged = true;
    }
    if (!jAny.originalBriefDetails) {
      const seedBrief = (linkedReq as any)?.originalBriefDetails || linkedReq?.briefDetails || linkedReq?.description || "";
      if (seedBrief) {
        jAny.originalBriefDetails = seedBrief;
        jChanged = true;
      }
    }
    if (!Array.isArray(jAny.clarifications)) {
      jAny.clarifications = [];
      jChanged = true;
    }
    if (!Array.isArray(jAny.collaborators)) {
      jAny.collaborators = [];
      jChanged = true;
    }
    if (!Array.isArray(jAny.assignmentHistory)) {
      jAny.assignmentHistory = [];
      jChanged = true;
    }
    if (!Array.isArray(jAny.qcReviews)) {
      jAny.qcReviews = [];
      jChanged = true;
    }
    if (!Array.isArray(jAny.history) || jAny.history.length === 0) {
      jAny.history = [
        {
          id: "evt_" + crypto.randomUUID().substring(0, 8),
          action: "JOB_CREATED",
          toStatus: job.status || "SUBMITTED",
          actorId: job.userId || "system",
          actorName: job.customerName || "Client",
          actorRole: "client",
          visibility: "client",
          note: "Production job initialized.",
          createdAt: job.createdAt || new Date().toISOString(),
        },
      ];
      jChanged = true;
    }
    if (!jAny.deliveryState) {
      jAny.deliveryState = {
        status: job.status === "DELIVERED" ? "delivered" : job.status === "APPROVED" ? "ready" : "idle",
        attemptCount: job.status === "DELIVERED" ? 1 : 0,
      };
      jChanged = true;
    }
    if (jAny.assignedProducer === "Dare Balogun") {
      jAny.assignedProducer = "";
      jChanged = true;
    }
    if (jAny.dueDate === "2026-11-01") {
      jAny.dueDate = "";
      jChanged = true;
    }
    const rawPri = String(jAny.priority || "").toLowerCase();
    if (legacyPriorityMap[rawPri]) {
      jAny.priority = legacyPriorityMap[rawPri];
      jChanged = true;
    }
    const rawStudio = String(jAny.assignedStudio || "").toLowerCase();
    if (legacyStudioMap[rawStudio]) {
      jAny.assignedStudio = legacyStudioMap[rawStudio];
      jChanged = true;
    }
    if (jChanged) {
      phase6Updated += 1;
      changed = true;
    }
  }

  if (phase6Updated > 0) {
    appliedSteps.push("reconcile_phase6_studio_ops");
  }

  // ---- Phase 7: Membership, Billing & Email Verification Migration (v7) ----
  const dataAny = data as any;
  let phase7Touched = false;
  for (const col of [
    "subscriptions",
    "payment_transactions",
    "billing_webhook_events",
    "billing_audit_logs",
    "email_verifications",
  ] as const) {
    if (!Array.isArray(dataAny[col])) {
      dataAny[col] = [];
      phase7Touched = true;
    }
  }

  // Ensure platform_settings.planConfigs includes normalized pricing & Phase 7 defaults without clobbering custom quotas
  if (data.platform_settings) {
    const existingConfigs = Array.isArray(data.platform_settings.planConfigs)
      ? data.platform_settings.planConfigs
      : [];
    const defaults: Array<{
      plan: string;
      label: string;
      blurb: string;
      storageMB: number;
      generations: number;
      exports: number;
      productionRequests: number;
      revisions: number;
      pricing: { monthlyUSD: number; annualUSD: number; monthlyNGN: number; annualNGN: number };
    }> = [
      {
        plan: "artist_free",
        label: "Artist Free",
        blurb: "Workspace, projects, basic tools.",
        storageMB: 2048,
        generations: 20,
        exports: 20,
        productionRequests: 3,
        revisions: 2,
        pricing: { monthlyUSD: 0, annualUSD: 0, monthlyNGN: 0, annualNGN: 0 },
      },
      {
        plan: "artist_pro",
        label: "Artist Pro",
        blurb: "Release builder, packages, motion, EPK, bulk export.",
        storageMB: 51200,
        generations: 1000,
        exports: 1000,
        productionRequests: 100,
        revisions: 5,
        pricing: { monthlyUSD: 19, annualUSD: 190, monthlyNGN: 25000, annualNGN: 250000 },
      },
    ];
    let configsChanged = false;
    const nextConfigs = [...existingConfigs];
    for (const def of defaults) {
      const idx = nextConfigs.findIndex((c: any) => c?.plan === def.plan);
      if (idx === -1) {
        nextConfigs.push({ ...def } as any);
        configsChanged = true;
      } else if (!(nextConfigs[idx] as any).pricing) {
        (nextConfigs[idx] as any).pricing = { ...def.pricing };
        configsChanged = true;
      }
    }
    if (configsChanged) {
      data.platform_settings.planConfigs = nextConfigs;
      phase7Touched = true;
    }
  }

  // Backfill canonical SubscriptionRecord for legacy workspaces already set to settings.membershipTier === "pro"
  const subs: any[] = dataAny.subscriptions;
  const nowIso = new Date().toISOString();
  let backfilledSubs = 0;
  for (const ws of data.workspaces || []) {
    if (ws.identityType !== "artist") continue;
    const legacyTier = (ws.settings as any)?.membershipTier;
    if (legacyTier === "pro" && !subs.some((s) => s.workspaceId === ws.id)) {
      subs.push({
        id: "sub_" + crypto.randomUUID().substring(0, 8),
        workspaceId: ws.id,
        userId: ws.ownerId,
        identityType: "artist",
        planCode: "artist_pro",
        tier: "pro",
        status: "active",
        provider: "legacy_migration",
        billingInterval: "monthly",
        currentPeriodStart: ws.createdAt || nowIso,
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
        cancelAtPeriodEnd: false,
        createdAt: ws.createdAt || nowIso,
        updatedAt: nowIso,
      });
      backfilledSubs += 1;
      phase7Touched = true;
    }
  }

  for (const user of data.users || []) {
    if (typeof (user as any).emailVerified !== "boolean") {
      (user as any).emailVerified = false;
      phase7Touched = true;
    }
  }

  if (phase7Touched) {
    changed = true;
    appliedSteps.push(
      backfilledSubs > 0
        ? `migrate_phase7_membership_billing_backfill_${backfilledSubs}`
        : "migrate_phase7_membership_billing"
    );
  }

  // ---- Migration v8: Private Audio Foundation additive normalization (idempotent) ----
  let audioFoundationTouched = false;
  for (const asset of data.assets || []) {
    const aAny = asset as any;
    if (!aAny.visibility) {
      aAny.visibility = aAny.isMasterAudio ? "workspace_private" : "workspace_shared";
      audioFoundationTouched = true;
    }
    if (!aAny.assetKind && aAny.category === "audio" && aAny.isMasterAudio) {
      aAny.assetKind = "master_audio";
      audioFoundationTouched = true;
    }
  }
  for (const rel of data.releases || []) {
    const rAny = rel as any;
    const linkedId = rAny.masterAudioAssetId || rAny.audioAssetId;
    if (linkedId && !rAny.masterAudioAssetId) {
      const linked = (data.assets || []).find(
        (a: any) => a.id === linkedId && a.workspaceId === rel.workspaceId && !a.archived && a.isMasterAudio
      ) as any;
      if (linked) {
        rAny.masterAudioAssetId = linked.id;
        rAny.masterAudioName = rAny.masterAudioName || linked.name;
        rAny.masterAudioMimeType = rAny.masterAudioMimeType || linked.mimeType;
        rAny.masterAudioFormat = rAny.masterAudioFormat || linked.fileExtension?.replace(/^\./, "").toUpperCase();
        rAny.masterAudioSizeBytes = rAny.masterAudioSizeBytes ?? linked.size;
        rAny.masterAudioSha256 = rAny.masterAudioSha256 || linked.sha256;
        rAny.masterAudioUploadedAt = rAny.masterAudioUploadedAt || linked.createdAt;
        audioFoundationTouched = true;
      }
    }
  }
  if (audioFoundationTouched) {
    changed = true;
    appliedSteps.push("migrate_v8_audio_foundation");
  }

  // ---- Migration v9: Notification Outbox & Connected Workflows additive normalization (idempotent) ----
  let v9Touched = false;
  if (!Array.isArray((data as any).notification_outbox)) {
    (data as any).notification_outbox = [];
    v9Touched = true;
  }

  for (const ws of data.workspaces || []) {
    const wsAny = ws as any;
    if (wsAny.settings) {
      const prefs = wsAny.settings.notificationPreferences;
      if (prefs && typeof prefs === "object") {
        if (typeof prefs.billingAlerts !== "boolean") {
          prefs.billingAlerts = true;
          v9Touched = true;
        }
        if (typeof prefs.releaseAlerts !== "boolean") {
          prefs.releaseAlerts = true;
          v9Touched = true;
        }
        if (typeof prefs.emailNotifications !== "boolean") {
          prefs.emailNotifications = false;
          v9Touched = true;
        }
      }
    }
  }

  if (v9Touched) {
    changed = true;
    appliedSteps.push("migrate_v9_notifications_outbox");
  }

  // ---- Migration v10: Brand Room & Public Blog CMS collections (idempotent) ----
  let v10Touched = false;
  if (!Array.isArray((data as any).brand_room_collections)) {
    (data as any).brand_room_collections = [];
    v10Touched = true;
  }
  if (!Array.isArray((data as any).brand_room_assets)) {
    (data as any).brand_room_assets = [];
    v10Touched = true;
  }
  if (!Array.isArray((data as any).cms_blog_posts)) {
    (data as any).cms_blog_posts = DEFAULT_CMS_BLOG_POSTS.map((p) => ({ ...p }));
    v10Touched = true;
  }
  if (v10Touched) {
    changed = true;
    appliedSteps.push("migrate_v10_brand_room_and_cms");
  }

  // ---- Migration v11: Portfolio CMS, Brand Room Ideas Bank & SEO Config (idempotent) ----
  let v11Touched = false;
  const needsPortfolio = !Array.isArray((data as any).portfolio_case_studies);
  const needsIdeas = !Array.isArray((data as any).brand_room_ideas);
  const needsSeo = !(data as any).platform_settings?.seoConfig;

  if (needsPortfolio) {
    (data as any).portfolio_case_studies = [];
    v11Touched = true;
  }
  if (needsIdeas) {
    (data as any).brand_room_ideas = [];
    v11Touched = true;
  }
  if (!(data as any).platform_settings) {
    (data as any).platform_settings = { id: "global", updatedAt: new Date().toISOString() };
    v11Touched = true;
  }
  if (needsSeo) {
    (data as any).platform_settings.seoConfig = {
      siteUrl: "https://keedohub.com.ng",
      organizationName: "KeedoHub",
      organizationLocation: "Lagos, Nigeria",
      defaultTitle: "KeedoHub — Career Operating Platform for Music Artists",
      defaultDescription: "Build your artist identity, organize creative production, execute releases, and cultivate your audience with KeedoHub.",
      googleSiteVerification: "",
      ga4MeasurementId: "",
      metaKeywords: ["creative department", "music artist release os", "brand dna", "lagos creative agency", "album cover artwork"],
      updatedAt: new Date().toISOString(),
    };
    v11Touched = true;
  }
  if (v11Touched && (needsPortfolio || needsIdeas || needsSeo)) {
    changed = true;
    appliedSteps.push("migrate_v11_portfolio_brand_room_and_seo");
  }

  // ---- Migration v12: Central Document Governance & Request Infrastructure (idempotent, non-destructive) ----
  let v12Touched = false;
  if (!Array.isArray((data as any).document_requests)) {
    (data as any).document_requests = [];
    v12Touched = true;
  }
  if (!Array.isArray((data as any).document_template_versions)) {
    (data as any).document_template_versions = [];
    v12Touched = true;
  }
  if (!Array.isArray((data as any).generated_documents)) {
    (data as any).generated_documents = [];
    v12Touched = true;
  }

  // Seed canonical master templates only when platform override is completely absent (never clobber admin templates)
  if ((data as any).platform_settings && (data as any).platform_settings.businessDocumentTemplates == null) {
    (data as any).platform_settings.businessDocumentTemplates = defaultBusinessDocumentTemplates.map((t) =>
      normalizeDocumentTemplate(t)
    );
    v12Touched = true;
  }

  // Safely backfill missing normalized metadata on existing document_requests without removing history
  for (const dreq of (data as any).document_requests || []) {
    if (!dreq || typeof dreq !== "object") continue;
    if (dreq.templateId && LEGACY_TEMPLATE_ID_MAP[dreq.templateId] && !dreq.templateName) {
      const mappedId = LEGACY_TEMPLATE_ID_MAP[dreq.templateId];
      const canonical =
        defaultBusinessDocumentTemplates.find((t) => t.id === mappedId) ||
        LEGACY_RETIRED_TEMPLATE_META[mappedId];
      if (canonical) {
        dreq.templateName = canonical.name;
        dreq.templateCategory = canonical.category;
        dreq.audience = canonical.audience;
        dreq.designFamily = canonical.designFamily;
        v12Touched = true;
      }
    }
    if (!Array.isArray(dreq.history)) {
      dreq.history = [];
      v12Touched = true;
    }
  }

  if (v12Touched) {
    changed = true;
    appliedSteps.push("migrate_v12_central_document_governance");
  }

  // ---- Migration v13: Synchronize Curated Master Document Catalogue metadata (idempotent, non-destructive) ----
  let v13Touched = false;
  if (!data.platform_settings) {
    (data as any).platform_settings = {};
    v13Touched = true;
  }
  const currentCatalogVersion = (data.platform_settings as any)?.documentCatalogVersion || 0;
  if (currentCatalogVersion < 13) {
    const existingTemplates: any[] = Array.isArray(data.platform_settings.businessDocumentTemplates)
      ? data.platform_settings.businessDocumentTemplates
      : [];

    const customAdminTemplates = existingTemplates.filter(
      (t) => t && t.isCustom === true && t.audience !== "brand" && !String(t.id || "").startsWith("brand-")
    );

    data.platform_settings.businessDocumentTemplates = [
      ...defaultBusinessDocumentTemplates.map((t) => normalizeDocumentTemplate(t)),
      ...customAdminTemplates.map((t) => normalizeDocumentTemplate(t)),
    ];
    (data.platform_settings as any).documentCatalogVersion = 13;
    v13Touched = true;

    // Migrate any existing document_requests to canonical IDs and preserve historical titles
    for (const dreq of (data as any).document_requests || []) {
      if (!dreq || typeof dreq !== "object") continue;
      const targetId = LEGACY_TEMPLATE_ID_MAP[dreq.templateId] || dreq.templateId;
      if (targetId && targetId !== dreq.templateId) {
        dreq.templateId = targetId;
        v13Touched = true;
      }
      const canonical =
        defaultBusinessDocumentTemplates.find((t) => t.id === dreq.templateId) ||
        LEGACY_RETIRED_TEMPLATE_META[dreq.templateId];
      if (canonical) {
        dreq.templateName = canonical.name;
        dreq.templateCategory = canonical.category;
        dreq.audience = canonical.audience;
        dreq.designFamily = canonical.designFamily;
        v13Touched = true;
      }
    }
  }

  if (v13Touched) {
    changed = true;
    appliedSteps.push("migrate_v13_curated_document_catalogue");
  }

  // ---- Migration v14: Brand Room Content Planner & Motion Creative Foundations (idempotent) ----
  let v14Touched = false;
  if (!Array.isArray((data as any).brand_room_content_plans)) {
    (data as any).brand_room_content_plans = [];
    v14Touched = true;
  }
  if (!Array.isArray((data as any).brand_room_motion_compositions)) {
    (data as any).brand_room_motion_compositions = [];
    v14Touched = true;
  }
  const motionInitialized = Boolean((data.platform_settings as any)?.brandRoomMotionInitialized);
  if (!motionInitialized && (data as any).brand_room_motion_compositions.length === 0) {
    (data as any).brand_room_motion_compositions = DEFAULT_BRAND_ROOM_MOTION_COMPOSITIONS.map((item) => ({
      ...item,
      kineticWords: [...item.kineticWords],
      exportHistory: [...(item.exportHistory || [])],
    }));
    (data.platform_settings as any).brandRoomMotionInitialized = true;
    v14Touched = true;
  } else if (!motionInitialized) {
    (data.platform_settings as any).brandRoomMotionInitialized = true;
    v14Touched = true;
  }

  if (v14Touched) {
    changed = true;
    appliedSteps.push("migrate_v14_brand_room_planner_and_motion");
  }

  // ---- Migration v15: Homepage Experience Manager & Switchable Variants (idempotent) ----
  let v15Touched = false;
  if (!data.platform_settings) {
    (data as any).platform_settings = { id: "global", updatedAt: new Date().toISOString() };
    v15Touched = true;
  }
  const existingHomepage = (data.platform_settings as any).homepageExperience;
  if (!existingHomepage || typeof existingHomepage !== "object") {
    (data.platform_settings as any).homepageExperience = createInitialHomepageExperienceState();
    v15Touched = true;
  } else {
    const normalizedHomepage = normalizeHomepageExperienceState(existingHomepage);
    const beforeStr = stableJsonStringify(existingHomepage);
    const afterStr = stableJsonStringify(normalizedHomepage);
    if (beforeStr !== afterStr) {
      (data.platform_settings as any).homepageExperience = normalizedHomepage;
      v15Touched = true;
    }
  }

  if (v15Touched) {
    changed = true;
    appliedSteps.push("migrate_v15_homepage_experience");
  }

  // ---- Migration v16: Phase 18 Brand Creative Ecosystem Catalog & Usage Foundations (idempotent) ----
  let v16Touched = false;
  if (!Array.isArray((data as any).brand_creative_collections)) {
    (data as any).brand_creative_collections = [];
    v16Touched = true;
  }
  if (!Array.isArray((data as any).brand_creative_templates)) {
    (data as any).brand_creative_templates = [];
    v16Touched = true;
  }
  if (!Array.isArray((data as any).brand_creative_projects)) {
    (data as any).brand_creative_projects = [];
    v16Touched = true;
  }
  if (!Array.isArray((data as any).brand_creative_usage_logs)) {
    (data as any).brand_creative_usage_logs = [];
    v16Touched = true;
  }

  const catalogInitialized = Boolean(
    (data.platform_settings as any)?.brandCreativeCatalogInitialized
  );
  if (!catalogInitialized) {
    (data.platform_settings as any).brandCreativeCatalogInitialized = true;
    v16Touched = true;
  }

  if (v16Touched) {
    changed = true;
    appliedSteps.push("migrate_v16_brand_creative_ecosystem");
  }

  // ---- Migration v17: Switch Default Homepage Baseline to Classic Studio OS (idempotent) ----
  let v17Touched = false;
  const classicDefaultMigrated = Boolean(
    (data.platform_settings as any)?.classicDefaultBaselineMigrated_v17
  );
  if (!classicDefaultMigrated) {
    const hpState = (data.platform_settings as any).homepageExperience;
    if (hpState && typeof hpState === "object") {
      if (hpState.activeVariantId === "experimental_culture") {
        hpState.activeVariantId = "studio_os_classic";
        hpState.previousVariantId = null;
      }
      if (hpState.variants?.studio_os_classic) {
        hpState.variants.studio_os_classic.isDefaultBaseline = true;
      }
      if (hpState.variants?.experimental_culture) {
        hpState.variants.experimental_culture.isDefaultBaseline = false;
      }
    }
    (data.platform_settings as any).classicDefaultBaselineMigrated_v17 = true;
    v17Touched = true;
  }

  if (v17Touched) {
    changed = true;
    appliedSteps.push("migrate_v17_classic_homepage_default");
  }

  if (!(data.platform_settings as any).brandCreativeSupplyInitialized_v19) {
    (data.platform_settings as any).brandCreativeSupplyInitialized_v19 = true;
    changed = true;
    appliedSteps.push("migrate_v18_creative_supply");
  }

  // ---- Migration v19: Phase 24 Culture, Discovery & Growth Engine (idempotent, non-destructive) ----
  if (!(data.platform_settings as any).cultureGrowthInitialized_v19) {
    if (!Array.isArray(data.cms_blog_posts)) data.cms_blog_posts = [];
    if (data.cms_blog_posts.length === 0 && !data.platform_settings.cmsBlogInitialized) {
      data.cms_blog_posts = DEFAULT_CMS_BLOG_POSTS.map((p) => structuredClone(p));
      data.platform_settings.cmsBlogInitialized = true;
    }

    // Non-destructive enrichment of seeded starter articles (only fills missing Phase 24 fields)
    for (const post of data.cms_blog_posts) {
      const enrichment = PHASE24_ARTICLE_ENRICHMENTS[post.id];
      if (enrichment) {
        if (!post.franchise && enrichment.franchise) post.franchise = enrichment.franchise;
        if (!post.editorialStage && enrichment.editorialStage) post.editorialStage = enrichment.editorialStage;
        if (!post.contentType && enrichment.contentType) post.contentType = enrichment.contentType;
        if (post.featured === undefined && enrichment.featured !== undefined) post.featured = enrichment.featured;
        if (!post.coverImageKey && enrichment.coverImageKey) post.coverImageKey = enrichment.coverImageKey;
        if (!post.lastVerifiedAt && enrichment.lastVerifiedAt) post.lastVerifiedAt = enrichment.lastVerifiedAt;
        if (!post.seoTitle && enrichment.seoTitle) post.seoTitle = enrichment.seoTitle;
        if (!post.seoDescription && enrichment.seoDescription) post.seoDescription = enrichment.seoDescription;
        if (!post.linkedToolId && enrichment.linkedToolId) post.linkedToolId = enrichment.linkedToolId;
        if (!post.linkedWorkspaceAction && enrichment.linkedWorkspaceAction) {
          post.linkedWorkspaceAction = structuredClone(enrichment.linkedWorkspaceAction);
        }
        if (!Array.isArray(post.relatedSlugs) && enrichment.relatedSlugs) {
          post.relatedSlugs = [...enrichment.relatedSlugs];
        }
        if (!Array.isArray(post.sources) && enrichment.sources) {
          post.sources = structuredClone(enrichment.sources);
        }
      } else {
        if (!post.editorialStage) post.editorialStage = post.status === "published" ? "published" : "draft";
        if (!post.contentType) post.contentType = "education";
      }
    }

    // Add missing franchise showcase articles cleanly without overwriting existing slugs/IDs
    const existingPostIds = new Set(data.cms_blog_posts.map((p) => p.id));
    const existingPostSlugs = new Set(data.cms_blog_posts.map((p) => p.slug));
    for (const extraPost of PHASE24_ADDITIONAL_ARTICLES) {
      if (!existingPostIds.has(extraPost.id) && !existingPostSlugs.has(extraPost.slug)) {
        data.cms_blog_posts.push(structuredClone(extraPost));
      }
    }

    // Seed starter Creative Radar, Challenges, Resource Drops, and Native Promotions once
    const existingRadarIds = new Set((data.culture_radar_items || []).map((r) => r.id));
    for (const r of DEFAULT_CULTURE_RADAR_ITEMS) {
      if (!existingRadarIds.has(r.id)) data.culture_radar_items.push(structuredClone(r));
    }

    const existingChallengeIds = new Set((data.culture_challenges || []).map((c) => c.id));
    for (const c of DEFAULT_CULTURE_CHALLENGES) {
      if (!existingChallengeIds.has(c.id)) data.culture_challenges.push(structuredClone(c));
    }

    const existingDropIds = new Set((data.culture_resource_drops || []).map((d) => d.id));
    for (const d of DEFAULT_CULTURE_DROPS) {
      if (!existingDropIds.has(d.id)) data.culture_resource_drops.push(structuredClone(d));
    }

    const existingPromoIds = new Set((data.native_promotions || []).map((p) => p.id));
    for (const p of DEFAULT_NATIVE_PROMOTIONS) {
      if (!existingPromoIds.has(p.id)) data.native_promotions.push(structuredClone(p));
    }

    (data.platform_settings as any).cultureGrowthInitialized_v19 = true;
    changed = true;
    appliedSteps.push("migrate_v19_culture_growth_engine");
  }

  // ---- Migration v20: Phase 24.1 Editorial Polish, Thumbnails & Honest View Counters ----
  if (!(data.platform_settings as any).cultureEditorialPolishInitialized_v20) {
    if (!Array.isArray((data as any).article_view_events)) {
      (data as any).article_view_events = [];
    }
    if (!Array.isArray(data.cms_blog_posts)) {
      data.cms_blog_posts = [];
    }
    for (const post of data.cms_blog_posts) {
      if (!post.thumbnailStyle) {
        post.thumbnailStyle = "auto";
      }
      if (typeof post.viewCount !== "number" || !Number.isFinite(post.viewCount) || post.viewCount < 0) {
        post.viewCount = 0;
      }
      if (
        typeof post.uniqueViewCount !== "number" ||
        !Number.isFinite(post.uniqueViewCount) ||
        post.uniqueViewCount < 0
      ) {
        post.uniqueViewCount = 0;
      }
    }
    (data.platform_settings as any).cultureEditorialPolishInitialized_v20 = true;
    changed = true;
    appliedSteps.push("migrate_v20_editorial_polish");
  }

  // ---- Migration v21: Phase 25 Member Activation & Lifecycle Intelligence ----
  if (!(data.platform_settings as any).lifecycleIntelligenceInitialized_v21) {
    if (!Array.isArray((data as any).onboarding_drafts)) (data as any).onboarding_drafts = [];
    if (!Array.isArray((data as any).lifecycle_states)) (data as any).lifecycle_states = [];
    if (!Array.isArray((data as any).lifecycle_events)) (data as any).lifecycle_events = [];
    if (!Array.isArray((data as any).guidance_dismissals)) (data as any).guidance_dismissals = [];

    const existingStateByWs = new Set(
      ((data as any).lifecycle_states || []).map((s: any) => s.workspaceId)
    );
    const nowIso = new Date().toISOString();
    for (const ws of data.workspaces || []) {
      if (ws.identityType !== "artist") continue;
      if (existingStateByWs.has(ws.id)) continue;
      const onboardingCompleted = Boolean((ws.settings as any)?.onboardingCompleted);
      const hasSub = (data.subscriptions || []).some(
        (s) => s.workspaceId === ws.id && s.tier === "pro" && s.status === "active"
      );
      const initialState = hasSub
        ? "membership_active"
        : onboardingCompleted
        ? "activated"
        : "registered";
      (data as any).lifecycle_states.push({
        id: `lcs_${ws.id}`,
        workspaceId: ws.id,
        userId: ws.ownerId,
        identityType: "artist",
        state: initialState,
        activationScore: onboardingCompleted ? 50 : 0,
        isActivated: onboardingCompleted || hasSub,
        activatedAt: onboardingCompleted || hasSub ? ws.updatedAt || ws.createdAt || nowIso : undefined,
        milestonesCompleted: onboardingCompleted
          ? ["artist_core_identity"]
          : [],
        lastTransitionReason: "Initialized baseline lifecycle state via v21 migration.",
        stateEnteredAt: ws.updatedAt || ws.createdAt || nowIso,
        lastMemberActivityAt: ws.updatedAt || ws.createdAt || nowIso,
        transitionHistory: [
          {
            from: null,
            to: initialState,
            reason: "Initialized baseline lifecycle state via v21 migration.",
            triggerEvent: "migration.v21",
            at: nowIso,
          },
        ],
        createdAt: ws.createdAt || nowIso,
        updatedAt: nowIso,
      });
    }

    (data.platform_settings as any).lifecycleIntelligenceInitialized_v21 = true;
    changed = true;
    appliedSteps.push("migrate_v21_lifecycle_intelligence");
  }

  // ---- Migration v22: Phase 26.1 Artist OS Release Tracks, Public Slugs & Creative Direction ----
  if (!(data.platform_settings as any).artistOsReconstructionInitialized_v22) {
    let v22Touched = false;

    for (const dna of data.artist_dna || []) {
      const prefs = ((dna as any).preferences =
        (dna as any).preferences && typeof (dna as any).preferences === "object"
          ? (dna as any).preferences
          : {});
      if (!prefs.creativeDirection || typeof prefs.creativeDirection !== "object") {
        prefs.creativeDirection = {
          visualMood: prefs.visualPersonality || dna.visualDirection || "",
          preferredImagery:
            (Array.isArray(prefs.photography) ? prefs.photography.join(", ") : prefs.photography || "") ||
            prefs.recurringCreativePreferences ||
            "",
          typographyCharacter: prefs.typographyPreferences?.heading || "",
          references: Array.isArray(prefs.visualReferences)
            ? prefs.visualReferences
            : typeof prefs.visualReferences === "string" && prefs.visualReferences.trim()
            ? prefs.visualReferences.split("\n").map((s: string) => s.trim()).filter(Boolean)
            : [],
          directionNotes: prefs.preferredVisualDirection || dna.visualDirection || prefs.designDirection || "",
        };
        v22Touched = true;
      }
      if (prefs.allowPerReleaseVisualOverride === undefined) {
        prefs.allowPerReleaseVisualOverride = true;
        v22Touched = true;
      }
      if (!prefs.rolloutPace) {
        prefs.rolloutPace = "Balanced 4-week rollout";
        v22Touched = true;
      }
    }

    const usedSlugs = new Set<string>();
    for (const rel of data.releases || []) {
      const rAny = rel as any;
      if (rAny.publicSlug) {
        usedSlugs.add(String(rAny.publicSlug).toLowerCase());
      }
    }

    for (const rel of data.releases || []) {
      const rAny = rel as any;
      if (!Array.isArray(rAny.tracks)) {
        rAny.tracks = [];
        v22Touched = true;
      }
      const linkedMasterId = rAny.masterAudioAssetId || rAny.audioAssetId;
      if (linkedMasterId && rAny.tracks.length === 0 && rel.status !== "cancelled" && rel.status !== "archived") {
        const linkedAsset = (data.assets || []).find(
          (a) => a.id === linkedMasterId && a.workspaceId === rel.workspaceId && !(a as any).archived
        ) as any;
        if (linkedAsset || rAny.masterAudioName) {
          rAny.tracks.push({
            id: `trk_${crypto.createHash("sha1").update(`${rel.id}:${linkedMasterId}`).digest("hex").slice(0, 10)}`,
            trackNumber: 1,
            title: rel.title || "Track 1",
            assetId: linkedMasterId,
            fileName: rAny.masterAudioName || linkedAsset?.name || `${rel.title || "track-1"}.wav`,
            mimeType: rAny.masterAudioMimeType || linkedAsset?.mimeType || "audio/wav",
            format:
              rAny.masterAudioFormat ||
              linkedAsset?.fileExtension?.replace(/^\./, "").toUpperCase() ||
              "WAV",
            sizeBytes: rAny.masterAudioSizeBytes ?? linkedAsset?.size ?? 0,
            sha256: rAny.masterAudioSha256 || linkedAsset?.sha256,
            uploadedAt: rAny.masterAudioUploadedAt || linkedAsset?.createdAt || rel.updatedAt || new Date().toISOString(),
          });
          v22Touched = true;
        }
      }
      if (!rAny.publicSlug) {
        const base =
          (rel.title || "release")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 44) || "release";
        const suffix = rel.id.replace(/[^a-z0-9]/gi, "").slice(-5).toLowerCase() || "01";
        let candidate = `${base}-${suffix}`;
        while (usedSlugs.has(candidate)) {
          candidate = `${base}-${crypto.randomUUID().slice(0, 4)}`;
        }
        usedSlugs.add(candidate);
        rAny.publicSlug = candidate;
        if (typeof rAny.publicEnabled !== "boolean") {
          rAny.publicEnabled = false;
        }
        v22Touched = true;
      }
    }

    (data.platform_settings as any).artistOsReconstructionInitialized_v22 = true;
    changed = true;
    appliedSteps.push("migrate_v22_artist_os_reconstruction");
    if (v22Touched) stats.reconciledReleases += 1;
  }

  if (!(data.platform_settings as any).brandOsReconstructionInitialized_v23) {
    // Retired Brand records are retained unchanged; do not generate DNA or public slugs.
    (data.platform_settings as any).brandOsReconstructionInitialized_v23 = true;
    changed = true;
    appliedSteps.push("retire_brand_os_migration_v23_without_data_changes");
  }

  // ---- Migration v24: Phase 28 Artist Illustrated Artwork Studio (idempotent) ----
  let v24Touched = false;
  if (!Array.isArray((data as any).artist_artwork_projects)) {
    (data as any).artist_artwork_projects = [];
    v24Touched = true;
  }
  if (!Array.isArray((data as any).artist_artwork_usage_logs)) {
    (data as any).artist_artwork_usage_logs = [];
    v24Touched = true;
  }
  if (!(data.platform_settings as any).artistArtworkConfig) {
    (data.platform_settings as any).artistArtworkConfig = {
      enabled: true,
      activeProviderId: "gemini_image",
      preferredModel: "",
      allowReferenceUpload: true,
      allowFreeTierGeneration: false,
      maxRefUploadsPerProject: 4,
      dailyThrottlePerWorkspace: 40,
      blockedTerms: [],
      requireModerationBeforePublic: false,
      updatedAt: new Date().toISOString(),
    };
    v24Touched = true;
  }
  if (v24Touched) {
    changed = true;
    appliedSteps.push("migrate_v24_artist_artwork_studio");
  }

  // ---- Migration v25: Artist Growth Engine, Audience & Discovery Network, Career Ops (idempotent) ----
  let v25Touched = false;
  const v25Collections = [
    "growth_recommendation_states",
    "artist_fans",
    "artist_follows",
    "discovery_playlists",
    "curator_profiles",
    "playlist_submissions",
    "artist_opportunities",
    "artist_opportunity_applications",
    "growth_tracking_events",
    "moderation_reports",
  ] as const;
  for (const col of v25Collections) {
    if (!Array.isArray((data as any)[col])) {
      (data as any)[col] = [];
      v25Touched = true;
    }
  }
  if (!(data.platform_settings as any).growthEngineConfig) {
    (data.platform_settings as any).growthEngineConfig = {
      freeMaxFans: 250,
      freeMonthlySubmissions: 3,
      requireCuratorVerification: true,
      autoPublishVerifiedOpportunities: true,
      updatedAt: new Date().toISOString(),
    };
    v25Touched = true;
  }

  // Backfill structured verified opportunities strictly from already-verified culture_radar_items (never invent fake partners)
  if (!(data.platform_settings as any).growthOpportunitiesBackfilled_v25) {
    const existingOppIds = new Set(
      ((data as any).artist_opportunities || []).map((o: any) => o.sourceRadarId || o.id)
    );
    const radarOpportunities = (data.culture_radar_items || []).filter(
      (item: any) =>
        item &&
        item.status === "published" &&
        item.category === "opportunity" &&
        (!item.identityTrack || item.identityTrack === "all" || item.identityTrack === "artist")
    );
    for (const r of radarOpportunities) {
      if (existingOppIds.has(r.id)) continue;
      (data as any).artist_opportunities.push({
        id: `opp_${r.id}`,
        sourceRadarId: r.id,
        title: r.title,
        organizer: r.sourceName || "Verified Partner",
        opportunityType: "grant",
        summary: r.summary || "",
        eligibilityNotes: (r as any).whyItMatters || r.summary || "",
        genres: Array.isArray(r.tags) ? r.tags.slice(0, 6) : [],
        location: "Global / Africa",
        deadline: undefined,
        applicationUrl: r.sourceUrl || undefined,
        actionLabel: r.actionLabel || "Official Call",
        verificationStatus: "verified",
        verifiedBy: "system_migration_v25",
        verifiedAt: r.verifiedAt || r.createdAt || new Date().toISOString(),
        status: "published",
        readinessRequirements: ["artist_bio", "release", "epk_or_assets"],
        tags: Array.isArray(r.tags) ? r.tags : [],
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || new Date().toISOString(),
      });
    }
    (data.platform_settings as any).growthOpportunitiesBackfilled_v25 = true;
    v25Touched = true;
  }

  if (v25Touched) {
    changed = true;
    appliedSteps.push("migrate_v25_artist_growth_engine");
  }

  // ---- Migration v26: Artist Experience, Career Journey, Feed & Return Cadence (idempotent) ----
  let v26Touched = false;
  if (!Array.isArray((data.platform_settings as any).artistFeedAnnouncements)) {
    (data.platform_settings as any).artistFeedAnnouncements = [];
    v26Touched = true;
  }
  if (!(data.platform_settings as any).artistFeedConfig) {
    (data.platform_settings as any).artistFeedConfig = {
      digestCooldownHours: 24,
      dormantThresholdDays: 7,
      maxActiveReturnNudges: 3,
      updatedAt: new Date().toISOString(),
    };
    v26Touched = true;
  }
  const legacySeoTitle = "KeedoHub — Creative Operating System for Music Artists & Brands";
  const legacySeoDesc =
    "Dedicated creative department for independent artists and modern brands in Lagos, Nigeria and worldwide.";
  const seoCfg = (data.platform_settings as any).seoConfig;
  if (seoCfg && (seoCfg.defaultTitle === legacySeoTitle || seoCfg.defaultDescription === legacySeoDesc)) {
    if (seoCfg.defaultTitle === legacySeoTitle) {
      seoCfg.defaultTitle = "KeedoHub — Artist Career Operating Platform";
    }
    if (seoCfg.defaultDescription === legacySeoDesc) {
      seoCfg.defaultDescription =
        "Artist Career Operating Platform helping independent and emerging music artists build identity, release music, grow audiences, and manage career milestones.";
    }
    seoCfg.updatedAt = new Date().toISOString();
    v26Touched = true;
  }
  if (v26Touched) {
    changed = true;
    appliedSteps.push("migrate_v26_artist_experience_m4");
  }

  // ---------------------------------------------------------------------------
  // V27: Connected Music Ecosystem (Spotify, Apple Music, YouTube Music)
  // Additive, non-destructive initialization of connected_music_connections
  // and connected_music_events, plus mirroring music.youtube.com smartLinks.
  // ---------------------------------------------------------------------------
  let v27Touched = false;
  if (!Array.isArray((data as any).connected_music_connections)) {
    (data as any).connected_music_connections = [];
    v27Touched = true;
  }
  if (!Array.isArray((data as any).connected_music_events)) {
    (data as any).connected_music_events = [];
    v27Touched = true;
  }
  for (const rel of data.releases || []) {
    const yt = rel?.smartLinks?.youtube;
    if (
      typeof yt === "string" &&
      yt.toLowerCase().includes("music.youtube.com") &&
      !rel.smartLinks?.youtubeMusic
    ) {
      rel.smartLinks = {
        ...(rel.smartLinks || {}),
        youtubeMusic: yt,
      };
      v27Touched = true;
    }
  }
  if (v27Touched) {
    changed = true;
    appliedSteps.push("migrate_v27_connected_music");
  }

  // ---------------------------------------------------------------------------
  // V28: Unified 10-Template Artist Document Library (Single Source of Truth)
  // Retires Brand document templates from active Admin & Artist catalogs while
  // preserving all historical document_requests, generated_documents, and custom artist templates.
  // ---------------------------------------------------------------------------
  let v28Touched = false;
  const v28CatalogVersion = (data.platform_settings as any)?.documentCatalogVersion || 0;
  if (v28CatalogVersion < 28) {
    const existingTemplates: any[] = Array.isArray(data.platform_settings?.businessDocumentTemplates)
      ? data.platform_settings.businessDocumentTemplates
      : [];
    const existingById = new Map<string, any>();
    for (const raw of existingTemplates) {
      if (raw && typeof raw === "object" && raw.id) {
        existingById.set(String(raw.id), raw);
      }
    }
    const mergedArtistCatalog = defaultBusinessDocumentTemplates.map((baseTpl) => {
      const existing = existingById.get(baseTpl.id);
      if (!existing) return normalizeDocumentTemplate(baseTpl);
      return normalizeDocumentTemplate({
        ...baseTpl,
        lifecycle: existing.lifecycle ?? baseTpl.lifecycle,
        enabled: existing.enabled ?? baseTpl.enabled,
        accessTier: existing.accessTier ?? baseTpl.accessTier,
        version: existing.version ?? baseTpl.version,
        versionHistory: existing.versionHistory ?? baseTpl.versionHistory,
        updatedAt: existing.updatedAt ?? baseTpl.updatedAt,
        updatedBy: existing.updatedBy ?? baseTpl.updatedBy,
      });
    });
    const customArtistTemplates = existingTemplates.filter(
      (t) =>
        t &&
        t.isCustom === true &&
        t.audience !== "brand" &&
        !String(t.id || "").startsWith("brand-") &&
        !mergedArtistCatalog.some((c) => c.id === t.id)
    );
    (data.platform_settings as any).businessDocumentTemplates = [
      ...mergedArtistCatalog,
      ...customArtistTemplates.map((t) => normalizeDocumentTemplate(t)),
    ];
    (data.platform_settings as any).documentCatalogVersion = 28;
    v28Touched = true;
  }
  if (v28Touched) {
    changed = true;
    appliedSteps.push("migrate_v28_unified_artist_document_library");
  }

  // ---------------------------------------------------------------------------
  // V29: Release & Distribution Infrastructure (Phase 1)
  // Additive, non-destructive initialization of distribution_submissions and
  // distribution_events collections for distributor-ready submission tracking,
  // idempotency, retry history, and signed webhook audit logging.
  // ---------------------------------------------------------------------------
  let v29Touched = false;
  if (!Array.isArray((data as any).distribution_submissions)) {
    (data as any).distribution_submissions = [];
    v29Touched = true;
  }
  if (!Array.isArray((data as any).distribution_events)) {
    (data as any).distribution_events = [];
    v29Touched = true;
  }
  if (v29Touched) {
    changed = true;
    appliedSteps.push("migrate_v29_release_distribution_infrastructure");
  }

  // ---------------------------------------------------------------------------
  // V30: KH Culture & KH Sessions (Phase 2)
  // Additive, non-destructive initialization of kh_session_episodes and
  // kh_session_characters collections plus a pending host character record
  // (never invents founder likeness without an approved reference).
  // ---------------------------------------------------------------------------
  let v30Touched = false;
  if (!Array.isArray((data as any).kh_session_episodes)) {
    (data as any).kh_session_episodes = [];
    v30Touched = true;
  }
  if (!Array.isArray((data as any).kh_session_characters)) {
    (data as any).kh_session_characters = [];
    v30Touched = true;
  }
  if (!(data.platform_settings as any).khSessionsHost) {
    (data.platform_settings as any).khSessionsHost = {
      characterName: "KH Sessions Host",
      roleLabel: "KeedoHub Founder & Host",
      visualStyleNotes:
        "Consistent illustrated editorial animation identity aligned with KeedoHub Obsidian & Signal Red direction. Awaiting explicitly supplied founder reference.",
      wardrobeNotes: "Signature studio jacket, clean minimalist silhouette, consistent frame palette.",
      poses: ["Seated Interview Host", "Active Listening Nod", "Closing Sign-Off"],
      expressions: ["Focused", "Engaged", "Reflective"],
      approvalStatus: "pending_reference",
      updatedAt: new Date().toISOString(),
    };
    v30Touched = true;
  }
  if (v30Touched) {
    changed = true;
    appliedSteps.push("migrate_v30_kh_culture_sessions");
  }

  // ---------------------------------------------------------------------------
  // V31: Artist Growth & Career Ecosystem (Phase 3)
  // Additive, non-destructive initialization of collaboration_requests and
  // verification metadata defaults (lastCheckedAt / sourceName) on existing rows.
  // ---------------------------------------------------------------------------
  let v31Touched = false;
  if (!Array.isArray((data as any).collaboration_requests)) {
    (data as any).collaboration_requests = [];
    v31Touched = true;
  }
  const nowIsoV31 = new Date().toISOString();
  if (Array.isArray((data as any).curator_profiles)) {
    for (const c of (data as any).curator_profiles) {
      if (c && c.verificationStatus === "verified" && !c.lastCheckedAt) {
        c.lastCheckedAt = c.verifiedAt || c.updatedAt || nowIsoV31;
        v31Touched = true;
      }
    }
  }
  if (Array.isArray((data as any).artist_opportunities)) {
    for (const o of (data as any).artist_opportunities) {
      if (o && o.verificationStatus === "verified" && !o.lastCheckedAt) {
        o.lastCheckedAt = o.verifiedAt || o.updatedAt || nowIsoV31;
        v31Touched = true;
      }
      if (o && !o.sourceName && o.organizer) {
        o.sourceName = o.organizer;
        v31Touched = true;
      }
    }
  }
  if (v31Touched) {
    changed = true;
    appliedSteps.push("migrate_v31_artist_growth_ecosystem");
  }

  // ---------------------------------------------------------------------------
  // V32: KH / MARKETING — Internal Marketing Operating System (Phase 1)
  // Additive, idempotent initialization of marketing_campaigns, marketing_kits,
  // and marketing_content_items plus one-time seeding of the 4-week, 20-post
  // starter editorial programme (never overwrites existing founder edits).
  // ---------------------------------------------------------------------------
  let v32Touched = false;
  if (!Array.isArray((data as any).marketing_campaigns)) {
    (data as any).marketing_campaigns = [];
    v32Touched = true;
  }
  if (!Array.isArray((data as any).marketing_kits)) {
    (data as any).marketing_kits = [];
    v32Touched = true;
  }
  if (!Array.isArray((data as any).marketing_content_items)) {
    (data as any).marketing_content_items = [];
    v32Touched = true;
  }
  if (!(data.platform_settings as any).khMarketingInitialized_v32) {
    const starter = buildStarterMarketingProgramme("system_seed");
    const existingCampIds = new Set(((data as any).marketing_campaigns || []).map((c: any) => c.id));
    for (const c of starter.campaigns) {
      if (!existingCampIds.has(c.id)) (data as any).marketing_campaigns.push(c);
    }
    const existingKitIds = new Set(((data as any).marketing_kits || []).map((k: any) => k.id));
    for (const k of starter.kits) {
      if (!existingKitIds.has(k.id)) (data as any).marketing_kits.push(k);
    }
    const existingItemIds = new Set(((data as any).marketing_content_items || []).map((i: any) => i.id));
    for (const i of starter.items) {
      if (!existingItemIds.has(i.id)) (data as any).marketing_content_items.push(i);
    }
    (data.platform_settings as any).khMarketingInitialized_v32 = true;
    v32Touched = true;
  }
  if (v32Touched) {
    changed = true;
    appliedSteps.push("migrate_v32_kh_marketing_engine");
  }

  // ---- v33: Artist Content Studio collection separation (non-destructive) ----
  let v33Touched = false;
  if (!Array.isArray((data as any).artist_content_studio_items)) {
    (data as any).artist_content_studio_items = [];
    v33Touched = true;
  }
  if (!(data.platform_settings as any).artistContentStudioMigrated_v33) {
    (data.platform_settings as any).artistContentStudioMigrated_v33 = true;
    v33Touched = true;
  }
  if (v33Touched) {
    changed = true;
    appliedSteps.push("migrate_v33_artist_content_studio");
  }

  // ---- v34: Pro ($14.99/$149) & Premier ($24.99/$249) membership + separate release activation pricing ----
  let v34Touched = false;
  if (data.platform_settings && !(data.platform_settings as any).membershipProPremierMigrated_v34) {
    const existingConfigs = Array.isArray(data.platform_settings.planConfigs)
      ? [...data.platform_settings.planConfigs]
      : [];

    const proIdx = existingConfigs.findIndex((c: any) => c?.plan === "artist_pro");
    if (proIdx === -1) {
      existingConfigs.push({
        plan: "artist_pro",
        label: "Artist Pro",
        blurb: "Full Artist OS for active independent artists releasing and growing consistently.",
        storageMB: 51200,
        generations: 1000,
        exports: 1000,
        productionRequests: 10,
        revisions: 5,
        contentStudioMonthlyLimit: 25,
        pricing: { monthlyUSD: 14.99, annualUSD: 149, monthlyNGN: 20000, annualNGN: 200000 },
      } as any);
      v34Touched = true;
    } else {
      const curPro: any = existingConfigs[proIdx];
      const curP = curPro?.pricing;
      // Only update pricing if it still matches the untouched legacy default (preserve custom admin overrides)
      if (!curP || (curP.monthlyUSD === 19 && curP.annualUSD === 190 && curP.monthlyNGN === 25000 && curP.annualNGN === 250000)) {
        curPro.pricing = { monthlyUSD: 14.99, annualUSD: 149, monthlyNGN: 20000, annualNGN: 200000 };
        v34Touched = true;
      }
      if (typeof curPro.contentStudioMonthlyLimit !== "number") {
        curPro.contentStudioMonthlyLimit = 25;
        v34Touched = true;
      }
    }

    const premierIdx = existingConfigs.findIndex((c: any) => c?.plan === "artist_premier");
    if (premierIdx === -1) {
      existingConfigs.push({
        plan: "artist_premier",
        label: "Artist Premier",
        blurb: "Higher-capacity Artist OS with expanded Content Studio allowances, priority intake, and team controls.",
        storageMB: 153600,
        generations: 3000,
        exports: 3000,
        productionRequests: 30,
        revisions: 8,
        contentStudioMonthlyLimit: 100,
        pricing: { monthlyUSD: 24.99, annualUSD: 249, monthlyNGN: 34000, annualNGN: 340000 },
      } as any);
      v34Touched = true;
    }

    data.platform_settings.planConfigs = existingConfigs;

    if (!(data.platform_settings as any).releaseActivationPricing) {
      (data.platform_settings as any).releaseActivationPricing = {
        single: { priceUSD: 10, priceNGN: 15000 },
        two_track: { priceUSD: 15, priceNGN: 22500 },
        ep: { priceUSD: 20, priceNGN: 30000 },
        album: { priceUSD: 30, priceNGN: 45000 },
      };
      v34Touched = true;
    }

    (data.platform_settings as any).membershipProPremierMigrated_v34 = true;
    v34Touched = true;
  }
  if (v34Touched) {
    changed = true;
    appliedSteps.push("migrate_v34_pro_premier_release_activation");
  }

  // ---- v35: Seed 7-Day KeedoHub Launch Campaign (idempotent, non-destructive) ----
  let v35Touched = false;
  if (data.platform_settings && !(data.platform_settings as any).khLaunchWeekSeeded_v35) {
    const starter = buildStarterMarketingProgramme("system_seed");
    const existingCampIds = new Set(((data as any).marketing_campaigns || []).map((c: any) => c.id));
    for (const c of starter.campaigns) {
      if (!existingCampIds.has(c.id)) {
        (data as any).marketing_campaigns.push(c);
        v35Touched = true;
      }
    }
    const existingKitIds = new Set(((data as any).marketing_kits || []).map((k: any) => k.id));
    for (const k of starter.kits) {
      if (!existingKitIds.has(k.id)) {
        (data as any).marketing_kits.push(k);
        v35Touched = true;
      }
    }
    const existingItemIds = new Set(((data as any).marketing_content_items || []).map((i: any) => i.id));
    for (const i of starter.items) {
      if (!existingItemIds.has(i.id)) {
        (data as any).marketing_content_items.push(i);
        v35Touched = true;
      }
    }
    (data.platform_settings as any).khLaunchWeekSeeded_v35 = true;
    v35Touched = true;
  }
  if (v35Touched) {
    changed = true;
    appliedSteps.push("migrate_v35_keedohub_launch_week_7day");
  }

  // ---- v36: Artist Content Studio 2.0 Phase 1 foundation collections (additive, idempotent) ----
  let v36Touched = false;
  const v36Collections = [
    "artist_content_requests",
    "artist_content_plans",
    "artist_content_items",
    "artist_content_assets",
    "artist_content_revisions",
    "artist_content_approvals",
    "artist_content_publications",
    "artist_content_generation_usage",
  ] as const;
  for (const col of v36Collections) {
    if (!Array.isArray((data as any)[col])) {
      (data as any)[col] = [];
      v36Touched = true;
    }
  }
  if (data.platform_settings && !(data.platform_settings as any).artistContentStudioV2Foundation_v36) {
    (data.platform_settings as any).artistContentStudioV2Foundation_v36 = true;
    v36Touched = true;
  }
  if (v36Touched) {
    changed = true;
    appliedSteps.push("migrate_v36_artist_content_studio_v2_foundation");
  }

  // ---- v37: Product Intelligence & Character Visual Intelligence (additive, idempotent) ----
  let v37Touched = false;
  const v37Collections = [
    "product_research_records",
    "product_opportunities",
    "product_roadmap_items",
    "character_profiles",
    "character_versions",
  ] as const;
  for (const col of v37Collections) {
    if (!Array.isArray((data as any)[col])) {
      (data as any)[col] = [];
      v37Touched = true;
    }
  }
  if (data.platform_settings && !(data.platform_settings as any).strategicAndCharacterIntelligence_v37) {
    (data.platform_settings as any).strategicAndCharacterIntelligence_v37 = true;
    v37Touched = true;
  }
  if (v37Touched) {
    changed = true;
    appliedSteps.push("migrate_v37_strategic_and_character_intelligence");
  }

  // ---- v38: KH Marketing OS Upgrade (additive, idempotent) ----
  let v38Touched = false;
  const v38Collections = [
    "marketing_brand_governance",
    "marketing_templates",
    "marketing_carousels",
    "marketing_motion_assets",
    "marketing_publish_jobs",
    "marketing_generated_media",
  ] as const;
  for (const col of v38Collections) {
    if (!Array.isArray((data as any)[col])) {
      (data as any)[col] = [];
      v38Touched = true;
    }
  }
  if (data.platform_settings && !(data.platform_settings as any).khMarketingOsUpgrade_v38) {
    (data.platform_settings as any).khMarketingOsUpgrade_v38 = true;
    v38Touched = true;
  }
  if (v38Touched) {
    changed = true;
    appliedSteps.push("migrate_v38_kh_marketing_os");
  }

  // ---- v39: Email Studio Template Overrides & Version History (additive, idempotent) ----
  let v39Touched = false;
  const v39Collections = ["email_templates", "email_template_versions"] as const;
  for (const col of v39Collections) {
    if (!Array.isArray((data as any)[col])) {
      (data as any)[col] = [];
      v39Touched = true;
    }
  }
  if (data.platform_settings && !(data.platform_settings as any).emailStudioFoundation_v39) {
    (data.platform_settings as any).emailStudioFoundation_v39 = true;
    v39Touched = true;
  }
  if (v39Touched) {
    changed = true;
    appliedSteps.push("migrate_v39_email_studio_foundation");
  }

  return {
    version: 39,
    appliedSteps,
    changed,
    stats,
  };
}
