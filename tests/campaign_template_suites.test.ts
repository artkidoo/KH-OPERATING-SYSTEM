import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-suites-test-"));
const tempDbPath = path.join(tempDir, "test_suites_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.KEEDOHUB_COVER_DIR = path.join(tempDir, "covers");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "founder-suites@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongFounderPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let server: http.Server;
let baseUrl = "";
let adminToken = "";
let artistToken = "";
let workspaceId = "";
let releaseId = "";

async function apiFetch(route: string, options: { method?: string; token?: string; body?: any } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

describe("Campaign Template Suites (Editorial Launch + Streaming Velocity)", () => {
  before(async () => {
    const dbMod = await import("../server/db");
    const { createApiApp } = await import("../server/app");
    await dbMod.db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const signupRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist-suites@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Kai Wave",
        identityType: "artist",
        workspaceName: "Kai Wave Studio",
      },
    });
    assert.equal(signupRes.status, 201);
    artistToken = signupRes.json.token;
    workspaceId = signupRes.json.workspaces[0].id;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const relRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Midnight Signal",
        artistName: "Kai Wave",
        releaseType: "Single",
        releaseDate: "2027-08-15",
        genre: "Afro-Alté",
        songStory: "Recorded live after midnight with analog tape echo.",
        lyrics: {
          fullText: "Turn the bass up till the city wakes\nRiding through the static till the dawn breaks",
        },
        coverUrl: "https://cdn.example.test/midnight-signal-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201, `Release create failed: ${JSON.stringify(relRes.json)}`);
    releaseId = relRes.json.release.id;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("registers all four distinct suites with zero key collisions and standard 1:1 / 4:5 / 9:16 variants", async () => {
    const mod = await import("../server/domain/campaignTemplates");
    assert.equal(mod.CAMPAIGN_TEMPLATE_SUITES.length, 4);
    assert.equal(mod.CAMPAIGN_TEMPLATE_SUITES[0].id, "classic_rollout");
    assert.equal(mod.VECTOR_BLUEPRINT_TEMPLATES.length, 22);
    assert.equal(mod.CAMPAIGN_TEMPLATES.length, 21);
    assert.equal(mod.STREAMING_VELOCITY_TEMPLATES.length, 18);
    assert.equal(mod.UNDERGROUND_ZINE_TEMPLATES.length, 14);
    assert.equal(mod.normalizeCampaignTemplateSuiteId(undefined), "classic_rollout");

    const seenKeys = new Set(mod.CAMPAIGN_TEMPLATES.map((t) => t.key));
    for (const tpl of [
      ...mod.VECTOR_BLUEPRINT_TEMPLATES,
      ...mod.STREAMING_VELOCITY_TEMPLATES,
      ...mod.UNDERGROUND_ZINE_TEMPLATES,
    ]) {
      assert.equal(seenKeys.has(tpl.key), false, `Key collision: ${tpl.key}`);
      seenKeys.add(tpl.key);
      const ratios = new Set(tpl.platformVariants.map((v) => v.aspectRatio));
      assert.equal(ratios.has("1:1"), true, `${tpl.key} missing 1:1`);
      assert.equal(ratios.has("4:5"), true, `${tpl.key} missing 4:5`);
      assert.equal(ratios.has("9:16"), true, `${tpl.key} missing 9:16`);
      assert.equal(mod.getCampaignTemplateByKey(tpl.key)?.id, tpl.id);
    }
    assert.equal(mod.getCampaignTemplateSuiteMeta("vector_blueprint").version, "6.0.0");
    assert.equal(mod.getCampaignTemplateSuiteMeta("underground_zine").version, "5.0.0");
    assert.equal(mod.getCampaignTemplateSuiteMeta("streaming_velocity").version, "4.0.0");
    assert.equal(mod.getCampaignTemplateSuiteMeta("classic_rollout").version, "3.1.0");
  });

  it("exposes all four template suites in Admin campaigns summary, defaults to classic_rollout, passes 22/22 QC on legacy vector_blueprint, and switches cleanly without leaking stale approvals", async () => {
    const listRes = await apiFetch("/api/admin/production/campaigns", { token: adminToken });
    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listRes.json.summary?.templateSuites));
    assert.equal(listRes.json.summary.templateSuites.length, 4);
    assert.equal(listRes.json.summary.templateSuites[0].id, "classic_rollout");

    // Default assemble (no templateSuiteId passed) must pick Editorial Launch Suite
    const defaultAsm = await apiFetch(
      `/api/admin/production/releases/${releaseId}/assemble-campaign`,
      {
        method: "POST",
        token: adminToken,
        body: { runAiCopyEnrichment: false },
      }
    );
    assert.equal(defaultAsm.status, 200);
    assert.equal(defaultAsm.json.campaignPackage.templateSuiteId, "classic_rollout");
    assert.equal(defaultAsm.json.campaignPackage.templateLibraryVersion, "3.1.0");
    assert.equal(defaultAsm.json.campaignPackage.deliverables.length, 23);

    // Explicit legacy Vector Blueprint assemble must STILL work and pass 22/22 deterministic QC
    const legacyVbAsm = await apiFetch(
      `/api/admin/production/releases/${releaseId}/assemble-campaign`,
      {
        method: "POST",
        token: adminToken,
        body: { templateSuiteId: "vector_blueprint", runAiCopyEnrichment: false },
      }
    );
    assert.equal(legacyVbAsm.status, 200);
    assert.equal(legacyVbAsm.json.campaignPackage.templateSuiteId, "vector_blueprint");
    assert.equal(legacyVbAsm.json.campaignPackage.templateLibraryVersion, "6.0.0");
    assert.equal(legacyVbAsm.json.campaignPackage.deliverables.length, 22);
    assert.equal(
      legacyVbAsm.json.campaignPackage.qcSummary.qcPassedCount,
      22,
      "All 22 vector_blueprint deliverables (including 5 motion storyboards) must pass deterministic QC"
    );

    const classicAsm = await apiFetch(
      `/api/admin/production/releases/${releaseId}/assemble-campaign`,
      {
        method: "POST",
        token: adminToken,
        body: { templateSuiteId: "classic_rollout", runAiCopyEnrichment: false },
      }
    );
    assert.equal(classicAsm.status, 200);
    assert.equal(classicAsm.json.campaignPackage.templateSuiteId, "classic_rollout");
    assert.equal(classicAsm.json.campaignPackage.templateLibraryVersion, "3.1.0");
    assert.equal(classicAsm.json.campaignPackage.deliverables.length, 23);

    const approveClassic = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/approve-all`,
      { method: "POST", token: adminToken, body: { resolveAdjustments: false } }
    );
    assert.equal(approveClassic.status, 200);
    assert.equal(approveClassic.json.campaignPackage.qcSummary.approvedCount, 23);

    const svAsm = await apiFetch(
      `/api/admin/production/releases/${releaseId}/assemble-campaign`,
      {
        method: "POST",
        token: adminToken,
        body: { templateSuiteId: "streaming_velocity", runAiCopyEnrichment: false },
      }
    );
    assert.equal(svAsm.status, 200);
    assert.equal(svAsm.json.reused, false);
    const svPkg = svAsm.json.campaignPackage;
    assert.equal(svPkg.templateSuiteId, "streaming_velocity");
    assert.equal(svPkg.templateSuiteName, "Streaming Velocity Suite");
    assert.equal(svPkg.templateLibraryVersion, "4.0.0");
    assert.equal(svPkg.deliverables.length, 20);
    assert.equal(svPkg.status, "pending_founder_review");
    assert.equal(svPkg.qcSummary.approvedCount, 0, "Stale classic approvals must NOT leak into Streaming Velocity");

    const kitRes = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/campaign-kit`,
      { token: artistToken }
    );
    assert.equal(kitRes.status, 200);
    assert.equal(kitRes.json.needsVisualUpgrade, false);
    assert.equal(kitRes.json.templateLibraryVersion, "4.0.0");
    assert.equal(kitRes.json.campaignPackage.templateSuiteId, "streaming_velocity");

    const uzAsm = await apiFetch(
      `/api/admin/production/releases/${releaseId}/assemble-campaign`,
      {
        method: "POST",
        token: adminToken,
        body: { templateSuiteId: "underground_zine", runAiCopyEnrichment: false },
      }
    );
    assert.equal(uzAsm.status, 200);
    assert.equal(uzAsm.json.reused, false);
    assert.equal(uzAsm.json.campaignPackage.templateSuiteId, "underground_zine");
    assert.equal(uzAsm.json.campaignPackage.templateLibraryVersion, "5.0.0");
    assert.equal(uzAsm.json.campaignPackage.deliverables.length, 14);
    assert.equal(uzAsm.json.campaignPackage.qcSummary.approvedCount, 0);
  });
});
