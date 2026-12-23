import crypto from "node:crypto";
import { Readable } from "node:stream";

export type ObjectStorageDriver = "posix" | "s3_compatible";

export interface S3ObjectStorageConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  isR2: boolean;
}

export interface ObjectStorageSummary {
  driver: ObjectStorageDriver;
  configured: boolean;
  provider: "cloudflare_r2" | "s3_compatible" | "local_posix";
  bucketConfigured: boolean;
  endpointConfigured: boolean;
  region: string;
}

export type ObjectStorageFetchFn = typeof fetch;

const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const EMPTY_PAYLOAD_SHA256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

let fetchOverride: ObjectStorageFetchFn | null = null;

/**
 * Allows isolated tests to intercept outbound R2/S3 HTTP requests without network calls.
 */
export function setObjectStorageFetchOverride(fn: ObjectStorageFetchFn | null): void {
  fetchOverride = fn;
}

function getFetch(): ObjectStorageFetchFn {
  return fetchOverride || globalThis.fetch;
}

export function normalizeStorageDriver(raw?: string): ObjectStorageDriver {
  const val = (raw || "").trim().toLowerCase();
  if (val === "s3_compatible" || val === "r2" || val === "cloudflare_r2") {
    return "s3_compatible";
  }
  return "posix";
}

export function resolveObjectStorageConfig(
  env: NodeJS.ProcessEnv = process.env
): S3ObjectStorageConfig | null {
  const driver = normalizeStorageDriver(env.KEEDOHUB_OBJECT_STORAGE_DRIVER);
  if (driver !== "s3_compatible") return null;

  const endpoint = (env.OBJECT_STORAGE_ENDPOINT || "").trim().replace(/\/+$/, "");
  const bucket = (env.OBJECT_STORAGE_BUCKET || "").trim();
  const accessKeyId = (env.OBJECT_STORAGE_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (env.OBJECT_STORAGE_SECRET_ACCESS_KEY || "").trim();

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  let isR2 = false;
  try {
    const parsed = new URL(endpoint);
    isR2 = parsed.hostname.toLowerCase().endsWith(".r2.cloudflarestorage.com");
  } catch {
    isR2 = endpoint.toLowerCase().includes(".r2.cloudflarestorage.com");
  }

  const rawRegion = (env.OBJECT_STORAGE_REGION || "").trim();
  const region = rawRegion || (isR2 ? "auto" : "us-east-1");

  return { endpoint, bucket, accessKeyId, secretAccessKey, region, isR2 };
}

export function isObjectStorageConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return resolveObjectStorageConfig(env) !== null;
}

export function getObjectStorageSummary(env: NodeJS.ProcessEnv = process.env): ObjectStorageSummary {
  const driver = normalizeStorageDriver(env.KEEDOHUB_OBJECT_STORAGE_DRIVER);
  const config = resolveObjectStorageConfig(env);
  if (driver === "s3_compatible" && config) {
    return {
      driver: "s3_compatible",
      configured: true,
      provider: config.isR2 ? "cloudflare_r2" : "s3_compatible",
      bucketConfigured: true,
      endpointConfigured: true,
      region: config.region,
    };
  }
  return {
    driver: "posix",
    configured: false,
    provider: "local_posix",
    bucketConfigured: Boolean((env.OBJECT_STORAGE_BUCKET || "").trim()),
    endpointConfigured: Boolean((env.OBJECT_STORAGE_ENDPOINT || "").trim()),
    region: (env.OBJECT_STORAGE_REGION || "").trim() || "local",
  };
}

export function sanitizeObjectKey(rawKey: string): string {
  const key = String(rawKey || "").trim();
  if (
    !key ||
    key.startsWith("/") ||
    key.includes("\\") ||
    key.includes("\0") ||
    key.split("/").some((seg) => !seg || seg === "." || seg === "..")
  ) {
    throw new Error(`Invalid object storage key: "${rawKey}"`);
  }
  return key;
}

export function buildObjectUrl(config: S3ObjectStorageConfig, key: string): URL {
  const safeKey = sanitizeObjectKey(key);
  const encodedKey = safeKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return new URL(`${config.endpoint}/${encodeURIComponent(config.bucket)}/${encodedKey}`);
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

export function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function encodeCanonicalQuery(searchParams: URLSearchParams): string {
  const entries: Array<[string, string]> = [];
  for (const [k, v] of searchParams.entries()) {
    entries.push([encodeURIComponent(k), encodeURIComponent(v)]);
  }
  entries.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  return entries.map(([k, v]) => `${k}=${v}`).join("&");
}

export function buildSigV4Headers(params: {
  method: "PUT" | "GET" | "HEAD" | "DELETE";
  url: URL;
  payload: Buffer;
  contentType?: string;
  cacheControl?: string;
  extraHeaders?: Record<string, string>;
  config: S3ObjectStorageConfig;
}): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = params.payload.length === 0 ? EMPTY_PAYLOAD_SHA256 : sha256Hex(params.payload);

  const canonicalHeadersList: Array<[string, string]> = [
    ["host", params.url.host],
    ["x-amz-content-sha256", payloadHash],
    ["x-amz-date", amzDate],
  ];
  if (params.contentType) {
    canonicalHeadersList.push(["content-type", params.contentType]);
  }
  if (params.cacheControl) {
    canonicalHeadersList.push(["cache-control", params.cacheControl]);
  }
  canonicalHeadersList.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = canonicalHeadersList.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = canonicalHeadersList.map(([k]) => k).join(";");

  const canonicalRequest = [
    params.method,
    params.url.pathname,
    encodeCanonicalQuery(params.url.searchParams),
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
    ...(params.extraHeaders || {}),
  };
  if (params.contentType) {
    headers["Content-Type"] = params.contentType;
  }
  if (params.cacheControl) {
    headers["Cache-Control"] = params.cacheControl;
  }
  return headers;
}

/**
 * Generates a short-lived SigV4 presigned URL for direct-to-R2 PUT or GET operations
 * (useful when bypassing serverless request body limits for very large master audio).
 */
export function createPresignedObjectUrl(params: {
  method: "PUT" | "GET";
  key: string;
  expiresInSeconds?: number;
  contentType?: string;
  responseContentType?: string;
  responseContentDisposition?: string;
  config?: S3ObjectStorageConfig | null;
}): { url: string; expiresAt: string; signedHeaders: Record<string, string> } {
  const config = params.config ?? resolveObjectStorageConfig();
  if (!config) {
    throw new Error("Object storage (Cloudflare R2 / S3-compatible) is not configured.");
  }
  const expiresIn = Math.max(30, Math.min(3600, Math.floor(params.expiresInSeconds ?? 300)));
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;

  const url = buildObjectUrl(config, params.key);
  if (params.method === "GET") {
    if (params.responseContentType) {
      url.searchParams.set("response-content-type", params.responseContentType);
    }
    if (params.responseContentDisposition) {
      url.searchParams.set("response-content-disposition", params.responseContentDisposition);
    }
  }

  const canonicalHeadersList: Array<[string, string]> = [["host", url.host]];
  const clientHeaders: Record<string, string> = {};
  if (params.method === "PUT" && params.contentType) {
    const cleanCt = String(params.contentType).trim();
    if (cleanCt) {
      canonicalHeadersList.push(["content-type", cleanCt]);
      clientHeaders["Content-Type"] = cleanCt;
    }
  }
  canonicalHeadersList.sort((a, b) => a[0].localeCompare(b[0]));
  const signedHeaderNames = canonicalHeadersList.map(([k]) => k).join(";");
  const canonicalHeaders = canonicalHeadersList.map(([k, v]) => `${k}:${v}\n`).join("");

  url.searchParams.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
  url.searchParams.set("X-Amz-Credential", `${config.accessKeyId}/${credentialScope}`);
  url.searchParams.set("X-Amz-Date", amzDate);
  url.searchParams.set("X-Amz-Expires", String(expiresIn));
  url.searchParams.set("X-Amz-SignedHeaders", signedHeaderNames);

  const canonicalRequest = [
    params.method,
    url.pathname,
    encodeCanonicalQuery(url.searchParams),
    canonicalHeaders,
    signedHeaderNames,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, config.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  url.searchParams.set("X-Amz-Signature", signature);
  return {
    url: url.toString(),
    expiresAt: new Date(now.getTime() + expiresIn * 1000).toISOString(),
    signedHeaders: clientHeaders,
  };
}

function makeTimeoutSignal(timeoutMs = DEFAULT_FETCH_TIMEOUT_MS): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

export async function putObject(params: {
  key: string;
  buffer: Buffer;
  contentType?: string;
  cacheControl?: string;
  config?: S3ObjectStorageConfig | null;
}): Promise<{ ok: true; key: string; status: number; etag?: string }> {
  const config = params.config ?? resolveObjectStorageConfig();
  if (!config) {
    throw new Error("Object storage is not configured.");
  }
  const url = buildObjectUrl(config, params.key);
  const headers = buildSigV4Headers({
    method: "PUT",
    url,
    payload: params.buffer,
    contentType: params.contentType,
    cacheControl: params.cacheControl,
    config,
  });

  const resp = await getFetch()(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(params.buffer),
    signal: makeTimeoutSignal(60_000),
  });
  if (!resp.ok) {
    throw new Error(`Object storage PUT failed with HTTP ${resp.status} for key "${params.key}"`);
  }
  return {
    ok: true,
    key: params.key,
    status: resp.status,
    etag: resp.headers.get("etag") || undefined,
  };
}

export async function getObjectBuffer(params: {
  key: string;
  range?: string;
  config?: S3ObjectStorageConfig | null;
}): Promise<{
  ok: boolean;
  status: number;
  buffer: Buffer;
  contentType?: string;
  contentLength?: string;
  contentRange?: string;
}> {
  const config = params.config ?? resolveObjectStorageConfig();
  if (!config) {
    return { ok: false, status: 503, buffer: Buffer.alloc(0) };
  }
  const url = buildObjectUrl(config, params.key);
  const headers = buildSigV4Headers({
    method: "GET",
    url,
    payload: Buffer.alloc(0),
    extraHeaders: params.range ? { Range: params.range } : undefined,
    config,
  });

  const resp = await getFetch()(url, {
    method: "GET",
    headers,
    signal: makeTimeoutSignal(),
  });
  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      buffer: Buffer.alloc(0),
      contentRange: resp.headers.get("content-range") || undefined,
    };
  }
  const arrayBuf = await resp.arrayBuffer();
  return {
    ok: true,
    status: resp.status,
    buffer: Buffer.from(arrayBuf),
    contentType: resp.headers.get("content-type") || undefined,
    contentLength: resp.headers.get("content-length") || undefined,
    contentRange: resp.headers.get("content-range") || undefined,
  };
}

export async function getObjectStream(params: {
  key: string;
  range?: string;
  config?: S3ObjectStorageConfig | null;
}): Promise<{
  ok: boolean;
  status: number;
  stream: Readable | null;
  contentType?: string;
  contentLength?: string;
  contentRange?: string;
  acceptRanges?: string;
}> {
  const config = params.config ?? resolveObjectStorageConfig();
  if (!config) {
    return { ok: false, status: 503, stream: null };
  }
  const url = buildObjectUrl(config, params.key);
  const headers = buildSigV4Headers({
    method: "GET",
    url,
    payload: Buffer.alloc(0),
    extraHeaders: params.range ? { Range: params.range } : undefined,
    config,
  });

  const resp = await getFetch()(url, {
    method: "GET",
    headers,
    signal: makeTimeoutSignal(60_000),
  });

  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      stream: null,
      contentRange: resp.headers.get("content-range") || undefined,
    };
  }

  let stream: Readable | null = null;
  if (resp.body) {
    stream = Readable.fromWeb(resp.body as any);
  } else {
    const ab = await resp.arrayBuffer();
    stream = Readable.from([Buffer.from(ab)]);
  }

  return {
    ok: true,
    status: resp.status,
    stream,
    contentType: resp.headers.get("content-type") || undefined,
    contentLength: resp.headers.get("content-length") || undefined,
    contentRange: resp.headers.get("content-range") || undefined,
    acceptRanges: resp.headers.get("accept-ranges") || undefined,
  };
}

export async function headObject(params: {
  key: string;
  config?: S3ObjectStorageConfig | null;
}): Promise<{
  ok: boolean;
  exists: boolean;
  status: number;
  sizeBytes?: number;
  contentType?: string;
  etag?: string;
}> {
  const config = params.config ?? resolveObjectStorageConfig();
  if (!config) {
    return { ok: false, exists: false, status: 503 };
  }
  const url = buildObjectUrl(config, params.key);
  const headers = buildSigV4Headers({
    method: "HEAD",
    url,
    payload: Buffer.alloc(0),
    config,
  });

  const resp = await getFetch()(url, {
    method: "HEAD",
    headers,
    signal: makeTimeoutSignal(15_000),
  });
  if (resp.status === 404) {
    return { ok: true, exists: false, status: 404 };
  }
  if (!resp.ok) {
    return { ok: false, exists: false, status: resp.status };
  }
  const rawLen = resp.headers.get("content-length");
  const sizeBytes = rawLen && Number.isFinite(Number(rawLen)) ? Number(rawLen) : undefined;
  return {
    ok: true,
    exists: true,
    status: resp.status,
    sizeBytes,
    contentType: resp.headers.get("content-type") || undefined,
    etag: resp.headers.get("etag") || undefined,
  };
}

export async function deleteObject(params: {
  key: string;
  config?: S3ObjectStorageConfig | null;
}): Promise<{ ok: boolean; status: number }> {
  const config = params.config ?? resolveObjectStorageConfig();
  if (!config) {
    return { ok: false, status: 503 };
  }
  const url = buildObjectUrl(config, params.key);
  const headers = buildSigV4Headers({
    method: "DELETE",
    url,
    payload: Buffer.alloc(0),
    config,
  });

  const resp = await getFetch()(url, {
    method: "DELETE",
    headers,
    signal: makeTimeoutSignal(15_000),
  });
  // S3/R2 return 204 or 404 when deleting an already-absent key; both are safe.
  return {
    ok: resp.ok || resp.status === 404,
    status: resp.status,
  };
}
