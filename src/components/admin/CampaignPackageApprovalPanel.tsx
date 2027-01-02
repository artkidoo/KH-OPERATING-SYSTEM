import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  Edit3,
  Eye,
  Film,
  Grid,
  Layers,
  MessageSquare,
  Package,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import { MotionVectorLoopPreview } from "../workspace/MotionVectorLoopPreview";
import {
  DISTRIBUTION_STATUS_OPTIONS,
  getDistributionStatusMeta,
  isAfterReleaseDayDeliverable,
  isMotionDeliverableAsset,
  normalizeDistributionStatus,
  ReleaseDistributionStatus,
} from "../../utils/releaseOperations";
import {
  AdminProductionCampaignEntry,
  CampaignDeliverableItem,
  CampaignStageKey,
  CampaignTemplateSuiteId,
  CampaignTemplateSuiteMeta,
  PromoPackDetails,
  PromoPackPostItem,
} from "../../types";

const FALLBACK_TEMPLATE_SUITES: CampaignTemplateSuiteMeta[] = [
  {
    id: "classic_rollout",
    name: "Editorial Launch Suite",
    shortName: "Editorial Launch",
    version: "3.1.0",
    tagline: "Archival vinyl pressings, torn polywrap horizons, press broadsheets, and classic 30-day release storytelling.",
    visualStyle: "Vinyl · Torn Paper · Broadsheet",
    cadenceWindow: "T-14 to T+21 Days",
    accentLabel: "Default · Editorial",
    templateCount: 21,
  },
  {
    id: "streaming_velocity",
    name: "Streaming Velocity Suite",
    shortName: "Streaming Velocity",
    version: "4.0.0",
    tagline: "Hi-fi now-playing cards, sonar countdowns, open-verse challenges, DJ cue cards, karaoke lyrics, and repeat loops built for DSP growth.",
    visualStyle: "Hi-Fi Player · Soundwave · Neon Club",
    cadenceWindow: "T-10 to T+20 Days",
    accentLabel: "Streaming & Viral",
    templateCount: 18,
  },
  {
    id: "underground_zine",
    name: "Underground Zine Suite",
    shortName: "Underground Zine",
    version: "5.0.0",
    tagline: "Raw wheatpaste street posters, photocopy lyric sheets, double-ruled ink frames, and taped zine spreads with brutalist punch.",
    visualStyle: "Newsprint · Wheatpaste · Photocopy",
    cadenceWindow: "T-14 to T+21 Days",
    accentLabel: "Street Poster & Zine",
    templateCount: 14,
  },
  {
    id: "vector_blueprint",
    name: "Vector Motion Blueprint Suite (Legacy)",
    shortName: "Vector Blueprint",
    version: "6.0.0",
    tagline: "Legacy drafting-grid and HUD reticle suite retained for existing campaigns and historical archives.",
    visualStyle: "Blueprint · Vector · Live HUD",
    cadenceWindow: "T-14 to T+21 Days",
    accentLabel: "Legacy · Archived Default",
    templateCount: 22,
  },
];

const PROMO_DETAIL_GROUPS: Array<{
  id: string;
  label: string;
  fields: Array<{ key: keyof PromoPackDetails; label: string; placeholder: string }>;
}> = [
  {
    id: "gig",
    label: "Gig & Live Show (Optional)",
    fields: [
      { key: "gigTitle", label: "Next Gig Headline", placeholder: "e.g. Midnight Sessions Live" },
      { key: "gigVenue", label: "Gig Venue Name", placeholder: "Leave blank if unbooked" },
      { key: "gigCity", label: "Gig City", placeholder: "e.g. Lagos / London" },
      { key: "gigDate", label: "Gig Date", placeholder: "e.g. FRI NOV 28" },
      { key: "gigDoorsTime", label: "Doors / Set Time", placeholder: "e.g. DOORS 8PM" },
      { key: "ticketUrl", label: "Ticket Link", placeholder: "e.g. tickets.artist.com" },
    ],
  },
  {
    id: "booking",
    label: "Booking, Management & Social",
    fields: [
      { key: "bookingEmail", label: "Booking Email", placeholder: "e.g. bookings@..." },
      { key: "bookingPhone", label: "Booking Phone / WhatsApp", placeholder: "Direct rep phone" },
      { key: "bookingAgent", label: "Management / Agent", placeholder: "Agency or rep name" },
      { key: "socialHandle", label: "Official Social Handle", placeholder: "e.g. @artistname" },
      { key: "downloadUrl", label: "Mixtape / Download URL", placeholder: "Direct fan link" },
    ],
  },
  {
    id: "club",
    label: "Club Night (Optional)",
    fields: [
      { key: "clubName", label: "Nightclub Name", placeholder: "Club venue (if booked)" },
      { key: "clubCity", label: "Club City", placeholder: "Club city" },
      { key: "clubDate", label: "Club Date", placeholder: "e.g. SAT DEC 06" },
      { key: "clubTime", label: "Club Set Time", placeholder: "e.g. 11:30 PM – 2:00 AM" },
    ],
  },
  {
    id: "tour",
    label: "Weekend Tour (Optional)",
    fields: [
      { key: "tourTitle", label: "Weekend Tour Title", placeholder: "e.g. 3-City Weekend Run" },
      { key: "tourDatesSummary", label: "Weekend Tour Dates", placeholder: "e.g. DEC 12 – DEC 14" },
      { key: "tourCities", label: "Tour Cities / Stops", placeholder: "e.g. Abuja • Accra • Lagos" },
    ],
  },
  {
    id: "listening",
    label: "Listening Party (Optional)",
    fields: [
      { key: "listeningPartyVenue", label: "Listening Party Venue", placeholder: "Venue or Live Stream" },
      { key: "listeningPartyDate", label: "Listening Party Date", placeholder: "e.g. THU NOV 20" },
      { key: "listeningPartyTime", label: "Listening Party Time", placeholder: "e.g. 7:00 PM" },
      { key: "listeningPartyRsvp", label: "Listening Party RSVP", placeholder: "e.g. Free RSVP via link" },
    ],
  },
  {
    id: "recap",
    label: "Recap Highlight (Optional)",
    fields: [
      { key: "recapHeadline", label: "Recap Headline", placeholder: "Verified milestone or moment" },
      { key: "recapVenueOrCity", label: "Recap Venue / City", placeholder: "City or venue of moment" },
      { key: "recapSubline", label: "Recap Story Note", placeholder: "Honest recap highlight" },
    ],
  },
];

const STAGE_FILTERS: Array<{ key: "all" | CampaignStageKey; label: string }> = [
  { key: "all", label: "All Stages" },
  { key: "foundation", label: "1. Foundation" },
  { key: "pre_release", label: "2. Pre-release" },
  { key: "release_day", label: "3. Release Day" },
  { key: "post_release", label: "4. Post-release" },
];

function getPackageStatusBadge(status?: string): { label: string; cls: string } {
  switch (status) {
    case "delivered":
      return { label: "Delivered to Artist", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35" };
    case "approved_ready_to_deliver":
      return { label: "Approved · Ready to Deliver", cls: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35" };
    case "changes_requested":
      return { label: "Adjustments Requested", cls: "bg-orange-500/15 text-orange-300 border-orange-500/35" };
    case "pending_founder_review":
      return { label: "Pending Founder Review", cls: "bg-amber-500/15 text-amber-300 border-amber-500/35" };
    case "failed":
      return { label: "Assembly Failed", cls: "bg-red-500/15 text-red-300 border-red-500/35" };
    default:
      return { label: "Not Assembled", cls: "bg-zinc-800 text-zinc-400 border-zinc-700" };
  }
}

export function CampaignPackageApprovalPanel({
  onNotify,
  initialReleaseId,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  initialReleaseId?: string | null;
}) {
  const [entries, setEntries] = useState<AdminProductionCampaignEntry[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(initialReleaseId || null);
  const [stageFilter, setStageFilter] = useState<"all" | CampaignStageKey>("all");
  const [activeView, setActiveView] = useState<"rollout" | "promo_pack">("rollout");
  const [selectedSuiteId, setSelectedSuiteId] = useState<CampaignTemplateSuiteId>("classic_rollout");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [assemblingId, setAssemblingId] = useState<string | null>(null);
  const [delivering, setDelivering] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);
  const [approvingPromoAll, setApprovingPromoAll] = useState(false);
  const [showDetailsEditor, setShowDetailsEditor] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [promoDetailsForm, setPromoDetailsForm] = useState<PromoPackDetails>({});
  const [showDistEditor, setShowDistEditor] = useState(false);
  const [savingDist, setSavingDist] = useState(false);
  const [distForm, setDistForm] = useState<{
    distributionStatus: ReleaseDistributionStatus;
    distributionNotes: string;
    preSaveUrl: string;
    smartLinkUrl: string;
    spotify: string;
    appleMusic: string;
  }>({
    distributionStatus: "not_submitted",
    distributionNotes: "",
    preSaveUrl: "",
    smartLinkUrl: "",
    spotify: "",
    appleMusic: "",
  });

  // Inline note / regeneration modals
  const [activeNoteTarget, setActiveNoteTarget] = useState<{
    key: string;
    mode: "adjust" | "regenerate";
    targetType: "deliverable" | "promo_post";
  } | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [previewItem, setPreviewItem] = useState<CampaignDeliverableItem | null>(null);
  const [previewPromoPost, setPreviewPromoPost] = useState<PromoPackPostItem | null>(null);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.production.campaigns.list();
      setEntries(res.campaigns || []);
      setSummary(res.summary || null);
      if (!selectedReleaseId && res.campaigns?.length > 0) {
        setSelectedReleaseId(res.campaigns[0].releaseId);
      }
    } catch (err: any) {
      onNotify(err?.message || "Failed to load release campaign packages", "error");
    } finally {
      setLoading(false);
    }
  }, [onNotify, selectedReleaseId]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.releaseId === selectedReleaseId) || entries[0] || null,
    [entries, selectedReleaseId]
  );

  const pkg = selectedEntry?.campaignPackage || null;

  const templateSuites: CampaignTemplateSuiteMeta[] = useMemo(() => {
    const fromApi = summary?.templateSuites;
    return Array.isArray(fromApi) && fromApi.length >= 2 ? fromApi : FALLBACK_TEMPLATE_SUITES;
  }, [summary]);

  useEffect(() => {
    if (
      pkg?.templateSuiteId === "vector_blueprint" ||
      pkg?.templateSuiteId === "streaming_velocity" ||
      pkg?.templateSuiteId === "underground_zine" ||
      pkg?.templateSuiteId === "classic_rollout"
    ) {
      setSelectedSuiteId(pkg.templateSuiteId);
    }
  }, [selectedEntry?.releaseId, pkg?.templateSuiteId]);

  const activeSuiteMeta =
    templateSuites.find((s) => s.id === (pkg?.templateSuiteId || selectedSuiteId)) ||
    templateSuites[0];

  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [previewVariantId, setPreviewVariantId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (previewItem) {
      setPreviewVariantId(previewItem.platformVariants?.[0]?.id);
    }
  }, [previewItem]);

  useEffect(() => {
    setPromoDetailsForm(pkg?.promoPack?.promoDetails || {});
  }, [selectedEntry?.releaseId, pkg?.promoPack?.updatedAt]);

  useEffect(() => {
    if (!selectedEntry) return;
    setDistForm({
      distributionStatus: normalizeDistributionStatus(selectedEntry.distributionStatus),
      distributionNotes: selectedEntry.distributionNotes || "",
      preSaveUrl: selectedEntry.preSaveUrl || "",
      smartLinkUrl: selectedEntry.smartLinkUrl || "",
      spotify: selectedEntry.dspLinks?.spotify || "",
      appleMusic: selectedEntry.dspLinks?.appleMusic || "",
    });
  }, [
    selectedEntry?.releaseId,
    selectedEntry?.distributionStatus,
    selectedEntry?.distributionNotes,
    selectedEntry?.preSaveUrl,
    selectedEntry?.smartLinkUrl,
    selectedEntry?.dspLinks?.spotify,
    selectedEntry?.dspLinks?.appleMusic,
  ]);

  const handleDownloadExport = async (
    item: CampaignDeliverableItem,
    format: "pdf" | "txt" | "json" | "png" | "mp4",
    variantId?: string
  ) => {
    if (!selectedEntry) return;
    const dlKey = `${item.key}_${format}_${variantId || "master"}`;
    setDownloadingKey(dlKey);
    try {
      await api.production.campaigns.downloadExport(selectedEntry.releaseId, item.key, format, variantId);
      onNotify(`Downloaded ${item.title} (${format.toUpperCase()}).`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to download deliverable export", "error");
    } finally {
      setDownloadingKey(null);
    }
  };

  const visibleDeliverables = useMemo(() => {
    if (!pkg?.deliverables) return [];
    return pkg.deliverables.filter((d) =>
      stageFilter === "all" ? true : d.stage === stageFilter
    );
  }, [pkg, stageFilter]);

  const handleAssemble = async (
    releaseId: string,
    forceRegenerate = false,
    remixSeed?: number,
    suiteOverride?: CampaignTemplateSuiteId
  ) => {
    const targetSuite = suiteOverride || selectedSuiteId;
    const targetSuiteMeta = templateSuites.find((s) => s.id === targetSuite) || templateSuites[0];
    setAssemblingId(releaseId);
    try {
      const res = await api.production.campaigns.assemble(releaseId, {
        forceRegenerate,
        templateSuiteId: targetSuite,
        ...(typeof remixSeed === "number" ? { remixSeed } : {}),
      });
      setSelectedSuiteId(targetSuite);
      onNotify(
        res.reused
          ? `Loaded existing ${targetSuiteMeta.shortName} package.`
          : typeof remixSeed === "number"
          ? `Remixed visual vibe & re-assembled ${res.campaignPackage.deliverables.length} deliverables (${targetSuiteMeta.shortName}).`
          : `Assembled ${res.campaignPackage.deliverables.length} deliverables with ${targetSuiteMeta.name} v${targetSuiteMeta.version}.`,
        "success"
      );
      await loadCampaigns();
      setSelectedReleaseId(releaseId);
    } catch (err: any) {
      onNotify(err?.message || "Failed to assemble campaign package", "error");
    } finally {
      setAssemblingId(null);
    }
  };

  const handleApproveOne = async (releaseId: string, key: string) => {
    setBusyKey(key);
    try {
      await api.production.campaigns.reviewDeliverable(releaseId, key, { action: "approve" });
      onNotify("Deliverable approved.", "success");
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Failed to approve deliverable", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitNoteAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry || !activeNoteTarget) return;
    if (activeNoteTarget.mode === "adjust" && !noteInput.trim()) return;
    setBusyKey(activeNoteTarget.key);
    try {
      if (activeNoteTarget.targetType === "promo_post") {
        await api.production.campaigns.reviewPromoPackPost(
          selectedEntry.releaseId,
          activeNoteTarget.key,
          {
            action: activeNoteTarget.mode === "adjust" ? "request_adjustment" : "regenerate",
            note: noteInput.trim() || undefined,
            directionOverride: activeNoteTarget.mode === "regenerate" ? noteInput.trim() : undefined,
          }
        );
        onNotify(
          activeNoteTarget.mode === "adjust"
            ? "Promo poster adjustment requested. Delivery gated until regenerated."
            : "1080×1080 promo poster regenerated & contact sheet refreshed.",
          "success"
        );
      } else {
        await api.production.campaigns.reviewDeliverable(
          selectedEntry.releaseId,
          activeNoteTarget.key,
          {
            action: activeNoteTarget.mode === "adjust" ? "request_adjustment" : "regenerate",
            note: noteInput.trim() || undefined,
            directionOverride: activeNoteTarget.mode === "regenerate" ? noteInput.trim() : undefined,
          }
        );
        onNotify(
          activeNoteTarget.mode === "adjust"
            ? "Adjustment requested. Delivery remains gated until resolved."
            : "Deliverable regenerated with fresh PNG & updated copy.",
          "success"
        );
      }
      setActiveNoteTarget(null);
      setNoteInput("");
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Action failed", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleApprovePromoPost = async (releaseId: string, postKey: string) => {
    setBusyKey(postKey);
    try {
      await api.production.campaigns.reviewPromoPackPost(releaseId, postKey, { action: "approve" });
      onNotify("Promo Pack poster approved.", "success");
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Failed to approve promo poster", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleApproveAllPromoPosts = async () => {
    if (!selectedEntry) return;
    setApprovingPromoAll(true);
    try {
      const res = await api.production.campaigns.approveAllPromoPackPosts(selectedEntry.releaseId, false);
      if (res.remainingBlockedCount > 0) {
        onNotify(
          `Approved ${res.approvedNowCount} pending promo poster(s). ${res.remainingBlockedCount} with requested adjustments require regeneration.`,
          "info"
        );
      } else {
        onNotify("All 10 Promo Pack posters (1080×1080) approved!", "success");
      }
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Approve all promo posts failed", "error");
    } finally {
      setApprovingPromoAll(false);
    }
  };

  const handleSavePromoDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry) return;
    setSavingDetails(true);
    try {
      await api.production.campaigns.updatePromoPackDetails(selectedEntry.releaseId, promoDetailsForm);
      onNotify("Verified promo details saved and all 10 1080×1080 posters re-rendered.", "success");
      setShowDetailsEditor(false);
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Failed to save promo details", "error");
    } finally {
      setSavingDetails(false);
    }
  };

  const handleSaveDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry) return;
    setSavingDist(true);
    try {
      await api.production.campaigns.updateDistribution(selectedEntry.releaseId, {
        distributionStatus: distForm.distributionStatus,
        distributionNotes: distForm.distributionNotes.trim(),
        preSaveUrl: distForm.preSaveUrl.trim(),
        smartLinkUrl: distForm.smartLinkUrl.trim(),
        dspLinks: {
          spotify: distForm.spotify.trim(),
          appleMusic: distForm.appleMusic.trim(),
        },
      });
      onNotify("Verified DSP distribution status and release links.", "success");
      setShowDistEditor(false);
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Failed to verify distribution links", "error");
    } finally {
      setSavingDist(false);
    }
  };

  const handleDownloadPromoAsset = async (
    kind: "contact_sheet" | "zip" | "post",
    post?: PromoPackPostItem
  ) => {
    if (!selectedEntry) return;
    const dlKey = `promo_${kind}_${post?.key || "all"}`;
    setDownloadingKey(dlKey);
    try {
      if (kind === "contact_sheet") {
        await api.production.campaigns.downloadPromoPackContactSheet(selectedEntry.releaseId);
        onNotify("Downloaded 10-post Promo Pack Contact Sheet PNG.", "success");
      } else if (kind === "zip") {
        await api.production.campaigns.downloadPromoPackZip(selectedEntry.releaseId);
        onNotify("Downloaded complete 10-post 1080×1080 Promo Pack (.zip).", "success");
      } else if (post) {
        await api.production.campaigns.downloadPromoPackPostPng(selectedEntry.releaseId, post.key);
        onNotify(`Downloaded #${post.index} ${post.title} (1080×1080 PNG).`, "success");
      }
    } catch (err: any) {
      onNotify(err?.message || "Failed to download promo pack file", "error");
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleApproveAll = async () => {
    if (!selectedEntry) return;
    setApprovingAll(true);
    try {
      const res = await api.production.campaigns.approveAll(selectedEntry.releaseId, false);
      if (res.remainingBlockedCount > 0) {
        onNotify(
          `Approved ${res.approvedNowCount} pending item(s). ${res.remainingBlockedCount} item(s) with requested adjustments still require regeneration or individual approval.`,
          "info"
        );
      } else {
        onNotify(
          `Approved all ${res.campaignPackage.deliverables.length} deliverables. Package is ready to deliver!`,
          "success"
        );
      }
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Approve all failed", "error");
    } finally {
      setApprovingAll(false);
    }
  };

  const handleDeliver = async () => {
    if (!selectedEntry) return;
    setDelivering(true);
    try {
      const res = await api.production.campaigns.deliver(selectedEntry.releaseId);
      onNotify(
        `Delivered campaign package to artist workspace (${res.createdAssetIds.length} Library assets + ${res.createdContentItemIds.length} scheduled Content Calendar posts).`,
        "success"
      );
      await loadCampaigns();
    } catch (err: any) {
      onNotify(err?.message || "Delivery blocked until founder approval completes", "error");
    } finally {
      setDelivering(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Summary Strip */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-red-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Production Brain · 30-Day Campaign Packages (Founder Approval Gate)
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            AI &amp; deterministic templates assemble full 30-day multi-platform release packages. Nothing reaches an artist workspace until you approve and click Deliver.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums">
          {summary && (
            <>
              <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-amber-300">
                Review: {summary.pendingFounderReview + summary.changesRequested}
              </span>
              <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-cyan-300">
                Ready: {summary.approvedReadyToDeliver}
              </span>
              <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                Delivered: {summary.delivered}
              </span>
              {templateSuites.map((suite) => (
                <span
                  key={suite.id}
                  className={`rounded-lg border px-2.5 py-1 ${
                    suite.id === "streaming_velocity"
                      ? "border-cyan-500/35 bg-cyan-950/35 text-cyan-200"
                      : suite.id === "underground_zine"
                      ? "border-amber-500/35 bg-amber-950/35 text-amber-200"
                      : "border-zinc-700 bg-zinc-900 text-zinc-300"
                  }`}
                >
                  {suite.shortName} v{suite.version} ({suite.templateCount})
                </span>
              ))}
            </>
          )}
          <button
            type="button"
            onClick={() => void loadCampaigns()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Two-Column Workbench */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left: Release Campaign Queue */}
        <div className="md:col-span-4 space-y-2 max-h-[780px] overflow-y-auto pr-1">
          {loading && entries.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-500">
              Loading release campaigns...
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-500">
              No active artist releases in workspace catalog yet.
            </div>
          ) : (
            entries.map((entry) => {
              const badge = getPackageStatusBadge(entry.campaignPackage?.status);
              const isSelected = selectedEntry?.releaseId === entry.releaseId;
              const qc = entry.campaignPackage?.qcSummary;
              return (
                <button
                  key={entry.releaseId}
                  type="button"
                  onClick={() => setSelectedReleaseId(entry.releaseId)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
                    isSelected
                      ? "border-red-500 bg-zinc-900"
                      : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{entry.releaseTitle}</p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {entry.artistName} · {entry.releaseType} · Drop {entry.releaseDate}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  {qc ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-zinc-400">
                        <span>
                          {qc.approvedCount}/{qc.totalDeliverables} rollout
                          {entry.campaignPackage?.promoPack
                            ? ` · ${entry.campaignPackage.promoPack.qcSummary.approvedCount}/10 promo`
                            : ""}
                          {qc.adjustmentRequestedCount > 0 ? ` · ${qc.adjustmentRequestedCount} adj` : ""}
                        </span>
                        <span>DNA {entry.campaignPackage?.dnaCompletenessScore}%</span>
                      </div>
                      <p
                        className={`text-[10px] font-medium ${
                          entry.campaignPackage?.templateSuiteId === "vector_blueprint"
                            ? "text-sky-300"
                            : entry.campaignPackage?.templateSuiteId === "streaming_velocity"
                            ? "text-cyan-300"
                            : entry.campaignPackage?.templateSuiteId === "underground_zine"
                            ? "text-amber-300"
                            : "text-zinc-500"
                        }`}
                      >
                        {entry.campaignPackage?.templateSuiteId === "vector_blueprint"
                          ? "Vector Blueprint v6.0.0"
                          : entry.campaignPackage?.templateSuiteId === "streaming_velocity"
                          ? "Streaming Velocity v4.0.0"
                          : entry.campaignPackage?.templateSuiteId === "underground_zine"
                          ? "Underground Zine v5.0.0"
                          : "Editorial Launch v3.1.0"}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[10px] text-zinc-500">
                      Eligible for automated campaign rollout assembly
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Right: Single-Screen Founder Review Package */}
        <div className="md:col-span-8">
          {!selectedEntry ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-10 text-center text-xs text-zinc-500">
              Select a release from the left column to assemble or inspect its 30-day campaign package.
            </div>
          ) : !pkg ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-7 space-y-6">
              <div className="text-center space-y-2">
                <Layers className="w-8 h-8 text-red-400 mx-auto" />
                <h3 className="text-base font-bold text-white">
                  Choose a Campaign Template for &ldquo;{selectedEntry.releaseTitle}&rdquo;
                </h3>
                <p className="text-xs text-zinc-400 max-w-xl mx-auto">
                  Pick between four completely different visual &amp; rollout systems. Artist DNA, cover art, and release metadata automatically anchor whichever suite you build.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-left">
                {templateSuites.map((suite) => {
                  const isPicked = selectedSuiteId === suite.id;
                  const isStreaming = suite.id === "streaming_velocity";
                  const isZine = suite.id === "underground_zine";
                  const isVector = suite.id === "vector_blueprint";
                  return (
                    <button
                      key={suite.id}
                      type="button"
                      onClick={() => setSelectedSuiteId(suite.id)}
                      className={`rounded-xl border p-4 transition-colors cursor-pointer space-y-2.5 ${
                        isPicked
                          ? isVector
                            ? "border-sky-400 bg-sky-950/25"
                            : isStreaming
                            ? "border-cyan-400 bg-cyan-950/25"
                            : isZine
                            ? "border-amber-400 bg-amber-950/25"
                            : "border-red-500 bg-zinc-900"
                          : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-600"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isStreaming ? (
                            <Radio className="w-4 h-4 text-cyan-300 shrink-0" />
                          ) : isZine ? (
                            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                          ) : (
                            <Layers className="w-4 h-4 text-red-400 shrink-0" />
                          )}
                          <span className="text-sm font-bold text-white truncate">{suite.name}</span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-300">
                          v{suite.version} · {suite.templateCount}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{suite.tagline}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] font-mono text-zinc-400">
                        <span className={isStreaming ? "text-cyan-300" : isZine ? "text-amber-300" : "text-red-300"}>
                          {suite.visualStyle}
                        </span>
                        <span>·</span>
                        <span>{suite.cadenceWindow}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="text-center">
                <button
                  type="button"
                  disabled={assemblingId === selectedEntry.releaseId || selectedEntry.releaseStatus === "cancelled"}
                  onClick={() => void handleAssemble(selectedEntry.releaseId, false, undefined, selectedSuiteId)}
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Cpu className="w-4 h-4" />
                  <span>
                    {assemblingId === selectedEntry.releaseId
                      ? "Assembling Campaign Package..."
                      : `Assemble ${templateSuites.find((s) => s.id === selectedSuiteId)?.shortName || "Campaign"} Package`}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
              {/* Package Control Header */}
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-zinc-800 pb-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-white">{pkg.releaseTitle}</h3>
                    <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getPackageStatusBadge(pkg.status).cls}`}>
                      {getPackageStatusBadge(pkg.status).label}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                      {pkg.earliestScheduledDate} → {pkg.latestScheduledDate} ({pkg.campaignSpanDays}d)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{pkg.contextBrief.summary}</p>
                  <p className="text-[11px] font-mono text-zinc-500">
                    {pkg.aiProvenance?.summary}
                  </p>
                  {pkg.contextBrief?.styleArchetypeName && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
                      <span>
                        Style: {pkg.contextBrief.styleArchetypeName}
                        {pkg.contextBrief.styleSignature?.themeMode ? ` (${pkg.contextBrief.styleSignature.themeMode})` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {(pkg.contextBrief.visualPalette || []).slice(0, 4).map((hex, i) => (
                          <span
                            key={`${hex}_${i}`}
                            title={hex}
                            className="w-2.5 h-2.5 rounded-full border border-zinc-700"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={assemblingId === selectedEntry.releaseId}
                    onClick={() =>
                      void handleAssemble(
                        selectedEntry.releaseId,
                        true,
                        undefined,
                        (pkg.templateSuiteId as CampaignTemplateSuiteId) || "classic_rollout"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${assemblingId === selectedEntry.releaseId ? "animate-spin" : ""}`} />
                    <span>Rebuild All</span>
                  </button>
                  <button
                    type="button"
                    disabled={approvingAll || pkg.qcSummary.approvedCount === pkg.qcSummary.totalDeliverables}
                    onClick={() => void handleApproveAll()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{approvingAll ? "Approving..." : "Approve All Pending"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      delivering ||
                      pkg.qcSummary.approvedCount !== pkg.qcSummary.totalDeliverables ||
                      (Boolean(pkg.promoPack?.enabled) &&
                        pkg.promoPack!.qcSummary.approvedCount !== pkg.promoPack!.qcSummary.totalPosts)
                    }
                    onClick={() => void handleDeliver()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {delivering
                        ? "Delivering..."
                        : pkg.status === "delivered"
                        ? "Re-Sync Delivery"
                        : "Deliver Package to Artist"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Visual Revision Upgrade Banner */}
              {(selectedEntry.needsVisualUpgrade ||
                (summary?.renderRevision && pkg.renderRevision !== summary.renderRevision)) && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Updated Studio Artboards Available</span>
                    </p>
                    <p className="text-[11px] text-amber-200/80">
                      This package was rendered with an older artboard revision. Rebuild to apply the latest textured print, vinyl &amp; contrast upgrades without changing your suite choice.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={assemblingId === selectedEntry.releaseId}
                    onClick={() =>
                      void handleAssemble(
                        selectedEntry.releaseId,
                        true,
                        undefined,
                        (pkg.templateSuiteId as CampaignTemplateSuiteId) || "classic_rollout"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-xs font-bold text-zinc-950 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${assemblingId === selectedEntry.releaseId ? "animate-spin" : ""}`} />
                    <span>Upgrade Visuals Now</span>
                  </button>
                </div>
              )}

              {/* Template Suite Switcher Bar */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      Active Template Suite:
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        activeSuiteMeta.id === "vector_blueprint"
                          ? "text-sky-300"
                          : activeSuiteMeta.id === "streaming_velocity"
                          ? "text-cyan-300"
                          : activeSuiteMeta.id === "underground_zine"
                          ? "text-amber-300"
                          : "text-white"
                      }`}
                    >
                      {activeSuiteMeta.name} v{pkg.templateLibraryVersion}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      · {activeSuiteMeta.visualStyle}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {activeSuiteMeta.tagline}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {templateSuites.map((suite) => {
                    const isCurrent = (pkg.templateSuiteId || "classic_rollout") === suite.id;
                    const isVector = suite.id === "vector_blueprint";
                    const isStreaming = suite.id === "streaming_velocity";
                    const isZine = suite.id === "underground_zine";
                    return (
                      <button
                        key={suite.id}
                        type="button"
                        disabled={assemblingId === selectedEntry.releaseId || isCurrent}
                        onClick={() => void handleAssemble(selectedEntry.releaseId, true, undefined, suite.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                          isCurrent
                            ? isVector
                              ? "border-sky-400/70 bg-sky-500/20 text-sky-200 cursor-default"
                              : isStreaming
                              ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200 cursor-default"
                              : isZine
                              ? "border-amber-400/70 bg-amber-500/20 text-amber-200 cursor-default"
                              : "border-red-500/70 bg-red-500/15 text-red-200 cursor-default"
                            : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer disabled:opacity-50"
                        }`}
                      >
                        {isVector ? (
                          <Layers className="w-3 h-3" />
                        ) : isStreaming ? (
                          <Radio className="w-3 h-3" />
                        ) : isZine ? (
                          <Sparkles className="w-3 h-3" />
                        ) : (
                          <Layers className="w-3 h-3" />
                        )}
                        <span>
                          {isCurrent
                            ? `Active: ${suite.shortName} (${suite.templateCount})`
                            : `Switch to ${suite.shortName} (${suite.templateCount})`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* View Switcher: 30-Day Rollout vs 10-Post Promo Pack */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveView("rollout")}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                      activeView === "rollout"
                        ? "bg-red-600 text-white"
                        : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>30-Day Rollout ({pkg.deliverables.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("promo_pack")}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                      activeView === "promo_pack"
                        ? "bg-red-600 text-white"
                        : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white"
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" />
                    <span>
                      10-Post Artist Promo Pack ({pkg.promoPack?.posts.length || 0} · 1080×1080)
                    </span>
                    {pkg.promoPack && (
                      <span className="ml-1 rounded bg-black/40 px-1.5 py-0.5 text-[10px] font-mono tabular-nums">
                        {pkg.promoPack.qcSummary.approvedCount}/{pkg.promoPack.qcSummary.totalPosts}
                      </span>
                    )}
                  </button>
                </div>

                {pkg.promoPack && (
                  <button
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => void handleDownloadPromoAsset("zip")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <Package className="w-3.5 h-3.5 text-red-400" />
                    <span>Download Complete 10-Post Pack (.zip)</span>
                  </button>
                )}
              </div>

              {/* DSP & Distribution Verification Strip */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      DSP Distribution:
                    </span>
                    <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                      {getDistributionStatusMeta(selectedEntry.distributionStatus).label}
                    </span>
                    {selectedEntry.distributionPath === "keedohub_assisted" && (
                      <span className="rounded border border-red-500/40 bg-red-950/40 px-2 py-0.5 text-[10px] font-bold uppercase text-red-200">
                        KeedoHub Assisted
                      </span>
                    )}
                    {selectedEntry.distributionPath === "independent" && (
                      <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-300">
                        Independent
                      </span>
                    )}
                    {selectedEntry.distributionRequestId && (
                      <span className="font-mono text-[10px] text-zinc-400">
                        Req: {selectedEntry.distributionRequestId}
                      </span>
                    )}
                    {selectedEntry.smartLinkUrl && (
                      <a
                        href={selectedEntry.smartLinkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-cyan-300 hover:underline truncate max-w-[200px]"
                      >
                        Smart Link
                      </a>
                    )}
                    {selectedEntry.preSaveUrl && (
                      <a
                        href={selectedEntry.preSaveUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-amber-300 hover:underline truncate max-w-[200px]"
                      >
                        Pre-Save
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDistEditor((v) => !v)}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:text-white cursor-pointer"
                  >
                    {showDistEditor ? "Close DSP Check" : "Verify DSP Links"}
                  </button>
                </div>

                {!showDistEditor && selectedEntry.distributionNotes && (
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    <span className="font-semibold text-zinc-300">Notes:</span> {selectedEntry.distributionNotes}
                  </p>
                )}

                {showDistEditor && (
                  <form onSubmit={handleSaveDistribution} className="space-y-2 pt-2 border-t border-zinc-800">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      <select
                        value={distForm.distributionStatus}
                        onChange={(e) =>
                          setDistForm((prev) => ({
                            ...prev,
                            distributionStatus: e.target.value as any,
                          }))
                        }
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {DISTRIBUTION_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="url"
                        value={distForm.preSaveUrl}
                        onChange={(e) => setDistForm((p) => ({ ...p, preSaveUrl: e.target.value }))}
                        placeholder="Pre-Save URL"
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="url"
                        value={distForm.smartLinkUrl}
                        onChange={(e) => setDistForm((p) => ({ ...p, smartLinkUrl: e.target.value }))}
                        placeholder="Smart Link URL"
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="url"
                        value={distForm.spotify}
                        onChange={(e) => setDistForm((p) => ({ ...p, spotify: e.target.value }))}
                        placeholder="Spotify URL"
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="url"
                        value={distForm.appleMusic}
                        onChange={(e) => setDistForm((p) => ({ ...p, appleMusic: e.target.value }))}
                        placeholder="Apple Music URL"
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={distForm.distributionNotes}
                        onChange={(e) => setDistForm((p) => ({ ...p, distributionNotes: e.target.value }))}
                        placeholder="Distribution status note (visible to artist)"
                        maxLength={600}
                        className="flex-1 min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      />
                      <button
                        type="submit"
                        disabled={savingDist}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {savingDist ? "Saving..." : "Verify & Save"}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Readiness & Gate Notice */}
              {(pkg.qcSummary.approvedCount !== pkg.qcSummary.totalDeliverables ||
                (Boolean(pkg.promoPack?.enabled) &&
                  pkg.promoPack!.qcSummary.approvedCount !== pkg.promoPack!.qcSummary.totalPosts)) && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                    <span>
                      Individual approvals unlock each item immediately for the artist. Full calendar &amp; ZIP bundle delivery requires all approvals: Rollout {pkg.qcSummary.approvedCount}/{pkg.qcSummary.totalDeliverables}
                      {pkg.promoPack ? ` · Promo Pack ${pkg.promoPack.qcSummary.approvedCount}/10` : ""}
                      {(pkg.qcSummary.adjustmentRequestedCount > 0 || (pkg.promoPack?.qcSummary.adjustmentRequestedCount || 0) > 0)
                        ? " — resolve requested adjustments before full delivery."
                        : "."}
                    </span>
                  </div>
                </div>
              )}

              {activeView === "promo_pack" ? (
                pkg.promoPack ? (
                  <div className="space-y-4">
                    {/* Promo Pack Controls & Honest Notices */}
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <h4 className="text-sm font-bold text-white">
                            10-Post 1080×1080 Promo Pack · Editorial Suite v{pkg.promoPack.libraryVersion}
                          </h4>
                          <p className="text-[11px] text-zinc-400">
                            Cover Art: {pkg.promoPack.usedCoverArt ? "Real Release Cover Integrated" : "Identity Plate"} · Artist Photo:{" "}
                            {pkg.promoPack.usedArtistPhoto ? "Verified Portrait Layered" : "Silhouette / Cover Framing"} · Placeholders:{" "}
                            {pkg.promoPack.qcSummary.postsWithPlaceholdersCount}/10 posts
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowDetailsEditor((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{showDetailsEditor ? "Hide Show / Booking Inputs" : "Edit Real Show & Booking Details"}</span>
                          </button>
                          <button
                            type="button"
                            disabled={
                              approvingPromoAll ||
                              pkg.promoPack.qcSummary.approvedCount === pkg.promoPack.qcSummary.totalPosts
                            }
                            onClick={() => void handleApproveAllPromoPosts()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-40"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{approvingPromoAll ? "Approving..." : "Approve All 10 Posters"}</span>
                          </button>
                        </div>
                      </div>

                      {pkg.promoPack.honestNotices.length > 0 && (
                        <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-[11px] text-zinc-300 space-y-1">
                          {pkg.promoPack.honestNotices.map((notice, i) => (
                            <p key={i}>• {notice}</p>
                          ))}
                        </div>
                      )}

                      {showDetailsEditor && (
                        <form onSubmit={handleSavePromoDetails} className="rounded-xl border border-zinc-700 bg-zinc-950 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-white">
                              Verified Show, Club, Tour, Booking &amp; Social Details (Blank = Honest Editable Placeholder)
                            </p>
                          </div>
                          <div className="space-y-2.5">
                            {PROMO_DETAIL_GROUPS.map((group, idx) => {
                              const filledCount = group.fields.filter((f) =>
                                String(promoDetailsForm[f.key] || "").trim().length > 0
                              ).length;
                              return (
                                <details
                                  key={group.id}
                                  open={idx < 2 || filledCount > 0}
                                  className="rounded-lg border border-zinc-800 bg-zinc-900/50 overflow-hidden"
                                >
                                  <summary className="px-3 py-2 text-[11px] font-bold text-zinc-200 cursor-pointer flex items-center justify-between hover:bg-zinc-800/50">
                                    <span>{group.label}</span>
                                    <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                                      {filledCount}/{group.fields.length} filled
                                    </span>
                                  </summary>
                                  <div className="p-3 pt-2 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {group.fields.map((field) => (
                                      <div key={field.key}>
                                        <label className="block text-[10px] font-mono uppercase text-zinc-400 mb-1">
                                          {field.label}
                                        </label>
                                        <input
                                          type="text"
                                          value={(promoDetailsForm[field.key] as string) || ""}
                                          onChange={(e) =>
                                            setPromoDetailsForm((prev) => ({
                                              ...prev,
                                              [field.key]: e.target.value,
                                            }))
                                          }
                                          placeholder={field.placeholder}
                                          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </details>
                              );
                            })}
                          </div>
                          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
                            <button
                              type="button"
                              onClick={() => setShowDetailsEditor(false)}
                              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={savingDetails}
                              className="rounded-lg bg-red-600 hover:bg-red-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                            >
                              {savingDetails ? "Re-rendering 10 Posters..." : "Save Details & Re-render Pack"}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Contact Sheet Preview */}
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                          Contact Sheet (All 10 Designs · 1080×1080 Exports)
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={Boolean(downloadingKey)}
                            onClick={() => void handleDownloadPromoAsset("contact_sheet")}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:text-white cursor-pointer disabled:opacity-50"
                          >
                            <Download className="w-3 h-3" />
                            <span>Contact Sheet PNG</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(downloadingKey)}
                            onClick={() => void handleDownloadPromoAsset("zip")}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            <Package className="w-3 h-3" />
                            <span>Complete Pack (.zip)</span>
                          </button>
                        </div>
                      </div>
                      <div className="rounded-lg border border-zinc-800 bg-black overflow-hidden">
                        <img
                          src={pkg.promoPack.contactSheetUrl}
                          alt={`${pkg.releaseTitle} 10-Post Contact Sheet`}
                          className="w-full h-auto object-contain"
                        />
                      </div>
                    </div>

                    {/* All 10 Promo Post Cards */}
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                      {pkg.promoPack.posts.map((post) => {
                        const isBusy = busyKey === post.key;
                        const statusCls =
                          post.approvalStatus === "approved"
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                            : post.approvalStatus === "adjustment_requested"
                            ? "bg-orange-500/15 text-orange-300 border-orange-500/35"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/35";
                        const statusText =
                          post.approvalStatus === "approved"
                            ? "Approved"
                            : post.approvalStatus === "adjustment_requested"
                            ? "Adjustment Needed"
                            : "Pending Review";

                        return (
                          <div
                            key={post.key}
                            className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3 flex flex-col justify-between"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start gap-3">
                                <button
                                  type="button"
                                  onClick={() => setPreviewPromoPost(post)}
                                  className="w-28 h-28 rounded-lg border border-zinc-700 bg-black overflow-hidden shrink-0 cursor-pointer hover:opacity-90"
                                  title="Inspect full 1080×1080 poster"
                                >
                                  <img
                                    src={post.visualPreviewUrl}
                                    alt={post.title}
                                    className="w-full h-full object-contain"
                                  />
                                </button>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span className="text-[10px] font-mono uppercase text-zinc-400">
                                      #{String(post.index).padStart(2, "0")} · 1080×1080 · v{post.versionNumber}
                                    </span>
                                    <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${statusCls}`}>
                                      {statusText}
                                    </span>
                                  </div>
                                  <h4 className="text-xs font-bold text-white leading-snug">{post.title}</h4>
                                  <p className="text-[11px] text-zinc-400 line-clamp-2">{post.creativePurpose}</p>
                                  <p className="text-[10px] font-mono text-cyan-300/90 truncate">
                                    {post.compositionDirection}
                                  </p>
                                </div>
                              </div>

                              {post.hasPlaceholders && (
                                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-200">
                                  Editable placeholders: {post.missingPlaceholders.join(", ")}
                                </div>
                              )}

                              {post.adjustmentReason && (
                                <p className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-orange-200">
                                  Adjustment note: {post.adjustmentReason}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy || post.approvalStatus === "approved"}
                                  onClick={() => void handleApprovePromoPost(selectedEntry.releaseId, post.key)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-40"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setActiveNoteTarget({
                                      key: post.key,
                                      mode: "adjust",
                                      targetType: "promo_post",
                                    });
                                    setNoteInput(post.adjustmentReason || "");
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>Adjust</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setActiveNoteTarget({
                                      key: post.key,
                                      mode: "regenerate",
                                      targetType: "promo_post",
                                    });
                                    setNoteInput("");
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                                >
                                  <RefreshCw className={`w-3 h-3 ${isBusy ? "animate-spin" : ""}`} />
                                  <span>Regenerate</span>
                                </button>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={Boolean(downloadingKey)}
                                  onClick={() => void handleDownloadPromoAsset("post", post)}
                                  className="text-[11px] font-bold text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>1080 PNG</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPreviewPromoPost(post)}
                                  className="text-[11px] font-bold text-red-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Inspect</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-400">
                    Promo Pack not generated on this legacy package yet. Click &ldquo;Rebuild All&rdquo; above to assemble the 10-post 1080×1080 Promo Pack.
                  </div>
                )
              ) : (
                <>
                  {pkg.honestReadinessNotes.length > 0 && (
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-3.5 py-2.5 text-[11px] text-zinc-400 space-y-1">
                      <p className="font-bold text-zinc-300">
                        Readiness &amp; DNA Context ({pkg.dnaCompletenessScore}% complete)
                      </p>
                      {pkg.honestReadinessNotes.map((note, idx) => (
                        <p key={idx}>• {note}</p>
                      ))}
                    </div>
                  )}

                  {/* Visual Contact Sheet Strip (All Deliverables at a Glance) */}
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-zinc-200 uppercase tracking-wider font-mono">
                        Campaign Contact Sheet ({pkg.deliverables.length} Deliverables · Chronological)
                      </span>
                      <span className="text-zinc-400 font-mono">
                        Click any frame to inspect artboard, QC &amp; variants
                      </span>
                    </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-9 gap-2">
                  {pkg.deliverables.map((d) => {
                    const ringCls =
                      d.approvalStatus === "approved"
                        ? "border-emerald-500/70"
                        : d.approvalStatus === "adjustment_requested"
                        ? "border-orange-500"
                        : "border-zinc-700 hover:border-red-400";
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setPreviewItem(d)}
                        title={`${d.offsetLabel} · ${d.title}`}
                        className={`group relative rounded-lg border ${ringCls} bg-black overflow-hidden text-left cursor-pointer`}
                      >
                        <div className="aspect-square w-full bg-zinc-950 flex items-center justify-center overflow-hidden">
                          <img
                            src={d.visualPreviewUrl}
                            alt={d.title}
                            className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="px-1.5 py-1 bg-zinc-950/95 border-t border-zinc-800 flex items-center justify-between gap-1 text-[9px] font-mono">
                          <span className="text-zinc-200 font-bold truncate">{d.offsetLabel}</span>
                          {!d.qcPassed ? (
                            <AlertTriangle className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                          ) : d.approvalStatus === "approved" ? (
                            <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stage Filter Bar */}
              <div className="flex flex-wrap items-center gap-1.5">
                {STAGE_FILTERS.map((st) => {
                  const stageCount =
                    st.key === "all"
                      ? pkg.deliverables.length
                      : pkg.deliverables.filter((d) => d.stage === st.key).length;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setStageFilter(st.key)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                        stageFilter === st.key
                          ? "bg-red-600 text-white"
                          : "border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {st.label} ({stageCount})
                    </button>
                  );
                })}
              </div>

              {/* Deliverable Cards Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                {visibleDeliverables.map((d) => {
                  const isBusy = busyKey === d.key;
                  const statusCls =
                    d.approvalStatus === "approved"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                      : d.approvalStatus === "adjustment_requested"
                      ? "bg-orange-500/15 text-orange-300 border-orange-500/35"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/35";
                  const statusText =
                    d.approvalStatus === "approved"
                      ? "Approved"
                      : d.approvalStatus === "adjustment_requested"
                      ? "Adjustment Needed"
                      : "Pending Review";

                  return (
                    <div
                      key={d.key}
                      className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(d)}
                            className="w-20 h-20 rounded-lg border border-zinc-700 bg-black overflow-hidden shrink-0 cursor-pointer hover:opacity-90"
                            title="Open large preview"
                          >
                            <img
                              src={d.visualPreviewUrl}
                              alt={d.title}
                              className="w-full h-full object-contain"
                            />
                          </button>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[10px] font-mono uppercase text-zinc-400">
                                {d.offsetLabel}
                                {!isAfterReleaseDayDeliverable(d) ? ` · ${d.scheduledDate}` : ""} · v{d.versionNumber}
                              </span>
                              <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${statusCls}`}>
                                {statusText}
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-white leading-snug">{d.title}</h4>
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {d.carouselSlide && (
                                <span className="rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 text-[9px] font-bold">
                                  Slide {d.carouselSlide.slideIndex}/{d.carouselSlide.totalSlides} · {d.carouselSlide.chapterTitle}
                                </span>
                              )}
                              {d.videoStatus === "rendered_mp4" ? (
                                <span className="rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 px-1.5 py-0.5 text-[9px] font-bold flex items-center gap-1">
                                  <Film className="w-2.5 h-2.5" />
                                  <span>MP4 Motion Loop{d.videoDurationSeconds ? ` (${d.videoDurationSeconds}s)` : ""}</span>
                                </span>
                              ) : isMotionDeliverableAsset(d) ? (
                                <span className="rounded bg-zinc-800 text-purple-200 border border-purple-500/30 px-1.5 py-0.5 text-[9px] font-bold flex items-center gap-1">
                                  <Film className="w-2.5 h-2.5" />
                                  <span>Motion Loop / Storyboard</span>
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[10px] font-mono text-cyan-300/90">
                              {d.provenanceLabel}
                            </p>
                            <p className="text-[10px] text-zinc-400">
                              {isMotionDeliverableAsset(d)
                                ? `Motion Loop${d.videoDurationSeconds ? ` · ${d.videoDurationSeconds}s` : ` · ${d.storyboard?.durationSeconds || 8}s`} · ${d.platformVariants[0]?.aspectRatio || "9:16"}`
                                : `${d.primaryDimensions.label} · ${d.platformVariants.length} variant(s)`}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-[11px] space-y-1">
                          <p className="font-semibold text-zinc-200">{d.headline}</p>
                          <p className="text-zinc-400 line-clamp-2">{d.caption}</p>
                          <p className="text-[10px] font-mono text-zinc-500 truncate">
                            {d.hashtags.join(" ")} · CTA: {d.cta}
                          </p>
                        </div>

                        {!d.qcPassed && (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200 space-y-0.5">
                            <p className="font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                              <span>QC Warning Flagged</span>
                            </p>
                            {(d.qcChecks || [])
                              .filter((q) => !q.passed)
                              .map((q) => (
                                <p key={q.id} className="text-[10px] text-amber-100/90">
                                  • {q.label}: {q.detail}
                                </p>
                              ))}
                          </div>
                        )}

                        {d.qcPassed && !pkg.coverAnchored && d.key === "cover_art_direction" && (
                          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-200">
                            No master release cover uploaded yet; geometric fallback used.
                          </p>
                        )}

                        {d.adjustmentReason && (
                          <p className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1.5 text-[11px] text-orange-200">
                            Adjustment note: {d.adjustmentReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || d.approvalStatus === "approved"}
                            onClick={() => void handleApproveOne(selectedEntry.releaseId, d.key)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-40"
                          >
                            <Check className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setActiveNoteTarget({ key: d.key, mode: "adjust", targetType: "deliverable" });
                              setNoteInput(d.adjustmentReason || "");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Adjust</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setActiveNoteTarget({ key: d.key, mode: "regenerate", targetType: "deliverable" });
                              setNoteInput("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isBusy ? "animate-spin" : ""}`} />
                            <span>Regenerate</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {d.videoStatus === "rendered_mp4" && (
                            <button
                              type="button"
                              disabled={Boolean(downloadingKey)}
                              onClick={() => void handleDownloadExport(d, "mp4")}
                              className="text-[11px] font-bold text-purple-300 hover:text-purple-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>MP4</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPreviewItem(d)}
                            className="text-[11px] font-bold text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Adjustment / Regenerate Direction Modal */}
      {activeNoteTarget && selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitNoteAction}
            className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-950 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {activeNoteTarget.mode === "adjust"
                  ? "Request Deliverable Adjustment"
                  : "Regenerate Deliverable"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveNoteTarget(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              {activeNoteTarget.mode === "adjust"
                ? "Specify what must change before approving. Delivery remains blocked until resolved."
                : "Optionally enter creative direction to stamp into the regenerated PNG and copy."}
            </p>
            <textarea
              rows={3}
              required={activeNoteTarget.mode === "adjust"}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={
                activeNoteTarget.mode === "adjust"
                  ? "e.g. Emphasize evening drop time and shorten caption CTA..."
                  : "Optional creative direction note (e.g. Highlight acoustic guitar bridge)..."
              }
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveNoteTarget(null)}
                className="rounded-xl border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === activeNoteTarget.key}
                className="rounded-xl bg-red-600 hover:bg-red-500 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {activeNoteTarget.mode === "adjust" ? "Save Adjustment Request" : "Regenerate Now"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Preview Modal */}
      {previewItem && selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase text-red-400 font-bold">
                  {previewItem.stageLabel} · {previewItem.offsetLabel}
                  {!isAfterReleaseDayDeliverable(previewItem) ? ` · ${previewItem.scheduledDate}` : ""}
                </p>
                <h3 className="text-base font-bold text-white">{previewItem.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-black p-3 flex flex-col items-center justify-center gap-3">
              {previewItem.videoStatus === "rendered_mp4" && previewItem.videoPreviewUrl ? (
                <div className="w-full flex flex-col items-center gap-2">
                  <video
                    controls
                    autoPlay
                    muted
                    playsInline
                    loop
                    preload="metadata"
                    poster={previewItem.visualPreviewUrl}
                    src={previewItem.videoPreviewUrl}
                    className="max-h-96 w-auto max-w-full rounded border border-zinc-800 bg-zinc-950"
                  />
                  <div className="flex items-center gap-2 text-[10px] font-mono text-purple-300">
                    <Film className="w-3 h-3" />
                    <span>
                      Rendered MP4 · {previewItem.videoWidth || 720}×{previewItem.videoHeight || 1280}
                      {previewItem.videoDurationSeconds ? ` · ${previewItem.videoDurationSeconds}s` : ""}
                      {previewItem.videoHasAudio ? " · AAC Master Audio Muxed" : " · Silent Motion Loop"}
                    </span>
                  </div>
                </div>
              ) : isMotionDeliverableAsset(previewItem) ? (
                <MotionVectorLoopPreview
                  src={previewItem.visualPreviewUrl}
                  alt={previewItem.title}
                  motionPreset={previewItem.motionPreset || "slow_push"}
                  aspectRatio={
                    previewItem.platformVariants.find((v) => v.id === previewVariantId)?.aspectRatio ||
                    previewItem.platformVariants[0]?.aspectRatio ||
                    "9:16"
                  }
                  durationSeconds={previewItem.videoDurationSeconds || previewItem.storyboard?.durationSeconds || 8}
                />
              ) : (
                <img
                  src={previewItem.visualPreviewUrl}
                  alt={previewItem.title}
                  className="max-h-96 object-contain rounded"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-1.5">
                <p className="font-bold text-white">Copy &amp; Smart Link</p>
                <p className="text-zinc-300">{previewItem.caption}</p>
                <p className="font-mono text-[11px] text-zinc-400">{previewItem.hashtags.join(" ")}</p>
                <p className="font-mono text-[11px] text-cyan-300">CTA: {previewItem.cta}</p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-1.5">
                <p className="font-bold text-white">QC Checks &amp; Platform Variants</p>
                {(previewItem.qcChecks || []).map((qc) => (
                  <p key={qc.id} className="text-[11px] text-zinc-300 flex items-center gap-1.5">
                    <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${qc.passed ? "text-emerald-400" : "text-amber-400"}`} />
                    <span>{qc.label} — <span className="text-zinc-400">{qc.detail}</span></span>
                  </p>
                ))}
                {previewItem.platformVariants.length > 0 && (
                  <div className="pt-2 border-t border-zinc-800 flex flex-wrap gap-1.5">
                    {previewItem.platformVariants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setPreviewVariantId(v.id)}
                        className={`rounded-md px-2 py-1 text-[10px] font-bold cursor-pointer ${
                          previewVariantId === v.id
                            ? "bg-red-600 text-white"
                            : "border border-zinc-700 bg-zinc-950 text-zinc-300"
                        }`}
                      >
                        {v.platform} · {v.width}×{v.height}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {previewItem.storyboard && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 space-y-2 text-xs">
                <p className="font-bold text-white flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    Video Storyboard ({previewItem.storyboard.durationSeconds}s · Hook: {previewItem.storyboard.hookWindow})
                  </span>
                </p>
                <div className="space-y-1.5">
                  {previewItem.storyboard.shots.map((s, idx) => (
                    <div key={idx} className="rounded-lg bg-zinc-950 p-2 border border-zinc-800 text-[11px] text-zinc-300">
                      <span className="font-mono text-red-400 mr-2">[{s.timecode}]</span>
                      <span>{s.visualAction}</span>
                      <span className="block text-[10px] text-zinc-500 mt-0.5">
                        Text: &ldquo;{s.textOverlay}&rdquo; · Audio: {s.audioCue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
              <div className="flex flex-wrap items-center gap-2">
                {isMotionDeliverableAsset(previewItem) ? (
                  previewItem.videoStatus === "rendered_mp4" ? (
                    <button
                      type="button"
                      disabled={Boolean(downloadingKey)}
                      onClick={() => void handleDownloadExport(previewItem, "mp4")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/25 cursor-pointer disabled:opacity-50"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Download MP4</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-xs font-bold text-purple-200">
                      <Film className="w-3.5 h-3.5" />
                      <span>Motion Loop (Artist renders MP4)</span>
                    </span>
                  )
                ) : (
                  <>
                    <a
                      href={previewItem.visualPreviewUrl}
                      download={`${previewItem.key}_v${previewItem.versionNumber}.png`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Master PNG</span>
                    </a>
                    {previewVariantId && (
                      <button
                        type="button"
                        disabled={Boolean(downloadingKey)}
                        onClick={() => void handleDownloadExport(previewItem, "png", previewVariantId)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-cyan-200 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Variant PNG</span>
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadExport(previewItem, "pdf")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-50"
                >
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="w-4 h-4 shrink-0">
                    <path d="M6 2.75h8.25L18.75 7.25v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-17.5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                    <path d="M14 2.75v4.5h4.75" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                    <rect x="3" y="12.5" width="14" height="6.5" rx="1.4" fill="#FF1E1E" />
                    <text x="10" y="17.3" textAnchor="middle" fill="#FFFFFF" fontSize="4.9" fontWeight="800" fontFamily="system-ui, sans-serif">PDF</text>
                  </svg>
                  <span>Brief (.pdf)</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadExport(previewItem, "json")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-300 cursor-pointer disabled:opacity-50"
                >
                  <span>Spec (.json)</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-xl bg-red-600 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Full Promo Pack 1080x1080 Poster Inspection Modal */}
      {previewPromoPost && selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase text-red-400 font-bold">
                  Promo Post #{String(previewPromoPost.index).padStart(2, "0")} · 1080×1080 PNG · v{previewPromoPost.versionNumber}
                </p>
                <h3 className="text-base font-bold text-white">{previewPromoPost.title}</h3>
                <p className="text-xs text-zinc-400">{previewPromoPost.creativePurpose}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPromoPost(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-black p-3 flex justify-center">
              {previewPromoPost.videoStatus === "rendered_mp4" && previewPromoPost.videoPreviewUrl ? (
                <video
                  controls
                  autoPlay
                  muted
                  playsInline
                  loop
                  preload="metadata"
                  poster={previewPromoPost.visualPreviewUrl}
                  src={previewPromoPost.videoPreviewUrl}
                  className="max-h-[420px] w-auto object-contain rounded"
                />
              ) : (
                <img
                  src={previewPromoPost.visualPreviewUrl}
                  alt={previewPromoPost.title}
                  className="max-h-[420px] w-auto object-contain rounded"
                />
              )}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 space-y-1.5 text-xs">
              <p className="font-bold text-white">Art Direction &amp; Assets Used</p>
              <p className="text-zinc-300">{previewPromoPost.compositionDirection}</p>
              <p className="text-[11px] font-mono text-zinc-400">
                Cover Integrated: {previewPromoPost.usedCoverArt ? "Yes" : "Fallback"} · Artist Photo:{" "}
                {previewPromoPost.usedArtistPhoto ? "Yes" : "Silhouette / Cover"} · Renderer: {previewPromoPost.rendererUsed}
              </p>
              {previewPromoPost.artDirectionNotes.map((n, idx) => (
                <p key={idx} className="text-[11px] text-zinc-400">
                  • {n}
                </p>
              ))}
              {previewPromoPost.hasPlaceholders && (
                <p className="text-[11px] text-amber-300 pt-1">
                  Missing real inputs (rendered honestly as placeholders): {previewPromoPost.missingPlaceholders.join(", ")}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
              <div className="flex flex-wrap items-center gap-2">
                {previewPromoPost.videoStatus === "rendered_mp4" && previewPromoPost.videoPreviewUrl ? (
                  <a
                    href={previewPromoPost.videoPreviewUrl}
                    download={`${previewPromoPost.key}_motion.mp4`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Download MP4</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => void handleDownloadPromoAsset("post", previewPromoPost)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download 1080×1080 PNG</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadPromoAsset("zip")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-50"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Complete Pack (.zip)</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPromoPost(null)}
                className="rounded-xl border border-zinc-700 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
