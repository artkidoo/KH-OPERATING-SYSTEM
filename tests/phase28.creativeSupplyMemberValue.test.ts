import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase28-"));
const tempDbPath = path.join(tempDir, "phase28_db.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let server: http.Server;
let baseUrl = "";
let artistToken = "";
let artistWorkspaceId = "";
let historicalWorkspaceId = "";

async function apiFetch(route: string, token?: string) {
  const res = await fetch(`${baseUrl}${route}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

describe("Artist membership continuity", () => {
  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "artist.phase28@keedohub.test",
        password: "ArtistPassword!28",
        fullName: "Kofi Sound",
        identityType: "artist",
      }),
    });
    assert.equal(signupRes.status, 201);
    const signup = await signupRes.json();
    artistToken = signup.token;
    artistWorkspaceId = signup.workspaces[0].id;

    historicalWorkspaceId = db.createWorkspace(
      signup.user.id,
      "Historical Customer Workspace",
      "brand"
    ).id;
  });

  after(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("keeps Artist membership available without advertising retired plans", async () => {
    const catalog = await apiFetch("/api/membership/catalog?identityType=artist");
    assert.equal(catalog.status, 200);
    assert.equal(catalog.json.plans.some((plan: any) => plan.plan === "artist_free"), false);
    assert.ok(catalog.json.plans.some((plan: any) => plan.plan === "artist_pro"));
    assert.ok(catalog.json.plans.some((plan: any) => plan.plan === "artist_premier"));
    assert.ok(catalog.json.plans.every((plan: any) => !plan.plan.startsWith("brand_")));

    const membership = await apiFetch(`/api/workspaces/${artistWorkspaceId}/membership`, artistToken);
    assert.equal(membership.status, 200);
    assert.equal(membership.json.entitlements.effectivePlanCode, "artist_free");
  });

  it("does not revive retired workspace billing or creative routes", async () => {
    const retiredMembershipCatalog = await apiFetch("/api/membership/catalog?identityType=brand");
    assert.equal(retiredMembershipCatalog.status, 410);

    const retiredBilling = await fetch(
      `${baseUrl}/api/workspaces/${historicalWorkspaceId}/membership`,
      { headers: { Authorization: `Bearer ${artistToken}` } }
    );
    assert.equal(retiredBilling.status, 410);

    const retiredCreative = await apiFetch(
      `/api/workspaces/${historicalWorkspaceId}/brand-creative/catalog`,
      artistToken
    );
    assert.equal(retiredCreative.status, 410);

    await db.reloadFromActiveStore();
    assert.equal(db.getWorkspaceById(historicalWorkspaceId)?.identityType, "brand");
  });
});
