import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-m7-"));
const tempDbPath = path.join(tempDir, "m7.json");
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

async function apiFetch(route: string, options: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

describe("Milestone 7 — Release Launch Room", () => {
  let ownerToken = "";
  let ownerUserId = "";
  let workspaceId = "";
  let releaseId = "";
  let outsiderToken = "";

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

    const owner = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "m7-owner@keedohub.test",
        password: "ArtistPassword!7",
        fullName: "M7 Artist",
        identityType: "artist",
      },
    });
    assert.equal(owner.status, 201);
    ownerToken = owner.json.token;
    ownerUserId = owner.json.user.id;
    workspaceId = owner.json.workspaces[0].id;

    const outsider = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "m7-outsider@keedohub.test",
        password: "ArtistPassword!7",
        fullName: "M7 Outsider",
        identityType: "artist",
      },
    });
    assert.equal(outsider.status, 201);
    outsiderToken = outsider.json.token;

    const release = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Midnight Test",
        artistName: "M7 Artist",
        genre: "Afro-Soul",
        releaseType: "Single",
        releaseDate: "2027-01-15",
        coverUrl: "https://cdn.example.test/midnight-test-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(release.status, 201);
    releaseId = release.json.release.id;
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

  it("persists release-linked timeline tasks and blocks cross-tenant access", async () => {
    const created = await apiFetch(`/api/workspaces/${workspaceId}/milestones`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Approve final artwork",
        targetDate: "2026-12-20",
        releaseId,
        status: "pending",
      },
    });
    assert.equal(created.status, 201);
    const milestoneId = created.json.milestone.id;

    const listed = await apiFetch(
      `/api/workspaces/${workspaceId}/milestones?releaseId=${encodeURIComponent(releaseId)}`,
      { token: ownerToken }
    );
    assert.equal(listed.status, 200);
    assert.ok(listed.json.milestones.some((item: any) => item.id === milestoneId));

    const foreign = await apiFetch(
      `/api/workspaces/${workspaceId}/milestones?releaseId=${encodeURIComponent(releaseId)}`,
      { token: outsiderToken }
    );
    assert.equal(foreign.status, 403);

    const unknownReleaseTask = await apiFetch(`/api/workspaces/${workspaceId}/milestones`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Foreign release task",
        targetDate: "2026-12-21",
        releaseId: "rel_unknown",
      },
    });
    assert.equal(unknownReleaseTask.status, 404);

    const updated = await apiFetch(`/api/workspaces/${workspaceId}/milestones/${milestoneId}`, {
      method: "PUT",
      token: ownerToken,
      body: { completed: true, status: "achieved" },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.milestone.completed, true);
  });

  it("persists release-linked content and artist-entered growth review", async () => {
    const content = await apiFetch(`/api/workspaces/${workspaceId}/content-items`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Cover reveal",
        platform: "instagram",
        contentType: "Cover reveal",
        scheduledDate: "2027-01-10",
        status: "planned",
        releaseId,
        releaseTitle: "Midnight Test",
      },
    });
    assert.equal(content.status, 201);
    assert.equal(content.json.contentItem.releaseId, releaseId);

    const contentList = await apiFetch(`/api/workspaces/${workspaceId}/content-items`, {
      token: ownerToken,
    });
    assert.ok(contentList.json.contentItems.some((item: any) => item.id === content.json.contentItem.id));

    const growth = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/growth-plan`,
      {
        method: "PUT",
        token: ownerToken,
        body: {
          primaryGoal: "Build direct listener relationships",
          targetAudiencePersona: "Independent R&B listeners",
          actualOutcomeNotes: "Artist-entered post-release observation.",
          actualReachSummary: {
            streamsEntered: 125,
            preSavesEntered: 40,
            playlistAddsEntered: 3,
            sharesEntered: 18,
          },
        },
      }
    );
    assert.equal(growth.status, 200);
    assert.equal(growth.json.growthPlan.actualReachSummary.entrySource, "artist_entered");

    const release = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}`, {
      token: ownerToken,
    });
    assert.equal(release.status, 200);
    assert.equal(release.json.release.growthPlan.primaryGoal, "Build direct listener relationships");
  });

  it("preserves release ownership when an unrelated artist guesses a release ID", async () => {
    const response = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releaseId}/growth-plan`,
      {
        method: "PUT",
        token: outsiderToken,
        body: { primaryGoal: "Unauthorized" },
      }
    );
    assert.equal(response.status, 403);
    assert.equal(ownerUserId.length > 0, true);
  });
});
