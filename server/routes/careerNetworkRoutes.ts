import type { Router, Request, Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "../routes";
import { db, type ArtistOpportunityRecord, type GrowthTrackingEventRecord } from "../db";
import { validateHttpUrl } from "../domain/artistGrowthEngine";
import { isGeminiConfigured } from "../ai/geminiClient";
import { getPaymentProviderStatuses } from "../billing/paymentProviders";
import { buildArtistGrowthIntelligence } from "../domain/artistGrowthIntelligence";
import { emailDeliveryService } from "../notifications/emailDeliveryService";

interface CareerNetworkRouteDeps {
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceAccess: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireWorkspaceIdentity: (
    expected: "artist" | "brand"
  ) => (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireAdmin: (roles: string[]) => (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  rateLimitPublic: (req: Request, res: Response, next: NextFunction) => any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

const VALID_INPUT_TRACK_EVENTS = new Set([
  "page_view",
  "artist_page_view",
  "release_page_view",
  "smart_link_click",
  "presave_click",
  "artist_follow",
  "fan_signup",
  "playlist_click",
  "playlist_view",
]);

const VALID_TRACK_TARGETS = new Set(["artist", "release", "playlist"]);

function mapToDbTrackEventType(
  raw: string,
  targetType: string
): GrowthTrackingEventRecord["eventType"] {
  if (raw === "artist_page_view" || raw === "release_page_view" || raw === "smart_link_click" || raw === "artist_follow" || raw === "fan_signup" || raw === "playlist_view") {
    return raw;
  }
  if (raw === "presave_click") return "smart_link_click";
  if (raw === "playlist_click") return "playlist_view";
  if (targetType === "release") return "release_page_view";
  if (targetType === "playlist") return "playlist_view";
  return "artist_page_view";
}

export function registerCareerNetworkRoutes(
  apiRouter: Router,
  deps: CareerNetworkRouteDeps
) {
  const {
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    requireAdmin,
    rateLimitPublic,
    canEditWorkspaceContent,
  } = deps;

  // --- 1. Verified Artist Opportunity Engine ---
  apiRouter.get(
    "/workspaces/:workspaceId/opportunities",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const typeFilter = String(req.query.type || "all").toLowerCase();
      const q = String(req.query.q || "").trim().toLowerCase();

      const dna = db.getArtistDNA(workspaceId);
      const releases = db.getReleases(workspaceId);
      const assets = db.getAssets(workspaceId);
      const apps = db.getArtistOpportunityApplications(workspaceId);

      const hasBio = Boolean(dna?.bio && dna.bio.trim().length >= 30);
      const hasRelease = releases.some((r) => !r.archived && r.status !== "cancelled");
      const hasAssets = assets.length > 0;
      const readinessBonus = (hasBio ? 10 : 0) + (hasRelease ? 10 : 0) + (hasAssets ? 5 : 0);

      const primaryArtistGenres = [dna?.primaryGenre, dna?.genre]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase());
      const secondaryArtistGenres = [
        dna?.subgenre,
        ...(Array.isArray(dna?.secondaryGenres) ? dna.secondaryGenres : []),
        ...(Array.isArray(dna?.subgenres) ? dna.subgenres : []),
        ...releases
          .filter((r) => !r.archived && r.status !== "cancelled")
          .flatMap((r) => [
            r.primaryGenre,
            r.genre,
            ...(Array.isArray(r.secondaryGenres) ? r.secondaryGenres : []),
            ...(Array.isArray(r.subgenres) ? r.subgenres : []),
          ]),
      ]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase());
      const artistLocation = String(dna?.location || "").toLowerCase();

      const todayStr = new Date().toISOString().slice(0, 10);
      const includeExpired = String(req.query.includeExpired || "") === "true";
      const appByOppId = new Map(apps.map((a) => [a.opportunityId, a]));

      const opps = db
        .getArtistOpportunities({ publishedOnly: true })
        .filter((opp) => opp.verificationStatus === "verified")
        .map((opp) => {
          const deadlineDay = opp.deadline ? String(opp.deadline).trim().slice(0, 10) : "";
          let expiryStatus: "active" | "closing_soon" | "expired" = "active";
          if (/^\d{4}-\d{2}-\d{2}$/.test(deadlineDay)) {
            if (deadlineDay < todayStr) {
              expiryStatus = "expired";
            } else {
              const diffDays = Math.round(
                (Date.parse(`${deadlineDay}T00:00:00Z`) - Date.parse(`${todayStr}T00:00:00Z`)) / 86400000
              );
              if (diffDays <= 7) expiryStatus = "closing_soon";
            }
          }
          return {
            ...opp,
            sourceName: opp.sourceName || opp.organizer,
            lastCheckedAt: opp.lastCheckedAt || opp.verifiedAt || opp.updatedAt,
            expiryStatus,
          };
        })
        .filter((opp) => {
          const hasApp = appByOppId.has(opp.id);
          if (opp.expiryStatus === "expired" && !includeExpired && !hasApp) {
            return false;
          }
          if (typeFilter !== "all" && opp.opportunityType !== typeFilter) return false;
          if (q) {
            const hay = [opp.title, opp.organizer, opp.sourceName, opp.summary, opp.location, ...opp.genres, ...opp.tags]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .map((opp) => {
          const reasons: string[] = [];
          let score = 45 + readinessBonus;

          const primaryMatch = opp.genres.some((g) => {
            const gl = g.toLowerCase();
            return gl === "all" || primaryArtistGenres.some((ag) => ag.includes(gl) || gl.includes(ag));
          });
          const secondaryMatch =
            !primaryMatch &&
            opp.genres.some((g) => {
              const gl = g.toLowerCase();
              return secondaryArtistGenres.some((ag) => ag.includes(gl) || gl.includes(ag));
            });

          if (primaryMatch) {
            score += 22;
            const displayGenre = dna?.primaryGenre || dna?.genre || "Artist DNA";
            reasons.push(`Primary genre match (${displayGenre})`);
          } else if (secondaryMatch) {
            score += 14;
            reasons.push("Secondary / release genre match");
          }

          if (
            opp.location &&
            (opp.location.toLowerCase().includes("global") ||
              opp.location.toLowerCase().includes("remote") ||
              (artistLocation &&
                (opp.location.toLowerCase().includes(artistLocation) ||
                  artistLocation.includes(opp.location.toLowerCase()))))
          ) {
            score += 10;
            reasons.push("Location / territory match");
          }

          if (hasBio && hasRelease) {
            reasons.push("EPK bio and release catalog ready");
          } else {
            reasons.push("Complete Artist DNA bio and active release to improve readiness");
          }

          const applicationState = appByOppId.get(opp.id) || null;
          return {
            ...opp,
            matchScore: Math.min(100, score),
            matchReasons: reasons,
            applicationState,
          };
        })
        .sort((a, b) => b.matchScore - a.matchScore);

      return res.json({
        success: true,
        opportunities: opps,
        readiness: { hasBio, hasRelease, hasAssets },
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/opportunities/:oppId/application",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, oppId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to track applications" });
      }
      const opp = db
        .getArtistOpportunities({ publishedOnly: true })
        .find((o) => o.id === oppId);
      if (!opp) {
        return res.status(404).json({ error: "Opportunity not found or not published" });
      }
      const rawStatus = String(req.body?.status || "");
      const statusMap: Record<string, "saved" | "applied" | "shortlisted" | "rejected" | "archived"> = {
        saved: "saved",
        applied: "applied",
        shortlisted: "shortlisted",
        rejected: "rejected",
        declined: "rejected",
        archived: "archived",
      };
      const mappedStatus = statusMap[rawStatus];
      if (!mappedStatus) {
        return res.status(400).json({ error: "status must be saved, applied, shortlisted, rejected, or archived" });
      }
      const note =
        typeof (req.body?.note ?? req.body?.notes) === "string"
          ? String(req.body?.note ?? req.body?.notes).trim().slice(0, 600)
          : undefined;
      const rawReleaseId =
        typeof req.body?.releaseId === "string" ? req.body.releaseId.trim() : undefined;
      if (rawReleaseId) {
        const rel = db
          .getReleases(workspaceId)
          .find((r) => r.id === rawReleaseId && !r.archived && r.status !== "cancelled");
        if (!rel) {
          return res.status(400).json({ error: "Selected release not found in this workspace" });
        }
      }
      const rawFollowUpDate =
        typeof req.body?.followUpDate === "string" ? req.body.followUpDate.trim() : undefined;
      if (rawFollowUpDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawFollowUpDate)) {
        return res.status(400).json({ error: "followUpDate must be formatted as YYYY-MM-DD" });
      }
      const rawOutcomeSummary =
        typeof req.body?.outcomeSummary === "string"
          ? req.body.outcomeSummary.trim().slice(0, 400)
          : undefined;

      const application = db.upsertArtistOpportunityApplication(workspaceId, oppId, {
        status: mappedStatus,
        notes: note,
        releaseId: req.body && "releaseId" in req.body ? rawReleaseId || "" : undefined,
        followUpDate: req.body && "followUpDate" in req.body ? rawFollowUpDate || "" : undefined,
        outcomeSummary:
          req.body && "outcomeSummary" in req.body ? rawOutcomeSummary || "" : undefined,
        updatedBy: req.user?.id,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "OPPORTUNITY_APPLICATION_UPDATE",
        "artist_opportunity",
        oppId,
        `Marked opportunity "${opp.title}" as ${mappedStatus}`
      );

      return res.json({ success: true, application });
    }
  );

  // --- 2. Fraud / Scam Moderation Reporting ---
  apiRouter.post(
    "/workspaces/:workspaceId/moderation/report",
    requireAuth,
    requireWorkspaceAccess,
    (req: AuthenticatedRequest, res: Response) => {
      const b = req.body || {};
      const rawTargetType = String(b.targetType || "");
      const targetTypeMap: Record<
        string,
        "opportunity" | "playlist" | "curator" | "artist_page" | "submission" | "collaboration" | "collaborator"
      > = {
        opportunity: "opportunity",
        playlist: "playlist",
        curator: "curator",
        artist: "artist_page",
        artist_page: "artist_page",
        submission: "submission",
        collaboration: "collaboration",
        collaborator: "collaborator",
      };
      const targetType = targetTypeMap[rawTargetType];
      const targetId = typeof b.targetId === "string" ? b.targetId.trim() : "";
      const reason = typeof b.reason === "string" ? b.reason.trim() : "";
      if (!targetType) {
        return res.status(400).json({ error: "Invalid report targetType" });
      }
      if (!targetId || reason.length < 5) {
        return res.status(400).json({ error: "targetId and a clear reason (min 5 chars) are required" });
      }
      const rawTitle = b.targetTitle || b.targetLabel;
      const report = db.createModerationReport({
        targetType,
        targetId,
        targetTitle: typeof rawTitle === "string" ? rawTitle.trim().slice(0, 140) : undefined,
        reporterUserId: req.user?.id,
        reporterEmail: req.user?.email,
        reason: reason.slice(0, 300),
        details: typeof b.details === "string" ? b.details.trim().slice(0, 800) : undefined,
      });
      return res.status(201).json({ success: true, report });
    }
  );

  apiRouter.post("/public/moderation/report", rateLimitPublic, (req: Request, res: Response) => {
    const b = req.body || {};
    const rawTargetType = String(b.targetType || "");
    const targetTypeMap: Record<
      string,
      "opportunity" | "playlist" | "curator" | "artist_page" | "submission" | "collaboration" | "collaborator"
    > = {
      opportunity: "opportunity",
      playlist: "playlist",
      curator: "curator",
      artist: "artist_page",
      artist_page: "artist_page",
      submission: "submission",
      collaboration: "collaboration",
      collaborator: "collaborator",
    };
    const targetType = targetTypeMap[rawTargetType];
    const targetId = typeof b.targetId === "string" ? b.targetId.trim() : "";
    const reason = typeof b.reason === "string" ? b.reason.trim() : "";
    if (!targetType) {
      return res.status(400).json({ error: "Invalid report targetType" });
    }
    if (!targetId || reason.length < 5) {
      return res.status(400).json({ error: "targetId and a clear reason (min 5 chars) are required" });
    }
    const rawTitle = b.targetTitle || b.targetLabel;
    const report = db.createModerationReport({
      targetType,
      targetId,
      targetTitle: typeof rawTitle === "string" ? rawTitle.trim().slice(0, 140) : undefined,
      reason: reason.slice(0, 300),
      details: typeof b.details === "string" ? b.details.trim().slice(0, 800) : undefined,
    });
    return res.status(201).json({ success: true, reportId: report.id });
  });

  // --- 3. UTM / Referral Tracking & Attribution (Measured vs Artist-Entered) ---
  apiRouter.post("/public/growth/track", rateLimitPublic, (req: Request, res: Response) => {
    const b = req.body || {};
    const targetType = String(b.targetType || "");
    const rawEventType = String(b.eventType || "");
    if (!VALID_TRACK_TARGETS.has(targetType) || !VALID_INPUT_TRACK_EVENTS.has(rawEventType)) {
      return res.status(400).json({ error: "Invalid tracking targetType or eventType" });
    }

    let workspaceId: string | null = null;
    let releaseId: string | undefined;
    let artistSlug: string | undefined;
    const rawTargetId = typeof b.targetId === "string" ? b.targetId.trim() : "";
    const slug = typeof b.targetSlug === "string" ? b.targetSlug.trim() : "";

    if (targetType === "artist" && slug) {
      const artistRes = db.getPublicArtistBySlug(slug);
      if (!artistRes) return res.status(404).json({ error: "Public artist target not found" });
      workspaceId = artistRes.artist.workspaceId;
      artistSlug = artistRes.artist.slug;
    } else if (targetType === "release" && slug) {
      const relPayload = db.getPublicReleaseBySlug(slug);
      if (!relPayload) return res.status(404).json({ error: "Public release target not found" });
      const matchingRelease = db
        .getAllReleases()
        .find((r) => r.id === relPayload.release.id);
      if (!matchingRelease) return res.status(404).json({ error: "Release workspace not found" });
      workspaceId = matchingRelease.workspaceId;
      releaseId = matchingRelease.id;
      artistSlug = relPayload.release.artistPublicSlug;
    } else if (targetType === "playlist" && (slug || rawTargetId)) {
      const pl = db.getPlaylistByIdOrSlug(slug || rawTargetId);
      if (!pl || pl.status !== "active" || pl.visibility !== "public") {
        return res.status(404).json({ error: "Public playlist target not found" });
      }
      workspaceId = pl.workspaceId;
    }

    if (!workspaceId) {
      return res.status(404).json({ error: "Unable to resolve public growth target" });
    }

    const dbEventType = mapToDbTrackEventType(rawEventType, targetType);
    const ev = db.createGrowthTrackingEvent({
      workspaceId,
      releaseId,
      artistSlug: artistSlug || slug || undefined,
      eventType: dbEventType,
      channelLabel: typeof b.platform === "string" ? b.platform.trim().slice(0, 40) : undefined,
      utmSource: typeof b.utmSource === "string" ? b.utmSource.trim().slice(0, 80) : undefined,
      utmMedium: typeof b.utmMedium === "string" ? b.utmMedium.trim().slice(0, 80) : undefined,
      utmCampaign: typeof b.utmCampaign === "string" ? b.utmCampaign.trim().slice(0, 80) : undefined,
      referrer:
        typeof b.referrerHost === "string"
          ? b.referrerHost.trim().slice(0, 120)
          : typeof req.headers.referer === "string"
          ? req.headers.referer.slice(0, 120)
          : undefined,
    });

    return res.status(201).json({ success: true, eventId: ev.id });
  });

  apiRouter.get(
    "/workspaces/:workspaceId/growth/attribution",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      const hasPro = Boolean(
        ent?.hasPaidEntitlement || ent?.capabilities.includes("utm_campaign_analytics")
      );
      const events = db.getGrowthTrackingEvents(workspaceId);

      const byEventType: Record<string, number> = {
        page_view: 0,
        smart_link_click: 0,
        presave_click: 0,
        artist_follow: 0,
        fan_signup: 0,
        playlist_click: 0,
      };
      const sourceCounts = new Map<string, number>();
      const campaignCounts = new Map<string, number>();
      const platformCounts = new Map<string, number>();

      for (const ev of events) {
        if (ev.eventType === "artist_page_view" || ev.eventType === "release_page_view") {
          byEventType.page_view += 1;
        } else if (ev.eventType === "playlist_view") {
          byEventType.playlist_click += 1;
        } else {
          byEventType[ev.eventType] = (byEventType[ev.eventType] || 0) + 1;
        }
        const src = ev.utmSource || "direct";
        sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
        if (ev.utmCampaign) {
          campaignCounts.set(ev.utmCampaign, (campaignCounts.get(ev.utmCampaign) || 0) + 1);
        }
        if (ev.channelLabel) {
          platformCounts.set(ev.channelLabel, (platformCounts.get(ev.channelLabel) || 0) + 1);
        }
      }

      const releases = db.getReleases(workspaceId);
      const contentItems = db.getContentItems(workspaceId);
      const releaseEntered = releases.reduce(
        (acc, r) => {
          const sum = r.growthPlan?.actualReachSummary;
          if (!sum) return acc;
          acc.streamsEntered += sum.streamsEntered || 0;
          acc.preSavesEntered += sum.preSavesEntered || 0;
          acc.playlistAddsEntered += sum.playlistAddsEntered || 0;
          acc.sharesEntered += sum.sharesEntered || 0;
          return acc;
        },
        { streamsEntered: 0, preSavesEntered: 0, playlistAddsEntered: 0, sharesEntered: 0 }
      );
      const contentEntered = contentItems.reduce(
        (acc, c) => {
          if (!c.performanceLog) return acc;
          acc.views += c.performanceLog.views || 0;
          acc.likes += c.performanceLog.likes || 0;
          acc.saves += c.performanceLog.saves || 0;
          acc.clicks += c.performanceLog.clicks || 0;
          acc.shares += c.performanceLog.shares || 0;
          return acc;
        },
        { views: 0, likes: 0, saves: 0, clicks: 0, shares: 0 }
      );

      const intel = buildArtistGrowthIntelligence(db, workspaceId);
      const fans = db.getArtistFans(workspaceId).filter((f) => f.status !== "unsubscribed");
      const followers = db.getArtistFollowCount(workspaceId);

      return res.json({
        success: true,
        measuredEvents: {
          provenance: "measured",
          totalEvents: events.length,
          byEventType,
          topSources: hasPro
            ? Array.from(sourceCounts.entries()).map(([source, count]) => ({ source, count }))
            : [],
          topCampaigns: hasPro
            ? Array.from(campaignCounts.entries()).map(([campaign, count]) => ({ campaign, count }))
            : [],
          topPlatforms: hasPro
            ? Array.from(platformCounts.entries()).map(([platform, count]) => ({ platform, count }))
            : [],
          advancedBreakdownLocked: !hasPro,
        },
        artistEnteredSummary: {
          provenance: "artist_entered",
          releases: releaseEntered,
          content: contentEntered,
        },
        audienceProvenance: {
          identifiedConsentedSubscribers: fans.length,
          anonymousFollowers: followers,
          anonymousPageViews: byEventType.page_view,
          smartLinkClicks: byEventType.smart_link_click,
        },
        releaseComparisons: intel?.releaseComparisons || [],
        unavailableExternalPlatforms: intel?.progress.unavailable || [],
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/growth/attribution/import-csv",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const ent = db.getWorkspaceEntitlements(workspaceId, true);
      if (!ent?.hasPaidEntitlement && !ent?.capabilities.includes("utm_campaign_analytics")) {
        return res.status(403).json({
          error: "External DSP report import requires Artist Pro.",
          code: "PRO_UPGRADE_REQUIRED",
        });
      }
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to import reach metrics" });
      }
      const b = req.body || {};
      const releaseId = typeof b.releaseId === "string" ? b.releaseId.trim() : "";
      const release = db.getReleases(workspaceId).find((r) => r.id === releaseId);
      if (!release) {
        return res.status(404).json({ error: "Release not found in this workspace" });
      }
      const safeNum = (v: unknown) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
      };
      const nextPlan = {
        ...(release.growthPlan || {}),
        actualReachSummary: {
          streamsEntered: safeNum(b.streamsEntered),
          preSavesEntered: safeNum(b.preSavesEntered),
          playlistAddsEntered: safeNum(b.playlistAddsEntered),
          sharesEntered: safeNum(b.sharesEntered),
          entrySource: "artist_entered" as const,
          updatedAt: new Date().toISOString(),
        },
        actualOutcomeNotes:
          typeof b.notes === "string" && b.notes.trim()
            ? b.notes.trim().slice(0, 1000)
            : release.growthPlan?.actualOutcomeNotes,
        updatedAt: new Date().toISOString(),
      };
      const updated = db.updateRelease(release.id, workspaceId, { growthPlan: nextPlan });
      return res.json({ success: true, release: updated });
    }
  );

  // --- 4. Honest Integrations Status ---
  apiRouter.get(
    "/workspaces/:workspaceId/growth/integrations",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId } = req.params;
      const geminiReady = isGeminiConfigured();
      const paymentProviders = getPaymentProviderStatuses();
      const anyPaymentConnected = paymentProviders.some((p) => p.configured);
      const emailReadiness = emailDeliveryService.getReadiness();
      const emailConfigured = emailReadiness.status === "ready";
      const musicConns = db.getConnectedMusicConnections(workspaceId);
      const spotifyConn = musicConns.find((c) => c.provider === "spotify");
      const appleConn = musicConns.find((c) => c.provider === "apple_music");
      const ytConn = musicConns.find((c) => c.provider === "youtube_music");

      const integrations = [
        {
          id: "keedohub_public_pages",
          name: "KeedoHub Public Pages & Smart Links",
          category: "analytics" as const,
          status: "Connected" as const,
          supportedWorkflow: "Measured page views, link clicks, artist follows, and direct fan opt-ins",
          honestNote:
            "Measures public page views, smart-link clicks, artist follows, and direct fan signups.",
        },
        {
          id: "spotify_for_artists",
          name: "Spotify (Connected Music)",
          category: "dsp" as const,
          status:
            spotifyConn?.status === "connected"
              ? ("Connected" as const)
              : spotifyConn?.status === "expired" ||
                spotifyConn?.status === "revoked" ||
                spotifyConn?.status === "error"
              ? ("Needs authorization" as const)
              : ("Not connected" as const),
          supportedWorkflow:
            "OAuth 2.0 catalogue verification, release linking, and release playlist management",
          honestNote:
            spotifyConn?.status === "connected"
              ? `Connected (${spotifyConn.accountDisplayName || "Spotify"} · ${spotifyConn.tierMode || "personal"} tier). Catalogue & playlists active; private Spotify for Artists stream reports remain manual.`
              : spotifyConn?.lastErrorMessage && (spotifyConn.status === "expired" || spotifyConn.status === "revoked" || spotifyConn.status === "error")
              ? spotifyConn.lastErrorMessage
              : "Connect Spotify in Connected Music to search catalogue releases or log DSP streams manually in Release Growth Plans.",
        },
        {
          id: "apple_music_connected",
          name: "Apple Music (Connected Music)",
          category: "dsp" as const,
          status:
            appleConn?.status === "connected"
              ? ("Connected" as const)
              : appleConn?.status === "expired" ||
                appleConn?.status === "revoked" ||
                appleConn?.status === "error"
              ? ("Needs authorization" as const)
              : ("Not connected" as const),
          supportedWorkflow: "MusicKit authorization, Apple Music catalogue search, and library playlists",
          honestNote:
            appleConn?.status === "connected"
              ? `Connected via MusicKit (${(appleConn.countryOrStorefront || "us").toUpperCase()} storefront).`
              : appleConn?.lastErrorMessage && (appleConn.status === "expired" || appleConn.status === "revoked" || appleConn.status === "error")
              ? appleConn.lastErrorMessage
              : "Authorize Apple Music via MusicKit in Connected Music or attach official music.apple.com links directly.",
        },
        {
          id: "youtube_music_connected",
          name: "YouTube Music (Connected Music)",
          category: "dsp" as const,
          status:
            ytConn?.status === "connected"
              ? ("Connected" as const)
              : ytConn?.status === "expired" ||
                ytConn?.status === "revoked" ||
                ytConn?.status === "error"
              ? ("Needs authorization" as const)
              : ("Not connected" as const),
          supportedWorkflow: "Google OAuth + YouTube Data API v3 channel/release lookup & playlists",
          honestNote:
            ytConn?.status === "connected"
              ? `Connected (${ytConn.accountDisplayName || "YouTube Channel"}) via official YouTube Data API v3.`
              : ytConn?.lastErrorMessage && (ytConn.status === "expired" || ytConn.status === "revoked" || ytConn.status === "error")
              ? ytConn.lastErrorMessage
              : "Connect via Google OAuth in Connected Music or attach verified music.youtube.com release links directly.",
        },
        {
          id: "gemini_growth",
          name: "Gemini Growth Enhancement",
          category: "analytics" as const,
          status: geminiReady ? ("Connected" as const) : ("Needs authorization" as const),
          supportedWorkflow: "Optional AI synthesis grounded strictly in workspace facts",
          honestNote: geminiReady
            ? "Optional Gemini growth enhancement is configured alongside grounded workspace signals."
            : "Runs grounded deterministic recommendations cleanly without external API dependency.",
        },
        {
          id: "email_outbox",
          name: "Fan Release Alert Delivery (Resend)",
          category: "email_sms" as const,
          status:
            emailReadiness.status === "ready"
              ? ("Connected" as const)
              : ("Unavailable" as const),
          supportedWorkflow: "Queues consented release alerts in workspace notification outbox",
          honestNote:
            emailReadiness.status === "ready"
              ? "Live Resend email delivery is active for consented fan release alerts."
              : emailReadiness.status === "test_mode"
              ? "Resend test mode is active (alerts redirect to EMAIL_TEST_RECIPIENT until a custom domain is verified)."
              : emailReadiness.issues[0] ||
                "Alerts queue cleanly in the workspace outbox and require RESEND_API_KEY, EMAIL_FROM, and APP_BASE_URL to dispatch externally.",
        },
        {
          id: "payments",
          name: "Membership Billing (Paystack)",
          category: "payments" as const,
          status: anyPaymentConnected ? ("Connected" as const) : ("Not connected" as const),
          supportedWorkflow: "Paystack Artist Pro & Premier checkout",
          honestNote: anyPaymentConnected
            ? "Payment gateway checkout configured."
            : "Payment gateway keys are not configured in this environment.",
        },
        {
          id: "social_channels",
          name: "Instagram, TikTok & YouTube Shorts",
          category: "social" as const,
          status: "Not connected" as const,
          supportedWorkflow: "Content planning, timing guidance, CSV/Markdown export, post URL log",
          honestNote:
            "Plan hooks, export CSV/Markdown schedules, and enter post performance manually.",
        },
      ];

      return res.json({ success: true, integrations });
    }
  );

  // --- 5. Collaboration Discovery (Opt-In Only, Never Fabricated) ---
  apiRouter.get(
    "/workspaces/:workspaceId/collaborations/discover",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const q = String(req.query.q || "").trim().toLowerCase();
      const genre = String(req.query.genre || "").trim().toLowerCase();
      const role = String(req.query.role || "").trim().toLowerCase();
      const location = String(req.query.location || "").trim().toLowerCase();

      const existingReqs = db.getCollaborationRequests(workspaceId);

      const collaborators: any[] = [];
      for (const ws of db.getAllWorkspaces()) {
        if (ws.id === workspaceId || ws.status === "suspended" || ws.identityType === "brand") {
          continue;
        }
        const dna = db.getArtistDNA(ws.id);
        if (!dna?.publicEnabled || !dna?.openToCollaborations) continue;
        if (
          genre &&
          !(dna.genre || "").toLowerCase().includes(genre) &&
          !(dna.subgenre || "").toLowerCase().includes(genre)
        ) {
          continue;
        }
        if (location && !(dna.location || "").toLowerCase().includes(location)) {
          continue;
        }
        const roles = dna.collaborationRoles || [];
        if (role && !roles.some((r) => r.toLowerCase().includes(role))) {
          continue;
        }
        if (q) {
          const hay = [dna.stageName, dna.artistName, dna.genre, dna.location, dna.collaborationNote, ...roles]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) continue;
        }

        const activeRelation = existingReqs.find(
          (r) =>
            (r.senderWorkspaceId === ws.id || r.recipientWorkspaceId === ws.id) &&
            (r.status === "pending" || r.status === "accepted")
        );

        collaborators.push({
          workspaceId: ws.id,
          slug: dna.publicSlug || ws.slug || ws.id,
          name: dna.stageName || dna.artistName || ws.name,
          genre: dna.genre || "Independent",
          subgenre: dna.subgenre,
          location: dna.location,
          collaborationRoles: roles,
          collaborationNote: dna.collaborationNote,
          followerCount: db.getArtistFollowCount(ws.id),
          connectionStatus: activeRelation ? activeRelation.status : "none",
          connectionRequestId: activeRelation?.id,
        });
      }

      return res.json({ success: true, collaborators });
    }
  );

  // --- 5B. Collaboration Requests Workflow (Privacy-First, Opt-In Contact Sharing) ---
  apiRouter.get(
    "/workspaces/:workspaceId/collaborations/requests",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const requests = db
        .getCollaborationRequests(workspaceId)
        .filter((r) => r.status !== "hidden_by_moderation")
        .map((r) => {
          const direction = r.recipientWorkspaceId === workspaceId ? "incoming" : "outgoing";
          // Hide shared contact info until mutual acceptance unless owned by the caller's own workspace
          const canSeeSenderContact =
            r.senderWorkspaceId === workspaceId || r.status === "accepted";
          const canSeeRecipientContact =
            r.recipientWorkspaceId === workspaceId || r.status === "accepted";
          return {
            ...r,
            direction,
            senderSharedContact: canSeeSenderContact ? r.senderSharedContact : undefined,
            recipientSharedContact: canSeeRecipientContact ? r.recipientSharedContact : undefined,
          };
        });
      return res.json({
        success: true,
        requests,
        incoming: requests.filter((r) => r.direction === "incoming"),
        outgoing: requests.filter((r) => r.direction === "outgoing"),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/collaborations/requests",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const workspaceId = req.params.workspaceId;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to send collaboration requests" });
      }
      const b = req.body || {};
      const recipientWorkspaceId =
        typeof (b.recipientWorkspaceId ?? b.toWorkspaceId) === "string"
          ? String(b.recipientWorkspaceId ?? b.toWorkspaceId).trim()
          : "";
      const collaborationType =
        typeof (b.collaborationType ?? b.roleNeeded) === "string"
          ? String(b.collaborationType ?? b.roleNeeded).trim().slice(0, 80)
          : "";
      const message = typeof b.message === "string" ? b.message.trim().slice(0, 1000) : "";
      if (!recipientWorkspaceId || recipientWorkspaceId === workspaceId) {
        return res.status(400).json({ error: "A valid target collaborator workspaceId is required" });
      }
      if (!collaborationType || message.length < 10) {
        return res.status(400).json({ error: "collaborationType and a clear message (min 10 chars) are required" });
      }

      const recipientWs = db.getWorkspaceById(recipientWorkspaceId);
      const recipientDna = db.getArtistDNA(recipientWorkspaceId);
      if (
        !recipientWs ||
        recipientWs.status === "suspended" ||
        recipientWs.identityType === "brand" ||
        !recipientDna?.publicEnabled ||
        !recipientDna?.openToCollaborations
      ) {
        return res.status(404).json({ error: "Target collaborator is not available or not accepting collaboration requests" });
      }

      const duplicate = db.getCollaborationRequests(workspaceId).find(
        (r) =>
          r.status === "pending" &&
          ((r.senderWorkspaceId === workspaceId && r.recipientWorkspaceId === recipientWorkspaceId) ||
            (r.senderWorkspaceId === recipientWorkspaceId && r.recipientWorkspaceId === workspaceId))
      );
      if (duplicate) {
        return res.status(409).json({ error: "A pending collaboration request already exists between these artists" });
      }

      let linkedReleaseTitle: string | undefined;
      const releaseId = typeof b.releaseId === "string" && b.releaseId.trim() ? b.releaseId.trim() : undefined;
      if (releaseId) {
        const rel = db.getReleases(workspaceId).find((r) => r.id === releaseId && !r.archived);
        if (!rel) return res.status(400).json({ error: "Selected release does not belong to this workspace" });
        linkedReleaseTitle = rel.title;
      }

      const senderWs = db.getWorkspaceById(workspaceId);
      const senderDna = db.getArtistDNA(workspaceId);
      const senderArtistName = senderDna?.stageName || senderDna?.artistName || senderWs?.name || "Artist";
      const recipientArtistName = recipientDna?.stageName || recipientDna?.artistName || recipientWs.name;

      const requestRecord = db.createCollaborationRequest({
        senderWorkspaceId: workspaceId,
        senderArtistName,
        senderArtistSlug: senderDna?.publicEnabled ? senderDna.publicSlug : undefined,
        recipientWorkspaceId,
        recipientArtistName,
        recipientArtistSlug: recipientDna.publicSlug,
        collaborationType,
        projectTitle: typeof b.projectTitle === "string" && b.projectTitle.trim() ? b.projectTitle.trim().slice(0, 120) : undefined,
        message,
        releaseId,
        releaseTitle: linkedReleaseTitle,
        senderSharedContact:
          typeof b.sharedContact === "string" && b.sharedContact.trim()
            ? b.sharedContact.trim().slice(0, 140)
            : undefined,
        createdBy: req.user!.id,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "SEND_COLLABORATION_REQUEST",
        "collaboration",
        requestRecord.id,
        `Sent ${collaborationType} collaboration invitation to ${recipientArtistName}`
      );
      if (typeof db.emitOperationalNotification === "function") {
        db.emitOperationalNotification(recipientWorkspaceId, {
          eventType: "opportunityAlerts",
          fingerprint: `collab_req_${requestRecord.id}`,
          title: `Collaboration request from ${senderArtistName}`,
          message: `${senderArtistName} invited you for ${collaborationType}. Review and accept or decline in Opportunities → Collaborations.`,
          category: "opportunity",
          severity: "medium",
          type: "info",
          actionTab: "creative-department",
          actionLabel: "Review Invitation",
          entityType: "collaboration",
          entityId: requestRecord.id,
          entityTitle: senderArtistName,
        });
      }

      return res.status(201).json({ success: true, request: { ...requestRecord, direction: "outgoing" } });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/collaborations/requests/:requestId/respond",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: AuthenticatedRequest, res: Response) => {
      const { workspaceId, requestId } = req.params;
      if (!canEditWorkspaceContent(req.user!, workspaceId)) {
        return res.status(403).json({ error: "Forbidden: Insufficient permissions to update collaboration request" });
      }
      const existing = db.getCollaborationRequestById(requestId);
      if (
        !existing ||
        (existing.senderWorkspaceId !== workspaceId && existing.recipientWorkspaceId !== workspaceId)
      ) {
        return res.status(404).json({ error: "Collaboration request not found in this workspace" });
      }
      if (existing.status !== "pending") {
        return res.status(409).json({ error: `Collaboration request is already ${existing.status}` });
      }

      const action = String(req.body?.action || "");
      if (!["accept", "decline", "withdraw"].includes(action)) {
        return res.status(400).json({ error: "action must be accept, decline, or withdraw" });
      }
      if (action === "withdraw" && existing.senderWorkspaceId !== workspaceId) {
        return res.status(403).json({ error: "Only the sender workspace can withdraw a pending invitation" });
      }
      if ((action === "accept" || action === "decline") && existing.recipientWorkspaceId !== workspaceId) {
        return res.status(403).json({ error: "Only the recipient workspace can accept or decline an invitation" });
      }

      const mappedStatus =
        action === "accept" ? "accepted" : action === "decline" ? "declined" : "withdrawn";
      const responseNote =
        typeof req.body?.responseNote === "string" && req.body.responseNote.trim()
          ? req.body.responseNote.trim().slice(0, 500)
          : undefined;
      const recipientSharedContact =
        action === "accept" && typeof req.body?.sharedContact === "string" && req.body.sharedContact.trim()
          ? req.body.sharedContact.trim().slice(0, 140)
          : undefined;

      const updated = db.respondCollaborationRequest(existing.id, {
        status: mappedStatus,
        responseNote,
        recipientSharedContact,
        respondedBy: req.user!.id,
      });

      db.logActivity(
        workspaceId,
        req.user!.id,
        req.user!.email,
        "RESPOND_COLLABORATION_REQUEST",
        "collaboration",
        existing.id,
        `${mappedStatus} collaboration request (${existing.collaborationType})`
      );

      if ((action === "accept" || action === "decline") && typeof db.emitOperationalNotification === "function") {
        db.emitOperationalNotification(existing.senderWorkspaceId, {
          eventType: "opportunityAlerts",
          fingerprint: `collab_res_${existing.id}_${mappedStatus}`,
          title: `${existing.recipientArtistName} ${mappedStatus} your collaboration request`,
          message:
            mappedStatus === "accepted"
              ? `Your ${existing.collaborationType} collaboration is now active.${recipientSharedContact ? " Contact info was shared in Collaborations." : ""}`
              : responseNote || `Your ${existing.collaborationType} invitation was declined.`,
          category: "opportunity",
          severity: mappedStatus === "accepted" ? "medium" : "low",
          type: mappedStatus === "accepted" ? "success" : "info",
          actionTab: "creative-department",
          actionLabel: "Open Collaborations",
          entityType: "collaboration",
          entityId: existing.id,
          entityTitle: existing.recipientArtistName,
        });
      }

      return res.json({
        success: true,
        request: updated
          ? {
              ...updated,
              direction: updated.recipientWorkspaceId === workspaceId ? "incoming" : "outgoing",
            }
          : null,
      });
    }
  );

  // --- 6. Admin Growth, Discovery, Curator, Opportunity & Moderation Controls ---
  apiRouter.get(
    "/admin/growth/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: AuthenticatedRequest, res: Response) => {
      return res.json({
        success: true,
        config: db.getGrowthEngineConfig(),
        opportunities: db.getArtistOpportunities({ publishedOnly: false }),
        curators: db.getCuratorProfiles({ verifiedOnly: false }),
        playlists: db.getPlaylists({ includeArchived: true }),
        submissions: db.getPlaylistSubmissions(),
        reports: db.getModerationReports(),
      });
    }
  );

  apiRouter.get(
    "/admin/growth/health",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: AuthenticatedRequest, res: Response) => {
      const todayStr = new Date().toISOString().slice(0, 10);
      const staleMs = 90 * 86400000;
      const nowMs = Date.now();
      const isStaleCheck = (iso?: string) => {
        if (!iso) return true;
        const ts = Date.parse(iso);
        return Number.isNaN(ts) || nowMs - ts > staleMs;
      };

      const opportunities = db.getArtistOpportunities({ publishedOnly: false });
      const expiredStillPublished = opportunities.filter((o) => {
        if (o.status !== "published") return false;
        const d = o.deadline ? String(o.deadline).trim().slice(0, 10) : "";
        return /^\d{4}-\d{2}-\d{2}$/.test(d) && d < todayStr;
      });
      const oppsMissingSourceOrCheck = opportunities.filter(
        (o) => o.status === "published" && (!o.sourceName || isStaleCheck(o.lastCheckedAt || o.verifiedAt))
      );

      const curators = db.getCuratorProfiles({ verifiedOnly: false });
      const curatorsStaleCheck = curators.filter(
        (c) => c.verificationStatus === "verified" && isStaleCheck(c.lastCheckedAt || c.verifiedAt)
      );

      const playlists = db.getPlaylists({ includeArchived: true });
      const reports = db.getModerationReports();
      const openReports = reports.filter((r) => r.status === "open");
      const openReportsByType: Record<string, number> = {};
      for (const r of openReports) {
        openReportsByType[r.targetType] = (openReportsByType[r.targetType] || 0) + 1;
      }

      const collabs = db.getCollaborationRequests ? db.getCollaborationRequests() : [];
      const trackingEvents = db.getGrowthTrackingEvents();
      const weekAgoMs = nowMs - 7 * 86400000;
      const trackingEvents7d = trackingEvents.filter((e) => new Date(e.createdAt).getTime() >= weekAgoMs).length;

      const warnings: Array<{ code: string; severity: "warning" | "info"; message: string }> = [];
      if (expiredStillPublished.length > 0) {
        warnings.push({
          code: "EXPIRED_OPPORTUNITIES_PUBLISHED",
          severity: "warning",
          message: `${expiredStillPublished.length} published opportunit${expiredStillPublished.length === 1 ? "y has" : "ies have"} passed deadline (${todayStr}).`,
        });
      }
      if (openReports.length > 0) {
        warnings.push({
          code: "OPEN_MODERATION_REPORTS",
          severity: "warning",
          message: `${openReports.length} moderation report${openReports.length === 1 ? "" : "s"} awaiting review.`,
        });
      }
      if (curatorsStaleCheck.length > 0 || oppsMissingSourceOrCheck.length > 0) {
        warnings.push({
          code: "STALE_VERIFICATION_CHECKS",
          severity: "info",
          message: `${curatorsStaleCheck.length} verified curator(s) and ${oppsMissingSourceOrCheck.length} published opportunity listing(s) need fresh source verification checks (>90 days).`,
        });
      }

      return res.json({
        success: true,
        health: {
          opportunities: {
            total: opportunities.length,
            publishedVerified: opportunities.filter(
              (o) => o.status === "published" && o.verificationStatus === "verified"
            ).length,
            expiredStillPublished: expiredStillPublished.length,
            staleVerificationCount: oppsMissingSourceOrCheck.length,
          },
          curators: {
            total: curators.length,
            verified: curators.filter((c) => c.verificationStatus === "verified").length,
            pendingReview: curators.filter(
              (c) => c.verificationStatus === "pending" || c.verificationStatus === "pending_review"
            ).length,
            inactiveOrFlagged: curators.filter(
              (c) =>
                c.verificationStatus === "inactive" ||
                c.verificationStatus === "flagged" ||
                c.verificationStatus === "suspended"
            ).length,
            staleVerificationCount: curatorsStaleCheck.length,
          },
          playlists: {
            total: playlists.length,
            activePublic: playlists.filter((p) => p.status === "active" && p.visibility === "public").length,
            sponsored: playlists.filter((p) => Boolean(p.sponsored)).length,
            hidden: playlists.filter((p) => p.status === "hidden").length,
          },
          moderation: {
            totalReports: reports.length,
            openReports: openReports.length,
            openByType: openReportsByType,
          },
          collaborations: {
            total: collabs.length,
            pending: collabs.filter((c) => c.status === "pending").length,
            accepted: collabs.filter((c) => c.status === "accepted").length,
            hiddenByModeration: collabs.filter((c) => c.status === "hidden_by_moderation").length,
          },
          attribution: {
            totalMeasuredEvents: trackingEvents.length,
            measuredEvents7d: trackingEvents7d,
          },
          warnings,
          checkedAt: new Date().toISOString(),
        },
      });
    }
  );

  apiRouter.post(
    "/admin/growth/opportunities",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim().slice(0, 140) : "";
      const organizer =
        typeof (b.organizer || b.organizerName) === "string"
          ? String(b.organizer || b.organizerName).trim().slice(0, 120)
          : "";
      const summary = typeof b.summary === "string" ? b.summary.trim().slice(0, 800) : "";
      if (!title || !organizer || !summary) {
        return res.status(400).json({ error: "title, organizer, and summary are required" });
      }
      const urlCheck = validateHttpUrl(b.applicationUrl, "applicationUrl");
      if ("error" in urlCheck) return res.status(400).json({ error: urlCheck.error });

      const validStatuses = ["unverified", "verified", "pending_review", "inactive", "flagged", "archived"] as const;
      const requestedVerStatus = validStatuses.includes(b.verificationStatus)
        ? b.verificationStatus
        : b.verified === true
        ? "verified"
        : "unverified";
      const isVerified = requestedVerStatus === "verified";
      const cfg = db.getGrowthEngineConfig();
      const status: ArtistOpportunityRecord["status"] =
        b.status && ["draft", "published", "archived"].includes(b.status)
          ? b.status
          : isVerified && cfg.autoPublishVerifiedOpportunities
          ? "published"
          : "draft";

      const rawGenres = Array.isArray(b.genres)
        ? b.genres
        : Array.isArray(b.genreTags)
        ? b.genreTags
        : [];
      const now = new Date().toISOString();

      const opp = db.createArtistOpportunity({
        title,
        organizer,
        sourceName:
          typeof b.sourceName === "string" && b.sourceName.trim()
            ? b.sourceName.trim().slice(0, 140)
            : organizer,
        opportunityType: b.opportunityType || b.type || "open_call",
        summary,
        eligibilityNotes:
          typeof b.eligibilityNotes === "string" ? b.eligibilityNotes.trim().slice(0, 500) : undefined,
        genres: rawGenres.map((v: any) => String(v).trim()).filter(Boolean),
        location: typeof b.location === "string" ? b.location.trim().slice(0, 100) : undefined,
        deadline: typeof b.deadline === "string" ? b.deadline.trim().slice(0, 30) : undefined,
        applicationUrl: urlCheck.value,
        actionLabel: typeof b.actionLabel === "string" ? b.actionLabel.trim().slice(0, 60) : undefined,
        verificationStatus: requestedVerStatus,
        verifiedBy: isVerified ? req.user!.id : undefined,
        verifiedAt: isVerified ? now : undefined,
        lastCheckedAt: now,
        lastCheckedBy: req.user!.id,
        status,
        readinessRequirements: Array.isArray(b.readinessRequirements)
          ? b.readinessRequirements.map((v: any) => String(v).trim()).filter(Boolean)
          : ["artist_bio", "release"],
        tags: Array.isArray(b.tags) ? b.tags.map((v: any) => String(v).trim()).filter(Boolean) : [],
        createdBy: req.user!.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "CREATE_ARTIST_OPPORTUNITY",
        targetType: "artist_opportunity",
        targetId: opp.id,
        result: "success",
        details: { title: opp.title, verificationStatus: opp.verificationStatus, status: opp.status },
      });

      return res.status(201).json({ success: true, opportunity: opp });
    }
  );

  apiRouter.patch(
    "/admin/growth/opportunities/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const b = req.body || {};
      const urlCheck = validateHttpUrl(b.applicationUrl, "applicationUrl");
      if ("error" in urlCheck) return res.status(400).json({ error: urlCheck.error });

      const patch: Partial<ArtistOpportunityRecord> = {
        lastCheckedAt: new Date().toISOString(),
        lastCheckedBy: req.user!.id,
      };
      if (typeof b.title === "string" && b.title.trim()) patch.title = b.title.trim().slice(0, 140);
      if (typeof (b.organizer || b.organizerName) === "string") {
        patch.organizer = String(b.organizer || b.organizerName).trim().slice(0, 120);
      }
      if (typeof b.sourceName === "string") patch.sourceName = b.sourceName.trim().slice(0, 140);
      if (b.opportunityType || b.type) patch.opportunityType = b.opportunityType || b.type;
      if (typeof b.summary === "string") patch.summary = b.summary.trim().slice(0, 800);
      if (typeof b.eligibilityNotes === "string") {
        patch.eligibilityNotes = b.eligibilityNotes.trim().slice(0, 500);
      }
      if (Array.isArray(b.genres || b.genreTags)) {
        patch.genres = (b.genres || b.genreTags).map((v: any) => String(v).trim()).filter(Boolean);
      }
      if (typeof b.location === "string") patch.location = b.location.trim().slice(0, 100);
      if (typeof b.deadline === "string") patch.deadline = b.deadline.trim().slice(0, 30);
      if (b.applicationUrl !== undefined) patch.applicationUrl = urlCheck.value;
      if (b.status && ["draft", "published", "archived"].includes(b.status)) patch.status = b.status;
      if (
        b.verificationStatus &&
        ["unverified", "verified", "pending_review", "inactive", "flagged", "archived"].includes(b.verificationStatus)
      ) {
        patch.verificationStatus = b.verificationStatus;
        if (b.verificationStatus === "verified") {
          patch.verifiedBy = req.user!.id;
          patch.verifiedAt = new Date().toISOString();
        }
      }

      const updated = db.updateArtistOpportunity(req.params.id, patch);
      if (!updated) return res.status(404).json({ error: "Opportunity not found" });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "UPDATE_ARTIST_OPPORTUNITY",
        targetType: "artist_opportunity",
        targetId: updated.id,
        result: "success",
        details: { status: updated.status, verificationStatus: updated.verificationStatus },
      });
      return res.json({ success: true, opportunity: updated });
    }
  );

  apiRouter.delete(
    "/admin/growth/opportunities/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const deleted = db.deleteArtistOpportunity(req.params.id);
      if (!deleted) return res.status(404).json({ error: "Opportunity not found" });
      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "DELETE_ARTIST_OPPORTUNITY",
        targetType: "artist_opportunity",
        targetId: req.params.id,
        result: "success",
        details: {},
      });
      return res.json({ success: true });
    }
  );

  apiRouter.post(
    "/admin/growth/opportunities/:id/verify",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const validStatuses = ["unverified", "verified", "pending_review", "inactive", "flagged", "archived"] as const;
      const verificationStatus: ArtistOpportunityRecord["verificationStatus"] = validStatuses.includes(
        req.body?.verificationStatus
      )
        ? req.body.verificationStatus
        : req.body?.verified === false
        ? "unverified"
        : "verified";
      const isVerified = verificationStatus === "verified";
      const status =
        req.body?.status && ["draft", "published", "archived"].includes(req.body.status)
          ? req.body.status
          : isVerified
          ? "published"
          : verificationStatus === "inactive" || verificationStatus === "flagged" || verificationStatus === "archived"
          ? "archived"
          : "draft";
      const now = new Date().toISOString();
      const updated = db.updateArtistOpportunity(req.params.id, {
        verificationStatus,
        verifiedBy: isVerified ? req.user!.id : undefined,
        verifiedAt: isVerified ? now : undefined,
        lastCheckedAt: now,
        lastCheckedBy: req.user!.id,
        status,
      });
      if (!updated) return res.status(404).json({ error: "Opportunity not found" });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "VERIFY_ARTIST_OPPORTUNITY",
        targetType: "artist_opportunity",
        targetId: updated.id,
        result: "success",
        details: { verificationStatus: updated.verificationStatus, status: updated.status },
      });
      return res.json({ success: true, opportunity: updated });
    }
  );

  apiRouter.post(
    "/admin/growth/curators/:curatorId/verify",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const validStatuses = [
        "verified",
        "unverified",
        "pending",
        "pending_review",
        "inactive",
        "flagged",
        "suspended",
      ] as const;
      const targetStatus = validStatuses.includes(req.body?.verificationStatus)
        ? req.body.verificationStatus
        : req.body?.verified === false
        ? "suspended"
        : "verified";
      const featured = typeof req.body?.featured === "boolean" ? req.body.featured : undefined;
      const subUrlCheck = validateHttpUrl(req.body?.officialSubmissionUrl, "officialSubmissionUrl");
      if ("error" in subUrlCheck) return res.status(400).json({ error: subUrlCheck.error });

      const updated = db.verifyCuratorProfile(
        req.params.curatorId,
        targetStatus,
        req.user!.id,
        featured,
        {
          verificationNotes:
            typeof req.body?.verificationNotes === "string"
              ? req.body.verificationNotes.trim().slice(0, 400)
              : undefined,
          officialSubmissionUrl: subUrlCheck.value,
          contactRequirement:
            typeof req.body?.contactRequirement === "string"
              ? req.body.contactRequirement.trim().slice(0, 240)
              : undefined,
        }
      );
      if (!updated) return res.status(404).json({ error: "Curator profile not found" });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "VERIFY_CURATOR_PROFILE",
        targetType: "curator_profile",
        targetId: updated.id,
        result: "success",
        details: { verificationStatus: updated.verificationStatus, featured: updated.featured },
      });
      return res.json({ success: true, curator: updated });
    }
  );

  apiRouter.patch(
    "/admin/growth/playlists/:playlistId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const b = req.body || {};
      const nextFeatured = b.featured !== undefined ? Boolean(b.featured) : b.isFeatured !== undefined ? Boolean(b.isFeatured) : undefined;
      const nextSponsored = b.sponsored !== undefined ? Boolean(b.sponsored) : b.isSponsored !== undefined ? Boolean(b.isSponsored) : undefined;
      const nextEditorial =
        b.playlistKind === "keedohub_editorial" || b.playlistKind === "curator_editorial" || b.playlistKind === "artist_curated"
          ? b.playlistKind
          : b.isEditorial === true
          ? "keedohub_editorial"
          : b.isEditorial === false
          ? "artist_curated"
          : undefined;
      const urlCheck = validateHttpUrl(b.officialDestinationUrl, "officialDestinationUrl");
      if ("error" in urlCheck) return res.status(400).json({ error: urlCheck.error });

      const validPlVerStatuses = ["unverified", "verified", "pending_review", "inactive", "flagged", "archived"];
      const updated = db.updatePlaylist(req.params.playlistId, {
        ...(nextEditorial !== undefined ? { playlistKind: nextEditorial } : {}),
        ...(nextFeatured !== undefined ? { featured: nextFeatured } : {}),
        ...(nextSponsored !== undefined ? { sponsored: nextSponsored } : {}),
        ...(b.sponsorLabel !== undefined ? { sponsorLabel: String(b.sponsorLabel || "").trim().slice(0, 80) } : {}),
        ...(b.verificationStatus && validPlVerStatuses.includes(b.verificationStatus)
          ? { verificationStatus: b.verificationStatus, lastCheckedAt: new Date().toISOString() }
          : {}),
        ...(b.submissionRequirements !== undefined
          ? { submissionRequirements: String(b.submissionRequirements || "").trim().slice(0, 300) }
          : {}),
        ...(b.officialDestinationUrl !== undefined ? { officialDestinationUrl: urlCheck.value } : {}),
        ...(b.status !== undefined && ["active", "hidden", "archived"].includes(b.status) ? { status: b.status } : {}),
        ...(b.visibility !== undefined && ["public", "private"].includes(b.visibility)
          ? { visibility: b.visibility }
          : {}),
      });
      if (!updated) return res.status(404).json({ error: "Playlist not found" });

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "MODERATE_DISCOVERY_PLAYLIST",
        targetType: "discovery_playlist",
        targetId: updated.id,
        result: "success",
        details: {
          playlistKind: updated.playlistKind,
          featured: updated.featured,
          sponsored: updated.sponsored,
          status: updated.status,
          verificationStatus: updated.verificationStatus,
        },
      });
      return res.json({ success: true, playlist: updated });
    }
  );

  apiRouter.post(
    "/admin/growth/playlists",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: AuthenticatedRequest, res: Response) => {
      const b = req.body || {};
      const title = typeof b.title === "string" ? b.title.trim().slice(0, 120) : "";
      if (title.length < 2) {
        return res.status(400).json({ error: "Playlist title must be at least 2 characters." });
      }
      const description = typeof b.description === "string" ? b.description.trim().slice(0, 500) : "";
      const genres = Array.isArray(b.genres)
        ? b.genres.map((g: unknown) => String(g || "").trim().slice(0, 40)).filter(Boolean).slice(0, 8)
        : typeof b.genres === "string"
        ? b.genres.split(",").map((g: string) => g.trim().slice(0, 40)).filter(Boolean).slice(0, 8)
        : [];
      let coverUrl: string | undefined;
      if (typeof b.coverUrl === "string" && b.coverUrl.trim()) {
        const coverCheck = validateHttpUrl(b.coverUrl.trim());
        if (coverCheck.ok === false) {
          return res.status(400).json({ error: `Invalid cover URL: ${coverCheck.error}` });
        }
        coverUrl = coverCheck.value;
      }
      let externalUrl: string | undefined;
      if (typeof b.externalUrl === "string" && b.externalUrl.trim()) {
        const extCheck = validateHttpUrl(b.externalUrl.trim());
        if (extCheck.ok === false) {
          return res.status(400).json({ error: `Invalid listening URL: ${extCheck.error}` });
        }
        externalUrl = extCheck.value;
      }
      const playlist = db.createPlaylist({
        workspaceId: "keedohub_editorial",
        curatorName: typeof b.curatorName === "string" && b.curatorName.trim()
          ? b.curatorName.trim().slice(0, 80)
          : "KeedoHub Editorial",
        title,
        description,
        coverUrl,
        genres,
        moodTags: [],
        visibility: "public",
        playlistKind: "keedohub_editorial",
        acceptingSubmissions: b.acceptingSubmissions !== undefined ? Boolean(b.acceptingSubmissions) : true,
        status: "active",
        tracks: externalUrl
          ? [
              {
                id: `ext_${Date.now()}`,
                title,
                artistName: "KeedoHub Editorial Playlist",
                externalUrl,
              } as any,
            ]
          : [],
        createdBy: req.user!.id,
      });
      const verified = db.updatePlaylist(playlist.id, {
        verificationStatus: "verified",
        featured: Boolean(b.featured),
      });
      await db.flushPersistence();
      return res.status(201).json({ success: true, playlist: verified || playlist });
    }
  );

  apiRouter.post(
    "/admin/growth/reports/:reportId/resolve",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const rawStatus = String(req.body?.status || "");
      const statusMap: Record<string, "action_taken" | "dismissed" | "reviewed"> = {
        resolved_action_taken: "action_taken",
        action_taken: "action_taken",
        dismissed: "dismissed",
        reviewed: "reviewed",
      };
      const mappedStatus = statusMap[rawStatus];
      if (!mappedStatus) {
        return res.status(400).json({ error: "status must be action_taken, resolved_action_taken, reviewed, or dismissed" });
      }
      const resolved = db.resolveModerationReport(req.params.reportId, {
        status: mappedStatus,
        resolvedBy: req.user!.id,
        resolutionNote:
          typeof req.body?.resolutionNote === "string"
            ? req.body.resolutionNote.trim().slice(0, 500)
            : undefined,
      });
      if (!resolved) return res.status(404).json({ error: "Moderation report not found" });

      if (mappedStatus === "action_taken" && req.body?.hideTarget) {
        if (resolved.targetType === "opportunity") {
          db.updateArtistOpportunity(resolved.targetId, { status: "archived", verificationStatus: "flagged" });
        } else if (resolved.targetType === "playlist") {
          db.updatePlaylist(resolved.targetId, { status: "hidden", verificationStatus: "flagged" });
        } else if (resolved.targetType === "curator") {
          db.verifyCuratorProfile(resolved.targetId, "flagged", req.user!.id, false);
        } else if (resolved.targetType === "collaboration") {
          db.respondCollaborationRequest(resolved.targetId, {
            status: "hidden_by_moderation",
            resolvedBy: req.user!.id,
            respondedBy: req.user!.id,
            responseNote: resolved.resolutionNote || "Hidden by platform moderation",
          } as any);
        } else if (resolved.targetType === "collaborator") {
          db.updateArtistDNA(resolved.targetId, { openToCollaborations: false });
        }
      }

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "RESOLVE_MODERATION_REPORT",
        targetType: "moderation_report",
        targetId: resolved.id,
        result: "success",
        details: {
          status: resolved.status,
          targetType: resolved.targetType,
          hideTarget: Boolean(req.body?.hideTarget),
        },
      });

      return res.json({ success: true, report: resolved });
    }
  );

  apiRouter.put(
    "/admin/growth/config",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: AuthenticatedRequest, res: Response) => {
      const b = req.body || {};
      const config = db.updateGrowthEngineConfig(
        {
          ...(typeof b.freeMaxFans === "number" ? { freeMaxFans: Math.max(10, Math.round(b.freeMaxFans)) } : {}),
          ...(typeof b.freeMonthlySubmissions === "number"
            ? { freeMonthlySubmissions: Math.max(1, Math.round(b.freeMonthlySubmissions)) }
            : {}),
          ...(typeof b.requireCuratorVerification === "boolean"
            ? { requireCuratorVerification: b.requireCuratorVerification }
            : {}),
          ...(typeof b.autoPublishVerifiedOpportunities === "boolean"
            ? { autoPublishVerifiedOpportunities: b.autoPublishVerifiedOpportunities }
            : {}),
        },
        req.user!.id
      );

      db.createAdminAuditLog({
        adminUserId: req.user!.id,
        adminEmail: req.user!.email,
        adminName: req.user!.fullName || req.user!.email,
        adminRole: req.user!.systemRole || "admin",
        action: "UPDATE_GROWTH_CONFIG",
        targetType: "growth_engine",
        targetId: "growthEngineConfig",
        result: "success",
        details: config,
      });

      return res.json({ success: true, config });
    }
  );
}
