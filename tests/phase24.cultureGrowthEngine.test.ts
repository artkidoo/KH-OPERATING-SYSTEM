import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase24-test-"));
const tempDbPath = path.join(tempDir, "phase24_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase24_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin24@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase24SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");
const { runDomainMigrations } = await import("../server/db/migrations");
const {
  computeRadarFreshness,
  computePromotionAnalytics,
  selectEligibleNativePromotions,
  CULTURE_FRANCHISES,
} = await import("../server/domain/cultureEngine");

let server: http.Server;
let baseUrl = "";
let adminToken = "";
let supportToken = "";
let artistToken = "";
let artistWorkspaceId = "";
let brandToken = "";
let brandWorkspaceId = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

describe("KEEDOHUB — PHASE 24: CULTURE, DISCOVERY & GROWTH ENGINE", () => {
  before(async () => {
    resetRateLimitBuckets();
    const store = new JsonStore(tempDbPath);
    setActiveStore(store);
    await db.init();
    await seedDevelopmentData();

    const app = await createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin24@keedohub.test",
        password: "Phase24SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    adminToken = superLogin.json.token;

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support24@keedohub.test",
        password: "SupportUser!2026",
        fullName: "Phase 24 Support",
        identityType: "artist",
      },
    });
    assert.equal(supportSignup.status, 201);
    const promoteSupport = await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: adminToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "support24@keedohub.test",
        password: "SupportUser!2026",
      },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist24@keedohub.test",
        password: "ArtistUser!2026",
        fullName: "Zola Sound",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    artistWorkspaceId = artistSignup.json.activeWorkspace.id;

    const brandSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "brand24@keedohub.test",
        password: "BrandUser!2026",
        fullName: "Verve Studio Labs",
        identityType: "artist",
      },
    });
    assert.equal(brandSignup.status, 201);
    brandToken = brandSignup.json.token;
    brandWorkspaceId = brandSignup.json.activeWorkspace.id;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe("1. Migration v19, Starter Seeds & Idempotency", () => {
    it("seeds Phase 24 franchises, radar items, challenges, drops, and promotions non-destructively", () => {
      const snap = db.getDatabaseSnapshot();
      assert.equal((snap.platform_settings as any).cultureGrowthInitialized_v19, true);
      assert.equal(CULTURE_FRANCHISES.length, 7);
      assert.ok(snap.cms_blog_posts.length >= 6);
      assert.ok(snap.cms_blog_posts.some((p) => p.franchise && p.coverImageKey));
      assert.ok((snap.culture_radar_items || []).length >= 5);
      assert.ok((snap.culture_challenges || []).length >= 2);
      assert.ok((snap.culture_resource_drops || []).length >= 4);
      assert.ok((snap.native_promotions || []).length >= 4);

      const clone = structuredClone(snap);
      const passOne = runDomainMigrations(clone);
      assert.equal(
        passOne.appliedSteps.includes("migrate_v19_culture_growth_engine"),
        false,
        "Migration v19 must not re-run once initialized"
      );
      const passTwo = runDomainMigrations(clone);
      assert.ok(passTwo.version >= 19, "Migration v19 report version must be >= 19");
      assert.equal(passTwo.changed, false, `Migration must remain idempotent (got steps: ${passTwo.appliedSteps.join(",")})`);
    });

    it("exposes live Phase 24 public discovery bundle and homepage promo highlights", async () => {
      const feedRes = await apiFetch("/api/public/culture/feed");
      assert.equal(feedRes.status, 200);
      assert.equal(feedRes.json.franchises.length, 6);
      assert.equal(feedRes.json.franchises.some((f: any) => f.id === "fix_this_brand"), false);
      assert.ok(feedRes.json.posts.length >= 6);
      assert.ok(feedRes.json.radar.length >= 5);
      assert.ok(feedRes.json.challenges.length >= 1);
      assert.equal(feedRes.json.challenges.some((c: any) => c.track === "brand" || c.franchiseId === "fix_this_brand"), false);
      assert.ok(feedRes.json.drops.length >= 4);
      assert.ok(Array.isArray(feedRes.json.recommended));

      const homeRes = await apiFetch("/api/public/homepage");
      assert.equal(homeRes.status, 200);
      assert.ok(Array.isArray(homeRes.json.sharedContent.featuredPromotions));
      assert.ok(Array.isArray(homeRes.json.sharedContent.radarHighlights));
    });
  });

  describe("2. Editorial Visibility, Workflow Stages, AI Assist, Repurpose & XSS Sanitization", () => {
    let createdPostId = "";
    const scheduledSlug = `scheduled-future-essay-${Date.now()}`;
    const publishedSlug = `autopsy-clean-essay-${Date.now()}`;

    it("enforces XSS sanitization, rejects unsafe source URLs, and hides non-public or scheduled posts", async () => {
      const badSource = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Bad Source Article",
          subtitle: "Should be sanitized or rejected",
          sources: [{ label: "Evil", url: "javascript:alert(1)" }],
          status: "draft",
        },
      });
      assert.equal(badSource.status, 201);
      // javascript: URL must be dropped by buildSourceCitationList
      assert.equal((badSource.json.post.sources || []).length, 0);

      const createRes = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: adminToken,
        body: {
          slug: scheduledSlug,
          title: "<script>alert('xss')</script>Anatomy of Clean Release Packaging",
          subtitle: "<b>Structured</b> editorial test summary",
          pillar: "artist",
          pillarLabel: "Artist Release Craft",
          franchise: "the_creative_autopsy",
          editorialStage: "idea",
          contentType: "case_study",
          coverImageKey: "creative_autopsy",
          excerpt: "Inspecting layout discipline without visual noise.",
          content: [
            "<script>bad()</script>First real paragraph on visual contrast.",
            "Second paragraph covering file preparation.",
          ],
          takeaways: ["Protect clean typography spacing."],
          sources: [
            { label: "Verified Official Spec", url: "https://artists.spotify.com/help" },
          ],
          status: "draft",
        },
      });
      assert.equal(createRes.status, 201);
      createdPostId = createRes.json.post.id;
      assert.doesNotMatch(createRes.json.post.title, /<script>/i);
      assert.doesNotMatch(createRes.json.post.content.join(" "), /<script>/i);
      assert.equal(createRes.json.post.sources.length, 1);

      // Must NOT appear publicly while in idea/draft
      const hiddenDraft = await apiFetch(`/api/public/culture/articles/${scheduledSlug}`);
      assert.equal(hiddenDraft.status, 404);

      // Transition to future scheduled -> must remain hidden publicly and excluded from sitemap
      const futureIso = new Date(Date.now() + 3 * 86400000).toISOString();
      const schedRes = await apiFetch(`/api/admin/cms/blog/${createdPostId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { stage: "scheduled", scheduledFor: futureIso, note: "Scheduled for next week" },
      });
      assert.equal(schedRes.status, 200);
      assert.equal(schedRes.json.post.editorialStage, "scheduled");

      const hiddenScheduled = await apiFetch(`/api/public/culture/articles/${scheduledSlug}`);
      assert.equal(hiddenScheduled.status, 404);
      const sitemapScheduled = await apiFetch("/sitemap.xml");
      assert.doesNotMatch(sitemapScheduled.text, new RegExp(scheduledSlug));

      // Update slug & transition to published -> appears in public feed, article route & sitemap
      await apiFetch(`/api/admin/cms/blog/${createdPostId}`, {
        method: "PUT",
        token: adminToken,
        body: { slug: publishedSlug, scheduledFor: "" },
      });
      const pubTrans = await apiFetch(`/api/admin/cms/blog/${createdPostId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { stage: "published", note: "Approved after editorial review" },
      });
      assert.equal(pubTrans.status, 200);
      assert.equal(pubTrans.json.post.status, "published");

      const articleRes = await apiFetch(`/api/public/culture/articles/${publishedSlug}`);
      assert.equal(articleRes.status, 200);
      assert.equal(articleRes.json.article.id, createdPostId);
      assert.ok(Array.isArray(articleRes.json.relatedArticles));

      const sitemapPub = await apiFetch("/sitemap.xml");
      assert.match(sitemapPub.text, new RegExp(`/journal/${publishedSlug}`));
    });

    it("generates Repurpose Kits and AI Editorial Assist drafts with human review required", async () => {
      const assistRes = await apiFetch("/api/admin/cms/editorial-assist", {
        method: "POST",
        token: adminToken,
        body: {
          mode: "headline_options",
          topic: "Independent Label Release Budgets",
          franchise: "creative_futures",
          track: "artist",
        },
      });
      assert.equal(assistRes.status, 200);
      assert.equal(assistRes.json.assist.reviewRequired, true);
      assert.equal(assistRes.json.assist.source, "editorial_engine");
      assert.ok(assistRes.json.assist.output.headlines.length >= 3);

      const repurposeRes = await apiFetch(`/api/admin/cms/blog/${createdPostId}/repurpose`, {
        method: "POST",
        token: adminToken,
      });
      assert.equal(repurposeRes.status, 200);
      assert.ok(repurposeRes.json.repurposedAssets.carouselSlides.length >= 4);
      assert.ok(repurposeRes.json.repurposedAssets.shortFormScript.length > 20);
      assert.ok(repurposeRes.json.repurposedAssets.newsletterSummary.length > 20);
    });

    it("enforces RBAC: support & customer cannot mutate editorial lifecycle or promotions", async () => {
      const supportTrans = await apiFetch(`/api/admin/cms/blog/${createdPostId}/transition`, {
        method: "POST",
        token: supportToken,
        body: { stage: "archived" },
      });
      assert.equal(supportTrans.status, 403);

      const artistAssist = await apiFetch("/api/admin/cms/editorial-assist", {
        method: "POST",
        token: artistToken,
        body: { mode: "brief", topic: "Unauthorized" },
      });
      assert.equal(artistAssist.status, 403);

      const supportOverview = await apiFetch("/api/admin/culture/overview", {
        token: supportToken,
      });
      assert.equal(supportOverview.status, 200);
    });
  });

  describe("3. Creative Radar Verification, Freshness & Expiration Sweep", () => {
    it("computes freshness accurately, validates external source URLs, and sweeps expired items", async () => {
      const now = Date.now();
      assert.equal(
        computeRadarFreshness({
          status: "active",
          verifiedAt: new Date(now - 2 * 86400000).toISOString(),
          expiresAt: new Date(now + 20 * 86400000).toISOString(),
        }, now),
        "verified_fresh"
      );
      assert.equal(
        computeRadarFreshness({
          status: "active",
          verifiedAt: new Date(now - 2 * 86400000).toISOString(),
          expiresAt: new Date(now + 2 * 86400000).toISOString(),
        }, now),
        "expiring_soon"
      );
      assert.equal(
        computeRadarFreshness({
          status: "active",
          verifiedAt: new Date(now - 40 * 86400000).toISOString(),
        }, now),
        "verify_soon"
      );
      assert.equal(
        computeRadarFreshness({
          status: "active",
          verifiedAt: new Date(now - 2 * 86400000).toISOString(),
          expiresAt: new Date(now - 1000).toISOString(),
        }, now),
        "expired"
      );

      // Unsafe source URL rejected
      const badRadar = await apiFetch("/api/admin/culture/radar", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Broken Signal",
          category: "opportunity",
          track: "artist",
          summary: "Should fail because URL protocol is invalid.",
          sourceName: "Bad Source",
          sourceUrl: "ftp://invalid.example.com/file",
        },
      });
      assert.equal(badRadar.status, 400);

      // Create radar item already past expiry -> expire-stale marks it expired and excludes from public
      const expiredRadar = await apiFetch("/api/admin/culture/radar", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Past Deadline Open Call",
          category: "opportunity",
          track: "artist",
          summary: "Grant window already closed yesterday and should auto-expire.",
          sourceName: "Independent Arts Council",
          sourceUrl: "https://example.org/open-call",
          expiresAt: new Date(Date.now() - 86400000).toISOString(),
        },
      });
      assert.equal(expiredRadar.status, 201);
      const expiredId = expiredRadar.json.item.id;

      const sweepRes = await apiFetch("/api/admin/culture/radar/expire-stale", {
        method: "POST",
        token: adminToken,
      });
      assert.equal(sweepRes.status, 200);
      assert.ok(sweepRes.json.expiredCount >= 1);

      const pubRadar = await apiFetch("/api/public/culture/radar");
      assert.equal(pubRadar.status, 200);
      assert.equal(
        pubRadar.json.items.some((r: any) => r.id === expiredId),
        false,
        "Expired radar entry must not appear publicly"
      );
    });
  });

  describe("4. Community Submissions, Consent Guards & Portfolio Promotion", () => {
    it("requires originality consent and enforces publish consent before promoting to portfolio draft", async () => {
      const missingRights = await apiFetch("/api/public/culture/submissions", {
        method: "POST",
        body: {
          submissionType: "fix_this_brand",
          submitterName: "Test Studio",
          submitterEmail: "studio@example.com",
          title: "Unconsented Entry",
          summary: "Submitting without rights checkbox must be rejected.",
          consentOriginalRights: false,
          consentPublishFeature: true,
        },
      });
      assert.equal(missingRights.status, 400);

      // Submit WITHOUT publish consent
      const noPubConsent = await apiFetch("/api/public/culture/submissions", {
        method: "POST",
        body: {
          submissionType: "editorial_pitch",
          identityTrack: "brand",
          submitterName: "Private Founder",
          submitterEmail: "founder@example.com",
          title: "Private Pitch Without Public Consent",
          summary: "Want private feedback only, do not promote to public portfolio.",
          consentOriginalRights: true,
          consentPublishFeature: false,
        },
      });
      assert.equal(noPubConsent.status, 201);
      const privateSubId = noPubConsent.json.submission.id;

      const illegalPromote = await apiFetch(`/api/admin/culture/submissions/${privateSubId}`, {
        method: "PATCH",
        token: adminToken,
        body: { promoteToPortfolio: true },
      });
      assert.equal(illegalPromote.status, 400);

      // Submit WITH both originality and publish consent
      const fullConsent = await apiFetch("/api/public/culture/submissions", {
        method: "POST",
        body: {
          submissionType: "creative_challenge",
          identityTrack: "artist",
          submitterName: "Zola Sound",
          submitterEmail: "zola@example.com",
          title: "Minimalist Vinyl Sleeve Typographic Study",
          summary: "Original cover direction created for KH Creative Challenge.",
          details: "Designed in editorial grid with high-contrast monochrome ink and release typography.",
          externalUrl: "https://example.com/zola-sleeve-study",
          consentOriginalRights: true,
          consentPublishFeature: true,
        },
      });
      assert.equal(fullConsent.status, 201);
      const featureSubId = fullConsent.json.submission.id;

      const promoteOk = await apiFetch(`/api/admin/culture/submissions/${featureSubId}`, {
        method: "PATCH",
        token: adminToken,
        body: { status: "approved", promoteToPortfolio: true, moderatorNote: "Strong typographic restraint" },
      });
      assert.equal(promoteOk.status, 200);
      assert.equal(promoteOk.json.submission.status, "featured");
      assert.ok(promoteOk.json.promotedPortfolio);
      assert.equal(promoteOk.json.promotedPortfolio.status, "draft");
    });
  });

  describe("5. Creative Drops & All 6 Interactive Public Tools + Workspace Save Isolation", () => {
    it("downloads Creative Drops markdown and increments persistent download counter", async () => {
      const listRes = await apiFetch("/api/public/culture/drops");
      assert.equal(listRes.status, 200);
      const targetDrop = listRes.json.drops[0];
      const beforeCount = targetDrop.downloadCount || 0;

      const dlRes = await apiFetch(`/api/public/culture/drops/${targetDrop.slug}/download`, {
        method: "POST",
      });
      assert.equal(dlRes.status, 200);
      assert.match(dlRes.json.filename, /\.md$/);
      assert.ok(dlRes.json.contentMarkdown.length > 40);
      assert.equal(dlRes.json.drop.downloadCount, beforeCount + 1);
    });

    it("runs all 6 interactive tools unauthenticated and saves cleanly into authorized workspaces only", async () => {
      const toolPayloads: Array<{ toolId: string; input: Record<string, any> }> = [
        {
          toolId: "brand_audit",
          input: { name: "Kairo Goods", positioning: "Architectural leather goods for Lagos & London commuters", audience: "Design-conscious founders", visualClarity: 4, messagingClarity: 3, documentReadiness: 5 },
        },
        {
          toolId: "release_planner",
          input: { name: "Midnight Signal EP", releaseDate: "2027-03-20", stageCount: 5 },
        },
        {
          toolId: "creative_brief_builder",
          input: { name: "Autumn Lookbook Shoot", deliverable: "Editorial Lookbook + 4 Motion Cutdowns", objective: "Clarify silhouette craft before wholesale buyer pitch", audience: "Boutique retail buyers", tone: "Restrained architectural warmth" },
        },
        {
          toolId: "content_idea_engine",
          input: { track: "artist", topic: "Acoustic Stem Sessions", platform: "YouTube & Reels" },
        },
        {
          toolId: "creative_direction_builder",
          input: { name: "Solaris Audio", mood: "Matte Monochrome Studio", palette: "Obsidian #0B0B0B, Chalk #FAF9F6, Signal Red #FF1E1E", typography: "Display Serif + Monospace" },
        },
        {
          toolId: "campaign_planner",
          input: { name: "Q2 Brand Launch", goal: "Drive qualified discovery briefs", weeks: 6, channels: "KH Journal, LinkedIn, Direct" },
        },
      ];

      for (const payload of toolPayloads) {
        const res = await apiFetch("/api/public/culture/tools/run", {
          method: "POST",
          body: payload,
        });
        assert.equal(res.status, 200, `${payload.toolId} must succeed publicly`);
        assert.equal(res.json.result.toolId, payload.toolId);
        assert.ok(res.json.result.sections.length >= 1);
        assert.ok(res.json.result.exportMarkdown.length > 20);
      }

      // Unauthenticated save blocked -> 401
      const unauthSave = await apiFetch(`/api/workspaces/${artistWorkspaceId}/culture/tools/save`, {
        method: "POST",
        body: { toolId: "release_planner", input: { name: "Blocked" } },
      });
      assert.equal(unauthSave.status, 401);

      // Cross-tenant save (another Artist workspace) -> 403/404
      const crossSave = await apiFetch(`/api/workspaces/${artistWorkspaceId}/culture/tools/save`, {
        method: "POST",
        token: brandToken,
        body: { toolId: "brand_audit", input: { name: "Intruder" } },
      });
      assert.ok(crossSave.status === 403 || crossSave.status === 404);

      // Authorized save creates real workspace project & brand memory / content items
      const artistSave = await apiFetch(`/api/workspaces/${artistWorkspaceId}/culture/tools/save`, {
        method: "POST",
        token: artistToken,
        body: { toolId: "release_planner", input: { name: "Zola Single", releaseDate: "2027-04-01" } },
      });
      assert.equal(artistSave.status, 201);
      assert.equal(artistSave.json.savedEntityType, "project");
      assert.ok(artistSave.json.savedEntity.id);

      const brandSave = await apiFetch(`/api/workspaces/${brandWorkspaceId}/culture/tools/save`, {
        method: "POST",
        token: brandToken,
        body: { toolId: "creative_direction_builder", input: { name: "Verve Direction" } },
      });
      assert.equal(brandSave.status, 201);
      assert.equal(brandSave.json.savedEntityType, "creative_memory_item");
    });
  });

  describe("6. Native Promotion Engine: Targeting, Frequency Caps, Suppression & Deduplicated Analytics", () => {
    it("respects audience targeting, daily impression deduplication, frequency capping, dismissal & conversion suppression", async () => {
      // Create a controlled promotion with maxImpressionsPerVisitor = 2
      const createPromo = await apiFetch("/api/admin/promotions", {
        method: "POST",
        token: adminToken,
        body: {
          name: "Phase 24 Test Artist Promo",
          disclosureLabel: "KeedoHub Feature",
          placement: "editorial_native",
          targetAudience: "artist",
          eyebrow: "ARTIST RELEASE OS",
          headline: "Turn this playbook into your live release checklist",
          description: "Track cover artwork, credits, and DSP pitches inside KeedoHub.",
          ctaLabel: "Start Artist Workspace",
          ctaTargetType: "signup_artist",
          ctaTargetValue: "artist",
          priority: 99,
          maxImpressionsPerVisitor: 2,
          suppressOnConversion: true,
          status: "active",
        },
      });
      assert.equal(createPromo.status, 201);
      const promoId = createPromo.json.promotion.id;

      // Brand audience should NOT receive an artist-targeted promo
      const brandEligible = await apiFetch("/api/public/promotions/eligible?placement=editorial_native&audience=brand&visitorKey=vis_brand_1");
      assert.equal(brandEligible.status, 200);
      assert.equal(brandEligible.json.promotions.some((p: any) => p.id === promoId), false);

      // Artist audience SHOULD receive it
      const visitorKey = `vis_artist_${Date.now()}`;
      const artistEligible = await apiFetch(`/api/public/promotions/eligible?placement=editorial_native&audience=artist&visitorKey=${visitorKey}`);
      assert.equal(artistEligible.status, 200);
      assert.equal(artistEligible.json.promotions[0].id, promoId);

      // Record duplicate impressions on same day -> analytics counts only 1 unique impression
      await apiFetch("/api/public/promotions/events", {
        method: "POST",
        body: { campaignId: promoId, placement: "editorial_native", eventType: "impression", visitorKey },
      });
      await apiFetch("/api/public/promotions/events", {
        method: "POST",
        body: { campaignId: promoId, placement: "editorial_native", eventType: "impression", visitorKey },
      });
      await apiFetch("/api/public/promotions/events", {
        method: "POST",
        body: { campaignId: promoId, placement: "editorial_native", eventType: "click", visitorKey },
      });
      await apiFetch("/api/public/promotions/events", {
        method: "POST",
        body: { campaignId: promoId, placement: "editorial_native", eventType: "signup", visitorKey },
      });

      const analyticsRes = await apiFetch("/api/admin/promotions/analytics", {
        token: supportToken,
      });
      assert.equal(analyticsRes.status, 200);
      const stat = analyticsRes.json.analytics.find((a: any) => a.campaignId === promoId);
      assert.ok(stat);
      assert.equal(stat.impressions, 1, "Duplicate same-day impressions by same visitor must be deduplicated");
      assert.equal(stat.clicks, 1);
      assert.equal(stat.conversions, 1);
      assert.equal(stat.ctrPercent, 100);

      // Because visitor converted and suppressOnConversion is true, promo is now suppressed for that visitor
      const afterConversion = await apiFetch(`/api/public/promotions/eligible?placement=editorial_native&audience=artist&visitorKey=${visitorKey}`);
      assert.equal(afterConversion.json.promotions.some((p: any) => p.id === promoId), false);

      // Dismissal suppression for another visitor
      const visitorTwo = `vis_dismiss_${Date.now()}`;
      await apiFetch("/api/public/promotions/events", {
        method: "POST",
        body: { campaignId: promoId, placement: "editorial_native", eventType: "dismiss", visitorKey: visitorTwo },
      });
      const afterDismiss = await apiFetch(`/api/public/promotions/eligible?placement=editorial_native&audience=artist&visitorKey=${visitorTwo}`);
      assert.equal(afterDismiss.json.promotions.some((p: any) => p.id === promoId), false);

      // Unit check for frequency capping across 2 distinct days
      const syntheticEvents = [
        { id: "e1", campaignId: promoId, placement: "editorial_native" as const, eventType: "impression" as const, visitorKey: "cap_vis", dayKey: "2026-09-01", createdAt: "2026-09-01T10:00:00Z" },
        { id: "e2", campaignId: promoId, placement: "editorial_native" as const, eventType: "impression" as const, visitorKey: "cap_vis", dayKey: "2026-09-02", createdAt: "2026-09-02T10:00:00Z" },
      ];
      const promoRecord = db.getNativePromotionById(promoId)!;
      const capped = selectEligibleNativePromotions([promoRecord], syntheticEvents, {
        placement: "editorial_native",
        audience: "artist",
        visitorKey: "cap_vis",
      });
      assert.equal(capped.length, 0, "Frequency cap maxImpressionsPerVisitor=2 must suppress after 2 unique days");

      // Alert logic sanity check
      const syntheticManyEvents = Array.from({ length: 26 }, (_, idx) => ({
        id: `ei_${idx}`,
        campaignId: promoId,
        placement: "editorial_native" as const,
        eventType: "impression" as const,
        visitorKey: `u_${idx}`,
        dayKey: "2026-09-03",
        createdAt: "2026-09-03T10:00:00Z",
      }));
      const withAlerts = computePromotionAnalytics([promoRecord], syntheticManyEvents);
      assert.ok(withAlerts[0].alerts.some((al) => al.includes("Underperforming CTR")));
    });
  });

  describe("7. Newsletter Subscriptions, Unsubscribe & Authenticated Reader Preferences", () => {
    it("subscribes, immediately unsubscribes by token, and syncs user preferences & recommendations", async () => {
      const subRes = await apiFetch("/api/public/culture/newsletter/subscribe", {
        method: "POST",
        body: {
          email: "reader24@example.com",
          name: "Culture Reader",
          frequency: "weekly",
          preferredTrack: "artist",
          followedFranchises: ["next_up", "opportunity_radar"],
        },
      });
      assert.equal(subRes.status, 201);
      assert.equal(subRes.json.subscriber.status, "active");
      const token = subRes.json.subscriber.unsubscribeToken;
      assert.ok(token);

      const unsubRes = await apiFetch("/api/public/culture/newsletter/unsubscribe", {
        method: "POST",
        body: { token },
      });
      assert.equal(unsubRes.status, 200);
      assert.equal(unsubRes.json.status, "unsubscribed");

      // Authenticated user preferences + explainable recommendations
      const prefPut = await apiFetch("/api/culture/preferences", {
        method: "PUT",
        token: artistToken,
        body: {
          savedArticleSlugs: ["post-release-momentum-strategy"],
          followedFranchises: ["the_creative_autopsy", "creative_futures"],
          weeklyDigestOptIn: true,
          digestFrequency: "weekly",
        },
      });
      assert.equal(prefPut.status, 200);
      assert.deepEqual(prefPut.json.preferences.followedFranchises, ["the_creative_autopsy", "creative_futures"]);

      const recRes = await apiFetch("/api/culture/recommendations?identity=artist", {
        token: artistToken,
      });
      assert.equal(recRes.status, 200);
      assert.ok(recRes.json.recommended.length > 0);
      assert.ok(recRes.json.recommended.every((r: any) => typeof r.whyRecommended === "string" && r.whyRecommended.length > 5));
    });
  });
});
