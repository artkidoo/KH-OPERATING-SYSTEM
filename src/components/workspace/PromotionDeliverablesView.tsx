import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  Filter,
  Grid,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import { PromoPackPostItem, ReleasePromoPack } from "../../types";
import { dedupePromotionDeliverables } from "../../utils/canonicalCover";

export type PromotionDeliverableStatusKey =
  | "in_production"
  | "awaiting_review"
  | "revision_requested"
  | "approved"
  | "ready_to_download"
  | "completed";

export interface PromotionDeliverableItem {
  id: string;
  sourceType:
    | "production_deliverable"
    | "production_request"
    | "promotional_item"
    | "library_asset"
    | "campaign_kit_deliverable";
  title: string;
  category: string;
  format?: string;
  specs?: string;
  statusKey: PromotionDeliverableStatusKey;
  statusLabel: string;
  releaseId?: string;
  releaseTitle?: string;
  jobId?: string;
  deliverableId?: string;
  requestId?: string;
  versionNumber?: number;
  previewUrl?: string;
  downloadUrl?: string;
  canReview?: boolean;
  artistNotes?: string;
  platform?: string;
  scheduledDate?: string;
  hook?: string;
  copy?: string;
  cta?: string;
  hashtags?: string[];
  smartLinkUrl?: string;
  publicationUrl?: string;
  updatedAt?: string;
}

const STATUS_FILTERS: Array<{ id: "all" | PromotionDeliverableStatusKey; label: string }> = [
  { id: "all", label: "All Deliverables" },
  { id: "awaiting_review", label: "Awaiting Review" },
  { id: "in_production", label: "In Production" },
  { id: "revision_requested", label: "Revision Requested" },
  { id: "approved", label: "Approved" },
  { id: "ready_to_download", label: "Ready to Download" },
  { id: "completed", label: "Completed" },
];

function getStatusBadgeStyle(statusKey: PromotionDeliverableStatusKey): {
  cls: string;
  label: string;
} {
  switch (statusKey) {
    case "awaiting_review":
      return {
        cls: "bg-amber-500/15 text-amber-400 border-amber-500/35",
        label: "Awaiting artist review",
      };
    case "in_production":
      return {
        cls: "bg-sky-500/15 text-sky-400 border-sky-500/35",
        label: "In production",
      };
    case "revision_requested":
      return {
        cls: "bg-rose-500/15 text-rose-400 border-rose-500/35",
        label: "Revision requested",
      };
    case "approved":
      return {
        cls: "bg-blue-500/15 text-blue-400 border-blue-500/35",
        label: "Approved",
      };
    case "ready_to_download":
      return {
        cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35",
        label: "Ready to download",
      };
    case "completed":
    default:
      return {
        cls: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
        label: "Completed",
      };
  }
}

export function PromotionDeliverablesView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string, releaseId?: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { activeRelease, releases, submitStudioRequest, refreshWorkspace } = useWorkspace();

  const [items, setItems] = useState<PromotionDeliverableItem[]>([]);
  const [promoPacks, setPromoPacks] = useState<
    Array<
      ReleasePromoPack & {
        releaseId: string;
        releaseTitle: string;
        artistName: string;
        releaseDate: string;
        deliveredAt?: string;
      }
    >
  >([]);
  const [releaseOptions, setReleaseOptions] = useState<Array<{ id: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [releaseFilter, setReleaseFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | PromotionDeliverableStatusKey>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingPackKey, setDownloadingPackKey] = useState<string | null>(null);
  const [previewPackPost, setPreviewPackPost] = useState<{
    releaseId: string;
    releaseTitle: string;
    post: PromoPackPostItem;
  } | null>(null);

  // Proof review & revision UI state
  const [reviewingItem, setReviewingItem] = useState<PromotionDeliverableItem | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [showRevisionForm, setShowRevisionForm] = useState(false);

  // Admin-published Creative Catalog (single source of truth)
  const [catalogProducts, setCatalogProducts] = useState<
    Array<{
      id: string;
      title: string;
      category: string;
      deliverableFormat: string;
      tierAccess: "free" | "pro";
      estimatedTurnaround: string;
      description: string;
      published: boolean;
      recommendedStage: string;
      requestType: string;
      serviceName: string;
      linkedReleaseTab?: string;
      eligibleForPlan: boolean;
      accessType?: "included_in_membership" | "paid_product" | "studio_service";
      actionMode?: "open_tool" | "upgrade" | "commission";
      accessLabel?: string;
      destinationSection?: string;
    }>
  >([]);
  const [catalogDirections, setCatalogDirections] = useState<
    Array<{
      id: string;
      name: string;
      familyLabel: string;
      tagline: string;
      swatchHexes: string[];
      tierAccess: "free" | "pro";
      featured: boolean;
      eligibleForPlan: boolean;
    }>
  >([]);

  // Quick promo brief request state
  const [showBriefForm, setShowBriefForm] = useState(false);
  const [briefTitle, setBriefTitle] = useState("");
  const [briefServiceName, setBriefServiceName] = useState("Promotional Campaign Deliverable");
  const [briefRequestType, setBriefRequestType] = useState("promo_deliverable");
  const [briefReleaseId, setBriefReleaseId] = useState(activeRelease?.id || "");
  const [briefDetails, setBriefDetails] = useState("");
  const [submittingBrief, setSubmittingBrief] = useState(false);

  const loadDeliverables = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const [res, catRes] = await Promise.all([
        api.promotionDeliverables.list(activeWorkspace.id, releaseFilter),
        api.creativeCatalog.get(activeWorkspace.id).catch(() => null),
      ]);
      setItems(dedupePromotionDeliverables((res.items || []) as PromotionDeliverableItem[]));
      setPromoPacks(res.promoPacks || []);
      setReleaseOptions(res.releases || []);
      if (catRes) {
        setCatalogProducts((catRes.products || []).filter((p) => p.published !== false));
        setCatalogDirections(catRes.directions || []);
      }
    } catch (err: any) {
      onNotify(err?.message || "Unable to load promotional deliverables", "error");
      setItems([]);
      setPromoPacks([]);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, releaseFilter, onNotify]);

  const handlePromoPackDownload = async (
    releaseId: string,
    kind: "contact_sheet" | "zip" | "post",
    post?: PromoPackPostItem
  ) => {
    if (!activeWorkspace?.id) return;
    const key = `${releaseId}_${kind}_${post?.key || "all"}`;
    setDownloadingPackKey(key);
    try {
      if (kind === "contact_sheet") {
        await api.releases.downloadPromoPackContactSheet(activeWorkspace.id, releaseId);
        onNotify("Downloaded 10-Post Promo Pack Contact Sheet PNG.", "success");
      } else if (kind === "zip") {
        await api.releases.downloadPromoPackZip(activeWorkspace.id, releaseId);
        onNotify("Downloaded complete 10-Post 1080×1080 Promo Pack (.zip).", "success");
      } else if (post) {
        await api.releases.downloadPromoPackPostPng(activeWorkspace.id, releaseId, post.key);
        onNotify(`Downloaded #${post.index} ${post.title} (1080×1080 PNG).`, "success");
      }
    } catch (err: any) {
      onNotify(err?.message || "Promo pack download failed", "error");
    } finally {
      setDownloadingPackKey(null);
    }
  };

  useEffect(() => {
    void loadDeliverables();
  }, [loadDeliverables]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: items.length,
      awaiting_review: 0,
      in_production: 0,
      revision_requested: 0,
      approved: 0,
      ready_to_download: 0,
      completed: 0,
    };
    for (const item of items) {
      map[item.statusKey] = (map[item.statusKey] || 0) + 1;
    }
    return map;
  }, [items]);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== "all" && item.statusKey !== statusFilter) return false;
      return true;
    });
  }, [items, statusFilter]);

  const handleApprove = async (item: PromotionDeliverableItem) => {
    if (!activeWorkspace?.id || !item.jobId) return;
    setBusyId(item.id);
    try {
      await api.productionJobs.approve(activeWorkspace.id, item.jobId, {
        deliverableId: item.deliverableId,
        versionNumber: item.versionNumber,
        note: `Approved "${item.title}" in the Studio Asset Vault.`,
      });
      onNotify(`Approved "${item.title}". Final asset delivery unlocked.`, "success");
      setReviewingItem(null);
      setShowRevisionForm(false);
      await refreshWorkspace();
      await loadDeliverables();
    } catch (err: any) {
      onNotify(err?.message || "Unable to approve deliverable", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !reviewingItem?.jobId || !revisionNote.trim()) return;
    setBusyId(reviewingItem.id);
    try {
      await api.productionJobs.requestRevision(activeWorkspace.id, reviewingItem.jobId, {
        deliverableId: reviewingItem.deliverableId,
        deliverableTitle: reviewingItem.title,
        versionNumber: reviewingItem.versionNumber,
        reason: revisionNote.trim(),
        requestedChanges: revisionNote.trim(),
      });
      onNotify(`Revision requested for "${reviewingItem.title}".`, "success");
      setRevisionNote("");
      setShowRevisionForm(false);
      setReviewingItem(null);
      await refreshWorkspace();
      await loadDeliverables();
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit revision request", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (item: PromotionDeliverableItem) => {
    if (!activeWorkspace?.id) return;
    setBusyId(item.id);
    try {
      let targetUrl = item.downloadUrl || item.previewUrl || "";
      if (item.jobId && item.deliverableId && item.versionNumber) {
        const access = await api.productionJobs.checkDeliverableAccess(
          activeWorkspace.id,
          item.jobId,
          item.deliverableId,
          item.versionNumber,
          "download"
        );
        if (!access.allowed || !access.fileUrl) {
          throw new Error("Final file is not yet released for download.");
        }
        targetUrl = access.fileUrl;
      }
      if (!targetUrl) {
        throw new Error("No downloadable asset file is attached yet.");
      }
      const a = document.createElement("a");
      a.href = targetUrl;
      a.download = item.title.replace(/[^a-z0-9-_]+/gi, "-").toLowerCase() || "deliverable";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify(`Downloading "${item.title}".`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Download unavailable for this deliverable yet", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestPromoBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!briefTitle.trim()) return;
    const rel = releases.find((r) => r.id === briefReleaseId);
    setSubmittingBrief(true);
    try {
      await submitStudioRequest({
        title: briefTitle.trim(),
        serviceName: briefServiceName || "Promotional Campaign Deliverable",
        requestType: briefRequestType || "promo_deliverable",
        releaseId: rel?.id || undefined,
        briefDetails:
          briefDetails.trim() ||
          `Promotional assets and rollout deliverables for ${rel ? `"${rel.title}"` : "active artist campaign"}.`,
        priority: "medium",
        metadata: rel ? { releaseId: rel.id, releaseTitle: rel.title } : undefined,
      } as never);
      onNotify(`Requested "${briefTitle.trim()}" from KeedoHub Studio.`, "success");
      setBriefTitle("");
      setBriefServiceName("Promotional Campaign Deliverable");
      setBriefRequestType("promo_deliverable");
      setBriefDetails("");
      setShowBriefForm(false);
      await loadDeliverables();
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit promotional brief", "error");
    } finally {
      setSubmittingBrief(false);
    }
  };

  const getDeliveredProductMatch = (prod: (typeof catalogProducts)[number]) =>
    items.find(
      (it) =>
        (it.statusKey === "ready_to_download" ||
          it.statusKey === "approved" ||
          it.statusKey === "completed") &&
        ((it.category && it.category.toLowerCase().includes(prod.requestType.toLowerCase())) ||
          (it.title && it.title.toLowerCase().includes(prod.title.split(" ")[0].toLowerCase())))
    );

  const openProductBrief = (prod: (typeof catalogProducts)[number]) => {
    const deliveredMatch = getDeliveredProductMatch(prod);
    if (deliveredMatch) {
      if (deliveredMatch.downloadUrl) {
        void handleDownload(deliveredMatch);
      } else {
        setReviewingItem(deliveredMatch);
      }
      return;
    }

    if (prod.accessType === "paid_product" || (!prod.eligibleForPlan && prod.tierAccess === "pro")) {
      onNavigateSection?.("membership");
      return;
    }

    const targetRel =
      (releaseFilter !== "all" && releases.find((r) => r.id === releaseFilter)) ||
      activeRelease ||
      releases.find((r) => !r.archived && r.status !== "cancelled");

    if (prod.accessType === "included_in_membership" || prod.actionMode === "open_tool") {
      if (prod.destinationSection === "documents") {
        onNavigateSection?.("documents");
      } else if (targetRel) {
        onNavigateSection?.("releases", targetRel.id);
      } else {
        onNavigateSection?.("releases");
      }
      return;
    }

    setBriefTitle(targetRel ? `${prod.title} — ${targetRel.title}` : prod.title);
    setBriefServiceName(prod.serviceName || prod.title);
    setBriefRequestType(prod.requestType || "promo_deliverable");
    setBriefReleaseId(targetRel?.id || "");
    setBriefDetails(`${prod.deliverableFormat} · Est. ${prod.estimatedTurnaround}`);
    setShowBriefForm(true);
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Header & Summary */}
      <div className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-[var(--accent-color)]" />
              <span>Studio Asset Vault</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
              Proofs &amp; Delivery Vault
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
              Review studio proofs, request revisions, and manage final delivery across releases. Release-specific campaign calendars and the 10-post launch pack live in each release under Creative & Rollout.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadDeliverables()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBriefForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Request Studio Asset</span>
            </button>
          </div>
        </div>

        {/* Hairline Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)] pt-3 border-t border-[var(--bento-border)] tabular-nums">
          <div className="py-2 sm:pr-4">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">Awaiting Review</p>
            <p className="text-xl font-bold text-amber-400 mt-0.5">{counts.awaiting_review}</p>
          </div>
          <div className="py-2 sm:px-4">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">In Production</p>
            <p className="text-xl font-bold text-sky-400 mt-0.5">{counts.in_production}</p>
          </div>
          <div className="py-2 sm:px-4">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">Ready to Download</p>
            <p className="text-xl font-bold text-emerald-400 mt-0.5">{counts.ready_to_download}</p>
          </div>
          <div className="py-2 sm:pl-4">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">Completed</p>
            <p className="text-xl font-bold text-[var(--bento-text)] mt-0.5">
              {counts.approved + counts.completed}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--bento-border)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((st) => {
              const count = counts[st.id] || 0;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    statusFilter === st.id
                      ? "bg-theme-accent text-white"
                      : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {st.label}{st.id === "all" || count > 0 ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Filter className="w-3.5 h-3.5 text-[var(--bento-subtle)]" />
            <select
              value={releaseFilter}
              onChange={(e) => setReleaseFilter(e.target.value)}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
            >
              <option value="all">All Releases &amp; General</option>
              {releaseOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Published Studio Products & Visual Directions (Admin-Synced) */}
      {catalogProducts.length > 0 && (
        <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                Studio Catalog
              </p>
              <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)]">
                Commissionable Products &amp; Creative Services
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[var(--bento-subtle)]">
              {catalogProducts.length} active packages
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {catalogProducts.map((prod) => {
              const deliveredMatch = getDeliveredProductMatch(prod);
              const isPaidLocked =
                prod.accessType === "paid_product" || (!prod.eligibleForPlan && prod.tierAccess === "pro");
              const isIncludedTool =
                prod.accessType === "included_in_membership" || prod.actionMode === "open_tool";

              const badgeText = deliveredMatch
                ? "Delivered"
                : isPaidLocked
                ? "Pro"
                : isIncludedTool
                ? "Included"
                : prod.tierAccess === "pro"
                ? "Pro Studio"
                : "Studio";

              const badgeCls = deliveredMatch || isIncludedTool
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                : isPaidLocked
                ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                : "bg-[var(--bento-card)] text-[var(--bento-muted)] border-[var(--bento-border)]";

              const ctaLabel = deliveredMatch
                ? "Download / Preview"
                : isPaidLocked
                ? "Upgrade to Pro"
                : isIncludedTool
                ? prod.destinationSection === "documents"
                  ? "Open Documents"
                  : "Open Release Tool"
                : "Request Deliverable";

              return (
                <div
                  key={prod.id}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 sm:p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-wider text-[var(--bento-subtle)] truncate">
                        {prod.category.replace(/_/g, " ")}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold uppercase border shrink-0 whitespace-nowrap ${badgeCls}`}
                      >
                        {badgeText}
                      </span>
                    </div>
                    <h4 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-2">
                      {prod.title}
                    </h4>
                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2">
                      {prod.description}
                    </p>
                    <p className="text-[10px] font-mono text-[var(--bento-subtle)] pt-1 line-clamp-1">
                      {prod.deliverableFormat}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openProductBrief(prod)}
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-3 py-2 text-[11px] sm:text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {ctaLabel}
                  </button>
                </div>
              );
            })}
          </div>

          {catalogDirections.length > 0 && (
            <div className="pt-3 border-t border-[var(--bento-border)] space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                Available Visual Directions ({catalogDirections.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {catalogDirections.slice(0, 6).map((dir) => (
                  <div
                    key={dir.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)] truncate">{dir.name}</p>
                      <p className="text-[11px] text-[var(--bento-muted)] truncate">{dir.tagline || dir.familyLabel}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                      {(dir.swatchHexes || []).slice(0, 3).map((hex, idx) => (
                        <span
                          key={`${dir.id}-${idx}`}
                          className="w-3.5 h-3.5 rounded border border-white/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Quick Request Promo Brief Drawer */}
      {showBriefForm && (
        <form
          onSubmit={handleRequestPromoBrief}
          className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bento-card)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              Commission Promotional Deliverable
            </h3>
            <button
              type="button"
              onClick={() => setShowBriefForm(false)}
              className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Deliverable Title
              </label>
              <input
                type="text"
                required
                value={briefTitle}
                onChange={(e) => setBriefTitle(e.target.value)}
                placeholder="e.g. Release Day Vertical Reels Pack, Spotify Canvas..."
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Linked Release (Optional)
              </label>
              <select
                value={briefReleaseId}
                onChange={(e) => setBriefReleaseId(e.target.value)}
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="">General Artist Promotion</option>
                {releases
                  .filter((r) => !r.archived)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
              Campaign Notes &amp; Formats Needed
            </label>
            <textarea
              rows={2}
              value={briefDetails}
              onChange={(e) => setBriefDetails(e.target.value)}
              placeholder="Share target channels, dimensions, mood, or launch window..."
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBriefForm(false)}
              className="rounded-xl border border-[var(--bento-border)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingBrief}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submittingBrief ? "Submitting..." : "Submit Request"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Delivered 10-Post 1080x1080 Artist Promo Packs */}
      {!loading && promoPacks.length > 0 && (
        <div className="space-y-4">
          {promoPacks.map((pack) => (
            <div
              key={pack.releaseId}
              className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3.5">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400">
                    <Grid className="w-3.5 h-3.5" />
                    <span>10-Post Artist Promo Pack · 1080×1080 Ready</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[var(--bento-text)]">
                    {pack.releaseTitle} — Complete 10-Design Promo Suite
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)]">
                    10 distinct 1080×1080 promo posters crafted from your Artist DNA, artwork, and verified show details.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(downloadingPackKey)}
                    onClick={() => void handlePromoPackDownload(pack.releaseId, "contact_sheet")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Contact Sheet</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(downloadingPackKey)}
                    onClick={() => void handlePromoPackDownload(pack.releaseId, "zip")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Download Complete Pack (.zip)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {pack.posts.map((post) => (
                  <div
                    key={post.key}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPackPost({
                            releaseId: pack.releaseId,
                            releaseTitle: pack.releaseTitle,
                            post,
                          })
                        }
                        className="w-full aspect-square rounded-lg border border-[var(--bento-border)] bg-black overflow-hidden cursor-pointer hover:opacity-90"
                        title="Preview 1080×1080 poster"
                      >
                        <img
                          src={post.visualPreviewUrl}
                          alt={post.title}
                          className="w-full h-full object-contain"
                        />
                      </button>
                      <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                        #{String(post.index).padStart(2, "0")} · 1080×1080
                      </p>
                      <p className="text-xs font-bold text-[var(--bento-text)] leading-tight line-clamp-2">
                        {post.title}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[var(--bento-border)]">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPackPost({
                            releaseId: pack.releaseId,
                            releaseTitle: pack.releaseTitle,
                            post,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(downloadingPackKey)}
                        onClick={() => void handlePromoPackDownload(pack.releaseId, "post", post)}
                        className="inline-flex items-center gap-1 rounded-md bg-theme-accent px-2 py-1 text-[10px] font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3 h-3" />
                        <span>PNG</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Deliverables List */}
      {loading ? (
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-8 text-center text-xs text-[var(--bento-muted)]">
          Loading promotional deliverables and campaign proofs...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-8 text-center space-y-3">
          <Package className="w-8 h-8 text-[var(--accent-pill-text)] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[var(--bento-text)]">
              No promotional deliverables match this filter yet
            </p>
            <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
              Deliverables from your releases, approved studio proofs, and scheduled promotional campaign materials will appear here automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setShowBriefForm(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Request Promo Deliverable</span>
            </button>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("releases")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Open Releases</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleItems.map((item) => {
            const badge = getStatusBadgeStyle(item.statusKey);
            const canApproveOrRevise =
              item.canReview &&
              Boolean(item.jobId) &&
              item.statusKey === "awaiting_review";
            const canDownload =
              Boolean(item.downloadUrl || item.previewUrl) &&
              (item.statusKey === "ready_to_download" ||
                item.statusKey === "approved" ||
                item.statusKey === "completed");

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {item.previewUrl ? (
                        <div className="w-16 h-16 rounded-xl bg-[#23232A] border border-[var(--bento-border)] overflow-hidden shrink-0">
                          <img
                            src={item.previewUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center shrink-0 text-[var(--accent-pill-text)]">
                          {item.sourceType === "promotional_item" ? (
                            <FileCheck2 className="w-5 h-5" />
                          ) : (
                            <ImageIcon className="w-5 h-5" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono uppercase">
                          <span className="font-bold text-[var(--accent-pill-text)]">
                            {item.category}
                          </span>
                          {item.format && (
                            <span className="text-[var(--bento-subtle)]">· {item.format}</span>
                          )}
                          {typeof item.versionNumber === "number" && (
                            <span className="text-[var(--bento-subtle)]">· v{item.versionNumber}</span>
                          )}
                        </div>
                        <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] truncate">
                          {item.title}
                        </h3>
                        {item.releaseTitle && (
                          <button
                            type="button"
                            onClick={() => onNavigateSection?.("releases", item.releaseId)}
                            className="text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--accent-pill-text)] cursor-pointer text-left"
                          >
                            Release: {item.releaseTitle}
                          </button>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[10px] font-mono font-bold uppercase ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {item.artistNotes && (
                    <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                      {item.artistNotes}
                    </p>
                  )}

                  {(item.hook || item.copy || item.cta) && (
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 space-y-1.5 text-xs">
                      {item.hook && (
                        <p className="font-semibold text-[var(--bento-text)]">“{item.hook}”</p>
                      )}
                      {item.copy && (
                        <p className="text-[var(--bento-muted)]">{item.copy}</p>
                      )}
                      {Array.isArray(item.hashtags) && item.hashtags.length > 0 && (
                        <p className="text-[10px] font-mono text-[var(--bento-subtle)]">
                          {item.hashtags.join(" ")}
                        </p>
                      )}
                      {item.cta && (
                        <p className="text-[11px] font-mono text-[var(--accent-pill-text)]">
                          CTA: {item.cta}
                        </p>
                      )}
                      {item.copy && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                [item.copy, ...(item.hashtags || [])].filter(Boolean).join("\n")
                              );
                              onNotify("Caption copied to clipboard.", "success");
                            } catch {
                              onNotify("Clipboard copy unavailable.", "error");
                            }
                          }}
                          className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                        >
                          Copy Caption
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--bento-subtle)]">
                    {item.specs && <span>Specs: {item.specs}</span>}
                    {item.scheduledDate && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" /> {item.scheduledDate}
                      </span>
                    )}
                    {item.updatedAt && (
                      <span className="font-mono">
                        Updated {new Date(item.updatedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--bento-border)]">
                  <div className="flex flex-wrap items-center gap-2">
                    {canApproveOrRevise && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleApprove(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{busyId === item.id ? "Approving..." : "Approve"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewingItem(item);
                            setShowRevisionForm(true);
                            setRevisionNote("");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Request Revision</span>
                        </button>
                      </>
                    )}

                    {canDownload && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleDownload(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Asset</span>
                      </button>
                    )}

                    {item.publicationUrl && (
                      <a
                        href={item.publicationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--bento-text)]"
                      >
                        <span>View Live Post</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {item.previewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewingItem(item);
                        setShowRevisionForm(false);
                      }}
                      className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      Inspect Proof
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Proof Inspection / Revision Request Modal */}
      {reviewingItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                  {reviewingItem.category}
                  {typeof reviewingItem.versionNumber === "number" ? ` · v${reviewingItem.versionNumber}` : ""}
                </p>
                <h3 className="text-base font-bold text-[var(--bento-text)]">
                  {reviewingItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReviewingItem(null);
                  setShowRevisionForm(false);
                }}
                className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reviewingItem.previewUrl && (
              <div className="rounded-xl overflow-hidden bg-[#23232A] border border-[var(--bento-border)] max-h-72 flex items-center justify-center">
                <img
                  src={reviewingItem.previewUrl}
                  alt={reviewingItem.title}
                  className="max-h-72 w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}

            {reviewingItem.artistNotes && (
              <p className="text-xs text-[var(--bento-muted)]">{reviewingItem.artistNotes}</p>
            )}

            {showRevisionForm && reviewingItem.jobId ? (
              <form onSubmit={handleRequestRevision} className="space-y-3 pt-2 border-t border-[var(--bento-border)]">
                <label className="block text-xs font-bold text-[var(--bento-text)]">
                  Revision Notes for Production Team
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={revisionNote}
                  onChange={(e) => setRevisionNote(e.target.value)}
                  placeholder="Describe the exact adjustments needed..."
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-xs text-[var(--bento-text)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRevisionForm(false)}
                    className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busyId === reviewingItem.id}
                    className="rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {busyId === reviewingItem.id ? "Sending..." : "Submit Revision Request"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--bento-border)]">
                {reviewingItem.canReview &&
                  reviewingItem.jobId &&
                  reviewingItem.statusKey === "awaiting_review" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowRevisionForm(true)}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        Request Revision
                      </button>
                      <button
                        type="button"
                        disabled={busyId === reviewingItem.id}
                        onClick={() => void handleApprove(reviewingItem)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve Proof</span>
                      </button>
                    </>
                  )}
                {(reviewingItem.statusKey === "ready_to_download" ||
                  reviewingItem.statusKey === "approved" ||
                  reviewingItem.statusKey === "completed") &&
                  reviewingItem.downloadUrl && (
                    <button
                      type="button"
                      disabled={busyId === reviewingItem.id}
                      onClick={() => void handleDownload(reviewingItem)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Final Asset</span>
                    </button>
                  )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Promo Pack 1080x1080 Poster Preview Modal */}
      {previewPackPost && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                  {previewPackPost.releaseTitle} · #{String(previewPackPost.post.index).padStart(2, "0")} · 1080×1080 PNG
                </p>
                <h3 className="text-base font-bold text-[var(--bento-text)]">
                  {previewPackPost.post.title}
                </h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  {previewPackPost.post.creativePurpose}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPackPost(null)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[var(--bento-border)] bg-black p-3 flex justify-center">
              <img
                src={previewPackPost.post.visualPreviewUrl}
                alt={previewPackPost.post.title}
                className="max-h-96 object-contain rounded"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(downloadingPackKey)}
                  onClick={() =>
                    void handlePromoPackDownload(
                      previewPackPost.releaseId,
                      "post",
                      previewPackPost.post
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download 1080×1080 PNG</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(downloadingPackKey)}
                  onClick={() => void handlePromoPackDownload(previewPackPost.releaseId, "zip")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Complete Pack (.zip)</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPackPost(null)}
                className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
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
