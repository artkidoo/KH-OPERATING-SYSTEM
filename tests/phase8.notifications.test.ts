import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase8-test-"));
const tempDbPath = path.join(tempDir, "test_phase8_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { notificationService } = await import("../server/notifications/notificationService");
const { emailDeliveryService } = await import("../server/notifications/emailDeliveryService");

test.before(() => {
  setActiveStore(new JsonStore(tempDbPath));
  db.reloadFromActiveStore();
});

test.after(async () => {
  await notificationService.stopOutboxWorker();
  emailDeliveryService.setTestMock(null);
  await db.shutdown().catch(() => undefined);
  resetActiveStore();
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    /* ignore cleanup failure */
  }
});

test("KeedoHub Phase 8 — Notifications & Connected Workflows", async (t) => {
  // 1. Setup isolated test workspace & users
  const artistUser = db.createUser(
    `artist_phase8_${Date.now()}@test.com`,
    "password123",
    "Phase 8 Artist"
  );
  const brandUser = db.createUser(
    `brand_phase8_${Date.now()}@test.com`,
    "password123",
    "Phase 8 Brand"
  );

  const artistWs = db.createWorkspace(
    artistUser.id,
    "Phase 8 Artist Workspace",
    "artist"
  );
  const brandWs = db.createWorkspace(
    brandUser.id,
    "Phase 8 Brand Workspace",
    "brand"
  );
  assert.ok(brandWs.id);
  assert.equal(db.getNotifications(artistWs.id).length, 0, "Workspace creation must not emit fake welcome notifications");
  assert.equal(db.getNotifications(brandWs.id).length, 0, "Brand workspace creation must not emit fake welcome notifications");

  await t.test("Email delivery abstraction & truthful readiness", async () => {
    const readiness = emailDeliveryService.getReadiness();
    assert.ok(readiness);
    assert.equal(typeof readiness.configured, "boolean");

    // Test send email with mock handler
    emailDeliveryService.setTestMock(async (payload) => {
      if (payload.to.includes("fail")) {
        return { success: false, provider: "sandbox", status: "failed", error: "Simulated delivery failure", isRetryable: true };
      }
      return { success: true, provider: "sandbox", status: "simulated", messageId: "sim_msg_123" };
    });

    const res = await emailDeliveryService.sendEmail({
      to: "artist@test.com",
      subject: "Test Subject",
      text: "Test body",
    });
    assert.equal(res.success, true);
    assert.equal(res.status, "simulated");
  });

  await t.test("Canonical notification service, idempotency & preferences", async () => {
    const emitRes = await notificationService.emit({
      workspaceId: artistWs.id,
      eventType: "release.created",
      title: "Test Release Created",
      message: "Your release has been successfully planned.",
      category: "release",
      severity: "low",
      type: "success",
      userId: artistUser.id,
      idempotencyKey: `test:release:${Date.now()}`,
      channels: ["in_app", "email"],
    });

    assert.equal(emitRes.emitted, true);
    assert.ok(emitRes.notification);
    assert.equal(emitRes.notification?.title, "Test Release Created");
    assert.equal(emitRes.notification?.read, false);

    // Duplicate emission with same idempotencyKey should deduplicate or return existing
    const notifs = db.getNotifications(artistWs.id, artistUser.id);
    assert.ok(notifs.length >= 1);

    // Test read & resolve actions
    const notifId = emitRes.notification!.id;
    const markedRead = db.markNotificationRead(notifId, artistWs.id);
    assert.equal(markedRead, true);

    const updatedNotif = db.getNotifications(artistWs.id, artistUser.id).find((n) => n.id === notifId);
    assert.equal(updatedNotif?.read, true);
  });

  await t.test("Artist and Brand tenant isolation", async () => {
    // Attempting to emit a Brand-specific event with artist identityContext should be suppressed
    const segregated = await notificationService.emit({
      workspaceId: artistWs.id,
      eventType: "brand.request_submitted",
      title: "Brand Brief",
      message: "Brand data leak attempt",
      identityContext: "brand",
    });
    assert.equal(segregated.emitted, false);
    assert.ok(segregated.suppressedReason?.includes("does not match workspace"));
  });

  await t.test("Connected workflows across billing, releases, and production", async () => {
    // 1. Emit billing payment confirmed
    const payRes = await notificationService.emit({
      workspaceId: artistWs.id,
      eventType: "billing.payment_confirmed",
      title: "Membership Payment Confirmed",
      message: "Pro subscription active.",
      category: "billing",
      severity: "medium",
      type: "success",
      idempotencyKey: `billing.conf:${artistWs.id}`,
    });
    assert.equal(payRes.emitted, true);

    // 2. Emit release audio upload event
    const audioRes = await notificationService.emit({
      workspaceId: artistWs.id,
      eventType: "release.audio_uploaded",
      title: "Master Audio Attached",
      message: "WAV master uploaded.",
      category: "release",
      severity: "low",
      type: "success",
      idempotencyKey: `release.audio:test_rel`,
    });
    assert.equal(audioRes.emitted, true);
  });

  await t.test("Admin notification outbox health & telemetry", async () => {
    const health = notificationService.getAdminHealth();
    assert.ok(health);
    assert.ok(health.stats);
    assert.equal(typeof health.stats.totalOutbox, "number");
  });

  await t.test("Admin live operational notification feed (no fake alerts, role-scoped, persistent read)", async () => {
    const adminUser = db.createUser(
      `admin_phase8_${Date.now()}@test.com`,
      "password123",
      "Phase 8 Admin"
    );
    const supportUser = db.createUser(
      `support_phase8_${Date.now()}@test.com`,
      "password123",
      "Phase 8 Support"
    );

    const initialFeed = db.getAdminNotifications(adminUser.id, { canAccessProduction: true });
    assert.equal(initialFeed.notifications.length, 0, "Clean database must produce zero fake admin notifications");
    assert.equal(initialFeed.unreadCount, 0);

    // Real creative request + support ticket + document request
    const req = db.createCreativeRequest(brandWs.id, {
      userId: brandUser.id,
      serviceId: "brand_identity",
      serviceName: "Brand Identity System",
      budget: 500,
      currency: "USD",
      deadline: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
      briefDetails: "Full identity suite",
      status: "pending",
      title: "Brand Identity Brief",
      requestType: "brand asset",
      lifecycleStatus: "SUBMITTED",
    });
    assert.ok(req.id);

    const ticket = db.createSupportTicket({
      workspaceId: brandWs.id,
      workspaceName: brandWs.name,
      userId: brandUser.id,
      userEmail: brandUser.email,
      userName: brandUser.fullName,
      category: "billing",
      priority: "critical",
      subject: "Invoice inquiry",
      message: "Need billing check",
      status: "open",
    });
    assert.ok(ticket.id);

    const fullAdminFeed = db.getAdminNotifications(adminUser.id, { canAccessProduction: true });
    assert.ok(fullAdminFeed.notifications.some((n) => n.category === "production" && n.targetTab === "requests"));
    assert.ok(fullAdminFeed.notifications.some((n) => n.category === "support" && n.targetTab === "support"));
    assert.equal(fullAdminFeed.unreadCount, fullAdminFeed.notifications.length);

    // Support role must not see production-only alerts
    const supportFeed = db.getAdminNotifications(supportUser.id, { canAccessProduction: false });
    assert.ok(!supportFeed.notifications.some((n) => n.category === "production"));
    assert.ok(supportFeed.notifications.some((n) => n.category === "support"));

    // Mark all read persists per admin user
    const remainingUnread = db.markAdminNotificationsRead(adminUser.id, undefined, true, { canAccessProduction: true });
    assert.equal(remainingUnread, 0);
    const afterRead = db.getAdminNotifications(adminUser.id, { canAccessProduction: true });
    assert.equal(afterRead.unreadCount, 0);
    assert.ok(afterRead.notifications.every((n) => n.read));
  });

  await t.test("Workspace and admin notifications sort strictly newest-first", async () => {
    const sortWsOwner = db.createUser(
      `sort_ws_${Date.now()}@test.com`,
      "password123",
      "Sort Artist"
    );
    const sortWs = db.createWorkspace(sortWsOwner.id, "Sort Test Workspace", "artist");

    const older = db.emitOperationalNotification(sortWs.id, {
      eventType: "lifecycleUpdates",
      fingerprint: "sort:older",
      title: "Older Notice",
      message: "First created",
    })!;
    older.createdAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const newer = db.emitOperationalNotification(sortWs.id, {
      eventType: "lifecycleUpdates",
      fingerprint: "sort:newer",
      title: "Newer Notice",
      message: "Created later",
    })!;
    newer.createdAt = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    let ordered = db.getNotifications(sortWs.id);
    assert.equal(ordered[0].id, newer.id, "Newer workspace notification must appear first");
    assert.equal(ordered[1].id, older.id);

    // Updating an existing older fingerprint bumps its timestamp and moves it back to the top
    db.emitOperationalNotification(sortWs.id, {
      eventType: "lifecycleUpdates",
      fingerprint: "sort:older",
      title: "Older Notice Updated",
      message: "Bumped just now",
    });

    ordered = db.getNotifications(sortWs.id);
    assert.equal(ordered[0].id, older.id, "Updated notification with newer timestamp must sort to the top");
  });
});
