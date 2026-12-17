import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Mail,
  Play,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { api } from "../../services/api";
import type { AdminLifecycleOverview, SystemAdminRole } from "../../types";

interface LifecycleCommandTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

export const LifecycleCommandTab: React.FC<LifecycleCommandTabProps> = ({
  currentUserRole,
  onRefreshStats,
}) => {
  const [overview, setOverview] = useState<AdminLifecycleOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sweepNotice, setSweepNotice] = useState<string | null>(null);

  const canRunSweep = currentUserRole === "super_admin" || currentUserRole === "admin";

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.lifecycle.getAdminOverview();
      setOverview(res.overview);
    } catch (err: any) {
      setError(err?.message || "Failed to load lifecycle telemetry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRunSweep = async (triggerRetentionAlerts: boolean) => {
    if (!canRunSweep) return;
    setSweeping(true);
    setSweepNotice(null);
    setError(null);
    try {
      const res = await api.lifecycle.runAdminEvaluateSweep({ triggerRetentionAlerts });
      setOverview(res.overview);
      setSweepNotice(
        `Evaluated ${res.sweep.evaluated} workspace(s) · ${res.sweep.transitions} state transition(s) · ${res.sweep.retentionTriggered} retention alert(s) dispatched · ${res.sweep.retentionSuppressed} capped/suppressed.`
      );
      onRefreshStats?.();
    } catch (err: any) {
      setError(err?.message || "Failed to execute lifecycle evaluation sweep.");
    } finally {
      setSweeping(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="bento-card p-6 text-xs text-[var(--bento-muted)]">
        Loading member activation &amp; lifecycle telemetry...
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="bento-card p-6 space-y-3 border-red-500/40">
        <div className="flex items-center gap-2 text-red-500 font-bold text-sm">
          <AlertTriangle className="w-4 h-4" />
          <span>Lifecycle Command Unavailable</span>
        </div>
        <p className="text-xs text-[var(--bento-muted)]">{error}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-3.5 py-2 rounded-xl bg-[#FF1E1E] text-white text-xs font-bold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!overview) return null;

  const { totals } = overview;

  return (
    <div className="space-y-6 text-left">
      {/* Header & Admin Actions */}
      <div className="bento-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
            <Activity className="w-3.5 h-3.5" />
            <span>Phase 25 · Member Activation &amp; Lifecycle Command</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            Discovery, Onboarding, Activation &amp; Retention Telemetry
          </h2>
          <p className="text-xs text-[var(--bento-muted)]">
            All metrics derived live from persisted workspace identities, production deliverables, outbox logs, and idempotent lifecycle events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading || sweeping}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          {canRunSweep && (
            <>
              <button
                type="button"
                onClick={() => void handleRunSweep(false)}
                disabled={sweeping}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[#FF1E1E]/50 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 text-[#FF1E1E]" />
                <span>{sweeping ? "Running..." : "Evaluate States"}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleRunSweep(true)}
                disabled={sweeping}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF1E1E] hover:bg-[#e01818] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{sweeping ? "Processing..." : "Evaluate + Retention Sweep"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {sweepNotice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{sweepNotice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-500">
          {error}
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          {
            label: "Total Workspaces",
            value: totals.totalWorkspaces,
            sub: totals.brandWorkspaces > 0
              ? `${totals.artistWorkspaces} Artist · ${totals.brandWorkspaces} Historical Brand`
              : `${totals.artistWorkspaces} Artist workspaces`,
          },
          {
            label: "Onboarding Done",
            value: `${totals.onboardingCompletionRatePct}%`,
            sub: `${totals.onboardingCompleted} done · ${totals.onboardingSkipped} skipped`,
          },
          {
            label: "Activated Rate",
            value: `${totals.activationRatePct}%`,
            sub: `${totals.activatedWorkspaces} activated workspaces`,
          },
          {
            label: "Dormant / Returning",
            value: `${totals.dormantWorkspaces} / ${totals.returningWorkspaces}`,
            sub: "14d inactivity threshold",
          },
          {
            label: "Pro Memberships",
            value: totals.activeMembershipWorkspaces,
            sub: `${totals.membershipEligibleWorkspaces} high-usage eligible`,
          },
          {
            label: "Opt-Outs / Capped",
            value: `${overview.notificationHealth.optedOutWorkspaces} / ${overview.notificationHealth.frequencyCappedEvents}`,
            sub: `Email: ${overview.notificationHealth.providerReadiness}`,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bento-card p-3.5 space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-muted)]">
              {kpi.label}
            </p>
            <p className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] tabular-nums">
              {kpi.value}
            </p>
            <p className="text-[11px] text-[var(--bento-subtle)] tabular-nums truncate">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Funnel + 12-State Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Funnel */}
        <div className="lg:col-span-5 bento-card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--bento-border)] pb-3">
            <TrendingUp className="w-4 h-4 text-[#FF1E1E]" />
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Activation Funnel</h3>
          </div>
          <div className="space-y-3">
            {overview.activationFunnel.map((stage) => (
              <div key={stage.stage} className="space-y-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold text-[var(--bento-text)]">{stage.stage}</span>
                  <span className="font-mono text-[var(--bento-muted)]">
                    {stage.count} ({stage.ratePct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-[#FF1E1E] transition-all"
                    style={{ width: `${Math.min(100, stage.ratePct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 12-State Matrix */}
        <div className="lg:col-span-7 bento-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FF1E1E]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                12-State Lifecycle Distribution
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {overview.stateDistribution.map((row) => (
              <div
                key={row.state}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-[var(--bento-text)] truncate">
                    {row.state.replace(/_/g, " ")}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#FF1E1E] tabular-nums">
                    {row.count}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--bento-subtle)] tabular-nums">
                  Artist: {row.artistCount}
                  {row.brandCount > 0 ? ` · Historical Brand: ${row.brandCount}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Feature Adoption + Conversion Attribution + Email Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bento-card p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-[var(--bento-border)] pb-3">
            <BarChart3 className="w-4 h-4 text-[#FF1E1E]" />
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Feature Adoption</h3>
          </div>
          <div className="space-y-2.5">
            {overview.featureAdoption.map((feat) => (
              <div key={feat.feature} className="space-y-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--bento-text)] font-medium truncate pr-2">
                    {feat.feature}
                  </span>
                  <span className="font-mono text-[var(--bento-muted)] shrink-0">
                    {feat.workspacesUsing} ({feat.adoptionRatePct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${Math.min(100, feat.adoptionRatePct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bento-card p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-[var(--bento-border)] pb-3">
            <ShieldCheck className="w-4 h-4 text-[#FF1E1E]" />
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Conversion Attribution</h3>
          </div>
          {overview.conversionAttribution.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)] py-4">
              No conversion attribution events captured yet. Events populate cleanly on real signups and public handoffs.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--bento-border)] text-[10px] uppercase text-[var(--bento-muted)]">
                    <th className="py-1.5 pr-2">Source</th>
                    <th className="py-1.5 pr-2">Events</th>
                    <th className="py-1.5 pr-2">Activated</th>
                    <th className="py-1.5">Pro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bento-border)] tabular-nums">
                  {overview.conversionAttribution.map((attr) => (
                    <tr key={attr.source}>
                      <td className="py-2 pr-2 font-mono text-[11px] text-[var(--bento-text)]">
                        {attr.source}
                      </td>
                      <td className="py-2 pr-2 text-[var(--bento-muted)]">{attr.events}</td>
                      <td className="py-2 pr-2 text-[var(--bento-text)] font-semibold">
                        {attr.activatedWorkspaces}
                      </td>
                      <td className="py-2 text-emerald-500 font-semibold">{attr.proSubscriptions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bento-card p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-[var(--bento-border)] pb-3">
            <Mail className="w-4 h-4 text-[#FF1E1E]" />
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              Retention &amp; Outbox Health
            </h3>
          </div>
          <div className="divide-y divide-[var(--bento-border)] text-xs tabular-nums">
            <div className="flex justify-between py-2">
              <span className="text-[var(--bento-muted)]">Email Gateway</span>
              <span className="font-mono font-bold text-[var(--bento-text)] uppercase">
                {overview.notificationHealth.providerReadiness} ({overview.notificationHealth.activeProvider})
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[var(--bento-muted)]">Delivered / Disabled</span>
              <span className="font-mono text-[var(--bento-text)]">
                {overview.notificationHealth.delivered} / {overview.notificationHealth.disabled}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[var(--bento-muted)]">Pending / Failed / Dead</span>
              <span className="font-mono text-[var(--bento-text)]">
                {overview.notificationHealth.pending} / {overview.notificationHealth.failed} /{" "}
                {overview.notificationHealth.deadLetter}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[var(--bento-muted)]">Opted-Out Workspaces</span>
              <span className="font-mono font-bold text-[var(--bento-text)]">
                {overview.notificationHealth.optedOutWorkspaces}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[var(--bento-muted)]">Frequency-Capped Alerts</span>
              <span className="font-mono font-bold text-[var(--bento-text)]">
                {overview.notificationHealth.frequencyCappedEvents}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Lifecycle Events & Failures */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bento-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Recent Lifecycle Events</h3>
            <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
              {overview.recentEvents.length} shown
            </span>
          </div>
          {overview.recentEvents.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)] py-4">No lifecycle events recorded yet.</p>
          ) : (
            <div className="divide-y divide-[var(--bento-border)] max-h-80 overflow-y-auto">
              {overview.recentEvents.slice(0, 15).map((ev) => (
                <div key={ev.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold text-[var(--bento-text)] truncate">
                      {ev.eventType}
                    </p>
                    <p className="text-[10px] text-[var(--bento-subtle)] truncate">
                      {ev.source || "system"} {ev.workspaceId ? `· ${ev.workspaceId}` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--bento-muted)] shrink-0 tabular-nums">
                    {ev.createdAt.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bento-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Automation Failures</h3>
            <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
              {overview.automationFailures.length} issue(s)
            </span>
          </div>
          {overview.automationFailures.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto" />
              <p className="text-xs font-semibold text-[var(--bento-text)]">
                Zero failed lifecycle automation events
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--bento-border)] max-h-80 overflow-y-auto">
              {overview.automationFailures.map((fail) => (
                <div key={fail.id} className="py-2 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-red-500">{fail.eventType}</span>
                    <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                      {fail.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    {fail.lastError || "Unknown processing error"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LifecycleCommandTab;
