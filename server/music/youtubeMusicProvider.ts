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

export const YOUTUBE_READ_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
];

// Official Google minimum scope supporting channels.list, search.list, playlists.insert,
// and playlistItems.insert over SSL without requesting legacy umbrella `youtube` scope.
export const YOUTUBE_DEFAULT_SCOPES = [
  "https://www.googleapis.com/auth/youtube.force-ssl",
];

export const YOUTUBE_ALLOWED_SCOPES = [
  ...YOUTUBE_DEFAULT_SCOPES,
  ...YOUTUBE_READ_SCOPES,
];

export function hasYouTubePlaylistWriteScope(grantedScopes: string[] = []): boolean {
  const set = new Set(grantedScopes.map((s) => String(s || "").trim()));
  return (
    set.has("https://www.googleapis.com/auth/youtube.force-ssl") ||
    set.has("https://www.googleapis.com/auth/youtube") ||
    set.has("https://www.googleapis.com/auth/youtubepartner")
  );
}

export type YouTubeCredentialSource = "youtube_env" | "google_fallback" | "mixed" | "unset";

export interface YouTubeEnvConfig {
  clientId: string;
  clientSecret: string;
  apiKey: string;
  configured: boolean;
  publicLookupReady: boolean;
  credentialSource: YouTubeCredentialSource;
  deprecatedFallbackActive: boolean;
}

export function getYouTubePublicApiKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.YOUTUBE_API_KEY || "").trim();
}

export function getYouTubeConfig(env: NodeJS.ProcessEnv = process.env): YouTubeEnvConfig {
  const ytId = (env.YOUTUBE_CLIENT_ID || "").trim();
  const ytSecret = (env.YOUTUBE_CLIENT_SECRET || "").trim();
  const gId = (env.GOOGLE_CLIENT_ID || "").trim();
  const gSecret = (env.GOOGLE_CLIENT_SECRET || "").trim();
  const apiKey = getYouTubePublicApiKey(env);

  const clientId = ytId || gId;
  const clientSecret = ytSecret || gSecret;

  let credentialSource: YouTubeCredentialSource = "unset";
  if (ytId && ytSecret) {
    credentialSource = "youtube_env";
  } else if (!ytId && !ytSecret && (gId || gSecret)) {
    credentialSource = "google_fallback";
  } else if ((ytId || ytSecret) && (gId || gSecret)) {
    credentialSource = "mixed";
  } else if (ytId || ytSecret) {
    credentialSource = "youtube_env";
  }

  return {
    clientId,
    clientSecret,
    apiKey,
    configured: Boolean(clientId && clientSecret),
    publicLookupReady: Boolean(apiKey),
    credentialSource,
    deprecatedFallbackActive: credentialSource === "google_fallback" || credentialSource === "mixed",
  };
}

export function getYouTubeMusicReadiness(
  req?: Request,
  env: NodeJS.ProcessEnv = process.env
): ProviderEnvironmentReadiness {
  const cfg = getYouTubeConfig(env);
  const missingEnvVars: string[] = [];
  if (!cfg.clientId) missingEnvVars.push("YOUTUBE_CLIENT_ID");
  if (!cfg.clientSecret) missingEnvVars.push("YOUTUBE_CLIENT_SECRET");

  let redirectUri: string | undefined;
  try {
    redirectUri = buildProviderCallbackUri("youtube_music", req, env);
  } catch {
    redirectUri = undefined;
  }

  return {
    provider: "youtube_music",
    displayName: "YouTube (Data API v3)",
    configured: cfg.configured,
    authMethod: "google_oauth2",
    publicProductionAllowed: cfg.configured,
    missingEnvVars,
    redirectUri,
    credentialSource: cfg.credentialSource,
    deprecatedFallbackActive: cfg.deprecatedFallbackActive,
    approvalStatus: cfg.deprecatedFallbackActive
      ? "Using deprecated GOOGLE_CLIENT_* fallback; migrate to YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET. Google OAuth Testing mode expires refresh tokens in 7 days."
      : "Google OAuth Consent Screen verification required for public multi-user rollout (Testing mode expires refresh tokens in 7 days)",
    featureSupport: {
      catalogueSearch: true,
      profileOrChannelRead: true,
      playlistWrite: true,
      playback: false,
    },
    capabilities: [
      "Google OAuth 2.0 + PKCE with versioned AES-256-GCM encrypted refresh tokens and upstream token revocation",
      "Official YouTube Data API v3 channel read & Music-category video search returning youtube.com and music.youtube.com links",
      "User-initiated YouTube playlist creation (public, unlisted, or private) and video additions via youtube.force-ssl scope",
    ],
    limitations: [
      "There is NO public official YouTube Music API. KeedoHub uses YouTube Data API v3 only — no YouTube Music listening history, audio-only catalogue distinction, Content ID partner reporting, or YouTube Music Analytics.",
      "Default Google Cloud quota is 10,000 units/day (search.list costs 100 units, playlistItems.insert costs 50 units). Repeated identical searches are briefly cached per workspace.",
      "Google OAuth apps in Testing mode cap test users at 100 and expire refresh tokens after 7 days; public rollout of youtube.force-ssl requires Google OAuth verification.",
    ],
    honestDisclosure: cfg.deprecatedFallbackActive
      ? "Powered strictly by Google OAuth 2.0 & YouTube Data API v3 (NOT a full YouTube Music API). Currently reading deprecated GOOGLE_CLIENT_* fallback env vars — migrate to YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET."
      : "Powered strictly by official Google OAuth 2.0 & YouTube Data API v3 (channel check, Music-category video search, and user-initiated YouTube playlists linked as music.youtube.com). No playback, listening history, or Content ID access.",
    quotaStatus: cfg.deprecatedFallbackActive ? "warning" : "normal",
  };
}

export function buildYouTubeAuthorizeUrl(params: {
  state: string;
  codeChallenge: string;
  redirectUri: string;
  scopes?: string[];
  env?: NodeJS.ProcessEnv;
}): string {
  const cfg = getYouTubeConfig(params.env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "YouTube Music OAuth is not configured (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET missing).",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "youtube_music",
    });
  }

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", (params.scopes?.length ? params.scopes : YOUTUBE_DEFAULT_SCOPES).join(" "));
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  return url.toString();
}

export async function exchangeYouTubeCode(params: {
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
  const cfg = getYouTubeConfig(params.env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "YouTube OAuth credentials are missing on the server.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "youtube_music",
    });
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    code_verifier: params.codeVerifier,
  });

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.access_token) {
    throw new MusicProviderError({
      message: data?.error_description || data?.error || "Google OAuth token exchange failed.",
      code: resp.status === 401 ? "AUTH_EXPIRED" : "UPSTREAM_ERROR",
      statusCode: resp.status === 400 ? 400 : 502,
      provider: "youtube_music",
    });
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: Number(data.expires_in) || 3599,
    scope: String(data.scope || ""),
    tokenType: String(data.token_type || "Bearer"),
  };
}

export async function refreshYouTubeToken(
  refreshToken: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
}> {
  const cfg = getYouTubeConfig(env);
  if (!cfg.configured) {
    throw new MusicProviderError({
      message: "YouTube OAuth credentials are missing on the server.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "youtube_music",
    });
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
  });

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.access_token) {
    throw new MusicProviderError({
      message: data?.error_description || "YouTube OAuth refresh token expired or revoked.",
      code: "AUTH_EXPIRED",
      statusCode: 401,
      provider: "youtube_music",
    });
  }
  return {
    accessToken: data.access_token,
    refreshToken: refreshToken,
    expiresIn: Number(data.expires_in) || 3599,
  };
}

export async function revokeYouTubeToken(token: string): Promise<void> {
  if (!token) return;
  try {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  } catch {
    // Non-fatal on disconnect
  }
}

export async function youtubeApiFetch<T = any>(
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
    const retryAfter = Number(resp.headers.get("retry-after") || "60") || 60;
    throw new MusicProviderError({
      message: `YouTube API rate limit reached. Retry after ${retryAfter}s.`,
      code: "RATE_LIMITED",
      statusCode: 429,
      provider: "youtube_music",
      retryAfterSeconds: retryAfter,
    });
  }

  const data: any = await resp.json().catch(() => ({}));
  if (resp.status === 401) {
    throw new MusicProviderError({
      message: "YouTube authorization expired. Reconnect your Google / YouTube account.",
      code: "AUTH_EXPIRED",
      statusCode: 401,
      provider: "youtube_music",
    });
  }
  if (resp.status === 403) {
    const reasons: string[] = Array.isArray(data?.error?.errors)
      ? data.error.errors.map((e: any) => String(e.reason || ""))
      : [];
    const isQuota = reasons.some((r) => /quota|dailyLimit|rateLimit/i.test(r));
    throw new MusicProviderError({
      message: isQuota
        ? "YouTube Data API daily quota exceeded for this Google Cloud project. Use manual YouTube Music links on your releases as fallback."
        : data?.error?.message || "YouTube API permission denied (check granted scopes).",
      code: isQuota ? "QUOTA_EXCEEDED" : "INSUFFICIENT_SCOPE",
      statusCode: isQuota ? 429 : 403,
      provider: "youtube_music",
    });
  }
  if (!resp.ok) {
    throw new MusicProviderError({
      message: data?.error?.message || `YouTube API error (${resp.status})`,
      code: "UPSTREAM_ERROR",
      statusCode: resp.status >= 400 && resp.status < 500 ? resp.status : 502,
      provider: "youtube_music",
    });
  }

  return data as T;
}

export async function fetchYouTubeChannelProfile(accessToken: string): Promise<NormalizedArtistProfile> {
  const data: any = await youtubeApiFetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    accessToken
  );
  const channel = data?.items?.[0];
  if (!channel) {
    return {
      provider: "youtube_music",
      externalId: "yt_user",
      name: "Google / YouTube Account",
      url: "https://music.youtube.com",
    };
  }
  const snippet = channel.snippet || {};
  const customUrl = snippet.customUrl ? String(snippet.customUrl).trim() : "";
  return {
    provider: "youtube_music",
    externalId: String(channel.id),
    name: String(snippet.title || "YouTube Channel"),
    handle: customUrl || undefined,
    url: customUrl
      ? `https://www.youtube.com/${customUrl.startsWith("@") ? customUrl : `@${customUrl}`}`
      : `https://www.youtube.com/channel/${channel.id}`,
    avatarUrl: snippet.thumbnails?.high?.url || snippet.thumbnails?.default?.url,
    countryOrStorefront: snippet.country,
    followersCount: channel.statistics?.subscriberCount ? Number(channel.statistics.subscriberCount) : undefined,
  };
}

const YT_SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;
const YT_SEARCH_CACHE_MAX_ENTRIES = 100;
const ytSearchCache = new Map<string, { expiresAtMs: number; items: NormalizedCatalogItem[] }>();

export function clearYouTubeSearchCacheForTest(): void {
  ytSearchCache.clear();
}

export async function youtubePublicApiFetch<T = any>(
  url: string,
  options: { accessToken?: string; apiKey?: string }
): Promise<T> {
  if (options.accessToken) {
    return await youtubeApiFetch<T>(url, options.accessToken);
  }
  if (!options.apiKey) {
    throw new MusicProviderError({
      message: "YouTube public search requires YOUTUBE_API_KEY or a connected Google/YouTube account.",
      code: "PROVIDER_NOT_CONFIGURED",
      statusCode: 503,
      provider: "youtube_music",
    });
  }
  const u = new URL(url);
  u.searchParams.set("key", options.apiKey);
  const resp = await fetch(u.toString(), {
    headers: { "Content-Type": "application/json" },
  });
  if (resp.status === 429) {
    const retryAfter = Number(resp.headers.get("retry-after") || "60") || 60;
    throw new MusicProviderError({
      message: `YouTube API rate limit reached. Retry after ${retryAfter}s.`,
      code: "RATE_LIMITED",
      statusCode: 429,
      provider: "youtube_music",
      retryAfterSeconds: retryAfter,
    });
  }
  const data: any = await resp.json().catch(() => ({}));
  if (resp.status === 403) {
    const reasons: string[] = Array.isArray(data?.error?.errors)
      ? data.error.errors.map((e: any) => String(e.reason || ""))
      : [];
    const isQuota = reasons.some((r) => /quota|dailyLimit|rateLimit/i.test(r));
    throw new MusicProviderError({
      message: isQuota
        ? "YouTube Data API daily quota exceeded for this Google Cloud project."
        : data?.error?.message || "YouTube Data API key rejected request.",
      code: isQuota ? "QUOTA_EXCEEDED" : "UPSTREAM_ERROR",
      statusCode: isQuota ? 429 : 403,
      provider: "youtube_music",
    });
  }
  if (!resp.ok) {
    throw new MusicProviderError({
      message: data?.error?.message || `YouTube API error (${resp.status})`,
      code: "UPSTREAM_ERROR",
      statusCode: resp.status >= 400 && resp.status < 500 ? resp.status : 502,
      provider: "youtube_music",
    });
  }
  return data as T;
}

export function resolveYouTubeUrl(rawUrl: string): {
  hostKind: "youtube_music" | "youtube";
  kind: "video" | "playlist" | "channel";
  id: string;
  handle?: string;
} | null {
  try {
    const parsed = new URL(String(rawUrl || "").trim());
    const host = parsed.hostname.toLowerCase();
    const isYtMusic = host === "music.youtube.com";
    const isYtMain = host === "youtube.com" || host === "www.youtube.com" || host === "m.youtube.com" || host === "youtu.be";
    if (!isYtMusic && !isYtMain) return null;

    const hostKind: "youtube_music" | "youtube" = isYtMusic ? "youtube_music" : "youtube";

    if (host === "youtu.be") {
      const vid = parsed.pathname.split("/").filter(Boolean)[0];
      if (vid && /^[A-Za-z0-9_-]{6,20}$/.test(vid)) {
        return { hostKind, kind: "video", id: vid };
      }
      return null;
    }

    const vParam = parsed.searchParams.get("v");
    const listParam = parsed.searchParams.get("list");
    if (parsed.pathname === "/playlist" && listParam && /^[A-Za-z0-9_-]{6,80}$/.test(listParam)) {
      return { hostKind, kind: "playlist", id: listParam };
    }
    if (vParam && /^[A-Za-z0-9_-]{6,20}$/.test(vParam)) {
      return { hostKind, kind: "video", id: vParam };
    }
    if (listParam && /^[A-Za-z0-9_-]{6,80}$/.test(listParam)) {
      return { hostKind, kind: "playlist", id: listParam };
    }

    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts[0] === "shorts" && parts[1] && /^[A-Za-z0-9_-]{6,20}$/.test(parts[1])) {
      return { hostKind, kind: "video", id: parts[1] };
    }
    if (parts[0] === "channel" && parts[1] && /^[A-Za-z0-9_-]{6,60}$/.test(parts[1])) {
      return { hostKind, kind: "channel", id: parts[1] };
    }
    if (parts[0]?.startsWith("@") && /^@[A-Za-z0-9_.-]{2,50}$/.test(parts[0])) {
      return { hostKind, kind: "channel", id: parts[0], handle: parts[0] };
    }
    return null;
  } catch {
    return null;
  }
}

export async function searchYouTubePublicCatalog(params: {
  query: string;
  kind?: "track" | "album" | "artist" | "playlist";
  accessToken?: string;
  workspaceId?: string;
  bypassCache?: boolean;
  env?: NodeJS.ProcessEnv;
}): Promise<NormalizedCatalogItem[]> {
  const apiKey = getYouTubePublicApiKey(params.env);
  const cleanQuery = params.query.trim().slice(0, 120);
  const ytType =
    params.kind === "artist"
      ? "channel"
      : params.kind === "playlist"
      ? "playlist"
      : "video";

  const cacheKey = `${params.workspaceId || "platform"}:${ytType}:${cleanQuery.toLowerCase()}`;
  if (!params.bypassCache) {
    const cached = ytSearchCache.get(cacheKey);
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached.items;
    }
    if (cached) ytSearchCache.delete(cacheKey);
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("q", cleanQuery);
  url.searchParams.set("type", ytType);
  url.searchParams.set("maxResults", "8");
  if (ytType === "video") {
    url.searchParams.set("videoCategoryId", "10");
  }

  const data: any = await youtubePublicApiFetch(url.toString(), {
    accessToken: params.accessToken,
    apiKey,
  });

  const out: NormalizedCatalogItem[] = [];
  for (const item of data?.items || []) {
    const sn = item.snippet || {};
    if (ytType === "channel" && item.id?.channelId) {
      out.push({
        provider: "youtube_music",
        kind: "artist",
        externalId: String(item.id.channelId),
        title: String(sn.title || "Channel"),
        artistName: String(sn.channelTitle || sn.title || ""),
        artistId: String(item.id.channelId),
        url: `https://music.youtube.com/channel/${item.id.channelId}`,
        secondaryUrl: `https://www.youtube.com/channel/${item.id.channelId}`,
        coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.default?.url,
      });
    } else if (ytType === "playlist" && item.id?.playlistId) {
      const pid = String(item.id.playlistId);
      out.push({
        provider: "youtube_music",
        kind: "playlist",
        externalId: pid,
        title: String(sn.title || "YouTube Playlist"),
        artistName: String(sn.channelTitle || "YouTube Curator"),
        url: `https://music.youtube.com/playlist?list=${pid}`,
        secondaryUrl: `https://www.youtube.com/playlist?list=${pid}`,
        coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url,
      });
    } else if (item.id?.videoId) {
      const videoId = String(item.id.videoId);
      out.push({
        provider: "youtube_music",
        kind: "video",
        externalId: videoId,
        title: String(sn.title || "Music Video"),
        artistName: String(sn.channelTitle || ""),
        artistId: sn.channelId ? String(sn.channelId) : undefined,
        url: `https://music.youtube.com/watch?v=${videoId}`,
        secondaryUrl: `https://www.youtube.com/watch?v=${videoId}`,
        releaseDate: sn.publishedAt ? String(sn.publishedAt).slice(0, 10) : undefined,
        coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url,
      });
    }
  }

  if (ytSearchCache.size >= YT_SEARCH_CACHE_MAX_ENTRIES) {
    const firstKey = ytSearchCache.keys().next().value;
    if (firstKey) ytSearchCache.delete(firstKey);
  }
  ytSearchCache.set(cacheKey, { expiresAtMs: Date.now() + YT_SEARCH_CACHE_TTL_MS, items: out });
  return out;
}

export async function searchYouTubeMusicCatalog(
  accessToken: string,
  query: string,
  kind: "track" | "album" | "artist" = "track",
  options?: { workspaceId?: string; bypassCache?: boolean }
): Promise<NormalizedCatalogItem[]> {
  return await searchYouTubePublicCatalog({
    query,
    kind,
    accessToken,
    workspaceId: options?.workspaceId,
    bypassCache: options?.bypassCache,
  });
}

export async function lookupYouTubeResourceByUrl(params: {
  url: string;
  accessToken?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{
  item: NormalizedCatalogItem | null;
  playlist?: NormalizedPlaylistDiscoveryItem;
  resolvedVia: "youtube_data_api" | "public_oembed";
  hostKind: "youtube_music" | "youtube";
}> {
  const parsed = resolveYouTubeUrl(params.url);
  if (!parsed) {
    throw new MusicProviderError({
      message: "Unrecognized YouTube or YouTube Music URL.",
      code: "VALIDATION_ERROR",
      statusCode: 400,
      provider: "youtube_music",
    });
  }

  const apiKey = getYouTubePublicApiKey(params.env);
  if (params.accessToken || apiKey) {
    if (parsed.kind === "video") {
      const data: any = await youtubePublicApiFetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${encodeURIComponent(parsed.id)}`,
        { accessToken: params.accessToken, apiKey }
      );
      const vid = data?.items?.[0];
      if (!vid) {
        return { item: null, resolvedVia: "youtube_data_api", hostKind: parsed.hostKind };
      }
      const sn = vid.snippet || {};
      return {
        resolvedVia: "youtube_data_api",
        hostKind: parsed.hostKind,
        item: {
          provider: "youtube_music",
          kind: "video",
          externalId: String(vid.id),
          title: String(sn.title || "YouTube Track"),
          artistName: String(sn.channelTitle || ""),
          artistId: sn.channelId ? String(sn.channelId) : undefined,
          url:
            parsed.hostKind === "youtube_music"
              ? `https://music.youtube.com/watch?v=${vid.id}`
              : `https://www.youtube.com/watch?v=${vid.id}`,
          secondaryUrl: `https://music.youtube.com/watch?v=${vid.id}`,
          releaseDate: sn.publishedAt ? String(sn.publishedAt).slice(0, 10) : undefined,
          coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url,
        },
      };
    }

    if (parsed.kind === "playlist") {
      const data: any = await youtubePublicApiFetch(
        `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&id=${encodeURIComponent(parsed.id)}`,
        { accessToken: params.accessToken, apiKey }
      );
      const pl = data?.items?.[0];
      if (!pl) {
        return { item: null, resolvedVia: "youtube_data_api", hostKind: parsed.hostKind };
      }
      const sn = pl.snippet || {};
      const plUrl =
        parsed.hostKind === "youtube_music"
          ? `https://music.youtube.com/playlist?list=${pl.id}`
          : `https://www.youtube.com/playlist?list=${pl.id}`;
      const playlist: NormalizedPlaylistDiscoveryItem = {
        provider: "youtube_music",
        externalPlaylistId: String(pl.id),
        title: String(sn.title || "YouTube Playlist"),
        curatorName: String(sn.channelTitle || "YouTube Curator"),
        description: sn.description ? String(sn.description).slice(0, 280) : undefined,
        url: plUrl,
        coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url,
        trackCount:
          typeof pl.contentDetails?.itemCount === "number" ? pl.contentDetails.itemCount : undefined,
        provenance: "provider_discovered",
      };
      return {
        resolvedVia: "youtube_data_api",
        hostKind: parsed.hostKind,
        playlist,
        item: {
          provider: "youtube_music",
          kind: "playlist",
          externalId: playlist.externalPlaylistId,
          title: playlist.title,
          artistName: playlist.curatorName,
          url: playlist.url,
          coverUrl: playlist.coverUrl,
          trackCount: playlist.trackCount,
        },
      };
    }

    const chUrl = parsed.handle
      ? `https://www.googleapis.com/youtube/v3/channels?part=snippet&forHandle=${encodeURIComponent(parsed.handle.replace(/^@/, ""))}`
      : `https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${encodeURIComponent(parsed.id)}`;
    const chData: any = await youtubePublicApiFetch(chUrl, {
      accessToken: params.accessToken,
      apiKey,
    });
    const ch = chData?.items?.[0];
    if (!ch) {
      return { item: null, resolvedVia: "youtube_data_api", hostKind: parsed.hostKind };
    }
    const sn = ch.snippet || {};
    return {
      resolvedVia: "youtube_data_api",
      hostKind: parsed.hostKind,
      item: {
        provider: "youtube_music",
        kind: "artist",
        externalId: String(ch.id),
        title: String(sn.title || "YouTube Channel"),
        artistName: String(sn.title || "YouTube Channel"),
        artistId: String(ch.id),
        url: `https://music.youtube.com/channel/${ch.id}`,
        secondaryUrl: `https://www.youtube.com/channel/${ch.id}`,
        coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.default?.url,
      },
    };
  }

  // Fallback without API key or OAuth: official YouTube public oEmbed for videos/playlists
  const canonicalWatch =
    parsed.kind === "video"
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(parsed.id)}`
      : parsed.kind === "playlist"
      ? `https://www.youtube.com/playlist?list=${encodeURIComponent(parsed.id)}`
      : `https://www.youtube.com/${parsed.handle ? parsed.handle : `channel/${parsed.id}`}`;

  const oembedResp = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalWatch)}&format=json`
  );
  if (oembedResp.status === 404 || oembedResp.status === 400) {
    return { item: null, resolvedVia: "public_oembed", hostKind: parsed.hostKind };
  }
  if (!oembedResp.ok) {
    throw new MusicProviderError({
      message: `YouTube public oEmbed resolution returned HTTP ${oembedResp.status}.`,
      code: "UPSTREAM_ERROR",
      statusCode: 502,
      provider: "youtube_music",
    });
  }
  const oembed: any = await oembedResp.json().catch(() => ({}));
  const title = String(oembed.title || "").trim();
  const authorName = String(oembed.author_name || "").trim();
  if (!title) {
    return { item: null, resolvedVia: "public_oembed", hostKind: parsed.hostKind };
  }
  const item: NormalizedCatalogItem = {
    provider: "youtube_music",
    kind: parsed.kind === "playlist" ? "playlist" : parsed.kind === "channel" ? "artist" : "video",
    externalId: parsed.id,
    title,
    artistName: authorName,
    url: String(params.url).trim(),
    coverUrl: typeof oembed.thumbnail_url === "string" ? oembed.thumbnail_url : undefined,
  };
  return {
    resolvedVia: "public_oembed",
    hostKind: parsed.hostKind,
    item,
    ...(parsed.kind === "playlist"
      ? {
          playlist: {
            provider: "youtube_music",
            externalPlaylistId: parsed.id,
            title,
            curatorName: authorName || "YouTube Creator",
            url: String(params.url).trim(),
            coverUrl: item.coverUrl,
            provenance: "provider_discovered" as const,
          },
        }
      : {}),
  };
}

export async function checkYouTubeVideoInPlaylist(params: {
  playlistId: string;
  videoId?: string;
  accessToken?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{ found: boolean | null; note: string }> {
  const apiKey = getYouTubePublicApiKey(params.env);
  if (!params.videoId) {
    return { found: null, note: "No YouTube video ID available on this release to verify inclusion." };
  }
  if (!params.accessToken && !apiKey) {
    return {
      found: null,
      note: "Checking whether a video is inside a YouTube playlist requires YOUTUBE_API_KEY or a connected YouTube account.",
    };
  }
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("playlistId", params.playlistId);
    url.searchParams.set("videoId", params.videoId);
    url.searchParams.set("maxResults", "5");
    const data: any = await youtubePublicApiFetch(url.toString(), {
      accessToken: params.accessToken,
      apiKey,
    });
    const found = Array.isArray(data?.items) && data.items.length > 0;
    return {
      found,
      note: found
        ? "Verified via YouTube Data API v3: this release video appears in the playlist."
        : "Verified via YouTube Data API v3: video ID not found in this playlist.",
    };
  } catch (err: any) {
    return {
      found: null,
      note:
        err instanceof MusicProviderError
          ? `Playlist inclusion check unavailable (${err.message})`
          : "Playlist inclusion check unavailable.",
    };
  }
}

export async function createYouTubePlaylist(
  accessToken: string,
  params: {
    title: string;
    description?: string;
    isPublic?: boolean;
    privacyStatus?: "public" | "unlisted" | "private";
    videoIds?: string[];
  }
): Promise<NormalizedPlaylistResult> {
  const effectivePrivacy: "public" | "unlisted" | "private" =
    params.privacyStatus === "public" || params.privacyStatus === "unlisted" || params.privacyStatus === "private"
      ? params.privacyStatus
      : params.isPublic
      ? "public"
      : "private";

  const created: any = await youtubeApiFetch(
    "https://www.googleapis.com/youtube/v3/playlists?part=snippet,status",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        snippet: {
          title: params.title.trim().slice(0, 150),
          description: (params.description || "Created with KeedoHub Connected Music").trim().slice(0, 1000),
        },
        status: {
          privacyStatus: effectivePrivacy,
        },
      }),
    }
  );

  const playlistId = String(created.id || "");
  let addedCount = 0;
  const validVideoIds = (params.videoIds || [])
    .map((v) => String(v).trim())
    .filter((v) => /^[A-Za-z0-9_-]{6,20}$/.test(v))
    .slice(0, 25);

  if (playlistId && validVideoIds.length > 0) {
    for (const videoId of validVideoIds) {
      await youtubeApiFetch(
        "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet",
        accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            snippet: {
              playlistId,
              resourceId: {
                kind: "youtube#video",
                videoId,
              },
            },
          }),
        }
      );
      addedCount += 1;
    }
  }

  return {
    provider: "youtube_music",
    playlistId,
    title: String(created.snippet?.title || params.title),
    description: created.snippet?.description,
    url: playlistId ? `https://music.youtube.com/playlist?list=${playlistId}` : undefined,
    isPublic: effectivePrivacy === "public",
    privacyStatus: effectivePrivacy,
    addedCount,
  };
}
