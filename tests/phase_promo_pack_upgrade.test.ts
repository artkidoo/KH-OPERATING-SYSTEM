import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { Resvg } from "@resvg/resvg-js";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-promo-pack-test-"));
const tempDbPath = path.join(tempDir, "test_promo_pack_db.json");
const coverDir = path.join(tempDir, "covers");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.KEEDOHUB_COVER_DIR = coverDir;
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "founder-promo@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongFounderPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let storeCoverImageBuffer: typeof import("../server/audio/imageInspector").storeCoverImageBuffer;

let server: http.Server;
let baseUrl = "";

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "Expected PNG signature");
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

async function buildRichTestPlate(kind: "cover" | "portrait"): Promise<Buffer> {
  const svg =
    kind === "cover"
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <defs>
    <radialGradient id="bg" cx="50%" cy="50%" r="70%">
      <stop offset="0%" stop-color="#2A0810" />
      <stop offset="100%" stop-color="#0A0B0F" />
    </radialGradient>
  </defs>
  <rect width="1080" height="1080" fill="url(#bg)" />
  <circle cx="540" cy="520" r="260" fill="#E63946" />
  <circle cx="540" cy="520" r="130" fill="#F4A261" />
  <rect x="210" y="740" width="660" height="120" fill="#111218" />
  <rect x="260" y="786" width="560" height="28" fill="#F8FAFC" />
</svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1100" viewBox="0 0 900 1100">
  <defs>
    <linearGradient id="pbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#242936" />
      <stop offset="100%" stop-color="#0D0F14" />
    </linearGradient>
  </defs>
  <rect width="900" height="1100" fill="url(#pbg)" />
  <ellipse cx="450" cy="360" rx="170" ry="210" fill="#D9D9E0" />
  <polygon points="180,1100 280,620 450,560 620,620 720,1100" fill="#C2B8B2" />
  <rect x="340" y="700" width="220" height="60" fill="#E63946" />
</svg>`;
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: kind === "cover" ? 1080 : 900 },
  });
  return Buffer.from(resvg.render().asPng());
}

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; headers: Headers; json: any; text: string; buf: Buffer }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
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
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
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
  assert.equal(res.status, 201, `Artist signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; identityType: string; name: string },
  };
}

async function loginFounder() {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200, `Founder login failed: ${res.text}`);
  return { token: res.json.token as string, user: res.json.user };
}

describe("10-Post Premium Artist Promo Pack Upgrade", () => {
  before(async () => {
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const persistMod = await import("../server/db/persistence");
    JsonStore = persistMod.JsonStore;
    setActiveStore = persistMod.setActiveStore;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const imageInspectorMod = await import("../server/audio/imageInspector");
    storeCoverImageBuffer = imageInspectorMod.storeCoverImageBuffer;
    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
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

  it("generates 10 distinct 1080x1080 designs, enforces honest placeholders & RBAC, gates pre-delivery, and delivers ZIP + PNGs", async () => {
    const founder = await loginFounder();
    const artist = await signupArtist("zara-nova@test.dev", "Zara Nova");

    // Seed Press Portrait photo + Master Cover art + full Artist DNA
    const coverBuf = await buildRichTestPlate("cover");
    const portraitBuf = await buildRichTestPlate("portrait");
    const coverUpload = storeCoverImageBuffer({
      workspaceId: artist.workspace.id,
      releaseId: "rel_seed",
      ext: ".png",
      buffer: coverBuf,
    });
    const portraitUpload = storeCoverImageBuffer({
      workspaceId: artist.workspace.id,
      releaseId: "rel_seed",
      ext: ".png",
      buffer: portraitBuf,
    });

    db.updateArtistDNA(artist.workspace.id, {
      artistName: "Zara Nova",
      primaryGenre: "Alt-R&B / Electronic Soul",
      subGenres: ["UK Bass", "Nocturnal Soul"],
      locationCity: "London",
      locationCountry: "UK",
      missionStatement: "Crafting nocturnal soul records engineered for late-night sound systems.",
      brandStatement: "Analog warmth meets razor-sharp graphic discipline.",
      brandTone: "Minimalist Nocturnal Editorial",
      visualAesthetics: ["dark editorial noir", "torn paper", "chrome hardware"],
      preferredColours: ["#D92B2B", "#EAB308", "#E2E8F0"],
      pressPhotoUrl: portraitUpload.publicPath,
      instagramUrl: "https://instagram.com/zaranovamusic",
    });

    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "After Hours Transmission",
        releaseType: "single",
        releaseDate: "2026-07-17",
        genre: "Alt-R&B / Electronic Soul",
        coverUrl: coverUpload.publicPath,
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
        description: "Recorded at 3AM on vintage tape machines in East London.",
        lyrics: "Static in the skyline, tuning into clarity.\nHold the frequency till morning breaks.",
      },
    });
    assert.equal(relRes.status, 201, `Create release failed: ${relRes.text}`);
    const releaseId = relRes.json.release.id as string;

    // 1. Assemble campaign as Admin -> verifies 10 promo posts generated at 1080x1080
    const assembleRes = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(assembleRes.status, 200, `Assemble failed: ${assembleRes.text}`);
    const pkg = assembleRes.json.campaignPackage;
    assert.ok(pkg.deliverables.length >= 17, "Expected full rollout deliverables");
    assert.ok(pkg.promoPack, "promoPack should be attached");
    assert.equal(pkg.promoPack.posts.length, 10);
    assert.equal(pkg.promoPack.usedCoverArt, true);
    assert.equal(pkg.promoPack.usedArtistPhoto, true);

    // Check every post has unique SHA256, 1080x1080 dims, and zero invented events when omitted
    const shaSet = new Set<string>();
    const expectedKeys = [
      "promo_01_next_gig",
      "promo_02_night_club",
      "promo_03_weekend_tour",
      "promo_04_artist_poster",
      "promo_05_out_now",
      "promo_06_booking_promo",
      "promo_07_mixtape_download",
      "promo_08_listening_party",
      "promo_09_social_media",
      "promo_10_event_recap",
    ];
    assert.deepEqual(
      pkg.promoPack.posts.map((p: any) => p.key),
      expectedKeys
    );

    for (const post of pkg.promoPack.posts) {
      assert.equal(post.width, 1080);
      assert.equal(post.height, 1080);
      assert.ok(post.usedCoverArt || post.usedArtistPhoto, `Expected real asset on ${post.key}`);
      assert.ok(post.visualPreviewSha256, "missing sha");
      shaSet.add(post.visualPreviewSha256);

      const pngRes = await apiFetch(
        `/api/admin/production/campaigns/${releaseId}/promo-pack/${post.key}/export`,
        { token: founder.token }
      );
      assert.equal(pngRes.status, 200);
      const dims = readPngDimensions(pngRes.buf);
      assert.equal(dims.width, 1080);
      assert.equal(dims.height, 1080);
    }
    assert.equal(shaSet.size, 10, "All 10 1080x1080 designs must have genuinely distinct pixels/hashes");

    // Verify honest placeholder tracking when gig/club/tour/booking inputs weren't entered yet
    const gigPost = pkg.promoPack.posts.find((p: any) => p.key === "promo_01_next_gig");
    assert.equal(gigPost.hasPlaceholders, true);
    assert.ok(gigPost.missingPlaceholders.includes("[ADD VENUE NAME]"));

    const bookingPost = pkg.promoPack.posts.find((p: any) => p.key === "promo_06_booking_promo");
    assert.equal(bookingPost.hasPlaceholders, true);
    assert.ok(bookingPost.missingPlaceholders.includes("[ADD BOOKING EMAIL]"));

    // 2. Contact Sheet PNG check (admin)
    const sheetRes = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/contact-sheet`,
      { token: founder.token }
    );
    assert.equal(sheetRes.status, 200);
    const sheetDims = readPngDimensions(sheetRes.buf);
    assert.ok(sheetDims.width >= 2000 && sheetDims.height >= 1000, "Expected high-res contact sheet PNG");

    // 3. Support role RBAC check (403 on mutations, 200 on read/export)
    const supportSignup = await signupArtist("support-promo@keedohub.test", "Support Reviewer");
    const promoteSupport = await apiFetch(`/api/admin/users/${supportSignup.user.id}/role`, {
      method: "POST",
      token: founder.token,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200, `Promote support failed: ${promoteSupport.text}`);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-promo@keedohub.test", password: "ValidPassword!2026" },
    });
    assert.equal(supportLogin.status, 200);
    const supportToken = supportLogin.json.token as string;

    const supportMut = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/promo_01_next_gig/review`,
      { method: "POST", token: supportToken, body: { action: "approve" } }
    );
    assert.equal(supportMut.status, 403);

    const supportRead = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/download-all`,
      { token: supportToken }
    );
    assert.equal(supportRead.status, 200);
    assert.equal(supportRead.buf.subarray(0, 4).toString("hex"), "504b0304", "Expected ZIP magic bytes");

    // 4. Artist privacy gate before delivery -> strictly 409 and redacted
    const artistPreGet = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}/campaign-kit`,
      { token: artist.token }
    );
    assert.equal(artistPreGet.status, 200);
    assert.equal(artistPreGet.json.campaignPackage.delivered, false);
    assert.deepEqual(artistPreGet.json.campaignPackage.promoPack.posts, []);

    const artistPreZip = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}/promo-pack/download-all`,
      { token: artist.token }
    );
    assert.equal(artistPreZip.status, 410);
    assert.equal(artistPreZip.json.code, "ZIP_BUNDLE_REMOVED");

    const artistPreSheet = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}/promo-pack/contact-sheet`,
      { token: artist.token }
    );
    assert.equal(artistPreSheet.status, 402, "Unactivated release campaign must require activation (402)");

    // 5. Admin populates verified real details -> clears placeholders and bumps versions
    const detailsRes = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/details`,
      {
        method: "PUT",
        token: founder.token,
        body: {
          details: {
            gigTitle: "LATE FREQUENCY LIVE",
            gigVenue: "KOKO CAMDEN",
            gigCity: "LONDON, UK",
            gigDate: "FRI AUG 14, 2026",
            gigDoorsTime: "DOORS 7:30 PM",
            ticketUrl: "koko.co.uk/zaranova",
            clubName: "FABRIC ROOM 1",
            clubCity: "LONDON",
            clubDate: "SAT AUG 22, 2026",
            clubTime: "11:30 PM - 02:30 AM",
            tourTitle: "UK & EU WEEKEND RUN",
            tourDatesSummary: "SEP 04 - SEP 06, 2026",
            tourCities: "LONDON • MANCHESTER • BRISTOL",
            bookingEmail: "bookings@zaranovamusic.com",
            bookingPhone: "+44 20 7946 0199",
            bookingAgent: "NOVA ROSTER MGMT",
            downloadUrl: "zaranova.lnk.to/afterhours-dl",
            listeningPartyVenue: "180 STRAND + LIVESTREAM",
            listeningPartyDate: "THU JUL 16, 2026",
            listeningPartyTime: "8:00 PM BST",
            listeningPartyRsvp: "RSVP AT ZARANOVA.LNK.TO/RSVP",
            socialHandle: "@zaranovamusic",
            recapHeadline: "SOLD-OUT EAST LONDON SESSION",
            recapSubline: "250+ fans sang every word of After Hours Transmission live on tape night.",
            recapVenueOrCity: "HACKNEY WICK, LONDON",
          },
        },
      }
    );
    assert.equal(detailsRes.status, 200, `Details update failed: ${detailsRes.text}`);
    const updatedPack = detailsRes.json.campaignPackage.promoPack;
    assert.equal(updatedPack.missingFields.length, 0);
    assert.equal(updatedPack.qcSummary.postsWithPlaceholdersCount, 0);
    assert.notEqual(
      updatedPack.posts[0].visualPreviewSha256,
      gigPost.visualPreviewSha256,
      "Updated real gig info must produce fresh PNG pixels"
    );

    // 6. Admin requests adjustment on post #4 -> blocks delivery until regenerated & approved
    const adjRes = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/promo_04_artist_poster/review`,
      {
        method: "POST",
        token: founder.token,
        body: { action: "request_adjustment", note: "Boost contrast and emphasize London tour ethos." },
      }
    );
    assert.equal(adjRes.status, 200);

    await apiFetch(`/api/admin/production/campaigns/${releaseId}/approve-all`, {
      method: "POST",
      token: founder.token,
      body: { resolveAdjustments: false },
    });

    const blockedDeliver = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(blockedDeliver.status, 409, "Adjustment requested on promo post must block delivery");

    // Regenerate post #4 and approve
    const regenRes = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/promo-pack/promo_04_artist_poster/review`,
      {
        method: "POST",
        token: founder.token,
        body: {
          action: "regenerate",
          directionOverride: "High-contrast duotone crimson halo + stark stencil hierarchy",
        },
      }
    );
    assert.equal(regenRes.status, 200);

    await apiFetch(`/api/admin/production/campaigns/${releaseId}/promo-pack/approve-all`, {
      method: "POST",
      token: founder.token,
      body: { resolveAdjustments: true },
    });

    const deliverRes = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(deliverRes.status, 200, `Deliver failed: ${deliverRes.text}`);
    assert.equal(
      deliverRes.json.createdAssetIds.length,
      pkg.deliverables.length,
      "Existing createdAssetIds contract preserved"
    );
    assert.equal(deliverRes.json.campaignPackage.promoPack.promoPackAssetIds.length, 10);

    // 7. Artist inspects release-owned promo pack inside the owning release; non-release Evergreen endpoint excludes it
    const artistNonReleaseList = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/promotion-deliverables`,
      { token: artist.token }
    );
    assert.equal(artistNonReleaseList.status, 200);
    assert.equal(artistNonReleaseList.json.scope, "non_release");
    assert.equal(artistNonReleaseList.json.promoPacks.length, 0);
    assert.equal(artistNonReleaseList.json.releases.length, 0);

    const artistReleaseList = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/promotion-deliverables?releaseId=${encodeURIComponent(releaseId)}`,
      { token: artist.token }
    );
    assert.equal(artistReleaseList.status, 200);
    assert.equal(artistReleaseList.json.promoPacks.length, 1);
    assert.equal(artistReleaseList.json.promoPacks[0].posts.length, 10);

    // Delivered promo pack exports succeed 200 (unlocked via legacy_delivered)
    const artistPostPng = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}/promo-pack/promo_05_out_now/export`,
      { token: artist.token }
    );
    assert.equal(artistPostPng.status, 200);
    assert.deepEqual(readPngDimensions(artistPostPng.buf), { width: 1080, height: 1080 });

    // Artist bulk ZIP download is intentionally retired in favor of individual downloads
    const artistZip = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${releaseId}/promo-pack/download-all`,
      { token: artist.token }
    );
    assert.equal(artistZip.status, 410);
    assert.equal(artistZip.json.code, "ZIP_BUNDLE_REMOVED");
  });
});
