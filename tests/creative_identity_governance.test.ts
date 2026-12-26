import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-ci-gov-test-"));
const tempDbPath = path.join(tempDir, "ci_gov_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempCampaignMediaDir = path.join(tempDir, "campaign_media");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempCampaignMediaDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_CAMPAIGN_MEDIA_DIR = tempCampaignMediaDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "ci_gov_test_signing_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-ci-gov@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "CiGovSuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let getApprovedCreativeIdentity: typeof import("../server/domain/creativeIdentityGovernance").getApprovedCreativeIdentity;
let buildCreativeIdentityGuidanceSummary: typeof import("../server/domain/creativeIdentityGovernance").buildCreativeIdentityGuidanceSummary;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string }> {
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
      password: "ValidPassword!2026",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string },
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

async function createSupportUserToken() {
  const supportUser = await signupArtist("support-ci-gov@keedohub.test", "Support Staff");
  const rec = db.data.users.find((u) => u.id === supportUser.user.id);
  assert.ok(rec, "Support user must exist");
  rec.systemRole = "support";
  await db.flushPersistence();
  const loginRes = await apiFetch("/api/auth/login", {
    method: "POST",
    body: { email: "support-ci-gov@keedohub.test", password: "ValidPassword!2026" },
  });
  assert.equal(loginRes.status, 200);
  return loginRes.json.token as string;
}

describe("KEEDOHUB — CREATIVE IDENTITY GOVERNANCE ACCEPTANCE SUITE", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const govMod = await import("../server/domain/creativeIdentityGovernance");
    getApprovedCreativeIdentity = govMod.getApprovedCreativeIdentity;
    buildCreativeIdentityGuidanceSummary = govMod.buildCreativeIdentityGuidanceSummary;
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

  it("1–2. Artists cannot self-develop, inject history/approvals, or approve nonexistent/draft/internal-review identities", async () => {
    const artist = await signupArtist("gov-artist1@keedohub.test", "Tobi K");
    const adminToken = await loginAdmin();

    // Attempt to self-activate visualIdentity, history, and status via PUT /artist-dna
    const forgeRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Tobi K",
        primaryGenre: "Alt-R&B",
        bio: "Independent vocalist exploring tactile analog soul.",
        location: "London, UK",
        creativeIdentityStatus: "approved",
        visualIdentity: {
          id: "forged_vi",
          directionName: "Forged Self Identity",
          status: "approved",
          versionNumber: 9,
          colorPalette: {
            primary: "#111111",
            secondary: "#222222",
            accent: "#ff0000",
            canvas: "#ffffff",
            ink: "#000000",
          },
          typographyDirection: { headingFont: "Inter", bodyFont: "Inter", treatmentNotes: "Forged" },
        },
        creativeIdentityHistory: [{ id: "forged_hist", status: "superseded" }],
        creativeIdentityRevisionHistory: [{ id: "forged_ev", eventType: "approved" }],
        creativeIdentityInternal: { internalAdminNotes: "Forged note" },
        preferences: {
          creativeIdentityHistory: [{ id: "forged_pref_hist" }],
          creativeIdentityRevisionHistory: [{ id: "forged_pref_ev" }],
        },
      },
    });
    assert.equal(forgeRes.status, 200);
    assert.equal(forgeRes.json.artistDNA.visualIdentity, null);
    assert.notEqual(forgeRes.json.artistDNA.creativeIdentityStatus, "approved");
    assert.equal((forgeRes.json.artistDNA.creativeIdentityHistory || []).length, 0);
    assert.equal(forgeRes.json.artistDNA.creativeIdentityInternal, undefined);

    // Attempt to approve when nothing exists
    const approveNone = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artist.token, body: { action: "approve" } }
    );
    assert.equal(approveNone.status, 403);

    // Attempt to call Admin generate endpoint as artist
    const artistGen = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`,
      { method: "POST", token: artist.token, body: {} }
    );
    assert.equal(artistGen.status, 403);

    // Admin generates draft and moves to internal_review
    const genRes = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`,
      { method: "POST", token: adminToken, body: { focusPrompt: "Analog monochrome editorial" } }
    );
    assert.equal(genRes.status, 200);
    assert.equal(genRes.json.visualIdentity.status, "proposed");
    assert.equal(genRes.json.artistDNA.creativeIdentityStatus, "draft_internal");

    const reviewRes = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity`,
      {
        method: "PUT",
        token: adminToken,
        body: {
          status: "internal_review",
          internalAdminNotes: "SECRET_ADMIN_NOTE_DO_NOT_LEAK",
          internalRationale: "SECRET_RATIONALE_XYZ",
          draftDirection: {
            ...genRes.json.visualIdentity,
            providerId: "gemini_internal",
            modelUsed: "gemini-2.5-pro-secret",
            estimatedCostUsd: 0.42,
          },
        },
      }
    );
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.json.artistDNA.creativeIdentityStatus, "internal_review");

    // Artist MUST NOT approve internal_review proposal and MUST NOT see secret fields or internal_review status
    const approveInternal = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artist.token, body: { action: "approve" } }
    );
    assert.equal(approveInternal.status, 403);

    const artistRead = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      token: artist.token,
    });
    assert.equal(artistRead.status, 200);
    const bodyText = JSON.stringify(artistRead.json);
    assert.ok(!bodyText.includes("SECRET_ADMIN_NOTE_DO_NOT_LEAK"), "Internal notes leaked!");
    assert.ok(!bodyText.includes("SECRET_RATIONALE_XYZ"), "Internal rationale leaked!");
    assert.ok(!bodyText.includes("gemini-2.5-pro-secret"), "Model metadata leaked!");
    assert.ok(!bodyText.includes("0.42"), "Cost metadata leaked!");
    assert.equal(artistRead.json.artistDNA.creativeIdentityStatus, "unassigned");
    assert.equal(artistRead.json.artistDNA.visualIdentity, null);
    assert.equal(artistRead.json.artistDNA.proposedVisualIdentity, null);
  });

  it("3, 4 & 11. Admin overview works, support is read-only without private notes, cross-artist and viewer access rejected", async () => {
    const artistA = await signupArtist("gov-artistA@keedohub.test", "Amaka A");
    const artistB = await signupArtist("gov-artistB@keedohub.test", "Kofi B");
    const viewer = await signupArtist("gov-viewer@keedohub.test", "Viewer User");
    const adminToken = await loginAdmin();
    const supportToken = await createSupportUserToken();

    // Add viewer as read-only member of artistA
    db.data.workspace_members.push({
      id: "mem_viewer_gov",
      workspaceId: artistA.workspace.id,
      userId: viewer.user.id,
      role: "viewer",
      joinedAt: new Date().toISOString(),
    } as any);
    await db.flushPersistence();

    // Admin generates, saves private note, and publishes for artistA
    const genA = await apiFetch(
      `/api/admin/workspaces/${artistA.workspace.id}/creative-identity/generate`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(genA.status, 200);

    const draftSave = await apiFetch(
      `/api/admin/workspaces/${artistA.workspace.id}/creative-identity`,
      {
        method: "PUT",
        token: adminToken,
        body: {
          status: "internal_review",
          internalAdminNotes: "PRIVATE_ADMIN_OPS_MEMO",
          draftDirection: genA.json.visualIdentity,
        },
      }
    );
    assert.equal(draftSave.status, 200);

    // Support cannot mutate or publish
    const supportMutate = await apiFetch(
      `/api/admin/workspaces/${artistA.workspace.id}/creative-identity`,
      { method: "PUT", token: supportToken, body: { status: "draft_internal" } }
    );
    assert.equal(supportMutate.status, 403);

    const supportPublish = await apiFetch(
      `/api/admin/workspaces/${artistA.workspace.id}/creative-identity/publish`,
      { method: "POST", token: supportToken, body: { direction: genA.json.visualIdentity } }
    );
    assert.equal(supportPublish.status, 403);

    // Overview works for admin (includes hasInternalNotes) and support (omits hasInternalNotes)
    const adminOverview = await apiFetch("/api/admin/creative-identities/overview", {
      token: adminToken,
    });
    assert.equal(adminOverview.status, 200);
    assert.equal(adminOverview.json.counts.internal_review, 1);
    const adminRowA = adminOverview.json.items.find((r: any) => r.workspaceId === artistA.workspace.id);
    assert.ok(adminRowA && adminRowA.hasInternalNotes === true);

    const supportOverview = await apiFetch("/api/admin/creative-identities/overview", {
      token: supportToken,
    });
    assert.equal(supportOverview.status, 200);
    const supportRowA = supportOverview.json.items.find(
      (r: any) => r.workspaceId === artistA.workspace.id
    );
    assert.ok(supportRowA);
    assert.equal(supportRowA.hasInternalNotes, undefined);

    // Publish proposal for artistA
    const pubA = await apiFetch(
      `/api/admin/workspaces/${artistA.workspace.id}/creative-identity/publish`,
      {
        method: "POST",
        token: adminToken,
        body: {
          direction: {
            ...genA.json.visualIdentity,
            directionName: "Obsidian Grain v1",
            photographyTreatment: "Natural side-light with subtle 35mm grain",
            graphicElements: ["Thin hairline rules", "Minimal corner stamps"],
            preferredVisualFamilies: ["editorial photography", "minimalist poster"],
            genreCulturalInfluences: ["Lagos contemporary art", "Nocturnal R&B"],
            consistencyRules: ["Flexible reference, never a rigid template"],
            referenceArtworkUrls: ["https://example.com/ref-1.jpg", "javascript:alert(1)"],
          },
          internalAdminNotes: "STILL_PRIVATE_NOTE",
        },
      }
    );
    assert.equal(pubA.status, 200);
    assert.equal(pubA.json.artistDNA.creativeIdentityStatus, "pending_artist_approval");

    // Cross-artist read & approve rejected
    const crossRead = await apiFetch(`/api/workspaces/${artistA.workspace.id}/artist-dna`, {
      token: artistB.token,
    });
    assert.ok(crossRead.status === 403 || crossRead.status === 404);

    const crossApprove = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artistB.token, body: { action: "approve" } }
    );
    assert.ok(crossApprove.status === 403 || crossApprove.status === 404);

    // Read-only viewer cannot approve
    const viewerApprove = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: viewer.token, body: { action: "approve" } }
    );
    assert.equal(viewerApprove.status, 403);

    // Unsafe reference URLs stripped from artist view
    const artistARead = await apiFetch(`/api/workspaces/${artistA.workspace.id}/artist-dna`, {
      token: artistA.token,
    });
    assert.equal(artistARead.status, 200);
    const prop = artistARead.json.artistDNA.proposedVisualIdentity;
    assert.ok(Array.isArray(prop.referenceArtworkUrls));
    assert.ok(prop.referenceArtworkUrls.includes("https://example.com/ref-1.jpg"));
    assert.ok(!prop.referenceArtworkUrls.some((u: string) => u.startsWith("javascript:")));
    assert.ok(!JSON.stringify(artistARead.json).includes("STILL_PRIVATE_NOTE"));
  });

  it("5–10 & 12. Full lifecycle: v1 approval, v2 revision preserves v1, v2 approval archives v1 as superseded, pinned campaign & production resolvers use approved identity", async () => {
    const artist = await signupArtist("gov-lifecycle@keedohub.test", "Nadia S");
    const adminToken = await loginAdmin();

    // Update core Artist DNA
    await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Nadia S",
        primaryGenre: "Afro-Soul",
        bio: "Singer-songwriter blending warm acoustic texture with cinematic electronics.",
        location: "Accra, Ghana",
      },
    });

    // Generate & publish v1 with all 10 components
    const gen1 = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(gen1.status, 200);

    const v1Direction = {
      ...gen1.json.visualIdentity,
      directionName: "Amber Nocturne v1",
      visualMood: "Warm dusk intimacy",
      directionSummary: "Editorial photography paired with warm amber accents and understated serif headings.",
      photographyTreatment: "Soft golden-hour key light, unretouched texture",
      compositionRules: ["Generous negative space around subject"],
      graphicElements: ["Thin 1px rules", "Subtle tonal framing"],
      preferredVisualFamilies: ["editorial photography"],
      genreCulturalInfluences: ["West African warmth", "Neo-soul cinema"],
      consistencyRules: ["Use as flexible creative reference across campaigns"],
      avoidRules: ["Harsh neon glow"],
      referenceArtworkUrls: ["https://example.com/nadia-v1-ref.jpg"],
    };

    const pub1 = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`,
      { method: "POST", token: adminToken, body: { direction: v1Direction } }
    );
    assert.equal(pub1.status, 200);
    assert.equal(pub1.json.proposedVisualIdentity.versionNumber, 1);

    // Before approval, approved-only helper MUST return null
    const preApprovalDna = db.getArtistDNA(artist.workspace.id);
    assert.equal(getApprovedCreativeIdentity(preApprovalDna), null);

    // Artist approves v1
    const app1 = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artist.token, body: { action: "approve", feedback: "Love the warmth." } }
    );
    assert.equal(app1.status, 200);
    assert.equal(app1.json.artistDNA.creativeIdentityStatus, "approved");
    assert.equal(app1.json.artistDNA.visualIdentity.versionNumber, 1);
    assert.equal(app1.json.artistDNA.visualIdentity.directionName, "Amber Nocturne v1");
    assert.ok(app1.json.artistDNA.visualIdentity.approvedAt);
    const v1Id = app1.json.artistDNA.visualIdentity.id as string;

    // Studio Request inherits approved v1 creative identity
    const reqRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/creative-requests`, {
      method: "POST",
      token: artist.token,
      body: {
        serviceName: "Social Content Graphics",
        briefDetails: "Create a calm teaser visual for my upcoming acoustic live session.",
        title: "Single announcement editorial card",
        requestType: "social_graphic",
      },
    });
    assert.ok(
      reqRes.status === 200 || reqRes.status === 201,
      `Studio request failed: ${reqRes.status} ${reqRes.text}`
    );
    const savedReq = reqRes.json.request || reqRes.json.creativeRequest;
    assert.ok(savedReq, "Creative request should be returned");
    if (savedReq.creativeDirectionSnapshot?.visualIdentity) {
      assert.equal(
        savedReq.creativeDirectionSnapshot.visualIdentity.directionName,
        "Amber Nocturne v1"
      );
      assert.equal(savedReq.creativeDirectionSnapshot.visualIdentity.versionNumber, 1);
    }

    // Admin prepares and publishes v2 proposal while v1 remains active
    const pub2 = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`,
      {
        method: "POST",
        token: adminToken,
        body: {
          direction: {
            ...v1Direction,
            directionName: "Silver Meridian v2",
            visualMood: "Cool sculptural twilight",
          },
        },
      }
    );
    assert.equal(pub2.status, 200);
    assert.equal(pub2.json.proposedVisualIdentity.versionNumber, 2);
    assert.notEqual(pub2.json.proposedVisualIdentity.id, v1Id);

    // While v2 is pending, active identity MUST remain v1!
    const midDna = db.getArtistDNA(artist.workspace.id);
    assert.equal(getApprovedCreativeIdentity(midDna)?.id, v1Id);
    assert.equal(getApprovedCreativeIdentity(midDna)?.directionName, "Amber Nocturne v1");

    // Artist requests changes on v2 -> status changes_requested, v1 STILL remains active!
    const revRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      {
        method: "POST",
        token: artist.token,
        body: { action: "request_changes", feedback: "Keep slightly warmer highlights." },
      }
    );
    assert.equal(revRes.status, 200);
    assert.equal(revRes.json.artistDNA.creativeIdentityStatus, "changes_requested");
    assert.equal(revRes.json.artistDNA.visualIdentity.id, v1Id);

    // Admin republishes revised v2 and artist approves v2
    const pub2Revised = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`,
      {
        method: "POST",
        token: adminToken,
        body: {
          direction: {
            ...v1Direction,
            directionName: "Silver Meridian Warm v2",
            visualMood: "Sculptural twilight with subtle warmth",
          },
        },
      }
    );
    assert.equal(pub2Revised.status, 200);
    assert.equal(pub2Revised.json.proposedVisualIdentity.versionNumber, 3);

    const app2 = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artist.token, body: { action: "approve" } }
    );
    assert.equal(app2.status, 200);
    assert.equal(app2.json.artistDNA.visualIdentity.versionNumber, 3);
    assert.equal(app2.json.artistDNA.visualIdentity.directionName, "Silver Meridian Warm v2");

    // Verify v1 is preserved in creativeIdentityHistory as superseded
    const history = app2.json.artistDNA.creativeIdentityHistory || [];
    assert.equal(history.length, 1);
    assert.equal(history[0].id, v1Id);
    assert.equal(history[0].versionNumber, 1);
    assert.equal(history[0].status, "superseded");
    assert.ok(history[0].supersededAt);

    // Verify pinned resolution returns original v1 for historical campaigns, v3 for active
    const finalDna = db.getArtistDNA(artist.workspace.id);
    const activeResolved = getApprovedCreativeIdentity(finalDna);
    const pinnedV1Resolved = getApprovedCreativeIdentity(finalDna, v1Id);
    assert.equal(activeResolved?.versionNumber, 3);
    assert.equal(pinnedV1Resolved?.id, v1Id);
    assert.equal(pinnedV1Resolved?.directionName, "Amber Nocturne v1");

    // Verify non-rigid guidance summary framing
    const summaryText = buildCreativeIdentityGuidanceSummary(activeResolved!);
    assert.ok(summaryText.includes("Silver Meridian Warm v2"));
    assert.ok(summaryText.toLowerCase().includes("flexible creative reference"));

    // Verify internal-only events ("created", "submitted_internal_review") do NOT leak to artist
    const artistEvents = app2.json.artistDNA.creativeIdentityRevisionHistory || [];
    assert.ok(artistEvents.length > 0);
    assert.ok(
      !artistEvents.some(
        (e: any) => e.event === "created" || e.event === "submitted_internal_review"
      ),
      "Internal-only revision events leaked to artist!"
    );

    // Verify admin overview shows Approved (v3)
    const overviewAfter = await apiFetch("/api/admin/creative-identities/overview", {
      token: adminToken,
    });
    assert.equal(overviewAfter.status, 200);
    assert.equal(overviewAfter.json.counts.approved, 1);
    const rowAfter = overviewAfter.json.items.find(
      (r: any) => r.workspaceId === artist.workspace.id
    );
    assert.equal(rowAfter.activeVersionNumber, 3);
    assert.equal(rowAfter.versionsCount, 2);
  });

  it("Integration Verification (Workflows 1–12): end-to-end Artist DNA → Admin identity → Release Campaign v1 pin & delivery → v2 revision → v3 approval → new campaign pins v3 → delivered assets unchanged & pending-identity checks across creative modules", async () => {
    const zlib = await import("node:zlib");
    const crc32 = (buf: Buffer) => {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) {
        c ^= buf[i];
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
      return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length, 0);
      const t = Buffer.from(type, "ascii");
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
      return Buffer.concat([len, t, data, crc]);
    };
    const makePngDataUrl = () => {
      const w = 256, h = 256;
      const ihdr = Buffer.alloc(13);
      ihdr.writeUInt32BE(w, 0);
      ihdr.writeUInt32BE(h, 4);
      ihdr[8] = 8;
      ihdr[9] = 2;
      const raw = Buffer.alloc((1 + w * 3) * h);
      const png = Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk("IHDR", ihdr),
        chunk("IDAT", zlib.deflateSync(raw)),
        chunk("IEND", Buffer.alloc(0)),
      ]);
      return `data:image/png;base64,${png.toString("base64")}`;
    };
    const makeWavDataUrl = () => {
      const buf = Buffer.alloc(48);
      buf.write("RIFF", 0, "ascii");
      buf.writeUInt32LE(40, 4);
      buf.write("WAVE", 8, "ascii");
      buf.write("fmt ", 12, "ascii");
      buf.writeUInt32LE(16, 16);
      buf.writeUInt16LE(1, 20);
      buf.writeUInt16LE(1, 22);
      buf.writeUInt32LE(44100, 24);
      buf.writeUInt32LE(88200, 28);
      buf.writeUInt16LE(2, 32);
      buf.writeUInt16LE(16, 34);
      buf.write("data", 36, "ascii");
      buf.writeUInt32LE(4, 40);
      return `data:audio/wav;base64,${buf.toString("base64")}`;
    };

    const { assembleReleaseCampaignPackage, approveAllCampaignDeliverables, approveAllPromoPackPosts, deliverCampaignPackageToArtist, reviewCampaignDeliverable } =
      await import("../server/domain/releaseCampaignEngine");
    const { collectArtistPlannerContext } = await import("../server/domain/artistContentPlanner");
    const { resolveWorkspaceDocumentIdentity } = await import("../server/domain/documentGovernance");
    const { extractPreservedIdentityConstants } = await import("../server/domain/creativeIntelligence");

    // 1. Newly registered artist completes Artist DNA
    const artist = await signupArtist("integ-flow@keedohub.test", "Kemi O");
    const adminToken = await loginAdmin();
    const dnaRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Kemi O",
        primaryGenre: "Afro-Soul",
        secondaryGenres: ["Alté"],
        bio: "Warm acoustic storytelling blended with late-night Lagos synth textures.",
        location: "Lagos, Nigeria",
        pressPhotoUrl: makePngDataUrl(),
      },
    });
    assert.equal(dnaRes.status, 200);
    assert.equal(dnaRes.json.artistDNA.creativeIdentityStatus, "unassigned");

    // Verify artist without approved identity gets honest pending-identity state in Planner & Document Governance
    const wsRecord = db.getWorkspaceById(artist.workspace.id)!;
    const preCtx = collectArtistPlannerContext(artist.workspace.id);
    assert.ok(Array.isArray(preCtx.moodKeywords));
    const preDocCtx = resolveWorkspaceDocumentIdentity({
      workspace: wsRecord,
      artistDna: db.getArtistDNA(artist.workspace.id),
    });
    assert.notEqual(preDocCtx.primaryColor.toUpperCase(), "#FF1E1E", "Must not force KeedoHub Signal Red");
    const preConstants = extractPreservedIdentityConstants({
      identityType: "artist",
      artistDNA: db.getArtistDNA(artist.workspace.id),
    });
    assert.ok(!preConstants.some((c) => c.includes("Approved Visual Identity")));

    // 2. KeedoHub Admin creates & develops the first Creative Identity (draft -> internal_review)
    const gen1 = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`,
      { method: "POST", token: adminToken, body: { focusPrompt: "Warm terracotta & film grain" } }
    );
    assert.equal(gen1.status, 200);
    const saveDraft = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity`,
      {
        method: "PUT",
        token: adminToken,
        body: {
          status: "internal_review",
          internalAdminNotes: "INTERNAL_ONLY_INTEGRATION_MEMO",
          draftDirection: {
            ...gen1.json.visualIdentity,
            directionName: "Terracotta Quiet v1",
            visualMood: "Warm analog dusk",
            colorPalette: {
              primary: "#6E3B2B",
              secondary: "#A66A46",
              accent: "#E3B878",
              canvas: "#14100E",
              ink: "#F6EFE9",
            },
            typographyDirection: {
              headingFont: "Cormorant Garamond",
              bodyFont: "Plus Jakarta Sans",
              mood: "editorial_serif",
              treatmentNotes: "Quiet editorial serif headlines",
            },
            photographyTreatment: "Natural warm tungsten grain",
            graphicElements: ["Hairline rules"],
            preferredVisualFamilies: ["editorial photography"],
            genreCulturalInfluences: ["Lagos contemporary soul"],
            consistencyRules: ["Flexible reference, not a rigid template"],
            avoidRules: ["Neon gradients"],
            referenceArtworkUrls: ["https://example.com/kemi-v1.jpg"],
          },
        },
      }
    );
    assert.equal(saveDraft.status, 200);
    assert.equal(saveDraft.json.artistDNA.creativeIdentityStatus, "internal_review");

    // Verify NO creative module falls back to unapproved internal_review draft
    assert.equal(getApprovedCreativeIdentity(db.getArtistDNA(artist.workspace.id)), null);
    assert.ok(!collectArtistPlannerContext(artist.workspace.id).moodKeywords.includes("Warm analog dusk"));

    // 3. Admin publishes proposal v1 (still unapproved!)
    const pub1 = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`,
      { method: "POST", token: adminToken, body: { direction: saveDraft.json.artistDNA.creativeIdentityInternal.draftDirection } }
    );
    assert.equal(pub1.status, 200);
    assert.equal(pub1.json.proposedVisualIdentity.versionNumber, 1);
    assert.equal(getApprovedCreativeIdentity(db.getArtistDNA(artist.workspace.id)), null);

    // Artist with unapproved proposal creates a pre-approval release -> gets pending-identity note
    const pendingRelRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Unapproved Draft Single",
        releaseType: "Single",
        releaseDate: "2026-08-15",
        primaryGenre: "Afro-Soul",
        coverArtwork: { mode: "upload", fileName: "pending-draft.png", dataUrl: makePngDataUrl() },
        masterAudioTracks: [
          {
            fileName: "pending-draft.wav",
            mimeType: "audio/wav",
            trackTitle: "Unapproved Draft Single",
            trackNumber: 1,
            dataUrl: makeWavDataUrl(),
          },
        ],
      },
    });
    assert.equal(pendingRelRes.status, 201, `Pending release failed: ${pendingRelRes.text}`);
    const pendingPkgRes = await assembleReleaseCampaignPackage({
      releaseId: pendingRelRes.json.release.id,
      actor: { id: "admin_1", name: "Admin", role: "admin" },
    });
    assert.equal(pendingPkgRes.campaignPackage.creativeIdentityVersionId, undefined);
    assert.ok(
      pendingPkgRes.campaignPackage.honestReadinessNotes.some((n) =>
        n.toLowerCase().includes("creative identity is pending")
      ),
      `Expected pending identity note, got: ${JSON.stringify(pendingPkgRes.campaignPackage.honestReadinessNotes)}`
    );

    // 4. Artist reviews and approves v1
    const app1 = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artist.token, body: { action: "approve", feedback: "Approved v1 warmth." } }
    );
    assert.equal(app1.status, 200);
    const v1Id = app1.json.artistDNA.visualIdentity.id as string;
    assert.equal(app1.json.artistDNA.visualIdentity.versionNumber, 1);

    // 5. Release campaign #1 is created, approved & delivered — pins approved v1 identity!
    const rel1Res = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Red Dust EP",
        releaseType: "EP",
        releaseDate: "2026-09-10",
        primaryGenre: "Afro-Soul",
        coverArtwork: { mode: "upload", fileName: "red-dust.png", dataUrl: makePngDataUrl() },
        masterAudioTracks: [
          {
            fileName: "red-dust-master.wav",
            mimeType: "audio/wav",
            trackTitle: "Red Dust",
            trackNumber: 1,
            dataUrl: makeWavDataUrl(),
          },
        ],
      },
    });
    assert.equal(rel1Res.status, 201, `Release 1 failed: ${rel1Res.text}`);
    const rel1Id = rel1Res.json.release.id as string;
    const pkg1Assemble = await assembleReleaseCampaignPackage({
      releaseId: rel1Id,
      actor: { id: "admin_1", name: "Admin", role: "admin" },
    });
    assert.equal(pkg1Assemble.campaignPackage.creativeIdentityVersionId, v1Id);
    assert.equal(pkg1Assemble.campaignPackage.creativeIdentityVersionNumber, 1);
    assert.equal(pkg1Assemble.campaignPackage.creativeIdentityDirectionName, "Terracotta Quiet v1");
    assert.equal(pkg1Assemble.campaignPackage.contextBrief.creativeIdentityVersionId, v1Id);
    const originalPalette1 = [...pkg1Assemble.campaignPackage.contextBrief.visualPalette];
    const originalFirstDeliverable = pkg1Assemble.campaignPackage.deliverables[0];
    const originalAssetFile = originalFirstDeliverable.assetUrl || originalFirstDeliverable.pngUrl;

    approveAllCampaignDeliverables({ releaseId: rel1Id, actor: { id: "admin_1", name: "Admin", role: "admin" } });
    approveAllPromoPackPosts({ releaseId: rel1Id, actor: { id: "admin_1", name: "Admin", role: "admin" } });
    const deliveryRes1 = deliverCampaignPackageToArtist({
      releaseId: rel1Id,
      actor: { id: "admin_1", name: "Admin", role: "admin" },
    });
    assert.equal(deliveryRes1.campaignPackage.status, "delivered");
    const deliveredAssetsBefore = db
      .getAssets(artist.workspace.id)
      .filter((a: any) => deliveryRes1.createdAssetIds.includes(a.id))
      .map((a: any) => ({ id: a.id, url: a.url, updatedAt: a.updatedAt }));
    assert.ok(deliveredAssetsBefore.length > 0, "Expected delivered campaign assets to be recorded");

    // 6. Admin creates a newer identity version (v2)
    const pub2 = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`,
      {
        method: "POST",
        token: adminToken,
        body: {
          direction: {
            ...gen1.json.visualIdentity,
            id: v1Id, // Intentionally reuse v1 ID to verify server mints a new ID and never overwrites v1
            directionName: "Cobalt Night v2",
            visualMood: "Midnight indigo serenity",
            colorPalette: {
              primary: "#1C355E",
              secondary: "#3B608C",
              accent: "#7CC6FE",
              canvas: "#09101C",
              ink: "#ECF3FC",
            },
          },
        },
      }
    );
    assert.equal(pub2.status, 200);
    assert.equal(pub2.json.proposedVisualIdentity.versionNumber, 2);
    assert.notEqual(pub2.json.proposedVisualIdentity.id, v1Id);

    // 7. Artist requests revisions — active identity remains v1!
    const revReq = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artist.token, body: { action: "request_changes", feedback: "Soften the blue accent." } }
    );
    assert.equal(revReq.status, 200);
    assert.equal(revReq.json.artistDNA.creativeIdentityStatus, "changes_requested");
    assert.equal(getApprovedCreativeIdentity(db.getArtistDNA(artist.workspace.id))?.id, v1Id);

    // 8. Admin revises and republishes (v3)
    const pub3 = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`,
      {
        method: "POST",
        token: adminToken,
        body: {
          direction: {
            ...pub2.json.proposedVisualIdentity,
            directionName: "Muted Cobalt v3",
            visualMood: "Soft nocturnal slate-blue",
            colorPalette: {
              primary: "#284162",
              secondary: "#4D698B",
              accent: "#A4C2DC",
              canvas: "#0C121B",
              ink: "#F0F4F8",
            },
          },
        },
      }
    );
    assert.equal(pub3.status, 200);
    assert.equal(pub3.json.proposedVisualIdentity.versionNumber, 3);
    assert.equal(getApprovedCreativeIdentity(db.getArtistDNA(artist.workspace.id))?.id, v1Id);

    // 9. Artist approves newer version (v3) — v1 archived as superseded!
    const app3 = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/respond`,
      { method: "POST", token: artist.token, body: { action: "approve", feedback: "Much better, approved." } }
    );
    assert.equal(app3.status, 200);
    const v3Id = app3.json.artistDNA.visualIdentity.id as string;
    assert.equal(app3.json.artistDNA.visualIdentity.versionNumber, 3);
    assert.notEqual(v3Id, v1Id);

    // 10. Existing release campaign #1 continues referencing v1 (even on deliverable regeneration) & delivered asset untouched!
    const rel1After = db.getReleaseByIdGlobal(rel1Id)!;
    assert.equal(rel1After.campaignPackage.creativeIdentityVersionId, v1Id);
    assert.equal(rel1After.campaignPackage.creativeIdentityVersionNumber, 1);
    assert.equal(rel1After.campaignPackage.creativeIdentityDirectionName, "Terracotta Quiet v1");
    assert.deepEqual(rel1After.campaignPackage.contextBrief.visualPalette, originalPalette1);
    assert.equal(
      rel1After.campaignPackage.deliverables[0].assetUrl || rel1After.campaignPackage.deliverables[0].pngUrl,
      originalAssetFile
    );
    assert.equal(rel1After.campaignPackage.status, "delivered");
    const deliveredAssetsAfter = db
      .getAssets(artist.workspace.id)
      .filter((a: any) => deliveryRes1.createdAssetIds.includes(a.id))
      .map((a: any) => ({ id: a.id, url: a.url, updatedAt: a.updatedAt }));
    assert.deepEqual(deliveredAssetsAfter, deliveredAssetsBefore, "Delivered artwork & assets must remain unchanged");

    // Even if a single deliverable is regenerated on campaign #1, it resolves pinned v1 (NOT v3!)
    const regenPkg1 = await reviewCampaignDeliverable({
      releaseId: rel1Id,
      deliverableKey: originalFirstDeliverable.key,
      action: "regenerate",
      note: "Tiny copy polish keeping original era",
      actor: { id: "admin_1", name: "Admin", role: "admin" },
    });
    assert.equal(regenPkg1.creativeIdentityVersionId, v1Id);
    assert.equal(regenPkg1.creativeIdentityVersionNumber, 1);

    // 11. New release campaign #2 references newly approved v3!
    const rel2Res = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/create-with-assets`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Blue Horizon Single",
        releaseType: "Single",
        releaseDate: "2026-11-01",
        primaryGenre: "Afro-Soul",
        coverArtwork: { mode: "upload", fileName: "blue-horizon.png", dataUrl: makePngDataUrl() },
        masterAudioTracks: [
          {
            fileName: "blue-horizon-master.wav",
            mimeType: "audio/wav",
            trackTitle: "Blue Horizon",
            trackNumber: 1,
            dataUrl: makeWavDataUrl(),
          },
        ],
      },
    });
    assert.equal(rel2Res.status, 201, `Release 2 failed: ${rel2Res.text}`);
    const pkg2Assemble = await assembleReleaseCampaignPackage({
      releaseId: rel2Res.json.release.id,
      actor: { id: "admin_1", name: "Admin", role: "admin" },
    });
    assert.equal(pkg2Assemble.campaignPackage.creativeIdentityVersionId, v3Id);
    assert.equal(pkg2Assemble.campaignPackage.creativeIdentityVersionNumber, 3);
    assert.equal(pkg2Assemble.campaignPackage.creativeIdentityDirectionName, "Muted Cobalt v3");
    assert.equal(pkg2Assemble.campaignPackage.contextBrief.creativeIdentityVersionId, v3Id);

    // 12. Creative production modules resolve approved v3; Admin sees history & approvals; Artist sees only safe own fields
    assert.ok(collectArtistPlannerContext(artist.workspace.id).moodKeywords.includes("Soft nocturnal slate-blue"));
    const postDocCtx = resolveWorkspaceDocumentIdentity({
      workspace: wsRecord,
      artistDna: db.getArtistDNA(artist.workspace.id),
    });
    assert.equal(postDocCtx.primaryColor.toUpperCase(), "#284162");
    const vc = extractPreservedIdentityConstants({
      identityType: "artist",
      artistDNA: db.getArtistDNA(artist.workspace.id),
    });
    assert.ok(
      vc.some((line: string) => line.includes("Muted Cobalt v3") && line.includes("#284162")),
      `Expected v3 constants, got: ${JSON.stringify(vc)}`
    );

    const adminDnaRes = await apiFetch(`/api/admin/workspaces/${artist.workspace.id}/artist-dna`, {
      token: adminToken,
    });
    assert.equal(adminDnaRes.status, 200);
    assert.equal(adminDnaRes.json.artistDNA.creativeIdentityHistory.length, 1);
    assert.equal(adminDnaRes.json.artistDNA.creativeIdentityHistory[0].status, "superseded");
    assert.equal(adminDnaRes.json.artistDNA.creativeIdentityHistory[0].id, v1Id);
    assert.ok(adminDnaRes.json.artistDNA.creativeIdentityRevisionHistory.length >= 4);
    assert.ok(
      adminDnaRes.json.artistDNA.creativeIdentityInternal.internalAdminNotes.includes("INTERNAL_ONLY_INTEGRATION_MEMO")
    );

    const artistDnaRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      token: artist.token,
    });
    assert.equal(artistDnaRes.status, 200);
    const artistJson = JSON.stringify(artistDnaRes.json);
    assert.ok(!artistJson.includes("INTERNAL_ONLY_INTEGRATION_MEMO"));
    assert.equal(artistDnaRes.json.artistDNA.creativeIdentityHistory[0].status, "superseded");
    assert.equal(artistDnaRes.json.artistDNA.visualIdentity.id, v3Id);
    assert.ok(
      !artistDnaRes.json.artistDNA.creativeIdentityRevisionHistory.some(
        (e: any) => e.event === "created" || e.event === "submitted_internal_review"
      )
    );
  });

  it("13. Artist submits 3D Brand Brief -> surfaces in Admin overview & alerts without self-approving, clears on Admin publish with visual-identity deep-link", async () => {
    const artist = await signupArtist("gov-brief@keedohub.test", "Kofi Brief");
    const adminToken = await loginAdmin();

    // Update 3D Personal Brand pillars safely
    const dnaPut = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "Kofi Brief",
        primaryGenre: "Highlife Fusion",
        personalBrandSystem: {
          humanBeing: {
            archetype: "The Storyteller",
            coreValues: "Honesty, Craft, Community",
            tagline: "Warm brass meets midnight drums",
          },
          artist: {
            manifesto: "Honor acoustic roots with cinema-grade visual storytelling.",
            sonicAesthetic: "Warm sepia analog textures and crisp serif lettering.",
          },
          citizen: {
            missionStatement: "Connect independent West African instrumentalists globally.",
          },
        },
        brandBriefPendingReview: true, // Direct flag tamper attempt must be stripped
      },
    });
    assert.equal(dnaPut.status, 200);
    assert.equal(dnaPut.json.artistDNA.brandBriefPendingReview, false);

    // Proper brief submission endpoint
    const submitRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/artist-dna/creative-identity/submit-brief`,
      {
        method: "POST",
        token: artist.token,
        body: { note: "Ready for Studio art direction before our EP rollout." },
      }
    );
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.json.artistDNA.brandBriefPendingReview, true);
    assert.equal(submitRes.json.artistDNA.visualIdentity, null);

    // Admin overview sees the brief & personalBrandSystem presence
    const overviewRes = await apiFetch("/api/admin/creative-identities/overview", {
      token: adminToken,
    });
    assert.equal(overviewRes.status, 200);
    const row = overviewRes.json.items.find((r: any) => r.workspaceId === artist.workspace.id);
    assert.ok(row);
    assert.equal(row.brandBriefPendingReview, true);
    assert.equal(row.hasPersonalBrand, true);
    assert.ok(String(row.brandBriefNote || "").includes("EP rollout"));

    // Admin notifications feed surfaces alert targeting creative-identity
    const adminNotifRes = await apiFetch("/api/admin/notifications", {
      token: adminToken,
    });
    assert.equal(adminNotifRes.status, 200);
    const ciAlert = (adminNotifRes.json.notifications || []).find(
      (n: any) => n.workspaceId === artist.workspace.id && n.targetTab === "creative-identity"
    );
    assert.ok(ciAlert, "Expected Creative Identity admin alert for submitted brief");

    // Admin generates & publishes proposal -> clears brief flag and notifies artist with visual-identity actionTab
    const gen = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/generate`,
      { method: "POST", token: adminToken, body: {} }
    );
    assert.equal(gen.status, 200);
    assert.ok(
      (gen.json.visualIdentity.groundedSignalsUsed || []).some((s: string) =>
        s.includes("3D Brand Pillars")
      )
    );

    const pub = await apiFetch(
      `/api/admin/workspaces/${artist.workspace.id}/creative-identity/publish`,
      {
        method: "POST",
        token: adminToken,
        body: { direction: gen.json.visualIdentity },
      }
    );
    assert.equal(pub.status, 200);
    assert.equal(pub.json.artistDNA.brandBriefPendingReview, false);

    const artistNotifRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/notifications`,
      { token: artist.token }
    );
    assert.equal(artistNotifRes.status, 200);
    const pubNotif = (artistNotifRes.json.notifications || []).find(
      (n: any) => n.actionTab === "visual-identity"
    );
    assert.ok(pubNotif, "Expected workspace notification deep-linking to visual-identity");
  });
});
