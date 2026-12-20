import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase5-test-"));
const tempDbPath = path.join(tempDir, "test_phase5_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p5@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let runDomainMigrations: typeof import("../server/db/migrations").runDomainMigrations;

let COMPOSITION_FAMILIES: typeof import("../server/domain/creativeIntelligence").COMPOSITION_FAMILIES;
let selectCompositionDirections: typeof import("../server/domain/creativeIntelligence").selectCompositionDirections;
let analyzeAntiRepetition: typeof import("../server/domain/creativeIntelligence").analyzeAntiRepetition;
let evaluateCreativeQualityRubric: typeof import("../server/domain/creativeIntelligence").evaluateCreativeQualityRubric;
let MemoryRetrievalService: typeof import("../server/ai/memoryRetrievalService").MemoryRetrievalService;
let getGeminiTextModel: typeof import("../server/ai/geminiClient").getGeminiTextModel;
let getGeminiProviderSummary: typeof import("../server/ai/geminiClient").getGeminiProviderSummary;
let buildSafeGenerationConfig: typeof import("../server/ai/geminiClient").buildSafeGenerationConfig;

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
  assert.equal(res.status, 200);
  return res.json.token as string;
}

describe("KeedoHub Phase 5 — Creative Intelligence & Art Direction", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const migMod = await import("../server/db/migrations");
    runDomainMigrations = migMod.runDomainMigrations;

    const intelDomain = await import("../server/domain/creativeIntelligence");
    COMPOSITION_FAMILIES = intelDomain.COMPOSITION_FAMILIES;
    selectCompositionDirections = intelDomain.selectCompositionDirections;
    analyzeAntiRepetition = intelDomain.analyzeAntiRepetition;
    evaluateCreativeQualityRubric = intelDomain.evaluateCreativeQualityRubric;

    const memMod = await import("../server/ai/memoryRetrievalService");
    MemoryRetrievalService = memMod.MemoryRetrievalService;

    const geminiMod = await import("../server/ai/geminiClient");
    getGeminiTextModel = geminiMod.getGeminiTextModel;
    getGeminiProviderSummary = geminiMod.getGeminiProviderSummary;
    buildSafeGenerationConfig = geminiMod.buildSafeGenerationConfig;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    await resetTestDatabase();
    const app = createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    delete process.env.GEMINI_TEXT_MODEL;
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    delete process.env.GEMINI_TEXT_MODEL;
    await resetTestDatabase();
  });

  it("1. Creative Memory Retrieval: enforces workspace & identity isolation, distinguishes confirmed vs inferred, detects conflicts, handles empty history, redacts secrets", async () => {
    const artistA = await signupCustomer("artist-a@keedohub.test", "artist", "Kairo Wave");
    const artistB = await signupCustomer("artist-b@keedohub.test", "artist", "Nova Echo");
    const artistC = await signupCustomer("artist-c@keedohub.test", "artist", "VerdantRoast");

    // Empty history must report emptyHistory cleanly without inventing facts
    const emptyResult = MemoryRetrievalService.retrieve(artistB.workspace.id, {
      identityType: "artist",
      query: "cover artwork dark minimalist",
    });
    assert.equal(emptyResult.emptyHistory, true);
    assert.equal(emptyResult.memories.length, 0);
    assert.equal(emptyResult.transparencySummaries.length, 0);
    assert.equal(emptyResult.conflicts.length, 0);

    // Populate confirmed Artist DNA + conflicting memory items + block rule + secret leakage test
    db.updateArtistDNA(artistA.workspace.id, {
      artistName: "Kairo Wave",
      genre: "Afro-Soul",
      preferredColours: { primary: "#111827", accent: "#E11D48" },
      visualDirection: "Moody editorial minimalism",
    });

    db.createCreativeMemoryItem(artistA.workspace.id, {
      category: "rule",
      scope: "workspace",
      title: "Visual Style Polarity",
      content: "Keep compositions minimalist with generous negative space.",
      confidence: 92,
      source: "user_explicit",
      tags: ["style"],
    });
    db.createCreativeMemoryItem(artistA.workspace.id, {
      category: "rule",
      scope: "workspace",
      title: "Heavy Maximalist Layered Look",
      content: "Use maximalist collage chaos across covers.",
      confidence: 78,
      source: "system_inferred",
      tags: ["style"],
    });
    // Sensitive item containing secret pattern should be redacted; block-ruled item should be omitted
    db.createCreativeMemoryItem(artistA.workspace.id, {
      category: "preference",
      scope: "workspace",
      title: "Secret Credential Note",
      content: "Contact private@example.com with api_key=sk_live_1234567890abcdef and keep dark noir mood.",
      confidence: 88,
      source: "user_explicit",
      tags: ["contact"],
    });
    db.createCreativeMemoryItem(artistA.workspace.id, {
      category: "preference",
      scope: "workspace",
      title: "Legacy Neon Blocked Motif",
      content: "Forbidden neon-grid reference that must stay blocked.",
      confidence: 90,
      source: "user_explicit",
      tags: ["blocked"],
    });
    db.createMemoryBlockRule(artistA.workspace.id, {
      pattern: "forbidden neon-grid",
      ruleType: "keyword",
      reason: "Retired era",
    });

    // Cross-identity product memory should be ignored in artist query, and Brand C must stay isolated
    db.createCreativeMemoryItem(artistA.workspace.id, {
      category: "strategy",
      scope: "project",
      entityType: "product",
      entityId: "prod_leak",
      title: "Corporate Pricing Sheet",
      content: "Product sku details",
      confidence: 95,
      source: "user_explicit",
    });
    db.createCreativeMemoryItem(artistC.workspace.id, {
      category: "rule",
      scope: "workspace",
      title: "Brand C Exclusive Coffee Rule",
      content: "VerdantRoast espresso packaging notes only.",
      confidence: 95,
      source: "user_explicit",
    });

    const retrieved = MemoryRetrievalService.retrieve(artistA.workspace.id, {
      identityType: "artist",
      query: "minimalist cover artwork dark noir style",
      limit: 12,
    });

    assert.equal(retrieved.emptyHistory, false);
    assert.ok(retrieved.confirmedItems.length >= 1, "Should classify user/DNA rules as confirmed");
    assert.ok(retrieved.inferredItems.length >= 1, "Should classify ai_inferred items as inferred");
    assert.ok(
      retrieved.conflicts.some((c) => /minimalist/i.test(c.summary) && /maximalist/i.test(c.summary)),
      "Should detect opposing minimalist vs maximalist directives"
    );
    // Isolation & security assertions
    const combinedText = retrieved.memories.map((m) => `${m.title} ${m.content}`).join("\n");
    assert.ok(!combinedText.includes("Brand C Exclusive Coffee Rule"), "Brand workspace memory leaked into Artist workspace");
    assert.ok(!combinedText.includes("Corporate Pricing Sheet"), "Product entity leaked into Artist identity retrieval");
    assert.ok(!combinedText.includes("Forbidden neon-grid"), "Blocked rule matched item was not filtered");
    assert.ok(!combinedText.includes("sk_live_1234567890abcdef"), "Sensitive credential was not redacted");
    assert.ok(!combinedText.includes("private@example.com"), "Email address was not redacted");
    assert.ok(combinedText.includes("[REDACTED]"), "Redaction marker expected for secret patterns");
  });

  it("2. Composition Families & Format/Aspect Constraints: selects contextual families and rejects unsuitable formats", () => {
    assert.ok(COMPOSITION_FAMILIES.length >= 8, "Should have a rich catalog of structured composition families");

    // Artist Single Cover (1:1)
    const singleCover = selectCompositionDirections({
      identityType: "artist",
      serviceType: "single_artwork",
      title: "Midnight Horizon Single Cover",
      briefText: "Iconic intimate portrait photography in quiet negative space.",
    });
    assert.equal(singleCover.appliedAspectRatio, "1:1");
    assert.ok(
      ["negative_space_minimal", "subject_centered_hero", "narrative_photographic"].includes(
        singleCover.recommended.family.id
      )
    );

    // Motion / Spotify Canvas (9:16) must reject print/grid families unsuitable for 9:16
    const verticalMotion = selectCompositionDirections({
      identityType: "artist",
      serviceType: "motion_visualizer",
      aspectRatio: "9:16",
      title: "Canvas Loop 9:16",
      briefText: "Bold kinetic vertical title motion graphic",
    });
    assert.equal(verticalMotion.appliedAspectRatio, "9:16");
    assert.ok(
      verticalMotion.rejectedOrUnsuitable.some(
        (r) => r.familyId === "modular_grid_system" || r.familyId === "product_spotlight_macro"
      ),
      "Families unsuitable for 9:16 vertical video should appear in rejectedOrUnsuitable"
    );

    // Brand Menu / Catalog Modular Grid & Product Spotlight
    const brandMenu = selectCompositionDirections({
      identityType: "brand",
      serviceType: "marketing_materials",
      format: "print_a4",
      title: "Seasonal Roastery Catalog Menu Grid",
      briefText: "Clean structured tasting menu layout and comparison grid with specs",
    });
    assert.equal(brandMenu.appliedAspectRatio, "print_a4");
    assert.equal(brandMenu.recommended.family.id, "modular_grid_system");

    const brandProduct = selectCompositionDirections({
      identityType: "brand",
      serviceType: "product_launch",
      title: "Espresso Roast Hero Bottle Launch",
      briefText: "Close-up tactile texture product spotlight hero framing",
    });
    assert.equal(brandProduct.recommended.family.id, "product_spotlight_macro");
  });

  it("3. Anti-Repetition Intelligence: detects repeated composition & motifs while preserving locked brand constants as intentional continuity", () => {
    const emptyAntiRep = analyzeAntiRepetition({
      identityType: "brand",
      title: "First Brand Brochure",
      briefText: "Clean introduction",
      jobs: [],
      assets: [],
      requests: [],
      memoryItems: [],
      brandCore: {
        brandName: "VerdantRoast",
        colorPalette: [{ name: "Forest", hex: "#14532D", role: "primary" }],
        typographyPairing: { heading: "Space Grotesk", body: "Plus Jakarta Sans" },
        logoUrl: "https://cdn.example.com/logo.png",
      } as any,
    });
    assert.equal(emptyAntiRep.historyCount, 0);
    assert.equal(emptyAntiRep.repetitionRisk, "low");
    assert.ok(
      emptyAntiRep.preservedIdentityConstants.some((c) => c.includes("#14532D")),
      "Locked brand colors must be tracked as preserved constants even before history exists"
    );

    const priorJobs: any[] = [
      {
        id: "job_1",
        status: "DELIVERED",
        serviceId: "social_content_pack",
        serviceName: "Social Kit 1",
        creativeDirection: { compositionFamilyId: "subject_centered_hero", compositionFamilyName: "Subject-Centered Hero" },
        deliverables: [],
        revisions: [],
        approvals: [],
      },
      {
        id: "job_2",
        status: "APPROVED",
        serviceId: "marketing_materials",
        serviceName: "Launch Graphic 2",
        creativeDirection: { compositionFamilyId: "subject_centered_hero", compositionFamilyName: "Subject-Centered Hero" },
        deliverables: [],
        revisions: [],
        approvals: [],
      },
    ];
    const priorAssets: any[] = [
      {
        id: "asset_1",
        name: "Glowing Neon Chrome Silhouette Drop 1",
        tags: ["neon", "silhouette", "chrome", "composition:subject_centered_hero"],
        metadata: { compositionFamilyId: "subject_centered_hero" },
      },
      {
        id: "asset_2",
        name: "Glowing Neon Chrome Silhouette Drop 2",
        tags: ["neon", "silhouette", "chrome", "composition:subject_centered_hero"],
        metadata: { compositionFamilyId: "subject_centered_hero" },
      },
    ];

    const repeatCheck = analyzeAntiRepetition({
      identityType: "brand",
      serviceType: "social_content_pack",
      title: "Glowing Neon Chrome Social Drop 3",
      briefText: "Glowing neon chrome silhouette again using #14532D brand green and Space Grotesk typography",
      candidateFamilyId: "subject_centered_hero",
      jobs: priorJobs,
      assets: priorAssets,
      requests: [],
      memoryItems: [],
      brandCore: {
        brandName: "VerdantRoast",
        colorPalette: [{ name: "Forest", hex: "#14532D", role: "primary" }],
        typographyPairing: { heading: "Space Grotesk", body: "Plus Jakarta Sans" },
        logoUrl: "https://cdn.example.com/logo.png",
      } as any,
    });

    assert.ok(repeatCheck.historyCount >= 2);
    assert.ok(
      repeatCheck.repetitionRisk === "moderate" || repeatCheck.repetitionRisk === "high",
      `Expected moderate/high repetition risk, got ${repeatCheck.repetitionRisk}`
    );
    assert.ok(repeatCheck.detectedPatterns.some((p) => p.dimension === "composition_family"));
    assert.ok(repeatCheck.detectedPatterns.some((p) => p.dimension === "concept_or_motif"));
    assert.ok(repeatCheck.suggestedAlternatives.length >= 2);
    assert.ok(!repeatCheck.suggestedAlternatives.some((s) => s.familyId === "subject_centered_hero"));
    // Verify brand colors & typography are NEVER penalized in detectedPatterns
    assert.ok(repeatCheck.preservedIdentityConstants.some((c) => c.includes("#14532D")));
    assert.ok(repeatCheck.preservedIdentityConstants.some((c) => c.includes("Space Grotesk")));
    assert.ok(
      !repeatCheck.detectedPatterns.some((p) => /#14532D|Space Grotesk/i.test(p.summary)),
      "Locked brand palette/typography must never be flagged as negative repetition"
    );
  });

  it("4. Quality Rubrics & Human Authority: separates technical checks vs subjective judgments, stays advisory, supports audited human override & blocks non-admins", async () => {
    const artist = await signupCustomer("rubric-artist@keedohub.test", "artist", "Atelier Sol");
    const viewerUser = await signupCustomer("viewer-p5@keedohub.test", "artist", "Viewer Only");
    db.addWorkspaceMember(artist.workspace.id, viewerUser.user.id, "viewer", "rubric@owner");

    const adminToken = await loginAdmin();

    // Update Artist DNA with an explicit creative guardrail.
    await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        industry: "hospitality_food",
        thingsToAvoid: ["cartoonish clipart", "comic sans"],
      },
    });

    // Viewer cannot call brief-direction preview (403)
    const viewerRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/intelligence/brief-direction`, {
      method: "POST",
      token: viewerUser.token,
      body: { title: "Menu Pack", briefText: "Short" },
    });
    assert.equal(viewerRes.status, 403);

    // Editor gets client-safe brief-direction evaluation flagging avoid rule + brief depth
    const briefEval = await apiFetch(`/api/workspaces/${artist.workspace.id}/intelligence/brief-direction`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Seasonal Tasting Menu",
        briefText: "Use cartoonish clipart icons please",
        serviceType: "marketing_materials",
        format: "print_a4",
      },
    });
    assert.equal(briefEval.status, 200);
    assert.ok(briefEval.json.direction.briefReadiness.technicalRequirements.length >= 2);
    assert.ok(
      briefEval.json.direction.briefReadiness.artDirectionJudgments.some(
        (j: any) => j.id === "guardrail_avoid_check" && j.assessment === "needs_direction"
      )
    );

    // Create real request + paired job
    const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Autumn Menu Pack",
        serviceId: "marketing_materials",
        serviceName: "Marketing Kit",
        briefDetails: "Use cartoonish clipart menu badges across print A4 sheets.",
      },
    });
    assert.equal(reqRes.status, 201);
    const jobId = reqRes.json.job.id as string;

    // Customer & support cannot access admin intelligence / art-direction / override routes
    const custIntel = await apiFetch(`/api/admin/production/jobs/${jobId}/intelligence`, {
      token: artist.token,
    });
    assert.equal(custIntel.status, 403);

    const custOverride = await apiFetch(`/api/admin/production/jobs/${jobId}/rubric-override`, {
      method: "POST",
      token: artist.token,
      body: { decision: "approved_by_human", rationale: "Unauthorized" },
    });
    assert.equal(custOverride.status, 403);

    // Admin inspects intelligence (still advisory; job remains SUBMITTED, never auto-rejected)
    const adminIntel = await apiFetch(`/api/admin/production/jobs/${jobId}/intelligence`, {
      token: adminToken,
    });
    assert.equal(adminIntel.status, 200);
    assert.equal(db.getProductionJobById(jobId)?.status, "SUBMITTED", "Rubric must remain advisory and never auto-reject/approve");

    // Admin saves explicit Art Direction
    const saveDir = await apiFetch(`/api/admin/production/jobs/${jobId}/art-direction`, {
      method: "PUT",
      token: adminToken,
      body: {
        compositionFamilyId: "modular_grid_system",
        aspectRatio: "print_a4",
        rationale: "Structured modular menu hierarchy replacing clipart with editorial grid.",
        motifTags: ["menu-grid", "editorial-print"],
      },
    });
    assert.equal(saveDir.status, 200);
    assert.equal(saveDir.json.job.creativeDirection.compositionFamilyId, "modular_grid_system");

    // Admin records explicit Human Art Director Override
    const overrideRes = await apiFetch(`/api/admin/production/jobs/${jobId}/rubric-override`, {
      method: "POST",
      token: adminToken,
      body: {
        decision: "approved_by_human",
        rationale: "Creative director reviewed brief directly with restaurant owner and confirmed direction.",
      },
    });
    assert.equal(overrideRes.status, 200);
    assert.equal(overrideRes.json.intelligence.rubric.humanOverride.decision, "approved_by_human");
    assert.match(overrideRes.json.intelligence.rubric.effectiveStatus, /Approved/i);

    // Verify Admin Audit Log recorded both art direction & rubric override
    const auditRes = await apiFetch("/api/admin/audit-logs?limit=20", { token: adminToken });
    assert.equal(auditRes.status, 200);
    const actions = (auditRes.json.logs || []).map((l: any) => l.action);
    assert.ok(actions.includes("PRODUCTION_ART_DIRECTION_UPDATED"));
    assert.ok(actions.includes("PRODUCTION_RUBRIC_OVERRIDE"));

    // Verify direct unit rubric evaluation separates technical vs subjective and flags unsafe deliverable URL
    const unitRubric = evaluateCreativeQualityRubric({
      identityType: "brand",
      title: "Test Asset",
      briefText: "Comprehensive studio creative brief with clear deliverables and positioning.",
      selectedComposition: COMPOSITION_FAMILIES[0],
      compositionResult: selectCompositionDirections({ identityType: "brand", title: "Test Asset" }),
      antiRepetition: analyzeAntiRepetition({ identityType: "brand", jobs: [], assets: [], requests: [], memoryItems: [] }),
      job: {
        id: "j_unsafe",
        deliverables: [
          {
            id: "d1",
            title: "Bad SVG",
            versions: [{ id: "v1", versionNumber: 1, previewUrl: "data:image/svg+xml,<svg/>", fileUrl: "" }],
          },
        ],
      } as any,
    });
    assert.equal(
      unitRubric.technicalRequirements.find((t) => t.id === "deliverable_media_safety")?.status,
      "fail"
    );
  });

  it("5. End-to-End Integration: centralized model config, client sanitization, delivery asset tags, memory outcome capture, Cover-First non-regression & migration v5", async () => {
    // 5a. Centralized Gemini model config override & gemini-4 parameter sanitization
    assert.equal(getGeminiTextModel(), "gemini-2.5-flash");
    process.env.GEMINI_TEXT_MODEL = "gemini-4-custom-preview";
    assert.equal(getGeminiTextModel(), "gemini-4-custom-preview");
    assert.equal(getGeminiProviderSummary().activeTextModel, "gemini-4-custom-preview");
    const safeConfig = buildSafeGenerationConfig("gemini-4-custom-preview", {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      responseMimeType: "application/json",
    });
    assert.equal("temperature" in (safeConfig || {}), false);
    assert.equal("topP" in (safeConfig || {}), false);
    assert.equal(safeConfig?.responseMimeType, "application/json");

    const adminToken = await loginAdmin();
    const healthRes = await apiFetch("/api/admin/system/health", { token: adminToken });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.json.health.activeTextModel, "gemini-4-custom-preview");
    delete process.env.GEMINI_TEXT_MODEL;

    // Verify no hardcoded gemini-2.5-flash exists outside server/ai/geminiClient.ts
    const serverFilesToScan: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) serverFilesToScan.push(full);
      }
    };
    walk(path.resolve("server"));
    walk(path.resolve("src"));
    for (const file of serverFilesToScan) {
      if (file.endsWith(path.join("server", "ai", "geminiClient.ts"))) continue;
      const content = fs.readFileSync(file, "utf8");
      assert.ok(
        !content.includes("gemini-2.5-flash"),
        `Hardcoded gemini-2.5-flash found outside geminiClient.ts in ${file}`
      );
    }

    // 5b. Full Artist Release Cover-First + Art Direction -> Client Sanitization -> Approval Memory -> Library Asset Tagging
    const artist = await signupCustomer("e2e-artist@keedohub.test", "artist", "Kofi Echo");
    const blockedCreate = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: { title: "Velvet Horizon", artistName: "Kofi Echo", releaseType: "Single", targetReleaseDate: "2027-07-01" },
    });
    assert.equal(blockedCreate.status, 400);
    assert.equal(blockedCreate.json.code, "RELEASE_CORE_ASSETS_REQUIRED");

    const seededDraft = db.createRelease(artist.workspace.id, {
      title: "Velvet Horizon",
      artistName: "Kofi Echo",
      releaseType: "Single",
      releaseDate: "2027-07-01",
      genre: "Afro-Soul",
      status: "planning",
    });
    const releaseId = seededDraft.id as string;

    // Cover-First guard (Phase 3 non-regression): downstream promo blocked 409 before cover is approved
    const blockedPromo = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "TikTok Teaser Reels",
        serviceId: "motion_visualizer",
        serviceName: "Motion Visualizer",
        releaseId,
        briefDetails: "Teaser reels before cover art is locked.",
      },
    });
    assert.equal(blockedPromo.status, 409);

    // Create Milestone 1 Cover request
    const coverReq = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Velvet Horizon Single Cover Artwork",
        serviceId: "cover_artwork",
        serviceName: "Cover Artwork",
        releaseId,
        briefDetails: "Intimate atmospheric silhouette framed in negative space minimalist composition.",
      },
    });
    assert.equal(coverReq.status, 201);
    const coverJobId = coverReq.json.job.id as string;

    // Admin assigns composition family + human override
    await apiFetch(`/api/admin/production/jobs/${coverJobId}/art-direction`, {
      method: "PUT",
      token: adminToken,
      body: {
        compositionFamilyId: "negative_space_minimal",
        aspectRatio: "1:1",
        rationale: "Generous negative space honors Afro-Soul restraint.",
        motifTags: ["velvet-horizon", "minimal-framing"],
      },
    });
    await apiFetch(`/api/admin/production/jobs/${coverJobId}/rubric-override`, {
      method: "POST",
      token: adminToken,
      body: {
        decision: "override_warnings",
        rationale: "Art director confirmed single direction.",
      },
    });

    // Client endpoint must NEVER leak intelligenceSnapshot, humanOverride, creativeDirection.selectedBy, or internalNotes
    const clientJobsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs`, {
      token: artist.token,
    });
    assert.equal(clientJobsRes.status, 200);
    const clientJob = clientJobsRes.json.jobs.find((j: any) => j.id === coverJobId);
    assert.equal(clientJob.intelligenceSnapshot, undefined);
    assert.equal(clientJob.internalNotes, undefined);
    assert.equal(clientJob.assignedAdminId, undefined);
    assert.equal(clientJob.creativeDirection?.compositionFamilyId, "negative_space_minimal");
    assert.equal(clientJob.creativeDirection?.selectedBy, undefined);

    // Admin uploads client review version -> client requests revision (captures inferred revision memory) -> admin uploads v2 -> client approves (captures confirmed memory) -> finalize delivery
    await apiFetch(`/api/admin/production/jobs/${coverJobId}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "IN_PRODUCTION" },
    });
    const jobObj = db.getProductionJobById(coverJobId)!;
    const delivId = jobObj.deliverables[0].id;
    await apiFetch(`/api/admin/production/jobs/${coverJobId}/deliverables/${delivId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Cover v1",
        previewUrl: "https://cdn.example.com/velvet-v1.png",
        fileUrl: "https://cdn.example.com/velvet-v1.png",
        status: "client_review",
      },
    });

    const revRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${coverJobId}/revision`, {
      method: "POST",
      token: artist.token,
      body: { reason: "Increase top margin headroom", requestedChanges: "Give typography more breathing room" },
    });
    assert.equal(revRes.status, 201);

    await apiFetch(`/api/admin/production/jobs/${coverJobId}/deliverables/${delivId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Cover v2 Master",
        previewUrl: "https://cdn.example.com/velvet-v2.png",
        fileUrl: "https://cdn.example.com/velvet-v2.png",
        status: "client_review",
      },
    });
    const approveRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${coverJobId}/approve`, {
      method: "POST",
      token: artist.token,
      body: { deliverableId: delivId, versionNumber: 2, note: "Love the negative space margin" },
    });
    assert.equal(approveRes.status, 200);

    const deliverRes = await apiFetch(`/api/admin/production/jobs/${coverJobId}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { note: "Final master cover delivered" },
    });
    assert.equal(deliverRes.status, 201);
    const deliveredAsset = deliverRes.json.createdAssets[0];
    assert.equal(deliveredAsset.metadata.compositionFamilyId, "negative_space_minimal");
    assert.ok(deliveredAsset.tags.includes("composition:negative_space_minimal"));
    assert.equal(deliveredAsset.metadata.intelligenceSnapshot, undefined);

    // Check production outcome memories were captured cleanly (1 revision inferred, 1 approval confirmed)
    const postDeliveryMem = MemoryRetrievalService.retrieve(artist.workspace.id, {
      identityType: "artist",
      entityType: "release",
      entityId: releaseId,
      query: "negative space margin cover",
    });
    assert.ok(postDeliveryMem.confirmedItems.some((i) => i.memory.tags.includes("approval_outcome")));
    assert.ok(postDeliveryMem.inferredItems.some((i) => i.memory.tags.includes("revision_feedback")));

    // Verify Creative Brain grounded response incorporates composition family & anti-repetition without silent request creation
    const initialReqs = db.getCreativeRequests(artist.workspace.id).length;
    const brainRes = await apiFetch("/api/ai/creative-brain", {
      method: "POST",
      token: artist.token,
      body: {
        workspaceId: artist.workspace.id,
        message: "What visual composition direction fits my Velvet Horizon rollout next?",
      },
    });
    assert.equal(brainRes.status, 200);
    assert.equal(db.getCreativeRequests(artist.workspace.id).length, initialReqs, "Advisory Brain call must not silently create requests");

    // Verify Migration v5 idempotency + backfilling delivered assets stripped of composition metadata
    const storedAsset = db.getAssets(artist.workspace.id).find((a) => a.id === deliveredAsset.id)!;
    delete storedAsset.metadata.compositionFamilyId;
    delete storedAsset.metadata.compositionFamilyName;
    const migRun1 = runDomainMigrations((db as any).data);
    assert.ok(migRun1.version >= 5);
    assert.equal(
      db.getAssets(artist.workspace.id).find((a) => a.id === deliveredAsset.id)?.metadata?.compositionFamilyId,
      "negative_space_minimal"
    );
    const migRun2 = runDomainMigrations((db as any).data);
    assert.equal(migRun2.version, migRun1.version);
    assert.equal(migRun2.appliedSteps.length, 0, "Second migration run must be strictly idempotent");
  });
});
