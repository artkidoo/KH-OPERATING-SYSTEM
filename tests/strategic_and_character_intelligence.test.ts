import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-strat-char-"));
const tempDbPath = path.join(tempDir, "strat_char_db.json");
fs.mkdirSync(tempDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "strat_char_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "strat-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "StratAdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let setProductSynthesisRunnerForTesting: typeof import("../server/domain/productIntelligenceEngine").setProductSynthesisRunnerForTesting;
let setActiveCharacterImageProviderForTesting: typeof import("../server/domain/characterVisualEngine").setActiveCharacterImageProviderForTesting;
let runDomainMigrations: typeof import("../server/db/migrations").runDomainMigrations;
let server: http.Server;
let baseUrl = "";

function makeTestPngBuffer(w = 240, h = 240): Buffer {
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h, 0x33);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeTestPngDataUri(w = 240, h = 240): string {
  return `data:image/png;base64,${makeTestPngBuffer(w, h).toString("base64")}`;
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
  setProductSynthesisRunnerForTesting(null);
  setActiveCharacterImageProviderForTesting(null);
}

async function setupUsers() {
  const artistSignup = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "artist-ci@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Nia Visuals",
      identityType: "artist",
      workspaceName: "Nia Sound",
    },
  });
  assert.equal(artistSignup.status, 201);

  const otherSignup = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email: "other-ci@keedohub.test",
      password: "ValidPassword!2026",
      fullName: "Other Artist",
      identityType: "artist",
      workspaceName: "Other Sound",
    },
  });
  assert.equal(otherSignup.status, 201);

  const adminLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(adminLogin.status, 200);

  const supportUser = db.createUser("support-ci@keedohub.test", "SupportPass!99", "Support Staff");
  supportUser.systemRole = "support";
  await db.flushPersistence();
  const supportLogin = await apiFetch("/api/auth/login", {
    method: "POST",
    body: { email: "support-ci@keedohub.test", password: "SupportPass!99" },
  });
  assert.equal(supportLogin.status, 200);

  return {
    artistToken: artistSignup.json.token as string,
    workspaceId: artistSignup.json.workspaces[0].id as string,
    otherToken: otherSignup.json.token as string,
    adminToken: adminLogin.json.token as string,
    supportToken: supportLogin.json.token as string,
  };
}

describe("KEEDOHUB PRODUCT INTELLIGENCE & CHARACTER VISUAL INTELLIGENCE", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    resetActiveStore = persistenceMod.resetActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const migrationsMod = await import("../server/db/migrations");
    runDomainMigrations = migrationsMod.runDomainMigrations;
    const productIntelMod = await import("../server/domain/productIntelligenceEngine");
    setProductSynthesisRunnerForTesting = productIntelMod.setProductSynthesisRunnerForTesting;
    const charVisualMod = await import("../server/domain/characterVisualEngine");
    setActiveCharacterImageProviderForTesting = charVisualMod.setActiveCharacterImageProviderForTesting;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setProductSynthesisRunnerForTesting?.(null);
    setActiveCharacterImageProviderForTesting?.(null);
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    resetActiveStore?.();
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("1. Product Intelligence enforces strict admin-only confidentiality, citation integrity, honest AI unconfigured status, human approval gate, and roadmap horizons", async () => {
    const { artistToken, supportToken, adminToken } = await setupUsers();

    // Ordinary artists and support staff are strictly denied
    assert.equal(
      (await apiFetch("/api/admin/product-intelligence/summary", { token: artistToken })).status,
      403
    );
    assert.equal(
      (await apiFetch("/api/admin/product-intelligence/summary", { token: supportToken })).status,
      403
    );

    // Summary discloses liveWebSearchConfigured: false honestly
    const summaryRes = await apiFetch("/api/admin/product-intelligence/summary", { token: adminToken });
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.json.summary.externalResearchCapability.liveWebSearchConfigured, false);
    assert.equal(summaryRes.json.domains.length, 12);

    // Rejects verified_research without source citation
    const uncited = await apiFetch("/api/admin/product-intelligence/research", {
      method: "POST",
      token: adminToken,
      body: {
        domain: "publishing_and_rights",
        title: "Uncited Claim",
        summary: "Claiming something without providing a real source citation.",
        evidenceType: "verified_research",
        sources: [],
      },
    });
    assert.equal(uncited.status, 400);
    assert.equal(uncited.json.code, "SOURCE_CITATION_REQUIRED");

    // Accepts cited verified_research
    const cited = await apiFetch("/api/admin/product-intelligence/research", {
      method: "POST",
      token: adminToken,
      body: {
        domain: "publishing_and_rights",
        title: "Split sheet friction before DSP upload",
        summary: "Observed recurring artist questions on collecting collaborator splits early.",
        evidenceType: "verified_research",
        sources: [{ title: "KeedoHub Artist Onboarding Log Q4", url: "https://keedohub.com.ng/docs" }],
      },
    });
    assert.equal(cited.status, 201);
    const researchId = cited.json.record.id as string;

    // AI synthesis fails honestly when GEMINI_API_KEY is absent
    const synthUnconf = await apiFetch("/api/admin/product-intelligence/opportunities/synthesize", {
      method: "POST",
      token: adminToken,
      body: { domain: "publishing_and_rights", question: "How should we streamline split agreements?" },
    });
    assert.equal(synthUnconf.status, 503);
    assert.equal(synthUnconf.json.code, "PROVIDER_UNCONFIGURED");

    // Mocked AI synthesis returns strictly labeled ai_suggestion
    setProductSynthesisRunnerForTesting(async () => ({
      ok: true,
      model: "gemini-test",
      attempts: 1,
      estimatedInputTokens: 100,
      estimatedOutputTokens: 120,
      data: {
        problemStatement: "Collaborators delay confirming splits before release submission.",
        targetAudience: "Independent artists releasing features",
        existingSolutions: "Manual PDFs and chat threads",
        limitationsOfExisting: "No link to Release Launch Room readiness",
        proposedSolution: "Lightweight split confirmation step inside existing Release Launch Room",
        existingFeatureTarget: "Release Launch Room",
        prefersExistingImprovement: true,
        technicalImplications: "Additive metadata field on release records",
        financialImplications: "Low build cost; retains existing stack",
        caveat: "AI suggestion only — verify legal scope with counsel before shipping.",
        suggestedScoring: {
          artistValue: 9,
          marketDemand: 8,
          competitiveDifferentiation: 7,
          technicalFeasibility: 8,
          implementationCost: 3,
          operationalComplexity: 3,
          revenuePotential: 6,
          visionFit: 9,
        },
      },
    }));

    const synthOk = await apiFetch("/api/admin/product-intelligence/opportunities/synthesize", {
      method: "POST",
      token: adminToken,
      body: {
        domain: "publishing_and_rights",
        question: "How should we streamline split agreements?",
        linkedResearchIds: [researchId],
      },
    });
    assert.equal(synthOk.status, 200);
    assert.equal(synthOk.json.evidenceType, "ai_suggestion");
    assert.equal(synthOk.json.externalResearchStatus, "live_search_unavailable");

    // Create high-value vs high-cost opportunities and verify deterministic ranking
    const highOpp = await apiFetch("/api/admin/product-intelligence/opportunities", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Inline Release Split Checklist",
        domain: "publishing_and_rights",
        problemStatement: "Artists struggle to collect collaborator splits before release day.",
        evidenceType: "verified_research",
        linkedResearchIds: [researchId],
        proposedSolution: "Enhance Release Launch Room checklist with collaborator split confirmation.",
        existingFeatureTarget: "Release Launch Room",
        prefersExistingImprovement: true,
        scoring: synthOk.json.draft.scoring,
      },
    });
    assert.equal(highOpp.status, 201);
    const highOppId = highOpp.json.opportunity.id as string;

    const lowOpp = await apiFetch("/api/admin/product-intelligence/opportunities", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Speculative Hardware Box",
        domain: "music_technology",
        problemStatement: "Hypothetical physical studio controller.",
        evidenceType: "hypothesis",
        prefersExistingImprovement: false,
        scoring: {
          artistValue: 3,
          marketDemand: 2,
          competitiveDifferentiation: 4,
          technicalFeasibility: 2,
          implementationCost: 10,
          operationalComplexity: 10,
          revenuePotential: 4,
          visionFit: 2,
        },
      },
    });
    assert.equal(lowOpp.status, 201);
    assert.ok(highOpp.json.opportunity.weightedScore > lowOpp.json.opportunity.weightedScore);

    // Unapproved opportunity CANNOT be promoted to roadmap
    const unapprovedPromo = await apiFetch("/api/admin/product-intelligence/roadmap", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Inline Release Split Checklist",
        description: "Try promoting before human approval.",
        horizon: "immediate",
        linkedOpportunityId: highOppId,
      },
    });
    assert.equal(unapprovedPromo.status, 400);
    assert.equal(unapprovedPromo.json.code, "OPPORTUNITY_APPROVAL_REQUIRED");

    // Reject requires a brief reason
    const badReject = await apiFetch(
      `/api/admin/product-intelligence/opportunities/${lowOpp.json.opportunity.id}/decision`,
      { method: "PATCH", token: adminToken, body: { decisionStatus: "rejected", reason: "" } }
    );
    assert.equal(badReject.status, 400);

    // Human approves highOpp -> promotes cleanly to immediate roadmap horizon
    const approveRes = await apiFetch(
      `/api/admin/product-intelligence/opportunities/${highOppId}/decision`,
      { method: "PATCH", token: adminToken, body: { decisionStatus: "approved", reason: "Strong artist value." } }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.opportunity.approvedByUserId !== undefined, true);

    const promoRes = await apiFetch("/api/admin/product-intelligence/roadmap", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Inline Release Split Checklist",
        description: "Add lightweight collaborator split confirmation inside Release Launch Room.",
        horizon: "immediate",
        linkedOpportunityId: highOppId,
        targetQuarter: "2027 Q2",
      },
    });
    assert.equal(promoRes.status, 201);

    const rmRes = await apiFetch("/api/admin/product-intelligence/roadmap", { token: adminToken });
    assert.equal(rmRes.status, 200);
    assert.equal(rmRes.json.byHorizon.immediate.length, 1);
  });

  it("2. Character & Visual Intelligence enforces RBAC, upload security, likeness consent, unconfigured AI honesty, idempotency, master locking, Library sync, and tenant isolation", async () => {
    const { artistToken, otherToken, supportToken, adminToken, workspaceId } = await setupUsers();

    // Artists and support denied admin Character Studio routes
    assert.equal(
      (await apiFetch("/api/admin/character-intelligence/characters", { token: artistToken })).status,
      403
    );
    assert.equal(
      (await apiFetch("/api/admin/character-intelligence/characters", { token: supportToken })).status,
      403
    );

    // Reject SVG uploads strictly
    const badUpload = await apiFetch("/api/admin/character-intelligence/characters", {
      method: "POST",
      token: adminToken,
      body: {
        workspaceId,
        characterName: "Bad Ref",
        representationType: "approved_stylized_representation",
        visualStyle: "anime",
        referenceImageDataUri: `data:image/svg+xml;base64,${Buffer.from("<svg></svg>").toString("base64")}`,
      },
    });
    assert.equal(badUpload.status, 400);
    assert.equal(badUpload.json.code, "INVALID_REFERENCE_UPLOAD");

    // Create likeness-based character WITHOUT consent yet (valid 240x240 PNG reference attached)
    const createRes = await apiFetch("/api/admin/character-intelligence/characters", {
      method: "POST",
      token: adminToken,
      body: {
        workspaceId,
        characterName: "Nia Animated Persona",
        representationType: "approved_stylized_representation",
        visualStyle: "illustrated",
        description: "Warm editorial animated identity for KH Sessions & music storytelling.",
        likenessConsentGranted: false,
        referenceImageDataUri: makeTestPngDataUri(240, 240),
        attributes: {
          hair: "Braided bob",
          clothing: "Crimson studio jacket",
        },
      },
    });
    assert.equal(createRes.status, 201);
    const charId = createRes.json.character.id as string;
    assert.ok(createRes.json.character.linkedProductionJobId, "Must sync to Work Desk production_jobs");

    // Generation blocked until artist grants likeness consent
    const consentBlocked = await apiFetch(
      `/api/admin/character-intelligence/characters/${charId}/versions`,
      { method: "POST", token: adminToken, body: { kind: "turnaround_sheet" } }
    );
    assert.equal(consentBlocked.status, 403);
    assert.equal(consentBlocked.json.code, "LIKENESS_CONSENT_REQUIRED");

    // Artist grants likeness consent
    const grantRes = await apiFetch(
      `/api/workspaces/${workspaceId}/characters/${charId}/likeness-consent`,
      { method: "POST", token: artistToken, body: { granted: true, scope: "KH Sessions & promos" } }
    );
    assert.equal(grantRes.status, 200);
    assert.equal(grantRes.json.character.likenessConsentGranted, true);

    // Without GEMINI_API_KEY, AI generation fails honestly with zero placeholder images
    const unconfGen = await apiFetch(
      `/api/admin/character-intelligence/characters/${charId}/versions`,
      { method: "POST", token: adminToken, body: { kind: "turnaround_sheet", idempotencyKey: "turn-unconf-1" } }
    );
    assert.equal(unconfGen.status, 503);
    assert.equal(unconfGen.json.code, "PROVIDER_UNCONFIGURED");
    assert.equal(unconfGen.json.version.hasMediaAsset, false);
    assert.equal(unconfGen.json.version.generationStatus, "provider_unconfigured");
    assert.equal(unconfGen.json.version.estimatedCostUsd, 0);

    // Plug in test provider simulating success + idempotency
    setActiveCharacterImageProviderForTesting({
      id: "gemini",
      label: "Test Character Image Provider",
      isConfigured: () => true,
      generate: async () => ({
        ok: true,
        providerName: "gemini",
        model: "test-image-model",
        mimeType: "image/png",
        buffer: makeTestPngBuffer(240, 240),
        estimatedCostUsd: 0.04,
      }),
    });

    const genV1 = await apiFetch(
      `/api/admin/character-intelligence/characters/${charId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: { kind: "turnaround_sheet", idempotencyKey: "turn-master-1", whiteBackgroundGrid: true },
      }
    );
    assert.equal(genV1.status, 201);
    assert.equal(genV1.json.version.hasMediaAsset, true);
    assert.equal(genV1.json.version.whiteBackgroundGrid, true);
    assert.equal(genV1.json.version.viewsIncluded.length, 7);
    const masterVerId = genV1.json.version.id as string;
    // Honest view provenance: front_head verified, side/rear interpreted_needs_approval
    const frontProv = genV1.json.version.viewProvenance.find((p: any) => p.view === "front_head");
    const rearProv = genV1.json.version.viewProvenance.find((p: any) => p.view === "full_body_rear");
    assert.equal(frontProv.provenance, "source_verified");
    assert.equal(rearProv.provenance, "interpreted_needs_approval");

    // Idempotent duplicate returns reused: true with same version ID
    const genDup = await apiFetch(
      `/api/admin/character-intelligence/characters/${charId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: { kind: "turnaround_sheet", idempotencyKey: "turn-master-1" },
      }
    );
    assert.equal(genDup.status, 200);
    assert.equal(genDup.json.reused, true);
    assert.equal(genDup.json.version.id, masterVerId);

    // Approve master -> locks master and saves to workspace Library (db.assets)
    const approveMaster = await apiFetch(
      `/api/admin/character-intelligence/characters/${charId}/versions/${masterVerId}/review`,
      { method: "POST", token: adminToken, body: { decision: "approved", promoteAsMaster: true } }
    );
    assert.equal(approveMaster.status, 200);
    assert.equal(approveMaster.json.character.approvedMasterVersionId, masterVerId);
    assert.ok(approveMaster.json.libraryAssetId);

    // Storyboard concept is ALWAYS flagged isRenderedVideo: false
    const sbRes = await apiFetch(
      `/api/admin/character-intelligence/characters/${charId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: { kind: "storyboard_concept", label: "Intro Sequence Storyboard" },
      }
    );
    assert.equal(sbRes.status, 201);
    assert.equal(sbRes.json.version.isRenderedVideo, false);
    const sbId = sbRes.json.version.id as string;

    // Attempting to overwrite locked master WITHOUT explicit confirmation returns 409 MASTER_LOCK_ACTIVE
    const lockedAttempt = await apiFetch(
      `/api/admin/character-intelligence/characters/${charId}/versions/${sbId}/review`,
      { method: "POST", token: adminToken, body: { decision: "approved", promoteAsMaster: true } }
    );
    assert.equal(lockedAttempt.status, 409);
    assert.equal(lockedAttempt.json.code, "MASTER_LOCK_ACTIVE");

    // Artist approved list strips directionPrompt, storageKey, and estimatedCostUsd
    const artistList = await apiFetch(`/api/workspaces/${workspaceId}/characters/approved`, {
      token: artistToken,
    });
    assert.equal(artistList.status, 200);
    assert.equal(artistList.json.characters.length, 1);
    const publicMaster = artistList.json.characters[0].approvedMasterVersion;
    assert.equal(publicMaster.directionPrompt, undefined);
    assert.equal(publicMaster.storageKey, undefined);
    assert.equal(publicMaster.estimatedCostUsd, undefined);

    // Owner fetches private master image with nosniff + no-store; other tenant gets 403
    const ownerFile = await apiFetch(
      `/api/workspaces/${workspaceId}/characters/${charId}/versions/${masterVerId}/file`,
      { token: artistToken }
    );
    assert.equal(ownerFile.status, 200);
    assert.equal(ownerFile.headers.get("x-content-type-options"), "nosniff");
    assert.ok((ownerFile.headers.get("cache-control") || "").includes("no-store"));

    const otherFile = await apiFetch(
      `/api/workspaces/${workspaceId}/characters/${charId}/versions/${masterVerId}/file`,
      { token: otherToken }
    );
    assert.equal(otherFile.status, 403);
  });

  it("3. Migration v37 initializes additive collections idempotently without modifying existing data", () => {
    const sample: any = {
      users: [{ id: "u1" }],
      workspaces: [{ id: "w1" }],
      platform_settings: { id: "global" },
    };
    const r1 = runDomainMigrations(sample);
    assert.ok(r1.version >= 37, `Expected migration chain to include v37+, got v${r1.version}`);
    assert.ok(
      r1.appliedSteps.includes("migrate_v37_strategic_and_character_intelligence"),
      "Expected migrate_v37_strategic_and_character_intelligence step to run on pre-v37 snapshot"
    );
    assert.equal(sample.platform_settings.strategicAndCharacterIntelligence_v37, true);
    assert.ok(Array.isArray(sample.product_research_records));
    assert.ok(Array.isArray(sample.product_opportunities));
    assert.ok(Array.isArray(sample.product_roadmap_items));
    assert.ok(Array.isArray(sample.character_profiles));
    assert.ok(Array.isArray(sample.character_versions));
    assert.equal(sample.users.length, 1);
    assert.equal(sample.users[0].id, "u1");
    assert.equal(sample.users[0].emailVerified, false);
    assert.deepEqual(sample.workspaces, [{ id: "w1" }]);

    const r2 = runDomainMigrations(sample);
    assert.equal(r2.version, r1.version, "Idempotent rerun must report the same schema version");
    assert.equal(r2.changed, false);
    assert.equal(r2.appliedSteps.length, 0);
  });
});
