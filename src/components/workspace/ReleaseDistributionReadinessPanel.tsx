import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileAudio,
  HelpCircle,
  Image as ImageIcon,
  RefreshCw,
  Save,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  IdentifierOriginStatus,
  ReadinessCheckItem,
  ReadinessCheckStatus,
  Release,
  ReleaseDistributionReadinessReport,
} from "../../types";

function getStatusBadge(status: ReadinessCheckStatus) {
  switch (status) {
    case "ready":
      return {
        label: "Ready",
        className: "bg-emerald-500/12 text-emerald-500 border border-emerald-500/30",
        icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />,
      };
    case "needs_attention":
      return {
        label: "Needs attention",
        className: "bg-rose-500/12 text-rose-400 border border-rose-500/30",
        icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
      };
    case "requires_confirmation":
      return {
        label: "Requires confirmation",
        className: "bg-amber-500/12 text-amber-400 border border-amber-500/30",
        icon: <HelpCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
      };
    default:
      return {
        label: "Not assessed",
        className: "bg-[var(--bento-bg)] text-[var(--bento-muted)] border border-[var(--bento-border)]",
        icon: <HelpCircle className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0" />,
      };
  }
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ReleaseDistributionReadinessPanel({
  workspaceId,
  release,
  onNotify,
  onNavigateSection,
  onSelectReleaseTab,
  onRefresh,
}: {
  workspaceId: string;
  release: Release;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
  onNavigateSection?: (section: string) => void;
  onSelectReleaseTab?: (tab: "overview" | "timeline" | "creative" | "content" | "links" | "results" | "readiness") => void;
  onRefresh: () => Promise<void> | void;
}) {
  const [profileId, setProfileId] = useState<string>("universal_ddex_baseline");
  const [report, setReport] = useState<ReleaseDistributionReadinessReport | null>(null);
  const [canEditRelease, setCanEditRelease] = useState(true);
  const [loading, setLoading] = useState(true);
  const [savingMeta, setSavingMeta] = useState(false);
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null);
  const [checkFilter, setCheckFilter] = useState<"all" | "actionable" | "ready">("all");

  // Inline Metadata & Identifier state
  const [explicitContent, setExplicitContent] = useState<"clean" | "explicit" | "unknown">(
    release.explicitContent || "unknown"
  );
  const [primaryLanguage, setPrimaryLanguage] = useState<string>(release.primaryLanguage || "");
  const [upcInput, setUpcInput] = useState<string>(release.upc || "");
  const [upcSource, setUpcSource] = useState<"artist_supplied" | "distributor_assigned" | "verified">(
    release.identifierMetadata?.upcSource || "artist_supplied"
  );

  // Per-track ISRC draft inputs
  const [trackIsrcDrafts, setTrackIsrcDrafts] = useState<Record<string, string>>({});
  const [trackIsrcSources, setTrackIsrcSources] = useState<
    Record<string, "artist_supplied" | "distributor_assigned" | "verified">
  >({});

  useEffect(() => {
    setExplicitContent(release.explicitContent || "unknown");
    setPrimaryLanguage(release.primaryLanguage || "");
    setUpcInput(release.upc || "");
    setUpcSource(release.identifierMetadata?.upcSource || "artist_supplied");
  }, [release.id, release.updatedAt, release.explicitContent, release.primaryLanguage, release.upc, release.identifierMetadata?.upcSource]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.releases.getDistributionReadiness(workspaceId, release.id, profileId);
      setReport(res.report);
      setCanEditRelease(res.permissions?.canEditRelease ?? true);

      const nextDrafts: Record<string, string> = {};
      const nextSources: Record<string, "artist_supplied" | "distributor_assigned" | "verified"> = {};
      for (const tr of res.report.audio.tracks) {
        nextDrafts[tr.trackId] = tr.isrc || "";
        const storedSrc = release.identifierMetadata?.tracks?.[tr.trackId]?.isrcSource;
        nextSources[tr.trackId] =
          storedSrc ||
          (tr.isrcStatus === "distributor_assigned" || tr.isrcStatus === "verified"
            ? tr.isrcStatus
            : "artist_supplied");
      }
      setTrackIsrcDrafts(nextDrafts);
      setTrackIsrcSources(nextSources);
    } catch (err: any) {
      onNotify(err?.message || "Unable to inspect release distribution readiness", "error");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, release.id, profileId, release.identifierMetadata, onNotify]);

  useEffect(() => {
    void loadReport();
  }, [loadReport, release.updatedAt]);

  const handleSaveComplianceAndUpc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    try {
      await api.releases.update(workspaceId, release.id, {
        explicitContent,
        primaryLanguage: primaryLanguage.trim(),
        upc: upcInput.trim(),
        identifierMetadata: {
          ...(release.identifierMetadata || {}),
          upcSource,
          upcConfirmed: upcSource === "verified",
        },
      });
      await onRefresh();
      await loadReport();
      onNotify("Release compliance metadata and UPC settings saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to update release readiness fields", "error");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveTrackIsrc = async (trackId: string) => {
    const nextIsrc = (trackIsrcDrafts[trackId] || "").trim();
    const nextSource = trackIsrcSources[trackId] || "artist_supplied";
    setSavingTrackId(trackId);
    try {
      if (trackId === "primary_audio") {
        await api.releases.update(workspaceId, release.id, {
          isrc: nextIsrc,
          identifierMetadata: {
            ...(release.identifierMetadata || {}),
            isrcSource: nextSource,
            isrcConfirmed: nextSource === "verified",
          },
        });
      } else {
        await api.releases.updateTrack(workspaceId, release.id, trackId, {
          isrc: nextIsrc,
          isrcSource: nextSource,
          isrcConfirmed: nextSource === "verified",
        });
      }
      await onRefresh();
      await loadReport();
      onNotify("Track ISRC saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to save track ISRC", "error");
    } finally {
      setSavingTrackId(null);
    }
  };

  const handleFixNavigation = (item: ReadinessCheckItem) => {
    const target = item.whereToFix.sectionTarget;
    if (item.whereToFix.releaseTab && onSelectReleaseTab && target === "releases") {
      onSelectReleaseTab(item.whereToFix.releaseTab === "results" || item.whereToFix.releaseTab === "overview" ? "creative" : item.whereToFix.releaseTab);
      return;
    }
    if (target && onNavigateSection) {
      onNavigateSection(target);
    }
  };

  if (loading && !report) {
    return (
      <div className="rounded-xl border border-[var(--bento-border)] p-6 text-xs text-[var(--bento-muted)]">
        Inspecting release artwork headers, master audio streams, identifiers, and rights…
      </div>
    );
  }

  if (!report) {
    return (
      <div className="rounded-xl border border-[var(--bento-border)] p-6 text-xs text-[var(--bento-muted)]">
        Distribution readiness inspection could not be loaded for this release.
      </div>
    );
  }

  const overallBadge = getStatusBadge(report.overallStatus);
  const filteredChecks = report.checks.filter((item) => {
    if (checkFilter === "ready") return item.status === "ready";
    if (checkFilter === "actionable") return item.status !== "ready";
    return true;
  });

  const isrcOriginLabel = (status: IdentifierOriginStatus) => {
    switch (status) {
      case "verified":
        return "Confirmed";
      case "distributor_assigned":
        return "Distributor-assigned";
      case "artist_supplied":
        return "Artist-supplied";
      case "invalid":
        return "Invalid format";
      default:
        return "Not entered";
    }
  };

  return (
    <div className="space-y-4">
      {/* Honest Preflight Summary Banner + Profile Switcher */}
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {overallBadge.icon}
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                Distribution Readiness Preflight:{" "}
                <span className="capitalize">{overallBadge.label}</span>
              </h3>
              <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${overallBadge.className}`}>
                {overallBadge.label}
              </span>
            </div>
            <p className="text-xs text-[var(--bento-muted)]">
              Preparation-only inspection · Works with zero connected streaming platforms · KeedoHub never sends releases to stores or generates ISRCs/UPCs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="dist-profile-select" className="text-[11px] font-medium text-[var(--bento-subtle)]">
              Requirement profile
            </label>
            <select
              id="dist-profile-select"
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              className="min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
            >
              {report.availableProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadReport()}
              disabled={loading}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Re-check</span>
            </button>
          </div>
        </div>

        {/* Summary Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 tabular-nums">
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
            <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Checks Ready</p>
            <p className="text-base font-bold text-emerald-500">
              {report.counts.ready}/{report.counts.total}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
            <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Needs Attention</p>
            <p className={`text-base font-bold ${report.counts.needs_attention > 0 ? "text-rose-400" : "text-[var(--bento-text)]"}`}>
              {report.counts.needs_attention}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
            <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Confirmations Needed</p>
            <p className={`text-base font-bold ${report.counts.requires_confirmation > 0 ? "text-amber-400" : "text-[var(--bento-text)]"}`}>
              {report.counts.requires_confirmation}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2">
            <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Not Assessed</p>
            <p className="text-base font-bold text-[var(--bento-muted)]">{report.counts.not_assessed}</p>
          </div>
        </div>
      </div>

      {/* Artwork & Release Compliance Grid */}
      <div className="grid gap-3 lg:grid-cols-2">
        {/* Artwork Header Inspection */}
        <div className="rounded-xl border border-[var(--bento-border)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h4 className="text-xs font-bold text-[var(--bento-text)]">Artwork Inspection</h4>
            </div>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("creative")}
                className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
              >
                Open Creative &amp; Rollout
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
            <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5">
              <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Detected Format</p>
              <p className="mt-0.5 font-semibold text-[var(--bento-text)]">
                {report.artwork.present ? report.artwork.format || "Uninspected URL" : "Missing"}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5">
              <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Dimensions</p>
              <p className="mt-0.5 font-semibold text-[var(--bento-text)]">
                {report.artwork.width && report.artwork.height
                  ? `${report.artwork.width} × ${report.artwork.height} px`
                  : "Not detected"}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5">
              <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Color Profile</p>
              <p className="mt-0.5 font-semibold text-[var(--bento-text)]">
                {report.artwork.colorProfileStatus === "srgb"
                  ? `sRGB (${report.artwork.iccProfileName || "Verified"})`
                  : report.artwork.colorProfileStatus === "rgb_untagged"
                  ? "RGB (Untagged ICC)"
                  : report.artwork.colorProfileStatus === "cmyk"
                  ? "CMYK (Print Mode)"
                  : report.artwork.colorProfileStatus === "non_srgb_icc"
                  ? `Non-sRGB (${report.artwork.iccProfileName || "ICC"})`
                  : report.artwork.colorProfileStatus === "grayscale"
                  ? "Grayscale"
                  : "Not inspected"}
              </p>
            </div>
            <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5">
              <p className="text-[10px] uppercase text-[var(--bento-subtle)]">File Integrity</p>
              <p className="mt-0.5 font-semibold text-[var(--bento-text)]">
                {report.artwork.sha256Matches === true
                  ? "SHA-256 verified"
                  : report.artwork.sha256Matches === false
                  ? "Checksum mismatch"
                  : report.artwork.present
                  ? "Present"
                  : "Missing"}
              </p>
            </div>
          </div>

          {(report.artwork.errors.length > 0 || report.artwork.warnings.length > 0) && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-[var(--bento-text)] space-y-1">
              {report.artwork.errors.map((err, idx) => (
                <p key={`art-err-${idx}`}>{err}</p>
              ))}
              {report.artwork.warnings.map((w, idx) => (
                <p key={`art-warn-${idx}`}>{w}</p>
              ))}
            </div>
          )}
        </div>

        {/* Release Compliance & UPC Editor */}
        <form onSubmit={handleSaveComplianceAndUpc} className="rounded-xl border border-[var(--bento-border)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[var(--bento-text)]">Compliance &amp; Release Barcode (UPC/EAN)</h4>
            <span className="text-[10px] font-mono text-[var(--bento-subtle)]">
              Never auto-generated
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                Explicit Content Advisory
              </label>
              <select
                value={explicitContent}
                disabled={!canEditRelease || savingMeta}
                onChange={(e) => setExplicitContent(e.target.value as "clean" | "explicit" | "unknown")}
                className="w-full min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
              >
                <option value="unknown">Not confirmed yet</option>
                <option value="clean">Clean / Non-Explicit</option>
                <option value="explicit">Explicit Lyrics / Content</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                Primary Language
              </label>
              <input
                type="text"
                value={primaryLanguage}
                disabled={!canEditRelease || savingMeta}
                onChange={(e) => setPrimaryLanguage(e.target.value)}
                placeholder="e.g. English, Yoruba, Instrumental"
                className="w-full min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                UPC / EAN Barcode (Optional)
              </label>
              <input
                type="text"
                value={upcInput}
                disabled={!canEditRelease || savingMeta}
                onChange={(e) => setUpcInput(e.target.value)}
                placeholder="Leave blank if distributor assigns"
                className="w-full min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)] tabular-nums"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                UPC Origin
              </label>
              <select
                value={upcSource}
                disabled={!canEditRelease || savingMeta}
                onChange={(e) =>
                  setUpcSource(e.target.value as "artist_supplied" | "distributor_assigned" | "verified")
                }
                className="w-full min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
              >
                <option value="artist_supplied">Artist-supplied (unverified)</option>
                <option value="distributor_assigned">Distributor-assigned</option>
                <option value="verified">Confirmed against GS1/distributor</option>
              </select>
            </div>
          </div>

          {canEditRelease && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[var(--bento-muted)]">
                Status: {isrcOriginLabel(report.identifiers.upc.status)}
                {report.identifiers.upc.formatKind ? ` (${report.identifiers.upc.formatKind})` : ""}
              </span>
              <button
                type="submit"
                disabled={savingMeta}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-theme-accent px-3 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingMeta ? "Saving..." : "Save Compliance"}</span>
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Track-by-Track Master Audio & ISRC Inspection */}
      <div className="rounded-xl border border-[var(--bento-border)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileAudio className="w-4 h-4 text-[var(--accent-pill-text)]" />
            <h4 className="text-xs font-bold text-[var(--bento-text)]">
              Audio Masters &amp; Track ISRCs ({report.audio.trackCount} track(s) · {report.audio.expectedRangeLabel})
            </h4>
          </div>
          <span className="text-[11px] text-[var(--bento-muted)] tabular-nums">
            Valid ISRCs: {report.identifiers.isrcSummary.tracksWithValidIsrc}/{report.identifiers.isrcSummary.totalTracks}
          </span>
        </div>

        {report.audio.tracks.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--bento-border)] p-3 text-xs text-[var(--bento-muted)]">
            No audio masters attached yet. Upload lossless WAV or FLAC track files in the Release music section above.
          </p>
        ) : (
          <div className="space-y-2.5">
            {report.audio.tracks.map((tr) => (
              <div
                key={tr.trackId}
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                      {tr.trackNumber}. {tr.title}
                    </p>
                    <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                      Detected: <span className="font-semibold text-[var(--bento-text)]">{tr.formatDetected}</span>{" "}
                      ({tr.lossless ? "Lossless" : "Lossy"}) ·{" "}
                      {tr.sampleRateHz ? `${(tr.sampleRateHz / 1000).toFixed(1)} kHz` : "Rate unknown"} ·{" "}
                      {tr.bitDepth ? `${tr.bitDepth}-bit` : "Bit depth n/a"} ·{" "}
                      {formatDuration(tr.durationSeconds)} ·{" "}
                      {tr.sha256Matches === true
                        ? "Checksum verified"
                        : tr.sha256Matches === false
                        ? "Checksum mismatch"
                        : tr.fileExists
                        ? "Readable"
                        : "Missing on disk"}
                    </p>
                  </div>
                </div>

                {(tr.errors.length > 0 || tr.warnings.length > 0) && (
                  <p className="text-[11px] text-rose-400">
                    {tr.errors[0] || tr.warnings[0]}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_190px_auto] gap-2 items-center">
                  <input
                    type="text"
                    value={trackIsrcDrafts[tr.trackId] ?? tr.isrc}
                    disabled={!canEditRelease || savingTrackId === tr.trackId}
                    onChange={(e) =>
                      setTrackIsrcDrafts((prev) => ({ ...prev, [tr.trackId]: e.target.value }))
                    }
                    placeholder="ISRC (e.g. NGKH12600142) or leave blank"
                    className="min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)] tabular-nums uppercase"
                  />
                  <select
                    value={trackIsrcSources[tr.trackId] || "artist_supplied"}
                    disabled={!canEditRelease || savingTrackId === tr.trackId}
                    onChange={(e) =>
                      setTrackIsrcSources((prev) => ({
                        ...prev,
                        [tr.trackId]: e.target.value as "artist_supplied" | "distributor_assigned" | "verified",
                      }))
                    }
                    className="min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2 text-xs text-[var(--bento-text)]"
                  >
                    <option value="artist_supplied">Artist-supplied</option>
                    <option value="distributor_assigned">Distributor-assigned</option>
                    <option value="verified">Confirmed ISRC</option>
                  </select>
                  {canEditRelease && (
                    <button
                      type="button"
                      disabled={savingTrackId === tr.trackId}
                      onClick={() => void handleSaveTrackIsrc(tr.trackId)}
                      className="min-h-9 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer disabled:opacity-50"
                    >
                      {savingTrackId === tr.trackId ? "Saving..." : "Save ISRC"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Independent Rights Separation: Master Recording vs Composition/Publishing */}
      <div className="rounded-xl border border-[var(--bento-border)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[var(--accent-pill-text)]" />
            <h4 className="text-xs font-bold text-[var(--bento-text)]">
              Rights &amp; Collaborator Splits (Separated Master vs. Composition)
            </h4>
          </div>
          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection("documents")}
              className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              Open Splits &amp; Documents
            </button>
          )}
        </div>

        <p className="text-[11px] text-[var(--bento-muted)]">{report.ownership.separationNotice}</p>

        <div className="grid gap-3 md:grid-cols-2">
          {/* Master Recording Splits */}
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[var(--bento-text)]">Master Recording Ownership</p>
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(report.ownership.master.status).className}`}>
                {getStatusBadge(report.ownership.master.status).label}
              </span>
            </div>
            <p className="text-xs text-[var(--bento-muted)] tabular-nums">
              Declared Total:{" "}
              <span className="font-bold text-[var(--bento-text)]">
                {report.ownership.master.totalPercentage !== null ? `${report.ownership.master.totalPercentage}%` : "Not declared"}
              </span>{" "}
              · Split sheet executed: {report.ownership.master.executed ? "Yes" : "No"}
              {report.ownership.master.disputed ? " · Disputed" : ""}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">{report.ownership.master.disclosure}</p>
            {report.ownership.master.collaborators && report.ownership.master.collaborators.length > 0 && (
              <div className="border-t border-[var(--bento-border)] pt-2 space-y-1">
                {report.ownership.master.collaborators.map((c, idx) => (
                  <div key={`master-c-${idx}`} className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-[var(--bento-text)]">
                      {c.name} <span className="text-[var(--bento-subtle)]">({c.role})</span>
                    </span>
                    <span className="font-semibold text-[var(--bento-text)]">{c.percentage}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Composition / Publishing Splits */}
          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[var(--bento-text)]">Composition &amp; Publishing Splits</p>
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(report.ownership.publishing.status).className}`}>
                {getStatusBadge(report.ownership.publishing.status).label}
              </span>
            </div>
            <p className="text-xs text-[var(--bento-muted)] tabular-nums">
              Declared Total:{" "}
              <span className="font-bold text-[var(--bento-text)]">
                {report.ownership.publishing.totalPercentage !== null ? `${report.ownership.publishing.totalPercentage}%` : "Not declared"}
              </span>{" "}
              · Agreement executed: {report.ownership.publishing.executed ? "Yes" : "No"}
              {report.ownership.publishing.disputed ? " · Disputed" : ""}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">{report.ownership.publishing.disclosure}</p>
            {report.ownership.publishing.collaborators && report.ownership.publishing.collaborators.length > 0 && (
              <div className="border-t border-[var(--bento-border)] pt-2 space-y-1">
                {report.ownership.publishing.collaborators.map((c, idx) => (
                  <div key={`pub-c-${idx}`} className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-[var(--bento-text)]">
                      {c.name}
                      {c.proAffiliation ? ` · ${c.proAffiliation}` : ""}
                      {c.ipiNumber ? ` (${c.ipiNumber})` : ""}
                    </span>
                    <span className="font-semibold text-[var(--bento-text)]">{c.percentage}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full Actionable Preflight Checklist */}
      <div className="rounded-xl border border-[var(--bento-border)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-pill-text)]" />
            <h4 className="text-xs font-bold text-[var(--bento-text)]">
              Preflight Checklist &amp; Correction Guide
            </h4>
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${report.checks.length})` },
                { id: "actionable", label: `Actionable (${report.checks.filter((c) => c.status !== "ready").length})` },
                { id: "ready", label: `Ready (${report.checks.filter((c) => c.status === "ready").length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCheckFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  checkFilter === opt.id
                    ? "bg-theme-accent text-white"
                    : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[var(--bento-border)]">
          {filteredChecks.map((item) => {
            const badge = getStatusBadge(item.status);
            return (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {badge.icon}
                    <p className="text-xs font-bold text-[var(--bento-text)]">{item.title}</p>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <span className="text-[10px] text-[var(--bento-subtle)]">
                    {item.distributorDependency === "distributor_specific"
                      ? `Profile rule · ${report.profile.name}`
                      : "Universal standard"}
                  </span>
                </div>

                <p className="text-xs text-[var(--bento-text)]">{item.summary}</p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  <span className="font-semibold text-[var(--bento-subtle)]">Why it matters:</span> {item.whyItMatters}
                </p>

                {item.whatNeedsCorrection && item.status !== "ready" && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-[11px]">
                    <div className="space-y-0.5">
                      <p className="text-[var(--bento-text)]">
                        <span className="font-semibold">Fix:</span> {item.whatNeedsCorrection}
                      </p>
                      <p className="text-[var(--bento-subtle)]">
                        Where: {item.whereToFix.screenLabel} — {item.whereToFix.actionHint}
                      </p>
                    </div>
                    {(item.whereToFix.sectionTarget !== "releases" ||
                      (item.whereToFix.releaseTab && item.whereToFix.releaseTab !== "readiness")) && (
                      <button
                        type="button"
                        onClick={() => handleFixNavigation(item)}
                        className="shrink-0 inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        <span>Go fix</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Honest Disclosures Footer */}
        <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 text-[11px] text-[var(--bento-muted)] space-y-1">
          {report.honestDisclosures.map((line, i) => (
            <p key={`disc-${i}`}>{line}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
