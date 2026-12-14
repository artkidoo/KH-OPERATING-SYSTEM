import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase23-test-"));
const tempDbPath = path.join(tempDir, "test_phase23_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p23@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "800";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let classifyExecutionRoute: typeof import("../server/ai/productionOrchestrator").classifyExecutionRoute;
let evaluateWorkspaceUniquenessQc: typeof import("../server/ai/productionOrchestrator").evaluateWorkspaceUniquenessQc;
let defaultBusinessDocumentTemplates: typeof import("../src/data/businessDocuments").defaultBusinessDocumentTemplates;
let generateAuthorizedDocumentHtml: typeof import("../server/domain/documentGovernance").generateAuthorizedDocumentHtml;
let computeFinancialSummary: typeof import("../src/data/documentLayoutSpecs").computeFinancialSummary;
let parseSplitSheet: typeof import("../src/data/documentLayoutSpecs").parseSplitSheet;
let resolveDocumentArchetype: typeof import("../src/data/documentLayoutSpecs").resolveDocumentArchetype;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; headers: Headers; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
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

describe("Phase 23 — Creative Brain Orchestration, 6-State Provenance & 20 Bespoke Documents", () => {
  before(async () => {
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const persistMod = await import("../server/db/persistence");
    JsonStore = persistMod.JsonStore;
    setActiveStore = persistMod.setActiveStore;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const orchMod = await import("../server/ai/productionOrchestrator");
    classifyExecutionRoute = orchMod.classifyExecutionRoute;
    evaluateWorkspaceUniquenessQc = orchMod.evaluateWorkspaceUniquenessQc;
    const docsDataMod = await import("../src/data/businessDocuments");
    defaultBusinessDocumentTemplates = docsDataMod.defaultBusinessDocumentTemplates;
    const govMod = await import("../server/domain/documentGovernance");
    generateAuthorizedDocumentHtml = govMod.generateAuthorizedDocumentHtml;
    const specsMod = await import("../src/data/documentLayoutSpecs");
    computeFinancialSummary = specsMod.computeFinancialSummary;
    parseSplitSheet = specsMod.parseSplitSheet;
    resolveDocumentArchetype = specsMod.resolveDocumentArchetype;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    await resetTestDatabase();
    const app = createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Creative Brain Orchestration: honest execution routing, idempotency, failure recovery, cancellation & admin-only cost telemetry", async () => {
    const artist = await signupCustomer("artist-p23@keedohub.test", "artist", "Solstice Atelier");
    const adminToken = await loginAdmin();

    // Honest route classification across the 3 execution classes
    assert.equal(
      classifyExecutionRoute({ serviceName: "Social Caption & Editorial Copy" }).mode,
      "ai_image_or_copy"
    );
    assert.equal(
      classifyExecutionRoute({ serviceName: "Brand Creative Studio Artboard Template" }).mode,
      "deterministic_render"
    );
    assert.equal(
      classifyExecutionRoute({ serviceName: "Single Cover Artwork & Visual Craft" }).mode,
      "human_production"
    );

    // Client triggers orchestration with idempotency key; costMetrics must be redacted from client payload
    const runRes1 = await apiFetch(`/api/workspaces/${artist.workspace.id}/brain/orchestrate`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Autumn Product Launch Teaser Copy",
        serviceId: "social_copy",
        prompt: "Minimalist luxury capsule launch notes aligned with terracotta brand palette.",
        idempotencyKey: "orch_idem_001",
      },
    });
    assert.equal(runRes1.status, 201);
    assert.equal(runRes1.json.idempotentReplay, false);
    assert.equal(runRes1.json.run.executionMode, "ai_image_or_copy");
    assert.equal(runRes1.json.run.status, "completed");
    assert.equal(runRes1.json.run.costMetrics, undefined, "Client response must NOT expose internal costMetrics");
    assert.ok(Array.isArray(runRes1.json.run.stageLogs) && runRes1.json.run.stageLogs.length >= 7);

    // Replay with exact same idempotencyKey returns existing run without spawning duplicate
    const runRes2 = await apiFetch(`/api/workspaces/${artist.workspace.id}/brain/orchestrate`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Autumn Product Launch Teaser Copy",
        serviceId: "social_copy",
        idempotencyKey: "orch_idem_001",
      },
    });
    assert.equal(runRes2.status, 200);
    assert.equal(runRes2.json.idempotentReplay, true);
    assert.equal(runRes2.json.run.id, runRes1.json.run.id);

    // Admin simulates a stage failure, inspects telemetry, then retries cleanly to completion
    const failRunRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/brain/orchestrate`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Hero Artboard Render Retry Test",
        serviceId: "brand_creative_studio_template",
        simulateFailureAtStage: "asset_execution",
      },
    });
    assert.equal(failRunRes.status, 201);
    assert.equal(failRunRes.json.run.status, "failed");
    assert.equal(failRunRes.json.run.failedStage, "asset_execution");
    assert.equal(failRunRes.json.run.attemptCount, 1);

    // Non-admin blocked from admin orchestration queue
    const clientAdminList = await apiFetch("/api/admin/production/orchestration/runs", {
      token: artist.token,
    });
    assert.equal(clientAdminList.status, 403);

    // Admin inspects runs & cost telemetry summary
    const adminRunsRes = await apiFetch(`/api/admin/production/orchestration/runs?workspaceId=${artist.workspace.id}`, {
      token: adminToken,
    });
    assert.equal(adminRunsRes.status, 200);
    assert.equal(adminRunsRes.json.summary.totalRuns, 2);
    assert.equal(adminRunsRes.json.summary.failedRuns, 1);
    assert.ok(adminRunsRes.json.runs.every((r: any) => r.costMetrics && typeof r.costMetrics.estimatedCostUsd === "number"));

    // Retry failed run -> transitions cleanly to completed on attempt 2
    const retryRes = await apiFetch(`/api/admin/production/orchestration/runs/${failRunRes.json.run.id}/retry`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.json.run.status, "completed");
    assert.equal(retryRes.json.run.attemptCount, 2);
    assert.equal(retryRes.json.run.failureHistory.length, 1);

    // Start a failed run and verify clean cancellation, plus rejection of cancelling completed run
    const cancelCompleted = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/brain/runs/${retryRes.json.run.id}/cancel`,
      { method: "POST", token: artist.token, body: { reason: "Too late" } }
    );
    assert.equal(cancelCompleted.status, 409);

    const failForCancel = await apiFetch(`/api/workspaces/${artist.workspace.id}/brain/orchestrate`, {
      method: "POST",
      token: adminToken,
      body: { title: "Draft To Cancel", simulateFailureAtStage: "planning" },
    });
    const cancelOk = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/brain/runs/${failForCancel.json.run.id}/cancel`,
      { method: "POST", token: artist.token, body: { reason: "Superseded brief" } }
    );
    assert.equal(cancelOk.status, 200);
    assert.equal(cancelOk.json.run.status, "cancelled");
  });

  it("2. 6-State Deliverable Provenance, Anti-Repetition Uniqueness QC & Immutable Final Delivery Seal", async () => {
    const artist = await signupCustomer("artist-p23@keedohub.test", "artist", "Kairo Nova");
    const adminToken = await loginAdmin();

    // Seed a completed asset to test uniqueness collision check
    db.createAsset(artist.workspace.id, {
      userId: artist.user.id,
      name: "Midnight Horizon Cover",
      category: "artwork",
      url: "https://cdn.example.com/existing-cover.png",
      size: 102400,
      mimeType: "image/png",
      tags: ["moody", "minimal"],
      metadata: { compositionFamilyId: "editorial_monograph" },
    });

    const dupCheck = evaluateWorkspaceUniquenessQc({
      workspaceId: artist.workspace.id,
      identity: "artist",
      serviceId: "cover_artwork",
      proposedTitle: "Midnight Horizon Cover",
      proposedFamilyId: "editorial_monograph",
    });
    assert.equal(dupCheck.passed, false);
    assert.equal(dupCheck.collisionCount, 1);

    // Submit a creative request -> auto-spawns ProductionJob with orchestrationSummary
    const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Solaris Cover Artwork",
        requestType: "single_artwork",
        serviceName: "Cover Artwork",
        description: "Minimalist bronze solar disc monolith cover art, 3000x3000px.",
      },
    });
    assert.equal(reqRes.status, 201);
    const job = reqRes.json.job;
    assert.ok(job.orchestrationSummary, "Production job should attach orchestrationSummary on creation");
    assert.equal(job.orchestrationSummary.executionMode, "human_production");

    // Advance lifecycle to IN_PRODUCTION and attach AI draft + Human Refined versions
    await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "IN_PRODUCTION" },
    });

    const delId = job.deliverables[0].id;
    const ver1 = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Solaris Concept Draft",
        previewUrl: "https://cdn.example.com/solaris-v1.png",
        fileUrl: "https://cdn.example.com/solaris-v1.png",
        fileType: "image/png",
        artifactOrigin: "ai_generated_draft",
        status: "internal_review",
      },
    });
    assert.equal(ver1.status, 201);
    assert.equal(ver1.json.version.provenanceStage, "ai_generated_draft");

    const ver2 = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables/${delId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Solaris Master Proof",
        previewUrl: "https://cdn.example.com/solaris-v2.png",
        fileUrl: "https://cdn.example.com/solaris-v2.png",
        fileType: "image/png",
        artifactOrigin: "human_refined_draft",
        status: "internal_review",
      },
    });
    assert.equal(ver2.status, 201);
    assert.equal(ver2.json.version.provenanceStage, "human_refined_draft");

    // State 3: Internal QC Approved -> publishes to CLIENT_REVIEW
    const qcRes = await apiFetch(`/api/admin/production/jobs/${job.id}/internal-qc`, {
      method: "POST",
      token: adminToken,
      body: {
        deliverableId: delId,
        versionNumber: 2,
        verdict: "passed",
        technicalChecks: [
          { id: "spec", label: "3000x3000 specs ok", type: "technical", passed: true },
        ],
        creativeNotes: "Typography alignment refined.",
        advanceToClientReview: true,
      },
    });
    assert.equal(qcRes.status, 201);
    const afterQcVer = qcRes.json.job.deliverables[0].versions.find((v: any) => v.versionNumber === 2);
    assert.equal(afterQcVer.provenanceStage, "internal_qc_approved");

    // Client cannot trigger admin-approve endpoint
    const clientAdminApproveAttempt = await apiFetch(`/api/admin/production/jobs/${job.id}/admin-approve`, {
      method: "POST",
      token: artist.token,
      body: { deliverableId: delId },
    });
    assert.equal(clientAdminApproveAttempt.status, 403);

    // State 4: Admin Approved checkpoint
    const adminApproveRes = await apiFetch(`/api/admin/production/jobs/${job.id}/admin-approve`, {
      method: "POST",
      token: adminToken,
      body: { deliverableId: delId, note: "Brand alignment signed off" },
    });
    assert.equal(adminApproveRes.status, 200);
    const afterAdminVer = adminApproveRes.json.job.deliverables[0].versions.find((v: any) => v.versionNumber === 2);
    assert.equal(afterAdminVer.provenanceStage, "admin_approved");
    assert.ok(adminApproveRes.json.job.adminApproval?.approvedAt);

    // State 5: Client Approves (holding finalization so Stage 6 Admin Final Delivery can stamp the seal)
    const clientApproveRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/approve`, {
      method: "POST",
      token: artist.token,
      body: { deliverableId: delId, versionNumber: 2, note: "Looks fire!", finalizeNow: false },
    });
    assert.equal(clientApproveRes.status, 200);
    const afterClientVer = clientApproveRes.json.job.deliverables[0].versions.find((v: any) => v.versionNumber === 2);
    assert.equal(afterClientVer.provenanceStage, "client_approved");

    // State 6: Final Delivery stamps immutable SHA-256 snapshot hash & redacts internal admin IDs for client view
    const deliverRes = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { note: "Dispatched final masters", idempotencyKey: "p23_deliv_001" },
    });
    assert.equal(deliverRes.status, 201);
    const deliveredVer = deliverRes.json.job.deliverables[0].versions.find((v: any) => v.versionNumber === 2);
    assert.equal(deliveredVer.provenanceStage, "final_delivery");
    assert.match(deliveredVer.immutableSnapshotHash || "", /^[a-f0-9]{24}$/);

    // Client endpoint view must strip internal qcReviews and approvedBy ID while preserving provenance + hash
    const clientJobsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs`, {
      token: artist.token,
    });
    assert.equal(clientJobsRes.status, 200);
    const clientJob = clientJobsRes.json.jobs[0];
    assert.equal(clientJob.qcReviews, undefined);
    assert.equal(clientJob.adminApproval?.approvedBy, undefined);
    assert.ok(clientJob.adminApproval?.approvedByName);
    const clientVer2 = clientJob.deliverables[0].versions.find((v: any) => v.versionNumber === 2);
    assert.equal(clientVer2.provenanceStage, "final_delivery");
    assert.equal(clientVer2.immutableSnapshotHash, deliveredVer.immutableSnapshotHash);
  });

  it("3. All 20 Master Documents: distinct bespoke archetypes, financial math, 100% split checks, print CSS, watermark toggle & XSS escaping", async () => {
    assert.equal(defaultBusinessDocumentTemplates.length, 20, "Catalog must contain exactly 20 master templates");

    const seenCodes = new Set<string>();
    for (const tpl of defaultBusinessDocumentTemplates) {
      const archetype = resolveDocumentArchetype(tpl.id, tpl.documentType);
      assert.ok(archetype.classificationCode, `Template ${tpl.id} must resolve an archetype`);
      seenCodes.add(archetype.classificationCode);

      const sampleValues: Record<string, string> = {};
      for (const field of tpl.fields) {
        sampleValues[field.key] = `Sample ${field.label}`;
      }
      if (tpl.id === "brand-invoice" || tpl.id === "brand-quotation") {
        sampleValues.lineItems = "Brand Direction | 1 | 2500\nMotion Teaser | 2 | 750";
        sampleValues.taxRate = "10";
        sampleValues.discount = "200";
      }
      if (tpl.id === "artist-split-sheet") {
        sampleValues.splitsTable = "Maya Lin | Primary Artist | 60 | 60 | ASCAP\nDevon Cole | Producer | 40 | 40 | BMI";
      }

      const baseDoc = {
        id: `doc-${tpl.id}`,
        templateId: tpl.id,
        title: tpl.name,
        documentNumber: "KH-2026-01",
        pageFormat: tpl.id === "brand-stationery" ? "Card" : "A4",
        designFamily: "executive_serif",
        status: "under_review",
        templateSnapshot: tpl,
        identitySnapshot: {
          identityType: tpl.audience === "artist" ? "artist" : "brand",
          displayName: "KeedoHub Test Studio",
          primaryColor: "#FF1E1E",
          secondaryColor: "#111827",
          currency: "USD",
          logoUrl: "javascript:alert(1)",
        },
        resolvedValues: sampleValues,
      };

      const draftHtml = generateAuthorizedDocumentHtml(baseDoc);
      assert.ok(draftHtml.includes("@page"), `${tpl.id} missing @page print CSS`);
      assert.ok(draftHtml.includes("counter(page)"), `${tpl.id} missing page counter`);
      assert.ok(
        draftHtml.includes("PREVIEW · WATERMARKED") && draftHtml.includes('class="watermark"'),
        `${tpl.id} unapproved view must show watermark`
      );
      assert.ok(!draftHtml.includes("javascript:alert"), `${tpl.id} must block unsafe logoUrl`);

      const approvedHtml = generateAuthorizedDocumentHtml({
        ...baseDoc,
        approvedAt: "2026-12-01T00:00:00.000Z",
        downloadAllowed: true,
        status: "ready",
      });
      assert.ok(!approvedHtml.includes('<div class="watermark">'), `${tpl.id} approved HTML must omit watermark`);

      if (tpl.id === "brand-invoice") {
        // Subtotal = 2500 + 1500 = 4000, tax 10% = 400 -> 4,400.00
        assert.ok(approvedHtml.includes("4,000.00"), "Invoice HTML should display computed subtotal 4,000.00");
        assert.ok(approvedHtml.includes("4,400.00"), "Invoice HTML should display computed grand total 4,400.00");
      }
      if (tpl.id === "artist-split-sheet") {
        assert.ok(approvedHtml.includes("100% Balanced"), "Split sheet should verify 100% total");
      }
      if (tpl.id === "artist-epk") {
        assert.ok(approvedHtml.includes("#0F1014"), "Artist EPK must use bespoke dark editorial spread");
      }
      if (tpl.id === "brand-stationery") {
        assert.ok(
          approvedHtml.includes("FRONT SPEC") && approvedHtml.includes("REVERSE SPEC"),
          "Stationery must render dual-sided card layout"
        );
      }
    }

    assert.equal(seenCodes.size, 20, "All 20 templates must have distinct BR-01..BR-10 / AR-01..AR-10 classification codes");

    // Direct calculation helper checks + XSS escaping
    const fin = computeFinancialSummary("Design | 2 | 1200\nPrint | 1 | 300", "5", "USD");
    assert.equal(fin.subtotal, 2700);
    assert.equal(fin.taxAmount, 135);
    assert.equal(fin.grandTotal, 2835);

    const badSplit = parseSplitSheet("A | Writer | 50 | 50 | ASCAP\nB | Producer | 30 | 30 | BMI");
    assert.equal(badSplit.totalPublishingPct, 80);
    assert.equal(badSplit.totalMasterPct, 80);
    assert.equal(badSplit.isBalanced, false);

    const memoTpl =
      defaultBusinessDocumentTemplates.find((t) => t.id === "brand-memo") ||
      defaultBusinessDocumentTemplates[0];
    const xssDoc = {
      id: "doc-xss",
      templateId: memoTpl.id,
      title: "<script>alert('xss')</script>",
      documentNumber: "XSS-1",
      templateSnapshot: memoTpl,
      identitySnapshot: { displayName: "<img src=x onerror=alert(1)>", currency: "USD" },
      resolvedValues: { subject: "<script>evil()</script>", body: "<script>evil()</script>\nSafe Text" },
    };
    const xssHtml = generateAuthorizedDocumentHtml(xssDoc);
    assert.ok(!xssHtml.includes("<script>evil()"), "HTML output must escape raw script tags");
    assert.ok(xssHtml.includes("&lt;script&gt;evil()&lt;/script&gt;"));
  });
});
