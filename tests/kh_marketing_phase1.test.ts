import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import {
  MARKETING_ARCHETYPES,
  MARKETING_DESIGN_FAMILIES,
  MARKETING_FRANCHISES,
  MARKETING_PILLARS,
  STARTER_IDEA_BANK,
  analyzeCompositionSimilarity,
  buildStarterMarketingProgramme,
} from "../server/domain/khMarketingEngine";
import {
  renderMarketingContactSheetPng,
  renderMarketingItemPng,
} from "../server/domain/khMarketingRenderer";
import { runDomainMigrations } from "../server/db/migrations";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-kh-mkt-p1-"));
const tempDbPath = path.join(tempDir, "keedohub_db.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;

let db: typeof import("../server/db").db;
let registerKhMarketingRoutes: typeof import("../server/routes/khMarketingRoutes").registerKhMarketingRoutes;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;

const createdIds = {
  campaigns: new Set<string>(),
  kits: new Set<string>(),
  items: new Set<string>(),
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
  for (const id of createdIds.items) db.deleteMarketingContentItem(id);
  for (const id of createdIds.kits) db.deleteMarketingKit(id);
  for (const id of createdIds.campaigns) db.deleteMarketingCampaign(id);
  await db.flushPersistence();
  resetActiveStore?.();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("KH / MARKETING — Phase 1 Acceptance Suite", () => {
  it("defines 5-day editorial rhythm, 9 pillars, 5 design families, 10 archetypes, and 9 idea bank entries", () => {
    assert.ok(MARKETING_FRANCHISES.length >= 5);
    assert.equal(MARKETING_PILLARS.length, 9);
    assert.equal(MARKETING_DESIGN_FAMILIES.length, 5);
    assert.equal(MARKETING_ARCHETYPES.length, 10);
    assert.equal(STARTER_IDEA_BANK.length, 9);
  });

  it("builds the 7-day launch campaign + 4-week starter programme (5 campaigns, 7 kits, 27 distinct posts)", () => {
    const starter = buildStarterMarketingProgramme("test_admin");
    assert.equal(starter.campaigns.length, 5);
    assert.equal(starter.kits.length, 7);
    assert.equal(starter.items.length, 27);

    const uniqueKeys = new Set(starter.items.map((i) => i.starterKey));
    assert.equal(uniqueKeys.size, 27);

    const uniqueHeadlines = new Set(starter.items.map((i) => i.headline.toLowerCase()));
    assert.equal(uniqueHeadlines.size, 27);

    const usedFamilies = new Set(starter.items.map((i) => i.compositionSignature.designFamily));
    assert.equal(usedFamilies.size, 5);

    const launchItems = starter.items.filter((i) => i.campaignId === "mkt_camp_launch_week");
    assert.equal(launchItems.length, 7);
    const launchArchetypes = new Set(launchItems.map((i) => i.compositionSignature.compositionArchetype));
    assert.equal(launchArchetypes.size, 7, "All 7 Launch Week posts must showcase 7 different design archetypes");
  });

  it("flags high similarity when duplicating an identical composition signature", () => {
    const starter = buildStarterMarketingProgramme("test_admin");
    const items = starter.items.map((it, idx) => ({
      ...it,
      id: `sim_${idx}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
    const warnings = analyzeCompositionSimilarity(items[0].compositionSignature, items, "new_item");
    assert.ok(warnings.length > 0, "Expected anti-repetition warnings for duplicate composition");
    assert.ok(warnings.some((w) => w.severity === "high" || w.severity === "warning"));
  });

  it("runs migration v32-v35 idempotently and supports starter seeding without duplicating rows", () => {
    const res1 = runDomainMigrations((db as any).data);
    assert.ok(res1.version >= 35, `Expected migration version >= 35, got ${res1.version}`);
    const countAfterFirst = db.getMarketingContentItems().length;
    assert.ok(countAfterFirst >= 27);

    const res2 = runDomainMigrations((db as any).data);
    assert.equal(res2.version, res1.version);
    assert.equal(db.getMarketingContentItems().length, countAfterFirst);
  });

  it("enforces admin RBAC (read-only support blocked with 403) and full CRUD workflow", async () => {
    const app = express();
    app.use(express.json());
    const apiRouter = express.Router();

    let currentRole = "support";
    registerKhMarketingRoutes(apiRouter, {
      requireAuth: (req: any, _res, next) => {
        req.user = { id: "u_test", fullName: "QA User", email: "qa@keedohub.test", systemRole: currentRole };
        next();
      },
      requireAdmin: () => (_req, _res, next) => next(),
      isFullSystemAdmin: (role?: string) => role === "admin" || role === "super_admin",
    });
    app.use("/api", apiRouter);

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const addr = server.address() as any;
    const base = `http://127.0.0.1:${addr.port}/api`;

    try {
      // 1. Support can GET overview & SEO summary
      const ovRes = await fetch(`${base}/admin/marketing/overview`);
      assert.equal(ovRes.status, 200);
      const ovJson = (await ovRes.json()) as any;
      assert.equal(ovJson.success, true);
      assert.ok(ovJson.summary.totalItems >= 20);

      const seoRes = await fetch(`${base}/admin/marketing/seo-summary`);
      assert.equal(seoRes.status, 200);
      const seoJson = (await seoRes.json()) as any;
      assert.equal(seoJson.success, true);
      assert.ok(seoJson.audit);

      // 2. Support CANNOT mutate (403)
      const blocked = await fetch(`${base}/admin/marketing/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Unauthorized Draft" }),
      });
      assert.equal(blocked.status, 403);

      // 3. Full Admin can create -> update -> reschedule -> approve -> duplicate -> delete
      currentRole = "admin";
      const createRes = await fetch(`${base}/admin/marketing/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "QA Smoke Test Post",
          headline: "SMOKE TEST HEADLINE",
          franchise: "monday_wisdom",
          pillar: "founder_perspective",
          plannedDate: "2026-12-28",
        }),
      });
      assert.equal(createRes.status, 201);
      const created = ((await createRes.json()) as any).item;
      createdIds.items.add(created.id);

      const patchRes = await fetch(`${base}/admin/marketing/items/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plannedDate: "2026-12-29", cta: "Open Studio" }),
      });
      assert.equal(patchRes.status, 200);
      const patched = ((await patchRes.json()) as any).item;
      assert.equal(patched.plannedDate, "2026-12-29");
      assert.equal(patched.cta, "Open Studio");

      const statusRes = await fetch(`${base}/admin/marketing/items/${created.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "approved", note: "Approved in QA" }),
      });
      assert.equal(statusRes.status, 200);
      const approved = ((await statusRes.json()) as any).item;
      assert.equal(approved.status, "approved");
      assert.ok(approved.auditHistory.length >= 2);

      const dupRes = await fetch(`${base}/admin/marketing/items/${created.id}/duplicate`, {
        method: "POST",
      });
      assert.equal(dupRes.status, 201);
      const dup = ((await dupRes.json()) as any).item;
      createdIds.items.add(dup.id);
      assert.equal(dup.status, "draft");

      // Create & delete kit
      const kitRes = await fetch(`${base}/admin/marketing/kits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "QA Temporary Kit" }),
      });
      assert.equal(kitRes.status, 201);
      const kit = ((await kitRes.json()) as any).kit;
      createdIds.kits.add(kit.id);

      const delKit = await fetch(`${base}/admin/marketing/kits/${kit.id}`, { method: "DELETE" });
      assert.equal(delKit.status, 200);
      createdIds.kits.delete(kit.id);

      // Delete created items cleanly
      await fetch(`${base}/admin/marketing/items/${created.id}`, { method: "DELETE" });
      await fetch(`${base}/admin/marketing/items/${dup.id}`, { method: "DELETE" });
      createdIds.items.delete(created.id);
      createdIds.items.delete(dup.id);
    } finally {
      server.close();
    }
  });

  it("renders real PNG bytes across formats including WhatsApp Status 9:16 and 5x4 contact sheet", async () => {
    const starter = buildStarterMarketingProgramme("qa");
    const items = starter.items.slice(0, 5).map((it, idx) => ({
      ...it,
      id: `png_${idx}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const ig = await renderMarketingItemPng({ item: items[0], format: "ig_feed_4x5" });
    assert.ok(ig.buffer.length > 10_000);
    assert.equal(ig.buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

    const wa = await renderMarketingItemPng({
      item: items[1],
      format: "whatsapp_status_9x16",
      showSafeZones: true,
    });
    assert.ok(wa.buffer.length > 10_000);
    assert.equal(wa.buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

    const sheet = await renderMarketingContactSheetPng(items, { cols: 5, cellWidth: 200 });
    assert.ok(sheet.buffer.length > 15_000);
    assert.equal(sheet.buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  });

  it("keeps the 5 canonical Artist Workspace destinations untouched", () => {
    const navSrc = fs.readFileSync(path.resolve("src/utils/navigation.ts"), "utf-8");
    assert.ok(!navSrc.includes("KH / MARKETING"), "KH / MARKETING must never appear in artist workspace navigation");
    assert.ok(!navSrc.includes("marketing-overview"), "Internal admin marketing tab must not leak into artist navigation");
  });
});
