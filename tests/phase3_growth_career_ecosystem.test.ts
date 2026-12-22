import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";

import { runDomainMigrations } from "../server/db/migrations";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-phase3-growth-"));
const tempDbPath = path.join(tempDir, "phase3_growth_db.json");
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
process.env.KEEDOHUB_AUDIO_SIGNING_SECRET = "phase3_growth_secret_0123456789abcdef";
process.env.ADMIN_BOOTSTRAP_EMAIL = "p3-admin@keedohub.test";
process.env.ADMIN_BOOTSTRAP_PASSWORD = "Phase3AdminPassword!99";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";
delete process.env.GEMINI_API_KEY;

let db: typeof import("../server/db").db;
let JsonStore: typeof import("../server/db/persistence").JsonStore;
let setActiveStore: typeof import("../server/db/persistence").setActiveStore;
let createEmptyDatabase: typeof import("../server/db/persistence").createEmptyDatabase;
let resetRateLimitBuckets: typeof import("../server/security/guards").resetRateLimitBuckets;
let server: http.Server;
let baseUrl = "";

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: any } = {}
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // non-json response
  }
  return { status: res.status, json, text };
}

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

describe("Phase 3: Artist Growth & Career Ecosystem", () => {
  let artistAToken = "";
  let artistAWsId = "";
  let artistASlug = "";
  let artistBToken = "";
  let artistBWsId = "";
  let artistCPrivateToken = "";
  let artistCWsId = "";
  let adminToken = "";
  let supportToken = "";
  let releaseAId = "";

  before(async () => {
    const persistence = await import("../server/db/persistence");
    JsonStore = persistence.JsonStore;
    setActiveStore = persistence.setActiveStore;
    createEmptyDatabase = persistence.createEmptyDatabase;

    const dbMod = await import("../server/db");
    db = dbMod.db;
    const guards = await import("../server/security/guards");
    resetRateLimitBuckets = guards.resetRateLimitBuckets;

    setActiveStore(new JsonStore(tempDbPath));
    await db.reloadFromActiveStore();
    await db.initialize();
    resetRateLimitBuckets();

    const { createApiApp } = await import("../server/app");
    const app = await createApiApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const signupA = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "p3-artist-a@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Kora Pulse",
        workspaceName: "Kora Pulse Studio",
        identityType: "artist",
      },
    });
    assert.equal(signupA.status, 201, signupA.text);
    artistAToken = signupA.json.token;
    artistAWsId = signupA.json.workspaces[0].id;

    const signupB = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "p3-artist-b-secret-email@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Zuri Echo",
        workspaceName: "Zuri Echo Sounds",
        identityType: "artist",
      },
    });
    assert.equal(signupB.status, 201, signupB.text);
    artistBToken = signupB.json.token;
    artistBWsId = signupB.json.workspaces[0].id;

    const signupC = await apiFetch("/api/auth/signup", {
      method: "POST",
      body: {
        email: "p3-artist-c@keedohub.test",
        password: "ValidPassword!2026",
        fullName: "Private Creator",
        workspaceName: "Private Sound",
        identityType: "artist",
      },
    });
    assert.equal(signupC.status, 201, signupC.text);
    artistCPrivateToken = signupC.json.token;
    artistCWsId = signupC.json.workspaces[0].id;

    const adminUser = db.createUser("p3-super@keedohub.test", "Phase3Super!99", "Phase Three Admin");
    db.updateUserSystemRole(adminUser.id, "super_admin");
    const adminLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "p3-super@keedohub.test", password: "Phase3Super!99" },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const supportUser = db.createUser("p3-support@keedohub.test", "Phase3Support!99", "Phase Three Support");
    db.updateUserSystemRole(supportUser.id, "support");
    const supportLogin = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { email: "p3-support@keedohub.test", password: "Phase3Support!99" },
    });
    assert.equal(supportLogin.status, 200);
    supportToken = supportLogin.json.token;

    // Configure Artist A & Artist B public DNA (Artist B open to collaborations; Artist C private)
    const dnaA = await apiFetch(`/api/workspaces/${artistAWsId}/artist-dna`, {
      method: "PUT",
      token: artistAToken,
      body: {
        stageName: "Kora Pulse",
        genre: "Afrobeats",
        location: "Lagos, Nigeria",
        bio: "Independent Afrobeats songwriter blending percussion with soulful storytelling across Lagos and London.",
        publicEnabled: true,
        publicShowcaseEnabled: true,
        publicSlug: "kora-pulse-p3",
        openToCollaborations: true,
        collaborationRoles: ["Songwriter", "Vocalist"],
        collaborationNote: "Looking for producers for upcoming EP.",
      },
    });
    assert.equal(dnaA.status, 200, dnaA.text);
    artistASlug = dnaA.json.artistDNA.publicSlug || "kora-pulse-p3";

    const dnaB = await apiFetch(`/api/workspaces/${artistBWsId}/artist-dna`, {
      method: "PUT",
      token: artistBToken,
      body: {
        stageName: "Zuri Echo",
        genre: "Afrobeats",
        subgenre: "Alté",
        location: "Accra, Ghana",
        bio: "Producer and sound designer crafting warm Afro-fusion grooves.",
        publicEnabled: true,
        publicShowcaseEnabled: true,
        publicSlug: "zuri-echo-p3",
        openToCollaborations: true,
        collaborationRoles: ["Producer", "Mixing Engineer"],
        collaborationNote: "Open for vocal features and beat collaborations.",
      },
    });
    assert.equal(dnaB.status, 200, dnaB.text);

    const dnaC = await apiFetch(`/api/workspaces/${artistCWsId}/artist-dna`, {
      method: "PUT",
      token: artistCPrivateToken,
      body: {
        stageName: "Private Creator",
        genre: "Afrobeats",
        openToCollaborations: false,
      },
    });
    assert.equal(dnaC.status, 200, dnaC.text);

    // Seed an active public release for Artist A
    const relRes = await apiFetch(`/api/workspaces/${artistAWsId}/releases`, {
      method: "POST",
      token: artistAToken,
      body: {
        title: "Golden Harmattan",
        artistName: "Kora Pulse",
        releaseType: "Single",
        genre: "Afrobeats",
        releaseDate: isoDaysFromNow(-10),
        coverUrl: "https://cdn.example.test/golden-harmattan.png",
        audioUrl: "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA",
        publicEnabled: true,
        publicSlug: "golden-harmattan-p3",
        streamingLink: "https://open.spotify.com/track/p3example",
        distributionStatus: "live",
      },
    });
    assert.equal(relRes.status, 201, relRes.text);
    releaseAId = relRes.json.release.id;
    db.updateRelease(releaseAId, artistAWsId, {
      status: "released",
      publicEnabled: true,
      publicSlug: "golden-harmattan-p3",
      distributionStatus: "live",
      streamingLink: "https://open.spotify.com/track/p3example",
    });
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.shutdown();
    if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("1. Runs migration v31 idempotently and non-destructively without mutating historical brand rows", () => {
    const legacy = createEmptyDatabase() as any;
    delete legacy.collaboration_requests;
    legacy.workspaces = [{ id: "ws_legacy_brand", identityType: "brand", name: "Historical Brand Co" }];
    legacy.curator_profiles = [
      { id: "cur_1", displayName: "Verified Curator", verificationStatus: "verified", createdAt: "2026-01-01T00:00:00Z" },
    ];
    legacy.artist_opportunities = [
      { id: "opp_1", title: "Arts Fund", organizer: "Arts Board", verificationStatus: "verified", createdAt: "2026-01-02T00:00:00Z" },
    ];

    const first = runDomainMigrations(legacy);
    assert.equal(first.changed, true);
    assert.ok(first.version >= 31);
    assert.ok(first.appliedSteps.includes("migrate_v31_artist_growth_ecosystem"));
    assert.ok(Array.isArray(legacy.collaboration_requests));
    assert.equal(legacy.workspaces[0].identityType, "brand", "Historical brand row must not be deleted or rewritten");
    assert.ok(legacy.curator_profiles[0].lastCheckedAt);
    assert.equal(legacy.artist_opportunities[0].sourceName, "Arts Board");

    const second = runDomainMigrations(legacy);
    assert.equal(second.changed, false);
    assert.equal(second.version, first.version);
  });

  it("2. Enforces Fan CRM tenant isolation and separates consented subscribers from anonymous audience & unavailable DSPs", async () => {
    // Public fan signup & anonymous visitor event + follow
    const subRes = await apiFetch(`/api/public/artists/${artistASlug}/fans`, {
      method: "POST",
      body: {
        email: "fan1@example.test",
        name: "Tunde Fan",
        city: "Lagos",
        consentMarketing: true,
        utmSource: "instagram",
        utmCampaign: "harmattan_drop",
      },
    });
    assert.equal(subRes.status, 201, subRes.text);

    await apiFetch(`/api/public/artists/${artistASlug}/follow`, {
      method: "POST",
      body: { visitorKey: "visitor_anon_p3_1" },
    });

    const trackRes = await apiFetch("/api/public/growth/track", {
      method: "POST",
      body: {
        targetType: "release",
        targetId: releaseAId,
        targetSlug: "golden-harmattan-p3",
        eventType: "smart_link_click",
        platform: "spotify",
        utmSource: "tiktok",
      },
    });
    assert.equal(trackRes.status, 201, trackRes.text);

    const fansRes = await apiFetch(`/api/workspaces/${artistAWsId}/fans`, { token: artistAToken });
    assert.equal(fansRes.status, 200, fansRes.text);
    assert.equal(fansRes.json.totalActive, 1);
    assert.ok(fansRes.json.audienceProvenance);
    assert.equal(fansRes.json.audienceProvenance.identifiedConsentedSubscribers, 1);
    assert.equal(fansRes.json.audienceProvenance.anonymousFollowers, 1);
    assert.equal(fansRes.json.audienceProvenance.measuredSmartLinkClicks30d >= 1, true);
    assert.ok(fansRes.json.audienceProvenance.unavailableExternalPlatforms.length >= 2);
    assert.ok(Array.isArray(fansRes.json.sourceBreakdown));

    // Tenant isolation: Artist B cannot view Artist A's fans
    const crossRead = await apiFetch(`/api/workspaces/${artistBWsId}/fans`, { token: artistBToken });
    assert.equal(crossRead.status, 200);
    assert.equal(crossRead.json.totalActive, 0);

    const crossForbidden = await apiFetch(`/api/workspaces/${artistAWsId}/fans`, { token: artistBToken });
    assert.equal(crossForbidden.status, 403);
  });

  it("3. Handles opt-in Collaborator Discovery (zero PII leakage) and end-to-end Collaboration Requests with gated contact sharing", async () => {
    const discRes = await apiFetch(`/api/workspaces/${artistAWsId}/collaborations/discover?genre=Afrobeats`, {
      token: artistAToken,
    });
    assert.equal(discRes.status, 200, discRes.text);
    // Artist B must appear; Artist C (opt-out) and Artist A (self) must not
    assert.ok(discRes.json.collaborators.some((c: any) => c.workspaceId === artistBWsId));
    assert.equal(discRes.json.collaborators.some((c: any) => c.workspaceId === artistCWsId), false);
    assert.equal(discRes.text.includes("p3-artist-b-secret-email@keedohub.test"), false, "Must never expose private account email in directory");

    // Send collaboration request with opt-in sharedContact
    const sendRes = await apiFetch(`/api/workspaces/${artistAWsId}/collaborations/requests`, {
      method: "POST",
      token: artistAToken,
      body: {
        recipientWorkspaceId: artistBWsId,
        projectTitle: "Harmattan Remix",
        collaborationType: "Producer",
        message: "Would love to rework Golden Harmattan together.",
        releaseId: releaseAId,
        sharedContact: "kora@studio-example.test",
      },
    });
    assert.equal(sendRes.status, 201, sendRes.text);
    const reqId = sendRes.json.request.id;

    // Duplicate pending request must be rejected cleanly
    const dupRes = await apiFetch(`/api/workspaces/${artistAWsId}/collaborations/requests`, {
      method: "POST",
      token: artistAToken,
      body: {
        recipientWorkspaceId: artistBWsId,
        projectTitle: "Harmattan Remix 2",
        collaborationType: "Producer",
        message: "Duplicate ping with enough characters.",
      },
    });
    assert.equal(dupRes.status, 409);

    // Pending contact sharing stays masked on incoming view BEFORE acceptance
    const beforeAcceptB = await apiFetch(`/api/workspaces/${artistBWsId}/collaborations/requests`, {
      token: artistBToken,
    });
    assert.equal(beforeAcceptB.status, 200);
    const pendingForB = beforeAcceptB.json.incoming.find((r: any) => r.id === reqId);
    assert.ok(pendingForB);
    assert.equal(pendingForB.senderSharedContact, undefined, "Sender contact must remain masked until accepted");

    // Next Actions for Artist B surfaces incoming collaboration invitation
    const intelB = await apiFetch(`/api/workspaces/${artistBWsId}/growth/intelligence`, { token: artistBToken });
    assert.equal(intelB.status, 200);
    assert.ok(
      intelB.json.intelligence.nextActions.some((a: any) => a.id === `na_collab_invite_${reqId}` && a.intendedOutcome),
      "Recipient should see incoming collaboration action with intendedOutcome"
    );

    // Accept collaboration request -> reveals opted-in contacts
    const acceptRes = await apiFetch(
      `/api/workspaces/${artistBWsId}/collaborations/requests/${reqId}/respond`,
      {
        method: "POST",
        token: artistBToken,
        body: {
          action: "accept",
          responseNote: "Count me in for Friday studio session.",
          sharedContact: "@zuriecho_prod",
        },
      }
    );
    assert.equal(acceptRes.status, 200, acceptRes.text);
    assert.equal(acceptRes.json.request.status, "accepted");
    assert.equal(acceptRes.json.request.senderSharedContact, "kora@studio-example.test");
    assert.equal(acceptRes.json.request.recipientSharedContact, "@zuriecho_prod");
  });

  it("4. Tracks Curator Verification, Playlist Disclosure separation, and Opportunity expiry & commissions honestly", async () => {
    // Artist A registers Curator profile & creates 2 playlists (editorial vs sponsored)
    const curSave = await apiFetch("/api/curators/profile", {
      method: "POST",
      token: artistAToken,
      body: {
        displayName: "Lagos Night Curators",
        bio: "Independent Afrobeats editorial curator team.",
        genres: ["Afrobeats", "Alté"],
        officialSubmissionUrl: "https://curators.example.test/lagos-nights",
        contactRequirement: "Include clean WAV or DSP link",
      },
    });
    assert.equal(curSave.status, 201, curSave.text);
    const curatorId = curSave.json.profile.id;

    // Admin verifies curator & marks lastCheckedAt
    const verifyCur = await apiFetch(`/api/admin/growth/curators/${curatorId}/verify`, {
      method: "POST",
      token: adminToken,
      body: { verified: true, verificationStatus: "verified", featured: true },
    });
    assert.equal(verifyCur.status, 200);
    assert.ok(verifyCur.json.curator.lastCheckedAt);

    const pOrg = await apiFetch(`/api/workspaces/${artistAWsId}/playlists`, {
      method: "POST",
      token: artistAToken,
      body: {
        title: "Midnight Alté Selects",
        description: "Organic weekly alté selections.",
        genre: "Afrobeats",
        submissionOpen: true,
      },
    });
    assert.equal(pOrg.status, 201);

    const pSp = await apiFetch(`/api/workspaces/${artistAWsId}/playlists`, {
      method: "POST",
      token: artistAToken,
      body: {
        title: "Partner Spotlight Mix",
        description: "Partner curated showcase.",
        genre: "Afrobeats",
        submissionOpen: true,
      },
    });
    assert.equal(pSp.status, 201);

    await apiFetch(`/api/admin/growth/playlists/${pSp.json.playlist.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { sponsored: true, sponsorLabel: "Partner Label", verificationStatus: "verified" },
    });

    const curDisc = await apiFetch(`/api/workspaces/${artistBWsId}/discovery/curators-playlists`, {
      token: artistBToken,
    });
    assert.equal(curDisc.status, 200, curDisc.text);
    assert.ok(curDisc.json.nonGuaranteeNotice.includes("never"));
    assert.ok(curDisc.json.editorialPlaylists.some((p: any) => p.id === pOrg.json.playlist.id));
    assert.ok(curDisc.json.sponsoredPlaylists.some((p: any) => p.id === pSp.json.playlist.id));

    // Create active commission opportunity + expired un-tracked opportunity
    const oppActive = await apiFetch("/api/admin/growth/opportunities", {
      method: "POST",
      token: adminToken,
      body: {
        title: "West Africa Sync Commission 2026",
        organizer: "Lagos Film Collective",
        sourceName: "Lagos Film Portal",
        opportunityType: "commission",
        summary: "Commissioned original score brief for West African creators.",
        genres: ["Afrobeats"],
        deadline: isoDaysFromNow(4),
        verificationStatus: "verified",
        status: "published",
      },
    });
    assert.equal(oppActive.status, 201);
    const activeOppId = oppActive.json.opportunity.id;

    const oppExpired = await apiFetch("/api/admin/growth/opportunities", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Past Call 2024",
        organizer: "Old Org",
        opportunityType: "grant",
        summary: "Already closed open call.",
        genres: ["Afrobeats"],
        deadline: "2024-01-10",
        verificationStatus: "verified",
        status: "published",
      },
    });
    assert.equal(oppExpired.status, 201);

    const artistOpps = await apiFetch(`/api/workspaces/${artistAWsId}/opportunities`, {
      token: artistAToken,
    });
    assert.equal(artistOpps.status, 200);
    const foundActive = artistOpps.json.opportunities.find((o: any) => o.id === activeOppId);
    assert.ok(foundActive);
    assert.equal(foundActive.expiryStatus, "closing_soon");
    assert.equal(foundActive.sourceName, "Lagos Film Portal");
    assert.equal(
      artistOpps.json.opportunities.some((o: any) => o.id === oppExpired.json.opportunity.id),
      false,
      "Un-tracked expired opportunity must be excluded by default"
    );

    const withExpired = await apiFetch(`/api/workspaces/${artistAWsId}/opportunities?includeExpired=true`, {
      token: artistAToken,
    });
    assert.ok(
      withExpired.json.opportunities.some((o: any) => o.id === oppExpired.json.opportunity.id && o.expiryStatus === "expired")
    );
  });

  it("5. Connects KH Sessions, KH Culture stories, Release Comparisons, and Public Artist Hub cleanly", async () => {
    // Seed a published KH Session & a draft KH Session + a published KH Culture story
    db.createKhSessionEpisode({
      slug: "kora-pulse-session-p3",
      episodeNumber: 12,
      title: "Inside Golden Harmattan",
      subtitle: "Acoustic breakdown and animation diary",
      description: "Full conversation with Kora Pulse.",
      workspaceId: artistAWsId,
      artistName: "Kora Pulse",
      artistSlug: artistASlug,
      releaseId: releaseAId,
      productionStage: "published",
      status: "published",
      artistReviewStatus: "approved",
      usesHostCharacter: true,
      assets: [],
      publishedAt: new Date().toISOString(),
      createdBy: "admin_p3",
    } as any);

    db.createKhSessionEpisode({
      slug: "kora-pulse-draft-session-p3",
      episodeNumber: 13,
      title: "PRIVATE DRAFT SESSION SECRET",
      description: "Pending artist review",
      workspaceId: artistAWsId,
      artistName: "Kora Pulse",
      productionStage: "artist_review",
      status: "draft",
      artistReviewStatus: "pending",
      usesHostCharacter: true,
      assets: [],
      createdBy: "admin_p3",
    } as any);

    db.createCmsBlogPost({
      slug: "kora-pulse-editorial-p3",
      title: "How Kora Pulse Built Golden Harmattan",
      subtitle: "Behind the percussion and Lagos recording sessions",
      pillar: "artist",
      pillarLabel: "Artist Story",
      franchise: "origin_stories",
      status: "published",
      editorialStage: "published",
      sourceWorkspaceId: artistAWsId,
      sourceReleaseId: releaseAId,
      artistSlug: artistASlug,
      excerpt: "Story excerpt.",
      body: ["Paragraph one."],
      readTime: "4 min read",
      author: { name: "KH Desk", role: "Editor", initials: "KD" },
      publishedAt: new Date().toISOString(),
    } as any);

    // Public Artist Hub exposes published KH Sessions & Culture Stories, NEVER draft sessions
    const pubArtist = await apiFetch(`/api/public/artists/${artistASlug}`);
    assert.equal(pubArtist.status, 200, pubArtist.text);
    assert.ok(pubArtist.json.artist.khSessions.some((s: any) => s.slug === "kora-pulse-session-p3"));
    assert.ok(pubArtist.json.artist.cultureStories.some((c: any) => c.slug === "kora-pulse-editorial-p3"));
    assert.equal(pubArtist.text.includes("PRIVATE DRAFT SESSION SECRET"), false);

    // Personalized Feed includes published session, excludes draft session & expired opportunity, and deduplicates IDs
    const feedRes = await apiFetch(`/api/workspaces/${artistAWsId}/feed`, { token: artistAToken });
    assert.equal(feedRes.status, 200, feedRes.text);
    const ids = feedRes.json.feed.items.map((i: any) => i.id);
    assert.equal(new Set(ids).size, ids.length, "Personalized feed item IDs must be deduplicated");
    assert.ok(ids.some((id: string) => id.startsWith("session:")), "Published KH Session should surface in feed");
    assert.equal(feedRes.text.includes("PRIVATE DRAFT SESSION SECRET"), false);
    assert.equal(feedRes.text.includes("Past Call 2024"), false);

    // Attribution & Intelligence return separated releaseComparisons
    const attrRes = await apiFetch(`/api/workspaces/${artistAWsId}/growth/attribution`, {
      token: artistAToken,
    });
    assert.equal(attrRes.status, 200, attrRes.text);
    const comp = attrRes.json.releaseComparisons.find((r: any) => r.releaseId === releaseAId);
    assert.ok(comp);
    assert.equal(comp.distributionStatus, "live");
    assert.equal(comp.keedohubMeasured.smartLinkClicks >= 1, true);
    assert.equal(comp.artistEntered.hasOutcomes, false);

    // Next Actions includes pending KH Sessions artist_review action
    const intelA = await apiFetch(`/api/workspaces/${artistAWsId}/growth/intelligence`, { token: artistAToken });
    assert.equal(intelA.status, 200);
    assert.ok(intelA.json.intelligence.nextActions.some((na: any) => na.id.startsWith("na_khsessions_action_")));
  });

  it("6. Enforces Moderation reporting & Admin RBAC (support read-only vs admin mutation) on Growth Health", async () => {
    // Support role allowed GET /api/admin/growth/health
    const supHealth = await apiFetch("/api/admin/growth/health", { token: supportToken });
    assert.equal(supHealth.status, 200, supHealth.text);
    assert.ok(supHealth.json.health);

    // Support role denied mutations
    const supMutate = await apiFetch("/api/admin/growth/opportunities", {
      method: "POST",
      token: supportToken,
      body: { title: "Unauthorized", organizer: "Test", summary: "Blocked" },
    });
    assert.equal(supMutate.status, 403);

    // Report a collaboration target and resolve via admin
    const colReq = await apiFetch(`/api/workspaces/${artistAWsId}/collaborations/requests`, {
      method: "POST",
      token: artistAToken,
      body: {
        recipientWorkspaceId: artistCWsId, // opt-out -> 404
        projectTitle: "Test",
        collaborationType: "Producer",
        message: "Collaboration invite to an opted-out artist test.",
      },
    });
    assert.equal(colReq.status, 404, "Cannot send collab invite to opted-out artist");

    const repRes = await apiFetch(`/api/workspaces/${artistAWsId}/moderation/report`, {
      method: "POST",
      token: artistAToken,
      body: {
        targetType: "collaborator",
        targetId: artistBWsId,
        targetTitle: "Zuri Echo",
        reason: "Testing moderation report workflow for collaborator safety.",
      },
    });
    assert.equal(repRes.status, 201, repRes.text);
    const reportId = repRes.json.report.id;

    const supResolve = await apiFetch(`/api/admin/growth/reports/${reportId}/resolve`, {
      method: "POST",
      token: supportToken,
      body: { status: "action_taken", hideTarget: true },
    });
    assert.equal(supResolve.status, 403);

    const adminResolve = await apiFetch(`/api/admin/growth/reports/${reportId}/resolve`, {
      method: "POST",
      token: adminToken,
      body: { status: "action_taken", hideTarget: true, resolutionNote: "Paused collaborator visibility." },
    });
    assert.equal(adminResolve.status, 200, adminResolve.text);
    assert.equal(adminResolve.json.report.status, "action_taken");
  });
});
