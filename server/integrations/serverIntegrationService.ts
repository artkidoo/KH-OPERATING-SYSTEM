import { getPaymentProviderStatuses, type PaymentProviderStatus } from "../billing/paymentProviders";
import { isGeminiConfigured } from "../ai/geminiClient";

export interface ServerIntegrationConnection {
  id: string;
  workspaceId: string;
  providerId: string;
  category: string;
  name: string;
  status: 'connected' | 'disconnected' | 'configuring' | 'degraded' | 'expired' | 'error';
  connectedAt?: string;
  expiresAt?: string;
  accountIdentifier?: string; // Always masked, e.g. "acct_***924"
  grantedScopes: string[];
  syncFrequency: 'manual' | 'hourly' | 'daily' | 'realtime';
  lastSyncAt?: string;
  lastSyncStatus: 'idle' | 'syncing' | 'success' | 'partial' | 'failed';
  lastError?: {
    code: string;
    message: string;
    timestamp: string;
  };
  syncCount: number;
  environment: 'production' | 'sandbox';
  metadata?: Record<string, any>;
}

export interface ServerIntegrationSyncLog {
  id: string;
  workspaceId: string;
  connectionId: string;
  providerId: string;
  timestamp: string;
  status: 'idle' | 'syncing' | 'success' | 'partial' | 'failed';
  durationMs: number;
  recordsProcessed: number;
  targetEntities: string[];
  details: string;
  errorCode?: string;
  errorMessage?: string;
  triggeredBy: 'manual' | 'scheduled' | 'webhook';
}

export interface IntegrationServerCapabilities {
  workspaceConnectorsMode: 'metadata_only';
  externalOAuthConfigured: boolean;
  geminiConfigured: boolean;
  billingProviders: PaymentProviderStatus[];
}

// Per-workspace in-memory metadata registry (starts empty — never pre-seeds fake live accounts).
const connectionsStore = new Map<string, ServerIntegrationConnection[]>();
const syncLogsStore = new Map<string, ServerIntegrationSyncLog[]>();

import { getSpotifyConfig } from "../music/spotifyProvider";
import { getAppleMusicConfig } from "../music/appleMusicProvider";
import { getYouTubeConfig } from "../music/youtubeMusicProvider";

export const serverIntegrationService = {
  getCapabilities(): IntegrationServerCapabilities {
    const anyMusicConfigured =
      getSpotifyConfig().configured ||
      getAppleMusicConfig().configured ||
      getYouTubeConfig().configured;
    return {
      workspaceConnectorsMode: 'metadata_only',
      externalOAuthConfigured: anyMusicConfigured,
      geminiConfigured: isGeminiConfigured(),
      billingProviders: getPaymentProviderStatuses(),
    };
  },

  getConnections(workspaceId: string): ServerIntegrationConnection[] {
    if (!connectionsStore.has(workspaceId)) {
      connectionsStore.set(workspaceId, []);
    }
    return connectionsStore.get(workspaceId) || [];
  },

  saveConnection(
    workspaceId: string,
    conn: Partial<ServerIntegrationConnection> & { providerId: string }
  ): ServerIntegrationConnection {
    const list = this.getConnections(workspaceId);

    // Mask sensitive identifiers
    let safeIdentifier = (conn.accountIdentifier || '').trim();
    if (safeIdentifier.length > 8 && !safeIdentifier.includes('*')) {
      safeIdentifier = `${safeIdentifier.slice(0, 4)}***${safeIdentifier.slice(-3)}`;
    }

    const existingIndex = list.findIndex((c) => c.providerId === conn.providerId || c.id === conn.id);
    const newConnection: ServerIntegrationConnection = {
      id: conn.id || `conn_${conn.providerId}_${Date.now().toString(36)}`,
      workspaceId,
      providerId: conn.providerId,
      category: conn.category || 'social',
      name: conn.name || `${conn.providerId} Configuration`,
      // Honest metadata-only state: external OAuth/API tokens are not exchanged on this server.
      status: 'configuring',
      connectedAt: new Date().toISOString(),
      accountIdentifier: safeIdentifier || 'acct_***saved',
      grantedScopes: Array.isArray(conn.grantedScopes) ? conn.grantedScopes : [],
      syncFrequency: conn.syncFrequency || 'manual',
      lastSyncStatus: 'idle',
      syncCount: existingIndex >= 0 ? list[existingIndex].syncCount : 0,
      environment: conn.environment || 'production',
      metadata: {
        ...conn.metadata,
        capabilityMode: 'metadata_only',
        requiresExternalCredentials: true,
        savedAt: new Date().toISOString(),
      },
    };

    if (existingIndex >= 0) {
      list[existingIndex] = newConnection;
    } else {
      list.unshift(newConnection);
    }
    connectionsStore.set(workspaceId, list);

    this.recordSyncLog(workspaceId, {
      connectionId: newConnection.id,
      providerId: newConnection.providerId,
      status: 'idle',
      durationMs: 0,
      recordsProcessed: 0,
      targetEntities: [],
      details: `Saved connector metadata for ${newConnection.name}. Live OAuth/API sync requires external provider credentials.`,
      triggeredBy: 'manual',
    });

    return newConnection;
  },

  disconnect(workspaceId: string, connectionId: string): boolean {
    const list = this.getConnections(workspaceId);
    const item = list.find((c) => c.id === connectionId);
    if (!item) return false;

    item.status = 'disconnected';
    item.lastSyncStatus = 'idle';
    connectionsStore.set(workspaceId, list);

    this.recordSyncLog(workspaceId, {
      connectionId: item.id,
      providerId: item.providerId,
      status: 'idle',
      durationMs: 0,
      recordsProcessed: 0,
      targetEntities: [],
      details: `Connector metadata disabled by workspace administrator.`,
      triggeredBy: 'manual',
    });

    return true;
  },

  reconnect(workspaceId: string, connectionId: string): ServerIntegrationConnection | null {
    const list = this.getConnections(workspaceId);
    const item = list.find((c) => c.id === connectionId);
    if (!item) return null;

    item.status = 'configuring';
    item.connectedAt = new Date().toISOString();
    item.lastSyncStatus = 'idle';
    item.lastError = undefined;
    item.metadata = {
      ...item.metadata,
      capabilityMode: 'metadata_only',
      requiresExternalCredentials: true,
      updatedAt: new Date().toISOString(),
    };
    connectionsStore.set(workspaceId, list);

    this.recordSyncLog(workspaceId, {
      connectionId: item.id,
      providerId: item.providerId,
      status: 'idle',
      durationMs: 0,
      recordsProcessed: 0,
      targetEntities: [],
      details: `Re-enabled connector metadata record. External OAuth/API credentials are still required for live sync.`,
      triggeredBy: 'manual',
    });

    return item;
  },

  testConnection(workspaceId: string, connectionId: string) {
    const list = this.getConnections(workspaceId);
    const item = list.find((c) => c.id === connectionId);

    if (!item) {
      return {
        healthy: false,
        requiresExternalCredentials: true,
        latencyMs: 0,
        message: 'Connector record not found.',
        checkedAt: new Date().toISOString(),
      };
    }

    if (item.status === 'disconnected') {
      return {
        healthy: false,
        requiresExternalCredentials: true,
        latencyMs: 0,
        message: 'Connector is disabled.',
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      healthy: false,
      requiresExternalCredentials: true,
      latencyMs: 0,
      message: `Metadata record exists for ${item.providerId}, but no external OAuth client or API secret is configured on this server for live handshake verification.`,
      checkedAt: new Date().toISOString(),
    };
  },

  syncConnection(workspaceId: string, connectionId: string) {
    const list = this.getConnections(workspaceId);
    const item = list.find((c) => c.id === connectionId);

    if (!item) {
      throw new Error('Connection not found');
    }

    let targets = ['analytics'];
    if (item.category === 'music_dsp') targets = ['release', 'analytics'];
    else if (item.category === 'social') targets = ['content', 'analytics'];
    else if (item.category === 'cloud_storage') targets = ['content', 'release'];
    else if (item.category === 'payments') targets = ['campaign', 'analytics'];
    else if (item.category === 'email_notifications') targets = ['campaign'];

    const message = `Live sync is disabled for ${item.providerId}: external OAuth/API credentials are not configured on this server (metadata-only connector).`;

    item.lastSyncStatus = 'idle';
    item.lastError = {
      code: 'EXTERNAL_CREDENTIALS_REQUIRED',
      message,
      timestamp: new Date().toISOString(),
    };
    connectionsStore.set(workspaceId, list);

    this.recordSyncLog(workspaceId, {
      connectionId: item.id,
      providerId: item.providerId,
      status: 'idle',
      durationMs: 0,
      recordsProcessed: 0,
      targetEntities: targets,
      details: message,
      errorCode: 'EXTERNAL_CREDENTIALS_REQUIRED',
      triggeredBy: 'manual',
    });

    return {
      success: false,
      requiresExternalCredentials: true,
      recordsProcessed: 0,
      targetEntities: targets,
      durationMs: 0,
      message,
    };
  },

  getSyncLogs(workspaceId: string): ServerIntegrationSyncLog[] {
    if (!syncLogsStore.has(workspaceId)) {
      syncLogsStore.set(workspaceId, []);
    }
    return syncLogsStore.get(workspaceId) || [];
  },

  recordSyncLog(
    workspaceId: string,
    log: Omit<ServerIntegrationSyncLog, 'id' | 'workspaceId' | 'timestamp'>
  ): ServerIntegrationSyncLog {
    const list = this.getSyncLogs(workspaceId);
    const newLog: ServerIntegrationSyncLog = {
      ...log,
      id: `log_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
      workspaceId,
      timestamp: new Date().toISOString(),
    };
    list.unshift(newLog);
    syncLogsStore.set(workspaceId, list.slice(0, 100));
    return newLog;
  },

  getHealth(workspaceId: string) {
    const conns = this.getConnections(workspaceId);
    const logs = this.getSyncLogs(workspaceId);

    const activeConnected = conns.filter((c) => c.status === 'connected').length;
    const configuredMetadataCount = conns.filter((c) => c.status === 'configuring').length;
    const degradedCount = conns.filter(
      (c) => c.status === 'degraded' || c.status === 'error' || c.status === 'expired'
    ).length;

    let score = 0;
    if (conns.some((c) => c.category === 'social' && c.status === 'connected')) score += 20;
    if (conns.some((c) => c.category === 'music_dsp' && c.status === 'connected')) score += 20;
    if (conns.some((c) => c.category === 'payments' && c.status === 'connected')) score += 20;
    if (conns.some((c) => c.category === 'cloud_storage' && c.status === 'connected')) score += 20;
    if (conns.some((c) => c.category === 'analytics' && c.status === 'connected')) score += 20;

    return {
      totalConfigured: conns.length,
      configuredMetadataCount,
      activeConnected,
      degradedCount,
      failedSyncs24h: 0,
      overallStatus: degradedCount > 0 ? 'degraded' : activeConnected > 0 ? 'ready' : 'attention_needed',
      launchReadinessScore: Math.min(100, score),
      lastGlobalSyncAt: logs[0]?.timestamp,
    };
  },
};
