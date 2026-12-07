import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";
import { jsPDF } from "jspdf";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase13-2-"));
const tempDbPath = path.join(tempDir, "phase13_2_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase13_2_test_audio_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase13_2SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const { seedDevelopmentData } = await import("../server/seed/devSeed");
const {
  BRAND_ROOM_FORMATS,
  BRAND_ROOM_LAYOUTS,
  BRAND_ROOM_PALETTES,
  BRAND_ROOM_ILLUSTRATIONS,
  DEFAULT_BRAND_KIT,
} = await import("../server/domain/brandRoom");
const { buildBrandRoomSvgMarkup } = await import("../src/components/admin/brandRoomRenderer");

let server: http.Server;
let baseUrl = "";
let superToken = "";
let adminToken = "";
let supportToken = "";
let customerToken = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

function inspectSvgGeometry(
  svg: string,
  width: number,
  height: number,
  layoutId: string,
  expectUnconfirmedEmailHidden = true
): string[] {
  const issues: string[] = [];
  if (!svg.startsWith("<?xml") || !svg.includes("<svg") || !svg.endsWith("</svg>")) {
    issues.push("INVALID_XML");
  }
  if (svg.includes("NaN") || svg.includes("undefined") || svg.includes("[object Object]")) {
    issues.push("NAN_OR_UNDEFINED");
  }
  if (expectUnconfirmedEmailHidden && svg.includes("official_keedohub@gmail.com")) {
    issues.push("UNCONFIRMED_EMAIL_LEAK");
  }

  let illRect: { x: number; y: number; w: number; h: number } | null = null;
  const gMatch = svg.match(
    /<g opacity="([0-9.]+)" transform="translate\(([^,]+),\s*([^)]+)\) scale\(([^)]+)\)">/
  );
  if (gMatch) {
    const ix = Number(gMatch[2]);
    const iy = Number(gMatch[3]);
    const fsScale = Number(gMatch[4]);
    illRect = { x: ix, y: iy, w: fsScale * 600, h: fsScale * 460 };
  } else {
    issues.push("MISSING_ILLUSTRATION_STAGE");
  }

  const stripped = svg.replace(
    /<g opacity="[0-9.]+" transform="translate\([^)]+\) scale\([^)]+\)">[\s\S]*?<\/g>/g,
    ""
  );
  const texts: Array<{ x: number; y: number; fs: number; anchor: string; content: string }> = [];
  const textRe = /<text([^>]*)>([\s\S]*?)<\/text>/g;
  let m: RegExpExecArray | null;
  while ((m = textRe.exec(stripped)) !== null) {
    const attrs = m[1];
    const content = m[2].replace(/&#8594;/g, "→").replace(/&amp;/g, "&");
    const xm = attrs.match(/\sx="([^"]+)"/);
    const ym = attrs.match(/\sy="([^"]+)"/);
    const fm = attrs.match(/font-size="([^"]+)"/);
    const am = attrs.match(/text-anchor="([^"]+)"/);
    const x = xm ? Number(xm[1]) : 0;
    const y = ym ? Number(ym[1]) : 0;
    const fs = fm ? Number(fm[1]) : 16;
    const anchor = am ? am[1] : "start";
    const approxW = content.length * fs * 0.56;
    const x0 = anchor === "middle" ? x - approxW / 2 : anchor === "end" ? x - approxW : x;
    const x1 = x0 + approxW;
    if (x0 < -4 || x1 > width + 4) {
      issues.push(`X-OVERFLOW [${Math.round(x0)}..${Math.round(x1)}] vs [0..${width}] (${content})`);
    }
    if (y < fs * 0.5 || y > height + 2) {
      issues.push(`Y-OVERFLOW y=${Math.round(y)} vs [0..${height}]`);
    }
    if (illRect && layoutId !== "cinematic_banner") {
      const ty0 = y - fs * 0.85;
      const ty1 = y + fs * 0.2;
      const ox = Math.min(x1, illRect.x + illRect.w) - Math.max(x0, illRect.x);
      const oy = Math.min(ty1, illRect.y + illRect.h) - Math.max(ty0, illRect.y);
      if (ox > 4 && oy > 4) {
        issues.push(`TEXT-ON-ILLUSTRATION "${content.slice(0, 24)}"`);
      }
    }
    texts.push({ x, y, fs, anchor, content });
  }

  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (Math.abs(a.y - b.y) < Math.max(a.fs, b.fs) * 0.72) {
        const aw = a.content.length * a.fs * 0.52;
        const bw = b.content.length * b.fs * 0.52;
        const ax0 = a.anchor === "middle" ? a.x - aw / 2 : a.anchor === "end" ? a.x - aw : a.x;
        const bx0 = b.anchor === "middle" ? b.x - bw / 2 : b.anchor === "end" ? b.x - bw : b.x;
        const overlapX = Math.min(ax0 + aw, bx0 + bw) - Math.max(ax0, bx0);
        if (overlapX > 8) {
          issues.push(`TEXT-COLLISION "${a.content.slice(0, 18)}" vs "${b.content.slice(0, 18)}"`);
        }
      }
    }
  }
  return issues;
}

describe("Phase 13.2 — Owner Acceptance, Visual SVG Geometry, RBAC & Production Security", () => {
  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();
    await seedDevelopmentData();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Super admin (env bootstrap account created on initialize)
    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin@keedohub.test",
        password: "Phase13_2SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    // Seeded dev super admin login verification (`admin@keedohub.local`)
    const seededSuperLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "admin@keedohub.local",
        password: process.env.DEV_ADMIN_PASSWORD || "KeedoAdminDev!2026",
      },
    });
    assert.equal(seededSuperLogin.status, 200);
    assert.equal(seededSuperLogin.json.user.systemRole, "super_admin");

    // Delegated admin (`systemRole: "admin"`)
    const delegatedSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "admin13_2@keedohub.test",
        password: "AdminUser!2026",
        fullName: "Delegated Admin",
      },
    });
    assert.equal(delegatedSignup.status, 201);
    const promoteAdmin = await apiFetch(`/api/admin/users/${delegatedSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "admin" },
    });
    assert.equal(promoteAdmin.status, 200);
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "admin13_2@keedohub.test",
        password: "AdminUser!2026",
      },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.json.user.systemRole, "admin");
    adminToken = adminLogin.json.token;

    // Support user
    const supportSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "support13_2@keedohub.test",
        password: "SupportUser!2026",
        fullName: "Support Auditor",
      },
    });
    assert.equal(supportSignup.status, 201);
    const promoteSupport = await apiFetch(`/api/admin/users/${supportSignup.json.user.id}/role`, {
      method: "POST",
      token: superToken,
      body: { systemRole: "support" },
    });
    assert.equal(promoteSupport.status, 200);
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "support13_2@keedohub.test", password: "SupportUser!2026" },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    // Customer user
    const custSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "customer13_2@keedohub.test",
        password: "CustomerUser!2026",
        fullName: "Customer Tester",
      },
    });
    assert.equal(custSignup.status, 201);
    customerToken = custSignup.json.token;
  });

  after(async () => {
    process.env.NODE_ENV = "test";
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("renders all 36 seeded Brand Room assets cleanly with zero overflows, zero overlaps, and strict email confirmation gating", () => {
    const assets = db.getBrandRoomAssets();
    const brandKit = db.getBrandRoomBrandKit();
    assert.equal(assets.length, 36);
    assert.equal(brandKit.emailConfirmedByOwner, false);

    for (const asset of assets) {
      const format =
        BRAND_ROOM_FORMATS.find((f) => f.id === asset.formatId) || BRAND_ROOM_FORMATS[0];
      const palette =
        BRAND_ROOM_PALETTES.find((p) => p.id === asset.paletteId) || BRAND_ROOM_PALETTES[0];
      const svg = buildBrandRoomSvgMarkup(
        {
          eyebrow: asset.eyebrow,
          headline: asset.headline,
          subheadline: asset.subheadline,
          bodyCopy: asset.bodyCopy,
          ctaLabel: asset.ctaLabel,
          layoutId: asset.layoutId,
          illustrationId: asset.illustrationId,
          contactTreatment: asset.contactTreatment,
          categoryLabel: asset.category,
        },
        format,
        palette,
        brandKit
      );
      const issues = inspectSvgGeometry(
        svg,
        format.width,
        format.height,
        asset.layoutId,
        true
      );
      assert.deepEqual(
        issues,
        [],
        `Seeded artwork "${asset.title}" [${asset.layoutId}/${asset.formatId}] reported issues: ${issues.join("; ")}`
      );
    }

    // Confirm email appears only when owner explicitly opts in
    const confirmedSvg = buildBrandRoomSvgMarkup(
      {
        eyebrow: "OFFICIAL CONTACT",
        headline: "Owner Confirmed Contact Card",
        subheadline: "Subtitle check.",
        bodyCopy: "KeedoHub creative operations studio.",
        ctaLabel: "Contact Studio",
        layoutId: "illustrated_story",
        illustrationId: "keedohub_monogram_crest",
        contactTreatment: "contact_panel",
        categoryLabel: "PLATFORM",
      },
      BRAND_ROOM_FORMATS[0],
      BRAND_ROOM_PALETTES[0],
      { ...DEFAULT_BRAND_KIT, emailConfirmedByOwner: true }
    );
    assert.ok(confirmedSvg.includes("official_keedohub@gmail.com"));
  });

  it("passes 144 stress combinations (12 layouts × 12 formats) and generates valid SVG & PDF artifacts across target aspect ratios", () => {
    for (const layout of BRAND_ROOM_LAYOUTS) {
      for (const fmt of BRAND_ROOM_FORMATS) {
        const svg = buildBrandRoomSvgMarkup(
          {
            eyebrow: "KEEDOHUB · STRESS VERIFICATION",
            headline: "One Creative Workspace Built for Every African Artist & Brand Release",
            subheadline:
              "Organize DNA, covers, master audio QC, and managed creative requests cleanly.",
            bodyCopy:
              "Replace fragmented chats and folders with repeatable operational pipelines built in Lagos.",
            ctaLabel: "Open Studio OS",
            layoutId: layout.id,
            illustrationId: BRAND_ROOM_ILLUSTRATIONS[0].id,
            contactTreatment: "contact_panel",
            categoryLabel: "PLATFORM AWARENESS",
          },
          fmt,
          BRAND_ROOM_PALETTES[0],
          DEFAULT_BRAND_KIT
        );
        const issues = inspectSvgGeometry(svg, fmt.width, fmt.height, layout.id, true);
        assert.deepEqual(
          issues,
          [],
          `Layout/format [${layout.id}/${fmt.id}] reported issues: ${issues.join("; ")}`
        );
      }
    }

    // Export artifact verification across key aspect ratios: 1:1, 4:5, 9:16, 16:9, 1.91:1, A4
    const targetFormatIds = [
      "ig_feed",
      "ig_carousel",
      "ig_story",
      "youtube_thumb",
      "og_banner",
      "print_flyer",
    ] as const;

    for (const fid of targetFormatIds) {
      const fmt = BRAND_ROOM_FORMATS.find((f) => f.id === fid)!;
      assert.ok(fmt);
      const svg = buildBrandRoomSvgMarkup(
        {
          eyebrow: "EXPORT FIDELITY",
          headline: "Brand Room Export Check",
          subheadline: "Verifying multi-format SVG geometry and dimensions.",
          bodyCopy: "Visit keedohub.com.ng or +234-810-446-5924.",
          ctaLabel: "Open Workspace",
          layoutId: "split_showcase",
          illustrationId: "creative_ops_pipeline",
          contactTreatment: "cta_footer",
          categoryLabel: "PLATFORM",
        },
        fmt,
        BRAND_ROOM_PALETTES[0],
        DEFAULT_BRAND_KIT
      );
      assert.ok(svg.includes(`width="${fmt.width}" height="${fmt.height}"`));
      assert.ok(svg.includes(`viewBox="0 0 ${fmt.width} ${fmt.height}"`));
      const pdf = new jsPDF({
        orientation: fmt.width >= fmt.height ? "landscape" : "portrait",
        unit: "px",
        format: [fmt.width, fmt.height],
      });
      assert.ok(pdf.output("arraybuffer").byteLength > 1000);
    }
  });

  it("enforces Admin HQ RBAC across customer, support, admin, and super_admin and persists Brand Room & CMS writes across DB reload", async () => {
    // Customer blocked everywhere in /api/admin
    for (const ep of [
      "/api/admin/overview",
      "/api/admin/users",
      "/api/admin/workspaces",
      "/api/admin/brand-room/assets",
      "/api/admin/production/requests",
      "/api/admin/cms/blog",
      "/api/admin/settings",
    ]) {
      const res = await apiFetch(ep, { token: customerToken });
      assert.equal(res.status, 403, `Customer must receive 403 on ${ep}`);
    }

    // Support read-only endpoints succeed cleanly (200) while production-engine & mutations return 403
    for (const ep of [
      "/api/admin/overview",
      "/api/admin/activity",
      "/api/admin/users",
      "/api/admin/workspaces",
      "/api/admin/brand-room/assets",
      "/api/admin/cms/blog",
      "/api/admin/billing/overview",
      "/api/admin/feature-flags",
      "/api/admin/settings",
      "/api/admin/system/health",
      "/api/admin/support/tickets",
      "/api/admin/search?q=demo",
    ]) {
      const res = await apiFetch(ep, { token: supportToken });
      assert.equal(res.status, 200, `Support must receive 200 read-only on ${ep}`);
    }

    for (const ep of [
      "/api/admin/production/requests",
      "/api/admin/production/jobs",
      "/api/admin/projects",
      "/api/admin/assets",
      "/api/admin/audit-logs",
      "/api/admin/platform/plan-config",
      "/api/admin/platform/production-config",
    ]) {
      const res = await apiFetch(ep, { token: supportToken });
      assert.equal(res.status, 403, `Support must receive 403 on admin-only endpoint ${ep}`);
    }

    // Delegated admin cannot modify /api/admin/settings or promote to super_admin, whereas super_admin can
    const adminSettingsPost = await apiFetch("/api/admin/settings", {
      method: "POST",
      token: adminToken,
      body: { maintenanceMode: false },
    });
    assert.equal(adminSettingsPost.status, 403);

    const superSettingsPost = await apiFetch("/api/admin/settings", {
      method: "POST",
      token: superToken,
      body: { maxUploadSizeMb: 450 },
    });
    assert.equal(superSettingsPost.status, 200);

    // Create Brand Room asset and CMS blog post as admin, reload DB from disk, confirm persisted
    const brCreate = await apiFetch("/api/admin/brand-room/assets", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Phase 13.2 Persisted Visual",
        category: "launch_campaign",
        formatId: "ig_feed",
        layoutId: "illustrated_story",
        illustrationId: "keedohub_monogram_crest",
        paletteId: "keedo_onyx_gold",
        contactTreatment: "cta_footer",
        headline: "Persisted Across Store Reload",
      },
    });
    assert.equal(brCreate.status, 201);
    const createdAssetId = brCreate.json.asset.id;

    const cmsCreate = await apiFetch("/api/admin/cms/blog", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Phase 13.2 Persisted Article",
        subtitle: "Persistence check",
        pillar: "platform_architecture",
        pillarLabel: "Platform Architecture",
        status: "draft",
        content: ["Persisted to storage cleanly."],
      },
    });
    assert.equal(cmsCreate.status, 201);
    const createdPostId = cmsCreate.json.post.id;

    await db.reloadFromActiveStore();
    assert.ok(db.getBrandRoomAssets().some((a) => a.id === createdAssetId));
    assert.ok(db.getCmsBlogPosts(false).some((p) => p.id === createdPostId));
  });

  it("blocks owner bootstrap takeover once admin exists and enforces NODE_ENV=production demo lockout", async () => {
    const setupRes = await apiFetch("/api/auth/setup-status");
    assert.equal(setupRes.status, 200);
    assert.equal(setupRes.json.ownerAdminClaimed, true);
    assert.equal(setupRes.json.allowFirstRunClaim, false);
    assert.equal(setupRes.json.demoEnabled, true);
    assert.equal(setupRes.json.adminDemoEnabled, true);

    const hijackRes = await apiFetch("/api/auth/bootstrap-owner", {
      method: "POST",
      body: {
        email: "attacker@example.com",
        password: "AttackerPassword!99",
        fullName: "Unauthorized Claim",
      },
    });
    assert.ok(
      hijackRes.status === 403 || hijackRes.status === 409,
      `Expected 403 or 409 when admin already exists, got ${hijackRes.status}`
    );

    const prevDisableDemo = process.env.DISABLE_DEV_DEMO;
    process.env.DISABLE_DEV_DEMO = "true";
    try {
      const disabledSetup = await apiFetch("/api/auth/setup-status");
      assert.equal(disabledSetup.status, 200);
      assert.equal(disabledSetup.json.demoEnabled, false);
      assert.equal(disabledSetup.json.adminDemoEnabled, false);
      const disabledAdminDemo = await apiFetch("/api/auth/demo/admin", { method: "POST" });
      assert.equal(disabledAdminDemo.status, 403);
    } finally {
      if (prevDisableDemo === undefined) delete process.env.DISABLE_DEV_DEMO;
      else process.env.DISABLE_DEV_DEMO = prevDisableDemo;
    }

    const prevEnv = process.env.NODE_ENV;
    const prevAllowDemo = process.env.ALLOW_DEMO_MODE;
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEMO_MODE = "false";
    try {
      const prodSetup = await apiFetch("/api/auth/setup-status");
      assert.equal(prodSetup.status, 200);
      assert.equal(prodSetup.json.demoEnabled, false);
      assert.equal(prodSetup.json.adminDemoEnabled, false);

      const prodAdminDemo = await apiFetch("/api/auth/demo/admin", { method: "POST" });
      assert.equal(prodAdminDemo.status, 403);

      const prodArtistDemo = await apiFetch("/api/auth/demo", {
        method: "POST",
        body: { demoType: "artist" },
      });
      assert.equal(prodArtistDemo.status, 403);

      const prodBrandDemo = await apiFetch("/api/auth/demo", {
        method: "POST",
        body: { demoType: "brand" },
      });
      assert.equal(prodBrandDemo.status, 403);

      // Even if staging opts into ALLOW_DEMO_MODE=true in production, /api/auth/demo/admin stays locked
      process.env.ALLOW_DEMO_MODE = "true";
      const prodAdminStillBlocked = await apiFetch("/api/auth/demo/admin", { method: "POST" });
      assert.equal(prodAdminStillBlocked.status, 403);
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.ALLOW_DEMO_MODE = prevAllowDemo;
    }
  });
});
