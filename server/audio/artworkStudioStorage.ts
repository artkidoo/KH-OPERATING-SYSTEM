import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { inspectCoverImageBuffer, type SupportedCoverImageExtension } from "./imageInspector";
import { compositeArtworkMasterWithSharp } from "./serverlessImageRenderer";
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
  rendererUsed?: "sharp_resvg" | "passthrough";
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
      rendererUsed: "passthrough",
    };
  }

  let renderedOut: { buffer: Buffer; width: number; height: number; sha256: string };
  try {
    renderedOut = await compositeArtworkMasterWithSharp({
      sourceBuffer: params.sourceBuffer,
      format: params.format,
      targetWidth: outWidth,
      targetHeight: outHeight,
      typography: shouldCompositeTypography
        ? {
            enabled: true,
            artistName: params.typography.artistName || "",
            releaseTitle: params.typography.releaseTitle || "",
            subtitle: params.typography.subtitle,
            explicitAdvisory: Boolean(params.typography.explicitAdvisory),
            position: params.typography.position || "bottom",
            alignment: params.typography.alignment || "center",
            fontStyle: params.typography.fontStyle || "editorial_bold",
            titleSizeScale: Number(params.typography.titleSizeScale || 1),
            artistSizeScale: Number(params.typography.artistSizeScale || 1),
            textColor: params.typography.textColor || "#FFFFFF",
            accentColor: params.typography.accentColor || "#FF1E1E",
            contrastMode: params.typography.contrastMode || "scrim_dark",
            uppercase: Boolean(params.typography.uppercase),
          }
        : null,
    });
  } catch (err: any) {
    const detail = err?.message || "Unexpected rendering failure";
    throw new Error(`Artwork render failed (${outWidth}x${outHeight} ${params.format.toUpperCase()}): ${detail}`);
  }

  const outBuf = renderedOut.buffer;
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
    rendererUsed: "sharp_resvg",
  };
}
