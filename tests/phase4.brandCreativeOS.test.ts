import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { db } from "../server/db";
import { createApiApp } from "../server/app";

async function apiFetch(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; json: any }> {
  const server = http.createServer(createApiApp());
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as import("node:net").AddressInfo;
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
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

async function signupArtist(email: string, name: string) {
  const response = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "Password123!",
      fullName: name,
      workspaceName: name,
      identityType: "artist",
    },
  });
  assert.equal(response.status, 201);
  return {
    token: response.json.token as string,
    userId: response.json.user.id as string,
    workspaceId: response.json.workspaces[0].id as string,
  };
}

test("retired Brand OS routes cannot access preserved workspaces", async (t) => {
  const owner = await signupArtist(`brand-os-owner-${crypto.randomUUID()}@keedohub.test`, "Artist Owner");
  const outsider = await signupArtist(`brand-os-outsider-${crypto.randomUUID()}@keedohub.test`, "Other Artist");
  const legacy = db.createWorkspace(
    owner.userId,
    "Historical Brand workspace",
    "brand",
    "Retained legacy record."
  );
  db.updateBrandDNA(legacy.id, {
    identity: "Historical Identity",
    positioning: "Preserved without conversion.",
  });
  const savedDNA = structuredClone(db.getBrandDNA(legacy.id));

  await t.test("preserves core Artist DNA and releases", async () => {
    const dna = await apiFetch(`/api/workspaces/${owner.workspaceId}/artist-dna`, {
      token: owner.token,
    });
    const releases = await apiFetch(`/api/workspaces/${owner.workspaceId}/releases`, {
      token: owner.token,
    });
    assert.equal(dna.status, 200);
    assert.equal(releases.status, 200);
  });

  await t.test("blocks old workspace, product, document, creative and AI route families", async () => {
    const paths = [
      `/api/workspaces/${legacy.id}/brand-core`,
      `/api/workspaces/${legacy.id}/brand-dna`,
      `/api/workspaces/${legacy.id}/brand-os/taxonomy`,
      `/api/workspaces/${legacy.id}/brand-os/plan`,
      `/api/workspaces/${legacy.id}/brand-os/moments`,
      `/api/workspaces/${legacy.id}/brand-os/ai-recommendations`,
      `/api/workspaces/${legacy.id}/products`,
      `/api/workspaces/${legacy.id}/business-documents`,
      `/api/workspaces/${legacy.id}/brand-creative/catalog`,
      `/api/workspaces/${legacy.id}/brand-creative/projects`,
    ];

    for (const path of paths) {
      const ownerResponse = await apiFetch(path, { token: owner.token });
      assert.equal(ownerResponse.status, 410, `${path} must report the retired workspace`);
      const outsiderResponse = await apiFetch(path, { token: outsider.token });
      assert.equal(outsiderResponse.status, 403, `${path} must preserve tenant isolation`);
    }

    for (const path of ["/api/ai/brand-strategy", "/api/ai/campaign-builder"]) {
      const response = await apiFetch(path, {
        method: "POST",
        token: owner.token,
        body: { workspaceId: legacy.id, prompt: "must not run" },
      });
      assert.equal(response.status, 410, `${path} must not bypass workspace retirement`);
    }

    const publicPage = await apiFetch("/api/public/brands/historical-identity");
    assert.equal(publicPage.status, 404);
    assert.equal(db.getWorkspaceById(legacy.id)?.identityType, "brand");
    assert.deepEqual(db.getBrandDNA(legacy.id), savedDNA);
  });

  await t.test("keeps historical workspace migration repeatable and non-destructive", async () => {
    const { runDomainMigrations } = await import("../server/db/migrations");
    const snapshot = db.getDatabaseSnapshot();
    const legacyRecord = snapshot.workspaces.find((workspace) => workspace.id === legacy.id);
    assert.ok(legacyRecord);
    const storedDNA = structuredClone(
      snapshot.brand_dna.find((record) => record.workspaceId === legacy.id)
    );

    const first = runDomainMigrations(snapshot);
    const second = runDomainMigrations(snapshot);
    assert.equal(second.version, first.version);
    assert.equal(second.changed, false);
    assert.equal(snapshot.workspaces.find((workspace) => workspace.id === legacy.id)?.identityType, "brand");
    assert.deepEqual(snapshot.brand_dna.find((record) => record.workspaceId === legacy.id), storedDNA);
    assert.deepEqual(db.getBrandDNA(legacy.id), savedDNA);
  });
});
