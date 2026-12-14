import type { Router, Response } from "express";
import { db } from "../db";
import type { AuthenticatedRequest } from "../routes";
import {
  buildArtistCareerJourney,
  buildPersonalizedArtistFeed,
  evaluateAndEmitReturnNudges,
} from "../domain/artistExperienceEngine";
import type { ArtistFeedCategory } from "../../src/types";

export interface ArtistExperienceRouteDeps {
  requireAuth: any;
  requireWorkspaceAccess: any;
  requireWorkspaceIdentity: (requiredIdentity: "artist" | "brand") => any;
  requireAdmin: (roles?: any[]) => any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

const VALID_FEED_CATEGORIES = new Set<string>([
  "all",
  "opportunity",
  "collaborator",
  "playlist",
  "release_creative",
  "guide_update",
]);

export function registerArtistExperienceRoutes(apiRouter: Router, deps: ArtistExperienceRouteDeps) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    requireAdmin,
    canEditWorkspaceContent,
  } = deps;

  // --- Career Journey ---
  apiRouter.get(
    "/workspaces/:workspaceId/career-journey",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const journey = buildArtistCareerJourney(db, req.params.workspaceId);
      if (!journey) {
        return res.status(404).json({ error: "Artist career journey unavailable for this workspace" });
      }
      return res.json({ success: true, journey });
    }
  );

  // --- Personalized Artist Feed ---
  apiRouter.get(
    "/workspaces/:workspaceId/feed",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const rawCat = String(req.query.category || "all").trim();
      const category = VALID_FEED_CATEGORIES.has(rawCat)
        ? (rawCat as ArtistFeedCategory | "all")
        : "all";
      const includeDismissed = String(req.query.includeDismissed || "") === "true";

      const feed = buildPersonalizedArtistFeed(db, req.params.workspaceId, req.user!.id, {
        category,
        includeDismissed,
      });
      if (!feed) {
        return res.status(404).json({ error: "Artist feed unavailable for this workspace" });
      }
      return res.json({ success: true, feed });
    }
  );

  // --- Feed Item Dismiss / Snooze / Restore ---
  apiRouter.post(
    "/workspaces/:workspaceId/feed/:itemId/dismiss",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, itemId } = req.params;
      if (!itemId || itemId.length > 160) {
        return res.status(400).json({ error: "Invalid feed item identifier" });
      }
      const action = req.body?.action === "snoozed" ? "snoozed" : req.body?.action === "restore" ? "restore" : "dismissed";

      if (action === "restore") {
        const list = (db as any).data?.guidance_dismissals;
        if (Array.isArray(list)) {
          (db as any).data.guidance_dismissals = list.filter(
            (d: any) => !(d.workspaceId === workspaceId && d.userId === req.user!.id && d.guidanceId === `feed_${itemId}`)
          );
          db.save();
        }
        return res.json({ success: true, itemId, restored: true });
      }

      const record = db.dismissGuidance({
        workspaceId,
        userId: req.user!.id,
        guidanceId: `feed_${itemId}`,
        action,
        snoozeDays: typeof req.body?.snoozeDays === "number" ? req.body.snoozeDays : 7,
        reason: typeof req.body?.reason === "string" ? req.body.reason.slice(0, 200) : undefined,
      });
      return res.json({ success: true, itemId, dismissal: record });
    }
  );

  // --- Feed Item Bookmark Toggle ---
  apiRouter.post(
    "/workspaces/:workspaceId/feed/:itemId/save",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, itemId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to save feed items" });
      }
      if (!itemId || itemId.length > 160) {
        return res.status(400).json({ error: "Invalid feed item identifier" });
      }
      const current = db.getSavedFeedIds(workspaceId);
      const nextSaved = typeof req.body?.saved === "boolean" ? req.body.saved : !current.includes(itemId);
      const savedIds = db.setFeedItemSaved(workspaceId, itemId, nextSaved);
      return res.json({ success: true, itemId, saved: nextSaved, savedIds });
    }
  );

  // --- Idempotent Contextual Return Nudges Evaluation ---
  apiRouter.post(
    "/workspaces/:workspaceId/notifications/evaluate-return",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const result = evaluateAndEmitReturnNudges(db, req.params.workspaceId, req.user!.id);
      return res.json({ success: true, ...result });
    }
  );

  // --- Admin Curated Artist Feed Announcements ---
  apiRouter.get(
    "/admin/growth/announcements",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (_req: AuthenticatedRequest, res: Response) => {
      const announcements = db.getFeedAnnouncements();
      return res.json({ success: true, announcements });
    }
  );

  apiRouter.post(
    "/admin/growth/announcements",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body || {};
      const title = String(body.title || "").trim();
      const summary = String(body.summary || "").trim();
      if (!title || title.length > 180) {
        return res.status(400).json({ error: "Announcement title is required (max 180 characters)" });
      }
      if (!summary || summary.length > 1000) {
        return res.status(400).json({ error: "Announcement summary is required (max 1000 characters)" });
      }
      const allowedCats = new Set(["platform_update", "editorial_spotlight", "community_call", "career_guide"]);
      const category = allowedCats.has(body.category) ? body.category : "platform_update";
      const allowedStatus = new Set(["draft", "published", "archived"]);
      const status = allowedStatus.has(body.status) ? body.status : "published";

      const announcement = db.upsertFeedAnnouncement({
        id: typeof body.id === "string" && body.id.trim() ? body.id.trim() : undefined,
        title,
        summary,
        category,
        ctaLabel: typeof body.ctaLabel === "string" ? body.ctaLabel.slice(0, 60) : undefined,
        ctaTarget: typeof body.ctaTarget === "string" ? body.ctaTarget.slice(0, 300) : undefined,
        genres: Array.isArray(body.genres)
          ? body.genres.map((g: unknown) => String(g).trim().slice(0, 50)).filter(Boolean).slice(0, 10)
          : [],
        stages: Array.isArray(body.stages)
          ? body.stages.map((s: unknown) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 6)
          : [],
        pinned: Boolean(body.pinned),
        status,
        createdBy: req.user!.email || req.user!.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email || "admin",
        adminName: req.user!.fullName || req.user!.email || "Admin",
        adminRole: (req.user!.systemRole || "admin") as any,
        action: body.id ? "feed_announcement.updated" : "feed_announcement.created",
        targetType: "artist_opportunity",
        targetId: announcement.id,
        details: { title: announcement.title, status: announcement.status },
        result: "success",
      });

      return res.status(body.id ? 200 : 201).json({ success: true, announcement });
    }
  );

  apiRouter.delete(
    "/admin/growth/announcements/:announcementId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const deleted = db.deleteFeedAnnouncement(req.params.announcementId);
      if (!deleted) {
        return res.status(404).json({ error: "Announcement not found" });
      }
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email || "admin",
        adminName: req.user!.fullName || req.user!.email || "Admin",
        adminRole: (req.user!.systemRole || "admin") as any,
        action: "feed_announcement.deleted",
        targetType: "artist_opportunity",
        targetId: req.params.announcementId,
        details: { announcementId: req.params.announcementId },
        result: "success",
      });
      return res.json({ success: true });
    }
  );
}
