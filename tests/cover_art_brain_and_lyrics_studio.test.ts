import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-cab-lyrics-"));
const tempDbPath = path.join(tempDir, "cab_lyrics_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "release_covers");
const tempArtworkDir = path.join(tempDir, "artist_artwork_private");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "false";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "cab_lyrics_test_signing_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "ops-admin-cab@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "CabLyricsSuperPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

import {
  CANONICAL_VISUAL_FAMILIES,
  LEGACY_ARTWORK_STYLE_ALIASES,
  isPhotoCompositeArchivedId,
  resolveCanonicalDirectionId,
} from "../src/data/canonicalArtworkRegistry";
import {
  analyzeLyricIntelligence,
  exportLyricsCsv,
  exportLyricsLrc,
  exportLyricsSrt,
  exportLyricsTxt,
  exportLyricsVtt,
  parseStructuredSections,
  resolveOverallTimingStatus,
  serializeStructuredSections,
} from "../src/utils/lyricsIntelligence";

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let cabService: typeof import("../server/ai/coverArtBrainService");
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
    workspaceId: res.json.workspaces[0].id as string,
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

describe("COVER ART BRAIN UNIFICATION + PROFESSIONAL LYRICS STUDIO", () => {
  before(async () => {
    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    cabService = await import("../server/ai/coverArtBrainService");

    const { createApiApp } = await import("../server/app");
    const app = await createApiApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  beforeEach(async () => {
    if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    resetRateLimitBuckets();
  });

  after(() => {
    if (server) server.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("organizes illustrated directions into 5 canonical visual families and archives 10 photo-composite presets", () => {
    assert.equal(CANONICAL_VISUAL_FAMILIES.length, 5);
    assert.deepEqual(
      CANONICAL_VISUAL_FAMILIES.map((f) => f.name),
      [
        "Character Illustration",
        "Graphic Novel",
        "Pen & Ink",
        "Surreal Illustration",
        "Street Illustration",
      ]
    );

    const artistRegistry = cabService.getCanonicalStyleRegistry({
      includeArchivedPhotoComposite: false,
    });
    assert.equal(artistRegistry.counts.activeIdentityDirections, 15);
    assert.equal(artistRegistry.counts.activeReleaseDirections, 5);
    assert.equal(artistRegistry.counts.archivedPhotoCompositePresets, 10);
    assert.equal(artistRegistry.counts.archivedPhotoCompositeDirections, 3);
    assert.ok(
      artistRegistry.allActiveDirections.every((d) => d.status === "active" && d.artistFacing)
    );

    // Alias mapping resolves old presets cleanly without breaking historical IDs
    assert.equal(resolveCanonicalDirectionId("cartoon-block-sunset"), "underground-hip-hop-art");
    assert.equal(resolveCanonicalDirectionId("cartoon-charcoal-throne"), "hand-inked-underground");
    assert.equal(resolveCanonicalDirectionId("cartoon-lounge-sofa"), "narrative-hip-hop-comic");
    assert.equal(resolveCanonicalDirectionId("comic_stipple"), "hand-inked-comic-style");
    assert.ok(isPhotoCompositeArchivedId("golden-aura-portrait"));
    assert.ok(Object.keys(LEGACY_ARTWORK_STYLE_ALIASES).length >= 50);
  });

  it("fixes direction override drift so Admin updates govern Artist Cover Art Brain overview", async () => {
    const artist = await signupArtist("artist-drift@keedohub.test", "Tobi Nova");
    const adminToken = await loginAdmin();

    const updateRes = await apiFetch("/api/admin/artwork-studio/directions/narrative-hip-hop-comic", {
      method: "PUT",
      token: adminToken,
      body: { tagline: "Unified Central Brain Tagline Check" },
    });
    assert.equal(updateRes.status, 200);

    const overviewRes = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/overview`,
      { token: artist.token }
    );
    assert.equal(overviewRes.status, 200);
    const syncedDir = overviewRes.json.visualIdentityDirections.find(
      (d: any) => d.id === "narrative-hip-hop-comic"
    );
    assert.ok(syncedDir, "Canonical direction must exist on artist overview");
    assert.equal(syncedDir.description, "Unified Central Brain Tagline Check");
    assert.equal(overviewRes.json.visualFamilies.length, 5);
    // Archived photo-composite directions must NOT appear in illustrated-first artist overview
    assert.ok(
      !overviewRes.json.directions.some((d: any) => d.id === "editorial-portrait-cover"),
      "Archived photo-composite direction should be hidden from illustrated-first artist overview"
    );
  });

  it("enforces RBAC & tenant isolation on structured artwork reference knowledge and deterministic retrieval", async () => {
    const artistA = await signupArtist("artist-a-ref@keedohub.test", "Artist A");
    const artistB = await signupArtist("artist-b-ref@keedohub.test", "Artist B");
    const adminToken = await loginAdmin();

    // Artists cannot access admin registry or reference creation
    const deniedAdmin = await apiFetch("/api/admin/artwork-brain/registry", { token: artistA.token });
    assert.equal(deniedAdmin.status, 403);
    const deniedCreate = await apiFetch("/api/admin/artwork-brain/references", {
      method: "POST",
      token: artistA.token,
      body: { title: "Unauthorized Ref" },
    });
    assert.equal(deniedCreate.status, 403);

    // Admin creates approved shared style example + private ref for Artist A + unapproved draft
    const sharedRef = await apiFetch("/api/admin/artwork-brain/references", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Crosshatch Lagos Alley Benchmark",
        category: "style_example",
        visualFamily: "street-illustration",
        directionId: "underground-hip-hop-art",
        illustrationTechnique: "dip-pen crosshatching",
        colorLanguage: "amber dusk and deep ink black",
        moodAndAtmosphere: "gritty nocturnal street storytelling",
        tags: ["lagos", "night", "alley", "street"],
        approvalStatus: "approved",
        visibility: "platform_shared",
      },
    });
    assert.equal(sharedRef.status, 201);

    const privateARef = await apiFetch("/api/admin/artwork-brain/references", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Artist A Identity Anchor",
        category: "approved_identity_artwork",
        visualFamily: "street-illustration",
        directionId: "underground-hip-hop-art",
        workspaceId: artistA.workspaceId,
        approvalStatus: "approved",
        visibility: "workspace_private",
      },
    });
    assert.equal(privateARef.status, 201);

    const unapprovedDraft = await apiFetch("/api/admin/artwork-brain/references", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Unapproved Generated Concept",
        category: "generated_concept",
        visualFamily: "street-illustration",
        directionId: "underground-hip-hop-art",
        approvalStatus: "pending",
        visibility: "platform_shared",
      },
    });
    assert.equal(unapprovedDraft.status, 201);

    // Artist B must NOT see Artist A's private identity anchor or unapproved draft
    const retrieveB = await apiFetch(
      `/api/workspaces/${artistB.workspaceId}/intelligence/artwork-references/retrieve`,
      {
        method: "POST",
        token: artistB.token,
        body: {
          directionId: "underground-hip-hop-art",
          briefText: "midnight lagos street alley storytelling",
          mood: "gritty nocturnal",
        },
      }
    );
    assert.equal(retrieveB.status, 200);
    const idsB = retrieveB.json.references.map((r: any) => r.id);
    assert.ok(idsB.includes(sharedRef.json.reference.id));
    assert.ok(!idsB.includes(privateARef.json.reference.id), "Tenant isolation breach!");
    assert.ok(!idsB.includes(unapprovedDraft.json.reference.id), "Unapproved draft leaked!");
    assert.ok(retrieveB.json.references[0].antiCopyNotice.includes("without copying"));
  });

  it("evaluates honest non-auto-approved QC reports for generated artwork", () => {
    const qc = cabService.evaluateArtworkQcReport({
      width: 1024,
      height: 1024,
      format: "PNG",
      aspectRatio: "1:1",
      hasBrief: true,
      hasApprovedIdentity: false,
      usedReferenceCount: 2,
    });
    assert.equal(qc.autoApproved, false);
    assert.equal(qc.overallStatus, "needs_review");
    assert.equal(qc.checks.length, 9);
    const dims = qc.checks.find((c) => c.id === "dimensions");
    assert.equal(dims?.status, "pass");
    const align = qc.checks.find((c) => c.id === "brief_alignment");
    assert.equal(align?.status, "manual_review");

    const tinyQc = cabService.evaluateArtworkQcReport({
      width: 256,
      height: 256,
      format: "PNG",
      aspectRatio: "1:1",
      hasBrief: true,
      hasApprovedIdentity: true,
      usedReferenceCount: 0,
    });
    assert.equal(tinyQc.autoApproved, false);
    assert.equal(tinyQc.overallStatus, "flagged");
  });

  it("routes Lyric Visuals briefs into the central Cover Art Brain and preserves UTF-8 Nigerian lyrics", async () => {
    const artist = await signupArtist("artist-lyrics@keedohub.test", "Kemi Jay");
    const res = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/intelligence/lyrics-brain/visual-brief`,
      {
        method: "POST",
        token: artist.token,
        body: {
          title: "Èkó After Rain",
          lyricExcerpt: "Ọmọ no wahala, we dey shine under Lagos neon rain",
          visualFormatLabel: "Illustrated Lyric Poster",
          aspectRatio: "4:5",
          directionId: "cartoon-block-sunset", // legacy alias!
        },
      }
    );
    assert.equal(res.status, 201);
    assert.equal(res.json.direction.id, "underground-hip-hop-art");
    assert.equal(res.json.visualFamily.id, "street-illustration");
    assert.equal(res.json.job.approvalStatus, "pending_approval");
  });

  it("keeps estimated BPM timings honestly marked unverified and only marks manually_verified as synced", async () => {
    const artist = await signupArtist("artist-sync@keedohub.test", "Dara Flow");
    const relRes = await apiFetch(`/api/workspaces/${artist.workspaceId}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Honest Sync Single",
        releaseType: "Single",
        artistName: "Dara Flow",
        genre: "Afrobeats",
        releaseDate: "2027-02-14",
        coverUrl: "https://cdn.example.com/honest-sync-cover.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
      },
    });
    assert.equal(relRes.status, 201, `Create release failed: ${relRes.text}`);
    const releaseId = relRes.json.release?.id || relRes.json.id;

    // Estimated timestamps must NOT set synced: true
    const estSave = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/releases/${releaseId}/lyrics`,
      {
        method: "PUT",
        token: artist.token,
        body: {
          fullText: "[Chorus]\nOmo we dey shine tonight\nNo wahala under neon light",
          status: "draft",
          timingStatus: "estimated",
          lines: [
            { timeMs: 2000, timeFormatted: "00:02.00", text: "Omo we dey shine tonight", section: "Chorus", timingStatus: "estimated" },
            { timeMs: 5000, timeFormatted: "00:05.00", text: "No wahala under neon light", section: "Chorus", timingStatus: "estimated" },
          ],
          versions: [
            {
              id: "v1",
              label: "Draft v1",
              rawLyrics: "[Chorus]\nOmo we dey shine tonight\nNo wahala under neon light",
              status: "draft",
              timingStatus: "estimated",
              createdAt: new Date().toISOString(),
              source: "manual",
            },
          ],
        },
      }
    );
    assert.equal(estSave.status, 200, `estSave failed: ${estSave.text}`);
    assert.equal(estSave.json.release.lyrics.synced, false);
    assert.equal(estSave.json.release.lyrics.timingStatus, "estimated");
    assert.equal(estSave.json.release.lyrics.status, "draft");
    assert.equal(estSave.json.release.lyrics.versions.length, 1);

    // Manually verified timestamps mark synced: true
    const verSave = await apiFetch(
      `/api/workspaces/${artist.workspaceId}/releases/${releaseId}/lyrics`,
      {
        method: "PUT",
        token: artist.token,
        body: {
          fullText: "[Chorus]\nOmo we dey shine tonight\nNo wahala under neon light",
          status: "final",
          timingStatus: "manually_verified",
          lines: [
            { timeMs: 2150, timeFormatted: "00:02.15", text: "Omo we dey shine tonight", section: "Chorus", timingStatus: "manually_verified" },
            { timeMs: 5400, timeFormatted: "00:05.40", text: "No wahala under neon light", section: "Chorus", timingStatus: "manually_verified" },
          ],
        },
      }
    );
    assert.equal(verSave.status, 200, `verSave failed: ${verSave.text}`);
    assert.equal(verSave.json.release.lyrics.synced, true);
    assert.equal(verSave.json.release.lyrics.timingStatus, "manually_verified");
    assert.equal(verSave.json.release.lyrics.status, "final");
  });

  it("analyzes multilingual Nigerian lyrics honestly and exports UTF-8 TXT, LRC, SRT, VTT, and CSV", () => {
    const raw = `[Verse 1]
Ọmọ abeg no wahala when the midnight rain fall
We sabi the road through Lagos shadow and concrete wall
Chineke bless the hustle, gaskiya we stand tall
Ifé and golden light, we answer every call`;

    const sections = parseStructuredSections(raw);
    assert.equal(sections.length, 1);
    assert.equal(sections[0].type, "verse");
    assert.equal(serializeStructuredSections(sections).includes("Ọmọ"), true);

    const lines = sections[0].lines.map((text, idx) => ({
      id: `l_${idx}`,
      text,
      section: sections[0].label,
      timeMs: idx * 3000,
      timingStatus: "estimated" as const,
    }));

    const intel = analyzeLyricIntelligence(lines);
    assert.equal(intel.analysisMethod, "deterministic_text_heuristic");
    assert.ok(intel.confidenceNote.includes("not true phonetic transcription"));
    assert.ok(intel.languageProfile.codeSwitchingDetected);
    assert.ok(intel.languageProfile.languages.includes("Nigerian Pidgin"));
    assert.ok(intel.languageProfile.languages.includes("Yoruba"));
    assert.ok(intel.languageProfile.languages.includes("Igbo"));
    assert.ok(intel.languageProfile.languages.includes("Hausa"));
    // No grammar/spelling errors flagged for Nigerian languages
    assert.ok(
      intel.inconsistencies.every((m) => !/spelling|grammar|incorrect/i.test(m))
    );
    assert.ok(intel.imageryLineCount >= 2);

    const status = resolveOverallTimingStatus(lines);
    assert.equal(status, "estimated");

    const txt = exportLyricsTxt({ title: "Èkó Rain", artistName: "Kemi", rawLyrics: raw, status: "draft" });
    const lrc = exportLyricsLrc({ title: "Èkó Rain", artistName: "Kemi", lines, timingStatus: status });
    const srt = exportLyricsSrt({ lines, timingStatus: status });
    const vtt = exportLyricsVtt({ title: "Èkó Rain", lines, timingStatus: status });
    const csv = exportLyricsCsv({ title: "Èkó Rain", artistName: "Kemi", lines, overallTimingStatus: status });

    assert.ok(txt.includes("Ọmọ") && txt.includes("Chineke"));
    assert.ok(lrc.includes("[kh_timing_status:estimated]") && lrc.includes("do not submit as verified"));
    assert.ok(srt.includes("-->") && srt.includes("Ọmọ"));
    assert.ok(vtt.startsWith("WEBVTT") && vtt.includes("Estimated (Unverified)"));
    assert.ok(csv.startsWith("\uFEFF") && csv.includes("Estimated (Unverified)") && csv.includes(",no,"));
  });
});
