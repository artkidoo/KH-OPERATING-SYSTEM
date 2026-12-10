import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase21-test-"));
const tempDbPath = path.join(tempDir, "test_phase21_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p21@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!2026";
process.env.AUTH_RATE_LIMIT_PER_MIN = "800";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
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
      workspaceName: `${name} ${identityType === "brand" ? "Brand" : "Records"}`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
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

describe("Phase 21 — Commercial Readiness & Lifecycle Integration", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;
    await db.initialize();

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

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

  it("1. Paystack Cycle 2+ recurring renewal & payment failure grace webhook flow + Admin webhook logs", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_phase21_paystack";
    const customer = await signupCustomer("brand-renew@keedohub.test", "brand", "Solaris");
    const adminToken = await loginAdmin();

    // Seed initial checkout + verify with Paystack returning subscription_code & customer_code
    setBillingHttpTransport(async (url, init) => {
      if (url.includes("/transaction/initialize")) {
        const payload = JSON.parse(String(init?.body || "{}"));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: {
              authorization_url: "https://checkout.paystack.com/p21-test",
              access_code: "AC_P21",
              reference: payload.reference,
            },
          }),
        };
      }
      if (url.includes("/transaction/verify/")) {
        const ref = decodeURIComponent(url.split("/transaction/verify/")[1]);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: {
              id: 901001,
              reference: ref,
              status: "success",
              amount: 65000 * 100,
              currency: "NGN",
              paid_at: new Date().toISOString(),
              customer: { customer_code: "CUS_P21_01" },
              subscription_code: "SUB_P21_01",
              metadata: { workspaceId: customer.workspace.id },
            },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const checkout = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/checkout`, {
      method: "POST",
      token: customer.token,
      body: {
        planCode: "brand_pro",
        billingInterval: "monthly",
        currency: "NGN",
        provider: "paystack",
      },
    });
    assert.equal(checkout.status, 201);

    const verified = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/verify`, {
      method: "POST",
      token: customer.token,
      body: { reference: checkout.json.transaction.reference, provider: "paystack" },
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.json.subscription.status, "active");
    assert.equal(verified.json.subscription.providerSubscriptionCode, "SUB_P21_01");
    assert.equal(verified.json.subscription.providerCustomerId, "CUS_P21_01");
    const periodEnd1 = new Date(verified.json.subscription.currentPeriodEnd).getTime();

    // Cycle 2 recurring Paystack webhook with brand-new provider reference
    const cycle2Body = JSON.stringify({
      event: "charge.success",
      data: {
        id: 902002,
        reference: "PSK_RENEWAL_CYCLE_2",
        status: "success",
        amount: 65000 * 100,
        currency: "NGN",
        paid_at: new Date().toISOString(),
        subscription_code: "SUB_P21_01",
        customer: { customer_code: "CUS_P21_01" },
      },
    });
    const cycle2Sig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(cycle2Body)
      .digest("hex");

    const webhookOk = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: cycle2Body,
      headers: { "x-paystack-signature": cycle2Sig },
    });
    assert.equal(webhookOk.status, 200);
    assert.equal(webhookOk.json.received, true);

    const afterCycle2 = await apiFetch(`/api/workspaces/${customer.workspace.id}/membership`, {
      token: customer.token,
    });
    assert.equal(afterCycle2.status, 200);
    const periodEnd2 = new Date(afterCycle2.json.subscription.currentPeriodEnd).getTime();
    assert.ok(periodEnd2 > periodEnd1, "Cycle 2 recurring webhook should extend currentPeriodEnd");

    // Failed recurring renewal places subscription into 5-day grace_period while keeping Pro access
    const failBody = JSON.stringify({
      event: "invoice.payment_failed",
      data: {
        id: 902003,
        reference: "PSK_RENEWAL_FAIL_3",
        gateway_response: "Insufficient funds",
        subscription_code: "SUB_P21_01",
        customer: { customer_code: "CUS_P21_01" },
      },
    });
    const failSig = crypto
      .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
      .update(failBody)
      .digest("hex");
    const webhookFail = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: failBody,
      headers: { "x-paystack-signature": failSig },
    });
    assert.equal(webhookFail.status, 200);

    const graceCheck = await apiFetch(`/api/workspaces/${customer.workspace.id}/membership`, {
      token: customer.token,
    });
    assert.equal(graceCheck.json.subscription.status, "grace_period");
    assert.equal(graceCheck.json.entitlements.effectiveTier, "pro");
    assert.ok(graceCheck.json.subscription.gracePeriodEndsAt);

    // Rejected invalid-signature webhook is also captured for Admin observability
    const badWebhook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: JSON.stringify({ event: "charge.success", data: { reference: "PSK_FORGED" } }),
      headers: { "x-paystack-signature": "invalid-sig" },
    });
    assert.equal(badWebhook.status, 401);

    const adminOverview = await apiFetch("/api/admin/billing/overview", { token: adminToken });
    assert.equal(adminOverview.status, 200);
    assert.ok(Array.isArray(adminOverview.json.webhookEvents));
    assert.ok(
      adminOverview.json.webhookEvents.some((e: any) => e.reference === "PSK_RENEWAL_CYCLE_2" && e.signatureVerified),
      "Verified Cycle 2 webhook should appear in Admin HQ webhook logs"
    );
    assert.ok(
      adminOverview.json.webhookEvents.some((e: any) => e.reference === "PSK_FORGED" && e.processingStatus === "rejected"),
      "Rejected webhook signature attempt should appear in Admin HQ webhook logs"
    );
  });

  it("2. Flutterwave recurring renewal + subscription.cancelled + customer cancel & resume persistence", async () => {
    process.env.FLW_SECRET_KEY = "FLWSECK_TEST_P21";
    process.env.FLW_SECRET_HASH = "flw_hash_p21";
    const customer = await signupCustomer("artist-flw@keedohub.test", "artist", "Nova");

    // Seed verified initial Flutterwave checkout via webhook or verify
    setBillingHttpTransport(async (url, _init) => {
      if (url.includes("/v3/payments")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: "success",
            data: { link: "https://checkout.flutterwave.com/p21-test" },
          }),
        };
      }
      if (url.includes("/verify_by_reference")) {
        const u = new URL(url);
        const ref = u.searchParams.get("tx_ref") || "";
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: "success",
            data: {
              id: 77001,
              tx_ref: ref,
              status: "successful",
              amount: 19,
              currency: "USD",
              created_at: new Date().toISOString(),
              customer: { id: "FLW_CUST_P21" },
            },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const checkout = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/checkout`, {
      method: "POST",
      token: customer.token,
      body: {
        planCode: "artist_pro",
        billingInterval: "monthly",
        currency: "USD",
        provider: "flutterwave",
      },
    });
    assert.equal(checkout.status, 201);

    const verified = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/verify`, {
      method: "POST",
      token: customer.token,
      body: { reference: checkout.json.transaction.reference, provider: "flutterwave" },
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.json.subscription.status, "active");

    // Customer schedules cancel at period end, then resumes before period end; verify durability on reload
    const cancelRes = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/cancel`, {
      method: "POST",
      token: customer.token,
      body: { confirm: true, reason: "Testing pause" },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.subscription.status, "cancelled");
    assert.equal(cancelRes.json.subscription.cancelAtPeriodEnd, true);
    assert.equal(cancelRes.json.entitlements.effectiveTier, "pro");

    // Simulate process reload from JSON persistence
    await db.reloadFromActiveStore();
    const afterReloadCancelled = await apiFetch(`/api/workspaces/${customer.workspace.id}/membership`, {
      token: customer.token,
    });
    assert.equal(afterReloadCancelled.json.subscription.status, "cancelled");
    assert.equal(afterReloadCancelled.json.subscription.cancelAtPeriodEnd, true);

    const resumeRes = await apiFetch(`/api/workspaces/${customer.workspace.id}/billing/cancel`, {
      method: "POST",
      token: customer.token,
      body: { resume: true },
    });
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.json.subscription.status, "active");
    assert.equal(resumeRes.json.subscription.cancelAtPeriodEnd, false);

    // Flutterwave recurring renewal + cancellation webhook (even with tx_ref present)
    const flwRenew = await apiFetch("/api/webhooks/flutterwave", {
      method: "POST",
      headers: { "verif-hash": process.env.FLW_SECRET_HASH },
      body: {
        event: "charge.completed",
        data: {
          id: 88002,
          tx_ref: "FLW_RENEW_CYCLE_2",
          status: "successful",
          amount: 19,
          currency: "USD",
          customer: { id: "FLW_CUST_P21" },
          payment_plan: "PLAN_P21_ARTIST",
          created_at: new Date().toISOString(),
        },
      },
    });
    assert.equal(flwRenew.status, 200);

    // Replay same event -> duplicate: true
    const flwReplay = await apiFetch("/api/webhooks/flutterwave", {
      method: "POST",
      headers: { "verif-hash": process.env.FLW_SECRET_HASH },
      body: {
        event: "charge.completed",
        data: { id: 88002, tx_ref: "FLW_RENEW_CYCLE_2", status: "successful", amount: 19, currency: "USD" },
      },
    });
    assert.equal(flwReplay.status, 200);
    assert.equal(flwReplay.json.duplicate, true);

    // Subscription cancelled webhook WITH tx_ref included must still cancel the subscription
    const flwCancelHook = await apiFetch("/api/webhooks/flutterwave", {
      method: "POST",
      headers: { "verif-hash": process.env.FLW_SECRET_HASH },
      body: {
        event: "subscription.cancelled",
        data: {
          id: 88003,
          tx_ref: "FLW_CANCEL_REF",
          status: "deactivated",
          payment_plan: "PLAN_P21_ARTIST",
          customer: { id: "FLW_CUST_P21" },
        },
      },
    });
    assert.equal(flwCancelHook.status, 200);

    const postCancelEnt = await apiFetch(`/api/workspaces/${customer.workspace.id}/membership`, {
      token: customer.token,
    });
    assert.equal(postCancelEnt.json.subscription.status, "cancelled");
    assert.equal(postCancelEnt.json.subscription.cancelAtPeriodEnd, true);
  });

  it("3. Dynamic Admin catalog pricing & quotas persist and enforce checkout + request limits immediately", async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_phase21_catalog";
    const adminToken = await loginAdmin();
    const brandUser = await signupCustomer("brand-quota@keedohub.test", "brand", "Kite");

    const catalogUpdate = await apiFetch("/api/admin/billing/catalog", {
      method: "PUT",
      token: adminToken,
      body: {
        planConfigs: [
          {
            plan: "brand_pro",
            pricing: {
              monthlyNGN: 42000,
              monthlyUSD: 29,
            },
            generations: 120,
          },
          {
            plan: "brand_free",
            productionRequests: 1,
          },
        ],
      },
    });
    assert.equal(catalogUpdate.status, 200);

    await db.reloadFromActiveStore();

    const publicCatalog = await apiFetch("/api/membership/catalog?identityType=brand");
    assert.equal(publicCatalog.status, 200);
    const proPlan = publicCatalog.json.plans.find((p: any) => p.plan === "brand_pro");
    assert.equal(proPlan.pricing.monthlyNGN, 42000);
    assert.equal(proPlan.pricing.monthlyUSD, 29);

    // Checkout immediately uses Admin-configured 42000 NGN instead of default 65000
    setBillingHttpTransport(async (_url, init) => {
      const payload = JSON.parse(String(init?.body || "{}"));
      assert.equal(payload.amount, 42000 * 100);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: {
            authorization_url: "https://checkout.paystack.com/custom-price",
            access_code: "AC_CUSTOM",
            reference: payload.reference,
          },
        }),
      };
    });

    const customCheckout = await apiFetch(`/api/workspaces/${brandUser.workspace.id}/billing/checkout`, {
      method: "POST",
      token: brandUser.token,
      body: { planCode: "brand_pro", billingInterval: "monthly", currency: "NGN", provider: "paystack" },
    });
    assert.equal(customCheckout.status, 201);
    assert.equal(customCheckout.json.transaction.amount, 42000);

    // Enforced production brief limit of 1 from updated brand_free catalog config
    const req1 = await apiFetch(`/api/workspaces/${brandUser.workspace.id}/creative-requests`, {
      method: "POST",
      token: brandUser.token,
      body: {
        title: "Initial Identity Deck",
        requestType: "brand_identity",
        serviceName: "brand_identity",
        briefDetails: "Executive identity deck brief for Kite Brand.",
      },
    });
    assert.equal(req1.status, 201);

    const req2 = await apiFetch(`/api/workspaces/${brandUser.workspace.id}/creative-requests`, {
      method: "POST",
      token: brandUser.token,
      body: {
        title: "Second Brief Over Cap",
        requestType: "presentation",
        serviceName: "presentation",
        briefDetails: "Second brief exceeding dynamic quota.",
      },
    });
    assert.equal(req2.status, 429);
    assert.equal(req2.json.code, "PRODUCTION_REQUEST_QUOTA_EXCEEDED");
  });

  it("4. Production readiness probes & cross-tenant isolation security checks", async () => {
    const health = await apiFetch("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.json.status, "online");

    const ready = await apiFetch("/api/ready");
    assert.equal(ready.status, 200);
    assert.equal(ready.json.status, "ready");
    assert.ok(ready.json.checks?.productionRequirements);

    const ownerA = await signupCustomer("tenant-a@keedohub.test", "brand", "TenantA");
    const ownerB = await signupCustomer("tenant-b@keedohub.test", "brand", "TenantB");

    // Unauthenticated rejected
    const unauth = await apiFetch(`/api/workspaces/${ownerA.workspace.id}/membership`);
    assert.equal(unauth.status, 401);

    // Cross-tenant access blocked on billing, brand studio, and asset library
    const crossBilling = await apiFetch(`/api/workspaces/${ownerA.workspace.id}/billing/cancel`, {
      method: "POST",
      token: ownerB.token,
      body: { confirm: true },
    });
    assert.equal(crossBilling.status, 403);

    const crossStudio = await apiFetch(`/api/workspaces/${ownerA.workspace.id}/brand-creative/catalog`, {
      token: ownerB.token,
    });
    assert.equal(crossStudio.status, 403);

    const crossAssets = await apiFetch(`/api/workspaces/${ownerA.workspace.id}/assets`, {
      token: ownerB.token,
    });
    assert.equal(crossAssets.status, 403);
  });
});
