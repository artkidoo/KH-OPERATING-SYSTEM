import { execFile, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import type { ArtistStyleSignature } from "./artistStyleEngine.js";
import { renderCampaignPlanWithSharp } from "../audio/serverlessImageRenderer.js";
import {
  buildStreamingVelocityPosterPlan,
  isStreamingVelocityKey,
} from "./streamingVelocityArtboards.js";
import {
  buildUndergroundZinePosterPlan,
  isUndergroundZineKey,
} from "./undergroundZineArtboards.js";
import {
  buildVectorBlueprintPosterPlan,
  isVectorBlueprintKey,
} from "./vectorBlueprintArtboards.js";
import {
  buildAtmosphericBgArgs,
  buildChromeChainMvg,
  buildChromeRivetMvg,
  buildChromeStarMvg,
  buildDawFadersMvg,
  buildFilmSprocketRailsMvg,
  buildHalftoneGridMvg,
  buildHorizontalFilmSprocketsMvg,
  buildMinimalArtworkPngFallback,
  buildPlateConvertArgs,
  buildPolywrapSheenMvg,
  buildSilhouettePortraitMvg,
  buildSpecimenChipMvg,
  buildSpectrumEqMvg,
  buildTimecodeRulerMvg,
  buildTornCardMvg,
  buildTornHorizontalBandMvg,
  buildTornVerticalBandMvg,
  buildTranslucentTapeMvg,
  buildVinylDiscMvg,
  contrastInkOnHex,
  fitCondensedFontSize,
  fitTextBlockToBox,
  hasUsableFile,
  hexToRgba,
  isHexLight,
  mvgText,
  mvgTextMultiline,
  normalizeHex,
  shiftHex,
  wrapWords,
  type PlateBuildSpec,
} from "./artworkPrimitives.js";

const execFileAsync = promisify(execFile);

export interface StageVectorPalette {
  isLight: boolean;
  canvas: string;
  frame: string;
  card: string;
  cardAlt: string;
  border: string;
  borderSubtle: string;
  grid: string;
  tick: string;
  ink: string;
  muted: string;
  dim: string;
  accent: string;
  accentInk: string;
  vinylBg: string;
  vinylRing: string;
  bar1: string;
  bar2: string;
  bar3: string;
  coverBorder: string;
  nodeIdle: string;
}

export interface StageArtboardContext {
  deliverableKey: string;
  stageLabel: string;
  offsetLabel: string;
  releaseTitle: string;
  artistName: string;
  headline: string;
  subline: string;
  releaseDate: string;
  genre: string;
  ctaText?: string;
  coverPath?: string | null;
  artistPhotoPath?: string | null;
  songStory?: string;
  lyrics?: string;
  smartLink?: string;
  producer?: string;
  releaseType?: string;
  styleSignature?: ArtistStyleSignature;
  themeMode?: "dna" | "obsidian" | "ivory";
  secondaryColor?: string;
  versionNumber: number;
  w: number;
  h: number;
  displayFont: string;
  monoFont: string;
  bodyFont: string;
  pal: StageVectorPalette;
  escapeMagickText?: (raw: string) => string;
  cleanGraphicText?: (raw: string, maxLen: number) => string;
  shiftHexColor?: (hex: string, delta: number) => string;
  wrapLines?: (text: string, maxChars: number, maxLines: number) => string[];
}

export interface ArtboardRenderResult {
  buffer: Buffer;
  width: number;
  height: number;
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
}

interface CampaignPosterPlan {
  w: number;
  h: number;
  bgHex: string;
  primaryHex: string;
  accentHex: string;
  isLight: boolean;
  motif: ArtistStyleSignature["motif"];
  seed: number;
  spot1?: [number, number];
  spot2?: [number, number];
  plates: PlateBuildSpec[];
  prePlateMvg: string[];
  afterPlateMvg: Record<string, string[]>;
  postPlateMvg: string[];
}

function runConvertSync(args: string[]): { ok: boolean; stdout: Buffer; stderr: string } {
  try {
    const proc = spawnSync("convert", args, {
      maxBuffer: 28 * 1024 * 1024,
      timeout: 22_000,
    });
    if (proc.status === 0 && Buffer.isBuffer(proc.stdout)) {
      return { ok: true, stdout: proc.stdout, stderr: "" };
    }
    return {
      ok: false,
      stdout: Buffer.alloc(0),
      stderr: proc.stderr?.toString("utf8") || `exit_${proc.status}`,
    };
  } catch (err: any) {
    return { ok: false, stdout: Buffer.alloc(0), stderr: err?.message || "spawn_failed" };
  }
}

async function runConvertAsync(args: string[]): Promise<{ ok: boolean; stdout: Buffer; stderr: string }> {
  try {
    const { stdout } = await execFileAsync("convert", args, {
      encoding: "buffer",
      maxBuffer: 28 * 1024 * 1024,
      timeout: 22_000,
    });
    return {
      ok: true,
      stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout || ""),
      stderr: "",
    };
  } catch (err: any) {
    return {
      ok: false,
      stdout: Buffer.alloc(0),
      stderr: err?.stderr ? String(err.stderr) : err?.message || "exec_failed",
    };
  }
}

function isPngBuffer(buf: Buffer): boolean {
  return (
    Buffer.isBuffer(buf) &&
    buf.length > 128 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  );
}

/**
 * Normalizes Deliverable Key (including sound_dna_story_carousel + versionNumber slide)
 */
function resolveCanonicalArtKey(key: string, versionNumber: number): string {
  if (key === "sound_dna_story_carousel") {
    const slideIdx = ((Math.max(1, versionNumber) - 1) % 3) + 1;
    return `sound_dna_story_carousel_slide_${slideIdx}`;
  }
  return key;
}

// ============================================================================
// 23 BESPOKE ART-DIRECTED COMPOSITIONS ACROSS ALL 4 CAMPAIGN STAGES
// ============================================================================

export function buildCampaignPosterPlan(ctx: StageArtboardContext): CampaignPosterPlan {
  if (isStreamingVelocityKey(ctx.deliverableKey)) {
    return buildStreamingVelocityPosterPlan(ctx);
  }
  if (isUndergroundZineKey(ctx.deliverableKey)) {
    return buildUndergroundZinePosterPlan(ctx);
  }
  if (isVectorBlueprintKey(ctx.deliverableKey)) {
    return buildVectorBlueprintPosterPlan(ctx);
  }
  const w = Math.max(240, Math.min(2000, Math.round(ctx.w)));
  const h = Math.max(240, Math.min(2400, Math.round(ctx.h)));
  const isLandscape = w > h * 1.15; // 16:9 (1280x720)
  const isTall = h >= w * 1.45; // 9:16 (1080x1920)
  const isSquare = !isLandscape && Math.abs(w - h) < 80; // 1:1 (1080x1080 / 1200x1200)

  const sig = ctx.styleSignature;
  const pal = ctx.pal;
  const key = resolveCanonicalArtKey(ctx.deliverableKey, ctx.versionNumber);
  const themeMode = ctx.themeMode || "dna";
  // Curated surface polarity rhythm across the 23 default deliverables when in DNA mode
  // so consecutive posts in a 30-day rollout alternate dark ink, warm archival ivory, and newsprint stone
  // instead of repeating identical obsidian posters back-to-back.
  const editorialSurfaceOverrides: Record<string, { light: boolean; bg?: string }> = {
    cover_art_direction: { light: true, bg: "#F4EFE6" },
    press_onesheet_bio: { light: false, bg: "#111216" },
    presave_smartlink_hero: { light: false, bg: "#0D0E13" },
    sound_dna_story_carousel_slide_2: { light: false, bg: "#101116" },
    sound_dna_story_carousel_slide_3: { light: true, bg: "#F2EDE3" },
    release_date_announcement: { light: false, bg: "#111115" },
    dsp_curator_pitch_pack: { light: true, bg: "#ECE6DA" },
    countdown_7day_story: { light: true, bg: "#F5F0E6" },
    pre_save_24h_reminder: { light: false, bg: "#0B0C10" },
    out_now_hero_poster: { light: false, bg: "#0F1014" },
    apple_music_motion_artwork: { light: true, bg: "#F0EAE0" },
    visualizer_short_loop: { light: false, bg: "#0C0D12" },
    fan_thank_you_card: { light: false, bg: "#151211" },
    lyric_spotlight_quote: { light: true, bg: "#F4EFE5" },
    storytelling_track_breakdown: { light: true, bg: "#EFEAE0" },
    listener_milestone_reaction: { light: false, bg: "#101115" },
    month_one_recap_bridge: { light: false, bg: "#121114" },
  };
  const surfacePick = themeMode === "dna" ? editorialSurfaceOverrides[key] : undefined;
  const isLight =
    themeMode === "obsidian"
      ? false
      : themeMode === "ivory"
      ? true
      : surfacePick
      ? surfacePick.light
      : pal.isLight || (sig?.themeMode === "light" && isHexLight(pal.canvas));

  const bgHex =
    themeMode === "obsidian"
      ? "#08080B"
      : themeMode === "ivory"
      ? "#F5F0E6"
      : surfacePick?.bg
      ? surfacePick.bg
      : normalizeHex(sig?.bgHex && !isLight ? sig.bgHex : pal.canvas, isLight ? "#F5F0E6" : "#0B0C10");
  const primaryHex = normalizeHex(sig?.primaryHex || pal.accent, "#FF1E1E");
  const accentHex = normalizeHex(pal.accent, primaryHex);
  const secondaryHex = normalizeHex(ctx.secondaryColor || sig?.secondaryHex, isLight ? "#1E293B" : "#E2E8F0");
  const accentInk = contrastInkOnHex(accentHex);

  const inkPrimary = isLight ? "#141418" : "#F8FAFC";
  const inkSecondary = isLight ? "#374151" : "#CBD5E1";
  const inkMuted = isLight ? "#5B6472" : "#9CA3AF";
  const cardSurface = isLight ? "#FAF7F2" : shiftHex(bgHex, 12);
  const cardAlt = isLight ? "#E6DFD2" : shiftHex(bgHex, 18);
  const paperLip = isLight ? "#DDD4C4" : "#ECE6DA";
  const hairline = isLight ? "rgba(20,20,24,0.18)" : "rgba(255,255,255,0.18)";
  const echoStroke = isLight ? "rgba(20,20,24,0.28)" : "rgba(255,255,255,0.34)";
  const halftoneInk = isLight ? "rgba(20,20,24,0.16)" : "rgba(255,255,255,0.16)";
  const dimBar = isLight ? "rgba(20,20,24,0.22)" : "rgba(255,255,255,0.24)";

  const displayFont = sig?.displayFont || ctx.displayFont || "Liberation-Sans-Narrow-Bold";
  const monoFont = sig?.monoFont || ctx.monoFont || "JetBrains-Mono-Bold";
  const bodyFont = sig?.bodyFont || ctx.bodyFont || "Liberation-Sans-Narrow";

  const artistName = (mvgText(ctx.artistName) || "KEEDOHUB ARTIST").toUpperCase();
  const releaseTitle = (mvgText(ctx.releaseTitle) || "UNTITLED RELEASE").toUpperCase();
  const releaseType = (mvgText(ctx.releaseType) || "SINGLE").toUpperCase();
  const genre = (mvgText(ctx.genre) || "INDEPENDENT MUSIC").toUpperCase();
  const rawReleaseDate = mvgText(ctx.releaseDate);
  const releaseDate = rawReleaseDate ? rawReleaseDate.toUpperCase() : "";
  const releaseDateDisplay = releaseDate || "COMING SOON";
  const headline = mvgText(ctx.headline) || releaseTitle;
  const subline = mvgText(ctx.subline) || `${artistName} · ${genre}`;
  const ctaText = (mvgText(ctx.ctaText) || "STREAM & PRE-SAVE").toUpperCase();
  const songStory = mvgText(ctx.songStory || "");
  const realLyrics = mvgTextMultiline(ctx.lyrics || "");
  const producer = mvgText(ctx.producer || "");

  const hasCover = hasUsableFile(ctx.coverPath);
  const hasPhoto = hasUsableFile(ctx.artistPhotoPath);
  const coverSrc = hasCover ? ctx.coverPath! : hasPhoto ? ctx.artistPhotoPath! : null;
  const photoSrc = hasPhoto ? ctx.artistPhotoPath! : hasCover ? ctx.coverPath! : null;

  const plates: PlateBuildSpec[] = [];
  const prePlateMvg: string[] = [];
  const afterPlateMvg: Record<string, string[]> = {};
  const postPlateMvg: string[] = [];

  const pad = Math.round(Math.min(w, h) * 0.048);
  const innerW = w - pad * 2;
  const rightEdge = w - pad;

  const estTextWidthPx = (txt: string, fontSize: number, fontHint?: string): number => {
    const f = String(fontHint || "").toLowerCase();
    const ratio = f.includes("archivo") || f.includes("black") || f.includes("serif") || f.includes("georgia")
      ? 0.84
      : f.includes("mono")
      ? 0.66
      : 0.72;
    const boost = fontSize < 15 ? 1.18 : fontSize < 22 ? 1.16 : fontSize < 30 ? 1.10 : 1.0;
    return mvgText(txt).length * fontSize * boost * ratio;
  };

  // Derive genuine countdown days from offsetLabel (e.g. "T-7" -> 7, "T-2" -> 2, "T-0" -> 0)
  // so countdown graphics never contradict their scheduled day offset.
  const countdownDaysRemaining = (() => {
    const m = /T\s*-\s*(\d+)/i.exec(String(ctx.offsetLabel || ""));
    if (m) return Math.max(0, Number(m[1]));
    const dMatch = /(\d+)\s*DAY/i.exec(String(ctx.headline || ""));
    if (dMatch) return Math.max(0, Number(dMatch[1]));
    return 2;
  })();

  const pushPlate = (spec: PlateBuildSpec, after?: string[]) => {
    plates.push(spec);
    if (after && after.length > 0) {
      afterPlateMvg[spec.id] = after;
    }
  };

  const drawFallbackArtBox = (
    x: number,
    y: number,
    bw: number,
    bh: number,
    label: string,
    target: string[]
  ) => {
    const fbFitted = fitTextBlockToBox({
      text: label,
      maxWidthPx: bw - 48,
      maxHeightPx: 68,
      baseFontSize: 32,
      minFontSize: 16,
      lineHeightRatio: 1.15,
      maxLines: 2,
      fontHint: displayFont,
    });
    target.push(
      `fill ${cardAlt} stroke ${accentHex} stroke-width 2 rectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + bw)},${Math.round(y + bh)}`,
      buildSilhouettePortraitMvg(Math.round(x + bw / 2), Math.round(y + bh * 0.45), Math.min(bw, bh) / 560, cardAlt, accentHex, secondaryHex)
    );
    fbFitted.lines.forEach((ln, i) => {
      target.push(
        `font ${displayFont} font-size ${fbFitted.fontSize} fill ${inkPrimary} stroke none text ${Math.round(x + 24)},${Math.round(y + bh - 22 - (fbFitted.lines.length - 1 - i) * fbFitted.lineHeight)} '${ln}'`
      );
    });
  };

  const drawBaselineLines = (
    target: string[],
    lines: string[],
    x: number,
    firstBaselineY: number,
    font: string,
    size: number,
    fill: string,
    lineStepRatio = 1.15,
    outline?: { stroke: string; strokeW: number }
  ) => {
    const step = Math.round(size * lineStepRatio);
    lines.forEach((ln, idx) => {
      const y = Math.round(firstBaselineY + idx * step);
      if (outline) {
        target.push(
          `font ${font} font-size ${size} fill none stroke ${outline.stroke} stroke-width ${outline.strokeW} text ${Math.round(x)},${y} '${mvgText(ln)}'`
        );
      } else {
        target.push(
          `font ${font} font-size ${size} fill ${fill} stroke none text ${Math.round(x)},${y} '${mvgText(ln)}'`
        );
      }
    });
  };

  // Seed & motif defaults per key so each deliverable looks distinct
  let motif: ArtistStyleSignature["motif"] = sig?.motif || "editorial_frame";
  let seed = (ctx.versionNumber || 1) + key.length * 7;
  let spot1: [number, number] | undefined;
  let spot2: [number, number] | undefined;

  // ============================================================================
  // A. PRE-RELEASE — THE ANTICIPATION SERIES (11 DELIVERABLES)
  // ============================================================================

  if (key === "cover_art_direction") {
    // 1. ERA PALETTE & SPECIMEN SHEET (Left rotated spine + top-right framed sleeve + swatches + bottom macro strip)
    motif = "corner_brackets";
    seed = 11;
    spot1 = [0.78, 0.24];
    const spineW = isLandscape ? 120 : 148;
    const contentX = pad + spineW + 24;
    const contentW = rightEdge - contentX;

    prePlateMvg.push(
      `fill ${accentHex} stroke none rectangle ${pad},${pad} ${pad + spineW},${h - pad}`,
      buildHalftoneGridMvg(rightEdge - 165, pad + 20, 7, 5, 22, halftoneInk),
      `push graphic-context`,
      `translate ${pad + Math.round(spineW * 0.70)},${h - pad - 34} rotate -90`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, h - pad * 4.5, 92, 26, displayFont)} fill ${accentInk} stroke none text 0,0 '${releaseTitle}'`,
      `pop graphic-context`,
      `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${contentX},${pad + 22} '01 // MASTER VISUAL WORLD & PALETTE SPEC'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(artistName, contentW, 52, 24, displayFont)} fill ${inkPrimary} stroke none text ${contentX},${pad + 78} '${artistName}'`,
      `font ${monoFont} font-size 15 fill ${inkMuted} stroke none text ${contentX},${pad + 110} '${releaseType}  ·  ${genre}'`
    );

    const artTop = pad + 140;
    const artSize = isLandscape
      ? Math.round(h * 0.48)
      : isTall
      ? Math.min(contentW, 580)
      : Math.min(contentW, isSquare ? 430 : 510);

    const rightRoom = contentW - artSize;
    if (!isLandscape && rightRoom >= 210) {
      const vinylR = Math.min(Math.round(artSize * 0.43), Math.round((rightRoom - 26) * 0.72));
      const vinylCx = Math.min(
        rightEdge - vinylR - 14,
        contentX + artSize + Math.max(46, Math.round(rightRoom * 0.24))
      );
      const vinylCy = Math.round(artTop + artSize * 0.52);
      prePlateMvg.push(
        buildVinylDiscMvg(vinylCx, vinylCy, vinylR, accentHex, isLight ? "#15171F" : "#0D0E14", hairline),
        `font ${monoFont} font-size 11 fill ${inkMuted} stroke none text ${contentX + artSize + 24},${artTop + 18} 'VINYL SPEC  //  33 RPM'`
      );
    }

    if (coverSrc) {
      pushPlate({
        id: "main_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: contentX,
        y: artTop,
        treatment: "full_color_grade",
        gravity: "Center",
        accentHex,
        borderHex: isLight ? "#18181B" : "#F8FAFC",
        borderWidth: 2,
        shadowOffset: 10,
      });
      postPlateMvg.push(
        buildPolywrapSheenMvg(contentX, artTop, artSize, artSize),
        buildTranslucentTapeMvg(contentX + 26, artTop + 8, 96, 26, -34)
      );
    } else {
      drawFallbackArtBox(contentX, artTop, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const swatchY = artTop + artSize + 28;
    const swatches = [
      { label: "CANVAS", hex: bgHex },
      { label: "PRIMARY", hex: primaryHex },
      { label: "ACCENT", hex: accentHex },
      { label: "SECONDARY", hex: secondaryHex },
    ];
    const swGap = 12;
    const swW = Math.floor((contentW - swGap * 3) / 4);
    swatches.forEach((sw, i) => {
      const sx = contentX + i * (swW + swGap);
      postPlateMvg.push(
        `fill ${sw.hex} stroke ${hairline} stroke-width 1.5 rectangle ${sx},${swatchY} ${sx + swW},${swatchY + 64}`,
        `font ${monoFont} font-size 12 fill ${inkPrimary} stroke none text ${sx},${swatchY + 84} '${sw.hex}'`,
        `font ${monoFont} font-size 11 fill ${inkMuted} stroke none text ${sx},${swatchY + 102} '${sw.label}'`
      );
    });

    const macroTop = swatchY + 122;
    const macroH = h - pad - macroTop;
    if (macroH >= 120) {
      if (coverSrc) {
        pushPlate({
          id: "macro_strip",
          sourcePath: coverSrc,
          width: contentW,
          height: macroH,
          x: contentX,
          y: macroTop,
          treatment: "full_color_grade",
          gravity: "Center",
          macroZoom: 1.46,
          accentHex,
          borderHex: accentHex,
          borderWidth: 2,
        });
        postPlateMvg.push(
          `fill rgba(9,10,14,0.82) stroke rgba(255,255,255,0.22) stroke-width 1 rectangle ${contentX + 16},${macroTop + 14} ${contentX + 278},${macroTop + 46}`,
          `font ${monoFont} font-size 13 fill #F8FAFC stroke none text ${contentX + 28},${macroTop + 35} 'MACRO TEXTURE STUDY  //  1.5X'`
        );
      } else {
        const palNote = fitTextBlockToBox({
          text: songStory || subline,
          maxWidthPx: contentW - 48,
          maxHeightPx: macroH - 64,
          baseFontSize: 22,
          minFontSize: 15,
          lineHeightRatio: 1.28,
          maxLines: 3,
          fontHint: bodyFont,
        });
        postPlateMvg.push(
          buildTornCardMvg(contentX, macroTop, rightEdge, macroTop + macroH, cardSurface, paperLip, 4),
          `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${contentX + 24},${macroTop + 36} 'SONIC PALETTE DIRECTION'`
        );
        drawBaselineLines(postPlateMvg, palNote.lines, contentX + 24, macroTop + 72, bodyFont, palNote.fontSize, inkPrimary, 1.28);
      }
    }
  } else if (key === "press_onesheet_bio") {
    // 2. EDITORIAL EPK BROADSHEET (Torn broadsheet card, portrait/cover dual plates, credits ledger, honest bio)
    motif = "swiss_crossgrid";
    seed = 23;
    spot1 = [0.22, 0.25];
    const sheetFill = isLight ? "#FFFFFF" : "#F3EFE6";
    const sheetInk = "#111318";
    const sheetMuted = "#4B5563";

    prePlateMvg.push(
      buildTornCardMvg(pad, pad, rightEdge, h - pad - 12, sheetFill, accentHex, 2),
      `fill ${sheetInk} stroke none rectangle ${pad + 28},${pad + 28} ${rightEdge - 28},${pad + 86}`,
      `font ${monoFont} font-size 15 fill #F8FAFC stroke none text ${pad + 48},${pad + 63} 'FOR IMMEDIATE RELEASE  //  OFFICIAL EPK DOSSIER'`,
      buildChromeRivetMvg(pad + 18, pad + 18, 9),
      buildChromeRivetMvg(rightEdge - 18, pad + 18, 9)
    );

    const titleFitted = fitTextBlockToBox({
      text: releaseTitle,
      maxWidthPx: innerW - 68,
      maxHeightPx: isTall ? 176 : 124,
      baseFontSize: isTall ? 72 : 58,
      minFontSize: 28,
      lineHeightRatio: 1.08,
      maxLines: 2,
      fontHint: displayFont,
    });
    const titleY = pad + 136;
    drawBaselineLines(prePlateMvg, titleFitted.lines, pad + 32, titleY, displayFont, titleFitted.fontSize, sheetInk, 1.08);
    const afterTitleY = titleY + (titleFitted.lines.length - 1) * titleFitted.lineHeight + 34;
    const epkMetaLine = `${artistName}  ·  ${releaseType}`;
    const epkMetaSize = fitCondensedFontSize(epkMetaLine, innerW - 68, 17, 13, monoFont);
    prePlateMvg.push(
      `font ${monoFont} font-size ${epkMetaSize} fill ${accentHex} stroke none text ${pad + 32},${afterTitleY} '${epkMetaLine}'`,
      `fill none stroke rgba(17,19,24,0.18) stroke-width 1.5 line ${pad + 32},${afterTitleY + 18} ${rightEdge - 32},${afterTitleY + 18}`
    );

    const bodyTop = afterTitleY + 36;
    const photoW = isLandscape ? 260 : isSquare ? 310 : 360;
    const photoH = isLandscape ? 290 : isTall ? 490 : isSquare ? 330 : 410;
    const primaryPressSrc = photoSrc || coverSrc;
    if (primaryPressSrc) {
      pushPlate({
        id: "press_portrait",
        sourcePath: primaryPressSrc,
        width: photoW,
        height: photoH,
        x: pad + 32,
        y: bodyTop,
        treatment: "monochrome_high_contrast",
        gravity: "North",
        accentHex,
        borderHex: sheetInk,
        borderWidth: 2,
        shadowOffset: 6,
      });
      if (coverSrc && photoSrc && coverSrc !== photoSrc) {
        pushPlate({
          id: "press_cover_badge",
          sourcePath: coverSrc,
          width: 120,
          height: 120,
          x: pad + 32 + photoW - 96,
          y: bodyTop + photoH - 96,
          treatment: "full_color_grade",
          gravity: "Center",
          borderHex: "#FFFFFF",
          borderWidth: 3,
          shadowOffset: 5,
        });
      }
      postPlateMvg.push(buildTranslucentTapeMvg(pad + 64, bodyTop + 12, 92, 24, -30));
    } else {
      drawFallbackArtBox(pad + 32, bodyTop, photoW, photoH, artistName, prePlateMvg);
    }

    const colX = pad + 32 + photoW + 30;
    const colW = rightEdge - 32 - colX;
    const chips: Array<[string, string]> = [
      ["ARTIST", artistName],
      ["RELEASE", releaseTitle],
      ["DROP DATE", releaseDateDisplay],
      ["GENRE", genre],
    ];
    if (producer) chips.push(["PRODUCER", producer.toUpperCase()]);
    const chipH = Math.min(72, Math.floor((photoH - (chips.length - 1) * 10) / chips.length));
    chips.forEach(([lbl, val], idx) => {
      const cy = bodyTop + idx * (chipH + 10);
      postPlateMvg.push(
        buildSpecimenChipMvg(
          colX,
          cy,
          colW,
          chipH,
          lbl,
          val,
          accentHex,
          "#FAF7F0",
          "rgba(17,19,24,0.22)",
          sheetMuted,
          sheetInk,
          displayFont,
          monoFont
        )
      );
    });

    const noteTop = bodyTop + photoH + 28;
    const noteBot = h - pad - 34;
    if (noteBot - noteTop >= 110) {
      const bioCopy = songStory || subline || `Official press sheet for ${releaseTitle} by ${artistName}.`;
      const bioFitted = fitTextBlockToBox({
        text: bioCopy,
        maxWidthPx: innerW - 108,
        maxHeightPx: Math.max(80, noteBot - noteTop - 56),
        baseFontSize: 21,
        minFontSize: 15,
        lineHeightRatio: 1.28,
        maxLines: isTall ? 7 : 5,
        fontHint: bodyFont,
      });
      postPlateMvg.push(
        `fill #FAF7F0 stroke rgba(17,19,24,0.16) stroke-width 1.5 rectangle ${pad + 32},${noteTop} ${rightEdge - 32},${noteBot}`,
        `fill ${accentHex} stroke none rectangle ${pad + 32},${noteTop} ${pad + 42},${noteBot}`,
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${pad + 60},${noteTop + 28} 'PRESS BRIEF & RECORD STORY'`
      );
      drawBaselineLines(postPlateMvg, bioFitted.lines, pad + 60, noteTop + 62, bodyFont, bioFitted.fontSize, sheetInk, 1.28);
      if (noteBot - noteTop >= 180) {
        const footerRuleY = noteBot - 44;
        const specLine = `${artistName}  ·  ${releaseType}  ·  ${releaseDateDisplay}`;
        postPlateMvg.push(
          `fill none stroke rgba(17,19,24,0.14) stroke-width 1 line ${pad + 60},${footerRuleY} ${rightEdge - 52},${footerRuleY}`,
          `font ${monoFont} font-size ${fitCondensedFontSize(specLine, innerW - 120, 12, 10, monoFont)} fill ${sheetMuted} stroke none text ${pad + 60},${noteBot - 18} '${specLine}'`
        );
      }
    }
  } else if (key === "presave_smartlink_hero") {
    // 3. DIAGONAL SLASH VIP PASS (Bold wedge backdrop + rotated cover pass + stacked PRE-SAVE NOW)
    motif = "diagonal_slash";
    seed = 31;
    spot1 = [0.24, 0.22];

    prePlateMvg.push(
      `fill ${primaryHex} stroke none polygon 0,0 ${Math.round(w * 0.62)},0 ${Math.round(w * 0.34)},${h} 0,${h}`,
      `fill ${isLight ? "rgba(255,255,255,0.88)" : "rgba(10,11,16,0.82)"} stroke ${hairline} stroke-width 1.5 rectangle ${pad},${pad} ${rightEdge},${h - pad}`,
      buildHalftoneGridMvg(rightEdge - 220, pad + 26, 9, 6, 20, halftoneInk)
    );

    const artSize = isLandscape ? 320 : isTall ? 520 : isSquare ? 390 : 450;
    const artX = isLandscape ? rightEdge - artSize - 36 : rightEdge - artSize - 24;
    const artY = isLandscape ? pad + 68 : isTall ? pad + 180 : pad + 110;

    if (coverSrc) {
      pushPlate({
        id: "presave_card",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: artX,
        y: artY,
        treatment: "duotone",
        gravity: "Center",
        accentHex,
        rotateDeg: -3.5,
      });
      postPlateMvg.push(
        buildTranslucentTapeMvg(artX + 54, artY + 18, 118, 30, -32),
        buildTranslucentTapeMvg(artX + artSize - 36, artY + artSize - 24, 110, 28, -32)
      );
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const leftTextW = isLandscape ? artX - pad - 48 : innerW - 60;
    const headBaseY = isLandscape ? pad + 110 : isTall ? pad + 148 : pad + 118;
    const preSaveStroke = isLight ? inkPrimary : "#F1F5F9";
    postPlateMvg.push(
      `fill ${accentHex} stroke none rectangle ${pad + 28},${pad + 28} ${pad + 278},${pad + 66}`,
      `font ${monoFont} font-size 15 fill ${accentInk} stroke none text ${pad + 44},${pad + 53} 'VIP PRE-SAVE PASS'`,
      `font ${displayFont} font-size ${isSquare ? 82 : 108} fill none stroke ${preSaveStroke} stroke-width 3 text ${pad + 28},${headBaseY + 64} 'PRE-SAVE'`,
      `font ${displayFont} font-size ${isSquare ? 104 : 124} fill ${accentHex} stroke none text ${pad + 28},${headBaseY + (isSquare ? 164 : 182)} 'NOW'`
    );

    const metaTop = isLandscape ? headBaseY + 260 : artY + artSize + (isTall ? 92 : 34);
    const metaTitle = fitTextBlockToBox({
      text: releaseTitle,
      maxWidthPx: leftTextW,
      maxHeightPx: 98,
      baseFontSize: isSquare ? 48 : 58,
      minFontSize: 26,
      lineHeightRatio: 1.1,
      maxLines: 2,
      fontHint: displayFont,
    });
    drawBaselineLines(postPlateMvg, metaTitle.lines, pad + 28, metaTop + metaTitle.fontSize, displayFont, metaTitle.fontSize, inkPrimary, 1.1);
    const metaSubY = metaTop + metaTitle.lines.length * metaTitle.lineHeight + 34;
    const dropLabel = releaseDate ? `${artistName}  //  DROPS ${releaseDateDisplay}` : `${artistName}  //  ${releaseType}`;
    postPlateMvg.push(
      `font ${monoFont} font-size ${fitCondensedFontSize(dropLabel, leftTextW, 18, 13, monoFont)} fill ${inkSecondary} stroke none text ${pad + 28},${metaSubY} '${dropLabel}'`
    );

    const passTop = h - pad - (isTall ? 204 : 136);
    if (passTop > metaSubY + 22) {
      postPlateMvg.push(
        `fill ${accentHex} stroke none roundrectangle ${pad + 28},${passTop} ${rightEdge - 28},${passTop + 76} 8,8`,
        `font ${displayFont} font-size ${fitCondensedFontSize(ctaText, innerW - 228, 28, 17, displayFont)} fill ${accentInk} stroke none text ${pad + 50},${passTop + 48} '${ctaText}'`,
        `font ${monoFont} font-size 14 fill ${accentInk} stroke none text ${rightEdge - 178},${passTop + 45} 'SMART LINK ->'`,
        `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text ${pad + 28},${passTop + 104} 'SPOTIFY  ·  APPLE MUSIC  ·  TIDAL  ·  BOOMPLAY  ·  AUDIOMACK'`
      );
    }
  } else if (key === "sound_dna_story_carousel_slide_1") {
    // 4. CAROUSEL 01: TORN-PAPER WINDOW OVER BLURRED ATMOSPHERE
    motif = "editorial_frame";
    seed = 41;
    if (coverSrc) {
      pushPlate({
        id: "bg_blur_wash",
        sourcePath: coverSrc,
        width: w,
        height: h,
        x: 0,
        y: 0,
        treatment: "blurred_atmosphere",
        gravity: "Center",
      }, [`fill rgba(7,8,12,0.56) stroke none rectangle 0,0 ${w},${h}`]);
    }

    const winW = isLandscape ? 420 : isSquare ? 600 : 720;
    const winH = isLandscape ? 420 : isSquare ? 520 : isTall ? 780 : 620;
    const winX = Math.round((w - winW) / 2);
    const winY = isLandscape ? Math.round((h - winH) / 2) : isTall ? 320 : 210;

    if (coverSrc) {
      prePlateMvg.push(buildTornCardMvg(winX - 18, winY - 18, winX + winW + 18, winY + winH + 18, "#0F1016", paperLip, 9));
      pushPlate({
        id: "hero_window",
        sourcePath: coverSrc,
        width: winW,
        height: winH,
        x: winX,
        y: winY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 2,
      });
      postPlateMvg.push(
        buildTranslucentTapeMvg(winX + 44, winY + 6, 134, 32, -24),
        buildTranslucentTapeMvg(winX + winW - 44, winY + winH - 6, 134, 32, -24)
      );
    } else {
      drawFallbackArtBox(winX, winY, winW, winH, releaseTitle, prePlateMvg);
    }

    const headSz = fitCondensedFontSize(`SONIC ROOTS & INSPIRATION`, innerW, 54, 26, displayFont);
    const bandTopS1 = h - pad - (isTall ? 256 : 210);
    const storyFitS1 = fitTextBlockToBox({
      text: songStory || subline,
      maxWidthPx: innerW - 44,
      maxHeightPx: 92,
      baseFontSize: 21,
      minFontSize: 14,
      lineHeightRatio: 1.24,
      maxLines: 3,
      fontHint: bodyFont,
    });
    postPlateMvg.push(
      `fill ${accentHex} stroke none rectangle ${pad},${pad} ${pad + 208},${pad + 42}`,
      `font ${monoFont} font-size 16 fill ${accentInk} stroke none text ${pad + 18},${pad + 27} 'SLIDE 01 / 03'`,
      `font ${displayFont} font-size ${headSz} fill #F8FAFC stroke none text ${pad},${pad + 112} 'SONIC ROOTS & INSPIRATION'`,
      buildTornHorizontalBandMvg(bandTopS1, h - pad + 10, w, paperLip, "rgba(0,0,0,0.6)", 6),
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 44, 48, 22, displayFont)} fill #111318 stroke none text ${pad + 16},${bandTopS1 + 78} '${releaseTitle}'`
    );
    drawBaselineLines(postPlateMvg, storyFitS1.lines, pad + 16, bandTopS1 + 114, bodyFont, storyFitS1.fontSize, "#374151", 1.24);
  } else if (key === "sound_dna_story_carousel_slide_2") {
    // 5. CAROUSEL 02: 35MM FILM CONTACT SHEET + STUDIO DAW MIX BANK
    motif = "split_monolith";
    seed = 52;
    const sheetY = isLandscape ? 146 : isTall ? 310 : 216;
    const tileGap = 24;
    const tileW = Math.floor((innerW - tileGap) / 2);
    const tileH = isLandscape ? 248 : isTall ? 420 : isSquare ? 280 : 330;

    prePlateMvg.push(
      `fill #0D0E12 stroke ${hairline} stroke-width 1.5 rectangle ${pad - 8},${sheetY - 32} ${rightEdge + 8},${sheetY + tileH + 32}`,
      buildHorizontalFilmSprocketsMvg(pad, rightEdge, sheetY - 24, sheetY + tileH + 10, "#050608", "rgba(255,255,255,0.28)")
    );

    const frameA = coverSrc;
    const frameB = photoSrc || coverSrc;
    if (frameA) {
      pushPlate({
        id: "contact_a",
        sourcePath: frameA,
        width: tileW,
        height: tileH,
        x: pad,
        y: sheetY,
        treatment: "full_color_grade",
        gravity: "East",
        macroZoom: 1.48,
        borderHex: accentHex,
        borderWidth: 2,
      });
    } else {
      drawFallbackArtBox(pad, sheetY, tileW, tileH, "FRAME 24A", prePlateMvg);
    }
    if (frameB) {
      pushPlate({
        id: "contact_b",
        sourcePath: frameB,
        width: tileW,
        height: tileH,
        x: pad + tileW + tileGap,
        y: sheetY,
        treatment: "monochrome_high_contrast",
        gravity: "North",
        macroZoom: 1.25,
        borderHex: "#F8FAFC",
        borderWidth: 2,
      });
    } else {
      drawFallbackArtBox(pad + tileW + tileGap, sheetY, tileW, tileH, "FRAME 25A", prePlateMvg);
    }

    const dawTop = sheetY + tileH + 56;
    const dawH = Math.min(isTall ? 380 : 250, h - pad - dawTop - 28);
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 24} 'SLIDE 02 / 03  //  STUDIO CONTACT SHEET'`,
      `font ${displayFont} font-size ${fitCondensedFontSize("INSIDE THE STUDIO SESSION", innerW, 56, 28)} fill ${inkPrimary} stroke none text ${pad},${pad + 96} 'INSIDE THE STUDIO SESSION'`,
      `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text ${pad},${sheetY + tileH + 42} 'KODAK 5219  ·  24A MACRO TEXTURE  ·  25A SESSION MONOCHROME'`
    );
    if (dawH >= 150) {
      const mixBoxX = pad + Math.round(innerW * 0.52);
      const mixBoxW = rightEdge - mixBoxX;
      postPlateMvg.push(
        buildDawFadersMvg(pad, dawTop, Math.round(innerW * 0.48), dawH, cardSurface, hairline, dimBar, inkPrimary, inkMuted, accentHex, monoFont),
        `fill ${cardAlt} stroke ${hairline} stroke-width 1.5 roundrectangle ${mixBoxX},${dawTop} ${rightEdge},${dawTop + dawH} 6,6`,
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${mixBoxX + 20},${dawTop + 32} 'MIX ARCHITECTURE'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(genre, mixBoxW - 40, 26, 17, displayFont)} fill ${inkPrimary} stroke none text ${mixBoxX + 20},${dawTop + 68} '${genre}'`
      );
      const storyFit = fitTextBlockToBox({
        text: songStory || subline,
        maxWidthPx: mixBoxW - 40,
        maxHeightPx: Math.max(84, dawH - 96),
        baseFontSize: 19,
        minFontSize: 14,
        lineHeightRatio: 1.24,
        maxLines: 6,
        fontHint: bodyFont,
      });
      drawBaselineLines(postPlateMvg, storyFit.lines, mixBoxX + 20, dawTop + 102, bodyFont, storyFit.fontSize, inkSecondary, 1.24);
    }
  } else if (key === "sound_dna_story_carousel_slide_3") {
    // 6. CAROUSEL 03: CIRCULAR PORTAL CUTOUT + ORBITAL CHROME + SPECTRUM
    motif = "concentric_rings";
    seed = 63;
    spot1 = [0.5, 0.45];
    const portalD = isLandscape ? 360 : isTall ? 640 : isSquare ? 480 : 560;
    const portalX = Math.round((w - portalD) / 2);
    const portalY = isLandscape ? Math.round((h - portalD) / 2) - 20 : isTall ? 380 : isSquare ? 210 : 280;
    const pcx = Math.round(w / 2);
    const pcy = Math.round(portalY + portalD / 2);

    prePlateMvg.push(
      `fill none stroke ${hairline} stroke-width 2 circle ${pcx},${pcy} ${pcx + Math.round(portalD * 0.62)},${pcy}`,
      `fill none stroke ${accentHex} stroke-width 2.5 stroke-dasharray 10 8 circle ${pcx},${pcy} ${pcx + Math.round(portalD * 0.55)},${pcy}`,
      buildChromeStarMvg(portalX - 24, portalY + 42, 24, inkPrimary),
      buildChromeStarMvg(portalX + portalD + 24, portalY + portalD - 42, 24, accentHex)
    );

    if (coverSrc) {
      pushPlate({
        id: "portal_cover",
        sourcePath: coverSrc,
        width: portalD,
        height: portalD,
        x: portalX,
        y: portalY,
        treatment: "full_color_grade",
        gravity: "Center",
        circularMask: true,
      });
    } else {
      const fbPortalTitle = fitTextBlockToBox({
        text: releaseTitle,
        maxWidthPx: portalD - 90,
        maxHeightPx: 140,
        baseFontSize: 40,
        minFontSize: 20,
        lineHeightRatio: 1.15,
        maxLines: 3,
        fontHint: displayFont,
      });
      prePlateMvg.push(
        `fill ${cardSurface} stroke ${accentHex} stroke-width 3 circle ${pcx},${pcy} ${pcx + Math.round(portalD / 2)},${pcy}`
      );
      const startY = pcy - Math.round(((fbPortalTitle.lines.length - 1) * fbPortalTitle.lineHeight) / 2) + Math.round(fbPortalTitle.fontSize * 0.35);
      fbPortalTitle.lines.forEach((ln, i) => {
        const lw = estTextWidthPx(ln, fbPortalTitle.fontSize, displayFont);
        prePlateMvg.push(
          `font ${displayFont} font-size ${fbPortalTitle.fontSize} fill ${inkPrimary} stroke none text ${Math.round(pcx - lw / 2)},${startY + i * fbPortalTitle.lineHeight} '${ln}'`
        );
      });
    }

    postPlateMvg.push(
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${pad},${pad + 26} 'SLIDE 03 / 03  //  FINAL CHAPTER'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 68, 32)} fill ${inkPrimary} stroke none text ${pad},${pad + 106} '${releaseTitle}'`,
      buildSpectrumEqMvg(pad, h - pad - 150, 26, Math.max(12, Math.floor((innerW - 25 * 10) / 26)), 10, 62, accentHex, dimBar, inkPrimary, 3),
      `fill ${accentHex} stroke none roundrectangle ${pad},${h - pad - 76} ${rightEdge},${h - pad} 8,8`,
      `font ${displayFont} font-size ${fitCondensedFontSize(ctaText, innerW - 64, 30, 20)} fill ${accentInk} stroke none text ${pad + 28},${h - pad - 27} '${ctaText}'`
    );
  } else if (key === "release_date_announcement") {
    // 7. PRE-RELEASE: UNDERGROUND GIG-POSTER WHEATPASTE (-90deg rotated artist spine + monumental outlined date + ripped plate + rivets)
    motif = "editorial_frame";
    seed = 71;
    spot1 = [0.76, 0.22];
    const spineW = isLandscape ? 116 : 138;
    const bodyX = pad + spineW + 24;
    const bodyW = rightEdge - bodyX;
    const bandTopPreview = h - pad - (isTall ? 270 : isSquare ? 196 : 224);
    const spineAvailH = Math.max(240, bandTopPreview - pad - 44);

    prePlateMvg.push(
      `fill ${accentHex} stroke none rectangle ${pad},${pad} ${pad + spineW},${h - pad}`,
      `push graphic-context`,
      `translate ${pad + Math.round(spineW * 0.72)},${bandTopPreview - 26} rotate -90`,
      `font ${displayFont} font-size ${fitCondensedFontSize(artistName, spineAvailH - 28, 86, 22, displayFont)} fill ${accentInk} stroke none text 0,0 '${artistName}'`,
      `pop graphic-context`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseDateDisplay, bodyW - 12, isSquare ? 112 : 144, 42, displayFont)} fill none stroke ${echoStroke} stroke-width 2.5 text ${bodyX},${pad + 138} '${releaseDateDisplay}'`,
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${bodyX},${pad + 26} 'OFFICIAL DROP ANNOUNCEMENT'`
    );

    const plateY = pad + (isTall ? 210 : 164);
    const plateW = bodyW - 24;
    const plateH = isLandscape ? 260 : isTall ? 660 : isSquare ? 396 : 500;

    if (coverSrc) {
      prePlateMvg.push(buildTornCardMvg(bodyX, plateY, bodyX + plateW + 14, plateY + plateH + 14, cardSurface, paperLip, 7));
      pushPlate({
        id: "gig_cover",
        sourcePath: coverSrc,
        width: plateW - 14,
        height: plateH - 14,
        x: bodyX + 12,
        y: plateY + 12,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 2,
      });
      postPlateMvg.push(
        buildPolywrapSheenMvg(bodyX + 12, plateY + 12, plateW - 14, plateH - 14),
        buildTranslucentTapeMvg(bodyX + 64, plateY + 16, 118, 30, -34),
        buildChromeStarMvg(rightEdge - 24, plateY + 26, 22, inkPrimary)
      );
    } else {
      drawFallbackArtBox(bodyX + 8, plateY + 8, plateW - 16, plateH - 16, releaseTitle, prePlateMvg);
    }

    const bandTop = h - pad - (isTall ? 270 : isSquare ? 196 : 224);
    const titleFitAnn = fitTextBlockToBox({
      text: releaseTitle,
      maxWidthPx: bodyW - 16,
      maxHeightPx: Math.max(54, bandTop - (plateY + plateH) - 34),
      baseFontSize: isSquare ? 56 : 74,
      minFontSize: 24,
      lineHeightRatio: 1.08,
      maxLines: 2,
      fontHint: displayFont,
    });
    const titleTopY = plateY + plateH + (isTall ? 80 : 54);

    drawBaselineLines(postPlateMvg, titleFitAnn.lines, bodyX, Math.min(bandTop - 42 - (titleFitAnn.lines.length - 1) * titleFitAnn.lineHeight, titleTopY), displayFont, titleFitAnn.fontSize, inkPrimary, 1.08);
    postPlateMvg.push(
      buildTornHorizontalBandMvg(bandTop, h - pad + 8, w, paperLip, "rgba(0,0,0,0.62)", 3),
      buildChromeRivetMvg(pad + 20, bandTop + 34, 9),
      buildChromeRivetMvg(rightEdge - 20, bandTop + 34, 9),
      `font ${monoFont} font-size 15 fill #4B5563 stroke none text ${bodyX + 8},${bandTop + 54} 'GLOBAL STREAMING RELEASE  ·  ${genre}'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseDateDisplay, bodyW - 24, 56, 28, displayFont)} fill #111318 stroke none text ${bodyX + 8},${bandTop + 114} '${releaseDateDisplay}'`,
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${bodyX + 8},${h - pad - 24} '${ctaText}'`
    );
  } else if (key === "dsp_curator_pitch_pack") {
    // 8. PRE-RELEASE: PHOTOCOPY ZINE & CURATOR INDEX (Full-width header above vertical torn divider + discovery radar)
    motif = "swiss_crossgrid";
    seed = 83;
    const headerBottom = pad + (isLandscape ? 116 : 134);
    const leftW = Math.round(innerW * 0.44);
    const leftH = isLandscape ? h - pad - headerBottom - 12 : isTall ? 780 : isSquare ? 480 : 620;

    if (coverSrc) {
      pushPlate({
        id: "zine_mono",
        sourcePath: coverSrc,
        width: leftW,
        height: leftH,
        x: pad,
        y: headerBottom,
        treatment: "monochrome_high_contrast",
        gravity: "West",
        macroZoom: 1.35,
        borderHex: accentHex,
        borderWidth: 2,
      });
    } else {
      drawFallbackArtBox(pad, headerBottom, leftW, leftH, releaseTitle, prePlateMvg);
    }

    const divX = pad + leftW + 10;
    const rightColX = divX + 34;
    const rightColW = rightEdge - rightColX;
    prePlateMvg.push(
      buildTornVerticalBandMvg(divX - 6, divX + 18, h, accentHex, "rgba(0,0,0,0.45)", 5),
      buildHalftoneGridMvg(pad + 18, headerBottom + 18, 7, 7, 18, halftoneInk),
      // Clean dark pill behind top title so torn accent line crosses underneath cleanly
      `fill ${bgHex} stroke none rectangle ${pad - 4},${pad - 4} ${rightEdge + 4},${headerBottom - 16}`
    );

    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} '02 // EDITORIAL & PLAYLIST CURATOR DOSSIER'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 56, 30)} fill ${inkPrimary} stroke none text ${pad},${pad + 88} '${releaseTitle}'`
    );

    const rowStart = headerBottom;
    const specs: Array<[string, string]> = [
      ["ARTIST", artistName],
      ["PRIMARY GENRE", genre],
      ["RELEASE FORMAT", releaseType],
      ["CURATOR FOCUS", "7+ DAYS PRE-DROP"],
    ];
    specs.forEach(([lbl, val], idx) => {
      const cy = rowStart + idx * 84;
      postPlateMvg.push(
        buildSpecimenChipMvg(
          rightColX,
          cy,
          rightColW,
          72,
          lbl,
          val,
          accentHex,
          cardSurface,
          hairline,
          inkMuted,
          inkPrimary,
          displayFont,
          monoFont
        )
      );
    });

    // Discovery Radar below chips or below image in tall/square modes
    const radarR = isLandscape ? 78 : isSquare ? 90 : 140;
    const radarCx = isTall ? Math.round(w / 2) : rightColX + Math.round(rightColW / 2);
    const radarCy = isTall ? h - pad - 240 : Math.min(h - pad - radarR - 36, rowStart + 356 + radarR);
    if (radarCy + radarR <= h - pad + 10) {
      const radarLbl = "CURATOR SONIC TARGETING";
      const radarLblW = estTextWidthPx(radarLbl, 12, monoFont);
      postPlateMvg.push(
        `fill none stroke ${hairline} stroke-width 1.5 circle ${radarCx},${radarCy} ${radarCx + radarR},${radarCy}`,
        `fill none stroke ${accentHex} stroke-width 1.5 stroke-dasharray 6 6 circle ${radarCx},${radarCy} ${radarCx + Math.round(radarR * 0.65)},${radarCy}`,
        `fill ${hexToRgba(accentHex, 0.22)} stroke ${accentHex} stroke-width 2 circle ${radarCx},${radarCy} ${radarCx + Math.round(radarR * 0.32)},${radarCy}`,
        `fill ${accentHex} stroke none circle ${radarCx},${radarCy} ${radarCx + 7},${radarCy}`,
        `font ${monoFont} font-size 12 fill ${inkMuted} stroke none text ${Math.round(radarCx - radarLblW / 2)},${radarCy + radarR + 24} '${radarLbl}'`
      );
    }
  } else if (key === "teaser_reel_storyboard_1") {
    // 9. PRE-RELEASE: OPTICAL VIEWFINDER & MACRO TEASER (Also MP4!)
    motif = "corner_brackets";
    seed = 91;
    if (coverSrc) {
      pushPlate({
        id: "vf_blur",
        sourcePath: coverSrc,
        width: w,
        height: h,
        x: 0,
        y: 0,
        treatment: "blurred_atmosphere",
        gravity: "Center",
      }, [`fill rgba(7,8,12,0.58) stroke none rectangle 0,0 ${w},${h}`]);
    }

    const vfW = isLandscape ? 540 : isSquare ? 640 : 760;
    const vfH = isLandscape ? 380 : isTall ? 880 : isSquare ? 540 : 660;
    const vfX = Math.round((w - vfW) / 2);
    const vfY = isLandscape ? Math.round((h - vfH) / 2) - 18 : isTall ? 260 : 190;

    if (coverSrc) {
      pushPlate({
        id: "vf_macro",
        sourcePath: coverSrc,
        width: vfW,
        height: vfH,
        x: vfX,
        y: vfY,
        treatment: "full_color_grade",
        gravity: "North",
        macroZoom: 1.54,
        borderHex: "#FFFFFF",
        borderWidth: 2,
      });
    } else {
      drawFallbackArtBox(vfX, vfY, vfW, vfH, releaseTitle, prePlateMvg);
    }

    const bLen = 46;
    postPlateMvg.push(
      `fill ${accentHex} stroke none circle ${pad + 14},${pad + 22} ${pad + 22},${pad + 22}`,
      `font ${monoFont} font-size 16 fill #F8FAFC stroke none text ${pad + 34},${pad + 28} 'REC 00:15  //  SPLIT CHORUS TEASER'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 64, 30)} fill #FFFFFF stroke none text ${pad},${pad + 102} '${releaseTitle}'`,
      // Optical reticle brackets around hero frame
      `fill none stroke ${accentHex} stroke-width 4 line ${vfX - 16},${vfY - 16} ${vfX - 16 + bLen},${vfY - 16}`,
      `fill none stroke ${accentHex} stroke-width 4 line ${vfX - 16},${vfY - 16} ${vfX - 16},${vfY - 16 + bLen}`,
      `fill none stroke #FFFFFF stroke-width 4 line ${vfX + vfW + 16},${vfY + vfH + 16} ${vfX + vfW + 16 - bLen},${vfY + vfH + 16}`,
      `fill none stroke #FFFFFF stroke-width 4 line ${vfX + vfW + 16},${vfY + vfH + 16} ${vfX + vfW + 16},${vfY + vfH + 16 - bLen}`,
      `fill rgba(8,9,14,0.84) stroke rgba(255,255,255,0.28) stroke-width 1.5 roundrectangle ${vfX + 24},${vfY + 24} ${vfX + 292},${vfY + 62} 6,6`,
      `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${vfX + 40},${vfY + 48} 'MACRO CROP  ·  1.54X PUSH'`
    );

    const specY = vfY + vfH + 38;
    const eqH = isTall ? 108 : 68;
    if (specY + eqH + 64 < h - pad) {
      postPlateMvg.push(
        buildSpectrumEqMvg(pad, specY, 26, Math.max(12, Math.floor((innerW - 25 * 10) / 26)), 10, eqH, accentHex, "rgba(255,255,255,0.24)", "#FFFFFF", 9),
        buildTimecodeRulerMvg(pad, specY + eqH + 18, innerW, "AUDIO SLICE: CHORUS DROP [15S]", ctaText, accentHex, "rgba(255,255,255,0.34)", "#94A3B8", "#CBD5E1", monoFont)
      );
    }
  } else if (key === "countdown_7day_story") {
    // 10. PRE-RELEASE: MONUMENTAL SWISS COUNTDOWN (Dynamic day numeral cleanly below eyebrow — zero overlap!)
    motif = "corner_brackets";
    seed = 101;
    spot1 = [0.5, 0.28];

    const daysNumStr = String(countdownDaysRemaining).padStart(2, "0");
    const daysUnit = countdownDaysRemaining === 1 ? "DAY" : "DAYS";
    const countdownEyebrow =
      countdownDaysRemaining === 0
        ? "DROP DAY  //  OUT TODAY"
        : countdownDaysRemaining === 1
        ? "T-1  //  FINAL 24-HOUR COUNTDOWN"
        : `T-${countdownDaysRemaining}  //  ${countdownDaysRemaining * 24}-HOUR LAUNCH COUNTDOWN`;

    const numSize = isLandscape ? 168 : isTall ? 260 : isSquare ? 184 : 216;
    const numBaseY = pad + 48 + Math.round(numSize * 0.84);
    const rightColOffset = Math.round(numSize * 1.48);
    prePlateMvg.push(
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${pad},${pad + 26} '${countdownEyebrow}'`,
      `fill none stroke ${hairline} stroke-width 1.5 line ${pad},${pad + 42} ${rightEdge},${pad + 42}`,
      `font ${displayFont} font-size ${numSize} fill none stroke ${echoStroke} stroke-width 3 text ${pad + 12},${numBaseY + 10} '${daysNumStr}'`,
      `font ${displayFont} font-size ${numSize} fill ${inkPrimary} stroke none text ${pad},${numBaseY} '${daysNumStr}'`,
      `font ${displayFont} font-size ${isSquare ? 50 : 62} fill ${accentHex} stroke none text ${pad + rightColOffset},${numBaseY - Math.round(numSize * 0.30)} '${daysUnit}'`,
      `font ${monoFont} font-size 17 fill ${inkMuted} stroke none text ${pad + rightColOffset},${numBaseY - 8} 'UNTIL ${releaseDateDisplay}'`
    );

    const artSize = isLandscape ? 320 : isTall ? 590 : isSquare ? 420 : 480;
    const artX = isLandscape ? rightEdge - artSize - 32 : Math.round((w - artSize) / 2);
    const artY = isLandscape ? Math.round((h - artSize) / 2) + 12 : isTall ? 560 : isSquare ? 316 : 420;
    if (coverSrc) {
      pushPlate({
        id: "cd_center",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: artX,
        y: artY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: accentHex,
        borderWidth: 2.5,
        shadowOffset: 10,
      });
      postPlateMvg.push(buildTranslucentTapeMvg(artX + 54, artY + 10, 108, 26, -18));
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const footBase = h - pad - 16;
    postPlateMvg.push(
      `fill none stroke ${hairline} stroke-width 1.5 line ${pad},${footBase - 110} ${rightEdge},${footBase - 110}`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, isLandscape ? artX - pad - 30 : innerW, 54, 24, displayFont)} fill ${inkPrimary} stroke none text ${pad},${footBase - 50} '${releaseTitle}'`,
      `font ${monoFont} font-size ${fitCondensedFontSize(`${artistName}  ·  ${ctaText}`, innerW, 17, 13, monoFont)} fill ${accentHex} stroke none text ${pad},${footBase - 14} '${artistName}  ·  ${ctaText}'`
    );
  } else if (key === "pre_save_24h_reminder") {
    // 11. PRE-RELEASE: MIDNIGHT WHEATPASTE DROP (Visible bold outlined TONIGHT + larger taped cover + torn accent band)
    motif = "diagonal_slash";
    seed = 113;
    spot1 = [0.22, 0.78];

    prePlateMvg.push(
      buildHalftoneGridMvg(rightEdge - 210, pad + 32, 8, 5, 22, halftoneInk),
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${pad},${pad + 26} '24 HOURS REMAINING  //  00:00 LOCAL DROP'`,
      `font ${displayFont} font-size ${isSquare ? 132 : 168} fill none stroke ${echoStroke} stroke-width 3 text ${pad},${pad + (isSquare ? 160 : 196)} 'TONIGHT'`
    );

    const artSize = isLandscape ? 350 : isTall ? 640 : isSquare ? 496 : 520;
    const artX = isLandscape ? rightEdge - artSize - 30 : Math.round((w - artSize) / 2);
    const artY = isLandscape ? pad + 72 : isTall ? 350 : isSquare ? 214 : 260;

    if (coverSrc) {
      pushPlate({
        id: "eve_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: artX,
        y: artY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 2.5,
        shadowOffset: 12,
      });
      postPlateMvg.push(
        buildPolywrapSheenMvg(artX, artY, artSize, artSize),
        buildTranslucentTapeMvg(artX + 64, artY + 14, 128, 30, -28),
        buildTranslucentTapeMvg(artX + artSize - 58, artY + artSize - 18, 120, 28, -28),
        buildChromeStarMvg(artX - 24, artY + 72, 22, accentHex)
      );
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const bandY = h - pad - (isTall ? 248 : 204);
    postPlateMvg.push(
      buildTornHorizontalBandMvg(bandY, h - pad + 10, w, accentHex, "rgba(0,0,0,0.68)", 8),
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 48, 56, 24, displayFont)} fill ${accentInk} stroke none text ${pad + 16},${bandY + 72} '${releaseTitle}'`,
      `font ${monoFont} font-size ${fitCondensedFontSize(`${artistName}  //  ${ctaText}`, innerW - 48, 17, 13, monoFont)} fill ${accentInk} stroke none text ${pad + 16},${bandY + 114} '${artistName}  //  ${ctaText}'`,
      `font ${monoFont} font-size 13 fill ${accentInk} stroke none text ${pad + 16},${h - pad - 24} 'PRE-SAVE BEFORE MIDNIGHT  ·  ${releaseDateDisplay}'`
    );

  // ============================================================================
  // B. RELEASE DAY — THE DROP (6 DELIVERABLES)
  // ============================================================================
  } else if (key === "out_now_hero_poster") {
    // 12. FLAGSHIP GATEFOLD + 3D SPECULAR VINYL + FOIL SEAL (Also MP4!)
    motif = "concentric_rings";
    seed = 121;
    spot1 = [0.68, 0.44];

    const artSize = isLandscape ? 390 : isTall ? 560 : isSquare ? 440 : 480;
    const artX = pad + 16;
    const artY = isLandscape ? Math.round((h - artSize) / 2) : isTall ? 430 : isSquare ? 308 : 362;
    const discR = Math.round(artSize * 0.48);
    const discCx = artX + artSize + Math.round(artSize * 0.22);
    const discCy = artY + Math.round(artSize / 2);

    prePlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 22} 'OFFICIAL DROP DAY  //  AVAILABLE WORLDWIDE'`,
      `font ${displayFont} font-size ${isTall ? 148 : isSquare ? 112 : 128} fill none stroke ${echoStroke} stroke-width 3 text ${pad},${pad + 126} 'OUT NOW'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, isSquare ? 54 : 68, 24, displayFont)} fill ${inkPrimary} stroke none text ${pad},${pad + 198} '${releaseTitle}'`,
      `font ${monoFont} font-size ${fitCondensedFontSize(`${artistName}  ·  ${genre}`, innerW, 18, 13, monoFont)} fill ${inkSecondary} stroke none text ${pad},${pad + 234} '${artistName}  ·  ${genre}'`,
      buildVinylDiscMvg(discCx, discCy, discR, accentHex, pal.vinylBg, pal.vinylRing)
    );

    if (coverSrc) {
      pushPlate({
        id: "flagship_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: artX,
        y: artY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 3,
        shadowOffset: 12,
      });
      postPlateMvg.push(buildPolywrapSheenMvg(artX, artY, artSize, artSize));
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    // Foil circular release seal cleanly placed at upper-right outer corner of sleeve
    const sealX = Math.min(rightEdge - 58, artX + artSize + 6);
    const sealY = artY + 34;
    const outW = estTextWidthPx("OUT", 12, monoFont);
    const nowW = estTextWidthPx("NOW", 19, displayFont);
    postPlateMvg.push(
      `fill ${accentHex} stroke #FFFFFF stroke-width 3 circle ${sealX},${sealY} ${sealX + 46},${sealY}`,
      `font ${monoFont} font-size 12 fill ${accentInk} stroke none text ${Math.round(sealX - outW / 2)},${sealY - 6} 'OUT'`,
      `font ${displayFont} font-size 19 fill ${accentInk} stroke none text ${Math.round(sealX - nowW / 2)},${sealY + 19} 'NOW'`
    );

    const ctaY = h - pad - (isTall ? 186 : 122);
    postPlateMvg.push(
      `fill ${accentHex} stroke none roundrectangle ${pad},${ctaY} ${rightEdge},${ctaY + 76} 8,8`,
      `font ${displayFont} font-size ${fitCondensedFontSize(ctaText, innerW - 240, 28, 16, displayFont)} fill ${accentInk} stroke none text ${pad + 26},${ctaY + 48} '${ctaText}'`,
      `font ${monoFont} font-size 15 fill ${accentInk} stroke none text ${rightEdge - 148},${ctaY + 44} 'LINK IN BIO ->'`,
      `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text ${pad},${ctaY + 102} 'NOW STREAMING  ·  SPOTIFY  ·  APPLE MUSIC  ·  YOUTUBE MUSIC  ·  TIDAL'`
    );
  } else if (key === "streaming_canvas_banners") {
    // 13. 16:9 GLASS STOREFRONT HEADER & AVATAR CLEARANCE (Also MP4!)
    motif = "split_monolith";
    seed = 131;
    if (coverSrc) {
      pushPlate({
        id: "banner_bg_blur",
        sourcePath: coverSrc,
        width: w,
        height: h,
        x: 0,
        y: 0,
        treatment: "blurred_atmosphere",
        gravity: "Center",
      }, [`fill rgba(8,9,14,0.52) stroke none rectangle 0,0 ${w},${h}`]);
    }

    if (isLandscape) {
      // Left 27% avatar safe clearance zone
      const safeR = Math.round(w * 0.27);
      const artSize = Math.round(h * 0.62);
      const artX = rightEdge - artSize - 16;
      const artY = Math.round((h - artSize) / 2);

      if (coverSrc) {
        pushPlate({
          id: "banner_cover",
          sourcePath: coverSrc,
          width: artSize,
          height: artSize,
          x: artX,
          y: artY,
          treatment: "full_color_grade",
          gravity: "Center",
          borderHex: "#FFFFFF",
          borderWidth: 2.5,
          shadowOffset: 10,
        });
      } else {
        drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
      }

      const avatarCx = Math.round((pad + safeR) / 2);
      const avatarCy = Math.round(h / 2);
      const textX = safeR + 36;
      const textMaxW = artX - textX - 36;
      const bTitleLines = wrapWords(releaseTitle, 13, 2);
      const bTitleSz = fitCondensedFontSize(bTitleLines[0] || releaseTitle, textMaxW, 64, 30);
      const bTitleEnd = pad + 170 + (bTitleLines.length - 1) * Math.round(bTitleSz * 1.12);
      const avatarLbl = "DSP AVATAR CLEARANCE";
      const avatarLblW = estTextWidthPx(avatarLbl, 12, monoFont);
      postPlateMvg.push(
        `fill rgba(255,255,255,0.06) stroke rgba(255,255,255,0.22) stroke-width 1.5 roundrectangle ${pad},${pad} ${safeR},${h - pad} 8,8`,
        `fill none stroke rgba(255,255,255,0.38) stroke-width 2 stroke-dasharray 8 8 circle ${avatarCx},${avatarCy} ${avatarCx + 96},${avatarCy}`,
        `font ${monoFont} font-size 12 fill rgba(255,255,255,0.72) stroke none text ${Math.round(avatarCx - avatarLblW / 2)},${avatarCy + 5} '${avatarLbl}'`,
        buildPolywrapSheenMvg(artX, artY, artSize, artSize),
        `fill ${accentHex} stroke none rectangle ${textX},${pad + 44} ${textX + 216},${pad + 80}`,
        `font ${monoFont} font-size 14 fill ${accentInk} stroke none text ${textX + 16},${pad + 68} 'NEW ERA STOREFRONT'`,
        ...bTitleLines.map((ln, idx) => `font ${displayFont} font-size ${bTitleSz} fill #FFFFFF stroke none text ${textX},${pad + 170 + idx * Math.round(bTitleSz * 1.12)} '${ln}'`),
        `font ${displayFont} font-size ${fitCondensedFontSize(artistName, textMaxW, 38, 22, displayFont)} fill #E2E8F0 stroke none text ${textX},${bTitleEnd + 54} '${artistName}'`,
        `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${textX},${bTitleEnd + 92} '${genre}'`,
        buildSpectrumEqMvg(textX, h - pad - 92, 16, 14, 8, 66, accentHex, "rgba(255,255,255,0.28)", "#FFFFFF", 17)
      );
    } else {
      const artSize = isTall ? 600 : 520;
      const artX = Math.round((w - artSize) / 2);
      const artY = isTall ? 280 : 124;
      if (coverSrc) {
        pushPlate({
          id: "banner_vert_cover",
          sourcePath: coverSrc,
          width: artSize,
          height: artSize,
          x: artX,
          y: artY,
          treatment: "full_color_grade",
          gravity: "Center",
          borderHex: "#FFFFFF",
          borderWidth: 2.5,
          shadowOffset: 10,
        });
        postPlateMvg.push(buildPolywrapSheenMvg(artX, artY, artSize, artSize));
      }
      postPlateMvg.push(
        `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 28} 'DSP PROFILE BANNER & 8S CANVAS'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 60, 24, displayFont)} fill #FFFFFF stroke none text ${pad},${artY + artSize + 76} '${releaseTitle}'`,
        `font ${monoFont} font-size ${fitCondensedFontSize(`${artistName}  ·  ${genre}  ·  STREAMING NOW`, innerW, 18, 13, monoFont)} fill #CBD5E1 stroke none text ${pad},${artY + artSize + 116} '${artistName}  ·  ${genre}  ·  STREAMING NOW'`,
        buildTimecodeRulerMvg(pad, h - pad - 72, innerW, "STOREFRONT HEADER + 8S LOOP", "SPOTIFY · APPLE · YOUTUBE", accentHex, "rgba(255,255,255,0.28)", "#CBD5E1", "#CBD5E1", monoFont)
      );
    }
  } else if (key === "youtube_visualizer_thumb") {
    // 14. 16:9 CLICK-MAGNET DIAGONAL SLICE (Bottom-right duration badge safe zone clear! Also MP4!)
    motif = "diagonal_slash";
    seed = 141;

    if (isLandscape) {
      const artSize = Math.round(h * 0.72);
      const artX = rightEdge - artSize - 10;
      const artY = Math.round((h - artSize) / 2) - 18;
      prePlateMvg.push(
        `fill ${accentHex} stroke none polygon 0,0 ${Math.round(w * 0.48)},0 ${Math.round(w * 0.36)},${h} 0,${h}`,
        `fill rgba(9,10,14,0.88) stroke none polygon 0,0 ${Math.round(w * 0.45)},0 ${Math.round(w * 0.33)},${h} 0,${h}`,
        buildVinylDiscMvg(artX, artY + Math.round(artSize / 2), Math.round(artSize * 0.43), accentHex, pal.vinylBg, pal.vinylRing)
      );
      if (coverSrc) {
        pushPlate({
          id: "yt_cover",
          sourcePath: coverSrc,
          width: artSize,
          height: artSize,
          x: artX,
          y: artY,
          treatment: "full_color_grade",
          gravity: "Center",
          borderHex: "#FFFFFF",
          borderWidth: 3,
          shadowOffset: 12,
        });
      } else {
        drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
      }
      const titleLines = wrapWords(releaseTitle, 13, 2);
      const tSz = fitCondensedFontSize(titleLines[0] || releaseTitle, Math.round(w * 0.34), 84, 42);
      postPlateMvg.push(
        `fill ${accentHex} stroke none roundrectangle ${pad},${pad + 34} ${pad + 276},${pad + 78} 6,6`,
        `font ${monoFont} font-size 16 fill ${accentInk} stroke none text ${pad + 20},${pad + 63} 'OFFICIAL VISUALIZER'`,
        ...titleLines.map((ln, idx) => `font ${displayFont} font-size ${tSz} fill #FFFFFF stroke none text ${pad},${pad + 186 + idx * Math.round(tSz * 1.12)} '${ln}'`),
        `font ${displayFont} font-size 36 fill #CBD5E1 stroke none text ${pad},${pad + 186 + titleLines.length * Math.round(tSz * 1.12) + 22} '${artistName}'`,
        // Bottom-left audio bars — strictly keeping bottom-right 18% unobstructed for YouTube timestamp badge!
        buildSpectrumEqMvg(pad, h - pad - 82, 16, 14, 7, 68, accentHex, "rgba(255,255,255,0.28)", "#FFFFFF", 19)
      );
    } else {
      // Bold diagonal split YouTube visualizer poster for 1:1 / 4:5 / 9:16 (no empty black void!)
      const artSize = isTall ? 600 : 510;
      const artX = Math.round((w - artSize) / 2);
      const artY = isTall ? 240 : 138;
      prePlateMvg.push(
        `fill ${accentHex} stroke none polygon 0,${Math.round(h * 0.42)} ${w},${Math.round(h * 0.24)} ${w},${Math.round(h * 0.56)} 0,${Math.round(h * 0.74)}`,
        `fill rgba(9,10,14,0.82) stroke none rectangle ${pad - 8},${pad - 8} ${rightEdge + 8},${pad + 54}`
      );
      if (coverSrc) {
        pushPlate({
          id: "yt_sq_cover",
          sourcePath: coverSrc,
          width: artSize,
          height: artSize,
          x: artX,
          y: artY,
          treatment: "full_color_grade",
          gravity: "Center",
          borderHex: "#FFFFFF",
          borderWidth: 3,
          shadowOffset: 12,
        });
      }
      const ytTitleFit = fitTextBlockToBox({
        text: releaseTitle,
        maxWidthPx: innerW - 20,
        maxHeightPx: 118,
        baseFontSize: 60,
        minFontSize: 26,
        lineHeightRatio: 1.08,
        maxLines: 2,
        fontHint: displayFont,
      });
      const ytTitleY = artY + artSize + 68;
      postPlateMvg.push(
        `fill ${accentHex} stroke none roundrectangle ${pad},${pad} ${pad + 264},${pad + 42} 6,6`,
        `font ${monoFont} font-size 15 fill ${accentInk} stroke none text ${pad + 18},${pad + 28} 'OFFICIAL VISUALIZER'`
      );
      drawBaselineLines(postPlateMvg, ytTitleFit.lines, pad, ytTitleY, displayFont, ytTitleFit.fontSize, inkPrimary, 1.08);
      const ytSubY = ytTitleY + (ytTitleFit.lines.length - 1) * ytTitleFit.lineHeight + 38;
      postPlateMvg.push(
        `font ${monoFont} font-size ${fitCondensedFontSize(`${artistName}  ·  ${genre}`, innerW, 18, 13, monoFont)} fill ${inkSecondary} stroke none text ${pad},${ytSubY} '${artistName}  ·  ${genre}'`,
        buildTimecodeRulerMvg(pad, h - pad - 68, innerW, "OFFICIAL AUDIO VISUALIZER", "16:9 + 1:1 PACK", accentHex, hairline, inkMuted, inkMuted, monoFont)
      );
    }
  } else if (key === "spotify_canvas_vertical_loop") {
    // 15. STREAMING & MOTION: 9:16 LIVING CANVAS — HUD SAFE (Bottom 24% clean!)
    motif = "concentric_rings";
    seed = 151;
    if (coverSrc) {
      pushPlate({
        id: "canvas_blur",
        sourcePath: coverSrc,
        width: w,
        height: h,
        x: 0,
        y: 0,
        treatment: "blurred_atmosphere",
        gravity: "Center",
      }, [`fill rgba(7,8,12,0.46) stroke none rectangle 0,0 ${w},${h}`]);
    }
    const sleeveS = isLandscape ? Math.round(h * 0.64) : isTall ? Math.round(w * 0.74) : Math.round(w * 0.64);
    const sx = Math.round((w - sleeveS) / 2);
    const sy = Math.round((h - sleeveS) * (isTall ? 0.34 : 0.36));
    const cx = Math.round(w / 2);
    const cy = Math.round(sy + sleeveS / 2);

    prePlateMvg.push(
      `fill none stroke ${accentHex} stroke-width 2.5 stroke-dasharray 10 10 circle ${cx},${cy} ${cx + Math.round(sleeveS * 0.62)},${cy}`,
      `fill none stroke rgba(255,255,255,0.22) stroke-width 1.5 circle ${cx},${cy} ${cx + Math.round(sleeveS * 0.70)},${cy}`
    );
    if (coverSrc) {
      pushPlate({
        id: "canvas_center",
        sourcePath: coverSrc,
        width: sleeveS,
        height: sleeveS,
        x: sx,
        y: sy,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 2.5,
        shadowOffset: 12,
      });
      postPlateMvg.push(buildPolywrapSheenMvg(sx, sy, sleeveS, sleeveS));
    } else {
      drawFallbackArtBox(sx, sy, sleeveS, sleeveS, releaseTitle, prePlateMvg);
    }

    const hudY = isTall ? h - Math.round(h * 0.22) : Math.max(sy + sleeveS + 56, h - pad - 56);
    postPlateMvg.push(
      buildChromeStarMvg(sx - 22, sy + 28, 22, "#F8FAFC"),
      buildChromeStarMvg(sx + sleeveS + 22, sy + sleeveS - 28, 22, accentHex),
      `font ${monoFont} font-size 14 fill #F1EEE7 stroke none text ${pad},${pad + 26} 'SPOTIFY CANVAS  ·  8S SEAMLESS MOTION LOOP'`,
      `fill none stroke rgba(241,238,231,0.28) stroke-width 1.5 stroke-dasharray 6 8 line ${pad},${hudY} ${rightEdge},${hudY}`,
      `font ${monoFont} font-size 13 fill rgba(241,238,231,0.72) stroke none text ${pad},${hudY + 26} 'SPOTIFY PLAYER HUD SAFE CLEARANCE (ZERO OVERLAYS)'`
    );
  } else if (key === "apple_music_motion_artwork") {
    // 16. STREAMING & MOTION: APPLE LIVING MOTION COVER (Offset macro depth backdrop + clean glass center sleeve + orbital arcs)
    motif = "concentric_rings";
    seed = 161;
    const artSize = isLandscape ? 380 : isTall ? 660 : isSquare ? 560 : 600;
    const artX = Math.round((w - artSize) / 2);
    const artY = isLandscape ? Math.round((h - artSize) / 2) - 20 : isTall ? 240 : 120;

    if (coverSrc) {
      pushPlate({
        id: "apple_depth",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize - 40,
        x: artX - 30,
        y: artY + 28,
        treatment: "duotone",
        gravity: "North",
        macroZoom: 1.52,
        accentHex,
        borderHex: hairline,
        borderWidth: 1,
      }, [`fill rgba(9,10,15,0.44) stroke none rectangle ${artX - 30},${artY + 28} ${artX + artSize - 30},${artY + artSize - 12}`]);

      pushPlate({
        id: "apple_main",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: artX,
        y: artY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 2.5,
        shadowOffset: 14,
      });
      postPlateMvg.push(buildPolywrapSheenMvg(artX, artY, artSize, artSize));
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const infoY = artY + artSize + (isTall ? 92 : 52);
    postPlateMvg.push(
      `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${pad},${pad + 24} 'APPLE MUSIC  //  MOTION ARTWORK 10S LOOP'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 60, 28)} fill ${inkPrimary} stroke none text ${pad},${infoY} '${releaseTitle}'`,
      `font ${monoFont} font-size 18 fill ${inkMuted} stroke none text ${pad},${infoY + 38} '${artistName}  ·  ${genre}'`,
      buildTimecodeRulerMvg(pad, Math.min(h - pad - 54, infoY + 64), innerW, "MOTION LOOP · SPATIAL COVER", "1:1 + 3:4 SAFE CROP", accentHex, hairline, inkMuted, inkMuted, monoFont)
    );
  } else if (key === "visualizer_short_loop") {
    // 17. STREAMING & MOTION: SONIC TUNNEL & FREQUENCY MONOLITH (Circular macro portal + mirrored spectrum monoliths. Also MP4!)
    motif = "concentric_rings";
    seed = 171;
    spot1 = [0.5, 0.42];
    const portalD = isLandscape ? 320 : isTall ? 560 : isSquare ? 410 : 480;
    const portalX = Math.round((w - portalD) / 2);
    const portalY = isLandscape ? 110 : isTall ? 320 : isSquare ? 186 : 220;
    const pcx = Math.round(w / 2);
    const pcy = Math.round(portalY + portalD / 2);

    prePlateMvg.push(
      `fill none stroke ${accentHex} stroke-width 3 circle ${pcx},${pcy} ${pcx + Math.round(portalD * 0.58)},${pcy}`,
      `fill none stroke ${hairline} stroke-width 2 stroke-dasharray 8 8 circle ${pcx},${pcy} ${pcx + Math.round(portalD * 0.68)},${pcy}`,
      `fill none stroke ${hairline} stroke-width 1.5 circle ${pcx},${pcy} ${pcx + Math.round(portalD * 0.78)},${pcy}`
    );

    if (coverSrc) {
      pushPlate({
        id: "vis_portal",
        sourcePath: coverSrc,
        width: portalD,
        height: portalD,
        x: portalX,
        y: portalY,
        treatment: "full_color_grade",
        gravity: "Center",
        macroZoom: 1.28,
        circularMask: true,
      });
    } else {
      prePlateMvg.push(`fill ${cardSurface} stroke ${accentHex} stroke-width 3 circle ${pcx},${pcy} ${pcx + Math.round(portalD / 2)},${pcy}`);
    }

    const eqTop = portalY + portalD + (isTall ? 92 : 44);
    const eqH = Math.min(isTall ? 180 : 108, h - pad - eqTop - 84);
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 24} 'AUDIO-REACTIVE VISUALIZER  ·  CHORUS LOOP'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 64, 30)} fill ${inkPrimary} stroke none text ${pad},${pad + 96} '${releaseTitle}'`
    );
    if (eqH >= 48) {
      postPlateMvg.push(
        buildSpectrumEqMvg(pad, eqTop, 28, Math.max(10, Math.floor((innerW - 27 * 8) / 28)), 8, eqH, accentHex, dimBar, inkPrimary, 21),
        buildTimecodeRulerMvg(pad, eqTop + eqH + 22, innerW, "AUDIO CUT: CHORUS HOOK [00:00 - 00:15]", ctaText, accentHex, hairline, inkMuted, inkMuted, monoFont)
      );
    }

  // ============================================================================
  // C. POST-RELEASE — THE AFTERGLOW (6 DELIVERABLES)
  // ============================================================================
  } else if (key === "fan_thank_you_card") {
    // 18. WARM LETTERPRESS APPRECIATION (Tilted sepia archival portrait/cover pinned with tape + editorial gratitude)
    motif = "corner_brackets";
    seed = 181;
    const cardFill = isLight ? "#FAF6EC" : "#F3EDE0";
    const inkDark = "#141418";

    prePlateMvg.push(
      buildTornCardMvg(pad, pad, rightEdge, h - pad - 12, cardFill, accentHex, 10),
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad + 34},${pad + 54} 'POST-RELEASE DISPATCH  //  FROM ${artistName}'`
    );

    const pW = isLandscape ? 290 : isTall ? 520 : isSquare ? 370 : 450;
    const pH = isLandscape ? 320 : isTall ? 560 : isSquare ? 370 : 460;
    const pX = Math.round((w - pW) / 2);
    const pY = isLandscape ? 120 : isTall ? 240 : 154;
    const pSrc = photoSrc || coverSrc;
    if (pSrc) {
      pushPlate({
        id: "ty_portrait",
        sourcePath: pSrc,
        width: pW,
        height: pH,
        x: pX,
        y: pY,
        treatment: "sepia_archival",
        gravity: "North",
        rotateDeg: 2.8,
      });
      postPlateMvg.push(
        buildTranslucentTapeMvg(pX + Math.round(pW / 2), pY + 10, 140, 32, -4)
      );
    } else {
      drawFallbackArtBox(pX, pY, pW, pH, artistName, prePlateMvg);
    }

    const msgY = pY + pH + (isTall ? 92 : 66);
    const gratitudeBody = songStory
      ? `${releaseTitle} — ${songStory}`
      : `Grateful to everyone listening, saving, and sharing ${releaseTitle}.`;
    const msgFit = fitTextBlockToBox({
      text: gratitudeBody,
      maxWidthPx: innerW - 76,
      maxHeightPx: Math.max(84, h - pad - 102 - (msgY + 34)),
      baseFontSize: 21,
      minFontSize: 15,
      lineHeightRatio: 1.3,
      maxLines: 4,
      fontHint: bodyFont,
    });
    const tyHeadSize = fitCondensedFontSize("THANK YOU FOR LISTENING", innerW - 76, isSquare ? 50 : 60, 26, displayFont);
    postPlateMvg.push(
      `font ${displayFont} font-size ${tyHeadSize} fill ${inkDark} stroke none text ${pad + 36},${msgY} 'THANK YOU FOR LISTENING'`,
      ...msgFit.lines.map((ln, idx) => `font ${bodyFont} font-size ${msgFit.fontSize} fill #4B5563 stroke none text ${pad + 36},${msgY + 40 + idx * msgFit.lineHeight} '${ln}'`),
      `fill none stroke rgba(17,19,24,0.18) stroke-width 1 line ${pad + 36},${h - pad - 88} ${rightEdge - 36},${h - pad - 88}`,
      `font ${monoFont} font-size ${fitCondensedFontSize(`${releaseTitle}  ·  ${ctaText}`, innerW - 76, 15, 12, monoFont)} fill ${accentHex} stroke none text ${pad + 36},${h - pad - 54} '${releaseTitle}  ·  ${ctaText}'`
    );
  } else if (key === "lyric_spotlight_quote") {
    // 19. RULED MANUSCRIPT LYRIC PRINT (Preserves apostrophes, accents, line breaks, and guards bottom cover stamp!)
    motif = "editorial_frame";
    seed = 191;
    const ruleStart = pad + 180;
    const ruleEnd = h - pad - 220;
    for (let ry = ruleStart; ry < ruleEnd; ry += 64) {
      prePlateMvg.push(`fill none stroke ${hairline} stroke-width 1 line ${pad},${ry} ${rightEdge},${ry}`);
    }
    prePlateMvg.push(buildHalftoneGridMvg(rightEdge - 140, pad + 18, 6, 4, 20, halftoneInk));

    const lyricBody = realLyrics
      ? realLyrics
      : songStory
      ? `${songStory}`
      : headline.replace(/^["“]|["”]$/g, "");
    const quoteMaxH = Math.max(220, ruleEnd - (pad + 190));
    const qFit = fitTextBlockToBox({
      text: lyricBody,
      maxWidthPx: innerW - 36,
      maxHeightPx: quoteMaxH,
      baseFontSize: isSquare ? 48 : 56,
      minFontSize: 22,
      lineHeightRatio: 1.24,
      maxLines: 6,
      fontHint: displayFont,
      preserveNewlines: true,
    });

    prePlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} '${realLyrics ? "OFFICIAL LYRIC EXCERPT" : "SONG THEME NOTE"}  //  ${releaseType}'`,
      `font ${displayFont} font-size 128 fill ${accentHex} stroke none text ${pad},${pad + 142} '\u201C'`
    );
    drawBaselineLines(prePlateMvg, qFit.lines, pad + 16, pad + 216, displayFont, qFit.fontSize, inkPrimary, 1.24);

    const stamp = isSquare ? 156 : 186;
    const stampX = rightEdge - stamp;
    const stampY = h - pad - stamp - 12;
    if (coverSrc) {
      pushPlate({
        id: "lyric_stamp",
        sourcePath: coverSrc,
        width: stamp,
        height: stamp,
        x: stampX,
        y: stampY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: accentHex,
        borderWidth: 2,
        shadowOffset: 8,
      });
    }
    // Constrain bottom-left attribution strictly left of the thumbnail stamp so text NEVER collides
    const attrMaxW = Math.max(220, stampX - pad - 28);
    const attrFit = fitTextBlockToBox({
      text: releaseTitle,
      maxWidthPx: attrMaxW,
      maxHeightPx: 92,
      baseFontSize: 34,
      minFontSize: 18,
      lineHeightRatio: 1.12,
      maxLines: 2,
      fontHint: displayFont,
    });
    const attrStartY = stampY + (attrFit.lines.length > 1 ? 46 : 64);
    drawBaselineLines(postPlateMvg, attrFit.lines, pad, attrStartY, displayFont, attrFit.fontSize, inkPrimary, 1.12);
    const artistLineY = attrStartY + (attrFit.lines.length - 1) * attrFit.lineHeight + 36;
    const artistLine = `${artistName}  ·  ${genre}`;
    postPlateMvg.push(
      `fill none stroke ${hairline} stroke-width 1.5 line ${pad},${stampY - 12} ${stampX - 24},${stampY - 12}`,
      `font ${monoFont} font-size ${fitCondensedFontSize(artistLine, attrMaxW, 15, 12, monoFont)} fill ${inkMuted} stroke none text ${pad},${artistLineY} '${artistLine}'`
    );
  } else if (key === "performance_session_storyboard") {
    // 20. 16MM LIVE SESSION REEL (Vertical sprocket rails + contrast live vocal frame + timecode + waveform! Also MP4!)
    motif = "split_monolith";
    seed = 201;
    const railInset = pad + 28;
    const frameW = rightEdge - 28 - railInset;
    const frameY = isLandscape ? pad + 114 : isTall ? 284 : 226;
    const frameH = isLandscape ? 300 : isTall ? 820 : isSquare ? 426 : 560;

    prePlateMvg.push(
      `fill #0B0C10 stroke ${hairline} stroke-width 1.5 rectangle ${pad - 12},${pad} ${rightEdge + 12},${h - pad}`,
      buildFilmSprocketRailsMvg(pad - 4, rightEdge + 4, pad + 24, h - pad - 24, "#1E2028", "rgba(255,255,255,0.22)")
    );

    const perfSrc = photoSrc || coverSrc;
    if (perfSrc) {
      pushPlate({
        id: "live_16mm",
        sourcePath: perfSrc,
        width: frameW,
        height: frameH,
        x: railInset,
        y: frameY,
        treatment: "monochrome_high_contrast",
        gravity: "Center",
        macroZoom: 1.18,
        borderHex: "#F8FAFC",
        borderWidth: 2,
      });
    } else {
      drawFallbackArtBox(railInset, frameY, frameW, frameH, artistName, prePlateMvg);
    }

    const eqBase = frameY + frameH + 34;
    postPlateMvg.push(
      `fill ${accentHex} stroke none circle ${railInset + 10},${pad + 34} ${railInset + 18},${pad + 34}`,
      `font ${monoFont} font-size 15 fill #F8FAFC stroke none text ${railInset + 28},${pad + 40} '16MM LIVE SESSION  //  TAKE 01'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, frameW, 56, 24, displayFont)} fill #FFFFFF stroke none text ${railInset},${pad + 104} '${releaseTitle}'`,
      `fill rgba(9,10,14,0.88) stroke rgba(255,255,255,0.28) stroke-width 1.5 rectangle ${railInset + 20},${frameY + 20} ${railInset + 300},${frameY + 60}`,
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${railInset + 36},${frameY + 46} 'STRIPPED VOCAL ROOM TAKE'`
    );
    if (eqBase + 90 < h - pad) {
      postPlateMvg.push(
        buildTimecodeRulerMvg(railInset, eqBase, frameW, "00:00 PICKUP -> 00:20 CHORUS", "LIVE SESSION", accentHex, "rgba(255,255,255,0.28)", "#94A3B8", "#CBD5E1", monoFont),
        buildSpectrumEqMvg(railInset, eqBase + 66, 22, Math.max(10, Math.floor((frameW - 21 * 8) / 22)), 8, Math.min(92, h - pad - eqBase - 76), accentHex, "rgba(255,255,255,0.24)", "#FFFFFF", 23)
      );
    }
  } else if (key === "storytelling_track_breakdown") {
    // 21. BEHIND THE MIX — CONSOLE & NOTES (Cover sleeve + analog DAW faders + producer/story notes)
    motif = "swiss_crossgrid";
    seed = 211;
    const artSize = isLandscape ? 270 : isSquare ? 334 : 400;
    const rowY = pad + 162;
    if (coverSrc) {
      pushPlate({
        id: "mix_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: pad,
        y: rowY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: accentHex,
        borderWidth: 2,
        shadowOffset: 8,
      });
    } else {
      drawFallbackArtBox(pad, rowY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const faderX = pad + artSize + 24;
    const faderW = rightEdge - faderX;
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} 'POST-RELEASE // BEHIND THE MIX'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 56, 28)} fill ${inkPrimary} stroke none text ${pad},${pad + 96} '${releaseTitle}'`,
      buildDawFadersMvg(faderX, rowY, faderW, artSize, cardSurface, hairline, dimBar, inkPrimary, inkMuted, accentHex, monoFont)
    );

    const notesY = rowY + artSize + 28;
    const notesH = Math.min(200, h - pad - notesY - 112);
    if (notesH >= 100) {
      const mixNote = songStory || `${genre} production ledger for ${releaseTitle} by ${artistName}.`;
      const mixFit = fitTextBlockToBox({
        text: mixNote,
        maxWidthPx: innerW - 52,
        maxHeightPx: notesH - 48,
        baseFontSize: 21,
        minFontSize: 14,
        lineHeightRatio: 1.26,
        maxLines: 4,
        fontHint: bodyFont,
      });
      postPlateMvg.push(
        `fill ${cardAlt} stroke ${hairline} stroke-width 1.5 roundrectangle ${pad},${notesY} ${rightEdge},${notesY + notesH} 6,6`,
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${pad + 22},${notesY + 32} 'STUDIO NOTES${producer ? `  ·  PROD. ${producer.toUpperCase()}` : ""}'`
      );
      drawBaselineLines(postPlateMvg, mixFit.lines, pad + 22, notesY + 68, bodyFont, mixFit.fontSize, inkPrimary, 1.26);
    }
    const eqY = h - pad - 98;
    if (eqY > notesY + notesH + 12) {
      postPlateMvg.push(
        buildSpectrumEqMvg(pad, eqY, 24, Math.max(10, Math.floor((innerW - 23 * 8) / 24)), 8, 52, accentHex, dimBar, inkPrimary, 25),
        buildTimecodeRulerMvg(pad, eqY + 54, innerW, "MASTER STEMS // MIX LEDGER", "STEREO MASTER", accentHex, hairline, inkMuted, inkMuted, monoFont)
      );
    }
  } else if (key === "listener_milestone_reaction") {
    // 22. ON ROTATION COMMUNITY DISPATCH (Diagonal split + circular medallion + honest prompt card — zero fake numbers!)
    motif = "diagonal_slash";
    seed = 221;
    prePlateMvg.push(
      `fill ${accentHex} stroke none polygon 0,${Math.round(h * 0.56)} ${w},${Math.round(h * 0.34)} ${w},${Math.round(h * 0.48)} 0,${Math.round(h * 0.70)}`
    );

    const artSize = isLandscape ? 310 : isTall ? 540 : isSquare ? 374 : 450;
    const artX = pad + 18;
    const artY = isLandscape ? 132 : isTall ? 300 : 216;
    if (coverSrc) {
      pushPlate({
        id: "rot_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: artX,
        y: artY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 2.5,
        shadowOffset: 10,
      });
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const medX = rightEdge - 94;
    const medY = artY + 86;
    const inW = estTextWidthPx("IN", 13, monoFont);
    const rotSize = 19;
    const rotW = estTextWidthPx("ROTATION", rotSize, displayFont);
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} 'COMMUNITY & DJ ROTATION SPOTLIGHT'`,
      `font ${displayFont} font-size ${fitCondensedFontSize("STILL IN ROTATION", innerW, 66, 30, displayFont)} fill ${inkPrimary} stroke none text ${pad},${pad + 104} 'STILL IN ROTATION'`,
      `fill ${cardSurface} stroke ${accentHex} stroke-width 3 circle ${medX},${medY} ${medX + 78},${medY}`,
      `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${Math.round(medX - inW / 2)},${medY - 12} 'IN'`,
      `font ${displayFont} font-size ${rotSize} fill ${inkPrimary} stroke none text ${Math.round(medX - rotW / 2)},${medY + 14} 'ROTATION'`
    );

    const cardY = artY + artSize + 36;
    const cardH = h - pad - cardY;
    if (cardH >= 120) {
      const rotTitleFit = fitTextBlockToBox({
        text: releaseTitle,
        maxWidthPx: innerW - 60,
        maxHeightPx: 88,
        baseFontSize: 44,
        minFontSize: 22,
        lineHeightRatio: 1.1,
        maxLines: 2,
        fontHint: displayFont,
      });
      postPlateMvg.push(
        buildTornCardMvg(pad, cardY, rightEdge, h - pad - 10, cardSurface, paperLip, 14)
      );
      drawBaselineLines(postPlateMvg, rotTitleFit.lines, pad + 28, cardY + 58, displayFont, rotTitleFit.fontSize, inkPrimary, 1.1);
      const rotSubY = cardY + 58 + (rotTitleFit.lines.length - 1) * rotTitleFit.lineHeight + 40;
      const rotSub = `${artistName}  ·  Tag your playlist or late-night drive`;
      postPlateMvg.push(
        `font ${bodyFont} font-size ${fitCondensedFontSize(rotSub, innerW - 60, 22, 15, bodyFont)} fill ${inkSecondary} stroke none text ${pad + 28},${rotSubY} '${rotSub}'`
      );
    }
  } else {
    // 23. MONTH-ONE RECAP & NEXT-CHAPTER ARCHIVAL COLLAGE (3 distinct cropped frames + torn recap footer)
    motif = "corner_brackets";
    seed = 231;
    const mainW = Math.round(innerW * 0.58);
    const mainH = isLandscape ? 300 : isTall ? 620 : isSquare ? 390 : 480;
    const sideW = innerW - mainW - 20;
    const sideH = Math.round((mainH - 18) / 2);
    const topRowY = pad + 162;

    if (coverSrc) {
      pushPlate({
        id: "recap_main",
        sourcePath: coverSrc,
        width: mainW,
        height: mainH,
        x: pad,
        y: topRowY,
        treatment: "full_color_grade",
        gravity: "Center",
        borderHex: "#FFFFFF",
        borderWidth: 2,
        shadowOffset: 8,
      });
      pushPlate({
        id: "recap_side_a",
        sourcePath: photoSrc || coverSrc,
        width: sideW,
        height: sideH,
        x: pad + mainW + 20,
        y: topRowY,
        treatment: "monochrome_high_contrast",
        gravity: "North",
        macroZoom: 1.45,
        borderHex: hairline,
        borderWidth: 1.5,
      });
      pushPlate({
        id: "recap_side_b",
        sourcePath: coverSrc,
        width: sideW,
        height: sideH,
        x: pad + mainW + 20,
        y: topRowY + sideH + 18,
        treatment: "duotone",
        gravity: "South",
        macroZoom: 1.48,
        accentHex,
        borderHex: accentHex,
        borderWidth: 1.5,
      });
      postPlateMvg.push(
        buildTranslucentTapeMvg(pad + 44, topRowY + 12, 94, 24, -28),
        buildChromeRivetMvg(pad + mainW + 20 + sideW - 16, topRowY + 16, 8)
      );
    } else {
      drawFallbackArtBox(pad, topRowY, innerW, mainH, releaseTitle, prePlateMvg);
    }

    const recapBandY = topRowY + mainH + 34;
    const recapFooterLine = `${artistName}  ·  ${releaseType}  ·  ${genre}`;
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} 'ARCHIVAL EDITION  //  CHAPTER ONE RECAP'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 56, 24, displayFont)} fill ${inkPrimary} stroke none text ${pad},${pad + 96} '${releaseTitle}'`,
      buildTornHorizontalBandMvg(recapBandY, h - pad + 8, w, paperLip, "rgba(0,0,0,0.58)", 16),
      `font ${displayFont} font-size ${fitCondensedFontSize("CHAPTER ONE COMPLETE", innerW - 40, 44, 26, displayFont)} fill #111318 stroke none text ${pad + 20},${recapBandY + 68} 'CHAPTER ONE COMPLETE'`,
      `font ${monoFont} font-size ${fitCondensedFontSize(recapFooterLine, innerW - 40, 15, 12, monoFont)} fill #4B5563 stroke none text ${pad + 20},${recapBandY + 106} '${recapFooterLine}'`,
      `fill none stroke rgba(17,19,24,0.16) stroke-width 1.5 line ${pad + 20},${recapBandY + 128} ${rightEdge - 20},${recapBandY + 128}`,
      `font ${monoFont} font-size 13 fill #4B5563 stroke none text ${pad + 20},${recapBandY + 160} 'THANK YOU FOR SITTING WITH THIS RECORD — NEXT CHAPTER TAKING SHAPE.'`,
      `fill ${accentHex} stroke none roundrectangle ${pad + 20},${h - pad - 82} ${rightEdge - 20},${h - pad - 24} 6,6`,
      `font ${displayFont} font-size ${fitCondensedFontSize(ctaText, innerW - 88, 22, 15, displayFont)} fill ${accentInk} stroke none text ${pad + 40},${h - pad - 46} '${ctaText}'`
    );
  }

  return {
    w,
    h,
    bgHex,
    primaryHex,
    accentHex,
    isLight,
    motif,
    seed,
    spot1,
    spot2,
    plates,
    prePlateMvg,
    afterPlateMvg,
    postPlateMvg,
  };
}

// ============================================================================
// SYNC + ASYNC PARITY RENDERER (SAME ART DIRECTION FOR VARIANTS & PACKAGES)
// ============================================================================

async function renderArtboardInternal(
  ctx: StageArtboardContext,
  asyncMode: boolean
): Promise<ArtboardRenderResult> {
  const plan = buildCampaignPosterPlan(ctx);
  // Primary serverless-compatible renderer: sharp + @resvg/resvg-js + bundled TTF fonts (zero ImageMagick).
  try {
    const rendered = await renderCampaignPlanWithSharp(plan);
    if (isPngBuffer(rendered)) {
      return {
        buffer: rendered,
        width: plan.w,
        height: plan.h,
        rendererUsed: "sharp_resvg",
      };
    }
  } catch (err: any) {
    console.warn("[StageArtboard] sharp/resvg render failed, attempting fallback:", err?.message || err);
  }

  const execConv = asyncMode ? runConvertAsync : (args: string[]) => Promise.resolve(runConvertSync(args));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-artboard-"));

  try {
    const bgPath = path.join(tmpDir, "bg.png");
    const bgArgs = buildAtmosphericBgArgs({
      w: plan.w,
      h: plan.h,
      bgHex: plan.bgHex,
      primaryHex: plan.primaryHex,
      accentHex: plan.accentHex,
      isLight: plan.isLight,
      motif: plan.motif,
      spot1XRatio: plan.spot1?.[0],
      spot1YRatio: plan.spot1?.[1],
      spot2XRatio: plan.spot2?.[0],
      spot2YRatio: plan.spot2?.[1],
      seed: plan.seed,
      destPath: bgPath,
    });

    const bgRes = await execConv(bgArgs);
    if (!bgRes.ok || !fs.existsSync(bgPath)) {
      return {
        buffer: buildMinimalArtworkPngFallback(plan.w, plan.h, plan.bgHex, plan.accentHex),
        width: plan.w,
        height: plan.h,
        rendererUsed: "node_png_fallback",
      };
    }

    const readyPlates: Array<{ spec: PlateBuildSpec; filePath: string }> = [];
    if (asyncMode) {
      const results = await Promise.all(
        plan.plates.map(async (spec) => {
          const dest = path.join(tmpDir, `plate_${spec.id}.png`);
          const res = await runConvertAsync(buildPlateConvertArgs(spec, dest));
          return res.ok && fs.existsSync(dest) ? { spec, filePath: dest } : null;
        })
      );
      for (const r of results) {
        if (r) readyPlates.push(r);
      }
    } else {
      for (const spec of plan.plates) {
        const dest = path.join(tmpDir, `plate_${spec.id}.png`);
        const res = runConvertSync(buildPlateConvertArgs(spec, dest));
        if (res.ok && fs.existsSync(dest)) {
          readyPlates.push({ spec, filePath: dest });
        }
      }
    }

    const compositeArgs: string[] = [bgPath];
    if (plan.prePlateMvg.length > 0) {
      compositeArgs.push("-draw", plan.prePlateMvg.join("\n"));
    }

    for (const { spec, filePath } of readyPlates) {
      if (spec.shadowOffset && !spec.circularMask && !spec.rotateDeg) {
        const so = spec.shadowOffset;
        compositeArgs.push(
          "-draw",
          `fill rgba(4,5,8,0.52) stroke none rectangle ${Math.round(spec.x + so)},${Math.round(spec.y + so)} ${Math.round(spec.x + spec.width + so)},${Math.round(spec.y + spec.height + so)}`
        );
      }
      compositeArgs.push(
        filePath,
        "-gravity",
        "NorthWest",
        "-geometry",
        `+${Math.round(spec.x)}+${Math.round(spec.y)}`,
        "-composite",
        "-geometry",
        "+0+0",
        "-gravity",
        "None"
      );
      if (spec.borderHex && spec.borderWidth && !spec.circularMask && !spec.rotateDeg) {
        compositeArgs.push(
          "-draw",
          `fill none stroke ${spec.borderHex} stroke-width ${spec.borderWidth} rectangle ${Math.round(spec.x)},${Math.round(spec.y)} ${Math.round(spec.x + spec.width)},${Math.round(spec.y + spec.height)}`
        );
      }
      const after = plan.afterPlateMvg[spec.id];
      if (after && after.length > 0) {
        compositeArgs.push("-draw", after.join("\n"));
      }
    }

    if (plan.postPlateMvg.length > 0) {
      compositeArgs.push("-gravity", "None", "-draw", plan.postPlateMvg.join("\n"));
    }

    compositeArgs.push("-strip", "-define", "png:compression-level=3", "PNG24:-");
    const finalRes = await execConv(compositeArgs);
    if (finalRes.ok && isPngBuffer(finalRes.stdout)) {
      return {
        buffer: finalRes.stdout,
        width: plan.w,
        height: plan.h,
        rendererUsed: "imagemagick_native",
      };
    }

    return {
      buffer: buildMinimalArtworkPngFallback(plan.w, plan.h, plan.bgHex, plan.accentHex),
      width: plan.w,
      height: plan.h,
      rendererUsed: "node_png_fallback",
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore cleanup */
    }
  }
}

export function renderCampaignArtboardSync(ctx: StageArtboardContext): ArtboardRenderResult {
  // Execute synchronously via spawnSync using identical campaign plan
  const plan = buildCampaignPosterPlan(ctx);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-artboard-sync-"));

  try {
    const bgPath = path.join(tmpDir, "bg.png");
    const bgRes = runConvertSync(
      buildAtmosphericBgArgs({
        w: plan.w,
        h: plan.h,
        bgHex: plan.bgHex,
        primaryHex: plan.primaryHex,
        accentHex: plan.accentHex,
        isLight: plan.isLight,
        motif: plan.motif,
        spot1XRatio: plan.spot1?.[0],
        spot1YRatio: plan.spot1?.[1],
        spot2XRatio: plan.spot2?.[0],
        spot2YRatio: plan.spot2?.[1],
        seed: plan.seed,
        destPath: bgPath,
      })
    );
    if (!bgRes.ok || !fs.existsSync(bgPath)) {
      return {
        buffer: buildMinimalArtworkPngFallback(plan.w, plan.h, plan.bgHex, plan.accentHex),
        width: plan.w,
        height: plan.h,
        rendererUsed: "node_png_fallback",
      };
    }

    const readyPlates: Array<{ spec: PlateBuildSpec; filePath: string }> = [];
    for (const spec of plan.plates) {
      const dest = path.join(tmpDir, `plate_${spec.id}.png`);
      const res = runConvertSync(buildPlateConvertArgs(spec, dest));
      if (res.ok && fs.existsSync(dest)) {
        readyPlates.push({ spec, filePath: dest });
      }
    }

    const compositeArgs: string[] = [bgPath];
    if (plan.prePlateMvg.length > 0) {
      compositeArgs.push("-draw", plan.prePlateMvg.join("\n"));
    }
    for (const { spec, filePath } of readyPlates) {
      if (spec.shadowOffset && !spec.circularMask && !spec.rotateDeg) {
        const so = spec.shadowOffset;
        compositeArgs.push(
          "-draw",
          `fill rgba(4,5,8,0.52) stroke none rectangle ${Math.round(spec.x + so)},${Math.round(spec.y + so)} ${Math.round(spec.x + spec.width + so)},${Math.round(spec.y + spec.height + so)}`
        );
      }
      compositeArgs.push(
        filePath,
        "-gravity",
        "NorthWest",
        "-geometry",
        `+${Math.round(spec.x)}+${Math.round(spec.y)}`,
        "-composite",
        "-geometry",
        "+0+0",
        "-gravity",
        "None"
      );
      if (spec.borderHex && spec.borderWidth && !spec.circularMask && !spec.rotateDeg) {
        compositeArgs.push(
          "-draw",
          `fill none stroke ${spec.borderHex} stroke-width ${spec.borderWidth} rectangle ${Math.round(spec.x)},${Math.round(spec.y)} ${Math.round(spec.x + spec.width)},${Math.round(spec.y + spec.height)}`
        );
      }
      const after = plan.afterPlateMvg[spec.id];
      if (after && after.length > 0) {
        compositeArgs.push("-draw", after.join("\n"));
      }
    }
    if (plan.postPlateMvg.length > 0) {
      compositeArgs.push("-gravity", "None", "-draw", plan.postPlateMvg.join("\n"));
    }
    compositeArgs.push("-strip", "-define", "png:compression-level=3", "PNG24:-");

    const finalRes = runConvertSync(compositeArgs);
    if (finalRes.ok && isPngBuffer(finalRes.stdout)) {
      return {
        buffer: finalRes.stdout,
        width: plan.w,
        height: plan.h,
        rendererUsed: "imagemagick_native",
      };
    }

    return {
      buffer: buildMinimalArtworkPngFallback(plan.w, plan.h, plan.bgHex, plan.accentHex),
      width: plan.w,
      height: plan.h,
      rendererUsed: "node_png_fallback",
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore cleanup */
    }
  }
}

export function renderCampaignArtboardAsync(ctx: StageArtboardContext): Promise<ArtboardRenderResult> {
  return renderArtboardInternal(ctx, true);
}

/**
 * Generates an editorial contact sheet grid PNG across all campaign deliverables
 * for visual inspection and internal art-direction QA.
 */
export async function renderCampaignVisualQaSheetPngAsync(params: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; pngBuffer: Buffer }>;
  cols?: number;
}): Promise<Buffer> {
  const cols = Math.max(2, Math.min(6, params.cols || 5));
  const cellW = 360;
  const cellH = 420;
  const gap = 24;
  const headerH = 120;
  const pad = 32;
  const rows = Math.max(1, Math.ceil(params.items.length / cols));
  const sheetW = pad * 2 + cols * cellW + (cols - 1) * gap;
  const sheetH = headerH + pad + rows * cellH + (rows - 1) * gap + pad;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-qa-sheet-"));
  try {
    const args: string[] = [
      "-size",
      `${sheetW}x${sheetH}`,
      "xc:#0D0E14",
      "-fill",
      "#F8FAFC",
      "-font",
      "Liberation-Sans-Narrow-Bold",
      "-pointsize",
      "44",
      "-annotate",
      `+${pad}+64`,
      mvgText(params.title),
      "-fill",
      "#94A3B8",
      "-font",
      "JetBrains-Mono-Bold",
      "-pointsize",
      "18",
      "-annotate",
      `+${pad}+98`,
      mvgText(params.subtitle),
    ];

    for (let i = 0; i < params.items.length; i++) {
      const item = params.items[i];
      const itemPath = path.join(tmpDir, `tile_${i}.png`);
      fs.writeFileSync(itemPath, item.pngBuffer);
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cellW + gap);
      const y = headerH + pad + row * (cellH + gap);

      args.push(
        "-fill",
        "#161822",
        "-stroke",
        "rgba(255,255,255,0.14)",
        "-strokewidth",
        "1",
        "-draw",
        `rectangle ${x},${y} ${x + cellW},${y + cellH}`,
        "(",
        itemPath,
        "-resize",
        `${cellW - 20}x${cellH - 64}`,
        "-background",
        "#111218",
        "-gravity",
        "Center",
        "-extent",
        `${cellW - 20}x${cellH - 64}`,
        ")",
        "-gravity",
        "NorthWest",
        "-geometry",
        `+${x + 10}+${y + 10}`,
        "-composite",
        "-geometry",
        "+0+0",
        "-fill",
        "#E2E8F0",
        "-stroke",
        "none",
        "-font",
        "JetBrains-Mono-Bold",
        "-pointsize",
        "14",
        "-annotate",
        `+${x + 12}+${y + cellH - 22}`,
        mvgText(item.label.slice(0, 36))
      );
    }

    args.push("-strip", "PNG32:-");
    const res = await runConvertAsync(args);
    if (res.ok && isPngBuffer(res.stdout)) return res.stdout;
    return buildMinimalArtworkPngFallback(sheetW, sheetH, "#0D0E14", "#FF1E1E");
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}
