import React, { useEffect, useMemo, useState } from "react";
import { Compass, Film, Grid, Image, Layers, Lightbulb, Plus, Search } from "lucide-react";
import { api } from "../../../services/api";
import type {
  MarketingCampaignRecord,
  MarketingCarouselRecord,
  MarketingContentItemRecord,
  MarketingContentStatus,
  MarketingDesignFamilyId,
  MarketingEditorialFranchise,
  MarketingGeneratedMediaRecord,
  MarketingIdeaBankItem,
  MarketingMotionAssetRecord,
} from "../../../types";
import { AuthMarketingImg } from "./AuthMarketingImg";
import {
  FAMILY_CODE,
  FORMAT_SHORT,
  FRANCHISE_SHORT,
  STATUS_LABEL,
  formatShortDate,
} from "./marketingHelpers";

interface MarketingLibraryViewProps {
  items: MarketingContentItemRecord[];
  campaigns?: MarketingCampaignRecord[];
  ideaBank: MarketingIdeaBankItem[];
  canMutate: boolean;
  onOpenWorkshop: (itemId: string) => void;
  onOpenContactSheet: () => void;
  onTurnIdeaIntoDraft: (idea: MarketingIdeaBankItem) => Promise<void>;
}

type LibraryTab = "posts" | "campaigns" | "carousels" | "motion" | "media" | "ideas";

export const MarketingLibraryView: React.FC<MarketingLibraryViewProps> = ({
  items,
  campaigns = [],
  ideaBank,
  canMutate,
  onOpenWorkshop,
  onOpenContactSheet,
  onTurnIdeaIntoDraft,
}) => {
  const [subTab, setSubTab] = useState<LibraryTab>("posts");
  const [search, setSearch] = useState("");
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [franchiseFilter, setFranchiseFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [creatingIdeaId, setCreatingIdeaId] = useState<string | null>(null);

  const [carousels, setCarousels] = useState<MarketingCarouselRecord[]>([]);
  const [motionAssets, setMotionAssets] = useState<MarketingMotionAssetRecord[]>([]);
  const [mediaItems, setMediaItems] = useState<Array<MarketingGeneratedMediaRecord & { fileUrl: string }>>([]);

  useEffect(() => {
    if (subTab === "carousels") {
      api.khMarketing.listCarousels().then((r) => setCarousels(r.carousels || [])).catch(() => {});
    } else if (subTab === "motion") {
      api.khMarketing.listMotionAssets().then((r) => setMotionAssets(r.assets || [])).catch(() => {});
    } else if (subTab === "media") {
      api.khMarketing.listMedia().then((r) => setMediaItems(r.media || [])).catch(() => {});
    }
  }, [subTab]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (familyFilter !== "all" && item.compositionSignature?.designFamily !== familyFilter) {
        return false;
      }
      if (franchiseFilter !== "all" && item.franchise !== franchiseFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.headline} ${item.hook} ${item.caption} ${item.mainMessage}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, familyFilter, franchiseFilter, statusFilter]);

  const handleIdeaClick = async (idea: MarketingIdeaBankItem) => {
    setCreatingIdeaId(idea.id);
    try {
      await onTurnIdeaIntoDraft(idea);
    } finally {
      setCreatingIdeaId(null);
    }
  };

  const tabs: Array<{ id: LibraryTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "posts", label: `Posts (${items.length})`, icon: Grid },
    { id: "campaigns", label: `Campaigns (${campaigns.length})`, icon: Compass },
    { id: "carousels", label: "Carousels", icon: Layers },
    { id: "motion", label: "Motion Videos", icon: Film },
    { id: "media", label: "Generated Media", icon: Image },
    { id: "ideas", label: `Idea Bank (${ideaBank.length})`, icon: Lightbulb },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap rounded-lg border border-theme-main overflow-hidden self-start">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                  subTab === t.id
                    ? "bg-[#FF1E1E] text-white"
                    : "text-theme-muted hover:text-theme-main bg-theme-card"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenContactSheet}
          className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-card text-theme-main hover:bg-theme-elevated inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Grid className="w-3.5 h-3.5" />
          <span>View Contact Sheet</span>
        </button>
      </div>

      {subTab === "posts" && (
        <>
          <div className="flex flex-wrap items-center gap-2 bg-theme-card border border-theme-main rounded-xl p-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-theme-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search headline, caption, or theme…"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
              />
            </div>
            <select value={familyFilter} onChange={(e) => setFamilyFilter(e.target.value)} className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main">
              <option value="all">All Families</option>
              {(Object.keys(FAMILY_CODE) as MarketingDesignFamilyId[]).map((f) => (
                <option key={f} value={f}>{FAMILY_CODE[f]}</option>
              ))}
            </select>
            <select value={franchiseFilter} onChange={(e) => setFranchiseFilter(e.target.value)} className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main">
              <option value="all">All Franchises</option>
              {(Object.keys(FRANCHISE_SHORT) as MarketingEditorialFranchise[]).map((f) => (
                <option key={f} value={f}>{FRANCHISE_SHORT[f]}</option>
              ))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main">
              <option value="all">All Statuses</option>
              {(Object.keys(STATUS_LABEL) as MarketingContentStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenWorkshop(item.id)}
                className="group text-left bg-theme-card border border-theme-main rounded-xl overflow-hidden hover:border-[#FF1E1E]/60 transition-colors cursor-pointer flex flex-col"
              >
                <div className="aspect-square w-full bg-[#080808] overflow-hidden">
                  <AuthMarketingImg
                    itemId={item.id}
                    format={item.preferredFormat || "fb_feed_1x1"}
                    cacheKey={`${item.updatedAt}_${item.headline}_${item.cta}_lib`}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-theme-muted gap-1">
                      <span className="truncate">{item.dayLabel || FRANCHISE_SHORT[item.franchise]}</span>
                      <span className="shrink-0">{STATUS_LABEL[item.status]}</span>
                    </div>
                    <h4 className="text-xs font-bold text-theme-main mt-1 line-clamp-2 leading-snug">{item.title}</h4>
                  </div>
                  <p className="text-[10px] text-theme-muted pt-1.5 border-t border-theme-main/50 tabular-nums">
                    {formatShortDate(item.plannedDate)} · {FORMAT_SHORT[item.preferredFormat] || "FB 1:1"}
                  </p>
                </div>
              </button>
            ))}
          </div>
          {filtered.length === 0 && (
            <div className="border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
              No marketing posts match your current filters.
            </div>
          )}
        </>
      )}

      {subTab === "campaigns" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {campaigns.map((camp) => {
            const count = items.filter((i) => i.campaignId === camp.id).length;
            return (
              <div key={camp.id} className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase text-theme-muted">
                  <span>{camp.status}</span>
                  <span className="tabular-nums">{count} posts</span>
                </div>
                <h4 className="text-sm font-bold text-theme-main">{camp.name}</h4>
                <p className="text-xs text-theme-muted">{camp.theme}</p>
                <p className="text-[11px] font-mono text-theme-muted pt-2 border-t border-theme-main/60 tabular-nums">
                  {formatShortDate(camp.startDate)} – {formatShortDate(camp.endDate)} · {camp.objective}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {subTab === "carousels" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {carousels.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
              No carousels saved yet. Build one inside Creative Workshop → Carousel Studio.
            </div>
          ) : (
            carousels.map((c) => (
              <div key={c.id} className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase text-theme-muted">
                  <span>{c.status}</span>
                  <span>{c.slides.length} slides</span>
                </div>
                <h4 className="text-sm font-bold text-theme-main">{c.title}</h4>
                <p className="text-theme-muted font-mono text-[11px]">{FORMAT_SHORT[c.format] || c.format}</p>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "motion" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {motionAssets.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
              No motion assets created yet. Open Creative Workshop → Motion MP4 Studio to create and render H.264 MP4s.
            </div>
          ) : (
            motionAssets.map((m) => (
              <div key={m.id} className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span className={m.hasRenderedVideo ? "text-emerald-500" : "text-theme-muted"}>{m.status}</span>
                  <span className="text-theme-muted">{m.durationSec}s</span>
                </div>
                <h4 className="text-sm font-bold text-theme-main">{m.title}</h4>
                <p className="text-theme-muted text-[11px]">{m.concept.replace(/_/g, " ")} · {FORMAT_SHORT[m.format] || m.format}</p>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "media" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {mediaItems.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
              No AI-generated or uploaded marketing media stored yet.
            </div>
          ) : (
            mediaItems.map((m) => (
              <div key={m.id} className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase text-theme-muted">
                  <span>{m.source}</span>
                  <span>{m.width && m.height ? `${m.width}×${m.height}` : m.mimeType}</span>
                </div>
                <p className="font-bold text-theme-main truncate">{m.label}</p>
                <p className="text-[11px] text-theme-muted line-clamp-2">{m.promptSummary || m.mimeType}</p>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "ideas" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ideaBank.map((idea) => (
            <div key={idea.id} className="bg-theme-card border border-theme-main rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E]">
                  {idea.pillar.replace(/_/g, " ")} · {FRANCHISE_SHORT[idea.franchise]}
                </p>
                <h4 className="text-sm font-bold text-theme-main leading-snug">{idea.title}</h4>
                <p className="text-xs text-theme-muted leading-relaxed">{idea.hook}</p>
                <p className="text-[11px] text-theme-main/90 italic pt-1">{idea.mainMessage}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-theme-main/60">
                <span className="text-[10px] font-mono text-theme-muted">{FAMILY_CODE[idea.recommendedFamily]}</span>
                {canMutate && (
                  <button
                    type="button"
                    disabled={creatingIdeaId === idea.id}
                    onClick={() => handleIdeaClick(idea)}
                    className="text-xs font-semibold text-theme-main hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingIdeaId === idea.id ? "Creating…" : "Turn into Draft"}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
