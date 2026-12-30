import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { runDomainMigrations } from "../server/db/migrations";
import {
  CONTENT_STUDIO_PILLARS,
  CONTENT_STUDIO_PLATFORMS,
  CONTENT_STUDIO_VISUAL_FAMILIES,
  canTransitionContentItemStatus,
  detectReleaseLinkageInPayload,
  doesDownloadMarkContentPublished,
  getContentStudioFoundationReadiness,
  serializeContentAssetForArtist,
} from "../server/domain/artistContentStudioV2";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-acs-v2-p1-"));
const tempDbPath = path.join(tempDir, "acs_v2_p1_db.json");
fs.mkdirSync(tempDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "acs_v2_phase1_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-acsv2@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AcsV2AdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
) {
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
  return { status: res.status, headers: res.headers, text, json };
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

describe("ARTIST CONTENT STUDIO 2.0 — PHASE 1 FOUNDATION", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("1. Runs migration v36 idempotently and preserves existing artist_content_studio_items", () => {
    const data: any = (db as any).data;
    const legacyRecord = {
      id: "acs_legacy_keep",
      workspaceId: "ws_legacy",
      ownership: "content_studio",
      templateKey: "cs_identity_bio_card",
      collectionId: "artist_identity",
      title: "Preserved Card",
      aspectRatio: "1:1",
      themeMode: "obsidian",
      customFields: { headline: "Still here" },
      createdBy: "u_legacy",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    data.artist_content_studio_items.push(legacyRecord);

    const r1 = runDomainMigrations(data);
    assert.ok(r1.version >= 36, `Expected version >= 36, got ${r1.version}`);
    assert.equal(data.platform_settings?.artistContentStudioV2Foundation_v36, true);
    assert.equal(data.artist_content_studio_items.length, 1);
    assert.equal(data.artist_content_studio_items[0].id, "acs_legacy_keep");

    for (const col of [
      "artist_content_requests",
      "artist_content_plans",
      "artist_content_items",
      "artist_content_assets",
      "artist_content_revisions",
      "artist_content_approvals",
      "artist_content_publications",
      "artist_content_generation_usage",
    ]) {
      assert.ok(Array.isArray(data[col]), `Missing initialized collection ${col}`);
    }

    const r2 = runDomainMigrations(data);
    assert.equal(r2.version, r1.version);
    assert.equal(data.artist_content_studio_items.length, 1);
  });

  it("2. Defines canonical pillars, visual families, honest platform capabilities, and valid lifecycle transitions", () => {
    assert.equal(CONTENT_STUDIO_PILLARS.length, 9);
    assert.equal(CONTENT_STUDIO_VISUAL_FAMILIES.length, 8);
    assert.ok(CONTENT_STUDIO_PLATFORMS.every((p) => p.autoPublishSupported === false));
    assert.ok(CONTENT_STUDIO_PLATFORMS.every((p) => p.liveAnalyticsSupported === false));
    assert.equal(doesDownloadMarkContentPublished(), false);

    // Valid transitions
    assert.equal(canTransitionContentItemStatus("idea", "in_production"), true);
    assert.equal(canTransitionContentItemStatus("in_production", "awaiting_artist_review"), true);
    assert.equal(canTransitionContentItemStatus("awaiting_artist_review", "revision_requested"), true);
    assert.equal(canTransitionContentItemStatus("awaiting_artist_review", "approved"), true);
    assert.equal(canTransitionContentItemStatus("approved", "ready_to_publish"), true);
    assert.equal(canTransitionContentItemStatus("ready_to_publish", "published"), true);
    assert.equal(canTransitionContentItemStatus("published", "archived"), true);

    // Invalid skips
    assert.equal(canTransitionContentItemStatus("idea", "published"), false);
    assert.equal(canTransitionContentItemStatus("in_production", "published"), false);
    assert.equal(canTransitionContentItemStatus("published", "in_production"), false);

    const readiness = getContentStudioFoundationReadiness();
    assert.equal(readiness.legacyCollectionsCount, 7);
    assert.equal(readiness.legacyTemplatesCount, 16);
    assert.equal(readiness.publishing.downloadMarksPublished, false);
    assert.equal(readiness.publishing.autoPublishSupported, false);
    assert.equal(readiness.publishing.liveExternalAnalyticsSupported, false);
    assert.equal(readiness.aiCapabilities.configured, false);
    assert.equal(readiness.aiCapabilities.captionGenerationLive, false);
    assert.equal(readiness.aiCapabilities.weeklyPlanGenerationLive, false);
  });

  it("3. Enforces workspace isolation, non-release boundary, mass-assignment protection, and Admin-only internal note separation", async () => {
    const signupA = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-a-v2@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Artist Alpha",
        identityType: "artist",
        workspaceName: "Alpha Music",
      },
    });
    assert.equal(signupA.status, 201);
    const tokenA = signupA.json.token as string;
    const wsA = signupA.json.workspaces[0].id as string;

    const signupB = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-b-v2@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Artist Beta",
        identityType: "artist",
        workspaceName: "Beta Sound",
      },
    });
    assert.equal(signupB.status, 201);
    const tokenB = signupB.json.token as string;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token as string;

    // Create a support user and verify they are blocked from Admin Content Studio v2 internal endpoints
    const supportUser = db.createUser(
      "support-v2@keedohub.test",
      "SupportPassword!99",
      "Support Agent"
    );
    supportUser.systemRole = "support";
    await db.flushPersistence();
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-v2@keedohub.test", password: "SupportPassword!99" },
    });
    assert.equal(supportLogin.status, 200);
    const supportToken = supportLogin.json.token as string;

    // Foundation endpoint works for Artist A, blocked for Artist B
    const foundA = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/foundation`, {
      token: tokenA,
    });
    assert.equal(foundA.status, 200);
    assert.equal(foundA.json.ownershipScope, "content_studio");
    assert.equal(foundA.json.releaseCouplingAllowed, false);
    assert.equal(foundA.json.pillars.length, 9);

    const foundB = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/foundation`, {
      token: tokenB,
    });
    assert.equal(foundB.status, 403);

    // Reject releaseId linkage on Content Studio requests
    const badReleaseLink = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        title: "Cover promo",
        artistPrompt: "Promote my upcoming single drop with countdown art.",
        releaseId: "rel_should_reject",
      },
    });
    assert.equal(badReleaseLink.status, 400);
    assert.equal(badReleaseLink.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    // Create valid non-release request while attempting mass-assignment of internal Admin fields
    const createReq = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenA,
      body: {
        title: "Studio late-night reflection",
        artistPrompt: "Share a calm carousel post introducing how I write songs at 2am.",
        goal: "share_story",
        pillarId: "behind_the_music",
        targetPlatforms: ["instagram", "whatsapp_status"],
        preferredAspectRatios: ["4:5", "9:16"],
        visualFamilyPreference: "cinematic_portrait",
        desiredPublishDate: "2026-12-30",
        status: "completed",
        internalAdminNotes: "spoofed_internal_note",
        productionMethod: "ADMIN_DESIGNED",
      },
    });
    assert.equal(createReq.status, 201);
    const reqId = createReq.json.request.id as string;
    assert.equal(createReq.json.request.ownership, "content_studio");
    assert.equal(createReq.json.request.status, "submitted");
    assert.equal(createReq.json.request.internalAdminNotes, undefined);
    assert.equal(createReq.json.request.productionMethod, undefined);

    // Simulate Admin attaching private internal note + draft unpublished plan/item
    db.updateArtistContentRequest(wsA, reqId, {
      internalAdminNotes: "SECRET_ADMIN_NOTE_DO_NOT_LEAK",
      internalProductionRationale: "SECRET_RATIONALE_USE_HUMAN_DESIGNER",
      productionMethod: "ADMIN_DESIGNED",
    });
    db.createArtistContentPlan({
      workspaceId: wsA,
      weekStartDate: "2026-12-28",
      weekEndDate: "2027-01-03",
      title: "Internal Draft Plan",
      focusSummary: "Still internal",
      status: "draft",
      artistVisible: false,
      slots: [],
      createdBy: "admin",
      internalAdminNotes: "SECRET_PLAN_NOTE",
    });
    db.createArtistContentPlan({
      workspaceId: wsA,
      weekStartDate: "2026-12-21",
      weekEndDate: "2026-12-27",
      title: "Published Presence Plan",
      focusSummary: "Warm storytelling week",
      status: "published",
      artistVisible: true,
      slots: [],
      createdBy: "admin",
      internalAdminNotes: "SECRET_PUBLISHED_PLAN_NOTE",
    });
    db.createArtistContentItem({
      workspaceId: wsA,
      title: "Internal Unfinished Draft",
      conceptSummary: "Hidden from artist",
      pillarId: "identity_story",
      status: "in_production",
      artistVisible: false,
      targetPlatforms: ["instagram"],
      aspectRatios: ["4:5"],
      currentAssetIds: [],
      createdBy: "admin",
      internalAdminNotes: "SECRET_ITEM_DRAFT_NOTE",
      productionMethod: "AI_ASSISTED",
      estimatedCostUsd: 0.08,
    });
    db.createArtistContentItem({
      workspaceId: wsA,
      title: "Artist Visible Review Card",
      conceptSummary: "Ready for your eyes",
      pillarId: "behind_the_music",
      status: "awaiting_artist_review",
      artistVisible: true,
      targetPlatforms: ["instagram"],
      aspectRatios: ["4:5"],
      currentAssetIds: [],
      createdBy: "admin",
      internalAdminNotes: "SECRET_VISIBLE_ITEM_NOTE",
      internalProductionRationale: "SECRET_VISIBLE_RATIONALE",
      productionMethod: "ADMIN_DESIGNED",
      estimatedCostUsd: 0.0,
    });
    await db.flushPersistence();

    // Persistence durability check: reload from JSON store
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();

    // Artist A sees NO internal notes, NO draft plans, NO hidden in-production items
    const reqListA = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      token: tokenA,
    });
    assert.equal(reqListA.status, 200);
    assert.equal(reqListA.json.requests.length, 1);
    assert.equal(reqListA.text.includes("SECRET_ADMIN_NOTE_DO_NOT_LEAK"), false);
    assert.equal(reqListA.text.includes("SECRET_RATIONALE_USE_HUMAN_DESIGNER"), false);
    assert.equal(reqListA.json.requests[0].productionMethod, undefined);

    const planListA = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/plans`, {
      token: tokenA,
    });
    assert.equal(planListA.status, 200);
    assert.equal(planListA.json.plans.length, 1);
    assert.equal(planListA.json.plans[0].title, "Published Presence Plan");
    assert.equal(planListA.text.includes("SECRET_PUBLISHED_PLAN_NOTE"), false);
    assert.equal(planListA.text.includes("SECRET_PLAN_NOTE"), false);

    const itemListA = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/items`, {
      token: tokenA,
    });
    assert.equal(itemListA.status, 200);
    assert.equal(itemListA.json.items.length, 1);
    assert.equal(itemListA.json.items[0].title, "Artist Visible Review Card");
    assert.equal(itemListA.text.includes("SECRET_VISIBLE_ITEM_NOTE"), false);
    assert.equal(itemListA.text.includes("SECRET_VISIBLE_RATIONALE"), false);
    assert.equal(itemListA.text.includes("SECRET_ITEM_DRAFT_NOTE"), false);
    assert.equal(itemListA.json.items[0].estimatedCostUsd, undefined);
    assert.equal(itemListA.json.items[0].productionMethod, undefined);

    // Artist B cannot read or submit in Artist A's workspace
    const reqListB = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      token: tokenB,
    });
    assert.equal(reqListB.status, 403);
    const createB = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: tokenB,
      body: { title: "Unauthorized", artistPrompt: "Attempting cross-tenant write." },
    });
    assert.equal(createB.status, 403);

    // Support and Artist are blocked from Admin HQ internal endpoints
    const supportOverview = await apiFetch("/api/admin/content-studio/v2/overview", {
      token: supportToken,
    });
    assert.equal(supportOverview.status, 403);
    const supportWs = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}`, {
      token: supportToken,
    });
    assert.equal(supportWs.status, 403);
    const artistAdmin = await apiFetch("/api/admin/content-studio/v2/overview", {
      token: tokenA,
    });
    assert.equal(artistAdmin.status, 403);

    // Full Admin sees complete internal production queue & notes
    const adminOverview = await apiFetch("/api/admin/content-studio/v2/overview", {
      token: adminToken,
    });
    assert.equal(adminOverview.status, 200);
    assert.equal(adminOverview.json.totals.requests, 1);
    assert.equal(adminOverview.json.totals.plans, 2);
    assert.equal(adminOverview.json.totals.items, 2);

    const adminWs = await apiFetch(`/api/admin/content-studio/v2/workspaces/${wsA}`, {
      token: adminToken,
    });
    assert.equal(adminWs.status, 200);
    assert.equal(adminWs.json.requests[0].internalAdminNotes, "SECRET_ADMIN_NOTE_DO_NOT_LEAK");
    assert.equal(adminWs.json.items.length, 2);
    assert.equal(adminWs.json.plans.length, 2);
  });

  it("4. Rejects unauthenticated, missing-workspace, viewer-write, invalid-payload, and nested/alternate release-linkage attempts while redacting asset internals", async () => {
    // Unauthenticated requests -> 401 across all 7 introduced endpoints
    for (const [method, route] of [
      ["GET", "/api/workspaces/ws_missing/content-studio/v2/foundation"],
      ["GET", "/api/workspaces/ws_missing/content-studio/v2/requests"],
      ["POST", "/api/workspaces/ws_missing/content-studio/v2/requests"],
      ["GET", "/api/workspaces/ws_missing/content-studio/v2/plans"],
      ["GET", "/api/workspaces/ws_missing/content-studio/v2/items"],
      ["GET", "/api/admin/content-studio/v2/overview"],
      ["GET", "/api/admin/content-studio/v2/workspaces/ws_missing"],
    ] as const) {
      const r = await apiFetch(route, { method, body: method === "POST" ? {} : undefined });
      assert.equal(r.status, 401, `Expected 401 for unauthenticated ${method} ${route}`);
    }

    const signupA = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "gate-artist-a@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Gate Artist",
        identityType: "artist",
        workspaceName: "Gate Studio",
      },
    });
    assert.equal(signupA.status, 201);
    const tokenA = signupA.json.token as string;
    const wsA = signupA.json.workspaces[0].id as string;

    const viewerUser = db.createUser("gate-viewer@keedohub.test", "ViewerPassword!99", "Gate Viewer");
    db.addWorkspaceMember(wsA, {
      userId: viewerUser.id,
      name: "Gate Viewer",
      email: "gate-viewer@keedohub.test",
      role: "viewer",
      status: "active",
    });
    await db.flushPersistence();
    const viewerLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "gate-viewer@keedohub.test", password: "ViewerPassword!99" },
    });
    assert.equal(viewerLogin.status, 200);
    const viewerToken = viewerLogin.json.token as string;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    const adminToken = adminLogin.json.token as string;

    // Missing workspace checks
    const artistMissingWs = await apiFetch("/api/workspaces/ws_does_not_exist/content-studio/v2/foundation", {
      token: tokenA,
    });
    assert.ok(artistMissingWs.status === 404 || artistMissingWs.status === 403);
    const adminMissingWs = await apiFetch("/api/admin/content-studio/v2/workspaces/ws_does_not_exist", {
      token: adminToken,
    });
    assert.equal(adminMissingWs.status, 404);

    // Viewer can read workspace foundation but cannot submit requests
    const viewerRead = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/foundation`, {
      token: viewerToken,
    });
    assert.equal(viewerRead.status, 200);
    const viewerWrite = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
      method: "POST",
      token: viewerToken,
      body: { title: "Unauthorized viewer request", artistPrompt: "Attempting to write as viewer." },
    });
    assert.equal(viewerWrite.status, 403);

    // Invalid payload checks -> 400
    for (const badBody of [
      { title: "", artistPrompt: "Valid length prompt here" },
      { title: "Valid title", artistPrompt: "short" },
      { title: "Valid title", artistPrompt: "Valid length prompt here", pillarId: "not_a_pillar" },
      { title: "Valid title", artistPrompt: "Valid length prompt here", visualFamilyPreference: "neon_fake" },
      { title: "Valid title", artistPrompt: "Valid length prompt here", desiredPublishDate: "30/12/2026" },
    ]) {
      const r = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
        method: "POST",
        token: tokenA,
        body: badBody,
      });
      assert.equal(r.status, 400, `Expected 400 for invalid body: ${JSON.stringify(badBody)}`);
    }

    // Nested & alternate release linkage rejection -> 400 CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN
    for (const linkedBody of [
      { title: "Nested rel", artistPrompt: "Trying nested release link.", metadata: { releaseId: "rel_123" } },
      { title: "Nested camp", artistPrompt: "Trying nested campaign link.", context: { nested: { campaignId: "cmp_1" } } },
      { title: "Nested key", artistPrompt: "Trying array release asset key.", items: [{ releaseAssetKey: "hero_poster" }] },
      { title: "Snake key", artistPrompt: "Trying snake case key.", extra: { release_asset_key: "out_now" } },
    ]) {
      const r = await apiFetch(`/api/workspaces/${wsA}/content-studio/v2/requests`, {
        method: "POST",
        token: tokenA,
        body: linkedBody,
      });
      assert.equal(r.status, 400);
      assert.equal(r.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");
    }

    // Legacy save route also rejects release linkage
    const legacyLinked = await apiFetch(
      `/api/workspaces/${wsA}/content-studio/templates/cs_identity_bio_card/save`,
      {
        method: "POST",
        token: tokenA,
        body: { title: "Bad legacy link", aspectRatio: "1:1", themeMode: "dna", metadata: { campaignId: "cmp_99" } },
      }
    );
    assert.equal(legacyLinked.status, 400);
    assert.equal(legacyLinked.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

    // Circular object safety check for recursive scanner
    const circular: any = { title: "safe" };
    circular.self = circular;
    assert.equal(detectReleaseLinkageInPayload(circular), null);

    // Asset serializer strips internal notes, provider info, model, and storage keys
    const publicAsset = serializeContentAssetForArtist({
      id: "casset_1",
      workspaceId: wsA,
      ownership: "content_studio",
      contentItemId: "citem_1",
      version: 1,
      source: "ai_generated",
      aspectRatio: "4:5",
      mimeType: "image/png",
      storageKey: "private/secret/key.png",
      objectKey: "r2/private/secret/key.png",
      storageDriver: "r2",
      artistVisible: true,
      uploadedBy: "admin_1",
      internalAdminNotes: "SECRET_ASSET_NOTE",
      providerId: "google_gemini",
      modelUsed: "gemini-3.1-flash-lite-image",
      createdAt: new Date().toISOString(),
    });
    assert.equal((publicAsset as any).storageKey, undefined);
    assert.equal((publicAsset as any).objectKey, undefined);
    assert.equal((publicAsset as any).storageDriver, undefined);
    assert.equal((publicAsset as any).internalAdminNotes, undefined);
    assert.equal((publicAsset as any).providerId, undefined);
    assert.equal((publicAsset as any).modelUsed, undefined);
  });

  it("5. Upgrades simulated PostgreSQL schema from v1 to v2 non-destructively creating all 8 Studio 2.0 kh_* tables and RLS policies", async () => {
    const { PostgresStore, KH_SCHEMA_VERSION, SCHEMA_VERSION_KEY } = await import(
      "../server/db/persistence"
    );
    assert.equal(KH_SCHEMA_VERSION, 2);

    const queries: Array<{ sql: string; params?: any[] }> = [];
    let schemaVersion = 1;
    const mockClient = {
      query: async (sql: string, params?: any[]) => {
        queries.push({ sql, params });
        if (sql.includes('SELECT version FROM "kh_sync_state"')) {
          return { rows: [{ version: schemaVersion }] };
        }
        if (sql.includes('INSERT INTO "kh_sync_state"') && params?.[0] === SCHEMA_VERSION_KEY) {
          schemaVersion = Number(params[1]);
        }
        if (sql.includes("SELECT id, workspace_id, payload FROM")) {
          if (sql.includes('"kh_artist_content_studio_items"')) {
            return {
              rows: [
                {
                  id: "acs_existing_pg",
                  workspace_id: "ws_pg",
                  payload: {
                    id: "acs_existing_pg",
                    workspaceId: "ws_pg",
                    ownership: "content_studio",
                    templateKey: "cs_identity_bio_card",
                    collectionId: "artist_identity",
                    title: "Existing PG Card",
                    aspectRatio: "1:1",
                    themeMode: "dna",
                    customFields: {},
                    createdBy: "u_pg",
                    createdAt: "2026-01-01T00:00:00.000Z",
                    updatedAt: "2026-01-01T00:00:00.000Z",
                  },
                },
              ],
            };
          }
          return { rows: [] };
        }
        return { rows: [] };
      },
      release: () => undefined,
    };
    const mockPool = {
      connect: async () => mockClient,
      query: async (sql: string, params?: any[]) => mockClient.query(sql, params),
      end: async () => undefined,
    } as any;

    const store = new PostgresStore("", mockPool);
    await store.initialize();
    const loaded = store.load();

    assert.equal(schemaVersion, 2);
    assert.equal(loaded.artist_content_studio_items.length, 1);
    assert.equal(loaded.artist_content_studio_items[0].id, "acs_existing_pg");

    for (const col of [
      "artist_content_requests",
      "artist_content_plans",
      "artist_content_items",
      "artist_content_assets",
      "artist_content_revisions",
      "artist_content_approvals",
      "artist_content_publications",
      "artist_content_generation_usage",
    ]) {
      assert.ok(
        queries.some((q) => q.sql.includes(`CREATE TABLE IF NOT EXISTS "kh_${col}"`)),
        `Expected CREATE TABLE IF NOT EXISTS for kh_${col}`
      );
      assert.ok(
        queries.some((q) => q.sql.includes(`CREATE POLICY rls_all_${col} ON "kh_${col}"`)),
        `Expected RLS policy creation for kh_${col}`
      );
    }

    assert.equal(
      queries.some((q) => /\b(DROP TABLE|TRUNCATE|DELETE FROM)\b/i.test(q.sql)),
      false,
      "Schema upgrade v1->v2 must never run destructive DDL or DELETE"
    );
  });
});
