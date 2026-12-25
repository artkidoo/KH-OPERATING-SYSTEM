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
import type {
  ArtistContentStudioAspectRatio,
  ArtistContentStudioThemeMode,
  ContentStudioVisualFamily,
} from "../../src/types";

const ASPECT_DIMENSIONS: Record<ArtistContentStudioAspectRatio, { width: number; height: number }> = {
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
};

function sanitizeHex(input: unknown, fallback: string): string {
  const s = String(input || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  return fallback;
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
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
  opts?: { anchor?: "start" | "middle" | "end"; weight?: string; italic?: boolean }
): string {
  const anchor = opts?.anchor || "start";
  const weight = opts?.weight || (fontFamily.includes("Archivo") ? "400" : "700");
  const styleAttr = opts?.italic ? ` font-style="italic"` : "";
  return lines
    .map((line, i) => {
      const baseline = y + i * lineHeight + Math.round(fontSize * 0.85);
      return `<text x="${x}" y="${baseline}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${weight}"${styleAttr} fill="${fill}" text-anchor="${anchor}">${escapeXml(line)}</text>`;
    })
    .join("");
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
  };
  artistPhotoBuffer?: Buffer | null;
}

export interface RenderedDirectionArtwork {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: "image/png";
  ext: ".png";
  sha256: string;
  visualFamily: ContentStudioVisualFamily;
}

/**
 * Renders distinct, gallery-grade artwork across all 6 canonical Visual Families
 * using Sharp + @resvg/resvg-js (100% serverless compatible, zero external binary dependencies).
 */
export async function renderContentStudioDirectionPng(
  params: RenderDirectionArtworkParams
): Promise<RenderedDirectionArtwork> {
  const { width: w, height: h } = ASPECT_DIMENSIONS[params.aspectRatio] || ASPECT_DIMENSIONS["1:1"];
  const isSquare = params.aspectRatio === "1:1";
  const isTall = params.aspectRatio === "9:16";

  const primary = sanitizeHex(params.palette.primaryHex, "#FF1E1E");
  const accent = sanitizeHex(params.palette.accentHex, "#E5B96F");
  const obsidian = "#0B0B0E";
  const ivory = "#F4EFE6";
  const safeArtist = String(params.artistName || "ARTIST").trim().toUpperCase().slice(0, 28);
  const safeGenre = String(params.genre || "INDEPENDENT MUSIC").trim().toUpperCase().slice(0, 28);
  const headline = String(params.headline || params.artistName || "Studio Edition").trim().slice(0, 120);
  const subline = String(params.subline || "Between releases — staying connected through the music.").trim().slice(0, 220);
  const cta = String(params.ctaText || "LISTEN & CONNECT").trim().toUpperCase().slice(0, 34);
  const pillarTag = String(params.pillarLabel || "ARTIST STUDIO").trim().toUpperCase().slice(0, 26);

  const fontDisplay = getBundledFontFamilyForStyle("comic_display");
  const fontSerif = getBundledFontFamilyForStyle("classic_serif");
  const fontMono = getBundledFontFamilyForStyle("mono_street");
  const fontSans = getBundledFontFamilyForStyle("editorial_bold");

  const padX = 72;
  const topSafe = isTall ? 180 : 72;
  const bottomSafe = isTall ? 190 : 72;

  const layers: OverlayOptions[] = [];
  const bgSvgEls: string[] = [];
  const fgSvgEls: string[] = [];

  let photoSlot: {
    x: number;
    y: number;
    pw: number;
    ph: number;
    grayscale?: boolean;
    borderColor?: string;
    borderWidth?: number;
    rotate?: number;
  } | null = null;

  const family = params.visualFamily;

  if (family === "editorial_luxury") {
    // Ivory broadsheet with obsidian rule framing and restrained accent underline
    bgSvgEls.push(
      `<rect width="${w}" height="${h}" fill="${ivory}"/>`,
      `<rect x="44" y="44" width="${w - 88}" height="${h - 88}" fill="none" stroke="#D2C8B8" stroke-width="1.5"/>`,
      `<rect x="0" y="0" width="${w}" height="10" fill="${obsidian}"/>`,
      `<text x="${padX}" y="${topSafe + 14}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="#5A5349" letter-spacing="2">EDITORIAL // ${escapeXml(safeArtist)}</text>`,
      `<text x="${w - padX}" y="${topSafe + 14}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${primary}" text-anchor="end">${escapeXml(pillarTag)}</text>`,
      `<line x1="${padX}" y1="${topSafe + 34}" x2="${w - padX}" y2="${topSafe + 34}" stroke="#C9BFA9" stroke-width="1.5"/>`
    );

    if (params.artistPhotoBuffer) {
      const pw = isSquare ? 400 : 480;
      const ph = isTall ? 520 : isSquare ? 400 : 480;
      photoSlot = {
        x: w - padX - pw,
        y: topSafe + 66,
        pw,
        ph,
        borderColor: obsidian,
        borderWidth: 2,
      };
      const headLines = wrapLines(headline, 13, 4);
      fgSvgEls.push(
        drawTextLines(padX, topSafe + 78, headLines, fontSerif, isSquare ? 46 : 54, isSquare ? 54 : 62, obsidian),
        `<line x1="${padX}" y1="${topSafe + (isTall ? 640 : 510)}" x2="${w - padX}" y2="${topSafe + (isTall ? 640 : 510)}" stroke="${primary}" stroke-width="4"/>`,
        drawTextLines(padX, topSafe + (isTall ? 670 : 536), wrapLines(subline, 38, 4), fontSans, 24, 34, "#403A32")
      );
    } else {
      bgSvgEls.push(
        `<text x="${padX}" y="${topSafe + (isTall ? 210 : 146)}" font-family="${escapeXml(fontSerif)}" font-size="${isSquare ? 112 : 148}" font-weight="700" fill="${primary}" opacity="0.22">01</text>`
      );
      const headLines = wrapLines(headline, 17, 4);
      const headSize = isSquare ? 58 : 68;
      const headY = topSafe + (isTall ? 310 : 210);
      fgSvgEls.push(
        drawTextLines(padX, headY, headLines, fontSerif, headSize, Math.round(headSize * 1.12), obsidian),
        `<line x1="${padX}" y1="${headY + headLines.length * Math.round(headSize * 1.12) + 28}" x2="${padX + 160}" y2="${headY + headLines.length * Math.round(headSize * 1.12) + 28}" stroke="${primary}" stroke-width="5"/>`,
        drawTextLines(padX, headY + headLines.length * Math.round(headSize * 1.12) + 60, wrapLines(subline, 38, 4), fontSans, 26, 38, "#403A32")
      );
    }

    fgSvgEls.push(
      `<line x1="${padX}" y1="${h - bottomSafe - 62}" x2="${w - padX}" y2="${h - bottomSafe - 62}" stroke="#C9BFA9" stroke-width="1.5"/>`,
      `<text x="${padX}" y="${h - bottomSafe - 24}" font-family="${escapeXml(fontMono)}" font-size="16" font-weight="700" fill="${obsidian}">${escapeXml(safeGenre)}  ·  ${escapeXml(cta)}</text>`
    );
  } else if (family === "cinematic_portrait") {
    // Deep moody aperture with atmospheric spotlight scrim and bottom gallery plaque
    bgSvgEls.push(
      `<defs>
        <radialGradient id="cine" cx="50%" cy="38%" r="62%">
          <stop offset="0%" stop-color="${primary}" stop-opacity="0.32"/>
          <stop offset="65%" stop-color="#14141A" stop-opacity="0.92"/>
          <stop offset="100%" stop-color="${obsidian}" stop-opacity="1"/>
        </radialGradient>
      </defs>`,
      `<rect width="${w}" height="${h}" fill="${obsidian}"/>`,
      `<rect width="${w}" height="${h}" fill="url(#cine)"/>`
    );

    const frameY = topSafe + 48;
    const frameH = isTall ? 920 : isSquare ? 530 : 700;
    if (params.artistPhotoBuffer) {
      photoSlot = {
        x: padX,
        y: frameY,
        pw: w - padX * 2,
        ph: frameH,
        borderColor: "rgba(255,255,255,0.16)",
        borderWidth: 2,
      };
    } else {
      bgSvgEls.push(
        `<rect x="${padX}" y="${frameY}" width="${w - padX * 2}" height="${frameH}" fill="#131319" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>`,
        `<circle cx="${w / 2}" cy="${frameY + frameH / 2}" r="${Math.round(Math.min(w, frameH) * 0.34)}" fill="none" stroke="${primary}" stroke-opacity="0.55" stroke-width="2"/>`,
        `<circle cx="${w / 2}" cy="${frameY + frameH / 2}" r="${Math.round(Math.min(w, frameH) * 0.22)}" fill="none" stroke="${ivory}" stroke-opacity="0.18" stroke-width="1.5"/>`
      );
    }

    const scrimY = frameY + frameH - 60;
    const headLines = wrapLines(headline, 20, 3);
    fgSvgEls.push(
      `<text x="${padX}" y="${topSafe + 18}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${accent}">${escapeXml(safeArtist)}</text>`,
      `<text x="${w - padX}" y="${topSafe + 18}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="rgba(244,239,230,0.68)" text-anchor="end">${escapeXml(pillarTag)}</text>`,
      `<rect x="0" y="${scrimY}" width="${w}" height="${h - scrimY}" fill="rgba(11,11,14,0.88)"/>`,
      `<line x1="${padX}" y1="${scrimY + 12}" x2="${padX + 96}" y2="${scrimY + 12}" stroke="${primary}" stroke-width="4"/>`,
      drawTextLines(padX, scrimY + 34, headLines, fontSerif, isSquare ? 46 : 52, isSquare ? 54 : 60, ivory),
      drawTextLines(padX, scrimY + 34 + headLines.length * (isSquare ? 54 : 60) + 14, wrapLines(subline, 40, 2), fontSans, 22, 30, "#C7C2BA"),
      `<text x="${padX}" y="${h - bottomSafe + 10}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="${accent}">${escapeXml(cta)}</text>`
    );
  } else if (family === "brutalist_typography") {
    // High-voltage diagonal split + Archivo Black headline stack
    bgSvgEls.push(
      `<rect width="${w}" height="${h}" fill="${obsidian}"/>`,
      `<polygon points="0,0 ${Math.round(w * 0.72)},0 ${Math.round(w * 0.28)},${h} 0,${h}" fill="${primary}"/>`,
      `<rect x="${w - 22}" y="0" width="22" height="${h}" fill="${ivory}"/>`
    );

    if (params.artistPhotoBuffer) {
      photoSlot = {
        x: w - padX - 310,
        y: topSafe + 34,
        pw: 310,
        ph: 310,
        grayscale: true,
        borderColor: ivory,
        borderWidth: 4,
      };
    }

    const headLines = wrapLines(headline.toUpperCase(), 14, 4);
    const headSize = isSquare ? 64 : isTall ? 78 : 70;
    const plateY = params.artistPhotoBuffer ? topSafe + 380 : topSafe + (isTall ? 240 : 140);
    const plateH = headLines.length * Math.round(headSize * 1.06) + 64;

    fgSvgEls.push(
      `<rect x="${padX - 14}" y="${topSafe - 8}" width="380" height="36" fill="${obsidian}"/>`,
      `<text x="${padX}" y="${topSafe + 16}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="${ivory}">${escapeXml(safeArtist)}  //  ${escapeXml(safeGenre)}</text>`,
      `<rect x="${padX - 16}" y="${plateY}" width="${w - padX * 2 + 12}" height="${plateH}" fill="${obsidian}" stroke="${ivory}" stroke-width="3"/>`,
      drawTextLines(padX + 18, plateY + 28, headLines, fontDisplay, headSize, Math.round(headSize * 1.06), ivory),
      `<rect x="${padX - 16}" y="${plateY + plateH + 34}" width="${w - padX * 2 + 12}" height="152" fill="${ivory}"/>`,
      drawTextLines(padX + 16, plateY + plateH + 58, wrapLines(subline, 34, 3), fontSans, 24, 34, obsidian),
      `<rect x="${padX - 16}" y="${h - bottomSafe - 62}" width="380" height="54" fill="${obsidian}" stroke="${ivory}" stroke-width="2"/>`,
      `<text x="${padX + 8}" y="${h - bottomSafe - 28}" font-family="${escapeXml(fontMono)}" font-size="16" font-weight="700" fill="${accent}">${escapeXml(cta)}  &gt;</text>`
    );
  } else if (family === "creative_collage") {
    // Tactile contact-sheet grid + taped paper card
    bgSvgEls.push(
      `<rect width="${w}" height="${h}" fill="#141316"/>`,
      `<rect x="36" y="36" width="${w - 72}" height="${h - 72}" fill="none" stroke="rgba(244,239,230,0.16)" stroke-dasharray="10 8" stroke-width="1.5"/>`
    );

    // Perforated film strip accents along left edge
    for (let sy = 88; sy < h - 88; sy += 72) {
      bgSvgEls.push(`<rect x="14" y="${sy}" width="12" height="28" rx="2" fill="rgba(244,239,230,0.18)"/>`);
    }

    const cardW = isSquare ? 430 : 480;
    const cardH = isSquare ? 440 : 520;
    const cardX = w - padX - cardW;
    const cardY = topSafe + 70;
    bgSvgEls.push(`<rect x="${cardX - 16}" y="${cardY - 16}" width="${cardW + 32}" height="${cardH + 68}" fill="${ivory}"/>`);

    if (params.artistPhotoBuffer) {
      photoSlot = {
        x: cardX,
        y: cardY,
        pw: cardW,
        ph: cardH,
        borderColor: obsidian,
        borderWidth: 2,
      };
    } else {
      bgSvgEls.push(
        `<rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" fill="${primary}"/>`,
        `<text x="${cardX + 26}" y="${cardY + cardH - 36}" font-family="${escapeXml(fontDisplay)}" font-size="64" fill="${obsidian}" opacity="0.34">NOTE</text>`
      );
    }

    // Tape strip over top of card
    fgSvgEls.push(
      `<rect x="${cardX + cardW / 2 - 74}" y="${cardY - 34}" width="148" height="34" fill="${accent}" opacity="0.88"/>`,
      `<text x="${cardX + 4}" y="${cardY + cardH + 34}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${obsidian}">${escapeXml(safeArtist)}  ·  ARCHIVE</text>`,
      `<text x="${padX}" y="${topSafe + 20}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="${accent}">CREATIVE NOTE // ${escapeXml(pillarTag)}</text>`
    );

    const textTop = isSquare ? topSafe + 100 : topSafe + 90;
    const headMaxChars = params.artistPhotoBuffer || !isTall ? 13 : 16;
    const headLines = wrapLines(headline, headMaxChars, 4);
    fgSvgEls.push(
      drawTextLines(padX, textTop, headLines, fontSerif, 48, 56, ivory),
      `<rect x="${padX}" y="${h - bottomSafe - 250}" width="${w - padX * 2}" height="164" fill="#1D1C22" stroke="rgba(244,239,230,0.22)" stroke-width="1.5"/>`,
      drawTextLines(padX + 24, h - bottomSafe - 224, wrapLines(subline, 38, 3), fontSans, 24, 34, ivory),
      `<text x="${padX}" y="${h - bottomSafe - 24}" font-family="${escapeXml(fontMono)}" font-size="16" font-weight="700" fill="${accent}">${escapeXml(cta)}</text>`
    );
  } else if (family === "minimalist_music") {
    // Calm listening-card geometry + subtle waveform cadence bars
    bgSvgEls.push(
      `<rect width="${w}" height="${h}" fill="#0F1014"/>`,
      `<rect x="${padX}" y="${topSafe + 56}" width="${w - padX * 2}" height="${h - topSafe - bottomSafe - 112}" rx="20" fill="#171920" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>`
    );

    const innerX = padX + 48;
    const innerW = w - (padX + 48) * 2;
    const coverSize = isSquare ? 310 : 400;
    const coverX = Math.round((w - coverSize) / 2);
    const coverY = topSafe + (isTall ? 150 : 104);

    if (params.artistPhotoBuffer) {
      photoSlot = {
        x: coverX,
        y: coverY,
        pw: coverSize,
        ph: coverSize,
        borderColor: "rgba(255,255,255,0.18)",
        borderWidth: 2,
      };
    } else {
      bgSvgEls.push(
        `<rect x="${coverX}" y="${coverY}" width="${coverSize}" height="${coverSize}" rx="12" fill="#0B0C10" stroke="${primary}" stroke-width="2"/>`,
        `<circle cx="${w / 2}" cy="${coverY + coverSize / 2}" r="${Math.round(coverSize * 0.34)}" fill="none" stroke="${ivory}" stroke-opacity="0.22" stroke-width="2"/>`,
        `<circle cx="${w / 2}" cy="${coverY + coverSize / 2}" r="${Math.round(coverSize * 0.14)}" fill="${primary}"/>`
      );
    }

    const headY = coverY + coverSize + 44;
    const headLines = wrapLines(headline, 24, 3);
    const barY = headY + headLines.length * 52 + 28;
    // Waveform bars
    const waveHeights = [14, 28, 42, 22, 48, 34, 18, 44, 30, 52, 24, 38, 16, 40, 26, 46, 20, 32, 14];
    const barsSvg = waveHeights
      .map((bh, idx) => {
        const bx = innerX + idx * Math.floor(innerW / waveHeights.length);
        const fill = idx < 11 ? primary : "rgba(244,239,230,0.22)";
        return `<rect x="${bx}" y="${barY + (52 - bh)}" width="12" height="${bh}" rx="6" fill="${fill}"/>`;
      })
      .join("");

    fgSvgEls.push(
      `<text x="${w / 2}" y="${topSafe + 20}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${accent}" text-anchor="middle">${escapeXml(safeArtist)}  ·  ${escapeXml(safeGenre)}</text>`,
      drawTextLines(w / 2, headY, headLines, fontSans, 44, 52, ivory, { anchor: "middle" }),
      barsSvg,
      drawTextLines(w / 2, barY + 78, wrapLines(subline, 38, 3), fontSans, 22, 32, "#A8ADB8", { anchor: "middle" }),
      `<text x="${w / 2}" y="${h - bottomSafe - 82}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="${ivory}" text-anchor="middle">${escapeXml(cta)}</text>`
    );
  } else {
    // african_music_culture: Warm rhythmic terracotta/gold/obsidian editorial geometry
    const terra = "#C84B31";
    const gold = "#E5B96F";
    bgSvgEls.push(
      `<rect width="${w}" height="${h}" fill="#120E0D"/>`,
      `<rect x="0" y="0" width="${w}" height="28" fill="${gold}"/>`,
      `<rect x="0" y="${h - 28}" width="${w}" height="28" fill="${terra}"/>`
    );

    // Geometric woven diamond band
    for (let dx = 72; dx < w - 72; dx += 64) {
      const cy = topSafe + 42;
      bgSvgEls.push(
        `<polygon points="${dx},${cy - 14} ${dx + 14},${cy} ${dx},${cy + 14} ${dx - 14},${cy}" fill="none" stroke="${gold}" stroke-opacity="0.45" stroke-width="2"/>`
      );
    }

    if (params.artistPhotoBuffer) {
      const pw = isSquare ? 420 : 520;
      const ph = isTall ? 560 : 420;
      photoSlot = {
        x: Math.round((w - pw) / 2),
        y: topSafe + 86,
        pw,
        ph,
        borderColor: gold,
        borderWidth: 4,
      };
    } else {
      const ry = topSafe + 100;
      bgSvgEls.push(
        `<circle cx="${w / 2}" cy="${ry + 160}" r="156" fill="${terra}" opacity="0.24"/>`,
        `<circle cx="${w / 2}" cy="${ry + 160}" r="112" fill="none" stroke="${gold}" stroke-width="3"/>`
      );
    }

    const headY = params.artistPhotoBuffer
      ? topSafe + (isTall ? 700 : 546)
      : topSafe + (isTall ? 520 : 420);
    const headLines = wrapLines(headline.toUpperCase(), 18, 3);
    fgSvgEls.push(
      `<text x="${padX}" y="${topSafe + 12}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${gold}">${escapeXml(safeArtist)}</text>`,
      `<text x="${w - padX}" y="${topSafe + 12}" font-family="${escapeXml(fontMono)}" font-size="14" font-weight="700" fill="${ivory}" text-anchor="end">${escapeXml(safeGenre)}</text>`,
      drawTextLines(padX, headY, headLines, fontDisplay, isSquare ? 52 : 60, isSquare ? 58 : 66, ivory),
      `<line x1="${padX}" y1="${headY + headLines.length * (isSquare ? 58 : 66) + 18}" x2="${padX + 180}" y2="${headY + headLines.length * (isSquare ? 58 : 66) + 18}" stroke="${gold}" stroke-width="5"/>`,
      drawTextLines(padX, headY + headLines.length * (isSquare ? 58 : 66) + 42, wrapLines(subline, 38, 3), fontSans, 24, 34, "#E6D9C8"),
      `<rect x="${padX}" y="${h - bottomSafe - 68}" width="360" height="48" rx="4" fill="${gold}"/>`,
      `<text x="${padX + 24}" y="${h - bottomSafe - 38}" font-family="${escapeXml(fontMono)}" font-size="15" font-weight="700" fill="#120E0D">${escapeXml(cta)}</text>`
    );
  }

  const baseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bgSvgEls.join("")}</svg>`;
  const basePng = renderSvgToPngBuffer(baseSvg, w);

  if (photoSlot && params.artistPhotoBuffer) {
    const croppedPhoto = await sharp(params.artistPhotoBuffer, { failOn: "none" })
      .rotate()
      .resize(photoSlot.pw, photoSlot.ph, {
        fit: "cover",
        position: "centre",
        kernel: sharp.kernel.lanczos3,
      })
      .toBuffer();

    const finalPhoto = photoSlot.grayscale
      ? await sharp(croppedPhoto).grayscale().linear(1.2, -12).png().toBuffer()
      : await sharp(croppedPhoto).modulate({ saturation: 1.06 }).png().toBuffer();

    layers.push({ input: finalPhoto, left: photoSlot.x, top: photoSlot.y });
    if (photoSlot.borderWidth && photoSlot.borderColor) {
      const borderSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect x="${photoSlot.x}" y="${photoSlot.y}" width="${photoSlot.pw}" height="${photoSlot.ph}" fill="none" stroke="${photoSlot.borderColor}" stroke-width="${photoSlot.borderWidth}"/></svg>`;
      layers.push({ input: renderSvgToPngBuffer(borderSvg, w), left: 0, top: 0 });
    }
  }

  if (fgSvgEls.length > 0) {
    const fgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${fgSvgEls.join("")}</svg>`;
    layers.push({ input: renderSvgToPngBuffer(fgSvg, w), left: 0, top: 0 });
  }

  const grain = await getFilmGrainBuffer(256);
  layers.push({ input: grain, tile: true, blend: "overlay" });

  const outBuf = await sharp(basePng)
    .composite(layers)
    .png({ compressionLevel: 6 })
    .toBuffer();

  const inspected = inspectCoverImageBuffer(outBuf, { declaredMime: "image/png" });
  if (!inspected.ok || !inspected.width || !inspected.height) {
    throw new Error(inspected.technicalErrors[0] || "Rendered Studio artwork failed binary verification.");
  }

  return {
    buffer: outBuf,
    width: inspected.width,
    height: inspected.height,
    mimeType: "image/png",
    ext: ".png",
    sha256: inspected.sha256 || crypto.createHash("sha256").update(outBuf).digest("hex"),
    visualFamily: params.visualFamily,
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
