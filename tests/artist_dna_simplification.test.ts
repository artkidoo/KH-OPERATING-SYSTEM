import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-artist-dna-test-"));
const tempDbPath = path.join(tempDir, "test_artist_dna_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-dna@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "SuperStrongAdminPassword!123";
process.env.AUTH_RATE_LIMIT_PER_MIN = "500";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;

let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; headers: Headers; json: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json };
}

async function resetTestDatabase() {
  if (fs.existsSync(tempDbPath)) {
    fs.unlinkSync(tempDbPath);
  }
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
  assert.equal(res.status, 201, `Artist signup failed: ${JSON.stringify(res.json)}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; identityType: string; name: string },
  };
}

describe("Artist DNA Simplification — Single Central Profile & Downstream Reuse", () => {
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
    const app = createApiApp();

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await db.shutdown();
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("1. Onboarding seeds canonical Artist DNA (including careerStage & stageName) and initial release without duplication", async () => {
    const artist = await signupArtist("dna-onboard@keedohub.test", "Kora Vance");
    const wsId = artist.workspace.id;

    const initRes = await apiFetch("/api/onboarding/initialize", {
      method: "POST",
      token: artist.token,
      body: {
        workspaceId: wsId,
        identityType: "artist",
        name: "KORA",
        genreOrNiche: "Alt-R&B",
        stage: "Growing Fanbase",
        primaryGoal: "Release a 4-track EP with unified visual storytelling",
        targetAudience: "Independent neo-soul and electronic listeners in Lagos and London",
        positioning: "Intimate analog vocal textures with nocturnal urban cinema.",
        platforms: ["Spotify", "Apple Music", "Instagram"],
        upcomingRelease: {
          title: "Midnight Harbour",
          format: "EP",
          releaseDate: "2027-07-01",
        },
      },
    });
    assert.equal(initRes.status, 200, `Onboarding initialize failed: ${JSON.stringify(initRes.json)}`);

    const dnaRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, { token: artist.token });
    assert.equal(dnaRes.status, 200);
    const dna = dnaRes.json.artistDNA;
    assert.equal(dna.stageName, "KORA");
    assert.equal(dna.genre, "Alt-R&B");
    assert.equal(dna.careerStage, "Growing Fanbase");
    assert.equal(dna.goals, "Release a 4-track EP with unified visual storytelling");
    assert.equal(dna.audienceDemographics, "Independent neo-soul and electronic listeners in Lagos and London");
    assert.equal(dna.bio, "Intimate analog vocal textures with nocturnal urban cinema.");
    assert.deepEqual(dna.targetPlatforms, ["Spotify", "Apple Music", "Instagram"]);

    const releasesRes = await apiFetch(`/api/workspaces/${wsId}/releases`, { token: artist.token });
    assert.equal(releasesRes.status, 200);
    assert.equal(releasesRes.json.releases.length, 1);
    assert.equal(releasesRes.json.releases[0].title, "Midnight Harbour");
    assert.equal(releasesRes.json.releases[0].artistName, "KORA");
    assert.equal(releasesRes.json.releases[0].genre, "Alt-R&B");
  });

  it("2. Saves, reloads, and clears optional fields cleanly via PUT & PATCH while preserving legacy aliases", async () => {
    const artist = await signupArtist("dna-edit@keedohub.test", "Tobi Sol");
    const wsId = artist.workspace.id;

    // Seed with legacy fields via PATCH to simulate older records
    const legacyPatch = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PATCH",
      token: artist.token,
      body: {
        artistIdentity: "Tobi Sol Project",
        story: "Legacy story kept intact for backward compatibility.",
        soundDescription: "Warm analog percussion and brass",
        visualDirection: "Sun-bleached film photography",
        preferredColours: { primary: "#DC2626", secondary: "#111318", accent: "#F59E0B" },
        thingsToAvoid: ["Neon clutter", "Over-compressed masters"],
      },
    });
    assert.equal(legacyPatch.status, 200);
    assert.equal(legacyPatch.json.artistDNA.artistIdentity, "Tobi Sol Project");
    assert.equal(legacyPatch.json.artistDNA.story, "Legacy story kept intact for backward compatibility.");

    // Save consolidated Artist DNA payload from the simplified editor via PUT
    const putRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "TOBI SOL",
        artistName: "Tobi Sol Project",
        genre: "Afro-Fusion",
        subgenre: "Analog Highlife Soul",
        location: "Lagos, Nigeria",
        careerStage: "Established Independent",
        audienceDemographics: "Diaspora vinyl and live-session fans",
        goals: "Book 12 European summer festival dates",
        bio: "Lagos-born multi-instrumentalist blending highlife brass with intimate soul songwriting.",
        website: "https://tobisol.example.com",
        socialLinks: { instagram: "https://instagram.com/tobisol", tiktok: "@tobisol" },
        streamingLinks: { spotify: "https://open.spotify.com/artist/tobisol" },
        creativeDirection: {
          visualMood: "Analog Documentary",
          typographyCharacter: "Editorial Serif",
          preferredImagery: "35mm daylight portraits with warm grain",
          directionNotes: "35mm daylight portraits with warm grain",
          references: ["https://cdn.example.com/mood-1.jpg"],
        },
        allowPerReleaseVisualOverride: true,
        rolloutPace: "balanced",
        preferredReleaseStyle: "single",
        publicEnabled: true,
        publicSlug: "tobi-sol-live",
        supportCta: { label: "Pre-Save LP", url: "https://tobisol.example.com/presave" },
        openToCollaborations: true,
        collaborationRoles: ["Producer", "Film Director"],
        collaborationNote: "Looking for live horn arrangers and 16mm directors.",
        upcomingShows: [{ date: "2027-08-14", city: "London", venue: "Village Underground" }],
        announcements: [{ title: "Debut LP Mastering Complete", date: "2027-05-01" }],
        featuredLinks: [{ label: "Tour Dates", url: "https://tobisol.example.com/tour" }],
      },
    });
    assert.equal(putRes.status, 200);
    const saved = putRes.json.artistDNA;
    assert.equal(saved.stageName, "TOBI SOL");
    assert.equal(saved.careerStage, "Established Independent");
    assert.equal(saved.creativeDirection.visualMood, "Analog Documentary");
    assert.equal(saved.creativeDirection.typographyCharacter, "Editorial Serif");
    assert.equal(saved.publicSlug, "tobi-sol-live");
    assert.equal(saved.supportCta.label, "Pre-Save LP");
    // Legacy properties remain intact
    assert.deepEqual(saved.preferredColours, { primary: "#DC2626", secondary: "#111318", accent: "#F59E0B" });
    assert.deepEqual(saved.thingsToAvoid, ["Neon clutter", "Over-compressed masters"]);

    // Verify clearing optional fields (publicSlug -> "", supportCta -> null) resets cleanly
    const clearRes = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PATCH",
      token: artist.token,
      body: {
        publicSlug: "",
        supportCta: null,
        publicEnabled: false,
      },
    });
    assert.equal(clearRes.status, 200);
    assert.notEqual(clearRes.json.artistDNA.publicSlug, "tobi-sol-live");
    assert.equal(clearRes.json.artistDNA.supportCta, null);
    assert.equal(clearRes.json.artistDNA.publicEnabled, false);
  });

  it("3. Downstream workflows (Releases, Document Studio, Opportunities, Public Showcase) automatically consume Artist DNA", async () => {
    const artist = await signupArtist("dna-downstream@keedohub.test", "Nia Echo");
    const wsId = artist.workspace.id;

    // Populate single central Artist DNA profile
    const updateDna = await apiFetch(`/api/workspaces/${wsId}/artist-dna`, {
      method: "PUT",
      token: artist.token,
      body: {
        stageName: "NIA ECHO",
        genre: "Electronic Soul",
        subgenre: "Ambient UK Garage",
        location: "Bristol, UK",
        bio: "Bristol producer crafting polyrhythmic electronic soul shaped by dub sound systems and intimate vocals.",
        goals: "Secure sync placements and international showcase slots",
        website: "https://niaecho.example.com",
        socialLinks: { instagram: "https://instagram.com/niaecho" },
        streamingLinks: { spotify: "https://open.spotify.com/artist/niaecho" },
        creativeDirection: {
          visualMood: "Nocturnal Minimal",
          typographyCharacter: "Bold Sans",
          directionNotes: "Monochrome shadow play with subtle amber light leaks",
        },
        publicEnabled: true,
        publicSlug: "nia-echo-official",
      },
    });
    assert.equal(updateDna.status, 200);

    // A. Release creation omitting artistName & genre inherits Artist DNA automatically
    const relRes = await apiFetch(`/api/workspaces/${wsId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Subbass Lanterns",
        releaseType: "single",
        releaseDate: "2027-09-10",
        coverUrl: "https://cdn.example.test/subbass-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201, `Create release failed: ${JSON.stringify(relRes.json)}`);
    assert.equal(relRes.json.release.artistName, "NIA ECHO");
    assert.equal(relRes.json.release.genre, "Electronic Soul");

    // B. Document Catalog resolves unified identityContext from Artist DNA
    const docRes = await apiFetch(`/api/workspaces/${wsId}/document-catalog`, {
      token: artist.token,
    });
    assert.equal(docRes.status, 200, `Document catalog failed: ${JSON.stringify(docRes.json)}`);
    const ctx = docRes.json.identityContext;
    assert.equal(ctx.displayName, "NIA ECHO");
    assert.equal(ctx.sector, "Electronic Soul");
    assert.equal(ctx.address, "Bristol, UK");
    assert.equal(ctx.website, "https://niaecho.example.com");
    assert.equal(ctx.headingFont, "Bold Sans");
    assert.match(ctx.bio, /Bristol producer crafting polyrhythmic electronic soul/);
    assert.match(ctx.highlights || "", /sync placements/i);

    // C. Opportunities readiness derives bio & active release directly from Artist DNA + releases
    const oppRes = await apiFetch(`/api/workspaces/${wsId}/opportunities`, {
      token: artist.token,
    });
    assert.equal(oppRes.status, 200);
    assert.equal(oppRes.json.readiness.hasBio, true);
    assert.equal(oppRes.json.readiness.hasRelease, true);

    // D. Public Showcase reflects Artist DNA public metadata without leaking private workspace records
    const pubRes = await apiFetch("/api/public/artists/nia-echo-official");
    assert.equal(pubRes.status, 200, `Public showcase failed: ${JSON.stringify(pubRes.json)}`);
    assert.equal(pubRes.json.artist.stageName, "NIA ECHO");
    assert.equal(pubRes.json.artist.genre, "Electronic Soul");
    assert.equal(pubRes.json.artist.location, "Bristol, UK");
    assert.equal(pubRes.json.artist.visualMood, "Nocturnal Minimal");
    assert.equal(pubRes.json.artist.releases.length, 0);
  });
});
