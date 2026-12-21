import type { Router, Request, Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "../routes";
import { db } from "../db";
import { isFullSystemAdmin } from "../security/guards";
import {
  listDistributorProviderStatuses,
  DISTRIBUTOR_CONFIG_REQUIREMENTS,
} from "../distribution/distributorProvider";
import {
  getReleaseDistributionSummary,
  ingestDistributionWebhook,
  prepareReleaseDistributionSubmission,
  retryReleaseDistributionSubmission,
  submitReleaseDistribution,
} from "../distribution/distributionService";
import {
  getPublicReleasePressKitBySlug,
  getWorkspaceReleasePressKit,
  collectApprovedReleasePromoAssets,
} from "../domain/releasePressKit";
import { buildReleasePostReleaseIntelligence } from "../domain/releaseIntelligence";
import { inspectReleaseDistributionReadiness } from "../distribution/releaseReadinessInspector";

interface ReleaseDistributionRouteDeps {
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceAccess: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceIdentity: (
    expected: "artist" | "brand"
  ) => (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireAdmin: (roles: string[]) => (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
  canManageWorkspace: (user: any, workspaceId: string) => boolean;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);
}

function isValidEmailOrEmpty(raw: string): boolean {
  if (!raw) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) && raw.length <= 160;
}

export function registerReleaseDistributionRoutes(
  apiRouter: Router,
  deps: ReleaseDistributionRouteDeps
) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    requireAdmin,
    canEditWorkspaceContent,
    canManageWorkspace,
  } = deps;

  // ---------------------------------------------------------------------------
  // 1. DISTRIBUTOR PROVIDER STATUS (SANITIZED — NEVER EXPOSES SECRETS)
  // ---------------------------------------------------------------------------
  apiRouter.get(
    "/workspaces/:workspaceId/distribution/providers",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({
        success: true,
        providers: listDistributorProviderStatuses(),
        requirements: DISTRIBUTOR_CONFIG_REQUIREMENTS.map((r) => ({
          envVar: r.envVar,
          label: r.label,
          required: r.required,
          description: r.description,
        })),
      });
    }
  );

  // ---------------------------------------------------------------------------
  // 2. RELEASE DISTRIBUTION STATUS, SUBMISSIONS, EVENTS & PREPARATION
  // ---------------------------------------------------------------------------
  apiRouter.get(
    "/workspaces/:workspaceId/releases/:releaseId/distribution",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId) && !canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({
          error: "Forbidden: Distribution state is restricted to workspace owners, admins, and editors.",
        });
      }
      const profileId = typeof req.query.profile === "string" ? req.query.profile : undefined;
      const summary = getReleaseDistributionSummary(workspaceId, releaseId, profileId);
      if (!summary) {
        return res.status(404).json({ error: "Release not found" });
      }
      return res.json({ success: true, distribution: summary });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/releases/:releaseId/distribution/prepare",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId) && !canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to prepare distribution." });
      }
      const providerId = typeof req.body?.providerId === "string" ? req.body.providerId.trim() : undefined;
      const profileId = typeof req.body?.profileId === "string" ? req.body.profileId.trim() : undefined;
      const result = await prepareReleaseDistributionSubmission({
        workspaceId,
        releaseId,
        providerId,
        profileId,
        actorType: "artist",
        actorLabel: req.user!.fullName || req.user!.email || "Artist",
      });
      if (result.ok === false) {
        const fail = result as { ok: false; status: number; code: string; error: string; blockingReasons?: string[]; report?: any };
        return res.status(fail.status).json({
          error: fail.error,
          code: fail.code,
          blockingReasons: fail.blockingReasons,
          report: fail.report,
        });
      }
      const okRes = result as { ok: true; reused: boolean; submission: any; report: any };
      return res.json({
        success: true,
        reused: okRes.reused,
        submission: okRes.submission,
        readinessStage: okRes.report.readinessStage,
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/releases/:releaseId/distribution/submit",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId) && !canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit release." });
      }
      const providerId = typeof req.body?.providerId === "string" ? req.body.providerId.trim() : undefined;
      const profileId = typeof req.body?.profileId === "string" ? req.body.profileId.trim() : undefined;
      const result = await submitReleaseDistribution({
        workspaceId,
        releaseId,
        providerId,
        profileId,
        actorType: "artist",
        actorLabel: req.user!.fullName || req.user!.email || "Artist",
      });
      if (result.ok === false) {
        const fail = result as { ok: false; status: number; code: string; error: string; submission?: any; blockingReasons?: string[] };
        return res.status(fail.status).json({
          error: fail.error,
          code: fail.code,
          submission: fail.submission,
          blockingReasons: fail.blockingReasons,
        });
      }
      const okRes = result as { ok: true; deduplicated: boolean; submission: any };
      return res.json({
        success: true,
        deduplicated: okRes.deduplicated,
        submission: okRes.submission,
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/releases/:releaseId/distribution/retry",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId) && !canManageWorkspace(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to retry distribution." });
      }
      const submissionId = typeof req.body?.submissionId === "string" ? req.body.submissionId.trim() : undefined;
      const result = await retryReleaseDistributionSubmission({
        workspaceId,
        releaseId,
        submissionId,
        actorType: "artist",
        actorLabel: req.user!.fullName || req.user!.email || "Artist",
      });
      if (result.ok === false) {
        const fail = result as { ok: false; status: number; code: string; error: string; submission?: any };
        return res.status(fail.status).json({
          error: fail.error,
          code: fail.code,
          submission: fail.submission,
        });
      }
      const okRes = result as { ok: true; deduplicated: boolean; submission: any };
      return res.json({
        success: true,
        deduplicated: okRes.deduplicated,
        submission: okRes.submission,
      });
    }
  );

  // ---------------------------------------------------------------------------
  // 3. SIGNED DISTRIBUTOR WEBHOOK RECEIVER (HMAC-SHA256 + REPLAY DEDUP)
  // ---------------------------------------------------------------------------
  apiRouter.post("/webhooks/distribution/:provider", async (req: Request, res: Response) => {
    const providerId = String(req.params.provider || "").trim().toLowerCase();
    const rawBody =
      (req as Request & { rawBody?: Buffer }).rawBody ||
      Buffer.from(JSON.stringify(req.body || {}), "utf8");
    const result = await ingestDistributionWebhook({
      providerId,
      rawBody,
      parsedBody: req.body,
      headers: req.headers,
    });
    if (result.ok === false) {
      const fail = result as { ok: false; status: number; code: string; error: string };
      return res.status(fail.status).json({ error: fail.error, code: fail.code });
    }
    const okRes = result as { ok: true; duplicate: boolean; eventId: string; status: string };
    return res.json({
      success: true,
      duplicate: okRes.duplicate,
      eventId: okRes.eventId,
      status: okRes.status,
    });
  });

  // ---------------------------------------------------------------------------
  // 4. RELEASE-LINKED PRESS KIT (STRICTLY APPROVED ARTIST DNA + RELEASE DATA)
  // ---------------------------------------------------------------------------
  apiRouter.get(
    "/workspaces/:workspaceId/releases/:releaseId/press-kit",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      const data = getWorkspaceReleasePressKit(workspaceId, releaseId);
      if (!data) {
        return res.status(404).json({ error: "Release not found" });
      }
      return res.json({ success: true, ...data });
    }
  );

  apiRouter.put(
    "/workspaces/:workspaceId/releases/:releaseId/press-kit",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update release press kit." });
      }
      const release = db.getReleases(workspaceId, { includeArchived: true }).find((r) => r.id === releaseId);
      if (!release) {
        return res.status(404).json({ error: "Release not found" });
      }

      const b = req.body || {};
      const approvedContactEmail = sanitizeText(b.approvedContactEmail, 160);
      if (!isValidEmailOrEmpty(approvedContactEmail)) {
        return res.status(400).json({ error: "Please provide a valid approved contact email address." });
      }

      // Only allow URLs belonging to approved release-owned promo assets (never arbitrary URLs)
      const validReleaseAssetUrls = new Set(collectApprovedReleasePromoAssets(release).map((a) => a.url));
      const approvedAssetUrls: string[] | undefined = Array.isArray(b.approvedAssetUrls)
        ? Array.from(
            new Set<string>(
              b.approvedAssetUrls
                .map((u: unknown) => String(u || "").trim())
                .filter((u: string) => validReleaseAssetUrls.has(u))
            )
          )
        : release.pressKitConfig?.approvedAssetUrls;

      const updatedConfig = {
        enabled: Boolean(b.enabled),
        headlineNote: sanitizeText(b.headlineNote, 240) || undefined,
        approvedContactName: sanitizeText(b.approvedContactName, 120) || undefined,
        approvedContactEmail: approvedContactEmail || undefined,
        approvedContactRole: sanitizeText(b.approvedContactRole, 80) || undefined,
        approvedAssetUrls,
        showArtistBio: b.showArtistBio !== undefined ? Boolean(b.showArtistBio) : true,
        showSongStory: b.showSongStory !== undefined ? Boolean(b.showSongStory) : true,
        showTracklist: b.showTracklist !== undefined ? Boolean(b.showTracklist) : true,
        showCredits: b.showCredits !== undefined ? Boolean(b.showCredits) : true,
        showSocialLinks: b.showSocialLinks !== undefined ? Boolean(b.showSocialLinks) : true,
        updatedAt: new Date().toISOString(),
        updatedBy: req.user!.fullName || req.user!.email || "Artist",
      };

      db.updateRelease(release.id, workspaceId, { pressKitConfig: updatedConfig });
      try {
        await db.flushPersistence();
      } catch {
        return res.status(503).json({ error: "Persistence write failed", code: "PERSISTENCE_WRITE_FAILED" });
      }
      const next = getWorkspaceReleasePressKit(workspaceId, release.id);
      return res.json({ success: true, ...next });
    }
  );

  apiRouter.get("/public/releases/:slug/press-kit", (req: Request, res: Response) => {
    const pressKit = getPublicReleasePressKitBySlug(req.params.slug);
    if (!pressKit) {
      return res.status(404).json({
        error: "Public release press kit not found or not enabled.",
      });
    }
    return res.json({ success: true, pressKit });
  });

  // ---------------------------------------------------------------------------
  // 5. POST-RELEASE INTELLIGENCE (SEPARATES VERIFIED STREAMS FROM LINK CLICKS)
  // ---------------------------------------------------------------------------
  apiRouter.get(
    "/workspaces/:workspaceId/releases/:releaseId/intelligence",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, releaseId } = req.params;
      const intelligence = buildReleasePostReleaseIntelligence(workspaceId, releaseId);
      if (!intelligence) {
        return res.status(404).json({ error: "Release not found" });
      }
      return res.json({ success: true, intelligence });
    }
  );

  // ---------------------------------------------------------------------------
  // 6. ADMIN RELEASE & DISTRIBUTION OPERATIONS (RBAC ENFORCED)
  // ---------------------------------------------------------------------------
  apiRouter.get(
    "/admin/distribution/providers",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: AuthenticatedRequest, res: Response) => {
      return res.json({
        success: true,
        providers: listDistributorProviderStatuses(),
        requirements: DISTRIBUTOR_CONFIG_REQUIREMENTS.map((r) => ({
          envVar: r.envVar,
          label: r.label,
          required: r.required,
          description: r.description,
        })),
      });
    }
  );

  apiRouter.get(
    "/admin/distribution/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: AuthenticatedRequest, res: Response) => {
      const artistWorkspaces = db
        .getAllWorkspaces()
        .filter((ws) => ws.identityType === "artist");

      const stageCounts: Record<string, number> = {
        missing_info: 0,
        validation_error: 0,
        ready_for_distribution: 0,
        submitted: 0,
        accepted: 0,
        scheduled: 0,
        rejected: 0,
        failed: 0,
        live: 0,
      };

      const releases: Array<{
        id: string;
        workspaceId: string;
        workspaceName: string;
        title: string;
        artistName: string;
        releaseType: string;
        releaseDate: string;
        distributionStatus: string;
        readinessStage: string;
        blockingCount: number;
        publicEnabled: boolean;
        publicSlug?: string;
        pressKitEnabled: boolean;
        distributionProviderId?: string;
        distributionExternalId?: string;
        distributionLastError?: string;
        latestSubmissionId?: string;
        latestSubmissionStatus?: string;
        latestSubmissionRetryable?: boolean;
        updatedAt: string;
      }> = [];

      for (const ws of artistWorkspaces) {
        const assets = db.getAssets(ws.id);
        for (const rel of db.getReleases(ws.id, { includeArchived: false })) {
          const report = inspectReleaseDistributionReadiness({
            release: rel,
            assets,
            includeCollaboratorDetails: false,
          });
          stageCounts[report.readinessStage] = (stageCounts[report.readinessStage] || 0) + 1;
          const latestSub = db.getDistributionSubmissions({ workspaceId: ws.id, releaseId: rel.id })[0];
          releases.push({
            id: rel.id,
            workspaceId: ws.id,
            workspaceName: ws.name,
            title: rel.title,
            artistName: rel.artistName,
            releaseType: rel.releaseType,
            releaseDate: rel.releaseDate,
            distributionStatus: rel.distributionStatus || "not_submitted",
            readinessStage: report.readinessStage,
            blockingCount: report.blockingReasons.length,
            publicEnabled: Boolean(rel.publicEnabled),
            publicSlug: rel.publicSlug,
            pressKitEnabled: Boolean(rel.pressKitConfig?.enabled),
            distributionProviderId: rel.distributionProviderId,
            distributionExternalId: rel.distributionExternalId,
            distributionLastError: rel.distributionLastError,
            latestSubmissionId: latestSub?.id,
            latestSubmissionStatus: latestSub?.status,
            latestSubmissionRetryable: latestSub?.retryable,
            updatedAt: rel.updatedAt,
          });
        }
      }

      releases.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const allSubmissions = db.getDistributionSubmissions();
      const recentEvents = db.getDistributionEvents({ limit: 40 });

      return res.json({
        success: true,
        summary: {
          totalReleases: releases.length,
          stageCounts,
          totalSubmissions: allSubmissions.length,
          failedSubmissions: allSubmissions.filter((s) => s.status === "failed" || s.status === "rejected").length,
          pressKitsEnabled: releases.filter((r) => r.pressKitEnabled).length,
          publicSmartLinksEnabled: releases.filter((r) => r.publicEnabled && r.publicSlug).length,
        },
        providers: listDistributorProviderStatuses(),
        releases: releases.slice(0, 120),
        recentEvents,
      });
    }
  );

  apiRouter.get(
    "/admin/distribution/events",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (req: AuthenticatedRequest, res: Response) => {
      const releaseId = typeof req.query.releaseId === "string" ? req.query.releaseId.trim() : undefined;
      const providerId = typeof req.query.providerId === "string" ? req.query.providerId.trim() : undefined;
      const limitRaw = Number(req.query.limit || 50);
      const limit = Number.isFinite(limitRaw) ? Math.min(200, Math.max(1, Math.floor(limitRaw))) : 50;
      const events = db.getDistributionEvents({ releaseId, providerId, limit });
      return res.json({ success: true, events });
    }
  );

  apiRouter.post(
    "/admin/releases/:releaseId/distribution/retry",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: AuthenticatedRequest, res: Response) => {
      if (!isFullSystemAdmin(req.user!.systemRole)) {
        return res.status(403).json({
          error: "Forbidden: Only full system admins may retry distributor submissions.",
        });
      }
      const { releaseId } = req.params;
      const allWorkspaces = db.getAllWorkspaces();
      let workspaceId = "";
      for (const ws of allWorkspaces) {
        if (db.getReleases(ws.id, { includeArchived: true }).some((r) => r.id === releaseId)) {
          workspaceId = ws.id;
          break;
        }
      }
      if (!workspaceId) {
        return res.status(404).json({ error: "Release not found" });
      }
      const submissionId = typeof req.body?.submissionId === "string" ? req.body.submissionId.trim() : undefined;
      const result = await retryReleaseDistributionSubmission({
        workspaceId,
        releaseId,
        submissionId,
        actorType: "admin",
        actorLabel: req.user!.fullName || req.user!.email || "KeedoHub Admin",
      });
      const fail = result.ok === false ? (result as { ok: false; status: number; code: string; error: string; submission?: any }) : null;
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName,
        adminRole: req.user!.systemRole || "admin",
        action: "RELEASE_DISTRIBUTION_RETRY_ATTEMPTED",
        targetType: "release",
        targetId: releaseId,
        targetName: releaseId,
        details: {
          workspaceId,
          ok: result.ok,
          code: fail ? fail.code : undefined,
        },
        ipAddress: req.ip || "127.0.0.1",
        result: result.ok ? "success" : "failed",
      });
      if (fail) {
        return res.status(fail.status).json({
          error: fail.error,
          code: fail.code,
          submission: fail.submission,
        });
      }
      const okRes = result as { ok: true; deduplicated: boolean; submission: any };
      return res.json({
        success: true,
        deduplicated: okRes.deduplicated,
        submission: okRes.submission,
      });
    }
  );
}
