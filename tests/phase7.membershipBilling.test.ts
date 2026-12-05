import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase7-test-"));
const tempDbPath = path.join(tempDir, "test_phase7_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p7@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "800";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let runDomainMigrations: typeof import("../server/db/migrations").runDomainMigrations;
let setBillingHttpTransport: typeof import("../server/billing/paymentProviders").setBillingHttpTransport;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; rawBody?: string; headers?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; json: any }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  const body =
    options.rawBody !== undefined
      ? options.rawBody
      : options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body,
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

async function signupCustomer(email: string, identityType: "artist" | "brand", name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName: name,
      identityType,
      workspaceName: `${name} ${identityType === "brand" ? "Co" : "Studio"}`,
    },
  });
  assert.equal(res.status, 201, `Signup failed for ${email}: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string; emailVerified?: boolean },
    workspace: res.json.workspaces[0] as { id: string; identityType: "artist" | "brand"; name: string },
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
  assert.equal(res.status, 200, `Admin login failed: ${JSON.stringify(res.json)}`);
  return res.json.token as string;
}

describe("Phase 7 — Membership & Customer Experience", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;
    await db.initialize();

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const migrationsMod = await import("../server/db/migrations");
    runDomainMigrations = migrationsMod.runDomainMigrations;

    const providersMod = await import("../server/billing/paymentProviders");
    setBillingHttpTransport = providersMod.setBillingHttpTransport;

    const { createApiApp } = await import("../server/app");
    const app = createApiApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setBillingHttpTransport(null);
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.FLW_SECRET_KEY;
    delete process.env.FLW_SECRET_HASH;
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.FLW_SECRET_KEY;
    delete process.env.FLW_SECRET_HASH;
    setBillingHttpTransport(null);
    await resetTestDatabase();
  });

  afterEach(() => {
    setBillingHttpTransport(null);
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.FLW_SECRET_KEY;
    delete process.env.FLW_SECRET_HASH;
  });

  it("1. Catalog separation, unconfigured provider honesty, and coming-soon plan protection", async () => {
    const artistCatalog = await apiFetch("/api/membership/catalog?identityType=artist");
    assert.equal(artistCatalog.status, 200);
    assert.ok(artistCatalog.json.plans.some((p: any) => p.plan === "artist_free" && p.availability === "active"));
    assert.ok(artistCatalog.json.plans.some((p: any) => p.plan === "artist_pro" && p.availability === "active"));
    assert.ok(!artistCatalog.json.plans.some((p: any) => p.plan === "brand_pro"));
    assert.equal(artistCatalog.json.providers.length, 2);
    assert.equal(artistCatalog.json.providers[0].configured, false);
    assert.equal(artistCatalog.json.providers[1].configured, false);

    const customer = await signupCustomer("artist-unconf@keedohub.test", "artist", "Kofi");

    // Attempting to purchase an unpurchasable coming_soon tier fails cleanly
    const comingSoonRes = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/checkout`, {
      method: "POST",
      token: customer.token,
      body: {
        planCode: "label",
        billingInterval: "monthly",
        currency: "USD",
        provider: "paystack",
      },
    });
    assert.equal(comingSoonRes.status, 400);

    // Attempting live checkout without configured Paystack/Flutterwave keys returns 503 honestly and stays Free
    const unconfCheckout = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/checkout`, {
      method: "POST",
      token: customer.token,
      body: {
        planCode: "artist_pro",
        billingInterval: "monthly",
        currency: "USD",
        provider: "paystack",
      },
    });
    assert.equal(unconfCheckout.status, 503);
    assert.equal(unconfCheckout.json.code, "PROVIDER_NOT_CONFIGURED");

    const membershipAfter = await apiFetch(`/api/workspaces/${customer.workspace.id}/membership`, {
      token: customer.token,
    });
    assert.equal(membershipAfter.status, 200);
    assert.equal(membershipAfter.json.entitlements.effectiveTier, "free");
    assert.equal(membershipAfter.json.entitlements.effectivePlanCode, "artist_free");
    assert.equal(membershipAfter.json.transactions[0]?.status, "failed");
  });

  it("2. Paystack checkout, identity/role guards, tamper rejection, verified activation & idempotency", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_paystack_phase7_secret";
    const artist = await signupCustomer("artist-ps@keedohub.test", "artist", "Zara");

    // Cross-identity checkout blocked (artist workspace cannot buy brand_pro)
    const crossIdentity = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/checkout`, {
      method: "POST",
      token: artist.token,
      body: {
        planCode: "brand_pro",
        billingInterval: "monthly",
        currency: "NGN",
        provider: "paystack",
      },
    });
    assert.equal(crossIdentity.status, 403);

    // Non-manager collaborator/viewer cannot initiate checkout
    const viewer = await signupCustomer("viewer-ps@keedohub.test", "artist", "Viewer");
    const inviteRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/members`, {
      method: "POST",
      token: artist.token,
      body: { name: viewer.user.fullName, email: viewer.user.email, role: "viewer" },
    });
    assert.ok(inviteRes.status === 200 || inviteRes.status === 201);

    const viewerCheckout = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/checkout`, {
      method: "POST",
      token: viewer.token,
      body: {
        planCode: "artist_pro",
        billingInterval: "monthly",
        currency: "USD",
        provider: "paystack",
      },
    });
    assert.equal(viewerCheckout.status, 403);

    // Mock Paystack transport cleanly
    let verifyMode: "tampered_amount" | "tampered_workspace" | "valid" = "tampered_amount";
    let initializedRef = "";
    let initializedExpectedMinor = 0;

    setBillingHttpTransport(async (url, init) => {
      if (url.endsWith("/transaction/initialize")) {
        const parsed = JSON.parse(init.body || "{}");
        initializedRef = parsed.reference;
        initializedExpectedMinor = parsed.amount;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: {
              authorization_url: `https://checkout.paystack.com/pay/${initializedRef}`,
              access_code: "ac_test_123",
              reference: initializedRef,
            },
          }),
        };
      }
      if (url.includes("/transaction/verify/")) {
        if (verifyMode === "tampered_amount") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 9901,
                reference: initializedRef,
                status: "success",
                amount: Math.max(100, initializedExpectedMinor - 5000),
                currency: "NGN",
                metadata: { workspaceId: artist.workspace.id },
              },
            }),
          };
        }
        if (verifyMode === "tampered_workspace") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 9902,
                reference: initializedRef,
                status: "success",
                amount: initializedExpectedMinor,
                currency: "NGN",
                metadata: { workspaceId: "ws_other_attacker" },
              },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: {
              id: 9903,
              reference: initializedRef,
              status: "success",
              amount: initializedExpectedMinor,
              currency: "NGN",
              paid_at: "2026-12-05T00:00:00.000Z",
              customer: { customer_code: "CUS_test_123" },
              metadata: { workspaceId: artist.workspace.id },
            },
          }),
        };
      }
      throw new Error(`Unexpected Paystack URL: ${url}`);
    });

    const checkoutRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/checkout`, {
      method: "POST",
      token: artist.token,
      body: {
        planCode: "artist_pro",
        billingInterval: "monthly",
        currency: "NGN",
        provider: "paystack",
      },
    });
    assert.equal(checkoutRes.status, 201);
    assert.ok(checkoutRes.json.reference);
    assert.ok(checkoutRes.json.authorizationUrl.includes("checkout.paystack.com"));

    // 1) Tampered amount rejected -> stays Free
    verifyMode = "tampered_amount";
    const tamperedAmtRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/verify`, {
      method: "POST",
      token: artist.token,
      body: { reference: checkoutRes.json.reference },
    });
    assert.equal(tamperedAmtRes.status, 402);
    assert.equal(tamperedAmtRes.json.verified, false);
    assert.equal(tamperedAmtRes.json.entitlements.effectiveTier, "free");

    // 2) Tampered workspace metadata rejected -> stays Free
    verifyMode = "tampered_workspace";
    const tamperedWsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/verify`, {
      method: "POST",
      token: artist.token,
      body: { reference: checkoutRes.json.reference },
    });
    assert.equal(tamperedWsRes.status, 402);
    assert.equal(tamperedWsRes.json.entitlements.effectiveTier, "free");

    // 3) Valid provider verify activates Pro cleanly
    verifyMode = "valid";
    const validVerifyRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/verify`, {
      method: "POST",
      token: artist.token,
      body: { reference: checkoutRes.json.reference },
    });
    assert.equal(validVerifyRes.status, 200);
    assert.equal(validVerifyRes.json.verified, true);
    assert.equal(validVerifyRes.json.subscription.status, "active");
    assert.equal(validVerifyRes.json.entitlements.effectivePlanCode, "artist_pro");
    assert.equal(validVerifyRes.json.entitlements.effectiveTier, "pro");
    assert.equal(validVerifyRes.json.entitlements.limits.storageMB, 51200);
    assert.equal(validVerifyRes.json.entitlements.limits.revisions, 5);

    const periodEndAfterFirst = validVerifyRes.json.subscription.currentPeriodEnd;

    // 4) Repeated verify is idempotent and does NOT double-extend period
    const repeatVerifyRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/verify`, {
      method: "POST",
      token: artist.token,
      body: { reference: checkoutRes.json.reference },
    });
    assert.equal(repeatVerifyRes.status, 200);
    assert.equal(repeatVerifyRes.json.verified, true);
    assert.equal(repeatVerifyRes.json.subscription.currentPeriodEnd, periodEndAfterFirst);
  });

  it("3. Flutterwave checkout & verify activates Brand Pro", async () => {
    process.env.FLW_SECRET_KEY = "FLWSECK_TEST-phase7";
    process.env.FLW_SECRET_HASH = "flw_hash_phase7";
    const brand = await signupCustomer("brand-flw@keedohub.test", "brand", "Nova Apparel");

    let txRef = "";
    let expectedAmount = 0;

    setBillingHttpTransport(async (url, init) => {
      if (url.endsWith("/payments")) {
        const body = JSON.parse(init.body || "{}");
        txRef = body.tx_ref;
        expectedAmount = body.amount;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: "success",
            data: { link: `https://checkout.flutterwave.com/v3/hosted/pay/${txRef}` },
          }),
        };
      }
      if (url.includes("/transactions/verify_by_reference")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: "success",
            data: {
              id: 774411,
              tx_ref: txRef,
              status: "successful",
              amount: expectedAmount,
              currency: "USD",
              meta: { workspaceId: brand.workspace.id },
            },
          }),
        };
      }
      throw new Error(`Unexpected FLW URL: ${url}`);
    });

    const checkoutRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/billing/checkout`, {
      method: "POST",
      token: brand.token,
      body: {
        planCode: "brand_pro",
        billingInterval: "annual",
        currency: "USD",
        provider: "flutterwave",
      },
    });
    assert.equal(checkoutRes.status, 201);
    assert.ok(checkoutRes.json.authorizationUrl.includes("flutterwave.com"));

    const verifyRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/billing/verify`, {
      method: "POST",
      token: brand.token,
      body: { reference: checkoutRes.json.reference },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.json.verified, true);
    assert.equal(verifyRes.json.entitlements.effectivePlanCode, "brand_pro");
    assert.equal(verifyRes.json.entitlements.effectiveTier, "pro");
  });

  it("4. Webhooks enforce raw-body signatures, idempotency, grace period, and refund revocation", async () => {
    const psSecret = "sk_test_webhook_secret_123";
    const flwHash = "flw_webhook_hash_456";
    process.env.PAYSTACK_SECRET_KEY = psSecret;
    process.env.FLW_SECRET_KEY = "FLWSECK_TEST-hook";
    process.env.FLW_SECRET_HASH = flwHash;

    const artist = await signupCustomer("artist-hook@keedohub.test", "artist", "Kairo");

    setBillingHttpTransport(async (_url, init) => {
      const body = JSON.parse(init.body || "{}");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: {
            authorization_url: "https://checkout.paystack.com/pay/mock",
            reference: body.reference,
          },
        }),
      };
    });

    const checkout = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/checkout`, {
      method: "POST",
      token: artist.token,
      body: {
        planCode: "artist_pro",
        billingInterval: "monthly",
        currency: "USD",
        provider: "paystack",
      },
    });
    const ref = checkout.json.reference as string;
    const amount = checkout.json.transaction.amount as number;

    // Invalid Paystack signature rejected 401
    const badSigBody = JSON.stringify({ event: "charge.success", data: { id: 1, reference: ref } });
    const badSig = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: badSigBody,
      headers: { "x-paystack-signature": "invalid_sig" },
    });
    assert.equal(badSig.status, 401);

    // Valid Paystack charge.success activates Pro
    const successPayload = JSON.stringify({
      event: "charge.success",
      data: {
        id: 5001,
        reference: ref,
        status: "success",
        amount: amount * 100,
        currency: "USD",
        paid_at: new Date().toISOString(),
      },
    });
    const sigSuccess = crypto.createHmac("sha512", psSecret).update(Buffer.from(successPayload, "utf8")).digest("hex");
    const goodHook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: successPayload,
      headers: { "x-paystack-signature": sigSuccess },
    });
    assert.equal(goodHook.status, 200);
    assert.equal(goodHook.json.received, true);

    // Duplicate event handled idempotently
    const dupHook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: successPayload,
      headers: { "x-paystack-signature": sigSuccess },
    });
    assert.equal(dupHook.status, 200);
    assert.equal(dupHook.json.duplicate, true);

    const activeMembership = await apiFetch(`/api/workspaces/${artist.workspace.id}/membership`, {
      token: artist.token,
    });
    assert.equal(activeMembership.json.entitlements.effectiveTier, "pro");
    assert.equal(activeMembership.json.subscription.status, "active");

    // Failed charge renewal transitions active subscription into grace_period
    const failedPayload = JSON.stringify({
      event: "charge.failed",
      data: { id: 5002, reference: ref, gateway_response: "Insufficient funds" },
    });
    const sigFailed = crypto.createHmac("sha512", psSecret).update(Buffer.from(failedPayload, "utf8")).digest("hex");
    const failHook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: failedPayload,
      headers: { "x-paystack-signature": sigFailed },
    });
    assert.equal(failHook.status, 200);

    const graceMembership = await apiFetch(`/api/workspaces/${artist.workspace.id}/membership`, {
      token: artist.token,
    });
    assert.equal(graceMembership.json.subscription.status, "grace_period");
    assert.equal(graceMembership.json.entitlements.effectiveTier, "pro");

    // Refund processed revokes Pro immediately
    const refundPayload = JSON.stringify({
      event: "refund.processed",
      data: { id: 5003, transaction_reference: ref },
    });
    const sigRefund = crypto.createHmac("sha512", psSecret).update(Buffer.from(refundPayload, "utf8")).digest("hex");
    const refundHook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: refundPayload,
      headers: { "x-paystack-signature": sigRefund },
    });
    assert.equal(refundHook.status, 200);

    const revokedMembership = await apiFetch(`/api/workspaces/${artist.workspace.id}/membership`, {
      token: artist.token,
    });
    assert.equal(revokedMembership.json.subscription.status, "refunded");
    assert.equal(revokedMembership.json.entitlements.effectiveTier, "free");

    // Flutterwave invalid verif-hash rejected 401
    const flwBad = await apiFetch("/api/webhooks/flutterwave", {
      method: "POST",
      body: { event: "charge.completed", data: { id: 88, tx_ref: ref, status: "successful" } },
      headers: { "verif-hash": "wrong_hash" },
    });
    assert.equal(flwBad.status, 401);

    // Flutterwave valid verif-hash accepted
    const flwGood = await apiFetch("/api/webhooks/flutterwave", {
      method: "POST",
      body: {
        event: "charge.completed",
        data: { id: 89, tx_ref: ref, status: "successful", amount, currency: "USD" },
      },
      headers: { "verif-hash": flwHash },
    });
    assert.equal(flwGood.status, 200);
    assert.equal(flwGood.json.received, true);
  });

  it("5. Expiry fallback, canonical quota enforcement (briefs & revisions), and data-preserving downgrade/cancel", async () => {
    const adminToken = await loginAdmin();
    const artist = await signupCustomer("artist-quotas@keedohub.test", "artist", "Kelechi");

    // Create a release and project so we verify data preservation later
    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: { title: "Solar Echoes", artistName: "Kelechi", releaseType: "Single", status: "planning" },
    });
    assert.equal(relRes.status, 201);

    // Free plan limits: productionRequests = 3 per 30 days
    for (let i = 1; i <= 3; i++) {
      const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
        method: "POST",
        token: artist.token,
        body: {
          title: `Brand Asset Brief ${i}`,
          requestType: "social_kit",
          briefDetails: `Detailed scope for creative request #${i} with clear visual goals.`,
        },
      });
      assert.equal(reqRes.status, 201, `Request ${i} should succeed on Free plan`);
    }

    // 4th brief blocked by Free tier quota (429)
    const fourthReq = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Brand Asset Brief 4",
        requestType: "social_kit",
        briefDetails: "Fourth brief exceeding Starter cap.",
      },
    });
    assert.equal(fourthReq.status, 429);
    assert.equal(fourthReq.json.code, "PRODUCTION_REQUEST_QUOTA_EXCEEDED");

    // Admin grants audited Pro override -> 4th brief now succeeds
    const overrideRes = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/membership`, {
      method: "POST",
      token: adminToken,
      body: { tier: "pro", reason: "Artist partner pilot upgrade for release rollout." },
    });
    assert.equal(overrideRes.status, 200);
    assert.equal(overrideRes.json.entitlements.effectiveTier, "pro");

    const fourthReqAfterPro = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Brand Asset Brief 4",
        requestType: "social_kit",
        briefDetails: "Fourth brief unlocked under Pro.",
      },
    });
    assert.equal(fourthReqAfterPro.status, 201);

    // Expiry fallback: set subscription period end in the past & clear override -> evaluates to expired/free
    db.upsertWorkspaceSubscription(artist.workspace.id, {
      status: "active",
      tier: "pro",
      planCode: "artist_pro",
      manualOverride: null,
      currentPeriodEnd: new Date(Date.now() - 86_400_000).toISOString(),
    });
    const expiredCheck = await apiFetch(`/api/workspaces/${artist.workspace.id}/membership`, {
      token: artist.token,
    });
    assert.equal(expiredCheck.json.subscription.status, "expired");
    assert.equal(expiredCheck.json.entitlements.effectiveTier, "free");

    // Active Pro cancel at period end & resume, then immediate downgrade preserves 100% of releases & requests
    db.upsertWorkspaceSubscription(artist.workspace.id, {
      status: "active",
      tier: "pro",
      planCode: "artist_pro",
      currentPeriodEnd: new Date(Date.now() + 20 * 86_400_000).toISOString(),
    });
    const cancelRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/cancel`, {
      method: "POST",
      token: artist.token,
      body: { confirm: true, reason: "Testing period-end cancellation" },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.subscription.cancelAtPeriodEnd, true);
    assert.equal(cancelRes.json.entitlements.effectiveTier, "pro");

    const resumeRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/cancel`, {
      method: "POST",
      token: artist.token,
      body: { resume: true },
    });
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.json.subscription.cancelAtPeriodEnd, false);

    const downgradeRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/billing/downgrade`, {
      method: "POST",
      token: artist.token,
      body: { confirm: true, immediate: true, reason: "Immediate test downgrade" },
    });
    assert.equal(downgradeRes.status, 200);
    assert.equal(downgradeRes.json.entitlements.effectiveTier, "free");

    // Verify 100% of data preserved
    const releasesAfter = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      token: artist.token,
    });
    assert.equal(releasesAfter.json.releases.length, 1);
    const reqsAfter = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      token: artist.token,
    });
    assert.equal(reqsAfter.json.requests.length, 4);
  });

  it("6. Onboarding idempotency, Brand mainOffer persistence, profile edit guard, and email verification", async () => {
    const brandUser = await signupCustomer("brand-onb@keedohub.test", "brand", "Sora");
    const key = "onb_idemp_brand_test_1";

    const firstOnb = await apiFetch("/api/onboarding/initialize", {
      method: "POST",
      token: brandUser.token,
      body: {
        identityType: "brand",
        name: "Sora Beauty",
        genreOrNiche: "Skincare & Beauty",
        mainOffer: "Botanical Night Serum",
        idempotencyKey: key,
      },
    });
    assert.equal(firstOnb.status, 200);
    const createdWsId = firstOnb.json.workspace.id;

    // Repeating with the same idempotencyKey returns the existing workspace without duplicating
    const secondOnb = await apiFetch("/api/onboarding/initialize", {
      method: "POST",
      token: brandUser.token,
      body: {
        identityType: "brand",
        name: "Sora Beauty",
        genreOrNiche: "Skincare & Beauty",
        mainOffer: "Botanical Night Serum",
        idempotencyKey: key,
      },
    });
    assert.equal(secondOnb.status, 200);
    assert.equal(secondOnb.json.workspace.id, createdWsId);

    const productsRes = await apiFetch(`/api/workspaces/${createdWsId}/products`, {
      token: brandUser.token,
    });
    assert.ok(productsRes.json.products.some((p: any) => p.name === "Botanical Night Serum"));

    // Profile PATCH allows fullName and blocks systemRole/emailVerified escalation
    const badProfile = await apiFetch("/api/auth/me", {
      method: "PATCH",
      token: brandUser.token,
      body: { systemRole: "super_admin", emailVerified: true },
    });
    assert.equal(badProfile.status, 403);

    const goodProfile = await apiFetch("/api/auth/me", {
      method: "PATCH",
      token: brandUser.token,
      body: { fullName: "Sora Adebayo" },
    });
    assert.equal(goodProfile.status, 200);
    assert.equal(goodProfile.json.user.fullName, "Sora Adebayo");

    // Email verification flow
    const reqVerif = await apiFetch("/api/auth/verification/request", {
      method: "POST",
      token: brandUser.token,
    });
    assert.equal(reqVerif.status, 201);
    assert.ok(reqVerif.json.verificationTokenPreview);

    const badConfirm = await apiFetch("/api/auth/verification/confirm", {
      method: "POST",
      body: { token: "wrong_verification_token" },
    });
    assert.equal(badConfirm.status, 400);

    const goodConfirm = await apiFetch("/api/auth/verification/confirm", {
      method: "POST",
      body: { token: reqVerif.json.verificationTokenPreview },
    });
    assert.equal(goodConfirm.status, 200);
    assert.equal(goodConfirm.json.emailVerified, true);
  });

  it("7. Admin billing governance, catalog updates, provider reconciliation & RBAC enforcement", async () => {
    const adminToken = await loginAdmin();
    const customer = await signupCustomer("cust-rbac@keedohub.test", "artist", "Rory");

    // Create a support staff user cleanly
    const supportSignup = await signupCustomer("support-rbac@keedohub.test", "artist", "Support Staff");
    const rolePromote = await apiFetch(`/api/admin/users/${supportSignup.user.id}/role`, {
      method: "POST",
      token: adminToken,
      body: { systemRole: "support" },
    });
    assert.equal(rolePromote.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-rbac@keedohub.test", password: "ValidPassword!2026" },
    });
    const supportToken = supportLogin.json.token as string;

    // Customer blocked from admin overview
    const custAdminOverview = await apiFetch("/api/admin/billing/overview", { token: customer.token });
    assert.equal(custAdminOverview.status, 403);

    // Support allowed read-only overview, blocked from mutations
    const supportOverview = await apiFetch("/api/admin/billing/overview", { token: supportToken });
    assert.equal(supportOverview.status, 200);
    const supportCatalogMut = await apiFetch("/api/admin/billing/catalog", {
      method: "PUT",
      token: supportToken,
      body: { planConfigs: [{ plan: "artist_pro", pricing: { monthlyUSD: 35 } }] },
    });
    assert.equal(supportCatalogMut.status, 403);

    // Admin updates catalog pricing
    const catalogMut = await apiFetch("/api/admin/billing/catalog", {
      method: "PUT",
      token: adminToken,
      body: {
        planConfigs: [
          {
            plan: "artist_pro",
            pricing: { monthlyUSD: 32, annualUSD: 320, monthlyNGN: 28000, annualNGN: 280000 },
          },
        ],
      },
    });
    assert.equal(catalogMut.status, 200);
    const updatedPro = catalogMut.json.plans.find((p: any) => p.plan === "artist_pro");
    assert.equal(updatedPro.pricing.monthlyUSD, 32);

    // Audited manual override requires >= 5 char reason and persists audit logs
    const sub = db.upsertWorkspaceSubscription(customer.workspace.id, {
      userId: customer.user.id,
      status: "inactive",
      tier: "free",
      planCode: "artist_free",
    });

    const missingReason = await apiFetch(`/api/admin/billing/subscriptions/${sub.id}/action`, {
      method: "POST",
      token: adminToken,
      body: { action: "grant_pro_override", reason: "no" },
    });
    assert.equal(missingReason.status, 400);

    const grantOverride = await apiFetch(`/api/admin/billing/subscriptions/${sub.id}/action`, {
      method: "POST",
      token: adminToken,
      body: {
        action: "grant_pro_override",
        reason: "Studio partner scholarship for Q1 release campaign",
      },
    });
    assert.equal(grantOverride.status, 200);
    assert.equal(grantOverride.json.entitlements.effectiveTier, "pro");

    // Admin provider reconcile against a pending transaction settles accurately
    process.env.PAYSTACK_SECRET_KEY = "sk_test_admin_reconcile";
    setBillingHttpTransport(async (url, init) => {
      if (url.endsWith("/transaction/initialize")) {
        const body = JSON.parse(init.body || "{}");
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: { authorization_url: "https://checkout.paystack.com/pay/rec", reference: body.reference },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: {
            id: 4412,
            reference: url.split("/").pop(),
            status: "success",
            amount: 32 * 100,
            currency: "USD",
            metadata: { workspaceId: customer.workspace.id },
          },
        }),
      };
    });

    const co = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/checkout`, {
      method: "POST",
      token: customer.token,
      body: {
        planCode: "artist_pro",
        billingInterval: "monthly",
        currency: "USD",
        provider: "paystack",
      },
    });
    assert.equal(co.status, 201);

    const reconcileRes = await apiFetch(
      `/api/admin/billing/transactions/${co.json.transaction.id}/reconcile`,
      {
        method: "POST",
        token: adminToken,
      }
    );
    assert.equal(reconcileRes.status, 200);
    assert.equal(reconcileRes.json.reconciled, true);

    const overviewAfter = await apiFetch("/api/admin/billing/overview", { token: adminToken });
    assert.ok(overviewAfter.json.auditLogs.length >= 2);
  });

  it("8. Migration v7 backfills legacy Pro workspaces cleanly and runs idempotently", async () => {
    const legacyData: any = {
      users: [
        {
          id: "u_legacy_1",
          email: "legacy-pro@keedohub.test",
          passwordHash: "hash",
          fullName: "Legacy Artist",
          systemRole: "user",
          status: "active",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      workspaces: [
        {
          id: "ws_legacy_pro",
          name: "Legacy Pro Studio",
          slug: "legacy-pro-studio",
          identityType: "artist",
          ownerId: "u_legacy_1",
          status: "active",
          onboardingCompleted: true,
          settings: { membershipTier: "pro", defaultCurrency: "USD" },
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      workspace_members: [
        {
          id: "wm_legacy_1",
          workspaceId: "ws_legacy_pro",
          userId: "u_legacy_1",
          role: "owner",
          joinedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
      sessions: [],
      platform_settings: {
        id: "global_settings",
        planConfigs: [{ plan: "artist_pro", label: "Artist Pro", storageMB: 60000, generations: 500, exports: 500, productionRequests: 120, revisions: 5 }],
      },
      domain_migrations: [{ id: "mig_v6", version: 6, name: "reconcile_phase6_studio_ops", appliedAt: "2026-01-01T00:00:00.000Z" }],
    };

    const first = runDomainMigrations(legacyData);
    assert.equal(first.changed, true);
    assert.ok(first.version >= 7);
    assert.ok(Array.isArray(legacyData.subscriptions));
    assert.equal(legacyData.subscriptions.length, 1);
    assert.equal(legacyData.subscriptions[0].workspaceId, "ws_legacy_pro");
    assert.equal(legacyData.subscriptions[0].provider, "legacy_migration");
    assert.equal(legacyData.subscriptions[0].tier, "pro");
    assert.equal(legacyData.users[0].emailVerified, false);
    assert.equal(legacyData.platform_settings.planConfigs[0].storageMB, 60000);
    assert.ok(legacyData.platform_settings.planConfigs[0].pricing);

    const second = runDomainMigrations(legacyData);
    assert.equal(second.changed, false);
    assert.equal(second.version, first.version);
    assert.equal(legacyData.subscriptions.length, 1);
  });
});
