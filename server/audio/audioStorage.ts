import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Request, Response } from "express";
import { isServerlessRuntime, resolveWritableStorageDir } from "../config/runtime";
import {
  createPresignedObjectUrl,
  deleteObject,
  getObjectBuffer,
  getObjectStream,
  getObjectStorageSummary,
  headObject,
  isObjectStorageConfigured,
  putObject,
} from "./objectStorageClient";

const PRIVATE_AUDIO_OBJECT_PREFIX = "private-audio/";
const SERVERLESS_PROXY_MAX_BYTES = 4 * 1024 * 1024; // 4 MB safety margin under Vercel's 4.5 MB cap

export type StorageDeleteQueueHook = (entry: {
  kind: "private_audio" | "cover" | "campaign_media";
  storageKey: string;
  error?: string;
}) => void;

let audioDeleteQueueHook: StorageDeleteQueueHook | null = null;

export function setAudioDeleteQueueHook(hook: StorageDeleteQueueHook | null): void {
  audioDeleteQueueHook = hook;
}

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
  return resolveWritableStorageDir("KEEDOHUB_PRIVATE_AUDIO_DIR", ["storage", "private_audio"]);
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
  driver: "posix" | "s3_compatible";
  provider: "cloudflare_r2" | "s3_compatible" | "local_posix";
  details?: string;
} {
  const storageDir = getPrivateAudioDir();
  const configuredSecret = hasDurableAudioSigningSecret();
  const objSummary = getObjectStorageSummary();

  if (objSummary.configured) {
    return {
      ok: true,
      storageDir,
      writable: true,
      configuredSecret,
      driver: "s3_compatible",
      provider: objSummary.provider,
      details: configuredSecret
        ? `Private audio backed by durable ${objSummary.provider} object storage with durable signing secret`
        : `Private audio backed by durable ${objSummary.provider} object storage (ephemeral signing secret)`,
    };
  }

  try {
    ensurePrivateAudioDir();
    fs.accessSync(storageDir, fs.constants.R_OK | fs.constants.W_OK);
    return {
      ok: true,
      storageDir,
      writable: true,
      configuredSecret,
      driver: "posix",
      provider: "local_posix",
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
      driver: "posix",
      provider: "local_posix",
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

export function toPrivateAudioObjectKey(storageKey: string): string {
  const cleaned = String(storageKey || "").trim();
  if (
    !cleaned ||
    cleaned.includes("\0") ||
    cleaned.includes("\\") ||
    path.isAbsolute(cleaned) ||
    cleaned.split("/").some((seg) => !seg || seg === "." || seg === "..")
  ) {
    throw new Error(`Invalid private audio storage key: "${storageKey}"`);
  }
  return `${PRIVATE_AUDIO_OBJECT_PREFIX}${cleaned}`;
}

export function buildPrivateAudioStorageKey(
  workspaceId: string,
  releaseId: string,
  ext: SupportedAudioExtension
): string {
  const wsSeg = safePathSegment(workspaceId);
  const relSeg = safePathSegment(releaseId);
  return `${wsSeg}/${relSeg}_${crypto.randomUUID()}${ext}`;
}

/**
 * Stores private release master audio durably in Cloudflare R2 / S3-compatible
 * object storage when configured, or on local POSIX disk in development/test.
 * Private master audio is NEVER given a public object URL.
 */
export async function storePrivateAudioDurable(params: {
  workspaceId: string;
  releaseId: string;
  ext: SupportedAudioExtension;
  buffer: Buffer;
  contentType?: string;
}): Promise<{ storageKey: string; sha256: string; sizeBytes: number; driver: "posix" | "s3_compatible" }> {
  if (!isObjectStorageConfigured()) {
    const local = storePrivateAudioBuffer(params);
    return { ...local, driver: "posix" };
  }

  const storageKey = buildPrivateAudioStorageKey(params.workspaceId, params.releaseId, params.ext);
  const objectKey = toPrivateAudioObjectKey(storageKey);
  const contentType = params.contentType || AUDIO_FORMAT_SPECS[params.ext]?.canonicalMime || "application/octet-stream";

  await putObject({
    key: objectKey,
    buffer: params.buffer,
    contentType,
    cacheControl: "private, no-store",
  });

  const sha256 = crypto.createHash("sha256").update(params.buffer).digest("hex");
  return {
    storageKey,
    sha256,
    sizeBytes: params.buffer.length,
    driver: "s3_compatible",
  };
}

export async function privateAudioExists(storageKey?: string | null): Promise<boolean> {
  if (!storageKey || typeof storageKey !== "string") return false;
  if (isObjectStorageConfigured()) {
    try {
      const objectKey = toPrivateAudioObjectKey(storageKey);
      const head = await headObject({ key: objectKey });
      if (head.ok && head.exists) return true;
    } catch {
      // Fall through to local disk check for pre-migration assets
    }
  }
  const fullPath = resolveConfinedAudioPath(storageKey);
  return Boolean(fullPath && fs.existsSync(fullPath));
}

export async function readPrivateAudioBuffer(storageKey?: string | null): Promise<Buffer | null> {
  if (!storageKey || typeof storageKey !== "string") return null;
  if (isObjectStorageConfigured()) {
    try {
      const objectKey = toPrivateAudioObjectKey(storageKey);
      const res = await getObjectBuffer({ key: objectKey });
      if (res.ok && res.buffer.length > 0) {
        return res.buffer;
      }
    } catch {
      // Fall through to local copy if present
    }
  }
  const fullPath = resolveConfinedAudioPath(storageKey);
  if (fullPath && fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath);
  }
  return null;
}

export async function deletePrivateAudioResult(storageKey?: string | null): Promise<{
  deletedLocal: boolean;
  remoteAttempted: boolean;
  remoteOk: boolean;
  error?: string;
}> {
  if (!storageKey || typeof storageKey !== "string") {
    return { deletedLocal: false, remoteAttempted: false, remoteOk: true };
  }
  let deletedLocal = false;
  let remoteAttempted = false;
  let remoteOk = true;
  let error: string | undefined;

  if (isObjectStorageConfigured()) {
    remoteAttempted = true;
    try {
      const objectKey = toPrivateAudioObjectKey(storageKey);
      const res = await deleteObject({ key: objectKey });
      remoteOk = res.ok;
      if (!res.ok) {
        error = `R2 DELETE returned HTTP ${res.status}`;
      }
    } catch (err) {
      remoteOk = false;
      error = (err as Error)?.message || "Object storage delete failed";
      console.warn("[AudioStorage] Failed to delete private audio from object storage:", error);
    }
    if (!remoteOk) {
      audioDeleteQueueHook?.({ kind: "private_audio", storageKey, error });
    }
  }

  const fullPath = resolveConfinedAudioPath(storageKey);
  if (fullPath) {
    try {
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
        deletedLocal = true;
      }
    } catch (err) {
      console.warn("[AudioStorage] Failed to delete private audio file:", (err as Error)?.message);
    }
  }

  return { deletedLocal, remoteAttempted, remoteOk, ...(error ? { error } : {}) };
}

export async function deletePrivateAudioDurable(storageKey?: string | null): Promise<boolean> {
  const result = await deletePrivateAudioResult(storageKey);
  return result.remoteAttempted ? result.remoteOk : result.deletedLocal;
}

export function deletePrivateAudioFile(storageKey?: string | null): boolean {
  let deletedLocal = false;
  const fullPath = resolveConfinedAudioPath(storageKey);
  if (fullPath) {
    try {
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
        deletedLocal = true;
      }
    } catch (err) {
      console.warn("[AudioStorage] Failed to delete private audio file:", (err as Error)?.message);
    }
  }
  if (storageKey && isObjectStorageConfigured()) {
    // Record in the recoverable deletion queue so callers can await flushStorageDeletions()
    // before responding instead of relying on fire-and-forget promises in serverless runtimes.
    if (audioDeleteQueueHook) {
      audioDeleteQueueHook({ kind: "private_audio", storageKey });
      return deletedLocal;
    }
    void deleteObject({ key: toPrivateAudioObjectKey(storageKey) }).catch((err) => {
      console.warn("[AudioStorage] Async remote private audio delete failed:", (err as Error)?.message);
    });
    return false;
  }
  return deletedLocal;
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

/**
 * Streams private release master audio with full HTTP Range (206 / 416) support
 * directly from Cloudflare R2 / S3-compatible storage when configured (avoiding
 * buffering large WAV/FLAC masters in memory or relying on ephemeral disk), with
 * seamless fallback to local POSIX disk in dev/test or for pre-migration assets.
 */
function isSmallExplicitRange(rangeHeader: string | undefined, maxBytes: number): boolean {
  if (!rangeHeader) return false;
  const match = /^bytes=(\d+)-(\d+)$/i.exec(rangeHeader.trim());
  if (!match) return false;
  const start = Number(match[1]);
  const end = Number(match[2]);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start + 1 <= maxBytes;
}

export async function streamPrivateAudioWithRange(
  req: Request,
  res: Response,
  params: {
    storageKey: string;
    mimeType: string;
    fileName: string;
    knownSizeBytes?: number;
    preferPresignedRedirect?: boolean;
    redirectExpiresInSeconds?: number;
  }
): Promise<void> {
  if (isObjectStorageConfigured()) {
    let objectKey: string;
    try {
      objectKey = toPrivateAudioObjectKey(params.storageKey);
    } catch {
      res.status(404).json({ error: "Audio file path not accessible" });
      return;
    }

    const rangeHeader = typeof req.headers.range === "string" ? req.headers.range.trim() : undefined;
    const safeDispositionName = sanitizeAudioFileName(params.fileName).replace(/"/g, "");
    const shouldTryRedirect =
      Boolean(params.preferPresignedRedirect) ||
      (isServerlessRuntime() &&
        !isSmallExplicitRange(rangeHeader, SERVERLESS_PROXY_MAX_BYTES) &&
        (!params.knownSizeBytes || params.knownSizeBytes > SERVERLESS_PROXY_MAX_BYTES));

    if (shouldTryRedirect) {
      try {
        const head = await headObject({ key: objectKey });
        if (head.ok && head.exists) {
          const isLargeForProxy =
            Boolean(params.preferPresignedRedirect) ||
            (head.sizeBytes ?? 0) > SERVERLESS_PROXY_MAX_BYTES;
          if (isLargeForProxy) {
            const signed = createPresignedObjectUrl({
              method: "GET",
              key: objectKey,
              expiresInSeconds: Math.max(30, Math.min(120, params.redirectExpiresInSeconds ?? 60)),
              responseContentType: params.mimeType || head.contentType || "application/octet-stream",
              responseContentDisposition: `inline; filename="${safeDispositionName}"`,
            });
            res.setHeader("Cache-Control", "private, no-store");
            res.setHeader("Referrer-Policy", "no-referrer");
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.redirect(302, signed.url);
            return;
          }
        } else if (head.ok && !head.exists) {
          const fallbackPath = resolveConfinedAudioPath(params.storageKey);
          if (!fallbackPath || !fs.existsSync(fallbackPath)) {
            res.status(404).json({ error: "Audio file not found" });
            return;
          }
        }
      } catch (err) {
        console.warn("[AudioStorage] Presigned redirect check failed; falling back to proxy:", (err as Error)?.message);
      }
    }

    try {
      const obj = await getObjectStream({ key: objectKey, range: rangeHeader });
      if (obj.status === 416) {
        res.status(416);
        if (obj.contentRange) res.setHeader("Content-Range", obj.contentRange);
        res.end();
        return;
      }
      if (obj.ok && obj.stream) {
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Content-Type", params.mimeType || obj.contentType || "application/octet-stream");
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Disposition", `inline; filename="${safeDispositionName}"`);
        if (obj.contentRange) res.setHeader("Content-Range", obj.contentRange);
        if (obj.contentLength) res.setHeader("Content-Length", obj.contentLength);
        res.status(obj.status === 206 ? 206 : 200);
        obj.stream.on("error", () => {
          if (!res.headersSent) res.status(500).json({ error: "Failed to stream private audio" });
          else res.destroy();
        });
        obj.stream.pipe(res);
        return;
      }
      if (obj.status !== 404) {
        res.status(502).json({ error: "Failed to retrieve private audio from object storage" });
        return;
      }
    } catch (err) {
      console.error("[AudioStorage] R2/S3 stream error:", (err as Error)?.message);
      // Only fall back to local disk if a local copy actually exists.
      const fallbackPath = resolveConfinedAudioPath(params.storageKey);
      if (!fallbackPath || !fs.existsSync(fallbackPath)) {
        res.status(502).json({ error: "Failed to retrieve private audio from object storage" });
        return;
      }
    }
  }

  const fullPath = resolveConfinedAudioPath(params.storageKey);
  if (!fullPath) {
    res.status(404).json({ error: "Audio file path not accessible" });
    return;
  }
  streamAudioFileWithRange(req, res, fullPath, params.mimeType, params.fileName);
}
