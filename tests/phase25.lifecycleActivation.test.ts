import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase25-test-"));
const tempDbPath = path.join(tempDir, "phase25_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase25_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin25@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase25SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;
delete process.env.RESEND_API_KEY;
delete process.env.SENDGRID_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");
const { runDomainMigrations } = await import("../server/db/migrations");
const { emailDeliveryService } = await import("../server/notifications/emailDeliveryService");
const {
  LIFECYCLE_STATES,
  buildWorkspaceLifecycleSummary,
  evaluateRetentionNotificationEligibility,
} = await import("../server/domain/lifecycleIntelligence");

let server: http.Server;
let baseUrl = "";
let adminToken = "";
let supportToken = "";
let artistToken = "";
let artistWorkspaceId = "";
let artistUserId = "";
let brandToken = "";
let brandWorkspaceId = "";
let outsiderToken = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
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
  return { status: res.status, json, text, headers: res.headers };
}

describe("KEEDOHUB — PHASE 25: MEMBER ACTIVATION & LIFECYCLE INTELLIGENCE", () => {
  before(async () => {
    resetRateLimitBuckets();
    const store = new JsonStore(tempDbPath);
    setActiveStore(store);
    await db.init();
    await seedDevelopmentData();

    const app = await createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin25@keedohub.test",
        password: "Phase25SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    adminToken = superLogin.json.token;

    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support25@keedohub.test",
        password: "SupportUser!2026",
        fullName: "Phase 25 Support",
        identityType: "brand",
      },
    });
    assert.equal(supportSignup.status, 201);
    const promoteSupport = await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: adminToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "support25@keedohub.test",
        password: "SupportUser!2026",
      },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    const artistSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist25@keedohub.test",
        password: "ArtistUser!2026",
        fullName: "Kora Pulse",
        identityType: "artist",
        attributionSource: "kh_culture",
        attribution: {
          channel: "kh_culture",
          cultureSlug: "post-release-momentum-strategy",
          toolId: "release_planner",
        },
      },
    });
    assert.equal(artistSignup.status, 201);
    artistToken = artistSignup.json.token;
    artistWorkspaceId = artistSignup.json.activeWorkspace.id;
    artistUserId = artistSignup.json.user.id;

    const brandSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "brand25@keedohub.test",
        password: "BrandUser!2026",
        fullName: "Monolith Goods",
        identityType: "brand",
      },
    });
    assert.equal(brandSignup.status, 201);
    brandToken = brandSignup.json.token;
    brandWorkspaceId = brandSignup.json.activeWorkspace.id;

    const outsiderSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "outsider25@keedohub.test",
        password: "OutsiderUser!2026",
        fullName: "Outsider Creator",
        identityType: "artist",
      },
    });
    assert.equal(outsiderSignup.status, 201);
    outsiderToken = outsiderSignup.json.token;
  });

  after(async () => {
    delete process.env.EMAIL_DELIVERY_MODE;
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe("1. Progressive Onboarding Draft, Skip & Honest Initialization", () => {
    it("persists partial onboarding drafts, handles explicit skip, and completes cleanly without fabricating missing fields", async () => {
      // Initially no draft exists
      const emptyDraft = await apiFetch(`/api/onboarding/draft?workspaceId=${artistWorkspaceId}`, {
        token: artistToken,
      });
      assert.equal(emptyDraft.status, 200);
      assert.equal(emptyDraft.json.draft, null);

      // Fresh signup starts in "registered" state
      const initialLifecycle = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: artistToken,
      });
      assert.equal(initialLifecycle.status, 200);
      assert.equal(initialLifecycle.json.summary.lifecycle.state, "registered");
      assert.equal(initialLifecycle.json.summary.onboarding.completed, false);

      // Save step 2 draft
      const saveDraft = await apiFetch("/api/onboarding/draft", {
        method: "PUT",
        token: artistToken,
        body: {
          workspaceId: artistWorkspaceId,
          identityType: "artist",
          currentStep: 2,
          fields: {
            workspaceName: "Kora Pulse",
            genreOrNiche: "Alt-R&B / Electronic",
            selectedPlatforms: ["Spotify", "Apple Music"],
          },
        },
      });
      assert.equal(saveDraft.status, 200);
      assert.equal(saveDraft.json.draft.currentStep, 2);
      assert.equal(saveDraft.json.draft.skipped, false);
      assert.equal(saveDraft.json.draft.fields.genreOrNiche, "Alt-R&B / Electronic");

      // Reload draft
      const reloadedDraft = await apiFetch(`/api/onboarding/draft?workspaceId=${artistWorkspaceId}`, {
        token: artistToken,
      });
      assert.equal(reloadedDraft.status, 200);
      assert.equal(reloadedDraft.json.draft.currentStep, 2);
      assert.equal(reloadedDraft.json.draft.fields.workspaceName, "Kora Pulse");

      // Explicit skip -> marks skipped & sets lifecycle to onboarding_incomplete
      const skipRes = await apiFetch("/api/onboarding/skip", {
        method: "POST",
        token: artistToken,
        body: {
          workspaceId: artistWorkspaceId,
          identityType: "artist",
          currentStep: 2,
          fields: {
            workspaceName: "Kora Pulse",
            genreOrNiche: "Alt-R&B / Electronic",
          },
        },
      });
      assert.equal(skipRes.status, 200);
      assert.equal(skipRes.json.draft.skipped, true);

      const skippedLifecycle = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: artistToken,
      });
      assert.equal(skippedLifecycle.status, 200);
      assert.equal(skippedLifecycle.json.summary.lifecycle.state, "onboarding_incomplete");
      assert.equal(skippedLifecycle.json.summary.onboarding.skipped, true);

      // Complete onboarding with partial optional fields (omit positioning to confirm no fabrication)
      const completeRes = await apiFetch("/api/onboarding/initialize", {
        method: "POST",
        token: artistToken,
        body: {
          workspaceId: artistWorkspaceId,
          identityType: "artist",
          name: "Kora Pulse",
          genreOrNiche: "Alt-R&B / Electronic",
          primaryGoal: "Launch flagship summer single",
          platforms: ["Spotify", "Apple Music", "Instagram"],
          upcomingRelease: {
            title: "Midnight Glass",
            format: "Single",
            releaseDate: "2026-12-28",
          },
          idempotencyKey: "onb_artist_p25_1",
        },
      });
      assert.equal(completeRes.status, 200);
      assert.equal(completeRes.json.workspace.settings.onboardingCompleted, true);
      assert.equal(completeRes.json.workspace.settings.onboardingSkipped, false);
      assert.equal(completeRes.json.initializedEntities.releases, 1);

      const artistDna = db.getArtistDNA(artistWorkspaceId);
      assert.equal(artistDna?.genre, "Alt-R&B / Electronic");
      assert.equal(artistDna?.positioning || "", "", "Omitted positioning must remain empty rather than fabricated");

      const postComplete = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: artistToken,
      });
      assert.equal(postComplete.status, 200);
      assert.equal(postComplete.json.summary.onboarding.completed, true);
      assert.equal(postComplete.json.summary.onboarding.skipped, false);
      assert.equal(postComplete.json.summary.onboarding.hasDraft, false);
      assert.equal(postComplete.json.summary.lifecycle.isActivated, true);
      assert.equal(postComplete.json.summary.lifecycle.state, "active_project");
    });
  });

  describe("2. Brand DNA + Identity Symmetry & Guardrails", () => {
    it("blocks cross-identity draft updates and populates Brand DNA and BrandCore symmetrically on Brand onboarding", async () => {
      // Cannot send artist identityType against existing brand workspaceId
      const mismatchDraft = await apiFetch("/api/onboarding/draft", {
        method: "PUT",
        token: brandToken,
        body: {
          workspaceId: brandWorkspaceId,
          identityType: "artist",
          currentStep: 1,
          fields: { workspaceName: "Wrong Track" },
        },
      });
      assert.equal(mismatchDraft.status, 403);

      // Complete Brand onboarding
      const brandInit = await apiFetch("/api/onboarding/initialize", {
        method: "POST",
        token: brandToken,
        body: {
          workspaceId: brandWorkspaceId,
          identityType: "brand",
          name: "Monolith Goods",
          genreOrNiche: "Minimalist Homeware",
          primaryGoal: "Scale Q4 seasonal lookbook conversion",
          targetAudience: "Urban design-conscious homeowners aged 26-44",
          positioning: "Architectural stoneware built for daily rituals",
          mainOffer: "Architectural Stoneware Capsule",
          platforms: ["Instagram", "Pinterest", "Web"],
          currentProject: {
            title: "Winter Tableware Campaign",
            description: "Multi-format launch system",
          },
          idempotencyKey: "onb_brand_p25_1",
        },
      });
      assert.equal(brandInit.status, 200);
      assert.equal(brandInit.json.initializedEntities.projects, 1);

      const dnaRes = await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-dna`, {
        token: brandToken,
      });
      assert.equal(dnaRes.status, 200);
      assert.equal(dnaRes.json.brandDNA.identity, "Monolith Goods");
      assert.equal(dnaRes.json.brandDNA.positioning, "Architectural stoneware built for daily rituals");
      assert.equal(dnaRes.json.brandDNA.audience, "Urban design-conscious homeowners aged 26-44");
      assert.ok(dnaRes.json.brandDNA.growthGoals.includes("Scale Q4 seasonal lookbook conversion"));

      const coreRes = await apiFetch(`/api/workspaces/${brandWorkspaceId}/brand-core`, {
        token: brandToken,
      });
      assert.equal(coreRes.status, 200);
      assert.equal(coreRes.json.brandCore.brandName, "Monolith Goods");
      assert.equal(coreRes.json.brandCore.industry, "Minimalist Homeware");
      assert.equal(
        coreRes.json.brandCore.positioning.positioningStatement,
        "Architectural stoneware built for daily rituals"
      );
      assert.equal(
        coreRes.json.brandCore.positioning.valueProposition,
        "Scale Q4 seasonal lookbook conversion"
      );
      assert.equal(
        coreRes.json.brandCore.audience.primaryICP,
        "Urban design-conscious homeowners aged 26-44"
      );
    });
  });

  describe("3. 12-State Lifecycle Machine, Dormancy & Membership States", () => {
    it("evaluates awaiting_production, awaiting_customer_action, deliverable_available, dormant, returning, and membership_active transitions accurately", async () => {
      assert.equal(LIFECYCLE_STATES.length, 12);

      // Create an active creative request + production job on artist workspace
      const cr = db.createCreativeRequest(artistWorkspaceId, artistUserId, {
        title: "Midnight Glass Master Cover Art",
        serviceId: "cover_artwork",
        category: "artwork",
        brief: { prompt: "Moody obsidian architectural portrait", format: "3000x3000" },
        deliverables: [],
      });

      let summaryRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: artistToken,
      });
      assert.equal(summaryRes.status, 200);
      assert.equal(summaryRes.json.summary.lifecycle.state, "awaiting_production");

      // Move job to CLIENT_REVIEW -> awaiting_customer_action
      const jobs = db.getProductionJobs(artistWorkspaceId);
      assert.ok(jobs.length >= 1, "Creative request should spawn a production job");
      const targetJob = jobs[0];
      targetJob.status = "CLIENT_REVIEW";
      db.persist();

      summaryRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: artistToken,
      });
      assert.equal(summaryRes.status, 200);
      assert.equal(summaryRes.json.summary.lifecycle.state, "awaiting_customer_action");
      assert.ok(
        summaryRes.json.summary.continueWork.some((w: any) => w.kind === "review" && w.entityId === targetJob.id)
      );

      // Move job + request to DELIVERED -> deliverable_available
      targetJob.status = "DELIVERED";
      cr.status = "DELIVERED" as any;
      (cr as any).lifecycleStatus = "DELIVERED";
      db.persist();

      summaryRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: artistToken,
      });
      assert.equal(summaryRes.status, 200);
      assert.equal(summaryRes.json.summary.lifecycle.state, "deliverable_available");

      // Domain unit evaluation for dormant (>14 days idle) & returning
      const dormantWs = structuredClone(db.getWorkspaceById(brandWorkspaceId)!);
      dormantWs.updatedAt = "2026-01-01T00:00:00.000Z";
      dormantWs.createdAt = "2026-01-01T00:00:00.000Z";
      const idleSummary = buildWorkspaceLifecycleSummary({
        workspace: dormantWs,
        user: null,
        onboardingDraft: null,
        existingState: null,
        artistDna: null,
        brandDna: db.getBrandDNA(brandWorkspaceId),
        brandCore: db.getBrandCore(brandWorkspaceId) || null,
        releases: [],
        projects: [],
        creativeRequests: [],
        productionJobs: [],
        assets: [],
        generatedDocuments: [],
        memoryItems: [],
        brandCreativeProjects: [],
        culturePrefs: null,
        entitlements: db.getWorkspaceEntitlements(brandWorkspaceId, true)!,
        usageMetrics: { storageBytesUsed: 0, assetCount: 0, requestsUsedThisCycle: 0, activeRequestCount: 0 },
        dismissals: [],
        publishedPosts: [],
        publishedDrops: [],
        lifecycleEvents: [],
        now: new Date("2026-02-01T00:00:00.000Z"),
      });
      assert.equal(idleSummary.lifecycle.state, "dormant");
      assert.ok(idleSummary.lifecycle.dormantSince);

      const returningSummary = buildWorkspaceLifecycleSummary({
        workspace: dormantWs,
        user: null,
        onboardingDraft: null,
        existingState: idleSummary.lifecycle,
        artistDna: null,
        brandDna: db.getBrandDNA(brandWorkspaceId),
        brandCore: db.getBrandCore(brandWorkspaceId) || null,
        releases: [],
        projects: [],
        creativeRequests: [],
        productionJobs: [],
        assets: [],
        generatedDocuments: [],
        memoryItems: [],
        brandCreativeProjects: [],
        culturePrefs: null,
        entitlements: db.getWorkspaceEntitlements(brandWorkspaceId, true)!,
        usageMetrics: { storageBytesUsed: 0, assetCount: 0, requestsUsedThisCycle: 0, activeRequestCount: 0 },
        dismissals: [],
        publishedPosts: [],
        publishedDrops: [],
        lifecycleEvents: [
          {
            id: "lce_ret_1",
            workspaceId: brandWorkspaceId,
            userId: dormantWs.ownerId,
            identityType: "brand",
            eventType: "member.returned",
            idempotencyKey: "ret_test_1",
            status: "processed",
            attempts: 1,
            createdAt: "2026-02-01T12:00:00.000Z",
          },
        ],
        now: new Date("2026-02-01T13:00:00.000Z"),
      });
      assert.equal(returningSummary.lifecycle.state, "returning");

      // Active Pro membership transitions Brand workspace (with no open production blockers) -> membership_active
      db.upsertWorkspaceSubscription(brandWorkspaceId, {
        planCode: "brand_pro",
        tier: "pro",
        status: "active",
        provider: "manual",
      });
      const proSummary = await apiFetch(`/api/workspaces/${brandWorkspaceId}/lifecycle`, {
        token: brandToken,
      });
      assert.equal(proSummary.status, 200);
      assert.equal(proSummary.json.summary.lifecycle.state, "membership_active");
      assert.ok(proSummary.json.summary.lifecycle.transitionHistory.length >= 2);
    });
  });

  describe("4. Idempotent Events, Guidance Snooze/Dismiss & Public→Workspace Handoff", () => {
    it("deduplicates lifecycle events, suppresses snoozed/dismissed guidance, and imports public Culture & Tools handoff exactly once", async () => {
      const idemKey = `evt_p25_${Date.now()}`;
      const ev1 = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle/events`, {
        method: "POST",
        token: artistToken,
        body: {
          eventType: "tool.used",
          idempotencyKey: idemKey,
          source: "interactive_tools_lab",
          payload: { toolId: "release_planner" },
        },
      });
      assert.equal(ev1.status, 200);
      assert.equal(ev1.json.deduplicated, false);

      const ev2 = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle/events`, {
        method: "POST",
        token: artistToken,
        body: {
          eventType: "tool.used",
          idempotencyKey: idemKey,
          source: "interactive_tools_lab",
        },
      });
      assert.equal(ev2.status, 200);
      assert.equal(ev2.json.deduplicated, true);

      // Pick a dismissible guidance item from artist summary and snooze it
      const beforeSummary = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: artistToken,
      });
      const targetCard = beforeSummary.json.summary.guidance.find((g: any) => g.dismissible);
      assert.ok(targetCard, "Expected at least one dismissible guidance item");

      const snoozeRes = await apiFetch(
        `/api/workspaces/${artistWorkspaceId}/lifecycle/guidance/${encodeURIComponent(targetCard.id)}/dismiss`,
        {
          method: "POST",
          token: artistToken,
          body: { action: "snoozed", snoozeDays: 7, reason: "Will revisit next week" },
        }
      );
      assert.equal(snoozeRes.status, 200);
      assert.equal(
        snoozeRes.json.summary.guidance.some((g: any) => g.id === targetCard.id),
        false,
        "Snoozed guidance card must be filtered out immediately"
      );

      // Dismiss checklist banner
      const bannerRes = await apiFetch(
        `/api/workspaces/${artistWorkspaceId}/lifecycle/guidance/activation_checklist_banner/dismiss`,
        {
          method: "POST",
          token: artistToken,
          body: { action: "dismissed" },
        }
      );
      assert.equal(bannerRes.status, 200);
      assert.equal(bannerRes.json.summary.activation.bannerDismissed, true);

      // Public handoff from KH Culture + Interactive Tools Lab
      const projectsBefore = db.getProjects(artistWorkspaceId).length;
      const handoffPayload = {
        source: "kh_culture_lab",
        toolId: "release_planner",
        toolInput: {
          title: "Solar Echoes",
          genre: "Alt-R&B",
          format: "Single",
          releaseDate: "2026-12-30",
        },
        savedArticleSlugs: ["post-release-momentum-strategy"],
        savedDropIds: ["drop_release_checklist_01"],
        followedFranchises: ["next_up"],
        createdAt: "2026-12-11T09:00:00.000Z",
      };

      const handoff1 = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle/handoff`, {
        method: "POST",
        token: artistToken,
        body: { handoff: handoffPayload },
      });
      assert.equal(handoff1.status, 200);
      assert.equal(handoff1.json.applied, true);
      assert.equal(handoff1.json.culturePrefsUpdated, true);
      assert.equal(handoff1.json.savedEntityType, "project");
      assert.equal(db.getProjects(artistWorkspaceId).length, projectsBefore + 1);
      assert.ok(
        db.getUserCulturePreferences(artistUserId).savedArticleSlugs.includes("post-release-momentum-strategy")
      );

      // Replaying identical handoff must be idempotent
      const handoff2 = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle/handoff`, {
        method: "POST",
        token: artistToken,
        body: { handoff: handoffPayload },
      });
      assert.equal(handoff2.status, 200);
      assert.equal(handoff2.json.applied, false);
      assert.equal(handoff2.json.alreadyApplied, true);
      assert.equal(db.getProjects(artistWorkspaceId).length, projectsBefore + 1);
    });
  });

  describe("5. Retention Eligibility, Frequency Capping, One-Click Unsubscribe & Honest Email Readiness", () => {
    it("enforces weekly lifecycle frequency caps, quietMode, unsubscribe persistence, and honest unconfigured email status", async () => {
      const now = new Date("2026-12-11T12:00:00.000Z");
      const basePrefs = {
        emailNotifications: true,
        lifecycleUpdates: true,
        reviewReadyAlerts: true,
        clarificationAlerts: true,
        revisionAlerts: true,
        deliveryAlerts: true,
        blockedAlerts: true,
        releaseAlerts: true,
        billingAlerts: true,
        weeklyDigestOptIn: true,
        digestFrequency: "weekly" as const,
        maxWeeklyLifecycleEmails: 2,
        quietMode: false,
      };

      // Quiet mode suppresses both in-app and email
      const quietCheck = evaluateRetentionNotificationEligibility({
        prefs: { ...basePrefs, quietMode: true },
        userEmail: "artist25@keedohub.test",
        outboxRecords: [],
        now,
      });
      assert.equal(quietCheck.allowedInApp, false);
      assert.equal(quietCheck.allowedEmail, false);
      assert.equal(quietCheck.suppressionReason, "suppressed:quiet_mode");

      // Frequency cap of 2 emails/week suppresses 3rd email
      const recentOutbox = [
        {
          id: "ob_1",
          workspaceId: artistWorkspaceId,
          recipientEmail: "artist25@keedohub.test",
          eventType: "lifecycle.dormant",
          channel: "email" as const,
          subject: "Sub 1",
          bodyPreview: "...",
          status: "delivered" as const,
          attempts: 1,
          maxAttempts: 3,
          createdAt: "2026-12-09T10:00:00.000Z",
          updatedAt: "2026-12-09T10:00:00.000Z",
        },
        {
          id: "ob_2",
          workspaceId: artistWorkspaceId,
          recipientEmail: "artist25@keedohub.test",
          eventType: "retention.digest",
          channel: "email" as const,
          subject: "Sub 2",
          bodyPreview: "...",
          status: "delivered" as const,
          attempts: 1,
          maxAttempts: 3,
          createdAt: "2026-12-10T10:00:00.000Z",
          updatedAt: "2026-12-10T10:00:00.000Z",
        },
      ];
      const capCheck = evaluateRetentionNotificationEligibility({
        prefs: basePrefs,
        userEmail: "artist25@keedohub.test",
        outboxRecords: recentOutbox,
        now,
      });
      assert.equal(capCheck.allowedInApp, true);
      assert.equal(capCheck.allowedEmail, false);
      assert.equal(capCheck.suppressionReason, "suppressed:weekly_frequency_cap");
      assert.equal(capCheck.recentWeeklyEmailsCount, 2);

      // One-click unsubscribe endpoint
      const unsubRes = await apiFetch(`/api/workspaces/${artistWorkspaceId}/notifications/unsubscribe`, {
        method: "POST",
        token: artistToken,
      });
      assert.equal(unsubRes.status, 200);
      assert.equal(unsubRes.json.preferences.weeklyDigestOptIn, false);
      assert.equal(unsubRes.json.preferences.digestFrequency, "off");
      assert.equal(unsubRes.json.preferences.emailNotifications, false);
      assert.ok(unsubRes.json.preferences.unsubscribedAt);

      const postUnsubCheck = evaluateRetentionNotificationEligibility({
        prefs: unsubRes.json.preferences,
        userEmail: "artist25@keedohub.test",
        outboxRecords: [],
        now,
      });
      assert.equal(postUnsubCheck.allowedInApp, false);
      assert.equal(postUnsubCheck.allowedEmail, false);
      assert.equal(postUnsubCheck.suppressionReason, "suppressed:unsubscribed");

      // Honest unconfigured email readiness check (never fabricates delivery success)
      process.env.EMAIL_DELIVERY_MODE = "disabled";
      const readiness = emailDeliveryService.getReadiness();
      assert.equal(readiness.status, "unconfigured");
      assert.equal(readiness.configured, false);
      const sendAttempt = await emailDeliveryService.sendEmail({
        to: "artist25@keedohub.test",
        subject: "Test",
        text: "Hello",
      });
      assert.equal(sendAttempt.success, false);
      assert.equal(sendAttempt.status, "disabled");
      delete process.env.EMAIL_DELIVERY_MODE;
    });
  });

  describe("6. Membership Discovery, Cross-Tenant Isolation & Admin Lifecycle Command", () => {
    it("serves transparent 4-bucket membership discovery and enforces tenant & RBAC isolation across lifecycle routes", async () => {
      const artistDiscovery = await apiFetch(`/api/workspaces/${artistWorkspaceId}/membership-discovery`, {
        token: artistToken,
      });
      assert.equal(artistDiscovery.status, 200);
      const disc = artistDiscovery.json.discovery;
      assert.equal(disc.identityType, "artist");
      assert.ok(Array.isArray(disc.breakdown.includedInCurrentPlan) && disc.breakdown.includedInCurrentPlan.length > 0);
      assert.ok(Array.isArray(disc.breakdown.unlockedWithPro) && disc.breakdown.unlockedWithPro.length > 0);
      assert.ok(Array.isArray(disc.breakdown.bespokeStudioServices) && disc.breakdown.bespokeStudioServices.length > 0);
      assert.ok(Array.isArray(disc.breakdown.futureExpansionRoadmap) && disc.breakdown.futureExpansionRoadmap.length > 0);
      assert.equal(typeof disc.usageHeadroom.storagePct, "number");
      assert.equal(typeof disc.usageHeadroom.requestsPct, "number");
      assert.ok(Array.isArray(disc.plans) && disc.plans.length >= 2);

      // Cross-tenant outsider must be blocked (403) across all workspace lifecycle routes
      const crossDraft = await apiFetch(`/api/onboarding/draft?workspaceId=${artistWorkspaceId}`, {
        token: outsiderToken,
      });
      assert.equal(crossDraft.status, 403);

      const crossLifecycle = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle`, {
        token: outsiderToken,
      });
      assert.equal(crossLifecycle.status, 403);

      const crossEvent = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle/events`, {
        method: "POST",
        token: outsiderToken,
        body: { eventType: "test", idempotencyKey: "cross_1" },
      });
      assert.equal(crossEvent.status, 403);

      const crossHandoff = await apiFetch(`/api/workspaces/${artistWorkspaceId}/lifecycle/handoff`, {
        method: "POST",
        token: outsiderToken,
        body: { handoff: { savedArticleSlugs: ["test"] } },
      });
      assert.equal(crossHandoff.status, 403);

      const crossDiscovery = await apiFetch(`/api/workspaces/${artistWorkspaceId}/membership-discovery`, {
        token: outsiderToken,
      });
      assert.equal(crossDiscovery.status, 403);

      const crossUnsub = await apiFetch(`/api/workspaces/${artistWorkspaceId}/notifications/unsubscribe`, {
        method: "POST",
        token: outsiderToken,
      });
      assert.equal(crossUnsub.status, 403);

      // Non-admin blocked from admin lifecycle endpoints
      const artistAdminOverview = await apiFetch("/api/admin/lifecycle/overview", {
        token: artistToken,
      });
      assert.equal(artistAdminOverview.status, 403);

      const artistAdminSweep = await apiFetch("/api/admin/lifecycle/evaluate", {
        method: "POST",
        token: artistToken,
        body: { triggerRetentionAlerts: true },
      });
      assert.equal(artistAdminSweep.status, 403);

      // Support role can read overview (200) but cannot mutate via evaluate sweep (403)
      const supportOverview = await apiFetch("/api/admin/lifecycle/overview", {
        token: supportToken,
      });
      assert.equal(supportOverview.status, 200);
      assert.equal(supportOverview.json.overview.stateDistribution.length, 12);

      const supportSweep = await apiFetch("/api/admin/lifecycle/evaluate", {
        method: "POST",
        token: supportToken,
        body: { triggerRetentionAlerts: false },
      });
      assert.equal(supportSweep.status, 403);

      // Admin runs evaluation sweep & inspects attribution + funnel + outbox health
      const adminSweep = await apiFetch("/api/admin/lifecycle/evaluate", {
        method: "POST",
        token: adminToken,
        body: { triggerRetentionAlerts: true },
      });
      assert.equal(adminSweep.status, 200);
      assert.ok(adminSweep.json.sweep.evaluated >= 3);
      const overview = adminSweep.json.overview;
      assert.ok(overview.totals.totalWorkspaces >= 3);
      assert.equal(overview.stateDistribution.length, 12);
      assert.equal(overview.activationFunnel.length, 5);
      assert.ok(overview.featureAdoption.length >= 4);
      assert.ok(
        overview.conversionAttribution.some((c: any) => c.source === "kh_culture"),
        "Signup attribution source 'kh_culture' must surface in Admin conversionAttribution"
      );
      assert.ok(overview.notificationHealth.optedOutWorkspaces >= 1);
      assert.ok(Array.isArray(overview.recentEvents) && overview.recentEvents.length > 0);
    });
  });

  describe("7. Migration v21 Idempotence", () => {
    it("initializes lifecycle collections non-destructively and remains strictly idempotent across repeated runs", () => {
      const snap = db.getDatabaseSnapshot();
      assert.equal((snap.platform_settings as any).lifecycleIntelligenceInitialized_v21, true);
      assert.ok(Array.isArray(snap.lifecycle_states) && snap.lifecycle_states.length >= 3);

      const clone = structuredClone(snap);
      const countBefore = clone.lifecycle_states.length;
      const passOne = runDomainMigrations(clone);
      assert.ok(passOne.version >= 21);
      assert.equal(passOne.appliedSteps.includes("migrate_v21_lifecycle_intelligence"), false);

      const passTwo = runDomainMigrations(clone);
      assert.equal(passTwo.version, passOne.version);
      assert.equal(passTwo.changed, false);
      assert.equal(clone.lifecycle_states.length, countBefore);
    });
  });
});
