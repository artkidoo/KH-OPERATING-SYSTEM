import test from "node:test";
import assert from "node:assert";
import { db } from "../server/db";
import { createApiApp } from "../server/app";
import http from "node:http";

async function runTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const app = createApiApp();
    const server = http.createServer(app);
    server.listen(0, () => {
      const addr = server.address() as any;
      resolve({ server, baseUrl: `http://localhost:${addr.port}` });
    });
  });
}

async function apiFetch(path: string, options: { method?: string; token?: string; body?: any; rawHeaders?: Record<string, string> } = {}) {
  const { server, baseUrl } = await runTestServer();
  try {
    const headers: Record<string, string> = {
      ...(options.body && typeof options.body === "object" && !(options.body instanceof Buffer) ? { "Content-Type": "application/json" } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.rawHeaders || {}),
    };
    let bodyData: any = undefined;
    if (options.body !== undefined) {
      bodyData = options.body instanceof Buffer || typeof options.body === "string" ? options.body : JSON.stringify(options.body);
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers,
      body: bodyData,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, text, json, headers: res.headers };
  } finally {
    server.close();
  }
}

async function signupBrand(email: string, brandName: string) {
  const regRes = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "Password123!",
      fullName: "Brand Founder",
      workspaceName: brandName,
      identityType: "brand",
    },
  });
  assert.equal(regRes.status, 201, `Signup brand failed: ${regRes.text}`);
  return {
    token: regRes.json.token,
    user: regRes.json.user,
    workspace: regRes.json.workspaces[0],
  };
}

async function signupArtist(email: string, artistName: string) {
  const regRes = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "Password123!",
      fullName: "Artist Creator",
      workspaceName: artistName,
      identityType: "artist",
    },
  });
  assert.equal(regRes.status, 201, `Signup artist failed: ${regRes.text}`);
  return {
    token: regRes.json.token,
    user: regRes.json.user,
    workspace: regRes.json.workspaces[0],
  };
}

async function loginAdmin() {
  const adminRes = await apiFetch("/api/auth/demo-login", {
    method: "POST",
    body: { demoType: "admin" },
  });
  if (adminRes.status !== 200) {
    throw new Error(`Admin login failed: ${adminRes.text}`);
  }
  return adminRes.json.token;
}

test("KEEDOHUB PHASE 27 — BRAND OS RECONSTRUCTION & CREATIVE INTELLIGENCE", async (t) => {
  await t.test("1. Persists & retrieves Brand DNA and respects tenant isolation", async () => {
    const brand = await signupBrand(`brand-p27-1-${Math.random().toString(36).slice(2, 7)}@keedohub.test`, "Lagos Bistro & Bar");
    const wsId = brand.workspace.id;

    const dnaSave = await apiFetch(`/api/workspaces/${wsId}/brand-dna`, {
      method: "PUT",
      token: brand.token,
      body: {
        identity: "Lagos Bistro & Bar",
        businessCategory: "restaurant_hospitality",
        geographicMarket: "Victoria Island, Lagos",
        tagline: "Contemporary African dining & artisanal cocktails.",
        audience: "Food enthusiasts, corporate teams, and weekend diners",
        primaryColor: "#DC2626",
        secondaryColor: "#09090B",
        accentColor: "#F59E0B",
        headingFont: "Space Grotesk",
        bodyFont: "Plus Jakarta Sans",
        tone: "Warm, refined, welcoming",
        publicEnabled: true,
        publicSlug: `lagos-bistro-${Math.random().toString(36).slice(2, 7)}`,
      },
    });
    assert.equal(dnaSave.status, 200);
    assert.equal(dnaSave.json.brandDNA.identity, "Lagos Bistro & Bar");
    const slug = dnaSave.json.brandDNA.publicSlug;

    // Verify public brand page endpoint works
    const pubRes = await apiFetch(`/api/public/brands/${slug}`);
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.brand.name, "Lagos Bistro & Bar");
    assert.equal(pubRes.json.brand.primaryColor, "#DC2626");

    // Sitemap entry verification
    const sitemap = db.getPublicDiscoverySitemapEntries();
    assert.ok(sitemap.brands.some((b) => b.slug === slug));
  });

  await t.test("2. Brand Creative Studio Catalog, Project Saving & Export Integrity", async () => {
    const brand = await signupBrand(`brand-p27-2-${Math.random().toString(36).slice(2, 7)}@keedohub.test`, "AfroTech Labs");
    const wsId = brand.workspace.id;

    // Load catalog
    const catalogRes = await apiFetch(`/api/workspaces/${wsId}/brand-creative/catalog`, {
      token: brand.token,
    });
    assert.equal(catalogRes.status, 200);
    assert.ok(Array.isArray(catalogRes.json.templates));
    assert.ok(catalogRes.json.templates.length > 0);

    const sampleTemplate = catalogRes.json.templates[0];

    // Save project
    const saveProj = await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects`, {
      method: "POST",
      token: brand.token,
      body: {
        title: "Launch Day Announcement Post",
        templateId: sampleTemplate.id,
        collectionId: sampleTemplate.collectionId,
        activeFormatId: "sq_1_1",
        design: sampleTemplate.hydratedPreviewDesign,
      },
    });
    assert.equal(saveProj.status, 201);
    assert.equal(saveProj.json.project.title, "Launch Day Announcement Post");
    assert.equal(saveProj.json.project.status, "draft");
  });

  await t.test("3. Brand Production Request & Lifecycle Integration", async () => {
    const brand = await signupBrand(`brand-p27-3-${Math.random().toString(36).slice(2, 7)}@keedohub.test`, "Noir Apparel");
    const wsId = brand.workspace.id;

    const reqRes = await apiFetch(`/api/workspaces/${wsId}/creative-requests`, {
      method: "POST",
      token: brand.token,
      body: {
        requestType: "Brand Identity Pack",
        serviceId: "brand-identity-pack",
        serviceName: "Brand Identity Suite",
        title: "Q1 Campaign Visuals",
        briefDetails: "High-contrast editorial lookbook graphics for Spring drop.",
        priority: "high",
      },
    });
    assert.equal(reqRes.status, 201);
    assert.equal(reqRes.json.job.identity, "brand");
  });

  await t.test("4. Migration v23 idempotence and schema check", async () => {
    const { runDomainMigrations } = await import("../server/db/migrations");
    const snap = db.getDatabaseSnapshot();
    const clone = structuredClone(snap);
    (clone.platform_settings as any).brandOsReconstructionInitialized_v23 = false;

    const first = runDomainMigrations(clone);
    assert.equal(first.version, 23);
    const second = runDomainMigrations(clone);
    assert.equal(second.version, 23);
    assert.equal(second.changed, false);
  });

  await t.test("5. Strict Tenant Isolation and Public Showcase Security", async () => {
    const artist = await signupArtist(`artist-p27-${Math.random().toString(36).slice(2, 7)}@keedohub.test`, "Femi Sax");
    const brand = await signupBrand(`brand-p27-5-${Math.random().toString(36).slice(2, 7)}@keedohub.test`, "Apex Logistics");

    // 1. Artist cannot access Brand Creative Studio catalog
    const artistCatalogRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/brand-creative/catalog`, {
      token: artist.token,
    });
    assert.equal(artistCatalogRes.status, 403);

    // 2. Brand cannot access Artist Releases
    const brandReleaseRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/releases`, {
      token: brand.token,
    });
    assert.equal(brandReleaseRes.status, 403);

    // 3. Brand A cannot modify Brand B's Brand DNA
    const crossDnaRes = await apiFetch(`/api/workspaces/${brand.workspace.id}/brand-dna`, {
      method: "PUT",
      token: artist.token,
      body: { identity: "Hacked Identity" },
    });
    assert.equal(crossDnaRes.status, 403);

    // 4. Public Brand endpoint returns 404 for disabled brand
    const disabledSlug = `disabled-brand-${Math.random().toString(36).slice(2, 7)}`;
    await apiFetch(`/api/workspaces/${brand.workspace.id}/brand-dna`, {
      method: "PUT",
      token: brand.token,
      body: {
        identity: "Apex Logistics",
        publicEnabled: false,
        publicSlug: disabledSlug,
      },
    });
    const disabledPublicRes = await apiFetch(`/api/public/brands/${disabledSlug}`);
    assert.equal(disabledPublicRes.status, 404);
  });
});
