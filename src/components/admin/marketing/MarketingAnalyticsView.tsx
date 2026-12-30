import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, RefreshCw } from "lucide-react";
import { api } from "../../../services/api";
import { FAMILY_CODE, STATUS_LABEL } from "./marketingHelpers";

export const MarketingAnalyticsView: React.FC = () => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.khMarketing.getAnalytics>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.khMarketing.getAnalytics();
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load marketing analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-xs text-theme-muted">
        <RefreshCw className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading real database metrics…</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="border border-[#FF1E1E]/40 rounded-xl p-6 text-center space-y-2 text-xs">
        <p className="font-bold text-theme-main">Analytics unavailable</p>
        <p className="text-theme-muted">{error}</p>
      </div>
    );
  }

  const m = data.internalMetrics;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
        <div>
          <h3 className="text-base font-extrabold tracking-tight text-theme-main flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#FF1E1E]" />
            <span>Marketing Operations Analytics</span>
          </h3>
          <p className="text-xs text-theme-muted mt-0.5">
            Source: {data.reportingSource} · Refreshed {new Date(data.lastRefreshedAt).toLocaleString()}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-theme-main bg-theme-card text-theme-muted hover:text-theme-main inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Real Database Totals */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 border border-theme-main rounded-xl bg-theme-card divide-y sm:divide-y-0 sm:divide-x divide-theme-main overflow-hidden">
        {[
          { label: "Campaigns", value: m.totalCampaigns, sub: `${m.activeCampaigns} active` },
          { label: "Total Posts", value: m.totalPosts, sub: `${m.approvedPosts} approved` },
          { label: "Published", value: m.publishedPosts, sub: "confirmed records" },
          { label: "Carousels", value: m.carouselsCount, sub: `${m.exportedCarouselsCount} exported` },
          { label: "Motion Videos", value: m.motionAssetsCount, sub: `${m.renderedVideosCount} MP4 rendered` },
          { label: "Publish Jobs", value: m.publishJobsCount, sub: `${m.aiGeneratedImagesCount} AI images` },
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 space-y-1">
            <p className="text-[11px] font-mono uppercase text-theme-muted">{kpi.label}</p>
            <p className="text-2xl font-mono font-bold tabular-nums text-theme-main">{kpi.value}</p>
            <p className="text-[11px] text-theme-muted">{kpi.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Status & Family Breakdown */}
        <div className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-bold text-theme-main">Posts by Workflow Status</h4>
          <div className="divide-y divide-theme-main/60 text-xs">
            {Object.entries(m.byStatus).map(([status, count]) => (
              <div key={status} className="py-2 flex items-center justify-between">
                <span className="text-theme-main">
                  {STATUS_LABEL[status as keyof typeof STATUS_LABEL] || status}
                </span>
                <span className="font-mono font-bold tabular-nums text-theme-main">{count}</span>
              </div>
            ))}
          </div>

          <h4 className="text-sm font-bold text-theme-main pt-3 border-t border-theme-main">
            Posts by Creative Family
          </h4>
          <div className="divide-y divide-theme-main/60 text-xs">
            {Object.entries(m.byFamily).map(([fam, count]) => (
              <div key={fam} className="py-2 flex items-center justify-between">
                <span className="text-theme-main">
                  {FAMILY_CODE[fam as keyof typeof FAMILY_CODE] || fam}
                </span>
                <span className="font-mono font-bold tabular-nums text-theme-main">{count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Campaigns & Channels */}
        <div className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-bold text-theme-main">Campaign Breakdown</h4>
          <div className="divide-y divide-theme-main/60 text-xs">
            {m.byCampaign.length === 0 ? (
              <p className="py-4 text-theme-muted">No campaigns recorded yet.</p>
            ) : (
              m.byCampaign.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-theme-main truncate">{c.name}</p>
                    <p className="text-[10px] font-mono text-theme-muted uppercase">{c.status}</p>
                  </div>
                  <span className="font-mono tabular-nums text-theme-muted shrink-0">
                    {c.posts} posts · {c.approved} approved · {c.published} pub
                  </span>
                </div>
              ))
            )}
          </div>

          <h4 className="text-sm font-bold text-theme-main pt-3 border-t border-theme-main">
            Channel Publishing History
          </h4>
          <div className="divide-y divide-theme-main/60 text-xs">
            {Object.keys(m.byChannel).length === 0 ? (
              <p className="py-3 text-theme-muted">No publishing jobs recorded yet.</p>
            ) : (
              Object.entries(m.byChannel).map(([ch, stats]) => (
                <div key={ch} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-medium text-theme-main capitalize">{ch.replace(/_/g, " ")}</span>
                  <span className="font-mono tabular-nums text-theme-muted">
                    {stats.total} total · {stats.published} pub · {stats.manual} manual · {stats.failed} fail
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Honest External Metrics Availability */}
      <div className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-3">
        <div>
          <h4 className="text-sm font-bold text-theme-main">External Channel &amp; Search Metrics</h4>
          <p className="text-xs text-theme-muted mt-0.5">{data.externalMetricsAvailable.note}</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            { label: "Platform Engagement", ok: data.externalMetricsAvailable.platformEngagement },
            { label: "Audience Reach", ok: data.externalMetricsAvailable.audienceReach },
            { label: "Website Traffic", ok: data.externalMetricsAvailable.websiteTraffic },
            { label: "Search Performance", ok: data.externalMetricsAvailable.searchPerformance },
          ].map((ex) => (
            <div key={ex.label} className="border border-theme-main rounded-lg p-3 space-y-1">
              <p className="font-semibold text-theme-main">{ex.label}</p>
              <p className={`text-[11px] font-mono ${ex.ok ? "text-emerald-500" : "text-theme-muted"}`}>
                {ex.ok ? "Ready to sync" : "Unavailable (not connected)"}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
