import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-wave1-"));
const tempDbPath = path.join(tempDir, "wave1_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "wave1_test_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "superadmin.w1@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Wave1SuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

const { JsonStore, setActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const { createApiApp } = await import("../server/app");
const { resetRateLimitBuckets } = await import("../server/security/guards");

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

describe("Wave 1 — Artist Growth Engine (Releases, Content Momentum & Grounded Intel)", () => {
  let artistToken = "";
  let workspaceId = "";
  let releaseId = "";
  let contentId = "";

  before(async () => {
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const app = createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const signup = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "artist.w1@keedohub.test",
        password: "Wave1ArtistPassword!9",
        fullName: "Adaeze Sounds",
        workspaceName: "Adaeze Studio",
        identityType: "artist",
      },
    });
    assert.equal(signup.status, 201);
    artistToken = signup.json.token;
    workspaceId = signup.json.workspaces[0].id;

    const relRes = await apiFetch(`/api/workspaces/${workspaceId}/releases`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "Midnight Lagos",
        artistName: "Adaeze Sounds",
        releaseType: "Single",
        genre: "Afrobeats",
        releaseDate: "2026-12-28",
        coverUrl: "https://cdn.example.test/wave1-midnight-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201);
    releaseId = relRes.json.release.id;
    await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/blueprint`, {
      method: "PUT",
      token: artistToken,
      body: { publicEnabled: true, publicSlug: "midnight-lagos-w1" },
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("saves Release Growth Plan, A/B experiments, and artist-entered reach summary", async () => {
    const res = await apiFetch(`/api/workspaces/${workspaceId}/releases/${releaseId}/growth-plan`, {
      method: "PUT",
      token: artistToken,
      body: {
        targetAudiencePersona: "Afro-fusion listeners in Lagos & London",
        primaryGoal: "Drive 1,000 pre-saves and direct fan email signups",
        keyThemes: ["Late-night drive", "Acoustic percussion"],
        coreHooks: ["Snippet from chorus bridge", "Live drum recording POV"],
        channels: ["Instagram Reels", "TikTok", "Direct Fan List"],
        actualReachSummary: {
          streamsEntered: 4200,
          preSavesEntered: 310,
          playlistAddsEntered: 18,
          sharesEntered: 95,
        },
        experiments: [
          {
            title: "Hook Test: Chorus vs Verse",
            hypothesis: "Chorus percussion drop holds retention longer",
            variantA: "Chorus acoustic loop",
            variantB: "Verse studio lyric card",
            status: "running",
          },
        ],
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.growthPlan.actualReachSummary.streamsEntered, 4200);
    assert.equal(res.json.growthPlan.actualReachSummary.entrySource, "artist_entered");
    assert.equal(res.json.growthPlan.experiments.length, 1);
    assert.equal(res.json.growthPlan.experiments[0].title, "Hook Test: Chorus vs Verse");
  });

  it("enforces http(s) publicationUrl validation and stores published/archived content with artist-entered outcomes", async () => {
    // Reject unsafe javascript: URL
    const badRes = await apiFetch(`/api/workspaces/${workspaceId}/content-items`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "=CMD|'/C calc'!A0",
        platform: "Instagram Reels",
        status: "published",
        publicationUrl: "javascript:alert(1)",
      },
    });
    assert.equal(badRes.status, 400);

    // Create valid published content item with formula-like title to test CSV neutralization later
    const createRes = await apiFetch(`/api/workspaces/${workspaceId}/content-items`, {
      method: "POST",
      token: artistToken,
      body: {
        title: "=SUM(1,2) Midnight Studio Hook",
        platform: "TikTok",
        platformFormat: "9:16 Vertical Studio Clip",
        contentType: "Short Video",
        hook: "How we layered the talking drum on Midnight Lagos",
        status: "published",
        releaseId,
        publicationUrl: "https://www.tiktok.com/@adaeze/video/123456",
        publishedAt: "2026-12-10",
        performanceLog: {
          views: 8500,
          likes: 920,
          saves: 310,
          clicks: 140,
          shares: 75,
        },
      },
    });
    assert.equal(createRes.status, 201);
    contentId = createRes.json.contentItem.id;
    assert.equal(createRes.json.contentItem.status, "published");
    assert.equal(createRes.json.contentItem.performanceLog.entrySource, "artist_entered");
    assert.equal(createRes.json.contentItem.performanceLog.views, 8500);

    // Archive transition works
    const archRes = await apiFetch(`/api/workspaces/${workspaceId}/content-items/${contentId}`, {
      method: "PUT",
      token: artistToken,
      body: { status: "archived" },
    });
    assert.equal(archRes.status, 200);
    assert.equal(archRes.json.contentItem.status, "archived");
  });

  it("exports formula-safe CSV and Markdown content schedule", async () => {
    const csvRes = await apiFetch(`/api/workspaces/${workspaceId}/content-items/export?format=csv`, {
      token: artistToken,
    });
    assert.equal(csvRes.status, 200);
    // Formula neutralization prepends single quote before leading =
    assert.match(csvRes.text, /'=SUM\(1,2\) Midnight Studio Hook/);

    const mdRes = await apiFetch(`/api/workspaces/${workspaceId}/content-items/export?format=markdown`, {
      token: artistToken,
    });
    assert.equal(mdRes.status, 200);
    assert.match(mdRes.text, /# .* Content & Promotion Plan/);
    assert.match(mdRes.text, /Midnight Studio Hook/);
  });

  it("returns deterministic grounded Growth Overview without GEMINI_API_KEY and persists recommendation status", async () => {
    const ovRes = await apiFetch(`/api/workspaces/${workspaceId}/growth/overview`, {
      token: artistToken,
    });
    assert.equal(ovRes.status, 200);
    const ov = ovRes.json.overview;
    assert.equal(ov.intelligenceSource, "deterministic");
    assert.equal(ov.contentReadiness.totalArtistEnteredViews, 8500);
    assert.ok(Array.isArray(ov.timingGuidance) && ov.timingGuidance.length >= 3);
    assert.ok(Array.isArray(ov.recommendations) && ov.recommendations.length > 0);
    assert.equal(ov.recommendations[0].source, "deterministic");

    const recId = ov.recommendations[0].id;
    const statusRes = await apiFetch(
      `/api/workspaces/${workspaceId}/growth/recommendations/${encodeURIComponent(recId)}/status`,
      {
        method: "POST",
        token: artistToken,
        body: { status: "completed" },
      }
    );
    assert.equal(statusRes.status, 200);

    const ovAfter = await apiFetch(`/api/workspaces/${workspaceId}/growth/overview`, {
      token: artistToken,
    });
    const matched = ovAfter.json.overview.recommendations.find((r: any) => r.id === recId);
    assert.equal(matched?.status, "completed");
  });
});
