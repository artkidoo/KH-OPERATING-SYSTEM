import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase18-"));
const tempDbPath = path.join(tempDir, "phase18_db.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

let server: http.Server;
let baseUrl = "";
let artistToken = "";
let artistWorkspaceId = "";
let historicalWorkspaceId = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

describe("Retired Brand creative workspace boundary", () => {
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

    const signup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.phase18@keedohub.test",
        password: "ArtistPassword!18",
        fullName: "Nadia Sound",
        identityType: "artist",
      },
    });
    assert.equal(signup.status, 201);
    artistToken = signup.json.token;
    artistWorkspaceId = signup.json.workspaces[0].id;

    const historicalWorkspace = db.createWorkspace(
      signup.json.user.id,
      "Retained Historical Workspace",
      "brand"
    );
    historicalWorkspaceId = historicalWorkspace.id;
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

  it("rejects retired signup and customer creative routes without affecting Artist access", async () => {
    const retiredSignup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "retired.phase18@keedohub.test",
        password: "ArtistPassword!18",
        fullName: "Retired Customer",
        identityType: "brand",
      },
    });
    assert.equal(retiredSignup.status, 400);

    const artistReleaseList = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/releases`,
      { token: artistToken }
    );
    assert.equal(artistReleaseList.status, 200);

    const artistCreativeRoute = await apiFetch(
      `/api/workspaces/${artistWorkspaceId}/brand-creative/catalog`,
      { token: artistToken }
    );
    assert.equal(artistCreativeRoute.status, 403);

    const historicalCreativeRoute = await apiFetch(
      `/api/workspaces/${historicalWorkspaceId}/brand-creative/catalog`,
      { token: artistToken }
    );
    assert.equal(historicalCreativeRoute.status, 410);
  });

  it("preserves historical workspace records while denying customer access", async () => {
    await db.reloadFromActiveStore();
    assert.equal(db.getWorkspaceById(historicalWorkspaceId)?.identityType, "brand");

    const historicalRoute = await apiFetch(
      `/api/workspaces/${historicalWorkspaceId}/brand-os/moments`,
      { token: artistToken }
    );
    assert.equal(historicalRoute.status, 410);
  });
});
