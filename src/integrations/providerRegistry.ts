import {
  IntegrationCategory,
  IntegrationProviderDefinition,
  IntegrationProviderId,
} from '../types';

export interface CategoryMetadata {
  id: IntegrationCategory;
  name: string;
  tagline: string;
  description: string;
  badge: string;
}

export const INTEGRATION_CATEGORIES: CategoryMetadata[] = [
  {
    id: 'music_dsp',
    name: 'Connected Music',
    tagline: 'Spotify, Apple Music & YouTube Music',
    description:
      'Connect the three music platforms powering KeedoHub release destinations, catalogue verification, and fan playlist campaigns.',
    badge: 'OAuth & MusicKit',
  },
];

export const INTEGRATION_PROVIDERS: IntegrationProviderDefinition[] = [
  {
    id: 'spotify',
    name: 'Spotify',
    category: 'music_dsp',
    description:
      'Authorize via Spotify OAuth 2.0 (Authorization Code + PKCE) to verify artist/release catalogue links and manage release playlists.',
    icon: 'Radio',
    accentColor: '#1DB954',
    authType: 'oauth2',
    supportsAutoSync: true,
    targetEntities: ['release', 'campaign'],
    docUrl: 'https://developer.spotify.com/documentation/web-api',
    badge: 'OAuth 2.0 + PKCE',
    availableScopes: [
      {
        id: 'user-read-email',
        name: 'Account Verification',
        description: 'Verify the authorized Spotify account email and tier access.',
        isDefault: true,
      },
      {
        id: 'user-read-private',
        name: 'Profile Metadata',
        description: 'Read account display name, country market, and profile link.',
        isDefault: true,
      },
      {
        id: 'playlist-modify-public',
        name: 'Create Public Playlists',
        description: 'Create and update public release/fan playlists on your Spotify account.',
        isDefault: true,
      },
      {
        id: 'playlist-modify-private',
        name: 'Create Private Playlists',
        description: 'Create private campaign and promo staging playlists.',
        isDefault: true,
      },
      {
        id: 'user-top-read',
        name: 'Personal Listening Summary (Optional)',
        description: 'Read your own authorized Spotify top artists/tracks (not Spotify for Artists streams).',
        isDefault: false,
      },
    ],
    capabilitiesSummary: [
      'Server-side Authorization Code + PKCE token exchange & refresh',
      'Official catalogue search & release link verification',
      'User-initiated public/private playlist creation & item addition (/v1/me/playlists & /v1/playlists/{id}/items)',
    ],
    limitationsSummary: [
      'Does not grant private Spotify for Artists stream analytics or audio playback.',
      'Personal Development Mode apps require a Premium owner account and max 5 allowlisted Spotify accounts; SPOTIFY_PERSONAL_ALLOWLIST_EMAILS independently gates KeedoHub login emails.',
    ],
  },
  {
    id: 'apple_music',
    name: 'Apple Music',
    category: 'music_dsp',
    description:
      'Authorize via Apple MusicKit (server-signed ES256 Developer Token + user-granted Music User Token) for catalogue search and library playlists.',
    icon: 'Music',
    accentColor: '#FA243C',
    authType: 'musickit',
    supportsAutoSync: true,
    targetEntities: ['release', 'campaign'],
    docUrl: 'https://developer.apple.com/documentation/applemusicapi',
    badge: 'MusicKit + JWT',
    availableScopes: [
      {
        id: 'musickit-catalog-read',
        name: 'Apple Music Catalogue Lookup',
        description: 'Search official Apple Music albums, songs, and artist pages by storefront (uses server Developer Token).',
        isDefault: true,
      },
      {
        id: 'musickit-library-playlist',
        name: 'Library & Playlists',
        description: 'Create private playlists and add tracks inside the authorized Apple Music library (requires Music User Token).',
        isDefault: true,
      },
    ],
    capabilitiesSummary: [
      'Server-side ES256 Developer Token signing using your Apple private key',
      'Storefront-aware Apple Music catalogue search & official link resolution',
      'MusicKit JS web authorization storing Music User Token encrypted on the server for library playlists',
    ],
    limitationsSummary: [
      'Requires an Apple Developer Program MusicKit Key ID, Team ID, and .p8 private key.',
      'MusicKit storefront verification does NOT return Apple ID email, name, artist identity, Apple Music for Artists streams/payouts, recently played history, or audio playback.',
    ],
  },
  {
    id: 'youtube_music',
    name: 'YouTube (Data API v3)',
    category: 'music_dsp',
    description:
      'Connect via Google OAuth 2.0 + official YouTube Data API v3 for channel discovery, Music-category video matching, and YouTube playlists linked as music.youtube.com.',
    icon: 'Disc',
    accentColor: '#FF1E1E',
    authType: 'oauth2',
    supportsAutoSync: true,
    targetEntities: ['release', 'campaign'],
    docUrl: 'https://developers.google.com/youtube/v3',
    badge: 'YouTube Data API v3',
    availableScopes: [
      {
        id: 'https://www.googleapis.com/auth/youtube.force-ssl',
        name: 'Channel Read, Search & Playlist Management (SSL)',
        description: 'Minimum Google OAuth scope supporting channel reads, Music-category search, and creating public, unlisted, or private YouTube playlists over SSL.',
        isDefault: true,
      },
      {
        id: 'https://www.googleapis.com/auth/youtube.readonly',
        name: 'Read-Only Channel & Video Discovery (Optional)',
        description: 'Use instead of youtube.force-ssl when playlist creation is not required.',
        isDefault: false,
      },
    ],
    capabilitiesSummary: [
      'Google OAuth 2.0 authorization with refresh and upstream revocation support',
      'Official YouTube Data API v3 channel & Music-category video search returning youtube.com and music.youtube.com links',
      'User-initiated public, unlisted, or private playlist creation and video additions via YouTube Data API v3',
    ],
    limitationsSummary: [
      'There is NO official public YouTube Music API; KeedoHub uses YouTube Data API v3 only (no listening history, audio-only catalogue, Content ID, YouTube Music Analytics, or playback).',
      'Subject to Google Cloud YouTube Data API daily quota (10,000 units/day default; search.list = 100 units). Testing mode expires refresh tokens in 7 days.',
    ],
  },
];

export function getProviderById(id: IntegrationProviderId): IntegrationProviderDefinition | undefined {
  return INTEGRATION_PROVIDERS.find((p) => p.id === id);
}

export function getProvidersByCategory(category: IntegrationCategory): IntegrationProviderDefinition[] {
  return INTEGRATION_PROVIDERS.filter((p) => p.category === category);
}
