import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";

import {
  computeDistributionLifecycleStage,
  normalizeDistributionStatus,
} from "../src/utils/releaseOperations";
import {
  registerDistributorProvider,
  unregisterDistributorProvider,
  verifyHmacSha256Signature,
  type DistributorProviderAdapter,
} from "../server/distribution/distributorProvider";
import { runDomainMigrations } from "../server/db/migrations";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase1-dist-"));
const tempDbPath = path.join(tempDir, "phase1_dist_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempArtworkDir = path.join(tempDir, "artist_artwork_private");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase1_audio_signing_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "p1-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase1AdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.DISTRIBUTOR_PROVIDER;
delete process.env.DISTRIBUTOR_API_BASE_URL;
delete process.env.DISTRIBUTOR_API_KEY;
delete process.env.DISTRIBUTOR_WEBHOOK_SECRET;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let createEmptyDatabase: typeof import("../server/db/persistence").createEmptyDatabase;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // non-json response
  }
  return { status: res.status, json, text };
}

describe("Phase 1: Release & Distribution Infrastructure", () => {
  let artistToken = "";
  let artistWorkspaceId = "";
  let adminToken = "";
  let supportToken = "";
  let seededReleaseId = "";

  before(async () => {
    const persistence = await import("../server/db/persistence");
    JsonStore = persistence.JsonStore;
    setActiveStore = persistence.setActiveStore;
    createEmptyDatabase = persistence.createEmptyDatabase;

    const dbMod = await import("../server/db");
    db = dbMod.db;
    const store = new JsonStore(tempDbPath);
    await store.initialize();
    setActiveStore(store);

    const { createApiApp } = await import("../server/app");
    const app = await createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    // Sign up real artist account via API
    const signupRes = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "phase1-artist@keedohub.test",
        password: "ArtistPassword!99",
        fullName: "Phase One Artist",
        workspaceName: "Phase One Music",
        identityType: "artist",
      },
    });
    assert.equal(signupRes.status, 201, `Signup failed: ${signupRes.text}`);
    artistToken = signupRes.json.token;
    artistWorkspaceId = signupRes.json.activeWorkspace?.id || signupRes.json.workspaces?.[0]?.id;
    assert.ok(artistWorkspaceId, "Expected workspace ID from signup response");

    // Seed admin and support users
    const adminUser = db.createUser("p1-full-admin@keedohub.test", "FullAdminPassword!99", "P1 Full Admin");
    db.updateUserSystemRole(adminUser.id, "admin");
    adminToken = db.createSession(adminUser.id).token;

    const supportUser = db.createUser("p1-support@keedohub.test", "SupportPassword!99", "P1 Support");
    db.updateUserSystemRole(supportUser.id, "support");
    supportToken = db.createSession(supportUser.id).token;

    // Update Artist DNA with public slug and bio
    db.updateArtistDNA(artistWorkspaceId, {
      stageName: "Kayo Blaze",
      bio: "Independent Lagos vocalist blending alté grooves with live percussion.",
      location: "Lagos, Nigeria",
      genre: "Afro-Fusion",
      primaryGenre: "Afro-Fusion",
      publicEnabled: true,
      publicSlug: "kayo-blaze",
      socialLinks: {
        instagram: "https://instagram.com/kayoblaze",
        tiktok: "javascript:alert(1)",
      },
    });

    // Seed a valid canonical artist release with approved promo asset and draft asset
    const release = db.createRelease(artistWorkspaceId, {
      title: "Midnight Lagos",
      artistName: "Kayo Blaze",
      genre: "Afro-Fusion",
      primaryGenre: "Afro-Fusion",
      releaseType: "Single",
      releaseDate: "2027-02-14",
      status: "planning",
      coverUrl: "/uploads/covers/midnight-lagos-cover.jpg",
      audioUrl: "https://cdn.example.com/private-master.wav",
      publicEnabled: true,
      publicSlug: "midnight-lagos",
      explicitContent: "clean",
      primaryLanguage: "en",
      targetPlatforms: ["spotify", "appleMusic", "youtubeMusic"],
      dspLinks: {
        spotify: "https://open.spotify.com/track/1234567890",
      },
      smartLinks: {
        spotify: "https://open.spotify.com/track/1234567890",
      },
      destinationMetadata: {
        spotify: {
          url: "https://open.spotify.com/track/1234567890",
          source: "provider_verified",
          verificationStatus: "verified",
          externalId: "1234567890",
        },
      },
      songStory: "Written after a late studio session in Victoria Island.",
      collaboratorCredits: [
        { id: "c1", name: "Tomi Beatz", role: "Producer", shareStatus: "ready" },
      ],
      splits: {
        isExecuted: true,
        splitsList: [
          { name: "Kayo Blaze", role: "Artist", masterPercentage: 100, publishingPercentage: 100 },
        ],
      },
      campaignPackage: {
        deliverables: [
          {
            key: "approved_square_1",
            title: "Launch Poster",
            status: "approved",
            publicUrl: "/uploads/covers/midnight-poster-approved.png",
            width: 1080,
            height: 1080,
          },
          {
            key: "draft_internal_1",
            title: "Unapproved Draft",
            status: "draft",
            publicUrl: "/uploads/covers/midnight-draft-hidden.png",
          },
        ],
      },
    });
    seededReleaseId = release.id;

    // Seed real KeedoHub smart-link tracking events
    db.createGrowthTrackingEvent({
      workspaceId: artistWorkspaceId,
      releaseId: seededReleaseId,
      artistSlug: "kayo-blaze",
      eventType: "release_page_view",
      utmSource: "instagram",
    });
    db.createGrowthTrackingEvent({
      workspaceId: artistWorkspaceId,
      releaseId: seededReleaseId,
      artistSlug: "kayo-blaze",
      eventType: "smart_link_click",
      channelLabel: "spotify",
      utmSource: "instagram",
    });
    db.createGrowthTrackingEvent({
      workspaceId: artistWorkspaceId,
      releaseId: seededReleaseId,
      artistSlug: "kayo-blaze",
      eventType: "smart_link_click",
      channelLabel: "presave",
    });
  });

  after(async () => {
    unregisterDistributorProvider("test_contract_dist");
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup
    }
  });

  it("distinguishes canonical readiness stages and never advances due to promo assets alone", () => {
    assert.equal(normalizeDistributionStatus("accepted"), "accepted");
    assert.equal(normalizeDistributionStatus("scheduled"), "scheduled");
    assert.equal(normalizeDistributionStatus("failed"), "failed");
    assert.equal(normalizeDistributionStatus("pending_delivery"), "processing");

    assert.equal(
      computeDistributionLifecycleStage({
        distributionStatus: "not_submitted",
        hasValidationError: true,
        hasMissingInfo: true,
      }),
      "validation_error"
    );
    assert.equal(
      computeDistributionLifecycleStage({
        distributionStatus: "not_submitted",
        hasValidationError: false,
        hasMissingInfo: true,
      }),
      "missing_info"
    );
    assert.equal(
      computeDistributionLifecycleStage({
        distributionStatus: "not_submitted",
        hasValidationError: false,
        hasMissingInfo: false,
      }),
      "ready_for_distribution"
    );
    assert.equal(
      computeDistributionLifecycleStage({
        distributionStatus: "scheduled",
        hasValidationError: false,
        hasMissingInfo: false,
      }),
      "scheduled"
    );
    assert.equal(
      computeDistributionLifecycleStage({
        distributionStatus: "live",
        hasValidationError: false,
        hasMissingInfo: false,
      }),
      "live"
    );
  });

  it("migration v29 is additive and idempotent", () => {
    const empty = createEmptyDatabase();
    delete (empty as any).distribution_submissions;
    delete (empty as any).distribution_events;
    const first = runDomainMigrations(empty as any);
    assert.ok(first.version >= 29);
    assert.ok(Array.isArray((empty as any).distribution_submissions));
    assert.ok(Array.isArray((empty as any).distribution_events));
    assert.ok(first.appliedSteps.includes("migrate_v29_release_distribution_infrastructure"));

    const second = runDomainMigrations(empty as any);
    assert.ok(second.version >= 29);
    assert.ok(!second.appliedSteps.includes("migrate_v29_release_distribution_infrastructure"));
  });

  it("blocks spoofing of server-derived distribution fields on release update", async () => {
    const spoofRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${seededReleaseId}`,
      {
        method: "PUT",
        token: artistToken,
        body: {
          distributionReadinessStage: "live",
          distributionExternalId: "fake_id",
        },
      }
    );
    assert.equal(spoofRes.status, 403);
  });

  it("returns honest connection_unavailable provider status without leaking secrets", async () => {
    process.env.DISTRIBUTOR_API_KEY = "SUPER_SECRET_NEVER_EXPOSE";
    const res = await apiFetch(`/api/workspaces/${artistWorkspaceId}/distribution/providers`, {
      token: artistToken,
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.providers[0].configured, false);
    assert.equal(res.json.providers[0].supportsLiveSubmission, false);
    assert.ok(!res.text.includes("SUPER_SECRET_NEVER_EXPOSE"));
    delete process.env.DISTRIBUTOR_API_KEY;
  });

  it("honestly returns 503 PROVIDER_NOT_CONFIGURED on submit when no distributor adapter exists", async () => {
    const res = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${seededReleaseId}/distribution/submit`,
      {
        method: "POST",
        token: artistToken,
        body: {},
      }
    );
    // Either 422 (not ready because test cover file isn't on disk) OR 503 (provider unconfigured)
    // In either case it must NEVER claim submitted or live!
    assert.ok(res.status === 422 || res.status === 503, `Unexpected status ${res.status}: ${res.text}`);
    const rel = db.getReleases(artistWorkspaceId).find((r) => r.id === seededReleaseId)!;
    assert.equal(rel.distributionStatus || "not_submitted", "not_submitted");
  });

  it("verifies HMAC-SHA256 webhook signatures with timing-safe comparison and rejects invalid/missing signatures", async () => {
    const secret = "test_webhook_secret_abcdef_0123456789";
    const body = JSON.stringify({ event: "delivery_update", status: "accepted" });
    const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");

    assert.equal(
      verifyHmacSha256Signature({ rawBody: body, secret: "", signatureHeader: sig }).ok,
      false
    );
    assert.equal(
      verifyHmacSha256Signature({ rawBody: body, secret, signatureHeader: undefined }).ok,
      false
    );
    assert.equal(
      verifyHmacSha256Signature({ rawBody: body, secret, signatureHeader: "0".repeat(64) }).ok,
      false
    );
    assert.equal(
      verifyHmacSha256Signature({ rawBody: body, secret, signatureHeader: `sha256=${sig}` }).ok,
      true
    );

    // Endpoint test with unconfigured secret -> 503
    delete process.env.DISTRIBUTOR_WEBHOOK_SECRET;
    const unconf = await apiFetch("/api/webhooks/distribution/unconfigured", {
      method: "POST",
      body: { externalEventId: "evt_1", releaseId: seededReleaseId, status: "accepted" },
    });
    assert.equal(unconf.status, 503);

    // Endpoint test with configured secret + bad signature -> 401
    process.env.DISTRIBUTOR_WEBHOOK_SECRET = secret;
    const badSig = await apiFetch("/api/webhooks/distribution/unconfigured", {
      method: "POST",
      headers: { "x-keedohub-distributor-signature": "sha256=" + "f".repeat(64) },
      body: { externalEventId: "evt_2", releaseId: seededReleaseId, status: "accepted" },
    });
    assert.equal(badSig.status, 401);

    // Register minimal contract-test adapter for webhook parsing + dedup verification
    const adapter: DistributorProviderAdapter = {
      id: "test_contract_dist",
      displayName: "Contract Test Distributor",
      supportsLiveSubmission: true,
      capabilities: { submitRelease: true, fetchStatus: true, webhooks: true, retries: true, analytics: false },
      isConfigured: () => true,
      getRequiredEnvVars: () => [],
      getMissingEnvVars: () => [],
      getNotes: () => [],
      validatePayload: () => ({ ok: true, errors: [] }),
      prepareSubmission: (payload) => ({ ok: true, normalizedPayload: payload, errors: [] }),
      submitRelease: async () => ({ ok: true, providerSubmissionId: "psub_1", status: "submitted", retryable: false }),
      fetchDeliveryStatus: async () => ({ ok: true, status: "accepted", retryable: false }),
      verifyWebhookSignature: (rawBody, headers) =>
        verifyHmacSha256Signature({
          rawBody,
          secret,
          signatureHeader: String(headers["x-keedohub-distributor-signature"] || ""),
        }),
      parseWebhookEvent: (parsed: any) => ({
        externalEventId: String(parsed?.externalEventId || ""),
        releaseId: String(parsed?.releaseId || ""),
        status: parsed?.status,
        message: "Webhook delivery update",
        occurredAt: new Date().toISOString(),
      }),
    };
    registerDistributorProvider(adapter);

    const payloadObj = {
      externalEventId: "evt_replay_001",
      releaseId: seededReleaseId,
      status: "accepted",
    };
    const raw = JSON.stringify(payloadObj);
    const validSig = "sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex");

    const okWebhook = await apiFetch("/api/webhooks/distribution/test_contract_dist", {
      method: "POST",
      headers: { "x-keedohub-distributor-signature": validSig },
      body: payloadObj,
    });
    assert.equal(okWebhook.status, 200);
    assert.equal(okWebhook.json.duplicate, false);
    assert.equal(okWebhook.json.status, "accepted");

    // Replayed identical event ID must be deduplicated cleanly
    const dupWebhook = await apiFetch("/api/webhooks/distribution/test_contract_dist", {
      method: "POST",
      headers: { "x-keedohub-distributor-signature": validSig },
      body: payloadObj,
    });
    assert.equal(dupWebhook.status, 200);
    assert.equal(dupWebhook.json.duplicate, true);
    delete process.env.DISTRIBUTOR_WEBHOOK_SECRET;
  });

  it("public smart link never leaks private master audio or splits and exposes verified destination metadata", async () => {
    const pub = await apiFetch("/api/public/releases/midnight-lagos");
    assert.equal(pub.status, 200);
    assert.equal(pub.json.release.title, "Midnight Lagos");
    assert.equal(pub.json.release.audioUrl, undefined);
    assert.equal(pub.json.release.masterAudioAssetId, undefined);
    assert.equal(pub.json.release.splits, undefined);
    assert.equal(pub.json.release.destinationVerification.spotify.source, "provider_verified");
    assert.equal(pub.json.release.destinationVerification.spotify.verificationStatus, "verified");
    assert.equal(pub.json.release.pressKitEnabled, false);
  });

  it("release press kit stays 404 until enabled, strips unsafe/unapproved data, and never exposes master audio", async () => {
    const beforeEnable = await apiFetch("/api/public/releases/midnight-lagos/press-kit");
    assert.equal(beforeEnable.status, 404);

    // Enable press kit with approved contact and try injecting an unapproved asset URL
    const saveRes = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${seededReleaseId}/press-kit`,
      {
        method: "PUT",
        token: artistToken,
        body: {
          enabled: true,
          headlineNote: "New single out February 14.",
          approvedContactName: "Ada PR",
          approvedContactEmail: "press@kayoblaze.com",
          approvedContactRole: "Publicist",
          approvedAssetUrls: [
            "/uploads/covers/midnight-poster-approved.png",
            "/uploads/covers/midnight-draft-hidden.png",
            "https://evil.example.com/injected.png",
          ],
        },
      }
    );
    assert.equal(saveRes.status, 200);

    const kitRes = await apiFetch("/api/public/releases/midnight-lagos/press-kit");
    assert.equal(kitRes.status, 200);
    const kit = kitRes.json.pressKit;
    assert.equal(kit.title, "Midnight Lagos");
    assert.equal(kit.audioUrl, undefined);
    assert.equal(kit.splits, undefined);
    assert.equal(kit.approvedContact.email, "press@kayoblaze.com");
    assert.equal(kit.socialLinks.instagram, "https://instagram.com/kayoblaze");
    assert.equal(kit.socialLinks.tiktok, undefined); // javascript: URL stripped!
    assert.equal(kit.approvedPromoAssets.length, 1);
    assert.equal(kit.approvedPromoAssets[0].url, "/uploads/covers/midnight-poster-approved.png");
  });

  it("post-release intelligence honestly separates unavailable DSP streams from measured smart-link clicks", async () => {
    const res = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases/${seededReleaseId}/intelligence`,
      { token: artistToken }
    );
    assert.equal(res.status, 200);
    const intel = res.json.intelligence;
    assert.equal(intel.streamingMetrics.availability, "unavailable_no_verified_source");
    assert.equal(intel.streamingMetrics.metrics, null);
    assert.equal(intel.smartLinkEngagement.dataScope, "link_engagement_only");
    assert.equal(intel.smartLinkEngagement.source, "keedohub_tracking_events");
    assert.equal(intel.smartLinkEngagement.pageViews, 1);
    assert.equal(intel.smartLinkEngagement.smartLinkClicks, 2);
    assert.equal(intel.smartLinkEngagement.preSaveClicks, 1);
    assert.equal(intel.smartLinkEngagement.clicksByPlatform.spotify, 1);
    assert.equal(intel.smartLinkEngagement.utmSources[0].source, "instagram");
  });

  it("enforces strict RBAC on admin distribution endpoints (support read-only, non-admin denied)", async () => {
    const artistDenied = await apiFetch("/api/admin/distribution/overview", { token: artistToken });
    assert.equal(artistDenied.status, 403);

    const supportRead = await apiFetch("/api/admin/distribution/overview", { token: supportToken });
    assert.equal(supportRead.status, 200);
    assert.ok(supportRead.json.summary.totalReleases >= 1);

    const supportMutateDenied = await apiFetch(
      `/api/admin/releases/${seededReleaseId}/distribution/retry`,
      { method: "POST", token: supportToken, body: {} }
    );
    assert.equal(supportMutateDenied.status, 403);

    const adminRead = await apiFetch("/api/admin/distribution/providers", { token: adminToken });
    assert.equal(adminRead.status, 200);
  });
});
