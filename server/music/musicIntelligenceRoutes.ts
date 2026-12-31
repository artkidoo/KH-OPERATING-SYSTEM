import type { Router, Request, Response } from "express";
import { db } from "../db";
import { assertValidMusicProvider } from "./musicConnectionManager";
import {
  musicIntelligenceService,
  type ReleaseDestinationPlatform,
} from "./musicIntelligenceService";
import { MusicProviderError, type MusicProviderId } from "./types";

type AuthenticatedRequest = Request & { user?: any };

interface MusicIntelligenceRouteDeps {
  requireAuth: any;
  requireWorkspaceAccess: any;
  requireWorkspaceIdentity: any;
  requireAdmin: any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

function sendMusicIntelError(res: Response, err: any) {
  if (err instanceof MusicProviderError) {
    if (err.retryAfterSeconds) {
      res.setHeader("Retry-After", String(err.retryAfterSeconds));
    }
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      provider: err.provider,
      ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
    });
  }
  return res.status(500).json({ error: err?.message || "Music Intelligence operation failed" });
}

export function registerMusicIntelligenceRoutes(
  apiRouter: Router,
  deps: MusicIntelligenceRouteDeps
) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    requireAdmin,
    canEditWorkspaceContent,
  } = deps;

  // Workspace Music Intelligence Summary (fast local DB + readiness check for Home / Studio / Profile)
  apiRouter.get(
    "/workspaces/:workspaceId/music-intelligence/summary",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const summary = musicIntelligenceService.getWorkspaceSummary(req.params.workspaceId);
        return res.json({ success: true, ...summary });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Detect & match Artist streaming profiles centrally (no artist OAuth required)
  apiRouter.post(
    "/workspaces/:workspaceId/music-intelligence/artist-match",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to run artist profile matching.",
          });
        }
        const providersRaw = Array.isArray(req.body?.providers) ? req.body.providers : undefined;
        const providers = providersRaw
          ? providersRaw.map((p: any) => assertValidMusicProvider(String(p)))
          : undefined;
        const result = await musicIntelligenceService.matchArtistIdentities({
          workspaceId: req.params.workspaceId,
          userId: req.user!.id,
          providers,
          forceRefresh: Boolean(req.body?.forceRefresh),
        });
        await db.flushPersistence();
        return res.json({ success: true, ...result });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Artist confirms or flags a mismatch on a detected streaming profile
  apiRouter.post(
    "/workspaces/:workspaceId/music-intelligence/identities/:provider/respond",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to update streaming profile matches.",
          });
        }
        const provider = assertValidMusicProvider(req.params.provider);
        const actionRaw = String(req.body?.action || "").trim().toLowerCase();
        if (actionRaw !== "confirm" && actionRaw !== "flag_mismatch") {
          return res.status(400).json({
            error: "action must be 'confirm' or 'flag_mismatch'",
          });
        }
        const identity = musicIntelligenceService.respondToIdentityMatch({
          workspaceId: req.params.workspaceId,
          userId: req.user!.id,
          provider,
          action: actionRaw,
          reason: typeof req.body?.reason === "string" ? req.body.reason : undefined,
        });
        await db.flushPersistence();
        return res.json({ success: true, identity });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Get release link verification report & grounded promotion context
  apiRouter.get(
    "/workspaces/:workspaceId/music-intelligence/releases/:releaseId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const report = musicIntelligenceService.getReleaseIntelligenceReport(
          req.params.workspaceId,
          req.params.releaseId
        );
        return res.json({ success: true, report });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Verify existing release URLs and discover missing DSP destinations without artist OAuth
  apiRouter.post(
    "/workspaces/:workspaceId/music-intelligence/releases/:releaseId/verify-links",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to verify release links.",
          });
        }
        const report = await musicIntelligenceService.verifyReleaseLinksAndDiscover({
          workspaceId: req.params.workspaceId,
          userId: req.user!.id,
          releaseId: req.params.releaseId,
          forceRefresh: Boolean(req.body?.forceRefresh),
        });
        await db.flushPersistence();
        return res.json({ success: true, report });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Explicitly apply discovered release links or optional missing metadata (ISRC/UPC/releaseDate)
  apiRouter.post(
    "/workspaces/:workspaceId/music-intelligence/releases/:releaseId/apply",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to apply release updates.",
          });
        }
        const rawLinks = Array.isArray(req.body?.links) ? req.body.links : [];
        const links = rawLinks
          .filter(
            (l: any) =>
              l &&
              ["spotify", "appleMusic", "youtubeMusic"].includes(String(l.platform)) &&
              typeof l.url === "string" &&
              l.url.trim()
          )
          .map((l: any) => ({
            platform: l.platform as ReleaseDestinationPlatform,
            url: String(l.url).trim(),
            externalId: typeof l.externalId === "string" ? l.externalId : undefined,
            titleMatched: typeof l.titleMatched === "string" ? l.titleMatched : undefined,
            source:
              l.source === "artist_supplied"
                ? ("artist_supplied" as const)
                : ("provider_verified" as const),
          }));

        const rawMeta = req.body?.metadata && typeof req.body.metadata === "object" ? req.body.metadata : undefined;
        const result = musicIntelligenceService.applyReleaseIntelligenceSuggestions({
          workspaceId: req.params.workspaceId,
          userId: req.user!.id,
          releaseId: req.params.releaseId,
          links,
          metadata: rawMeta
            ? {
                isrc: typeof rawMeta.isrc === "string" ? rawMeta.isrc : undefined,
                upc: typeof rawMeta.upc === "string" ? rawMeta.upc : undefined,
                releaseDate:
                  typeof rawMeta.releaseDate === "string" ? rawMeta.releaseDate : undefined,
              }
            : undefined,
        });
        await db.flushPersistence();
        return res.json({ success: true, ...result });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Discover public playlists or verify playlist URL / track inclusion
  apiRouter.get(
    "/workspaces/:workspaceId/music-intelligence/playlists/discover",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!canEditWorkspaceContent(req.user!, req.params.workspaceId)) {
          return res.status(403).json({
            error: "Forbidden: Insufficient permissions to run playlist discovery.",
          });
        }
        const rawProvider = String(req.query.provider || "all").trim().toLowerCase();
        const provider: MusicProviderId | "all" =
          rawProvider === "all" || !rawProvider ? "all" : assertValidMusicProvider(rawProvider);

        const data = await musicIntelligenceService.discoverPublicPlaylists({
          workspaceId: req.params.workspaceId,
          query: typeof req.query.q === "string" ? req.query.q : undefined,
          genre: typeof req.query.genre === "string" ? req.query.genre : undefined,
          releaseId: typeof req.query.releaseId === "string" ? req.query.releaseId : undefined,
          playlistUrl:
            typeof req.query.playlistUrl === "string" ? req.query.playlistUrl : undefined,
          provider,
        });
        return res.json({ success: true, ...data });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Admin HQ: Music Intelligence overview, conflict queue & cache metrics
  apiRouter.get(
    "/admin/music-intelligence/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: AuthenticatedRequest, res: Response) => {
      try {
        const overview = musicIntelligenceService.getAdminOverview();
        return res.json({ success: true, ...overview });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Admin HQ: Update Music Intelligence capability/provider toggles & cache TTL (support read-only)
  apiRouter.put(
    "/admin/music-intelligence/config",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = req.body || {};
        const config = db.updateMusicIntelligenceConfig(
          {
            capabilities: body.capabilities,
            providers: body.providers,
            cacheTtlMinutes: body.cacheTtlMinutes,
          },
          req.user!.email || req.user!.id
        );
        db.recordMusicIntelligenceEvent({
          workspaceId: "platform",
          provider: "system",
          capability: "admin_config",
          action: "config_updated",
          status: "info",
          message: `Updated Music Intelligence config (TTL ${config.cacheTtlMinutes}m) by admin (${req.user!.id}).`,
        });
        await db.flushPersistence();
        return res.json({ success: true, config });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );

  // Admin HQ: Verify, reject, or manually override an artist identity match (support read-only)
  apiRouter.post(
    "/admin/music-intelligence/identities/:identityId/review",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const actionRaw = String(req.body?.action || "").trim().toLowerCase();
        if (actionRaw !== "verify" && actionRaw !== "reject" && actionRaw !== "override_url") {
          return res.status(400).json({
            error: "action must be 'verify', 'reject', or 'override_url'",
          });
        }
        const identity = await musicIntelligenceService.adminReviewIdentityMatch({
          identityId: req.params.identityId,
          adminUserId: req.user!.id,
          action: actionRaw,
          overrideUrl:
            typeof req.body?.overrideUrl === "string" ? req.body.overrideUrl : undefined,
          notes: typeof req.body?.notes === "string" ? req.body.notes : undefined,
        });
        await db.flushPersistence();
        return res.json({ success: true, identity });
      } catch (err: any) {
        return sendMusicIntelError(res, err);
      }
    }
  );
}
