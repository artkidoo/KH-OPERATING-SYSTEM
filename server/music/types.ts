export type MusicProviderId = "spotify" | "apple_music" | "youtube_music";

export type MusicErrorCode =
  | "PROVIDER_NOT_CONFIGURED"
  | "OAUTH_STATE_STORE_UNAVAILABLE"
  | "AUTH_EXPIRED"
  | "INSUFFICIENT_SCOPE"
  | "RATE_LIMITED"
  | "QUOTA_EXCEEDED"
  | "ALLOWLIST_RESTRICTED"
  | "CSRF_INVALID"
  | "VALIDATION_ERROR"
  | "ENTITLEMENT_LIMIT"
  | "UPSTREAM_ERROR";

export class MusicProviderError extends Error {
  public readonly statusCode: number;
  public readonly code: MusicErrorCode;
  public readonly provider: MusicProviderId | "system";
  public readonly retryAfterSeconds?: number;

  constructor(params: {
    message: string;
    code: MusicErrorCode;
    statusCode?: number;
    provider?: MusicProviderId | "system";
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.name = "MusicProviderError";
    this.code = params.code;
    this.statusCode = params.statusCode ?? 400;
    this.provider = params.provider ?? "system";
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

export interface DecryptedTokenPayload {
  accessToken?: string;
  refreshToken?: string;
  musicUserToken?: string;
  tokenType?: string;
  scope?: string;
  expiresAt?: string;
}

export interface NormalizedArtistProfile {
  provider: MusicProviderId;
  externalId: string;
  name: string;
  handle?: string;
  url?: string;
  avatarUrl?: string;
  countryOrStorefront?: string;
  followersCount?: number;
}

export interface NormalizedCatalogItem {
  provider: MusicProviderId;
  kind: "album" | "single" | "track" | "artist" | "video" | "playlist";
  externalId: string;
  uri?: string;
  title: string;
  artistName: string;
  url: string;
  secondaryUrl?: string;
  releaseDate?: string;
  coverUrl?: string;
  isrc?: string;
  upc?: string;
  trackCount?: number;
  genres?: string[];
  artistId?: string;
  albumType?: string;
}

export type PlaylistPrivacyStatus = "public" | "unlisted" | "private";

export interface NormalizedPlaylistDiscoveryItem {
  provider: MusicProviderId;
  externalPlaylistId: string;
  title: string;
  curatorName: string;
  description?: string;
  url: string;
  coverUrl?: string;
  trackCount?: number;
  provenance: "provider_discovered";
}

export interface NormalizedPlaylistResult {
  provider: MusicProviderId;
  playlistId: string;
  title: string;
  description?: string;
  url?: string;
  isPublic: boolean;
  privacyStatus?: PlaylistPrivacyStatus;
  addedCount: number;
}

export interface ProviderEnvironmentReadiness {
  provider: MusicProviderId;
  displayName: string;
  configured: boolean;
  authMethod: "oauth2_pkce" | "musickit_jwt" | "google_oauth2";
  tierMode?: "personal" | "business";
  publicProductionAllowed: boolean;
  missingEnvVars: string[];
  redirectUri?: string;
  credentialSource?: "spotify_env" | "apple_music_env" | "youtube_env" | "google_fallback" | "mixed" | "unset";
  deprecatedFallbackActive?: boolean;
  approvalStatus?: string;
  featureSupport?: {
    catalogueSearch: boolean;
    profileOrChannelRead: boolean;
    playlistWrite: boolean;
    playback: boolean;
  };
  capabilities: string[];
  limitations: string[];
  honestDisclosure: string;
  quotaStatus: "normal" | "limited" | "warning";
}
