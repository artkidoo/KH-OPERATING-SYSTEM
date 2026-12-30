import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-remediation-"));
const tempDbPath = path.join(tempDir, "db.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;

import {
  resolveServerWorkspacePlan,
  isBlockedHost,
  isSafeAssetUrl,
} from "../server/security/guards";
import { validateProductionConfig } from "../server/config/productionConfig";

let db: typeof import("../server/db").db;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;

before(async () => {
  const persistenceMod = await import("../server/db/persistence");
  resetActiveStore = persistenceMod.resetActiveStore;
  persistenceMod.setActiveStore(new persistenceMod.JsonStore(tempDbPath));
  db = (await import("../server/db")).db;
  await db.initialize();
});

after(() => {
  try {
    resetActiveStore?.();
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup error
  }
});

describe("Remediation Regressions — Entitlements & Host Validation", () => {
  it("resolves free, pro, premier, and legacy workspace plans accurately", () => {
    assert.equal(
      resolveServerWorkspacePlan({ identityType: "artist", settings: { membershipTier: "free" } }),
      "artist_free"
    );
    assert.equal(
      resolveServerWorkspacePlan({ identityType: "artist", settings: { membershipTier: "pro" } }),
      "artist_pro"
    );
    assert.equal(
      resolveServerWorkspacePlan({ identityType: "artist", settings: { membershipTier: "premier" } }),
      "artist_premier"
    );
    assert.equal(
      resolveServerWorkspacePlan({
        identityType: "artist",
        settings: { membershipTier: "artist_premier" },
      }),
      "artist_premier"
    );
    assert.equal(
      resolveServerWorkspacePlan({
        identityType: "artist",
        settings: { membershipTier: "artist_pro" },
      }),
      "artist_pro"
    );
    // evaluatedTier overrides stale settings.membershipTier
    assert.equal(
      resolveServerWorkspacePlan(
        { identityType: "artist", settings: { membershipTier: "free" } },
        "premier"
      ),
      "artist_premier"
    );
    assert.equal(
      resolveServerWorkspacePlan(
        { identityType: "artist", settings: { membershipTier: "pro" } },
        "premier"
      ),
      "artist_premier"
    );
    assert.equal(
      resolveServerWorkspacePlan(
        { identityType: "artist", settings: { membershipTier: "premier" } },
        "free"
      ),
      "artist_free"
    );
    // Legacy brand workspace mapping preserved
    assert.equal(
      resolveServerWorkspacePlan({ identityType: "brand", settings: { membershipTier: "free" } }),
      "brand_free"
    );
    assert.equal(
      resolveServerWorkspacePlan({ identityType: "brand", settings: { membershipTier: "pro" } }),
      "brand_pro"
    );
    assert.equal(
      resolveServerWorkspacePlan({ identityType: "brand", settings: { membershipTier: "premier" } }),
      "brand_pro"
    );
    // Missing workspace defaults safely to artist_free
    assert.equal(resolveServerWorkspacePlan(null), "artist_free");
    assert.equal(resolveServerWorkspacePlan(undefined, "premier"), "artist_premier");
  });

  it("blocks localhost, loopback, private, link-local, metadata, and internal IPv4/IPv6 hosts", () => {
    const blocked = [
      "",
      "   ",
      "localhost",
      "LOCALHOST",
      "localhost.",
      "sub.localhost",
      "api.admin.localhost",
      "localhost.localdomain",
      "sub.localhost.localdomain",
      "printer.local",
      "metadata.google.internal",
      "metadata.goog",
      "metadata",
      "instance-data",
      "0.0.0.0",
      "0.1.2.3",
      "127.0.0.1",
      "127.10.20.30",
      "10.0.0.1",
      "10.255.255.254",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.0.1",
      "192.168.1.250",
      "169.254.169.254",
      "100.64.0.1",
      "100.127.255.254",
      "224.0.0.1",
      "240.0.0.1",
      "::1",
      "[::1]",
      "::",
      "0:0:0:0:0:0:0:1",
      "0:0:0:0:0:0:0:0",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "fe80::1%eth0",
      "ff02::1",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.5",
      "::ffff:169.254.169.254",
      "::ffff:7f00:1",
    ];
    for (const host of blocked) {
      assert.equal(isBlockedHost(host), true, `Expected host to be blocked: ${JSON.stringify(host)}`);
    }
  });

  it("permits legitimate external payment, storage, CDN, and public IP destinations", () => {
    const allowed = [
      "api.paystack.co",
      "api.flutterwave.com",
      "s3.amazonaws.com",
      "storage.googleapis.com",
      "cdn.keedohub.com.ng",
      "172.32.0.1",
      "100.128.0.1",
      "8.8.8.8",
    ];
    for (const host of allowed) {
      assert.equal(isBlockedHost(host), false, `Expected host to be allowed: ${host}`);
    }
  });

  it("enforces host validation inside isSafeAssetUrl", () => {
    const blockedUrls = [
      "http://localhost:3000/cover.png",
      "http://sub.localhost/cover.png",
      "http://127.0.0.1/cover.png",
      "http://[::1]/cover.png",
      "http://169.254.169.254/latest/meta-data/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://10.0.0.5/internal.png",
      "http://192.168.1.10/internal.png",
      "http://[::ffff:127.0.0.1]/cover.png",
    ];
    for (const url of blockedUrls) {
      assert.equal(isSafeAssetUrl(url), false, `Expected URL to be rejected: ${url}`);
    }

    const allowedUrls = [
      "https://api.paystack.co/transaction/verify/ref",
      "https://api.flutterwave.com/v3/transactions/123/verify",
      "https://s3.amazonaws.com/keedohub-media/cover.png",
      "https://storage.googleapis.com/keedohub-media/cover.png",
      "https://cdn.keedohub.com.ng/art/release.png",
      "/uploads/covers/sample.png",
    ];
    for (const url of allowedUrls) {
      assert.equal(isSafeAssetUrl(url), true, `Expected URL to be permitted: ${url}`);
    }
  });

  it("validates production config strictly and falls back safely in development", () => {
    const prodMissing = validateProductionConfig({
      NODE_ENV: "production",
    });
    assert.equal(prodMissing.strictProductionReady, false);
    assert.ok(prodMissing.errors.some((e) => e.includes("DATABASE_URL")));
    assert.ok(prodMissing.errors.some((e) => e.includes("signing secret")));
    assert.ok(prodMissing.errors.some((e) => e.includes("APP_BASE_URL")));
    assert.ok(prodMissing.errors.some((e) => e.includes("CAMPAIGN_MEDIA_SIGNING_SECRET")));

    const prodBadFlags = validateProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://user:pass@db.example.com:5432/keedohub",
      DB_ENGINE: "postgres",
      SESSION_SECRET: "a_very_strong_session_secret_value_at_least_32_chars",
      CAMPAIGN_MEDIA_SIGNING_SECRET: "short",
      APP_BASE_URL: "http://insecure.example.com",
      ALLOW_DEV_LOGIN: "true",
    });
    assert.equal(prodBadFlags.strictProductionReady, false);
    assert.ok(prodBadFlags.errors.some((e) => e.includes("https://")));
    assert.ok(prodBadFlags.errors.some((e) => e.includes("ALLOW_DEV_LOGIN")));
    assert.ok(prodBadFlags.errors.some((e) => e.includes("CAMPAIGN_MEDIA_SIGNING_SECRET")));
    assert.ok(prodBadFlags.warnings.some((w) => w.includes("PAYSTACK_SECRET_KEY")));
    assert.equal(prodBadFlags.summary.flutterwaveConfigured, false);

    const prodConfigured = validateProductionConfig({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://user:pass@db.example.com:5432/keedohub",
      DB_ENGINE: "postgres",
      SESSION_SECRET: "a_very_strong_session_secret_value_at_least_32_chars",
      KEEDOHUB_AUDIO_SIGNING_SECRET: "another_strong_audio_signing_secret_value_32plus",
      CAMPAIGN_MEDIA_SIGNING_SECRET: "dedicated_campaign_media_signing_secret_32plus_chars",
      APP_BASE_URL: "https://staging.keedohub.com.ng",
      PAYSTACK_SECRET_KEY: "sk_test_placeholder",
      FLW_SECRET_KEY: "FLWSECK_TEST-retired-ignored",
      ALLOW_DEMO_MODE: "false",
    });
    assert.equal(prodConfigured.strictProductionReady, true);
    assert.equal(prodConfigured.summary.persistenceEngine, "postgres");
    assert.equal(prodConfigured.summary.campaignMediaSigningSecretConfigured, true);
    assert.equal(prodConfigured.summary.demoModeEnabled, false);
    assert.equal(prodConfigured.summary.paystackConfigured, true);
    assert.equal(prodConfigured.summary.flutterwaveConfigured, false);

    const devFallback = validateProductionConfig({
      NODE_ENV: "development",
    });
    assert.equal(devFallback.summary.persistenceEngine, "json");
    assert.equal(devFallback.errors.length, 0);
  });

  it("evaluates workspace Premier entitlements from active subscription state without downgrading to free", () => {
    const ws = db.createWorkspace(
      "usr_remediation_owner",
      "Remediation Premier Artist",
      "artist",
      "Entitlement regression verification workspace"
    );
    // Unbacked workspace setting alone must not grant paid Premier access
    db.updateWorkspace(ws.id, {
      settings: {
        ...ws.settings,
        membershipTier: "premier",
      },
    });
    assert.equal(db.getWorkspaceEntitlements(ws.id, true).effectiveTier, "free");

    // Active artist_premier subscription resolves to premier and artist_premier
    const now = Date.now();
    db.upsertWorkspaceSubscription(ws.id, {
      userId: "usr_remediation_owner",
      planCode: "artist_premier",
      tier: "premier",
      status: "active",
      currentPeriodStart: new Date(now - 60_000).toISOString(),
      currentPeriodEnd: new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
    const refreshed = db.getWorkspaceById(ws.id);
    const entitlements = db.getWorkspaceEntitlements(ws.id, true);
    assert.equal(entitlements.effectiveTier, "premier");
    assert.equal(
      resolveServerWorkspacePlan(refreshed, entitlements.effectiveTier),
      "artist_premier"
    );
  });
});
