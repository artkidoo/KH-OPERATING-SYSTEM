import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-m9-"));
const tempDbPath = path.join(tempDir, "m9.json");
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

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe("Milestone 9 — Growth Action Management & Career Attribution", () => {
  let ownerToken = "";
  let ownerUserId = "";
  let workspaceId = "";
  let outsiderToken = "";
  let outsiderWorkspaceId = "";
  let outsiderGoalId = "";
  let outsiderMilestoneId = "";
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
        email: "m9-artist@keedohub.test",
        password: "ArtistPassword!9",
        fullName: "M9 Artist",
        workspaceName: "M9 Creative Lab",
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
        email: "m9-outsider@keedohub.test",
        password: "ArtistPassword!9",
        fullName: "M9 Outsider",
        workspaceName: "Outsider Lab",
        identityType: "artist",
      },
    });
    assert.equal(outsider.status, 201);
    outsiderToken = outsider.json.token;
    outsiderWorkspaceId = outsider.json.workspaces[0].id;

    const outGoal = await apiFetch(`/api/workspaces/${outsiderWorkspaceId}/analytics/goals`, {
      method: "POST",
      token: outsiderToken,
      body: { title: "Outsider secret career goal", category: "career" },
    });
    assert.equal(outGoal.status, 201);
    outsiderGoalId = outGoal.json.goal.id;

    const outMs = await apiFetch(`/api/workspaces/${outsiderWorkspaceId}/milestones`, {
      method: "POST",
      token: outsiderToken,
      body: { title: "Outsider milestone", targetDate: "2024-01-01", goalId: outsiderGoalId },
    });
    assert.equal(outMs.status, 201);
    outsiderMilestoneId = outMs.json.milestone.id;

    const outRel = await apiFetch(`/api/workspaces/${outsiderWorkspaceId}/releases`, {
      method: "POST",
      token: outsiderToken,
      body: {
        title: "Outsider Track",
        artistName: "M9 Outsider",
        genre: "Soul",
        releaseType: "Single",
        releaseDate: "2027-03-01",
        coverUrl: "https://cdn.example.test/m9-outsider-cover.png",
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

  it("persists action dismissal, respects material condition changes, supports reopen, and prevents duplicates", async () => {
    const intel1 = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(intel1.status, 200);

    const activeIds1 = intel1.json.intelligence.nextActions.map((a: any) => a.id);
    assert.equal(new Set(activeIds1).size, activeIds1.length, "nextActions should never contain duplicate IDs");
    assert.ok(activeIds1.includes("na_incomplete_artist_dna"));

    // Dismiss na_incomplete_artist_dna
    const dismissRes = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_incomplete_artist_dna`,
      { method: "PUT", token: ownerToken, body: { action: "dismiss" } }
    );
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.json.state.status, "dismissed");
    assert.ok(!dismissRes.json.intelligence.nextActions.some((a: any) => a.id === "na_incomplete_artist_dna"));
    assert.ok(
      dismissRes.json.intelligence.managedActions.dismissed.some(
        (a: any) => a.id === "na_incomplete_artist_dna" && a.lifecycleStatus === "dismissed"
      )
    );

    // Subsequent intelligence reads stay dismissed when conditionSignature has not changed
    const intel2 = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(intel2.status, 200);
    assert.ok(!intel2.json.intelligence.nextActions.some((a: any) => a.id === "na_incomplete_artist_dna"));

    // Reopen restores it to active nextActions cleanly
    const reopenRes = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_incomplete_artist_dna`,
      { method: "PUT", token: ownerToken, body: { action: "reopen" } }
    );
    assert.equal(reopenRes.status, 200);
    assert.ok(
      reopenRes.json.intelligence.nextActions.some(
        (a: any) => a.id === "na_incomplete_artist_dna" && a.lifecycleStatus === "reopened"
      )
    );

    // Dismiss again, then materially change Artist DNA (fill bio & primaryGenre while still missing location/mood -> conditionSignature shifts)
    const dismissAgain = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_incomplete_artist_dna`,
      { method: "PUT", token: ownerToken, body: { action: "dismiss" } }
    );
    assert.equal(dismissAgain.status, 200);

    db.updateArtistDNA(workspaceId, {
      artistName: "M9 Artist",
      primaryGenre: "Alt-R&B",
      bio: "Independent nocturnal soul artist based in Toronto.",
    });

    const intel3 = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(intel3.status, 200);
    assert.ok(
      intel3.json.intelligence.nextActions.some((a: any) => a.id === "na_incomplete_artist_dna"),
      "Materially changed conditionSignature should re-evaluate and resurface action"
    );
  });

  it("supports snooze validation, tomorrow/one_week/custom snooze, and auto-reopens expired snoozes", async () => {
    const goalRes = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals`, {
      method: "POST",
      token: ownerToken,
      body: { title: "Launch Q3 acoustic series", category: "live" },
    });
    assert.equal(goalRes.status, 201);
    const goalId = goalRes.json.goal.id;
    const actionId = `na_goal_no_milestones_${goalId}`;

    // Invalid / past snoozedUntil returns 400
    const badPast = await apiFetch(`/api/workspaces/${workspaceId}/growth/next-actions/${actionId}`, {
      method: "PUT",
      token: ownerToken,
      body: { action: "snooze", snoozedUntil: isoDaysFromNow(-1) },
    });
    assert.equal(badPast.status, 400);

    const badMissing = await apiFetch(`/api/workspaces/${workspaceId}/growth/next-actions/${actionId}`, {
      method: "PUT",
      token: ownerToken,
      body: { action: "snooze" },
    });
    assert.equal(badMissing.status, 400);

    // Snooze via one_week preset
    const snoozeWeek = await apiFetch(`/api/workspaces/${workspaceId}/growth/next-actions/${actionId}`, {
      method: "PUT",
      token: ownerToken,
      body: { action: "snooze", snoozePreset: "one_week" },
    });
    assert.equal(snoozeWeek.status, 200);
    assert.equal(snoozeWeek.json.state.snoozedUntil, isoDaysFromNow(7));
    assert.ok(!snoozeWeek.json.intelligence.nextActions.some((a: any) => a.id === actionId));
    assert.ok(
      snoozeWeek.json.intelligence.managedActions.snoozed.some(
        (a: any) => a.id === actionId && a.snoozedUntil === isoDaysFromNow(7)
      )
    );

    // Snooze via custom future date
    const customDate = isoDaysFromNow(10);
    const snoozeCustom = await apiFetch(`/api/workspaces/${workspaceId}/growth/next-actions/${actionId}`, {
      method: "PUT",
      token: ownerToken,
      body: { action: "snooze", snoozedUntil: customDate },
    });
    assert.equal(snoozeCustom.status, 200);
    assert.equal(snoozeCustom.json.state.snoozedUntil, customDate);

    // Simulate expired snooze persisted from yesterday -> GET /intelligence returns it to active queue
    db.upsertGrowthRecommendationState(workspaceId, actionId, "snoozed", ownerUserId, {
      snoozedUntil: isoDaysFromNow(-1),
    });

    const afterExpiry = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(afterExpiry.status, 200);
    assert.ok(
      afterExpiry.json.intelligence.nextActions.some(
        (a: any) => a.id === actionId && a.lifecycleStatus === "reopened"
      ),
      "Expired snooze must automatically return to active nextActions"
    );
    assert.ok(!afterExpiry.json.intelligence.managedActions.snoozed.some((a: any) => a.id === actionId));
  });

  it("completes real milestone actions, rejects fake completion on unresolved state checks (409), and resurfaces if milestone reopens", async () => {
    const blockedCreate = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Velvet Horizon",
        artistName: "M9 Artist",
        genre: "Alt-R&B",
        releaseType: "Single",
        releaseDate: isoDaysFromNow(14),
      },
    });
    assert.equal(blockedCreate.status, 400);
    assert.equal(blockedCreate.json.code, "RELEASE_CORE_ASSETS_REQUIRED");

    const seededCoverlessDraft = db.createRelease(workspaceId, {
      title: "Velvet Horizon",
      artistName: "M9 Artist",
      genre: "Alt-R&B",
      releaseType: "Single",
      releaseDate: isoDaysFromNow(14),
      status: "planning",
    });
    const relId = seededCoverlessDraft.id;

    // Missing cover action cannot be fake-completed while release has no coverUrl
    const fakeComplete = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_release_missing_cover_${relId}`,
      { method: "PUT", token: ownerToken, body: { action: "complete" } }
    );
    assert.equal(fakeComplete.status, 409);

    // Create overdue milestone -> na_overdue_milestone_* IS genuinely completable
    const msRes = await apiFetch(`/api/workspaces/${workspaceId}/milestones`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Submit track metadata to distributor",
        targetDate: isoDaysFromNow(-3),
        releaseId: relId,
        status: "pending",
      },
    });
    assert.equal(msRes.status, 201);
    const msId = msRes.json.milestone.id;
    const msActionId = `na_overdue_milestone_${msId}`;

    const beforeComplete = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(beforeComplete.status, 200);
    const msAction = beforeComplete.json.intelligence.nextActions.find((a: any) => a.id === msActionId);
    assert.ok(msAction);
    assert.equal(msAction.canComplete, true);

    const completeRes = await apiFetch(`/api/workspaces/${workspaceId}/growth/next-actions/${msActionId}`, {
      method: "PUT",
      token: ownerToken,
      body: { action: "complete" },
    });
    assert.equal(completeRes.status, 200);
    assert.ok(!completeRes.json.intelligence.nextActions.some((a: any) => a.id === msActionId));
    assert.ok(
      completeRes.json.intelligence.managedActions.completed.some(
        (a: any) => a.id === msActionId && a.lifecycleStatus === "completed"
      )
    );

    // Underlying milestone record really updated
    const milestonesAfter = await apiFetch(`/api/workspaces/${workspaceId}/milestones`, { token: ownerToken });
    const updatedMs = milestonesAfter.json.milestones.find((m: any) => m.id === msId);
    assert.equal(updatedMs.completed, true);
    assert.equal(updatedMs.status, "achieved");

    // Reopen milestone directly via milestones API -> action returns cleanly to active nextActions
    const reopenMs = await apiFetch(`/api/workspaces/${workspaceId}/milestones/${msId}`, {
      method: "PUT",
      token: ownerToken,
      body: { completed: false, status: "pending" },
    });
    assert.equal(reopenMs.status, 200);

    const afterReopen = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(afterReopen.status, 200);
    assert.ok(afterReopen.json.intelligence.nextActions.some((a: any) => a.id === msActionId));
  });

  it("enforces workspace isolation, artist-only access, and rejects foreign action references", async () => {
    const unauth = await apiFetch(`/api/workspaces/${workspaceId}/growth/next-actions/na_incomplete_artist_dna`, {
      method: "PUT",
      body: { action: "dismiss" },
    });
    assert.equal(unauth.status, 401);

    const crossWs = await apiFetch(`/api/workspaces/${workspaceId}/growth/next-actions/na_incomplete_artist_dna`, {
      method: "PUT",
      token: outsiderToken,
      body: { action: "dismiss" },
    });
    assert.equal(crossWs.status, 403);

    // Foreign release/goal/milestone IDs in owner's workspace return 404
    const foreignRel = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_release_missing_cover_${outsiderReleaseId}`,
      { method: "PUT", token: ownerToken, body: { action: "dismiss" } }
    );
    assert.equal(foreignRel.status, 404);

    const foreignGoal = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_goal_no_milestones_${outsiderGoalId}`,
      { method: "PUT", token: ownerToken, body: { action: "dismiss" } }
    );
    assert.equal(foreignGoal.status, 404);

    const foreignMs = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_overdue_milestone_${outsiderMilestoneId}`,
      { method: "PUT", token: ownerToken, body: { action: "complete" } }
    );
    assert.equal(foreignMs.status, 404);

    // Brand workspace blocked
    const brandWs = db.createWorkspace(ownerUserId, "Brand Workspace M9", "brand");
    const brandRes = await apiFetch(`/api/workspaces/${brandWs.id}/growth/next-actions/na_incomplete_artist_dna`, {
      method: "PUT",
      token: ownerToken,
      body: { action: "dismiss" },
    });
    assert.ok([403, 410].includes(brandRes.status));
  });

  it("attributes linked releases, smart-link clicks, fans, and outcomes strictly to linked goals while isolating unassigned activity and cleaning up deleted entities", async () => {
    // Enable public artist profile slug for fan signup + artist page view tracking
    db.updateArtistDNA(workspaceId, {
      artistName: "M9 Artist",
      stageName: "M9 Artist",
      primaryGenre: "Alt-R&B",
      bio: "Nocturnal soul project.",
      location: "Toronto",
      visualMood: "Obsidian & Signal Red",
      publicEnabled: true,
      publicSlug: "m9-artist-hub",
    });

    // Goal A (linked to Release A)
    const goalARes = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Drive Midnight Echoes smart-link conversion",
        category: "release",
        objectiveArea: "Release Launch",
      },
    });
    assert.equal(goalARes.status, 201);
    const goalAId = goalARes.json.goal.id;

    // Release A (linked to Goal A, public enabled, smart links + outcomes)
    const relARes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Midnight Echoes",
        artistName: "M9 Artist",
        genre: "Alt-R&B",
        releaseType: "Single",
        releaseDate: "2026-01-15",
        status: "released",
        coverUrl: "https://cdn.example.test/midnight-cover.jpg",
        audioUrl: "https://cdn.example.test/midnight-master.mp3",
        smartLinks: {
          spotify: "https://open.spotify.com/track/m9a",
          appleMusic: "https://music.apple.com/album/m9a",
        },
        publicEnabled: true,
        publicSlug: "m9-midnight-echoes",
      },
    });
    assert.equal(relARes.status, 201);
    const relAId = relARes.json.release.id;

    const bpA = await apiFetch(`/api/workspaces/${workspaceId}/releases/${relAId}/blueprint`, {
      method: "PUT",
      token: ownerToken,
      body: {
        smartLinks: {
          spotify: "https://open.spotify.com/track/m9a",
          appleMusic: "https://music.apple.com/album/m9a",
        },
        publicEnabled: true,
        publicSlug: "m9-midnight-echoes",
      },
    });
    assert.equal(bpA.status, 200);

    const linkGoalA = await apiFetch(`/api/workspaces/${workspaceId}/releases/${relAId}/growth-plan`, {
      method: "PUT",
      token: ownerToken,
      body: {
        careerGoalId: goalAId,
        actualOutcomeNotes: "Strong first-week acoustic clip response.",
        actualReachSummary: {
          streamsEntered: 1250,
          preSavesEntered: 44,
          playlistAddsEntered: 3,
          sharesEntered: 29,
        },
      },
    });
    assert.equal(linkGoalA.status, 200);

    // Release B (NOT linked to any goal, public enabled)
    const relBRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: ownerToken,
      body: {
        title: "Unlinked Side B",
        artistName: "M9 Artist",
        genre: "Alt-R&B",
        releaseType: "Single",
        releaseDate: "2026-02-01",
        status: "released",
        coverUrl: "https://cdn.example.test/sideb-cover.jpg",
        audioUrl: "https://cdn.example.test/sideb-master.mp3",
      },
    });
    assert.equal(relBRes.status, 201);
    const relBId = relBRes.json.release.id;

    const bpB = await apiFetch(`/api/workspaces/${workspaceId}/releases/${relBId}/blueprint`, {
      method: "PUT",
      token: ownerToken,
      body: {
        smartLinks: { spotify: "https://open.spotify.com/track/m9b" },
        publicEnabled: true,
        publicSlug: "m9-unlinked-side-b",
      },
    });
    assert.equal(bpB.status, 200);

    // Track real public events for Release A (2 views, 3 smart link clicks, 1 fan opt-in)
    for (let i = 0; i < 2; i++) {
      const ev = await apiFetch("/api/public/growth/track", {
        method: "POST",
        body: { targetType: "release", targetSlug: "m9-midnight-echoes", eventType: "page_view" },
      });
      assert.equal(ev.status, 201);
    }
    for (let i = 0; i < 3; i++) {
      const ev = await apiFetch("/api/public/growth/track", {
        method: "POST",
        body: { targetType: "release", targetSlug: "m9-midnight-echoes", eventType: "smart_link_click", platform: "spotify" },
      });
      assert.equal(ev.status, 201);
    }
    const fanA = await apiFetch("/api/public/artists/m9-artist-hub/fans", {
      method: "POST",
      body: {
        email: "fan-rel-a@example.test",
        name: "Fan A",
        consentMarketing: true,
        releaseId: relAId,
      },
    });
    assert.equal(fanA.status, 201);

    // Track real public events for Unlinked Release B (1 view, 2 smart link clicks) + Artist Hub (1 view, 1 fan opt-in)
    await apiFetch("/api/public/growth/track", {
      method: "POST",
      body: { targetType: "release", targetSlug: "m9-unlinked-side-b", eventType: "page_view" },
    });
    for (let i = 0; i < 2; i++) {
      await apiFetch("/api/public/growth/track", {
        method: "POST",
        body: { targetType: "release", targetSlug: "m9-unlinked-side-b", eventType: "smart_link_click", platform: "spotify" },
      });
    }
    await apiFetch("/api/public/growth/track", {
      method: "POST",
      body: { targetType: "artist", targetSlug: "m9-artist-hub", eventType: "page_view" },
    });
    const fanHub = await apiFetch("/api/public/artists/m9-artist-hub/fans", {
      method: "POST",
      body: {
        email: "fan-hub@example.test",
        name: "Fan Hub",
        consentMarketing: true,
      },
    });
    assert.equal(fanHub.status, 201);

    // Inspect intelligence attribution
    const intelRes = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(intelRes.status, 200);
    const { careerMap } = intelRes.json.intelligence;

    const goalAView = careerMap.goals.find((g: any) => g.goal.id === goalAId);
    assert.ok(goalAView);
    assert.equal(goalAView.linkedReleases.length, 1);
    assert.equal(goalAView.linkedReleases[0].releaseId, relAId);
    assert.equal(goalAView.attribution.linkedReleasesCount, 1);
    assert.equal(goalAView.attribution.activeSmartLinksCount, 3); // 2 DSP links + 1 enabled smart page
    assert.equal(goalAView.attribution.measuredPageViews, 2);
    assert.equal(goalAView.attribution.measuredSmartLinkClicks, 3);
    assert.equal(goalAView.attribution.consentedFanSignups, 1);
    assert.equal(goalAView.attribution.artistEnteredStreams, 1250);
    assert.equal(goalAView.attribution.artistEnteredPreSaves, 44);
    assert.equal(goalAView.attribution.artistEnteredPlaylistAdds, 3);
    assert.equal(goalAView.attribution.releasesWithOutcomesCount, 1);

    // Unlinked Release B + artist hub activity must stay strictly in unassignedActivity (never leaked into Goal A)
    assert.ok(careerMap.unassignedActivity.unassignedReleasesCount >= 1);
    assert.equal(careerMap.unassignedActivity.unassignedPageViews, 2); // 1 Release B + 1 Artist Hub
    assert.equal(careerMap.unassignedActivity.unassignedSmartLinkClicks, 2); // 2 Release B clicks
    assert.equal(careerMap.unassignedActivity.unassignedFanSignups, 1); // 1 Artist Hub fan opt-in

    // Dismiss release-anchored action, then delete Release A & Goal A -> anchored states must be cleaned up
    const dismissRelAction = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_release_no_content_${relAId}`,
      { method: "PUT", token: ownerToken, body: { action: "dismiss" } }
    );
    assert.equal(dismissRelAction.status, 200);

    const dismissGoalAction = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/next-actions/na_goal_no_milestones_${goalAId}`,
      { method: "PUT", token: ownerToken, body: { action: "dismiss" } }
    );
    assert.equal(dismissGoalAction.status, 200);

    const delRelA = await apiFetch(`/api/workspaces/${workspaceId}/releases/${relAId}`, {
      method: "DELETE",
      token: ownerToken,
    });
    assert.equal(delRelA.status, 200);

    const delGoalA = await apiFetch(`/api/workspaces/${workspaceId}/analytics/goals/${goalAId}`, {
      method: "DELETE",
      token: ownerToken,
    });
    assert.equal(delGoalA.status, 200);

    const remainingStates = db.getGrowthRecommendationStates(workspaceId);
    assert.ok(!remainingStates.some((s) => s.recommendationId.includes(relAId)));
    assert.ok(!remainingStates.some((s) => s.recommendationId.includes(goalAId)));

    const intelAfterDel = await apiFetch(`/api/workspaces/${workspaceId}/growth/intelligence`, { token: ownerToken });
    assert.equal(intelAfterDel.status, 200);
    assert.ok(!intelAfterDel.json.intelligence.careerMap.goals.some((g: any) => g.goal.id === goalAId));
  });
});
