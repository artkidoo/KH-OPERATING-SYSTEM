import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp, { type OverlayOptions } from "sharp";
import { Resvg } from "@resvg/resvg-js";
import type { ArtistStyleSignature } from "../domain/artistStyleEngine.js";

// ============================================================================
// BUNDLED FONT RESOLUTION (ZERO SYSTEM FONT / IMAGEMAGICK DEPENDENCY)
// ============================================================================

let cachedFontFiles: string[] | null = null;
let cachedGrainPng: Buffer | null = null;
let cachedFinePrintGrainPng: Buffer | null = null;

function findFontsDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), "server/assets/fonts"),
    path.resolve(process.cwd(), "assets/fonts"),
  ];
  if (typeof __dirname !== "undefined") {
    candidates.push(
      path.resolve(__dirname, "../assets/fonts"),
      path.resolve(__dirname, "../../server/assets/fonts")
    );
  }
  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        return dir;
      }
    } catch {
      /* continue */
    }
  }
  return null;
}

export function resolveBundledFontFiles(): string[] {
  if (cachedFontFiles && cachedFontFiles.length > 0) return cachedFontFiles;
  const dir = findFontsDir();
  if (!dir) return [];
  const preferred = [
    "ArchivoBlack-Regular.ttf",
    "DejaVuSans-Bold.ttf",
    "DejaVuSans.ttf",
    "DejaVuSerif-Bold.ttf",
    "DejaVuSansMono-Bold.ttf",
  ];
  const files: string[] = [];
  for (const name of preferred) {
    const p = path.join(dir, name);
    try {
      if (fs.existsSync(p) && fs.statSync(p).size > 1000) files.push(p);
    } catch {
      /* skip */
    }
  }
  if (files.length === 0) {
    try {
      for (const entry of fs.readdirSync(dir)) {
        if (/\.(ttf|otf)$/i.test(entry)) files.push(path.join(dir, entry));
      }
    } catch {
      /* skip */
    }
  }
  cachedFontFiles = files;
  return files;
}

export function getBundledFontFamilyForStyle(style?: string): string {
  const s = String(style || "").toLowerCase();
  if (s.includes("serif") || s === "classic_serif") return "DejaVu Serif";
  if (s.includes("mono") || s === "mono_street") return "DejaVu Sans Mono";
  if (s.includes("archivo") || s.includes("display") || s === "comic_display") {
    return "Archivo Black, DejaVu Sans";
  }
  return "DejaVu Sans";
}

export function escapeXml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHex(input: unknown, fallback: string): string {
  const clean = String(input || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean) || /^#[0-9a-fA-F]{3}$/.test(clean)) {
    return clean.toUpperCase();
  }
  return fallback;
}

function safeColor(input: unknown, fallback: string): string {
  const clean = String(input || "").trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(clean)) return clean;
  if (/^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+(?:\s*,\s*[\d.]+)?\s*\)$/i.test(clean)) {
    return clean;
  }
  if (clean === "none" || clean === "transparent" || /^[a-zA-Z]+$/.test(clean)) {
    return clean;
  }
  return fallback;
}

/**
 * Renders an SVG document string into a PNG buffer using @resvg/resvg-js
 * with KeedoHub's bundled TTF fonts (zero OS font or ImageMagick reliance).
 */
export function renderSvgToPngBuffer(svgMarkup: string, fitWidth?: number): Buffer {
  const fontFiles = resolveBundledFontFiles();
  const resvg = new Resvg(svgMarkup, {
    fitTo: fitWidth ? { mode: "width", value: Math.max(1, Math.round(fitWidth)) } : { mode: "original" },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: "DejaVu Sans",
    },
  });
  const rendered = resvg.render();
  return Buffer.from(rendered.asPng());
}

/**
 * Generates a neutral 256×256 Gaussian-style film grain tile purely in Node via sharp
 * (replaces ImageMagick `+noise Gaussian`).
 */
export async function getFilmGrainBuffer(size = 256): Promise<Buffer> {
  if (size === 256 && cachedGrainPng) return cachedGrainPng;
  const s = Math.max(64, Math.min(512, Math.round(size)));
  const raw = Buffer.alloc(s * s * 4);
  // Deterministic PRNG for repeatable textures across serverless invocations
  let seed = 0x9e3779b9;
  const nextRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) % 256) / 255;
  };
  for (let i = 0; i < s * s; i++) {
    const n = (nextRand() + nextRand() - 1) * 34;
    const v = Math.max(0, Math.min(255, Math.round(128 + n)));
    const idx = i * 4;
    raw[idx] = v;
    raw[idx + 1] = v;
    raw[idx + 2] = v;
    raw[idx + 3] = 36;
  }
  const png = await sharp(raw, { raw: { width: s, height: s, channels: 4 } })
    .png({ compressionLevel: 3 })
    .toBuffer();
  if (size === 256) cachedGrainPng = png;
  return png;
}

/**
 * Subtle tactile print-finish overlay tile applied at low opacity across completed
 * campaign posters so cream paper, inked bands, and dark studio cards retain
 * authentic print texture without reducing typography sharpness.
 */
async function getFinePrintGrainBuffer(size = 256): Promise<Buffer> {
  if (size === 256 && cachedFinePrintGrainPng) return cachedFinePrintGrainPng;
  const s = Math.max(64, Math.min(512, Math.round(size)));
  const raw = Buffer.alloc(s * s * 4);
  let seed = 0x7f4a7c15;
  const nextRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) % 256) / 255;
  };
  for (let i = 0; i < s * s; i++) {
    const n = (nextRand() + nextRand() - 1) * 28;
    const v = Math.max(0, Math.min(255, Math.round(128 + n)));
    const idx = i * 4;
    raw[idx] = v;
    raw[idx + 1] = Math.max(0, v - 1);
    raw[idx + 2] = Math.max(0, v - 3);
    raw[idx + 3] = 20;
  }
  const png = await sharp(raw, { raw: { width: s, height: s, channels: 4 } })
    .png({ compressionLevel: 3 })
    .toBuffer();
  if (size === 256) cachedFinePrintGrainPng = png;
  return png;
}

// ============================================================================
// MASTER ARTWORK COMPOSITOR (SUPPORTS 3000×3000 DSP EXPORTS + TYPOGRAPHY)
// ============================================================================

export interface ServerlessTypographyOptions {
  enabled: boolean;
  artistName: string;
  releaseTitle: string;
  subtitle?: string;
  explicitAdvisory: boolean;
  position: "top" | "center" | "bottom" | "split_top_bottom";
  alignment: "left" | "center" | "right";
  fontStyle: "editorial_bold" | "comic_display" | "classic_serif" | "mono_street";
  titleSizeScale: number;
  artistSizeScale: number;
  textColor: string;
  accentColor: string;
  contrastMode: "scrim_dark" | "scrim_light" | "solid_strip" | "shadow_only";
  uppercase: boolean;
}

function wrapTitleLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  const safeMax = Math.max(6, Math.floor(maxChars));
  const segments = clean.split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  const lines: string[] = [];
  for (const seg of segments) {
    const words = seg.split(" ");
    let cur = "";
    for (const word of words) {
      if (word.length > safeMax) {
        if (cur) {
          lines.push(cur);
          cur = "";
        }
        let cursor = 0;
        while (cursor < word.length) {
          const rem = word.length - cursor;
          if (rem <= safeMax) {
            cur = word.slice(cursor);
            break;
          }
          const chunkLen = Math.max(4, safeMax - 1);
          lines.push(`${word.slice(cursor, cursor + chunkLen)}-`);
          cursor += chunkLen;
        }
        continue;
      }
      const candidate = cur ? `${cur} ${word}` : word;
      if (candidate.length <= safeMax) {
        cur = candidate;
      } else {
        if (cur) lines.push(cur);
        cur = word;
      }
    }
    if (cur) lines.push(cur);
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const rest = lines.slice(maxLines).join(" ").trim();
  if (rest) {
    const last = kept[maxLines - 1];
    if (`${last} ${rest}`.length <= Math.ceil(safeMax * 1.28)) {
      kept[maxLines - 1] = `${last} ${rest}`;
    } else {
      kept[maxLines - 1] = `${last.replace(/[.,;:\s-]+$/, "")}\u2026`;
    }
  }
  return kept;
}

function buildTypographyOverlaySvg(
  outWidth: number,
  outHeight: number,
  typo: ServerlessTypographyOptions
): string {
  const minDim = Math.min(outWidth, outHeight);
  const padX = Math.round(outWidth * 0.065);
  const padY = Math.round(outHeight * 0.065);
  const fontFamily = getBundledFontFamilyForStyle(typo.fontStyle);
  const fontWeight = typo.fontStyle === "comic_display" ? "400" : "700";
  const textColor = safeHex(typo.textColor, "#FFFFFF");
  const accentColor = safeHex(typo.accentColor, "#FF1E1E");
  const titleScale = Math.max(0.7, Math.min(1.5, Number(typo.titleSizeScale || 1)));
  const artistScale = Math.max(0.7, Math.min(1.5, Number(typo.artistSizeScale || 1)));

  const rawTitle = (typo.releaseTitle || "").trim();
  const rawArtist = (typo.artistName || "").trim();
  const rawSubtitle = (typo.subtitle || "").trim();
  const displayTitle = typo.uppercase ? rawTitle.toUpperCase() : rawTitle;
  const displayArtist = typo.uppercase ? rawArtist.toUpperCase() : rawArtist;
  const displaySubtitle = typo.uppercase ? rawSubtitle.toUpperCase() : rawSubtitle;

  const titleFontSize = Math.max(20, Math.round(minDim * 0.058 * titleScale));
  const artistFontSize = Math.max(14, Math.round(minDim * 0.03 * artistScale));
  const subtitleFontSize = Math.max(12, Math.round(minDim * 0.02));
  const maxChars = Math.max(10, Math.floor((outWidth - padX * 2) / (titleFontSize * 0.6)));
  const titleLines = wrapTitleLines(displayTitle, maxChars, 2);

  const anchor =
    typo.alignment === "left" ? "start" : typo.alignment === "right" ? "end" : "middle";
  const anchorX =
    typo.alignment === "left"
      ? padX
      : typo.alignment === "right"
      ? outWidth - padX
      : Math.round(outWidth / 2);

  const els: string[] = [];

  // Contrast scrim layers
  if (typo.contrastMode === "scrim_light") {
    const fill = "rgba(255,255,255,0.68)";
    if (typo.position === "top") {
      els.push(`<rect x="0" y="0" width="${outWidth}" height="${Math.round(outHeight * 0.28)}" fill="${fill}"/>`);
    } else if (typo.position === "bottom") {
      const y = Math.round(outHeight * 0.7);
      els.push(`<rect x="0" y="${y}" width="${outWidth}" height="${outHeight - y}" fill="${fill}"/>`);
    } else if (typo.position === "split_top_bottom") {
      els.push(`<rect x="0" y="0" width="${outWidth}" height="${Math.round(outHeight * 0.16)}" fill="${fill}"/>`);
      const y = Math.round(outHeight * 0.78);
      els.push(`<rect x="0" y="${y}" width="${outWidth}" height="${outHeight - y}" fill="${fill}"/>`);
    } else {
      const y = Math.round(outHeight * 0.36);
      els.push(`<rect x="0" y="${y}" width="${outWidth}" height="${Math.round(outHeight * 0.28)}" fill="${fill}"/>`);
    }
  } else if (typo.contrastMode === "solid_strip" || typo.contrastMode === "scrim_dark") {
    const fill = typo.contrastMode === "solid_strip" ? "rgba(8,8,10,0.92)" : "rgba(8,8,10,0.56)";
    if (typo.position === "top") {
      els.push(`<rect x="0" y="0" width="${outWidth}" height="${Math.round(outHeight * 0.28)}" fill="${fill}"/>`);
    } else if (typo.position === "bottom") {
      const y = Math.round(outHeight * 0.7);
      els.push(`<rect x="0" y="${y}" width="${outWidth}" height="${outHeight - y}" fill="${fill}"/>`);
    } else if (typo.position === "split_top_bottom") {
      els.push(`<rect x="0" y="0" width="${outWidth}" height="${Math.round(outHeight * 0.16)}" fill="${fill}"/>`);
      const y = Math.round(outHeight * 0.78);
      els.push(`<rect x="0" y="${y}" width="${outWidth}" height="${outHeight - y}" fill="${fill}"/>`);
    } else {
      const y = Math.round(outHeight * 0.36);
      els.push(`<rect x="0" y="${y}" width="${outWidth}" height="${Math.round(outHeight * 0.28)}" fill="${fill}"/>`);
    }
  }

  const textEl = (
    text: string,
    x: number,
    y: number,
    size: number,
    fill: string,
    opts?: { shadow?: boolean; family?: string; weight?: string; letterSpacing?: number }
  ) => {
    const fam = opts?.family || fontFamily;
    const wt = opts?.weight || fontWeight;
    const ls = opts?.letterSpacing ? ` letter-spacing="${opts.letterSpacing}"` : "";
    const esc = escapeXml(text);
    const out: string[] = [];
    if (opts?.shadow) {
      out.push(
        `<text x="${x + 3}" y="${y + 3}" font-family="${escapeXml(fam)}" font-size="${size}" font-weight="${wt}" fill="rgba(0,0,0,0.65)" text-anchor="${anchor}"${ls}>${esc}</text>`
      );
    }
    out.push(
      `<text x="${x}" y="${y}" font-family="${escapeXml(fam)}" font-size="${size}" font-weight="${wt}" fill="${fill}" text-anchor="${anchor}"${ls}>${esc}</text>`
    );
    return out.join("");
  };

  if (typo.position === "split_top_bottom") {
    if (displayArtist) {
      els.push(
        textEl(displayArtist, anchorX, padY + artistFontSize, artistFontSize, accentColor, {
          shadow: true,
          letterSpacing: Math.round(artistFontSize * 0.08),
        })
      );
    }
    let bottomY = outHeight - padY;
    if (displaySubtitle) {
      els.push(textEl(displaySubtitle, anchorX, bottomY, subtitleFontSize, textColor, { shadow: true }));
      bottomY -= Math.round(subtitleFontSize * 1.6);
    }
    for (let i = titleLines.length - 1; i >= 0; i--) {
      els.push(textEl(titleLines[i], anchorX, bottomY, titleFontSize, textColor, { shadow: true }));
      bottomY -= Math.round(titleFontSize * 1.12);
    }
  } else if (typo.position === "top") {
    let curY = padY;
    if (displayArtist) {
      els.push(
        textEl(displayArtist, anchorX, curY + artistFontSize, artistFontSize, accentColor, {
          shadow: true,
          letterSpacing: Math.round(artistFontSize * 0.08),
        })
      );
      curY += Math.round(artistFontSize * 1.38);
    }
    for (const line of titleLines) {
      els.push(textEl(line, anchorX, curY + titleFontSize, titleFontSize, textColor, { shadow: true }));
      curY += Math.round(titleFontSize * 1.12);
    }
    if (displaySubtitle) {
      els.push(
        textEl(
          displaySubtitle,
          anchorX,
          curY + Math.round(minDim * 0.015) + subtitleFontSize,
          subtitleFontSize,
          textColor,
          { shadow: true }
        )
      );
    }
  } else if (typo.position === "center") {
    const midY = Math.round(outHeight / 2);
    const lineStep = Math.round(titleFontSize * 1.12);
    const totalTitleH = Math.max(1, titleLines.length) * lineStep;
    const firstLineY = midY - Math.round(totalTitleH / 2) + Math.round(titleFontSize * 0.85);
    if (displayArtist) {
      els.push(
        textEl(displayArtist, anchorX, firstLineY - Math.round(titleFontSize * 1.18), artistFontSize, accentColor, {
          shadow: true,
          letterSpacing: Math.round(artistFontSize * 0.08),
        })
      );
    }
    titleLines.forEach((line, idx) => {
      els.push(
        textEl(line, anchorX, firstLineY + idx * lineStep, titleFontSize, textColor, {
          shadow: true,
        })
      );
    });
    if (displaySubtitle) {
      const subY = firstLineY + titleLines.length * lineStep + Math.round(minDim * 0.015);
      els.push(
        textEl(displaySubtitle, anchorX, subY, subtitleFontSize, textColor, {
          shadow: true,
        })
      );
    }
  } else {
    // bottom default
    let bottomY = outHeight - padY;
    if (displaySubtitle) {
      els.push(textEl(displaySubtitle, anchorX, bottomY, subtitleFontSize, textColor, { shadow: true }));
      bottomY -= Math.round(subtitleFontSize * 1.55);
    }
    for (let i = titleLines.length - 1; i >= 0; i--) {
      els.push(textEl(titleLines[i], anchorX, bottomY, titleFontSize, textColor, { shadow: true }));
      bottomY -= Math.round(titleFontSize * 1.12);
    }
    if (displayArtist) {
      els.push(
        textEl(
          displayArtist,
          anchorX,
          bottomY - Math.round(minDim * 0.008),
          artistFontSize,
          accentColor,
          { shadow: true, letterSpacing: Math.round(artistFontSize * 0.08) }
        )
      );
    }
  }

  if (typo.explicitAdvisory) {
    const boxW = Math.round(minDim * 0.165);
    const boxH = Math.round(boxW * 0.627);
    const margin = Math.round(minDim * 0.042);
    const bx = outWidth - margin - boxW;
    const by = outHeight - margin - boxH;
    const sx = boxW / 220;
    const sy = boxH / 138;
    els.push(
      `<g transform="translate(${bx}, ${by}) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})">`,
      `<path d="M22 14 L58 11 L96 15 L142 10 L186 14 L201 18 L198 42 L205 64 L199 88 L203 116 L174 119 L170 129 L166 119 L136 121 L133 132 L129 120 L94 122 L90 130 L86 121 L48 122 L44 131 L40 120 L18 117 L21 90 L14 66 L20 40 Z" fill="#060608" fill-opacity="0.94"/>`,
      `<circle cx="11" cy="54" r="2.6" fill="#060608"/><circle cx="210" cy="48" r="2.4" fill="#060608"/>`,
      `<circle cx="12" cy="60" r="2.1" fill="#FFFFFF" fill-opacity="0.85"/><circle cx="212" cy="56" r="2.3" fill="#FFFFFF" fill-opacity="0.85"/>`,
      `<text x="110" y="34" font-family="DejaVu Sans" font-size="20" font-weight="900" letter-spacing="4" fill="#FFFFFF" text-anchor="middle">PARENTAL</text>`,
      `<path d="M14 44 L36 41 L64 43 L92 39 L126 43 L164 40 L198 43 L207 49 L203 63 L209 73 L203 85 L178 88 L174 96 L170 88 L138 89 L134 94 L130 89 L96 89 L92 97 L88 89 L52 90 L46 96 L42 89 L15 86 L11 71 L16 58 Z" fill="#FFFFFF"/>`,
      `<rect x="64" y="88" width="3" height="8" rx="1.5" fill="#FFFFFF"/><rect x="115" y="88" width="2.5" height="9" rx="1.2" fill="#FFFFFF"/><rect x="155" y="88" width="3" height="7" rx="1.5" fill="#FFFFFF"/>`,
      `<text x="110" y="78" font-family="DejaVu Sans" font-size="35" font-weight="900" fill="#09090B" text-anchor="middle">ADVISORY</text>`,
      `<text x="110" y="112" font-family="DejaVu Sans" font-size="15.5" font-weight="900" fill="#FFFFFF" text-anchor="middle">EXPLICIT CONTENT</text>`,
      `<rect x="44" y="114" width="2.8" height="11" rx="1.4" fill="#FFFFFF" fill-opacity="0.88"/><rect x="114" y="114" width="2.8" height="13" rx="1.4" fill="#FFFFFF" fill-opacity="0.9"/><rect x="174" y="114" width="2.6" height="10" rx="1.3" fill="#FFFFFF" fill-opacity="0.85"/>`,
      `</g>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" viewBox="0 0 ${outWidth} ${outHeight}">${els.join("")}</svg>`;
}

export async function compositeArtworkMasterWithSharp(params: {
  sourceBuffer: Buffer;
  format: "png" | "jpeg";
  targetWidth: number;
  targetHeight: number;
  typography?: ServerlessTypographyOptions | null;
}): Promise<{ buffer: Buffer; width: number; height: number; sha256: string }> {
  const outW = Math.max(1, Math.round(params.targetWidth));
  const outH = Math.max(1, Math.round(params.targetHeight));

  let pipeline = sharp(params.sourceBuffer, { failOn: "error" })
    .rotate()
    .resize(outW, outH, {
      fit: "cover",
      position: "centre",
      kernel: sharp.kernel.lanczos3,
    });

  if (params.typography && params.typography.enabled) {
    const svg = buildTypographyOverlaySvg(outW, outH, params.typography);
    const overlayPng = renderSvgToPngBuffer(svg, outW);
    pipeline = pipeline.composite([{ input: overlayPng, top: 0, left: 0 }]);
  }

  const outBuf =
    params.format === "jpeg"
      ? await pipeline
          .flatten({ background: "#08080A" })
          .jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: false })
          .toBuffer()
      : await pipeline.png({ compressionLevel: 6 }).toBuffer();

  const meta = await sharp(outBuf).metadata();
  return {
    buffer: outBuf,
    width: meta.width || outW,
    height: meta.height || outH,
    sha256: crypto.createHash("sha256").update(outBuf).digest("hex"),
  };
}

// ============================================================================
// PHOTO PLATE & ATMOSPHERIC BACKGROUND RENDERERS (REPLACES IMAGEMAGICK)
// ============================================================================

export async function renderPlateBufferWithSharp(spec: {
  sourcePath: string;
  width: number;
  height: number;
  treatment:
    | "monochrome_high_contrast"
    | "duotone"
    | "full_color_grade"
    | "sepia_archival"
    | "blurred_atmosphere";
  gravity?: "Center" | "North" | "South" | "East" | "West";
  macroZoom?: number;
  accentHex?: string;
  circularMask?: boolean;
  rotateDeg?: number;
}): Promise<Buffer> {
  const rw = Math.max(32, Math.round(spec.width));
  const rh = Math.max(32, Math.round(spec.height));
  const zoom = spec.macroZoom && spec.macroZoom > 1 ? Math.min(2.2, spec.macroZoom) : 1;
  const posMap: Record<string, string> = {
    Center: "centre",
    North: "top",
    South: "bottom",
    East: "right",
    West: "left",
  };
  const pos = posMap[spec.gravity || "Center"] || "centre";
  const accent = safeHex(spec.accentHex, "#FF1E1E");

  let pipeline = sharp(spec.sourcePath, { failOn: "none" }).rotate();

  if (zoom > 1.01) {
    const zw = Math.round(rw * zoom);
    const zh = Math.round(rh * zoom);
    const zoomedBuf = await pipeline
      .resize(zw, zh, { fit: "cover", position: pos, kernel: sharp.kernel.lanczos3 })
      .extract({
        left: Math.max(0, Math.round((zw - rw) / 2)),
        top: Math.max(0, Math.round((zh - rh) / 2)),
        width: rw,
        height: rh,
      })
      .toBuffer();
    pipeline = sharp(zoomedBuf);
  } else {
    pipeline = pipeline.resize(rw, rh, { fit: "cover", position: pos, kernel: sharp.kernel.lanczos3 });
  }

  if (spec.treatment === "monochrome_high_contrast") {
    pipeline = pipeline.grayscale().linear(1.22, -18).modulate({ brightness: 1.02 }).sharpen({ sigma: 0.7 });
  } else if (spec.treatment === "duotone") {
    pipeline = pipeline.grayscale().linear(1.14, -10).tint(accent).modulate({ brightness: 1.04 }).sharpen({ sigma: 0.65 });
  } else if (spec.treatment === "sepia_archival") {
    pipeline = pipeline.grayscale().tint("#D8BA94").modulate({ brightness: 1.08 }).sharpen({ sigma: 0.6 });
  } else if (spec.treatment === "blurred_atmosphere") {
    const smallW = Math.max(64, Math.min(240, Math.round(rw / 6)));
    const smallH = Math.max(64, Math.min(240, Math.round(rh / 6)));
    const blurred = await pipeline
      .resize(smallW, smallH, { fit: "cover", position: "centre" })
      .blur(4)
      .resize(rw, rh, { fit: "cover", position: "centre" })
      .modulate({ brightness: 0.82, saturation: 1.18 })
      .toBuffer();
    pipeline = sharp(blurred);
  } else {
    pipeline = pipeline.modulate({ saturation: 1.1 }).linear(1.06, -4).sharpen({ sigma: 0.65 });
  }

  if (spec.circularMask) {
    const r = Math.floor(Math.min(rw, rh) / 2) - 2;
    const cx = Math.floor(rw / 2);
    const cy = Math.floor(rh / 2);
    const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${rh}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF"/></svg>`;
    const maskPng = renderSvgToPngBuffer(maskSvg, rw);
    pipeline = pipeline.ensureAlpha().composite([{ input: maskPng, blend: "dest-in" }]);
  }

  if (spec.rotateDeg && Math.abs(spec.rotateDeg) > 0.2) {
    pipeline = pipeline.rotate(spec.rotateDeg, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  }

  return pipeline.png({ compressionLevel: 3 }).toBuffer();
}

export async function renderAtmosphericBgWithSharp(params: {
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
}): Promise<Buffer> {
  const { w, h, isLight } = params;
  const bgHex = safeHex(params.bgHex, "#0B0C10");
  const primaryHex = safeHex(params.primaryHex, "#FF1E1E");
  const accentHex = safeHex(params.accentHex, "#E5E7EB");
  const seed = Math.abs(Number(params.seed || 1));
  const sx1 = Math.round(w * (params.spot1XRatio ?? 0.72 + ((seed * 17) % 16) / 100));
  const sy1 = Math.round(h * (params.spot1YRatio ?? 0.18 + ((seed * 13) % 14) / 100));
  const sx2 = Math.round(w * (params.spot2XRatio ?? 0.16 + ((seed * 23) % 16) / 100));
  const sy2 = Math.round(h * (params.spot2YRatio ?? 0.82 - ((seed * 11) % 14) / 100));
  const r1 = Math.round(Math.min(w, h) * 0.48);
  const r2 = Math.round(Math.min(w, h) * 0.4);
  const motifLine = isLight ? "rgba(17,19,24,0.085)" : "rgba(255,255,255,0.055)";
  const motifFill = isLight ? "rgba(17,19,24,0.032)" : "rgba(255,255,255,0.032)";
  const inset = Math.round(Math.min(w, h) * 0.048);

  const motifEls: string[] = [];
  const motif = params.motif || "editorial_frame";
  if (motif === "concentric_rings") {
    motifEls.push(
      `<circle cx="${sx1}" cy="${sy1}" r="${Math.round(r1 * 0.7)}" fill="none" stroke="${motifLine}" stroke-width="2"/>`,
      `<circle cx="${sx1}" cy="${sy1}" r="${Math.round(r1 * 1.1)}" fill="none" stroke="${motifLine}" stroke-width="1.5"/>`,
      `<circle cx="${sx2}" cy="${sy2}" r="${Math.round(r2 * 0.62)}" fill="none" stroke="${motifLine}" stroke-width="1.5"/>`
    );
  } else if (motif === "diagonal_slash") {
    motifEls.push(
      `<polygon points="0,${Math.round(h * 0.14)} ${w},0 ${w},${Math.round(h * 0.38)} 0,${Math.round(h * 0.62)}" fill="${motifFill}"/>`,
      `<line x1="0" y1="${Math.round(h * 0.9)}" x2="${w}" y2="${Math.round(h * 0.12)}" stroke="${primaryHex}" stroke-opacity="0.25" stroke-width="2"/>`
    );
  } else if (motif === "split_monolith") {
    const sx = Math.round(w * 0.44);
    motifEls.push(
      `<rect x="${sx}" y="0" width="${w - sx}" height="${h}" fill="${motifFill}"/>`,
      `<line x1="${sx}" y1="0" x2="${sx}" y2="${h}" stroke="${motifLine}" stroke-width="1.5"/>`
    );
  } else if (motif === "swiss_crossgrid") {
    motifEls.push(
      `<line x1="${Math.round(w / 3)}" y1="0" x2="${Math.round(w / 3)}" y2="${h}" stroke="${motifLine}" stroke-width="1"/>`,
      `<line x1="${Math.round((w * 2) / 3)}" y1="0" x2="${Math.round((w * 2) / 3)}" y2="${h}" stroke="${motifLine}" stroke-width="1"/>`,
      `<line x1="0" y1="${Math.round(h / 3)}" x2="${w}" y2="${Math.round(h / 3)}" stroke="${motifLine}" stroke-width="1"/>`,
      `<line x1="0" y1="${Math.round((h * 2) / 3)}" x2="${w}" y2="${Math.round((h * 2) / 3)}" stroke="${motifLine}" stroke-width="1"/>`
    );
  } else if (motif === "corner_brackets") {
    const bl = Math.round(Math.min(w, h) * 0.085);
    const brCol = isLight ? "rgba(17,19,24,0.18)" : "rgba(255,255,255,0.14)";
    motifEls.push(
      `<line x1="${inset}" y1="${inset}" x2="${inset + bl}" y2="${inset}" stroke="${brCol}" stroke-width="2.5"/>`,
      `<line x1="${inset}" y1="${inset}" x2="${inset}" y2="${inset + bl}" stroke="${brCol}" stroke-width="2.5"/>`,
      `<line x1="${w - inset}" y1="${h - inset}" x2="${w - inset - bl}" y2="${h - inset}" stroke="${brCol}" stroke-width="2.5"/>`,
      `<line x1="${w - inset}" y1="${h - inset}" x2="${w - inset}" y2="${h - inset - bl}" stroke="${brCol}" stroke-width="2.5"/>`
    );
  } else {
    motifEls.push(
      `<line x1="${inset}" y1="0" x2="${inset}" y2="${h}" stroke="${motifLine}" stroke-width="1"/>`,
      `<line x1="${w - inset}" y1="0" x2="${w - inset}" y2="${h}" stroke="${motifLine}" stroke-width="1"/>`
    );
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <radialGradient id="s1" cx="${sx1}" cy="${sy1}" r="${r1}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${primaryHex}" stop-opacity="${isLight ? 0.2 : 0.26}"/>
        <stop offset="100%" stop-color="${bgHex}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="s2" cx="${sx2}" cy="${sy2}" r="${r2}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${accentHex}" stop-opacity="${isLight ? 0.16 : 0.2}"/>
        <stop offset="100%" stop-color="${bgHex}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="vig" cx="50%" cy="50%" r="72%">
        <stop offset="58%" stop-color="#000000" stop-opacity="0"/>
        <stop offset="100%" stop-color="${isLight ? "#2A241A" : "#020305"}" stop-opacity="${isLight ? 0.11 : 0.28}"/>
      </radialGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="${bgHex}"/>
    <rect width="${w}" height="${h}" fill="url(#s1)"/>
    <rect width="${w}" height="${h}" fill="url(#s2)"/>
    <rect width="${w}" height="${h}" fill="url(#vig)"/>
    ${motifEls.join("")}
  </svg>`;

  const basePng = renderSvgToPngBuffer(svg, w);
  const grain = await getFilmGrainBuffer(256);
  return sharp(basePng)
    .composite([{ input: grain, tile: true, blend: "overlay" }])
    .png({ compressionLevel: 3 })
    .toBuffer();
}

// ============================================================================
// MVG → SVG TRANSLATOR (PRESERVES ALL EXISTING KEEDOHUB ARTBOARD LAYOUTS)
// ============================================================================

interface MvgState {
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeDasharray: string;
  font: string;
  fontSize: number;
  transform: string[];
}

function parseMvgTokens(line: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < line.length) {
    while (i < line.length && /\s/.test(line[i])) i++;
    if (i >= line.length) break;
    if (line[i] === "'" || line[i] === '"') {
      const q = line[i++];
      let buf = "";
      while (i < line.length && line[i] !== q) {
        if (line[i] === "\\" && i + 1 < line.length) {
          buf += line[++i];
        } else {
          buf += line[i];
        }
        i++;
      }
      i++; // closing quote
      tokens.push(buf);
    } else {
      let buf = "";
      while (i < line.length && !/\s/.test(line[i])) buf += line[i++];
      tokens.push(buf);
    }
  }
  return tokens;
}

export function mvgLinesToSvgElements(
  mvgInput: string[],
  canvasW?: number,
  canvasH?: number
): string[] {
  const out: string[] = [];
  const stack: MvgState[] = [];
  let st: MvgState = {
    fill: "#FFFFFF",
    stroke: "none",
    strokeWidth: 1,
    strokeDasharray: "none",
    font: "DejaVu Sans",
    fontSize: 24,
    transform: [],
  };

  const openTransform = () =>
    st.transform.length > 0 ? `<g transform="${st.transform.join(" ")}">` : "";
  const closeTransform = () => (st.transform.length > 0 ? `</g>` : "");
  const emit = (el: string) => {
    out.push(`${openTransform()}${el}${closeTransform()}`);
    // MVG stroke-dasharray directives on campaign artboards are per-shape; reset cleanly after draw
    if (st.strokeDasharray !== "none") st.strokeDasharray = "none";
  };
  const numPair = (tok: string): [number, number] | null => {
    const [a, b] = tok.split(",").map(Number);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return [a, b];
  };
  const dashAttr = () =>
    st.strokeDasharray && st.strokeDasharray !== "none"
      ? ` stroke-dasharray="${escapeXml(st.strokeDasharray)}"`
      : "";
  const styleAttrs = () =>
    `fill="${safeColor(st.fill, "none")}" stroke="${safeColor(st.stroke, "none")}" stroke-width="${st.strokeWidth}"${dashAttr()}`;

  for (const rawBlock of mvgInput) {
    if (!rawBlock) continue;
    for (const rawLine of String(rawBlock).split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const toks = parseMvgTokens(line);
      let i = 0;
      while (i < toks.length) {
        const cmd = toks[i++].toLowerCase();
        if (cmd === "push" && (toks[i] || "").toLowerCase() === "graphic-context") {
          i++;
          stack.push({ ...st, transform: [...st.transform] });
        } else if (cmd === "pop" && (toks[i] || "").toLowerCase() === "graphic-context") {
          i++;
          const prev = stack.pop();
          if (prev) st = prev;
        } else if (cmd === "translate" && i < toks.length) {
          const p = numPair(toks[i++]);
          if (p) st.transform.push(`translate(${p[0]},${p[1]})`);
        } else if (cmd === "rotate" && i < toks.length) {
          const deg = Number(toks[i++]);
          if (Number.isFinite(deg)) st.transform.push(`rotate(${deg})`);
        } else if (cmd === "fill" && i < toks.length) {
          st.fill = toks[i++];
        } else if (cmd === "stroke" && i < toks.length) {
          st.stroke = toks[i++];
        } else if (cmd === "stroke-width" && i < toks.length) {
          const sw = Number(toks[i++]);
          if (Number.isFinite(sw)) st.strokeWidth = Math.max(0, sw);
        } else if (cmd === "stroke-dasharray" && i < toks.length) {
          const first = String(toks[i] || "").trim().toLowerCase();
          if (first === "none") {
            st.strokeDasharray = "none";
            i++;
          } else {
            const parts: string[] = [];
            while (i < toks.length && /^[\d.,]+$/.test(toks[i])) {
              parts.push(toks[i++].replace(/,/g, " ").trim());
            }
            st.strokeDasharray = parts.length > 0 ? parts.join(" ") : "none";
          }
        } else if (cmd === "font" && i < toks.length) {
          st.font = getBundledFontFamilyForStyle(toks[i++]);
        } else if (cmd === "font-size" && i < toks.length) {
          const fsVal = Number(toks[i++]);
          if (Number.isFinite(fsVal)) st.fontSize = Math.max(6, fsVal);
        } else if (cmd === "rectangle" && i + 1 < toks.length) {
          const p1 = numPair(toks[i++]);
          const p2 = numPair(toks[i++]);
          if (p1 && p2) {
            const x = Math.min(p1[0], p2[0]);
            const y = Math.min(p1[1], p2[1]);
            const rw = Math.abs(p2[0] - p1[0]);
            const rh = Math.abs(p2[1] - p1[1]);
            emit(`<rect x="${x}" y="${y}" width="${rw}" height="${rh}" ${styleAttrs()}/>`);
          }
        } else if (cmd === "roundrectangle" && i + 2 < toks.length) {
          const p1 = numPair(toks[i++]);
          const p2 = numPair(toks[i++]);
          const rad = numPair(toks[i++]);
          if (p1 && p2 && rad) {
            const x = Math.min(p1[0], p2[0]);
            const y = Math.min(p1[1], p2[1]);
            const rw = Math.abs(p2[0] - p1[0]);
            const rh = Math.abs(p2[1] - p1[1]);
            emit(
              `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" rx="${Math.max(0, rad[0])}" ry="${Math.max(0, rad[1])}" ${styleAttrs()}/>`
            );
          }
        } else if (cmd === "circle" && i + 1 < toks.length) {
          const c = numPair(toks[i++]);
          const p = numPair(toks[i++]);
          if (c && p) {
            const r = Math.hypot(p[0] - c[0], p[1] - c[1]);
            emit(`<circle cx="${c[0]}" cy="${c[1]}" r="${r.toFixed(1)}" ${styleAttrs()}/>`);
          }
        } else if (cmd === "ellipse" && i + 2 < toks.length) {
          const c = numPair(toks[i++]);
          const rad = numPair(toks[i++]);
          i++; // arc start,end
          if (c && rad) {
            emit(`<ellipse cx="${c[0]}" cy="${c[1]}" rx="${rad[0]}" ry="${rad[1]}" ${styleAttrs()}/>`);
          }
        } else if (cmd === "arc" && i + 2 < toks.length) {
          const p1 = numPair(toks[i++]);
          const p2 = numPair(toks[i++]);
          const ang = numPair(toks[i++]);
          if (p1 && p2 && ang) {
            const cx = (p1[0] + p2[0]) / 2;
            const cy = (p1[1] + p2[1]) / 2;
            const rx = Math.abs(p2[0] - p1[0]) / 2;
            const ry = Math.abs(p2[1] - p1[1]) / 2;
            const a1 = (ang[0] * Math.PI) / 180;
            const a2 = (ang[1] * Math.PI) / 180;
            const x1 = cx + rx * Math.cos(a1);
            const y1 = cy + ry * Math.sin(a1);
            const x2 = cx + rx * Math.cos(a2);
            const y2 = cy + ry * Math.sin(a2);
            const large = Math.abs(ang[1] - ang[0]) > 180 ? 1 : 0;
            emit(
              `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" ${styleAttrs()}/>`
            );
          }
        } else if (cmd === "line" && i + 1 < toks.length) {
          const p1 = numPair(toks[i++]);
          const p2 = numPair(toks[i++]);
          if (p1 && p2) {
            emit(
              `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${safeColor(st.stroke, "#FFFFFF")}" stroke-width="${Math.max(0.5, st.strokeWidth)}"${dashAttr()} fill="none"/>`
            );
          }
        } else if ((cmd === "polygon" || cmd === "polyline") && i < toks.length) {
          const pts: string[] = [];
          while (i < toks.length && /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(toks[i])) {
            pts.push(toks[i++]);
          }
          if (pts.length >= 2) {
            const tag = cmd === "polygon" ? "polygon" : "polyline";
            emit(`<${tag} points="${pts.join(" ")}" ${styleAttrs()}/>`);
          }
        } else if (cmd === "text" && i + 1 < toks.length) {
          const p = numPair(toks[i++]);
          const txt = toks[i++];
          if (p && txt !== undefined) {
            const isArchivo = st.font.includes("Archivo");
            const isSerif = st.font.includes("Serif");
            const isMono = st.font.includes("Mono");
            const weight = isArchivo ? "400" : "700";
            // Gently boost small metadata/body text sizes so campaign posters read clearly on mobile
            let effectiveSize = st.fontSize;
            if (canvasW && canvasW >= 900) {
              if (effectiveSize < 15) effectiveSize = Math.round(effectiveSize * 1.18);
              else if (effectiveSize < 22) effectiveSize = Math.round(effectiveSize * 1.16);
              else if (effectiveSize < 30) effectiveSize = Math.round(effectiveSize * 1.10);
            }
            const avgCharRatio = isArchivo ? 0.84 : isSerif ? 0.84 : isMono ? 0.66 : 0.72;
            // Clamp non-rotated horizontal text cleanly by scaling font size — never distort glyphs horizontally
            if (canvasW && st.transform.length === 0 && p[0] >= 0 && p[0] < canvasW - 28 && txt.trim().length > 0) {
              const safeMargin = Math.max(32, Math.round(canvasW * 0.044));
              const maxRoom = Math.max(40, canvasW - p[0] - safeMargin);
              const estWidth = txt.length * effectiveSize * avgCharRatio;
              if (estWidth > maxRoom) {
                const shrunk = Math.max(11, Math.floor(maxRoom / (txt.length * avgCharRatio)));
                effectiveSize = Math.min(effectiveSize, shrunk);
              }
            } else if (canvasH && st.transform.some((t) => t.includes("rotate(-90")) && txt.trim().length > 0) {
              // Guard vertical rotated spine labels against canvas height overflow using accurate glyph ratio
              const maxVertRoom = Math.max(120, canvasH - 170);
              if (txt.length * effectiveSize * avgCharRatio > maxVertRoom) {
                effectiveSize = Math.max(16, Math.floor(maxVertRoom / (txt.length * avgCharRatio)));
              }
            }
            const rawFill = st.fill.trim().toLowerCase();
            const isNoneFill = rawFill === "none" || rawFill === "transparent";
            const fillAttr = isNoneFill ? "none" : safeColor(st.fill, "#FFFFFF");
            const rawStroke = st.stroke.trim().toLowerCase();
            const hasStroke = rawStroke !== "none" && rawStroke !== "transparent" && st.strokeWidth > 0;
            const strokeAttr = hasStroke
              ? ` stroke="${safeColor(st.stroke, "#FFFFFF")}" stroke-width="${st.strokeWidth}" stroke-linejoin="round"`
              : "";
            emit(
              `<text x="${p[0]}" y="${p[1]}" font-family="${escapeXml(st.font)}" font-size="${effectiveSize}" font-weight="${weight}" fill="${fillAttr}"${strokeAttr}>${escapeXml(txt)}</text>`
            );
          }
        } else {
          // Unknown primitive token — safely ignore without aborting the entire artboard
        }
      }
    }
  }
  return out;
}

export function renderMvgOverlayToPng(w: number, h: number, mvgLines: string[]): Buffer {
  const els = mvgLinesToSvgElements(mvgLines, w, h);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${els.join("")}</svg>`;
  return renderSvgToPngBuffer(svg, w);
}

/**
 * Renders a complete KeedoHub CampaignPosterPlan using sharp + @resvg/resvg-js
 * (100% Vercel Serverless compatible — zero ImageMagick / `convert` binary).
 */
export async function renderCampaignPlanWithSharp(plan: {
  w: number;
  h: number;
  bgHex: string;
  primaryHex: string;
  accentHex: string;
  isLight: boolean;
  motif?: ArtistStyleSignature["motif"];
  seed?: number;
  spot1?: [number, number];
  spot2?: [number, number];
  plates: Array<{
    id: string;
    sourcePath: string;
    width: number;
    height: number;
    x: number;
    y: number;
    treatment:
      | "monochrome_high_contrast"
      | "duotone"
      | "full_color_grade"
      | "sepia_archival"
      | "blurred_atmosphere";
    gravity?: "Center" | "North" | "South" | "East" | "West";
    macroZoom?: number;
    accentHex?: string;
    circularMask?: boolean;
    rotateDeg?: number;
    borderHex?: string;
    borderWidth?: number;
    shadowOffset?: number;
  }>;
  prePlateMvg: string[];
  afterPlateMvg: Record<string, string[]>;
  postPlateMvg: string[];
}): Promise<Buffer> {
  const bgBuf = await renderAtmosphericBgWithSharp({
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
  });

  const layers: OverlayOptions[] = [];

  if (plan.prePlateMvg.length > 0) {
    layers.push({ input: renderMvgOverlayToPng(plan.w, plan.h, plan.prePlateMvg), top: 0, left: 0 });
  }

  for (const spec of plan.plates) {
    if (!spec.sourcePath || !fs.existsSync(spec.sourcePath)) continue;
    try {
      const plateBuf = await renderPlateBufferWithSharp(spec);
      if (spec.shadowOffset && !spec.circularMask && !spec.rotateDeg) {
        const so = Math.round(spec.shadowOffset);
        const shadowSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${plan.w}" height="${plan.h}"><rect x="${Math.round(spec.x + so)}" y="${Math.round(spec.y + so)}" width="${Math.round(spec.width)}" height="${Math.round(spec.height)}" fill="rgba(4,5,8,0.52)"/></svg>`;
        layers.push({ input: renderSvgToPngBuffer(shadowSvg, plan.w), top: 0, left: 0 });
      }
      layers.push({
        input: plateBuf,
        left: Math.max(0, Math.round(spec.x)),
        top: Math.max(0, Math.round(spec.y)),
      });
      if (spec.borderHex && spec.borderWidth && !spec.circularMask && !spec.rotateDeg) {
        const borderSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${plan.w}" height="${plan.h}"><rect x="${Math.round(spec.x)}" y="${Math.round(spec.y)}" width="${Math.round(spec.width)}" height="${Math.round(spec.height)}" fill="none" stroke="${safeColor(spec.borderHex, "#FFFFFF")}" stroke-width="${spec.borderWidth}"/></svg>`;
        layers.push({ input: renderSvgToPngBuffer(borderSvg, plan.w), top: 0, left: 0 });
      }
      const after = plan.afterPlateMvg[spec.id];
      if (after && after.length > 0) {
        layers.push({ input: renderMvgOverlayToPng(plan.w, plan.h, after), top: 0, left: 0 });
      }
    } catch {
      /* skip unreadable optional plate cleanly */
    }
  }

  if (plan.postPlateMvg.length > 0) {
    layers.push({ input: renderMvgOverlayToPng(plan.w, plan.h, plan.postPlateMvg), top: 0, left: 0 });
  }

  const fineGrain = await getFinePrintGrainBuffer(256);
  layers.push({ input: fineGrain, tile: true, blend: "overlay" });

  return sharp(bgBuf).composite(layers).png({ compressionLevel: 6 }).toBuffer();
}

/**
 * Adapts a square 1080×1080 PNG master into 4:5 (1080×1350) or 9:16 (1080×1920)
 * using sharp + @resvg/resvg-js (replaces ImageMagick in Artist Content Studio).
 */
export async function adaptSquareArtworkWithSharp(params: {
  squarePng: Buffer;
  width: number;
  height: number;
  isTall: boolean;
  artistName: string;
  label: string;
  bgHex: string;
  accentHex: string;
  inkHex: string;
}): Promise<{ buffer: Buffer; width: number; height: number }> {
  const { width: w, height: h, isTall } = params;
  const frameW = isTall ? 980 : 1020;
  const frameX = Math.round((w - frameW) / 2);
  const frameY = isTall ? 410 : 152;
  const barColor = safeHex(params.accentHex, "#FF1E1E");
  const bgColor = safeHex(params.bgHex, "#08080A");
  const inkColor = safeHex(params.inkHex, "#F4EFE6");
  const rawArtist = String(params.artistName || "").trim().toUpperCase();
  const rawLabel = String(params.label || "").trim().toUpperCase();
  const maxHeaderHalfW = Math.max(180, Math.floor((w - 120) / 2));
  const artistFontSz = Math.max(12, Math.min(16, Math.floor(maxHeaderHalfW / (Math.max(1, rawArtist.length) * 0.64))));
  const labelFontSz = Math.max(12, Math.min(16, Math.floor(maxHeaderHalfW / (Math.max(1, rawLabel.length) * 0.64))));
  const safeArtist = escapeXml(rawArtist);
  const safeLabel = escapeXml(rawLabel);
  const topTextY = isTall ? 226 : 78;
  const botTextY = h - (isTall ? 210 : 38);

  const frameSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${bgColor}"/>
    <rect x="0" y="0" width="${w}" height="10" fill="${barColor}"/>
    <rect x="${frameX - 4}" y="${frameY - 4}" width="${frameW + 8}" height="${frameW + 8}" fill="none" stroke="${barColor}" stroke-width="2"/>
    <text x="50" y="${topTextY}" font-family="DejaVu Sans Mono" font-size="${artistFontSz}" font-weight="700" fill="${inkColor}">${safeArtist}</text>
    <text x="${w - 50}" y="${topTextY}" font-family="DejaVu Sans Mono" font-size="${labelFontSz}" font-weight="700" fill="${inkColor}" text-anchor="end">${safeLabel}</text>
    <text x="50" y="${botTextY}" font-family="DejaVu Sans Mono" font-size="16" font-weight="700" fill="${inkColor}">KEEDOHUB  ·  ARTIST CONTENT STUDIO</text>
  </svg>`;

  const bgPng = renderSvgToPngBuffer(frameSvg, w);
  const artResized = await sharp(params.squarePng)
    .resize(frameW, frameW, { fit: "cover", position: "centre", kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();

  const out = await sharp(bgPng)
    .composite([{ input: artResized, left: frameX, top: frameY }])
    .png({ compressionLevel: 6 })
    .toBuffer();

  return { buffer: out, width: w, height: h };
}

/**
 * Interprets the constrained subset of ImageMagick CLI arguments produced by
 * KeedoHub's internal Promo Pack and Marketing Studio builders directly into
 * SVG + sharp composites (100% serverless-compatible, zero `convert` binary).
 */
export async function renderMagickArgsWithSharp(
  w: number,
  h: number,
  args: string[],
  defaultBgHex = "#0B0C10",
  baseImageBuffer?: Buffer
): Promise<Buffer> {
  const overlays: OverlayOptions[] = [];
  let svgEls: string[] = [];

  let fill = "#FFFFFF";
  let stroke = "none";
  let strokeWidth = 1;
  let font = "DejaVu Sans";
  let fontSize = 24;
  let gravity = "NorthWest";
  let geomX = 0;
  let geomY = 0;
  let bgHex = defaultBgHex;
  let baseBuf = baseImageBuffer;

  const flushSvg = () => {
    if (svgEls.length === 0) return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svgEls.join("")}</svg>`;
    overlays.push({ input: renderSvgToPngBuffer(svg, w), top: 0, left: 0 });
    svgEls = [];
  };

  const parseOffset = (raw: string): [number, number] => {
    const m = /^([+-]?\d+(?:\.\d+)?)([+-]?\d+(?:\.\d+)?)$/.exec(String(raw || "").trim());
    if (!m) return [0, 0];
    return [Number(m[1]), Number(m[2])];
  };

  const isLocalImagePath = (tok: string): boolean => {
    return (
      !tok.startsWith("-") &&
      !tok.startsWith("xc:") &&
      !tok.startsWith("PNG") &&
      !tok.startsWith("png:") &&
      /\.(png|jpe?g|webp)$/i.test(tok) &&
      fs.existsSync(tok)
    );
  };

  for (let i = 0; i < args.length; i++) {
    const tok = args[i];
    if (tok === "(") {
      // Handle compact sub-expression: `( filePath -resize WxH ) -geometry +X+Y -composite`
      let subPath: string | null = null;
      let resizeW: number | null = null;
      let resizeH: number | null = null;
      while (++i < args.length && args[i] !== ")") {
        const sub = args[i];
        if (sub === "-resize" && i + 1 < args.length) {
          const rm = /^(\d+)x(\d+)/.exec(args[++i]);
          if (rm) {
            resizeW = Number(rm[1]);
            resizeH = Number(rm[2]);
          }
        } else if (isLocalImagePath(sub)) {
          subPath = sub;
        }
      }
      // Consume optional trailing geometry/gravity until -composite
      while (i + 1 < args.length && args[i + 1] !== "-composite" && (args[i + 1] === "-gravity" || args[i + 1] === "-geometry")) {
        const flag = args[++i];
        if (flag === "-gravity" && i + 1 < args.length) gravity = args[++i];
        if (flag === "-geometry" && i + 1 < args.length) [geomX, geomY] = parseOffset(args[++i]);
      }
      if (i + 1 < args.length && args[i + 1] === "-composite") {
        i++;
        if (subPath) {
          flushSvg();
          let imgPipe = sharp(subPath);
          if (resizeW && resizeH) {
            imgPipe = imgPipe.resize(resizeW, resizeH, { fit: "cover", position: "centre", kernel: sharp.kernel.lanczos3 });
          }
          const imgBuf = await imgPipe.png().toBuffer();
          overlays.push({ input: imgBuf, left: Math.max(0, Math.round(geomX)), top: Math.max(0, Math.round(geomY)) });
        }
      }
      geomX = 0;
      geomY = 0;
      continue;
    }

    if (tok.startsWith("xc:")) {
      bgHex = safeHex(tok.slice(3), defaultBgHex);
      continue;
    }
    if (i === 0 && isLocalImagePath(tok) && !baseBuf) {
      baseBuf = fs.readFileSync(tok);
      continue;
    }
    if (tok === "-fill" && i + 1 < args.length) {
      fill = args[++i];
    } else if (tok === "-stroke" && i + 1 < args.length) {
      stroke = args[++i];
    } else if (tok === "-strokewidth" && i + 1 < args.length) {
      strokeWidth = Math.max(0, Number(args[++i]) || 0);
    } else if (tok === "-font" && i + 1 < args.length) {
      font = getBundledFontFamilyForStyle(args[++i]);
    } else if (tok === "-pointsize" && i + 1 < args.length) {
      fontSize = Math.max(6, Number(args[++i]) || 16);
    } else if (tok === "-gravity" && i + 1 < args.length) {
      gravity = args[++i];
    } else if (tok === "-geometry" && i + 1 < args.length) {
      [geomX, geomY] = parseOffset(args[++i]);
    } else if (tok === "-draw" && i + 1 < args.length) {
      const drawExpr = args[++i];
      // Support dash-prefixed khMarketingRenderer primitives and MVG blocks
      const dashMatch = /^stroke-dasharray\s+([\d.,\s]+?)\s+(line|circle|path|polyline)\s+([\s\S]+)$/.exec(drawExpr.trim());
      if (dashMatch) {
        const dash = dashMatch[1].trim();
        const kind = dashMatch[2];
        const rest = dashMatch[3].trim();
        if (kind === "line") {
          const pts = rest.split(/\s+/);
          if (pts.length >= 2) {
            const [x1, y1] = pts[0].split(",").map(Number);
            const [x2, y2] = pts[1].split(",").map(Number);
            svgEls.push(
              `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${safeColor(stroke, "#FFFFFF")}" stroke-width="${Math.max(0.5, strokeWidth)}" stroke-dasharray="${escapeXml(dash)}" fill="none"/>`
            );
          }
        } else if (kind === "circle") {
          const pts = rest.split(/\s+/);
          if (pts.length >= 2) {
            const [cx, cy] = pts[0].split(",").map(Number);
            const [px, py] = pts[1].split(",").map(Number);
            svgEls.push(
              `<circle cx="${cx}" cy="${cy}" r="${Math.hypot(px - cx, py - cy).toFixed(1)}" fill="${safeColor(fill, "none")}" stroke="${safeColor(stroke, "none")}" stroke-width="${strokeWidth}" stroke-dasharray="${escapeXml(dash)}"/>`
            );
          }
        } else if (kind === "polyline") {
          svgEls.push(
            `<polyline points="${escapeXml(rest)}" fill="none" stroke="${safeColor(stroke, "#FFFFFF")}" stroke-width="${Math.max(0.5, strokeWidth)}" stroke-dasharray="${escapeXml(dash)}"/>`
          );
        } else if (kind === "path") {
          const d = rest.replace(/^'|'$/g, "");
          svgEls.push(
            `<path d="${escapeXml(d)}" fill="${safeColor(fill, "none")}" stroke="${safeColor(stroke, "none")}" stroke-width="${strokeWidth}" stroke-dasharray="${escapeXml(dash)}"/>`
          );
        }
      } else if (drawExpr.trim().startsWith("path ")) {
        const d = drawExpr.trim().slice(5).trim().replace(/^'|'$/g, "");
        svgEls.push(
          `<path d="${escapeXml(d)}" fill="${safeColor(fill, "none")}" stroke="${safeColor(stroke, "none")}" stroke-width="${strokeWidth}"/>`
        );
      } else if (/^(rectangle|roundrectangle|circle|line|polygon|polyline)\s/.test(drawExpr.trim())) {
        const prefixed = `fill ${fill} stroke ${stroke} stroke-width ${strokeWidth} ${drawExpr.trim()}`;
        svgEls.push(...mvgLinesToSvgElements([prefixed]));
      } else {
        svgEls.push(...mvgLinesToSvgElements([drawExpr]));
      }
    } else if (tok === "-annotate" && i + 2 < args.length) {
      const [ox, oy] = parseOffset(args[++i]);
      const txt = args[++i];
      const wt = font.includes("Archivo") ? "400" : "700";
      let x = ox;
      let y = oy + Math.round(fontSize * 0.85);
      let anchor: "start" | "middle" | "end" = "start";
      if (gravity === "NorthEast") {
        x = w - ox;
        anchor = "end";
      } else if (gravity === "North") {
        x = Math.round(w / 2) + ox;
        anchor = "middle";
      } else if (gravity === "SouthWest") {
        y = h - oy;
      } else if (gravity === "SouthEast") {
        x = w - ox;
        y = h - oy;
        anchor = "end";
      } else if (gravity === "Center") {
        x = Math.round(w / 2) + ox;
        y = Math.round(h / 2) + oy;
        anchor = "middle";
      }
      svgEls.push(
        `<text x="${x}" y="${y}" font-family="${escapeXml(font)}" font-size="${fontSize}" font-weight="${wt}" fill="${safeColor(fill, "#FFFFFF")}" text-anchor="${anchor}">${escapeXml(txt)}</text>`
      );
    } else if (isLocalImagePath(tok) && args[i + 1] === "-geometry" && args[i + 3] === "-composite") {
      flushSvg();
      const [px, py] = parseOffset(args[i + 2]);
      overlays.push({ input: fs.readFileSync(tok), left: Math.max(0, Math.round(px)), top: Math.max(0, Math.round(py)) });
      i += 3;
    } else if (isLocalImagePath(tok) && args[i + 1] === "-gravity" && args[i + 3] === "-geometry" && args[i + 5] === "-composite") {
      flushSvg();
      const [px, py] = parseOffset(args[i + 4]);
      overlays.push({ input: fs.readFileSync(tok), left: Math.max(0, Math.round(px)), top: Math.max(0, Math.round(py)) });
      i += 5;
    }
  }

  flushSvg();

  if (!baseImageBuffer) {
    const fineGrain = await getFinePrintGrainBuffer(256);
    overlays.push({ input: fineGrain, tile: true, blend: "overlay" });
  }

  const canvasBase = baseBuf
    ? sharp(baseBuf).resize(w, h, { fit: "cover", position: "centre" })
    : sharp({
        create: {
          width: w,
          height: h,
          channels: 4,
          background: bgHex,
        },
      });

  return canvasBase.composite(overlays).png({ compressionLevel: 6 }).toBuffer();
}

/**
 * Composites a protective diagonal + footer-pill watermark onto a PNG buffer
 * for campaign deliverables in locked or "Ready to prep" state until unlocked.
 */
export async function applyPrepWatermarkToPngBuffer(
  sourceBuffer: Buffer,
  options?: {
    unlockDate?: string | null;
    label?: string;
  }
): Promise<Buffer> {
  const meta = await sharp(sourceBuffer).metadata();
  const w = Math.max(120, meta.width || 1080);
  const h = Math.max(120, meta.height || 1080);
  const minDim = Math.min(w, h);
  const primaryText = escapeXml(options?.label || "PREP PREVIEW");
  const secondaryText = escapeXml(
    options?.unlockDate ? `UNLOCKS ${options.unlockDate}` : "PREP PREVIEW · LOCKED"
  );

  const diagSize = Math.max(22, Math.round(minDim * 0.052));
  const cx = Math.round(w / 2);
  const cy = Math.round(h / 2);

  const pillW = Math.min(w - 64, Math.round(minDim * 0.48));
  const pillH = Math.max(28, Math.round(minDim * 0.044));
  const pillX = Math.round((w - pillW) / 2);
  const pillY = Math.max(16, h - pillH - Math.round(minDim * 0.036));
  const pillFont = Math.max(11, Math.round(pillH * 0.36));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <g transform="rotate(-24 ${cx} ${cy})">
    <text x="${cx}" y="${cy + Math.round(diagSize * 0.32)}" text-anchor="middle" font-family="DejaVu Sans" font-weight="700" font-size="${diagSize}" letter-spacing="6" fill="rgba(255,255,255,0.22)" stroke="rgba(0,0,0,0.26)" stroke-width="1.5" paint-order="stroke">${primaryText}</text>
  </g>
  <rect x="${pillX}" y="${pillY}" width="${pillW}" height="${pillH}" rx="${Math.round(pillH / 2)}" fill="rgba(10,10,14,0.72)" stroke="rgba(245,158,11,0.55)" stroke-width="1.5" />
  <text x="${cx}" y="${pillY + Math.round(pillH * 0.64)}" text-anchor="middle" font-family="DejaVu Sans Mono" font-weight="700" font-size="${pillFont}" letter-spacing="1.6" fill="#FDE68A">${secondaryText}</text>
</svg>`;

  const overlayPng = renderSvgToPngBuffer(svg, w);
  return sharp(sourceBuffer)
    .composite([{ input: overlayPng, top: 0, left: 0 }])
    .png({ compressionLevel: 6 })
    .toBuffer();
}

