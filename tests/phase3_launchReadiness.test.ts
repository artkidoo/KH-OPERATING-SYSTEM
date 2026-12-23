import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase3-test-"));
const tempDbPath = path.join(tempDir, "phase3_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase3_launch_readiness_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p3@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase3SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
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
  return { status: res.status, json, text };
}

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function signupArtist(email: string, name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ArtistValidPassword!2026",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    workspace: res.json.workspaces[0] as { id: string; name: string },
    user: res.json.user as { id: string; email: string },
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
  assert.equal(res.status, 200, `Admin login failed: ${res.text}`);
  return res.json.token as string;
}

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
}

describe("KEEDOHUB PHASE 3 — FINAL EXPERIENCE, INTEGRATION & LAUNCH READINESS", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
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
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("delivers artist-first public homepage, retired brand 404, clean sitemap/robots, and health checks", async () => {
    const hpRes = await apiFetch("/api/public/homepage");
    assert.equal(hpRes.status, 200);
    assert.ok(hpRes.json.variantConfig, "Expected active variant config");
    assert.match(
      `${hpRes.json.variantConfig.artistHeadline} ${hpRes.json.variantConfig.artistSubheadline}`,
      /artist|release|music|creative infrastructure/i
    );
    assert.equal(
      /business|brand os|corporate|company profile/i.test(hpRes.json.variantConfig.heroSubheadline || ""),
      false,
      "Homepage hero subheadline should remain artist-first"
    );

    const retiredBrandRes = await apiFetch("/api/public/brands/sample-brand");
    assert.equal(retiredBrandRes.status, 404);

    const sitemapRes = await apiFetch("/sitemap.xml");
    assert.equal(sitemapRes.status, 200);
    assert.ok(sitemapRes.text.includes("/for-artists"));
    assert.equal(sitemapRes.text.includes("/for-businesses"), false);
    assert.equal(sitemapRes.text.includes("/brand/"), false);

    const robotsRes = await apiFetch("/robots.txt");
    assert.equal(robotsRes.status, 200);
    assert.ok(robotsRes.text.includes("Disallow: /admin"));
    assert.ok(robotsRes.text.includes("Disallow: /workspace"));
    assert.ok(robotsRes.text.includes("Disallow: /api"));

    const healthRes = await apiFetch("/api/health");
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.json.status, "online");

    const readyRes = await apiFetch("/api/ready");
    assert.equal(readyRes.status, 200);
    assert.equal(readyRes.json.status, "ready");
    assert.equal(readyRes.json.checks.persistence.ok, true);
    assert.equal(readyRes.json.checks.audioStorage.ok, true);
  });

  it("removes customer-facing Brand/Business entry points, switchers, and unsafe HTML sinks in client source", () => {
    const onboarding = readSrc("src/components/onboarding/OnboardingModal.tsx");
    assert.equal(onboarding.includes("Brand & Business"), false);
    assert.equal(onboarding.includes("Brand OS"), false);

    const authModal = readSrc("src/components/AuthModal.tsx");
    assert.equal(authModal.includes("Brand / Business"), false);
    assert.equal(authModal.includes("Brand & Business"), false);

    const briefModal = readSrc("src/components/BriefModal.tsx");
    assert.equal(briefModal.includes("Brand Identity"), false);
    assert.equal(briefModal.includes("Business Brief"), false);

    const hero = readSrc("src/components/HeroStudioOS.tsx");
    assert.equal(hero.includes("For Businesses"), false);
    assert.equal(hero.includes("#businesses"), false);
    assert.ok(hero.includes('id="post-release-momentum"'));

    const docs = readSrc("src/components/pages/DocumentationPage.tsx");
    assert.equal(docs.includes('href="#brand-os"'), false);
    assert.ok(docs.includes('href="#career-kits"'));
    assert.ok(docs.includes('id="career-kits"'));

    const faq = readSrc("src/components/pages/FAQPage.tsx");
    assert.equal(faq.includes("Brand OS"), false);

    const releasesView = readSrc("src/components/workspace/ReleasesView.tsx");
    assert.equal(releasesView.includes("dangerouslySetInnerHTML"), false);
  });

  it("executes full end-to-end Artist Creative Infrastructure workflow from onboarding through delivery, library, EPK, and membership", async () => {
    // 1. Artist signup (artist-only path)
    const artist = await signupArtist("launch-ready-artist@keedohub.test", "Nadia Keys");
    const adminToken = await loginAdmin();

    // 2. Onboarding initialization
    const initRes = await apiFetch("/api/onboarding/initialize", {
      method: "POST",
      token: artist.token,
      body: {
        workspaceId: artist.workspace.id,
        identityType: "artist",
        name: "Nadia Keys",
        genreOrNiche: "Afro-Soul",
        stage: "Pre-release",
        primaryGoal: "Launch debut single and sustain post-release promotion",
      },
    });
    assert.equal(initRes.status, 200, `Onboarding initialize failed: ${initRes.text}`);

    // 3. Artist DNA update
    const dnaRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        artistName: "Nadia Keys",
        genre: "Afro-Soul",
        bio: "Independent vocalist and songwriter crafting warm nocturnal Afro-Soul records.",
        preferences: {
          preferredReleaseStyle: "Single",
          creativeDirection: {
            visualMood: "Warm film noir and amber light",
            preferredImagery: "Stage silhouettes & close-up portraits",
            typographyCharacter: "Editorial Grotesk",
          },
        },
      },
    });
    assert.equal(dnaRes.status, 200, `Artist DNA update failed: ${dnaRes.text}`);

    // 4. Create Release + Attach private MP3 track + Verify draft non-disclosure then explicit public showcase
    const blockedCreate = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Golden Hour Traffic",
        artistName: "Nadia Keys",
        releaseType: "Single",
        genre: "Afro-Soul",
        releaseDate: "2026-11-20",
      },
    });
    assert.equal(blockedCreate.status, 400);
    assert.equal(blockedCreate.json.code, "RELEASE_CORE_ASSETS_REQUIRED");

    const seededDraft = db.createRelease(artist.workspace.id, {
      title: "Golden Hour Traffic",
      artistName: "Nadia Keys",
      releaseType: "Single",
      genre: "Afro-Soul",
      releaseDate: "2026-11-20",
      songStory: "Written on a late evening ride across Third Mainland Bridge.",
      publicEnabled: true,
      publicSlug: "golden-hour-traffic-nadia",
      status: "draft",
    });
    const releaseId = seededDraft.id as string;

    // Draft release must stay private (404) even if publicEnabled is pre-set
    const draftPublicCheck = await apiFetch("/api/public/releases/golden-hour-traffic-nadia");
    assert.equal(draftPublicCheck.status, 404);

    const mp3Payload = Buffer.concat([
      Buffer.from("ID3\x04\x00\x00\x00\x00\x00\x10", "ascii"),
      Buffer.alloc(128, 0x41),
    ]);
    const trackUploadRes = await fetch(
      `${baseUrl}/api/workspaces/${artist.workspace.id}/releases/${releaseId}/tracks`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${artist.token}`,
          "Content-Type": "audio/mpeg",
          "x-file-name": "golden-hour-traffic.mp3",
          "x-track-title": "Golden Hour Traffic",
          "x-track-number": "1",
        },
        body: mp3Payload,
      }
    );
    const trackUploadJson = await trackUploadRes.json();
    assert.equal(trackUploadRes.status, 201, `Track upload failed: ${JSON.stringify(trackUploadJson)}`);
    assert.equal(trackUploadJson.track?.title, "Golden Hour Traffic");

    const publishRelRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${releaseId}`, {
      method: "PUT",
      token: artist.token,
      body: {
        status: "scheduled",
        publicEnabled: true,
        publicSlug: "golden-hour-traffic-nadia",
      },
    });
    assert.equal(publishRelRes.status, 200, `Release publish update failed: ${publishRelRes.text}`);

    const pubReleaseRes = await apiFetch("/api/public/releases/golden-hour-traffic-nadia");
    assert.equal(pubReleaseRes.status, 200, `Public release showcase failed: ${pubReleaseRes.text}`);
    assert.equal(pubReleaseRes.json.release.title, "Golden Hour Traffic");
    assert.equal(pubReleaseRes.json.release.tracks?.length, 1);
    // Ensure private workspace secrets, audio URLs, or internal notes never leak on public showcase
    assert.equal(pubReleaseRes.json.release.workspaceId, undefined);
    assert.equal(pubReleaseRes.json.release.internalNotes, undefined);
    assert.equal(pubReleaseRes.json.release.masterAudioUrl, undefined);
    assert.equal(pubReleaseRes.json.release.tracks?.[0]?.audioAssetId, undefined);

    // 5. Post-release Content Engine creation
    const contentRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/content-items`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Week 2 Acoustic Verse Cut",
        platform: "tiktok",
        contentType: "Live / Acoustic Performance",
        contentPillar: "Live & Community",
        hook: "Stripped back chorus over electric piano",
        copy: "Full version streaming everywhere.",
        releaseId,
        releaseTitle: "Golden Hour Traffic",
        scheduledDate: "2026-12-04",
        status: "ready",
      },
    });
    assert.equal(contentRes.status, 201, `Content creation failed: ${contentRes.text}`);

    // 6. Verify Milestone 1 Cover Artwork gate before commissioning Cover Artwork
    const gatedPromoReq = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Golden Hour Traffic Promo Reel Pack",
        requestType: "release_promo_kit",
        serviceName: "Release Promo & Visual Pack",
        releaseId,
        briefDetails: "Vertical reels motion templates + square carousel cards",
      },
    });
    assert.equal(gatedPromoReq.status, 409);
    assert.equal(gatedPromoReq.json.code, "COVER_APPROVAL_REQUIRED");

    const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Golden Hour Traffic Cover Artwork",
        requestType: "single_artwork",
        serviceName: "Cover Artwork",
        releaseId,
        briefDetails: "3000x3000 warm film noir & amber twilight portrait cover artwork",
      },
    });
    assert.equal(reqRes.status, 201, `Creative request failed: ${reqRes.text}`);

    // 7. Admin moves production job through review & submits deliverable to Client Review
    const jobsRes = await apiFetch(`/api/admin/production/jobs`, { token: adminToken });
    assert.equal(jobsRes.status, 200);
    const job = (jobsRes.json.jobs || []).find(
      (j: any) => j.workspaceId === artist.workspace.id && j.serviceName === "Cover Artwork"
    );
    assert.ok(job, "Expected production job linked to workspace creative request");

    const inProdRes = await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "IN_PRODUCTION", note: "Started cover artwork Milestone 1" },
    });
    assert.equal(inProdRes.status, 200, `Transition to IN_PRODUCTION failed: ${inProdRes.text}`);

    const addDelivRes = await apiFetch(`/api/admin/production/jobs/${job.id}/deliverables`, {
      method: "POST",
      token: adminToken,
      body: { title: "Golden Hour Cover Master V1", category: "artwork", format: "PNG", specs: "3000x3000px" },
    });
    assert.equal(addDelivRes.status, 201, `Add deliverable failed: ${addDelivRes.text}`);
    const prodDeliverableId = addDelivRes.json.deliverable.id as string;

    const uploadVerRes = await apiFetch(
      `/api/admin/production/jobs/${job.id}/deliverables/${prodDeliverableId}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          versionLabel: "V1",
          fileType: "image/png",
          fileSizeBytes: 240000,
          previewUrl: "https://cdn.example.com/golden-hour-cover-v1.png",
          fileUrl: "https://cdn.example.com/golden-hour-cover-v1.png",
          notes: "Ready for artist proof check",
        },
      }
    );
    assert.equal(uploadVerRes.status, 201, `Upload deliverable version failed: ${uploadVerRes.text}`);

    const clientReviewRes = await apiFetch(`/api/admin/production/jobs/${job.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "CLIENT_REVIEW", note: "Sent to artist Review Room" },
    });
    assert.equal(clientReviewRes.status, 200, `Transition to CLIENT_REVIEW failed: ${clientReviewRes.text}`);

    // 8. Artist inspects Review Room production job and approves Milestone 1 Cover Artwork
    const wsJobsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs`, {
      token: artist.token,
    });
    assert.equal(wsJobsRes.status, 200);
    const reviewJob = (wsJobsRes.json.jobs || []).find((j: any) => j.id === job.id);
    assert.ok(reviewJob, "Expected production job visible in artist Review Room");
    assert.equal(reviewJob.status, "CLIENT_REVIEW");

    const approveRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/production-jobs/${job.id}/approve`,
      {
        method: "POST",
        token: artist.token,
        body: { deliverableId: prodDeliverableId, versionNumber: 1, finalizeNow: false },
      }
    );
    assert.equal(approveRes.status, 200, `Artist deliverable approval failed: ${approveRes.text}`);

    // 9. Admin delivers finalized assets into Workspace Vault & Artist checks Library, unlocked Promo Request, EPK & Membership
    const deliverRes = await apiFetch(`/api/admin/production/jobs/${job.id}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { note: "Final approved cover delivered", idempotencyKey: `deliver-${job.id}` },
    });
    assert.equal(deliverRes.status, 201, `Job deliver failed: ${deliverRes.text}`);

    const unlockedPromoReq = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Golden Hour Traffic Promo Reel Pack",
        requestType: "release_promo_kit",
        serviceName: "Release Promo & Visual Pack",
        releaseId,
        briefDetails: "Vertical reels motion templates + square carousel cards",
      },
    });
    assert.equal(unlockedPromoReq.status, 201, `Downstream promo request should unlock after cover delivery: ${unlockedPromoReq.text}`);

    const assetsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/assets`, {
      token: artist.token,
    });
    assert.equal(assetsRes.status, 200);
    assert.ok((assetsRes.json.assets || []).length >= 1, "Delivered asset should populate Library");

    const docsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/document-catalog`, {
      token: artist.token,
    });
    assert.equal(docsRes.status, 200);
    assert.ok((docsRes.json.templates || []).length >= 1, "Artist document catalog should include published templates");

    const memberRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/membership`, {
      token: artist.token,
    });
    assert.equal(memberRes.status, 200);
    assert.equal(memberRes.json.workspace?.identityType, "artist");
    assert.equal(
      memberRes.json.entitlements?.effectivePlanCode || memberRes.json.entitlements?.planCode,
      "artist_free"
    );
    const activeArtistPlans = (memberRes.json.availablePlans || []).filter(
      (p: any) => p.availability === "active"
    );
    assert.equal(
      activeArtistPlans.some((p: any) => p.plan === "artist_free"),
      false,
      "Retired artist_free must not be presented as an active plan"
    );
    const freePlanEntry = (memberRes.json.availablePlans || []).find(
      (p: any) => p.plan === "artist_free"
    );
    if (freePlanEntry) {
      assert.equal(freePlanEntry.purchasable, false);
    }
    assert.ok(activeArtistPlans.some((p: any) => p.plan === "artist_pro" && p.purchasable === true));
    assert.ok(activeArtistPlans.some((p: any) => p.plan === "artist_premier" && p.purchasable === true));
    assert.equal(
      (memberRes.json.availablePlans || []).some((p: any) => String(p.plan).startsWith("brand_")),
      false
    );

    // 10. Verify another user cannot read this artist's workspace
    const outsider = await signupArtist("outsider-p3@keedohub.test", "Other Artist");
    const crossTenantRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      token: outsider.token,
    });
    assert.equal(crossTenantRes.status, 403);
  });
});
