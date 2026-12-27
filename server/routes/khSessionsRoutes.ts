import type { Router, Request, Response, NextFunction } from "express";
import crypto from "node:crypto";
import { db } from "../db";
import { isReleaseCoverPubliclyEligible } from "../audio/campaignObjectStorage";
import {
  KH_SESSION_PRODUCTION_STAGES,
  KH_SESSION_STAGE_LABELS,
  getKhSessionsMediaCapabilities,
  isCharacterApprovedForPublicUse,
  sanitizeKhMediaUrl,
  slugifyKhSessionTitle,
  toPublicKhSessionEpisode,
  validateEpisodeForPublication,
} from "../domain/khSessionsService";
import { sanitizeMultilineText, sanitizePlainText } from "../domain/cultureEngine";
import { validateBoundedString } from "../security/guards";
import type {
  KhSessionAssetItem,
  KhSessionAssetKind,
  KhSessionProductionStage,
} from "../../src/types";

export interface KhSessionsRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceAccess: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceIdentity: (identity: "artist") => (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (roles?: string[]) => (req: any, res: Response, next: NextFunction) => void;
  isFullSystemAdmin: (role?: string) => boolean;
}

const VALID_STAGES = new Set<string>(KH_SESSION_PRODUCTION_STAGES);
const VALID_ASSET_KINDS = new Set<string>([
  "source_recording",
  "episode_video",
  "short_clip",
  "quote_graphic",
  "episode_cover",
  "social_cutdown",
  "captions_subtitles",
]);

function makeHistoryId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

export function registerKhSessionsRoutes(apiRouter: Router, deps: KhSessionsRouteDeps) {
  const { requireAuth, requireWorkspaceAccess, requireWorkspaceIdentity, requireAdmin, isFullSystemAdmin } = deps;

  // =========================================================================
  // PUBLIC KH SESSIONS ROUTES (PUBLISHED EPISODES ONLY — STRICTLY SANITIZED)
  // =========================================================================

  apiRouter.get("/public/culture/sessions", (_req: Request, res: Response) => {
    try {
      const published = db.getKhSessionEpisodes({ onlyPublished: true });
      const episodes = published
        .map((ep) => {
          const character = ep.artistCharacterId
            ? db.getKhSessionCharacterById(ep.artistCharacterId)
            : undefined;
          return toPublicKhSessionEpisode(ep, character);
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

      const host = db.getKhSessionsHostConfig();
      res.json({
        success: true,
        episodes,
        total: episodes.length,
        hostSummary: {
          characterName: host.characterName,
          roleLabel: host.roleLabel,
          approvalStatus: host.approvalStatus,
          approvedCharacterUrl:
            host.approvalStatus === "approved" && host.approvedCharacterUrl
              ? host.approvedCharacterUrl
              : undefined,
        },
      });
    } catch (err) {
      console.error("[KH Sessions Public List Error]", err);
      res.status(500).json({ error: "Failed to load KH Sessions episodes" });
    }
  });

  apiRouter.get("/public/culture/sessions/:slug", (req: Request, res: Response) => {
    const slug = decodeURIComponent(String(req.params.slug || "")).trim();
    const ep = db.getKhSessionEpisodeBySlug(slug, true);
    if (!ep) {
      return res.status(404).json({ error: "Published KH Sessions episode not found" });
    }
    const character = ep.artistCharacterId
      ? db.getKhSessionCharacterById(ep.artistCharacterId)
      : undefined;
    const publicEpisode = toPublicKhSessionEpisode(ep, character);
    if (!publicEpisode) {
      return res.status(404).json({ error: "Published KH Sessions episode not found" });
    }

    const dna = db.getArtistDNA(ep.workspaceId);
    const linkedArtist =
      dna && dna.publicEnabled && dna.publicSlug
        ? {
            stageName: dna.stageName || ep.artistName,
            slug: dna.publicSlug,
            location: dna.location || dna.originCity,
            genre: dna.primaryGenre || dna.genre,
            avatarUrl: dna.avatarUrl,
          }
        : null;

    const publicReleases = db
      .getReleases(ep.workspaceId)
      .filter((r: any) => r.publicEnabled && r.publicSlug && r.archived !== true)
      .slice(0, 6)
      .map((r: any) => ({
        id: r.id,
        title: r.title,
        releaseType: r.releaseType,
        releaseDate: r.releaseDate,
        slug: r.publicSlug,
        coverUrl:
          r.coverStatus === "approved" &&
          r.coverUrl &&
          (!r.coverUrl.startsWith("/uploads/covers/") || isReleaseCoverPubliclyEligible(r, db.getWorkspaceById(r.workspaceId)))
            ? r.coverUrl
            : undefined,
      }));

    res.json({
      success: true,
      episode: publicEpisode,
      linkedArtist,
      associatedReleases: publicReleases,
    });
  });

  // =========================================================================
  // ARTIST WORKSPACE KH CULTURE & SESSIONS PARTICIPATION ROUTES
  // =========================================================================

  apiRouter.get(
    "/workspaces/:workspaceId/culture/overview",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const allPosts = db.getCmsBlogPosts(false);
      const workspacePosts = allPosts
        .filter((p) => p.sourceWorkspaceId === workspaceId)
        .map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          pillarLabel: p.pillarLabel,
          editorialKind: p.editorialKind || (p.autoGeneratedFromRelease ? "release_announcement" : "artist_story"),
          editorialStage: p.editorialStage,
          announcementState: p.announcementState,
          status: p.status,
          editorialSelected: Boolean(p.editorialSelected),
          publishedAt: p.publishedAt,
          sourceReleaseId: p.sourceReleaseId,
          releaseSlug: p.releaseSlug,
          artistSlug: p.artistSlug,
          updatedAt: p.updatedAt,
        }));

      const episodes = db.getKhSessionEpisodes({ workspaceId }).map((ep) => ({
        id: ep.id,
        slug: ep.slug,
        episodeNumber: ep.episodeNumber,
        title: ep.title,
        subtitle: ep.subtitle,
        description: ep.description,
        productionStage: ep.productionStage,
        stageLabel: KH_SESSION_STAGE_LABELS[ep.productionStage] || ep.productionStage,
        status: ep.status,
        invitationResponse: ep.invitationResponse,
        invitationNote: ep.invitationNote,
        scheduledFor: ep.scheduledFor,
        interviewQuestions: ep.interviewQuestions || [],
        transcriptNotes: ep.artistReviewStatus !== "not_requested" || ep.status === "published" ? ep.transcriptNotes : undefined,
        transcriptApprovedByArtist: Boolean(ep.transcriptApprovedByArtist),
        artistReviewStatus: ep.artistReviewStatus,
        artistReviewNotes: ep.artistReviewNotes,
        artistCharacterId: ep.artistCharacterId,
        coverImageUrl: ep.coverApproved ? ep.coverImageUrl : undefined,
        publishedVideoUrl: ep.status === "published" ? ep.publishedVideoUrl : undefined,
        publishedAt: ep.publishedAt,
        updatedAt: ep.updatedAt,
      }));

      const characters = db.getKhSessionCharacters({ workspaceId });

      res.json({
        success: true,
        stories: workspacePosts,
        episodes,
        characters,
        capabilities: getKhSessionsMediaCapabilities(),
      });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/culture/sessions/:episodeId/respond",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const ep = db.getKhSessionEpisodeById(req.params.episodeId);
      if (!ep || ep.workspaceId !== workspaceId) {
        return res.status(404).json({ error: "KH Sessions episode not found" });
      }
      const decision = String(req.body?.decision || "").toLowerCase();
      if (decision !== "accept" && decision !== "decline") {
        return res.status(400).json({ error: "Decision must be 'accept' or 'decline'." });
      }
      const note = sanitizePlainText(req.body?.note || "", 400);
      const nextStage: KhSessionProductionStage = decision === "accept" ? "confirmed" : "declined";
      const nowIso = new Date().toISOString();

      const updated = db.updateKhSessionEpisode(ep.id, {
        invitationResponse: decision === "accept" ? "accepted" : "declined",
        invitationRespondedAt: nowIso,
        invitationNote: note || ep.invitationNote,
        productionStage: nextStage,
        stageHistory: [
          {
            id: makeHistoryId("sh"),
            fromStage: ep.productionStage,
            toStage: nextStage,
            actorRole: "artist" as const,
            actorName: req.user.fullName || req.user.email,
            note: note || `Artist ${decision}ed the interview invitation.`,
            at: nowIso,
          },
          ...(ep.stageHistory || []),
        ].slice(0, 40),
      });

      res.json({ success: true, episode: updated });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/culture/sessions/:episodeId/review",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const ep = db.getKhSessionEpisodeById(req.params.episodeId);
      if (!ep || ep.workspaceId !== workspaceId) {
        return res.status(404).json({ error: "KH Sessions episode not found" });
      }
      const decision = String(req.body?.decision || "").toLowerCase();
      if (decision !== "approve" && decision !== "request_revision") {
        return res.status(400).json({ error: "Decision must be 'approve' or 'request_revision'." });
      }
      const notes = sanitizePlainText(req.body?.notes || "", 1000);
      const approveTranscript = Boolean(req.body?.approveTranscript);
      const nowIso = new Date().toISOString();

      const updated = db.updateKhSessionEpisode(ep.id, {
        artistReviewStatus: decision === "approve" ? "approved" : "revision_requested",
        artistReviewNotes: notes || undefined,
        ...(approveTranscript && decision === "approve"
          ? { transcriptApprovedByArtist: true, transcriptApprovedAt: nowIso }
          : {}),
        stageHistory: [
          {
            id: makeHistoryId("sh"),
            fromStage: ep.productionStage,
            toStage: ep.productionStage,
            actorRole: "artist" as const,
            actorName: req.user.fullName || req.user.email,
            note:
              decision === "approve"
                ? notes || "Artist approved episode review materials."
                : notes || "Artist requested revisions.",
            at: nowIso,
          },
          ...(ep.stageHistory || []),
        ].slice(0, 40),
      });

      res.json({ success: true, episode: updated });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/culture/characters",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const body = req.body || {};
      const labelCheck = validateBoundedString(body.characterLabel || "KH Sessions Artist Character", "characterLabel", {
        required: true,
        minLength: 2,
        maxLength: 100,
      });
      if (labelCheck.ok === false) {
        return res.status(400).json({ error: labelCheck.error });
      }

      const rawRefs = Array.isArray(body.referenceImageUrls) ? body.referenceImageUrls : [];
      const cleanRefs: string[] = [];
      for (const rawUrl of rawRefs.slice(0, 8)) {
        const check = sanitizeKhMediaUrl(rawUrl, { allowDataImage: true });
        if (!check.ok) return res.status(400).json({ error: check.error || "Invalid reference image URL" });
        if (check.url) cleanRefs.push(check.url);
      }
      if (cleanRefs.length === 0) {
        return res.status(400).json({ error: "At least one reference image URL is required." });
      }

      const dna = db.getArtistDNA(workspaceId);
      const ws = db.getWorkspaceById(workspaceId);
      const nowIso = new Date().toISOString();

      // Uploading a photo NEVER grants public-use likeness permission.
      const character = db.createKhSessionCharacter({
        workspaceId,
        artistName: sanitizePlainText(dna?.stageName || ws?.name || "Artist", 100),
        artistSlug: dna?.publicEnabled && dna?.publicSlug ? dna.publicSlug : undefined,
        characterLabel: sanitizePlainText(labelCheck.value, 100),
        status: "reference_submitted",
        referenceImageUrls: cleanRefs,
        referenceNotes: sanitizePlainText(body.referenceNotes || "", 600) || undefined,
        likenessPermissionGranted: false,
        history: [
          {
            id: makeHistoryId("ch"),
            action: "reference_submitted",
            actorRole: "artist",
            actorName: req.user.fullName || req.user.email,
            note: "Reference imagery submitted for character concept creation. Public likeness permission is NOT granted by upload.",
            at: nowIso,
          },
        ],
      });

      res.status(201).json({ success: true, character });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/culture/characters/:characterId/decision",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const workspaceId = req.params.workspaceId;
      const rec = db.getKhSessionCharacterById(req.params.characterId);
      if (!rec || rec.workspaceId !== workspaceId) {
        return res.status(404).json({ error: "Character record not found" });
      }
      const decision = String(req.body?.decision || "").toLowerCase();
      const note = sanitizePlainText(req.body?.note || "", 600);
      const nowIso = new Date().toISOString();

      if (decision === "approve") {
        if (req.body?.likenessPermissionGranted !== true) {
          return res.status(400).json({
            error: "Explicit likeness permission confirmation is required to approve a character for public episodes.",
          });
        }
        if (!rec.conceptImageUrl && !rec.approvedCharacterUrl) {
          return res.status(400).json({
            error: "A proposed character concept must exist before final approval.",
          });
        }
        const scope =
          sanitizePlainText(req.body?.likenessPermissionScope || "KH Sessions episode and associated promotional cutdowns", 200);
        const updated = db.updateKhSessionCharacter(rec.id, {
          status: "approved",
          approvedCharacterUrl: rec.conceptImageUrl || rec.approvedCharacterUrl,
          likenessPermissionGranted: true,
          likenessPermissionScope: scope,
          likenessPermissionGrantedAt: nowIso,
          likenessPermissionGrantedBy: req.user.id,
          likenessRevokedAt: undefined,
          revisionNotes: undefined,
          history: [
            {
              id: makeHistoryId("ch"),
              action: "artist_approved_with_likeness_consent",
              actorRole: "artist" as const,
              actorName: req.user.fullName || req.user.email,
              note: note || `Approved character with explicit likeness scope: ${scope}`,
              at: nowIso,
            },
            ...(rec.history || []),
          ].slice(0, 40),
        });
        return res.json({ success: true, character: updated });
      }

      if (decision === "request_revision") {
        const updated = db.updateKhSessionCharacter(rec.id, {
          status: "revision_requested",
          likenessPermissionGranted: false,
          revisionNotes: note || "Artist requested character revisions.",
          history: [
            {
              id: makeHistoryId("ch"),
              action: "artist_requested_revision",
              actorRole: "artist" as const,
              actorName: req.user.fullName || req.user.email,
              note: note || "Requested changes to character concept.",
              at: nowIso,
            },
            ...(rec.history || []),
          ].slice(0, 40),
        });
        return res.json({ success: true, character: updated });
      }

      if (decision === "revoke") {
        const updated = db.updateKhSessionCharacter(rec.id, {
          status: "rejected",
          likenessPermissionGranted: false,
          likenessRevokedAt: nowIso,
          history: [
            {
              id: makeHistoryId("ch"),
              action: "artist_revoked_likeness_permission",
              actorRole: "artist" as const,
              actorName: req.user.fullName || req.user.email,
              note: note || "Artist revoked likeness usage permission.",
              at: nowIso,
            },
            ...(rec.history || []),
          ].slice(0, 40),
        });
        return res.json({ success: true, character: updated });
      }

      return res.status(400).json({ error: "Decision must be 'approve', 'request_revision', or 'revoke'." });
    }
  );

  // =========================================================================
  // ADMIN KH SESSIONS OPERATIONS (FULL ADMIN MUTATIONS, SUPPORT READ-ONLY)
  // =========================================================================

  apiRouter.get(
    "/admin/culture/sessions/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      res.json({
        success: true,
        hostConfig: db.getKhSessionsHostConfig(),
        episodes: db.getKhSessionEpisodes(),
        characters: db.getKhSessionCharacters(),
        stages: KH_SESSION_PRODUCTION_STAGES.map((id) => ({ id, label: KH_SESSION_STAGE_LABELS[id] })),
        capabilities: getKhSessionsMediaCapabilities(),
      });
    }
  );

  apiRouter.put(
    "/admin/culture/sessions/host",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator permissions required." });
      }
      const body = req.body || {};
      const patch: Record<string, any> = {};

      if (body.characterName !== undefined) patch.characterName = sanitizePlainText(body.characterName, 100);
      if (body.roleLabel !== undefined) patch.roleLabel = sanitizePlainText(body.roleLabel, 100);
      if (body.visualStyleNotes !== undefined) patch.visualStyleNotes = sanitizeMultilineText(body.visualStyleNotes, 1000);
      if (body.wardrobeNotes !== undefined) patch.wardrobeNotes = sanitizeMultilineText(body.wardrobeNotes, 600);
      if (Array.isArray(body.poses)) patch.poses = body.poses.map((p: unknown) => sanitizePlainText(p, 80)).filter(Boolean).slice(0, 12);
      if (Array.isArray(body.expressions)) patch.expressions = body.expressions.map((p: unknown) => sanitizePlainText(p, 80)).filter(Boolean).slice(0, 12);

      if (body.referenceImageUrl !== undefined) {
        const refCheck = sanitizeKhMediaUrl(body.referenceImageUrl, { allowDataImage: true });
        if (!refCheck.ok) return res.status(400).json({ error: refCheck.error });
        patch.referenceImageUrl = refCheck.url || undefined;
        if (refCheck.url && !body.approvalStatus) patch.approvalStatus = "reference_submitted";
      }

      if (body.approvedCharacterUrl !== undefined) {
        const appCheck = sanitizeKhMediaUrl(body.approvedCharacterUrl, { allowDataImage: true });
        if (!appCheck.ok) return res.status(400).json({ error: appCheck.error });
        patch.approvedCharacterUrl = appCheck.url || undefined;
      }

      if (body.approvalStatus === "approved") {
        const current = db.getKhSessionsHostConfig();
        const hasRef = Boolean(patch.referenceImageUrl || current.referenceImageUrl);
        const hasApprovedAsset = Boolean(patch.approvedCharacterUrl || current.approvedCharacterUrl);
        if (!hasRef || !hasApprovedAsset) {
          return res.status(400).json({
            error: "Cannot mark founder host character approved without an explicitly supplied reference image and approved character asset.",
          });
        }
        if (!req.body?.explicitApprovalNote) {
          return res.status(400).json({ error: "Provide an explicitApprovalNote confirming founder likeness approval." });
        }
        patch.approvalStatus = "approved";
        patch.explicitApprovalNote = sanitizePlainText(body.explicitApprovalNote, 300);
        patch.approvedBy = req.user.id;
        patch.approvedAt = new Date().toISOString();
      } else if (body.approvalStatus === "pending_reference" || body.approvalStatus === "reference_submitted") {
        patch.approvalStatus = body.approvalStatus;
      }

      const hostConfig = db.updateKhSessionsHostConfig(patch);
      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "KH_SESSIONS_HOST_CONFIG_UPDATED",
        targetType: "kh_sessions_host",
        targetId: "global",
        targetName: hostConfig.characterName,
        details: { approvalStatus: hostConfig.approvalStatus },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, hostConfig });
    }
  );

  apiRouter.post(
    "/admin/culture/sessions/episodes",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator permissions required." });
      }
      const body = req.body || {};
      const titleCheck = validateBoundedString(body.title, "title", { required: true, minLength: 3, maxLength: 160 });
      if (titleCheck.ok === false) return res.status(400).json({ error: titleCheck.error });

      const workspaceId = String(body.workspaceId || "").trim();
      const ws = db.getWorkspaceById(workspaceId);
      if (!ws || ws.identityType !== "artist") {
        return res.status(400).json({ error: "Valid artist workspaceId is required." });
      }
      const dna = db.getArtistDNA(workspaceId);
      const rawSlug = body.slug ? slugifyKhSessionTitle(body.slug) : slugifyKhSessionTitle(titleCheck.value);
      let finalSlug = rawSlug;
      if (db.getKhSessionEpisodeBySlug(finalSlug, false)) {
        finalSlug = `${rawSlug}-${crypto.randomUUID().slice(0, 4)}`;
      }

      let releaseSlug: string | undefined;
      let releaseId: string | undefined;
      if (typeof body.releaseId === "string" && body.releaseId.trim()) {
        const rel = db.getReleases(workspaceId).find((r: any) => r.id === body.releaseId.trim());
        if (rel) {
          releaseId = rel.id;
          releaseSlug = (rel as any).publicEnabled ? (rel as any).publicSlug : undefined;
        }
      }

      const nowIso = new Date().toISOString();
      const episode = db.createKhSessionEpisode({
        slug: finalSlug,
        episodeNumber: Number.isFinite(Number(body.episodeNumber)) ? Number(body.episodeNumber) : undefined,
        title: sanitizePlainText(titleCheck.value, 160),
        subtitle: body.subtitle ? sanitizePlainText(body.subtitle, 220) : undefined,
        description: sanitizeMultilineText(body.description || "", 2000),
        workspaceId,
        artistName: sanitizePlainText(body.artistName || dna?.stageName || ws.name, 100),
        artistSlug: dna?.publicEnabled && dna?.publicSlug ? dna.publicSlug : undefined,
        releaseId,
        releaseSlug,
        productionStage: "invited",
        status: "draft",
        featured: Boolean(body.featured),
        invitationSentAt: nowIso,
        invitationNote: body.invitationNote ? sanitizePlainText(body.invitationNote, 400) : undefined,
        scheduledFor: typeof body.scheduledFor === "string" && body.scheduledFor ? body.scheduledFor : undefined,
        sourceRecordingStatus: "none",
        interviewQuestions: Array.isArray(body.interviewQuestions)
          ? body.interviewQuestions.map((q: unknown) => sanitizePlainText(q, 240)).filter(Boolean).slice(0, 20)
          : [],
        artistReviewStatus: "not_requested",
        usesHostCharacter: body.usesHostCharacter !== false,
        artistCharacterId: typeof body.artistCharacterId === "string" && body.artistCharacterId ? body.artistCharacterId : undefined,
        assets: [],
        stageHistory: [
          {
            id: makeHistoryId("sh"),
            toStage: "invited",
            actorRole: "admin",
            actorName: req.user.fullName || req.user.email,
            note: "Episode created and guest artist invited.",
            at: nowIso,
          },
        ],
        createdBy: req.user.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "KH_SESSION_EPISODE_CREATED",
        targetType: "kh_session_episode",
        targetId: episode.id,
        targetName: episode.title,
        details: { workspaceId, slug: episode.slug },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, episode });
    }
  );

  apiRouter.put(
    "/admin/culture/sessions/episodes/:episodeId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator permissions required." });
      }
      const ep = db.getKhSessionEpisodeById(req.params.episodeId);
      if (!ep) return res.status(404).json({ error: "Episode not found" });
      const body = req.body || {};
      const patch: Record<string, any> = { updatedBy: req.user.id };

      if (body.title !== undefined) patch.title = sanitizePlainText(body.title, 160);
      if (body.subtitle !== undefined) patch.subtitle = sanitizePlainText(body.subtitle, 220);
      if (body.description !== undefined) patch.description = sanitizeMultilineText(body.description, 2000);
      if (body.durationLabel !== undefined) patch.durationLabel = sanitizePlainText(body.durationLabel, 40);
      if (typeof body.featured === "boolean") patch.featured = body.featured;
      if (typeof body.usesHostCharacter === "boolean") patch.usesHostCharacter = body.usesHostCharacter;
      if (body.scheduledFor !== undefined) patch.scheduledFor = body.scheduledFor || undefined;
      if (body.recordingDate !== undefined) patch.recordingDate = body.recordingDate || undefined;
      if (body.transcriptNotes !== undefined) patch.transcriptNotes = sanitizeMultilineText(body.transcriptNotes, 8000);
      if (Array.isArray(body.interviewQuestions)) {
        patch.interviewQuestions = body.interviewQuestions
          .map((q: unknown) => sanitizePlainText(q, 240))
          .filter(Boolean)
          .slice(0, 20);
      }
      if (["none", "uploaded_private", "verified"].includes(body.sourceRecordingStatus)) {
        patch.sourceRecordingStatus = body.sourceRecordingStatus;
      }
      if (body.artistCharacterId !== undefined) {
        if (!body.artistCharacterId) {
          patch.artistCharacterId = undefined;
        } else {
          const charRec = db.getKhSessionCharacterById(body.artistCharacterId);
          if (!charRec || charRec.workspaceId !== ep.workspaceId) {
            return res.status(400).json({ error: "Character does not belong to this episode's artist workspace." });
          }
          patch.artistCharacterId = charRec.id;
        }
      }
      if (body.coverImageUrl !== undefined) {
        const cov = sanitizeKhMediaUrl(body.coverImageUrl, { allowDataImage: true });
        if (!cov.ok) return res.status(400).json({ error: cov.error });
        patch.coverImageUrl = cov.url || undefined;
      }
      if (typeof body.coverApproved === "boolean") patch.coverApproved = body.coverApproved;
      if (body.publishedVideoUrl !== undefined) {
        const vid = sanitizeKhMediaUrl(body.publishedVideoUrl);
        if (!vid.ok) return res.status(400).json({ error: vid.error });
        patch.publishedVideoUrl = vid.url || undefined;
      }
      if (body.captionsUrl !== undefined) {
        const cap = sanitizeKhMediaUrl(body.captionsUrl);
        if (!cap.ok) return res.status(400).json({ error: cap.error });
        patch.captionsUrl = cap.url || undefined;
      }

      const updated = db.updateKhSessionEpisode(ep.id, patch);
      res.json({ success: true, episode: updated });
    }
  );

  apiRouter.post(
    "/admin/culture/sessions/episodes/:episodeId/stage",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator permissions required." });
      }
      const ep = db.getKhSessionEpisodeById(req.params.episodeId);
      if (!ep) return res.status(404).json({ error: "Episode not found" });
      const nextStage = String(req.body?.stage || "") as KhSessionProductionStage;
      if (!VALID_STAGES.has(nextStage)) {
        return res.status(400).json({ error: "Invalid production stage." });
      }
      const note = sanitizePlainText(req.body?.note || "", 400);
      const nowIso = new Date().toISOString();

      if (nextStage === "published") {
        const character = ep.artistCharacterId
          ? db.getKhSessionCharacterById(ep.artistCharacterId)
          : undefined;
        const hostConfig = db.getKhSessionsHostConfig();
        const gate = validateEpisodeForPublication({
          episode: ep,
          character,
          hostConfig,
        });
        if (!gate.ok) {
          return res.status(422).json({
            error: "Episode failed publication checks.",
            code: "SESSION_PUBLICATION_BLOCKED",
            blockers: gate.blockers,
          });
        }

        if (character && isCharacterApprovedForPublicUse(character) && character.status === "approved") {
          db.updateKhSessionCharacter(character.id, {
            status: "published_usage",
            history: [
              {
                id: makeHistoryId("ch"),
                action: "used_in_published_episode",
                actorRole: "admin" as const,
                actorName: req.user.fullName || req.user.email,
                note: `Character approved for published episode "${ep.title}".`,
                at: nowIso,
              },
              ...(character.history || []),
            ].slice(0, 40),
          });
        }
      }

      const nextStatus: "draft" | "published" | "archived" =
        nextStage === "published" ? "published" : nextStage === "archived" ? "archived" : "draft";

      const updated = db.updateKhSessionEpisode(ep.id, {
        productionStage: nextStage,
        status: nextStatus,
        ...(nextStage === "artist_review" ? { artistReviewStatus: "pending" } : {}),
        ...(nextStage === "published"
          ? {
              publishedAt: ep.publishedAt || nowIso,
              editorialApprovedBy: req.user.id,
              editorialApprovedAt: nowIso,
            }
          : {}),
        stageHistory: [
          {
            id: makeHistoryId("sh"),
            fromStage: ep.productionStage,
            toStage: nextStage,
            actorRole: "admin" as const,
            actorName: req.user.fullName || req.user.email,
            note: note || `Moved to ${KH_SESSION_STAGE_LABELS[nextStage]}.`,
            at: nowIso,
          },
          ...(ep.stageHistory || []),
        ].slice(0, 40),
        updatedBy: req.user.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "KH_SESSION_STAGE_CHANGED",
        targetType: "kh_session_episode",
        targetId: ep.id,
        targetName: ep.title,
        details: { fromStage: ep.productionStage, toStage: nextStage },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, episode: updated });
    }
  );

  apiRouter.post(
    "/admin/culture/sessions/episodes/:episodeId/assets",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator permissions required." });
      }
      const ep = db.getKhSessionEpisodeById(req.params.episodeId);
      if (!ep) return res.status(404).json({ error: "Episode not found" });
      const body = req.body || {};
      const kind = String(body.kind || "") as KhSessionAssetKind;
      if (!VALID_ASSET_KINDS.has(kind)) {
        return res.status(400).json({ error: "Invalid session asset kind." });
      }
      const title = sanitizePlainText(body.title || kind.replace(/_/g, " "), 120);
      const urlCheck = sanitizeKhMediaUrl(body.url, {
        allowDataImage: kind === "episode_cover" || kind === "quote_graphic",
      });
      if (!urlCheck.ok || !urlCheck.url) {
        return res.status(400).json({ error: urlCheck.error || "Valid media URL required." });
      }

      // Source recordings are ALWAYS strictly private.
      const isSourceRecording = kind === "source_recording";
      const visibility: "private" | "public" = isSourceRecording
        ? "private"
        : body.visibility === "public"
        ? "public"
        : "private";
      const approvedForPublic = isSourceRecording ? false : visibility === "public" && Boolean(body.approvedForPublic);

      const asset: KhSessionAssetItem = {
        id: makeHistoryId("ksa"),
        kind,
        title,
        url: urlCheck.url,
        mimeType: body.mimeType ? sanitizePlainText(body.mimeType, 80) : undefined,
        durationSec: Number.isFinite(Number(body.durationSec)) ? Number(body.durationSec) : undefined,
        aspectRatio: body.aspectRatio ? sanitizePlainText(body.aspectRatio, 20) : undefined,
        language: body.language ? sanitizePlainText(body.language, 20) : undefined,
        visibility,
        approvedForPublic,
        notes: body.notes ? sanitizePlainText(body.notes, 300) : undefined,
        uploadedBy: req.user.id,
        createdAt: new Date().toISOString(),
      };

      const patch: Record<string, any> = {
        assets: [asset, ...(ep.assets || [])].slice(0, 60),
        updatedBy: req.user.id,
      };
      if (isSourceRecording && ep.sourceRecordingStatus === "none") {
        patch.sourceRecordingStatus = "uploaded_private";
      }
      if (kind === "episode_cover" && approvedForPublic) {
        patch.coverImageUrl = asset.url;
        patch.coverApproved = true;
      }
      if (kind === "episode_video" && approvedForPublic) {
        patch.publishedVideoUrl = asset.url;
      }
      if (kind === "captions_subtitles" && approvedForPublic) {
        patch.captionsUrl = asset.url;
      }

      const updated = db.updateKhSessionEpisode(ep.id, patch);
      res.status(201).json({ success: true, asset, episode: updated });
    }
  );

  apiRouter.post(
    "/admin/culture/sessions/characters/:characterId/concept",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator permissions required." });
      }
      const rec = db.getKhSessionCharacterById(req.params.characterId);
      if (!rec) return res.status(404).json({ error: "Character record not found" });

      const urlCheck = sanitizeKhMediaUrl(req.body?.conceptImageUrl, { allowDataImage: true });
      if (!urlCheck.ok || !urlCheck.url) {
        return res.status(400).json({ error: urlCheck.error || "Valid conceptImageUrl required." });
      }

      const nowIso = new Date().toISOString();
      // Uploading a generated concept moves to awaiting_approval; NEVER grants likeness permission!
      const updated = db.updateKhSessionCharacter(rec.id, {
        conceptImageUrl: urlCheck.url,
        styleNotes: req.body?.styleNotes ? sanitizePlainText(req.body.styleNotes, 400) : rec.styleNotes,
        status: "awaiting_approval",
        likenessPermissionGranted: false,
        history: [
          {
            id: makeHistoryId("ch"),
            action: "concept_uploaded_awaiting_artist_approval",
            actorRole: "admin" as const,
            actorName: req.user.fullName || req.user.email,
            note: sanitizePlainText(req.body?.note || "Character concept uploaded for artist approval.", 300),
            at: nowIso,
          },
          ...(rec.history || []),
        ].slice(0, 40),
      });

      res.json({ success: true, character: updated });
    }
  );

  apiRouter.post(
    "/admin/culture/sessions/characters/:characterId/revoke",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!isFullSystemAdmin(req.user?.systemRole)) {
        return res.status(403).json({ error: "Full administrator permissions required." });
      }
      const rec = db.getKhSessionCharacterById(req.params.characterId);
      if (!rec) return res.status(404).json({ error: "Character record not found" });
      const nowIso = new Date().toISOString();
      const updated = db.updateKhSessionCharacter(rec.id, {
        status: "rejected",
        likenessPermissionGranted: false,
        likenessRevokedAt: nowIso,
        history: [
          {
            id: makeHistoryId("ch"),
            action: "admin_revoked_likeness_permission",
            actorRole: "admin" as const,
            actorName: req.user.fullName || req.user.email,
            note: sanitizePlainText(req.body?.note || "Likeness usage revoked by admin.", 300),
            at: nowIso,
          },
          ...(rec.history || []),
        ].slice(0, 40),
      });
      res.json({ success: true, character: updated });
    }
  );
}
