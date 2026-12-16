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
      'User-initiated public/private playlist creation & track addition',
    ],
    limitationsSummary: [
      'Does not grant private Spotify for Artists stream analytics.',
      'Personal Development Mode apps are limited to up to 5 allowlisted accounts; public rollout requires Spotify Business quota approval.',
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
        description: 'Search official Apple Music albums, songs, and artist pages by storefront.',
        isDefault: true,
      },
      {
        id: 'musickit-library-playlist',
        name: 'Library & Playlists',
        description: 'Create playlists and add tracks inside the authorized Apple Music library.',
        isDefault: true,
      },
      {
        id: 'musickit-recent-played',
        name: 'Recently Played (Authorized User)',
        description: 'Read recently played Apple Music tracks when Music User Token is authorized.',
        isDefault: false,
      },
    ],
    capabilitiesSummary: [
      'Server-side ES256 Developer Token signing using your Apple private key',
      'MusicKit JS web authorization storing Music User Token securely on the server',
      'Storefront-aware Apple Music catalogue search & official link resolution',
    ],
    limitationsSummary: [
      'Requires an Apple Developer Program MusicKit Key ID, Team ID, and .p8 private key.',
      'User library and recently played endpoints require active Apple Music authorization; does not import Apple Music for Artists payout/stream reports.',
    ],
  },
  {
    id: 'youtube_music',
    name: 'YouTube Music',
    category: 'music_dsp',
    description:
      'Connect via Google OAuth 2.0 + official YouTube Data API v3 for channel discovery, official release link matching, and YouTube playlists.',
    icon: 'Disc',
    accentColor: '#FF1E1E',
    authType: 'oauth2',
    supportsAutoSync: true,
    targetEntities: ['release', 'campaign'],
    docUrl: 'https://developers.google.com/youtube/v3',
    badge: 'YouTube Data API v3',
    availableScopes: [
      {
        id: 'https://www.googleapis.com/auth/youtube.readonly',
        name: 'YouTube Channel & Video Discovery',
        description: 'Read your YouTube channel identity and search official videos/releases.',
        isDefault: true,
      },
      {
        id: 'https://www.googleapis.com/auth/youtube',
        name: 'Manage YouTube Playlists',
        description: 'Create user-initiated YouTube / YouTube Music playlists and add release videos.',
        isDefault: true,
      },
    ],
    capabilitiesSummary: [
      'Google OAuth 2.0 authorization with refresh and revocation support',
      'Official YouTube channel & video search returning both youtube.com and music.youtube.com destination links',
      'User-initiated playlist creation and video additions via YouTube Data API v3',
    ],
    limitationsSummary: [
      'No official public YouTube Music listening-history or private YouTube Music Analytics API exists; KeedoHub uses official YouTube Data API v3 only.',
      'Subject to Google project YouTube Data API daily quota (manual destination links always remain available as fallback).',
    ],
  },
];

export function getProviderById(id: IntegrationProviderId): IntegrationProviderDefinition | undefined {
  return INTEGRATION_PROVIDERS.find((p) => p.id === id);
}

export function getProvidersByCategory(category: IntegrationCategory): IntegrationProviderDefinition[] {
  return INTEGRATION_PROVIDERS.filter((p) => p.category === category);
}
