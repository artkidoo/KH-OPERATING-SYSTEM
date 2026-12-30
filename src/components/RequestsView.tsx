import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useMembership } from "../hooks/useMembership";
import { api } from "../services/api";
import { CreativeRequest } from "../types";
import {
  Inbox,
  Plus,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Send,
  RefreshCw,
  MessageSquareWarning,
  ShieldAlert,
  FileAudio,
  Disc3,
} from "lucide-react";
import { RequestListSkeleton } from "./skeletons/ModuleSkeletons";
import { customerLabelFor, revisionLimitForPlan } from "../domain/productionWorkflow";
import { StudioBriefComposer } from "./brief/StudioBriefComposer";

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
    activeReleaseId,
    setActiveReleaseId,
    setWorkspaceNavIntent,
  } = useWorkspace();
  const { plan, tier, details, entitlements, refresh: refreshEntitlements } = useMembership({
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

  // Revision & clarification state
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [clarificationDrafts, setClarificationDrafts] = useState<Record<string, string>>({});
  const [submittingClarification, setSubmittingClarification] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!showNewModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowNewModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showNewModal]);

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
                Commission artwork, promo visuals, motion, and press kits.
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
              Dispatch a request for cover art, motion, branding, or promo.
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-3 sm:p-5"
          onClick={() => setShowNewModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="requests-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-7 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[var(--accent-pill-text)] uppercase tracking-[0.16em]">
                  KeedoHub Production Desk
                </span>
                <h3
                  id="requests-modal-title"
                  className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]"
                >
                  Request Creative Work
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close studio request dialog"
                className="rounded-lg border border-[var(--bento-border)] p-1.5 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <StudioBriefComposer
              mode="workspace-modal"
              persistDraft={false}
              initialReleaseId={activeReleaseId || ""}
              initialProjectId={projects[0]?.id || ""}
              onNotify={onNotify}
              onClose={() => setShowNewModal(false)}
              onSubmitted={() => {
                setQuotaErrorBanner(null);
                void loadRequests();
                void refreshEntitlements();
              }}
              onNavigateToWorkDesk={() => {
                setShowNewModal(false);
                onNavigateSection?.("my-work");
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
