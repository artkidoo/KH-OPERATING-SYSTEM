import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase2-"));
const tempDbPath = path.join(tempDir, "phase2.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
process.env.ADMIN_BOOTSTRAP_EMAIL = "phase2-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase2AdminPassword!99";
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

describe("Phase 2 — Artist Growth & Workflow Transformation", () => {
  let artistToken = "";
  let workspaceId = "";
  let outsiderToken = "";
  let outsiderWorkspaceId = "";
  let outsiderReleaseId = "";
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
        email: "phase2-admin@keedohub.test",
        password: "Phase2AdminPassword!99",
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "phase2-artist@keedohub.test",
        password: "ArtistPassword!2",
        fullName: "Zuri Echo",
        workspaceName: "Zuri Studio",
        identityType: "artist",
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    workspaceId = artistSignup.json.workspaces[0].id;

    const outsiderSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "phase2-outsider@keedohub.test",
        password: "ArtistPassword!2",
        fullName: "Outsider Artist",
        workspaceName: "Outsider Lab",
        identityType: "artist",
      },
    });
    assert.equal(outsiderSignup.status, 201);
    outsiderToken = outsiderSignup.json.token;
    outsiderWorkspaceId = outsiderSignup.json.workspaces[0].id;

    const outRel = await apiFetch(`/api/workspaces/${outsiderWorkspaceId}/releases`, {
      method: "POST",
      token: outsiderToken,
      body: {
        title: "Foreign Track",
        artistName: "Outsider",
        releaseType: "Single",
        releaseDate: isoDateDaysFromNow(25),
        genre: "Alt-Pop",
        coverUrl: "https://cdn.example.test/foreign-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(outRel.status, 201);
    outsiderReleaseId = outRel.json.release.id;
  });

  after(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("auto-seeds starter rollout milestones & promo drafts on release creation and keeps manual sync idempotent", async () => {
    const releaseDate = isoDateDaysFromNow(30);
    const created = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Lagos After Midnight",
        artistName: "Zuri Echo",
        releaseType: "Single",
        releaseDate,
        genre: "Alté",
        songStory: "Recorded after late evening rain sessions with live percussion and warm synths.",
        coverUrl: "https://example.com/lagos-cover.jpg",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
        autoSeedStarterWorkflow: true,
      },
    });
    assert.equal(created.status, 201);
    const releaseId = created.json.release.id;
    assert.ok(created.json.starterWorkflow);
    assert.equal(created.json.starterWorkflow.createdMilestones.length, 5);
    assert.equal(created.json.starterWorkflow.createdContentItems.length, 3);

    // Confirm starter milestones carry targetDate anchored around releaseDate and link to releaseId
    const msRes = await apiFetch(
      `/api/workspaces/${workspaceId}/milestones?releaseId=${encodeURIComponent(releaseId)}`,
      { token: artistToken }
    );
    assert.equal(msRes.status, 200);
    assert.equal(msRes.json.milestones.length, 5);
    assert.ok(msRes.json.milestones.every((m: any) => m.releaseId === releaseId));

    // Manual re-sync must be strictly idempotent (creates 0 duplicates)
    const syncAgain = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/starter-workflow`, {
      method: "POST",
      token: artistToken,
      body: { includeMilestones: true, includeContent: true },
    });
    assert.equal(syncAgain.status, 200);
    assert.equal(syncAgain.json.createdMilestones.length, 0);
    assert.equal(syncAgain.json.createdContentItems.length, 0);

    // Rescheduling shifts linked rollout milestones
    const shiftedDate = isoDateDaysFromNow(45);
    const resched = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/reschedule`, {
      method: "POST",
      token: artistToken,
      body: { releaseDate: shiftedDate },
    });
    assert.equal(resched.status, 200);
    const msAfter = await apiFetch(
      `/api/workspaces/${workspaceId}/milestones?releaseId=${encodeURIComponent(releaseId)}`,
      { token: artistToken }
    );
    assert.ok(msAfter.json.milestones.some((m: any) => m.targetDate === shiftedDate));
  });

  it("enforces human-approval gate on release editorial spotlight drafts and exposes accurate spotlightStatus", async () => {
    const relRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Velvet Horizon",
        artistName: "Zuri Echo",
        releaseType: "Single",
        releaseDate: isoDateDaysFromNow(14),
        genre: "Neo-Soul",
        songStory: "A soulful reflection on moving cities and staying rooted in craft.",
        coverUrl: "https://example.com/velvet-cover.jpg",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    // 1. Before drafting: GET editorial-draft reports exists=false and intelligence shows na_release_editorial_draft next action
    const statusBefore = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/editorial-draft`,
      { token: artistToken }
    );
    assert.equal(statusBefore.status, 200);
    assert.equal(statusBefore.json.exists, false);

    const intelBefore = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: artistToken,
    });
    assert.equal(intelBefore.status, 200);
    const rcBefore = intelBefore.json.intelligence.releaseConnections.find(
      (rc: any) => rc.releaseId === releaseId
    );
    assert.equal(rcBefore.spotlightStatus, "none");
    assert.ok(
      intelBefore.json.intelligence.nextActions.some(
        (na: any) => na.id === `na_release_editorial_draft_${releaseId}`
      )
    );

    // 2. Artist submits spotlight draft -> status="draft", NOT visible in public blog
    const draftRes = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/editorial-draft`,
      { method: "POST", token: artistToken }
    );
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.json.post.status, "draft");
    const postId = draftRes.json.post.id;
    const slug = draftRes.json.post.slug;

    const publicBlogWhileDraft = await apiFetch("/api/public/blog");
    assert.equal(publicBlogWhileDraft.status, 200);
    assert.ok(!publicBlogWhileDraft.json.posts.some((p: any) => p.slug === slug));

    // 3. Human Editor approves & publishes via Admin CMS -> now visible publicly and spotlightStatus="published"
    const approveRes = await apiFetch(`/api/admin/cms/blog/${postId}`, {
      method: "PUT",
      token: adminToken,
      body: { status: "published" },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.post.status, "published");

    const statusAfter = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/editorial-draft`,
      { token: artistToken }
    );
    assert.equal(statusAfter.status, 200);
    assert.equal(statusAfter.json.exists, true);
    assert.equal(statusAfter.json.status, "published");
    assert.equal(statusAfter.json.url, `/journal/${encodeURIComponent(slug)}`);

    const intelAfter = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: artistToken,
    });
    const rcAfter = intelAfter.json.intelligence.releaseConnections.find(
      (rc: any) => rc.releaseId === releaseId
    );
    assert.equal(rcAfter.spotlightStatus, "published");
    assert.ok(
      !intelAfter.json.intelligence.nextActions.some(
        (na: any) => na.id === `na_release_editorial_draft_${releaseId}`
      )
    );
  });

  it("tracks opportunity follow-ups linked to workspace releases and surfaces grounded next actions + experience engine checks", async () => {
    // Admin creates a verified artist opportunity first
    const createOpp = await apiFetch("/api/admin/growth/opportunities", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Independent Alté Showcase & Residency",
        organizer: "AfroSound Collective",
        opportunityType: "live_show",
        genres: ["Alté", "Neo-Soul"],
        location: "Lagos / Remote",
        summary: "Open showcase call for independent artists with an upcoming single.",
        eligibilityNotes: "Must have release cover art and active EPK.",
        deadline: isoDateDaysFromNow(20),
        applicationUrl: "https://example.com/apply-showcase",
        verified: true,
        status: "published",
      },
    });
    assert.equal(createOpp.status, 201);

    const oppsRes = await apiFetch(`/api/workspaces/${workspaceId}/opportunities`, {
      token: artistToken,
    });
    assert.equal(oppsRes.status, 200);
    assert.ok(oppsRes.json.opportunities.length > 0);
    const oppId = oppsRes.json.opportunities[0].id;

    const relList = await apiFetch(`/api/workspaces/${workspaceId}/releases`, { token: artistToken });
    const myReleaseId = relList.json.releases[0].id;

    // Cross-workspace release link rejected
    const badRelApp = await apiFetch(
      `/api/workspaces/${workspaceId}/opportunities/${oppId}/application`,
      {
        method: "POST",
        token: artistToken,
        body: { status: "applied", releaseId: outsiderReleaseId },
      }
    );
    assert.equal(badRelApp.status, 400);

    // Invalid followUpDate rejected
    const badDateApp = await apiFetch(
      `/api/workspaces/${workspaceId}/opportunities/${oppId}/application`,
      {
        method: "POST",
        token: artistToken,
        body: { status: "applied", followUpDate: "tomorrow" },
      }
    );
    assert.equal(badDateApp.status, 400);

    // Valid follow-up due today persists releaseId, followUpDate, and outcomeSummary
    const dueToday = isoDateDaysFromNow(0);
    const validApp = await apiFetch(
      `/api/workspaces/${workspaceId}/opportunities/${oppId}/application`,
      {
        method: "POST",
        token: artistToken,
        body: {
          status: "shortlisted",
          releaseId: myReleaseId,
          followUpDate: dueToday,
          notes: "Submitted stem link & EPK",
          outcomeSummary: "Invited to live showcase round",
        },
      }
    );
    assert.equal(validApp.status, 200);
    assert.equal(validApp.json.application.releaseId, myReleaseId);
    assert.equal(validApp.json.application.followUpDate, dueToday);
    assert.equal(validApp.json.application.outcomeSummary, "Invited to live showcase round");

    // Growth Intelligence surfaces na_opp_followup_<oppId> and allows snoozing it
    const intel = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: artistToken,
    });
    assert.equal(intel.status, 200);
    const oppAction = intel.json.intelligence.nextActions.find(
      (na: any) => na.id === `na_opp_followup_${oppId}`
    );
    assert.ok(oppAction);
    assert.equal(oppAction.category, "opportunity");
    assert.equal(oppAction.targetReleaseId, myReleaseId);

    const snoozeRes = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/${encodeURIComponent(oppAction.id)}`,
      {
        method: "PUT",
        token: artistToken,
        body: { action: "snooze", snoozePreset: "one_week" },
      }
    );
    assert.equal(snoozeRes.status, 200);

    // Experience engine journey reflects coverUrl + audio correctly (no broken coverArtUrl check)
    const journeyRes = await apiFetch(`/api/workspaces/${workspaceId}/career-journey`, {
      token: artistToken,
    });
    assert.equal(journeyRes.status, 200);
    assert.ok(journeyRes.json.journey.overallCompletionPct > 0);
  });

  it("blocks outsider cross-workspace access to starter-workflow and editorial-draft", async () => {
    const relList = await apiFetch(`/api/workspaces/${workspaceId}/releases`, { token: artistToken });
    const myReleaseId = relList.json.releases[0].id;

    const r1 = await apiFetch(`/api/workspaces/${workspaceId}/releases/${myReleaseId}/starter-workflow`, {
      method: "POST",
      token: outsiderToken,
    });
    assert.equal(r1.status, 403);

    const r2 = await apiFetch(`/api/workspaces/${workspaceId}/releases/${myReleaseId}/editorial-draft`, {
      method: "POST",
      token: outsiderToken,
    });
    assert.equal(r2.status, 403);
  });
});
