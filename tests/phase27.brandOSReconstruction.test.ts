import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase27-brand-os-"));
const tempDbPath = path.join(tempDir, "keedohub_db.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;

let db: typeof import("../server/db").db;
let createApiApp: typeof import("../server/app").createApiApp;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetActiveStore: typeof import("../server/db/persistence").resetActiveStore;

async function initIsolatedDb() {
  if (!db) {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    resetActiveStore = persistenceMod.resetActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
    db = (await import("../server/db")).db;
    createApiApp = (await import("../server/app")).createApiApp;
    await db.initialize();
  }
}

async function runTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as import("node:net").AddressInfo;
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function apiFetch(
  reqPath: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; json: any }> {
  const { server, baseUrl } = await runTestServer();
  try {
    const response = await fetch(`${baseUrl}${reqPath}`, {
      method: options.method || "GET",
      headers: {
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const text = await response.text();
    return { status: response.status, json: text ? JSON.parse(text) : null };
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }
}

async function signupArtist(email: string, artistName: string) {
  const response = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "Password123!",
      fullName: artistName,
      workspaceName: artistName,
      identityType: "artist",
    },
  });
  assert.equal(response.status, 201);
  return {
    token: response.json.token as string,
    user: response.json.user as { id: string },
    workspace: response.json.workspaces[0] as { id: string },
  };
}

test("Artist-only retirement boundary preserves historical Brand records", async (t) => {
  await initIsolatedDb();
  t.after(() => {
    resetActiveStore?.();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  await t.test("rejects new Brand signup without creating a customer workspace", async () => {
    const email = `retired-brand-${crypto.randomUUID()}@keedohub.test`;
    const response = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email,
        password: "Password123!",
        fullName: "Retired Customer",
        workspaceName: "Historical Brand",
        identityType: "brand",
      },
    });

    assert.equal(response.status, 400);
    assert.equal(db.getUserByEmail(email), undefined);
    const retiredDemo = await apiFetch("/api/auth/demo", {
      method: "POST",
      body: { demoType: "brand" },
    });
    assert.equal(retiredDemo.status, 400);
    const retiredMembershipCatalog = await apiFetch("/api/membership/catalog?identityType=brand");
    assert.equal(retiredMembershipCatalog.status, 410);
  });

  await t.test("keeps Artist DNA and Artist routes operational", async () => {
    const artist = await signupArtist(`artist-p27-${crypto.randomUUID()}@keedohub.test`, "Femi Sax");
    const artistDNA = await apiFetch(`/api/workspaces/${artist.workspace.id}/artist-dna`, {
      token: artist.token,
    });

    assert.equal(artistDNA.status, 200);
    assert.ok(artistDNA.json.artistDNA);
    const releases = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      token: artist.token,
    });
    assert.equal(releases.status, 200);
  });

  await t.test("blocks legacy workspace APIs consistently without deleting stored records", async () => {
    const artist = await signupArtist(`owner-p27-${crypto.randomUUID()}@keedohub.test`, "Kora Pulse");
    const outsider = await signupArtist(`outsider-p27-${crypto.randomUUID()}@keedohub.test`, "Outside Artist");
    const legacy = db.createWorkspace(
      artist.user.id,
      "Historical brand workspace",
      "brand",
      "Retained legacy record."
    );
    db.updateBrandDNA(legacy.id, {
      identity: "Historical Identity",
      businessCategory: "historical_category",
      publicSlug: `historical-private-${crypto.randomUUID().slice(0, 8)}`,
    });
    const savedDNA = structuredClone(db.getBrandDNA(legacy.id));
    const adminUser = db.createUser(
      `admin-p27-${crypto.randomUUID()}@keedohub.test`,
      "AdminPassword123!",
      "Retirement Boundary Admin"
    );
    db.updateUserSystemRole(adminUser.id, "admin");
    const adminToken = db.createSession(adminUser.id).token;

    const retiredPaths = [
      `/api/workspaces/${legacy.id}/brand-dna`,
      `/api/workspaces/${legacy.id}/brand-core`,
      `/api/workspaces/${legacy.id}/brand-os/plan`,
      `/api/workspaces/${legacy.id}/business-documents`,
      `/api/workspaces/${legacy.id}/releases`,
      `/api/workspaces/${legacy.id}/business-documents/unknown-document`,
    ];
    for (const reqPath of retiredPaths) {
      const ownerResponse = await apiFetch(reqPath, { token: artist.token });
      assert.equal(ownerResponse.status, 410, `${reqPath} should report retired workspace access`);
      const outsiderResponse = await apiFetch(reqPath, { token: outsider.token });
      assert.equal(outsiderResponse.status, 403, `${reqPath} must not disclose another tenant`);
      const adminResponse = await apiFetch(reqPath, { token: adminToken });
      assert.equal(adminResponse.status, 410, `${reqPath} must not enable an administrative bypass`);
    }

    const retiredAdminCatalog = await apiFetch("/api/admin/brand-catalog/overview", {
      token: adminToken,
    });
    assert.equal(retiredAdminCatalog.status, 410);

    const alternateBrandDna = await apiFetch(`/api/workspaces/${legacy.id}/brand-dna/alternate`, {
      token: artist.token,
    });
    assert.equal(alternateBrandDna.status, 410);

    const alternateBrandCreative = await apiFetch(
      `/api/workspaces/${legacy.id}/brand-creative/alternate/export`,
      { token: artist.token }
    );
    assert.equal(alternateBrandCreative.status, 410);

    const retiredMutation = await apiFetch(`/api/workspaces/${legacy.id}`, {
      method: "DELETE",
      token: artist.token,
    });
    assert.equal(retiredMutation.status, 410);

    const publicPage = await apiFetch("/api/public/brands/historical-private-slug");
    assert.equal(publicPage.status, 404);
    assert.equal(db.getWorkspaceById(legacy.id)?.identityType, "brand");
    assert.deepEqual(db.getBrandDNA(legacy.id), savedDNA);
  });

  await t.test("keeps the retirement migration idempotent and non-destructive", async () => {
    const { runDomainMigrations } = await import("../server/db/migrations");
    const snapshot = db.getDatabaseSnapshot();
    const historicalWorkspace = {
      id: `legacy-migration-${crypto.randomUUID()}`,
      ownerId: "historical-owner",
      name: "Retained legacy workspace",
      identityType: "brand" as const,
      createdAt: new Date().toISOString(),
    };
    snapshot.workspaces.push(historicalWorkspace);
    (snapshot.platform_settings as any).brandOsReconstructionInitialized_v23 = false;

    const first = runDomainMigrations(snapshot);
    assert.ok(first.version >= 27);
    assert.ok(snapshot.workspaces.some((workspace) => workspace.id === historicalWorkspace.id));
    const second = runDomainMigrations(snapshot);
    assert.equal(second.version, first.version);
    assert.equal(second.changed, false);
    assert.ok(snapshot.workspaces.some((workspace) => workspace.id === historicalWorkspace.id));
  });
});
