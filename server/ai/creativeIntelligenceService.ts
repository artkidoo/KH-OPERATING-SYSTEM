import { db, ProductionJobRecord } from "../db";
import { MemoryRetrievalService, MemoryRetrievalResponse } from "./memoryRetrievalService";
import {
  COMPOSITION_FAMILIES,
  CompositionAspect,
  CompositionSelectionResult,
  AntiRepetitionAnalysis,
  CreativeQualityRubricResult,
  HumanArtDirectionOverride,
  selectCompositionDirections,
  analyzeAntiRepetition,
  evaluateCreativeQualityRubric,
  inferTargetFormatAndAspect,
} from "../domain/creativeIntelligence";
import { isCoverArtworkRequest } from "../domain/artistReleaseOS";

export interface BriefIntelligenceInput {
  title?: string;
  briefText?: string;
  serviceType?: string;
  format?: string;
  aspectRatio?: CompositionAspect | string;
  platform?: string;
  releaseId?: string;
  productId?: string;
  momentId?: string;
  projectId?: string;
  candidateFamilyId?: string;
}

export interface ClientSafeDirectionAssist {
  identityType: "artist" | "brand";
  inferredFormat: { formatKey: string; aspectRatio: CompositionAspect };
  memoryContext: {
    emptyHistory: boolean;
    confirmedCount: number;
    inferredCount: number;
    highlights: Array<{
      id: string;
      title: string;
      category: string;
      provenance: "confirmed" | "inferred";
      reason: string;
      snippet: string;
    }>;
    conflicts: Array<{ id: string; summary: string }>;
  };
  composition: CompositionSelectionResult;
  antiRepetition: AntiRepetitionAnalysis;
  briefReadiness: {
    technicalRequirements: CreativeQualityRubricResult["technicalRequirements"];
    artDirectionJudgments: CreativeQualityRubricResult["artDirectionJudgments"];
    readinessVerdict: CreativeQualityRubricResult["readinessVerdict"];
    effectiveStatus: string;
  };
}

export interface AdminJobIntelligenceReport {
  jobId: string;
  workspaceId: string;
  identityType: "artist" | "brand";
  serviceName: string;
  inferredFormat: { formatKey: string; aspectRatio: CompositionAspect };
  catalog: typeof COMPOSITION_FAMILIES;
  memoryRetrieval: {
    emptyHistory: boolean;
    confirmedItems: MemoryRetrievalResponse["transparencySummaries"];
    inferredItems: MemoryRetrievalResponse["transparencySummaries"];
    conflicts: MemoryRetrievalResponse["conflicts"];
  };
  composition: CompositionSelectionResult;
  antiRepetition: AntiRepetitionAnalysis;
  rubric: CreativeQualityRubricResult;
  savedCreativeDirection?: ProductionJobRecord["creativeDirection"];
}

function buildDnaKeywords(
  identityType: "artist" | "brand",
  workspaceId: string
): string[] {
  if (identityType === "brand") {
    const core = db.getBrandCore(workspaceId);
    const dna = db.getBrandDNA(workspaceId);
    return [
      core?.archetype || "",
      core?.tagline || "",
      dna?.industry || "",
      dna?.visualDirection || "",
      ...(core?.voiceAndTone?.traits || []),
      ...(dna?.styleKeywords || []),
    ].filter(Boolean);
  }
  const artistDNA = db.getArtistDNA(workspaceId);
  return [
    artistDNA?.genre || "",
    artistDNA?.visualDirection || "",
    artistDNA?.preferredVisualDirection || "",
    artistDNA?.designDirection || "",
    ...(artistDNA?.moodReferences || []),
    ...(artistDNA?.contentTone?.traits || []),
  ].filter(Boolean);
}

function computeRecentFamilyCounts(
  jobs: ProductionJobRecord[],
  assets: ReturnType<typeof db.getAssets>,
  currentJobId?: string
): Record<string, number> {
  const counts: Record<string, number> = {};
  const seenJobIds = new Set<string>();
  for (const job of jobs) {
    if (job.id === currentJobId || job.status === "CANCELLED") continue;
    seenJobIds.add(job.id);
    const famId =
      (job as any).creativeDirection?.compositionFamilyId ||
      (job as any).metadata?.compositionFamilyId;
    if (famId) {
      counts[famId] = (counts[famId] || 0) + 1;
    }
  }
  for (const asset of assets) {
    if (asset.metadata?.deliveryFromJobId && seenJobIds.has(String(asset.metadata.deliveryFromJobId))) {
      continue;
    }
    const famId =
      asset.metadata?.compositionFamilyId ||
      asset.metadata?.creativeDirection?.compositionFamilyId;
    if (famId) {
      counts[famId] = (counts[famId] || 0) + 1;
    }
  }
  return counts;
}

export function evaluateBriefDirection(
  workspaceId: string,
  input: BriefIntelligenceInput
): ClientSafeDirectionAssist {
  const ws = db.getWorkspaceById(workspaceId);
  if (!ws) {
    throw new Error("Workspace not found");
  }
  const identityType: "artist" | "brand" = ws.identityType === "brand" ? "brand" : "artist";
  const artistDNA = identityType === "artist" ? db.getArtistDNA(workspaceId) : null;
  const brandCore = identityType === "brand" ? db.getBrandCore(workspaceId) : null;
  const brandDNA = identityType === "brand" ? db.getBrandDNA(workspaceId) : null;
  const legacyMemory = db.getCreativeMemory(workspaceId);
  const jobs = db.getProductionJobs(workspaceId);
  const assets = db.getAssets(workspaceId);
  const requests = db.getCreativeRequests(workspaceId);
  const memoryItems = db.getCreativeMemoryItems(workspaceId, { status: "active" });

  const entityType = input.releaseId
    ? "release"
    : input.productId
    ? "product"
    : input.projectId
    ? "project"
    : undefined;
  const entityId = input.releaseId || input.productId || input.projectId;

  const memoryResult = MemoryRetrievalService.retrieve(workspaceId, {
    query: `${input.title || ""} ${input.briefText || ""} ${input.serviceType || ""}`.trim(),
    entityType,
    entityId,
    identityType,
    serviceType: input.serviceType,
    limit: 8,
    minConfidence: 60,
  });

  const antiRepetition = analyzeAntiRepetition({
    identityType,
    serviceType: input.serviceType,
    format: input.format,
    aspectRatio: input.aspectRatio,
    title: input.title,
    briefText: input.briefText,
    candidateFamilyId: input.candidateFamilyId,
    releaseId: input.releaseId,
    productId: input.productId,
    momentId: input.momentId,
    jobs,
    assets,
    requests,
    memoryItems,
    artistDNA,
    brandCore,
    brandDNA,
    memory: legacyMemory,
  });

  const recentFamilyCounts = computeRecentFamilyCounts(jobs, assets);
  const composition = selectCompositionDirections({
    identityType,
    serviceType: input.serviceType,
    format: input.format,
    aspectRatio: input.aspectRatio,
    platform: input.platform,
    title: input.title,
    briefText: input.briefText,
    dnaKeywords: buildDnaKeywords(identityType, workspaceId),
    memoryDirectives: memoryResult.memories.map((m) => `${m.title} ${m.content}`),
    recentFamilyCounts,
  });

  const selectedComposition = input.candidateFamilyId
    ? COMPOSITION_FAMILIES.find((f) => f.id === input.candidateFamilyId) || composition.recommended.family
    : composition.recommended.family;

  let isNonCoverReleaseAsset = false;
  let releaseCoverReady = true;
  if (identityType === "artist" && input.releaseId) {
    const rel = db.getReleases(workspaceId).find((r) => r.id === input.releaseId);
    const isCover = isCoverArtworkRequest({
      serviceId: input.serviceType,
      serviceName: input.title,
    });
    if (rel && !isCover) {
      isNonCoverReleaseAsset = true;
      releaseCoverReady = rel.coverStatus === "approved" || rel.coverStatus === "delivered" || Boolean(rel.coverUrl);
    }
  }

  const rubric = evaluateCreativeQualityRubric({
    identityType,
    title: input.title,
    briefText: input.briefText,
    serviceType: input.serviceType,
    format: input.format,
    aspectRatio: input.aspectRatio,
    selectedComposition,
    compositionResult: composition,
    antiRepetition,
    artistDNA,
    brandCore,
    brandDNA,
    memoryConflicts: memoryResult.conflicts,
    isNonCoverReleaseAsset,
    releaseCoverReady,
  });

  return {
    identityType,
    inferredFormat: inferTargetFormatAndAspect({
      serviceType: input.serviceType,
      format: input.format,
      aspectRatio: input.aspectRatio,
      platform: input.platform,
      title: input.title,
      briefText: input.briefText,
    }),
    memoryContext: {
      emptyHistory: memoryResult.emptyHistory,
      confirmedCount: memoryResult.confirmedItems.length,
      inferredCount: memoryResult.inferredItems.length,
      highlights: memoryResult.transparencySummaries.map((s) => ({
        id: s.id,
        title: s.title,
        category: s.category,
        provenance: s.provenance,
        reason: s.reason,
        snippet: s.snippet,
      })),
      conflicts: memoryResult.conflicts.map((c) => ({ id: c.id, summary: c.summary })),
    },
    composition,
    antiRepetition,
    briefReadiness: {
      technicalRequirements: rubric.technicalRequirements,
      artDirectionJudgments: rubric.artDirectionJudgments,
      readinessVerdict: rubric.readinessVerdict,
      effectiveStatus: rubric.effectiveStatus,
    },
  };
}

export function buildAdminJobIntelligence(jobId: string): AdminJobIntelligenceReport {
  const job = db.getProductionJobById(jobId);
  if (!job) {
    throw new Error("Production job not found");
  }
  const workspaceId = job.workspaceId;
  const linkedReq = job.requestId ? db.getCreativeRequestById(job.requestId) : undefined;
  const identityType: "artist" | "brand" = job.identity === "brand" ? "brand" : "artist";

  const artistDNA = identityType === "artist" ? db.getArtistDNA(workspaceId) : null;
  const brandCore = identityType === "brand" ? db.getBrandCore(workspaceId) : null;
  const brandDNA = identityType === "brand" ? db.getBrandDNA(workspaceId) : null;
  const legacyMemory = db.getCreativeMemory(workspaceId);
  const jobs = db.getProductionJobs(workspaceId);
  const assets = db.getAssets(workspaceId);
  const requests = db.getCreativeRequests(workspaceId);
  const memoryItems = db.getCreativeMemoryItems(workspaceId, { status: "active" });

  const briefText = [
    linkedReq?.briefDetails,
    linkedReq?.description,
    linkedReq?.instructions,
    job.clientVisibleNotes,
  ]
    .filter(Boolean)
    .join("\n");

  const entityType = job.releaseId
    ? "release"
    : (job as any).productId
    ? "product"
    : job.projectId
    ? "project"
    : undefined;
  const entityId = job.releaseId || (job as any).productId || job.projectId;

  const memoryResult = MemoryRetrievalService.retrieve(workspaceId, {
    query: `${linkedReq?.title || job.serviceName} ${briefText}`.trim(),
    entityType,
    entityId,
    identityType,
    serviceType: job.serviceId,
    limit: 10,
    minConfidence: 55,
  });

  const savedDir = (job as any).creativeDirection;
  const candidateFamilyId = savedDir?.compositionFamilyId;

  const antiRepetition = analyzeAntiRepetition({
    identityType,
    serviceType: job.serviceId,
    format: job.deliverables?.[0]?.format,
    aspectRatio: savedDir?.aspectRatio,
    title: linkedReq?.title || job.serviceName,
    briefText,
    candidateFamilyId,
    releaseId: job.releaseId,
    productId: (job as any).productId,
    momentId: (job as any).momentId,
    currentJobId: job.id,
    jobs,
    assets,
    requests,
    memoryItems,
    artistDNA,
    brandCore,
    brandDNA,
    memory: legacyMemory,
  });

  const recentFamilyCounts = computeRecentFamilyCounts(jobs, assets, job.id);
  const composition = selectCompositionDirections({
    identityType,
    serviceType: job.serviceId,
    format: job.deliverables?.[0]?.format,
    aspectRatio: savedDir?.aspectRatio,
    title: linkedReq?.title || job.serviceName,
    briefText,
    dnaKeywords: buildDnaKeywords(identityType, workspaceId),
    memoryDirectives: memoryResult.memories.map((m) => `${m.title} ${m.content}`),
    recentFamilyCounts,
  });

  const selectedComposition = candidateFamilyId
    ? COMPOSITION_FAMILIES.find((f) => f.id === candidateFamilyId) || composition.recommended.family
    : composition.recommended.family;

  let isNonCoverReleaseAsset = false;
  let releaseCoverReady = true;
  if (identityType === "artist" && job.releaseId) {
    const rel = db.getReleases(workspaceId).find((r) => r.id === job.releaseId);
    const isCover = isCoverArtworkRequest({
      serviceId: job.serviceId,
      serviceName: job.serviceName,
      releaseAssetKey: job.releaseAssetKey,
    });
    if (rel && !isCover) {
      isNonCoverReleaseAsset = true;
      releaseCoverReady = rel.coverStatus === "approved" || rel.coverStatus === "delivered" || Boolean(rel.coverUrl);
    }
  }

  const savedOverride: HumanArtDirectionOverride | undefined =
    (job as any).intelligenceSnapshot?.humanOverride;

  const rubric = evaluateCreativeQualityRubric({
    identityType,
    title: linkedReq?.title || job.serviceName,
    briefText,
    serviceType: job.serviceId,
    format: job.deliverables?.[0]?.format,
    aspectRatio: savedDir?.aspectRatio,
    selectedComposition,
    compositionResult: composition,
    antiRepetition,
    artistDNA,
    brandCore,
    brandDNA,
    memoryConflicts: memoryResult.conflicts,
    isNonCoverReleaseAsset,
    releaseCoverReady,
    job,
    humanOverride: savedOverride,
  });

  return {
    jobId: job.id,
    workspaceId,
    identityType,
    serviceName: job.serviceName,
    inferredFormat: inferTargetFormatAndAspect({
      serviceType: job.serviceId,
      format: job.deliverables?.[0]?.format,
      aspectRatio: savedDir?.aspectRatio,
      title: linkedReq?.title || job.serviceName,
      briefText,
    }),
    catalog: COMPOSITION_FAMILIES,
    memoryRetrieval: {
      emptyHistory: memoryResult.emptyHistory,
      confirmedItems: memoryResult.transparencySummaries.filter((s) => s.provenance === "confirmed"),
      inferredItems: memoryResult.transparencySummaries.filter((s) => s.provenance === "inferred"),
      conflicts: memoryResult.conflicts,
    },
    composition,
    antiRepetition,
    rubric,
    savedCreativeDirection: savedDir,
  };
}
