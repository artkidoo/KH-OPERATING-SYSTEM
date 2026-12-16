import crypto from "crypto";
import type { Request } from "express";
import type { ConnectedMusicConnectionRecord } from "../db";
import { DecryptedTokenPayload, MusicProviderError, MusicProviderId } from "./types";

export const OAUTH_NONCE_COOKIE_NAME = "kh_music_oauth_nonce";

interface PendingOAuthStateEntry {
  state: string;
  nonceHash: string;
  provider: MusicProviderId;
  workspaceId: string;
  userId: string;
  codeVerifier: string;
  redirectUri: string;
  scopes: string[];
  createdAtMs: number;
  expiresAtMs: number;
}

const MAX_PENDING_OAUTH_STATES = 500;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __keedohubMusicOauthStates: Map<string, PendingOAuthStateEntry> | undefined;
  // eslint-disable-next-line no-var
  var __keedohubMusicEphemeralEncKey: Buffer | undefined;
}

function getPendingStatesMap(): Map<string, PendingOAuthStateEntry> {
  if (!globalThis.__keedohubMusicOauthStates) {
    globalThis.__keedohubMusicOauthStates = new Map<string, PendingOAuthStateEntry>();
  }
  return globalThis.__keedohubMusicOauthStates;
}

export function isMusicTokenEncryptionKeyConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean((env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY || "").trim());
}

function resolveEncryptionKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const explicit = (env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY || "").trim();
  const fallbackSecret =
    explicit ||
    (env.KEEDOHUB_AUDIO_SIGNING_SECRET || "").trim() ||
    (env.SESSION_SECRET || "").trim();

  if (fallbackSecret) {
    if (/^[0-9a-fA-F]{64}$/.test(fallbackSecret)) {
      return Buffer.from(fallbackSecret, "hex");
    }
    try {
      const b64 = Buffer.from(fallbackSecret, "base64");
      if (b64.length === 32) return b64;
    } catch {
      // derive via SHA-256 below
    }
    return crypto.createHash("sha256").update(fallbackSecret, "utf8").digest();
  }

  if ((env.NODE_ENV || "").toLowerCase().trim() === "production") {
    throw new MusicProviderError({
      message: "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY must be configured in production to protect OAuth tokens at rest.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
    });
  }

  if (!globalThis.__keedohubMusicEphemeralEncKey) {
    globalThis.__keedohubMusicEphemeralEncKey = crypto.randomBytes(32);
  }
  return globalThis.__keedohubMusicEphemeralEncKey;
}

export function encryptTokenPayload(payload: DecryptedTokenPayload, env: NodeJS.ProcessEnv = process.env): string {
  const key = resolveEncryptionKey(env);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:gcm:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptTokenPayload(
  encoded: string | undefined | null,
  env: NodeJS.ProcessEnv = process.env
): DecryptedTokenPayload | null {
  if (!encoded || typeof encoded !== "string") return null;
  if (!encoded.startsWith("enc:v1:gcm:")) return null;
  const parts = encoded.split(":");
  if (parts.length !== 6) return null;
  try {
    const key = resolveEncryptionKey(env);
    const iv = Buffer.from(parts[3], "base64url");
    const tag = Buffer.from(parts[4], "base64url");
    const ciphertext = Buffer.from(parts[5], "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return out;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function sha256Base64Url(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("base64url");
}

export function resolveAppOrigin(req?: Request, env: NodeJS.ProcessEnv = process.env): string {
  const configured = (env.APP_URL || env.APP_BASE_URL || "").trim().replace(/\/+$/, "");
  if (configured) {
    return configured;
  }
  if (req) {
    const host = (req.get("host") || "").trim();
    if (host) {
      const proto = req.secure || req.headers["x-forwarded-proto"] === "https" ? "https" : req.protocol || "http";
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }
  const port = Number(env.PORT || env.DEFAULT_APP_PORT || 3000) || 3000;
  return `http://127.0.0.1:${port}`;
}

export function buildProviderCallbackUri(provider: MusicProviderId, req?: Request, env: NodeJS.ProcessEnv = process.env): string {
  return `${resolveAppOrigin(req, env)}/api/connected-music/${provider}/callback`;
}

export function createPendingOAuthState(params: {
  provider: MusicProviderId;
  workspaceId: string;
  userId: string;
  redirectUri: string;
  scopes: string[];
}): {
  state: string;
  nonce: string;
  codeChallenge: string;
  expiresAtMs: number;
} {
  const map = getPendingStatesMap();
  const now = Date.now();

  // Prune expired and enforce bounded size
  for (const [key, item] of map.entries()) {
    if (item.expiresAtMs <= now) {
      map.delete(key);
    }
  }
  while (map.size >= MAX_PENDING_OAUTH_STATES) {
    const firstKey = map.keys().next().value;
    if (!firstKey) break;
    map.delete(firstKey);
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(48).toString("base64url");
  const codeChallenge = sha256Base64Url(codeVerifier);
  const expiresAtMs = now + OAUTH_STATE_TTL_MS;

  map.set(state, {
    state,
    nonceHash: sha256Hex(nonce),
    provider: params.provider,
    workspaceId: params.workspaceId,
    userId: params.userId,
    codeVerifier,
    redirectUri: params.redirectUri,
    scopes: params.scopes,
    createdAtMs: now,
    expiresAtMs,
  });

  return { state, nonce, codeChallenge, expiresAtMs };
}

export function consumePendingOAuthState(params: {
  provider: MusicProviderId;
  state: string;
  nonceCookie?: string;
}): PendingOAuthStateEntry {
  const map = getPendingStatesMap();
  const state = (params.state || "").trim();
  if (!state) {
    throw new MusicProviderError({
      message: "Missing OAuth state parameter.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  const entry = map.get(state);
  // Single-use: remove immediately once retrieved
  map.delete(state);

  if (!entry) {
    throw new MusicProviderError({
      message: "OAuth state is invalid, expired, or already used.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  if (entry.expiresAtMs <= Date.now()) {
    throw new MusicProviderError({
      message: "OAuth authorization session expired. Please try connecting again.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  if (entry.provider !== params.provider) {
    throw new MusicProviderError({
      message: "OAuth provider mismatch on callback.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  const cookieVal = (params.nonceCookie || "").trim();
  if (!cookieVal) {
    throw new MusicProviderError({
      message: "Missing browser OAuth verification cookie. Ensure third-party cookies are permitted in your browser.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  const presentedHash = Buffer.from(sha256Hex(cookieVal), "hex");
  const expectedHash = Buffer.from(entry.nonceHash, "hex");
  if (
    presentedHash.length !== expectedHash.length ||
    !crypto.timingSafeEqual(presentedHash, expectedHash)
  ) {
    throw new MusicProviderError({
      message: "OAuth state binding check failed. Please retry connecting from your workspace.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  return entry;
}

export function clearPendingOAuthStatesForTest(): void {
  getPendingStatesMap().clear();
}

export function toPublicMusicConnection(rec: ConnectedMusicConnectionRecord) {
  const { encryptedPayload: _stripped, ...safe } = rec;
  return safe;
}
