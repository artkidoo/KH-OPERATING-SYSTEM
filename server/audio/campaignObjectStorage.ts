import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ensureCoverStorageDir } from "./imageInspector.js";
import { isStrongSecret } from "../config/productionConfig.js";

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

interface S3Config {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

function getS3Config(): S3Config | null {
  const driver = (process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER || "").trim().toLowerCase();
  if (driver !== "s3_compatible") return null;

  const endpoint = (process.env.OBJECT_STORAGE_ENDPOINT || "").trim().replace(/\/+$/, "");
  const bucket = (process.env.OBJECT_STORAGE_BUCKET || "").trim();
  const accessKeyId = (process.env.OBJECT_STORAGE_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY || "").trim();
  const region = (process.env.OBJECT_STORAGE_REGION || "us-east-1").trim();

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return { endpoint, bucket, accessKeyId, secretAccessKey, region };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function buildSigV4Headers(params: {
  method: "PUT" | "GET" | "HEAD" | "DELETE";
  url: URL;
  payload: Buffer;
  contentType?: string;
  config: S3Config;
}): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.payload);

  const canonicalHeadersList: Array<[string, string]> = [
    ["host", params.url.host],
    ["x-amz-content-sha256", payloadHash],
    ["x-amz-date", amzDate],
  ];
  if (params.contentType) {
    canonicalHeadersList.push(["content-type", params.contentType]);
  }
  canonicalHeadersList.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = canonicalHeadersList.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = canonicalHeadersList.map(([k]) => k).join(";");

  const canonicalRequest = [
    params.method,
    params.url.pathname,
    params.url.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${params.config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${params.config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.config.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  const headers: Record<string, string> = {
    Authorization: `AWS4-HMAC-SHA256 Credential=${params.config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (params.contentType) {
    headers["Content-Type"] = params.contentType;
  }
  return headers;
}

function buildObjectUrl(config: S3Config, safeName: string): URL {
  return new URL(`${config.endpoint}/${encodeURIComponent(config.bucket)}/${encodeURIComponent(safeName)}`);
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
  const local = storeCampaignMediaSync(params);
  const s3 = getS3Config();
  if (!s3) {
    return local;
  }

  const url = buildObjectUrl(s3, local.fileName);
  const headers = buildSigV4Headers({
    method: "PUT",
    url,
    payload: params.buffer,
    contentType: local.contentType,
    config: s3,
  });

  const resp = await fetch(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(params.buffer),
  });
  if (!resp.ok) {
    throw new Error(`S3-compatible object PUT failed with HTTP ${resp.status} for ${local.fileName}`);
  }

  return {
    ...local,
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

  const s3 = getS3Config();
  if (!s3) return null;

  try {
    const url = buildObjectUrl(s3, safeName);
    const headers = buildSigV4Headers({
      method: "GET",
      url,
      payload: Buffer.alloc(0),
      config: s3,
    });
    const resp = await fetch(url, { method: "GET", headers });
    if (!resp.ok) return null;

    const arrayBuf = await resp.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length === 0) return null;

    writeFileAtomicSync(localPath, buffer);
    const now = new Date().toISOString();
    const existing = readMetaSync(safeName);
    writeMetaSync({
      fileName: safeName,
      contentType: resp.headers.get("content-type") || existing?.contentType || inferContentType(safeName),
      category: existing?.category,
      workspaceId: existing?.workspaceId,
      releaseId: existing?.releaseId,
      retention: existing?.retention ?? "delivered",
      sizeBytes: buffer.length,
      sha256: sha256Hex(buffer),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });

    return localPath;
  } catch {
    return null;
  }
}

export function promoteCampaignMediaRetention(
  fileNameOrUrl: string,
  retention: CampaignMediaRetention
): boolean {
  const safeName = extractSafeFileName(fileNameOrUrl);
  if (!safeName) return false;
  const localPath = resolveLocalCampaignMediaPath(safeName);
  if (!localPath || !fs.existsSync(localPath)) return false;

  const existing = readMetaSync(safeName);
  const now = new Date().toISOString();
  const stat = fs.statSync(localPath);
  writeMetaSync({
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
  });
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
