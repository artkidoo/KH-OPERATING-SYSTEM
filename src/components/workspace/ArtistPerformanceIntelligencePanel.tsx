import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
import type {
  ArtistGrowthIntelligence,
  GrowthIntegrationStatus,
  Release,
  ReleasePerformanceComparisonItem,
} from "../../types";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Link2,
  Plus,
} from "lucide-react";

export const ArtistPerformanceIntelligencePanel: React.FC<{
  workspaceId: string;
  releases: Release[];
  intelligence: ArtistGrowthIntelligence | null;
  onRefreshIntelligence?: () => Promise<void> | void;
  onNotify?: (msg: string, type?: "success" | "info" | "error") => void;
  onNavigateTarget?: (section: string, subTab?: string, releaseId?: string) => void;
}> = ({
  workspaceId,
  releases,
  intelligence,
  onRefreshIntelligence,
  onNotify,
  onNavigateTarget,
}) => {
  const [loading, setLoading] = useState(true);
  const [attribution, setAttribution] = useState<Awaited<
    ReturnType<typeof api.growth.getAttribution>
  > | null>(null);
  const [integrations, setIntegrations] = useState<GrowthIntegrationStatus[]>([]);

  // Artist-entered release outcome form
  const [showLogForm, setShowLogForm] = useState(false);
  const [logReleaseId, setLogReleaseId] = useState("");
  const [logStreams, setLogStreams] = useState("");
  const [logPreSaves, setLogPreSaves] = useState("");
  const [logPlaylistAdds, setLogPlaylistAdds] = useState("");
  const [logShares, setLogShares] = useState("");
  const [logNotes, setLogNotes] = useState("");
  const [savingLog, setSavingLog] = useState(false);

  const activeReleases = releases.filter((r) => !r.archived && r.status !== "cancelled");

  const loadData = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const [attrRes, intRes] = await Promise.all([
        api.growth.getAttribution(workspaceId),
        api.growth.getIntegrations(workspaceId),
      ]);
      setAttribution(attrRes);
      setIntegrations(intRes.integrations || []);
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLogOutcomes = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetRelId = logReleaseId || activeReleases[0]?.id;
    if (!targetRelId) return;
    setSavingLog(true);
    try {
      await api.growth.importAttributionMetrics(workspaceId, {
        releaseId: targetRelId,
        streamsEntered: Number(logStreams) || 0,
        preSavesEntered: Number(logPreSaves) || 0,
        playlistAddsEntered: Number(logPlaylistAdds) || 0,
        sharesEntered: Number(logShares) || 0,
        notes: logNotes.trim() || undefined,
      });
      setShowLogForm(false);
      setLogStreams("");
      setLogPreSaves("");
      setLogPlaylistAdds("");
      setLogShares("");
      setLogNotes("");
      await Promise.all([loadData(), onRefreshIntelligence?.()]);
      onNotify?.("Self-reported release outcomes saved.", "success");
    } catch (err: any) {
      onNotify?.(err?.message || "Unable to save release outcomes", "error");
    } finally {
      setSavingLog(false);
    }
  };

  const comparisons: ReleasePerformanceComparisonItem[] =
    attribution?.releaseComparisons || intelligence?.releaseComparisons || [];

  const measured = attribution?.measuredEvents;
  const entered = attribution?.artistEnteredSummary;

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="space-y-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              Release &amp; Campaign Intelligence
            </p>
            <h2 className="text-lg font-bold text-[var(--bento-text)]">
              Measured Smart-Link Attribution vs. Artist-Entered Outcomes
            </h2>
            <p className="text-xs text-[var(--bento-muted)] max-w-2xl">
              KeedoHub keeps measured platform interactions strictly separate from artist-entered DSP stats and marks disconnected platforms honestly as unavailable.
            </p>
          </div>
          {activeReleases.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!logReleaseId) setLogReleaseId(activeReleases[0].id);
                setShowLogForm((v) => !v);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 text-xs font-bold text-white cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Artist-Entered Stats</span>
            </button>
          )}
        </div>

        {/* Summary Provenance Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 text-xs">
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 sm:p-4 space-y-2 tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-emerald-400 font-bold">
                KeedoHub Measured (30d)
              </span>
              <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            </div>
            <p className="text-lg sm:text-2xl font-bold text-[var(--bento-text)]">
              {measured?.totalEvents ?? 0} tracked events
            </p>
            <div className="text-[11px] text-[var(--bento-muted)] space-y-1">
              <p>
                Top UTM Sources:{" "}
                {measured?.topSources?.length
                  ? measured.topSources.slice(0, 3).map((s) => `${s.source} (${s.count})`).join(", ")
                  : "No tagged campaigns recorded yet"}
              </p>
              <p>
                Top Outbound DSPs:{" "}
                {measured?.topPlatforms?.length
                  ? measured.topPlatforms.slice(0, 3).map((p) => `${p.platform} (${p.count})`).join(", ")
                  : "None clicked yet"}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 sm:p-4 space-y-2 tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-amber-400 font-bold">
                Artist-Entered Outcomes
              </span>
              <BarChart3 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            </div>
            <p className="text-lg sm:text-2xl font-bold text-[var(--bento-text)]">
              {(entered?.releases.streamsEntered ?? 0).toLocaleString()} streams logged
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Pre-saves: {entered?.releases.preSavesEntered ?? 0} · Playlist adds:{" "}
              {entered?.releases.playlistAddsEntered ?? 0} · Shares: {entered?.releases.sharesEntered ?? 0}
            </p>
          </div>

          <div className="col-span-2 lg:col-span-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 sm:p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-[var(--bento-subtle)] font-bold">
                External DSP Telemetry
              </span>
              <Link2 className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0" />
            </div>
            <p className="text-sm font-bold text-[var(--bento-text)]">
              {integrations.filter((i) => i.status === "Not connected").length} Platforms Disconnected
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Live Spotify/Apple/YouTube/Audiomack stream feeds are not auto-synced; enter real dashboard totals manually above.
            </p>
          </div>
        </div>
      </section>

      {/* Manual Outcome Logger */}
      {showLogForm && (
        <form
          onSubmit={handleLogOutcomes}
          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              Record Self-Reported DSP / Campaign Outcomes
            </h3>
            <button
              type="button"
              onClick={() => setShowLogForm(false)}
              className="text-[var(--bento-muted)] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <select
              value={logReleaseId}
              onChange={(e) => setLogReleaseId(e.target.value)}
              aria-label="Select release for outcome entry"
              className="sm:col-span-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            >
              {activeReleases.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={logStreams}
              onChange={(e) => setLogStreams(e.target.value)}
              placeholder="Streams"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="number"
              min={0}
              value={logPreSaves}
              onChange={(e) => setLogPreSaves(e.target.value)}
              placeholder="Pre-saves"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="number"
              min={0}
              value={logPlaylistAdds}
              onChange={(e) => setLogPlaylistAdds(e.target.value)}
              placeholder="Playlist adds"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="number"
              min={0}
              value={logShares}
              onChange={(e) => setLogShares(e.target.value)}
              placeholder="Shares"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={logNotes}
              onChange={(e) => setLogNotes(e.target.value)}
              placeholder="Source / takeaway notes (e.g. Spotify for Artists Week 2)"
              className="sm:col-span-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <button
              type="submit"
              disabled={savingLog}
              className="min-h-[40px] rounded-xl bg-theme-accent px-4 font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {savingLog ? "Saving..." : "Save Self-Reported Stats"}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Release Comparison Matrix */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
        <h3 className="text-sm font-bold text-[var(--bento-text)]">
          Multi-Release Strategy &amp; Performance Comparison ({comparisons.length})
        </h3>
        {loading ? (
          <p className="text-xs text-[var(--bento-muted)] py-4">Loading release comparisons...</p>
        ) : comparisons.length === 0 ? (
          <p className="text-xs text-[var(--bento-muted)]">
            Create your first release to compare smart-link CTR, campaign execution, and reported outcomes across drops.
          </p>
        ) : (
          <div className="space-y-3">
            {comparisons.map((rel) => (
              <article
                key={rel.releaseId}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 sm:p-4 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums"
              >
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onNavigateTarget?.("releases", "creative", rel.releaseId)}
                    className="text-sm font-bold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] text-left cursor-pointer"
                  >
                    {rel.title}
                  </button>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    {rel.releaseType} · {rel.releaseDate || "Date TBA"}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--bento-subtle)] uppercase">
                    Distribution: {rel.distributionStatus}
                    {rel.distributorProvider ? ` (${rel.distributorProvider})` : ""}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="font-mono text-[10px] uppercase text-emerald-400 font-bold">
                    KeedoHub Measured
                  </p>
                  <p className="text-[var(--bento-text)]">
                    Views: {rel.keedohubMeasured.pageViews} · Link clicks: {rel.keedohubMeasured.smartLinkClicks}
                  </p>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    Fan signups: {rel.keedohubMeasured.consentedFanSignups}
                    {rel.keedohubMeasured.clickThroughRatePct !== null
                      ? ` · CTR ${rel.keedohubMeasured.clickThroughRatePct}%`
                      : ""}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="font-mono text-[10px] uppercase text-amber-400 font-bold">
                    Artist-Entered
                  </p>
                  {rel.artistEntered.hasOutcomes ? (
                    <>
                      <p className="text-[var(--bento-text)]">
                        Streams: {(rel.artistEntered.streams ?? 0).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-[var(--bento-muted)]">
                        Pre-saves: {rel.artistEntered.preSaves ?? 0} · Playlist adds:{" "}
                        {rel.artistEntered.playlistAdds ?? 0}
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-[var(--bento-subtle)]">No external stats entered yet</p>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="font-mono text-[10px] uppercase text-[var(--accent-pill-text)] font-bold">
                    Campaign Execution
                  </p>
                  <p className="text-[var(--bento-text)]">
                    Posts published: {rel.campaignExecution.publishedContentCount} / {rel.campaignExecution.totalContentCount}
                  </p>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    Playlist pitches: {rel.campaignExecution.playlistPitchCount} · Public page:{" "}
                    {rel.publicEnabled ? "Live" : "Private"}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Unavailable External Sources Disclosure */}
      {attribution?.unavailableExternalPlatforms && attribution.unavailableExternalPlatforms.length > 0 && (
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex items-start gap-2.5 text-xs text-[var(--bento-muted)]">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-[var(--bento-text)]">Unavailable External Sources</p>
            <ul className="space-y-0.5 text-[11px]">
              {attribution.unavailableExternalPlatforms.map((u) => (
                <li key={u.platform}>
                  <strong className="text-[var(--bento-text)]">{u.platform}:</strong> {u.reason}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
