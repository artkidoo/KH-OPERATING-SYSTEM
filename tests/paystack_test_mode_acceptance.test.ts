import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-paystack-test-mode-"));
const tempDbPath = path.join(tempDir, "paystack_test_mode_db.json");

process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "paystack-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "800";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let setBillingHttpTransport: typeof import("../server/billing/paymentProviders").setBillingHttpTransport;
let resolvePaystackConfig: typeof import("../server/billing/paymentProviders").resolvePaystackConfig;
let getPaymentProviderStatuses: typeof import("../server/billing/paymentProviders").getPaymentProviderStatuses;
let evaluateSubscriptionEntitlementState: typeof import("../server/domain/membershipBilling").evaluateSubscriptionEntitlementState;
let evaluateReleaseCampaignAccess: typeof import("../server/domain/membershipBilling").evaluateReleaseCampaignAccess;

let server: http.Server;
let baseUrl = "";

const PAYSTACK_ENV_KEYS = [
  "PAYSTACK_MODE",
  "PAYSTACK_TEST_MODE",
  "PAYSTACK_SECRET_KEY",
  "PAYSTACK_PUBLIC_KEY",
  "PAYSTACK_WEBHOOK_SECRET",
  "PAYSTACK_TEST_SECRET_KEY",
  "PAYSTACK_TEST_PUBLIC_KEY",
  "PAYSTACK_TEST_WEBHOOK_SECRET",
  "PAYSTACK_TEST_ALLOWED_EMAILS",
] as const;

function clearPaystackEnv() {
  for (const key of PAYSTACK_ENV_KEYS) {
    delete process.env[key];
  }
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; rawBody?: string; headers?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; json: any; rawText: string }> {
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
  const rawText = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(rawText);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, rawText };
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
  assert.equal(res.status, 201, `Signup failed for ${email}: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; identityType: "artist"; name: string },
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
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string; systemRole?: string },
  };
}

async function createAdminOwnedArtistWorkspace(adminToken: string, name: string) {
  const res = await apiFetch("/api/workspaces", {
    method: "POST",
    token: adminToken,
    body: {
      name,
      identityType: "artist",
    },
  });
  assert.equal(res.status, 201, `Create workspace failed: ${JSON.stringify(res.json)}`);
  return res.json.workspace as { id: string; name: string; identityType: "artist" };
}

function createRelease(workspaceId: string, _token: string, releaseType: "Single" | "Two-Track" | "EP" | "Album", title: string) {
  const rel = db.createRelease(workspaceId, {
    title,
    artistName: "Test Artist",
    releaseType,
    genre: "Afropop",
    releaseDate: "2027-06-01",
    status: "ready",
    phases: [],
    checklist: [],
  } as any);
  return { id: rel.id, title: rel.title, releaseType: rel.releaseType };
}

function signPaystackPayload(rawBody: string, secret: string): string {
  return crypto.createHmac("sha512", secret).update(Buffer.from(rawBody, "utf8")).digest("hex");
}

describe("Paystack Test Mode Integration & Security Acceptance", () => {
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
    resolvePaystackConfig = providersMod.resolvePaystackConfig;
    getPaymentProviderStatuses = providersMod.getPaymentProviderStatuses;

    const domainMod = await import("../server/domain/membershipBilling");
    evaluateSubscriptionEntitlementState = domainMod.evaluateSubscriptionEntitlementState;
    evaluateReleaseCampaignAccess = domainMod.evaluateReleaseCampaignAccess;

    const { createApiApp } = await import("../server/app");
    const app = createApiApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setBillingHttpTransport(null);
    clearPaystackEnv();
    process.env.NODE_ENV = "test";
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    clearPaystackEnv();
    process.env.NODE_ENV = "test";
    setBillingHttpTransport(null);
    await resetTestDatabase();
  });

  afterEach(() => {
    setBillingHttpTransport(null);
    clearPaystackEnv();
    process.env.NODE_ENV = "test";
  });

  it("1. Fail-closed Paystack environment configuration validation prevents live/test mixing", () => {
    // a) PAYSTACK_MODE=live rejects sk_test_
    const liveWithTestSecret = resolvePaystackConfig({
      NODE_ENV: "production",
      PAYSTACK_MODE: "live",
      PAYSTACK_SECRET_KEY: "sk_test_invalid_for_live",
      PAYSTACK_PUBLIC_KEY: "pk_live_valid",
    });
    assert.equal(liveWithTestSecret.runtimeConfigured, false);
    assert.equal(liveWithTestSecret.configCode, "LIVE_MODE_TEST_KEY_FORBIDDEN");

    // b) PAYSTACK_MODE=live rejects pk_test_
    const liveWithTestPublic = resolvePaystackConfig({
      NODE_ENV: "production",
      PAYSTACK_MODE: "live",
      PAYSTACK_SECRET_KEY: "sk_live_valid",
      PAYSTACK_PUBLIC_KEY: "pk_test_invalid_for_live",
    });
    assert.equal(liveWithTestPublic.runtimeConfigured, false);
    assert.equal(liveWithTestPublic.configCode, "LIVE_MODE_TEST_KEY_FORBIDDEN");

    // c) PAYSTACK_MODE=test rejects sk_live_
    const testWithLiveSecret = resolvePaystackConfig({
      NODE_ENV: "production",
      PAYSTACK_MODE: "test",
      PAYSTACK_TEST_SECRET_KEY: "sk_live_forbidden_in_test",
    });
    assert.equal(testWithLiveSecret.runtimeConfigured, false);
    assert.equal(testWithLiveSecret.configCode, "TEST_MODE_LIVE_KEY_FORBIDDEN");

    // d) Conflicting PAYSTACK_MODE=live + PAYSTACK_TEST_MODE=true
    const conflictingFlags = resolvePaystackConfig({
      NODE_ENV: "production",
      PAYSTACK_MODE: "live",
      PAYSTACK_TEST_MODE: "true",
      PAYSTACK_SECRET_KEY: "sk_live_valid",
      PAYSTACK_TEST_SECRET_KEY: "sk_test_valid",
    });
    assert.equal(conflictingFlags.runtimeConfigured, false);
    assert.equal(conflictingFlags.configCode, "CONFIGURATION_INCONSISTENT");

    // e) Production sk_test_ without explicit PAYSTACK_TEST_MODE=true / PAYSTACK_MODE=test fails closed
    const prodImplicitTest = resolvePaystackConfig({
      NODE_ENV: "production",
      PAYSTACK_SECRET_KEY: "sk_test_missing_flag",
    });
    assert.equal(prodImplicitTest.runtimeConfigured, false);
    assert.equal(prodImplicitTest.configCode, "TEST_MODE_NOT_EXPLICITLY_ENABLED");

    // f) Public key without secret key fails closed
    const pkWithoutSk = resolvePaystackConfig({
      NODE_ENV: "production",
      PAYSTACK_MODE: "test",
      PAYSTACK_TEST_PUBLIC_KEY: "pk_test_only",
    });
    assert.equal(pkWithoutSk.runtimeConfigured, false);

    // g) Valid explicit test configuration resolves test keys cleanly even when live keys exist separately
    const validExplicitTest = resolvePaystackConfig({
      NODE_ENV: "production",
      PAYSTACK_TEST_MODE: "true",
      PAYSTACK_TEST_SECRET_KEY: "sk_test_explicit_secret",
      PAYSTACK_TEST_PUBLIC_KEY: "pk_test_explicit_public",
      PAYSTACK_TEST_WEBHOOK_SECRET: "whsec_test_explicit",
      PAYSTACK_TEST_ALLOWED_EMAILS: "qa1@keedohub.test, qa2@keedohub.test",
      PAYSTACK_SECRET_KEY: "sk_live_ignored_when_test_active",
    });
    assert.equal(validExplicitTest.runtimeConfigured, true);
    assert.equal(validExplicitTest.isTestMode, true);
    assert.equal(validExplicitTest.mode, "test");
    assert.equal(validExplicitTest.secretKey, "sk_test_explicit_secret");
    assert.equal(validExplicitTest.publicKey, "pk_test_explicit_public");
    assert.equal(validExplicitTest.webhookSecret, "whsec_test_explicit");
    assert.deepEqual(validExplicitTest.allowedTestEmails, ["qa1@keedohub.test", "qa2@keedohub.test"]);

    // h) Provider status hides Paystack test publicKey & readiness from ordinary artists
    const artistView = getPaymentProviderStatuses(
      {
        NODE_ENV: "production",
        PAYSTACK_TEST_MODE: "true",
        PAYSTACK_TEST_SECRET_KEY: "sk_test_explicit_secret",
        PAYSTACK_TEST_PUBLIC_KEY: "pk_test_explicit_public",
      },
      { forDesignatedTestUser: false }
    );
    const psArtist = artistView.find((p) => p.provider === "paystack")!;
    assert.equal(psArtist.configured, false);
    assert.equal(psArtist.publicKey, undefined);

    const adminView = getPaymentProviderStatuses(
      {
        NODE_ENV: "production",
        PAYSTACK_TEST_MODE: "true",
        PAYSTACK_TEST_SECRET_KEY: "sk_test_explicit_secret",
        PAYSTACK_TEST_PUBLIC_KEY: "pk_test_explicit_public",
      },
      { forDesignatedTestUser: true }
    );
    const psAdmin = adminView.find((p) => p.provider === "paystack")!;
    assert.equal(psAdmin.configured, true);
    assert.equal(psAdmin.mode, "test");
    assert.equal(psAdmin.publicKey, "pk_test_explicit_public");
  });

  it("2. Designated test account gate blocks ordinary artists & demo sessions and prevents client env switching", async () => {
    process.env.PAYSTACK_TEST_MODE = "true";
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_restricted_gate";
    process.env.PAYSTACK_TEST_PUBLIC_KEY = "pk_test_restricted_gate";
    process.env.PAYSTACK_TEST_ALLOWED_EMAILS = "qa-artist@keedohub.test";

    const ordinaryArtist = await signupArtist("ordinary@keedohub.test", "Ordinary Artist");
    const allowlistedArtist = await signupArtist("qa-artist@keedohub.test", "QA Tester");
    const admin = await loginAdmin();
    const adminWorkspace = await createAdminOwnedArtistWorkspace(admin.token, "Admin QA Label");
    const ordinaryRelease = await createRelease(ordinaryArtist.workspace.id, ordinaryArtist.token, "Single", "Locked Single");

    // Ordinary artist membership endpoint sees Paystack hidden/restricted
    const ordinaryMembership = await apiFetch(`/api/workspaces/${ordinaryArtist.workspace.id}/membership`, {
      token: ordinaryArtist.token,
    });
    assert.equal(ordinaryMembership.status, 200);
    assert.equal(ordinaryMembership.json.paystackTestAccountAllowed, false);
    assert.equal(ordinaryMembership.json.paystackRestrictedToTestAccounts, true);
    const psOrdinary = ordinaryMembership.json.providers.find((p: any) => p.provider === "paystack");
    assert.equal(psOrdinary.configured, false);
    assert.equal(psOrdinary.publicKey, undefined);

    // Ordinary artist blocked from Paystack Test Mode membership checkout
    const blockedMembershipCheckout = await apiFetch(
      `/api/workspaces/${ordinaryArtist.workspace.id}/billing/checkout`,
      {
        method: "POST",
        token: ordinaryArtist.token,
        body: { planCode: "artist_pro", billingInterval: "monthly", currency: "NGN", provider: "paystack" },
      }
    );
    assert.equal(blockedMembershipCheckout.status, 403);
    assert.equal(blockedMembershipCheckout.json.code, "TEST_PAYMENT_ACCOUNT_REQUIRED");

    // Ordinary artist blocked from Paystack Test Mode release activation checkout
    const blockedReleaseCheckout = await apiFetch(
      `/api/workspaces/${ordinaryArtist.workspace.id}/releases/${ordinaryRelease.id}/activation/checkout`,
      {
        method: "POST",
        token: ordinaryArtist.token,
        body: { packageKey: "single", currency: "NGN", provider: "paystack" },
      }
    );
    assert.equal(blockedReleaseCheckout.status, 403);
    assert.equal(blockedReleaseCheckout.json.code, "TEST_PAYMENT_ACCOUNT_REQUIRED");

    // Client attempts to inject mode / testMode / environment rejected with 403
    const clientSwitchAttempt = await apiFetch(
      `/api/workspaces/${adminWorkspace.id}/billing/checkout`,
      {
        method: "POST",
        token: admin.token,
        body: {
          planCode: "artist_pro",
          billingInterval: "monthly",
          currency: "USD",
          provider: "paystack",
          paymentMode: "live",
          testMode: false,
        },
      }
    );
    assert.equal(clientSwitchAttempt.status, 403);
    assert.equal(clientSwitchAttempt.json.code, "CLIENT_ENVIRONMENT_SWITCH_FORBIDDEN");

    // Demo session blocked from Paystack checkout
    const demoRes = await apiFetch("/api/auth/demo", {
      method: "POST",
      body: { demoType: "artist" },
    });
    assert.equal(demoRes.status, 201);
    const demoWsId = demoRes.json.workspace.id;
    const demoCheckout = await apiFetch(`/api/workspaces/${demoWsId}/billing/checkout`, {
      method: "POST",
      token: demoRes.json.token,
      body: { planCode: "artist_pro", billingInterval: "monthly", currency: "USD", provider: "paystack" },
    });
    assert.equal(demoCheckout.status, 403);
    assert.equal(demoCheckout.json.code, "DEMO_PAYMENT_BLOCKED");

    // Admin AND allowlisted QA account are authorized to initiate Paystack Test Mode checkout
    let bearerTokenUsed = "";
    setBillingHttpTransport(async (url, init) => {
      bearerTokenUsed = init.headers.Authorization || "";
      const parsed = JSON.parse(init.body || "{}");
      assert.equal(parsed.metadata?.paymentMode, "test");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: {
            authorization_url: `https://checkout.paystack.com/test/${parsed.reference}`,
            access_code: "ac_test_gate",
            reference: parsed.reference,
          },
        }),
      };
    });

    const allowlistedCheckout = await apiFetch(
      `/api/workspaces/${allowlistedArtist.workspace.id}/billing/checkout`,
      {
        method: "POST",
        token: allowlistedArtist.token,
        body: { planCode: "artist_pro", billingInterval: "monthly", currency: "NGN", provider: "paystack" },
      }
    );
    assert.equal(allowlistedCheckout.status, 201);
    assert.equal(allowlistedCheckout.json.paymentMode, "test");
    assert.equal(allowlistedCheckout.json.isTestTransaction, true);
    assert.equal(bearerTokenUsed, "Bearer sk_test_restricted_gate");

    const adminCheckout = await apiFetch(`/api/workspaces/${adminWorkspace.id}/billing/checkout`, {
      method: "POST",
      token: admin.token,
      body: { planCode: "artist_premier", billingInterval: "annual", currency: "NGN", provider: "paystack" },
    });
    assert.equal(adminCheckout.status, 201);
    assert.equal(adminCheckout.json.paymentMode, "test");
    assert.equal(adminCheckout.json.isTestTransaction, true);
  });

  it("3. Server verification validates amount, currency, domain, reference, workspace & release bindings and preserves pricing", async () => {
    process.env.PAYSTACK_TEST_MODE = "true";
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_verify_checks";

    const admin = await loginAdmin();
    const adminWs = await createAdminOwnedArtistWorkspace(admin.token, "Verification Studio");
    const epRelease = await createRelease(adminWs.id, admin.token, "EP", "Midnight Echoes EP");

    // Verify canonical membership & release activation pricing untouched
    const membershipInfo = await apiFetch(`/api/workspaces/${adminWs.id}/membership`, { token: admin.token });
    const proPlan = membershipInfo.json.availablePlans.find((p: any) => p.plan === "artist_pro");
    const premierPlan = membershipInfo.json.availablePlans.find((p: any) => p.plan === "artist_premier");
    assert.equal(proPlan.pricing.monthlyUSD, 14.99);
    assert.equal(proPlan.pricing.annualUSD, 149);
    assert.equal(proPlan.pricing.monthlyNGN, 20000);
    assert.equal(premierPlan.pricing.monthlyUSD, 24.99);
    assert.equal(premierPlan.pricing.annualUSD, 249);
    assert.equal(premierPlan.pricing.monthlyNGN, 34000);

    const epPkg = membershipInfo.json.releaseActivationPackages.find((p: any) => p.key === "ep");
    assert.equal(epPkg.priceUSD, 20);
    assert.equal(epPkg.priceNGN, 30000);

    let scenario:
      | "wrong_domain_live"
      | "wrong_reference"
      | "wrong_currency"
      | "underpaid"
      | "abandoned"
      | "pending"
      | "valid" = "wrong_domain_live";
    let expectedAmountMinor = 0;
    let currentRef = "";

    setBillingHttpTransport(async (url, init) => {
      if (url.endsWith("/transaction/initialize")) {
        const parsed = JSON.parse(init.body || "{}");
        currentRef = parsed.reference;
        expectedAmountMinor = parsed.amount;
        assert.equal(parsed.amount, 30000 * 100); // EP NGN price = ₦30,000 -> 3,000,000 kobo
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: {
              authorization_url: `https://checkout.paystack.com/${currentRef}`,
              access_code: "ac_ep_test",
              reference: currentRef,
            },
          }),
        };
      }
      if (url.includes("/transaction/verify/")) {
        if (scenario === "wrong_domain_live") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 101,
                domain: "live",
                reference: currentRef,
                status: "success",
                amount: expectedAmountMinor,
                currency: "NGN",
                metadata: { workspaceId: adminWs.id, releaseId: epRelease.id, purchaseType: "release_activation" },
              },
            }),
          };
        }
        if (scenario === "wrong_reference") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 102,
                domain: "test",
                reference: "ref_forged_other",
                status: "success",
                amount: expectedAmountMinor,
                currency: "NGN",
                metadata: { workspaceId: adminWs.id, releaseId: epRelease.id, purchaseType: "release_activation" },
              },
            }),
          };
        }
        if (scenario === "wrong_currency") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 103,
                domain: "test",
                reference: currentRef,
                status: "success",
                amount: expectedAmountMinor,
                currency: "USD",
                metadata: { workspaceId: adminWs.id, releaseId: epRelease.id, purchaseType: "release_activation" },
              },
            }),
          };
        }
        if (scenario === "underpaid") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 104,
                domain: "test",
                reference: currentRef,
                status: "success",
                amount: expectedAmountMinor - 10000,
                currency: "NGN",
                metadata: { workspaceId: adminWs.id, releaseId: epRelease.id, purchaseType: "release_activation" },
              },
            }),
          };
        }
        if (scenario === "abandoned") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 105,
                domain: "test",
                reference: currentRef,
                status: "abandoned",
                amount: expectedAmountMinor,
                currency: "NGN",
                gateway_response: "User abandoned checkout",
              },
            }),
          };
        }
        if (scenario === "pending") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 106,
                domain: "test",
                reference: currentRef,
                status: "ongoing",
                amount: expectedAmountMinor,
                currency: "NGN",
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
              id: 107,
              domain: "test",
              reference: currentRef,
              status: "success",
              amount: expectedAmountMinor,
              currency: "NGN",
              paid_at: "2026-12-20T12:00:00.000Z",
              metadata: { workspaceId: adminWs.id, releaseId: epRelease.id, purchaseType: "release_activation" },
            },
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const relInit = await apiFetch(
      `/api/workspaces/${adminWs.id}/releases/${epRelease.id}/activation/checkout`,
      {
        method: "POST",
        token: admin.token,
        body: { packageKey: "ep", currency: "NGN", provider: "paystack" },
      }
    );
    assert.equal(relInit.status, 201);

    // Invalid reference check
    const missingRefVerify = await apiFetch(
      `/api/workspaces/${adminWs.id}/releases/${epRelease.id}/activation/verify`,
      { method: "POST", token: admin.token, body: { reference: "ref_does_not_exist" } }
    );
    assert.equal(missingRefVerify.status, 404);

    for (const s of ["wrong_domain_live", "wrong_reference", "wrong_currency", "underpaid", "abandoned"] as const) {
      scenario = s;
      const failRes = await apiFetch(
        `/api/workspaces/${adminWs.id}/releases/${epRelease.id}/activation/verify`,
        { method: "POST", token: admin.token, body: { reference: relInit.json.reference } }
      );
      assert.equal(failRes.status, 402, `Expected 402 for scenario ${s}`);
      assert.equal(failRes.json.verified, false);
    }

    scenario = "pending";
    const pendingRes = await apiFetch(
      `/api/workspaces/${adminWs.id}/releases/${epRelease.id}/activation/verify`,
      { method: "POST", token: admin.token, body: { reference: relInit.json.reference } }
    );
    assert.equal(pendingRes.status, 202);
    assert.equal(pendingRes.json.outcome, "pending");

    // Verify valid Paystack test settlement activates the EP kit without altering membership tier (still Free!)
    scenario = "valid";
    const okRes = await apiFetch(
      `/api/workspaces/${adminWs.id}/releases/${epRelease.id}/activation/verify`,
      { method: "POST", token: admin.token, body: { reference: relInit.json.reference } }
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.json.verified, true);
    assert.equal(okRes.json.activation.status, "active");
    assert.equal(okRes.json.activation.packageKey, "ep");
    assert.equal(okRes.json.activation.paymentMode, "test");
    assert.equal(okRes.json.activation.isTestEntitlement, true);
    assert.equal(okRes.json.transaction.entitlementDisposition, "test_isolated");

    // Membership tier stays independent (free)
    const wsMemAfterRelease = await apiFetch(`/api/workspaces/${adminWs.id}/membership`, { token: admin.token });
    assert.equal(wsMemAfterRelease.json.entitlements.effectiveTier, "free");
  });

  it("4. Entitlement isolation: ordinary artists never receive live entitlements from test tx, and test entitlements stay disabled in live mode", async () => {
    process.env.PAYSTACK_TEST_MODE = "true";
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_isolation";

    const admin = await loginAdmin();
    const adminWs = await createAdminOwnedArtistWorkspace(admin.token, "Admin Test Isolation");
    const ordinaryArtist = await signupArtist("artist-isolated@keedohub.test", "Isolated Artist");
    const ordinaryRelease = await createRelease(ordinaryArtist.workspace.id, ordinaryArtist.token, "Single", "Protected Track");

    // 4a. Even if a test transaction record exists against an ordinary artist workspace and receives a Paystack test verify/webhook,
    // ordinary artist entitlements must NEVER activate!
    const forgedRef = "ref_test_ordinary_artist_audit";
    const ordinaryTx = db.createPaymentTransaction({
      reference: forgedRef,
      workspaceId: ordinaryArtist.workspace.id,
      userId: ordinaryArtist.user.id,
      purchaseType: "membership",
      planCode: "artist_pro",
      billingInterval: "monthly",
      provider: "paystack",
      amount: 20000,
      currency: "NGN",
      status: "pending",
      paymentMode: "test",
      isTestTransaction: true,
      entitlementDisposition: "pending",
    });

    setBillingHttpTransport(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        data: {
          id: 5501,
          domain: "test",
          reference: forgedRef,
          status: "success",
          amount: 20000 * 100,
          currency: "NGN",
          metadata: { workspaceId: ordinaryArtist.workspace.id, purchaseType: "membership" },
        },
      }),
    }));

    const ordinaryVerifyRes = await apiFetch(
      `/api/workspaces/${ordinaryArtist.workspace.id}/billing/verify`,
      {
        method: "POST",
        token: ordinaryArtist.token,
        body: { reference: forgedRef },
      }
    );
    assert.equal(ordinaryVerifyRes.status, 403);
    assert.equal(ordinaryVerifyRes.json.code, "TEST_ENTITLEMENT_WITHHELD");
    assert.equal(ordinaryVerifyRes.json.entitlementGranted, false);
    assert.equal(ordinaryVerifyRes.json.entitlements.effectiveTier, "free");
    assert.equal(db.getPaymentTransactionById(ordinaryTx.id)?.entitlementDisposition, "withheld");

    // Also confirm test webhook against ordinary artist release activation is withheld
    const ordinaryRelRef = "ref_test_ordinary_rel";
    db.createPaymentTransaction({
      reference: ordinaryRelRef,
      workspaceId: ordinaryArtist.workspace.id,
      userId: ordinaryArtist.user.id,
      purchaseType: "release_activation",
      releaseId: ordinaryRelease.id,
      activationPackageKey: "single",
      planCode: "artist_free",
      billingInterval: "monthly",
      provider: "paystack",
      amount: 15000,
      currency: "NGN",
      status: "pending",
      paymentMode: "test",
      isTestTransaction: true,
      entitlementDisposition: "pending",
    });
    const relWebhookBody = JSON.stringify({
      event: "charge.success",
      data: {
        id: 880101,
        domain: "test",
        reference: ordinaryRelRef,
        amount: 15000 * 100,
        currency: "NGN",
        metadata: { workspaceId: ordinaryArtist.workspace.id, releaseId: ordinaryRelease.id },
      },
    });
    const relSig = signPaystackPayload(relWebhookBody, "sk_test_isolation");
    await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: relWebhookBody,
      headers: { "x-paystack-signature": relSig },
    });
    const relAfter = db.getReleases(ordinaryArtist.workspace.id, { includeArchived: true }).find((r) => r.id === ordinaryRelease.id)!;
    const relAccess = evaluateReleaseCampaignAccess({ workspaceId: ordinaryArtist.workspace.id, release: relAfter });
    assert.equal(relAccess.unlocked, false);
    assert.equal(db.getPaymentTransactionByReference(ordinaryRelRef)?.entitlementDisposition, "withheld");

    // 4b. Activate test membership & release on designated admin workspace, then verify live-mode isolation!
    let adminRef = "";
    setBillingHttpTransport(async (url, init) => {
      if (url.endsWith("/transaction/initialize")) {
        const parsed = JSON.parse(init.body || "{}");
        adminRef = parsed.reference;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: { authorization_url: `https://checkout.paystack.com/${adminRef}`, reference: adminRef },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: {
            id: 7701,
            domain: "test",
            reference: adminRef,
            status: "success",
            amount: 20000 * 100,
            currency: "NGN",
            metadata: { workspaceId: adminWs.id, purchaseType: "membership" },
          },
        }),
      };
    });

    const adminInit = await apiFetch(`/api/workspaces/${adminWs.id}/billing/checkout`, {
      method: "POST",
      token: admin.token,
      body: { planCode: "artist_pro", billingInterval: "monthly", currency: "NGN", provider: "paystack" },
    });
    assert.equal(adminInit.status, 201);
    const adminVerify = await apiFetch(`/api/workspaces/${adminWs.id}/billing/verify`, {
      method: "POST",
      token: admin.token,
      body: { reference: adminInit.json.reference },
    });
    assert.equal(adminVerify.status, 200);
    assert.equal(adminVerify.json.entitlements.effectiveTier, "pro");
    assert.equal(adminVerify.json.subscription.isTestEntitlement, true);

    // Switch runtime to live mode -> test entitlement MUST NOT grant Pro in live runtime!
    const storedSub = db.getSubscriptionByWorkspace(adminWs.id)!;
    const liveEval = evaluateSubscriptionEntitlementState({
      workspaceId: adminWs.id,
      identityType: "artist",
      subscription: storedSub,
      env: { NODE_ENV: "production", PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_live_prod" },
    });
    assert.equal(liveEval.effectiveTier, "free");
    assert.equal(liveEval.hasPaidEntitlement, false);
    assert.equal(liveEval.isTestEntitlement, true);
  });

  it("5. Paystack webhooks enforce raw-body HMAC SHA-512, mode matching, idempotency, replay block & reversals, and admin overview leaks zero secrets", async () => {
    process.env.PAYSTACK_TEST_MODE = "true";
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_webhook_secret_key";
    process.env.PAYSTACK_TEST_WEBHOOK_SECRET = "whsec_test_dedicated_secret";

    const admin = await loginAdmin();
    const adminWs = await createAdminOwnedArtistWorkspace(admin.token, "Webhook Label");

    let activeRef = "";
    setBillingHttpTransport(async (_url, init) => {
      const parsed = JSON.parse(init.body || "{}");
      activeRef = parsed.reference;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          data: { authorization_url: `https://checkout.paystack.com/${activeRef}`, reference: activeRef },
        }),
      };
    });

    const initRes = await apiFetch(`/api/workspaces/${adminWs.id}/billing/checkout`, {
      method: "POST",
      token: admin.token,
      body: { planCode: "artist_pro", billingInterval: "monthly", currency: "NGN", provider: "paystack" },
    });
    assert.equal(initRes.status, 201);

    const successPayload = JSON.stringify({
      event: "charge.success",
      data: {
        id: 901234,
        domain: "test",
        reference: activeRef,
        amount: 20000 * 100,
        currency: "NGN",
        paid_at: "2026-12-21T10:00:00.000Z",
        customer: { customer_code: "CUS_test_wh_1" },
        metadata: { workspaceId: adminWs.id, purchaseType: "membership" },
      },
    });

    // 1. Invalid signature rejected (401)
    const invalidSigRes = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: successPayload,
      headers: { "x-paystack-signature": "0000invalid" },
    });
    assert.equal(invalidSigRes.status, 401);

    // 2. Domain mismatch ('live' webhook while server is in 'test' mode) rejected (400 WEBHOOK_MODE_MISMATCH)
    const liveDomainPayload = JSON.stringify({
      event: "charge.success",
      data: {
        id: 901235,
        domain: "live",
        reference: activeRef,
        amount: 20000 * 100,
        currency: "NGN",
      },
    });
    const liveDomainSig = signPaystackPayload(liveDomainPayload, "whsec_test_dedicated_secret");
    const mismatchRes = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: liveDomainPayload,
      headers: { "x-paystack-signature": liveDomainSig },
    });
    assert.equal(mismatchRes.status, 400);
    assert.equal(mismatchRes.json.code, "WEBHOOK_MODE_MISMATCH");

    // 3. Valid raw-body signature activates test-isolated subscription
    const validSig = signPaystackPayload(successPayload, "whsec_test_dedicated_secret");
    const okWebhookRes = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: successPayload,
      headers: { "x-paystack-signature": validSig },
    });
    assert.equal(okWebhookRes.status, 200);
    assert.equal(okWebhookRes.json.received, true);
    assert.equal(okWebhookRes.json.paymentMode, "test");

    const subAfterOk = db.getSubscriptionByWorkspace(adminWs.id)!;
    assert.equal(subAfterOk.status, "active");
    assert.equal(subAfterOk.tier, "pro");
    assert.equal(subAfterOk.paymentMode, "test");
    assert.equal(subAfterOk.isTestEntitlement, true);
    const periodEndFirst = subAfterOk.currentPeriodEnd;

    // 4. Duplicate event delivery returns idempotent duplicate: true and does not extend period
    const dupWebhookRes = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: successPayload,
      headers: { "x-paystack-signature": validSig },
    });
    assert.equal(dupWebhookRes.status, 200);
    assert.equal(dupWebhookRes.json.duplicate, true);
    assert.equal(db.getSubscriptionByWorkspace(adminWs.id)?.currentPeriodEnd, periodEndFirst);

    // 5. Charge reversal revokes entitlement cleanly
    const reversedPayload = JSON.stringify({
      event: "charge.reversed",
      data: {
        id: 901299,
        domain: "test",
        reference: activeRef,
      },
    });
    const revSig = signPaystackPayload(reversedPayload, "whsec_test_dedicated_secret");
    const revRes = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: reversedPayload,
      headers: { "x-paystack-signature": revSig },
    });
    assert.equal(revRes.status, 200);
    assert.equal(db.getSubscriptionByWorkspace(adminWs.id)?.status, "refunded");
    assert.equal(db.getSubscriptionByWorkspace(adminWs.id)?.tier, "free");
    assert.equal(db.getPaymentTransactionByReference(activeRef)?.entitlementDisposition, "revoked");

    // 6. Replay of a new charge.success eventId against the already-refunded tx MUST NOT reactivate it!
    const replayRefundedPayload = JSON.stringify({
      event: "charge.success",
      data: {
        id: 901300,
        domain: "test",
        reference: activeRef,
        amount: 20000 * 100,
        currency: "NGN",
      },
    });
    const replaySig = signPaystackPayload(replayRefundedPayload, "whsec_test_dedicated_secret");
    await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: replayRefundedPayload,
      headers: { "x-paystack-signature": replaySig },
    });
    assert.equal(db.getSubscriptionByWorkspace(adminWs.id)?.status, "refunded");

    // 7. Admin billing overview reports Test Mode status, transactions & webhook events WITHOUT leaking secret keys
    const adminOverview = await apiFetch("/api/admin/billing/overview", { token: admin.token });
    assert.equal(adminOverview.status, 200);
    assert.equal(adminOverview.json.paystackConfigSummary.mode, "test");
    assert.equal(adminOverview.json.paystackConfigSummary.isTestMode, true);
    assert.equal(adminOverview.json.paystackConfigSummary.webhookUrlPath, "/api/webhooks/paystack");
    assert.ok(!adminOverview.rawText.includes("sk_test_webhook_secret_key"));
    assert.ok(!adminOverview.rawText.includes("whsec_test_dedicated_secret"));
  });
});
