import type { Request } from "express";
import { buildProviderCallbackUri } from "./cryptoStore";
import {
  MusicProviderError,
  NormalizedArtistProfile,
  NormalizedCatalogItem,
  NormalizedPlaylistDiscoveryItem,
  NormalizedPlaylistResult,
  ProviderEnvironmentReadiness,
} from "./types";

export const SPOTIFY_DEFAULT_SCOPES = [
  "user-read-email",
  "user-read-private",
  "playlist-modify-public",
  "playlist-modify-private",
];

export const SPOTIFY_OPTIONAL_SCOPES = ["user-top-read"];

export interface SpotifyEnvConfig {
  clientId: string;
  clientSecret: string;
  tierMode: "personal" | "business";
  allowlistEmails: string[];
  configured: boolean;
}

export function getSpotifyConfig(env: NodeJS.ProcessEnv = process.env): SpotifyEnvConfig {
  const clientId = (env.SPOTIFY_CLIENT_ID || "").trim();
  const clientSecret = (env.SPOTIFY_CLIENT_SECRET || "").trim();
  const rawTier = (env.SPOTIFY_APP_TIER || "personal").trim().toLowerCase();
  const tierMode: "personal" | "business" = rawTier === "business" ? "business" : "personal";
  const allowlistEmails = (env.SPOTIFY_PERSONAL_ALLOWLIST_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return {
    clientId,
    clientSecret,
    tierMode,
    allowlistEmails,
    configured: Boolean(clientId && clientSecret),
  };
}

export function isSpotifyUserAllowedInCurrentTier(
  userEmail: string,
  env: NodeJS.ProcessEnv = process.env
): { allowed: boolean; reason?: string } {
  const cfg = getSpotifyConfig(env);
  if (cfg.tierMode === "business") {
    return { allowed: true };
  }
  const normalizedEmail = (userEmail || "").trim().toLowerCase();
  if (cfg.allowlistEmails.length > 0) {
    if (cfg.allowlistEmails.includes(normalizedEmail)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason:
        "Spotify is running in Personal Development Mode. This KeedoHub login email is not listed in SPOTIFY_PERSONAL_ALLOWLIST_EMAILS. Note: KeedoHub's app allowlist controls which KeedoHub accounts may initiate OAuth, while Spotify Developer Dashboard User Management independently allowlists the Spotify account email (max 5 users; the two emails do not need to match). Switch SPOTIFY_APP_TIER=business only after Spotify Extended Quota approval.",
    };
  }
  if ((env.NODE_ENV || "").toLowerCase().trim() === "production") {
    return {
      allowed: false,
      reason:
        "Spotify is set to Personal Development Mode in production without an allowlist. Configure SPOTIFY_PERSONAL_ALLOWLIST_EMAILS with the permitted KeedoHub login emails for internal QA (and separately allowlist each Spotify account email in Spotify Developer Dashboard), or enable SPOTIFY_APP_TIER=business after Spotify Extended Quota approval.",
    };
  }
  return { allowed: true };
}

export function getSpotifyReadiness(req?: Request, env: NodeJS.ProcessEnv = process.env): ProviderEnvironmentReadiness {
  const cfg = getSpotifyConfig(env);
  const missingEnvVars: string[] = [];
  if (!cfg.clientId) missingEnvVars.push("SPOTIFY_CLIENT_ID");
  if (!cfg.clientSecret) missingEnvVars.push("SPOTIFY_CLIENT_SECRET");

  let redirectUri: string | undefined;
  try {
    redirectUri = buildProviderCallbackUri("spotify", req, env);
  } catch {
    redirectUri = undefined;
  }

  return {
    provider: "spotify",
    displayName: "Spotify",
    configured: cfg.configured,
    authMethod: "oauth2_pkce",
    tierMode: cfg.tierMode,
    publicProductionAllowed: cfg.configured && cfg.tierMode === "business",
    missingEnvVars,
    redirectUri,
    credentialSource: cfg.configured ? "spotify_env" : "unset",
    deprecatedFallbackActive: false,
    approvalStatus:
      cfg.tierMode === "business"
        ? "Configured as Business / Extended Quota (verify approval in Spotify Dashboard)"
        : "Development Mode (Personal Tier — max 5 allowlisted Spotify accounts, Premium owner required)",
    featureSupport: {
      catalogueSearch: true,
      profileOrChannelRead: true,
      playlistWrite: true,
      playback: false,
    },
    capabilities: [
      "Server-side Authorization Code + PKCE OAuth with versioned AES-256-GCM encrypted refresh tokens",
      "Official Spotify catalogue lookup for albums, singles, tracks, and artists (capped at 8 results per query)",
      "User-initiated public & private Spotify playlist creation (POST /v1/me/playlists) and item additions (POST /v1/playlists/{id}/items) — requires live test-account verification",
      "Optional user-top-read scope for personal top tracks/artists (never Spotify for Artists streams)",
    ],
    limitations: [
      "Does not provide Spotify for Artists stream counts, listener demographics, payout reports, or audio playback.",
      "SPOTIFY_PERSONAL_ALLOWLIST_EMAILS gates KeedoHub login emails; Spotify Developer Dashboard User Management separately gates the Spotify account email (the two emails do not have to match).",
      cfg.tierMode === "personal"
        ? "Personal Tier (Development Mode): requires an active Spotify Premium owner account, limits access to max 5 allowlisted Spotify users, and restricts public rollout until Spotify Extended Quota approval."
        : "Business Tier configured: public rollout remains subject to Spotify KYB terms and per-account Web API rate/quota limits.",
    ],
    honestDisclosure:
      cfg.tierMode === "personal"
        ? "Spotify Personal Tier (Development Mode): restricted to allowlisted accounts (max 5 users, active Spotify Premium owner account required). Playlist endpoints use /v1/me/playlists and /v1/playlists/{id}/items; live verification with an authorized account is required before rollout."
        : "Spotify Business Tier configured; OAuth tokens remain scoped and AES-256-GCM encrypted per workspace. No playback or Spotify for Artists analytics access.",
    quotaStatus: cfg.tierMode === "personal" ? "limited" : "normal",
  };
}

export function buildSpotifyAuthorizeUrl(params: {
  state: string;
  codeChallenge: string;
  redirectUri: string;
  scopes?: string[];
  env?: NodeJS.ProcessEnv;
}): string {
  const cfg = getSpotifyConfig(params.env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "Spotify OAuth is not configured (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET missing).",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "spotify",
    });
  }
  const url = new URL("https://accounts.spotify.com/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", (params.scopes?.length ? params.scopes : SPOTIFY_DEFAULT_SCOPES).join(" "));
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("show_dialog", "true");
  return url.toString();
}

export async function exchangeSpotifyCode(params: {
  code: string;
  redirectUri: string;
  codeVerifier: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scope: string;
  tokenType: string;
}> {
  const cfg = getSpotifyConfig(params.env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "Spotify credentials are missing on the server.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "spotify",
    });
  }

  // RFC 6749 §2.3.1: authenticate confidential client via HTTP Basic only (do not duplicate client_id in body)
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });

  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  const resp = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basic}`,
    },
    body: body.toString(),
  });

  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.access_token) {
    throw new MusicProviderError({
      message: data?.error_description || data?.error || "Spotify token exchange failed.",
      code: resp.status === 401 ? "AUTH_EXPIRED" : "UPSTREAM_ERROR",
      statusCode: resp.status === 400 ? 400 : 502,
      provider: "spotify",
    });
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: Number(data.expires_in) || 3600,
    scope: String(data.scope || ""),
    tokenType: String(data.token_type || "Bearer"),
  };
}

export async function refreshSpotifyToken(
  refreshToken: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scope?: string;
}> {
  const cfg = getSpotifyConfig(env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "Spotify credentials are missing on the server.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "spotify",
    });
  }

  // RFC 6749 §2.3.1: authenticate confidential client via HTTP Basic only (do not duplicate client_id in body)
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  const resp = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basic}`,
    },
    body: body.toString(),
  });

  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.access_token) {
    throw new MusicProviderError({
      message: data?.error_description || "Spotify refresh token expired or was revoked. Reconnect Spotify.",
      code: "AUTH_EXPIRED",
      statusCode: 401,
      provider: "spotify",
    });
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresIn: Number(data.expires_in) || 3600,
    scope: typeof data.scope === "string" ? data.scope : undefined,
  };
}

export async function spotifyApiFetch<T = any>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (resp.status === 429) {
    const retryAfter = Number(resp.headers.get("retry-after") || "30") || 30;
    const rateBody: any = await resp.json().catch(() => ({}));
    const isQuotaExceeded =
      String(rateBody?.reason || rateBody?.error?.reason || "").toUpperCase() === "QUOTA_EXCEEDED";
    throw new MusicProviderError({
      message: isQuotaExceeded
        ? `Spotify API quota exceeded for this developer account. Retry after ${retryAfter} seconds or attach your open.spotify.com link manually.`
        : `Spotify rate limit reached. Please retry after ${retryAfter} seconds.`,
      code: isQuotaExceeded ? "QUOTA_EXCEEDED" : "RATE_LIMITED",
      statusCode: 429,
      provider: "spotify",
      retryAfterSeconds: retryAfter,
    });
  }

  const body: any = await resp.json().catch(() => ({}));
  if (resp.status === 401) {
    throw new MusicProviderError({
      message: "Spotify authorization expired. Reconnect or refresh your Spotify session.",
      code: "AUTH_EXPIRED",
      statusCode: 401,
      provider: "spotify",
    });
  }
  if (resp.status === 403) {
    const msg = String(body?.error?.message || "Spotify rejected this request (insufficient scope, unavailable endpoint, or Personal Development Mode allowlist restriction).");
    const isAllowlist = /developer|registered|allowlist|user not|premium/i.test(msg);
    throw new MusicProviderError({
      message: msg,
      code: isAllowlist ? "ALLOWLIST_RESTRICTED" : "INSUFFICIENT_SCOPE",
      statusCode: 403,
      provider: "spotify",
    });
  }
  if (resp.status === 404 || resp.status === 410) {
    throw new MusicProviderError({
      message: body?.error?.message || `Spotify Web API endpoint unavailable (${resp.status}). This resource or endpoint may have been deprecated or restricted for your app tier.`,
      code: "UPSTREAM_ERROR",
      statusCode: resp.status,
      provider: "spotify",
    });
  }
  if (!resp.ok) {
    throw new MusicProviderError({
      message: body?.error?.message || `Spotify API error (${resp.status})`,
      code: "UPSTREAM_ERROR",
      statusCode: resp.status >= 400 && resp.status < 500 ? resp.status : 502,
      provider: "spotify",
    });
  }

  return body as T;
}

export async function fetchSpotifyProfile(accessToken: string): Promise<NormalizedArtistProfile> {
  const me: any = await spotifyApiFetch("https://api.spotify.com/v1/me", accessToken);
  return {
    provider: "spotify",
    externalId: String(me.id || ""),
    name: String(me.display_name || me.id || "Spotify Artist"),
    handle: me.id ? `@${me.id}` : undefined,
    url: me.external_urls?.spotify,
    avatarUrl: Array.isArray(me.images) && me.images[0]?.url ? me.images[0].url : undefined,
    countryOrStorefront: me.country,
    followersCount: typeof me.followers?.total === "number" ? me.followers.total : undefined,
  };
}

export async function searchSpotifyCatalog(
  accessToken: string,
  query: string,
  kind: "track" | "album" | "artist" | "playlist" = "track"
): Promise<NormalizedCatalogItem[]> {
  const url = new URL("https://api.spotify.com/v1/search");
  url.searchParams.set("q", query.trim().slice(0, 120));
  url.searchParams.set("type", kind);
  url.searchParams.set("limit", "8");

  const res: any = await spotifyApiFetch(url.toString(), accessToken);
  const results: NormalizedCatalogItem[] = [];

  if (kind === "track" && Array.isArray(res?.tracks?.items)) {
    for (const t of res.tracks.items) {
      if (!t?.id) continue;
      results.push({
        provider: "spotify",
        kind: "track",
        externalId: String(t.id),
        uri: t.uri,
        title: String(t.name || "Untitled Track"),
        artistName: Array.isArray(t.artists) ? t.artists.map((a: any) => a.name).join(", ") : "",
        artistId: Array.isArray(t.artists) && t.artists[0]?.id ? String(t.artists[0].id) : undefined,
        url: String(t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`),
        releaseDate: t.album?.release_date,
        coverUrl: t.album?.images?.[0]?.url,
        isrc: t.external_ids?.isrc,
      });
    }
  } else if (kind === "album" && Array.isArray(res?.albums?.items)) {
    for (const a of res.albums.items) {
      if (!a?.id) continue;
      results.push({
        provider: "spotify",
        kind: a.album_type === "single" ? "single" : "album",
        externalId: String(a.id),
        uri: a.uri,
        title: String(a.name || "Untitled Release"),
        artistName: Array.isArray(a.artists) ? a.artists.map((ar: any) => ar.name).join(", ") : "",
        artistId: Array.isArray(a.artists) && a.artists[0]?.id ? String(a.artists[0].id) : undefined,
        url: String(a.external_urls?.spotify || `https://open.spotify.com/album/${a.id}`),
        releaseDate: a.release_date,
        coverUrl: a.images?.[0]?.url,
        upc: a.external_ids?.upc,
        trackCount: a.total_tracks,
        albumType: a.album_type,
      });
    }
  } else if (kind === "artist" && Array.isArray(res?.artists?.items)) {
    for (const ar of res.artists.items) {
      if (!ar?.id) continue;
      results.push({
        provider: "spotify",
        kind: "artist",
        externalId: String(ar.id),
        uri: ar.uri,
        title: String(ar.name || "Artist"),
        artistName: String(ar.name || "Artist"),
        artistId: String(ar.id),
        url: String(ar.external_urls?.spotify || `https://open.spotify.com/artist/${ar.id}`),
        coverUrl: ar.images?.[0]?.url,
        genres: Array.isArray(ar.genres) ? ar.genres.slice(0, 5).map(String) : undefined,
      });
    }
  } else if (kind === "playlist" && Array.isArray(res?.playlists?.items)) {
    for (const pl of res.playlists.items) {
      if (!pl?.id) continue;
      results.push({
        provider: "spotify",
        kind: "playlist",
        externalId: String(pl.id),
        uri: pl.uri,
        title: String(pl.name || "Spotify Playlist"),
        artistName: String(pl.owner?.display_name || pl.owner?.id || "Spotify Curator"),
        url: String(pl.external_urls?.spotify || `https://open.spotify.com/playlist/${pl.id}`),
        coverUrl: pl.images?.[0]?.url,
        trackCount: typeof pl.tracks?.total === "number" ? pl.tracks.total : undefined,
      });
    }
  }

  return results;
}

const spotifyAppTokenCache = new Map<string, { accessToken: string; expiresAtMs: number }>();

export function clearSpotifyAppTokenCacheForTest(): void {
  spotifyAppTokenCache.clear();
}

export async function getSpotifyAppAccessToken(
  env: NodeJS.ProcessEnv = process.env
): Promise<string> {
  const cfg = getSpotifyConfig(env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "Spotify platform credentials (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET) are not configured.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "spotify",
    });
  }

  const cached = spotifyAppTokenCache.get(cfg.clientId);
  if (cached && cached.expiresAtMs > Date.now() + 60_000) {
    return cached.accessToken;
  }

  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  const resp = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basic}`,
    },
    body: new URLSearchParams({ grant_type: "client_credentials" }).toString(),
  });

  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.access_token) {
    throw new MusicProviderError({
      message: data?.error_description || data?.error || "Spotify platform client credentials authentication failed.",
      code: resp.status === 401 ? "AUTH_EXPIRED" : "UPSTREAM_ERROR",
      statusCode: resp.status >= 400 && resp.status < 500 ? resp.status : 502,
      provider: "spotify",
    });
  }

  const expiresInSec = Math.max(60, Number(data.expires_in) || 3600);
  spotifyAppTokenCache.set(cfg.clientId, {
    accessToken: String(data.access_token),
    expiresAtMs: Date.now() + expiresInSec * 1000,
  });
  return String(data.access_token);
}

export function resolveSpotifyUrlOrUri(rawInput: string): {
  type: "track" | "album" | "artist" | "playlist";
  id: string;
} | null {
  const raw = String(rawInput || "").trim();
  if (!raw) return null;

  const uriMatch = /^spotify:(track|album|artist|playlist):([A-Za-z0-9]{10,40})$/.exec(raw);
  if (uriMatch) {
    return {
      type: uriMatch[1] as "track" | "album" | "artist" | "playlist",
      id: uriMatch[2],
    };
  }

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host !== "open.spotify.com" && !host.endsWith(".spotify.com")) {
      return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    // Support optional intl-xx prefix e.g. /intl-en/track/{id}
    const cleaned = parts[0]?.startsWith("intl-") ? parts.slice(1) : parts;
    if (cleaned.length >= 2 && ["track", "album", "artist", "playlist"].includes(cleaned[0])) {
      const id = cleaned[1];
      if (/^[A-Za-z0-9]{10,40}$/.test(id)) {
        return {
          type: cleaned[0] as "track" | "album" | "artist" | "playlist",
          id,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function searchSpotifyPublicCatalog(params: {
  query: string;
  kind?: "track" | "album" | "artist" | "playlist";
  accessToken?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<NormalizedCatalogItem[]> {
  const token = params.accessToken || (await getSpotifyAppAccessToken(params.env));
  return await searchSpotifyCatalog(token, params.query, params.kind || "track");
}

export async function lookupSpotifyResourceByUrl(params: {
  urlOrUri: string;
  accessToken?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{
  item: NormalizedCatalogItem | null;
  playlist?: NormalizedPlaylistDiscoveryItem;
}> {
  const parsed = resolveSpotifyUrlOrUri(params.urlOrUri);
  if (!parsed) {
    throw new MusicProviderError({
      message: "Unrecognized Spotify URL or URI.",
      code: "VALIDATION_ERROR",
      statusCode: 400,
      provider: "spotify",
    });
  }

  const token = params.accessToken || (await getSpotifyAppAccessToken(params.env));
  const endpoint = `https://api.spotify.com/v1/${parsed.type}s/${encodeURIComponent(parsed.id)}`;
  const res: any = await spotifyApiFetch(endpoint, token);

  if (parsed.type === "track") {
    return {
      item: {
        provider: "spotify",
        kind: "track",
        externalId: String(res.id || parsed.id),
        uri: res.uri,
        title: String(res.name || "Untitled Track"),
        artistName: Array.isArray(res.artists) ? res.artists.map((a: any) => a.name).join(", ") : "",
        artistId: Array.isArray(res.artists) && res.artists[0]?.id ? String(res.artists[0].id) : undefined,
        url: String(res.external_urls?.spotify || `https://open.spotify.com/track/${parsed.id}`),
        releaseDate: res.album?.release_date,
        coverUrl: res.album?.images?.[0]?.url,
        isrc: res.external_ids?.isrc,
      },
    };
  }

  if (parsed.type === "album") {
    return {
      item: {
        provider: "spotify",
        kind: res.album_type === "single" ? "single" : "album",
        externalId: String(res.id || parsed.id),
        uri: res.uri,
        title: String(res.name || "Untitled Release"),
        artistName: Array.isArray(res.artists) ? res.artists.map((a: any) => a.name).join(", ") : "",
        artistId: Array.isArray(res.artists) && res.artists[0]?.id ? String(res.artists[0].id) : undefined,
        url: String(res.external_urls?.spotify || `https://open.spotify.com/album/${parsed.id}`),
        releaseDate: res.release_date,
        coverUrl: res.images?.[0]?.url,
        upc: res.external_ids?.upc,
        trackCount: res.total_tracks,
        albumType: res.album_type,
      },
    };
  }

  if (parsed.type === "artist") {
    return {
      item: {
        provider: "spotify",
        kind: "artist",
        externalId: String(res.id || parsed.id),
        uri: res.uri,
        title: String(res.name || "Artist"),
        artistName: String(res.name || "Artist"),
        artistId: String(res.id || parsed.id),
        url: String(res.external_urls?.spotify || `https://open.spotify.com/artist/${parsed.id}`),
        coverUrl: res.images?.[0]?.url,
        genres: Array.isArray(res.genres) ? res.genres.slice(0, 5).map(String) : undefined,
      },
    };
  }

  const playlist: NormalizedPlaylistDiscoveryItem = {
    provider: "spotify",
    externalPlaylistId: String(res.id || parsed.id),
    title: String(res.name || "Spotify Playlist"),
    curatorName: String(res.owner?.display_name || res.owner?.id || "Spotify Curator"),
    description: typeof res.description === "string" ? res.description.replace(/<[^>]*>/g, "").slice(0, 280) : undefined,
    url: String(res.external_urls?.spotify || `https://open.spotify.com/playlist/${parsed.id}`),
    coverUrl: res.images?.[0]?.url,
    trackCount: typeof res.tracks?.total === "number" ? res.tracks.total : undefined,
    provenance: "provider_discovered",
  };
  return {
    item: {
      provider: "spotify",
      kind: "playlist",
      externalId: playlist.externalPlaylistId,
      title: playlist.title,
      artistName: playlist.curatorName,
      url: playlist.url,
      coverUrl: playlist.coverUrl,
      trackCount: playlist.trackCount,
    },
    playlist,
  };
}

export async function checkSpotifyTrackInPlaylist(params: {
  playlistId: string;
  trackIdOrTitle: { trackId?: string; trackTitle?: string; artistName?: string };
  accessToken?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{ found: boolean | null; note: string }> {
  const token = params.accessToken || (await getSpotifyAppAccessToken(params.env));
  try {
    let data: any;
    try {
      data = await spotifyApiFetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(params.playlistId)}/items?limit=50`,
        token
      );
    } catch (err: any) {
      // Fallback for older API payloads if /items is unavailable while /tracks exists
      if (err instanceof MusicProviderError && (err.statusCode === 404 || err.statusCode === 410)) {
        data = await spotifyApiFetch(
          `https://api.spotify.com/v1/playlists/${encodeURIComponent(params.playlistId)}/tracks?limit=50`,
          token
        );
      } else {
        throw err;
      }
    }
    const items = Array.isArray(data?.items) ? data.items : [];
    const targetId = params.trackIdOrTitle.trackId?.trim();
    const targetTitle = params.trackIdOrTitle.trackTitle?.trim().toLowerCase();
    const matched = items.some((row: any) => {
      const tr = row?.item || row?.track;
      if (!tr) return false;
      if (targetId && String(tr.id || "") === targetId) return true;
      if (targetTitle && String(tr.name || "").trim().toLowerCase() === targetTitle) return true;
      return false;
    });
    return {
      found: matched,
      note: matched
        ? "Track found within the first 50 items of this Spotify playlist."
        : `Not detected within the first ${items.length} fetched playlist items.`,
    };
  } catch (err: any) {
    return {
      found: null,
      note:
        err instanceof MusicProviderError
          ? `Track check unavailable for this Spotify playlist (${err.message})`
          : "Track inclusion check unavailable for this Spotify playlist.",
    };
  }
}

export async function createSpotifyPlaylist(
  accessToken: string,
  _spotifyUserId: string | undefined,
  params: { name: string; description?: string; isPublic: boolean; trackUris?: string[] }
): Promise<NormalizedPlaylistResult> {
  // Spotify Web API (Feb 2026+): POST /v1/users/{user_id}/playlists was removed; use POST /v1/me/playlists
  const created: any = await spotifyApiFetch(
    "https://api.spotify.com/v1/me/playlists",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        name: params.name.trim().slice(0, 100),
        description: (params.description || "Created with KeedoHub Connected Music").trim().slice(0, 300),
        public: Boolean(params.isPublic),
      }),
    }
  );

  const validUris = (params.trackUris || [])
    .map((u) => String(u).trim())
    .filter((u) => /^spotify:track:[A-Za-z0-9]+$/.test(u))
    .slice(0, 50);

  if (validUris.length > 0 && created?.id) {
    // Spotify Web API (Feb 2026+): POST /v1/playlists/{playlist_id}/items replaces deprecated /tracks
    await spotifyApiFetch(
      `https://api.spotify.com/v1/playlists/${encodeURIComponent(created.id)}/items`,
      accessToken,
      {
        method: "POST",
        body: JSON.stringify({ uris: validUris }),
      }
    );
  }

  const isPublic = Boolean(created.public ?? params.isPublic);
  return {
    provider: "spotify",
    playlistId: String(created.id),
    title: String(created.name || params.name),
    description: created.description,
    url: created.external_urls?.spotify,
    isPublic,
    privacyStatus: isPublic ? "public" : "private",
    addedCount: validUris.length,
  };
}
