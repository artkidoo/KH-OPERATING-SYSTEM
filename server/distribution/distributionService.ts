import crypto from "crypto";
import { db, type DistributionEventRecord, type DistributionSubmissionRecord, type ReleaseRecord } from "../db";
import { inspectReleaseDistributionReadiness, type ReleaseDistributionReadinessReport } from "./releaseReadinessInspector";
import {
  getActiveDistributorProviderId,
  listDistributorProviderStatuses,
  resolveDistributorProvider,
  toSanitizedProviderStatus,
  type CanonicalDistributionPayload,
  type DistributorDeliveryStatus,
} from "./distributorProvider";
import { resolveCanonicalReleaseLinks } from "../../src/utils/releaseOperations";

function sanitizePublicSubmission(sub: DistributionSubmissionRecord) {
  return {
    id: sub.id,
    workspaceId: sub.workspaceId,
    releaseId: sub.releaseId,
    providerId: sub.providerId,
    idempotencyKey: sub.idempotencyKey,
    payloadHash: sub.payloadHash,
    status: sub.status,
    providerSubmissionId: sub.providerSubmissionId,
    attemptCount: sub.attemptCount,
    retryable: sub.retryable,
    lastErrorCode: sub.lastErrorCode,
    lastErrorMessage: sub.lastErrorMessage,
    scheduledFor: sub.scheduledFor,
    preparedAt: sub.preparedAt,
    submittedAt: sub.submittedAt,
    updatedAt: sub.updatedAt,
    preparedBy: sub.preparedBy,
    snapshotSummary: sub.snapshotSummary,
  };
}

export function buildCanonicalDistributionPayload(
  release: ReleaseRecord,
  report: ReleaseDistributionReadinessReport
): CanonicalDistributionPayload {
  const sortedTracks = Array.isArray(release.tracks)
    ? [...release.tracks].sort((a, b) => a.trackNumber - b.trackNumber)
    : [];
  const tracks = sortedTracks.map((t) => ({
    trackNumber: t.trackNumber,
    title: String(t.title || "").trim(),
    ...(t.isrc ? { isrc: String(t.isrc).trim().toUpperCase() } : {}),
    ...(t.durationSeconds ? { durationSeconds: Number(t.durationSeconds) } : {}),
    ...(typeof (t as any).explicit === "boolean" ? { explicit: Boolean((t as any).explicit) } : {}),
  }));

  // Strictly metadata only: NEVER include private storageKey, localPath, or internal master audio URLs
  const destinationTargets = Array.isArray(release.targetPlatforms)
    ? Array.from(new Set(release.targetPlatforms.map((p) => String(p || "").trim()).filter(Boolean)))
    : [];

  return {
    schemaVersion: "1.0",
    releaseId: release.id,
    workspaceId: release.workspaceId,
    title: String(release.title || "").trim(),
    artistName: String(release.artistName || "").trim(),
    featuredArtists: Array.isArray(release.featuredArtists)
      ? release.featuredArtists.map((a) => String(a || "").trim()).filter(Boolean)
      : [],
    releaseType: String(release.releaseType || "Single").trim(),
    releaseDate: String(release.releaseDate || "").trim(),
    primaryGenre: String(release.primaryGenre || release.genre || "").trim(),
    secondaryGenres: Array.isArray(release.secondaryGenres)
      ? release.secondaryGenres.map((g) => String(g || "").trim()).filter(Boolean)
      : [],
    explicitContent:
      release.explicitContent === "explicit" || release.explicitContent === "clean"
        ? release.explicitContent
        : "unknown",
    primaryLanguage: String(release.primaryLanguage || "").trim(),
    ...(release.upc ? { upc: String(release.upc).trim() } : {}),
    tracks,
    artworkMeta: {
      present: report.artwork.present,
      ...(report.artwork.format ? { format: report.artwork.format } : {}),
      ...(report.artwork.width ? { width: report.artwork.width } : {}),
      ...(report.artwork.height ? { height: report.artwork.height } : {}),
      ...(report.artwork.colorSpace ? { colorSpace: report.artwork.colorSpace } : {}),
    },
    audioMeta: {
      trackCount: report.audio.trackCount,
      allLossless: report.audio.allLossless,
    },
    destinationTargets,
    rightsSummary: {
      masterBalanced100: report.ownership.master.balanced100,
      publishingBalanced100: report.ownership.publishing.balanced100,
      executed: report.ownership.master.executed && report.ownership.publishing.executed,
    },
    preparedAt: new Date().toISOString(),
  };
}

function hashCanonicalPayload(payload: CanonicalDistributionPayload): string {
  const { preparedAt: _ignored, ...deterministic } = payload;
  return crypto.createHash("sha256").update(JSON.stringify(deterministic)).digest("hex").slice(0, 24);
}

function buildIdempotencyKey(releaseId: string, providerId: string, payloadHash: string): string {
  return `khdist_${releaseId}_${providerId}_${payloadHash}`;
}

export function getReleaseDistributionSummary(workspaceId: string, releaseId: string, profileId?: string) {
  const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
  if (!release) return null;

  const report = inspectReleaseDistributionReadiness({
    release,
    assets: db.getAssets(workspaceId),
    profileId,
    includeCollaboratorDetails: true,
  });

  const activeProvider = resolveDistributorProvider();
  const submissions = db
    .getDistributionSubmissions({ workspaceId, releaseId })
    .map(sanitizePublicSubmission);
  const events = db.getDistributionEvents({ workspaceId, releaseId, limit: 50 });

  return {
    releaseId: release.id,
    distributionStatus: release.distributionStatus || "not_submitted",
    readinessStage: report.readinessStage,
    distributionPath: release.distributionPath || "independent",
    distributionProviderId: release.distributionProviderId || activeProvider.id,
    distributionExternalId: release.distributionExternalId || null,
    distributionSubmittedAt: release.distributionSubmittedAt || null,
    distributionScheduledFor: release.distributionScheduledFor || null,
    distributionLastError: release.distributionLastError || null,
    blockingReasons: report.blockingReasons,
    provider: toSanitizedProviderStatus(activeProvider),
    providers: listDistributorProviderStatuses(),
    latestSubmission: submissions[0] || null,
    submissions,
    events,
    report,
  };
}

export async function prepareReleaseDistributionSubmission(params: {
  workspaceId: string;
  releaseId: string;
  providerId?: string;
  profileId?: string;
  actorType: "artist" | "admin";
  actorLabel: string;
}): Promise<
  | { ok: true; submission: ReturnType<typeof sanitizePublicSubmission>; reused: boolean; report: ReleaseDistributionReadinessReport }
  | { ok: false; status: number; code: string; error: string; blockingReasons?: string[]; report?: ReleaseDistributionReadinessReport }
> {
  const release = db
    .getReleases(params.workspaceId, { includeArchived: true })
    .find((r) => r.id === params.releaseId);
  if (!release) {
    return { ok: false, status: 404, code: "RELEASE_NOT_FOUND", error: "Release not found." };
  }

  const report = inspectReleaseDistributionReadiness({
    release,
    assets: db.getAssets(params.workspaceId),
    profileId: params.profileId,
    includeCollaboratorDetails: true,
  });

  if (report.counts.needs_attention > 0 || report.blockingReasons.length > 0) {
    db.createDistributionEvent({
      workspaceId: params.workspaceId,
      releaseId: release.id,
      providerId: params.providerId || getActiveDistributorProviderId(),
      eventType: "preparation_blocked",
      severity: "warning",
      message: `Distribution preparation blocked by ${report.blockingReasons.length} unresolved readiness issue(s).`,
      actorType: params.actorType,
      actorLabel: params.actorLabel,
      metadata: {
        readinessStage: report.readinessStage,
        blockingCount: report.blockingReasons.length,
      },
    });
    return {
      ok: false,
      status: 422,
      code: "DISTRIBUTION_NOT_READY",
      error: "Resolve blocking release readiness issues before preparing distributor delivery.",
      blockingReasons: report.blockingReasons,
      report,
    };
  }

  const adapter = resolveDistributorProvider(params.providerId);
  const canonicalPayload = buildCanonicalDistributionPayload(release, report);
  const prepCheck = adapter.prepareSubmission(canonicalPayload);
  if (!prepCheck.ok) {
    return {
      ok: false,
      status: 422,
      code: "PROVIDER_PAYLOAD_INVALID",
      error: prepCheck.errors[0] || "Release package failed provider payload validation.",
      blockingReasons: prepCheck.errors,
      report,
    };
  }

  const payloadHash = hashCanonicalPayload(prepCheck.normalizedPayload);
  const idempotencyKey = buildIdempotencyKey(release.id, adapter.id, payloadHash);
  const existing = db.getDistributionSubmissionByIdempotencyKey(idempotencyKey);
  if (existing) {
    return { ok: true, submission: sanitizePublicSubmission(existing), reused: true, report };
  }

  const submission = db.upsertDistributionSubmission({
    workspaceId: params.workspaceId,
    releaseId: release.id,
    providerId: adapter.id,
    idempotencyKey,
    payloadHash,
    status: "prepared",
    attemptCount: 0,
    retryable: true,
    snapshot: prepCheck.normalizedPayload as unknown as Record<string, unknown>,
    snapshotSummary: {
      title: prepCheck.normalizedPayload.title,
      artistName: prepCheck.normalizedPayload.artistName,
      releaseType: prepCheck.normalizedPayload.releaseType,
      releaseDate: prepCheck.normalizedPayload.releaseDate,
      trackCount: prepCheck.normalizedPayload.tracks.length,
      hasCover: prepCheck.normalizedPayload.artworkMeta.present,
      ...(prepCheck.normalizedPayload.upc ? { upc: prepCheck.normalizedPayload.upc } : {}),
      explicitContent: prepCheck.normalizedPayload.explicitContent,
      primaryLanguage: prepCheck.normalizedPayload.primaryLanguage || undefined,
      destinationTargets: prepCheck.normalizedPayload.destinationTargets,
    },
    preparedBy: params.actorLabel,
  });

  db.updateRelease(release.id, params.workspaceId, {
    distributionReadinessStage: report.readinessStage,
    distributionProviderId: adapter.id,
  });

  db.createDistributionEvent({
    workspaceId: params.workspaceId,
    releaseId: release.id,
    submissionId: submission.id,
    providerId: adapter.id,
    eventType: "submission_prepared",
    severity: "info",
    message: `Prepared idempotent distribution package (${payloadHash.slice(0, 8)}). No external delivery executed yet.`,
    actorType: params.actorType,
    actorLabel: params.actorLabel,
    metadata: { idempotencyKey, trackCount: prepCheck.normalizedPayload.tracks.length },
  });

  await db.flushPersistence();
  return { ok: true, submission: sanitizePublicSubmission(submission), reused: false, report };
}

export async function submitReleaseDistribution(params: {
  workspaceId: string;
  releaseId: string;
  providerId?: string;
  profileId?: string;
  actorType: "artist" | "admin";
  actorLabel: string;
}): Promise<
  | { ok: true; submission: ReturnType<typeof sanitizePublicSubmission>; deduplicated: boolean }
  | { ok: false; status: number; code: string; error: string; submission?: ReturnType<typeof sanitizePublicSubmission>; blockingReasons?: string[] }
> {
  const prep = await prepareReleaseDistributionSubmission(params);
  if (prep.ok === false) {
    return prep as {
      ok: false;
      status: number;
      code: string;
      error: string;
      blockingReasons?: string[];
    };
  }

  const rawExisting = db.getDistributionSubmissionById(prep.submission.id)!;
  if (
    rawExisting.status === "submitted" ||
    rawExisting.status === "processing" ||
    rawExisting.status === "accepted" ||
    rawExisting.status === "scheduled" ||
    rawExisting.status === "live"
  ) {
    return {
      ok: true,
      submission: sanitizePublicSubmission(rawExisting),
      deduplicated: true,
    };
  }

  const adapter = resolveDistributorProvider(params.providerId || rawExisting.providerId);
  if (!adapter.isConfigured() || !adapter.supportsLiveSubmission) {
    const failedSub = db.upsertDistributionSubmission({
      ...rawExisting,
      status: "prepared",
      retryable: true,
      lastErrorCode: "PROVIDER_NOT_CONFIGURED",
      lastErrorMessage:
        "No accredited music distributor is configured on this server. Prepared package is saved and ready for future delivery.",
    });

    db.createDistributionEvent({
      workspaceId: params.workspaceId,
      releaseId: params.releaseId,
      submissionId: failedSub.id,
      providerId: adapter.id,
      eventType: "submission_unavailable",
      severity: "warning",
      message:
        "Live distributor submission skipped: no accredited distributor adapter is configured on this server.",
      actorType: params.actorType,
      actorLabel: params.actorLabel,
      metadata: {
        errorCode: "PROVIDER_NOT_CONFIGURED",
        missingEnvVars: adapter.getMissingEnvVars(),
      },
    });
    await db.flushPersistence();

    return {
      ok: false,
      status: 503,
      code: "PROVIDER_NOT_CONFIGURED",
      error:
        "No accredited music distributor is configured on this server. Your validated preparation package is saved, and the release has NOT been marked submitted.",
      submission: sanitizePublicSubmission(failedSub),
    };
  }

  const result = await adapter.submitRelease(
    rawExisting.snapshot as unknown as CanonicalDistributionPayload,
    { idempotencyKey: rawExisting.idempotencyKey }
  );
  const now = new Date().toISOString();

  if (!result.ok) {
    const updatedSub = db.upsertDistributionSubmission({
      ...rawExisting,
      status: "failed",
      attemptCount: (rawExisting.attemptCount || 0) + 1,
      retryable: result.retryable,
      lastErrorCode: result.errorCode || "SUBMISSION_FAILED",
      lastErrorMessage: result.errorMessage || "Distributor rejected the delivery request.",
    });
    db.updateRelease(params.releaseId, params.workspaceId, {
      distributionStatus: "failed",
      distributionReadinessStage: "failed",
      distributionProviderId: adapter.id,
      distributionLastError: updatedSub.lastErrorMessage,
    });
    db.createDistributionEvent({
      workspaceId: params.workspaceId,
      releaseId: params.releaseId,
      submissionId: updatedSub.id,
      providerId: adapter.id,
      eventType: "submission_failed",
      severity: "error",
      message: updatedSub.lastErrorMessage || "Distribution submission failed.",
      actorType: params.actorType,
      actorLabel: params.actorLabel,
      metadata: { errorCode: updatedSub.lastErrorCode, retryable: updatedSub.retryable },
    });
    await db.flushPersistence();
    return {
      ok: false,
      status: 502,
      code: updatedSub.lastErrorCode || "SUBMISSION_FAILED",
      error: updatedSub.lastErrorMessage || "Distributor delivery failed.",
      submission: sanitizePublicSubmission(updatedSub),
    };
  }

  const nextStatus: DistributorDeliveryStatus = result.status || "submitted";
  const updatedSub = db.upsertDistributionSubmission({
    ...rawExisting,
    status: nextStatus,
    providerSubmissionId: result.providerSubmissionId,
    scheduledFor: result.scheduledFor,
    attemptCount: (rawExisting.attemptCount || 0) + 1,
    retryable: false,
    lastErrorCode: undefined,
    lastErrorMessage: undefined,
    submittedAt: now,
  });

  db.updateRelease(params.releaseId, params.workspaceId, {
    distributionStatus: nextStatus,
    distributionReadinessStage:
      nextStatus === "processing" ? "submitted" : nextStatus,
    distributionProviderId: adapter.id,
    distributionExternalId: result.providerSubmissionId,
    distributionSubmittedAt: now,
    ...(result.scheduledFor ? { distributionScheduledFor: result.scheduledFor } : {}),
    distributionLastError: undefined,
  });

  db.createDistributionEvent({
    workspaceId: params.workspaceId,
    releaseId: params.releaseId,
    submissionId: updatedSub.id,
    providerId: adapter.id,
    eventType: "submission_sent",
    severity: "info",
    message: `Release submitted to ${adapter.displayName} (status: ${nextStatus}).`,
    actorType: params.actorType,
    actorLabel: params.actorLabel,
    metadata: { providerSubmissionId: result.providerSubmissionId },
  });

  await db.flushPersistence();
  return { ok: true, submission: sanitizePublicSubmission(updatedSub), deduplicated: false };
}

export async function retryReleaseDistributionSubmission(params: {
  workspaceId: string;
  releaseId: string;
  submissionId?: string;
  actorType: "artist" | "admin";
  actorLabel: string;
}) {
  const candidates = db.getDistributionSubmissions({
    workspaceId: params.workspaceId,
    releaseId: params.releaseId,
  });
  const target = params.submissionId
    ? candidates.find((s) => s.id === params.submissionId)
    : candidates[0];

  if (!target) {
    return {
      ok: false as const,
      status: 404,
      code: "SUBMISSION_NOT_FOUND",
      error: "No distribution submission found to retry for this release.",
    };
  }
  if (target.status !== "failed" && target.status !== "prepared") {
    return {
      ok: false as const,
      status: 409,
      code: "SUBMISSION_NOT_RETRYABLE",
      error: `Submission is in status '${target.status}' and cannot be retried.`,
    };
  }
  if (!target.retryable) {
    return {
      ok: false as const,
      status: 409,
      code: "SUBMISSION_NON_RETRYABLE",
      error: "This failure is marked non-retryable. Fix the underlying issue and prepare a new submission.",
    };
  }

  return submitReleaseDistribution({
    workspaceId: params.workspaceId,
    releaseId: params.releaseId,
    providerId: target.providerId,
    actorType: params.actorType,
    actorLabel: params.actorLabel,
  });
}

export async function ingestDistributionWebhook(params: {
  providerId: string;
  rawBody: Buffer | string;
  parsedBody: unknown;
  headers: Record<string, string | string[] | undefined>;
}): Promise<
  | { ok: true; duplicate: boolean; eventId: string; status: string }
  | { ok: false; status: number; code: string; error: string }
> {
  const adapter = resolveDistributorProvider(params.providerId);
  const sigCheck = adapter.verifyWebhookSignature(params.rawBody, params.headers);
  if (!sigCheck.ok) {
    return {
      ok: false,
      status: sigCheck.code === "WEBHOOK_SECRET_NOT_CONFIGURED" ? 503 : 401,
      code: sigCheck.code || "INVALID_WEBHOOK_SIGNATURE",
      error: sigCheck.error || "Invalid webhook signature.",
    };
  }

  const evt = adapter.parseWebhookEvent(params.parsedBody);
  if (!evt || !evt.externalEventId || !evt.status) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_WEBHOOK_PAYLOAD",
      error: "Webhook payload could not be parsed into a valid delivery event.",
    };
  }

  // Replay & duplicate event protection
  const dup = db.getDistributionEvents({
    providerId: adapter.id,
    externalEventId: evt.externalEventId,
    limit: 1,
  });
  if (dup.length > 0) {
    return { ok: true, duplicate: true, eventId: dup[0].id, status: evt.status };
  }

  const submission = evt.providerSubmissionId
    ? db
        .getDistributionSubmissions({ providerId: adapter.id })
        .find((s) => s.providerSubmissionId === evt.providerSubmissionId)
    : evt.releaseId
    ? db.getDistributionSubmissions({ releaseId: evt.releaseId, providerId: adapter.id })[0]
    : undefined;

  const releaseId = submission?.releaseId || evt.releaseId;
  if (!releaseId) {
    return {
      ok: false,
      status: 404,
      code: "RELEASE_NOT_FOUND",
      error: "Webhook event does not match a known release or submission.",
    };
  }

  const workspace = db
    .getAllWorkspaces()
    .find((ws) => db.getReleases(ws.id, { includeArchived: true }).some((r) => r.id === releaseId));
  if (!workspace) {
    return {
      ok: false,
      status: 404,
      code: "RELEASE_NOT_FOUND",
      error: "Referenced release workspace not found.",
    };
  }

  const release = db
    .getReleases(workspace.id, { includeArchived: true })
    .find((r) => r.id === releaseId)!;

  // Validate safe DSP URLs if supplied by webhook
  const safeDspUpdates: Record<string, string> = {};
  if (evt.dspLinks && typeof evt.dspLinks === "object") {
    for (const [k, v] of Object.entries(evt.dspLinks)) {
      if (
        ["spotify", "appleMusic", "youtube", "audiomack", "boomplay", "deezer", "tidal", "distributorUrl"].includes(k) &&
        typeof v === "string" &&
        /^https:\/\//i.test(v.trim())
      ) {
        safeDspUpdates[k] = v.trim();
      }
    }
  }

  // Only allow live status if a valid main release link exists
  let effectiveStatus: DistributorDeliveryStatus = evt.status;
  const mergedDspLinks = { ...(release.dspLinks || {}), ...safeDspUpdates };
  if (
    effectiveStatus === "live" &&
    !resolveCanonicalReleaseLinks({ ...release, dspLinks: mergedDspLinks }).hasMainReleaseLink
  ) {
    effectiveStatus = "accepted";
  }

  if (submission) {
    db.upsertDistributionSubmission({
      ...submission,
      status: effectiveStatus,
      ...(evt.scheduledFor ? { scheduledFor: evt.scheduledFor } : {}),
      retryable: effectiveStatus === "failed",
      lastErrorCode: evt.errorCode,
      lastErrorMessage: evt.errorMessage,
    });
  }

  db.updateRelease(release.id, workspace.id, {
    distributionStatus: effectiveStatus,
    distributionReadinessStage:
      effectiveStatus === "processing" ? "submitted" : effectiveStatus,
    ...(evt.scheduledFor ? { distributionScheduledFor: evt.scheduledFor } : {}),
    ...(Object.keys(safeDspUpdates).length > 0 ? { dspLinks: mergedDspLinks } : {}),
    ...(evt.errorMessage ? { distributionLastError: evt.errorMessage } : { distributionLastError: undefined }),
  });

  const savedEvent: DistributionEventRecord = db.createDistributionEvent({
    workspaceId: workspace.id,
    releaseId: release.id,
    submissionId: submission?.id,
    providerId: adapter.id,
    eventType: `webhook_${effectiveStatus}`,
    severity: effectiveStatus === "failed" || effectiveStatus === "rejected" ? "error" : "info",
    message: evt.message || `Webhook status update received: ${effectiveStatus}`,
    actorType: "webhook",
    actorLabel: adapter.displayName,
    externalEventId: evt.externalEventId,
    metadata: {
      occurredAt: evt.occurredAt,
      ...(evt.errorCode ? { errorCode: evt.errorCode } : {}),
      ...(Object.keys(safeDspUpdates).length > 0 ? { dspKeys: Object.keys(safeDspUpdates) } : {}),
    },
  });

  await db.flushPersistence();
  return { ok: true, duplicate: false, eventId: savedEvent.id, status: effectiveStatus };
}
