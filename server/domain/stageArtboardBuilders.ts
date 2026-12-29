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
  hasUsableFile,
  hexToRgba,
  isHexLight,
  mvgText,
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
  const themeMode = ctx.themeMode || "dna";
  const isLight =
    themeMode === "obsidian"
      ? false
      : themeMode === "ivory"
      ? true
      : pal.isLight || (sig?.themeMode === "light" && isHexLight(pal.canvas));

  const bgHex =
    themeMode === "obsidian"
      ? "#08080B"
      : themeMode === "ivory"
      ? "#F5F0E6"
      : normalizeHex(sig?.bgHex && !isLight ? sig.bgHex : pal.canvas, isLight ? "#F5F0E6" : "#0B0C10");
  const primaryHex = normalizeHex(sig?.primaryHex || pal.accent, "#FF1E1E");
  const accentHex = normalizeHex(pal.accent, primaryHex);
  const secondaryHex = normalizeHex(ctx.secondaryColor || sig?.secondaryHex, isLight ? "#1E293B" : "#E2E8F0");
  const accentInk = contrastInkOnHex(accentHex);

  const inkPrimary = isLight ? "#111318" : "#F8FAFC";
  const inkSecondary = isLight ? "#374151" : "#CBD5E1";
  const inkMuted = isLight ? "#6B7280" : "#94A3B8";
  const cardSurface = isLight ? "#FFFFFF" : shiftHex(bgHex, 10);
  const cardAlt = isLight ? "#EDE7DB" : shiftHex(bgHex, 16);
  const paperLip = isLight ? "#E2D9C8" : "#ECE6DA";
  const hairline = isLight ? "rgba(17,19,24,0.18)" : "rgba(255,255,255,0.16)";
  const echoStroke = isLight ? "rgba(17,19,24,0.32)" : "rgba(255,255,255,0.34)";
  const halftoneInk = isLight ? "rgba(17,19,24,0.16)" : "rgba(255,255,255,0.16)";
  const dimBar = isLight ? "rgba(17,19,24,0.22)" : "rgba(255,255,255,0.24)";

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
  const realLyrics = mvgText(ctx.lyrics || "");
  const producer = mvgText(ctx.producer || "");

  const hasCover = hasUsableFile(ctx.coverPath);
  const hasPhoto = hasUsableFile(ctx.artistPhotoPath);
  const coverSrc = hasCover ? ctx.coverPath! : hasPhoto ? ctx.artistPhotoPath! : null;
  const photoSrc = hasPhoto ? ctx.artistPhotoPath! : hasCover ? ctx.coverPath! : null;

  const plates: PlateBuildSpec[] = [];
  const prePlateMvg: string[] = [];
  const afterPlateMvg: Record<string, string[]> = {};
  const postPlateMvg: string[] = [];

  const key = resolveCanonicalArtKey(ctx.deliverableKey, ctx.versionNumber);
  const pad = Math.round(Math.min(w, h) * 0.048);
  const innerW = w - pad * 2;
  const rightEdge = w - pad;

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
    target.push(
      `fill ${cardAlt} stroke ${accentHex} stroke-width 2 rectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + bw)},${Math.round(y + bh)}`,
      buildSilhouettePortraitMvg(Math.round(x + bw / 2), Math.round(y + bh * 0.48), Math.min(bw, bh) / 560, cardAlt, accentHex, secondaryHex),
      `font ${displayFont} font-size ${fitCondensedFontSize(label, bw - 48, 36, 20)} fill ${inkPrimary} stroke none text ${Math.round(x + 24)},${Math.round(y + bh - 26)} '${label.slice(0, 22)}'`
    );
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
      `push graphic-context`,
      `translate ${pad + Math.round(spineW * 0.72)},${h - pad - 34} rotate -90`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, h - pad * 4.2, 102, 38)} fill ${accentInk} stroke none text 0,0 '${releaseTitle}'`,
      `pop graphic-context`,
      `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${contentX},${pad + 22} '01 // MASTER VISUAL WORLD & PALETTE SPEC'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(artistName, contentW, 56, 30)} fill ${inkPrimary} stroke none text ${contentX},${pad + 80} '${artistName}'`,
      `font ${monoFont} font-size 16 fill ${inkMuted} stroke none text ${contentX},${pad + 112} '${releaseType}  ·  ${genre}  ·  ${releaseDate}'`
    );

    const artTop = pad + 140;
    const artSize = isLandscape
      ? Math.round(h * 0.48)
      : isTall
      ? Math.min(contentW, 580)
      : Math.min(contentW, isSquare ? 430 : 510);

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
        postPlateMvg.push(
          buildTornCardMvg(contentX, macroTop, rightEdge, macroTop + macroH, cardSurface, paperLip, 4),
          `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${contentX + 24},${macroTop + 40} 'SONIC PALETTE DIRECTION'`,
          `font ${bodyFont} font-size 22 fill ${inkPrimary} stroke none text ${contentX + 24},${macroTop + 80} '${(songStory || subline).slice(0, 56)}'`
        );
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

    const titleY = pad + 150;
    const tLines = wrapWords(releaseTitle, isLandscape ? 32 : 20, 2);
    const tSize = fitCondensedFontSize(tLines[0] || releaseTitle, innerW - 60, isTall ? 78 : 66, 34);
    drawBaselineLines(prePlateMvg, tLines, pad + 32, titleY, displayFont, tSize, sheetInk, 1.08);
    const afterTitleY = titleY + (tLines.length - 1) * Math.round(tSize * 1.08) + 34;
    prePlateMvg.push(
      `font ${monoFont} font-size 17 fill ${accentHex} stroke none text ${pad + 32},${afterTitleY} '${artistName}  ·  ${releaseType}  ·  ${releaseDate}'`,
      `fill none stroke rgba(17,19,24,0.18) stroke-width 1.5 line ${pad + 32},${afterTitleY + 20} ${rightEdge - 32},${afterTitleY + 20}`
    );

    const bodyTop = afterTitleY + 42;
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

    const noteTop = bodyTop + photoH + 34;
    const noteBot = h - pad - 44;
    if (noteBot - noteTop >= 110) {
      const bioCopy = songStory || subline || `Official press sheet for ${releaseTitle} by ${artistName}.`;
      const bioLines = wrapWords(bioCopy, Math.floor((innerW - 88) / 11), isTall ? 6 : 4);
      postPlateMvg.push(
        `fill #FAF7F0 stroke rgba(17,19,24,0.16) stroke-width 1.5 rectangle ${pad + 32},${noteTop} ${rightEdge - 32},${noteBot}`,
        `fill ${accentHex} stroke none rectangle ${pad + 32},${noteTop} ${pad + 42},${noteBot}`,
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${pad + 60},${noteTop + 30} 'PRESS BRIEF & RECORD STORY'`
      );
      drawBaselineLines(postPlateMvg, bioLines, pad + 60, noteTop + 68, bodyFont, 22, sheetInk, 1.32);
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
    const headBaseY = isLandscape ? pad + 110 : isTall ? pad + 140 : pad + 118;
    postPlateMvg.push(
      `fill ${accentHex} stroke none rectangle ${pad + 28},${pad + 28} ${pad + 296},${pad + 68}`,
      `font ${monoFont} font-size 15 fill ${accentInk} stroke none text ${pad + 44},${pad + 54} 'VIP PRE-SAVE PASS'`,
      `font ${displayFont} font-size ${isSquare ? 96 : 116} fill none stroke ${isLight ? inkPrimary : secondaryHex} stroke-width 2.5 text ${pad + 28},${headBaseY + 72} 'PRE-SAVE'`,
      `font ${displayFont} font-size ${isSquare ? 104 : 124} fill ${accentHex} stroke none text ${pad + 28},${headBaseY + (isSquare ? 168 : 184)} 'NOW'`
    );

    const metaTop = isLandscape ? headBaseY + 260 : artY + artSize + (isTall ? 92 : 34);
    const titleSz = fitCondensedFontSize(releaseTitle, leftTextW, isSquare ? 52 : 62, 30);
    postPlateMvg.push(
      `font ${displayFont} font-size ${titleSz} fill ${inkPrimary} stroke none text ${pad + 28},${metaTop + titleSz} '${releaseTitle}'`,
      `font ${monoFont} font-size 19 fill ${inkSecondary} stroke none text ${pad + 28},${metaTop + titleSz + 36} '${artistName}  //  DROPS ${releaseDateDisplay}'`
    );

    const passTop = h - pad - (isTall ? 210 : 144);
    if (passTop > metaTop + titleSz + 52) {
      postPlateMvg.push(
        `fill ${accentHex} stroke none roundrectangle ${pad + 28},${passTop} ${rightEdge - 28},${passTop + 82} 8,8`,
        `font ${displayFont} font-size ${fitCondensedFontSize(ctaText, innerW - 220, 30, 19)} fill ${accentInk} stroke none text ${pad + 52},${passTop + 51} '${ctaText}'`,
        `font ${monoFont} font-size 15 fill ${accentInk} stroke none text ${rightEdge - 188},${passTop + 47} 'SMART LINK ->'`,
        `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text ${pad + 28},${passTop + 112} 'SPOTIFY  ·  APPLE MUSIC  ·  TIDAL  ·  BOOMPLAY  ·  AUDIOMACK'`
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

    const headSz = fitCondensedFontSize(`01 // SONIC ROOTS`, innerW, 56, 28);
    const bandTopS1 = h - pad - (isTall ? 240 : 196);
    const storyLinesS1 = wrapWords(songStory || subline, Math.floor((innerW - 48) / 11.5), 2);
    postPlateMvg.push(
      `fill ${accentHex} stroke none rectangle ${pad},${pad} ${pad + 164},${pad + 42}`,
      `font ${monoFont} font-size 16 fill ${accentInk} stroke none text ${pad + 18},${pad + 27} 'SLIDE 01 / 03'`,
      `font ${displayFont} font-size ${headSz} fill #F8FAFC stroke none text ${pad},${pad + 114} 'SONIC ROOTS & INSPIRATION'`,
      buildTornHorizontalBandMvg(bandTopS1, h - pad + 10, w, paperLip, "rgba(0,0,0,0.6)", 6),
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 48, 52, 26)} fill #111318 stroke none text ${pad + 16},${bandTopS1 + 84} '${releaseTitle}'`
    );
    drawBaselineLines(postPlateMvg, storyLinesS1, pad + 16, bandTopS1 + 124, bodyFont, 22, "#374151", 1.28);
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
      postPlateMvg.push(
        buildDawFadersMvg(pad, dawTop, Math.round(innerW * 0.48), dawH, cardSurface, hairline, dimBar, inkPrimary, inkMuted, accentHex, monoFont),
        `fill ${cardAlt} stroke ${hairline} stroke-width 1.5 roundrectangle ${pad + Math.round(innerW * 0.52)},${dawTop} ${rightEdge},${dawTop + dawH} 6,6`,
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${pad + Math.round(innerW * 0.52) + 22},${dawTop + 34} 'MIX ARCHITECTURE'`,
        `font ${displayFont} font-size 28 fill ${inkPrimary} stroke none text ${pad + Math.round(innerW * 0.52) + 22},${dawTop + 72} '${genre}'`
      );
      const storyLines = wrapWords(songStory || subline, 26, 4);
      drawBaselineLines(postPlateMvg, storyLines, pad + Math.round(innerW * 0.52) + 22, dawTop + 114, bodyFont, 19, inkSecondary, 1.3);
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
      prePlateMvg.push(
        `fill ${cardSurface} stroke ${accentHex} stroke-width 3 circle ${pcx},${pcy} ${pcx + Math.round(portalD / 2)},${pcy}`,
        `font ${displayFont} font-size 44 fill ${inkPrimary} stroke none text ${pcx - 140},${pcy + 14} '${releaseTitle.slice(0, 14)}'`
      );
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
      `translate ${pad + Math.round(spineW * 0.74)},${bandTopPreview - 26} rotate -90`,
      `font ${displayFont} font-size ${fitCondensedFontSize(artistName, spineAvailH, 92, 36)} fill ${accentInk} stroke none text 0,0 '${artistName}'`,
      `pop graphic-context`,
      `font ${displayFont} font-size ${isSquare ? 130 : 164} fill none stroke ${echoStroke} stroke-width 2.5 text ${bodyX},${pad + 148} '${releaseDateDisplay.slice(0, 10)}'`,
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${bodyX},${pad + 24} 'OFFICIAL DROP ANNOUNCEMENT'`
    );

    const plateY = pad + (isTall ? 210 : 164);
    const plateW = bodyW - 24;
    const plateH = isLandscape ? 260 : isTall ? 660 : isSquare ? 410 : 510;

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

    const titleY = plateY + plateH + (isTall ? 92 : 70);
    const tSz = fitCondensedFontSize(releaseTitle, bodyW, isSquare ? 68 : 82, 34);
    const bandTop = h - pad - (isTall ? 270 : isSquare ? 196 : 224);

    postPlateMvg.push(
      `font ${displayFont} font-size ${tSz} fill ${inkPrimary} stroke none text ${bodyX},${Math.min(bandTop - 44, titleY)} '${releaseTitle}'`,
      buildTornHorizontalBandMvg(bandTop, h - pad + 8, w, paperLip, "rgba(0,0,0,0.62)", 3),
      buildChromeRivetMvg(pad + 20, bandTop + 34, 9),
      buildChromeRivetMvg(rightEdge - 20, bandTop + 34, 9),
      `font ${monoFont} font-size 16 fill #4B5563 stroke none text ${bodyX + 8},${bandTop + 54} 'GLOBAL STREAMING RELEASE  ·  ${genre}'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseDateDisplay, bodyW - 24, 58, 32)} fill #111318 stroke none text ${bodyX + 8},${bandTop + 114} '${releaseDateDisplay}'`,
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
      ["DROP DATE", releaseDateDisplay],
      ["PITCH WINDOW", "7+ DAYS PRE-DROP"],
    ];
    specs.forEach(([lbl, val], idx) => {
      const cy = rowStart + idx * 82;
      postPlateMvg.push(
        buildSpecimenChipMvg(
          rightColX,
          cy,
          rightColW,
          70,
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
    const radarR = isLandscape ? 78 : isSquare ? 88 : 140;
    const radarCx = isTall ? Math.round(w / 2) : rightColX + Math.round(rightColW / 2);
    const radarCy = isTall ? h - pad - 240 : Math.min(h - pad - radarR - 24, rowStart + 340 + radarR);
    if (radarCy + radarR <= h - pad + 10) {
      postPlateMvg.push(
        `fill none stroke ${hairline} stroke-width 1.5 circle ${radarCx},${radarCy} ${radarCx + radarR},${radarCy}`,
        `fill none stroke ${accentHex} stroke-width 1.5 stroke-dasharray 6 6 circle ${radarCx},${radarCy} ${radarCx + Math.round(radarR * 0.65)},${radarCy}`,
        `fill ${hexToRgba(accentHex, 0.22)} stroke ${accentHex} stroke-width 2 circle ${radarCx},${radarCy} ${radarCx + Math.round(radarR * 0.32)},${radarCy}`,
        `fill ${accentHex} stroke none circle ${radarCx},${radarCy} ${radarCx + 7},${radarCy}`,
        `font ${monoFont} font-size 12 fill ${inkMuted} stroke none text ${radarCx - 72},${radarCy + radarR + 22} 'CURATOR SONIC TARGETING'`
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
    // 10. PRE-RELEASE: MONUMENTAL MINIMALIST NUMERAL (Swiss negative-space + giant ghosted T-2 + crisp corner-framed center art)
    motif = "corner_brackets";
    seed = 101;
    spot1 = [0.5, 0.28];

    const numSize = isLandscape ? 180 : isTall ? 280 : isSquare ? 196 : 230;
    const rightColOffset = Math.round(numSize * 1.32);
    prePlateMvg.push(
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${pad},${pad + 26} 'T-2  //  48-HOUR LAUNCH COUNTDOWN'`,
      `font ${displayFont} font-size ${numSize} fill none stroke ${echoStroke} stroke-width 3 text ${pad + 14},${pad + Math.round(numSize * 0.90)} '02'`,
      `font ${displayFont} font-size ${numSize} fill ${inkPrimary} stroke none text ${pad},${pad + Math.round(numSize * 0.85)} '02'`,
      `font ${displayFont} font-size ${isSquare ? 52 : 64} fill ${accentHex} stroke none text ${pad + rightColOffset},${pad + Math.round(numSize * 0.62)} 'DAYS'`,
      `font ${monoFont} font-size 18 fill ${inkMuted} stroke none text ${pad + rightColOffset},${pad + Math.round(numSize * 0.78)} 'UNTIL ${releaseDateDisplay}'`
    );

    const artSize = isLandscape ? 320 : isTall ? 600 : isSquare ? 390 : 480;
    const artX = isLandscape ? rightEdge - artSize - 32 : Math.round((w - artSize) / 2);
    const artY = isLandscape ? Math.round((h - artSize) / 2) : isTall ? 560 : isSquare ? 330 : 420;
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
        borderWidth: 2,
        shadowOffset: 10,
      });
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const footBase = h - pad - 16;
    postPlateMvg.push(
      `fill none stroke ${hairline} stroke-width 1.5 line ${pad},${footBase - 114} ${rightEdge},${footBase - 114}`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, isLandscape ? artX - pad - 30 : innerW, 56, 28)} fill ${inkPrimary} stroke none text ${pad},${footBase - 54} '${releaseTitle}'`,
      `font ${monoFont} font-size 18 fill ${accentHex} stroke none text ${pad},${footBase - 16} '${artistName}  ·  ${ctaText}'`
    );
  } else if (key === "pre_save_24h_reminder") {
    // 11. PRE-RELEASE: MIDNIGHT POLYWRAP DROP (Nocturnal chain + angled cover + giant TONIGHT echo + torn drop ribbon)
    motif = "diagonal_slash";
    seed = 113;
    spot1 = [0.22, 0.78];

    prePlateMvg.push(
      `font ${displayFont} font-size ${isSquare ? 150 : 186} fill none stroke ${echoStroke} stroke-width 2.5 text ${pad},${pad + 186} 'TONIGHT'`,
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${pad},${pad + 26} '24 HOURS REMAINING  //  00:00 LOCAL DROP'`
    );

    const artSize = isLandscape ? 340 : isTall ? 590 : isSquare ? 400 : 480;
    const artX = isLandscape ? rightEdge - artSize - 30 : Math.round(w * 0.16);
    const artY = isLandscape ? pad + 70 : isTall ? 380 : isSquare ? 225 : 270;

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
        borderWidth: 2,
        shadowOffset: 12,
      });
      postPlateMvg.push(
        buildPolywrapSheenMvg(artX, artY, artSize, artSize),
        buildChromeChainMvg(pad, artY - 12, rightEdge, artY + 34, 14, 18, 9, 28)
      );
    } else {
      drawFallbackArtBox(artX, artY, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const bandY = h - pad - (isTall ? 268 : 216);
    postPlateMvg.push(
      buildTornHorizontalBandMvg(bandY, h - pad + 10, w, accentHex, "rgba(0,0,0,0.68)", 8),
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 48, 60, 30)} fill ${accentInk} stroke none text ${pad + 16},${bandY + 76} '${releaseTitle}'`,
      `font ${monoFont} font-size 17 fill ${accentInk} stroke none text ${pad + 16},${bandY + 114} '${artistName}  //  ${ctaText}'`,
      buildSpectrumEqMvg(pad + 16, h - pad - 54, 24, Math.max(10, Math.floor((innerW - 32 - 23 * 8) / 24)), 8, 36, accentInk, hexToRgba(accentInk, 0.3), accentInk, 12)
    );

  // ============================================================================
  // B. RELEASE DAY — THE DROP (6 DELIVERABLES)
  // ============================================================================
  } else if (key === "out_now_hero_poster") {
    // 12. FLAGSHIP GATEFOLD + 3D SPECULAR VINYL + FOIL SEAL (Also MP4!)
    motif = "concentric_rings";
    seed = 121;
    spot1 = [0.68, 0.44];

    const artSize = isLandscape ? 370 : isTall ? 520 : isSquare ? 340 : 426;
    const artX = pad + 14;
    const artY = isLandscape ? Math.round((h - artSize) / 2) : isTall ? 430 : isSquare ? 316 : 362;
    const discR = Math.round(artSize * 0.46);
    const discCx = artX + artSize + Math.round(artSize * 0.14);
    const discCy = artY + Math.round(artSize / 2);

    prePlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 22} 'OFFICIAL DROP DAY  //  AVAILABLE WORLDWIDE'`,
      `font ${displayFont} font-size ${isTall ? 148 : isSquare ? 102 : 124} fill none stroke ${echoStroke} stroke-width 2.5 text ${pad},${pad + 124} 'OUT NOW'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, isSquare ? 56 : 70, 32)} fill ${inkPrimary} stroke none text ${pad},${pad + 194} '${releaseTitle}'`,
      `font ${monoFont} font-size 18 fill ${inkSecondary} stroke none text ${pad},${pad + 230} '${artistName}  ·  ${genre}${releaseDate ? `  ·  ${releaseDate}` : ""}'`,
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

    // Foil circular release seal anchored inside upper-right corner of sleeve (cleanly below genre subline)
    const sealX = artX + artSize - 10;
    const sealY = artY + 58;
    postPlateMvg.push(
      `fill ${accentHex} stroke #FFFFFF stroke-width 3 circle ${sealX},${sealY} ${sealX + 48},${sealY}`,
      `font ${monoFont} font-size 13 fill ${accentInk} stroke none text ${sealX - 13},${sealY - 6} 'OUT'`,
      `font ${displayFont} font-size 22 fill ${accentInk} stroke none text ${sealX - 24},${sealY + 19} 'NOW'`
    );

    const ctaY = h - pad - (isTall ? 210 : 148);
    postPlateMvg.push(
      `fill ${accentHex} stroke none roundrectangle ${pad},${ctaY} ${rightEdge},${ctaY + 76} 8,8`,
      `font ${displayFont} font-size ${fitCondensedFontSize(ctaText, innerW - 260, 28, 17)} fill ${accentInk} stroke none text ${pad + 26},${ctaY + 48} '${ctaText}'`,
      `font ${monoFont} font-size 15 fill ${accentInk} stroke none text ${rightEdge - 148},${ctaY + 44} 'LINK IN BIO ->'`,
      buildSpectrumEqMvg(pad, ctaY + 92, 24, Math.max(10, Math.floor((innerW - 23 * 8) / 24)), 8, h - pad - (ctaY + 94), accentHex, dimBar, inkPrimary, 15)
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
      postPlateMvg.push(
        `fill rgba(255,255,255,0.06) stroke rgba(255,255,255,0.22) stroke-width 1.5 roundrectangle ${pad},${pad} ${safeR},${h - pad} 8,8`,
        `fill none stroke rgba(255,255,255,0.38) stroke-width 2 stroke-dasharray 8 8 circle ${avatarCx},${avatarCy} ${avatarCx + 96},${avatarCy}`,
        `font ${monoFont} font-size 12 fill rgba(255,255,255,0.72) stroke none text ${avatarCx - 86},${avatarCy + 5} 'DSP AVATAR CLEARANCE'`,
        buildPolywrapSheenMvg(artX, artY, artSize, artSize),
        `fill ${accentHex} stroke none rectangle ${textX},${pad + 44} ${textX + 216},${pad + 80}`,
        `font ${monoFont} font-size 14 fill ${accentInk} stroke none text ${textX + 16},${pad + 68} 'NEW ERA STOREFRONT'`,
        ...bTitleLines.map((ln, idx) => `font ${displayFont} font-size ${bTitleSz} fill #FFFFFF stroke none text ${textX},${pad + 170 + idx * Math.round(bTitleSz * 1.12)} '${ln}'`),
        `font ${displayFont} font-size ${fitCondensedFontSize(artistName, textMaxW, 38, 22)} fill #E2E8F0 stroke none text ${textX},${bTitleEnd + 54} '${artistName}'`,
        `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${textX},${bTitleEnd + 92} '${genre}${releaseDate ? `  ·  ${releaseDate}` : ""}'`,
        buildSpectrumEqMvg(textX, h - pad - 92, 16, 14, 8, 66, accentHex, "rgba(255,255,255,0.28)", "#FFFFFF", 17)
      );
    } else {
      const artSize = isTall ? 560 : 420;
      const artX = Math.round((w - artSize) / 2);
      const artY = isTall ? 280 : 170;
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
      }
      postPlateMvg.push(
        `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 28} 'DSP PROFILE BANNER & 8S CANVAS'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 62, 30)} fill #FFFFFF stroke none text ${pad},${artY + artSize + 86} '${releaseTitle}'`,
        `font ${monoFont} font-size 18 fill #CBD5E1 stroke none text ${pad},${artY + artSize + 126} '${artistName}  ·  STREAMING NOW'`,
        buildSpectrumEqMvg(pad, h - pad - 90, 22, Math.max(10, Math.floor((innerW - 21 * 8) / 22)), 8, 68, accentHex, "rgba(255,255,255,0.25)", "#FFFFFF", 17)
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
      const artSize = 420;
      const artX = Math.round((w - artSize) / 2);
      const artY = 180;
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
        });
      }
      postPlateMvg.push(
        `fill ${accentHex} stroke none roundrectangle ${pad},${pad} ${pad + 260},${pad + 42} 6,6`,
        `font ${monoFont} font-size 15 fill ${accentInk} stroke none text ${pad + 18},${pad + 28} 'OFFICIAL VISUALIZER'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 64, 30)} fill ${inkPrimary} stroke none text ${pad},${artY + artSize + 84} '${releaseTitle}'`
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
    const sleeveS = isLandscape ? Math.round(h * 0.64) : isTall ? Math.round(w * 0.72) : Math.round(w * 0.56);
    const sx = Math.round((w - sleeveS) / 2);
    const sy = Math.round((h - sleeveS) * (isTall ? 0.36 : 0.34));
    const cx = Math.round(w / 2);
    const cy = Math.round(sy + sleeveS / 2);

    prePlateMvg.push(
      `fill none stroke ${accentHex} stroke-width 2.5 stroke-dasharray 10 10 circle ${cx},${cy} ${cx + Math.round(sleeveS * 0.64)},${cy}`,
      `fill none stroke rgba(255,255,255,0.22) stroke-width 1.5 circle ${cx},${cy} ${cx + Math.round(sleeveS * 0.72)},${cy}`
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

    const hudY = isTall ? h - Math.round(h * 0.22) : Math.max(sy + sleeveS + 78, h - pad - 56);
    postPlateMvg.push(
      buildChromeStarMvg(sx - 22, sy + 28, 22, "#F8FAFC"),
      buildChromeStarMvg(sx + sleeveS + 22, sy + sleeveS - 28, 22, accentHex),
      `font ${monoFont} font-size 14 fill #F1EEE7 stroke none text ${pad},${pad + 26} 'SPOTIFY CANVAS  ·  8S SEAMLESS MOTION LOOP'`,
      `fill none stroke rgba(241,238,231,0.22) stroke-width 1.5 stroke-dasharray 6 8 line ${pad},${hudY} ${rightEdge},${hudY}`,
      `font ${monoFont} font-size 12 fill rgba(241,238,231,0.54) stroke none text ${pad},${hudY + 24} 'SPOTIFY PLAYER HUD SAFE CLEARANCE (ZERO OVERLAYS)'`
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

    const msgY = pY + pH + (isTall ? 98 : 68);
    const gratitudeBody = songStory
      ? `${releaseTitle} - ${songStory}`
      : `Grateful to everyone listening, saving, and sharing ${releaseTitle}.`;
    const msgLines = wrapWords(gratitudeBody, Math.floor((innerW - 80) / 11.5), 3);
    postPlateMvg.push(
      `font ${displayFont} font-size ${isSquare ? 52 : 62} fill ${inkDark} stroke none text ${pad + 36},${msgY} 'THANK YOU FOR LISTENING'`,
      ...msgLines.map((ln, idx) => `font ${bodyFont} font-size 22 fill #4B5563 stroke none text ${pad + 36},${msgY + 44 + idx * 32} '${ln}'`),
      `fill none stroke rgba(17,19,24,0.18) stroke-width 1 line ${pad + 36},${h - pad - 88} ${rightEdge - 36},${h - pad - 88}`,
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${pad + 36},${h - pad - 54} '${releaseTitle}  ·  ${ctaText}'`
    );
  } else if (key === "lyric_spotlight_quote") {
    // 19. RULED MANUSCRIPT LYRIC PRINT (Real lyrics when supplied or honest song story theme + notebook rules + bottom cover stamp)
    motif = "editorial_frame";
    seed = 191;
    const ruleStart = pad + 180;
    const ruleEnd = h - pad - 220;
    for (let ry = ruleStart; ry < ruleEnd; ry += 64) {
      prePlateMvg.push(`fill none stroke ${hairline} stroke-width 1 line ${pad},${ry} ${rightEdge},${ry}`);
    }

    const lyricBody = realLyrics
      ? realLyrics
      : songStory
      ? `${songStory} (From ${releaseTitle})`
      : headline.replace(/^["“]|["”]$/g, "");
    const qLines = wrapWords(lyricBody, isSquare ? 22 : 20, 4);
    const qSz = fitCondensedFontSize(qLines[0] || lyricBody, innerW - 40, isSquare ? 52 : 62, 28);

    prePlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} '${realLyrics ? "OFFICIAL LYRIC EXCERPT" : "SONG THEME NOTE"}  //  ${releaseTitle}'`,
      `font ${displayFont} font-size 144 fill ${accentHex} stroke none text ${pad},${pad + 150} '"'`,
      ...qLines.map((ln, idx) => `font ${displayFont} font-size ${qSz} fill ${inkPrimary} stroke none text ${pad + 16},${pad + 250 + idx * Math.round(qSz * 1.24)} '${ln}'`)
    );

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
    postPlateMvg.push(
      `font ${displayFont} font-size 34 fill ${inkPrimary} stroke none text ${pad},${stampY + 64} '${releaseTitle}'`,
      `font ${monoFont} font-size 16 fill ${inkMuted} stroke none text ${pad},${stampY + 102} '${artistName}  ·  ${genre}'`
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
        gravity: "North",
        macroZoom: 1.24,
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
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, frameW, 56, 28)} fill #FFFFFF stroke none text ${railInset},${pad + 104} '${releaseTitle}'`,
      `fill rgba(9,10,14,0.86) stroke rgba(255,255,255,0.25) stroke-width 1 rectangle ${railInset + 20},${frameY + 20} ${railInset + 260},${frameY + 56}`,
      `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${railInset + 34},${frameY + 43} 'STRIPPED VOCAL ROOM TAKE'`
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
      const lines = wrapWords(mixNote, Math.floor((innerW - 60) / 11), 3);
      postPlateMvg.push(
        `fill ${cardAlt} stroke ${hairline} stroke-width 1.5 roundrectangle ${pad},${notesY} ${rightEdge},${notesY + notesH} 6,6`,
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${pad + 22},${notesY + 32} 'STUDIO NOTES${producer ? `  ·  PROD. ${producer.toUpperCase()}` : ""}'`
      );
      drawBaselineLines(postPlateMvg, lines, pad + 22, notesY + 72, bodyFont, 21, inkPrimary, 1.3);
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

    const medX = rightEdge - 92;
    const medY = artY + 72;
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} 'COMMUNITY & DJ ROTATION SPOTLIGHT'`,
      `font ${displayFont} font-size ${fitCondensedFontSize("STILL IN ROTATION", innerW, 68, 32)} fill ${inkPrimary} stroke none text ${pad},${pad + 104} 'STILL IN ROTATION'`,
      `fill ${cardSurface} stroke ${accentHex} stroke-width 3 circle ${medX},${medY} ${medX + 76},${medY}`,
      `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${medX - 10},${medY - 12} 'IN'`,
      `font ${displayFont} font-size 24 fill ${inkPrimary} stroke none text ${medX - 49},${medY + 18} 'ROTATION'`
    );

    const cardY = artY + artSize + 36;
    const cardH = h - pad - cardY;
    if (cardH >= 120) {
      postPlateMvg.push(
        buildTornCardMvg(pad, cardY, rightEdge, h - pad - 10, cardSurface, paperLip, 14),
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 60, 48, 26)} fill ${inkPrimary} stroke none text ${pad + 28},${cardY + 64} '${releaseTitle}'`,
        `font ${bodyFont} font-size 22 fill ${inkSecondary} stroke none text ${pad + 28},${cardY + 106} '${artistName}  ·  Tag me in your playlist or late-night drive'`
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
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad},${pad + 26} 'ARCHIVAL EDITION  //  CHAPTER ONE RECAP'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW, 56, 28)} fill ${inkPrimary} stroke none text ${pad},${pad + 96} '${releaseTitle}'`,
      buildTornHorizontalBandMvg(recapBandY, h - pad + 8, w, paperLip, "rgba(0,0,0,0.58)", 16),
      `font ${displayFont} font-size 44 fill #111318 stroke none text ${pad + 16},${recapBandY + 68} 'CHAPTER ONE COMPLETE'`,
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${pad + 16},${recapBandY + 112} '${artistName}  ·  ${ctaText}'`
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
