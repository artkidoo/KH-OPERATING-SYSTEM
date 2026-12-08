import React from "react";
import {
  Users,
  HardDrive,
  Disc3,
  Layers,
  AlertTriangle,
  LifeBuoy,
  ShieldCheck,
  Activity,
  Cpu,
  Database,
  ArrowUpRight,
  RefreshCw,
  Server,
  Zap,
  Sparkles,
  FileText,
  Clock,
  CreditCard,
  MailCheck,
  Factory,
} from "lucide-react";
import { AdminOverviewStats } from "../../types";

interface AdminOverviewTabProps {
  stats: AdminOverviewStats | null;
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
  onNavigateTab: (tabId: string) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  stats,
  loading,
  error,
  onRefresh,
  onNavigateTab,
}) => {
  if (loading && !stats) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="w-8 h-8 animate-spin text-theme-accent" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="bento-card p-8 text-center space-y-4 max-w-lg mx-auto my-8 border-amber-500/30">
        <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-theme-main">
            Unable to load operations overview
          </h2>
          <p className="text-xs text-theme-muted">
            {error || "The server connection was interrupted while loading admin telemetry."}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-theme-accent text-white text-xs font-bold hover:opacity-95 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Overview
        </button>
      </div>
    );
  }

  const queues = stats.operationalQueues;
  const alerts = stats.operationalAlerts || [];
  const brandRoom = stats.brandRoomSummary;
  const catalog = stats.catalogHealth;
  const auditLogs = stats.recentAuditLogs || [];

  const dbEngineLabel =
    stats.systemHealth?.dbEngine === "postgres" ? "PostgreSQL" : "JSON Store";
  const aiConfigured = stats.systemHealth?.aiStatus === "healthy";
  const latencyDisplay =
    stats.systemHealth?.aiLatencyMs !== null && stats.systemHealth?.aiLatencyMs !== undefined
      ? `${stats.systemHealth.aiLatencyMs} ms`
      : aiConfigured
      ? "Measured on ping"
      : "N/A";

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Executive Command Summary & Quick Studio Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-theme-main">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-['Space_Grotesk'] text-theme-main tracking-tight">
            Operations Command Center
          </h1>
          <p className="text-xs text-theme-muted mt-0.5">
            Live work queues, billing reconciliation, Brand Room studio pipeline, and administrative audit activity
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab("brand-room")}
            className="px-3.5 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-95"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Brand Room Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("seo")}
            className="px-3.5 py-1.5 rounded-lg border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold text-theme-main cursor-pointer"
          >
            SEO &amp; Discoverability
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("cms")}
            className="px-3.5 py-1.5 rounded-lg border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold text-theme-main cursor-pointer"
          >
            Portfolio &amp; Blog CMS
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("systems-inventory")}
            className="px-3.5 py-1.5 rounded-lg border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold text-theme-main cursor-pointer"
          >
            Systems Inventory
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-theme-main bg-theme-card hover:bg-theme-elevated text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-theme-accent" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Actionable Operational Alerts */}
      {alerts.length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>Attention Required ({alerts.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {alerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => onNavigateTab(alert.targetTab)}
                className="p-3 rounded-xl border border-theme-main bg-theme-card hover:border-theme-accent/60 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                        alert.severity === "critical"
                          ? "bg-red-500/20 text-red-300"
                          : alert.severity === "warning"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-theme-elevated text-theme-main"
                      }`}
                    >
                      {alert.severity}
                    </span>
                    <span className="text-xs font-bold text-theme-main truncate">{alert.title}</span>
                  </div>
                  <p className="text-[11px] text-theme-muted line-clamp-2">{alert.detail}</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-theme-muted shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Primary Core Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigateTab("users")}
          className="p-4 rounded-xl border border-theme-main bg-theme-card hover:border-theme-accent/50 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-theme-muted mb-2">
            <span className="text-xs font-medium">Users</span>
            <Users className="w-4 h-4 text-theme-accent" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-theme-main">{stats.totalUsers}</div>
          <div className="text-[11px] text-emerald-400 font-medium mt-1 tabular-nums">
            +{stats.newUsersLast7Days} this week
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("ws-mgmt")}
          className="p-4 rounded-xl border border-theme-main bg-theme-card hover:border-theme-accent/50 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-theme-muted mb-2">
            <span className="text-xs font-medium">Workspaces</span>
            <HardDrive className="w-4 h-4 text-theme-muted group-hover:text-theme-main" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-theme-main">{stats.totalWorkspaces}</div>
          <div className="text-[11px] text-theme-muted mt-1 tabular-nums">
            {stats.activeWorkspaces} active
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("requests")}
          className="p-4 rounded-xl border border-theme-main bg-theme-card hover:border-emerald-500/50 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-theme-muted mb-2">
            <span className="text-xs font-medium">Releases</span>
            <Disc3 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-theme-main">{stats.activeReleases}</div>
          <div className="text-[11px] text-theme-muted mt-1 tabular-nums">
            {stats.activeProjects} active projects
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("review")}
          className="p-4 rounded-xl border border-theme-main bg-theme-card hover:border-amber-500/50 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-theme-muted mb-2">
            <span className="text-xs font-medium">Deliverables</span>
            <Layers className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-theme-main">{stats.totalDeliverables}</div>
          <div className="text-[11px] text-amber-400 font-medium mt-1 tabular-nums">
            {stats.pendingApprovals} pending review
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("support")}
          className="p-4 rounded-xl border border-theme-main bg-theme-card hover:border-rose-500/50 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-theme-muted mb-2">
            <span className="text-xs font-medium">Support Queue</span>
            <LifeBuoy className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-theme-main">{stats.openSupportTickets}</div>
          <div className="text-[11px] text-rose-400 font-medium mt-1 tabular-nums">
            {stats.criticalTicketsCount} critical
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("system-health")}
          className="p-4 rounded-xl border border-theme-main bg-theme-card hover:border-emerald-500/50 text-left transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between text-theme-muted mb-2">
            <span className="text-xs font-medium">Platform Store</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-sm font-bold text-emerald-400 uppercase tracking-tight truncate mt-0.5">
            Operational
          </div>
          <div className="text-[11px] text-theme-muted mt-1.5 font-mono tabular-nums">
            {dbEngineLabel} · {stats.systemHealth?.dbRecordsCount || 0} rows
          </div>
        </button>
      </div>

      {/* Live Work Queues & Brand Room / CMS Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Work Queues */}
        <div className="p-5 rounded-2xl border border-theme-main bg-theme-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <Factory className="w-4 h-4 text-theme-accent" />
              Production &amp; Billing Queues
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("attention")}
              className="text-[11px] text-theme-accent hover:underline font-semibold cursor-pointer"
            >
              Attention Queue →
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => onNavigateTab("requests")}
              className="p-3 rounded-xl border border-theme-main bg-theme-main/40 hover:border-theme-accent/50 text-left cursor-pointer"
            >
              <div className="text-[11px] text-theme-muted">Unassigned Briefs</div>
              <div className="text-lg font-bold font-mono tabular-nums text-theme-main mt-0.5">
                {queues?.unassignedRequests ?? 0}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("review")}
              className="p-3 rounded-xl border border-theme-main bg-theme-main/40 hover:border-theme-accent/50 text-left cursor-pointer"
            >
              <div className="text-[11px] text-theme-muted">Internal QC Pending</div>
              <div className="text-lg font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                {queues?.pendingQcJobs ?? 0}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("queue")}
              className="p-3 rounded-xl border border-theme-main bg-theme-main/40 hover:border-theme-accent/50 text-left cursor-pointer"
            >
              <div className="text-[11px] text-theme-muted">Blocked / Overdue</div>
              <div className="text-lg font-bold font-mono tabular-nums text-rose-400 mt-0.5">
                {(queues?.blockedJobs ?? 0) + (queues?.overdueJobs ?? 0)}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("billing")}
              className="p-3 rounded-xl border border-theme-main bg-theme-main/40 hover:border-theme-accent/50 text-left cursor-pointer"
            >
              <div className="text-[11px] text-theme-muted flex items-center gap-1">
                <CreditCard className="w-3 h-3" /> Failed / Grace
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-theme-main mt-0.5">
                {(queues?.failedPayments ?? 0) +
                  (queues?.graceSubscriptions ?? 0) +
                  (queues?.pastDueSubscriptions ?? 0)}
              </div>
            </button>
          </div>
        </div>

        {/* Brand Room & Blog CMS Summary */}
        <div className="p-5 rounded-2xl border border-theme-main bg-theme-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rose-400" />
              Growth Studio &amp; Public CMS
            </h3>
            <span className="text-[10px] font-mono text-theme-muted uppercase">Internal</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => onNavigateTab("brand-room")}
              className="p-3 rounded-xl border border-theme-main bg-theme-main/40 hover:border-rose-500/50 text-left cursor-pointer"
            >
              <div className="text-[11px] text-theme-muted">Brand Room Assets</div>
              <div className="text-lg font-bold font-mono tabular-nums text-theme-main mt-0.5">
                {brandRoom?.totalAssets ?? 0}
              </div>
              <div className="text-[10px] text-emerald-400">
                {brandRoom?.approvedAssets ?? 0} approved
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("cms")}
              className="p-3 rounded-xl border border-theme-main bg-theme-main/40 hover:border-blue-500/50 text-left cursor-pointer"
            >
              <div className="text-[11px] text-theme-muted flex items-center gap-1">
                <FileText className="w-3 h-3" /> Published Blog Posts
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-theme-main mt-0.5">
                {catalog?.publishedBlogPosts ?? queues?.cmsPublishedPosts ?? 0}
              </div>
              <div className="text-[10px] text-theme-muted">Synced to /blog</div>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigateTab("brand-room")}
              className="flex-1 py-2 px-3 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Brand Room</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("seo")}
              className="py-2 px-3 rounded-xl border border-theme-main bg-theme-elevated text-xs font-semibold text-theme-main cursor-pointer"
            >
              SEO Audit
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("comms-integrations")}
              className="py-2 px-3 rounded-xl border border-theme-main bg-theme-elevated text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Outbox & Integrations"
              aria-label="Open Outbox and Integrations"
            >
              <MailCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Outbox</span>
              <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-theme-main/60 border border-theme-main">
                {queues?.outboxFailed ?? 0}
              </span>
            </button>
          </div>
        </div>

        {/* Real Runtime Telemetry */}
        <div className="p-5 rounded-2xl border border-theme-main bg-theme-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <Cpu className="w-4 h-4 text-blue-400" />
              Infrastructure &amp; AI State
            </h3>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 font-bold">
              {stats.systemHealth?.status?.toUpperCase() || "OPERATIONAL"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl border border-theme-main bg-theme-main/40">
              <div className="text-theme-muted text-[11px] mb-1 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-theme-accent" /> Uptime
              </div>
              <div className="font-mono font-bold tabular-nums text-theme-main">
                {Math.floor((stats.systemHealth?.uptimeSeconds || 0) / 60)} mins
              </div>
            </div>

            <div className="p-3 rounded-xl border border-theme-main bg-theme-main/40">
              <div className="text-theme-muted text-[11px] mb-1 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-400" /> {dbEngineLabel}
              </div>
              <div className="font-mono font-bold tabular-nums text-theme-main">
                {stats.systemHealth?.databaseSizeKb || 0} KB
              </div>
            </div>

            <div className="p-3 rounded-xl border border-theme-main bg-theme-main/40">
              <div className="text-theme-muted text-[11px] mb-1 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" /> AI Model
              </div>
              <div className="font-mono font-semibold text-[11px] text-theme-main truncate">
                {aiConfigured
                  ? stats.systemHealth?.activeTextModel || "Gemini Configured"
                  : "Editorial Engine"}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-theme-main bg-theme-main/40">
              <div className="text-theme-muted text-[11px] mb-1 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-400" /> AI Latency
              </div>
              <div className="font-mono font-bold tabular-nums text-theme-main">
                {latencyDisplay}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab("system-health")}
              className="py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              Health <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("systems-inventory")}
              className="py-2 rounded-xl border border-theme-main bg-theme-elevated hover:bg-theme-main text-xs font-semibold text-theme-main transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              Systems Inventory <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split: Tenant Identities + Recent Audit Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 p-5 rounded-2xl border border-theme-main bg-theme-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-theme-main">Tenant Identities</h3>
            <span className="text-xs font-mono tabular-nums text-theme-muted">
              {stats.totalWorkspaces} Total
            </span>
          </div>

          <div className="space-y-3">
            {Object.entries(stats.workspacesByIdentity || {}).map(([type, count]) => {
              const numericCount = typeof count === "number" ? count : Number(count) || 0;
              const total = stats.totalWorkspaces || 1;
              const percent = Math.round((numericCount / total) * 100);
              const barColor = type === "artist" ? "bg-rose-500" : "bg-blue-500";
              return (
                <div key={type} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="capitalize font-medium text-theme-main">{type} OS</span>
                    <span className="text-theme-muted font-mono tabular-nums">
                      {numericCount} ({percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-theme-elevated overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.max(percent, numericCount > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 p-5 rounded-2xl border border-theme-main bg-theme-card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-theme-main flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-400" />
              Recent Administrative Audit Stream ({stats.totalAuditEventsCount} total)
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("activity")}
              className="text-[11px] text-theme-accent hover:underline font-semibold cursor-pointer"
            >
              Full Audit Log →
            </button>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-theme-muted py-6 text-center">
              No administrative mutations recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-theme-main/60">
              {auditLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-2 overflow-hidden">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-theme-elevated text-theme-main shrink-0">
                      {log.action}
                    </span>
                    <span className="text-theme-main truncate">
                      {typeof log.details === "string"
                        ? log.details
                        : log.details
                        ? JSON.stringify(log.details)
                        : log.targetId}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-theme-muted shrink-0 whitespace-nowrap sm:pl-2">
                    {log.adminEmail} · {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
