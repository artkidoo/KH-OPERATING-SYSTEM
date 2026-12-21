import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MousePointerClick,
  RefreshCw,
} from "lucide-react";
import { api } from "../../services/api";
import type { ReleasePostReleaseIntelligence } from "../../types";

export const ReleaseIntelligencePanel: React.FC<{
  workspaceId: string;
  releaseId: string;
  onSelectTab: (tab: "campaign" | "readiness" | "destinations" | "intelligence") => void;
}> = ({ workspaceId, releaseId, onSelectTab }) => {
  const [data, setData] = useState<ReleasePostReleaseIntelligence | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.releaseDistribution.getIntelligence(workspaceId, releaseId);
      setData(res.intelligence);
    } catch (err: any) {
      setError(err?.message || "Could not load release intelligence.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, releaseId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="bento-card p-6 flex items-center gap-2 text-xs text-[var(--bento-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading post-release intelligence...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bento-card p-5 text-xs text-rose-400">
        {error || "Release intelligence unavailable."}
      </div>
    );
  }

  const platformEntries = Object.entries(data.smartLinkEngagement.clicksByPlatform || {}).sort(
    (a, b) => b[1] - a[1]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bento-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
            Post-Release Intelligence
          </p>
          <h3 className="text-sm font-bold text-[var(--bento-text)]">
            {data.releaseTitle} · Performance &amp; Destination Status
          </h3>
          <p className="text-[11px] text-[var(--bento-muted)]">
            Verified streaming data and KeedoHub smart-link engagement are strictly separated with clear sources.
          </p>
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

      {/* 1. Verified Streaming Metrics (Strictly Honest) */}
      <div className="bento-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#FF1E1E]" />
            <h4 className="text-xs font-bold text-[var(--bento-text)]">Verified Streaming &amp; Platform Metrics</h4>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-300 font-bold">
            {data.streamingMetrics.availability === "available"
              ? `Source: ${data.streamingMetrics.source}`
              : "Connection Required"}
          </span>
        </div>
        {data.streamingMetrics.availability === "unavailable_no_verified_source" ? (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex items-start gap-2.5 text-xs text-[var(--bento-muted)] leading-relaxed">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[var(--bento-text)]">No verified DSP streaming metrics connected</p>
              <p>{data.streamingMetrics.reason}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
              <p className="text-[10px] font-mono text-[var(--bento-subtle)]">Streams</p>
              <p className="text-lg font-extrabold text-[var(--bento-text)] tabular-nums">
                {data.streamingMetrics.metrics?.streams ?? "—"}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 2. Measured KeedoHub Smart-Link Engagement */}
      <div className="bento-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <MousePointerClick className="w-4 h-4 text-[#FF1E1E]" />
            <h4 className="text-xs font-bold text-[var(--bento-text)]">
              KeedoHub Smart-Link Engagement (Not Streams)
            </h4>
          </div>
          <span className="text-[10px] font-mono text-[var(--bento-subtle)]">
            {data.smartLinkEngagement.lastUpdatedAt
              ? `Last event: ${new Date(data.smartLinkEngagement.lastUpdatedAt).toLocaleString()}`
              : "No tracked events yet"}
          </span>
        </div>

        <p className="text-[11px] text-[var(--bento-muted)]">{data.smartLinkEngagement.disclosure}</p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Smart-Link Views", value: data.smartLinkEngagement.pageViews },
            { label: "Outbound Clicks", value: data.smartLinkEngagement.smartLinkClicks },
            { label: "Pre-Save Clicks", value: data.smartLinkEngagement.preSaveClicks },
            { label: "Fan Signups", value: data.smartLinkEngagement.attributedFanSignups },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5"
            >
              <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--bento-subtle)]">
                {stat.label}
              </p>
              <p className="text-xl font-extrabold font-['Space_Grotesk'] text-[var(--bento-text)] tabular-nums mt-1">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {platformEntries.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--bento-border)]">
            <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--bento-subtle)]">
              Clicks by Destination
            </p>
            <div className="flex flex-wrap gap-2">
              {platformEntries.map(([plat, count]) => (
                <span
                  key={plat}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[11px] font-mono text-[var(--bento-text)]"
                >
                  <span className="capitalize">{plat}</span>
                  <span className="font-bold text-[#FF1E1E]">{count}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {data.smartLinkEngagement.utmSources.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--bento-border)]">
            <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--bento-subtle)]">
              Campaign Attribution (UTM Sources)
            </p>
            <div className="flex flex-wrap gap-2">
              {data.smartLinkEngagement.utmSources.map((u) => (
                <span
                  key={u.source}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[11px] font-mono text-[var(--bento-text)]"
                >
                  <span>{u.source}</span>
                  <span className="text-[var(--bento-subtle)]">{u.events}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Destination Availability Matrix */}
      <div className="bento-card p-5 space-y-3">
        <div className="inline-flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#FF1E1E]" />
          <h4 className="text-xs font-bold text-[var(--bento-text)]">Destination Availability</h4>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {data.destinationAvailability.map((d) => {
            const ok = d.status === "verified" || d.status === "enabled";
            return (
              <div
                key={d.key}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    {ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <p className="text-xs font-bold text-[var(--bento-text)] truncate">{d.label}</p>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)] leading-snug">{d.note}</p>
                </div>
                {d.url && (
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1 text-[var(--bento-subtle)] hover:text-white shrink-0"
                    aria-label={`Open ${d.label}`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Actionable Factual Recommendations */}
      {data.recommendations.length > 0 && (
        <div className="bento-card p-5 space-y-3">
          <h4 className="text-xs font-bold text-[var(--bento-text)]">Recommended Next Steps</h4>
          <div className="space-y-2">
            {data.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-[var(--bento-text)]">{rec.title}</p>
                  <p className="text-[11px] text-[var(--bento-muted)]">{rec.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab(rec.targetTab)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--bento-elevated)] hover:bg-[#FF1E1E] hover:text-white px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] transition-colors cursor-pointer shrink-0"
                >
                  <span>{rec.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
