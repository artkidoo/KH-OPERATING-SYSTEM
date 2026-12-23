import type { Request, Response, NextFunction } from "express";
import type { WorkspaceRecord, IdentityType } from "../db";
import { isDevTempDemoEnabled } from "../config/devDemoConfig";

export type ServerMembershipPlan =
  | "artist_free"
  | "artist_pro"
  | "artist_premier"
  | "brand_free"
  | "brand_pro";

/**
 * Server-authoritative membership plan resolution.
 * Never trusts client-supplied entitlement claims.
 */
export function resolveServerWorkspacePlan(
  workspace: Pick<WorkspaceRecord, "identityType" | "settings"> | undefined | null,
  evaluatedTier?: "free" | "pro" | "premier"
): ServerMembershipPlan {
  const identity: IdentityType = workspace?.identityType === "brand" ? "brand" : "artist";
  const rawTier =
    evaluatedTier || (workspace?.settings as Record<string, unknown> | undefined)?.membershipTier;
  const normalized = typeof rawTier === "string" ? rawTier.toLowerCase().trim() : "";
  if (normalized === "premier" || normalized === "artist_premier") {
    return identity === "artist" ? "artist_premier" : "brand_pro";
  }
  if (
    normalized === "pro" ||
    normalized === "artist_pro" ||
    normalized === "brand_pro"
  ) {
    return `${identity}_pro` as ServerMembershipPlan;
  }
  return `${identity}_free` as ServerMembershipPlan;
}

/**
 * Demo authentication availability check.
 * Production disables demo authentication by default unless explicitly opted in via ALLOW_DEMO_MODE=true.
 * Even when enabled in dev/staging, /api/auth/demo NEVER allows administrative or support roles.
 */
export function isDemoModeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const isProd = (env.NODE_ENV || "").toLowerCase().trim() === "production";
  if (!isProd) {
    return isDevTempDemoEnabled(env);
  }
  return (env.ALLOW_DEMO_MODE || "").toLowerCase().trim() === "true";
}

// -----------------------------------------------------------------------------
// In-memory sliding/fixed-window rate limiting for Auth and AI routes
// -----------------------------------------------------------------------------
interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function resetRateLimitBuckets(): void {
  rateBuckets.clear();
}

export function createRateLimiter(options: {
  namespace: string;
  windowMs?: number;
  getLimit: (req: Request) => number;
  getKey?: (req: Request) => string;
  errorMessage?: string;
}) {
  const windowMs = options.windowMs ?? 60_000;
  return (req: Request, res: Response, next: NextFunction) => {
    const limit = Math.max(1, options.getLimit(req));
    const userId = (req as any).user?.id;
    const identityKey = options.getKey
      ? options.getKey(req)
      : userId
      ? `user:${userId}`
      : `ip:${req.ip || req.socket?.remoteAddress || "unknown"}`;
    const bucketKey = `${options.namespace}:${identityKey}`;
    const now = Date.now();

    let bucket = rateBuckets.get(bucketKey);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(bucketKey, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, limit - bucket.count);
    res.setHeader("X-RateLimit-Limit", String(limit));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (bucket.count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        error: options.errorMessage || "Rate limit exceeded. Please retry shortly.",
        retryAfterSeconds: retryAfterSec,
      });
    }

    // Periodic lazy cleanup to keep bucket map bounded
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now >= v.resetAt) rateBuckets.delete(k);
      }
    }

    return next();
  };
}

// -----------------------------------------------------------------------------
// Input & Asset URL Validation Helpers
// -----------------------------------------------------------------------------
export function validateBoundedString(
  value: unknown,
  fieldName: string,
  options: { required?: boolean; minLength?: number; maxLength?: number } = {}
): { ok: true; value: string; error: string } | { ok: false; value: string; error: string } {
  const { required = false, minLength = 0, maxLength = 2000 } = options;
  if (value === undefined || value === null || value === "") {
    if (required) {
      return { ok: false, value: "", error: `${fieldName} is required` };
    }
    return { ok: true, value: "", error: "" };
  }
  if (typeof value !== "string") {
    return { ok: false, value: "", error: `${fieldName} must be a string` };
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) {
    return { ok: false, value: "", error: `${fieldName} is required` };
  }
  if (trimmed.length < minLength) {
    return { ok: false, value: "", error: `${fieldName} must be at least ${minLength} characters` };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, value: "", error: `${fieldName} exceeds maximum length of ${maxLength} characters` };
  }
  return { ok: true, value: trimmed, error: "" };
}

export function isValidEmailFormat(email: unknown): boolean {
  if (typeof email !== "string") return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

const SAFE_DATA_URI_PREFIXES = [
  "data:image/png;base64,",
  "data:image/jpeg;base64,",
  "data:image/jpg;base64,",
  "data:image/webp;base64,",
  "data:image/gif;base64,",
  "data:audio/mpeg;base64,",
  "data:audio/mp3;base64,",
  "data:audio/wav;base64,",
  "data:audio/x-wav;base64,",
  "data:audio/wave;base64,",
  "data:audio/ogg;base64,",
  "data:audio/aac;base64,",
  "data:audio/mp4;base64,",
  "data:audio/flac;base64,",
  "data:audio/webm;base64,",
  "data:video/mp4;base64,",
  "data:video/webm;base64,",
  "data:video/quicktime;base64,",
  "data:video/ogg;base64,",
  "data:application/pdf;base64,",
];

function isBlockedIpv4(octets: number[]): boolean {
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8 (unspecified / "this host")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918 private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918 private)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918 private)
  if (a >= 224) return true; // 224.0.0.0/4 multicast, 240.0.0.0/4 reserved, 255.255.255.255
  return false;
}

function parseIpv4Dotted(host: string): number[] | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  if (!parts.every((p) => /^\d{1,3}$/.test(p))) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => n < 0 || n > 255)) return null;
  return nums;
}

export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!host) return true;

  // Reject localhost, localhost subdomains, and internal metadata/local names
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "localhost.localdomain" ||
    host.endsWith(".localhost.localdomain") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal" ||
    host === "metadata.goog" ||
    host === "metadata" ||
    host === "instance-data"
  ) {
    return true;
  }

  // Reject plain IPv4 loopback, unspecified, private, link-local, CGNAT, multicast/reserved
  const ipv4 = parseIpv4Dotted(host);
  if (ipv4) {
    return isBlockedIpv4(ipv4);
  }

  // Reject IPv6 loopback, unspecified, unique-local (fc00::/7), link-local (fe80::/10),
  // multicast (ff00::/8), and IPv4-mapped IPv6 addresses (::ffff:a.b.c.d or ::ffff:xxxx:xxxx)
  if (host.includes(":")) {
    const cleanV6 = host.split("%")[0]; // Strip zone identifier (e.g. fe80::1%eth0)
    if (cleanV6 === "::" || cleanV6 === "::1" || cleanV6 === "0:0:0:0:0:0:0:1" || cleanV6 === "0:0:0:0:0:0:0:0") {
      return true;
    }
    const mappedDottedMatch = cleanV6.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
    if (mappedDottedMatch) {
      const mapped = parseIpv4Dotted(mappedDottedMatch[1]);
      return mapped ? isBlockedIpv4(mapped) : true;
    }
    const mappedHexMatch = cleanV6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHexMatch) {
      const hi = parseInt(mappedHexMatch[1], 16);
      const lo = parseInt(mappedHexMatch[2], 16);
      return isBlockedIpv4([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
    }
    const firstHextetMatch = cleanV6.match(/^([0-9a-f]{1,4}):/);
    if (firstHextetMatch) {
      const firstHextet = parseInt(firstHextetMatch[1], 16);
      if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
      if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
      if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
      if (firstHextet === 0) {
        // Also catch expanded loopback/unspecified or IPv4-compatible/mapped forms
        const expanded = cleanV6.split(":");
        const last = expanded[expanded.length - 1];
        if (last === "1" && expanded.slice(0, -1).every((g) => g === "" || /^0+$/.test(g))) return true;
        if (expanded.every((g) => g === "" || /^0+$/.test(g))) return true;
        const lastV4 = parseIpv4Dotted(last);
        if (lastV4 && isBlockedIpv4(lastV4)) return true;
      }
    }
  }

  return false;
}

export function isSafeAssetUrl(url: unknown): boolean {
  if (typeof url !== "string") return false;
  if (/[\x00-\x1f\x7f]/.test(url)) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 25_000_000) return false;
  const lower = trimmed.toLowerCase();

  if (lower.startsWith("//") || lower.startsWith("/\\")) {
    return false;
  }

  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return false;
      }
      if (parsed.username || parsed.password) {
        return false;
      }
      if (isBlockedHost(parsed.hostname)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  if (lower.startsWith("/uploads/")) {
    if (trimmed.includes("\\") || trimmed.includes("?") || trimmed.includes("#")) {
      return false;
    }
    let decoded = trimmed;
    for (let i = 0; i < 3; i += 1) {
      try {
        const next = decodeURIComponent(decoded);
        if (next === decoded) break;
        decoded = next;
      } catch {
        return false;
      }
    }
    if (/[\x00-\x1f\x7f\\]/.test(decoded)) return false;
    const segments = decoded.split("/");
    if (segments.some((seg) => seg === ".." || seg === ".")) {
      return false;
    }
    return decoded.startsWith("/uploads/") && decoded.length > "/uploads/".length;
  }

  if (lower.startsWith("data:")) {
    const matchedPrefix = SAFE_DATA_URI_PREFIXES.find((prefix) => lower.startsWith(prefix));
    if (!matchedPrefix) return false;
    const payload = trimmed.slice(matchedPrefix.length).trim();
    if (!payload) return false;
    return /^[A-Za-z0-9+/=]+$/.test(payload);
  }

  return false;
}

export function validateAssetUrlField(
  url: unknown,
  fieldName = "url",
  options: { required?: boolean } = {}
): { ok: true; value: string | undefined; error: string } | { ok: false; value: undefined; error: string } {
  const { required = false } = options;
  if (url === undefined || url === null || url === "") {
    if (required) {
      return { ok: false, value: undefined, error: `A valid ${fieldName} is required` };
    }
    return { ok: true, value: undefined, error: "" };
  }
  if (!isSafeAssetUrl(url)) {
    return {
      ok: false,
      value: undefined,
      error: `${fieldName} must be a valid http(s) URL, /uploads/ path, or supported media base64 data URI`,
    };
  }
  return { ok: true, value: (url as string).trim(), error: "" };
}

export const SAFE_DELIVERABLE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/ogg",
  "audio/aac",
  "audio/mp4",
  "audio/flac",
  "audio/webm",
  "application/pdf",
  "application/zip",
]);

export const MAX_DELIVERABLE_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB ceiling

export function validateDeliverableFileSpec(input: {
  fileType?: unknown;
  fileSizeBytes?: unknown;
  previewUrl?: unknown;
  fileUrl?: unknown;
}): { ok: true; fileType?: string; fileSizeBytes?: number } | { ok: false; error: string } {
  const { fileType, fileSizeBytes, previewUrl, fileUrl } = input;
  const checkExt = (u: unknown): boolean => {
    if (typeof u !== "string" || !u.trim()) return true;
    const lower = u.trim().toLowerCase().split("?")[0].split("#")[0];
    if (lower.startsWith("data:")) return true; // already gated by SAFE_DATA_URI_PREFIXES
    return !(
      lower.endsWith(".svg") ||
      lower.endsWith(".html") ||
      lower.endsWith(".htm") ||
      lower.endsWith(".exe") ||
      lower.endsWith(".sh") ||
      lower.endsWith(".bat") ||
      lower.endsWith(".js") ||
      lower.endsWith(".mjs")
    );
  };
  if (!checkExt(previewUrl) || !checkExt(fileUrl)) {
    return { ok: false, error: "Unsupported or unsafe deliverable file extension (SVG, HTML, and executables are blocked)." };
  }
  let normalizedType: string | undefined;
  if (fileType !== undefined && fileType !== null && String(fileType).trim() !== "") {
    normalizedType = String(fileType).trim().toLowerCase();
    if (!SAFE_DELIVERABLE_MIME_TYPES.has(normalizedType)) {
      return { ok: false, error: `Unsupported deliverable MIME type '${normalizedType}'.` };
    }
  }
  let normalizedBytes: number | undefined;
  if (fileSizeBytes !== undefined && fileSizeBytes !== null && fileSizeBytes !== "") {
    const num = Number(fileSizeBytes);
    if (!Number.isFinite(num) || num <= 0) {
      return { ok: false, error: "fileSizeBytes must be a positive number." };
    }
    if (num > MAX_DELIVERABLE_SIZE_BYTES) {
      return { ok: false, error: "Deliverable file exceeds maximum allowed size of 500 MB." };
    }
    normalizedBytes = Math.round(num);
  }
  return { ok: true, fileType: normalizedType, fileSizeBytes: normalizedBytes };
}

export const ALLOWED_CREATIVE_BRAIN_TOOLS = new Set([
  "create_task",
  "create_project",
  "create_release",
  "create_campaign",
  "create_content_item",
  "save_creative_memory",
  "update_project",
  "request_studio",
]);

export function validateConversationHistory(
  history: unknown
): { ok: true; value: Array<{ role: string; text: string }> | undefined; error: string } | { ok: false; value: undefined; error: string } {
  if (history === undefined || history === null) {
    return { ok: true, value: undefined, error: "" };
  }
  if (!Array.isArray(history)) {
    return { ok: false, value: undefined, error: "conversationHistory must be an array" };
  }
  if (history.length > 20) {
    return { ok: false, value: undefined, error: "conversationHistory cannot exceed 20 messages" };
  }

  let totalChars = 0;
  const sanitized: Array<{ role: string; text: string }> = [];
  for (let i = 0; i < history.length; i += 1) {
    const item = history[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, value: undefined, error: `conversationHistory[${i}] must be an object` };
    }
    const rawRole = typeof (item as any).role === "string" ? (item as any).role.trim().toLowerCase() : "";
    if (!["user", "assistant", "model", "system"].includes(rawRole)) {
      return { ok: false, value: undefined, error: `conversationHistory[${i}].role is invalid` };
    }
    const rawText = typeof (item as any).text === "string"
      ? (item as any).text
      : typeof (item as any).content === "string"
      ? (item as any).content
      : null;
    if (rawText === null) {
      return { ok: false, value: undefined, error: `conversationHistory[${i}].text must be a string` };
    }
    if (rawText.length > 4000) {
      return { ok: false, value: undefined, error: `conversationHistory[${i}] exceeds maximum length of 4000 characters` };
    }
    totalChars += rawText.length;
    if (totalChars > 32_000) {
      return { ok: false, value: undefined, error: "conversationHistory total payload exceeds 32000 characters" };
    }
    sanitized.push({ role: rawRole, text: rawText.trim() });
  }

  return { ok: true, value: sanitized, error: "" };
}

export function validateDirectActionRequest(
  raw: unknown
): { ok: true; value: { toolName: string; args: Record<string, any> } | undefined; error: string } | { ok: false; value: undefined; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined, error: "" };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, value: undefined, error: "directActionRequest must be an object" };
  }
  const { toolName, args } = raw as Record<string, unknown>;
  if (typeof toolName !== "string" || !ALLOWED_CREATIVE_BRAIN_TOOLS.has(toolName.trim())) {
    return { ok: false, value: undefined, error: "Invalid or unsupported directActionRequest.toolName" };
  }
  if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) {
    return { ok: false, value: undefined, error: "directActionRequest.args must be an object" };
  }
  const safeArgs = (args as Record<string, any>) || {};
  let serializedLen = 0;
  try {
    serializedLen = JSON.stringify(safeArgs).length;
  } catch {
    return { ok: false, value: undefined, error: "directActionRequest.args must be JSON-serializable" };
  }
  if (serializedLen > 16_000) {
    return { ok: false, value: undefined, error: "directActionRequest.args exceeds maximum payload size" };
  }
  return { ok: true, value: { toolName: toolName.trim(), args: safeArgs }, error: "" };
}

export function validatePinnedContext(
  raw: unknown
): { ok: true; value: { type?: string; id?: string; title?: string; details?: any } | undefined; error: string } | { ok: false; value: undefined; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined, error: "" };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, value: undefined, error: "pinnedContext must be an object" };
  }
  let serializedLen = 0;
  try {
    serializedLen = JSON.stringify(raw).length;
  } catch {
    return { ok: false, value: undefined, error: "pinnedContext must be JSON-serializable" };
  }
  if (serializedLen > 8000) {
    return { ok: false, value: undefined, error: "pinnedContext exceeds maximum payload size" };
  }
  const obj = raw as Record<string, unknown>;
  return {
    ok: true,
    value: {
      type: typeof obj.type === "string" ? obj.type.slice(0, 60) : undefined,
      id: typeof obj.id === "string" ? obj.id.slice(0, 120) : undefined,
      title: typeof obj.title === "string" ? obj.title.slice(0, 200) : undefined,
      details: obj.details,
    },
    error: "",
  };
}

export function isPrivilegedSystemRole(role: string | undefined): boolean {
  return role === "super_admin" || role === "admin" || role === "support";
}

export function isFullSystemAdmin(role: string | undefined): boolean {
  return role === "super_admin" || role === "admin";
}
