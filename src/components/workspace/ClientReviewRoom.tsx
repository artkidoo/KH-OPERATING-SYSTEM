import React, { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useMembership } from "../../hooks/useMembership";
import { api } from "../../services/api";
import { isSaveDataEnabled, withImageVariant } from "../../utils/smartImage";
import { ReviewRoomSkeleton } from "../skeletons/ModuleSkeletons";
import {
  ProductionJob,
  ProductionDeliverable,
} from "../../types";
import { customerLabelFor, revisionLimitForPlan } from "../../domain/productionWorkflow";
import { isNonReleaseWorkJob } from "./myWorkHelpers";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  MessageSquare,
  Download,
  Maximize2,
  ExternalLink,
  ShieldCheck,
  Send,
  FileText,
  Music,
  X,
  Check,
  Lock,
  MessageSquareWarning,
  ShieldAlert,
  AlertTriangle,
} from "lucide-react";

type ReviewMediaKind = "video" | "audio" | "document" | "image";

function resolveDeliverableMediaKind(
  category?: string,
  fileType?: string,
  url?: string
): ReviewMediaKind {
  const cleanUrl = (url || "").trim().toLowerCase();
  const mime = (fileType || "").trim().toLowerCase();
  const cat = (category || "").trim().toLowerCase();

  if (cleanUrl.startsWith("data:video/") || mime.includes("video")) return "video";
  if (cleanUrl.startsWith("data:audio/") || mime.includes("audio")) return "audio";
  if (cleanUrl.startsWith("data:application/pdf") || mime.includes("pdf")) return "document";

  const cleanPath = cleanUrl.split("#")[0].split("?")[0];
  if (/\.(mp4|webm|mov|m4v)$/.test(cleanPath)) return "video";
  if (/\.(mp3|wav|ogg|m4a|aac|flac)$/.test(cleanPath)) return "audio";
  if (/\.pdf$/.test(cleanPath)) return "document";
  if (/\.(png|jpe?g|webp|gif|avif)$/.test(cleanPath)) return "image";

  if (cat === "video" || cat === "motion") return "video";
  if (cat === "audio") return "audio";
  if (cat === "document" || cat === "epk" || cat === "presentation") return "document";
  return "image";
}

interface ClientReviewRoomProps {
  projectId?: string;
  projectTitle?: string;
  nonReleaseOnly?: boolean;
  initialJobId?: string | null;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
  onRefreshAssets?: () => void;
}

export function ClientReviewRoom({
  projectId,
  nonReleaseOnly = false,
  initialJobId = null,
  onNotify,
  onRefreshAssets,
}: ClientReviewRoomProps) {
  const { activeWorkspace, token } = useAuth();
  const { refreshWorkspace } = useWorkspace();
  const { plan } = useMembership();

  const [jobs, setJobs] = useState<ProductionJob[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  // Version selection per deliverable ID
  const [activeVersionIndex, setActiveVersionIndex] = useState<Record<string, number>>({});

  // Clarification draft
  const [clarificationText, setClarificationText] = useState("");
  const [submittingClarification, setSubmittingClarification] = useState(false);

  // Revision Modal State
  const [revisionModal, setRevisionModal] = useState<{
    open: boolean;
    jobId: string;
    deliverableId?: string;
    deliverableTitle?: string;
    versionNumber?: number;
  }>({ open: false, jobId: "" });

  const [revisionReason, setRevisionReason] = useState<string>("");
  const [revisionChanges, setRevisionChanges] = useState<string>("");
  const [revisionRefUrl, setRevisionRefUrl] = useState<string>("");
  const [submittingRevision, setSubmittingRevision] = useState<boolean>(false);

  // Deliverable Approval State
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvalNote, setApprovalNote] = useState<string>("");
  const [showApprovalModal, setShowApprovalModal] = useState<{
    open: boolean;
    jobId: string;
    deliverableId?: string;
    deliverableTitle?: string;
    versionNumber?: number;
    isFinalAll?: boolean;
  }>({ open: false, jobId: "" });

  // Comment draft per deliverable ID
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingComment, setSubmittingComment] = useState<Record<string, boolean>>({});

  // Access verification state
  const [checkingAccessKey, setCheckingAccessKey] = useState<string | null>(null);

  // Fullscreen Preview Lightbox
  const [previewModal, setPreviewModal] = useState<{
    open: boolean;
    url: string;
    title: string;
    deliverableId: string;
    versionNumber: number;
    downloadAllowed: boolean;
    mediaKind: ReviewMediaKind;
  } | null>(null);

  useEffect(() => {
    if (!previewModal?.open && !showApprovalModal.open && !revisionModal.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (previewModal?.open) {
        setPreviewModal(null);
      } else if (showApprovalModal.open) {
        setShowApprovalModal({ open: false, jobId: "" });
      } else if (revisionModal.open) {
        setRevisionModal({ open: false, jobId: "" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewModal?.open, showApprovalModal.open, revisionModal.open]);

  const fetchJobs = async () => {
    if (!activeWorkspace?.id) return;
    try {
      setLoading(true);
      setLoadError(null);
      const data = await api.productionJobs.list(
        activeWorkspace.id,
        projectId && projectId !== "__ALL__" ? projectId : undefined
      );
      const rawJobs: ProductionJob[] = data.jobs || [];
      const loadedJobs: ProductionJob[] = nonReleaseOnly
        ? rawJobs.filter((j) => isNonReleaseWorkJob(j))
        : rawJobs;
      setJobs(loadedJobs);
      if (initialJobId && loadedJobs.some((j) => j.id === initialJobId)) {
        setActiveJobId(initialJobId);
      } else if (loadedJobs.length > 0 && (!activeJobId || !loadedJobs.some((j) => j.id === activeJobId))) {
        setActiveJobId(loadedJobs[0].id);
      } else if (loadedJobs.length === 0) {
        setActiveJobId(null);
      }
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : "Failed to load production deliverables.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [activeWorkspace?.id, projectId, nonReleaseOnly, initialJobId]);

  const activeJob = jobs.find((j) => j.id === activeJobId) || jobs[0] || null;
  const openClarification = activeJob?.clarifications?.find((c) => c.status === "open");
  const revisionCap = revisionLimitForPlan(plan);
  const revisionsUsed = activeJob?.revisions?.length || 0;

  const handleSubmitClarification = async () => {
    if (!activeWorkspace?.id || !activeJob || !clarificationText.trim()) {
      onNotify("Please enter your clarification response.", "error");
      return;
    }
    try {
      setSubmittingClarification(true);
      await api.productionJobs.clarify(activeWorkspace.id, activeJob.id, {
        clarificationId: openClarification?.id,
        response: clarificationText.trim(),
      });
      setClarificationText("");
      onNotify("Clarification submitted. Studio production resumed.", "success");
      await fetchJobs();
      if (refreshWorkspace) refreshWorkspace();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to submit clarification.", "error");
    } finally {
      setSubmittingClarification(false);
    }
  };

  const handleVerifiedAssetAccess = async (
    deliverable: ProductionDeliverable,
    versionNumber: number,
    mode: "preview" | "download"
  ) => {
    if (!activeWorkspace?.id || !activeJob) return;
    const key = `${deliverable.id}:${versionNumber}:${mode}`;
    setCheckingAccessKey(key);
    try {
      const access = await api.productionJobs.checkDeliverableAccess(
        activeWorkspace.id,
        activeJob.id,
        deliverable.id,
        versionNumber,
        mode
      );
      if (mode === "preview") {
        const matchedVersion = deliverable.versions.find((v) => v.versionNumber === versionNumber);
        const resolvedUrl = access.previewUrl || access.fileUrl;
        setPreviewModal({
          open: true,
          url: resolvedUrl,
          title: deliverable.title,
          deliverableId: deliverable.id,
          versionNumber,
          downloadAllowed: access.downloadAllowed,
          mediaKind: resolveDeliverableMediaKind(
            deliverable.category,
            matchedVersion?.fileType,
            access.fileUrl || access.previewUrl
          ),
        });
      } else {
        const targetUrl = access.fileUrl || access.previewUrl;
        if (!targetUrl) {
          onNotify("No deliverable file URL available yet.", "error");
          return;
        }
        const a = document.createElement("a");
        a.href = targetUrl;
        a.download = `${deliverable.title.replace(/\s+/g, "_")}_v${versionNumber}`;
        a.rel = "noreferrer";
        document.body.appendChild(a);
        a.click();
        a.remove();
        onNotify("Deliverable access verified.", "success");
      }
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Deliverable access denied.", "error");
    } finally {
      setCheckingAccessKey(null);
    }
  };

  const handleOpenRevisionModal = (
    jobId: string,
    deliverable?: ProductionDeliverable,
    verNum?: number
  ) => {
    setRevisionModal({
      open: true,
      jobId,
      deliverableId: deliverable?.id,
      deliverableTitle: deliverable?.title,
      versionNumber: verNum,
    });
    setRevisionReason("");
    setRevisionChanges("");
    setRevisionRefUrl("");
  };

  const handleSubmitRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !revisionModal.jobId) return;
    if (!revisionReason.trim()) {
      onNotify("Please provide a reason for the revision request.", "error");
      return;
    }

    try {
      setSubmittingRevision(true);
      await api.productionJobs.requestRevision(activeWorkspace.id, revisionModal.jobId, {
        deliverableId: revisionModal.deliverableId,
        deliverableTitle: revisionModal.deliverableTitle,
        versionNumber: revisionModal.versionNumber,
        reason: revisionReason.trim(),
        requestedChanges: revisionChanges.trim() || revisionReason.trim(),
        referenceUrl: revisionRefUrl.trim() || undefined,
      });

      onNotify(
        "Revision request sent to studio production. Previous version sign-off cleared until new proof is approved.",
        "success"
      );
      setRevisionModal({ open: false, jobId: "" });
      await fetchJobs();
      if (refreshWorkspace) refreshWorkspace();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Error submitting revision", "error");
    } finally {
      setSubmittingRevision(false);
    }
  };

  const handleConfirmApproval = async () => {
    if (!activeWorkspace?.id || !showApprovalModal.jobId) return;

    try {
      setApprovingId(showApprovalModal.deliverableId || showApprovalModal.jobId);
      await api.productionJobs.approve(activeWorkspace.id, showApprovalModal.jobId, {
        deliverableId: showApprovalModal.deliverableId,
        versionNumber: showApprovalModal.versionNumber,
        note: approvalNote.trim() || undefined,
        finalizeNow: showApprovalModal.isFinalAll,
      });

      onNotify(
        showApprovalModal.isFinalAll
          ? "All deliverables approved! Production is completed and master assets have been added to your Project & Library."
          : "Deliverable approved successfully!",
        "success"
      );

      setShowApprovalModal({ open: false, jobId: "" });
      setApprovalNote("");
      await fetchJobs();
      if (onRefreshAssets) onRefreshAssets();
      if (refreshWorkspace) refreshWorkspace();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Error approving deliverable", "error");
    } finally {
      setApprovingId(null);
    }
  };

  const handleAddComment = async (deliverableId: string, versionNumber: number) => {
    if (!activeWorkspace?.id || !activeJob) return;
    const text = commentDrafts[deliverableId]?.trim();
    if (!text) return;

    try {
      setSubmittingComment((prev) => ({ ...prev, [deliverableId]: true }));
      const res = await fetch(
        `/api/workspaces/${encodeURIComponent(activeWorkspace.id)}/production-jobs/${encodeURIComponent(activeJob.id)}/comments`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            deliverableId,
            versionNumber,
            content: text,
          }),
        }
      );

      if (res.ok) {
        setCommentDrafts((prev) => ({ ...prev, [deliverableId]: "" }));
        onNotify("Feedback note posted.", "success");
        await fetchJobs();
      } else {
        const errData = await res.json().catch(() => ({}));
        onNotify(errData.error || "Failed to post feedback note.", "error");
      }
    } catch {
      onNotify("Network error posting feedback note.", "error");
    } finally {
      setSubmittingComment((prev) => ({ ...prev, [deliverableId]: false }));
    }
  };

  if (loading && jobs.length === 0) {
    return <ReviewRoomSkeleton />;
  }

  if (loadError && jobs.length === 0) {
    return (
      <div className="bento-card rounded-3xl border-red-500/30 p-8 text-center space-y-3">
        <AlertCircle className="mx-auto h-7 w-7 text-red-500" />
        <h4 className="text-sm font-bold text-[var(--bento-text)]">Unable to load deliverables</h4>
        <p className="text-xs text-[var(--bento-muted)]">{loadError}</p>
        <button
          type="button"
          onClick={fetchJobs}
          className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      </div>
    );
  }

  if (jobs.length === 0) {
    return (
      <div className="bento-card rounded-3xl border-dashed p-6 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bento-elevated)] text-[var(--bento-subtle)] mb-3">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <h4 className="text-sm font-bold text-[var(--bento-text)]">Client Review Room</h4>
        <p className="mt-1 text-xs text-[var(--bento-muted)] max-w-md mx-auto">
          When you submit a creative request for this workspace or project, proofs, revision rounds, and final deliverable files will appear here.
        </p>
      </div>
    );
  }

  const pendingReviewCount = jobs.reduce((acc, job) => {
    if (job.status === "DELIVERED" || job.status === "CANCELLED") return acc;
    return (
      acc +
      job.deliverables.filter(
        (d) => d.status === "client_review" || job.status === "CLIENT_REVIEW"
      ).length
    );
  }, 0);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bento-card-highlight relative overflow-hidden rounded-3xl p-4 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[1px] w-4 bg-[var(--accent-color)]" />
                Client Review &amp; Approval Room
              </span>
              {pendingReviewCount > 0 && (
                <span className="rounded-md bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  {pendingReviewCount} Deliverable{pendingReviewCount > 1 ? "s" : ""} Awaiting Review
                </span>
              )}
            </div>
            <h2 className="mt-2 font-['Space_Grotesk'] text-xl md:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
              Production Deliverables &amp; Master Approvals
            </h2>
            <p className="mt-1 text-xs text-[var(--bento-muted)] max-w-2xl">
              Inspect creative deliverables from the studio, respond to brief clarifications, request iterative revisions, and approve final master files into your Library.
            </p>
          </div>

          {jobs.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {jobs.map((job) => {
                const isSelected = job.id === activeJob?.id;
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => setActiveJobId(job.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-theme-accent shadow-sm"
                        : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {job.serviceName}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Job Status Bar */}
        {activeJob && (
          <div className="mt-5 pt-4 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-[var(--bento-text)]">{activeJob.serviceName}</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)]">
                Studio:{" "}
                <span className="font-bold text-[var(--bento-text)] capitalize">
                  {(activeJob.assignedStudio || "Unassigned").replace(/_/g, " ")}
                </span>
              </span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)]">
                Lead:{" "}
                <span className="font-bold text-[var(--bento-text)]">
                  {activeJob.assignedProducer || "Pending Studio Assignment"}
                </span>
              </span>
              {activeJob.dueDate && (
                <>
                  <span className="text-[var(--bento-subtle)]">·</span>
                  <span className="text-[var(--bento-muted)] tabular-nums">
                    Target: <span className="font-bold text-[var(--bento-text)]">{activeJob.dueDate}</span>
                  </span>
                </>
              )}
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)] font-mono tabular-nums">
                Revisions: <span className="font-bold text-[var(--bento-text)]">{revisionsUsed}/{revisionCap}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-3 py-1 text-[10px] font-bold uppercase tracking-wider border ${
                  activeJob.status === "DELIVERED" || activeJob.status === "APPROVED"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : activeJob.status === "CLIENT_REVIEW" || activeJob.status === "AWAITING_CLARIFICATION"
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : activeJob.status === "REVISION_REQUESTED"
                    ? "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30"
                    : activeJob.status === "CANCELLED" || activeJob.status === "BLOCKED"
                    ? "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30"
                    : "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                }`}
              >
                {customerLabelFor(activeJob.status)}
              </span>

              {(activeJob.status === "CLIENT_REVIEW" || activeJob.status === "APPROVED") && (
                <button
                  type="button"
                  onClick={() =>
                    setShowApprovalModal({
                      open: true,
                      jobId: activeJob.id,
                      isFinalAll: true,
                      deliverableTitle: "All Project Deliverables",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {activeJob.status === "APPROVED" ? "Finalize To Library" : "Approve All & Deliver"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Action Needed: Brief Clarification */}
      {activeJob && (openClarification || activeJob.status === "AWAITING_CLARIFICATION") && (
        <div className="bento-card rounded-2xl border-amber-500/40 bg-amber-500/10 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <MessageSquareWarning className="w-5 h-5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-[var(--bento-text)]">
                Action Needed: Studio Clarification Request
              </p>
              <p className="text-xs text-[var(--bento-muted)]">
                {openClarification?.prompt ||
                  "KeedoHub Studio needs additional details on your creative brief before production can continue."}
              </p>
              {openClarification?.missingFields && openClarification.missingFields.length > 0 && (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Requested details: {openClarification.missingFields.join(", ")}
                </p>
              )}
            </div>
          </div>
          <textarea
            value={clarificationText}
            onChange={(e) => setClarificationText(e.target.value)}
            rows={2}
            placeholder="Share your clarification notes or asset links here..."
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={submittingClarification}
              onClick={handleSubmitClarification}
              className="bg-theme-accent rounded-xl px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {submittingClarification ? "Sending..." : "Send Clarification & Resume"}
            </button>
          </div>
        </div>
      )}

      {/* Blocked Hold Notice */}
      {activeJob && activeJob.status === "BLOCKED" && (
        <div className="bento-card rounded-2xl border-red-500/35 bg-red-500/10 p-4 flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-bold text-[var(--bento-text)]">Production Temporarily On Hold</p>
            <p className="text-[var(--bento-muted)] mt-0.5">
              {activeJob.blockedReason || "Studio production has paused this job pending dependency resolution."}
            </p>
          </div>
        </div>
      )}

      {/* Client Visible Studio Message */}
      {activeJob?.clientVisibleNotes && (
        <div className="bento-card rounded-2xl p-4 flex items-start gap-3">
          <MessageSquare className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-bold text-[var(--bento-text)]">Studio Production Note:</p>
            <p className="text-[var(--bento-muted)] mt-0.5">{activeJob.clientVisibleNotes}</p>
          </div>
        </div>
      )}

      {/* Deliverables Grid */}
      {activeJob && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[var(--bento-text)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <span>Deliverable Packages ({activeJob.deliverables.length})</span>
            </h3>
            <span className="text-xs text-[var(--bento-subtle)]">
              Each package maintains independent version history and approval sign-off
            </span>
          </div>

          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
            {activeJob.deliverables.map((del) => {
              const totalVersions = del.versions.length;
              const selectedIdx =
                activeVersionIndex[del.id] !== undefined
                  ? activeVersionIndex[del.id]
                  : totalVersions > 0
                  ? totalVersions - 1
                  : 0;

              const currentVersion = del.versions[selectedIdx] || null;
              const isDelivered = del.status === "delivered" || activeJob.status === "DELIVERED";
              const isApproved = del.status === "approved" || isDelivered;
              const isUnderRevision = del.status === "revision_requested";
              const hasSupersededApproval = Boolean(
                !isApproved &&
                  activeJob.approvals?.some((a) => a.deliverableId === del.id && a.superseded)
              );

              const mediaKind = resolveDeliverableMediaKind(
                del.category,
                currentVersion?.fileType,
                currentVersion?.fileUrl || currentVersion?.previewUrl
              );
              const isVideo = mediaKind === "video";
              const isAudio = mediaKind === "audio";
              const isDoc = mediaKind === "document";

              const downloadAllowed = del.downloadAllowed !== false;

              return (
                <div
                  key={del.id}
                  className={`bento-card rounded-3xl transition-all overflow-hidden flex flex-col justify-between shadow-sm ${
                    isApproved
                      ? "border-emerald-500/40"
                      : isUnderRevision
                      ? "border-orange-500/40"
                      : del.status === "client_review"
                      ? "border-amber-500/45"
                      : ""
                  }`}
                >
                  {/* Top Bar */}
                  <div className="p-4 sm:p-5 pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                            {del.category || "Creative Deliverable"}
                          </span>
                          <span className="text-[var(--bento-subtle)]">·</span>
                          <span className="text-[10px] text-[var(--bento-muted)] font-mono">
                            {del.specs || del.format}
                          </span>
                        </div>
                        <h4 className="mt-1 text-base font-bold text-[var(--bento-text)] tracking-tight">
                          {del.title}
                        </h4>
                      </div>

                      <span
                        className={`rounded-md px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
                          isDelivered
                            ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                            : isApproved
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                            : isUnderRevision
                            ? "bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/30"
                            : del.status === "client_review"
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
                            : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]"
                        }`}
                      >
                        {isDelivered
                          ? "Delivered to Project"
                          : isApproved
                          ? "Approved"
                          : isUnderRevision
                          ? "Revision Requested"
                          : del.status === "client_review"
                          ? "Review Ready"
                          : "In Production"}
                      </span>
                    </div>

                    {hasSupersededApproval && (
                      <div className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300 flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          A previous approval was superseded by newer studio proof or revision. Review and approve the latest version before delivery.
                        </span>
                      </div>
                    )}

                    {/* Version Switcher */}
                    {totalVersions > 0 && (
                      <div className="mt-3 flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-[var(--bento-muted)]">Versions:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {del.versions.map((ver, idx) => {
                            const isVerActive = selectedIdx === idx;
                            return (
                              <button
                                key={ver.id}
                                type="button"
                                onClick={() =>
                                  setActiveVersionIndex((prev) => ({
                                    ...prev,
                                    [del.id]: idx,
                                  }))
                                }
                                className={`rounded-lg px-2.5 py-0.5 text-xs font-bold font-mono transition-all cursor-pointer ${
                                  isVerActive
                                    ? "bg-theme-accent shadow-xs"
                                    : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                                }`}
                              >
                                v{ver.versionNumber}
                                {ver.status === "approved" && " ✓"}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Media Preview Container */}
                  <div className="px-4 sm:px-5 py-2">
                    {currentVersion ? (
                      <div className="relative overflow-hidden rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] group">
                        {isVideo ? (
                          <div className="aspect-video w-full bg-black flex items-center justify-center">
                            <video
                              src={currentVersion.fileUrl || currentVersion.previewUrl}
                              controls
                              playsInline
                              preload={isSaveDataEnabled() ? "none" : "metadata"}
                              className="h-full w-full object-contain"
                              poster={withImageVariant(currentVersion.previewUrl, "card")}
                            />
                          </div>
                        ) : isAudio ? (
                          <div className="p-6 bg-[var(--bento-elevated)] flex flex-col items-center justify-center min-h-[200px] gap-3">
                            <div className="h-11 w-11 rounded-2xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center">
                              <Music className="w-6 h-6 text-[var(--accent-pill-text)]" />
                            </div>
                            <p className="text-xs font-bold text-[var(--bento-text)] max-w-xs truncate">
                              {currentVersion.title || del.title}
                            </p>
                            <audio
                              src={currentVersion.fileUrl || currentVersion.previewUrl}
                              controls
                              className="w-full max-w-sm"
                            />
                            {downloadAllowed && (
                              <button
                                type="button"
                                disabled={checkingAccessKey === `${del.id}:${currentVersion.versionNumber}:download`}
                                onClick={() => handleVerifiedAssetAccess(del, currentVersion.versionNumber, "download")}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] hover:border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" /> Download Audio Master
                              </button>
                            )}
                          </div>
                        ) : isDoc ? (
                          <div className="p-8 text-center bg-[var(--bento-elevated)] flex flex-col items-center justify-center min-h-[220px]">
                            <FileText className="w-12 h-12 text-[var(--accent-pill-text)] mb-2" />
                            <p className="text-xs font-bold text-[var(--bento-text)] max-w-xs truncate">
                              {currentVersion.title}
                            </p>
                            <p className="text-[10px] text-[var(--bento-muted)] mt-1 font-mono">
                              {del.format} · {currentVersion.fileSize || "Master Document"}
                            </p>
                            {downloadAllowed ? (
                              <button
                                type="button"
                                disabled={checkingAccessKey === `${del.id}:${currentVersion.versionNumber}:download`}
                                onClick={() => handleVerifiedAssetAccess(del, currentVersion.versionNumber, "download")}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] hover:border-[var(--accent-border)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" /> Open Document
                              </button>
                            ) : (
                              <span className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-1.5 text-[11px] font-semibold text-[var(--bento-muted)]">
                                <Lock className="w-3.5 h-3.5" /> Download locked until approved
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="relative aspect-video w-full overflow-hidden bg-zinc-950/90 flex items-center justify-center">
                            <img
                              src={currentVersion.previewUrl || currentVersion.fileUrl}
                              alt={currentVersion.title}
                              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-black/35 sm:bg-black/45 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-end sm:items-center justify-end sm:justify-center p-2 sm:p-0 gap-2 sm:backdrop-blur-xs">
                              <button
                                type="button"
                                onClick={() => handleVerifiedAssetAccess(del, currentVersion.versionNumber, "preview")}
                                className="rounded-xl bg-zinc-900/90 border border-white/20 p-2 text-white hover:bg-zinc-800 cursor-pointer transition-colors shadow-lg"
                                title="Fullscreen Preview"
                              >
                                <Maximize2 className="w-4 h-4" />
                              </button>
                              {downloadAllowed ? (
                                <button
                                  type="button"
                                  disabled={checkingAccessKey === `${del.id}:${currentVersion.versionNumber}:download`}
                                  onClick={() => handleVerifiedAssetAccess(del, currentVersion.versionNumber, "download")}
                                  className="rounded-xl bg-zinc-900/90 border border-white/20 p-2 text-white hover:bg-zinc-800 cursor-pointer transition-colors shadow-lg"
                                  title="Verified Download"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                              ) : (
                                <span
                                  className="rounded-xl bg-zinc-900/90 border border-white/20 p-2 text-zinc-400"
                                  title="Download restricted until approval"
                                >
                                  <Lock className="w-4 h-4" />
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Version info & Provenance footer */}
                        <div className="p-3 bg-[var(--bento-card)] border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--bento-muted)] font-mono">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>
                              v{currentVersion.versionNumber} uploaded by {currentVersion.uploadedBy}
                            </span>
                            {(currentVersion.provenanceStage || currentVersion.artifactOrigin) && (
                              <span className="rounded border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[var(--bento-text)]">
                                {currentVersion.provenanceStage === "final_delivery"
                                  ? "Final Delivery · Verified Seal"
                                  : currentVersion.provenanceStage === "client_approved"
                                  ? "Client Approved"
                                  : currentVersion.provenanceStage === "admin_approved"
                                  ? "Studio Admin Approved"
                                  : currentVersion.provenanceStage === "internal_qc_approved"
                                  ? "Studio QC Cleared"
                                  : currentVersion.artifactOrigin === "ai_generated_draft"
                                  ? "AI Draft Proof"
                                  : currentVersion.artifactOrigin === "deterministic_render"
                                  ? "Parametric Render"
                                  : "Studio Proof"}
                              </span>
                            )}
                          </div>
                          <span>
                            {currentVersion.immutableSnapshotHash
                              ? `#${currentVersion.immutableSnapshotHash.slice(0, 8)} · `
                              : ""}
                            {currentVersion.fileSize || del.format}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-elevated)] p-8 text-center">
                        <Clock className="mx-auto w-6 h-6 text-[var(--bento-subtle)] mb-1" />
                        <p className="text-xs font-semibold text-[var(--bento-muted)]">
                          Initial proof being crafted by studio
                        </p>
                        <p className="text-[10px] text-[var(--bento-subtle)] mt-1 font-mono">
                          Spec: {del.specs}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Version Notes */}
                  {currentVersion?.notes && (
                    <div className="px-4 sm:px-5 py-2">
                      <p className="text-xs text-[var(--bento-muted)] italic bg-[var(--bento-elevated)] rounded-xl p-2.5 border border-[var(--bento-border)]">
                        &ldquo;{currentVersion.notes}&rdquo;
                      </p>
                    </div>
                  )}

                  {/* Comments */}
                  {currentVersion && (
                    <div className="px-4 sm:px-5 py-2 space-y-2">
                      {currentVersion.comments && currentVersion.comments.length > 0 && (
                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                          {currentVersion.comments.map((comm) => (
                            <div
                              key={comm.id}
                              className={`rounded-xl p-2 text-xs ${
                                comm.authorRole === "client"
                                  ? "bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--bento-text)] ml-4"
                                  : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-text)] mr-4"
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-bold text-[var(--bento-muted)] mb-0.5">
                                <span>{comm.authorName}</span>
                                <span className="uppercase text-[9px] text-[var(--bento-subtle)]">
                                  {comm.authorRole}
                                </span>
                              </div>
                              <p className="text-[var(--bento-text)] text-xs">{comm.content}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={commentDrafts[del.id] || ""}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [del.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleAddComment(del.id, currentVersion.versionNumber);
                            }
                          }}
                          placeholder={`Comment on v${currentVersion.versionNumber}...`}
                          className="flex-1 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(del.id, currentVersion.versionNumber)}
                          disabled={submittingComment[del.id] || !commentDrafts[del.id]?.trim()}
                          className="rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] hover:border-[var(--accent-border)] px-2.5 py-1.5 text-xs font-bold text-[var(--bento-text)] transition-colors disabled:opacity-40 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Review Action Controls */}
                  <div className="p-4 sm:p-5 pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[11px] text-[var(--bento-subtle)] font-mono">
                      {isApproved ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Approved
                        </span>
                      ) : (
                        <span>Review v{currentVersion?.versionNumber || 1}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isDelivered &&
                        activeJob.status !== "CANCELLED" &&
                        ["IN_PRODUCTION", "INTERNAL_REVIEW", "CLIENT_REVIEW", "APPROVED"].includes(activeJob.status) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenRevisionModal(
                                activeJob.id,
                                del,
                                currentVersion?.versionNumber
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Request Revision
                          </button>
                        )}

                      {!isApproved &&
                        activeJob.status !== "CANCELLED" &&
                        ["INTERNAL_REVIEW", "CLIENT_REVIEW", "REVISION_REQUESTED", "APPROVED"].includes(activeJob.status) &&
                        currentVersion && (
                          <button
                            type="button"
                            onClick={() =>
                              setShowApprovalModal({
                                open: true,
                                jobId: activeJob.id,
                                deliverableId: del.id,
                                deliverableTitle: del.title,
                                versionNumber: currentVersion.versionNumber,
                              })
                            }
                            disabled={approvingId === del.id}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {approvingId === del.id ? "Approving..." : "Approve"}
                          </button>
                        )}

                      {isDelivered && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-xl">
                          <ShieldCheck className="w-3.5 h-3.5" /> Final Master in Library
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Revisions History */}
          {activeJob.revisions && activeJob.revisions.length > 0 && (
            <div className="bento-card rounded-3xl p-5 space-y-3">
              <h4 className="text-xs font-bold text-[var(--bento-text)] uppercase tracking-wider flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 text-orange-500" />
                Revision History ({activeJob.revisions.length}/{revisionCap})
              </h4>
              <div className="space-y-2">
                {activeJob.revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[var(--bento-text)]">
                          {rev.deliverableTitle || "Package Revision"}
                        </span>
                        {rev.versionNumber && (
                          <span className="text-[10px] font-mono text-[var(--bento-muted)]">
                            (Target: v{rev.versionNumber})
                          </span>
                        )}
                        <span
                          className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-md ${
                            rev.status === "RESOLVED"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-orange-500/10 text-orange-700 dark:text-orange-300"
                          }`}
                        >
                          {rev.status}
                        </span>
                      </div>
                      <p className="text-[var(--bento-muted)] mt-1">
                        <span className="text-[var(--bento-subtle)]">Reason:</span> {rev.reason}
                      </p>
                      {rev.requestedChanges && (
                        <p className="text-[var(--bento-text)] mt-0.5">{rev.requestedChanges}</p>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-[var(--bento-subtle)] shrink-0">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Revision Modal Dialog */}
      {revisionModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Request Revision"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div>
                <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
                  Iterative Creative Revision
                </span>
                <h3 className="text-base font-bold text-[var(--bento-text)]">
                  Request Revision for {revisionModal.deliverableTitle || "Package"}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setRevisionModal({ open: false, jobId: "" })}
                className="rounded-xl p-1 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRevision} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                  Revision Reason *
                </label>
                <input
                  type="text"
                  required
                  value={revisionReason}
                  onChange={(e) => setRevisionReason(e.target.value)}
                  placeholder="e.g. Adjust typography contrast, color tone adjustment, typo in copy"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                  Specific Requested Changes *
                </label>
                <textarea
                  required
                  rows={4}
                  value={revisionChanges}
                  onChange={(e) => setRevisionChanges(e.target.value)}
                  placeholder="Describe in detail what adjustments our studio production team should make for the next version..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--bento-text)] mb-1">
                  Visual Reference URL (Optional)
                </label>
                <input
                  type="url"
                  value={revisionRefUrl}
                  onChange={(e) => setRevisionRefUrl(e.target.value)}
                  placeholder="https://pinterest.com/... or cloud link with reference"
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="pt-3 border-t border-[var(--bento-border)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRevisionModal({ open: false, jobId: "" })}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRevision}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${submittingRevision ? "animate-spin" : ""}`}
                  />
                  {submittingRevision ? "Submitting..." : "Submit Revision Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approval Confirmation Modal */}
      {showApprovalModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Approval"
        >
          <div className="w-full max-w-md rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--bento-text)]">Confirm Approval</h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  {showApprovalModal.deliverableTitle || "Creative Asset"}
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--bento-muted)]">
              {showApprovalModal.isFinalAll
                ? "Approving this delivery will finalize all master assets, record client sign-off, and automatically publish the deliverable files into your Project and Workspace Library."
                : "Approving this deliverable confirms your sign-off on this version. You can add a note below."}
            </p>

            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-muted)] mb-1">
                Approval Sign-off Note (Optional)
              </label>
              <input
                type="text"
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                placeholder="e.g. Master approved for release."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="pt-3 border-t border-[var(--bento-border)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowApprovalModal({ open: false, jobId: "" })}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApproval}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Confirm Sign-Off
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Media Lightbox */}
      {previewModal?.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Asset Preview"
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setPreviewModal(null)}
            className="absolute top-4 right-4 rounded-xl bg-zinc-900/80 p-2 text-white hover:bg-zinc-800 cursor-pointer z-10"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-2xl flex flex-col items-center">
            {previewModal.mediaKind === "video" ? (
              <video
                src={previewModal.url}
                controls
                playsInline
                autoPlay
                className="max-h-[80vh] max-w-[85vw] rounded-xl shadow-2xl bg-black"
              />
            ) : previewModal.mediaKind === "audio" ? (
              <div className="rounded-2xl border border-white/15 bg-zinc-900 p-5 sm:p-8 flex flex-col items-center gap-4 w-full min-w-[260px] max-w-[420px] sm:min-w-[420px]">
                <Music className="w-12 h-12 text-amber-400" />
                <p className="text-sm font-bold text-white text-center break-words max-w-full">{previewModal.title}</p>
                <audio src={previewModal.url} controls autoPlay className="w-full" />
              </div>
            ) : previewModal.mediaKind === "document" ? (
              <div className="rounded-2xl border border-white/15 bg-zinc-900 p-5 sm:p-8 flex flex-col items-center gap-4 w-full min-w-[260px] max-w-[420px] sm:min-w-[420px] text-center">
                <FileText className="w-12 h-12 text-amber-400" />
                <p className="text-sm font-bold text-white">{previewModal.title}</p>
                <a
                  href={previewModal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Document
                </a>
              </div>
            ) : (
              <img
                src={previewModal.url}
                alt={previewModal.title}
                className="max-h-[80vh] max-w-[85vw] object-contain rounded-xl shadow-2xl"
              />
            )}
            <div className="mt-3 flex items-center justify-between w-full px-4 text-xs text-zinc-300">
              <span className="font-bold">{previewModal.title}</span>
              {previewModal.downloadAllowed && (
                <button
                  type="button"
                  onClick={() => {
                    const del = activeJob?.deliverables.find((d) => d.id === previewModal.deliverableId);
                    if (del) handleVerifiedAssetAccess(del, previewModal.versionNumber, "download");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1 text-white hover:bg-zinc-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
