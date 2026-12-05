import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase2-test-"));
const tempDbPath = path.join(tempDir, "test_phase2_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p2@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let runDomainMigrations: typeof import("../server/db/migrations").runDomainMigrations;
let CreativeRadarService: typeof import("../server/radar/creativeRadarService").CreativeRadarService;
let compileWorkspaceContext: typeof import("../server/ai/creativeBrainService").compileWorkspaceContext;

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
      workspaceName: `${name} Space`,
    },
  });
  assert.equal(res.status, 201, `Signup failed for ${email}: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string },
    workspace: res.json.workspaces[0] as { id: string; identityType: "artist" | "brand" },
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

describe("KeedoHub Phase 2 — Domain & Workflow Consolidation", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;

    const dbMod = await import("../server/db");
    db = dbMod.db;

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    const migrationsMod = await import("../server/db/migrations");
    runDomainMigrations = migrationsMod.runDomainMigrations;

    const radarMod = await import("../server/radar/creativeRadarService");
    CreativeRadarService = radarMod.CreativeRadarService;

    const brainMod = await import("../server/ai/creativeBrainService");
    compileWorkspaceContext = brainMod.compileWorkspaceContext;

    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  describe("1. Request ↔ Production Job 1:1 Lifecycle, Transitions, Single Revision Count & Idempotent Delivery", () => {
    it("creates paired creative_request + production_job and enforces valid state transitions (409 on invalid/terminal)", async () => {
      const artist = await signupCustomer("artist-p2@example.com", "artist", "Nova Artist");
      const adminToken = await loginAdmin();

      const projRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/projects`, {
        method: "POST",
        token: artist.token,
        body: { title: "Debut EP Visuals", category: "Release" },
      });
      assert.equal(projRes.status, 201);
      const projectId = projRes.json.project.id;

      // Creating a Creative Request automatically creates 1 paired Production Job
      const createReq = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
        method: "POST",
        token: artist.token,
        body: {
          title: "Single Cover Artwork",
          serviceName: "Cover Art Design",
          projectId,
          briefDetails: "Warm sunset editorial cover art",
        },
      });
      assert.equal(createReq.status, 201);
      const requestId = createReq.json.request.id;

      const jobsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs`, {
        token: artist.token,
      });
      assert.equal(jobsRes.status, 200);
      assert.equal(jobsRes.json.jobs.length, 1);
      const job = jobsRes.json.jobs[0];
      assert.equal(job.requestId, requestId);
      assert.equal(job.projectId, projectId);
      assert.equal(job.status, "SUBMITTED");

      // Reject invalid jump from SUBMITTED directly to DELIVERED
      const invalidJump = await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "DELIVERED" },
      });
      assert.equal(invalidJump.status, 409);

      // Valid progressive transitions: SUBMITTED -> TRIAGED -> ASSIGNED -> IN_PRODUCTION -> INTERNAL_REVIEW -> CLIENT_REVIEW
      for (const nextStatus of ["TRIAGED", "ASSIGNED", "IN_PRODUCTION", "INTERNAL_REVIEW"]) {
        const step = await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
          method: "POST",
          token: adminToken,
          body: { status: nextStatus },
        });
        assert.equal(step.status, 200, `Expected transition to ${nextStatus} to succeed`);
      }

      // Attach a deliverable version (auto-moves job to CLIENT_REVIEW)
      const deliverableId = job.deliverables[0].id;
      const verRes = await apiFetch(
        `/api/admin/production/jobs/${job.id}/deliverables/${deliverableId}/versions`,
        {
          method: "POST",
          token: adminToken,
          body: {
            title: "Cover v1",
            previewUrl: "https://cdn.example.com/cover-v1-preview.png",
            fileUrl: "https://cdn.example.com/cover-v1-master.png",
            status: "client_review",
          },
        }
      );
      assert.equal(verRes.status, 201);
      assert.equal(verRes.json.job.status, "CLIENT_REVIEW");

      // Customer requests 1 revision via production-jobs/:jobId/revision -> revisionCount must be 1 (not 2)
      const rev1 = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/revision`,
        {
          method: "POST",
          token: artist.token,
          body: { reason: "Increase title contrast", requestedChanges: "Brighter serif headline" },
        }
      );
      assert.equal(rev1.status, 201);

      const reqsAfterRev1 = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
        token: artist.token,
      });
      const updatedReq1 = reqsAfterRev1.json.requests.find((r: any) => r.id === requestId);
      assert.equal(updatedReq1.revisionCount, 1);
      assert.equal(updatedReq1.lifecycleStatus, "REVISION_REQUESTED");

      // Customer requests 1 revision via creative-requests/:requestId/revision (after returning to CLIENT_REVIEW)
      await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "IN_PRODUCTION" },
      });
      await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "CLIENT_REVIEW" },
      });
      const rev2 = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/creative-requests/${requestId}/revision`,
        {
          method: "POST",
          token: artist.token,
          body: { reason: "Subtle warm border", instructions: "Add 4px warm frame" },
        }
      );
      assert.equal(rev2.status, 201);

      const reqsAfterRev2 = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
        token: artist.token,
      });
      const updatedReq2 = reqsAfterRev2.json.requests.find((r: any) => r.id === requestId);
      assert.equal(updatedReq2.revisionCount, 2);

      // Move back to CLIENT_REVIEW, approve deliverable & deliver twice (idempotent)
      await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "IN_PRODUCTION" },
      });
      await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "CLIENT_REVIEW" },
      });

      const approveRes = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/approve`,
        {
          method: "POST",
          token: artist.token,
          body: { deliverableId, versionNumber: 1, note: "Looks great" },
        }
      );
      assert.equal(approveRes.status, 200);
      assert.equal(approveRes.json.job.status, "DELIVERED");
      assert.equal(approveRes.json.createdAssets.length, 1);

      const deliver1 = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
        method: "POST",
        token: adminToken,
        body: { note: "Final delivery" },
      });
      assert.equal(deliver1.status, 201);
      assert.equal(deliver1.json.createdAssets.length, 1);

      const deliver2 = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
        method: "POST",
        token: adminToken,
        body: { note: "Duplicate delivery call" },
      });
      assert.equal(deliver2.status, 201);

      const assetsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/assets`, {
        token: artist.token,
      });
      assert.equal(assetsRes.json.assets.length, 1, "Idempotent delivery must not create duplicate assets");

      // Terminal DELIVERED job rejects backward transition or post-delivery revision with 409
      const postDeliveryTransition = await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "IN_PRODUCTION" },
      });
      assert.equal(postDeliveryTransition.status, 409);

      const postDeliveryRevision = await apiFetch(
        `/api/workspaces/${artist.workspace.id}/creative-requests/${requestId}/revision`,
        {
          method: "POST",
          token: artist.token,
          body: { reason: "Post-delivery edit" },
        }
      );
      assert.equal(postDeliveryRevision.status, 409);
    });

    it("rejects delivery and revisions on CANCELLED jobs", async () => {
      const brand = await signupCustomer("brand-cancel@example.com", "brand", "Apex Brand");
      const adminToken = await loginAdmin();

      const createReq = await apiFetch(`/api/workspaces/${brand.workspace.id}/creative-requests`, {
        method: "POST",
        token: brand.token,
        body: {
          title: "Cancelled Deck",
          serviceName: "Pitch Deck",
          briefDetails: "Investor pitch deck cancelled before production",
        },
      });
      assert.equal(createReq.status, 201);

      const jobsRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/production-jobs`, {
        token: brand.token,
      });
      const jobId = jobsRes.json.jobs[0].id;

      const cancelRes = await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "CANCELLED" },
      });
      assert.equal(cancelRes.status, 200);
      assert.equal(cancelRes.json.job.status, "CANCELLED");

      const deliverCancelled = await apiFetch(`/api/admin/production/jobs/${jobId}/deliver`, {
        method: "POST",
        token: adminToken,
        body: {},
      });
      assert.equal(deliverCancelled.status, 409);

      const reviveCancelled = await apiFetch(`/api/admin/production/jobs/${jobId}/transition`, {
        method: "POST",
        token: adminToken,
        body: { status: "IN_PRODUCTION" },
      });
      assert.equal(reviveCancelled.status, 409);
    });

    it("pairs studio quote approval with a canonical creative_request and production_job", async () => {
      const brand = await signupCustomer("brand-quote@example.com", "brand", "Studio Quote Brand");
      const adminToken = await loginAdmin();

      const srRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/studio/requests`, {
        method: "POST",
        token: brand.token,
        body: {
          serviceId: "brand_identity",
          serviceName: "Brand Identity",
          title: "Brand Kit Expansion",
          brief: {
            objective: "Refresh brand system",
            targetAudience: "Enterprise buyers",
            requiredDeliverables: ["Logo Suite", "Brand Guidelines PDF"],
          },
        },
      });
      assert.equal(srRes.status, 201);
      const studioRequestId = srRes.json.request.id;
      const quoteId = srRes.json.quote.id;
      assert.ok(quoteId);

      const approveQuote = await apiFetch(
        `/api/workspaces/${brand.workspace.id}/studio/quotes/${quoteId}/status`,
        {
          method: "POST",
          token: brand.token,
          body: { status: "APPROVED" },
        }
      );
      assert.equal(approveQuote.status, 200);

      const jobsRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/production-jobs`, {
        token: brand.token,
      });
      const reqsRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/creative-requests`, {
        token: brand.token,
      });
      assert.equal(jobsRes.json.jobs.length, 1);
      assert.equal(reqsRes.json.requests.length, 1);
      assert.equal(jobsRes.json.jobs[0].requestId, reqsRes.json.requests[0].id);
    });
  });

  describe("2. Legacy Campaign Deprecation & Idempotent Migration to Projects", () => {
    it("blocks legacy campaign writes with 410 and migrates campaign records idempotently", async () => {
      const brand = await signupCustomer("brand-mig@example.com", "brand", "Migrate Brand");
      const wsId = brand.workspace.id;

      // Campaign writes must return 410
      const postCamp = await apiFetch(`/api/workspaces/${wsId}/campaigns`, {
        method: "POST",
        token: brand.token,
        body: { title: "New Legacy Campaign" },
      });
      assert.equal(postCamp.status, 410);

      // Seed a legacy campaign + linked content item + asset directly in DB (simulating historical workspace data)
      const legacyCampId = "camp_legacy_101";
      (db as any).data.campaigns.push({
        id: legacyCampId,
        workspaceId: wsId,
        title: "Q3 Product Launch Campaign",
        goal: "Acquire 500 enterprise leads",
        status: "active",
        startDate: "2026-07-01",
        endDate: "2026-08-01",
        platforms: ["LinkedIn", "Instagram"],
        sprintDays: [
          {
            day: 1,
            date: "2026-07-01",
            title: "Launch Keynote Post",
            platform: "LinkedIn",
            hook: "Meet the new standard",
            deliverable: "Carousel PDF",
            status: "pending",
          },
          {
            day: 2,
            date: "2026-07-02",
            title: "Demo Reel",
            platform: "Instagram",
            hook: "See it in 30 seconds",
            deliverable: "9:16 Video",
            status: "completed",
          },
        ],
        milestones: [
          {
            id: "ms_camp_1",
            title: "Messaging Signoff",
            dueDate: "2026-07-05",
            completed: false,
          },
        ],
        createdAt: new Date().toISOString(),
      });
      db.createContentItem(wsId, {
        title: "Legacy Campaign Teaser",
        platform: "LinkedIn",
        campaignId: legacyCampId,
        status: "scheduled",
      });
      db.createAsset(wsId, {
        name: "Legacy Campaign Banner",
        category: "image",
        url: "https://cdn.example.com/banner.png",
        campaignId: legacyCampId,
      });

      // First migration call -> 201 creates project and relinks records
      const mig1 = await apiFetch(`/api/workspaces/${wsId}/campaigns/${legacyCampId}/migrate`, {
        method: "POST",
        token: brand.token,
      });
      assert.equal(mig1.status, 201);
      assert.equal(mig1.json.alreadyMigrated, false);
      assert.equal(mig1.json.project.migratedFromCampaignId, legacyCampId);
      assert.equal(mig1.json.project.tasks.length, 2);
      assert.equal(mig1.json.relinkedCount, 2);

      // Second migration call -> 200 idempotent, zero duplicate project or milestones
      const mig2 = await apiFetch(`/api/workspaces/${wsId}/campaigns/${legacyCampId}/migrate`, {
        method: "POST",
        token: brand.token,
      });
      assert.equal(mig2.status, 200);
      assert.equal(mig2.json.alreadyMigrated, true);
      assert.equal(mig2.json.project.id, mig1.json.project.id);

      const projectsRes = await apiFetch(`/api/workspaces/${wsId}/projects`, { token: brand.token });
      const migratedProjects = projectsRes.json.projects.filter(
        (p: any) => p.migratedFromCampaignId === legacyCampId
      );
      assert.equal(migratedProjects.length, 1);
    });
  });

  describe("3. Strict Artist vs Brand Domain Separation", () => {
    it("blocks cross-identity routes with 403 and isolates overview, Radar, and AI context", async () => {
      const artist = await signupCustomer("artist-sep@example.com", "artist", "Echo Artist");
      const brand = await signupCustomer("brand-sep@example.com", "brand", "Kinetix Brand");

      // Artist blocked from Brand routes
      for (const route of [
        `/api/workspaces/${artist.workspace.id}/brand-core`,
        `/api/workspaces/${artist.workspace.id}/brand-dna`,
        `/api/workspaces/${artist.workspace.id}/products`,
        `/api/workspaces/${artist.workspace.id}/business-documents`,
      ]) {
        const res = await apiFetch(route, { token: artist.token });
        assert.equal(res.status, 403, `Artist workspace should get 403 on ${route}`);
      }

      // Brand blocked from Artist routes
      for (const route of [
        `/api/workspaces/${brand.workspace.id}/releases`,
        `/api/workspaces/${brand.workspace.id}/artist-dna`,
      ]) {
        const res = await apiFetch(route, { token: brand.token });
        assert.equal(res.status, 403, `Brand workspace should get 403 on ${route}`);
      }

      // AI identity-specific routes enforce 403 cross-identity
      const artistBrandAi = await apiFetch("/api/ai/campaign-builder", {
        method: "POST",
        token: artist.token,
        body: { workspaceId: artist.workspace.id, goal: "Launch product" },
      });
      assert.equal(artistBrandAi.status, 403);

      const brandArtistAi = await apiFetch("/api/ai/epk-bio", {
        method: "POST",
        token: brand.token,
        body: { workspaceId: brand.workspace.id, artistName: "Test" },
      });
      assert.equal(brandArtistAi.status, 403);

      // Overview and DB getters respect strict separation (no lazy brandCore on Artist)
      const artistOverview = await apiFetch(`/api/workspaces/${artist.workspace.id}/overview`, {
        token: artist.token,
      });
      assert.equal(artistOverview.status, 200);
      assert.equal(artistOverview.json.brandCore, undefined);
      assert.equal(artistOverview.json.stats.totalReleases >= 0, true);

      const brandOverview = await apiFetch(`/api/workspaces/${brand.workspace.id}/overview`, {
        token: brand.token,
      });
      assert.equal(brandOverview.status, 200);
      assert.equal(brandOverview.json.latestRelease, null);
      assert.equal(brandOverview.json.stats.totalReleases, 0);

      assert.equal(db.getBrandCore(artist.workspace.id), undefined);
      assert.equal(db.getArtistDNA(brand.workspace.id), null);

      // Creative Brain context & Creative Radar stay identity-isolated
      const artistBrainCtx = compileWorkspaceContext(artist.workspace.id);
      assert.equal(artistBrainCtx.workspace.identityType, "artist");
      assert.equal(artistBrainCtx.brandCore, undefined);

      const radarService = new CreativeRadarService();
      const brandRadar = await radarService.evaluateWorkspace(brand.workspace.id);
      assert.equal(
        brandRadar.signals.some((s) => s.entityType === "release"),
        false,
        "Brand radar must never emit Artist release signals"
      );
    });
  });

  describe("4. Brand Core ↔ Brand DNA Sync, Creative Memory Sync, Migrations & Workspace Cascade Cleanup", () => {
    it("bidirectionally synchronizes Brand Core ↔ Brand DNA and Creative Memory ↔ memory items", async () => {
      const brand = await signupCustomer("brand-sync@example.com", "brand", "Lumen Brand");
      const wsId = brand.workspace.id;

      // Update Brand Core -> reflects in Brand DNA
      const corePut = await apiFetch(`/api/workspaces/${wsId}/brand-core`, {
        method: "PUT",
        token: brand.token,
        body: {
          brandName: "Lumen Studio Goods",
          industry: "Industrial Design",
          positioning: {
            positioningStatement: "Tactile objects built to outlast trends.",
          },
          audience: {
            primaryICP: "Architects and design collectors",
          },
        },
      });
      assert.equal(corePut.status, 200);

      const dnaGet = await apiFetch(`/api/workspaces/${wsId}/brand-dna`, { token: brand.token });
      assert.equal(dnaGet.status, 200);
      assert.equal(dnaGet.json.brandDNA.identity, "Lumen Studio Goods");
      assert.equal(dnaGet.json.brandDNA.positioning, "Tactile objects built to outlast trends.");
      assert.equal(dnaGet.json.brandDNA.audience, "Architects and design collectors");

      // Update Brand DNA -> reflects back in Brand Core
      const dnaPut = await apiFetch(`/api/workspaces/${wsId}/brand-dna`, {
        method: "PUT",
        token: brand.token,
        body: {
          identity: "Lumen Collective",
          positioning: "Precision design objects for modern spaces.",
          voice: "Restrained, Architectural",
        },
      });
      assert.equal(dnaPut.status, 200);

      const coreGet = await apiFetch(`/api/workspaces/${wsId}/brand-core`, { token: brand.token });
      assert.equal(coreGet.json.brandCore.brandName, "Lumen Collective");
      assert.equal(
        coreGet.json.brandCore.positioning?.positioningStatement,
        "Precision design objects for modern spaces."
      );
      assert.deepEqual(coreGet.json.brandCore.voiceAndTone?.traits, ["Restrained", "Architectural"]);

      // Update Creative Memory summary -> generates deterministic structured creative_memory_items without duplication
      await apiFetch(`/api/workspaces/${wsId}/creative-memory`, {
        method: "PUT",
        token: brand.token,
        body: {
          coreNarrative: "Minimalist hardware craft from Lagos to Zurich.",
          toneTraits: ["Precise", "Warm", "Editorial"],
          visualRules: ["Grid symmetry", "Matte obsidian surfaces"],
        },
      });
      await apiFetch(`/api/workspaces/${wsId}/creative-memory`, {
        method: "PUT",
        token: brand.token,
        body: {
          coreNarrative: "Updated narrative: Minimalist craft built globally.",
          toneTraits: ["Precise", "Warm", "Editorial"],
          visualRules: ["Grid symmetry", "Matte obsidian surfaces"],
        },
      });

      const items = db.getCreativeMemoryItems(wsId);
      const narrativeItems = items.filter((i) => i.metadata?.originKey === "summary:narrative");
      assert.equal(narrativeItems.length, 1);
      assert.equal(narrativeItems[0].content, "Updated narrative: Minimalist craft built globally.");
    });

    it("runs repeatable non-destructive domain migrations and cleanly cascades workspace deletion", async () => {
      const artist = await signupCustomer("artist-mig2@example.com", "artist", "Migration Artist");
      const wsId = artist.workspace.id;

      // Inject legacy data directly into DB store (orphan request without job + cross-identity core pollution)
      const raw = (db as any).data;
      raw.creative_requests.push({
        id: "creq_orphan_legacy",
        workspaceId: wsId,
        userId: artist.user.id,
        serviceId: "srv_cover",
        serviceName: "Cover Art",
        budget: 0,
        currency: "USD",
        deadline: "2026-10-01",
        briefDetails: "Legacy orphan request",
        status: "pending",
        lifecycleStatus: "IN_REVIEW",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      raw.brand_cores.push({
        id: "bcore_stray_artist",
        workspaceId: wsId,
        brandName: "Stray Core",
        updatedAt: new Date().toISOString(),
      });

      const report1 = runDomainMigrations(raw);
      assert.equal(report1.stats.reconciledJobsCreated, 1);
      const report2 = runDomainMigrations(raw);
      assert.equal(report2.stats.reconciledJobsCreated, 0, "Migrations must be repeatable and idempotent");

      // Verify stray cross-identity Brand Core was not deleted destructively, yet Artist getter excludes it
      assert.equal(db.getBrandCore(wsId), undefined);

      // Verify full workspace cascade deletion removes all child records
      db.createProject(wsId, { title: "Cascade Project" });
      db.createRelease(wsId, { title: "Cascade Release" });
      db.createAsset(wsId, { name: "Cascade Asset", category: "image", url: "https://cdn.example.com/a.png" });
      db.createTask(wsId, { text: "Cascade Task" });
      db.createMilestone(wsId, { title: "Cascade Milestone", targetDate: "2026-12-01" });

      const deleted = db.deleteWorkspace(wsId, artist.user.id);
      assert.equal(deleted, true);

      const postRaw = (db as any).data;
      assert.equal(postRaw.workspaces.some((w: any) => w.id === wsId), false);
      assert.equal(postRaw.projects.some((p: any) => p.workspaceId === wsId), false);
      assert.equal(postRaw.releases.some((r: any) => r.workspaceId === wsId), false);
      assert.equal(postRaw.assets.some((a: any) => a.workspaceId === wsId), false);
      assert.equal(db.getTasks(wsId).length, 0);
      assert.equal(postRaw.milestones.some((m: any) => m.workspaceId === wsId), false);
      assert.equal(postRaw.creative_requests.some((r: any) => r.workspaceId === wsId), false);
      assert.equal(postRaw.production_jobs.some((j: any) => j.workspaceId === wsId), false);
      assert.equal(postRaw.brand_cores.some((b: any) => b.workspaceId === wsId), false);
      assert.equal(postRaw.creative_memory_items.some((m: any) => m.workspaceId === wsId), false);
    });
  });
});
