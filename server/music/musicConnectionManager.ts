import type { Request } from "express";
import { db, type ConnectedMusicConnectionRecord } from "../db";
import { validateAssetUrlField } from "../security/guards";
import { serverIntegrationService } from "../integrations/serverIntegrationService";
import {
  buildProviderCallbackUri,
  consumePendingOAuthState,
  createPendingOAuthState,
  decryptTokenPayload,
  decryptTokenPayloadWithMeta,
  encryptTokenPayload,
  getEncryptionReadiness,
  getOAuthStateStoreReadiness,
  isMusicTokenEncryptionKeyConfigured,
  resolveCanonicalMusicOrigin,
  toPublicMusicConnection,
} from "./cryptoStore";
import {
  buildSpotifyAuthorizeUrl,
  createSpotifyPlaylist,
  exchangeSpotifyCode,
  fetchSpotifyProfile,
  getSpotifyConfig,
  getSpotifyReadiness,
  isSpotifyUserAllowedInCurrentTier,
  refreshSpotifyToken,
  searchSpotifyCatalog,
  SPOTIFY_DEFAULT_SCOPES,
  SPOTIFY_OPTIONAL_SCOPES,
} from "./spotifyProvider";
import {
  createAppleMusicPlaylist,
  generateAppleDeveloperToken,
  getAppleMusicConfig,
  getAppleMusicReadiness,
  normalizeVerifiedStorefront,
  searchAppleMusicCatalog,
  verifyAppleMusicUserToken,
} from "./appleMusicProvider";
import {
  buildYouTubeAuthorizeUrl,
  createYouTubePlaylist,
  exchangeYouTubeCode,
  fetchYouTubeChannelProfile,
  getYouTubeMusicReadiness,
  hasYouTubePlaylistWriteScope,
  refreshYouTubeToken,
  revokeYouTubeToken,
  searchYouTubeMusicCatalog,
  YOUTUBE_ALLOWED_SCOPES,
  YOUTUBE_DEFAULT_SCOPES,
} from "./youtubeMusicProvider";
import {
  DecryptedTokenPayload,
  MusicProviderError,
  MusicProviderId,
  NormalizedCatalogItem,
  NormalizedPlaylistResult,
  PlaylistPrivacyStatus,
  ProviderEnvironmentReadiness,
} from "./types";

const VALID_PROVIDERS = new Set<MusicProviderId>(["spotify", "apple_music", "youtube_music"]);

export function assertValidMusicProvider(raw: string): MusicProviderId {
  const clean = String(raw || "").trim().toLowerCase() as MusicProviderId;
  if (!VALID_PROVIDERS.has(clean)) {
    throw new MusicProviderError({
      message: `Unsupported music provider "${raw}". Only spotify, apple_music, and youtube_music are supported.`,
      code: "VALIDATION_ERROR",
      statusCode: 400,
    });
  }
  return clean;
}

export function getAllProviderReadiness(
  req?: Request,
  env: NodeJS.ProcessEnv = process.env
): ProviderEnvironmentReadiness[] {
  return [
    getSpotifyReadiness(req, env),
    getAppleMusicReadiness(env),
    getYouTubeMusicReadiness(req, env),
  ];
}

function getWorkspacePlaylistPushCountThisMonth(workspaceId: string): number {
  const now = new Date();
  const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return db
    .getConnectedMusicEvents(workspaceId, 500)
    .filter(
      (e) =>
        e.action === "playlist_created" &&
        e.status === "success" &&
        e.createdAt.startsWith(monthPrefix)
    ).length;
}

export const FREE_MONTHLY_PLAYLIST_PUSH_LIMIT = 2;

export const musicConnectionManager = {
  getWorkspaceDashboard(workspaceId: string, req?: Request) {
    const providers = getAllProviderReadiness(req);
    const connections = db
      .getConnectedMusicConnections(workspaceId)
      .map(toPublicMusicConnection);
    const events = db.getConnectedMusicEvents(workspaceId, 40).map(({ userId: _u, details: _d, ...ev }) => ev);

    const ent = db.getWorkspaceEntitlements(workspaceId, false);
    const tier: "free" | "pro" = ent?.hasPaidEntitlement ? "pro" : "free";
    const monthlyPlaylistPushesUsed = getWorkspacePlaylistPushCountThisMonth(workspaceId);

    const legacyNonMusic = serverIntegrationService
      .getConnections(workspaceId)
      .filter((c) => !["spotify", "apple_music", "youtube_music"].includes(c.providerId));

    return {
      providers,
      connections,
      events,
      entitlements: {
        tier,
        monthlyPlaylistPushesUsed,
        monthlyPlaylistPushLimit: tier === "pro" ? null : FREE_MONTHLY_PLAYLIST_PUSH_LIMIT,
        automatedPromoDraftsAllowed: tier === "pro",
        crossPlatformUtmAllowed: tier === "pro",
      },
      archivedLegacyCount: legacyNonMusic.length,
    };
  },

  async initiateOAuthFlow(params: {
    workspaceId: string;
    userId: string;
    userEmail: string;
    provider: MusicProviderId;
    requestedScopes?: string[];
    req?: Request;
  }) {
    if (params.provider === "apple_music") {
      throw new MusicProviderError({
        message: "Apple Music uses MusicKit web authorization rather than OAuth redirect flow. Use /apple_music/musickit-config.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: "apple_music",
      });
    }

    const encReadiness = getEncryptionReadiness();
    if (!encReadiness.canEncryptNew) {
      throw new MusicProviderError({
        message:
          encReadiness.issue ||
          "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY must be configured before connecting streaming accounts.",
        code: "PROVIDER_NOT_CONFIGURED",
        statusCode: 503,
        provider: params.provider,
      });
    }

    if (params.provider === "spotify") {
      const tierCheck = isSpotifyUserAllowedInCurrentTier(params.userEmail);
      if (!tierCheck.allowed) {
        db.recordConnectedMusicEvent({
          workspaceId: params.workspaceId,
          userId: params.userId,
          provider: "spotify",
          action: "oauth_blocked_personal_tier",
          status: "error",
          message: tierCheck.reason || "Spotify Personal Development Mode restriction.",
        });
        throw new MusicProviderError({
          message: tierCheck.reason || "Spotify Personal Development Mode restriction.",
          code: "ALLOWLIST_RESTRICTED",
          statusCode: 403,
          provider: "spotify",
        });
      }
      const cfg = getSpotifyConfig();
      if (!cfg.configured) {
        throw new MusicProviderError({
          message: "Spotify OAuth is not configured on this server (missing SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET).",
          code: "PROVIDER_NOT_CONFIGURED",
          statusCode: 503,
          provider: "spotify",
        });
      }
    }

    if (params.provider === "youtube_music") {
      const readiness = getYouTubeMusicReadiness(params.req);
      if (!readiness.configured) {
        throw new MusicProviderError({
          message: "YouTube OAuth is not configured on this server (missing YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET).",
          code: "PROVIDER_NOT_CONFIGURED",
          statusCode: 503,
          provider: "youtube_music",
        });
      }
    }

    const redirectUri = buildProviderCallbackUri(params.provider, params.req);
    const defaultScopes =
      params.provider === "spotify" ? SPOTIFY_DEFAULT_SCOPES : YOUTUBE_DEFAULT_SCOPES;
    const allowedScopes =
      params.provider === "spotify"
        ? [...SPOTIFY_DEFAULT_SCOPES, ...SPOTIFY_OPTIONAL_SCOPES]
        : YOUTUBE_ALLOWED_SCOPES;
    const allowedScopeSet = new Set(allowedScopes);
    const scopes =
      Array.isArray(params.requestedScopes) && params.requestedScopes.length > 0
        ? params.requestedScopes.filter((s) => allowedScopeSet.has(s))
        : defaultScopes;
    const effectiveScopes = scopes.length > 0 ? scopes : defaultScopes;

    const pending = await createPendingOAuthState({
      provider: params.provider,
      workspaceId: params.workspaceId,
      userId: params.userId,
      redirectUri,
      scopes: effectiveScopes,
    });

    const authorizeUrl =
      params.provider === "spotify"
        ? buildSpotifyAuthorizeUrl({
            state: pending.state,
            codeChallenge: pending.codeChallenge,
            redirectUri,
            scopes: effectiveScopes,
          })
        : buildYouTubeAuthorizeUrl({
            state: pending.state,
            codeChallenge: pending.codeChallenge,
            redirectUri,
            scopes: effectiveScopes,
          });

    return {
      authorizeUrl,
      redirectUri,
      nonceCookieValue: pending.nonce,
      expiresAt: new Date(pending.expiresAtMs).toISOString(),
    };
  },

  async completeOAuthCallback(params: {
    provider: MusicProviderId;
    code: string;
    state: string;
    nonceCookie?: string;
  }) {
    if (params.provider === "apple_music") {
      throw new MusicProviderError({
        message: "Apple Music uses MusicKit web authorization rather than OAuth callback.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: "apple_music",
      });
    }

    const entry = await consumePendingOAuthState({
      provider: params.provider,
      state: params.state,
      nonceCookie: params.nonceCookie,
    });

    const nowIso = new Date().toISOString();
    try {
      if (params.provider === "spotify") {
        const tokens = await exchangeSpotifyCode({
          code: params.code,
          redirectUri: entry.redirectUri,
          codeVerifier: entry.codeVerifier,
        });
        const profile = await fetchSpotifyProfile(tokens.accessToken);
        const expiresAt = new Date(Date.now() + tokens.expiresIn * 1000).toISOString();
        const encryptedPayload = encryptTokenPayload({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          tokenType: tokens.tokenType,
          scope: tokens.scope,
          expiresAt,
        });
        const spotifyCfg = getSpotifyConfig();
        const saved = db.upsertConnectedMusicConnection(entry.workspaceId, "spotify", {
          userId: entry.userId,
          status: "connected",
          authMethod: "oauth2_pkce",
          accountDisplayName: profile.name,
          accountHandle: profile.handle,
          externalAccountId: profile.externalId,
          externalProfileUrl: profile.url,
          avatarUrl: profile.avatarUrl,
          countryOrStorefront: profile.countryOrStorefront,
          grantedScopes: tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : entry.scopes,
          tierMode: spotifyCfg.tierMode,
          encryptedPayload,
          tokenExpiresAt: expiresAt,
          hasRefreshToken: Boolean(tokens.refreshToken),
          connectedAt: nowIso,
          lastVerifiedAt: nowIso,
          lastErrorCode: undefined,
          lastErrorMessage: undefined,
        });
        db.recordConnectedMusicEvent({
          workspaceId: entry.workspaceId,
          userId: entry.userId,
          provider: "spotify",
          action: "oauth_connected",
          status: "success",
          message: `Connected Spotify account "${profile.name}" (${spotifyCfg.tierMode} tier).`,
        });
        db.emitOperationalNotification(entry.workspaceId, {
          eventType: "lifecycleUpdates",
          fingerprint: `music_connected:spotify:${entry.workspaceId}`,
          title: "Spotify Connected",
          message: `Connected Spotify (${profile.name}) in ${spotifyCfg.tierMode} mode.`,
          category: "system",
          severity: "low",
          type: "success",
          actionTab: "integrations",
          actionLabel: "Open Connected Music",
          userId: entry.userId,
        });
        return toPublicMusicConnection(saved);
      }

      if (params.provider === "youtube_music") {
        const tokens = await exchangeYouTubeCode({
          code: params.code,
          redirectUri: entry.redirectUri,
          codeVerifier: entry.codeVerifier,
        });
        const profile = await fetchYouTubeChannelProfile(tokens.accessToken);
        const expiresAt = new Date(Date.now() + tokens.expiresIn * 1000).toISOString();
        const encryptedPayload = encryptTokenPayload({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          tokenType: tokens.tokenType,
          scope: tokens.scope,
          expiresAt,
        });
        const saved = db.upsertConnectedMusicConnection(entry.workspaceId, "youtube_music", {
          userId: entry.userId,
          status: "connected",
          authMethod: "google_oauth2",
          accountDisplayName: profile.name,
          accountHandle: profile.handle,
          externalAccountId: profile.externalId,
          externalProfileUrl: profile.url,
          avatarUrl: profile.avatarUrl,
          countryOrStorefront: profile.countryOrStorefront,
          grantedScopes: tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : entry.scopes,
          encryptedPayload,
          tokenExpiresAt: expiresAt,
          hasRefreshToken: Boolean(tokens.refreshToken),
          connectedAt: nowIso,
          lastVerifiedAt: nowIso,
          lastErrorCode: undefined,
          lastErrorMessage: undefined,
        });
        db.recordConnectedMusicEvent({
          workspaceId: entry.workspaceId,
          userId: entry.userId,
          provider: "youtube_music",
          action: "oauth_connected",
          status: "success",
          message: `Connected YouTube / YouTube Music channel "${profile.name}" via official YouTube Data API v3.`,
        });
        db.emitOperationalNotification(entry.workspaceId, {
          eventType: "lifecycleUpdates",
          fingerprint: `music_connected:youtube_music:${entry.workspaceId}`,
          title: "YouTube Music Connected",
          message: `Connected YouTube channel "${profile.name}" via official YouTube Data API v3.`,
          category: "system",
          severity: "low",
          type: "success",
          actionTab: "integrations",
          actionLabel: "Open Connected Music",
          userId: entry.userId,
        });
        return toPublicMusicConnection(saved);
      }

      throw new MusicProviderError({
        message: "Unsupported OAuth callback provider.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: params.provider,
      });
    } catch (err: any) {
      const errCode = err instanceof MusicProviderError ? err.code : "UPSTREAM_ERROR";
      const errMsg = err?.message || "OAuth completion failed.";
      const existing = db.getConnectedMusicConnection(entry.workspaceId, params.provider);

      // Safe reconnect: NEVER overwrite or downgrade an already-working connection on a failed reconnect attempt.
      if (existing && existing.status === "connected" && existing.encryptedPayload) {
        db.recordConnectedMusicEvent({
          workspaceId: entry.workspaceId,
          userId: entry.userId,
          provider: params.provider,
          action: "oauth_reconnect_failed",
          status: "error",
          message: `Reconnect attempt failed (${errCode}); existing active connection was preserved. ${errMsg}`,
        });
        throw err;
      }

      db.upsertConnectedMusicConnection(entry.workspaceId, params.provider, {
        userId: entry.userId,
        status: "error",
        authMethod: params.provider === "spotify" ? "oauth2_pkce" : "google_oauth2",
        grantedScopes: existing?.grantedScopes || [],
        lastErrorCode: errCode,
        lastErrorMessage: errMsg,
      });
      db.recordConnectedMusicEvent({
        workspaceId: entry.workspaceId,
        userId: entry.userId,
        provider: params.provider,
        action: "oauth_failed",
        status: "error",
        message: errMsg,
      });
      throw err;
    }
  },

  getAppleMusicKitConfig() {
    const dev = generateAppleDeveloperToken(process.env, 3600);
    return {
      developerToken: dev.token,
      expiresAt: dev.expiresAt,
      storefront: dev.storefront,
      appName: dev.appName,
    };
  },

  async completeAppleMusicKit(params: {
    workspaceId: string;
    userId: string;
    musicUserToken: string;
    storefront?: string;
    developerTokenExpiresAt?: string;
  }) {
    const encReadiness = getEncryptionReadiness();
    if (!encReadiness.canEncryptNew) {
      throw new MusicProviderError({
        message:
          encReadiness.issue ||
          "CONNECTED_MUSIC_TOKEN_ENCRYPTION_KEY must be configured before connecting Apple Music.",
        code: "PROVIDER_NOT_CONFIGURED",
        statusCode: 503,
        provider: "apple_music",
      });
    }

    const mut = String(params.musicUserToken || "").trim();
    if (!mut || mut.length < 16 || mut.length > 2048) {
      throw new MusicProviderError({
        message: "A valid MusicKit Music User Token is required.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: "apple_music",
      });
    }

    const existing = db.getConnectedMusicConnection(params.workspaceId, "apple_music");
    let profile;
    try {
      profile = await verifyAppleMusicUserToken(mut);
    } catch (err: any) {
      if (existing && existing.status === "connected" && existing.encryptedPayload) {
        db.recordConnectedMusicEvent({
          workspaceId: params.workspaceId,
          userId: params.userId,
          provider: "apple_music",
          action: "musickit_reconnect_failed",
          status: "error",
          message: `Apple MusicKit reconnect verification failed; existing active connection was preserved.`,
        });
      }
      throw err;
    }

    // Strictly use Apple's verified storefront from /v1/me/storefront; ignore arbitrary caller overrides.
    const verifiedStorefront = normalizeVerifiedStorefront(profile.countryOrStorefront) || "us";
    const clientHintRaw = params.storefront ? String(params.storefront).trim().toLowerCase() : "";
    const ignoredOverride = Boolean(clientHintRaw && clientHintRaw !== verifiedStorefront);

    const nowIso = new Date().toISOString();
    const devExpiry =
      params.developerTokenExpiresAt && !Number.isNaN(new Date(params.developerTokenExpiresAt).getTime())
        ? new Date(params.developerTokenExpiresAt).toISOString()
        : undefined;

    const encryptedPayload = encryptTokenPayload({
      musicUserToken: mut,
    });
    const saved = db.upsertConnectedMusicConnection(params.workspaceId, "apple_music", {
      userId: params.userId,
      status: "connected",
      authMethod: "musickit_jwt",
      accountDisplayName: profile.name,
      externalAccountId: profile.externalId,
      externalProfileUrl: profile.url,
      countryOrStorefront: verifiedStorefront,
      grantedScopes: ["musickit-catalog-read", "musickit-library-playlist"],
      encryptedPayload,
      hasRefreshToken: false,
      connectedAt: nowIso,
      lastVerifiedAt: nowIso,
      lastErrorCode: undefined,
      lastErrorMessage: undefined,
      metadata: {
        ...(existing?.metadata || {}),
        ...(devExpiry ? { developerTokenExpiresAt: devExpiry } : {}),
        musicUserTokenAuthorizedAt: nowIso,
        musicUserTokenLastVerifiedAt: nowIso,
        musicUserTokenExpiryKnown: false,
        storefrontSource: "apple_verified_api",
        ...(ignoredOverride ? { clientStorefrontHintIgnored: true } : {}),
      },
    });
    db.recordConnectedMusicEvent({
      workspaceId: params.workspaceId,
      userId: params.userId,
      provider: "apple_music",
      action: "musickit_connected",
      status: "success",
      message: ignoredOverride
        ? `Connected Apple Music via MusicKit using Apple-verified ${verifiedStorefront.toUpperCase()} storefront (client override ignored).`
        : `Connected Apple Music via MusicKit (${verifiedStorefront.toUpperCase()} verified storefront).`,
    });
    db.emitOperationalNotification(params.workspaceId, {
      eventType: "lifecycleUpdates",
      fingerprint: `music_connected:apple_music:${params.workspaceId}`,
      title: "Apple Music Connected",
      message: `Authorized Apple Music via MusicKit (${verifiedStorefront.toUpperCase()} verified storefront).`,
      category: "system",
      severity: "low",
      type: "success",
      actionTab: "integrations",
      actionLabel: "Open Connected Music",
      userId: params.userId,
    });
    return toPublicMusicConnection(saved);
  },

  async disconnectProvider(workspaceId: string, userId: string, provider: MusicProviderId) {
    const existing = db.getConnectedMusicConnection(workspaceId, provider);
    let revocationNote = "No official server-side revocation endpoint exists for this provider; revoke access in your provider account settings if desired.";
    if (provider === "youtube_music") {
      if (existing?.encryptedPayload) {
        const dec = decryptTokenPayload(existing.encryptedPayload);
        if (dec?.refreshToken || dec?.accessToken) {
          await revokeYouTubeToken(dec.refreshToken || dec.accessToken || "");
          revocationNote = "Attempted upstream Google OAuth token revocation.";
        } else {
          revocationNote = "Local credentials cleared (no readable upstream token present to revoke).";
        }
      } else {
        revocationNote = "Local connection cleared (no stored token present).";
      }
    }

    const updated = db.upsertConnectedMusicConnection(workspaceId, provider, {
      userId,
      status: "disconnected",
      authMethod:
        provider === "apple_music"
          ? "musickit_jwt"
          : provider === "youtube_music"
          ? "google_oauth2"
          : "oauth2_pkce",
      grantedScopes: [],
      encryptedPayload: undefined,
      tokenExpiresAt: undefined,
      hasRefreshToken: false,
      lastErrorCode: undefined,
      lastErrorMessage: undefined,
    });

    db.recordConnectedMusicEvent({
      workspaceId,
      userId,
      provider,
      action: "provider_disconnected",
      status: "info",
      message: `Disconnected ${provider} and cleared this workspace's stored server tokens. ${revocationNote}`,
    });

    return toPublicMusicConnection(updated);
  },

  async resolveValidTokens(
    workspaceId: string,
    provider: MusicProviderId
  ): Promise<{ connection: ConnectedMusicConnectionRecord; tokens: DecryptedTokenPayload }> {
    const conn = db.getConnectedMusicConnection(workspaceId, provider);
    if (!conn || conn.status === "disconnected" || conn.status === "revoked") {
      throw new MusicProviderError({
        message: `${provider} is not connected for this workspace.`,
        code: "AUTH_EXPIRED",
        statusCode: 401,
        provider,
      });
    }

    const decResult = decryptTokenPayloadWithMeta(conn.encryptedPayload);
    if (!decResult) {
      db.upsertConnectedMusicConnection(workspaceId, provider, {
        userId: conn.userId,
        status: "expired",
        authMethod: conn.authMethod,
        grantedScopes: conn.grantedScopes,
        lastErrorCode: "AUTH_EXPIRED",
        lastErrorMessage: "Stored provider token could not be unlocked; please reconnect.",
      });
      throw new MusicProviderError({
        message: `${provider} token is missing or unreadable. Please reconnect.`,
        code: "AUTH_EXPIRED",
        statusCode: 401,
        provider,
      });
    }

    const tokens = decResult.payload;

    // Transparently upgrade legacy enc:v1:gcm / fallback-key payloads when dedicated key is ready
    if (decResult.needsReencrypt && getEncryptionReadiness().canEncryptNew) {
      try {
        const reencrypted = encryptTokenPayload(tokens);
        db.upsertConnectedMusicConnection(workspaceId, provider, {
          userId: conn.userId,
          status: conn.status,
          authMethod: conn.authMethod,
          grantedScopes: conn.grantedScopes,
          encryptedPayload: reencrypted,
        });
      } catch {
        // Non-fatal: keep existing readable payload intact
      }
    }

    // Auto-refresh OAuth2 access tokens if expiring within 60s
    if (
      (provider === "spotify" || provider === "youtube_music") &&
      tokens.refreshToken &&
      tokens.expiresAt
    ) {
      const expMs = new Date(tokens.expiresAt).getTime();
      if (!Number.isNaN(expMs) && expMs <= Date.now() + 60_000) {
        try {
          const refreshed =
            provider === "spotify"
              ? await refreshSpotifyToken(tokens.refreshToken)
              : await refreshYouTubeToken(tokens.refreshToken);
          const nextExpires = new Date(Date.now() + refreshed.expiresIn * 1000).toISOString();
          const nextPayload: DecryptedTokenPayload = {
            ...tokens,
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken || tokens.refreshToken,
            expiresAt: nextExpires,
          };
          const latestBeforeWrite = db.getConnectedMusicConnection(workspaceId, provider);
          if (latestBeforeWrite && latestBeforeWrite.updatedAt !== conn.updatedAt) {
            return { connection: latestBeforeWrite, tokens: nextPayload };
          }
          db.upsertConnectedMusicConnection(workspaceId, provider, {
            userId: conn.userId,
            status: "connected",
            authMethod: conn.authMethod,
            grantedScopes: conn.grantedScopes,
            encryptedPayload: encryptTokenPayload(nextPayload),
            tokenExpiresAt: nextExpires,
            hasRefreshToken: Boolean(nextPayload.refreshToken),
            lastVerifiedAt: new Date().toISOString(),
            lastErrorCode: undefined,
            lastErrorMessage: undefined,
          });
          return { connection: conn, tokens: nextPayload };
        } catch (err: any) {
          const latestOnFail = db.getConnectedMusicConnection(workspaceId, provider);
          if (!latestOnFail || latestOnFail.updatedAt === conn.updatedAt) {
            db.upsertConnectedMusicConnection(workspaceId, provider, {
              userId: conn.userId,
              status: "expired",
              authMethod: conn.authMethod,
              grantedScopes: conn.grantedScopes,
              lastErrorCode: "AUTH_EXPIRED",
              lastErrorMessage: err?.message || "Refresh token expired.",
            });
          }
          throw err;
        }
      }
    }

    return { connection: conn, tokens };
  },

  async runWithTokenRecovery<T>(
    workspaceId: string,
    provider: MusicProviderId,
    operation: (ctx: {
      connection: ConnectedMusicConnectionRecord;
      tokens: DecryptedTokenPayload;
    }) => Promise<T>
  ): Promise<T> {
    const initial = await this.resolveValidTokens(workspaceId, provider);
    try {
      return await operation(initial);
    } catch (err: any) {
      if (!(err instanceof MusicProviderError) || err.code !== "AUTH_EXPIRED") {
        throw err;
      }

      if (
        (provider === "spotify" || provider === "youtube_music") &&
        initial.tokens.refreshToken
      ) {
        try {
          const refreshed =
            provider === "spotify"
              ? await refreshSpotifyToken(initial.tokens.refreshToken)
              : await refreshYouTubeToken(initial.tokens.refreshToken);
          const nextExpires = new Date(Date.now() + refreshed.expiresIn * 1000).toISOString();
          const nextPayload: DecryptedTokenPayload = {
            ...initial.tokens,
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken || initial.tokens.refreshToken,
            expiresAt: nextExpires,
          };
          const updatedConn = db.upsertConnectedMusicConnection(workspaceId, provider, {
            userId: initial.connection.userId,
            status: "connected",
            authMethod: initial.connection.authMethod,
            grantedScopes: initial.connection.grantedScopes,
            encryptedPayload: encryptTokenPayload(nextPayload),
            tokenExpiresAt: nextExpires,
            hasRefreshToken: Boolean(nextPayload.refreshToken),
            lastVerifiedAt: new Date().toISOString(),
            lastErrorCode: undefined,
            lastErrorMessage: undefined,
          });
          return await operation({ connection: updatedConn, tokens: nextPayload });
        } catch (refreshErr: any) {
          const msg = String(refreshErr?.message || err?.message || "Authorization expired or revoked.");
          const isRevoked = /revok|invalid_grant/i.test(msg);
          const latestOnFail = db.getConnectedMusicConnection(workspaceId, provider);
          // Do not clobber a newer successful reconnect that completed while this refresh was in flight
          if (latestOnFail && latestOnFail.updatedAt !== initial.connection.updatedAt) {
            throw refreshErr;
          }
          db.upsertConnectedMusicConnection(workspaceId, provider, {
            userId: initial.connection.userId,
            status: isRevoked ? "revoked" : "expired",
            authMethod: initial.connection.authMethod,
            grantedScopes: [],
            encryptedPayload: undefined,
            tokenExpiresAt: undefined,
            hasRefreshToken: false,
            lastErrorCode: "AUTH_EXPIRED",
            lastErrorMessage: msg,
          });
          db.recordConnectedMusicEvent({
            workspaceId,
            userId: initial.connection.userId,
            provider,
            action: isRevoked ? "oauth_revoked" : "oauth_expired",
            status: "error",
            message: msg,
          });
          db.emitOperationalNotification(workspaceId, {
            eventType: "lifecycleUpdates",
            fingerprint: `music_expired:${provider}:${workspaceId}`,
            title: `${provider} Connection Needs Re-Authorization`,
            message: msg,
            category: "system",
            severity: "medium",
            type: "warning",
            actionTab: "integrations",
            actionLabel: "Reconnect",
            userId: initial.connection.userId,
          });
          throw refreshErr;
        }
      }

      const msg = String(err?.message || "Authorization expired or was revoked. Reconnect required.");
      db.upsertConnectedMusicConnection(workspaceId, provider, {
        userId: initial.connection.userId,
        status: "expired",
        authMethod: initial.connection.authMethod,
        grantedScopes: [],
        encryptedPayload: undefined,
        tokenExpiresAt: undefined,
        hasRefreshToken: false,
        lastErrorCode: "AUTH_EXPIRED",
        lastErrorMessage: msg,
      });
      db.recordConnectedMusicEvent({
        workspaceId,
        userId: initial.connection.userId,
        provider,
        action: "auth_expired",
        status: "error",
        message: msg,
      });
      throw err;
    }
  },

  async verifyConnection(workspaceId: string, provider: MusicProviderId) {
    return this.runWithTokenRecovery(workspaceId, provider, async ({ connection, tokens }) => {
      const nowIso = new Date().toISOString();

      if (provider === "spotify") {
        const profile = await fetchSpotifyProfile(tokens.accessToken || "");
        const updated = db.upsertConnectedMusicConnection(workspaceId, "spotify", {
          userId: connection.userId,
          status: "connected",
          authMethod: "oauth2_pkce",
          accountDisplayName: profile.name,
          accountHandle: profile.handle,
          externalAccountId: profile.externalId,
          externalProfileUrl: profile.url,
          avatarUrl: profile.avatarUrl,
          countryOrStorefront: profile.countryOrStorefront,
          grantedScopes: connection.grantedScopes,
          lastVerifiedAt: nowIso,
          lastErrorCode: undefined,
          lastErrorMessage: undefined,
        });
        return toPublicMusicConnection(updated);
      }

      if (provider === "apple_music") {
        const profile = await verifyAppleMusicUserToken(tokens.musicUserToken || "");
        const verifiedSf = normalizeVerifiedStorefront(profile.countryOrStorefront) || connection.countryOrStorefront || "us";
        const updated = db.upsertConnectedMusicConnection(workspaceId, "apple_music", {
          userId: connection.userId,
          status: "connected",
          authMethod: "musickit_jwt",
          accountDisplayName: profile.name,
          countryOrStorefront: verifiedSf,
          grantedScopes: connection.grantedScopes,
          lastVerifiedAt: nowIso,
          lastErrorCode: undefined,
          lastErrorMessage: undefined,
          metadata: {
            ...(connection.metadata || {}),
            musicUserTokenLastVerifiedAt: nowIso,
            musicUserTokenExpiryKnown: false,
            storefrontSource: "apple_verified_api",
          },
        });
        return toPublicMusicConnection(updated);
      }

      const profile = await fetchYouTubeChannelProfile(tokens.accessToken || "");
      const updated = db.upsertConnectedMusicConnection(workspaceId, "youtube_music", {
        userId: connection.userId,
        status: "connected",
        authMethod: "google_oauth2",
        accountDisplayName: profile.name,
        accountHandle: profile.handle,
        externalAccountId: profile.externalId,
        externalProfileUrl: profile.url,
        avatarUrl: profile.avatarUrl,
        countryOrStorefront: profile.countryOrStorefront,
        grantedScopes: connection.grantedScopes,
        lastVerifiedAt: nowIso,
        lastErrorCode: undefined,
        lastErrorMessage: undefined,
      });
      return toPublicMusicConnection(updated);
    });
  },

  async searchCatalog(params: {
    workspaceId: string;
    provider: MusicProviderId;
    query: string;
    kind?: "track" | "album" | "artist";
  }): Promise<NormalizedCatalogItem[]> {
    const cleanQuery = String(params.query || "").trim();
    if (!cleanQuery) {
      throw new MusicProviderError({
        message: "Search query is required.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: params.provider,
      });
    }

    if (params.provider === "apple_music") {
      // Apple Music catalog search can use server Developer Token directly; if workspace connected, prefer user storefront
      const conn = db.getConnectedMusicConnection(params.workspaceId, "apple_music");
      const cfg = getAppleMusicConfig();
      if (!cfg.configured) {
        throw new MusicProviderError({
          message: "Apple Music developer credentials are not configured on this server.",
          code: "PROVIDER_NOT_CONFIGURED",
          statusCode: 503,
          provider: "apple_music",
        });
      }
      return await searchAppleMusicCatalog({
        query: cleanQuery,
        kind: params.kind || "track",
        storefront: conn?.countryOrStorefront || cfg.storefront,
      });
    }

    return this.runWithTokenRecovery(params.workspaceId, params.provider, async ({ tokens }) => {
      if (params.provider === "spotify") {
        return await searchSpotifyCatalog(tokens.accessToken || "", cleanQuery, params.kind || "track");
      }
      return await searchYouTubeMusicCatalog(
        tokens.accessToken || "",
        cleanQuery,
        params.kind || "track",
        { workspaceId: params.workspaceId }
      );
    });
  },

  async createPlaylist(params: {
    workspaceId: string;
    userId: string;
    provider: MusicProviderId;
    title: string;
    description?: string;
    isPublic?: boolean;
    privacyStatus?: PlaylistPrivacyStatus;
    itemIds?: string[];
  }): Promise<NormalizedPlaylistResult> {
    const cleanTitle = String(params.title || "").trim();
    if (!cleanTitle) {
      throw new MusicProviderError({
        message: "Playlist title is required.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: params.provider,
      });
    }

    // Free vs Pro entitlement check
    const ent = db.getWorkspaceEntitlements(params.workspaceId, false);
    const isPro = Boolean(ent?.hasPaidEntitlement);
    if (!isPro) {
      const used = getWorkspacePlaylistPushCountThisMonth(params.workspaceId);
      if (used >= FREE_MONTHLY_PLAYLIST_PUSH_LIMIT) {
        throw new MusicProviderError({
          message: `Starter plan allows up to ${FREE_MONTHLY_PLAYLIST_PUSH_LIMIT} Connected Music playlist creations per month (${used} used). Upgrade to Artist Pro for unlimited playlist campaigns.`,
          code: "ENTITLEMENT_LIMIT",
          statusCode: 403,
          provider: params.provider,
        });
      }
    }

    const result = await this.runWithTokenRecovery(params.workspaceId, params.provider, async ({ connection, tokens }) => {
      if (params.provider === "spotify") {
        return await createSpotifyPlaylist(tokens.accessToken || "", connection.externalAccountId, {
          name: cleanTitle,
          description: params.description,
          isPublic: params.privacyStatus ? params.privacyStatus === "public" : params.isPublic !== false,
          trackUris: params.itemIds,
        });
      }
      if (params.provider === "apple_music") {
        return await createAppleMusicPlaylist({
          musicUserToken: tokens.musicUserToken || "",
          name: cleanTitle,
          description: params.description,
          trackIds: params.itemIds,
        });
      }
      if (!hasYouTubePlaylistWriteScope(connection.grantedScopes)) {
        throw new MusicProviderError({
          message:
            "This YouTube connection is read-only. Reconnect with playlist write permission (youtube.force-ssl) to create playlists.",
          code: "INSUFFICIENT_SCOPE",
          statusCode: 403,
          provider: "youtube_music",
        });
      }
      return await createYouTubePlaylist(tokens.accessToken || "", {
        title: cleanTitle,
        description: params.description,
        isPublic: params.isPublic !== false,
        privacyStatus: params.privacyStatus,
        videoIds: params.itemIds,
      });
    });

    db.recordConnectedMusicEvent({
      workspaceId: params.workspaceId,
      userId: params.userId,
      provider: params.provider,
      action: "playlist_created",
      status: "success",
      message: `Created ${params.provider} playlist "${result.title}" (${result.privacyStatus || (result.isPublic ? "public" : "private")}, ${result.addedCount} items added).`,
      details: { playlistId: result.playlistId, url: result.url },
    });

    return result;
  },

  attachReleaseDestination(params: {
    workspaceId: string;
    userId: string;
    releaseId: string;
    platform: "spotify" | "appleMusic" | "youtubeMusic";
    url: string;
    source?: "artist_supplied" | "provider_verified";
    externalId?: string;
    titleMatched?: string;
  }) {
    const release = db.getReleases(params.workspaceId).find((r) => r.id === params.releaseId);
    if (!release) {
      throw new MusicProviderError({
        message: "Release not found in this workspace.",
        code: "VALIDATION_ERROR",
        statusCode: 404,
      });
    }

    const rawUrl = String(params.url || "").trim();
    const nextSmartLinks = { ...(release.smartLinks || {}) };
    const nextMeta = { ...(release.destinationMetadata || {}) };

    if (!rawUrl) {
      delete nextSmartLinks[params.platform];
      delete nextMeta[params.platform];
      const updated = db.updateRelease(release.id, params.workspaceId, {
        smartLinks: nextSmartLinks,
        destinationMetadata: nextMeta,
      });
      return updated;
    }

    const check = validateAssetUrlField(rawUrl, `smartLinks.${params.platform}`);
    if (!check.ok || !check.value) {
      throw new MusicProviderError({
        message: check.error || "Invalid destination URL.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
      });
    }

    let parsedHost = "";
    try {
      parsedHost = new URL(check.value).hostname.toLowerCase();
    } catch {
      throw new MusicProviderError({
        message: "Destination URL must be a valid https:// URL.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
      });
    }

    const hostMatches = (domain: string) => parsedHost === domain || parsedHost.endsWith(`.${domain}`);

    if (params.platform === "spotify" && !hostMatches("spotify.com")) {
      throw new MusicProviderError({
        message: "Spotify destination link must point to open.spotify.com.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: "spotify",
      });
    }
    if (
      params.platform === "appleMusic" &&
      !hostMatches("music.apple.com") &&
      !hostMatches("itunes.apple.com")
    ) {
      throw new MusicProviderError({
        message: "Apple Music destination link must point to music.apple.com.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: "apple_music",
      });
    }
    if (
      params.platform === "youtubeMusic" &&
      !hostMatches("music.youtube.com") &&
      !hostMatches("youtube.com") &&
      !hostMatches("youtu.be")
    ) {
      throw new MusicProviderError({
        message: "YouTube Music destination link must point to music.youtube.com, youtube.com, or youtu.be.",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        provider: "youtube_music",
      });
    }

    const source = params.source === "provider_verified" ? "provider_verified" : "artist_supplied";
    nextSmartLinks[params.platform] = check.value;
    nextMeta[params.platform] = {
      url: check.value,
      source,
      verificationStatus: source === "provider_verified" ? "verified" : "unverified",
      ...(params.externalId ? { externalId: String(params.externalId).slice(0, 120) } : {}),
      ...(params.titleMatched ? { titleMatched: String(params.titleMatched).slice(0, 140) } : {}),
      lastCheckedAt: new Date().toISOString(),
    };

    const updated = db.updateRelease(release.id, params.workspaceId, {
      smartLinks: nextSmartLinks,
      destinationMetadata: nextMeta,
    });

    db.recordConnectedMusicEvent({
      workspaceId: params.workspaceId,
      userId: params.userId,
      provider:
        params.platform === "appleMusic"
          ? "apple_music"
          : params.platform === "youtubeMusic"
          ? "youtube_music"
          : "spotify",
      action: "release_destination_attached",
      status: "success",
      message: `Attached ${source === "provider_verified" ? "verified" : "artist-supplied"} ${params.platform} destination to "${release.title}".`,
      details: { releaseId: release.id },
    });

    return updated;
  },

  /**
   * Generates grounded promotional campaign draft items for a Release inside KeedoHub Content Engine.
   * Uses strictly KeedoHub release metadata + verified destination links — NEVER passes streaming API data into AI models.
   */
  generateReleaseCampaignDraftPack(params: {
    workspaceId: string;
    userId: string;
    releaseId: string;
  }) {
    const release = db.getReleases(params.workspaceId).find((r) => r.id === params.releaseId);
    if (!release) {
      throw new MusicProviderError({
        message: "Release not found.",
        code: "VALIDATION_ERROR",
        statusCode: 404,
      });
    }

    const ent = db.getWorkspaceEntitlements(params.workspaceId, false);
    const isPro = Boolean(ent?.hasPaidEntitlement);

    const existingForRelease = db
      .getContentItems(params.workspaceId)
      .filter(
        (c) =>
          c.releaseId === release.id &&
          (c.aiMetadata?.suggestedReason === "connected_music_pack" ||
            (c.notes || "").includes("[connected_music_pack]"))
      );

    if (!isPro && existingForRelease.length >= 3) {
      throw new MusicProviderError({
        message: "Starter plan includes 1 promotional draft pack (3 drafts) per release. Upgrade to Artist Pro for unlimited multi-wave campaign packs.",
        code: "ENTITLEMENT_LIMIT",
        statusCode: 403,
      });
    }

    const sl = release.smartLinks || {};
    const destLabels = [
      sl.spotify ? `Spotify: ${sl.spotify}` : null,
      sl.appleMusic ? `Apple Music: ${sl.appleMusic}` : null,
      sl.youtubeMusic ? `YouTube Music: ${sl.youtubeMusic}` : null,
    ].filter(Boolean);

    const hubNote = release.publicEnabled && release.publicSlug
      ? `/r/${release.publicSlug}`
      : "your KeedoHub Release Link Hub";

    const releaseDate = release.releaseDate || new Date().toISOString().slice(0, 10);
    const itemsToCreate = [
      {
        title: `${release.title} — Three-Platform Release Announcement`,
        platform: "instagram" as const,
        contentType: "Carousel / Story Card",
        concept: `Announce "${release.title}" with verified links to Spotify, Apple Music, and YouTube Music.`,
        hook: `"${release.title}" is out now everywhere — pick your listening home.`,
        captionHook: `"${release.title}" is out now — stream via Spotify, Apple Music, or YouTube Music.`,
        caption: [
          `${release.artistName} — "${release.title}" (${release.genre || "New Music"})`,
          destLabels.length > 0 ? destLabels.join(" | ") : `Listen via ${hubNote}`,
          "#NewMusic #IndependentArtist",
        ].join("\n"),
      },
      {
        title: `${release.title} — Short-Form Sound Hook Clip`,
        platform: "tiktok" as const,
        contentType: "Vertical Video (15-30s)",
        concept: `Showcase the 15-second chorus hook for "${release.title}" directing listeners to their preferred streaming destination.`,
        hook: `The chorus behind "${release.title}" — stream on Spotify, Apple Music & YouTube Music.`,
        captionHook: `Hear the chorus behind "${release.title}" — full track on your favorite platform.`,
        caption: `Full track "${release.title}" via ${hubNote}.`,
      },
      {
        title: `${release.title} — YouTube Music & Fan Alert Push`,
        platform: "youtube" as const,
        contentType: "Shorts / Community Note",
        concept: `Direct fans to watch/stream "${release.title}" on YouTube Music alongside Spotify and Apple Music.`,
        hook: `Official audio & visuals for "${release.title}" — add to your library.`,
        captionHook: `Stream or save "${release.title}" on YouTube Music, Spotify, or Apple Music.`,
        caption: [
          sl.youtubeMusic ? `YouTube Music: ${sl.youtubeMusic}` : `Release Hub: ${hubNote}`,
          sl.spotify ? `Spotify: ${sl.spotify}` : "",
          sl.appleMusic ? `Apple Music: ${sl.appleMusic}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];

    const created = db.createContentItemsBatch(
      params.workspaceId,
      itemsToCreate.map((item) => ({
        title: item.title,
        platform: item.platform,
        contentType: item.contentType,
        platformFormat: item.contentType,
        concept: item.concept,
        releaseId: release.id,
        releaseTitle: release.title,
        hook: item.hook,
        captionHook: item.captionHook,
        caption: item.caption,
        priority: "HIGH" as const,
        scheduledDate: releaseDate,
        status: "draft" as const,
        notes: "[connected_music_pack] Manual publish draft built strictly from KeedoHub release metadata.",
        aiMetadata: {
          generatedByBrain: false,
          stage: "launch" as const,
          suggestedReason: "connected_music_pack",
        },
      }))
    );

    db.recordConnectedMusicEvent({
      workspaceId: params.workspaceId,
      userId: params.userId,
      provider: "system",
      action: "campaign_draft_pack_generated",
      status: "success",
      message: `Generated ${created.length} promotional content drafts (draft mode) for "${release.title}".`,
      details: { releaseId: release.id },
    });

    return created;
  },

  getAdminDiagnostics(req?: Request) {
    const providers = getAllProviderReadiness(req);
    const allConnections = db.getAllConnectedMusicConnections();
    const recentEvents = db.getConnectedMusicEvents(undefined, 60);
    const originInfo = resolveCanonicalMusicOrigin(req);
    const encryption = getEncryptionReadiness();
    const oauthStateStore = getOAuthStateStoreReadiness();

    const providerStats = providers.map((p) => {
      const conns = allConnections.filter((c) => c.provider === p.provider);
      const connectedCount = conns.filter((c) => c.status === "connected").length;
      const errorCount = conns.filter(
        (c) => c.status === "error" || c.status === "expired" || c.status === "revoked"
      ).length;
      return {
        ...p,
        connectedWorkspacesCount: connectedCount,
        errorOrExpiredCount: errorCount,
      };
    });

    const sanitizedEvents = recentEvents.map(({ userId: _u, details: _d, ...rest }) => rest);

    return {
      generatedAt: new Date().toISOString(),
      appOrigin: originInfo.origin || "(unconfigured/conflict)",
      appOriginSource: originInfo.source,
      appOriginValid: originInfo.valid,
      appOriginConflict: originInfo.conflict,
      ...(originInfo.issue ? { appOriginIssue: originInfo.issue } : {}),
      encryptionKeyConfigured: isMusicTokenEncryptionKeyConfigured(),
      encryption,
      oauthStateStore,
      csp: {
        appleMusicKitScriptAllowed: true,
        appleMusicKitFrameAllowed: true,
        scriptOrigins: ["https://js-cdn.music.apple.com"],
        frameOrigins: ["https://authorize.music.apple.com", "https://idmsa.apple.com"],
      },
      providers: providerStats,
      recentEvents: sanitizedEvents,
    };
  },
};
