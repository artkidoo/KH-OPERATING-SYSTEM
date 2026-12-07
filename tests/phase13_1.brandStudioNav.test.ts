import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase13-1-"));
const tempDbPath = path.join(tempDir, "phase13_1_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase13_1_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase13_1SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");

let server: http.Server;
let baseUrl = "";
let adminToken = "";
let supportToken = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

describe("Phase 13.1 — Brand Studio Engine, Official Brand Kit, Illustrations & Demo Guardrails", () => {
  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();
    await seedDevelopmentData();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "admin@keedohub.local",
        password: process.env.DEV_ADMIN_PASSWORD || "KeedoAdminDev!2026",
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support13_1@keedohub.test",
        password: "SupportUser!2026",
        fullName: "Support Reviewer",
      },
    });
    assert.equal(supportSignup.status, 201);
    const supportPromote = await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: adminToken,
      body: { systemRole: "support" },
    });
    assert.equal(supportPromote.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support13_1@keedohub.test", password: "SupportUser!2026" },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;
  });

  after(async () => {
    process.env.NODE_ENV = "test";
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("exposes rich studio metadata (16 categories, 12 formats, 12 layouts, 10 illustrations, 8 contact treatments, 10 series)", async () => {
    const res = await apiFetch("/api/admin/brand-room/meta", { token: adminToken });
    assert.equal(res.status, 200);
    assert.equal(res.json?.categories?.length, 16);
    assert.equal(res.json?.formats?.length, 12);
    assert.equal(res.json?.layouts?.length, 12);
    assert.equal(res.json?.illustrations?.length, 10);
    assert.equal(res.json?.contactTreatments?.length, 8);
    assert.equal(res.json?.series?.length, 10);
    assert.equal(res.json?.brandKit?.officialEmail, "official_keedohub@gmail.com");
    assert.equal(res.json?.brandKit?.phoneNumber, "+234-810-446-5924");
    assert.equal(res.json?.brandKit?.location, "Lagos, Nigeria");
  });

  it("seeds 16 non-empty collections and 36 illustrated assets spanning all 10 editorial illustrations & distinct layouts", async () => {
    const colsRes = await apiFetch("/api/admin/brand-room/collections", { token: adminToken });
    assert.equal(colsRes.status, 200);
    assert.equal(colsRes.json.collections.length, 16);

    const assetsRes = await apiFetch("/api/admin/brand-room/assets", { token: adminToken });
    assert.equal(assetsRes.status, 200);
    const assets = assetsRes.json.assets as any[];
    assert.equal(assets.length, 36);

    const illustrationSet = new Set(assets.map((a) => a.illustrationId).filter(Boolean));
    assert.equal(illustrationSet.size, 10);

    const layoutSet = new Set(assets.map((a) => a.layoutId).filter(Boolean));
    assert.ok(layoutSet.size >= 8);

    const scheduledCount = assets.filter((a) => Boolean(a.scheduledDate)).length;
    assert.ok(scheduledCount >= 18);

    for (const col of colsRes.json.collections) {
      const count = assets.filter((a) => a.collectionId === col.id).length;
      assert.ok(count >= 2, `Collection ${col.name} must not be empty (found ${count})`);
    }
  });

  it("persists Official Brand Kit updates, rejects unsafe URLs, and blocks non-admin mutation via RBAC", async () => {
    const getRes = await apiFetch("/api/admin/brand-room/brand-kit", { token: adminToken });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.json.brandKit.websiteUrl, "https://keedohub.com.ng");
    assert.equal(getRes.json.brandKit.emailConfirmedByOwner, false);

    const supportMut = await apiFetch("/api/admin/brand-room/brand-kit", {
      method: "PUT",
      token: supportToken,
      body: { websiteUrl: "https://keedohub.com" },
    });
    assert.equal(supportMut.status, 403);

    const badUrlRes = await apiFetch("/api/admin/brand-room/brand-kit", {
      method: "PUT",
      token: adminToken,
      body: { websiteUrl: "javascript:alert(1)" },
    });
    assert.equal(badUrlRes.status, 400);

    const updateRes = await apiFetch("/api/admin/brand-room/brand-kit", {
      method: "PUT",
      token: adminToken,
      body: {
        websiteUrl: "https://keedohub.example",
        instagramHandle: "@keedohub",
        logoVariant: "official_kh_light",
        emailConfirmedByOwner: true,
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.brandKit.websiteUrl, "https://keedohub.example");
    assert.equal(updateRes.json.brandKit.instagramHandle, "@keedohub");
    assert.equal(updateRes.json.brandKit.logoVariant, "official_kh_light");
    assert.equal(updateRes.json.brandKit.emailConfirmedByOwner, true);
    assert.equal(updateRes.json.brandKit.officialEmail, "official_keedohub@gmail.com");
  });

  it("generates non-duplicate Brand Studio ideas matching requested category/series", async () => {
    const existingHeadlines = new Set(db.getBrandRoomAssets().map((a) => a.headline.toLowerCase()));
    const res = await apiFetch("/api/admin/brand-room/ideas", {
      method: "POST",
      token: adminToken,
      body: {
        category: "artist_focused",
        targetAudience: "Artists",
        formatId: "ig_carousel",
        count: 6,
      },
    });
    assert.equal(res.status, 200);
    const ideas = res.json.ideas as any[];
    assert.equal(ideas.length, 6);
    for (const idea of ideas) {
      assert.ok(idea.headline && !existingHeadlines.has(String(idea.headline).toLowerCase()));
      assert.ok(idea.illustrationId);
      assert.ok(idea.layoutId);
      assert.ok(idea.contactTreatment);
      assert.ok(idea.caption);
      assert.ok(Array.isArray(idea.hashtags) && idea.hashtags.length > 0);
    }
  });

  it("creates and updates Brand Room assets preserving illustrationId, contactTreatment, seriesTitle, and calendar fields", async () => {
    const createRes = await apiFetch("/api/admin/brand-room/assets", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Phase 13.1 Studio Test Poster",
        category: "brand_focused",
        formatId: "ig_feed",
        layoutId: "diagram_explainer",
        illustrationId: "creative_brain_network",
        contactTreatment: "whatsapp_response",
        paletteId: "keedo_crimson_obsidian",
        headline: "Structured Brand Execution Without Bottlenecks",
        subheadline: "One Creative OS connecting strategy, review, and assets.",
        seriesTitle: "Brand Growth Architecture",
        suggestedTiming: "Tue 11:00 WAT",
        scheduledDate: "2026-12-20",
      },
    });
    assert.equal(createRes.status, 201);
    const created = createRes.json.asset;
    assert.equal(created.illustrationId, "creative_brain_network");
    assert.equal(created.contactTreatment, "whatsapp_response");
    assert.equal(created.seriesTitle, "Brand Growth Architecture");
    assert.equal(created.scheduledDate, "2026-12-20");

    const updateRes = await apiFetch(`/api/admin/brand-room/assets/${created.id}`, {
      method: "PUT",
      token: adminToken,
      body: {
        illustrationId: "african_creative_futures",
        contactTreatment: "minimal_footer",
        scheduledDate: "2026-12-22",
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.asset.illustrationId, "african_creative_futures");
    assert.equal(updateRes.json.asset.contactTreatment, "minimal_footer");
    assert.equal(updateRes.json.asset.scheduledDate, "2026-12-22");
  });

  it("allows 1-click Admin, Artist, and Brand demo login in non-prod and blocks all three in NODE_ENV=production", async () => {
    const adminDemo = await apiFetch("/api/auth/demo/admin", { method: "POST" });
    assert.equal(adminDemo.status, 201);
    assert.equal(adminDemo.json?.user?.systemRole, "admin");

    const artistDemo = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "artist" } });
    assert.equal(artistDemo.status, 201);

    const brandDemo = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "brand" } });
    assert.equal(brandDemo.status, 201);

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const blockedAdmin = await apiFetch("/api/auth/demo/admin", { method: "POST" });
      assert.equal(blockedAdmin.status, 403);

      const blockedArtist = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "artist" } });
      assert.equal(blockedArtist.status, 403);

      const blockedBrand = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "brand" } });
      assert.equal(blockedBrand.status, 403);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
