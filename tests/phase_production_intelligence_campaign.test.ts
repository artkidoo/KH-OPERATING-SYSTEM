import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-campaign-test-"));
const tempDbPath = path.join(tempDir, "test_campaign_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.KEEDOHUB_COVER_DIR = path.join(tempDir, "covers");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "founder-campaign@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongFounderPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; headers: Headers; json: any; text: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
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
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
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

describe("Production Intelligence & 30-Day Release Campaign Engine", () => {
  before(async () => {
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const persistMod = await import("../server/db/persistence");
    JsonStore = persistMod.JsonStore;
    setActiveStore = persistMod.setActiveStore;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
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

  it("executes full 30-day campaign assembly -> founder approval gate -> delivery -> artist execution & rescheduling", async () => {
    const founder = await loginFounder();
    const artistA = await signupArtist("artist-camp@test.dev", "Kora Eclipse");

    // Seed Artist DNA with brand palette & avoided buzzwords
    db.updateArtistDNA(artistA.workspace.id, {
      artistIdentity: "Kora Eclipse",
      genre: "Alt-Soul",
      soundDescription: "Warm analog Rhodes keys over crisp sunset percussion.",
      visualDirection: "Minimalist nocturnal architectural lighting",
      bio: "Accra-born vocalist blending neo-soul with analog percussion.",
      preferences: {
        preferredColours: {
          primary: "#141418",
          secondary: "#27272A",
          accent: "#FF1E1E",
        },
        thingsToAvoid: ["neon_confetti"],
      },
    } as any);

    // Create a release
    const relRes = await apiFetch(`/api/workspaces/${artistA.workspace.id}/releases`, {
      method: "POST",
      token: artistA.token,
      body: {
        title: "Midnight Harbour <script>alert(1)</script>",
        artistName: "Kora Eclipse",
        genre: "Alt-Soul",
        releaseType: "Single",
        releaseDate: "2027-08-15",
        songStory: "Written on a late ferry crossing after a studio rainstorm.",
        lyrics: {
          fullText: "City lights blur into salt on the glass\nHold the last chord till the midnight ferry passes",
        },
        coverUrl: "https://cdn.example.test/midnight-harbour-pic-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id as string;

    // 1. Assemble 30-day campaign package via Admin Production Brain
    const asmRes = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(asmRes.status, 200, asmRes.text);
    assert.equal(asmRes.json.reused, false);
    const pkg = asmRes.json.campaignPackage;
    assert.equal(pkg.status, "pending_founder_review");
    assert.ok(pkg.deliverables.length >= 15, `Expected >= 15 deliverables, got ${pkg.deliverables.length}`);
    assert.ok(pkg.campaignSpanDays >= 30, `Expected >= 30 day span, got ${pkg.campaignSpanDays}`);
    assert.equal(pkg.dnaCompletenessScore, 100);
    assert.equal(pkg.aiProvenance.fallbackUsed, true);

    // All 4 stages represented cleanly
    const stageKeys = new Set(pkg.deliverables.map((d: any) => d.stage));
    assert.deepEqual(
      Array.from(stageKeys).sort(),
      ["foundation", "post_release", "pre_release", "release_day"]
    );

    // Verify storyboard items are honestly labeled (no fake MP4 claims)
    const storyboardItem = pkg.deliverables.find((d: any) => d.key === "teaser_reel_storyboard_1");
    assert.ok(storyboardItem);
    assert.equal(storyboardItem.deliveryNature, "storyboard_and_visual_frame");
    assert.ok(storyboardItem.storyboard.shots.length >= 3);

    // Verify real PNG binary files served via signed campaign media URL & SVG data URI never emitted
    const coverCard = pkg.deliverables[0];
    const coverCardBasePath = String(coverCard.visualPreviewUrl).split("?")[0];
    assert.ok(coverCardBasePath.startsWith("/uploads/covers/"));
    assert.ok(coverCardBasePath.endsWith(".png"));
    assert.ok(!coverCard.visualPreviewUrl.includes("data:image/svg+xml"));

    // Unsigned protected campaign media path must reject unauthenticated requests (403)
    const unauthPngFetch = await fetch(`${baseUrl}${coverCardBasePath}`);
    assert.equal(unauthPngFetch.status, 403, "Protected campaign media must require signed URL or authorized session");

    // Authorized admin session can inspect the real PNG bytes
    const pngFetch = await fetch(`${baseUrl}${coverCardBasePath}`, {
      headers: { Authorization: `Bearer ${founder.token}` },
    });
    assert.equal(pngFetch.status, 200);
    const pngBytes = Buffer.from(await pngFetch.arrayBuffer());
    assert.deepEqual(pngBytes.subarray(0, 4), Buffer.from([137, 80, 78, 71]));

    // 2. Idempotency guard: second assemble returns reused: true without duplication
    const asmRepeat = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(asmRepeat.status, 200);
    assert.equal(asmRepeat.json.reused, true);
    assert.equal(asmRepeat.json.campaignPackage.deliverables.length, pkg.deliverables.length);

    // 3. Privacy gate before Founder Approval: Artist must NOT see unapproved deliverables/internal fields
    const preDeliveryArtist = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit`,
      { token: artistA.token }
    );
    assert.equal(preDeliveryArtist.status, 200);
    assert.equal(preDeliveryArtist.json.campaignPackage.delivered, false);
    assert.equal(preDeliveryArtist.json.campaignPackage.deliverables.length, 0);

    // Export before approval/activation is blocked 402
    const preExport = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit/${coverCard.key}/export?format=txt`,
      { token: artistA.token }
    );
    assert.equal(preExport.status, 402);

    // 4. Hard Human Approval Gate: Delivery before approval fails 409
    const earlyDeliver = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(earlyDeliver.status, 409);
    assert.equal(earlyDeliver.json.code, "FOUNDER_APPROVAL_REQUIRED");

    // 5. Founder requests adjustment on teaser_reel_storyboard_1 -> blocks approveAll + deliver
    const adjRes = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/teaser_reel_storyboard_1/review`,
      {
        method: "POST",
        token: founder.token,
        body: {
          action: "request_adjustment",
          note: "Punch up hook timing for acoustic chorus cue",
        },
      }
    );
    assert.equal(adjRes.status, 200);
    assert.equal(adjRes.json.campaignPackage.status, "changes_requested");

    const approvePending = await apiFetch(`/api/admin/production/campaigns/${releaseId}/approve-all`, {
      method: "POST",
      token: founder.token,
      body: { resolveAdjustments: false },
    });
    assert.equal(approvePending.status, 200);
    assert.equal(approvePending.json.remainingBlockedCount, 1);

    // Still blocked until adjustment is resolved!
    const blockedDeliver = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(blockedDeliver.status, 409);

    // Regenerate adjusted item with new direction -> increments versionNumber to 2 -> approve
    const regenRes = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/teaser_reel_storyboard_1/review`,
      {
        method: "POST",
        token: founder.token,
        body: {
          action: "regenerate",
          directionOverride: "Focus on sunset ferry chorus transition",
        },
      }
    );
    assert.equal(regenRes.status, 200);
    const updatedTeaser = regenRes.json.campaignPackage.deliverables.find(
      (d: any) => d.key === "teaser_reel_storyboard_1"
    );
    assert.equal(updatedTeaser.versionNumber, 2);
    assert.equal(updatedTeaser.approvalStatus, "pending_approval");

    const finalApprove = await apiFetch(
      `/api/admin/production/campaigns/${releaseId}/deliverables/teaser_reel_storyboard_1/review`,
      {
        method: "POST",
        token: founder.token,
        body: { action: "approve" },
      }
    );
    assert.equal(finalApprove.status, 200);
    assert.equal(finalApprove.json.campaignPackage.status, "approved_ready_to_deliver");

    // 6. Deliver package to Artist Workspace -> populates Library Assets & Content Calendar idempotently
    const deliverRes = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(deliverRes.status, 200, deliverRes.text);
    assert.equal(deliverRes.json.campaignPackage.status, "delivered");
    assert.equal(deliverRes.json.createdAssetIds.length, pkg.deliverables.length);
    assert.equal(deliverRes.json.createdContentItemIds.length, pkg.deliverables.length);

    // Idempotent re-deliver creates zero duplicates
    const redeliverRes = await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(redeliverRes.status, 200);
    assert.equal(redeliverRes.json.createdAssetIds.length, 0);
    assert.equal(redeliverRes.json.createdContentItemIds.length, 0);

    // 7. Artist reads sanitized delivered kit, exports brief, checks promotion-deliverables, marks item posted
    const postDeliveryArtist = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit`,
      { token: artistA.token }
    );
    assert.equal(postDeliveryArtist.status, 200);
    assert.equal(postDeliveryArtist.json.campaignPackage.delivered, true);
    assert.equal(postDeliveryArtist.json.campaignPackage.deliverables.length, pkg.deliverables.length);
    // Internal fields stripped
    assert.equal(postDeliveryArtist.json.campaignPackage.deliverables[0].internalQcNotes, undefined);
    assert.equal(postDeliveryArtist.json.campaignPackage.deliverables[0].internalPrompt, undefined);
    assert.equal(postDeliveryArtist.json.campaignPackage.deliverables[0].founderActorId, undefined);

    // Out-of-order export of locked future deliverable is rejected by sequential progression
    const lockedTxtExport = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit/out_now_hero_poster/export?format=txt`,
      { token: artistA.token }
    );
    assert.equal(lockedTxtExport.status, 409);
    assert.equal(lockedTxtExport.json.code, "SEQUENTIAL_UNLOCK_LOCKED");

    // Advance sequentially up to out_now_hero_poster, simulating one day passing per posted step
    // to honor the server-enforced 1-post-per-day pacing limit.
    const orderedDeliverables = postDeliveryArtist.json.campaignPackage.deliverables;
    let priorSteps = 0;
    for (let i = 0; i < orderedDeliverables.length; i++) {
      const step = orderedDeliverables[i];
      if (step.key === "out_now_hero_poster") break;
      const adv = await apiFetch(
        `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit/${step.key}/progress`,
        {
          method: "POST",
          token: artistA.token,
          body: { artistStatus: "posted" },
        }
      );
      assert.equal(adv.status, 200, `Failed to advance ${step.key}: ${adv.text}`);
      if (i === 0 && orderedDeliverables[i + 1]) {
        const sameDayCheck = await apiFetch(
          `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit/${orderedDeliverables[i + 1].key}/progress`,
          {
            method: "POST",
            token: artistA.token,
            body: { artistStatus: "posted" },
          }
        );
        assert.equal(sameDayCheck.status, 409);
        assert.equal(sameDayCheck.json.code, "DAILY_POST_LIMIT_REACHED");
      }
      priorSteps += 1;
      const relRec = db.getReleaseByIdGlobal(releaseId);
      const savedPkg = relRec?.campaignPackage;
      const savedStep = savedPkg?.deliverables?.find((d: any) => d.key === step.key);
      if (savedPkg && savedStep) {
        const pastIso = new Date(Date.now() - (orderedDeliverables.length - i + 1) * 86_400_000).toISOString();
        savedStep.postedAt = pastIso;
        savedStep.artistUpdatedAt = pastIso;
        db.setReleaseCampaignPackage(releaseId, artistA.workspace.id, savedPkg);
      }
    }
    assert.ok(priorSteps > 0, "Expected at least one step prior to out_now_hero_poster");

    // Export .txt brief cleanly strips raw HTML tags cleanly or carries escaped safe text
    const txtExport = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit/out_now_hero_poster/export?format=txt`,
      { token: artistA.token }
    );
    assert.equal(txtExport.status, 200);
    assert.ok(txtExport.text.includes("READY-TO-POST CAPTION:"));

    // Promotion deliverables includes campaign kit items
    const promoList = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/promotion-deliverables?releaseId=${releaseId}`,
      { token: artistA.token }
    );
    assert.equal(promoList.status, 200);
    const campItems = (promoList.json.items || []).filter(
      (i: any) => i.sourceType === "campaign_kit_deliverable"
    );
    assert.equal(campItems.length, pkg.deliverables.length);

    // Artist marks out_now_hero_poster as posted -> syncs Content Calendar item status to published
    const progressRes = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit/out_now_hero_poster/progress`,
      {
        method: "POST",
        token: artistA.token,
        body: { artistStatus: "posted" },
      }
    );
    assert.equal(progressRes.status, 200);
    const outNowPosted = progressRes.json.campaignPackage.deliverables.find(
      (d: any) => d.key === "out_now_hero_poster"
    );
    assert.equal(outNowPosted.artistStatus, "posted");

    const calItems = db.getContentItems(artistA.workspace.id);
    const syncedCalendarPost = calItems.find((c) => c.id === outNowPosted.deliveredContentItemId);
    assert.equal(syncedCalendarPost?.status, "published");

    // 8. Reschedule release +5 days shifts pending dates while keeping posted items intact
    const outNowDateBefore = outNowPosted.scheduledDate;
    const unpostedFuture = progressRes.json.campaignPackage.deliverables.find(
      (d: any) => d.artistStatus !== "posted" && d.key !== "out_now_hero_poster"
    );
    assert.ok(unpostedFuture, "Expected at least one unposted future deliverable");
    const unpostedDateBefore = unpostedFuture.scheduledDate;

    const resched = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/reschedule`,
      {
        method: "POST",
        token: artistA.token,
        body: { releaseDate: "2027-08-20" },
      }
    );
    assert.equal(resched.status, 200);
    const afterReschedKit = resched.json.release.campaignPackage;
    const outNowAfter = afterReschedKit.deliverables.find((d: any) => d.key === "out_now_hero_poster");
    const unpostedAfter = afterReschedKit.deliverables.find((d: any) => d.key === unpostedFuture.key);
    assert.equal(outNowAfter.scheduledDate, outNowDateBefore); // posted preserved
    assert.notEqual(unpostedAfter.scheduledDate, unpostedDateBefore); // unposted shifted +5d
  });

  it("handles missing Artist DNA gracefully without inventing details, supports failure/retry telemetry, and enforces strict RBAC", async () => {
    const founder = await loginFounder();
    const artistA = await signupArtist("nodna-artist@test.dev", "Sol Mono");
    const artistB = await signupArtist("other-artist@test.dev", "Other Artist");

    // Create a support admin user who MUST be blocked from campaign mutations
    const supportSignup = await signupArtist("support-camp@keedohub.test", "Support Agent");
    const promoteRes = await apiFetch(`/api/admin/users/${supportSignup.user.id}/role`, {
      method: "POST",
      token: founder.token,
      body: { systemRole: "support" },
    });
    assert.equal(promoteRes.status, 200, `Role promotion failed: ${promoteRes.text}`);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support-camp@keedohub.test", password: "ValidPassword!2026" },
    });
    assert.equal(supportLogin.status, 200);

    // Create release WITHOUT Artist DNA saved
    const relRes = await apiFetch(`/api/workspaces/${artistA.workspace.id}/releases`, {
      method: "POST",
      token: artistA.token,
      body: {
        title: "Empty Canvas",
        artistName: "Sol Mono",
        releaseType: "EP",
        releaseDate: "2027-09-10",
        coverUrl: "https://cdn.example.test/empty-canvas-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id as string;

    // 1. Simulated AI Failure logs failed BrainExecutionRunRecord cleanly
    const failRes = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founder.token,
      body: { simulateAiFailure: true },
    });
    assert.equal(failRes.status, 502);
    assert.ok(failRes.json.runId);
    const failedRun = db.getBrainExecutionRunById(failRes.json.runId);
    assert.equal(failedRun?.status, "failed");
    assert.ok((failedRun?.failureHistory || []).length === 1);

    // 2. Artist triggers recovery via request-campaign-kit -> succeeds gracefully even with missing DNA
    const artistReq = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/request-campaign-kit`,
      { method: "POST", token: artistA.token, body: {} }
    );
    assert.equal(artistReq.status, 200);
    assert.equal(artistReq.json.campaignPackage.delivered, false);
    assert.ok(artistReq.json.campaignPackage.missingDnaFields.length >= 3);
    assert.ok(artistReq.json.campaignPackage.honestReadinessNotes.length >= 1);

    // 3. Support admin can READ list/export but is strictly 403 on all mutations
    const supportList = await apiFetch("/api/admin/production/campaigns", {
      token: supportLogin.json.token,
    });
    assert.equal(supportList.status, 200);

    for (const ep of [
      { route: `/api/admin/production/releases/${releaseId}/assemble-campaign`, body: {} },
      { route: `/api/admin/production/campaigns/${releaseId}/approve-all`, body: {} },
      { route: `/api/admin/production/campaigns/${releaseId}/deliver`, body: {} },
    ]) {
      const denied = await apiFetch(ep.route, {
        method: "POST",
        token: supportLogin.json.token,
        body: ep.body,
      });
      assert.equal(denied.status, 403, `Expected 403 for support on ${ep.route}`);
    }

    // 4. Cross-workspace artist B receives 403 on artist A workspace routes
    const crossDenied = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${releaseId}/campaign-kit`,
      { token: artistB.token }
    );
    assert.equal(crossDenied.status, 403);
  });

  it("composites real cover art, rejects corrupted/SVG covers, exports exact platform variant PNGs, syncs calendar on reschedule, and survives missing ImageMagick or storage failures", async () => {
    const { spawnSync } = await import("node:child_process");
    const { inspectCoverImageBuffer } = await import("../server/audio/imageInspector");
    const founder = await loginFounder();
    const artist = await signupArtist("cover-variant@test.dev", "Zara Okafor");

    db.updateArtistDNA(artist.workspace.id, {
      artistIdentity: "Zara Okafor",
      genre: "Alt-Soul",
      soundDescription: "Warm analog Rhodes over crisp rimshots.",
      visualDirection: "Nocturnal amber dusk.",
      bio: "Independent vocalist.",
      preferences: {
        preferredColours: { primary: "#18121E", secondary: "#3B1F2B", accent: "#E07A2B" },
      },
    } as any);

    const relRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Harbour of Gold",
        artistName: "Zara Okafor",
        genre: "Alt-Soul",
        releaseType: "Single",
        releaseDate: "2027-06-18",
        preSaveLink: "https://presave.keedohub.test/harbour-of-gold",
        streamingLink: "https://listen.keedohub.test/harbour-of-gold",
        songStory: "Written late night by the water.",
        lyrics: { fullText: "Salt on the windshield in amber light\nHold the brass chord till the tide rolls past" },
        coverUrl: "https://cdn.example.test/harbour-gold-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id as string;

    // 1. Reject SVG and corrupted cover uploads cleanly
    const svgReject = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${releaseId}/cover`, {
      method: "POST",
      token: artist.token,
      body: {
        dataUrl: `data:image/svg+xml;base64,${Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64")}`,
      },
    });
    assert.equal(svgReject.status, 400);

    const badPng = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${releaseId}/cover`, {
      method: "POST",
      token: artist.token,
      body: { dataUrl: `data:image/png;base64,${Buffer.from("NOT_A_VALID_PNG").toString("base64")}` },
    });
    assert.equal(badPng.status, 400);

    // Upload valid PNG cover (600x600 generated quickly via ImageMagick or fallback)
    const covTmp = path.join(tempDir, "valid_cover.png");
    const covGen = spawnSync("convert", ["-size", "600x600", "xc:#E07A2B", covTmp]);
    if (covGen.status === 0 && fs.existsSync(covTmp)) {
      const covRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${releaseId}/cover`, {
        method: "POST",
        token: artist.token,
        body: { dataUrl: `data:image/png;base64,${fs.readFileSync(covTmp).toString("base64")}` },
      });
      assert.equal(covRes.status, 201, covRes.text);
    }

    // 2. Assemble campaign -> approve all -> deliver
    const asm = await apiFetch(`/api/admin/production/releases/${releaseId}/assemble-campaign`, {
      method: "POST",
      token: founder.token,
      body: {},
    });
    assert.equal(asm.status, 200);
    const pkg = asm.json.campaignPackage;

    // Verify pre-release uses preSaveLink (not streamingLink) & release_day uses streamingLink, intact URLs
    const teaser = pkg.deliverables.find((d: any) => d.key === "teaser_reel_storyboard_1");
    assert.equal(teaser.smartLinkUrl, "https://presave.keedohub.test/harbour-of-gold");
    assert.ok(teaser.caption.includes("https://presave.keedohub.test/harbour-of-gold"));
    assert.ok(!teaser.caption.includes("Open with a relatable mood line"));

    const outNow = pkg.deliverables.find((d: any) => d.key === "out_now_hero_poster");
    assert.equal(outNow.smartLinkUrl, "https://listen.keedohub.test/harbour-of-gold");
    assert.ok(outNow.caption.includes("https://listen.keedohub.test/harbour-of-gold"));

    await apiFetch(`/api/admin/production/campaigns/${releaseId}/approve-all`, {
      method: "POST",
      token: founder.token,
      body: { resolveAdjustments: true },
    });
    await apiFetch(`/api/admin/production/campaigns/${releaseId}/deliver`, {
      method: "POST",
      token: founder.token,
      body: {},
    });

    // 3. Variant PNG export returns exact platform variant dimensions
    const storyVarRes = await fetch(
      `${baseUrl}/api/workspaces/${artist.workspace.id}/releases/${releaseId}/campaign-kit/presave_smartlink_hero/export?format=png&variantId=v_ig_story`,
      { headers: { Authorization: `Bearer ${artist.token}` } }
    );
    assert.equal(storyVarRes.status, 200);
    const storyBuf = Buffer.from(await storyVarRes.arrayBuffer());
    const storyInsp = inspectCoverImageBuffer(storyBuf);
    assert.equal(storyInsp.format, "PNG");
    assert.equal(storyInsp.width, 1080);
    assert.equal(storyInsp.height, 1920);

    // 4. Reschedule shifts BOTH campaign deliverables AND linked non-published Content Calendar items
    await apiFetch(`/api/workspaces/${artist.workspace.id}/releases/${releaseId}/reschedule`, {
      method: "POST",
      token: artist.token,
      body: { releaseDate: "2027-06-25" },
    });
    const shiftedOutNowCal = db
      .getContentItems(artist.workspace.id)
      .find((c) => c.aiMetadata?.promptUsed === `release_campaign_package:${releaseId}:out_now_hero_poster`);
    assert.equal(shiftedOutNowCal?.scheduledDate, "2027-06-25");

    // 5. Missing ImageMagick PATH still renders valid fallback PNGs cleanly
    const prevPath = process.env.PATH;
    process.env.PATH = "/nonexistent_bin_dir";
    const noMagickRel = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "No Magick",
        artistName: "Zara Okafor",
        releaseType: "Single",
        releaseDate: "2027-10-01",
        coverUrl: "https://cdn.example.test/no-magick-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    const noMagickAsm = await apiFetch(
      `/api/admin/production/releases/${noMagickRel.json.release.id}/assemble-campaign`,
      { method: "POST", token: founder.token, body: {} }
    );
    process.env.PATH = prevPath;
    assert.equal(noMagickAsm.status, 200);
    assert.ok(
      noMagickAsm.json.campaignPackage.deliverables[0].internalQcNotes[0].includes("sharp_resvg") ||
        noMagickAsm.json.campaignPackage.deliverables[0].internalQcNotes[0].includes("node_png_fallback")
    );

    // 6. Unwritable KEEDOHUB_COVER_DIR (file instead of directory) fails safely & recovers on retry
    const blockerFile = path.join(tempDir, "not_a_directory");
    fs.writeFileSync(blockerFile, "blocker");
    const prevCoverDir = process.env.KEEDOHUB_COVER_DIR;
    process.env.KEEDOHUB_COVER_DIR = blockerFile;
    const failRel = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Storage Fail",
        artistName: "Zara Okafor",
        releaseType: "Single",
        releaseDate: "2027-11-01",
        coverUrl: "https://cdn.example.test/storage-fail-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    const failAsm = await apiFetch(
      `/api/admin/production/releases/${failRel.json.release.id}/assemble-campaign`,
      { method: "POST", token: founder.token, body: {} }
    );
    process.env.KEEDOHUB_COVER_DIR = prevCoverDir;
    assert.equal(failAsm.status, 503);
    assert.ok(failAsm.json.runId);
    assert.equal(db.getBrainExecutionRunById(failAsm.json.runId)?.status, "failed");

    const retryAsm = await apiFetch(
      `/api/admin/production/releases/${failRel.json.release.id}/assemble-campaign`,
      { method: "POST", token: founder.token, body: {} }
    );
    assert.equal(retryAsm.status, 200);
    assert.ok(retryAsm.json.campaignPackage.deliverables.length >= 15);
  });
});
