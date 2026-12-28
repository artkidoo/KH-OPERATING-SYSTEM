import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  getLifecycleInfo,
  getReleaseReadinessProgress,
} from "../src/components/workspace/ReleasesView";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-cleanup-test-"));
const tempDbPath = path.join(tempDir, "cleanup_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "cleanup_test_signing_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-cleanup@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "CleanupSuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any; text: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function signupArtist(email: string, name: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidPassword!2026",
      fullName: name,
      identityType: "artist",
      workspaceName: `${name} Studio`,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    workspace: res.json.workspaces[0] as { id: string; name: string },
  };
}

async function loginAdmin() {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200, `Admin login failed: ${res.text}`);
  return res.json.token as string;
}

describe("KEEDOHUB ARTIST OS WORKSPACE CLEANUP & REFINEMENT", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Release readiness never reports Ready when Master Audio, Cover Artwork, or Release Date is missing", () => {
    const baseRelease: any = {
      id: "rel_test_1",
      workspaceId: "ws_1",
      title: "ENU WIRE",
      artistName: "Artist One",
      releaseType: "single",
      status: "ready",
      releaseDate: "2026-08-01",
      tracks: [],
    };

    const missingCoverAndAudio = getLifecycleInfo(baseRelease, []);
    assert.notEqual(missingCoverAndAudio.label, "Ready");
    assert.equal(missingCoverAndAudio.label, "Needs Cover");

    const coverOnly = getLifecycleInfo(
      { ...baseRelease, coverUrl: "/uploads/covers/enu.png" },
      []
    );
    assert.equal(coverOnly.label, "Needs Audio");

    const missingDate = getLifecycleInfo(
      {
        ...baseRelease,
        coverUrl: "/uploads/covers/enu.png",
        releaseDate: "",
        tracks: [{ id: "trk_1", title: "ENU WIRE", audioUrl: "/audio/enu.wav" }],
      },
      []
    );
    assert.equal(missingDate.label, "Draft");

    const completeReady = getLifecycleInfo(
      {
        ...baseRelease,
        coverUrl: "/uploads/covers/enu.png",
        tracks: [{ id: "trk_1", title: "ENU WIRE", audioUrl: "/audio/enu.wav" }],
      },
      []
    );
    assert.equal(completeReady.label, "Ready");

    const progressIncomplete = getReleaseReadinessProgress(baseRelease, []);
    assert.equal(progressIncomplete.completed < progressIncomplete.total, true);
    assert.equal(progressIncomplete.pct < 100, true);
  });

  it("2. Primary & Secondary Genres sync from Artist DNA to new/active releases and Opportunities matching", async () => {
    const { token, workspace } = await signupArtist("genre-sync@keedohub.test", "Kelechi");
    const adminToken = await loginAdmin();

    // Create two published opportunities (one Afro-Fusion, one Jazz)
    const afroOpp = await apiFetch("/api/admin/growth/opportunities", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Afro-Fusion Editorial Showcase",
        opportunityType: "showcase",
        organizer: "Lagos Soundstage",
        summary: "Curated live showcase for emerging Afro-Fusion and Alté vocalists.",
        genres: ["Afro-Fusion", "Alté"],
        applicationUrl: "https://example.com/afro-showcase",
        verified: true,
        status: "published",
      },
    });
    assert.equal(afroOpp.status, 201, afroOpp.text);

    const jazzOpp = await apiFetch("/api/admin/growth/opportunities", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Midnight Jazz Quartet Fellowship",
        opportunityType: "grant",
        organizer: "Blue Note Fund",
        summary: "Annual fellowship supporting instrumental jazz quartets.",
        genres: ["Jazz"],
        applicationUrl: "https://example.com/jazz-fellowship",
        verified: true,
        status: "published",
      },
    });
    assert.equal(jazzOpp.status, 201, jazzOpp.text);

    // Update Artist DNA genres
    const dnaRes = await apiFetch(`/api/workspaces/${workspace.id}/artist-dna`, {
      method: "PUT",
      token,
      body: {
        stageName: "Kelechi",
        primaryGenre: "Afro-Fusion",
        secondaryGenres: ["Alté", "R&B"],
        syncGenreToActiveReleases: true,
      },
    });
    assert.equal(dnaRes.status, 200);
    assert.equal(dnaRes.json.artistDNA.primaryGenre, "Afro-Fusion");
    assert.deepEqual(dnaRes.json.artistDNA.secondaryGenres, ["Alté", "R&B"]);

    // Creating a release without explicit genre inherits Primary & Secondary genres from Artist DNA
    const createRel = await apiFetch(`/api/workspaces/${workspace.id}/releases`, {
      method: "POST",
      token,
      body: {
        title: "ENU WIRE",
        releaseType: "single",
        releaseDate: "2026-09-15",
        coverUrl: "https://cdn.example.test/enu-wire-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(createRel.status, 201, createRel.text);
    assert.equal(createRel.json.release.primaryGenre, "Afro-Fusion");
    assert.equal(createRel.json.release.genre, "Afro-Fusion");
    assert.deepEqual(createRel.json.release.secondaryGenres, ["Alté", "R&B"]);

    // Updating Artist DNA primaryGenre with syncGenreToActiveReleases syncs active releases
    const resyncRes = await apiFetch(`/api/workspaces/${workspace.id}/artist-dna`, {
      method: "PUT",
      token,
      body: {
        primaryGenre: "Alté",
        secondaryGenres: ["Afro-Fusion"],
        syncGenreToActiveReleases: true,
        forceSyncGenres: true,
      },
    });
    assert.equal(resyncRes.status, 200);

    const listRel = await apiFetch(`/api/workspaces/${workspace.id}/releases`, { token });
    const syncedEnu = (listRel.json.releases || []).find((r: any) => r.title === "ENU WIRE");
    assert.equal(syncedEnu.primaryGenre, "Alté");
    assert.deepEqual(syncedEnu.secondaryGenres, ["Afro-Fusion"]);

    // Opportunities scoring boosts matching Afro-Fusion / Alté opportunity over Jazz
    const oppsRes = await apiFetch(`/api/workspaces/${workspace.id}/opportunities?type=all`, { token });
    assert.equal(oppsRes.status, 200);
    const items = oppsRes.json.opportunities || [];
    const matchedAfro = items.find((o: any) => o.title === "Afro-Fusion Editorial Showcase");
    const unmatchedJazz = items.find((o: any) => o.title === "Midnight Jazz Quartet Fellowship");
    assert.ok(matchedAfro);
    assert.ok(unmatchedJazz);
    assert.ok(matchedAfro.matchScore > unmatchedJazz.matchScore);
  });

  it("3. UI structural invariants preserve thumbnails, hide public marketing chrome in workspace, and streamline Documents/Vault", () => {
    const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

    const headerSrc = read("src/components/Header.tsx");
    assert.ok(headerSrc.includes("{!isWorkspaceTab(activeTab) && ("));
    assert.ok(headerSrc.includes('aria-label="Public navigation"'));

    const creativeDeptSrc = read("src/components/workspace/CreativeDepartmentView.tsx");
    assert.equal(creativeDeptSrc.includes("animate-ping"), false);
    assert.ok(creativeDeptSrc.includes("ReleasesView"));
    assert.ok(creativeDeptSrc.includes("ArtistContentStudioView"));
    assert.ok(creativeDeptSrc.includes("ArtistOpportunitiesPanel"));

    const vaultSrc = read("src/components/workspace/ArtistContentStudioView.tsx");
    assert.ok(vaultSrc.includes("Artist Presence Studio"));
    assert.ok(vaultSrc.includes("My Plan"));
    assert.ok(vaultSrc.includes("Creative Lab"));
    assert.ok(vaultSrc.includes("My Content"));
    assert.ok(vaultSrc.includes("Publishing Desk"));

    const docsSrc = read("src/components/workspace/DocumentsHub.tsx");
    assert.ok(docsSrc.includes("Artist Identity"));
    assert.ok(docsSrc.includes("Release Press Kits"));
    assert.equal(docsSrc.includes("setScopeFilter"), false);

    const kitSrc = read("src/components/workspace/ReleaseCampaignKitPanel.tsx");
    assert.ok(kitSrc.includes("Locked — Pending Admin Approval"));
    assert.ok(kitSrc.includes("BundlePackThumbnail"));

    const dnaSrc = read("src/components/workspace/ArtistProfileView.tsx");
    const builderSrc = read("src/components/workspace/ReleaseBuilder.tsx");
    const releasesSrc = read("src/components/workspace/ReleasesView.tsx");
    assert.ok(dnaSrc.includes("GenreSelector"));
    assert.ok(builderSrc.includes("GenreSelector"));
    assert.ok(releasesSrc.includes("GenreSelector"));
  });
});
