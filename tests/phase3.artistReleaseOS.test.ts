import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase3-test-"));
const tempDbPath = path.join(tempDir, "test_phase3_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p3@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resolvePersistenceConfig: typeof import("../server/db/persistence").resolvePersistenceConfig;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let runDomainMigrations: typeof import("../server/db/migrations").runDomainMigrations;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; headers: Headers; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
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
  return { status: res.status, headers: res.headers, json };
}

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function signupArtist(email: string, name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Artist signup failed: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; identityType: string; name: string },
  };
}

async function loginAdmin() {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200);
  return res.json.token as string;
}

describe("KeedoHub Phase 3 — Artist Release OS & Cover-First Gating", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    resolvePersistenceConfig = persistenceMod.resolvePersistenceConfig;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const migrationsMod = await import("../server/db/migrations");
    runDomainMigrations = migrationsMod.runDomainMigrations;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = createApiApp();

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Hydrates canonical Artist DNA on onboarding & signup, syncs profile fields, and rejects unsafe URLs", async () => {
    const artist = await signupArtist("artist1@keedohub.test", "Luna Noir");
    const wsId = artist.workspace.id;

    // Onboarding initialization hydrates canonical artist_dna + initial release + linked tasks
    const initRes = await apiFetch("/api/onboarding/initialize", {
      method: "POST",
      token: artist.token,
      body: {
        workspaceId: wsId,
        identityType: "artist",
        name: "Luna Noir",
        genreOrNiche: "Alt-R&B",
        primaryGoal: "Launch sophomore single with cohesive visual world",
        targetAudience: "Late-night neo-soul listeners",
        positioning: "Intimate analog warmth meets dark cinema",
        platforms: ["Spotify", "Apple Music", "Instagram"],
        upcomingRelease: {
          title: "Velvet Rain",
          format: "Single",
          releaseDate: "2027-05-15",
        },
      },
    });
    assert.equal(initRes.status, 200, `Onboarding failed: ${JSON.stringify(initRes.json)}`);
    assert.equal(initRes.json.initializedEntities.releases, 1);

    // Overview returns normalized artistDna for Artist workspaces
    const wsRes = await apiFetch(`/api/workspaces/${wsId}/overview`, { token: artist.token });
    assert.equal(wsRes.status, 200);
    assert.equal(wsRes.json.workspace.identityType, "artist");
    assert.equal(wsRes.json.artistDna.genre, "Alt-R&B");

    // Tasks seeded during onboarding link cleanly to the created releaseId
    const tasksRes = await apiFetch(`/api/workspaces/${wsId}/tasks`, { token: artist.token });
    assert.equal(tasksRes.status, 200);
    const createdRelId = wsRes.json.latestRelease.id;
    assert.ok(tasksRes.json.tasks.some((t: any) => t.releaseId === createdRelId));

    // Bidirectional PATCH / PUT artist-dna updates normalize cleanly
    const patchRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PATCH",
      token: artist.token,
      body: {
        stageName: "LUNA",
        genre: "Dark Synthwave",
        subgenres: ["Retrowave", "Cyberpunk"],
        targetPlatforms: ["Spotify", "Apple Music", "Bandcamp"],
        visualDirection: "Neon noir cyberpunk aesthetic with deep purples and electric blues",
        visualReferences: ["https://cdn.example.com/ref-1.jpg"],
      },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.artistDNA.stageName, "LUNA");
    assert.equal(patchRes.json.artistDNA.genre, "Dark Synthwave");
    assert.deepEqual(patchRes.json.artistDNA.subgenres, ["Retrowave", "Cyberpunk"]);
    assert.deepEqual(patchRes.json.artistDNA.targetPlatforms, ["Spotify", "Apple Music", "Bandcamp"]);

    // Reject unsafe URL schemes on Artist DNA fields
    const unsafeRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        logoUrl: "javascript:alert(1)",
      },
    });
    assert.equal(unsafeRes.status, 400);
  });

  it("2. Enforces Release date validation, rescheduling pending milestones only, postponement, and cancellation gating", async () => {
    const artist = await signupArtist("artist2@keedohub.test", "Astral Echo");
    const wsId = artist.workspace.id;

    // Invalid calendar date rejected with 400
    const badDateRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Invalid Date Track",
        artistName: "Astral Echo",
        releaseType: "Single",
        releaseDate: "2027-02-30",
      },
    });
    assert.equal(badDateRes.status, 400);

    // Create valid EP release
    const createRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Neon Horizon",
        artistName: "Astral Echo",
        releaseType: "EP",
        releaseDate: "2027-06-01",
        genre: "Synthwave",
        coverUrl: "https://cdn.example.com/neon-horizon-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
        phases: [
          { id: "ph_done", phaseName: "Mastering", targetDate: "2027-05-01", status: "completed", completed: true },
          { id: "ph_pending", phaseName: "Teaser Cutdown", targetDate: "2027-05-20", status: "pending", completed: false },
        ],
      },
    });
    assert.equal(createRes.status, 201, `Failed to create release: ${JSON.stringify(createRes.json)}`);
    const releaseId = createRes.json.release.id;
    assert.equal(createRes.json.release.releaseType, "EP");

    // Create completed and pending workspace milestones linked to the release
    const doneMs = await apiFetch(`/api/workspaces/${wsId}/milestones`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Final Master Signoff",
        targetDate: "2027-05-05",
        releaseId,
        status: "achieved",
        completed: true,
      },
    });
    assert.equal(doneMs.status, 201);
    const pendingMs = await apiFetch(`/api/workspaces/${wsId}/milestones`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Launch Week Countdown",
        targetDate: "2027-05-29",
        releaseId,
        status: "pending",
        completed: false,
      },
    });
    assert.equal(pendingMs.status, 201);

    // Reschedule release date forward by +14 days (2027-06-01 -> 2027-06-15)
    const rescheduleRes = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/reschedule`, {
      method: "POST",
      token: artist.token,
      body: { releaseDate: "2027-06-15" },
    });
    assert.equal(rescheduleRes.status, 200);
    assert.equal(rescheduleRes.json.release.releaseDate, "2027-06-15");
    assert.equal(rescheduleRes.json.release.previousReleaseDate, "2027-06-01");

    // Verify completed phase stayed fixed and pending phase shifted +14d
    const updatedPhases = rescheduleRes.json.release.phases;
    assert.equal(updatedPhases.find((p: any) => p.id === "ph_done").targetDate, "2027-05-01");
    assert.equal(updatedPhases.find((p: any) => p.id === "ph_pending").targetDate, "2027-06-03");

    // Verify workspace milestones: completed stayed fixed, pending shifted +14d
    const msCheck = await apiFetch(`/api/workspaces/${wsId}/milestones`, { token: artist.token });
    const doneFound = msCheck.json.milestones.find((m: any) => m.id === doneMs.json.milestone.id);
    const pendingFound = msCheck.json.milestones.find((m: any) => m.id === pendingMs.json.milestone.id);
    assert.equal(doneFound.targetDate, "2027-05-05");
    assert.equal(pendingFound.targetDate, "2027-06-12");

    // Postpone release cleanly
    const postponeRes = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}`, {
      method: "PATCH",
      token: artist.token,
      body: { status: "postponed", postponedReason: "Clearance adjustment" },
    });
    assert.equal(postponeRes.status, 200);
    assert.equal(postponeRes.json.release.status, "postponed");

    // Cancel release and ensure new cover/rollout requests return 409 Conflict
    const cancelRes = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}`, {
      method: "PUT",
      token: artist.token,
      body: { status: "cancelled" },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.release.status, "cancelled");

    const blockedAfterCancel = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Cover After Cancel",
        serviceId: "cover_design",
        serviceName: "Cover Artwork Design",
        releaseId,
        releaseAssetKey: "cover-artwork",
        briefDetails: "Should be blocked on cancelled release",
      },
    });
    assert.equal(blockedAfterCancel.status, 409);
  });

  it("3. Enforces Cover-First Milestone Gating (ADR-006), hides internal notes/drafts, and unlocks rollout upon Cover Approval & Delivery", async () => {
    const artist = await signupArtist("artist3@keedohub.test", "Vapor Child");
    const wsId = artist.workspace.id;

    const seededRel = db.createRelease(wsId, {
      title: "Midnight Drive",
      artistName: "Vapor Child",
      releaseType: "Single",
      releaseDate: "2027-08-01",
      genre: "Synthwave",
      status: "planning",
    });
    const releaseId = seededRel.id;

    // 3a. Downstream creative-requests blocked with 409 before cover artwork approval
    const downstreamReq = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Pre-Save Promo Kit",
        serviceName: "Pre-Save Promo Kit",
        briefDetails: "Social media kit for pre-save campaign",
        releaseId,
        releaseAssetKey: "pre_save_promo_kit",
      },
    });
    assert.equal(downstreamReq.status, 409);
    assert.ok(downstreamReq.json.error.toLowerCase().includes("cover artwork"));

    // 3b. Downstream /studio/requests and AI Brain request_studio action also enforce 409 cover-first gate
    const studioGateRes = await apiFetch(`/api/workspaces/${wsId}/studio/requests`, {
      method: "POST",
      token: artist.token,
      body: {
        serviceId: "motion_animation",
        serviceName: "Spotify Canvas",
        title: "Canvas Before Cover",
        releaseId,
        releaseAssetKey: "spotify-canvas",
        brief: { concept: "Neon road loop" },
      },
    });
    assert.equal(studioGateRes.status, 409);

    const brainGateRes = await apiFetch(`/api/ai/creative-brain/action`, {
      method: "POST",
      token: artist.token,
      body: {
        workspaceId: wsId,
        toolName: "request_studio",
        args: {
          serviceId: "social_media",
          serviceName: "Release Announcement Graphics",
          title: "Premature Announcement",
          releaseId,
          releaseAssetKey: "release-announcement",
          briefDetails: "Should wait for cover",
        },
      },
    });
    assert.equal(brainGateRes.status, 409);

    // 3c. Commissioning Cover Artwork (Milestone 1) succeeds
    const coverReq = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Drive Cover Art",
        serviceId: "cover_design",
        serviceName: "Cover Artwork Design",
        briefDetails: "Dark neon aesthetic album cover",
        releaseId,
        releaseAssetKey: "cover_artwork",
      },
    });
    assert.equal(coverReq.status, 201);
    const requestId = coverReq.json.request.id;

    const adminToken = await loginAdmin();
    const jobsRes = await apiFetch(`/api/admin/production/jobs`, { token: adminToken });
    const job = jobsRes.json.jobs.find((j: any) => j.requestId === requestId);
    assert.ok(job, "Paired production job must exist");
    const deliverableId = job.deliverables[0].id;

    // Studio adds internal notes + internal_review draft + client_review proof
    await apiFetch(`/api/admin/production/requests/${requestId}/notes`, {
      method: "POST",
      token: adminToken,
      body: {
        internalNotes: "CONFIDENTIAL_STUDIO_NOTE: Do not show to artist client",
        clientVisibleNotes: "First high-contrast concept ready",
      },
    });

    const internalVerRes = await apiFetch(
      `/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Internal WIP Sketch",
          previewUrl: "https://cdn.example.com/internal-wip.jpg",
          fileUrl: "https://cdn.example.com/internal-wip.jpg",
          status: "internal_review",
        },
      }
    );
    assert.equal(internalVerRes.status, 201);

    const clientVerRes = await apiFetch(
      `/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Midnight Drive Cover Proof v2",
          previewUrl: "https://cdn.example.com/midnight-proof-v2.jpg",
          fileUrl: "https://cdn.example.com/midnight-master-v2.png",
          status: "client_review",
        },
      }
    );
    assert.equal(clientVerRes.status, 201);

    // Client GETs production-jobs & release plan -> NEVER sees internalNotes or internal_review version
    const clientJobsRes = await apiFetch(`/api/workspaces/${wsId}/production-jobs`, { token: artist.token });
    assert.equal(clientJobsRes.status, 200);
    const clientJob = clientJobsRes.json.jobs.find((j: any) => j.id === job.id);
    assert.equal(clientJob.internalNotes, undefined);
    assert.ok(
      clientJob.deliverables[0].versions.every((v: any) => v.status !== "internal_review" && v.status !== "internal")
    );
    assert.equal(clientJob.deliverables[0].versions.length, 1);

    const reviewPlanRes = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/plan`, {
      token: artist.token,
    });
    assert.equal(reviewPlanRes.status, 200);
    assert.equal(reviewPlanRes.json.plan.coverMilestone.status, "awaiting_review");
    assert.equal(reviewPlanRes.json.plan.coverMilestone.coverUnlocked, false);
    assert.equal(reviewPlanRes.json.plan.activeJobs[0].internalNotes, undefined);

    // Client requests revision (1/2 on free tier), studio uploads v3 client proof, client approves -> delivers to Library
    const revRes = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/revision`, {
      method: "POST",
      token: artist.token,
      body: {
        deliverableId,
        versionNumber: 2,
        reason: "Brighten artist title typography slightly",
      },
    });
    assert.equal(revRes.status, 201);

    const v3Res = await apiFetch(
      `/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Midnight Drive Cover Proof v3",
          previewUrl: "https://cdn.example.com/midnight-proof-v3.jpg",
          fileUrl: "https://cdn.example.com/midnight-master-v3.png",
          status: "client_review",
        },
      }
    );
    assert.equal(v3Res.status, 201);

    // Client approves cover job (auto-finalizes delivery when all deliverables approved)
    const approveRes = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: artist.token,
      body: { note: "Love v3 typography!" },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.job.status, "DELIVERED");
    assert.ok(approveRes.json.createdAssets.length >= 1);
    assert.equal(approveRes.json.createdAssets[0].releaseId, releaseId);

    // Cover milestone unlocked & release coverUrl populated
    const unlockedPlanRes = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/plan`, {
      token: artist.token,
    });
    assert.equal(unlockedPlanRes.status, 200);
    assert.equal(unlockedPlanRes.json.plan.coverMilestone.status, "delivered");
    assert.equal(unlockedPlanRes.json.plan.coverMilestone.coverUnlocked, true);
    assert.equal(unlockedPlanRes.json.plan.coverMilestone.coverUrl, "https://cdn.example.com/midnight-master-v3.png");

    // Downstream rollout commission now succeeds (201)
    const downstreamRetry = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Pre-Save Promo Kit",
        serviceName: "Pre-Save Promo Kit",
        briefDetails: "Social media kit for pre-save campaign now that cover is approved",
        releaseId,
        releaseAssetKey: "pre_save_promo_kit",
      },
    });
    assert.equal(downstreamRetry.status, 201);
  });

  it("4. Enforces free-tier revision limit, returns grounded AI Release Strategy, and keeps migrations v3 idempotent", async () => {
    const artist = await signupArtist("artist4@keedohub.test", "Stellar Waves");
    const wsId = artist.workspace.id;

    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Ambient Dreams",
        artistName: "Stellar Waves",
        releaseType: "Album",
        releaseDate: "2027-09-10",
        genre: "Ambient",
        targetPlatforms: ["Spotify", "Bandcamp"],
        coverUrl: "https://cdn.example.com/ambient-dreams-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    // Grounded AI recommendations include real release metadata
    const recRes = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/ai-recommendations`, {
      token: artist.token,
    });
    assert.equal(recRes.status, 200);
    assert.ok(recRes.json.recommendations.creativeAngles.length >= 3);
    assert.equal(recRes.json.recommendations.groundedFactsUsed.releaseTitle, "Ambient Dreams");
    assert.deepEqual(recRes.json.recommendations.groundedFactsUsed.platforms, ["Spotify", "Bandcamp"]);

    // Verify free tier revision allowance (2 cycles) blocks 3rd revision with 429
    const coverReq = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Ambient Dreams Cover",
        serviceId: "cover_design",
        serviceName: "Cover Artwork Design",
        releaseId,
        releaseAssetKey: "cover-artwork",
        briefDetails: "Minimalist geometric sleeve",
      },
    });
    const adminToken = await loginAdmin();
    const jobsRes = await apiFetch(`/api/admin/production/jobs`, { token: adminToken });
    const job = jobsRes.json.jobs.find((j: any) => j.requestId === coverReq.json.request.id);
    const deliverableId = job.deliverables[0].id;

    for (let cycle = 1; cycle <= 2; cycle++) {
      await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`, {
        method: "POST",
        token: adminToken,
        body: {
          title: `Proof cycle ${cycle}`,
          previewUrl: `https://cdn.example.com/ambient-v${cycle}.jpg`,
          status: "client_review",
        },
      });
      const r = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/revision`, {
        method: "POST",
        token: artist.token,
        body: { reason: `Revision cycle ${cycle}` },
      });
      assert.equal(r.status, 201);
    }

    await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Proof cycle 3",
        previewUrl: "https://cdn.example.com/ambient-v3.jpg",
        status: "client_review",
      },
    });
    const exceededRev = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/revision`, {
      method: "POST",
      token: artist.token,
      body: { reason: "3rd revision exceeding free plan allowance" },
    });
    assert.equal(exceededRev.status, 429);

    // Migration v3+ idempotency verification
    const schemaSnapshot = (db as any).data;
    const firstReport = runDomainMigrations(schemaSnapshot);
    assert.ok(firstReport.version >= 3);
    const secondReport = runDomainMigrations(schemaSnapshot);
    assert.equal(secondReport.version, firstReport.version);
    assert.equal(secondReport.changed, false);
  });

  it("5. Blocks adversarial Cover-First bypasses (status spoofing, downstream cover phrasing, duplicate covers, studio request swaps) & reconciles Brain requests", async () => {
    const artist = await signupArtist("artist5@keedohub.test", "Echo Pulse");
    const wsId = artist.workspace.id;

    // 5a. Spoofing coverStatus / assetKitStatus on POST /releases -> 403
    const spoofCreate = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Spoof Attempt",
        artistName: "Echo Pulse",
        releaseType: "Single",
        releaseDate: "2027-10-10",
        coverStatus: "delivered",
      },
    });
    assert.equal(spoofCreate.status, 403);

    const seededRel = db.createRelease(wsId, {
      title: "Silver Lining",
      artistName: "Echo Pulse",
      releaseType: "Single",
      releaseDate: "2027-10-10",
      genre: "Electronic",
      status: "planning",
    });
    const releaseId = seededRel.id;

    // 5b. Spoofing coverStatus or assetKitStatus via PATCH /releases -> 403
    const spoofPatch = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}`, {
      method: "PATCH",
      token: artist.token,
      body: { coverStatus: "approved" },
    });
    assert.equal(spoofPatch.status, 403);

    const spoofKitPatch = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}`, {
      method: "PATCH",
      token: artist.token,
      body: { assetKitStatus: { "spotify-canvas": "Delivered" } },
    });
    assert.equal(spoofKitPatch.status, 403);

    // Plan must still show coverUnlocked: false
    const planCheck = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/plan`, {
      token: artist.token,
    });
    assert.equal(planCheck.status, 200);
    assert.equal(planCheck.json.plan.coverMilestone.coverUnlocked, false);

    // 5c. Downstream phrases mentioning "cover art" (e.g. promo/reveal) must NOT bypass Milestone 1 gating
    const trickyPromo = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Social Media Promo featuring Cover Art",
        serviceName: "Social Media Promo featuring Cover Art",
        briefDetails: "Carousel posts showcasing artwork",
        releaseId,
      },
    });
    assert.equal(trickyPromo.status, 409);

    const trickyReveal = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "TikTok Cover Art Reveal Reel",
        serviceName: "TikTok Cover Art Reveal Reel",
        briefDetails: "Motion reveal for TikTok",
        releaseId,
      },
    });
    assert.equal(trickyReveal.status, 409);

    // 5d. Unlinked studio request swapped onto gated release via PUT /studio/requests/:id -> 409
    const unlinkedStudio = await apiFetch(`/api/workspaces/${wsId}/studio/requests`, {
      method: "POST",
      token: artist.token,
      body: {
        serviceId: "motion_animation",
        serviceName: "Motion Visuals",
        title: "Canvas Teaser",
        brief: { concept: "Neon road" },
      },
    });
    assert.equal(unlinkedStudio.status, 201);
    const swapAttempt = await apiFetch(
      `/api/workspaces/${wsId}/studio/requests/${unlinkedStudio.json.request.id}`,
      {
        method: "PUT",
        token: artist.token,
        body: { releaseId },
      }
    );
    assert.equal(swapAttempt.status, 409);

    // 5e. Commission Cover Artwork, then reject duplicate active cover commission on same release (409)
    const firstCover = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Silver Lining Cover",
        serviceId: "cover_design",
        serviceName: "Cover Artwork Design",
        briefDetails: "Minimalist monochrome portrait",
        releaseId,
        releaseAssetKey: "cover-artwork",
      },
    });
    assert.equal(firstCover.status, 201);

    const duplicateCover = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Second Silver Lining Cover",
        serviceId: "cover_design",
        serviceName: "Cover Artwork Design",
        briefDetails: "Competing cover request",
        releaseId,
        releaseAssetKey: "cover-artwork",
      },
    });
    assert.equal(duplicateCover.status, 409);
    assert.equal(duplicateCover.json.code, "DUPLICATE_ACTIVE_COVER_REQUEST");

    // 5f. Creative Brain request_studio for cover on second release propagates releaseId onto paired production_job
    const seededRel2 = db.createRelease(wsId, {
      title: "Brain Linked Drop",
      artistName: "Echo Pulse",
      releaseType: "Single",
      releaseDate: "2027-11-11",
      genre: "Electronic",
      status: "planning",
    });
    const rel2 = { json: { release: seededRel2 } };

    const brainCover = await apiFetch(`/api/ai/creative-brain/action`, {
      method: "POST",
      token: artist.token,
      body: {
        workspaceId: wsId,
        toolName: "request_studio",
        args: {
          serviceId: "cover_design",
          serviceName: "Cover Artwork Design",
          releaseId: rel2.json.release.id,
          briefDetails: "Retro chrome sleeve",
        },
      },
    });
    assert.equal(brainCover.status, 200);
    assert.ok(brainCover.json.receipt.payload.productionJobId);
    const createdJob = db.getProductionJobById(brainCover.json.receipt.payload.productionJobId);
    assert.equal(createdJob?.releaseId, rel2.json.release.id);
    assert.equal(createdJob?.releaseAssetKey, "cover-artwork");
  });

  it("6. Prevents internal-only draft approval/delivery leakage and restricts Library delivery strictly to client-facing versions", async () => {
    const artist = await signupArtist("artist6@keedohub.test", "Kinetix");
    const wsId = artist.workspace.id;
    const adminToken = await loginAdmin();

    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Glass Cathedral",
        artistName: "Kinetix",
        releaseType: "EP",
        releaseDate: "2027-12-05",
        coverUrl: "https://cdn.example.com/glass-cathedral-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    const coverReq = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Glass Cathedral Cover",
        serviceId: "cover_design",
        serviceName: "Cover Artwork Design",
        briefDetails: "Stained glass prism cover",
        releaseId,
        releaseAssetKey: "cover-artwork",
      },
    });
    assert.equal(coverReq.status, 201);

    const jobsRes = await apiFetch(`/api/admin/production/jobs`, { token: adminToken });
    const job = jobsRes.json.jobs.find((j: any) => j.requestId === coverReq.json.request.id);
    const deliverableId = job.deliverables[0].id;

    // Admin uploads ONLY an internal_review draft
    const internalVer = await apiFetch(
      `/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Internal Only Rough Sketch",
          previewUrl: "https://cdn.example.com/internal-rough.jpg",
          fileUrl: "https://cdn.example.com/internal-rough.jpg",
          status: "internal_review",
        },
      }
    );
    assert.equal(internalVer.status, 201);

    // Client approval on internal-only draft MUST fail (409) and NOT unlock milestone
    const badApprove = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: artist.token,
      body: { note: "Trying to approve internal draft" },
    });
    assert.equal(badApprove.status, 409);

    // Admin delivery of internal-only draft MUST fail (409) and leave Library empty
    const badAdminDeliver = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { note: "Premature internal delivery" },
    });
    assert.equal(badAdminDeliver.status, 409);

    const assetsBefore = await apiFetch(`/api/workspaces/${wsId}/assets`, { token: artist.token });
    assert.equal(assetsBefore.json.assets.length, 0);

    // Admin uploads client_review proof alongside internal draft -> client approves -> ONLY client proof lands in Library
    const proofVer = await apiFetch(
      `/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Glass Cathedral Client Master",
          previewUrl: "https://cdn.example.com/glass-client.jpg",
          fileUrl: "https://cdn.example.com/glass-master.png",
          status: "client_review",
        },
      }
    );
    assert.equal(proofVer.status, 201);

    const goodApprove = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: artist.token,
      body: { note: "Approved official proof" },
    });
    assert.equal(goodApprove.status, 200);
    assert.equal(goodApprove.json.createdAssets.length, 1);
    assert.equal(goodApprove.json.createdAssets[0].url, "https://cdn.example.com/glass-master.png");
    assert.ok(
      !goodApprove.json.createdAssets.some((a: any) => a.url.includes("internal-rough")),
      "Internal draft must never leak into delivered customer assets"
    );
  });

  it("7. Enforces authentication, cross-workspace isolation, Brand/Artist identity separation, and workspace RBAC on all Phase 3 routes", async () => {
    const artistA = await signupArtist("artist7a@keedohub.test", "Artist Alpha");
    const artistB = await signupArtist("artist7b@keedohub.test", "Artist Beta");

    const legacyWorkspace = db.createWorkspace(
      artistB.user.id,
      "Historical Brand workspace",
      "brand",
      "Retained legacy record."
    );

    const wsA = artistA.workspace.id;
    const relRes = await apiFetch(`/api/workspaces/${wsA}/releases`, {
      method: "POST",
      token: artistA.token,
      body: {
        title: "Protected Release",
        artistName: "Artist Alpha",
        releaseType: "Single",
        releaseDate: "2027-07-07",
        coverUrl: "https://cdn.example.com/protected-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const relId = relRes.json.release.id;

    // 7a. Unauthenticated requests -> 401
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/releases`)).status, 401);
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/releases/${relId}/plan`)).status, 401);
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/artist-dna`)).status, 401);

    // 7b. Cross-workspace Artist B -> 403 across all Phase 3 endpoints
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/releases`, { token: artistB.token })).status, 403);
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/releases/${relId}`, { token: artistB.token })).status, 403);
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/releases/${relId}/plan`, { token: artistB.token })).status, 403);
    assert.equal(
      (
        await apiFetch(`/api/workspaces/${wsA}/releases/${relId}/reschedule`, {
          method: "POST",
          token: artistB.token,
          body: { releaseDate: "2027-08-08" },
        })
      ).status,
      403
    );
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/releases/${relId}/ai-recommendations`, { token: artistB.token })).status, 403);
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/artist-dna`, { token: artistB.token })).status, 403);

    // 7c. Preserved legacy workspace cannot hit Artist Release OS routes or AI tools -> 410.
    assert.equal((await apiFetch(`/api/workspaces/${legacyWorkspace.id}/releases`, { token: artistB.token })).status, 410);
    assert.equal((await apiFetch(`/api/workspaces/${legacyWorkspace.id}/artist-dna`, { token: artistB.token })).status, 410);
    assert.equal(
      (
        await apiFetch(`/api/ai/creative-brain/action`, {
          method: "POST",
          token: artistB.token,
          body: { workspaceId: legacyWorkspace.id, toolName: "create_release", args: { title: "Legacy Single" } },
        })
      ).status,
      410
    );

    // 7d. Intra-workspace RBAC (viewer vs client)
    const viewerUser = await signupArtist("viewer7@keedohub.test", "Viewer Member");
    const clientUser = await signupArtist("client7@keedohub.test", "Client Member");
    db.addWorkspaceMember(wsA, {
      userId: viewerUser.user.id,
      name: "Viewer Member",
      email: "viewer7@keedohub.test",
      role: "viewer",
      status: "active",
    });
    db.addWorkspaceMember(wsA, {
      userId: clientUser.user.id,
      name: "Client Member",
      email: "client7@keedohub.test",
      role: "client",
      status: "active",
    });

    // Viewer can read, cannot mutate
    assert.equal((await apiFetch(`/api/workspaces/${wsA}/releases/${relId}/plan`, { token: viewerUser.token })).status, 200);
    assert.equal(
      (
        await apiFetch(`/api/workspaces/${wsA}/releases`, {
          method: "POST",
          token: viewerUser.token,
          body: { title: "Viewer Drop", artistName: "X", releaseDate: "2027-09-09" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiFetch(`/api/workspaces/${wsA}/releases/${relId}`, {
          method: "PATCH",
          token: viewerUser.token,
          body: { title: "Hacked" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiFetch(`/api/workspaces/${wsA}/releases/${relId}/reschedule`, {
          method: "POST",
          token: viewerUser.token,
          body: { releaseDate: "2027-10-01" },
        })
      ).status,
      403
    );
    assert.equal(
      (await apiFetch(`/api/workspaces/${wsA}/releases/${relId}`, { method: "DELETE", token: viewerUser.token })).status,
      403
    );
    assert.equal(
      (
        await apiFetch(`/api/workspaces/${wsA}/artist-dna`, {
          method: "PUT",
          token: viewerUser.token,
          body: { genre: "Polka" },
        })
      ).status,
      403
    );

    // Client cannot create/mutate/reschedule releases
    assert.equal(
      (
        await apiFetch(`/api/workspaces/${wsA}/releases`, {
          method: "POST",
          token: clientUser.token,
          body: { title: "Client Drop", artistName: "X", releaseDate: "2027-09-09" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiFetch(`/api/workspaces/${wsA}/releases/${relId}`, {
          method: "PATCH",
          token: clientUser.token,
          body: { status: "cancelled" },
        })
      ).status,
      403
    );
  });

  it("8. Supports full CRUD, mixed release types, catalog dates, cancelled reschedule blocking (409), AI Brain validation, and production persistence fail-fast", async () => {
    const artist = await signupArtist("artist8@keedohub.test", "Velvet Orbit");
    const wsId = artist.workspace.id;

    // Mixtape + catalog/past release date supported
    const mixtapeRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Archive Sessions",
        artistName: "Velvet Orbit",
        releaseType: "mixtape",
        releaseDate: "1999-04-20",
        genre: "Lo-Fi Soul",
        coverUrl: "https://cdn.example.com/archive-sessions-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(mixtapeRes.status, 201);
    assert.equal(mixtapeRes.json.release.releaseType, "Mixtape");
    const relId = mixtapeRes.json.release.id;

    // GET single release
    const singleGet = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, { token: artist.token });
    assert.equal(singleGet.status, 200);
    assert.equal(singleGet.json.release.title, "Archive Sessions");

    // Edit release details + invalid status rejected (400)
    const badStatus = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, {
      method: "PATCH",
      token: artist.token,
      body: { status: "nonexistent_status" },
    });
    assert.equal(badStatus.status, 400);

    const editRes = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, {
      method: "PATCH",
      token: artist.token,
      body: {
        title: "Archive Sessions (Deluxe)",
        releaseType: "deluxe",
        status: "postponed",
        postponedReason: "Adding bonus stems",
      },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.json.release.title, "Archive Sessions (Deluxe)");
    assert.equal(editRes.json.release.releaseType, "Deluxe");
    assert.equal(editRes.json.release.status, "postponed");

    // Resume from postponed -> planning
    const resumeRes = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, {
      method: "PATCH",
      token: artist.token,
      body: { status: "planning", postponedReason: "" },
    });
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.json.release.status, "planning");

    // Cancel release, then verify rescheduling via /reschedule AND PATCH returns 409
    const cancelRes = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, {
      method: "PUT",
      token: artist.token,
      body: { status: "cancelled" },
    });
    assert.equal(cancelRes.status, 200);

    const rescheduleCancelled = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}/reschedule`, {
      method: "POST",
      token: artist.token,
      body: { releaseDate: "2028-01-01" },
    });
    assert.equal(rescheduleCancelled.status, 409);

    const patchDateCancelled = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, {
      method: "PATCH",
      token: artist.token,
      body: { releaseDate: "2028-01-01" },
    });
    assert.equal(patchDateCancelled.status, 409);

    // DELETE release cleanly removes record
    const delRes = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(delRes.status, 200);
    const missingGet = await apiFetch(`/api/workspaces/${wsId}/releases/${relId}`, { token: artist.token });
    assert.equal(missingGet.status, 404);

    // AI Brain create_release rejects invalid calendar date with 400
    const badBrainRelease = await apiFetch(`/api/ai/creative-brain/action`, {
      method: "POST",
      token: artist.token,
      body: {
        workspaceId: wsId,
        toolName: "create_release",
        args: {
          title: "Bad Brain Date",
          releaseDate: "2027-02-31",
        },
      },
    });
    assert.equal(badBrainRelease.status, 400);

    // Explicit DB_ENGINE=postgres MUST fail fast without DATABASE_URL; unconfigured production falls back to json
    assert.throws(
      () => resolvePersistenceConfig({ NODE_ENV: "production", DB_ENGINE: "postgres" } as NodeJS.ProcessEnv),
      /DATABASE_URL/i
    );
    assert.deepEqual(
      resolvePersistenceConfig({ NODE_ENV: "production" } as NodeJS.ProcessEnv),
      { engine: "json" }
    );
  });
});
