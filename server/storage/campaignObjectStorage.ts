import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type CampaignMediaInput = {
  fileName: string;
  buffer: Buffer;
  contentType: string;
  category: string;
  workspaceId: string;
  releaseId: string;
};

type CampaignMetadata = CampaignMediaInput & {
  retention: "draft" | "delivered";
  createdAt: string;
  sha256: string;
};

function mediaDirectory(): string {
  const configured = process.env.KEEDOHUB_OBJECT_STORAGE_DIR || process.env.KEEDOHUB_COVER_DIR || "./storage/covers";
  const dir = path.resolve(configured);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeFileName(fileName: string): string | null {
  if (typeof fileName !== "string" || !/^[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|mp4|wav)$/i.test(fileName)) return null;
  return fileName;
}

export function resolveLocalCampaignMediaPath(fileName: string): string | null {
  const safe = safeFileName(fileName);
  if (!safe) return null;
  const dir = mediaDirectory();
  const resolved = path.resolve(dir, safe);
  return resolved.startsWith(`${dir}${path.sep}`) ? resolved : null;
}

function metadataPath(fileName: string): string | null {
  const resolved = resolveLocalCampaignMediaPath(fileName);
  return resolved ? `${resolved}.meta.json` : null;
}

export function storeCampaignMediaSync(input: CampaignMediaInput) {
  const destination = resolveLocalCampaignMediaPath(input.fileName);
  const sidecar = metadataPath(input.fileName);
  if (!destination || !sidecar || !Buffer.isBuffer(input.buffer)) throw new Error("Invalid campaign media input");
  const temp = `${destination}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const metadata: CampaignMetadata = {
    ...input,
    retention: "draft",
    createdAt: new Date().toISOString(),
    sha256: crypto.createHash("sha256").update(input.buffer).digest("hex"),
  };
  try {
    fs.writeFileSync(temp, input.buffer, { flag: "wx", mode: 0o600 });
    fs.renameSync(temp, destination);
    const metaTemp = `${sidecar}.${process.pid}.tmp`;
    fs.writeFileSync(metaTemp, JSON.stringify(metadata), { mode: 0o600 });
    fs.renameSync(metaTemp, sidecar);
  } catch (error) {
    try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch { /* best-effort temp cleanup */ }
    throw error;
  }
  return { fileName: input.fileName, path: destination, sizeBytes: input.buffer.length, sha256: metadata.sha256 };
}

function s3Settings() {
  const endpoint = process.env.OBJECT_STORAGE_ENDPOINT;
  const bucket = process.env.OBJECT_STORAGE_BUCKET;
  const accessKey = process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
  const secretKey = process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKey || !secretKey) throw new Error("S3-compatible object storage is not fully configured");
  return { endpoint: new URL(endpoint), bucket, accessKey, secretKey, region: process.env.OBJECT_STORAGE_REGION || "us-east-1" };
}

function signS3Request(method: string, objectKey: string, body: Buffer, contentType?: string) {
  const config = s3Settings();
  const now = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = now.slice(0, 8);
  const host = config.endpoint.host;
  const canonicalUri = `${config.endpoint.pathname.replace(/\/$/, "")}/${encodeURIComponent(config.bucket)}/${objectKey.split("/").map(encodeURIComponent).join("/")}`;
  const payloadHash = crypto.createHash("sha256").update(body).digest("hex");
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": now,
    ...(contentType ? { "content-type": contentType } : {}),
  };
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((name) => `${name}:${headers[name].trim()}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = [method, canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${date}/${config.region}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${now}\n${scope}\n${crypto.createHash("sha256").update(canonicalRequest).digest("hex")}`;
  const hmac = (key: Buffer | string, value: string) => crypto.createHmac("sha256", key).update(value).digest();
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${config.secretKey}`, date), config.region), "s3"), "aws4_request");
  const signature = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return { url: new URL(canonicalUri, config.endpoint), headers: { ...headers, Authorization: authorization } };
}

export async function storeCampaignMediaDurable(input: CampaignMediaInput) {
  const stored = storeCampaignMediaSync(input);
  if (process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER === "s3_compatible") {
    const request = signS3Request("PUT", input.fileName, input.buffer, input.contentType);
    const response = await fetch(request.url, { method: "PUT", headers: request.headers, body: input.buffer });
    if (!response.ok) throw new Error(`Object storage upload failed (${response.status})`);
  }
  return stored;
}

export async function hydrateCampaignMediaIfMissing(fileName: string): Promise<string | null> {
  const local = resolveLocalCampaignMediaPath(fileName);
  if (!local) return null;
  if (fs.existsSync(local)) return local;
  if (process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER !== "s3_compatible") return null;
  const request = signS3Request("GET", fileName, Buffer.alloc(0));
  const response = await fetch(request.url, { method: "GET", headers: request.headers });
  if (!response.ok) return null;
  const body = Buffer.from(await response.arrayBuffer());
  const temp = `${local}.${process.pid}.tmp`;
  fs.writeFileSync(temp, body, { mode: 0o600 });
  fs.renameSync(temp, local);
  return local;
}

export function promoteCampaignMediaRetention(fileName: string, retention: "draft" | "delivered") {
  const sidecar = metadataPath(fileName);
  if (!sidecar || !fs.existsSync(sidecar)) return false;
  const metadata = JSON.parse(fs.readFileSync(sidecar, "utf8")) as CampaignMetadata;
  metadata.retention = retention;
  const temp = `${sidecar}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(metadata), { mode: 0o600 });
  fs.renameSync(temp, sidecar);
  return true;
}

export function pruneSupersededCampaignObjects(options: {
  workspaceId: string;
  releaseId: string;
  retainUrlsOrFileNames?: string[];
  maxDraftAgeMs?: number;
}) {
  const retained = new Set((options.retainUrlsOrFileNames || []).map((value) => value.split("/").pop()));
  let retainedCount = 0;
  let deletedCount = 0;
  const dir = mediaDirectory();
  const maxAge = options.maxDraftAgeMs ?? 7 * 24 * 60 * 60 * 1000;
  for (const entry of fs.readdirSync(dir)) {
    if (!entry.endsWith(".meta.json")) continue;
    const fileName = entry.slice(0, -".meta.json".length);
    try {
      const sidecar = path.join(dir, entry);
      const meta = JSON.parse(fs.readFileSync(sidecar, "utf8")) as CampaignMetadata;
      if (meta.workspaceId !== options.workspaceId || meta.releaseId !== options.releaseId) continue;
      if (meta.retention === "delivered" || retained.has(fileName) || Date.now() - Date.parse(meta.createdAt) < maxAge) {
        retainedCount++;
        continue;
      }
      const filePath = resolveLocalCampaignMediaPath(fileName);
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
      fs.unlinkSync(sidecar);
      deletedCount++;
    } catch {
      retainedCount++;
    }
  }
  return { retainedCount, deletedCount };
}

function tokenSecret(): string {
  return process.env.KEEDOHUB_CAMPAIGN_MEDIA_SIGNING_SECRET || process.env.KEEDOHUB_AUDIO_SIGNING_SECRET || process.env.AUTH_SECRET || "";
}

export function mintCampaignMediaToken(input: { fileName: string; workspaceId: string; releaseId: string; userId: string; ttlSeconds?: number }) {
  if (!tokenSecret()) throw new Error("Campaign media signing secret is not configured");
  if (!safeFileName(input.fileName)) throw new Error("Invalid campaign media file name");
  const payload = Buffer.from(JSON.stringify({ ...input, exp: Math.floor(Date.now() / 1000) + Math.max(1, Math.min(input.ttlSeconds || 300, 3600)) })).toString("base64url");
  return { token: `${payload}.${crypto.createHmac("sha256", tokenSecret()).update(payload).digest("base64url")}` };
}

export function verifyCampaignMediaToken(token: string, fileName: string, workspaceId: string, releaseId: string) {
  try {
    const [payload, signature] = token.split(".");
    if (!payload || !signature || !tokenSecret() || !safeFileName(fileName)) return { ok: false };
    const expected = crypto.createHmac("sha256", tokenSecret()).update(payload).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return { ok: false };
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return { ok: data.fileName === fileName && data.workspaceId === workspaceId && data.releaseId === releaseId && data.exp > Math.floor(Date.now() / 1000) };
  } catch {
    return { ok: false };
  }
}
