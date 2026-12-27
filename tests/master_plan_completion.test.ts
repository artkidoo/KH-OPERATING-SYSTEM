import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-master-completion-"));
const tempDbPath = path.join(tempDir, "db.json");

let server: http.Server;
let baseUrl: string;
let db: any;
let JsonStore: any;
let setActiveStore: any;
let resetRateLimitBuckets: any;

async function resetDb() {
  fs.writeFileSync(
    tempDbPath,
    JSON.stringify({
      users: [],
      workspaces: [],
      workspace_members: [],
      artist_dna: [],
      releases: [],
      brain_execution_runs: [],
      artist_content_items: [],
      artist_content_requests: [],
      artist_content_plans: [],
      sessions: [],
      activity_logs: [],
    }),
    "utf8"
  );
  const store = new JsonStore(tempDbPath);
  setActiveStore(store);
  await db.initialize();
  resetRateLimitBuckets();
}

async function apiFetch(route: string, opts: { method?: string; token?: string; body?: any } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers["Authorization"] = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${baseUrl}${route}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function registerArtist(email: string, name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "StrongPassword123!",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user,
    workspace: res.json.workspaces[0],
  };
}

describe("KEEDOHUB — MASTER PLAN COMPLETION SUITE", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const { createApiApp } = await import("../server/app");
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
    await resetDb();
  });

  it("exposes 6 canonical Content Studio families and honest 15-piece initial foundation summary", async () => {
    const artist = await registerArtist("studio-families@example.com", "Ada Sound");
    const res = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/content-studio/v2/foundation`,
      { token: artist.token }
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.releaseCouplingAllowed, false);
    assert.equal(Array.isArray(res.json.contentFamilies), true);
    assert.equal(res.json.contentFamilies.length, 6);
    assert.deepEqual(
      res.json.contentFamilies.map((f: any) => f.id),
      [
        "artist_identity",
        "performance_talent",
        "lifestyle_bts",
        "fan_connection",
        "visual_expression",
        "career_milestones",
      ]
    );
    assert.equal(res.json.initialFoundation.targetTotal, 15);
    assert.equal(res.json.initialFoundation.totalPrepared, 0);
    assert.equal(res.json.initialFoundation.autoPublishSupported, false);
    assert.equal(res.json.initialFoundation.releaseCouplingAllowed, false);
  });

  it("runs connected Motion Brain and verbatim Lyrics Brain with rights gating, approval actor tracking, and tenant isolation", async () => {
    const artist = await registerArtist("motion-artist@example.com", "Zuri Beats");
    const other = await registerArtist("other-artist@example.com", "Other Artist");

    // 1. Overview returns all 8 Motion formats and 7 Lyric capabilities
    const ov = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/motion-lyrics/overview`,
      { token: artist.token }
    );
    assert.equal(ov.status, 200);
    assert.equal(ov.json.motionFormats.length, 8);
    assert.equal(ov.json.lyricCapabilities.length, 7);

    // 2. Motion Brain creates concept honestly at motion_concept stage
    const motionRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/motion-brain/concepts`,
      {
        method: "POST",
        token: artist.token,
        body: {
          formatId: "animated_artist_poster",
          title: "Acoustic Night Loop",
          aspectRatio: "9:16",
          durationSec: 8,
          notes: "Warm spotlight drift",
        },
      }
    );
    assert.equal(motionRes.status, 201);
    assert.equal(motionRes.json.outputStage, "motion_concept");
    assert.equal(motionRes.json.motionBrief.autoPublishSupported, false);
    assert.equal(motionRes.json.motionBrief.approvalRequired, true);

    // 3. Lyrics Brain blocks empty lyrics and unconfirmed rights
    const emptyLyrics = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/lyrics-brain/packages`,
      {
        method: "POST",
        token: artist.token,
        body: {
          capability: "lyric_to_motion",
          title: "Empty",
          rawLyrics: "   ",
          rightsConfirmed: true,
        },
      }
    );
    assert.equal(emptyLyrics.status, 400);

    const noRights = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/lyrics-brain/packages`,
      {
        method: "POST",
        token: artist.token,
        body: {
          capability: "lyric_to_motion",
          title: "No Rights",
          rawLyrics: "City lights hum low tonight",
          rightsConfirmed: false,
        },
      }
    );
    assert.equal(noRights.status, 400);

    // 4. Lyrics Brain preserves exact verbatim text and bridges directly to Motion Brain
    const verbatim = "City lights hum low tonight\nFootsteps keep the steady beat\n\nHold the chorus till the dawn";
    const lyricRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/lyrics-brain/packages`,
      {
        method: "POST",
        token: artist.token,
        body: {
          capability: "lyric_to_motion",
          title: "Steady Beat",
          rawLyrics: verbatim,
          rightsConfirmed: true,
          aspectRatio: "9:16",
        },
      }
    );
    assert.equal(lyricRes.status, 201);
    assert.equal(lyricRes.json.lyricPackage.rawLyrics, verbatim);
    assert.equal(lyricRes.json.lyricPackage.preservedVerbatim, true);
    assert.equal(lyricRes.json.lyricPackage.publishedToPublic, false);
    assert.ok(lyricRes.json.linkedMotionRunId, "lyric_to_motion must create a linked Motion Brain run");

    // 4b. Unapproved lyric package MUST be blocked from sending to Work Desk
    const sendUnapproved = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/motion-lyrics/${lyricRes.json.runId}/send-to-work-desk`,
      { method: "POST", token: artist.token }
    );
    assert.equal(sendUnapproved.status, 400);
    assert.equal(sendUnapproved.json.code, "LYRIC_APPROVAL_REQUIRED");

    // 5. Artist approves lyric package with actor + timestamp recorded
    const approveRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/lyrics-brain/packages/${lyricRes.json.runId}/approve`,
      { method: "POST", token: artist.token, body: { note: "Exact lines verified" } }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.approvalStatus, "approved");
    assert.ok(approveRes.json.approvedBy);
    assert.ok(approveRes.json.approvedAt);

    // 5b. Approved lyric package & Motion concept send cleanly into Work Desk without duplication
    const sendApproved = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/motion-lyrics/${lyricRes.json.runId}/send-to-work-desk`,
      { method: "POST", token: artist.token }
    );
    assert.equal(sendApproved.status, 201);
    assert.ok(sendApproved.json.requestId);
    const sendRepeat = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/motion-lyrics/${lyricRes.json.runId}/send-to-work-desk`,
      { method: "POST", token: artist.token }
    );
    assert.equal(sendRepeat.status, 200);
    assert.equal(sendRepeat.json.alreadySent, true);
    assert.equal(sendRepeat.json.requestId, sendApproved.json.requestId);

    // 6. Cross-workspace access blocked
    const cross = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/intelligence/motion-lyrics/overview`,
      { token: other.token }
    );
    assert.equal(cross.status, 403);

    // 7. Artist cannot create KeedoHub editorial playlists (admin-only)
    const artistPlaylist = await apiFetch("/api/admin/growth/playlists", {
      method: "POST",
      token: artist.token,
      body: { title: "Unauthorized Editorial" },
    });
    assert.equal(artistPlaylist.status, 403);
  });
});
