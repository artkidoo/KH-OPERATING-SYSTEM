import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-m8-"));
const tempDbPath = path.join(tempDir, "m8.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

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

describe("Milestone 8 — Artist Growth & Audience Intelligence", () => {
  let ownerToken = "";
  let ownerUserId = "";
  let workspaceId = "";
  let outsiderToken = "";
  let outsiderWorkspaceId = "";
  let outsiderGoalId = "";
  let outsiderReleaseId = "";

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
        email: "m8-artist@keedohub.test",
        password: "ArtistPassword!8",
        fullName: "M8 Artist",
        workspaceName: "M8 Sound Lab",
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
        email: "m8-outsider@keedohub.test",
        password: "ArtistPassword!8",
        fullName: "M8 Outsider",
        workspaceName: "Outsider Studio",
        identityType: "artist",
      },
    });
    assert.equal(outsider.status, 201);
    outsiderToken = outsider.json.token;
    outsiderWorkspaceId = outsider.json.workspaces[0].id;

    const outGoal = await apiFetch(`/api/workspaces/${outsiderWorkspaceId}/analytics/goals`, {
      method: "POST",
      token: outsiderToken,
      body: {
        title: "Outsider secret goal",
        category: "career",
      },
    });
    assert.equal(outGoal.status, 201);
    outsiderGoalId = outGoal.json.goal.id;

    const outRel = await apiFetch(`/api/workspaces/${outsiderWorkspaceId}/releases`, {
      method: "POST",
      token: outsiderToken,
      body: {
        title: "Outsider Track",
        artistName: "M8 Outsider",
        genre: "Soul",
        releaseType: "Single",
        releaseDate: "2027-02-01",
        coverUrl: "https://cdn.example.test/outsider-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(outRel.status, 201);
    outsiderReleaseId = outRel.json.release.id;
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

  it("supports Career Map goal CRUD, milestone linking, release linking, and clean unlinking on goal deletion", async () => {
    const relRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Solar Drift",
        artistName: "M8 Artist",
        genre: "Alt-R&B",
        releaseType: "Single",
        releaseDate: "2027-04-10",
        coverUrl: "https://cdn.example.test/solar-drift-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    const releaseId = relRes.json.release.id;

    const goalRes = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Establish Q2 live acoustic showcase & EP rollout",
        category: "releases",
        objectiveArea: "Release Growth",
        targetOutcome: "Launch Solar Drift cleanly and reach 500 direct fans",
        timeframe: "Q2 2027",
        deadline: "2027-06-30",
        releaseId,
      },
    });
    assert.equal(goalRes.status, 201);
    const goalId = goalRes.json.goal.id;
    assert.equal(goalRes.json.goal.objectiveArea, "Release Growth");
    assert.equal(goalRes.json.goal.releaseId, releaseId);

    const msRes = await apiFetch(`/api/workspaces/${workspaceId}/milestones`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Lock cover direction and mastering schedule",
        targetDate: "2020-01-15",
        goalId,
        releaseId,
        status: "pending",
      },
    });
    assert.equal(msRes.status, 201);
    const milestoneId = msRes.json.milestone.id;
    assert.equal(msRes.json.milestone.goalId, goalId);

    const gpRes = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/growth-plan`, {
      method: "PUT",
      token: ownerToken,
      body: {
        careerGoalId: goalId,
        primaryGoal: "Convert listeners into mailing list subscribers",
      },
    });
    assert.equal(gpRes.status, 200);
    assert.equal(gpRes.json.growthPlan.careerGoalId, goalId);

    // Mark goal achieved -> completedAt is persisted
    const achieveRes = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals/${goalId}`, {
      method: "PUT",
      token: ownerToken,
      body: { status: "achieved" },
    });
    assert.equal(achieveRes.status, 200);
    assert.equal(achieveRes.json.goal.status, "achieved");
    assert.ok(achieveRes.json.goal.completedAt);

    // Delete goal -> unlinks milestone.goalId and release.growthPlan.careerGoalId
    const delRes = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals/${goalId}`, {
      method: "DELETE",
      token: ownerToken,
    });
    assert.equal(delRes.status, 200);

    const msAfter = await apiFetch(`/api/workspaces/${workspaceId}/milestones`, { token: ownerToken });
    const preservedMs = msAfter.json.milestones.find((m: any) => m.id === milestoneId);
    assert.ok(preservedMs);
    assert.equal(preservedMs.goalId, undefined);

    const relAfter = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}`, { token: ownerToken });
    assert.equal(relAfter.json.release.growthPlan?.careerGoalId, undefined);

    const delSub1Rel = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}`, {
      method: "DELETE",
      token: ownerToken,
    });
    assert.equal(delSub1Rel.status, 200);
  });

  it("enforces workspace isolation, cross-workspace ID rejection, and artist-only access on intelligence endpoints", async () => {
    const unauth = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`);
    assert.equal(unauth.status, 401);

    const crossIntel = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: outsiderToken,
    });
    assert.equal(crossIntel.status, 403);

    const crossGoal = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals`, {
      method: "POST",
      token: outsiderToken,
      body: { title: "Intruder goal" },
    });
    assert.equal(crossGoal.status, 403);

    // Linking foreign goalId on milestone returns 404
    const foreignGoalMs = await apiFetch(`/api/workspaces/${workspaceId}/milestones`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Foreign goal milestone",
        targetDate: "2027-05-01",
        goalId: outsiderGoalId,
      },
    });
    assert.equal(foreignGoalMs.status, 404);

    // Linking foreign releaseId on goal returns 404
    const foreignRelGoal = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Foreign release goal",
        releaseId: outsiderReleaseId,
      },
    });
    assert.equal(foreignRelGoal.status, 404);

    // Linking foreign careerGoalId on release growth plan returns 404
    const ownRel = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Guard Test Single",
        artistName: "M8 Artist",
        genre: "Soul",
        releaseType: "Single",
        releaseDate: "2027-06-01",
        coverUrl: "https://cdn.example.test/guard-test-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(ownRel.status, 201);
    const ownRelId = ownRel.json.release.id;

    const foreignLinkGp = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${ownRelId}/growth-plan`,
      {
        method: "PUT",
        token: ownerToken,
        body: { careerGoalId: outsiderGoalId },
      }
    );
    assert.equal(foreignLinkGp.status, 404);

    const delOwnRel = await apiFetch(`/api/workspaces/${workspaceId}/releases/${ownRelId}`, {
      method: "DELETE",
      token: ownerToken,
    });
    assert.equal(delOwnRel.status, 200);

    // Brand workspace is blocked by requireWorkspaceIdentity("artist") / retired brand vertical
    const brandWs = db.createWorkspace(ownerUserId, "Non-Artist Brand Workspace", "brand");
    const brandIntel = await apiFetch(`/api/workspaces/${brandWs.id}/growth/intelligence`, {
      token: ownerToken,
    });
    assert.ok([403, 410].includes(brandIntel.status));
  });

  it("derives grounded Next Actions, Release-to-Growth connections, and strict provenance in Meaningful Progress", async () => {
    // Goal without milestones
    const goalRes = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Build core catalog & direct listener community",
        category: "audience",
        objectiveArea: "Audience Growth",
        targetOutcome: "Grow newsletter opt-ins from release pages",
        timeframe: "90 days",
      },
    });
    assert.equal(goalRes.status, 201);
    const activeGoalId = goalRes.json.goal.id;

    // Past-date release with cover & audio (so it triggers missing content + outcome review)
    const releasedRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Echoes Yesterday",
        artistName: "M8 Artist",
        genre: "Afro-Soul",
        releaseType: "Single",
        releaseDate: "2025-05-01",
        status: "released",
        coverUrl: "https://cdn.example.test/echoes-cover.jpg",
        audioUrl: "https://cdn.example.test/echoes-master.mp3",
      },
    });
    assert.equal(releasedRes.status, 201);
    const releasedId = releasedRes.json.release.id;

    const intel1 = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: ownerToken,
    });
    assert.equal(intel1.status, 200);
    const data1 = intel1.json.intelligence;

    // Strict provenance checks
    assert.equal(data1.progress.verifiedExternal.connectedProvidersCount, 0);
    assert.ok(
      data1.progress.unavailable.some((u: any) =>
        String(u.metric).toLowerCase().includes("dsp stream")
      )
    );
    assert.equal(data1.progress.artistEntered.releasesWithOutcomesLogged, 0);

    // Grounded next action rules firing
    const actionIds1 = data1.nextActions.map((a: any) => a.id);
    assert.ok(actionIds1.some((id: string) => id.startsWith("na_overdue_milestone_")));
    assert.ok(actionIds1.includes(`na_goal_no_milestones_${activeGoalId}`));
    assert.ok(actionIds1.includes(`na_release_no_content_${releasedId}`));
    assert.ok(actionIds1.includes(`na_release_outcome_review_${releasedId}`));
    assert.ok(actionIds1.includes("na_incomplete_artist_dna"));

    const releasedConn1 = data1.releaseConnections.find((r: any) => r.releaseId === releasedId);
    assert.ok(releasedConn1);
    assert.equal(releasedConn1.connectedCreative.coverReady, true);
    assert.equal(releasedConn1.connectedCreative.masterAudioCount, 1);
    assert.equal(releasedConn1.recordedOutcomes.hasArtistEnteredOutcomes, false);
    assert.ok(releasedConn1.outcomeNextStep.title.toLowerCase().includes("record"));

    // Now record artist-entered release outcomes & link career goal
    const outcomeSave = await apiFetch(
      `/api/workspaces/${workspaceId}/releases/${releasedId}/growth-plan`,
      {
        method: "PUT",
        token: ownerToken,
        body: {
          careerGoalId: activeGoalId,
          actualOutcomeNotes: "Acoustic clip drove the strongest fan replies.",
          actualReachSummary: {
            streamsEntered: 420,
            preSavesEntered: 18,
            playlistAddsEntered: 2,
            sharesEntered: 15,
          },
        },
      }
    );
    assert.equal(outcomeSave.status, 200);

    const intel2 = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, {
      token: ownerToken,
    });
    assert.equal(intel2.status, 200);
    const data2 = intel2.json.intelligence;

    assert.equal(data2.progress.artistEntered.releasesWithOutcomesLogged, 1);
    assert.equal(data2.progress.artistEntered.totalStreamsEntered, 420);
    assert.ok(!data2.nextActions.some((a: any) => a.id === `na_release_outcome_review_${releasedId}`));

    const releasedConn2 = data2.releaseConnections.find((r: any) => r.releaseId === releasedId);
    assert.equal(releasedConn2.linkedGoal.id, activeGoalId);
    assert.equal(releasedConn2.recordedOutcomes.hasArtistEnteredOutcomes, true);
    assert.equal(releasedConn2.recordedOutcomes.streamsEntered, 420);
    assert.ok(releasedConn2.outcomeNextStep.reason.includes("420"));
  });
});
