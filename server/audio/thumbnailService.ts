import crypto from "crypto";
import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import sharp from "sharp";

const execFileAsync = promisify(execFile);

export type ThumbnailVariant = "thumb" | "card";

const VARIANT_CONFIG: Record<ThumbnailVariant, { maxDim: number; quality: number }> = {
  thumb: { maxDim: 420, quality: 74 },
  card: { maxDim: 640, quality: 78 },
};

const MAX_CACHE_ENTRIES = 120;
const MAX_CACHE_BYTES = 16 * 1024 * 1024; // 16 MB in-memory cap
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

interface CacheEntry {
  buffer: Buffer;
  mimeType: "image/jpeg";
  size: number;
}

const thumbCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<Buffer | null>>();
let totalCacheBytes = 0;
let convertAvailable: boolean | null = null;

export function parseThumbnailVariant(rawQuery: Record<string, unknown> | undefined): ThumbnailVariant | null {
  if (!rawQuery) return null;
  const variant = String(rawQuery.variant || "").trim().toLowerCase();
  if (variant === "thumb" || variant === "thumbnail") return "thumb";
  if (variant === "card") return "card";
  const wRaw = rawQuery.w;
  if (wRaw !== undefined && wRaw !== null && wRaw !== "") {
    const w = Number(wRaw);
    if (Number.isFinite(w) && w > 0 && w <= 480) return "thumb";
    if (Number.isFinite(w) && w > 480 && w <= 720) return "card";
  }
  return null;
}

function getFromCache(key: string): Buffer | null {
  const hit = thumbCache.get(key);
  if (!hit) return null;
  // Refresh LRU order
  thumbCache.delete(key);
  thumbCache.set(key, hit);
  return hit.buffer;
}

function setInCache(key: string, buffer: Buffer): void {
  if (buffer.length > 2 * 1024 * 1024) return; // Don't cache unexpectedly huge derivatives
  const existing = thumbCache.get(key);
  if (existing) {
    totalCacheBytes -= existing.size;
    thumbCache.delete(key);
  }
  while (
    thumbCache.size >= MAX_CACHE_ENTRIES ||
    (totalCacheBytes + buffer.length > MAX_CACHE_BYTES && thumbCache.size > 0)
  ) {
    const oldestKey = thumbCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = thumbCache.get(oldestKey);
    if (oldest) totalCacheBytes -= oldest.size;
    thumbCache.delete(oldestKey);
  }
  thumbCache.set(key, { buffer, mimeType: "image/jpeg", size: buffer.length });
  totalCacheBytes += buffer.length;
}

async function hasImageMagick(): Promise<boolean> {
  if (convertAvailable !== null) return convertAvailable;
  try {
    await execFileAsync("convert", ["-version"], { timeout: 3000 });
    convertAvailable = true;
  } catch {
    convertAvailable = false;
  }
  return convertAvailable;
}

function extForMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return ".jpg";
  if (lower.includes("webp")) return ".webp";
  return ".png";
}

async function deriveWithSharp(sourceBuffer: Buffer, variant: ThumbnailVariant): Promise<Buffer | null> {
  const cfg = VARIANT_CONFIG[variant];
  try {
    const outBuf = await sharp(sourceBuffer, { failOn: "none" })
      .rotate()
      .resize(cfg.maxDim, cfg.maxDim, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#0B0B0E" })
      .jpeg({ quality: cfg.quality, progressive: true, mozjpeg: true })
      .toBuffer();
    if (outBuf.length > 0 && outBuf.length < sourceBuffer.length) {
      return outBuf;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Produces a lightweight progressive JPEG thumbnail derivative using sharp (or ImageMagick `convert`
 * when present) without altering or deleting the source image. Falls back cleanly to null
 * if conversion cannot reduce size so callers can serve the original bytes safely.
 */
export async function generateThumbnailDerivative(params: {
  sourceBuffer: Buffer;
  sourceMimeType: string;
  cacheKey: string;
  variant: ThumbnailVariant;
}): Promise<{ buffer: Buffer; mimeType: string; isDerivative: boolean; cacheHit: boolean }> {
  const { sourceBuffer, sourceMimeType, cacheKey, variant } = params;
  const fallback = {
    buffer: sourceBuffer,
    mimeType: sourceMimeType,
    isDerivative: false,
    cacheHit: false,
  };

  if (!Buffer.isBuffer(sourceBuffer) || sourceBuffer.length === 0) return fallback;
  if (sourceBuffer.length > MAX_SOURCE_BYTES) return fallback;
  if (sourceBuffer.length <= 28 * 1024 && sourceMimeType.toLowerCase().includes("jpeg")) {
    // Already compact JPEG — skip unnecessary re-encoding
    return fallback;
  }
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(sourceMimeType)) {
    return fallback;
  }

  const sha = crypto.createHash("sha1").update(sourceBuffer).digest("hex").slice(0, 12);
  const fullKey = `${variant}:${cacheKey}:${sha}`;
  const cached = getFromCache(fullKey);
  if (cached) {
    return {
      buffer: cached,
      mimeType: "image/jpeg",
      isDerivative: true,
      cacheHit: true,
    };
  }

  let pending = inFlight.get(fullKey);
  if (!pending) {
    const cfg = VARIANT_CONFIG[variant];
    pending = (async () => {
      // Fast serverless path via sharp first
      const sharpBuf = await deriveWithSharp(sourceBuffer, variant);
      if (sharpBuf) {
        setInCache(fullKey, sharpBuf);
        return sharpBuf;
      }

      if (!(await hasImageMagick())) return null;

      const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "kh-thumb-"));
      const srcPath = path.join(tmpDir, `src${extForMime(sourceMimeType)}`);
      const dstPath = path.join(tmpDir, "out.jpg");
      try {
        await fs.promises.writeFile(srcPath, sourceBuffer);
        await execFileAsync(
          "convert",
          [
            srcPath,
            "-auto-orient",
            "-resize",
            `${cfg.maxDim}x${cfg.maxDim}>`,
            "-background",
            "#0B0B0E",
            "-flatten",
            "-strip",
            "-interlace",
            "Plane",
            "-quality",
            String(cfg.quality),
            dstPath,
          ],
          { timeout: 10000 }
        );
        const outBuf = await fs.promises.readFile(dstPath);
        if (outBuf.length > 0 && outBuf.length < sourceBuffer.length) {
          setInCache(fullKey, outBuf);
          return outBuf;
        }
        return null;
      } catch {
        return null;
      } finally {
        await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    })();
    inFlight.set(fullKey, pending);
    pending.finally(() => {
      inFlight.delete(fullKey);
    });
  }

  const derived = await pending;
  if (!derived) return fallback;
  return {
    buffer: derived,
    mimeType: "image/jpeg",
    isDerivative: true,
    cacheHit: false,
  };
}

export function clearThumbnailCache(): void {
  thumbCache.clear();
  inFlight.clear();
  totalCacheBytes = 0;
}
