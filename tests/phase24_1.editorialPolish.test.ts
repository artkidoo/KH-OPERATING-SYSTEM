import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase24_1-test-"));
const tempDbPath = path.join(tempDir, "phase24_1_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase24_1_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin241@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase241SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");
const { runDomainMigrations } = await import("../server/db/migrations");
const { buildDeterministicEditorialSvg, sanitizeBlogCoverUrl } = await import("../server/domain/cultureEngine");

let server: http.Server;
let baseUrl = "";
let adminToken = "";
let supportToken = "";
let artistToken = "";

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

describe("KEEDOHUB — PHASE 24.1: KH / CULTURE EDITORIAL EXPERIENCE & POLISH", () => {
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
        email: "superadmin241@keedohub.test",
        password: "Phase241SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    adminToken = superLogin.json.token;

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support241@keedohub.test",
        password: "SupportUser!2026",
        fullName: "Phase 24.1 Support",
        identityType: "artist",
      },
    });
    assert.equal(supportSignup.status, 201);
    const promote = await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: adminToken,
      body: { systemRole: "support" },
    });
    assert.equal(promote.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "support241@keedohub.test",
        password: "SupportUser!2026",
      },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist241@keedohub.test",
        password: "ArtistUser!2026",
        fullName: "Nia Echo",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe("1. Migration v20 Idempotency & Public Payload Sanitization", () => {
    it("initializes article_view_events cleanly and stays idempotent across re-runs", () => {
      const snap = db.getDatabaseSnapshot();
      assert.ok(Array.isArray(snap.article_view_events));
      assert.ok(snap.cms_blog_posts.length >= 6);
      assert.ok(snap.cms_blog_posts.every((p) => typeof p.viewCount === "number" && typeof p.uniqueViewCount === "number"));

      const clone = structuredClone(snap);
      const passOne = runDomainMigrations(clone);
      assert.equal(passOne.appliedSteps.includes("migrate_v20_editorial_polish"), false);
      const passTwo = runDomainMigrations(clone);
      assert.ok(passTwo.version >= 20);
      assert.equal(passTwo.changed, false);
    });

    it("strips internal admin metadata from /api/public/blog, /api/public/culture/feed, and article detail", async () => {
      const targetPost = db.getCmsBlogPosts(true)[0];
      assert.ok(targetPost);

      const repurposeRes = await apiFetch(`/api/admin/cms/blog/${targetPost.id}/repurpose`, {
        method: "POST",
        token: adminToken,
      });
      assert.equal(repurposeRes.status, 200);

      const feedRes = await apiFetch("/api/public/culture/feed");
      assert.equal(feedRes.status, 200);
      for (const post of feedRes.json.posts) {
        assert.equal("updatedBy" in post, false, "Public feed must strip updatedBy");
        assert.equal("revisionHistory" in post, false, "Public feed must strip revisionHistory");
        assert.equal("repurposedAssets" in post, false, "Public feed must strip repurposedAssets");
        assert.equal(post.status, "published");
      }

      const legacyBlog = await apiFetch("/api/public/blog");
      assert.equal(legacyBlog.status, 200);
      for (const post of legacyBlog.json.posts) {
        assert.equal("updatedBy" in post, false);
        assert.equal("revisionHistory" in post, false);
        assert.equal("repurposedAssets" in post, false);
      }

      const detailRes = await apiFetch(`/api/public/culture/articles/${targetPost.slug}`);
      assert.equal(detailRes.status, 200);
      assert.equal("updatedBy" in detailRes.json.article, false);
      assert.equal("revisionHistory" in detailRes.json.article, false);
      assert.equal("repurposedAssets" in detailRes.json.article, false);
    });
  });

  describe("2. Admin Cover Upload Validation, Precedence & Deterministic SVG Thumbnails", () => {
    const validPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    let customCoverSlug = `editorial-cover-test-${Date.now()}`;
    let draftSlug = `editorial-draft-svg-${Date.now()}`;

    it("enforces strict RBAC on blog mutations and sanitizes/validates coverImageUrl", async () => {
      const unauth = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        body: { title: "Blocked" },
      });
      assert.equal(unauth.status, 401);

      const custForbidden = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: artistToken,
        body: { title: "Blocked Customer" },
      });
      assert.equal(custForbidden.status, 403);

      const supportForbidden = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: supportToken,
        body: { title: "Blocked Support" },
      });
      assert.equal(supportForbidden.status, 403);

      assert.equal(sanitizeBlogCoverUrl("javascript:alert(1)").ok, false);
      assert.equal(sanitizeBlogCoverUrl("data:image/svg+xml;base64,PHN2Zz4=").ok, false);
      assert.equal(sanitizeBlogCoverUrl(validPngDataUrl).ok, true);
      assert.equal(sanitizeBlogCoverUrl(validPngDataUrl).url, validPngDataUrl);
      assert.equal(sanitizeBlogCoverUrl("https://cdn.example.com/cover.jpg").url, "https://cdn.example.com/cover.jpg");

      const badUrl = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Unsafe SVG Cover",
          subtitle: "Should be rejected",
          coverImageUrl: "data:image/svg+xml;base64,PHN2Zz4=",
          status: "published",
        },
      });
      assert.equal(badUrl.status, 400);

      const badJs = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: adminToken,
        body: {
          title: "Unsafe JS Cover",
          subtitle: "Should be rejected",
          coverImageUrl: "javascript:alert(1)",
          status: "published",
        },
      });
      assert.equal(badJs.status, 400);
    });

    it("persists custom covers + captions, generates safe deterministic SVG thumbnails, and protects drafts", async () => {
      const created = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: adminToken,
        body: {
          slug: customCoverSlug,
          title: "Precision Press & Vinyl Monograph",
          subtitle: "Testing safe XML escaping & uploaded artwork precedence.",
          excerpt: "Concise excerpt for grid cards.",
          pillar: "artist",
          pillarLabel: "Artist Release Craft",
          franchise: "the_creative_autopsy",
          thumbnailStyle: "generated",
          coverImageUrl: validPngDataUrl,
          coverCaption: "Studio Plate 04 — Physical Packaging Grid",
          content: [
            "Clean hierarchy separates signal from visual clutter across every press asset.",
            "Teams save hours when specifications remain clear from briefing through delivery.",
          ],
          status: "published",
        },
      });
      assert.equal(created.status, 201);
      assert.equal(created.json.post.coverImageUrl, validPngDataUrl);
      assert.equal(created.json.post.coverCaption, "Studio Plate 04 — Physical Packaging Grid");
      assert.equal(created.json.post.thumbnailStyle, "generated");

      const svgRes = await apiFetch(`/api/public/culture/thumbnail/${customCoverSlug}.svg`);
      assert.equal(svgRes.status, 200);
      assert.match(svgRes.headers.get("content-type") || "", /image\/svg\+xml/i);
      assert.equal(svgRes.headers.get("x-content-type-options"), "nosniff");
      assert.match(svgRes.text, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
      assert.match(svgRes.text, /Precision Press &amp; Vinyl Monograph/);

      const draftRes = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: adminToken,
        body: {
          slug: draftSlug,
          title: "Private Draft Preview Story",
          subtitle: "Must not leak via public thumbnail endpoint.",
          status: "draft",
        },
      });
      assert.equal(draftRes.status, 201);

      const publicDraftSvg = await apiFetch(`/api/public/culture/thumbnail/${draftSlug}.svg`);
      assert.equal(publicDraftSvg.status, 404);

      const adminPreviewSvg = await apiFetch(`/api/public/culture/thumbnail/${draftSlug}.svg?preview=1`, {
        token: adminToken,
      });
      assert.equal(adminPreviewSvg.status, 200);
      assert.match(adminPreviewSvg.text, /Private Draft Preview Story/);

      const deterministicSvg = buildDeterministicEditorialSvg({
        slug: "sample-story",
        title: "Architectural <Signal> & Form",
        franchise: "creative_futures",
        pillarLabel: "Design Futures",
      });
      assert.match(deterministicSvg, /Architectural &lt;Signal&gt; &amp; Form/);
      assert.match(deterministicSvg, /preserveAspectRatio="xMidYMid meet"/);

      const longTitleSvg = buildDeterministicEditorialSvg({
        slug: "long-title-regression",
        title: "How Independent Music Artists Turn Release Launch Rooms Into Multi-Quarter Career Momentum",
        franchise: "next_up",
        pillarLabel: "Artist Release Craft",
      });
      assert.match(longTitleSvg, /Multi-Quarter/);
      assert.match(longTitleSvg, /Momentum/);
    });
  });

  describe("3. Honest Persistent View Counter & Deduplication", () => {
    it("increments viewCount persistently for distinct readers, throttles repeats, and ignores admin/preview", async () => {
      const slug = `view-counter-essay-${Date.now()}`;
      const createRes = await apiFetch("/api/admin/cms/blog", {
        method: "POST",
        token: adminToken,
        body: {
          slug,
          title: "Signal Economics for Creative Founders",
          subtitle: "Measuring real attention honestly without synthetic numbers.",
          pillar: "brand",
          pillarLabel: "Brand Systems",
          franchise: "creative_business",
          content: ["Real engagement begins with transparent editorial accounting."],
          status: "published",
        },
      });
      assert.equal(createRes.status, 201);
      const initialUpdatedAt = createRes.json.post.updatedAt;
      assert.equal(createRes.json.post.viewCount, 0);
      assert.equal(createRes.json.post.uniqueViewCount, 0);

      // Admin preview view must NOT count
      const adminView = await apiFetch(`/api/public/culture/articles/${slug}/view`, {
        method: "POST",
        token: adminToken,
        body: { visitorKey: "vis_admin_test", preview: true },
      });
      assert.equal(adminView.status, 200);
      assert.equal(adminView.json.recorded, false);
      assert.equal(adminView.json.viewCount, 0);

      // Reader A first view -> counts as 1 view, 1 unique
      const readerA1 = await apiFetch(`/api/public/culture/articles/${slug}/view`, {
        method: "POST",
        body: { visitorKey: "vis_reader_a_241" },
      });
      assert.equal(readerA1.status, 200);
      assert.equal(readerA1.json.recorded, true);
      assert.equal(readerA1.json.viewCount, 1);
      assert.equal(readerA1.json.uniqueViewCount, 1);

      // Reader A immediate repeat -> throttled within 15 min window
      const readerA2 = await apiFetch(`/api/public/culture/articles/${slug}/view`, {
        method: "POST",
        body: { visitorKey: "vis_reader_a_241" },
      });
      assert.equal(readerA2.status, 200);
      assert.equal(readerA2.json.recorded, false);
      assert.equal(readerA2.json.viewCount, 1);
      assert.equal(readerA2.json.uniqueViewCount, 1);

      // Reader B first view -> increments to 2 views, 2 unique
      const readerB1 = await apiFetch(`/api/public/culture/articles/${slug}/view`, {
        method: "POST",
        body: { visitorKey: "vis_reader_b_241" },
      });
      assert.equal(readerB1.status, 200);
      assert.equal(readerB1.json.recorded, true);
      assert.equal(readerB1.json.viewCount, 2);
      assert.equal(readerB1.json.uniqueViewCount, 2);

      // Persisted in article detail and feed without altering updatedAt
      const articleAfter = await apiFetch(`/api/public/culture/articles/${slug}`);
      assert.equal(articleAfter.status, 200);
      assert.equal(articleAfter.json.article.viewCount, 2);
      assert.equal(articleAfter.json.article.uniqueViewCount, 2);
      assert.equal(articleAfter.json.article.updatedAt, initialUpdatedAt);
    });
  });

  describe("4. Editorial Frontend Quality, Separation & SEO Guards", () => {
    it("separates public Journal/Reader UI from Admin CMS, integrates shared thumbnails/share bar, and wires dynamic OG images", () => {
      const journalSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/pages/JournalPage.tsx"), "utf8");
      const readerSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/culture/CultureArticleView.tsx"), "utf8");
      const seoSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/seo/SeoHead.tsx"), "utf8");
      const cmsAdminSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/admin/CmsAdminTab.tsx"), "utf8");
      const studioAdminSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/admin/CultureGrowthStudio.tsx"), "utf8");

      // Public surfaces must NOT contain CMS / AI drafting UI
      for (const forbidden of [
        "AI Editorial Assist",
        "Repurpose Kit",
        "Publish & Schedule",
        "Native Promotion Engine",
        "editorial-assist",
      ]) {
        assert.equal(journalSrc.includes(forbidden), false, `JournalPage must not expose admin string: ${forbidden}`);
        assert.equal(readerSrc.includes(forbidden), false, `CultureArticleView must not expose admin string: ${forbidden}`);
      }

      // Magazine grid, card, thumbnail, pagination, loading/error/empty states
      assert.equal(journalSrc.includes("EditorialThumbnail"), true);
      assert.equal(journalSrc.includes("EditorialArticleCard"), true);
      assert.equal(journalSrc.includes("PAGE_INCREMENT"), true);
      assert.equal(journalSrc.includes("Reset All Filters"), true);
      assert.equal(journalSrc.includes("Retry Live Feed"), true);

      // Reader view counter & sharing integration
      assert.equal(readerSrc.includes("recordCultureArticleView"), true);
      assert.equal(readerSrc.includes("EditorialShareBar"), true);
      assert.equal(readerSrc.includes("EditorialThumbnail"), true);

      // SEO dynamic article OG image
      assert.equal(seoSrc.includes("/api/public/culture/thumbnail/"), true);

      // Admin Live Dual Preview + Cover Upload + Real Views
      assert.equal(cmsAdminSrc.includes("EditorialThumbnail"), true);
      assert.equal(cmsAdminSrc.includes("thumbnailStyle"), true);
      assert.equal(cmsAdminSrc.includes("coverCaption"), true);
      assert.equal(cmsAdminSrc.includes("Live Dual Preview"), true);
      assert.equal(cmsAdminSrc.includes("uniqueViewCount"), true);
      assert.equal(studioAdminSrc.includes("viewCount"), true);
      assert.equal(studioAdminSrc.includes("uniqueViewCount"), true);
    });
  });
});
