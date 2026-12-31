import crypto from "crypto";
import type { Request } from "express";
import type { ConnectedMusicConnectionRecord } from "../db";
import { getDatabaseStore, type OAuthTransactionRecord } from "../db/persistence";
import { DecryptedTokenPayload, MusicProviderError, MusicProviderId } from "./types";

export const OAUTH_NONCE_COOKIE_NAME = "kh_music_oauth_nonce";

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __keedohubMusicEphemeralEncKey: Buffer | undefined;
}

export type EncryptionKeySource =
  | "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY"
  | "CONNECTED_MUSIC_TOKEN_ENCRYPTION_PREVIOUS_KEYS"
  | "KEEDOHUB_AUDIO_SIGNING_SECRET"
  | "SESSION_SECRET"
  | "ephemeral_dev";

interface ResolvedKeyEntry {
  keyId: string;
  source: EncryptionKeySource;
  key: Buffer;
  legacy: boolean;
}

export interface EncryptionReadinessSummary {
  configured: boolean;
  canEncryptNew: boolean;
  state: "ready" | "missing_dedicated_key" | "invalid_key" | "ephemeral_dev";
  activeKeyId: string | null;
  activeKeyFormat: "hex32" | "base64_32" | "sha256_passphrase" | "none" | "invalid";
  previousKeysCount: number;
  legacyFallbackDecryptReady: boolean;
  legacySourcesAvailable: string[];
  issue?: string;
}

export interface DecryptTokenResult {
  payload: DecryptedTokenPayload;
  format: "v1" | "v2";
  keyId: string;
  keySource: EncryptionKeySource;
  usedLegacyFallback: boolean;
  needsReencrypt: boolean;
}

export interface CanonicalOriginResolution {
  origin: string;
  source: "APP_BASE_URL" | "APP_URL_DEV" | "request_host_dev" | "localhost_dev" | "unset" | "conflict";
  valid: boolean;
  conflict: boolean;
  issue?: string;
}

export interface OAuthStateStoreReadiness {
  durable: boolean;
  mode: "postgres" | "json_dev" | "unavailable";
  ready: boolean;
  issue?: string;
}

function isProductionEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.NODE_ENV || "").toLowerCase().trim() === "production";
}

function computeKeyId(key: Buffer): string {
  return `k_${crypto.createHash("sha256").update(key).digest("hex").slice(0, 8)}`;
}

function parseKeyMaterial(
  raw: string,
  options: { strictLength: boolean }
): { key: Buffer; format: "hex32" | "base64_32" | "sha256_passphrase" } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return { key: Buffer.from(trimmed, "hex"), format: "hex32" };
  }

  // Strictly accept base64 only when characters are valid base64 and decoded length is 32 bytes
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) && trimmed.length >= 43 && trimmed.length <= 44) {
    try {
      const b64 = Buffer.from(trimmed, "base64");
      if (b64.length === 32) {
        return { key: b64, format: "base64_32" };
      }
    } catch {
      // fall through
    }
  }

  if (options.strictLength && trimmed.length < 32) {
    return null;
  }

  return {
    key: crypto.createHash("sha256").update(trimmed, "utf8").digest(),
    format: "sha256_passphrase",
  };
}

function parsePreviousKeys(env: NodeJS.ProcessEnv = process.env): ResolvedKeyEntry[] {
  const raw = (env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_PREVIOUS_KEYS || "").trim();
  if (!raw) return [];
  const entries: ResolvedKeyEntry[] = [];
  for (const part of raw.split(",")) {
    const parsed = parseKeyMaterial(part, { strictLength: false });
    if (!parsed) continue;
    entries.push({
      keyId: computeKeyId(parsed.key),
      source: "CONNECTED_MUSIC_TOKEN_ENCRYPTION_PREVIOUS_KEYS",
      key: parsed.key,
      legacy: true,
    });
  }
  return entries;
}

function getEphemeralDevKey(): ResolvedKeyEntry {
  if (!globalThis.__keedohubMusicEphemeralEncKey) {
    globalThis.__keedohubMusicEphemeralEncKey = crypto.randomBytes(32);
  }
  return {
    keyId: computeKeyId(globalThis.__keedohubMusicEphemeralEncKey),
    source: "ephemeral_dev",
    key: globalThis.__keedohubMusicEphemeralEncKey,
    legacy: false,
  };
}

function resolvePrimaryEncryptionKey(env: NodeJS.ProcessEnv = process.env): ResolvedKeyEntry {
  const explicitRaw = (env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY || "").trim();
  if (explicitRaw) {
    const parsed = parseKeyMaterial(explicitRaw, { strictLength: isProductionEnv(env) });
    if (!parsed) {
      throw new MusicProviderError({
        message:
          "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY is invalid. Provide a 64-char hex key, 32-byte base64 key, or >= 32-character secret.",
        code: "PROVIDER_NOT_CONFIGURED",
        statusCode: 503,
      });
    }
    return {
      keyId: computeKeyId(parsed.key),
      source: "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY",
      key: parsed.key,
      legacy: false,
    };
  }

  // Production NEVER silently falls back to unrelated secrets for new encryptions.
  if (isProductionEnv(env)) {
    throw new MusicProviderError({
      message:
        "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY must be configured in production before encrypting new Connected Music tokens.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
    });
  }

  // Non-production dev/test fallback: ephemeral key only (does not silently bind to unrelated prod secrets)
  return getEphemeralDevKey();
}

function resolveDecryptionKeyring(env: NodeJS.ProcessEnv = process.env): ResolvedKeyEntry[] {
  const candidates: ResolvedKeyEntry[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (entry: ResolvedKeyEntry) => {
    if (!seenIds.has(entry.keyId)) {
      seenIds.add(entry.keyId);
      candidates.push(entry);
    }
  };

  // 1. Current dedicated key
  const explicitRaw = (env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY || "").trim();
  if (explicitRaw) {
    const parsed = parseKeyMaterial(explicitRaw, { strictLength: false });
    if (parsed) {
      pushUnique({
        keyId: computeKeyId(parsed.key),
        source: "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY",
        key: parsed.key,
        legacy: false,
      });
    }
  }

  // 2. Deliberately configured previous encryption keys (decrypt-only rotation ring)
  for (const prev of parsePreviousKeys(env)) {
    pushUnique(prev);
  }

  // 3. Decrypt-only legacy fallback compatibility for pre-existing enc:v1:gcm tokens
  const audioRaw = (env.KEEDOHUB_AUDIO_SIGNING_SECRET || "").trim();
  if (audioRaw) {
    const parsed = parseKeyMaterial(audioRaw, { strictLength: false });
    if (parsed) {
      pushUnique({
        keyId: computeKeyId(parsed.key),
        source: "KEEDOHUB_AUDIO_SIGNING_SECRET",
        key: parsed.key,
        legacy: true,
      });
    }
  }

  const sessionRaw = (env.SESSION_SECRET || "").trim();
  if (sessionRaw) {
    const parsed = parseKeyMaterial(sessionRaw, { strictLength: false });
    if (parsed) {
      pushUnique({
        keyId: computeKeyId(parsed.key),
        source: "SESSION_SECRET",
        key: parsed.key,
        legacy: true,
      });
    }
  }

  // 4. Dev/test ephemeral key when dedicated key is unset
  if (!isProductionEnv(env) && globalThis.__keedohubMusicEphemeralEncKey) {
    pushUnique({
      keyId: computeKeyId(globalThis.__keedohubMusicEphemeralEncKey),
      source: "ephemeral_dev",
      key: globalThis.__keedohubMusicEphemeralEncKey,
      legacy: false,
    });
  }

  return candidates;
}

export function isMusicTokenEncryptionKeyConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  const explicitRaw = (env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!explicitRaw) return false;
  return Boolean(parseKeyMaterial(explicitRaw, { strictLength: isProductionEnv(env) }));
}

export function getEncryptionReadiness(env: NodeJS.ProcessEnv = process.env): EncryptionReadinessSummary {
  const explicitRaw = (env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY || "").trim();
  const isProd = isProductionEnv(env);
  const previousKeys = parsePreviousKeys(env);
  const legacySourcesAvailable: string[] = [];
  if (previousKeys.length > 0) {
    legacySourcesAvailable.push("CONNECTED_MUSIC_TOKEN_ENCRYPTION_PREVIOUS_KEYS");
  }
  if ((env.KEEDOHUB_AUDIO_SIGNING_SECRET || "").trim()) {
    legacySourcesAvailable.push("KEEDOHUB_AUDIO_SIGNING_SECRET");
  }
  if ((env.SESSION_SECRET || "").trim()) {
    legacySourcesAvailable.push("SESSION_SECRET");
  }

  if (explicitRaw) {
    const parsed = parseKeyMaterial(explicitRaw, { strictLength: isProd });
    if (!parsed) {
      return {
        configured: false,
        canEncryptNew: false,
        state: "invalid_key",
        activeKeyId: null,
        activeKeyFormat: "invalid",
        previousKeysCount: previousKeys.length,
        legacyFallbackDecryptReady: legacySourcesAvailable.length > 0,
        legacySourcesAvailable,
        issue:
          "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY must be a 64-char hex string, 32-byte base64 key, or >= 32-character secret.",
      };
    }
    return {
      configured: true,
      canEncryptNew: true,
      state: "ready",
      activeKeyId: computeKeyId(parsed.key),
      activeKeyFormat: parsed.format,
      previousKeysCount: previousKeys.length,
      legacyFallbackDecryptReady: legacySourcesAvailable.length > 0,
      legacySourcesAvailable,
    };
  }

  if (isProd) {
    return {
      configured: false,
      canEncryptNew: false,
      state: "missing_dedicated_key",
      activeKeyId: null,
      activeKeyFormat: "none",
      previousKeysCount: previousKeys.length,
      legacyFallbackDecryptReady: legacySourcesAvailable.length > 0,
      legacySourcesAvailable,
      issue:
        "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY is required in production before encrypting new tokens. Legacy fallback keys remain decrypt-only.",
    };
  }

  const devKey = getEphemeralDevKey();
  return {
    configured: false,
    canEncryptNew: true,
    state: "ephemeral_dev",
    activeKeyId: devKey.keyId,
    activeKeyFormat: "none",
    previousKeysCount: previousKeys.length,
    legacyFallbackDecryptReady: legacySourcesAvailable.length > 0,
    legacySourcesAvailable,
  };
}

export function encryptTokenPayload(payload: DecryptedTokenPayload, env: NodeJS.ProcessEnv = process.env): string {
  const entry = resolvePrimaryEncryptionKey(env);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", entry.key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v2:gcm:${entry.keyId}:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

function tryAesGcmDecrypt(
  key: Buffer,
  ivB64: string,
  tagB64: string,
  ciphertextB64: string
): DecryptedTokenPayload | null {
  try {
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const ciphertext = Buffer.from(ciphertextB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function decryptTokenPayloadWithMeta(
  encoded: string | undefined | null,
  env: NodeJS.ProcessEnv = process.env
): DecryptTokenResult | null {
  if (!encoded || typeof encoded !== "string") return null;

  const keyring = resolveDecryptionKeyring(env);
  if (keyring.length === 0) return null;

  const explicitRaw = (env.CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY || "").trim();
  const activeKeyId = explicitRaw
    ? (() => {
        const parsed = parseKeyMaterial(explicitRaw, { strictLength: false });
        return parsed ? computeKeyId(parsed.key) : null;
      })()
    : null;

  // Version 2 format: enc:v2:gcm:<keyId>:<iv>:<tag>:<ciphertext>
  if (encoded.startsWith("enc:v2:gcm:")) {
    const parts = encoded.split(":");
    if (parts.length !== 7) return null;
    const keyId = parts[3];
    const match = keyring.find((k) => k.keyId === keyId);
    if (match) {
      const payload = tryAesGcmDecrypt(match.key, parts[4], parts[5], parts[6]);
      if (payload) {
        return {
          payload,
          format: "v2",
          keyId: match.keyId,
          keySource: match.source,
          usedLegacyFallback: match.legacy,
          needsReencrypt: match.legacy || Boolean(activeKeyId && match.keyId !== activeKeyId),
        };
      }
      return null;
    }
    return null;
  }

  // Legacy Version 1 format: enc:v1:gcm:<iv>:<tag>:<ciphertext>
  if (encoded.startsWith("enc:v1:gcm:")) {
    const parts = encoded.split(":");
    if (parts.length !== 6) return null;
    for (const candidate of keyring) {
      const payload = tryAesGcmDecrypt(candidate.key, parts[3], parts[4], parts[5]);
      if (payload) {
        return {
          payload,
          format: "v1",
          keyId: candidate.keyId,
          keySource: candidate.source,
          usedLegacyFallback: candidate.legacy,
          needsReencrypt: true,
        };
      }
    }
    return null;
  }

  return null;
}

export function decryptTokenPayload(
  encoded: string | undefined | null,
  env: NodeJS.ProcessEnv = process.env
): DecryptedTokenPayload | null {
  return decryptTokenPayloadWithMeta(encoded, env)?.payload ?? null;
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

function normalizeOrigin(raw: string): { origin: string; protocol: string } | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return { origin: parsed.origin, protocol: parsed.protocol };
  } catch {
    return null;
  }
}

export function resolveCanonicalMusicOrigin(
  req?: Request,
  env: NodeJS.ProcessEnv = process.env
): CanonicalOriginResolution {
  const isProd = isProductionEnv(env);
  const rawBase = (env.APP_BASE_URL || "").trim().replace(/\/+$/, "");
  const rawAppUrl = (env.APP_URL || "").trim().replace(/\/+$/, "");

  const parsedBase = rawBase ? normalizeOrigin(rawBase) : null;
  const parsedAppUrl = rawAppUrl ? normalizeOrigin(rawAppUrl) : null;

  if (isProd) {
    if (rawBase && !parsedBase) {
      return {
        origin: "",
        source: "unset",
        valid: false,
        conflict: false,
        issue: "APP_BASE_URL is not a valid URL.",
      };
    }
    if (parsedBase && parsedBase.protocol !== "https:") {
      return {
        origin: "",
        source: "unset",
        valid: false,
        conflict: false,
        issue: "APP_BASE_URL must use https:// in production.",
      };
    }
    if (parsedBase && rawAppUrl) {
      if (!parsedAppUrl || parsedAppUrl.origin !== parsedBase.origin) {
        return {
          origin: "",
          source: "conflict",
          valid: false,
          conflict: true,
          issue:
            "Conflicting production origins detected: APP_URL does not match APP_BASE_URL. Set APP_BASE_URL as the single canonical origin and remove or align APP_URL.",
        };
      }
    }
    if (parsedBase) {
      return {
        origin: parsedBase.origin,
        source: "APP_BASE_URL",
        valid: true,
        conflict: false,
      };
    }
    return {
      origin: "",
      source: "unset",
      valid: false,
      conflict: false,
      issue:
        "APP_BASE_URL is not configured. In production, Connected Music requires APP_BASE_URL as the canonical HTTPS origin.",
    };
  }

  // Non-production (dev / test): prefer APP_BASE_URL, allow APP_URL explicitly
  if (parsedBase) {
    if (parsedAppUrl && parsedAppUrl.origin !== parsedBase.origin) {
      return {
        origin: parsedBase.origin,
        source: "APP_BASE_URL",
        valid: true,
        conflict: true,
        issue: "APP_URL differs from APP_BASE_URL; using APP_BASE_URL.",
      };
    }
    return {
      origin: parsedBase.origin,
      source: "APP_BASE_URL",
      valid: true,
      conflict: false,
    };
  }
  if (parsedAppUrl) {
    return {
      origin: parsedAppUrl.origin,
      source: "APP_URL_DEV",
      valid: true,
      conflict: false,
    };
  }
  if (req) {
    const host = (req.get("host") || "").trim();
    if (host) {
      const proto = req.secure || req.headers["x-forwarded-proto"] === "https" ? "https" : req.protocol || "http";
      return {
        origin: `${proto}://${host}`.replace(/\/+$/, ""),
        source: "request_host_dev",
        valid: true,
        conflict: false,
      };
    }
  }
  const port = Number(env.PORT || env.DEFAULT_APP_PORT || 3000) || 3000;
  return {
    origin: `http://127.0.0.1:${port}`,
    source: "localhost_dev",
    valid: true,
    conflict: false,
  };
}

export function resolveAppOrigin(req?: Request, env: NodeJS.ProcessEnv = process.env): string {
  const resolved = resolveCanonicalMusicOrigin(req, env);
  if (!resolved.valid || !resolved.origin) {
    throw new MusicProviderError({
      message: resolved.issue || "Canonical APP_BASE_URL is not configured.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
    });
  }
  return resolved.origin;
}

export function buildProviderCallbackUri(
  provider: MusicProviderId,
  req?: Request,
  env: NodeJS.ProcessEnv = process.env
): string {
  return `${resolveAppOrigin(req, env)}/api/connected-music/${provider}/callback`;
}

export function buildProviderCallbackUriSafe(
  provider: MusicProviderId,
  req?: Request,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  const resolved = resolveCanonicalMusicOrigin(req, env);
  if (!resolved.valid || !resolved.origin) return undefined;
  return `${resolved.origin}/api/connected-music/${provider}/callback`;
}

export function getOAuthStateStoreReadiness(env: NodeJS.ProcessEnv = process.env): OAuthStateStoreReadiness {
  try {
    const store = getDatabaseStore(env);
    const hasMethods =
      typeof store.insertOAuthTransaction === "function" &&
      typeof store.consumeOAuthTransaction === "function";
    if (!hasMethods) {
      return {
        durable: false,
        mode: "unavailable",
        ready: false,
        issue: "Active persistence store does not support atomic OAuth state transactions.",
      };
    }
    if (store.kind === "postgres") {
      return {
        durable: true,
        mode: "postgres",
        ready: true,
      };
    }
    if (isProductionEnv(env)) {
      return {
        durable: false,
        mode: "unavailable",
        ready: false,
        issue:
          "Production OAuth requires PostgreSQL-backed durable state storage; refusing non-durable fallback.",
      };
    }
    return {
      durable: false,
      mode: "json_dev",
      ready: true,
    };
  } catch {
    return {
      durable: false,
      mode: "unavailable",
      ready: false,
      issue: "Database persistence store is unavailable.",
    };
  }
}

export async function createPendingOAuthState(params: {
  provider: "spotify" | "youtube_music";
  workspaceId: string;
  userId: string;
  redirectUri: string;
  scopes: string[];
}): Promise<{
  state: string;
  nonce: string;
  codeChallenge: string;
  expiresAtMs: number;
}> {
  const readiness = getOAuthStateStoreReadiness();
  if (!readiness.ready) {
    throw new MusicProviderError({
      message: readiness.issue || "Durable OAuth transaction storage is unavailable.",
      code: "OAUTH_STATE_STORE_UNAVAILABLE",
      statusCode: 503,
      provider: params.provider,
    });
  }

  const store = getDatabaseStore();
  const now = Date.now();
  const state = crypto.randomBytes(24).toString("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(48).toString("base64url");
  const codeChallenge = sha256Base64Url(codeVerifier);
  const stateHash = sha256Hex(state);
  const expiresAtMs = now + OAUTH_STATE_TTL_MS;

  const record: OAuthTransactionRecord = {
    id: stateHash,
    stateHash,
    nonceHash: sha256Hex(nonce),
    provider: params.provider,
    workspaceId: params.workspaceId,
    userId: params.userId,
    codeVerifier,
    redirectUri: params.redirectUri,
    scopes: params.scopes,
    createdAtMs: now,
    expiresAtMs,
  };

  try {
    await store.insertOAuthTransaction!(record);
  } catch {
    throw new MusicProviderError({
      message: "Unable to persist OAuth authorization session securely. Please try again shortly.",
      code: "OAUTH_STATE_STORE_UNAVAILABLE",
      statusCode: 503,
      provider: params.provider,
    });
  }

  return { state, nonce, codeChallenge, expiresAtMs };
}

export async function consumePendingOAuthState(params: {
  provider: "spotify" | "youtube_music";
  state: string;
  nonceCookie?: string;
}): Promise<OAuthTransactionRecord> {
  const state = (params.state || "").trim();
  if (!state) {
    throw new MusicProviderError({
      message: "Missing OAuth state parameter.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  const readiness = getOAuthStateStoreReadiness();
  if (!readiness.ready) {
    throw new MusicProviderError({
      message: readiness.issue || "Durable OAuth transaction storage is unavailable.",
      code: "OAUTH_STATE_STORE_UNAVAILABLE",
      statusCode: 503,
      provider: params.provider,
    });
  }

  const store = getDatabaseStore();
  const stateHash = sha256Hex(state);
  let consumed;
  try {
    consumed = await store.consumeOAuthTransaction!({
      stateHash,
      provider: params.provider,
      nowMs: Date.now(),
    });
  } catch {
    throw new MusicProviderError({
      message: "Unable to verify OAuth authorization session due to a storage error. Please try connecting again.",
      code: "OAUTH_STATE_STORE_UNAVAILABLE",
      statusCode: 503,
      provider: params.provider,
    });
  }

  if (consumed.status !== "consumed" || !("record" in consumed)) {
    const msg =
      consumed.status === "expired"
        ? "OAuth authorization session expired. Please try connecting again."
        : consumed.status === "provider_mismatch"
        ? "OAuth provider mismatch on callback."
        : "OAuth state is invalid, expired, or already used.";
    throw new MusicProviderError({
      message: msg,
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  const entry = consumed.record;

  // Constant-time comparison of stored state hash
  const actualStateHashBuf = Buffer.from(stateHash, "hex");
  const expectedStateHashBuf = Buffer.from(entry.stateHash || entry.id, "hex");
  if (
    actualStateHashBuf.length !== expectedStateHashBuf.length ||
    !crypto.timingSafeEqual(actualStateHashBuf, expectedStateHashBuf)
  ) {
    throw new MusicProviderError({
      message: "OAuth state verification failed.",
      code: "CSRF_INVALID",
      statusCode: 400,
      provider: params.provider,
    });
  }

  if (!entry.workspaceId || !entry.userId) {
    throw new MusicProviderError({
      message: "OAuth authorization binding is incomplete. Please restart from your workspace.",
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

export async function clearPendingOAuthStatesForTest(): Promise<void> {
  const store = getDatabaseStore();
  await store.clearOAuthTransactionsForTest?.();
}

export function toPublicMusicConnection(rec: ConnectedMusicConnectionRecord) {
  const { encryptedPayload: _stripped, ...safe } = rec;
  return safe;
}
