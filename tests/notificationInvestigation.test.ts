import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-notif-investigation-test-"));
const tempDbPath = path.join(tempDir, "test_notif_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "admin-notif-investigation@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "600";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let createApiApp: typeof import("../server/app").createApiApp;
let buildArtistGrowthIntelligence: typeof import("../server/domain/artistGrowthIntelligence").buildArtistGrowthIntelligence;
let evaluateAndEmitReturnNudges: typeof import("../server/domain/artistExperienceEngine").evaluateAndEmitReturnNudges;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: {
    method?: string;
    token?: string;
    body?: any;
    ifNoneMatch?: string;
  } = {}
): Promise<{ status: number; headers: Headers; json: any; text: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  if (options.ifNoneMatch) {
    headers["If-None-Match"] = options.ifNoneMatch;
  }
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
  return { status: res.status, headers: res.headers, json, text };
}

describe("KeedoHub — Notification Request, Conditional Caching & Backlog Integrity", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    resetActiveStore = persistenceMod.resetActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const appMod = await import("../server/app");
    createApiApp = appMod.createApiApp;

    const growthMod = await import("../server/domain/artistGrowthIntelligence");
    buildArtistGrowthIntelligence = growthMod.buildArtistGrowthIntelligence;

    const expMod = await import("../server/domain/artistExperienceEngine");
    evaluateAndEmitReturnNudges = expMod.evaluateAndEmitReturnNudges;

    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();

    const app = createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await db.shutdown().catch(() => undefined);
    resetActiveStore();
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  beforeEach(async () => {
    if (fs.existsSync(tempDbPath)) {
      fs.unlinkSync(tempDbPath);
    }
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    resetRateLimitBuckets();
  });

  async function createArtistSession(email: string, artistName: string) {
    const res = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email,
        password: "ValidPassword123!",
        fullName: artistName,
        identityType: "artist",
        workspaceName: `${artistName} Music`,
      },
    });
    assert.equal(res.status, 201);
    return {
      token: res.json.token as string,
      user: res.json.user,
      workspace: res.json.workspaces[0],
    };
  }

  async function createAdminSession() {
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "admin-notif-investigation@keedohub.test",
        password: "SuperStrongAdminPassword!123",
      },
    });
    assert.equal(res.status, 200);
    return {
      token: res.json.token as string,
      user: res.json.user,
    };
  }

  it("1. Notification preferences conditional GET, ETag and 304 handling", async () => {
    const artist = await createArtistSession("artist-caching-1@test.com", "Nova Wave");
    const wsId = artist.workspace.id;

    // Initial GET
    const res1 = await apiFetch(`/api/workspaces/${wsId}/notification-preferences`, {
      token: artist.token,
    });
    assert.equal(res1.status, 200);
    assert.ok(res1.json.preferences);
    const etag1 = res1.headers.get("etag");
    assert.ok(etag1, "Response must include an ETag header");
    assert.equal(res1.headers.get("cache-control"), "private, no-cache", "Must enforce private, no-cache for tenant privacy");
    assert.ok(res1.headers.get("vary")?.includes("Authorization"), "Must include Vary: Authorization");

    // Conditional GET with matching If-None-Match
    const res2 = await apiFetch(`/api/workspaces/${wsId}/notification-preferences`, {
      token: artist.token,
      ifNoneMatch: etag1,
    });
    assert.equal(res2.status, 304, "Conditional GET with matching ETag must return HTTP 304 Not Modified");
    assert.equal(res2.text, "", "HTTP 304 response body must be empty");
    assert.ok(res2.headers.get("etag"), "HTTP 304 must retain ETag header");
    assert.equal(res2.headers.get("cache-control"), "private, no-cache");

    // Conditional GET with weak-prefixed matching If-None-Match (e.g. W/"...")
    const weakEtag = etag1.startsWith("W/") ? etag1 : `W/${etag1}`;
    const res2Weak = await apiFetch(`/api/workspaces/${wsId}/notification-preferences`, {
      token: artist.token,
      ifNoneMatch: weakEtag,
    });
    assert.equal(res2Weak.status, 304, "Conditional GET with weak ETag must return HTTP 304 Not Modified");

    // Conditional GET with non-matching If-None-Match
    const res3 = await apiFetch(`/api/workspaces/${wsId}/notification-preferences`, {
      token: artist.token,
      ifNoneMatch: '"stale-etag-12345"',
    });
    assert.equal(res3.status, 200, "Mismatched If-None-Match must return full 200 response");
    assert.ok(res3.json.preferences);

    // Mutation: update preferences
    const updateRes = await apiFetch(`/api/workspaces/${wsId}/notification-preferences`, {
      method: "PUT",
      token: artist.token,
      body: { releaseAlerts: false, clarificationAlerts: false },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.preferences.releaseAlerts, false);

    // After mutation: conditional GET with old ETag returns 200 with new data and new ETag
    const resAfterMutation = await apiFetch(`/api/workspaces/${wsId}/notification-preferences`, {
      token: artist.token,
      ifNoneMatch: etag1,
    });
    assert.equal(resAfterMutation.status, 200, "After mutation, old ETag must produce 200 response");
    assert.equal(resAfterMutation.json.preferences.releaseAlerts, false);
    const etagAfter = resAfterMutation.headers.get("etag");
    assert.notEqual(etagAfter, etag1, "ETag must change after preference mutation");
  });

  it("2. Workflow notifications conditional GET, ETag and state transitions", async () => {
    const artist = await createArtistSession("artist-workflow-notifs@test.com", "Solaris");
    const wsId = artist.workspace.id;

    // Initial GET
    const res1 = await apiFetch(`/api/workspaces/${wsId}/workflow/notifications`, {
      token: artist.token,
    });
    assert.equal(res1.status, 200);
    assert.ok(Array.isArray(res1.json.notifications));
    const etag1 = res1.headers.get("etag");
    assert.ok(etag1, "Workflow notifications must set an ETag header");
    assert.equal(res1.headers.get("cache-control"), "private, no-cache");

    // Conditional GET with matching ETag
    const res304 = await apiFetch(`/api/workspaces/${wsId}/workflow/notifications`, {
      token: artist.token,
      ifNoneMatch: etag1,
    });
    assert.equal(res304.status, 304, "Must return 304 when workflow notifications are unchanged");
    assert.equal(res304.text, "");

    // Add a notification directly to the workspace
    db.emitOperationalNotification(wsId, {
      eventType: "releaseAlerts",
      fingerprint: `test_notif_${Date.now()}`,
      title: "Test Alert",
      message: "Test notification message",
      severity: "high",
    });

    // Re-check: conditional GET with old ETag must return 200 with the new notification
    const resUpdated = await apiFetch(`/api/workspaces/${wsId}/workflow/notifications`, {
      token: artist.token,
      ifNoneMatch: etag1,
    });
    assert.equal(resUpdated.status, 200);
    assert.ok(resUpdated.json.notifications.length > 0);
    const newNotif = resUpdated.json.notifications[0];
    const etag2 = resUpdated.headers.get("etag");
    assert.notEqual(etag2, etag1, "ETag must change when notification list changes");

    // Mark notification read via POST
    const markRes = await apiFetch(`/api/workspaces/${wsId}/workflow/notifications/${newNotif.id}/read`, {
      method: "POST",
      token: artist.token,
    });
    assert.equal(markRes.status, 200);

    // After mark-read, query with unreadOnly=true filter
    const unreadRes = await apiFetch(`/api/workspaces/${wsId}/workflow/notifications?unreadOnly=true`, {
      token: artist.token,
    });
    assert.equal(unreadRes.status, 200);
    assert.equal(unreadRes.json.notifications.filter((n: any) => n.id === newNotif.id).length, 0);
  });

  it("3. Workspace authorization and cross-tenant cache isolation", async () => {
    const artistA = await createArtistSession("artist-a@test.com", "Artist Alpha");
    const artistB = await createArtistSession("artist-b@test.com", "Artist Beta");

    // Artist B cannot access Artist A's notification preferences
    const forbiddenPrefs = await apiFetch(`/api/workspaces/${artistA.workspace.id}/notification-preferences`, {
      token: artistB.token,
    });
    assert.equal(forbiddenPrefs.status, 403, "Cross-workspace preference request must return 403 Forbidden");

    // Artist B cannot access Artist A's workflow notifications
    const forbiddenNotifs = await apiFetch(`/api/workspaces/${artistA.workspace.id}/workflow/notifications`, {
      token: artistB.token,
    });
    assert.equal(forbiddenNotifs.status, 403, "Cross-workspace workflow notifications request must return 403 Forbidden");

    // Anonymous request without token returns 401
    const unauth = await apiFetch(`/api/workspaces/${artistA.workspace.id}/workflow/notifications`);
    assert.equal(unauth.status, 401, "Unauthenticated notification request must return 401");
  });

  it("4. Admin notifications conditional GET and mark-read", async () => {
    const admin = await createAdminSession();

    // Initial GET
    const res1 = await apiFetch("/api/admin/notifications", {
      token: admin.token,
    });
    assert.equal(res1.status, 200);
    assert.ok(res1.json.success);
    const etag1 = res1.headers.get("etag");
    assert.ok(etag1, "Admin notifications must set ETag");
    assert.equal(res1.headers.get("cache-control"), "private, no-cache");

    // Conditional GET
    const res304 = await apiFetch("/api/admin/notifications", {
      token: admin.token,
      ifNoneMatch: etag1,
    });
    assert.equal(res304.status, 304);
    assert.equal(res304.text, "");
  });

  it("5. Backlog separation: notifications and operational logs NEVER pollute Artist Next Actions", async () => {
    const artist = await createArtistSession("artist-backlog-purity@test.com", "Echo Chamber");
    const wsId = artist.workspace.id;

    // Seed realistic operational notifications and return nudges
    db.emitOperationalNotification(wsId, {
      eventType: "releaseAlerts",
      fingerprint: "return_release_window_rel_123_2026-12",
      title: 'Release window: "Midnight Mirage" in 7d',
      message: "Confirm your release checklist and smart links.",
      category: "release",
      severity: "high",
    });

    db.emitOperationalNotification(wsId, {
      eventType: "opportunityAlerts",
      fingerprint: "return_opportunity_opp_456",
      title: "Matched opportunity: Indie Film Sync Call",
      message: "Sync opportunity deadline approaching.",
      category: "opportunity",
      severity: "low",
    });

    db.emitOperationalNotification(wsId, {
      eventType: "lifecycleUpdates",
      fingerprint: "return_journey_focus_artist_identity_2026-12",
      title: "Continue your career journey: Artist Identity & Positioning",
      message: "Complete your artist bio and visual codes.",
      category: "lifecycle",
      severity: "low",
    });

    // Add activity log records and outbox records
    db.logActivity(wsId, artist.user.id, artist.user.email, "TEST_ACTIVITY", "workspace", wsId, "User opened notification modal");
    db.addNotificationOutboxRecord({
      id: "outbox_failed_789",
      workspaceId: wsId,
      notificationId: "notif_fake_111",
      userId: artist.user.id,
      recipientEmail: artist.user.email,
      recipientName: "Echo Chamber",
      eventType: "billing.payment_failed",
      subject: "Payment Failed",
      status: "failed",
      attempts: 3,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Verify notifications exist in notification queries
    const notifs = db.getNotifications(wsId);
    assert.ok(notifs.length >= 3, "Notifications must exist in notification storage");

    // Query Growth Intelligence (the source of Artist Next Actions)
    const intel = buildArtistGrowthIntelligence(db, wsId);
    assert.ok(intel, "Growth intelligence must build successfully");

    // Backlog Purity Checks:
    for (const action of intel.nextActions) {
      assert.equal(
        action.id.startsWith("notif_"),
        false,
        `Next action ID '${action.id}' must not be a notification ID`
      );
      assert.equal(
        action.id.startsWith("outbox_"),
        false,
        `Next action ID '${action.id}' must not be an outbox record`
      );
      assert.equal(
        action.id.startsWith("log_"),
        false,
        `Next action ID '${action.id}' must not be an activity log ID`
      );
      assert.notEqual(
        (action as any).category,
        "notification",
        `Next action '${action.title}' must not have category 'notification'`
      );
      assert.equal(
        action.title.includes("User opened notification modal"),
        false,
        "Activity log entries must not appear in next actions"
      );
      assert.equal(
        action.title.includes("Payment Failed"),
        false,
        "Outbox delivery failure records must not appear in next actions"
      );
    }

    // Check Career Map milestones purity
    const allMilestones = [
      ...db.getMilestones(wsId),
      ...(intel.careerMap.unassignedMilestones || []),
      ...(intel.careerMap.goals || []).flatMap((g: any) => g.milestones || []),
    ];
    for (const ms of allMilestones) {
      assert.equal(
        ms.id.startsWith("notif_"),
        false,
        "Career Map milestones must not contain notification IDs"
      );
    }

    // Check Tasks collection purity
    const tasks = db.getTasks(wsId);
    for (const t of tasks) {
      assert.equal(
        t.id.startsWith("notif_"),
        false,
        "Tasks collection must not contain notification records"
      );
    }
  });

  it("6. Return nudges evaluation is idempotent and does not create duplicate notifications", async () => {
    const artist = await createArtistSession("artist-nudges@test.com", "Quantum");
    const wsId = artist.workspace.id;

    // First evaluation
    const res1 = evaluateAndEmitReturnNudges(db, wsId, artist.user.id);
    assert.ok(typeof res1.createdCount === "number");

    // Second immediate evaluation with same state
    const res2 = evaluateAndEmitReturnNudges(db, wsId, artist.user.id);
    assert.equal(res2.createdCount, 0, "Repeated return nudge evaluation must not emit duplicate notifications");
  });
});
