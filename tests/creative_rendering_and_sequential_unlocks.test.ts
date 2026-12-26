import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";

import { createApiApp } from "../server/app";
import { db } from "../server/db";
import { resetActiveStore } from "../server/db/persistence";
import { resetServerlessAppCache } from "../server/serverless";
import { resolveBundledFontFiles } from "../server/audio/serverlessImageRenderer";
import {
  PRIVATE_ARTWORK_R2_PREFIX,
  renderArtworkMasterExport,
  resolvePrivateArtworkPath,
  storePrivateArtworkBufferDurable,
} from "../server/audio/artworkStudioStorage";
import { setObjectStorageFetchOverride } from "../server/audio/objectStorageClient";
import { inspectCoverImageBuffer } from "../server/audio/imageInspector";
import { renderCampaignArtboardAsync } from "../server/domain/stageArtboardBuilders";
import { renderArtistContentStudioTemplatePng } from "../server/domain/artistContentStudio";
import { renderPromoPackPosterPngAsync } from "../server/domain/promoPackRenderer";
import { getPromoPackTemplateByKey } from "../server/domain/campaignTemplates";
import { renderMarketingItemPng } from "../server/domain/khMarketingRenderer";
import { computeSequentialDeliverableProgression } from "../server/domain/releaseCampaignEngine";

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

async function apiReq(
  baseUrl: string,
  urlPath: string,
  opts: { method?: string; token?: string; body?: any } = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: opts.method || "GET",
    headers: {
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return res;
}

async function apiJson(
  baseUrl: string,
  urlPath: string,
  opts: { method?: string; token?: string; body?: any } = {}
) {
  const res = await apiReq(baseUrl, urlPath, opts);
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, json };
}

function makeDeliverable(overrides: Record<string, any>) {
  return {
    key: overrides.key,
    templateId: `tpl_${overrides.key}`,
    templateVersion: "v1",
    title: overrides.title,
    stage: overrides.stage || "pre_release",
    stageLabel: overrides.stageLabel || "Pre-Release",
    dayOffset: overrides.dayOffset ?? -14,
    offsetLabel: overrides.offsetLabel || "T-14",
    scheduledDate: overrides.scheduledDate || "2026-12-10",
    category: "Social",
    deliverableKind: "graphic",
    purpose: "Release rollout asset",
    executionMode: "deterministic_render",
    deliveryNature: "visual_png_and_copy",
    provenanceLabel: "Studio Graphic",
    compositionFamilyId: "editorial_hero",
    primaryDimensions: { width: 1080, height: 1080, aspectRatio: "1:1", label: "1080×1080" },
    platformVariants: [
      {
        id: `${overrides.key}_ig_sq`,
        platform: "Instagram",
        format: "Square Post",
        aspectRatio: "1:1",
        width: 1080,
        height: 1080,
        notes: "Feed master",
      },
    ],
    headline: overrides.title,
    subline: "New Single",
    caption: `Caption for ${overrides.title}`,
    hashtags: ["#KeedoHub"],
    cta: "Listen Now",
    smartLinkUrl: "https://keedohub.com/r/test",
    visualPreviewUrl: "/uploads/covers/test.png",
    visualPreviewWidth: 1080,
    visualPreviewHeight: 1080,
    visualPreviewSha256: "abc123",
    exportFormats: ["png", "txt", "json"],
    qcPassed: true,
    qcChecks: [],
    approvalStatus: "approved",
    versionNumber: 1,
    artistStatus: overrides.artistStatus || "not_started",
    artistNote: overrides.artistNote,
    ...overrides,
  };
}

function makeTestR2Env() {
  process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER = "s3_compatible";
  process.env.OBJECT_STORAGE_ENDPOINT = "https://acct123.r2.cloudflarestorage.com";
  process.env.OBJECT_STORAGE_BUCKET = "keedohub-test-bucket";
  process.env.OBJECT_STORAGE_ACCESS_KEY_ID = "AKIA_TEST_KEY";
  process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = "SECRET_TEST_KEY_VALUE";
  process.env.OBJECT_STORAGE_REGION = "auto";
}

function clearTestR2Env() {
  delete process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER;
  delete process.env.OBJECT_STORAGE_ENDPOINT;
  delete process.env.OBJECT_STORAGE_BUCKET;
  delete process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
  delete process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;
  delete process.env.OBJECT_STORAGE_REGION;
  setObjectStorageFetchOverride(null);
}

async function generateRichSourcePng(size = 1024): Promise<Buffer> {
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 24, g: 30, b: 56, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

describe("PART A — Serverless Image Rendering (sharp + @resvg/resvg-js, zero ImageMagick)", () => {
  let tmpDir: string;
  const origEnv = { ...process.env };

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-render-test-"));
    process.env.KEEDOHUB_JSON_DB_PATH = path.join(tmpDir, "db.json");
    process.env.KEEDOHUB_JSON_DB_DIR = tmpDir;
    process.env.UPLOAD_DIR = path.join(tmpDir, "uploads");
    process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = path.join(tmpDir, "private_artwork");
    process.env.ADMIN_BOOTSTRAP_EMAIL = "admin-render@keedohub.test";
    process.env.ADMIN_BOOTSTRAP_PASSWORD = "AdminStrongPassword#2026!";
    process.env.ADMIN_BOOTSTRAP_NAME = "KeedoHub Admin";
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = "test-jwt-secret-render-suite";
    delete process.env.DATABASE_URL;
    resetActiveStore();
    resetServerlessAppCache();
    await db.reloadFromActiveStore();
  });

  afterEach(() => {
    clearTestR2Env();
    process.env = { ...origEnv };
    resetActiveStore();
    resetServerlessAppCache();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("bundles TTF fonts inside server/assets/fonts/ with zero reliance on system fonts", () => {
    const fonts = resolveBundledFontFiles();
    assert.ok(fonts.length >= 4, `Expected at least 4 bundled TTF fonts, got ${fonts.length}`);
    for (const f of fonts) {
      assert.ok(fs.existsSync(f), `Font file missing: ${f}`);
      assert.ok(f.endsWith(".ttf"), `Unexpected font format: ${f}`);
    }
  });

  it("renders 3000x3000 PNG and JPEG cover masters with typography & explicit badge via sharp_resvg", async () => {
    const srcBuf = await generateRichSourcePng(1024);

    const pngResult = await renderArtworkMasterExport({
      sourceBuffer: srcBuf,
      sourceMimeType: "image/png",
      format: "png",
      targetResolution: "3000x3000",
      cleanTextFree: false,
      typography: {
        enabled: true,
        cleanTextFree: false,
        artistName: "ZARIA ECHO",
        releaseTitle: "MIDNIGHT STATIC",
        subtitle: "DELUXE EDITION",
        explicitAdvisory: true,
        position: "bottom",
        alignment: "center",
        fontStyle: "editorial_bold",
        titleSizeScale: 1,
        artistSizeScale: 1,
        contrastMode: "scrim_dark",
        textColor: "#FFFFFF",
        accentColor: "#FF1E1E",
        uppercase: true,
      },
    });
    assert.equal(pngResult.exportedWidth, 3000);
    assert.equal(pngResult.exportedHeight, 3000);
    assert.equal(pngResult.rendererUsed, "sharp_resvg");
    assert.equal(pngResult.typographyComposited, true);
    assert.equal(pngResult.mimeType, "image/png");
    const pngInfo = inspectCoverImageBuffer(pngResult.buffer);
    assert.equal(pngInfo.ok, true);
    assert.equal(pngInfo.format, "PNG");
    assert.equal(pngInfo.width, 3000);
    assert.equal(pngInfo.height, 3000);

    const jpgResult = await renderArtworkMasterExport({
      sourceBuffer: srcBuf,
      sourceMimeType: "image/png",
      format: "jpeg",
      targetResolution: "3000x3000",
      cleanTextFree: false,
      typography: {
        enabled: true,
        cleanTextFree: false,
        artistName: "ZARIA ECHO",
        releaseTitle: "MIDNIGHT STATIC",
        explicitAdvisory: true,
        position: "split_top_bottom",
        alignment: "center",
        fontStyle: "classic_serif",
        titleSizeScale: 1,
        artistSizeScale: 1,
        contrastMode: "solid_strip",
        textColor: "#F4EFE6",
        accentColor: "#D97706",
        uppercase: true,
      },
    });
    assert.equal(jpgResult.exportedWidth, 3000);
    assert.equal(jpgResult.exportedHeight, 3000);
    assert.equal(jpgResult.rendererUsed, "sharp_resvg");
    assert.equal(jpgResult.typographyComposited, true);
    assert.equal(jpgResult.mimeType, "image/jpeg");
    const jpgInfo = inspectCoverImageBuffer(jpgResult.buffer);
    assert.equal(jpgInfo.ok, true);
    assert.equal(jpgInfo.format, "JPEG");
    assert.equal(jpgInfo.width, 3000);
    assert.equal(jpgInfo.height, 3000);
  });

  it("returns clear diagnostic error on corrupt source buffer instead of crashing with ENOENT", async () => {
    await assert.rejects(
      () =>
        renderArtworkMasterExport({
          sourceBuffer: Buffer.from("not-a-valid-image-payload"),
          sourceMimeType: "image/png",
          format: "png",
          targetResolution: "3000x3000",
          cleanTextFree: false,
          typography: {
            enabled: true,
            cleanTextFree: false,
            artistName: "BAD INPUT",
            releaseTitle: "SHOULD FAIL CLEANLY",
            subtitle: "",
            explicitAdvisory: false,
            position: "bottom",
            alignment: "center",
            fontStyle: "editorial_bold",
            titleSizeScale: 1,
            artistSizeScale: 1,
            contrastMode: "scrim_dark",
            textColor: "#FFFFFF",
            accentColor: "#FF1E1E",
            uppercase: true,
          },
        }),
      (err: any) => {
        assert.ok(err instanceof Error);
        assert.ok(!err.message.includes("ENOENT"), `Should not emit convert ENOENT: ${err.message}`);
        return true;
      }
    );
  });

  it("renders campaign artboard, content studio, promo pack poster, and marketing PNGs without ImageMagick", async () => {
    const srcBuf = await generateRichSourcePng(800);
    const coverPath = path.join(tmpDir, "cover.png");
    fs.writeFileSync(coverPath, srcBuf);

    // 1. Campaign artboard via stageArtboardBuilders
    const artboard = await renderCampaignArtboardAsync({
      deliverableKey: "out_now_hero_poster",
      stageLabel: "Release Day",
      offsetLabel: "DROP DAY",
      releaseTitle: "NIGHT SIGNAL",
      artistName: "KAIRO",
      headline: "OUT NOW",
      subline: "STREAM EVERYWHERE",
      releaseDate: "2026-12-20",
      genre: "Alt R&B",
      ctaText: "LISTEN NOW",
      coverPath,
      versionNumber: 1,
      w: 1080,
      h: 1080,
      displayFont: "Archivo Black",
      monoFont: "DejaVu Sans Mono",
      bodyFont: "DejaVu Sans",
      pal: {
        isLight: false,
        canvas: "#0B0C10",
        frame: "#11131A",
        card: "#151822",
        cardAlt: "#1B1F2C",
        border: "#27272A",
        borderSubtle: "#1F222C",
        grid: "#1F222C",
        tick: "#3F3F46",
        ink: "#FFFFFF",
        muted: "#A1A1AA",
        dim: "#71717A",
        accent: "#FF1E1E",
        accentInk: "#FFFFFF",
        vinylBg: "#111111",
        vinylRing: "#27272A",
        bar1: "#FF1E1E",
        bar2: "#F59E0B",
        bar3: "#FFFFFF",
        coverBorder: "#27272A",
        nodeIdle: "#3F3F46",
      },
    });
    assert.equal(artboard.rendererUsed, "sharp_resvg");
    const abInfo = inspectCoverImageBuffer(artboard.buffer);
    assert.equal(abInfo.ok, true);
    assert.equal(abInfo.format, "PNG");
    assert.equal(abInfo.width, 1080);
    assert.equal(abInfo.height, 1080);

    // 2. Artist Content Studio PNG
    const cs = await renderArtistContentStudioTemplatePng({
      templateKey: "cs_identity_bio_card",
      artistName: "KAIRO",
      genre: "Alt R&B",
      aspectRatio: "1:1",
      themeMode: "obsidian",
      dnaPalette: { primaryHex: "#1E293B", accentHex: "#FF1E1E", secondaryHex: "#0B0C10" },
      customFields: {
        headline: "NIGHT SIGNAL",
        subline: "Independent recording artist · Alt R&B",
        cta: "EXPLORE MY WORLD",
      },
      artistPhotoPath: coverPath,
    });
    const csInfo = inspectCoverImageBuffer(cs.buffer);
    assert.equal(csInfo.ok, true);
    assert.equal(csInfo.format, "PNG");

    // 3. Promo Pack Poster PNG
    const promoTpl = getPromoPackTemplateByKey("promo_05_out_now");
    assert.ok(promoTpl, "Expected promo_05_out_now template");
    const promo = await renderPromoPackPosterPngAsync({
      postTemplate: promoTpl,
      artistName: "KAIRO",
      releaseTitle: "NIGHT SIGNAL",
      releaseDate: "2026-12-20",
      genre: "Alt R&B",
      palette: {
        primaryHex: "#1E293B",
        secondaryHex: "#0B0C10",
        accentHex: "#FF1E1E",
        bgHex: "#0B0C10",
      },
      coverPath,
      promoDetails: {},
      smartLinkLabel: "keedohub.com/kairo",
    } as any);
    assert.equal(promo.rendererUsed, "sharp_resvg");
    const promoInfo = inspectCoverImageBuffer(promo.buffer);
    assert.equal(promoInfo.ok, true);
    assert.equal(promoInfo.format, "PNG");
    assert.equal(promoInfo.width, 1080);
    assert.equal(promoInfo.height, 1080);

    // 4. KH Marketing Studio PNG
    const mkt = await renderMarketingItemPng({
      item: {
        id: "mkt_test_1",
        title: "Build Your Release Rollout",
        headline: "STOP GUESSING YOUR DROP",
        supportingCopy: "KeedoHub plans every visual, caption, and step.",
        cta: "Start Free",
        suggestedDestination: "/for-artists",
        campaignId: "mkt_camp_launch_week",
        weekNumber: 0,
        dayLabel: "DAY 1",
        franchiseKey: "product_showcase",
      } as any,
      format: "instagram_square" as any,
    });
    const mktInfo = inspectCoverImageBuffer(mkt.buffer);
    assert.equal(mktInfo.ok, true);
    assert.equal(mktInfo.format, "PNG");
  });

  it("exports 3000x3000 artwork from private Cloudflare R2 when local disk is empty, and never charges credits on render failure", async () => {
    makeTestR2Env();
    const objects = new Map<string, { body: Buffer; contentType: string }>();
    setObjectStorageFetchOverride(async (url, init) => {
      const parsed = new URL(String(url));
      const parts = parsed.pathname.split("/").filter(Boolean);
      const key = decodeURIComponent(parts.slice(1).join("/"));
      const method = (init?.method || "GET").toUpperCase();
      if (method === "PUT") {
        const body = Buffer.isBuffer(init?.body)
          ? init!.body
          : Buffer.from((init?.body as any) || "");
        const headers = new Headers(init?.headers as any);
        objects.set(key, {
          body,
          contentType: headers.get("content-type") || "application/octet-stream",
        });
        return new Response("", { status: 200 });
      }
      if (method === "GET") {
        const item = objects.get(key);
        if (!item) return new Response("Not Found", { status: 404 });
        return new Response(new Uint8Array(item.body), {
          status: 200,
          headers: { "Content-Type": item.contentType },
        });
      }
      if (method === "HEAD") {
        return objects.has(key)
          ? new Response("", { status: 200 })
          : new Response("", { status: 404 });
      }
      if (method === "DELETE") {
        objects.delete(key);
        return new Response("", { status: 204 });
      }
      return new Response("", { status: 405 });
    });

    const app = createApiApp();
    const { server, baseUrl } = await startServer(app);
    try {
      const reg = await apiJson(baseUrl, "/api/auth/signup", {
        method: "POST",
        body: {
          fullName: "Render Artist",
          email: "render-artist@example.com",
          password: "StrongPassword123!",
        },
      });
      assert.equal(reg.status, 201, JSON.stringify(reg.json));
      const wsId = reg.json.workspaces?.[0]?.id || reg.json.activeWorkspace?.id;
      const adminLogin = await apiJson(baseUrl, "/api/auth/login", {
        method: "POST",
        body: {
          email: "admin-render@keedohub.test",
          password: "AdminStrongPassword#2026!",
        },
      });
      assert.equal(adminLogin.status, 200, JSON.stringify(adminLogin.json));
      const adminToken = adminLogin.json.token;

      // Upload valid source image ONLY to simulated private R2 (delete local copy immediately)
      const validPng = await generateRichSourcePng(1024);
      const storedValid = await storePrivateArtworkBufferDurable({
        workspaceId: wsId,
        projectId: "proj_valid_r2",
        kind: "rev",
        ext: ".png",
        buffer: validPng,
        contentType: "image/png",
      });
      assert.equal(storedValid.driver, "s3_compatible");
      const localValid = resolvePrivateArtworkPath(storedValid.storageKey);
      if (localValid && fs.existsSync(localValid)) fs.unlinkSync(localValid);
      assert.ok(storedValid.objectKey?.startsWith(PRIVATE_ARTWORK_R2_PREFIX));
      assert.ok(objects.has(storedValid.objectKey!));

      const now = new Date().toISOString();
      const validProj = db.createArtistArtworkProject({
        id: "proj_valid_r2",
        workspaceId: wsId,
        purpose: "cover_artwork",
        title: "R2 Master Cover",
        aspectRatio: "1:1",
        status: "ready",
        selectedRevisionId: "rev_valid_1",
        revisions: [
          {
            id: "rev_valid_1",
            storageKey: storedValid.storageKey,
            mimeType: "image/png",
            width: 1024,
            height: 1024,
            sizeBytes: validPng.length,
            sourceType: "ai_generated",
            createdAt: now,
          },
        ],
        references: [],
        exportHistory: [],
        typography: {
          enabled: true,
          cleanTextFree: false,
          artistName: "RENDER ARTIST",
          releaseTitle: "R2 MASTER COVER",
          subtitle: "",
          explicitAdvisory: false,
          position: "bottom",
          alignment: "center",
          fontStyle: "editorial_bold",
          titleSizeScale: 1,
          artistSizeScale: 1,
          textColor: "#FFFFFF",
          accentColor: "#FF1E1E",
          contrastMode: "scrim_dark",
          uppercase: true,
        },
        createdAt: now,
        updatedAt: now,
      } as any);

      // Export should read directly from R2 and render 3000x3000 PNG
      const exportRes = await apiReq(
        baseUrl,
        `/api/admin/artwork-studio/workspaces/${wsId}/projects/${validProj.id}/export`,
        {
          method: "POST",
          token: adminToken,
          body: {
            revisionId: "rev_valid_1",
            format: "png",
            targetResolution: "3000x3000",
            returnBinary: true,
            typography: {
              enabled: true,
              cleanTextFree: false,
              artistName: "RENDER ARTIST",
              releaseTitle: "R2 MASTER COVER",
            },
          },
        }
      );
      assert.equal(exportRes.status, 200);
      assert.equal(exportRes.headers.get("content-type"), "image/png");
      assert.equal(exportRes.headers.get("x-artwork-width"), "3000");
      assert.equal(exportRes.headers.get("x-artwork-height"), "3000");
      const exportedBuf = Buffer.from(await exportRes.arrayBuffer());
      const exportedInfo = inspectCoverImageBuffer(exportedBuf);
      assert.equal(exportedInfo.ok, true);
      assert.equal(exportedInfo.width, 3000);
      assert.equal(exportedInfo.height, 3000);

      // Check usage recorded 1 export after valid export
      const exportsBeforeFail = Number(
        db.getArtistArtworkUsageMetrics(wsId).exportsUsedThisCycle || 0
      );
      assert.ok(exportsBeforeFail >= 1, `Expected >=1 export recorded, got ${exportsBeforeFail}`);

      // Store corrupt payload in R2 and confirm render failure returns 500 ARTWORK_RENDER_FAILED with ZERO credit charged
      const corruptStored = await storePrivateArtworkBufferDurable({
        workspaceId: wsId,
        projectId: "proj_bad_r2",
        kind: "rev",
        ext: ".png",
        buffer: Buffer.from("corrupt-bytes-not-an-image"),
        contentType: "image/png",
      });
      const localCorrupt = resolvePrivateArtworkPath(corruptStored.storageKey);
      if (localCorrupt && fs.existsSync(localCorrupt)) fs.unlinkSync(localCorrupt);

      const badProj = db.createArtistArtworkProject({
        id: "proj_bad_r2",
        workspaceId: wsId,
        purpose: "cover_artwork",
        title: "Corrupt Cover",
        aspectRatio: "1:1",
        status: "ready",
        selectedRevisionId: "rev_bad_1",
        revisions: [
          {
            id: "rev_bad_1",
            storageKey: corruptStored.storageKey,
            mimeType: "image/png",
            width: 1024,
            height: 1024,
            sizeBytes: 26,
            sourceType: "ai_generated",
            createdAt: now,
          },
        ],
        references: [],
        exportHistory: [],
        typography: {
          enabled: false,
          cleanTextFree: true,
          artistName: "",
          releaseTitle: "",
          subtitle: "",
          explicitAdvisory: false,
          position: "bottom",
          alignment: "center",
          fontStyle: "editorial_bold",
          titleSizeScale: 1,
          artistSizeScale: 1,
          textColor: "#FFFFFF",
          accentColor: "#FF1E1E",
          contrastMode: "scrim_dark",
          uppercase: true,
        },
        createdAt: now,
        updatedAt: now,
      } as any);

      const failRes = await apiJson(
        baseUrl,
        `/api/admin/artwork-studio/workspaces/${wsId}/projects/${badProj.id}/export`,
        {
          method: "POST",
          token: adminToken,
          body: { revisionId: "rev_bad_1", format: "png", targetResolution: "3000x3000" },
        }
      );
      assert.equal(failRes.status, 500, JSON.stringify(failRes.json));
      assert.equal(failRes.json.code, "ARTWORK_RENDER_FAILED");

      const exportsAfterFail = Number(
        db.getArtistArtworkUsageMetrics(wsId).exportsUsedThisCycle || 0
      );
      assert.equal(
        exportsAfterFail,
        exportsBeforeFail,
        "Failed render must NOT charge an export credit"
      );
    } finally {
      await stopServer(server);
    }
  });
});

describe("PART B — Sequential Release-Kit Progression & Security Isolation", () => {
  let tmpDir: string;
  const origEnv = { ...process.env };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-seq-test-"));
    process.env.KEEDOHUB_JSON_DB_PATH = path.join(tmpDir, "db.json");
    process.env.KEEDOHUB_JSON_DB_DIR = tmpDir;
    process.env.UPLOAD_DIR = path.join(tmpDir, "uploads");
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = "test-jwt-secret-seq-suite";
    delete process.env.DATABASE_URL;
    resetActiveStore();
    resetServerlessAppCache();
  });

  afterEach(() => {
    process.env = { ...origEnv };
    resetActiveStore();
    resetServerlessAppCache();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("enforces deterministic ordering, safe legacy adoption, and legitimate correction in pure engine helper", () => {
    const deliverables = [
      makeDeliverable({ key: "out_now_hero_poster", title: "Out Now Hero", stage: "launch", scheduledDate: "2026-12-20" }),
      makeDeliverable({ key: "release_date_announcement", title: "Date Announcement", stage: "pre_release", scheduledDate: "2026-12-10" }),
      makeDeliverable({ key: "presave_smartlink_hero", title: "Pre-Save Hero", stage: "pre_release", scheduledDate: "2026-12-08" }),
    ];

    const initial = computeSequentialDeliverableProgression(deliverables);
    assert.equal(initial.summary.currentDeliverableKey, "presave_smartlink_hero");
    assert.equal(initial.byKey.get("presave_smartlink_hero")?.sequenceState, "unlocked");
    assert.equal(initial.byKey.get("release_date_announcement")?.sequenceState, "locked");
    assert.equal(initial.byKey.get("out_now_hero_poster")?.sequenceState, "locked");
    assert.equal(
      initial.byKey.get("release_date_announcement")?.prerequisiteDeliverableKey,
      "presave_smartlink_hero"
    );

    // Legacy adoption: if step 1 was already posted, step 2 unlocks cleanly without losing step 1
    deliverables[2].artistStatus = "posted";
    const adopted = computeSequentialDeliverableProgression(deliverables);
    assert.equal(adopted.byKey.get("presave_smartlink_hero")?.sequenceState, "posted");
    assert.equal(adopted.byKey.get("release_date_announcement")?.sequenceState, "unlocked");
    assert.equal(adopted.byKey.get("out_now_hero_poster")?.sequenceState, "locked");
    assert.equal(adopted.summary.postedCount, 1);
    assert.equal(adopted.summary.currentStepIndex, 2);

    // Correction: unmarking step 1 re-opens step 1 and locks unposted step 2 behind it
    deliverables[2].artistStatus = "in_progress";
    const corrected = computeSequentialDeliverableProgression(deliverables);
    assert.equal(corrected.byKey.get("presave_smartlink_hero")?.sequenceState, "unlocked");
    assert.equal(corrected.byKey.get("release_date_announcement")?.sequenceState, "locked");
  });

  it("enforces sequential unlocks server-side across progress, export, export-zip, reload persistence, correction, and cross-artist isolation", async () => {
    const app = createApiApp();
    const { server, baseUrl } = await startServer(app);
    try {
      const regA = await apiJson(baseUrl, "/api/auth/signup", {
        method: "POST",
        body: {
          fullName: "Artist Alpha",
          email: "alpha-seq@example.com",
          password: "StrongPassword123!",
        },
      });
      const regB = await apiJson(baseUrl, "/api/auth/signup", {
        method: "POST",
        body: {
          fullName: "Artist Beta",
          email: "beta-seq@example.com",
          password: "StrongPassword123!",
        },
      });
      assert.equal(regA.status, 201, JSON.stringify(regA.json));
      assert.equal(regB.status, 201, JSON.stringify(regB.json));

      const tokenA = regA.json.token;
      const wsA = regA.json.workspaces?.[0]?.id || regA.json.activeWorkspace?.id;
      const tokenB = regB.json.token;

      // Seed release directly for Artist A so we test all sequential unlock API routes cleanly
      const createdRel = db.createRelease(wsA, {
        title: "Sequential Single",
        artistName: "Artist Alpha",
        releaseType: "single",
        releaseDate: "2026-12-20",
        genre: "Afrobeats",
        status: "scheduled",
      } as any);
      const releaseId = createdRel.id;
      assert.ok(releaseId);

      // Seed an activated, delivered campaign package with 3 deliverables
      const pkg: any = {
        id: "cmp_seq_1",
        releaseId,
        workspaceId: wsA,
        releaseTitle: "Sequential Single",
        artistName: "Artist Alpha",
        releaseDate: "2026-12-20",
        templateLibraryVersion: "v10",
        status: "delivered",
        executionRunId: "run_seq_1",
        campaignSpanDays: 14,
        earliestScheduledDate: "2026-12-08",
        latestScheduledDate: "2026-12-20",
        coverAnchored: false,
        dnaCompletenessScore: 80,
        missingDnaFields: [],
        honestReadinessNotes: [],
        contextBrief: {
          summary: "Test rollout",
          sonicDirection: "Warm percussion",
          visualPalette: ["#0B0C10", "#1E293B", "#FF1E1E"],
          compositionDirection: "Editorial bold",
          memorySignalsUsed: [],
        },
        stageBreakdown: [],
        deliverables: [
          makeDeliverable({ key: "presave_smartlink_hero", title: "Step 1: Pre-Save Hero", stage: "pre_release", scheduledDate: "2026-12-08" }),
          makeDeliverable({ key: "release_date_announcement", title: "Step 2: Date Announcement", stage: "pre_release", scheduledDate: "2026-12-12" }),
          makeDeliverable({ key: "out_now_hero_poster", title: "Step 3: Out Now Hero", stage: "launch", scheduledDate: "2026-12-20" }),
        ],
        qcSummary: {
          totalDeliverables: 3,
          qcPassedCount: 3,
          approvedCount: 3,
          pendingApprovalCount: 0,
          adjustmentRequestedCount: 0,
        },
        aiProvenance: {
          aiConfigured: false,
          aiUsed: false,
          fallbackUsed: true,
          summary: "Deterministic test seed",
        },
        requestedAt: new Date().toISOString(),
        deliveredAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.setReleaseCampaignPackage(releaseId, wsA, pkg);
      // Mark release activation active (separate gate from sequential progression)
      db.updateRelease(releaseId, wsA, {
        campaignActivation: {
          status: "active",
          packageKey: "single_launch",
          amountCents: 1900,
          currency: "USD",
          activatedAt: new Date().toISOString(),
        },
      } as any);
      await db.flushPersistence();

      // 1. Initial fetch: step 1 unlocked, steps 2 & 3 locked
      const kit1 = await apiJson(baseUrl, `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit`, {
        token: tokenA,
      });
      assert.equal(kit1.status, 200);
      assert.equal(kit1.json.campaignPackage.sequentialProgress.currentStepIndex, 1);
      const d1 = kit1.json.campaignPackage.deliverables.find((d: any) => d.key === "presave_smartlink_hero");
      const d2 = kit1.json.campaignPackage.deliverables.find((d: any) => d.key === "release_date_announcement");
      const d3 = kit1.json.campaignPackage.deliverables.find((d: any) => d.key === "out_now_hero_poster");
      assert.equal(d1.sequenceState, "unlocked");
      assert.equal(d2.sequenceState, "locked");
      assert.equal(d3.sequenceState, "locked");

      // 2. Downloading/viewing step 1 does NOT unlock step 2
      const dl1 = await apiReq(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/presave_smartlink_hero/export?format=txt`,
        { token: tokenA }
      );
      assert.equal(dl1.status, 200);

      const kitAfterView = await apiJson(baseUrl, `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit`, {
        token: tokenA,
      });
      assert.equal(
        kitAfterView.json.campaignPackage.deliverables.find((d: any) => d.key === "release_date_announcement").sequenceState,
        "locked"
      );

      // 3. Bypass attempt: marking step 2 or 3 posted out of order -> 409 SEQUENTIAL_UNLOCK_LOCKED
      const skipRes = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/release_date_announcement/progress`,
        { method: "POST", token: tokenA, body: { artistStatus: "posted" } }
      );
      assert.equal(skipRes.status, 409);
      assert.equal(skipRes.json.code, "SEQUENTIAL_UNLOCK_LOCKED");
      assert.equal(skipRes.json.prerequisiteDeliverableKey, "presave_smartlink_hero");

      // 4. Bypass attempt: exporting locked step 2 -> 409 SEQUENTIAL_UNLOCK_LOCKED
      const lockedExport = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/release_date_announcement/export?format=txt`,
        { token: tokenA }
      );
      assert.equal(lockedExport.status, 409);
      assert.equal(lockedExport.json.code, "SEQUENTIAL_UNLOCK_LOCKED");

      // 5. Bypass attempt: ZIP export for locked future stage ("launch") -> 409 SEQUENTIAL_UNLOCK_LOCKED
      const lockedZip = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/export-zip?stage=launch`,
        { token: tokenA }
      );
      assert.equal(lockedZip.status, 409);
      assert.equal(lockedZip.json.code, "SEQUENTIAL_UNLOCK_LOCKED");

      // 6. Cross-artist isolation: Artist B cannot mutate or view Artist A's campaign kit
      const crossPost = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/presave_smartlink_hero/progress`,
        { method: "POST", token: tokenB, body: { artistStatus: "posted" } }
      );
      assert.ok([403, 404].includes(crossPost.status), `Expected 403/404, got ${crossPost.status}`);

      // 7. Marking step 1 posted persists & unlocks step 2 while step 3 stays locked
      const post1 = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/presave_smartlink_hero/progress`,
        { method: "POST", token: tokenA, body: { artistStatus: "posted", artistNote: "Posted on IG" } }
      );
      assert.equal(post1.status, 200);
      assert.equal(post1.json.campaignPackage.sequentialProgress.postedCount, 1);
      assert.equal(post1.json.campaignPackage.sequentialProgress.currentDeliverableKey, "release_date_announcement");
      assert.equal(
        post1.json.campaignPackage.deliverables.find((d: any) => d.key === "out_now_hero_poster").sequenceState,
        "locked"
      );
      assert.equal(post1.json.campaignPackage.sequentialProgress.dailyCapReached, true);
      assert.equal(post1.json.campaignPackage.sequentialProgress.postedTodayCount, 1);
      assert.ok(post1.json.campaignPackage.sequentialProgress.nextPostEligibleDate);

      // 7b. Daily pace cap: marking step 2 posted on the same day -> 409 DAILY_POST_LIMIT_REACHED
      const sameDayStep2 = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/release_date_announcement/progress`,
        { method: "POST", token: tokenA, body: { artistStatus: "posted" } }
      );
      assert.equal(sameDayStep2.status, 409);
      assert.equal(sameDayStep2.json.code, "DAILY_POST_LIMIT_REACHED");
      assert.ok(sameDayStep2.json.nextPostEligibleDate);

      // 7c. Ready-to-Prep step 2 blocks clean PNG downloads (409 DAILY_POST_LIMIT_REACHED)
      // while serving watermarked preview=1 PNG and watermark-signed preview URLs.
      const prepCleanExport = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/release_date_announcement/export?format=png`,
        { token: tokenA }
      );
      assert.equal(prepCleanExport.status, 409);
      assert.equal(prepCleanExport.json.code, "DAILY_POST_LIMIT_REACHED");

      const prepPreviewPng = await fetch(
        `${baseUrl}/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/release_date_announcement/export?format=png&preview=1`,
        { headers: { Authorization: `Bearer ${tokenA}` } }
      );
      assert.equal(prepPreviewPng.status, 200);
      assert.equal(prepPreviewPng.headers.get("content-type"), "image/png");
      assert.equal(prepPreviewPng.headers.get("cache-control"), "private, no-store");
      const prepPreviewBuf = Buffer.from(await prepPreviewPng.arrayBuffer());
      assert.equal(prepPreviewBuf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

      // 8. Reload persistence: reset store cache and re-read from disk
      resetActiveStore();
      const reloaded = await apiJson(baseUrl, `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit`, {
        token: tokenA,
      });
      assert.equal(reloaded.status, 200);
      assert.equal(
        reloaded.json.campaignPackage.deliverables.find((d: any) => d.key === "presave_smartlink_hero").sequenceState,
        "posted"
      );
      assert.equal(
        reloaded.json.campaignPackage.deliverables.find((d: any) => d.key === "presave_smartlink_hero").artistNote,
        "Posted on IG"
      );
      const reloadedStep2 = reloaded.json.campaignPackage.deliverables.find(
        (d: any) => d.key === "release_date_announcement"
      );
      assert.equal(reloadedStep2.sequenceState, "unlocked");
      assert.equal(reloadedStep2.dailyPaceLocked, true);
      assert.equal(reloadedStep2.canMarkPostedToday, false);
      assert.ok(!String(reloadedStep2.visualPreviewUrl || "").includes("wm=1"));
      const cardAssetRes = await fetch(`${baseUrl}${reloadedStep2.visualPreviewUrl}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(cardAssetRes.status, 200);
      const cardAssetBuf = Buffer.from(await cardAssetRes.arrayBuffer());
      assert.notDeepEqual(prepPreviewBuf, cardAssetBuf);
      assert.equal(
        reloaded.json.campaignPackage.deliverables.find((d: any) => d.key === "out_now_hero_poster").sequenceState,
        "locked"
      );

      // 9. Legitimate correction: revert step 1 to in_progress — note preserved, step 1 unlocked, step 2 re-locked, daily cap cleared
      const undo1 = await apiJson(
        baseUrl,
        `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit/presave_smartlink_hero/progress`,
        { method: "POST", token: tokenA, body: { artistStatus: "in_progress" } }
      );
      assert.equal(undo1.status, 200);
      const reverted1 = undo1.json.campaignPackage.deliverables.find((d: any) => d.key === "presave_smartlink_hero");
      const relocked2 = undo1.json.campaignPackage.deliverables.find((d: any) => d.key === "release_date_announcement");
      assert.equal(reverted1.sequenceState, "unlocked");
      assert.equal(reverted1.artistNote, "Posted on IG");
      assert.equal(relocked2.sequenceState, "locked");
      assert.equal(undo1.json.campaignPackage.sequentialProgress.dailyCapReached, false);
      assert.equal(undo1.json.campaignPackage.sequentialProgress.postedTodayCount, 0);

      // 10. Cover Art Brain catalog continuity check
      const catalog = await apiJson(baseUrl, `/api/ai/intelligence/catalog`, { token: tokenA });
      assert.equal(catalog.status, 200);
      assert.ok(Array.isArray(catalog.json.products) || Array.isArray(catalog.json.items) || catalog.json.success);

      // 11. Activation gate stays separate from sequential progression in production mode
      process.env.NODE_ENV = "production";
      db.updateRelease(releaseId, wsA, { campaignActivation: null } as any);
      const prodKit = await apiJson(baseUrl, `/api/workspaces/${wsA}/releases/${releaseId}/campaign-kit`, {
        token: tokenA,
      });
      assert.equal(prodKit.status, 200);
      assert.equal(prodKit.json.isActivated, false);
      assert.equal(prodKit.json.campaignPackage.locked, true);
    } finally {
      await stopServer(server);
    }
  });
});
