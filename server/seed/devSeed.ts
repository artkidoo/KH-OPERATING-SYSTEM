import crypto from "node:crypto";
import zlib from "node:zlib";
import { db } from "../db";

const DEV_SEED_ARTIST_EMAIL = "artist@keedohub.local";
const DEV_SEED_BRAND_EMAIL = "brand@keedohub.local";

// CRC32 lookup for valid PNG chunk encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Generates a crisp, self-contained editorial geometric PNG data URI
 * without any external network dependencies.
 */
export function makeInlineArtworkPngDataUri(
  bgTop: [number, number, number],
  bgBottom: [number, number, number],
  accent: [number, number, number],
  size = 160
): string {
  const width = size;
  const height = size;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const cx = width * 0.52;
  const cy = height * 0.48;
  const outerR = width * 0.34;
  const innerR = width * 0.17;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    const ty = y / (height - 1);

    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 4;
      let r = Math.round(bgTop[0] + (bgBottom[0] - bgTop[0]) * ty);
      let g = Math.round(bgTop[1] + (bgBottom[1] - bgTop[1]) * ty);
      let b = Math.round(bgTop[2] + (bgBottom[2] - bgTop[2]) * ty);

      // Subtle architectural grid lines
      if (x % 32 === 0 || y % 32 === 0) {
        r = Math.min(255, r + 8);
        g = Math.min(255, g + 8);
        b = Math.min(255, b + 10);
      }

      // Concentric ring + diagonal accent beam
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(dist - outerR) < 2.2) {
        r = accent[0];
        g = accent[1];
        b = accent[2];
      } else if (dist < innerR) {
        const blend = 0.78 - (dist / innerR) * 0.35;
        r = Math.round(r * (1 - blend) + accent[0] * blend);
        g = Math.round(g * (1 - blend) + accent[1] * blend);
        b = Math.round(b * (1 - blend) + accent[2] * blend);
      }

      // Crisp corner framing rule
      const margin = Math.round(width * 0.09);
      const onBox =
        ((x === margin || x === width - margin) && y >= margin && y <= height - margin) ||
        ((y === margin || y === height - margin) && x >= margin && x <= width - margin);
      if (onBox) {
        r = Math.min(255, r + 40);
        g = Math.min(255, g + 40);
        b = Math.min(255, b + 46);
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const pngBuffer = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);

  return `data:image/png;base64,${pngBuffer.toString("base64")}`;
}

export interface DevSeedSummary {
  seededArtist: boolean;
  seededBrand: boolean;
  seededBrandRoomAssets: number;
  artistEmail: string;
  brandEmail: string;
}

/**
 * Idempotently seeds realistic non-production development data:
 * - Standard Artist account (`artist@keedohub.local`) with releases, project, deliverables, docs, notifications
 * - Standard Brand account (`brand@keedohub.local`) with Brand Core/DNA, products, moments, deliverables, docs
 * - Internal KeedoHub Brand Room collection + showcase assets
 * Never grants admin roles to seeded customer accounts and refuses production unless explicit opt-in.
 */
export async function seedDevelopmentData(options: { forceProd?: boolean } = {}): Promise<DevSeedSummary> {
  const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  if (isProd && !options.forceProd) {
    throw new Error("Refusing to seed development accounts in NODE_ENV=production.");
  }

  await db.initialize();

  let seededArtist = false;
  let seededBrand = false;
  let seededBrandRoomAssets = 0;

  const coverPng = makeInlineArtworkPngDataUri([11, 12, 18], [26, 18, 34], [225, 29, 72]);
  const promoPng = makeInlineArtworkPngDataUri([15, 23, 42], [17, 24, 39], [245, 158, 11]);
  const brandPng = makeInlineArtworkPngDataUri([8, 18, 38], [16, 30, 58], [37, 99, 235]);

  // 1. Seed Artist Workspace Account
  const existingArtist = db.getUserByEmail(DEV_SEED_ARTIST_EMAIL);
  if (!existingArtist) {
    const devArtistPass = process.env.DEV_ARTIST_PASSWORD || "KeedoArtistDev!2026";
    const artistUser = db.createUser(DEV_SEED_ARTIST_EMAIL, devArtistPass, "Luna Vance");
    db.updateUserSystemRole(artistUser.id, "user");
    artistUser.emailVerified = true;
    artistUser.emailVerifiedAt = new Date().toISOString();

    const artistWs = db.createWorkspace(
      artistUser.id,
      "Luna Vance Studio OS",
      "artist",
      "Afro-Fusion & Alt-R&B artist building intentional sonic and visual worlds.",
      "Afro-Fusion / Alt-R&B",
      coverPng
    );
    artistWs.settings = {
      ...(artistWs.settings || {}),
      onboardingCompleted: true,
      defaultCurrency: "USD",
    };
    db.updateDefaultWorkspaceId(artistUser.id, artistWs.id);

    db.upsertWorkspaceSubscription(artistWs.id, { userId: artistUser.id, tier: "free" });

    db.updateArtistDNA(artistWs.id, {
      artistIdentity: "Luna Vance",
      genre: "Afro-Fusion",
      soundDescription: "Warm analog Rhodes, syncopated Lagos percussion, and late-night vocal harmonies.",
      audienceDemographics: "Night-drive listeners, indie R&B curators, Lagos/London diaspora.",
      visualDirection: "Crimson obsidian grain, brutalist swiss typography, high-contrast film stills.",
      contentPillars: ["Studio Sessions", "Lyric Storytelling", "Visual Worldbuilding"],
      platforms: ["Spotify", "Apple Music", "Instagram", "TikTok"],
    });

    const project = db.createProject(artistWs.id, {
      title: "Midnight in Lagos — Q4 Release Campaign",
      description: "Full cover system, 6-week rollout sequence, and EPK deliverables for lead single.",
      category: "release",
      status: "in-progress",
      priority: "high",
      budget: 650,
      currency: "USD",
      deadline: "2026-11-20",
      tags: ["single", "rollout", "artwork"],
      tasks: [
        { id: "tsk_art_1", text: "Approve master cover artwork v1", completed: false, priority: "urgent", status: "review" },
        { id: "tsk_art_2", text: "Finalize Spotify Canvas 9:16 loop brief", completed: false, priority: "high", status: "in-progress" },
      ],
    });

    const release = db.createRelease(artistWs.id, {
      title: "Midnight in Lagos",
      artistName: "Luna Vance",
      genre: "Afro-Fusion",
      releaseType: "Single",
      releaseDate: "2026-11-28",
      status: "ready",
      narrative: "A nocturnal drive from Victoria Island to Lekki captured over warm analog synths.",
      coverUrl: coverPng,
      phases: [],
      checklist: [],
    });

    db.createAsset(artistWs.id, {
      name: "Midnight in Lagos — Cover Master",
      category: "cover",
      url: coverPng,
      size: 184000,
      mimeType: "image/png",
      tags: ["cover", "3000x3000"],
      metadata: { approved: true, releaseId: release.id },
      projectId: project.id,
      releaseId: release.id,
      assetKind: "cover",
      visibility: "workspace_shared",
    });

    db.createAsset(artistWs.id, {
      name: "Midnight in Lagos — Social Teaser Still",
      category: "image",
      url: promoPng,
      size: 142000,
      mimeType: "image/png",
      tags: ["social", "teaser"],
      metadata: { approved: false, releaseId: release.id },
      projectId: project.id,
      releaseId: release.id,
      assetKind: "visual",
      visibility: "workspace_shared",
    });

    db.createBusinessDocument(artistWs.id, {
      documentType: "company_letter",
      status: "draft",
      title: "Midnight in Lagos — Producer Split Agreement",
      content: {
        html: "<p>Master &amp; Publishing split allocation for Midnight in Lagos (Luna Vance 70% / Studio Producer 30%).</p>",
      },
    });

    const req = db.createCreativeRequest(artistWs.id, {
      userId: artistUser.id,
      projectId: project.id,
      releaseId: release.id,
      serviceId: "cover-art",
      serviceName: "Master Cover Artwork & Single Packaging",
      budget: 280,
      currency: "USD",
      deadline: "2026-11-18",
      briefDetails: "3000x3000px square cover + social rollout crops adhering to crimson/obsidian palette.",
      status: "review",
      title: "Midnight in Lagos — Cover Packaging",
      requestType: "artwork",
      lifecycleStatus: "CLIENT_REVIEW",
      assignedStudio: "artwork",
      assignedProducer: "KeedoHub Studio Director",
      priority: "high",
      clientVisibleNotes: "Version 1 cover concept is ready in Client Review. Approve or submit targeted revision notes.",
    });

    const job = db.getProductionJobByRequestId(req.id);
    if (job && job.deliverables[0]) {
      db.addDeliverableVersion(job.id, job.deliverables[0].id, {
        title: "Midnight in Lagos — Cover v1 Proof",
        previewUrl: coverPng,
        fileUrl: coverPng,
        fileType: "image/png",
        fileSize: "1.84 MB",
        notes: "3000x3000px RGB DSP master preview ready for review.",
        uploadedBy: "KeedoHub Studio Director",
        status: "client_review",
      });
    }

    db.addNotification(
      artistWs.id,
      "Deliverable Ready for Review",
      "Cover Packaging v1 for 'Midnight in Lagos' is ready for your approval.",
      "request"
    );

    seededArtist = true;
  }

  // 2. Seed Brand Workspace Account
  const existingBrand = db.getUserByEmail(DEV_SEED_BRAND_EMAIL);
  if (!existingBrand) {
    const devBrandPass = process.env.DEV_BRAND_PASSWORD || "KeedoBrandDev!2026";
    const brandUser = db.createUser(DEV_SEED_BRAND_EMAIL, devBrandPass, "Nadia Okafor");
    db.updateUserSystemRole(brandUser.id, "user");
    brandUser.emailVerified = true;
    brandUser.emailVerifiedAt = new Date().toISOString();

    const brandWs = db.createWorkspace(
      brandUser.id,
      "Kinetix Design Labs",
      "brand",
      "Independent product design consultancy shipping visual systems and flagship brand guidelines.",
      "technology_saas",
      brandPng
    );
    brandWs.settings = {
      ...(brandWs.settings || {}),
      onboardingCompleted: true,
      defaultCurrency: "USD",
    };
    db.updateDefaultWorkspaceId(brandUser.id, brandWs.id);

    db.upsertWorkspaceSubscription(brandWs.id, { userId: brandUser.id, tier: "free" });

    db.updateBrandDNA(brandWs.id, {
      identity: "Kinetix Design Labs",
      positioning: "Architectural brand systems and product launch kits for ambitious tech teams.",
      businessCategory: "technology_saas",
      audience: "Seed-to-Series-B founders and Heads of Brand",
      valueProposition: "Unified visual identity, decks, and campaign assets delivered without agency bloat.",
      voice: "Architectural, crisp, confident, devoid of filler",
      contentPillars: ["System Design", "Launch Case Studies", "Founder Guidelines"],
      growthGoals: ["Expand quarterly brand retainer clients", "Ship flagship v2 web identity"],
    });

    const brandProject = db.createProject(brandWs.id, {
      title: "Q4 Rebrand & Investor Deck Rollout",
      description: "Core vector system, pitch deck templates, and customer announcement collateral.",
      category: "brand",
      status: "in-progress",
      priority: "high",
      budget: 1200,
      currency: "USD",
      deadline: "2026-12-10",
      tags: ["brand", "identity", "deck"],
      tasks: [
        { id: "tsk_br_1", text: "Review vector logo grid v1", completed: false, priority: "high", status: "review" },
        { id: "tsk_br_2", text: "Sign off Q4 Company Profile PDF", completed: false, priority: "medium", status: "in-progress" },
      ],
    });

    db.createProduct(brandWs.id, {
      name: "Flagship Brand Architecture Kit",
      type: "service",
      tagline: "Complete identity tokens, typography hierarchy & pitch deck.",
      description: "Turnkey 3-week brand foundation package.",
      category: "brand_system",
      pricing: { amount: 2400, currency: "USD", billingInterval: "one_time" },
      targetAudience: "B2B SaaS Founders",
      keyFeatures: ["Vector Logo Suite", "Figma Design Tokens", "20-Slide Deck"],
      benefits: ["Ship cohesive launches 4x faster"],
      uniqueSellingPoints: ["Backed by persistent Brand DNA memory"],
      status: "active",
    });

    db.createMilestone(brandWs.id, {
      title: "Q4 Flagship Brand Unveiling",
      targetDate: "2026-12-15",
      status: "in-progress",
      completed: false,
      momentCategory: "product_launch",
      recurrence: "one_time",
      notes: "Coordinate social announcement assets with investor deck PDF.",
    });

    db.createBusinessDocument(brandWs.id, {
      documentType: "company_profile",
      status: "draft",
      title: "Kinetix Design Labs — Capabilities & Profile",
      content: {
        html: "<p>Kinetix Design Labs builds structured design systems and investor-ready visual infrastructure.</p>",
      },
    });

    db.createAsset(brandWs.id, {
      name: "Kinetix Primary Geometric Mark",
      category: "brand",
      url: brandPng,
      size: 164000,
      mimeType: "image/png",
      tags: ["logo", "vector", "brand"],
      metadata: { approved: true },
      projectId: brandProject.id,
      assetKind: "visual",
      visibility: "workspace_shared",
    });

    const brandReq = db.createCreativeRequest(brandWs.id, {
      userId: brandUser.id,
      projectId: brandProject.id,
      serviceId: "brand_identity",
      serviceName: "Brand Identity System & Vector Suite",
      budget: 450,
      currency: "USD",
      deadline: "2026-12-04",
      briefDetails: "Ultramarine & bone design tokens, vector logomark suite, and executive PDF guidelines.",
      status: "review",
      title: "Kinetix Identity System & Guidelines",
      requestType: "brand asset",
      lifecycleStatus: "CLIENT_REVIEW",
      assignedStudio: "brand_asset",
      assignedProducer: "KeedoHub Studio Director",
      priority: "high",
      clientVisibleNotes: "Logo suite v1 and color tokens uploaded for review.",
    });

    const brandJob = db.getProductionJobByRequestId(brandReq.id);
    if (brandJob && brandJob.deliverables[0]) {
      db.addDeliverableVersion(brandJob.id, brandJob.deliverables[0].id, {
        title: "Kinetix Vector Marks v1 Proof",
        previewUrl: brandPng,
        fileUrl: brandPng,
        fileType: "image/png",
        fileSize: "1.42 MB",
        notes: "Primary geometric mark and grid proportions ready for sign-off.",
        uploadedBy: "KeedoHub Studio Director",
        status: "client_review",
      });
    }

    db.addNotification(
      brandWs.id,
      "Brand Identity v1 Uploaded",
      "Vector mark proofs for Kinetix Design Labs are awaiting executive review.",
      "request"
    );

    seededBrand = true;
  }

  // 3. Seed Internal KeedoHub Brand Room Showcase Collection & Assets (if empty)
  if (db.getBrandRoomAssets().length === 0) {
    const col = db.createBrandRoomCollection({
      name: "KeedoHub OS Growth Kit",
      category: "platform_awareness",
      description: "Core launch campaigns showcasing Artist OS, Brand OS, and Studio Production.",
      targetChannel: "Instagram, X & LinkedIn",
      createdBy: "system_seed",
    });

    db.createBrandRoomAsset({
      title: "Artist OS Launch Editorial Square",
      collectionId: col.id,
      category: "artist_focused",
      objective: "Acquire independent recording artists & release managers",
      targetAudience: "Independent Recording Artists",
      topic: "6-Week Release Sequencing Inside One Operating System",
      keyMessage: "Connect Artist DNA, master audio, cover approvals, and rollout deliverables without scattered tabs.",
      formatId: "ig_feed",
      layoutId: "kinetic_poster",
      paletteId: "keedo_crimson_obsidian",
      eyebrow: "KEEDOHUB ARTIST OS",
      headline: "Stop Shipping Releases Out of Scattered Folders.",
      subheadline: "One Creative OS for cover direction, audio mastering vault, EPKs, and 6-week launch momentum.",
      bodyCopy: "Engineered for recording artists who treat every drop as a cohesive world.",
      ctaLabel: "Launch Artist Workspace",
      caption: "Every Friday, 100,000+ songs land on DSPs.\nThe difference is the system behind the rollout.\n\nStep into KeedoHub Artist OS.",
      hashtags: ["#KeedoHub", "#ArtistOS", "#MusicRollout"],
      altText: "KeedoHub Artist OS dark crimson editorial square poster",
      status: "approved",
      approvedBy: "KeedoHub Editorial",
      approvedAt: new Date().toISOString(),
      aiAssisted: false,
      aiSource: "editorial_engine",
      variants: [],
      exportHistory: [],
      publicationLog: [],
      createdBy: "system_seed",
      createdByName: "KeedoHub Brand Room",
    });

    db.createBrandRoomAsset({
      title: "Brand OS Split Architecture Card",
      collectionId: col.id,
      category: "brand_focused",
      objective: "Convert founders and agencies onto Brand OS",
      targetAudience: "Founders & Creative Studios",
      topic: "Persistent Brand DNA + Business Documents",
      keyMessage: "Keep brand tokens, offers, contracts, and production briefs synchronized in one workspace.",
      formatId: "linkedin_post",
      layoutId: "split_showcase",
      paletteId: "keedo_cobalt_brand",
      eyebrow: "KEEDOHUB BRAND OS",
      headline: "One Source of Truth for Brand DNA & Client Delivery.",
      subheadline: "Align positioning, business documents, and studio deliverables inside an isolated operating hub.",
      bodyCopy: "Built for founders who replace 6 disconnected SaaS tabs with one structured studio workflow.",
      ctaLabel: "Open Brand Workspace",
      caption: "Fragmented brand tools create fragmented customer experiences.\n\nUnify positioning, documents, and production briefs inside KeedoHub.",
      hashtags: ["#KeedoHub", "#BrandOS", "#CreativeInfrastructure"],
      altText: "KeedoHub Brand OS split showcase landscape card",
      status: "in_review",
      aiAssisted: false,
      aiSource: "editorial_engine",
      variants: [],
      exportHistory: [],
      publicationLog: [],
      createdBy: "system_seed",
      createdByName: "KeedoHub Brand Room",
    });

    db.createBrandRoomAsset({
      title: "Creative Manifesto Broadsheet Card",
      collectionId: col.id,
      category: "platform_awareness",
      objective: "Establish editorial brand authority across Stories & Feed",
      targetAudience: "Artists & Creative Directors",
      topic: "Context Over Generic Prompts",
      keyMessage: "Great art direction comes from persistent creative memory, not one-off prompts.",
      formatId: "ig_story",
      layoutId: "manifesto_column",
      paletteId: "keedo_warm_bone",
      eyebrow: "CREATIVE OPERATING SYSTEM",
      headline: "Context Beats Prompting Every Single Time.",
      subheadline: "Your sound, typography, visual guardrails, and upcoming deadlines live inside one living system.",
      bodyCopy: "No disposable tabs. Every brief builds enduring catalog value.",
      ctaLabel: "Start Free on KeedoHub",
      caption: "Context beats one-off prompting.\n\nExplore KeedoHub.",
      hashtags: ["#KeedoHub", "#CreativeOS"],
      altText: "Warm bone editorial story card manifesto",
      status: "draft",
      aiAssisted: false,
      aiSource: "editorial_engine",
      variants: [],
      exportHistory: [],
      publicationLog: [],
      createdBy: "system_seed",
      createdByName: "KeedoHub Brand Room",
    });

    seededBrandRoomAssets = 3;
  }

  db.save();

  return {
    seededArtist,
    seededBrand,
    seededBrandRoomAssets,
    artistEmail: DEV_SEED_ARTIST_EMAIL,
    brandEmail: DEV_SEED_BRAND_EMAIL,
  };
}

/**
 * Safely deletes all ephemeral `@keedohub.demo` users and their workspaces/records
 * without affecting real user accounts, dev seed accounts (`@keedohub.local`), or admins.
 */
export async function resetDemoData(options: { forceProd?: boolean } = {}): Promise<{
  removedUsers: number;
  removedWorkspaces: number;
}> {
  const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";
  if (isProd && !options.forceProd) {
    throw new Error("Refusing to run demo reset in NODE_ENV=production.");
  }

  await db.initialize();
  const rawDb = (db as any).data;
  const demoUserIds = new Set<string>(
    (rawDb.users || [])
      .filter((u: any) => String(u.email || "").toLowerCase().endsWith("@keedohub.demo"))
      .map((u: any) => u.id)
  );
  const demoWsIds = new Set<string>(
    (rawDb.workspaces || [])
      .filter((w: any) => demoUserIds.has(w.ownerId))
      .map((w: any) => w.id)
  );

  if (demoUserIds.size === 0 && demoWsIds.size === 0) {
    return { removedUsers: 0, removedWorkspaces: 0 };
  }

  rawDb.users = (rawDb.users || []).filter((u: any) => !demoUserIds.has(u.id));
  rawDb.sessions = (rawDb.sessions || []).filter((s: any) => !demoUserIds.has(s.userId));
  rawDb.workspaces = (rawDb.workspaces || []).filter((w: any) => !demoWsIds.has(w.id));
  rawDb.workspace_members = (rawDb.workspace_members || []).filter(
    (m: any) => !demoWsIds.has(m.workspaceId) && !demoUserIds.has(m.userId)
  );

  const wsScopedCollections = [
    "artist_dna",
    "brand_dna",
    "brand_cores",
    "products",
    "projects",
    "folders",
    "milestones",
    "assets",
    "releases",
    "campaigns",
    "content_pillars",
    "content_items",
    "business_documents",
    "creative_memories",
    "creative_memory_items",
    "memory_candidates",
    "memory_block_rules",
    "notifications",
    "activity_logs",
    "creative_requests",
    "studio_requests",
    "studio_quotes",
    "studio_projects",
    "studio_deliverables",
    "studio_revisions",
    "studio_messages",
    "radar_signals",
    "performance_metrics",
    "growth_insights",
    "workspace_goals",
    "comments",
    "approval_requests",
    "revisions",
    "support_tickets",
    "production_jobs",
    "subscriptions",
    "payment_transactions",
    "billing_audit_logs",
    "notification_outbox",
  ];

  for (const key of wsScopedCollections) {
    if (!Array.isArray(rawDb[key])) continue;
    rawDb[key] = rawDb[key].filter(
      (row: any) =>
        (!row?.workspaceId || !demoWsIds.has(row.workspaceId)) &&
        (!row?.userId || !demoUserIds.has(row.userId))
    );
  }

  db.save();
  return {
    removedUsers: demoUserIds.size,
    removedWorkspaces: demoWsIds.size,
  };
}

// CLI execution when invoked directly
const isMain = Boolean(process.argv[1] && /devSeed\.(ts|js|cjs|mjs)$/i.test(process.argv[1]));

if (isMain) {
  const cmd = process.argv[2] || "seed:dev";
  const argValue = (flag: string): string | undefined => {
    const idx = process.argv.indexOf(flag);
    if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
    return undefined;
  };

  (async () => {
    try {
      if (cmd === "seed:dev") {
        const summary = await seedDevelopmentData();
        console.log("[KeedoHub Seed] Complete:", JSON.stringify(summary));
      } else if (cmd === "reset:demo") {
        const res = await resetDemoData();
        console.log("[KeedoHub Demo Reset] Complete:", JSON.stringify(res));
      } else if (cmd === "provision:admin") {
        await db.initialize();
        const email = argValue("--email") || process.env.ADMIN_PROVISION_EMAIL || "";
        const password = argValue("--password") || process.env.ADMIN_PROVISION_PASSWORD || "";
        const fullName = argValue("--name") || process.env.ADMIN_PROVISION_NAME || "KeedoHub Owner";
        const out = db.provisionSuperAdminFromCli({ email, password, fullName });
        console.log(
          `[KeedoHub Admin Provision] ${out.created ? "Created" : "Updated"} super_admin '${out.user.email}' (${out.user.id}).`
        );
      } else {
        console.error(`Unknown command: ${cmd}. Use seed:dev | reset:demo | provision:admin`);
        process.exit(1);
      }
      await db.shutdown();
    } catch (err: any) {
      console.error("[KeedoHub CLI Error]", err?.message || err);
      process.exit(1);
    }
  })();
}
