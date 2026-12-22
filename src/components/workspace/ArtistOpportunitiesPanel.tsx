import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import type { ArtistOpportunityItem } from "../../types";
import { ArtistDiscoveryNetworkPanel } from "./ArtistDiscoveryNetworkPanel";
import {
  Award,
  Bookmark,
  ExternalLink,
  FileText,
  Flag,
  Handshake,
  ListMusic,
  Send,
  CheckCircle2,
  Clock,
  ArrowRight,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const OPPORTUNITY_TYPES = [
  { id: "all", label: "All Types" },
  { id: "grant", label: "Grants" },
  { id: "commission", label: "Commissions" },
  { id: "live_show", label: "Live Shows" },
  { id: "open_call", label: "Open Calls" },
  { id: "sync", label: "Sync Licensing" },
  { id: "press", label: "Press / Editorial" },
  { id: "competition", label: "Competitions" },
  { id: "collaboration", label: "Collaborations" },
  { id: "local_event", label: "Local Events" },
  { id: "development_program", label: "Development Programs" },
] as const;

export function ArtistOpportunitiesPanel({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const {
    artistDNA,
    activeRelease,
    releases,
    assets,
    refreshWorkspace,
    workspaceNavIntent,
    setWorkspaceNavIntent,
  } = useWorkspace();
  const [panelMode, setPanelMode] = useState<"opportunities" | "playlists" | "collaborations">(
    workspaceNavIntent?.growthTab === "playlists"
      ? "playlists"
      : workspaceNavIntent?.growthTab === "collaborations"
      ? "collaborations"
      : "opportunities"
  );
  const [opportunities, setOpportunities] = useState<ArtistOpportunityItem[]>([]);
  const [readiness, setReadiness] = useState({ hasBio: false, hasRelease: false, hasAssets: false });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<
    "all" | "saved" | "applied" | "shortlisted" | "closed"
  >("all");
  const [includeExpired, setIncludeExpired] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [trackingOppId, setTrackingOppId] = useState<string | null>(null);
  const [trackDraft, setTrackDraft] = useState<{
    status: "saved" | "applied" | "shortlisted" | "rejected" | "archived";
    releaseId: string;
    followUpDate: string;
    notes: string;
    outcomeSummary: string;
  }>({
    status: "saved",
    releaseId: "",
    followUpDate: "",
    notes: "",
    outcomeSummary: "",
  });

  const [reportOpp, setReportOpp] = useState<ArtistOpportunityItem | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportBusy, setReportBusy] = useState(false);

  useEffect(() => {
    if (workspaceNavIntent?.growthTab === "playlists" || workspaceNavIntent?.growthTab === "collaborations") {
      setPanelMode(workspaceNavIntent.growthTab);
      setWorkspaceNavIntent(null);
    }
  }, [workspaceNavIntent, setWorkspaceNavIntent]);

  const loadOpportunities = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const res = await api.opportunities.list(activeWorkspace.id, {
        type: typeFilter,
        q: searchQuery.trim() || undefined,
        includeExpired,
      });
      setOpportunities(res.opportunities || []);
      if (res.readiness) setReadiness(res.readiness);
    } catch {
      setOpportunities([]);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, typeFilter, searchQuery, includeExpired]);

  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  const hasBio = readiness.hasBio || Boolean(artistDNA?.bio && artistDNA.bio.trim().length >= 30);
  const hasRelease = readiness.hasRelease || Boolean(activeRelease || releases.length > 0);
  const hasAssets = readiness.hasAssets || assets.length > 0;
  const targetRelease = activeRelease || releases[0] || null;

  const activeReleases = releases.filter((r) => !r.archived && r.status !== "cancelled");

  const openTrackerFor = (opp: ArtistOpportunityItem) => {
    if (trackingOppId === opp.id) {
      setTrackingOppId(null);
      return;
    }
    setTrackingOppId(opp.id);
    setTrackDraft({
      status: opp.applicationState?.status || "saved",
      releaseId: opp.applicationState?.releaseId || targetRelease?.id || "",
      followUpDate: opp.applicationState?.followUpDate || "",
      notes: opp.applicationState?.notes || "",
      outcomeSummary: opp.applicationState?.outcomeSummary || "",
    });
  };

  const handleSaveTracker = async (opp: ArtistOpportunityItem, e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id) return;
    setBusyId(opp.id);
    try {
      await api.opportunities.updateApplication(activeWorkspace.id, opp.id, {
        status: trackDraft.status,
        releaseId: trackDraft.releaseId || undefined,
        followUpDate: trackDraft.followUpDate || undefined,
        notes: trackDraft.notes.trim() || undefined,
        outcomeSummary: trackDraft.outcomeSummary.trim() || undefined,
      });
      await loadOpportunities();
      setTrackingOppId(null);
      onNotify(`Saved tracker details for "${opp.title}".`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to save opportunity tracker details", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleApplicationStatus = async (
    opp: ArtistOpportunityItem,
    status: "saved" | "applied" | "shortlisted" | "rejected" | "archived"
  ) => {
    if (!activeWorkspace?.id) return;
    setBusyId(opp.id);
    try {
      await api.opportunities.updateApplication(activeWorkspace.id, opp.id, {
        status,
        releaseId: opp.applicationState?.releaseId || targetRelease?.id || undefined,
      });
      await loadOpportunities();
      onNotify(
        status === "saved"
          ? `Saved "${opp.title}" to your opportunity tracker.`
          : `Updated "${opp.title}" to ${status}.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to update application status", "error");
    } finally {
      setBusyId(null);
    }
  };

  const visibleOpportunities = opportunities.filter((opp) => {
    const st = opp.applicationState?.status;
    if (stageFilter === "saved") return st === "saved";
    if (stageFilter === "applied") return st === "applied";
    if (stageFilter === "shortlisted") return st === "shortlisted";
    if (stageFilter === "closed") return st === "rejected" || st === "archived";
    return true;
  });

  const handlePrepareMaterials = async (item: ArtistOpportunityItem) => {
    if (!activeWorkspace?.id) return;
    setBusyId(item.id);
    try {
      await api.creativeRequests.create(activeWorkspace.id, {
        title: `Opportunity Pitch Pack — ${item.title}`,
        requestType: "press_epk",
        serviceName: "Career & Opportunity Materials",
        releaseId: targetRelease?.id,
        briefDetails: [
          `Opportunity: ${item.title} (${item.organizer})`,
          item.summary,
          item.eligibilityNotes ? `Eligibility: ${item.eligibilityNotes}` : "",
          targetRelease ? `Featured Release: ${targetRelease.title}` : "",
          "Goal: Prepare tailored artist pitch one-sheet, bio update, and media link bundle.",
        ]
          .filter(Boolean)
          .join("\n"),
        metadata: {
          artistOpportunityId: item.id,
          organizer: item.organizer,
          ...(targetRelease?.id ? { releaseId: targetRelease.id } : {}),
        },
      } as never);
      await refreshWorkspace();
      onNotify(`Opportunity materials brief submitted for "${item.title}".`, "success");
      onNavigateSection("requests");
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit opportunity brief", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !reportOpp || reportReason.trim().length < 5) return;
    setReportBusy(true);
    try {
      await api.opportunities.reportConcern(activeWorkspace.id, {
        targetType: "opportunity",
        targetId: reportOpp.id,
        targetTitle: reportOpp.title,
        reason: reportReason.trim(),
      });
      setReportOpp(null);
      setReportReason("");
      onNotify("Moderation report logged for KeedoHub Trust & Safety review.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to submit report", "error");
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Ecosystem Mode Switcher inside Creative Dept Opportunities */}
      <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 flex flex-wrap items-center gap-2">
        {(
          [
            { id: "opportunities", label: "Verified Opportunities", icon: <Award className="w-3.5 h-3.5" /> },
            { id: "playlists", label: "Playlists & Curators", icon: <ListMusic className="w-3.5 h-3.5" /> },
            { id: "collaborations", label: "Collaborations", icon: <Handshake className="w-3.5 h-3.5" /> },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setPanelMode(m.id)}
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold cursor-pointer transition-colors ${
              panelMode === m.id
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            {m.icon}
            <span>{m.label}</span>
          </button>
        ))}
      </div>

      {panelMode !== "opportunities" && activeWorkspace?.id ? (
        <ArtistDiscoveryNetworkPanel
          workspaceId={activeWorkspace.id}
          releases={releases}
          initialTab={panelMode}
          onNotify={onNotify}
        />
      ) : (
        <>
      {/* Header + Readiness Checklist */}
      <div className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-[var(--accent-color)]" />
              <span>Verified Career &amp; Opportunity Engine</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
              Artist Opportunities &amp; Submission Readiness
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
              Discover verified showcases, grants, sync calls, press windows, and development programs matched to your Artist DNA—without fake promises.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection("documents")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Open EPK &amp; Press Docs</span>
            </button>
          </div>
        </div>

        {/* Submission Readiness Bar — Clickable Deep-Links */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--bento-border)]">
          <button
            type="button"
            onClick={() => onNavigateSection("profile")}
            className="rounded-xl border border-[var(--bento-border)] hover:border-[var(--accent-border)] bg-[var(--bento-elevated)] p-2.5 sm:p-3 flex items-center gap-2 text-left cursor-pointer transition-colors min-w-0"
          >
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${hasBio ? "text-emerald-500" : "text-[var(--bento-subtle)]"}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[var(--bento-text)]">Artist Story / Bio</p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {hasBio ? "Ready in Artist DNA" : "Add bio in Artist DNA →"}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("releases")}
            className="rounded-xl border border-[var(--bento-border)] hover:border-[var(--accent-border)] bg-[var(--bento-elevated)] p-3 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${hasRelease ? "text-emerald-500" : "text-[var(--bento-subtle)]"}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[var(--bento-text)]">Featured Release</p>
              <p className="text-[10px] text-[var(--bento-muted)] truncate">
                {targetRelease ? targetRelease.title : "Register a release →"}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("library")}
            className="rounded-xl border border-[var(--bento-border)] hover:border-[var(--accent-border)] bg-[var(--bento-elevated)] p-3 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${hasAssets ? "text-emerald-500" : "text-[var(--bento-subtle)]"}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[var(--bento-text)]">Visual Assets Vault</p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {hasAssets ? `${assets.length} delivered assets` : "Open Media Library →"}
              </p>
            </div>
          </button>
        </div>

        {/* Tracker Stage Filter Tabs + Type Search */}
        <div className="space-y-3 pt-2 border-t border-[var(--bento-border)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All Opportunities (${opportunities.length})` },
                {
                  id: "saved",
                  label: `Saved (${opportunities.filter((o) => o.applicationState?.status === "saved").length})`,
                },
                {
                  id: "applied",
                  label: `Applied (${opportunities.filter((o) => o.applicationState?.status === "applied").length})`,
                },
                {
                  id: "shortlisted",
                  label: `Shortlisted (${opportunities.filter((o) => o.applicationState?.status === "shortlisted").length})`,
                },
                {
                  id: "closed",
                  label: `Closed (${opportunities.filter((o) => o.applicationState?.status === "rejected" || o.applicationState?.status === "archived").length})`,
                },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStageFilter(s.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                  stageFilter === s.id
                    ? "bg-theme-accent text-white"
                    : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2 relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--bento-subtle)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search verified grants, festivals, sync briefs, organizers..."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] pl-8 pr-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            >
              {OPPORTUNITY_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center gap-2 text-[11px] text-[var(--bento-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={includeExpired}
              onChange={(e) => setIncludeExpired(e.target.checked)}
            />
            <span>Show expired listings alongside tracked deadlines</span>
          </label>
        </div>
      </div>

      {/* Verified Opportunities List */}
      {loading ? (
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-8 text-center text-xs text-[var(--bento-muted)]">
          Loading verified artist opportunities...
        </div>
      ) : visibleOpportunities.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-8 text-center space-y-3">
          <Award className="w-8 h-8 text-[var(--accent-pill-text)] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[var(--bento-text)]">
              No verified opportunities match this filter right now
            </p>
            <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
              You can clear filters or prepare your evergreen EPK, booking sheet, and press bio in Documents so you are ready when calls open.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection("documents")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <span>Prepare EPK in Documents</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {visibleOpportunities.map((opp) => {
            const href = safeExternalUrl(opp.applicationUrl);
            const appStatus = opp.applicationState?.status;
            const linkedRelTitle = opp.applicationState?.releaseId
              ? activeReleases.find((r) => r.id === opp.applicationState?.releaseId)?.title
              : undefined;
            const isTrackerOpen = trackingOppId === opp.id;
            return (
              <div
                key={opp.id}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[10px] font-mono uppercase">
                      <span className="font-bold text-[var(--accent-pill-text)]">
                        {opp.organizer} · {opp.opportunityType.replace(/_/g, " ")}
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-500 font-bold">
                        <ShieldCheck className="w-3 h-3" /> Verified
                      </span>
                    </div>
                    {typeof opp.matchScore === "number" && (
                      <span className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--bento-text)] tabular-nums">
                        {opp.matchScore}% Match
                      </span>
                    )}
                  </div>

                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                    {opp.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{opp.summary}</p>

                  {opp.eligibilityNotes && (
                    <p className="text-[11px] text-[var(--bento-subtle)]">
                      <strong className="text-[var(--bento-text)]">Eligibility:</strong> {opp.eligibilityNotes}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--bento-subtle)]">
                    {opp.location && <span>{opp.location}</span>}
                    {opp.sourceName && <span>· Source: {opp.sourceName}</span>}
                    {opp.lastCheckedAt && (
                      <span className="font-mono">· Checked {opp.lastCheckedAt.slice(0, 10)}</span>
                    )}
                    {opp.deadline && (
                      <span
                        className={`inline-flex items-center gap-1 font-mono ${
                          opp.expiryStatus === "expired"
                            ? "text-rose-400"
                            : opp.expiryStatus === "closing_soon"
                            ? "text-amber-400"
                            : ""
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {opp.expiryStatus === "expired"
                          ? `Expired (${opp.deadline})`
                          : opp.expiryStatus === "closing_soon"
                          ? `Closing Soon (${opp.deadline})`
                          : `Deadline: ${opp.deadline}`}
                      </span>
                    )}
                    {opp.applicationState?.followUpDate && (
                      <span className="inline-flex items-center gap-1 font-mono text-[var(--accent-pill-text)]">
                        Follow-up: {opp.applicationState.followUpDate}
                      </span>
                    )}
                    {linkedRelTitle && (
                      <span className="rounded border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--bento-text)]">
                        Release: {linkedRelTitle}
                      </span>
                    )}
                  </div>

                  {opp.applicationState?.outcomeSummary && (
                    <p className="text-[11px] text-emerald-400">
                      Outcome: {opp.applicationState.outcomeSummary}
                    </p>
                  )}

                  {opp.matchReasons && opp.matchReasons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {opp.matchReasons.map((reason) => (
                        <span
                          key={reason}
                          className="rounded-md bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2 py-0.5 text-[10px] text-[var(--bento-muted)]"
                        >
                          {reason}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-[var(--bento-border)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === opp.id}
                        onClick={() => void handleApplicationStatus(opp, "saved")}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                          appStatus === "saved"
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                            : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                        }`}
                      >
                        <Bookmark className="w-3 h-3" />
                        <span>{appStatus === "saved" ? "Saved" : "Save"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === opp.id}
                        onClick={() => void handleApplicationStatus(opp, "applied")}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                          appStatus === "applied"
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                            : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{appStatus === "applied" ? "Applied" : "Mark Applied"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openTrackerFor(opp)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                          isTrackerOpen || appStatus === "shortlisted"
                            ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                            : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                        }`}
                      >
                        <span>
                          {appStatus === "shortlisted"
                            ? "Shortlisted"
                            : isTrackerOpen
                            ? "Close Tracker"
                            : "Track & Follow-up"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportOpp(opp)}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                        title="Report concern"
                        aria-label={`Report concern for ${opp.title}`}
                      >
                        <Flag className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)]"
                        >
                          <span>{opp.actionLabel || "Apply External"}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={busyId === opp.id}
                        onClick={() => void handlePrepareMaterials(opp)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3 h-3" />
                        <span>{busyId === opp.id ? "Sending..." : "Pitch Pack"}</span>
                      </button>
                    </div>
                  </div>

                  {isTrackerOpen && (
                    <form
                      onSubmit={(e) => void handleSaveTracker(opp, e)}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 space-y-2.5 text-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                            Stage
                          </label>
                          <select
                            value={trackDraft.status}
                            onChange={(e) =>
                              setTrackDraft((prev) => ({
                                ...prev,
                                status: e.target.value as any,
                              }))
                            }
                            className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                          >
                            <option value="saved">Saved</option>
                            <option value="applied">Applied</option>
                            <option value="shortlisted">Shortlisted</option>
                            <option value="rejected">Declined</option>
                            <option value="archived">Archived</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                            Linked Release
                          </label>
                          <select
                            value={trackDraft.releaseId}
                            onChange={(e) =>
                              setTrackDraft((prev) => ({ ...prev, releaseId: e.target.value }))
                            }
                            className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                          >
                            <option value="">General catalog / Artist DNA</option>
                            {activeReleases.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                            Follow-up Date
                          </label>
                          <input
                            type="date"
                            value={trackDraft.followUpDate}
                            onChange={(e) =>
                              setTrackDraft((prev) => ({ ...prev, followUpDate: e.target.value }))
                            }
                            className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                          />
                        </div>
                      </div>
                      <input
                        type="text"
                        value={trackDraft.notes}
                        onChange={(e) =>
                          setTrackDraft((prev) => ({ ...prev, notes: e.target.value }))
                        }
                        placeholder="Submission confirmation ID, contact person, or prep notes..."
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                      <input
                        type="text"
                        maxLength={400}
                        value={trackDraft.outcomeSummary}
                        onChange={(e) =>
                          setTrackDraft((prev) => ({ ...prev, outcomeSummary: e.target.value }))
                        }
                        placeholder="Outcome summary (e.g., Selected for showcase / Feedback received)..."
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setTrackingOppId(null)}
                          className="rounded-lg border border-[var(--bento-border)] px-3 py-1 text-[11px] font-semibold text-[var(--bento-muted)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busyId === opp.id}
                          className="rounded-lg bg-theme-accent px-3 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          Save Tracker
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Report Fraud/Scam Modal */}
      {reportOpp && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                Report Opportunity: {reportOpp.title}
              </h3>
              <button type="button" onClick={() => setReportOpp(null)} className="text-[var(--bento-muted)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              required
              minLength={5}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain why this listing looks suspicious, expired, or pay-for-play..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-3 text-xs text-[var(--bento-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpp(null)}
                className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {reportBusy ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        </div>
      )}
        </>
      )}
    </div>
  );
}
