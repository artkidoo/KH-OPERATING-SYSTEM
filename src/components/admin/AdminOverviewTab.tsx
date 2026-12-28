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
  ArrowRight,
} from "lucide-react";
import { AdminOverviewStats } from "../../types";
import { AdminOverviewSkeleton } from "../skeletons/ModuleSkeletons";

interface AdminOverviewTabProps {
  stats: AdminOverviewStats | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigateTab: (
    tabId: string,
    opts?: { jobId?: string | null; workspaceId?: string | null; search?: string | null }
  ) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  stats,
  loading,
  onRefresh,
  onNavigateTab,
}) => {
  if (loading && !stats) {
    return <AdminOverviewSkeleton />;
  }

  if (!stats) return null;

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

  const billingIssueCount =
    (queues?.failedPayments ?? 0) +
    (queues?.graceSubscriptions ?? 0) +
    (queues?.pastDueSubscriptions ?? 0);
  const blockedOrOverdueCount = (queues?.blockedJobs ?? 0) + (queues?.overdueJobs ?? 0);

  const kpiCells = [
    {
      id: "users",
      label: "Users",
      value: stats.totalUsers,
      sub: `+${stats.newUsersLast7Days} this week`,
      subClass: "text-emerald-600 dark:text-emerald-400",
      icon: <Users className="w-4 h-4 text-[var(--accent-pill-text)]" />,
    },
    {
      id: "ws-mgmt",
      label: "Workspaces",
      value: stats.totalWorkspaces,
      sub: `${stats.activeWorkspaces} active`,
      subClass: "text-[var(--bento-subtle)]",
      icon: <HardDrive className="w-4 h-4 text-[var(--bento-muted)]" />,
    },
    {
      id: "requests",
      label: "Active Releases",
      value: stats.activeReleases,
      sub: `${stats.activeProjects} active projects`,
      subClass: "text-[var(--bento-subtle)]",
      icon: <Disc3 className="w-4 h-4 text-emerald-500" />,
    },
    {
      id: "review",
      label: "Deliverables",
      value: stats.totalDeliverables,
      sub: `${stats.pendingApprovals} pending review`,
      subClass: stats.pendingApprovals > 0 ? "text-amber-600 dark:text-amber-400" : "text-[var(--bento-subtle)]",
      icon: <Layers className="w-4 h-4 text-amber-500" />,
    },
    {
      id: "support",
      label: "Support Queue",
      value: stats.openSupportTickets,
      sub: `${stats.criticalTicketsCount} critical`,
      subClass: stats.criticalTicketsCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-[var(--bento-subtle)]",
      icon: <LifeBuoy className="w-4 h-4 text-rose-500" />,
    },
    {
      id: "system-health",
      label: "Platform Store",
      value: "Live",
      sub: `${dbEngineLabel} · ${stats.systemHealth?.dbRecordsCount || 0} rows`,
      subClass: "text-emerald-600 dark:text-emerald-400",
      icon: <ShieldCheck className="w-4 h-4 text-emerald-500" />,
    },
  ];

  const triageActions = [
    {
      id: "requests",
      label: "Intake & Briefs",
      count: queues?.unassignedRequests ?? 0,
      target: "requests",
      tone: (queues?.unassignedRequests ?? 0) > 0 ? "amber" : "neutral",
    },
    {
      id: "qc",
      label: "Internal QC",
      count: queues?.pendingQcJobs ?? 0,
      target: "review",
      tone: (queues?.pendingQcJobs ?? 0) > 0 ? "amber" : "neutral",
    },
    {
      id: "blocked",
      label: "Blocked / Overdue",
      count: blockedOrOverdueCount,
      target: "production-jobs",
      tone: blockedOrOverdueCount > 0 ? "red" : "neutral",
    },
    {
      id: "billing",
      label: "Billing Holds",
      count: billingIssueCount,
      target: "billing",
      tone: billingIssueCount > 0 ? "red" : "neutral",
    },
    {
      id: "support",
      label: "Open Support",
      count: stats.openSupportTickets,
      target: "support",
      tone: stats.openSupportTickets > 0 ? "amber" : "neutral",
    },
    {
      id: "outbox",
      label: "Outbox Failures",
      count: queues?.outboxFailed ?? 0,
      target: "comms-integrations",
      tone: (queues?.outboxFailed ?? 0) > 0 ? "red" : "neutral",
    },
  ];

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Compact Operational HQ Triage Strip */}
      <section className="workspace-os-stage relative overflow-hidden p-5 sm:p-6">
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
              <span className="h-[2px] w-4 bg-[var(--accent-color)] shrink-0" />
              <span>Admin HQ · Operational Triage</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)] font-medium">{dbEngineLabel}</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-emerald-500 font-semibold">
                {stats.systemHealth?.status || "Operational"}
              </span>
            </div>

            <div>
              <h1 className="text-xl sm:text-2xl font-bold font-['Space_Grotesk'] text-[var(--bento-text)] tracking-tight">
                Live Operations &amp; Platform Queue
              </h1>
              <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                Triage studio requests, clear QC and release artwork bottlenecks, resolve billing exceptions, and publish KH / CULTURE dispatches.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab("production-jobs")}
              className="px-3.5 py-2 rounded-lg bg-theme-accent text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap"
            >
              <Factory className="w-3.5 h-3.5" />
              <span>Production Engine</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("ws-mgmt")}
              className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
            >
              Workspaces
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("creative-identity")}
              className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
            >
              Creative Identity
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("artist-artwork")}
              className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
            >
              Artwork Engine
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("growth-discovery")}
              className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
            >
              Opportunities &amp; Feed
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[var(--accent-pill-text)]" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Operational Triage Counters */}
        <div className="mt-4 pt-4 border-t border-[var(--bento-border)] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {triageActions.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateTab(item.target)}
              className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)]/70 hover:border-[var(--accent-border)] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-medium text-[var(--bento-muted)] truncate">
                {item.label}
              </span>
              <span
                className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                  item.tone === "red"
                    ? "text-rose-500"
                    : item.tone === "amber"
                    ? "text-amber-500"
                    : "text-[var(--bento-text)]"
                }`}
              >
                {item.count}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Actionable Operational Alerts */}
      {alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5">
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
                className="p-3 rounded-xl border border-amber-500/25 bg-transparent hover:bg-amber-500/10 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-mono text-[9px] font-bold uppercase ${
                        alert.severity === "critical"
                          ? "text-red-500"
                          : alert.severity === "warning"
                          ? "text-amber-500"
                          : "text-[var(--bento-muted)]"
                      }`}
                    >
                      {alert.severity}
                    </span>
                    <span className="text-[var(--bento-subtle)]">·</span>
                    <span className="text-xs font-bold text-[var(--bento-text)] truncate">{alert.title}</span>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">{alert.detail}</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Unified Translucent KPI Telemetry Strip (Zero Heavy Cards) */}
      <div className="workspace-os-glass grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] overflow-hidden">
        {kpiCells.map((cell) => (
          <button
            key={cell.id}
            type="button"
            onClick={() => onNavigateTab(cell.id)}
            className="workspace-os-row p-4 text-left cursor-pointer group flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between text-[var(--bento-muted)]">
              <span className="text-xs font-medium">{cell.label}</span>
              {cell.icon}
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[var(--bento-text)]">
                {cell.value}
              </div>
              <div className={`text-[11px] font-medium mt-0.5 tabular-nums truncate ${cell.subClass}`}>
                {cell.sub}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Live Work Queues, Growth Studio & Runtime Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Work Queues */}
        <div className="workspace-os-glass p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
              <Factory className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <span>Production &amp; Billing Queues</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("attention")}
              className="text-[11px] text-[var(--accent-pill-text)] hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Attention</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="divide-y divide-[var(--bento-border)] text-xs">
            <button
              type="button"
              onClick={() => onNavigateTab("requests")}
              className="workspace-os-row w-full py-2.5 px-1.5 flex items-center justify-between rounded-lg cursor-pointer"
            >
              <span className="text-[var(--bento-muted)]">Unassigned Briefs</span>
              <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
                {queues?.unassignedRequests ?? 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("review")}
              className="workspace-os-row w-full py-2.5 px-1.5 flex items-center justify-between rounded-lg cursor-pointer"
            >
              <span className="text-[var(--bento-muted)]">Internal QC Pending</span>
              <span className="font-mono font-bold tabular-nums text-amber-500">
                {queues?.pendingQcJobs ?? 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("queue")}
              className="workspace-os-row w-full py-2.5 px-1.5 flex items-center justify-between rounded-lg cursor-pointer"
            >
              <span className="text-[var(--bento-muted)]">Blocked / Overdue</span>
              <span className="font-mono font-bold tabular-nums text-rose-500">
                {(queues?.blockedJobs ?? 0) + (queues?.overdueJobs ?? 0)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("billing")}
              className="workspace-os-row w-full py-2.5 px-1.5 flex items-center justify-between rounded-lg cursor-pointer"
            >
              <span className="text-[var(--bento-muted)] flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" /> Failed / Grace Billing
              </span>
              <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
                {(queues?.failedPayments ?? 0) +
                  (queues?.graceSubscriptions ?? 0) +
                  (queues?.pastDueSubscriptions ?? 0)}
              </span>
            </button>
          </div>
        </div>

        {/* Growth Studio & Blog CMS */}
        <div className="workspace-os-glass p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rose-500" />
              <span>Artist Catalog &amp; Public CMS</span>
            </h3>
            <span className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">Publishing</span>
          </div>

          <div className="divide-y divide-[var(--bento-border)] text-xs">
            <button
              type="button"
              onClick={() => onNavigateTab("artist-artwork")}
              className="workspace-os-row w-full py-2.5 px-1.5 flex items-center justify-between rounded-lg cursor-pointer"
            >
              <div className="text-left">
                <span className="text-[var(--bento-text)] font-medium block">Artwork Directions</span>
                <span className="text-[10px] text-emerald-500 tabular-nums">
                  {catalog?.totalProductsServices ?? 0} offerings · Artist creative supply
                </span>
              </div>
              <span className="text-base font-bold font-mono tabular-nums text-[var(--bento-text)]">
                {catalog?.totalProductsServices ?? brandRoom?.totalAssets ?? 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("cms")}
              className="workspace-os-row w-full py-2.5 px-1.5 flex items-center justify-between rounded-lg cursor-pointer"
            >
              <div className="text-left">
                <span className="text-[var(--bento-text)] font-medium flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" /> Published Blog Posts
                </span>
                <span className="text-[10px] text-[var(--bento-subtle)]">Synced live to /journal</span>
              </div>
              <span className="text-base font-bold font-mono tabular-nums text-[var(--bento-text)]">
                {catalog?.publishedBlogPosts ?? queues?.cmsPublishedPosts ?? 0}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigateTab("cms")}
              className="flex-1 py-2 px-3 rounded-xl bg-theme-accent text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Editorial CMS</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("seo")}
              className="py-2 px-3 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
            >
              SEO
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("comms-integrations")}
              className="py-2 px-3 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-semibold text-[var(--bento-text)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Outbox & Integrations"
              aria-label="Open Outbox and Integrations"
            >
              <MailCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span className="font-mono tabular-nums text-[11px]">{queues?.outboxFailed ?? 0}</span>
            </button>
          </div>
        </div>

        {/* Runtime Infrastructure */}
        <div className="workspace-os-glass p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-blue-500" />
              <span>Infrastructure &amp; AI State</span>
            </h3>
            <span className="font-mono text-[10px] text-emerald-500 font-bold uppercase">
              {stats.systemHealth?.status || "Operational"}
            </span>
          </div>

          <div className="divide-y divide-[var(--bento-border)] text-xs">
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--bento-muted)] flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" /> Uptime
              </span>
              <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
                {Math.floor((stats.systemHealth?.uptimeSeconds || 0) / 60)} mins
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--bento-muted)] flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-500" /> {dbEngineLabel}
              </span>
              <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
                {stats.systemHealth?.databaseSizeKb || 0} KB
              </span>
            </div>
            <div className="flex items-center justify-between py-2 gap-2">
              <span className="text-[var(--bento-muted)] flex items-center gap-1.5 shrink-0">
                <Zap className="w-3.5 h-3.5 text-amber-500" /> AI Engine
              </span>
              <span className="font-mono font-semibold text-[11px] text-[var(--bento-text)] truncate">
                {aiConfigured
                  ? stats.systemHealth?.activeTextModel || "Gemini Configured"
                  : "Editorial Engine"}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--bento-muted)] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-500" /> AI Latency
              </span>
              <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
                {latencyDisplay}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigateTab("system-health")}
              className="py-2 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-semibold text-[var(--bento-text)] transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Health</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("systems-inventory")}
              className="py-2 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-semibold text-[var(--bento-text)] transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Inventory</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split: Tenant Identities + Recent Audit Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 workspace-os-glass p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Tenant Identities</h3>
            <span className="text-xs font-mono tabular-nums text-[var(--bento-muted)]">
              {stats.totalWorkspaces} Total
            </span>
          </div>

          <div className="space-y-3.5">
            {Object.entries(stats.workspacesByIdentity || {})
              .filter(([type, count]) => type === "artist" || Number(count) > 0)
              .map(([type, count]) => {
                const numericCount = typeof count === "number" ? count : Number(count) || 0;
                const total = stats.totalWorkspaces || 1;
                const percent = Math.round((numericCount / total) * 100);
                const barColor = type === "artist" ? "bg-[var(--accent-color)]" : "bg-[var(--bento-subtle)]";
                const label = type === "artist" ? "Artist Workspace" : "Historical Brand (Retired)";
                return (
                  <div key={type} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--bento-text)]">{label}</span>
                      <span className="text-[var(--bento-muted)] font-mono tabular-nums">
                        {numericCount} ({percent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-sm bg-[var(--bento-border)] overflow-hidden">
                      <div
                        className={`h-full rounded-sm ${barColor}`}
                        style={{ width: `${Math.max(percent, numericCount > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        <div className="lg:col-span-8 workspace-os-glass p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-500" />
              <span>Recent Administrative Audit Stream</span>
              <span className="text-xs font-mono text-[var(--bento-subtle)] tabular-nums">
                ({stats.totalAuditEventsCount})
              </span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("activity")}
              className="text-[11px] text-[var(--accent-pill-text)] hover:underline font-bold cursor-pointer"
            >
              Full Log →
            </button>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)] py-6 text-center">
              No administrative mutations recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--bento-border)]">
              {auditLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="workspace-os-row py-2.5 px-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs rounded-lg"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-2 overflow-hidden">
                    <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)] shrink-0">
                      {log.action}
                    </span>
                    <span className="text-[var(--bento-subtle)] shrink-0">·</span>
                    <span className="text-[var(--bento-text)] truncate">
                      {typeof log.details === "string"
                        ? log.details
                        : log.details
                        ? JSON.stringify(log.details)
                        : log.targetId}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-[var(--bento-subtle)] shrink-0 whitespace-nowrap sm:pl-2 tabular-nums">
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
