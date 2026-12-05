import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Radio,
  HardDrive,
  ShieldCheck,
  Zap,
  Lock,
  Activity,
  ArrowRight,
  X,
  Clock,
  BarChart3,
  CreditCard,
  Mail,
  Share2,
  Music,
  Youtube,
  Globe,
  FolderArchive,
  Cloud,
  Send,
  Smartphone,
  PieChart,
  Coins,
  Wallet,
  Headphones,
  Disc,
  Twitter,
  Linkedin,
  Instagram,
  Sliders,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  IntegrationCategory,
  IntegrationConnection,
  IntegrationProviderDefinition,
  IntegrationProviderId,
  IntegrationSyncLog,
  IntegrationsHealthOverview,
} from '../../types';
import {
  INTEGRATION_CATEGORIES,
  INTEGRATION_PROVIDERS,
  getProviderById,
} from '../../integrations/providerRegistry';
import {
  integrationService,
  type IntegrationServerCapabilities,
} from '../../integrations/integrationService';

interface IntegrationsHubProps {
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onNavigateTab?: (tab: any) => void;
}

export const IntegrationsHub: React.FC<IntegrationsHubProps> = ({
  onNotify = (_msg?: string, _type?: 'success' | 'error' | 'info') => {},
}) => {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.id || 'default_workspace';

  const [connections, setConnections] = useState<IntegrationConnection[]>([]);
  const [syncLogs, setSyncLogs] = useState<IntegrationSyncLog[]>([]);
  const [health, setHealth] = useState<IntegrationsHealthOverview | null>(null);
  const [capabilities, setCapabilities] = useState<IntegrationServerCapabilities | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<IntegrationCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Panels
  const [activeModalProvider, setActiveModalProvider] = useState<IntegrationProviderDefinition | null>(null);
  const [inspectingConnection, setInspectingConnection] = useState<IntegrationConnection | null>(null);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [diagnosticResult, setDiagnosticResult] = useState<{
    healthy: boolean;
    requiresExternalCredentials?: boolean;
    latencyMs: number;
    message: string;
    checkedAt: string;
  } | null>(null);

  // Connect form state
  const [connectIdentifier, setConnectIdentifier] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>([]);
  const [connectFrequency, setConnectFrequency] = useState<'manual' | 'hourly' | 'daily' | 'realtime'>('manual');
  const [connectEnvironment, setConnectEnvironment] = useState<'production' | 'sandbox'>('production');
  const [connectingSubmitting, setConnectingSubmitting] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const state = await integrationService.fetchWorkspaceState(workspaceId);
      setConnections(state.connections);
      setSyncLogs(state.logs);
      setHealth(state.health);
      setCapabilities(state.capabilities);
    } catch (err) {
      console.error('[IntegrationsHub] Failed to load data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [workspaceId]);

  const renderProviderIcon = (iconName: string, size = 20, color?: string) => {
    const props = { size, style: color ? { color } : undefined, className: 'shrink-0' };
    switch (iconName) {
      case 'Youtube':
        return <Youtube {...props} />;
      case 'Instagram':
        return <Instagram {...props} />;
      case 'Share2':
        return <Share2 {...props} />;
      case 'Globe':
        return <Globe {...props} />;
      case 'Twitter':
        return <Twitter {...props} />;
      case 'Linkedin':
        return <Linkedin {...props} />;
      case 'Radio':
        return <Radio {...props} />;
      case 'Music':
        return <Music {...props} />;
      case 'Headphones':
        return <Headphones {...props} />;
      case 'Disc':
        return <Disc {...props} />;
      case 'HardDrive':
        return <HardDrive {...props} />;
      case 'FolderArchive':
        return <FolderArchive {...props} />;
      case 'Cloud':
        return <Cloud {...props} />;
      case 'Mail':
        return <Mail {...props} />;
      case 'Send':
        return <Send {...props} />;
      case 'Smartphone':
        return <Smartphone {...props} />;
      case 'BarChart3':
        return <BarChart3 {...props} />;
      case 'PieChart':
        return <PieChart {...props} />;
      case 'Activity':
        return <Activity {...props} />;
      case 'CreditCard':
        return <CreditCard {...props} />;
      case 'Coins':
        return <Coins {...props} />;
      case 'Wallet':
        return <Wallet {...props} />;
      case 'ShieldCheck':
        return <ShieldCheck {...props} />;
      default:
        return <Zap {...props} />;
    }
  };

  const filteredProviders = useMemo(() => {
    return INTEGRATION_PROVIDERS.filter((provider) => {
      const matchCategory = selectedCategory === 'all' || provider.category === selectedCategory;
      const matchSearch =
        searchQuery === '' ||
        provider.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        provider.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        provider.badge?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [selectedCategory, searchQuery]);

  const connectionByProviderId = useMemo(() => {
    const map = new Map<string, IntegrationConnection>();
    connections.forEach((c) => {
      map.set(c.providerId, c);
    });
    return map;
  }, [connections]);

  const handleOpenConnectModal = (provider: IntegrationProviderDefinition) => {
    setActiveModalProvider(provider);
    setConnectIdentifier('');
    setSelectedScopes(provider.availableScopes.filter((s) => s.isDefault).map((s) => s.id));
    setConnectFrequency('manual');
    setConnectEnvironment('production');
  };

  const handleSubmitConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalProvider) return;
    if (!connectIdentifier.trim()) {
      onNotify('Please specify an account identifier or handle.', 'error');
      return;
    }

    try {
      setConnectingSubmitting(true);
      await integrationService.connectProvider({
        workspaceId,
        providerId: activeModalProvider.id,
        accountIdentifier: connectIdentifier,
        grantedScopes: selectedScopes,
        syncFrequency: connectFrequency,
        environment: connectEnvironment,
      });

      onNotify(
        `${activeModalProvider.name} metadata saved. External OAuth/API credentials are required before live sync.`,
        'info'
      );
      setActiveModalProvider(null);
      await loadData();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save connector metadata', 'error');
    } finally {
      setConnectingSubmitting(false);
    }
  };

  const handleDisconnect = async (connectionId: string, providerName: string) => {
    try {
      await integrationService.disconnectProvider(workspaceId, connectionId);
      onNotify(`${providerName} connector disabled.`, 'info');
      setConfirmDisconnectId(null);
      setInspectingConnection(null);
      await loadData();
    } catch {
      onNotify('Failed to disable connector', 'error');
    }
  };

  const handleReconnect = async (connectionId: string, providerName: string) => {
    try {
      const updated = await integrationService.reconnectProvider(workspaceId, connectionId);
      onNotify(`${providerName} metadata record re-enabled.`, 'info');
      if (inspectingConnection && inspectingConnection.id === connectionId) {
        setInspectingConnection(updated);
      }
      await loadData();
    } catch {
      onNotify('Failed to re-enable connector metadata', 'error');
    }
  };

  const handleTestConnection = async (connectionId: string) => {
    try {
      setTestingId(connectionId);
      setDiagnosticResult(null);
      const res = await integrationService.testConnection(workspaceId, connectionId);
      setDiagnosticResult(res);
      onNotify(
        res.healthy ? 'Handshake check succeeded.' : 'External provider credentials required for live handshake.',
        res.healthy ? 'success' : 'info'
      );
    } catch {
      onNotify('Failed to execute diagnostic check', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleSyncNow = async (connectionId: string, providerName: string) => {
    try {
      setSyncingId(connectionId);
      const res = await integrationService.syncNow(workspaceId, connectionId);
      onNotify(res.message || `${providerName} sync unavailable without external credentials.`, res.success ? 'success' : 'info');
      await loadData();
    } catch (err: any) {
      onNotify(err.message || 'Sync operation failed', 'error');
    } finally {
      setSyncingId(null);
    }
  };

  const readinessScore = health?.launchReadinessScore ?? 0;
  const activeCount = health?.activeConnected ?? 0;
  const metadataSavedCount = connections.filter((c) => c.status === 'configuring').length;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fadeIn">
      {/* Header Bento Banner */}
      <div className="bento-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wide bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)]">
              <ShieldCheck size={14} />
              <span>WORKSPACE CONNECTIONS & RUNTIME STATUS</span>
            </div>
            <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold tracking-tight text-[var(--bento-text)]">
              Integrations Hub
            </h1>
            <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
              Manage external connector references for DSPs, social platforms, cloud vaults, and payments.
              External OAuth flows require server credentials before live data synchronization can run.
            </p>
          </div>

          {/* Honest Readiness Card */}
          <div className="rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] p-4 sm:p-5 flex flex-col gap-3 min-w-[280px]">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--bento-muted)]">
              <span>Live Channel Sync</span>
              <span
                className={`font-bold flex items-center gap-1 ${
                  activeCount > 0 ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                {activeCount > 0 ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                {activeCount > 0 ? 'Live Connected' : 'Credentials Required'}
              </span>
            </div>

            <div>
              <div className="flex items-end justify-between mb-1.5">
                <span className="text-2xl font-black text-[var(--bento-text)]">{readinessScore}%</span>
                <span className="text-xs text-[var(--bento-muted)]">
                  {activeCount} live · {metadataSavedCount} metadata saved
                </span>
              </div>
              <div className="w-full bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-full h-2 overflow-hidden">
                <div
                  className="bg-theme-accent h-full rounded-full transition-all duration-500"
                  style={{ width: `${readinessScore}%` }}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--bento-border)] flex items-center justify-between text-xs">
              <button
                id="btn-view-sync-logs"
                type="button"
                onClick={() => setShowLogsDrawer(true)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Clock size={13} />
                <span>Audit Logs</span>
                <span className="px-1.5 py-0.5 rounded bg-[var(--bento-card)] border border-[var(--bento-border)] text-[10px] font-mono">
                  {syncLogs.length}
                </span>
              </button>
              <button
                id="btn-refresh-telemetry"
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

        {/* Truthful Server Runtime Capabilities */}
        <div className="pt-5 border-t border-[var(--bento-border)] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3.5 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--bento-text)] flex items-center gap-1.5">
                <CreditCard size={14} className="text-[var(--accent-pill-text)]" />
                Membership Billing Gateways
              </span>
            </div>
            <p className="text-[var(--bento-muted)] leading-relaxed">
              {capabilities?.billingProviders && capabilities.billingProviders.length > 0
                ? capabilities.billingProviders
                    .map((p) => `${p.label}: ${p.configured ? 'Configured' : 'Needs env key'}`)
                    .join(' · ')
                : 'Paystack & Flutterwave membership billing run via server env configuration.'}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3.5 space-y-1">
            <span className="font-bold text-[var(--bento-text)] flex items-center gap-1.5">
              <Zap size={14} className="text-amber-500" />
              Creative Intelligence (Gemini)
            </span>
            <p className="text-[var(--bento-muted)] leading-relaxed">
              {capabilities
                ? capabilities.geminiConfigured
                  ? 'Active via server GEMINI_API_KEY.'
                  : 'Server GEMINI_API_KEY not configured (deterministic fallback active).'
                : 'Server-side @google/genai integration.'}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-3.5 space-y-1">
            <span className="font-bold text-[var(--bento-text)] flex items-center gap-1.5">
              <Activity size={14} className="text-blue-500" />
              External Provider Connectors
            </span>
            <p className="text-[var(--bento-muted)] leading-relaxed">
              Service → Connector Metadata → KeedoHub. External OAuth/API credentials are required before live ingestion runs.
            </p>
          </div>
        </div>
      </div>

      {/* Category Navigation Pills */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
          <button
            id="tab-category-all"
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-theme-accent text-white font-bold shadow-xs'
                : 'bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-[var(--bento-border)]'
            }`}
          >
            All Providers ({INTEGRATION_PROVIDERS.length})
          </button>
          {INTEGRATION_CATEGORIES.map((cat) => {
            const count = INTEGRATION_PROVIDERS.filter((p) => p.category === cat.id).length;
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                id={`tab-category-${cat.id}`}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-theme-accent text-white font-bold shadow-xs'
                    : 'bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-[var(--bento-border)]'
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>

        {/* Search Box */}
        <div className="relative w-full md:w-64">
          <input
            id="input-search-providers"
            type="text"
            placeholder="Search integrations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-xl px-3.5 py-1.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Provider Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredProviders.map((provider) => {
          const conn = connectionByProviderId.get(provider.id);
          const hasRecord = Boolean(conn && conn.status !== 'disconnected');
          const isLiveConnected = conn?.status === 'connected';
          const isSyncing = syncingId === conn?.id;

          return (
            <div
              key={provider.id}
              id={`card-provider-${provider.id}`}
              className="bento-card p-5 flex flex-col justify-between transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center border"
                      style={{
                        backgroundColor: `${provider.accentColor}15`,
                        borderColor: `${provider.accentColor}40`,
                      }}
                    >
                      {renderProviderIcon(provider.icon, 22, provider.accentColor)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[var(--bento-text)] tracking-tight">{provider.name}</h3>
                      <span className="text-[11px] text-[var(--bento-muted)]">
                        {provider.badge || (provider.authType ? provider.authType.toUpperCase() : 'OAUTH')}
                      </span>
                    </div>
                  </div>

                  {isLiveConnected ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Connected
                    </span>
                  ) : hasRecord ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      Metadata Saved
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bento-elevated)] text-[var(--bento-muted)] border border-[var(--bento-border)]">
                      Not Connected
                    </span>
                  )}
                </div>

                <p className="text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">{provider.description}</p>
              </div>

              <div className="mt-4 pt-4 border-t border-[var(--bento-border)] space-y-3">
                {hasRecord && conn ? (
                  <div className="space-y-1.5 bg-[var(--bento-bg)] rounded-xl p-2.5 border border-[var(--bento-border)] text-[11px]">
                    <div className="flex items-center justify-between text-[var(--bento-muted)]">
                      <span>Saved Reference</span>
                      <span className="font-mono text-[var(--bento-text)]">{conn.accountIdentifier || 'acct_***saved'}</span>
                    </div>
                    <div className="flex items-center justify-between text-[var(--bento-muted)]">
                      <span>Status</span>
                      <span className="text-amber-600 dark:text-amber-300 font-medium">
                        {isLiveConnected ? 'Live Sync Active' : 'Needs External Credentials'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[var(--bento-muted)]">
                      <span>Target Entities</span>
                      <span className="text-[var(--bento-text)] capitalize">
                        {provider.targetEntities.join(', ')}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[11px] text-[var(--bento-muted)] px-1">
                    <span>Targets: {provider.targetEntities.join(', ')}</span>
                    <span>{provider.availableScopes.length} scopes</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  {hasRecord && conn ? (
                    <>
                      <button
                        id={`btn-sync-${conn.id}`}
                        type="button"
                        onClick={() => handleSyncNow(conn.id, provider.name)}
                        disabled={isSyncing}
                        className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[var(--bento-text)] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
                        <span>{isSyncing ? 'Checking...' : 'Check Sync'}</span>
                      </button>

                      <button
                        id={`btn-inspect-${conn.id}`}
                        type="button"
                        onClick={() => {
                          setInspectingConnection(conn);
                          setDiagnosticResult(null);
                          setConfirmDisconnectId(null);
                        }}
                        className="py-2 px-3 rounded-xl text-xs font-medium bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] text-[var(--bento-text)] border border-[var(--bento-border)] transition-colors cursor-pointer"
                        title="Manage connector configuration"
                      >
                        <Sliders size={14} />
                      </button>
                    </>
                  ) : (
                    <button
                      id={`btn-connect-${provider.id}`}
                      type="button"
                      onClick={() => handleOpenConnectModal(provider)}
                      className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-theme-accent text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <span>Configure {provider.name.split(' ')[0]}</span>
                      <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL: Configure Connector Metadata */}
      {activeModalProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto text-[var(--bento-text)]">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center border"
                  style={{
                    backgroundColor: `${activeModalProvider.accentColor}20`,
                    borderColor: `${activeModalProvider.accentColor}50`,
                  }}
                >
                  {renderProviderIcon(activeModalProvider.icon, 24, activeModalProvider.accentColor)}
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight">
                    Configure {activeModalProvider.name}
                  </h2>
                  <p className="text-xs text-[var(--bento-muted)]">{activeModalProvider.description}</p>
                </div>
              </div>
              <button
                id="btn-close-connect-modal"
                type="button"
                onClick={() => setActiveModalProvider(null)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] p-1 rounded-lg hover:bg-[var(--bento-elevated)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-[var(--bento-elevated)] border border-[var(--bento-border)] rounded-2xl p-3.5 flex items-start gap-3 text-xs">
              <Lock size={16} className="text-amber-500 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[var(--bento-text)] block mb-0.5">
                  Metadata Configuration Only
                </span>
                <span className="text-[var(--bento-muted)] leading-relaxed">
                  Saving this form stores your workspace channel handle and desired scopes. External OAuth/API credentials
                  must be configured on the server before live data synchronization activates.
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmitConnect} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--bento-text)] block">
                  Account Identifier / Channel Handle
                </label>
                <input
                  id="input-account-identifier"
                  type="text"
                  required
                  placeholder={
                    activeModalProvider.category === 'social'
                      ? '@your_handle or Channel ID'
                      : activeModalProvider.category === 'payments'
                      ? 'Merchant ID or Reference'
                      : activeModalProvider.category === 'music_dsp'
                      ? 'Artist profile URL or ID'
                      : 'Account or Workspace Reference'
                  }
                  value={connectIdentifier}
                  onChange={(e) => setConnectIdentifier(e.target.value)}
                  className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)] font-mono"
                />
                <span className="text-[11px] text-[var(--bento-muted)]">
                  Never enter API secrets or passwords here; identifiers are masked when saved.
                </span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--bento-text)] block">
                  Intended Permission Scopes
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {activeModalProvider.availableScopes.map((scope) => {
                    const isChecked = selectedScopes.includes(scope.id);
                    return (
                      <label
                        key={scope.id}
                        className={`flex items-start gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[var(--bento-elevated)] border-[var(--accent-border)] text-[var(--bento-text)]'
                            : 'bg-[var(--bento-bg)] border-[var(--bento-border)] text-[var(--bento-muted)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedScopes((prev) => [...prev, scope.id]);
                            } else {
                              setSelectedScopes((prev) => prev.filter((id) => id !== scope.id));
                            }
                          }}
                          className="mt-0.5 rounded border-[var(--bento-border)] accent-[var(--accent-color)]"
                        />
                        <div className="text-xs">
                          <div className="font-semibold text-[var(--bento-text)]">{scope.name}</div>
                          <div className="text-[11px] text-[var(--bento-muted)] leading-tight">{scope.description}</div>
                          <div className="text-[10px] font-mono text-[var(--bento-subtle)] mt-0.5">{scope.id}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--bento-text)] block">Intended Sync Cadence</label>
                  <select
                    id="select-sync-cadence"
                    value={connectFrequency}
                    onChange={(e: any) => setConnectFrequency(e.target.value)}
                    className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  >
                    <option value="manual">Manual on Demand</option>
                    <option value="hourly">Hourly Automated</option>
                    <option value="daily">Daily Snapshot</option>
                    <option value="realtime">Realtime Webhook</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--bento-text)] block">Environment</label>
                  <select
                    id="select-sync-env"
                    value={connectEnvironment}
                    onChange={(e: any) => setConnectEnvironment(e.target.value)}
                    className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  >
                    <option value="production">Live Production</option>
                    <option value="sandbox">Sandbox / Staging</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveModalProvider(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-submit-authorize-provider"
                  type="submit"
                  disabled={connectingSubmitting || selectedScopes.length === 0}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-theme-accent text-white flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {connectingSubmitting && <RefreshCw size={13} className="animate-spin" />}
                  <span>Save Connector Metadata</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Inspect Connector Configuration */}
      {inspectingConnection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto text-[var(--bento-text)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-semibold text-[var(--bento-muted)] tracking-wide uppercase">
                  Connector Configuration & Status
                </span>
                <h2 className="text-lg font-bold tracking-tight">{inspectingConnection.name}</h2>
              </div>
              <button
                id="btn-close-inspect-modal"
                type="button"
                onClick={() => setInspectingConnection(null)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] p-1 rounded-lg hover:bg-[var(--bento-elevated)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-[var(--bento-bg)] rounded-xl p-3 border border-[var(--bento-border)]">
                <span className="text-[var(--bento-muted)] block text-[11px]">State</span>
                <span className="font-semibold text-amber-500 capitalize flex items-center gap-1 mt-0.5">
                  {inspectingConnection.status === 'configuring' ? 'Needs Credentials' : inspectingConnection.status}
                </span>
              </div>
              <div className="bg-[var(--bento-bg)] rounded-xl p-3 border border-[var(--bento-border)]">
                <span className="text-[var(--bento-muted)] block text-[11px]">Live Syncs</span>
                <span className="font-semibold font-mono mt-0.5 block">{inspectingConnection.syncCount} runs</span>
              </div>
              <div className="bg-[var(--bento-bg)] rounded-xl p-3 border border-[var(--bento-border)]">
                <span className="text-[var(--bento-muted)] block text-[11px]">Cadence</span>
                <span className="font-semibold capitalize mt-0.5 block">{inspectingConnection.syncFrequency}</span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold block">Configured Scopes</span>
              <div className="flex flex-wrap gap-1.5">
                {inspectingConnection.grantedScopes.map((scope) => (
                  <span
                    key={scope}
                    className="px-2.5 py-1 rounded-lg bg-[var(--bento-bg)] text-[var(--bento-muted)] border border-[var(--bento-border)] font-mono text-[11px]"
                  >
                    {scope}
                  </span>
                ))}
              </div>
            </div>

            {diagnosticResult && (
              <div className="bg-[var(--bento-elevated)] border border-[var(--bento-border)] rounded-2xl p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Server Capability Check</span>
                  <span className={`font-mono font-bold ${diagnosticResult.healthy ? 'text-emerald-500' : 'text-amber-500'}`}>
                    {diagnosticResult.healthy ? `${diagnosticResult.latencyMs} ms` : 'Credentials Required'}
                  </span>
                </div>
                <p className="text-[var(--bento-muted)]">{diagnosticResult.message}</p>
              </div>
            )}

            {confirmDisconnectId === inspectingConnection.id ? (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span>Disable {inspectingConnection.name}?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnectId(null)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--bento-card)] border border-[var(--bento-border)] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDisconnect(inspectingConnection.id, inspectingConnection.name)}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                  >
                    Confirm Disable
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2 border-t border-[var(--bento-border)]">
                <button
                  id="btn-test-connection"
                  type="button"
                  onClick={() => handleTestConnection(inspectingConnection.id)}
                  disabled={testingId === inspectingConnection.id}
                  className="w-full sm:w-auto flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Activity size={13} />
                  <span>{testingId === inspectingConnection.id ? 'Checking...' : 'Check Server Status'}</span>
                </button>

                {inspectingConnection.status === 'disconnected' && (
                  <button
                    id="btn-reconnect-provider"
                    type="button"
                    onClick={() => handleReconnect(inspectingConnection.id, inspectingConnection.name)}
                    className="w-full sm:w-auto flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RefreshCw size={13} />
                    <span>Re-enable</span>
                  </button>
                )}

                <button
                  id="btn-disconnect-provider"
                  type="button"
                  onClick={() => setConfirmDisconnectId(inspectingConnection.id)}
                  className="w-full sm:w-auto py-2 px-3 rounded-xl text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 transition-colors cursor-pointer"
                >
                  Disable
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Audit Logs */}
      {showLogsDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-2xl bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-3xl p-6 shadow-2xl space-y-5 max-h-[85vh] flex flex-col text-[var(--bento-text)]">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
                  <Clock size={18} className="text-[var(--accent-pill-text)]" />
                  <span>Integration Audit Trail</span>
                </h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Configuration events and connector check history for this workspace.
                </p>
              </div>
              <button
                id="btn-close-logs-modal"
                type="button"
                onClick={() => setShowLogsDrawer(false)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] p-1 rounded-lg hover:bg-[var(--bento-elevated)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {syncLogs.length === 0 ? (
                <div className="text-center py-10 text-[var(--bento-muted)] text-xs">
                  No connector configuration or sync events recorded yet.
                </div>
              ) : (
                syncLogs.map((log) => {
                  const provider = getProviderById(log.providerId as IntegrationProviderId);
                  return (
                    <div
                      key={log.id}
                      className="bg-[var(--bento-bg)] border border-[var(--bento-border)] rounded-xl p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-semibold">
                          <span className="w-2 h-2 rounded-full bg-amber-500" />
                          <span>{provider?.name || log.providerId}</span>
                          <span className="text-[10px] font-mono text-[var(--bento-muted)] uppercase px-1.5 py-0.5 rounded bg-[var(--bento-elevated)]">
                            {log.triggeredBy}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--bento-muted)] font-mono">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[var(--bento-muted)] text-[11px] leading-relaxed">{log.details}</p>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowLogsDrawer(false)}
                className="px-4 py-1.5 rounded-xl bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] text-xs font-semibold cursor-pointer"
              >
                Close Logs
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
