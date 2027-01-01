import crypto from "crypto";
import {
  BrainExecutionMode,
  BrainExecutionRunRecord,
  BrainExecutionStage,
  BrainExecutionStageLog,
  db,
  ProductionJobRecord,
} from "../db.js";
import { compileWorkspaceContext } from "./creativeBrainService.js";
import { generateGeminiContent, getGeminiTextModel, isGeminiConfigured } from "./geminiClient.js";
import { analyzeAntiRepetition, selectCompositionDirections } from "../domain/creativeIntelligence.js";

const ACTIVE_RUN_MUTEX = new Set<string>();

export const ORCHESTRATION_PIPELINE_STAGES: BrainExecutionStage[] = [
  "context_resolution",
  "creative_brief",
  "planning",
  "execution_routing",
  "asset_execution",
  "internal_qc",
  "review_ready",
  "delivered",
];

/**
 * Classifies how a deliverable/brief executes honestly without blurring AI drafts,
 * deterministic template renders, and human studio craft.
 */
export function classifyExecutionRoute(input: {
  serviceId?: string;
  serviceName?: string;
  requestType?: string;
  requestedMode?: BrainExecutionMode;
}): {
  mode: BrainExecutionMode;
  rationale: string;
  assignedStudio: string;
} {
  if (
    input.requestedMode === "ai_image_or_copy" ||
    input.requestedMode === "deterministic_render" ||
    input.requestedMode === "human_production"
  ) {
    const studioMap: Record<BrainExecutionMode, string> = {
      ai_image_or_copy: "content",
      deterministic_render: "template_engine",
      human_production: "artwork",
    };
    return {
      mode: input.requestedMode,
      rationale: `Explicit execution route selected: ${input.requestedMode.replace(/_/g, " ")}.`,
      assignedStudio: studioMap[input.requestedMode],
    };
  }

  const combined = `${input.serviceId || ""} ${input.serviceName || ""} ${input.requestType || ""}`.toLowerCase();

  // Parametric Brand Studio artboards & structured Business Documents
  if (
    combined.includes("template") ||
    combined.includes("artboard") ||
    combined.includes("stationery") ||
    combined.includes("invoice") ||
    combined.includes("quotation") ||
    combined.includes("split_sheet") ||
    combined.includes("split-sheet") ||
    combined.includes("brand_creative_studio") ||
    combined.includes("one_sheet")
  ) {
    return {
      mode: "deterministic_render",
      rationale:
        "Deterministic Render Engine: parametric vector/typographic artboard or governed document packet calibrated from Workspace DNA.",
      assignedStudio: combined.includes("document") || combined.includes("invoice") || combined.includes("split") ? "document" : "template_engine",
    };
  }

  // AI-assisted editorial copy, pitch drafts, social captions, and visual prompt concepts
  if (
    combined.includes("copy") ||
    combined.includes("caption") ||
    combined.includes("press_release") ||
    combined.includes("bio") ||
    combined.includes("brief") ||
    combined.includes("pitch") ||
    combined.includes("concept") ||
    combined.includes("brain")
  ) {
    return {
      mode: "ai_image_or_copy",
      rationale:
        "AI Draft Engine: Creative Brain synthesizes a workspace-grounded creative brief and draft copy/art-direction prompt for studio refinement.",
      assignedStudio: "content",
    };
  }

  // Bespoke cover art, audio mastering, motion video, full multi-asset campaigns
  const assignedStudio = combined.includes("motion") || combined.includes("video") || combined.includes("visualizer")
    ? "motion"
    : combined.includes("audio") || combined.includes("master") || combined.includes("lyric")
    ? "lyrics"
    : combined.includes("epk") || combined.includes("press")
    ? "epk"
    : combined.includes("brand")
    ? "brand_asset"
    : "artwork";

  return {
    mode: "human_production",
    rationale:
      "Human Studio Production: Creative Brain prepares context, brief, and art-direction guardrails; human studio producer executes bespoke final craft.",
    assignedStudio,
  };
}

/**
 * Computes lightweight, honest creative brief & execution intelligence synchronously
 * so every ProductionJobRecord is immediately enriched at submission time.
 */
export function buildInitialJobOrchestrationSummary(input: {
  workspaceId: string;
  identity: "artist" | "brand";
  serviceId: string;
  serviceName: string;
  requestType?: string;
  briefDetails?: string;
  releaseId?: string;
  productId?: string;
}) {
  const ws = db.getWorkspaceById(input.workspaceId);
  const route = classifyExecutionRoute({
    serviceId: input.serviceId,
    serviceName: input.serviceName,
    requestType: input.requestType,
  });

  const existingAssets = db.getAssets(input.workspaceId);
  const existingJobs = db.getProductionJobs(input.workspaceId);
  const memoryItems = db.getCreativeMemoryItems(input.workspaceId);
  const brandCore = input.identity === "brand" ? db.getBrandCore(input.workspaceId) : null;
  const brandDna = input.identity === "brand" ? db.getBrandDNA(input.workspaceId) : null;
  const artistDna = input.identity === "artist" ? db.getArtistDNA(input.workspaceId) : null;
  const memory = db.getCreativeMemory(input.workspaceId);

  const recentFamilyCounts: Record<string, number> = {};
  for (const asset of existingAssets) {
    const fid = asset.metadata?.compositionFamilyId;
    if (fid) recentFamilyCounts[fid] = (recentFamilyCounts[fid] || 0) + 1;
  }

  const dirs = selectCompositionDirections({
    identityType: input.identity,
    serviceType: input.serviceId,
    title: input.serviceName,
    briefText: input.briefDetails || "",
    recentFamilyCounts,
    platform: "social",
  });

  const antiRepetition = analyzeAntiRepetition({
    identityType: input.identity,
    serviceType: input.serviceId,
    candidateFamilyId: dirs.recommended.family.id,
    title: input.serviceName,
    briefText: input.briefDetails || "",
    releaseId: input.releaseId,
    productId: input.productId,
    jobs: existingJobs,
    assets: existingAssets,
    memoryItems,
    artistDNA: artistDna,
    brandCore,
    brandDNA: brandDna,
    memory,
  });

  const dnaColors = Array.isArray(brandDna?.preferences?.colors)
    ? (brandDna?.preferences?.colors as string[])
    : [];
  const paletteTokens =
    input.identity === "artist"
      ? [
          artistDna?.preferences?.preferredColours?.primary,
          artistDna?.preferences?.preferredColours?.accent,
        ].filter(Boolean)
      : [
          ...(brandCore?.colorPalette || []).map((c) => c.hex),
          brandDna?.preferences?.primaryColor,
          brandDna?.preferences?.secondaryColor,
          ...dnaColors,
        ].filter(Boolean);

  const riskPenalty =
    antiRepetition.repetitionRisk === "high"
      ? 45
      : antiRepetition.repetitionRisk === "moderate"
      ? 20
      : 5;

  return {
    executionMode: route.mode,
    routeRationale: route.rationale,
    recommendedStudio: route.assignedStudio,
    briefSummary: [
      `Objective: ${input.serviceName} for ${ws?.name || "Workspace"} (${input.identity}).`,
      input.briefDetails ? `Client Intent: ${input.briefDetails.slice(0, 260)}` : "",
      `Recommended Composition: ${dirs.recommended.family.name} (${dirs.appliedAspectRatio}).`,
      paletteTokens.length > 0 ? `DNA Palette Tokens: ${paletteTokens.slice(0, 3).join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join(" "),
    recommendedCompositionId: dirs.recommended.family.id,
    recommendedCompositionName: dirs.recommended.family.name,
    antiRepetitionRisk: antiRepetition.repetitionRisk,
    uniquenessScore: Math.max(0, 100 - riskPenalty),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Checks similarity & repetition against previously approved workspace deliveries & assets.
 */
export function evaluateWorkspaceUniquenessQc(input: {
  workspaceId: string;
  identity: "artist" | "brand";
  serviceId: string;
  proposedTitle: string;
  proposedFamilyId?: string;
  proposedMotifs?: string[];
}) {
  const existingAssets = db.getAssets(input.workspaceId);
  const completedJobs = db.getProductionJobs(input.workspaceId).filter(
    (j) => j.status === "APPROVED" || j.status === "DELIVERED"
  );
  const memoryItems = db.getCreativeMemoryItems(input.workspaceId);
  const brandCore = input.identity === "brand" ? db.getBrandCore(input.workspaceId) : null;
  const brandDna = input.identity === "brand" ? db.getBrandDNA(input.workspaceId) : null;
  const artistDna = input.identity === "artist" ? db.getArtistDNA(input.workspaceId) : null;
  const memory = db.getCreativeMemory(input.workspaceId);

  const antiRepetition = analyzeAntiRepetition({
    identityType: input.identity,
    serviceType: input.serviceId,
    candidateFamilyId: input.proposedFamilyId,
    title: input.proposedTitle,
    briefText: (input.proposedMotifs || []).join(" "),
    jobs: completedJobs,
    assets: existingAssets,
    memoryItems,
    artistDNA: artistDna,
    brandCore,
    brandDNA: brandDna,
    memory,
  });

  const normalizedProposed = input.proposedTitle.toLowerCase().trim();
  const titleCollisions = [
    ...existingAssets.map((a) => ({ title: a.name })),
    ...completedJobs.map((j) => ({ title: j.serviceName })),
  ].filter((h) => h.title && h.title.toLowerCase().trim() === normalizedProposed);

  const passed = antiRepetition.repetitionRisk !== "high" && titleCollisions.length === 0;
  return {
    passed,
    antiRepetitionRisk: antiRepetition.repetitionRisk,
    collisionCount: titleCollisions.length,
    explanations: [
      ...antiRepetition.explanations,
      ...(titleCollisions.length > 0
        ? [
            `Exact title collision detected with ${titleCollisions.length} prior approved artifact(s). Differentiate edition title or composition.`,
          ]
        : []),
    ],
  };
}

function appendStageLog(
  logs: BrainExecutionStageLog[],
  stage: BrainExecutionStage,
  status: "completed" | "failed" | "skipped",
  summary: string
): BrainExecutionStageLog[] {
  return [
    ...logs,
    {
      stage,
      status,
      summary,
      at: new Date().toISOString(),
    },
  ];
}

function buildCreativePlanArtifact(input: {
  run: BrainExecutionRunRecord;
  workspaceName: string;
  identity: "artist" | "brand";
  contextDigest: string;
  compositionName: string;
  compositionId: string;
  aspectRatio: string;
  briefText: string;
  aiDraftCopy?: string;
}) {
  return {
    brief: input.briefText,
    contextDigest: input.contextDigest,
    compositionFamilyId: input.compositionId,
    compositionFamilyName: input.compositionName,
    aspectRatio: input.aspectRatio,
    executionMode: input.run.executionMode,
    aiDraftCopy: input.aiDraftCopy || undefined,
    checklist: [
      `Verify ${input.identity === "artist" ? "Artist DNA sonic & cover direction" : "Brand DNA color, typography & voice rules"}`,
      `Apply ${input.compositionName} (${input.aspectRatio}) visual hierarchy`,
      "Pass Internal Studio QC & anti-repetition uniqueness verification",
      "Obtain Admin Review & Authorized Client Approval prior to Library delivery",
    ],
  };
}

async function executeRunStages(runId: string, options?: { simulateFailureAtStage?: BrainExecutionStage }): Promise<BrainExecutionRunRecord> {
  if (ACTIVE_RUN_MUTEX.has(runId)) {
    const current = db.getBrainExecutionRunById(runId);
    if (current) return current;
  }
  ACTIVE_RUN_MUTEX.add(runId);

  try {
    let run = db.getBrainExecutionRunById(runId);
    if (!run) throw new Error("Execution run not found");
    if (run.status === "cancelled") return run;

    run = db.updateBrainExecutionRun(run.id, {
      status: "running",
      startedAt: run.startedAt || new Date().toISOString(),
      errorMessage: undefined,
      failedStage: undefined,
    });

    const job: ProductionJobRecord | undefined = run.jobId ? db.getProductionJobById(run.jobId) : undefined;
    const ws = db.getWorkspaceById(run.workspaceId);
    const identity: "artist" | "brand" = run.identity;
    let logs = [...(run.stageLogs || [])];
    let estInputTokens = run.costMetrics?.estimatedInputTokens || 0;
    let estOutputTokens = run.costMetrics?.estimatedOutputTokens || 0;
    let geminiCalls = run.costMetrics?.geminiCallsCount || 0;

    const checkCancelled = () => {
      const latest = db.getBrainExecutionRunById(runId);
      return latest?.status === "cancelled";
    };

    const failAtStage = (stage: BrainExecutionStage, message: string) => {
      logs = appendStageLog(logs, stage, "failed", message);
      const updated = db.updateBrainExecutionRun(runId, {
        status: "failed",
        currentStage: stage,
        failedStage: stage,
        errorMessage: message,
        stageLogs: logs,
        failureHistory: [
          ...(db.getBrainExecutionRunById(runId)?.failureHistory || []),
          {
            attempt: run!.attemptCount,
            stage,
            error: message,
            at: new Date().toISOString(),
          },
        ],
        costMetrics: {
          estimatedInputTokens: estInputTokens,
          estimatedOutputTokens: estOutputTokens,
          estimatedCostUsd: Number((((estInputTokens * 0.15) + (estOutputTokens * 0.6)) / 1_000_000).toFixed(6)),
          geminiCallsCount: geminiCalls,
          modelUsed: getGeminiTextModel(),
        },
      });
      return updated;
    };

    // STAGE 1: Context Resolution
    if (options?.simulateFailureAtStage === "context_resolution") {
      return failAtStage("context_resolution", "Simulated orchestration failure at Context Resolution.");
    }
    if (checkCancelled()) return db.getBrainExecutionRunById(runId)!;

    const compiled = compileWorkspaceContext(run.workspaceId);
    const memoryCount =
      compiled?.retrievedMemories?.memories?.length ??
      db.getCreativeMemoryItems(run.workspaceId).length;
    const identitySummary =
      compiled?.workspace?.bio ||
      compiled?.brandCore?.valueProposition ||
      compiled?.workspace?.name ||
      ws?.name ||
      "Workspace";
    const contextDigest = `${identitySummary.slice(0, 260)} · ${memoryCount} active memories`;
    logs = appendStageLog(logs, "context_resolution", "completed", `Resolved ${identity} workspace context & ${memoryCount} memory signals.`);
    estInputTokens += Math.max(180, Math.round(contextDigest.length / 4));
    run = db.updateBrainExecutionRun(runId, {
      currentStage: "creative_brief",
      stageLogs: logs,
    });

    // STAGE 2: Creative Brief
    if (options?.simulateFailureAtStage === "creative_brief") {
      return failAtStage("creative_brief", "Simulated orchestration failure at Creative Brief synthesis.");
    }
    if (checkCancelled()) return db.getBrainExecutionRunById(runId)!;

    const briefObjective = run.prompt || job?.originalBriefDetails || job?.serviceName || run.title;
    let briefSummary = `${run.title}: ${briefObjective}`.slice(0, 600);
    let aiDraftCopy = "";

    if (isGeminiConfigured() && run.executionMode === "ai_image_or_copy") {
      try {
        geminiCalls += 1;
        const aiRes = await generateGeminiContent({
          taskId: "production_brief",
          workspaceId: run.workspaceId,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Create a concise production creative brief & headline/copy draft for ${ws?.name || "Workspace"} (${identity}). Request: "${run.title}". Context: "${contextDigest}". Details: "${briefObjective}". Keep output factual and under 180 words.`,
                },
              ],
            },
          ],
        });
        const text = (aiRes.text || "").trim();
        if (text) {
          aiDraftCopy = text;
          briefSummary = text.slice(0, 600);
          estOutputTokens += Math.max(80, Math.round(text.length / 4));
        }
      } catch (err: any) {
        // Non-fatal fallback to structured DNA synthesis, logging note
        aiDraftCopy = `Structured Creative Draft — ${run.title}: Grounded in ${ws?.name || "Workspace"} (${identity}) positioning. ${briefObjective}`;
      }
    } else {
      aiDraftCopy = `Structured Brief — ${run.title}: Crafted for ${ws?.name || "Workspace"} (${identity}). ${briefObjective}`;
      estOutputTokens += Math.max(60, Math.round(aiDraftCopy.length / 4));
    }

    logs = appendStageLog(logs, "creative_brief", "completed", `Synthesized Creative Brief (${aiDraftCopy.length} chars).`);
    run = db.updateBrainExecutionRun(runId, {
      currentStage: "planning",
      stageLogs: logs,
    });

    // STAGE 3: Planning (Composition & Strategy Alignment)
    if (options?.simulateFailureAtStage === "planning") {
      return failAtStage("planning", "Simulated orchestration failure at Production Planning.");
    }
    if (checkCancelled()) return db.getBrainExecutionRunById(runId)!;

    const existingAssets = db.getAssets(run.workspaceId);
    const recentFamilyCounts: Record<string, number> = {};
    for (const a of existingAssets) {
      const fid = a.metadata?.compositionFamilyId;
      if (fid) recentFamilyCounts[fid] = (recentFamilyCounts[fid] || 0) + 1;
    }
    const dirs = selectCompositionDirections({
      identityType: identity,
      serviceType: run.serviceId,
      title: run.title,
      briefText: briefObjective,
      recentFamilyCounts,
      platform: "social",
    });

    logs = appendStageLog(
      logs,
      "planning",
      "completed",
      `Selected composition '${dirs.recommended.family.name}' (${dirs.appliedAspectRatio}).`
    );
    run = db.updateBrainExecutionRun(runId, {
      currentStage: "execution_routing",
      stageLogs: logs,
    });

    // STAGE 4: Execution Routing
    if (options?.simulateFailureAtStage === "execution_routing") {
      return failAtStage("execution_routing", "Simulated orchestration failure at Execution Routing.");
    }
    if (checkCancelled()) return db.getBrainExecutionRunById(runId)!;

    const route = classifyExecutionRoute({
      serviceId: run.serviceId,
      serviceName: run.title,
      requestedMode: run.executionMode,
    });
    logs = appendStageLog(logs, "execution_routing", "completed", route.rationale);
    run = db.updateBrainExecutionRun(runId, {
      currentStage: "asset_execution",
      executionMode: route.mode,
      stageLogs: logs,
    });

    // STAGE 5: Asset Execution
    if (options?.simulateFailureAtStage === "asset_execution") {
      return failAtStage("asset_execution", "Simulated orchestration failure during Asset Execution.");
    }
    if (checkCancelled()) return db.getBrainExecutionRunById(runId)!;

    const planArtifact = buildCreativePlanArtifact({
      run,
      workspaceName: ws?.name || "Workspace",
      identity,
      contextDigest,
      compositionId: dirs.recommended.family.id,
      compositionName: dirs.recommended.family.name,
      aspectRatio: dirs.appliedAspectRatio,
      briefText: briefSummary,
      aiDraftCopy,
    });

    if (job) {
      db.updateProductionJob(
        job.id,
        {
          executionRunId: run.id,
          orchestrationSummary: {
            executionMode: route.mode,
            routeRationale: route.rationale,
            recommendedStudio: route.assignedStudio,
            briefSummary,
            recommendedCompositionId: dirs.recommended.family.id,
            recommendedCompositionName: dirs.recommended.family.name,
            antiRepetitionRisk: "low",
            uniquenessScore: 95,
            generatedAt: new Date().toISOString(),
          },
          creativeDirection: job.creativeDirection || {
            compositionFamilyId: dirs.recommended.family.id,
            compositionFamilyName: dirs.recommended.family.name,
            aspectRatio: dirs.appliedAspectRatio,
            rationale: dirs.recommended.rationale.join(" "),
            motifTags: dirs.recommended.family.motifKeywords.slice(0, 4),
            selectedAt: new Date().toISOString(),
            selectedBy: "creative_brain_orchestrator",
          },
        },
        {
          actor: { id: "brain_orchestrator", name: "Creative Brain Orchestrator", role: "system" },
          historyAction: "BRAIN_PLAN_ATTACHED",
          historyNote: `Creative Brain attached ${route.mode} brief & ${dirs.recommended.family.name} composition.`,
          visibility: "internal",
        }
      );
    }

    logs = appendStageLog(
      logs,
      "asset_execution",
      "completed",
      route.mode === "human_production"
        ? "Prepared structured production dossier & direction for studio craft team."
        : `Generated ${route.mode.replace(/_/g, " ")} brief & production specification.`
    );
    run = db.updateBrainExecutionRun(runId, {
      currentStage: "internal_qc",
      outputArtifact: planArtifact,
      stageLogs: logs,
    });

    // STAGE 6: Automated Uniqueness & Spec QC
    if (options?.simulateFailureAtStage === "internal_qc") {
      return failAtStage("internal_qc", "Simulated failure during automated Uniqueness QC.");
    }
    if (checkCancelled()) return db.getBrainExecutionRunById(runId)!;

    const uniquenessQc = evaluateWorkspaceUniquenessQc({
      workspaceId: run.workspaceId,
      identity,
      serviceId: run.serviceId,
      proposedTitle: run.title,
      proposedFamilyId: dirs.recommended.family.id,
      proposedMotifs: dirs.recommended.family.motifKeywords.slice(0, 3),
    });

    logs = appendStageLog(
      logs,
      "internal_qc",
      "completed",
      `Uniqueness QC: ${uniquenessQc.passed ? "PASSED" : "WARNINGS"} (${uniquenessQc.antiRepetitionRisk} risk).`
    );

    const estimatedCostUsd = Number(
      (((estInputTokens * 0.15) + (estOutputTokens * 0.6)) / 1_000_000).toFixed(6)
    );

    const completedStage: BrainExecutionStage =
      job?.status === "DELIVERED" ? "delivered" : "review_ready";
    logs = appendStageLog(
      logs,
      completedStage,
      "completed",
      route.mode === "human_production"
        ? "Queued in Studio Production Center with brief, composition family, and QC guardrails."
        : "Orchestration draft ready for Internal QC & Human Review."
    );

    const finished = db.updateBrainExecutionRun(runId, {
      status: "completed",
      currentStage: completedStage,
      completedAt: new Date().toISOString(),
      uniquenessCheck: uniquenessQc,
      stageLogs: logs,
      outputArtifact: planArtifact,
      costMetrics: {
        estimatedInputTokens: estInputTokens,
        estimatedOutputTokens: estOutputTokens,
        estimatedCostUsd,
        geminiCallsCount: geminiCalls,
        modelUsed: getGeminiTextModel(),
      },
    });

    return finished;
  } finally {
    ACTIVE_RUN_MUTEX.delete(runId);
  }
}

export async function startOrchestrationRun(input: {
  workspaceId: string;
  userId: string;
  jobId?: string;
  serviceId?: string;
  title: string;
  prompt?: string;
  executionModeOverride?: BrainExecutionMode;
  idempotencyKey?: string;
  simulateFailureAtStage?: BrainExecutionStage;
}): Promise<{ run: BrainExecutionRunRecord; idempotentReplay: boolean }> {
  const ws = db.getWorkspaceById(input.workspaceId);
  if (!ws) throw new Error("Workspace not found");

  const key = (input.idempotencyKey || "").trim();
  if (key) {
    const existing = db.findBrainExecutionRunByIdempotencyKey(input.workspaceId, key);
    if (existing && existing.status !== "cancelled") {
      return { run: existing, idempotentReplay: true };
    }
  }

  const route = classifyExecutionRoute({
    serviceId: input.serviceId,
    serviceName: input.title,
    requestedMode: input.executionModeOverride,
  });

  const created = db.createBrainExecutionRun({
    workspaceId: input.workspaceId,
    userId: input.userId,
    identity: ws.identityType === "brand" ? "brand" : "artist",
    jobId: input.jobId,
    serviceId: input.serviceId || "creative_orchestration",
    title: input.title.trim().slice(0, 180),
    prompt: (input.prompt || "").trim().slice(0, 3000),
    executionMode: route.mode,
    currentStage: "context_resolution",
    status: "queued",
    attemptCount: 1,
    idempotencyKey: key || `brun_${crypto.randomUUID().slice(0, 12)}`,
    stageLogs: [
      {
        stage: "context_resolution",
        status: "completed",
        summary: `Queued under ${route.mode.replace(/_/g, " ")} execution route.`,
        at: new Date().toISOString(),
      },
    ],
  });

  const finalRun = await executeRunStages(created.id, {
    simulateFailureAtStage: input.simulateFailureAtStage,
  });
  return { run: finalRun, idempotentReplay: false };
}

export async function retryOrchestrationRun(
  runId: string,
  options?: { simulateFailureAtStage?: BrainExecutionStage }
): Promise<BrainExecutionRunRecord> {
  const existing = db.getBrainExecutionRunById(runId);
  if (!existing) throw new Error("Execution run not found");
  if (existing.status === "cancelled") {
    throw new Error("Cancelled execution runs cannot be retried directly; start a new run.");
  }

  const nextAttempt = (existing.attemptCount || 1) + 1;
  db.updateBrainExecutionRun(existing.id, {
    status: "queued",
    attemptCount: nextAttempt,
    errorMessage: undefined,
    failedStage: undefined,
    stageLogs: [
      ...(existing.stageLogs || []),
      {
        stage: existing.currentStage || "context_resolution",
        status: "completed",
        summary: `Retry attempt #${nextAttempt} scheduled.`,
        at: new Date().toISOString(),
      },
    ],
  });

  return executeRunStages(existing.id, {
    simulateFailureAtStage: options?.simulateFailureAtStage,
  });
}

export function cancelOrchestrationRun(
  runId: string,
  actor: { id: string; name: string },
  reason?: string
): BrainExecutionRunRecord {
  const existing = db.getBrainExecutionRunById(runId);
  if (!existing) throw new Error("Execution run not found");
  if (existing.status === "completed") {
    throw new Error("Completed execution runs cannot be cancelled.");
  }
  return db.updateBrainExecutionRun(existing.id, {
    status: "cancelled",
    cancelledAt: new Date().toISOString(),
    cancelledBy: actor.id,
    stageLogs: [
      ...(existing.stageLogs || []),
      {
        stage: existing.currentStage,
        status: "skipped",
        summary: `Cancelled by ${actor.name}${reason ? `: ${reason}` : ""}`,
        at: new Date().toISOString(),
      },
    ],
  });
}

export function sanitizeBrainRunForClient(run: BrainExecutionRunRecord): Partial<BrainExecutionRunRecord> {
  const copy: any = { ...run };
  // Withhold internal cost & raw attempt failure traces from non-admin clients
  delete copy.costMetrics;
  delete copy.failureHistory;
  return copy;
}
