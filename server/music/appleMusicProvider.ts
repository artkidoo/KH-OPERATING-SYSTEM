import crypto from "crypto";
import {
  MusicProviderError,
  NormalizedArtistProfile,
  NormalizedCatalogItem,
  NormalizedPlaylistDiscoveryItem,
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

function mapAppleCatalogRow(
  row: any,
  appleType: "songs" | "albums" | "artists" | "playlists",
  storefront: string
): NormalizedCatalogItem {
  const attrs = row?.attributes || {};
  const art = attrs.artwork?.url
    ? String(attrs.artwork.url).replace("{w}", "300").replace("{h}", "300")
    : undefined;
  return {
    provider: "apple_music",
    kind:
      appleType === "albums"
        ? attrs.isSingle
          ? "single"
          : "album"
        : appleType === "artists"
        ? "artist"
        : appleType === "playlists"
        ? "playlist"
        : "track",
    externalId: String(row.id),
    title: String(attrs.name || "Untitled"),
    artistName: String(
      appleType === "playlists"
        ? attrs.curatorName || "Apple Music Curator"
        : attrs.artistName || attrs.name || ""
    ),
    url: String(attrs.url || `https://music.apple.com/${storefront}`),
    releaseDate: attrs.releaseDate,
    coverUrl: art,
    isrc: attrs.isrc,
    upc: attrs.upc,
    trackCount: attrs.trackCount,
    genres: Array.isArray(attrs.genreNames)
      ? attrs.genreNames.map(String).filter((g: string) => g.toLowerCase() !== "music").slice(0, 4)
      : undefined,
  };
}

export async function searchAppleMusicCatalog(params: {
  query: string;
  kind?: "track" | "album" | "artist" | "playlist";
  storefront?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<NormalizedCatalogItem[]> {
  const cfg = getAppleMusicConfig(params.env);
  const dev = generateAppleDeveloperToken(params.env, 600);
  const sf = (params.storefront || cfg.storefront || "us").toLowerCase();
  const appleType: "songs" | "albums" | "artists" | "playlists" =
    params.kind === "album"
      ? "albums"
      : params.kind === "artist"
      ? "artists"
      : params.kind === "playlist"
      ? "playlists"
      : "songs";

  const url = new URL(`https://api.music.apple.com/v1/catalog/${encodeURIComponent(sf)}/search`);
  url.searchParams.set("term", params.query.trim().slice(0, 120));
  url.searchParams.set("types", appleType);
  url.searchParams.set("limit", "8");

  const data: any = await appleMusicApiFetch({
    url: url.toString(),
    developerToken: dev.token,
  });

  const rawList = data?.results?.[appleType]?.data || [];
  return rawList.map((row: any) => mapAppleCatalogRow(row, appleType, sf));
}

export function resolveAppleMusicUrl(rawUrl: string): {
  storefront: string;
  kind: "songs" | "albums" | "artists" | "playlists";
  id: string;
} | null {
  try {
    const parsed = new URL(String(rawUrl || "").trim());
    const host = parsed.hostname.toLowerCase();
    const isAppleHost =
      host === "music.apple.com" ||
      host.endsWith(".music.apple.com") ||
      host === "itunes.apple.com" ||
      host.endsWith(".itunes.apple.com");
    if (!isAppleHost) {
      return null;
    }
    const songIdParam = parsed.searchParams.get("i");
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 3) return null;
    const storefront = /^[a-z]{2}$/i.test(parts[0]) ? parts[0].toLowerCase() : "us";
    const typeSeg = parts[1].toLowerCase();
    const lastId = parts[parts.length - 1];
    if (songIdParam && /^[0-9]+$/.test(songIdParam)) {
      return { storefront, kind: "songs", id: songIdParam };
    }
    if (typeSeg === "album" && /^[0-9]+$/.test(lastId)) {
      return { storefront, kind: "albums", id: lastId };
    }
    if (typeSeg === "song" && /^[0-9]+$/.test(lastId)) {
      return { storefront, kind: "songs", id: lastId };
    }
    if (typeSeg === "artist" && /^[0-9]+$/.test(lastId)) {
      return { storefront, kind: "artists", id: lastId };
    }
    if (typeSeg === "playlist" && /^pl\.[A-Za-z0-9._-]+$/.test(lastId)) {
      return { storefront, kind: "playlists", id: lastId };
    }
    return null;
  } catch {
    return null;
  }
}

export async function lookupAppleMusicByUrl(params: {
  url: string;
  storefront?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{
  item: NormalizedCatalogItem | null;
  playlist?: NormalizedPlaylistDiscoveryItem;
}> {
  const parsed = resolveAppleMusicUrl(params.url);
  if (!parsed) {
    throw new MusicProviderError({
      message: "Unrecognized Apple Music catalog URL.",
      code: "VALIDATION_ERROR",
      statusCode: 400,
      provider: "apple_music",
    });
  }
  const dev = generateAppleDeveloperToken(params.env, 600);
  const sf = normalizeVerifiedStorefront(parsed.storefront) || normalizeVerifiedStorefront(params.storefront) || dev.storefront;
  const endpoint = `https://api.music.apple.com/v1/catalog/${encodeURIComponent(sf)}/${parsed.kind}/${encodeURIComponent(parsed.id)}`;
  const res: any = await appleMusicApiFetch({ url: endpoint, developerToken: dev.token });
  const row = res?.data?.[0];
  if (!row) return { item: null };

  const item = mapAppleCatalogRow(row, parsed.kind, sf);
  if (parsed.kind === "playlists") {
    const attrs = row.attributes || {};
    return {
      item,
      playlist: {
        provider: "apple_music",
        externalPlaylistId: String(row.id || parsed.id),
        title: String(attrs.name || item.title),
        curatorName: String(attrs.curatorName || "Apple Music Curator"),
        description: attrs.description?.short || attrs.description?.standard,
        url: item.url,
        coverUrl: item.coverUrl,
        trackCount: attrs.trackCount,
        provenance: "provider_discovered",
      },
    };
  }
  return { item };
}

export async function lookupAppleMusicByIsrcOrUpc(params: {
  isrc?: string;
  upc?: string;
  storefront?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<NormalizedCatalogItem[]> {
  const dev = generateAppleDeveloperToken(params.env, 600);
  const sf = normalizeVerifiedStorefront(params.storefront) || dev.storefront || "us";
  const cleanIsrc = String(params.isrc || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const cleanUpc = String(params.upc || "").replace(/[^0-9]/g, "");

  if (cleanIsrc && cleanIsrc.length >= 10) {
    const url = `https://api.music.apple.com/v1/catalog/${encodeURIComponent(sf)}/songs?filter[isrc]=${encodeURIComponent(cleanIsrc)}`;
    const res: any = await appleMusicApiFetch({ url, developerToken: dev.token });
    return (res?.data || []).map((row: any) => mapAppleCatalogRow(row, "songs", sf));
  }
  if (cleanUpc && cleanUpc.length >= 8) {
    const url = `https://api.music.apple.com/v1/catalog/${encodeURIComponent(sf)}/albums?filter[upc]=${encodeURIComponent(cleanUpc)}`;
    const res: any = await appleMusicApiFetch({ url, developerToken: dev.token });
    return (res?.data || []).map((row: any) => mapAppleCatalogRow(row, "albums", sf));
  }
  return [];
}

export async function checkAppleMusicTrackInPlaylist(params: {
  playlistId: string;
  storefront?: string;
  trackIdOrTitle: { trackId?: string; trackTitle?: string };
  env?: NodeJS.ProcessEnv;
}): Promise<{ found: boolean | null; note: string }> {
  try {
    const dev = generateAppleDeveloperToken(params.env, 600);
    const sf = normalizeVerifiedStorefront(params.storefront) || dev.storefront || "us";
    const res: any = await appleMusicApiFetch({
      url: `https://api.music.apple.com/v1/catalog/${encodeURIComponent(sf)}/playlists/${encodeURIComponent(params.playlistId)}/tracks?limit=50`,
      developerToken: dev.token,
    });
    const list = Array.isArray(res?.data) ? res.data : [];
    const targetId = params.trackIdOrTitle.trackId?.trim();
    const targetTitle = params.trackIdOrTitle.trackTitle?.trim().toLowerCase();
    const matched = list.some((row: any) => {
      if (targetId && String(row.id || "") === targetId) return true;
      if (targetTitle && String(row.attributes?.name || "").trim().toLowerCase() === targetTitle) return true;
      return false;
    });
    return {
      found: matched,
      note: matched
        ? "Track found within the first 50 tracks of this Apple Music playlist."
        : `Not detected within the first ${list.length} fetched playlist tracks.`,
    };
  } catch (err: any) {
    return {
      found: null,
      note:
        err instanceof MusicProviderError
          ? `Track check unavailable (${err.message})`
          : "Track inclusion check unavailable for this Apple Music playlist.",
    };
  }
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
