import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase1-home-"));
const tempDbPath = path.join(tempDir, "phase1-home.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
process.env.ADMIN_BOOTSTRAP_EMAIL = "phase1-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase1AdminPassword!99";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let server: http.Server;
let baseUrl = "";

async function apiFetch(route: string, options: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

function isoDateDaysFromNow(days: number): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

describe("Phase 1 — Artist Home Workflow Gating & Next-Action Integrity", () => {
  let artistToken = "";
  let workspaceId = "";
  let adminToken = "";

  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "phase1-admin@keedohub.test",
        password: "Phase1AdminPassword!99",
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "phase1-artist@keedohub.test",
        password: "ArtistPassword!1",
        fullName: "Nia Sol",
        workspaceName: "Nia Sol Sound",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    workspaceId = artistSignup.json.workspaces[0].id;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("gates awaiting_customer_action strictly on customer-held turns (CLIENT_REVIEW / CLARIFICATION_REQUESTED) and moves REVISION_REQUESTED to awaiting_production", async () => {
    const reqRes = await apiFetch(`/api/workspaces/${workspaceId}/creative-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Press Kit Visual Pack",
        serviceId: "srv_press_kit",
        serviceName: "Press Kit & Visuals",
        briefDetails: "Editorial portraits with warm amber lighting",
      },
    });
    assert.equal(reqRes.status, 201);
    const reqId = reqRes.json.request.id;
    const job = db.getProductionJobs(workspaceId).find((j) => j.requestId === reqId);
    assert.ok(job, "Expected production job linked to creative request");

    // 1. Move request to CLARIFICATION_REQUESTED -> lifecycle = awaiting_customer_action & nextAction includes na_clarify_brief_
    const reqRecord = db.getCreativeRequests(workspaceId).find((r) => r.id === reqId)!;
    (reqRecord as any).lifecycleStatus = "CLARIFICATION_REQUESTED";
    reqRecord.status = "in_review" as any;
    db.persist();

    const clarifyLifecycle = await apiFetch(`/api/workspaces/${workspaceId}/lifecycle`, {
      token: artistToken,
    });
    assert.equal(clarifyLifecycle.status, 200);
    assert.equal(clarifyLifecycle.json.summary.lifecycle.state, "awaiting_customer_action");

    const clarifyIntel = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: artistToken,
    });
    assert.equal(clarifyIntel.status, 200);
    assert.ok(
      clarifyIntel.json.intelligence.nextActions.some(
        (na: any) => na.id === `na_clarify_brief_${reqId}` && na.priority === "urgent"
      )
    );

    // Snoozing and reopening na_clarify_brief_ persists cleanly
    const snoozeClarify = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_clarify_brief_${reqId}`,
      {
        method: "PUT",
        token: artistToken,
        body: { action: "snooze", snoozePreset: "tomorrow" },
      }
    );
    assert.equal(snoozeClarify.status, 200);
    assert.ok(
      snoozeClarify.json.intelligence.managedActions.snoozed.some(
        (na: any) => na.id === `na_clarify_brief_${reqId}`
      )
    );
    const reopenClarify = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_clarify_brief_${reqId}`,
      {
        method: "PUT",
        token: artistToken,
        body: { action: "reopen" },
      }
    );
    assert.equal(reopenClarify.status, 200);

    // 2. Move job to CLIENT_REVIEW -> awaiting_customer_action
    (reqRecord as any).lifecycleStatus = "CLIENT_REVIEW";
    reqRecord.status = "in_review" as any;
    db.updateProductionJob(job!.id, { status: "CLIENT_REVIEW" });
    const reviewLifecycle = await apiFetch(`/api/workspaces/${workspaceId}/lifecycle`, {
      token: artistToken,
    });
    assert.equal(reviewLifecycle.json.summary.lifecycle.state, "awaiting_customer_action");

    // 3. Move job to REVISION_REQUESTED -> Studio holds the turn (awaiting_production, NOT awaiting_customer_action)
    (reqRecord as any).lifecycleStatus = "REVISION_REQUESTED";
    reqRecord.status = "in_progress" as any;
    db.updateProductionJob(job!.id, { status: "REVISION_REQUESTED" });
    const revLifecycle = await apiFetch(`/api/workspaces/${workspaceId}/lifecycle`, {
      token: artistToken,
    });
    assert.equal(revLifecycle.json.summary.lifecycle.state, "awaiting_production");

    // Clean up request/job to cancelled so subsequent release test starts clean
    (reqRecord as any).lifecycleStatus = "CANCELLED";
    reqRecord.status = "cancelled" as any;
    db.updateProductionJob(job!.id, { status: "CANCELLED" });
  });

  it("gates release cover artwork workflow stages accurately and automatically unlocks downstream rollout once approved", async () => {
    const relRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Amber Skies",
        artistName: "Nia Sol",
        releaseType: "Single",
        releaseDate: isoDateDaysFromNow(18),
        genre: "Alternative R&B",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    // 1. Before cover request: na_release_missing_cover_ exists and plan coverUnlocked is false
    const intel1 = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: artistToken,
    });
    assert.ok(
      intel1.json.intelligence.nextActions.some(
        (na: any) => na.id === `na_release_missing_cover_${releaseId}`
      )
    );
    const plan1 = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/plan`, {
      token: artistToken,
    });
    assert.equal(plan1.json.plan.coverMilestone.coverUnlocked, false);
    assert.equal(plan1.json.plan.coverMilestone.status, "not_requested");

    // 2. Downstream announcement deliverable is gated before cover approval
    const blockedRolloutReq = await apiFetch(`/api/workspaces/${workspaceId}/creative-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Release Announcement Kit",
        serviceId: "release_announcement",
        serviceName: "Release Announcement",
        briefDetails: "Should wait for cover approval",
        releaseId,
        releaseAssetKey: "release-announcement",
      },
    });
    assert.equal(blockedRolloutReq.status, 409);

    // 3. Submit Cover Artwork request -> studio is producing cover -> suppresses misleading na_release_missing_cover_
    const coverReqRes = await apiFetch(`/api/workspaces/${workspaceId}/creative-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Amber Skies Cover Artwork",
        serviceId: "cover_design",
        serviceName: "Cover Artwork Design",
        briefDetails: "Warm golden hour silhouette portrait",
        releaseId,
        releaseAssetKey: "cover_artwork",
      },
    });
    assert.equal(coverReqRes.status, 201);

    const intelWhileInProduction = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/intelligence`,
      { token: artistToken }
    );
    assert.equal(
      intelWhileInProduction.json.intelligence.nextActions.some(
        (na: any) => na.id === `na_release_missing_cover_${releaseId}`
      ),
      false,
      "Should not tell artist cover artwork is missing while a studio cover request is active"
    );

    // 4. Studio uploads client_review proof -> na_pending_studio_review surfaces and na_release_missing_cover_ stays suppressed
    const coverJob = db
      .getProductionJobs(workspaceId)
      .find((j) => j.releaseId === releaseId && j.status !== "CANCELLED");
    assert.ok(coverJob);
    const deliverableId = coverJob!.deliverables[0].id;

    const proofRes = await apiFetch(
      `/api/admin/production/jobs/${coverJob!.id}/deliverables/${deliverableId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          title: "Amber Skies Cover Proof v1",
          previewUrl: "https://cdn.example.com/amber-proof-v1.jpg",
          fileUrl: "https://cdn.example.com/amber-master-v1.png",
          status: "client_review",
        },
      }
    );
    assert.equal(proofRes.status, 201);

    const intelAtReview = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: artistToken,
    });
    assert.ok(
      intelAtReview.json.intelligence.nextActions.some(
        (na: any) => na.id === "na_pending_studio_review"
      ),
      "Expected na_pending_studio_review while cover proof awaits client review"
    );
    assert.equal(
      intelAtReview.json.intelligence.nextActions.some(
        (na: any) => na.id === `na_release_missing_cover_${releaseId}`
      ),
      false
    );

    // 5. Artist approves cover job -> automatically unlocks downstream rollout
    const approveRes = await apiFetch(
      `/api/workspaces/${workspaceId}/production-jobs/${coverJob!.id}/approve`,
      {
        method: "POST",
        token: artistToken,
        body: { note: "Approved cover artwork" },
      }
    );
    assert.equal(approveRes.status, 200);

    const planUnlocked = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/plan`,
      { token: artistToken }
    );
    assert.equal(planUnlocked.json.plan.coverMilestone.coverUnlocked, true);
    assert.equal(planUnlocked.json.plan.coverMilestone.status, "delivered");

    const unblockedRolloutReq = await apiFetch(`/api/workspaces/${workspaceId}/creative-requests`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Release Announcement Kit",
        serviceId: "release_announcement",
        serviceName: "Release Announcement",
        briefDetails: "Rollout pack after cover approval",
        releaseId,
        releaseAssetKey: "release-announcement",
      },
    });
    assert.equal(unblockedRolloutReq.status, 201);
  });

  it("keeps ArtistHome focused and free of removed multi-card bloat and redundant queries", () => {
    const artistHomePath = path.join(process.cwd(), "src", "components", "workspace", "ArtistHome.tsx");
    const source = fs.readFileSync(artistHomePath, "utf-8");

    assert.equal(source.includes("LifecycleIntelligenceStrip"), false);
    assert.equal(source.includes("WorkspaceCulturePulse"), false);
    assert.equal(source.includes("RequestCoverArtworkModal"), false);
    assert.equal(source.includes("api.growth.getOverview"), false);
    assert.equal(source.includes("api.contentItems.list"), false);
    assert.equal(source.includes("Recommended For You Today"), false);
    assert.equal(source.includes("Recent Studio Deliveries"), false);
    assert.equal(source.includes("Career Objectives"), false);

    // Ensure deleted obsolete child file does not exist
    const deletedStripPath = path.join(
      process.cwd(),
      "src",
      "components",
      "workspace",
      "LifecycleIntelligenceStrip.tsx"
    );
    assert.equal(fs.existsSync(deletedStripPath), false);
  });
});
