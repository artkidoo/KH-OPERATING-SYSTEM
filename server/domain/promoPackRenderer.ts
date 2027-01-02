import { execFile, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import type { PromoPackDetails, PromoPackPostKey, PromoPackPostTemplate } from "./campaignTemplates.js";
import type { ArtistStyleSignature } from "./artistStyleEngine.js";
import {
  renderAtmosphericBgWithSharp,
  renderMagickArgsWithSharp,
  renderPlateBufferWithSharp,
} from "../audio/serverlessImageRenderer.js";

const execFileAsync = promisify(execFile);

export interface PromoPackRenderInput {
  postTemplate: PromoPackPostTemplate;
  artistName: string;
  releaseTitle: string;
  releaseType: string;
  genre: string;
  releaseDate?: string;
  songStory?: string;
  lyrics?: string;
  smartLink?: string;
  primaryHex: string;
  accentHex: string;
  secondaryHex: string;
  bgHex?: string;
  coverPath?: string | null;
  artistPhotoPath?: string | null;
  details: PromoPackDetails;
  visualDirectionLabel?: string;
  visualDirectionTag?: string;
  seedOffset?: number;
  styleSignature?: ArtistStyleSignature;
}

export interface PromoPackRenderResult {
  buffer: Buffer;
  width: number;
  height: number;
  rendererUsed: "sharp_resvg" | "imagemagick_native" | "node_png_fallback";
  rendererNotes: string[];
  usedCoverArt: boolean;
  usedArtistPhoto: boolean;
  missingPlaceholders: string[];
}

export interface PromoPackContactSheetInput {
  artistName: string;
  releaseTitle: string;
  genre: string;
  paletteHexes: string[];
  honestNotice: string;
  themeMode?: "dark" | "light";
  bgHex?: string;
  displayFont?: string;
  monoFont?: string;
  items: Array<{
    index: number;
    key: PromoPackPostKey;
    title: string;
    compositionDirection: string;
    hasPlaceholders: boolean;
    pngBuffer: Buffer;
  }>;
}

// ----------------------------------------------------------------------------
// PURE-NODE PNG FALLBACK & CRC32 ZIP ARCHIVE WRITER
// ----------------------------------------------------------------------------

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

export function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(buf: Buffer): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function hexToRgbTuple(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  const cleaned = String(hex || "").trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return fallback;
}

export function buildSolidPromoPngFallback(width: number, height: number, bgHex: string, accentHex: string): Buffer {
  const [br, bg, bb] = hexToRgbTuple(bgHex, [12, 13, 18]);
  const [ar, ag, ab] = hexToRgbTuple(accentHex, [255, 30, 30]);
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * rowSize;
    raw[rowOff] = 0;
    const isBand = y < 18 || y > height - 22 || (y > Math.floor(height * 0.48) && y < Math.floor(height * 0.51));
    for (let x = 0; x < width; x++) {
      const px = rowOff + 1 + x * 3;
      const border = x < 14 || x > width - 15;
      if (isBand || border) {
        raw[px] = ar;
        raw[px + 1] = ag;
        raw[px + 2] = ab;
      } else {
        raw[px] = br;
        raw[px + 1] = bg;
        raw[px + 2] = bb;
      }
    }
  }
  const blocks: Buffer[] = [];
  blocks.push(Buffer.from([0x78, 0x01]));
  const maxBlock = 65535;
  for (let offset = 0; offset < raw.length; offset += maxBlock) {
    const slice = raw.subarray(offset, Math.min(raw.length, offset + maxBlock));
    const isFinal = offset + maxBlock >= raw.length ? 1 : 0;
    const hdr = Buffer.alloc(5);
    hdr[0] = isFinal;
    hdr.writeUInt16LE(slice.length, 1);
    hdr.writeUInt16LE(slice.length ^ 0xffff, 3);
    blocks.push(hdr, slice);
  }
  const adlerBuf = Buffer.alloc(4);
  adlerBuf.writeUInt32BE(adler32(raw), 0);
  blocks.push(adlerBuf);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", Buffer.concat(blocks)),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Pure-Node uncompressed (STORE method 0) ZIP container with authentic CRC32 & Central Directory.
 * PNG files are already zlib-compressed, so STORE yields minimal CPU overhead and universal extraction.
 */
export function buildStoredZipArchive(
  entries: Array<{ name: string; data: Buffer }>
): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const safeName = entry.name.replace(/^\/+/, "");
    const nameBuf = Buffer.from(safeName, "utf8");
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(0, 8); // compression method: STORE (0)
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, entry.data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10); // STORE
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += 30 + nameBuf.length + size;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

// ----------------------------------------------------------------------------
// TEXT SANITIZATION, WRAPPING & HONEST PLACEHOLDER HELPERS
// ----------------------------------------------------------------------------

function mvgText(text: string): string {
  return String(text || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/['\\"`]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function estimateMvgTextWidthPx(
  text: string,
  fontSize: number,
  isMono = false
): number {
  const cleaned = mvgText(text);
  if (!cleaned) return 0;
  // Mirrors serverlessImageRenderer.ts SVG boost for <30px text + bundled DejaVu glyph metrics
  let effectiveSize = fontSize;
  if (effectiveSize < 15) effectiveSize = Math.round(effectiveSize * 1.18);
  else if (effectiveSize < 22) effectiveSize = Math.round(effectiveSize * 1.16);
  else if (effectiveSize < 30) effectiveSize = Math.round(effectiveSize * 1.10);
  const ratio = isMono ? 0.64 : 0.72;
  return Math.ceil(cleaned.length * effectiveSize * ratio);
}

function fitWidthFontSize(
  text: string,
  maxWidthPx: number,
  baseSize: number,
  minSize: number,
  isMono: boolean
): number {
  const cleaned = mvgText(text);
  if (!cleaned) return baseSize;
  for (let size = baseSize; size >= minSize; size -= 1) {
    if (estimateMvgTextWidthPx(cleaned, size, isMono) <= maxWidthPx) {
      return size;
    }
  }
  return minSize;
}

function clampTextToWidthPx(
  text: string,
  fontSize: number,
  maxWidthPx: number,
  isMono = false
): string {
  const cleaned = mvgText(text);
  if (!cleaned) return "";
  if (estimateMvgTextWidthPx(cleaned, fontSize, isMono) <= maxWidthPx) {
    return cleaned;
  }
  let trimmed = cleaned;
  while (
    trimmed.length > 3 &&
    estimateMvgTextWidthPx(`${trimmed}...`, fontSize, isMono) > maxWidthPx
  ) {
    trimmed = trimmed.slice(0, -1).trimEnd();
  }
  return trimmed.length > 0 ? `${trimmed}...` : cleaned.slice(0, 3);
}

function wrapWordsByWidth(
  text: string,
  fontSize: number,
  maxWidthPx: number,
  maxLines: number,
  isMono = false
): string[] {
  const cleaned = mvgText(text);
  if (!cleaned) return [];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const candidate = current ? `${current} ${w}` : w;
    if (estimateMvgTextWidthPx(candidate, fontSize, isMono) <= maxWidthPx) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = "";
        if (lines.length >= maxLines) break;
        if (estimateMvgTextWidthPx(w, fontSize, isMono) <= maxWidthPx) {
          current = w;
        } else {
          lines.push(clampTextToWidthPx(w, fontSize, maxWidthPx, isMono));
          if (lines.length >= maxLines) break;
        }
      } else {
        lines.push(clampTextToWidthPx(w, fontSize, maxWidthPx, isMono));
        if (lines.length >= maxLines) break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function wrapWords(text: string, maxChars: number, maxLines: number): string[] {
  const cleaned = mvgText(text);
  if (!cleaned) return [];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w.length > maxChars ? `${w.slice(0, maxChars - 1)}` : w;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

function fitCondensedFontSize(text: string, maxWidthPx: number, baseSize: number, minSize = 26): number {
  return fitWidthFontSize(text, maxWidthPx, baseSize, minSize, false);
}

function fitMonoFontSize(text: string, maxWidthPx: number, baseSize: number, minSize = 12): number {
  return fitWidthFontSize(text, maxWidthPx, baseSize, minSize, true);
}

function normalizeHex(hex: string | undefined, fallback: string): string {
  const cleaned = String(hex || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toUpperCase()}`;
  return fallback;
}

function hasUsableFile(p?: string | null): p is string {
  return Boolean(p && fs.existsSync(p) && fs.statSync(p).size > 200);
}

// ----------------------------------------------------------------------------
// IMAGEMAGICK MVG GRAPHIC PRIMITIVES (TORN PAPER, POLYWRAP, CHROME CHAINS)
// ----------------------------------------------------------------------------

function buildTornHorizontalBandMvg(
  yTop: number,
  yBottom: number,
  fill: string,
  shadowFill = "#050507",
  seed = 1
): string {
  const ptsTop: string[] = [];
  const ptsBottom: string[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const x = Math.round((i / steps) * 1080);
    const jitterTop = Math.round(Math.sin(i * 2.7 + seed * 1.9) * 9 + Math.cos(i * 5.1) * 5);
    const jitterBot = Math.round(Math.cos(i * 3.1 + seed * 2.3) * 10 + Math.sin(i * 4.4) * 5);
    ptsTop.push(`${x},${yTop + jitterTop}`);
    ptsBottom.unshift(`${x},${yBottom + jitterBot}`);
  }
  const poly = [...ptsTop, ...ptsBottom].join(" ");
  const shadowPts = [...ptsTop, ...ptsBottom]
    .map((pt) => {
      const [sx, sy] = pt.split(",").map(Number);
      return `${sx},${sy + 7}`;
    })
    .join(" ");
  return [
    `fill ${shadowFill} stroke none polygon ${shadowPts}`,
    `fill ${fill} stroke none polygon ${poly}`,
  ].join("\n");
}

function buildTornCardMvg(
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
    topPts.push(`${x},${y1 + jt}`);
    botPts.unshift(`${x},${y2 + jb}`);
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
      return `${px + 11},${py + 14}`;
    })
    .join(" ");
  return [
    `fill rgba(4,5,8,0.72) stroke none polygon ${shadowPoly}`,
    `fill ${lipColor} stroke none polygon ${lipPoly}`,
    `fill ${fill} stroke rgba(255,255,255,0.16) stroke-width 1.5 polygon ${poly}`,
  ].join("\n");
}

function buildChromeChainMvg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  links = 14,
  linkRadiusX = 20,
  linkRadiusY = 10,
  sag = 34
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
    lines.push(`push graphic-context`);
    lines.push(`translate ${cx},${cy} rotate ${altAngle.toFixed(1)}`);
    // Shadow
    lines.push(`fill none stroke rgba(0,0,0,0.65) stroke-width 7 ellipse 2,4 ${linkRadiusX},${linkRadiusY} 0,360`);
    // Dark steel core
    lines.push(`fill none stroke #475569 stroke-width 6 ellipse 0,0 ${linkRadiusX},${linkRadiusY} 0,360`);
    // Mid silver bevel
    lines.push(`fill none stroke #CBD5E1 stroke-width 3.5 ellipse -1,-1 ${linkRadiusX},${linkRadiusY} 0,360`);
    // Specular chrome glint
    lines.push(`fill none stroke #FFFFFF stroke-width 1.5 ellipse -2,-2 ${linkRadiusX - 1},${linkRadiusY - 1} 190,340`);
    lines.push(`pop graphic-context`);
  }
  return lines.join("\n");
}

function buildChromeStarMvg(cx: number, cy: number, size: number, fill = "#F8FAFC"): string {
  const rInner = Math.round(size * 0.24);
  const pts = [
    `${cx},${cy - size}`,
    `${cx + rInner},${cy - rInner}`,
    `${cx + size},${cy}`,
    `${cx + rInner},${cy + rInner}`,
    `${cx},${cy + size}`,
    `${cx - rInner},${cy + rInner}`,
    `${cx - size},${cy}`,
    `${cx - rInner},${cy - rInner}`,
  ].join(" ");
  return [
    `fill rgba(0,0,0,0.55) stroke none polygon ${cx + 3},${cy - size + 3} ${cx + rInner + 3},${cy - rInner + 3} ${cx + size + 3},${cy + 3} ${cx + rInner + 3},${cy + rInner + 3} ${cx + 3},${cy + size + 3} ${cx - rInner + 3},${cy + rInner + 3} ${cx - size + 3},${cy + 3} ${cx - rInner + 3},${cy - rInner + 3}`,
    `fill ${fill} stroke #64748B stroke-width 1.5 polygon ${pts}`,
  ].join("\n");
}

function buildChromeRivetMvg(cx: number, cy: number, radius = 12): string {
  return [
    `fill rgba(0,0,0,0.7) stroke none circle ${cx + 2},${cy + 2} ${cx + 2 + radius},${cy + 2}`,
    `fill #CBD5E1 stroke #475569 stroke-width 2 circle ${cx},${cy} ${cx + radius},${cy}`,
    `fill none stroke #FFFFFF stroke-width 1.5 circle ${cx - 2},${cy - 2} ${cx + radius - 4},${cy - 2}`,
    `fill none stroke #1E293B stroke-width 2.2 line ${cx - radius + 4},${cy - 3} ${cx + radius - 4},${cy + 3}`,
  ].join("\n");
}

function buildTranslucentTapeMvg(cx: number, cy: number, width: number, height: number, angleDeg: number): string {
  const hw = Math.round(width / 2);
  const hh = Math.round(height / 2);
  return [
    `push graphic-context`,
    `translate ${cx},${cy} rotate ${angleDeg}`,
    `fill rgba(255,255,255,0.16) stroke rgba(255,255,255,0.34) stroke-width 1.5 rectangle -${hw},-${hh} ${hw},${hh}`,
    `fill rgba(255,255,255,0.22) stroke none rectangle -${hw - 6},-${hh - 4} ${hw - 12},-${hh - 8}`,
    `pop graphic-context`,
  ].join("\n");
}

function buildPolywrapSheenMvg(x: number, y: number, w: number, h: number): string {
  return [
    `fill rgba(255,255,255,0.06) stroke rgba(255,255,255,0.22) stroke-width 2 rectangle ${x},${y} ${x + w},${y + h}`,
    `fill rgba(255,255,255,0.13) stroke none polygon ${x + 28},${y} ${x + 88},${y} ${x + w - 95},${y + h} ${x + w - 155},${y + h}`,
    `fill rgba(255,255,255,0.08) stroke none polygon ${x + 124},${y} ${x + 150},${y} ${x + w - 40},${y + h} ${x + w - 68},${y + h}`,
    `fill none stroke rgba(255,255,255,0.28) stroke-width 1.5 line ${x + 14},${y + 18} ${x + w - 14},${y + 18}`,
    `fill none stroke rgba(255,255,255,0.16) stroke-width 1 line ${x + 18},${y + h - 18} ${x + w - 18},${y + h - 18}`,
  ].join("\n");
}

function buildPromoEqStripMvg(
  x: number,
  y: number,
  barCount: number,
  barWidth: number,
  gap: number,
  maxH: number,
  accentHex: string,
  dimFill: string,
  seed = 1
): string {
  const lines: string[] = [];
  for (let i = 0; i < barCount; i++) {
    const t = Math.abs(Math.sin(i * 0.72 + seed * 1.15) * 0.65 + Math.cos(i * 1.38) * 0.35);
    const bh = Math.max(6, Math.round(maxH * Math.min(1, t + 0.18)));
    const bx = x + i * (barWidth + gap);
    const topY = y + maxH - bh;
    const isPeak = i % 3 === 0 || bh > maxH * 0.68;
    lines.push(`fill ${isPeak ? accentHex : dimFill} stroke none rectangle ${bx},${topY} ${bx + barWidth},${y + maxH}`);
    if (isPeak && bh > 12) {
      lines.push(`fill #FFFFFF stroke none rectangle ${bx},${Math.max(y, topY - 4)} ${bx + barWidth},${Math.max(y, topY - 2)}`);
    }
  }
  return lines.join("\n");
}

function buildHalftoneGridMvg(x0: number, y0: number, cols: number, rows: number, step: number, color: string): string {
  const parts: string[] = [`fill ${color} stroke none`];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x0 + c * step;
      const cy = y0 + r * step;
      parts.push(`circle ${cx},${cy} ${cx + 2},${cy}`);
    }
  }
  return parts.join(" ");
}

function buildInfoSlotChipMvg(
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  accentHex: string,
  isPlaceholder: boolean,
  isLight = false,
  displayFont = "Liberation-Sans-Narrow-Bold",
  monoFont = "JetBrains-Mono-Bold"
): string {
  const borderColor = isPlaceholder
    ? accentHex
    : isLight
    ? "rgba(17,19,24,0.22)"
    : "rgba(255,255,255,0.28)";
  const bg = isLight
    ? isPlaceholder
      ? "#FFF7ED"
      : "#FFFFFF"
    : isPlaceholder
    ? "rgba(18,16,22,0.92)"
    : "rgba(10,11,15,0.90)";
  const labelFill = isLight ? "#6B7280" : "#94A3B8";
  const valueFill = isPlaceholder
    ? isLight
      ? "#B45309"
      : "#FBBF24"
    : isLight
    ? "#111318"
    : "#F8FAFC";
  const innerWidth = Math.max(80, w - 34);
  const rawLabel = mvgText(label).toUpperCase();
  const lblSize = fitMonoFontSize(rawLabel, innerWidth, 13, 10);
  const lbl = clampTextToWidthPx(rawLabel, lblSize, innerWidth, true);

  const rawValue = mvgText(value);
  const singleLineSize = fitCondensedFontSize(rawValue, innerWidth, Math.min(24, Math.max(18, Math.floor(h * 0.31))), 15);
  const fitsSingleLine = estimateMvgTextWidthPx(rawValue, singleLineSize, false) <= innerWidth;

  const textLines: string[] = [];
  if (fitsSingleLine || h < 72) {
    const val = clampTextToWidthPx(rawValue, singleLineSize, innerWidth, false);
    textLines.push(
      `font ${displayFont} font-size ${singleLineSize} fill ${valueFill} stroke none text ${x + 18},${y + h - 16} '${val}'`
    );
  } else {
    const twoLineSize = Math.min(18, Math.max(14, Math.floor((h - 32) / 2.25)));
    const wrapped = wrapWordsByWidth(rawValue, twoLineSize, innerWidth, 2, false);
    const l0 = clampTextToWidthPx(wrapped[0] || rawValue, twoLineSize, innerWidth, false);
    const l1 = wrapped[1] ? clampTextToWidthPx(wrapped[1], twoLineSize, innerWidth, false) : "";
    if (l1) {
      textLines.push(
        `font ${displayFont} font-size ${twoLineSize} fill ${valueFill} stroke none text ${x + 18},${y + 47} '${l0}'`,
        `font ${displayFont} font-size ${twoLineSize} fill ${valueFill} stroke none text ${x + 18},${y + h - 11} '${l1}'`
      );
    } else {
      textLines.push(
        `font ${displayFont} font-size ${singleLineSize} fill ${valueFill} stroke none text ${x + 18},${y + h - 16} '${l0}'`
      );
    }
  }

  return [
    `fill ${bg} stroke ${borderColor} stroke-width ${isPlaceholder ? 2 : 1.5} rectangle ${x},${y} ${x + w},${y + h}`,
    isPlaceholder
      ? `fill ${accentHex} stroke none rectangle ${x},${y} ${x + 6},${y + h}`
      : `fill ${accentHex} stroke none rectangle ${x},${y} ${x + 8},${y + h}`,
    `font ${monoFont} font-size ${lblSize} fill ${labelFill} stroke none text ${x + 18},${y + 22} '${lbl}'`,
    ...textLines,
  ].join("\n");
}

function buildSilhouettePortraitMvg(
  cx: number,
  cy: number,
  scale: number,
  bgFill: string,
  accentHex: string,
  highlightHex: string
): string {
  const s = scale;
  const rHead = Math.round(58 * s);
  const topShoulder = Math.round(cy + 42 * s);
  const bottom = Math.round(cy + 260 * s);
  return [
    // Glow rim behind figure
    `fill ${accentHex} stroke none circle ${cx},${cy - 22 * s} ${cx + Math.round(135 * s)},${cy - 22 * s}`,
    `fill rgba(5,5,9,0.72) stroke none circle ${cx + 6},${cy - 18 * s} ${cx + Math.round(126 * s)},${cy - 18 * s}`,
    // Shoulders & jacket collar
    `fill #11131A stroke ${highlightHex} stroke-width 3 polygon ${cx - Math.round(168 * s)},${bottom} ${cx - Math.round(124 * s)},${topShoulder + 22} ${cx - Math.round(42 * s)},${topShoulder - 12} ${cx + Math.round(42 * s)},${topShoulder - 12} ${cx + Math.round(124 * s)},${topShoulder + 22} ${cx + Math.round(168 * s)},${bottom}`,
    // Inner lapel shadow & metallic chain around neck
    `fill ${bgFill} stroke none polygon ${cx - Math.round(36 * s)},${topShoulder - 10} ${cx},${topShoulder + Math.round(64 * s)} ${cx + Math.round(36 * s)},${topShoulder - 10}`,
    `fill none stroke #E2E8F0 stroke-width 4 arc ${cx - Math.round(40 * s)},${topShoulder - 14} ${cx + Math.round(40 * s)},${topShoulder + Math.round(46 * s)} 15,165`,
    // Sculpted head silhouette
    `fill #11131A stroke ${highlightHex} stroke-width 3 ellipse ${cx},${cy - Math.round(32 * s)} ${rHead},${Math.round(rHead * 1.24)} 0,360`,
    // Editorial visor / rim-lit brow accent
    `fill ${accentHex} stroke none rectangle ${cx - Math.round(44 * s)},${cy - Math.round(42 * s)} ${cx + Math.round(44 * s)},${cy - Math.round(28 * s)}`,
  ].join("\n");
}

function resolveField(
  value: string | undefined,
  placeholder: string,
  missingCollector: string[],
  cleanDisplayFallback?: string
): { text: string; isPlaceholder: boolean } {
  const cleaned = mvgText(value || "");
  if (cleaned) return { text: cleaned, isPlaceholder: false };
  missingCollector.push(placeholder);
  const displayFallback = mvgText(cleanDisplayFallback || placeholder.replace(/^\[|\]$/g, "").replace(/^ADD\s+/i, ""));
  return { text: displayFallback || "ANNOUNCEMENT TBA", isPlaceholder: false };
}

function runConvert(args: string[]): { ok: boolean; stderr: string } {
  const proc = spawnSync("convert", args, { timeout: 25000, maxBuffer: 8 * 1024 * 1024 });
  if (proc.error || proc.status !== 0) {
    return {
      ok: false,
      stderr: proc.error ? proc.error.message : (proc.stderr?.toString("utf8") || `exit_${proc.status}`),
    };
  }
  return { ok: true, stderr: "" };
}

async function runConvertAsync(args: string[]): Promise<{ ok: boolean; stderr: string }> {
  try {
    await execFileAsync("convert", args, { timeout: 25000, maxBuffer: 8 * 1024 * 1024 });
    return { ok: true, stderr: "" };
  } catch (err: any) {
    return {
      ok: false,
      stderr: err?.stderr ? String(err.stderr) : err?.message || "convert_failed",
    };
  }
}

function buildPreparePlateArgs(
  sourcePath: string,
  destPath: string,
  width: number,
  height: number,
  treatment: "monochrome_high_contrast" | "duotone" | "full_color_grade" | "sepia_archival",
  accentHex: string
): string[] {
  const baseArgs = [
    sourcePath,
    "-auto-orient",
    "-resize",
    `${width}x${height}^`,
    "-gravity",
    "Center",
    "-extent",
    `${width}x${height}`,
    "-strip",
  ];

  if (treatment === "monochrome_high_contrast") {
    baseArgs.push("-colorspace", "Gray", "-sigmoidal-contrast", "6,48%", "-modulate", "96,0,100");
  } else if (treatment === "duotone") {
    baseArgs.push("-colorspace", "Gray", "-sigmoidal-contrast", "5,50%", "-fill", accentHex, "-tint", "62");
  } else if (treatment === "sepia_archival") {
    baseArgs.push("-modulate", "126,100,100", "-colorspace", "Gray", "-fill", "#D6B792", "-tint", "55", "-sigmoidal-contrast", "4,44%");
  } else {
    baseArgs.push("-modulate", "98,108,100", "-sigmoidal-contrast", "3,50%");
  }

  baseArgs.push("-define", "png:compression-level=1", "PNG32:" + destPath);
  return baseArgs;
}

function preparePlateImage(
  sourcePath: string,
  destPath: string,
  width: number,
  height: number,
  treatment: "monochrome_high_contrast" | "duotone" | "full_color_grade" | "sepia_archival",
  accentHex: string
): boolean {
  const args = buildPreparePlateArgs(sourcePath, destPath, width, height, treatment, accentHex);
  return runConvert(args).ok && fs.existsSync(destPath);
}

async function preparePlateImageAsync(
  sourcePath: string,
  destPath: string,
  width: number,
  height: number,
  treatment: "monochrome_high_contrast" | "duotone" | "full_color_grade" | "sepia_archival",
  accentHex: string
): Promise<boolean> {
  try {
    const buf = await renderPlateBufferWithSharp({
      sourcePath,
      width,
      height,
      treatment,
      accentHex,
    });
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  }
}

// ----------------------------------------------------------------------------
// 10 GENUINELY DISTINCT 1080×1080 POSTER COMPOSITIONS
// ----------------------------------------------------------------------------

async function renderPromoPackPosterInternal(
  input: PromoPackRenderInput,
  asyncMode: boolean
): Promise<PromoPackRenderResult> {
  const execConv = asyncMode ? runConvertAsync : (args: string[]) => Promise.resolve(runConvert(args));
  const prepPlate = asyncMode
    ? preparePlateImageAsync
    : (src: string, dst: string, w: number, h: number, tr: "monochrome_high_contrast" | "duotone" | "full_color_grade" | "sepia_archival", ax: string) =>
        Promise.resolve(preparePlateImage(src, dst, w, h, tr, ax));

  const width = 1080;
  const height = 1080;
  const sig = input.styleSignature;
  const isLight = sig?.themeMode === "light";
  const primaryHex = normalizeHex(input.primaryHex, "#FF1E1E");
  const accentHex = normalizeHex(input.accentHex, "#F59E0B");
  const secondaryHex = normalizeHex(input.secondaryHex, "#E2E8F0");
  const bgHex = normalizeHex(input.bgHex || sig?.bgHex, isLight ? "#F5F0E6" : "#0B0C10");

  const displayFont = sig?.displayFont || "Liberation-Sans-Narrow-Bold";
  const monoFont = sig?.monoFont || "JetBrains-Mono-Bold";
  const inkPrimary = sig?.inkPrimary || (isLight ? "#111318" : "#F8FAFC");
  const inkSecondary = sig?.inkSecondary || (isLight ? "#374151" : "#CBD5E1");
  const inkMuted = sig?.inkMuted || (isLight ? "#6B7280" : "#94A3B8");
  const panelSurface = sig?.cardSurface || (isLight ? "#FFFFFF" : "#121318");
  const panelMuted = isLight ? "#ECE6DA" : "#161822";
  const hairline = sig?.hairlineStroke || (isLight ? "rgba(17,19,24,0.12)" : "rgba(255,255,255,0.06)");
  const echoStroke = isLight ? "rgba(17,19,24,0.16)" : "rgba(255,255,255,0.16)";
  const halftoneInk = isLight ? "rgba(17,19,24,0.16)" : "rgba(255,255,255,0.16)";

  const artistName = (mvgText(input.artistName) || "KEEDOHUB ARTIST").toUpperCase();
  const releaseTitle = (mvgText(input.releaseTitle) || "UNTITLED RELEASE").toUpperCase();
  const releaseType = (mvgText(input.releaseType) || "SINGLE").toUpperCase();
  const genre = (mvgText(input.genre) || "INDEPENDENT MUSIC").toUpperCase();
  const releaseDate = mvgText(input.releaseDate || "") || "DATE TBA";
  const songStory = mvgText(input.songStory || "");
  const lyrics = mvgText(input.lyrics || "");
  const smartLink = mvgText(input.smartLink || "");

  const hasCover = hasUsableFile(input.coverPath);
  const hasPhoto = hasUsableFile(input.artistPhotoPath);

  const missingPlaceholders: string[] = [];
  const d = input.details || {};
  const postKey = input.postTemplate.key;

  const fGigTitle = mvgText(d.gigTitle || "") || `${artistName} LIVE`;
  const fGigVenue = resolveField(d.gigVenue, "[ADD VENUE NAME]", missingPlaceholders, "VENUE ANNOUNCEMENT SOON");
  const fGigCity = resolveField(d.gigCity, "[ADD CITY]", missingPlaceholders, "CITY TBA");
  const fGigDate = resolveField(d.gigDate, "[DATE TBD]", missingPlaceholders, "DATE TBA");
  const fGigDoors = resolveField(d.gigDoorsTime, "[DOORS / SET TIME]", missingPlaceholders, "8:00 PM / 9:30 PM");
  const fTicketUrl = resolveField(d.ticketUrl, "[TICKET LINK]", missingPlaceholders, "LINK IN BIO");

  const fClubName = resolveField(d.clubName, "[ADD CLUB / VENUE]", missingPlaceholders, "CLUB NIGHT TBA");
  const fClubCity = resolveField(d.clubCity, "[ADD CITY]", missingPlaceholders, "CITY TBA");
  const fClubDate = resolveField(d.clubDate, "[DATE TBD]", missingPlaceholders, "DATE TBA");
  const fClubTime = resolveField(d.clubTime, "[SET TIME]", missingPlaceholders, "LATE SET");

  const fTourTitle = resolveField(d.tourTitle, "[ADD WEEKEND TOUR NAME]", missingPlaceholders, `${releaseTitle} WEEKEND RUN`);
  const fTourDates = resolveField(d.tourDatesSummary, "[ADD TOUR DATES]", missingPlaceholders, "WEEKEND DATES TBA");
  const fTourCities = resolveField(d.tourCities, "[ADD CITIES / STOPS]", missingPlaceholders, "SELECTED CITIES");

  const fBookEmail = resolveField(d.bookingEmail, "[ADD BOOKING EMAIL]", missingPlaceholders, "BOOKINGS VIA ARTIST BIO");
  const fBookPhone = resolveField(d.bookingPhone, "[BOOKING CONTACT]", missingPlaceholders, "MANAGEMENT DESK");
  const fBookAgent = resolveField(d.bookingAgent, "[MANAGEMENT / AGENT]", missingPlaceholders, "DIRECT & AGENCY");

  const fDownloadUrl = resolveField(d.downloadUrl || smartLink, "[ADD STREAM / DOWNLOAD LINK]", missingPlaceholders, "STREAM IN BIO");

  const fPartyVenue = resolveField(d.listeningPartyVenue, "[ADD VENUE OR STREAM LINK]", missingPlaceholders, "PRIVATE SESSION");
  const fPartyDate = resolveField(d.listeningPartyDate, "[DATE TBD]", missingPlaceholders, "DATE TBA");
  const fPartyTime = resolveField(d.listeningPartyTime, "[TIME TBD]", missingPlaceholders, "EVENING SESSION");
  const fPartyRsvp = resolveField(d.listeningPartyRsvp, "[RSVP DETAILS]", missingPlaceholders, "RSVP VIA BIO");

  const fSocialHandle = resolveField(d.socialHandle, "[ADD @HANDLE]", missingPlaceholders, `@${artistName.replace(/[^A-Z0-9]+/g, "").toLowerCase() || "artist"}`);

  const fRecapHeadline = mvgText(d.recapHeadline || "") || `${releaseTitle} CHAPTER RECAP`;
  const fRecapCity = resolveField(d.recapVenueOrCity, "[CITY / VENUE TBD]", missingPlaceholders, "WORLDWIDE");
  const fRecapNote = mvgText(d.recapSubline || "") || songStory || "Built for listeners following the journey from first demo to stage.";

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-promo-"));
  const rendererNotes: string[] = [];

  try {
    const outPath = path.join(tmpDir, "poster_out.png");
    const bgPath = path.join(tmpDir, "bg.png");

    // Step 1: Build artist-unique atmospheric paper plate driven by ArtistStyleSignature
    const seedShift = (Math.abs(Number(input.seedOffset) || 0) * 47) % 240;
    const spot1X = sig ? ((sig.spot1X + seedShift) % 920) + 80 : 880;
    const spot1Y = sig ? ((sig.spot1Y + seedShift) % 420) + 80 : 220;
    const spot2X = sig ? ((sig.spot2X + seedShift) % 920) + 80 : 160;
    const spot2Y = sig ? ((sig.spot2Y + seedShift) % 340) + 660 : 920;
    const inset = sig?.gridInset || 56;
    const motif = sig?.motif || "editorial_frame";
    const motifMvg: string[] = [];
    const motifLineColor = isLight ? "rgba(17,19,24,0.09)" : "rgba(255,255,255,0.06)";
    const motifFillColor = isLight ? "rgba(17,19,24,0.035)" : "rgba(255,255,255,0.035)";

    if (motif === "concentric_rings") {
      motifMvg.push(
        `fill none stroke ${motifLineColor} stroke-width 2 circle ${spot1X},${spot1Y} ${spot1X + 260},${spot1Y}`,
        `fill none stroke ${motifLineColor} stroke-width 1.5 circle ${spot1X},${spot1Y} ${spot1X + 420},${spot1Y}`,
        `fill none stroke ${motifLineColor} stroke-width 1.5 circle ${spot2X},${spot2Y} ${spot2X + 190},${spot2Y}`
      );
    } else if (motif === "diagonal_slash") {
      motifMvg.push(
        `fill ${motifFillColor} stroke none polygon 0,${Math.round(spot1Y * 0.5)} 1080,0 1080,${Math.round(spot1Y * 0.5 + 220)} 0,${Math.round(spot1Y * 0.5 + 520)}`,
        `fill none stroke ${primaryHex} stroke-width 2 line 0,980 1080,140`
      );
    } else if (motif === "split_monolith") {
      const splitX = Math.max(360, Math.min(720, spot1X));
      motifMvg.push(
        `fill ${motifFillColor} stroke none rectangle ${splitX},0 1080,1080`,
        `fill none stroke ${motifLineColor} stroke-width 2 line ${splitX},0 ${splitX},1080`
      );
    } else if (motif === "corner_brackets") {
      const bl = 96;
      const bracketInk = isLight ? "rgba(17,19,24,0.22)" : "rgba(255,255,255,0.16)";
      motifMvg.push(
        `fill none stroke ${bracketInk} stroke-width 3 line ${inset},${inset} ${inset + bl},${inset}`,
        `fill none stroke ${bracketInk} stroke-width 3 line ${inset},${inset} ${inset},${inset + bl}`,
        `fill none stroke ${bracketInk} stroke-width 3 line ${1080 - inset},${1080 - inset} ${1080 - inset - bl},${1080 - inset}`,
        `fill none stroke ${bracketInk} stroke-width 3 line ${1080 - inset},${1080 - inset} ${1080 - inset},${1080 - inset - bl}`
      );
    } else if (motif === "swiss_crossgrid") {
      motifMvg.push(
        `fill none stroke ${motifLineColor} stroke-width 1 line 360,0 360,1080`,
        `fill none stroke ${motifLineColor} stroke-width 1 line 720,0 720,1080`,
        `fill none stroke ${motifLineColor} stroke-width 1 line 0,360 1080,360`,
        `fill none stroke ${motifLineColor} stroke-width 1 line 0,720 1080,720`
      );
    }

    const bgVeil1 = isLight ? "rgba(248,244,236,0.74)" : "rgba(10,11,16,0.82)";
    const bgVeil2 = isLight ? "rgba(248,244,236,0.78)" : "rgba(10,11,16,0.84)";
    const bgMvg = [
      `fill ${bgHex} stroke none rectangle 0,0 1080,1080`,
      `fill ${primaryHex} stroke none circle ${spot1X},${spot1Y} ${spot1X + 360},${spot1Y}`,
      `fill ${bgVeil1} stroke none rectangle 0,0 1080,1080`,
      `fill ${accentHex} stroke none circle ${spot2X},${spot2Y} ${spot2X + 300},${spot2Y}`,
      `fill ${bgVeil2} stroke none rectangle 0,0 1080,1080`,
      sig?.accentBarSide === "left"
        ? `fill ${primaryHex} stroke none rectangle 0,0 10,1080`
        : sig?.accentBarSide === "split"
        ? `fill ${primaryHex} stroke none rectangle 0,0 540,8`
        : `fill ${primaryHex} stroke none rectangle 0,0 1080,8`,
      `fill none stroke ${hairline} stroke-width 1 line ${inset},0 ${inset},1080`,
      `fill none stroke ${hairline} stroke-width 1 line ${1080 - inset},0 ${1080 - inset},1080`,
      `fill none stroke ${hairline} stroke-width 1 line 0,${inset} 1080,${inset}`,
      `fill none stroke ${hairline} stroke-width 1 line 0,${1080 - inset} 1080,${1080 - inset}`,
      ...motifMvg,
    ].join("\n");

    let bgBuffer: Buffer;
    try {
      bgBuffer = await renderAtmosphericBgWithSharp({
        w: width,
        h: height,
        bgHex,
        primaryHex,
        accentHex,
        isLight,
        motif: sig?.motif,
        seed: Number(input.seedOffset || 1),
      });
      fs.writeFileSync(bgPath, bgBuffer);
    } catch (bgErr: any) {
      rendererNotes.push(`node_png_fallback: ${bgErr?.message || "bg_render_failed"}`);
      return {
        buffer: buildSolidPromoPngFallback(width, height, bgHex, primaryHex),
        width,
        height,
        rendererUsed: "node_png_fallback",
        rendererNotes,
        usedCoverArt: false,
        usedArtistPhoto: false,
        missingPlaceholders: Array.from(new Set(missingPlaceholders)),
      };
    }

    const photoPlatePath = path.join(tmpDir, "plate_photo.png");
    const coverPlatePath = path.join(tmpDir, "plate_cover.png");
    let usedArtistPhoto = false;
    let usedCoverArt = false;

    const primaryImageSource = hasPhoto ? input.artistPhotoPath! : hasCover ? input.coverPath! : null;
    const secondaryImageSource = hasCover ? input.coverPath! : hasPhoto ? input.artistPhotoPath! : null;

    const compositeArgs: string[] = [bgPath];
    const overlayMvg: string[] = [];

    if (postKey === "promo_01_next_gig") {
      if (primaryImageSource && await prepPlate(primaryImageSource, photoPlatePath, 496, 688, "monochrome_high_contrast", primaryHex)) {
        usedArtistPhoto = hasPhoto;
        usedCoverArt = !hasPhoto && hasCover;
        overlayMvg.push(buildTornCardMvg(490, 96, 1028, 826, panelSurface, "#EAE4D7", 1));
        compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));
        compositeArgs.push(photoPlatePath, "-geometry", "+512+114", "-composite");
      } else {
        overlayMvg.push(buildTornCardMvg(490, 96, 1028, 826, panelMuted, "#EAE4D7", 1));
        overlayMvg.push(buildSilhouettePortraitMvg(760, 440, 1.15, panelMuted, primaryHex, secondaryHex));
      }

      const gigTitleSize = fitCondensedFontSize(fGigTitle, 420, 42, 22);
      const gigTitleText = clampTextToWidthPx(fGigTitle, gigTitleSize, 420, false);
      const gigGenreSize = fitMonoFontSize(genre, 420, 17, 12);
      const gigGenreText = clampTextToWidthPx(genre, gigGenreSize, 420, true);
      const doorsLine = `DOORS / SET: ${fGigDoors.text}`;
      const doorsSize = fitMonoFontSize(doorsLine, 956, 15, 11);
      const doorsText = clampTextToWidthPx(doorsLine, doorsSize, 956, true);
      const ticketLine = `TICKETS: ${fTicketUrl.text}`;
      const ticketSize = fitCondensedFontSize(ticketLine, 956, 36, 18);
      const ticketText = clampTextToWidthPx(ticketLine, ticketSize, 956, false);

      overlayMvg.push(
        buildTranslucentTapeMvg(535, 118, 128, 34, -36),
        buildTranslucentTapeMvg(992, 124, 120, 34, 34),
        `fill ${primaryHex} stroke none polygon 42,68 456,68 428,118 42,118`,
        `font ${monoFont} font-size 17 fill #FFFFFF stroke none text 60,99 'LIVE PERFORMANCE // NEXT GIG'`,
        `font ${displayFont} font-size 104 fill none stroke ${echoStroke} stroke-width 2.5 text 44,234 'NEXT GIG'`,
        `font ${displayFont} font-size 132 fill ${inkPrimary} stroke none text 48,354 'NEXT'`,
        `font ${displayFont} font-size 138 fill ${primaryHex} stroke none text 48,480 'GIG'`,
        `font ${displayFont} font-size ${gigTitleSize} fill ${inkPrimary} stroke none text 48,554 '${gigTitleText}'`,
        `font ${monoFont} font-size ${gigGenreSize} fill ${isLight ? primaryHex : accentHex} stroke none text 48,594 '${gigGenreText}'`,
        buildTornHorizontalBandMvg(840, 1026, "#ECE6DA", "#040508", 2),
        buildChromeChainMvg(500, 818, 1028, 862, 11, 18, 9, 14),
        buildInfoSlotChipMvg(48, 624, 424, 78, "VENUE", fGigVenue.text, primaryHex, fGigVenue.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(48, 716, 206, 78, "CITY", fGigCity.text, accentHex, fGigCity.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(266, 716, 206, 78, "DATE", fGigDate.text, accentHex, fGigDate.isPlaceholder, isLight, displayFont, monoFont),
        `font ${monoFont} font-size ${doorsSize} fill #111827 stroke none text 58,906 '${doorsText}'`,
        `font ${displayFont} font-size ${ticketSize} fill #090A0F stroke none text 58,966 '${ticketText}'`,
        buildChromeRivetMvg(58, 868, 11),
        buildChromeRivetMvg(1022, 868, 11),
        buildChromeStarMvg(456, 174, 22, inkPrimary)
      );
    } else if (postKey === "promo_02_night_club") {
      if (primaryImageSource && await prepPlate(primaryImageSource, photoPlatePath, 760, 760, "duotone", primaryHex)) {
        usedArtistPhoto = hasPhoto;
        usedCoverArt = !hasPhoto && hasCover;
        compositeArgs.push(photoPlatePath, "-geometry", "+252+138", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${primaryHex} stroke-width 2 rectangle 252,138 1012,898`);
        overlayMvg.push(buildSilhouettePortraitMvg(632, 480, 1.25, panelMuted, primaryHex, "#FFFFFF"));
      }
      const leftColumnVeil = isLight ? "rgba(245,240,230,0.88)" : "rgba(9,10,15,0.78)";
      const apertureVeil = isLight ? "rgba(245,240,230,0.28)" : "rgba(9,10,15,0.52)";
      const clubArtistSize = fitCondensedFontSize(artistName, 540, 56, 28);
      const clubArtistText = clampTextToWidthPx(artistName, clubArtistSize, 540, false);
      const clubFooterRaw = `FEATURING ${releaseTitle} // ${genre}`;
      const clubFooterSize = fitMonoFontSize(clubFooterRaw, 496, 15, 11);
      const clubFooterText = clampTextToWidthPx(clubFooterRaw, clubFooterSize, 496, true);
      overlayMvg.push(
        `fill ${leftColumnVeil} stroke none rectangle 0,0 280,1080`,
        `fill ${apertureVeil} stroke ${primaryHex} stroke-width 2 polygon 252,138 1012,138 1012,898 252,898`,
        buildPolywrapSheenMvg(252, 138, 760, 760),
        buildChromeChainMvg(20, 170, 1060, 110, 18, 20, 10, 42),
        `font ${displayFont} font-size 144 fill none stroke ${isLight ? inkPrimary : secondaryHex} stroke-width 3 text 52,312 'NIGHT'`,
        `font ${displayFont} font-size 148 fill ${primaryHex} stroke ${isLight ? "#FFFFFF" : "#090A0F"} stroke-width 2 text 52,458 'CLUB'`,
        `font ${monoFont} font-size 18 fill ${inkPrimary} stroke none text 58,512 'LIVE CLUB APPEARANCE'`,
        `font ${displayFont} font-size ${clubArtistSize} fill ${inkPrimary} stroke ${isLight ? "#FFFFFF" : "#090A0F"} stroke-width 1.5 text 56,592 '${clubArtistText}'`,
        buildTornCardMvg(48, 656, 594, 1014, panelSurface, primaryHex, 5),
        buildInfoSlotChipMvg(72, 684, 496, 74, "CLUB / VENUE", fClubName.text, primaryHex, fClubName.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(72, 770, 240, 74, "CITY", fClubCity.text, accentHex, fClubCity.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(328, 770, 240, 74, "DATE", fClubDate.text, accentHex, fClubDate.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(72, 856, 496, 74, "SET TIME", fClubTime.text, primaryHex, fClubTime.isPlaceholder, isLight, displayFont, monoFont),
        `font ${monoFont} font-size ${clubFooterSize} fill ${inkSecondary} stroke none text 74,974 '${clubFooterText}'`,
        buildChromeStarMvg(964, 964, 28, secondaryHex),
        buildTranslucentTapeMvg(630, 146, 150, 32, -8)
      );
    } else if (postKey === "promo_03_weekend_tour") {
      overlayMvg.push(
        `fill ${panelSurface} stroke ${hairline} stroke-width 2 rectangle 36,36 1044,1044`,
        `fill ${primaryHex} stroke none rectangle 36,36 228,1044`,
        `push graphic-context`,
        `translate 166,996 rotate -90`,
        `font ${displayFont} font-size 120 fill ${isLight ? "#FFFFFF" : "#0B0C10"} stroke none text 0,0 'WEEKEND'`,
        `pop graphic-context`,
        `push graphic-context`,
        `translate 284,996 rotate -90`,
        `font ${displayFont} font-size 116 fill none stroke ${isLight ? primaryHex : secondaryHex} stroke-width 2.5 text 0,0 'TOUR RUN'`,
        `pop graphic-context`
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      if (primaryImageSource && await prepPlate(primaryImageSource, photoPlatePath, 676, 360, "monochrome_high_contrast", accentHex)) {
        usedArtistPhoto = hasPhoto;
        usedCoverArt = !hasPhoto && hasCover;
        compositeArgs.push(photoPlatePath, "-geometry", "+332+76", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${inkMuted} stroke-width 2 rectangle 332,76 1008,436`);
        overlayMvg.push(buildSilhouettePortraitMvg(670, 260, 0.72, panelMuted, primaryHex, "#FFFFFF"));
      }

      const tourArtistSize = fitCondensedFontSize(artistName, 670, 68, 30);
      const tourArtistText = clampTextToWidthPx(artistName, tourArtistSize, 670, false);
      const tourTitleSize = fitCondensedFontSize(fTourTitle.text, 670, 40, 22);
      const tourTitleText = clampTextToWidthPx(fTourTitle.text, tourTitleSize, 670, false);
      const tourHeaderRaw = `OFFICIAL WEEKEND ITINERARY // ${genre}`;
      const tourHeaderSize = fitMonoFontSize(tourHeaderRaw, 600, 15, 11);
      const tourHeaderText = clampTextToWidthPx(tourHeaderRaw, tourHeaderSize, 600, true);
      const tourDateSize = fitCondensedFontSize(fTourDates.text, 588, 28, 17);
      const tourDateText = clampTextToWidthPx(fTourDates.text, tourDateSize, 588, false);
      const cityLines = wrapWordsByWidth(fTourCities.text, 28, 588, 2, false);
      const city0 = clampTextToWidthPx(cityLines[0] || fTourCities.text, 28, 588, false);
      const city1 = cityLines[1] ? clampTextToWidthPx(cityLines[1], 26, 588, false) : "";
      const tourTicketsLine = clampTextToWidthPx(`TICKETS & UPDATES: ${fTicketUrl.text}`, 15, 588, true);
      const tourFooterRaw = `${releaseTitle} ERA // OFFICIAL LIVE ROUTING`;
      const tourFooterSize = fitMonoFontSize(tourFooterRaw, 668, 16, 11);
      const tourFooterText = clampTextToWidthPx(tourFooterRaw, tourFooterSize, 668, true);

      overlayMvg.push(
        buildPolywrapSheenMvg(332, 76, 676, 360),
        buildTranslucentTapeMvg(360, 86, 114, 30, -35),
        buildTranslucentTapeMvg(980, 424, 114, 30, -35),
        `font ${displayFont} font-size ${tourArtistSize} fill ${inkPrimary} stroke none text 334,514 '${tourArtistText}'`,
        `font ${displayFont} font-size ${tourTitleSize} fill none stroke ${primaryHex} stroke-width 2 text 334,568 '${tourTitleText}'`,
        buildChromeChainMvg(332, 594, 1008, 594, 14, 17, 8, 6),
        buildTornCardMvg(326, 628, 1012, 960, "#ECE6DA", primaryHex, 7),
        `font ${monoFont} font-size ${tourHeaderSize} fill #111827 stroke none text 358,666 '${tourHeaderText}'`,
        `fill #111827 stroke none rectangle 358,686 980,764`,
        `font ${monoFont} font-size 14 fill ${accentHex} stroke none text 376,712 'DATES'`,
        `font ${displayFont} font-size ${tourDateSize} fill #F8FAFC stroke none text 376,748 '${tourDateText}'`,
        `fill #181A22 stroke none rectangle 358,780 980,918`,
        `font ${monoFont} font-size 14 fill ${primaryHex} stroke none text 376,806 'ROUTING & CITIES'`,
        `font ${displayFont} font-size 28 fill #FFFFFF stroke none text 376,852 '${city0}'`,
        city1
          ? `font ${displayFont} font-size 26 fill #CBD5E1 stroke none text 376,894 '${city1}'`
          : `font ${monoFont} font-size 15 fill #94A3B8 stroke none text 376,894 '${tourTicketsLine}'`,
        `font ${monoFont} font-size ${tourFooterSize} fill ${inkMuted} stroke none text 334,1012 '${tourFooterText}'`
      );
    } else if (postKey === "promo_04_artist_poster") {
      const bgEcho = artistName.slice(0, 12);
      overlayMvg.push(
        `font ${displayFont} font-size 168 fill none stroke ${echoStroke} stroke-width 2.5 text 40,210 '${bgEcho}'`,
        `font ${displayFont} font-size 168 fill none stroke ${echoStroke} stroke-width 2.5 text 40,560 '${bgEcho}'`,
        `font ${displayFont} font-size 168 fill none stroke ${echoStroke} stroke-width 2.5 text 40,910 '${bgEcho}'`
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      if (primaryImageSource && await prepPlate(primaryImageSource, photoPlatePath, 680, 740, "full_color_grade", primaryHex)) {
        usedArtistPhoto = hasPhoto;
        usedCoverArt = !hasPhoto && hasCover;
        overlayMvg.push(`fill ${isLight ? "rgba(17,19,24,0.22)" : "rgba(0,0,0,0.65)"} stroke none rectangle 216,126 896,866`);
        compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));
        compositeArgs.push(photoPlatePath, "-geometry", "+200+106", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${secondaryHex} stroke-width 2 rectangle 200,106 880,846`);
        overlayMvg.push(buildSilhouettePortraitMvg(540, 470, 1.32, panelMuted, primaryHex, accentHex));
      }

      const bottomCardBg = isLight ? "rgba(255,255,255,0.94)" : "rgba(9,10,15,0.88)";
      const posterArtistSize = fitCondensedFontSize(artistName, 920, 108, 40);
      const posterArtistText = clampTextToWidthPx(artistName, posterArtistSize, 920, false);
      const posterSubRaw = `${genre}  //  FEATURED: ${releaseTitle}`;
      const posterSubSize = fitMonoFontSize(posterSubRaw, 920, 20, 13);
      const posterSubText = clampTextToWidthPx(posterSubRaw, posterSubSize, 920, true);
      const posterMetaRaw = `KEEDOHUB ARTIST EDITION  //  ${releaseDate}`;
      const posterMetaSize = fitMonoFontSize(posterMetaRaw, 920, 15, 11);
      const posterMetaText = clampTextToWidthPx(posterMetaRaw, posterMetaSize, 920, true);

      overlayMvg.push(
        buildPolywrapSheenMvg(182, 88, 716, 776),
        buildTranslucentTapeMvg(208, 108, 134, 34, -40),
        buildTranslucentTapeMvg(872, 108, 134, 34, 40),
        buildChromeStarMvg(152, 152, 34, inkPrimary),
        buildChromeStarMvg(928, 796, 34, accentHex),
        `fill ${primaryHex} stroke none rectangle 74,74 378,118`,
        `font ${monoFont} font-size 16 fill #FFFFFF stroke none text 92,103 'OFFICIAL ARTIST POSTER'`,
        `fill ${bottomCardBg} stroke ${primaryHex} stroke-width 2 rectangle 54,792 1026,1022`,
        `font ${displayFont} font-size ${posterArtistSize} fill ${inkPrimary} stroke none text 78,906 '${posterArtistText}'`,
        `font ${monoFont} font-size ${posterSubSize} fill ${isLight ? primaryHex : accentHex} stroke none text 80,964 '${posterSubText}'`,
        `font ${monoFont} font-size ${posterMetaSize} fill ${inkMuted} stroke none text 80,1000 '${posterMetaText}'`
      );
    } else if (postKey === "promo_05_out_now") {
      const innerMatte = isLight ? "rgba(250,246,237,0.86)" : "rgba(10,11,16,0.82)";
      overlayMvg.push(
        `fill ${primaryHex} stroke none polygon 0,0 640,0 440,1080 0,1080`,
        `fill ${innerMatte} stroke none rectangle 48,48 1032,1032`
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      overlayMvg.push(
        `fill #0D0E12 stroke #475569 stroke-width 4 circle 688,430 960,430`,
        `fill none stroke rgba(255,255,255,0.14) stroke-width 2 circle 688,430 924,430`,
        `fill none stroke rgba(255,255,255,0.10) stroke-width 2 circle 688,430 882,430`,
        `fill ${accentHex} stroke #111827 stroke-width 3 circle 688,430 762,430`,
        `fill #0B0C10 stroke none circle 688,430 704,430`
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      const coverSrc = secondaryImageSource || primaryImageSource;
      if (coverSrc && await prepPlate(coverSrc, coverPlatePath, 540, 540, "full_color_grade", primaryHex)) {
        usedCoverArt = hasCover;
        usedArtistPhoto = !hasCover && hasPhoto;
        overlayMvg.push(`fill rgba(0,0,0,0.45) stroke none rectangle 154,174 694,714`);
        compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));
        compositeArgs.push(coverPlatePath, "-geometry", "+134+154", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${secondaryHex} stroke-width 3 rectangle 134,154 674,694`);
        overlayMvg.push(buildSilhouettePortraitMvg(404, 420, 0.95, panelMuted, primaryHex, accentHex));
      }

      const outTitleSize = fitCondensedFontSize(releaseTitle, 936, 78, 34);
      const outTitleText = clampTextToWidthPx(releaseTitle, outTitleSize, 936, false);
      const outSubRaw = `${artistName}  //  ${releaseType} ON ALL PLATFORMS`;
      const outSubSize = fitMonoFontSize(outSubRaw, 936, 19, 12);
      const outSubText = clampTextToWidthPx(outSubRaw, outSubSize, 936, true);

      overlayMvg.push(
        buildPolywrapSheenMvg(134, 154, 540, 540),
        buildChromeChainMvg(80, 128, 740, 168, 12, 18, 9, 18),
        buildPromoEqStripMvg(64, 712, 30, 6, 4, 34, accentHex, echoStroke, 5),
        `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text 392,742 '00:00  /  MASTER FREQUENCY'`,
        `font ${displayFont} font-size 78 fill none stroke ${echoStroke} stroke-width 2 text 64,810 'OUT NOW  //  STREAM'`,
        `font ${displayFont} font-size 92 fill ${primaryHex} stroke none text 64,852 'OUT NOW'`,
        `font ${displayFont} font-size 92 fill none stroke ${isLight ? inkPrimary : secondaryHex} stroke-width 2.5 text 576,852 'STREAM'`,
        `font ${displayFont} font-size ${outTitleSize} fill ${inkPrimary} stroke none text 64,942 '${outTitleText}'`,
        `font ${monoFont} font-size ${outSubSize} fill ${isLight ? primaryHex : accentHex} stroke none text 66,988 '${outSubText}'`,
        `fill ${accentHex} stroke #FFFFFF stroke-width 2.5 circle 650,210 722,210`,
        `font ${monoFont} font-size 14 fill #0B0C10 stroke none text 618,202 'STREAM'`,
        `font ${displayFont} font-size 24 fill #0B0C10 stroke none text 626,232 'NOW'`
      );
    } else if (postKey === "promo_06_booking_promo") {
      if (primaryImageSource && await prepPlate(primaryImageSource, photoPlatePath, 476, 960, "monochrome_high_contrast", primaryHex)) {
        usedArtistPhoto = hasPhoto;
        usedCoverArt = !hasPhoto && hasCover;
        compositeArgs.push(photoPlatePath, "-geometry", "+54+60", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${hairline} stroke-width 2 rectangle 54,60 530,1020`);
        overlayMvg.push(buildSilhouettePortraitMvg(292, 520, 1.24, panelMuted, primaryHex, "#FFFFFF"));
      }

      const rightColumnBg = isLight ? "rgba(255,255,255,0.94)" : "rgba(14,16,22,0.94)";
      const bookHeaderSize = fitMonoFontSize("BOOKINGS & LIVE AVAILABILITY", 436, 18, 12);
      const bookHeadlineSize = fitCondensedFontSize("BOOKING", 448, 86, 56);
      const bookArtistSize = fitCondensedFontSize(artistName, 448, 64, 28);
      const bookArtistText = clampTextToWidthPx(artistName, bookArtistSize, 448, false);
      const bookGenreRaw = `${genre} // OFFICIAL ROSTER`;
      const bookGenreSize = fitMonoFontSize(bookGenreRaw, 448, 14, 11);
      const bookGenreText = clampTextToWidthPx(bookGenreRaw, bookGenreSize, 448, true);
      const bookCardLine1 = clampTextToWidthPx("LIVE SET // FESTIVAL // CLUB // PRESS", 14, 408, true);
      const bookDropRaw = `DROP: ${releaseTitle}`;
      const bookDropSize = fitCondensedFontSize(bookDropRaw, 408, 28, 18);
      const bookDropText = clampTextToWidthPx(bookDropRaw, bookDropSize, 408, false);
      const bookCardLine3 = clampTextToWidthPx("EPK & STAGE RIDER AVAILABLE ON REQUEST", 13, 408, true);

      overlayMvg.push(
        buildPolywrapSheenMvg(54, 60, 476, 960),
        buildTranslucentTapeMvg(532, 130, 110, 32, 42),
        `fill ${rightColumnBg} stroke ${primaryHex} stroke-width 2 rectangle 518,92 1026,988`,
        `fill ${primaryHex} stroke none rectangle 518,92 1026,158`,
        `font ${monoFont} font-size ${bookHeaderSize} fill #FFFFFF stroke none text 546,133 'BOOKINGS & LIVE AVAILABILITY'`,
        `font ${displayFont} font-size ${bookHeadlineSize} fill none stroke ${inkPrimary} stroke-width 2.5 text 546,262 'BOOKING'`,
        `font ${displayFont} font-size ${bookArtistSize} fill ${isLight ? primaryHex : accentHex} stroke none text 546,350 '${bookArtistText}'`,
        `font ${monoFont} font-size ${bookGenreSize} fill ${inkSecondary} stroke none text 546,390 '${bookGenreText}'`,
        buildChromeChainMvg(546, 430, 998, 430, 10, 16, 8, 6),
        buildInfoSlotChipMvg(546, 472, 452, 84, "BOOKING EMAIL", fBookEmail.text, primaryHex, fBookEmail.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(546, 572, 452, 84, "MANAGEMENT / AGENT", fBookAgent.text, accentHex, fBookAgent.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(546, 672, 452, 84, "DIRECT CONTACT / PHONE", fBookPhone.text, primaryHex, fBookPhone.isPlaceholder, isLight, displayFont, monoFont),
        buildTornCardMvg(546, 782, 998, 948, "#ECE6DA", accentHex, 9),
        `font ${monoFont} font-size 14 fill #111827 stroke none text 568,828 '${bookCardLine1}'`,
        `font ${displayFont} font-size ${bookDropSize} fill #0B0C10 stroke none text 568,876 '${bookDropText}'`,
        `font ${monoFont} font-size 13 fill #334155 stroke none text 568,918 '${bookCardLine3}'`,
        buildChromeRivetMvg(538, 114, 9),
        buildChromeRivetMvg(1004, 968, 9)
      );
    } else if (postKey === "promo_07_mixtape_download") {
      const mixHeaderText = "MIXTAPE // DIGITAL DOWNLOAD";
      const mixHeaderSize = fitCondensedFontSize(mixHeaderText, 960, 60, 38);
      const mixSubRaw = `OFFICIAL RELEASE EDITION  //  ${releaseType}`;
      const mixSubSize = fitMonoFontSize(mixSubRaw, 960, 17, 12);
      const mixSubText = clampTextToWidthPx(mixSubRaw, mixSubSize, 960, true);

      overlayMvg.push(
        `fill ${primaryHex} stroke none polygon 0,210 1080,68 1080,278 0,420`,
        buildTornHorizontalBandMvg(76, 210, "#ECE6DA", "#040508", 4),
        `font ${displayFont} font-size ${mixHeaderSize} fill #0B0C10 stroke none text 54,158 '${mixHeaderText}'`,
        `font ${monoFont} font-size ${mixSubSize} fill #334155 stroke none text 56,194 '${mixSubText}'`
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      // Compact 490x490 artwork at left (x=66..556) leaving 436px clean typography rail (x=590..1026)
      const mixImg = secondaryImageSource || primaryImageSource;
      if (mixImg && await prepPlate(mixImg, coverPlatePath, 490, 490, "monochrome_high_contrast", accentHex)) {
        usedCoverArt = hasCover;
        usedArtistPhoto = !hasCover && hasPhoto;
        overlayMvg.push(`fill rgba(0,0,0,0.45) stroke ${accentHex} stroke-width 3 rectangle 60,264 562,766`);
        compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));
        compositeArgs.push(coverPlatePath, "-geometry", "+66+270", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${accentHex} stroke-width 3 rectangle 66,270 556,760`);
        overlayMvg.push(buildSilhouettePortraitMvg(311, 515, 0.9, panelMuted, primaryHex, "#FFFFFF"));
      }

      const streamSize = fitCondensedFontSize("STREAM", 430, 74, 52);
      const downloadSize = fitCondensedFontSize("DOWNLOAD", 430, 72, 46);
      const mixTitleSize = fitCondensedFontSize(releaseTitle, 430, 48, 24);
      const mixTitleText = clampTextToWidthPx(releaseTitle, mixTitleSize, 430, false);
      const mixByRaw = `BY ${artistName}`;
      const mixBySize = fitMonoFontSize(mixByRaw, 430, 18, 12);
      const mixByText = clampTextToWidthPx(mixByRaw, mixBySize, 430, true);
      const mixFooterRaw = `FORMAT: HQ DIGITAL MASTER  //  GENRE: ${genre}  //  DATE: ${releaseDate}`;
      const mixFooterSize = fitMonoFontSize(mixFooterRaw, 964, 16, 11);
      const mixFooterText = clampTextToWidthPx(mixFooterRaw, mixFooterSize, 964, true);

      overlayMvg.push(
        buildPolywrapSheenMvg(66, 270, 490, 490),
        buildTranslucentTapeMvg(88, 286, 124, 32, -38),
        buildTranslucentTapeMvg(538, 742, 124, 32, -38),
        buildChromeStarMvg(626, 324, 28, inkPrimary),
        `font ${displayFont} font-size ${streamSize} fill none stroke ${inkPrimary} stroke-width 2.2 text 590,432 'STREAM'`,
        `font ${displayFont} font-size ${downloadSize} fill ${isLight ? primaryHex : accentHex} stroke none text 590,514 'DOWNLOAD'`,
        `font ${displayFont} font-size ${mixTitleSize} fill ${inkPrimary} stroke none text 590,588 '${mixTitleText}'`,
        `font ${monoFont} font-size ${mixBySize} fill ${inkSecondary} stroke none text 590,628 '${mixByText}'`,
        buildPromoEqStripMvg(590, 720, 32, 7, 5, 38, primaryHex, echoStroke, 7),
        buildChromeChainMvg(588, 678, 1020, 658, 10, 15, 8, 10),
        buildInfoSlotChipMvg(54, 834, 972, 92, "OFFICIAL STREAM & DOWNLOAD LINK", fDownloadUrl.text, primaryHex, fDownloadUrl.isPlaceholder, isLight, displayFont, monoFont),
        `font ${monoFont} font-size ${mixFooterSize} fill ${inkMuted} stroke none text 58,986 '${mixFooterText}'`
      );
    } else if (postKey === "promo_08_listening_party") {
      const spineLabelRaw = `EXCLUSIVE LISTENING SESSION  //  ${releaseDate}`;
      const spineLabel = clampTextToWidthPx(spineLabelRaw, 22, 860, true);
      overlayMvg.push(
        `fill ${panelSurface} stroke ${hairline} stroke-width 2 rectangle 52,52 1028,1028`,
        `fill ${accentHex} stroke none rectangle 52,52 146,1028`,
        `push graphic-context`,
        `translate 114,988 rotate -90`,
        `font ${monoFont} font-size 22 fill #0B0C10 stroke none text 0,0 '${spineLabel}'`,
        `pop graphic-context`
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      const discSrc = secondaryImageSource || primaryImageSource;
      const circlePlatePath = path.join(tmpDir, "plate_circle.png");
      if (discSrc) {
        let circleReady = false;
        if (asyncMode) {
          try {
            const circleBuf = await renderPlateBufferWithSharp({
              sourcePath: discSrc,
              width: 408,
              height: 408,
              treatment: "full_color_grade",
              accentHex,
              circularMask: true,
            });
            fs.writeFileSync(circlePlatePath, circleBuf);
            circleReady = fs.existsSync(circlePlatePath);
          } catch (circleErr: any) {
            rendererNotes.push(`promo_08_circle_sharp_failed: ${circleErr?.message || "unknown"}`);
          }
        }
        if (!circleReady && !asyncMode && (await prepPlate(discSrc, coverPlatePath, 408, 408, "full_color_grade", accentHex))) {
          const maskOk = (await execConv([
            coverPlatePath,
            "(",
            "-size",
            "408x408",
            "xc:black",
            "-fill",
            "white",
            "-draw",
            "circle 204,204 204,6",
            ")",
            "-alpha",
            "off",
            "-compose",
            "CopyOpacity",
            "-composite",
            "PNG32:" + circlePlatePath,
          ])).ok;
          circleReady = maskOk && fs.existsSync(circlePlatePath);
        }
        if (circleReady) {
          usedCoverArt = hasCover;
          usedArtistPhoto = !hasCover && hasPhoto;
          compositeArgs.push(circlePlatePath, "-geometry", "+578+130", "-composite");
        } else {
          overlayMvg.push(`fill ${panelMuted} stroke ${accentHex} stroke-width 4 circle 782,334 986,334`);
          overlayMvg.push(buildSilhouettePortraitMvg(782, 334, 0.72, panelMuted, primaryHex, "#FFFFFF"));
        }
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${accentHex} stroke-width 4 circle 782,334 986,334`);
        overlayMvg.push(buildSilhouettePortraitMvg(782, 334, 0.72, panelMuted, primaryHex, "#FFFFFF"));
      }

      // Strictly keep left column text inside x=184..548 (width 364px) so circle art at x=578 stays 100% clear
      const listeningSize = fitCondensedFontSize("LISTENING", 360, 74, 48);
      const partySize = fitCondensedFontSize("PARTY", 360, 88, 56);
      const lpTitleSize = fitCondensedFontSize(releaseTitle, 360, 44, 22);
      const lpTitleText = clampTextToWidthPx(releaseTitle, lpTitleSize, 360, false);
      const lpHostRaw = `HOSTED BY ${artistName}`;
      const lpHostSize = fitMonoFontSize(lpHostRaw, 360, 17, 11);
      const lpHostText = clampTextToWidthPx(lpHostRaw, lpHostSize, 360, true);
      const lpBannerRaw = `FIRST LISTEN INVITATION // ${genre}`;
      const lpBannerSize = fitMonoFontSize(lpBannerRaw, 804, 16, 11);
      const lpBannerText = clampTextToWidthPx(lpBannerRaw, lpBannerSize, 804, true);

      overlayMvg.push(
        `fill none stroke ${secondaryHex} stroke-width 3 circle 782,334 994,334`,
        `fill none stroke ${accentHex} stroke-width 2 stroke-dasharray 12 8 circle 782,334 1008,334`,
        buildChromeStarMvg(572, 148, 22, accentHex),
        `font ${displayFont} font-size ${listeningSize} fill ${inkPrimary} stroke none text 184,204 'LISTENING'`,
        `font ${displayFont} font-size ${partySize} fill none stroke ${accentHex} stroke-width 2.5 text 184,302 'PARTY'`,
        `font ${displayFont} font-size ${lpTitleSize} fill ${primaryHex} stroke none text 184,382 '${lpTitleText}'`,
        `font ${monoFont} font-size ${lpHostSize} fill ${inkSecondary} stroke none text 184,424 '${lpHostText}'`,
        buildPromoEqStripMvg(184, 452, 24, 6, 4, 26, accentHex, echoStroke, 8),
        buildChromeChainMvg(184, 514, 536, 532, 9, 15, 7, 12),
        buildTornHorizontalBandMvg(584, 622, "#ECE6DA", "#050507", 8),
        `font ${monoFont} font-size ${lpBannerSize} fill #111827 stroke none text 188,610 '${lpBannerText}'`,
        buildInfoSlotChipMvg(184, 656, 508, 84, "VENUE OR STREAMING ROOM", fPartyVenue.text, accentHex, fPartyVenue.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(710, 656, 282, 84, "DATE", fPartyDate.text, primaryHex, fPartyDate.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(184, 756, 264, 84, "TIME", fPartyTime.text, primaryHex, fPartyTime.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(466, 756, 526, 84, "ACCESS / RSVP", fPartyRsvp.text, accentHex, fPartyRsvp.isPlaceholder, isLight, displayFont, monoFont),
        `font ${monoFont} font-size 16 fill ${inkMuted} stroke none text 186,910 'OFFICIAL FIRST LISTEN PASS // LIMITED ROOM'`,
        buildChromeRivetMvg(976, 948, 12)
      );
    } else if (postKey === "promo_09_social_media") {
      // Strictly contain left quote within x=48..466 (width 418px) clear of torn card at x=492
      const quoteRaw = lyrics || songStory || `New chapter: ${releaseTitle} by ${artistName}.`;
      const quoteSize = 32;
      const quoteLines = wrapWordsByWidth(quoteRaw, quoteSize, 412, 4, false);
      const line0Text = quoteLines[0] || clampTextToWidthPx(releaseTitle, quoteSize, 412, false);
      const line1Text = quoteLines[1] || "";
      const line2Text = quoteLines[2] || "";
      const line3Text = quoteLines[3] || "";

      overlayMvg.push(
        `font ${displayFont} font-size 108 fill none stroke ${echoStroke} stroke-width 2 text 44,140 'NEW SOUND'`,
        `font ${displayFont} font-size 108 fill none stroke ${echoStroke} stroke-width 2 text 44,984 'FOLLOW NOW'`,
        buildTornCardMvg(492, 126, 1004, 720, "#ECE6DA", primaryHex, 11)
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      const socialSrc = primaryImageSource || secondaryImageSource;
      if (socialSrc && await prepPlate(socialSrc, photoPlatePath, 444, 444, "full_color_grade", primaryHex)) {
        usedArtistPhoto = hasPhoto;
        usedCoverArt = !hasPhoto && hasCover;
        compositeArgs.push(photoPlatePath, "-geometry", "+526+160", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke #0F172A stroke-width 2 rectangle 526,160 970,604`);
        overlayMvg.push(buildSilhouettePortraitMvg(748, 382, 0.85, panelMuted, primaryHex, "#FFFFFF"));
      }

      const cardArtistSize = fitMonoFontSize(artistName, 442, 18, 12);
      const cardArtistText = clampTextToWidthPx(artistName, cardArtistSize, 442, true);
      const cardRelSize = fitCondensedFontSize(releaseTitle, 442, 28, 18);
      const cardRelText = clampTextToWidthPx(releaseTitle, cardRelSize, 442, false);
      const socialStreamRaw = `STREAMING NOW: ${smartLink ? smartLink : "OFFICIAL LINK IN BIO"}`;
      const socialStreamSize = fitMonoFontSize(socialStreamRaw, 892, 17, 11);
      const socialStreamText = clampTextToWidthPx(socialStreamRaw, socialStreamSize, 892, true);

      overlayMvg.push(
        buildPolywrapSheenMvg(526, 160, 444, 444),
        buildTranslucentTapeMvg(748, 130, 174, 34, -4),
        `font ${monoFont} font-size ${cardArtistSize} fill #0F172A stroke none text 528,654 '${cardArtistText}'`,
        `font ${displayFont} font-size ${cardRelSize} fill ${primaryHex} stroke none text 528,694 '${cardRelText}'`,
        `fill ${primaryHex} stroke none rectangle 48,180 438,234`,
        `font ${monoFont} font-size 18 fill #FFFFFF stroke none text 66,214 'SOCIAL PROMO // SHARE'`,
        `font ${displayFont} font-size ${quoteSize} fill ${inkPrimary} stroke none text 48,308 '${line0Text}'`,
        line1Text
          ? `font ${displayFont} font-size ${quoteSize} fill ${isLight ? primaryHex : accentHex} stroke none text 48,358 '${line1Text}'`
          : `font ${monoFont} font-size 16 fill ${inkMuted} stroke none text 48,358 '${clampTextToWidthPx(genre, 16, 412, true)}'`,
        line2Text
          ? `font ${displayFont} font-size ${quoteSize} fill ${inkSecondary} stroke none text 48,408 '${line2Text}'`
          : `fill ${accentHex} stroke none rectangle 48,392 148,398`,
        line3Text
          ? `font ${displayFont} font-size ${quoteSize} fill ${inkSecondary} stroke none text 48,458 '${line3Text}'`
          : `fill none stroke none line 48,458 48,458`,
        buildChromeChainMvg(48, 558, 456, 520, 9, 15, 8, 12),
        buildInfoSlotChipMvg(48, 760, 954, 92, "OFFICIAL HANDLE / TAG & SHARE", fSocialHandle.text, accentHex, fSocialHandle.isPlaceholder, isLight, displayFont, monoFont),
        `font ${monoFont} font-size ${socialStreamSize} fill ${inkSecondary} stroke none text 52,906 '${socialStreamText}'`,
        buildChromeStarMvg(964, 928, 26, inkPrimary)
      );
    } else {
      const recapBannerText = "EVENT & CAMPAIGN RECAP";
      const recapBannerSize = fitCondensedFontSize(recapBannerText, 830, 62, 40);

      overlayMvg.push(
        `fill ${panelSurface} stroke ${hairline} stroke-width 2 rectangle 46,46 1034,1034`,
        `fill ${primaryHex} stroke none rectangle 46,46 1034,158`,
        `font ${displayFont} font-size ${recapBannerSize} fill #FFFFFF stroke none text 124,122 '${recapBannerText}'`,
        buildChromeRivetMvg(72, 74, 9),
        buildChromeRivetMvg(1008, 74, 9)
      );
      compositeArgs.push("-draw", overlayMvg.splice(0, overlayMvg.length).join("\n"));

      const leftSrc = primaryImageSource;
      const rightSrc = secondaryImageSource || primaryImageSource;
      if (leftSrc && await prepPlate(leftSrc, photoPlatePath, 460, 430, "monochrome_high_contrast", primaryHex)) {
        usedArtistPhoto = hasPhoto;
        compositeArgs.push(photoPlatePath, "-geometry", "+76+194", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke #475569 stroke-width 2 rectangle 76,194 536,624`);
        overlayMvg.push(buildSilhouettePortraitMvg(306, 410, 0.85, panelMuted, primaryHex, "#FFFFFF"));
      }
      if (rightSrc && await prepPlate(rightSrc, coverPlatePath, 436, 430, "sepia_archival", accentHex)) {
        usedCoverArt = hasCover;
        compositeArgs.push(coverPlatePath, "-geometry", "+568+194", "-composite");
      } else {
        overlayMvg.push(`fill ${panelMuted} stroke ${accentHex} stroke-width 2 rectangle 568,194 1004,624`);
        overlayMvg.push(buildSilhouettePortraitMvg(786, 410, 0.78, panelMuted, accentHex, "#FFFFFF"));
      }

      const recapHeadSize = fitCondensedFontSize(fRecapHeadline, 816, 52, 26);
      const recapHeadText = clampTextToWidthPx(fRecapHeadline, recapHeadSize, 816, false);
      const recapLines = wrapWordsByWidth(fRecapNote, 17, 868, 2, true);
      const recapFooterRaw = `OFFICIAL CAMPAIGN ARCHIVE  //  ${artistName} · ${genre}`;
      const recapFooterSize = fitMonoFontSize(recapFooterRaw, 868, 14, 11);
      const recapFooterText = clampTextToWidthPx(recapFooterRaw, recapFooterSize, 868, true);

      overlayMvg.push(
        buildPolywrapSheenMvg(76, 194, 460, 430),
        buildPolywrapSheenMvg(568, 194, 436, 430),
        buildTranslucentTapeMvg(552, 214, 108, 30, 6),
        buildTornCardMvg(70, 654, 1010, 998, "#ECE6DA", accentHex, 13),
        `font ${displayFont} font-size ${recapHeadSize} fill #0B0C10 stroke none text 102,724 '${recapHeadText}'`,
        `font ${monoFont} font-size 17 fill #334155 stroke none text 104,766 '${recapLines[0] || clampTextToWidthPx(releaseTitle, 17, 868, true)}'`,
        recapLines[1]
          ? `font ${monoFont} font-size 17 fill #334155 stroke none text 104,796 '${recapLines[1]}'`
          : `font ${monoFont} font-size 17 fill #475569 stroke none text 104,796 '${clampTextToWidthPx(`${artistName} // ${genre}`, 17, 868, true)}'`,
        buildInfoSlotChipMvg(104, 832, 424, 82, "RECAP VENUE OR CITY", fRecapCity.text, primaryHex, fRecapCity.isPlaceholder, isLight, displayFont, monoFont),
        buildInfoSlotChipMvg(552, 832, 424, 82, "ARTIST & RELEASE", `${artistName} / ${releaseTitle}`, accentHex, false, isLight, displayFont, monoFont),
        `font ${monoFont} font-size ${recapFooterSize} fill #1E293B stroke none text 104,956 '${recapFooterText}'`,
        buildChromeStarMvg(962, 704, 22, primaryHex)
      );
    }

    overlayMvg.push(
      buildHalftoneGridMvg(968, 16, 12, 6, 8, halftoneInk),
      buildHalftoneGridMvg(18, 1016, 12, 6, 8, halftoneInk),
      `fill none stroke ${hairline} stroke-width 2 rectangle 16,16 1064,1064`
    );

    compositeArgs.push("-draw", overlayMvg.join("\n"));
    let finalBuffer: Buffer;
    try {
      finalBuffer = await renderMagickArgsWithSharp(width, height, compositeArgs.slice(1), bgHex, bgBuffer);
    } catch (finalErr: any) {
      rendererNotes.push(`node_png_fallback: ${finalErr?.message || "composite_failed"}`);
      return {
        buffer: buildSolidPromoPngFallback(width, height, bgHex, primaryHex),
        width,
        height,
        rendererUsed: "node_png_fallback",
        rendererNotes,
        usedCoverArt: false,
        usedArtistPhoto: false,
        missingPlaceholders: Array.from(new Set(missingPlaceholders)),
      };
    }

    return {
      buffer: finalBuffer,
      width,
      height,
      rendererUsed: "sharp_resvg",
      rendererNotes: [
        `rendered_${postKey}_1080x1080_via_sharp_resvg`,
        `composition_${input.postTemplate.compositionFamilyId}`,
        `theme_${sig?.themeMode || "dark"}_${sig?.typographyMood || "brutalist_narrow"}`,
      ],
      usedCoverArt,
      usedArtistPhoto,
      missingPlaceholders: Array.from(new Set(missingPlaceholders)),
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}

export function renderPromoPackPosterPng(input: PromoPackRenderInput): PromoPackRenderResult {
  // Synchronous wrapper preserved for backward compatibility with direct unit tests
  const width = 1080;
  const height = 1080;
  const sig = input.styleSignature;
  const isLight = sig?.themeMode === "light";
  const primaryHex = normalizeHex(input.primaryHex, "#FF1E1E");
  const accentHex = normalizeHex(input.accentHex, "#F59E0B");
  const secondaryHex = normalizeHex(input.secondaryHex, "#E2E8F0");
  const bgHex = normalizeHex(input.bgHex || sig?.bgHex, isLight ? "#F5F0E6" : "#0B0C10");

  // Delegate synchronously using runConvert inside a minimal sync-safe path if needed;
  // notice async callers should prefer renderPromoPackPosterPngAsync so the event loop stays responsive.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-promo-sync-"));
  try {
    // Re-use sync convert only via direct call: build plate & poster synchronously when invoked synchronously
    return renderPromoPackPosterSyncHelper(input, width, height, primaryHex, accentHex, secondaryHex, bgHex, tmpDir);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

function renderPromoPackPosterSyncHelper(
  input: PromoPackRenderInput,
  width: number,
  height: number,
  primaryHex: string,
  accentHex: string,
  secondaryHex: string,
  bgHex: string,
  tmpDir: string
): PromoPackRenderResult {
  const sig = input.styleSignature;
  const isLight = sig?.themeMode === "light";
  const displayFont = sig?.displayFont || "Liberation-Sans-Narrow-Bold";
  const monoFont = sig?.monoFont || "JetBrains-Mono-Bold";
  const inkPrimary = sig?.inkPrimary || (isLight ? "#111318" : "#F8FAFC");
  const inkSecondary = sig?.inkSecondary || (isLight ? "#374151" : "#CBD5E1");
  const artistName = (mvgText(input.artistName) || "KEEDOHUB ARTIST").toUpperCase();
  const releaseTitle = (mvgText(input.releaseTitle) || "UNTITLED RELEASE").toUpperCase();
  const genre = (mvgText(input.genre) || "INDEPENDENT MUSIC").toUpperCase();
  const outPath = path.join(tmpDir, "sync_out.png");
  const coverDest = path.join(tmpDir, "sync_cover.png");
  const missingPlaceholders: string[] = [];
  const d = input.details || {};
  for (const fKey of input.postTemplate.requiredRealOrPlaceholderFields) {
    if (!String((d as any)[fKey] || "").trim()) missingPlaceholders.push(`[${String(fKey).toUpperCase()}]`);
  }
  const args: string[] = [
    "-size",
    `${width}x${height}`,
    "xc:" + bgHex,
    "-draw",
    [
      `fill ${primaryHex} stroke none rectangle 0,0 ${width},12`,
      `font ${monoFont} font-size 20 fill ${inkSecondary} stroke none text 60,90 '${mvgText(input.postTemplate.title).toUpperCase()}'`,
      `font ${displayFont} font-size 78 fill ${inkPrimary} stroke none text 60,210 '${releaseTitle}'`,
      `font ${monoFont} font-size 24 fill ${accentHex} stroke none text 60,260 '${artistName} // ${genre}'`,
    ].join("\n"),
  ];
  let usedCoverArt = false;
  let usedArtistPhoto = false;
  const imgSrc = hasUsableFile(input.artistPhotoPath)
    ? input.artistPhotoPath!
    : hasUsableFile(input.coverPath)
    ? input.coverPath!
    : null;
  if (imgSrc && preparePlateImage(imgSrc, coverDest, 520, 520, "full_color_grade", primaryHex)) {
    usedArtistPhoto = hasUsableFile(input.artistPhotoPath);
    usedCoverArt = !usedArtistPhoto && hasUsableFile(input.coverPath);
    args.push(coverDest, "-geometry", "+280+360", "-composite");
  }
  args.push("PNG32:" + outPath);
  const res = runConvert(args);
  if (!res.ok || !fs.existsSync(outPath)) {
    return {
      buffer: buildSolidPromoPngFallback(width, height, bgHex, primaryHex),
      width,
      height,
      rendererUsed: "node_png_fallback",
      rendererNotes: [`node_png_fallback: ${res.stderr}`],
      usedCoverArt: false,
      usedArtistPhoto: false,
      missingPlaceholders: Array.from(new Set(missingPlaceholders)),
    };
  }
  return {
    buffer: fs.readFileSync(outPath),
    width,
    height,
    rendererUsed: "imagemagick_native",
    rendererNotes: [`rendered_${input.postTemplate.key}_sync`, `theme_${sig?.themeMode || "dark"}`],
    usedCoverArt,
    usedArtistPhoto,
    missingPlaceholders: Array.from(new Set(missingPlaceholders)),
  };
}

export async function renderPromoPackPosterPngAsync(
  input: PromoPackRenderInput
): Promise<PromoPackRenderResult> {
  return renderPromoPackPosterInternal(input, true);
}

// ----------------------------------------------------------------------------
// 5×2 CONTACT SHEET RENDERER (DARK OR LIGHT EDITORIAL PAPER)
// ----------------------------------------------------------------------------

async function renderPromoPackContactSheetInternal(
  input: PromoPackContactSheetInput,
  asyncMode: boolean
): Promise<Buffer> {
  const execConv = asyncMode ? runConvertAsync : (args: string[]) => Promise.resolve(runConvert(args));
  const sheetW = 2800;
  const sheetH = 1360;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-sheet-"));

  try {
    const outPath = path.join(tmpDir, "contact_sheet.png");
    const safeArtist = mvgText(input.artistName).toUpperCase();
    const safeRelease = mvgText(input.releaseTitle).toUpperCase();
    const safeGenre = mvgText(input.genre || "MUSIC ARTIST").toUpperCase();
    const isLight = input.themeMode === "light";
    const sheetBg = normalizeHex(input.bgHex, isLight ? "#F5F0E6" : "#0B0C10");
    const primary = normalizeHex(input.paletteHexes[0], "#FF1E1E");
    const accent = normalizeHex(input.paletteHexes[1], "#F59E0B");
    const inkTitle = isLight ? "#111318" : "#F8FAFC";
    const inkSub = isLight ? "#374151" : "#CBD5E1";
    const inkNote = isLight ? "#6B7280" : "#94A3B8";
    const frameBg = isLight ? "#FFFFFF" : "#12141C";
    const frameBorder = isLight ? "rgba(17,19,24,0.22)" : "rgba(255,255,255,0.28)";
    const displayFont = input.displayFont || "Liberation-Sans-Narrow-Bold";
    const monoFont = input.monoFont || "JetBrains-Mono-Bold";

    const drawLines: string[] = [
      `fill ${sheetBg} stroke none rectangle 0,0 ${sheetW},${sheetH}`,
      `fill ${primary} stroke none rectangle 60,48 2740,56`,
      `font ${displayFont} font-size 52 fill ${inkTitle} stroke none text 60,124 'KEEDOHUB // 10-POST ARTIST PROMO PACK CONTACT SHEET'`,
      `font ${monoFont} font-size 22 fill ${inkSub} stroke none text 60,162 'ARTIST: ${safeArtist}   |   RELEASE: ${safeRelease}   |   GENRE: ${safeGenre}   |   10 x 1080x1080 EXPORTS'`,
      `font ${monoFont} font-size 18 fill ${isLight ? primary : accent} stroke none text 60,194 '${mvgText(input.honestNotice).slice(0, 125)}'`,
    ];

    input.paletteHexes.slice(0, 4).forEach((hex, idx) => {
      const sx = 2480 + idx * 62;
      const safeHex = normalizeHex(hex, "#FFFFFF");
      drawLines.push(`fill ${safeHex} stroke ${frameBorder} stroke-width 2 rectangle ${sx},82 ${sx + 44},126`);
    });

    const args: string[] = ["-size", `${sheetW}x${sheetH}`, `xc:${sheetBg}`, "-draw", drawLines.join("\n")];

    const thumbSize = 480;
    const gapX = 64;
    const startX = 72;
    const rowY = [232, 796];

    const boxDraw: string[] = [];
    const textDraw: string[] = [];
    const compositeTiles: string[] = [];

    const itemsSlice = input.items.slice(0, 10);
    const tileResults = await Promise.all(
      itemsSlice.map(async (item, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const x = startX + col * (thumbSize + gapX);
        const y = rowY[row];

        const tileRawPath = path.join(tmpDir, `tile_${i}.png`);
        const tileThumbPath = path.join(tmpDir, `thumb_${i}.png`);
        fs.writeFileSync(tileRawPath, item.pngBuffer);

        let resizedOk = false;
        try {
          const sharpMod = (await import("sharp")).default;
          const thumbBuf = await sharpMod(item.pngBuffer)
            .resize(thumbSize, thumbSize, { fit: "cover", position: "centre" })
            .png()
            .toBuffer();
          fs.writeFileSync(tileThumbPath, thumbBuf);
          resizedOk = true;
        } catch {
          resizedOk = false;
        }

        return { item, i, x, y, tileThumbPath, resizedOk };
      })
    );

    for (const { item, x, y, tileThumbPath, resizedOk } of tileResults) {
      boxDraw.push(`fill ${frameBg} stroke ${frameBorder} stroke-width 3 rectangle ${x - 3},${y - 3} ${x + thumbSize + 3},${y + thumbSize + 3}`);

      if (resizedOk && fs.existsSync(tileThumbPath)) {
        compositeTiles.push(tileThumbPath, "-geometry", `+${x}+${y}`, "-composite");
      }

      const numStr = String(item.index).padStart(2, "0");
      textDraw.push(
        `font ${monoFont} font-size 18 fill ${inkTitle} stroke none text ${x},${y + thumbSize + 28} '${numStr} // ${mvgText(item.title).toUpperCase().slice(0, 26)}'`,
        `font ${monoFont} font-size 13 fill ${inkNote} stroke none text ${x},${y + thumbSize + 50} '${safeRelease.slice(0, 22)} · 1080x1080 EXPORT'`
      );
    }

    if (boxDraw.length > 0) {
      args.push("-draw", boxDraw.join("\n"));
    }
    args.push(...compositeTiles);
    if (textDraw.length > 0) {
      args.push("-draw", textDraw.join("\n"));
    }
    try {
      return await renderMagickArgsWithSharp(sheetW, sheetH, args, sheetBg);
    } catch {
      return buildSolidPromoPngFallback(sheetW, sheetH, sheetBg, primary);
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

export function renderPromoPackContactSheetPng(input: PromoPackContactSheetInput): Buffer {
  // Fast sync fallback / compatibility path
  const sheetW = 2800;
  const sheetH = 1360;
  const isLight = input.themeMode === "light";
  const sheetBg = normalizeHex(input.bgHex, isLight ? "#F5F0E6" : "#0B0C10");
  const primary = normalizeHex(input.paletteHexes[0], "#FF1E1E");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kh-sheet-sync-"));
  try {
    const outPath = path.join(tmpDir, "sheet.png");
    const res = runConvert([
      "-size",
      `${sheetW}x${sheetH}`,
      `xc:${sheetBg}`,
      "-draw",
      `fill ${primary} stroke none rectangle 60,48 2740,56`,
      "PNG32:" + outPath,
    ]);
    if (res.ok && fs.existsSync(outPath)) return fs.readFileSync(outPath);
    return buildSolidPromoPngFallback(sheetW, sheetH, sheetBg, primary);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

export async function renderPromoPackContactSheetPngAsync(
  input: PromoPackContactSheetInput
): Promise<Buffer> {
  return renderPromoPackContactSheetInternal(input, true);
}
