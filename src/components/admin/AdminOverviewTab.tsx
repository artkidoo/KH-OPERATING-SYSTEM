import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  Disc3,
  Factory,
  LifeBuoy,
  MailCheck,
  Megaphone,
  RefreshCw,
} from "lucide-react";
import { AdminOverviewStats, SystemAdminRole } from "../../types";
import { api } from "../../services/api";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import { AdminOverviewSkeleton } from "../skeletons/ModuleSkeletons";

interface AdminOverviewTabProps {
  stats: AdminOverviewStats | null;
  loading: boolean;
  currentUserRole: SystemAdminRole;
  onRefresh: () => void;
  onNavigateTab: (
    tabId: string,
    opts?: {
      jobId?: string | null;
      workspaceId?: string | null;
      search?: string | null;
      queueView?: "jobs" | "requests";
      deliveryView?: "review" | "deliveries" | "library";
    }
  ) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  stats,
  loading,
  currentUserRole,
  onRefresh,
  onNavigateTab,
}) => {
  const [marketingToday, setMarketingToday] = useState<{
    date: string;
    awaitingApproval: number;
    upcomingCampaigns: number;
    scheduledToday: number;
    recentlyCompleted: number;
    attentionItems: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    api.khMarketing
      .getToday()
      .then((res) => {
        if (active && res?.metrics) {
          setMarketingToday({
            date: res.todayIso,
            awaitingApproval: res.metrics.awaitingApproval,
            upcomingCampaigns: res.metrics.upcomingCampaigns,
            scheduledToday: res.metrics.scheduledToday,
            recentlyCompleted: res.metrics.recentlyCompleted,
            attentionItems: res.metrics.attentionCount,
          });
        }
      })
      .catch(() => {
        if (active) setMarketingToday(null);
      });
    return () => {
      active = false;
    };
  }, [stats?.totalUsers, loading]);

  if (loading && !stats) {
    return <AdminOverviewSkeleton />;
  }

  if (!stats) return null;

  const canFullAdmin = hasFullAdminAccess(currentUserRole);
  const queues = stats.operationalQueues;
  const alerts = stats.operationalAlerts || [];
  const auditLogs = stats.recentAuditLogs || [];
  const dbEngineLabel =
    stats.systemHealth?.dbEngine === "postgres" ? "PostgreSQL" : "JSON Store";
  const aiConfigured = stats.systemHealth?.aiStatus === "healthy";

  const billingIssueCount =
    (queues?.failedPayments ?? 0) +
    (queues?.graceSubscriptions ?? 0) +
    (queues?.pastDueSubscriptions ?? 0);
  const blockedOrOverdueCount = (queues?.blockedJobs ?? 0) + (queues?.overdueJobs ?? 0);

  // Actionable queues only — canonical IDs, role-aware click targets
  const triageRows: Array<{
    id: string;
    label: string;
    value: number;
    target: string;
    opts?: { queueView?: "jobs" | "requests"; deliveryView?: "review" | "deliveries" | "library" };
    fullAdminOnly?: boolean;
    tone: "red" | "amber" | "neutral";
  }> = [
    {
      id: "unassigned",
      label: "Unassigned Requests",
      value: queues?.unassignedRequests ?? 0,
      target: "production-queue",
      opts: { queueView: "requests" },
      fullAdminOnly: true,
      tone: (queues?.unassignedRequests ?? 0) > 0 ? "amber" : "neutral",
    },
    {
      id: "qc",
      label: "Pending Approvals / QC",
      value: (queues?.pendingQcJobs ?? 0) + (queues?.clientReviewJobs ?? 0),
      target: "content-delivery",
      opts: { deliveryView: "review" },
      fullAdminOnly: true,
      tone: (queues?.pendingQcJobs ?? 0) + (queues?.clientReviewJobs ?? 0) > 0 ? "amber" : "neutral",
    },
    {
      id: "blocked",
      label: "Blocked / Overdue",
      value: blockedOrOverdueCount,
      target: "production-queue",
      opts: { queueView: "jobs" },
      fullAdminOnly: true,
      tone: blockedOrOverdueCount > 0 ? "red" : "neutral",
    },
    {
      id: "billing",
      label: "Payment / Billing Alerts",
      value: billingIssueCount,
      target: "billing",
      tone: billingIssueCount > 0 ? "red" : "neutral",
    },
    {
      id: "support",
      label: "Open Support Cases",
      value: stats.openSupportTickets,
      target: "support",
      tone: stats.criticalTicketsCount > 0 ? "red" : stats.openSupportTickets > 0 ? "amber" : "neutral",
    },
    {
      id: "outbox",
      label: "Failed Email Deliveries",
      value: queues?.outboxFailed ?? 0,
      target: "comms-integrations",
      tone: (queues?.outboxFailed ?? 0) > 0 ? "red" : "neutral",
    },
  ];

  const platformSnapshot = [
    { label: "Users", value: stats.totalUsers, detail: `+${stats.newUsersLast7Days} last 7d`, target: "users", fullAdminOnly: false },
    { label: "Artist Workspaces", value: stats.totalWorkspaces, detail: `${stats.activeWorkspaces} active`, target: "ws-mgmt", fullAdminOnly: false },
    { label: "Active Releases", value: stats.activeReleases, detail: `${stats.activeCampaigns} campaigns`, target: "release-registry", fullAdminOnly: false },
    { label: "Active Production", value: stats.activeProjects, detail: `${stats.totalDeliverables} deliverables`, target: "production-queue", fullAdminOnly: true },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Command Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--bento-border)]">
        <div className="space-y-1">
          <div className="text-[11px] font-mono text-[var(--bento-muted)]">
            {dbEngineLabel} · {stats.systemHealth?.dbRecordsCount || 0} records · {stats.systemHealth?.status || "operational"}
          </div>
          <p className="text-xs text-[var(--bento-muted)]">
            Real-time operational queues across artists, releases, production, billing, and email delivery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canFullAdmin ? (
            <button
              type="button"
              onClick={() => onNavigateTab("production-queue", { queueView: "jobs" })}
              className="px-3.5 py-2 rounded-lg bg-theme-accent text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap"
            >
              <Factory className="w-3.5 h-3.5" />
              <span>Production Queue</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateTab("support")}
              className="px-3.5 py-2 rounded-lg bg-theme-accent text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap"
            >
              <LifeBuoy className="w-3.5 h-3.5" />
              <span>Support Cases</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateTab("release-registry")}
            className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Disc3 className="w-3.5 h-3.5" />
            <span>Releases</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3 py-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Actionable Triage Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-[var(--bento-border)] rounded-xl bg-[var(--bento-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] overflow-hidden">
        {triageRows.map((item) => {
          const disabled = Boolean(item.fullAdminOnly && !canFullAdmin);
          if (disabled) {
            return (
              <div
                key={item.id}
                title="Full admin role required to open production queues"
                className="p-4 text-left flex flex-col justify-between gap-2 opacity-70"
              >
                <span className="text-[11px] font-medium text-[var(--bento-muted)] leading-snug">
                  {item.label}
                </span>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-2xl font-mono font-bold tabular-nums text-[var(--bento-text)]">
                    {item.value}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--bento-subtle)]">admin</span>
                </div>
              </div>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateTab(item.target, item.opts)}
              className="p-4 text-left hover:bg-[var(--bento-elevated)]/45 transition-colors cursor-pointer flex flex-col justify-between gap-2"
            >
              <span className="text-[11px] font-medium text-[var(--bento-muted)] leading-snug">
                {item.label}
              </span>
              <span
                className={`text-2xl font-mono font-bold tabular-nums ${
                  item.tone === "red"
                    ? "text-red-500"
                    : item.tone === "amber"
                    ? "text-amber-500"
                    : "text-[var(--bento-text)]"
                }`}
              >
                {item.value}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Alerts */}
      {alerts.length > 0 && (
        <section className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-500">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Attention Required ({alerts.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {alerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => onNavigateTab(alert.targetTab)}
                className="p-3 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-amber-500/45 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] font-mono font-semibold text-[var(--bento-muted)]">
                    {alert.severity} · {alert.title}
                  </div>
                  <p className="text-xs text-[var(--bento-text)] line-clamp-2">{alert.detail}</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Marketing Today (real database counts) */}
      {marketingToday && (
        <section className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#FF1E1E]" />
              <h2 className="text-xs font-bold text-[var(--bento-text)]">Marketing Today</h2>
              <span className="text-[11px] font-mono text-[var(--bento-muted)]">{marketingToday.date}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => onNavigateTab("marketing-publishing")}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Publishing Desk
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("marketing-overview")}
                className="text-[#FF1E1E] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Open KH Marketing <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] border border-[var(--bento-border)] rounded-lg overflow-hidden">
            {[
              { label: "Awaiting Approval", value: marketingToday.awaitingApproval, tab: "marketing-publishing", warn: marketingToday.awaitingApproval > 0 },
              { label: "Upcoming Campaigns", value: marketingToday.upcomingCampaigns, tab: "marketing-strategy", warn: false },
              { label: "Scheduled Today", value: marketingToday.scheduledToday, tab: "marketing-calendar", warn: marketingToday.scheduledToday > 0 },
              { label: "Recently Completed", value: marketingToday.recentlyCompleted, tab: "marketing-library", warn: false },
              { label: "Needs Attention", value: marketingToday.attentionItems, tab: "marketing-publishing", warn: marketingToday.attentionItems > 0 },
            ].map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => onNavigateTab(m.tab)}
                className="px-3 py-2.5 text-left hover:bg-[var(--bento-elevated)]/40 transition-colors cursor-pointer"
              >
                <div className="text-[11px] text-[var(--bento-muted)] leading-snug">{m.label}</div>
                <div className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${m.warn ? "text-[#FF1E1E]" : "text-[var(--bento-text)]"}`}>
                  {m.value}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Three Operational Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Platform Counts */}
        <section className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <h2 className="text-xs font-bold text-[var(--bento-text)]">Active Footprint</h2>
            <button
              type="button"
              onClick={() => onNavigateTab("ws-mgmt")}
              className="text-[11px] font-semibold text-[var(--accent-pill-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Artists <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-[var(--bento-border)]">
            {platformSnapshot.map((row) => {
              const disabled = Boolean(row.fullAdminOnly && !canFullAdmin);
              if (disabled) {
                return (
                  <div
                    key={row.label}
                    className="w-full py-2.5 flex items-center justify-between text-left px-1 opacity-75"
                  >
                    <div>
                      <div className="text-xs font-medium text-[var(--bento-text)]">{row.label}</div>
                      <div className="text-[11px] text-[var(--bento-muted)]">{row.detail}</div>
                    </div>
                    <span className="font-mono text-base font-bold tabular-nums text-[var(--bento-text)]">
                      {row.value}
                    </span>
                  </div>
                );
              }
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={() => onNavigateTab(row.target)}
                  className="w-full py-2.5 flex items-center justify-between text-left hover:bg-[var(--bento-elevated)]/30 px-1 rounded transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-medium text-[var(--bento-text)]">{row.label}</div>
                    <div className="text-[11px] text-[var(--bento-muted)]">{row.detail}</div>
                  </div>
                  <span className="font-mono text-base font-bold tabular-nums text-[var(--bento-text)]">
                    {row.value}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Finance, Support & Integrations */}
        <section className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <h2 className="text-xs font-bold text-[var(--bento-text)]">Finance &amp; Delivery Health</h2>
            <button
              type="button"
              onClick={() => onNavigateTab("comms-integrations")}
              className="text-[11px] font-semibold text-[var(--accent-pill-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Integrations <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-[var(--bento-border)] text-xs">
            <button
              type="button"
              onClick={() => onNavigateTab("billing")}
              className="w-full py-2.5 flex items-center justify-between hover:bg-[var(--bento-elevated)]/30 px-1 rounded cursor-pointer"
            >
              <span className="text-[var(--bento-muted)] inline-flex items-center gap-2">
                <CreditCard className="w-3.5 h-3.5" /> Failed / Pending Payments
              </span>
              <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
                {(queues?.failedPayments ?? 0) + (queues?.pendingPayments ?? 0)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("support")}
              className="w-full py-2.5 flex items-center justify-between hover:bg-[var(--bento-elevated)]/30 px-1 rounded cursor-pointer"
            >
              <span className="text-[var(--bento-muted)] inline-flex items-center gap-2">
                <LifeBuoy className="w-3.5 h-3.5" /> Critical Support Tickets
              </span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  stats.criticalTicketsCount > 0 ? "text-red-500" : "text-[var(--bento-text)]"
                }`}
              >
                {stats.criticalTicketsCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("comms-integrations")}
              className="w-full py-2.5 flex items-center justify-between hover:bg-[var(--bento-elevated)]/30 px-1 rounded cursor-pointer"
            >
              <span className="text-[var(--bento-muted)] inline-flex items-center gap-2">
                <MailCheck className="w-3.5 h-3.5" /> Email Outbox Failed / Pending
              </span>
              <span className="font-mono font-bold tabular-nums text-[var(--bento-text)]">
                {queues?.outboxFailed ?? 0} / {queues?.outboxPending ?? 0}
              </span>
            </button>
            <div className="py-2.5 flex items-center justify-between px-1">
              <span className="text-[var(--bento-muted)]">AI Runtime</span>
              <span className="font-mono text-[11px] text-[var(--bento-text)]">
                {aiConfigured ? stats.systemHealth?.activeTextModel || "Configured" : "Deterministic fallback"}
              </span>
            </div>
          </div>
        </section>

        {/* Direct Operations Links */}
        <section className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <h2 className="text-xs font-bold text-[var(--bento-text)]">Operational Areas</h2>
            <span className="text-[11px] font-mono text-[var(--bento-muted)]">
              {stats.systemHealth?.databaseSizeKb || 0} KB
            </span>
          </div>
          <div className="divide-y divide-[var(--bento-border)] text-xs">
            {[
              { label: "Creative Identity Studio", meta: "Proposals & approval", target: "creative-identity" },
              { label: "Document Templates", meta: `${queues?.pendingDocumentRequests ?? 0} pending requests`, target: "document-studio" },
              { label: "Journal & Opportunities", meta: `${stats.catalogHealth?.publishedBlogPosts ?? queues?.cmsPublishedPosts ?? 0} published posts`, target: "cms" },
              { label: "System Health & Inventory", meta: `${Math.floor((stats.systemHealth?.uptimeSeconds || 0) / 60)}m uptime`, target: "diagnostics" },
            ].map((item) => (
              <button
                key={item.target}
                type="button"
                onClick={() => onNavigateTab(item.target)}
                className="w-full py-2.5 flex items-center justify-between hover:bg-[var(--bento-elevated)]/30 px-1 rounded text-left cursor-pointer"
              >
                <div>
                  <div className="font-medium text-[var(--bento-text)]">{item.label}</div>
                  <div className="text-[11px] text-[var(--bento-muted)]">{item.meta}</div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--bento-muted)] shrink-0" />
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Administrative Activity */}
      <section className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
          <h2 className="text-xs font-bold text-[var(--bento-text)]">
            Recent Administrative Activity ({stats.totalAuditEventsCount})
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab("activity")}
            className="text-[11px] font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
          >
            Full Audit Log →
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-[var(--bento-muted)] py-6 text-center">
            No administrative actions recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--bento-border)]">
            {auditLogs.slice(0, 8).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[var(--accent-pill-text)] shrink-0">
                    {log.action}
                  </span>
                  <span className="text-[var(--bento-subtle)]">·</span>
                  <span className="text-[var(--bento-text)] truncate">
                    {typeof log.details === "string"
                      ? log.details
                      : log.details
                      ? JSON.stringify(log.details)
                      : log.targetId}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[var(--bento-muted)] whitespace-nowrap tabular-nums shrink-0">
                  {log.adminEmail} · {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
