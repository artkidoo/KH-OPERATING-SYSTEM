import crypto from "crypto";
import type { Router, Request, Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "../routes";
import { db } from "../db";
import { sanitizeCsvCell, validateHttpUrl } from "../domain/artistGrowthEngine";
import { isReleaseCoverPubliclyEligible } from "../audio/campaignObjectStorage";
import { emailDeliveryService } from "../notifications/emailDeliveryService";
import { notificationService } from "../notifications/notificationService";

interface AudienceDiscoveryRouteDeps {
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceAccess: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceIdentity: (
    expected: "artist" | "brand"
  ) => (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  rateLimitPublic: (req: Request, res: Response, next: NextFunction) => any;
  resolveOptionalUser: (req: AuthenticatedRequest) => any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
  canDeleteWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeSafeTags(raw: unknown, max = 12): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => String(v || "").trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, max);
}

export function registerAudienceDiscoveryRoutes(
  apiRouter: Router,
  deps: AudienceDiscoveryRouteDeps
) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    rateLimitPublic,
    resolveOptionalUser,
    canEditWorkspaceContent,
    canDeleteWorkspaceContent,
  } = deps;

  // --- 1. Public Fan Opt-In & Unsubscribe ---
  apiRouter.post(
    "/public/artists/:slug/fans",
    rateLimitPublic,
    (req: Request, res: Response) => {
      const artistRes = db.getPublicArtistBySlug(req.params.slug);
      if (!artistRes) {
        return res.status(404).json({ error: "Public artist profile not found or not enabled" });
      }
      const artistPayload = artistRes.artist;
      const b = req.body || {};
      const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
      if (!email || !EMAIL_RE.test(email) || email.length > 160) {
        return res.status(400).json({ error: "A valid email address is required" });
      }
      if (b.consentMarketing !== true) {
        return res.status(400).json({
          error: "Explicit marketing consent is required before subscribing",
        });
      }

      const workspaceId = artistPayload.workspaceId;
      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      const cfg = db.getGrowthEngineConfig();
      const existingFans = db.getArtistFans(workspaceId);
      const alreadyExists = existingFans.some((f) => f.email.toLowerCase() === email);
      const activeCount = existingFans.filter((f) => f.status !== "unsubscribed").length;
      if (!alreadyExists && !ent?.hasPaidEntitlement && activeCount >= cfg.freeMaxFans) {
        return res.status(403).json({
          error: `Fan list limit (${cfg.freeMaxFans}) reached on the artist's Starter plan`,
          code: "PRO_UPGRADE_REQUIRED",
        });
      }

      const consentSms = Boolean(b.consentSms);
      const phone =
        consentSms && typeof b.phone === "string" && b.phone.trim()
          ? b.phone.trim().slice(0, 40)
          : undefined;

      const { fan } = db.createOrUpdateArtistFan(workspaceId, {
        email,
        name: typeof b.name === "string" ? b.name.trim().slice(0, 100) : undefined,
        phone,
        city: typeof b.city === "string" ? b.city.trim().slice(0, 80) : undefined,
        country: typeof b.country === "string" ? b.country.trim().slice(0, 80) : undefined,
        sourcePage: b.releaseId ? "release_page" : "artist_profile",
        sourceSlug: req.params.slug,
        releaseId: typeof b.releaseId === "string" ? b.releaseId.trim().slice(0, 64) : undefined,
        consentMarketing: true,
        consentSms,
        consentTextVersion: "v1_public_artist_optin",
        utmSource: typeof b.utmSource === "string" ? b.utmSource.trim().slice(0, 80) : undefined,
        utmMedium: typeof b.utmMedium === "string" ? b.utmMedium.trim().slice(0, 80) : undefined,
        utmCampaign: typeof b.utmCampaign === "string" ? b.utmCampaign.trim().slice(0, 80) : undefined,
        referrer: typeof req.headers.referer === "string" ? req.headers.referer.slice(0, 160) : undefined,
        tags: sanitizeSafeTags(b.tags),
      });

      db.createGrowthTrackingEvent({
        workspaceId,
        releaseId: fan.releaseId,
        artistSlug: req.params.slug,
        eventType: "fan_signup",
        utmSource: fan.utmSource,
        utmMedium: fan.utmMedium,
        utmCampaign: fan.utmCampaign,
        referrer: typeof req.headers.referer === "string" ? req.headers.referer.slice(0, 160) : undefined,
      });

      return res.status(201).json({
        success: true,
        fanId: fan.id,
        message: "Subscribed for artist updates. You can unsubscribe anytime.",
      });
    }
  );

  apiRouter.post("/public/fans/unsubscribe", rateLimitPublic, (req: Request, res: Response) => {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    if (!token) {
      return res.status(400).json({ error: "Unsubscribe token is required" });
    }
    const updated = db.unsubscribeArtistFanByToken(token);
    if (!updated) {
      return res.status(404).json({ error: "Invalid or expired unsubscribe token" });
    }
    return res.json({
      success: true,
      message: "You have been unsubscribed from future updates from this artist.",
    });
  });

  apiRouter.get("/public/fans/unsubscribe/:token", rateLimitPublic, (req: Request, res: Response) => {
    const updated = db.unsubscribeArtistFanByToken(req.params.token);
    if (!updated) {
      return res.status(404).json({ error: "Invalid or expired unsubscribe token" });
    }
    return res.json({
      success: true,
      message: "You have been unsubscribed from future updates from this artist.",
    });
  });

  // --- 2. Public Artist Follow State & Toggle ---
  apiRouter.get(
    "/public/artists/:slug/follow-state",
    (req: AuthenticatedRequest, res: Response) => {
      const artistRes = db.getPublicArtistBySlug(req.params.slug);
      if (!artistRes) {
        return res.status(404).json({ error: "Public artist profile not found or not enabled" });
      }
      const artistPayload = artistRes.artist;
      const optionalUser = resolveOptionalUser(req);
      const visitorKey =
        typeof req.query.visitorKey === "string" ? req.query.visitorKey.trim() : "";
      const actor = optionalUser?.id
        ? { userId: optionalUser.id }
        : visitorKey.length >= 6
        ? { visitorKey: visitorKey.slice(0, 64) }
        : {};

      return res.json({
        success: true,
        followerCount: artistPayload.followerCount,
        following:
          actor.userId || actor.visitorKey
            ? db.isFollowingArtist(artistPayload.workspaceId, actor)
            : false,
      });
    }
  );

  apiRouter.post(
    "/public/artists/:slug/follow",
    rateLimitPublic,
    (req: AuthenticatedRequest, res: Response) => {
      const artistRes = db.getPublicArtistBySlug(req.params.slug);
      if (!artistRes) {
        return res.status(404).json({ error: "Public artist profile not found or not enabled" });
      }
      const artistPayload = artistRes.artist;
      const optionalUser = resolveOptionalUser(req);
      const rawVisitor =
        typeof req.body?.visitorKey === "string" ? req.body.visitorKey.trim() : "";
      const actor = optionalUser?.id
        ? { userId: optionalUser.id }
        : {
            visitorKey:
              rawVisitor.length >= 6
                ? rawVisitor.slice(0, 64)
                : `anon_${crypto.createHash("sha256").update(req.ip || "guest").digest("hex").slice(0, 16)}`,
          };

      const result = db.toggleArtistFollow(
        artistPayload.workspaceId,
        artistPayload.slug,
        actor
      );

      if (result.following) {
        db.createGrowthTrackingEvent({
          workspaceId: artistPayload.workspaceId,
          artistSlug: artistPayload.slug,
          eventType: "artist_follow",
          visitorKey: actor.visitorKey,
        });
      }

      return res.json({
        success: true,
        following: result.following,
        followerCount: result.followerCount,
      });
    }
  );

  // --- 3. Artist Fan CRM (Tenant-Isolated) ---
  apiRouter.get(
    "/workspaces/:workspaceId/fans",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const includeUnsub = String(req.query.includeUnsubscribed || "") === "true";
      const tag = String(req.query.tag || "").trim().toLowerCase();
      const search = String(req.query.search || "").trim().toLowerCase();

      const allFans = db.getArtistFans(workspaceId);
      const totalActive = allFans.filter((f) => f.status !== "unsubscribed").length;
      const totalUnsubscribed = allFans.length - totalActive;

      const filtered = allFans.filter((f) => {
        if (!includeUnsub && f.status === "unsubscribed") return false;
        if (tag && !f.tags.some((t) => t.toLowerCase() === tag)) return false;
        if (search) {
          const hay = [f.email, f.name, f.city, f.country, ...f.tags]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      const cfg = db.getGrowthEngineConfig();
      const trackingEvents = db.getGrowthTrackingEvents(workspaceId);
      const thirtyDaysAgoMs = Date.now() - 30 * 86400000;
      const events30d = trackingEvents.filter((e) => new Date(e.createdAt).getTime() >= thirtyDaysAgoMs);
      const followerCount = db.getArtistFollowCount(workspaceId);

      const sourceMap = new Map<string, number>();
      const tagMap = new Map<string, number>();
      for (const f of allFans) {
        if (f.status === "unsubscribed") continue;
        const src = f.utmSource || f.sourcePage || "direct";
        sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
        for (const t of f.tags || []) {
          tagMap.set(t, (tagMap.get(t) || 0) + 1);
        }
      }

      return res.json({
        success: true,
        fans: filtered,
        totalActive,
        totalUnsubscribed,
        followerCount,
        freeLimit: cfg.freeMaxFans,
        hasPaidEntitlement: Boolean(ent?.hasPaidEntitlement),
        distinctTags: Array.from(tagMap.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([label, count]) => ({ tag: label, count })),
        sourceBreakdown: Array.from(sourceMap.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([source, count]) => ({ source, count })),
        audienceProvenance: {
          identifiedConsentedSubscribers: totalActive,
          anonymousFollowers: followerCount,
          measuredPageVisitors30d: events30d.filter(
            (e) => e.eventType === "artist_page_view" || e.eventType === "release_page_view"
          ).length,
          measuredSmartLinkClicks30d: events30d.filter((e) => e.eventType === "smart_link_click").length,
          unavailableExternalPlatforms: [
            {
              platform: "Spotify / Apple Music Monthly Listeners & Followers",
              reason: "External streaming listener counts require official DSP artist analytics integrations, which are not connected.",
            },
            {
              platform: "Instagram / TikTok / YouTube Subscribers",
              reason: "External social audience numbers are not synced automatically.",
            },
          ],
        },
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/fans",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to manage fans" });
      }
      const b = req.body || {};
      const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
      if (!email || !EMAIL_RE.test(email)) {
        return res.status(400).json({ error: "A valid email address is required" });
      }
      if (b.consentMarketing === false) {
        return res.status(400).json({ error: "Only fans with verified consent can be stored" });
      }

      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      const cfg = db.getGrowthEngineConfig();
      const existing = db.getArtistFans(workspaceId);
      const alreadyExists = existing.some((f) => f.email.toLowerCase() === email);
      const activeCount = existing.filter((f) => f.status !== "unsubscribed").length;
      if (!alreadyExists && !ent?.hasPaidEntitlement && activeCount >= cfg.freeMaxFans) {
        return res.status(403).json({
          error: `Starter plan supports up to ${cfg.freeMaxFans} active fan contacts. Upgrade to Artist Pro for unlimited fan CRM.`,
          code: "PRO_UPGRADE_REQUIRED",
        });
      }

      const { fan } = db.createOrUpdateArtistFan(workspaceId, {
        email,
        name: typeof b.name === "string" ? b.name.trim().slice(0, 100) : undefined,
        phone: typeof b.phone === "string" ? b.phone.trim().slice(0, 40) : undefined,
        city: typeof b.city === "string" ? b.city.trim().slice(0, 80) : undefined,
        country: typeof b.country === "string" ? b.country.trim().slice(0, 80) : undefined,
        sourcePage: "workspace_entry",
        consentMarketing: true,
        consentSms: Boolean(b.consentSms),
        consentTextVersion: "v1_artist_confirmed_optin",
        tags: sanitizeSafeTags(b.tags),
      });

      return res.status(201).json({ success: true, fan });
    }
  );

  apiRouter.patch(
    "/workspaces/:workspaceId/fans/:fanId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update fan record" });
      }
      const b = req.body || {};
      const updated = db.updateArtistFan(workspaceId, req.params.fanId, {
        ...(b.name !== undefined ? { name: String(b.name || "").trim().slice(0, 100) } : {}),
        ...(b.city !== undefined ? { city: String(b.city || "").trim().slice(0, 80) } : {}),
        ...(b.country !== undefined ? { country: String(b.country || "").trim().slice(0, 80) } : {}),
        ...(b.tags !== undefined ? { tags: sanitizeSafeTags(b.tags) } : {}),
        ...(b.status === "subscribed" || b.status === "unsubscribed" ? { status: b.status } : {}),
      });
      if (!updated) {
        return res.status(404).json({ error: "Fan contact not found in this workspace" });
      }
      return res.json({ success: true, fan: updated });
    }
  );

  apiRouter.delete(
    "/workspaces/:workspaceId/fans/:fanId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canDeleteWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to remove fan record" });
      }
      const deleted = db.deleteArtistFan(workspaceId, req.params.fanId);
      if (!deleted) {
        return res.status(404).json({ error: "Fan contact not found in this workspace" });
      }
      return res.json({ success: true });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/fans/export",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      if (!ent?.hasPaidEntitlement && !ent?.capabilities.includes("fan_crm_segments_export")) {
        return res.status(403).json({
          error: "Fan CRM CSV export requires Artist Pro.",
          code: "PRO_UPGRADE_REQUIRED",
        });
      }

      const fans = db.getArtistFans(workspaceId).filter((f) => f.status !== "unsubscribed");
      const headers = [
        "Email",
        "Name",
        "City",
        "Country",
        "Tags",
        "SourcePage",
        "ConsentTimestamp",
        "UTM_Source",
        "UTM_Campaign",
      ];
      const rows = fans.map((f) =>
        [
          f.email,
          f.name || "",
          f.city || "",
          f.country || "",
          f.tags.join(" | "),
          f.sourcePage,
          f.consentTimestamp,
          f.utmSource || "",
          f.utmCampaign || "",
        ]
          .map(sanitizeCsvCell)
          .join(",")
      );

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="keedohub-fans.csv"`);
      return res.send([headers.map(sanitizeCsvCell).join(","), ...rows].join("\n"));
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/fans/release-alert",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to queue release alerts" });
      }
      const b = req.body || {};
      const subject = typeof b.subject === "string" ? b.subject.trim().slice(0, 140) : "";
      const message = typeof b.message === "string" ? b.message.trim().slice(0, 1500) : "";
      if (!subject || !message) {
        return res.status(400).json({ error: "Subject and message are required" });
      }

      const tagFilter = typeof b.tagFilter === "string" ? b.tagFilter.trim().toLowerCase() : "";
      const activeFans = db.getArtistFans(workspaceId).filter((f) => {
        if (f.status === "unsubscribed" || !f.consentMarketing) return false;
        if (tagFilter && !f.tags.some((t) => t.toLowerCase() === tagFilter)) return false;
        return true;
      });

      const now = new Date().toISOString();
      const batchId = `alert_${crypto.randomUUID().slice(0, 8)}`;
      const emailReadiness = emailDeliveryService.getReadiness();
      const canAttemptSend =
        emailReadiness.status === "ready" ||
        emailReadiness.status === "test_mode" ||
        emailReadiness.status === "sandbox";
      const createdOutboxIds: string[] = [];

      for (const fan of activeFans) {
        const outboxId = `out_${crypto.randomUUID().slice(0, 10)}`;
        db.addNotificationOutboxRecord({
          id: outboxId,
          workspaceId,
          recipientEmail: fan.email,
          recipientName: fan.name || fan.email,
          channel: "email",
          eventType: "fan.release_alert",
          title: subject,
          message,
          status: canAttemptSend ? "pending" : "disabled",
          attempts: 0,
          maxAttempts: 3,
          lastError: canAttemptSend
            ? undefined
            : emailReadiness.issues[0] || "Email delivery is unconfigured on this server.",
          idempotencyKey: `${batchId}:${fan.id}`,
          metadata: {
            fanId: fan.id,
            releaseId: b.releaseId || undefined,
            unsubscribeToken: fan.unsubscribeToken,
          },
          createdAt: now,
          updatedAt: now,
        });
        if (canAttemptSend) {
          createdOutboxIds.push(outboxId);
        }
      }

      if (createdOutboxIds.length > 0) {
        void Promise.allSettled(
          createdOutboxIds.map((id) => notificationService.dispatchOutboxRecord(id))
        );
      }

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "QUEUE_FAN_RELEASE_ALERT",
        "artist_fan",
        batchId,
        `Queued fan release alert "${subject}" for ${activeFans.length} consented fan(s)`
      );

      return res.status(201).json({
        success: true,
        queuedCount: activeFans.length,
        batchId,
        emailMode: emailReadiness.mode,
        deliveryNote:
          emailReadiness.status === "ready"
            ? "Queued for live delivery via Resend."
            : emailReadiness.status === "test_mode"
            ? "Queued in Resend test mode (redirected to EMAIL_TEST_RECIPIENT)."
            : emailReadiness.status === "sandbox"
            ? "Simulated in sandbox mode (no external emails sent)."
            : "Saved in workspace outbox as disabled. Configure RESEND_API_KEY, EMAIL_FROM, and APP_BASE_URL to enable external delivery.",
      });
    }
  );

  // --- 4. Public KeedoHub Discovery Network ---
  apiRouter.get("/public/discovery", (req: Request, res: Response) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const genreFilter = String(req.query.genre || "").trim().toLowerCase();
    const moodFilter = String(req.query.mood || "").trim().toLowerCase();
    const typeFilter = String(req.query.type || "all").toLowerCase();

    const matchesQuery = (fields: Array<string | undefined>) => {
      if (!q) return true;
      return fields.some((f) => String(f || "").toLowerCase().includes(q));
    };

    const allWorkspaces = db.getAllWorkspaces();
    const publicArtists: any[] = [];
    if (typeFilter === "all" || typeFilter === "artists") {
      for (const ws of allWorkspaces) {
        if (ws.status === "suspended" || ws.identityType === "brand") continue;
        const dna = db.getArtistDNA(ws.id);
        if (!dna?.publicEnabled) continue;
        const slug = dna.publicSlug || ws.slug || ws.id;
        const genre = dna.genre || "";
        const mood = dna.creativeDirection?.visualMood || "";
        if (
          genreFilter &&
          !genre.toLowerCase().includes(genreFilter) &&
          !(dna.subgenre || "").toLowerCase().includes(genreFilter)
        ) {
          continue;
        }
        if (moodFilter && !mood.toLowerCase().includes(moodFilter)) continue;
        if (!matchesQuery([dna.stageName, dna.artistName, ws.name, genre, dna.subgenre, dna.location, dna.bio])) {
          continue;
        }
        const pubReleases = db
          .getReleases(ws.id)
          .filter((r) => r.publicEnabled && !r.archived && r.status !== "draft" && r.status !== "cancelled");
        publicArtists.push({
          workspaceId: ws.id,
          slug,
          name: dna.artistName || ws.name,
          stageName: dna.stageName || dna.artistName || ws.name,
          genre,
          subgenre: dna.subgenre,
          location: dna.location,
          bio: dna.bio,
          visualMood: mood,
          followerCount: db.getArtistFollowCount(ws.id),
          releasesCount: pubReleases.length,
          openToCollaborations: Boolean(dna.openToCollaborations),
          collaborationRoles: dna.collaborationRoles || [],
        });
      }
    }

    const publicReleases: any[] = [];
    if (typeFilter === "all" || typeFilter === "releases") {
      for (const r of db.getAllReleases()) {
        if (!r.publicEnabled || r.archived || r.status === "draft" || r.status === "cancelled" || r.status === "archived") {
          continue;
        }
        const dna = db.getArtistDNA(r.workspaceId);
        const ws = db.getWorkspaceById(r.workspaceId);
        if (ws?.status === "suspended") continue;
        const slug = r.publicSlug || r.id;
        const relGenre = r.genre || dna?.genre || "";
        const relMood = dna?.creativeDirection?.visualMood || "";
        if (genreFilter && !relGenre.toLowerCase().includes(genreFilter)) continue;
        if (moodFilter && !relMood.toLowerCase().includes(moodFilter)) continue;
        if (!matchesQuery([r.title, r.artistName, dna?.stageName, relGenre, r.songStory])) continue;
        publicReleases.push({
          id: r.id,
          slug,
          title: r.title,
          artistName: dna?.stageName || dna?.artistName || r.artistName || ws?.name || "Artist",
          artistPublicSlug: dna?.publicEnabled ? dna.publicSlug || ws?.slug : undefined,
          releaseType: r.releaseType || "Single",
          genre: relGenre,
          mood: relMood,
          releaseDate: r.releaseDate || "",
          coverUrl:
            r.coverUrl &&
            (!r.coverUrl.startsWith("/uploads/covers/") || isReleaseCoverPubliclyEligible(r, ws))
              ? r.coverUrl
              : undefined,
          streamingLink: r.streamingLink || undefined,
          preSaveLink: r.preSaveLink || undefined,
        });
      }
    }

    const publicPlaylists =
      typeFilter === "all" || typeFilter === "playlists"
        ? db.getPlaylists({ publicOnly: true }).filter((pl) => {
            if (genreFilter && !pl.genres.some((g) => g.toLowerCase().includes(genreFilter))) {
              return false;
            }
            if (moodFilter && !pl.moodTags.some((m) => m.toLowerCase().includes(moodFilter))) {
              return false;
            }
            return matchesQuery([pl.title, pl.description, pl.curatorName, ...pl.genres, ...pl.moodTags]);
          })
        : [];

    const isEditorialPl = (p: (typeof publicPlaylists)[number]) => {
      if (p.playlistKind === "keedohub_editorial") return true;
      if (p.playlistKind === "curator_editorial") {
        if (!p.curatorId) return true;
        const linkedCurator = db.getCuratorProfileByUserOrId(p.curatorId);
        return linkedCurator?.verificationStatus === "verified";
      }
      return false;
    };

    return res.json({
      success: true,
      artists: publicArtists,
      releases: publicReleases,
      playlists: publicPlaylists,
      editorialPlaylists: publicPlaylists.filter((p) => isEditorialPl(p) && !p.sponsored),
      sponsoredPlaylists: publicPlaylists.filter((p) => Boolean(p.sponsored)),
    });
  });

  apiRouter.get("/public/playlists/:slugOrId", (req: Request, res: Response) => {
    const playlist = db.getPlaylistByIdOrSlug(req.params.slugOrId);
    if (!playlist || playlist.status !== "active" || playlist.visibility !== "public") {
      return res.status(404).json({ error: "Public playlist not found" });
    }
    return res.json({ success: true, playlist });
  });

  // --- 5. Workspace Playlists CRUD ---
  apiRouter.get(
    "/workspaces/:workspaceId/playlists",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const playlists = db.getPlaylists({ workspaceId: req.params.workspaceId });
      return res.json({ success: true, playlists });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/playlists",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to create playlists" });
      }
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim().slice(0, 120) : "";
      if (!title) {
        return res.status(400).json({ error: "Playlist title is required" });
      }
      const urlCheck = validateHttpUrl(b.coverUrl, "coverUrl");
      if ("error" in urlCheck) return res.status(400).json({ error: urlCheck.error });

      const dna = db.getArtistDNA(workspaceId);
      const curator = db.getCuratorProfileByUserOrId(req.user!.id);
      const tracks = Array.isArray(b.tracks)
        ? b.tracks
            .filter((t: any) => t && String(t.title || "").trim())
            .slice(0, 100)
            .map((t: any) => ({
              id: String(t.id || `ptrk_${crypto.randomUUID().slice(0, 8)}`),
              title: String(t.title).trim().slice(0, 120),
              artistName: String(t.artistName || dna?.stageName || dna?.artistName || "Artist").trim().slice(0, 100),
              releaseId: t.releaseId ? String(t.releaseId) : undefined,
              streamUrl:
                typeof (t.streamUrl || t.listenUrl) === "string" &&
                /^https?:\/\//i.test(String(t.streamUrl || t.listenUrl).trim())
                  ? String(t.streamUrl || t.listenUrl).trim()
                  : undefined,
              addedByUserId: req.user!.id,
              addedAt: new Date().toISOString(),
            }))
        : [];

      const isPlatformAdmin =
        req.user!.systemRole === "super_admin" || req.user!.systemRole === "admin";
      const playlistKind =
        isPlatformAdmin && b.playlistKind === "keedohub_editorial"
          ? "keedohub_editorial"
          : curator
          ? "curator_editorial"
          : "artist_curated";

      const playlist = db.createPlaylist({
        workspaceId,
        curatorId: curator?.id,
        curatorName: curator?.displayName || dna?.stageName || dna?.artistName || req.user!.fullName,
        title,
        description: typeof b.description === "string" ? b.description.trim().slice(0, 500) : "",
        coverUrl: urlCheck.value,
        genres: sanitizeSafeTags(b.genres || b.genreTags || (b.genre ? [b.genre] : []), 8),
        moodTags: sanitizeSafeTags(b.moodTags, 8),
        visibility: b.visibility === "private" ? "private" : "public",
        playlistKind,
        acceptingSubmissions:
          b.acceptingSubmissions !== undefined
            ? Boolean(b.acceptingSubmissions)
            : b.submissionOpen !== undefined
            ? Boolean(b.submissionOpen)
            : true,
        status: "active",
        tracks,
        createdBy: req.user!.id,
      });

      return res.status(201).json({ success: true, playlist });
    }
  );

  apiRouter.put(
    "/workspaces/:workspaceId/playlists/:playlistId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update playlists" });
      }
      const existing = db.getPlaylistByIdOrSlug(req.params.playlistId);
      if (!existing || existing.workspaceId !== workspaceId) {
        return res.status(404).json({ error: "Playlist not found in this workspace" });
      }
      const b = req.body || {};
      const urlCheck = validateHttpUrl(b.coverUrl, "coverUrl");
      if ("error" in urlCheck) return res.status(400).json({ error: urlCheck.error });

      let tracks = existing.tracks;
      if (Array.isArray(b.tracks)) {
        tracks = b.tracks
          .filter((t: any) => t && String(t.title || "").trim())
          .slice(0, 100)
          .map((t: any) => ({
            id: String(t.id || `ptrk_${crypto.randomUUID().slice(0, 8)}`),
            title: String(t.title).trim().slice(0, 120),
            artistName: String(t.artistName || "Artist").trim().slice(0, 100),
            releaseId: t.releaseId ? String(t.releaseId) : undefined,
            streamUrl:
              typeof (t.streamUrl || t.listenUrl) === "string" &&
              /^https?:\/\//i.test(String(t.streamUrl || t.listenUrl).trim())
                ? String(t.streamUrl || t.listenUrl).trim()
                : undefined,
            addedByUserId: t.addedByUserId || req.user!.id,
            addedAt: String(t.addedAt || new Date().toISOString()),
          }));
      }

      const rawGenres = b.genres !== undefined ? b.genres : b.genreTags;
      const updated = db.updatePlaylist(existing.id, {
        ...(b.title !== undefined ? { title: String(b.title || "").trim().slice(0, 120) || existing.title } : {}),
        ...(b.description !== undefined ? { description: String(b.description || "").trim().slice(0, 500) } : {}),
        ...(b.coverUrl !== undefined ? { coverUrl: urlCheck.value } : {}),
        ...(rawGenres !== undefined ? { genres: sanitizeSafeTags(rawGenres, 8) } : {}),
        ...(b.moodTags !== undefined ? { moodTags: sanitizeSafeTags(b.moodTags, 8) } : {}),
        ...(b.visibility === "public" || b.visibility === "private" ? { visibility: b.visibility } : {}),
        ...(b.acceptingSubmissions !== undefined ? { acceptingSubmissions: Boolean(b.acceptingSubmissions) } : {}),
        tracks,
      });

      return res.json({ success: true, playlist: updated });
    }
  );

  apiRouter.delete(
    "/workspaces/:workspaceId/playlists/:playlistId",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canDeleteWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to delete playlists" });
      }
      const existing = db.getPlaylistByIdOrSlug(req.params.playlistId);
      if (!existing || existing.workspaceId !== workspaceId) {
        return res.status(404).json({ error: "Playlist not found in this workspace" });
      }
      db.deletePlaylist(existing.id, workspaceId);
      return res.json({ success: true });
    }
  );

  // --- 6. Curator Network & Playlist Submissions ---
  apiRouter.get("/public/curators", (_req: Request, res: Response) => {
    const verifiedCurators = db.getCuratorProfiles({ verifiedOnly: true, acceptingOnly: true });
    const playlists = db.getPlaylists({ publicOnly: true });
    const enriched = verifiedCurators.map((c) => ({
      id: c.id,
      displayName: c.displayName,
      bio: c.bio,
      genres: c.genres,
      location: c.location,
      websiteUrl: c.websiteUrl,
      officialSubmissionUrl: c.officialSubmissionUrl,
      contactRequirement: c.contactRequirement,
      submissionGuidelines: c.submissionGuidelines,
      verificationStatus: c.verificationStatus,
      lastCheckedAt: c.lastCheckedAt || c.verifiedAt,
      featured: Boolean(c.featured),
      playlists: playlists
        .filter(
          (p) =>
            (p.curatorId === c.id || (c.workspaceId && p.workspaceId === c.workspaceId)) &&
            p.acceptingSubmissions !== false
        )
        .map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          genres: p.genres,
          acceptingSubmissions: p.acceptingSubmissions !== false,
          sponsored: Boolean(p.sponsored),
          sponsorLabel: p.sponsorLabel,
          verificationStatus: p.verificationStatus || c.verificationStatus,
          lastCheckedAt: p.lastCheckedAt || c.lastCheckedAt || p.updatedAt,
          submissionRequirements: p.submissionRequirements || c.submissionGuidelines,
          officialDestinationUrl: p.officialDestinationUrl || c.officialSubmissionUrl || c.websiteUrl,
        })),
    }));
    return res.json({ success: true, curators: enriched });
  });

  apiRouter.get(
    "/workspaces/:workspaceId/discovery/curators-playlists",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const q = String(req.query.q || "").trim().toLowerCase();
      const genre = String(req.query.genre || "").trim().toLowerCase();
      const includeUnverified = String(req.query.includeUnverified || "true") !== "false";

      const allCurators = db.getCuratorProfiles({ verifiedOnly: false });
      const curatorById = new Map(allCurators.map((c) => [c.id, c]));

      const curators = allCurators
        .filter((c) => {
          if (c.verificationStatus === "suspended" || c.verificationStatus === "flagged") return false;
          if (!includeUnverified && c.verificationStatus !== "verified") return false;
          if (genre && !c.genres.some((g) => g.toLowerCase().includes(genre))) return false;
          if (q) {
            const hay = [c.displayName, c.bio, c.location, ...c.genres].filter(Boolean).join(" ").toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .map((c) => ({
          id: c.id,
          displayName: c.displayName,
          bio: c.bio,
          genres: c.genres,
          location: c.location,
          websiteUrl: c.websiteUrl,
          officialSubmissionUrl: c.officialSubmissionUrl,
          contactRequirement: c.contactRequirement,
          submissionGuidelines: c.submissionGuidelines,
          verificationStatus: c.verificationStatus,
          lastCheckedAt: c.lastCheckedAt || c.verifiedAt || c.updatedAt,
          acceptingSubmissions: c.acceptingSubmissions,
          featured: Boolean(c.featured),
        }));

      const playlists = db
        .getPlaylists({ publicOnly: true })
        .filter((p) => {
          if (p.verificationStatus === "flagged" || p.verificationStatus === "inactive") return false;
          if (genre && !p.genres.some((g) => g.toLowerCase().includes(genre))) return false;
          if (q) {
            const hay = [p.title, p.description, p.curatorName, ...p.genres, ...p.moodTags]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .map((p) => {
          const linkedCurator = p.curatorId ? curatorById.get(p.curatorId) : undefined;
          return {
            ...p,
            verificationStatus:
              p.verificationStatus ||
              (p.playlistKind === "keedohub_editorial"
                ? "verified"
                : linkedCurator?.verificationStatus === "verified"
                ? "verified"
                : linkedCurator?.verificationStatus === "pending" || linkedCurator?.verificationStatus === "pending_review"
                ? "pending_review"
                : "unverified"),
            lastCheckedAt: p.lastCheckedAt || linkedCurator?.lastCheckedAt || p.updatedAt,
            submissionRequirements: p.submissionRequirements || linkedCurator?.submissionGuidelines,
            officialDestinationUrl:
              p.officialDestinationUrl || linkedCurator?.officialSubmissionUrl || linkedCurator?.websiteUrl,
          };
        });

      return res.json({
        success: true,
        curators,
        playlists,
        editorialPlaylists: playlists.filter((p) => !p.sponsored),
        sponsoredPlaylists: playlists.filter((p) => Boolean(p.sponsored)),
        nonGuaranteeNotice:
          "KeedoHub pitches go directly to curator review. Editorial and sponsored playlists are clearly separated, and pitching never guarantees placement or stream outcomes.",
      });
    }
  );

  apiRouter.get("/curators/profile", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const profile = db.getCuratorProfileByUserOrId(req.user!.id);
    return res.json({ success: true, profile: profile || null });
  });

  apiRouter.post("/curators/profile", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const b = req.body || {};
    const displayName = typeof b.displayName === "string" ? b.displayName.trim().slice(0, 100) : "";
    if (!displayName) {
      return res.status(400).json({ error: "Curator display name is required" });
    }
    const urlCheck = validateHttpUrl(b.websiteUrl || b.website, "websiteUrl");
    if ("error" in urlCheck) return res.status(400).json({ error: urlCheck.error });
    const subUrlCheck = validateHttpUrl(b.officialSubmissionUrl, "officialSubmissionUrl");
    if ("error" in subUrlCheck) return res.status(400).json({ error: subUrlCheck.error });

    const profile = db.upsertCuratorProfile(req.user!.id, {
      workspaceId: req.user!.defaultWorkspaceId,
      displayName,
      bio: typeof b.bio === "string" ? b.bio.trim().slice(0, 500) : undefined,
      genres: sanitizeSafeTags(b.genres, 10),
      location: typeof b.location === "string" ? b.location.trim().slice(0, 80) : undefined,
      websiteUrl: urlCheck.value,
      submissionGuidelines:
        typeof b.submissionGuidelines === "string" ? b.submissionGuidelines.trim().slice(0, 500) : undefined,
      acceptingSubmissions: b.acceptingSubmissions !== false,
    });
    if (subUrlCheck.value || typeof b.contactRequirement === "string") {
      db.verifyCuratorProfile(profile.id, profile.verificationStatus, req.user!.id, profile.featured, {
        officialSubmissionUrl: subUrlCheck.value,
        contactRequirement:
          typeof b.contactRequirement === "string" ? b.contactRequirement.trim().slice(0, 240) : undefined,
      });
    }
    return res.status(201).json({ success: true, profile: db.getCuratorProfileByUserOrId(profile.id) || profile });
  });

  apiRouter.get(
    "/workspaces/:workspaceId/playlist-submissions",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const submissions = db.getPlaylistSubmissions({ artistWorkspaceId: workspaceId });
      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      const cfg = db.getGrowthEngineConfig();
      const currentMonth = new Date().toISOString().slice(0, 7);
      const usedThisMonth = submissions.filter((s) => s.createdAt.startsWith(currentMonth)).length;
      return res.json({
        success: true,
        submissions,
        quota: {
          usedThisMonth,
          monthlyLimit: ent?.hasPaidEntitlement ? null : cfg.freeMonthlySubmissions,
          hasPaidEntitlement: Boolean(ent?.hasPaidEntitlement),
        },
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/playlist-submissions",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to submit tracks" });
      }

      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      const cfg = db.getGrowthEngineConfig();
      const currentMonth = new Date().toISOString().slice(0, 7);
      const existingSubs = db.getPlaylistSubmissions({ artistWorkspaceId: workspaceId });
      const usedThisMonth = existingSubs.filter((s) => s.createdAt.startsWith(currentMonth)).length;
      if (!ent?.hasPaidEntitlement && usedThisMonth >= cfg.freeMonthlySubmissions) {
        return res.status(403).json({
          error: `Monthly playlist submission limit (${cfg.freeMonthlySubmissions}) reached on Starter plan. Upgrade to Artist Pro for unlimited curator submissions.`,
          code: "PRO_UPGRADE_REQUIRED",
        });
      }

      const b = req.body || {};
      const playlistId = typeof b.playlistId === "string" ? b.playlistId.trim() : "";
      const trackTitle = typeof b.trackTitle === "string" ? b.trackTitle.trim().slice(0, 120) : "";
      if (!playlistId || !trackTitle) {
        return res.status(400).json({ error: "playlistId and trackTitle are required" });
      }
      const playlist = db.getPlaylistByIdOrSlug(playlistId);
      if (!playlist || playlist.status !== "active" || playlist.acceptingSubmissions === false) {
        return res.status(404).json({ error: "Target playlist is not active or not accepting submissions" });
      }

      const targetRelease = b.releaseId
        ? db.getReleases(workspaceId).find((r) => r.id === b.releaseId)
        : db.getReleases(workspaceId)[0];
      if (b.releaseId && !targetRelease) {
        return res.status(404).json({ error: "Selected release does not belong to this workspace" });
      }

      const urlCheck = validateHttpUrl(b.listenUrl || b.trackStreamUrl, "listenUrl");
      if ("error" in urlCheck) return res.status(400).json({ error: urlCheck.error });

      const dna = db.getArtistDNA(workspaceId);
      const ws = db.getWorkspaceById(workspaceId);
      const curator = playlist.curatorId ? db.getCuratorProfileByUserOrId(playlist.curatorId) : undefined;

      const submission = db.createPlaylistSubmission({
        artistWorkspaceId: workspaceId,
        artistName: dna?.stageName || dna?.artistName || ws?.name || "Artist",
        releaseId: targetRelease?.id || "",
        releaseTitle: targetRelease?.title || trackTitle,
        trackTitle,
        trackStreamUrl: urlCheck.value,
        genre: typeof b.genre === "string" && b.genre.trim() ? b.genre.trim().slice(0, 80) : dna?.genre || "",
        moodTags: sanitizeSafeTags(b.moodTags, 6),
        pitchNote: typeof b.pitchNote === "string" ? b.pitchNote.trim().slice(0, 800) : "",
        playlistId: playlist.id,
        playlistTitle: playlist.title,
        curatorProfileId: curator?.id || playlist.curatorId || "",
        curatorDisplayName: curator?.displayName || playlist.curatorName || "Curator",
        isSponsored: Boolean(playlist.sponsored),
        disclosureLabel: playlist.sponsorLabel,
        createdBy: req.user!.id,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "SUBMIT_PLAYLIST_PITCH",
        "playlist_submission",
        submission.id,
        `Submitted "${trackTitle}" to playlist "${playlist.title}"`
      );

      return res.status(201).json({ success: true, submission });
    }
  );

  apiRouter.get("/curator/submissions", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const curator = db.getCuratorProfileByUserOrId(req.user!.id);
    if (!curator) {
      return res.json({ success: true, curatorProfile: null, submissions: [] });
    }
    const ownedPlaylists = db
      .getPlaylists()
      .filter(
        (p) =>
          p.curatorId === curator.id ||
          p.createdBy === req.user!.id ||
          (curator.workspaceId && p.workspaceId === curator.workspaceId)
      );
    const playlistIdSet = new Set(ownedPlaylists.map((p) => p.id));
    const submissions = db
      .getPlaylistSubmissions()
      .filter((s) => s.curatorProfileId === curator.id || playlistIdSet.has(s.playlistId));
    return res.json({ success: true, curatorProfile: curator, submissions });
  });

  apiRouter.put(
    "/curator/submissions/:submissionId/decision",
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const submission = db
        .getPlaylistSubmissions()
        .find((s) => s.id === req.params.submissionId);
      if (!submission) {
        return res.status(404).json({ error: "Submission not found" });
      }
      const curator = db.getCuratorProfileByUserOrId(req.user!.id);
      const targetPlaylist = db.getPlaylistByIdOrSlug(submission.playlistId);
      const isAdmin = req.user?.systemRole === "admin" || req.user?.systemRole === "super_admin";
      const ownsTarget =
        Boolean(curator && (submission.curatorProfileId === curator.id || targetPlaylist?.curatorId === curator.id)) ||
        Boolean(targetPlaylist && targetPlaylist.createdBy === req.user!.id);

      if (!isAdmin && !ownsTarget) {
        return res.status(403).json({ error: "Forbidden: You do not curate the target playlist" });
      }

      const cfg = db.getGrowthEngineConfig();
      if (!isAdmin && cfg.requireCuratorVerification && (!curator || curator.verificationStatus !== "verified")) {
        return res.status(403).json({
          error: "Curator verification is required before reviewing submissions",
          code: "CURATOR_VERIFICATION_REQUIRED",
        });
      }

      const status = req.body?.status;
      if (!["under_review", "accepted", "declined"].includes(status)) {
        return res.status(400).json({ error: "status must be under_review, accepted, or declined" });
      }

      const feedbackNote =
        typeof (req.body?.feedbackNote ?? req.body?.curatorFeedback) === "string"
          ? String(req.body?.feedbackNote ?? req.body?.curatorFeedback).trim().slice(0, 600)
          : undefined;

      const updatedSubmission = db.decidePlaylistSubmission(submission.id, {
        status,
        reviewedBy: req.user!.id,
        curatorFeedback: feedbackNote,
      });

      const refreshedPlaylist = db.getPlaylistByIdOrSlug(submission.playlistId);

      db.logActivity(
        submission.artistWorkspaceId,
        req.user!.id,
        req.user!.email,
        "CURATOR_SUBMISSION_DECISION",
        "playlist_submission",
        submission.id,
        `Curator marked "${submission.trackTitle}" as ${status} for "${submission.playlistTitle}"`
      );

      return res.json({
        success: true,
        submission: updatedSubmission,
        playlist: refreshedPlaylist,
      });
    }
  );
}
