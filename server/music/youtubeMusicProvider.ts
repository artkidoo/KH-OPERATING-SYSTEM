import type { Request } from "express";
import { buildProviderCallbackUri } from "./cryptoStore";
import {
  MusicProviderError,
  NormalizedArtistProfile,
  NormalizedCatalogItem,
  NormalizedPlaylistResult,
  ProviderEnvironmentReadiness,
} from "./types";

export const YOUTUBE_DEFAULT_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/youtube",
];

export interface YouTubeEnvConfig {
  clientId: string;
  clientSecret: string;
  configured: boolean;
}

export function getYouTubeConfig(env: NodeJS.ProcessEnv = process.env): YouTubeEnvConfig {
  const clientId = (env.YOUTUBE_CLIENT_ID || env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (env.YOUTUBE_CLIENT_SECRET || env.GOOGLE_CLIENT_SECRET || "").trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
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

  return {
    provider: "youtube_music",
    displayName: "YouTube Music",
    configured: cfg.configured,
    authMethod: "google_oauth2",
    publicProductionAllowed: cfg.configured,
    missingEnvVars,
    redirectUri: buildProviderCallbackUri("youtube_music", req, env),
    capabilities: [
      "Google OAuth 2.0 + PKCE with AES-256-GCM encrypted refresh tokens and upstream token revocation",
      "Official YouTube Data API v3 channel & Music-category video search returning both youtube.com and music.youtube.com URLs",
      "User-initiated YouTube / YouTube Music playlist creation and video additions",
    ],
    limitations: [
      "No official public YouTube Music listening-history, Content ID partner reporting, or private YouTube Music Analytics API exists via YouTube Data API v3.",
      "Default Google Cloud quota allocates 10,000 units/day general operations and a separate search.list daily call cap (~100 calls/day). Public multi-user rollout of restricted youtube playlist write scope requires Google OAuth verification.",
    ],
    honestDisclosure:
      "Powered strictly by official Google OAuth 2.0 & YouTube Data API v3 (channel check, Music video search, and user-initiated playlists). Does not scrape listening history or provide Content ID partner access.",
    quotaStatus: "normal",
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

export async function searchYouTubeMusicCatalog(
  accessToken: string,
  query: string,
  kind: "track" | "album" | "artist" = "track"
): Promise<NormalizedCatalogItem[]> {
  const ytType = kind === "artist" ? "channel" : "video";
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("q", query.trim().slice(0, 120));
  url.searchParams.set("type", ytType);
  url.searchParams.set("maxResults", "8");
  if (ytType === "video") {
    url.searchParams.set("videoCategoryId", "10"); // Music category
  }

  const data: any = await youtubeApiFetch(url.toString(), accessToken);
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
        url: `https://music.youtube.com/channel/${item.id.channelId}`,
        secondaryUrl: `https://www.youtube.com/channel/${item.id.channelId}`,
        coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.default?.url,
      });
    } else if (item.id?.videoId) {
      const videoId = String(item.id.videoId);
      out.push({
        provider: "youtube_music",
        kind: "video",
        externalId: videoId,
        title: String(sn.title || "Music Video"),
        artistName: String(sn.channelTitle || ""),
        url: `https://music.youtube.com/watch?v=${videoId}`,
        secondaryUrl: `https://www.youtube.com/watch?v=${videoId}`,
        releaseDate: sn.publishedAt ? String(sn.publishedAt).slice(0, 10) : undefined,
        coverUrl: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url,
      });
    }
  }
  return out;
}

export async function createYouTubePlaylist(
  accessToken: string,
  params: { title: string; description?: string; isPublic: boolean; videoIds?: string[] }
): Promise<NormalizedPlaylistResult> {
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
          privacyStatus: params.isPublic ? "public" : "unlisted",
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
    isPublic: Boolean(params.isPublic),
    addedCount,
  };
}
