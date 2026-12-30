import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Grid,
  Layers,
  Palette,
  Plus,
  RefreshCw,
} from "lucide-react";
import type {
  MarketingCampaignRecord,
  MarketingContentItemRecord,
  MarketingKitRecord,
  MarketingSimilarityWarning,
} from "../../../types";
import { AuthMarketingImg } from "./AuthMarketingImg";
import {
  FAMILY_CODE,
  FORMAT_SHORT,
  FRANCHISE_SHORT,
  STATUS_DOT_CLASS,
  STATUS_LABEL,
  formatShortDate,
} from "./marketingHelpers";

interface MarketingOverviewViewProps {
  summary: {
    totalCampaigns: number;
    activeCampaigns: number;
    totalKits: number;
    activeKits: number;
    totalItems: number;
    activeItems: number;
    statusCounts: Record<string, number>;
    franchiseCounts: Record<string, number>;
    familyCounts: Record<string, number>;
    similarityAlertsCount: number;
  };
  campaigns: MarketingCampaignRecord[];
  kits: MarketingKitRecord[];
  items: MarketingContentItemRecord[];
  similarityAlerts: Array<{
    itemId: string;
    title: string;
    warnings: MarketingSimilarityWarning[];
  }>;
  roadmapPosture?: {
    phase1Status?: string;
    phase2Publishing?: {
      status?: string;
      note?: string;
      capabilities?: string[];
    };
    phase3SearchAndGrowth?: {
      status?: string;
      note?: string;
      capabilities?: string[];
    };
  };
  canMutate: boolean;
  onOpenWorkshop: (itemId: string) => void;
  onNavigateTab: (tab: "strategy" | "calendar" | "kits" | "workshop" | "library" | "publishing" | "seo" | "analytics") => void;
  onOpenContactSheet: () => void;
  onCreateNewPost: () => void;
  onRestoreStarter: () => void;
  seeding: boolean;
}

const STUDIO_INCLUDED_ITEMS = [
  "Campaign planner, AI Marketing Team & KeedoHub Brand Governance",
  "Creative Workshop with all 4 formats, safe zones, AI visuals & 10-check QC",
  "Multi-slide Carousel Studio (ZIP export) & Motion Studio (FFmpeg MP4)",
  "14-category editable Template Library, Publishing Desk & real DB Analytics",
];

export const MarketingOverviewView: React.FC<MarketingOverviewViewProps> = ({
  summary,
  campaigns,
  kits,
  items,
  similarityAlerts,
  roadmapPosture,
  canMutate,
  onOpenWorkshop,
  onNavigateTab,
  onOpenContactSheet,
  onCreateNewPost,
  onRestoreStarter,
  seeding,
}) => {
  const activeItems = items.filter((i) => i.status !== "archived");
  const launchItems = activeItems
    .filter(
      (i) =>
        i.campaignId === "mkt_camp_launch_week" ||
        String(i.starterKey || "").startsWith("launch_d")
    )
    .sort((a, b) => String(a.starterKey || a.id).localeCompare(String(b.starterKey || b.id)));

  const week1Lead = activeItems
    .filter((i) => i.weekNumber === 1)
    .sort((a, b) => String(a.plannedDate || "").localeCompare(String(b.plannedDate || "")));
  const thisWeekItems =
    week1Lead.length >= 3
      ? week1Lead.slice(0, 5)
      : activeItems
          .filter((i) => i.campaignId !== "mkt_camp_launch_week")
          .slice()
          .sort((a, b) => String(a.plannedDate || "9999").localeCompare(String(b.plannedDate || "9999")))
          .slice(0, 5);

  const statusCounts = summary?.statusCounts || {};
  const approvedCount =
    (statusCounts.approved || 0) +
    (statusCounts.scheduled || 0) +
    (statusCounts.idea || 0) +
    (statusCounts.draft || 0) +
    (statusCounts.in_review || 0);
  const postedCount = statusCounts.published || 0;
  const safeSimilarityAlerts = Array.isArray(similarityAlerts) ? similarityAlerts : [];
  const phase2Capabilities = Array.isArray(roadmapPosture?.phase2Publishing?.capabilities)
    ? roadmapPosture.phase2Publishing.capabilities
    : [];
  const phase3Capabilities = Array.isArray(roadmapPosture?.phase3SearchAndGrowth?.capabilities)
    ? roadmapPosture.phase3SearchAndGrowth.capabilities
    : [];

  return (
    <div className="space-y-8">
      {/* Top Action Row & KPI Line */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-theme-main pb-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-theme-muted">
              Active Posts
            </p>
            <p className="text-2xl font-bold tabular-nums text-theme-main mt-1">
              {summary.activeItems}
            </p>
            <p className="text-[11px] text-theme-muted mt-0.5 tabular-nums">
              {summary.totalCampaigns} campaigns · {summary.totalKits} kits
            </p>
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-theme-muted">
              Active Queue
            </p>
            <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {approvedCount}
            </p>
            <p className="text-[11px] text-theme-muted mt-0.5 tabular-nums">
              4 formats unlocked
            </p>
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-theme-muted">
              Confirmed Published
            </p>
            <p className="text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400 mt-1">
              {postedCount}
            </p>
            <p className="text-[11px] text-theme-muted mt-0.5 tabular-nums">
              API or manual confirmation
            </p>
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-theme-muted">
              Similarity Alerts
            </p>
            <p
              className={`text-2xl font-bold tabular-nums mt-1 ${
                summary.similarityAlertsCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-theme-main"
              }`}
            >
              {summary.similarityAlertsCount}
            </p>
            <p className="text-[11px] text-theme-muted mt-0.5">
              Anti-repetition monitor
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenContactSheet}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-card text-theme-main hover:bg-theme-elevated flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Contact Sheet Preview</span>
          </button>
          {canMutate && (
            <button
              type="button"
              onClick={onCreateNewPost}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Post Draft</span>
            </button>
          )}
        </div>
      </div>

      {/* 7-Day KeedoHub Launch Campaign — 7 Distinct Design Vibes */}
      {launchItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                1-Week Launch Campaign · 7 Design Vibes
              </p>
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-theme-main mt-0.5">
                KeedoHub Official Launch Pack (Day 1 – Day 7)
              </h3>
              <p className="text-xs text-theme-muted mt-0.5">
                Seven distinct visual compositions introducing KeedoHub — click any launch day to edit copy, swap theme, or export PNG.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("kits")}
              className="text-xs font-semibold text-theme-main hover:text-[#FF1E1E] flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <span>Inspect Launch Kit</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {launchItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenWorkshop(item.id)}
                className="group text-left bg-theme-card border border-theme-main rounded-xl overflow-hidden hover:border-[#FF1E1E]/70 transition-colors cursor-pointer flex flex-col min-w-0"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[#080808]">
                  <AuthMarketingImg
                    itemId={item.id}
                    format="fb_feed_1x1"
                    cacheKey={`${item.updatedAt}_${item.headline}_${item.cta}_lv1`}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between min-w-0">
                  <div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                      <span>Day {idx + 1}</span>
                      <span className="text-theme-muted truncate font-normal">
                        {FAMILY_CODE[item.compositionSignature?.designFamily || "culture_editorial"]}
                      </span>
                    </div>
                    <h4 className="text-[11px] font-bold text-theme-main mt-1 line-clamp-2 leading-snug">
                      {item.headline}
                    </h4>
                  </div>
                  <p className="text-[10px] text-theme-muted pt-1 border-t border-theme-main/60 truncate">
                    {item.compositionSignature?.compositionArchetype?.replace(/_/g, " ")}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 5-Day Editorial Rhythm — Live Rendered Slate */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-theme-main">
              Weekly Editorial Slate
            </h3>
            <p className="text-xs text-theme-muted mt-0.5">
              Five recurring franchises structured across distinct visual families — click any card to open in Creative Workshop.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("calendar")}
            className="text-xs font-semibold text-theme-main hover:text-[#FF1E1E] flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
          >
            <span>Open Calendar</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {thisWeekItems.length === 0 ? (
          <div className="border border-dashed border-theme-main rounded-xl p-8 text-center space-y-3 bg-theme-card">
            <p className="text-sm font-semibold text-theme-main">No campaign posts loaded yet</p>
            <p className="text-xs text-theme-muted max-w-md mx-auto">
              Load the KeedoHub 7-day Launch Campaign and 4-week starter editorial schedule.
            </p>
            {canMutate && (
              <button
                type="button"
                disabled={seeding}
                onClick={onRestoreStarter}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${seeding ? "animate-spin" : ""}`} />
                <span>Load Launch &amp; Starter Packs</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {thisWeekItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenWorkshop(item.id)}
                className="group text-left bg-theme-card border border-theme-main rounded-xl overflow-hidden hover:border-[#FF1E1E]/60 transition-colors cursor-pointer flex flex-col"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[#080808]">
                  <AuthMarketingImg
                    itemId={item.id}
                    format="fb_feed_1x1"
                    cacheKey={`${item.updatedAt}_${item.headline}_${item.cta}_hv3`}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                      <span>{FRANCHISE_SHORT[item.franchise]}</span>
                      <span className="shrink-0">{STATUS_LABEL[item.status]}</span>
                    </div>
                    <h4 className="text-xs font-bold text-theme-main mt-1 line-clamp-2 leading-snug">
                      {item.title}
                    </h4>
                  </div>
                  <p className="text-[10px] text-theme-muted pt-1.5 border-t border-theme-main/60 tabular-nums">
                    {formatShortDate(item.plannedDate)} · FB 1:1
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Two-Column Operational Split: Variety + Alerts vs Roadmap Honesty */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-5">
          {/* Active Campaigns */}
          <div className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold tracking-tight text-theme-main">
                Active Campaigns
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab("kits")}
                className="text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{kits.length} Marketing Kits</span>
              </button>
            </div>
            <div className="divide-y divide-theme-main/60">
              {campaigns.slice(0, 5).map((camp) => {
                const count = activeItems.filter((i) => i.campaignId === camp.id).length;
                return (
                  <div
                    key={camp.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: camp.accentHex || "#FF1E1E" }}
                        />
                        <p className="text-xs font-bold text-theme-main truncate">{camp.name}</p>
                      </div>
                      <p className="text-[11px] text-theme-muted mt-0.5 truncate pl-4">
                        {camp.theme} · {formatShortDate(camp.startDate)} – {formatShortDate(camp.endDate)}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-theme-muted shrink-0 tabular-nums">
                      {count} posts · {camp.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Anti-Repetition & Design Family Balance */}
          <div className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold tracking-tight text-theme-main flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#FF1E1E]" />
                <span>Creative Family Balance</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab("workshop")}
                className="text-xs font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
              >
                Open Workshop
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {(Object.keys(FAMILY_CODE) as Array<keyof typeof FAMILY_CODE>).map((famId) => {
                const count = summary.familyCounts[famId] || 0;
                const pct = summary.activeItems > 0 ? Math.round((count / summary.activeItems) * 100) : 0;
                return (
                  <div key={famId} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-theme-main">{FAMILY_CODE[famId]}</span>
                      <span className="font-mono text-theme-muted tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-theme-elevated rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#FF1E1E] rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {safeSimilarityAlerts.length > 0 && (
              <div className="pt-3 border-t border-theme-main/60 space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Anti-Repetition Warnings</span>
                </p>
                {safeSimilarityAlerts.map((alert) => (
                  <button
                    key={alert.itemId}
                    type="button"
                    onClick={() => onOpenWorkshop(alert.itemId)}
                    className="w-full text-left flex items-start justify-between gap-3 py-1.5 hover:bg-theme-elevated px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-theme-main truncate">{alert.title}</p>
                      <p className="text-[11px] text-theme-muted line-clamp-1">
                        {alert.warnings?.[0]?.similarityScore}% match · {alert.warnings?.[0]?.suggestion}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono uppercase text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                      Review
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Studio Workflow & Manual Export Guardrail */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-theme-card border border-theme-main rounded-xl p-5 space-y-4">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#FF1E1E]">
                Publishing Mode · Manual Export
              </p>
              <h3 className="text-sm font-bold text-theme-main mt-1">
                Creative Production &amp; Export Desk
              </h3>
              <p className="text-xs text-theme-muted mt-1 leading-relaxed">
                Approve visuals, download PNGs, and post on your schedule — KeedoHub never auto-posts or displays unverified social stats.
              </p>
            </div>

            <div className="space-y-3 pt-2 border-t border-theme-main/60">
              <div>
                <p className="text-[11px] font-bold text-theme-main">
                  Ready Now
                </p>
                <ul className="mt-1.5 space-y-1 text-[11px] text-theme-muted">
                  {STUDIO_INCLUDED_ITEMS.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1 h-1 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-[11px] font-bold text-theme-main">Upcoming Social Connections</p>
                {roadmapPosture?.phase2Publishing?.note && (
                  <p className="text-[11px] text-theme-muted mt-1 leading-relaxed">
                    {roadmapPosture.phase2Publishing.note}
                  </p>
                )}
                <ul className="mt-1.5 space-y-1 text-[11px] text-theme-muted">
                  {phase2Capabilities.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1 h-1 rounded-full bg-neutral-400 mt-1.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-[11px] font-bold text-theme-main">Upcoming Search &amp; Analytics</p>
                {roadmapPosture?.phase3SearchAndGrowth?.note && (
                  <p className="text-[11px] text-theme-muted mt-1 leading-relaxed">
                    {roadmapPosture.phase3SearchAndGrowth.note}
                  </p>
                )}
                <ul className="mt-1.5 space-y-1 text-[11px] text-theme-muted">
                  {phase3Capabilities.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1 h-1 rounded-full bg-neutral-400 mt-1.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-theme-main/60 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab("strategy")}
                className="text-xs font-semibold text-theme-main hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Strategy &amp; AI Team</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("publishing")}
                className="text-xs font-semibold text-theme-main hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Publishing Desk</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("analytics")}
                className="text-xs font-semibold text-theme-main hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-theme-card border border-theme-main rounded-xl p-5 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-theme-main flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#FF1E1E]" />
                <span>Need the Full Monthly Rhythm?</span>
              </p>
              <p className="text-[11px] text-theme-muted">
                Drag and drop posts between dates, duplicate kits, or inspect WhatsApp Status safe zones.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("calendar")}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main shrink-0 cursor-pointer"
            >
              Calendar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
