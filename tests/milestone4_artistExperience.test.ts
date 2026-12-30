import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-milestone4-"));
const tempDbPath = path.join(tempDir, "keedohub_db.json");
process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;

test("Milestone 4: Artist Career Journey & Personalized Feed Test Suite", async (t) => {
  const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
  setActiveStore(new JsonStore(tempDbPath));
  const { db } = await import("../server/db");
  await db.initialize();
  const {
    buildArtistCareerJourney,
    buildPersonalizedArtistFeed,
    evaluateAndEmitReturnNudges,
  } = await import("../server/domain/artistExperienceEngine");

  t.after(() => {
    resetActiveStore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const userId = "user_m4_test_" + Date.now();
  const ws = db.createWorkspace(userId, "Test Milestone 4 Artist", "artist", "Indie Soul & Electronic", "Electronic");

  // 1. Initialize onboarding with location and career interests
  const onboardRes = db.initializeOnboardedWorkspace(userId, {
    workspaceId: ws.id,
    identityType: "artist",
    name: "Test Milestone 4 Artist",
    genreOrNiche: "Electronic Soul",
    stage: "Emerging Artist",
    primaryGoal: "Flagship Spotify editorial placement",
    targetAudience: "Indie electronic music fans",
    positioning: "Immersive electronic textures",
    platforms: ["Spotify", "Instagram"],
    location: "Lagos / London",
    careerInterests: ["Release Campaigns", "Playlist Pitching", "Fan Community"],
    enablePublicHub: true,
  });

  assert.strictEqual(onboardRes.workspace.id, ws.id);
  assert.strictEqual(onboardRes.workspace.settings.location, "Lagos / London");

  // 2. Evaluate Career Journey
  const journey = buildArtistCareerJourney(db, ws.id);
  assert.ok(journey, "Career journey should be generated");
  assert.strictEqual(journey.artistName, "Test Milestone 4 Artist");
  assert.strictEqual(journey.dimensions.length, 10, "Should have exactly 10 career dimensions");
  assert.ok(journey.overallCompletionPct >= 0, "Should compute overall career journey completion");

  // 3. Register a release to advance release prep dimension
  const release = db.createRelease(ws.id, {
    title: "Midnight Signal",
    artistName: "Test Milestone 4 Artist",
    releaseType: "Single",
    genre: "Electronic Soul",
    releaseDate: new Date(Date.now() + 10 * 86400000).toISOString().split("T")[0],
    status: "planning",
    targetPlatforms: ["Spotify"],
    phases: [],
    checklist: [],
    narrative: "Launch single rollout",
  });
  assert.ok(release.id);

  // 4. Evaluate Personalized Artist Feed
  const feed = buildPersonalizedArtistFeed(db, ws.id, userId, { category: "all" });
  assert.ok(feed, "Feed response should be generated");
  assert.strictEqual(feed.workspaceId, ws.id);
  assert.strictEqual(feed.matchingProfile.genre, "Electronic Soul");
  assert.ok(Array.isArray(feed.items), "Feed items should be an array");

  // Verify at least one opportunity or prompt is present
  assert.ok(feed.items.length > 0, "Feed should contain matched items or action prompts");

  // 5. Test feed bookmark / save toggle
  const firstItem = feed.items[0];
  const savedList = db.setFeedItemSaved(ws.id, firstItem.id, true);
  assert.ok(savedList.includes(firstItem.id), "Feed item should be saved");

  // 6. Test contextual return nudge evaluation
  const nudgeResult = evaluateAndEmitReturnNudges(db, ws.id, userId);
  assert.ok(nudgeResult, "Return nudges result object should be returned");
});
