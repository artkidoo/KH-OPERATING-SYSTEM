import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import {
  ProductionJob,
  ProductionJobStatus,
  AdminJobIntelligenceReport,
  ProductionQueuesAndWorkload,
  InternalQcCheckItem,
  ProductionCollaborator,
  BrainExecutionRun,
  DeliverableArtifactOrigin,
  DeliverableProvenanceStage,
} from "../types";
import {
  ShieldCheck,
  Factory,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Plus,
  Send,
  Upload,
  Eye,
  FileText,
  Search,
  ExternalLink,
  MessageSquare,
  Lock,
  Layers,
  Check,
  Compass,
  Users,
  PauseCircle,
  PlayCircle,
  ClipboardCheck,
  History,
  HelpCircle,
  Cpu,
  Sparkles,
  Image as ImageIcon,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

import { canAdvanceProduction } from "../domain/productionWorkflow";
import { ProductionQueueSkeleton } from "./skeletons/ModuleSkeletons";
import { CampaignPackageApprovalPanel } from "./admin/CampaignPackageApprovalPanel";

const PROVENANCE_BADGES: Record<DeliverableProvenanceStage, { label: string; cls: string }> = {
  ai_generated_draft: { label: "1 · AI Draft", cls: "bg-purple-500/15 text-purple-300 border-purple-500/30" },
  human_refined_draft: { label: "2 · Human Refined", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  internal_qc_approved: { label: "3 · Internal QC Approved", cls: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" },
  admin_approved: { label: "4 · Admin Approved", cls: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30" },
  client_approved: { label: "5 · Client Approved", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  final_delivery: { label: "6 · Final Delivery", cls: "bg-emerald-600/25 text-emerald-200 border-emerald-500/40" },
};

function formatExecutionModeBadge(mode?: string): { label: string; cls: string } {
  if (mode === "ai_image_or_copy") {
    return { label: "AI Draft Route", cls: "bg-purple-500/15 text-purple-300 border-purple-500/30" };
  }
  if (mode === "deterministic_render") {
    return { label: "Studio Template Render", cls: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30" };
  }
  return { label: "Human Studio Production", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" };
}

const PRODUCTION_STATUSES: { id: ProductionJobStatus; label: string; color: string }[] = [
  { id: "SUBMITTED", label: "Submitted", color: "bg-zinc-800 text-zinc-300 border-zinc-700" },
  { id: "AWAITING_CLARIFICATION", label: "Awaiting Clarification", color: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  { id: "TRIAGED", label: "Triaged", color: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
  { id: "ASSIGNED", label: "Assigned", color: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  { id: "IN_PRODUCTION", label: "In Production", color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" },
  { id: "BLOCKED", label: "Blocked / On Hold", color: "bg-red-500/15 text-red-300 border-red-500/30" },
  { id: "INTERNAL_REVIEW", label: "Internal QC", color: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20" },
  { id: "CLIENT_REVIEW", label: "Client Review", color: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  { id: "REVISION_REQUESTED", label: "Revision Requested", color: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  { id: "APPROVED", label: "Approved", color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  { id: "DELIVERED", label: "Delivered", color: "bg-emerald-600/20 text-emerald-300 border-emerald-500/40" },
  { id: "CANCELLED", label: "Cancelled", color: "bg-red-500/10 text-red-400 border-red-500/30" },
];

const CANONICAL_STUDIOS: { id: string; label: string }[] = [
  { id: "artwork", label: "Visual Art & Artwork" },
  { id: "motion", label: "Motion & Video" },
  { id: "content", label: "Social & Content" },
  { id: "lyrics", label: "Lyrics & Audio Visual" },
  { id: "epk", label: "EPK & Editorial" },
  { id: "brand_asset", label: "Brand Identity & Kit" },
  { id: "document", label: "Documents & Decks" },
  { id: "template_engine", label: "Template System" },
  { id: "export_engine", label: "Export & Packaging" },
];

const QUEUE_TABS: { key: keyof ProductionQueuesAndWorkload["queues"]; label: string }[] = [
  { key: "all", label: "All Jobs" },
  { key: "intake", label: "Intake" },
  { key: "awaiting_clarification", label: "Clarification" },
  { key: "unassigned", label: "Unassigned" },
  { key: "in_production", label: "In Production" },
  { key: "internal_review", label: "Internal QC" },
  { key: "client_review", label: "Client Review" },
  { key: "revisions", label: "Revisions" },
  { key: "delivery_ready", label: "Delivery Ready" },
  { key: "blocked", label: "Blocked" },
  { key: "overdue", label: "Overdue" },
  { key: "delivered", label: "Delivered" },
];

function normalizeStudioId(raw?: string): string {
  const s = (raw || "").trim();
  if (!s) return "artwork";
  const lower = s.toLowerCase();
  if (CANONICAL_STUDIOS.some((st) => st.id === lower)) return lower;
  if (lower.includes("motion") || lower.includes("video")) return "motion";
  if (lower.includes("brand")) return "brand_asset";
  if (lower.includes("epk") || lower.includes("editorial")) return "epk";
  if (lower.includes("lyric") || lower.includes("music") || lower.includes("audio")) return "lyrics";
  if (lower.includes("doc")) return "document";
  if (lower.includes("content") || lower.includes("marketing")) return "content";
  return "artwork";
}

function normalizePriorityValue(raw?: string): "low" | "medium" | "high" | "urgent" {
  const p = (raw || "medium").toLowerCase();
  if (p === "normal") return "medium";
  if (p === "rush") return "urgent";
  if (p === "low" || p === "medium" || p === "high" || p === "urgent") return p;
  return "medium";
}

function isJobOverdue(job: ProductionJob): boolean {
  if (job.status === "DELIVERED" || job.status === "CANCELLED") return false;
  if (!job.dueDate || job.dueDate === "Flexible") return false;
  const ms = new Date(job.dueDate).getTime();
  return Number.isFinite(ms) && ms < Date.now();
}

function isTerminalJobStatus(status?: ProductionJobStatus): boolean {
  return status === "DELIVERED" || status === "CANCELLED";
}

const DEFAULT_QC_CHECKS: InternalQcCheckItem[] = [
  { id: "spec_match", label: "Format, dimensions & delivery specs match brief", type: "technical", passed: true },
  { id: "file_integrity", label: "File integrity, resolution & safe link verified", type: "technical", passed: true },
  { id: "brief_alignment", label: "Creative execution aligns with original brief & direction", type: "creative", passed: true },
  { id: "rights_clear", label: "References, copy & asset usage verified clear", type: "technical", passed: true },
];

export function ProductionCenter({
  onNotify,
  initialJobId,
  onClearJob,
  initialMode,
  initialQueueFilter,
  hideModeSwitcher = false,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  initialJobId?: string | null;
  onClearJob?: () => void;
  initialMode?: "campaigns" | "jobs" | "deliveries";
  initialQueueFilter?: string;
  hideModeSwitcher?: boolean;
}) {
  const { user } = useAuth();

  const [jobs, setJobs] = useState<ProductionJob[]>([]);
  const [workload, setWorkload] = useState<ProductionQueuesAndWorkload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [showAdvancedOps, setShowAdvancedOps] = useState(false);
  const [centerMode, setCenterMode] = useState<"campaigns" | "jobs" | "deliveries">(
    initialJobId ? "jobs" : initialMode || "campaigns"
  );

  // Filters
  const [queueFilter, setQueueFilter] = useState<string>(
    initialQueueFilter || (initialMode === "deliveries" ? "delivery_ready" : "all")
  );
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [studioFilter, setStudioFilter] = useState<string>("ALL");
  const [producerFilter, setProducerFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Edit / assignment fields for selected job
  const [assignedStudio, setAssignedStudio] = useState("artwork");
  const [assignedProducer, setAssignedProducer] = useState("");
  const [assignedAdminId, setAssignedAdminId] = useState("");
  const [collaborators, setCollaborators] = useState<ProductionCollaborator[]>([]);
  const [newCollabName, setNewCollabName] = useState("");
  const [newCollabRole, setNewCollabRole] = useState("");
  const [assignmentReason, setAssignmentReason] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [dueDate, setDueDate] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [clientVisibleNotes, setClientVisibleNotes] = useState("");
  const [savingJob, setSavingJob] = useState(false);
  const [savingAssign, setSavingAssign] = useState(false);

  // Clarification & Blocker controls
  const [showClarifyBox, setShowClarifyBox] = useState(false);
  const [clarifyPrompt, setClarifyPrompt] = useState("");
  const [clarifyMissingFields, setClarifyMissingFields] = useState("");
  const [submittingClarify, setSubmittingClarify] = useState(false);

  const [showBlockBox, setShowBlockBox] = useState(false);
  const [blockReasonInput, setBlockReasonInput] = useState("");
  const [submittingBlock, setSubmittingBlock] = useState(false);

  // Internal QC state
  const [qcDeliverableId, setQcDeliverableId] = useState("");
  const [qcChecks, setQcChecks] = useState<InternalQcCheckItem[]>(DEFAULT_QC_CHECKS);
  const [qcNotes, setQcNotes] = useState("");
  const [qcBlockingIssues, setQcBlockingIssues] = useState("");
  const [submittingQc, setSubmittingQc] = useState(false);

  // Deliverable version upload form state
  const [activeUploadDelId, setActiveUploadDelId] = useState<string | null>(null);
  const [newVerTitle, setNewVerTitle] = useState("");
  const [newVerPreviewUrl, setNewVerPreviewUrl] = useState("");
  const [newVerFileUrl, setNewVerFileUrl] = useState("");
  const [newVerFileType, setNewVerFileType] = useState("image/png");
  const [newVerFileSize, setNewVerFileSize] = useState("");
  const [newVerNotes, setNewVerNotes] = useState("");
  const [newVerStatus, setNewVerStatus] = useState<"client_review" | "internal_review" | "internal">("client_review");
  const [newVerArtifactOrigin, setNewVerArtifactOrigin] = useState<DeliverableArtifactOrigin>("human_refined_draft");
  const [submittingVersion, setSubmittingVersion] = useState(false);
  const [submittingAdminApprove, setSubmittingAdminApprove] = useState(false);

  // Orchestration Queue & Admin Cost Telemetry (tucked under collapsed Advanced section)
  const [orchestrationRuns, setOrchestrationRuns] = useState<BrainExecutionRun[]>([]);
  const [orchestrationSummary, setOrchestrationSummary] = useState<{
    totalRuns: number;
    completedRuns: number;
    failedRuns: number;
    cancelledRuns: number;
    totalEstimatedCostUsd: number;
    totalGeminiCalls: number;
  } | null>(null);
  const [loadingOrchestration, setLoadingOrchestration] = useState(false);
  const [orchestrationActionId, setOrchestrationActionId] = useState<string | null>(null);

  // New deliverable package form
  const [showAddDeliverable, setShowAddDeliverable] = useState(false);
  const [newDelTitle, setNewDelTitle] = useState("");
  const [newDelCategory, setNewDelCategory] = useState("artwork");
  const [newDelFormat, setNewDelFormat] = useState("JPG / PNG");
  const [newDelSpecs, setNewDelSpecs] = useState("3000x3000px 300DPI");
  const [creatingDeliverable, setCreatingDeliverable] = useState(false);

  // Phase 5: Creative Intelligence & Art Direction state
  const [intelligence, setIntelligence] = useState<AdminJobIntelligenceReport | null>(null);
  const [loadingIntel, setLoadingIntel] = useState(false);
  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [selectedAspectRatio, setSelectedAspectRatio] = useState("");
  const [directionRationale, setDirectionRationale] = useState("");
  const [savingDirection, setSavingDirection] = useState(false);
  const [overrideDecision, setOverrideDecision] = useState<
    "approved_by_human" | "override_warnings" | "revision_directed_by_human"
  >("override_warnings");
  const [overrideRationale, setOverrideRationale] = useState("");
  const [submittingOverride, setSubmittingOverride] = useState(false);

  // Phase 26.1: Internal Admin KeedoHub Art Direction Console (Artist Jobs Only)
  const [artConsole, setArtConsole] = useState<any | null>(null);
  const [loadingArtConsole, setLoadingArtConsole] = useState(false);
  const [artRecipeId, setArtRecipeId] = useState("editorial-monochrome");
  const [artPrompt, setArtPrompt] = useState("");
  const [artCustomNotes, setArtCustomNotes] = useState("");
  const [artIncludeTypography, setArtIncludeTypography] = useState(false);
  const [artTargetDeliverableId, setArtTargetDeliverableId] = useState("");
  const [generatingArt, setGeneratingArt] = useState(false);
  const [artConsoleError, setArtConsoleError] = useState<string | null>(null);
  const [publishingVersionId, setPublishingVersionId] = useState<string | null>(null);
  const [publishClientNote, setPublishClientNote] = useState("");

  const fetchOrchestrationRuns = async () => {
    try {
      setLoadingOrchestration(true);
      const res = await api.production.orchestration.list();
      setOrchestrationRuns(res.runs || []);
      setOrchestrationSummary(res.summary || null);
    } catch {
      setOrchestrationRuns([]);
    } finally {
      setLoadingOrchestration(false);
    }
  };

  const fetchJobIntelligence = async (jobId: string) => {
    try {
      setLoadingIntel(true);
      const res = await api.production.jobs.getIntelligence(jobId);
      const intel = res.intelligence;
      setIntelligence(intel);
      const famId =
        intel.savedCreativeDirection?.compositionFamilyId ||
        intel.composition.recommended.family.id;
      const ratio =
        intel.savedCreativeDirection?.aspectRatio ||
        intel.composition.appliedAspectRatio;
      setSelectedFamilyId(famId);
      setSelectedAspectRatio(ratio);
      setDirectionRationale(
        intel.savedCreativeDirection?.rationale ||
          intel.composition.recommended.rationale.join(" ")
      );
    } catch (_err) {
      setIntelligence(null);
    } finally {
      setLoadingIntel(false);
    }
  };

  const fetchArtConsole = async (jobId: string, recipeId?: string) => {
    try {
      setLoadingArtConsole(true);
      setArtConsoleError(null);
      const res = await api.production.jobs.getArtConsole(jobId, recipeId);
      const c = res.console;
      setArtConsole(c);
      if (c?.selectedRecipeId) setArtRecipeId(c.selectedRecipeId);
      if (c?.promptDraft) setArtPrompt(c.promptDraft);
      if (Array.isArray(c?.deliverables) && c.deliverables.length > 0) {
        setArtTargetDeliverableId((prev) =>
          prev && c.deliverables.some((d: any) => d.id === prev) ? prev : c.deliverables[0].id
        );
      }
    } catch (err: unknown) {
      setArtConsole(null);
      setArtConsoleError(err instanceof Error ? err.message : "Failed to load Art Direction Console");
    } finally {
      setLoadingArtConsole(false);
    }
  };

  const fetchJobs = async (overrideQueue?: string, overrideProducer?: string) => {
    try {
      setLoading(true);
      setLoadError(null);
      const activeQueue = overrideQueue !== undefined ? overrideQueue : queueFilter;
      const activeProducer = overrideProducer !== undefined ? overrideProducer : producerFilter;
      const [jobsRes, queuesRes] = await Promise.all([
        api.production.jobs.list({
          queue: activeQueue !== "all" ? activeQueue : undefined,
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          studio: studioFilter !== "ALL" ? studioFilter : undefined,
          producer: activeProducer || undefined,
          search: searchQuery.trim() || undefined,
        }),
        api.production.queues(),
      ]);
      const loaded: ProductionJob[] = jobsRes.jobs || [];
      setJobs(loaded);
      setWorkload(queuesRes);
      if (loaded.length > 0) {
        if (initialJobId && loaded.some((j) => j.id === initialJobId)) {
          setSelectedJobId(initialJobId);
          if (onClearJob) onClearJob();
        } else if (!selectedJobId || !loaded.some((j) => j.id === selectedJobId)) {
          setSelectedJobId(loaded[0].id);
        }
      } else {
        setSelectedJobId(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load production jobs";
      setLoadError(msg);
      console.error("Failed to load production jobs:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialJobId) {
      setCenterMode("jobs");
    }
  }, [initialJobId]);

  useEffect(() => {
    if (!initialMode) return;
    setCenterMode(initialMode);
    if (initialMode === "deliveries") {
      setQueueFilter((prev) =>
        prev === "delivery_ready" || prev === "delivered" ? prev : "delivery_ready"
      );
    } else if (initialMode === "jobs" && !initialQueueFilter) {
      setQueueFilter((prev) => (prev === "delivery_ready" || prev === "delivered" ? "all" : prev));
    }
  }, [initialMode, initialQueueFilter]);

  useEffect(() => {
    if (initialQueueFilter) {
      setQueueFilter(initialQueueFilter);
    }
  }, [initialQueueFilter]);

  useEffect(() => {
    void fetchJobs();
  }, [queueFilter, statusFilter, studioFilter, producerFilter]);

  useEffect(() => {
    if (showAdvancedOps) {
      void fetchOrchestrationRuns();
    }
  }, [showAdvancedOps]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0] || null;

  useEffect(() => {
    if (selectedJob) {
      setAssignedStudio(normalizeStudioId(selectedJob.assignedStudio));
      setAssignedProducer(selectedJob.assignedProducer || "");
      setAssignedAdminId(selectedJob.assignedAdminId || "");
      setCollaborators(selectedJob.collaborators || []);
      setAssignmentReason("");
      setPriority(normalizePriorityValue(selectedJob.priority));
      setDueDate(selectedJob.dueDate || "");
      setInternalNotes(selectedJob.internalNotes || "");
      setClientVisibleNotes(selectedJob.clientVisibleNotes || "");
      setQcDeliverableId(selectedJob.deliverables?.[0]?.id || "");
      setQcChecks(DEFAULT_QC_CHECKS.map((c) => ({ ...c })));
      setQcNotes("");
      setQcBlockingIssues("");
      setShowClarifyBox(false);
      setClarifyPrompt("");
      setClarifyMissingFields("");
      setShowBlockBox(false);
      setBlockReasonInput("");
      setOverrideRationale("");
      void fetchJobIntelligence(selectedJob.id);
      if (selectedJob.identity === "artist") {
        void fetchArtConsole(selectedJob.id);
      } else {
        setArtConsole(null);
        setArtConsoleError(null);
      }
    } else {
      setIntelligence(null);
      setArtConsole(null);
    }
  }, [selectedJob?.id, selectedJob?.version]);

  const handleConcurrencyOrError = async (err: unknown, fallback: string) => {
    const msg = err instanceof Error ? err.message : fallback;
    onNotify(msg, "error");
    if (msg.toLowerCase().includes("conflict") || msg.toLowerCase().includes("modified")) {
      await fetchJobs();
    }
  };

  const handleSaveArtDirection = async () => {
    if (!selectedJob || !selectedFamilyId) return;
    try {
      setSavingDirection(true);
      const res = await api.production.jobs.saveArtDirection(selectedJob.id, {
        compositionFamilyId: selectedFamilyId,
        aspectRatio: selectedAspectRatio || undefined,
        rationale: directionRationale.trim() || undefined,
      });
      setIntelligence(res.intelligence);
      onNotify("Art direction saved to production job.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to save art direction");
    } finally {
      setSavingDirection(false);
    }
  };

  const handleSubmitOverride = async () => {
    if (!selectedJob || overrideRationale.trim().length < 5) {
      onNotify("Please provide a brief human art-direction rationale (min 5 characters).", "error");
      return;
    }
    try {
      setSubmittingOverride(true);
      const res = await api.production.jobs.overrideRubric(selectedJob.id, {
        decision: overrideDecision,
        rationale: overrideRationale.trim(),
      });
      setIntelligence(res.intelligence);
      setOverrideRationale("");
      onNotify("Human Art Director decision recorded.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to record human decision");
    } finally {
      setSubmittingOverride(false);
    }
  };

  const handleSelectArtRecipe = async (nextRecipeId: string) => {
    setArtRecipeId(nextRecipeId);
    if (!selectedJob || selectedJob.identity !== "artist") return;
    await fetchArtConsole(selectedJob.id, nextRecipeId);
  };

  const handleGenerateArtDraft = async () => {
    if (!selectedJob || selectedJob.identity !== "artist") return;
    try {
      setGeneratingArt(true);
      setArtConsoleError(null);
      const res = await api.production.jobs.generateArtDraft(selectedJob.id, {
        recipeId: artRecipeId,
        customPrompt: artPrompt.trim() || undefined,
        customDirectionNotes: artCustomNotes.trim() || undefined,
        includeTypography: artIncludeTypography,
        deliverableId: artTargetDeliverableId || undefined,
      });
      if (res.console) setArtConsole(res.console);
      onNotify("Internal AI cover concept generated for Admin QC review.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unable to generate artwork proof.";
      setArtConsoleError(msg);
      onNotify(msg, "error");
    } finally {
      setGeneratingArt(false);
    }
  };

  const handlePublishArtProof = async (deliverableId: string, versionId: string) => {
    if (!selectedJob || selectedJob.identity !== "artist") return;
    try {
      setPublishingVersionId(versionId);
      setArtConsoleError(null);
      await api.production.jobs.publishArtProof(selectedJob.id, {
        deliverableId,
        versionId,
        clientNote: publishClientNote.trim() || undefined,
      });
      setPublishClientNote("");
      onNotify("Approved concept proof published to Client Review.", "success");
      await fetchArtConsole(selectedJob.id, artRecipeId);
      await fetchJobs();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to publish proof to client review.";
      setArtConsoleError(msg);
      onNotify(msg, "error");
    } finally {
      setPublishingVersionId(null);
    }
  };

  const handleTransition = async (newStatus: ProductionJobStatus) => {
    if (!selectedJob) return;
    if (newStatus === "BLOCKED") {
      setShowBlockBox(true);
      return;
    }
    try {
      await api.production.jobs.transition(selectedJob.id, newStatus, {
        expectedVersion: selectedJob.version,
      });
      onNotify(`Job status moved to ${newStatus.replace(/_/g, " ")}.`, "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Error updating status");
    }
  };

  const handleAssignJob = async () => {
    if (!selectedJob) return;
    try {
      setSavingAssign(true);
      await api.production.jobs.assign(selectedJob.id, {
        assignedStudio,
        assignedProducer: assignedProducer.trim() || undefined,
        assignedAdminId: assignedAdminId || undefined,
        collaborators,
        reason: assignmentReason.trim() || undefined,
        expectedVersion: selectedJob.version,
      });
      onNotify("Studio assignment & collaborators updated.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to update assignment");
    } finally {
      setSavingAssign(false);
    }
  };

  const handleSaveJobMetadata = async () => {
    if (!selectedJob) return;
    try {
      setSavingJob(true);
      await api.production.jobs.update(selectedJob.id, {
        assignedStudio,
        assignedProducer: assignedProducer.trim() || undefined,
        assignedAdminId: assignedAdminId || undefined,
        collaborators,
        priority,
        dueDate: dueDate || "Flexible",
        internalNotes,
        clientVisibleNotes,
        expectedVersion: selectedJob.version,
      });
      onNotify("Production job settings & notes saved.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to save job settings");
    } finally {
      setSavingJob(false);
    }
  };

  const handleRequestClarification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || clarifyPrompt.trim().length < 3) {
      onNotify("Please enter a clear clarification question for the client.", "error");
      return;
    }
    try {
      setSubmittingClarify(true);
      const missingFields = clarifyMissingFields
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await api.production.jobs.requestClarification(selectedJob.id, {
        prompt: clarifyPrompt.trim(),
        missingFields,
        expectedVersion: selectedJob.version,
      });
      setClarifyPrompt("");
      setClarifyMissingFields("");
      setShowClarifyBox(false);
      onNotify("Clarification request sent to client. Original brief preserved.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to request clarification");
    } finally {
      setSubmittingClarify(false);
    }
  };

  const handleBlockJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || blockReasonInput.trim().length < 3) {
      onNotify("Please specify a clear blocker reason.", "error");
      return;
    }
    try {
      setSubmittingBlock(true);
      await api.production.jobs.block(selectedJob.id, {
        reason: blockReasonInput.trim(),
        expectedVersion: selectedJob.version,
      });
      setShowBlockBox(false);
      setBlockReasonInput("");
      onNotify("Production job marked blocked / on hold.", "info");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to block job");
    } finally {
      setSubmittingBlock(false);
    }
  };

  const handleUnblockJob = async (targetStatus: ProductionJobStatus) => {
    if (!selectedJob) return;
    try {
      setSubmittingBlock(true);
      await api.production.jobs.unblock(selectedJob.id, {
        targetStatus,
        note: `Blocker cleared by ${user?.fullName || "Studio Lead"}`,
        expectedVersion: selectedJob.version,
      });
      onNotify(`Blocker cleared — job resumed at ${targetStatus}.`, "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to unblock job");
    } finally {
      setSubmittingBlock(false);
    }
  };

  const handleSubmitInternalQc = async (
    verdict: "passed" | "changes_needed",
    advanceToClientReview = false
  ) => {
    if (!selectedJob) return;
    try {
      setSubmittingQc(true);
      const blockingList = qcBlockingIssues
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const del = selectedJob.deliverables.find((d) => d.id === qcDeliverableId);
      await api.production.jobs.internalQc(selectedJob.id, {
        deliverableId: qcDeliverableId || undefined,
        versionNumber: del?.currentVersionNumber || undefined,
        verdict,
        technicalChecks: qcChecks,
        creativeNotes: qcNotes.trim() || undefined,
        blockingIssues: blockingList,
        advanceToClientReview,
      });
      setQcNotes("");
      setQcBlockingIssues("");
      onNotify(
        verdict === "passed" && advanceToClientReview
          ? "Internal QC passed and published to Client Review."
          : verdict === "passed"
          ? "Internal QC passed."
          : "Internal QC flagged changes — returned to active production.",
        "success"
      );
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to record internal QC review");
    } finally {
      setSubmittingQc(false);
    }
  };

  const handleAddVersion = async (deliverableId: string) => {
    if (!selectedJob) return;
    if (!newVerPreviewUrl.trim() && !newVerFileUrl.trim()) {
      onNotify("Please provide a preview or file URL.", "error");
      return;
    }

    try {
      setSubmittingVersion(true);
      const res = await api.production.jobs.uploadVersion(selectedJob.id, deliverableId, {
        title: newVerTitle.trim() || undefined,
        previewUrl: newVerPreviewUrl.trim() || newVerFileUrl.trim(),
        fileUrl: newVerFileUrl.trim() || newVerPreviewUrl.trim(),
        fileType: newVerFileType || undefined,
        fileSize: newVerFileSize.trim() || undefined,
        notes: newVerNotes.trim() || undefined,
        status: newVerStatus,
        artifactOrigin: newVerArtifactOrigin,
        executionRunId: selectedJob.executionRunId,
      });

      const invNote =
        res.invalidatedApprovalsCount && res.invalidatedApprovalsCount > 0
          ? ` (${res.invalidatedApprovalsCount} prior approval marked superseded)`
          : "";
      onNotify(
        newVerStatus === "client_review"
          ? `Version uploaded and published for Client Review${invNote}.`
          : `Internal proof attached${invNote}.`,
        "success"
      );

      setActiveUploadDelId(null);
      setNewVerTitle("");
      setNewVerPreviewUrl("");
      setNewVerFileUrl("");
      setNewVerFileSize("");
      setNewVerNotes("");
      setNewVerArtifactOrigin("human_refined_draft");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Error attaching version");
    } finally {
      setSubmittingVersion(false);
    }
  };

  const handleAdminApprove = async (deliverableId?: string) => {
    if (!selectedJob) return;
    try {
      setSubmittingAdminApprove(true);
      await api.production.jobs.adminApprove(selectedJob.id, {
        deliverableId,
        note: "Studio Admin provenance approval confirmed.",
      });
      onNotify("Admin Approval provenance checkpoint recorded.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to record Admin Approval");
    } finally {
      setSubmittingAdminApprove(false);
    }
  };

  const handleRetryOrchestrationRun = async (runId: string) => {
    try {
      setOrchestrationActionId(runId);
      await api.production.orchestration.retry(runId);
      onNotify("Creative Brain orchestration run retried.", "success");
      await fetchOrchestrationRuns();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to retry run", "error");
    } finally {
      setOrchestrationActionId(null);
    }
  };

  const handleCancelOrchestrationRun = async (runId: string) => {
    try {
      setOrchestrationActionId(runId);
      await api.production.orchestration.cancel(runId, "Cancelled by Studio Admin");
      onNotify("Execution run cancelled.", "info");
      await fetchOrchestrationRuns();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : "Failed to cancel run", "error");
    } finally {
      setOrchestrationActionId(null);
    }
  };

  const handleCreateDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || !newDelTitle.trim()) return;

    try {
      setCreatingDeliverable(true);
      await api.production.jobs.createDeliverable(selectedJob.id, {
        title: newDelTitle.trim(),
        category: newDelCategory,
        format: newDelFormat,
        specs: newDelSpecs,
      });
      onNotify(`Deliverable package '${newDelTitle}' added to job.`, "success");
      setShowAddDeliverable(false);
      setNewDelTitle("");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to add deliverable");
    } finally {
      setCreatingDeliverable(false);
    }
  };

  const handleResolveRevision = async (revisionId: string) => {
    if (!selectedJob) return;
    try {
      await api.production.jobs.resolveRevision(selectedJob.id, revisionId);
      onNotify("Revision marked as resolved.", "success");
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Failed to resolve revision");
    }
  };

  const handleFinalDelivery = async (retryKey?: string) => {
    if (!selectedJob) return;
    try {
      const data = await api.production.jobs.deliver(selectedJob.id, {
        note: "Production completed by Studio Lead. Deliverables dispatched to Project & Library.",
        idempotencyKey: retryKey || `deliv_${selectedJob.id}_v${selectedJob.version || 1}`,
      });
      onNotify(
        `Final delivery completed! ${data.createdAssets?.length || 0} master assets dispatched to customer project & library.`,
        "success"
      );
      await fetchJobs();
    } catch (err: unknown) {
      await handleConcurrencyOrError(err, "Error delivering job");
    }
  };

  // Apply client-side search filter immediately on already fetched list
  const filteredJobs = jobs.filter((j) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        j.serviceName.toLowerCase().includes(q) ||
        (j.customerName || "").toLowerCase().includes(q) ||
        (j.projectTitle || "").toLowerCase().includes(q) ||
        (j.assignedProducer || "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const qcQueues = workload?.queues;

  return (
    <div className="w-full space-y-4">
      {!hideModeSwitcher && (
        <>
          {/* Compact Standalone Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 border border-red-500/30">
                <Factory className="h-5 w-5 text-red-400" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg md:text-xl font-bold text-white tracking-tight">
                    Production Workspace
                  </h1>
                  <span className="rounded-md bg-red-500/10 border border-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-400 uppercase tracking-wider flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Studio Operations
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Founder campaign approvals, studio work queue, internal QC gates, and final asset delivery.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void fetchJobs();
                if (showAdvancedOps) void fetchOrchestrationRuns();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer self-start md:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>

          {/* Standalone Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-3">
            <button
              type="button"
              onClick={() => setCenterMode("campaigns")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                centerMode === "campaigns"
                  ? "bg-red-600 text-white"
                  : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Campaigns</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCenterMode("jobs");
                if (queueFilter === "delivery_ready" || queueFilter === "delivered") setQueueFilter("all");
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                centerMode === "jobs"
                  ? "bg-red-600 text-white"
                  : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Work Queue ({qcQueues?.all ?? jobs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCenterMode("deliveries");
                setQueueFilter("delivery_ready");
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                centerMode === "deliveries"
                  ? "bg-red-600 text-white"
                  : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Deliveries ({(qcQueues?.delivery_ready ?? 0) + (qcQueues?.delivered ?? 0)})</span>
            </button>
          </div>
        </>
      )}

      {centerMode === "campaigns" ? (
        <CampaignPackageApprovalPanel onNotify={onNotify} />
      ) : (
        <>
      {/* Saved Views / Queue Filters inside Work Queue or Deliveries */}
      {centerMode === "deliveries" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "delivery_ready", label: "Ready to Deliver" },
              { key: "delivered", label: "Delivered History" },
            ].map((item) => {
              const count = qcQueues ? qcQueues[item.key as keyof typeof qcQueues] : 0;
              const active = queueFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setQueueFilter(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "border-red-500 bg-red-600 text-white"
                      : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-85">{count}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => void fetchJobs()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mr-1">
                Saved Views
              </span>
              {QUEUE_TABS.map((qt) => {
                const count = qcQueues ? qcQueues[qt.key] : 0;
                const active = queueFilter === qt.key;
                return (
                  <button
                    key={qt.key}
                    type="button"
                    onClick={() => setQueueFilter(qt.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? "border-red-500 bg-red-600 text-white"
                        : "border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-white"
                    }`}
                  >
                    <span>{qt.label}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        active ? "text-white/90" : "text-zinc-500"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                void fetchJobs();
                if (showAdvancedOps) void fetchOrchestrationRuns();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
          {producerFilter && (
            <div className="flex items-center justify-between text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
              <span>Filtering by producer: {producerFilter}</span>
              <button
                type="button"
                onClick={() => setProducerFilter("")}
                className="font-bold underline cursor-pointer"
              >
                Clear Filter
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search service, client, project, producer..."
            className="w-full rounded-xl bg-zinc-900 border border-zinc-800 pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--accent-color)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-300 focus:outline-none focus:border-red-500"
          >
            <option value="ALL">All Statuses</option>
            {PRODUCTION_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={studioFilter}
            onChange={(e) => setStudioFilter(e.target.value)}
            className="rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-300 focus:outline-none focus:border-red-500"
          >
            <option value="ALL">All Studios</option>
            {CANONICAL_STUDIOS.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Error State Banner */}
      {loadError && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchJobs()}
            className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Two-Column Layout */}
      <div className="grid gap-6 md:grid-cols-12 items-start">
        {/* Left Column: Job Queue List */}
        <div className="md:col-span-5 xl:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Active Queue (<span className="tabular-nums">{filteredJobs.length}</span>)
            </h3>
          </div>

          <div className="space-y-2.5 max-h-[calc(100vh-300px)] min-h-[380px] overflow-y-auto pr-1 scrollbar-thin">
            {filteredJobs.map((job) => {
              const isSelected = job.id === selectedJob?.id;
              const statusCfg =
                PRODUCTION_STATUSES.find((s) => s.id === job.status) || PRODUCTION_STATUSES[0];
              const overdue = isJobOverdue(job);
              const failedDelivery = job.deliveryState?.status === "failed";

              return (
                <div
                  key={job.id}
                  onClick={() => setSelectedJobId(job.id)}
                  className={`rounded-2xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? "border-[var(--accent-color)] bg-zinc-900"
                      : "border-zinc-800 bg-zinc-950 hover:border-zinc-700 hover:bg-zinc-900/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                        {job.identity} · {job.customerName || "Customer"}
                      </span>
                      <h4 className="text-sm font-bold text-white mt-0.5 truncate">{job.serviceName}</h4>
                    </div>

                    <span
                      className={`rounded-md px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider border shrink-0 ${statusCfg.color}`}
                    >
                      {statusCfg.label}
                    </span>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-400 font-mono">
                    <span className="truncate max-w-[160px]">
                      {job.assignedProducer ? job.assignedProducer : "Unassigned"}
                    </span>
                    <span className="tabular-nums">
                      {job.deliverables.length} Deliv · v{job.version || 1}
                    </span>
                  </div>

                  {(overdue || failedDelivery || job.status === "BLOCKED" || (job.revisions && job.revisions.length > 0)) && (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                      {job.status === "BLOCKED" && (
                        <span className="rounded bg-red-500/15 border border-red-500/30 px-1.5 py-0.5 text-red-300">
                          Blocked
                        </span>
                      )}
                      {failedDelivery && (
                        <span className="rounded bg-red-500/15 border border-red-500/30 px-1.5 py-0.5 text-red-300">
                          Delivery Retry Needed
                        </span>
                      )}
                      {overdue && (
                        <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-amber-300">
                          Overdue ({job.dueDate})
                        </span>
                      )}
                      {job.revisions && job.revisions.length > 0 && (
                        <span className="rounded bg-orange-500/10 border border-orange-500/20 px-1.5 py-0.5 text-orange-300 tabular-nums">
                          {job.revisions.length} Rev
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {loading && jobs.length === 0 && <ProductionQueueSkeleton />}

            {!loading && filteredJobs.length === 0 && (
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 p-8 text-center text-xs text-zinc-500">
                No production jobs matching this queue or filter.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Selected Job Action Station */}
        {selectedJob ? (
          <div className="md:col-span-7 xl:col-span-8 space-y-5">
            {/* Blocked Job Banner */}
            {selectedJob.status === "BLOCKED" && (
              <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <PauseCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-red-300 uppercase tracking-wider">
                      Job Blocked / On Hold
                    </p>
                    <p className="text-xs text-zinc-200 mt-0.5">
                      {selectedJob.blockedReason || "Production paused pending resolution."}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={submittingBlock}
                    onClick={() => void handleUnblockJob("IN_PRODUCTION")}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5" /> Resume In Production
                  </button>
                  <button
                    type="button"
                    disabled={submittingBlock}
                    onClick={() => void handleUnblockJob("TRIAGED")}
                    className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
                  >
                    Return to Triage
                  </button>
                </div>
              </div>
            )}

            {/* Failed Delivery Recovery Banner */}
            {selectedJob.deliveryState?.status === "failed" && (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                      Delivery Dispatch Failed · Attempt #{selectedJob.deliveryState.attemptCount}
                    </p>
                    <p className="text-xs text-zinc-200 mt-0.5">
                      {selectedJob.deliveryState.lastError || "Unable to publish final delivery assets."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleFinalDelivery(`retry_${selectedJob.id}_${Date.now()}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry Delivery
                </button>
              </div>
            )}

            {/* Header & Status Stepper */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-red-500 uppercase tracking-wider">
                      {selectedJob.identity} Production Job
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-xs font-mono text-zinc-400 tabular-nums">
                      {selectedJob.id} · v{selectedJob.version || 1}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white mt-1">{selectedJob.serviceName}</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Client: <span className="text-white font-semibold">{selectedJob.customerName}</span>{" "}
                    (Workspace: {selectedJob.workspaceId})
                  </p>
                </div>

                {/* Quick Lifecycle Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {selectedJob.status !== "DELIVERED" && selectedJob.status !== "CANCELLED" && selectedJob.status !== "BLOCKED" && (
                    <button
                      type="button"
                      onClick={() => setShowBlockBox((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      <PauseCircle className="w-3.5 h-3.5" /> Hold / Block
                    </button>
                  )}

                  {selectedJob.status !== "DELIVERED" && selectedJob.status !== "CANCELLED" && (
                    <button
                      type="button"
                      disabled={submittingAdminApprove}
                      onClick={() => void handleAdminApprove()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {submittingAdminApprove
                        ? "Recording..."
                        : selectedJob.adminApproval
                        ? "Re-Verify Admin Approval"
                        : "Admin Approve Proof"}
                    </button>
                  )}

                  {canAdvanceProduction(selectedJob.status, "CLIENT_REVIEW") &&
                    selectedJob.status !== "CLIENT_REVIEW" && (
                      <button
                        type="button"
                        onClick={() => void handleTransition("CLIENT_REVIEW")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Submit for Client Review
                      </button>
                    )}

                  {selectedJob.status !== "DELIVERED" && selectedJob.status !== "CANCELLED" && (
                    <button
                      type="button"
                      onClick={() => void handleFinalDelivery()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Finalize Delivery
                    </button>
                  )}
                </div>
              </div>

              {/* Creative Brain Execution Route & Provenance Banner */}
              {(selectedJob.orchestrationSummary || selectedJob.adminApproval) && (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-2.5 text-xs">
                  {selectedJob.orchestrationSummary && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              formatExecutionModeBadge(selectedJob.orchestrationSummary.executionMode).cls
                            }`}
                          >
                            {formatExecutionModeBadge(selectedJob.orchestrationSummary.executionMode).label}
                          </span>
                          <span className="font-mono text-[11px] text-zinc-300">
                            Composition: <strong className="text-white">{selectedJob.orchestrationSummary.recommendedCompositionName}</strong>
                          </span>
                        </div>
                        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300 tabular-nums">
                          Uniqueness: {selectedJob.orchestrationSummary.uniquenessScore}/100 ({selectedJob.orchestrationSummary.antiRepetitionRisk} risk)
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-300 leading-relaxed">
                        {selectedJob.orchestrationSummary.briefSummary}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {selectedJob.orchestrationSummary.routeRationale}
                      </p>
                    </>
                  )}
                  {selectedJob.adminApproval && (
                    <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-cyan-300">
                      <span className="font-semibold">
                        Admin Approval Provenance: Signed off by {selectedJob.adminApproval.approvedByName}
                      </span>
                      <span className="font-mono text-zinc-400">
                        {new Date(selectedJob.adminApproval.approvedAt).toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Inline Block Reason Box */}
              {showBlockBox && (
                <form
                  onSubmit={handleBlockJob}
                  className="rounded-2xl border border-red-500/30 bg-zinc-900/70 p-4 space-y-2.5"
                >
                  <label className="block text-xs font-bold text-red-300">
                    Reason for Blocking / Putting Job On Hold
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={blockReasonInput}
                      onChange={(e) => setBlockReasonInput(e.target.value)}
                      placeholder="e.g. Waiting on high-res master stems or verified product copy..."
                      className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                    <button
                      type="submit"
                      disabled={submittingBlock}
                      className="rounded-xl bg-red-600 hover:bg-red-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {submittingBlock ? "Blocking..." : "Confirm Block"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowBlockBox(false)}
                      className="rounded-xl border border-zinc-700 px-3 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Lifecycle Stage Transitions */}
              <div className="pt-4 border-t border-zinc-800/80">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                  Lifecycle Stage Transition
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRODUCTION_STATUSES.map((st) => {
                    const isCurrent = selectedJob.status === st.id;
                    const isAllowed = canAdvanceProduction(selectedJob.status, st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        disabled={!isAllowed && !isCurrent}
                        onClick={() => void handleTransition(st.id)}
                        className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          isCurrent
                            ? "bg-theme-accent text-[var(--accent-text)] cursor-default"
                            : isAllowed
                            ? "bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 cursor-pointer"
                            : "bg-zinc-950 border border-zinc-900 text-zinc-600 opacity-50 cursor-not-allowed"
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assignment, Collaborators & Metadata Form */}
              <div className="pt-4 border-t border-zinc-800/80 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      Assigned Studio
                    </label>
                    <select
                      value={assignedStudio}
                      onChange={(e) => setAssignedStudio(e.target.value)}
                      className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                    >
                      {CANONICAL_STUDIOS.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label} ({st.id})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      Primary Producer (Unassigned unless explicitly selected)
                    </label>
                    <div className="flex gap-2">
                      {workload?.staff && workload.staff.length > 0 && (
                        <select
                          value={assignedAdminId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setAssignedAdminId(id);
                            const match = workload.staff.find((s) => s.id === id);
                            if (match) setAssignedProducer(match.fullName);
                          }}
                          className="w-40 rounded-xl bg-zinc-900 border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-red-500"
                        >
                          <option value="">Pick Staff...</option>
                          {workload.staff.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.fullName}
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        type="text"
                        value={assignedProducer}
                        onChange={(e) => {
                          setAssignedProducer(e.target.value);
                          if (!e.target.value.trim()) setAssignedAdminId("");
                        }}
                        placeholder="Producer name (optional)"
                        className="flex-1 rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      Priority Tier
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(normalizePriorityValue(e.target.value))}
                      className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                    >
                      <option value="low">Low Priority</option>
                      <option value="medium">Medium / Standard</option>
                      <option value="high">High Priority</option>
                      <option value="urgent">Urgent / Critical (48h)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      Due Date Target
                    </label>
                    <input
                      type="date"
                      value={dueDate === "Flexible" ? "" : dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                {/* Collaborators + Assignment Save */}
                <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-zinc-300">
                      Studio Collaborators ({collaborators.length})
                    </span>
                    <button
                      type="button"
                      disabled={savingAssign}
                      onClick={() => void handleAssignJob()}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3 h-3" />
                      {savingAssign ? "Assigning..." : "Apply Assignment"}
                    </button>
                  </div>

                  {collaborators.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {collaborators.map((c, idx) => (
                        <span
                          key={`${c.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-200"
                        >
                          <span>
                            {c.name}
                            {c.role ? ` (${c.role})` : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCollaborators((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-zinc-500 hover:text-red-400 cursor-pointer"
                            title="Remove collaborator"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                    <input
                      type="text"
                      value={newCollabName}
                      onChange={(e) => setNewCollabName(e.target.value)}
                      placeholder="Add collaborator name"
                      className="rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={newCollabRole}
                      onChange={(e) => setNewCollabRole(e.target.value)}
                      placeholder="Role (e.g. Colorist, Motion Lead)"
                      className="rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={assignmentReason}
                      onChange={(e) => setAssignmentReason(e.target.value)}
                      placeholder="Assignment note (optional)"
                      className="rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newCollabName.trim()) return;
                        setCollaborators((prev) => [
                          ...prev,
                          { name: newCollabName.trim(), role: newCollabRole.trim() || undefined },
                        ]);
                        setNewCollabName("");
                        setNewCollabRole("");
                      }}
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Notes Fields */}
              <div className="pt-4 border-t border-zinc-800/80 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-purple-400 mb-1 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Internal Production Notes (Never Exposed to Client)
                  </label>
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Private production details, stems location, internal review comments..."
                    className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-cyan-400 mb-1 flex items-center gap-1">
                    <Eye className="w-3 h-3" /> Client-Visible Notes (Visible in Client Requests &amp; Review Room)
                  </label>
                  <textarea
                    rows={2}
                    value={clientVisibleNotes}
                    onChange={(e) => setClientVisibleNotes(e.target.value)}
                    placeholder="Instructions or remarks the client will see..."
                    className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleSaveJobMetadata()}
                    disabled={savingJob}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingJob ? "Saving..." : "Save Job Settings & Notes"}
                  </button>
                </div>
              </div>
            </div>

            {/* Brief Readiness, Original Brief Preservation & Clarifications */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-red-500" />
                    Brief Readiness &amp; Client Clarifications
                  </h3>
                  <p className="text-xs text-zinc-400">
                    The original client brief stays immutable; studio questions &amp; client answers are tracked separately.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedJob.briefReadiness && (
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        selectedJob.briefReadiness.status === "complete"
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {selectedJob.briefReadiness.status.replace(/_/g, " ")}
                    </span>
                  )}
                  {selectedJob.status !== "DELIVERED" && selectedJob.status !== "CANCELLED" && (
                    <button
                      type="button"
                      onClick={() => setShowClarifyBox((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> Request Clarification
                    </button>
                  )}
                </div>
              </div>

              {/* Immutable Original Brief */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Original Submitted Brief (Immutable)
                </span>
                <p className="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
                  {selectedJob.originalBriefDetails || "No brief details recorded on intake."}
                </p>
                {selectedJob.briefReadiness && selectedJob.briefReadiness.missingFields.length > 0 && (
                  <p className="text-[11px] text-amber-300 pt-1">
                    Missing inputs: {selectedJob.briefReadiness.missingFields.join(", ")}
                  </p>
                )}
              </div>

              {/* Request Clarification Inline Form */}
              {showClarifyBox && (
                <form
                  onSubmit={handleRequestClarification}
                  className="rounded-2xl border border-amber-500/30 bg-zinc-900/60 p-4 space-y-3"
                >
                  <p className="text-xs font-bold text-amber-300">
                    Request Clarification from Client (Moves job to AWAITING_CLARIFICATION)
                  </p>
                  <textarea
                    rows={2}
                    required
                    value={clarifyPrompt}
                    onChange={(e) => setClarifyPrompt(e.target.value)}
                    placeholder="What specific dimensions, audio timestamps, typography preferences, or reference files do you need?"
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={clarifyMissingFields}
                    onChange={(e) => setClarifyMissingFields(e.target.value)}
                    placeholder="Missing fields comma-separated (optional, e.g. target_aspect_ratio, headline_copy)"
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowClarifyBox(false)}
                      className="rounded-xl px-3 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingClarify}
                      className="rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {submittingClarify ? "Sending..." : "Send Clarification Request"}
                    </button>
                  </div>
                </form>
              )}

              {/* Existing Clarifications List */}
              {selectedJob.clarifications && selectedJob.clarifications.length > 0 && (
                <div className="space-y-2">
                  {selectedJob.clarifications.map((cl) => (
                    <div
                      key={cl.id}
                      className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-300">Studio Question: {cl.prompt}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                            cl.status === "open"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          {cl.status}
                        </span>
                      </div>
                      {cl.response ? (
                        <p className="text-zinc-200 bg-zinc-950 rounded-lg border border-zinc-800 px-2.5 py-2">
                          <span className="font-semibold text-emerald-400">
                            Client ({cl.respondedByName}):
                          </span>{" "}
                          {cl.response}
                        </p>
                      ) : (
                        <p className="text-[11px] text-zinc-500 italic">Awaiting client response...</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Phase 5: Art Direction, Memory Context, Anti-Repetition & Quality Rubric */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Compass className="w-4 h-4 text-red-500" />
                    Art Direction &amp; Quality Intelligence
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Contextual memory citations, composition family selection, anti-repetition guardrails, and advisory rubric.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchJobIntelligence(selectedJob.id)}
                  disabled={loadingIntel}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:text-white cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingIntel ? "animate-spin" : ""}`} />
                  Refresh Analysis
                </button>
              </div>

              {loadingIntel && !intelligence ? (
                <p className="text-xs text-zinc-400 py-4">Evaluating workspace memory, composition rules, and rubric...</p>
              ) : intelligence ? (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">Composition Family Selection</p>
                        <p className="text-[11px] text-zinc-400">
                          Target format: <span className="font-mono text-zinc-200">{intelligence.inferredFormat.formatKey}</span> · Recommended:{" "}
                          <span className="text-red-400 font-semibold">{intelligence.composition.recommended.family.name}</span>
                        </p>
                      </div>
                      {intelligence.savedCreativeDirection?.compositionFamilyName && (
                        <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                          Locked: {intelligence.savedCreativeDirection.compositionFamilyName} ({intelligence.savedCreativeDirection.aspectRatio})
                        </span>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-bold text-zinc-400 mb-1">Composition Family</label>
                        <select
                          value={selectedFamilyId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setSelectedFamilyId(nextId);
                            const fam = intelligence.catalog.find((f) => f.id === nextId);
                            if (fam) {
                              if (!fam.aspectRatios.includes(selectedAspectRatio as any)) {
                                setSelectedAspectRatio(fam.aspectRatios[0]);
                              }
                              setDirectionRationale(fam.summary);
                            }
                          }}
                          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                        >
                          {intelligence.catalog.map((fam) => (
                            <option key={fam.id} value={fam.id}>
                              {fam.name} ({fam.id === intelligence.composition.recommended.family.id ? "Recommended" : fam.identities.join("/")})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-zinc-400 mb-1">Aspect Ratio / Spec</label>
                        <select
                          value={selectedAspectRatio}
                          onChange={(e) => setSelectedAspectRatio(e.target.value)}
                          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                        >
                          {(
                            intelligence.catalog.find((f) => f.id === selectedFamilyId)?.aspectRatios || [
                              intelligence.inferredFormat.aspectRatio,
                            ]
                          ).map((ratio) => (
                            <option key={ratio} value={ratio}>
                              {ratio}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 mb-1">Art Direction Rationale</label>
                      <input
                        type="text"
                        value={directionRationale}
                        onChange={(e) => setDirectionRationale(e.target.value)}
                        placeholder="Why this composition fits this brief and avoids repetition..."
                        className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-zinc-500">Alternatives:</span>
                        {intelligence.composition.alternatives.slice(0, 3).map((alt) => (
                          <button
                            key={alt.family.id}
                            type="button"
                            onClick={() => {
                              setSelectedFamilyId(alt.family.id);
                              setSelectedAspectRatio(alt.family.aspectRatios[0]);
                              setDirectionRationale(alt.rationale.join(" "));
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                          >
                            {alt.family.name}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveArtDirection()}
                        disabled={savingDirection}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent hover:opacity-90 text-[var(--accent-text)] px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {savingDirection ? "Saving..." : "Save Art Direction"}
                      </button>
                    </div>
                  </div>

                  {/* Anti-Repetition & Memory Context Grid */}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-white">Anti-Repetition Check</p>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            intelligence.antiRepetition.repetitionRisk === "high" ||
                            intelligence.antiRepetition.repetitionRisk === "moderate"
                              ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              : "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                          }`}
                        >
                          Risk: {intelligence.antiRepetition.repetitionRisk}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-300 leading-relaxed">
                        {intelligence.antiRepetition.explanations[0] || "Evaluated historical deliverables and active memory patterns."}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-white">Contextual Memory Citations</p>
                        <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                          {intelligence.memoryRetrieval.confirmedItems.length} confirmed ·{" "}
                          {intelligence.memoryRetrieval.inferredItems.length} inferred
                        </span>
                      </div>
                      {intelligence.memoryRetrieval.emptyHistory ? (
                        <p className="text-[11px] text-zinc-400">No prior creative history recorded yet.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                          {[...intelligence.memoryRetrieval.confirmedItems, ...intelligence.memoryRetrieval.inferredItems]
                            .slice(0, 4)
                            .map((item) => (
                              <div key={item.id} className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px]">
                                <span className="font-bold text-zinc-200">{item.title}</span>
                                <p className="text-zinc-400 mt-0.5 line-clamp-1">{item.snippet}</p>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quality Rubric & Human Authority */}
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">Creative Quality Rubric (Advisory)</p>
                        <p className="text-[11px] text-zinc-400">
                          Human Art Directors retain final authority over advisory rubric signals.
                        </p>
                      </div>
                      <span className="rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase bg-zinc-900 border border-zinc-700 text-zinc-200">
                        {intelligence.rubric.effectiveStatus}
                      </span>
                    </div>

                    {intelligence.rubric.humanOverride && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-[11px] text-emerald-200">
                        <span className="font-bold">Human Art Director Decision:</span>{" "}
                        {intelligence.rubric.humanOverride.decision.replace(/_/g, " ")} by{" "}
                        <strong>{intelligence.rubric.humanOverride.decidedByName}</strong> —{" "}
                        {intelligence.rubric.humanOverride.rationale}
                      </div>
                    )}

                    <div className="pt-2 border-t border-zinc-800 grid gap-2 sm:grid-cols-[200px_1fr_auto] items-center">
                      <select
                        value={overrideDecision}
                        onChange={(e) => setOverrideDecision(e.target.value as any)}
                        className="rounded-xl bg-zinc-900 border border-zinc-800 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="override_warnings">Override Warnings</option>
                        <option value="approved_by_human">Approve Art Direction</option>
                        <option value="revision_directed_by_human">Direct Revision</option>
                      </select>
                      <input
                        type="text"
                        value={overrideRationale}
                        onChange={(e) => setOverrideRationale(e.target.value)}
                        placeholder="Human Art Director rationale..."
                        className="rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSubmitOverride()}
                        disabled={submittingOverride || overrideRationale.trim().length < 5}
                        className="rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        {submittingOverride ? "Recording..." : "Record Decision"}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">Select a production job to inspect creative intelligence.</p>
              )}
            </div>

            {/* Phase 26.1: KeedoHub Art Direction Console (Admin Internal Only — Artist Jobs) */}
            {selectedJob.identity === "artist" && (
              <div className="rounded-3xl border border-red-900/40 bg-zinc-950 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-red-400" />
                      KeedoHub Art Direction Console
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Internal visual direction workbench. Structured release &amp; DNA context stays inside Admin HQ — never expose raw prompts or unapproved AI drafts to the artist.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md border px-2.5 py-1 text-[10px] font-bold uppercase ${
                        artConsole?.geminiConfigured
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      {artConsole?.geminiConfigured
                        ? `Model Ready · ${artConsole.activeImageModel || "gemini-3.1-flash-lite-image"}`
                        : "GEMINI_API_KEY Not Configured"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void fetchArtConsole(selectedJob.id, artRecipeId)}
                      disabled={loadingArtConsole}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingArtConsole ? "animate-spin" : ""}`} />
                      Sync Context
                    </button>
                  </div>
                </div>

                {loadingArtConsole && !artConsole ? (
                  <p className="text-xs text-zinc-400 py-3">Loading artist creative direction context...</p>
                ) : artConsole ? (
                  <div className="space-y-4">
                    {/* Structured Artist & Release Context Summary */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-xs">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">Artist / Project</span>
                        <span className="font-bold text-white">{artConsole.contextSummary?.artistName}</span>
                        {artConsole.contextSummary?.releaseTitle && (
                          <p className="text-[11px] text-zinc-300 mt-0.5">
                            {artConsole.contextSummary.releaseTitle} ({artConsole.contextSummary.releaseType || "Release"})
                          </p>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">Visual Mood</span>
                        <span className="text-zinc-200">{artConsole.contextSummary?.visualMood || "Editorial studio default"}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">Preferred Imagery &amp; Type</span>
                        <span className="text-zinc-200">
                          {artConsole.contextSummary?.preferredImagery || "Open art direction"} ·{" "}
                          {artConsole.contextSummary?.typographyCharacter || "Clean sans/serif"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">Track Context / Avoid</span>
                        <span className="text-zinc-200 tabular-nums">
                          {artConsole.contextSummary?.trackCount || 0} audio tracks
                        </span>
                        {Array.isArray(artConsole.contextSummary?.avoidList) &&
                          artConsole.contextSummary.avoidList.length > 0 && (
                            <p className="text-[11px] text-amber-300 mt-0.5 truncate">
                              Avoid: {artConsole.contextSummary.avoidList.join(", ")}
                            </p>
                          )}
                      </div>
                    </div>

                    {/* Visual Recipe & Prompt Composer */}
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Art Direction Recipe
                        </label>
                        <select
                          value={artRecipeId}
                          onChange={(e) => void handleSelectArtRecipe(e.target.value)}
                          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                        >
                          {(artConsole.recipes || []).map((r: any) => (
                            <option key={r.id} value={r.id}>
                              {r.name} — {r.familyLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Target Deliverable Slot
                        </label>
                        <select
                          value={artTargetDeliverableId}
                          onChange={(e) => setArtTargetDeliverableId(e.target.value)}
                          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                        >
                          {(artConsole.deliverables || []).map((d: any) => (
                            <option key={d.id} value={d.id}>
                              {d.title} ({d.versionsCount} vers)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          Internal Art Prompt (Human-Editable, Never Shown to Client)
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={artIncludeTypography}
                            onChange={(e) => setArtIncludeTypography(e.target.checked)}
                            className="rounded border-zinc-700 bg-zinc-900 text-red-600"
                          />
                          Include release title typography in concept
                        </label>
                      </div>
                      <textarea
                        rows={3}
                        value={artPrompt}
                        onChange={(e) => setArtPrompt(e.target.value)}
                        className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 leading-relaxed focus:outline-none focus:border-red-500"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-[1fr_auto] items-end">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Producer Direction Add-On Notes (Optional)
                        </label>
                        <input
                          type="text"
                          value={artCustomNotes}
                          onChange={(e) => setArtCustomNotes(e.target.value)}
                          placeholder="e.g. Emphasize warm crimson twilight reflection, silhouette centered low"
                          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleGenerateArtDraft()}
                        disabled={
                          generatingArt ||
                          !artConsole.geminiConfigured ||
                          isTerminalJobStatus(selectedJob.status)
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {generatingArt ? "Generating Proof..." : "Generate Cover Proof (Gemini)"}
                      </button>
                    </div>

                    {!artConsole.geminiConfigured && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[11px] text-amber-200">
                        Automated image generation is currently offline in this environment. You can still compose prompts here or upload studio artwork proofs in Deliverables below.
                      </div>
                    )}

                    {artConsoleError && (
                      <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-[11px] text-red-200">
                        {artConsoleError}
                      </div>
                    )}

                    {/* Internal Draft Proofs Ready for Human QC & Client Publishing */}
                    {Array.isArray(artConsole.internalDrafts) && artConsole.internalDrafts.length > 0 && (
                      <div className="space-y-3 pt-2 border-t border-zinc-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <ImageIcon className="w-3.5 h-3.5 text-red-400" />
                            Internal Studio Concept Drafts ({artConsole.internalDrafts.length})
                          </span>
                          <input
                            type="text"
                            value={publishClientNote}
                            onChange={(e) => setPublishClientNote(e.target.value)}
                            placeholder="Optional client note when publishing proof..."
                            className="w-full sm:w-72 rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-[11px] text-white"
                          />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {artConsole.internalDrafts.map((draft: any) => (
                            <div
                              key={draft.versionId}
                              className="rounded-2xl border border-zinc-800 bg-zinc-900/60 overflow-hidden flex flex-col"
                            >
                              <div className="aspect-square bg-[#23232A] relative overflow-hidden">
                                {draft.previewUrl ? (
                                  <img
                                    src={draft.previewUrl}
                                    alt={draft.fileName || "Internal artwork draft"}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                                    No preview
                                  </div>
                                )}
                                <span className="absolute top-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[9px] font-bold uppercase text-purple-300 border border-purple-500/40">
                                  Internal Only · v{draft.versionNumber}
                                </span>
                              </div>
                              <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                                <div className="space-y-1">
                                  <p className="text-xs font-bold text-white truncate">
                                    {draft.deliverableTitle}
                                  </p>
                                  {draft.generationModel && (
                                    <p className="text-[10px] font-mono text-zinc-400 truncate">
                                      {draft.generationModel} · {draft.recipeId || "studio"}
                                    </p>
                                  )}
                                  {draft.notes && (
                                    <p className="text-[11px] text-zinc-400 line-clamp-2">
                                      {draft.notes}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handlePublishArtProof(draft.deliverableId, draft.versionId)
                                  }
                                  disabled={
                                    publishingVersionId === draft.versionId ||
                                    isTerminalJobStatus(selectedJob.status)
                                  }
                                  className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                                >
                                  {publishingVersionId === draft.versionId
                                    ? "Publishing..."
                                    : "Publish Proof to Client Review"}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">
                    {artConsoleError || "Art direction console context unavailable."}
                  </p>
                )}
              </div>
            )}

            {/* Phase 6: Explicit Internal Studio QC Gate (Internal Only) */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-indigo-400" />
                    Internal Production QC Gate
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Internal studio sign-off verifying specs, file integrity, and brief accuracy before client review. Never visible to clients.
                  </p>
                </div>
                <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-300">
                  {selectedJob.qcReviews?.length || 0} Recorded Reviews
                </span>
              </div>

              {selectedJob.status !== "DELIVERED" && selectedJob.status !== "CANCELLED" && (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-3">
                  {selectedJob.deliverables.length > 0 && (
                    <div>
                      <label className="block text-[10px] font-bold text-zinc-400 mb-1">Target Deliverable</label>
                      <select
                        value={qcDeliverableId}
                        onChange={(e) => setQcDeliverableId(e.target.value)}
                        className="w-full sm:w-80 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-white"
                      >
                        {selectedJob.deliverables.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title} (v{d.currentVersionNumber || 0})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {qcChecks.map((chk, idx) => (
                      <label
                        key={chk.id}
                        className="flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={chk.passed}
                          onChange={(e) =>
                            setQcChecks((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, passed: e.target.checked } : item))
                            )
                          }
                          className="mt-0.5 accent-indigo-500"
                        />
                        <span>
                          <span className="font-semibold">{chk.label}</span>
                          <span className="block text-[10px] text-zinc-500 uppercase">{chk.type} check</span>
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={qcNotes}
                      onChange={(e) => setQcNotes(e.target.value)}
                      placeholder="Internal QC creative/technical notes..."
                      className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={qcBlockingIssues}
                      onChange={(e) => setQcBlockingIssues(e.target.value)}
                      placeholder="Blocking issues if returning for rework (comma-separated)"
                      className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-white"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={submittingQc}
                      onClick={() => void handleSubmitInternalQc("changes_needed", false)}
                      className="rounded-xl border border-orange-500/40 bg-orange-500/10 px-3.5 py-1.5 text-xs font-bold text-orange-300 hover:bg-orange-500/20 cursor-pointer disabled:opacity-50"
                    >
                      Flag Internal Rework
                    </button>
                    <button
                      type="button"
                      disabled={submittingQc}
                      onClick={() => void handleSubmitInternalQc("passed", false)}
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Record QC Passed
                    </button>
                    <button
                      type="button"
                      disabled={submittingQc}
                      onClick={() => void handleSubmitInternalQc("passed", true)}
                      className="rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      Pass QC &amp; Publish to Client Review
                    </button>
                  </div>
                </div>
              )}

              {selectedJob.qcReviews && selectedJob.qcReviews.length > 0 && (
                <div className="space-y-2">
                  {selectedJob.qcReviews.map((qc) => (
                    <div key={qc.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              qc.verdict === "passed"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-orange-500/15 text-orange-300"
                            }`}
                          >
                            {qc.verdict.replace(/_/g, " ")}
                          </span>
                          <span className="font-semibold text-white">{qc.reviewerName}</span>
                          {qc.versionNumber && (
                            <span className="text-[10px] font-mono text-zinc-400">v{qc.versionNumber}</span>
                          )}
                        </div>
                        {qc.creativeNotes && <p className="text-zinc-300 mt-1">{qc.creativeNotes}</p>}
                        {qc.blockingIssues && qc.blockingIssues.length > 0 && (
                          <p className="text-orange-300 mt-0.5">Issues: {qc.blockingIssues.join("; ")}</p>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {new Date(qc.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Deliverables & Versions Section */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-red-500" />
                    Deliverables &amp; Versions (<span className="tabular-nums">{selectedJob.deliverables.length}</span>)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Upload MIME/spec-validated proofs without overwriting prior versions. New proofs supersede older client approvals.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddDeliverable(!showAddDeliverable)}
                  className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Package
                </button>
              </div>

              {/* Stale Approval Notice if any approval was superseded */}
              {selectedJob.approvals?.some((a) => a.superseded) && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
                  Prior client approval on an older version was marked <strong>superseded</strong> by a newer proof or revision. Fresh client sign-off is required.
                </div>
              )}

              {/* Add Deliverable Form */}
              {showAddDeliverable && (
                <form
                  onSubmit={handleCreateDeliverable}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3"
                >
                  <h4 className="text-xs font-bold text-white">New Deliverable Package</h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={newDelTitle}
                      onChange={(e) => setNewDelTitle(e.target.value)}
                      placeholder="Title (e.g. Master Cover Artwork)"
                      className="rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                    <input
                      type="text"
                      value={newDelSpecs}
                      onChange={(e) => setNewDelSpecs(e.target.value)}
                      placeholder="Specs (e.g. 3000x3000px 300DPI)"
                      className="rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                    <input
                      type="text"
                      value={newDelCategory}
                      onChange={(e) => setNewDelCategory(e.target.value)}
                      placeholder="Category (artwork, video, document, brand)"
                      className="rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={newDelFormat}
                      onChange={(e) => setNewDelFormat(e.target.value)}
                      placeholder="Format (e.g. PNG / JPG, MP4, PDF)"
                      className="rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddDeliverable(false)}
                      className="rounded-xl px-3 py-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingDeliverable}
                      className="rounded-xl bg-theme-accent px-3 py-1 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
                    >
                      {creatingDeliverable ? "Adding..." : "Add Deliverable"}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-4">
                {selectedJob.deliverables.map((del) => (
                  <div
                    key={del.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{del.title}</span>
                          <span className="text-[10px] font-mono text-zinc-500">({del.format})</span>
                        </div>
                        <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                          Specs: {del.specs || "Standard release format"}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setActiveUploadDelId(activeUploadDelId === del.id ? null : del.id)
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-theme-accent hover:opacity-90 text-[var(--accent-text)] px-3 py-1 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        Upload v{(del.versions?.length || 0) + 1}
                      </button>
                    </div>

                    {activeUploadDelId === del.id && (
                      <div className="rounded-xl border border-red-500/30 bg-zinc-950 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-bold text-red-400">
                            Attach Version v{(del.versions?.length || 0) + 1} for '{del.title}'
                          </h5>
                          <span className="text-[10px] text-zinc-500 font-mono">
                            SVG/executable URLs blocked server-side
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-400 mb-0.5">
                              Version Title
                            </label>
                            <input
                              type="text"
                              value={newVerTitle}
                              onChange={(e) => setNewVerTitle(e.target.value)}
                              placeholder={`${del.title} v${(del.versions?.length || 0) + 1}`}
                              className="w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-400 mb-0.5">
                              MIME Type / Size Label
                            </label>
                            <div className="flex gap-2">
                              <select
                                value={newVerFileType}
                                onChange={(e) => setNewVerFileType(e.target.value)}
                                className="flex-1 rounded-xl bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 text-xs text-white"
                              >
                                <option value="image/png">image/png</option>
                                <option value="image/jpeg">image/jpeg</option>
                                <option value="image/webp">image/webp</option>
                                <option value="video/mp4">video/mp4</option>
                                <option value="application/pdf">application/pdf</option>
                                <option value="audio/wav">audio/wav</option>
                                <option value="application/zip">application/zip</option>
                              </select>
                              <input
                                type="text"
                                value={newVerFileSize}
                                onChange={(e) => setNewVerFileSize(e.target.value)}
                                placeholder="12 MB"
                                className="w-24 rounded-xl bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 text-xs text-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-400 mb-0.5">
                              Preview URL *
                            </label>
                            <input
                              type="text"
                              value={newVerPreviewUrl}
                              onChange={(e) => setNewVerPreviewUrl(e.target.value)}
                              placeholder="https://... or /uploads/..."
                              className="w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-400 mb-0.5">
                              Master File URL
                            </label>
                            <input
                              type="text"
                              value={newVerFileUrl}
                              onChange={(e) => setNewVerFileUrl(e.target.value)}
                              placeholder="Master asset URL (optional)"
                              className="w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-zinc-400 mb-0.5">
                            Version Notes
                          </label>
                          <input
                            type="text"
                            value={newVerNotes}
                            onChange={(e) => setNewVerNotes(e.target.value)}
                            placeholder="e.g. Master color grade, typographic alignment refined."
                            className="w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                          <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-zinc-300 font-bold">Origin:</label>
                              <select
                                value={newVerArtifactOrigin}
                                onChange={(e) => setNewVerArtifactOrigin(e.target.value as DeliverableArtifactOrigin)}
                                className="rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-1 text-xs text-white"
                              >
                                <option value="human_refined_draft">Human Refined Draft</option>
                                <option value="ai_generated_draft">AI Generated Draft</option>
                                <option value="deterministic_render">Studio Template Render</option>
                              </select>
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-zinc-300 font-bold">Publish to:</label>
                              <select
                                value={newVerStatus}
                                onChange={(e) => setNewVerStatus(e.target.value as any)}
                                className="rounded-lg bg-zinc-900 border border-zinc-700 px-2 py-1 text-xs text-white"
                              >
                                <option value="client_review">Client Review (Visible to Client)</option>
                                <option value="internal_review">Internal QC Review First</option>
                                <option value="internal">Internal Team Draft Only</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveUploadDelId(null)}
                              className="rounded-xl px-3 py-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleAddVersion(del.id)}
                              disabled={submittingVersion}
                              className="rounded-xl bg-theme-accent px-4 py-1 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 cursor-pointer disabled:opacity-50"
                            >
                              {submittingVersion ? "Uploading..." : "Save Version"}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {del.versions && del.versions.length > 0 ? (
                      <div className="space-y-2 pt-2 border-t border-zinc-800/60">
                        {del.versions.map((ver) => {
                          const provKey: DeliverableProvenanceStage =
                            ver.provenanceStage ||
                            (ver.artifactOrigin === "ai_generated_draft"
                              ? "ai_generated_draft"
                              : "human_refined_draft");
                          const prov = PROVENANCE_BADGES[provKey] || PROVENANCE_BADGES.human_refined_draft;
                          return (
                            <div
                              key={ver.id}
                              className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="rounded-lg bg-zinc-800 px-2 py-0.5 text-xs font-bold font-mono text-zinc-200 tabular-nums">
                                  v{ver.versionNumber}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-bold text-white truncate">{ver.title}</p>
                                  <p className="text-[10px] text-zinc-500 font-mono truncate">
                                    by {ver.uploadedBy} · {ver.fileType || "asset"} · {new Date(ver.uploadedAt).toLocaleDateString()}
                                    {ver.immutableSnapshotHash ? ` · Seal #${ver.immutableSnapshotHash.slice(0, 8)}` : ""}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <span className={`rounded-md border px-2 py-0.5 text-[9px] font-bold uppercase ${prov.cls}`}>
                                  {prov.label}
                                </span>
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[9px] font-bold uppercase ${
                                    ver.status === "approved" || ver.status === "delivered"
                                      ? "bg-emerald-500/10 text-emerald-400"
                                      : ver.status === "client_review"
                                      ? "bg-amber-500/10 text-amber-400"
                                      : "bg-zinc-800 text-zinc-400"
                                  }`}
                                >
                                  {ver.status}
                                </span>
                                <a
                                  href={ver.fileUrl || ver.previewUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1 text-zinc-400 hover:text-white"
                                  title="Open preview"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-zinc-500 italic">No versions uploaded yet.</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Revision Management Section */}
            {selectedJob.revisions && selectedJob.revisions.length > 0 && (
              <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-orange-400" />
                  Client Revision Requests (<span className="tabular-nums">{selectedJob.revisions.length}</span>)
                </h3>

                <div className="space-y-3">
                  {selectedJob.revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          {rev.deliverableTitle || "Package"} (Target: v{rev.versionNumber || 1})
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[9px] font-bold uppercase ${
                              rev.status === "RESOLVED"
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-orange-500/10 text-orange-400"
                            }`}
                          >
                            {rev.status}
                          </span>
                          {rev.status !== "RESOLVED" && (
                            <button
                              type="button"
                              onClick={() => void handleResolveRevision(rev.id)}
                              className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-2 py-0.5 text-[10px] font-bold text-emerald-400 cursor-pointer"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-zinc-300">
                        <span className="font-bold text-zinc-400">Reason:</span> {rev.reason}
                      </p>
                      {rev.requestedChanges && (
                        <p className="text-zinc-300">
                          <span className="font-bold text-zinc-400">Requested Changes:</span>{" "}
                          {rev.requestedChanges}
                        </p>
                      )}
                      {rev.referenceUrl && (
                        <a
                          href={rev.referenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-red-400 hover:underline text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" /> Reference link
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Lifecycle & Assignment Audit History */}
            {(selectedJob.history?.length || selectedJob.assignmentHistory?.length) ? (
              <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-zinc-400" />
                  Production Audit Timeline
                </h3>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {(selectedJob.history || []).map((evt) => (
                    <div
                      key={evt.id}
                      className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-zinc-200">{evt.action.replace(/_/g, " ")}</span>
                          <span
                            className={`rounded px-1.5 py-0.2 text-[9px] font-mono uppercase ${
                              evt.visibility === "internal"
                                ? "bg-purple-500/15 text-purple-300"
                                : "bg-cyan-500/10 text-cyan-300"
                            }`}
                          >
                            {evt.visibility}
                          </span>
                        </div>
                        {evt.note && <p className="text-zinc-400 mt-0.5">{evt.note}</p>}
                      </div>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {evt.actorName} · {new Date(evt.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="md:col-span-7 xl:col-span-8 flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-800 bg-zinc-950/40 p-12 text-center min-h-[380px]">
            <Factory className="h-10 w-10 text-zinc-600 mb-2" />
            <p className="text-sm font-bold text-zinc-400">No Production Job Selected</p>
            <p className="text-xs text-zinc-500 max-w-sm mt-1">
              Select a job from the queue on the left to inspect brief details, manage clarifications, run internal QC, upload versions, and finalize delivery.
            </p>
          </div>
        )}
      </div>
      {/* Collapsed Advanced Operations: Brain Orchestration, Gemini Cost Telemetry & Team Workload */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvancedOps((prev) => !prev)}
          aria-expanded={showAdvancedOps}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-900/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
            <div>
              <div className="text-xs font-bold text-white">
                Advanced: Orchestration Telemetry, Gemini Costs &amp; Producer Workload
              </div>
              <div className="text-[11px] text-zinc-400">
                Technical Brain execution logs, retry/cancel controls, token cost estimates, and staff queue load.
              </div>
            </div>
          </div>
          {showAdvancedOps ? (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
        </button>

        {showAdvancedOps && (
          <div className="border-t border-zinc-800 p-4 space-y-5">
            {/* Creative Brain Orchestration & Cost Telemetry */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" /> Creative Brain Orchestration &amp; Execution Logs
                </h3>
                {orchestrationSummary && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-zinc-300">
                    <span>Runs: {orchestrationSummary.totalRuns}</span>
                    <span className="text-emerald-400">Done: {orchestrationSummary.completedRuns}</span>
                    {orchestrationSummary.failedRuns > 0 && (
                      <span className="text-red-400">Failed: {orchestrationSummary.failedRuns}</span>
                    )}
                    <span className="text-cyan-400">Gemini Calls: {orchestrationSummary.totalGeminiCalls}</span>
                    <span className="text-amber-300">Est. Cost: ${orchestrationSummary.totalEstimatedCostUsd.toFixed(4)}</span>
                  </div>
                )}
              </div>

              {loadingOrchestration && orchestrationRuns.length === 0 ? (
                <p className="text-xs text-zinc-400 py-2">Loading orchestration pipeline runs...</p>
              ) : orchestrationRuns.length === 0 ? (
                <p className="text-xs text-zinc-500 py-2">No Brain execution runs logged yet.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {orchestrationRuns.slice(0, 12).map((run) => {
                    const routeBadge = formatExecutionModeBadge(run.executionMode);
                    const busy = orchestrationActionId === run.id;
                    return (
                      <div
                        key={run.id}
                        className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white truncate">{run.title}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${routeBadge.cls}`}>
                              {routeBadge.label}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase ${
                                run.status === "completed"
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : run.status === "failed"
                                  ? "bg-red-500/15 text-red-300"
                                  : run.status === "cancelled"
                                  ? "bg-zinc-800 text-zinc-400"
                                  : "bg-amber-500/15 text-amber-300"
                              }`}
                            >
                              {run.status} · stage: {run.currentStage.replace(/_/g, " ")}
                            </span>
                          </div>
                          <p className="text-[10px] font-mono text-zinc-400">
                            Attempts: {run.attemptCount}
                            {run.uniquenessCheck ? ` · Uniqueness Risk: ${run.uniquenessCheck.antiRepetitionRisk}` : ""}
                            {run.costMetrics ? ` · Tokens: ${run.costMetrics.estimatedInputTokens + run.costMetrics.estimatedOutputTokens} ($${run.costMetrics.estimatedCostUsd.toFixed(4)})` : ""}
                            {run.errorMessage ? ` · Error: ${run.errorMessage}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {(run.status === "failed" || run.status === "cancelled") && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRetryOrchestrationRun(run.id)}
                              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-50"
                            >
                              {busy ? "Retrying..." : "Retry"}
                            </button>
                          )}
                          {(run.status === "queued" || run.status === "running" || run.status === "failed") && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCancelOrchestrationRun(run.id)}
                              className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[10px] font-bold text-red-300 hover:bg-red-500/20 cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Real Persisted Studio & Producer Workload */}
            {workload && (
              <div className="pt-4 border-t border-zinc-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-red-400" /> Studio &amp; Producer Workload
                  </h3>
                  {producerFilter && (
                    <button
                      type="button"
                      onClick={() => setProducerFilter("")}
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      Clear Producer Filter ({producerFilter})
                    </button>
                  )}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Assigned Producers ({workload.producers.length}) · Unassigned Active ({workload.queues.unassigned})
                    </p>
                    {workload.producers.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-2">No producers currently assigned to active jobs.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {workload.producers.map((p) => {
                          const isFiltered = producerFilter === (p.adminId || p.producer);
                          return (
                            <button
                              key={p.adminId || p.producer}
                              type="button"
                              onClick={() => setProducerFilter(isFiltered ? "" : (p.adminId || p.producer))}
                              className={`w-full rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                                isFiltered
                                  ? "border-red-500 bg-red-500/10 text-white"
                                  : "border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700"
                              }`}
                            >
                              <span className="font-semibold truncate">{p.producer}</span>
                              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0">
                                <span className="text-cyan-400">{p.activeCount} active</span>
                                <span className="text-amber-400">{p.reviewCount} review</span>
                                {p.blockedCount > 0 && <span className="text-red-400">{p.blockedCount} blocked</span>}
                                {p.overdueCount > 0 && <span className="text-orange-400">{p.overdueCount} overdue</span>}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Studio Load Breakdown
                    </p>
                    {workload.studios.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-2">No active studio jobs.</p>
                    ) : (
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {workload.studios.map((s) => (
                          <div
                            key={s.studio}
                            className="rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-2 flex items-center justify-between text-xs"
                          >
                            <span className="font-semibold text-zinc-200 capitalize">{s.studio.replace(/_/g, " ")}</span>
                            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                              {s.activeCount} active{s.overdueCount > 0 ? ` · ${s.overdueCount} overdue` : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}

export default ProductionCenter;
