import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { ensureCoverStorageDir } from "./imageInspector.js";
import { isStrongSecret } from "../config/productionConfig.js";
import { isServerlessRuntime } from "../config/runtime.js";
import {
  createPresignedObjectUrl,
  deleteObject,
  getObjectBuffer,
  getObjectStream,
  headObject,
  isObjectStorageConfigured,
  putObject,
  sha256Hex,
} from "./objectStorageClient.js";

const SERVERLESS_PROXY_MAX_BYTES = 4 * 1024 * 1024;

type CampaignDeleteQueueHook = (entry: {
  kind: "campaign_media";
  storageKey: string;
  error?: string;
}) => void;

let campaignDeleteQueueHook: CampaignDeleteQueueHook | null = null;

export function setCampaignMediaDeleteQueueHook(hook: CampaignDeleteQueueHook | null): void {
  campaignDeleteQueueHook = hook;
}

export type CampaignMediaRetention = "draft" | "delivered";
export type CampaignMediaDriver = "posix" | "s3_compatible";

export interface StoredCampaignMediaResult {
  fileName: string;
  localPath: string;
  publicUrl: string;
  sizeBytes: number;
  sha256: string;
  contentType: string;
  driver: CampaignMediaDriver;
  replicatedRemote?: boolean;
}

export interface CampaignMediaMetadata {
  fileName: string;
  contentType: string;
  category?: string;
  workspaceId?: string;
  releaseId?: string;
  retention: CampaignMediaRetention;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignMediaTokenPayload {
  f: string;
  w: string;
  r: string;
  u?: string;
  a?: 1;
  wm?: 1;
  exp: number;
}

const SAFE_EXT_RE = /\.(png|jpg|jpeg|webp|mp4)$/i;
const SAFE_FILENAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const PUBLIC_COVER_PREFIX = "/uploads/covers/";
const META_DIR_NAME = ".meta";
const RETRYABLE_FS_CODES = new Set(["EBUSY", "EIO", "EPERM", "EAGAIN"]);

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString("hex");

export class CampaignMediaSigningConfigurationError extends Error {
  constructor(message = "CAMPAIGN_MEDIA_SIGNING_SECRET is missing or too weak for production (requires >= 32 non-default characters).") {
    super(message);
    this.name = "CampaignMediaSigningConfigurationError";
  }
}

export function resolveCampaignMediaSigningSecret(env: NodeJS.ProcessEnv = process.env): string {
  const isProd = (env.NODE_ENV || "").toLowerCase().trim() === "production";
  const dedicated = env.CAMPAIGN_MEDIA_SIGNING_SECRET?.trim() || "";
  if (isProd) {
    if (!isStrongSecret(dedicated, 32)) {
      throw new CampaignMediaSigningConfigurationError();
    }
    return dedicated;
  }
  return (
    dedicated ||
    env.SESSION_SECRET?.trim() ||
    env.JWT_SECRET?.trim() ||
    EPHEMERAL_SIGNING_SECRET
  );
}

function getSigningSecret(): string {
  return resolveCampaignMediaSigningSecret(process.env);
}

export function extractSafeFileName(input: string): string | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (
    trimmed.includes("://") ||
    trimmed.includes("?") ||
    trimmed.includes("#") ||
    trimmed.includes("\0") ||
    trimmed.includes("\\") ||
    /%2e|%2f|%5c/i.test(trimmed)
  ) {
    return null;
  }

  let candidate = trimmed;
  if (candidate.startsWith(PUBLIC_COVER_PREFIX)) {
    candidate = candidate.slice(PUBLIC_COVER_PREFIX.length);
  }

  if (
    !candidate ||
    candidate.includes("/") ||
    candidate.includes("..") ||
    candidate.startsWith(".") ||
    !SAFE_FILENAME_RE.test(candidate) ||
    !SAFE_EXT_RE.test(candidate)
  ) {
    return null;
  }

  return candidate;
}

export function resolveLocalCampaignMediaPath(fileNameOrUrl: string): string | null {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return null;
  const baseDir = path.resolve(ensureCoverStorageDir());
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

function getMetaDir(): string {
  const dir = path.join(path.resolve(ensureCoverStorageDir()), META_DIR_NAME);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getMetaPath(safeName: string): string | null {
  const metaDir = getMetaDir();
  const resolved = path.resolve(metaDir, `${safeName}.json`);
  if (!resolved.startsWith(metaDir + path.sep)) return null;
  return resolved;
}

function readMetaSync(safeName: string): CampaignMediaMetadata | null {
  const metaPath = getMetaPath(safeName);
  if (!metaPath || !fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, "utf8")) as CampaignMediaMetadata;
  } catch {
    return null;
  }
}

export function readCampaignMediaMetadata(fileNameOrUrl: string): CampaignMediaMetadata | null {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return null;
  return readMetaSync(safeName);
}

function writeFileAtomicSync(targetPath: string, data: Buffer | string): void {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = path.join(
    dir,
    `.tmp_${path.basename(targetPath)}_${process.pid}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
  );
  const maxAttempts = 3;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      fs.writeFileSync(tmpPath, data);
      fs.renameSync(tmpPath, targetPath);
      return;
    } catch (err: any) {
      lastErr = err;
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
      if (!RETRYABLE_FS_CODES.has(err?.code) || attempt === maxAttempts) {
        throw err;
      }
      const waitUntil = Date.now() + attempt * 15;
      while (Date.now() < waitUntil) {
        // intentional minimal backoff
      }
    }
  }
  throw lastErr;
}

function inferContentType(safeName: string): string {
  const lower = safeName.toLowerCase();
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function writeMetaSync(meta: CampaignMediaMetadata): void {
  const metaPath = getMetaPath(meta.fileName);
  if (!metaPath) return;
  writeFileAtomicSync(metaPath, JSON.stringify(meta));
}

export function storeCampaignMediaSync(params: {
  fileName: string;
  buffer: Buffer;
  contentType?: string;
  category?: string;
  workspaceId?: string;
  releaseId?: string;
  retention?: CampaignMediaRetention;
}): StoredCampaignMediaResult {
  const safeName = extractSafeFileName(params.fileName);
  if (!safeName) {
    throw new Error(`Invalid campaign media filename: "${params.fileName}"`);
  }
  const localPath = resolveLocalCampaignMediaPath(safeName);
  if (!localPath) {
    throw new Error(`Campaign media path rejected: "${params.fileName}"`);
  }

  writeFileAtomicSync(localPath, params.buffer);
  const sha256 = crypto.createHash("sha256").update(params.buffer).digest("hex");
  const contentType = params.contentType || inferContentType(safeName);
  const now = new Date().toISOString();
  const existing = readMetaSync(safeName);

  writeMetaSync({
    fileName: safeName,
    contentType,
    category: params.category ?? existing?.category,
    workspaceId: params.workspaceId ?? existing?.workspaceId,
    releaseId: params.releaseId ?? existing?.releaseId,
    retention: params.retention ?? existing?.retention ?? "draft",
    sizeBytes: params.buffer.length,
    sha256,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });

  return {
    fileName: safeName,
    localPath,
    publicUrl: `${PUBLIC_COVER_PREFIX}${safeName}`,
    sizeBytes: params.buffer.length,
    sha256,
    contentType,
    driver: "posix",
    replicatedRemote: false,
  };
}

function getRemoteMetaKey(safeName: string): string {
  return `${META_DIR_NAME}/${safeName}.json`;
}

export async function readCampaignMediaMetadataDurable(
  fileNameOrUrl: string
): Promise<CampaignMediaMetadata | null> {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return null;
  const local = readMetaSync(safeName);
  if (local) return local;
  if (!isObjectStorageConfigured()) return null;

  try {
    const res = await getObjectBuffer({ key: getRemoteMetaKey(safeName) });
    if (!res.ok || res.buffer.length === 0) return null;
    const parsed = JSON.parse(res.buffer.toString("utf8")) as CampaignMediaMetadata;
    if (parsed && parsed.fileName === safeName) {
      // Cache metadata locally for warm lambda reuse (best effort).
      try {
        writeMetaSync(parsed);
      } catch {
        /* ignore read-only cache failures */
      }
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export async function storeCampaignMediaDurable(params: {
  fileName: string;
  buffer: Buffer;
  contentType?: string;
  category?: string;
  workspaceId?: string;
  releaseId?: string;
  retention?: CampaignMediaRetention;
}): Promise<StoredCampaignMediaResult> {
  const safeName = extractSafeFileName(params.fileName);
  if (!safeName) {
    throw new Error(`Invalid campaign media filename: "${params.fileName}"`);
  }
  if (!isObjectStorageConfigured()) {
    return storeCampaignMediaSync(params);
  }

  const sha256 = sha256Hex(params.buffer);
  const contentType = params.contentType || inferContentType(safeName);
  const now = new Date().toISOString();
  const localPath = resolveLocalCampaignMediaPath(safeName) || "";
  let existing: CampaignMediaMetadata | null = null;
  try {
    existing = readMetaSync(safeName);
  } catch {
    existing = null;
  }

  const meta: CampaignMediaMetadata = {
    fileName: safeName,
    contentType,
    category: params.category ?? existing?.category,
    workspaceId: params.workspaceId ?? existing?.workspaceId,
    releaseId: params.releaseId ?? existing?.releaseId,
    retention: params.retention ?? existing?.retention ?? "draft",
    sizeBytes: params.buffer.length,
    sha256,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  // Upload media object and metadata JSON to durable R2/S3 storage.
  // If metadata upload fails, immediately clean up the orphaned media object (or queue retry).
  await putObject({
    key: safeName,
    buffer: params.buffer,
    contentType,
    cacheControl: "private, max-age=300",
  });
  try {
    await putObject({
      key: getRemoteMetaKey(safeName),
      buffer: Buffer.from(JSON.stringify(meta), "utf8"),
      contentType: "application/json",
      cacheControl: "private, no-store",
    });
  } catch (metaErr) {
    const cleanupErr = await deleteObject({ key: safeName }).catch((e) => ({
      ok: false,
      status: 0,
      message: (e as Error)?.message,
    }));
    if (!cleanupErr.ok) {
      campaignDeleteQueueHook?.({
        kind: "campaign_media",
        storageKey: safeName,
        error: `Orphan cleanup after metadata PUT failure failed (status ${cleanupErr.status})`,
      });
    }
    throw metaErr;
  }

  // Best-effort local scratch cache (skipped cleanly if disk unavailable).
  try {
    if (localPath) {
      writeFileAtomicSync(localPath, params.buffer);
      writeMetaSync(meta);
    }
  } catch {
    /* ephemeral scratch cache optional when R2/S3 is primary */
  }

  return {
    fileName: safeName,
    localPath,
    publicUrl: `${PUBLIC_COVER_PREFIX}${safeName}`,
    sizeBytes: params.buffer.length,
    sha256,
    contentType,
    driver: "s3_compatible",
    replicatedRemote: true,
  };
}

export async function hydrateCampaignMediaIfMissing(fileNameOrUrl: string): Promise<string | null> {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return null;

  const localPath = resolveLocalCampaignMediaPath(safeName);
  if (!localPath) return null;
  if (fs.existsSync(localPath)) return localPath;

  if (!isObjectStorageConfigured()) return null;

  try {
    const res = await getObjectBuffer({ key: safeName });
    if (!res.ok || res.buffer.length === 0) return null;

    writeFileAtomicSync(localPath, res.buffer);
    const now = new Date().toISOString();
    const existing = await readCampaignMediaMetadataDurable(safeName);
    writeMetaSync({
      fileName: safeName,
      contentType: res.contentType || existing?.contentType || inferContentType(safeName),
      category: existing?.category,
      workspaceId: existing?.workspaceId,
      releaseId: existing?.releaseId,
      retention: existing?.retention ?? "delivered",
      sizeBytes: res.buffer.length,
      sha256: sha256Hex(res.buffer),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });

    return localPath;
  } catch {
    return null;
  }
}

export async function streamCampaignMediaFromStorage(
  req: Request,
  res: Response,
  fileNameOrUrl: string,
  options: {
    contentType?: string;
    cacheControl?: string;
    disposition?: string;
    preferPresignedRedirect?: boolean;
    redirectExpiresInSeconds?: number;
  } = {}
): Promise<boolean> {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return false;

  const mime = options.contentType || inferContentType(safeName);
  const cacheControl = options.cacheControl || "private, max-age=300";

  // Serve directly from R2/S3 with Range support (or short-lived presigned redirect
  // for large MP4/media files in serverless runtimes) so Vercel's 4.5 MB limit is respected.
  if (isObjectStorageConfigured()) {
    const rangeHeader = typeof req.headers.range === "string" ? req.headers.range.trim() : undefined;
    const isSmallExplicitRange = (() => {
      if (!rangeHeader) return false;
      const m = /^bytes=(\d+)-(\d+)$/i.exec(rangeHeader);
      if (!m) return false;
      const s = Number(m[1]);
      const e = Number(m[2]);
      return Number.isFinite(s) && Number.isFinite(e) && e >= s && e - s + 1 <= SERVERLESS_PROXY_MAX_BYTES;
    })();

    if (options.preferPresignedRedirect || (isServerlessRuntime() && !isSmallExplicitRange)) {
      try {
        const head = await headObject({ key: safeName });
        if (head.ok && head.exists) {
          if (options.preferPresignedRedirect || (head.sizeBytes ?? 0) > SERVERLESS_PROXY_MAX_BYTES) {
            const signed = createPresignedObjectUrl({
              method: "GET",
              key: safeName,
              expiresInSeconds: Math.max(30, Math.min(120, options.redirectExpiresInSeconds ?? 60)),
              responseContentType: mime,
              ...(options.disposition ? { responseContentDisposition: options.disposition } : {}),
            });
            res.setHeader("Cache-Control", "private, no-store");
            res.setHeader("Referrer-Policy", "no-referrer");
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.redirect(302, signed.url);
            return true;
          }
        }
      } catch (err) {
        console.warn("[CampaignStorage] Presigned redirect check failed; falling back to proxy:", (err as Error)?.message);
      }
    }

    try {
      const obj = await getObjectStream({ key: safeName, range: rangeHeader });
      if (obj.status === 416) {
        res.status(416);
        if (obj.contentRange) res.setHeader("Content-Range", obj.contentRange);
        res.end();
        return true;
      }
      if (obj.ok && obj.stream) {
        res.setHeader("Content-Type", mime);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", cacheControl);
        res.setHeader("Accept-Ranges", "bytes");
        if (options.disposition) res.setHeader("Content-Disposition", options.disposition);
        if (obj.contentRange) res.setHeader("Content-Range", obj.contentRange);
        if (obj.contentLength) res.setHeader("Content-Length", obj.contentLength);
        res.status(obj.status === 206 ? 206 : 200);
        obj.stream.on("error", () => {
          if (!res.headersSent) res.status(500).end();
          else res.destroy();
        });
        obj.stream.pipe(res);
        return true;
      }
    } catch (err) {
      console.warn("[CampaignStorage] Remote stream fallback:", (err as Error)?.message);
    }
  }

  const localPath = resolveLocalCampaignMediaPath(safeName);
  if (!localPath || !fs.existsSync(localPath)) {
    return false;
  }

  res.setHeader("Content-Type", mime);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", cacheControl);
  res.setHeader("Accept-Ranges", "bytes");
  if (options.disposition) res.setHeader("Content-Disposition", options.disposition);

  const rangeHeader = req.headers.range;
  if (rangeHeader && safeName.toLowerCase().endsWith(".mp4")) {
    const stat = fs.statSync(localPath);
    const total = stat.size;
    const match = /^bytes=(\d+)-(\d*)$/.exec(String(rangeHeader).trim());
    if (!match) {
      res.setHeader("Content-Range", `bytes */${total}`);
      res.status(416).end();
      return true;
    }
    const start = Math.min(total - 1, Math.max(0, Number(match[1])));
    const end = match[2] ? Math.min(total - 1, Math.max(start, Number(match[2]))) : total - 1;
    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
    res.setHeader("Content-Length", String(chunkSize));
    fs.createReadStream(localPath, { start, end }).pipe(res);
    return true;
  }

  res.sendFile(localPath);
  return true;
}

export async function deleteCampaignMediaDurable(fileNameOrUrl: string): Promise<boolean> {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return false;
  let deleted = false;
  if (isObjectStorageConfigured()) {
    try {
      const mediaDel = await deleteObject({ key: safeName });
      await deleteObject({ key: getRemoteMetaKey(safeName) }).catch(() => undefined);
      deleted = mediaDel.ok || deleted;
    } catch (err) {
      console.warn("[CampaignStorage] Failed to delete campaign object from R2/S3:", (err as Error)?.message);
    }
  }
  const localPath = resolveLocalCampaignMediaPath(safeName);
  if (localPath && fs.existsSync(localPath)) {
    try {
      fs.unlinkSync(localPath);
      deleted = true;
    } catch {
      /* ignore */
    }
  }
  const metaPath = getMetaPath(safeName);
  if (metaPath && fs.existsSync(metaPath)) {
    try {
      fs.unlinkSync(metaPath);
    } catch {
      /* ignore */
    }
  }
  return deleted;
}

export function promoteCampaignMediaRetention(
  fileNameOrUrl: string,
  retention: CampaignMediaRetention
): boolean {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return false;
  const localPath = resolveLocalCampaignMediaPath(safeName);
  if (!localPath || !fs.existsSync(localPath)) {
    if (isObjectStorageConfigured()) {
      void promoteCampaignMediaRetentionDurable(safeName, retention).catch(() => undefined);
      return true;
    }
    return false;
  }

  const existing = readMetaSync(safeName);
  const now = new Date().toISOString();
  const stat = fs.statSync(localPath);
  const updated: CampaignMediaMetadata = {
    fileName: safeName,
    contentType: existing?.contentType || inferContentType(safeName),
    category: existing?.category,
    workspaceId: existing?.workspaceId,
    releaseId: existing?.releaseId,
    retention,
    sizeBytes: existing?.sizeBytes ?? stat.size,
    sha256: existing?.sha256 ?? sha256Hex(fs.readFileSync(localPath)),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  writeMetaSync(updated);
  if (isObjectStorageConfigured()) {
    void putObject({
      key: getRemoteMetaKey(safeName),
      buffer: Buffer.from(JSON.stringify(updated), "utf8"),
      contentType: "application/json",
      cacheControl: "private, no-store",
    }).catch(() => undefined);
  }
  return true;
}

export async function promoteCampaignMediaRetentionDurable(
  fileNameOrUrl: string,
  retention: CampaignMediaRetention
): Promise<boolean> {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return false;
  const existing = await readCampaignMediaMetadataDurable(safeName);
  const now = new Date().toISOString();
  const updated: CampaignMediaMetadata = {
    fileName: safeName,
    contentType: existing?.contentType || inferContentType(safeName),
    category: existing?.category,
    workspaceId: existing?.workspaceId,
    releaseId: existing?.releaseId,
    retention,
    sizeBytes: existing?.sizeBytes ?? 0,
    sha256: existing?.sha256 ?? "",
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  try {
    writeMetaSync(updated);
  } catch {
    /* optional local cache */
  }
  if (isObjectStorageConfigured()) {
    await putObject({
      key: getRemoteMetaKey(safeName),
      buffer: Buffer.from(JSON.stringify(updated), "utf8"),
      contentType: "application/json",
      cacheControl: "private, no-store",
    });
  }
  return true;
}

export function pruneSupersededCampaignObjects(params: {
  workspaceId?: string;
  releaseId?: string;
  retainUrlsOrFileNames?: string[];
  maxDraftAgeMs?: number;
}): { prunedCount: number; retainedCount: number; prunedFiles: string[] } {
  const baseDir = path.resolve(ensureCoverStorageDir());
  const retainSet = new Set<string>();
  for (const item of params.retainUrlsOrFileNames || []) {
    const safe = extractSafeFileName(item);
    if (safe) retainSet.add(safe);
  }
  const maxAge = typeof params.maxDraftAgeMs === "number" ? params.maxDraftAgeMs : 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  let prunedCount = 0;
  let retainedCount = 0;
  const prunedFiles: string[] = [];

  let entries: string[] = [];
  try {
    entries = fs.readdirSync(baseDir);
  } catch {
    return { prunedCount: 0, retainedCount: 0, prunedFiles: [] };
  }

  for (const entry of entries) {
    if (entry === META_DIR_NAME || entry.startsWith(".tmp_")) continue;
    const safeName = extractSafeFileName(entry);
    if (!safeName) continue;
    const filePath = resolveLocalCampaignMediaPath(safeName);
    if (!filePath || !fs.existsSync(filePath)) continue;

    const meta = readMetaSync(safeName);
    if (params.workspaceId && meta?.workspaceId && meta.workspaceId !== params.workspaceId) {
      continue;
    }
    if (params.releaseId && meta?.releaseId && meta.releaseId !== params.releaseId) {
      continue;
    }

    if (meta?.retention === "delivered" || retainSet.has(safeName)) {
      retainedCount++;
      continue;
    }

    try {
      const stat = fs.statSync(filePath);
      if (nowMs - stat.mtimeMs < maxAge) {
        retainedCount++;
        continue;
      }
      fs.unlinkSync(filePath);
      const metaPath = getMetaPath(safeName);
      if (metaPath && fs.existsSync(metaPath)) {
        fs.unlinkSync(metaPath);
      }
      prunedCount++;
      prunedFiles.push(safeName);
    } catch {
      retainedCount++;
    }
  }

  return { prunedCount, retainedCount, prunedFiles };
}

export function mintCampaignMediaToken(params: {
  fileName: string;
  workspaceId: string;
  releaseId: string;
  userId?: string;
  adminView?: boolean;
  watermarked?: boolean;
  ttlSeconds?: number;
}): { token: string; expiresAt: number } {
  const safeName = extractSafeFileName(params.fileName);
  if (!safeName) {
    throw new Error(`Invalid campaign media filename for token: "${params.fileName}"`);
  }
  const ttl = Math.max(1, Math.min(3600, Math.floor(params.ttlSeconds ?? 300)));
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload: CampaignMediaTokenPayload = {
    f: safeName,
    w: params.workspaceId,
    r: params.releaseId,
    ...(params.userId ? { u: params.userId } : {}),
    ...(params.adminView ? { a: 1 as const } : {}),
    ...(!params.adminView && params.watermarked ? { wm: 1 as const } : {}),
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64, "utf8")
    .digest("base64url");
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: exp,
  };
}

export function verifyCampaignMediaToken(
  token: string,
  expectedFileName: string,
  expectedWorkspaceId: string,
  expectedReleaseId: string
): { ok: boolean; reason?: string; payload?: CampaignMediaTokenPayload } {
  if (!token || typeof token !== "string") {
    return { ok: false, reason: "missing_token" };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, reason: "malformed_token" };
  }
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return { ok: false, reason: "malformed_token" };
  }

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64, "utf8")
    .digest("base64url");

  const sigBuf = Buffer.from(sigB64, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { ok: false, reason: "invalid_signature" };
  }

  let payload: CampaignMediaTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as CampaignMediaTokenPayload;
  } catch {
    return { ok: false, reason: "invalid_payload" };
  }

  if (!payload || typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
    return { ok: false, reason: "expired_token" };
  }

  const safeExpected = extractSafeFileName(expectedFileName);
  if (!safeExpected || payload.f !== safeExpected) {
    return { ok: false, reason: "file_mismatch" };
  }
  if (payload.w !== expectedWorkspaceId) {
    return { ok: false, reason: "workspace_mismatch" };
  }
  if (payload.r !== expectedReleaseId) {
    return { ok: false, reason: "release_mismatch" };
  }

  return { ok: true, payload };
}

const PUBLIC_RELEASE_COVER_STATUSES = new Set(["released", "post-release"]);

/**
 * Single source of truth for whether a release's cover artwork is explicitly
 * eligible for unauthenticated public serving. Fails closed on missing fields,
 * non-released statuses, unapproved covers, archived releases, or non-active workspaces.
 */
export function isReleaseCoverPubliclyEligible(
  release: {
    status?: string | null;
    publicEnabled?: boolean | null;
    archived?: boolean | null;
    coverStatus?: string | null;
  } | null | undefined,
  workspace: {
    identityType?: string | null;
    status?: string | null;
  } | null | undefined
): boolean {
  if (!release || !workspace) return false;
  if (workspace.identityType !== "artist") return false;
  if (workspace.status === "suspended" || workspace.status === "archived") return false;
  if (release.archived === true) return false;
  if (release.publicEnabled !== true) return false;
  const status = String(release.status || "").trim().toLowerCase();
  if (!PUBLIC_RELEASE_COVER_STATUSES.has(status)) return false;
  const coverStatus = String(release.coverStatus || "").trim().toLowerCase();
  if (coverStatus !== "approved" && coverStatus !== "delivered") return false;
  return true;
}

