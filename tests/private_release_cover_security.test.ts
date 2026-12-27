import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-cover-sec-test-"));
const tempDbPath = path.join(tempDir, "test_cover_sec_db.json");
const tempPrivateAudioDir = path.join(tempDir, "private_audio");
const tempCoversDir = path.join(tempDir, "covers");

process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempPrivateAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoversDir;
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "founder-coversec@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongFounderPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
process.env.CAMPAIGN_MEDIA_SIGNING_SECRET = "test-signing-secret-0123456789abcdef0123456789";

const MINIMAL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
const MINIMAL_MP4 = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypmp42"),
  Buffer.alloc(256, 0x41),
]);

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let campaignStorage: typeof import("../server/audio/campaignObjectStorage");

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let payload: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: payload,
    redirect: "manual",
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

async function rawHttpGet(rawPath: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(baseUrl);
    const req = http.request(
      {
        hostname: u.hostname,
        port: Number(u.port),
        path: rawPath,
        method: "GET",
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({ status: res.statusCode || 0, body: Buffer.concat(chunks).toString("utf8") });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

async function signupArtist(email: string, fullName: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName,
      identityType: "artist",
      workspaceName: `${fullName} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user,
    workspace: res.json.workspaces[0],
  };
}

async function loginFounder() {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: "founder-coversec@keedohub.test",
      password: "SuperStrongFounderPassword!123",
    },
  });
  assert.equal(res.status, 200, `Founder login failed: ${res.text}`);
  return { token: res.json.token as string, user: res.json.user };
}

function writeCoverFile(fileName: string, buf: Buffer = MINIMAL_PNG): void {
  fs.mkdirSync(tempCoversDir, { recursive: true });
  fs.writeFileSync(path.join(tempCoversDir, fileName), buf);
}

describe("KeedoHub Security Closure — Private Release Cover & /uploads/covers Protection", () => {
  before(async () => {
    fs.mkdirSync(tempCoversDir, { recursive: true });
    fs.mkdirSync(tempPrivateAudioDir, { recursive: true });

    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));

    const dbMod = await import("../server/db");
    db = dbMod.db;
    await db.initialize();

    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;

    campaignStorage = await import("../server/audio/campaignObjectStorage");

    const { createApiApp } = await import("../server/app");
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => {
      if (server) server.close(() => resolve());
      else resolve();
    });
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    resetRateLimitBuckets();
  });

  it("allows unauthenticated public released covers and blocks draft, unreleased, private, and unapproved covers", async () => {
    const artist = await signupArtist("covers-owner@keedohub.test", "Kora Blaze");
    const unrelated = await signupArtist("covers-other@keedohub.test", "Other Artist");
    const founder = await loginFounder();

    // Enable public artist profile
    db.updateArtistDNA(artist.workspace.id, {
      artistName: "Kora Blaze",
      stageName: "Kora Blaze",
      publicEnabled: true,
      publicSlug: "kora-blaze-sec",
    } as any);

    // Promote a support-role user (must NOT bypass private/admin-only artwork!)
    const supportSignup = await signupArtist("covers-support@keedohub.test", "Support Viewer");
    const promoteRes = await apiFetch(`/api/admin/users/${supportSignup.user.id}/role`, {
      method: "POST",
      token: founder.token,
      body: { systemRole: "support" },
    });
    assert.equal(promoteRes.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "covers-support@keedohub.test", password: "ValidPassword!2026" },
    });
    assert.equal(supportLogin.status, 200);
    const supportToken = supportLogin.json.token as string;
    const supportUserId = supportLogin.json.user.id as string;

    const createRel = (fileName: string, overrides: Record<string, any>) => {
      writeCoverFile(fileName);
      const rel = db.createRelease(artist.workspace.id, {
        title: fileName.replace(".png", ""),
        artistName: "Kora Blaze",
        releaseType: "Single",
        releaseDate: "2026-10-01",
        coverUrl: `/uploads/covers/${fileName}`,
        ...overrides,
      } as any);
      const stored = db.getReleaseByIdGlobal(rel.id) as any;
      if (overrides.coverStatus !== undefined) {
        stored.coverStatus = overrides.coverStatus;
      }
      if (overrides.publicEnabled === undefined) {
        // Simulate legacy record with missing publicEnabled field
        delete stored.publicEnabled;
      }
      return rel;
    };

    const pubRel = createRel("sec_public_released.png", {
      status: "released",
      publicEnabled: true,
      publicSlug: "kora-public-released",
      coverStatus: "approved",
    });
    const draftRel = createRel("sec_draft_cover.png", {
      status: "draft",
      publicEnabled: false,
      publicSlug: "kora-draft-cover",
      coverStatus: "approved",
    });
    const unreleasedRel = createRel("sec_unreleased_scheduled.png", {
      status: "scheduled",
      publicEnabled: true,
      publicSlug: "kora-scheduled-cover",
      coverStatus: "approved",
    });
    const privateRel = createRel("sec_private_released.png", {
      status: "released",
      publicEnabled: false,
      publicSlug: "kora-private-released",
      coverStatus: "approved",
    });
    const missingVisRel = createRel("sec_missing_visibility.png", {
      status: "released",
      publicEnabled: undefined,
      publicSlug: "kora-missing-vis",
      coverStatus: "approved",
    });
    const unapprovedRel = createRel("sec_unapproved_cover.png", {
      status: "released",
      publicEnabled: true,
      publicSlug: "kora-unapproved-cover",
      coverStatus: "awaiting_review",
    });

    // 1. Public released approved cover -> 200 unauthenticated & visible on public APIs
    const pubImg = await apiFetch("/uploads/covers/sec_public_released.png");
    assert.equal(pubImg.status, 200);
    assert.equal(pubImg.headers.get("content-type"), "image/png");
    assert.equal(pubImg.headers.get("x-content-type-options"), "nosniff");
    assert.equal(pubImg.headers.get("cache-control"), "public, max-age=300");

    const pubArtistApi = await apiFetch("/api/public/artists/kora-blaze-sec");
    assert.equal(pubArtistApi.status, 200);
    const pubListCovers = (pubArtistApi.json.artist?.releases || []).map((r: any) => ({
      id: r.id,
      coverUrl: r.coverUrl,
    }));
    const foundPub = pubListCovers.find((x: any) => x.id === pubRel.id);
    assert.equal(foundPub?.coverUrl, "/uploads/covers/sec_public_released.png");
    const foundSched = pubListCovers.find((x: any) => x.id === unreleasedRel.id);
    assert.equal(foundSched?.coverUrl, undefined, "Unreleased cover URL must not leak on public artist API");

    const pubRelApi = await apiFetch("/api/public/releases/kora-public-released");
    assert.equal(pubRelApi.status, 200);
    assert.equal(pubRelApi.json.release.coverUrl, "/uploads/covers/sec_public_released.png");

    // 2. Draft, unreleased, private, missing-visibility, unapproved -> 403 unauthenticated
    for (const fn of [
      "sec_draft_cover.png",
      "sec_unreleased_scheduled.png",
      "sec_private_released.png",
      "sec_missing_visibility.png",
      "sec_unapproved_cover.png",
    ]) {
      const unauth = await apiFetch(`/uploads/covers/${fn}`);
      assert.equal(unauth.status, 403, `Expected 403 for unauth GET /uploads/covers/${fn}`);

      const otherRes = await apiFetch(`/uploads/covers/${fn}`, { token: unrelated.token });
      assert.equal(otherRes.status, 403, `Expected 403 for unrelated artist on ${fn}`);

      const supportRes = await apiFetch(`/uploads/covers/${fn}`, { token: supportToken });
      assert.equal(supportRes.status, 403, `Expected 403 for support role on ${fn}`);

      const ownerRes = await apiFetch(`/uploads/covers/${fn}`, { token: artist.token });
      assert.equal(ownerRes.status, 200, `Expected 200 for owning artist on ${fn}`);

      const adminRes = await apiFetch(`/uploads/covers/${fn}`, { token: founder.token });
      assert.equal(adminRes.status, 200, `Expected 200 for full admin on ${fn}`);
    }

    // 3. Support user MUST NOT bypass even with an a:1 signed token
    const forgedSupportAdminToken = campaignStorage.mintCampaignMediaToken({
      fileName: "sec_draft_cover.png",
      workspaceId: artist.workspace.id,
      releaseId: draftRel.id,
      userId: supportUserId,
      adminView: true,
      ttlSeconds: 60,
    }).token;
    const supportTokRes = await apiFetch(
      `/uploads/covers/sec_draft_cover.png?token=${encodeURIComponent(forgedSupportAdminToken)}`
    );
    assert.equal(supportTokRes.status, 403, "Support admin token must be rejected");

    // 4. Support role on /api/admin/production/campaigns does NOT receive private coverUrl
    const supportAdminList = await apiFetch("/api/admin/production/campaigns", { token: supportToken });
    assert.equal(supportAdminList.status, 200);
    const supportDraftRow = (supportAdminList.json.campaigns || []).find((c: any) => c.releaseId === draftRel.id);
    assert.equal(supportDraftRow?.coverUrl, undefined, "Support role must not receive private coverUrl");

    // 5. Owning artist GET /releases/:id returns signed coverUrl for browser <img> rendering without mutating DB
    const ownerRelDetail = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${draftRel.id}`, {
      token: artist.token,
    });
    assert.equal(ownerRelDetail.status, 200);
    assert.ok(ownerRelDetail.json.release.coverUrl.startsWith("/uploads/covers/sec_draft_cover.png?token="));
    const viaSignedOwnerUrl = await apiFetch(ownerRelDetail.json.release.coverUrl);
    assert.equal(viaSignedOwnerUrl.status, 200);
    assert.equal(db.getReleaseByIdGlobal(draftRel.id)?.coverUrl, "/uploads/covers/sec_draft_cover.png");

    // Full admin /campaigns endpoint returns working signed admin URL for private cover
    const founderAdminList = await apiFetch("/api/admin/production/campaigns", { token: founder.token });
    assert.equal(founderAdminList.status, 200);
    const founderDraftRow = (founderAdminList.json.campaigns || []).find((c: any) => c.releaseId === draftRel.id);
    assert.ok(founderDraftRow?.coverUrl?.includes("?token="));
    const viaSignedAdminUrl = await apiFetch(founderDraftRow.coverUrl);
    assert.equal(viaSignedAdminUrl.status, 200);

    // Ensure privateRel / missingVisRel / unapprovedRel are also untouched in DB
    assert.equal(db.getReleaseByIdGlobal(privateRel.id)?.coverUrl, "/uploads/covers/sec_private_released.png");
    assert.equal(db.getReleaseByIdGlobal(missingVisRel.id)?.coverUrl, "/uploads/covers/sec_missing_visibility.png");
    assert.equal(db.getReleaseByIdGlobal(unapprovedRel.id)?.coverUrl, "/uploads/covers/sec_unapproved_cover.png");
  });

  it("denies orphaned files, missing metadata, stale metadata, tampered tokens, and path traversal", async () => {
    const artist = await signupArtist("orphan-owner@keedohub.test", "Taro Sound");
    const other = await signupArtist("orphan-other@keedohub.test", "Other Sound");
    const founder = await loginFounder();

    // 1. Orphaned file with no metadata, no release, and no asset record
    writeCoverFile("sec_orphaned_file.png");
    assert.equal((await apiFetch("/uploads/covers/sec_orphaned_file.png")).status, 403);
    assert.equal((await apiFetch("/uploads/covers/sec_orphaned_file.png", { token: artist.token })).status, 403);
    assert.equal((await apiFetch("/uploads/covers/sec_orphaned_file.png", { token: founder.token })).status, 403);

    // 2. Non-marker metadata ("deliverable" MP4) still protected & supports Range streaming
    campaignStorage.storeCampaignMediaSync({
      fileName: "sec_deliverable_clip.mp4",
      buffer: MINIMAL_MP4,
      contentType: "video/mp4",
      category: "deliverable",
      workspaceId: artist.workspace.id,
      releaseId: db.createRelease(artist.workspace.id, {
        title: "Clip Release",
        artistName: "Taro Sound",
        releaseType: "Single",
        releaseDate: "2026-11-01",
        status: "draft",
      } as any).id,
    });
    assert.equal((await apiFetch("/uploads/covers/sec_deliverable_clip.mp4")).status, 403);
    assert.equal((await apiFetch("/uploads/covers/sec_deliverable_clip.mp4", { token: other.token })).status, 403);
    const adminRange = await apiFetch("/uploads/covers/sec_deliverable_clip.mp4", {
      token: founder.token,
      headers: { Range: "bytes=0-31" },
    });
    assert.equal(adminRange.status, 206);
    assert.equal(adminRange.headers.get("content-type"), "video/mp4");

    // 3. Stale metadata pointing to deleted release ID
    campaignStorage.storeCampaignMediaSync({
      fileName: "sec_stale_deleted_rel.png",
      buffer: MINIMAL_PNG,
      contentType: "image/png",
      category: "cover",
      workspaceId: artist.workspace.id,
      releaseId: "rel_definitely_deleted_999",
    });
    const staleRes = await apiFetch("/uploads/covers/sec_stale_deleted_rel.png");
    assert.equal(staleRes.status, 403);
    assert.equal(staleRes.json?.code, "STALE_MEDIA_METADATA");
    assert.equal((await apiFetch("/uploads/covers/sec_stale_deleted_rel.png", { token: founder.token })).status, 403);

    // 4. Inconsistent metadata pointing to another workspace's release
    const otherRel = db.createRelease(other.workspace.id, {
      title: "Other Rel",
      artistName: "Other Sound",
      releaseType: "Single",
      releaseDate: "2026-11-05",
      status: "released",
      publicEnabled: true,
    } as any);
    campaignStorage.storeCampaignMediaSync({
      fileName: "sec_mismatched_ws.png",
      buffer: MINIMAL_PNG,
      contentType: "image/png",
      category: "cover",
      workspaceId: artist.workspace.id, // Wrong workspace!
      releaseId: otherRel.id,
    });
    assert.equal((await apiFetch("/uploads/covers/sec_mismatched_ws.png")).status, 403);

    // 5. Expired & tampered signed media tokens rejected
    const privRel = db.createRelease(artist.workspace.id, {
      title: "Token Test",
      artistName: "Taro Sound",
      releaseType: "Single",
      releaseDate: "2026-12-01",
      status: "draft",
      coverUrl: "/uploads/covers/sec_token_test.png",
    } as any);
    writeCoverFile("sec_token_test.png");

    const validTok = campaignStorage.mintCampaignMediaToken({
      fileName: "sec_token_test.png",
      workspaceId: artist.workspace.id,
      releaseId: privRel.id,
      ttlSeconds: 60,
    }).token;
    assert.equal(
      (await apiFetch(`/uploads/covers/sec_token_test.png?token=${encodeURIComponent(validTok)}`)).status,
      200
    );

    const tamperedTok = `${validTok.slice(0, -2)}XX`;
    assert.equal(
      (await apiFetch(`/uploads/covers/sec_token_test.png?token=${encodeURIComponent(tamperedTok)}`)).status,
      403
    );

    // Build expired payload signed with active test secret
    const expPayload = Buffer.from(
      JSON.stringify({
        f: "sec_token_test.png",
        w: artist.workspace.id,
        r: privRel.id,
        exp: Math.floor(Date.now() / 1000) - 30,
      }),
      "utf8"
    ).toString("base64url");
    const crypto = await import("node:crypto");
    const expSig = crypto
      .createHmac("sha256", process.env.CAMPAIGN_MEDIA_SIGNING_SECRET!)
      .update(expPayload, "utf8")
      .digest("base64url");
    assert.equal(
      (await apiFetch(`/uploads/covers/sec_token_test.png?token=${encodeURIComponent(`${expPayload}.${expSig}`)}`))
        .status,
      403
    );

    // 6. Path traversal, encoded slashes/dots, dotfiles, multi-segment paths -> 400
    for (const badPath of [
      "/uploads/covers/%2e%2e%2fsecret.png",
      "/uploads/covers/..%5csecret.png",
      "/uploads/covers/.hidden.png",
      "/uploads/covers/nested/file.png",
      "/uploads/covers/bad.svg",
    ]) {
      const r = await rawHttpGet(badPath);
      assert.ok(r.status === 400 || r.status === 403, `Expected 400/403 for ${badPath}, got ${r.status}`);
    }
  });
});
