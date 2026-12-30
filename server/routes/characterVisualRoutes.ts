import type { Response, Router } from "express";
import { db } from "../db";
import { isFullSystemAdmin } from "../security/guards";
import {
  decodeCoverDataUri,
  inspectCoverImageBuffer,
} from "../audio/imageInspector";
import {
  readPrivateArtworkBufferDurable,
  storePrivateArtworkBufferDurable,
} from "../audio/artworkStudioStorage";
import {
  CHARACTER_REPRESENTATION_TYPES,
  CHARACTER_TURNAROUND_VIEWS,
  CHARACTER_VISUAL_STYLES,
  STANDARD_TURNAROUND_VIEW_KEYS,
  VALID_REPRESENTATION_TYPES,
  VALID_TURNAROUND_VIEWS,
  VALID_VERSION_KINDS,
  VALID_VISUAL_STYLES,
  appendCharacterHistory,
  buildCharacterProfileDTOForAdmin,
  buildCharacterProfileDTOForArtist,
  buildViewProvenance,
  compileCharacterProductionPrompt,
  createCharacterApprovalRecord,
  doesRepresentationRequireLikenessConsent,
  ensureCharacterWorkDeskJob,
  getActiveCharacterImageProvider,
  isLikenessConsentValid,
  listCharacterImageProviders,
  publishApprovedCharacterToLibrary,
  sanitizeVisualAttributes,
} from "../domain/characterVisualEngine";
import type {
  CharacterRepresentationType,
  CharacterTurnaroundViewKey,
  CharacterVersionKind,
  CharacterVisualStyle,
} from "../../src/types";

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw || "").trim().slice(0, maxLen);
}

function cleanViews(raw: unknown): CharacterTurnaroundViewKey[] {
  if (!Array.isArray(raw) || raw.length === 0) return [...STANDARD_TURNAROUND_VIEW_KEYS];
  const valid = raw
    .map((v) => String(v || "").trim() as CharacterTurnaroundViewKey)
    .filter((v) => VALID_TURNAROUND_VIEWS.has(v));
  return valid.length > 0 ? Array.from(new Set(valid)) : [...STANDARD_TURNAROUND_VIEW_KEYS];
}

function cleanUseCases(raw: unknown) {
  const allowed = new Set([
    "music_video_storyboard",
    "lyric_visualisation",
    "animated_biography",
    "promotional_storytelling",
    "social_animation_concept",
    "kh_sessions_interview",
    "artist_mascot",
  ]);
  if (!Array.isArray(raw)) return ["promotional_storytelling" as const];
  const out = Array.from(
    new Set(raw.map((x) => String(x || "").trim()).filter((x) => allowed.has(x)))
  ) as Array<
    | "music_video_storyboard"
    | "lyric_visualisation"
    | "animated_biography"
    | "promotional_storytelling"
    | "social_animation_concept"
    | "kh_sessions_interview"
    | "artist_mascot"
  >;
  return out.length > 0 ? out : ["promotional_storytelling" as const];
}

function inferExtFromMime(mimeType: string): ".png" | ".jpg" | ".webp" {
  if (mimeType === "image/jpeg") return ".jpg";
  if (mimeType === "image/webp") return ".webp";
  return ".png";
}

export interface CharacterVisualRouteDeps {
  requireAuth: any;
  requireAdmin: any;
  requireWorkspaceAccess: any;
  requireWorkspaceIdentity: any;
  aiRateLimit?: any;
  canEditWorkspaceContent: (user: any, workspaceId: string) => boolean;
}

export function registerCharacterVisualRoutes(
  apiRouter: Router,
  deps: CharacterVisualRouteDeps
): void {
  const {
    requireAuth,
    requireAdmin,
    requireWorkspaceAccess,
    requireWorkspaceIdentity,
    aiRateLimit,
  } = deps;

  const ensureFullAdmin = (req: any, res: Response): boolean => {
    if (!isFullSystemAdmin(req.user?.systemRole)) {
      res.status(403).json({
        error: "Full administrator access is required for Character Studio operations.",
        code: "FULL_ADMIN_REQUIRED",
      });
      return false;
    }
    return true;
  };

  // =========================================================================
  // ADMIN HQ — CHARACTER & VISUAL INTELLIGENCE
  // =========================================================================

  apiRouter.get(
    "/admin/character-intelligence/meta",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      res.json({
        success: true,
        views: CHARACTER_TURNAROUND_VIEWS,
        styles: CHARACTER_VISUAL_STYLES,
        representationTypes: CHARACTER_REPRESENTATION_TYPES,
        providers: listCharacterImageProviders(),
      });
    }
  );

  apiRouter.get(
    "/admin/character-intelligence/characters",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const workspaceId = cleanText(req.query?.workspaceId, 80) || undefined;
      const profiles = db
        .getCharacterProfiles(workspaceId)
        .map(buildCharacterProfileDTOForAdmin);
      res.json({ success: true, characters: profiles });
    }
  );

  apiRouter.post(
    "/admin/character-intelligence/characters",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const workspaceId = cleanText(req.body?.workspaceId, 80);
      const workspace = workspaceId ? db.getWorkspaceById(workspaceId) : undefined;
      if (!workspace) {
        return res.status(404).json({ error: "Select a valid artist workspace." });
      }
      const characterName = cleanText(req.body?.characterName, 140);
      if (characterName.length < 2) {
        return res.status(400).json({ error: "Character name is required." });
      }
      const representationType = cleanText(
        req.body?.representationType || "approved_stylized_representation",
        60
      ) as CharacterRepresentationType;
      if (!VALID_REPRESENTATION_TYPES.has(representationType)) {
        return res.status(400).json({ error: "Select a valid representation type." });
      }
      const visualStyle = cleanText(req.body?.visualStyle || "illustrated", 40) as CharacterVisualStyle;
      if (!VALID_VISUAL_STYLES.has(visualStyle)) {
        return res.status(400).json({ error: "Select a valid visual style." });
      }

      const likenessConsentRequired = doesRepresentationRequireLikenessConsent(representationType);
      const likenessConsentGranted =
        !likenessConsentRequired || req.body?.likenessConsentGranted === true;

      // Optional validated source reference image upload
      let storedSource: {
        storageKey: string;
        mimeType: string;
        width: number;
        height: number;
        sizeBytes: number;
        sha256: string;
      } | null = null;
      if (req.body?.referenceImageDataUri) {
        const decoded = decodeCoverDataUri(String(req.body.referenceImageDataUri));
        if (!decoded.ok) {
          return res.status(400).json({
            error: (decoded as { ok: false; error: string }).error,
            code: "INVALID_REFERENCE_UPLOAD",
          });
        }
        const inspected = inspectCoverImageBuffer(decoded.buffer, {
          declaredMime: decoded.declaredMime,
          maxBytes: 10 * 1024 * 1024,
        });
        if (!inspected.ok || !inspected.ext || !inspected.mimeType || !inspected.width || !inspected.height) {
          return res.status(400).json({
            error:
              inspected.technicalErrors[0] ||
              "Reference image must be a valid PNG, JPEG, or WebP (minimum 200×200px, max 10 MB).",
            code: "INVALID_REFERENCE_UPLOAD",
          });
        }
        const stored = await storePrivateArtworkBufferDurable({
          workspaceId: workspace.id,
          projectId: `charref_${Date.now().toString(36)}`,
          kind: "ref",
          ext: inspected.ext,
          buffer: decoded.buffer,
          contentType: inspected.mimeType,
        });
        storedSource = {
          storageKey: stored.storageKey,
          mimeType: inspected.mimeType,
          width: inspected.width,
          height: inspected.height,
          sizeBytes: stored.sizeBytes,
          sha256: inspected.sha256 || stored.sha256,
        };
      }

      const now = new Date().toISOString();
      const dna = db.getArtistDNA(workspace.id);
      const actorName = req.user.name || req.user.email || "Creative Dept";
      const uncertainDetails = Array.isArray(req.body?.uncertainDetails)
        ? req.body.uncertainDetails.map((d: any) => cleanText(d, 200)).filter(Boolean).slice(0, 15)
        : ["Side profile geometry, back of head, and unseen rear clothing details require human review."];

      const character = db.createCharacterProfile({
        workspaceId: workspace.id,
        artistName: dna?.stageName || workspace.name,
        characterName,
        representationType,
        visualStyle,
        description: cleanText(req.body?.description, 1500),
        storytellingUseCases: cleanUseCases(req.body?.storytellingUseCases),
        attributes: sanitizeVisualAttributes(req.body?.attributes),
        uncertainDetails,
        likenessConsentRequired,
        likenessConsentGranted,
        likenessConsentScope: cleanText(req.body?.likenessConsentScope, 300) || undefined,
        likenessConsentGrantedAt: likenessConsentGranted && likenessConsentRequired ? now : undefined,
        likenessConsentGrantedBy: likenessConsentGranted && likenessConsentRequired ? actorName : undefined,
        masterLockEnabled: true,
        linkedKhSessionCharacterId: cleanText(req.body?.linkedKhSessionCharacterId, 80) || undefined,
        linkedReleaseContext: cleanText(req.body?.linkedReleaseContext, 180) || undefined,
        status: storedSource ? "analysis" : "intake",
        createdByUserId: req.user.id,
        createdByName: actorName,
        history: [
          {
            id: `chh_${Date.now().toString(36)}`,
            action: "character_created",
            actorRole: "admin",
            actorUserId: req.user.id,
            actorName,
            note: storedSource
              ? "Character profile created with validated source reference image."
              : "Character profile created in intake.",
            at: now,
          },
        ],
      });

      // Sync to existing Work Desk production jobs
      ensureCharacterWorkDeskJob({ character, actorUserId: req.user.id, actorName });

      if (storedSource) {
        db.createCharacterVersion({
          characterId: character.id,
          workspaceId: workspace.id,
          versionNumber: 1,
          label: "Approved Source Reference",
          kind: "reference_source",
          isMasterCandidate: false,
          isApprovedMaster: false,
          isMasterReplacementRequest: false,
          isRenderedVideo: false,
          viewsIncluded: ["front_head"],
          viewProvenance: buildViewProvenance(["front_head"], false),
          whiteBackgroundGrid: false,
          visualStyle,
          artistVisibleNotes: "Uploaded source reference image.",
          mimeType: storedSource.mimeType,
          width: storedSource.width,
          height: storedSource.height,
          sizeBytes: storedSource.sizeBytes,
          sha256: storedSource.sha256,
          storageKey: storedSource.storageKey,
          hasMediaAsset: true,
          generationStatus: "uploaded",
          attempts: 1,
          estimatedCostUsd: 0,
          reviewStatus: "approved",
          approvedByUserId: req.user.id,
          approvedByName: actorName,
          approvedAt: now,
          createdByUserId: req.user.id,
          createdByName: actorName,
        });
      }

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: actorName,
        adminRole: req.user.systemRole || "admin",
        action: "character_profile_created",
        targetType: "character_profile",
        targetId: character.id,
        details: {
          workspaceId: workspace.id,
          representationType,
          visualStyle,
          hasSourceReference: Boolean(storedSource),
        },
        result: "success",
      });

      await db.flushPersistence();
      const refreshed = db.getCharacterProfileById(workspace.id, character.id)!;
      res.status(201).json({
        success: true,
        character: buildCharacterProfileDTOForAdmin(refreshed),
      });
    }
  );

  // Update visual attributes / uncertain details / style notes
  apiRouter.patch(
    "/admin/character-intelligence/characters/:characterId",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const existing = db.getCharacterProfileById(undefined, req.params.characterId);
      if (!existing) return res.status(404).json({ error: "Character profile not found." });

      const actorName = req.user.name || req.user.email || "Creative Dept";
      const nextStyle = req.body?.visualStyle
        ? (cleanText(req.body.visualStyle, 40) as CharacterVisualStyle)
        : existing.visualStyle;
      if (!VALID_VISUAL_STYLES.has(nextStyle)) {
        return res.status(400).json({ error: "Invalid visual style." });
      }
      const nextUncertain = Array.isArray(req.body?.uncertainDetails)
        ? req.body.uncertainDetails.map((d: any) => cleanText(d, 200)).filter(Boolean).slice(0, 15)
        : existing.uncertainDetails;

      const updated = db.updateCharacterProfile(existing.workspaceId, existing.id, {
        characterName:
          req.body?.characterName !== undefined
            ? cleanText(req.body.characterName, 140) || existing.characterName
            : existing.characterName,
        description:
          req.body?.description !== undefined
            ? cleanText(req.body.description, 1500)
            : existing.description,
        visualStyle: nextStyle,
        attributes:
          req.body?.attributes !== undefined
            ? sanitizeVisualAttributes(req.body.attributes)
            : existing.attributes,
        uncertainDetails: nextUncertain,
        linkedReleaseContext:
          req.body?.linkedReleaseContext !== undefined
            ? cleanText(req.body.linkedReleaseContext, 180) || undefined
            : existing.linkedReleaseContext,
        history: appendCharacterHistory(existing, {
          action: "character_updated",
          actorRole: "admin",
          actorUserId: req.user.id,
          actorName,
          note: "Updated visual attributes and consistency notes.",
        }),
      });

      await db.flushPersistence();
      res.json({
        success: true,
        character: buildCharacterProfileDTOForAdmin(updated || existing),
      });
    }
  );

  // Generate or manually upload a turnaround sheet / variation / storyboard
  apiRouter.post(
    "/admin/character-intelligence/characters/:characterId/versions",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    ...(aiRateLimit ? [aiRateLimit] : []),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const character = db.getCharacterProfileById(undefined, req.params.characterId);
      if (!character) return res.status(404).json({ error: "Character profile not found." });

      const kind = cleanText(req.body?.kind || "turnaround_sheet", 60) as CharacterVersionKind;
      if (!VALID_VERSION_KINDS.has(kind)) {
        return res.status(400).json({ error: "Select a valid character version type." });
      }

      // Enforce likeness permission before generating or producing artist-likeness assets
      if (!isLikenessConsentValid(character)) {
        return res.status(403).json({
          error:
            "Artist likeness permission is required (and must not be revoked) before generating or producing likeness-based character assets.",
          code: "LIKENESS_CONSENT_REQUIRED",
        });
      }

      // Idempotency check to prevent duplicate production runs
      const rawIdempotency = cleanText(
        req.headers?.["idempotency-key"] || req.body?.idempotencyKey || "",
        120
      );
      const existingVersions = db.getCharacterVersions(character.id, character.workspaceId);
      if (rawIdempotency) {
        const reused = existingVersions.find((v) => v.idempotencyKey === rawIdempotency);
        if (reused) {
          return res.status(200).json({
            success: true,
            reused: true,
            version: buildCharacterProfileDTOForAdmin(character).versions.find((v) => v.id === reused.id),
          });
        }
      }

      const nextNumber =
        existingVersions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
      const views =
        kind === "turnaround_sheet"
          ? cleanViews(req.body?.viewsIncluded)
          : Array.isArray(req.body?.viewsIncluded)
          ? cleanViews(req.body.viewsIncluded)
          : [];
      const whiteBackgroundGrid =
        req.body?.whiteBackgroundGrid !== undefined
          ? req.body.whiteBackgroundGrid === true
          : kind === "turnaround_sheet";
      const masterVersion = character.approvedMasterVersionId
        ? db.getCharacterVersionById(character.workspaceId, character.approvedMasterVersionId) || null
        : null;
      const isMasterReplacementRequest =
        Boolean(masterVersion) && req.body?.isMasterReplacementRequest === true;
      const isMasterCandidate =
        !masterVersion && (kind === "turnaround_sheet" || req.body?.isMasterCandidate === true);
      const viewProvenance = buildViewProvenance(views, Boolean(masterVersion));
      const actorName = req.user.name || req.user.email || "Creative Dept";
      const label =
        cleanText(req.body?.label, 140) ||
        (kind === "turnaround_sheet"
          ? `Turnaround Sheet v${nextNumber}`
          : `${kind.replace(/_/g, " ")} v${nextNumber}`);
      const notes = cleanText(req.body?.notes, 1200);
      const directionPrompt = compileCharacterProductionPrompt({
        character,
        kind,
        views,
        whiteBackgroundGrid,
        notes,
        masterVersion,
      });

      const mode = cleanText(req.body?.mode || "ai_generate", 30);

      // Path A: Manual verified PNG/JPEG/WebP upload by Creative Dept
      if (mode === "manual_upload" || req.body?.imageDataUri) {
        const decoded = decodeCoverDataUri(String(req.body?.imageDataUri || ""));
        if (!decoded.ok) {
          return res.status(400).json({
            error: (decoded as { ok: false; error: string }).error,
            code: "INVALID_VERSION_UPLOAD",
          });
        }
        const inspected = inspectCoverImageBuffer(decoded.buffer, {
          declaredMime: decoded.declaredMime,
          maxBytes: 12 * 1024 * 1024,
        });
        if (!inspected.ok || !inspected.ext || !inspected.mimeType || !inspected.width || !inspected.height) {
          return res.status(400).json({
            error:
              inspected.technicalErrors[0] ||
              "Upload a valid PNG, JPEG, or WebP character sheet (minimum 200×200px).",
            code: "INVALID_VERSION_UPLOAD",
          });
        }
        const stored = await storePrivateArtworkBufferDurable({
          workspaceId: character.workspaceId,
          projectId: `${character.id}_v${nextNumber}`,
          kind: "rev",
          ext: inspected.ext,
          buffer: decoded.buffer,
          contentType: inspected.mimeType,
        });
        const version = db.createCharacterVersion({
          characterId: character.id,
          workspaceId: character.workspaceId,
          versionNumber: nextNumber,
          label,
          kind,
          parentVersionId: masterVersion?.id,
          isMasterCandidate: isMasterCandidate || isMasterReplacementRequest,
          isApprovedMaster: false,
          isMasterReplacementRequest,
          isRenderedVideo: false,
          viewsIncluded: views,
          viewProvenance,
          whiteBackgroundGrid,
          visualStyle: character.visualStyle,
          directionPrompt,
          artistVisibleNotes: notes || undefined,
          mimeType: inspected.mimeType,
          width: inspected.width,
          height: inspected.height,
          sizeBytes: stored.sizeBytes,
          sha256: inspected.sha256 || stored.sha256,
          storageKey: stored.storageKey,
          hasMediaAsset: true,
          idempotencyKey: rawIdempotency || undefined,
          providerName: "manual_upload",
          generationStatus: "uploaded",
          attempts: 1,
          estimatedCostUsd: 0,
          reviewStatus: "pending_review",
          createdByUserId: req.user.id,
          createdByName: actorName,
        });

        const approvalId = createCharacterApprovalRecord({
          character,
          version,
          actorUserId: req.user.id,
          actorName,
          actorEmail: req.user.email || "",
        });
        db.updateCharacterVersion(character.workspaceId, version.id, {
          linkedApprovalRequestId: approvalId,
        });
        db.updateCharacterProfile(character.workspaceId, character.id, {
          status: "pending_approval",
          history: appendCharacterHistory(character, {
            action: "version_uploaded_for_review",
            actorRole: "admin",
            actorUserId: req.user.id,
            actorName,
            note: `Uploaded ${label} for creative review.`,
          }),
        });
        await db.flushPersistence();
        return res.status(201).json({
          success: true,
          version: buildCharacterProfileDTOForAdmin(character).versions.find((v) => v.id === version.id),
        });
      }

      // Path B: Server-side AI image generation via pluggable provider (never fabricates placeholders!)
      const provider = getActiveCharacterImageProvider();
      const aspectRatioRaw = cleanText(req.body?.aspectRatio || (kind === "turnaround_sheet" ? "16:9" : "1:1"), 10);
      const aspectRatio: "1:1" | "4:5" | "16:9" | "9:16" =
        aspectRatioRaw === "4:5" || aspectRatioRaw === "16:9" || aspectRatioRaw === "9:16"
          ? aspectRatioRaw
          : "1:1";

      const genRes = await provider.generate({
        prompt: directionPrompt,
        aspectRatio,
        modelOverride: cleanText(req.body?.modelOverride, 80) || undefined,
      });

      if (genRes.ok === false) {
        const failed = genRes as {
          ok: false;
          configured: boolean;
          providerName: string;
          code: string;
          status: number;
          error: string;
          estimatedCostUsd: number;
        };
        const failedVersion = db.createCharacterVersion({
          characterId: character.id,
          workspaceId: character.workspaceId,
          versionNumber: nextNumber,
          label,
          kind,
          parentVersionId: masterVersion?.id,
          isMasterCandidate: isMasterCandidate || isMasterReplacementRequest,
          isApprovedMaster: false,
          isMasterReplacementRequest,
          isRenderedVideo: false,
          viewsIncluded: views,
          viewProvenance,
          whiteBackgroundGrid,
          visualStyle: character.visualStyle,
          directionPrompt,
          artistVisibleNotes: undefined,
          hasMediaAsset: false,
          idempotencyKey: rawIdempotency || undefined,
          providerName: failed.providerName,
          generationStatus: failed.configured ? "failed" : "provider_unconfigured",
          attempts: 1,
          errorCode: failed.code,
          errorMessage: failed.error,
          estimatedCostUsd: 0,
          reviewStatus: "draft",
          createdByUserId: req.user.id,
          createdByName: actorName,
        });
        db.updateCharacterProfile(character.workspaceId, character.id, {
          history: appendCharacterHistory(character, {
            action: failed.configured ? "generation_failed" : "generation_provider_unconfigured",
            actorRole: "system",
            actorName: "Character Studio",
            note: `${failed.code}: ${failed.error}`,
          }),
        });
        await db.flushPersistence();
        return res.status(failed.status).json({
          success: false,
          configured: failed.configured,
          code: failed.code,
          error: failed.error,
          version: buildCharacterProfileDTOForAdmin(character).versions.find((v) => v.id === failedVersion.id),
        });
      }

      const ext = inferExtFromMime(genRes.mimeType);
      const stored = await storePrivateArtworkBufferDurable({
        workspaceId: character.workspaceId,
        projectId: `${character.id}_v${nextNumber}`,
        kind: "rev",
        ext,
        buffer: genRes.buffer,
        contentType: genRes.mimeType,
      });

      const version = db.createCharacterVersion({
        characterId: character.id,
        workspaceId: character.workspaceId,
        versionNumber: nextNumber,
        label,
        kind,
        parentVersionId: masterVersion?.id,
        isMasterCandidate: isMasterCandidate || isMasterReplacementRequest,
        isApprovedMaster: false,
        isMasterReplacementRequest,
        isRenderedVideo: false,
        viewsIncluded: views,
        viewProvenance,
        whiteBackgroundGrid,
        visualStyle: character.visualStyle,
        directionPrompt,
        artistVisibleNotes: notes || undefined,
        mimeType: genRes.mimeType,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
        storageKey: stored.storageKey,
        hasMediaAsset: true,
        idempotencyKey: rawIdempotency || undefined,
        providerName: genRes.providerName,
        providerModel: genRes.model,
        generationStatus: "succeeded",
        attempts: 1,
        estimatedCostUsd: genRes.estimatedCostUsd,
        reviewStatus: "pending_review",
        createdByUserId: req.user.id,
        createdByName: actorName,
      });

      const approvalId = createCharacterApprovalRecord({
        character,
        version,
        actorUserId: req.user.id,
        actorName,
        actorEmail: req.user.email || "",
      });
      db.updateCharacterVersion(character.workspaceId, version.id, {
        linkedApprovalRequestId: approvalId,
      });
      db.updateCharacterProfile(character.workspaceId, character.id, {
        status: "pending_approval",
        history: appendCharacterHistory(character, {
          action: "version_generated_for_review",
          actorRole: "admin",
          actorUserId: req.user.id,
          actorName,
          note: `Generated ${label} via ${genRes.providerName}/${genRes.model}.`,
        }),
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: actorName,
        adminRole: req.user.systemRole || "admin",
        action: "character_version_generated",
        targetType: "character_version",
        targetId: version.id,
        details: {
          characterId: character.id,
          kind,
          provider: genRes.providerName,
          model: genRes.model,
          estimatedCostUsd: genRes.estimatedCostUsd,
        },
        result: "success",
      });

      await db.flushPersistence();
      res.status(201).json({
        success: true,
        version: buildCharacterProfileDTOForAdmin(character).versions.find((v) => v.id === version.id),
      });
    }
  );

  // Review, request corrections, or approve (immutable master locking + Library sync!)
  apiRouter.post(
    "/admin/character-intelligence/characters/:characterId/versions/:versionId/review",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const character = db.getCharacterProfileById(undefined, req.params.characterId);
      if (!character) return res.status(404).json({ error: "Character profile not found." });
      const version = db.getCharacterVersionById(character.workspaceId, req.params.versionId);
      if (!version || version.characterId !== character.id) {
        return res.status(404).json({ error: "Character version not found." });
      }

      const decision = cleanText(req.body?.decision, 40);
      const note = cleanText(req.body?.note, 1000);
      const actorName = req.user.name || req.user.email || "Creative Dept";
      const now = new Date().toISOString();

      if (decision === "needs_correction" || decision === "rejected") {
        if (note.length < 4) {
          return res.status(400).json({ error: "Provide clear correction or rejection notes." });
        }
        db.updateCharacterVersion(character.workspaceId, version.id, {
          reviewStatus: decision,
          correctionNotes: note,
        });
        db.updateCharacterProfile(character.workspaceId, character.id, {
          status: decision === "needs_correction" ? "needs_correction" : character.status,
          history: appendCharacterHistory(character, {
            action: `version_${decision}`,
            actorRole: "admin",
            actorUserId: req.user.id,
            actorName,
            note: `v${version.versionNumber}: ${note}`,
          }),
        });
        await db.flushPersistence();
        return res.json({
          success: true,
          character: buildCharacterProfileDTOForAdmin(
            db.getCharacterProfileById(character.workspaceId, character.id)!
          ),
        });
      }

      if (decision !== "approved") {
        return res.status(400).json({ error: "Decision must be approved, needs_correction, or rejected." });
      }

      if (!version.hasMediaAsset) {
        return res.status(400).json({
          error: "Cannot approve a character version that has no verified image asset attached.",
          code: "MEDIA_ASSET_REQUIRED",
        });
      }

      if (!isLikenessConsentValid(character)) {
        return res.status(403).json({
          error: "Artist likeness permission must be active before approving this character version.",
          code: "LIKENESS_CONSENT_REQUIRED",
        });
      }

      const promoteAsMaster =
        req.body?.promoteAsMaster === true ||
        version.isMasterCandidate ||
        version.isMasterReplacementRequest ||
        !character.approvedMasterVersionId;

      if (
        promoteAsMaster &&
        character.approvedMasterVersionId &&
        character.approvedMasterVersionId !== version.id &&
        character.masterLockEnabled &&
        req.body?.confirmMasterReplacement !== true &&
        !version.isMasterReplacementRequest
      ) {
        return res.status(409).json({
          error:
            "Approved master is locked to prevent accidental redesign. Confirm master replacement explicitly to supersede the current master.",
          code: "MASTER_LOCK_ACTIVE",
        });
      }

      if (promoteAsMaster && character.approvedMasterVersionId && character.approvedMasterVersionId !== version.id) {
        db.updateCharacterVersion(character.workspaceId, character.approvedMasterVersionId, {
          isApprovedMaster: false,
          reviewStatus: "superseded",
        });
      }

      const libraryAssetId = publishApprovedCharacterToLibrary({
        character,
        version: { ...version, isApprovedMaster: promoteAsMaster },
      });

      db.updateCharacterVersion(character.workspaceId, version.id, {
        reviewStatus: "approved",
        isApprovedMaster: promoteAsMaster,
        approvedByUserId: req.user.id,
        approvedByName: actorName,
        approvedAt: now,
        linkedLibraryAssetId: libraryAssetId,
        correctionNotes: note || version.correctionNotes,
      });

      db.updateCharacterProfile(character.workspaceId, character.id, {
        status: "approved",
        approvedMasterVersionId: promoteAsMaster ? version.id : character.approvedMasterVersionId,
        history: appendCharacterHistory(character, {
          action: promoteAsMaster ? "master_approved_and_locked" : "variation_approved",
          actorRole: "admin",
          actorUserId: req.user.id,
          actorName,
          note: `v${version.versionNumber} saved to workspace Library (${libraryAssetId}).`,
        }),
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email || "",
        adminName: actorName,
        adminRole: req.user.systemRole || "admin",
        action: promoteAsMaster ? "character_master_approved" : "character_version_approved",
        targetType: "character_version",
        targetId: version.id,
        details: {
          characterId: character.id,
          workspaceId: character.workspaceId,
          libraryAssetId,
          promoteAsMaster,
        },
        result: "success",
      });

      await db.flushPersistence();
      res.json({
        success: true,
        libraryAssetId,
        character: buildCharacterProfileDTOForAdmin(
          db.getCharacterProfileById(character.workspaceId, character.id)!
        ),
      });
    }
  );

  // Admin private image stream (strict nosniff + private, no-store)
  apiRouter.get(
    "/admin/character-intelligence/characters/:characterId/versions/:versionId/file",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      if (!ensureFullAdmin(req, res)) return;
      const version = db.getCharacterVersionById(undefined, req.params.versionId);
      if (!version || version.characterId !== req.params.characterId || !version.storageKey) {
        return res.status(404).json({ error: "Character asset not found." });
      }
      const loaded = await readPrivateArtworkBufferDurable(version.storageKey);
      if (!loaded) return res.status(404).json({ error: "Stored character asset unavailable." });
      res.setHeader("Content-Type", version.mimeType || "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      return res.send(loaded.buffer);
    }
  );

  // =========================================================================
  // ARTIST WORKSPACE — SAFE APPROVED READ + LIKENESS CONSENT CONTROLS
  // =========================================================================

  apiRouter.get(
    "/workspaces/:workspaceId/characters/approved",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const characters = db
        .getCharacterProfiles(wsId)
        .filter((c) => c.status !== "archived")
        .map(buildCharacterProfileDTOForArtist);
      res.json({ success: true, characters });
    }
  );

  apiRouter.post(
    "/workspaces/:workspaceId/characters/:characterId/likeness-consent",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const character = db.getCharacterProfileById(wsId, req.params.characterId);
      if (!character) return res.status(404).json({ error: "Character profile not found." });
      const granted = req.body?.granted === true;
      const scope = cleanText(req.body?.scope || "Approved KeedoHub visual storytelling & animation", 300);
      const now = new Date().toISOString();
      const actorName = req.user.name || req.user.email || "Artist";

      const updated = db.updateCharacterProfile(wsId, character.id, {
        likenessConsentGranted: granted,
        likenessConsentScope: scope,
        ...(granted
          ? {
              likenessConsentGrantedAt: now,
              likenessConsentGrantedBy: actorName,
              likenessRevokedAt: undefined,
            }
          : {
              likenessRevokedAt: now,
            }),
        history: appendCharacterHistory(character, {
          action: granted ? "artist_likeness_granted" : "artist_likeness_revoked",
          actorRole: "artist",
          actorUserId: req.user.id,
          actorName,
          note: granted ? scope : "Likeness permission revoked by artist.",
        }),
      });

      await db.flushPersistence();
      res.json({
        success: true,
        character: buildCharacterProfileDTOForArtist(updated || character),
      });
    }
  );

  apiRouter.get(
    "/workspaces/:workspaceId/characters/:characterId/versions/:versionId/file",
    requireAuth,
    requireWorkspaceAccess,
    requireWorkspaceIdentity("artist"),
    async (req: any, res: Response) => {
      const wsId = req.params.workspaceId;
      const version = db.getCharacterVersionById(wsId, req.params.versionId);
      if (!version || version.characterId !== req.params.characterId || !version.storageKey) {
        return res.status(404).json({ error: "Character asset not found." });
      }
      // Artists can only view approved assets, source references, or versions awaiting their review
      if (
        version.reviewStatus !== "approved" &&
        version.reviewStatus !== "pending_review" &&
        version.reviewStatus !== "needs_correction" &&
        version.kind !== "reference_source"
      ) {
        return res.status(404).json({ error: "Character asset not yet shared with artist." });
      }
      const loaded = await readPrivateArtworkBufferDurable(version.storageKey);
      if (!loaded) return res.status(404).json({ error: "Stored character asset unavailable." });
      res.setHeader("Content-Type", version.mimeType || "image/png");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      return res.send(loaded.buffer);
    }
  );
}
