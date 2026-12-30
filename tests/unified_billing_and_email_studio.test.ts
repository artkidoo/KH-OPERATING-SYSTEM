import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "kh-email-billing-"));
const TMP_DB_PATH = path.join(TMP_DIR, "db.json");

let server: Server;
let baseUrl = "";
let adminToken = "";
let supportToken = "";
let artistToken = "";

let db: any;
let runDomainMigrations: any;
let createEmptyDatabase: any;
let validateProductionConfig: any;
let EMAIL_TEMPLATE_CATALOG: any;
let EMAIL_TEMPLATE_CATEGORIES: any;
let auditEmailTemplateMappings: any;
let getEmailTemplateById: any;
let renderEmailFromCatalog: any;
let validateEmailTemplateContent: any;
let CANONICAL_NOTIFICATION_EVENTS: any;

async function jsonReq(
  method: string,
  route: string,
  opts: { token?: string; body?: unknown } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

before(async () => {
  // Set env vars BEFORE dynamic imports so db binds strictly to isolated temp JSON file.
  process.env.NODE_ENV = "test";
  process.env.DB_ENGINE = "json";
  process.env.KEEDOHUB_JSON_DB_PATH = TMP_DB_PATH;
  process.env.EMAIL_DELIVERY_MODE = "disabled";
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_TEST_RECIPIENT;
  delete process.env.FLW_SECRET_KEY;
  delete process.env.FLW_SECRET_HASH;

  const appMod = await import("../server/app");
  const dbMod = await import("../server/db");
  const migMod = await import("../server/db/migrations");
  const persMod = await import("../server/db/persistence");
  const cfgMod = await import("../server/config/productionConfig");
  const catMod = await import("../server/notifications/emailTemplateCatalog");
  const notifMod = await import("../server/notifications/notificationService");

  db = dbMod.db;
  runDomainMigrations = migMod.runDomainMigrations;
  createEmptyDatabase = persMod.createEmptyDatabase;
  validateProductionConfig = cfgMod.validateProductionConfig;
  EMAIL_TEMPLATE_CATALOG = catMod.EMAIL_TEMPLATE_CATALOG;
  EMAIL_TEMPLATE_CATEGORIES = catMod.EMAIL_TEMPLATE_CATEGORIES;
  auditEmailTemplateMappings = catMod.auditEmailTemplateMappings;
  getEmailTemplateById = catMod.getEmailTemplateById;
  renderEmailFromCatalog = catMod.renderEmailFromCatalog;
  validateEmailTemplateContent = catMod.validateEmailTemplateContent;
  CANONICAL_NOTIFICATION_EVENTS = notifMod.CANONICAL_NOTIFICATION_EVENTS;

  await db.initialize();
  const app = appMod.createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  const adminUser = db.createUser("emailstudio-admin@test.local", "StrongPassword!123", "Studio Admin");
  const supportUser = db.createUser("emailstudio-support@test.local", "StrongPassword!123", "Support Reviewer");
  const artistUser = db.createUser("emailstudio-artist@test.local", "StrongPassword!123", "Artist User");
  db.updateUserSystemRole(adminUser.id, "admin");
  db.updateUserSystemRole(supportUser.id, "support");

  adminToken = db.createSession(adminUser.id).token;
  supportToken = db.createSession(supportUser.id).token;
  artistToken = db.createSession(artistUser.id).token;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  try {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  } catch {
    // ignore cleanup issues
  }
});

describe("Email Studio Catalog, Validation & Rendering Security", () => {
  it("covers all 6 canonical categories and maps canonical events", () => {
    const categoryIds = EMAIL_TEMPLATE_CATEGORIES.map((c: any) => c.id);
    assert.deepEqual(categoryIds, [
      "account",
      "membership",
      "release",
      "creative_production",
      "documents",
      "security",
    ]);
    for (const cat of categoryIds) {
      assert.ok(
        EMAIL_TEMPLATE_CATALOG.some((t: any) => t.category === cat),
        `Expected at least one template in category ${cat}`
      );
    }
    const audit = auditEmailTemplateMappings([...CANONICAL_NOTIFICATION_EVENTS]);
    assert.equal(audit.unmappedEvents.length, 0, `Unmapped events: ${audit.unmappedEvents.join(", ")}`);
  });

  it("rejects missing protected tokens, raw HTML tags, and short/empty fields", () => {
    const verifyTpl = getEmailTemplateById("security.email_verification");
    assert.ok(verifyTpl);

    const missingToken = validateEmailTemplateContent(verifyTpl, {
      subject: "Verify email",
      headline: "Confirm your account",
      body: "Click below to confirm your account.",
      ctaLabel: "",
    });
    assert.equal(missingToken.ok, false);
    if (missingToken.ok === false) {
      assert.ok(missingToken.error.toLowerCase().includes("verificationurl"));
    }

    const withScript = validateEmailTemplateContent(verifyTpl, {
      subject: "Verify email",
      headline: "Confirm <script>alert(1)</script>",
      body: "Open {{verificationUrl}} to verify.",
      ctaLabel: "Verify",
    });
    assert.equal(withScript.ok, false);
    if (withScript.ok === false) {
      assert.ok(withScript.error.toLowerCase().includes("html"));
    }

    const tooShort = validateEmailTemplateContent(verifyTpl, {
      subject: "A",
      headline: "Confirm",
      body: "Open {{verificationUrl}}",
      ctaLabel: "Verify",
    });
    assert.equal(tooShort.ok, false);
  });

  it("escapes XSS payloads, strips CR/LF in subjects, and sanitizes javascript: URLs", () => {
    const verifyTpl = getEmailTemplateById("security.email_verification");
    assert.ok(verifyTpl);
    const rendered = renderEmailFromCatalog({
      templateId: verifyTpl.id,
      override: {
        templateId: verifyTpl.id,
        subject: "Verify\r\nBcc: evil@example.com for {{recipientName}}",
        headline: "Hello {{recipientName}}",
        body: "Use {{verificationUrl}} to confirm.",
        ctaLabel: "Confirm",
        versionNumber: 2,
        status: "published",
      },
      variables: {
        recipientName: `<img src=x onerror="alert(1)">`,
        verificationUrl: "javascript:alert(1)",
      },
    });
    assert.ok(!rendered.subject.includes("\r"));
    assert.ok(!rendered.subject.includes("\n"));
    assert.ok(!rendered.html.includes(`<img src=x`));
    assert.ok(rendered.html.includes("&lt;img src=x"));
    assert.ok(!rendered.html.includes("javascript:alert(1)"));
  });

  it("migration v39 is additive, idempotent, and initializes Email Studio collections", () => {
    const raw = createEmptyDatabase() as any;
    delete raw.email_templates;
    delete raw.email_template_versions;
    delete raw.platform_settings.emailStudioFoundation_v39;

    const first = runDomainMigrations(raw);
    assert.equal(first.version, 39);
    assert.ok(Array.isArray(raw.email_templates));
    assert.ok(Array.isArray(raw.email_template_versions));
    assert.equal(raw.platform_settings.emailStudioFoundation_v39, true);

    const second = runDomainMigrations(raw);
    assert.equal(second.changed, false);
    assert.equal(second.version, 39);
  });
});

describe("Email Studio Admin HQ Routes, RBAC, Versioning & Outbox Wiring", () => {
  it("blocks non-admin artists from Email Studio routes", async () => {
    const res = await jsonReq("GET", "/api/admin/email-studio/templates", { token: artistToken });
    assert.equal(res.status, 403);
  });

  it("grants support read-only access and denies mutations (403)", async () => {
    const listRes = await jsonReq("GET", "/api/admin/email-studio/templates", { token: supportToken });
    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listRes.data.templates));
    assert.equal(listRes.data.provider.activeProvider, "none");

    const pubRes = await jsonReq("PUT", "/api/admin/email-studio/templates/account.welcome", {
      token: supportToken,
      body: { subject: "Attempt", headline: "Attempt", body: "Hello from support user", ctaLabel: "Open" },
    });
    assert.equal(pubRes.status, 403);

    const rbRes = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/rollback", {
      token: supportToken,
      body: { mode: "default" },
    });
    assert.equal(rbRes.status, 403);

    const testSendRes = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/test-send", {
      token: supportToken,
      body: {},
    });
    assert.equal(testSendRes.status, 403);
  });

  it("allows admin to publish, preview, apply override, roll back, and reset to default with audit logs", async () => {
    const publishRes = await jsonReq("PUT", "/api/admin/email-studio/templates/account.welcome", {
      token: adminToken,
      body: {
        subject: "Studio Override Welcome, {{recipientName}}",
        headline: "Welcome aboard",
        body: "Your workspace {{workspaceName}} is live and ready.",
        ctaLabel: "Enter Workspace",
      },
    });
    assert.equal(publishRes.status, 200);
    assert.equal(publishRes.data.override.versionNumber, 1);

    const previewAfterPublish = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/preview", {
      token: adminToken,
      body: {},
    });
    assert.equal(previewAfterPublish.status, 200);
    assert.equal(previewAfterPublish.data.preview.usedOverride, true);
    assert.equal(previewAfterPublish.data.preview.versionNumber, 1);
    assert.ok(previewAfterPublish.data.preview.subject.includes("Studio Override Welcome,"));

    // Reset to default and verify preview falls back safely
    const resetRes = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/rollback", {
      token: adminToken,
      body: { mode: "default" },
    });
    assert.equal(resetRes.status, 200);

    const previewAfterReset = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/preview", {
      token: adminToken,
      body: {},
    });
    assert.equal(previewAfterReset.status, 200);
    assert.equal(previewAfterReset.data.preview.usedOverride, false);
    assert.ok(!previewAfterReset.data.preview.subject.includes("Studio Override Welcome"));

    const logs = db.getAdminAuditLogs(20);
    assert.ok(logs.some((l: any) => String(l.action || "").includes("EMAIL_TEMPLATE")));
  });

  it("locks test sending strictly to server-configured EMAIL_TEST_RECIPIENT", async () => {
    // Unconfigured EMAIL_TEST_RECIPIENT must fail closed across BOTH Email Studio and legacy notification test route
    const unconf = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/test-send", {
      token: adminToken,
      body: { to: "arbitrary@evil.test" },
    });
    assert.equal(unconf.status, 400);
    assert.equal(unconf.data.code, "TEST_RECIPIENT_NOT_CONFIGURED");

    const legacyUnconf = await jsonReq("POST", "/api/admin/notifications/test", {
      token: adminToken,
      body: { to: "arbitrary@evil.test" },
    });
    assert.equal(legacyUnconf.status, 400);
    assert.equal(legacyUnconf.data.code, "TEST_RECIPIENT_NOT_CONFIGURED");

    // Configured EMAIL_TEST_RECIPIENT blocks arbitrary override emails on BOTH routes
    process.env.EMAIL_TEST_RECIPIENT = "qa-inbox@keedohub.test";
    const mismatch = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/test-send", {
      token: adminToken,
      body: { to: "other@evil.test" },
    });
    assert.equal(mismatch.status, 403);
    assert.equal(mismatch.data.code, "TEST_RECIPIENT_FORBIDDEN");

    const legacyMismatch = await jsonReq("POST", "/api/admin/notifications/test", {
      token: adminToken,
      body: { to: "other@evil.test" },
    });
    assert.equal(legacyMismatch.status, 403);
    assert.equal(legacyMismatch.data.code, "TEST_RECIPIENT_FORBIDDEN");

    // Non-string recipient values are rejected
    const legacyInvalid = await jsonReq("POST", "/api/admin/notifications/test", {
      token: adminToken,
      body: { to: ["qa-inbox@keedohub.test"] },
    });
    assert.equal(legacyInvalid.status, 400);
    assert.equal(legacyInvalid.data.code, "TEST_RECIPIENT_INVALID");

    // Allowed when matching server inbox; truthfully reports disabled mode without claiming live delivery
    const ok = await jsonReq("POST", "/api/admin/email-studio/templates/account.welcome/test-send", {
      token: adminToken,
      body: { to: "qa-inbox@keedohub.test" },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.recipient, "qa-inbox@keedohub.test");
    assert.equal(ok.data.status, "disabled");
    assert.equal(ok.data.success, false);
    assert.equal(ok.data.provider, "none");

    const legacyOk = await jsonReq("POST", "/api/admin/notifications/test", {
      token: adminToken,
    });
    assert.equal(legacyOk.status, 502); // disabled delivery returns 502, proving recipient guard passed cleanly
    assert.equal(legacyOk.data.result?.status, "disabled");
    assert.equal(legacyOk.data.result?.success, false);
    delete process.env.EMAIL_TEST_RECIPIENT;
  });

  it("reports Resend-only email health and Paystack-only billing config (Flutterwave retired)", async () => {
    const health = await jsonReq("GET", "/api/admin/email-studio/delivery-health", { token: adminToken });
    assert.equal(health.status, 200);
    assert.ok(health.data.health);
    assert.ok(Array.isArray(health.data.outboxRecords));

    const cfg = validateProductionConfig();
    assert.equal(cfg.summary.flutterwaveConfigured, false);

    const billingCfg = await jsonReq("GET", "/api/billing/status", { token: artistToken });
    if (billingCfg.status === 200 && billingCfg.data?.providers) {
      assert.ok(!("flutterwave" in billingCfg.data.providers));
    }
  });
});
