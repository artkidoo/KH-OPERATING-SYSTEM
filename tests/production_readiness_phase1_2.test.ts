import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-prod-readiness-"));
const tempDbPath = path.join(tempDir, "db.json");
const tempAudioDir = path.join(tempDir, "audio");
const tempCoverDir = path.join(tempDir, "covers");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "prod_readiness_audio_secret_0123456789abcdef";
process.env.CAMPAIGN_MEDIA_SIGNING_SECRET = "prod_readiness_campaign_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-readiness@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "ReadinessAdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";

let evaluateReleaseCampaignAccess: typeof import("../server/domain/membershipBilling").evaluateReleaseCampaignAccess;
let CampaignMediaSigningConfigurationError: typeof import("../server/audio/campaignObjectStorage").CampaignMediaSigningConfigurationError;
let mintCampaignMediaToken: typeof import("../server/audio/campaignObjectStorage").mintCampaignMediaToken;
let resolveCampaignMediaSigningSecret: typeof import("../server/audio/campaignObjectStorage").resolveCampaignMediaSigningSecret;
let storeCampaignMediaSync: typeof import("../server/audio/campaignObjectStorage").storeCampaignMediaSync;
let verifyCampaignMediaToken: typeof import("../server/audio/campaignObjectStorage").verifyCampaignMediaToken;
let validateProductionConfig: typeof import("../server/config/productionConfig").validateProductionConfig;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;

let server: Server;
let baseUrl = "";
let db: typeof import("../server/db")["db"];

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; buf: Buffer }> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: any = undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let json: any = null;
  try {
    json = JSON.parse(buf.toString("utf8"));
  } catch {
    json = null;
  }
  return { status: res.status, json, buf };
}

before(async () => {
  const persistenceMod = await import("../server/db/persistence");
  resetActiveStore = persistenceMod.resetActiveStore;
  persistenceMod.setActiveStore(new persistenceMod.JsonStore(tempDbPath));
  const billingMod = await import("../server/domain/membershipBilling");
  evaluateReleaseCampaignAccess = billingMod.evaluateReleaseCampaignAccess;
  const storageMod = await import("../server/audio/campaignObjectStorage");
  CampaignMediaSigningConfigurationError = storageMod.CampaignMediaSigningConfigurationError;
  mintCampaignMediaToken = storageMod.mintCampaignMediaToken;
  resolveCampaignMediaSigningSecret = storageMod.resolveCampaignMediaSigningSecret;
  storeCampaignMediaSync = storageMod.storeCampaignMediaSync;
  verifyCampaignMediaToken = storageMod.verifyCampaignMediaToken;
  const cfgMod = await import("../server/config/productionConfig");
  validateProductionConfig = cfgMod.validateProductionConfig;
  const dbMod = await import("../server/db");
  db = dbMod.db;
  await db.initialize();
  const appMod = await import("../server/app");
  const app = appMod.createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  try {
    await db?.shutdown();
  } catch {
    // ignore
  }
  resetActiveStore?.();
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
});

describe("Production & Infrastructure Readiness — Phase 1 & Phase 2", () => {
  it("1. isolates demo sandbox access to non-production or explicit ALLOW_DEMO_MODE=true", () => {
    const demoRelease = {
      campaignActivation: { status: "demo_sandbox" as const },
      campaignPackage: { status: "delivered" },
    };

    const devAccess = evaluateReleaseCampaignAccess({
      workspaceId: "ws_demo_artist_1",
      release: demoRelease,
      env: { NODE_ENV: "development" },
    });
    assert.equal(devAccess.unlocked, true);
    assert.equal(devAccess.reason, "demo_sandbox");

    const prodLocked = evaluateReleaseCampaignAccess({
      workspaceId: "ws_demo_artist_1",
      release: demoRelease,
      env: { NODE_ENV: "production", ALLOW_DEMO_MODE: "false" },
    });
    assert.equal(prodLocked.unlocked, false);
    assert.equal(prodLocked.reason, "activation_required");

    const prodExplicitDemo = evaluateReleaseCampaignAccess({
      workspaceId: "ws_demo_artist_1",
      release: demoRelease,
      env: { NODE_ENV: "production", ALLOW_DEMO_MODE: "true" },
    });
    assert.equal(prodExplicitDemo.unlocked, true);
    assert.equal(prodExplicitDemo.reason, "demo_sandbox");
  });

  it("2. blocks legacy_delivered payment bypass in production", () => {
    const deliveredUnpaid = {
      campaignActivation: null,
      campaignPackage: {
        status: "delivered",
        deliverables: [{ approvalStatus: "approved" }],
        promoPack: { posts: [{ approvalStatus: "approved" }] },
      },
    };

    // In production, delivered status and founder approval do NOT unlock without payment/grant
    const prodResult = evaluateReleaseCampaignAccess({
      workspaceId: "ws_real_artist_1",
      release: deliveredUnpaid,
      env: { NODE_ENV: "production", ALLOW_DEMO_MODE: "false" },
    });
    assert.equal(prodResult.unlocked, false);
    assert.equal(prodResult.reason, "activation_required");

    // In non-production dev/test, legacy_delivered compatibility remains preserved
    const devResult = evaluateReleaseCampaignAccess({
      workspaceId: "ws_real_artist_1",
      release: deliveredUnpaid,
      env: { NODE_ENV: "development" },
    });
    assert.equal(devResult.unlocked, true);
    assert.equal(devResult.reason, "legacy_delivered");
  });

  it("3. unlocks only the target release with verified paid activation", () => {
    const paidRelease = {
      campaignActivation: { status: "active" as const },
      campaignPackage: { status: "delivered" },
    };
    const unpaidSibling = {
      campaignActivation: null,
      campaignPackage: { status: "delivered" },
    };

    const paidAccess = evaluateReleaseCampaignAccess({
      workspaceId: "ws_real_artist_2",
      release: paidRelease,
      env: { NODE_ENV: "production" },
    });
    assert.equal(paidAccess.unlocked, true);
    assert.equal(paidAccess.reason, "active_activation");

    const siblingAccess = evaluateReleaseCampaignAccess({
      workspaceId: "ws_real_artist_2",
      release: unpaidSibling,
      env: { NODE_ENV: "production" },
    });
    assert.equal(siblingAccess.unlocked, false);
    assert.equal(siblingAccess.reason, "activation_required");
  });

  it("4-7. enforces audited admin grants, unauthorized blocking, revocations/refunds, and workspace isolation", async () => {
    // Login bootstrapped admin
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token;

    // Create artist A and artist B
    const artistA = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-a-readiness@keedohub.test",
        password: "ArtistAPassword!99",
        fullName: "Artist Alpha",
        identityType: "artist",
      },
    });
    assert.equal(artistA.status, 201);
    const artistB = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-b-readiness@keedohub.test",
        password: "ArtistBPassword!99",
        fullName: "Artist Beta",
        identityType: "artist",
      },
    });
    assert.equal(artistB.status, 201);

    // Create a support user (must NOT be allowed to grant/revoke campaign access)
    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support-readiness@keedohub.test",
        password: "SupportPassword!99",
        fullName: "Support Staff",
        identityType: "artist",
      },
    });
    assert.equal(supportSignup.status, 201);
    db.updateUserSystemRole(supportSignup.json.user.id, "support");
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-readiness@keedohub.test", password: "SupportPassword!99" },
    });
    const supportToken = supportLogin.json.token;

    const wsAId = artistA.json.activeWorkspace.id;
    const wsBId = artistB.json.activeWorkspace.id;

    // Create release in Artist A workspace + protected campaign media file
    const releaseA = db.createRelease(wsAId, {
      title: "Midnight Signal",
      releaseType: "single",
      releaseDate: "2027-01-15",
      status: "planning",
    });
    const pngBuf = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
    const stored = storeCampaignMediaSync({
      fileName: `campaign_test_${releaseA.id}.png`,
      buffer: pngBuf,
      contentType: "image/png",
      category: "campaign_deliverable",
      workspaceId: wsAId,
      releaseId: releaseA.id,
      retention: "delivered",
    });
    db.updateRelease(releaseA.id, wsAId, {
      campaignPackage: {
        status: "ready_for_review",
        deliverables: [
          {
            key: "cover_card",
            title: "Cover Card",
            approvalStatus: "pending",
            visualPreviewUrl: stored.publicUrl,
          },
        ],
      },
    });

    // 5. Unauthorized users cannot create complimentary grants
    const artistGrantAttempt = await apiFetch(
      `/api/admin/billing/workspaces/${wsAId}/releases/${releaseA.id}/campaign-access/grant`,
      {
        method: "POST",
        token: artistA.json.token,
        body: { packageKey: "single", reason: "Self grant attempt" },
      }
    );
    assert.equal(artistGrantAttempt.status, 403);

    const supportGrantAttempt = await apiFetch(
      `/api/admin/billing/workspaces/${wsAId}/releases/${releaseA.id}/campaign-access/grant`,
      {
        method: "POST",
        token: supportToken,
        body: { packageKey: "single", reason: "Support grant attempt" },
      }
    );
    assert.equal(supportGrantAttempt.status, 403);

    // 4. Authorized admin grant works, validates reason, and produces audit logs
    const badReasonAttempt = await apiFetch(
      `/api/admin/billing/workspaces/${wsAId}/releases/${releaseA.id}/campaign-access/grant`,
      {
        method: "POST",
        token: adminToken,
        body: { packageKey: "single", reason: "short" },
      }
    );
    assert.equal(badReasonAttempt.status, 400);

    const demoGrantAttempt = await apiFetch(
      `/api/admin/billing/workspaces/ws_demo_fake/releases/${releaseA.id}/campaign-access/grant`,
      {
        method: "POST",
        token: adminToken,
        body: { packageKey: "single", reason: "Should reject demo workspace" },
      }
    );
    assert.equal(demoGrantAttempt.status, 400);

    const grantRes = await apiFetch(
      `/api/admin/billing/workspaces/${wsAId}/releases/${releaseA.id}/campaign-access/grant`,
      {
        method: "POST",
        token: adminToken,
        body: { packageKey: "single", reason: "Approved artist beta partner grant" },
      }
    );
    assert.equal(grantRes.status, 200);
    assert.equal(grantRes.json.activation.status, "admin_granted");
    assert.equal(grantRes.json.activation.grantedByEmail, process.env.ADMIN_BOOTSTRAP_EMAIL);
    assert.equal(grantRes.json.activation.grantReason, "Approved artist beta partner grant");
    assert.equal(grantRes.json.activationAccess.unlocked, true);

    const auditLogs = db.getBillingAuditLogs(wsAId);
    const grantAudit = auditLogs.find((l) => l.action === "RELEASE_CAMPAIGN_ADMIN_GRANTED");
    assert.ok(grantAudit);
    assert.equal(grantAudit.actorEmail, process.env.ADMIN_BOOTSTRAP_EMAIL);
    assert.equal(grantAudit.reason, "Approved artist beta partner grant");
    assert.equal(grantAudit.metadata?.releaseId, releaseA.id);

    // 7. Workspace isolation: Artist A can read media; Artist B CANNOT read Artist A's campaign media
    const artistAMedia = await apiFetch(stored.publicUrl, { token: artistA.json.token });
    assert.equal(artistAMedia.status, 200);

    const artistBMedia = await apiFetch(stored.publicUrl, { token: artistB.json.token });
    assert.equal(artistBMedia.status, 403);

    const unauthMedia = await apiFetch(stored.publicUrl);
    assert.equal(unauthMedia.status, 403);

    // Signed token works for Artist A's file, fails if mismatched
    const { token: mediaToken } = mintCampaignMediaToken({
      fileName: stored.fileName,
      workspaceId: wsAId,
      releaseId: releaseA.id,
      ttlSeconds: 60,
    });
    const signedOk = await apiFetch(`${stored.publicUrl}?token=${encodeURIComponent(mediaToken)}`);
    assert.equal(signedOk.status, 200);
    const verifyWrongWs = verifyCampaignMediaToken(mediaToken, stored.fileName, wsBId, releaseA.id);
    assert.equal(verifyWrongWs.ok, false);

    // 6. Revoking grant immediately removes access to media and exports
    const revokeRes = await apiFetch(
      `/api/admin/billing/workspaces/${wsAId}/releases/${releaseA.id}/campaign-access/revoke`,
      {
        method: "POST",
        token: adminToken,
        body: { reason: "Beta partner cohort window closed" },
      }
    );
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.json.activation.status, "revoked");
    assert.equal(revokeRes.json.activationAccess.unlocked, false);
    assert.equal(revokeRes.json.activationAccess.reason, "revoked");

    const afterRevokeMedia = await apiFetch(stored.publicUrl, { token: artistA.json.token });
    assert.equal(afterRevokeMedia.status, 403);

    const afterRevokeSigned = await apiFetch(`${stored.publicUrl}?token=${encodeURIComponent(mediaToken)}`);
    assert.equal(afterRevokeSigned.status, 403);

    // Refunded activation also locks access even if deliverables exist
    const refundedCheck = evaluateReleaseCampaignAccess({
      workspaceId: wsAId,
      release: {
        campaignActivation: { status: "refunded" },
        campaignPackage: { status: "delivered", deliverables: [{ approvalStatus: "approved" }] },
      },
      env: { NODE_ENV: "production" },
    });
    assert.equal(refundedCheck.unlocked, false);
    assert.equal(refundedCheck.reason, "refunded");
  });

  it("enforces dedicated CAMPAIGN_MEDIA_SIGNING_SECRET and validates object storage/payment keys in production", () => {
    assert.throws(
      () =>
        resolveCampaignMediaSigningSecret({
          NODE_ENV: "production",
          SESSION_SECRET: "strong_session_secret_value_at_least_32_characters",
        }),
      CampaignMediaSigningConfigurationError
    );

    assert.throws(
      () =>
        resolveCampaignMediaSigningSecret({
          NODE_ENV: "production",
          CAMPAIGN_MEDIA_SIGNING_SECRET: "too-short",
        }),
      CampaignMediaSigningConfigurationError
    );

    const dedicatedSecret = "dedicated_persistent_campaign_signing_secret_32chars";
    assert.equal(
      resolveCampaignMediaSigningSecret({
        NODE_ENV: "production",
        CAMPAIGN_MEDIA_SIGNING_SECRET: dedicatedSecret,
      }),
      dedicatedSecret
    );

    // Partial S3 config and Paystack public-only config fail production validation
    const partialProd = validateProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://user:pass@db.example.com:5432/keedohub",
      DB_ENGINE: "postgres",
      SESSION_SECRET: "strong_session_secret_value_at_least_32_characters",
      CAMPAIGN_MEDIA_SIGNING_SECRET: dedicatedSecret,
      APP_BASE_URL: "https://staging.keedohub.com.ng",
      KEEDOHUB_OBJECT_STORAGE_DRIVER: "s3_compatible",
      OBJECT_STORAGE_BUCKET: "keedohub-media",
      PAYSTACK_PUBLIC_KEY: "pk_test_placeholder",
    });
    assert.equal(partialProd.strictProductionReady, false);
    assert.ok(partialProd.errors.some((e) => e.includes("OBJECT_STORAGE_ENDPOINT")));
    assert.ok(partialProd.errors.some((e) => e.includes("PAYSTACK_SECRET_KEY")));
  });
});
