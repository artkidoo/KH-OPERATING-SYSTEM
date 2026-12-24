import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { inspectCoverImageBuffer, type SupportedCoverImageExtension } from "./imageInspector";
import { resolveWritableStorageDir } from "../config/runtime";
import {
  deleteObject,
  getObjectBuffer,
  getObjectStorageSummary,
  isObjectStorageConfigured,
  putObject,
} from "./objectStorageClient";

export const PRIVATE_ARTWORK_R2_PREFIX = "artist_artwork_private/";

function mimeForExt(ext: string): string {
  const clean = ext.toLowerCase();
  if (clean === ".jpg" || clean === ".jpeg") return "image/jpeg";
  if (clean === ".webp") return "image/webp";
  return "image/png";
}

function isValidPrivateArtworkKey(storageKey: string): boolean {
  return Boolean(
    storageKey &&
      typeof storageKey === "string" &&
      /^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/i.test(storageKey)
  );
}

export function buildPrivateArtworkObjectKey(storageKey: string): string | null {
  if (!isValidPrivateArtworkKey(storageKey)) return null;
  return `${PRIVATE_ARTWORK_R2_PREFIX}${storageKey}`;
}

export function getPrivateArtworkStorageSummary(): {
  mode: "r2_private_with_local_cache" | "local_posix_only";
  objectStorageConfigured: boolean;
  provider: "cloudflare_r2" | "s3_compatible" | "local_posix";
  prefix: string;
} {
  const obj = getObjectStorageSummary();
  return {
    mode: obj.configured ? "r2_private_with_local_cache" : "local_posix_only",
    objectStorageConfigured: obj.configured,
    provider: obj.provider,
    prefix: PRIVATE_ARTWORK_R2_PREFIX,
  };
}

function runMagickConvert(args: string[], inputBuffer: Buffer, timeoutMs = 30_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn("convert", args, { stdio: ["pipe", "pipe", "pipe"] });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        reject(new Error(`ImageMagick convert timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    child.on("error", (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code === 0) {
        resolve(Buffer.concat(stdoutChunks));
      } else {
        const stderrText = Buffer.concat(stderrChunks).toString("utf8").trim();
        reject(new Error(stderrText || `ImageMagick convert exited with code ${code}`));
      }
    });

    child.stdin.on("error", () => {
      // ignore EPIPE if convert exits early
    });
    child.stdin.end(inputBuffer);
  });
}

export type ArtworkTypographyPosition = "top" | "center" | "bottom" | "split_top_bottom";
export type ArtworkTypographyAlignment = "left" | "center" | "right";
export type ArtworkTypographyFontStyle =
  | "editorial_bold"
  | "comic_display"
  | "classic_serif"
  | "mono_street";
export type ArtworkTypographyContrastMode =
  | "scrim_dark"
  | "scrim_light"
  | "solid_strip"
  | "shadow_only";

export interface ArtworkTypographySpec {
  enabled: boolean;
  cleanTextFree: boolean;
  artistName: string;
  releaseTitle: string;
  subtitle?: string;
  explicitAdvisory: boolean;
  position: ArtworkTypographyPosition;
  alignment: ArtworkTypographyAlignment;
  fontStyle: ArtworkTypographyFontStyle;
  titleSizeScale: number; // 0.7 - 1.5
  artistSizeScale: number; // 0.7 - 1.5
  textColor: string;
  accentColor: string;
  contrastMode: ArtworkTypographyContrastMode;
  uppercase: boolean;
}

export interface RenderedMasterExport {
  buffer: Buffer;
  format: "PNG" | "JPEG";
  mimeType: "image/png" | "image/jpeg";
  ext: ".png" | ".jpg";
  exportedWidth: number;
  exportedHeight: number;
  nativeWidth: number;
  nativeHeight: number;
  upscaled: boolean;
  sizeBytes: number;
  sha256: string;
  textFree: boolean;
  typographyComposited: boolean;
}

export function getPrivateArtworkStorageDir(): string {
  return resolveWritableStorageDir("KEEDOHUB_ARTWORK_STUDIO_DIR", ["storage", "artist_artwork_private"]);
}

export function ensurePrivateArtworkStorageDir(): string {
  const dir = getPrivateArtworkStorageDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function resolvePrivateArtworkPath(storageKey: string): string | null {
  if (!isValidPrivateArtworkKey(storageKey)) return null;
  const dir = ensurePrivateArtworkStorageDir();
  const resolved = path.resolve(dir, storageKey);
  if (!resolved.startsWith(dir + path.sep)) return null;
  return resolved;
}

export function storePrivateArtworkBuffer(params: {
  workspaceId: string;
  projectId: string;
  kind: "ref" | "rev";
  ext: SupportedCoverImageExtension;
  buffer: Buffer;
}): {
  storageKey: string;
  sizeBytes: number;
  sha256: string;
} {
  const dir = ensurePrivateArtworkStorageDir();
  const safeWs = String(params.workspaceId || "ws").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
  const safeProj = String(params.projectId || "proj").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
  const rand = crypto.randomBytes(12).toString("hex");
  const storageKey = `${params.kind}_${safeWs}_${safeProj}_${rand}${params.ext}`;
  const fullPath = path.resolve(dir, storageKey);
  if (!fullPath.startsWith(dir + path.sep)) {
    throw new Error("Invalid private artwork storage path");
  }
  const tmpPath = path.resolve(dir, `.${storageKey}.${process.pid}.${Date.now()}.tmp`);
  try {
    fs.writeFileSync(tmpPath, params.buffer);
    fs.renameSync(tmpPath, fullPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      /* ignore cleanup error */
    }
    throw err;
  }

  return {
    storageKey,
    sizeBytes: params.buffer.length,
    sha256: crypto.createHash("sha256").update(params.buffer).digest("hex"),
  };
}

/**
 * Durable private storage write: persists directly to Cloudflare R2 (when configured)
 * under the private `artist_artwork_private/` prefix, with local disk fallback for dev/test.
 */
export async function storePrivateArtworkBufferDurable(params: {
  workspaceId: string;
  projectId: string;
  kind: "ref" | "rev";
  ext: SupportedCoverImageExtension;
  buffer: Buffer;
  contentType?: string;
}): Promise<{
  storageKey: string;
  sizeBytes: number;
  sha256: string;
  driver: "s3_compatible" | "posix";
  objectKey?: string;
}> {
  const safeWs = String(params.workspaceId || "ws").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
  const safeProj = String(params.projectId || "proj").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
  const rand = crypto.randomBytes(12).toString("hex");
  const storageKey = `${params.kind}_${safeWs}_${safeProj}_${rand}${params.ext}`;
  const sha256 = crypto.createHash("sha256").update(params.buffer).digest("hex");

  if (isObjectStorageConfigured()) {
    const objectKey = buildPrivateArtworkObjectKey(storageKey);
    if (!objectKey) {
      throw new Error("Invalid private artwork object storage key");
    }
    await putObject({
      key: objectKey,
      buffer: params.buffer,
      contentType: params.contentType || mimeForExt(params.ext),
      cacheControl: "private, no-store",
    });
    return {
      storageKey,
      sizeBytes: params.buffer.length,
      sha256,
      driver: "s3_compatible",
      objectKey,
    };
  }

  const dir = ensurePrivateArtworkStorageDir();
  const fullPath = path.resolve(dir, storageKey);
  if (!fullPath.startsWith(dir + path.sep)) {
    throw new Error("Invalid private artwork storage path");
  }
  const tmpPath = path.resolve(dir, `.${storageKey}.${process.pid}.${Date.now()}.tmp`);
  try {
    fs.writeFileSync(tmpPath, params.buffer);
    fs.renameSync(tmpPath, fullPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      /* ignore cleanup error */
    }
    throw err;
  }

  return {
    storageKey,
    sizeBytes: params.buffer.length,
    sha256,
    driver: "posix",
  };
}

export function readPrivateArtworkBuffer(storageKey?: string | null): Buffer | null {
  if (!storageKey) return null;
  const resolved = resolvePrivateArtworkPath(storageKey);
  if (!resolved || !fs.existsSync(resolved)) return null;
  return fs.readFileSync(resolved);
}

export async function readPrivateArtworkBufferDurable(
  storageKey?: string | null
): Promise<Buffer | null> {
  if (!storageKey || !isValidPrivateArtworkKey(storageKey)) return null;
  if (isObjectStorageConfigured()) {
    const objectKey = buildPrivateArtworkObjectKey(storageKey);
    if (objectKey) {
      const obj = await getObjectBuffer({ key: objectKey });
      if (obj.ok && obj.buffer.length > 0) {
        return obj.buffer;
      }
    }
  }
  return readPrivateArtworkBuffer(storageKey);
}

export function deletePrivateArtworkFile(storageKey?: string | null): boolean {
  if (!storageKey) return false;
  const resolved = resolvePrivateArtworkPath(storageKey);
  if (!resolved) return false;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function deletePrivateArtworkFileDurable(storageKey?: string | null): Promise<boolean> {
  if (!storageKey || !isValidPrivateArtworkKey(storageKey)) return false;
  let deleted = false;
  if (isObjectStorageConfigured()) {
    const objectKey = buildPrivateArtworkObjectKey(storageKey);
    if (objectKey) {
      const res = await deleteObject({ key: objectKey });
      deleted = deleted || res.ok;
    }
  }
  const localDeleted = deletePrivateArtworkFile(storageKey);
  return deleted || localDeleted;
}

function sanitizeHexColor(input: string | undefined, fallback: string): string {
  const clean = String(input || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean) || /^#[0-9a-fA-F]{3}$/.test(clean)) {
    return clean.toUpperCase();
  }
  return fallback;
}

function escapeMagickText(text: string): string {
  // Neutralize ImageMagick format specifiers and file-prefix escapes (@file)
  return String(text || "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .replace(/^@/, "\\@")
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "%%");
}

function wrapTitleLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const candidate = cur ? `${cur} ${word}` : word;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) {
        cur = "";
        break;
      }
      cur = word.length > maxChars ? word.slice(0, Math.max(4, maxChars - 1)) + "…" : word;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function resolveMagickFont(style: ArtworkTypographyFontStyle): string {
  switch (style) {
    case "classic_serif":
      return "DejaVu-Serif-Bold";
    case "mono_street":
      return "DejaVu-Sans-Mono-Bold";
    case "comic_display":
    case "editorial_bold":
    default:
      return "DejaVu-Sans-Bold";
  }
}

export async function renderArtworkMasterExport(params: {
  sourceBuffer: Buffer;
  sourceMimeType?: string;
  format: "png" | "jpeg";
  targetResolution: "native" | "3000x3000";
  typography: ArtworkTypographySpec;
  cleanTextFree: boolean;
}): Promise<RenderedMasterExport> {
  const inspected = inspectCoverImageBuffer(params.sourceBuffer, {
    declaredMime: params.sourceMimeType,
  });
  if (!inspected.ok || !inspected.width || !inspected.height) {
    throw new Error(inspected.technicalErrors[0] || "Source artwork buffer failed inspection.");
  }

  const nativeWidth = inspected.width;
  const nativeHeight = inspected.height;
  const wants3000 = params.targetResolution === "3000x3000";
  const outWidth = wants3000 ? 3000 : nativeWidth;
  const outHeight = wants3000 ? 3000 : nativeHeight;
  const upscaled = wants3000 && (nativeWidth < 3000 || nativeHeight < 3000);
  const shouldCompositeTypography =
    !params.cleanTextFree &&
    Boolean(params.typography?.enabled) &&
    (Boolean(params.typography.releaseTitle?.trim()) ||
      Boolean(params.typography.artistName?.trim()) ||
      Boolean(params.typography.explicitAdvisory));

  // Fast path: native resolution, text-free, and source already matches requested format
  if (
    !wants3000 &&
    !shouldCompositeTypography &&
    ((params.format === "png" && inspected.format === "PNG") ||
      (params.format === "jpeg" && inspected.format === "JPEG"))
  ) {
    return {
      buffer: params.sourceBuffer,
      format: inspected.format,
      mimeType: inspected.format === "JPEG" ? "image/jpeg" : "image/png",
      ext: inspected.ext === ".jpg" ? ".jpg" : ".png",
      exportedWidth: nativeWidth,
      exportedHeight: nativeHeight,
      nativeWidth,
      nativeHeight,
      upscaled: false,
      sizeBytes: params.sourceBuffer.length,
      sha256: inspected.sha256!,
      textFree: true,
      typographyComposited: false,
    };
  }

  const inputFmt =
    inspected.format === "PNG" ? "png:-" : inspected.format === "WEBP" ? "webp:-" : "jpeg:-";
  const outputFmt = params.format === "jpeg" ? "jpeg:-" : "png:-";

  const args: string[] = [inputFmt];

  if (wants3000) {
    args.push(
      "-filter",
      "Lanczos",
      "-resize",
      "3000x3000^",
      "-gravity",
      "center",
      "-extent",
      "3000x3000"
    );
  }

  if (shouldCompositeTypography) {
    const typo = params.typography;
    const minDim = Math.min(outWidth, outHeight);
    const padX = Math.round(outWidth * 0.065);
    const padY = Math.round(outHeight * 0.065);
    const font = resolveMagickFont(typo.fontStyle);
    const textColor = sanitizeHexColor(typo.textColor, "#FFFFFF");
    const accentColor = sanitizeHexColor(typo.accentColor, "#FF1E1E");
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

    const alignGravity = (pos: "top" | "center" | "bottom") => {
      if (typo.alignment === "left") {
        return pos === "top" ? "NorthWest" : pos === "center" ? "West" : "SouthWest";
      }
      if (typo.alignment === "right") {
        return pos === "top" ? "NorthEast" : pos === "center" ? "East" : "SouthEast";
      }
      return pos === "top" ? "North" : pos === "center" ? "Center" : "South";
    };

    const scrimFill =
      typo.contrastMode === "scrim_light"
        ? "rgba(255,255,255,0.68)"
        : typo.contrastMode === "solid_strip"
        ? "rgba(8,8,10,0.92)"
        : typo.contrastMode === "scrim_dark"
        ? "rgba(8,8,10,0.56)"
        : null;

    if (scrimFill) {
      if (typo.position === "top") {
        args.push("-fill", scrimFill, "-draw", `rectangle 0,0 ${outWidth},${Math.round(outHeight * 0.28)}`);
      } else if (typo.position === "bottom") {
        args.push(
          "-fill",
          scrimFill,
          "-draw",
          `rectangle 0,${Math.round(outHeight * 0.7)} ${outWidth},${outHeight}`
        );
      } else if (typo.position === "split_top_bottom") {
        args.push("-fill", scrimFill, "-draw", `rectangle 0,0 ${outWidth},${Math.round(outHeight * 0.16)}`);
        args.push(
          "-fill",
          scrimFill,
          "-draw",
          `rectangle 0,${Math.round(outHeight * 0.78)} ${outWidth},${outHeight}`
        );
      } else if (typo.position === "center") {
        args.push(
          "-fill",
          scrimFill,
          "-draw",
          `rectangle 0,${Math.round(outHeight * 0.36)} ${outWidth},${Math.round(outHeight * 0.64)}`
        );
      }
    }

    const offsetX = typo.alignment === "center" ? 0 : padX;

    if (typo.position === "split_top_bottom") {
      if (displayArtist) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(artistFontSize),
          "-gravity",
          alignGravity("top"),
          "-fill",
          "rgba(0,0,0,0.65)",
          "-annotate",
          `+${offsetX + 2}+${padY + 2}`,
          escapeMagickText(displayArtist),
          "-fill",
          accentColor,
          "-annotate",
          `+${offsetX}+${padY}`,
          escapeMagickText(displayArtist)
        );
      }
      if (titleLines.length > 0) {
        titleLines.forEach((line, idx) => {
          const fromBottom =
            padY +
            (displaySubtitle ? subtitleFontSize + Math.round(minDim * 0.015) : 0) +
            (titleLines.length - 1 - idx) * Math.round(titleFontSize * 1.12);
          args.push(
            "-font",
            font,
            "-pointsize",
            String(titleFontSize),
            "-gravity",
            alignGravity("bottom"),
            "-fill",
            "rgba(0,0,0,0.65)",
            "-annotate",
            `+${offsetX + 3}+${Math.max(12, fromBottom - 3)}`,
            escapeMagickText(line),
            "-fill",
            textColor,
            "-annotate",
            `+${offsetX}+${fromBottom}`,
            escapeMagickText(line)
          );
        });
      }
      if (displaySubtitle) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(subtitleFontSize),
          "-gravity",
          alignGravity("bottom"),
          "-fill",
          textColor,
          "-annotate",
          `+${offsetX}+${padY}`,
          escapeMagickText(displaySubtitle)
        );
      }
    } else if (typo.position === "top") {
      let y = padY;
      if (displayArtist) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(artistFontSize),
          "-gravity",
          alignGravity("top"),
          "-fill",
          accentColor,
          "-annotate",
          `+${offsetX}+${y}`,
          escapeMagickText(displayArtist)
        );
        y += Math.round(artistFontSize * 1.35);
      }
      for (const line of titleLines) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(titleFontSize),
          "-gravity",
          alignGravity("top"),
          "-fill",
          "rgba(0,0,0,0.6)",
          "-annotate",
          `+${offsetX + 2}+${y + 2}`,
          escapeMagickText(line),
          "-fill",
          textColor,
          "-annotate",
          `+${offsetX}+${y}`,
          escapeMagickText(line)
        );
        y += Math.round(titleFontSize * 1.12);
      }
      if (displaySubtitle) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(subtitleFontSize),
          "-gravity",
          alignGravity("top"),
          "-fill",
          textColor,
          "-annotate",
          `+${offsetX}+${y + Math.round(minDim * 0.01)}`,
          escapeMagickText(displaySubtitle)
        );
      }
    } else if (typo.position === "center") {
      if (displayArtist) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(artistFontSize),
          "-gravity",
          alignGravity("center"),
          "-fill",
          accentColor,
          "-annotate",
          `+${offsetX}-${Math.round(titleFontSize * 0.95)}`,
          escapeMagickText(displayArtist)
        );
      }
      const combinedTitle = titleLines.join(" ");
      if (combinedTitle) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(titleFontSize),
          "-gravity",
          alignGravity("center"),
          "-fill",
          "rgba(0,0,0,0.65)",
          "-annotate",
          `+${offsetX + 2}+2`,
          escapeMagickText(combinedTitle),
          "-fill",
          textColor,
          "-annotate",
          `+${offsetX}+0`,
          escapeMagickText(combinedTitle)
        );
      }
      if (displaySubtitle) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(subtitleFontSize),
          "-gravity",
          alignGravity("center"),
          "-fill",
          textColor,
          "-annotate",
          `+${offsetX}+${Math.round(titleFontSize * 0.9)}`,
          escapeMagickText(displaySubtitle)
        );
      }
    } else {
      // bottom default
      let bottomCursor = padY;
      if (displaySubtitle) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(subtitleFontSize),
          "-gravity",
          alignGravity("bottom"),
          "-fill",
          textColor,
          "-annotate",
          `+${offsetX}+${bottomCursor}`,
          escapeMagickText(displaySubtitle)
        );
        bottomCursor += Math.round(subtitleFontSize * 1.45);
      }
      for (let idx = titleLines.length - 1; idx >= 0; idx--) {
        const line = titleLines[idx];
        args.push(
          "-font",
          font,
          "-pointsize",
          String(titleFontSize),
          "-gravity",
          alignGravity("bottom"),
          "-fill",
          "rgba(0,0,0,0.65)",
          "-annotate",
          `+${offsetX + 2}+${Math.max(4, bottomCursor - 2)}`,
          escapeMagickText(line),
          "-fill",
          textColor,
          "-annotate",
          `+${offsetX}+${bottomCursor}`,
          escapeMagickText(line)
        );
        bottomCursor += Math.round(titleFontSize * 1.12);
      }
      if (displayArtist) {
        args.push(
          "-font",
          font,
          "-pointsize",
          String(artistFontSize),
          "-gravity",
          alignGravity("bottom"),
          "-fill",
          accentColor,
          "-annotate",
          `+${offsetX}+${bottomCursor + Math.round(minDim * 0.008)}`,
          escapeMagickText(displayArtist)
        );
      }
    }

    if (typo.explicitAdvisory) {
      const boxW = Math.round(minDim * 0.145);
      const boxH = Math.round(boxW * 0.62);
      const margin = Math.round(minDim * 0.045);
      const bx2 = outWidth - margin;
      const by2 = outHeight - margin;
      const bx1 = bx2 - boxW;
      const by1 = by2 - boxH;
      const labelFont = Math.max(9, Math.round(boxH * 0.24));
      args.push(
        "-fill",
        "#09090B",
        "-stroke",
        "#FFFFFF",
        "-strokewidth",
        String(Math.max(2, Math.round(minDim * 0.0035))),
        "-draw",
        `rectangle ${bx1},${by1} ${bx2},${by2}`,
        "-stroke",
        "none",
        "-font",
        "DejaVu-Sans-Bold",
        "-gravity",
        "SouthEast",
        "-pointsize",
        String(labelFont),
        "-fill",
        "#FFFFFF",
        "-annotate",
        `+${margin + Math.round(boxW * 0.1)}+${margin + Math.round(boxH * 0.56)}`,
        "PARENTAL ADVISORY",
        "-pointsize",
        String(Math.max(8, Math.round(labelFont * 0.78))),
        "-annotate",
        `+${margin + Math.round(boxW * 0.14)}+${margin + Math.round(boxH * 0.2)}`,
        "EXPLICIT CONTENT"
      );
    }
  }

  if (params.format === "jpeg") {
    args.push("-quality", "95");
  }
  args.push(outputFmt);

  const outBuf = await runMagickConvert(args, params.sourceBuffer, 30_000);
  const outInspection = inspectCoverImageBuffer(outBuf, {
    declaredMime: params.format === "jpeg" ? "image/jpeg" : "image/png",
    maxBytes: 45 * 1024 * 1024,
  });
  if (!outInspection.ok || !outInspection.width || !outInspection.height || !outInspection.sha256) {
    throw new Error(
      outInspection.technicalErrors[0] || "Exported master image failed binary verification."
    );
  }

  return {
    buffer: outBuf,
    format: params.format === "jpeg" ? "JPEG" : "PNG",
    mimeType: params.format === "jpeg" ? "image/jpeg" : "image/png",
    ext: params.format === "jpeg" ? ".jpg" : ".png",
    exportedWidth: outInspection.width,
    exportedHeight: outInspection.height,
    nativeWidth,
    nativeHeight,
    upscaled,
    sizeBytes: outBuf.length,
    sha256: outInspection.sha256,
    textFree: !shouldCompositeTypography,
    typographyComposited: shouldCompositeTypography,
  };
}
