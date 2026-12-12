import crypto from "crypto";
import fs from "fs";
import path from "path";

export type SupportedCoverImageExtension = ".png" | ".jpg" | ".webp";

export interface CoverImageInspectionResult {
  ok: boolean;
  format?: "PNG" | "JPEG" | "WEBP";
  ext?: SupportedCoverImageExtension;
  mimeType?: "image/png" | "image/jpeg" | "image/webp";
  width?: number;
  height?: number;
  aspectRatio?: number;
  sizeBytes: number;
  sha256?: string;
  meetsSquareMaster: boolean;
  warnings: string[];
  technicalErrors: string[];
}

const DEFAULT_MAX_COVER_BYTES = 25 * 1024 * 1024; // 25 MB

export function getCoverStorageDir(): string {
  const custom = process.env.KEEDOHUB_COVER_DIR?.trim();
  if (custom) return path.resolve(custom);
  return path.resolve(process.cwd(), "storage", "release_covers");
}

export function ensureCoverStorageDir(): string {
  const dir = getCoverStorageDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function isDisguisedMarkupOrSvg(buf: Buffer): boolean {
  const head = buf
    .subarray(0, Math.min(buf.length, 512))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  return (
    head.startsWith("<svg") ||
    head.startsWith("<html") ||
    head.startsWith("<!doctype") ||
    head.startsWith("<?xml") ||
    head.startsWith("<script") ||
    head.includes("<svg") ||
    head.includes("<script")
  );
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, IHDR starts at byte 8 (len=4, type="IHDR" at 12..15)
  if (buf.length < 24) return null;
  if (
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  ) {
    return null;
  }
  const chunkType = buf.subarray(12, 16).toString("ascii");
  if (chunkType !== "IHDR") return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 3 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // Standalone markers without length
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break;
      offset += 2;
      continue;
    }
    if (offset + 4 >= buf.length) break;
    const segmentLen = buf.readUInt16BE(offset + 2);
    if (segmentLen < 2) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof) {
      if (offset + 9 >= buf.length) return null;
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      if (width <= 0 || height <= 0) return null;
      return { width, height };
    }
    offset += 2 + segmentLen;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  if (
    buf.subarray(0, 4).toString("ascii") !== "RIFF" ||
    buf.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    return null;
  }
  const chunkHeader = buf.subarray(12, 16).toString("ascii");
  if (chunkHeader === "VP8 " && buf.length >= 30) {
    // Keyframe start code 9D 01 2A at offset 23..25
    if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      if (width > 0 && height > 0) return { width, height };
    }
  } else if (chunkHeader === "VP8L" && buf.length >= 25) {
    // Signature byte 0x2F at offset 20
    if (buf[20] === 0x2f) {
      const b1 = buf[21];
      const b2 = buf[22];
      const b3 = buf[23];
      const b4 = buf[24];
      const width = 1 + (((b2 & 0x3f) << 8) | b1);
      const height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
      if (width > 0 && height > 0) return { width, height };
    }
  } else if (chunkHeader === "VP8X" && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    if (width > 0 && height > 0) return { width, height };
  }
  return null;
}

export function decodeCoverDataUri(raw: string):
  | { ok: true; buffer: Buffer; declaredMime: string }
  | { ok: false; error: string } {
  const trimmed = String(raw || "").trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: "Cover artwork must be a base64-encoded PNG, JPEG, or WEBP image.",
    };
  }
  const declaredMime = match[1].toLowerCase();
  if (declaredMime === "image/svg+xml") {
    return {
      ok: false,
      error: "SVG cover artwork is blocked for release security. Upload a PNG, JPEG, or WEBP image.",
    };
  }
  try {
    const cleanB64 = match[2].replace(/\s+/g, "");
    const buffer = Buffer.from(cleanB64, "base64");
    if (!buffer.length) {
      return { ok: false, error: "Uploaded cover image payload is empty." };
    }
    return { ok: true, buffer, declaredMime };
  } catch {
    return { ok: false, error: "Unable to decode cover image base64 payload." };
  }
}

export function inspectCoverImageBuffer(
  buf: Buffer,
  options: { maxBytes?: number; declaredMime?: string } = {}
): CoverImageInspectionResult {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_COVER_BYTES;
  const technicalErrors: string[] = [];
  const warnings: string[] = [];

  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return {
      ok: false,
      sizeBytes: 0,
      meetsSquareMaster: false,
      warnings,
      technicalErrors: ["Uploaded cover image is empty."],
    };
  }

  if (buf.length > maxBytes) {
    return {
      ok: false,
      sizeBytes: buf.length,
      meetsSquareMaster: false,
      warnings,
      technicalErrors: [
        `Cover image exceeds maximum upload size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      ],
    };
  }

  if (options.declaredMime && options.declaredMime.toLowerCase().includes("svg")) {
    return {
      ok: false,
      sizeBytes: buf.length,
      meetsSquareMaster: false,
      warnings,
      technicalErrors: ["SVG files are not supported for release covers. Use PNG, JPEG, or WEBP."],
    };
  }

  if (isDisguisedMarkupOrSvg(buf)) {
    return {
      ok: false,
      sizeBytes: buf.length,
      meetsSquareMaster: false,
      warnings,
      technicalErrors: ["Rejected image: markup/SVG signatures are not permitted in cover uploads."],
    };
  }

  let format: "PNG" | "JPEG" | "WEBP" | undefined;
  let ext: SupportedCoverImageExtension | undefined;
  let mimeType: "image/png" | "image/jpeg" | "image/webp" | undefined;
  let dims: { width: number; height: number } | null = null;

  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    format = "PNG";
    ext = ".png";
    mimeType = "image/png";
    dims = parsePngDimensions(buf);
  } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    format = "JPEG";
    ext = ".jpg";
    mimeType = "image/jpeg";
    dims = parseJpegDimensions(buf);
  } else if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    format = "WEBP";
    ext = ".webp";
    mimeType = "image/webp";
    dims = parseWebpDimensions(buf);
  }

  if (!format || !ext || !mimeType) {
    technicalErrors.push("Unsupported or corrupted image signature. Upload a valid PNG, JPEG, or WEBP artwork file.");
    return {
      ok: false,
      sizeBytes: buf.length,
      meetsSquareMaster: false,
      warnings,
      technicalErrors,
    };
  }

  if (!dims) {
    technicalErrors.push(`Could not verify valid ${format} pixel dimensions from image header.`);
    return {
      ok: false,
      format,
      ext,
      mimeType,
      sizeBytes: buf.length,
      meetsSquareMaster: false,
      warnings,
      technicalErrors,
    };
  }

  const { width, height } = dims;
  if (width < 200 || height < 200) {
    technicalErrors.push(
      `Artwork dimensions (${width}×${height}px) are too small for release usage (minimum 200×200px required).`
    );
    return {
      ok: false,
      format,
      ext,
      mimeType,
      width,
      height,
      aspectRatio: Number((width / height).toFixed(3)),
      sizeBytes: buf.length,
      meetsSquareMaster: false,
      warnings,
      technicalErrors,
    };
  }

  const aspectRatio = Number((width / height).toFixed(3));
  const isSquare = Math.abs(width / height - 1) <= 0.03;
  if (!isSquare) {
    warnings.push(
      `Aspect ratio is ${width}×${height}px (not 1:1 square). Streaming stores may crop non-square cover art.`
    );
  }

  if (width < 3000 || height < 3000) {
    warnings.push(
      `Resolution is ${width}×${height}px. Streaming DSPs (Spotify, Apple Music) recommend 3000×3000px square master artwork.`
    );
  }
  if (width < 1000 || height < 1000) {
    warnings.push(
      "Resolution is below 1000px wide; consider replacing with a higher-resolution master before final distribution."
    );
  }

  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const meetsSquareMaster = isSquare && width >= 3000 && height >= 3000;

  return {
    ok: true,
    format,
    ext,
    mimeType,
    width,
    height,
    aspectRatio,
    sizeBytes: buf.length,
    sha256,
    meetsSquareMaster,
    warnings,
    technicalErrors,
  };
}

export function storeCoverImageBuffer(params: {
  workspaceId: string;
  releaseId: string;
  ext: SupportedCoverImageExtension;
  buffer: Buffer;
}): {
  fileName: string;
  publicPath: string;
  storageKey: string;
  sha256: string;
  sizeBytes: number;
} {
  const dir = ensureCoverStorageDir();
  const safeWs = String(params.workspaceId || "ws").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const safeRel = String(params.releaseId || "rel").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const rand = crypto.randomBytes(12).toString("hex");
  const fileName = `${safeWs}_${safeRel}_${rand}${params.ext}`;
  const fullPath = path.resolve(dir, fileName);
  if (!fullPath.startsWith(dir + path.sep)) {
    throw new Error("Invalid cover storage path");
  }
  const tmpPath = path.resolve(dir, `.${fileName}.${process.pid}.${Date.now()}.tmp`);
  try {
    fs.writeFileSync(tmpPath, params.buffer);
    fs.renameSync(tmpPath, fullPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      /* ignore */
    }
    throw err;
  }

  return {
    fileName,
    publicPath: `/uploads/covers/${fileName}`,
    storageKey: fileName,
    sha256: crypto.createHash("sha256").update(params.buffer).digest("hex"),
    sizeBytes: params.buffer.length,
  };
}

export function resolveStoredCoverPath(fileName: string): string | null {
  if (!fileName || typeof fileName !== "string") return null;
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/i.test(fileName)) return null;
  const dir = ensureCoverStorageDir();
  const resolved = path.resolve(dir, fileName);
  if (!resolved.startsWith(dir + path.sep)) return null;
  return resolved;
}

export function deleteStoredCoverFile(storageKey?: string | null): boolean {
  if (!storageKey) return false;
  const fullPath = resolveStoredCoverPath(storageKey);
  if (!fullPath) return false;
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
