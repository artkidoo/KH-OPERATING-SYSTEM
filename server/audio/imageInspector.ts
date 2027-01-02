import crypto from "crypto";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { resolveWritableStorageDir } from "../config/runtime";
import { deleteObject, isObjectStorageConfigured, putObject } from "./objectStorageClient";

export type SupportedCoverImageExtension = ".png" | ".jpg" | ".webp";

export type ColorProfileClassification =
  | "srgb"
  | "rgb_untagged"
  | "non_srgb_icc"
  | "cmyk"
  | "grayscale"
  | "unknown";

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
  colorSpace?: "RGB" | "RGBA" | "CMYK" | "GRAYSCALE" | "INDEXED" | "UNKNOWN";
  colorProfileStatus?: ColorProfileClassification;
  iccProfileName?: string;
  meetsSquareMaster: boolean;
  warnings: string[];
  technicalErrors: string[];
}

const DEFAULT_MAX_COVER_BYTES = 25 * 1024 * 1024; // 25 MB

export function getCoverStorageDir(): string {
  return resolveWritableStorageDir("KEEDOHUB_COVER_DIR", ["storage", "release_covers"]);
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

function classifyIccBuffer(
  icc: Buffer,
  embeddedName?: string
): {
  colorSpace: "RGB" | "CMYK" | "GRAYSCALE" | "UNKNOWN";
  colorProfileStatus: ColorProfileClassification;
  iccProfileName?: string;
} {
  if (!Buffer.isBuffer(icc) || icc.length === 0) {
    return { colorSpace: "UNKNOWN", colorProfileStatus: "unknown", iccProfileName: embeddedName };
  }
  const asciiScan = icc.toString("latin1").toLowerCase();
  const nameLower = String(embeddedName || "").toLowerCase();
  if (asciiScan.includes("srgb") || asciiScan.includes("iec61966") || nameLower.includes("srgb")) {
    return { colorSpace: "RGB", colorProfileStatus: "srgb", iccProfileName: embeddedName || "sRGB" };
  }
  if (icc.length < 32) {
    return { colorSpace: "UNKNOWN", colorProfileStatus: "unknown", iccProfileName: embeddedName };
  }
  const colorSpaceTag = icc.subarray(16, 20).toString("ascii");

  let profileLabel = embeddedName || "";
  if (!profileLabel) {
    if (asciiScan.includes("iec61966") || asciiScan.includes("srgb")) profileLabel = "sRGB IEC61966-2.1";
    else if (asciiScan.includes("display p3") || asciiScan.includes("apple p3")) profileLabel = "Display P3";
    else if (asciiScan.includes("adobe rgb")) profileLabel = "Adobe RGB (1998)";
    else if (colorSpaceTag === "CMYK") profileLabel = "Embedded CMYK ICC";
  }

  if (colorSpaceTag === "CMYK" || asciiScan.includes("cmyk")) {
    return {
      colorSpace: "CMYK",
      colorProfileStatus: "cmyk",
      iccProfileName: profileLabel || "CMYK ICC Profile",
    };
  }
  if (colorSpaceTag === "GRAY") {
    return {
      colorSpace: "GRAYSCALE",
      colorProfileStatus: "grayscale",
      iccProfileName: profileLabel || "Grayscale ICC Profile",
    };
  }
  if (
    colorSpaceTag === "RGB " ||
    nameLower.includes("srgb") ||
    asciiScan.includes("srgb") ||
    asciiScan.includes("iec61966")
  ) {
    if (
      nameLower.includes("srgb") ||
      asciiScan.includes("srgb") ||
      asciiScan.includes("iec61966")
    ) {
      return {
        colorSpace: "RGB",
        colorProfileStatus: "srgb",
        iccProfileName: profileLabel || "sRGB",
      };
    }
    return {
      colorSpace: "RGB",
      colorProfileStatus: "non_srgb_icc",
      iccProfileName: profileLabel || "Non-sRGB RGB ICC",
    };
  }

  return { colorSpace: "UNKNOWN", colorProfileStatus: "unknown", iccProfileName: profileLabel || undefined };
}

function inspectPngColorProfile(buf: Buffer): {
  colorSpace: CoverImageInspectionResult["colorSpace"];
  colorProfileStatus: ColorProfileClassification;
  iccProfileName?: string;
} {
  if (buf.length < 33) {
    return { colorSpace: "UNKNOWN", colorProfileStatus: "unknown" };
  }
  const ihdrColorType = buf[25];
  let colorSpace: CoverImageInspectionResult["colorSpace"] =
    ihdrColorType === 0 || ihdrColorType === 4
      ? "GRAYSCALE"
      : ihdrColorType === 2
      ? "RGB"
      : ihdrColorType === 6
      ? "RGBA"
      : ihdrColorType === 3
      ? "INDEXED"
      : "UNKNOWN";

  if (colorSpace === "GRAYSCALE") {
    return { colorSpace, colorProfileStatus: "grayscale" };
  }

  let offset = 8;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const chunkType = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    const dataEnd = Math.min(buf.length, dataStart + length);

    if (chunkType === "sRGB") {
      return {
        colorSpace,
        colorProfileStatus: "srgb",
        iccProfileName: "sRGB (PNG sRGB chunk)",
      };
    }

    if (chunkType === "iCCP" && dataEnd > dataStart + 3) {
      const nullIdx = buf.indexOf(0x00, dataStart);
      if (nullIdx !== -1 && nullIdx + 2 < dataEnd) {
        const profileName = buf.subarray(dataStart, nullIdx).toString("latin1").trim();
        const compressed = buf.subarray(nullIdx + 2, dataEnd);
        try {
          const iccBuf = zlib.inflateSync(compressed);
          const classified = classifyIccBuffer(iccBuf, profileName);
          return {
            colorSpace:
              classified.colorSpace === "CMYK"
                ? "CMYK"
                : classified.colorSpace === "GRAYSCALE"
                ? "GRAYSCALE"
                : colorSpace,
            colorProfileStatus: classified.colorProfileStatus,
            iccProfileName: classified.iccProfileName || profileName,
          };
        } catch {
          const fallbackSrgb = profileName.toLowerCase().includes("srgb");
          return {
            colorSpace,
            colorProfileStatus: fallbackSrgb ? "srgb" : "non_srgb_icc",
            iccProfileName: profileName || undefined,
          };
        }
      }
    }

    if (chunkType === "IDAT" || chunkType === "IEND") break;
    const next = offset + 12 + length;
    if (next <= offset) break;
    offset = next;
  }

  return {
    colorSpace,
    colorProfileStatus:
      colorSpace === "RGB" || colorSpace === "RGBA" || colorSpace === "INDEXED"
        ? "rgb_untagged"
        : "unknown",
  };
}

function inspectJpegColorProfile(buf: Buffer): {
  colorSpace: CoverImageInspectionResult["colorSpace"];
  colorProfileStatus: ColorProfileClassification;
  iccProfileName?: string;
} {
  let offset = 2;
  let numComponents: number | undefined;
  const iccChunks: Array<{ seq: number; data: Buffer }> = [];

  while (offset + 3 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9 || marker === 0xda) break; // SOS / EOI
      offset += 2;
      continue;
    }
    if (offset + 4 >= buf.length) break;
    const segmentLen = buf.readUInt16BE(offset + 2);
    if (segmentLen < 2) break;
    const bodyStart = offset + 4;
    const bodyEnd = Math.min(buf.length, offset + 2 + segmentLen);

    if (marker === 0xe2 && bodyEnd - bodyStart > 14) {
      if (buf.subarray(bodyStart, bodyStart + 12).toString("ascii") === "ICC_PROFILE\0") {
        const seq = buf[bodyStart + 12];
        iccChunks.push({ seq, data: buf.subarray(bodyStart + 14, bodyEnd) });
      }
    }

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && bodyStart + 5 < bodyEnd) {
      numComponents = buf[bodyStart + 5];
    }

    offset += 2 + segmentLen;
  }

  if (numComponents === 4) {
    return {
      colorSpace: "CMYK",
      colorProfileStatus: "cmyk",
      iccProfileName: "JPEG 4-Channel CMYK",
    };
  }
  if (numComponents === 1) {
    return {
      colorSpace: "GRAYSCALE",
      colorProfileStatus: "grayscale",
    };
  }

  if (iccChunks.length > 0) {
    iccChunks.sort((a, b) => a.seq - b.seq);
    const mergedIcc = Buffer.concat(iccChunks.map((c) => c.data));
    const classified = classifyIccBuffer(mergedIcc);
    return {
      colorSpace:
        classified.colorSpace === "CMYK"
          ? "CMYK"
          : classified.colorSpace === "GRAYSCALE"
          ? "GRAYSCALE"
          : "RGB",
      colorProfileStatus: classified.colorProfileStatus,
      iccProfileName: classified.iccProfileName,
    };
  }

  if (numComponents === 3) {
    return {
      colorSpace: "RGB",
      colorProfileStatus: "rgb_untagged",
    };
  }
  return { colorSpace: "UNKNOWN", colorProfileStatus: "unknown" };
}

function inspectWebpColorProfile(buf: Buffer): {
  colorSpace: CoverImageInspectionResult["colorSpace"];
  colorProfileStatus: ColorProfileClassification;
  iccProfileName?: string;
} {
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(buf.length, dataStart + chunkSize);
    if (chunkId === "ICCP" && dataEnd > dataStart + 32) {
      const classified = classifyIccBuffer(buf.subarray(dataStart, dataEnd));
      return {
        colorSpace: classified.colorSpace === "UNKNOWN" ? "RGB" : classified.colorSpace,
        colorProfileStatus: classified.colorProfileStatus,
        iccProfileName: classified.iccProfileName,
      };
    }
    const next = dataStart + chunkSize + (chunkSize % 2);
    if (next <= offset) break;
    offset = next;
  }
  return { colorSpace: "RGB", colorProfileStatus: "rgb_untagged" };
}

export const MAX_REFERENCE_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_REFERENCE_BASE64_CHARS = Math.ceil(MAX_REFERENCE_IMAGE_BYTES / 3) * 4;

export function normalizeDeclaredImageMime(raw?: string | null): string {
  const base = String(raw || "")
    .trim()
    .toLowerCase()
    .split(";")[0]
    .trim();
  if (base === "image/jpg") return "image/jpeg";
  return base;
}

export function validateStrictBase64Payload(
  rawBase64: string,
  maxBytes = MAX_REFERENCE_IMAGE_BYTES
): { ok: true; buffer: Buffer } | { ok: false; error: string } {
  const cleaned = String(rawBase64 || "").replace(/\s+/g, "");
  if (!cleaned) {
    return { ok: false, error: "Reference image payload is empty." };
  }
  if (cleaned.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    return { ok: false, error: "Reference image contains malformed base64 data." };
  }
  const padding = cleaned.endsWith("==") ? 2 : cleaned.endsWith("=") ? 1 : 0;
  const decodedByteLen = (cleaned.length / 4) * 3 - padding;
  const maxMb = Math.round(maxBytes / (1024 * 1024));
  if (decodedByteLen <= 0) {
    return { ok: false, error: "Reference image payload is empty." };
  }
  if (decodedByteLen > maxBytes || cleaned.length > Math.ceil(maxBytes / 3) * 4) {
    return { ok: false, error: `Reference image exceeds the ${maxMb} MB upload limit.` };
  }
  const buffer = Buffer.from(cleaned, "base64");
  if (!buffer.length) {
    return { ok: false, error: "Reference image payload is empty." };
  }
  if (buffer.length > maxBytes) {
    return { ok: false, error: `Reference image exceeds the ${maxMb} MB upload limit.` };
  }
  return { ok: true, buffer };
}

export function parseAndValidateReferenceImageDataUrl(
  raw: unknown,
  maxBytes = MAX_REFERENCE_IMAGE_BYTES
):
  | {
      ok: true;
      buffer: Buffer;
      declaredMime: "image/png" | "image/jpeg" | "image/webp";
      inspection: CoverImageInspectionResult;
    }
  | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return {
      ok: false,
      error: "Reference image must be a base64 data URL (PNG, JPEG, or WebP).",
    };
  }
  const trimmed = raw.trim();
  const match = /^data:([^;,]+);base64,(.*)$/is.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: "Reference image must be a valid base64 data URL (PNG, JPEG, or WebP).",
    };
  }
  const declaredMime = normalizeDeclaredImageMime(match[1]);
  if (declaredMime.includes("svg")) {
    return {
      ok: false,
      error: "SVG reference uploads are not permitted. Upload PNG, JPEG, or WebP.",
    };
  }
  if (
    declaredMime !== "image/png" &&
    declaredMime !== "image/jpeg" &&
    declaredMime !== "image/webp"
  ) {
    return {
      ok: false,
      error: "Unsupported image MIME type. Upload PNG, JPEG, or WebP.",
    };
  }
  const decoded = validateStrictBase64Payload(match[2], maxBytes);
  if (decoded.ok === false) {
    return { ok: false, error: decoded.error };
  }
  const inspected = inspectCoverImageBuffer(decoded.buffer, {
    maxBytes,
    declaredMime,
  });
  if (!inspected.ok || !inspected.ext || !inspected.mimeType) {
    return {
      ok: false,
      error:
        inspected.technicalErrors?.[0] ||
        "Reference image failed security and format validation.",
    };
  }
  return {
    ok: true,
    buffer: decoded.buffer,
    declaredMime,
    inspection: inspected,
  };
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
  const declaredMime = normalizeDeclaredImageMime(match[1]);
  if (declaredMime === "image/svg+xml") {
    return {
      ok: false,
      error: "SVG cover artwork is blocked for release security. Upload a PNG, JPEG, or WEBP image.",
    };
  }
  try {
    const cleanB64 = match[2].replace(/\s+/g, "");
    if (!cleanB64 || cleanB64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanB64)) {
      return { ok: false, error: "Cover artwork contains malformed base64 data." };
    }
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
  let colorMeta: {
    colorSpace?: CoverImageInspectionResult["colorSpace"];
    colorProfileStatus?: ColorProfileClassification;
    iccProfileName?: string;
  } = {};

  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    format = "PNG";
    ext = ".png";
    mimeType = "image/png";
    dims = parsePngDimensions(buf);
    colorMeta = inspectPngColorProfile(buf);
  } else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    format = "JPEG";
    ext = ".jpg";
    mimeType = "image/jpeg";
    dims = parseJpegDimensions(buf);
    colorMeta = inspectJpegColorProfile(buf);
  } else if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    format = "WEBP";
    ext = ".webp";
    mimeType = "image/webp";
    dims = parseWebpDimensions(buf);
    colorMeta = inspectWebpColorProfile(buf);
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

  if (options.declaredMime) {
    const normalizedDeclared = normalizeDeclaredImageMime(options.declaredMime);
    if (
      (normalizedDeclared === "image/png" ||
        normalizedDeclared === "image/jpeg" ||
        normalizedDeclared === "image/webp") &&
      normalizedDeclared !== mimeType
    ) {
      technicalErrors.push(
        `MIME type mismatch: uploaded file declared as ${normalizedDeclared} does not match detected ${mimeType} signature.`
      );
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

  if (colorMeta.colorProfileStatus === "cmyk") {
    warnings.push("Artwork uses CMYK color space. Distributors require RGB/sRGB artwork.");
  } else if (colorMeta.colorProfileStatus === "non_srgb_icc") {
    warnings.push(
      `Artwork embeds a non-sRGB ICC profile (${colorMeta.iccProfileName || "wide gamut"}); convert to sRGB before distribution.`
    );
  } else if (colorMeta.colorProfileStatus === "grayscale") {
    warnings.push("Artwork is encoded in grayscale rather than RGB/sRGB.");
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
    colorSpace: colorMeta.colorSpace,
    colorProfileStatus: colorMeta.colorProfileStatus,
    iccProfileName: colorMeta.iccProfileName,
    meetsSquareMaster,
    warnings,
    technicalErrors,
  };
}

export function inspectStoredCoverFile(
  storageKeyOrUrl?: string | null,
  expectedSha256?: string
): (CoverImageInspectionResult & { fileExists: boolean; sha256Matches?: boolean }) | null {
  if (!storageKeyOrUrl || typeof storageKeyOrUrl !== "string") return null;
  let candidate = storageKeyOrUrl.trim();
  if (candidate.startsWith("/uploads/covers/")) {
    candidate = candidate.slice("/uploads/covers/".length);
  }
  const fullPath = resolveStoredCoverPath(candidate);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return {
      ok: false,
      fileExists: false,
      sizeBytes: 0,
      meetsSquareMaster: false,
      warnings: [],
      technicalErrors: ["Cover artwork file is missing from cover storage."],
    };
  }
  try {
    const buf = fs.readFileSync(fullPath);
    const inspected = inspectCoverImageBuffer(buf);
    const sha256Matches =
      expectedSha256 && inspected.sha256 ? inspected.sha256 === expectedSha256 : undefined;
    if (sha256Matches === false) {
      inspected.technicalErrors.push("Stored cover artwork SHA-256 hash does not match upload record.");
      inspected.ok = false;
    }
    return {
      ...inspected,
      fileExists: true,
      sha256Matches,
    };
  } catch (err: any) {
    return {
      ok: false,
      fileExists: true,
      sizeBytes: 0,
      meetsSquareMaster: false,
      warnings: [],
      technicalErrors: [err?.message || "Unable to read stored cover artwork file."],
    };
  }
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

export async function storeCoverImageDurable(params: {
  workspaceId: string;
  releaseId: string;
  ext: SupportedCoverImageExtension;
  buffer: Buffer;
  contentType?: string;
}): Promise<{
  fileName: string;
  publicPath: string;
  storageKey: string;
  sha256: string;
  sizeBytes: number;
  driver: "posix" | "s3_compatible";
}> {
  if (!isObjectStorageConfigured()) {
    const local = storeCoverImageBuffer(params);
    return { ...local, driver: "posix" };
  }

  const safeWs = String(params.workspaceId || "ws").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const safeRel = String(params.releaseId || "rel").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const rand = crypto.randomBytes(12).toString("hex");
  const fileName = `${safeWs}_${safeRel}_${rand}${params.ext}`;
  const contentType =
    params.contentType ||
    (params.ext === ".png" ? "image/png" : params.ext === ".webp" ? "image/webp" : "image/jpeg");

  await putObject({
    key: fileName,
    buffer: params.buffer,
    contentType,
    cacheControl: "private, max-age=86400, immutable",
  });

  return {
    fileName,
    publicPath: `/uploads/covers/${fileName}`,
    storageKey: fileName,
    sha256: crypto.createHash("sha256").update(params.buffer).digest("hex"),
    sizeBytes: params.buffer.length,
    driver: "s3_compatible",
  };
}

export function resolveStoredCoverPath(fileName: string): string | null {
  if (!fileName || typeof fileName !== "string") return null;
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp|mp4)$/i.test(fileName)) return null;
  const dir = ensureCoverStorageDir();
  const resolved = path.resolve(dir, fileName);
  if (!resolved.startsWith(dir + path.sep)) return null;
  return resolved;
}

type CoverDeleteQueueHook = (entry: {
  kind: "cover";
  storageKey: string;
  error?: string;
}) => void;

let coverDeleteQueueHook: CoverDeleteQueueHook | null = null;

export function setCoverDeleteQueueHook(hook: CoverDeleteQueueHook | null): void {
  coverDeleteQueueHook = hook;
}

export async function deleteStoredCoverDurable(storageKey?: string | null): Promise<{
  deletedLocal: boolean;
  remoteAttempted: boolean;
  remoteOk: boolean;
  error?: string;
}> {
  if (!storageKey) return { deletedLocal: false, remoteAttempted: false, remoteOk: true };
  let deletedLocal = false;
  let remoteAttempted = false;
  let remoteOk = true;
  let error: string | undefined;

  const fullPath = resolveStoredCoverPath(storageKey);
  if (fullPath) {
    try {
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
        deletedLocal = true;
      }
    } catch {
      /* ignore local unlink failure */
    }
  }

  if (isObjectStorageConfigured() && /^[a-zA-Z0-9_-]+\.(png|jpg|webp|mp4)$/i.test(storageKey)) {
    remoteAttempted = true;
    try {
      const res = await deleteObject({ key: storageKey });
      remoteOk = res.ok;
      if (!res.ok) {
        error = `R2 DELETE returned HTTP ${res.status}`;
      }
    } catch (err) {
      remoteOk = false;
      error = (err as Error)?.message || "Object storage cover delete failed";
      console.warn("[ImageInspector] Remote cover delete failed:", error);
    }
    if (!remoteOk) {
      coverDeleteQueueHook?.({ kind: "cover", storageKey, error });
    }
  }

  return { deletedLocal, remoteAttempted, remoteOk, ...(error ? { error } : {}) };
}

export function deleteStoredCoverFile(storageKey?: string | null): boolean {
  if (!storageKey) return false;
  let deletedLocal = false;
  const fullPath = resolveStoredCoverPath(storageKey);
  if (fullPath) {
    try {
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
        deletedLocal = true;
      }
    } catch {
      /* ignore local unlink failure */
    }
  }
  if (isObjectStorageConfigured() && /^[a-zA-Z0-9_-]+\.(png|jpg|webp|mp4)$/i.test(storageKey)) {
    if (coverDeleteQueueHook) {
      coverDeleteQueueHook({ kind: "cover", storageKey });
      return deletedLocal;
    }
    void deleteObject({ key: storageKey }).catch((err) => {
      console.warn("[ImageInspector] Async remote cover delete failed:", (err as Error)?.message);
    });
    return false;
  }
  return deletedLocal;
}
