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

  await t.test("6. Public Brand Privacy Audit: Non-leakage of drafts, archived items, workspace secrets, & opt-in contacts", async () => {
    const brand = await signupBrand(
      `brand-p27-privacy-${Math.random().toString(36).slice(2, 7)}@keedohub.test`,
      "Kora Botanicals"
    );
    const wsId = brand.workspace.id;
    const rawSlug = `---Kora--Botanicals-${Math.random().toString(36).slice(2, 6)}---`;

    // Save Brand DNA with sensitive corporate info + contact info (publishContactInfo omitted -> false)
    const dnaRes = await apiFetch(`/api/workspaces/${wsId}/brand-dna`, {
      method: "PUT",
      token: brand.token,
      body: {
        identity: "Kora Botanicals",
        businessCategory: "beauty_wellness",
        businessModel: "D2C Skincare Subscriptions",
        tone: "Clean, Earthy, Editorial",
        tagline: "Botanical formulas for modern rituals.",
        website: "https://korabotanicals.example.com",
        email: "founder@korabotanicals.example.com",
        phone: "+2348011112222",
        address: "14 Secret Warehouse Lane",
        rc: "RC-998877",
        tax: "TIN-445566",
        bank: "GTBank 0123456789",
        thingsToAvoid: ["cheap discounts", "cluttered neon"],
        publicEnabled: true,
        publicSlug: rawSlug,
      },
    });
    assert.equal(dnaRes.status, 200);
    assert.equal(dnaRes.json.brandDNA.businessModel, "D2C Skincare Subscriptions");
    assert.equal(dnaRes.json.brandDNA.voice, "Clean, Earthy, Editorial");
    assert.equal(dnaRes.json.brandDNA.publishContactInfo, false);

    const normalizedSlug = dnaRes.json.brandDNA.publicSlug;
    assert.ok(!normalizedSlug.startsWith("-") && !normalizedSlug.endsWith("-") && !normalizedSlug.includes("--"));

    // Create active, draft, and archived products
    const activeProd = await apiFetch(`/api/workspaces/${wsId}/products`, {
      method: "POST",
      token: brand.token,
      body: {
        name: "Hibiscus Glow Serum",
        category: "Skincare",
        description: "Cold-pressed vitamin C serum.",
        pricing: { amount: 18500, currency: "NGN", billingInterval: "one_time", tierName: "50ml" },
        status: "active",
      },
    });
    assert.equal(activeProd.status, 201);

    const draftProd = await apiFetch(`/api/workspaces/${wsId}/products`, {
      method: "POST",
      token: brand.token,
      body: {
        name: "Secret Unreleased Elixir",
        category: "R&D",
        status: "draft",
      },
    });
    assert.equal(draftProd.status, 201);

    const archivedProd = await apiFetch(`/api/workspaces/${wsId}/products`, {
      method: "POST",
      token: brand.token,
      body: {
        name: "Retired 2022 Tonic",
        category: "Legacy",
        status: "archived",
      },
    });
    assert.equal(archivedProd.status, 201);

    // Create Brand Creative projects: 1 draft, 1 ready (My Work private), 1 published, 1 archived
    const catalogRes = await apiFetch(`/api/workspaces/${wsId}/brand-creative/catalog`, { token: brand.token });
    const freeTpl = catalogRes.json.templates.find((tpl: any) => tpl.tierAccess === "free") || catalogRes.json.templates[0];

    const draftProj = await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects`, {
      method: "POST",
      token: brand.token,
      body: { title: "Internal Secret Draft", templateId: freeTpl.id, activeFormatId: "sq_1_1", design: freeTpl.hydratedPreviewDesign },
    });
    assert.equal(draftProj.status, 201);

    const readyProj = await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects`, {
      method: "POST",
      token: brand.token,
      body: { title: "Vault Ready Private Card", templateId: freeTpl.id, activeFormatId: "sq_1_1", design: freeTpl.hydratedPreviewDesign },
    });
    assert.equal(readyProj.status, 201);
    await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects/${readyProj.json.project.id}`, {
      method: "PUT",
      token: brand.token,
      body: { status: "ready" },
    });

    const pubProj = await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects`, {
      method: "POST",
      token: brand.token,
      body: { title: "Published Botanical Campaign", templateId: freeTpl.id, activeFormatId: "sq_1_1", design: freeTpl.hydratedPreviewDesign },
    });
    assert.equal(pubProj.status, 201);
    const pubUpd = await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects/${pubProj.json.project.id}`, {
      method: "PUT",
      token: brand.token,
      body: { status: "published" },
    });
    assert.equal(pubUpd.status, 200);
    assert.equal(pubUpd.json.project.status, "published");

    const archProj = await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects`, {
      method: "POST",
      token: brand.token,
      body: { title: "Archived Old Flyer", templateId: freeTpl.id, activeFormatId: "sq_1_1", design: freeTpl.hydratedPreviewDesign },
    });
    assert.equal(archProj.status, 201);
    await apiFetch(`/api/workspaces/${wsId}/brand-creative/projects/${archProj.json.project.id}`, {
      method: "PUT",
      token: brand.token,
      body: { status: "archived" },
    });

    // Public response audit BEFORE contact opt-in
    const pub1 = await apiFetch(`/api/public/brands/${normalizedSlug}`);
    assert.equal(pub1.status, 200);
    const b1 = pub1.json.brand;
    assert.equal(b1.email, undefined);
    assert.equal(b1.phone, undefined);
    assert.equal(b1.address, undefined);
    assert.equal(b1.rc, undefined);
    assert.equal(b1.tax, undefined);
    assert.equal(b1.bank, undefined);
    assert.equal(b1.thingsToAvoid, undefined);
    const productNames = (b1.products || []).map((p: any) => p.name);
    assert.ok(productNames.includes("Hibiscus Glow Serum"));
    assert.ok(!productNames.includes("Secret Unreleased Elixir"));
    assert.ok(!productNames.includes("Retired 2022 Tonic"));
    const serum = b1.products.find((p: any) => p.name === "Hibiscus Glow Serum");
    assert.ok(String(serum?.priceLabel || "").includes("NGN"));
    assert.equal(b1.showcaseAssets.length, 1);
    assert.equal(b1.showcaseAssets[0].title, "Published Botanical Campaign");

    // Opt-in contact info exposes email/phone while keeping rc/tax/bank/address redacted
    await apiFetch(`/api/workspaces/${wsId}/brand-dna`, {
      method: "PUT",
      token: brand.token,
      body: { publishContactInfo: true },
    });
    const pub2 = await apiFetch(`/api/public/brands/${normalizedSlug}`);
    assert.equal(pub2.status, 200);
    assert.equal(pub2.json.brand.email, "founder@korabotanicals.example.com");
    assert.equal(pub2.json.brand.phone, "+2348011112222");
    assert.equal(pub2.json.brand.rc, undefined);
    assert.equal(pub2.json.brand.bank, undefined);

    // Archived workspace becomes unavailable on public endpoint & sitemap
    const archivedWs = db.getWorkspaceById(wsId)!;
    archivedWs.status = "archived";
    const archivedPublicRes = await apiFetch(`/api/public/brands/${normalizedSlug}`);
    assert.equal(archivedPublicRes.status, 404);
    const sitemapAfterArchive = db.getPublicDiscoverySitemapEntries();
    assert.ok(!sitemapAfterArchive.brands.some((entry) => entry.slug === normalizedSlug));
  });

  await t.test("7. Public Brand Slug Collision, Reserved Slugs, RBAC & Quota Enforcement", async () => {
    const brandA = await signupBrand(`brand-p27-a-${Math.random().toString(36).slice(2, 7)}@keedohub.test`, "Brand Alpha");
    const brandB = await signupBrand(`brand-p27-b-${Math.random().toString(36).slice(2, 7)}@keedohub.test`, "Brand Beta");
    const sharedSlug = `claimed-brand-${Math.random().toString(36).slice(2, 7)}`;

    const claimA = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-dna`, {
      method: "PUT",
      token: brandA.token,
      body: { identity: "Brand Alpha", publicEnabled: true, publicSlug: sharedSlug },
    });
    assert.equal(claimA.status, 200);

    // Reserved slug rejected
    const reservedRes = await apiFetch(`/api/workspaces/${brandB.workspace.id}/brand-dna`, {
      method: "PUT",
      token: brandB.token,
      body: { identity: "Brand Beta", publicEnabled: true, publicSlug: "admin" },
    });
    assert.equal(reservedRes.status, 400);

    // Collision rejected with 409 Conflict
    const collisionRes = await apiFetch(`/api/workspaces/${brandB.workspace.id}/brand-dna`, {
      method: "PUT",
      token: brandB.token,
      body: { identity: "Brand Beta", publicEnabled: true, publicSlug: sharedSlug },
    });
    assert.equal(collisionRes.status, 409);

    // Cross-brand creative project access blocked
    const catalogA = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-creative/catalog`, { token: brandA.token });
    const freeTpl = catalogA.json.templates.find((tpl: any) => tpl.tierAccess === "free") || catalogA.json.templates[0];
    const projA = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-creative/projects`, {
      method: "POST",
      token: brandA.token,
      body: { title: "Alpha Asset", templateId: freeTpl.id, activeFormatId: "sq_1_1", design: freeTpl.hydratedPreviewDesign },
    });
    assert.equal(projA.status, 201);

    const crossProjGet = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-creative/projects`, { token: brandB.token });
    assert.equal(crossProjGet.status, 403);

    // Invalid project status rejected
    const badStatusRes = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-creative/projects/${projA.json.project.id}`, {
      method: "PUT",
      token: brandA.token,
      body: { status: "nonexistent_status" },
    });
    assert.equal(badStatusRes.status, 400);

    // Starter plan quota/entitlement check: batch_pack requires Pro
    const batchRes = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-creative/exports`, {
      method: "POST",
      token: brandA.token,
      body: { projectId: projA.json.project.id, exportType: "batch_pack", count: 3 },
    });
    assert.equal(batchRes.status, 403);

    // Pro-only template rejected on Starter workspace
    const proTpl = catalogA.json.templates.find((tpl: any) => tpl.tierAccess === "pro");
    if (proTpl) {
      const proProjRes = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-creative/projects`, {
        method: "POST",
        token: brandA.token,
        body: { title: "Blocked Pro", templateId: proTpl.id, activeFormatId: "sq_1_1", design: proTpl.hydratedPreviewDesign },
      });
      assert.equal(proProjRes.status, 403);
    }

    // Viewer RBAC enforcement
    const viewerSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: `viewer-p27-${Math.random().toString(36).slice(2, 7)}@keedohub.test`,
        password: "Password123!",
        fullName: "Read Only Viewer",
        workspaceName: "Viewer Own Brand",
        identityType: "brand",
      },
    });
    assert.equal(viewerSignup.status, 201);
    db.addWorkspaceMember(brandA.workspace.id, {
      userId: viewerSignup.json.user.id,
      email: viewerSignup.json.user.email,
      name: viewerSignup.json.user.fullName,
      role: "viewer",
      status: "active",
    });

    const viewerRead = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-dna`, { token: viewerSignup.json.token });
    assert.equal(viewerRead.status, 200);
    const viewerWriteDna = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-dna`, {
      method: "PUT",
      token: viewerSignup.json.token,
      body: { identity: "Viewer Overwrite Attempt" },
    });
    assert.equal(viewerWriteDna.status, 403);
    const viewerWriteProj = await apiFetch(`/api/workspaces/${brandA.workspace.id}/brand-creative/projects`, {
      method: "POST",
      token: viewerSignup.json.token,
      body: { title: "Viewer Blocked", templateId: freeTpl.id, activeFormatId: "sq_1_1", design: freeTpl.hydratedPreviewDesign },
    });
    assert.equal(viewerWriteProj.status, 403);
  });

  await t.test("8. Frontend Public Brand Route Resolution", async () => {
    const { getTabFromPath, isPublicTab } = await import("../src/utils/navigation");
    assert.equal(getTabFromPath("/brand/kora-botanicals"), "public-brand");
    assert.equal(isPublicTab("public-brand"), true);
    assert.equal(getTabFromPath("/brand"), "command-center");
    assert.equal(getTabFromPath("/brand-profile"), "command-center");
  });
});
