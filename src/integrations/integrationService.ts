import {
  IntegrationConnection,
  IntegrationProviderDefinition,
  IntegrationProviderId,
  IntegrationSyncLog,
  IntegrationsHealthOverview,
  PaymentProviderStatusItem,
  SyncTargetEntity,
} from '../types';
import { INTEGRATION_PROVIDERS, getProviderById } from './providerRegistry';
import { apiRequest, getStoredToken } from '../services/api';

const STORAGE_KEY_PREFIX = 'keedohub_integrations_v2_';
const LOGS_KEY_PREFIX = 'keedohub_integration_logs_v2_';

export interface IntegrationServerCapabilities {
  workspaceConnectorsMode: 'metadata_only';
  externalOAuthConfigured: boolean;
  geminiConfigured: boolean;
  billingProviders: PaymentProviderStatusItem[];
}

function getStoredConnections(workspaceId: string): IntegrationConnection[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${workspaceId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (err) {
    console.warn('[IntegrationService] Could not read local storage:', err);
  }
  return [];
}

function saveStoredConnections(workspaceId: string, connections: IntegrationConnection[]): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${workspaceId}`, JSON.stringify(connections));
  } catch (err) {
    console.warn('[IntegrationService] Could not write to local storage:', err);
  }
}

function getStoredLogs(workspaceId: string): IntegrationSyncLog[] {
  try {
    const raw = localStorage.getItem(`${LOGS_KEY_PREFIX}${workspaceId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (err) {
    console.warn('[IntegrationService] Could not read sync logs from storage:', err);
  }
  return [];
}

function saveStoredLogs(workspaceId: string, logs: IntegrationSyncLog[]): void {
  try {
    const trimmed = logs.slice(0, 100);
    localStorage.setItem(`${LOGS_KEY_PREFIX}${workspaceId}`, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('[IntegrationService] Could not write sync logs to local storage:', err);
  }
}

export const integrationService = {
  getProviders(): IntegrationProviderDefinition[] {
    return INTEGRATION_PROVIDERS;
  },

  getProvider(providerId: IntegrationProviderId): IntegrationProviderDefinition | undefined {
    return getProviderById(providerId);
  },

  async fetchWorkspaceState(workspaceId: string): Promise<{
    connections: IntegrationConnection[];
    logs: IntegrationSyncLog[];
    health: IntegrationsHealthOverview;
    capabilities: IntegrationServerCapabilities | null;
  }> {
    let connections = getStoredConnections(workspaceId);
    let logs = getStoredLogs(workspaceId);
    let capabilities: IntegrationServerCapabilities | null = null;
    let health = this.getHealthOverview(workspaceId);

    if (getStoredToken()) {
      try {
        const [connRes, logRes, healthRes] = await Promise.all([
          apiRequest<{ connections?: IntegrationConnection[]; capabilities?: IntegrationServerCapabilities }>(
            `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations`
          ),
          apiRequest<{ logs?: IntegrationSyncLog[] }>(
            `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/logs`
          ),
          apiRequest<{ health?: IntegrationsHealthOverview; capabilities?: IntegrationServerCapabilities }>(
            `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/health`
          ),
        ]);
        if (Array.isArray(connRes.connections)) {
          connections = connRes.connections;
          saveStoredConnections(workspaceId, connections);
        }
        if (Array.isArray(logRes.logs)) {
          logs = logRes.logs;
          saveStoredLogs(workspaceId, logs);
        }
        if (healthRes.health) {
          health = healthRes.health;
        }
        capabilities = connRes.capabilities || healthRes.capabilities || null;
      } catch {
        // Offline / local fallback without fabricating connections
      }
    }

    return { connections, logs, health, capabilities };
  },

  async getConnections(workspaceId: string): Promise<IntegrationConnection[]> {
    if (getStoredToken()) {
      try {
        const data = await apiRequest<{ connections?: IntegrationConnection[] }>(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations`
        );
        if (data.connections && Array.isArray(data.connections)) {
          saveStoredConnections(workspaceId, data.connections);
          return data.connections;
        }
      } catch {
        // Fallback to local saved metadata
      }
    }
    return getStoredConnections(workspaceId);
  },

  async connectProvider(params: {
    workspaceId: string;
    providerId: IntegrationProviderId;
    accountIdentifier: string;
    grantedScopes: string[];
    syncFrequency: 'manual' | 'hourly' | 'daily' | 'realtime';
    environment?: 'production' | 'sandbox';
  }): Promise<IntegrationConnection> {
    const provider = getProviderById(params.providerId);
    if (!provider) {
      throw new Error(`Invalid provider id: ${params.providerId}`);
    }

    let safeIdentifier = params.accountIdentifier.trim();
    if (safeIdentifier.length > 8 && !safeIdentifier.includes('*')) {
      safeIdentifier = `${safeIdentifier.slice(0, 4)}***${safeIdentifier.slice(-3)}`;
    }

    const payload: IntegrationConnection = {
      id: `conn_${params.providerId}_${Date.now().toString(36)}`,
      workspaceId: params.workspaceId,
      providerId: params.providerId,
      category: provider.category,
      name: `${provider.name} Configuration`,
      status: 'configuring',
      accountIdentifier: safeIdentifier,
      grantedScopes: [],
      syncFrequency: 'manual',
      lastSyncStatus: 'idle',
      syncCount: 0,
      environment: 'production',
      metadata: {
        connectionMethod: provider.authType,
        capabilityMode: 'metadata_only',
        requiresExternalCredentials: true,
        savedAt: new Date().toISOString(),
      },
    };

    let savedConnection = payload;
    if (getStoredToken()) {
      const res = await apiRequest<{ connection: IntegrationConnection }>(
        `/api/workspaces/${encodeURIComponent(params.workspaceId)}/integrations/connect`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (res.connection) {
        savedConnection = res.connection;
      }
    }

    const current = getStoredConnections(params.workspaceId);
    const filtered = current.filter((c) => c.providerId !== params.providerId);
    saveStoredConnections(params.workspaceId, [savedConnection, ...filtered]);

    this.appendSyncLog(params.workspaceId, {
      connectionId: savedConnection.id,
      providerId: params.providerId,
      status: 'idle',
      durationMs: 0,
      recordsProcessed: 0,
      targetEntities: provider.targetEntities,
      details: `Saved connector metadata for ${provider.name}. Live OAuth/API credentials required for active sync.`,
      triggeredBy: 'manual',
    });

    return savedConnection;
  },

  async disconnectProvider(workspaceId: string, connectionId: string): Promise<void> {
    if (getStoredToken()) {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/disconnect`,
        { method: 'POST' }
      );
    }

    const current = getStoredConnections(workspaceId);
    const updated = current.map((c) =>
      c.id === connectionId
        ? { ...c, status: 'disconnected' as const, lastSyncStatus: 'idle' as const }
        : c
    );
    saveStoredConnections(workspaceId, updated);
  },

  async reconnectProvider(workspaceId: string, connectionId: string): Promise<IntegrationConnection> {
    if (getStoredToken()) {
      const data = await apiRequest<{ connection?: IntegrationConnection }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/reconnect`,
        { method: 'POST' }
      );
      if (data.connection) {
        const current = getStoredConnections(workspaceId);
        saveStoredConnections(
          workspaceId,
          current.map((c) => (c.id === connectionId ? data.connection! : c))
        );
        return data.connection;
      }
    }

    const current = getStoredConnections(workspaceId);
    const target = current.find((c) => c.id === connectionId);
    if (!target) {
      throw new Error('Connection not found');
    }

    const updatedTarget: IntegrationConnection = {
      ...target,
      status: 'configuring',
      lastSyncStatus: 'idle',
      lastError: undefined,
      connectedAt: new Date().toISOString(),
    };
    saveStoredConnections(
      workspaceId,
      current.map((c) => (c.id === connectionId ? updatedTarget : c))
    );
    return updatedTarget;
  },

  async testConnection(
    workspaceId: string,
    connectionId: string
  ): Promise<{
    healthy: boolean;
    requiresExternalCredentials?: boolean;
    latencyMs: number;
    message: string;
    checkedAt: string;
  }> {
    if (getStoredToken()) {
      return await apiRequest<{
        healthy: boolean;
        requiresExternalCredentials?: boolean;
        latencyMs: number;
        message: string;
        checkedAt: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/test`,
        { method: 'POST' }
      );
    }

    return {
      healthy: false,
      requiresExternalCredentials: true,
      latencyMs: 0,
      message: 'Live handshake verification requires server-side OAuth/API credentials.',
      checkedAt: new Date().toISOString(),
    };
  },

  async syncNow(
    workspaceId: string,
    connectionId: string
  ): Promise<{
    success: boolean;
    requiresExternalCredentials?: boolean;
    recordsProcessed: number;
    targetEntities: SyncTargetEntity[];
    durationMs: number;
    message: string;
  }> {
    if (getStoredToken()) {
      return await apiRequest<{
        success: boolean;
        requiresExternalCredentials?: boolean;
        recordsProcessed: number;
        targetEntities: SyncTargetEntity[];
        durationMs: number;
        message: string;
      }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/${encodeURIComponent(connectionId)}/sync`,
        { method: 'POST' }
      );
    }

    const current = getStoredConnections(workspaceId);
    const conn = current.find((c) => c.id === connectionId);
    const provider = conn ? getProviderById(conn.providerId) : undefined;
    return {
      success: false,
      requiresExternalCredentials: true,
      recordsProcessed: 0,
      targetEntities: provider?.targetEntities || ['analytics'],
      durationMs: 0,
      message: 'Live sync is disabled until external provider credentials are configured on the server.',
    };
  },

  getSyncLogs(workspaceId: string): IntegrationSyncLog[] {
    return getStoredLogs(workspaceId);
  },

  appendSyncLog(
    workspaceId: string,
    log: Omit<IntegrationSyncLog, 'id' | 'workspaceId' | 'timestamp'>
  ): void {
    const current = getStoredLogs(workspaceId);
    const newLog: IntegrationSyncLog = {
      ...log,
      id: `log_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
      workspaceId,
      timestamp: new Date().toISOString(),
    };
    saveStoredLogs(workspaceId, [newLog, ...current]);
  },

  getHealthOverview(workspaceId: string): IntegrationsHealthOverview {
    const connections = getStoredConnections(workspaceId);
    const logs = getStoredLogs(workspaceId);

    const activeConnected = connections.filter((c) => c.status === 'connected').length;
    const degradedCount = connections.filter(
      (c) => c.status === 'degraded' || c.status === 'error' || c.status === 'expired'
    ).length;

    const oneDayAgo = Date.now() - 1000 * 60 * 60 * 24;
    const failedSyncs24h = logs.filter(
      (l) => new Date(l.timestamp).getTime() > oneDayAgo && l.status === 'failed'
    ).length;

    const connectedMusicCount = connections.filter(
      (c) => c.category === 'music_dsp' && c.status === 'connected'
    ).length;
    const score = Math.min(100, connectedMusicCount * 34);

    return {
      totalConfigured: connections.length,
      activeConnected,
      degradedCount,
      failedSyncs24h,
      overallStatus: degradedCount > 0 ? 'degraded' : activeConnected > 0 ? 'ready' : 'attention_needed',
      launchReadinessScore: Math.min(100, Math.max(0, score)),
      lastGlobalSyncAt: logs[0]?.timestamp,
    };
  },

  async fetchConnectedMusicDashboard(workspaceId: string) {
    return apiRequest<import('../types').ConnectedMusicDashboardState & { success: boolean }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music`
    );
  },

  async startMusicOAuth(workspaceId: string, provider: 'spotify' | 'youtube_music') {
    return apiRequest<{
      success: boolean;
      provider: import('../types').MusicProviderId;
      authorizeUrl: string;
      redirectUri: string;
      expiresAt: string;
    }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/oauth/start`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  async disconnectMusicProvider(workspaceId: string, provider: import('../types').MusicProviderId) {
    return apiRequest<{
      success: boolean;
      connection: import('../types').ConnectedMusicConnectionView;
    }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/disconnect`,
      { method: 'POST' }
    );
  },

  async verifyMusicProvider(workspaceId: string, provider: import('../types').MusicProviderId) {
    return apiRequest<{
      success: boolean;
      connection: import('../types').ConnectedMusicConnectionView;
    }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/connected-music/${encodeURIComponent(provider)}/verify`,
      { method: 'POST' }
    );
  },
};
