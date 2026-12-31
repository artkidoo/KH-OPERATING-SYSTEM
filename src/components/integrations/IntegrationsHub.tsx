import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Disc,
  ExternalLink,
  Link2,
  ListMusic,
  Lock,
  Music,
  Plus,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Unlink,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  ConnectedMusicCatalogItem,
  ConnectedMusicConnectionView,
  ConnectedMusicDashboardState,
  ConnectedMusicProviderReadiness,
  MusicProviderId,
  PlaylistPrivacyStatus,
  Release,
  ReleaseDestinationPlatform,
} from '../../types';
import { getProviderById } from '../../integrations/providerRegistry';

interface IntegrationsHubProps {
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onNavigateTab?: (tab: any, section?: any) => void;
}

declare global {
  interface Window {
    MusicKit?: {
      configure: (opts: {
        developerToken: string;
        app: { name: string; build: string };
      }) => Promise<any> | any;
      getInstance: () => {
        authorize: () => Promise<string>;
        storefrontId?: string;
        musicUserToken?: string;
      };
    };
  }
}

let musicKitScriptPromise: Promise<void> | null = null;
function loadAppleMusicKitScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('MusicKit requires a browser environment.'));
  }
  if (window.MusicKit) return Promise.resolve();
  if (musicKitScriptPromise) return musicKitScriptPromise;

  musicKitScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://js-cdn.music.apple.com/musickit/v3/musickit.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Apple MusicKit JS SDK.')),
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      musicKitScriptPromise = null;
      reject(new Error('Unable to load Apple MusicKit JS SDK from Apple CDN.'));
    };
    document.head.appendChild(script);
  });

  return musicKitScriptPromise;
}

function mapProviderToDestinationPlatform(provider: MusicProviderId): ReleaseDestinationPlatform {
  if (provider === 'apple_music') return 'appleMusic';
  if (provider === 'youtube_music') return 'youtubeMusic';
  return 'spotify';
}

export const IntegrationsHub: React.FC<IntegrationsHubProps> = ({
  onNotify = (_msg?: string, _type?: 'success' | 'error' | 'info') => {},
  onNavigateTab,
}) => {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.id || 'default_workspace';

  const [dashboard, setDashboard] = useState<ConnectedMusicDashboardState | null>(null);
  const [releases, setReleases] = useState<Release[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyProvider, setBusyProvider] = useState<MusicProviderId | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<MusicProviderId | null>(null);
  const [scopeModalProvider, setScopeModalProvider] = useState<MusicProviderId | null>(null);
  const [showEventsDrawer, setShowEventsDrawer] = useState(false);

  // Catalogue search & release attachment
  const [searchProvider, setSearchProvider] = useState<MusicProviderId>('spotify');
  const [searchKind, setSearchKind] = useState<'track' | 'album' | 'artist'>('track');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [catalogResults, setCatalogResults] = useState<ConnectedMusicCatalogItem[]>([]);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string>('');
  const [attachingItemId, setAttachingItemId] = useState<string | null>(null);

  // Playlist builder
  const [playlistProvider, setPlaylistProvider] = useState<MusicProviderId>('spotify');
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [playlistDescription, setPlaylistDescription] = useState('');
  const [playlistIsPublic, setPlaylistIsPublic] = useState(true);
  const [youtubePrivacyStatus, setYoutubePrivacyStatus] = useState<PlaylistPrivacyStatus>('unlisted');
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [createdPlaylistResult, setCreatedPlaylistResult] = useState<{
    provider: MusicProviderId;
    title: string;
    url?: string;
    addedCount: number;
  } | null>(null);

  const oauthTimerRef = useRef<number | null>(null);
  const oauthListenerRef = useRef<((e: MessageEvent) => void) | null>(null);

  const cleanupOAuthListeners = useCallback(() => {
    if (oauthTimerRef.current !== null) {
      window.clearInterval(oauthTimerRef.current);
      oauthTimerRef.current = null;
    }
    if (oauthListenerRef.current) {
      window.removeEventListener('message', oauthListenerRef.current);
      oauthListenerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cleanupOAuthListeners();
  }, [cleanupOAuthListeners]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [musicData, relRes] = await Promise.all([
        api.connectedMusic.getDashboard(workspaceId),
        api.releases.list(workspaceId).catch(() => ({ releases: [] as Release[] })),
      ]);
      setDashboard({
        providers: musicData.providers || [],
        connections: musicData.connections || [],
        events: musicData.events || [],
        entitlements: musicData.entitlements,
        archivedLegacyCount: musicData.archivedLegacyCount || 0,
      });
      const activeReleases = (relRes.releases || []).filter((r) => !r.archivedAt);
      setReleases(activeReleases);
      if (activeReleases.length > 0 && !selectedReleaseId) {
        setSelectedReleaseId(activeReleases[0].id);
      }

      const firstConnected = (musicData.connections || []).find((c) => c.status === 'connected');
      if (firstConnected) {
        setSearchProvider(firstConnected.provider);
        setPlaylistProvider(firstConnected.provider);
      }
    } catch (err: any) {
      onNotify(err?.message || 'Unable to load Connected Music status.', 'error');
    } finally {
      setLoading(false);
    }
  }, [workspaceId, onNotify, selectedReleaseId]);

  useEffect(() => {
    loadData();
  }, [workspaceId]);

  const connectionByProvider = useMemo(() => {
    const map = new Map<MusicProviderId, ConnectedMusicConnectionView>();
    (dashboard?.connections || []).forEach((conn) => map.set(conn.provider, conn));
    return map;
  }, [dashboard]);

  const connectedProviders = useMemo(() => {
    return (dashboard?.connections || []).filter((c) => c.status === 'connected');
  }, [dashboard]);

  const renderProviderIcon = (provider: MusicProviderId, size = 20) => {
    const color =
      provider === 'spotify' ? '#1DB954' : provider === 'apple_music' ? '#FA243C' : '#FF1E1E';
    if (provider === 'spotify') return <Radio size={size} style={{ color }} />;
    if (provider === 'apple_music') return <Music size={size} style={{ color }} />;
    return <Disc size={size} style={{ color }} />;
  };

  const handleOAuthConnect = async (provider: 'spotify' | 'youtube_music') => {
    cleanupOAuthListeners();
    setBusyProvider(provider);
    try {
      const start = await api.connectedMusic.startOAuth(workspaceId, provider);
      const popup = window.open(
        start.authorizeUrl,
        `keedohub_oauth_${provider}`,
        'width=540,height=720,menubar=no,toolbar=no,status=no'
      );

      if (!popup) {
        setBusyProvider(null);
        onNotify(
          'Popup blocked by browser. Please allow popups for this site and try connecting again.',
          'error'
        );
        return;
      }

      const handleMessage = async (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        if (event.source && event.source !== popup) return;
        const payload = event.data;
        if (!payload || payload.provider !== provider) return;

        if (payload.type === 'OAUTH_AUTH_SUCCESS') {
          cleanupOAuthListeners();
          setBusyProvider(null);
          onNotify(
            payload.message || `${provider === 'spotify' ? 'Spotify' : 'YouTube Music'} account connected.`,
            'success'
          );
          await loadData();
        } else if (payload.type === 'OAUTH_AUTH_ERROR') {
          cleanupOAuthListeners();
          setBusyProvider(null);
          onNotify(
            payload.message || payload.error || 'Authorization was not completed.',
            'error'
          );
          await loadData();
        }
      };

      oauthListenerRef.current = handleMessage;
      window.addEventListener('message', handleMessage);

      oauthTimerRef.current = window.setInterval(() => {
        if (popup.closed) {
          cleanupOAuthListeners();
          setBusyProvider(null);
          void loadData();
        }
      }, 500);
    } catch (err: any) {
      setBusyProvider(null);
      onNotify(err?.message || `Unable to start ${provider} authorization.`, 'error');
    }
  };

  const handleAppleMusicConnect = async () => {
    setBusyProvider('apple_music');
    try {
      const config = await api.connectedMusic.getAppleMusicKitConfig(workspaceId);
      await loadAppleMusicKitScript();
      if (!window.MusicKit) {
        throw new Error('Apple MusicKit JS failed to initialize in this browser.');
      }
      await window.MusicKit.configure({
        developerToken: config.developerToken,
        app: {
          name: config.appName || 'KeedoHub',
          build: '1.0.0',
        },
      });
      const instance = window.MusicKit.getInstance();
      const musicUserToken = await instance.authorize();
      if (!musicUserToken) {
        throw new Error('Apple Music authorization was cancelled or returned no Music User Token.');
      }
      await api.connectedMusic.completeAppleMusicKit(workspaceId, {
        musicUserToken,
        storefront: instance.storefrontId || config.storefront || 'us',
        developerTokenExpiresAt: config.expiresAt,
      });
      onNotify('Apple Music connected cleanly via MusicKit.', 'success');
      await loadData();
    } catch (err: any) {
      onNotify(
        err?.message ||
          'Apple MusicKit configuration or authorization could not complete.',
        'error'
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleVerify = async (provider: MusicProviderId) => {
    setBusyProvider(provider);
    try {
      const res = await api.connectedMusic.verify(workspaceId, provider);
      if (res.connection.status === 'connected') {
        onNotify(`${getProviderById(provider)?.name || provider} session verified.`, 'success');
      } else {
        onNotify(res.connection.lastErrorMessage || 'Connection requires re-authorization.', 'error');
      }
      await loadData();
    } catch (err: any) {
      onNotify(err?.message || 'Verification failed.', 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  const handleDisconnect = async (provider: MusicProviderId) => {
    setBusyProvider(provider);
    try {
      await api.connectedMusic.disconnect(workspaceId, provider);
      setConfirmDisconnect(null);
      onNotify(`${getProviderById(provider)?.name || provider} disconnected.`, 'info');
      await loadData();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to disconnect provider.', 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  const handleCatalogSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      onNotify('Enter a track, album, or artist name to look up.', 'error');
      return;
    }
    setSearching(true);
    try {
      const res = await api.connectedMusic.searchCatalog(
        workspaceId,
        searchProvider,
        searchQuery.trim(),
        searchKind
      );
      setCatalogResults(res.items || []);
      if ((res.items || []).length === 0) {
        onNotify('No official catalogue matches returned for that query.', 'info');
      }
    } catch (err: any) {
      onNotify(err?.message || 'Catalogue search failed.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleAttachCatalogResult = async (item: ConnectedMusicCatalogItem) => {
    if (!selectedReleaseId) {
      onNotify('Create or select a release before attaching destination links.', 'error');
      return;
    }
    setAttachingItemId(item.externalId);
    try {
      const platform = mapProviderToDestinationPlatform(item.provider);
      await api.connectedMusic.attachReleaseDestination(workspaceId, selectedReleaseId, {
        platform,
        url: item.url,
        source: 'provider_verified',
        externalId: item.externalId,
        titleMatched: `${item.title} — ${item.artistName}`,
      });
      onNotify(`Attached verified link to release.`, 'success');
      await loadData();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to attach release destination.', 'error');
    } finally {
      setAttachingItemId(null);
    }
  };

  const togglePlaylistItem = (id: string) => {
    setSelectedTrackIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistTitle.trim()) {
      onNotify('Enter a playlist title.', 'error');
      return;
    }
    setCreatingPlaylist(true);
    try {
      const resolvedPrivacy: PlaylistPrivacyStatus =
        playlistProvider === 'youtube_music'
          ? youtubePrivacyStatus
          : playlistProvider === 'apple_music'
          ? 'private'
          : playlistIsPublic
          ? 'public'
          : 'private';
      const res = await api.connectedMusic.createPlaylist(workspaceId, playlistProvider, {
        title: playlistTitle.trim(),
        description: playlistDescription.trim() || undefined,
        isPublic: resolvedPrivacy === 'public',
        privacyStatus: resolvedPrivacy,
        itemIds: selectedTrackIds.length > 0 ? selectedTrackIds : undefined,
      });
      setCreatedPlaylistResult({
        provider: res.playlist.provider,
        title: res.playlist.title,
        url: res.playlist.url,
        addedCount: res.playlist.addedCount,
      });
      setPlaylistTitle('');
      setPlaylistDescription('');
      setSelectedTrackIds([]);
      onNotify(`Created playlist "${res.playlist.title}".`, 'success');
      await loadData();
    } catch (err: any) {
      onNotify(err?.message || 'Playlist creation failed.', 'error');
    } finally {
      setCreatingPlaylist(false);
    }
  };

  const getStatusBadge = (
    conn: ConnectedMusicConnectionView | undefined,
    readiness: ConnectedMusicProviderReadiness
  ) => {
    if (!readiness.configured && (!conn || conn.status === 'disconnected')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/25">
          <AlertTriangle size={11} />
          Not Configured
        </span>
      );
    }
    if (!conn || conn.status === 'disconnected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bento-elevated)] text-[var(--bento-muted)] border border-[var(--bento-border)]">
          Ready to Connect
        </span>
      );
    }
    if (conn.status === 'connected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 size={11} />
          Connected
        </span>
      );
    }
    if (conn.status === 'expired' || conn.status === 'revoked') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
          <AlertTriangle size={11} />
          Reconnect Required
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-red-500/15 text-red-400 border border-red-500/30">
        <AlertTriangle size={11} />
        Connection Attention
      </span>
    );
  };

  const inspectProviderDef = scopeModalProvider ? getProviderById(scopeModalProvider) : null;
  const inspectProviderReadiness = scopeModalProvider
    ? dashboard?.providers.find((p) => p.provider === scopeModalProvider)
    : null;
  const inspectProviderConn = scopeModalProvider ? connectionByProvider.get(scopeModalProvider) : undefined;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="bento-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md text-[11px] font-mono uppercase tracking-wider bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)]">
              <Radio size={13} />
              <span>RELEASE → CREATE → PROMOTE → DISCOVER → GROW</span>
            </div>
            <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-[var(--bento-text)]">
              Connected Music
            </h1>
            <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
              Connect your official Spotify, Apple Music, and YouTube (Data API v3) accounts to verify release links,
              search catalogues, and build fan playlists. Connections are scoped to this artist workspace and require
              your own platform consent. Every KeedoHub release workflow still operates cleanly with zero connected accounts.
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] p-4 sm:p-5 flex flex-col gap-3 min-w-[290px]">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--bento-muted)]">
              <span>Connected Platforms</span>
              <span className="font-bold text-[var(--bento-text)]">
                {connectedProviders.length} / 3 active
              </span>
            </div>

            {dashboard?.entitlements && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--bento-muted)]">Monthly Playlist Pushes</span>
                <span className="font-mono font-semibold text-[var(--bento-text)]">
                  {dashboard.entitlements.monthlyPlaylistPushLimit === null
                    ? `${dashboard.entitlements.monthlyPlaylistPushesUsed} / Unlimited (Pro)`
                    : `${dashboard.entitlements.monthlyPlaylistPushesUsed} / ${dashboard.entitlements.monthlyPlaylistPushLimit} (Free)`}
                </span>
              </div>
            )}

            <div className="pt-2 border-t border-[var(--bento-border)] flex items-center justify-between text-xs">
              <button
                id="btn-view-music-events"
                type="button"
                onClick={() => setShowEventsDrawer(true)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Clock size={13} />
                <span>Activity Log</span>
                <span className="px-1.5 py-0.5 rounded bg-[var(--bento-card)] border border-[var(--bento-border)] text-[10px] font-mono">
                  {dashboard?.events.length || 0}
                </span>
              </button>
              <button
                id="btn-refresh-connected-music"
                type="button"
                onClick={loadData}
                disabled={loading}
                className="text-[var(--accent-pill-text)] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>

        {/* Manual-first reassurance & quick links */}
        <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-start gap-2.5 text-[var(--bento-muted)]">
            <ShieldCheck size={16} className="text-emerald-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-[var(--bento-text)]">Zero-lock-in guarantee:</strong> Tokens are encrypted with AES-256-GCM on the server, never exposed to your browser or AI models, and manual release links always work even with 0 streaming accounts connected.
            </span>
          </div>
          {onNavigateTab && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateTab('command-center', 'releases')}
                className="px-3 py-1.5 rounded-lg bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[var(--bento-text)] font-semibold transition-colors cursor-pointer"
              >
                Releases
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('command-center', 'growth')}
                className="px-3 py-1.5 rounded-lg bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[var(--bento-text)] font-semibold transition-colors cursor-pointer"
              >
                Growth Hub
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3 Music Platform Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {(dashboard?.providers || []).map((readiness) => {
          const providerId = readiness.provider;
          const providerDef = getProviderById(providerId);
          const conn = connectionByProvider.get(providerId);
          const isConnected = conn?.status === 'connected';
          const isBusy = busyProvider === providerId;

          return (
            <div
              key={providerId}
              id={`card-provider-${providerId}`}
              className="bento-card p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center border"
                      style={{
                        backgroundColor: `${providerDef?.accentColor || '#FF1E1E'}15`,
                        borderColor: `${providerDef?.accentColor || '#FF1E1E'}40`,
                      }}
                    >
                      {renderProviderIcon(providerId, 22)}
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[var(--bento-text)] tracking-tight">
                        {readiness.displayName}
                      </h2>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--bento-muted)]">
                        <span>{providerDef?.badge}</span>
                        {readiness.tierMode && (
                          <span className="px-1.5 py-0.2 rounded bg-[var(--bento-elevated)] border border-[var(--bento-border)] font-mono text-[10px]">
                            {readiness.tierMode === 'business' ? 'Business Tier' : 'Personal Dev Mode'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {getStatusBadge(conn, readiness)}
                </div>

                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  {providerDef?.description}
                </p>

                {/* Honest disclosure box */}
                <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3 text-[11px] text-[var(--bento-muted)] leading-relaxed">
                  {readiness.honestDisclosure}
                </div>

                {/* Compact honest feature matrix */}
                {readiness.featureSupport && (
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <div className="rounded-lg bg-[var(--bento-bg)] border border-[var(--bento-border)] px-2 py-1 flex items-center justify-between">
                      <span className="text-[var(--bento-muted)]">Catalogue Search</span>
                      <span className={readiness.featureSupport.catalogueSearch ? 'text-emerald-400 font-semibold' : 'text-[var(--bento-muted)]'}>
                        {readiness.featureSupport.catalogueSearch ? 'Supported' : 'No'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--bento-bg)] border border-[var(--bento-border)] px-2 py-1 flex items-center justify-between">
                      <span className="text-[var(--bento-muted)]">
                        {providerId === 'youtube_music' ? 'Channel Read' : 'Profile Read'}
                      </span>
                      <span className={readiness.featureSupport.profileOrChannelRead ? 'text-emerald-400 font-semibold' : 'text-[var(--bento-muted)]'}>
                        {readiness.featureSupport.profileOrChannelRead ? 'Supported' : 'Storefront only'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--bento-bg)] border border-[var(--bento-border)] px-2 py-1 flex items-center justify-between">
                      <span className="text-[var(--bento-muted)]">Playlist Write</span>
                      <span className={readiness.featureSupport.playlistWrite ? 'text-emerald-400 font-semibold' : 'text-[var(--bento-muted)]'}>
                        {readiness.featureSupport.playlistWrite ? 'Supported' : 'No'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--bento-bg)] border border-[var(--bento-border)] px-2 py-1 flex items-center justify-between">
                      <span className="text-[var(--bento-muted)]">Playback</span>
                      <span className="text-[var(--bento-muted)] font-semibold">Not supported</span>
                    </div>
                  </div>
                )}

                {!readiness.configured && readiness.missingEnvVars.length > 0 && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-[11px] text-amber-300">
                    Missing server configuration: {readiness.missingEnvVars.join(', ')}
                  </div>
                )}

                {isConnected && conn && (
                  <div className="rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] p-3 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--bento-muted)]">Authorized Account</span>
                      <span className="font-semibold text-[var(--bento-text)] truncate max-w-[160px]">
                        {conn.accountDisplayName || conn.accountHandle || conn.externalAccountId || 'Connected'}
                      </span>
                    </div>
                    {conn.countryOrStorefront && (
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--bento-muted)]">
                          {providerId === 'apple_music' ? 'Verified Storefront' : 'Region / Storefront'}
                        </span>
                        <span className="font-mono uppercase text-[var(--bento-text)]">
                          {conn.countryOrStorefront}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--bento-muted)]">Granted Scopes</span>
                      <span className="font-mono text-[var(--bento-text)]">
                        {conn.grantedScopes.length}
                      </span>
                    </div>
                    {conn.externalProfileUrl && (
                      <div className="pt-1 flex justify-end">
                        <a
                          href={conn.externalProfileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--accent-pill-text)] hover:underline"
                        >
                          <span>Open Profile</span>
                          <ExternalLink size={11} />
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {conn?.lastErrorMessage && conn.status !== 'connected' && conn.status !== 'disconnected' && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-2.5 text-[11px] text-red-300">
                    {conn.lastErrorMessage}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--bento-border)] space-y-2">
                {confirmDisconnect === providerId ? (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-red-200">Disconnect {readiness.displayName}?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDisconnect(null)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bento-card)] border border-[var(--bento-border)] text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDisconnect(providerId)}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    {isConnected ? (
                      <>
                        <button
                          id={`btn-verify-${providerId}`}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleVerify(providerId)}
                          className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[var(--bento-text)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw size={13} className={isBusy ? 'animate-spin' : ''} />
                          <span>Verify</span>
                        </button>
                        <button
                          id={`btn-disconnect-${providerId}`}
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDisconnect(providerId)}
                          className="py-2 px-3 rounded-xl text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Unlink size={13} />
                          <span>Disconnect</span>
                        </button>
                      </>
                    ) : (
                      <button
                        id={`btn-connect-${providerId}`}
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          providerId === 'apple_music'
                            ? handleAppleMusicConnect()
                            : handleOAuthConnect(providerId)
                        }
                        className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold bg-theme-accent text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isBusy && <RefreshCw size={13} className="animate-spin" />}
                        <span>
                          {providerId === 'apple_music'
                            ? 'Authorize Apple MusicKit'
                            : `Connect ${readiness.displayName}`}
                        </span>
                        <ArrowRight size={13} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setScopeModalProvider(providerId)}
                      title="Scopes & Platform Limitations"
                      aria-label={`${readiness.displayName} scopes and platform limitations`}
                      className="min-h-10 py-2 px-3 rounded-xl text-xs bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                    >
                      <Lock size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Catalogue Search & Release Attach + Playlist Campaign Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Catalogue Search & Attach to Release */}
        <div className="lg:col-span-7 bento-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
                <Search size={16} className="text-[var(--accent-pill-text)]" />
                <span>Catalogue Lookup & Release Link Attach</span>
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Search official tracks, albums, or artist profiles on a connected platform and attach verified links directly to your release.
              </p>
            </div>
          </div>

          <form onSubmit={handleCatalogSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={searchProvider}
              onChange={(e) => setSearchProvider(e.target.value as MusicProviderId)}
              className="sm:col-span-3 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3 py-2 text-xs text-[var(--bento-text)]"
            >
              <option value="spotify">Spotify</option>
              <option value="apple_music">Apple Music</option>
              <option value="youtube_music">YouTube (Data API v3)</option>
            </select>
            <select
              value={searchKind}
              onChange={(e) => setSearchKind(e.target.value as 'track' | 'album' | 'artist')}
              className="sm:col-span-2 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3 py-2 text-xs text-[var(--bento-text)]"
            >
              <option value="track">Track</option>
              <option value="album">Album</option>
              <option value="artist">Artist</option>
            </select>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search artist, single, or album..."
              className="sm:col-span-5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)]"
            />
            <button
              type="submit"
              disabled={searching}
              className="sm:col-span-2 py-2 px-3 rounded-xl text-xs font-bold bg-theme-accent text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {searching ? <RefreshCw size={13} className="animate-spin" /> : <Search size={13} />}
              <span>Search</span>
            </button>
          </form>

          {releases.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--bento-muted)] shrink-0">Target Release:</span>
              <select
                value={selectedReleaseId}
                onChange={(e) => setSelectedReleaseId(e.target.value)}
                className="flex-1 bg-[var(--bento-bg)] border border-[var(--bento-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
              >
                {releases.map((rel) => (
                  <option key={rel.id} value={rel.id}>
                    {rel.title} ({rel.releaseType})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {catalogResults.length === 0 ? (
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-6 text-center text-xs text-[var(--bento-muted)]">
                Connect a platform above and run a catalogue search to attach official DSP destination links without guessing URLs.
              </div>
            ) : (
              catalogResults.map((item) => {
                const isSelectedForPlaylist = selectedTrackIds.includes(item.externalId);
                return (
                  <div
                    key={`${item.provider}-${item.externalId}`}
                    className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.coverUrl ? (
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          className="w-10 h-10 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center shrink-0">
                          {renderProviderIcon(item.provider, 16)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--bento-text)] truncate">{item.title}</div>
                        <div className="text-[11px] text-[var(--bento-muted)] truncate">
                          {item.artistName} · {item.kind}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePlaylistItem(item.externalId)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          isSelectedForPlaylist
                            ? 'bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)]'
                            : 'bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]'
                        }`}
                      >
                        {isSelectedForPlaylist ? 'In Playlist Draft' : '+ Playlist'}
                      </button>
                      <button
                        type="button"
                        disabled={attachingItemId === item.externalId || !selectedReleaseId}
                        onClick={() => handleAttachCatalogResult(item)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-theme-accent text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Link2 size={11} />
                        <span>{attachingItemId === item.externalId ? 'Saving...' : 'Attach'}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Playlist Campaign Builder */}
        <div className="lg:col-span-5 bento-card p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
              <ListMusic size={16} className="text-[var(--accent-pill-text)]" />
              <span>Playlist Campaign Builder</span>
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Create a fan or promo playlist directly on your connected Spotify, Apple Music, or YouTube account.
            </p>
          </div>

          <form onSubmit={handleCreatePlaylist} className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-[var(--bento-text)] block">Target Platform</label>
              <select
                value={playlistProvider}
                onChange={(e) => setPlaylistProvider(e.target.value as MusicProviderId)}
                className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="spotify">Spotify</option>
                <option value="apple_music">Apple Music</option>
                <option value="youtube_music">YouTube (Data API v3)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[var(--bento-text)] block">Playlist Title</label>
              <input
                type="text"
                required
                value={playlistTitle}
                onChange={(e) => setPlaylistTitle(e.target.value)}
                placeholder="e.g. Late Night Afro-Soul Rotation"
                className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[var(--bento-text)] block">Description</label>
              <textarea
                rows={2}
                value={playlistDescription}
                onChange={(e) => setPlaylistDescription(e.target.value)}
                placeholder="Curated release listening companions..."
                className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)]"
              />
            </div>

            {playlistProvider === 'youtube_music' ? (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[var(--bento-text)]">YouTube Playlist Visibility</label>
                  <span className="font-mono text-[11px] text-[var(--bento-muted)]">
                    {selectedTrackIds.length} queued item(s)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { value: 'public', label: 'Public' },
                    { value: 'unlisted', label: 'Unlisted' },
                    { value: 'private', label: 'Private' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setYoutubePrivacyStatus(opt.value)}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        youtubePrivacyStatus === opt.value
                          ? 'bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)]'
                          : 'bg-[var(--bento-bg)] text-[var(--bento-muted)] border-[var(--bento-border)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[var(--bento-muted)] leading-relaxed">
                  Public playlists appear in search. Unlisted playlists are accessible only via direct link. Private playlists are visible only to your authorized YouTube channel.
                </p>
              </div>
            ) : playlistProvider === 'apple_music' ? (
              <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--bento-muted)]">
                <span>Created in your private Apple Music library (Apple API limit).</span>
                <span className="font-mono shrink-0">{selectedTrackIds.length} queued</span>
              </div>
            ) : (
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-[var(--bento-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={playlistIsPublic}
                    onChange={(e) => setPlaylistIsPublic(e.target.checked)}
                  />
                  <span>Public playlist</span>
                </label>
                <span className="font-mono text-[11px] text-[var(--bento-muted)]">
                  {selectedTrackIds.length} queued track(s)
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={creatingPlaylist}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-theme-accent text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {creatingPlaylist ? <RefreshCw size={13} className="animate-spin" /> : <Plus size={13} />}
              <span>Create Official Playlist</span>
            </button>
          </form>

          {createdPlaylistResult && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs space-y-1">
              <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                <Sparkles size={13} />
                <span>Playlist Created: {createdPlaylistResult.title}</span>
              </div>
              <div className="text-[11px] text-[var(--bento-muted)]">
                Added {createdPlaylistResult.addedCount} track(s).
              </div>
              {createdPlaylistResult.url && (
                <a
                  href={createdPlaylistResult.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:underline font-semibold"
                >
                  <span>Open Playlist</span>
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal: Scopes & Platform Transparency */}
      {scopeModalProvider && inspectProviderDef && inspectProviderReadiness && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="relative w-full max-w-lg bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto text-[var(--bento-text)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-muted)]">
                  Scope Transparency & Platform Constraints
                </span>
                <h3 className="text-lg font-bold">{inspectProviderDef.name}</h3>
              </div>
              <button
                type="button"
                aria-label="Close scopes modal"
                onClick={() => setScopeModalProvider(null)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] p-1.5 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold">Requested Scopes</div>
              <div className="space-y-2">
                {inspectProviderDef.availableScopes.map((scope) => {
                  const granted = inspectProviderConn?.grantedScopes?.includes(scope.id);
                  return (
                    <div
                      key={scope.id}
                      className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3 text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{scope.name}</span>
                        <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                          {granted ? 'Granted' : scope.isDefault ? 'Default' : 'Optional'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--bento-muted)]">{scope.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="font-bold">Official Platform Limitations</div>
              <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--bento-muted)]">
                {inspectProviderReadiness.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>

            {inspectProviderReadiness.redirectUri && (
              <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3 text-[11px] space-y-1">
                <div className="font-semibold text-[var(--bento-muted)]">Registered Callback URI</div>
                <div className="font-mono break-all text-[var(--bento-text)]">
                  {inspectProviderReadiness.redirectUri}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Activity Events */}
      {showEventsDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col text-[var(--bento-text)]">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
              <div>
                <h3 className="text-lg font-bold">Connected Music Activity Log</h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  Recent authorization, verification, playlist, and link attachment events.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close activity log"
                onClick={() => setShowEventsDrawer(false)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] p-1.5 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {(dashboard?.events || []).length === 0 ? (
                <div className="text-center py-10 text-xs text-[var(--bento-muted)]">
                  No Connected Music activity recorded yet.
                </div>
              ) : (
                (dashboard?.events || []).map((evt) => (
                  <div
                    key={evt.id}
                    className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {evt.provider} · {evt.action}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                        {new Date(evt.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)]">{evt.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
