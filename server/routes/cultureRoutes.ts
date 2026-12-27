import type { Router, Request, Response, NextFunction } from "express";
import { db } from "../db";
import { isReleaseCoverPubliclyEligible } from "../audio/campaignObjectStorage";
import type { UserRecord } from "../db";
import {
  CULTURE_CONTENT_TYPES,
  CULTURE_FRANCHISES,
  EDITORIAL_STAGES,
  buildCultureRecommendations,
  buildDeterministicEditorialSvg,
  buildSourceCitationList,
  computePromotionAnalytics,
  evaluateCultureInteractiveTool,
  generateArticleRepurposeKit,
  isArticlePubliclyVisible,
  runEditorialAiAssist,
  sanitizeBlogCoverUrl,
  sanitizeExternalUrl,
  sanitizeMultilineText,
  sanitizePlainText,
  selectEligibleNativePromotions,
} from "../domain/cultureEngine";
import { toPublicKhSessionEpisode } from "../domain/khSessionsService";
import { isValidEmailFormat, validateBoundedString } from "../security/guards";
import type {
  CultureEditorialStage,
  CultureFranchiseId,
  CultureInteractiveToolId,
  CultureRadarCategory,
  CultureSubmissionStatus,
  CultureSubmissionType,
  NativePromotionAudience,
  NativePromotionEventType,
  NativePromotionPlacement,
} from "../../src/types";

export interface CultureRouteDeps {
  requireAuth: (req: any, res: Response, next: NextFunction) => void;
  requireWorkspaceAccess: (req: any, res: Response, next: NextFunction) => void;
  requireAdmin: (roles?: string[]) => (req: any, res: Response, next: NextFunction) => void;
  rateLimitPublic: (req: Request, res: Response, next: NextFunction) => void;
  resolveOptionalUser: (req: Request) => UserRecord | undefined;
}

const VALID_FRANCHISE_IDS = new Set<string>(CULTURE_FRANCHISES.map((f) => f.id));
const VALID_STAGES = new Set<string>(EDITORIAL_STAGES);
const VALID_CONTENT_TYPES = new Set<string>(CULTURE_CONTENT_TYPES);
const VALID_RADAR_CATEGORIES = new Set<string>([
  "opportunity",
  "artist_spotlight",
  "tool_resource",
  "culture_trend",
  "industry_shift",
]);
const VALID_SUBMISSION_TYPES = new Set<string>([
  "creative_challenge",
  "fix_this_brand",
  "feature_nomination",
  "resource_suggestion",
  "editorial_pitch",
  "opportunity_submission",
]);
const VALID_TOOL_IDS = new Set<string>([
  "brand_audit",
  "release_planner",
  "creative_brief_builder",
  "content_idea_engine",
  "creative_direction_builder",
  "campaign_planner",
]);
const VALID_PROMO_PLACEMENTS = new Set<string>([
  "editorial_native",
  "homepage_featured",
  "resource_drop",
  "workspace_contextual",
  "creative_dept",
  "membership_upgrade",
]);
const VALID_PROMO_EVENTS = new Set<string>([
  "impression",
  "click",
  "dismiss",
  "signup",
  "workspace_action",
  "conversion",
]);

export function registerCultureRoutes(apiRouter: Router, deps: CultureRouteDeps) {
  const { requireAuth, requireWorkspaceAccess, requireAdmin, rateLimitPublic, resolveOptionalUser } = deps;

  // =========================================================================
  // PUBLIC KH / CULTURE DISCOVERY ENDPOINTS
  // =========================================================================

  apiRouter.get("/public/culture/feed", (req: Request, res: Response) => {
    try {
      const user = resolveOptionalUser(req);
      const trackParam = String(req.query.track || "all");
      const identity: "artist" | "brand" | "all" =
        trackParam === "artist" || trackParam === "brand" ? trackParam : "all";
      const allPosts = db.getCmsBlogPosts(true);
      // Artist-only platform (ADR-020): filter obsolete customer-facing Brand/Business tracks
      // from the default public KH Culture feed while preserving historical DB records intact.
      const posts = allPosts.filter(
        (p) =>
          trackParam === "include_legacy_all"
            ? true
            : p.pillar !== "brand" && p.franchise !== "fix_this_brand"
      );
      const radar = db
        .getCultureRadarItems(true)
        .filter((item) => (trackParam === "include_legacy_all" ? true : item.track !== "brand"));
      const challenges = db
        .getCultureChallenges(true)
        .filter((item) => (trackParam === "include_legacy_all" ? true : item.track !== "brand" && item.franchiseId !== "fix_this_brand"));
      const drops = db
        .getCultureResourceDrops(true)
        .filter((item) => (trackParam === "include_legacy_all" ? true : item.track !== "brand"));
      const ps = db.getPlatformSettings();
      const prefs = user ? db.getUserCulturePreferences(user.id) : null;
      const recommended = buildCultureRecommendations({
        posts,
        radar,
        drops,
        identity,
        preferences: prefs,
        limit: 6,
      });

      const publishedSessions = db
        .getKhSessionEpisodes({ onlyPublished: true })
        .map((ep) => {
          const character = ep.artistCharacterId
            ? db.getKhSessionCharacterById(ep.artistCharacterId)
            : undefined;
          return toPublicKhSessionEpisode(ep, character);
        })
        .filter((e): e is NonNullable<typeof e> => e !== null);

      const artistFranchises = CULTURE_FRANCHISES.filter((f) => f.id !== "fix_this_brand");

      res.json({
        success: true,
        franchises: artistFranchises,
        posts,
        radar,
        challenges,
        drops,
        sessions: publishedSessions,
        publishedSessionsCount: publishedSessions.length,
        recommended,
        preferences: prefs,
        systemNoticeBanner: ps.systemNoticeBanner?.enabled ? ps.systemNoticeBanner : null,
      });
    } catch (err: any) {
      console.error("[Culture Public Feed Error]", err);
      res.status(500).json({ error: "Failed to load KH / CULTURE discovery feed" });
    }
  });

  apiRouter.get("/public/culture/articles/:slug", (req: Request, res: Response) => {
    const slug = decodeURIComponent(String(req.params.slug || "")).trim();
    const allPublished = db.getCmsBlogPosts(true);
    const article = allPublished.find((p) => p.slug === slug);
    if (!article || !isArticlePubliclyVisible(article)) {
      return res.status(404).json({ error: "Article not found" });
    }

    const relatedArticles = allPublished
      .filter(
        (p) =>
          p.slug !== article.slug &&
          ((article.relatedSlugs || []).includes(p.slug) ||
            p.franchise === article.franchise ||
            p.pillar === article.pillar)
      )
      .slice(0, 3);

    const user = resolveOptionalUser(req);
    const visitorKey = sanitizePlainText(req.query.visitorKey || req.ip || "anon", 80);
    const nativePromotions = selectEligibleNativePromotions(
      db.getNativePromotions(),
      db.getNativePromotionEvents(),
      {
        placement: "editorial_native",
        audience: article.pillar === "brand" ? "brand" : article.pillar === "artist" ? "artist" : "all",
        visitorKey,
        userId: user?.id,
        limit: 1,
      }
    );

    let linkedArtist: { stageName: string; slug: string; location?: string; genre?: string; avatarUrl?: string } | null = null;
    let linkedRelease: { title: string; slug: string; releaseType?: string; releaseDate?: string; coverUrl?: string } | null = null;

    if (article.artistSlug) {
      const fullArtist = db.getCmsBlogPostBySlug(article.slug, false);
      const wsId = fullArtist?.sourceWorkspaceId;
      if (wsId) {
        const dna = db.getArtistDNA(wsId);
        if (dna && dna.publicEnabled && dna.publicSlug) {
          linkedArtist = {
            stageName: dna.stageName || dna.artistName || "Artist",
            slug: dna.publicSlug,
            location: dna.location || dna.originCity,
            genre: dna.primaryGenre || dna.genre,
            avatarUrl: dna.avatarUrl,
          };
        }
      }
      if (!linkedArtist) {
        linkedArtist = { stageName: article.tags?.[0] || "Artist", slug: article.artistSlug };
      }
    }
    const rawInternalPost = db.getCmsBlogPostBySlug(article.slug, false);
    if (!linkedArtist && rawInternalPost?.sourceWorkspaceId) {
      const dna = db.getArtistDNA(rawInternalPost.sourceWorkspaceId);
      if (dna && dna.publicEnabled && dna.publicSlug) {
        linkedArtist = {
          stageName: dna.stageName || dna.artistName || "Artist",
          slug: dna.publicSlug,
          location: dna.location || dna.originCity,
          genre: dna.primaryGenre || dna.genre,
          avatarUrl: dna.avatarUrl,
        };
      }
    }
    if (rawInternalPost?.sourceWorkspaceId && rawInternalPost?.sourceReleaseId) {
      const rel = db.getReleases(rawInternalPost.sourceWorkspaceId).find((r) => r.id === rawInternalPost.sourceReleaseId) as any;
      if (rel && rel.publicEnabled && rel.publicSlug && rel.archived !== true) {
        linkedRelease = {
          title: rel.title,
          slug: rel.publicSlug,
          releaseType: rel.releaseType,
          releaseDate: rel.releaseDate,
          coverUrl:
            rel.coverStatus === "approved" &&
            rel.coverUrl &&
            (!rel.coverUrl.startsWith("/uploads/covers/") || isReleaseCoverPubliclyEligible(rel, db.getWorkspaceById(rel.workspaceId)))
              ? rel.coverUrl
              : undefined,
        };
      }
    }

    res.json({
      success: true,
      article,
      relatedArticles,
      linkedArtist,
      linkedRelease,
      nativePromotion: nativePromotions[0] || null,
    });
  });

  apiRouter.get("/public/culture/thumbnail/:slug", (req: Request, res: Response) => {
    const rawSlug = decodeURIComponent(String(req.params.slug || "")).trim();
    const cleanSlug = rawSlug.replace(/\.svg$/i, "").trim();
    if (!cleanSlug) {
      return res.status(404).json({ error: "Article thumbnail not found" });
    }
    const post = db.getCmsBlogPostBySlug(cleanSlug, false);
    if (!post) {
      return res.status(404).json({ error: "Article thumbnail not found" });
    }
    const user = resolveOptionalUser(req);
    const isAdmin = Boolean(user && ["admin", "super_admin", "support"].includes(user.systemRole));
    const publiclyVisible = isArticlePubliclyVisible(post);
    if (!publiclyVisible && !(isAdmin && req.query.preview === "1")) {
      return res.status(404).json({ error: "Article thumbnail not found" });
    }

    const svg = buildDeterministicEditorialSvg(post);
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Cache-Control", publiclyVisible ? "public, max-age=300" : "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(svg);
  });

  apiRouter.post("/public/culture/articles/:slug/view", rateLimitPublic, (req: Request, res: Response) => {
    const slug = decodeURIComponent(String(req.params.slug || "")).trim();
    if (!slug) {
      return res.status(400).json({ error: "Article slug is required" });
    }
    const user = resolveOptionalUser(req);
    const isAdmin = Boolean(user && ["admin", "super_admin", "support"].includes(user.systemRole));
    const isPreview = req.body?.preview === true || req.query.preview === "1";
    const visitorKey =
      sanitizePlainText(
        req.body?.visitorKey || (user ? `usr_${user.id}` : req.ip || "anon"),
        80
      ) || "anon";

    const result = db.recordArticleView(slug, {
      visitorKey,
      excludeAdmin: isAdmin || isPreview,
    });

    if (!result.post) {
      return res.status(404).json({ error: "Article not found" });
    }

    res.json({
      success: true,
      slug: result.post.slug,
      viewCount: result.viewCount,
      uniqueViewCount: result.uniqueViewCount,
      recorded: result.recorded,
      deduplicated: result.deduplicated,
    });
  });

  apiRouter.get("/public/culture/radar", (req: Request, res: Response) => {
    const category = String(req.query.category || "all");
    const track = String(req.query.track || "all");
    const search = String(req.query.search || "").trim().toLowerCase();

    let items = db.getCultureRadarItems(true);
    if (category !== "all" && VALID_RADAR_CATEGORIES.has(category)) {
      items = items.filter((i) => i.category === category);
    }
    if (track === "artist" || track === "brand") {
      items = items.filter((i) => i.track === "all" || i.track === track);
    }
    if (search) {
      items = items.filter(
        (i) =>
          i.title.toLowerCase().includes(search) ||
          i.summary.toLowerCase().includes(search) ||
          i.sourceName.toLowerCase().includes(search) ||
          (i.tags || []).some((t) => t.toLowerCase().includes(search))
      );
    }
    res.json({ success: true, items, total: items.length });
  });

  apiRouter.get("/public/culture/challenges", (_req: Request, res: Response) => {
    const challenges = db.getCultureChallenges(true);
    res.json({ success: true, challenges });
  });

  apiRouter.get("/public/culture/drops", (_req: Request, res: Response) => {
    const drops = db.getCultureResourceDrops(true);
    res.json({ success: true, drops });
  });

  apiRouter.post("/public/culture/drops/:idOrSlug/download", rateLimitPublic, (req: Request, res: Response) => {
    const drop = db.recordCultureDropDownload(req.params.idOrSlug);
    if (!drop) return res.status(404).json({ error: "Resource drop not found" });
    res.json({
      success: true,
      drop,
      filename: `${drop.slug}.md`,
      contentMarkdown: drop.contentMarkdown,
    });
  });

  apiRouter.post("/public/culture/submissions", rateLimitPublic, (req: Request, res: Response) => {
    try {
      const user = resolveOptionalUser(req);
      const body = req.body || {};

      const submissionType = String(body.submissionType || "");
      if (!VALID_SUBMISSION_TYPES.has(submissionType)) {
        return res.status(400).json({ error: "Invalid submission type" });
      }

      const nameCheck = validateBoundedString(body.submitterName || user?.fullName, "submitterName", {
        required: true,
        minLength: 2,
        maxLength: 100,
      });
      if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });

      const emailRaw = String(body.submitterEmail || user?.email || "").trim().toLowerCase();
      if (!isValidEmailFormat(emailRaw)) {
        return res.status(400).json({ error: "Valid email address is required" });
      }

      const titleCheck = validateBoundedString(body.title, "title", {
        required: true,
        minLength: 4,
        maxLength: 160,
      });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });

      const summaryCheck = validateBoundedString(body.summary, "summary", {
        required: true,
        minLength: 10,
        maxLength: 500,
      });
      if (!summaryCheck.ok) return res.status(400).json({ error: summaryCheck.error });

      const detailsClean = sanitizeMultilineText(body.details || summaryCheck.value, 4000);
      const urlCheck = sanitizeExternalUrl(body.externalUrl);
      if (!urlCheck.ok) return res.status(400).json({ error: urlCheck.error });

      const consentOriginalRights = Boolean(body.consentOriginalRights);
      const consentPublishFeature = Boolean(body.consentPublishFeature);
      if (!consentOriginalRights) {
        return res.status(400).json({
          error: "Please confirm originality / rights ownership before submitting.",
        });
      }

      const identityTrack: "artist" | "brand" | "all" =
        body.identityTrack === "artist" || body.identityTrack === "brand" ? body.identityTrack : "all";

      let workspaceId: string | undefined;
      if (user && typeof body.workspaceId === "string" && body.workspaceId.trim()) {
        if (db.getWorkspaceMember(body.workspaceId.trim(), user.id)) {
          workspaceId = body.workspaceId.trim();
        }
      }

      const submission = db.createCultureSubmission({
        submissionType: submissionType as CultureSubmissionType,
        identityTrack,
        submitterName: sanitizePlainText(nameCheck.value, 100),
        submitterEmail: emailRaw,
        userId: user?.id,
        workspaceId,
        title: sanitizePlainText(titleCheck.value, 160),
        summary: sanitizePlainText(summaryCheck.value, 500),
        details: detailsClean,
        externalUrl: urlCheck.url || undefined,
        challengeId: typeof body.challengeId === "string" ? sanitizePlainText(body.challengeId, 60) : undefined,
        consentOriginalRights,
        consentPublishFeature,
        status: "submitted",
      });

      res.status(201).json({ success: true, submission });
    } catch (err: any) {
      console.error("[Culture Submission Create Error]", err);
      res.status(500).json({ error: "Failed to submit community entry" });
    }
  });

  apiRouter.post("/public/culture/tools/run", rateLimitPublic, (req: Request, res: Response) => {
    const toolId = String(req.body?.toolId || "");
    if (!VALID_TOOL_IDS.has(toolId)) {
      return res.status(400).json({ error: "Unknown interactive tool" });
    }
    const result = evaluateCultureInteractiveTool(
      toolId as CultureInteractiveToolId,
      req.body?.input && typeof req.body.input === "object" ? req.body.input : {}
    );
    res.json({ success: true, result });
  });

  apiRouter.post("/public/culture/newsletter/subscribe", rateLimitPublic, (req: Request, res: Response) => {
    const body = req.body || {};
    const emailRaw = String(body.email || "").trim().toLowerCase();
    if (!isValidEmailFormat(emailRaw)) {
      return res.status(400).json({ error: "Valid email address is required" });
    }
    const frequency = body.frequency === "biweekly" ? "biweekly" : "weekly";
    const preferredTrack =
      body.preferredTrack === "artist" || body.preferredTrack === "brand" ? body.preferredTrack : "all";
    const interests = Array.isArray(body.interests)
      ? body.interests.map((x: unknown) => sanitizePlainText(x, 60)).filter(Boolean).slice(0, 10)
      : [];
    const followedFranchises = Array.isArray(body.followedFranchises)
      ? body.followedFranchises.filter((f: unknown) => VALID_FRANCHISE_IDS.has(String(f)))
      : [];

    const subscriber = db.upsertNewsletterSubscription({
      email: emailRaw,
      name: body.name ? sanitizePlainText(body.name, 80) : undefined,
      frequency,
      interests,
      followedFranchises,
      preferredTrack,
    });

    res.status(201).json({
      success: true,
      subscriber: {
        id: subscriber.id,
        email: subscriber.email,
        frequency: subscriber.frequency,
        preferredTrack: subscriber.preferredTrack,
        followedFranchises: subscriber.followedFranchises,
        status: subscriber.status,
        unsubscribeToken: subscriber.unsubscribeToken,
      },
    });
  });

  apiRouter.post("/public/culture/newsletter/unsubscribe", rateLimitPublic, (req: Request, res: Response) => {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : undefined;
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : undefined;
    if (!token && !email) {
      return res.status(400).json({ error: "Email or unsubscribe token required" });
    }
    const sub = db.unsubscribeNewsletterByEmailOrToken({ email, token });
    if (!sub) return res.status(404).json({ error: "Subscription not found" });
    res.json({ success: true, status: sub.status });
  });

  // =========================================================================
  // FIRST-PARTY NATIVE PROMOTION DELIVERY & HONEST EVENT TELEMETRY
  // =========================================================================

  apiRouter.get("/public/promotions/eligible", (req: Request, res: Response) => {
    const user = resolveOptionalUser(req);
    const placementRaw = String(req.query.placement || "");
    const placement = VALID_PROMO_PLACEMENTS.has(placementRaw)
      ? (placementRaw as NativePromotionPlacement)
      : undefined;
    const audienceRaw = String(req.query.audience || "all");
    const audience: NativePromotionAudience =
      audienceRaw === "artist" || audienceRaw === "brand" ? audienceRaw : "all";
    const visitorKey = sanitizePlainText(req.query.visitorKey || req.ip || "anon", 80);
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 2, 5));

    const promotions = selectEligibleNativePromotions(
      db.getNativePromotions(),
      db.getNativePromotionEvents(),
      {
        placement,
        audience,
        visitorKey,
        userId: user?.id,
        limit,
      }
    );

    res.json({ success: true, promotions });
  });

  apiRouter.post("/public/promotions/events", rateLimitPublic, (req: Request, res: Response) => {
    const user = resolveOptionalUser(req);
    const body = req.body || {};
    const campaignId = sanitizePlainText(body.campaignId, 80);
    const eventType = String(body.eventType || "");
    const placement = String(body.placement || "");

    if (!campaignId || !VALID_PROMO_EVENTS.has(eventType)) {
      return res.status(400).json({ error: "Valid campaignId and eventType are required" });
    }

    const promo = db.getNativePromotionById(campaignId);
    if (!promo) return res.status(404).json({ error: "Promotion campaign not found" });

    const visitorKey = sanitizePlainText(body.visitorKey || req.ip || "anon", 80) || "anon";
    const identityTrack =
      body.identityTrack === "artist" || body.identityTrack === "brand" ? body.identityTrack : "public";
    let workspaceId: string | undefined;
    if (user && typeof body.workspaceId === "string" && db.getWorkspaceMember(body.workspaceId, user.id)) {
      workspaceId = body.workspaceId;
    }

    const event = db.recordNativePromotionEvent({
      campaignId: promo.id,
      placement: VALID_PROMO_PLACEMENTS.has(placement)
        ? (placement as NativePromotionPlacement)
        : promo.placement,
      eventType: eventType as NativePromotionEventType,
      visitorKey,
      userId: user?.id,
      workspaceId,
      identityTrack,
      surfacePath: sanitizePlainText(body.surfacePath || "/", 140),
    });

    res.status(201).json({ success: true, event });
  });

  // =========================================================================
  // AUTHENTICATED USER PREFERENCES, RECOMMENDATIONS & WORKSPACE SAVE
  // =========================================================================

  apiRouter.get("/culture/preferences", requireAuth, (req: any, res: Response) => {
    const prefs = db.getUserCulturePreferences(req.user.id);
    const mySubmissions = db.getCultureSubmissions({ userId: req.user.id });
    res.json({ success: true, preferences: prefs, submissions: mySubmissions });
  });

  apiRouter.put("/culture/preferences", requireAuth, (req: any, res: Response) => {
    const body = req.body || {};
    const patch: Record<string, any> = {};
    if (Array.isArray(body.savedArticleSlugs)) {
      patch.savedArticleSlugs = body.savedArticleSlugs.map((s: unknown) => sanitizePlainText(s, 100)).filter(Boolean);
    }
    if (Array.isArray(body.savedDropIds)) {
      patch.savedDropIds = body.savedDropIds.map((s: unknown) => sanitizePlainText(s, 80)).filter(Boolean);
    }
    if (Array.isArray(body.savedRadarIds)) {
      patch.savedRadarIds = body.savedRadarIds.map((s: unknown) => sanitizePlainText(s, 80)).filter(Boolean);
    }
    if (Array.isArray(body.followedFranchises)) {
      patch.followedFranchises = body.followedFranchises.filter((f: unknown) => VALID_FRANCHISE_IDS.has(String(f)));
    }
    if (Array.isArray(body.followedCategories)) {
      patch.followedCategories = body.followedCategories.map((c: unknown) => sanitizePlainText(c, 60)).filter(Boolean);
    }
    if (typeof body.weeklyDigestOptIn === "boolean") {
      patch.weeklyDigestOptIn = body.weeklyDigestOptIn;
    }
    if (body.digestFrequency === "weekly" || body.digestFrequency === "biweekly") {
      patch.digestFrequency = body.digestFrequency;
    }

    const updated = db.updateUserCulturePreferences(req.user.id, patch);

    if (typeof body.weeklyDigestOptIn === "boolean" && req.user.email) {
      if (body.weeklyDigestOptIn) {
        db.upsertNewsletterSubscription({
          email: req.user.email,
          name: req.user.fullName,
          frequency: updated.digestFrequency,
          followedFranchises: updated.followedFranchises,
          interests: updated.followedCategories,
        });
      } else {
        db.unsubscribeNewsletterByEmailOrToken({ email: req.user.email });
      }
    }

    res.json({ success: true, preferences: updated });
  });

  apiRouter.get("/culture/recommendations", requireAuth, (req: any, res: Response) => {
    const identityRaw = String(req.query.identity || "all");
    const identity = identityRaw === "artist" || identityRaw === "brand" ? identityRaw : "all";
    const prefs = db.getUserCulturePreferences(req.user.id);
    const recommended = buildCultureRecommendations({
      posts: db.getCmsBlogPosts(true),
      radar: db.getCultureRadarItems(true),
      drops: db.getCultureResourceDrops(true),
      identity,
      preferences: prefs,
      limit: 6,
    });
    res.json({ success: true, recommended, preferences: prefs });
  });

  apiRouter.post(
    "/workspaces/:workspaceId/culture/tools/save",
    requireAuth,
    requireWorkspaceAccess,
    (req: any, res: Response) => {
      try {
        const workspaceId = req.params.workspaceId;
        const ws = db.getWorkspaceById(workspaceId);
        if (!ws) return res.status(404).json({ error: "Workspace not found" });

        const toolId = String(req.body?.toolId || "");
        if (!VALID_TOOL_IDS.has(toolId)) {
          return res.status(400).json({ error: "Invalid interactive tool identifier" });
        }

        const result = evaluateCultureInteractiveTool(
          toolId as CultureInteractiveToolId,
          req.body?.input && typeof req.body.input === "object" ? req.body.input : {}
        );

        let savedEntity: any = null;
        let savedEntityType: "creative_memory_item" | "project" | "content_item" = "creative_memory_item";

        if (result.workspaceSavePayload.entityHint === "project") {
          savedEntity = db.createProject(workspaceId, {
            title: result.workspaceSavePayload.title,
            description: `${result.workspaceSavePayload.summary}\n\n${result.workspaceSavePayload.items.join("\n")}`,
            category: ws.identityType === "artist" ? "Release Plan" : "Brand Strategy",
            status: "planning",
            priority: "medium",
            budget: 0,
            currency: "USD",
            deadline: new Date(Date.now() + 28 * 86400000).toISOString().slice(0, 10),
            tags: ["kh-culture-tool", toolId],
            tasks: result.workspaceSavePayload.items.slice(0, 8).map((item, idx) => ({
              id: `tsk_tool_${Date.now()}_${idx}`,
              workspaceId,
              text: item,
              completed: false,
              priority: "medium" as const,
              status: "todo" as const,
            })),
          });
          savedEntityType = "project";
        } else if (result.workspaceSavePayload.entityHint === "content_item") {
          savedEntity = db.createContentItem(workspaceId, {
            title: result.workspaceSavePayload.title,
            concept: result.workspaceSavePayload.items.join("\n"),
            captionHook: result.workspaceSavePayload.items[0] || result.summary,
            contentType: "concept_pack",
            platform: "instagram",
            status: "idea",
            priority: "MEDIUM",
          });
          savedEntityType = "content_item";
        } else {
          savedEntity = db.createCreativeMemoryItem(workspaceId, {
            userId: req.user.id,
            category: "strategy",
            scope: "workspace",
            title: result.workspaceSavePayload.title,
            content: `${result.workspaceSavePayload.summary}\n${result.workspaceSavePayload.items.join("\n")}`,
            tags: ["kh-culture-tool", toolId],
            source: "user_explicit",
            confidence: 1,
            status: "active",
            isPinned: true,
          });
          savedEntityType = "creative_memory_item";
        }

        db.createActivityLog({
          workspaceId,
          userId: req.user.id,
          userEmail: req.user.email,
          action: "CULTURE_TOOL_SAVED_TO_WORKSPACE",
          entityType: savedEntityType,
          entityId: savedEntity?.id || toolId,
          details: `Saved ${result.title} (${result.workspaceSavePayload.title}) from KH / CULTURE tools lab.`,
        });

        res.status(201).json({
          success: true,
          savedEntityType,
          savedEntity,
          result,
        });
      } catch (err: any) {
        console.error("[Save Culture Tool Error]", err);
        res.status(500).json({ error: "Failed to save tool output to workspace" });
      }
    }
  );

  // =========================================================================
  // ADMIN EDITORIAL LIFECYCLE, AI ASSIST, RADAR, MODERATION & PROMOTIONS
  // =========================================================================

  apiRouter.get(
    "/admin/culture/overview",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      const posts = db.getCmsBlogPosts(false);
      const radar = db.getCultureRadarItems(false);
      const submissions = db.getCultureSubmissions();
      const challenges = db.getCultureChallenges(false);
      const drops = db.getCultureResourceDrops(false);
      const promotions = db.getNativePromotions();
      const promoEvents = db.getNativePromotionEvents();
      const promotionAnalytics = computePromotionAnalytics(promotions, promoEvents);
      const subscribers = db.getNewsletterSubscribers();

      res.json({
        success: true,
        franchises: CULTURE_FRANCHISES,
        editorialStages: EDITORIAL_STAGES,
        contentTypes: CULTURE_CONTENT_TYPES,
        posts,
        radar,
        submissions,
        challenges,
        drops,
        promotions,
        promotionAnalytics,
        subscribersCount: subscribers.filter((s) => s.status === "active").length,
        subscribers,
      });
    }
  );

  apiRouter.post(
    "/admin/cms/blog/:postId/transition",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const existing = db.getCmsBlogPostById(req.params.postId);
      if (!existing) return res.status(404).json({ error: "Editorial post not found" });

      const nextStage = String(req.body?.stage || "") as CultureEditorialStage;
      if (!VALID_STAGES.has(nextStage)) {
        return res.status(400).json({ error: "Invalid editorial stage" });
      }
      const note = sanitizePlainText(req.body?.note || `Moved to ${nextStage}`, 240);
      const scheduledFor = typeof req.body?.scheduledFor === "string" ? req.body.scheduledFor.trim() : existing.scheduledFor;

      if (nextStage === "scheduled" && !scheduledFor) {
        return res.status(400).json({ error: "scheduledFor timestamp is required for scheduled articles" });
      }

      const nextStatus: "published" | "draft" =
        nextStage === "published" || nextStage === "scheduled" ? "published" : "draft";

      if (nextStatus === "published") {
        // Prevent duplicate published slugs
        const dupSlug = db
          .getCmsBlogPosts(false)
          .find((p) => p.id !== existing.id && p.slug === existing.slug && p.status === "published");
        if (dupSlug) {
          return res.status(409).json({
            error: "Another published editorial item already uses this canonical slug.",
            code: "DUPLICATE_PUBLISHED_SLUG",
          });
        }
        // Validate cover URL safety before publishing
        if (existing.coverImageUrl) {
          const coverCheck = sanitizeBlogCoverUrl(existing.coverImageUrl);
          if (!coverCheck.ok) {
            return res.status(422).json({ error: coverCheck.error || "Unsafe cover image URL blocked from publication." });
          }
        }
      }

      const announcementStateUpdate =
        existing.editorialKind === "release_announcement" || existing.autoGeneratedFromRelease
          ? nextStage === "published"
            ? ("published" as const)
            : nextStage === "approved"
            ? ("approved" as const)
            : nextStage === "archived"
            ? ("withdrawn" as const)
            : nextStage === "draft"
            ? ("rejected" as const)
            : ("draft_pending_review" as const)
          : existing.announcementState;

      const historyEntry = {
        id: `rev_${Date.now().toString(36)}`,
        stage: nextStage,
        status: nextStatus,
        actorName: req.user.fullName || req.user.email,
        note,
        timestamp: new Date().toISOString(),
      };

      const updated = db.updateCmsBlogPost(existing.id, {
        editorialStage: nextStage,
        status: nextStatus,
        ...(announcementStateUpdate ? { announcementState: announcementStateUpdate } : {}),
        ...(typeof req.body?.editorialSelected === "boolean"
          ? { editorialSelected: req.body.editorialSelected }
          : {}),
        scheduledFor: nextStage === "scheduled" ? scheduledFor : existing.scheduledFor,
        revisionHistory: [historyEntry, ...(existing.revisionHistory || [])].slice(0, 30),
        updatedBy: req.user.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "CMS_EDITORIAL_STAGE_CHANGED",
        targetType: "cms",
        targetId: existing.id,
        targetName: existing.title,
        details: { fromStage: existing.editorialStage || existing.status, toStage: nextStage },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, post: updated });
    }
  );

  apiRouter.post(
    "/admin/cms/blog/:postId/repurpose",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      try {
        const existing = db.getCmsBlogPostById(req.params.postId);
        if (!existing) return res.status(404).json({ error: "Editorial post not found" });
        const repurposed = await generateArticleRepurposeKit(existing);
        const updated = db.updateCmsBlogPost(existing.id, {
          repurposedAssets: repurposed,
          updatedBy: req.user.id,
        });
        db.createAdminAuditLog({
          adminUserId: req.user.id,
          adminEmail: req.user.email,
          adminName: req.user.fullName,
          adminRole: req.user.systemRole || "admin",
          action: "CMS_ARTICLE_REPURPOSED",
          targetType: "cms",
          targetId: existing.id,
          targetName: existing.title,
          details: { source: repurposed.source, slidesCount: repurposed.carouselSlides.length },
          ipAddress: req.ip || "127.0.0.1",
          result: "success",
        });
        res.json({ success: true, repurposedAssets: repurposed, post: updated });
      } catch (err: any) {
        console.error("[Editorial Repurpose Error]", err);
        res.status(500).json({ error: "Failed to generate repurposing kit" });
      }
    }
  );

  apiRouter.post(
    "/admin/cms/editorial-assist",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    async (req: any, res: Response) => {
      try {
        const body = req.body || {};
        const validModes = [
          "brief",
          "headline_options",
          "draft_outline",
          "seo_summary",
          "qc_check",
          "industry_ideas",
          "milestone_spotlight",
          "fact_check",
        ];
        const mode = validModes.includes(body.mode) ? body.mode : "brief";
        const assist = await runEditorialAiAssist({
          mode,
          topic: sanitizePlainText(body.topic || "Independent Creative Operations", 200),
          franchise: VALID_FRANCHISE_IDS.has(body.franchise) ? body.franchise : undefined,
          track: ["artist", "brand", "creative_intelligence"].includes(body.track) ? body.track : "artist",
          existingBody: typeof body.existingBody === "string" ? body.existingBody : undefined,
          verifiedContextNotes: Array.isArray(body.verifiedContextNotes) ? body.verifiedContextNotes : undefined,
        });
        res.json({ success: true, assist });
      } catch (err: any) {
        console.error("[Editorial AI Assist Error]", err);
        res.status(500).json({ error: "Failed to run editorial assist" });
      }
    }
  );

  // ---- CREATIVE RADAR ADMIN ----
  apiRouter.get(
    "/admin/culture/radar",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      res.json({ success: true, items: db.getCultureRadarItems(false) });
    }
  );

  apiRouter.post(
    "/admin/culture/radar",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const body = req.body || {};
      const titleCheck = validateBoundedString(body.title, "title", { required: true, minLength: 4, maxLength: 180 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
      const summaryCheck = validateBoundedString(body.summary, "summary", { required: true, minLength: 10, maxLength: 500 });
      if (!summaryCheck.ok) return res.status(400).json({ error: summaryCheck.error });
      const sourceNameCheck = validateBoundedString(body.sourceName, "sourceName", { required: true, minLength: 2, maxLength: 100 });
      if (!sourceNameCheck.ok) return res.status(400).json({ error: sourceNameCheck.error });
      const urlCheck = sanitizeExternalUrl(body.sourceUrl);
      if (!urlCheck.ok || !urlCheck.url) {
        return res.status(400).json({ error: urlCheck.error || "Valid primary sourceUrl is required" });
      }
      const category = VALID_RADAR_CATEGORIES.has(String(body.category))
        ? (body.category as CultureRadarCategory)
        : "opportunity";
      const track = body.track === "artist" || body.track === "brand" ? body.track : "all";

      const item = db.createCultureRadarItem({
        title: sanitizePlainText(titleCheck.value, 180),
        category,
        track,
        summary: sanitizePlainText(summaryCheck.value, 500),
        sourceName: sanitizePlainText(sourceNameCheck.value, 100),
        sourceUrl: urlCheck.url,
        verifiedAt: typeof body.verifiedAt === "string" && body.verifiedAt ? body.verifiedAt : new Date().toISOString(),
        expiresAt: typeof body.expiresAt === "string" && body.expiresAt ? body.expiresAt : undefined,
        urgency: ["now", "this_week", "evergreen"].includes(body.urgency) ? body.urgency : "this_week",
        status: ["active", "expired", "archived"].includes(body.status) ? body.status : "active",
        actionLabel: body.actionLabel ? sanitizePlainText(body.actionLabel, 60) : "View Source",
        tags: Array.isArray(body.tags) ? body.tags.map((t: unknown) => sanitizePlainText(t, 40)).filter(Boolean).slice(0, 6) : [],
        featured: Boolean(body.featured),
        createdBy: req.user.id,
        updatedBy: req.user.id,
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "CULTURE_RADAR_CREATED",
        targetType: "culture_radar",
        targetId: item.id,
        targetName: item.title,
        details: { category: item.category, track: item.track },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, item });
    }
  );

  apiRouter.put(
    "/admin/culture/radar/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const existing = db.getCultureRadarItemById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Radar item not found" });
      const body = req.body || {};
      const updates: Record<string, any> = { updatedBy: req.user.id };

      if (body.title !== undefined) updates.title = sanitizePlainText(body.title, 180);
      if (body.summary !== undefined) updates.summary = sanitizePlainText(body.summary, 500);
      if (body.sourceName !== undefined) updates.sourceName = sanitizePlainText(body.sourceName, 100);
      if (body.sourceUrl !== undefined) {
        const urlCheck = sanitizeExternalUrl(body.sourceUrl);
        if (!urlCheck.ok || !urlCheck.url) return res.status(400).json({ error: urlCheck.error || "Invalid sourceUrl" });
        updates.sourceUrl = urlCheck.url;
      }
      if (VALID_RADAR_CATEGORIES.has(String(body.category))) updates.category = body.category;
      if (["artist", "brand", "all"].includes(body.track)) updates.track = body.track;
      if (["now", "this_week", "evergreen"].includes(body.urgency)) updates.urgency = body.urgency;
      if (["active", "expired", "archived"].includes(body.status)) updates.status = body.status;
      if (body.expiresAt !== undefined) updates.expiresAt = body.expiresAt || undefined;
      if (body.verifiedAt !== undefined) updates.verifiedAt = body.verifiedAt || new Date().toISOString();
      if (typeof body.featured === "boolean") updates.featured = body.featured;
      if (Array.isArray(body.tags)) updates.tags = body.tags.map((t: unknown) => sanitizePlainText(t, 40)).filter(Boolean);

      const item = db.updateCultureRadarItem(existing.id, updates);
      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "CULTURE_RADAR_UPDATED",
        targetType: "culture_radar",
        targetId: existing.id,
        targetName: item?.title || existing.title,
        details: { status: item?.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, item });
    }
  );

  apiRouter.delete(
    "/admin/culture/radar/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const existing = db.getCultureRadarItemById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Radar item not found" });
      db.deleteCultureRadarItem(existing.id);
      res.json({ success: true });
    }
  );

  apiRouter.post(
    "/admin/culture/radar/expire-stale",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const result = db.expireStaleRadarItems();
      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "CULTURE_RADAR_EXPIRATION_SWEEP",
        targetType: "culture_radar",
        targetId: "sweep",
        targetName: "Radar Expiration Check",
        details: result,
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });
      res.json({ success: true, ...result });
    }
  );

  // ---- SUBMISSIONS MODERATION & OPTIONAL PROMOTION TO PORTFOLIO ----
  apiRouter.get(
    "/admin/culture/submissions",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      res.json({ success: true, submissions: db.getCultureSubmissions() });
    }
  );

  apiRouter.patch(
    "/admin/culture/submissions/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const existing = db.getCultureSubmissionById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Submission not found" });

      const body = req.body || {};
      const nextStatus = ["submitted", "in_review", "approved", "rejected", "featured"].includes(body.status)
        ? (body.status as CultureSubmissionStatus)
        : existing.status;

      const updates: Record<string, any> = {
        status: nextStatus,
        moderatorNote: body.moderatorNote !== undefined ? sanitizePlainText(body.moderatorNote, 400) : existing.moderatorNote,
        moderatedBy: req.user.email,
        moderatedAt: new Date().toISOString(),
      };

      let promotedPortfolio: any = null;
      if (body.promoteToPortfolio === true) {
        if (!existing.consentPublishFeature) {
          return res.status(400).json({
            error: "Cannot promote submission to public portfolio without submitter publish consent.",
          });
        }
        const slugBase = existing.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
        promotedPortfolio = db.createPortfolioCaseStudy({
          slug: `${slugBase || "community"}-${Date.now().toString(36)}`,
          title: existing.title,
          track: existing.identityTrack === "brand" ? "brand" : "artist",
          category: "KH Culture Community Spotlight",
          clientLabel: existing.submitterName,
          summary: existing.summary,
          challenge: existing.details,
          approach: "Community spotlight curated through KH / CULTURE submission review.",
          deliverables: ["Editorial Spotlight Specimen"],
          tags: ["kh-culture", existing.submissionType],
          visibility: "public",
          clientApproval: true,
          featured: false,
          displayOrder: 50,
          status: "draft", // stays draft until editorial team finalizes
          createdBy: req.user.email,
        });
        updates.promotedPortfolioId = promotedPortfolio.id;
        updates.status = "featured";
      }

      const updated = db.updateCultureSubmission(existing.id, updates);

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "CULTURE_SUBMISSION_MODERATED",
        targetType: "culture_submission",
        targetId: existing.id,
        targetName: existing.title,
        details: { status: updates.status, promotedPortfolioId: updates.promotedPortfolioId },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, submission: updated, promotedPortfolio });
    }
  );

  // ---- CHALLENGES & DROPS ADMIN ----
  apiRouter.post(
    "/admin/culture/challenges",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const body = req.body || {};
      const titleCheck = validateBoundedString(body.title, "title", { required: true, minLength: 4, maxLength: 180 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
      const challenge = db.createCultureChallenge({
        slug: sanitizePlainText(body.slug, 90) || titleCheck.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        title: sanitizePlainText(titleCheck.value, 180),
        franchiseId: body.franchiseId === "fix_this_brand" ? "fix_this_brand" : "kh_creative_challenge",
        track: body.track === "artist" || body.track === "brand" ? body.track : "all",
        summary: sanitizePlainText(body.summary || titleCheck.value, 400),
        prompt: sanitizeMultilineText(body.prompt || body.summary || "", 1500),
        deliverableFormat: sanitizePlainText(body.deliverableFormat || "URL + Brief Rationale", 160),
        deadlineAt: typeof body.deadlineAt === "string" && body.deadlineAt ? body.deadlineAt : new Date(Date.now() + 30 * 86400000).toISOString(),
        status: ["open", "judging", "closed"].includes(body.status) ? body.status : "open",
        featured: Boolean(body.featured),
        prizeNote: sanitizePlainText(body.prizeNote || "Editorial feature & studio spotlight", 220),
        criteria: Array.isArray(body.criteria) ? body.criteria.map((c: unknown) => sanitizePlainText(c, 160)).filter(Boolean) : [],
      });
      res.status(201).json({ success: true, challenge });
    }
  );

  apiRouter.post(
    "/admin/culture/drops",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const body = req.body || {};
      const titleCheck = validateBoundedString(body.title, "title", { required: true, minLength: 4, maxLength: 160 });
      if (!titleCheck.ok) return res.status(400).json({ error: titleCheck.error });
      const drop = db.createCultureResourceDrop({
        slug: sanitizePlainText(body.slug, 90) || titleCheck.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        title: sanitizePlainText(titleCheck.value, 160),
        category: sanitizePlainText(body.category || "Operations", 80),
        track: body.track === "artist" || body.track === "brand" ? body.track : "all",
        summary: sanitizePlainText(body.summary || "", 400),
        format: sanitizePlainText(body.format || "Markdown Playbook (.md)", 60),
        deliverableItems: Array.isArray(body.deliverableItems)
          ? body.deliverableItems.map((d: unknown) => sanitizePlainText(d, 160)).filter(Boolean)
          : [],
        contentMarkdown: sanitizeMultilineText(body.contentMarkdown || `# ${titleCheck.value}\n`, 12000),
        featured: Boolean(body.featured),
        status: ["published", "draft", "archived"].includes(body.status) ? body.status : "published",
      });
      res.status(201).json({ success: true, drop });
    }
  );

  // ---- NATIVE PROMOTION ENGINE & ANALYTICS ADMIN ----
  apiRouter.get(
    "/admin/promotions",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      const promotions = db.getNativePromotions();
      const events = db.getNativePromotionEvents();
      const analytics = computePromotionAnalytics(promotions, events);
      res.json({ success: true, promotions, analytics });
    }
  );

  apiRouter.get(
    "/admin/promotions/analytics",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      const promotions = db.getNativePromotions();
      const events = db.getNativePromotionEvents();
      const analytics = computePromotionAnalytics(promotions, events);
      const totals = analytics.reduce(
        (acc, a) => {
          acc.impressions += a.impressions;
          acc.clicks += a.clicks;
          acc.dismissals += a.dismissals;
          acc.conversions += a.conversions;
          return acc;
        },
        { impressions: 0, clicks: 0, dismissals: 0, conversions: 0 }
      );
      res.json({ success: true, analytics, totals });
    }
  );

  apiRouter.post(
    "/admin/promotions",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const body = req.body || {};
      const nameCheck = validateBoundedString(body.name, "name", { required: true, minLength: 3, maxLength: 120 });
      if (!nameCheck.ok) return res.status(400).json({ error: nameCheck.error });
      const headlineCheck = validateBoundedString(body.headline, "headline", { required: true, minLength: 4, maxLength: 180 });
      if (!headlineCheck.ok) return res.status(400).json({ error: headlineCheck.error });

      const placement = VALID_PROMO_PLACEMENTS.has(String(body.placement))
        ? (body.placement as NativePromotionPlacement)
        : "editorial_native";
      const targetAudience: NativePromotionAudience =
        body.targetAudience === "artist" || body.targetAudience === "brand" ? body.targetAudience : "all";
      const ctaTargetType = ["signup_artist", "signup_brand", "workspace_tab", "membership", "external_safe"].includes(
        body.ctaTargetType
      )
        ? body.ctaTargetType
        : "signup_artist";

      let ctaTargetValue = sanitizePlainText(body.ctaTargetValue || "artist", 240);
      if (ctaTargetType === "external_safe") {
        const urlCheck = sanitizeExternalUrl(ctaTargetValue);
        if (!urlCheck.ok || !urlCheck.url) {
          return res.status(400).json({ error: urlCheck.error || "Invalid external URL" });
        }
        ctaTargetValue = urlCheck.url;
      }

      const promo = db.createNativePromotion({
        slug: sanitizePlainText(body.slug, 90) || nameCheck.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        name: sanitizePlainText(nameCheck.value, 120),
        disclosureLabel: sanitizePlainText(body.disclosureLabel || "KeedoHub Feature", 50),
        placement,
        targetAudience,
        eyebrow: sanitizePlainText(body.eyebrow || "KEEDOHUB STUDIO", 60),
        headline: sanitizePlainText(headlineCheck.value, 180),
        description: sanitizePlainText(body.description || "", 360),
        ctaLabel: sanitizePlainText(body.ctaLabel || "Get Started", 50),
        ctaTargetType,
        ctaTargetValue,
        priority: Math.max(1, Math.min(100, Number(body.priority) || 50)),
        maxImpressionsPerVisitor: Math.max(1, Math.min(50, Number(body.maxImpressionsPerVisitor) || 6)),
        suppressOnConversion: body.suppressOnConversion !== false,
        status: ["active", "paused", "scheduled", "archived"].includes(body.status) ? body.status : "active",
        startAt: typeof body.startAt === "string" && body.startAt ? body.startAt : undefined,
        endAt: typeof body.endAt === "string" && body.endAt ? body.endAt : undefined,
        tags: Array.isArray(body.tags) ? body.tags.map((t: unknown) => sanitizePlainText(t, 40)).filter(Boolean) : [],
        createdBy: req.user.email,
        updatedBy: req.user.email,
      });

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "NATIVE_PROMOTION_CREATED",
        targetType: "native_promotion",
        targetId: promo.id,
        targetName: promo.name,
        details: { placement: promo.placement, targetAudience: promo.targetAudience, status: promo.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.status(201).json({ success: true, promotion: promo });
    }
  );

  apiRouter.put(
    "/admin/promotions/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const existing = db.getNativePromotionById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Promotion campaign not found" });
      const body = req.body || {};
      const updates: Record<string, any> = { updatedBy: req.user.email };

      if (body.name !== undefined) updates.name = sanitizePlainText(body.name, 120);
      if (body.headline !== undefined) updates.headline = sanitizePlainText(body.headline, 180);
      if (body.description !== undefined) updates.description = sanitizePlainText(body.description, 360);
      if (body.eyebrow !== undefined) updates.eyebrow = sanitizePlainText(body.eyebrow, 60);
      if (body.disclosureLabel !== undefined) updates.disclosureLabel = sanitizePlainText(body.disclosureLabel, 50);
      if (body.ctaLabel !== undefined) updates.ctaLabel = sanitizePlainText(body.ctaLabel, 50);
      if (VALID_PROMO_PLACEMENTS.has(String(body.placement))) updates.placement = body.placement;
      if (["artist", "brand", "all"].includes(body.targetAudience)) updates.targetAudience = body.targetAudience;
      if (["active", "paused", "scheduled", "archived"].includes(body.status)) updates.status = body.status;
      if (typeof body.priority === "number") updates.priority = Math.max(1, Math.min(100, body.priority));
      if (typeof body.maxImpressionsPerVisitor === "number") {
        updates.maxImpressionsPerVisitor = Math.max(1, Math.min(50, body.maxImpressionsPerVisitor));
      }
      if (typeof body.suppressOnConversion === "boolean") updates.suppressOnConversion = body.suppressOnConversion;
      if (body.startAt !== undefined) updates.startAt = body.startAt || undefined;
      if (body.endAt !== undefined) updates.endAt = body.endAt || undefined;

      const updated = db.updateNativePromotion(existing.id, updates);

      db.createAdminAuditLog({
        adminUserId: req.user.id,
        adminEmail: req.user.email,
        adminName: req.user.fullName,
        adminRole: req.user.systemRole || "admin",
        action: "NATIVE_PROMOTION_UPDATED",
        targetType: "native_promotion",
        targetId: existing.id,
        targetName: updated?.name || existing.name,
        details: { status: updated?.status },
        ipAddress: req.ip || "127.0.0.1",
        result: "success",
      });

      res.json({ success: true, promotion: updated });
    }
  );

  apiRouter.delete(
    "/admin/promotions/:id",
    requireAuth,
    requireAdmin(["super_admin", "admin"]),
    (req: any, res: Response) => {
      const existing = db.getNativePromotionById(req.params.id);
      if (!existing) return res.status(404).json({ error: "Promotion campaign not found" });
      db.deleteNativePromotion(existing.id);
      res.json({ success: true });
    }
  );

  apiRouter.get(
    "/admin/culture/newsletter",
    requireAuth,
    requireAdmin(["super_admin", "admin", "support"]),
    (_req: any, res: Response) => {
      const subscribers = db.getNewsletterSubscribers();
      res.json({
        success: true,
        subscribers,
        activeCount: subscribers.filter((s) => s.status === "active").length,
      });
    }
  );
}
