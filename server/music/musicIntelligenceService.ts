import {
  db,
  type ArtistDNARecord,
  type MusicIdentityStatus,
  type MusicIntelligenceConfigRecord,
  type MusicIntelligenceIdentityRecord,
  type ReleaseRecord,
} from "../db";
import { validateReleaseDateInput } from "../domain/artistReleaseOS";
import { validateAssetUrlField } from "../security/guards";
import {
  checkAppleMusicTrackInPlaylist,
  getAppleMusicConfig,
  lookupAppleMusicByIsrcOrUpc,
  lookupAppleMusicByUrl,
  resolveAppleMusicUrl,
  searchAppleMusicCatalog,
} from "./appleMusicProvider";
import { musicConnectionManager } from "./musicConnectionManager";
import {
  getSpotifyConfig,
  lookupSpotifyResourceByUrl,
  resolveSpotifyUrlOrUri,
  searchSpotifyPublicCatalog,
  checkSpotifyTrackInPlaylist,
} from "./spotifyProvider";
import {
  MusicProviderError,
  type MusicProviderId,
  type NormalizedCatalogItem,
  type NormalizedPlaylistDiscoveryItem,
} from "./types";
import {
  checkYouTubeVideoInPlaylist,
  getYouTubeConfig,
  getYouTubePublicApiKey,
  lookupYouTubeResourceByUrl,
  resolveYouTubeUrl,
  searchYouTubePublicCatalog,
} from "./youtubeMusicProvider";

export type ReleaseDestinationPlatform = "spotify" | "appleMusic" | "youtubeMusic";
export type ReleaseDestinationIntelligenceStatus =
  | "supplied"
  | "resolved"
  | "verified"
  | "unavailable"
  | "mismatch"
  | "needs_review";
export type ReleaseLinkRole =
  | "distributor"
  | "streaming_destination"
  | "release_discovery"
  | "campaign_listening_link";

const PROVIDER_TO_PLATFORM: Record<MusicProviderId, ReleaseDestinationPlatform> = {
  spotify: "spotify",
  apple_music: "appleMusic",
  youtube_music: "youtubeMusic",
};

const PLATFORM_TO_PROVIDER: Record<ReleaseDestinationPlatform, MusicProviderId> = {
  spotify: "spotify",
  appleMusic: "apple_music",
  youtubeMusic: "youtube_music",
};

const DISTRIBUTOR_OR_AGGREGATOR_HOSTS = [
  "distrokid.com",
  "distrokid.app",
  "hyperfollow.com",
  "tunecore.com",
  "unitedmasters.com",
  "cdbaby.com",
  "cdbaby.link",
  "amuse.io",
  "ditto.fm",
  "ffm.to",
  "fanlink.to",
  "lnk.to",
  "linkco.re",
  "songwhip.com",
  "odesli.co",
  "song.link",
  "push.fm",
  "toneden.io",
  "smarturl.it",
  "submithub.com",
  "found.ee",
];

const PLAYLIST_DISCOVERY_DISCLAIMER =
  "Public platform playlists discovered via official provider APIs. Track checks reflect currently readable public playlist items only and never guarantee editorial pitch acceptance, playlist placement, or stream counts.";

const SPOTIFY_COMPLIANCE_NOTE =
  "Confirmed streaming URLs and KeedoHub artist/release facts are synced for press & campaign workflows. Spotify API catalog payloads are excluded from generative AI model training or prompt inputs.";

const MAX_CACHE_ENTRIES = 300;
const STALE_FALLBACK_MAX_MS = 24 * 60 * 60 * 1000;

interface CacheEntry<T = any> {
  value: T;
  expiresAtMs: number;
  staleUntilMs: number;
}

const intelCache = new Map<string, CacheEntry>();
const cacheMetrics = {
  hits: 0,
  misses: 0,
  staleFallbacks: 0,
};

export function clearMusicIntelligenceCacheForTest(): void {
  intelCache.clear();
  cacheMetrics.hits = 0;
  cacheMetrics.misses = 0;
  cacheMetrics.staleFallbacks = 0;
}

function getCacheTtlMs(): number {
  const cfg = db.getMusicIntelligenceConfig();
  return Math.max(1, cfg.cacheTtlMinutes || 60) * 60 * 1000;
}

async function withIntelCache<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  options?: { forceRefresh?: boolean }
): Promise<{ value: T; fromCache: boolean; staleFallbackUsed: boolean }> {
  const now = Date.now();
  const existing = intelCache.get(cacheKey);
  if (!options?.forceRefresh && existing && existing.expiresAtMs > now) {
    cacheMetrics.hits += 1;
    return { value: existing.value as T, fromCache: true, staleFallbackUsed: false };
  }

  cacheMetrics.misses += 1;
  try {
    const value = await fetcher();
    if (intelCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = intelCache.keys().next().value;
      if (oldestKey) intelCache.delete(oldestKey);
    }
    const ttlMs = getCacheTtlMs();
    intelCache.set(cacheKey, {
      value,
      expiresAtMs: now + ttlMs,
      staleUntilMs: now + STALE_FALLBACK_MAX_MS,
    });
    return { value, fromCache: false, staleFallbackUsed: false };
  } catch (err: any) {
    const status = err instanceof MusicProviderError ? err.statusCode : 0;
    const isTransient =
      status === 429 ||
      status >= 500 ||
      (err instanceof MusicProviderError &&
        (err.code === "RATE_LIMITED" || err.code === "QUOTA_EXCEEDED" || err.code === "UPSTREAM_ERROR"));
    if (isTransient && existing && existing.staleUntilMs > now) {
      cacheMetrics.staleFallbacks += 1;
      return { value: existing.value as T, fromCache: true, staleFallbackUsed: true };
    }
    throw err;
  }
}

function sanitizeText(raw: unknown, maxLen = 240): string {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function normalizeForMatch(raw: unknown): string {
  return String(raw || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\((?:feat\.?|ft\.?|official[^)]*|audio|lyric[^)]*|video)\)/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function computeTitleOrNameSimilarity(aRaw: string, bRaw: string): number {
  const a = normalizeForMatch(aRaw);
  const b = normalizeForMatch(bRaw);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    const minLen = Math.min(a.length, b.length);
    const maxLen = Math.max(a.length, b.length);
    return Math.max(0.76, minLen / Math.max(1, maxLen));
  }
  const tokensA = new Set(a.split(" ").filter((t) => t.length > 1));
  const tokensB = new Set(b.split(" ").filter((t) => t.length > 1));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1;
  }
  if (overlap === 0) return 0;
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

function isHostMatch(hostname: string, domain: string): boolean {
  const h = hostname.toLowerCase();
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

export function classifyLinkRole(rawUrl: string): ReleaseLinkRole {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (DISTRIBUTOR_OR_AGGREGATOR_HOSTS.some((d) => isHostMatch(host, d))) {
      return "distributor";
    }
    if (
      isHostMatch(host, "spotify.com") ||
      isHostMatch(host, "music.apple.com") ||
      isHostMatch(host, "itunes.apple.com") ||
      isHostMatch(host, "youtube.com") ||
      isHostMatch(host, "youtu.be")
    ) {
      return "streaming_destination";
    }
    return "campaign_listening_link";
  } catch {
    return "campaign_listening_link";
  }
}

export function validateProviderHttpsUrl(
  rawUrl: string,
  expectedProvider?: MusicProviderId
): { ok: true; url: string; hostname: string; error?: string } | { ok: false; url?: string; hostname?: string; error: string } {
  const basic = validateAssetUrlField(rawUrl, "url");
  if (!basic.ok || !basic.value) {
    return { ok: false, error: basic.error || "A valid https:// URL is required." };
  }
  let parsed: URL;
  try {
    parsed = new URL(basic.value);
  } catch {
    return { ok: false, error: "URL is malformed." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only https:// streaming URLs are supported." };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(host) ||
    host === "::1"
  ) {
    return { ok: false, error: "Internal or private network hosts are not allowed." };
  }

  const isSpotifyHost = isHostMatch(host, "open.spotify.com") || isHostMatch(host, "spotify.com");
  const isAppleHost = isHostMatch(host, "music.apple.com") || isHostMatch(host, "itunes.apple.com");
  const isYouTubeHost =
    isHostMatch(host, "music.youtube.com") ||
    isHostMatch(host, "youtube.com") ||
    isHostMatch(host, "youtu.be");

  if (expectedProvider === "spotify" && !isSpotifyHost) {
    return { ok: false, error: "Spotify link must use open.spotify.com." };
  }
  if (expectedProvider === "apple_music" && !isAppleHost) {
    return { ok: false, error: "Apple Music link must use music.apple.com." };
  }
  if (expectedProvider === "youtube_music" && !isYouTubeHost) {
    return { ok: false, error: "YouTube link must use music.youtube.com, youtube.com, or youtu.be." };
  }
  if (!expectedProvider && !isSpotifyHost && !isAppleHost && !isYouTubeHost) {
    return {
      ok: false,
      error: "URL must point to an official Spotify, Apple Music, or YouTube domain.",
    };
  }
  return { ok: true, url: parsed.toString(), hostname: host };
}

function getWorkspaceArtistContext(workspaceId: string) {
  const ws = db.getWorkspaceById(workspaceId);
  const dna = db.getArtistDNA(workspaceId) as (ArtistDNARecord & Record<string, any>) | undefined;
  const prefs = dna?.preferences || {};
  const releases = db.getReleases(workspaceId).filter((r) => !r.archived);

  const stageNames = Array.from(
    new Set(
      [
        prefs.stageName,
        prefs.artistName,
        dna?.artistIdentity,
        ws?.name,
        ...releases.map((r) => r.artistName),
      ]
        .map((n) => sanitizeText(n, 100))
        .filter(Boolean)
    )
  );

  const genres = Array.from(
    new Set(
      [
        dna?.primaryGenre,
        dna?.genre,
        ...(Array.isArray(dna?.secondaryGenres) ? dna!.secondaryGenres : []),
        ...releases.map((r) => r.primaryGenre || r.genre),
      ]
        .map((g) => sanitizeText(g, 60).toLowerCase())
        .filter(Boolean)
    )
  );

  const streamingLinks: Record<string, string> = {
    ...(prefs.streamingLinks || {}),
  };

  return {
    workspace: ws,
    dna,
    primaryName: stageNames[0] || ws?.name || "Artist",
    stageNames,
    genres,
    releases,
    streamingLinks,
  };
}

/**
 * Workspace-isolated fallback OAuth token lookup.
 * ONLY reads credentials owned by `workspaceId`, and ONLY used when platform keys (e.g. YOUTUBE_API_KEY)
 * are absent so no artist ever borrows another workspace's token.
 */
async function getWorkspaceScopedYouTubeFallbackToken(workspaceId: string): Promise<string | undefined> {
  if (getYouTubePublicApiKey()) {
    return undefined;
  }
  const conn = db.getConnectedMusicConnection(workspaceId, "youtube_music");
  if (!conn || conn.status !== "connected") {
    return undefined;
  }
  try {
    const resolved = await musicConnectionManager.resolveValidTokens(workspaceId, "youtube_music");
    return resolved.tokens.accessToken || undefined;
  } catch {
    return undefined;
  }
}

export function getPlatformLookupReadiness(config?: MusicIntelligenceConfigRecord) {
  const effectiveCfg = config || db.getMusicIntelligenceConfig();
  const spotifyCfg = getSpotifyConfig();
  const appleCfg = getAppleMusicConfig();
  const ytCfg = getYouTubeConfig();

  return [
    {
      provider: "spotify" as MusicProviderId,
      displayName: "Spotify",
      publicLookupReady: Boolean(effectiveCfg.providers.spotify && spotifyCfg.configured),
      authModeLabel: spotifyCfg.configured
        ? "Platform Client Credentials (No Artist Login Required)"
        : "Missing SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET",
      restrictionNote: !effectiveCfg.providers.spotify
        ? "Disabled by platform Music Intelligence settings."
        : spotifyCfg.configured
        ? `Platform catalog lookup active (${spotifyCfg.tierMode} app tier; subject to Spotify rate limits). User playlist writes still require personal OAuth.`
        : "Configure SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET on server.",
    },
    {
      provider: "apple_music" as MusicProviderId,
      displayName: "Apple Music",
      publicLookupReady: Boolean(effectiveCfg.providers.apple_music && appleCfg.configured),
      authModeLabel: appleCfg.configured
        ? `Server ES256 Developer Token (${appleCfg.storefront.toUpperCase()} Storefront)`
        : "Missing Apple Music Developer Credentials",
      restrictionNote: !effectiveCfg.providers.apple_music
        ? "Disabled by platform Music Intelligence settings."
        : appleCfg.configured
        ? "Public catalog, ISRC/UPC, release, artist, and playlist reads work centrally without user login."
        : "Configure APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID, and APPLE_MUSIC_PRIVATE_KEY.",
    },
    {
      provider: "youtube_music" as MusicProviderId,
      displayName: "YouTube & YouTube Music",
      publicLookupReady: Boolean(effectiveCfg.providers.youtube_music && ytCfg.publicLookupReady),
      authModeLabel: ytCfg.publicLookupReady
        ? "YouTube Data API v3 Server Key + oEmbed (No Artist Login Required)"
        : "Public oEmbed URL Verification (Set YOUTUBE_API_KEY for No-Login Search)",
      restrictionNote: !effectiveCfg.providers.youtube_music
        ? "Disabled by platform Music Intelligence settings."
        : ytCfg.publicLookupReady
        ? "Public channel/release/playlist search and URL verification ready without artist login (subject to 10,000 units/day quota)."
        : "Direct URL verification works via public YouTube oEmbed. Add YOUTUBE_API_KEY to unlock no-login artist/release/playlist search.",
    },
  ];
}

function getConfidenceLevel(score: number): "high" | "medium" | "low" {
  if (score >= 82) return "high";
  if (score >= 58) return "medium";
  return "low";
}

function isShortOrCommonStageName(name: string): boolean {
  const clean = normalizeForMatch(name);
  if (!clean) return true;
  const words = clean.split(" ").filter(Boolean);
  if (clean.length <= 4) return true;
  if (words.length === 1 && clean.length <= 6) return true;
  return false;
}

function extractReleaseLinksSnapshot(release: ReleaseRecord): Partial<Record<ReleaseDestinationPlatform, string>> {
  const sl = release.smartLinks || {};
  const dl = release.dspLinks || {};
  let streamingFallbackSpotify = "";
  let streamingFallbackApple = "";
  let streamingFallbackYt = "";

  for (const candidate of [release.streamingLink, release.smartLinkUrl]) {
    const raw = String(candidate || "").trim();
    if (!raw) continue;
    try {
      const host = new URL(raw).hostname.toLowerCase();
      if (!streamingFallbackSpotify && isHostMatch(host, "spotify.com")) streamingFallbackSpotify = raw;
      if (!streamingFallbackApple && (isHostMatch(host, "music.apple.com") || isHostMatch(host, "itunes.apple.com"))) {
        streamingFallbackApple = raw;
      }
      if (!streamingFallbackYt && (isHostMatch(host, "youtube.com") || isHostMatch(host, "youtu.be"))) {
        streamingFallbackYt = raw;
      }
    } catch {
      // Ignore malformed candidate here; handled during verification
    }
  }

  return {
    spotify: String(sl.spotify || dl.spotify || streamingFallbackSpotify || "").trim() || undefined,
    appleMusic: String(sl.appleMusic || dl.appleMusic || streamingFallbackApple || "").trim() || undefined,
    youtubeMusic:
      String(sl.youtubeMusic || sl.youtube || dl.youtube || streamingFallbackYt || "").trim() || undefined,
  };
}

function isProviderEnabledAndConfigured(
  provider: MusicProviderId,
  cfg: MusicIntelligenceConfigRecord,
  hasYtFallbackToken = false
): boolean {
  if (!cfg.providers[provider]) return false;
  if (provider === "spotify") return getSpotifyConfig().configured;
  if (provider === "apple_music") return getAppleMusicConfig().configured;
  return Boolean(getYouTubeConfig().publicLookupReady || hasYtFallbackToken);
}

function mapReleaseDestinationMetaToEntry(
  platform: ReleaseDestinationPlatform,
  url: string | undefined,
  meta: NonNullable<ReleaseRecord["destinationMetadata"]>[string] | undefined
) {
  if (!url && !meta) return undefined;
  const resolvedUrl = url || meta?.url || "";
  const fallbackStatus: ReleaseDestinationIntelligenceStatus =
    meta?.intelligenceStatus ||
    (meta?.verificationStatus === "verified"
      ? "verified"
      : meta?.verificationStatus === "mismatch"
      ? "mismatch"
      : resolvedUrl
      ? "supplied"
      : "unavailable");
  return {
    platform,
    url: resolvedUrl,
    source: meta?.source || "artist_supplied",
    verificationStatus: meta?.verificationStatus || "unverified",
    intelligenceStatus: fallbackStatus,
    linkRole: meta?.linkRole || (resolvedUrl ? classifyLinkRole(resolvedUrl) : "streaming_destination"),
    confidenceScore: meta?.confidenceScore,
    externalId: meta?.externalId,
    titleMatched: meta?.titleMatched,
    artistMatched: meta?.artistMatched,
    mismatchReason: meta?.mismatchReason,
    releaseDateDiscovered: meta?.releaseDateDiscovered,
    isrcDiscovered: meta?.isrcDiscovered,
    upcDiscovered: meta?.upcDiscovered,
    trackCountDiscovered: meta?.trackCountDiscovered,
    artworkUrlDiscovered: meta?.artworkUrlDiscovered,
    checkedVia: meta?.checkedVia,
    lastCheckedAt: meta?.lastCheckedAt,
  };
}

export const musicIntelligenceService = {
  getCacheStats() {
    return {
      cacheEntries: intelCache.size,
      cacheHits: cacheMetrics.hits,
      cacheMisses: cacheMetrics.misses,
      staleFallbacks: cacheMetrics.staleFallbacks,
    };
  },

  async matchArtistIdentities(params: {
    workspaceId: string;
    userId: string;
    providers?: MusicProviderId[];
    forceRefresh?: boolean;
  }): Promise<{
    identities: MusicIntelligenceIdentityRecord[];
    notices: Array<{ provider: MusicProviderId; message: string; code?: string }>;
    staleFallbackUsed: boolean;
  }> {
    const cfg = db.getMusicIntelligenceConfig();
    if (!cfg.capabilities.artistMatching) {
      throw new MusicProviderError({
        message: "Central artist profile matching is currently disabled by platform configuration.",
        code: "PROVIDER_NOT_CONFIGURED",
        statusCode: 503,
      });
    }

    const ctx = getWorkspaceArtistContext(params.workspaceId);
    const targetProviders: MusicProviderId[] =
      params.providers && params.providers.length > 0
        ? params.providers
        : ["spotify", "apple_music", "youtube_music"];
    const notices: Array<{ provider: MusicProviderId; message: string; code?: string }> = [];
    let staleFallbackUsed = false;

    const ytToken = targetProviders.includes("youtube_music")
      ? await getWorkspaceScopedYouTubeFallbackToken(params.workspaceId)
      : undefined;

    for (const provider of targetProviders) {
      const existing = db.getMusicIntelligenceIdentity(params.workspaceId, provider);
      if (existing && (existing.status === "artist_confirmed" || existing.status === "admin_verified")) {
        notices.push({
          provider,
          message: `Preserved existing ${existing.status === "admin_verified" ? "admin-verified" : "artist-confirmed"} match for ${existing.displayName}.`,
        });
        continue;
      }

      if (!isProviderEnabledAndConfigured(provider, cfg, Boolean(ytToken))) {
        notices.push({
          provider,
          message:
            provider === "youtube_music"
              ? "YouTube artist search needs YOUTUBE_API_KEY (or a workspace Google connection) configured."
              : `${provider} platform credentials are disabled or not configured.`,
          code: "PROVIDER_NOT_CONFIGURED",
        });
        continue;
      }

      const suppliedUrlKey =
        provider === "spotify"
          ? ctx.streamingLinks.spotify
          : provider === "apple_music"
          ? ctx.streamingLinks.appleMusic
          : ctx.streamingLinks.youtubeMusic || ctx.streamingLinks.youtube;

      try {
        const cacheKey = `artist_match:${params.workspaceId}:${provider}:${normalizeForMatch(ctx.primaryName)}:${suppliedUrlKey || ""}`;
        const run = await withIntelCache(
          cacheKey,
          async () => {
            const candidates: Array<{
              item: NormalizedCatalogItem;
              directUrlMatched: boolean;
              releaseCorroborated: boolean;
            }> = [];

            // 1) If artist already supplied a streaming profile link in Artist DNA, resolve it directly first
            if (suppliedUrlKey && validateProviderHttpsUrl(suppliedUrlKey, provider).ok) {
              try {
                if (provider === "spotify") {
                  const direct = await lookupSpotifyResourceByUrl({ urlOrUri: suppliedUrlKey });
                  if (direct.item && direct.item.kind === "artist") {
                    candidates.push({ item: direct.item, directUrlMatched: true, releaseCorroborated: false });
                  }
                } else if (provider === "apple_music") {
                  const direct = await lookupAppleMusicByUrl({ url: suppliedUrlKey });
                  if (direct.item && direct.item.kind === "artist") {
                    candidates.push({ item: direct.item, directUrlMatched: true, releaseCorroborated: false });
                  }
                } else {
                  const direct = await lookupYouTubeResourceByUrl({
                    url: suppliedUrlKey,
                    accessToken: ytToken,
                  });
                  if (direct.item && direct.item.kind === "artist") {
                    candidates.push({ item: direct.item, directUrlMatched: true, releaseCorroborated: false });
                  }
                }
              } catch {
                // Direct link check failed cleanly; continue to search
              }
            }

            // 2) Search artist / channel by stage name
            if (candidates.length === 0) {
              let searchRows: NormalizedCatalogItem[] = [];
              if (provider === "spotify") {
                searchRows = await searchSpotifyPublicCatalog({
                  query: ctx.primaryName,
                  kind: "artist",
                });
              } else if (provider === "apple_music") {
                searchRows = await searchAppleMusicCatalog({
                  query: ctx.primaryName,
                  kind: "artist",
                });
              } else {
                searchRows = await searchYouTubePublicCatalog({
                  query: ctx.primaryName,
                  kind: "artist",
                  accessToken: ytToken,
                  workspaceId: params.workspaceId,
                  bypassCache: params.forceRefresh,
                });
              }

              // Corroborate via artist releases (title or ISRC) when searching ambiguous or unverified profiles
              const corroboratedArtistIds = new Set<string>();
              const corroboratedNames = new Set<string>();
              const sampleRelease =
                ctx.releases.find(
                  (r) =>
                    r.status === "released" ||
                    Boolean(r.smartLinks?.spotify || r.smartLinks?.appleMusic || r.smartLinks?.youtubeMusic)
                ) || ctx.releases[0];
              if (sampleRelease) {
                try {
                  let trackMatches: NormalizedCatalogItem[] = [];
                  if (provider === "apple_music" && (sampleRelease.isrc || sampleRelease.upc)) {
                    trackMatches = await lookupAppleMusicByIsrcOrUpc({
                      isrc: sampleRelease.isrc,
                      upc: sampleRelease.upc,
                    });
                  } else if (provider === "spotify") {
                    trackMatches = await searchSpotifyPublicCatalog({
                      query: `${ctx.primaryName} ${sampleRelease.title}`,
                      kind: "track",
                    });
                  } else if (provider === "apple_music") {
                    trackMatches = await searchAppleMusicCatalog({
                      query: `${ctx.primaryName} ${sampleRelease.title}`,
                      kind: "track",
                    });
                  }
                  for (const tr of trackMatches) {
                    if (computeTitleOrNameSimilarity(tr.title, sampleRelease.title) >= 0.72) {
                      if (tr.artistId) corroboratedArtistIds.add(tr.artistId);
                      if (tr.artistName) corroboratedNames.add(normalizeForMatch(tr.artistName));
                    }
                  }
                } catch {
                  // Corroboration is additive only
                }
              }

              for (const row of searchRows) {
                if (existing?.status === "rejected" && existing.externalId === row.externalId) {
                  continue;
                }
                const normRowName = normalizeForMatch(row.artistName || row.title);
                const corroborated =
                  (row.artistId && corroboratedArtistIds.has(row.artistId)) ||
                  corroboratedArtistIds.has(row.externalId) ||
                  (normRowName ? corroboratedNames.has(normRowName) : false);
                candidates.push({
                  item: row,
                  directUrlMatched: false,
                  releaseCorroborated: corroborated,
                });
              }
            }

            return candidates;
          },
          { forceRefresh: params.forceRefresh }
        );

        if (run.staleFallbackUsed) staleFallbackUsed = true;

        const scored = run.value
          .map((cand) => {
            let bestSim = 0;
            for (const alias of ctx.stageNames) {
              bestSim = Math.max(bestSim, computeTitleOrNameSimilarity(cand.item.title, alias));
            }
            const basis: string[] = [];
            let score = Math.round(bestSim * 58);
            if (bestSim >= 0.96) basis.push("Exact stage name match");
            else if (bestSim >= 0.7) basis.push("Close stage name match");

            if (cand.directUrlMatched) {
              score += 34;
              basis.push("Artist DNA streaming link");
            }
            if (cand.releaseCorroborated) {
              score += 22;
              basis.push("Release catalog corroboration");
            }
            const itemGenres = (cand.item.genres || []).map((g) => g.toLowerCase());
            if (
              itemGenres.length > 0 &&
              ctx.genres.some((g) => itemGenres.some((ig) => ig.includes(g) || g.includes(ig)))
            ) {
              score += 12;
              basis.push("Genre alignment");
            }

            const finalScore = Math.max(0, Math.min(99, score));
            return { ...cand, bestSim, score: finalScore, basis };
          })
          .filter((c) => c.score >= 35)
          .sort((a, b) => b.score - a.score);

        if (scored.length === 0) {
          notices.push({
            provider,
            message: `No confident ${provider} artist profile match found for "${ctx.primaryName}".`,
          });
          continue;
        }

        const top = scored[0];
        const runnerUp = scored[1];
        const ambiguousCloseGap = Boolean(runnerUp && runnerUp.score >= 60 && top.score - runnerUp.score < 12);
        const ambiguousShortName =
          isShortOrCommonStageName(ctx.primaryName) && !top.directUrlMatched && !top.releaseCorroborated;
        const ambiguityFlag = ambiguousCloseGap || ambiguousShortName || top.score < 80;

        let adjustedScore = top.score;
        if (ambiguousCloseGap && !top.directUrlMatched && !top.releaseCorroborated) {
          adjustedScore = Math.min(adjustedScore, 74);
        }
        const status: MusicIdentityStatus =
          ambiguityFlag || adjustedScore < 80 ? "needs_review" : "suggested";

        db.upsertMusicIntelligenceIdentity(params.workspaceId, provider, {
          externalId: top.item.externalId,
          externalUrl: top.item.url,
          displayName: sanitizeText(top.item.title, 120),
          handle: top.item.uri ? sanitizeText(top.item.uri, 100) : undefined,
          avatarUrl: top.item.coverUrl,
          genres: top.item.genres,
          confidenceScore: adjustedScore,
          confidenceLevel: getConfidenceLevel(adjustedScore),
          ambiguityFlag,
          matchBasis: top.basis.length > 0 ? top.basis : ["Catalog search match"],
          status,
          lastCheckedAt: new Date().toISOString(),
        });

        db.recordMusicIntelligenceEvent({
          workspaceId: params.workspaceId,
          provider,
          capability: "artist_matching",
          action: ambiguityFlag ? "match_needs_review" : "match_suggested",
          status: run.staleFallbackUsed ? "stale" : "success",
          message: `${provider} matched "${sanitizeText(top.item.title, 80)}" (${adjustedScore}% confidence, ${status}).`,
        });
      } catch (err: any) {
        const msg = err?.message || `Failed ${provider} artist lookup.`;
        notices.push({
          provider,
          message: msg,
          code: err instanceof MusicProviderError ? err.code : "UPSTREAM_ERROR",
        });
        db.recordMusicIntelligenceEvent({
          workspaceId: params.workspaceId,
          provider,
          capability: "artist_matching",
          action: "match_failed",
          status: "error",
          message: sanitizeText(msg, 180),
        });
      }
    }

    return {
      identities: db.getMusicIntelligenceIdentities(params.workspaceId),
      notices,
      staleFallbackUsed,
    };
  },

  respondToIdentityMatch(params: {
    workspaceId: string;
    userId: string;
    provider: MusicProviderId;
    action: "confirm" | "flag_mismatch";
    reason?: string;
  }): MusicIntelligenceIdentityRecord {
    const existing = db.getMusicIntelligenceIdentity(params.workspaceId, params.provider);
    if (!existing) {
      throw new MusicProviderError({
        message: "No detected streaming profile match exists yet for this provider.",
        code: "VALIDATION_ERROR",
        statusCode: 404,
        provider: params.provider,
      });
    }

    const nowIso = new Date().toISOString();
    if (params.action === "confirm") {
      const updated = db.upsertMusicIntelligenceIdentity(params.workspaceId, params.provider, {
        externalId: existing.externalId,
        externalUrl: existing.externalUrl,
        displayName: existing.displayName,
        handle: existing.handle,
        avatarUrl: existing.avatarUrl,
        genres: existing.genres,
        confidenceScore: existing.confidenceScore,
        confidenceLevel: existing.confidenceLevel,
        ambiguityFlag: false,
        matchBasis: Array.from(new Set([...existing.matchBasis, "Artist confirmed match"])),
        status: "artist_confirmed",
        mismatchReason: undefined,
        matchedByUserId: params.userId,
        lastCheckedAt: nowIso,
      });

      // Sync verified URL into Artist DNA preferences.streamingLinks safely
      const dna = db.getArtistDNA(params.workspaceId);
      const currentLinks = { ...(dna?.preferences?.streamingLinks || {}) };
      const field = PROVIDER_TO_PLATFORM[params.provider];
      if (!currentLinks[field] || existing.status !== "rejected") {
        currentLinks[field] = existing.externalUrl;
        db.updateArtistDNA(params.workspaceId, { streamingLinks: currentLinks });
      }

      db.recordMusicIntelligenceEvent({
        workspaceId: params.workspaceId,
        provider: params.provider,
        capability: "artist_matching",
        action: "artist_confirmed",
        status: "success",
        message: `Artist confirmed ${params.provider} profile "${existing.displayName}".`,
      });
      return updated;
    }

    const cleanReason = sanitizeText(params.reason || "Artist flagged wrong artist match.", 240);
    const updated = db.upsertMusicIntelligenceIdentity(params.workspaceId, params.provider, {
      externalId: existing.externalId,
      externalUrl: existing.externalUrl,
      displayName: existing.displayName,
      handle: existing.handle,
      avatarUrl: existing.avatarUrl,
      genres: existing.genres,
      confidenceScore: existing.confidenceScore,
      confidenceLevel: existing.confidenceLevel,
      ambiguityFlag: true,
      matchBasis: existing.matchBasis,
      status: "rejected",
      mismatchReason: cleanReason,
      matchedByUserId: params.userId,
      lastCheckedAt: nowIso,
    });
    db.recordMusicIntelligenceEvent({
      workspaceId: params.workspaceId,
      provider: params.provider,
      capability: "artist_matching",
      action: "artist_flagged_mismatch",
      status: "info",
      message: `Artist flagged ${params.provider} profile mismatch: ${cleanReason}`,
    });
    return updated;
  },

  async adminReviewIdentityMatch(params: {
    identityId: string;
    adminUserId: string;
    action: "verify" | "reject" | "override_url";
    overrideUrl?: string;
    notes?: string;
  }): Promise<MusicIntelligenceIdentityRecord> {
    const all = db.getMusicIntelligenceIdentities();
    const existing = all.find((i) => i.id === params.identityId);
    if (!existing) {
      throw new MusicProviderError({
        message: "Music Intelligence identity record not found.",
        code: "VALIDATION_ERROR",
        statusCode: 404,
      });
    }

    const nowIso = new Date().toISOString();
    if (params.action === "override_url") {
      const check = validateProviderHttpsUrl(String(params.overrideUrl || ""), existing.provider);
      if (!check.ok) {
        throw new MusicProviderError({
          message: check.error,
          code: "VALIDATION_ERROR",
          statusCode: 400,
          provider: existing.provider,
        });
      }

      let nextDisplayName = existing.displayName;
      let nextExternalId = existing.externalId;
      let nextAvatar = existing.avatarUrl;
      try {
        if (existing.provider === "spotify" && getSpotifyConfig().configured) {
          const looked = await lookupSpotifyResourceByUrl({ urlOrUri: check.url });
          if (looked.item) {
            nextDisplayName = sanitizeText(looked.item.title, 120) || nextDisplayName;
            nextExternalId = looked.item.externalId || nextExternalId;
            nextAvatar = looked.item.coverUrl || nextAvatar;
          }
        } else if (existing.provider === "apple_music" && getAppleMusicConfig().configured) {
          const looked = await lookupAppleMusicByUrl({ url: check.url });
          if (looked.item) {
            nextDisplayName = sanitizeText(looked.item.title, 120) || nextDisplayName;
            nextExternalId = looked.item.externalId || nextExternalId;
            nextAvatar = looked.item.coverUrl || nextAvatar;
          }
        } else if (existing.provider === "youtube_music") {
          const looked = await lookupYouTubeResourceByUrl({ url: check.url });
          if (looked.item) {
            nextDisplayName = sanitizeText(looked.item.title, 120) || nextDisplayName;
            nextExternalId = looked.item.externalId || nextExternalId;
            nextAvatar = looked.item.coverUrl || nextAvatar;
          }
        }
      } catch {
        // Keep sanitized admin URL override even if live metadata lookup cannot enrich it
      }

      const updated = db.upsertMusicIntelligenceIdentity(existing.workspaceId, existing.provider, {
        externalId: nextExternalId,
        externalUrl: check.url,
        displayName: nextDisplayName,
        handle: existing.handle,
        avatarUrl: nextAvatar,
        genres: existing.genres,
        confidenceScore: 99,
        confidenceLevel: "high",
        ambiguityFlag: false,
        matchBasis: Array.from(new Set([...existing.matchBasis, "Admin verified manual URL override"])),
        status: "admin_verified",
        mismatchReason: undefined,
        verifiedByAdminId: params.adminUserId,
        lastCheckedAt: nowIso,
      });

      const dna = db.getArtistDNA(existing.workspaceId);
      const currentLinks = { ...(dna?.preferences?.streamingLinks || {}) };
      currentLinks[PROVIDER_TO_PLATFORM[existing.provider]] = check.url;
      db.updateArtistDNA(existing.workspaceId, { streamingLinks: currentLinks });

      db.recordMusicIntelligenceEvent({
        workspaceId: existing.workspaceId,
        provider: existing.provider,
        capability: "admin_config",
        action: "admin_override_verified",
        status: "success",
        message: `Admin verified override URL for ${existing.provider} identity (${nextDisplayName}).`,
      });
      return updated;
    }

    if (params.action === "verify") {
      const updated = db.upsertMusicIntelligenceIdentity(existing.workspaceId, existing.provider, {
        externalId: existing.externalId,
        externalUrl: existing.externalUrl,
        displayName: existing.displayName,
        handle: existing.handle,
        avatarUrl: existing.avatarUrl,
        genres: existing.genres,
        confidenceScore: Math.max(existing.confidenceScore, 95),
        confidenceLevel: "high",
        ambiguityFlag: false,
        matchBasis: Array.from(new Set([...existing.matchBasis, "Admin verified identity"])),
        status: "admin_verified",
        mismatchReason: undefined,
        verifiedByAdminId: params.adminUserId,
        lastCheckedAt: nowIso,
      });
      const dna = db.getArtistDNA(existing.workspaceId);
      const currentLinks = { ...(dna?.preferences?.streamingLinks || {}) };
      if (!currentLinks[PROVIDER_TO_PLATFORM[existing.provider]]) {
        currentLinks[PROVIDER_TO_PLATFORM[existing.provider]] = existing.externalUrl;
        db.updateArtistDNA(existing.workspaceId, { streamingLinks: currentLinks });
      }
      db.recordMusicIntelligenceEvent({
        workspaceId: existing.workspaceId,
        provider: existing.provider,
        capability: "admin_config",
        action: "admin_verified_identity",
        status: "success",
        message: `Admin verified ${existing.provider} match for "${existing.displayName}".`,
      });
      return updated;
    }

    const reason = sanitizeText(params.notes || "Rejected by Admin Music Intelligence review.", 240);
    const updated = db.upsertMusicIntelligenceIdentity(existing.workspaceId, existing.provider, {
      externalId: existing.externalId,
      externalUrl: existing.externalUrl,
      displayName: existing.displayName,
      handle: existing.handle,
      avatarUrl: existing.avatarUrl,
      genres: existing.genres,
      confidenceScore: existing.confidenceScore,
      confidenceLevel: existing.confidenceLevel,
      ambiguityFlag: true,
      matchBasis: existing.matchBasis,
      status: "rejected",
      mismatchReason: reason,
      verifiedByAdminId: params.adminUserId,
      lastCheckedAt: nowIso,
    });
    db.recordMusicIntelligenceEvent({
      workspaceId: existing.workspaceId,
      provider: existing.provider,
      capability: "admin_config",
      action: "admin_rejected_identity",
      status: "info",
      message: `Admin rejected ${existing.provider} identity: ${reason}`,
    });
    return updated;
  },

  getReleaseIntelligenceReport(workspaceId: string, releaseId: string) {
    const release = db.getReleases(workspaceId).find((r) => r.id === releaseId && !r.archived);
    if (!release) {
      throw new MusicProviderError({
        message: "Release not found in this workspace.",
        code: "VALIDATION_ERROR",
        statusCode: 404,
      });
    }

    const links = extractReleaseLinksSnapshot(release);
    const destinations: Partial<Record<ReleaseDestinationPlatform, any>> = {};
    let verifiedCount = 0;
    let attentionCount = 0;

    let optionalIsrc: string | undefined;
    let optionalUpc: string | undefined;
    let optionalReleaseDate: string | undefined;
    let optionalTrackCount: number | undefined;
    let optionalArtworkUrl: string | undefined;
    let optionalSourceLabel: string | undefined;

    for (const platform of ["spotify", "appleMusic", "youtubeMusic"] as ReleaseDestinationPlatform[]) {
      const entry = mapReleaseDestinationMetaToEntry(
        platform,
        links[platform],
        release.destinationMetadata?.[platform]
      );
      if (entry) {
        destinations[platform] = entry;
        if (entry.intelligenceStatus === "verified" || entry.verificationStatus === "verified") {
          verifiedCount += 1;
        } else if (
          entry.intelligenceStatus === "mismatch" ||
          entry.intelligenceStatus === "unavailable" ||
          entry.intelligenceStatus === "needs_review"
        ) {
          attentionCount += 1;
        }

        // Only gather descriptive suggestions from non-Spotify verified entries; ISRC/UPC are neutral industry identifiers
        if (!release.isrc && entry.isrcDiscovered && !optionalIsrc) {
          optionalIsrc = entry.isrcDiscovered;
        }
        if (!release.upc && entry.upcDiscovered && !optionalUpc) {
          optionalUpc = entry.upcDiscovered;
        }
        if (platform !== "spotify") {
          if (!release.releaseDate && entry.releaseDateDiscovered && !optionalReleaseDate) {
            optionalReleaseDate = entry.releaseDateDiscovered;
            optionalSourceLabel = platform === "appleMusic" ? "Apple Music Catalog" : "YouTube Data API";
          }
          if (!optionalTrackCount && typeof entry.trackCountDiscovered === "number") {
            optionalTrackCount = entry.trackCountDiscovered;
          }
          if (!release.coverUrl && entry.artworkUrlDiscovered && !optionalArtworkUrl) {
            optionalArtworkUrl = entry.artworkUrlDiscovered;
          }
        }
      }
    }

    const groundedBriefContext = this.getGroundedPromotionContext(workspaceId, release.id);

    return {
      releaseId: release.id,
      artistName: release.artistName,
      title: release.title,
      verifiedCount,
      attentionCount,
      destinations,
      discoveredCandidates: [],
      optionalMetadataSuggestions: {
        ...(optionalIsrc ? { isrc: optionalIsrc } : {}),
        ...(optionalUpc ? { upc: optionalUpc } : {}),
        ...(optionalReleaseDate ? { releaseDate: optionalReleaseDate } : {}),
        ...(optionalTrackCount ? { trackCount: optionalTrackCount } : {}),
        ...(optionalArtworkUrl ? { artworkUrl: optionalArtworkUrl } : {}),
        ...(optionalSourceLabel ? { sourceLabel: optionalSourceLabel } : {}),
      },
      groundedBriefContext,
      checkedAt: new Date().toISOString(),
      providerNotices: [],
    };
  },

  async verifyReleaseLinksAndDiscover(params: {
    workspaceId: string;
    userId: string;
    releaseId: string;
    forceRefresh?: boolean;
  }) {
    const cfg = db.getMusicIntelligenceConfig();
    if (!cfg.capabilities.releaseVerification) {
      throw new MusicProviderError({
        message: "Central release verification is currently disabled by platform configuration.",
        code: "PROVIDER_NOT_CONFIGURED",
        statusCode: 503,
      });
    }

    const release = db.getReleases(params.workspaceId).find((r) => r.id === params.releaseId && !r.archived);
    if (!release) {
      throw new MusicProviderError({
        message: "Release not found in this workspace.",
        code: "VALIDATION_ERROR",
        statusCode: 404,
      });
    }

    const ctx = getWorkspaceArtistContext(params.workspaceId);
    const links = extractReleaseLinksSnapshot(release);
    const nextMeta: Record<string, any> = { ...(release.destinationMetadata || {}) };
    const nextSmartLinks: Record<string, string> = { ...(release.smartLinks || {}) };
    const nextDspLinks: Record<string, string> = { ...(release.dspLinks || {}) };
    const providerNotices: Array<{ provider: MusicProviderId; message: string; code?: string }> = [];
    const discoveredCandidates: any[] = [];
    let staleFallbackUsed = false;

    const ytToken = await getWorkspaceScopedYouTubeFallbackToken(params.workspaceId);

    for (const platform of ["spotify", "appleMusic", "youtubeMusic"] as ReleaseDestinationPlatform[]) {
      const provider = PLATFORM_TO_PROVIDER[platform];
      const suppliedUrl = links[platform];

      if (suppliedUrl) {
        const urlCheck = validateProviderHttpsUrl(suppliedUrl, provider);
        if (!urlCheck.ok) {
          nextMeta[platform] = {
            ...(nextMeta[platform] || {}),
            url: suppliedUrl,
            source: "artist_supplied",
            verificationStatus: "mismatch",
            intelligenceStatus: "needs_review",
            linkRole: classifyLinkRole(suppliedUrl),
            mismatchReason: urlCheck.error,
            lastCheckedAt: new Date().toISOString(),
          };
          continue;
        }

        if (!cfg.providers[provider]) {
          nextMeta[platform] = {
            ...(nextMeta[platform] || {}),
            url: urlCheck.url,
            source: nextMeta[platform]?.source || "artist_supplied",
            verificationStatus: nextMeta[platform]?.verificationStatus || "unverified",
            intelligenceStatus: "supplied",
            linkRole: classifyLinkRole(urlCheck.url),
            lastCheckedAt: new Date().toISOString(),
          };
          continue;
        }

        try {
          const lookupCacheKey = `rel_url:${provider}:${urlCheck.url}`;
          const res = await withIntelCache(
            lookupCacheKey,
            async () => {
              if (provider === "spotify") {
                if (!getSpotifyConfig().configured) {
                  throw new MusicProviderError({
                    message: "Spotify platform credentials are not configured.",
                    code: "PROVIDER_NOT_CONFIGURED",
                    statusCode: 503,
                    provider: "spotify",
                  });
                }
                const looked = await lookupSpotifyResourceByUrl({ urlOrUri: urlCheck.url });
                return { item: looked.item, via: "spotify_web_api" };
              }
              if (provider === "apple_music") {
                if (!getAppleMusicConfig().configured) {
                  throw new MusicProviderError({
                    message: "Apple Music developer credentials are not configured.",
                    code: "PROVIDER_NOT_CONFIGURED",
                    statusCode: 503,
                    provider: "apple_music",
                  });
                }
                const looked = await lookupAppleMusicByUrl({ url: urlCheck.url });
                return { item: looked.item, via: "apple_music_api" };
              }
              const looked = await lookupYouTubeResourceByUrl({
                url: urlCheck.url,
                accessToken: ytToken,
              });
              return { item: looked.item, via: looked.resolvedVia };
            },
            { forceRefresh: params.forceRefresh }
          );
          if (res.staleFallbackUsed) staleFallbackUsed = true;

          const found = res.value.item;
          if (!found) {
            nextMeta[platform] = {
              url: urlCheck.url,
              source: "artist_supplied",
              verificationStatus: "unverified",
              intelligenceStatus: "unavailable",
              linkRole: classifyLinkRole(urlCheck.url),
              mismatchReason: "Link could not be resolved on the streaming platform yet (check region or release publish state).",
              checkedVia: res.value.via,
              lastCheckedAt: new Date().toISOString(),
            };
            continue;
          }

          const titleSim = computeTitleOrNameSimilarity(found.title, release.title);
          let artistSim = computeTitleOrNameSimilarity(found.artistName, release.artistName);
          for (const alias of ctx.stageNames) {
            artistSim = Math.max(artistSim, computeTitleOrNameSimilarity(found.artistName, alias));
          }
          // On YouTube, artist channel names often include " - Topic" or appear inside the video title
          if (provider === "youtube_music") {
            const cleanYtArtist = found.artistName.replace(/\s*-\s*Topic$/i, "").trim();
            artistSim = Math.max(artistSim, computeTitleOrNameSimilarity(cleanYtArtist, release.artistName));
            if (artistSim < 0.5 && computeTitleOrNameSimilarity(found.title, `${release.artistName} ${release.title}`) >= 0.72) {
              artistSim = 0.72;
            }
          }

          const codeMatches =
            (release.isrc && found.isrc && release.isrc.toUpperCase() === found.isrc.toUpperCase()) ||
            (release.upc && found.upc && release.upc === found.upc);

          const score = Math.round((titleSim * 0.62 + artistSim * 0.38) * 100);
          const finalConfidence = codeMatches ? 98 : score;
          const isVerified = codeMatches || (titleSim >= 0.7 && artistSim >= 0.55) || (titleSim >= 0.85 && finalConfidence >= 72);
          const isMismatch = titleSim < 0.45 || (artistSim < 0.3 && !codeMatches);

          nextSmartLinks[platform] = urlCheck.url;
          nextDspLinks[platform === "youtubeMusic" ? "youtube" : platform] = urlCheck.url;
          nextMeta[platform] = {
            url: urlCheck.url,
            source: isVerified ? "provider_verified" : "artist_supplied",
            verificationStatus: isVerified ? "verified" : isMismatch ? "mismatch" : "unverified",
            intelligenceStatus: isVerified ? "verified" : isMismatch ? "mismatch" : "resolved",
            linkRole: classifyLinkRole(urlCheck.url),
            confidenceScore: finalConfidence,
            externalId: found.externalId,
            titleMatched: sanitizeText(found.title, 140),
            artistMatched: sanitizeText(found.artistName, 120),
            ...(isMismatch
              ? {
                  mismatchReason: `URL points to "${sanitizeText(found.title, 80)}" by ${sanitizeText(found.artistName, 60) || "unknown artist"}, which differs from "${release.title}".`,
                }
              : !isVerified
              ? { mismatchReason: "Link resolved on platform; confirm title/artist edition match." }
              : {}),
            ...(found.isrc ? { isrcDiscovered: found.isrc } : {}),
            ...(found.upc ? { upcDiscovered: found.upc } : {}),
            ...(provider !== "spotify" && found.releaseDate ? { releaseDateDiscovered: found.releaseDate } : {}),
            ...(provider !== "spotify" && typeof found.trackCount === "number" ? { trackCountDiscovered: found.trackCount } : {}),
            ...(provider !== "spotify" && found.coverUrl ? { artworkUrlDiscovered: found.coverUrl } : {}),
            checkedVia: res.value.via,
            lastCheckedAt: new Date().toISOString(),
          };
        } catch (err: any) {
          const msg = err?.message || `Failed to verify ${platform} link.`;
          providerNotices.push({
            provider,
            message: msg,
            code: err instanceof MusicProviderError ? err.code : "UPSTREAM_ERROR",
          });
          nextMeta[platform] = {
            ...(nextMeta[platform] || {}),
            url: urlCheck.url,
            source: nextMeta[platform]?.source || "artist_supplied",
            verificationStatus: nextMeta[platform]?.verificationStatus || "unverified",
            intelligenceStatus: "unavailable",
            linkRole: classifyLinkRole(urlCheck.url),
            mismatchReason: sanitizeText(msg, 180),
            lastCheckedAt: new Date().toISOString(),
          };
        }
      } else {
        // Missing destination URL: search public platform catalog cleanly as optional candidate
        if (!isProviderEnabledAndConfigured(provider, cfg, Boolean(ytToken))) {
          continue;
        }
        try {
          const effectiveArtistName = (release.artistName || ctx.primaryName || "").trim();
          const searchKey = `rel_discover:${provider}:${normalizeForMatch(effectiveArtistName)}:${normalizeForMatch(release.title)}:${release.isrc || ""}:${release.upc || ""}`;
          const foundRes = await withIntelCache(
            searchKey,
            async () => {
              let rows: NormalizedCatalogItem[] = [];
              const wantAlbum = release.releaseType !== "Single";
              const query = `${effectiveArtistName} ${release.title}`.trim();
              if (provider === "apple_music") {
                if (release.isrc || release.upc) {
                  rows = await lookupAppleMusicByIsrcOrUpc({ isrc: release.isrc, upc: release.upc });
                }
                if (rows.length === 0) {
                  rows = await searchAppleMusicCatalog({
                    query,
                    kind: wantAlbum ? "album" : "track",
                  });
                }
              } else if (provider === "spotify") {
                rows = await searchSpotifyPublicCatalog({
                  query,
                  kind: wantAlbum ? "album" : "track",
                });
              } else {
                rows = await searchYouTubePublicCatalog({
                  query,
                  kind: "track",
                  accessToken: ytToken,
                  workspaceId: params.workspaceId,
                  bypassCache: params.forceRefresh,
                });
              }
              return rows;
            },
            { forceRefresh: params.forceRefresh }
          );
          if (foundRes.staleFallbackUsed) staleFallbackUsed = true;

          const ranked = foundRes.value
            .map((item) => {
              const tSim = computeTitleOrNameSimilarity(item.title, release.title);
              let aSim = computeTitleOrNameSimilarity(item.artistName, effectiveArtistName);
              for (const alias of ctx.stageNames) {
                aSim = Math.max(aSim, computeTitleOrNameSimilarity(item.artistName, alias));
              }
              const codeMatches =
                (release.isrc && item.isrc && release.isrc.toUpperCase() === item.isrc.toUpperCase()) ||
                (release.upc && item.upc && release.upc === item.upc);
              const score = codeMatches ? 98 : Math.round((tSim * 0.65 + aSim * 0.35) * 100);
              return { item, score, codeMatches, tSim };
            })
            .filter((r) => r.codeMatches || (r.score >= 58 && r.tSim >= 0.55))
            .sort((a, b) => b.score - a.score)
            .slice(0, 2);

          for (const cand of ranked) {
            discoveredCandidates.push({
              provider,
              platform,
              externalId: cand.item.externalId,
              title: cand.item.title,
              artistName: cand.item.artistName,
              url: cand.item.url,
              releaseDate: provider !== "spotify" ? cand.item.releaseDate : undefined,
              coverUrl: provider !== "spotify" ? cand.item.coverUrl : undefined,
              isrc: cand.item.isrc,
              upc: cand.item.upc,
              trackCount: provider !== "spotify" ? cand.item.trackCount : undefined,
              confidenceScore: cand.score,
              verificationStatus: cand.score >= 76 ? "verified" : "resolved",
            });
          }
        } catch (err: any) {
          providerNotices.push({
            provider,
            message: err?.message || `Unable to search ${provider} for "${release.title}".`,
            code: err instanceof MusicProviderError ? err.code : "UPSTREAM_ERROR",
          });
        }
      }
    }

    // Persist verified metadata (without ever overwriting release's own ISRC/UPC/releaseDate/coverUrl!)
    db.updateRelease(release.id, params.workspaceId, {
      smartLinks: nextSmartLinks,
      dspLinks: nextDspLinks,
      destinationMetadata: nextMeta,
    });

    db.recordMusicIntelligenceEvent({
      workspaceId: params.workspaceId,
      provider: "system",
      capability: "release_verification",
      action: "verify_release_links",
      status: staleFallbackUsed ? "stale" : "success",
      message: `Checked release links for "${release.title}" (${discoveredCandidates.length} candidate(s) found).`,
    });

    const report = this.getReleaseIntelligenceReport(params.workspaceId, params.releaseId);

    // Enrich optionalMetadataSuggestions from top verified discovered candidates when artist didn't have a link yet
    const enrichedSuggestions = { ...report.optionalMetadataSuggestions };
    for (const cand of discoveredCandidates) {
      if (!release.isrc && cand.isrc && !enrichedSuggestions.isrc) enrichedSuggestions.isrc = cand.isrc;
      if (!release.upc && cand.upc && !enrichedSuggestions.upc) enrichedSuggestions.upc = cand.upc;
      if (cand.provider !== "spotify") {
        if (!release.releaseDate && cand.releaseDate && !enrichedSuggestions.releaseDate) {
          enrichedSuggestions.releaseDate = cand.releaseDate;
          enrichedSuggestions.sourceLabel = cand.provider === "apple_music" ? "Apple Music Catalog" : "YouTube Data API";
        }
        if (!enrichedSuggestions.trackCount && typeof cand.trackCount === "number") {
          enrichedSuggestions.trackCount = cand.trackCount;
        }
      }
    }

    return {
      ...report,
      discoveredCandidates,
      optionalMetadataSuggestions: enrichedSuggestions,
      staleFallbackUsed,
      providerNotices,
    };
  },

  applyReleaseIntelligenceSuggestions(params: {
    workspaceId: string;
    userId: string;
    releaseId: string;
    links?: Array<{
      platform: ReleaseDestinationPlatform;
      url: string;
      externalId?: string;
      titleMatched?: string;
      source?: "artist_supplied" | "provider_verified";
    }>;
    metadata?: {
      isrc?: string;
      upc?: string;
      releaseDate?: string;
    };
  }) {
    const release = db.getReleases(params.workspaceId).find((r) => r.id === params.releaseId && !r.archived);
    if (!release) {
      throw new MusicProviderError({
        message: "Release not found in this workspace.",
        code: "VALIDATION_ERROR",
        statusCode: 404,
      });
    }

    const nextSmartLinks = { ...(release.smartLinks || {}) };
    const nextDspLinks = { ...(release.dspLinks || {}) };
    const nextMeta = { ...(release.destinationMetadata || {}) };
    const appliedFields: string[] = [];

    for (const entry of params.links || []) {
      const provider = PLATFORM_TO_PROVIDER[entry.platform];
      if (!provider) continue;
      const check = validateProviderHttpsUrl(entry.url, provider);
      if (!check.ok) {
        throw new MusicProviderError({
          message: check.error,
          code: "VALIDATION_ERROR",
          statusCode: 400,
          provider,
        });
      }
      nextSmartLinks[entry.platform] = check.url;
      nextDspLinks[entry.platform === "youtubeMusic" ? "youtube" : entry.platform] = check.url;
      const isVerified = entry.source !== "artist_supplied";
      nextMeta[entry.platform] = {
        ...(nextMeta[entry.platform] || {}),
        url: check.url,
        source: isVerified ? "provider_verified" : "artist_supplied",
        verificationStatus: isVerified ? "verified" : "unverified",
        intelligenceStatus: isVerified ? "verified" : "supplied",
        linkRole: classifyLinkRole(check.url),
        ...(entry.externalId ? { externalId: sanitizeText(entry.externalId, 120) } : {}),
        ...(entry.titleMatched ? { titleMatched: sanitizeText(entry.titleMatched, 140) } : {}),
        lastCheckedAt: new Date().toISOString(),
      };
      appliedFields.push(entry.platform);
    }

    const releasePatch: Partial<ReleaseRecord> = {
      smartLinks: nextSmartLinks,
      dspLinks: nextDspLinks,
      destinationMetadata: nextMeta,
    };

    if (params.metadata?.isrc && !release.isrc) {
      const cleanIsrc = String(params.metadata.isrc).replace(/[^A-Za-z0-9-]/g, "").toUpperCase().slice(0, 24);
      if (cleanIsrc.length >= 10) {
        releasePatch.isrc = cleanIsrc;
        appliedFields.push("isrc");
      }
    }
    if (params.metadata?.upc && !release.upc) {
      const cleanUpc = String(params.metadata.upc).replace(/[^0-9]/g, "").slice(0, 20);
      if (cleanUpc.length >= 8) {
        releasePatch.upc = cleanUpc;
        appliedFields.push("upc");
      }
    }
    if (params.metadata?.releaseDate && !release.releaseDate) {
      const dateCheck = validateReleaseDateInput(params.metadata.releaseDate);
      if (dateCheck.ok && dateCheck.value) {
        releasePatch.releaseDate = dateCheck.value;
        appliedFields.push("releaseDate");
      }
    }

    const updated = db.updateRelease(release.id, params.workspaceId, releasePatch);
    db.recordMusicIntelligenceEvent({
      workspaceId: params.workspaceId,
      provider: "system",
      capability: "release_verification",
      action: "apply_release_suggestions",
      status: "success",
      message: `Applied ${appliedFields.join(", ") || "destination updates"} to "${release.title}".`,
    });

    return {
      release: updated,
      appliedFields,
      report: this.getReleaseIntelligenceReport(params.workspaceId, release.id),
    };
  },

  async discoverPublicPlaylists(params: {
    workspaceId: string;
    query?: string;
    genre?: string;
    releaseId?: string;
    playlistUrl?: string;
    provider?: MusicProviderId | "all";
  }) {
    const cfg = db.getMusicIntelligenceConfig();
    if (!cfg.capabilities.playlistDiscovery) {
      return {
        results: [] as any[],
        notices: [
          {
            provider: "system" as const,
            message: "Public playlist discovery is currently disabled by platform configuration.",
          },
        ],
        disclaimer: PLAYLIST_DISCOVERY_DISCLAIMER,
      };
    }

    const ctx = getWorkspaceArtistContext(params.workspaceId);
    const release = params.releaseId
      ? ctx.releases.find((r) => r.id === params.releaseId)
      : ctx.releases.find((r) => r.status === "released") || ctx.releases[0];
    const ytToken = await getWorkspaceScopedYouTubeFallbackToken(params.workspaceId);

    const targetTrackInfo = release
      ? {
          spotifyId: release.smartLinks?.spotify
            ? resolveSpotifyUrlOrUri(release.smartLinks.spotify)?.id
            : undefined,
          appleId: release.smartLinks?.appleMusic
            ? resolveAppleMusicUrl(release.smartLinks.appleMusic)?.id
            : undefined,
          youtubeVideoId: release.smartLinks?.youtubeMusic
            ? (() => {
                const parsed = resolveYouTubeUrl(release.smartLinks.youtubeMusic!);
                return parsed?.kind === "video" ? parsed.id : undefined;
              })()
            : undefined,
          title: release.title,
          artistName: release.artistName,
        }
      : undefined;

    const results: any[] = [];
    const notices: Array<{ provider: MusicProviderId; message: string; code?: string }> = [];

    // 1) Direct Playlist URL resolution + Track Inclusion Check
    const rawPlaylistUrl = sanitizeText(params.playlistUrl, 300);
    if (rawPlaylistUrl) {
      const check = validateProviderHttpsUrl(rawPlaylistUrl);
      if (!check.ok) {
        throw new MusicProviderError({
          message: check.error,
          code: "VALIDATION_ERROR",
          statusCode: 400,
        });
      }

      const spParsed = resolveSpotifyUrlOrUri(check.url);
      const amParsed = resolveAppleMusicUrl(check.url);
      const ytParsed = resolveYouTubeUrl(check.url);

      let targetProvider: MusicProviderId | null = null;
      if (spParsed?.type === "playlist") targetProvider = "spotify";
      else if (amParsed?.kind === "playlists") targetProvider = "apple_music";
      else if (ytParsed?.kind === "playlist") targetProvider = "youtube_music";

      if (!targetProvider) {
        throw new MusicProviderError({
          message: "Provide a valid Spotify, Apple Music, or YouTube playlist URL.",
          code: "VALIDATION_ERROR",
          statusCode: 400,
        });
      }

      if (!cfg.providers[targetProvider]) {
        throw new MusicProviderError({
          message: `${targetProvider} discovery is currently disabled by platform settings.`,
          code: "PROVIDER_NOT_CONFIGURED",
          statusCode: 503,
          provider: targetProvider,
        });
      }

      let playlistItem: NormalizedPlaylistDiscoveryItem | undefined;
      let containsTrack: boolean | null = null;
      let trackCheckNote: string | undefined;

      if (targetProvider === "spotify") {
        if (!getSpotifyConfig().configured) {
          throw new MusicProviderError({
            message: "Spotify platform credentials are not configured.",
            code: "PROVIDER_NOT_CONFIGURED",
            statusCode: 503,
            provider: "spotify",
          });
        }
        const looked = await lookupSpotifyResourceByUrl({ urlOrUri: check.url });
        playlistItem = looked.playlist;
        if (playlistItem && targetTrackInfo) {
          const checkRes = await checkSpotifyTrackInPlaylist({
            playlistId: playlistItem.externalPlaylistId,
            trackIdOrTitle: {
              trackId: targetTrackInfo.spotifyId,
              trackTitle: targetTrackInfo.title,
              artistName: targetTrackInfo.artistName,
            },
          });
          containsTrack = checkRes.found;
          trackCheckNote = checkRes.note;
        }
      } else if (targetProvider === "apple_music") {
        if (!getAppleMusicConfig().configured) {
          throw new MusicProviderError({
            message: "Apple Music developer credentials are not configured.",
            code: "PROVIDER_NOT_CONFIGURED",
            statusCode: 503,
            provider: "apple_music",
          });
        }
        const looked = await lookupAppleMusicByUrl({ url: check.url });
        playlistItem = looked.playlist;
        if (playlistItem && targetTrackInfo) {
          const checkRes = await checkAppleMusicTrackInPlaylist({
            playlistId: playlistItem.externalPlaylistId,
            storefront: amParsed?.storefront,
            trackIdOrTitle: {
              trackId: targetTrackInfo.appleId,
              trackTitle: targetTrackInfo.title,
            },
          });
          containsTrack = checkRes.found;
          trackCheckNote = checkRes.note;
        }
      } else {
        const looked = await lookupYouTubeResourceByUrl({
          url: check.url,
          accessToken: ytToken,
        });
        playlistItem = looked.playlist;
        if (playlistItem && targetTrackInfo) {
          const checkRes = await checkYouTubeVideoInPlaylist({
            playlistId: playlistItem.externalPlaylistId,
            videoId: targetTrackInfo.youtubeVideoId,
            accessToken: ytToken,
          });
          containsTrack = checkRes.found;
          trackCheckNote = checkRes.note;
        }
      }

      if (playlistItem) {
        results.push({
          ...playlistItem,
          relevanceReason: "Resolved from supplied playlist URL",
          matchedGenreOrKeyword: rawPlaylistUrl,
          containsTrack,
          trackCheckNote,
          disclaimer: PLAYLIST_DISCOVERY_DISCLAIMER,
        });
      }

      return {
        results,
        notices,
        disclaimer: PLAYLIST_DISCOVERY_DISCLAIMER,
      };
    }

    // 2) Public Playlist Search across enabled & configured providers
    const keyword = sanitizeText(
      params.query || params.genre || release?.genre || ctx.genres[0] || "independent music",
      80
    );
    const selectedProviders: MusicProviderId[] =
      params.provider && params.provider !== "all"
        ? [params.provider]
        : ["spotify", "apple_music", "youtube_music"];

    for (const provider of selectedProviders) {
      if (!isProviderEnabledAndConfigured(provider, cfg, Boolean(ytToken))) {
        notices.push({
          provider,
          message:
            provider === "youtube_music"
              ? "YouTube playlist search requires YOUTUBE_API_KEY (or a connected workspace YouTube account)."
              : `${provider} playlist search is disabled or unconfigured.`,
          code: "PROVIDER_NOT_CONFIGURED",
        });
        continue;
      }

      try {
        const plCacheKey = `pl_search:${provider}:${normalizeForMatch(keyword)}`;
        const searched = await withIntelCache(plCacheKey, async () => {
          if (provider === "spotify") {
            return await searchSpotifyPublicCatalog({ query: keyword, kind: "playlist" });
          }
          if (provider === "apple_music") {
            return await searchAppleMusicCatalog({ query: keyword, kind: "playlist" });
          }
          return await searchYouTubePublicCatalog({
            query: keyword,
            kind: "playlist",
            accessToken: ytToken,
            workspaceId: params.workspaceId,
          });
        });

        const subset = searched.value.slice(0, 5);
        for (let idx = 0; idx < subset.length; idx += 1) {
          const item = subset[idx];
          let containsTrack: boolean | null | undefined;
          let trackCheckNote: string | undefined;

          // When an explicit releaseId is provided, run live inclusion check on top 2 results per provider
          if (params.releaseId && targetTrackInfo && idx < 2) {
            if (provider === "spotify") {
              const chk = await checkSpotifyTrackInPlaylist({
                playlistId: item.externalId,
                trackIdOrTitle: {
                  trackId: targetTrackInfo.spotifyId,
                  trackTitle: targetTrackInfo.title,
                  artistName: targetTrackInfo.artistName,
                },
              });
              containsTrack = chk.found;
              trackCheckNote = chk.note;
            } else if (provider === "apple_music") {
              const chk = await checkAppleMusicTrackInPlaylist({
                playlistId: item.externalId,
                trackIdOrTitle: {
                  trackId: targetTrackInfo.appleId,
                  trackTitle: targetTrackInfo.title,
                },
              });
              containsTrack = chk.found;
              trackCheckNote = chk.note;
            } else {
              const chk = await checkYouTubeVideoInPlaylist({
                playlistId: item.externalId,
                videoId: targetTrackInfo.youtubeVideoId,
                accessToken: ytToken,
              });
              containsTrack = chk.found;
              trackCheckNote = chk.note;
            }
          }

          results.push({
            provider,
            externalPlaylistId: item.externalId,
            title: item.title,
            curatorName: item.artistName || `${provider} curator`,
            url: item.url,
            coverUrl: item.coverUrl,
            trackCount: item.trackCount,
            provenance: "provider_discovered" as const,
            relevanceReason: `Matched "${keyword}" on public ${provider.replace("_", " ")} search`,
            matchedGenreOrKeyword: keyword,
            ...(containsTrack !== undefined ? { containsTrack } : {}),
            ...(trackCheckNote ? { trackCheckNote } : {}),
            disclaimer: PLAYLIST_DISCOVERY_DISCLAIMER,
          });
        }
      } catch (err: any) {
        notices.push({
          provider,
          message: err?.message || `Failed to search ${provider} playlists.`,
          code: err instanceof MusicProviderError ? err.code : "UPSTREAM_ERROR",
        });
      }
    }

    db.recordMusicIntelligenceEvent({
      workspaceId: params.workspaceId,
      provider: "system",
      capability: "playlist_discovery",
      action: "discover_playlists",
      status: "info",
      message: `Discovered ${results.length} public platform playlist(s) for "${keyword}".`,
    });

    return {
      results: results.slice(0, 15),
      notices,
      disclaimer: PLAYLIST_DISCOVERY_DISCLAIMER,
    };
  },

  /**
   * Grounded promotion / EPK context helper.
   * Strictly omits Spotify API descriptive/catalog payloads from AI model prompts.
   */
  getGroundedPromotionContext(workspaceId: string, releaseId?: string) {
    const cfg = db.getMusicIntelligenceConfig();
    const identities = db
      .getMusicIntelligenceIdentities(workspaceId)
      .filter((i) => i.status === "artist_confirmed" || i.status === "admin_verified");
    const releases = db.getReleases(workspaceId).filter((r) => !r.archived);
    const release = releaseId
      ? releases.find((r) => r.id === releaseId)
      : releases.find((r) => r.status === "released") || releases[0];

    const verifiedDestinationUrls: Array<{ platform: string; url: string; status: string }> = [];
    if (release) {
      const links = extractReleaseLinksSnapshot(release);
      for (const platform of ["spotify", "appleMusic", "youtubeMusic"] as ReleaseDestinationPlatform[]) {
        const url = links[platform];
        if (!url) continue;
        const meta = release.destinationMetadata?.[platform];
        verifiedDestinationUrls.push({
          platform:
            platform === "spotify"
              ? "Spotify"
              : platform === "appleMusic"
              ? "Apple Music"
              : "YouTube Music",
          url,
          status:
            meta?.intelligenceStatus ||
            (meta?.verificationStatus === "verified" ? "verified" : "supplied"),
        });
      }
    }

    return {
      enabled: cfg.capabilities.epkPromotionContext,
      verifiedDestinationUrls,
      confirmedArtistProfiles: identities.map((i) => ({
        provider: i.provider,
        // Never emit Spotify API displayName into generative AI prompts; keep verified URL + KeedoHub name
        displayName:
          i.provider === "spotify"
            ? getWorkspaceArtistContext(workspaceId).primaryName
            : i.displayName,
        url: i.externalUrl,
      })),
      ...(release?.isrc ? { isrc: release.isrc } : {}),
      ...(release?.upc ? { upc: release.upc } : {}),
      spotifyComplianceNote: SPOTIFY_COMPLIANCE_NOTE,
    };
  },

  buildHomeIntelligenceCues(workspaceId: string) {
    const cfg = db.getMusicIntelligenceConfig();
    const identities = db.getMusicIntelligenceIdentities(workspaceId);
    const releases = db.getReleases(workspaceId).filter((r) => !r.archived);
    const cues: Array<{
      id: string;
      kind: "identity_review" | "link_attention" | "discovered_destination" | "playlist_match";
      title: string;
      summary: string;
      targetSection: "profile" | "releases" | "opportunities";
      releaseId?: string;
      provider?: MusicProviderId;
      tone: "amber" | "emerald" | "sky";
    }> = [];

    if (cfg.capabilities.artistMatching) {
      const needsReview = identities.find((i) => i.status === "needs_review" || i.status === "suggested");
      if (needsReview) {
        cues.push({
          id: `cue_id_${needsReview.provider}`,
          kind: "identity_review",
          title:
            needsReview.status === "needs_review"
              ? `Confirm your ${needsReview.provider.replace("_", " ")} artist match`
              : `Review detected ${needsReview.provider.replace("_", " ")} artist profile`,
          summary: `"${needsReview.displayName}" matched at ${needsReview.confidenceScore}% confidence. Confirm or flag in Artist DNA.`,
          targetSection: "profile",
          provider: needsReview.provider,
          tone: needsReview.status === "needs_review" ? "amber" : "sky",
        });
      }
    }

    if (cfg.capabilities.releaseVerification) {
      for (const rel of releases) {
        const metaEntries = Object.entries(rel.destinationMetadata || {});
        const badEntry = metaEntries.find(
          ([, m]) =>
            m?.intelligenceStatus === "mismatch" ||
            m?.intelligenceStatus === "unavailable" ||
            m?.verificationStatus === "mismatch"
        );
        if (badEntry) {
          cues.push({
            id: `cue_rel_bad_${rel.id}`,
            kind: "link_attention",
            title: `Check streaming links on "${rel.title}"`,
            summary: badEntry[1]?.mismatchReason || "One or more attached release URLs need verification.",
            targetSection: "releases",
            releaseId: rel.id,
            tone: "amber",
          });
          break;
        }
      }

      if (cues.length < 2) {
        const activeNoLinks = releases.find((r) => {
          const links = extractReleaseLinksSnapshot(r);
          return (
            (r.status === "released" || r.distributionStatus === "live") &&
            !links.spotify &&
            !links.appleMusic &&
            !links.youtubeMusic
          );
        });
        if (activeNoLinks) {
          cues.push({
            id: `cue_rel_missing_${activeNoLinks.id}`,
            kind: "discovered_destination",
            title: `Verify streaming destinations for "${activeNoLinks.title}"`,
            summary: "Run a quick check to find missing Spotify, Apple Music, and YouTube Music links for your release hub.",
            targetSection: "releases",
            releaseId: activeNoLinks.id,
            tone: "sky",
          });
        }
      }
    }

    return cues.slice(0, 2);
  },

  getWorkspaceSummary(workspaceId: string) {
    const config = db.getMusicIntelligenceConfig();
    return {
      capabilities: config.capabilities,
      platformReadiness: getPlatformLookupReadiness(config),
      identities: db.getMusicIntelligenceIdentities(workspaceId),
      homeCues: this.buildHomeIntelligenceCues(workspaceId),
      generatedAt: new Date().toISOString(),
    };
  },

  getAdminOverview() {
    const config = db.getMusicIntelligenceConfig();
    const identities = db.getMusicIntelligenceIdentities();
    const recentEvents = db.getMusicIntelligenceEvents(undefined, 80);

    const conflictQueue = identities
      .filter((i) => i.status === "needs_review" || i.status === "rejected" || i.status === "suggested")
      .slice(0, 40)
      .map((item) => {
        const ws = db.getWorkspaceById(item.workspaceId);
        const dna = db.getArtistDNA(item.workspaceId);
        return {
          ...item,
          workspaceName: ws?.name || item.workspaceId,
          artistStageName: dna?.preferences?.stageName || dna?.artistIdentity || ws?.name,
        };
      });

    return {
      config,
      providerCapabilities: getPlatformLookupReadiness(config).map((p) => ({
        provider: p.provider,
        displayName: p.displayName,
        publicLookupReady: p.publicLookupReady,
        mode: p.authModeLabel,
        restrictionNote: p.restrictionNote,
      })),
      conflictQueue,
      metrics: {
        totalIdentities: identities.length,
        confirmedOrVerified: identities.filter(
          (i) => i.status === "artist_confirmed" || i.status === "admin_verified"
        ).length,
        needsReviewCount: identities.filter((i) => i.status === "needs_review").length,
        rejectedCount: identities.filter((i) => i.status === "rejected").length,
        recentEventsCount: recentEvents.length,
        recentErrorsCount: recentEvents.filter((e) => e.status === "error").length,
        ...this.getCacheStats(),
      },
      recentEvents,
    };
  },
};

export { resolveAppleMusicUrl } from "./appleMusicProvider";
