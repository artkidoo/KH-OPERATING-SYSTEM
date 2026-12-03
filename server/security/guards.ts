import type { Request, Response, NextFunction } from "express";
import type { WorkspaceRecord, IdentityType } from "../db";

export type ServerMembershipPlan = "artist_free" | "artist_pro" | "brand_free" | "brand_pro";

/**
 * Server-authoritative membership plan resolution.
 * Never trusts client-supplied entitlement claims.
 */
export function resolveServerWorkspacePlan(
  workspace: Pick<WorkspaceRecord, "identityType" | "settings"> | undefined | null
): ServerMembershipPlan {
  const identity: IdentityType = workspace?.identityType === "brand" ? "brand" : "artist";
  const rawTier = (workspace?.settings as Record<string, unknown> | undefined)?.membershipTier;
  const tier = rawTier === "pro" ? "pro" : "free";
  return `${identity}_${tier}` as ServerMembershipPlan;
}

/**
 * Demo authentication availability check.
 * Production disables demo authentication by default unless explicitly opted in via ALLOW_DEMO_MODE=true.
 * Even when enabled in dev/staging, demo mode NEVER allows administrative or support roles.
 */
export function isDemoModeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const isProd = (env.NODE_ENV || "").toLowerCase().trim() === "production";
  if (!isProd) {
    return (env.ALLOW_DEMO_MODE || "true").toLowerCase().trim() !== "false";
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
  "data:audio/",
  "data:video/",
  "data:application/pdf;base64,",
];

export function isSafeAssetUrl(url: unknown): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 25_000_000) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return true;
  }
  if (lower.startsWith("/uploads/") && !lower.includes("..")) {
    return true;
  }
  if (lower.startsWith("data:")) {
    return SAFE_DATA_URI_PREFIXES.some((prefix) => lower.startsWith(prefix));
  }
  return false;
}

export function isPrivilegedSystemRole(role: string | undefined): boolean {
  return role === "super_admin" || role === "admin" || role === "support";
}

export function isFullSystemAdmin(role: string | undefined): boolean {
  return role === "super_admin" || role === "admin";
}
