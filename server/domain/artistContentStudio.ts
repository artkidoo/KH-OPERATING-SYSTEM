import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type {
  ArtistContentStudioAspectRatio,
  ArtistContentStudioCollectionId,
  ArtistContentStudioCollectionMeta,
  ArtistContentStudioTemplate,
  ArtistContentStudioThemeMode,
} from "../../src/types";
import {
  getPromoPackTemplateByKey,
  PROMO_PACK_TEMPLATES,
  type PromoPackDetails,
} from "./campaignTemplates.js";
import {
  buildSolidPromoPngFallback,
  renderPromoPackPosterPngAsync,
} from "./promoPackRenderer.js";
import {
  contrastInkOnHex,
  ensureFilmGrainTilePath,
  isHexLight,
  mvgText,
  normalizeHex,
  shiftHex,
} from "./artworkPrimitives.js";

const execFileAsync = promisify(execFile);

export const ARTIST_CONTENT_STUDIO_COLLECTIONS: ArtistContentStudioCollectionMeta[] = [
  {
    id: "artist_identity",
    label: "Signature Identity",
    shortLabel: "Identity",
    description:
      "Flagship portraits, booking dossiers, and era introduction plates crafted directly from your Artist DNA.",
    artDirectionNote: "Monolith portrait sleeves, crisp Swiss dossiers, and editorial intro plates.",
    order: 1,
  },
  {
    id: "music_listening_culture",
    label: "Music Drops & Listening",
    shortLabel: "Music Drops",
    description:
      "Always-on vinyl drop posters, mixtape collages, and catalog listening frames that keep your sound circulating.",
    artDirectionNote: "Floating jewel-case bevels, torn xerox collage, and tactile sleeve craft.",
    order: 2,
  },
  {
    id: "artist_announcements",
    label: "Shows & Announcements",
    shortLabel: "Shows & News",
    description:
      "High-urgency gig flyers, late-night club cards, and weekend tour routing posters ready to drop fast.",
    artDirectionNote: "Wheatpaste torn flyers, dual-aperture nocturnal neon, and brutalist tour ledgers.",
    order: 3,
  },
  {
    id: "fan_engagement",
    label: "Fan Moments & Prompts",
    shortLabel: "Fan Moments",
    description:
      "Shareable zine cards, broadcast prompts, and superfan conversation starters built for IG, WhatsApp Status, and Stories.",
    artDirectionNote: "Taped polaroid insets, kinetic outlined display stacks, and interactive callouts.",
    order: 4,
  },
  {
    id: "editorial_statements",
    label: "Voice & Manifesto",
    shortLabel: "Voice",
    description:
      "High-contrast manifesto monographs, lyric pull-quotes, and bold cultural commentary cards for a lasting artist voice.",
    artDirectionNote: "Serif-led broadsheets, stark paper/obsidian contrast, and disciplined negative space.",
    order: 5,
  },
  {
    id: "behind_the_music",
    label: "Inside the Studio",
    shortLabel: "Studio Life",
    description:
      "Studio diary contact sheets, track anatomy breakdowns, and creative process notes giving listeners real craft access.",
    artDirectionNote: "35mm contact frames, drafting blueprint grids, and technical studio annotations.",
    order: 6,
  },
  {
    id: "community_culture",
    label: "Scene & Culture",
    shortLabel: "Culture",
    description:
      "Listening party invitations, archival recap triptychs, and scene-building cultural moments with zero fabricated stats.",
    artDirectionNote: "Perforated VIP passes, circular vignette apertures, and film-strip triptychs.",
    order: 7,
  },
];

const ASPECT_DIMENSIONS: Record<ArtistContentStudioAspectRatio, { width: number; height: number }> = {
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
};

const MIGRATED_PROMO_COLLECTION_MAP: Record<
  string,
  {
    collectionId: ArtistContentStudioCollectionId;
    subtitle: string;
    tierAccess: "free" | "pro";
    captionPrompt: string;
  }
> = {
  promo_04_artist_poster: {
    collectionId: "artist_identity",
    subtitle: "Polywrap Monolith Portrait",
    tierAccess: "free",
    captionPrompt: "Introduce your sound, city, and current creative chapter in two honest lines.",
  },
  promo_06_booking_promo: {
    collectionId: "artist_identity",
    subtitle: "Executive Booking Dossier",
    tierAccess: "pro",
    captionPrompt: "Share availability windows, performance format, and verified booking contact.",
  },
  promo_05_out_now: {
    collectionId: "music_listening_culture",
    subtitle: "Floating Sleeve Spotlight",
    tierAccess: "free",
    captionPrompt: "Spotlight a current anthem or catalog cut worth rediscovering this week.",
  },
  promo_07_mixtape_download: {
    collectionId: "music_listening_culture",
    subtitle: "Bootleg Jewel-Sleeve Collage",
    tierAccess: "free",
    captionPrompt: "Highlight a tape, deluxe drop, or direct-to-fan listening link.",
  },
  promo_09_social_media: {
    collectionId: "fan_engagement",
    subtitle: "Kinetic Zine & Polaroid",
    tierAccess: "free",
    captionPrompt: "Pull one sharp lyric or story hook and invite fans to reply in the comments.",
  },
  promo_01_next_gig: {
    collectionId: "artist_announcements",
    subtitle: "Torn-Flyer Live Announcement",
    tierAccess: "free",
    captionPrompt: "Drop venue, city, doors time, and ticket link with zero fluff.",
  },
  promo_02_night_club: {
    collectionId: "artist_announcements",
    subtitle: "Nocturnal Club Pass",
    tierAccess: "free",
    captionPrompt: "Built for late-night sets, residencies, and guest appearances.",
  },
  promo_03_weekend_tour: {
    collectionId: "artist_announcements",
    subtitle: "Brutalist Tour Routing Ledger",
    tierAccess: "pro",
    captionPrompt: "Map a 2–3 city run cleanly so fans can screenshot and share.",
  },
  promo_08_listening_party: {
    collectionId: "community_culture",
    subtitle: "Perforated Premiere Pass",
    tierAccess: "free",
    captionPrompt: "Invite core listeners, press, and collaborators into the room early.",
  },
  promo_10_event_recap: {
    collectionId: "community_culture",
    subtitle: "Archival Film-Strip Triptych",
    tierAccess: "free",
    captionPrompt: "Close a night or chapter honestly using real moments, city, and thank-yous.",
  },
};

const FIELD_META: Record<string, { label: string; placeholder: string }> = {
  gigVenue: { label: "Venue", placeholder: "Venue Name" },
  gigCity: { label: "City", placeholder: "Lagos / London" },
  gigDate: { label: "Show Date", placeholder: "Sat, 28 Dec" },
  gigDoorsTime: { label: "Doors Time", placeholder: "20:00" },
  ticketUrl: { label: "Ticket Link", placeholder: "keedohub.com.ng" },
  clubName: { label: "Club / Space", placeholder: "Club Name" },
  clubCity: { label: "City", placeholder: "City" },
  clubDate: { label: "Night Date", placeholder: "Fri, 03 Jan" },
  clubTime: { label: "Set Time", placeholder: "23:30" },
  tourTitle: { label: "Run / Tour Title", placeholder: "Weekend Run" },
  tourDatesSummary: { label: "Dates", placeholder: "Fri–Sun" },
  tourCities: { label: "Cities", placeholder: "Lagos · Abuja · Accra" },
  bookingEmail: { label: "Booking Email", placeholder: "booking@yourdomain.com" },
  bookingPhone: { label: "Booking Line", placeholder: "+234 …" },
  bookingAgent: { label: "Representative", placeholder: "Management / Self" },
  downloadUrl: { label: "Direct Link", placeholder: "https://…" },
  listeningPartyVenue: { label: "Space / Venue", placeholder: "Studio / Rooftop" },
  listeningPartyDate: { label: "Date", placeholder: "Thu, 15 Jan" },
  listeningPartyTime: { label: "Time", placeholder: "19:00" },
  listeningPartyRsvp: { label: "RSVP Note", placeholder: "DM for list" },
  socialHandle: { label: "Social Handle", placeholder: "@yourhandle" },
  recapVenueOrCity: { label: "City / Chapter", placeholder: "Lagos Session" },
};

const MIGRATED_PROMO_TEMPLATES: ArtistContentStudioTemplate[] = PROMO_PACK_TEMPLATES.map((tpl) => {
  const mapped = MIGRATED_PROMO_COLLECTION_MAP[tpl.key] || {
    collectionId: "artist_identity" as ArtistContentStudioCollectionId,
    subtitle: tpl.compositionDirection,
    tierAccess: "free" as const,
    captionPrompt: tpl.creativePurpose,
  };
  return {
    key: tpl.key,
    id: `cs_${tpl.key}`,
    collectionId: mapped.collectionId,
    title: tpl.title,
    subtitle: mapped.subtitle,
    creativePurpose: tpl.creativePurpose,
    artDirectionLabel: tpl.compositionDirection,
    compositionStyle: tpl.defaultVisualTreatment,
    sourceEngine: "migrated_promo_pack",
    legacyPromoPackKey: tpl.key,
    tierAccess: mapped.tierAccess,
    defaultAspectRatio: "1:1",
    supportedAspectRatios: ["1:1", "4:5", "9:16"],
    editableFields: [
      { key: "headline", label: "Display Headline", placeholder: tpl.title },
      { key: "subline", label: "Supporting Line / Era Tag", placeholder: "New Chapter · Live Visual" },
      ...tpl.requiredRealOrPlaceholderFields.map((fk) => ({
        key: fk as any,
        label: FIELD_META[fk]?.label || fk,
        placeholder: FIELD_META[fk]?.placeholder || "",
      })),
    ],
    captionPrompt: mapped.captionPrompt,
  };
});

const EDITORIAL_STUDIO_TEMPLATES: ArtistContentStudioTemplate[] = [
  {
    key: "cs_identity_bio_card",
    id: "cs_identity_bio_card",
    collectionId: "artist_identity",
    title: "Artist Introduction Card",
    subtitle: "Editorial Index Folio",
    creativePurpose: "A calm, magazine-grade first impression introducing your name, sonic lane, and city without noise.",
    artDirectionLabel: "Numbered Swiss Index Folio + Accent Masthead Rule",
    compositionStyle: "Editorial serif display with crisp monospace bio index and hairline margins.",
    sourceEngine: "editorial_studio",
    tierAccess: "free",
    defaultAspectRatio: "1:1",
    supportedAspectRatios: ["1:1", "4:5", "9:16"],
    editableFields: [
      { key: "headline", label: "Artist Statement", placeholder: "Built on late-night rhythm and honest stories." },
      { key: "subline", label: "Origin / Genre Note", placeholder: "Independent recording artist · Alternative Soul" },
      { key: "cta", label: "Footer CTA", placeholder: "EXPLORE MY WORLD" },
    ],
    captionPrompt: "Introduce yourself to new listeners arriving on your profile this week.",
  },
  {
    key: "cs_editorial_manifesto",
    id: "cs_editorial_manifesto",
    collectionId: "editorial_statements",
    title: "Manifesto Monograph",
    subtitle: "Obsidian Broadsheet",
    creativePurpose: "Anchor your artistic philosophy with a monumental typography-first manifesto card.",
    artDirectionLabel: "Monumental Serif Monograph + Oversized Red Chapter Index",
    compositionStyle: "Stark obsidian/ivory editorial frame with generous margins and ruled footer.",
    sourceEngine: "editorial_studio",
    tierAccess: "free",
    defaultAspectRatio: "1:1",
    supportedAspectRatios: ["1:1", "4:5", "9:16"],
    editableFields: [
      { key: "headline", label: "Core Statement", placeholder: "Consistency turns a single song into a real world." },
      { key: "subline", label: "Supporting Context", placeholder: "Why we build patiently instead of chasing quick noise." },
      { key: "cta", label: "Action / Sign-off", placeholder: "ARTIST NOTES" },
    ],
    captionPrompt: "Share a creative conviction or lesson that defines your music right now.",
  },
  {
    key: "cs_editorial_pullquote",
    id: "cs_editorial_pullquote",
    collectionId: "editorial_statements",
    title: "Lyric & Quote Split",
    subtitle: "Duotone Editorial Split",
    creativePurpose: "Spotlight one unforgettable lyric, interview quote, or thesis in a bold split-billboard composition.",
    artDirectionLabel: "Signal Red & Obsidian Split-Band Typography Card",
    compositionStyle: "High-impact vertical rhythm with italic serif hook and bold condensed anchor.",
    sourceEngine: "editorial_studio",
    tierAccess: "free",
    defaultAspectRatio: "1:1",
    supportedAspectRatios: ["1:1", "4:5", "9:16"],
    editableFields: [
      { key: "headline", label: "Standout Quote / Lyric", placeholder: "Every quiet room remembers a song told truthfully." },
      { key: "subline", label: "Attribution / Track Note", placeholder: "From the studio journal" },
      { key: "cta", label: "Footer Prompt", placeholder: "READ & LISTEN" },
    ],
    captionPrompt: "Let the quote breathe, then add one line on where it came from.",
  },
  {
    key: "cs_btm_studio_diary",
    id: "cs_btm_studio_diary",
    collectionId: "behind_the_music",
    title: "Studio Session Blueprint",
    subtitle: "Technical Process Sheet",
    creativePurpose: "Bring fans inside writing camps, late-night tracking sessions, and vocal takes with architectural clarity.",
    artDirectionLabel: "Dark Drafting Grid + Calibration Corner Marks",
    compositionStyle: "Blueprint grid, monospace session tags, and structured process notes.",
    sourceEngine: "editorial_studio",
    tierAccess: "free",
    defaultAspectRatio: "1:1",
    supportedAspectRatios: ["1:1", "4:5", "9:16"],
    editableFields: [
      { key: "headline", label: "Session Headline", placeholder: "3 AM Vocal Take That Changed The Record" },
      { key: "subline", label: "Process Breakdown", placeholder: "Stripped the drums, moved the bridge up, kept the first take." },
      { key: "cta", label: "Footer Tag", placeholder: "INSIDE THE SESSION" },
    ],
    captionPrompt: "Document one specific decision you made in the studio this week.",
  },
  {
    key: "cs_btm_track_anatomy",
    id: "cs_btm_track_anatomy",
    collectionId: "behind_the_music",
    title: "Song Anatomy Breakdown",
    subtitle: "Vinyl Editorial Split",
    creativePurpose: "Break down inspiration, arrangement, and mood behind a favorite track from your catalog.",
    artDirectionLabel: "Left Editorial Column + Right Vinyl Disc Groove Aperture",
    compositionStyle: "Split composition with crimson spine rule and precision circular disc artwork.",
    sourceEngine: "editorial_studio",
    tierAccess: "pro",
    defaultAspectRatio: "1:1",
    supportedAspectRatios: ["1:1", "4:5", "9:16"],
    editableFields: [
      { key: "headline", label: "Track Title / Focus", placeholder: "How We Built The Hook From A Voice Note" },
      { key: "subline", label: "Story Note", placeholder: "Recorded on a phone mic before the chords ever existed." },
      { key: "cta", label: "Call to Action", placeholder: "LISTEN CLOSER" },
    ],
    captionPrompt: "Walk listeners through the voice note, chord, or story that unlocked the song.",
  },
  {
    key: "cs_fan_broadcast_prompt",
    id: "cs_fan_broadcast_prompt",
    collectionId: "fan_engagement",
    title: "Community Broadcast Prompt",
    subtitle: "Diagonal Energy Card",
    creativePurpose: "Spark replies across IG Broadcast Channels, WhatsApp Status, and Stories with a sharp question.",
    artDirectionLabel: "Diagonal Color-Block Disruption + High-Contrast Plate",
    compositionStyle: "Bold angular block cut designed to stop mid-scroll thumbs on mobile.",
    sourceEngine: "editorial_studio",
    tierAccess: "free",
    defaultAspectRatio: "1:1",
    supportedAspectRatios: ["1:1", "4:5", "9:16"],
    editableFields: [
      { key: "headline", label: "Question For Fans", placeholder: "Which Unreleased Vibe Should Drop Next?" },
      { key: "subline", label: "Options / Prompt", placeholder: "A) Acoustic cut   B) Late-night groove   C) Full band flip" },
      { key: "cta", label: "Reply Prompt", placeholder: "DROP YOUR PICK" },
    ],
    captionPrompt: "Ask one specific question fans can answer in under five seconds.",
  },
];

export const ARTIST_CONTENT_STUDIO_TEMPLATES: ArtistContentStudioTemplate[] = [
  ...MIGRATED_PROMO_TEMPLATES,
  ...EDITORIAL_STUDIO_TEMPLATES,
];

export function getContentStudioTemplateByKey(key: string): ArtistContentStudioTemplate | undefined {
  return ARTIST_CONTENT_STUDIO_TEMPLATES.find((t) => t.key === key || t.id === key);
}

const FONT_DISPLAY = "Liberation-Sans-Narrow-Bold";
const FONT_SANS = "Liberation-Sans-Bold";
const FONT_BODY = "Liberation-Sans";
const FONT_SERIF = "Liberation-Serif-Bold";
const FONT_SERIF_ITALIC = "Liberation-Serif-Bold-Italic";
const FONT_MONO = "JetBrains-Mono-Bold";

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const clean = mvgText(text);
  if (!clean) return [];
  const words = clean.split(" ");
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) {
      cur = next;
    } else {
      if (cur) out.push(cur);
      cur = w.length > maxChars ? w.slice(0, maxChars - 1) : w;
      if (out.length >= maxLines) return out.slice(0, maxLines);
    }
  }
  if (cur && out.length < maxLines) out.push(cur);
  return out;
}

function resolvePalette(
  themeMode: ArtistContentStudioThemeMode,
  dnaPalette: { primaryHex: string; accentHex: string; secondaryHex: string; bgHex?: string },
  accentOverride?: string
) {
  const accent = normalizeHex(accentOverride || dnaPalette.accentHex || "#FF1E1E", "#FF1E1E");
  if (themeMode === "ivory") {
    return {
      bg: "#F4EFE6",
      surface: "#EAE2D4",
      ink: "#0B0B0D",
      muted: "#4F4A42",
      rule: "#CBC1B2",
      accent,
      accentInk: contrastInkOnHex(accent),
      obsidian: "#0B0B0D",
      paper: "#F4EFE6",
    };
  }
  if (themeMode === "obsidian") {
    return {
      bg: "#08080A",
      surface: "#121216",
      ink: "#F4EFE6",
      muted: "#A8A29E",
      rule: "#2B2B33",
      accent,
      accentInk: contrastInkOnHex(accent),
      obsidian: "#08080A",
      paper: "#F4EFE6",
    };
  }
  // DNA mode — respect Artist DNA bg/primary while guaranteeing crisp legibility
  const bg = normalizeHex(dnaPalette.bgHex || "#0B0B0E", "#0B0B0E");
  const light = isHexLight(bg);
  return {
    bg,
    surface: light ? shiftHex(bg, -12) : shiftHex(bg, 14),
    ink: light ? "#0E0E10" : "#F4EFE6",
    muted: light ? "#4B463F" : "#A8A29E",
    rule: light ? "#C9BFB0" : "#2D2D35",
    accent: normalizeHex(accentOverride || dnaPalette.primaryHex || dnaPalette.accentHex || "#FF1E1E", "#FF1E1E"),
    accentInk: contrastInkOnHex(accentOverride || dnaPalette.primaryHex || dnaPalette.accentHex || "#FF1E1E"),
    obsidian: "#0B0B0D",
    paper: "#F4EFE6",
  };
}

/** Adapt a 1080×1080 rendered master poster onto 4:5 (1080×1350) or 9:16 (1080×1920) cleanly. */
async function adaptSquarePosterToRatio(params: {
  squarePng: Buffer;
  aspectRatio: ArtistContentStudioAspectRatio;
  bgHex: string;
  accentHex: string;
  inkHex: string;
  artistName: string;
  label: string;
}): Promise<{ buffer: Buffer; width: number; height: number }> {
  if (params.aspectRatio === "1:1") {
    return { buffer: params.squarePng, width: 1080, height: 1080 };
  }
  const { width: w, height: h } = ASPECT_DIMENSIONS[params.aspectRatio];
  const isTall = params.aspectRatio === "9:16";
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-acs-adapt-"));
  try {
    const srcPath = path.join(tmpDir, "src.png");
    const outPath = path.join(tmpDir, "out.png");
    fs.writeFileSync(srcPath, params.squarePng);

    const frameW = isTall ? 980 : 1020;
    const frameX = Math.round((w - frameW) / 2);
    const frameY = isTall ? 410 : 152;
    const barColor = normalizeHex(params.accentHex, "#FF1E1E");
    const bgColor = normalizeHex(params.bgHex, "#08080A");
    const inkColor = normalizeHex(params.inkHex, "#F4EFE6");
    const safeArtist = mvgText(params.artistName).toUpperCase().slice(0, 32);
    const safeLabel = mvgText(params.label).toUpperCase().slice(0, 36);

    const args: string[] = [
      "-size", `${w}x${h}`, `xc:${bgColor}`,
      // Top & bottom brand editorial rails
      "-fill", barColor, "-draw", `rectangle 0,0 ${w},10`,
      "-fill", "none", "-stroke", barColor, "-strokewidth", "2",
      "-draw", `rectangle ${frameX - 4},${frameY - 4} ${frameX + frameW + 4},${frameY + frameW + 4}`,
      "-stroke", "none",
      "-fill", inkColor, "-font", FONT_MONO, "-pointsize", "16",
      "-gravity", "NorthWest",
      "-draw", `text 50,${isTall ? 210 : 62} '${safeArtist}'`,
      "-gravity", "NorthEast",
      "-draw", `text 50,${isTall ? 210 : 62} '${safeLabel}'`,
      "-gravity", "SouthWest",
      "-draw", `text 50,${isTall ? 225 : 44} 'KEEDOHUB  ·  ARTIST CONTENT STUDIO'`,
      // Composite crisp 1080×1080 master artwork centered without distortion
      "(", srcPath, "-resize", `${frameW}x${frameW}`, ")",
      "-gravity", "NorthWest", "-geometry", `+${frameX}+${frameY}`, "-composite",
      "-strip", outPath,
    ];

    await execFileAsync("convert", args, { timeout: 20_000, maxBuffer: 25 * 1024 * 1024 });
    return { buffer: fs.readFileSync(outPath), width: w, height: h };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function renderEditorialStudioTemplate(params: {
  template: ArtistContentStudioTemplate;
  artistName: string;
  genre: string;
  aspectRatio: ArtistContentStudioAspectRatio;
  themeMode: ArtistContentStudioThemeMode;
  dnaPalette: { primaryHex: string; accentHex: string; secondaryHex: string; bgHex?: string };
  accentOverride?: string;
  customFields: Record<string, string>;
}): Promise<{ buffer: Buffer; width: number; height: number }> {
  const { width: w, height: h } = ASPECT_DIMENSIONS[params.aspectRatio];
  const isTall = params.aspectRatio === "9:16";
  const isSquare = params.aspectRatio === "1:1";
  const pal = resolvePalette(params.themeMode, params.dnaPalette, params.accentOverride);

  const headline = String(
    params.customFields.headline ||
      params.template.editableFields.find((f) => f.key === "headline")?.placeholder ||
      params.template.title
  ).trim();
  const subline = String(
    params.customFields.subline ||
      params.template.editableFields.find((f) => f.key === "subline")?.placeholder ||
      params.template.creativePurpose
  ).trim();
  const cta = String(
    params.customFields.cta ||
      params.template.editableFields.find((f) => f.key === "cta")?.placeholder ||
      "ARTIST CONTENT STUDIO"
  ).toUpperCase().slice(0, 32);

  const safeArtist = mvgText(params.artistName).toUpperCase().slice(0, 28);
  const safeGenre = mvgText(params.genre || "INDEPENDENT ARTIST").toUpperCase().slice(0, 26);
  const padX = 72;
  const rightX = w - padX;
  const safeTop = isTall ? 210 : 72;
  const safeBottom = isTall ? 240 : 72;

  const args: string[] = ["-size", `${w}x${h}`, `xc:${pal.bg}`];
  const drawRect = (x0: number, y0: number, x1: number, y1: number, fill: string, stroke?: string, sw = 1.5, radius = 0) => {
    args.push("-fill", fill);
    if (stroke) args.push("-stroke", stroke, "-strokewidth", String(sw));
    else args.push("-stroke", "none");
    if (radius > 0) args.push("-draw", `roundrectangle ${x0},${y0} ${x1},${y1} ${radius},${radius}`);
    else args.push("-draw", `rectangle ${x0},${y0} ${x1},${y1}`);
  };
  const drawLine = (x0: number, y0: number, x1: number, y1: number, stroke: string, sw = 1.5) => {
    args.push("-fill", "none", "-stroke", stroke, "-strokewidth", String(sw), "-draw", `line ${x0},${y0} ${x1},${y1}`);
  };
  const drawPoly = (pts: Array<[number, number]>, fill: string) => {
    args.push("-fill", fill, "-stroke", "none", "-draw", `polygon ${pts.map(([x, y]) => `${x},${y}`).join(" ")}`);
  };
  const drawText = (x: number, y: number, txt: string, font: string, size: number, fill: string, grav = "NorthWest") => {
    const t = mvgText(txt);
    if (!t) return;
    args.push("-gravity", grav, "-fill", fill, "-stroke", "none", "-font", font, "-pointsize", String(size), "-draw", `text ${x},${y} '${t}'`);
  };
  const drawLines = (x: number, y: number, lines: string[], font: string, size: number, lineH: number, fill: string) => {
    let cy = y;
    for (const l of lines) {
      drawText(x, cy, l, font, size, fill);
      cy += lineH;
    }
    return cy;
  };
  const drawCta = (y: number, fill: string, ink: string) => {
    const barW = Math.min(w - padX * 2, Math.max(300, cta.length * 16 + 90));
    drawRect(padX, y, padX + barW, y + 60, fill, undefined, 0, 4);
    drawText(padX + 26, y + 20, cta, FONT_MONO, 17, ink);
    drawText(padX + barW - 36, y + 18, ">", FONT_MONO, 20, ink);
  };

  // Subtle film grain on obsidian / dark surfaces
  try {
    const grain = ensureFilmGrainTilePath();
    if (grain && !isHexLight(pal.bg)) {
      args.push("(", grain, "-resize", `${w}x${h}^`, "-extent", `${w}x${h}`, ")", "-compose", "Overlay", "-composite", "-compose", "Over");
    }
  } catch {
    // non-fatal
  }

  const key = params.template.key;

  if (key === "cs_identity_bio_card") {
    drawRect(padX - 20, safeTop, rightX + 20, h - safeBottom, "none", pal.rule, 2);
    drawRect(padX - 20, safeTop, rightX + 20, safeTop + 68, pal.ink);
    drawText(padX + 8, safeTop + 18, safeArtist, FONT_DISPLAY, 32, pal.bg);
    drawText(padX + 8, safeTop + 26, safeGenre, FONT_MONO, 14, pal.bg, "NorthEast");
    drawRect(padX - 20, safeTop + 68, padX + 220, safeTop + 78, pal.accent);

    drawText(padX + 8, safeTop + 124, "01", FONT_SERIF, isSquare ? 132 : 176, pal.accent);
    const headLines = wrapText(headline, 18, 4);
    const headSize = isSquare ? 58 : 70;
    const afterH = drawLines(padX + 8, safeTop + (isSquare ? 286 : isTall ? 410 : 340), headLines, FONT_SERIF, headSize, Math.round(headSize * 1.12), pal.ink);
    drawLine(padX + 8, afterH + 26, rightX - 8, afterH + 26, pal.rule, 1.5);
    const subLines = wrapText(subline, 38, 3);
    drawLines(padX + 8, afterH + 52, subLines, FONT_BODY, 26, 38, pal.muted);
    drawCta(h - safeBottom - 84, pal.accent, pal.accentInk);
  } else if (key === "cs_editorial_manifesto") {
    drawRect(0, 0, w, 14, pal.accent);
    drawText(padX, safeTop, `EDITORIAL  ·  ${safeArtist}`, FONT_MONO, 14, pal.accent);
    drawText(padX, safeTop, "MANIFESTO", FONT_MONO, 14, pal.muted, "NorthEast");
    drawLine(padX, safeTop + 34, rightX, safeTop + 34, pal.rule, 1.5);

    const headSize = isSquare ? 64 : 74;
    const headLines = wrapText(headline, 17, 5);
    const startY = isTall ? safeTop + 220 : isSquare ? safeTop + 130 : safeTop + 170;
    const afterH = drawLines(padX, startY, headLines, FONT_SERIF, headSize, Math.round(headSize * 1.12), pal.ink);
    drawLine(padX, afterH + 34, padX + 160, afterH + 34, pal.accent, 6);
    const subLines = wrapText(subline, 38, 3);
    drawLines(padX, afterH + 64, subLines, FONT_BODY, 26, 38, pal.muted);
    drawCta(h - safeBottom - 70, pal.ink, pal.bg);
  } else if (key === "cs_editorial_pullquote") {
    const b1 = Math.round(h * (isTall ? 0.27 : 0.24));
    const b2 = Math.round(h * (isTall ? 0.67 : 0.69));
    drawRect(0, 0, w, b1, pal.obsidian);
    drawRect(0, b1, w, b2, pal.accent);
    drawRect(0, b2, w, h, pal.paper);
    drawText(padX, safeTop, safeArtist, FONT_MONO, 15, pal.accent);
    drawText(padX, safeTop, safeGenre, FONT_MONO, 14, pal.paper, "NorthEast");
    drawRect(padX, b1 - (isSquare ? 78 : 88), padX + 48, b1 - (isSquare ? 70 : 80), pal.accent);
    drawText(padX, b1 - (isSquare ? 52 : 60), "EDITORIAL PULL-QUOTE  //  FIELD NOTES", FONT_MONO, 15, "#A1A1AA");
    const midLines = wrapText(headline.toUpperCase(), 16, 4);
    const midSize = isSquare ? 62 : 70;
    const midLineH = Math.round(midSize * 1.08);
    drawLines(
      padX,
      b1 + Math.round(((b2 - b1) - midLines.length * midLineH) / 2),
      midLines,
      FONT_DISPLAY,
      midSize,
      midLineH,
      pal.accentInk
    );
    drawLines(padX, b2 + 48, wrapText(subline, 34, 3), FONT_SERIF_ITALIC, 30, 42, pal.obsidian);
    drawCta(h - safeBottom - 70, pal.obsidian, pal.paper);
  } else if (key === "cs_btm_studio_diary") {
    const step = 68;
    for (let x = step; x < w; x += step) drawLine(x, 0, x, h, isHexLight(pal.bg) ? "#DCD3C4" : "#181920", 1);
    for (let y = step; y < h; y += step) drawLine(0, y, w, y, isHexLight(pal.bg) ? "#DCD3C4" : "#181920", 1);
    const arm = 42;
    drawLine(36, 36, 36 + arm, 36, pal.accent, 3);
    drawLine(36, 36, 36, 36 + arm, pal.accent, 3);
    drawLine(w - 36, 36, w - 36 - arm, 36, pal.accent, 3);
    drawLine(w - 36, 36, w - 36, 36 + arm, pal.accent, 3);
    drawLine(36, h - 36, 36 + arm, h - 36, pal.accent, 3);
    drawLine(36, h - 36, 36, h - 36 - arm, pal.accent, 3);
    drawLine(w - 36, h - 36, w - 36 - arm, h - 36, pal.accent, 3);
    drawLine(w - 36, h - 36, w - 36, h - 36 - arm, pal.accent, 3);

    drawText(padX, safeTop, `SESSION LOG // ${safeArtist}`, FONT_MONO, 15, pal.accent);
    drawText(padX, safeTop, `${w}x${h}`, FONT_MONO, 14, pal.muted, "NorthEast");
    drawLine(padX, safeTop + 34, rightX, safeTop + 34, pal.rule, 1.5);

    const headLines = wrapText(headline, 18, 4);
    const afterH = drawLines(padX, safeTop + (isTall ? 130 : 88), headLines, FONT_SANS, isSquare ? 56 : 64, isSquare ? 64 : 74, pal.ink);
    const cardY = afterH + 44;
    const cardH = isSquare ? 220 : 280;
    drawRect(padX, cardY, rightX, cardY + cardH, pal.surface, pal.rule, 2, 10);
    drawText(padX + 32, cardY + 28, "BREAKDOWN NOTES", FONT_MONO, 14, pal.accent);
    drawLines(padX + 32, cardY + 68, wrapText(subline, 34, 4), FONT_BODY, 26, 38, pal.ink);
    drawCta(h - safeBottom - 68, pal.accent, pal.accentInk);
  } else if (key === "cs_btm_track_anatomy") {
    const splitX = Math.round(w * 0.56);
    drawRect(0, 0, splitX, h, pal.paper);
    drawRect(splitX, 0, w, h, pal.obsidian);
    drawRect(splitX - 3, 0, splitX + 3, h, pal.accent);

    // Vinyl disc silhouette & grooves inside right pane
    const cx = Math.round(splitX + (w - splitX) / 2);
    const cy = Math.round(h * 0.5);
    const outerR = Math.min(280, Math.round((w - splitX) * 0.72));
    for (let r = outerR; r > outerR * 0.36; r -= 18) {
      args.push("-fill", r === outerR ? "#151519" : "none", "-stroke", "#25252D", "-strokewidth", "2", "-draw", `circle ${cx},${cy} ${cx + r},${cy}`);
    }
    args.push("-fill", pal.accent, "-stroke", "none", "-draw", `circle ${cx},${cy} ${cx + Math.round(outerR * 0.34)},${cy}`);
    args.push("-fill", pal.obsidian, "-draw", `circle ${cx},${cy} ${cx + 22},${cy}`);

    drawText(padX - 10, safeTop, "TRACK ANATOMY", FONT_MONO, 14, pal.accent);
    const headSize = isSquare ? 48 : 56;
    const afterH = drawLines(padX - 10, safeTop + (isTall ? 180 : 120), wrapText(headline, 14, 4), FONT_SERIF, headSize, Math.round(headSize * 1.12), pal.obsidian);
    drawLines(padX - 10, afterH + 34, wrapText(subline, 24, 5), FONT_BODY, 23, 34, "#4A453D");
    drawCta(h - safeBottom - 68, pal.accent, pal.accentInk);
  } else {
    // cs_fan_broadcast_prompt — Diagonal Disruption Card
    drawRect(0, 0, w, h, pal.obsidian);
    drawPoly([[0, 0], [Math.round(w * 0.74), 0], [Math.round(w * 0.24), h], [0, h]], pal.accent);
    drawRect(w - 28, 0, w, h, pal.paper);
    drawText(padX, safeTop, `BROADCAST // ${safeArtist}`, FONT_MONO, 14, contrastInkOnHex(pal.accent));
    const headSize = isSquare ? 64 : isTall ? 78 : 72;
    const headLines = wrapText(headline.toUpperCase(), 16, 4);
    const plateY = safeTop + (isTall ? 260 : 150);
    const plateH = headLines.length * Math.round(headSize * 1.08) + 64;
    drawRect(padX - 12, plateY, rightX - 18, plateY + plateH, pal.obsidian, pal.paper, 2.5);
    drawLines(padX + 22, plateY + 30, headLines, FONT_DISPLAY, headSize, Math.round(headSize * 1.08), pal.paper);

    const subLines = wrapText(subline, 34, 3);
    const subY = plateY + plateH + 44;
    const subH = Math.max(118, subLines.length * 36 + 52);
    drawRect(padX - 12, subY, rightX - 18, subY + subH, pal.paper);
    drawLines(padX + 18, subY + 26, subLines, FONT_SANS, 25, 36, pal.obsidian);
    drawCta(h - safeBottom - 70, pal.paper, pal.obsidian);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-acs-ed-"));
  try {
    const outPath = path.join(tmpDir, "editorial.png");
    args.push("-strip", outPath);
    await execFileAsync("convert", args, { timeout: 20_000, maxBuffer: 25 * 1024 * 1024 });
    return { buffer: fs.readFileSync(outPath), width: w, height: h };
  } catch {
    return {
      buffer: buildSolidPromoPngFallback(w, h, pal.bg, pal.accent),
      width: w,
      height: h,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function renderArtistContentStudioTemplatePng(params: {
  templateKey: string;
  artistName: string;
  genre: string;
  aspectRatio: ArtistContentStudioAspectRatio;
  themeMode: ArtistContentStudioThemeMode;
  dnaPalette: { primaryHex: string; accentHex: string; secondaryHex: string; bgHex?: string };
  accentOverride?: string;
  customFields?: Record<string, string>;
  artistPhotoPath?: string | null;
}): Promise<{ buffer: Buffer; width: number; height: number; template: ArtistContentStudioTemplate }> {
  const template = getContentStudioTemplateByKey(params.templateKey);
  if (!template) {
    throw new Error(`Unknown Artist Content Studio template: ${params.templateKey}`);
  }
  const fields = params.customFields || {};

  if (template.sourceEngine === "migrated_promo_pack" && template.legacyPromoPackKey) {
    const promoTpl = getPromoPackTemplateByKey(template.legacyPromoPackKey);
    if (!promoTpl) {
      throw new Error(`Legacy visual template missing for ${template.legacyPromoPackKey}`);
    }
    const pal = resolvePalette(params.themeMode, params.dnaPalette, params.accentOverride);
    const details: PromoPackDetails = {
      gigVenue: fields.gigVenue || "",
      gigCity: fields.gigCity || "",
      gigDate: fields.gigDate || "",
      gigDoorsTime: fields.gigDoorsTime || "",
      ticketUrl: fields.ticketUrl || "",
      clubName: fields.clubName || "",
      clubCity: fields.clubCity || "",
      clubDate: fields.clubDate || "",
      clubTime: fields.clubTime || "",
      tourTitle: fields.tourTitle || "",
      tourDatesSummary: fields.tourDatesSummary || "",
      tourCities: fields.tourCities || "",
      bookingEmail: fields.bookingEmail || "",
      bookingPhone: fields.bookingPhone || "",
      bookingAgent: fields.bookingAgent || "",
      downloadUrl: fields.downloadUrl || "",
      listeningPartyVenue: fields.listeningPartyVenue || "",
      listeningPartyDate: fields.listeningPartyDate || "",
      listeningPartyTime: fields.listeningPartyTime || "",
      listeningPartyRsvp: fields.listeningPartyRsvp || "",
      socialHandle: fields.socialHandle || "",
      recapVenueOrCity: fields.recapVenueOrCity || "",
    };

    const rendered = await renderPromoPackPosterPngAsync({
      postTemplate: promoTpl,
      artistName: params.artistName || "Artist",
      releaseTitle: fields.headline || params.artistName || "Artist Edition",
      releaseType: fields.subline || "NEW MUSIC",
      genre: params.genre || "Independent Music",
      primaryHex: pal.accent,
      accentHex: normalizeHex(params.dnaPalette.secondaryHex || pal.accent, pal.accent),
      secondaryHex: pal.ink,
      bgHex: pal.bg,
      coverPath: params.artistPhotoPath || null,
      artistPhotoPath: params.artistPhotoPath || null,
      details,
      visualDirectionLabel: template.artDirectionLabel,
      visualDirectionTag: "ARTIST STUDIO",
    });

    const adapted = await adaptSquarePosterToRatio({
      squarePng: rendered.buffer,
      aspectRatio: params.aspectRatio,
      bgHex: pal.bg,
      accentHex: pal.accent,
      inkHex: pal.ink,
      artistName: params.artistName,
      label: template.subtitle,
    });

    return { ...adapted, template };
  }

  const editorial = await renderEditorialStudioTemplate({
    template,
    artistName: params.artistName,
    genre: params.genre,
    aspectRatio: params.aspectRatio,
    themeMode: params.themeMode,
    dnaPalette: params.dnaPalette,
    accentOverride: params.accentOverride,
    customFields: fields,
  });

  return { ...editorial, template };
}
