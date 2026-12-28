import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";

import { createApiApp } from "../server/app";
import { db } from "../server/db";
import { resetActiveStore } from "../server/db/persistence";
import { resetServerlessAppCache } from "../server/serverless";
import { evaluateReleaseCampaignAccess } from "../server/domain/membershipBilling";
import { isDynamicImportError } from "../src/utils/lazyWithRetry";

function startServer(app: any): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function stopServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

async function apiJson(
  baseUrl: string,
  urlPath: string,
  opts: { method?: string; token?: string; body?: any } = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: opts.method || "GET",
    headers: {
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function signupArtist(baseUrl: string, email: string, name: string) {
  const res = await apiJson(baseUrl, "/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "StrongArtistPassword#2026!",
      fullName: name,
    },
  });
  assert.equal(
    res.status,
    201,
    `Expected 201 signup for ${email}, got ${res.status}: ${JSON.stringify(res.json)}`
  );
  return {
    token: res.json.token as string,
    workspaceId: (res.json.workspaces?.[0]?.id || res.json.activeWorkspace?.id) as string,
    userId: res.json.user?.id as string,
  };
}

function makeTestPngDataUrl(width = 300, height = 300): string {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((1 + width * 3) * height, 42);
  for (let y = 0; y < height; y++) raw[y * (1 + width * 3)] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

function makeTestWavDataUrl(): string {
  const sampleRate = 44100;
  const numSamples = 1024;
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  return `data:audio/wav;base64,${buf.toString("base64")}`;
}

async function createReleaseWithAssets(
  baseUrl: string,
  artist: { workspaceId: string; token: string },
  params: { title: string; artistName: string; releaseDate: string }
) {
  const res = await apiJson(
    baseUrl,
    `/api/workspaces/${artist.workspaceId}/releases/create-with-assets`,
    {
      method: "POST",
      token: artist.token,
      body: {
        title: params.title,
        artistName: params.artistName,
        type: "single",
        releaseDate: params.releaseDate,
        coverArtwork: {
          fileName: "cover.png",
          dataUrl: makeTestPngDataUrl(300, 300),
        },
        masterAudio: {
          fileName: "master.wav",
          mimeType: "audio/wav",
          dataUrl: makeTestWavDataUrl(),
        },
      },
    }
  );
  assert.equal(res.status, 201, `Create failed: ${JSON.stringify(res.json)}`);
  const releaseId = res.json.release?.id || res.json.id;
  assert.ok(releaseId, "Created release must include an id");
  return releaseId as string;
}

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
}

function attachLockedProductionCampaignPackage(releaseId: string) {
  const rel = db.data.releases.find((r) => r.id === releaseId) as any;
  assert.ok(rel, `Release ${releaseId} must exist in db`);
  rel.campaignPackage = {
    version: 1,
    status: "delivered",
    delivered: true,
    deliverables: [
      {
        key: "out_now_hero_poster",
        title: "Out Now Hero Poster",
        stage: "launch",
        channel: "instagram",
        format: "post",
        aspectRatio: "4:5",
        approvalStatus: "approved",
        scheduledDate: "2026-06-01",
        offsetLabel: "Release Day",
        visualPreviewUrl: "/api/private/secret-preview.png",
        copy: {
          headline: "Out Now",
          caption: "Full secret caption for activated releases only",
          hashtags: ["#newmusic"],
        },
        platformVariants: [
          {
            platform: "instagram",
            format: "4:5",
            aspectRatio: "4:5",
            previewUrl: "/api/private/secret-ig.png",
          },
        ],
      },
      {
        key: "presave_smartlink_hero",
        title: "Pre-Save Smartlink Hero",
        stage: "pre_release",
        channel: "instagram",
        format: "story",
        aspectRatio: "9:16",
        approvalStatus: "approved",
        scheduledDate: "2026-05-20",
        offsetLabel: "T-12 Days",
        visualPreviewUrl: "/api/private/secret-presave.png",
        copy: {
          headline: "Pre-Save Now",
          caption: "Private presave rollout caption",
          hashtags: ["#presave"],
        },
        platformVariants: [
          {
            platform: "instagram",
            format: "9:16",
            aspectRatio: "9:16",
            previewUrl: "/api/private/secret-presave-ig.png",
          },
        ],
      },
    ],
  };
}

describe("Open Release navigation & locked production campaign projection recovery", () => {
  const savedEnv = { ...process.env };
  let tempDir: string;
  let server: http.Server;
  let baseUrl: string;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-open-release-"));
    process.env.NODE_ENV = "test";
    process.env.DB_ENGINE = "json";
    process.env.ALLOW_EPHEMERAL_JSON_FALLBACK = "true";
    process.env.KEEDOHUB_JSON_DB_DIR = tempDir;
    process.env.KEEDOHUB_JSON_DB_PATH = path.join(tempDir, "keedohub_db.json");
    process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
    delete process.env.DATABASE_URL;
    delete process.env.GEMINI_API_KEY;

    resetServerlessAppCache();
    resetActiveStore();
    await db.reloadFromActiveStore();
    const started = await startServer(createApiApp());
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    await stopServer(server);
    resetServerlessAppCache();
    resetActiveStore();
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key];
    }
    Object.assign(process.env, savedEnv);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("1. Artist Home uses safe optional chaining for activeJobs and avoids unsafe crashes", () => {
    const artistHome = readSrc("src/components/workspace/ArtistHome.tsx");
    assert.ok(
      artistHome.includes("activePlan?.activeJobs?.find("),
      "ArtistHome must use optional chaining for activePlan?.activeJobs?.find"
    );
    assert.ok(
      !artistHome.includes("activePlan?.activeJobs.find("),
      "ArtistHome must not contain unguarded activeJobs.find("
    );
  });

  it("2. Existing release card displays the correct release created in the workspace", async () => {
    const artist = await signupArtist(baseUrl, "home-card@keedohub.test", "Card Artist");
    const releaseId = await createReleaseWithAssets(baseUrl, artist, {
      title: "Midnight Signal",
      artistName: "Card Artist",
      releaseDate: "2026-07-15",
    });

    const list = await apiJson(baseUrl, `/api/workspaces/${artist.workspaceId}/releases`, {
      token: artist.token,
    });
    assert.equal(list.status, 200);
    const items = list.json.releases || list.json;
    const found = items.find((r: any) => r.id === releaseId);
    assert.ok(found, "Listed releases must contain the newly created release");
    assert.equal(found.title, "Midnight Signal");

    const artistHome = readSrc("src/components/workspace/ArtistHome.tsx");
    assert.ok(artistHome.includes("currentRelease.title"));
    assert.ok(artistHome.includes('label: "Open Release"'));
  });

  it("3. Clicking Open Release navigates with releaseId and releaseTab='creative' into Releases", () => {
    const artistHome = readSrc("src/components/workspace/ArtistHome.tsx");
    assert.ok(
      artistHome.includes("setActiveReleaseId(targetReleaseId)"),
      "ArtistHome must select the target release id before navigating"
    );
    assert.ok(
      artistHome.includes('releaseTab: "creative"') &&
        artistHome.includes('onNavigateSection("releases")'),
      "Open Release must pass releaseTab='creative' intent and navigate to releases"
    );
  });

  it("4. ReleaseCampaignKitPanel handles locked production campaignPackage projection without crashing", async () => {
    const artist = await signupArtist(baseUrl, "locked-prod@keedohub.test", "Prod Artist");
    const releaseId = await createReleaseWithAssets(baseUrl, artist, {
      title: "Neon Horizon",
      artistName: "Prod Artist",
      releaseDate: "2026-08-01",
    });
    attachLockedProductionCampaignPackage(releaseId);

    // Confirm production access evaluation locks unactivated legacy-delivered releases
    const rel = db.data.releases.find((r) => r.id === releaseId);
    const prodAccess = evaluateReleaseCampaignAccess({
      workspaceId: artist.workspaceId,
      release: rel,
      env: { ...process.env, NODE_ENV: "production" },
    });
    assert.equal(prodAccess.unlocked, false);
    assert.equal(prodAccess.reason, "activation_required");

    // Fetch real API projection under NODE_ENV=production
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    let lockedPkg: any;
    try {
      const listRes = await apiJson(baseUrl, `/api/workspaces/${artist.workspaceId}/releases`, {
        token: artist.token,
      });
      assert.equal(listRes.status, 200);
      const found = (listRes.json.releases || listRes.json).find((r: any) => r.id === releaseId);
      assert.ok(found, "Release must be returned in production mode");
      lockedPkg = found.campaignPackage;
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }

    assert.equal(lockedPkg?.locked, true, "Production projection must mark package locked");
    assert.ok(Array.isArray(lockedPkg?.deliverables) && lockedPkg.deliverables.length > 0);
    for (const d of lockedPkg.deliverables) {
      assert.equal(d.previewOnly, true);
      assert.equal(d.scheduledDate, undefined, "Locked projection strips scheduledDate");
      assert.equal(d.platformVariants, undefined, "Locked projection strips platformVariants");
      assert.equal(d.visualPreviewUrl, undefined, "Locked projection strips private visualPreviewUrl");
    }

    // Prove the old unguarded sort crashed on this exact production projection
    assert.throws(
      () => [...lockedPkg.deliverables].sort((a: any, b: any) => a.scheduledDate.localeCompare(b.scheduledDate)),
      TypeError
    );

    // Verify guarded sort & ReleaseCampaignKitPanel locked projection handling
    const sortedSafely = [...lockedPkg.deliverables]
      .filter(Boolean)
      .sort((a: any, b: any) =>
        String(a?.scheduledDate || "").localeCompare(String(b?.scheduledDate || ""))
      );
    assert.equal(sortedSafely.length, lockedPkg.deliverables.length);

    const panelSrc = readSrc("src/components/workspace/ReleaseCampaignKitPanel.tsx");
    assert.ok(
      panelSrc.includes("const isPackageLockedProjection = Boolean((pkg as any)?.locked === true);"),
      "ReleaseCampaignKitPanel must detect locked production projections"
    );
    assert.ok(
      panelSrc.includes("if (isPackageLockedProjection || (activationState && !activationState.isActivated))"),
      "ReleaseCampaignKitPanel must short-circuit locked projections before unlocked deliverable grid"
    );
    assert.ok(
      panelSrc.includes('String(a?.scheduledDate || "").localeCompare(String(b?.scheduledDate || ""))'),
      "Deliverables sort must safely coerce missing scheduledDate"
    );
    assert.ok(
      panelSrc.includes("Array.isArray(d.platformVariants) ? d.platformVariants : []"),
      "Deliverable rendering must safely guard missing platformVariants"
    );
    assert.ok(
      !panelSrc.includes("d.platformVariants[0]"),
      "No unguarded d.platformVariants[0] access should remain"
    );
    assert.ok(
      !panelSrc.includes("d.scheduledDate.slice(5)"),
      "No unguarded d.scheduledDate.slice(5) access should remain"
    );

    const releasesViewSrc = readSrc("src/components/workspace/ReleasesView.tsx");
    assert.ok(!releasesViewSrc.includes("releasePlan?.activeJobs.find("));
    assert.ok(releasesViewSrc.includes("Array.isArray(selectedRelease.featuredArtists)"));
  });

  it("5. Release ID and workspace ID are preserved across Home → Detail → Plan → Campaign Kit API", async () => {
    const artist = await signupArtist(baseUrl, "preserve-ids@keedohub.test", "ID Artist");
    const releaseId = await createReleaseWithAssets(baseUrl, artist, {
      title: "Silver Tape",
      artistName: "ID Artist",
      releaseDate: "2026-09-10",
    });

    const detailRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/releases/${releaseId}`,
      { token: artist.token }
    );
    assert.equal(detailRes.status, 200);
    assert.equal((detailRes.json.release || detailRes.json).id, releaseId);
    assert.equal((detailRes.json.release || detailRes.json).workspaceId, artist.workspaceId);

    const planRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/releases/${releaseId}/plan`,
      { token: artist.token }
    );
    assert.equal(planRes.status, 200);
    assert.ok(Array.isArray(planRes.json.activeJobs ?? planRes.json.plan?.activeJobs));

    const kitRes = await apiJson(
      baseUrl,
      `/api/workspaces/${artist.workspaceId}/releases/${releaseId}/campaign-kit`,
      { token: artist.token }
    );
    assert.equal(kitRes.status, 200);
  });

  it("6. Unauthorized users cannot access another artist's release", async () => {
    const artistA = await signupArtist(baseUrl, "owner-a@keedohub.test", "Artist A");
    const artistB = await signupArtist(baseUrl, "intruder-b@keedohub.test", "Artist B");

    const releaseId = await createReleaseWithAssets(baseUrl, artistA, {
      title: "Private Demo",
      artistName: "Artist A",
      releaseDate: "2026-10-01",
    });

    const listAttempt = await apiJson(baseUrl, `/api/workspaces/${artistA.workspaceId}/releases`, {
      token: artistB.token,
    });
    assert.ok(
      listAttempt.status === 403 || listAttempt.status === 404,
      `Expected 403/404 for cross-workspace list, got ${listAttempt.status}`
    );

    const detailAttempt = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/releases/${releaseId}`,
      { token: artistB.token }
    );
    assert.ok(
      detailAttempt.status === 403 || detailAttempt.status === 404,
      `Expected 403/404 for cross-workspace detail, got ${detailAttempt.status}`
    );

    const planAttempt = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/releases/${releaseId}/plan`,
      { token: artistB.token }
    );
    assert.ok(
      planAttempt.status === 403 || planAttempt.status === 404,
      `Expected 403/404 for cross-workspace plan, got ${planAttempt.status}`
    );

    const kitAttempt = await apiJson(
      baseUrl,
      `/api/workspaces/${artistA.workspaceId}/releases/${releaseId}/campaign-kit`,
      { token: artistB.token }
    );
    assert.ok(
      kitAttempt.status === 403 || kitAttempt.status === 404,
      `Expected 403/404 for cross-workspace campaign-kit, got ${kitAttempt.status}`
    );
  });

  it("7. RouteErrorBoundary distinguishes dynamic import failures from unexpected runtime view errors", () => {
    assert.equal(
      isDynamicImportError("Failed to fetch dynamically imported module: /assets/ReleasesView.js"),
      true
    );
    assert.equal(isDynamicImportError("ChunkLoadError: Loading chunk 12 failed."), true);
    assert.equal(
      isDynamicImportError("Cannot read properties of undefined (reading 'localeCompare')"),
      false
    );

    const appSrc = readSrc("src/App.tsx");
    assert.ok(appSrc.includes("const isChunkErr = isDynamicImportError(this.state.errorMessage);"));
    assert.ok(appSrc.includes("Unable to load this workspace module right now"));
    assert.ok(appSrc.includes("Something interrupted this view"));
    assert.ok(appSrc.includes("Your saved releases and files are safe."));
    assert.ok(appSrc.includes("Retry View"));
    assert.ok(appSrc.includes("Reload App"));
    assert.ok(!appSrc.includes("error.stack"), "Error boundary must never expose stack traces");
  });

  it("8. Retry actions reload campaign options without creating duplicate releases", () => {
    const panelSrc = readSrc("src/components/workspace/ReleaseCampaignKitPanel.tsx");
    const retryBtnIdx = panelSrc.indexOf("Retry Loading Options");
    assert.ok(retryBtnIdx > 0, "Locked state retry button must exist");
    const retryWindow = panelSrc.slice(Math.max(0, retryBtnIdx - 450), retryBtnIdx);
    assert.ok(retryWindow.includes("loadCampaignKit()"), "Retry must call loadCampaignKit()");
    assert.ok(
      !retryWindow.includes("createWithAssets") && !retryWindow.includes("createRelease"),
      "Retry must never trigger release creation"
    );

    const releasesViewSrc = readSrc("src/components/workspace/ReleasesView.tsx");
    assert.ok(releasesViewSrc.includes("if (createReleaseLockRef.current) return;"));
    assert.ok(releasesViewSrc.includes("createReleaseLockRef.current = true;"));
    assert.ok(releasesViewSrc.includes("createReleaseLockRef.current = false;"));
  });

  it("9. Release creation and campaign-kit endpoint remain functional under production projection", async () => {
    const artist = await signupArtist(baseUrl, "workflow-prod@keedohub.test", "Workflow Artist");
    const releaseId = await createReleaseWithAssets(baseUrl, artist, {
      title: "Golden Hour Tape",
      artistName: "Workflow Artist",
      releaseDate: "2026-11-05",
    });
    attachLockedProductionCampaignPackage(releaseId);

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const kitRes = await apiJson(
        baseUrl,
        `/api/workspaces/${artist.workspaceId}/releases/${releaseId}/campaign-kit`,
        { token: artist.token }
      );
      assert.equal(kitRes.status, 200);
      assert.equal(kitRes.json.isActivated, false);
      assert.equal(kitRes.json.activationAccess?.unlocked, false);
      assert.equal(kitRes.json.activationAccess?.reason, "activation_required");
      assert.equal(kitRes.json.campaignPackage?.locked, true);

      const listRes = await apiJson(baseUrl, `/api/workspaces/${artist.workspaceId}/releases`, {
        token: artist.token,
      });
      assert.equal(listRes.status, 200);
      assert.equal((listRes.json.releases || listRes.json).length, 1);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it("10. Creative Intelligence catalog and Cover Art Brain remain intact", async () => {
    const artist = await signupArtist(baseUrl, "creative-ok@keedohub.test", "Creative Artist");
    const catalogRes = await apiJson(baseUrl, "/api/ai/intelligence/catalog", {
      token: artist.token,
    });
    assert.equal(catalogRes.status, 200);

    const studioSrc = readSrc("src/components/workspace/ArtistContentStudioView.tsx");
    assert.ok(studioSrc.includes("Artist Presence Studio"));

    const adminArtworkSrc = readSrc("src/components/admin/ArtistArtworkAdminPanel.tsx");
    assert.ok(adminArtworkSrc.includes("Cover Art Brain"));
  });
});
