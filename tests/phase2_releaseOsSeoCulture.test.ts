import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase2-release-seo-"));
const tempDbPath = path.join(tempDir, "phase2_release_seo_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempArtworkDir = path.join(tempDir, "artist_artwork_private");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase2_release_seo_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-p2r@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase2ReleasePassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let runSeoAudit: typeof import("../server/seo/seoService").runSeoAudit;
let syncPublishedReleaseCultureAnnouncement: typeof import("../server/domain/cultureEngine").syncPublishedReleaseCultureAnnouncement;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; headers: Headers; json: any; text: string; buf: Buffer }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const ab = await res.arrayBuffer();
  const buf = Buffer.from(ab);
  const text = buf.toString("utf-8");
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text, buf };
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
      password: "ValidPassword!2026",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; name: string },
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

describe("PHASE 2 — EXPANDED ROLLOUT PACKS, NON-BLOCKING UNLOCK, DSP LINKS & SEO/CULTURE", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const seoMod = await import("../server/seo/seoService");
    runSeoAudit = seoMod.runSeoAudit;
    const cultureMod = await import("../server/domain/cultureEngine");
    syncPublishedReleaseCultureAnnouncement = cultureMod.syncPublishedReleaseCultureAnnouncement;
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
    await db.shutdown();
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Assembles 23 campaign deliverables including Streaming & Motion Pack and Storytelling Track Breakdown", async () => {
    const artist = await signupArtist("pack23@keedohub.test", "Temson Pulse");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    db.updateArtistDNA(wsId, {
      stageName: "Temson Pulse",
      artistName: "Temson Pulse",
      primaryGenre: "Afro-Soul",
      secondaryGenres: ["Alt-R&B"],
      location: "Lagos, Nigeria",
      bio: "Warm acoustic percussion meets late-night nocturnal synth arrangements.",
    } as any);

    const rel = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Lantern Harbor",
        artistName: "Temson Pulse",
        releaseType: "Single",
        genre: "Afro-Soul",
        releaseDate: "2027-07-09",
        songStory: "Written during power outages with a Fender Rhodes and handheld recorder.",
        coverUrl: "https://cdn.example.test/lantern-harbor-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    const releaseId = rel.json.release.id as string;

    const asm = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(asm.status, 200, asm.text);
    const pkg = asm.json.campaignPackage;
    assert.equal(pkg.deliverables.length, 23, `Expected 23 deliverables, got ${pkg.deliverables.length}`);

    const keys = new Set(pkg.deliverables.map((d: any) => d.key));
    for (const requiredKey of [
      "spotify_canvas_vertical_loop",
      "apple_music_motion_artwork",
      "visualizer_short_loop",
      "storytelling_track_breakdown",
    ]) {
      assert.ok(keys.has(requiredKey), `Missing expanded rollout deliverable ${requiredKey}`);
    }
    assert.equal(pkg.promoPack.posts.length, 10);
  });

  it("2. Enforces 0-approved privacy gate, unlocks individual approved rollout & promo items immediately, and gates full deliver until 23+10 approved", async () => {
    const artist = await signupArtist("peritem-unlock@keedohub.test", "Kemi Dusk");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    const rel = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Velvet Causeway",
        artistName: "Kemi Dusk",
        releaseType: "Single",
        genre: "Alt-R&B",
        releaseDate: "2027-08-06",
        coverUrl: "https://cdn.example.test/velvet-causeway-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    const releaseId = rel.json.release.id as string;

    const asm = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(asm.status, 200);
    assert.equal(asm.json.campaignPackage.deliverables.length, 23);

    // 0 approved: strict privacy gate holds
    const zeroKit = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/campaign-kit`, {
      token: artist.token,
    });
    assert.equal(zeroKit.status, 200);
    assert.deepEqual(zeroKit.json.campaignPackage.deliverables, []);
    assert.deepEqual(zeroKit.json.campaignPackage.promoPack.posts, []);
    assert.equal(zeroKit.json.campaignPackage.unlockedDeliverableCount, 0);
    assert.equal(zeroKit.json.campaignPackage.unlockedPromoCount, 0);

    const zeroExport = await apiFetch(
      `/api/workspaces/${wsId}/releases/${releaseId}/campaign-kit/spotify_canvas_vertical_loop/export?format=png`,
      { token: artist.token }
    );
    assert.equal(zeroExport.status, 402);

    const zeroPromoExport = await apiFetch(
      `/api/workspaces/${wsId}/releases/${releaseId}/promo-pack/promo_05_out_now/export`,
      { token: artist.token }
    );
    assert.equal(zeroPromoExport.status, 402);

    // Approve 1 rollout deliverable + 1 promo poster as Admin
    const approveOneDeliv = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/spotify_canvas_vertical_loop/review`,
      {
        method: "POST",
        token: adminToken,
        body: { action: "approve" },
      }
    );
    assert.equal(approveOneDeliv.status, 200);

    const approveOnePromo = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/promo_05_out_now/review`,
      {
        method: "POST",
        token: adminToken,
        body: { action: "approve" },
      }
    );
    assert.equal(approveOnePromo.status, 200);

    // Artist immediately sees the 1 unlocked deliverable + 1 unlocked promo poster while unapproved stay locked
    const partialKit = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}/campaign-kit`, {
      token: artist.token,
    });
    assert.equal(partialKit.status, 200);
    const partialPkg = partialKit.json.campaignPackage;
    assert.equal(partialPkg.unlockedDeliverableCount, 1);
    assert.equal(partialPkg.unlockedPromoCount, 1);
    assert.equal(partialPkg.deliverables.length, 1);
    assert.equal(partialPkg.deliverables[0].key, "spotify_canvas_vertical_loop");
    assert.equal(partialPkg.lockedDeliverables.length, 22);
    assert.equal(partialPkg.promoPack.posts.length, 1);
    assert.equal(partialPkg.promoPack.posts[0].key, "promo_05_out_now");

    const partialPromoDeliv = await apiFetch(
      `/api/workspaces/${wsId}/promotion-deliverables?releaseId=${encodeURIComponent(releaseId)}`,
      { token: artist.token }
    );
    assert.equal(partialPromoDeliv.status, 200);
    const unlockedKitItems = (partialPromoDeliv.json.items || []).filter(
      (i: any) => i.sourceType === "campaign_kit_deliverable"
    );
    assert.equal(unlockedKitItems.length, 1);
    assert.equal(unlockedKitItems[0].deliverableKey, "spotify_canvas_vertical_loop");
    assert.equal(partialPromoDeliv.json.promoPacks.length, 1);
    assert.equal(partialPromoDeliv.json.promoPacks[0].posts.length, 1);

    // With legacy_delivered in test mode, sequential unlock progression still blocks exporting
    // a later deliverable out of sequence (409 SEQUENTIAL_UNLOCK_LOCKED); unapproved remain 409.
    const unlockedDelivPng = await apiFetch(
      `/api/workspaces/${wsId}/releases/${releaseId}/campaign-kit/spotify_canvas_vertical_loop/export?format=png`,
      { token: artist.token }
    );
    assert.equal(unlockedDelivPng.status, 409);
    assert.equal(unlockedDelivPng.json?.code, "SEQUENTIAL_UNLOCK_LOCKED");

    const lockedDelivPng = await apiFetch(
      `/api/workspaces/${wsId}/releases/${releaseId}/campaign-kit/out_now_hero_poster/export?format=png`,
      { token: artist.token }
    );
    assert.equal(lockedDelivPng.status, 409);

    const unlockedPromoPng = await apiFetch(
      `/api/workspaces/${wsId}/releases/${releaseId}/promo-pack/promo_05_out_now/export`,
      { token: artist.token }
    );
    assert.equal(unlockedPromoPng.status, 200);
    assert.deepEqual(unlockedPromoPng.buf.subarray(0, 4), Buffer.from([137, 80, 78, 71]));

    const lockedPromoPng = await apiFetch(
      `/api/workspaces/${wsId}/releases/${releaseId}/promo-pack/promo_01_next_gig/export`,
      { token: artist.token }
    );
    assert.equal(lockedPromoPng.status, 409);

    // Full deliver remains 409 until all 23 deliverables & all 10 promo posts are approved
    const earlyDeliver = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(earlyDeliver.status, 409);

    // Mark one promo poster as adjustment_requested -> approve-all with resolveAdjustments:false leaves it blocked -> deliver still 409
    const adjPromo = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/promo_01_next_gig/review`,
      {
        method: "POST",
        token: adminToken,
        body: { action: "request_adjustment", note: "Tighten gig venue lockup before full delivery" },
      }
    );
    assert.equal(adjPromo.status, 200);

    const approveAllDeliv = await apiFetch(`/api/admin/production/campaigns/${releaseId}/approve-all`, {
      method: "POST",
      token: adminToken,
      body: { resolveAdjustments: false },
    });
    assert.equal(approveAllDeliv.status, 200);
    assert.equal(approveAllDeliv.json.remainingBlockedCount, 1);

    // Promo pack still has 1 blocked poster -> deliver still 409
    const deliverBeforeAllPromo = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(deliverBeforeAllPromo.status, 409);
    assert.equal(deliverBeforeAllPromo.json.code, "PROMO_PACK_APPROVAL_REQUIRED");

    const approveAllPromo = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/approve-all`,
      {
        method: "POST",
        token: adminToken,
        body: { resolveAdjustments: true },
      }
    );
    assert.equal(approveAllPromo.status, 200);

    const finalDeliver = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(finalDeliver.status, 200, finalDeliver.text);
    assert.equal(finalDeliver.json.createdAssetIds.length, 23);
    assert.equal(finalDeliver.json.campaignPackage.promoPack.promoPackAssetIds.length, 10);
  });

  it("3. Persists DSP links, promotion workflow fields, and enforces admin verification RBAC", async () => {
    const artist = await signupArtist("dsplinks@keedohub.test", "Bola Resonance");
    const adminToken = await loginAdmin();
    const supportUser = await signupArtist("support-dsp@keedohub.test", "Support Reviewer");
    const wsId = artist.workspace.id;

    const promote = await apiFetch(`/api/admin/users/${supportUser.user.id}/role`, {
      method: "POST",
      token: adminToken,
      body: { systemRole: "support" },
    });
    assert.equal(promote.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-dsp@keedohub.test", password: "ValidPassword!2026" },
    });
    assert.equal(supportLogin.status, 200);
    const supportToken = supportLogin.json.token as string;

    const created = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Glass Echoes",
        artistName: "Bola Resonance",
        releaseType: "Single",
        genre: "Afrobeats",
        releaseDate: "2027-09-17",
        coverUrl: "https://cdn.example.test/glass-echoes-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(created.status, 201);
    const releaseId = created.json.release.id as string;

    // Artist updates DSP links + non-asset promotion workflow fields
    const updated = await apiFetch(`/api/workspaces/${wsId}/releases/${releaseId}`, {
      method: "PUT",
      token: artist.token,
      body: {
        distributionStatus: "submitted",
        preSaveUrl: "https://presave.keedohub.test/glass-echoes",
        smartLinkUrl: "https://lnk.to/glass-echoes",
        dspLinks: {
          spotify: "https://open.spotify.com/track/glassechoes123",
          appleMusic: "https://music.apple.com/album/glass-echoes/123456",
          audiomack: "https://audiomack.com/bolaresonance/song/glass-echoes",
        },
        playlistPitches: [
          {
            id: "pitch_1",
            targetPlaylist: "Spotify for Artists Editorial",
            curatorOrChannel: "Spotify Editorial Desk",
            pitchAngle: "Nocturnal Afro-Soul groove with live Rhodes",
            status: "pitched",
            notes: "Mood: Nocturnal, Warm",
          },
        ],
        collaboratorCredits: [
          {
            id: "cred_1",
            name: "Seyi Keys",
            role: "Producer",
            handle: "@seyikeys",
            shareStatus: "ready",
            platform: "instagram",
            splitNote: "50% master / publishing (private)",
          },
        ],
        audioHookAngle: {
          hookTimestamp: "0:42",
          hookDurationSec: 15,
          hookLine: "Brass drop + falsetto pre-chorus resolve",
          campaignAngle: "Studio Rhodes hand-cam into street lantern cut",
        },
      },
    });
    assert.equal(updated.status, 200, updated.text);
    const rel = updated.json.release;
    assert.equal(rel.distributionStatus, "submitted");
    assert.equal(rel.preSaveUrl, "https://presave.keedohub.test/glass-echoes");
    assert.equal(rel.smartLinkUrl, "https://lnk.to/glass-echoes");
    assert.equal(rel.smartLinks.spotify, "https://open.spotify.com/track/glassechoes123");
    assert.equal(rel.smartLinks.presave, "https://presave.keedohub.test/glass-echoes");
    assert.equal(rel.playlistPitches.length, 1);
    assert.equal(rel.collaboratorCredits[0].name, "Seyi Keys");
    assert.equal(rel.audioHookAngle.hookTimestamp, "0:42");

    // Support role MUST get 403 on distribution verification
    const supportDenied = await apiFetch(`/api/admin/releases/${releaseId}/distribution`, {
      method: "PUT",
      token: supportToken,
      body: { distributionStatus: "live" },
    });
    assert.equal(supportDenied.status, 403);

    // Full admin succeeds 200 and stamps verification fields
    const adminVerify = await apiFetch(`/api/admin/releases/${releaseId}/distribution`, {
      method: "PUT",
      token: adminToken,
      body: {
        distributionStatus: "live",
        smartLinkUrl: "https://lnk.to/glass-echoes-verified",
        dspLinks: {
          spotify: "https://open.spotify.com/track/glassechoes123",
          appleMusic: "https://music.apple.com/album/glass-echoes/123456",
          boomplay: "https://www.boomplay.com/songs/998877",
        },
      },
    });
    assert.equal(adminVerify.status, 200, adminVerify.text);
    assert.equal(adminVerify.json.release.distributionStatus, "live");
    assert.equal(adminVerify.json.release.smartLinkUrl, "https://lnk.to/glass-echoes-verified");
    assert.ok(adminVerify.json.release.distributionVerifiedAt);
    assert.ok(adminVerify.json.release.distributionVerifiedBy);
  });

  it("4. Connects Artist DNA + Release to Public Pages, /sitemap.xml, SEO Audit, and KH / CULTURE dispatches", async () => {
    const artist = await signupArtist("seoculture@keedohub.test", "Amina Sol");
    const adminToken = await loginAdmin();
    const wsId = artist.workspace.id;

    // 1. Update Artist DNA with public discovery enabled
    const dnaRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Amina Sol",
        artistName: "Amina Sol",
        primaryGenre: "Afro-Fusion",
        secondaryGenres: ["Neo-Soul", "Alte"],
        location: "Accra, Ghana",
        bio: "Accra vocalist blending live horns with electronic basslines.",
        publicEnabled: true,
        publicSlug: "amina-sol",
        socialLinks: {
          instagram: "https://instagram.com/aminasolmusic",
        },
      },
    });
    assert.equal(dnaRes.status, 200, dnaRes.text);

    // 2. Create & publish a release with verified DSP links and credits
    const createRel = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Harmattan Lights",
        artistName: "Amina Sol",
        releaseType: "Single",
        genre: "Afro-Fusion",
        primaryGenre: "Afro-Fusion",
        secondaryGenres: ["Neo-Soul"],
        releaseDate: "2026-11-12",
        coverUrl: "/uploads/covers/sample-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(createRel.status, 201, createRel.text);
    const createdId = createRel.json.release.id as string;

    const updateRel = await apiFetch(`/api/workspaces/${wsId}/releases/${createdId}`, {
      method: "PUT",
      token: artist.token,
      body: {
        status: "released",
        primaryGenre: "Afro-Fusion",
        secondaryGenres: ["Neo-Soul"],
        publicEnabled: true,
        publicSlug: "harmattan-lights",
        distributionStatus: "live",
        smartLinkUrl: "https://lnk.to/harmattan-lights",
        dspLinks: {
          spotify: "https://open.spotify.com/track/harmattan777",
          appleMusic: "https://music.apple.com/album/harmattan/777",
        },
        collaboratorCredits: [
          {
            id: "cred_harmattan_1",
            name: "Kojo Brass",
            role: "Horn Arranger",
            handle: "@kojobrass",
            shareStatus: "ready",
            platform: "instagram",
            splitNote: "PRIVATE_SPLIT_DO_NOT_EXPOSURE_PUBLIC",
          },
        ],
      },
    });
    assert.equal(updateRel.status, 200, updateRel.text);
    const release = updateRel.json.release;

    // 3. Public Release & Artist APIs surface genre, location, verified DSP links, and sanitized credits
    const pubRel = await apiFetch("/api/public/releases/harmattan-lights");
    assert.equal(pubRel.status, 200, pubRel.text);
    assert.equal(pubRel.json.release.primaryGenre, "Afro-Fusion");
    assert.deepEqual(pubRel.json.release.secondaryGenres, ["Neo-Soul"]);
    assert.equal(pubRel.json.release.distributionStatus, "live");
    assert.equal(pubRel.json.release.smartLinkUrl, "https://lnk.to/harmattan-lights");
    assert.equal(pubRel.json.release.dspLinks.spotify, "https://open.spotify.com/track/harmattan777");
    assert.equal(pubRel.json.release.collaboratorCredits[0].name, "Kojo Brass");
    assert.equal(pubRel.json.release.collaboratorCredits[0].splitNote, undefined);
    assert.equal(pubRel.text.includes("PRIVATE_SPLIT_DO_NOT_EXPOSURE_PUBLIC"), false);

    const pubArtist = await apiFetch("/api/public/artists/amina-sol");
    assert.equal(pubArtist.status, 200, pubArtist.text);
    assert.equal(pubArtist.json.artist.stageName, "Amina Sol");
    assert.equal(pubArtist.json.artist.primaryGenre, "Afro-Fusion");
    assert.deepEqual(pubArtist.json.artist.secondaryGenres, ["Neo-Soul", "Alte"]);
    assert.equal(pubArtist.json.artist.location, "Accra, Ghana");
    assert.equal(pubArtist.json.artist.releases.length, 1);
    assert.equal(pubArtist.json.artist.releases[0].distributionStatus, "live");

    // 4. Dynamic /sitemap.xml includes both /artist/amina-sol and /r/harmattan-lights
    const sitemapRes = await apiFetch("/sitemap.xml");
    assert.equal(sitemapRes.status, 200);
    assert.ok(sitemapRes.text.includes("/artist/amina-sol"));
    assert.ok(sitemapRes.text.includes("/r/harmattan-lights"));

    // 5. SEO Audit reflects live published artist/release counts & MusicGroup / MusicRecording / MusicAlbum schemas
    const audit = runSeoAudit("https://keedohub.test");
    assert.equal(audit.publishedArtistsCount, 1);
    assert.equal(audit.publishedReleasesCount, 1);
    assert.ok(audit.structuredDataTypes.includes("MusicGroup"));
    assert.ok(audit.structuredDataTypes.includes("MusicRecording"));
    assert.ok(audit.structuredDataTypes.includes("MusicAlbum"));
    const auditApi = await apiFetch("/api/admin/seo/audit", { token: adminToken });
    assert.equal(auditApi.status, 200);
    assert.equal(auditApi.json.audit.publishedArtistsCount, 1);
    assert.equal(auditApi.json.audit.publishedReleasesCount, 1);

    // 6. KH / CULTURE dispatch synced from published release carries Artist DNA genre/location, DSP sources & credits
    const cultureSync = syncPublishedReleaseCultureAnnouncement(db, release);
    assert.ok(cultureSync.action === "created" || cultureSync.action === "updated");
    assert.ok(cultureSync.post);
    const serializedPost = JSON.stringify(cultureSync.post);
    assert.ok(serializedPost.includes("Afro-Fusion"));
    assert.ok(serializedPost.includes("Accra, Ghana"));
    assert.ok(serializedPost.includes("https://open.spotify.com/track/harmattan777"));
    assert.ok(serializedPost.includes("Kojo Brass"));
  });
});
