import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { runDomainMigrations } from "../server/db/migrations";
import { isFfmpegAvailable, TEMPLATE_CATEGORY_META } from "../server/domain/khMarketingOS";
import { renderMarketingItemPng } from "../server/domain/khMarketingRenderer";
import { MARKETING_MEDIA_ROOT } from "../server/domain/khMarketingMotionAndExport";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-kh-mkt-os-"));
const tempDbPath = path.join(tempDir, "keedohub_db.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;

let db: typeof import("../server/db").db;
let registerKhMarketingRoutes: typeof import("../server/routes/khMarketingRoutes").registerKhMarketingRoutes;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;

const cleanup = {
  items: new Set<string>(),
  campaigns: new Set<string>(),
  templates: new Set<string>(),
  carousels: new Set<string>(),
  motions: new Set<string>(),
  publishJobs: new Set<string>(),
  storageKeys: new Set<string>(),
};

before(async () => {
  const persistenceMod = await import("../server/db/persistence");
  resetActiveStore = persistenceMod.resetActiveStore;
  persistenceMod.setActiveStore(new persistenceMod.JsonStore(tempDbPath));
  db = (await import("../server/db")).db;
  registerKhMarketingRoutes = (await import("../server/routes/khMarketingRoutes")).registerKhMarketingRoutes;
  await db.initialize();
});

after(async () => {
  for (const id of cleanup.publishJobs) db.deleteMarketingPublishJob(id);
  for (const id of cleanup.motions) {
    const m = db.getMarketingMotionAssetById(id);
    if (m?.storageKey) cleanup.storageKeys.add(m.storageKey);
    db.deleteMarketingMotionAsset(id);
  }
  for (const id of cleanup.carousels) db.deleteMarketingCarousel(id);
  for (const id of cleanup.templates) db.deleteMarketingTemplate(id);
  for (const id of cleanup.items) db.deleteMarketingContentItem(id);
  for (const id of cleanup.campaigns) db.deleteMarketingCampaign(id);
  for (const key of cleanup.storageKeys) {
    const fp = path.resolve(MARKETING_MEDIA_ROOT, key);
    if (fp.startsWith(MARKETING_MEDIA_ROOT + path.sep) && fs.existsSync(fp)) {
      fs.unlinkSync(fp);
    }
  }
  await db.flushPersistence();
  resetActiveStore?.();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function createTestServer() {
  const app = express();
  app.use(express.json());
  const router = express.Router();

  const requireAuth = (req: any, _res: any, next: any) => {
    const roleHeader = String(req.headers["x-test-role"] || "admin");
    req.user = {
      id: `test_${roleHeader}`,
      email: `${roleHeader}@keedohub.test`,
      fullName: `Test ${roleHeader}`,
      systemRole: roleHeader,
    };
    next();
  };
  const requireAdmin = () => (req: any, res: any, next: any) => {
    if (!["super_admin", "admin", "support"].includes(req.user?.systemRole)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  };
  const isFullSystemAdmin = (role?: string) => role === "super_admin" || role === "admin";

  registerKhMarketingRoutes(router, { requireAuth, requireAdmin, isFullSystemAdmin });
  app.use("/api", router);
  return app;
}

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const app = createTestServer();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("KH Marketing OS Upgrade — Acceptance Suite", () => {
  it("runs migration v38 idempotently and preserves starter data + 14 template categories", () => {
    const r1 = runDomainMigrations(db as any);
    const r2 = runDomainMigrations(db as any);
    assert.ok(r1.version >= 38);
    assert.equal(r2.version, r1.version);
    assert.equal(TEMPLATE_CATEGORY_META.length, 14);
    assert.ok(db.getMarketingContentItems().length >= 27);
  });

  it("promotes KH Marketing immediately after Command Centre with 9 working desks", () => {
    const navSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/admin/adminNavigation.ts"), "utf8");
    const overviewIdx = navSrc.indexOf('id: "overview"');
    const marketingIdx = navSrc.indexOf('id: "kh-marketing"');
    const artistsIdx = navSrc.indexOf('id: "artists"');
    assert.ok(overviewIdx > 0 && marketingIdx > overviewIdx && artistsIdx > marketingIdx);
    for (const tab of [
      "marketing-overview",
      "marketing-strategy",
      "marketing-calendar",
      "marketing-workshop",
      "marketing-kits",
      "marketing-library",
      "marketing-publishing",
      "marketing-seo",
      "marketing-analytics",
    ]) {
      assert.ok(navSrc.includes(`"${tab}"`), `Missing nav tab ${tab}`);
    }
  });

  it("renders all 4 unlocked output formats as valid PNG bytes with safe-zone guides", async () => {
    const sample = db.getMarketingContentItems()[0];
    assert.ok(sample);
    const formats = [
      { fmt: "fb_feed_1x1" as const, w: 1080, h: 1080 },
      { fmt: "ig_feed_4x5" as const, w: 1080, h: 1350 },
      { fmt: "ig_story_9x16" as const, w: 1080, h: 1920 },
      { fmt: "general_landscape_16x9" as const, w: 1280, h: 720 },
    ];
    for (const { fmt, w, h } of formats) {
      const rendered = await renderMarketingItemPng({ item: sample, format: fmt, showSafeZones: true });
      assert.equal(rendered.width, w);
      assert.equal(rendered.height, h);
      assert.ok(rendered.buffer.length > 5000);
      assert.equal(rendered.buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    }
  });

  it("enforces RBAC, governance, templates, campaign planner, AI team, QC, honest AI image 503, carousels ZIP, FFmpeg MP4, publishing desk, GSC & analytics", async () => {
    await withServer(async (base) => {
      const adminHeaders = { "Content-Type": "application/json", "x-test-role": "admin" };
      const supportHeaders = { "Content-Type": "application/json", "x-test-role": "support" };

      // 1. Support role cannot mutate
      const blockedGov = await fetch(`${base}/api/admin/marketing/brand-governance`, {
        method: "PUT",
        headers: supportHeaders,
        body: JSON.stringify({ positioning: "Hack" }),
      });
      assert.equal(blockedGov.status, 403);

      // 2. Marketing Today summary returns real DB shape
      const todayRes = await fetch(`${base}/api/admin/marketing/today`, { headers: adminHeaders });
      assert.equal(todayRes.status, 200);
      const todayJson = await todayRes.json() as any;
      assert.ok(typeof todayJson.todayIso === "string");
      assert.ok(typeof todayJson.metrics.awaitingApproval === "number");

      // 3. Brand governance GET
      const govRes = await fetch(`${base}/api/admin/marketing/brand-governance`, { headers: adminHeaders });
      assert.equal(govRes.status, 200);
      const govJson = await govRes.json() as any;
      assert.ok(govJson.governance.brandColors.some((c: any) => c.hex.toUpperCase() === "#FF1E1E"));

      // 4. Templates: 14 categories + create + apply-to-draft
      const tplListRes = await fetch(`${base}/api/admin/marketing/templates`, { headers: adminHeaders });
      const tplList = await tplListRes.json() as any;
      assert.equal(tplList.categories.length, 14);
      assert.ok(tplList.templates.length >= 14);

      const tplCreateRes = await fetch(`${base}/api/admin/marketing/templates`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          name: "Test Upgrade Template",
          category: "announcement_poster",
          familyId: "culture_editorial",
          defaultHeadline: "TEST HEADLINE",
          defaultSupportingCopy: "Real structured release workflow.",
          defaultCta: "Explore KeedoHub",
        }),
      });
      assert.equal(tplCreateRes.status, 201);
      const tplCreated = (await tplCreateRes.json() as any).template;
      cleanup.templates.add(tplCreated.id);

      const applyRes = await fetch(`${base}/api/admin/marketing/templates/${tplCreated.id}/apply`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({}),
      });
      assert.equal(applyRes.status, 201);
      const appliedItem = (await applyRes.json() as any).item;
      cleanup.items.add(appliedItem.id);

      // 5. Campaign Planner (preview + persist)
      const planRes = await fetch(`${base}/api/admin/marketing/campaigns/plan`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          brief: "Promote structured release readiness for independent artists preparing a single.",
          startDate: "2026-12-29",
          weeks: 1,
          postsPerWeek: 5,
          persist: true,
        }),
      });
      assert.equal(planRes.status, 201);
      const planJson = await planRes.json() as any;
      assert.equal(planJson.plan.posts.length, 5);
      cleanup.campaigns.add(planJson.campaign.id);
      for (const it of planJson.items) cleanup.items.add(it.id);

      // 6. Coordinated AI Marketing Team
      const aiRes = await fetch(`${base}/api/admin/marketing/ai-team/run`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          role: "strategist",
          brief: "Sharpen messaging for first-time independent artists.",
          contentItemId: appliedItem.id,
        }),
      });
      assert.equal(aiRes.status, 200);
      const aiJson = await aiRes.json() as any;
      assert.equal(aiJson.role, "strategist");
      assert.ok(aiJson.output.positioningAngle.length > 10);

      // 7. 10-check QC flags prohibited claims
      const badItemRes = await fetch(`${base}/api/admin/marketing/items`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          title: "Bad Claim Test",
          headline: "Guaranteed 1 Million Streams Overnight",
          caption: "We promise guaranteed #1 chart placement for every upload.",
          status: "draft",
        }),
      });
      const badItem = (await badItemRes.json() as any).item;
      cleanup.items.add(badItem.id);

      const qcRes = await fetch(`${base}/api/admin/marketing/items/${badItem.id}/qc`, {
        method: "POST",
        headers: adminHeaders,
      });
      const qcJson = await qcRes.json() as any;
      assert.equal(qcJson.report.totalCount, 10);
      assert.equal(qcJson.report.overallStatus, "blocked");

      // 8. Honest AI visual 503 when GEMINI_API_KEY is absent
      if (!process.env.GEMINI_API_KEY) {
        const imgRes = await fetch(`${base}/api/admin/marketing/items/${appliedItem.id}/generate-visual`, {
          method: "POST",
          headers: adminHeaders,
          body: JSON.stringify({ prompt: "Warm obsidian recording studio lighting" }),
        });
        assert.equal(imgRes.status, 503);
        const imgJson = await imgRes.json() as any;
        assert.equal(imgJson.code, "PROVIDER_UNCONFIGURED");
      }

      // 9. Multi-slide Carousel CRUD + real PNG slide render + real ZIP export
      const carRes = await fetch(`${base}/api/admin/marketing/carousels`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          title: "Test Carousel Deck",
          format: "ig_carousel_4x5",
          slides: [
            { id: "s1", order: 0, role: "cover", hook: "COVER", headline: "Slide One", bodyCopy: "Cover slide", themeOverride: "default" },
            { id: "s2", order: 1, role: "cta", hook: "NEXT", headline: "Slide Two", bodyCopy: "CTA slide", cta: "Join", themeOverride: "default" },
          ],
        }),
      });
      assert.equal(carRes.status, 201);
      const car = (await carRes.json() as any).carousel;
      cleanup.carousels.add(car.id);

      const slidePngRes = await fetch(`${base}/api/admin/marketing/carousels/${car.id}/slides/0/render`, {
        headers: adminHeaders,
      });
      assert.equal(slidePngRes.status, 200);
      const slideBuf = Buffer.from(await slidePngRes.arrayBuffer());
      assert.equal(slideBuf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

      const zipRes = await fetch(`${base}/api/admin/marketing/carousels/${car.id}/export-zip`, {
        headers: adminHeaders,
      });
      assert.equal(zipRes.status, 200);
      const zipBuf = Buffer.from(await zipRes.arrayBuffer());
      assert.equal(zipBuf.subarray(0, 4).toString("hex"), "504b0304", "Expected real PK zip archive");

      // 10. Motion Asset + real FFmpeg H.264 MP4 rendering
      if (isFfmpegAvailable()) {
        const motCreate = await fetch(`${base}/api/admin/marketing/motion`, {
          method: "POST",
          headers: adminHeaders,
          body: JSON.stringify({
            title: "Test Motion Reel",
            concept: "kinetic_typography",
            format: "fb_feed_1x1",
            durationSec: 3,
            linkedItemId: appliedItem.id,
          }),
        });
        assert.equal(motCreate.status, 201);
        const motion = (await motCreate.json() as any).asset;
        cleanup.motions.add(motion.id);
        assert.equal(motion.status, "planned");

        const motRender = await fetch(`${base}/api/admin/marketing/motion/${motion.id}/render`, {
          method: "POST",
          headers: adminHeaders,
        });
        assert.equal(motRender.status, 200);
        const renderedAsset = (await motRender.json() as any).asset;
        assert.equal(renderedAsset.status, "rendered");
        assert.equal(renderedAsset.hasRenderedVideo, true);
        if (renderedAsset.storageKey) cleanup.storageKeys.add(renderedAsset.storageKey);

        const mp4Res = await fetch(`${base}/api/admin/marketing/motion/${motion.id}/file?download=1`, {
          headers: adminHeaders,
        });
        assert.equal(mp4Res.status, 200);
        assert.equal(mp4Res.headers.get("x-content-type-options"), "nosniff");
        const mp4Buf = Buffer.from(await mp4Res.arrayBuffer());
        assert.ok(mp4Buf.length > 5000);
        assert.equal(mp4Buf.subarray(4, 8).toString("ascii"), "ftyp", "Expected real MP4 ftyp header");
      }

      // 11. Publishing Desk: approval gate + honest 503 + manual confirm
      const jobRes = await fetch(`${base}/api/admin/marketing/publishing/jobs`, {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          contentItemId: appliedItem.id,
          channel: "whatsapp_status",
          format: "whatsapp_status_9x16",
        }),
      });
      assert.equal(jobRes.status, 201);
      const job = (await jobRes.json() as any).job;
      cleanup.publishJobs.add(job.id);

      // Cannot publish before approval
      const unapprovedPub = await fetch(`${base}/api/admin/marketing/publishing/jobs/${job.id}/publish`, {
        method: "POST",
        headers: adminHeaders,
      });
      assert.equal(unapprovedPub.status, 400);

      // Approve -> WhatsApp Status stays honest 503 manual_share
      const appJob = await fetch(`${base}/api/admin/marketing/publishing/jobs/${job.id}`, {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ status: "approved" }),
      });
      assert.equal(appJob.status, 200);

      const waPub = await fetch(`${base}/api/admin/marketing/publishing/jobs/${job.id}/publish`, {
        method: "POST",
        headers: adminHeaders,
      });
      assert.equal(waPub.status, 503);
      const waJson = await waPub.json() as any;
      assert.equal(waJson.code, "INTEGRATION_NOT_CONNECTED");

      // Explicit manual confirmation allowed
      const confirmRes = await fetch(`${base}/api/admin/marketing/publishing/jobs/${job.id}`, {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ status: "published", confirmedManuallyPublished: true }),
      });
      assert.equal(confirmRes.status, 200);
      assert.equal((await confirmRes.json() as any).job.status, "published");

      // 12. GSC & Analytics honesty
      const gscRes = await fetch(`${base}/api/admin/marketing/gsc`, { headers: adminHeaders });
      const gscJson = await gscRes.json() as any;
      assert.equal(gscJson.metrics, null);
      assert.deepEqual(gscJson.queries, []);

      const anaRes = await fetch(`${base}/api/admin/marketing/analytics`, { headers: adminHeaders });
      const anaJson = await anaRes.json() as any;
      assert.equal(anaJson.reportingSource, "KeedoHub internal marketing database");
      assert.equal(anaJson.externalMetricsAvailable.audienceReach, false);
    });
  });
});
