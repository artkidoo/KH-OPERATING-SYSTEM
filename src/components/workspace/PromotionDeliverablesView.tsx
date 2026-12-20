import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  ExternalLink,
  Layers,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import { BundlePackThumbnail } from "./BundlePackThumbnail";
import { BrandLogoPreloader } from "../skeletons/ModuleSkeletons";
import { AttentionBeacon } from "./AttentionBeacon";

type EvergreenProduct = {
  id: string;
  title: string;
  category: "release_artwork" | "motion_visual" | "social_promo" | "press_media";
  deliverableFormat: string;
  tierAccess: "free" | "pro";
  estimatedTurnaround: string;
  description: string;
  published: boolean;
  recommendedStage: string;
  requestType: string;
  serviceName: string;
  adminApproved?: boolean;
  planEligible?: boolean;
  eligibleForPlan: boolean;
  accessState?: "available" | "upgrade_required" | "locked_admin_approval";
  accessReason?: string;
  accessType?: "included_in_membership" | "paid_product" | "studio_service";
  actionMode?: "open_tool" | "upgrade" | "commission" | "locked";
  accessLabel?: string;
};

type EvergreenDeliveredItem = {
  id: string;
  sourceType: string;
  title: string;
  category: string;
  format?: string;
  statusKey: string;
  statusLabel: string;
  catalogProductId?: string;
  previewUrl?: string;
  downloadUrl?: string;
  artistNotes?: string;
  updatedAt?: string;
};

const CATEGORY_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All Systems" },
  { id: "release_artwork", label: "Visual World" },
  { id: "motion_visual", label: "Short-Form & Live" },
  { id: "social_promo", label: "Fan & Catalog" },
  { id: "press_media", label: "Press & Lookbooks" },
];

function resolveBundleTone(category: string): "crimson" | "cyan" | "amber" | "violet" {
  if (category === "motion_visual") return "cyan";
  if (category === "social_promo") return "amber";
  if (category === "press_media") return "violet";
  return "crimson";
}

function resolveCategoryLabel(category: string): string {
  switch (category) {
    case "release_artwork":
      return "Visual World";
    case "motion_visual":
      return "Short-Form & Live";
    case "social_promo":
      return "Fan & Catalog";
    case "press_media":
      return "Press & Lookbooks";
    default:
      return "Evergreen";
  }
}

export function PromotionDeliverablesView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { artistDNA, refreshWorkspace } = useWorkspace();
  const workspaceId = activeWorkspace?.id;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [effectiveTier, setEffectiveTier] = useState<"free" | "pro">("free");
  const [evergreenMeta, setEvergreenMeta] = useState<{
    engineApproved: boolean;
    availableCount: number;
    upgradeCount: number;
    lockedCount: number;
  } | null>(null);
  const [products, setProducts] = useState<EvergreenProduct[]>([]);
  const [nonReleaseItems, setNonReleaseItems] = useState<EvergreenDeliveredItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Server-verified Open Product Drawer / Modal
  const [openedProduct, setOpenedProduct] = useState<{
    product: EvergreenProduct;
    relatedRequests: Array<{ id: string; title: string; status: string; createdAt: string; updatedAt: string }>;
  } | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  // Studio commissioning modal (distinct from access entitlement)
  const [briefProduct, setBriefProduct] = useState<EvergreenProduct | null>(null);
  const [briefNotes, setBriefNotes] = useState("");
  const [submittingBrief, setSubmittingBrief] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!workspaceId) return;
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const [catalogRes, delivRes] = await Promise.all([
          api.creativeCatalog.get(workspaceId),
          api.promotionDeliverables.list(workspaceId),
        ]);
        setEffectiveTier(catalogRes.effectiveTier || "free");
        if (catalogRes.evergreenAccess) {
          setEvergreenMeta({
            engineApproved: catalogRes.evergreenAccess.engineApproved,
            availableCount: catalogRes.evergreenAccess.availableCount,
            upgradeCount: catalogRes.evergreenAccess.upgradeCount,
            lockedCount: catalogRes.evergreenAccess.lockedCount,
          });
        }
        setProducts((catalogRes.products || []).filter((p) => p.published !== false));
        // Double-enforce strict ownership: never render release-owned items in Evergreen Content Engine
        setNonReleaseItems(
          ((delivRes.items || []) as EvergreenDeliveredItem[]).filter(
            (item) =>
              !(item as any).releaseId &&
              item.sourceType !== "campaign_kit_deliverable"
          )
        );
      } catch (err: any) {
        onNotify(err?.message || "Failed to load Evergreen Content Engine.", "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [workspaceId, onNotify]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    if (categoryFilter === "all") return products;
    return products.filter((p) => p.category === categoryFilter);
  }, [products, categoryFilter]);

  const handleOpenProduct = async (product: EvergreenProduct) => {
    if (!workspaceId) return;
    setOpeningId(product.id);
    try {
      const res = await api.creativeCatalog.openEvergreenProduct(workspaceId, product.id);
      setOpenedProduct({
        product: { ...product, ...res.product },
        relatedRequests: res.relatedRequests || [],
      });
    } catch (err: any) {
      if (err?.status === 403 && err?.code === "MEMBERSHIP_UPGRADE_REQUIRED") {
        onNotify("Upgrade to Pro to unlock this Evergreen Content Engine product.", "info");
        onNavigateSection?.("membership");
      } else {
        onNotify(
          err?.message || "This product is not currently enabled for your workspace.",
          "error"
        );
      }
      await loadData(true);
    } finally {
      setOpeningId(null);
    }
  };

  const openCommissionModal = (product: EvergreenProduct) => {
    const artistName = artistDNA?.stageName || artistDNA?.artistName || activeWorkspace?.name || "Artist";
    setBriefProduct(product);
    setBriefNotes(
      [
        `Evergreen System: ${product.title}`,
        `Format: ${product.deliverableFormat}`,
        artistDNA?.genre ? `Genre: ${artistDNA.genre}` : "",
        `Goals for ${artistName} between release cycles:`,
      ]
        .filter(Boolean)
        .join("\n")
    );
  };

  const handleSubmitCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !briefProduct) return;
    setSubmittingBrief(true);
    try {
      const artistName = artistDNA?.stageName || artistDNA?.artistName || activeWorkspace?.name || "Artist";
      await api.creativeRequests.create(workspaceId, {
        title: `${briefProduct.title} — ${artistName}`,
        serviceName: briefProduct.serviceName || briefProduct.title,
        requestType: briefProduct.requestType || "Evergreen Content",
        briefDetails: briefNotes.trim() || briefProduct.description,
        metadata: {
          catalogProductId: briefProduct.id,
          evergreenEngine: true,
        },
      });
      onNotify(
        `Commissioned "${briefProduct.title}". Track progress inside My Work → Work Desk.`,
        "success"
      );
      setBriefProduct(null);
      setBriefNotes("");
      setOpenedProduct(null);
      await Promise.all([loadData(true), refreshWorkspace()]);
    } catch (err: any) {
      onNotify(err?.message || "Could not submit studio brief.", "error");
      await loadData(true);
    } finally {
      setSubmittingBrief(false);
    }
  };

  const getProductAccess = (p: EvergreenProduct): "available" | "upgrade_required" | "locked_admin_approval" => {
    if (p.accessState) return p.accessState;
    if (p.adminApproved === false) return "locked_admin_approval";
    if (!p.eligibleForPlan) return "upgrade_required";
    return "available";
  };

  if (loading && products.length === 0) {
    return (
      <div className="bento-card p-10 flex items-center justify-center">
        <BrandLogoPreloader compact label="Loading Evergreen Content Engine" delayMs={60} />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <header className="bento-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              Creative Dept · Year-Round Systems
            </div>
            <h1 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
              Evergreen Content Engine
            </h1>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl leading-relaxed">
              Ongoing visual series, catalog revival, live show kits, and press lookbooks built for momentum between releases. Release-specific campaign kits stay inside their owning release.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection?.("releases")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              <span>Release Kits Live in Releases</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Clean Unboxed Summary Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t border-[var(--bento-border)] font-mono text-[11px] uppercase tracking-[0.08em]">
          <span className="text-[var(--bento-subtle)]">
            Plan: <strong className="text-[var(--bento-text)]">{effectiveTier}</strong>
          </span>
          <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
          <span className="text-[var(--bento-subtle)]">
            Unlocked: <strong className="text-emerald-400">{evergreenMeta?.availableCount ?? products.filter((p) => getProductAccess(p) === "available").length}</strong>
          </span>
          {(evergreenMeta?.upgradeCount || 0) > 0 && (
            <>
              <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
              <span className="text-[var(--bento-subtle)]">
                Pro Upgrade: <strong className="text-amber-400">{evergreenMeta?.upgradeCount}</strong>
              </span>
            </>
          )}
          {(evergreenMeta?.lockedCount || 0) > 0 && (
            <>
              <span className="text-[var(--bento-subtle)]" aria-hidden="true">·</span>
              <span className="text-[var(--bento-subtle)]">
                Locked: <strong className="text-[var(--bento-muted)]">{evergreenMeta?.lockedCount}</strong>
              </span>
            </>
          )}
        </div>
      </header>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter evergreen products">
        {CATEGORY_FILTERS.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategoryFilter(cat.id)}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
              categoryFilter === cat.id
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Evergreen Access Notice when Workspace is Not Yet Approved by Admin */}
      {products.length > 0 && products.every((p) => getProductAccess(p) === "locked_admin_approval") && (
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/60 p-4 flex items-start gap-3 text-xs">
          <Lock className="w-4 h-4 text-[var(--bento-muted)] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold text-[var(--bento-text)] inline-flex items-center gap-2">
              <AttentionBeacon tone="amber" size="xs" />
              <span>Not Yet Enabled for This Workspace</span>
            </p>
            <p className="text-[var(--bento-muted)] leading-relaxed">
              These year-round Evergreen Content Engine systems are currently locked until enabled by KeedoHub Admin for your artist workspace. Once enabled, eligible items on your membership plan will unlock automatically.
            </p>
          </div>
        </div>
      )}

      {/* Evergreen Product Grid (Canonical 8 Concepts) */}
      {filteredProducts.length === 0 ? (
        <div className="bento-card p-10 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-[var(--bento-subtle)] mx-auto" />
          <p className="text-sm font-bold text-[var(--bento-text)]">
            No published Evergreen products in this category
          </p>
          <p className="text-xs text-[var(--bento-muted)]">
            Published year-round content systems managed by KeedoHub Admin appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 items-stretch">
          {filteredProducts.map((prod) => {
            const state = getProductAccess(prod);
            const isAvailable = state === "available";
            const needsUpgrade = state === "upgrade_required";
            const isLocked = state === "locked_admin_approval";

            return (
              <article
                key={prod.id}
                className={`bento-card h-full p-2.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5 min-w-0 transition-colors ${
                  isLocked ? "opacity-85" : "hover:border-[var(--accent-border)]"
                }`}
              >
                <div className="space-y-2.5 sm:space-y-3 min-w-0">
                  <BundlePackThumbnail
                    title={prod.title}
                    subtitle={prod.deliverableFormat}
                    badgeText={resolveCategoryLabel(prod.category)}
                    countLabel={prod.tierAccess === "pro" ? "PRO" : "STARTER"}
                    tone={(() => {
                      const t = resolveBundleTone(prod.category);
                      return t === "crimson" ? "accent" : t;
                    })()}
                    compact
                  />

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.06em]">
                      <span className="text-[var(--bento-subtle)] truncate">
                        {prod.estimatedTurnaround}
                      </span>
                      <span
                        className={`font-bold whitespace-nowrap shrink-0 ${
                          isAvailable
                            ? "text-emerald-400"
                            : needsUpgrade
                            ? "text-amber-400"
                            : "text-[var(--bento-muted)]"
                        }`}
                      >
                        {isAvailable
                          ? "Unlocked"
                          : needsUpgrade
                          ? "Pro"
                          : "Locked"}
                      </span>
                    </div>

                    <h2 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-2 min-h-[2.4em]">
                      {prod.title}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                      {prod.description}
                    </p>
                  </div>
                </div>

                {/* Access-State-Driven Actions (strictly server-aligned) */}
                <div className="pt-2 border-t border-[var(--bento-border)]">
                  {isLocked && (
                    <div className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2 sm:px-3 py-2 min-h-[40px] text-[10px] sm:text-[11px] font-semibold text-[var(--bento-muted)] text-center">
                      <Lock className="w-3 h-3 shrink-0" />
                      <span className="truncate">Locked</span>
                    </div>
                  )}

                  {needsUpgrade && (
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.("membership")}
                      className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-2 sm:px-3 py-2 min-h-[40px] text-[11px] sm:text-xs font-bold text-amber-300 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span>Upgrade Pro</span>
                    </button>
                  )}

                  {isAvailable && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        disabled={openingId === prod.id}
                        onClick={() => void handleOpenProduct(prod)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-theme-accent px-2.5 sm:px-3 py-2 min-h-[40px] text-[11px] sm:text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>{openingId === prod.id ? "Opening..." : "Open"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openCommissionModal(prod)}
                        title="Commission KeedoHub Studio fulfillment for this system"
                        className="inline-flex items-center justify-center rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-2.5 sm:px-3 py-2 min-h-[40px] text-[11px] font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                      >
                        Commission
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Non-Release Evergreen Activity & Delivered Items (ONLY shown when populated) */}
      {nonReleaseItems.length > 0 && (
        <section className="bento-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--bento-text)]">
                Active &amp; Delivered Evergreen Work ({nonReleaseItems.length})
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Non-release commissions and evergreen assets only. Manage full status tracking in My Work → Work Desk.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection?.("my-work")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              Open Work Desk →
            </button>
          </div>
          <div className="divide-y divide-[var(--bento-border)]">
            {nonReleaseItems.slice(0, 6).map((item) => (
              <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[var(--bento-text)] truncate">{item.title}</p>
                  <p className="font-mono text-[10px] uppercase text-[var(--bento-subtle)]">
                    {item.category} · {item.statusLabel}
                  </p>
                </div>
                {item.downloadUrl ? (
                  <a
                    href={item.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)]"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateSection?.("my-work")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>View in Work Desk</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Server-Verified Product Workspace Modal */}
      {openedProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={openedProduct.product.title}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div className="space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Unlocked · {resolveCategoryLabel(openedProduct.product.category)} · {openedProduct.product.estimatedTurnaround}
                </p>
                <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  {openedProduct.product.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenedProduct(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <p className="text-[var(--bento-text)] leading-relaxed">
                {openedProduct.product.description}
              </p>
              <p className="font-mono text-[11px] text-[var(--bento-subtle)]">
                Deliverable Format: {openedProduct.product.deliverableFormat}
              </p>
              <p className="text-[11px] text-[var(--bento-muted)]">
                {openedProduct.product.accessReason}
              </p>
            </div>

            {openedProduct.relatedRequests.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--bento-border)]">
                <h3 className="text-[11px] font-mono font-bold uppercase text-[var(--bento-subtle)]">
                  Your Commissions for This System ({openedProduct.relatedRequests.length})
                </h3>
                <div className="space-y-1.5">
                  {openedProduct.relatedRequests.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-[var(--bento-text)] truncate">{r.title}</span>
                      <span className="font-mono text-[10px] uppercase text-[var(--bento-muted)] shrink-0">
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--bento-border)]">
              <button
                type="button"
                onClick={() => openCommissionModal(openedProduct.product)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Commission Studio Fulfillment</span>
              </button>
              <button
                type="button"
                onClick={() => setOpenedProduct(null)}
                className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Commission Studio Fulfillment Modal (clearly separated from Access Entitlement) */}
      {briefProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Commission ${briefProduct.title}`}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitCommission}
            className="w-full max-w-lg rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                  Studio Fulfillment Brief · {briefProduct.estimatedTurnaround}
                </p>
                <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  {briefProduct.title}
                </h2>
                <p className="text-xs text-[var(--bento-muted)] mt-0.5">
                  This product is already unlocked for your workspace. Submit a creative brief to have KeedoHub Studio produce a custom edition.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBriefProduct(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[var(--bento-text)]">
                Creative Direction &amp; Channel Notes
              </label>
              <textarea
                rows={4}
                required
                value={briefNotes}
                onChange={(e) => setBriefNotes(e.target.value)}
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-xs text-[var(--bento-text)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--bento-border)]">
              <button
                type="button"
                onClick={() => setBriefProduct(null)}
                className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingBrief}
                className="bg-theme-accent rounded-xl px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {submittingBrief ? "Submitting..." : "Submit Studio Brief"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export default PromotionDeliverablesView;
