import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-acs-planner-p2-"));
const tempDbPath = path.join(tempDir, "acs_planner_p2_db.json");
fs.mkdirSync(tempDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "acs_planner_p2_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-planner@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "PlannerAdminPassword!99";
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

async function signupArtist(email: string, fullName: string, workspaceName: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName,
      identityType: "artist",
      workspaceName,
    },
  });
  assert.equal(res.status, 201, `Signup failed for ${email}: ${res.text}`);
  return {
    token: res.json.token as string,
    userId: res.json.user.id as string,
    workspaceId: res.json.workspaces[0].id as string,
  };
}

async function loginAdmin() {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: "ops-admin-planner@keedohub.test",
      password: "PlannerAdminPassword!99",
    },
  });
  assert.equal(res.status, 200);
  return res.json.token as string;
}

describe("ARTIST CONTENT STUDIO 2.0 — PHASE 2 WEEKLY PLANNER", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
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

  it("1. Personalizes plans distinctly across artists, stays strictly zero-fabrication, and flags missing context", async () => {
    const artistA = await signupArtist("afro@keedohub.test", "Kofi Mensah", "Kofi Sound");
    const artistB = await signupArtist("soul@keedohub.test", "Nadia Osei", "Nadia Rooms");

    // Seed Artist A with real Artist DNA, bio, approved photo, and catalog title
    db.updateArtistDNA(artistA.workspaceId, {
      stageName: "Kofi Mensah",
      genre: "Afrobeats",
      subgenre: "Alté",
      location: "Accra",
      bio: "Independent vocalist blending percussion and late-night melodies.",
      moodKeywords: ["warm", "nocturnal"],
    });
    const data: any = (db as any).data;
    data.assets.push({
      id: "ast_kofi_photo_1",
      workspaceId: artistA.workspaceId,
      title: "Studio Portrait 1",
      name: "Studio Portrait 1",
      type: "photo",
      category: "photo",
      mimeType: "image/jpeg",
      status: "approved",
      url: "https://cdn.example.com/kofi-1.jpg",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    data.releases.push({
      id: "rel_kofi_1",
      workspaceId: artistA.workspaceId,
      title: "Midnight in Osu",
      releaseType: "single",
      status: "released",
      releaseDate: "2025-11-10",
      createdAt: "2025-11-01T00:00:00.000Z",
      updatedAt: "2025-11-01T00:00:00.000Z",
    });

    // Seed Artist B with sparse profile (no bio, no genre, no photo, no catalog)
    db.updateArtistDNA(artistB.workspaceId, {
      stageName: "Nadia Osei",
      genre: "",
      bio: "",
    });
    await db.flushPersistence();

    const ctxA = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/planner/context`,
      { token: artistA.token }
    );
    assert.equal(ctxA.status, 200);
    assert.equal(ctxA.json.context.hasExplicitGenre, true);
    assert.equal(ctxA.json.context.hasBio, true);
    assert.equal(ctxA.json.context.approvedPhotosCount, 1);
    assert.deepEqual(ctxA.json.context.catalogTitles, ["Midnight in Osu"]);
    assert.equal(ctxA.json.context.missingFields.length, 0);

    const ctxB = await apiFetch(
      `/api/workspaces/${artistB.workspaceId}/content-studio/v2/planner/context`,
      { token: artistB.token }
    );
    assert.equal(ctxB.status, 200);
    assert.equal(ctxB.json.context.hasExplicitGenre, false);
    assert.equal(ctxB.json.context.hasBio, false);
    assert.equal(ctxB.json.context.approvedPhotosCount, 0);
    assert.equal(ctxB.json.context.catalogTitles.length, 0);
    assert.ok(ctxB.json.context.missingFields.length >= 3);

    const genA = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/generate`,
      {
        method: "POST",
        token: artistA.token,
        body: { weekStartDate: "2026-12-28", focusGoal: "spotlight_catalog", daysPerWeek: 4 },
      }
    );
    assert.equal(genA.status, 201);
    const planA = genA.json.plan;
    assert.equal(planA.slots.length, 4);
    assert.equal(planA.ownership, "content_studio");

    const genB = await apiFetch(
      `/api/workspaces/${artistB.workspaceId}/content-studio/v2/plans/generate`,
      {
        method: "POST",
        token: artistB.token,
        body: { weekStartDate: "2026-12-28", focusGoal: "introduce_myself", daysPerWeek: 4 },
      }
    );
    assert.equal(genB.status, 201);
    const planB = genB.json.plan;
    assert.equal(planB.slots.length, 4);

    // Distinct artists should receive distinct slot headlines/pillars/recommendations
    const titlesA = planA.slots.map((s: any) => s.title).join("|");
    const titlesB = planB.slots.map((s: any) => s.title).join("|");
    assert.notEqual(titlesA, titlesB);

    // Artist A's plan must ground in real signals (never leak internal FK releaseId)
    const combinedA = JSON.stringify(planA);
    assert.equal(combinedA.includes("rel_kofi_1"), false);
    assert.equal(combinedA.includes("releaseId"), false);
    assert.equal(combinedA.includes("campaignId"), false);

    // Zero fabricated metrics/achievements/fake stats in either plan
    const forbiddenFabrications = /\b(100k streams|1M streams|sold out|chart-topping|#1|viral hit|award-winning)\b/i;
    assert.equal(forbiddenFabrications.test(combinedA), false);
    assert.equal(forbiddenFabrications.test(JSON.stringify(planB)), false);

    // Artist B with sparse profile must receive honest missingContextPrompt guidance
    assert.ok(
      planB.slots.some((s: any) => typeof s.missingContextPrompt === "string" && s.missingContextPrompt.length > 0),
      "Expected at least one honest missingContextPrompt for sparse artist profile"
    );

    // Reusing existing week returns reused: true without duplicating plans
    const reuseA = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/generate`,
      {
        method: "POST",
        token: artistA.token,
        body: { weekStartDate: "2026-12-28", focusGoal: "stay_visible", daysPerWeek: 4 },
      }
    );
    assert.equal(reuseA.status, 200);
    assert.equal(reuseA.json.reused, true);
    assert.equal(reuseA.json.plan.id, planA.id);
  });

  it("2. Supports accept, inline edit, skip, single-slot regenerate, week regenerate preservation, Send to Studio, and persistence across reload", async () => {
    const artist = await signupArtist("planner-flow@keedohub.test", "Tobi Ade", "Tobi Live");
    const gen = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans/generate`,
      {
        method: "POST",
        token: artist.token,
        body: { weekStartDate: "2026-12-28", focusGoal: "grow_engagement", daysPerWeek: 4 },
      }
    );
    assert.equal(gen.status, 201);
    const planId = gen.json.plan.id as string;
    const [slot0, slot1, slot2, slot3] = gen.json.plan.slots;

    // Accept slot 0
    const acceptRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans/${planId}/slots/${slot0.id}`,
      { method: "PATCH", token: artist.token, body: { decision: "accepted" } }
    );
    assert.equal(acceptRes.status, 200);
    assert.equal(
      acceptRes.json.plan.slots.find((s: any) => s.id === slot0.id).decision,
      "accepted"
    );

    // Inline edit slot 1
    const editRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans/${planId}/slots/${slot1.id}`,
      {
        method: "PATCH",
        token: artist.token,
        body: {
          title: "My custom rehearsal reflection",
          conceptSummary: "Share one real lyric notebook line from Thursday's session.",
          contentFormat: "short_video_script",
          formatHint: "9:16",
          targetPlatforms: ["tiktok", "instagram"],
        },
      }
    );
    assert.equal(editRes.status, 200);
    const editedSlot1 = editRes.json.plan.slots.find((s: any) => s.id === slot1.id);
    assert.equal(editedSlot1.title, "My custom rehearsal reflection");
    assert.equal(editedSlot1.contentFormat, "short_video_script");
    assert.equal(editedSlot1.formatHint, "9:16");
    assert.ok(editedSlot1.artistEditedAt);

    // Skip slot 2
    const skipRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans/${planId}/slots/${slot2.id}`,
      { method: "PATCH", token: artist.token, body: { decision: "rejected" } }
    );
    assert.equal(skipRes.status, 200);
    const skippedSlot2 = skipRes.json.plan.slots.find((s: any) => s.id === slot2.id);
    assert.equal(skippedSlot2.decision, "rejected");
    assert.equal(skippedSlot2.status, "skipped");

    // Regenerate single slot 3 — leaves other slots untouched
    const regenSlotRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans/${planId}/slots/${slot3.id}/regenerate`,
      { method: "POST", token: artist.token }
    );
    assert.equal(regenSlotRes.status, 200);
    const updatedSlot3 = regenSlotRes.json.slot;
    assert.equal(updatedSlot3.regenerationCount, 1);
    assert.ok(
      updatedSlot3.pillarId !== slot3.pillarId || updatedSlot3.title !== slot3.title,
      "Expected single-slot regenerate to produce a fresh alternative"
    );
    assert.equal(
      regenSlotRes.json.plan.slots.find((s: any) => s.id === slot1.id).title,
      "My custom rehearsal reflection"
    );

    // Send slot 0 to Studio — creates durable artist_content_requests record
    const sendRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans/${planId}/slots/${slot0.id}`,
      { method: "PATCH", token: artist.token, body: { createRequest: true } }
    );
    assert.equal(sendRes.status, 200);
    assert.ok(sendRes.json.request?.id);
    assert.equal(sendRes.json.request.ownership, "content_studio");
    assert.equal(sendRes.json.request.releaseId, undefined);
    const requestedSlot0 = sendRes.json.plan.slots.find((s: any) => s.id === slot0.id);
    assert.equal(requestedSlot0.status, "requested");
    assert.equal(requestedSlot0.linkedRequestId, sendRes.json.request.id);

    // Regenerating the entire week preserves accepted/requested (slot 0) and edited (slot 1)
    const regenWeekRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans/generate`,
      {
        method: "POST",
        token: artist.token,
        body: {
          weekStartDate: "2026-12-28",
          focusGoal: "build_community",
          daysPerWeek: 4,
          replaceExisting: true,
        },
      }
    );
    assert.equal(regenWeekRes.status, 200);
    assert.equal(regenWeekRes.json.reused, false);
    const mergedSlots = regenWeekRes.json.plan.slots;
    assert.equal(mergedSlots.length, 4);
    assert.ok(mergedSlots.some((s: any) => s.id === slot0.id && s.linkedRequestId === sendRes.json.request.id));
    assert.ok(mergedSlots.some((s: any) => s.id === slot1.id && s.title === "My custom rehearsal reflection"));

    // Simulate reload from persistence store and verify durability
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    const listAfterReload = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/content-studio/v2/plans`,
      { token: artist.token }
    );
    assert.equal(listAfterReload.status, 200);
    assert.equal(listAfterReload.json.plans.length, 1);
    assert.ok(
      listAfterReload.json.plans[0].slots.some((s: any) => s.title === "My custom rehearsal reflection")
    );
  });

  it("3. Enforces cross-artist isolation, viewer RBAC, Admin-only internal notes privacy, support denial, and strict release-linkage rejection", async () => {
    const artistA = await signupArtist("iso-a@keedohub.test", "Iso Alpha", "Alpha Room");
    const artistB = await signupArtist("iso-b@keedohub.test", "Iso Beta", "Beta Room");
    const viewer = await signupArtist("viewer-p2@keedohub.test", "Read Viewer", "Viewer Own");
    const supportUser = await signupArtist("support-p2@keedohub.test", "Support Staff", "Support Own");
    const adminToken = await loginAdmin();

    // Grant viewer read-only membership in Artist A workspace
    db.addWorkspaceMember(artistA.workspaceId, {
      userId: viewer.userId,
      name: "Read Viewer",
      email: "viewer-p2@keedohub.test",
      role: "viewer",
      status: "active",
    });
    // Elevate supportUser to systemRole='support'
    const rawUser = db.getUserById(supportUser.userId);
    assert.ok(rawUser);
    rawUser.systemRole = "support";
    await db.flushPersistence();

    // Unauthenticated gets 401
    const unauth = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/generate`,
      { method: "POST", body: { weekStartDate: "2026-12-28" } }
    );
    assert.equal(unauth.status, 401);

    // Artist A creates a plan
    const genA = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/generate`,
      {
        method: "POST",
        token: artistA.token,
        body: { weekStartDate: "2026-12-28", daysPerWeek: 3 },
      }
    );
    assert.equal(genA.status, 201);
    const planId = genA.json.plan.id as string;
    const slotId = genA.json.plan.slots[0].id as string;

    // Cross-artist isolation: Artist B cannot read/generate/edit/regenerate Artist A's plan
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/planner/context`, { token: artistB.token })).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/generate`, { method: "POST", token: artistB.token, body: {} })).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/${planId}/slots/${slotId}`, { method: "PATCH", token: artistB.token, body: { decision: "accepted" } })).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/${planId}/slots/${slotId}/regenerate`, { method: "POST", token: artistB.token })).status,
      403
    );

    // Viewer can read context/plans, cannot generate/edit/regenerate
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/planner/context`, { token: viewer.token })).status,
      200
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans`, { token: viewer.token })).status,
      200
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/generate`, { method: "POST", token: viewer.token, body: {} })).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/${planId}/slots/${slotId}`, { method: "PATCH", token: viewer.token, body: { decision: "accepted" } })).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/${planId}/slots/${slotId}/regenerate`, { method: "POST", token: viewer.token })).status,
      403
    );

    // Admin sets private internalAdminNotes; support & artists are denied
    const secretNote = "CONFIDENTIAL_OPS_NOTE_DO_NOT_LEAK_TO_ARTIST";
    assert.equal(
      (await apiFetch(`/api/admin/content-studio/v2/workspaces/${artistA.workspaceId}/plans/${planId}/notes`, {
        method: "POST",
        token: artistA.token,
        body: { internalAdminNotes: "hack" },
      })).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/admin/content-studio/v2/workspaces/${artistA.workspaceId}/plans/${planId}/notes`, {
        method: "POST",
        token: supportUser.token,
        body: { internalAdminNotes: "support-hack" },
      })).status,
      403
    );
    const adminNoteRes = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${artistA.workspaceId}/plans/${planId}/notes`,
      {
        method: "POST",
        token: adminToken,
        body: { internalAdminNotes: secretNote },
      }
    );
    assert.equal(adminNoteRes.status, 200);
    assert.equal(adminNoteRes.json.plan.internalAdminNotes, secretNote);

    // Verify private note NEVER appears on any artist endpoint
    const artistPlans = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans`,
      { token: artistA.token }
    );
    assert.equal(artistPlans.status, 200);
    assert.equal(artistPlans.text.includes(secretNote), false);
    assert.equal(artistPlans.text.includes("internalAdminNotes"), false);

    const artistPatch = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/${planId}/slots/${slotId}`,
      { method: "PATCH", token: artistA.token, body: { decision: "accepted" } }
    );
    assert.equal(artistPatch.status, 200);
    assert.equal(artistPatch.text.includes(secretNote), false);

    const artistRegen = await apiFetch(
      `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/${planId}/slots/${slotId}/regenerate`,
      { method: "POST", token: artistA.token }
    );
    assert.equal(artistRegen.status, 200);
    assert.equal(artistRegen.text.includes(secretNote), false);

    // Full admin CAN read internal note via workspace inspection
    const adminWs = await apiFetch(
      `/api/admin/content-studio/v2/workspaces/${artistA.workspaceId}`,
      { token: adminToken }
    );
    assert.equal(adminWs.status, 200);
    assert.equal(adminWs.json.plans[0].internalAdminNotes, secretNote);

    // Release-linkage rejection on planner generate & slot PATCH (including nested payloads)
    for (const badBody of [
      { releaseId: "rel_forbidden" },
      { campaignId: "cmp_forbidden" },
      { releaseAssetKey: "cover_3000" },
      { meta: { release_asset_key: "canvas_loop" } },
    ]) {
      const genBad = await apiFetch(
        `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/generate`,
        { method: "POST", token: artistA.token, body: badBody }
      );
      assert.equal(genBad.status, 400);
      assert.equal(genBad.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");

      const patchBad = await apiFetch(
        `/api/workspaces/${artistA.workspaceId}/content-studio/v2/plans/${planId}/slots/${slotId}`,
        { method: "PATCH", token: artistA.token, body: badBody }
      );
      assert.equal(patchBad.status, 400);
      assert.equal(patchBad.json.code, "CONTENT_STUDIO_RELEASE_LINK_FORBIDDEN");
    }
  });
});
