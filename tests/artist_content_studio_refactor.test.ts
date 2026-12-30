import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  ARTIST_CONTENT_STUDIO_COLLECTIONS,
  ARTIST_CONTENT_STUDIO_TEMPLATES,
} from "../server/domain/artistContentStudio";
import { PROMO_PACK_TEMPLATES } from "../server/domain/campaignTemplates";
import { runDomainMigrations } from "../server/db/migrations";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-acs-refactor-"));
const tempDbPath = path.join(tempDir, "acs_db.json");
fs.mkdirSync(tempDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "acs_refactor_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-acs@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "AcsAdminPassword!99";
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
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let json: any = null;
  try {
    json = JSON.parse(buf.toString("utf8"));
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, buf, json };
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

describe("ARTIST CONTENT STUDIO ARCHITECTURAL REFACTOR", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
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
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("1. Exposes 7 canonical collections and migrates all 10 promo pack templates plus 6 editorial compositions", () => {
    assert.equal(ARTIST_CONTENT_STUDIO_COLLECTIONS.length, 7);
    const colIds = ARTIST_CONTENT_STUDIO_COLLECTIONS.map((c) => c.id);
    for (const expected of [
      "artist_identity",
      "editorial_statements",
      "music_listening_culture",
      "behind_the_music",
      "fan_engagement",
      "artist_announcements",
      "community_culture",
    ]) {
      assert.ok(colIds.includes(expected as any), `Missing collection ${expected}`);
    }

    assert.equal(ARTIST_CONTENT_STUDIO_TEMPLATES.length, 16);
    const templateKeys = new Set(ARTIST_CONTENT_STUDIO_TEMPLATES.map((t) => t.key));
    for (const legacy of PROMO_PACK_TEMPLATES) {
      assert.ok(templateKeys.has(legacy.key), `Migrated promo template missing: ${legacy.key}`);
    }
    for (const editorialKey of [
      "cs_identity_bio_card",
      "cs_editorial_manifesto",
      "cs_editorial_pullquote",
      "cs_btm_studio_diary",
      "cs_btm_track_anatomy",
      "cs_fan_broadcast_prompt",
    ]) {
      assert.ok(templateKeys.has(editorialKey), `Missing editorial template: ${editorialKey}`);
    }
  });

  it("2. Runs migration v33 idempotently without removing historical release data", () => {
    const data: any = (db as any).data;
    const r1 = runDomainMigrations(data);
    assert.ok(r1.version >= 33, `Expected migration version >= 33, got ${r1.version}`);
    assert.equal(data.platform_settings?.artistContentStudioMigrated_v33, true);
    const r2 = runDomainMigrations(data);
    assert.equal(r2.version, r1.version);
  });

  it("3. Removes PromotionDeliverablesView and generic 10-Post Promo Pack UI from ReleaseCampaignKitPanel", () => {
    assert.equal(
      fs.existsSync(path.resolve(process.cwd(), "src/components/workspace/PromotionDeliverablesView.tsx")),
      false,
      "PromotionDeliverablesView.tsx must be deleted"
    );
    assert.equal(
      fs.existsSync(path.resolve(process.cwd(), "src/components/workspace/ArtistContentStudioView.tsx")),
      true,
      "ArtistContentStudioView.tsx must exist"
    );

    const releaseKitSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/workspace/ReleaseCampaignKitPanel.tsx"),
      "utf8"
    );
    // Release-owned 10-Post Promo Pack lives strictly inside ReleaseCampaignKitPanel under pkg.promoPack
    assert.ok(releaseKitSrc.includes("pkg.promoPack"));
    assert.ok(releaseKitSrc.includes('activeSuite === "promo_pack"'));
    assert.equal(releaseKitSrc.includes("10-Post Artist Promo Suite"), false);
    assert.equal(releaseKitSrc.includes("viewMode === \"promo_pack\""), false);
    assert.equal(releaseKitSrc.includes("previewPromoPost"), false);
    // Release-specific rollout must remain intact
    assert.ok(releaseKitSrc.includes("Release Campaign Kit"));
    assert.ok(releaseKitSrc.includes("Pre-Release"));
    assert.ok(releaseKitSrc.includes("Release Day"));
    assert.ok(releaseKitSrc.includes("Post-Release"));
  });

  it("4. Enforces Admin approval & Pro tier entitlements while supporting direct save, render & delete with strict content_studio ownership", async () => {
    const signup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "acs-artist@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Kora Pulse",
        identityType: "artist",
        workspaceName: "Kora Pulse Studio",
      },
    });
    assert.equal(signup.status, 201);
    const token = signup.json.token as string;
    const wsId = signup.json.workspaces[0].id as string;

    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token as string;

    // Overview works immediately for previews; exports locked before Admin approval
    const ovLocked = await apiFetch(`/api/workspaces/${wsId}/content-studio`, { token });
    assert.equal(ovLocked.status, 200);
    assert.equal(ovLocked.json.collections.length, 7);
    assert.equal(ovLocked.json.templates.length, 16);
    assert.equal(ovLocked.json.studioAccess.studioApproved, false);

    // Full download blocked before Admin approval (403)
    const dlBlocked = await apiFetch(
      `/api/workspaces/${wsId}/content-studio/templates/cs_identity_bio_card/render`,
      {
        method: "POST",
        token,
        body: { aspectRatio: "1:1", themeMode: "dna", preview: false },
      }
    );
    assert.equal(dlBlocked.status, 403);
    assert.equal(dlBlocked.json.code, "CONTENT_STUDIO_APPROVAL_REQUIRED");

    // Admin approves Artist Content Studio via canonical alias route
    const approve = await apiFetch(
      `/api/admin/artwork-studio/workspaces/${wsId}/content-studio-access`,
      {
        method: "PUT",
        token: adminToken,
        body: { engineApproved: true },
      }
    );
    assert.equal(approve.status, 200);
    assert.equal(approve.json.contentStudioAccess.engineApproved, true);

    // Free template download now succeeds directly with PNG bytes (no studio request needed!)
    const dlFree = await apiFetch(
      `/api/workspaces/${wsId}/content-studio/templates/cs_identity_bio_card/render`,
      {
        method: "POST",
        token,
        body: { aspectRatio: "4:5", themeMode: "obsidian", preview: false },
      }
    );
    assert.equal(dlFree.status, 200);
    assert.equal(dlFree.headers.get("content-type"), "image/png");
    assert.ok(dlFree.buf.length > 5000);

    // Save customized creation -> strict ownership: content_studio, never releaseId
    const savedRes = await apiFetch(
      `/api/workspaces/${wsId}/content-studio/templates/cs_identity_bio_card/save`,
      {
        method: "POST",
        token,
        body: {
          title: "Kora Pulse Intro Card",
          aspectRatio: "4:5",
          themeMode: "obsidian",
          customFields: { headline: "Late-night rhythm." },
        },
      }
    );
    assert.equal(savedRes.status, 201);
    assert.equal(savedRes.json.item.ownership, "content_studio");
    assert.equal(savedRes.json.item.releaseId, undefined);
    const savedId = savedRes.json.item.id as string;

    // Delete saved item works cleanly
    const delRes = await apiFetch(`/api/workspaces/${wsId}/content-studio/saved/${savedId}`, {
      method: "DELETE",
      token,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.success, true);

    // Pro-only template still blocked on free plan (403 MEMBERSHIP_UPGRADE_REQUIRED)
    const proTpl = ARTIST_CONTENT_STUDIO_TEMPLATES.find((t) => t.tierAccess === "pro");
    assert.ok(proTpl, "Expected at least one Pro-gated template");
    const dlProBlocked = await apiFetch(
      `/api/workspaces/${wsId}/content-studio/templates/${proTpl!.key}/render`,
      {
        method: "POST",
        token,
        body: { aspectRatio: "1:1", themeMode: "dna", preview: false },
      }
    );
    assert.equal(dlProBlocked.status, 403);
    assert.equal(dlProBlocked.json.code, "MEMBERSHIP_UPGRADE_REQUIRED");
  });
});
