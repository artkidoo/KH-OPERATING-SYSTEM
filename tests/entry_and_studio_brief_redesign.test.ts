import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-entry-brief-test-"));
const tempDbPath = path.join(tempDir, "entry_brief_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "entry_brief_redesign_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-entry-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "EntryAdminStrongPassword!99";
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

async function signupArtist(email: string, name: string, password = "ArtistValidPassword!2026") {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password,
      fullName: name,
      identityType: "artist",
      workspaceName: name,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    res,
    token: res.json.token as string,
    verificationTokenPreview: res.json.verificationTokenPreview as string,
    workspace: res.json.workspaces[0] as { id: string; name: string },
    user: res.json.user as { id: string; email: string; systemRole: string; emailVerified: boolean },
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

const PNG_1X1_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("KEEDOHUB ENTRY (SIGN UP / SIGN IN) & STUDIO BRIEF REDESIGN", () => {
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
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("enforces artist-only signup validation, duplicate-email guard, email verification, and clean /auth/me hydration", async () => {
    // Reject short name, weak password, invalid email, and non-artist identityType
    const badName = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: { email: "valid@example.com", password: "ValidPassword!2026", fullName: "A", identityType: "artist" },
    });
    assert.equal(badName.status, 400);

    const shortPwd = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: { email: "valid@example.com", password: "short", fullName: "Tolu Waves", identityType: "artist" },
    });
    assert.equal(shortPwd.status, 400);

    const nonArtist = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: { email: "valid@example.com", password: "ValidPassword!2026", fullName: "Tolu Waves", identityType: "brand" },
    });
    assert.equal(nonArtist.status, 400);

    // Valid minimal signup (only fullName, email, password; injected systemRole must be ignored)
    const escalatedSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "tolu@keedohub.test",
        password: "ArtistValidPassword!2026",
        fullName: "Tolu Waves",
        identityType: "artist",
        systemRole: "super_admin",
      },
    });
    assert.equal(escalatedSignup.status, 201);
    const artist = {
      res: escalatedSignup,
      token: escalatedSignup.json.token as string,
      verificationTokenPreview: escalatedSignup.json.verificationTokenPreview as string,
      workspace: escalatedSignup.json.workspaces[0] as { id: string; name: string },
      user: escalatedSignup.json.user as { id: string; email: string; systemRole: string; emailVerified: boolean },
    };
    assert.equal(artist.user.systemRole, "user");
    assert.equal(artist.user.emailVerified, false);
    assert.equal(artist.res.json.verificationRequired, true);
    assert.ok(artist.verificationTokenPreview, "Expected preview verification token in non-prod test");

    const adminProbe = await apiFetch("/api/admin/overview", { token: artist.token });
    assert.equal(adminProbe.status, 403);

    // Duplicate email rejected cleanly
    const dup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "TOLU@keedohub.test",
        password: "AnotherValidPassword!2026",
        fullName: "Tolu Duplicate",
        identityType: "artist",
      },
    });
    assert.equal(dup.status, 400);

    // Verification request + confirmation updates emailVerified cleanly
    const resendRes = await apiFetch("/api/auth/verification/request", {
      method: "POST",
      token: artist.token,
    });
    assert.equal(resendRes.status, 201);
    const verifyToken = resendRes.json.verificationTokenPreview as string;
    assert.ok(verifyToken);

    const confirmRes = await apiFetch("/api/auth/verification/confirm", {
      method: "POST",
      body: { token: verifyToken },
    });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.json.emailVerified, true);

    const meRes = await apiFetch("/api/auth/me", { token: artist.token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.user.emailVerified, true);
    assert.equal(meRes.json.user.systemRole, "user");
  });

  it("handles sign in errors, suspended accounts, password recovery + session revocation, and strict owner-claim guard", async () => {
    const artist = await signupArtist("recovery-artist@keedohub.test", "Kofi Echo", "InitialPass!2026");

    // Invalid password -> 401
    const wrongPass = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: artist.user.email, password: "WrongPassword!999" },
    });
    assert.equal(wrongPass.status, 401);

    // Request password reset
    const reqReset = await apiFetch("/api/auth/password-reset/request", {
      method: "POST",
      body: { email: artist.user.email },
    });
    assert.equal(reqReset.status, 200);
    const resetToken = reqReset.json.resetTokenPreview as string;
    assert.ok(resetToken);

    // Reject weak new password (<8)
    const weakReset = await apiFetch("/api/auth/password-reset/confirm", {
      method: "POST",
      body: { token: resetToken, newPassword: "123" },
    });
    assert.equal(weakReset.status, 400);

    // Confirm valid reset
    const confirmReset = await apiFetch("/api/auth/password-reset/confirm", {
      method: "POST",
      body: { token: resetToken, newPassword: "UpdatedStrongPassword!2026" },
    });
    assert.equal(confirmReset.status, 200);

    // Prior token is revoked
    const staleMe = await apiFetch("/api/auth/me", { token: artist.token });
    assert.equal(staleMe.status, 401);

    // Old password fails, new password succeeds
    const oldLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: artist.user.email, password: "InitialPass!2026" },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: artist.user.email, password: "UpdatedStrongPassword!2026" },
    });
    assert.equal(newLogin.status, 200);

    // Bootstrap owner claim blocked once super_admin exists
    const setupStatus = await apiFetch("/api/auth/setup-status");
    assert.equal(setupStatus.status, 200);
    assert.equal(setupStatus.json.ownerAdminClaimed, true);

    const blockedClaim = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "attacker@keedohub.test",
        password: "SuperLongPassword!2026",
        fullName: "Attacker",
      },
    });
    assert.equal(blockedClaim.status, 403);

    // Suspended user cannot log in
    db.updateUserStatus(artist.user.id, "suspended");
    const suspendedLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: artist.user.email, password: "UpdatedStrongPassword!2026" },
    });
    assert.equal(suspendedLogin.status, 403);
  });

  it("validates Studio Brief submission, enforces SUBMITTED status, deduplicates via idempotencyKey, links attachments, and routes through Admin HQ to Work Desk & Library", async () => {
    const artist = await signupArtist("brief-artist@keedohub.test", "Amara Nova");
    const outsider = await signupArtist("outsider-artist@keedohub.test", "Outsider Artist");
    const adminToken = await loginAdmin();

    // Unsafe reference URLs must be rejected (400)
    const unsafeRefRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Cover",
        serviceName: "Single Artwork Brief",
        requestType: "single_artwork",
        briefDetails: "Moody editorial single cover",
        references: ["javascript:alert(1)"],
      },
    });
    assert.equal(unsafeRefRes.status, 400);

    const loopbackRefRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Midnight Cover",
        serviceName: "Single Artwork Brief",
        requestType: "single_artwork",
        briefDetails: "Moody editorial single cover",
        references: ["http://127.0.0.1:8080/secret"],
      },
    });
    assert.equal(loopbackRefRes.status, 400);

    // Upload safe image reference asset (and verify viewer / cross-workspace protections)
    const crossAssetUpload = await apiFetch(`/api/workspaces/${artist.workspace.id}/assets`, {
      method: "POST",
      token: outsider.token,
      body: { name: "stolen-upload.png", url: PNG_1X1_DATA_URI, category: "image", mimeType: "image/png", size: 68 },
    });
    assert.equal(crossAssetUpload.status, 403);

    const refAssetRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/assets`, {
      method: "POST",
      token: artist.token,
      body: {
        name: "mood-reference.png",
        category: "image",
        url: PNG_1X1_DATA_URI,
        mimeType: "image/png",
        size: 68,
        tags: ["brief-reference"],
      },
    });
    assert.equal(refAssetRes.status, 201, `Asset upload failed: ${refAssetRes.text}`);
    const refAssetId = refAssetRes.json.asset.id as string;

    // Submit Studio Brief with idempotencyKey + attempt forged completed status
    const idempotencyKey = "brief_key_amara_001";
    const createPayload = {
      title: "Midnight Rain Cover Brief",
      serviceId: "single_artwork",
      serviceName: "Single Artwork Brief",
      requestType: "single_artwork",
      briefDetails: "Warm analog film portrait in neon rain.",
      references: ["https://open.spotify.com/album/example-mood"],
      assetIds: [refAssetId],
      deadline: "Standard (3–5 Days)",
      assignedStudio: "artwork",
      idempotencyKey,
      status: "completed",
      lifecycleStatus: "DELIVERED",
    };

    // Simultaneous duplicate submissions with identical idempotencyKey create only 1 request, 1 job, 1 notification
    const [simA, simB] = await Promise.all([
      apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
        method: "POST",
        token: artist.token,
        body: createPayload,
      }),
      apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
        method: "POST",
        token: artist.token,
        body: createPayload,
      }),
    ]);
    const simStatuses = [simA.status, simB.status].sort((a, b) => a - b);
    assert.deepEqual(simStatuses, [200, 201], `Expected [200, 201] from concurrent submit: ${simA.text} / ${simB.text}`);
    const firstCreate = simA.status === 201 ? simA : simB;
    const dupCreate = simA.status === 200 ? simA : simB;
    assert.equal(dupCreate.json.deduplicated, true);
    assert.equal(dupCreate.json.request.id, firstCreate.json.request.id);
    assert.equal(dupCreate.json.job?.id, firstCreate.json.job?.id);
    assert.equal(firstCreate.json.request.status, "pending");
    assert.equal(firstCreate.json.request.lifecycleStatus, "SUBMITTED");
    assert.equal(firstCreate.json.job?.status, "SUBMITTED");
    assert.deepEqual(firstCreate.json.request.assetIds, [refAssetId]);

    // Sequential retry also returns deduplicated 200 and same IDs
    const secondCreate = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: createPayload,
    });
    assert.equal(secondCreate.status, 200, `Expected 200 deduplicated response: ${secondCreate.text}`);
    assert.equal(secondCreate.json.deduplicated, true);
    assert.equal(secondCreate.json.request.id, firstCreate.json.request.id);

    const listRequestsRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      token: artist.token,
    });
    assert.equal(listRequestsRes.status, 200);
    assert.equal(listRequestsRes.json.requests.length, 1);
    assert.equal(db.getProductionJobs(artist.workspace.id).length, 1);
    const allWsNotifs = db.getNotifications(artist.workspace.id);
    const submitNotifs = allWsNotifs.filter(
      (n) =>
        n.fingerprint === `production.submitted:${firstCreate.json.request.id}` ||
        (n.entityType === "creative_request" && n.entityId === firstCreate.json.request.id)
    );
    assert.equal(submitNotifs.length, 1, "Duplicate brief submissions must only emit one notification");

    // Cross-workspace idempotencyKey scoping: outsider workspace using same key gets its own isolated 201 request
    const outsiderSameKeyRes = await apiFetch(`/api/workspaces/${outsider.workspace.id}/creative-requests`, {
      method: "POST",
      token: outsider.token,
      body: {
        title: "Outsider Separate Brief",
        serviceId: "single_artwork",
        serviceName: "Single Artwork Brief",
        requestType: "single_artwork",
        briefDetails: "Separate artist brief reusing key string.",
        idempotencyKey,
      },
    });
    assert.equal(outsiderSameKeyRes.status, 201);
    assert.notEqual(outsiderSameKeyRes.json.request.id, firstCreate.json.request.id);

    // Demo user blocked from submitting real studio brief
    const demoAuth = await apiFetch("/api/auth/demo", { method: "POST", body: { demoType: "artist" } });
    assert.equal(demoAuth.status, 201);
    const demoWsId = demoAuth.json.activeWorkspace?.id || demoAuth.json.workspaces?.[0]?.id || demoAuth.json.user?.defaultWorkspaceId;
    const demoBrief = await apiFetch(`/api/workspaces/${demoWsId}/creative-requests`, {
      method: "POST",
      token: demoAuth.json.token,
      body: createPayload,
    });
    assert.equal(demoBrief.status, 403);
    assert.equal(demoBrief.json.code, "DEMO_ACTION_BLOCKED");

    // Viewer member blocked from uploading assets or creating requests
    db.addWorkspaceMember(artist.workspace.id, {
      userId: outsider.user.id,
      email: outsider.user.email,
      fullName: "Outsider Artist",
      role: "viewer",
    });
    const viewerBrief = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: outsider.token,
      body: createPayload,
    });
    assert.equal(viewerBrief.status, 403);

    // Admin HQ sees submitted brief & executes clarification -> production -> proof -> revision -> approval -> delivery
    const adminJobsRes = await apiFetch("/api/admin/production/jobs", { token: adminToken });
    assert.equal(adminJobsRes.status, 200);
    const adminJob = (adminJobsRes.json.jobs || []).find((j: any) => j.requestId === firstCreate.json.request.id);
    assert.ok(adminJob, "Admin HQ must see submitted studio brief job");
    assert.equal(adminJob.status, "SUBMITTED");

    const clarifyAsk = await apiFetch(`/api/admin/production/jobs/${adminJob.id}/request-clarification`, {
      method: "POST",
      token: adminToken,
      body: { prompt: "Confirm whether you want parental advisory badge included.", missingFields: ["advisory_badge"] },
    });
    assert.equal(clarifyAsk.status, 201);

    const artistClarify = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests/${firstCreate.json.request.id}/clarify`, {
      method: "POST",
      token: artist.token,
      body: { clarificationId: clarifyAsk.json.clarification.id, response: "Keep cover clean without badge." },
    });
    assert.equal(artistClarify.status, 200);

    const moveProd = await apiFetch(`/api/admin/production/jobs/${adminJob.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "IN_PRODUCTION", note: "Started cover exploration" },
    });
    assert.equal(moveProd.status, 200);

    const addDeliv = await apiFetch(`/api/admin/production/jobs/${adminJob.id}/deliverables`, {
      method: "POST",
      token: adminToken,
      body: { title: "Midnight Rain Cover V1", category: "artwork", format: "PNG", specs: "3000x3000px" },
    });
    assert.equal(addDeliv.status, 201);

    const addVer = await apiFetch(
      `/api/admin/production/jobs/${adminJob.id}/deliverables/${addDeliv.json.deliverable.id}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          versionLabel: "V1",
          fileType: "image/png",
          fileSizeBytes: 120000,
          previewUrl: "https://cdn.example.com/midnight-rain-v1.png",
          fileUrl: "https://cdn.example.com/midnight-rain-v1.png",
        },
      }
    );
    assert.equal(addVer.status, 201);

    const moveReview = await apiFetch(`/api/admin/production/jobs/${adminJob.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "CLIENT_REVIEW", note: "Ready in Work Desk" },
    });
    assert.equal(moveReview.status, 200);

    const reqRev = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${adminJob.id}/revision`, {
      method: "POST",
      token: artist.token,
      body: { deliverableId: addDeliv.json.deliverable.id, reason: "Boost amber contrast", instructions: "Boost amber contrast on highlights" },
    });
    assert.equal(reqRev.status, 201, `Revision request failed: ${reqRev.text}`);

    const addVer2 = await apiFetch(
      `/api/admin/production/jobs/${adminJob.id}/deliverables/${addDeliv.json.deliverable.id}/versions`,
      {
        method: "POST",
        token: adminToken,
        body: {
          versionLabel: "V2",
          fileType: "image/png",
          fileSizeBytes: 125000,
          previewUrl: "https://cdn.example.com/midnight-rain-v2.png",
          fileUrl: "https://cdn.example.com/midnight-rain-v2.png",
        },
      }
    );
    assert.equal(addVer2.status, 201);

    const moveReview2 = await apiFetch(`/api/admin/production/jobs/${adminJob.id}/transition`, {
      method: "POST",
      token: adminToken,
      body: { status: "CLIENT_REVIEW", note: "V2 updated proof" },
    });
    assert.equal(moveReview2.status, 200);

    const approveProof = await apiFetch(`/api/workspaces/${artist.workspace.id}/production-jobs/${adminJob.id}/approve`, {
      method: "POST",
      token: artist.token,
      body: { deliverableId: addDeliv.json.deliverable.id, versionNumber: 2, finalizeNow: false },
    });
    assert.equal(approveProof.status, 200);

    const deliverJob = await apiFetch(`/api/admin/production/jobs/${adminJob.id}/deliver`, {
      method: "POST",
      token: adminToken,
      body: { note: "Final approved artwork", idempotencyKey: `deliver-${adminJob.id}` },
    });
    assert.equal(deliverJob.status, 201);

    // Non-release delivered assets remain visible in Library non_release scope
    const libraryRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/assets?scope=non_release`, {
      token: artist.token,
    });
    assert.equal(libraryRes.status, 200);
    assert.ok(
      (libraryRes.json.assets || []).some((a: any) => a.name.includes("Midnight Rain Cover")),
      "Delivered standalone studio brief deliverable should appear in Library"
    );
  });

  it("verifies redesigned AuthModal, AuthGate, BriefModal, and StudioBriefComposer source invariants", () => {
    const authModal = readSrc("src/components/AuthModal.tsx");
    const authGate = readSrc("src/components/auth/AuthGate.tsx");
    const briefModal = readSrc("src/components/BriefModal.tsx");
    const composer = readSrc("src/components/brief/StudioBriefComposer.tsx");
    const requestsView = readSrc("src/components/RequestsView.tsx");

    // No fake terminal chrome bars or WhatsApp external brief redirect
    assert.equal(authModal.includes("keedohub.os"), false);
    assert.equal(authGate.includes("keedohub.os"), false);
    assert.equal(briefModal.includes("keedohub.os"), false);
    assert.equal(briefModal.includes("wa.me"), false);
    assert.equal(briefModal.includes("whatsapp"), false);
    assert.equal(composer.includes("wa.me"), false);

    // Auth UX features present
    assert.ok(authModal.includes("Create your artist account"));
    assert.ok(authModal.includes("Welcome back"));
    assert.ok(authModal.includes("Sign in to manage releases, studio briefs, and deliverables."));
    assert.ok(authModal.includes("evaluatePasswordStrength"));
    assert.ok(authModal.includes("showPassword"));

    // Unified Request Creative Work brief in both global BriefModal & workspace RequestsView
    assert.ok(briefModal.includes("Request Creative Work"));
    assert.ok(briefModal.includes("StudioBriefComposer"));
    assert.ok(requestsView.includes("StudioBriefComposer"));
    assert.ok(composer.includes("idempotencyKey"));
    assert.ok(composer.includes("Open in Work Desk"));
    assert.ok(composer.includes("Re-attach files"));

    // Header brief continuity + clean HTML CSP without raw modulepreload
    const headerSrc = readSrc("src/components/Header.tsx");
    const indexHtml = readSrc("index.html");
    const appServer = readSrc("server/app.ts");
    assert.ok(headerSrc.includes("onResumePendingBrief"));
    assert.equal(indexHtml.includes('href="/src/main.tsx"'), false);
    assert.ok(appServer.includes("computeIndexInlineScriptHashes"));
  });
});
