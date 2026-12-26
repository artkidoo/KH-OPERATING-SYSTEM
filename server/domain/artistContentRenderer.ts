import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import {
  escapeXml,
  getBundledFontFamilyForStyle,
  getFilmGrainBuffer,
  renderSvgToPngBuffer,
} from "../audio/serverlessImageRenderer.js";
import { inspectCoverImageBuffer } from "../audio/imageInspector.js";
import { renderArtistContentStudioTemplatePng } from "./artistContentStudio.js";
import { buildBlueprintElements } from "./creativeBrainEngine.js";
import {
  normalizeSafeHex,
  pickContrastSafeInk,
  validateCreativeCompositionQc,
} from "./creativeQualityControl.js";
import {
  getAspectDimensions,
  KEEDOHUB_DESIGN_DNA,
  validateElementCompatibility,
} from "./templateBrainElements.js";
import type {
  ArtistContentStudioAspectRatio,
  ArtistContentStudioThemeMode,
  ContentStudioVisualFamily,
  CreativeBrainCompositionPlan,
  CreativeBrainElementSelection,
  CreativeBrainIdentityState,
  CreativeQualityControlReport,
} from "../../src/types";

export function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) {
        cur = "";
        break;
      }
      cur = w.length > maxChars ? w.slice(0, Math.max(4, maxChars - 1)) + "…" : w;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function drawTextLines(
  x: number,
  y: number,
  lines: string[],
  fontFamily: string,
  fontSize: number,
  lineHeight: number,
  fill: string,
  opts?: {
    anchor?: "start" | "middle" | "end";
    weight?: string;
    italic?: boolean;
    letterSpacing?: number;
    headlineTreatmentId?: string;
    accentColor?: string;
    primaryColor?: string;
    spineLabel?: string;
    spineX?: number;
  }
): string {
  const anchor = opts?.anchor || "start";
  const weight = opts?.weight || (fontFamily.includes("Archivo") ? "400" : "700");
  const styleAttr = opts?.italic ? ` font-style="italic"` : "";
  const spacingAttr = opts?.letterSpacing ? ` letter-spacing="${opts.letterSpacing}"` : "";
  const style = opts?.headlineTreatmentId;

  const rendered = lines
    .map((line, i) => {
      const baseline = y + i * lineHeight + Math.round(fontSize * 0.85);
      const esc = escapeXml(line);
      if (style === "head_outlined_stroke") {
        return `<text x="${x}" y="${baseline}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${weight}"${styleAttr}${spacingAttr} fill="none" stroke="${fill}" stroke-width="2.2" text-anchor="${anchor}">${esc}</text>`;
      }
      if (style === "head_layered_shadow") {
        const shadowColor = opts?.primaryColor || opts?.accentColor || "#222222";
        return (
          `<text x="${x + 4}" y="${baseline + 4}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${weight}"${styleAttr}${spacingAttr} fill="${shadowColor}" fill-opacity="0.72" text-anchor="${anchor}">${esc}</text>` +
          `<text x="${x}" y="${baseline}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${weight}"${styleAttr}${spacingAttr} fill="${fill}" text-anchor="${anchor}">${esc}</text>`
        );
      }
      return `<text x="${x}" y="${baseline}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${weight}"${styleAttr}${spacingAttr} fill="${fill}" text-anchor="${anchor}">${esc}</text>`;
    })
    .join("");

  if (style === "head_vertical_spine" && opts?.spineLabel) {
    const sx = opts.spineX ?? Math.max(28, x - 28);
    const sy = y + Math.max(40, Math.round((lines.length * lineHeight) / 2));
    return (
      rendered +
      `<text transform="translate(${sx},${sy}) rotate(-90)" font-family="DejaVu Sans Mono" font-size="11" font-weight="700" fill="${opts?.accentColor || fill}" fill-opacity="0.82" text-anchor="middle" letter-spacing="3">${escapeXml(opts.spineLabel.slice(0, 26))}</text>`
    );
  }
  return rendered;
}

function renderGraphicTextureSvg(textureId: string, w: number, h: number, ink: string, primary: string): string {
  if (textureId === "tex_blueprint_grid") {
    const lines: string[] = [];
    for (let gx = 120; gx < w; gx += 120) {
      lines.push(`<line x1="${gx}" y1="0" x2="${gx}" y2="${h}" stroke="${ink}" stroke-opacity="0.06" stroke-width="1"/>`);
    }
    for (let gy = 120; gy < h; gy += 120) {
      lines.push(`<line x1="0" y1="${gy}" x2="${w}" y2="${gy}" stroke="${ink}" stroke-opacity="0.06" stroke-width="1"/>`);
    }
    return lines.join("");
  }
  if (textureId === "tex_halftone_dots") {
    const dots: string[] = [];
    for (let dx = w - 260; dx < w - 50; dx += 24) {
      for (let dy = 60; dy < 260; dy += 24) {
        dots.push(`<circle cx="${dx}" cy="${dy}" r="3.2" fill="${primary}" fill-opacity="0.22"/>`);
      }
    }
    return dots.join("");
  }
  if (textureId === "tex_paper_fibers") {
    const fibers: string[] = [];
    for (let fy = 40; fy < h; fy += 64) {
      fibers.push(`<line x1="0" y1="${fy}" x2="${w}" y2="${fy + ((fy % 128 === 0) ? 14 : -10)}" stroke="${ink}" stroke-opacity="0.045" stroke-width="1"/>`);
    }
    return fibers.join("");
  }
  return "";
}

function renderFrameBorderSvg(
  frameId: string,
  w: number,
  h: number,
  primary: string,
  accent: string,
  ink: string
): string {
  if (frameId === "frame_hairline_inset") {
    return (
      `<rect x="44" y="44" width="${w - 88}" height="${h - 88}" fill="none" stroke="${ink}" stroke-opacity="0.22" stroke-width="1.5"/>` +
      `<rect x="0" y="0" width="${w}" height="10" fill="${primary}"/>`
    );
  }
  if (frameId === "frame_dashed_archive") {
    return `<rect x="36" y="36" width="${w - 72}" height="${h - 72}" fill="none" stroke="${ink}" stroke-opacity="0.2" stroke-dasharray="10 8" stroke-width="1.5"/>`;
  }
  if (frameId === "frame_bold_margin") {
    return `<rect x="${w - 22}" y="0" width="22" height="${h}" fill="${accent}"/>`;
  }
  if (frameId === "frame_soft_card") {
    return `<rect x="52" y="52" width="${w - 104}" height="${h - 104}" rx="20" fill="none" stroke="${ink}" stroke-opacity="0.14" stroke-width="1.5"/>`;
  }
  if (frameId === "frame_gallery_double") {
    return (
      `<rect x="32" y="32" width="${w - 64}" height="${h - 64}" fill="none" stroke="${ink}" stroke-opacity="0.2" stroke-width="1.2"/>` +
      `<rect x="44" y="44" width="${w - 88}" height="${h - 88}" fill="none" stroke="${accent}" stroke-opacity="0.34" stroke-width="1"/>`
    );
  }
  return "";
}

function renderDecorativeDetailSvg(
  detailId: string,
  w: number,
  h: number,
  padX: number,
  topSafe: number,
  ink: string,
  primary: string
): string {
  if (detailId === "deco_crop_crosshairs") {
    const cx1 = 44;
    const cx2 = w - 44;
    const cy1 = 44;
    const cy2 = h - 44;
    return [
      `<path d="M${cx1 - 12} ${cy1} H${cx1 + 12} M${cx1} ${cy1 - 12} V${cy1 + 12}" stroke="${ink}" stroke-opacity="0.35" stroke-width="1.5"/>`,
      `<path d="M${cx2 - 12} ${cy1} H${cx2 + 12} M${cx2} ${cy1 - 12} V${cy1 + 12}" stroke="${ink}" stroke-opacity="0.35" stroke-width="1.5"/>`,
      `<path d="M${cx1 - 12} ${cy2} H${cx1 + 12} M${cx1} ${cy2 - 12} V${cy2 + 12}" stroke="${ink}" stroke-opacity="0.35" stroke-width="1.5"/>`,
      `<path d="M${cx2 - 12} ${cy2} H${cx2 + 12} M${cx2} ${cy2 - 12} V${cy2 + 12}" stroke="${ink}" stroke-opacity="0.35" stroke-width="1.5"/>`,
    ].join("");
  }
  if (detailId === "deco_section_numeral") {
    return `<text x="${w - padX}" y="${topSafe + 150}" font-family="Georgia, serif" font-size="136" font-weight="700" fill="${primary}" opacity="0.16" text-anchor="end">01</text>`;
  }
  if (detailId === "deco_archive_index") {
    return (
      `<line x1="26" y1="${topSafe + 40}" x2="26" y2="${h - topSafe - 40}" stroke="${ink}" stroke-opacity="0.18" stroke-width="1"/>` +
      `<text transform="translate(19,${Math.round(h / 2)}) rotate(-90)" font-family="DejaVu Sans Mono" font-size="10" font-weight="700" fill="${ink}" fill-opacity="0.45" text-anchor="middle" letter-spacing="3">ARCHIVE EDITION · KH-02</text>`
    );
  }
  if (detailId === "deco_track_numbering") {
    const marks: string[] = [];
    for (let idx = 0; idx < 4; idx++) {
      const my = topSafe + 220 + idx * 110;
      if (my > h - 220) break;
      marks.push(
        `<text x="${w - 28}" y="${my}" font-family="DejaVu Sans Mono" font-size="10" font-weight="700" fill="${primary}" fill-opacity="0.5" text-anchor="end">0${idx + 1}</text>` +
        `<line x1="${w - 50}" y1="${my - 3}" x2="${w - 34}" y2="${my - 3}" stroke="${ink}" stroke-opacity="0.2" stroke-width="1"/>`
      );
    }
    return marks.join("");
  }
  return "";
}

function renderMusicMotifSvg(
  musicId: string,
  x: number,
  y: number,
  width: number,
  primary: string,
  accent: string,
  ink: string,
  fontMono: string
): string {
  if (musicId === "music_waveform_cadence") {
    const heights = [14, 28, 42, 22, 48, 34, 18, 44, 30, 52, 24, 38, 16, 40, 26, 46, 20, 32, 14];
    const step = Math.max(18, Math.floor(width / heights.length));
    return heights
      .map((bh, idx) => {
        const bx = x + idx * step;
        const fill = idx < 11 ? primary : accent;
        const opacity = idx < 11 ? "1" : "0.35";
        return `<rect x="${bx}" y="${y + (52 - bh)}" width="11" height="${bh}" rx="5.5" fill="${fill}" fill-opacity="${opacity}"/>`;
      })
      .join("");
  }
  if (musicId === "music_vinyl_grooves") {
    const cx = x + width - 54;
    const cy = y + 24;
    return [
      `<circle cx="${cx}" cy="${cy}" r="42" fill="none" stroke="${ink}" stroke-opacity="0.22" stroke-width="1.5"/>`,
      `<circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="${ink}" stroke-opacity="0.16" stroke-width="1.2"/>`,
      `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${primary}" stroke-opacity="0.7" stroke-width="2"/>`,
      `<circle cx="${cx}" cy="${cy}" r="5" fill="${accent}"/>`,
    ].join("");
  }
  if (musicId === "music_daw_timecode") {
    const ticks: string[] = [
      `<line x1="${x}" y1="${y + 24}" x2="${x + width}" y2="${y + 24}" stroke="${ink}" stroke-opacity="0.24" stroke-width="1.5"/>`,
    ];
    for (let tx = x; tx <= x + width - 4; tx += 28) {
      const major = ((tx - x) / 28) % 4 === 0;
      ticks.push(
        `<line x1="${tx}" y1="${major ? y + 10 : y + 16}" x2="${tx}" y2="${y + 24}" stroke="${major ? accent : ink}" stroke-opacity="${major ? 0.85 : 0.3}" stroke-width="${major ? 2 : 1}"/>`
      );
    }
    ticks.push(
      `<text x="${x}" y="${y + 42}" font-family="${escapeXml(fontMono)}" font-size="12" font-weight="700" fill="${accent}" letter-spacing="2">01:04:12  //  STUDIO MASTER</text>`
    );
    return ticks.join("");
  }
  return "";
}

function renderBadgeSvg(
  badgeId: string,
  x: number,
  y: number,
  label: string,
  accent: string,
  ink: string,
  fontMono: string
): string {
  if (badgeId === "badge_edition_stamp") {
    const safe = escapeXml(label.slice(0, 18));
    return (
      `<rect x="${x - 190}" y="${y - 20}" width="190" height="28" rx="4" fill="none" stroke="${accent}" stroke-width="1.5"/>` +
      `<text x="${x - 95}" y="${y - 1}" font-family="${escapeXml(fontMono)}" font-size="12" font-weight="700" fill="${accent}" text-anchor="middle">${safe}</text>`
    );
  }
  if (badgeId === "badge_circular_seal") {
    const cx = x - 34;
    const cy = y - 4;
    const initials = escapeXml(label.slice(0, 3).toUpperCase());
    return (
      `<circle cx="${cx}" cy="${cy}" r="28" fill="none" stroke="${accent}" stroke-width="1.8"/>` +
      `<circle cx="${cx}" cy="${cy}" r="21" fill="none" stroke="${ink}" stroke-opacity="0.25" stroke-width="1" stroke-dasharray="3 3"/>` +
      `<text x="${cx}" y="${cy + 5}" font-family="${escapeXml(fontMono)}" font-size="12" font-weight="700" fill="${ink}" text-anchor="middle">${initials}</text>`
    );
  }
  return "";
}

export interface RenderDirectionArtworkParams {
  visualFamily: ContentStudioVisualFamily;
  aspectRatio: ArtistContentStudioAspectRatio;
  artistName: string;
  genre: string;
  headline: string;
  subline: string;
  ctaText?: string;
  pillarLabel?: string;
  palette: {
    primaryHex: string;
    accentHex: string;
    secondaryHex: string;
    bgHex?: string;
    canvasHex?: string;
    inkHex?: string;
  };
  artistPhotoBuffer?: Buffer | null;
  compositionPlan?: CreativeBrainCompositionPlan;
  elementOverrides?: Partial<CreativeBrainElementSelection>;
  identityState?: CreativeBrainIdentityState;
  approvedIdentityVersionId?: string;
  /** Optional explicit square master export resolution (e.g., 3000 for 3000×3000 vector-scaled export). */
  targetSquareSize?: number;
}

export interface RenderedDirectionArtwork {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: "image/png";
  ext: ".png";
  sha256: string;
  visualFamily: ContentStudioVisualFamily;
  compositionPlan: CreativeBrainCompositionPlan;
  qcReport: CreativeQualityControlReport;
}

/**
 * Proprietary KeedoHub Template Brain Compositional Engine.
 * Renders gallery-grade artwork across all 8 Visual Families and 8 Layout Structures
 * using Sharp + @resvg/resvg-js (100% deterministic, zero external AI dependency).
 */
export async function renderContentStudioDirectionPng(
  params: RenderDirectionArtworkParams
): Promise<RenderedDirectionArtwork> {
  const family = params.compositionPlan?.visualFamily || params.visualFamily || "editorial_luxury";
  const ratio = params.compositionPlan?.aspectRatio || params.aspectRatio || "4:5";
  const { width: w, height: h, padX, topSafe, bottomSafe } = getAspectDimensions(ratio);
  const isSquare = ratio === "1:1";
  const isTall = ratio === "9:16";

  const elements: CreativeBrainElementSelection = params.compositionPlan
    ? buildBlueprintElements(family, ratio, {
        ...params.compositionPlan.elements,
        ...(params.elementOverrides || {}),
      })
    : buildBlueprintElements(family, ratio, params.elementOverrides);

  // Palette uses artist-verified or organic DNA palette (never #FF1E1E corporate red by default)
  const rawPrimary = params.compositionPlan?.palette.primaryHex || params.palette.primaryHex;
  const rawAccent = params.compositionPlan?.palette.accentHex || params.palette.accentHex;
  const rawSecondary = params.compositionPlan?.palette.secondaryHex || params.palette.secondaryHex;
  const rawCanvas =
    params.compositionPlan?.palette.canvasHex || params.palette.canvasHex || params.palette.bgHex;

  const primary = normalizeSafeHex(rawPrimary, "#3E627A");
  const accent = normalizeSafeHex(rawAccent, "#DFB87E");
  const secondary = normalizeSafeHex(rawSecondary, "#222B33");

  let canvas = normalizeSafeHex(rawCanvas, "#0E1015");
  if (elements.paletteBalance === "light_editorial") {
    canvas = "#F3EFE6";
  } else if (elements.paletteBalance === "warm_earth" && !params.compositionPlan?.palette.canvasHex) {
    canvas = "#130F0D";
  }
  const ink =
    params.compositionPlan?.palette.inkHex && elements.paletteBalance !== "light_editorial"
      ? normalizeSafeHex(params.compositionPlan.palette.inkHex, pickContrastSafeInk(canvas))
      : pickContrastSafeInk(canvas, "#111216", "#F5F2EB");
  const mutedInk =
    elements.paletteBalance === "light_editorial" ? "#4A453D" : "#B8B6B0";

  const safeArtist = String(params.artistName || "ARTIST").trim().toUpperCase().slice(0, 28);
  const safeGenre = String(params.genre || "INDEPENDENT MUSIC").trim().toUpperCase().slice(0, 28);
  const headline = String(params.headline || params.artistName || "Studio Edition").trim().slice(0, 120);
  const subline = String(params.subline || "Between releases — staying connected through the music.")
    .trim()
    .slice(0, 220);
  const cta = String(params.ctaText || "LISTEN & CONNECT").trim().toUpperCase().slice(0, 34);
  const pillarTag = String(params.pillarLabel || "ARTIST STUDIO").trim().toUpperCase().slice(0, 24);

  const isHighResMaster3000 =
    ratio === "1:1" &&
    (params.targetSquareSize === 3000 || elements.platformDestination === "master_cover_3000");
  const outW = isHighResMaster3000 ? 3000 : w;
  const outH = isHighResMaster3000 ? 3000 : h;

  const fontDisplay = getBundledFontFamilyForStyle("comic_display");
  const fontSerif = getBundledFontFamilyForStyle("classic_serif");
  const fontMono = getBundledFontFamilyForStyle("mono_street");
  const fontSans = getBundledFontFamilyForStyle("editorial_bold");

  const headlineFont =
    elements.typographySystemId === "typo_brutal_display" ||
    elements.typographySystemId === "typo_outlined_display" ||
    elements.typographySystemId === "typo_layered_poster"
      ? fontDisplay
      : elements.typographySystemId === "typo_modern_sans_mono"
      ? fontSans
      : fontSerif;

  // Derive effective headline styling (allowing typography_system or headline_treatment to drive outlined/layered/vertical)
  const effectiveHeadlineStyle =
    elements.headlineTreatmentId === "head_outlined_stroke" ||
    elements.typographySystemId === "typo_outlined_display"
      ? "head_outlined_stroke"
      : elements.headlineTreatmentId === "head_layered_shadow" ||
        elements.typographySystemId === "typo_layered_poster"
      ? "head_layered_shadow"
      : elements.headlineTreatmentId === "head_vertical_spine" ||
        elements.typographySystemId === "typo_vertical_editorial"
      ? "head_vertical_spine"
      : elements.headlineTreatmentId;

  const headlineScaleMult =
    KEEDOHUB_DESIGN_DNA.typographyHierarchy.scaleMultipliers[elements.headlineScale || "balanced"] || 1.0;
  const scaleHead = (basePx: number) => Math.max(36, Math.round(basePx * headlineScaleMult));

  const layers: OverlayOptions[] = [];
  const bgSvgEls: string[] = [];
  const fgSvgEls: string[] = [];

  let photoSlot: {
    x: number;
    y: number;
    pw: number;
    ph: number;
    cropStyle: string;
    borderColor?: string;
    borderWidth?: number;
    maskShape?: "rect" | "circle" | "arch";
    overlappingPlate?: boolean;
  } | null = null;

  // 1. Background Treatment
  const bgPaperTone = elements.backgroundTreatmentId === "bg_editorial_paper" ? "#EFEAE0" : canvas;
  if (elements.backgroundTreatmentId === "bg_editorial_paper") {
    canvas = bgPaperTone;
  }
  bgSvgEls.push(`<rect width="${w}" height="${h}" fill="${canvas}"/>`);
  if (elements.backgroundTreatmentId === "bg_radial_spotlight") {
    bgSvgEls.push(
      `<defs><radialGradient id="spotGlow" cx="50%" cy="38%" r="64%"><stop offset="0%" stop-color="${primary}" stop-opacity="0.34"/><stop offset="68%" stop-color="${secondary}" stop-opacity="0.48"/><stop offset="100%" stop-color="${canvas}" stop-opacity="1"/></radialGradient></defs>`,
      `<rect width="${w}" height="${h}" fill="url(#spotGlow)"/>`
    );
  } else if (elements.backgroundTreatmentId === "bg_diagonal_split") {
    bgSvgEls.push(
      `<polygon points="0,0 ${Math.round(w * 0.72)},0 ${Math.round(w * 0.28)},${h} 0,${h}" fill="${primary}" fill-opacity="0.92"/>`
    );
  } else if (elements.backgroundTreatmentId === "bg_banded_heritage") {
    bgSvgEls.push(
      `<rect x="0" y="0" width="${w}" height="26" fill="${accent}"/>`,
      `<rect x="0" y="${h - 26}" width="${w}" height="26" fill="${primary}"/>`
    );
  } else if (elements.backgroundTreatmentId === "bg_editorial_paper") {
    bgSvgEls.push(
      `<line x1="${padX - 24}" y1="0" x2="${padX - 24}" y2="${h}" stroke="${primary}" stroke-opacity="0.22" stroke-width="1.5"/>`
    );
  } else if (elements.backgroundTreatmentId === "bg_split_vertical") {
    bgSvgEls.push(
      `<rect x="0" y="0" width="${Math.round(w * 0.44)}" height="${h}" fill="${primary}" fill-opacity="0.88"/>`
    );
  } else if (elements.backgroundTreatmentId === "bg_geometric_strata") {
    bgSvgEls.push(
      `<rect x="0" y="${Math.round(h * 0.14)}" width="${w}" height="${Math.round(h * 0.16)}" fill="${secondary}" fill-opacity="0.35"/>`,
      `<rect x="0" y="${Math.round(h * 0.56)}" width="${w}" height="${Math.round(h * 0.18)}" fill="${primary}" fill-opacity="0.2"/>`
    );
  }

  // 2. Ordered Background Layers (Graphic Texture, Frame Border, Decorative Detail, Geometry)
  const effectiveInk =
    elements.backgroundTreatmentId === "bg_editorial_paper"
      ? "#171412"
      : ink;
  const effectiveMutedInk =
    elements.backgroundTreatmentId === "bg_editorial_paper"
      ? "#4A433B"
      : mutedInk;

  const renderGeometrySvg = () => {
    if (elements.geometricShapeId === "geo_concentric_rings") {
      const cx = Math.round(w * 0.5);
      const cy = Math.round(h * 0.44);
      return (
        `<circle cx="${cx}" cy="${cy}" r="${Math.round(w * 0.34)}" fill="none" stroke="${primary}" stroke-opacity="0.42" stroke-width="2"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${Math.round(w * 0.23)}" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.5"/>`
      );
    }
    if (elements.geometricShapeId === "geo_woven_diamonds") {
      const cy = topSafe + 46;
      const els: string[] = [];
      for (let dx = padX; dx < w - padX; dx += 64) {
        els.push(
          `<polygon points="${dx},${cy - 14} ${dx + 14},${cy} ${dx},${cy + 14} ${dx - 14},${cy}" fill="none" stroke="${accent}" stroke-opacity="0.52" stroke-width="2"/>`
        );
      }
      return els.join("");
    }
    if (elements.geometricShapeId === "geo_bauhaus_blocks") {
      return (
        `<rect x="${w - padX - 180}" y="${topSafe + 40}" width="180" height="18" fill="${accent}"/>` +
        `<rect x="${padX}" y="${h - bottomSafe - 130}" width="64" height="12" fill="${primary}"/>`
      );
    }
    if (elements.geometricShapeId === "geo_abstract_arcs") {
      return (
        `<path d="M${padX} ${Math.round(h * 0.6)} A360 360 0 0 1 ${w - padX} ${Math.round(h * 0.22)}" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="2"/>` +
        `<path d="M${w - padX} ${Math.round(h * 0.78)} A280 280 0 0 1 ${padX} ${Math.round(h * 0.38)}" fill="none" stroke="${primary}" stroke-opacity="0.34" stroke-width="1.5"/>`
      );
    }
    if (elements.geometricShapeId === "geo_editorial_grid_bars") {
      return (
        `<rect x="${padX}" y="${topSafe + 34}" width="84" height="6" fill="${accent}"/>` +
        `<rect x="${w - padX - 84}" y="${topSafe + 34}" width="84" height="6" fill="${primary}"/>`
      );
    }
    return "";
  };

  const layerOrder =
    elements.layerOrder && elements.layerOrder.length > 0
      ? elements.layerOrder
      : KEEDOHUB_DESIGN_DNA.defaultLayerOrder;
  for (const lk of layerOrder) {
    if (lk === "background_geometry") bgSvgEls.push(renderGeometrySvg());
    else if (lk === "graphic_texture") bgSvgEls.push(renderGraphicTextureSvg(elements.graphicTextureId, w, h, effectiveInk, primary));
    else if (lk === "frame_border") bgSvgEls.push(renderFrameBorderSvg(elements.frameBorderId, w, h, primary, accent, effectiveInk));
    else if (lk === "decorative_detail") bgSvgEls.push(renderDecorativeDetailSvg(elements.decorativeDetailId, w, h, padX, topSafe, effectiveInk, primary));
  }

  // 4. Header Artist Nameplate + Accent Monogram + Sticker Badge
  const headerAccentInk =
    elements.backgroundTreatmentId === "bg_editorial_paper" || elements.paletteBalance === "light_editorial"
      ? primary
      : accent;
  if (elements.artistAccentId === "accent_initial_seal") {
    const initials = safeArtist
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0])
      .join("") || "A";
    fgSvgEls.push(
      `<circle cx="${padX + 18}" cy="${topSafe + 10}" r="18" fill="${primary}"/>`,
      `<text x="${padX + 18}" y="${topSafe + 15}" font-family="${escapeXml(fontMono)}" font-size="13" font-weight="700" fill="#FFFFFF" text-anchor="middle">${escapeXml(initials)}</text>`,
      `<text x="${padX + 46}" y="${topSafe + 15}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${headerAccentInk}" letter-spacing="2">${escapeXml(safeArtist)}</text>`
    );
  } else {
    fgSvgEls.push(
      `<text x="${padX}" y="${topSafe + 15}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${headerAccentInk}" letter-spacing="2">${escapeXml(safeArtist)}  //  ${escapeXml(safeGenre)}</text>`
    );
  }
  fgSvgEls.push(
    renderBadgeSvg(elements.stickerBadgeId, w - padX, topSafe + 16, pillarTag, headerAccentInk, effectiveInk, fontMono) ||
      `<text x="${w - padX}" y="${topSafe + 15}" font-family="${escapeXml(fontMono)}" font-size="13" font-weight="700" fill="${effectiveMutedInk}" text-anchor="end">${escapeXml(pillarTag)}</text>`
  );

  const layout = elements.layoutStructureId;
  const allowPhoto =
    Boolean(params.artistPhotoBuffer) &&
    elements.useApprovedPhoto !== false &&
    elements.imageCompositionId !== "img_comp_typographic_void";
  const resolvedMaskShape: "rect" | "circle" | "arch" =
    elements.imageCompositionId === "img_comp_circular_frame"
      ? "circle"
      : elements.imageCompositionId === "img_comp_arch_aperture"
      ? "arch"
      : "rect";
  const overlapPlate = elements.imageCompositionId === "img_comp_overlapping_split";
  const textInk = effectiveInk;
  const textMutedInk = effectiveMutedInk;
  const headlineStyleOpts = {
    headlineTreatmentId: effectiveHeadlineStyle,
    accentColor: accent,
    primaryColor: primary,
    spineLabel: `${safeArtist} · ${pillarTag}`,
    spineX: Math.max(30, padX - 30),
  };

  // 5. Render Chosen Layout Architecture
  if (layout === "split_editorial") {
    fgSvgEls.push(`<line x1="${padX}" y1="${topSafe + 38}" x2="${w - padX}" y2="${topSafe + 38}" stroke="${textInk}" stroke-opacity="0.24" stroke-width="1.5"/>`);
    if (allowPhoto) {
      const pw = isSquare ? 400 : 460;
      const ph = isTall ? 520 : isSquare ? 400 : 480;
      photoSlot = {
        x: w - padX - pw,
        y: topSafe + 68,
        pw,
        ph,
        cropStyle: elements.portraitCropId,
        borderColor: textInk,
        borderWidth: 2,
        maskShape: resolvedMaskShape,
        overlappingPlate: overlapPlate,
      };
      const hSize = scaleHead(isSquare ? 46 : 54);
      const headLines = wrapLines(headline, 13, 4);
      fgSvgEls.push(
        drawTextLines(padX, topSafe + 78, headLines, headlineFont, hSize, Math.round(hSize * 1.14), textInk, headlineStyleOpts),
        `<line x1="${padX}" y1="${topSafe + (isTall ? 640 : 576)}" x2="${w - padX}" y2="${topSafe + (isTall ? 640 : 576)}" stroke="${primary}" stroke-width="4"/>`,
        drawTextLines(padX, topSafe + (isTall ? 672 : 604), wrapLines(subline, 38, 4), fontSans, 24, 34, textMutedInk)
      );
    } else {
      const headLines = wrapLines(headline, 17, 4);
      const headSize = scaleHead(isSquare ? 58 : 66);
      const headY = topSafe + (isTall ? 280 : 185);
      fgSvgEls.push(
        drawTextLines(padX, headY, headLines, headlineFont, headSize, Math.round(headSize * 1.12), textInk, headlineStyleOpts),
        `<line x1="${padX}" y1="${headY + headLines.length * Math.round(headSize * 1.12) + 28}" x2="${padX + 160}" y2="${headY + headLines.length * Math.round(headSize * 1.12) + 28}" stroke="${primary}" stroke-width="5"/>`,
        drawTextLines(padX, headY + headLines.length * Math.round(headSize * 1.12) + 60, wrapLines(subline, 38, 4), fontSans, 26, 38, textMutedInk)
      );
    }
    fgSvgEls.push(
      renderMusicMotifSvg(elements.musicElementId, padX, h - bottomSafe - 134, w - padX * 2, primary, accent, textInk, fontMono)
    );
  } else if (layout === "portrait_aperture") {
    const isFullBleed = elements.imageCompositionId === "img_comp_full_bleed";
    const frameX = isFullBleed ? 0 : padX;
    const frameW = isFullBleed ? w : w - padX * 2;
    const frameY = isFullBleed ? 0 : topSafe + 54;
    const frameH = isFullBleed ? h : isTall ? 920 : isSquare ? 530 : 700;
    if (allowPhoto) {
      photoSlot = {
        x: frameX,
        y: frameY,
        pw: frameW,
        ph: frameH,
        cropStyle: elements.portraitCropId,
        borderColor: isFullBleed ? undefined : textInk,
        borderWidth: isFullBleed ? 0 : 1.5,
        maskShape: isFullBleed ? "rect" : resolvedMaskShape,
        overlappingPlate: !isFullBleed && overlapPlate,
      };
    } else {
      bgSvgEls.push(
        `<rect x="${padX}" y="${topSafe + 54}" width="${w - padX * 2}" height="${isTall ? 920 : isSquare ? 530 : 700}" fill="${secondary}" fill-opacity="0.55" stroke="${textInk}" stroke-opacity="0.16" stroke-width="1.5"/>`
      );
    }
    const scrimY = isFullBleed ? Math.round(h * 0.56) : frameY + frameH - 72;
    const scrimColor = elements.paletteBalance === "light_editorial" ? "rgba(243,239,230,0.92)" : "rgba(11,11,14,0.88)";
    const hSize = scaleHead(isSquare ? 46 : 52);
    const hLH = Math.round(hSize * 1.15);
    const headLines = wrapLines(headline, 20, 3);
    fgSvgEls.push(
      `<rect x="0" y="${scrimY}" width="${w}" height="${h - scrimY}" fill="${scrimColor}"/>`,
      `<line x1="${padX}" y1="${scrimY + 14}" x2="${padX + 100}" y2="${scrimY + 14}" stroke="${primary}" stroke-width="4"/>`,
      drawTextLines(padX, scrimY + 34, headLines, headlineFont, hSize, hLH, textInk, headlineStyleOpts),
      drawTextLines(padX, scrimY + 34 + headLines.length * hLH + 12, wrapLines(subline, 40, 2), fontSans, 22, 30, textMutedInk)
    );
  } else if (layout === "kinetic_poster") {
    const photoSize = isSquare ? 240 : 300;
    if (allowPhoto) {
      photoSlot = {
        x: w - padX - photoSize,
        y: topSafe + 42,
        pw: photoSize,
        ph: photoSize,
        cropStyle: elements.portraitCropId || "crop_monochrome_contrast",
        borderColor: textInk,
        borderWidth: 4,
        maskShape: resolvedMaskShape,
        overlappingPlate: overlapPlate,
      };
    }
    const maxHeadChars = isSquare && allowPhoto ? 18 : 14;
    const headLines = wrapLines(headline.toUpperCase(), maxHeadChars, 4);
    const headSize = scaleHead(isSquare ? (allowPhoto ? 48 : 60) : isTall ? 74 : 64);
    const headLineHeight = Math.round(headSize * 1.06);
    const platePadV = isSquare && allowPhoto ? 34 : 52;
    const plateY = allowPhoto ? topSafe + photoSize + (isSquare ? 58 : 66) : topSafe + (isTall ? 230 : 120);
    const plateH = headLines.length * headLineHeight + platePadV;
    const plateBg = elements.paletteBalance === "light_editorial" || elements.backgroundTreatmentId === "bg_editorial_paper" ? "#111216" : "#0B0B0E";
    const subGap = isSquare && allowPhoto ? 20 : 28;
    const subY = plateY + plateH + subGap;
    const hasMusicMotif = elements.musicElementId !== "music_none";
    const bottomBarrier = hasMusicMotif ? h - bottomSafe - 134 - 24 : h - bottomSafe - 58 - 20;
    const maxSubHeight = isSquare && allowPhoto ? 132 : 148;
    const subH = Math.max(96, Math.min(maxSubHeight, bottomBarrier - subY));
    const maxSubLines = subH >= 126 ? 3 : 2;
    const subFontSize = isSquare && allowPhoto ? 22 : 24;
    const subLineHeight = isSquare && allowPhoto ? 30 : 34;
    fgSvgEls.push(
      `<rect x="${padX - 14}" y="${plateY}" width="${w - padX * 2 + 12}" height="${plateH}" fill="${plateBg}" stroke="${accent}" stroke-width="3"/>`,
      drawTextLines(padX + 16, plateY + Math.round(platePadV / 2), headLines, fontDisplay, headSize, headLineHeight, "#FAFAFA", headlineStyleOpts),
      `<rect x="${padX - 14}" y="${subY}" width="${w - padX * 2 + 12}" height="${subH}" fill="${textInk}"/>`,
      drawTextLines(padX + 14, subY + 20, wrapLines(subline, 36, maxSubLines), fontSans, subFontSize, subLineHeight, canvas),
      renderMusicMotifSvg(elements.musicElementId, padX, h - bottomSafe - 134, w - padX * 2, primary, accent, textInk, fontMono)
    );
  } else if (layout === "archival_collage") {
    for (let sy = 88; sy < h - 88; sy += 72) {
      bgSvgEls.push(`<rect x="14" y="${sy}" width="12" height="28" rx="2" fill="${textInk}" fill-opacity="0.18"/>`);
    }
    const cardW = isSquare ? 420 : 470;
    const cardH = isSquare ? 420 : 500;
    const cardX = w - padX - cardW;
    const cardY = topSafe + 70;
    bgSvgEls.push(
      `<rect x="${cardX - 14}" y="${cardY - 14}" width="${cardW + 28}" height="${cardH + 64}" fill="#F4EFE6"/>`
    );
    if (allowPhoto) {
      photoSlot = {
        x: cardX,
        y: cardY,
        pw: cardW,
        ph: cardH,
        cropStyle: elements.portraitCropId,
        borderColor: "#0B0B0E",
        borderWidth: 2,
        maskShape: resolvedMaskShape,
        overlappingPlate: overlapPlate,
      };
    } else {
      bgSvgEls.push(
        `<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" fill="${primary}"/>`,
        `<text x="${cardX + 24}" y="${cardY + cardH - 36}" font-family="${escapeXml(fontDisplay)}" font-size="60" fill="#0B0B0E" opacity="0.34">SESSION</text>`
      );
    }
    const hSize = scaleHead(48);
    fgSvgEls.push(
      `<rect x="${cardX + cardW / 2 - 74}" y="${cardY - 32}" width="148" height="32" fill="${accent}" opacity="0.9"/>`,
      `<text x="${cardX + 6}" y="${cardY + cardH + 34}" font-family="${escapeXml(fontMono)}" font-size="13" font-weight="700" fill="#0B0B0E">${escapeXml(safeArtist)}  ·  ARCHIVE</text>`,
      drawTextLines(padX, topSafe + 84, wrapLines(headline, allowPhoto || !isTall ? 13 : 16, 4), headlineFont, hSize, Math.round(hSize * 1.16), textInk, headlineStyleOpts),
      `<rect x="${padX}" y="${h - bottomSafe - 245}" width="${w - padX * 2}" height="156" fill="${secondary}" stroke="${textInk}" stroke-opacity="0.22" stroke-width="1.5"/>`,
      drawTextLines(padX + 24, h - bottomSafe - 220, wrapLines(subline, 38, 3), fontSans, 23, 33, "#F5F2EB")
    );
  } else if (layout === "listening_card") {
    const coverSize = isSquare ? 310 : 390;
    const coverX = Math.round((w - coverSize) / 2);
    const coverY = topSafe + (isTall ? 140 : 92);
    if (allowPhoto) {
      photoSlot = {
        x: coverX,
        y: coverY,
        pw: coverSize,
        ph: coverSize,
        cropStyle: elements.portraitCropId,
        borderColor: textInk,
        borderWidth: 2,
        maskShape: resolvedMaskShape,
        overlappingPlate: overlapPlate,
      };
    } else {
      bgSvgEls.push(
        `<rect x="${coverX}" y="${coverY}" width="${coverSize}" height="${coverSize}" rx="12" fill="${secondary}" stroke="${primary}" stroke-width="2"/>`,
        `<circle cx="${w / 2}" cy="${coverY + coverSize / 2}" r="${Math.round(coverSize * 0.34)}" fill="none" stroke="${textInk}" stroke-opacity="0.24" stroke-width="2"/>`,
        `<circle cx="${w / 2}" cy="${coverY + coverSize / 2}" r="${Math.round(coverSize * 0.14)}" fill="${primary}"/>`
      );
    }
    const headY = coverY + coverSize + 40;
    const headLines = wrapLines(headline, 24, 3);
    const hSize = scaleHead(44);
    const hLH = Math.round(hSize * 1.18);
    const motifY = headY + headLines.length * hLH + 24;
    fgSvgEls.push(
      drawTextLines(w / 2, headY, headLines, headlineFont, hSize, hLH, textInk, { ...headlineStyleOpts, anchor: "middle" }),
      renderMusicMotifSvg(
        elements.musicElementId === "music_none" ? "music_waveform_cadence" : elements.musicElementId,
        padX + 48,
        motifY,
        w - (padX + 48) * 2,
        primary,
        accent,
        textInk,
        fontMono
      ),
      drawTextLines(w / 2, motifY + 76, wrapLines(subline, 38, 3), fontSans, 22, 32, textMutedInk, { anchor: "middle" })
    );
  } else if (layout === "woven_horizon") {
    if (allowPhoto) {
      const pw = isSquare ? 400 : 490;
      const ph = isTall ? 540 : 400;
      photoSlot = {
        x: Math.round((w - pw) / 2),
        y: topSafe + 86,
        pw,
        ph,
        cropStyle: elements.portraitCropId,
        borderColor: accent,
        borderWidth: 4,
        maskShape: resolvedMaskShape,
        overlappingPlate: overlapPlate,
      };
    } else {
      const ry = topSafe + 98;
      bgSvgEls.push(
        `<circle cx="${w / 2}" cy="${ry + 160}" r="154" fill="${primary}" opacity="0.25"/>`,
        `<circle cx="${w / 2}" cy="${ry + 160}" r="110" fill="none" stroke="${accent}" stroke-width="3"/>`
      );
    }
    const headY = allowPhoto ? topSafe + (isTall ? 680 : 532) : topSafe + (isTall ? 510 : 416);
    const headLines = wrapLines(headline.toUpperCase(), 18, 3);
    const hSize = scaleHead(isSquare ? 50 : 58);
    const hLH = Math.round(hSize * 1.12);
    fgSvgEls.push(
      drawTextLines(padX, headY, headLines, headlineFont, hSize, hLH, textInk, headlineStyleOpts),
      `<line x1="${padX}" y1="${headY + headLines.length * hLH + 18}" x2="${padX + 180}" y2="${headY + headLines.length * hLH + 18}" stroke="${accent}" stroke-width="5"/>`,
      drawTextLines(padX, headY + headLines.length * hLH + 42, wrapLines(subline, 38, 3), fontSans, 24, 34, textMutedInk)
    );
  } else if (layout === "experimental_modular") {
    const modX = padX;
    const modY = topSafe + 72;
    const modW = w - padX * 2;
    const modH = isTall ? 720 : isSquare ? 420 : 540;
    if (allowPhoto) {
      photoSlot = {
        x: modX + 80,
        y: modY,
        pw: modW - 80,
        ph: modH,
        cropStyle: elements.portraitCropId,
        borderColor: accent,
        borderWidth: 2,
        maskShape: resolvedMaskShape,
        overlappingPlate: overlapPlate,
      };
    } else {
      bgSvgEls.push(
        `<rect x="${modX + 70}" y="${modY}" width="${modW - 70}" height="${modH}" fill="${secondary}" stroke="${primary}" stroke-width="2"/>`,
        `<circle cx="${modX + 70 + (modW - 70) * 0.55}" cy="${modY + modH * 0.5}" r="${Math.round(modH * 0.34)}" fill="${primary}" fill-opacity="0.34"/>`,
        `<circle cx="${modX + 70 + (modW - 70) * 0.55}" cy="${modY + modH * 0.5}" r="${Math.round(modH * 0.18)}" fill="none" stroke="${accent}" stroke-width="3"/>`
      );
    }
    fgSvgEls.push(
      `<rect x="${modX}" y="${modY}" width="54" height="${modH}" fill="${primary}"/>`,
      `<text x="${modX + 27}" y="${modY + 52}" font-family="${escapeXml(fontMono)}" font-size="16" font-weight="700" fill="#FFFFFF" text-anchor="middle">01</text>`,
      `<text x="${modX + 27}" y="${modY + modH - 24}" font-family="${escapeXml(fontMono)}" font-size="12" font-weight="700" fill="#FFFFFF" text-anchor="middle">${escapeXml(ratio)}</text>`
    );
    const scrimY = modY + modH + 28;
    const hSize = scaleHead(isSquare ? 48 : 56);
    const hLH = Math.round(hSize * 1.15);
    const headLines = wrapLines(headline, 20, 3);
    fgSvgEls.push(
      drawTextLines(padX, scrimY, headLines, headlineFont, hSize, hLH, textInk, headlineStyleOpts),
      drawTextLines(padX, scrimY + headLines.length * hLH + 14, wrapLines(subline, 40, 2), fontSans, 22, 32, textMutedInk),
      renderMusicMotifSvg(elements.musicElementId, padX, h - bottomSafe - 134, w - padX * 2, primary, accent, textInk, fontMono)
    );
  } else {
    // type_column_promo: Pure typographic architectural promo layout
    const headLines = wrapLines(headline.toUpperCase(), 14, 5);
    const headSize = scaleHead(isSquare ? 64 : isTall ? 78 : 70);
    const hLH = Math.round(headSize * 1.08);
    const headY = topSafe + (isTall ? 150 : 96);
    fgSvgEls.push(
      `<line x1="${padX}" y1="${topSafe + 42}" x2="${w - padX}" y2="${topSafe + 42}" stroke="${textInk}" stroke-opacity="0.25" stroke-width="1.5"/>`,
      `<rect x="${padX}" y="${headY - 12}" width="12" height="${headLines.length * hLH}" fill="${primary}"/>`,
      drawTextLines(padX + 30, headY, headLines, headlineFont, headSize, hLH, textInk, headlineStyleOpts),
      `<line x1="${padX}" y1="${headY + headLines.length * hLH + 28}" x2="${w - padX}" y2="${headY + headLines.length * hLH + 28}" stroke="${accent}" stroke-width="3"/>`,
      drawTextLines(
        padX,
        headY + headLines.length * hLH + 56,
        wrapLines(subline, 38, 4),
        fontSans,
        26,
        38,
        textMutedInk
      ),
      renderMusicMotifSvg(elements.musicElementId, padX, h - bottomSafe - 142, w - padX * 2, primary, accent, textInk, fontMono)
    );
  }

  // 6. CTA Block Rendering (paper/light-safe accent selection)
  const ctaAccentInk =
    elements.backgroundTreatmentId === "bg_editorial_paper" || elements.paletteBalance === "light_editorial"
      ? primary
      : accent;
  if (elements.ctaBlockId === "cta_solid_plaque") {
    const plaqueFill = elements.backgroundTreatmentId === "bg_editorial_paper" ? primary : accent;
    const plaqueTextColor = pickContrastSafeInk(plaqueFill, "#0E1015", "#FFFFFF");
    fgSvgEls.push(
      `<rect x="${padX}" y="${h - bottomSafe - 58}" width="380" height="48" rx="4" fill="${plaqueFill}"/>`,
      `<text x="${padX + 22}" y="${h - bottomSafe - 28}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="${plaqueTextColor}">${escapeXml(cta)}  &gt;</text>`
    );
  } else if (elements.ctaBlockId === "cta_centered_caption") {
    fgSvgEls.push(
      `<text x="${w / 2}" y="${h - bottomSafe - 26}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="${ctaAccentInk}" text-anchor="middle">${escapeXml(cta)}</text>`
    );
  } else {
    fgSvgEls.push(
      `<line x1="${padX}" y1="${h - bottomSafe - 58}" x2="${w - padX}" y2="${h - bottomSafe - 58}" stroke="${textInk}" stroke-opacity="0.2" stroke-width="1.5"/>`,
      `<text x="${padX}" y="${h - bottomSafe - 24}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="${ctaAccentInk}">${escapeXml(safeGenre)}  ·  ${escapeXml(cta)}</text>`
    );
  }

  const baseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bgSvgEls.join("")}</svg>`;
  const basePng = renderSvgToPngBuffer(baseSvg, outW);

  // Optional image-led blurred backdrop layer (bg_image_backdrop) beneath foreground typography
  if (elements.backgroundTreatmentId === "bg_image_backdrop" && params.artistPhotoBuffer) {
    const backdropBuf = await sharp(params.artistPhotoBuffer, { failOn: "none" })
      .rotate()
      .resize(outW, outH, { fit: "cover", position: elements.photoFocalPosition || "centre" })
      .blur(22)
      .modulate({ brightness: 0.42, saturation: 0.78 })
      .png()
      .toBuffer();
    layers.push({ input: backdropBuf, left: 0, top: 0 });
  }

  const scaleRatio = outW / w;
  if (photoSlot && params.artistPhotoBuffer) {
    const px = Math.round(photoSlot.x * scaleRatio);
    const py = Math.round(photoSlot.y * scaleRatio);
    const pw = Math.round(photoSlot.pw * scaleRatio);
    const ph = Math.round(photoSlot.ph * scaleRatio);
    const focalPos = elements.photoFocalPosition || "centre";
    const sharpPos =
      focalPos === "top"
        ? "top"
        : focalPos === "bottom"
        ? "bottom"
        : focalPos === "left"
        ? "left"
        : focalPos === "right"
        ? "right"
        : focalPos === "attention"
        ? sharp.strategy.attention
        : "centre";

    const croppedPhoto = await sharp(params.artistPhotoBuffer, { failOn: "none" })
      .rotate()
      .resize(pw, ph, {
        fit: "cover",
        position: sharpPos,
        kernel: sharp.kernel.lanczos3,
      })
      .toBuffer();

    let finalPhoto: Buffer;
    if (photoSlot.cropStyle === "crop_monochrome_contrast") {
      finalPhoto = await sharp(croppedPhoto).grayscale().linear(1.22, -14).png().toBuffer();
    } else if (photoSlot.cropStyle === "crop_true_duotone") {
      // True two-tone print duotone mapped to artist palette (shadows -> secondary, highlights -> primary/accent blend)
      const pHex = primary.slice(1);
      const sHex = secondary.slice(1);
      const pR = parseInt(pHex.slice(0, 2), 16), pG = parseInt(pHex.slice(2, 4), 16), pB = parseInt(pHex.slice(4, 6), 16);
      const sR = parseInt(sHex.slice(0, 2), 16), sG = parseInt(sHex.slice(2, 4), 16), sB = parseInt(sHex.slice(4, 6), 16);
      const aHex = accent.slice(1);
      const aR = parseInt(aHex.slice(0, 2), 16), aG = parseInt(aHex.slice(2, 4), 16), aB = parseInt(aHex.slice(4, 6), 16);
      const hiR = Math.round(pR * 0.45 + aR * 0.55);
      const hiG = Math.round(pG * 0.45 + aG * 0.55);
      const hiB = Math.round(pB * 0.45 + aB * 0.55);
      const { data: grayRaw, info: gInfo } = await sharp(croppedPhoto).grayscale().raw().toBuffer({ resolveWithObject: true });
      const rgbOut = Buffer.alloc(gInfo.width * gInfo.height * 3);
      for (let i = 0; i < gInfo.width * gInfo.height; i++) {
        const t = grayRaw[i * gInfo.channels] / 255;
        rgbOut[i * 3] = Math.round(sR + (hiR - sR) * t);
        rgbOut[i * 3 + 1] = Math.round(sG + (hiG - sG) * t);
        rgbOut[i * 3 + 2] = Math.round(sB + (hiB - sB) * t);
      }
      finalPhoto = await sharp(rgbOut, { raw: { width: gInfo.width, height: gInfo.height, channels: 3 } }).png().toBuffer();
    } else if (photoSlot.cropStyle === "crop_editorial_warm") {
      finalPhoto = await sharp(croppedPhoto).modulate({ saturation: 0.78, brightness: 0.96 }).linear(0.95, 10).png().toBuffer();
    } else if (photoSlot.cropStyle === "crop_duotone_tint") {
      finalPhoto = await sharp(croppedPhoto).modulate({ saturation: 0.9, brightness: 0.98 }).png().toBuffer();
    } else {
      finalPhoto = await sharp(croppedPhoto).modulate({ saturation: 1.06 }).png().toBuffer();
    }

    // Optional overlapping offset backing plate
    if (photoSlot.overlappingPlate) {
      const off = Math.round(14 * scaleRatio);
      const plateSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}"><rect x="${photoSlot.x + Math.round(off / scaleRatio)}" y="${photoSlot.y + Math.round(off / scaleRatio)}" width="${photoSlot.pw}" height="${photoSlot.ph}" fill="${accent}" fill-opacity="0.72"/></svg>`;
      layers.push({ input: renderSvgToPngBuffer(plateSvg, outW), left: 0, top: 0 });
    }

    // Apply SVG shape masks for circle and arch frames cleanly
    if (photoSlot.maskShape === "circle") {
      const cx = Math.round(pw / 2);
      const cy = Math.round(ph / 2);
      const r = Math.floor(Math.min(pw, ph) / 2);
      const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF"/></svg>`;
      finalPhoto = await sharp(finalPhoto).ensureAlpha().composite([{ input: Buffer.from(maskSvg), blend: "dest-in" }]).png().toBuffer();
    } else if (photoSlot.maskShape === "arch") {
      const r = Math.floor(pw / 2);
      const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><path d="M0 ${ph} V${r} A${r} ${r} 0 0 1 ${pw} ${r} V${ph} Z" fill="#FFFFFF"/></svg>`;
      finalPhoto = await sharp(finalPhoto).ensureAlpha().composite([{ input: Buffer.from(maskSvg), blend: "dest-in" }]).png().toBuffer();
    }

    layers.push({ input: finalPhoto, left: px, top: py });
    if (photoSlot.borderWidth && photoSlot.borderColor) {
      let shapeEl = `<rect x="${photoSlot.x}" y="${photoSlot.y}" width="${photoSlot.pw}" height="${photoSlot.ph}" fill="none" stroke="${photoSlot.borderColor}" stroke-width="${photoSlot.borderWidth}"/>`;
      if (photoSlot.maskShape === "circle") {
        const r = Math.min(photoSlot.pw, photoSlot.ph) / 2;
        shapeEl = `<circle cx="${photoSlot.x + photoSlot.pw / 2}" cy="${photoSlot.y + photoSlot.ph / 2}" r="${r}" fill="none" stroke="${photoSlot.borderColor}" stroke-width="${photoSlot.borderWidth}"/>`;
      } else if (photoSlot.maskShape === "arch") {
        const r = photoSlot.pw / 2;
        shapeEl = `<path d="M${photoSlot.x} ${photoSlot.y + photoSlot.ph} V${photoSlot.y + r} A${r} ${r} 0 0 1 ${photoSlot.x + photoSlot.pw} ${photoSlot.y + r} V${photoSlot.y + photoSlot.ph} Z" fill="none" stroke="${photoSlot.borderColor}" stroke-width="${photoSlot.borderWidth}"/>`;
      }
      const borderSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}">${shapeEl}</svg>`;
      layers.push({ input: renderSvgToPngBuffer(borderSvg, outW), left: 0, top: 0 });
    }
  }

  if (fgSvgEls.length > 0) {
    const fgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}">${fgSvgEls.join("")}</svg>`;
    layers.push({ input: renderSvgToPngBuffer(fgSvg, outW), left: 0, top: 0 });
  }

  if (elements.graphicTextureId === "tex_film_grain" || !elements.graphicTextureId) {
    const grain = await getFilmGrainBuffer(256);
    layers.push({ input: grain, tile: true, blend: "overlay" });
  }

  const outBuf = await sharp(basePng)
    .composite(layers)
    .png({ compressionLevel: 6 })
    .toBuffer();

  const inspected = inspectCoverImageBuffer(outBuf, { declaredMime: "image/png" });
  if (!inspected.ok || !inspected.width || !inspected.height) {
    throw new Error(inspected.technicalErrors[0] || "Rendered Studio artwork failed binary verification.");
  }

  const resolvedPlan: CreativeBrainCompositionPlan = params.compositionPlan
    ? {
        ...params.compositionPlan,
        visualFamily: family,
        aspectRatio: ratio,
        elements,
        palette: { primaryHex: primary, secondaryHex: secondary, accentHex: accent, canvasHex: canvas, inkHex: textInk },
      }
    : {
        id: `cbplan_render_${Date.now().toString(36)}`,
        variationIndex: 1,
        title: family.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        rationale: "Deterministic Template Brain render.",
        visualFamily: family,
        aspectRatio: ratio,
        identityState: params.identityState || "pending_identity",
        ...(params.approvedIdentityVersionId ? { approvedIdentityVersionId: params.approvedIdentityVersionId } : {}),
        elements,
        palette: { primaryHex: primary, secondaryHex: secondary, accentHex: accent, canvasHex: canvas, inkHex: textInk },
        diversityKey: `${family}:${elements.layoutStructureId}:${elements.typographySystemId}:${elements.headlineTreatmentId}:${elements.backgroundTreatmentId}:${elements.paletteBalance}`,
      };

  const qcReport = validateCreativeCompositionQc({
    aspectRatio: ratio,
    targetDimensions: { width: outW, height: outH },
    plan: resolvedPlan,
    identityState: params.identityState || resolvedPlan.identityState,
    approvedIdentityVersionId: params.approvedIdentityVersionId || resolvedPlan.approvedIdentityVersionId,
    artistName: safeArtist,
    headline,
    subline,
    ctaText: cta,
    hasArtistPhoto: allowPhoto,
    artistPhotoBuffer: allowPhoto ? params.artistPhotoBuffer : null,
    photoSlotDimensions: photoSlot ? { width: photoSlot.pw, height: photoSlot.ph } : undefined,
    renderedBuffer: outBuf,
  });

  const compatWarnings = validateElementCompatibility(elements, {
    hasPhoto: Boolean(params.artistPhotoBuffer),
    family,
    aspectRatio: ratio,
  });
  if (compatWarnings.length > 0) {
    qcReport.warningsCount += compatWarnings.length;
    for (const msg of compatWarnings) {
      qcReport.checks.push({
        id: `qc_compat_${qcReport.checks.length}`,
        category: "bounds",
        label: "Element Compatibility",
        status: "warn",
        detail: msg,
      });
    }
  }

  resolvedPlan.qcSummary = qcReport;

  return {
    buffer: outBuf,
    width: inspected.width,
    height: inspected.height,
    mimeType: "image/png",
    ext: ".png",
    sha256: inspected.sha256 || crypto.createHash("sha256").update(outBuf).digest("hex"),
    visualFamily: family,
    compositionPlan: resolvedPlan,
    qcReport,
  };
}

/**
 * Generates a compact 360px JPEG thumbnail Data URI for rapid Admin variation comparison
 * completely offline using Template Brain + Sharp.
 */
export async function renderCreativeBrainPlanPreviewDataUri(params: {
  plan: CreativeBrainCompositionPlan;
  artistName: string;
  genre: string;
  headline: string;
  subline: string;
  ctaText?: string;
  pillarLabel?: string;
  artistPhotoBuffer?: Buffer | null;
}): Promise<{ previewDataUri: string; qcReport: CreativeQualityControlReport }> {
  const rendered = await renderContentStudioDirectionPng({
    visualFamily: params.plan.visualFamily,
    aspectRatio: params.plan.aspectRatio,
    artistName: params.artistName,
    genre: params.genre,
    headline: params.headline,
    subline: params.subline,
    ctaText: params.ctaText,
    pillarLabel: params.pillarLabel,
    palette: params.plan.palette,
    artistPhotoBuffer: params.artistPhotoBuffer,
    compositionPlan: params.plan,
    identityState: params.plan.identityState,
    approvedIdentityVersionId: params.plan.approvedIdentityVersionId,
  });

  const thumbBuf = await sharp(rendered.buffer)
    .resize(360, null, { fit: "inside" })
    .jpeg({ quality: 82 })
    .toBuffer();

  return {
    previewDataUri: `data:image/jpeg;base64,${thumbBuf.toString("base64")}`,
    qcReport: rendered.qcReport,
  };
}

/**
 * Secondary fallback adapter allowing Admin operators to optionally render
 * one of the 16 legacy Studio templates as a non-release Content Studio 2.0 deliverable.
 */
export async function renderSecondaryStudioTemplateForItem(params: {
  templateKey: string;
  aspectRatio: ArtistContentStudioAspectRatio;
  themeMode?: ArtistContentStudioThemeMode;
  artistName: string;
  genre: string;
  headline: string;
  subline: string;
  ctaText?: string;
  palette: {
    primaryHex: string;
    accentHex: string;
    secondaryHex: string;
    bgHex?: string;
  };
  artistPhotoBuffer?: Buffer | null;
}): Promise<{ buffer: Buffer; width: number; height: number; mimeType: "image/png"; ext: ".png"; sha256: string }> {
  let tmpPhotoPath: string | null = null;
  try {
    if (params.artistPhotoBuffer) {
      tmpPhotoPath = path.join(os.tmpdir(), `kh_studio2_photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`);
      const norm = await sharp(params.artistPhotoBuffer).png().toBuffer();
      fs.writeFileSync(tmpPhotoPath, norm);
    }

    const rendered = await renderArtistContentStudioTemplatePng({
      templateKey: params.templateKey,
      artistName: params.artistName,
      genre: params.genre,
      aspectRatio: params.aspectRatio,
      themeMode: params.themeMode || "dna",
      dnaPalette: params.palette,
      customFields: {
        headline: params.headline,
        subline: params.subline,
        cta: params.ctaText || "ARTIST CONTENT STUDIO",
      },
      artistPhotoPath: tmpPhotoPath,
    });

    const sha256 = crypto.createHash("sha256").update(rendered.buffer).digest("hex");
    return {
      buffer: rendered.buffer,
      width: rendered.width,
      height: rendered.height,
      mimeType: "image/png",
      ext: ".png",
      sha256,
    };
  } finally {
    if (tmpPhotoPath && fs.existsSync(tmpPhotoPath)) {
      try {
        fs.unlinkSync(tmpPhotoPath);
      } catch {
        /* ignore */
      }
    }
  }
}
