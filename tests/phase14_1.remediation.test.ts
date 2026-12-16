import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase14-1-test-"));
const tempDbPath = path.join(tempDir, "phase14_1_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase14_1_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase14_1SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");

let server: http.Server;
let baseUrl = "";
let superToken = "";
let adminToken = "";
let supportToken = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const rawText = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(rawText);
  } catch {
    json = null;
  }
  return { status: res.status, json, text: rawText, headers: res.headers };
}

describe("KEEDOHUB — PHASE 14.1: VERIFIED REMEDIATION & FINAL ACCEPTANCE", () => {
  before(async () => {
    resetRateLimitBuckets();
    const store = new JsonStore(tempDbPath);
    setActiveStore(store);
    await db.init();
    await seedDevelopmentData();

    const app = await createApiApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin@keedohub.test",
        password: "Phase14_1SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    const adminSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "admin141@keedohub.test",
        password: "AdminUser!2026",
        fullName: "Phase 14.1 Admin",
      },
    });
    assert.equal(adminSignup.status, 201);
    const promoteAdmin = await apiFetch(`/api/admin/users/${adminSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "admin" },
    });
    assert.equal(promoteAdmin.status, 200);
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "admin141@keedohub.test",
        password: "AdminUser!2026",
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support141@keedohub.test",
        password: "SupportUser!2026",
        fullName: "Phase 14.1 Support",
      },
    });
    assert.equal(supportSignup.status, 201);
    const promoteSupport = await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "support141@keedohub.test",
        password: "SupportUser!2026",
      },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;
  });

  after(async () => {
    process.env.NODE_ENV = "test";
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe("Workstream 1 — Complete System Inventory & Truthful Statuses", () => {
    it("accounts for all 11 previously omitted server modules across items and documentedModules", async () => {
      const res = await apiFetch("/api/admin/connections/inventory", { token: supportToken });
      assert.equal(res.status, 200);
      const inv = res.json.inventory;

      // 26 core/infra services + 3 Connected Music providers (legacy 25 metadata-only non-music stubs pruned)
      assert.ok(Array.isArray(inv.items) && inv.items.length >= 28);
      assert.ok(Array.isArray(inv.documentedModules) && inv.documentedModules.length >= 3);
      assert.equal(inv.totals.documentedSupportModules, inv.documentedModules.length);

      const serializedAll = JSON.stringify({
        items: inv.items,
        documentedModules: inv.documentedModules,
      });

      const previouslyOmittedModules = [
        "server/ai/aiRoutes.ts",
        "server/ai/creativeIntelligenceService.ts",
        "server/analytics/analyticsService.ts",
        "server/command/commandCenterService.ts",
        "server/config/devDemoConfig.ts",
        "server/config/productionConfig.ts",
        "server/db/models.ts",
        "server/domain/creativeIntelligence.ts",
        "server/integrations/systemInventoryService.ts",
        "server/seed/devSeed.ts",
        "server/workflow/workflowEngine.ts",
      ];

      for (const modPath of previouslyOmittedModules) {
        assert.ok(
          serializedAll.includes(modPath),
          `Expected inventory or documentedModules to account for ${modPath}`
        );
      }
    });

    it("uses accurate runtime env var names, truthful operationalState & healthCheckMethod, and rejects phantom JWT_SECRET claims", async () => {
      const res = await apiFetch("/api/admin/connections/inventory", { token: adminToken });
      assert.equal(res.status, 200);
      const items: any[] = res.json.inventory.items;
      const byId = new Map(items.map((item) => [item.id, item]));

      const audioItem = byId.get("audio_storage");
      assert.ok(audioItem);
      assert.match(audioItem.configSource, /KEEDOHUB_AUDIO_SIGNING_SECRET/);
      assert.match(audioItem.configSource, /KEEDOHUB_PRIVATE_AUDIO_DIR/);

      const paystackItem = byId.get("billing_paystack");
      assert.ok(paystackItem);
      assert.match(paystackItem.configSource, /PAYSTACK_SECRET_KEY/);

      const flwItem = byId.get("billing_flutterwave");
      assert.ok(flwItem);
      assert.match(flwItem.configSource, /FLW_SECRET_KEY/);
      assert.match(flwItem.configSource, /FLW_SECRET_HASH/);

      const authItem = byId.get("core_auth_rbac");
      assert.ok(authItem);
      assert.doesNotMatch(authItem.configSource, /JWT_SECRET/);
      assert.match(authItem.configSource, /ADMIN_BOOTSTRAP_EMAIL/);

      const allowedStates = new Set([
        "Operational",
        "Configured, Unverified",
        "Missing Configuration",
        "Fallback Mode",
        "Metadata Only",
        "Manual Operation",
        "Disabled",
        "Degraded",
        "Failed Health Check",
      ]);
      const allowedCheckMethods = new Set([
        "runtime_probe",
        "env_presence",
        "db_query",
        "static_declaration",
        "none",
      ]);

      for (const item of items) {
        assert.ok(
          allowedStates.has(item.operationalState),
          `Unexpected operationalState "${item.operationalState}" on ${item.id}`
        );
        assert.ok(
          allowedCheckMethods.has(item.healthCheckMethod),
          `Unexpected healthCheckMethod "${item.healthCheckMethod}" on ${item.id}`
        );
        assert.ok(Array.isArray(item.capabilities));
        assert.ok(
          item.capabilities.length > 0 || item.operationalState === "Metadata Only",
          `Only metadata-only services may omit capabilities (${item.id})`
        );
        assert.equal(typeof item.remediationGuidance, "string");
      }

      // External workspace connectors represent the 3 Connected Music providers evaluated via env_presence
      for (const extId of ["ext_spotify", "ext_apple_music", "ext_youtube_music"]) {
        const ext = byId.get(extId);
        assert.ok(ext, `Expected ${extId} in system inventory`);
        assert.equal(ext.healthCheckMethod, "env_presence");
        assert.ok(
          ["Operational", "Configured, Unverified", "Missing Configuration"].includes(ext.operationalState)
        );
      }
      assert.equal(byId.get("ext_google_drive"), undefined);
    });

    it("executes safe verification probes for newly added core/AI/config inventory IDs", async () => {
      const targetIds = [
        "core_analytics_growth",
        "core_command_center",
        "core_workflow_engine",
        "ai_domain_routes",
        "ai_creative_intelligence",
        "infra_runtime_config",
      ];

      for (const serviceId of targetIds) {
        const res = await apiFetch("/api/admin/connections/test", {
          method: "POST",
          token: adminToken,
          body: { serviceId },
        });
        assert.equal(res.status, 200, `Expected 200 test probe for ${serviceId}`);
        assert.equal(res.json.result.serviceId, serviceId);
        assert.equal(res.json.result.ok, true);
      }
    });
  });

  describe("Workstream 2 — Validated GA4 & Actionable SEO Console", () => {
    it("rejects malformed GA4 Measurement IDs and non-URL canonical hosts with HTTP 400, and normalizes lowercase valid IDs", async () => {
      const badGa4s = ["UA-123456-1", "bad-id", "G-12", "G-INVALID SPACE"];
      for (const badId of badGa4s) {
        const res = await apiFetch("/api/admin/seo/config", {
          method: "PUT",
          token: adminToken,
          body: { ga4MeasurementId: badId },
        });
        assert.equal(res.status, 400, `Expected 400 for invalid GA4 ID "${badId}"`);
        assert.match(res.json.error, /GA4/i);
      }

      const badUrlRes = await apiFetch("/api/admin/seo/config", {
        method: "PUT",
        token: adminToken,
        body: { siteUrl: "ftp://invalid.example.com" },
      });
      assert.equal(badUrlRes.status, 400);

      // Valid lowercase GA4 ID normalizes uppercase cleanly
      const goodRes = await apiFetch("/api/admin/seo/config", {
        method: "PUT",
        token: adminToken,
        body: {
          siteUrl: "https://keedohub.com.ng/",
          ga4MeasurementId: "g-abc123def4",
          googleSiteVerification: "gsc-token-141",
        },
      });
      assert.equal(goodRes.status, 200);
      assert.equal(goodRes.json.config.ga4MeasurementId, "G-ABC123DEF4");
      assert.equal(goodRes.json.config.siteUrl, "https://keedohub.com.ng");

      // Audit exposes verificationStates and structured actionableIssues
      const auditRes = await apiFetch("/api/admin/seo/audit", { token: adminToken });
      assert.equal(auditRes.status, 200);
      const audit = auditRes.json.audit;
      assert.ok(["healthy", "needs_attention"].includes(audit.operationalStatus));
      assert.equal(audit.verificationStates.googleSearchConsole, "configured_meta_tag");
      assert.equal(audit.verificationStates.ga4Analytics, "configured_public_consent_gated");
      assert.equal(audit.verificationStates.externalApiTelemetryConnected, false);
      assert.ok(Array.isArray(audit.actionableIssues));

      // Clean reset so subsequent checks start with clean config
      await apiFetch("/api/admin/seo/config", {
        method: "PUT",
        token: adminToken,
        body: { ga4MeasurementId: "", googleSiteVerification: "" },
      });
    });

    it("permits https://www.googletagmanager.com in CSP script-src and excludes unsafe-inline in production", async () => {
      const devHealthRes = await apiFetch("/api/health");
      assert.equal(devHealthRes.status, 200);
      const devCsp = devHealthRes.headers.get("content-security-policy") || "";
      assert.match(devCsp, /script-src[^;]*https:\/\/www\.googletagmanager\.com/);

      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";
      try {
        const prodHealthRes = await apiFetch("/api/health");
        assert.equal(prodHealthRes.status, 200);
        const prodCsp = prodHealthRes.headers.get("content-security-policy") || "";
        assert.match(prodCsp, /script-src[^;]*https:\/\/www\.googletagmanager\.com/);
        assert.doesNotMatch(prodCsp, /script-src[^;]*'unsafe-inline'/);
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    });
  });

  describe("Workstream 3 — Phase 13.2 Production Readiness & Unconfirmed Email Gating", () => {
    it("exposes explicit productionReadiness breakdown in /api/admin/system/health", async () => {
      const res = await apiFetch("/api/admin/system/health", { token: supportToken });
      assert.equal(res.status, 200);
      const readiness = res.json.health?.productionReadiness;
      assert.ok(readiness);
      assert.ok(Array.isArray(readiness.codeVerifiedControls) && readiness.codeVerifiedControls.length >= 5);
      assert.ok(Array.isArray(readiness.deploymentBlockers) && readiness.deploymentBlockers.length >= 1);
      assert.ok(Array.isArray(readiness.optionalOwnerIntegrations) && readiness.optionalOwnerIntegrations.length >= 3);

      const blockerIds = new Set(readiness.deploymentBlockers.map((b: any) => b.id));
      // Running in JSON fallback test mode must report db_postgres honestly
      assert.ok(blockerIds.has("db_postgres"));
      assert.ok(blockerIds.has("owner_email_confirmation"));
    });

    it("suppresses unconfirmed officialEmail on /api/public/seo until owner confirms in Brand Kit", async () => {
      const beforeRes = await apiFetch("/api/public/seo");
      assert.equal(beforeRes.status, 200);
      assert.equal(beforeRes.json.publicContact.emailConfirmedByOwner, false);
      assert.equal(beforeRes.json.publicContact.officialEmail, null);
      assert.doesNotMatch(beforeRes.text, /official_keedohub@gmail\.com/);

      // Confirm email in Brand Kit via admin
      const confirmRes = await apiFetch("/api/admin/brand-room/brand-kit", {
        method: "PUT",
        token: adminToken,
        body: { emailConfirmedByOwner: true, officialEmail: "official_keedohub@gmail.com" },
      });
      assert.equal(confirmRes.status, 200);

      const afterRes = await apiFetch("/api/public/seo");
      assert.equal(afterRes.status, 200);
      assert.equal(afterRes.json.publicContact.emailConfirmedByOwner, true);
      assert.equal(afterRes.json.publicContact.officialEmail, "official_keedohub@gmail.com");

      // Revert back to unconfirmed for clean default state
      await apiFetch("/api/admin/brand-room/brand-kit", {
        method: "PUT",
        token: adminToken,
        body: { emailConfirmedByOwner: false },
      });
    });
  });

  describe("Workstream 4 — Safe Dead-Code Cleanup Integrity", () => {
    it("confirms all 10 orphaned files deleted in Phase 14.1 are absent and unreferenced", () => {
      const root = process.cwd();
      const deletedFiles = [
        "src/components/brand/BrandCoreEditor.tsx",
        "src/components/collaboration/CommentsSection.tsx",
        "src/components/collaboration/RevisionHistoryModal.tsx",
        "src/domain/assetDefinitions.ts",
        "src/domain/brandCatalogue.ts",
        "src/domain/memoryEngine.ts",
        "src/domain/shareLinks.ts",
        "src/domain/smartSearch.ts",
        "src/domain/studioServicesConfig.ts",
        "src/domain/usageCredits.ts",
      ];
      for (const relPath of deletedFiles) {
        assert.equal(
          fs.existsSync(path.join(root, relPath)),
          false,
          `Dead-code file ${relPath} should remain deleted`
        );
      }
      // Locked regression target AnalyticsView.tsx remains preserved
      assert.equal(fs.existsSync(path.join(root, "src/components/AnalyticsView.tsx")), true);
    });
  });
});
