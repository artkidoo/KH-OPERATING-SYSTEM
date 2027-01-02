import fs from "fs";
import os from "os";
import path from "path";
import zlib from "zlib";
import type { ArtistStyleSignature } from "./artistStyleEngine.js";

let cachedGrainTilePath: string | null = null;

/**
 * Generates a single 256x256 neutral film-grain tile once per process/host (~70ms).
 * Compositing this tile is 3x faster and yields ~7x smaller PNGs than full-frame `+noise Gaussian`.
 */
export function ensureFilmGrainTilePath(): string | null {
  if (cachedGrainTilePath && fs.existsSync(cachedGrainTilePath)) {
    return cachedGrainTilePath;
  }
  try {
    const dest = path.join(os.tmpdir(), "keedohub_film_grain_256.png");
    if (fs.existsSync(dest) && fs.statSync(dest).size > 2000) {
      cachedGrainTilePath = dest;
      return dest;
    }
    const size = 256;
    const stride = size * 3 + 1;
    const raw = Buffer.alloc(stride * size);
    let seed = 0x9e3779b9;
    const nextRand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return ((seed >>> 0) % 256) / 255;
    };
    for (let y = 0; y < size; y++) {
      const row = y * stride;
      raw[row] = 0;
      for (let x = 0; x < size; x++) {
        const n = (nextRand() + nextRand() - 1) * 34;
        const v = Math.max(0, Math.min(255, Math.round(128 + n)));
        const idx = row + 1 + x * 3;
        raw[idx] = v;
        raw[idx + 1] = v;
        raw[idx + 2] = v;
      }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
    const crc32 = (buf: Buffer) => {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (type: string, data: Buffer) => {
      const typeBuf = Buffer.from(type, "ascii");
      const lenBuf = Buffer.alloc(4);
      lenBuf.writeUInt32BE(data.length, 0);
      const crcBuf = Buffer.alloc(4);
      crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
      return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
    };
    const png = Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", ihdr),
      chunk("IDAT", zlib.deflateSync(raw, { level: 3 })),
      chunk("IEND", Buffer.alloc(0)),
    ]);
    fs.writeFileSync(dest, png);
    cachedGrainTilePath = dest;
    return dest;
  } catch {
    return null;
  }
}

// ============================================================================
// COLOR, TEXT & FILE HELPERS (SHARED ACROSS CAMPAIGN ARTBOARD RENDERERS)
// ============================================================================

export function normalizeHex(hex: unknown, fallback: string): string {
  if (typeof hex !== "string") return fallback;
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      "#" +
      cleaned[1] +
      cleaned[1] +
      cleaned[2] +
      cleaned[2] +
      cleaned[3] +
      cleaned[3]
    ).toUpperCase();
  }
  return fallback;
}

export function parseRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, "#111216").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function hexLuminance(hex: string): number {
  const [r, g, b] = parseRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function isHexLight(hex: string): boolean {
  const [r, g, b] = parseRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58;
}

export function shiftHex(hex: string, delta: number): string {
  const [r, g, b] = parseRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    clamp(r + delta).toString(16).padStart(2, "0") +
    clamp(g + delta).toString(16).padStart(2, "0") +
    clamp(b + delta).toString(16).padStart(2, "0")
  ).toUpperCase();
}

export function contrastInkOnHex(hex: string): string {
  return isHexLight(hex) ? "#0B0B0D" : "#FFFFFF";
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseRgb(hex);
  const a = Math.max(0, Math.min(1, alpha)).toFixed(2);
  return `rgba(${r},${g},${b},${a})`;
}

export function mvgText(raw: unknown): string {
  const s = String(raw ?? "")
    .normalize("NFC")
    .replace(/[\r\t]+/g, " ")
    .replace(/\n+/g, " ")
    // Replace ASCII single quotes with typographic right single quote (U+2019)
    // so single-quoted MVG text tokens stay well-formed AND words like DON'T / RÉMI'S read naturally.
    .replace(/'/g, "\u2019")
    .replace(/["`]/g, "\u201D")
    .replace(/\\/g, "")
    // Keep printable ASCII + common Latin-1/Extended-A accented letters & typographic punctuation
    // supported by bundled Archivo Black / DejaVu Sans / DejaVu Sans Mono TTFs.
    .replace(/[^\x20-\x7E\u00A0-\u017F\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return s;
}

export function mvgTextMultiline(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => mvgText(line))
    .filter((line) => line.length > 0)
    .join("\n");
}

function estimateGlyphWidthRatio(fontHint?: string): number {
  const f = String(fontHint || "").toLowerCase();
  if (f.includes("archivo") || f.includes("black")) return 0.84;
  if (f.includes("serif") || f.includes("georgia") || f.includes("times")) return 0.84;
  if (f.includes("mono")) return 0.66;
  if (f.includes("narrow") || f.includes("condensed")) return 0.64;
  return 0.72;
}

function rendererReadabilityBoostFactor(fontSize: number): number {
  // Mirrors the small-text readability boost in serverlessImageRenderer.ts so
  // bounded boxes (chips, paper sheets, ruled cards) never overflow after boosting.
  if (fontSize < 15) return 1.18;
  if (fontSize < 22) return 1.16;
  if (fontSize < 30) return 1.10;
  return 1.0;
}

export function splitLongWordSafely(word: string, maxChars: number): string[] {
  const safeMax = Math.max(4, Math.floor(maxChars));
  if (word.length <= safeMax) return [word];
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < word.length) {
    const remaining = word.length - cursor;
    if (remaining <= safeMax) {
      parts.push(word.slice(cursor));
      break;
    }
    const chunkLen = Math.max(3, safeMax - 1);
    parts.push(`${word.slice(cursor, cursor + chunkLen)}-`);
    cursor += chunkLen;
  }
  return parts;
}

function wrapSegmentLossless(segment: string, maxChars: number): string[] {
  const safeMax = Math.max(4, Math.floor(maxChars));
  const rawWords = segment.split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];
  const words: string[] = [];
  for (const w of rawWords) {
    if (w.length > safeMax) {
      words.push(...splitLongWordSafely(w, safeMax));
    } else {
      words.push(w);
    }
  }
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= safeMax) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface FittedTextBlockResult {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  usedFallback: boolean;
  truncated: boolean;
  overflowWarning?: string;
}

/**
 * Wraps text into a bounded box while preserving intentional line breaks and
 * never silently dropping meaningful words. Adjusts line capacity and font size
 * gracefully before reporting an overflow fallback warning.
 */
export function fitTextBlockToBox(params: {
  text: string;
  maxWidthPx: number;
  maxHeightPx: number;
  baseFontSize: number;
  minFontSize?: number;
  lineHeightRatio?: number;
  maxLines?: number;
  fontHint?: string;
  preserveNewlines?: boolean;
}): FittedTextBlockResult {
  const clean = params.preserveNewlines
    ? mvgTextMultiline(params.text)
    : mvgText(params.text);
  const lineRatio = params.lineHeightRatio ?? 1.24;
  const minSize = Math.max(12, Math.floor(params.minFontSize ?? 14));
  const baseSize = Math.max(minSize, Math.floor(params.baseFontSize));
  if (!clean) {
    return {
      lines: [],
      fontSize: baseSize,
      lineHeight: Math.round(baseSize * lineRatio),
      usedFallback: false,
      truncated: false,
    };
  }

  const ratio = estimateGlyphWidthRatio(params.fontHint);
  const safeW = Math.max(60, params.maxWidthPx);
  const safeH = Math.max(minSize * lineRatio, params.maxHeightPx);
  const segments = params.preserveNewlines ? clean.split("\n") : [clean];

  const attemptLayout = (size: number, allowExtraLineByHeight: boolean) => {
    const renderedSize = size * rendererReadabilityBoostFactor(size);
    const charsPerLine = Math.max(6, Math.floor((safeW * 0.90) / (renderedSize * ratio)));
    const lines: string[] = [];
    for (const seg of segments) {
      lines.push(...wrapSegmentLossless(seg, charsPerLine));
    }
    const lh = Math.round(size * lineRatio);
    const maxByHeight = Math.max(1, Math.floor(safeH / lh));
    const allowedLines = allowExtraLineByHeight
      ? maxByHeight
      : Math.min(params.maxLines ?? maxByHeight, maxByHeight);
    return { lines, lh, allowedLines };
  };

  // Pass 1: step down font size while respecting preferred maxLines and box height
  for (let size = baseSize; size >= minSize; size -= 2) {
    const attempt = attemptLayout(size, false);
    if (attempt.lines.length <= attempt.allowedLines) {
      return {
        lines: attempt.lines,
        fontSize: size,
        lineHeight: attempt.lh,
        usedFallback: size < baseSize,
        truncated: false,
      };
    }
  }

  // Pass 2: expand allowed lines up to full box height before ever truncating
  for (let size = baseSize; size >= minSize; size -= 2) {
    const attempt = attemptLayout(size, true);
    if (attempt.lines.length <= attempt.allowedLines) {
      return {
        lines: attempt.lines,
        fontSize: size,
        lineHeight: attempt.lh,
        usedFallback: true,
        truncated: false,
        overflowWarning: `Expanded text block to ${attempt.lines.length} lines at ${size}px to preserve full copy.`,
      };
    }
  }

  // Pass 3: content genuinely exceeds box even at minSize & full height — preserve as much as fits
  // with an explicit ellipsis and structured warning so nothing disappears silently.
  const finalAttempt = attemptLayout(minSize, true);
  const kept = finalAttempt.lines.slice(0, Math.max(1, finalAttempt.allowedLines));
  if (finalAttempt.lines.length > kept.length) {
    const lastIdx = kept.length - 1;
    kept[lastIdx] = `${kept[lastIdx].replace(/[.,;:\s-]+$/, "")}\u2026`;
    return {
      lines: kept,
      fontSize: minSize,
      lineHeight: finalAttempt.lh,
      usedFallback: true,
      truncated: true,
      overflowWarning: `Text exceeded ${Math.round(safeW)}x${Math.round(safeH)} box even at ${minSize}px (${finalAttempt.lines.length} lines needed, ${kept.length} fit).`,
    };
  }
  return {
    lines: kept,
    fontSize: minSize,
    lineHeight: finalAttempt.lh,
    usedFallback: true,
    truncated: false,
  };
}

export function wrapWords(
  text: string,
  maxChars: number,
  maxLines: number,
  options?: { preserveAll?: boolean; preserveNewlines?: boolean }
): string[] {
  const cleaned = options?.preserveNewlines ? mvgTextMultiline(text) : mvgText(text);
  if (!cleaned) return [];
  const safeMax = Math.max(4, Math.floor(maxChars));
  const safeLines = Math.max(1, Math.floor(maxLines));
  const segments = options?.preserveNewlines ? cleaned.split("\n") : [cleaned];
  const allLines: string[] = [];
  for (const seg of segments) {
    allLines.push(...wrapSegmentLossless(seg, safeMax));
  }
  if (options?.preserveAll || allLines.length <= safeLines) {
    return allLines;
  }
  // Keep every word visible by merging overflow words cleanly into the last line only if short,
  // otherwise mark explicitly with ellipsis rather than silently dropping words mid-sentence.
  const kept = allLines.slice(0, safeLines);
  const overflowJoined = allLines.slice(safeLines).join(" ").trim();
  if (overflowJoined) {
    const last = kept[safeLines - 1];
    if (`${last} ${overflowJoined}`.length <= Math.ceil(safeMax * 1.28)) {
      kept[safeLines - 1] = `${last} ${overflowJoined}`;
    } else {
      kept[safeLines - 1] = `${last.replace(/[.,;:\s-]+$/, "")}\u2026`;
    }
  }
  return kept;
}

export function fitCondensedFontSize(
  text: string,
  maxWidthPx: number,
  baseSize: number,
  minSize = 20,
  fontHint?: string
): number {
  const clean = mvgText(text);
  const len = Math.max(1, clean.length);
  const ratio = fontHint ? estimateGlyphWidthRatio(fontHint) : 0.84;
  const estRaw = Math.floor((maxWidthPx * 0.90) / (len * ratio));
  const boostedCheck = estRaw < 30 ? Math.floor(estRaw / rendererReadabilityBoostFactor(estRaw)) : estRaw;
  return Math.max(minSize, Math.min(baseSize, boostedCheck));
}

export function hasUsableFile(p?: string | null): p is string {
  try {
    return Boolean(p && fs.existsSync(p) && fs.statSync(p).size > 200);
  } catch {
    return false;
  }
}

// ============================================================================
// PURE-NODE FALLBACK PNG (WHEN IMAGEMAGICK IS ABSENT)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function buildMinimalArtworkPngFallback(
  width: number,
  height: number,
  bgHex: string,
  accentHex: string
): Buffer {
  const w = Math.max(64, Math.min(1600, Math.round(width)));
  const h = Math.max(64, Math.min(2000, Math.round(height)));
  const [br, bg, bb] = parseRgb(bgHex);
  const [ar, ag, ab] = parseRgb(accentHex);

  const rowStride = w * 4 + 1;
  const raw = Buffer.alloc(rowStride * h);
  const barTop = Math.floor(h * 0.44);
  const barBot = Math.floor(h * 0.47);
  for (let y = 0; y < h; y++) {
    const rowStart = y * rowStride;
    raw[rowStart] = 0;
    const isBand = (y >= barTop && y <= barBot) || y < 12 || y > h - 12;
    for (let x = 0; x < w; x++) {
      const idx = rowStart + 1 + x * 4;
      const border = x < 12 || x > w - 13;
      const [r, g, b] = isBand || border ? [ar, ag, ab] : [br, bg, bb];
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeChunk = (type: string, data: Buffer): Buffer => {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", zlib.deflateSync(raw, { level: 1 })),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ============================================================================
// IMAGEMAGICK PLATE PREPARATION (MULTI-GRADE + ZOOM/CROP + CIRCULAR PORTAL)
// ============================================================================

export type PlateTreatment =
  | "monochrome_high_contrast"
  | "duotone"
  | "full_color_grade"
  | "sepia_archival"
  | "blurred_atmosphere";

export type PlateGravity = "Center" | "North" | "South" | "East" | "West";

export interface PlateBuildSpec {
  id: string;
  sourcePath: string;
  width: number;
  height: number;
  x: number;
  y: number;
  treatment: PlateTreatment;
  gravity?: PlateGravity;
  macroZoom?: number; // e.g., 1.45 zooms in for crisp texture/portrait detail crops
  accentHex?: string;
  circularMask?: boolean;
  rotateDeg?: number;
  borderHex?: string;
  borderWidth?: number;
  shadowOffset?: number;
}

export function buildPlateConvertArgs(spec: PlateBuildSpec, destPath: string): string[] {
  const rw = Math.max(32, Math.round(spec.width));
  const rh = Math.max(32, Math.round(spec.height));
  const zoom = spec.macroZoom && spec.macroZoom > 1 ? Math.min(2.2, spec.macroZoom) : 1;
  const resizeW = Math.round(rw * zoom);
  const resizeH = Math.round(rh * zoom);
  const grav = spec.gravity || "Center";
  const accent = normalizeHex(spec.accentHex, "#FF1E1E");

  const args: string[] = [
    spec.sourcePath,
    "-auto-orient",
    "-resize",
    `${resizeW}x${resizeH}^`,
    "-gravity",
    grav,
    "-extent",
    `${rw}x${rh}`,
    "-strip",
  ];

  if (spec.treatment === "monochrome_high_contrast") {
    args.push("-colorspace", "Gray", "-sigmoidal-contrast", "5,48%", "-modulate", "102,0,100");
  } else if (spec.treatment === "duotone") {
    args.push("-colorspace", "Gray", "-sigmoidal-contrast", "4,44%", "-fill", accent, "-tint", "72", "-modulate", "106,100,100");
  } else if (spec.treatment === "sepia_archival") {
    args.push("-modulate", "124,100,100", "-colorspace", "Gray", "-fill", "#D8BA94", "-tint", "58", "-sigmoidal-contrast", "3,42%");
  } else if (spec.treatment === "blurred_atmosphere") {
    // Downscale before blurring then upscale: ~3.7x faster with identical smooth atmospheric glow
    const smallW = Math.max(64, Math.min(240, Math.round(rw / 6)));
    const smallH = Math.max(64, Math.min(240, Math.round(rh / 6)));
    args.push(
      "-resize",
      `${smallW}x${smallH}^`,
      "-blur",
      "0x4",
      "-resize",
      `${rw}x${rh}^`,
      "-gravity",
      "Center",
      "-extent",
      `${rw}x${rh}`,
      "-modulate",
      "80,120,100"
    );
  } else {
    args.push("-modulate", "100,110,100", "-sigmoidal-contrast", "3,48%");
  }

  if (spec.circularMask) {
    const r = Math.floor(Math.min(rw, rh) / 2) - 2;
    const cx = Math.floor(rw / 2);
    const cy = Math.floor(rh / 2);
    args.push(
      "-alpha",
      "set",
      "(",
      "-size",
      `${rw}x${rh}`,
      "xc:black",
      "-fill",
      "white",
      "-draw",
      `circle ${cx},${cy} ${cx + r},${cy}`,
      ")",
      "-alpha",
      "off",
      "-compose",
      "CopyOpacity",
      "-composite",
      "-compose",
      "Over"
    );
  }

  if (spec.rotateDeg && Math.abs(spec.rotateDeg) > 0.2) {
    args.push("-background", "none", "-rotate", spec.rotateDeg.toFixed(1));
  }

  args.push("-define", "png:compression-level=1", `PNG32:${destPath}`);
  return args;
}

// ============================================================================
// ATMOSPHERIC BACKGROUND PLATE GENERATOR (ANY ASPECT RATIO + FILM GRAIN)
// ============================================================================

export function buildAtmosphericBgArgs(params: {
  w: number;
  h: number;
  bgHex: string;
  primaryHex: string;
  accentHex: string;
  isLight: boolean;
  motif?: ArtistStyleSignature["motif"];
  spot1XRatio?: number;
  spot1YRatio?: number;
  spot2XRatio?: number;
  spot2YRatio?: number;
  seed?: number;
  destPath: string;
}): string[] {
  const { w, h, bgHex, primaryHex, accentHex, isLight } = params;
  const seed = Math.abs(Number(params.seed || 1));
  const sx1 = Math.round(w * (params.spot1XRatio ?? (0.72 + ((seed * 17) % 16) / 100)));
  const sy1 = Math.round(h * (params.spot1YRatio ?? (0.18 + ((seed * 13) % 14) / 100)));
  const sx2 = Math.round(w * (params.spot2XRatio ?? (0.16 + ((seed * 23) % 16) / 100)));
  const sy2 = Math.round(h * (params.spot2YRatio ?? (0.82 - ((seed * 11) % 14) / 100)));
  const r1 = Math.round(Math.min(w, h) * 0.42);
  const r2 = Math.round(Math.min(w, h) * 0.34);

  const veil1 = isLight ? "rgba(248,244,236,0.74)" : "rgba(9,10,15,0.78)";
  const veil2 = isLight ? "rgba(248,244,236,0.78)" : "rgba(9,10,15,0.82)";
  const motifLine = isLight ? "rgba(17,19,24,0.085)" : "rgba(255,255,255,0.055)";
  const motifFill = isLight ? "rgba(17,19,24,0.032)" : "rgba(255,255,255,0.032)";
  const inset = Math.round(Math.min(w, h) * 0.048);

  const mvg: string[] = [
    `fill ${bgHex} stroke none rectangle 0,0 ${w},${h}`,
    `fill ${primaryHex} stroke none circle ${sx1},${sy1} ${sx1 + r1},${sy1}`,
    `fill ${veil1} stroke none rectangle 0,0 ${w},${h}`,
    `fill ${accentHex} stroke none circle ${sx2},${sy2} ${sx2 + r2},${sy2}`,
    `fill ${veil2} stroke none rectangle 0,0 ${w},${h}`,
  ];

  const motif = params.motif || "editorial_frame";
  if (motif === "concentric_rings") {
    mvg.push(
      `fill none stroke ${motifLine} stroke-width 2 circle ${sx1},${sy1} ${sx1 + Math.round(r1 * 0.78)},${sy1}`,
      `fill none stroke ${motifLine} stroke-width 1.5 circle ${sx1},${sy1} ${sx1 + Math.round(r1 * 1.25)},${sy1}`,
      `fill none stroke ${motifLine} stroke-width 1.5 circle ${sx2},${sy2} ${sx2 + Math.round(r2 * 0.68)},${sy2}`
    );
  } else if (motif === "diagonal_slash") {
    mvg.push(
      `fill ${motifFill} stroke none polygon 0,${Math.round(h * 0.14)} ${w},0 ${w},${Math.round(h * 0.38)} 0,${Math.round(h * 0.62)}`,
      `fill none stroke ${hexToRgba(primaryHex, 0.25)} stroke-width 2 line 0,${Math.round(h * 0.9)} ${w},${Math.round(h * 0.12)}`
    );
  } else if (motif === "split_monolith") {
    const sx = Math.round(w * 0.44);
    mvg.push(
      `fill ${motifFill} stroke none rectangle ${sx},0 ${w},${h}`,
      `fill none stroke ${motifLine} stroke-width 1.5 line ${sx},0 ${sx},${h}`
    );
  } else if (motif === "swiss_crossgrid") {
    mvg.push(
      `fill none stroke ${motifLine} stroke-width 1 line ${Math.round(w / 3)},0 ${Math.round(w / 3)},${h}`,
      `fill none stroke ${motifLine} stroke-width 1 line ${Math.round((w * 2) / 3)},0 ${Math.round((w * 2) / 3)},${h}`,
      `fill none stroke ${motifLine} stroke-width 1 line 0,${Math.round(h / 3)} ${w},${Math.round(h / 3)}`,
      `fill none stroke ${motifLine} stroke-width 1 line 0,${Math.round((h * 2) / 3)} ${w},${Math.round((h * 2) / 3)}`
    );
  } else if (motif === "corner_brackets") {
    const bl = Math.round(Math.min(w, h) * 0.085);
    const brCol = isLight ? "rgba(17,19,24,0.18)" : "rgba(255,255,255,0.14)";
    mvg.push(
      `fill none stroke ${brCol} stroke-width 2.5 line ${inset},${inset} ${inset + bl},${inset}`,
      `fill none stroke ${brCol} stroke-width 2.5 line ${inset},${inset} ${inset},${inset + bl}`,
      `fill none stroke ${brCol} stroke-width 2.5 line ${w - inset},${h - inset} ${w - inset - bl},${h - inset}`,
      `fill none stroke ${brCol} stroke-width 2.5 line ${w - inset},${h - inset} ${w - inset},${h - inset - bl}`
    );
  } else {
    mvg.push(
      `fill none stroke ${motifLine} stroke-width 1 line ${inset},0 ${inset},${h}`,
      `fill none stroke ${motifLine} stroke-width 1 line ${w - inset},0 ${w - inset},${h}`
    );
  }

  const outArgs: string[] = [
    "-size",
    `${w}x${h}`,
    `xc:${bgHex}`,
    "-draw",
    mvg.join("\n"),
  ];
  const grainTile = ensureFilmGrainTilePath();
  if (grainTile) {
    outArgs.push(
      "(",
      "-size",
      `${w}x${h}`,
      `tile:${grainTile}`,
      ")",
      "-compose",
      "Overlay",
      "-define",
      `compose:args=${isLight ? "10" : "15"}`,
      "-composite",
      "-compose",
      "Over"
    );
  }
  outArgs.push("-define", "png:compression-level=1", `PNG24:${params.destPath}`);
  return outArgs;
}

// ============================================================================
// TACTILE MVG PRODUCTION PRIMITIVES (TORN PAPER, FOIL, CHROME, VINYL, DAW)
// ============================================================================

export function buildTornHorizontalBandMvg(
  yTop: number,
  yBottom: number,
  canvasW: number,
  fill: string,
  shadowFill = "rgba(4,5,8,0.68)",
  seed = 1
): string {
  const ptsTop: string[] = [];
  const ptsBot: string[] = [];
  const steps = Math.max(16, Math.round(canvasW / 58));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round((i / steps) * canvasW);
    const jt = Math.round(Math.sin(i * 2.7 + seed * 1.9) * 9 + Math.cos(i * 5.1) * 5);
    const jb = Math.round(Math.cos(i * 3.1 + seed * 2.3) * 10 + Math.sin(i * 4.4) * 5);
    ptsTop.push(`${x},${Math.round(yTop + jt)}`);
    ptsBot.unshift(`${x},${Math.round(yBottom + jb)}`);
  }
  const poly = [...ptsTop, ...ptsBot].join(" ");
  const shadowPoly = [...ptsTop, ...ptsBot]
    .map((pt) => {
      const [sx, sy] = pt.split(",").map(Number);
      return `${sx},${sy + 7}`;
    })
    .join(" ");
  return [
    `fill ${shadowFill} stroke none polygon ${shadowPoly}`,
    `fill ${fill} stroke none polygon ${poly}`,
  ].join("\n");
}

export function buildTornVerticalBandMvg(
  xLeft: number,
  xRight: number,
  canvasH: number,
  fill: string,
  shadowFill = "rgba(4,5,8,0.64)",
  seed = 2
): string {
  const ptsLeft: string[] = [];
  const ptsRight: string[] = [];
  const steps = Math.max(16, Math.round(canvasH / 64));
  for (let i = 0; i <= steps; i++) {
    const y = Math.round((i / steps) * canvasH);
    const jl = Math.round(Math.sin(i * 2.5 + seed * 1.7) * 8 + Math.cos(i * 4.6) * 4);
    const jr = Math.round(Math.cos(i * 2.9 + seed * 2.1) * 9 + Math.sin(i * 4.1) * 4);
    ptsLeft.push(`${Math.round(xLeft + jl)},${y}`);
    ptsRight.unshift(`${Math.round(xRight + jr)},${y}`);
  }
  const poly = [...ptsLeft, ...ptsRight].join(" ");
  const shadowPoly = [...ptsLeft, ...ptsRight]
    .map((pt) => {
      const [sx, sy] = pt.split(",").map(Number);
      return `${sx + 6},${sy + 6}`;
    })
    .join(" ");
  return [
    `fill ${shadowFill} stroke none polygon ${shadowPoly}`,
    `fill ${fill} stroke none polygon ${poly}`,
  ].join("\n");
}

export function buildTornCardMvg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  fill: string,
  lipColor = "#ECE6DA",
  seed = 3
): string {
  const topPts: string[] = [];
  const botPts: string[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x1 + ((x2 - x1) * i) / steps);
    const jt = Math.round(Math.sin(i * 2.9 + seed) * 6);
    const jb = Math.round(Math.cos(i * 3.3 + seed * 1.7) * 6);
    topPts.push(`${x},${Math.round(y1 + jt)}`);
    botPts.unshift(`${x},${Math.round(y2 + jb)}`);
  }
  const poly = [...topPts, ...botPts].join(" ");
  const lipPoly = [...topPts, ...botPts]
    .map((pt) => {
      const [px, py] = pt.split(",").map(Number);
      return `${px + 5},${py + 6}`;
    })
    .join(" ");
  const shadowPoly = [...topPts, ...botPts]
    .map((pt) => {
      const [px, py] = pt.split(",").map(Number);
      return `${px + 12},${py + 14}`;
    })
    .join(" ");
  return [
    `fill rgba(4,5,8,0.68) stroke none polygon ${shadowPoly}`,
    `fill ${lipColor} stroke none polygon ${lipPoly}`,
    `fill ${fill} stroke rgba(255,255,255,0.16) stroke-width 1.5 polygon ${poly}`,
  ].join("\n");
}

export function buildChromeChainMvg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  links = 14,
  linkRadiusX = 19,
  linkRadiusY = 9,
  sag = 32
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const lines: string[] = [];
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const cx = Math.round(x1 + dx * t);
    const sagOffset = Math.round(Math.sin(t * Math.PI) * sag);
    const cy = Math.round(y1 + dy * t + sagOffset);
    const altAngle = angleDeg + (i % 2 === 0 ? 18 : -18);
    lines.push(
      `push graphic-context`,
      `translate ${cx},${cy} rotate ${altAngle.toFixed(1)}`,
      `fill none stroke rgba(0,0,0,0.60) stroke-width 7 ellipse 2,4 ${linkRadiusX},${linkRadiusY} 0,360`,
      `fill none stroke #475569 stroke-width 6 ellipse 0,0 ${linkRadiusX},${linkRadiusY} 0,360`,
      `fill none stroke #CBD5E1 stroke-width 3.5 ellipse -1,-1 ${linkRadiusX},${linkRadiusY} 0,360`,
      `fill none stroke #FFFFFF stroke-width 1.5 ellipse -2,-2 ${linkRadiusX - 1},${linkRadiusY - 1} 190,340`,
      `pop graphic-context`
    );
  }
  return lines.join("\n");
}

export function buildChromeStarMvg(cx: number, cy: number, size: number, fill = "#F8FAFC"): string {
  const rInner = Math.round(size * 0.24);
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const pts = [
    `${rx},${ry - size}`,
    `${rx + rInner},${ry - rInner}`,
    `${rx + size},${ry}`,
    `${rx + rInner},${ry + rInner}`,
    `${rx},${ry + size}`,
    `${rx - rInner},${ry + rInner}`,
    `${rx - size},${ry}`,
    `${rx - rInner},${ry - rInner}`,
  ].join(" ");
  return [
    `fill rgba(0,0,0,0.52) stroke none polygon ${rx + 3},${ry - size + 3} ${rx + rInner + 3},${ry - rInner + 3} ${rx + size + 3},${ry + 3} ${rx + rInner + 3},${ry + rInner + 3} ${rx + 3},${ry + size + 3} ${rx - rInner + 3},${ry + rInner + 3} ${rx - size + 3},${ry + 3} ${rx - rInner + 3},${ry - rInner + 3}`,
    `fill ${fill} stroke #64748B stroke-width 1.5 polygon ${pts}`,
  ].join("\n");
}

export function buildChromeRivetMvg(cx: number, cy: number, radius = 11): string {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  return [
    `fill rgba(0,0,0,0.65) stroke none circle ${rx + 2},${ry + 2} ${rx + 2 + radius},${ry + 2}`,
    `fill #CBD5E1 stroke #475569 stroke-width 2 circle ${rx},${ry} ${rx + radius},${ry}`,
    `fill none stroke #FFFFFF stroke-width 1.5 circle ${rx - 2},${ry - 2} ${rx + radius - 4},${ry - 2}`,
    `fill none stroke #1E293B stroke-width 2.2 line ${rx - radius + 4},${ry - 3} ${rx + radius - 4},${ry + 3}`,
  ].join("\n");
}

export function buildTranslucentTapeMvg(
  cx: number,
  cy: number,
  width: number,
  height: number,
  angleDeg: number
): string {
  const hw = Math.round(width / 2);
  const hh = Math.round(height / 2);
  return [
    `push graphic-context`,
    `translate ${Math.round(cx)},${Math.round(cy)} rotate ${angleDeg}`,
    `fill rgba(255,255,255,0.18) stroke rgba(255,255,255,0.36) stroke-width 1.5 rectangle -${hw},-${hh} ${hw},${hh}`,
    `fill rgba(255,255,255,0.22) stroke none rectangle -${hw - 6},-${hh - 4} ${hw - 12},-${hh - 8}`,
    `pop graphic-context`,
  ].join("\n");
}

export function buildPolywrapSheenMvg(x: number, y: number, w: number, h: number): string {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  return [
    `fill rgba(255,255,255,0.05) stroke rgba(255,255,255,0.24) stroke-width 2 rectangle ${rx},${ry} ${rx + rw},${ry + rh}`,
    `fill rgba(255,255,255,0.13) stroke none polygon ${rx + Math.round(rw * 0.05)},${ry} ${rx + Math.round(rw * 0.16)},${ry} ${rx + rw - Math.round(rw * 0.18)},${ry + rh} ${rx + rw - Math.round(rw * 0.29)},${ry + rh}`,
    `fill rgba(255,255,255,0.07) stroke none polygon ${rx + Math.round(rw * 0.23)},${ry} ${rx + Math.round(rw * 0.28)},${ry} ${rx + rw - Math.round(rw * 0.07)},${ry + rh} ${rx + rw - Math.round(rw * 0.12)},${ry + rh}`,
    `fill none stroke rgba(255,255,255,0.28) stroke-width 1.5 line ${rx + 14},${ry + 16} ${rx + rw - 14},${ry + 16}`,
    `fill none stroke rgba(255,255,255,0.16) stroke-width 1 line ${rx + 18},${ry + rh - 16} ${rx + rw - 18},${ry + rh - 16}`,
  ].join("\n");
}

export function buildVinylDiscMvg(
  cx: number,
  cy: number,
  r: number,
  accentHex: string,
  vinylBg = "#0E0F14",
  ringInk = "#3F4352"
): string {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const rr = Math.round(r);
  return [
    `fill rgba(0,0,0,0.52) stroke none circle ${rx + 10},${ry + 12} ${rx + 10 + rr},${ry + 12}`,
    `fill ${vinylBg} stroke ${ringInk} stroke-width 3 circle ${rx},${ry} ${rx + rr},${ry}`,
    `fill none stroke rgba(255,255,255,0.13) stroke-width 1.5 circle ${rx},${ry} ${rx + Math.round(rr * 0.88)},${ry}`,
    `fill none stroke rgba(255,255,255,0.09) stroke-width 1.5 circle ${rx},${ry} ${rx + Math.round(rr * 0.74)},${ry}`,
    `fill none stroke rgba(255,255,255,0.12) stroke-width 1.5 circle ${rx},${ry} ${rx + Math.round(rr * 0.60)},${ry}`,
    `fill none stroke rgba(255,255,255,0.08) stroke-width 1.5 circle ${rx},${ry} ${rx + Math.round(rr * 0.45)},${ry}`,
    `fill none stroke rgba(255,255,255,0.24) stroke-width 2.2 line ${rx + Math.round(rr * 0.22)},${ry - Math.round(rr * 0.72)} ${rx + Math.round(rr * 0.58)},${ry - Math.round(rr * 0.26)}`,
    `fill none stroke rgba(255,255,255,0.18) stroke-width 1.6 line ${rx + Math.round(rr * 0.28)},${ry + Math.round(rr * 0.68)} ${rx + Math.round(rr * 0.62)},${ry + Math.round(rr * 0.24)}`,
    `fill ${accentHex} stroke #FFFFFF stroke-width 2 circle ${rx},${ry} ${rx + Math.round(rr * 0.30)},${ry}`,
    `fill none stroke rgba(0,0,0,0.35) stroke-width 1.5 circle ${rx},${ry} ${rx + Math.round(rr * 0.17)},${ry}`,
    `fill ${vinylBg} stroke none circle ${rx},${ry} ${rx + Math.round(rr * 0.08)},${ry}`,
  ].join("\n");
}

export function buildHalftoneGridMvg(
  x0: number,
  y0: number,
  cols: number,
  rows: number,
  step: number,
  color: string
): string {
  const parts: string[] = [`fill ${color} stroke none`];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = Math.round(x0 + c * step);
      const cy = Math.round(y0 + r * step);
      parts.push(`circle ${cx},${cy} ${cx + 2},${cy}`);
    }
  }
  return parts.join(" ");
}

export function buildFilmSprocketRailsMvg(
  xLeft: number,
  xRight: number,
  yStart: number,
  yEnd: number,
  holeFill: string,
  borderInk: string
): string {
  const lines: string[] = [];
  const step = Math.max(42, Math.floor((yEnd - yStart) / 14));
  for (let sy = yStart; sy < yEnd - 22; sy += step) {
    lines.push(
      `fill ${holeFill} stroke ${borderInk} stroke-width 1.5 roundrectangle ${Math.round(xLeft)},${Math.round(sy)} ${Math.round(xLeft + 18)},${Math.round(sy + 24)} 3,3`,
      `fill ${holeFill} stroke ${borderInk} stroke-width 1.5 roundrectangle ${Math.round(xRight - 18)},${Math.round(sy)} ${Math.round(xRight)},${Math.round(sy + 24)} 3,3`
    );
  }
  return lines.join("\n");
}

export function buildHorizontalFilmSprocketsMvg(
  xStart: number,
  xEnd: number,
  yTop: number,
  yBottom: number,
  holeFill: string,
  borderInk: string
): string {
  const lines: string[] = [];
  const step = Math.max(44, Math.floor((xEnd - xStart) / 16));
  for (let sx = xStart; sx < xEnd - 26; sx += step) {
    lines.push(
      `fill ${holeFill} stroke ${borderInk} stroke-width 1.2 roundrectangle ${Math.round(sx)},${Math.round(yTop)} ${Math.round(sx + 24)},${Math.round(yTop + 14)} 3,3`,
      `fill ${holeFill} stroke ${borderInk} stroke-width 1.2 roundrectangle ${Math.round(sx)},${Math.round(yBottom)} ${Math.round(sx + 24)},${Math.round(yBottom + 14)} 3,3`
    );
  }
  return lines.join("\n");
}

export function buildSpectrumEqMvg(
  x: number,
  yTop: number,
  barCount: number,
  barW: number,
  gap: number,
  maxH: number,
  accentHex: string,
  dimFill: string,
  peakCapFill = "#FFFFFF",
  seed = 1
): string {
  const lines: string[] = [];
  for (let i = 0; i < barCount; i++) {
    const t = Math.abs(Math.sin(i * 0.72 + seed * 1.15) * 0.65 + Math.cos(i * 1.38) * 0.35);
    const bh = Math.max(8, Math.round(maxH * Math.min(1, t + 0.16)));
    const bx = Math.round(x + i * (barW + gap));
    const topY = Math.round(yTop + maxH - bh);
    const isPeak = i % 3 === 0 || bh > maxH * 0.65;
    lines.push(`fill ${isPeak ? accentHex : dimFill} stroke none rectangle ${bx},${topY} ${bx + barW},${Math.round(yTop + maxH)}`);
    if (isPeak && bh > 12) {
      lines.push(`fill ${peakCapFill} stroke none rectangle ${bx},${Math.max(yTop, topY - 5)} ${bx + barW},${Math.max(yTop, topY - 2)}`);
    }
  }
  return lines.join("\n");
}

export function buildDawFadersMvg(
  x: number,
  y: number,
  wBox: number,
  hBox: number,
  cardFill: string,
  borderInk: string,
  trackInk: string,
  inkPrimary: string,
  inkMuted: string,
  accentHex: string,
  monoFont: string
): string {
  const channels = [
    { label: "VOX", level: 0.84, hot: true },
    { label: "DRUMS", level: 0.70, hot: false },
    { label: "BASS", level: 0.64, hot: false },
    { label: "SYNTH", level: 0.50, hot: false },
  ];
  const lines: string[] = [
    `fill ${cardFill} stroke ${borderInk} stroke-width 1.5 roundrectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + wBox)},${Math.round(y + hBox)} 6,6`,
  ];
  const colW = Math.floor(wBox / channels.length);
  channels.forEach((ch, idx) => {
    const cx = Math.round(x + colW * idx + colW / 2);
    const trackTop = Math.round(y + 28);
    const trackBot = Math.round(y + hBox - 38);
    lines.push(`fill none stroke ${trackInk} stroke-width 4 line ${cx},${trackTop} ${cx},${trackBot}`);
    const knobY = Math.round(trackBot - (trackBot - trackTop) * ch.level);
    lines.push(
      `fill none stroke ${ch.hot ? accentHex : inkPrimary} stroke-width 4 line ${cx},${trackBot} ${cx},${knobY}`,
      `fill ${ch.hot ? accentHex : inkPrimary} stroke ${cardFill} stroke-width 1.5 roundrectangle ${cx - 14},${knobY - 7} ${cx + 14},${knobY + 7} 2,2`,
      `font ${monoFont} font-size 12 fill ${ch.hot ? accentHex : inkMuted} stroke none text ${x + colW * idx + 14},${y + hBox - 14} '${ch.label}'`
    );
  });
  return lines.join("\n");
}

export function buildTimecodeRulerMvg(
  x: number,
  y: number,
  wBox: number,
  labelLeft: string,
  labelRight: string,
  accentHex: string,
  borderInk: string,
  tickInk: string,
  mutedInk: string,
  monoFont: string
): string {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(wBox);
  const hotX1 = rx + Math.round(rw * 0.30);
  const hotX2 = rx + Math.round(rw * 0.72);
  const lines: string[] = [
    `fill none stroke ${borderInk} stroke-width 2 line ${rx},${ry + 18} ${rx + rw},${ry + 18}`,
    `fill ${accentHex} stroke none rectangle ${hotX1},${ry + 15} ${hotX2},${ry + 21}`,
  ];
  for (let t = 0; t <= 12; t++) {
    const tx = rx + Math.round((rw * t) / 12);
    const tall = t % 3 === 0 ? 12 : 6;
    lines.push(
      `fill none stroke ${t >= 4 && t <= 9 ? accentHex : tickInk} stroke-width 1.5 line ${tx},${ry + 18 - tall} ${tx},${ry + 18}`
    );
  }
  lines.push(`font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${rx},${ry + 40} '${mvgText(labelLeft)}'`);
  if (labelRight) {
    const estW = Math.min(rw * 0.45, mvgText(labelRight).length * 8);
    lines.push(
      `font ${monoFont} font-size 13 fill ${mutedInk} stroke none text ${Math.round(rx + rw - estW)},${ry + 40} '${mvgText(labelRight)}'`
    );
  }
  return lines.join("\n");
}

export function buildSpecimenChipMvg(
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  accentHex: string,
  cardFill: string,
  borderInk: string,
  labelInk: string,
  valueInk: string,
  displayFont: string,
  monoFont: string
): string {
  const lbl = mvgText(label).toUpperCase();
  const availW = Math.max(60, w - 42);
  const lblSize = h < 58 ? 10 : 12;
  const lblY = Math.round(y + Math.max(15, h * 0.28));
  const valAreaH = Math.max(22, h - (lblY - y) - 8);
  const fitted = fitTextBlockToBox({
    text: mvgText(value),
    maxWidthPx: availW,
    maxHeightPx: valAreaH,
    baseFontSize: Math.min(20, Math.max(14, Math.round(h * 0.30))),
    minFontSize: 12,
    lineHeightRatio: 1.12,
    maxLines: valAreaH >= 36 ? 2 : 1,
    fontHint: displayFont,
  });
  const lines = fitted.lines;
  const out = [
    `fill ${cardFill} stroke ${borderInk} stroke-width 1.5 rectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + w)},${Math.round(y + h)}`,
    `fill ${accentHex} stroke none rectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + 7)},${Math.round(y + h)}`,
    `font ${monoFont} font-size ${lblSize} fill ${labelInk} stroke none text ${Math.round(x + 18)},${lblY} '${lbl}'`,
  ];
  if (lines.length <= 1) {
    const valY = Math.round(y + Math.min(h - 10, Math.max(lblY + fitted.fontSize + 4, h * 0.80)));
    out.push(
      `font ${displayFont} font-size ${fitted.fontSize} fill ${valueInk} stroke none text ${Math.round(x + 18)},${valY} '${lines[0] || ""}'`
    );
  } else {
    const effLh = Math.min(fitted.lineHeight, Math.max(14, Math.floor((h - (lblY - y) - 10) / lines.length)));
    const startY = Math.round(lblY + Math.min(fitted.fontSize + 4, effLh));
    lines.forEach((ln, idx) => {
      out.push(
        `font ${displayFont} font-size ${fitted.fontSize} fill ${valueInk} stroke none text ${Math.round(x + 18)},${startY + idx * effLh} '${ln}'`
      );
    });
  }
  return out.join("\n");
}

export function buildSilhouettePortraitMvg(
  cx: number,
  cy: number,
  scale: number,
  bgFill: string,
  accentHex: string,
  highlightHex: string
): string {
  const s = scale;
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const rHead = Math.round(58 * s);
  const topShoulder = Math.round(ry + 42 * s);
  const bottom = Math.round(ry + 250 * s);
  return [
    `fill ${accentHex} stroke none circle ${rx},${Math.round(ry - 22 * s)} ${rx + Math.round(135 * s)},${Math.round(ry - 22 * s)}`,
    `fill rgba(5,5,9,0.72) stroke none circle ${rx + 6},${Math.round(ry - 18 * s)} ${rx + Math.round(126 * s)},${Math.round(ry - 18 * s)}`,
    `fill #11131A stroke ${highlightHex} stroke-width 3 polygon ${rx - Math.round(168 * s)},${bottom} ${rx - Math.round(124 * s)},${topShoulder + 22} ${rx - Math.round(42 * s)},${topShoulder - 12} ${rx + Math.round(42 * s)},${topShoulder - 12} ${rx + Math.round(124 * s)},${topShoulder + 22} ${rx + Math.round(168 * s)},${bottom}`,
    `fill ${bgFill} stroke none polygon ${rx - Math.round(36 * s)},${topShoulder - 10} ${rx},${topShoulder + Math.round(64 * s)} ${rx + Math.round(36 * s)},${topShoulder - 10}`,
    `fill none stroke #E2E8F0 stroke-width 4 arc ${rx - Math.round(40 * s)},${topShoulder - 14} ${rx + Math.round(40 * s)},${topShoulder + Math.round(46 * s)} 15,165`,
    `fill #11131A stroke ${highlightHex} stroke-width 3 ellipse ${rx},${ry - Math.round(32 * s)} ${rHead},${Math.round(rHead * 1.24)} 0,360`,
    `fill ${accentHex} stroke none rectangle ${rx - Math.round(44 * s)},${ry - Math.round(42 * s)} ${rx + Math.round(44 * s)},${ry - Math.round(28 * s)}`,
  ].join("\n");
}
