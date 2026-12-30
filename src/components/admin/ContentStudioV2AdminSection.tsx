import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  ArtistContentApprovalRecord,
  ArtistContentAssetRecord,
  ArtistContentGenerationUsageRecord,
  ArtistContentItemRecord,
  ArtistContentPlanRecord,
  ArtistContentPublicationRecord,
  ArtistContentRequestRecord,
  ArtistContentRevisionRecord,
  ArtistContentStudioAspectRatio,
  ContentStudioProductionMethod,
  ContentStudioVisualFamily,
  ContentStudioWorkflowInsights,
  ContentStudioAiGovernanceConfig,
  CreativeBrainCompositionPlan,
  CreativeBrainElementPreset,
  CreativeBrainElementSelection,
  CreativeBrainHeadlineScale,
  CreativeBrainIdentityState,
  CreativeBrainLayerKey,
  CreativeBrainLayoutStructureId,
  CreativeBrainPaletteBalance,
  CreativeBrainPhotoFocalPosition,
  CreativeBrainPlatformDestination,
  CreativeQualityControlReport,
  PresenceMemoryPreference,
  PresenceOnboardingReadiness,
} from "../../types";

interface StudioV2Totals {
  requests: number;
  submittedRequests: number;
  plans: number;
  items: number;
  ideas: number;
  inProduction: number;
  awaitingArtistReview: number;
  revisionRequested: number;
  approved: number;
  readyToPublish: number;
  published: number;
  archived: number;
  openRevisions: number;
  totalPublications: number;
  usageRecords: number;
  totalEstimatedCostUsd: number;
}

type PrimaryTab = "queue" | "delivery" | "performance";
type QueueFilter = "all" | "requests" | "in_production" | "revisions" | "review" | "ideas";
type DeliveryFilter = "all" | "review" | "approved" | "published" | "archived";

type QueueEntry =
  | { kind: "request"; id: string; priority: number; request: ArtistContentRequestRecord }
  | { kind: "item"; id: string; priority: number; item: ArtistContentItemRecord; openRevisions: number };

const VISUAL_FAMILY_OPTIONS: Array<{ id: ContentStudioVisualFamily; label: string }> = [
  { id: "editorial_luxury", label: "Editorial Luxury" },
  { id: "cinematic_portrait", label: "Cinematic Portrait" },
  { id: "brutalist_typography", label: "Brutalist Typography" },
  { id: "creative_collage", label: "Creative Collage" },
  { id: "minimalist_music", label: "Minimalist Music" },
  { id: "african_music_culture", label: "African Music Culture" },
  { id: "contemporary_experimental", label: "Contemporary Experimental" },
  { id: "typography_led_promo", label: "Typography-Led Promo" },
];

const PRODUCTION_METHODS: Array<{ id: ContentStudioProductionMethod; label: string }> = [
  { id: "SMART_TEMPLATE", label: "Smart Direction Render" },
  { id: "AI_ASSISTED", label: "AI Assisted Production" },
  { id: "ADMIN_DESIGNED", label: "Admin Custom Artwork" },
];

const ASPECT_OPTIONS: ArtistContentStudioAspectRatio[] = ["4:5", "1:1", "9:16"];

const STATUS_LABELS: Record<string, string> = {
  submitted: "Received",
  in_review: "Under Review",
  awaiting_information: "Awaiting Info",
  pending_brief: "Pending Brief",
  accepted: "Accepted",
  idea: "Pending Brief",
  in_production: "In Production",
  quality_review: "Quality Review",
  awaiting_artist_approval: "Awaiting Artist Approval",
  awaiting_artist_review: "Awaiting Review",
  revision_requested: "Revision Requested",
  approved: "Approved",
  ready_to_publish: "Ready to Publish",
  published: "Published",
  archived: "Archived",
  completed: "Delivered",
  rejected: "Rejected",
  cancelled: "Cancelled",
  delivered: "Delivered",
};

const METHOD_LABELS: Record<string, string> = {
  SMART_TEMPLATE: "Smart Direction",
  AI_ASSISTED: "AI Assisted",
  ADMIN_DESIGNED: "Custom Artwork",
};

function formatStatus(status: string): string {
  return STATUS_LABELS[status] || status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatMethod(method?: string): string {
  if (!method) return "Smart Direction";
  return METHOD_LABELS[method] || method.replace(/_/g, " ");
}

function formatDateShort(iso?: string): string {
  if (!iso) return "—";
  return iso.slice(0, 10);
}

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  return iso.slice(0, 16).replace("T", " ");
}

function formatTurnaround(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

function statusToneClass(status: string): string {
  switch (status) {
    case "revision_requested":
    case "awaiting_information":
      return "text-amber-300";
    case "submitted":
      return "text-[#FF6B6B]";
    case "in_production":
    case "quality_review":
      return "text-sky-300";
    case "awaiting_artist_review":
    case "awaiting_artist_approval":
    case "in_review":
      return "text-indigo-300";
    case "approved":
    case "ready_to_publish":
    case "published":
    case "delivered":
    case "completed":
      return "text-emerald-400";
    case "rejected":
    case "cancelled":
      return "text-red-400";
    default:
      return "text-white/50";
  }
}

function itemQueuePriority(item: ArtistContentItemRecord, openRevisions: number): number {
  if (item.status === "revision_requested" || openRevisions > 0) return 0;
  if (item.status === "in_production") return 2;
  if (item.status === "awaiting_artist_review") return 3;
  if (item.status === "idea") return 4;
  return 5;
}

function CollapsibleSection({
  title,
  meta,
  open,
  onToggle,
  children,
}: {
  title: string;
  meta?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-white/[0.08]">
      <button
        type="button"
        onClick={onToggle}
        className="w-full py-3 flex items-center justify-between gap-2 text-left text-xs font-medium text-white/80 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-white/45 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-white/45 shrink-0" />
          )}
          <span className="truncate">{title}</span>
        </span>
        {meta && <span className="text-[11px] text-white/40 tabular-nums shrink-0">{meta}</span>}
      </button>
      {open && <div className="pb-4">{children}</div>}
    </div>
  );
}

const inputBaseClass =
  "w-full rounded-lg border border-white/[0.1] bg-[#111115] px-3 py-2 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/30 focus-visible:ring-1 focus-visible:ring-white/25 transition-colors";

const secondaryBtnClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#111115] px-3 py-1.5 text-xs font-medium text-white/85 hover:text-white hover:border-white/25 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30";

const primaryBtnClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:bg-[#e51a1a] px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E1E]/50";

export function ContentStudioV2AdminSection({
  selectedWorkspaceId,
  selectedWorkspaceName,
  onNotice,
}: {
  selectedWorkspaceId: string;
  selectedWorkspaceName?: string;
  onNotice?: (notice: { type: "success" | "error"; text: string }) => void;
}) {
  const [activeTab, setActiveTab] = useState<PrimaryTab>("queue");
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryFilter>("all");

  const [overviewLoading, setOverviewLoading] = useState(true);
  const [totals, setTotals] = useState<StudioV2Totals | null>(null);
  const [recentPublications, setRecentPublications] = useState<ArtistContentPublicationRecord[]>([]);
  const [recentApprovals, setRecentApprovals] = useState<ArtistContentApprovalRecord[]>([]);
  const [aiConfigured, setAiConfigured] = useState<boolean>(false);

  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [artistDna, setArtistDna] = useState<{
    artistName: string;
    primaryGenre: string;
    subgenres: string[];
    location: string;
    hasBio: boolean;
    bioPreview: string;
    moodKeywords: string[];
    catalogTitles: string[];
  } | null>(null);
  const [approvedPhotosCount, setApprovedPhotosCount] = useState(0);
  const [aiUsageSummary, setAiUsageSummary] = useState<{
    usedRunsToday: number;
    dailyRunLimit: number;
    estimatedCostTodayUsd: number;
    dailyCostCapUsd: number;
    totalEstimatedCostUsd: number;
    failureCountTotal: number;
  } | null>(null);
  const [workflowInsights, setWorkflowInsights] = useState<ContentStudioWorkflowInsights | null>(null);
  const [legacyTemplates, setLegacyTemplates] = useState<Array<{ key: string; title: string; collectionId: string }>>([]);

  const [plans, setPlans] = useState<ArtistContentPlanRecord[]>([]);
  const [requests, setRequests] = useState<ArtistContentRequestRecord[]>([]);
  const [items, setItems] = useState<ArtistContentItemRecord[]>([]);
  const [assets, setAssets] = useState<ArtistContentAssetRecord[]>([]);
  const [revisions, setRevisions] = useState<ArtistContentRevisionRecord[]>([]);
  const [approvals, setApprovals] = useState<ArtistContentApprovalRecord[]>([]);
  const [publications, setPublications] = useState<ArtistContentPublicationRecord[]>([]);
  const [usage, setUsage] = useState<ArtistContentGenerationUsageRecord[]>([]);

  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [savedPlanId, setSavedPlanId] = useState<string | null>(null);

  // Selection state
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Action states
  const [startingReqId, setStartingReqId] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [producingMode, setProducingMode] = useState<string | null>(null);
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [deliveringItem, setDeliveringItem] = useState(false);

  // Collapsible secondary sections
  const [openBrief, setOpenBrief] = useState(false);
  const [openProductionTools, setOpenProductionTools] = useState(false);
  const [openInternalNotes, setOpenInternalNotes] = useState(false);
  const [openHistory, setOpenHistory] = useState(false);
  const [openJobs, setOpenJobs] = useState(false);
  const [openPlans, setOpenPlans] = useState(false);
  const [openPresenceMemory, setOpenPresenceMemory] = useState(false);

  // Admin HQ Artist Presence Operations state
  const [presenceOverview, setPresenceOverview] = useState<{
    totalArtistWorkspaces: number;
    artistsWithActiveProgrammeCount: number;
    artistsWithoutActiveProgrammeCount: number;
    artistsWithoutActiveProgramme: Array<{
      workspaceId: string;
      artistName: string;
      readinessTier: PresenceOnboardingReadiness["readinessTier"];
      hasApprovedIdentity: boolean;
    }>;
    activeProgrammesSummary: Array<{
      workspaceId: string;
      artistName: string;
      programmeId: string;
      weekPlansCount: number;
      acceptedSlots: number;
      totalSlots: number;
      qcBlockersCount: number;
      pendingArtistApprovals: number;
      learnedRulesCount: number;
    }>;
    qcBlockersQueue: Array<{
      workspaceId: string;
      artistName: string;
      itemId: string;
      title: string;
      blockersCount: number;
      criticalFailures: string[];
    }>;
    failedJobsQueue?: Array<{
      workspaceId: string;
      artistName: string;
      itemId: string;
      title: string;
      jobId: string;
      errorCode?: string;
      errorMessage?: string;
      occurredAt: string;
    }>;
    failedGenerationJobsCount?: number;
    incomingRequestsCount?: number;
    awaitingReviewRequestsCount?: number;
    awaitingInfoRequestsCount?: number;
    activeProductionCount?: number;
    qualityReviewCount?: number;
    pendingArtistApprovalsCount?: number;
    revisionsRequestedCount?: number;
    deliveredCount?: number;
    cancelledRequestsCount?: number;
    activeQueueLoad?: number;
    workspaceMemorySummaries: Array<{
      workspaceId: string;
      artistName: string;
      activePreferences: PresenceMemoryPreference[];
      pendingSignalsCount: number;
    }>;
    schedulerStatus: {
      proactiveWorkspaceBootstrap: boolean;
      backgroundCronActive: false;
      note: string;
    };
  } | null>(null);
  const [preparingProgrammeWsId, setPreparingProgrammeWsId] = useState<string | null>(null);
  const [memoryRuleTitle, setMemoryRuleTitle] = useState("");
  const [memoryRuleContent, setMemoryRuleContent] = useState("");
  const [memoryRuleCategory, setMemoryRuleCategory] = useState<"rule" | "preference" | "strategy" | "identity">("rule");
  const [savingMemoryOverride, setSavingMemoryOverride] = useState(false);
  const [deliverQcError, setDeliverQcError] = useState<{ itemId: string; failures: string[]; message: string } | null>(null);

  // Item form fields
  const [editTitle, setEditTitle] = useState("");
  const [editConcept, setEditConcept] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editCta, setEditCta] = useState("");
  const [editMethod, setEditMethod] = useState<ContentStudioProductionMethod>("SMART_TEMPLATE");
  const [editFamily, setEditFamily] = useState<ContentStudioVisualFamily>("editorial_luxury");
  const [editRatio, setEditRatio] = useState<ArtistContentStudioAspectRatio>("4:5");
  const [editTemplateKey, setEditTemplateKey] = useState("");
  const [editInternalNotes, setEditInternalNotes] = useState("");
  const [editRationale, setEditRationale] = useState("");
  const [artDirectionPrompt, setArtDirectionPrompt] = useState("");

  // KeedoHub Creative Brain state
  const [creativeBrainContext, setCreativeBrainContext] = useState<{
    identityState: CreativeBrainIdentityState;
    pendingIdentityNotice: string | null;
    approvedIdentityVersionId: string | null;
    approvedIdentityVersionNumber: number | null;
    approvedIdentityDirectionName: string | null;
    palette: {
      primaryHex: string;
      secondaryHex: string;
      accentHex: string;
      canvasHex: string;
      inkHex: string;
    };
    typographyPreference: { headingFont: string; bodyFont: string; mood: string };
    preferredVisualFamilies: ContentStudioVisualFamily[];
    photographyTreatment: string | null;
    imageryRules: string[];
    avoidRules: string[];
  } | null>(null);
  const [layoutStructures, setLayoutStructures] = useState<
    Array<{ id: CreativeBrainLayoutStructureId; label: string; description: string }>
  >([]);
  const [elementCatalog, setElementCatalog] = useState<Record<string, CreativeBrainElementPreset[]>>({});
  const [variations, setVariations] = useState<
    Array<CreativeBrainCompositionPlan & { previewDataUri?: string }>
  >([]);
  const [selectedVariationId, setSelectedVariationId] = useState<string | null>(null);
  const [generatingVariations, setGeneratingVariations] = useState(false);
  const [variationSeedOffset, setVariationSeedOffset] = useState(0);
  const [elementOverrides, setElementOverrides] = useState<Partial<CreativeBrainElementSelection>>({});
  const [productionError, setProductionError] = useState<string | null>(null);
  const [platformDestinations, setPlatformDestinations] = useState<
    Array<{
      id: CreativeBrainPlatformDestination;
      label: string;
      aspectRatio: ArtistContentStudioAspectRatio;
      width: number;
      height: number;
      description: string;
    }>
  >([]);
  const [selectedPlatformDest, setSelectedPlatformDest] =
    useState<CreativeBrainPlatformDestination>("instagram_portrait");
  const [useApprovedPhoto, setUseApprovedPhoto] = useState(true);
  const [paletteOverrides, setPaletteOverrides] = useState<
    Partial<{ primaryHex: string; secondaryHex: string; accentHex: string; canvasHex: string; inkHex: string }> | null
  >(null);
  const [livePreview, setLivePreview] = useState<{
    previewDataUri: string;
    width: number;
    height: number;
    sha256: string;
    compositionPlan: CreativeBrainCompositionPlan;
    qcReport: CreativeQualityControlReport;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [regeneratingSlotIdx, setRegeneratingSlotIdx] = useState<number | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [openAdvancedControls, setOpenAdvancedControls] = useState(false);

  // Admin AI Usage & Budget Governance state
  const [aiConfigForm, setAiConfigForm] = useState<ContentStudioAiGovernanceConfig>({
    aiEnabled: true,
    textGenerationEnabled: true,
    imageGenerationEnabled: true,
    dailyRunLimitPerWorkspace: 30,
    dailyCostCapUsd: 2.5,
  });
  const [savingAiConfig, setSavingAiConfig] = useState(false);

  // Private admin asset blob preview cache
  const [adminAssetUrls, setAdminAssetUrls] = useState<Record<string, string>>({});
  const adminAssetUrlsRef = useRef<Record<string, string>>({});
  const adminAssetReqRef = useRef<Set<string>>(new Set());

  // Request triage & reference attachment preview state
  const [triageSaving, setTriageSaving] = useState(false);
  const [showAwaitingInfoForm, setShowAwaitingInfoForm] = useState(false);
  const [awaitingInfoDraft, setAwaitingInfoDraft] = useState("");
  const [triageNoteDraft, setTriageNoteDraft] = useState("");
  const [requestAttachmentUrls, setRequestAttachmentUrls] = useState<Record<string, string>>({});
  const requestAttachmentUrlsRef = useRef<Record<string, string>>({});
  const requestAttachmentReqRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      Object.values(adminAssetUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      adminAssetUrlsRef.current = {};
      Object.values(requestAttachmentUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      requestAttachmentUrlsRef.current = {};
    };
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const [res, aiCfgRes, presenceRes] = await Promise.all([
        api.contentStudio.adminV2.getOverview(),
        api.contentStudio.adminV2.getAiConfig().catch(() => null),
        api.contentStudio.adminV2.getPresenceOverview().catch(() => null),
      ]);
      setTotals(res.totals);
      setRecentPublications(res.recentPublications || []);
      setRecentApprovals(res.recentApprovals || []);
      setAiConfigured(Boolean(res.readiness?.aiCapabilities?.configured));
      if (presenceRes?.presenceOverview) {
        setPresenceOverview(presenceRes.presenceOverview);
      }
      if (aiCfgRes?.aiConfig) {
        setAiConfigForm(aiCfgRes.aiConfig);
      }
      if (aiCfgRes?.layoutStructures) {
        setLayoutStructures(aiCfgRes.layoutStructures);
      }
      if (aiCfgRes?.elementCatalog) {
        setElementCatalog(aiCfgRes.elementCatalog);
      }
      if (aiCfgRes?.platformDestinations) {
        setPlatformDestinations(aiCfgRes.platformDestinations);
      }
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Failed to load Content Studio overview." });
    } finally {
      setOverviewLoading(false);
    }
  }, [onNotice]);

  const loadWorkspace = useCallback(async () => {
    if (!selectedWorkspaceId) {
      setArtistDna(null);
      setCreativeBrainContext(null);
      setApprovedPhotosCount(0);
      setAiUsageSummary(null);
      setWorkflowInsights(null);
      setLegacyTemplates([]);
      setPlans([]);
      setRequests([]);
      setItems([]);
      setAssets([]);
      setRevisions([]);
      setApprovals([]);
      setPublications([]);
      setUsage([]);
      setNoteDrafts({});
      setSelectedRequestId(null);
      setSelectedItemId(null);
      setVariations([]);
      setSelectedVariationId(null);
      return;
    }
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const res = await api.contentStudio.adminV2.getWorkspace(selectedWorkspaceId);
      const sortedPlans = [...(res.plans || [])].sort((a, b) =>
        (b.weekStartDate || "").localeCompare(a.weekStartDate || "")
      );
      const loadedRequests = res.requests || [];
      const loadedItems = res.items || [];
      setArtistDna(res.artistDna || null);
      setCreativeBrainContext(res.creativeBrainContext || null);
      if (res.aiConfig) setAiConfigForm(res.aiConfig);
      setApprovedPhotosCount((res.approvedPhotos || []).length);
      setAiUsageSummary(res.aiUsageSummary || null);
      setWorkflowInsights(res.workflowInsights || null);
      if (res.platformDestinations) setPlatformDestinations(res.platformDestinations);
      setLegacyTemplates(res.legacyTemplates || []);
      setPlans(sortedPlans);
      setRequests(loadedRequests);
      setItems(loadedItems);
      setAssets(res.assets || []);
      setRevisions(res.revisions || []);
      setApprovals(res.approvals || []);
      setPublications(res.publications || []);
      setUsage(res.usage || []);

      // Keep selection stable if possible; otherwise default to highest-priority active item or unstarted request
      setSelectedItemId((prev) => {
        if (prev && loadedItems.some((i) => i.id === prev)) return prev;
        return null;
      });
      setSelectedRequestId((prev) => {
        if (prev && loadedRequests.some((r) => r.id === prev)) return prev;
        return null;
      });

      const drafts: Record<string, string> = {};
      for (const p of sortedPlans) {
        drafts[p.id] = p.internalAdminNotes || "";
      }
      setNoteDrafts(drafts);
    } catch (err: any) {
      const msg = err?.message || "Failed to load workspace production state.";
      setWorkspaceError(msg);
      onNotice?.({ type: "error", text: msg });
    } finally {
      setWorkspaceLoading(false);
    }
  }, [selectedWorkspaceId, onNotice]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    Object.values(adminAssetUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    adminAssetUrlsRef.current = {};
    adminAssetReqRef.current.clear();
    setAdminAssetUrls({});
    void loadWorkspace();
  }, [loadWorkspace]);

  const openRevisionsByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of revisions) {
      if (r.status === "open") {
        map.set(r.contentItemId, (map.get(r.contentItemId) || 0) + 1);
      }
    }
    return map;
  }, [revisions]);

  const unstartedRequests = useMemo(
    () => requests.filter((r) => !r.linkedContentItemId && r.status !== "archived" && r.status !== "completed"),
    [requests]
  );

  const activeQueueItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.status === "revision_requested" ||
          i.status === "in_production" ||
          i.status === "awaiting_artist_review" ||
          i.status === "idea"
      ),
    [items]
  );

  const deliveryItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.status === "awaiting_artist_review" ||
          i.status === "approved" ||
          i.status === "ready_to_publish" ||
          i.status === "published" ||
          i.status === "archived"
      ),
    [items]
  );

  const queueEntries = useMemo<QueueEntry[]>(() => {
    const entries: QueueEntry[] = [];
    if (queueFilter === "requests") {
      for (const req of requests) {
        entries.push({ kind: "request", id: req.id, priority: req.linkedContentItemId ? 6 : 1, request: req });
      }
      return entries.sort((a, b) => a.priority - b.priority);
    }

    if (queueFilter === "all") {
      for (const req of unstartedRequests) {
        entries.push({ kind: "request", id: req.id, priority: 1, request: req });
      }
      for (const item of activeQueueItems) {
        const openRev = openRevisionsByItemId.get(item.id) || 0;
        entries.push({ kind: "item", id: item.id, priority: itemQueuePriority(item, openRev), item, openRevisions: openRev });
      }
    } else if (queueFilter === "in_production") {
      for (const item of items.filter((i) => i.status === "in_production")) {
        const openRev = openRevisionsByItemId.get(item.id) || 0;
        entries.push({ kind: "item", id: item.id, priority: 2, item, openRevisions: openRev });
      }
    } else if (queueFilter === "revisions") {
      for (const item of items.filter(
        (i) => i.status === "revision_requested" || (openRevisionsByItemId.get(i.id) || 0) > 0
      )) {
        const openRev = openRevisionsByItemId.get(item.id) || 0;
        entries.push({ kind: "item", id: item.id, priority: 0, item, openRevisions: openRev });
      }
    } else if (queueFilter === "review") {
      for (const item of items.filter((i) => i.status === "awaiting_artist_review")) {
        const openRev = openRevisionsByItemId.get(item.id) || 0;
        entries.push({ kind: "item", id: item.id, priority: 3, item, openRevisions: openRev });
      }
    } else if (queueFilter === "ideas") {
      for (const item of items.filter((i) => i.status === "idea")) {
        const openRev = openRevisionsByItemId.get(item.id) || 0;
        entries.push({ kind: "item", id: item.id, priority: 4, item, openRevisions: openRev });
      }
    }

    return entries.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const aDate = a.kind === "request" ? a.request.updatedAt : a.item.updatedAt;
      const bDate = b.kind === "request" ? b.request.updatedAt : b.item.updatedAt;
      return (bDate || "").localeCompare(aDate || "");
    });
  }, [queueFilter, requests, unstartedRequests, activeQueueItems, items, openRevisionsByItemId]);

  const filteredDeliveryItems = useMemo(() => {
    const base = deliveryFilter === "all"
      ? deliveryItems
      : deliveryFilter === "review"
      ? deliveryItems.filter((i) => i.status === "awaiting_artist_review")
      : deliveryFilter === "approved"
      ? deliveryItems.filter((i) => i.status === "approved" || i.status === "ready_to_publish")
      : deliveryFilter === "published"
      ? deliveryItems.filter((i) => i.status === "published")
      : deliveryItems.filter((i) => i.status === "archived");

    return [...base].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }, [deliveryItems, deliveryFilter]);

  // Auto-select sensible item when switching tabs or loading workspace
  useEffect(() => {
    if (!selectedWorkspaceId) return;
    if (activeTab === "queue") {
      if (selectedRequestId && requests.some((r) => r.id === selectedRequestId)) return;
      if (selectedItemId && items.some((i) => i.id === selectedItemId)) return;
      const first = queueEntries[0];
      if (!first) return;
      if (first.kind === "request") {
        setSelectedRequestId(first.id);
        setSelectedItemId(null);
      } else {
        setSelectedItemId(first.id);
        setSelectedRequestId(null);
      }
    } else if (activeTab === "delivery") {
      if (selectedItemId && filteredDeliveryItems.some((i) => i.id === selectedItemId)) return;
      if (filteredDeliveryItems[0]) {
        setSelectedItemId(filteredDeliveryItems[0].id);
        setSelectedRequestId(null);
      }
    }
  }, [activeTab, selectedWorkspaceId, queueEntries, filteredDeliveryItems, requests, items, selectedRequestId, selectedItemId]);

  const selectedRequest = useMemo(
    () => (selectedRequestId ? requests.find((r) => r.id === selectedRequestId) || null : null),
    [requests, selectedRequestId]
  );

  const selectedItem = useMemo(
    () => (selectedItemId ? items.find((i) => i.id === selectedItemId) || null : null),
    [items, selectedItemId]
  );

  const linkedRequestForSelectedItem = useMemo(() => {
    if (!selectedItem?.requestId) return null;
    return requests.find((r) => r.id === selectedItem.requestId) || null;
  }, [requests, selectedItem]);

  useEffect(() => {
    if (!selectedItem) return;
    setEditTitle(selectedItem.title || "");
    setEditConcept(selectedItem.conceptSummary || "");
    setEditCaption(selectedItem.captionDraft || "");
    setEditCta(selectedItem.ctaText || "");
    setEditMethod(selectedItem.productionMethod || "SMART_TEMPLATE");
    setEditFamily(selectedItem.visualFamily || "editorial_luxury");
    setEditRatio(selectedItem.aspectRatios?.[0] || "4:5");
    setEditInternalNotes(selectedItem.internalAdminNotes || "");
    setEditRationale(selectedItem.internalProductionRationale || "");
    setVariations([]);
    setSelectedVariationId(null);
    setProductionError(null);
    setLivePreview(null);
    setPaletteOverrides(selectedItem.creativeBrainPlan?.palette || null);
    setElementOverrides(selectedItem.creativeBrainPlan?.elements || {});
    setUseApprovedPhoto(selectedItem.creativeBrainPlan?.elements?.useApprovedPhoto !== false);
    const savedDest = selectedItem.creativeBrainPlan?.elements?.platformDestination;
    if (savedDest) {
      setSelectedPlatformDest(savedDest);
    } else {
      const ratio0 = selectedItem.aspectRatios?.[0] || "4:5";
      setSelectedPlatformDest(
        ratio0 === "1:1" ? "instagram_square" : ratio0 === "9:16" ? "instagram_story" : "instagram_portrait"
      );
    }
  }, [selectedItem]);

  const selectedItemAssets = useMemo(
    () => (selectedItem ? assets.filter((a) => a.contentItemId === selectedItem.id) : []),
    [assets, selectedItem]
  );

  const selectedItemRevisions = useMemo(
    () => (selectedItem ? revisions.filter((r) => r.contentItemId === selectedItem.id) : []),
    [revisions, selectedItem]
  );

  const selectedItemOpenRevisions = useMemo(
    () => selectedItemRevisions.filter((r) => r.status === "open"),
    [selectedItemRevisions]
  );

  const selectedItemApprovals = useMemo(
    () => (selectedItem ? approvals.filter((a) => a.contentItemId === selectedItem.id) : []),
    [approvals, selectedItem]
  );

  const selectedItemPublications = useMemo(
    () => (selectedItem ? publications.filter((p) => p.contentItemId === selectedItem.id) : []),
    [publications, selectedItem]
  );

  const itemTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of items) map.set(i.id, i.title);
    return map;
  }, [items]);

  const assetCountByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of assets) map.set(a.contentItemId, (map.get(a.contentItemId) || 0) + 1);
    return map;
  }, [assets]);

  const pubCountByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of publications) map.set(p.contentItemId, (map.get(p.contentItemId) || 0) + 1);
    return map;
  }, [publications]);

  // Real timestamp-derived turnaround indicators (no fabricated values)
  const turnaroundStats = useMemo(() => {
    const approveDiffs: number[] = [];
    const publishDiffs: number[] = [];
    for (const item of items) {
      if (item.createdAt && item.approvedAt) {
        const diffHrs = (new Date(item.approvedAt).getTime() - new Date(item.createdAt).getTime()) / 3_600_000;
        if (Number.isFinite(diffHrs) && diffHrs >= 0) approveDiffs.push(diffHrs);
      }
      if (item.approvedAt && item.publishedAt) {
        const diffHrs = (new Date(item.publishedAt).getTime() - new Date(item.approvedAt).getTime()) / 3_600_000;
        if (Number.isFinite(diffHrs) && diffHrs >= 0) publishDiffs.push(diffHrs);
      }
    }
    return {
      avgApproveHours: approveDiffs.length > 0 ? approveDiffs.reduce((s, v) => s + v, 0) / approveDiffs.length : null,
      approveSampleCount: approveDiffs.length,
      avgPublishHours: publishDiffs.length > 0 ? publishDiffs.reduce((s, v) => s + v, 0) / publishDiffs.length : null,
      publishSampleCount: publishDiffs.length,
    };
  }, [items]);

  // Fetch private Admin previews for selected item's assets
  useEffect(() => {
    if (!selectedWorkspaceId || selectedItemAssets.length === 0) return;
    let cancelled = false;
    const missing = selectedItemAssets.filter(
      (a) => !adminAssetReqRef.current.has(a.id) && !adminAssetUrlsRef.current[a.id]
    );
    if (missing.length === 0) return;

    missing.forEach((a) => adminAssetReqRef.current.add(a.id));
    void Promise.all(
      missing.map(async (a) => {
        try {
          const blob = await api.contentStudio.adminV2.fetchAdminAssetBlob(selectedWorkspaceId, a.id);
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          adminAssetUrlsRef.current[a.id] = url;
          setAdminAssetUrls((prev) => ({ ...prev, [a.id]: url }));
        } catch {
          /* ignore preview error */
        }
      })
    );
    return () => {
      cancelled = true;
    };
  }, [selectedWorkspaceId, selectedItemAssets]);

  const handleSaveNotes = async (planId: string) => {
    if (!selectedWorkspaceId) return;
    setSavingPlanId(planId);
    setSavedPlanId(null);
    try {
      const notes = noteDrafts[planId] ?? "";
      const res = await api.contentStudio.adminV2.updatePlanNotes(selectedWorkspaceId, planId, notes);
      setPlans((prev) => prev.map((p) => (p.id === planId ? res.plan : p)));
      setSavedPlanId(planId);
      setTimeout(() => setSavedPlanId((cur) => (cur === planId ? null : cur)), 2200);
      onNotice?.({ type: "success", text: "Saved private internal production notes." });
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Failed to save internal notes." });
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleStartProduction = async (requestId: string) => {
    if (!selectedWorkspaceId) return;
    setStartingReqId(requestId);
    try {
      const res = await api.contentStudio.adminV2.startProduction(selectedWorkspaceId, requestId);
      await Promise.all([loadWorkspace(), loadOverview()]);
      setSelectedRequestId(null);
      setSelectedItemId(res.item.id);
      setActiveTab("queue");
      onNotice?.({
        type: "success",
        text: res.reused ? "Opened linked production item." : "Moved request into active production.",
      });
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Could not start production." });
    } finally {
      setStartingReqId(null);
    }
  };

  const handleUpdateRequestStatus = async (
    requestId: string,
    status: ArtistContentRequestRecord["status"],
    extra?: { awaitingInfoPrompt?: string; note?: string }
  ) => {
    if (!selectedWorkspaceId) return;
    setTriageSaving(true);
    try {
      const res = await api.contentStudio.adminV2.updateRequestStatus(selectedWorkspaceId, requestId, {
        status,
        note: extra?.note?.trim() || undefined,
        awaitingInfoPrompt: extra?.awaitingInfoPrompt?.trim() || undefined,
      });
      setRequests((prev) => prev.map((r) => (r.id === res.request.id ? res.request : r)));
      setShowAwaitingInfoForm(false);
      setAwaitingInfoDraft("");
      setTriageNoteDraft("");
      void loadOverview();
      onNotice?.({
        type: "success",
        text: `Request updated to ${formatStatus(res.request.status)}.`,
      });
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Failed to update request status." });
    } finally {
      setTriageSaving(false);
    }
  };

  useEffect(() => {
    setShowAwaitingInfoForm(false);
    setAwaitingInfoDraft("");
    setTriageNoteDraft("");
    if (!selectedWorkspaceId || !selectedRequest?.referenceAttachments?.length) return;
    let cancelled = false;
    selectedRequest.referenceAttachments.forEach((att) => {
      const cacheKey = `${selectedRequest.id}:${att.id}`;
      if (requestAttachmentUrlsRef.current[cacheKey] || requestAttachmentReqRef.current.has(cacheKey)) {
        return;
      }
      requestAttachmentReqRef.current.add(cacheKey);
      api.contentStudio.adminV2
        .fetchRequestAttachmentBlob(selectedWorkspaceId, selectedRequest.id, att.id)
        .then((blob) => {
          if (cancelled) {
            requestAttachmentReqRef.current.delete(cacheKey);
            return;
          }
          const url = URL.createObjectURL(blob);
          requestAttachmentUrlsRef.current[cacheKey] = url;
          setRequestAttachmentUrls((prev) => ({ ...prev, [cacheKey]: url }));
        })
        .catch(() => {
          requestAttachmentReqRef.current.delete(cacheKey);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedWorkspaceId, selectedRequest]);

  const handleSaveItemEdits = async () => {
    if (!selectedWorkspaceId || !selectedItem) return;
    setSavingItem(true);
    try {
      const res = await api.contentStudio.adminV2.updateItem(selectedWorkspaceId, selectedItem.id, {
        title: editTitle.trim(),
        conceptSummary: editConcept.trim(),
        captionDraft: editCaption.trim(),
        ctaText: editCta.trim(),
        productionMethod: editMethod,
        visualFamily: editFamily,
        aspectRatios: [editRatio],
        internalAdminNotes: editInternalNotes,
        internalProductionRationale: editRationale,
      });
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      onNotice?.({ type: "success", text: "Saved production item changes." });
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Failed to save item updates." });
    } finally {
      setSavingItem(false);
    }
  };

  const selectedVariation = useMemo(
    () => variations.find((v) => v.id === selectedVariationId) || null,
    [variations, selectedVariationId]
  );

  const activeQcReport: CreativeQualityControlReport | null =
    livePreview?.qcReport || selectedVariation?.qcSummary || selectedItem?.lastQcReport || null;

  const DEFAULT_LAYER_ORDER: CreativeBrainLayerKey[] = [
    "background_geometry",
    "graphic_texture",
    "frame_border",
    "decorative_detail",
    "sticker_badge",
    "music_motif",
  ];

  const LAYER_LABELS: Record<CreativeBrainLayerKey, string> = {
    background_geometry: "Background Geometry",
    graphic_texture: "Surface Texture",
    frame_border: "Frame Border",
    decorative_detail: "Decorative Marks",
    sticker_badge: "Corner Badge",
    music_motif: "Music Motif",
  };

  const activeLayerOrder: CreativeBrainLayerKey[] =
    elementOverrides.layerOrder && elementOverrides.layerOrder.length > 0
      ? elementOverrides.layerOrder
      : DEFAULT_LAYER_ORDER;

  const effectivePalette = {
    primaryHex: paletteOverrides?.primaryHex || creativeBrainContext?.palette.primaryHex || "#3E627A",
    secondaryHex: paletteOverrides?.secondaryHex || creativeBrainContext?.palette.secondaryHex || "#222B33",
    accentHex: paletteOverrides?.accentHex || creativeBrainContext?.palette.accentHex || "#DFB87E",
    canvasHex: paletteOverrides?.canvasHex || creativeBrainContext?.palette.canvasHex || "#0E1015",
    inkHex: paletteOverrides?.inkHex || creativeBrainContext?.palette.inkHex || "#F5F2EB",
  };

  const isMaster3000 = selectedPlatformDest === "master_cover_3000" && editRatio === "1:1";

  const filterCompatiblePresets = (presets: CreativeBrainElementPreset[] | undefined): CreativeBrainElementPreset[] => {
    if (!presets || presets.length === 0) return [];
    const hasPhoto = approvedPhotosCount > 0 && useApprovedPhoto;
    return presets.filter((p) => {
      if (p.supportedFamilies && p.supportedFamilies.length > 0 && !p.supportedFamilies.includes(editFamily)) {
        return false;
      }
      if (p.supportedRatios && p.supportedRatios.length > 0 && !p.supportedRatios.includes(editRatio)) {
        return false;
      }
      if (p.requiresPhoto && !hasPhoto) {
        return false;
      }
      return true;
    });
  };

  const handleMoveLayer = (idx: number, direction: -1 | 1) => {
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= activeLayerOrder.length) return;
    const next = [...activeLayerOrder];
    const [moved] = next.splice(idx, 1);
    next.splice(nextIdx, 0, moved);
    setElementOverrides((prev) => ({ ...prev, layerOrder: next }));
  };

  const handleRefreshPreview = async (opts?: {
    plan?: CreativeBrainCompositionPlan;
    elements?: Partial<CreativeBrainElementSelection>;
    family?: ContentStudioVisualFamily;
    ratio?: ArtistContentStudioAspectRatio;
    dest?: CreativeBrainPlatformDestination;
    palette?: Partial<{ primaryHex: string; secondaryHex: string; accentHex: string; canvasHex: string; inkHex: string }> | null;
    photo?: boolean;
  }) => {
    if (!selectedWorkspaceId || !selectedItem) return;
    setPreviewLoading(true);
    setProductionError(null);
    const chosenDest = opts?.dest || selectedPlatformDest;
    const chosenRatio = opts?.ratio || editRatio;
    const chosenFamily = opts?.family || editFamily;
    const chosenPhoto = opts?.photo !== undefined ? opts.photo : useApprovedPhoto;
    const chosenPalette = opts?.palette !== undefined ? opts.palette : paletteOverrides;
    const chosenElements = {
      ...(opts?.elements || elementOverrides),
      platformDestination: chosenDest,
      useApprovedPhoto: chosenPhoto,
    };
    try {
      const res = await api.contentStudio.adminV2.previewItemComposition(selectedWorkspaceId, selectedItem.id, {
        aspectRatio: chosenRatio,
        platformDestination: chosenDest,
        targetSquareSize: chosenDest === "master_cover_3000" && chosenRatio === "1:1" ? 3000 : undefined,
        visualFamily: chosenFamily,
        customHeadline: editTitle.trim(),
        customSubline: editConcept.trim(),
        customCta: editCta.trim(),
        useApprovedPhoto: chosenPhoto,
        compositionPlan: opts?.plan || selectedVariation || undefined,
        elementOverrides: chosenElements,
        paletteOverrides: chosenPalette || undefined,
      });
      setLivePreview({
        previewDataUri: res.previewDataUri,
        width: res.width,
        height: res.height,
        sha256: res.sha256,
        compositionPlan: res.compositionPlan,
        qcReport: res.qcReport,
      });
    } catch (err: any) {
      const msg = err?.message || "Could not refresh offline preview.";
      setProductionError(msg);
      onNotice?.({ type: "error", text: msg });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSaveCreativeDraft = async () => {
    if (!selectedWorkspaceId || !selectedItem) return;
    setSavingDraft(true);
    setProductionError(null);
    try {
      const basePlan = livePreview?.compositionPlan || selectedVariation || selectedItem.creativeBrainPlan;
      const draftPlan: CreativeBrainCompositionPlan = {
        id: basePlan?.id || `cbplan_draft_${Date.now().toString(36)}`,
        variationIndex: basePlan?.variationIndex || 1,
        title: basePlan?.title || `${editFamily.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} Draft`,
        rationale: basePlan?.rationale || "Saved composition draft from Creative Editor.",
        visualFamily: editFamily,
        aspectRatio: editRatio,
        identityState: creativeBrainContext?.identityState || "pending_identity",
        ...(creativeBrainContext?.approvedIdentityVersionId
          ? { approvedIdentityVersionId: creativeBrainContext.approvedIdentityVersionId }
          : {}),
        ...(creativeBrainContext?.approvedIdentityVersionNumber
          ? { approvedIdentityVersionNumber: creativeBrainContext.approvedIdentityVersionNumber }
          : {}),
        elements: {
          ...(basePlan?.elements || {}),
          ...elementOverrides,
          platformDestination: selectedPlatformDest,
          useApprovedPhoto,
        } as CreativeBrainElementSelection,
        palette: effectivePalette,
        diversityKey:
          basePlan?.diversityKey ||
          `${editFamily}:${elementOverrides.layoutStructureId || "split_editorial"}:${editRatio}`,
        ...(activeQcReport ? { qcSummary: activeQcReport } : {}),
      };
      const res = await api.contentStudio.adminV2.updateItem(selectedWorkspaceId, selectedItem.id, {
        visualFamily: editFamily,
        aspectRatios: [editRatio],
        creativeBrainPlan: draftPlan,
      });
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      onNotice?.({ type: "success", text: "Saved creative composition draft." });
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Failed to save composition draft." });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleGenerateVariations = async (nextSeedOffset?: number) => {
    if (!selectedWorkspaceId || !selectedItem) return;
    setGeneratingVariations(true);
    setProductionError(null);
    const seed = typeof nextSeedOffset === "number" ? nextSeedOffset : variationSeedOffset;
    try {
      const res = await api.contentStudio.adminV2.generateVariations(selectedWorkspaceId, selectedItem.id, {
        aspectRatio: editRatio,
        visualFamily: editFamily,
        customHeadline: editTitle.trim(),
        customSubline: editConcept.trim(),
        customCta: editCta.trim(),
        useApprovedPhoto,
        count: 4,
        seedOffset: seed,
      });
      setVariations(res.variations || []);
      if (res.variations?.[0]) {
        const first = res.variations[0];
        setSelectedVariationId(first.id);
        setElementOverrides({ ...first.elements, platformDestination: selectedPlatformDest, useApprovedPhoto });
        setPaletteOverrides(first.palette);
        setLivePreview(null);
      }
      setVariationSeedOffset((seed + 1) % 500);
      onNotice?.({
        type: "success",
        text: `Generated ${res.variations.length} distinct Creative Brain compositions offline ($0.00).`,
      });
    } catch (err: any) {
      const msg = err?.message || "Failed to generate composition variations.";
      setProductionError(msg);
      onNotice?.({ type: "error", text: msg });
    } finally {
      setGeneratingVariations(false);
    }
  };

  const handleRegenerateSingleVariation = async (slotIdx: number) => {
    if (!selectedWorkspaceId || !selectedItem) return;
    setRegeneratingSlotIdx(slotIdx);
    setProductionError(null);
    const nextSeed = variationSeedOffset + slotIdx + 1;
    try {
      const res = await api.contentStudio.adminV2.generateVariations(selectedWorkspaceId, selectedItem.id, {
        aspectRatio: editRatio,
        visualFamily: editFamily,
        customHeadline: editTitle.trim(),
        customSubline: editConcept.trim(),
        customCta: editCta.trim(),
        useApprovedPhoto,
        seedOffset: nextSeed,
        variationSlotIndex: slotIdx,
      });
      const replacement = res.variations?.[0];
      if (replacement) {
        setVariations((prev) => prev.map((v, i) => (i === slotIdx ? replacement : v)));
        setSelectedVariationId(replacement.id);
        setEditFamily(replacement.visualFamily);
        setElementOverrides({
          ...replacement.elements,
          platformDestination: selectedPlatformDest,
          useApprovedPhoto,
        });
        setPaletteOverrides(replacement.palette);
        setLivePreview(null);
      }
      setVariationSeedOffset((variationSeedOffset + 1) % 500);
    } catch (err: any) {
      const msg = err?.message || "Could not regenerate variation.";
      setProductionError(msg);
      onNotice?.({ type: "error", text: msg });
    } finally {
      setRegeneratingSlotIdx(null);
    }
  };

  const handleSaveAiConfig = async () => {
    setSavingAiConfig(true);
    try {
      const res = await api.contentStudio.adminV2.updateAiConfig(aiConfigForm);
      setAiConfigForm(res.aiConfig);
      onNotice?.({ type: "success", text: "Saved AI usage limits and Studio governance settings." });
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Could not update AI governance config." });
    } finally {
      setSavingAiConfig(false);
    }
  };

  const handleProduce = async (
    mode: "creative_brain_composition" | "smart_direction" | "secondary_template" | "ai_copy" | "ai_image",
    explicitPlan?: CreativeBrainCompositionPlan
  ) => {
    if (!selectedWorkspaceId || !selectedItem) return;
    setProducingMode(mode);
    setProductionError(null);
    const chosenPlan = explicitPlan || livePreview?.compositionPlan || selectedVariation || undefined;
    const chosenRatio = chosenPlan?.aspectRatio || editRatio;
    const targetSquareSize =
      selectedPlatformDest === "master_cover_3000" && chosenRatio === "1:1" ? 3000 : undefined;
    try {
      const res = await api.contentStudio.adminV2.produceItem(selectedWorkspaceId, selectedItem.id, {
        productionMethod: mode === "ai_copy" || mode === "ai_image" ? "AI_ASSISTED" : "SMART_TEMPLATE",
        mode,
        visualFamily: chosenPlan?.visualFamily || editFamily,
        aspectRatio: chosenRatio,
        platformDestination: selectedPlatformDest,
        targetSquareSize,
        templateKey: mode === "secondary_template" ? editTemplateKey || undefined : undefined,
        customHeadline: editTitle.trim(),
        customSubline: editConcept.trim(),
        customCta: editCta.trim(),
        artDirectionPrompt: artDirectionPrompt.trim() || undefined,
        revisionNote: selectedItemOpenRevisions[0]?.message,
        useApprovedPhoto,
        ...(mode === "creative_brain_composition"
          ? {
              compositionPlan: chosenPlan,
              elementOverrides: {
                ...elementOverrides,
                platformDestination: selectedPlatformDest,
                useApprovedPhoto,
              },
              paletteOverrides: paletteOverrides || undefined,
            }
          : {}),
      });
      await Promise.all([loadWorkspace(), loadOverview()]);
      onNotice?.({
        type: "success",
        text:
          mode === "ai_copy"
            ? "AI copy and concept updated."
            : mode === "ai_image"
            ? `Generated AI artwork draft (v${res.asset?.version || 1}).`
            : mode === "creative_brain_composition"
            ? `Rendered final design (${res.asset?.width || 1080}×${res.asset?.height || 1350}) offline.`
            : `Rendered ${editFamily.replace(/_/g, " ")} artwork (${chosenRatio}).`,
      });
    } catch (err: any) {
      const msg = err?.message || "Production run failed.";
      setProductionError(msg);
      await loadWorkspace();
      onNotice?.({ type: "error", text: msg });
    } finally {
      setProducingMode(null);
    }
  };

  const handleUploadDesignerArtwork = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedWorkspaceId || !selectedItem) return;
    setUploadingAsset(true);
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read selected file."));
        reader.readAsDataURL(file);
      });
      const res = await api.contentStudio.adminV2.uploadItemAsset(selectedWorkspaceId, selectedItem.id, {
        dataUri,
        aspectRatio: editRatio,
        notes: `Uploaded ${file.name}`,
      });
      await Promise.all([loadWorkspace(), loadOverview()]);
      onNotice?.({
        type: "success",
        text: `Uploaded designer artwork v${res.asset.version} (${res.asset.width}×${res.asset.height}).`,
      });
    } catch (err: any) {
      onNotice?.({ type: "error", text: err?.message || "Designer artwork upload failed." });
    } finally {
      setUploadingAsset(false);
    }
  };

  const handlePrepare30DayProgramme = async (targetWorkspaceId: string) => {
    setPreparingProgrammeWsId(targetWorkspaceId);
    try {
      const res = await api.contentStudio.adminV2.prepareWorkspaceProgramme(targetWorkspaceId, {
        postsPerWeek: 4,
      });
      await loadOverview();
      if (selectedWorkspaceId === targetWorkspaceId) {
        await loadWorkspace();
      }
      onNotice?.({
        type: "success",
        text: `Prepared rolling 30-day Presence programme (${res.weekPlansCount} weekly batches).`,
      });
    } catch (err: any) {
      onNotice?.({
        type: "error",
        text: err?.message || "Could not prepare 30-day Presence programme.",
      });
    } finally {
      setPreparingProgrammeWsId(null);
    }
  };

  const handleCorrectWorkspaceMemory = async (opts?: {
    supersedesMemoryId?: string;
    archiveOnly?: boolean;
    title?: string;
    content?: string;
  }) => {
    if (!selectedWorkspaceId) return;
    const text = (opts?.content ?? memoryRuleContent).trim();
    if (!opts?.archiveOnly && text.length < 4) {
      onNotice?.({ type: "error", text: "Enter a clear creative direction or memory rule first." });
      return;
    }
    setSavingMemoryOverride(true);
    try {
      await api.contentStudio.adminV2.correctWorkspaceMemory(selectedWorkspaceId, {
        title: (opts?.title ?? memoryRuleTitle).trim() || undefined,
        content: text || "Archived rule via Admin HQ",
        category: memoryRuleCategory,
        supersedesMemoryId: opts?.supersedesMemoryId,
        archiveOnly: opts?.archiveOnly,
      });
      if (!opts?.archiveOnly) {
        setMemoryRuleTitle("");
        setMemoryRuleContent("");
      }
      await loadOverview();
      onNotice?.({
        type: "success",
        text: opts?.archiveOnly
          ? "Archived outdated Creative Memory rule."
          : "Saved Admin Creative Memory override for future Presence plans.",
      });
    } catch (err: any) {
      onNotice?.({
        type: "error",
        text: err?.message || "Could not update workspace creative memory.",
      });
    } finally {
      setSavingMemoryOverride(false);
    }
  };

  const handleDeliverItem = async () => {
    if (!selectedWorkspaceId || !selectedItem) return;
    setDeliveringItem(true);
    setDeliverQcError(null);
    try {
      await api.contentStudio.adminV2.deliverItem(selectedWorkspaceId, selectedItem.id, {
        title: editTitle.trim() || undefined,
        conceptSummary: editConcept.trim() || undefined,
        captionDraft: editCaption.trim() || undefined,
        ctaText: editCta.trim() || undefined,
      });
      await Promise.all([loadWorkspace(), loadOverview()]);
      onNotice?.({ type: "success", text: "Passed 10-Point Quality Gate & delivered draft to artist." });
    } catch (err: any) {
      const gatePayload = err?.presenceQualityGate || err?.details?.presenceQualityGate || err?.details?.report;
      const failures = Array.isArray(gatePayload?.criticalFailures)
        ? gatePayload.criticalFailures
        : [];
      setDeliverQcError({
        itemId: selectedItem.id,
        failures,
        message: err?.message || "Blocked by 10-Point Presence Quality Gate.",
      });
      onNotice?.({ type: "error", text: err?.message || "Could not deliver draft to artist." });
    } finally {
      setDeliveringItem(false);
    }
  };

  const queueTabCount = selectedWorkspaceId
    ? unstartedRequests.length + activeQueueItems.length
    : totals
    ? totals.submittedRequests + totals.inProduction + totals.revisionRequested + totals.awaitingArtistReview + totals.ideas
    : 0;

  const deliveryTabCount = selectedWorkspaceId
    ? deliveryItems.length
    : totals
    ? totals.awaitingArtistReview + totals.approved + totals.readyToPublish + totals.published + totals.archived
    : 0;

  const renderAssetPreviews = (itemAssets: ArtistContentAssetRecord[]) => {
    if (itemAssets.length === 0) return null;
    return (
      <div className="space-y-2.5 pt-2">
        <div className="text-xs font-medium text-white/60 tabular-nums">
          Produced formats ({itemAssets.length})
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {itemAssets.map((a) => (
            <div key={a.id} className="rounded-lg border border-white/[0.08] bg-[#111115] overflow-hidden">
              <div className="aspect-square bg-black/50 flex items-center justify-center">
                {adminAssetUrls[a.id] ? (
                  <img
                    src={adminAssetUrls[a.id]}
                    alt={`Asset v${a.version}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-white/25" />
                )}
              </div>
              <div className="px-2.5 py-2 space-y-0.5 border-t border-white/[0.06]">
                <div className="text-[11px] font-medium text-white/85 tabular-nums truncate">
                  v{a.version} · {a.aspectRatio}
                  {a.width && a.height ? ` · ${a.width}×${a.height}` : ""}
                </div>
                <div className="text-[11px] text-white/45 truncate">
                  {a.source.replace(/_/g, " ")} · {a.artistVisible ? "Delivered" : "Private draft"}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderPrimaryItemAction = (item: ArtistContentItemRecord, context: "queue" | "delivery") => {
    if (item.status === "revision_requested") {
      return (
        <button
          type="button"
          disabled={deliveringItem}
          onClick={() => void handleDeliverItem()}
          className={primaryBtnClass}
        >
          <Send className="w-3.5 h-3.5" />
          <span>{deliveringItem ? "Delivering…" : "Deliver Revision"}</span>
        </button>
      );
    }
    if (item.status === "in_production" || item.status === "idea") {
      return (
        <button
          type="button"
          disabled={deliveringItem}
          onClick={() => void handleDeliverItem()}
          className={primaryBtnClass}
        >
          <Send className="w-3.5 h-3.5" />
          <span>{deliveringItem ? "Delivering…" : "Deliver Draft to Artist"}</span>
        </button>
      );
    }
    if (item.status === "awaiting_artist_review") {
      return (
        <button
          type="button"
          disabled={deliveringItem}
          onClick={() => void handleDeliverItem()}
          className={secondaryBtnClass}
        >
          <Send className="w-3.5 h-3.5" />
          <span>{deliveringItem ? "Delivering…" : "Re-deliver Draft"}</span>
        </button>
      );
    }
    if (context === "queue") {
      return (
        <button
          type="button"
          onClick={() => {
            setSelectedItemId(item.id);
            setActiveTab("delivery");
          }}
          className={secondaryBtnClass}
        >
          <span>Open in Content &amp; Delivery</span>
        </button>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-2">
        {(item.status === "approved" || item.status === "ready_to_publish") && (
          <button
            type="button"
            disabled={deliveringItem}
            onClick={() => void handleDeliverItem()}
            className={secondaryBtnClass}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{deliveringItem ? "Delivering…" : "Re-deliver Update"}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setSelectedItemId(item.id);
            setSelectedRequestId(null);
            setActiveTab("queue");
          }}
          className={secondaryBtnClass}
        >
          <span>Edit in Queue</span>
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="Content Studio Production"
      className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] text-white overflow-hidden"
    >
      {/* Minimal Header */}
      <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-[15px] font-semibold tracking-tight text-white">
            Content Studio Production
          </h3>
          <p className="text-xs text-white/50 truncate tabular-nums">
            {selectedWorkspaceId && artistDna
              ? `${artistDna.artistName}${artistDna.primaryGenre ? ` · ${artistDna.primaryGenre}` : ""} · ${approvedPhotosCount} approved photo${approvedPhotosCount === 1 ? "" : "s"} · ${artistDna.catalogTitles.length} catalog title${artistDna.catalogTitles.length === 1 ? "" : "s"}`
              : selectedWorkspaceId
              ? selectedWorkspaceName || selectedWorkspaceId
              : totals
              ? `All workspaces · ${totals.submittedRequests} new request${totals.submittedRequests === 1 ? "" : "s"} · ${totals.inProduction} in production · ${totals.openRevisions} open revision${totals.openRevisions === 1 ? "" : "s"}`
              : "All workspaces"}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-white/40 hidden sm:inline">
            {aiConfigured ? "AI live" : "AI fallback active"}
          </span>
          <button
            type="button"
            onClick={() => {
              void loadOverview();
              void loadWorkspace();
            }}
            disabled={overviewLoading || workspaceLoading}
            className={secondaryBtnClass}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading || workspaceLoading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Exactly Three Primary Navigation Sections */}
      <nav
        aria-label="Content Studio Production sections"
        className="px-5 border-b border-white/[0.08] flex items-center gap-6 overflow-x-auto"
      >
        {(
          [
            { id: "queue", label: "Production Queue", count: queueTabCount },
            { id: "delivery", label: "Content & Delivery", count: deliveryTabCount },
            { id: "performance", label: "Performance & Usage" },
          ] as Array<{ id: PrimaryTab; label: string; count?: number }>
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 inline-flex items-center gap-2 ${
                isActive
                  ? "border-[#FF1E1E] text-white"
                  : "border-transparent text-white/50 hover:text-white/85"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span className={`text-xs tabular-nums ${isActive ? "text-white/75" : "text-white/35"}`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Error / Loading States */}
      {selectedWorkspaceId && workspaceError ? (
        <div className="m-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{workspaceError}</span>
        </div>
      ) : selectedWorkspaceId && workspaceLoading ? (
        <div className="px-5 py-10 text-xs text-white/50">Loading workspace production queue…</div>
      ) : (
        <>
          {/* SECTION A: PRODUCTION QUEUE */}
          {activeTab === "queue" && (
            <>
              {!selectedWorkspaceId ? (
                <div className="px-5 py-6 space-y-6">
                  <p className="text-sm text-white/60">
                    Select an artist workspace above to triage incoming requests, manage briefs, produce artwork, and review 30-day Artist Presence plans.
                  </p>
                  {totals && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 border-y border-white/[0.08] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
                      {[
                        { label: "New Requests", value: totals.submittedRequests },
                        { label: "In Production", value: totals.inProduction },
                        { label: "Open Revisions", value: totals.openRevisions },
                        { label: "Awaiting Review", value: totals.awaitingArtistReview },
                        { label: "Pending Briefs", value: totals.ideas },
                      ].map((row) => (
                        <div key={row.label} className="px-4 py-3.5 first:pl-0 sm:first:pl-0">
                          <div className="text-xs text-white/45">{row.label}</div>
                          <div className="text-xl font-semibold text-white tabular-nums mt-0.5">{row.value}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Admin HQ Artist Presence Operations */}
                  {presenceOverview && (
                    <div className="space-y-5 pt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#FF1E1E]" />
                            <span>Artist Presence Studio Operations</span>
                          </h4>
                          <p className="text-xs text-white/45 mt-0.5">
                            {presenceOverview.artistsWithActiveProgrammeCount} active 30-day programmes ·{" "}
                            {presenceOverview.artistsWithoutActiveProgrammeCount} without active programme ·{" "}
                            {presenceOverview.activeQueueLoad ?? 0} active queue items ·{" "}
                            {presenceOverview.qcBlockersQueue.length} quality gate blocker(s)
                            {(presenceOverview.failedGenerationJobsCount ?? 0) > 0
                              ? ` · ${presenceOverview.failedGenerationJobsCount} failed job(s)`
                              : ""}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono text-white/40">
                          {presenceOverview.schedulerStatus.backgroundCronActive
                            ? "Background scheduler active"
                            : "Manual / workspace bootstrap"}
                        </span>
                      </div>

                      {/* Full Pipeline Breakdown */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {[
                          { label: "Incoming", value: presenceOverview.incomingRequestsCount ?? 0, tone: "text-[#FF6B6B]" },
                          { label: "Under Review", value: presenceOverview.awaitingReviewRequestsCount ?? 0, tone: "text-indigo-300" },
                          { label: "Awaiting Info", value: presenceOverview.awaitingInfoRequestsCount ?? 0, tone: "text-amber-300" },
                          { label: "In Production", value: presenceOverview.activeProductionCount ?? 0, tone: "text-sky-300" },
                          { label: "Quality Review", value: presenceOverview.qualityReviewCount ?? 0, tone: "text-sky-200" },
                          { label: "Awaiting Approval", value: presenceOverview.pendingArtistApprovalsCount ?? 0, tone: "text-indigo-200" },
                          { label: "Revisions", value: presenceOverview.revisionsRequestedCount ?? 0, tone: "text-amber-300" },
                          { label: "Delivered", value: presenceOverview.deliveredCount ?? 0, tone: "text-emerald-400" },
                          { label: "Cancelled", value: presenceOverview.cancelledRequestsCount ?? 0, tone: "text-red-400" },
                          { label: "Failed Jobs", value: presenceOverview.failedGenerationJobsCount ?? 0, tone: (presenceOverview.failedGenerationJobsCount ?? 0) > 0 ? "text-red-400" : "text-white/60" },
                        ].map((m) => (
                          <div
                            key={m.label}
                            className="rounded-lg border border-white/[0.08] bg-[#111115] px-3 py-2.5"
                          >
                            <div className="text-[11px] text-white/45 truncate">{m.label}</div>
                            <div className={`text-lg font-semibold tabular-nums mt-0.5 ${m.tone}`}>
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Artists without active programme */}
                        <div className="rounded-lg border border-white/[0.08] bg-[#111115] p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-white">
                              Artists Without Active Programme ({presenceOverview.artistsWithoutActiveProgrammeCount})
                            </span>
                            <span className="text-[11px] text-white/40">Actionable onboarding</span>
                          </div>
                          {presenceOverview.artistsWithoutActiveProgramme.length === 0 ? (
                            <p className="text-xs text-emerald-400">
                              All active artist workspaces currently have an active Presence programme.
                            </p>
                          ) : (
                            <div className="divide-y divide-white/[0.06] max-h-60 overflow-y-auto">
                              {presenceOverview.artistsWithoutActiveProgramme.map((w) => (
                                <div key={w.workspaceId} className="py-2.5 flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium text-white truncate">{w.artistName}</div>
                                    <div className="text-[11px] text-white/45">
                                      Readiness: {w.readinessTier.replace(/_/g, " ")} ·{" "}
                                      {w.hasApprovedIdentity ? "Identity approved" : "DNA fallback"}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={preparingProgrammeWsId === w.workspaceId}
                                    onClick={() => void handlePrepare30DayProgramme(w.workspaceId)}
                                    className={secondaryBtnClass}
                                  >
                                    {preparingProgrammeWsId === w.workspaceId ? "Preparing…" : "Prepare 30-Day Programme"}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* 10-Point Quality Gate blockers */}
                        <div className="rounded-lg border border-white/[0.08] bg-[#111115] p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-white">
                              10-Point Quality Gate Blockers ({presenceOverview.qcBlockersQueue.length})
                            </span>
                            <span className="text-[11px] text-white/40">Pre-delivery safety checks</span>
                          </div>
                          {presenceOverview.qcBlockersQueue.length === 0 ? (
                            <p className="text-xs text-white/45">
                              No deliverables currently blocked by quality gate checks.
                            </p>
                          ) : (
                            <div className="divide-y divide-white/[0.06] max-h-60 overflow-y-auto">
                              {presenceOverview.qcBlockersQueue.map((b) => (
                                <div key={b.itemId} className="py-2.5 space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-medium text-amber-300 truncate">
                                      {b.artistName} — {b.title}
                                    </span>
                                    <span className="text-[11px] font-mono text-red-400 shrink-0">
                                      {b.blockersCount} blocker(s)
                                    </span>
                                  </div>
                                  {b.criticalFailures.slice(0, 2).map((cf, i) => (
                                    <div key={i} className="text-[11px] text-white/55 truncate">
                                      · {cf}
                                    </div>
                                  ))}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Failed Generation Jobs Queue */}
                      <div className="rounded-lg border border-white/[0.08] bg-[#111115] p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                            Failed Generation Jobs ({presenceOverview.failedJobsQueue?.length ?? 0})
                          </span>
                          <span className="text-[11px] text-white/40">
                            Select the artist workspace above to inspect &amp; retry
                          </span>
                        </div>
                        {!presenceOverview.failedJobsQueue || presenceOverview.failedJobsQueue.length === 0 ? (
                          <p className="text-xs text-white/45">
                            No failed generation jobs recorded across active artist workspaces.
                          </p>
                        ) : (
                          <div className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto">
                            {presenceOverview.failedJobsQueue.map((job) => (
                              <div key={job.jobId} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="font-medium text-red-300 truncate">
                                    {job.artistName} — {job.title}
                                  </div>
                                  <div className="text-[11px] text-white/55">
                                    {job.errorCode ? <span className="font-mono text-white/70 mr-1.5">{job.errorCode}</span> : null}
                                    {job.errorMessage || "Generation failed during production render."}
                                  </div>
                                </div>
                                <div className="text-[11px] text-white/40 font-mono shrink-0">
                                  {formatDateTime(job.occurredAt)}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Active Rolling 30-Day Programmes */}
                      {presenceOverview.activeProgrammesSummary.length > 0 && (
                        <div className="rounded-lg border border-white/[0.08] bg-[#111115] p-4 space-y-2.5">
                          <div className="text-xs font-semibold text-white">
                            Active Rolling 30-Day Programmes ({presenceOverview.activeProgrammesSummary.length})
                          </div>
                          <div className="divide-y divide-white/[0.06]">
                            {presenceOverview.activeProgrammesSummary.slice(0, 8).map((p) => (
                              <div key={p.programmeId} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="font-medium text-white/90">{p.artistName}</div>
                                <div className="text-[11px] text-white/55 tabular-nums flex flex-wrap items-center gap-3">
                                  <span>{p.weekPlansCount} wks</span>
                                  <span>{p.acceptedSlots}/{p.totalSlots} slots accepted</span>
                                  <span>{p.pendingArtistApprovals} awaiting approval</span>
                                  <span>{p.learnedRulesCount} learned rules</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-white/[0.08]">
                    {/* Left Queue List */}
                    <div className="lg:col-span-4 flex flex-col border-b lg:border-b-0 border-white/[0.08]">
                      {/* Compact Queue Filters */}
                      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center gap-3 overflow-x-auto">
                        {(
                          [
                            { id: "all", label: "All" },
                            { id: "requests", label: "Requests" },
                            { id: "revisions", label: "Revisions" },
                            { id: "in_production", label: "In Production" },
                            { id: "review", label: "Review" },
                            { id: "ideas", label: "Briefs" },
                          ] as Array<{ id: QueueFilter; label: string }>
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setQueueFilter(f.id)}
                            className={`text-xs whitespace-nowrap pb-1 border-b transition-colors cursor-pointer shrink-0 ${
                              queueFilter === f.id
                                ? "text-white font-medium border-white"
                                : "text-white/45 hover:text-white/80 border-transparent"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {/* Scannable Unified List */}
                      {queueEntries.length === 0 ? (
                        <div className="px-5 py-8 text-xs text-white/45">
                          No items match this queue view.
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.06] max-h-[640px] overflow-y-auto">
                          {queueEntries.map((entry) => {
                            const isSelected =
                              entry.kind === "request"
                                ? selectedRequestId === entry.id && !selectedItemId
                                : selectedItemId === entry.id;

                            if (entry.kind === "request") {
                              const req = entry.request;
                              return (
                                <button
                                  key={`req-${req.id}`}
                                  type="button"
                                  onClick={() => {
                                    setSelectedRequestId(req.id);
                                    setSelectedItemId(null);
                                  }}
                                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/30 ${
                                    isSelected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="text-[13px] font-medium text-white truncate">
                                      {req.title}
                                    </span>
                                    <span className="text-[11px] text-white/35 tabular-nums shrink-0">
                                      {formatDateShort(req.updatedAt)}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-white/45">
                                    <span className={statusToneClass(req.status)}>
                                      {req.linkedContentItemId && req.status === "in_production"
                                        ? "In Production"
                                        : req.artistStatusLabel || formatStatus(req.status)}
                                    </span>
                                    {req.referenceCode && (
                                      <>
                                        <span>·</span>
                                        <span className="font-mono text-[10px] text-white/50">{req.referenceCode}</span>
                                      </>
                                    )}
                                    {req.submissionTypeLabel && (
                                      <>
                                        <span>·</span>
                                        <span className="truncate">{req.submissionTypeLabel}</span>
                                      </>
                                    )}
                                  </div>
                                </button>
                              );
                            }

                            const { item, openRevisions } = entry;
                            return (
                              <button
                                key={`item-${item.id}`}
                                type="button"
                                onClick={() => {
                                  setSelectedItemId(item.id);
                                  setSelectedRequestId(null);
                                }}
                                className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/30 ${
                                  isSelected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-[13px] font-medium text-white truncate">
                                    {item.title}
                                  </span>
                                  <span className="text-[11px] text-white/35 tabular-nums shrink-0">
                                    {formatDateShort(item.updatedAt)}
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center gap-2 text-xs text-white/45">
                                  <span className={statusToneClass(item.status)}>{formatStatus(item.status)}</span>
                                  <span>·</span>
                                  <span className="truncate">{formatMethod(item.productionMethod)}</span>
                                  {openRevisions > 0 && (
                                    <>
                                      <span>·</span>
                                      <span className="text-amber-300 tabular-nums shrink-0">
                                        {openRevisions} open rev
                                      </span>
                                    </>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Right Selected Workspace Detail */}
                    <div className="lg:col-span-8 p-5">
                      {selectedRequest && !selectedItem ? (
                        <div className="space-y-5">
                          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className={`font-medium ${statusToneClass(selectedRequest.status)}`}>
                                  {selectedRequest.artistStatusLabel || formatStatus(selectedRequest.status)}
                                </span>
                                {selectedRequest.referenceCode && (
                                  <span className="font-mono text-[11px] text-white/60 bg-white/[0.06] px-1.5 py-0.5 rounded">
                                    {selectedRequest.referenceCode}
                                  </span>
                                )}
                                {selectedRequest.submissionTypeLabel && (
                                  <span className="text-white/55">· {selectedRequest.submissionTypeLabel}</span>
                                )}
                                <span className="text-white/40 font-normal">
                                  · {selectedRequest.likenessConsentGranted ? "Photo consent granted" : "Typographic / No photo"}
                                </span>
                              </div>
                              <h4 className="text-base font-semibold text-white">{selectedRequest.title}</h4>
                              <div className="text-xs text-white/45 tabular-nums">
                                Submitted {formatDateTime(selectedRequest.createdAt)}
                                {selectedRequest.deadlineDate
                                  ? ` · Deadline ${selectedRequest.deadlineDate}`
                                  : selectedRequest.desiredPublishDate
                                  ? ` · Target ${selectedRequest.desiredPublishDate}`
                                  : ""}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={startingReqId === selectedRequest.id}
                              onClick={() => void handleStartProduction(selectedRequest.id)}
                              className={primaryBtnClass}
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>
                                {selectedRequest.linkedContentItemId
                                  ? "Open Draft"
                                  : startingReqId === selectedRequest.id
                                  ? "Starting…"
                                  : "Start Production"}
                              </span>
                            </button>
                          </div>

                          {/* Request Triage Controls */}
                          <div className="space-y-2.5 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-white/60 uppercase tracking-wide">
                                Request Triage
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                {selectedRequest.status !== "in_review" && selectedRequest.status !== "cancelled" && (
                                  <button
                                    type="button"
                                    disabled={triageSaving}
                                    onClick={() => void handleUpdateRequestStatus(selectedRequest.id, "in_review")}
                                    className={secondaryBtnClass}
                                  >
                                    Under Review
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={triageSaving}
                                  onClick={() => setShowAwaitingInfoForm((v) => !v)}
                                  className={secondaryBtnClass}
                                >
                                  Request Info
                                </button>
                                {selectedRequest.status !== "quality_review" && selectedRequest.status !== "cancelled" && (
                                  <button
                                    type="button"
                                    disabled={triageSaving}
                                    onClick={() => void handleUpdateRequestStatus(selectedRequest.id, "quality_review")}
                                    className={secondaryBtnClass}
                                  >
                                    Quality Review
                                  </button>
                                )}
                                {selectedRequest.status !== "cancelled" && (
                                  <button
                                    type="button"
                                    disabled={triageSaving}
                                    onClick={() =>
                                      void handleUpdateRequestStatus(selectedRequest.id, "cancelled", {
                                        note: "Cancelled by Creative Department.",
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-md border border-red-500/30 text-xs font-medium text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </div>

                            {showAwaitingInfoForm && (
                              <div className="pt-2 space-y-2 border-t border-white/[0.06]">
                                <label className="block text-xs text-white/70">
                                  What information do you need from the artist?
                                </label>
                                <textarea
                                  rows={2}
                                  value={awaitingInfoDraft}
                                  onChange={(e) => setAwaitingInfoDraft(e.target.value)}
                                  placeholder="e.g., Please upload a clear portrait photo or share the exact event date."
                                  className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/35"
                                />
                                <input
                                  type="text"
                                  value={triageNoteDraft}
                                  onChange={(e) => setTriageNoteDraft(e.target.value)}
                                  placeholder="Optional internal status note"
                                  className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/35"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={triageSaving || !awaitingInfoDraft.trim()}
                                    onClick={() =>
                                      void handleUpdateRequestStatus(selectedRequest.id, "awaiting_information", {
                                        awaitingInfoPrompt: awaitingInfoDraft,
                                        note: triageNoteDraft || awaitingInfoDraft,
                                      })
                                    }
                                    className={primaryBtnClass}
                                  >
                                    Send Info Request
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setShowAwaitingInfoForm(false)}
                                    className={secondaryBtnClass}
                                  >
                                    Close
                                  </button>
                                </div>
                              </div>
                            )}

                            {selectedRequest.awaitingInfoPrompt && (
                              <div className="rounded-md border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                                <span className="font-semibold">Awaiting from artist:</span>{" "}
                                {selectedRequest.awaitingInfoPrompt}
                              </div>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-xs font-medium text-white/55">Artist Brief</div>
                            <p className="text-sm text-white/90 leading-relaxed whitespace-pre-wrap">
                              {selectedRequest.artistPrompt}
                            </p>
                          </div>

                          {(selectedRequest.optionalMusicReference ||
                            selectedRequest.deadlineDate ||
                            selectedRequest.additionalInstructions) && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/[0.08] text-xs">
                              {selectedRequest.optionalMusicReference && (
                                <div>
                                  <div className="text-white/45 mb-0.5">Song / Music Reference</div>
                                  <div className="text-white/90">{selectedRequest.optionalMusicReference}</div>
                                </div>
                              )}
                              {selectedRequest.deadlineDate && (
                                <div>
                                  <div className="text-white/45 mb-0.5">Requested Deadline</div>
                                  <div className="text-white/90 tabular-nums">{selectedRequest.deadlineDate}</div>
                                </div>
                              )}
                              {selectedRequest.additionalInstructions && (
                                <div className="sm:col-span-2">
                                  <div className="text-white/45 mb-0.5">Additional Instructions</div>
                                  <p className="text-white/80 leading-relaxed whitespace-pre-wrap">
                                    {selectedRequest.additionalInstructions}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          {selectedRequest.referenceAttachments && selectedRequest.referenceAttachments.length > 0 && (
                            <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                              <div className="text-xs font-medium text-white/55 flex items-center gap-1.5">
                                <ImageIcon className="w-3.5 h-3.5" />
                                Reference Photos ({selectedRequest.referenceAttachments.length})
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                {selectedRequest.referenceAttachments.map((att) => {
                                  const url = requestAttachmentUrls[`${selectedRequest.id}:${att.id}`];
                                  return (
                                    <div
                                      key={att.id}
                                      className="rounded-md border border-white/[0.08] bg-black/30 overflow-hidden"
                                    >
                                      <div className="aspect-square bg-white/[0.03] flex items-center justify-center overflow-hidden">
                                        {url ? (
                                          <img
                                            src={url}
                                            alt={att.fileName}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <span className="text-[11px] text-white/35">Loading…</span>
                                        )}
                                      </div>
                                      <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] text-white/60">
                                        <span className="truncate">{att.fileName}</span>
                                        {url && (
                                          <a
                                            href={url}
                                            download={att.fileName}
                                            className="text-white/80 hover:text-white shrink-0"
                                            title="Download reference photo"
                                          >
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {selectedRequest.structuredBrief && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/[0.08] text-xs">
                              <div>
                                <div className="text-white/45 mb-1">Objective &amp; Pillar</div>
                                <div className="text-white/90">
                                  {selectedRequest.structuredBrief.objectiveLabel} · {selectedRequest.structuredBrief.pillarLabel}
                                </div>
                              </div>
                              <div>
                                <div className="text-white/45 mb-1">Visual Direction &amp; Format</div>
                                <div className="text-white/90">
                                  {selectedRequest.structuredBrief.visualFamily.replace(/_/g, " ")} ·{" "}
                                  {selectedRequest.structuredBrief.targetAspectRatio}
                                </div>
                              </div>
                              <div className="sm:col-span-2">
                                <div className="text-white/45 mb-1">Creative Concept</div>
                                <p className="text-white/85 leading-relaxed">
                                  {selectedRequest.structuredBrief.creativeConcept}
                                </p>
                              </div>
                              {selectedRequest.structuredBrief.captionDraft && (
                                <div className="sm:col-span-2">
                                  <div className="text-white/45 mb-1">Initial Caption Direction</div>
                                  <p className="text-white/80 leading-relaxed whitespace-pre-wrap">
                                    {selectedRequest.structuredBrief.captionDraft}
                                  </p>
                                </div>
                              )}
                              {selectedRequest.structuredBrief.requiredArtistMaterials.length > 0 && (
                                <div className="sm:col-span-2">
                                  <div className="text-white/45 mb-1">Required Materials</div>
                                  <p className="text-white/75">
                                    {selectedRequest.structuredBrief.requiredArtistMaterials.join(" · ")}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          {selectedRequest.statusHistory && selectedRequest.statusHistory.length > 0 && (
                            <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                              <div className="text-xs font-medium text-white/55">Status History</div>
                              <div className="space-y-1.5">
                                {[...selectedRequest.statusHistory].reverse().map((ev, idx) => (
                                  <div
                                    key={`${ev.at}-${idx}`}
                                    className="flex flex-wrap items-baseline justify-between gap-2 text-xs py-1 border-b border-white/[0.04] last:border-b-0"
                                  >
                                    <div className="min-w-0">
                                      <span className={`font-medium ${statusToneClass(ev.status)}`}>
                                        {ev.label || formatStatus(ev.status)}
                                      </span>
                                      {ev.note && <span className="text-white/60"> — {ev.note}</span>}
                                    </div>
                                    <span className="text-[11px] font-mono text-white/40 shrink-0">
                                      {formatDateTime(ev.at)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : !selectedItem ? (
                        <div className="py-10 text-sm text-white/45">
                          Select a request or item from the queue to view its brief, edit copy, produce artwork, or deliver to the artist.
                        </div>
                      ) : (
                        <div className="space-y-5">
                          {/* Item Header & Context-Sensitive Primary Action */}
                          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className={`font-medium ${statusToneClass(selectedItem.status)}`}>
                                  {formatStatus(selectedItem.status)}
                                </span>
                                <span className="text-white/30">·</span>
                                <span className="text-white/50">
                                  {selectedItem.artistVisible ? "Visible to artist" : "Private in production"}
                                </span>
                                {selectedItem.scheduledPublishDate && (
                                  <>
                                    <span className="text-white/30">·</span>
                                    <span className="text-white/50 tabular-nums">
                                      Target {selectedItem.scheduledPublishDate}
                                    </span>
                                  </>
                                )}
                              </div>
                              <h4 className="text-base font-semibold text-white">{selectedItem.title}</h4>
                            </div>
                            {renderPrimaryItemAction(selectedItem, "queue")}
                          </div>

                          {/* 10-Point Presence Quality Gate Block / Status */}
                          {(deliverQcError?.itemId === selectedItem.id || selectedItem.presenceQualityGate) && (() => {
                            const gate = selectedItem.presenceQualityGate;
                            const isBlocked = deliverQcError?.itemId === selectedItem.id;
                            return (
                              <div
                                className={`rounded-lg border px-4 py-3 space-y-1.5 ${
                                  isBlocked || gate?.passed === false
                                    ? "border-red-500/35 bg-red-500/[0.08]"
                                    : "border-emerald-500/25 bg-emerald-500/[0.06]"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                                  <span className={isBlocked || gate?.passed === false ? "text-red-200" : "text-emerald-300"}>
                                    {isBlocked
                                      ? deliverQcError.message
                                      : `10-Point Presence Quality Gate: ${gate?.summary} (${gate?.overallScore}/100)`}
                                  </span>
                                </div>
                                {isBlocked && deliverQcError.failures.length > 0 && (
                                  <ul className="space-y-0.5 text-[11px] text-red-200/85">
                                    {deliverQcError.failures.map((f, idx) => (
                                      <li key={idx}>· {f}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            );
                          })()}

                          {/* Open Artist Revision Feedback */}
                          {selectedItemOpenRevisions.length > 0 && (
                            <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 space-y-1.5">
                              <div className="text-xs font-medium text-amber-300">
                                Open artist feedback ({selectedItemOpenRevisions.length})
                              </div>
                              {selectedItemOpenRevisions.map((r) => (
                                <p key={r.id} className="text-xs text-amber-100/90 leading-relaxed">
                                  {r.message}
                                </p>
                              ))}
                            </div>
                          )}

                          {/* Core Production Controls */}
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div>
                                <label className="text-xs text-white/50 block mb-1.5">Production Method</label>
                                <select
                                  value={editMethod}
                                  onChange={(e) => setEditMethod(e.target.value as ContentStudioProductionMethod)}
                                  className={inputBaseClass}
                                >
                                  {PRODUCTION_METHODS.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="text-xs text-white/50 block mb-1.5">Visual Direction</label>
                                <select
                                  value={editFamily}
                                  onChange={(e) => setEditFamily(e.target.value as ContentStudioVisualFamily)}
                                  className={inputBaseClass}
                                >
                                  {VISUAL_FAMILY_OPTIONS.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="text-xs text-white/50 block mb-1.5">Aspect Ratio</label>
                                <select
                                  value={editRatio}
                                  onChange={(e) => setEditRatio(e.target.value as ArtistContentStudioAspectRatio)}
                                  className={inputBaseClass}
                                >
                                  {ASPECT_OPTIONS.map((r) => (
                                    <option key={r} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-xs text-white/50 block mb-1.5">Headline / Title</label>
                                <input
                                  type="text"
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  className={inputBaseClass}
                                />
                              </div>
                              <div>
                                <label className="text-xs text-white/50 block mb-1.5">Call to Action</label>
                                <input
                                  type="text"
                                  value={editCta}
                                  onChange={(e) => setEditCta(e.target.value)}
                                  className={inputBaseClass}
                                />
                              </div>
                            </div>

                            <div>
                              <label className="text-xs text-white/50 block mb-1.5">Creative Concept</label>
                              <textarea
                                rows={2}
                                value={editConcept}
                                onChange={(e) => setEditConcept(e.target.value)}
                                className={inputBaseClass}
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs text-white/50">Caption Draft</label>
                                <span className="text-[11px] text-white/35 tabular-nums">
                                  {editCaption.length} chars
                                </span>
                              </div>
                              <textarea
                                rows={3}
                                value={editCaption}
                                onChange={(e) => setEditCaption(e.target.value)}
                                className={inputBaseClass}
                              />
                            </div>

                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={savingItem}
                                onClick={() => void handleSaveItemEdits()}
                                className={secondaryBtnClass}
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{savingItem ? "Saving…" : "Save Changes"}</span>
                              </button>
                            </div>
                          </div>

                          {/* KeedoHub Creative Brain Studio (Template-First Offline Editor + QC) */}
                          <div className="rounded-lg border border-white/[0.08] bg-[#111115] p-4 space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white">
                                  <span>KeedoHub Creative Brain</span>
                                  <span className="text-[11px] font-normal text-white/45">
                                    · Template-First Offline Engine
                                  </span>
                                  {creativeBrainContext && (
                                    <span
                                      className={`text-[11px] font-medium ${
                                        creativeBrainContext.identityState === "approved"
                                          ? "text-emerald-400"
                                          : "text-amber-300"
                                      }`}
                                    >
                                      ·{" "}
                                      {creativeBrainContext.identityState === "approved"
                                        ? `Approved Identity v${creativeBrainContext.approvedIdentityVersionNumber || 1}${
                                            creativeBrainContext.approvedIdentityDirectionName
                                              ? ` (${creativeBrainContext.approvedIdentityDirectionName})`
                                              : ""
                                          }`
                                        : "Identity Pending Artist Approval — Organic Artist DNA Active"}
                                    </span>
                                  )}
                                </div>
                                {creativeBrainContext && (
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/45">
                                    <span>Active Palette:</span>
                                    {[
                                      effectivePalette.primaryHex,
                                      effectivePalette.secondaryHex,
                                      effectivePalette.accentHex,
                                      effectivePalette.canvasHex,
                                    ].map((hex, idx) => (
                                      <span
                                        key={`${hex}-${idx}`}
                                        title={hex}
                                        className="inline-block w-3 h-3 rounded-sm border border-white/20"
                                        style={{ backgroundColor: hex }}
                                      />
                                    ))}
                                    <span className="truncate">{creativeBrainContext.typographyPreference.headingFont}</span>
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={previewLoading || Boolean(producingMode)}
                                  onClick={() => void handleRefreshPreview()}
                                  className={secondaryBtnClass}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{previewLoading ? "Previewing…" : "Refresh Preview"}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={savingDraft || Boolean(producingMode)}
                                  onClick={() => void handleSaveCreativeDraft()}
                                  className={secondaryBtnClass}
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>{savingDraft ? "Saving…" : "Save Draft"}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={generatingVariations || Boolean(producingMode)}
                                  onClick={() => void handleGenerateVariations()}
                                  className={secondaryBtnClass}
                                >
                                  <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />
                                  <span>
                                    {generatingVariations
                                      ? "Composing…"
                                      : variations.length > 0
                                      ? "Shuffle 4"
                                      : "Generate 4 Variations"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(producingMode)}
                                  onClick={() => void handleProduce("creative_brain_composition")}
                                  className={primaryBtnClass}
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>
                                    {producingMode === "creative_brain_composition"
                                      ? "Rendering…"
                                      : isMaster3000
                                      ? "Render 3000×3000 Master"
                                      : "Render Final Design"}
                                  </span>
                                </button>
                              </div>
                            </div>

                            {productionError && (
                              <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-xs text-amber-200 flex items-start gap-2">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                                <span>
                                  {productionError} — Template Brain offline rendering remains available.
                                </span>
                              </div>
                            )}

                            {/* Platform Destination & Photo Visibility Strip */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-white/[0.06] items-end">
                              <div className="sm:col-span-5">
                                <label className="text-[11px] text-white/45 block mb-1">
                                  Output Format &amp; Destination
                                </label>
                                <select
                                  value={selectedPlatformDest}
                                  onChange={(e) => {
                                    const nextDest = e.target.value as CreativeBrainPlatformDestination;
                                    const found = platformDestinations.find((d) => d.id === nextDest);
                                    setSelectedPlatformDest(nextDest);
                                    if (found) setEditRatio(found.aspectRatio);
                                    setElementOverrides((prev) => ({ ...prev, platformDestination: nextDest }));
                                  }}
                                  className={inputBaseClass}
                                >
                                  {(platformDestinations.length > 0
                                    ? platformDestinations
                                    : [
                                        { id: "instagram_square", label: "Instagram Square (1:1)", aspectRatio: "1:1" },
                                        { id: "instagram_portrait", label: "Instagram Portrait (4:5)", aspectRatio: "4:5" },
                                        { id: "instagram_story", label: "Instagram Story (9:16)", aspectRatio: "9:16" },
                                        { id: "tiktok_vertical", label: "TikTok Vertical (9:16)", aspectRatio: "9:16" },
                                        { id: "whatsapp_status", label: "WhatsApp Status (9:16)", aspectRatio: "9:16" },
                                        { id: "facebook_promo", label: "Facebook Promo (1:1)", aspectRatio: "1:1" },
                                        { id: "youtube_community", label: "YouTube Community (1:1)", aspectRatio: "1:1" },
                                        { id: "x_feed", label: "X Feed Card (4:5)", aspectRatio: "4:5" },
                                        { id: "master_cover_3000", label: "Master Square Print / DSP (3000×3000)", aspectRatio: "1:1" },
                                      ]
                                  ).map((dest) => (
                                    <option key={dest.id} value={dest.id}>
                                      {dest.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-4">
                                <label className="text-[11px] text-white/45 block mb-1">Design Family</label>
                                <select
                                  value={editFamily}
                                  onChange={(e) => {
                                    const nextFam = e.target.value as ContentStudioVisualFamily;
                                    setEditFamily(nextFam);
                                    setLivePreview(null);
                                  }}
                                  className={inputBaseClass}
                                >
                                  {VISUAL_FAMILY_OPTIONS.map((fam) => (
                                    <option key={fam.id} value={fam.id}>
                                      {fam.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-3 flex items-center justify-between gap-2 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-3 py-2">
                                <label className="flex items-center gap-2 text-[11px] text-white/75 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={useApprovedPhoto}
                                    disabled={approvedPhotosCount === 0}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setUseApprovedPhoto(checked);
                                      setElementOverrides((prev) => ({ ...prev, useApprovedPhoto: checked }));
                                    }}
                                    className="rounded border-white/20 accent-[#FF1E1E]"
                                  />
                                  <span>{approvedPhotosCount > 0 ? "Include Photo" : "Type-Only (No Photo)"}</span>
                                </label>
                              </div>
                            </div>

                            {/* Live Offline Preview + 4-Variation Comparison Grid */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 pt-1">
                              {/* Live Preview Canvas */}
                              <div className="lg:col-span-5 rounded-lg border border-white/[0.08] bg-[#0B0B0E] overflow-hidden flex flex-col">
                                <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11px]">
                                  <span className="font-medium text-white/80">Live Composition Preview</span>
                                  <span className="text-white/45 tabular-nums">
                                    {livePreview
                                      ? `${livePreview.width}×${livePreview.height}`
                                      : isMaster3000
                                      ? "3000×3000"
                                      : editRatio === "1:1"
                                      ? "1080×1080"
                                      : editRatio === "9:16"
                                      ? "1080×1920"
                                      : "1080×1350"}
                                  </span>
                                </div>
                                <div className="flex-1 min-h-[260px] max-h-[380px] bg-black/50 flex items-center justify-center p-3 overflow-hidden">
                                  {livePreview?.previewDataUri ? (
                                    <img
                                      src={livePreview.previewDataUri}
                                      alt="Live Creative Brain composition preview"
                                      className="max-h-[350px] w-auto object-contain rounded-sm shadow-lg"
                                    />
                                  ) : selectedVariation?.previewDataUri ? (
                                    <img
                                      src={selectedVariation.previewDataUri}
                                      alt={selectedVariation.title}
                                      className="max-h-[350px] w-auto object-contain rounded-sm shadow-lg"
                                    />
                                  ) : (
                                    <div className="text-center space-y-2 px-4">
                                      <ImageIcon className="w-7 h-7 text-white/20 mx-auto" />
                                      <p className="text-[11px] text-white/45">
                                        Click Refresh Preview or Generate 4 Variations to inspect this layout offline.
                                      </p>
                                    </div>
                                  )}
                                </div>
                                <div className="px-3 py-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-white/45">
                                  <span>Offline Vector + Sharp Render · $0.00</span>
                                  {activeQcReport && (
                                    <span
                                      className={
                                        activeQcReport.passed
                                          ? activeQcReport.warningsCount > 0
                                            ? "text-amber-300 font-medium tabular-nums"
                                            : "text-emerald-400 font-medium tabular-nums"
                                          : "text-red-400 font-medium tabular-nums"
                                      }
                                    >
                                      QC {activeQcReport.score}%
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* 4-Variation Comparison Grid */}
                              <div className="lg:col-span-7 flex flex-col gap-2">
                                <div className="flex items-center justify-between text-[11px] text-white/50 px-0.5">
                                  <span>Composition Variations</span>
                                  <span>
                                    {variations.length > 0
                                      ? "Select to customize or regenerate any single card"
                                      : "No variations generated yet"}
                                  </span>
                                </div>
                                {variations.length > 0 ? (
                                  <div className="grid grid-cols-2 gap-2.5">
                                    {variations.map((v, idx) => {
                                      const active = selectedVariationId === v.id;
                                      const regenBusy = regeneratingSlotIdx === idx;
                                      return (
                                        <div
                                          key={v.id}
                                          className={`rounded-lg border overflow-hidden transition-colors flex flex-col ${
                                            active
                                              ? "border-[#FF1E1E] bg-white/[0.04]"
                                              : "border-white/[0.08] bg-[#0B0B0E]"
                                          }`}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedVariationId(v.id);
                                              setEditFamily(v.visualFamily);
                                              setElementOverrides({
                                                ...v.elements,
                                                platformDestination: selectedPlatformDest,
                                                useApprovedPhoto,
                                              });
                                              setPaletteOverrides(v.palette);
                                              setLivePreview(null);
                                            }}
                                            className="w-full text-left cursor-pointer flex-1"
                                          >
                                            <div className="aspect-[4/3] bg-black/50 flex items-center justify-center overflow-hidden p-1.5">
                                              {v.previewDataUri ? (
                                                <img
                                                  src={v.previewDataUri}
                                                  alt={v.title}
                                                  className="w-full h-full object-contain"
                                                />
                                              ) : (
                                                <ImageIcon className="w-5 h-5 text-white/25" />
                                              )}
                                            </div>
                                            <div className="px-2.5 py-2 space-y-0.5 border-t border-white/[0.06]">
                                              <div className="text-[11px] font-medium text-white truncate">
                                                {v.title}
                                              </div>
                                              <div className="text-[10px] text-white/45 line-clamp-1 leading-snug">
                                                {v.rationale}
                                              </div>
                                              <div className="flex items-center justify-between text-[10px] tabular-nums pt-0.5">
                                                <span
                                                  className={
                                                    v.qcSummary?.passed === false
                                                      ? "text-red-400"
                                                      : "text-emerald-400"
                                                  }
                                                >
                                                  QC {v.qcSummary?.score ?? 100}%
                                                </span>
                                                <span className="text-white/60">
                                                  {active ? "Selected" : "Select"}
                                                </span>
                                              </div>
                                            </div>
                                          </button>
                                          <div className="px-2 pb-2 flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              disabled={regenBusy || generatingVariations}
                                              onClick={() => void handleRegenerateSingleVariation(idx)}
                                              title="Regenerate only this variation"
                                              className={`${secondaryBtnClass} px-2 py-1 text-[10px]`}
                                            >
                                              <RefreshCw className={`w-3 h-3 ${regenBusy ? "animate-spin" : ""}`} />
                                              <span>{regenBusy ? "…" : "New"}</span>
                                            </button>
                                            <button
                                              type="button"
                                              disabled={Boolean(producingMode)}
                                              onClick={() => {
                                                setSelectedVariationId(v.id);
                                                setEditFamily(v.visualFamily);
                                                setElementOverrides({
                                                  ...v.elements,
                                                  platformDestination: selectedPlatformDest,
                                                  useApprovedPhoto,
                                                });
                                                setPaletteOverrides(v.palette);
                                                void handleProduce("creative_brain_composition", v);
                                              }}
                                              className={`${secondaryBtnClass} flex-1 py-1 text-[10px]`}
                                            >
                                              Use &amp; Render
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="flex-1 rounded-lg border border-dashed border-white/[0.1] bg-[#0B0B0E]/60 flex flex-col items-center justify-center gap-2 p-6 text-center min-h-[220px]">
                                    <Wand2 className="w-5 h-5 text-white/25" />
                                    <div className="text-xs text-white/60">
                                      Generate 4 distinct offline compositions built around this artist&apos;s DNA.
                                    </div>
                                    <button
                                      type="button"
                                      disabled={generatingVariations || Boolean(producingMode)}
                                      onClick={() => void handleGenerateVariations()}
                                      className={`${secondaryBtnClass} mt-1`}
                                    >
                                      <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />
                                      <span>{generatingVariations ? "Composing…" : "Generate 4 Variations"}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Core Art Direction Controls */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 border-t border-white/[0.06]">
                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Layout Structure</label>
                                <select
                                  value={elementOverrides.layoutStructureId || "split_editorial"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      layoutStructureId: e.target.value as CreativeBrainLayoutStructureId,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  {(layoutStructures.length > 0
                                    ? layoutStructures
                                    : [
                                        { id: "split_editorial", label: "Split Editorial" },
                                        { id: "portrait_aperture", label: "Portrait Aperture" },
                                        { id: "kinetic_poster", label: "Kinetic Poster" },
                                        { id: "archival_collage", label: "Archival Collage" },
                                        { id: "listening_card", label: "Listening Card" },
                                        { id: "woven_horizon", label: "Woven Horizon" },
                                        { id: "experimental_modular", label: "Experimental Modular" },
                                        { id: "type_column_promo", label: "Typography Column Promo" },
                                      ]
                                  ).map((ls) => (
                                    <option key={ls.id} value={ls.id}>
                                      {ls.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Typography System</label>
                                <select
                                  value={elementOverrides.typographySystemId || "typo_editorial_serif"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      typographySystemId: e.target.value,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  {(filterCompatiblePresets(elementCatalog.typography_system).length > 0
                                    ? filterCompatiblePresets(elementCatalog.typography_system)
                                    : [
                                        { id: "typo_editorial_serif", label: "Editorial Serif & Mono" },
                                        { id: "typo_brutal_display", label: "Bold Display Poster" },
                                        { id: "typo_modern_sans_mono", label: "Modern Sans & Mono" },
                                        { id: "typo_outlined_display", label: "Outlined Display" },
                                        { id: "typo_layered_poster", label: "Layered Poster" },
                                        { id: "typo_vertical_editorial", label: "Vertical Editorial Spine" },
                                      ]
                                  ).map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Headline Treatment</label>
                                <select
                                  value={elementOverrides.headlineTreatmentId || "head_clean_editorial"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      headlineTreatmentId: e.target.value,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  {(filterCompatiblePresets(elementCatalog.headline_treatment).length > 0
                                    ? filterCompatiblePresets(elementCatalog.headline_treatment)
                                    : [
                                        { id: "head_clean_editorial", label: "Clean Editorial Serif" },
                                        { id: "head_stacked_kinetic", label: "Stacked Kinetic Sans" },
                                        { id: "head_boxed_plate", label: "Framed Headline Plate" },
                                        { id: "head_outlined_stroke", label: "Outlined Stroke" },
                                        { id: "head_layered_shadow", label: "Layered Offset Shadow" },
                                        { id: "head_vertical_spine", label: "Vertical Spine Accent" },
                                      ]
                                  ).map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Headline Scale</label>
                                <select
                                  value={elementOverrides.headlineScale || "balanced"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      headlineScale: e.target.value as CreativeBrainHeadlineScale,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  <option value="compact">Compact (Long Copy)</option>
                                  <option value="balanced">Balanced Standard</option>
                                  <option value="display">Bold Display</option>
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Palette Balance</label>
                                <select
                                  value={elementOverrides.paletteBalance || "dark_dominant"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      paletteBalance: e.target.value as CreativeBrainPaletteBalance,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  <option value="dark_dominant">Dark Dominant</option>
                                  <option value="light_editorial">Light Editorial</option>
                                  <option value="accent_split">Accent Split</option>
                                  <option value="warm_earth">Warm Earth</option>
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Image Framing</label>
                                <select
                                  value={elementOverrides.imageCompositionId || "img_comp_split_right"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      imageCompositionId: e.target.value,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  {(filterCompatiblePresets(elementCatalog.image_composition).length > 0
                                    ? filterCompatiblePresets(elementCatalog.image_composition)
                                    : [
                                        { id: "img_comp_split_right", label: "Split Side Frame" },
                                        { id: "img_comp_hero_aperture", label: "Hero Aperture" },
                                        { id: "img_comp_centered_sleeve", label: "Centered Sleeve" },
                                        { id: "img_comp_full_bleed", label: "Full-Bleed Backdrop" },
                                        { id: "img_comp_circular_frame", label: "Circular Portrait" },
                                        { id: "img_comp_arch_aperture", label: "Arch Gallery Window" },
                                        { id: "img_comp_overlapping_split", label: "Overlapping Split Plate" },
                                        { id: "img_comp_typographic_void", label: "Typography Only" },
                                      ]
                                  ).map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Photo Tone &amp; Crop</label>
                                <select
                                  value={elementOverrides.portraitCropId || "crop_editorial_natural"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      portraitCropId: e.target.value,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  {(filterCompatiblePresets(elementCatalog.portrait_crop).length > 0
                                    ? filterCompatiblePresets(elementCatalog.portrait_crop)
                                    : [
                                        { id: "crop_editorial_natural", label: "Natural Editorial" },
                                        { id: "crop_high_contrast_mono", label: "Monochrome Contrast" },
                                        { id: "crop_true_duotone", label: "Artist Duotone" },
                                        { id: "crop_editorial_warm", label: "Warm Film Wash" },
                                      ]
                                  ).map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="text-[11px] text-white/45 block mb-1">Focal Position</label>
                                <select
                                  value={elementOverrides.photoFocalPosition || "centre"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      photoFocalPosition: e.target.value as CreativeBrainPhotoFocalPosition,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  <option value="centre">Center</option>
                                  <option value="top">Top (Protect Headroom)</option>
                                  <option value="bottom">Bottom</option>
                                  <option value="left">Left</option>
                                  <option value="right">Right</option>
                                  <option value="attention">Smart Subject Focus</option>
                                </select>
                              </div>

                              <div className="col-span-2">
                                <label className="text-[11px] text-white/45 block mb-1">Background Treatment</label>
                                <select
                                  value={elementOverrides.backgroundTreatmentId || "bg_solid_matte"}
                                  onChange={(e) =>
                                    setElementOverrides((prev) => ({
                                      ...prev,
                                      backgroundTreatmentId: e.target.value,
                                    }))
                                  }
                                  className={inputBaseClass}
                                >
                                  {(filterCompatiblePresets(elementCatalog.background_treatment).length > 0
                                    ? filterCompatiblePresets(elementCatalog.background_treatment)
                                    : [
                                        { id: "bg_solid_matte", label: "Solid Matte Canvas" },
                                        { id: "bg_radial_spotlight", label: "Radial Stage Spotlight" },
                                        { id: "bg_diagonal_split", label: "Diagonal Split" },
                                        { id: "bg_banded_heritage", label: "Banded Heritage" },
                                        { id: "bg_editorial_paper", label: "Light Editorial Paper" },
                                        { id: "bg_split_vertical", label: "Vertical Split Plane" },
                                        { id: "bg_geometric_strata", label: "Geometric Strata" },
                                        { id: "bg_image_backdrop", label: "Blurred Photo Backdrop" },
                                      ]
                                  ).map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {/* Collapsible Elements, Layer Order & Approved Artist Colors */}
                            <CollapsibleSection
                              title="Graphic Elements, Layer Order &amp; Artist Colors"
                              meta={openAdvancedControls ? "Hide details" : "Textures, motifs, stacking, palette"}
                              open={openAdvancedControls}
                              onToggle={() => setOpenAdvancedControls((v) => !v)}
                            >
                              <div className="space-y-4">
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Surface Texture</label>
                                    <select
                                      value={elementOverrides.graphicTextureId || "tex_film_grain"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          graphicTextureId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.graphic_texture).length > 0
                                        ? filterCompatiblePresets(elementCatalog.graphic_texture)
                                        : [
                                            { id: "tex_film_grain", label: "Fine Film Grain" },
                                            { id: "tex_blueprint_grid", label: "Blueprint Grid" },
                                            { id: "tex_halftone_dots", label: "Halftone Dots" },
                                            { id: "tex_paper_fibers", label: "Tactile Paper Fibers" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Frame Border</label>
                                    <select
                                      value={elementOverrides.frameBorderId || "frame_hairline_margin"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          frameBorderId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.frame_border).length > 0
                                        ? filterCompatiblePresets(elementCatalog.frame_border)
                                        : [
                                            { id: "frame_hairline_margin", label: "Hairline Margin" },
                                            { id: "frame_gallery_double", label: "Gallery Double Frame" },
                                            { id: "frame_corner_ticks", label: "Corner Crop Marks" },
                                            { id: "frame_none", label: "Open Bleed" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Geometry Motif</label>
                                    <select
                                      value={elementOverrides.geometricShapeId || "geo_none"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          geometricShapeId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.geometric_shape).length > 0
                                        ? filterCompatiblePresets(elementCatalog.geometric_shape)
                                        : [
                                            { id: "geo_none", label: "Clean Space" },
                                            { id: "geo_concentric_rings", label: "Concentric Rings" },
                                            { id: "geo_woven_diamonds", label: "Woven Diamonds" },
                                            { id: "geo_bauhaus_blocks", label: "Architectural Blocks" },
                                            { id: "geo_abstract_arcs", label: "Abstract Arcs" },
                                            { id: "geo_editorial_grid_bars", label: "Editorial Grid Bars" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Music Motif</label>
                                    <select
                                      value={elementOverrides.musicElementId || "music_waveform_cadence"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          musicElementId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.music_element).length > 0
                                        ? filterCompatiblePresets(elementCatalog.music_element)
                                        : [
                                            { id: "music_waveform_cadence", label: "Waveform Cadence" },
                                            { id: "music_daw_timecode", label: "DAW Timecode Ruler" },
                                            { id: "music_vinyl_grooves", label: "Vinyl Groove Arcs" },
                                            { id: "music_none", label: "No Music Motif" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Corner Badge</label>
                                    <select
                                      value={elementOverrides.stickerBadgeId || "badge_edition_stamp"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          stickerBadgeId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.sticker_badge).length > 0
                                        ? filterCompatiblePresets(elementCatalog.sticker_badge)
                                        : [
                                            { id: "badge_edition_stamp", label: "Edition Stamp" },
                                            { id: "badge_circular_seal", label: "Circular Seal" },
                                            { id: "badge_none", label: "Clean Margin" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Decorative Marks</label>
                                    <select
                                      value={elementOverrides.decorativeDetailId || "deco_none"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          decorativeDetailId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.decorative_detail).length > 0
                                        ? filterCompatiblePresets(elementCatalog.decorative_detail)
                                        : [
                                            { id: "deco_none", label: "Clean Margin" },
                                            { id: "deco_archive_index", label: "Archive Index Lines" },
                                            { id: "deco_track_numbering", label: "Track Rail Numbering" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Artist Accent</label>
                                    <select
                                      value={elementOverrides.artistAccentId || "accent_text_nameplate"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          artistAccentId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.artist_accent).length > 0
                                        ? filterCompatiblePresets(elementCatalog.artist_accent)
                                        : [
                                            { id: "accent_text_nameplate", label: "Text Nameplate" },
                                            { id: "accent_initial_seal", label: "Initial Monogram Seal" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[11px] text-white/45 block mb-1">Footer Callout</label>
                                    <select
                                      value={elementOverrides.ctaBlockId || "cta_editorial_rule"}
                                      onChange={(e) =>
                                        setElementOverrides((prev) => ({
                                          ...prev,
                                          ctaBlockId: e.target.value,
                                        }))
                                      }
                                      className={inputBaseClass}
                                    >
                                      {(filterCompatiblePresets(elementCatalog.cta_block).length > 0
                                        ? filterCompatiblePresets(elementCatalog.cta_block)
                                        : [
                                            { id: "cta_editorial_rule", label: "Editorial Rule" },
                                            { id: "cta_solid_plaque", label: "Solid Plaque" },
                                            { id: "cta_centered_caption", label: "Centered Caption" },
                                          ]
                                      ).map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                                  {/* Layer Stack Order */}
                                  <div className="space-y-1.5">
                                    <div className="text-[11px] font-medium text-white/70">Layer Stack Order (Back to Front)</div>
                                    <div className="space-y-1">
                                      {activeLayerOrder.map((lk, idx) => (
                                        <div
                                          key={lk}
                                          className="flex items-center justify-between rounded border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-1 text-[11px]"
                                        >
                                          <span className="text-white/75">{LAYER_LABELS[lk] || lk}</span>
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              disabled={idx === 0}
                                              onClick={() => handleMoveLayer(idx, -1)}
                                              aria-label={`Move ${LAYER_LABELS[lk]} down`}
                                              className="p-0.5 text-white/50 hover:text-white disabled:opacity-25 cursor-pointer"
                                            >
                                              <ArrowUp className="w-3 h-3" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={idx === activeLayerOrder.length - 1}
                                              onClick={() => handleMoveLayer(idx, 1)}
                                              aria-label={`Move ${LAYER_LABELS[lk]} up`}
                                              className="p-0.5 text-white/50 hover:text-white disabled:opacity-25 cursor-pointer"
                                            >
                                              <ArrowDown className="w-3 h-3" />
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Artist Color Roles */}
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-medium text-white/70">
                                        Artist Color Roles
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setPaletteOverrides(creativeBrainContext?.palette || null)}
                                        className="inline-flex items-center gap-1 text-[10px] text-white/50 hover:text-white cursor-pointer"
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                        <span>Reset to Artist Identity</span>
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                      {(
                                        [
                                          ["primaryHex", "Primary"],
                                          ["secondaryHex", "Secondary"],
                                          ["accentHex", "Accent"],
                                          ["canvasHex", "Canvas"],
                                        ] as const
                                      ).map(([key, label]) => (
                                        <label
                                          key={key}
                                          className="flex items-center justify-between rounded border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-1.5 text-[11px] text-white/70 cursor-pointer"
                                        >
                                          <span>{label}</span>
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] text-white/40 font-mono uppercase">
                                              {effectivePalette[key]}
                                            </span>
                                            <input
                                              type="color"
                                              value={effectivePalette[key]}
                                              onChange={(e) =>
                                                setPaletteOverrides((prev) => ({
                                                  ...effectivePalette,
                                                  ...(prev || {}),
                                                  [key]: e.target.value.toUpperCase(),
                                                }))
                                              }
                                              className="w-5 h-5 rounded border border-white/20 bg-transparent cursor-pointer"
                                            />
                                          </div>
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </CollapsibleSection>

                            {/* Live Quality Control Checks */}
                            {activeQcReport && (
                              <div className="pt-2 border-t border-white/[0.06] space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-white/80">
                                    Quality Control Checks ({activeQcReport.score}%)
                                  </span>
                                  <span
                                    className={
                                      activeQcReport.passed
                                        ? activeQcReport.warningsCount > 0
                                          ? "text-amber-300 font-medium"
                                          : "text-emerald-400 font-medium"
                                        : "text-red-400 font-medium"
                                    }
                                  >
                                    {activeQcReport.passed
                                      ? activeQcReport.warningsCount > 0
                                        ? `Passed (${activeQcReport.warningsCount} warning${activeQcReport.warningsCount === 1 ? "" : "s"})`
                                        : "All checks passed"
                                      : `${activeQcReport.blockersCount} blocker${activeQcReport.blockersCount === 1 ? "" : "s"}`}
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                                  {activeQcReport.checks.map((chk) => (
                                    <div
                                      key={chk.id}
                                      className="rounded border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-1.5 flex items-start justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <div className="text-white/80 font-medium truncate">{chk.label}</div>
                                        <div className="text-white/45 truncate" title={chk.detail}>
                                          {chk.detail}
                                        </div>
                                      </div>
                                      <span
                                        className={`shrink-0 font-medium ${
                                          chk.status === "pass"
                                            ? "text-emerald-400"
                                            : chk.status === "warn"
                                            ? "text-amber-300"
                                            : "text-red-400"
                                        }`}
                                      >
                                        {chk.status.toUpperCase()}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Produced Artwork Previews */}
                          {renderAssetPreviews(selectedItemAssets)}

                          {/* Collapsible Secondary Sections */}
                          <div className="pt-2">
                            <CollapsibleSection
                              title="AI Studio & Additional Rendering Tools"
                              meta={selectedItemAssets.length > 0 ? `${selectedItemAssets.length} asset${selectedItemAssets.length === 1 ? "" : "s"}` : "AI copy, AI image, or upload"}
                              open={openProductionTools}
                              onToggle={() => setOpenProductionTools((v) => !v)}
                            >
                              <div className="space-y-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={Boolean(producingMode)}
                                    onClick={() => void handleProduce("smart_direction")}
                                    className={secondaryBtnClass}
                                  >
                                    <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />
                                    <span>
                                      {producingMode === "smart_direction"
                                        ? "Rendering…"
                                        : `Quick Render ${VISUAL_FAMILY_OPTIONS.find((v) => v.id === editFamily)?.label || "Smart"}`}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={Boolean(producingMode)}
                                    onClick={() => void handleProduce("ai_copy")}
                                    className={secondaryBtnClass}
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>{producingMode === "ai_copy" ? "Generating…" : "AI Refine Copy"}</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={Boolean(producingMode)}
                                    onClick={() => void handleProduce("ai_image")}
                                    className={secondaryBtnClass}
                                  >
                                    <Cpu className="w-3.5 h-3.5" />
                                    <span>{producingMode === "ai_image" ? "Generating…" : "AI Generate Visual"}</span>
                                  </button>

                                  <label className={secondaryBtnClass}>
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>{uploadingAsset ? "Uploading…" : "Upload PNG/JPG"}</span>
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp"
                                      className="hidden"
                                      disabled={uploadingAsset}
                                      onChange={(e) => void handleUploadDesignerArtwork(e)}
                                    />
                                  </label>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                  <input
                                    type="text"
                                    value={artDirectionPrompt}
                                    onChange={(e) => setArtDirectionPrompt(e.target.value)}
                                    placeholder="Optional custom art-direction prompt…"
                                    className={`sm:col-span-7 ${inputBaseClass}`}
                                  />
                                  <div className="sm:col-span-5 flex gap-2">
                                    <select
                                      value={editTemplateKey}
                                      onChange={(e) => setEditTemplateKey(e.target.value)}
                                      className={`flex-1 ${inputBaseClass}`}
                                    >
                                      <option value="">Secondary template…</option>
                                      {legacyTemplates.map((t) => (
                                        <option key={t.key} value={t.key}>
                                          {t.title}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      disabled={!editTemplateKey || Boolean(producingMode)}
                                      onClick={() => void handleProduce("secondary_template")}
                                      className={secondaryBtnClass}
                                    >
                                      Render
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </CollapsibleSection>

                            {linkedRequestForSelectedItem && (
                              <CollapsibleSection
                                title="Creative Brief & Artist Request"
                                meta={formatDateShort(linkedRequestForSelectedItem.createdAt)}
                                open={openBrief}
                                onToggle={() => setOpenBrief((v) => !v)}
                              >
                                <div className="space-y-3 text-xs">
                                  <div>
                                    <div className="text-white/45 mb-1">Original Prompt</div>
                                    <p className="text-white/85 leading-relaxed whitespace-pre-wrap">
                                      {linkedRequestForSelectedItem.artistPrompt}
                                    </p>
                                  </div>
                                  {linkedRequestForSelectedItem.structuredBrief && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                                      <div>
                                        <div className="text-white/45 mb-0.5">Objective</div>
                                        <div className="text-white/85">
                                          {linkedRequestForSelectedItem.structuredBrief.objectiveLabel}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="text-white/45 mb-0.5">Photo Consent</div>
                                        <div className="text-white/85">
                                          {linkedRequestForSelectedItem.likenessConsentGranted ? "Granted" : "No photo"}
                                        </div>
                                      </div>
                                      <div className="sm:col-span-2">
                                        <div className="text-white/45 mb-0.5">Visual Direction</div>
                                        <div className="text-white/80">
                                          {linkedRequestForSelectedItem.structuredBrief.visualDirection}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </CollapsibleSection>
                            )}

                            <CollapsibleSection
                              title="Private Internal Notes & Rationale"
                              meta="Admin only"
                              open={openInternalNotes}
                              onToggle={() => setOpenInternalNotes((v) => !v)}
                            >
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="text-xs text-white/50 block mb-1.5">
                                      Internal Notes (never shown to artist)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={editInternalNotes}
                                      onChange={(e) => setEditInternalNotes(e.target.value)}
                                      placeholder="Private staffing or scheduling notes…"
                                      className={inputBaseClass}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-xs text-white/50 block mb-1.5">
                                      Production Rationale (private)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={editRationale}
                                      onChange={(e) => setEditRationale(e.target.value)}
                                      placeholder="Why this direction/method was selected…"
                                      className={inputBaseClass}
                                    />
                                  </div>
                                </div>
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    disabled={savingItem}
                                    onClick={() => void handleSaveItemEdits()}
                                    className={secondaryBtnClass}
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                    <span>{savingItem ? "Saving…" : "Save Private Notes"}</span>
                                  </button>
                                </div>
                              </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                              title="Revision & Lifecycle History"
                              meta={`${selectedItemRevisions.length} rev · ${selectedItemApprovals.length} approval${selectedItemApprovals.length === 1 ? "" : "s"}`}
                              open={openHistory}
                              onToggle={() => setOpenHistory((v) => !v)}
                            >
                              <div className="space-y-3 text-xs">
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-white/60 tabular-nums">
                                  <div>
                                    <div className="text-white/40">Created</div>
                                    <div className="text-white/85">{formatDateTime(selectedItem.createdAt)}</div>
                                  </div>
                                  <div>
                                    <div className="text-white/40">Updated</div>
                                    <div className="text-white/85">{formatDateTime(selectedItem.updatedAt)}</div>
                                  </div>
                                  <div>
                                    <div className="text-white/40">Approved</div>
                                    <div className="text-white/85">{formatDateTime(selectedItem.approvedAt)}</div>
                                  </div>
                                  <div>
                                    <div className="text-white/40">Published</div>
                                    <div className="text-white/85">{formatDateTime(selectedItem.publishedAt)}</div>
                                  </div>
                                </div>

                                {(selectedItemApprovals.length > 0 || selectedItemRevisions.length > 0) && (
                                  <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                                    {selectedItemApprovals.map((a) => (
                                      <div key={a.id} className="py-2 flex items-start justify-between gap-2">
                                        <div>
                                          <span className="font-medium text-emerald-400">
                                            {formatStatus(a.decision)}
                                          </span>
                                          {a.note && <p className="text-white/65 mt-0.5">{a.note}</p>}
                                        </div>
                                        <span className="text-[11px] text-white/40 tabular-nums shrink-0">
                                          {formatDateTime(a.decidedAt)}
                                        </span>
                                      </div>
                                    ))}
                                    {selectedItemRevisions.map((r) => (
                                      <div key={r.id} className="py-2 flex items-start justify-between gap-2">
                                        <div>
                                          <span className={r.status === "open" ? "text-amber-300 font-medium" : "text-white/60"}>
                                            Revision ({r.status})
                                          </span>
                                          <p className="text-white/75 mt-0.5">{r.message}</p>
                                        </div>
                                        <span className="text-[11px] text-white/40 tabular-nums shrink-0">
                                          {formatDateShort(r.createdAt)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </CollapsibleSection>

                            {(selectedItem.productionJobs || []).length > 0 && (
                              <CollapsibleSection
                                title="Production Jobs"
                                meta={`${selectedItem.productionJobs!.length} run${selectedItem.productionJobs!.length === 1 ? "" : "s"}`}
                                open={openJobs}
                                onToggle={() => setOpenJobs((v) => !v)}
                              >
                                <div className="divide-y divide-white/[0.06]">
                                  {selectedItem.productionJobs!.slice(0, 8).map((j) => (
                                    <div
                                      key={j.id}
                                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white/65"
                                    >
                                      <span>
                                        #{j.attempts} · {formatMethod(j.productionMethod)} · {j.stage}
                                        {j.errorMessage ? ` — ${j.errorMessage}` : ""}
                                      </span>
                                      <span className="tabular-nums text-white/50">
                                        ${Number(j.estimatedCostUsd || 0).toFixed(4)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </CollapsibleSection>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Consolidated Weekly & 30-Day Presence Plans + Creative Memory Override */}
                  <div className="px-5 border-t border-white/[0.08]">
                    <CollapsibleSection
                      title="Artist Weekly & 30-Day Presence Plans"
                      meta={`${plans.length} plan${plans.length === 1 ? "" : "s"}`}
                      open={openPlans}
                      onToggle={() => setOpenPlans((v) => !v)}
                    >
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
                          <span className="text-xs text-white/55">
                            Rolling 30-day presence schedule grounded in Artist DNA, approved lyrics, and non-release photos.
                          </span>
                          <button
                            type="button"
                            disabled={preparingProgrammeWsId === selectedWorkspaceId}
                            onClick={() => void handlePrepare30DayProgramme(selectedWorkspaceId)}
                            className={secondaryBtnClass}
                          >
                            <CalendarDays className="w-3.5 h-3.5" />
                            <span>
                              {preparingProgrammeWsId === selectedWorkspaceId
                                ? "Preparing 30-Day Programme…"
                                : "Prepare 30-Day Programme"}
                            </span>
                          </button>
                        </div>

                        {plans.length === 0 ? (
                          <p className="text-xs text-white/45">
                            This artist has no active Presence plan yet. Use "Prepare 30-Day Programme" above to generate a non-release schedule.
                          </p>
                        ) : (
                          <div className="divide-y divide-white/[0.08]">
                            {plans.map((plan) => {
                              const acceptedCount = plan.slots.filter((s) => s.decision === "accepted").length;
                              const requestedCount = plan.slots.filter(
                                (s) => Boolean(s.linkedRequestId) || s.status === "requested"
                              ).length;
                              const skippedCount = plan.slots.filter(
                                (s) => s.decision === "rejected" || s.status === "skipped"
                              ).length;
                              const editedCount = plan.slots.filter((s) => Boolean(s.artistEditedAt)).length;

                              return (
                                <div key={plan.id} className="py-4 first:pt-1 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <div className="text-sm font-medium text-white flex items-center gap-2">
                                        <CalendarDays className="w-3.5 h-3.5 text-white/45" />
                                        <span>{plan.title}</span>
                                        {plan.horizon === "monthly_30d" && (
                                          <span className="text-[10px] font-mono text-emerald-400">
                                            30D PROGRAMME{plan.programmeWeekIndex ? ` WK ${plan.programmeWeekIndex}` : ""}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-white/45 tabular-nums mt-0.5">
                                        {plan.weekStartDate} – {plan.weekEndDate} · {plan.slots.length} slots ·{" "}
                                        {acceptedCount} accepted · {requestedCount} requested · {editedCount} edited · {skippedCount} skipped
                                      </div>
                                    </div>
                                    <span className="text-xs text-white/40">
                                      {(plan.generationSource || "planner").replace(/_/g, " ")}
                                    </span>
                                  </div>

                                  <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                                    {plan.slots.map((slot) => (
                                      <div
                                        key={slot.id}
                                        className="py-2 flex flex-wrap items-baseline justify-between gap-2 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <span className="text-white/40 mr-2 tabular-nums">
                                            {slot.recommendedDate || `Day ${slot.dayOfWeek}`}
                                          </span>
                                          <span className="text-white/90">{slot.title}</span>
                                        </div>
                                        <span className="text-[11px] text-white/45 shrink-0">
                                          {formatStatus(slot.linkedRequestId ? "requested" : slot.decision || slot.status)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-xs text-white/50 block">
                                      Internal Production Notes (Admin only)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={noteDrafts[plan.id] ?? ""}
                                      onChange={(e) =>
                                        setNoteDrafts((prev) => ({ ...prev, [plan.id]: e.target.value }))
                                      }
                                      placeholder="Private scheduling, staffing, or creative notes…"
                                      className={inputBaseClass}
                                    />
                                    <div className="flex items-center justify-end gap-3">
                                      {savedPlanId === plan.id && (
                                        <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          <span>Saved</span>
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        disabled={savingPlanId === plan.id}
                                        onClick={() => void handleSaveNotes(plan.id)}
                                        className={secondaryBtnClass}
                                      >
                                        <Save className="w-3.5 h-3.5" />
                                        <span>{savingPlanId === plan.id ? "Saving…" : "Save Internal Notes"}</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </CollapsibleSection>

                    <CollapsibleSection
                      title="Artist Creative Memory & Direction Control"
                      meta={(() => {
                        const mem = presenceOverview?.workspaceMemorySummaries.find(
                          (m) => m.workspaceId === selectedWorkspaceId
                        );
                        return mem
                          ? `${mem.activePreferences.length} active · ${mem.pendingSignalsCount} pending`
                          : "Learned preferences";
                      })()}
                      open={openPresenceMemory}
                      onToggle={() => setOpenPresenceMemory((v) => !v)}
                    >
                      {(() => {
                        const mem = presenceOverview?.workspaceMemorySummaries.find(
                          (m) => m.workspaceId === selectedWorkspaceId
                        );
                        const activePrefs = mem?.activePreferences || [];
                        return (
                          <div className="space-y-4">
                            <p className="text-xs text-white/50">
                              Learned direction rules require at least 2 consistent artist feedback signals before auto-activating, or an explicit Admin override below.
                            </p>

                            {activePrefs.length > 0 && (
                              <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                                {activePrefs.map((pref) => (
                                  <div key={pref.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                                    <div className="min-w-0">
                                      <div className="font-medium text-white">
                                        {pref.title}{" "}
                                        <span className="text-[10px] font-mono text-white/40 uppercase ml-1">
                                          {pref.source} · {pref.evidenceCount} signals
                                        </span>
                                      </div>
                                      <div className="text-white/60 mt-0.5">{pref.content}</div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={savingMemoryOverride}
                                      onClick={() =>
                                        void handleCorrectWorkspaceMemory({
                                          supersedesMemoryId: pref.id,
                                          archiveOnly: true,
                                          content: pref.content,
                                        })
                                      }
                                      className="text-[11px] text-white/45 hover:text-red-300 shrink-0 cursor-pointer"
                                    >
                                      Archive
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <input
                                type="text"
                                value={memoryRuleTitle}
                                onChange={(e) => setMemoryRuleTitle(e.target.value)}
                                placeholder="Rule title (e.g., Warm Minimal Tone)"
                                className={inputBaseClass}
                              />
                              <select
                                value={memoryRuleCategory}
                                onChange={(e) => setMemoryRuleCategory(e.target.value as any)}
                                className={inputBaseClass}
                              >
                                <option value="rule">Direction Rule</option>
                                <option value="preference">Tone / Visual Preference</option>
                                <option value="strategy">Cadence / Channel Strategy</option>
                                <option value="identity">Identity Guardrail</option>
                              </select>
                              <button
                                type="button"
                                disabled={savingMemoryOverride}
                                onClick={() => void handleCorrectWorkspaceMemory()}
                                className={secondaryBtnClass}
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{savingMemoryOverride ? "Saving…" : "Save Direction Override"}</span>
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={memoryRuleContent}
                              onChange={(e) => setMemoryRuleContent(e.target.value)}
                              placeholder="Explain the verified editorial direction rule for this artist's future Presence generations…"
                              className={inputBaseClass}
                            />
                          </div>
                        );
                      })()}
                    </CollapsibleSection>
                  </div>
                </div>
              )}
            </>
          )}

          {/* SECTION B: CONTENT & DELIVERY */}
          {activeTab === "delivery" && (
            <>
              {!selectedWorkspaceId ? (
                <div className="px-5 py-6 space-y-5">
                  <p className="text-sm text-white/60">
                    Select an artist workspace above to inspect deliverable assets, captions, artist approvals, and manual publish records.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-white/[0.08]">
                    <div>
                      <div className="text-xs font-medium text-white/60 mb-2">
                        Recent Approvals ({recentApprovals.length})
                      </div>
                      {recentApprovals.length === 0 ? (
                        <p className="text-xs text-white/40">No approvals recorded yet.</p>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {recentApprovals.slice(0, 8).map((a) => (
                            <div key={a.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="text-white/90 truncate">
                                  <span className="text-emerald-400">{formatStatus(a.decision)}</span> · {a.contentItemId}
                                </div>
                                {a.note && <div className="text-white/50 truncate mt-0.5">{a.note}</div>}
                              </div>
                              <span className="text-[11px] text-white/40 tabular-nums shrink-0">
                                {formatDateShort(a.decidedAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-medium text-white/60 mb-2">
                        Recent Publish Confirmations ({recentPublications.length})
                      </div>
                      {recentPublications.length === 0 ? (
                        <p className="text-xs text-white/40">No publish confirmations recorded yet.</p>
                      ) : (
                        <div className="divide-y divide-white/[0.06]">
                          {recentPublications.slice(0, 8).map((p) => (
                            <div key={p.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="text-white/90 truncate">
                                  {p.platform} · {p.contentItemId}
                                </div>
                                {p.notes && <div className="text-white/50 truncate mt-0.5">{p.notes}</div>}
                              </div>
                              <span className="text-[11px] text-white/40 tabular-nums shrink-0">
                                {formatDateShort(p.publishedAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-white/[0.08]">
                  {/* Left Deliverables List */}
                  <div className="lg:col-span-4 border-b lg:border-b-0 border-white/[0.08]">
                    <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center gap-3 overflow-x-auto">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "review", label: "Review" },
                          { id: "approved", label: "Approved" },
                          { id: "published", label: "Published" },
                          { id: "archived", label: "Archived" },
                        ] as Array<{ id: DeliveryFilter; label: string }>
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setDeliveryFilter(f.id)}
                          className={`text-xs whitespace-nowrap pb-1 border-b transition-colors cursor-pointer shrink-0 ${
                            deliveryFilter === f.id
                              ? "text-white font-medium border-white"
                              : "text-white/45 hover:text-white/80 border-transparent"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {filteredDeliveryItems.length === 0 ? (
                      <div className="px-5 py-8 text-xs text-white/45">
                        No deliverable content in this view.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06] max-h-[640px] overflow-y-auto">
                        {filteredDeliveryItems.map((item) => {
                          const isSelected = selectedItemId === item.id;
                          const assetCount = assetCountByItemId.get(item.id) || 0;
                          const pubCount = pubCountByItemId.get(item.id) || 0;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedItemId(item.id);
                                setSelectedRequestId(null);
                              }}
                              className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/30 ${
                                isSelected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[13px] font-medium text-white truncate">{item.title}</span>
                                <span className="text-[11px] text-white/35 tabular-nums shrink-0">
                                  {formatDateShort(item.updatedAt)}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-xs text-white/45 tabular-nums">
                                <span className={statusToneClass(item.status)}>{formatStatus(item.status)}</span>
                                <span>·</span>
                                <span>{assetCount} format{assetCount === 1 ? "" : "s"}</span>
                                {pubCount > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="text-emerald-400">{pubCount} posted</span>
                                  </>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Deliverable Detail */}
                  <div className="lg:col-span-8 p-5">
                    {!selectedItem ? (
                      <div className="py-10 text-sm text-white/45">
                        Select a deliverable item on the left to review artwork previews, captions, artist feedback, and publishing status.
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className={`font-medium ${statusToneClass(selectedItem.status)}`}>
                                {formatStatus(selectedItem.status)}
                              </span>
                              <span className="text-white/30">·</span>
                              <span className="text-white/50">
                                {selectedItem.artistVisible ? "Visible to artist" : "Private draft"}
                              </span>
                              {selectedItem.scheduledPublishDate && (
                                <>
                                  <span className="text-white/30">·</span>
                                  <span className="text-white/50 tabular-nums">
                                    Target {selectedItem.scheduledPublishDate}
                                  </span>
                                </>
                              )}
                            </div>
                            <h4 className="text-base font-semibold text-white">{selectedItem.title}</h4>
                          </div>
                          {renderPrimaryItemAction(selectedItem, "delivery")}
                        </div>

                        {renderAssetPreviews(selectedItemAssets)}

                        {/* Copy & Caption Management */}
                        <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                          <div className="text-xs font-medium text-white/60">Caption &amp; Copy Management</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-white/50 block mb-1.5">Headline / Title</label>
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className={inputBaseClass}
                              />
                            </div>
                            <div>
                              <label className="text-xs text-white/50 block mb-1.5">Call to Action</label>
                              <input
                                type="text"
                                value={editCta}
                                onChange={(e) => setEditCta(e.target.value)}
                                className={inputBaseClass}
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-xs text-white/50 block mb-1.5">Creative Concept</label>
                            <textarea
                              rows={2}
                              value={editConcept}
                              onChange={(e) => setEditConcept(e.target.value)}
                              className={inputBaseClass}
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-xs text-white/50">Caption Draft</label>
                              <span className="text-[11px] text-white/35 tabular-nums">{editCaption.length} chars</span>
                            </div>
                            <textarea
                              rows={3}
                              value={editCaption}
                              onChange={(e) => setEditCaption(e.target.value)}
                              className={inputBaseClass}
                            />
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={savingItem}
                              onClick={() => void handleSaveItemEdits()}
                              className={secondaryBtnClass}
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingItem ? "Saving…" : "Save Copy Changes"}</span>
                            </button>
                          </div>
                        </div>

                        {/* Approvals, Revisions & Publishing Status */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-white/[0.08]">
                          <div className="space-y-2">
                            <div className="text-xs font-medium text-white/60">
                              Approvals &amp; Feedback ({selectedItemApprovals.length + selectedItemRevisions.length})
                            </div>
                            {selectedItemApprovals.length === 0 && selectedItemRevisions.length === 0 ? (
                              <p className="text-xs text-white/40">No approvals or revisions recorded yet.</p>
                            ) : (
                              <div className="divide-y divide-white/[0.06]">
                                {selectedItemApprovals.map((a) => (
                                  <div key={a.id} className="py-2 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-emerald-400 font-medium">{formatStatus(a.decision)}</span>
                                      <span className="text-[11px] text-white/40 tabular-nums">
                                        {formatDateTime(a.decidedAt)}
                                      </span>
                                    </div>
                                    {a.note && <p className="text-white/65 mt-0.5">{a.note}</p>}
                                  </div>
                                ))}
                                {selectedItemRevisions.map((r) => (
                                  <div key={r.id} className="py-2 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className={r.status === "open" ? "text-amber-300 font-medium" : "text-white/60"}>
                                        Revision ({r.status})
                                      </span>
                                      <span className="text-[11px] text-white/40 tabular-nums">
                                        {formatDateShort(r.createdAt)}
                                      </span>
                                    </div>
                                    <p className="text-white/75 mt-0.5">{r.message}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            <div className="text-xs font-medium text-white/60">
                              Publishing Confirmations ({selectedItemPublications.length})
                            </div>
                            {selectedItemPublications.length === 0 ? (
                              <p className="text-xs text-white/40">Not manually marked as posted by the artist yet.</p>
                            ) : (
                              <div className="divide-y divide-white/[0.06]">
                                {selectedItemPublications.map((p) => (
                                  <div key={p.id} className="py-2 text-xs space-y-0.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-white font-medium">
                                        {p.platform}
                                        {p.aspectRatio ? ` · ${p.aspectRatio}` : ""}
                                      </span>
                                      <span className="text-[11px] text-white/40 tabular-nums">
                                        {formatDateShort(p.publishedAt)}
                                      </span>
                                    </div>
                                    {p.postUrl && /^https?:\/\//i.test(p.postUrl) && (
                                      <a
                                        href={p.postUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] text-[#FF6B6B] hover:underline break-all"
                                      >
                                        <span>{p.postUrl}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0" />
                                      </a>
                                    )}
                                    {p.notes && <p className="text-white/60">{p.notes}</p>}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="pt-2">
                          <CollapsibleSection
                            title="Creative Direction & Lifecycle Dates"
                            meta={formatMethod(selectedItem.productionMethod)}
                            open={openBrief}
                            onToggle={() => setOpenBrief((v) => !v)}
                          >
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-white/60 tabular-nums">
                              <div>
                                <div className="text-white/40">Visual Family</div>
                                <div className="text-white/85">
                                  {(selectedItem.visualFamily || "editorial_luxury").replace(/_/g, " ")}
                                </div>
                              </div>
                              <div>
                                <div className="text-white/40">Created</div>
                                <div className="text-white/85">{formatDateShort(selectedItem.createdAt)}</div>
                              </div>
                              <div>
                                <div className="text-white/40">Approved</div>
                                <div className="text-white/85">{formatDateShort(selectedItem.approvedAt)}</div>
                              </div>
                              <div>
                                <div className="text-white/40">Published</div>
                                <div className="text-white/85">{formatDateShort(selectedItem.publishedAt)}</div>
                              </div>
                            </div>
                          </CollapsibleSection>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* SECTION C: PERFORMANCE & USAGE */}
          {activeTab === "performance" && (
            <div className="divide-y divide-white/[0.08]">
              {/* Single Flat Hairline KPI Ledger (Actual DB Data Only) */}
              {selectedWorkspaceId ? (
                <div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
                    {[
                      { label: "Total Requests", value: requests.length },
                      {
                        label: "Items Produced",
                        value: workflowInsights?.totalContentProduced ?? items.length,
                      },
                      {
                        label: "Pending",
                        value:
                          unstartedRequests.length +
                          items.filter(
                            (i) => i.status === "in_production" || i.status === "revision_requested" || i.status === "idea"
                          ).length,
                      },
                      {
                        label: "Approved / Ready",
                        value: items.filter((i) => i.status === "approved" || i.status === "ready_to_publish").length,
                      },
                      {
                        label: "Published",
                        value: items.filter((i) => i.status === "published").length,
                        sub: `${publications.length} post log${publications.length === 1 ? "" : "s"}`,
                      },
                      {
                        label: "Avg. Approval Time",
                        value: formatTurnaround(turnaroundStats.avgApproveHours),
                        sub:
                          turnaroundStats.approveSampleCount > 0
                            ? `${turnaroundStats.approveSampleCount} item${turnaroundStats.approveSampleCount === 1 ? "" : "s"}`
                            : "No data yet",
                      },
                    ].map((stat) => (
                      <div key={stat.label} className="px-5 py-4">
                        <div className="text-xs text-white/45">{stat.label}</div>
                        <div className="text-xl font-semibold text-white tabular-nums mt-1">{stat.value}</div>
                        {stat.sub && <div className="text-[11px] text-white/40 tabular-nums mt-0.5">{stat.sub}</div>}
                      </div>
                    ))}
                  </div>
                  <div className="px-5 py-2.5 border-t border-white/[0.06] flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-white/50 tabular-nums">
                    <span>
                      Awaiting review:{" "}
                      <strong className="font-medium text-white/85">
                        {workflowInsights?.outstandingApprovalsCount ??
                          items.filter((i) => i.status === "awaiting_artist_review").length}
                      </strong>
                    </span>
                    <span>
                      Open revisions:{" "}
                      <strong className="font-medium text-white/85">
                        {revisions.filter((r) => r.status === "open").length}
                      </strong>
                    </span>
                    {workflowInsights && (
                      <span>
                        Active weeks (4w):{" "}
                        <strong className="font-medium text-white/85">
                          {workflowInsights.weeklyPostingConsistency.activeWeeksLast4}/4
                        </strong>
                      </span>
                    )}
                    {turnaroundStats.publishSampleCount > 0 && (
                      <span>
                        Avg. approve to publish:{" "}
                        <strong className="font-medium text-white/85">
                          {formatTurnaround(turnaroundStats.avgPublishHours)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              ) : totals ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
                  {[
                    { label: "Total Requests", value: totals.requests, sub: `${totals.submittedRequests} submitted` },
                    { label: "Items Produced", value: totals.items },
                    {
                      label: "Pending",
                      value: totals.inProduction + totals.revisionRequested + totals.ideas,
                    },
                    { label: "Awaiting Review", value: totals.awaitingArtistReview },
                    { label: "Approved / Ready", value: totals.approved + totals.readyToPublish },
                    {
                      label: "Published",
                      value: totals.published,
                      sub: `${totals.totalPublications} post log${totals.totalPublications === 1 ? "" : "s"}`,
                    },
                  ].map((stat) => (
                    <div key={stat.label} className="px-5 py-4">
                      <div className="text-xs text-white/45">{stat.label}</div>
                      <div className="text-xl font-semibold text-white tabular-nums mt-1">{stat.value}</div>
                      {stat.sub && <div className="text-[11px] text-white/40 tabular-nums mt-0.5">{stat.sub}</div>}
                    </div>
                  ))}
                </div>
              ) : null}

              {/* AI Usage & Budget Governance */}
              <div className="px-5 py-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-medium text-white">AI Usage &amp; Budget Governance</h4>
                    <p className="text-xs text-white/45">
                      Template Brain offline composition runs at $0.00 regardless of AI provider toggles or daily caps.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingAiConfig}
                    onClick={() => void handleSaveAiConfig()}
                    className={secondaryBtnClass}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingAiConfig ? "Saving…" : "Save AI Governance"}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                  <label className="rounded-lg border border-white/[0.08] bg-[#111115] px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-white/80">AI Studio Enabled</span>
                    <input
                      type="checkbox"
                      checked={aiConfigForm.aiEnabled}
                      onChange={(e) =>
                        setAiConfigForm((prev) => ({ ...prev, aiEnabled: e.target.checked }))
                      }
                    />
                  </label>
                  <label className="rounded-lg border border-white/[0.08] bg-[#111115] px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-white/80">AI Copy / Briefs</span>
                    <input
                      type="checkbox"
                      checked={aiConfigForm.textGenerationEnabled}
                      onChange={(e) =>
                        setAiConfigForm((prev) => ({ ...prev, textGenerationEnabled: e.target.checked }))
                      }
                    />
                  </label>
                  <label className="rounded-lg border border-white/[0.08] bg-[#111115] px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-white/80">AI Visual Generation</span>
                    <input
                      type="checkbox"
                      checked={aiConfigForm.imageGenerationEnabled}
                      onChange={(e) =>
                        setAiConfigForm((prev) => ({ ...prev, imageGenerationEnabled: e.target.checked }))
                      }
                    />
                  </label>
                  <div>
                    <label className="text-[11px] text-white/45 block mb-1">Daily AI Run Limit / Workspace</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={aiConfigForm.dailyRunLimitPerWorkspace}
                      onChange={(e) =>
                        setAiConfigForm((prev) => ({
                          ...prev,
                          dailyRunLimitPerWorkspace: Number(e.target.value || 0),
                        }))
                      }
                      className={inputBaseClass}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-white/45 block mb-1">Daily AI Spend Cap (USD)</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      step="0.25"
                      value={aiConfigForm.dailyCostCapUsd}
                      onChange={(e) =>
                        setAiConfigForm((prev) => ({
                          ...prev,
                          dailyCostCapUsd: Number(e.target.value || 0),
                        }))
                      }
                      className={inputBaseClass}
                    />
                  </div>
                </div>
              </div>

              {/* AI Usage & Cost Ledger */}
              <div className="px-5 py-5 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-medium text-white">Production &amp; AI Cost Ledger</h4>
                  {selectedWorkspaceId && aiUsageSummary ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/50 tabular-nums">
                      <span>Runs today: {aiUsageSummary.usedRunsToday}/{aiUsageSummary.dailyRunLimit}</span>
                      <span>Today: ${aiUsageSummary.estimatedCostTodayUsd.toFixed(4)}</span>
                      <span>Total: ${aiUsageSummary.totalEstimatedCostUsd.toFixed(4)}</span>
                      <span>Failed (zero cost): {aiUsageSummary.failureCountTotal}</span>
                    </div>
                  ) : totals ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/50 tabular-nums">
                      <span>{totals.usageRecords} logged event{totals.usageRecords === 1 ? "" : "s"}</span>
                      <span>Total spend: ${totals.totalEstimatedCostUsd.toFixed(4)}</span>
                    </div>
                  ) : null}
                </div>

                {!selectedWorkspaceId ? (
                  <p className="text-xs text-white/45">
                    Select an artist workspace above to inspect its individual production, Template Brain, and AI events.
                  </p>
                ) : usage.length === 0 ? (
                  <p className="text-xs text-white/45">No usage events recorded for this workspace yet.</p>
                ) : (
                  <div className="overflow-x-auto border-t border-white/[0.08]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.06] text-white/40">
                          <th className="py-2 pr-4 font-medium">Action</th>
                          <th className="py-2 pr-4 font-medium">Engine / Model</th>
                          <th className="py-2 pr-4 font-medium text-right">Est. Cost</th>
                          <th className="py-2 font-medium text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {usage.slice(0, 40).map((u) => (
                          <tr key={u.id}>
                            <td className="py-2.5 pr-4 text-white/85">
                              <div className="flex items-center gap-2">
                                <span>{u.kind.replace(/_/g, " ")}</span>
                                {u.kind === "failure" && (
                                  <span className="text-[10px] text-red-300 font-medium">FAILED · $0.00</span>
                                )}
                              </div>
                              {u.errorMessage && (
                                <div className="text-[11px] text-red-300 truncate max-w-xs">{u.errorMessage}</div>
                              )}
                            </td>
                            <td className="py-2.5 pr-4 text-white/55">
                              {u.providerId === "sharp_resvg"
                                ? "Template Brain (Offline sharp_resvg)"
                                : u.providerId}
                              {u.model ? ` (${u.model})` : ""}
                            </td>
                            <td className="py-2.5 pr-4 text-right text-white/80 tabular-nums">
                              ${u.kind === "failure" ? "0.0000" : Number(u.estimatedCostUsd || 0).toFixed(4)}
                            </td>
                            <td className="py-2.5 text-right text-white/45 tabular-nums whitespace-nowrap">
                              {formatDateShort(u.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Publishing & Approval History */}
              <div className="px-5 py-5 space-y-3">
                <h4 className="text-sm font-medium text-white">Publishing &amp; Approval History</h4>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <div className="text-xs text-white/50">
                      Published Confirmations ({selectedWorkspaceId ? publications.length : recentPublications.length})
                    </div>
                    {(selectedWorkspaceId ? publications : recentPublications).length === 0 ? (
                      <p className="text-xs text-white/40">No manual publish confirmations logged yet.</p>
                    ) : (
                      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                        {(selectedWorkspaceId ? publications : recentPublications).slice(0, 20).map((pub) => (
                          <div key={pub.id} className="py-2.5 text-xs space-y-0.5">
                            <div className="flex items-start justify-between gap-2">
                              {selectedWorkspaceId ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedItemId(pub.contentItemId);
                                    setSelectedRequestId(null);
                                    setActiveTab("delivery");
                                  }}
                                  className="text-white/90 hover:text-[#FF6B6B] font-medium text-left cursor-pointer truncate"
                                >
                                  {itemTitleById.get(pub.contentItemId) || pub.contentItemId}
                                </button>
                              ) : (
                                <span className="text-white/90 font-medium truncate">{pub.contentItemId}</span>
                              )}
                              <span className="text-[11px] text-white/40 tabular-nums shrink-0">
                                {formatDateShort(pub.publishedAt)}
                              </span>
                            </div>
                            <div className="text-white/50">
                              {pub.platform}
                              {pub.aspectRatio ? ` · ${pub.aspectRatio}` : ""}
                            </div>
                            {pub.postUrl && /^https?:\/\//i.test(pub.postUrl) && (
                              <a
                                href={pub.postUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-[#FF6B6B] hover:underline break-all"
                              >
                                <span>{pub.postUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs text-white/50">
                      Approvals &amp; Revisions (
                      {selectedWorkspaceId ? approvals.length + revisions.length : recentApprovals.length})
                    </div>
                    {(selectedWorkspaceId ? approvals.length + revisions.length : recentApprovals.length) === 0 ? (
                      <p className="text-xs text-white/40">No approvals or revisions recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                        {(selectedWorkspaceId ? approvals : recentApprovals).slice(0, 15).map((app) => (
                          <div key={app.id} className="py-2.5 text-xs space-y-0.5">
                            <div className="flex items-start justify-between gap-2">
                              {selectedWorkspaceId ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedItemId(app.contentItemId);
                                    setSelectedRequestId(null);
                                    setActiveTab("delivery");
                                  }}
                                  className="text-white/90 hover:text-[#FF6B6B] font-medium text-left cursor-pointer truncate"
                                >
                                  {itemTitleById.get(app.contentItemId) || app.contentItemId}
                                </button>
                              ) : (
                                <span className="text-white/90 font-medium truncate">{app.contentItemId}</span>
                              )}
                              <span className="text-[11px] text-emerald-400 tabular-nums shrink-0">
                                {formatStatus(app.decision)} · {formatDateShort(app.decidedAt)}
                              </span>
                            </div>
                            {app.note && <p className="text-white/55">{app.note}</p>}
                          </div>
                        ))}
                        {selectedWorkspaceId &&
                          revisions.slice(0, 10).map((rev) => (
                            <div key={rev.id} className="py-2.5 text-xs space-y-0.5">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedItemId(rev.contentItemId);
                                    setSelectedRequestId(null);
                                    setActiveTab("queue");
                                  }}
                                  className="text-white/90 hover:text-[#FF6B6B] font-medium text-left cursor-pointer truncate"
                                >
                                  {itemTitleById.get(rev.contentItemId) || rev.contentItemId}
                                </button>
                                <span
                                  className={`text-[11px] tabular-nums shrink-0 ${
                                    rev.status === "open" ? "text-amber-300" : "text-white/45"
                                  }`}
                                >
                                  Revision ({rev.status}) · {formatDateShort(rev.createdAt)}
                                </span>
                              </div>
                              <p className="text-white/55">{rev.message}</p>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default ContentStudioV2AdminSection;
