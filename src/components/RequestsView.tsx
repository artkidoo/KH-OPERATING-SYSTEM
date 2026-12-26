import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useMembership } from "../hooks/useMembership";
import { api } from "../services/api";
import { CreativeRequest, ClientBriefDirectionAssist } from "../types";
import {
  Inbox,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Send,
  Calendar,
  Link as LinkIcon,
  RefreshCw,
  FolderKanban,
  FileText,
  Palette,
  Film,
  Newspaper,
  Layers,
  MessageSquareWarning,
  ShieldAlert,
  FileAudio,
  Disc3,
} from "lucide-react";
import { RequestListSkeleton } from "./skeletons/ModuleSkeletons";
import { customerLabelFor, revisionLimitForPlan } from "../domain/productionWorkflow";

const REQUEST_TYPES = [
  { id: "single_artwork", label: "Single Artwork Brief", icon: Palette, desc: "3000×3000 cover direction produced by KeedoHub Studio" },
  { id: "full_release_package", label: "Full Release Package", icon: Layers, desc: "Artwork + social, DSP & motion campaign assets" },
  { id: "social_content", label: "Social Release Content", icon: FolderKanban, desc: "Reels, teaser cards & launch graphics" },
  { id: "lyric_promo", label: "Lyric & Track Promo", icon: FileAudio, desc: "Lyric spotlight graphics & track visuals" },
  { id: "brand_identity", label: "Creative Identity Request", icon: Sparkles, desc: "Visual direction, palette & typography developed by Studio" },
  { id: "motion_visualizer", label: "Motion Visualizer", icon: Film, desc: "9:16 vertical loops & motion graphics" },
  { id: "press_epk", label: "Press / EPK Materials", icon: Newspaper, desc: "Electronic Press Kit & one-sheet PDF" },
  { id: "custom_request", label: "Custom Request", icon: FileText, desc: "Tailored studio scope & production" },
];

const TIMELINES = [
  { id: "express", label: "Express (24–48 Hours)", badge: "Priority" },
  { id: "standard", label: "Standard (3–5 Days)", badge: "Included" },
  { id: "planned", label: "Future Rollout (1–2 Weeks)", badge: "Flexible" },
];

const STATUS_ORDER = [
  "SUBMITTED",
  "TRIAGED",
  "ASSIGNED",
  "IN_PRODUCTION",
  "INTERNAL_REVIEW",
  "CLIENT_REVIEW",
  "APPROVED",
  "DELIVERED",
];

function mapStageToStep(stage?: string): string {
  const s = (stage || "SUBMITTED").toUpperCase();
  if (s === "AWAITING_CLARIFICATION" || s === "CLARIFICATION_REQUESTED") return "SUBMITTED";
  if (s === "BLOCKED") return "IN_PRODUCTION";
  if (s === "ACCEPTED" || s === "REVIEWING" || s === "APPROVED_FOR_PRODUCTION" || s === "TRIAGED") return "TRIAGED";
  if (s === "INTERNAL_QC" || s === "INTERNAL_REVIEW") return "INTERNAL_REVIEW";
  if (s === "IN_REVIEW" || s === "CLIENT_REVIEW" || s === "REVISION" || s === "REVISION_REQUESTED") return "CLIENT_REVIEW";
  if (s === "FINAL_APPROVAL" || s === "READY_FOR_DELIVERY" || s === "APPROVED") return "APPROVED";
  if (s === "DELIVERY" || s === "LIBRARY" || s === "COMPLETED" || s === "DELIVERED") return "DELIVERED";
  return s;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  SUBMITTED: { label: "Submitted", color: "text-[var(--bento-muted)] bg-[var(--bento-elevated)] border-[var(--bento-border)]" },
  AWAITING_CLARIFICATION: { label: "Clarification Needed", color: "text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/35" },
  CLARIFICATION_REQUESTED: { label: "Clarification Needed", color: "text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/35" },
  TRIAGED: { label: "Triaged", color: "text-purple-700 dark:text-purple-400 bg-purple-500/10 border-purple-500/20" },
  REVIEWING: { label: "Reviewing", color: "text-purple-700 dark:text-purple-400 bg-purple-500/10 border-purple-500/20" },
  ACCEPTED: { label: "Accepted", color: "text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/20" },
  ASSIGNED: { label: "Assigned", color: "text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/20" },
  APPROVED_FOR_PRODUCTION: { label: "In Production", color: "text-cyan-700 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20" },
  IN_PRODUCTION: { label: "In Production", color: "text-cyan-700 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20" },
  BLOCKED: { label: "On Hold", color: "text-red-700 dark:text-red-300 bg-red-500/10 border-red-500/30" },
  INTERNAL_QC: { label: "Internal Review", color: "text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20" },
  INTERNAL_REVIEW: { label: "Internal Review", color: "text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20" },
  CLIENT_REVIEW: { label: "Client Review", color: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20" },
  IN_REVIEW: { label: "Client Review", color: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20" },
  REVISION: { label: "Revision Requested", color: "text-orange-700 dark:text-orange-400 bg-orange-500/10 border-orange-500/20" },
  REVISION_REQUESTED: { label: "Revision Requested", color: "text-orange-700 dark:text-orange-400 bg-orange-500/10 border-orange-500/20" },
  FINAL_APPROVAL: { label: "Approved", color: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  READY_FOR_DELIVERY: { label: "Approved", color: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  APPROVED: { label: "Approved", color: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  DELIVERY: { label: "Delivered", color: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/30" },
  LIBRARY: { label: "Delivered", color: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/30" },
  COMPLETED: { label: "Completed", color: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  DELIVERED: { label: "Delivered", color: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/30" },
  CANCELLED: { label: "Cancelled", color: "text-red-700 dark:text-red-400 bg-red-500/10 border-red-500/30" },
};

export function RequestsView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (section: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const {
    workspace,
    projects,
    releases,
    assets,
    activeReleaseId,
    setActiveReleaseId,
    setWorkspaceNavIntent,
  } = useWorkspace();
  const { identity, plan, tier, details, entitlements, refresh: refreshEntitlements } = useMembership({
    loadDetails: true,
  });
  const wsId = workspace?.id || activeWorkspace?.id || "";

  const requestsUsed = details?.usage?.requestsUsedThisCycle ?? 0;
  const requestsLimit =
    entitlements?.limits?.productionRequests ?? (tier === "premier" ? 30 : tier === "pro" ? 10 : 2);
  const includedRevisions =
    entitlements?.limits?.revisions ?? revisionLimitForPlan(plan);
  const isBriefQuotaReached = requestsLimit > 0 && requestsUsed >= requestsLimit;
  const [quotaErrorBanner, setQuotaErrorBanner] = useState<string | null>(null);

  const [items, setItems] = useState<CreativeRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);

  // Form states
  const visibleTypes = REQUEST_TYPES;
  const [selectedType, setSelectedType] = useState("single_artwork");
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || "");
  const [selectedReleaseId, setSelectedReleaseId] = useState(activeReleaseId || "");
  const [selectedAudioAssetId, setSelectedAudioAssetId] = useState("");
  const [title, setTitle] = useState("");
  const [creativeDirection, setCreativeDirection] = useState("");
  const [timeline, setTimeline] = useState("standard");
  const [referenceLinks, setReferenceLinks] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const artistAudioAssets = assets.filter((a) => !a.archived && a.category === "audio");

  // Revision & clarification state
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [clarificationDrafts, setClarificationDrafts] = useState<Record<string, string>>({});
  const [submittingClarification, setSubmittingClarification] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Phase 5: Optional advisory brief-direction preview
  const [directionPreview, setDirectionPreview] = useState<ClientBriefDirectionAssist | null>(null);
  const [evaluatingBrief, setEvaluatingBrief] = useState(false);

  useEffect(() => {
    if (!REQUEST_TYPES.some((t) => t.id === selectedType)) {
      setSelectedType("single_artwork");
    }
  }, [selectedType]);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    if (!selectedReleaseId && activeReleaseId) {
      setSelectedReleaseId(activeReleaseId);
    }
  }, [activeReleaseId, selectedReleaseId]);

  const handleEvaluateBrief = async () => {
    if (!wsId) return;
    setEvaluatingBrief(true);
    try {
      const res = await api.intelligence.evaluateBriefDirection(wsId, {
        title: title.trim() || selectedType,
        briefText: `${creativeDirection} ${referenceLinks}`.trim(),
        serviceType: selectedType,
        projectId: selectedProjectId || undefined,
      });
      setDirectionPreview(res.direction);
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Could not preview art direction.", "error");
    } finally {
      setEvaluatingBrief(false);
    }
  };

  const loadRequests = async () => {
    if (!wsId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.creativeRequests.list(wsId);
      setItems(res.requests || []);
    } catch (err: unknown) {
      setItems([]);
      setLoadError(err instanceof Error ? err.message : "Failed to load requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [wsId]);

  const handleSubmit = async () => {
    if (!title.trim()) {
      onNotify("Please provide a request title.", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const autoContext = `Identity: ${identity.toUpperCase()} | Plan: ${plan.toUpperCase()} | Project: ${
        projects.find((p) => p.id === selectedProjectId)?.title || "General"
      } | Timeline: ${timeline.toUpperCase()}`;

      const selectedAudio = artistAudioAssets.find((a) => a.id === selectedAudioAssetId);
      const fullDescription = `${creativeDirection}${selectedAudio ? `\n\n[Source Master Audio]\n${selectedAudio.name} (${selectedAudio.mimeType})` : ""}\n\n[References]\n${referenceLinks || "None provided"}\n\n[Production Specs]\n${autoContext}`;

      await api.creativeRequests.create(wsId, {
        title: title.trim(),
        requestType: selectedType,
        serviceName: selectedType,
        projectId: selectedProjectId || undefined,
        ...(selectedReleaseId ? { releaseId: selectedReleaseId } : {}),
        ...(selectedAudioAssetId ? { sourceAudioAssetId: selectedAudioAssetId } : {}),
        description: fullDescription,
        briefDetails: fullDescription,
        lifecycleStatus: "SUBMITTED",
        membershipEntitlement: plan,
      } as Partial<CreativeRequest>);

      setTitle("");
      setCreativeDirection("");
      setReferenceLinks("");
      setSelectedReleaseId(activeReleaseId || "");
      setSelectedAudioAssetId("");
      setDirectionPreview(null);
      setQuotaErrorBanner(null);
      setShowNewModal(false);
      onNotify("Creative request dispatched to KeedoHub Studio.", "success");
      loadRequests();
      void refreshEntitlements();
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : "Failed to submit request";
      if (err?.status === 429 || err?.code === "PRODUCTION_REQUEST_QUOTA_EXCEEDED" || /quota|allowance|upgrade/i.test(msg)) {
        setQuotaErrorBanner(msg);
      }
      onNotify(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestRevision = async (r: CreativeRequest) => {
    if (!revisionNote.trim()) {
      onNotify("Please detail what adjustments are needed.", "error");
      return;
    }
    try {
      await api.creativeRequests.requestRevision(wsId, r.id, {
        reason: revisionNote.trim(),
        instructions: revisionNote.trim(),
      });
      setRevisionNote("");
      onNotify("Revision sent to KeedoHub production team.", "success");
      loadRequests();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to submit revision.", "error");
    }
  };

  const handleRespondClarification = async (r: CreativeRequest, clarificationId?: string) => {
    const answer = (clarificationDrafts[r.id] || "").trim();
    if (!answer) {
      onNotify("Please provide your clarification response.", "error");
      return;
    }
    setSubmittingClarification(r.id);
    try {
      await api.creativeRequests.clarify(wsId, r.id, {
        clarificationId,
        response: answer,
      });
      setClarificationDrafts((prev) => ({ ...prev, [r.id]: "" }));
      onNotify("Clarification sent to KeedoHub Studio. Production resumed.", "success");
      loadRequests();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to submit clarification.", "error");
    } finally {
      setSubmittingClarification(null);
    }
  };

  return (
    <div className="workspace-page space-y-6">
      {/* Header Banner */}
      <div className="bento-card-highlight p-4 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
              Creative Dept · Studio Requests
            </span>
            <h1 className="mt-1 text-xl sm:text-2xl md:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
              Studio Requests
            </h1>
              <p className="mt-1 text-xs text-[var(--bento-muted)]">
                Commission release artwork, promo visuals, motion loops, and press materials linked directly to your releases and library.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[var(--bento-subtle)]">
                <span className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[var(--bento-text)] font-semibold">
                  Cycle Briefs: {requestsUsed} / {requestsLimit}
                </span>
                <span className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1">
                  {includedRevisions} revision rounds included · {plan.toUpperCase()}
                </span>
              </div>
            </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowNewModal(true)}
              className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="sm:hidden">New Request</span>
              <span className="hidden sm:inline">Request New Work</span>
            </button>
            <button
              onClick={loadRequests}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
              title="Refresh requests"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {(isBriefQuotaReached || quotaErrorBanner) && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--bento-text)]">
            <span>
              {quotaErrorBanner ||
                `Monthly production brief allowance reached (${requestsUsed}/${requestsLimit}) on ${plan.toUpperCase()}. Upgrade for up to 12 briefs per 30 days and 3 revision rounds.`}
            </span>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("membership")}
                className="rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer shrink-0"
              >
                Upgrade Membership
              </button>
            )}
          </div>
        )}
      </div>

      {/* Requests List */}
      <div className="space-y-4">
        {items.map((req) => {
          const isExpanded = expandedRequestId === req.id;
          const statusUpper = String(req.lifecycleStatus || "SUBMITTED").toUpperCase();
          const statusInfo =
            STATUS_LABELS[statusUpper] || {
              label: customerLabelFor(statusUpper),
              color: "text-[var(--bento-muted)] bg-[var(--bento-elevated)] border-[var(--bento-border)]",
            };
          const project = projects.find((p) => p.id === req.projectId);
          const linkedRelease = releases.find((r) => r.id === req.releaseId);
          const openClarification = req.clarifications?.find((c) => c.status === "open");
          const revisionsUsed = req.revisions?.length || 0;
          const revisionCap = revisionLimitForPlan(plan);
          const originalBrief = req.originalBriefDetails || req.briefDetails || req.description;

          return (
            <div
              key={req.id}
              className="bento-card overflow-hidden shadow-sm transition-all"
            >
              <div
                onClick={() => setExpandedRequestId(isExpanded ? null : req.id)}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-[var(--bento-card-hover)]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-[10px] font-bold uppercase border ${statusInfo.color}`}
                    >
                      {customerLabelFor(statusUpper)}
                    </span>
                    {openClarification && (
                      <span className="rounded-md px-2 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        Action Required
                      </span>
                    )}
                    {linkedRelease && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveReleaseId(linkedRelease.id);
                          setWorkspaceNavIntent({ releaseId: linkedRelease.id });
                          onNavigateSection?.("releases");
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-light)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        <Disc3 className="w-3 h-3" />
                        <span>{linkedRelease.title}</span>
                      </button>
                    )}
                    {project && (
                      <span className="text-[11px] font-semibold text-[var(--bento-muted)]">
                        Project: {project.title}
                      </span>
                    )}
                    {req.sourceAudioAssetId && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-light)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-pill-text)]">
                        <FileAudio className="w-3 h-3" />
                        Master Audio Attached
                      </span>
                    )}
                    <span className="text-[11px] font-mono tabular-nums text-[var(--bento-subtle)]">
                      Revisions: {revisionsUsed}/{revisionCap}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[var(--bento-text)]">{req.title}</h3>
                  <p className="text-xs text-[var(--bento-muted)] line-clamp-1">
                    {originalBrief?.split("\n")[0] || "Artist studio production request"}
                  </p>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center">
                  <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
                    {new Date(req.createdAt || Date.now()).toLocaleDateString()}
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-[var(--bento-muted)]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--bento-muted)]" />
                  )}
                </div>
              </div>

              {/* Expanded Production Timeline & Review Panel */}
              {isExpanded && (
                <div className="border-t border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 sm:p-5 space-y-5">
                  {/* Action Required: Studio Clarification */}
                  {(openClarification || statusUpper === "AWAITING_CLARIFICATION") && (
                    <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <MessageSquareWarning className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-[var(--bento-text)]">
                            Studio Clarification Requested
                          </p>
                          <p className="text-xs text-[var(--bento-muted)]">
                            {openClarification?.prompt ||
                              "Our production team needs a quick clarification on your brief to proceed."}
                          </p>
                          {openClarification?.missingFields && openClarification.missingFields.length > 0 && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300">
                              Missing details: {openClarification.missingFields.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <textarea
                        value={clarificationDrafts[req.id] || ""}
                        onChange={(e) =>
                          setClarificationDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        rows={2}
                        placeholder="Provide the requested specifications, copy, or reference details..."
                        className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={submittingClarification === req.id}
                          onClick={() => handleRespondClarification(req, openClarification?.id)}
                          className="bg-theme-accent rounded-xl px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          {submittingClarification === req.id ? "Sending..." : "Submit Clarification"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Blocked / On Hold Banner */}
                  {statusUpper === "BLOCKED" && (
                    <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-bold text-[var(--bento-text)]">Production On Hold</p>
                        <p className="text-[var(--bento-muted)] mt-0.5">
                          {req.blockedReason || "Studio temporarily placed this request on hold pending dependency resolution."}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Visual Production Timeline Bar */}
                  <div>
                    <span className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase tracking-wider block mb-2">
                      Production Pipeline
                    </span>
                    {statusUpper === "CANCELLED" ? (
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-bold text-red-600 dark:text-red-400">
                        This creative request was cancelled.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                        {STATUS_ORDER.map((s, idx) => {
                          const currentIdx = STATUS_ORDER.indexOf(mapStageToStep(req.lifecycleStatus));
                          const isDone = currentIdx >= 0 && idx <= currentIdx;
                          const isCurrent = idx === currentIdx;

                          return (
                            <div
                              key={s}
                              className={`rounded-lg p-2 text-center border text-[10px] font-bold uppercase transition-all ${
                                isCurrent
                                  ? "bg-[var(--accent-light)] border-[var(--accent-border)] text-[var(--accent-pill-text)]"
                                  : isDone
                                  ? "bg-[var(--bento-card)] border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                                  : "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-subtle)]"
                              }`}
                            >
                              <span className="block truncate">{s.replace("_", " ")}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Studio Note */}
                  {req.clientVisibleNotes && (
                    <div className="rounded-2xl bg-[var(--bento-card)] border border-[var(--bento-border)] p-4">
                      <span className="text-[10px] font-bold text-[var(--accent-pill-text)] uppercase tracking-wider block mb-1">
                        Studio Production Note
                      </span>
                      <p className="text-xs text-[var(--bento-text)] whitespace-pre-wrap">
                        {req.clientVisibleNotes}
                      </p>
                    </div>
                  )}

                  {/* Immutable Original Brief + Clarification Addenda */}
                  <div className="rounded-2xl bg-[var(--bento-card)] border border-[var(--bento-border)] p-4 space-y-3">
                    <div>
                      <span className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase tracking-wider block mb-1">
                        Original Submitted Brief
                      </span>
                      <p className="text-xs text-[var(--bento-text)] whitespace-pre-wrap leading-relaxed">
                        {originalBrief}
                      </p>
                    </div>

                    {req.clarifications && req.clarifications.length > 0 && (
                      <div className="border-t border-[var(--bento-border)] pt-3 space-y-2">
                        <span className="text-[10px] font-bold text-[var(--bento-subtle)] uppercase tracking-wider block">
                          Brief Clarifications ({req.clarifications.length})
                        </span>
                        {req.clarifications.map((c) => (
                          <div key={c.id} className="rounded-xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-2.5 text-xs space-y-1">
                            <p className="font-semibold text-[var(--bento-text)]">Studio: {c.prompt}</p>
                            {c.response ? (
                              <p className="text-[var(--bento-muted)]">Your reply: {c.response}</p>
                            ) : (
                              <p className="text-amber-600 dark:text-amber-300 font-semibold">Awaiting your response</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Feedback / Revision Action */}
                  {["IN_PRODUCTION", "INTERNAL_REVIEW", "INTERNAL_QC", "CLIENT_REVIEW", "IN_REVIEW", "APPROVED", "FINAL_APPROVAL"].includes(
                    statusUpper
                  ) && (
                    <div className="rounded-2xl bg-[var(--bento-card)] border border-[var(--bento-border)] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--bento-text)] flex items-center gap-1.5">
                          <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                          Request Revision / Feedback to Production
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[var(--bento-muted)]">
                          {revisionsUsed}/{revisionCap} revisions used ({plan})
                        </span>
                      </div>
                      <textarea
                        value={revisionNote}
                        onChange={(e) => setRevisionNote(e.target.value)}
                        placeholder="Specify font modifications, color balancing, or asset variant requests..."
                        rows={2}
                        className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                      />
                      <div className="flex justify-end">
                        <button
                          onClick={() => handleRequestRevision(req)}
                          className="bg-theme-accent rounded-xl px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer shadow-sm"
                        >
                          Submit Revision
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {loading && items.length === 0 && (
          <RequestListSkeleton count={3} />
        )}

        {loadError && items.length === 0 && !loading && (
          <div className="rounded-3xl border border-red-500/30 bg-red-500/10 p-8 text-center space-y-3">
            <AlertCircle className="mx-auto w-8 h-8 text-red-500" />
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Unable to load requests</h3>
            <p className="text-xs text-[var(--bento-muted)]">{loadError}</p>
            <button
              onClick={loadRequests}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {items.length === 0 && !loading && !loadError && (
          <div className="rounded-3xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-12 text-center space-y-3">
            <Inbox className="mx-auto w-10 h-10 text-[var(--bento-subtle)]" />
            <h3 className="text-base font-bold text-[var(--bento-text)]">No active creative requests</h3>
            <p className="text-xs text-[var(--bento-muted)] max-w-sm mx-auto">
              Need custom cover art, motion visualizers, branding, or marketing suites? Dispatch a request directly to KeedoHub.
            </p>
            <button
              onClick={() => setShowNewModal(true)}
              className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Submit First Request
            </button>
          </div>
        )}
      </div>

      {/* New Request Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="relative w-full max-w-2xl rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 md:p-8 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
              <div>
                <span className="text-[10px] font-bold text-[var(--accent-pill-text)] uppercase tracking-widest">
                  KeedoHub Production Desk
                </span>
                <h3 className="text-lg font-bold text-[var(--bento-text)]">Request Creative Work</h3>
              </div>
              <button
                onClick={() => setShowNewModal(false)}
                className="rounded-xl border border-[var(--bento-border)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Step 1: Select Type */}
            <div>
              <label className="block text-xs font-semibold text-[var(--bento-text)] mb-2">
                1. Select Request Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                {visibleTypes.map((rt) => {
                  const active = selectedType === rt.id;
                  const Icon = rt.icon;
                  return (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setSelectedType(rt.id)}
                      className={`flex flex-col sm:flex-row items-start gap-2 rounded-2xl p-2.5 sm:p-3 text-left border transition-all cursor-pointer ${
                        active
                          ? "bg-[var(--accent-light)] border-[var(--accent-border)] shadow-sm"
                          : "bg-[var(--bento-bg)] border-[var(--bento-border)] hover:border-[var(--accent-border)]"
                      }`}
                    >
                      <div className="rounded-xl bg-[var(--bento-elevated)] p-1.5 sm:p-2 text-[var(--bento-text)] shrink-0">
                        <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] sm:text-xs font-bold text-[var(--bento-text)] leading-tight">{rt.label}</p>
                        <p className="text-[10px] text-[var(--bento-muted)] line-clamp-2 mt-0.5">{rt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Project Association */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  2. Associate Project
                </label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                >
                  <option value="">General (No specific project)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Project: {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Required Timeline
                </label>
                <select
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                >
                  {TIMELINES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(releases.length > 0 || artistAudioAssets.length > 0) && (
              <div className="grid gap-4 sm:grid-cols-2 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Linked Release (Optional)
                  </label>
                  <select
                    value={selectedReleaseId}
                    onChange={(e) => {
                      const nextRelId = e.target.value;
                      setSelectedReleaseId(nextRelId);
                      const rel = releases.find((r) => r.id === nextRelId);
                      const linkedMaster = rel?.masterAudioAssetId || rel?.audioAssetId;
                      if (linkedMaster) {
                        setSelectedAudioAssetId(linkedMaster);
                      }
                    }}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                  >
                    <option value="">None (Standalone request)</option>
                    {releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.releaseType})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Attach Master Audio Track
                  </label>
                  <select
                    value={selectedAudioAssetId}
                    onChange={(e) => setSelectedAudioAssetId(e.target.value)}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                  >
                    <option value="">No master audio attached</option>
                    {artistAudioAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Step 3: Title & Creative Direction */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Request Title <span className="text-[var(--accent-pill-text)]">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Single Artwork & 3D Typography for LIGHT"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Creative Direction & Notes
                </label>
                <textarea
                  value={creativeDirection}
                  onChange={(e) => setCreativeDirection(e.target.value)}
                  placeholder="Detail mood, key visual elements, color desires, and delivery requirements..."
                  rows={3}
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Reference Links / Moodboard URLs (Pinterest, Dropbox, Behance)
                </label>
                <input
                  type="text"
                  value={referenceLinks}
                  onChange={(e) => setReferenceLinks(e.target.value)}
                  placeholder="https://pinterest.com/..., https://drive.google.com/..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              {/* Advisory Brief Readiness & Art Direction Preview */}
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--bento-text)]">Art Direction & Brief Readiness Preview</p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Inspect recommended visual framing, preserved workspace identity constants, and brief completeness before submitting.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleEvaluateBrief}
                    disabled={evaluatingBrief}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-[11px] font-bold text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {evaluatingBrief ? "Checking..." : "Preview Direction"}
                  </button>
                </div>

                {directionPreview && (
                  <div className="space-y-2 pt-2 border-t border-[var(--bento-border)] text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[var(--bento-text)]">
                        Recommended Framing: {directionPreview.composition.recommended.family.name} ({directionPreview.composition.appliedAspectRatio})
                      </span>
                      <span className="font-semibold text-[var(--bento-muted)]">
                        {directionPreview.briefReadiness.readinessVerdict.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="text-[var(--bento-muted)]">{directionPreview.composition.recommended.rationale.join(" ")}</p>
                    <p className="text-[var(--bento-muted)]">{directionPreview.antiRepetition.explanations[0] || ""}</p>
                    {directionPreview.antiRepetition.preservedIdentityConstants.length > 0 && (
                      <p className="text-[var(--bento-subtle)]">
                        Locked constants preserved: {directionPreview.antiRepetition.preservedIdentityConstants.join("; ")}
                      </p>
                    )}
                    {directionPreview.briefReadiness.technicalRequirements
                      .filter((t) => t.status !== "pass")
                      .map((t) => (
                        <p key={t.id} className="text-amber-600 dark:text-amber-400">
                          • {t.label}: {t.detail}
                        </p>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--bento-border)]">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-xl bg-[var(--bento-elevated)] px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit}
                className="bg-theme-accent rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer shadow-sm"
              >
                {isSubmitting ? "Submitting..." : "Submit to KeedoHub"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
