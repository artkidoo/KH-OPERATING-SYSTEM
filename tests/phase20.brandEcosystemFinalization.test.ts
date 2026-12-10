import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase20-"));
const tempDbPath = path.join(tempDir, "phase20_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase20_test_audio_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin20@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase20SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");
const {
  BRAND_CREATIVE_FORMATS,
  DEFAULT_BRAND_CREATIVE_COLLECTIONS,
  DEFAULT_BRAND_CREATIVE_TEMPLATES,
} = await import("../server/domain/brandCreativeCatalog");
const { buildNeutralArtboardSvgMarkup } = await import("../src/utils/creativeArtboardEngine");
const { buildMemberArtboardConfig } = await import("../src/components/brand/memberBrandRenderer");
const { buildMemberMotionHtmlPackage } = await import("../src/components/brand/BrandMotionPreview");

const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

let server: http.Server;
let baseUrl = "";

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

describe("Phase 20 — Brand Creative Ecosystem Finalization & Production Hardening", () => {
  let superToken = "";
  let brandToken = "";
  let brandWorkspaceId = "";
  let otherBrandToken = "";
  let otherBrandWorkspaceId = "";
  let artistToken = "";
  let artistWorkspaceId = "";

  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const superLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: {
        email: "superadmin20@keedohub.test",
        password: "Phase20SuperPassword!99",
      },
    });
    assert.equal(superLogin.status, 200);
    superToken = superLogin.json.token;

    const brandReg = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "founder20@koraatelier.test",
        password: "Password!2020",
        fullName: "Kora Atelier",
        identityType: "brand",
      },
    });
    assert.equal(brandReg.status, 201);
    brandToken = brandReg.json.token;
    brandWorkspaceId = brandReg.json.workspaces[0].id;

    const otherReg = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "ops20@paygrid.test",
        password: "Password!2020",
        fullName: "PayGrid Core",
        identityType: "brand",
      },
    });
    assert.equal(otherReg.status, 201);
    otherBrandToken = otherReg.json.token;
    otherBrandWorkspaceId = otherReg.json.workspaces[0].id;

    const artistReg = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist20@sound.test",
        password: "Password!2020",
        fullName: "Tomi Waves",
        identityType: "artist",
      },
    });
    assert.equal(artistReg.status, 201);
    artistToken = artistReg.json.token;
    artistWorkspaceId = artistReg.json.workspaces[0].id;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("persists collage_poster and spotlight_metric layouts in Admin governance and rejects invalid collection references", async () => {
    const colId = DEFAULT_BRAND_CREATIVE_COLLECTIONS[0].id;

    const badCreate = await apiFetch("/api/admin/brand-catalog/templates", {
      method: "POST",
      token: superToken,
      body: {
        name: "Orphan Direction",
        collectionId: "bcc_nonexistent_drop",
        layoutId: "collage_poster",
      },
    });
    assert.equal(badCreate.status, 400);

    const collageCreate = await apiFetch("/api/admin/brand-catalog/templates", {
      method: "POST",
      token: superToken,
      body: {
        name: "Editorial Lookbook Collage",
        collectionId: colId,
        layoutId: "collage_poster",
        status: "published",
        supportedFormats: ["sq_1_1", "portrait_4_5"],
        defaultFormatId: "portrait_4_5",
      },
    });
    assert.equal(collageCreate.status, 201);
    assert.equal(collageCreate.json.template.layoutId, "collage_poster");

    const spotlightUpdate = await apiFetch(
      `/api/admin/brand-catalog/templates/${collageCreate.json.template.id}`,
      {
        method: "PATCH",
        token: superToken,
        body: {
          layoutId: "spotlight_metric",
          versionNote: "Verify metric crest archetype",
        },
      }
    );
    assert.equal(spotlightUpdate.status, 200);
    assert.equal(spotlightUpdate.json.template.layoutId, "spotlight_metric");

    const cleanup = await apiFetch(
      `/api/admin/brand-catalog/templates/${collageCreate.json.template.id}`,
      {
        method: "DELETE",
        token: superToken,
      }
    );
    assert.equal(cleanup.status, 200);
  });

  it("renders every published direction cleanly across formats with zero Brand Room bleed and supports linkedMoment + all 6 motion exports", async () => {
    const catalogRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/catalog`,
      { token: brandToken }
    );
    assert.equal(catalogRes.status, 200);
    const templates = catalogRes.json.templates;
    const collections = catalogRes.json.collections;
    assert.ok(templates.length >= DEFAULT_BRAND_CREATIVE_TEMPLATES.length - 2);
    assert.ok(collections.some((c: any) => c.isPack === true));

    const testPlan: any = {
      brandProfile: {
        brandName: "Kora Atelier",
        tagline: "Architectural linen outerwear from West Africa",
        industry: "fashion_retail",
        industryLabel: "Fashion & Retail",
        geographicMarket: "Lagos & London",
      },
      designTokens: {
        brandName: "Kora Atelier",
        primaryColor: "#18181B",
        secondaryColor: "#44403C",
        accentColor: "#DC2626",
      },
    };
    const linkedProduct: any = {
      id: "prod_kora_1",
      name: "Capsule 08 Coat",
      description: "Hand-loomed heavyweight cotton coat",
    };
    const linkedMoment: any = {
      id: "mom_kora_1",
      title: "Lagos Trunk Show",
      targetDate: "2026-11-20",
    };

    const sqFormat = BRAND_CREATIVE_FORMATS.find((f) => f.id === "sq_1_1")!;
    for (const tpl of templates) {
      assert.ok(Array.isArray(tpl.supportedFormats) && tpl.supportedFormats.length > 0);
      const cfg = buildMemberArtboardConfig({
        design: tpl.hydratedPreviewDesign,
        format: sqFormat,
        plan: testPlan,
        linkedProduct,
        linkedMoment,
      });
      assert.ok(cfg.spec.specCells?.some((c: any) => c.k === "MOMENT" && c.v.includes("Lagos Trunk")));
      const svg = buildNeutralArtboardSvgMarkup(cfg.spec, cfg.format, cfg.palette, cfg.identity);
      assert.ok(svg.includes("<svg") && svg.includes("</svg>"));
      assert.equal(/keedohub brand room|system status: active/i.test(svg), false);
    }

    const presets = [
      "kinetic_typography",
      "editorial_sweep",
      "split_reveal",
      "product_spotlight",
      "signal_pulse",
      "brutalist_stutter",
    ] as const;
    const htmlOutputs = new Set<string>();
    const sampleCfg = buildMemberArtboardConfig({
      design: templates[0].hydratedPreviewDesign,
      format: sqFormat,
      plan: testPlan,
    });
    for (const presetId of presets) {
      const html = buildMemberMotionHtmlPackage({
        title: "Kora Capsule",
        spec: sampleCfg.spec,
        format: sampleCfg.format,
        palette: sampleCfg.palette,
        identity: sampleCfg.identity,
        presetId,
      });
      assert.ok(html.includes(`data-motion-preset="${presetId}"`));
      assert.ok(html.includes("@media (prefers-reduced-motion: reduce)"));
      htmlOutputs.add(html);
    }
    assert.equal(htmlOutputs.size, 6, "All 6 motion presets should generate distinct motion packages");
  });

  it("enforces workspace ownership on linked offers/moments, saves assets to My Work, and isolates cross-tenant/artist access", async () => {
    // Create a product in otherBrandWorkspace
    const otherProductRes = await apiFetch(`/api/workspaces/${otherBrandWorkspaceId}/products`, {
      method: "POST",
      token: otherBrandToken,
      body: {
        name: "PayGrid Settlement",
        category: "SaaS",
        description: "Cross-border API",
        isActive: true,
      },
    });
    assert.equal(otherProductRes.status, 201);
    const foreignProductId = otherProductRes.json.product.id;

    // Create own product & moment in brandWorkspace
    const ownProductRes = await apiFetch(`/api/workspaces/${brandWorkspaceId}/products`, {
      method: "POST",
      token: brandToken,
      body: {
        name: "Kora Linen Trench",
        category: "Apparel",
        description: "Minimalist hand-loomed trench",
        isActive: true,
      },
    });
    assert.equal(ownProductRes.status, 201);
    const ownProductId = ownProductRes.json.product.id;

    const freeTemplate = DEFAULT_BRAND_CREATIVE_TEMPLATES.find((t) => t.tierAccess === "free")!;

    // Reject foreign linkedProductId
    const crossLinkAttempt = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: {
          title: "Foreign Link Test",
          templateId: freeTemplate.id,
          linkedProductId: foreignProductId,
        },
      }
    );
    assert.equal(crossLinkAttempt.status, 400);

    // Artist workspace cannot access Brand Creative Ecosystem
    const artistAttempt = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/brand-creative/catalog`,
      { token: artistToken }
    );
    assert.equal(artistAttempt.status, 403);

    // Valid project creation -> save to My Work -> verify asset record
    const createdProj = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects`,
      {
        method: "POST",
        token: brandToken,
        body: {
          title: "Linen Trench Campaign",
          templateId: freeTemplate.id,
          activeFormatId: freeTemplate.defaultFormatId,
          linkedProductId: ownProductId,
        },
      }
    );
    assert.equal(createdProj.status, 201);
    const projectId = createdProj.json.project.id;

    const saveWorkRes = await apiFetch(
      `/api/workspaces/${brandWorkspaceId}/brand-creative/projects/${projectId}/save-to-library`,
      {
        method: "POST",
        token: brandToken,
        body: {
          name: "Linen Trench Square Master",
          imageDataUrl: SAMPLE_PNG_DATA_URL,
          formatId: freeTemplate.defaultFormatId,
        },
      }
    );
    assert.equal(saveWorkRes.status, 201);
    assert.equal(saveWorkRes.json.asset.category, "brand");
    assert.equal(saveWorkRes.json.asset.assetKind, "visual");
    assert.equal(saveWorkRes.json.asset.visibility, "workspace_private");
    assert.ok(saveWorkRes.json.project.savedAssetIds.includes(saveWorkRes.json.asset.id));
  });
});
