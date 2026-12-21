import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  RefreshCw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { api } from "../../services/api";
import {
  READINESS_STAGE_LABELS,
  type DistributionReadinessStage,
} from "../../utils/releaseOperations";
import type {
  DistributionEventView,
  DistributionSubmissionView,
  DistributorProviderStatusView,
} from "../../types";

export const ReleaseDistributionControlCard: React.FC<{
  workspaceId: string;
  releaseId: string;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
  onUpdated?: () => Promise<void> | void;
}> = ({ workspaceId, releaseId, onNotify, onUpdated }) => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"prepare" | "submit" | "retry" | null>(null);
  const [stage, setStage] = useState<DistributionReadinessStage>("missing_info");
  const [distStatus, setDistStatus] = useState<string>("not_submitted");
  const [provider, setProvider] = useState<DistributorProviderStatusView | null>(null);
  const [blockingReasons, setBlockingReasons] = useState<string[]>([]);
  const [submissions, setSubmissions] = useState<DistributionSubmissionView[]>([]);
  const [events, setEvents] = useState<DistributionEventView[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.releaseDistribution.getReleaseDistribution(workspaceId, releaseId);
      setStage(res.distribution.readinessStage);
      setDistStatus(res.distribution.distributionStatus);
      setProvider(res.distribution.provider);
      setBlockingReasons(res.distribution.blockingReasons || []);
      setSubmissions(res.distribution.submissions || []);
      setEvents(res.distribution.events || []);
      setLastError(res.distribution.distributionLastError);
    } catch (err: any) {
      onNotify(err?.message || "Failed to load distributor status.", "error");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, releaseId, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePrepare = async () => {
    setBusy("prepare");
    try {
      const res = await api.releaseDistribution.prepareSubmission(workspaceId, releaseId);
      onNotify(
        res.reused
          ? "Existing idempotent preparation package is already up to date."
          : "Validated distribution package prepared. No external delivery sent yet.",
        "success"
      );
      await load();
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Fix blocking readiness checks before preparing delivery.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handleSubmit = async () => {
    setBusy("submit");
    try {
      const res = await api.releaseDistribution.submitRelease(workspaceId, releaseId);
      onNotify(
        res.deduplicated
          ? "Release submission already recorded for this package."
          : "Release submitted to configured distributor.",
        "success"
      );
      await load();
      await onUpdated?.();
    } catch (err: any) {
      onNotify(
        err?.message ||
          "Distributor connection is unavailable. Your release was NOT marked submitted.",
        "info"
      );
      await load();
    } finally {
      setBusy(null);
    }
  };

  const handleRetry = async (submissionId: string) => {
    setBusy("retry");
    try {
      await api.releaseDistribution.retrySubmission(workspaceId, releaseId, submissionId);
      onNotify("Retry succeeded.", "success");
      await load();
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Retry could not complete.", "error");
      await load();
    } finally {
      setBusy(null);
    }
  };

  const stageMeta = READINESS_STAGE_LABELS[stage] || READINESS_STAGE_LABELS.missing_info;
  const stageBadgeClass =
    stageMeta.tone === "success"
      ? "bg-emerald-500/12 text-emerald-400 border-emerald-500/30"
      : stageMeta.tone === "danger"
      ? "bg-rose-500/12 text-rose-400 border-rose-500/30"
      : stageMeta.tone === "warning"
      ? "bg-amber-500/12 text-amber-400 border-amber-500/30"
      : "bg-sky-500/12 text-sky-300 border-sky-500/30";

  if (loading) {
    return (
      <div className="bento-card p-5 flex items-center gap-2 text-xs text-[var(--bento-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading distribution workflow...</span>
      </div>
    );
  }

  const latestSub = submissions[0];

  return (
    <div className="bento-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
              Distributor Delivery
            </span>
            <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${stageBadgeClass}`}>
              {stageMeta.label}
            </span>
            <span className="text-[10px] font-mono text-[var(--bento-subtle)]">
              Status: {distStatus}
            </span>
          </div>
          <p className="text-xs text-[var(--bento-muted)] max-w-2xl leading-relaxed">
            {stageMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePrepare()}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[#FF1E1E]/60 px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
          >
            {busy === "prepare" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5 text-[#FF1E1E]" />}
            <span>Prepare Package</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF1E1E] hover:bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {busy === "submit" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Submit Release</span>
          </button>
        </div>
      </div>

      {/* Honest Provider Connection State */}
      {provider && (
        <div
          className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
            provider.configured
              ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-200"
              : "border-amber-500/30 bg-amber-500/8 text-amber-100"
          }`}
        >
          {provider.configured ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0">
            <p className="font-bold">
              {provider.configured
                ? `Connected Distributor: ${provider.displayName}`
                : "External Distributor Connection Unavailable"}
            </p>
            <p className="text-[11px] opacity-90 leading-relaxed">
              {provider.configured
                ? "Submissions and signed status webhooks are active."
                : "No accredited DDEX/API distributor is configured on this server yet. You can prepare and validate packages now; clicking Submit will honestly report unavailable without marking your release distributed."}
            </p>
            {!provider.configured && provider.missingEnvVars.length > 0 && (
              <p className="text-[10px] font-mono opacity-80">
                Required server config: {provider.missingEnvVars.join(", ")}
              </p>
            )}
          </div>
        </div>
      )}

      {lastError && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 flex items-start gap-2 text-xs text-rose-200">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{lastError}</span>
        </div>
      )}

      {blockingReasons.length > 0 && (
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-rose-400 font-bold">
            Blocking Issues ({blockingReasons.length})
          </p>
          <ul className="space-y-1 text-[11px] text-[var(--bento-muted)] list-disc list-inside">
            {blockingReasons.slice(0, 5).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Latest Submission Snapshot & Retry */}
      {latestSub && (
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-bold text-[var(--bento-text)]">
              Latest Package · <span className="font-mono uppercase">{latestSub.status}</span>
            </p>
            <p className="text-[10px] font-mono text-[var(--bento-subtle)] truncate">
              Key: {latestSub.idempotencyKey.slice(0, 32)}… · Attempts: {latestSub.attemptCount}
              {latestSub.providerSubmissionId ? ` · Partner ID: ${latestSub.providerSubmissionId}` : ""}
            </p>
          </div>
          {latestSub.status === "failed" && latestSub.retryable && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleRetry(latestSub.id)}
              className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
            >
              Retry Submission
            </button>
          )}
        </div>
      )}

      {/* Recent Operational Events */}
      {events.length > 0 && (
        <div className="space-y-2 pt-1 border-t border-[var(--bento-border)]">
          <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--bento-subtle)] font-bold inline-flex items-center gap-1.5">
            <Clock className="w-3 h-3" />
            Distribution Activity ({events.length})
          </p>
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
            {events.slice(0, 8).map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-2 text-[11px] rounded-lg bg-[var(--bento-bg)] px-3 py-2 border border-[var(--bento-border)]"
              >
                <span className="text-[var(--bento-text)] leading-snug">{ev.message}</span>
                <span className="text-[10px] font-mono text-[var(--bento-subtle)] shrink-0">
                  {new Date(ev.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
