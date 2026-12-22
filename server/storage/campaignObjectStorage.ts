import crypto from "crypto";
import fs from "fs";
import path from "path";
import http from "http";
import https from "https";
import { ensureCoverStorageDir } from "../audio/imageInspector.js";

const MEDIA_SECRET = process.env.SESSION_SECRET || "keedohub_media_signing_secret_excellence_2026";

export interface StoredCampaignMediaResult {
  localPath: string;
  publicUrl: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
}

export interface StoreCampaignMediaParams {
  fileName: string;
  buffer: Buffer;
  contentType?: string;
  category?: string;
  workspaceId?: string;
  releaseId?: string;
}

export interface CampaignMediaMetadata {
  fileName: string;
  contentType: string;
  category: string;
  workspaceId: string;
  releaseId: string;
  retentionStatus: "draft" | "delivered" | "retained";
  createdAt: number;
}

function ensureMetaDir(): string {
  const dir = path.join(ensureCoverStorageDir(), ".meta");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function resolveLocalCampaignMediaPath(raw: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  let clean = raw.trim();
  if (clean.startsWith("/uploads/covers/")) {
    clean = clean.slice("/uploads/covers/".length);
  }
  if (clean.includes("/") || clean.includes("\\") || clean.includes("..") || clean.includes("%2e")) {
    return null;
  }
  if (!/^[a-zA-Z0-9_.-]+\.(png|jpg|jpeg|webp|mp4)$/i.test(clean)) {
    return null;
  }
  const dir = ensureCoverStorageDir();
  const fullPath = path.resolve(dir, clean);
  if (!fullPath.startsWith(dir + path.sep)) {
    return null;
  }
  return fullPath;
}

export function storeCampaignMediaSync(params: StoreCampaignMediaParams): StoredCampaignMediaResult {
  const diskPath = resolveLocalCampaignMediaPath(params.fileName);
  if (!diskPath) {
    throw new Error(`Invalid campaign media file name: ${params.fileName}`);
  }
  const dir = ensureCoverStorageDir();
  const tmpPath = path.resolve(dir, `.${path.basename(diskPath)}.${process.pid}.${Date.now()}.tmp`);
  try {
    fs.writeFileSync(tmpPath, params.buffer);
    fs.renameSync(tmpPath, diskPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      /* ignore */
    }
    throw err;
  }

  const metaDir = ensureMetaDir();
  const metaPath = path.join(metaDir, `${path.basename(diskPath)}.json`);
  const meta: CampaignMediaMetadata = {
    fileName: path.basename(diskPath),
    contentType: params.contentType || "application/octet-stream",
    category: params.category || "deliverable",
    workspaceId: params.workspaceId || "",
    releaseId: params.releaseId || "",
    retentionStatus: "draft",
    createdAt: Date.now(),
  };
  try {
    fs.writeFileSync(metaPath, JSON.stringify(meta), "utf8");
  } catch {
    /* ignore meta error */
  }

  return {
    localPath: diskPath,
    publicUrl: `/uploads/covers/${path.basename(diskPath)}`,
    fileName: path.basename(diskPath),
    sizeBytes: params.buffer.length,
    sha256: crypto.createHash("sha256").update(params.buffer).digest("hex"),
  };
}

export function promoteCampaignMediaRetention(fileNameOrUrl: string, status: "delivered" | "retained" | "draft"): void {
  let fileName = String(fileNameOrUrl || "").trim();
  if (fileName.startsWith("/uploads/covers/")) {
    fileName = fileName.slice("/uploads/covers/".length);
  }
  const metaDir = ensureMetaDir();
  const metaPath = path.join(metaDir, `${fileName}.json`);
  if (fs.existsSync(metaPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(metaPath, "utf8")) as CampaignMediaMetadata;
      data.retentionStatus = status;
      fs.writeFileSync(metaPath, JSON.stringify(data), "utf8");
    } catch {
      /* ignore */
    }
  }
}

export function pruneSupersededCampaignObjects(params: {
  workspaceId: string;
  releaseId: string;
  retainUrlsOrFileNames?: string[];
  maxDraftAgeMs?: number;
}): { retainedCount: number; prunedCount: number } {
  const metaDir = ensureMetaDir();
  const retainedSet = new Set(
    (params.retainUrlsOrFileNames || []).map((x) => (x.startsWith("/uploads/covers/") ? x.slice("/uploads/covers/".length) : x))
  );
  const now = Date.now();
  const maxAge = params.maxDraftAgeMs ?? 24 * 3600 * 1000;
  let retainedCount = 0;
  let prunedCount = 0;

  if (!fs.existsSync(metaDir)) {
    return { retainedCount: 0, prunedCount: 0 };
  }

  const entries = fs.readdirSync(metaDir);
  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;
    const metaPath = path.join(metaDir, entry);
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as CampaignMediaMetadata;
      if (meta.workspaceId === params.workspaceId && meta.releaseId === params.releaseId) {
        const isRetained = retainedSet.has(meta.fileName) || meta.retentionStatus !== "draft";
        const isExpired = now - (meta.createdAt || 0) >= maxAge;
        if (!isRetained && isExpired) {
          const filePath = resolveLocalCampaignMediaPath(meta.fileName);
          if (filePath && fs.existsSync(filePath)) {
            try {
              fs.unlinkSync(filePath);
            } catch {
              /* ignore */
            }
          }
          try {
            fs.unlinkSync(metaPath);
          } catch {
            /* ignore */
          }
          prunedCount++;
        } else {
          retainedCount++;
        }
      }
    } catch {
      /* ignore corrupted meta */
    }
  }

  return { retainedCount, prunedCount };
}

export function mintCampaignMediaToken(params: {
  fileName: string;
  workspaceId: string;
  releaseId: string;
  userId: string;
  ttlSeconds?: number;
}): { token: string } {
  const exp = Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? 3600);
  const payload = {
    f: params.fileName,
    w: params.workspaceId,
    r: params.releaseId,
    u: params.userId,
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", MEDIA_SECRET).update(payloadB64).digest("base64url");
  return { token: `${payloadB64}.${sig}` };
}

export function verifyCampaignMediaToken(
  token: string,
  fileName: string,
  workspaceId: string,
  releaseId: string
): { ok: boolean; reason?: string } {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return { ok: false, reason: "malformed_token" };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, reason: "malformed_token" };
  }
  const [payloadB64, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", MEDIA_SECRET).update(payloadB64).digest("base64url");
  const bufSig = Buffer.from(sig);
  const bufExpected = Buffer.from(expectedSig);
  if (bufSig.length !== bufExpected.length || !crypto.timingSafeEqual(bufSig, bufExpected)) {
    return { ok: false, reason: "invalid_signature" };
  }
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) {
      return { ok: false, reason: "expired" };
    }
    if (payload.f !== fileName) {
      return { ok: false, reason: "file_mismatch" };
    }
    if (payload.w !== workspaceId) {
      return { ok: false, reason: "workspace_mismatch" };
    }
    if (payload.r !== releaseId) {
      return { ok: false, reason: "release_mismatch" };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "payload_parse_error" };
  }
}

export async function storeCampaignMediaDurable(params: StoreCampaignMediaParams): Promise<StoredCampaignMediaResult> {
  const result = storeCampaignMediaSync(params);
  if (process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER === "s3_compatible") {
    const endpoint = process.env.OBJECT_STORAGE_ENDPOINT;
    const bucket = process.env.OBJECT_STORAGE_BUCKET;
    if (endpoint && bucket) {
      const url = new URL(`/${bucket}/${params.fileName}`, endpoint);
      await new Promise<void>((resolve, reject) => {
        const client = url.protocol === "https:" ? https : http;
        const req = client.request(
          url.toString(),
          {
            method: "PUT",
            headers: {
              "Content-Type": params.contentType || "application/octet-stream",
              "Content-Length": params.buffer.length,
            },
          },
          (res) => {
            res.resume();
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
              resolve();
            } else {
              reject(new Error(`S3 upload failed: HTTP ${res.statusCode}`));
            }
          }
        );
        req.on("error", reject);
        req.write(params.buffer);
        req.end();
      });
    }
  }
  return result;
}

export async function hydrateCampaignMediaIfMissing(fileName: string): Promise<string | null> {
  const localPath = resolveLocalCampaignMediaPath(fileName);
  if (localPath && fs.existsSync(localPath)) {
    return localPath;
  }
  if (!localPath) return null;

  if (process.env.KEEDOHUB_OBJECT_STORAGE_DRIVER === "s3_compatible") {
    const endpoint = process.env.OBJECT_STORAGE_ENDPOINT;
    const bucket = process.env.OBJECT_STORAGE_BUCKET;
    if (endpoint && bucket) {
      const url = new URL(`/${bucket}/${fileName}`, endpoint);
      try {
        const buf = await new Promise<Buffer>((resolve, reject) => {
          const client = url.protocol === "https:" ? https : http;
          const req = client.request(url.toString(), { method: "GET" }, (res) => {
            if (res.statusCode !== 200) {
              res.resume();
              return reject(new Error(`S3 download status: ${res.statusCode}`));
            }
            const chunks: Buffer[] = [];
            res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
            res.on("end", () => resolve(Buffer.concat(chunks)));
          });
          req.on("error", reject);
          req.end();
        });
        if (buf && buf.length > 0) {
          fs.writeFileSync(localPath, buf);
          return localPath;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}
