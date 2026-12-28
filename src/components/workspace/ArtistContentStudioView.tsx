import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FolderKanban,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import type { PresenceWorkspaceOverview } from "../../types";
import { BrandLogoPreloader } from "../skeletons/ModuleSkeletons";
import { AttentionBeacon } from "./AttentionBeacon";
import { ArtistContentPlannerPanel } from "./ArtistContentPlannerPanel";
import { ArtistContentProducerPanel } from "./ArtistContentProducerPanel";
import { ArtistMyContentLibraryPanel } from "./ArtistMyContentLibraryPanel";
import { ArtistPublishingDeskPanel } from "./ArtistPublishingDeskPanel";

type PresenceTab = "my-plan" | "creative-lab" | "my-content" | "publishing-desk";

export function ArtistContentStudioView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.id;
  const canEdit = activeWorkspace?.role !== "viewer";

  const [activeTab, setActiveTab] = useState<PresenceTab>("my-plan");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [overview, setOverview] = useState<PresenceWorkspaceOverview | null>(null);
  const [selectedPublishingItemId, setSelectedPublishingItemId] = useState<string | null>(null);

  const loadPresenceOverview = useCallback(
    async (silent = false, autoPrepare = false) => {
      if (!workspaceId) return;
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await api.contentStudio.v2.getPresenceOverview(
          workspaceId,
          autoPrepare && canEdit
        );
        setOverview(res.overview);
      } catch (err: any) {
        onNotify(err?.message || "Failed to load Artist Presence Studio.", "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [workspaceId, canEdit, onNotify]
  );

  useEffect(() => {
    void loadPresenceOverview(false, true);
  }, [workspaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const openPublishingDeskForItem = useCallback((itemId?: string) => {
    if (itemId) setSelectedPublishingItemId(itemId);
    setActiveTab("publishing-desk");
  }, []);

  if (!workspaceId) {
    return (
      <div className="rounded-xl border border-[#1E1E26] bg-[#0B0B0E] p-8 text-xs text-zinc-400">
        Select an artist workspace to access Artist Presence Studio.
      </div>
    );
  }

  if (loading && !overview) {
    return <BrandLogoPreloader compact label="Loading Artist Presence Studio" delayMs={60} />;
  }

  const attn = overview?.immediateAttention || {
    preparedForReviewCount: 0,
    inProductionCount: 0,
    awaitingApprovalCount: 0,
    upcomingPlannedCount: 0,
    readyToPublishCount: 0,
    openRequestsCount: 0,
  };
  const readiness = overview?.onboardingReadiness;

  const navTabs: Array<{
    id: PresenceTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
    attention?: boolean;
  }> = [
    {
      id: "my-plan",
      label: "My Plan",
      icon: <CalendarDays className="w-3.5 h-3.5 shrink-0" />,
      count: attn.upcomingPlannedCount,
    },
    {
      id: "creative-lab",
      label: "Creative Lab",
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
      count: attn.awaitingApprovalCount + attn.inProductionCount,
      attention: attn.awaitingApprovalCount > 0,
    },
    {
      id: "my-content",
      label: "My Content",
      icon: <FolderKanban className="w-3.5 h-3.5 shrink-0" />,
      count:
        (overview?.creativeLabItems?.length || 0) +
        (overview?.publishingDeskItems?.length || 0) +
        (overview?.legacySavedItems?.length || 0),
    },
    {
      id: "publishing-desk",
      label: "Publishing Desk",
      icon: <Send className="w-3.5 h-3.5 shrink-0" />,
      count: attn.readyToPublishCount,
      attention: attn.readyToPublishCount > 0,
    },
  ];

  return (
    <div className="space-y-4">
      {/* 1. OBSIDIAN PRESENCE STUDIO MASTHEAD & IMMEDIATE DECISION STRIP */}
      <section className="rounded-2xl border border-[#1E1E26] bg-[#080808] overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#1A1A22]">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-400">
              <Sparkles className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0" />
              <span>Artist Presence Studio</span>
              {overview?.primaryGenre && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span>{overview.primaryGenre}</span>
                </>
              )}
              {overview?.location && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span>{overview.location}</span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Your creative world. Always moving.
            </h1>
            <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
              Ongoing non-release artist presence grounded in your Artist DNA, Creative Identity, approved photos, and released catalog—kept strictly separate from Release Campaign Kits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {attn.awaitingApprovalCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("creative-lab")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <span>Review {attn.awaitingApprovalCount} Prepared</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {attn.readyToPublishCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("publishing-desk")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{attn.readyToPublishCount} Ready to Post</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadPresenceOverview(true, false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24242F] bg-[#121218] hover:border-zinc-600 px-3 py-2 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              {refreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Immediate Status Strip (4 Flat Decisions) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#1A1A22] bg-[#0B0B0E]">
          <button
            type="button"
            onClick={() => setActiveTab("creative-lab")}
            className="text-left px-5 py-3.5 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              Prepared for You
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-black text-white">{attn.preparedForReviewCount}</span>
              <span className="text-[11px] text-zinc-400">ready for review</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("creative-lab")}
            className="text-left px-5 py-3.5 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              In Production
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-black text-white">{attn.inProductionCount}</span>
              <span className="text-[11px] text-zinc-400">active studio items</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("my-plan")}
            className="text-left px-5 py-3.5 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              Coming Next
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-black text-white">{attn.upcomingPlannedCount}</span>
              <span className="text-[11px] text-zinc-400">planned slots this week</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("publishing-desk")}
            className="text-left px-5 py-3.5 hover:bg-white/[0.02] transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              Publishing Desk
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-black text-emerald-400">{attn.readyToPublishCount}</span>
              <span className="text-[11px] text-zinc-400">approved for export</span>
            </div>
          </button>
        </div>
      </section>

      {/* Honest Identity / DNA Onboarding Guidance when Incomplete */}
      {readiness && readiness.readinessTier !== "ready" && readiness.missingGuidance.length > 0 && (
        <section className="rounded-xl border border-amber-500/25 bg-[#12100B] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-amber-200">
                {readiness.readinessTier === "needs_identity_setup"
                  ? "Complete your Artist DNA to unlock automatic presence planning"
                  : "Strengthen your creative foundation for richer presence concepts"}
              </p>
              <p className="text-amber-200/75">
                Next up: {readiness.missingGuidance.map((m) => m.label).join(" · ")}
              </p>
            </div>
          </div>
          {onNavigateSection && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigateSection("artist-dna")}
                className="rounded-lg border border-amber-400/35 bg-amber-400/10 hover:bg-amber-400/20 px-3 py-1.5 text-[11px] font-bold text-amber-200 cursor-pointer whitespace-nowrap"
              >
                Open Artist DNA
              </button>
              {!readiness.hasApprovedCreativeIdentity && (
                <button
                  type="button"
                  onClick={() => onNavigateSection("visual-identity")}
                  className="rounded-lg border border-[#2A2A35] bg-[#16161C] hover:border-zinc-500 px-3 py-1.5 text-[11px] font-bold text-zinc-200 cursor-pointer whitespace-nowrap"
                >
                  Visual Identity
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* 2. FOUR PRIMARY ARTIST PRESENCE TABS */}
      <nav
        className="flex flex-wrap items-center gap-2 border-b border-[#1E1E26] pb-3"
        role="tablist"
        aria-label="Artist Presence Studio sections"
      >
        {navTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? "bg-[#FF1E1E] border-[#FF1E1E] text-white"
                  : "bg-[#0B0B0E] border-[#1E1E26] text-zinc-300 hover:border-zinc-600 hover:text-white"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? "text-white/90" : "text-zinc-500"
                  }`}
                >
                  {tab.count}
                </span>
              )}
              {tab.attention && (
                <AttentionBeacon
                  tone={isActive ? "emerald" : "amber"}
                  size="xs"
                  title="Items ready for your review or publishing"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* 3. ACTIVE SECTION WORKSPACE */}
      {activeTab === "my-plan" && (
        <ArtistContentPlannerPanel
          onNotify={onNotify}
          onNavigateSection={onNavigateSection}
          presenceOverview={overview}
          onRefreshPresence={() => void loadPresenceOverview(true, false)}
        />
      )}

      {activeTab === "creative-lab" && (
        <ArtistContentProducerPanel
          onNotify={onNotify}
          onOpenPublishingDesk={openPublishingDeskForItem}
          onRefreshOverview={() => void loadPresenceOverview(true, false)}
        />
      )}

      {activeTab === "my-content" && (
        <ArtistMyContentLibraryPanel
          onNotify={onNotify}
          onGoToProducer={() => setActiveTab("creative-lab")}
          onOpenPublishingDesk={openPublishingDeskForItem}
        />
      )}

      {activeTab === "publishing-desk" && (
        <ArtistPublishingDeskPanel
          workspaceId={workspaceId}
          canEdit={canEdit}
          initialSelectedItemId={selectedPublishingItemId}
          onNotify={onNotify}
          onRefreshParent={() => void loadPresenceOverview(true, false)}
        />
      )}
    </div>
  );
}

export default ArtistContentStudioView;
