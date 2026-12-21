import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Disc3,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { api } from "../../services/api";
import type { DistributionEventView, DistributorProviderStatusView } from "../../types";

export const AdminDistributionPanel: React.FC<{
  currentUserRole: string;
}> = ({ currentUserRole }) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [summary, setSummary] = useState<{
    totalReleases: number;
    stageCounts: Record<string, number>;
    totalSubmissions: number;
    failedSubmissions: number;
    pressKitsEnabled: number;
    publicSmartLinksEnabled: number;
  } | null>(null);
  const [providers, setProviders] = useState<DistributorProviderStatusView[]>([]);
  const [releases, setReleases] = useState<any[]>([]);
  const [events, setEvents] = useState<DistributionEventView[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.releaseDistribution.adminGetOverview();
      setSummary(res.summary);
      setProviders(res.providers || []);
      setReleases(res.releases || []);
      setEvents(res.recentEvents || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load distribution operations overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRetry = async (releaseId: string, submissionId?: string) => {
    if (!canMutate) return;
    setRetryingId(releaseId);
    setNote(null);
    try {
      await api.releaseDistribution.adminRetrySubmission(releaseId, submissionId);
      setNote("Submission retry succeeded.");
      await load();
    } catch (err: any) {
      setNote(err?.message || "Retry could not complete.");
      await load();
    } finally {
      setRetryingId(null);
    }
  };

  if (loading) {
    return (
      <div className="bento-card p-6 flex items-center gap-2 text-xs text-[var(--bento-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading distribution operations...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bento-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FF1E1E]/12 border border-[#FF1E1E]/30 flex items-center justify-center">
            <Disc3 className="w-4 h-4 text-[#FF1E1E]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              Release Distribution Operations
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">
              Monitor artist releases, readiness stages, provider configuration (no secrets exposed), and delivery events.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {note && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100">
          {note}
        </div>
      )}

      {/* Provider Config Readiness (Secrets Never Exposed) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {providers.map((p) => (
          <div key={p.id} className="bento-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {p.configured ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                )}
                <span className="text-xs font-bold text-[var(--bento-text)]">{p.displayName}</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--bento-bg)] border border-[var(--bento-border)] text-[var(--bento-muted)]">
                {p.connectionStatus}
              </span>
            </div>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Webhook path: <span className="font-mono">{p.webhookPath}</span>
            </p>
            {p.missingEnvVars.length > 0 && (
              <p className="text-[10px] font-mono text-amber-300">
                Missing server env: {p.missingEnvVars.join(", ")}
              </p>
            )}
          </div>
        ))}
        {summary && (
          <div className="bento-card p-4 grid grid-cols-3 gap-2">
            {[
              { label: "Releases", value: summary.totalReleases },
              { label: "Smart Links", value: summary.publicSmartLinksEnabled },
              { label: "Press Kits", value: summary.pressKitsEnabled },
              { label: "Ready", value: summary.stageCounts.ready_for_distribution || 0 },
              { label: "Submitted", value: summary.stageCounts.submitted || 0 },
              { label: "Failures", value: summary.failedSubmissions },
            ].map((stat) => (
              <div key={stat.label} className="rounded-lg bg-[var(--bento-bg)] p-2.5 border border-[var(--bento-border)]">
                <p className="text-[10px] font-mono text-[var(--bento-subtle)]">{stat.label}</p>
                <p className="text-base font-extrabold text-[var(--bento-text)] tabular-nums">{stat.value}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Release Roster */}
      <div className="bento-card p-4 space-y-3 overflow-x-auto">
        <p className="text-xs font-bold text-[var(--bento-text)]">Artist Releases ({releases.length})</p>
        {releases.length === 0 ? (
          <p className="text-xs text-[var(--bento-muted)]">No artist releases recorded yet.</p>
        ) : (
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead>
              <tr className="border-b border-[var(--bento-border)] text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                <th className="py-2 pr-3">Release</th>
                <th className="py-2 pr-3">Artist</th>
                <th className="py-2 pr-3">Stage</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Public Hub</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bento-border)]">
              {releases.slice(0, 40).map((rel) => (
                <tr key={rel.id} className="hover:bg-[var(--bento-elevated)]/30">
                  <td className="py-2.5 pr-3 font-semibold text-[var(--bento-text)]">{rel.title}</td>
                  <td className="py-2.5 pr-3 text-[var(--bento-muted)]">{rel.artistName}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{rel.readinessStage}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px]">{rel.distributionStatus}</td>
                  <td className="py-2.5 pr-3 text-[11px] text-[var(--bento-muted)]">
                    {rel.publicEnabled ? "Smart Link" : "Private"}
                    {rel.pressKitEnabled ? " · Press Kit" : ""}
                  </td>
                  <td className="py-2.5 text-right">
                    {canMutate && rel.latestSubmissionStatus === "failed" && rel.latestSubmissionRetryable ? (
                      <button
                        type="button"
                        disabled={retryingId === rel.id}
                        onClick={() => void handleRetry(rel.id, rel.latestSubmissionId)}
                        className="rounded-lg bg-amber-600 hover:bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        {retryingId === rel.id ? "Retrying..." : "Retry"}
                      </button>
                    ) : rel.blockingCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-400">
                        <AlertTriangle className="w-3 h-3" />
                        {rel.blockingCount} issue(s)
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-[var(--bento-subtle)]">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Operational Events */}
      <div className="bento-card p-4 space-y-2.5">
        <p className="text-xs font-bold text-[var(--bento-text)] inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#FF1E1E]" />
          Recent Distribution Events ({events.length})
        </p>
        {events.length === 0 ? (
          <p className="text-xs text-[var(--bento-muted)]">No distribution operational events logged yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-[11px]"
              >
                <span className="text-[var(--bento-text)]">{ev.message}</span>
                <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                  {ev.actorType} · {new Date(ev.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
