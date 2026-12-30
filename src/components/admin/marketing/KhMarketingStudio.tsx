import React, { useEffect, useState } from "react";
import { Globe, Download, RefreshCw, X } from "lucide-react";
import { api } from "../../../services/api";
import type {
  MarketingCampaignRecord,
  MarketingContentItemRecord,
  MarketingContentStatus,
  MarketingIdeaBankItem,
  MarketingKitRecord,
  MarketingSimilarityWarning,
  SystemAdminRole,
} from "../../../types";
import { SeoDiscoverabilityTab } from "../SeoDiscoverabilityTab";
import { MarketingOverviewView } from "./MarketingOverviewView";
import { MarketingStrategyView } from "./MarketingStrategyView";
import { MarketingCalendarView } from "./MarketingCalendarView";
import { MarketingKitsView } from "./MarketingKitsView";
import { MarketingWorkshopView } from "./MarketingWorkshopView";
import { MarketingLibraryView } from "./MarketingLibraryView";
import { MarketingPublishingDeskView } from "./MarketingPublishingDeskView";
import { MarketingAnalyticsView } from "./MarketingAnalyticsView";
import { triggerBlobDownload } from "./marketingHelpers";

export type KhMarketingSection =
  | "overview"
  | "strategy"
  | "calendar"
  | "workshop"
  | "kits"
  | "library"
  | "publishing"
  | "seo"
  | "analytics";

interface KhMarketingStudioProps {
  section: KhMarketingSection;
  onChangeSection: (section: KhMarketingSection) => void;
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}

export const KhMarketingStudio: React.FC<KhMarketingStudioProps> = ({
  section,
  onChangeSection,
  currentUserRole,
  onRefreshStats,
}) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [overview, setOverview] = useState<Awaited<ReturnType<typeof api.khMarketing.getOverview>> | null>(null);
  const [items, setItems] = useState<MarketingContentItemRecord[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaignRecord[]>([]);
  const [kits, setKits] = useState<MarketingKitRecord[]>([]);
  const [activeItemId, setActiveItemId] = useState<string>("");

  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [contactSheetUrl, setContactSheetUrl] = useState<string | null>(null);
  const [contactSheetLoading, setContactSheetLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Honest Google Search Console status for SEO desk
  const [gscStatus, setGscStatus] = useState<{
    connected: boolean;
    siteUrl: string | null;
    note: string;
  } | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3400);
  };

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, itRes] = await Promise.all([
        api.khMarketing.getOverview(),
        api.khMarketing.listItems(),
      ]);
      setOverview(ov);
      setCampaigns(ov.campaigns || []);
      setKits(ov.kits || []);
      const list = itRes.items || [];
      setItems(list);
      setActiveItemId((prev) => (prev && list.some((x) => x.id === prev) ? prev : list[0]?.id || ""));
    } catch (err: any) {
      setError(err?.message || "Failed to load KH Marketing");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (section !== "seo") return;
    api.khMarketing
      .getGsc()
      .then((res) =>
        setGscStatus({
          connected: res.connected,
          siteUrl: res.siteUrl,
          note: res.note,
        })
      )
      .catch(() => setGscStatus(null));
  }, [section]);

  useEffect(() => {
    if (!contactSheetOpen) {
      if (contactSheetUrl) {
        URL.revokeObjectURL(contactSheetUrl);
        setContactSheetUrl(null);
      }
      return;
    }
    let cancelled = false;
    setContactSheetLoading(true);
    api.khMarketing
      .fetchContactSheetBlob(false)
      .then((blob) => {
        if (cancelled) return;
        setContactSheetUrl(URL.createObjectURL(blob));
      })
      .catch((err) => {
        if (!cancelled) flash(err?.message || "Contact sheet failed to render");
      })
      .finally(() => {
        if (!cancelled) setContactSheetLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [contactSheetOpen]);

  const handleOpenWorkshop = (itemId: string) => {
    setActiveItemId(itemId);
    onChangeSection("workshop");
  };

  const handleCreateNewPost = async (plannedDate?: string) => {
    if (!canMutate) return;
    try {
      const res = await api.khMarketing.createItem({
        title: "New Marketing Draft",
        headline: "Built For Artists Who Treat Music Like A Career",
        hook: "KH / EDITORIAL DRAFT",
        supportingCopy: "Replace this draft line with a clear point of view.",
        caption: "Draft caption ready for human review before publishing.",
        cta: "Discover KeedoHub",
        suggestedDestination: "/",
        franchise: "monday_wisdom",
        pillar: "founder_perspective",
        objective: "awareness",
        preferredFormat: "fb_feed_1x1",
        plannedDate,
        status: "draft",
      });
      await loadAll();
      setActiveItemId(res.item.id);
      onChangeSection("workshop");
      flash("Created new post draft.");
    } catch (err: any) {
      flash(err?.message || "Could not create draft");
    }
  };

  const handleTurnIdeaIntoDraft = async (idea: MarketingIdeaBankItem) => {
    if (!canMutate) return;
    try {
      const res = await api.khMarketing.createItem({
        title: idea.title,
        headline: idea.title.toUpperCase(),
        hook: idea.hook,
        supportingCopy: idea.mainMessage,
        mainMessage: idea.mainMessage,
        audience: idea.audience,
        caption: `${idea.hook}\n\n${idea.mainMessage}\n\nDrafted from the KH Marketing Idea Bank — review before publishing.`,
        cta: idea.suggestedCta || "Explore KeedoHub",
        suggestedDestination: "/",
        franchise: idea.franchise,
        pillar: idea.pillar,
        objective: idea.objective,
        preferredFormat: "fb_feed_1x1",
        compositionSignature: {
          designFamily: idea.recommendedFamily,
          compositionArchetype: idea.recommendedArchetype,
          imagePlacement: "none_typo_led",
          headlinePlacement: "center_hero",
          typographyTreatment: "editorial_serif",
          backgroundTreatment: "warm_paper",
          layeringApproach: "flat_editorial",
          mainFocalPoint: "headline_type",
          accentTreatment: "signal_red_block",
          aspectRatio: "1:1",
        },
        status: "draft",
      });
      await loadAll();
      setActiveItemId(res.item.id);
      onChangeSection("workshop");
      flash(`Turned "${idea.title}" into a draft.`);
    } catch (err: any) {
      flash(err?.message || "Failed to turn idea into draft");
    }
  };

  const handleSaveItem = async (
    id: string,
    patch: Partial<MarketingContentItemRecord>
  ): Promise<MarketingSimilarityWarning[]> => {
    const res = await api.khMarketing.updateItem(id, patch);
    setItems((prev) => prev.map((it) => (it.id === id ? res.item : it)));
    api.khMarketing
      .getOverview()
      .then((ov) => setOverview(ov))
      .catch(() => {});
    return res.similarityWarnings || [];
  };

  const handleReschedule = async (id: string, newDate: string) => {
    try {
      const res = await api.khMarketing.updateItem(id, { plannedDate: newDate });
      setItems((prev) => prev.map((it) => (it.id === id ? res.item : it)));
      flash(`Rescheduled to ${newDate}.`);
    } catch (err: any) {
      flash(err?.message || "Failed to reschedule");
    }
  };

  const handleStatusChange = async (
    id: string,
    status: MarketingContentStatus,
    options?: { note?: string; plannedDate?: string }
  ) => {
    try {
      const res = await api.khMarketing.updateItemStatus(id, status, options);
      setItems((prev) => prev.map((it) => (it.id === id ? res.item : it)));
      api.khMarketing
        .getOverview()
        .then((ov) => setOverview(ov))
        .catch(() => {});
      flash(`Updated status to ${status.replace(/_/g, " ")}.`);
    } catch (err: any) {
      flash(err?.message || "Failed to update status");
    }
  };

  const handleDuplicateItem = async (id: string) => {
    try {
      const res = await api.khMarketing.duplicateItem(id);
      await loadAll();
      flash(`Duplicated "${res.item.title}".`);
    } catch (err: any) {
      flash(err?.message || "Duplicate failed");
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await api.khMarketing.deleteItem(id);
      await loadAll();
      onChangeSection("library");
      flash("Deleted custom draft.");
    } catch (err: any) {
      flash(err?.message || "Delete failed");
    }
  };

  const handleRestoreStarter = async () => {
    setSeeding(true);
    try {
      const res = await api.khMarketing.seedStarter();
      await loadAll();
      flash(
        `Starter sync complete (+${res.addedCampaigns} campaigns, +${res.addedKits} kits, +${res.addedItems} posts).`
      );
    } catch (err: any) {
      flash(err?.message || "Failed to seed starter programme");
    } finally {
      setSeeding(false);
    }
  };

  const handleDownloadContactSheet = async () => {
    try {
      const blob = await api.khMarketing.fetchContactSheetBlob(true);
      triggerBlobDownload(blob, "kh_marketing_contact_sheet.png");
    } catch (err: any) {
      flash(err?.message || "Download failed");
    }
  };

  if (section === "seo") {
    return (
      <div className="space-y-4">
        <div className="bg-theme-card border border-theme-main rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#FF1E1E] inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" /> Google Search Console Readiness
            </p>
            <h3 className="text-sm font-bold text-theme-main">
              {gscStatus?.connected
                ? `Connected · ${gscStatus.siteUrl || "Authorized property"}`
                : "Not Connected — Zero Fabricated Search Data"}
            </h3>
            <p className="text-xs text-theme-muted">
              {gscStatus?.note ||
                "Connect Google Search Console credentials on the server to display real search impressions, clicks, and query rankings."}
            </p>
          </div>
          <span
            className={`text-[11px] font-mono uppercase shrink-0 ${
              gscStatus?.connected ? "text-emerald-500" : "text-theme-muted"
            }`}
          >
            {gscStatus?.connected ? "Connected" : "Not Connected"}
          </span>
        </div>

        <SeoDiscoverabilityTab
          currentUserRole={currentUserRole}
          onRefreshStats={onRefreshStats}
        />
      </div>
    );
  }

  if (section === "analytics") {
    return <MarketingAnalyticsView />;
  }

  if (loading && !overview) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-theme-muted text-xs">
        <RefreshCw className="w-5 h-5 animate-spin text-[#FF1E1E]" />
        <span>Loading KH Marketing…</span>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="border border-[#FF1E1E]/40 bg-[#FF1E1E]/5 rounded-xl p-6 text-center space-y-3">
        <p className="text-sm font-bold text-theme-main">Could not load KH Marketing</p>
        <p className="text-xs text-theme-muted">{error}</p>
        <button
          type="button"
          onClick={loadAll}
          className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 pointer-events-none"
        >
          <div className="pointer-events-auto px-5 py-3 rounded-2xl bg-neutral-950/95 text-white text-xs sm:text-sm font-semibold shadow-[0_24px_64px_-12px_rgba(0,0,0,0.72)] border border-white/15 backdrop-blur-md kh-toast-pop max-w-sm text-center">
            {toast}
          </div>
        </div>
      )}

      {!canMutate && (
        <div className="px-4 py-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200">
          Read-only view: your <strong>{currentUserRole}</strong> role can inspect drafts, calendars, and previews, while creating, editing, approving, and publishing require Admin or Super Admin access.
        </div>
      )}

      {section === "overview" && (
        <MarketingOverviewView
          summary={overview.summary}
          campaigns={campaigns}
          kits={kits}
          items={items}
          similarityAlerts={overview.similarityAlerts}
          roadmapPosture={overview.roadmapPosture}
          canMutate={canMutate}
          onOpenWorkshop={handleOpenWorkshop}
          onNavigateTab={onChangeSection}
          onOpenContactSheet={() => setContactSheetOpen(true)}
          onCreateNewPost={() => handleCreateNewPost()}
          onRestoreStarter={handleRestoreStarter}
          seeding={seeding}
        />
      )}

      {section === "strategy" && (
        <MarketingStrategyView
          campaigns={campaigns}
          items={items}
          canMutate={canMutate}
          onRefreshAll={loadAll}
          onOpenWorkshop={handleOpenWorkshop}
          onFlash={flash}
        />
      )}

      {section === "calendar" && (
        <MarketingCalendarView
          items={items}
          campaigns={campaigns}
          canMutate={canMutate}
          onOpenWorkshop={handleOpenWorkshop}
          onReschedule={handleReschedule}
          onDuplicate={handleDuplicateItem}
          onStatusChange={(id, status, plannedDate) =>
            handleStatusChange(id, status, plannedDate ? { plannedDate } : undefined)
          }
          onCreateNew={handleCreateNewPost}
        />
      )}

      {section === "kits" && (
        <MarketingKitsView
          kits={kits}
          items={items}
          canMutate={canMutate}
          onCreateKit={async (payload) => {
            await api.khMarketing.createKit(payload);
            await loadAll();
            flash("Created marketing kit.");
          }}
          onUpdateKit={async (id, payload) => {
            await api.khMarketing.updateKit(id, payload);
            await loadAll();
            flash("Updated marketing kit.");
          }}
          onDuplicateKit={async (id) => {
            await api.khMarketing.duplicateKit(id);
            await loadAll();
            flash("Duplicated marketing kit.");
          }}
          onOpenWorkshop={handleOpenWorkshop}
          onAppliedTemplate={async (itemId) => {
            await loadAll();
            handleOpenWorkshop(itemId);
            flash("Applied template to a new draft.");
          }}
        />
      )}

      {section === "workshop" && (
        <MarketingWorkshopView
          items={items}
          activeItemId={activeItemId}
          onSelectItem={setActiveItemId}
          campaigns={campaigns}
          kits={kits}
          archetypes={overview.taxonomy.archetypes}
          designFamilies={overview.taxonomy.designFamilies}
          formats={overview.taxonomy.formats}
          canMutate={canMutate}
          onSaveItem={handleSaveItem}
          onTransitionStatus={handleStatusChange}
          onDeleteItem={handleDeleteItem}
          onItemReplaced={(updated) =>
            setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)))
          }
        />
      )}

      {section === "library" && (
        <MarketingLibraryView
          items={items}
          campaigns={campaigns}
          ideaBank={overview.taxonomy.ideaBank}
          canMutate={canMutate}
          onOpenWorkshop={handleOpenWorkshop}
          onOpenContactSheet={() => setContactSheetOpen(true)}
          onTurnIdeaIntoDraft={handleTurnIdeaIntoDraft}
        />
      )}

      {section === "publishing" && (
        <MarketingPublishingDeskView
          items={items}
          canMutate={canMutate}
          onOpenWorkshop={handleOpenWorkshop}
          onFlash={flash}
        />
      )}

      {/* Contact Sheet Modal */}
      {contactSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-theme-card border border-theme-main rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-theme-main flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-theme-main">
                  KH Marketing — Visual Contact Sheet
                </h3>
                <p className="text-[11px] text-theme-muted">
                  Inspect layout variety, typography, and brand cohesion across campaign visuals side by side.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadContactSheet}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setContactSheetOpen(false)}
                  className="p-1.5 text-theme-muted hover:text-theme-main cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto flex-1 bg-neutral-950 flex items-start justify-center">
              {contactSheetLoading || !contactSheetUrl ? (
                <div className="py-20 text-xs text-neutral-300 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#FF1E1E]" />
                  <span>Rendering contact sheet…</span>
                </div>
              ) : (
                <img
                  src={contactSheetUrl}
                  alt="KH Marketing Contact Sheet"
                  className="w-full h-auto max-w-full rounded"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
