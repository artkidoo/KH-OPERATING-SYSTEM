import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase4-test-"));
const tempDbPath = path.join(tempDir, "test_phase4_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p4@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;

// Domain functions
let normalizeBrandIndustry: typeof import("../server/domain/brandCreativeOS").normalizeBrandIndustry;
let getIndustryDefinition: typeof import("../server/domain/brandCreativeOS").getIndustryDefinition;
let BRAND_INDUSTRIES: typeof import("../server/domain/brandCreativeOS").BRAND_INDUSTRIES;
let MOMENT_CATEGORIES: typeof import("../server/domain/brandCreativeOS").MOMENT_CATEGORIES;
let validateBrandMomentDate: typeof import("../server/domain/brandCreativeOS").validateBrandMomentDate;
let isValidBrandMomentTransition: typeof import("../server/domain/brandCreativeOS").isValidBrandMomentTransition;
let extractBrandTokenSnapshot: typeof import("../server/domain/brandCreativeOS").extractBrandTokenSnapshot;
let buildGroundedBrandRequestBrief: typeof import("../server/domain/brandCreativeOS").buildGroundedBrandRequestBrief;
let sanitizeJobForClient: typeof import("../server/domain/brandCreativeOS").sanitizeJobForClient;
let buildBrandCreativePlan: typeof import("../server/domain/brandCreativeOS").buildBrandCreativePlan;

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

describe("KeedoHub Phase 4 — Brand Creative Department OS", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const domainMod = await import("../server/domain/brandCreativeOS");
    normalizeBrandIndustry = domainMod.normalizeBrandIndustry;
    getIndustryDefinition = domainMod.getIndustryDefinition;
    BRAND_INDUSTRIES = domainMod.BRAND_INDUSTRIES;
    MOMENT_CATEGORIES = domainMod.MOMENT_CATEGORIES;
    validateBrandMomentDate = domainMod.validateBrandMomentDate;
    isValidBrandMomentTransition = domainMod.isValidBrandMomentTransition;
    extractBrandTokenSnapshot = domainMod.extractBrandTokenSnapshot;
    buildGroundedBrandRequestBrief = domainMod.buildGroundedBrandRequestBrief;
    sanitizeJobForClient = domainMod.sanitizeJobForClient;
    buildBrandCreativePlan = domainMod.buildBrandCreativePlan;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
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
    await db.shutdown();
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Canonical 11-Industry Taxonomy & Fuzzy Normalization", () => {
    // Exactly 11 canonical industries
    assert.equal(BRAND_INDUSTRIES.length, 11);
    const industryIds = BRAND_INDUSTRIES.map((i) => i.id);
    assert.ok(industryIds.includes("restaurant_hospitality"));
    assert.ok(industryIds.includes("fashion_retail"));
    assert.ok(industryIds.includes("beauty_wellness"));
    assert.ok(industryIds.includes("real_estate"));
    assert.ok(industryIds.includes("professional_services"));
    assert.ok(industryIds.includes("technology_saas"));
    assert.ok(industryIds.includes("education_coaching"));
    assert.ok(industryIds.includes("events_entertainment"));
    assert.ok(industryIds.includes("automotive"));
    assert.ok(industryIds.includes("creator_media"));
    assert.ok(industryIds.includes("general_business"));

    // Every industry contains comprehensive metadata
    for (const def of BRAND_INDUSTRIES) {
      assert.ok(def.id);
      assert.ok(def.label);
      assert.ok(Array.isArray(def.typicalSubIndustries) && def.typicalSubIndustries.length > 0);
      assert.ok(Array.isArray(def.priorityKitIds) && def.priorityKitIds.length > 0);
      assert.ok(Array.isArray(def.recommendedServices) && def.recommendedServices.length > 0);
      assert.ok(Array.isArray(def.typicalMoments) && def.typicalMoments.length > 0);
      assert.ok(Array.isArray(def.opportunityTemplates) && def.opportunityTemplates.length > 0);
    }

    // Direct key matches & alias resolution
    assert.equal(normalizeBrandIndustry("restaurant_hospitality"), "restaurant_hospitality");
    assert.equal(normalizeBrandIndustry("hospitality"), "restaurant_hospitality");
    assert.equal(normalizeBrandIndustry("fashion"), "fashion_retail");
    assert.equal(normalizeBrandIndustry("tech_saas"), "technology_saas");
    assert.equal(normalizeBrandIndustry("technology_saas"), "technology_saas");
    assert.equal(normalizeBrandIndustry("tech-saas"), "technology_saas");

    // Industry aliases resolution
    assert.equal(normalizeBrandIndustry("restaurant"), "restaurant_hospitality");
    assert.equal(normalizeBrandIndustry("hotel & bar"), "restaurant_hospitality");
    assert.equal(normalizeBrandIndustry("streetwear brand"), "fashion_retail");
    assert.equal(normalizeBrandIndustry("skincare"), "beauty_wellness");
    assert.equal(normalizeBrandIndustry("cosmetics & salon"), "beauty_wellness");
    assert.equal(normalizeBrandIndustry("realtor brokerage"), "real_estate");
    assert.equal(normalizeBrandIndustry("accounting / law"), "professional_services");
    assert.equal(normalizeBrandIndustry("saas platform"), "technology_saas");
    assert.equal(normalizeBrandIndustry("online academy tutor"), "education_coaching");
    assert.equal(normalizeBrandIndustry("music festival"), "events_entertainment");
    assert.equal(normalizeBrandIndustry("car dealership"), "automotive");
    assert.equal(normalizeBrandIndustry("youtube creator podcast"), "creator_media");

    // Safe fallback to general_business for unknown, blank, or null
    assert.equal(normalizeBrandIndustry("unknown bespoke trade"), "general_business");
    assert.equal(normalizeBrandIndustry(""), "general_business");
    assert.equal(normalizeBrandIndustry(null as any), "general_business");
    assert.equal(normalizeBrandIndustry(undefined), "general_business");

    // getIndustryDefinition returns definition or fallback
    const techDef = getIndustryDefinition("technology_saas");
    assert.equal(techDef.id, "technology_saas");
    const fallbackDef = getIndustryDefinition("invalid_industry_key" as any);
    assert.equal(fallbackDef.id, "general_business");
  });

  it("2. Brand Moment Date Validation and State Machine Transition Rules", () => {
    // Date validation
    assert.equal(validateBrandMomentDate("2027-05-15").ok, true);
    assert.equal(validateBrandMomentDate("2027-02-30").ok, false, "Feb 30th must be rejected");
    assert.equal(validateBrandMomentDate("2105-01-01").ok, false, "Dates beyond 2099 must be rejected");
    assert.equal(validateBrandMomentDate("invalid-string").ok, false);
    assert.equal(validateBrandMomentDate("", { required: true }).ok, false);

    // State machine transitions
    // Allowed from pending
    assert.ok(isValidBrandMomentTransition("pending", "in-progress", { targetDate: "2027-05-01" }).allowed);
    assert.ok(isValidBrandMomentTransition("pending", "achieved", { targetDate: "2027-05-01" }).allowed);
    assert.ok(isValidBrandMomentTransition("pending", "postponed", { targetDate: "2027-06-01", postponedReason: "Supplier delay" }).allowed);
    assert.ok(isValidBrandMomentTransition("pending", "cancelled", { targetDate: "2027-05-01" }).allowed);

    // Blocked: Cannot cancel an already achieved moment
    const cancelAchieved = isValidBrandMomentTransition("achieved", "cancelled", { targetDate: "2027-05-01" });
    assert.equal(cancelAchieved.allowed, false);
    assert.ok(cancelAchieved.reason?.includes("Achieved"));

    // Blocked: Cannot jump directly from cancelled to achieved without rescheduling
    const cancelToAchieved = isValidBrandMomentTransition("cancelled", "achieved", { targetDate: "2027-05-01" });
    assert.equal(cancelToAchieved.allowed, false);

    // Allowed: Cancelled moment can be reactivated to pending/in-progress when a new future date is supplied
    const reactivate = isValidBrandMomentTransition("cancelled", "pending", { targetDate: "2027-08-01" });
    assert.ok(reactivate.allowed);
  });

  it("3. Identity Isolation — Workspace Guardrails Between Brand and Artist", async () => {
    const brandUser = await signupCustomer("brand_iso@keedohub.test", "brand", "Lumina Apparel");
    const artistUser = await signupCustomer("artist_iso@keedohub.test", "artist", "Solar Void");

    const brandWsId = brandUser.workspace.id;
    const artistWsId = artistUser.workspace.id;

    // Brand workspace is blocked from calling Artist Release OS routes
    const artistReleaseCall = await apiFetch(`/api/workspaces/${brandWsId}/releases`, {
      method: "POST",
      token: brandUser.token,
      body: {
        title: "Disallowed Single",
        artistName: "Lumina",
        releaseType: "Single",
        releaseDate: "2027-06-01",
      },
    });
    assert.equal(artistReleaseCall.status, 403);
    assert.equal(artistReleaseCall.json.expectedIdentity, "artist");

    // Artist workspace is blocked from calling Brand Creative OS routes
    const brandPlanCall = await apiFetch(`/api/workspaces/${artistWsId}/brand-os/plan`, {
      token: artistUser.token,
    });
    assert.equal(brandPlanCall.status, 403);
    assert.equal(brandPlanCall.json.expectedIdentity, "brand");

    const brandMomentsCall = await apiFetch(`/api/workspaces/${artistWsId}/brand-os/moments`, {
      method: "POST",
      token: artistUser.token,
      body: {
        title: "Disallowed Brand Moment",
        targetDate: "2027-06-01",
        momentCategory: "product_launch",
      },
    });
    assert.equal(brandMomentsCall.status, 403);

    const brandOppCall = await apiFetch(`/api/workspaces/${artistWsId}/brand-os/opportunities/opp_123/decision`, {
      method: "POST",
      token: artistUser.token,
      body: {
        decision: "plan",
      },
    });
    assert.equal(brandOppCall.status, 403);
  });

  it("4. Brand Moments CRUD, Category Classification & Completed State Sync", async () => {
    const brand = await signupCustomer("brand_moments@keedohub.test", "brand", "Apex Hospitality");
    const wsId = brand.workspace.id;

    // 1. Create a business moment
    const createRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Summer Terrace Reopening",
        momentCategory: "seasonal",
        targetDate: "2027-06-15",
        recurrence: "annual",
        description: "Annual reopening of our rooftop cocktail terrace and garden lounge",
      },
    });
    assert.equal(createRes.status, 201, `Failed to create moment: ${JSON.stringify(createRes.json)}`);
    const moment = createRes.json.moment;
    assert.equal(moment.title, "Summer Terrace Reopening");
    assert.equal(moment.momentCategory, "seasonal");
    assert.equal(moment.recurrence, "annual");
    assert.equal(moment.status, "pending");
    assert.equal(moment.completed, false);
    const momentId = moment.id;

    // 2. Reject invalid moment date
    const badDateRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Invalid Date Moment",
        targetDate: "2027-02-30",
        momentCategory: "product_launch",
      },
    });
    assert.equal(badDateRes.status, 400);

    // 3. Postpone the moment (state transition to postponed with reason and new date)
    const postponeRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments/${momentId}`, {
      method: "PATCH",
      token: brand.token,
      body: {
        status: "postponed",
        targetDate: "2027-07-01",
        postponedReason: "Terrace renovation permit delay",
      },
    });
    assert.equal(postponeRes.status, 200);
    assert.equal(postponeRes.json.moment.status, "postponed");
    assert.equal(postponeRes.json.moment.targetDate, "2027-07-01");
    assert.equal(postponeRes.json.moment.previousTargetDate, "2027-06-15");
    assert.equal(postponeRes.json.moment.postponedReason, "Terrace renovation permit delay");
    assert.equal(postponeRes.json.moment.completed, false);

    // 4. Transition to in-progress
    const progressRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments/${momentId}`, {
      method: "PATCH",
      token: brand.token,
      body: {
        status: "in-progress",
      },
    });
    assert.equal(progressRes.status, 200);
    assert.equal(progressRes.json.moment.status, "in-progress");
    assert.equal(progressRes.json.moment.completed, false);

    // 5. Mark as achieved -> completed boolean MUST automatically sync to true
    const achieveRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments/${momentId}`, {
      method: "PATCH",
      token: brand.token,
      body: {
        status: "achieved",
      },
    });
    assert.equal(achieveRes.status, 200);
    assert.equal(achieveRes.json.moment.status, "achieved");
    assert.equal(achieveRes.json.moment.completed, true);

    // 6. Block illegal transition: Cannot cancel an achieved moment
    const cancelRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments/${momentId}`, {
      method: "PATCH",
      token: brand.token,
      body: {
        status: "cancelled",
      },
    });
    assert.equal(cancelRes.status, 400);
    assert.equal(cancelRes.json.code, "ILLEGAL_STATUS_TRANSITION");

    // 7. Verify listing via Brand OS endpoint
    const listRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      token: brand.token,
    });
    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listRes.json.moments));
    assert.ok(listRes.json.moments.some((m: any) => m.id === momentId));

    // 8. Delete moment
    const deleteRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments/${momentId}`, {
      method: "DELETE",
      token: brand.token,
    });
    assert.equal(deleteRes.status, 200);
    assert.equal(deleteRes.json.deleted, true);
  });

  it("5. Brand Token Snapshot Extraction, Brand Core / DNA Hardening & Grounded Creative Briefs", async () => {
    const brand = await signupCustomer("brand_tokens@keedohub.test", "brand", "Elysian Skincare");
    const wsId = brand.workspace.id;

    // 1. Immutable identityType protection on brand-core PUT/PATCH
    const changeIdentityRes = await apiFetch(`/api/workspaces/${wsId}/brand-core`, {
      method: "PATCH",
      token: brand.token,
      body: {
        identityType: "artist",
      },
    });
    assert.equal(changeIdentityRes.status, 403);

    // 2. Reject unsafe URL schemes on brand assets
    const unsafeLogoRes = await apiFetch(`/api/workspaces/${wsId}/brand-core`, {
      method: "PATCH",
      token: brand.token,
      body: {
        visualTokens: {
          logoUrl: "javascript:alert(1)",
        },
      },
    });
    assert.equal(unsafeLogoRes.status, 400);

    // 3. Update Brand Core with canonical tokens
    const updateCoreRes = await apiFetch(`/api/workspaces/${wsId}/brand-core`, {
      method: "PATCH",
      token: brand.token,
      body: {
        industry: "beauty",
        subIndustry: "Organic Clinical Skincare",
        brandVoice: {
          tone: "Botanical, scientific, serene, high-elegance",
          archetype: "The Healer-Alchemist",
          preferredTerms: ["bio-active", "cold-pressed botanical", "barrier repair", "dewy finish"],
          thingsToAvoid: ["harsh chemicals", "instant miracle claims", "aggressive urgency"],
        },
        visualTokens: {
          logoUrl: "https://cdn.example.com/elysian-logo.png",
          colorPalette: ["#1C2A24", "#F4EBE1", "#C5A880", "#4A6B5D"],
          primaryFont: "Cormorant Garamond",
          secondaryFont: "Inter",
        },
        positioning: {
          positioningStatement: "Wild-harvested cold-pressed skincare rooted in clinical barrier repair.",
          differentiator: "Proprietary fermented alpine botanical complex",
        },
        audience: {
          primaryICP: "Mindful luxury consumers aged 28-48 prioritizing ingredient integrity.",
        },
      },
    });
    assert.equal(updateCoreRes.status, 200);

    // 4. Update Brand DNA record
    const updateDnaRes = await apiFetch(`/api/workspaces/${wsId}/brand-dna`, {
      method: "PATCH",
      token: brand.token,
      body: {
        industry: "beauty",
        mission: "Restore skin vitality through botanical alchemy",
        aestheticStyle: "Minimalist apothecary chic with muted sage and gold foil accents",
      },
    });
    assert.equal(updateDnaRes.status, 200);

    // 5. Test extractBrandTokenSnapshot directly
    const dbCore = db.getBrandCore(wsId);
    const dbDna = db.getBrandDNA(wsId);
    const snapshot = extractBrandTokenSnapshot(dbCore, dbDna);

    assert.equal(snapshot.industry, "beauty_wellness");
    assert.equal(snapshot.logoUrl, "https://cdn.example.com/elysian-logo.png");
    assert.ok(snapshot.primaryColor);
    assert.ok(snapshot.headingFont);
    assert.ok(snapshot.preferredTerms.includes("bio-active"));
    assert.ok(snapshot.thingsToAvoid.includes("harsh chemicals"));
    assert.ok(snapshot.positioning.includes("Wild-harvested"));
    assert.ok(snapshot.audience.includes("Mindful luxury consumers"));

    // 6. Test buildGroundedBrandRequestBrief
    const brief = buildGroundedBrandRequestBrief({
      rawBrief: "Summer Botanical Serum Campaign Kit: Hero visual assets and social carousels for the new alpine mist launch",
      tokens: snapshot,
    });
    assert.ok(brief.enrichedBrief.includes("Brand:"));
    assert.ok(brief.enrichedBrief.includes(snapshot.headingFont));
    assert.ok(brief.enrichedBrief.includes("bio-active"));
    assert.ok(brief.enrichedBrief.includes("harsh chemicals"));
  });

  it("6. Brand Creative Plan & Opportunities Engine with Decision State Machine", async () => {
    const brand = await signupCustomer("brand_plan@keedohub.test", "brand", "Forge Cloud Systems");
    const wsId = brand.workspace.id;

    // Update Brand Core to tech_saas
    await apiFetch(`/api/workspaces/${wsId}/brand-core`, {
      method: "PATCH",
      token: brand.token,
      body: {
        industry: "tech_saas",
        subIndustry: "Developer Infrastructure",
        positioning: {
          positioningStatement: "Next-generation distributed edge cache for real-time web applications.",
        },
      },
    });

    // Create a product
    db.createProduct(wsId, {
      name: "Forge Edge HyperCache",
      tagline: "Sub-millisecond global key-value store",
      targetAudience: "Engineering leads and system architects",
    });

    // Create a product launch moment
    await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "HyperCache v2.0 GA Launch",
        momentCategory: "product_launch",
        targetDate: "2027-09-01",
      },
    });

    // 1. Fetch live Brand Creative Plan
    const planRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/plan`, {
      token: brand.token,
    });
    assert.equal(planRes.status, 200);
    const plan = planRes.json.plan;

    assert.equal(plan.industry, "technology_saas");
    assert.ok(Array.isArray(plan.opportunities) && plan.opportunities.length > 0);
    assert.ok(Array.isArray(plan.kits) && plan.kits.length > 0);
    assert.ok(Array.isArray(plan.moments) && plan.moments.length > 0);
    assert.ok(typeof plan.stats.totalOpportunities === "number" || typeof plan.stats.suggested === "number");

    // Industry kits should prioritize technology_saas kits
    const topKit = plan.kits[0];
    assert.ok(topKit.recommendedRank <= 3);

    // Pick an opportunity from the plan
    const opp = (plan.creativeOpportunities || plan.opportunities)[0];
    const oppKey = opp.key || opp.id;
    assert.ok(oppKey);
    assert.ok(["suggested_opportunity", "open"].includes(opp.status));

    // 2. Decision: "plan" updates status to planned
    const planOppRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: brand.token,
      body: {
        decision: "plan",
        notes: "Scheduled for Q3 sprint",
      },
    });
    assert.equal(planOppRes.status, 200);
    assert.equal(planOppRes.json.opportunity.status, "planned");

    // 3. Decision: "defer" updates status to deferred
    const deferOppRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: brand.token,
      body: {
        decision: "defer",
      },
    });
    assert.equal(deferOppRes.status, 200);
    assert.equal(deferOppRes.json.opportunity.status, "deferred");

    // 4. Decision: "dismiss" updates status to dismissed
    const dismissOppRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: brand.token,
      body: {
        decision: "dismiss",
      },
    });
    assert.equal(dismissOppRes.status, 200);
    assert.equal(dismissOppRes.json.opportunity.status, "dismissed");

    // 5. Decision: "restore" restores status to open / suggested_opportunity
    const restoreOppRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: brand.token,
      body: {
        decision: "restore",
      },
    });
    assert.equal(restoreOppRes.status, 200);
    assert.ok(["open", "suggested_opportunity"].includes(restoreOppRes.json.opportunity.status));

    // 6. Decision: "pursue" commissions a studio creative request and production job with brand token snapshot attached
    const pursueRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: brand.token,
      body: {
        decision: "pursue",
      },
    });
    assert.equal(pursueRes.status, 200);
    assert.ok(["commissioned", "requested"].includes(pursueRes.json.opportunity.status));
    assert.ok(pursueRes.json.creativeRequest?.id || pursueRes.json.request?.id);
    assert.ok(pursueRes.json.productionJob?.id || pursueRes.json.job?.id);

    // Verify token snapshot and opportunity link on the creative request
    const createdReq = pursueRes.json.creativeRequest || pursueRes.json.request;
    assert.equal(createdReq.brandOpportunityKey, oppKey);
    assert.ok(createdReq.brandTokenSnapshot);
    assert.equal(createdReq.brandTokenSnapshot.industry, "technology_saas");

    // 7. Duplicate commission guard: Calling pursue again returns 409 Conflict
    const dupRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: brand.token,
      body: {
        decision: "pursue",
      },
    });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.json.code, "DUPLICATE_ACTIVE_OPPORTUNITY_REQUEST");
  });

  it("7. Commission Conflict Guard — Cannot Commission Opportunities Linked to Cancelled Moments", async () => {
    const brand = await signupCustomer("brand_conflict@keedohub.test", "brand", "Velox Logistics");
    const wsId = brand.workspace.id;

    // Create a moment and cancel it
    const momentRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Cancelled Regional Expansion",
        momentCategory: "product_launch",
        targetDate: "2027-10-01",
      },
    });
    assert.equal(momentRes.status, 201);
    const momentId = momentRes.json.moment.id;

    await apiFetch(`/api/workspaces/${wsId}/brand-os/moments/${momentId}`, {
      method: "PATCH",
      token: brand.token,
      body: {
        status: "cancelled",
      },
    });

    // Fetch plan and pick an opportunity key
    const planRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/plan`, {
      token: brand.token,
    });
    const opp = (planRes.json.plan.creativeOpportunities || planRes.json.plan.opportunities)[0];
    const oppKey = opp.key || opp.id;

    // Attempt to pursue an opportunity linked to this cancelled moment
    const pursueRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: brand.token,
      body: {
        decision: "pursue",
        momentId,
      },
    });
    assert.equal(pursueRes.status, 400);
    assert.equal(pursueRes.json.code, "CANCELLED_MOMENT_COMMISSION_BLOCKED");
  });

  it("8. Production Job Client Sanitization (Strict Least-Privilege & Version Pruning)", async () => {
    const brand = await signupCustomer("brand_sanitization@keedohub.test", "brand", "Kinfolk Roasters");
    const wsId = brand.workspace.id;
    const adminToken = await loginAdmin();

    // 1. Create a production job as admin with sensitive internal fields and deliverables
    const job = db.createProductionJob(wsId, {
      title: "Holiday Coffee Packaging System",
      stage: "in_review",
      status: "in_review",
      assignedAdminId: "admin_internal_agent_007",
      internalNotes: "CONFIDENTIAL: Client is sensitive to pricing; margin target is 45%",
      deliverables: [
        {
          id: "del_client_v1",
          name: "Packaging Final Proof",
          category: "print_packaging",
          format: "PDF",
          fileUrl: "https://cdn.example.com/client-proof-v1.pdf",
          downloadUrl: "https://cdn.example.com/client-proof-v1.pdf",
          status: "ready_for_review",
          version: 1,
          clientFeedback: "Looks great, please adjust the barcode placement",
        },
        {
          id: "del_internal_draft",
          name: "Unfinished Rough Layer Work",
          category: "source_files",
          format: "PSD",
          fileUrl: "https://cdn.example.com/internal-rough.psd",
          status: "internal",
          version: 2,
          internalComments: "DO NOT SHOW CLIENT - missing color correction",
        },
        {
          id: "del_internal_qa",
          name: "Color Check Intermediate",
          category: "print_packaging",
          format: "TIFF",
          fileUrl: "https://cdn.example.com/internal-qa.tiff",
          status: "internal_review",
          version: 3,
        },
      ],
    });

    assert.ok(job.id);

    // 2. Client calls GET /workspaces/:workspaceId/production-jobs
    const clientJobsRes = await apiFetch(`/api/workspaces/${wsId}/production-jobs`, {
      token: brand.token,
    });
    assert.equal(clientJobsRes.status, 200);
    const clientJob = clientJobsRes.json.jobs.find((j: any) => j.id === job.id);
    assert.ok(clientJob, "Job should be visible to client");

    // Internal notes and assigned admin ID MUST be stripped
    assert.equal(clientJob.internalNotes, undefined, "internalNotes must be omitted for clients");
    assert.equal(clientJob.assignedAdminId, undefined, "assignedAdminId must be omitted for clients");

    // Deliverables with status 'internal' or 'internal_review' MUST be pruned
    assert.equal(clientJob.deliverables.length, 1, "Only client-facing deliverables must be shown");
    assert.equal(clientJob.deliverables[0].id, "del_client_v1");
    assert.equal(clientJob.deliverables[0].status, "ready_for_review");

    // 3. Admin calls GET /admin/production/jobs
    const adminJobsRes = await apiFetch("/api/admin/production/jobs", {
      token: adminToken,
    });
    assert.equal(adminJobsRes.status, 200);
    const adminJob = adminJobsRes.json.jobs.find((j: any) => j.id === job.id);
    assert.ok(adminJob, "Job must be visible to admin");

    // Admin MUST see complete internal details
    assert.equal(adminJob.internalNotes, "CONFIDENTIAL: Client is sensitive to pricing; margin target is 45%");
    assert.equal(adminJob.assignedAdminId, "admin_internal_agent_007");
    assert.equal(adminJob.deliverables.length, 3, "Admin sees all 3 deliverable versions including internal review");
  });

  it("9. Grounded AI Strategy Recommendations & Deterministic Fallback", async () => {
    const brand = await signupCustomer("brand_ai@keedohub.test", "brand", "Nova Fitness");
    const wsId = brand.workspace.id;

    // Set brand DNA
    await apiFetch(`/api/workspaces/${wsId}/brand-core`, {
      method: "PATCH",
      token: brand.token,
      body: {
        industry: "general_business",
        subIndustry: "Boutique Group Fitness",
        positioning: {
          positioningStatement: "High-intensity functional training with community-first coaching.",
        },
      },
    });

    // Request AI strategy recommendations via Brand OS endpoint
    const aiRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/ai-recommendations`, {
      method: "POST",
      token: brand.token,
      body: {
        focusArea: "summer membership drive",
      },
    });

    assert.equal(aiRes.status, 200);
    assert.equal(aiRes.json.success, true);
    assert.ok(aiRes.json.recommendation);
    assert.ok(aiRes.json.recommendation.statusSummary);
    assert.ok(Array.isArray(aiRes.json.recommendation.topOpportunities));
    assert.ok(aiRes.json.recommendation.immediateAction);
    assert.ok(Array.isArray(aiRes.json.recommendation.productionGuidelines));
    assert.equal(aiRes.json.industry, "general_business");
  });

  it("10. Brand OS Taxonomy Endpoint Returns Complete 11-Industry Catalog", async () => {
    const brand = await signupCustomer("brand_tax@keedohub.test", "brand", "Taxonomy Test Co");
    const wsId = brand.workspace.id;

    const taxRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/taxonomy`, {
      token: brand.token,
    });
    assert.equal(taxRes.status, 200);
    assert.equal(taxRes.json.totalIndustries, 11);
    assert.ok(Array.isArray(taxRes.json.industries));
    assert.equal(taxRes.json.industries.length, 11);
    assert.ok(Array.isArray(taxRes.json.momentCategories));
    assert.equal(taxRes.json.momentCategories.length, MOMENT_CATEGORIES.length);
  });

  it("11. Brand DNA Normalization, Immutable Field Protection & Bidirectional BrandCore Sync", async () => {
    const brand = await signupCustomer("brand_dna_sync@keedohub.test", "brand", "Verdant Botanicals");
    const wsId = brand.workspace.id;

    // 1. Update Brand DNA directly with Phase 4 tokens
    const patchDnaRes = await apiFetch(`/api/workspaces/${wsId}/brand-dna`, {
      method: "PATCH",
      token: brand.token,
      body: {
        identity: "Verdant Atelier",
        businessCategory: "beauty",
        subIndustry: "Refillable Apothecary",
        geographicMarket: "London & Paris",
        tagline: "Botanicals without waste",
        primaryColor: "#1B4332",
        secondaryColor: "#D8F3DC",
        accentColor: "#B7E4C7",
        headingFont: "Fraunces",
        bodyFont: "Plus Jakarta Sans",
        logoUrl: "https://cdn.example.com/verdant-mark.png",
        preferredTerms: "refillable ritual, cold-infused",
        thingsToAvoid: ["synthetic fragrance", "fast discount"],
      },
    });
    assert.equal(patchDnaRes.status, 200);
    assert.equal(patchDnaRes.json.brandDNA.canonicalIndustry, "beauty_wellness");

    // 2. Brand Core should reflect synced Brand DNA fields cleanly
    const syncedCore = db.getBrandCore(wsId);
    assert.ok(syncedCore);
    assert.equal(syncedCore.tagline, "Botanicals without waste");
    assert.equal(syncedCore.subIndustry, "Refillable Apothecary");
    assert.equal(syncedCore.geographicMarket, "London & Paris");
    assert.equal(syncedCore.logoAssets?.primaryLogoUrl, "https://cdn.example.com/verdant-mark.png");
    assert.equal(syncedCore.colorPalette?.[0]?.hex, "#1B4332");
    assert.equal(syncedCore.typographyPairing?.heading, "Fraunces");

    // 3. Updating Brand Core syncs back to Brand DNA without clobbering
    await apiFetch(`/api/workspaces/${wsId}/brand-core`, {
      method: "PATCH",
      token: brand.token,
      body: {
        tagline: "Refillable Luxury Care",
        geographicMarket: "Europe & UK",
      },
    });
    const updatedDna = db.getBrandDNA(wsId);
    assert.ok(updatedDna);
    assert.equal(updatedDna.tagline, "Refillable Luxury Care");
    assert.equal(updatedDna.geographicMarket, "Europe & UK");

    // 4. Attempting to spoof immutable fields on updateBrandDNA strips them cleanly
    const forgedDna = db.updateBrandDNA(wsId, {
      workspaceId: "ws_forged",
      identityType: "artist",
      tagline: "Still Verdant",
    } as any);
    assert.equal(forgedDna.workspaceId, wsId);
    assert.equal(forgedDna.tagline, "Still Verdant");
  });

  it("12. RBAC Viewer & Cross-Tenant Isolation on Brand OS & AI Endpoints", async () => {
    const owner = await signupCustomer("brand_rbac_owner@keedohub.test", "brand", "Atlas Architecture");
    const viewer = await signupCustomer("brand_rbac_viewer@keedohub.test", "brand", "Viewer Co");
    const wsId = owner.workspace.id;

    // Add viewer as read-only member of owner's workspace
    db.addWorkspaceMember(wsId, {
      userId: viewer.user.id,
      email: viewer.user.email,
      name: viewer.user.fullName,
      role: "viewer",
      status: "active",
    });

    // Viewer can read Brand OS plan & taxonomy
    const viewerReadRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/plan`, { token: viewer.token });
    assert.equal(viewerReadRes.status, 200);

    // Viewer CANNOT create moments, decide opportunities, or trigger AI recommendations (403)
    const viewerMomentRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      method: "POST",
      token: viewer.token,
      body: { title: "Unauthorized Moment", targetDate: "2027-08-01", momentCategory: "promotion" },
    });
    assert.equal(viewerMomentRes.status, 403);

    const oppKey = (viewerReadRes.json.plan.creativeOpportunities || [])[0]?.key || "brand-foundation-identity";
    const viewerOppRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${oppKey}/decision`, {
      method: "POST",
      token: viewer.token,
      body: { decision: "plan" },
    });
    assert.equal(viewerOppRes.status, 403);

    const viewerAiRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/ai-recommendations`, {
      method: "POST",
      token: viewer.token,
      body: { focusArea: "q4" },
    });
    assert.equal(viewerAiRes.status, 403);

    // Unrelated user gets 403 on cross-tenant access
    const outsider = await signupCustomer("brand_outsider@keedohub.test", "brand", "Outsider Brand");
    const outsiderRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/plan`, { token: outsider.token });
    assert.equal(outsiderRes.status, 403);
  });

  it("13. Studio Request Route Enforces Cancelled-Moment Guard & Brand Identity Boundary", async () => {
    const brand = await signupCustomer("brand_studio_guard@keedohub.test", "brand", "Solstice Eyewear");
    const artist = await signupCustomer("artist_studio_guard@keedohub.test", "artist", "Kairo");
    const brandWsId = brand.workspace.id;
    const artistWsId = artist.workspace.id;

    // Create & cancel a Brand Business Moment
    const mRes = await apiFetch(`/api/workspaces/${brandWsId}/brand-os/moments`, {
      method: "POST",
      token: brand.token,
      body: { title: "Cancelled Pop-Up", targetDate: "2027-11-15", momentCategory: "event" },
    });
    assert.equal(mRes.status, 201);
    const momentId = mRes.json.moment.id;

    await apiFetch(`/api/workspaces/${brandWsId}/brand-os/moments/${momentId}`, {
      method: "PATCH",
      token: brand.token,
      body: { status: "cancelled" },
    });

    // POST /studio/requests must block commissioning against cancelled moment (409)
    const blockedStudioRes = await apiFetch(`/api/workspaces/${brandWsId}/studio/requests`, {
      method: "POST",
      token: brand.token,
      body: {
        serviceId: "brand_identity",
        serviceName: "Pop-Up Flyers",
        title: "Cancelled Pop-Up Suite",
        momentId,
        brief: { overview: "Flyers for cancelled pop-up" },
      },
    });
    assert.equal(blockedStudioRes.status, 409);
    assert.equal(blockedStudioRes.json.code, "CANCELLED_MOMENT_COMMISSION_BLOCKED");

    // Artist workspace cannot pass Brand momentId/productId to /studio/requests (403)
    const artistBrandFieldRes = await apiFetch(`/api/workspaces/${artistWsId}/studio/requests`, {
      method: "POST",
      token: artist.token,
      body: {
        serviceId: "cover_artwork",
        serviceName: "Cover Art",
        title: "Invalid Cross-Identity Metadata",
        momentId: "ms_fake",
        brief: { overview: "Test" },
      },
    });
    assert.equal(artistBrandFieldRes.status, 403);
  });

  it("14. Full Brand Production Delivery Propagates Metadata, Updates Plan & Product Delete Unlinks References", async () => {
    const brand = await signupCustomer("brand_delivery@keedohub.test", "brand", "Monolith Coffee");
    const adminToken = await loginAdmin();
    const wsId = brand.workspace.id;

    const product = db.createProduct(wsId, {
      name: "Single Origin Espresso Tin",
      tagline: "Roasted fresh weekly",
      targetAudience: "Specialty coffee drinkers",
    });

    const momentRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Roastery Reserve Drop",
        targetDate: "2027-12-01",
        momentCategory: "product_launch",
        linkedProductId: product.id,
      },
    });
    assert.equal(momentRes.status, 201);
    const momentId = momentRes.json.moment.id;

    // Fetch plan & pursue moment opportunity
    const planBefore = await apiFetch(`/api/workspaces/${wsId}/brand-os/plan`, { token: brand.token });
    const momentOpp = planBefore.json.plan.creativeOpportunities.find((o: any) => o.linkedMomentId === momentId);
    assert.ok(momentOpp, "Moment should surface as an opportunity");

    const pursueRes = await apiFetch(`/api/workspaces/${wsId}/brand-os/opportunities/${momentOpp.key}/decision`, {
      method: "POST",
      token: brand.token,
      body: { decision: "pursue" },
    });
    assert.equal(pursueRes.status, 200);
    const jobId = pursueRes.json.productionJob.id;
    assert.equal(pursueRes.json.productionJob.momentId, momentId);
    assert.equal(pursueRes.json.productionJob.productId, product.id);
    assert.equal(pursueRes.json.productionJob.brandOpportunityKey, momentOpp.key);

    // Admin creates deliverable, uploads 1 internal draft and 1 client review proof, moves job to CLIENT_REVIEW
    const delivRes = await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables`, {
      method: "POST",
      token: adminToken,
      body: { title: "Launch Card Pack", category: "marketing", format: "PNG" },
    });
    assert.equal(delivRes.status, 201);
    const deliverableId = delivRes.json.deliverable.id;

    await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables/${deliverableId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Internal WIP",
        fileUrl: "https://cdn.example.com/internal-wip.png",
        status: "internal",
      },
    });
    await apiFetch(`/api/admin/production/jobs/${jobId}/deliverables/${deliverableId}/versions`, {
      method: "POST",
      token: adminToken,
      body: {
        title: "Client Proof v1",
        fileUrl: "https://cdn.example.com/launch-card-v1.png",
        previewUrl: "https://cdn.example.com/launch-card-v1.png",
        status: "client_review",
      },
    });

    await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "CLIENT_REVIEW" },
    });

    // Client approves deliverable -> finalizeJobDelivery delivers proof to Library (excluding internal WIP)
    const approveRes = await apiFetch(`/api/workspaces/${wsId}/production-jobs/${jobId}/approve`, {
      method: "POST",
      token: brand.token,
      body: { note: "Looks spot on", finalizeDelivery: true },
    });
    assert.equal(approveRes.status, 200);

    // Explicitly finalize delivery as admin (idempotent) if job stopped at APPROVED
    if (approveRes.json.job?.status !== "DELIVERED") {
      const finRes = await apiFetch(`/api/admin/production/jobs/${jobId}/deliver`, {
        method: "POST",
        token: adminToken,
        body: { note: "Final delivery" },
      });
      assert.equal(finRes.status, 200);
    }

    const assets = db.getAssets(wsId);
    assert.equal(assets.length, 1, "Only client proof should be delivered (internal draft excluded)");
    assert.equal(assets[0].url, "https://cdn.example.com/launch-card-v1.png");
    assert.equal(assets[0].metadata?.momentId, momentId);
    assert.equal(assets[0].metadata?.productId, product.id);
    assert.equal(assets[0].metadata?.brandOpportunityKey, momentOpp.key);

    // Brand Plan reflects delivered status and covered moment
    const planAfter = await apiFetch(`/api/workspaces/${wsId}/brand-os/plan`, { token: brand.token });
    const afterOpp = planAfter.json.plan.creativeOpportunities.find((o: any) => o.key === momentOpp.key);
    assert.equal(afterOpp.status, "delivered");
    const afterMoment = planAfter.json.plan.moments.find((m: any) => m.id === momentId);
    assert.equal(afterMoment.creativeCoverageStatus, "covered");
    assert.equal(afterMoment.linkedAssetsCount, 1);

    // Deleting product cleanly unlinks linkedProductId/productId references
    db.deleteProduct(product.id, wsId);
    const momentAfterDelete = db.getMilestones(wsId).find((m) => m.id === momentId) as any;
    assert.equal(momentAfterDelete.linkedProductId, undefined);
  });

  it("15. Creative Radar, Command Center & Creative Brain Use Grounded Brand OS Without Silent Mutations or Deprecated Models", async () => {
    const brand = await signupCustomer("brand_intel@keedohub.test", "brand", "Nordic Roost");
    const wsId = brand.workspace.id;

    // Schedule an upcoming Business Moment 5 days from today
    const target = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    await apiFetch(`/api/workspaces/${wsId}/brand-os/moments`, {
      method: "POST",
      token: brand.token,
      body: { title: "Nordic Opening Weekend", momentCategory: "event", targetDate: target },
    });

    const reqCountBefore = db.getCreativeRequests(wsId).length;
    const jobCountBefore = db.getProductionJobs(wsId).length;

    // 1. Creative Radar emits Brand DNA & Uncovered Moment signals
    const { creativeRadarService } = await import("../server/radar/creativeRadarService");
    const radarRes = await creativeRadarService.evaluateWorkspace(wsId);
    assert.ok(radarRes.signals.some((s) => s.type === "brand_dna_incomplete"), "Radar should detect Brand DNA readiness gap");
    assert.ok(radarRes.signals.some((s) => s.type === "brand_moment_uncovered"), "Radar should detect uncovered upcoming Business Moment");

    // 2. Command Center surfaces Brand OS summary & actions
    const { commandCenterService } = await import("../server/command/commandCenterService");
    const cc = await commandCenterService.getCommandCenterData(wsId, brand.user.id);
    assert.ok(cc.activeEntities.brandPlanSummary, "Command Center should include brandPlanSummary");
    assert.ok(
      cc.today.nextActions.some((a) => a.category === "campaign" || a.actionTab === "marketing" || a.actionTab === "brand-profile"),
      "Command Center nextActions should surface Brand OS actions"
    );

    // 3. Creative Brain responds with Brand Creative Department context & creates 0 silent jobs
    const brainRes = await apiFetch("/api/ai/creative-brain", {
      method: "POST",
      token: brand.token,
      body: { workspaceId: wsId, message: "What creative opportunities and upcoming moments do we have for our brand?" },
    });
    assert.equal(brainRes.status, 200);
    assert.ok(brainRes.json.response.includes("Nordic Opening Weekend"));
    assert.ok(brainRes.json.contextAnalyzed?.brandPlan);
    assert.equal(db.getCreativeRequests(wsId).length, reqCountBefore, "Creative Brain must not silently create requests");
    assert.equal(db.getProductionJobs(wsId).length, jobCountBefore, "Creative Brain must not silently create jobs");

    // 4. Verify deprecated model alias 'gemini-4-hydrogen' is completely absent from server/
    const routesSrc = fs.readFileSync(path.join(process.cwd(), "server/routes.ts"), "utf8");
    assert.equal(routesSrc.includes("gemini-4-hydrogen"), false, "Deprecated model alias must not appear in server/routes.ts");
  });

  it("16. Idempotent Phase 4 Migration (v4) Normalizes Legacy Brand Records & Re-Run Is No-Op", async () => {
    const brand = await signupCustomer("brand_mig@keedohub.test", "brand", "Heritage Craft Co");
    const wsId = brand.workspace.id;

    // Seed legacy un-normalized Brand DNA, legacy Brand milestone, and unlinked job/asset
    const req = db.createCreativeRequest(wsId, {
      title: "Brand Foundation Kit",
      requestType: "brand_foundation_kit",
      serviceName: "Brand Foundation Kit",
      briefDetails: "Legacy brief",
      metadata: {
        momentId: "ms_legacy_brand",
        kitId: "brand-foundation-kit",
        brandOpportunityKey: "brand-foundation-identity",
      },
    });
    const jobs = db.getProductionJobs(wsId);
    const job = jobs.find((j) => j.requestId === req.id)!;
    // Strip top-level links to simulate pre-Phase-4 job & asset
    delete (job as any).momentId;
    delete (job as any).brandOpportunityKey;
    delete (job as any).metadata;
    db.createAsset(wsId, {
      name: "Delivered Legacy Logo",
      category: "brand",
      url: "https://cdn.example.com/legacy-logo.png",
      metadata: { deliveryFromJobId: job.id },
    });

    const { runDomainMigrations } = await import("../server/db/migrations");
    const first = runDomainMigrations((db as any).data);
    assert.ok(first.version >= 4);
    assert.equal(first.changed, true);

    const updatedJob = db.getProductionJobs(wsId).find((j) => j.id === job.id) as any;
    assert.equal(updatedJob.brandOpportunityKey, "brand-foundation-identity");
    assert.equal(updatedJob.metadata?.kitId, "brand-foundation-kit");

    const updatedAsset = db.getAssets(wsId)[0];
    assert.equal(updatedAsset.metadata?.brandOpportunityKey, "brand-foundation-identity");
    assert.equal(updatedAsset.metadata?.kitId, "brand-foundation-kit");

    // Re-running migrations immediately must be strictly idempotent (changed: false)
    const second = runDomainMigrations((db as any).data);
    assert.equal(second.version, first.version);
    assert.equal(second.changed, false);
  });
});
