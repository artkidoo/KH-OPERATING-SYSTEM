import crypto from "node:crypto";
import sharp from "sharp";
import {
  escapeXml,
  getBundledFontFamilyForStyle,
  renderSvgToPngBuffer,
} from "../audio/serverlessImageRenderer.js";
import { inspectCoverImageBuffer } from "../audio/imageInspector.js";
import {
  DESIGN_MASTER_FOUNDATION_VERSION,
  STANDARD_DIMENSIONS,
  getDesignMasterById,
  type DesignMasterAspectRatio,
  type DesignMasterSpec,
} from "./designMasterRegistry.js";
import {
  normalizeSafeHex,
  pickContrastSafeInk,
  validateAssetProductionQc,
  wcagContrastRatio,
} from "./creativeQualityControl.js";
import type { CreativeQualityControlReport } from "../../src/types";

export interface DesignMasterRenderPalette {
  bgHex: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  inkHex?: string;
}

export interface DesignMasterRenderInput {
  templateId: string;
  aspectRatio?: DesignMasterAspectRatio;
  artistName: string;
  headline: string;
  subline?: string;
  eyebrow?: string;
  ctaText?: string;
  metadataLine?: string;
  palette: DesignMasterRenderPalette;
  artworkBuffer?: Buffer | null;
  artistPhotoBuffer?: Buffer | null;
  identityStatus?: "approved" | "fallback_no_approved_identity";
  approvedIdentityVersionId?: string | null;
  skipCache?: boolean;
  /** Allow draft/deprecated previews inside Admin HQ. Defaults to false for production. */
  allowNonActive?: boolean;
}

export interface DesignMasterRenderResult {
  templateId: string;
  templateVersion: string;
  family: DesignMasterSpec["family"];
  archetype: string;
  aspectRatio: DesignMasterAspectRatio;
  width: number;
  height: number;
  buffer: Buffer;
  sha256: string;
  sizeBytes: number;
  rendererUsed: "sharp_resvg";
  cacheHit: boolean;
  renderDurationMs: number;
  usedImageAsset: "artwork" | "artist_photo" | "none";
  qcReport: CreativeQualityControlReport;
}

const MAX_CACHE_ENTRIES = 96;
const renderCache = new Map<string, Omit<DesignMasterRenderResult, "cacheHit" | "renderDurationMs">>();
const cacheStats = {
  hits: 0,
  misses: 0,
  totalRenders: 0,
  totalRenderMs: 0,
  lastRenderMs: 0,
};

export function getDesignMasterRenderCacheStats() {
  return {
    entries: renderCache.size,
    maxEntries: MAX_CACHE_ENTRIES,
    hits: cacheStats.hits,
    misses: cacheStats.misses,
    hitRatePct:
      cacheStats.hits + cacheStats.misses > 0
        ? Math.round((cacheStats.hits / (cacheStats.hits + cacheStats.misses)) * 100)
        : 0,
    totalRenders: cacheStats.totalRenders,
    avgRenderMs: cacheStats.totalRenders > 0 ? Math.round(cacheStats.totalRenderMs / cacheStats.totalRenders) : 0,
    lastRenderMs: cacheStats.lastRenderMs,
  };
}

export function clearDesignMasterRenderCache(): void {
  renderCache.clear();
}

function wrapCopy(text: string, maxChars: number, maxLines: number): string[] {
  const clean = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  const safeMax = Math.max(6, Math.floor(maxChars));
  const safeLines = Math.max(1, Math.floor(maxLines));
  const segments = clean.split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  const lines: string[] = [];
  for (const seg of segments) {
    const words = seg.split(" ");
    let cur = "";
    for (const w of words) {
      if (w.length > safeMax) {
        if (cur) {
          lines.push(cur);
          cur = "";
        }
        let cursor = 0;
        while (cursor < w.length) {
          const rem = w.length - cursor;
          if (rem <= safeMax) {
            cur = w.slice(cursor);
            break;
          }
          const chunkLen = Math.max(4, safeMax - 1);
          lines.push(`${w.slice(cursor, cursor + chunkLen)}-`);
          cursor += chunkLen;
        }
        continue;
      }
      const candidate = cur ? `${cur} ${w}` : w;
      if (candidate.length <= safeMax) {
        cur = candidate;
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
  }
  if (lines.length <= safeLines) return lines;
  const kept = lines.slice(0, safeLines);
  const rest = lines.slice(safeLines).join(" ").trim();
  if (rest) {
    const last = kept[safeLines - 1];
    if (`${last} ${rest}`.length <= Math.ceil(safeMax * 1.28)) {
      kept[safeLines - 1] = `${last} ${rest}`;
    } else {
      kept[safeLines - 1] = `${last.replace(/[.,;:\s-]+$/, "")}\u2026`;
    }
  }
  return kept;
}

function applyHeadlineCase(raw: string, mode: DesignMasterSpec["typography"]["headlineCase"]): string {
  const s = String(raw || "").trim();
  if (mode === "upper") return s.toUpperCase();
  if (mode === "sentence") return s ? s[0].toUpperCase() + s.slice(1) : s;
  if (mode === "title") {
    return s.replace(/\w\S*/g, (t) => t[0].toUpperCase() + t.slice(1));
  }
  return s;
}

function hexLuminance(hex: string): number {
  const c = normalizeSafeHex(hex, "#111318").slice(1);
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function shiftHexLight(hex: string, delta: number): string {
  const c = normalizeSafeHex(hex, "#22242C").slice(1);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v + delta)));
  const r = clamp(parseInt(c.slice(0, 2), 16));
  const g = clamp(parseInt(c.slice(2, 4), 16));
  const b = clamp(parseInt(c.slice(4, 6), 16));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
}

function hexAlpha(hex: string, alpha: number): string {
  const c = normalizeSafeHex(hex, "#FFFFFF").slice(1);
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(2)})`;
}

function resolveFont(specFont: string): string {
  const lower = specFont.toLowerCase();
  if (lower.includes("serif")) return getBundledFontFamilyForStyle("editorial_serif");
  if (lower.includes("mono")) return "DejaVu Sans Mono";
  if (lower.includes("narrow")) return getBundledFontFamilyForStyle("brutalist_narrow");
  return getBundledFontFamilyForStyle("swiss_clean");
}

function pickReadableOnBg(preferredHex: string, bgHex: string, minContrast = 4.5): string {
  const pref = normalizeSafeHex(preferredHex, "#C89B54");
  const bg = normalizeSafeHex(bgHex, "#111318");
  if (wcagContrastRatio(pref, bg) >= minContrast) return pref;
  // Nudge preferred color darker or lighter while preserving hue family
  const bgIsLight = hexLuminance(bg) > 0.45;
  let candidate = pref;
  for (let step = 0; step < 12; step++) {
    candidate = shiftHexLight(candidate, bgIsLight ? -24 : 24);
    if (wcagContrastRatio(candidate, bg) >= minContrast) return candidate;
  }
  return pickContrastSafeInk(bg, "#111318", "#F8F6F0");
}

function resolvePaletteForMaster(master: DesignMasterSpec, pal: DesignMasterRenderPalette) {
  const rawBg = normalizeSafeHex(pal.bgHex, "#111318");
  const rawPrimary = normalizeSafeHex(pal.primaryHex, "#273043");
  const rawSecondary = normalizeSafeHex(pal.secondaryHex, "#3B4A62");
  const rawAccent = normalizeSafeHex(pal.accentHex, "#C89B54");

  const bgIsLight = hexLuminance(rawBg) > 0.48;
  let bg = rawBg;
  let surface = shiftHexLight(rawBg, bgIsLight ? -16 : 16);
  let primary = rawPrimary;
  let secondary = rawSecondary;
  let accent = rawAccent;

  if (master.colorRules.modePreference === "light" && !bgIsLight) {
    bg = "#F4F0E8";
    surface = "#E8E1D3";
    primary = hexLuminance(rawPrimary) < 0.35 ? rawPrimary : "#1E222B";
  } else if (master.colorRules.modePreference === "dark" && bgIsLight) {
    bg = "#101218";
    surface = "#1A1E28";
    primary = hexLuminance(rawPrimary) > 0.6 ? "#222A3A" : rawPrimary;
  }

  const finalLight = hexLuminance(bg) > 0.48;
  const ink = pickReadableOnBg(finalLight ? "#111318" : "#F6F3EC", bg, 7.0);
  const mutedInk = pickReadableOnBg(finalLight ? "#475569" : "#CBD5E1", bg, 4.6);
  const eyebrowInk = pickReadableOnBg(accent, bg, 4.5);
  const accentInk = pickContrastSafeInk(accent, "#0E1015", "#F8FAFC");
  const primaryInk = pickReadableOnBg(hexLuminance(primary) > 0.48 ? "#111318" : "#F6F3EC", primary, 6.0);
  const primaryMutedInk = pickReadableOnBg(hexLuminance(primary) > 0.48 ? "#334155" : "#CBD5E1", primary, 4.5);
  const primaryAccentInk = pickReadableOnBg(accent, primary, 4.5);

  return {
    bg,
    surface,
    primary,
    secondary,
    accent,
    ink,
    mutedInk,
    eyebrowInk,
    accentInk,
    primaryInk,
    primaryMutedInk,
    primaryAccentInk,
    isLight: finalLight,
  };
}

function focalBiasToSharpPosition(bias: DesignMasterSpec["composition"]["imagePlacement"]["focalBias"]): string {
  switch (bias) {
    case "top":
    case "upper_third":
      return "top";
    case "left":
      return "left";
    case "right":
      return "right";
    default:
      return "attention";
  }
}

async function prepareImageDataUri(
  sourceBuf: Buffer,
  targetW: number,
  targetH: number,
  focalBias: DesignMasterSpec["composition"]["imagePlacement"]["focalBias"]
): Promise<{ dataUri: string; distortionRatio: number; srcW: number; srcH: number } | null> {
  const inspected = inspectCoverImageBuffer(sourceBuf);
  if (!inspected.ok || !inspected.width || !inspected.height) return null;
  const srcAR = inspected.width / Math.max(1, inspected.height);
  const dstAR = targetW / Math.max(1, targetH);
  const distortionRatio = Number(Math.max(srcAR / dstAR, dstAR / srcAR).toFixed(2));
  const resized = await sharp(sourceBuf)
    .resize(Math.max(16, Math.round(targetW)), Math.max(16, Math.round(targetH)), {
      fit: "cover",
      position: focalBiasToSharpPosition(focalBias) as any,
    })
    .png({ compressionLevel: 5 })
    .toBuffer();
  return {
    dataUri: `data:image/png;base64,${resized.toString("base64")}`,
    distortionRatio,
    srcW: inspected.width,
    srcH: inspected.height,
  };
}

interface ImageSlotGeometry {
  x: number;
  y: number;
  w: number;
  h: number;
}

function isWideSplitArchetype(arch: string, isWide: boolean): boolean {
  if (
    arch === "broadsheet_monograph" ||
    arch === "split_vertical_monograph" ||
    arch === "courtyard_tonal_split" ||
    arch === "side_vignette_split" ||
    arch === "nocturne_window_inset" ||
    arch === "vertical_note_air"
  ) {
    return true;
  }
  return isWide && arch !== "auteur_fullbleed_scrim" && arch !== "horizon_band_portrait" && arch !== "nocturnal_light_wedge" && arch !== "anamorphic_letterbox_strip" && arch !== "screening_bill_slate";
}

function usesDarkPrimaryLeftColumn(arch: string): boolean {
  return arch === "split_vertical_monograph" || arch === "courtyard_tonal_split";
}

function hasUpperHeadline(master: DesignMasterSpec): boolean {
  const arch = master.composition.archetype;
  return (
    master.copyPlacement.headlineSlot === "upper" ||
    arch === "press_ledger_sheet" ||
    arch === "swiss_crossgrid_matrix" ||
    arch === "diagonal_field_split" ||
    arch === "raw_zine_stencil" ||
    arch === "kinetic_slab_intersect" ||
    arch === "corner_counterweight_anchor" ||
    arch === "blueprint_coordinate_axis" ||
    arch === "rhythmic_bar_cadence" ||
    arch === "horizon_band_portrait" ||
    arch === "torn_band_horizontal" ||
    arch === "ticker_ribbon_frame" ||
    arch === "inverted_dual_polarity"
  );
}

function computeTextMetrics(
  master: DesignMasterSpec,
  input: DesignMasterRenderInput,
  w: number,
  h: number,
  colW: number
) {
  const ratio = w / h;
  const isWide = ratio > 1.3;
  const isTall = ratio < 0.7;
  const headlineText = applyHeadlineCase(input.headline, master.typography.headlineCase);
  const headSizeBase = isWide
    ? 44
    : isTall
    ? 60
    : Math.round(50 * Math.min(1.16, Math.max(0.88, master.typography.scaleRatio / 2.65)));
  const headSize = usesDarkPrimaryLeftColumn(master.composition.archetype)
    ? Math.round(headSizeBase * 0.86)
    : headSizeBase;
  const approxCharW = usesDarkPrimaryLeftColumn(master.composition.archetype) ? headSize * 0.72 : headSize * 0.58;
  const maxCharsLine = Math.max(8, Math.min(24, Math.floor(colW / approxCharW)));
  const headLines = wrapCopy(headlineText, maxCharsLine, master.typography.maxHeadlineLines);
  const headLH = Math.round(headSize * 1.08);
  const subSize = isWide ? 19 : 22;
  const subLines = wrapCopy(input.subline || "", Math.max(14, Math.floor(colW / (subSize * 0.55))), 2);
  const blockH = headLines.length * headLH + (subLines.length > 0 ? 14 + subLines.length * (subSize + 8) : 0);
  return { headSize, headLines, headLH, subSize, subLines, blockH };
}

function computeImageSlot(
  master: DesignMasterSpec,
  w: number,
  h: number,
  upperTextBottomY?: number
): ImageSlotGeometry | null {
  if (master.composition.imagePlacement.fitMode === "none") return null;
  const ratio = w / h;
  const isWide = ratio > 1.3;
  const isTall = ratio < 0.7;
  const padX = Math.round(w * (master.composition.safeAreaPct.left / 100));
  const spineL = master.composition.archetype === "vertical_spine_edition" ? 54 : 0;
  const spineR = master.composition.archetype === "modular_spine_shift" ? 54 : 0;
  const leftX = padX + spineL;
  const rightX = w - padX - spineR;
  const innerW = rightX - leftX;
  const padT = Math.round(h * (master.composition.safeAreaPct.top / 100));
  const padB = Math.round(h * (master.composition.safeAreaPct.bottom / 100));
  const innerH = h - padT - padB;
  const arch = master.composition.archetype;
  const footerReserve = 78;
  const safeBottom = h - padB - footerReserve;

  // Full-bleed scrim masters
  if (arch === "auteur_fullbleed_scrim" || arch === "horizon_band_portrait" || arch === "nocturnal_light_wedge") {
    return { x: 0, y: 0, w, h };
  }

  // Right-hand side split / wide masters (text lives cleanly in left column)
  if (arch === "broadsheet_monograph" || arch === "split_vertical_monograph" || arch === "courtyard_tonal_split") {
    const iw = Math.round(innerW * (isWide ? 0.44 : 0.48));
    const ih = Math.round(innerH * (isTall ? 0.54 : 0.72));
    return { x: rightX - iw, y: Math.round(padT + (innerH - footerReserve * 0.5 - ih) * 0.46), w: iw, h: ih };
  }
  if (arch === "side_vignette_split" || arch === "nocturne_window_inset") {
    const iw = Math.round(innerW * 0.46);
    const ih = Math.round(innerH * (isTall ? 0.52 : 0.68));
    const xPos = arch === "nocturne_window_inset" ? leftX : rightX - iw;
    return { x: xPos, y: Math.round(padT + 56), w: iw, h: ih };
  }
  if (arch === "vertical_note_air") {
    const iw = Math.round(innerW * 0.36);
    const ih = Math.round(innerH * (isTall ? 0.58 : 0.72));
    return { x: leftX, y: Math.round(padT + 58), w: iw, h: ih };
  }
  if (arch === "void_counterpoint_edge") {
    const iw = Math.round(innerW * (isWide ? 0.34 : 0.42));
    const ih = Math.round(innerH * (isWide ? 0.64 : 0.48));
    return { x: leftX, y: safeBottom - ih - 12, w: iw, h: ih };
  }
  if (arch === "kinetic_slab_intersect") {
    const s = Math.round(Math.min(innerW * (isWide ? 0.32 : 0.38), innerH * 0.42));
    return { x: rightX - s, y: padT + 48, w: s, h: s };
  }
  if (arch === "corner_counterweight_anchor") {
    const s = Math.round(Math.min(innerW * 0.44, innerH * 0.44));
    return { x: rightX - s, y: safeBottom - s - 12, w: s, h: s };
  }
  if (arch === "tonal_circle_specimen") {
    const side = Math.round(Math.min(innerW * 0.38, innerH * 0.44));
    return { x: leftX + 24, y: padT + Math.round(innerH * 0.16), w: side, h: side };
  }
  if (arch === "modular_spine_shift") {
    const iw = Math.round(innerW * (isWide ? 0.44 : 0.58));
    const ih = Math.round(innerH * (isTall ? 0.38 : 0.46));
    return { x: rightX - iw - 12, y: padT + 54, w: iw, h: ih };
  }
  if (arch === "vertical_spine_edition") {
    const iw = Math.round(innerW * (isWide ? 0.44 : 0.66));
    const ih = Math.round(innerH * (isTall ? 0.36 : 0.44));
    return { x: leftX + 12, y: padT + 54, w: iw, h: ih };
  }
  if (arch === "contact_sheet_sprockets") {
    const sh = isWide ? Math.round(h * 0.38) : isTall ? Math.round(h * 0.32) : Math.round(h * 0.36);
    return { x: leftX, y: padT + 72, w: innerW, h: sh };
  }
  if (arch === "dual_crop_index") {
    const sh = isWide ? Math.round(h * 0.42) : isTall ? Math.round(h * 0.34) : Math.round(h * 0.4);
    return { x: leftX, y: padT + 66, w: innerW, h: sh };
  }
  if (arch === "anamorphic_letterbox_strip" || arch === "screening_bill_slate") {
    const sh = isWide ? Math.round(h * 0.36) : Math.round(h * (isTall ? 0.25 : 0.29));
    const sy = Math.round(padT + (isWide ? 56 : innerH * 0.16));
    return { x: leftX, y: sy, w: innerW, h: sh };
  }
  if (arch === "fractured_step_bands") {
    const sh = isWide ? Math.round(h * 0.42) : Math.round(h * 0.36);
    return { x: leftX + 24, y: padT + 74, w: innerW - 48, h: sh };
  }
  if (arch === "circular_iris_halo" || arch === "concentric_acoustic_ripples" || arch === "orbital_ring_offset") {
    const d = Math.round(Math.min(innerW, innerH) * (isWide ? 0.52 : 0.42));
    const cx =
      arch === "orbital_ring_offset"
        ? isWide
          ? rightX - d - 32
          : Math.round(w * 0.58 - d / 2)
        : isWide
        ? rightX - d - 24
        : Math.round((w - d) / 2);
    const cy = Math.round(padT + (isWide ? (innerH - footerReserve - d) / 2 + 24 : innerH * 0.09));
    return { x: cx, y: cy, w: d, h: d };
  }
  if (arch === "arch_aperture_center" || arch === "sunlit_arch_monograph") {
    const iw = Math.round(innerW * (isWide ? 0.34 : 0.56));
    const ih = Math.round(innerH * (isWide ? 0.66 : 0.48));
    const xPos = isWide ? rightX - iw - 12 : Math.round((w - iw) / 2);
    return { x: xPos, y: padT + (isWide ? 36 : 62), w: iw, h: ih };
  }
  if (arch === "chamfer_plate_hero" || arch === "velvet_matte_frame" || arch === "crop_mark_dossier" || arch === "vinyl_peek_minimal" || arch === "centered_sleeve_waveform" || arch === "linear_player_minimal") {
    const side = Math.round(Math.min(innerW * (isWide ? 0.36 : 0.56), innerH * (isTall ? 0.34 : 0.48)));
    const xPos = isWide
      ? rightX - side - 24
      : arch === "vinyl_peek_minimal"
      ? Math.round(w * 0.42 - side / 2)
      : Math.round((w - side) / 2);
    return {
      x: xPos,
      y: padT + (isWide ? 48 : 68),
      w: side,
      h: side,
    };
  }
  if (arch === "angled_polaroid_archive" || arch === "staggered_paper_stack" || arch === "moodboard_swatch_collage" || arch === "halftone_duo_cutout" || arch === "notebook_diary_page") {
    if (hasUpperHeadline(master) && upperTextBottomY !== undefined) {
      const topY = upperTextBottomY + 28;
      const availH = Math.max(160, safeBottom - topY - 40);
      const side = Math.round(Math.min(innerW * 0.5, availH * 0.88));
      return {
        x: Math.round((w - side) / 2),
        y: topY,
        w: side,
        h: side,
      };
    }
    const side = Math.round(Math.min(innerW * (isWide ? 0.38 : 0.5), innerH * 0.42));
    return {
      x: isWide ? rightX - side - 24 : Math.round((w - side) / 2),
      y: padT + (isWide ? 44 : 68),
      w: side,
      h: side,
    };
  }

  // Generic upper-headline archetypes ALWAYS reserve space strictly below wrapped copy
  if (hasUpperHeadline(master) && upperTextBottomY !== undefined) {
    const topY = upperTextBottomY + (arch === "torn_band_horizontal" ? 42 : 28);
    const availH = Math.max(160, safeBottom - topY - 24);
    if (isWide) {
      const pw = Math.round(innerW * 0.42);
      const ph = Math.round(Math.min(availH + 140, innerH * 0.68));
      return { x: rightX - pw, y: padT + 44, w: pw, h: ph };
    }
    const pw = arch === "blueprint_coordinate_axis" ? Math.round(innerW * 0.72) : Math.round(innerW * 0.84);
    const ph = Math.round(Math.min(availH, innerH * 0.46));
    return { x: Math.round((w - pw) / 2), y: topY, w: pw, h: ph };
  }

  // Wide fallback places artwork cleanly on right column
  if (isWide) {
    const pw = Math.round(innerW * 0.42);
    const ph = Math.round(innerH * 0.66);
    return { x: rightX - pw, y: padT + 48, w: pw, h: ph };
  }

  const pw = Math.round(innerW * 0.76);
  const ph = Math.round(innerH * 0.42);
  return { x: Math.round((w - pw) / 2), y: padT + 64, w: pw, h: ph };
}

function buildBackgroundSvg(
  master: DesignMasterSpec,
  w: number,
  h: number,
  p: ReturnType<typeof resolvePaletteForMaster>,
  slot: ImageSlotGeometry | null
): string {
  const tr = master.colorRules.backgroundTreatment;
  const arch = master.composition.archetype;
  const parts: string[] = [`<rect width="${w}" height="${h}" fill="${p.bg}"/>`];

  if (tr === "radial_glow") {
    parts.push(
      `<defs><radialGradient id="dmGlow" cx="50%" cy="38%" r="65%"><stop offset="0%" stop-color="${p.accent}" stop-opacity="0.28"/><stop offset="55%" stop-color="${p.primary}" stop-opacity="0.22"/><stop offset="100%" stop-color="${p.bg}" stop-opacity="0"/></radialGradient></defs>`,
      `<rect width="${w}" height="${h}" fill="url(#dmGlow)"/>`
    );
  } else if (tr === "split_duotone") {
    if (arch === "inverted_dual_polarity") {
      parts.push(`<rect x="0" y="0" width="${w}" height="${Math.round(h * 0.46)}" fill="${p.ink}"/>`);
    } else if (arch === "split_vertical_monograph" || arch === "courtyard_tonal_split") {
      parts.push(`<rect x="0" y="0" width="${Math.round(w * 0.46)}" height="${h}" fill="${p.primary}"/>`);
    } else {
      parts.push(`<rect x="0" y="0" width="${Math.round(w * 0.44)}" height="${h}" fill="${p.primary}"/>`);
    }
  } else if (tr === "diagonal_field") {
    parts.push(
      `<polygon points="0,0 ${w},0 ${w},${Math.round(h * 0.28)} 0,${Math.round(h * 0.44)}" fill="${p.primary}" fill-opacity="0.88"/>`,
      `<line x1="0" y1="${Math.round(h * 0.44)}" x2="${w}" y2="${Math.round(h * 0.28)}" stroke="${p.accent}" stroke-width="5"/>`
    );
  } else if (tr === "band_horizon") {
    const b1 = Math.round(h * 0.22);
    const b2 = Math.round(h * 0.68);
    parts.push(
      `<rect x="0" y="0" width="${w}" height="${b1}" fill="${p.primary}" fill-opacity="0.72"/>`,
      `<rect x="0" y="${b2}" width="${w}" height="${h - b2}" fill="${p.surface}"/>`,
      `<line x1="0" y1="${b1}" x2="${w}" y2="${b1}" stroke="${p.accent}" stroke-width="3" stroke-opacity="0.8"/>`,
      `<line x1="0" y1="${b2}" x2="${w}" y2="${b2}" stroke="${p.accent}" stroke-width="2" stroke-opacity="0.6"/>`
    );
  } else if (tr === "swiss_grid") {
    const step = Math.round(w / 4);
    for (let x = step; x < w; x += step) {
      parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${p.ink}" stroke-opacity="0.12" stroke-width="1"/>`);
    }
    const stepY = Math.round(h / 4);
    for (let y = stepY; y < h; y += stepY) {
      parts.push(`<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${p.ink}" stroke-opacity="0.12" stroke-width="1"/>`);
    }
  } else if (tr === "architectural_rule") {
    const pad = Math.round(w * 0.07);
    parts.push(
      `<line x1="${pad}" y1="0" x2="${pad}" y2="${h}" stroke="${p.ink}" stroke-opacity="0.12" stroke-width="1"/>`,
      `<line x1="${w - pad}" y1="0" x2="${w - pad}" y2="${h}" stroke="${p.ink}" stroke-opacity="0.12" stroke-width="1"/>`,
      `<line x1="0" y1="${Math.round(h * 0.5)}" x2="${w}" y2="${Math.round(h * 0.5)}" stroke="${p.ink}" stroke-opacity="0.08" stroke-width="1"/>`
    );
    if (arch === "notebook_diary_page") {
      for (let ly = Math.round(h * 0.14); ly < Math.round(h * 0.88); ly += 52) {
        parts.push(`<line x1="${pad}" y1="${ly}" x2="${w - pad}" y2="${ly}" stroke="${p.ink}" stroke-opacity="0.1" stroke-width="1"/>`);
      }
      parts.push(`<line x1="${pad + 34}" y1="0" x2="${pad + 34}" y2="${h}" stroke="${p.accent}" stroke-opacity="0.45" stroke-width="2"/>`);
    }
  } else if (tr === "halftone_field") {
    const dots: string[] = [];
    for (let y = 38; y < h; y += 38) {
      for (let x = 38; x < w; x += 38) {
        dots.push(`<circle cx="${x}" cy="${y}" r="2.6" fill="${p.ink}" fill-opacity="0.16"/>`);
      }
    }
    parts.push(dots.join(""));
  } else if (tr === "gradient_wash") {
    parts.push(
      `<defs><linearGradient id="dmWash" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.primary}"/><stop offset="100%" stop-color="${p.bg}"/></linearGradient></defs>`,
      `<rect width="${w}" height="${h}" fill="url(#dmWash)"/>`
    );
  } else if (tr === "paper_grain") {
    parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="${p.surface}" fill-opacity="0.34"/>`);
  }

  // Distinct structural graphic motifs per archetype so no two masters feel like superficial copies
  if (arch === "manifesto_quote_plate") {
    parts.push(
      `<rect x="${Math.round(w * 0.08)}" y="${Math.round(h * 0.2)}" width="8" height="${Math.round(h * 0.56)}" fill="${p.accent}"/>`,
      `<text x="${Math.round(w * 0.14)}" y="${Math.round(h * 0.34)}" font-family="Liberation Serif" font-size="180" font-weight="700" fill="${hexAlpha(p.accent, 0.28)}">“</text>`,
      `<line x1="${Math.round(w * 0.14)}" y1="${Math.round(h * 0.72)}" x2="${Math.round(w * 0.88)}" y2="${Math.round(h * 0.72)}" stroke="${hexAlpha(p.ink, 0.22)}" stroke-width="2"/>`
    );
  }
  if (arch === "monolith_stacked_bands") {
    parts.push(
      `<rect x="0" y="${Math.round(h * 0.2)}" width="${w}" height="${Math.round(h * 0.14)}" fill="${p.primary}"/>`,
      `<rect x="0" y="${Math.round(h * 0.36)}" width="${w}" height="${Math.round(h * 0.26)}" fill="${p.accent}" fill-opacity="0.16"/>`,
      `<rect x="0" y="${Math.round(h * 0.64)}" width="${w}" height="${Math.round(h * 0.12)}" fill="${p.surface}"/>`,
      `<text x="${Math.round(w * 0.9)}" y="${Math.round(h * 0.31)}" font-family="DejaVu Sans Mono" font-size="56" font-weight="700" text-anchor="end" fill="${hexAlpha(p.primaryInk, 0.28)}">01</text>`
    );
  }
  if (arch === "whisper_lyric_void") {
    const midY = Math.round(h * 0.5);
    parts.push(
      `<circle cx="${Math.round(w / 2)}" cy="${midY}" r="${Math.round(Math.min(w, h) * 0.34)}" fill="none" stroke="${hexAlpha(p.accent, 0.35)}" stroke-width="1.5"/>`,
      `<line x1="${Math.round(w * 0.26)}" y1="${Math.round(h * 0.68)}" x2="${Math.round(w * 0.74)}" y2="${Math.round(h * 0.68)}" stroke="${hexAlpha(p.ink, 0.2)}" stroke-width="2"/>`,
      `<line x1="${Math.round(w * 0.26)}" y1="${Math.round(h * 0.68)}" x2="${Math.round(w * 0.44)}" y2="${Math.round(h * 0.68)}" stroke="${p.accent}" stroke-width="3"/>`
    );
  }
  if (arch === "ticker_ribbon_frame") {
    parts.push(
      `<rect x="0" y="0" width="${w}" height="40" fill="${p.accent}"/>`,
      `<rect x="0" y="${h - 40}" width="${w}" height="40" fill="${p.accent}"/>`,
      `<text x="${Math.round(w / 2)}" y="26" font-family="DejaVu Sans Mono" font-size="14" font-weight="700" fill="${p.accentInk}" text-anchor="middle" letter-spacing="4">NEW RELEASE  ·  OUT NOW  ·  NEW RELEASE  ·  OUT NOW</text>`,
      `<text x="${Math.round(w / 2)}" y="${h - 15}" font-family="DejaVu Sans Mono" font-size="14" font-weight="700" fill="${p.accentInk}" text-anchor="middle" letter-spacing="4">KEEDO EDITION  ·  ARCHIVE  ·  KEEDO EDITION  ·  ARCHIVE</text>`
    );
  }
  if (arch === "rhythmic_bar_cadence") {
    // Contemporary African rhythm bar matrix (bottom-right ascending cadence + top bar weave)
    const cols = 10;
    const barW = Math.round((w * 0.36) / cols);
    for (let i = 0; i < cols; i++) {
      const bx = Math.round(w * 0.08 + i * (barW + 8));
      const bh = 18 + ((i * 23) % 44);
      parts.push(`<rect x="${bx}" y="${h - Math.round(h * 0.16) - bh}" width="${barW}" height="${bh}" fill="${i % 3 === 0 ? p.accent : i % 2 === 0 ? p.primary : p.secondary}" fill-opacity="0.88"/>`);
    }
    for (let r = 0; r < 4; r++) {
      parts.push(`<rect x="${w - 28 - r * 26}" y="${Math.round(h * 0.08)}" width="16" height="${Math.round(h * (0.28 - r * 0.04))}" fill="${r % 2 === 0 ? p.accent : p.primary}"/>`);
    }
  }
  if (arch === "blueprint_coordinate_axis") {
    parts.push(
      `<line x1="${Math.round(w / 2)}" y1="24" x2="${Math.round(w / 2)}" y2="${h - 24}" stroke="${hexAlpha(p.accent, 0.45)}" stroke-width="1.5" stroke-dasharray="8 8"/>`,
      `<line x1="24" y1="${Math.round(h * 0.56)}" x2="${w - 24}" y2="${Math.round(h * 0.56)}" stroke="${hexAlpha(p.accent, 0.45)}" stroke-width="1.5" stroke-dasharray="8 8"/>`,
      `<circle cx="${Math.round(w / 2)}" cy="${Math.round(h * 0.56)}" r="28" fill="none" stroke="${p.accent}" stroke-width="2"/>`
    );
  }
  if (arch === "torn_band_horizontal" && slot) {
    const seamY = slot.y - 16;
    const pts: string[] = [];
    for (let sx = 0; sx <= w; sx += 36) {
      const jitter = (sx / 36) % 2 === 0 ? -7 : 7;
      pts.push(`${sx},${seamY + jitter}`);
    }
    parts.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${p.accent}" stroke-width="4"/>`);
  }
  if (arch === "corner_counterweight_anchor") {
    parts.push(`<rect x="0" y="0" width="${Math.round(w * 0.14)}" height="24" fill="${p.accent}"/>`);
    parts.push(`<rect x="${Math.round(w * 0.06)}" y="${h - Math.round(h * 0.24)}" width="18" height="${Math.round(h * 0.14)}" fill="${p.accent}"/>`);
  }
  if (arch === "orbital_ring_offset" && slot) {
    const ox = slot.x + Math.round(slot.w / 2);
    const oy = slot.y + Math.round(slot.h / 2);
    parts.push(
      `<ellipse cx="${ox}" cy="${oy}" rx="${Math.round(slot.w * 0.88)}" ry="${Math.round(slot.h * 0.26)}" transform="rotate(-18 ${ox} ${oy})" fill="none" stroke="${p.accent}" stroke-width="3"/>`,
      `<circle cx="${Math.round(ox - slot.w * 0.65)}" cy="${Math.round(oy + 42)}" r="12" fill="${p.accent}"/>`
    );
  }
  if ((arch === "concentric_acoustic_ripples" || arch === "circular_iris_halo") && slot) {
    const cx = slot.x + Math.round(slot.w / 2);
    const cy = slot.y + Math.round(slot.h / 2);
    [0.58, 0.72, 0.88].forEach((rr, idx) => {
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="${Math.round(slot.w * rr)}" fill="none" stroke="${p.accent}" stroke-opacity="${(0.45 - idx * 0.11).toFixed(2)}" stroke-width="2"/>`
      );
    });
  }
  if (arch === "vinyl_peek_minimal" && slot) {
    const vx = slot.x + slot.w - Math.round(slot.w * 0.08);
    const vy = slot.y + Math.round(slot.h / 2);
    const vr = Math.round(slot.h * 0.46);
    parts.push(
      `<circle cx="${vx}" cy="${vy}" r="${vr}" fill="#0D0E12" stroke="${hexAlpha(p.ink, 0.28)}" stroke-width="2"/>`,
      `<circle cx="${vx}" cy="${vy}" r="${Math.round(vr * 0.68)}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>`,
      `<circle cx="${vx}" cy="${vy}" r="${Math.round(vr * 0.3)}" fill="${p.accent}"/>`
    );
  }
  if (arch === "contact_sheet_sprockets") {
    for (let sx = 28; sx < w - 28; sx += 56) {
      parts.push(
        `<rect x="${sx}" y="18" width="26" height="16" rx="2" fill="${hexAlpha(p.ink, 0.28)}"/>`,
        `<rect x="${sx}" y="${h - 34}" width="26" height="16" rx="2" fill="${hexAlpha(p.ink, 0.28)}"/>`
      );
    }
  }
  if (arch === "tonal_circle_specimen") {
    const r = Math.round(Math.min(w, h) * 0.22);
    parts.push(
      `<circle cx="${Math.round(w * 0.34)}" cy="${Math.round(h * 0.44)}" r="${r}" fill="${p.accent}" fill-opacity="0.92"/>`,
      `<circle cx="${Math.round(w * 0.34)}" cy="${Math.round(h * 0.44)}" r="${Math.round(r * 0.58)}" fill="none" stroke="${p.accentInk}" stroke-opacity="0.28" stroke-width="2"/>`
    );
  }
  if (arch === "vertical_spine_edition") {
    parts.push(`<rect x="0" y="0" width="54" height="${h}" fill="${p.accent}"/>`);
  }
  if (arch === "modular_spine_shift") {
    parts.push(
      `<rect x="${w - 54}" y="0" width="54" height="${h}" fill="${p.accent}"/>`,
      `<rect x="0" y="${Math.round(h * 0.78)}" width="${Math.round(w * 0.22)}" height="12" fill="${p.primary}"/>`
    );
  }
  if (arch === "press_ledger_sheet") {
    parts.push(
      `<rect x="${Math.round(w * 0.06)}" y="${Math.round(h * 0.06)}" width="${Math.round(w * 0.88)}" height="6" fill="${p.ink}"/>`,
      `<rect x="${Math.round(w * 0.06)}" y="${Math.round(h * 0.06) + 12}" width="${Math.round(w * 0.88)}" height="2" fill="${p.accent}"/>`
    );
  }
  if (arch === "screening_bill_slate") {
    parts.push(
      `<rect x="${Math.round(w * 0.06)}" y="${Math.round(h * 0.06)}" width="${Math.round(w * 0.88)}" height="3" fill="${p.accent}"/>`,
      `<rect x="${Math.round(w * 0.06)}" y="${Math.round(h * 0.72)}" width="${Math.round(w * 0.88)}" height="2" fill="${hexAlpha(p.ink, 0.24)}"/>`,
      `<rect x="${Math.round(w * 0.06)}" y="${Math.round(h * 0.76)}" width="${Math.round(w * 0.42)}" height="2" fill="${hexAlpha(p.ink, 0.16)}"/>`
    );
  }
  if (arch === "vertical_note_air") {
    parts.push(`<line x1="${Math.round(w * 0.5)}" y1="${Math.round(h * 0.08)}" x2="${Math.round(w * 0.5)}" y2="${Math.round(h * 0.84)}" stroke="${hexAlpha(p.ink, 0.16)}" stroke-width="1.5"/>`);
  }

  return parts.join("");
}

function buildFrameOverlaySvg(
  master: DesignMasterSpec,
  w: number,
  h: number,
  p: ReturnType<typeof resolvePaletteForMaster>
): string {
  const parts: string[] = [];
  const arch = master.composition.archetype;
  if (master.composition.imagePlacement.borderStyle === "double_rule") {
    const o = Math.round(Math.min(w, h) * 0.032);
    const i = o + 10;
    parts.push(
      `<rect x="${o}" y="${o}" width="${w - o * 2}" height="${h - o * 2}" fill="none" stroke="${hexAlpha(p.ink, 0.36)}" stroke-width="1.5"/>`,
      `<rect x="${i}" y="${i}" width="${w - i * 2}" height="${h - i * 2}" fill="none" stroke="${hexAlpha(p.ink, 0.18)}" stroke-width="1"/>`
    );
  }
  if (master.composition.imagePlacement.borderStyle === "heavy_rule") {
    const o = Math.round(Math.min(w, h) * 0.022);
    // For inverted dual polarity, draw neutral high-contrast split-safe outer border
    parts.push(
      arch === "inverted_dual_polarity"
        ? `<rect x="${o}" y="${o}" width="${w - o * 2}" height="${h - o * 2}" fill="none" stroke="${p.accent}" stroke-width="6"/>`
        : `<rect x="${o}" y="${o}" width="${w - o * 2}" height="${h - o * 2}" fill="none" stroke="${p.ink}" stroke-width="6"/>`
    );
  }
  if (master.composition.imagePlacement.borderStyle === "corner_crop") {
    const o = Math.round(Math.min(w, h) * 0.042);
    const len = 34;
    const stroke = hexAlpha(p.ink, 0.55);
    parts.push(
      `<path d="M${o},${o + len} V${o} H${o + len} M${w - o - len},${o} H${w - o} V${o + len} M${o},${h - o - len} V${h - o} H${o + len} M${w - o - len},${h - o} H${w - o} V${h - o - len}" fill="none" stroke="${stroke}" stroke-width="2.5"/>`
    );
  }
  return parts.join("");
}

function buildImageLayerSvg(
  master: DesignMasterSpec,
  slot: ImageSlotGeometry | null,
  dataUri: string | null,
  p: ReturnType<typeof resolvePaletteForMaster>,
  w: number,
  h: number
): string {
  if (!slot) return "";
  const { x, y, w: iw, h: ih } = slot;
  const arch = master.composition.archetype;
  const rot = master.composition.imagePlacement.rotationDeg || 0;
  const cx = x + iw / 2;
  const cy = y + ih / 2;
  const transformAttr = rot ? ` transform="rotate(${rot} ${Math.round(cx)} ${Math.round(cy)})"` : "";
  const clipId = `dmClip_${master.id}`;
  const shape = master.composition.imagePlacement.maskShape;

  // Special multi-frame rendering for contact_sheet_sprockets (3 film strip frames!)
  if (arch === "contact_sheet_sprockets") {
    const gap = 14;
    const fw = Math.floor((iw - gap * 2) / 3);
    const frames: string[] = [];
    ["01A", "02A", "03A"].forEach((code, idx) => {
      const fx = x + idx * (fw + gap);
      frames.push(
        `<rect x="${fx}" y="${y}" width="${fw}" height="${ih}" fill="${p.surface}" stroke="${hexAlpha(p.ink, 0.35)}" stroke-width="1.5"/>`
      );
      if (dataUri) {
        frames.push(
          `<image href="${dataUri}" x="${fx}" y="${y}" width="${fw}" height="${ih}" preserveAspectRatio="xMidYMid slice"/>`
        );
      }
      frames.push(
        `<rect x="${fx}" y="${y + ih - 24}" width="46" height="24" fill="${p.bg}" fill-opacity="0.82"/>`,
        `<text x="${fx + 8}" y="${y + ih - 7}" font-family="DejaVu Sans Mono" font-size="13" font-weight="700" fill="${p.accent}">${code}</text>`
      );
    });
    return frames.join("");
  }

  // Special staggered twin-crop rendering for dual_crop_index (A / B offset frames!)
  if (arch === "dual_crop_index") {
    const gap = 20;
    const fw = Math.floor((iw - gap) / 2);
    const fhA = Math.round(ih * 0.9);
    const fhB = Math.round(ih * 0.8);
    const items: string[] = [];
    const renderTile = (tx: number, ty: number, tw: number, th: number, tag: string) => {
      items.push(`<rect x="${tx}" y="${ty}" width="${tw}" height="${th}" fill="${p.surface}" stroke="${p.accent}" stroke-width="2"/>`);
      if (dataUri) {
        items.push(`<image href="${dataUri}" x="${tx}" y="${ty}" width="${tw}" height="${th}" preserveAspectRatio="xMidYMid slice"/>`);
      }
      items.push(
        `<rect x="${tx + 10}" y="${ty + 10}" width="32" height="28" fill="${p.accent}"/>`,
        `<text x="${tx + 26}" y="${ty + 29}" font-family="DejaVu Sans Mono" font-size="14" font-weight="700" fill="${p.accentInk}" text-anchor="middle">${tag}</text>`
      );
    };
    renderTile(x, y, fw, fhA, "A");
    renderTile(x + fw + gap, y + ih - fhB, fw, fhB, "B");
    return items.join("");
  }

  let clipShape = `<rect x="${x}" y="${y}" width="${iw}" height="${ih}"/>`;
  if (shape === "circle") {
    clipShape = `<circle cx="${cx}" cy="${cy}" r="${Math.round(Math.min(iw, ih) / 2)}"/>`;
  } else if (shape === "arch") {
    const r = Math.round(iw / 2);
    clipShape = `<path d="M${x},${y + ih} V${y + r} A${r},${r} 0 0,1 ${x + iw},${y + r} V${y + ih} Z"/>`;
  } else if (shape === "chamfer") {
    const c = Math.round(Math.min(iw, ih) * 0.12);
    clipShape = `<polygon points="${x + c},${y} ${x + iw - c},${y} ${x + iw},${y + c} ${x + iw},${y + ih - c} ${x + iw - c},${y + ih} ${x + c},${y + ih} ${x},${y + ih - c} ${x},${y + c}"/>`;
  }

  const layers: string[] = [`<defs><clipPath id="${clipId}">${clipShape}</clipPath></defs>`];
  layers.push(`<g${transformAttr}>`);

  if (arch === "staggered_paper_stack") {
    layers.push(
      `<rect x="${x + 22}" y="${y + 22}" width="${iw}" height="${ih}" fill="${p.secondary}" fill-opacity="0.65"/>`,
      `<rect x="${x + 11}" y="${y + 11}" width="${iw}" height="${ih}" fill="${p.primary}" fill-opacity="0.82"/>`
    );
  }
  if (arch === "halftone_duo_cutout") {
    layers.push(`<rect x="${x + 16}" y="${y + 16}" width="${iw}" height="${ih}" fill="${p.accent}"/>`);
  }
  if (master.composition.imagePlacement.borderStyle === "polaroid_matte") {
    layers.push(`<rect x="${x - 16}" y="${y - 16}" width="${iw + 32}" height="${ih + 54}" fill="#F8F5EE" stroke="${hexAlpha("#111318", 0.22)}" stroke-width="1.5"/>`);
  }

  if (dataUri) {
    layers.push(
      `<image href="${dataUri}" x="${x}" y="${y}" width="${iw}" height="${ih}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`
    );
  } else {
    layers.push(
      `<rect x="${x}" y="${y}" width="${iw}" height="${ih}" fill="${p.surface}" clip-path="url(#${clipId})"/>`,
      `<line x1="${x}" y1="${y}" x2="${x + iw}" y2="${y + ih}" stroke="${hexAlpha(p.ink, 0.16)}" stroke-width="1.5" clip-path="url(#${clipId})"/>`,
      `<line x1="${x + iw}" y1="${y}" x2="${x}" y2="${y + ih}" stroke="${hexAlpha(p.ink, 0.16)}" stroke-width="1.5" clip-path="url(#${clipId})"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(Math.min(iw, ih) * 0.18)}" fill="none" stroke="${p.accent}" stroke-width="2" clip-path="url(#${clipId})"/>`
    );
  }

  if (master.composition.imagePlacement.borderStyle === "polaroid_matte") {
    layers.push(`<rect x="${cx - 44}" y="${y - 24}" width="88" height="18" fill="${hexAlpha(p.accent, 0.8)}"/>`);
  }
  if (master.composition.imagePlacement.borderStyle === "hairline" && shape !== "none") {
    layers.push(clipShape.replace("/>", ` fill="none" stroke="${hexAlpha(p.ink, 0.35)}" stroke-width="1.5"/>`));
  }
  layers.push(`</g>`);

  const scrim = master.composition.imagePlacement.scrimOverlay;
  if (scrim === "bottom_gradient") {
    layers.push(
      `<defs><linearGradient id="dmScrimB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.bg}" stop-opacity="0.1"/><stop offset="46%" stop-color="${p.bg}" stop-opacity="0.4"/><stop offset="100%" stop-color="${p.bg}" stop-opacity="0.96"/></linearGradient></defs>`,
      `<rect width="${w}" height="${h}" fill="url(#dmScrimB)"/>`
    );
  } else if (scrim === "side_vignette") {
    layers.push(
      `<defs><linearGradient id="dmScrimL" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${p.bg}" stop-opacity="0.96"/><stop offset="56%" stop-color="${p.bg}" stop-opacity="0.72"/><stop offset="100%" stop-color="${p.bg}" stop-opacity="0.15"/></linearGradient></defs>`,
      `<rect width="${w}" height="${h}" fill="url(#dmScrimL)"/>`
    );
  } else if (scrim === "full_subtle" || scrim === "duotone_wash") {
    layers.push(`<rect width="${w}" height="${h}" fill="${p.bg}" fill-opacity="${scrim === "duotone_wash" ? "0.42" : "0.28"}"/>`);
  }

  return layers.join("");
}

function buildTypographySvg(
  master: DesignMasterSpec,
  input: DesignMasterRenderInput,
  slot: ImageSlotGeometry | null,
  p: ReturnType<typeof resolvePaletteForMaster>,
  w: number,
  h: number
): string {
  const ratio = w / h;
  const isWide = ratio > 1.3;
  const arch = master.composition.archetype;
  const padX = Math.round(w * (master.composition.safeAreaPct.left / 100));
  const spineL = arch === "vertical_spine_edition" ? 54 : 0;
  const spineR = arch === "modular_spine_shift" ? 54 : 0;
  const leftX = padX + spineL;
  const rightX = w - padX - spineR;
  const innerW = rightX - leftX;
  const padT = Math.round(h * (master.composition.safeAreaPct.top / 100));
  const padB = Math.round(h * (master.composition.safeAreaPct.bottom / 100));

  const displayFont = resolveFont(master.typography.displayFont);
  const bodyFont = resolveFont(master.typography.bodyFont);
  const monoFont = "DejaVu Sans Mono";

  // Determine exact column width and text anchor so copy NEVER crosses into the artwork slot
  let colLeft = leftX;
  let colRight = rightX;
  let align: "start" | "middle" | "end" =
    master.typography.alignment === "right" ? "end" : master.typography.alignment === "center" ? "middle" : "start";

  const imageOnRight =
    Boolean(slot) &&
    slot!.w < w * 0.7 &&
    slot!.x > leftX + innerW * 0.34 &&
    (isWideSplitArchetype(arch, isWide) ||
      arch === "tonal_circle_specimen" ||
      (isWide && !hasUpperHeadline(master)));

  const imageOnLeft =
    Boolean(slot) &&
    slot!.w < w * 0.55 &&
    slot!.x <= leftX + 36 &&
    (arch === "nocturne_window_inset" ||
      arch === "vertical_note_air" ||
      arch === "void_counterpoint_edge" ||
      arch === "tonal_circle_specimen");

  if (arch === "tonal_circle_specimen" && slot) {
    colLeft = slot.x + slot.w + 28;
    colRight = rightX;
    align = "start";
  } else if (imageOnLeft && slot && arch !== "tonal_circle_specimen") {
    colLeft = slot.x + slot.w + 30;
    colRight = rightX;
    align = "start";
  } else if (usesDarkPrimaryLeftColumn(arch)) {
    colLeft = leftX;
    colRight = slot ? Math.min(slot.x - 28, Math.round(w * 0.44) - 24) : Math.round(w * 0.44) - 24;
    align = "start";
  } else if (imageOnRight && slot && !hasUpperHeadline(master)) {
    colLeft = leftX;
    colRight = Math.max(leftX + 200, slot.x - 28);
    align = "start";
  } else if (arch === "corner_counterweight_anchor") {
    colLeft = leftX;
    colRight = Math.round(w * 0.78);
    align = "start";
  }

  const colW = Math.max(180, colRight - colLeft);
  const textX = align === "end" ? colRight : align === "middle" ? Math.round(colLeft + colW / 2) : colLeft;
  const metrics = computeTextMetrics(master, input, w, h, colW);
  const { headSize, headLines, headLH, subSize, subLines } = metrics;

  // Choose guaranteed high-contrast inks against the ACTUAL surface under each text element
  const onDarkPrimary = usesDarkPrimaryLeftColumn(arch);
  const onInvertedTop = arch === "inverted_dual_polarity";
  const onHorizonDarkBand = arch === "horizon_band_portrait" || arch === "horizon_architectural_bands";
  const topSurface = onInvertedTop ? p.ink : onDarkPrimary ? p.primary : onHorizonDarkBand ? p.primary : p.bg;
  const bodySurface = onInvertedTop ? p.ink : onDarkPrimary ? p.primary : p.bg;

  const headInk = onInvertedTop ? p.bg : onDarkPrimary ? p.primaryInk : p.ink;
  const subInk = onInvertedTop
    ? pickReadableOnBg(p.surface, p.ink, 4.5)
    : onDarkPrimary
    ? p.primaryMutedInk
    : p.mutedInk;
  const eyebrowInk = pickReadableOnBg(p.accent, topSurface, 4.5);

  const eyebrowText = (input.eyebrow || input.artistName || "").toUpperCase();
  const ctaText = (input.ctaText || "").trim();
  const metaText = (input.metadataLine || `${master.family.replace(/_/g, " ").toUpperCase()} · V${master.version}`);

  // Determine headline baseline Y cleanly away from image slot
  let headY = padT + 66;
  if (onInvertedTop) {
    headY = Math.round(h * 0.16);
  } else if (arch === "manifesto_quote_plate" || arch === "monolith_stacked_bands" || arch === "whisper_lyric_void") {
    headY = Math.round((h - metrics.blockH) / 2 - 12);
  } else if (arch === "void_counterpoint_edge") {
    headY = Math.round(padT + 140);
  } else if (arch === "corner_counterweight_anchor") {
    headY = padT + 72;
  } else if (imageOnRight || imageOnLeft) {
    headY = Math.round(padT + (h - padT - padB - 70 - metrics.blockH) * 0.42);
  } else if (hasUpperHeadline(master)) {
    headY = padT + (arch === "ticker_ribbon_frame" ? 76 : 58);
  } else if (master.copyPlacement.headlineSlot === "over_scrim") {
    headY = h - padB - 118 - headLines.length * headLH;
  } else if (slot) {
    const belowSlotY =
      slot.y + slot.h + (master.composition.imagePlacement.borderStyle === "polaroid_matte" ? 60 : 34);
    const maxSafeHeadY = h - padB - 102 - metrics.blockH;
    headY = Math.max(padT + 70, Math.min(belowSlotY, maxSafeHeadY));
  }

  const out: string[] = [];

  // Optional vertical rotated spine label
  if (arch === "vertical_spine_edition") {
    out.push(
      `<text transform="translate(32,${Math.round(h / 2)}) rotate(-90)" font-family="${monoFont}" font-size="14" font-weight="700" fill="${p.accentInk}" text-anchor="middle" letter-spacing="3">${escapeXml(eyebrowText || input.artistName.toUpperCase())}</text>`
    );
  } else if (arch === "modular_spine_shift") {
    out.push(
      `<text transform="translate(${w - 24},${Math.round(h / 2)}) rotate(90)" font-family="${monoFont}" font-size="14" font-weight="700" fill="${p.accentInk}" text-anchor="middle" letter-spacing="3">${escapeXml(eyebrowText || input.artistName.toUpperCase())}</text>`
    );
  }

  // Eyebrow / artist nameplate (shifted below top ticker ribbon when applicable)
  const eyebrowY = arch === "ticker_ribbon_frame" ? padT + 46 : padT + 20;
  out.push(
    `<text x="${textX}" y="${eyebrowY}" font-family="${monoFont}" font-size="16" font-weight="700" fill="${eyebrowInk}" text-anchor="${align}" letter-spacing="2.4">${escapeXml(eyebrowText)}</text>`
  );

  // Subtle waveform strip for minimalist listening masters
  if (arch === "centered_sleeve_waveform" || arch === "linear_player_minimal") {
    const barY = Math.max(padT + 60, headY - 22);
    if (arch === "linear_player_minimal") {
      out.push(
        `<line x1="${colLeft}" y1="${barY}" x2="${colRight}" y2="${barY}" stroke="${hexAlpha(p.ink, 0.25)}" stroke-width="3"/>`,
        `<line x1="${colLeft}" y1="${barY}" x2="${Math.round(colLeft + colW * 0.42)}" y2="${barY}" stroke="${p.accent}" stroke-width="4"/>`,
        `<circle cx="${Math.round(colLeft + colW * 0.42)}" cy="${barY}" r="6" fill="${p.accent}"/>`
      );
    } else {
      const bars = 24;
      const bw = 6;
      const gap = 8;
      const startX = Math.round(colLeft + (colW - bars * (bw + gap)) / 2);
      for (let i = 0; i < bars; i++) {
        const bh = 8 + ((i * 19 + 7) % 22);
        out.push(`<rect x="${startX + i * (bw + gap)}" y="${barY - Math.round(bh / 2)}" width="${bw}" height="${bh}" rx="3" fill="${i < 10 ? p.accent : hexAlpha(p.ink, 0.3)}"/>`);
      }
    }
  }

  // Headline stack
  headLines.forEach((line, idx) => {
    const baseline = headY + idx * headLH + Math.round(headSize * 0.82);
    out.push(
      `<text x="${textX}" y="${baseline}" font-family="${escapeXml(displayFont)}" font-size="${headSize}" font-weight="700" fill="${headInk}" text-anchor="${align}">${escapeXml(line)}</text>`
    );
  });

  // Subline below headline
  const cursorY = headY + headLines.length * headLH + 14;
  subLines.forEach((line, idx) => {
    out.push(
      `<text x="${textX}" y="${cursorY + idx * (subSize + 8) + subSize}" font-family="${escapeXml(bodyFont)}" font-size="${subSize}" fill="${subInk}" text-anchor="${align}">${escapeXml(line)}</text>`
    );
  });

  // Structured ledger line for press_ledger_sheet below headline
  if (arch === "press_ledger_sheet" && slot) {
    const ly = slot.y + slot.h + 26;
    if (ly < h - padB - 90) {
      out.push(
        `<line x1="${leftX}" y1="${ly}" x2="${rightX}" y2="${ly}" stroke="${hexAlpha(p.ink, 0.28)}" stroke-width="1.5"/>`,
        `<text x="${leftX}" y="${ly + 24}" font-family="${monoFont}" font-size="13" fill="${p.mutedInk}">EDITION: PRESS LEDGER</text>`,
        `<text x="${rightX}" y="${ly + 24}" font-family="${monoFont}" font-size="13" fill="${p.mutedInk}" text-anchor="end">ARCHIVE // ${escapeXml(master.id.toUpperCase())}</text>`
      );
    }
  }

  // Footer rule & CTA (guaranteed inside bottom margin and above bottom ticker ribbon)
  const footerY = arch === "ticker_ribbon_frame" ? h - padB - 32 : h - padB - 14;
  const footerInk = onDarkPrimary ? p.primaryMutedInk : p.mutedInk;
  out.push(`<line x1="${leftX}" y1="${footerY - 36}" x2="${rightX}" y2="${footerY - 36}" stroke="${hexAlpha(onDarkPrimary ? p.primaryInk : p.ink, 0.2)}" stroke-width="1.5"/>`);
  out.push(
    `<text x="${leftX}" y="${footerY}" font-family="${monoFont}" font-size="14" fill="${footerInk}" letter-spacing="1.2">${escapeXml(metaText)}</text>`
  );

  if (ctaText) {
    const pillW = Math.min(300, Math.max(158, ctaText.length * 10 + 40));
    const pillX = rightX - pillW;
    const pillY = footerY - 24;
    out.push(
      `<rect x="${pillX}" y="${pillY}" width="${pillW}" height="34" rx="4" fill="${p.accent}"/>`,
      `<text x="${pillX + Math.round(pillW / 2)}" y="${pillY + 22}" font-family="${monoFont}" font-size="13" font-weight="700" fill="${p.accentInk}" text-anchor="middle" letter-spacing="1.2">${escapeXml(ctaText.toUpperCase())}</text>`
    );
  }

  return out.join("");
}

/**
 * Renders any of the 50+ Design Masters to a real multi-format PNG with bounded LRU caching,
 * non-distorting image fitting, explicit unsupported-format rejection, and deterministic QC.
 */
export async function renderDesignMasterPngAsync(input: DesignMasterRenderInput): Promise<DesignMasterRenderResult> {
  const started = Date.now();
  const master = getDesignMasterById(input.templateId);
  if (!master) {
    const err: any = new Error(`Design master "${input.templateId}" not found.`);
    err.statusCode = 404;
    err.code = "TEMPLATE_NOT_FOUND";
    throw err;
  }
  if (!input.allowNonActive && master.status !== "active") {
    const err: any = new Error(
      `Design master "${master.id}" has status "${master.status}" and cannot be rendered for active production.`
    );
    err.statusCode = 409;
    err.code = "TEMPLATE_NOT_ACTIVE";
    throw err;
  }

  const ratio: DesignMasterAspectRatio = input.aspectRatio || master.supportedDimensions[0]?.aspectRatio || "4:5";
  const dimSpec = master.supportedDimensions.find((d) => d.aspectRatio === ratio);
  if (!dimSpec) {
    const supported = master.supportedDimensions.map((d) => d.aspectRatio).join(", ");
    const err: any = new Error(
      `Unsupported format "${ratio}" for design master "${master.id}" (${master.name}). Supported: ${supported}.`
    );
    err.statusCode = 400;
    err.code = "UNSUPPORTED_FORMAT";
    err.supportedFormats = master.supportedDimensions.map((d) => d.aspectRatio);
    throw err;
  }

  const assetHash = input.artistPhotoBuffer
    ? crypto.createHash("sha256").update(input.artistPhotoBuffer).digest("hex").slice(0, 12)
    : input.artworkBuffer
    ? crypto.createHash("sha256").update(input.artworkBuffer).digest("hex").slice(0, 12)
    : "none";

  const cacheKey = crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        v: DESIGN_MASTER_FOUNDATION_VERSION,
        id: master.id,
        tv: master.version,
        ratio,
        artistName: input.artistName,
        headline: input.headline,
        subline: input.subline || "",
        eyebrow: input.eyebrow || "",
        ctaText: input.ctaText || "",
        metadataLine: input.metadataLine || "",
        palette: input.palette,
        identityStatus: input.identityStatus || "fallback_no_approved_identity",
        assetHash,
      })
    )
    .digest("hex");

  if (!input.skipCache && renderCache.has(cacheKey)) {
    const hit = renderCache.get(cacheKey)!;
    cacheStats.hits += 1;
    // Touch LRU position
    renderCache.delete(cacheKey);
    renderCache.set(cacheKey, hit);
    return {
      ...hit,
      cacheHit: true,
      renderDurationMs: Math.max(0, Date.now() - started),
    };
  }

  cacheStats.misses += 1;
  const { width: w, height: h } = STANDARD_DIMENSIONS[ratio];
  const palette = resolvePaletteForMaster(master, input.palette);
  const padX = Math.round(w * (master.composition.safeAreaPct.left / 100));
  const padT = Math.round(h * (master.composition.safeAreaPct.top / 100));
  const upperReserve = hasUpperHeadline(master)
    ? padT + (master.composition.archetype === "ticker_ribbon_frame" ? 76 : 58) +
      computeTextMetrics(master, input, w, h, Math.max(200, w - padX * 2)).blockH
    : undefined;
  const slot = computeImageSlot(master, w, h, upperReserve);

  let usedImageAsset: "artwork" | "artist_photo" | "none" = "none";
  let imageDataUri: string | null = null;
  let sourceBufUsed: Buffer | null = null;

  if (slot) {
    const preferPhoto = master.family === "cinematic_portrait" || master.family === "contemporary_collage";
    const primaryBuf = preferPhoto ? input.artistPhotoBuffer || input.artworkBuffer : input.artworkBuffer || input.artistPhotoBuffer;
    const primaryKind: "artist_photo" | "artwork" = preferPhoto
      ? input.artistPhotoBuffer
        ? "artist_photo"
        : "artwork"
      : input.artworkBuffer
      ? "artwork"
      : "artist_photo";

    if (primaryBuf && primaryBuf.length > 0) {
      const prepared = await prepareImageDataUri(
        primaryBuf,
        slot.w,
        slot.h,
        master.composition.imagePlacement.focalBias
      );
      if (prepared) {
        usedImageAsset = primaryKind;
        imageDataUri = prepared.dataUri;
        sourceBufUsed = primaryBuf;
      }
    }
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    buildBackgroundSvg(master, w, h, palette, slot),
    buildImageLayerSvg(master, slot, imageDataUri, palette, w, h),
    buildFrameOverlaySvg(master, w, h, palette),
    buildTypographySvg(master, input, slot, palette, w, h),
    `</svg>`,
  ].join("");

  const pngBuffer = renderSvgToPngBuffer(svg, w);
  const inspectedOut = inspectCoverImageBuffer(pngBuffer, { declaredMime: "image/png" });
  const actualW = inspectedOut.width || w;
  const actualH = inspectedOut.height || h;
  const sha256 = crypto.createHash("sha256").update(pngBuffer).digest("hex");

  // Run the unified 11-category deterministic production QC gate directly on the rendered export
  const unifiedQc = validateAssetProductionQc({
    templateId: master.id,
    aspectRatio: ratio,
    supportedAspectRatios: master.supportedDimensions.map((d) => d.aspectRatio),
    expectedWidth: w,
    expectedHeight: h,
    renderedBuffer: pngBuffer,
    requiresAsset: false,
    hasAsset: usedImageAsset !== "none",
    sourceAssetBuffer: sourceBufUsed,
    artistName: input.artistName,
    headline: input.headline,
    subline: input.subline,
    maxHeadlineChars: master.typography.maxHeadlineChars,
    maxSublineChars: master.typography.maxSublineChars,
    bgHex: palette.bg,
    inkHex: palette.ink,
    minContrastRatio: master.qcRules.minContrastRatio,
    safeMarginPct: master.composition.safeAreaPct,
  });

  const qcReport: CreativeQualityControlReport = {
    passed: unifiedQc.passed,
    score: unifiedQc.score,
    checkedAt: unifiedQc.checkedAt,
    targetDimensions: { width: w, height: h },
    actualDimensions: { width: actualW, height: actualH },
    contrastRatio: wcagContrastRatio(palette.ink, palette.bg),
    identityLockVerified: input.identityStatus === "approved",
    warningsCount: unifiedQc.warningsCount,
    blockersCount: unifiedQc.blockersCount,
    checks: unifiedQc.checks,
    summary: unifiedQc.summary,
  };

  const elapsed = Math.max(0, Date.now() - started);
  cacheStats.totalRenders += 1;
  cacheStats.totalRenderMs += elapsed;
  cacheStats.lastRenderMs = elapsed;

  const entry: Omit<DesignMasterRenderResult, "cacheHit" | "renderDurationMs"> = {
    templateId: master.id,
    templateVersion: master.version,
    family: master.family,
    archetype: master.composition.archetype,
    aspectRatio: ratio,
    width: actualW,
    height: actualH,
    buffer: pngBuffer,
    sha256,
    sizeBytes: pngBuffer.length,
    rendererUsed: "sharp_resvg",
    usedImageAsset,
    qcReport,
  };

  if (renderCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = renderCache.keys().next().value;
    if (oldestKey) renderCache.delete(oldestKey);
  }
  renderCache.set(cacheKey, entry);

  return {
    ...entry,
    cacheHit: false,
    renderDurationMs: elapsed,
  };
}
