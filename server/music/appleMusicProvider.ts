import crypto from "crypto";
import {
  MusicProviderError,
  NormalizedArtistProfile,
  NormalizedCatalogItem,
  NormalizedPlaylistResult,
  ProviderEnvironmentReadiness,
} from "./types";

export interface AppleMusicEnvConfig {
  teamId: string;
  keyId: string;
  privateKeyPem: string;
  storefront: string;
  appName: string;
  configured: boolean;
}

export function normalizeApplePrivateKey(raw?: string): string {
  return String(raw || "").replace(/\\n/g, "\n").trim();
}

export function getAppleMusicConfig(env: NodeJS.ProcessEnv = process.env): AppleMusicEnvConfig {
  const teamId = (env.APPLE_MUSIC_TEAM_ID || "").trim();
  const keyId = (env.APPLE_MUSIC_KEY_ID || "").trim();
  const privateKeyPem = normalizeApplePrivateKey(env.APPLE_MUSIC_PRIVATE_KEY);
  const storefront = (env.APPLE_MUSIC_STOREFRONT || "us").trim().toLowerCase() || "us";
  const appName = (env.APPLE_MUSIC_APP_NAME || "KeedoHub").trim() || "KeedoHub";

  return {
    teamId,
    keyId,
    privateKeyPem,
    storefront,
    appName,
    configured: Boolean(teamId && keyId && privateKeyPem),
  };
}

export function normalizeVerifiedStorefront(raw?: string): string | null {
  const clean = String(raw || "").trim().toLowerCase();
  return /^[a-z]{2}$/.test(clean) ? clean : null;
}

export function getAppleMusicReadiness(env: NodeJS.ProcessEnv = process.env): ProviderEnvironmentReadiness {
  const cfg = getAppleMusicConfig(env);
  const missingEnvVars: string[] = [];
  if (!cfg.teamId) missingEnvVars.push("APPLE_MUSIC_TEAM_ID");
  if (!cfg.keyId) missingEnvVars.push("APPLE_MUSIC_KEY_ID");
  if (!cfg.privateKeyPem) missingEnvVars.push("APPLE_MUSIC_PRIVATE_KEY");

  return {
    provider: "apple_music",
    displayName: "Apple Music",
    configured: cfg.configured,
    authMethod: "musickit_jwt",
    publicProductionAllowed: cfg.configured,
    missingEnvVars,
    credentialSource: cfg.configured ? "apple_music_env" : "unset",
    deprecatedFallbackActive: false,
    approvalStatus: cfg.configured
      ? "Apple Developer MusicKit key configured (verify key active in Apple Developer Portal)"
      : "Requires Apple Developer Program MusicKit Key ID, Team ID, and .p8 private key",
    featureSupport: {
      catalogueSearch: true,
      profileOrChannelRead: false, // Only storefront code is returned by /v1/me/storefront
      playlistWrite: true,
      playback: false,
    },
    capabilities: [
      "Server-signed ES256 Developer Token JWT (private key never leaves server)",
      "Storefront-aware Apple Music catalogue lookup (songs, albums, artists) using Developer Token",
      "MusicKit JS web authorization storing Music User Token encrypted on the server for personal library playlists",
    ],
    limitations: [
      "Requires Apple Developer Program MusicKit key (.p8), Key ID, and Team ID.",
      "MusicKit /v1/me/storefront verifies only the subscriber's region storefront — it does NOT return Apple ID email, name, or artist identity.",
      "Does not provide Apple Music for Artists streams, payouts, listener analytics, recently played history, or audio playback.",
      "Apple does not provide an exact Music User Token expiry timestamp or a server-side revocation endpoint; expiry is detected on verify/API calls.",
    ],
    honestDisclosure: cfg.configured
      ? `Apple MusicKit configured (default storefront: ${cfg.storefront.toUpperCase()}). Catalogue search uses your server Developer Token; library playlists require an authorized Music User Token. No Apple Music for Artists analytics or playback.`
      : "Apple Music requires APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID, and APPLE_MUSIC_PRIVATE_KEY for live catalogue/MusicKit auth.",
    quotaStatus: "normal",
  };
}

export function generateAppleDeveloperToken(
  env: NodeJS.ProcessEnv = process.env,
  ttlSeconds = 3600
): { token: string; expiresAt: string; storefront: string; appName: string } {
  const cfg = getAppleMusicConfig(env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "Apple Music developer credentials (APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID, APPLE_MUSIC_PRIVATE_KEY) are not configured.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "apple_music",
    });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const clampedTtl = Math.max(300, Math.min(15777000, ttlSeconds));
  const expSec = nowSec + clampedTtl;

  const headerB64 = Buffer.from(
    JSON.stringify({ alg: "ES256", kid: cfg.keyId, typ: "JWT" }),
    "utf8"
  ).toString("base64url");
  const payloadB64 = Buffer.from(
    JSON.stringify({ iss: cfg.teamId, iat: nowSec, exp: expSec }),
    "utf8"
  ).toString("base64url");

  const signingInput = `${headerB64}.${payloadB64}`;
  let signatureB64: string;
  try {
    const sig = crypto.sign("sha256", Buffer.from(signingInput, "utf8"), {
      key: cfg.privateKeyPem,
      dsaEncoding: "ieee-p1363",
    });
    signatureB64 = sig.toString("base64url");
  } catch (err: any) {
    throw new MusicProviderError({
      message: `Failed to sign Apple Music ES256 developer token: ${err?.message || "invalid EC P-256 private key"}`,
      code: "VALIDATION_ERROR",
      statusCode: 500,
      provider: "apple_music",
    });
  }

  return {
    token: `${signingInput}.${signatureB64}`,
    expiresAt: new Date(expSec * 1000).toISOString(),
    storefront: cfg.storefront,
    appName: cfg.appName,
  };
}

export async function appleMusicApiFetch<T = any>(params: {
  url: string;
  developerToken: string;
  musicUserToken?: string;
  init?: RequestInit;
}): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.developerToken}`,
    "Content-Type": "application/json",
  };
  if (params.musicUserToken) {
    headers["Music-User-Token"] = params.musicUserToken;
  }

  const resp = await fetch(params.url, {
    ...params.init,
    headers: {
      ...headers,
      ...(params.init?.headers || {}),
    },
  });

  if (resp.status === 429) {
    const retryAfter = Number(resp.headers.get("retry-after") || "30") || 30;
    throw new MusicProviderError({
      message: `Apple Music rate limit reached. Retry after ${retryAfter}s.`,
      code: "RATE_LIMITED",
      statusCode: 429,
      provider: "apple_music",
      retryAfterSeconds: retryAfter,
    });
  }

  const data: any = await resp.json().catch(() => ({}));
  if (resp.status === 401 || resp.status === 403) {
    throw new MusicProviderError({
      message: data?.errors?.[0]?.detail || "Apple Music authorization rejected. Re-authorize via MusicKit.",
      code: "AUTH_EXPIRED",
      statusCode: resp.status,
      provider: "apple_music",
    });
  }

  if (!resp.ok) {
    throw new MusicProviderError({
      message: data?.errors?.[0]?.detail || `Apple Music API error (${resp.status})`,
      code: "UPSTREAM_ERROR",
      statusCode: resp.status >= 400 && resp.status < 500 ? resp.status : 502,
      provider: "apple_music",
    });
  }

  return data as T;
}

export async function verifyAppleMusicUserToken(
  musicUserToken: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<NormalizedArtistProfile> {
  const dev = generateAppleDeveloperToken(env, 600);
  const res: any = await appleMusicApiFetch({
    url: "https://api.music.apple.com/v1/me/storefront",
    developerToken: dev.token,
    musicUserToken,
  });
  const sf = res?.data?.[0];
  const verifiedSf = normalizeVerifiedStorefront(sf?.id) || normalizeVerifiedStorefront(dev.storefront) || "us";
  const sfName = sf?.attributes?.name ? ` (${sf.attributes.name})` : "";
  return {
    provider: "apple_music",
    externalId: `am_${verifiedSf}`,
    name: `Apple Music Member${sfName}`,
    countryOrStorefront: verifiedSf,
    url: `https://music.apple.com/${verifiedSf}`,
  };
}

export async function searchAppleMusicCatalog(params: {
  query: string;
  kind?: "track" | "album" | "artist";
  storefront?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<NormalizedCatalogItem[]> {
  const cfg = getAppleMusicConfig(params.env);
  const dev = generateAppleDeveloperToken(params.env, 600);
  const sf = (params.storefront || cfg.storefront || "us").toLowerCase();
  const appleType =
    params.kind === "album" ? "albums" : params.kind === "artist" ? "artists" : "songs";

  const url = new URL(`https://api.music.apple.com/v1/catalog/${encodeURIComponent(sf)}/search`);
  url.searchParams.set("term", params.query.trim().slice(0, 120));
  url.searchParams.set("types", appleType);
  url.searchParams.set("limit", "8");

  const data: any = await appleMusicApiFetch({
    url: url.toString(),
    developerToken: dev.token,
  });

  const items: NormalizedCatalogItem[] = [];
  const rawList = data?.results?.[appleType]?.data || [];
  for (const row of rawList) {
    const attrs = row.attributes || {};
    const art = attrs.artwork?.url
      ? String(attrs.artwork.url).replace("{w}", "300").replace("{h}", "300")
      : undefined;
    items.push({
      provider: "apple_music",
      kind:
        appleType === "albums"
          ? attrs.isSingle
            ? "single"
            : "album"
          : appleType === "artists"
          ? "artist"
          : "track",
      externalId: String(row.id),
      title: String(attrs.name || "Untitled"),
      artistName: String(attrs.artistName || attrs.name || ""),
      url: String(attrs.url || `https://music.apple.com/${sf}`),
      releaseDate: attrs.releaseDate,
      coverUrl: art,
      isrc: attrs.isrc,
      trackCount: attrs.trackCount,
    });
  }
  return items;
}

export async function createAppleMusicPlaylist(params: {
  musicUserToken: string;
  name: string;
  description?: string;
  trackIds?: string[];
  env?: NodeJS.ProcessEnv;
}): Promise<NormalizedPlaylistResult> {
  const dev = generateAppleDeveloperToken(params.env, 600);
  const validTrackIds = (params.trackIds || [])
    .map((id) => String(id).trim())
    .filter((id) => /^[A-Za-z0-9._-]+$/.test(id))
    .slice(0, 50);

  const body: any = {
    attributes: {
      name: params.name.trim().slice(0, 100),
      description: (params.description || "Created with KeedoHub Connected Music").trim().slice(0, 300),
    },
  };
  if (validTrackIds.length > 0) {
    body.relationships = {
      tracks: {
        data: validTrackIds.map((id) => ({ id, type: "songs" })),
      },
    };
  }

  const res: any = await appleMusicApiFetch({
    url: "https://api.music.apple.com/v1/me/library/playlists",
    developerToken: dev.token,
    musicUserToken: params.musicUserToken,
    init: {
      method: "POST",
      body: JSON.stringify(body),
    },
  });

  const created = res?.data?.[0];
  return {
    provider: "apple_music",
    playlistId: String(created?.id || `pl_${Date.now()}`),
    title: String(created?.attributes?.name || params.name),
    description: created?.attributes?.description?.standard || params.description,
    url: "https://music.apple.com/library/playlists",
    isPublic: false,
    privacyStatus: "private",
    addedCount: validTrackIds.length,
  };
}
