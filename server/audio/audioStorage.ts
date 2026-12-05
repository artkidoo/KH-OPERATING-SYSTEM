import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Request, Response } from "express";

export type SupportedAudioExtension = ".mp3" | ".wav" | ".flac" | ".m4a" | ".aac";

interface AudioFormatSpec {
  ext: SupportedAudioExtension;
  canonicalMime: string;
  allowedMimes: string[];
  formatLabel: string;
}

const AUDIO_FORMAT_SPECS: Record<SupportedAudioExtension, AudioFormatSpec> = {
  ".mp3": {
    ext: ".mp3",
    canonicalMime: "audio/mpeg",
    allowedMimes: ["audio/mpeg", "audio/mp3", "application/octet-stream"],
    formatLabel: "MP3",
  },
  ".wav": {
    ext: ".wav",
    canonicalMime: "audio/wav",
    allowedMimes: ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave", "application/octet-stream"],
    formatLabel: "WAV",
  },
  ".flac": {
    ext: ".flac",
    canonicalMime: "audio/flac",
    allowedMimes: ["audio/flac", "audio/x-flac", "application/octet-stream"],
    formatLabel: "FLAC",
  },
  ".m4a": {
    ext: ".m4a",
    canonicalMime: "audio/mp4",
    allowedMimes: ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "application/octet-stream"],
    formatLabel: "M4A",
  },
  ".aac": {
    ext: ".aac",
    canonicalMime: "audio/aac",
    allowedMimes: ["audio/aac", "audio/x-aac", "audio/mp4", "audio/aacp", "application/octet-stream"],
    formatLabel: "AAC",
  },
};

import { isStrongSecret } from "../config/productionConfig";

let devTestEphemeralSecret: string | null = null;

export class AudioSigningConfigurationError extends Error {
  constructor(message = "Audio signing secret is missing or too weak for production.") {
    super(message);
    this.name = "AudioSigningConfigurationError";
  }
}

export function hasDurableAudioSigningSecret(env: NodeJS.ProcessEnv = process.env): boolean {
  const configured =
    env.KEEDOHUB_AUDIO_SIGNING_SECRET?.trim() ||
    env.SESSION_SECRET?.trim() ||
    "";
  return isStrongSecret(configured, 32);
}

function getAudioSigningSecret(): string {
  const configured =
    process.env.KEEDOHUB_AUDIO_SIGNING_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    "";
  const isProd = (process.env.NODE_ENV || "").toLowerCase().trim() === "production";

  if (configured) {
    if (!isProd || isStrongSecret(configured, 32)) {
      return configured;
    }
    throw new AudioSigningConfigurationError(
      "Configured KEEDOHUB_AUDIO_SIGNING_SECRET / SESSION_SECRET is too weak in production (minimum 32 non-placeholder characters)."
    );
  }

  if (isProd) {
    throw new AudioSigningConfigurationError(
      "KEEDOHUB_AUDIO_SIGNING_SECRET (or SESSION_SECRET fallback, >= 32 chars) must be configured in production."
    );
  }

  if (!devTestEphemeralSecret) {
    devTestEphemeralSecret = crypto.randomBytes(32).toString("hex");
  }
  return devTestEphemeralSecret;
}

export function getPrivateAudioDir(): string {
  const customDir = process.env.KEEDOHUB_PRIVATE_AUDIO_DIR?.trim();
  if (customDir) {
    return path.resolve(customDir);
  }
  return path.resolve(process.cwd(), "storage", "private_audio");
}

export function ensurePrivateAudioDir(): string {
  const dir = getPrivateAudioDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getAudioStorageReadiness(): {
  ok: boolean;
  storageDir: string;
  writable: boolean;
  configuredSecret: boolean;
  details?: string;
} {
  const storageDir = getPrivateAudioDir();
  const configuredSecret = hasDurableAudioSigningSecret();
  try {
    ensurePrivateAudioDir();
    fs.accessSync(storageDir, fs.constants.R_OK | fs.constants.W_OK);
    return {
      ok: true,
      storageDir,
      writable: true,
      configuredSecret,
      details: configuredSecret
        ? "Private audio storage writable with durable signing secret"
        : "Private audio storage writable (ephemeral signing secret)",
    };
  } catch (err: any) {
    return {
      ok: false,
      storageDir,
      writable: false,
      configuredSecret,
      details: err?.message || "Private audio storage directory is not writable",
    };
  }
}

export function sanitizeAudioFileName(rawName: string): string {
  const base = path.basename(String(rawName || "").trim()).replace(/[\x00-\x1f<>:"/\\|?*]+/g, "_");
  return base.slice(0, 180) || "master_audio";
}

export function parseAudioUploadMeta(
  fileName: string,
  declaredMime?: string
):
  | { ok: true; ext: SupportedAudioExtension; canonicalMime: string; formatLabel: string; safeName: string }
  | { ok: false; error: string } {
  const safeName = sanitizeAudioFileName(fileName);
  const ext = path.extname(safeName).toLowerCase() as SupportedAudioExtension;
  const spec = AUDIO_FORMAT_SPECS[ext];
  if (!spec) {
    return {
      ok: false,
      error: "Unsupported audio file format. Allowed formats: .mp3, .wav, .flac, .m4a, .aac",
    };
  }

  const normalizedMime = String(declaredMime || "application/octet-stream")
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (normalizedMime && !spec.allowedMimes.includes(normalizedMime)) {
    return {
      ok: false,
      error: `MIME type '${normalizedMime}' does not match supported ${spec.formatLabel} audio`,
    };
  }

  return {
    ok: true,
    ext: spec.ext,
    canonicalMime: spec.canonicalMime,
    formatLabel: spec.formatLabel,
    safeName,
  };
}

function startsWithAscii(buf: Buffer, text: string, offset = 0): boolean {
  if (buf.length < offset + text.length) return false;
  return buf.subarray(offset, offset + text.length).toString("ascii") === text;
}

function hasDisguisedTextOrNonAudioHeader(buf: Buffer): boolean {
  if (buf.length < 4) return true;
  // Common image/doc/executable signatures that must always be rejected
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // GIF: GIF8
  if (startsWithAscii(buf, "GIF8")) return true;
  // PDF: %PDF
  if (startsWithAscii(buf, "%PDF")) return true;
  // PE/MZ executable
  if (buf[0] === 0x4d && buf[1] === 0x5a) return true;
  // ELF executable
  if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) return true;
  // ZIP / OOXML / JAR
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return true;

  // Text-based markup payloads disguised as audio
  const headText = buf.subarray(0, Math.min(buf.length, 256)).toString("utf8").trimStart().toLowerCase();
  if (
    headText.startsWith("<svg") ||
    headText.startsWith("<html") ||
    headText.startsWith("<!doctype") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<script")
  ) {
    return true;
  }
  return false;
}

export function validateAudioMagicBytes(
  buf: Buffer,
  ext: SupportedAudioExtension
): { ok: true; detectedFormat: string } | { ok: false; error: string } {
  if (!Buffer.isBuffer(buf) || buf.length < 16) {
    return { ok: false, error: "Uploaded audio file is empty or too small to be valid audio" };
  }

  if (hasDisguisedTextOrNonAudioHeader(buf)) {
    return { ok: false, error: "File header does not match valid audio data" };
  }

  switch (ext) {
    case ".wav": {
      if (startsWithAscii(buf, "RIFF", 0) && startsWithAscii(buf, "WAVE", 8)) {
        return { ok: true, detectedFormat: "WAV" };
      }
      return { ok: false, error: "Invalid WAV file signature (missing RIFF/WAVE header)" };
    }
    case ".flac": {
      if (startsWithAscii(buf, "fLaC", 0)) {
        return { ok: true, detectedFormat: "FLAC" };
      }
      return { ok: false, error: "Invalid FLAC file signature (missing fLaC header)" };
    }
    case ".mp3": {
      // ID3v2 tag OR valid MPEG audio frame sync (11 set bits, valid MPEG version != 01, valid layer != 00)
      if (startsWithAscii(buf, "ID3", 0)) {
        return { ok: true, detectedFormat: "MP3" };
      }
      const b0 = buf[0];
      const b1 = buf[1];
      const hasSync = b0 === 0xff && (b1 & 0xe0) === 0xe0;
      const versionBits = (b1 >> 3) & 0x03;
      const layerBits = (b1 >> 1) & 0x03;
      if (hasSync && versionBits !== 0x01 && layerBits !== 0x00) {
        return { ok: true, detectedFormat: "MP3" };
      }
      return { ok: false, error: "Invalid MP3 file signature (missing ID3 tag or MPEG audio frame sync)" };
    }
    case ".m4a": {
      if (startsWithAscii(buf, "ftyp", 4)) {
        return { ok: true, detectedFormat: "M4A" };
      }
      return { ok: false, error: "Invalid M4A file signature (missing ISO-BMFF ftyp box)" };
    }
    case ".aac": {
      // ADTS frame sync (FFFx where layer bits 00) OR ISO-BMFF ftyp container
      const b0 = buf[0];
      const b1 = buf[1];
      const isAdts = b0 === 0xff && (b1 & 0xf6) === 0xf0;
      if (isAdts || startsWithAscii(buf, "ftyp", 4)) {
        return { ok: true, detectedFormat: "AAC" };
      }
      return { ok: false, error: "Invalid AAC file signature (missing ADTS sync or container box)" };
    }
    default:
      return { ok: false, error: "Unsupported audio format" };
  }
}

function safePathSegment(id: string): string {
  return String(id || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "unknown";
}

export function resolveConfinedAudioPath(storageKey?: string | null): string | null {
  if (!storageKey || typeof storageKey !== "string") return null;
  if (storageKey.includes("\0") || path.isAbsolute(storageKey)) return null;
  const baseDir = ensurePrivateAudioDir();
  const resolved = path.resolve(baseDir, storageKey);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export function storePrivateAudioBuffer(params: {
  workspaceId: string;
  releaseId: string;
  ext: SupportedAudioExtension;
  buffer: Buffer;
}): { storageKey: string; sha256: string; sizeBytes: number } {
  const baseDir = ensurePrivateAudioDir();
  const wsSeg = safePathSegment(params.workspaceId);
  const relSeg = safePathSegment(params.releaseId);
  const wsDir = path.resolve(baseDir, wsSeg);
  if (!wsDir.startsWith(baseDir + path.sep)) {
    throw new Error("Invalid workspace audio storage path");
  }
  if (!fs.existsSync(wsDir)) {
    fs.mkdirSync(wsDir, { recursive: true });
  }

  const fileName = `${relSeg}_${crypto.randomUUID()}${params.ext}`;
  const storageKey = `${wsSeg}/${fileName}`;
  const fullPath = resolveConfinedAudioPath(storageKey);
  if (!fullPath) {
    throw new Error("Audio path escaped private storage boundary");
  }

  const tmpPath = path.join(wsDir, `.${fileName}.${process.pid}.${Date.now()}.tmp`);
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
  const sha256 = crypto.createHash("sha256").update(params.buffer).digest("hex");
  return {
    storageKey,
    sha256,
    sizeBytes: params.buffer.length,
  };
}

export function deletePrivateAudioFile(storageKey?: string | null): boolean {
  const fullPath = resolveConfinedAudioPath(storageKey);
  if (!fullPath) return false;
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      return true;
    }
  } catch (err) {
    console.warn("[AudioStorage] Failed to delete private audio file:", (err as Error)?.message);
  }
  return false;
}

interface SignedAudioPayload {
  a: string; // assetId
  w: string; // workspaceId
  u: string; // userId
  e: number; // expiresAtMs
}

export function mintAudioAccessToken(params: {
  assetId: string;
  workspaceId: string;
  userId: string;
  ttlSeconds?: number;
}): { token: string; expiresAt: string; expMs: number } {
  const ttlMs = Math.max(30, Math.min(3600, params.ttlSeconds ?? 600)) * 1000;
  const expMs = Date.now() + ttlMs;
  const payloadObj: SignedAudioPayload = {
    a: params.assetId,
    w: params.workspaceId,
    u: params.userId,
    e: expMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getAudioSigningSecret()).update(payloadB64).digest("hex");
  return {
    token: `${payloadB64}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
    expMs,
  };
}

export function verifyAudioAccessToken(
  token: string,
  expectedAssetId: string
): { ok: true; assetId: string; workspaceId: string; userId: string; expMs: number } | { ok: false; reason: string } {
  if (!token || typeof token !== "string") {
    return { ok: false, reason: "Missing audio access token" };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, reason: "Malformed audio access token" };
  }
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return { ok: false, reason: "Invalid audio token signature format" };
  }

  const expectedSig = crypto
    .createHmac("sha256", getAudioSigningSecret())
    .update(payloadB64)
    .digest("hex");

  const providedBuf = Buffer.from(providedSig, "hex");
  const expectedBuf = Buffer.from(expectedSig, "hex");
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { ok: false, reason: "Invalid audio token signature" };
  }

  let parsed: SignedAudioPayload;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "Corrupt audio token payload" };
  }

  if (!parsed || typeof parsed.a !== "string" || typeof parsed.w !== "string" || typeof parsed.u !== "string" || typeof parsed.e !== "number") {
    return { ok: false, reason: "Incomplete audio token claims" };
  }
  if (parsed.a !== expectedAssetId) {
    return { ok: false, reason: "Token does not match requested audio asset" };
  }
  if (Date.now() > parsed.e) {
    return { ok: false, reason: "Audio access token has expired" };
  }

  return {
    ok: true,
    assetId: parsed.a,
    workspaceId: parsed.w,
    userId: parsed.u,
    expMs: parsed.e,
  };
}

export function streamAudioFileWithRange(
  req: Request,
  res: Response,
  filePath: string,
  mimeType: string,
  fileName: string
): void {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.status(404).json({ error: "Audio file not found" });
    return;
  }

  const totalSize = stat.size;
  const safeDispositionName = sanitizeAudioFileName(fileName).replace(/"/g, "");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Type", mimeType || "application/octet-stream");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", `inline; filename="${safeDispositionName}"`);

  const rangeHeader = req.headers.range;
  if (!rangeHeader) {
    res.status(200);
    res.setHeader("Content-Length", String(totalSize));
    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) res.status(500).json({ error: "Failed to stream audio file" });
    });
    stream.pipe(res);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(String(rangeHeader).trim());
  if (!match) {
    res.status(416);
    res.setHeader("Content-Range", `bytes */${totalSize}`);
    res.end();
    return;
  }

  const startStr = match[1];
  const endStr = match[2];
  let start: number;
  let end: number;

  if (startStr === "" && endStr !== "") {
    const suffixLen = Number(endStr);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
      res.status(416).setHeader("Content-Range", `bytes */${totalSize}`).end();
      return;
    }
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    end = endStr ? Number(endStr) : totalSize - 1;
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= totalSize || start > end) {
    res.status(416);
    res.setHeader("Content-Range", `bytes */${totalSize}`);
    res.end();
    return;
  }

  const chunkSize = end - start + 1;
  res.status(206);
  res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
  res.setHeader("Content-Length", String(chunkSize));

  const stream = fs.createReadStream(filePath, { start, end });
  stream.on("error", () => {
    if (!res.headersSent) res.status(500).json({ error: "Failed to stream audio range" });
  });
  stream.pipe(res);
}
