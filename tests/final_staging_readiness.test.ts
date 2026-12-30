import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import { execFileSync } from "node:child_process";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-final-readiness-"));
const tempDbPath = path.join(tempDir, "readiness_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
const tempCoverDir = path.join(tempDir, "covers");
const tempArtworkDir = path.join(tempDir, "artist_artwork_private");
const tempObjectDir = path.join(tempDir, "object_storage");
fs.mkdirSync(tempAudioDir, { recursive: true });
fs.mkdirSync(tempCoverDir, { recursive: true });
fs.mkdirSync(tempArtworkDir, { recursive: true });
fs.mkdirSync(tempObjectDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";
process.env.ALLOW_TEST_PAYMENTS = "true";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;
process.env.KEEDOHUB_COVER_DIR = tempCoverDir;
process.env.KEEDOHUB_ARTWORK_STUDIO_DIR = tempArtworkDir;
process.env.KEEDOHUB_OBJECT_STORAGE_DIR = tempObjectDir;
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "final_readiness_audio_secret_0123456789";
process.env.CAMPAIGN_MEDIA_SIGNING_SECRET = "final_readiness_media_secret_0123456789";
process.env.ADMIN_BOOTSTRAP_EMAIL = "founder-readiness@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "ReadinessFounderPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "2000";

import { makeInlineArtworkPngDataUri } from "../server/seed/devSeed";
import { computeCaptionSimilarity } from "../server/domain/creativeIntelligence";
import {
  setBillingHttpTransport,
} from "../server/billing/paymentProviders";
import {
  assembleReleaseCampaignPackage,
  approveAllCampaignDeliverables,
  approveAllPromoPackPosts,
  deliverCampaignPackageToArtist,
  reviewCampaignDeliverable,
} from "../server/domain/releaseCampaignEngine";
import { generateStructuredContentBrief } from "../server/domain/artistContentProducer";
import { generatePlatformCopyAdaptations } from "../server/domain/artistContentIntelligence";
import { storePrivateAudioDurable } from "../server/audio/audioStorage";

function createWavBuffer(durationSeconds = 18): Buffer {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const freq = i < numSamples / 2 ? 320 : 480;
    const val = Math.floor(Math.sin((2 * Math.PI * freq * i) / sampleRate) * 9000);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf;
}

function createValidPngDataUri(rgb1: [number, number, number], rgb2: [number, number, number], accent: [number, number, number]): string {
  return makeInlineArtworkPngDataUri(rgb1, rgb2, accent, 640);
}

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";
let hasFfmpeg = false;

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string>; rawBody?: string } = {}
) {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (!headers["Content-Type"] && (options.body !== undefined || options.rawBody !== undefined)) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  const body =
    options.rawBody !== undefined
      ? options.rawBody
      : options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString("utf8");
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text, buffer: buf };
}

async function resetDb() {
  if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  setActiveStore(new JsonStore(tempDbPath));
  await db.reloadFromActiveStore();
  resetRateLimitBuckets();
}

async function signupArtist(email: string, fullName: string, workspaceName: string) {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    body: {
      email,
      password: "ValidReadinessPass!2026",
      fullName,
      identityType: "artist",
      workspaceName,
    },
  });
  assert.equal(res.status, 201, `Signup failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string },
    workspace: res.json.workspaces[0] as { id: string; name: string },
  };
}

async function loginFounder() {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: {
      email: process.env.ADMIN_BOOTSTRAP_EMAIL,
      password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
    },
  });
  assert.equal(res.status, 200, `Founder login failed: ${res.text}`);
  return {
    token: res.json.token as string,
    user: res.json.user as { id: string; email: string; fullName: string; systemRole: string },
  };
}

async function seedArtistDnaAndIdentity(params: {
  workspaceId: string;
  artistName: string;
  genre: string;
  location: string;
  bio: string;
  soundDescription: string;
  voiceTraits: string[];
  avoidRules: string[];
  visualDirection: string;
  directionTitle: string;
  moodSummary: string;
  colors: { primary: string; secondary: string; accent: string };
}) {
  const dna = db.updateArtistDNA(params.workspaceId, {
    artistName: params.artistName,
    genre: params.genre,
    location: params.location,
    bio: params.bio,
    soundDescription: params.soundDescription,
    visualDirection: params.visualDirection,
    preferredColours: params.colors,
    preferences: {
      voiceTraits: params.voiceTraits,
      avoidRules: params.avoidRules,
      preferredVisualDirection: params.visualDirection,
    },
    personalBrandSystem: {
      artist: {
        identityTitle: params.directionTitle,
        visualDirectionSummary: params.moodSummary,
        colorPalette: params.colors,
        approvalState: "approved",
        versionId: `vi_${params.workspaceId}_v1`,
      },
    } as any,
    creativeIdentityState: "approved",
    activeCreativeIdentityVersionId: `vi_${params.workspaceId}_v1`,
    creativeIdentityHistory: [
      {
        versionId: `vi_${params.workspaceId}_v1`,
        createdAt: new Date().toISOString(),
        approvedAt: new Date().toISOString(),
        status: "approved",
        directionTitle: params.directionTitle,
        directionSummary: params.moodSummary,
        colorPalette: params.colors,
      } as any,
    ],
  } as any);
  return dna;
}

describe("KeedoHub Final Staging Readiness Acceptance Suite", () => {
  before(async () => {
    try {
      execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
      hasFfmpeg = true;
    } catch {
      hasFfmpeg = false;
    }

    const persistenceMod = await import("../server/db/persistence");
    JsonStore = persistenceMod.JsonStore;
    setActiveStore = persistenceMod.setActiveStore;
    setActiveStore(new JsonStore(tempDbPath));
    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guardsMod = await import("../server/security/guards");
    resetRateLimitBuckets = guardsMod.resetRateLimitBuckets;
    const { createApiApp } = await import("../server/app");
    await db.initialize();
    const app = await createApiApp();
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setBillingHttpTransport(null);
    delete process.env.PAYSTACK_MODE;
    delete process.env.PAYSTACK_TEST_SECRET_KEY;
    delete process.env.PAYSTACK_TEST_WEBHOOK_SECRET;
    delete process.env.PAYSTACK_TEST_ALLOWED_EMAILS;
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* ignore cleanup errors */
    }
  });

  beforeEach(async () => {
    setBillingHttpTransport(null);
    delete process.env.PAYSTACK_MODE;
    delete process.env.PAYSTACK_TEST_SECRET_KEY;
    delete process.env.PAYSTACK_TEST_WEBHOOK_SECRET;
    delete process.env.PAYSTACK_TEST_ALLOWED_EMAILS;
    await resetDb();
  });

  it("A. Caption Intelligence: produces non-repetitive, DNA-grounded copy across Campaign Kits, Promo Pack (10), and Presence Studio for multiple artists + feedback loops", async () => {
    const artist1 = await signupArtist("tobi.kaze@keedohub.test", "Tobi Kaze", "Tobi Kaze Studio");
    const artist2 = await signupArtist("vespera@keedohub.test", "Vespera", "Vespera Labs");

    await seedArtistDnaAndIdentity({
      workspaceId: artist1.workspace.id,
      artistName: "Tobi Kaze",
      genre: "Afro-Fusion",
      location: "Lagos, Nigeria",
      bio: "Lagos acoustic storyteller weaving palm-wine guitar lines with warm percussion.",
      soundDescription: "Warm nylon guitar, talking drum pockets, and unhurried dusk vocals",
      voiceTraits: ["grounded", "intimate", "conversational"],
      avoidRules: ["fire emoji", "smash hit", "crypto", "exclamation overload"],
      visualDirection: "Warm ochre film grain and handwritten notebook textures",
      directionTitle: "Obsidian Film Journal",
      moodSummary: "Analog Lagos dusk warmth",
      colors: { primary: "#1C140F", secondary: "#C87D44", accent: "#E9A95B" },
    });

    await seedArtistDnaAndIdentity({
      workspaceId: artist2.workspace.id,
      artistName: "Vespera",
      genre: "Electronic",
      location: "London, UK",
      bio: "London modular synth architect crafting crisp sub-bass club blueprints.",
      soundDescription: "Razor analog arpeggios, dry snare cracks, and cold sub weight",
      voiceTraits: ["minimal", "technical", "incisive"],
      avoidRules: ["vibes", "blessed", "chill", "sunshine"],
      visualDirection: "Monochrome concrete architecture with cobalt laser telemetry",
      directionTitle: "Chrome Drafting Grid",
      moodSummary: "Clinical warehouse precision",
      colors: { primary: "#090D16", secondary: "#2563EB", accent: "#38BDF8" },
    });

    // Seed prior artist feedback on Tobi Kaze (revision requested -> shorter, no hype punctuation; rejected cliché)
    const pastItem = db.createArtistContentItem({
      workspaceId: artist1.workspace.id,
      pillarId: "behind_the_music",
      goal: "deepen_fan_connection",
      title: "Earlier Acoustic Session Note",
      conceptSummary: "Studio guitar tracking note",
      captionDraft: "BIG SMASH HIT DROPPING SOON!! Check this fire emoji!!",
      ctaText: "Stream now",
      hashtags: ["#NewMusic"],
      visualDirection: "Warm journal",
      targetAspectRatio: "4:5",
      targetPlatforms: ["instagram"],
      productionMethod: "SMART_TEMPLATE",
      status: "revision_requested",
      artistDecision: "revision_requested",
      artistFeedback: "Keep it shorter, reflective, and avoid hype exclamation marks.",
      revisionCount: 1,
    } as any);
    db.createArtistContentApproval({
      workspaceId: artist1.workspace.id,
      contentItemId: pastItem.id,
      decidedBy: artist1.user.id,
      decidedAt: new Date().toISOString(),
      decision: "revision_requested",
      note: "Keep it shorter and avoid exclamation marks or smash hit hype",
    });
    const rejectedItem = db.createArtistContentItem({
      workspaceId: artist1.workspace.id,
      pillarId: "fan_engagement",
      goal: "deepen_fan_connection",
      title: "Rejected Generic Post",
      conceptSummary: "Generic question",
      captionDraft: "What is your favorite vibe tonight? Drop fire emoji!",
      ctaText: "Comment below",
      hashtags: ["#Music"],
      visualDirection: "Warm journal",
      targetAspectRatio: "4:5",
      targetPlatforms: ["instagram"],
      productionMethod: "SMART_TEMPLATE",
      status: "archived",
      artistDecision: "rejected",
      rejectionReason: "Never start with generic vibe questions.",
      artistFeedback: "Never start with generic vibe questions.",
    } as any);
    db.createArtistContentApproval({
      workspaceId: artist1.workspace.id,
      contentItemId: rejectedItem.id,
      decidedBy: artist1.user.id,
      decidedAt: new Date().toISOString(),
      decision: "rejected",
      note: "Too generic; ground in real Lagos guitar craft.",
    });

    // Create Release 1 (Tobi) & Release 2 (Vespera)
    const tinyWavUri = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
    const rel1Res = await apiFetch(`/api/workspaces/${artist1.workspace.id}/releases`, {
      method: "POST",
      token: artist1.token,
      body: {
        title: "Harbor Rain",
        releaseType: "Single",
        genre: "Afro-Fusion",
        releaseDate: "2026-12-30",
        songStory: "Written in Surulere during an August downpour while mic'ing an acoustic nylon guitar beside an open window.",
        coverUrl: createValidPngDataUri([28, 20, 15], [190, 120, 68], [233, 169, 91]),
        audioUrl: tinyWavUri,
      },
    });
    assert.equal(rel1Res.status, 201, rel1Res.text);
    const rel1 = rel1Res.json.release;

    const rel2Res = await apiFetch(`/api/workspaces/${artist2.workspace.id}/releases`, {
      method: "POST",
      token: artist2.token,
      body: {
        title: "Subzero Grid",
        releaseType: "Single",
        genre: "Electronic",
        releaseDate: "2026-12-30",
        songStory: "Tracked at 134 BPM on a four-oscillator modular rig inside an empty Hackney concrete room.",
        coverUrl: createValidPngDataUri([10, 14, 24], [37, 99, 235], [56, 189, 248]),
        audioUrl: tinyWavUri,
      },
    });
    assert.equal(rel2Res.status, 201, rel2Res.text);
    const rel2 = rel2Res.json.release;

    // Assemble Campaign Kits + Promo Pack (10) for both distinct artists
    const kit1 = await assembleReleaseCampaignPackage({
      releaseId: rel1.id,
      templateSuiteId: "classic_rollout",
      actor: { id: artist1.user.id, name: artist1.user.fullName, role: "artist" },
    });
    const kit2 = await assembleReleaseCampaignPackage({
      releaseId: rel2.id,
      templateSuiteId: "classic_rollout",
      actor: { id: artist2.user.id, name: artist2.user.fullName, role: "artist" },
    });

    const pkg1 = kit1.campaignPackage;
    const pkg2 = kit2.campaignPackage;
    assert.ok(pkg1.deliverables.length >= 10, "Kit 1 must assemble campaign deliverables");
    assert.ok(pkg1.promoPack && pkg1.promoPack.posts.length === 10, "Promo Pack must contain 10 slots");
    assert.ok(pkg2.promoPack && pkg2.promoPack.posts.length === 10, "Kit 2 Promo Pack must contain 10 slots");

    // 1. Zero excluded terms & platform caption length caps across Kit 1
    for (const d of pkg1.deliverables) {
      const lower = d.caption.toLowerCase();
      assert.ok(!lower.includes("fire emoji"), `Avoid term leaked in deliverable ${d.key}`);
      assert.ok(!lower.includes("smash hit"), `Avoid term leaked in deliverable ${d.key}`);
      assert.ok(!lower.includes("crypto"), `Avoid term leaked in deliverable ${d.key}`);
      if (d.platformCaptions?.x) {
        assert.ok(d.platformCaptions.x.length <= 260, `X caption too long on ${d.key}: ${d.platformCaptions.x.length}`);
      }
    }

    // 2. High opener diversity across Kit 1 deliverables & Promo Pack (10)
    const kit1Openers = pkg1.deliverables.map((d) => d.caption.split(/\s+/).slice(0, 4).join(" ").toLowerCase());
    const uniqueKit1Openers = new Set(kit1Openers);
    assert.ok(
      uniqueKit1Openers.size >= Math.floor(pkg1.deliverables.length * 0.75),
      `Expected high opener variety across deliverables, got ${uniqueKit1Openers.size}/${pkg1.deliverables.length}`
    );

    const promoOpeners1 = new Set<string>();
    for (let i = 0; i < pkg1.promoPack.posts.length; i++) {
      const post = pkg1.promoPack.posts[i];
      assert.ok(post.caption && post.caption.trim().length >= 25, `Promo slot ${post.key} missing intelligent caption`);
      assert.ok(post.cta && post.cta.trim().length >= 5, `Promo slot ${post.key} missing CTA`);
      assert.ok(Array.isArray(post.hashtags) && post.hashtags.length >= 2, `Promo slot ${post.key} missing hashtags`);
      assert.ok(post.platformCaptions?.instagram && post.platformCaptions?.x, `Promo slot ${post.key} missing platformCaptions`);
      assert.ok(post.platformCaptions.x.length <= 260, `Promo slot ${post.key} X caption exceeded limit`);
      const lower = post.caption.toLowerCase();
      assert.ok(!lower.includes("fire emoji") && !lower.includes("smash hit"), `Avoid term leaked in promo slot ${post.key}`);
      promoOpeners1.add(post.caption.split(/\s+/).slice(0, 4).join(" ").toLowerCase());

      // Check pairwise similarity against earlier promo captions
      if (i > 0) {
        const sim = computeCaptionSimilarity(
          post.caption,
          pkg1.promoPack.posts.slice(0, i).map((p) => p.caption || "")
        );
        assert.ok(sim.maxSimilarity < 0.72, `Promo slot ${post.key} too similar to prior slot: ${sim.maxSimilarity}`);
      }
    }
    assert.ok(promoOpeners1.size >= 8, `Expected >= 8 distinct openers across 10 promo slots, got ${promoOpeners1.size}`);

    // 3. Cross-artist contrast (Tobi vs Vespera same-key caption differs materially)
    const d1 = pkg1.deliverables[0];
    const d2 = pkg2.deliverables[0];
    const crossSim = computeCaptionSimilarity(d1.caption, [d2.caption]);
    assert.ok(crossSim.maxSimilarity < 0.55, `Expected distinct artist voices between Tobi and Vespera, got similarity ${crossSim.maxSimilarity}`);
    assert.ok(d1.caption.includes("Tobi Kaze") || d1.caption.includes("Harbor Rain"));
    assert.ok(d2.caption.includes("Vespera") || d2.caption.includes("Subzero Grid"));

    // 4. Deliverable regeneration avoids repeating prior caption
    const firstCaptionBeforeRegen = d1.caption;
    const regenPkg = await reviewCampaignDeliverable({
      releaseId: rel1.id,
      deliverableKey: d1.key,
      action: "regenerate",
      note: "Keep it concise and grounded in the guitar recording story",
      actor: { id: "founder", name: "Founder", role: "super_admin" },
    });
    const regenerated = regenPkg.deliverables.find((x) => x.key === d1.key)!;
    assert.notEqual(regenerated.caption, firstCaptionBeforeRegen, "Regenerated caption must vary from prior caption");

    // 5. Artist Presence Studio brief + repeated generations + platform adaptations
    const brief1Res = await generateStructuredContentBrief({
      workspaceId: artist1.workspace.id,
      userId: artist1.user.id,
      title: "Rainy Acoustic Guitar Loop",
      artistPrompt: "Testing nylon chords beside the studio window before rain stops",
      pillarId: "behind_the_music",
      targetPlatforms: ["instagram", "tiktok", "x_twitter", "youtube_community"],
      preferredAspectRatios: ["4:5"],
    });
    assert.equal(brief1Res.ok, true);
    if (!brief1Res.ok) throw new Error(brief1Res.error);
    assert.ok(!brief1Res.brief.captionDraft.toLowerCase().includes("smash hit"));
    assert.ok(!brief1Res.brief.captionDraft.toLowerCase().includes("fire emoji"));
    // Respects avoidHypePunctuation from revision feedback (no "!!")
    assert.ok(!brief1Res.brief.captionDraft.includes("!"), "Revision directive should suppress hype exclamation marks");
    assert.ok(Array.isArray(brief1Res.brief.hashtags) && brief1Res.brief.hashtags.length >= 2);

    // Save brief1 caption into workspace content items to simulate prior history, then generate a second brief
    db.createArtistContentItem({
      workspaceId: artist1.workspace.id,
      pillarId: "behind_the_music",
      goal: "deepen_fan_connection",
      title: "Saved Studio Note 1",
      conceptSummary: "Acoustic note",
      captionDraft: brief1Res.brief.captionDraft,
      ctaText: brief1Res.brief.ctaText,
      hashtags: brief1Res.brief.hashtags,
      visualDirection: brief1Res.brief.visualDirection,
      targetAspectRatio: "4:5",
      targetPlatforms: ["instagram"],
      productionMethod: "SMART_TEMPLATE",
      status: "approved",
    } as any);

    const brief2Res = await generateStructuredContentBrief({
      workspaceId: artist1.workspace.id,
      userId: artist1.user.id,
      title: "Second Acoustic Arrangement Note",
      artistPrompt: "Testing nylon chords beside the studio window before rain stops",
      pillarId: "behind_the_music",
      targetPlatforms: ["instagram", "tiktok", "x_twitter", "youtube_community"],
      preferredAspectRatios: ["4:5"],
    });
    assert.equal(brief2Res.ok, true);
    if (!brief2Res.ok) throw new Error(brief2Res.error);
    assert.notEqual(
      brief2Res.brief.captionDraft,
      brief1Res.brief.captionDraft,
      "Repeated Presence brief on similar prompt must choose a non-repetitive candidate"
    );

    const adaptRes = await generatePlatformCopyAdaptations({
      workspaceId: artist1.workspace.id,
      topic: "Surulere Window Acoustic Session",
      baseCaption: brief2Res.brief.captionDraft,
      pillarId: "behind_the_music",
      platforms: ["instagram", "tiktok", "x_twitter", "youtube_community"],
    });
    assert.equal(adaptRes.adaptations.length, 4);
    const xAdapt = adaptRes.adaptations.find((a) => a.platform === "x_twitter")!;
    assert.ok(xAdapt.caption.length <= 260);
    const igAdapt = adaptRes.adaptations.find((a) => a.platform === "instagram")!;
    assert.notEqual(xAdapt.caption, igAdapt.caption, "X adaptation should differ from Instagram adaptation");
  });

  it("B. Full Release Activation Lifecycle: NGN & USD checkout, server pricing, mocked Paystack verify, HMAC-SHA512 webhook replay & refund revocation, and workspace isolation", async () => {
    process.env.PAYSTACK_MODE = "test";
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_readiness_mock_secret_123456";
    process.env.PAYSTACK_TEST_WEBHOOK_SECRET = "sk_test_readiness_webhook_secret_123456";

    const artistA = await signupArtist("activate-a@keedohub.test", "Kofi Activate", "Kofi Studio");
    const artistB = await signupArtist("activate-b@keedohub.test", "Other Artist", "Other Studio");
    process.env.PAYSTACK_TEST_ALLOWED_EMAILS = `${artistA.user.email},${artistB.user.email}`;

    // Create two releases (Single -> $10 / NGN 15,000, EP -> $20 / NGN 30,000)
    const tinyWavUri = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
    const singleRes = await apiFetch(`/api/workspaces/${artistA.workspace.id}/releases`, {
      method: "POST",
      token: artistA.token,
      body: {
        title: "Amber Dawn",
        releaseType: "Single",
        genre: "Afrobeats",
        releaseDate: "2026-12-30",
        songStory: "Late night brass arrangement built around a vintage chord progression in Accra.",
        coverUrl: createValidPngDataUri([22, 18, 28], [80, 40, 110], [244, 63, 94]),
        audioUrl: tinyWavUri,
      },
    });
    assert.equal(singleRes.status, 201, singleRes.text);
    const singleRel = singleRes.json.release;

    const epRes = await apiFetch(`/api/workspaces/${artistA.workspace.id}/releases`, {
      method: "POST",
      token: artistA.token,
      body: {
        title: "Four Seasons EP",
        releaseType: "EP",
        genre: "Soul",
        releaseDate: "2026-12-31",
        songStory: "Four cohesive soul ballads written across one winter tour.",
        coverUrl: createValidPngDataUri([18, 24, 32], [44, 68, 92], [56, 189, 248]),
        audioUrl: tinyWavUri,
      },
    });
    assert.equal(epRes.status, 201, epRes.text);
    const epRel = epRes.json.release;
    db.updateRelease(epRel.id, artistA.workspace.id, {
      tracks: [
        { id: "trk_1", trackNumber: 1, title: "Track 1" },
        { id: "trk_2", trackNumber: 2, title: "Track 2" },
        { id: "trk_3", trackNumber: 3, title: "Track 3" },
        { id: "trk_4", trackNumber: 4, title: "Track 4" },
      ] as any,
    });

    // Cross-workspace isolation check: Artist B cannot initiate activation on Artist A's release
    const crossInit = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${singleRel.id}/activation/checkout`,
      {
        method: "POST",
        token: artistB.token,
        body: { packageKey: "single", currency: "NGN" },
      }
    );
    assert.equal(crossInit.status, 403);

    // 1. NGN Release Activation Checkout (Paystack transport stub records exact minor kobo unit + server pricing)
    const paystackCalls: Array<{ url: string; method: string; body: any }> = [];
    let verifyStage: "pending" | "failed" | "success" = "pending";

    setBillingHttpTransport(async (url, init) => {
      const parsedBody = init.body ? JSON.parse(init.body) : null;
      paystackCalls.push({ url, method: init.method, body: parsedBody });
      if (url.endsWith("/transaction/initialize")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: {
              authorization_url: `https://checkout.paystack.com/${parsedBody.reference}`,
              access_code: "AC_test_readiness",
              reference: parsedBody.reference,
            },
          }),
        };
      }
      if (url.includes("/transaction/verify/")) {
        const ref = decodeURIComponent(url.split("/transaction/verify/")[1]);
        const txRecord = db.getPaymentTransactionByReference(ref);
        if (verifyStage === "pending") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 991001,
                reference: ref,
                status: "ongoing",
                domain: "test",
                amount: Math.round((txRecord?.amount || 0) * 100),
                currency: txRecord?.currency || "NGN",
              },
            }),
          };
        }
        if (verifyStage === "failed") {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: true,
              data: {
                id: 991002,
                reference: ref,
                status: "failed",
                domain: "test",
                amount: Math.round((txRecord?.amount || 0) * 100),
                currency: txRecord?.currency || "NGN",
                gateway_response: "Declined by issuer",
              },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: true,
            data: {
              id: 991003,
              reference: ref,
              status: "success",
              domain: "test",
              amount: Math.round((txRecord?.amount || 0) * 100),
              currency: txRecord?.currency || "NGN",
              paid_at: new Date().toISOString(),
              metadata: {
                workspaceId: txRecord?.workspaceId,
                releaseId: txRecord?.releaseId,
                purchaseType: "release_activation",
              },
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({ status: false }) };
    });

    // Server must ignore client price tampering (`amount: 1`)
    const ngnCheckout = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${singleRel.id}/activation/checkout`,
      {
        method: "POST",
        token: artistA.token,
        body: { packageKey: "single", currency: "NGN", amount: 1, price: 1 },
      }
    );
    assert.equal(ngnCheckout.status, 201, ngnCheckout.text);
    assert.ok(ngnCheckout.json.amount >= 1000, "Server must enforce catalog NGN pricing, ignoring client amount=1");
    assert.equal(ngnCheckout.json.currency, "NGN");
    assert.equal(paystackCalls[0].body.amount, Math.round(ngnCheckout.json.amount * 100), "Paystack NGN must be sent in kobo");
    const ngnRef = ngnCheckout.json.reference as string;

    // Verify pending -> 202
    verifyStage = "pending";
    const pendRes = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${singleRel.id}/activation/verify`,
      { method: "POST", token: artistA.token, body: { reference: ngnRef } }
    );
    assert.equal(pendRes.status, 202);
    assert.equal(pendRes.json.outcome, "pending");

    // Verify failed -> 402 recovery path
    verifyStage = "failed";
    const failRes = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${singleRel.id}/activation/verify`,
      { method: "POST", token: artistA.token, body: { reference: ngnRef } }
    );
    assert.equal(failRes.status, 402);
    assert.equal(failRes.json.outcome, "failed");

    // Retry checkout after failure -> succeeds
    const ngnRetry = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${singleRel.id}/activation/checkout`,
      {
        method: "POST",
        token: artistA.token,
        body: { packageKey: "single", currency: "NGN" },
      }
    );
    assert.equal(ngnRetry.status, 201);
    const ngnRetryRef = ngnRetry.json.reference as string;

    verifyStage = "success";
    const successRes = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${singleRel.id}/activation/verify`,
      { method: "POST", token: artistA.token, body: { reference: ngnRetryRef } }
    );
    assert.equal(successRes.status, 200, successRes.text);
    assert.equal(successRes.json.activation.status, "active");

    // Membership remains free (release activation NEVER silently upgrades workspace membership!)
    const memRes = await apiFetch(`/api/workspaces/${artistA.workspace.id}/membership`, {
      token: artistA.token,
    });
    assert.equal(memRes.status, 200);
    assert.equal(memRes.json.entitlements.effectiveTier, "free");

    // 2. USD Release Activation Checkout + HMAC-SHA512 Webhook + Duplicate Replay + Refund Revocation on EP
    const usdCheckout = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${epRel.id}/activation/checkout`,
      {
        method: "POST",
        token: artistA.token,
        body: { packageKey: "ep", currency: "USD" },
      }
    );
    assert.equal(usdCheckout.status, 201);
    assert.equal(usdCheckout.json.currency, "USD");
    assert.equal(usdCheckout.json.amount, 20);
    const usdRef = usdCheckout.json.reference as string;

    const webhookBody = JSON.stringify({
      event: "charge.success",
      data: {
        id: 77889911,
        reference: usdRef,
        status: "success",
        domain: "test",
        amount: 2000,
        currency: "USD",
        paid_at: new Date().toISOString(),
        metadata: { workspaceId: artistA.workspace.id, releaseId: epRel.id, purchaseType: "release_activation" },
      },
    });

    // Invalid signature rejected 401
    const badSigRes = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: webhookBody,
      headers: { "x-paystack-signature": "bad_signature_hex" },
    });
    assert.equal(badSigRes.status, 401);

    const signWebhook = (raw: string) =>
      crypto.createHmac("sha512", process.env.PAYSTACK_TEST_WEBHOOK_SECRET!).update(raw).digest("hex");

    // Valid signature activates EP release
    const goodWebhook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: webhookBody,
      headers: { "x-paystack-signature": signWebhook(webhookBody) },
    });
    assert.equal(goodWebhook.status, 200);
    assert.equal(goodWebhook.json.received, true);

    const kitAfterWebhook = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${epRel.id}/campaign-kit`,
      { token: artistA.token }
    );
    assert.equal(kitAfterWebhook.json.isActivated, true);

    // Duplicate event replay idempotency
    const replayWebhook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: webhookBody,
      headers: { "x-paystack-signature": signWebhook(webhookBody) },
    });
    assert.equal(replayWebhook.status, 200);
    assert.equal(replayWebhook.json.duplicate, true);

    // Refund webhook revokes activation immediately
    const refundBody = JSON.stringify({
      event: "refund.processed",
      data: {
        id: 77889999,
        transaction_reference: usdRef,
        domain: "test",
      },
    });
    const refundWebhook = await apiFetch("/api/webhooks/paystack", {
      method: "POST",
      rawBody: refundBody,
      headers: { "x-paystack-signature": signWebhook(refundBody) },
    });
    assert.equal(refundWebhook.status, 200);

    const kitAfterRefund = await apiFetch(
      `/api/workspaces/${artistA.workspace.id}/releases/${epRel.id}/campaign-kit`,
      { token: artistA.token }
    );
    assert.equal(kitAfterRefund.json.isActivated, false);
    assert.equal(kitAfterRefund.json.activationAccess.reason, "refunded");

    // Billing receipts and audit logs capture both transactions & revocation
    const txHistory = db.getPaymentTransactions(artistA.workspace.id);
    assert.ok(txHistory.some((t) => t.reference === ngnRetryRef && t.status === "succeeded" && t.currency === "NGN"));
    assert.ok(txHistory.some((t) => t.reference === usdRef && t.status === "refunded" && t.currency === "USD"));
    const audits = db.getBillingAuditLogs(artistA.workspace.id);
    assert.ok(audits.some((a) => a.action === "RELEASE_CAMPAIGN_ACTIVATED"));
    assert.ok(audits.some((a) => a.action === "RELEASE_ACTIVATION_REFUNDED_REVOKED"));
  });

  it("C. Drafts without DSP links, strict QC/Approval/Sequential gating, and all 5 vector_blueprint motion deliverables", async () => {
    const founder = await loginFounder();
    const artist = await signupArtist("stage-motion@keedohub.test", "Nova Drift", "Nova Drift Music");
    await seedArtistDnaAndIdentity({
      workspaceId: artist.workspace.id,
      artistName: "Nova Drift",
      genre: "Electronic",
      location: "Berlin, Germany",
      bio: "Berlin live modular performer crafting nocturnal synth textures.",
      soundDescription: "Warm analog brass pads over tight sub-pulse percussion",
      voiceTraits: ["visual", "measured", "technical"],
      avoidRules: ["chart topping"],
      visualDirection: "Architectural obsidian blueprint grids",
      directionTitle: "Vector Obsidian",
      moodSummary: "Drafted studio blueprint clarity",
      colors: { primary: "#07090F", secondary: "#2563EB", accent: "#38BDF8" },
    });

    // Store real cleared WAV master audio
    const wavBuf = createWavBuffer(18);
    const storedAudio = await storePrivateAudioDurable({
      workspaceId: artist.workspace.id,
      releaseId: "rel_seed_audio",
      ext: ".wav",
      contentType: "audio/wav",
      buffer: wavBuf,
    });
    const audioAsset = db.createAsset(artist.workspace.id, {
      name: "nova-drift-master.wav",
      category: "audio",
      url: "",
      storageKey: storedAudio.storageKey,
      size: wavBuf.length,
      mimeType: "audio/wav",
      fileExtension: "wav",
      assetKind: "source_audio",
    });

    // 1. Create Release with Cover + Master Audio + Story and ZERO distributor/DSP links
    const createRelRes = await apiFetch(`/api/workspaces/${artist.workspace.id}/releases`, {
      method: "POST",
      token: artist.token,
      body: {
        title: "Orbital Echo",
        releaseType: "Single",
        genre: "Electronic",
        releaseDate: "2026-12-30",
        songStory: "Written late at night in Kreuzberg around a single analog poly-synth take.",
        coverUrl: createValidPngDataUri([12, 16, 28], [30, 58, 138], [56, 189, 248]),
        audioAssetId: audioAsset.id,
        preSaveUrl: "",
        smartLinkUrl: "",
        dspLinks: {},
      },
    });
    assert.equal(createRelRes.status, 201, `Draft without DSP links must succeed: ${createRelRes.text}`);
    const release = createRelRes.json.release;

    // 2. Campaign Kit preparation succeeds with Cover + Audio + Story even with no Pre-Save / DSP links
    const prepRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${release.id}/request-campaign-kit`,
      {
        method: "POST",
        token: artist.token,
        body: { requireComplete: true },
      }
    );
    assert.equal(prepRes.status, 200, `Campaign preparation should succeed on coreReady: ${prepRes.text}`);
    assert.equal(prepRes.json.prerequisites.coreReady, true);
    assert.equal(prepRes.json.prerequisites.linksDone, false);
    assert.ok(Array.isArray(prepRes.json.prerequisites.linkDependentDeliverables));
    assert.ok(prepRes.json.prerequisites.linkDependentDeliverables.includes("presave_schematic"));

    // 3. Verify all 5 vector_blueprint motion deliverables assemble cleanly, pass QC, and produce MP4s when FFmpeg is present
    const assembled = await assembleReleaseCampaignPackage({
      releaseId: release.id,
      templateSuiteId: "vector_blueprint",
      forceRegenerate: true,
      actor: { id: artist.user.id, name: artist.user.fullName, role: "artist" },
    });
    const pkg = assembled.campaignPackage;
    const motionKeys = [
      "vb_spotify_canvas_hud",
      "vb_apple_spatial_vector",
      "vb_visualizer_oscilloscope",
      "vb_tiktok_kinetic_loop",
      "vb_youtube_waveform_banner",
    ];
    for (const key of motionKeys) {
      const d = pkg.deliverables.find((item) => item.key === key);
      assert.ok(d, `Missing vector_blueprint motion deliverable ${key}`);
      assert.equal(d.qcPassed, true, `Motion deliverable ${key} failed QC`);
      assert.ok(d.storyboard && d.storyboard.shots.length >= 2, `Missing storyboard on ${key}`);
      assert.ok(d.visualPreviewUrl?.startsWith("/uploads/covers/"), `Missing PNG preview on ${key}`);
      if (hasFfmpeg) {
        assert.equal(d.videoStatus, "rendered_mp4", `Expected MP4 render on ${key}`);
        assert.ok(d.videoPreviewUrl?.endsWith(".mp4"), `Expected .mp4 preview URL on ${key}`);
        if (key === "vb_spotify_canvas_hud" || key === "vb_apple_spatial_vector") {
          assert.equal(d.videoHasAudio, false, `${key} should render as a clean silent DSP visual loop`);
        } else {
          assert.equal(d.videoHasAudio, true, `${key} should mux cleared master audio`);
        }
      }
    }

    // 4. Strict QC & Approval gating before delivery
    const storedPkg = db.getReleaseByIdGlobal(release.id)!.campaignPackage as any;
    const origQc = storedPkg.deliverables[0].qcPassed;
    storedPkg.deliverables[0].qcPassed = false;
    storedPkg.deliverables[0].qcChecks = [{ id: "test_fail", label: "Test QC Failure", passed: false, detail: "Simulated" }];
    db.setReleaseCampaignPackage(release.id, artist.workspace.id, storedPkg);

    await assert.rejects(
      () =>
        reviewCampaignDeliverable({
          releaseId: release.id,
          deliverableKey: storedPkg.deliverables[0].key,
          action: "approve",
          actor: { id: founder.user.id, name: founder.user.fullName, role: "super_admin" },
        }),
      (err: any) => err?.code === "QC_BLOCKED"
    );

    assert.throws(
      () =>
        deliverCampaignPackageToArtist({
          releaseId: release.id,
          actor: { id: founder.user.id, name: founder.user.fullName, role: "super_admin" },
        }),
      (err: any) => err?.code === "QC_BLOCKED"
    );

    // Restore QC and check unapproved block
    storedPkg.deliverables[0].qcPassed = origQc;
    storedPkg.deliverables[0].qcChecks = storedPkg.deliverables[0].qcChecks.map((c: any) => ({ ...c, passed: true }));
    db.setReleaseCampaignPackage(release.id, artist.workspace.id, storedPkg);

    assert.throws(
      () =>
        deliverCampaignPackageToArtist({
          releaseId: release.id,
          actor: { id: founder.user.id, name: founder.user.fullName, role: "super_admin" },
        }),
      (err: any) => err?.code === "FOUNDER_APPROVAL_REQUIRED"
    );

    // Approve all deliverables + promo pack -> Founder delivers cleanly
    approveAllCampaignDeliverables({
      releaseId: release.id,
      resolveAdjustments: true,
      actor: { id: founder.user.id, name: founder.user.fullName, role: "super_admin" },
    });
    approveAllPromoPackPosts({
      releaseId: release.id,
      resolveAdjustments: true,
      actor: { id: founder.user.id, name: founder.user.fullName, role: "super_admin" },
    });
    const delivered = deliverCampaignPackageToArtist({
      releaseId: release.id,
      actor: { id: founder.user.id, name: founder.user.fullName, role: "super_admin" },
    });
    assert.equal(delivered.campaignPackage.status, "delivered");

    // 5. Sequential posting + daily cap enforcement over HTTP
    // Activate release via sandbox first
    const sbInit = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${release.id}/activation/sandbox/checkout`,
      { method: "POST", token: artist.token, body: { packageKey: "single", currency: "USD" } }
    );
    assert.equal(sbInit.status, 201);
    const sbComplete = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${release.id}/activation/sandbox/complete`,
      { method: "POST", token: artist.token, body: { reference: sbInit.json.reference, outcome: "succeeded" } }
    );
    assert.equal(sbComplete.status, 200);

    const kitFetch = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${release.id}/campaign-kit`,
      { token: artist.token }
    );
    const orderedDeliverables = [...kitFetch.json.campaignPackage.deliverables].sort(
      (a: any, b: any) => (a.sequenceIndex || 0) - (b.sequenceIndex || 0)
    );
    const firstStep = orderedDeliverables[0];
    const secondStep = orderedDeliverables[1];

    // Trying to post step 2 before step 1 -> SEQUENTIAL_UNLOCK_LOCKED
    const lockedRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${release.id}/campaign-kit/${secondStep.key}/progress`,
      { method: "POST", token: artist.token, body: { artistStatus: "posted" } }
    );
    assert.equal(lockedRes.status, 409);
    assert.equal(lockedRes.json.code, "SEQUENTIAL_UNLOCK_LOCKED");

    // Posting step 1 succeeds
    const step1Post = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${release.id}/campaign-kit/${firstStep.key}/progress`,
      { method: "POST", token: artist.token, body: { artistStatus: "posted" } }
    );
    assert.equal(step1Post.status, 200);

    // Trying to post step 2 on the same calendar day hits DAILY_POST_LIMIT_REACHED
    const dailyCapRes = await apiFetch(
      `/api/workspaces/${artist.workspace.id}/releases/${release.id}/campaign-kit/${secondStep.key}/progress`,
      { method: "POST", token: artist.token, body: { artistStatus: "posted" } }
    );
    assert.equal(dailyCapRes.status, 409);
    assert.equal(dailyCapRes.json.code, "DAILY_POST_LIMIT_REACHED");
  });
});
