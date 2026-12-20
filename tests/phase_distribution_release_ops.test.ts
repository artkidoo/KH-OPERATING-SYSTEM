import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

import {
  buildRolloutSchedule,
  computeFactualReleaseReadiness,
  formatPlatformCaptionPack,
  normalizeDistributionStatus,
  performNativeAssetShare,
  resolveCanonicalReleaseLinks,
} from "../src/utils/releaseOperations";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-dist-ops-"));
const tempDbPath = path.join(tempDir, "dist_ops_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "dist_ops_signing_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-dist@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "DistOpsPassword!99";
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

describe("DISTRIBUTION, RELEASE OPERATIONS & ARTIST WORKFLOW UPGRADE (13 ACCEPTANCE TESTS)", () => {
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
    await db.shutdown();
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Supports independent distribution journey without claiming automated DistroKid sync", async () => {
    const artist = await signupArtist("indie@keedohub.test", "Kola Vibe");
    const rel = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Night Bus",
        artistName: "Kola Vibe",
        releaseType: "Single",
        genre: "Afrobeats",
        releaseDate: "2027-03-12",
        coverUrl: "https://cdn.example.test/night-bus-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    const updated = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${rel.json.release.id}`, {
      method: "PUT",
      token: artist.token,
      body: {
        distributionPath: "independent",
        distributionStatus: "submitted",
        distributionNotes: "Uploaded via DistroKid manually.",
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.release.distributionPath, "independent");
    assert.equal(updated.json.release.distributionStatus, "submitted");
  });

  it("2. Connects KeedoHub distribution assistance to existing managed-service request workflow", async () => {
    const artist = await signupArtist("assisted@keedohub.test", "Mara Keys");
    const rel = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Silver Lantern",
        artistName: "Mara Keys",
        releaseType: "Single",
        genre: "Soul",
        releaseDate: "2027-04-02",
        coverUrl: "https://cdn.example.test/silver-lantern-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Distribution Assistance — Silver Lantern",
        serviceId: "distribution-assistance",
        serviceName: "Release Distribution Assistance",
        briefDetails: "Existing metadata, artwork, and master audio ready for distribution review.",
        releaseId: rel.json.release.id,
        category: "distribution",
      },
    });
    assert.equal(reqRes.status, 201, reqRes.text);
    const reqId = reqRes.json.request.id;

    const updated = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${rel.json.release.id}`, {
      method: "PUT",
      token: artist.token,
      body: {
        distributionPath: "keedohub_assisted",
        distributionStatus: "submitted",
        distributionRequestId: reqId,
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.release.distributionPath, "keedohub_assisted");
    assert.equal(updated.json.release.distributionRequestId, reqId);
  });

  it("3. Allows draft release with zero links and never auto-marks it live", async () => {
    const artist = await signupArtist("draft@keedohub.test", "Sade Nova");
    const rel = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Draft Echo",
        artistName: "Sade Nova",
        releaseType: "Single",
        genre: "Alt-R&B",
        releaseDate: "2027-05-01",
        coverUrl: "https://cdn.example.test/draft-echo-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    assert.equal(rel.json.release.distributionStatus, "not_submitted");
    const readiness = computeFactualReleaseReadiness(rel.json.release, []);
    assert.equal(readiness.missingLiveLinkWarning, false);
    assert.equal(readiness.distribution.status, "Not Submitted");
  });

  it("4. Blocks marking a release publicly live without a Main Release Link and succeeds once provided", async () => {
    const artist = await signupArtist("livegate@keedohub.test", "Tobi Echo");
    const rel = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Coastline",
        artistName: "Tobi Echo",
        releaseType: "Single",
        genre: "Afro-Fusion",
        releaseDate: "2027-02-14",
        coverUrl: "https://cdn.example.test/coastline-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    const releaseId = rel.json.release.id;

    const blocked = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${releaseId}`, {
      method: "PUT",
      token: artist.token,
      body: { distributionStatus: "live" },
    });
    assert.equal(blocked.status, 400);
    assert.equal(blocked.json.code, "MAIN_RELEASE_LINK_REQUIRED");

    const ok = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${releaseId}`, {
      method: "PUT",
      token: artist.token,
      body: {
        distributionStatus: "live",
        smartLinkUrl: "https://lnk.to/tobi-coastline",
      },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.release.distributionStatus, "live");
    assert.equal(ok.json.release.smartLinkUrl, "https://lnk.to/tobi-coastline");
    assert.equal(ok.json.release.streamingLink, "https://lnk.to/tobi-coastline");
  });

  it("5. Supports upcoming release with optional Pre-save Link and no Main Release Link", async () => {
    const artist = await signupArtist("presave@keedohub.test", "Zara Sol");
    const rel = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Moonlight Run",
        artistName: "Zara Sol",
        releaseType: "Single",
        genre: "Soul",
        releaseDate: "2027-09-05",
        preSaveUrl: "https://presave.keedohub.test/moonlight-run",
        coverUrl: "https://cdn.example.test/moonlight-run-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(rel.status, 201);
    assert.equal(rel.json.release.preSaveUrl, "https://presave.keedohub.test/moonlight-run");
    const canonical = resolveCanonicalReleaseLinks(rel.json.release, "pre_release");
    assert.equal(canonical.hasPreSaveLink, true);
    assert.equal(canonical.activeLinkForStage, "https://presave.keedohub.test/moonlight-run");
  });

  it("6. Suppresses missing-link warning while distribution status is processing or delayed", () => {
    for (const status of ["submitted", "processing", "delayed", "pending_delivery"] as const) {
      const readiness = computeFactualReleaseReadiness(
        {
          id: "rel_proc",
          title: "Pending Track",
          releaseDate: "2027-06-01",
          genre: "Afrobeats",
          distributionStatus: status,
        },
        []
      );
      assert.equal(readiness.missingLiveLinkWarning, false, `Expected no warning for ${status}`);
      assert.equal(
        readiness.distribution.items.find((i) => i.label === "Main Release Link")?.note,
        "Pending store delivery"
      );
    }
    assert.equal(normalizeDistributionStatus("pending_delivery"), "processing");
    assert.equal(normalizeDistributionStatus("not_started"), "not_submitted");
  });

  it("7. Uses native file sharing when navigator.canShare({ files }) supports the media file", async () => {
    let sharedPayload: ShareData | undefined;
    const mockFile = new File(["png-bytes"], "cover.png", { type: "image/png" });
    const res = await performNativeAssetShare(
      { title: "ENU WIRE", text: "Out now", file: mockFile },
      {
        canShare: (data) => Boolean(data?.files && data.files.length === 1),
        share: async (data) => {
          sharedPayload = data;
        },
      }
    );
    assert.equal(res.method, "native_file");
    assert.equal(sharedPayload?.files?.[0].name, "cover.png");
  });

  it("8. Falls back cleanly when Web Share API is unsupported or file sharing is declined", async () => {
    const resNoNav = await performNativeAssetShare(
      { title: "ENU WIRE", text: "Out now", url: "https://lnk.to/enu-wire" },
      {}
    );
    assert.equal(resNoNav.method, "fallback");

    const mockFile = new File(["png"], "poster.png", { type: "image/png" });
    const resAbort = await performNativeAssetShare(
      { title: "ENU WIRE", text: "Out now", file: mockFile },
      {
        canShare: () => true,
        share: async () => {
          const err = new Error("User cancelled");
          err.name = "AbortError";
          throw err;
        },
      }
    );
    assert.equal(resAbort.method, "native_file");
    assert.equal(resAbort.cancelled, true);
  });

  it("9. Grounds platform-specific captions and hashtags strictly in verified release & Artist DNA metadata", () => {
    const links = resolveCanonicalReleaseLinks(
      { smartLinkUrl: "https://lnk.to/lantern-harbor", publicSlug: "lantern-harbor" },
      "release_day"
    );
    const pack = formatPlatformCaptionPack({
      deliverableTitle: "Out Now Hero Poster",
      stage: "release_day",
      releaseTitle: "Lantern Harbor",
      artistName: "Temson Pulse",
      genre: "Afro-Soul",
      releaseDate: "2027-07-09",
      songStory: "Recorded on a Fender Rhodes during rainstorms in Lagos.",
      artistLocation: "Lagos, Nigeria",
      canonicalLinks: links,
    });
    assert.ok(pack.platformCaptions.instagram.includes("Lantern Harbor"));
    assert.ok(pack.platformCaptions.instagram.includes("https://lnk.to/lantern-harbor"));
    assert.ok(pack.platformCaptions.x.length <= 260);
    assert.ok(pack.platformCaptions.tiktok.includes("#AfroSoul") || pack.hashtags.includes("#AfroSoul"));
    assert.ok(pack.hashtags.includes("#Lagos"));
    assert.equal(/guaranteed|algorithm hack|viral/i.test(JSON.stringify(pack)), false);
  });

  it("10. Schedules rollout posts without repetitive same-day collisions and respects artist timezone", () => {
    const sample = [
      { key: "d1", dayOffset: -7, stage: "pre_release", category: "Visual", platformVariants: [{ platform: "Instagram" }] },
      { key: "d2", dayOffset: -7, stage: "pre_release", category: "Visual", platformVariants: [{ platform: "Instagram" }] },
      { key: "d3", dayOffset: 0, stage: "release_day", category: "Hero", platformVariants: [{ platform: "Spotify" }] },
      { key: "d4", dayOffset: 3, stage: "post_release", category: "Video", platformVariants: [{ platform: "TikTok" }] },
    ];
    const schedule = buildRolloutSchedule(sample, "2027-07-09", "Africa/Lagos");
    assert.equal(schedule.length, 4);
    assert.ok(schedule.every((s) => s.timezone === "Africa/Lagos"));
    assert.ok(schedule.every((s) => /^\d{2}:\d{2}$/.test(s.suggestedTimeLocal)));
    const d1 = schedule.find((s) => s.key === "d1")!;
    const d2 = schedule.find((s) => s.key === "d2")!;
    assert.notEqual(d1.scheduledDate, d2.scheduledDate, "Duplicate pre-release visuals must spread across distinct days");
  });

  it("11. Simplifies MyWorkView to 2 tabs (Work Desk + Library) and removes Career Map/For You triggers from ArtistHome", () => {
    const myWorkSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/MyWorkView.tsx"),
      "utf8"
    );
    assert.ok(myWorkSrc.includes('label: "Work Desk"'));
    assert.ok(myWorkSrc.includes('label: "Library"'));
    assert.ok(myWorkSrc.includes("Needs Your Attention"));
    assert.equal(myWorkSrc.includes('label: "Review & Approvals"'), false);
    assert.equal(myWorkSrc.includes('label: "Requests"'), false);
    assert.equal(myWorkSrc.includes('label: "Projects"'), false);

    const homeSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/ArtistHome.tsx"),
      "utf8"
    );
    assert.equal(homeSrc.includes("Career Map"), false);
    assert.equal(homeSrc.includes("For You"), false);
    assert.ok(homeSrc.includes("computeFactualReleaseReadiness"));
    // Underlying modules remain preserved
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "src/components/workspace/ArtistCareerJourneyView.tsx")));
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "src/components/workspace/ArtistPersonalizedFeedView.tsx")));
  });

  it("12. Executes full Demo Artist (Ziko Lomoyen / ENU WIRE) campaign assembly, Founder approval, idempotent delivery, and artist access", async () => {
    const demo = await apiFetch("/api/auth/demo", {
      method: "POST",
      body: { demoType: "artist" },
    });
    assert.equal(demo.status, 201, demo.text);
    const demoToken = demo.json.token as string;
    const demoWsId = demo.json.workspace.id as string;
    const demoEmail = demo.json.user.email as string;
    assert.ok(demoEmail.endsWith("@keedohub.demo"), `Expected @keedohub.demo account, got ${demoEmail}`);

    const relList = await apiFetch(`/api/workspaces/${demoWsId}/releases`, { token: demoToken });
    assert.equal(relList.status, 200);
    const enuWire = relList.json.releases.find((r: any) => /ENU WIRE/i.test(r.title));
    assert.ok(enuWire, "Expected Demo Artist release ENU WIRE");

    const adminToken = await loginAdmin();

    // Assemble campaign package through real Admin endpoint
    const asm = await apiFetch(`/api/admin/production/releases/${enuWire.id}/assemble-campaign`, {
      method: "POST",
      token: adminToken,
      body: {},
    });
    assert.equal(asm.status, 200, asm.text);
    assert.equal(asm.json.campaignPackage.deliverables.length, 23);

    // Approve all 23 deliverables and all 10 promo posters via Founder Approval Workbench endpoints
    const approveAllDeliv = await apiFetch(
      `/api/admin/production/campaigns/${enuWire.id}/approve-all`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(approveAllDeliv.status, 200, approveAllDeliv.text);

    const approveAllPromo = await apiFetch(
      `/api/admin/production/campaigns/${enuWire.id}/promo-pack/approve-all`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(approveAllPromo.status, 200, approveAllPromo.text);

    // Deliver idempotently (calling deliver twice must succeed without duplicate assets)
    const deliver1 = await apiFetch(
      `/api/admin/production/campaigns/${enuWire.id}/deliver`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(deliver1.status, 200, deliver1.text);
    const deliver2 = await apiFetch(
      `/api/admin/production/campaigns/${enuWire.id}/deliver`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(deliver2.status, 200, deliver2.text);

    // Artist inspects delivered kit, captions, hashtags, schedule metadata, and downloads PNG + TXT exports
    const artistKit = await apiFetch(`/api/workspaces/${demoWsId}/releases/${enuWire.id}/campaign-kit`, {
      token: demoToken,
    });
    assert.equal(artistKit.status, 200);
    const pkg = artistKit.json.campaignPackage;
    assert.equal(pkg.deliverables.length, 23);
    assert.equal(pkg.promoPack.posts.length, 10);
    const first = pkg.deliverables[0];
    assert.ok(first.suggestedTimeLocal, "Expected scheduled local time");
    assert.ok(first.platformCaptions?.instagram, "Expected Instagram platform caption");
    assert.ok(first.hashtags?.length > 0, "Expected grounded hashtags");

    const pngExport = await apiFetch(
      `/api/workspaces/${demoWsId}/releases/${enuWire.id}/campaign-kit/${first.key}/export?format=png`,
      { token: demoToken }
    );
    assert.equal(pngExport.status, 200);
    assert.ok(pngExport.buf.length > 100);

    const txtExport = await apiFetch(
      `/api/workspaces/${demoWsId}/releases/${enuWire.id}/campaign-kit/${first.key}/export?format=txt`,
      { token: demoToken }
    );
    assert.equal(txtExport.status, 200);
    assert.ok(txtExport.text.includes("PLATFORM CAPTIONS:"));
  });

  it("13. Preserves historical release links (streamingLink, preSaveLink, dspLinks, smartLinks) via canonical resolver", () => {
    const legacyOnly = resolveCanonicalReleaseLinks({
      streamingLink: "https://open.spotify.com/track/legacy123",
      preSaveLink: "https://presave.legacy/123",
    });
    assert.equal(legacyOnly.mainReleaseLink, "https://open.spotify.com/track/legacy123");
    assert.equal(legacyOnly.preSaveLink, "https://presave.legacy/123");
    assert.equal(legacyOnly.source, "streamingLink");

    const dspOnly = resolveCanonicalReleaseLinks({
      dspLinks: { appleMusic: "https://music.apple.com/album/abc/123" },
    });
    assert.equal(dspOnly.mainReleaseLink, "https://music.apple.com/album/abc/123");
    assert.equal(dspOnly.source, "dspLinks");

    const smartMapOnly = resolveCanonicalReleaseLinks({
      smartLinks: { boomplay: "https://www.boomplay.com/songs/555" },
    });
    assert.equal(smartMapOnly.mainReleaseLink, "https://www.boomplay.com/songs/555");
    assert.equal(smartMapOnly.source, "smartLinks");
  });
});
