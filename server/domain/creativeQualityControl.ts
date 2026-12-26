import { inspectCoverImageBuffer } from "../audio/imageInspector";
import { getAspectDimensions, KEEDOHUB_DESIGN_DNA } from "./templateBrainElements";
import type {
  ArtistContentStudioAspectRatio,
  CreativeBrainCompositionPlan,
  CreativeBrainIdentityState,
  CreativeQualityControlCheck,
  CreativeQualityControlReport,
} from "../../src/types";

export function normalizeSafeHex(hex: unknown, fallback = "#2F4858"): string {
  const s = String(hex || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const r = s[1];
    const g = s[2];
    const b = s[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeSafeHex(hex, "#0B0B0E").slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function wcagContrastRatio(hexA: string, hexB: string): number {
  const l1 = hexRelativeLuminance(hexA);
  const l2 = hexRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function pickContrastSafeInk(
  backgroundHex: string,
  preferredDark = "#0E1015",
  preferredLight = "#F6F3EC"
): string {
  const darkRatio = wcagContrastRatio(preferredDark, backgroundHex);
  const lightRatio = wcagContrastRatio(preferredLight, backgroundHex);
  return lightRatio >= darkRatio ? normalizeSafeHex(preferredLight) : normalizeSafeHex(preferredDark);
}

export interface CreativeElementBox {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Optional layer group where intentional overlap is permitted (e.g. photo beneath scrim). */
  allowOverlapWith?: string[];
}

export interface CreativeQcValidationInput {
  aspectRatio?: ArtistContentStudioAspectRatio;
  targetDimensions?: { width: number; height: number };
  plan?: CreativeBrainCompositionPlan;
  identityState: CreativeBrainIdentityState;
  approvedIdentityVersionId?: string | null;
  unapprovedIdentityTokens?: string[];
  artistName?: string;
  headline?: string;
  subline?: string;
  ctaText?: string;
  hasArtistPhoto?: boolean;
  artistPhotoBuffer?: Buffer | null;
  renderedBuffer?: Buffer | null;
  /** Optional explicit element bounding boxes for overlap/bounds verification. */
  elementBoxes?: CreativeElementBox[];
  /** Optional explicit headline/subline sizes (px) for hierarchy ratio check. */
  typographyMetrics?: { headlineFontSizePx: number; sublineFontSizePx: number };
  /** Optional photo slot dimensions (px) for aspect-ratio crop check. */
  photoSlotDimensions?: { width: number; height: number };
}

function countWrappedLines(text: string, maxChars: number, maxLines: number): number {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return 0;
  const words = clean.split(" ");
  let lines = 0;
  let cur = "";
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur) lines++;
      if (lines >= maxLines) {
        cur = "";
        break;
      }
      cur = w.length > maxChars ? w.slice(0, Math.max(4, maxChars - 1)) + "…" : w;
    }
  }
  if (cur && lines < maxLines) lines++;
  return Math.max(1, lines);
}

/**
 * Computes exact layout element bounding boxes matching `server/domain/artistContentRenderer.ts`
 * so `qc_bounds` performs genuine AABB overlap and canvas-overflow checks.
 */
export function computeLayoutBoundingBoxes(params: {
  aspectRatio: ArtistContentStudioAspectRatio;
  layoutStructureId: string;
  musicElementId?: string;
  imageCompositionId?: string;
  headline: string;
  subline: string;
  hasArtistPhoto: boolean;
  headlineScale?: "compact" | "balanced" | "display";
}): CreativeElementBox[] {
  const { aspectRatio: ratio, layoutStructureId: layout } = params;
  const { width: w, height: h, padX, topSafe, bottomSafe } = getAspectDimensions(ratio);
  const isSquare = ratio === "1:1";
  const isTall = ratio === "9:16";
  const allowPhoto = params.hasArtistPhoto && params.imageCompositionId !== "img_comp_typographic_void";
  const hasMusic = (params.musicElementId || "music_none") !== "music_none";
  const contentW = w - padX * 2;
  const boxes: CreativeElementBox[] = [
    { id: "header", label: "Header Nameplate", x: padX, y: topSafe - 8, width: contentW, height: 34 },
    { id: "cta", label: "CTA Footer", x: padX, y: h - bottomSafe - 58, width: contentW, height: 48 },
  ];

  const pushMusicMotif = (y: number) => {
    if (hasMusic) {
      boxes.push({ id: "music_motif", label: "Music Motif", x: padX, y, width: contentW, height: 52 });
    }
  };

  if (layout === "split_editorial") {
    if (allowPhoto) {
      const pw = isSquare ? 400 : 460;
      const ph = isTall ? 520 : isSquare ? 400 : 480;
      const headLines = countWrappedLines(params.headline, 13, 4);
      const headLH = isSquare ? 54 : 62;
      boxes.push(
        { id: "photo", label: "Artist Photo", x: w - padX - pw, y: topSafe + 68, width: pw, height: ph },
        { id: "headline", label: "Headline", x: padX, y: topSafe + 78, width: contentW - pw - 24, height: headLines * headLH },
        {
          id: "subline",
          label: "Subline",
          x: padX,
          y: topSafe + (isTall ? 672 : 604),
          width: contentW,
          height: countWrappedLines(params.subline, 38, 4) * 34,
        }
      );
    } else {
      const headSize = isSquare ? 58 : 66;
      const headLH = Math.round(headSize * 1.12);
      const headLines = countWrappedLines(params.headline, 17, 4);
      const headY = topSafe + (isTall ? 280 : 185);
      boxes.push(
        { id: "headline", label: "Headline", x: padX, y: headY, width: contentW, height: headLines * headLH },
        {
          id: "subline",
          label: "Subline",
          x: padX,
          y: headY + headLines * headLH + 60,
          width: contentW,
          height: countWrappedLines(params.subline, 38, 4) * 38,
        }
      );
    }
    pushMusicMotif(h - bottomSafe - 134);
  } else if (layout === "portrait_aperture") {
    const frameY = topSafe + 54;
    const frameH = isTall ? 920 : isSquare ? 530 : 700;
    const scrimY = frameY + frameH - 72;
    const headLH = isSquare ? 54 : 60;
    const headLines = countWrappedLines(params.headline, 20, 3);
    boxes.push(
      {
        id: "photo",
        label: "Portrait Aperture",
        x: padX,
        y: frameY,
        width: contentW,
        height: frameH,
        allowOverlapWith: ["headline", "subline"], // Intentional lower tonal scrim overlay
      },
      {
        id: "headline",
        label: "Headline",
        x: padX,
        y: scrimY + 34,
        width: contentW,
        height: headLines * headLH,
        allowOverlapWith: ["photo"],
      },
      {
        id: "subline",
        label: "Subline",
        x: padX,
        y: scrimY + 34 + headLines * headLH + 12,
        width: contentW,
        height: countWrappedLines(params.subline, 40, 2) * 30,
        allowOverlapWith: ["photo"],
      }
    );
  } else if (layout === "kinetic_poster") {
    const photoSize = isSquare ? 240 : 300;
    if (allowPhoto) {
      boxes.push({ id: "photo", label: "Artist Photo", x: w - padX - photoSize, y: topSafe + 42, width: photoSize, height: photoSize });
    }
    const maxHeadChars = isSquare && allowPhoto ? 18 : 14;
    const headLines = countWrappedLines(params.headline.toUpperCase(), maxHeadChars, 4);
    const headSize = isSquare ? (allowPhoto ? 48 : 60) : isTall ? 74 : 64;
    const headLH = Math.round(headSize * 1.06);
    const platePadV = isSquare && allowPhoto ? 34 : 52;
    const plateY = allowPhoto ? topSafe + photoSize + (isSquare ? 58 : 66) : topSafe + (isTall ? 230 : 120);
    const plateH = headLines * headLH + platePadV;
    const subGap = isSquare && allowPhoto ? 20 : 28;
    const subY = plateY + plateH + subGap;
    const bottomBarrier = hasMusic ? h - bottomSafe - 134 - 24 : h - bottomSafe - 58 - 20;
    const maxSubHeight = isSquare && allowPhoto ? 132 : 148;
    const subH = Math.max(96, Math.min(maxSubHeight, bottomBarrier - subY));
    boxes.push(
      { id: "headline", label: "Headline Plate", x: padX - 14, y: plateY, width: contentW + 12, height: plateH },
      { id: "subline", label: "Subline Container", x: padX - 14, y: subY, width: contentW + 12, height: subH }
    );
    pushMusicMotif(h - bottomSafe - 134);
  } else if (layout === "archival_collage") {
    const cardW = isSquare ? 420 : 470;
    const cardH = isSquare ? 420 : 500;
    const cardX = w - padX - cardW;
    const cardY = topSafe + 70;
    const headLines = countWrappedLines(params.headline, allowPhoto || !isTall ? 13 : 16, 4);
    boxes.push(
      { id: "photo", label: "Archival Matte Card", x: cardX - 14, y: cardY - 14, width: cardW + 28, height: cardH + 64 },
      { id: "headline", label: "Headline", x: padX, y: topSafe + 84, width: Math.max(120, cardX - padX - 24), height: headLines * 56 },
      { id: "subline", label: "Archive Note Box", x: padX, y: h - bottomSafe - 245, width: contentW, height: 156 }
    );
    // Deliberately omits music_motif to preserve tactile collage whitespace & clear note box
  } else if (layout === "listening_card") {
    const coverSize = isSquare ? 310 : 390;
    const coverX = Math.round((w - coverSize) / 2);
    const coverY = topSafe + (isTall ? 140 : 92);
    const headY = coverY + coverSize + 40;
    const headLines = countWrappedLines(params.headline, 24, 3);
    const motifY = headY + headLines * 52 + 24;
    boxes.push(
      { id: "photo", label: "Listening Sleeve", x: coverX, y: coverY, width: coverSize, height: coverSize },
      { id: "headline", label: "Headline", x: padX, y: headY, width: contentW, height: headLines * 52 },
      { id: "music_motif", label: "Waveform Motif", x: padX + 48, y: motifY, width: contentW - 96, height: 52 },
      {
        id: "subline",
        label: "Subline",
        x: padX,
        y: motifY + 76,
        width: contentW,
        height: countWrappedLines(params.subline, 38, 3) * 32,
      }
    );
  } else if (layout === "woven_horizon") {
    const pw = isSquare ? 400 : 490;
    const ph = isTall ? 540 : 400;
    const headY = allowPhoto ? topSafe + (isTall ? 680 : 532) : topSafe + (isTall ? 510 : 416);
    const headLH = isSquare ? 56 : 64;
    const headLines = countWrappedLines(params.headline.toUpperCase(), 18, 3);
    boxes.push(
      {
        id: "photo",
        label: "Horizon Frame",
        x: allowPhoto ? Math.round((w - pw) / 2) : Math.round(w / 2 - 154),
        y: allowPhoto ? topSafe + 86 : topSafe + 104,
        width: allowPhoto ? pw : 308,
        height: allowPhoto ? ph : 308,
      },
      { id: "headline", label: "Headline", x: padX, y: headY, width: contentW, height: headLines * headLH },
      {
        id: "subline",
        label: "Subline",
        x: padX,
        y: headY + headLines * headLH + 42,
        width: contentW,
        height: countWrappedLines(params.subline, 38, 3) * 34,
      }
    );
    // Deliberately omits music_motif to preserve woven horizon band symmetry
  } else if (layout === "experimental_modular") {
    const modY = topSafe + 72;
    const modH = isTall ? 720 : isSquare ? 420 : 540;
    const scrimY = modY + modH + 28;
    const headLH = isSquare ? 56 : 64;
    const headLines = countWrappedLines(params.headline, 20, 3);
    boxes.push(
      { id: "photo", label: "Modular Aperture", x: padX, y: modY, width: contentW, height: modH },
      { id: "headline", label: "Headline", x: padX, y: scrimY, width: contentW, height: headLines * headLH },
      {
        id: "subline",
        label: "Subline",
        x: padX,
        y: scrimY + headLines * headLH + 14,
        width: contentW,
        height: countWrappedLines(params.subline, 40, 2) * 32,
      }
    );
    pushMusicMotif(h - bottomSafe - 134);
  } else {
    // type_column_promo
    const headSize = isSquare ? 64 : isTall ? 78 : 70;
    const headLH = Math.round(headSize * 1.08);
    const headLines = countWrappedLines(params.headline.toUpperCase(), 14, 5);
    const headY = topSafe + (isTall ? 150 : 96);
    boxes.push(
      { id: "headline", label: "Headline Column", x: padX, y: headY - 12, width: contentW, height: headLines * headLH + 12 },
      {
        id: "subline",
        label: "Subline",
        x: padX,
        y: headY + headLines * headLH + 56,
        width: contentW,
        height: countWrappedLines(params.subline, 38, 4) * 38,
      }
    );
    pushMusicMotif(h - bottomSafe - 142);
  }

  return boxes;
}

function intersectArea(a: CreativeElementBox, b: CreativeElementBox): { w: number; h: number } | null {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 > x1 && y2 > y1) {
    return { w: Math.round(x2 - x1), h: Math.round(y2 - y1) };
  }
  return null;
}

/**
 * Validates composition plans and rendered visuals across dimensions, safe margins,
 * text density, WCAG contrast (including accent-on-primary & white-on-primary when used),
 * image resolution/upscale thresholds, real AABB bounding-box overlap checks,
 * and Creative Identity Governance lock compliance.
 */
export function validateCreativeCompositionQc(
  input: CreativeQcValidationInput
): CreativeQualityControlReport {
  const checks: CreativeQualityControlCheck[] = [];
  const ratio: ArtistContentStudioAspectRatio = input.aspectRatio || input.plan?.aspectRatio || "4:5";
  const dims = getAspectDimensions(ratio);
  const targetWidth = input.targetDimensions?.width || dims.width;
  const targetHeight = input.targetDimensions?.height || dims.height;

  // 1. Dimensions Check (pre-render & post-render)
  let actualDimensions: { width: number; height: number } | undefined;
  if (input.renderedBuffer) {
    const inspected = inspectCoverImageBuffer(input.renderedBuffer, { declaredMime: "image/png" });
    if (inspected.ok && inspected.width && inspected.height) {
      actualDimensions = { width: inspected.width, height: inspected.height };
      const dimMatch = inspected.width === targetWidth && inspected.height === targetHeight;
      checks.push({
        id: "qc_dimensions",
        category: "dimensions",
        label: "Target Canvas Dimensions",
        status: dimMatch ? "pass" : "fail",
        detail: dimMatch
          ? `Exact ${inspected.width}×${inspected.height} PNG output verified.`
          : `Expected ${targetWidth}×${targetHeight}, rendered ${inspected.width}×${inspected.height}.`,
      });
    } else {
      checks.push({
        id: "qc_dimensions",
        category: "dimensions",
        label: "Target Canvas Dimensions",
        status: "fail",
        detail: inspected.technicalErrors[0] || "Rendered binary failed PNG integrity inspection.",
      });
    }
  } else {
    checks.push({
      id: "qc_dimensions",
      category: "dimensions",
      label: "Target Canvas Dimensions",
      status: "pass",
      detail: `Planned canvas ${targetWidth}×${targetHeight} (${ratio}).`,
    });
  }

  // 2. Safe Margin & Social Chrome Buffer Check
  const isVertical916 = targetWidth === 1080 && targetHeight === 1920;
  const marginOk = isVertical916 ? dims.topSafe >= 180 && dims.bottomSafe >= 190 : dims.padX >= 48;
  checks.push({
    id: "qc_margins",
    category: "margins",
    label: "Platform Safe Margins",
    status: marginOk ? "pass" : "fail",
    detail: isVertical916
      ? `9:16 safe buffers enforced (${dims.topSafe}px top / ${dims.bottomSafe}px bottom).`
      : `${dims.padX}px perimeter safe margin enforced for ${targetWidth}×${targetHeight}.`,
  });

  // 3. Text Visibility & Line Overflow Check
  const headline = String(input.headline || "").trim();
  const subline = String(input.subline || "").trim();
  const cta = String(input.ctaText || "").trim();
  if (headline.length > 130 || subline.length > 260) {
    checks.push({
      id: "qc_typography",
      category: "typography",
      label: "Text Fit & Hierarchy",
      status: "warn",
      detail: `Copy length (${headline.length}ch headline / ${subline.length}ch subline) nears max wrap bounds; auto-clamped safely.`,
    });
  } else if (headline.length === 0) {
    checks.push({
      id: "qc_typography",
      category: "typography",
      label: "Text Fit & Hierarchy",
      status: "fail",
      detail: "Headline is empty — visual hierarchy requires a clear headline or title.",
    });
  } else {
    checks.push({
      id: "qc_typography",
      category: "typography",
      label: "Text Fit & Hierarchy",
      status: "pass",
      detail: `Clean hierarchy (${headline.length}ch headline${cta ? ` · CTA "${cta.slice(0, 24)}"` : ""}).`,
    });
  }

  // 4. WCAG Color Contrast Ratio Checks (canvas/ink + accent-on-primary + white-on-primary)
  const canvasHex = normalizeSafeHex(input.plan?.palette?.canvasHex, "#111318");
  const inkHex = normalizeSafeHex(input.plan?.palette?.inkHex, "#F6F3EC");
  const primaryHex = normalizeSafeHex(input.plan?.palette?.primaryHex, "#3E627A");
  const accentHex = normalizeSafeHex(input.plan?.palette?.accentHex, "#DFB87E");

  const contrastRatio = wcagContrastRatio(inkHex, canvasHex);
  const contrastStatus: "pass" | "warn" | "fail" =
    contrastRatio >= 4.5 ? "pass" : contrastRatio >= 3.0 ? "warn" : "fail";
  checks.push({
    id: "qc_contrast",
    category: "contrast",
    label: "Typography Contrast Ratio",
    status: contrastStatus,
    detail:
      contrastStatus === "pass"
        ? `WCAG AA/AAA contrast verified (${contrastRatio}:1 on canvas).`
        : contrastStatus === "warn"
        ? `Large-text contrast ${contrastRatio}:1 (recommend higher ink/canvas separation).`
        : `Low contrast detected (${contrastRatio}:1). Adjust ink or canvas tone.`,
  });

  const layoutId = input.plan?.elements?.layoutStructureId || "split_editorial";
  const bgTreatmentId = input.plan?.elements?.backgroundTreatmentId;
  const artistAccentId = input.plan?.elements?.artistAccentId;

  // Check accent-on-primary when diagonal split renders accent text over primary fill
  if (bgTreatmentId === "bg_diagonal_split" || layoutId === "kinetic_poster") {
    const accentPrimaryRatio = wcagContrastRatio(accentHex, primaryHex);
    const apStatus: "pass" | "warn" | "fail" =
      accentPrimaryRatio >= 4.5 ? "pass" : accentPrimaryRatio >= 3.0 ? "warn" : "fail";
    checks.push({
      id: "qc_contrast_accent_primary",
      category: "contrast",
      label: "Accent-on-Primary Contrast",
      status: apStatus,
      detail:
        apStatus === "pass"
          ? `Accent (${accentHex}) on primary (${primaryHex}) verified (${accentPrimaryRatio}:1).`
          : apStatus === "warn"
          ? `Accent (${accentHex}) on primary (${primaryHex}) is ${accentPrimaryRatio}:1 (AA large only).`
          : `Low accent-on-primary contrast (${accentPrimaryRatio}:1 for ${accentHex} on ${primaryHex}).`,
    });
  }

  // Check white-on-primary when monogram seal or experimental vertical index strip draws #FFFFFF on primary fill
  if (artistAccentId === "accent_initial_seal" || layoutId === "experimental_modular") {
    const whitePrimaryRatio = wcagContrastRatio("#FFFFFF", primaryHex);
    const wpStatus: "pass" | "warn" | "fail" =
      whitePrimaryRatio >= 4.5 ? "pass" : whitePrimaryRatio >= 3.0 ? "warn" : "fail";
    checks.push({
      id: "qc_contrast_white_primary",
      category: "contrast",
      label: "White-on-Primary Contrast",
      status: wpStatus,
      detail:
        wpStatus === "pass"
          ? `White (#FFFFFF) on primary (${primaryHex}) verified (${whitePrimaryRatio}:1).`
          : wpStatus === "warn"
          ? `White (#FFFFFF) on primary (${primaryHex}) is ${whitePrimaryRatio}:1 (AA large only).`
          : `Low white-on-primary contrast (${whitePrimaryRatio}:1 for #FFFFFF on ${primaryHex}).`,
    });
  }

  // 5. Source Photo Resolution & Upscale Guard
  if (input.hasArtistPhoto && input.artistPhotoBuffer) {
    const photoMeta = inspectCoverImageBuffer(input.artistPhotoBuffer);
    if (!photoMeta.ok || !photoMeta.width || !photoMeta.height) {
      checks.push({
        id: "qc_resolution",
        category: "resolution",
        label: "Source Portrait Resolution",
        status: "fail",
        detail: "Approved portrait buffer is unreadable or corrupted.",
      });
    } else if (photoMeta.width < 420 || photoMeta.height < 420) {
      checks.push({
        id: "qc_resolution",
        category: "resolution",
        label: "Source Portrait Resolution",
        status: "warn",
        detail: `Portrait is ${photoMeta.width}×${photoMeta.height}px (<420px min); excessive upscaling may reduce print sharpness.`,
      });
    } else {
      checks.push({
        id: "qc_resolution",
        category: "resolution",
        label: "Source Portrait Resolution",
        status: "pass",
        detail: `Source portrait verified at ${photoMeta.width}×${photoMeta.height}px.`,
      });
    }
  } else {
    checks.push({
      id: "qc_resolution",
      category: "resolution",
      label: "Source Visual Resolution",
      status: "pass",
      detail: "Vector/SVG typographic & geometric composition — lossless native rasterization.",
    });
  }

  // 5b. Required Content Check
  const missingFields: string[] = [];
  if (!headline) missingFields.push("headline");
  if (input.artistName !== undefined && !String(input.artistName || "").trim()) missingFields.push("artist name");
  if (input.ctaText !== undefined && !cta) missingFields.push("call-to-action");
  if (missingFields.length > 0) {
    checks.push({
      id: "qc_required_content",
      category: "content",
      label: "Required Content",
      status: missingFields.includes("headline") ? "fail" : "warn",
      detail: `Missing required content field(s): ${missingFields.join(", ")}.`,
    });
  } else {
    checks.push({
      id: "qc_required_content",
      category: "content",
      label: "Required Content",
      status: "pass",
      detail: "All required artist, headline, and CTA content fields present.",
    });
  }

  // 5c. Headline / Subline Overflow & Truncation Risk Check
  const layoutMaxHeadChars = layoutId === "kinetic_poster" || layoutId === "type_column_promo" ? 14 : 18;
  const layoutMaxHeadLines = layoutId === "portrait_aperture" || layoutId === "listening_card" || layoutId === "woven_horizon" ? 3 : 4;
  const estimatedHeadWords = headline.split(/\s+/).filter(Boolean);
  const fullHeadCapacityChars = layoutMaxHeadChars * layoutMaxHeadLines;
  const overflowRatio = headline.length > 0 ? headline.length / Math.max(1, fullHeadCapacityChars) : 0;
  const hasOversizedWord = estimatedHeadWords.some((w) => w.length > layoutMaxHeadChars + 3);
  if (overflowRatio > 1.35 || subline.length > 260) {
    checks.push({
      id: "qc_text_overflow",
      category: "overflow",
      label: "Text Overflow & Truncation",
      status: "fail",
      detail: `Copy exceeds safe layout capacity (${headline.length}ch headline vs ~${fullHeadCapacityChars}ch max, ${subline.length}ch subline). Shorten copy or select compact headline scale.`,
    });
  } else if (overflowRatio > 1.05 || hasOversizedWord || subline.length > 190) {
    checks.push({
      id: "qc_text_overflow",
      category: "overflow",
      label: "Text Overflow & Truncation",
      status: "warn",
      detail: `Copy nears layout wrap limits (${headline.length}ch headline${hasOversizedWord ? " · long word" : ""}).`,
    });
  } else {
    checks.push({
      id: "qc_text_overflow",
      category: "overflow",
      label: "Text Overflow & Truncation",
      status: "pass",
      detail: "Headline and subline fit comfortably within layout wrap capacity.",
    });
  }

  // 5d. Typography Hierarchy Ratio Check (Design DNA)
  const scaleMult =
    KEEDOHUB_DESIGN_DNA.typographyHierarchy.scaleMultipliers[input.plan?.elements?.headlineScale || "balanced"] || 1.0;
  const inferredHeadPx =
    input.typographyMetrics?.headlineFontSizePx ??
    Math.round((ratio === "1:1" ? 50 : ratio === "9:16" ? 64 : 56) * scaleMult);
  const inferredSubPx = input.typographyMetrics?.sublineFontSizePx ?? (ratio === "1:1" ? 22 : 24);
  const hierarchyRatio = Number((inferredHeadPx / Math.max(1, inferredSubPx)).toFixed(2));
  const hierarchyStatus: "pass" | "warn" | "fail" =
    hierarchyRatio >= KEEDOHUB_DESIGN_DNA.typographyHierarchy.minHeadlineToSublineRatio
      ? "pass"
      : hierarchyRatio >= KEEDOHUB_DESIGN_DNA.typographyHierarchy.warnHeadlineToSublineRatio
      ? "warn"
      : "fail";
  checks.push({
    id: "qc_hierarchy",
    category: "hierarchy",
    label: "Typography Hierarchy",
    status: hierarchyStatus,
    detail:
      hierarchyStatus === "pass"
        ? `Clear display-to-body ratio (${hierarchyRatio}:1 · ${inferredHeadPx}px / ${inferredSubPx}px).`
        : hierarchyStatus === "warn"
        ? `Moderate headline hierarchy (${hierarchyRatio}:1). Consider raising headline scale.`
        : `Weak typography hierarchy (${hierarchyRatio}:1 · ${inferredHeadPx}px / ${inferredSubPx}px) — headline must lead clearly.`,
  });

  // 5e. Photo Aspect-Ratio Crop Distortion Check
  if (input.hasArtistPhoto && input.artistPhotoBuffer) {
    const photoMeta = inspectCoverImageBuffer(input.artistPhotoBuffer);
    if (photoMeta.ok && photoMeta.width && photoMeta.height) {
      const slotFromInput = input.photoSlotDimensions;
      const defaultBoxes =
        slotFromInput ||
        computeLayoutBoundingBoxes({
          aspectRatio: ratio,
          layoutStructureId: layoutId,
          musicElementId: input.plan?.elements?.musicElementId,
          imageCompositionId: input.plan?.elements?.imageCompositionId,
          headline,
          subline,
          hasArtistPhoto: true,
        }).find((b) => b.id === "photo");
      const slotW = defaultBoxes?.width || targetWidth;
      const slotH = defaultBoxes?.height || Math.round(targetHeight * 0.5);
      const srcAR = photoMeta.width / Math.max(1, photoMeta.height);
      const dstAR = slotW / Math.max(1, slotH);
      const distortion = Number(Math.max(srcAR / dstAR, dstAR / srcAR).toFixed(2));
      const cropStatus: "pass" | "warn" | "fail" =
        distortion > KEEDOHUB_DESIGN_DNA.photoTreatment.failCropDistortionRatio
          ? "fail"
          : distortion > KEEDOHUB_DESIGN_DNA.photoTreatment.warnCropDistortionRatio
          ? "warn"
          : "pass";
      checks.push({
        id: "qc_crop_aspect",
        category: "crop",
        label: "Photo Crop Fit",
        status: cropStatus,
        detail:
          cropStatus === "pass"
            ? `Natural crop fit (${distortion}x aspect difference for ${photoMeta.width}×${photoMeta.height}px source).`
            : cropStatus === "warn"
            ? `Heavy crop (${distortion}x aspect difference). Adjust focal position or pick a matching layout frame.`
            : `Severe crop distortion (${distortion}x aspect mismatch between ${photoMeta.width}×${photoMeta.height}px photo and ${slotW}×${slotH}px slot).`,
      });
    }
  }

  // 6. Real Element Bounding-Box Intersection & Canvas Overflow Check
  const boxes =
    Array.isArray(input.elementBoxes) && input.elementBoxes.length > 0
      ? input.elementBoxes
      : computeLayoutBoundingBoxes({
          aspectRatio: ratio,
          layoutStructureId: layoutId,
          musicElementId: input.plan?.elements?.musicElementId,
          imageCompositionId: input.plan?.elements?.imageCompositionId,
          headline,
          subline,
          hasArtistPhoto: Boolean(input.hasArtistPhoto),
          headlineScale: input.plan?.elements?.headlineScale,
        });

  const collisions: string[] = [];
  const overflows: string[] = [];
  // Boxes are computed in logical layout space (dims.width × dims.height) even for 3000×3000 vector master exports
  const logicalW = Array.isArray(input.elementBoxes) && input.elementBoxes.length > 0 ? targetWidth : dims.width;
  const logicalH = Array.isArray(input.elementBoxes) && input.elementBoxes.length > 0 ? targetHeight : dims.height;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (a.x < 0 || a.y < 0 || a.x + a.width > logicalW || a.y + a.height > logicalH) {
      overflows.push(`${a.label} exceeds ${logicalW}×${logicalH}`);
    }
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      const allowed =
        (a.allowOverlapWith && a.allowOverlapWith.includes(b.id)) ||
        (b.allowOverlapWith && b.allowOverlapWith.includes(a.id));
      if (allowed) continue;
      const hit = intersectArea(a, b);
      if (hit) {
        collisions.push(`${a.label} overlaps ${b.label} (${hit.w}×${hit.h}px)`);
      }
    }
  }

  const boundsOk = collisions.length === 0 && overflows.length === 0;
  checks.push({
    id: "qc_bounds",
    category: "bounds",
    label: "Element Bounds & Overlap",
    status: boundsOk ? "pass" : "fail",
    detail: boundsOk
      ? `Verified ${boxes.length} layout boxes with zero collisions or canvas overflow.`
      : [...collisions, ...overflows].slice(0, 3).join("; "),
  });

  // 7. Creative Identity Governance Check (never silently uses unapproved draft identity)
  let identityLockVerified = true;
  if (input.identityState === "approved") {
    const hasVersion = Boolean(input.approvedIdentityVersionId || input.plan?.approvedIdentityVersionId);
    identityLockVerified = hasVersion;
    checks.push({
      id: "qc_identity",
      category: "identity",
      label: "Creative Identity Lock",
      status: hasVersion ? "pass" : "warn",
      detail: hasVersion
        ? `Locked to artist-approved Creative Identity (${input.approvedIdentityVersionId || input.plan?.approvedIdentityVersionId}).`
        : "Approved identity active without explicit version ID.",
    });
  } else {
    const leaked = (input.unapprovedIdentityTokens || []).filter(Boolean);
    identityLockVerified = leaked.length === 0;
    checks.push({
      id: "qc_identity",
      category: "identity",
      label: "Creative Identity Governance",
      status: leaked.length === 0 ? "pass" : "fail",
      detail:
        leaked.length === 0
          ? "Identity awaits artist approval — organic DNA palette active with zero unapproved identity bleed."
          : `Blocked unapproved Creative Identity leak: ${leaked.join(", ")}.`,
    });
  }

  const failCount = checks.filter((c) => c.status === "fail").length;
  const hasFail = failCount > 0;
  const warnCount = checks.filter((c) => c.status === "warn").length;
  const passCount = checks.filter((c) => c.status === "pass").length;
  const score = Math.max(0, Math.min(100, Math.round((passCount / checks.length) * 100 - warnCount * 6 - (hasFail ? 35 : 0))));

  return {
    passed: !hasFail,
    score,
    checkedAt: new Date().toISOString(),
    targetDimensions: { width: targetWidth, height: targetHeight },
    ...(actualDimensions ? { actualDimensions } : {}),
    contrastRatio,
    identityLockVerified,
    warningsCount: warnCount,
    blockersCount: failCount,
    checks,
    summary: !hasFail
      ? warnCount > 0
        ? `QC passed (${score}/100) with ${warnCount} advisory note${warnCount === 1 ? "" : "s"}.`
        : `All ${checks.length} Creative QC checks passed (${score}/100).`
      : `QC flagged ${failCount} blocking issue(s).`,
  };
}

export interface AssetProductionQcInput {
  templateId?: string;
  aspectRatio: string;
  supportedAspectRatios?: string[];
  expectedWidth: number;
  expectedHeight: number;
  renderedBuffer?: Buffer | null;
  requiresAsset?: boolean;
  hasAsset?: boolean;
  sourceAssetBuffer?: Buffer | null;
  artistName?: string;
  releaseTitle?: string;
  expectedReleaseTitle?: string;
  headline?: string;
  subline?: string;
  maxHeadlineChars?: number;
  maxSublineChars?: number;
  bgHex?: string;
  inkHex?: string;
  minContrastRatio?: number;
  safeMarginPct?: { top: number; right: number; bottom: number; left: number };
  aiSuggestions?: string[];
}

export interface AssetProductionQcResult {
  passed: boolean;
  score: number;
  checkedAt: string;
  source: "deterministic";
  autoApprovedByAi: false;
  requiresHumanApproval: boolean;
  blockersCount: number;
  warningsCount: number;
  checks: CreativeQualityControlCheck[];
  aiSuggestions: string[];
  summary: string;
}

/**
 * Unified 11-category deterministic production quality gate.
 * Covers: missing assets, dimensions, invalid exports, text overflow, typography readability,
 * image distortion, contrast, safe areas, missing required copy, release info consistency,
 * and unsupported output formats. AI suggestions are strictly advisory and never auto-approve.
 */
export function validateAssetProductionQc(input: AssetProductionQcInput): AssetProductionQcResult {
  const checks: CreativeQualityControlCheck[] = [];

  // 1. Unsupported output format
  const formatSupported =
    !input.supportedAspectRatios ||
    input.supportedAspectRatios.length === 0 ||
    input.supportedAspectRatios.includes(input.aspectRatio);
  checks.push({
    id: "prod_qc_format",
    category: "dimensions",
    label: "Supported Output Format",
    status: formatSupported ? "pass" : "fail",
    detail: formatSupported
      ? `Aspect ratio ${input.aspectRatio} is supported.`
      : `Unsupported output format "${input.aspectRatio}". Supported: ${(input.supportedAspectRatios || []).join(", ")}.`,
  });

  // 2. Missing assets
  const missingAssetFail = Boolean(input.requiresAsset && !input.hasAsset);
  checks.push({
    id: "prod_qc_assets",
    category: "content",
    label: "Required Assets",
    status: missingAssetFail ? "fail" : "pass",
    detail: missingAssetFail
      ? "Required visual asset is missing."
      : input.hasAsset
      ? "Visual asset attached."
      : "No visual asset required (typographic fallback safe).",
  });

  // 3. Invalid export & 4. Incorrect dimensions
  if (input.renderedBuffer) {
    const inspected = inspectCoverImageBuffer(input.renderedBuffer, { declaredMime: "image/png" });
    checks.push({
      id: "prod_qc_export",
      category: "resolution",
      label: "Export Integrity",
      status: inspected.ok ? "pass" : "fail",
      detail: inspected.ok
        ? `Valid PNG binary (${input.renderedBuffer.length} bytes).`
        : inspected.technicalErrors[0] || "Invalid or corrupted image export.",
    });
    const dimOk = inspected.ok && inspected.width === input.expectedWidth && inspected.height === input.expectedHeight;
    checks.push({
      id: "prod_qc_dimensions",
      category: "dimensions",
      label: "Exact Canvas Dimensions",
      status: dimOk ? "pass" : "fail",
      detail: dimOk
        ? `Verified ${inspected.width}×${inspected.height}px.`
        : `Expected ${input.expectedWidth}×${input.expectedHeight}px, rendered ${inspected.width || 0}×${inspected.height || 0}px.`,
    });
  } else {
    checks.push({
      id: "prod_qc_export",
      category: "resolution",
      label: "Export Integrity",
      status: "warn",
      detail: "Pre-render check only — export binary not yet generated.",
    });
    checks.push({
      id: "prod_qc_dimensions",
      category: "dimensions",
      label: "Exact Canvas Dimensions",
      status: input.expectedWidth >= 320 && input.expectedHeight >= 320 ? "pass" : "fail",
      detail: `Target ${input.expectedWidth}×${input.expectedHeight}px.`,
    });
  }

  // 5. Image distortion
  if (input.sourceAssetBuffer && input.expectedWidth > 0 && input.expectedHeight > 0) {
    const src = inspectCoverImageBuffer(input.sourceAssetBuffer);
    if (!src.ok || !src.width || !src.height) {
      checks.push({
        id: "prod_qc_distortion",
        category: "crop",
        label: "Image Aspect & Distortion",
        status: "fail",
        detail: "Source image could not be inspected cleanly.",
      });
    } else {
      const srcAR = src.width / Math.max(1, src.height);
      const dstAR = input.expectedWidth / Math.max(1, input.expectedHeight);
      const factor = Number(Math.max(srcAR / dstAR, dstAR / srcAR).toFixed(2));
      checks.push({
        id: "prod_qc_distortion",
        category: "crop",
        label: "Image Aspect & Distortion",
        status: factor > 2.5 ? "warn" : "pass",
        detail:
          factor > 2.5
            ? `Significant crop ratio (${factor}x); use cover-fit focal positioning rather than stretching.`
            : `Clean aspect fit (${factor}x).`,
      });
    }
  } else {
    checks.push({
      id: "prod_qc_distortion",
      category: "crop",
      label: "Image Aspect & Distortion",
      status: "pass",
      detail: "No source photo stretch detected.",
    });
  }

  // 6. Missing required copy
  const missingCopy: string[] = [];
  if (!String(input.artistName || "").trim()) missingCopy.push("artistName");
  if (!String(input.headline || "").trim()) missingCopy.push("headline");
  checks.push({
    id: "prod_qc_copy",
    category: "content",
    label: "Required Copy Fields",
    status: missingCopy.length === 0 ? "pass" : "fail",
    detail: missingCopy.length === 0 ? "Required artist & headline copy present." : `Missing: ${missingCopy.join(", ")}.`,
  });

  // 7. Text overflow & 8. Typography readability
  const maxH = input.maxHeadlineChars || 64;
  const maxS = input.maxSublineChars || 160;
  const hLen = String(input.headline || "").trim().length;
  const sLen = String(input.subline || "").trim().length;
  const overflowFail = hLen > maxH * 1.6 || sLen > maxS * 1.8;
  const overflowWarn = !overflowFail && (hLen > maxH || sLen > maxS);
  checks.push({
    id: "prod_qc_overflow",
    category: "overflow",
    label: "Text Overflow",
    status: overflowFail ? "fail" : overflowWarn ? "warn" : "pass",
    detail: `Headline ${hLen}/${maxH}ch · Subline ${sLen}/${maxS}ch.`,
  });
  checks.push({
    id: "prod_qc_readability",
    category: "typography",
    label: "Typography Readability",
    status: hLen > 0 && hLen <= 96 ? "pass" : "warn",
    detail: hLen <= 96 ? "Headline length suitable for mobile thumbnail readability." : "Headline is long for compact social feeds.",
  });

  // 9. Poor contrast
  const bg = normalizeSafeHex(input.bgHex, "#111318");
  const ink = normalizeSafeHex(input.inkHex, "#F6F3EC");
  const ratio = wcagContrastRatio(ink, bg);
  const floor = input.minContrastRatio || 4.5;
  checks.push({
    id: "prod_qc_contrast",
    category: "contrast",
    label: "WCAG Color Contrast",
    status: ratio >= floor ? "pass" : ratio >= 3 ? "warn" : "fail",
    detail: `Measured ${ratio}:1 (${ink} on ${bg}; target ≥ ${floor}:1).`,
  });

  // 10. Safe-area violations
  const sm = input.safeMarginPct || { top: 6, right: 6, bottom: 6, left: 6 };
  const isTall = input.aspectRatio === "9:16";
  const safeOk = isTall ? sm.top >= 8 && sm.bottom >= 9 : sm.top >= 5 && sm.right >= 5 && sm.bottom >= 5 && sm.left >= 5;
  checks.push({
    id: "prod_qc_safe_area",
    category: "margins",
    label: "Safe-Area Compliance",
    status: safeOk ? "pass" : "fail",
    detail: `Safe margins T${sm.top}% R${sm.right}% B${sm.bottom}% L${sm.left}% for ${input.aspectRatio}.`,
  });

  // 11. Release info consistency
  const expectedRel = String(input.expectedReleaseTitle || "").trim().toLowerCase();
  const actualRel = String(input.releaseTitle || "").trim().toLowerCase();
  const relMismatch = Boolean(expectedRel && actualRel && expectedRel !== actualRel);
  checks.push({
    id: "prod_qc_release_consistency",
    category: "content",
    label: "Release Metadata Consistency",
    status: relMismatch ? "fail" : "pass",
    detail: relMismatch
      ? `Release title mismatch: expected "${input.expectedReleaseTitle}", received "${input.releaseTitle}".`
      : "Release metadata consistent.",
  });

  const blockersCount = checks.filter((c) => c.status === "fail").length;
  const warningsCount = checks.filter((c) => c.status === "warn").length;
  const passCount = checks.filter((c) => c.status === "pass").length;
  const score = Math.max(0, Math.min(100, Math.round((passCount / checks.length) * 100 - warningsCount * 4 - blockersCount * 20)));

  return {
    passed: blockersCount === 0,
    score,
    checkedAt: new Date().toISOString(),
    source: "deterministic",
    autoApprovedByAi: false,
    requiresHumanApproval: true,
    blockersCount,
    warningsCount,
    checks,
    aiSuggestions: Array.isArray(input.aiSuggestions) ? input.aiSuggestions.slice(0, 8) : [],
    summary:
      blockersCount === 0
        ? `Deterministic QC passed (${score}/100) across ${checks.length} checks. Human approval still required.`
        : `Deterministic QC flagged ${blockersCount} blocker(s) across ${checks.length} checks.`,
  };
}

