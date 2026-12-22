import React, { useMemo, useState } from "react";
import { Grid, Lightbulb, Plus, Search } from "lucide-react";
import type {
  MarketingContentItemRecord,
  MarketingContentStatus,
  MarketingDesignFamilyId,
  MarketingEditorialFranchise,
  MarketingIdeaBankItem,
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

interface MarketingLibraryViewProps {
  items: MarketingContentItemRecord[];
  ideaBank: MarketingIdeaBankItem[];
  canMutate: boolean;
  onOpenWorkshop: (itemId: string) => void;
  onOpenContactSheet: () => void;
  onTurnIdeaIntoDraft: (idea: MarketingIdeaBankItem) => Promise<void>;
}

export const MarketingLibraryView: React.FC<MarketingLibraryViewProps> = ({
  items,
  ideaBank,
  canMutate,
  onOpenWorkshop,
  onOpenContactSheet,
  onTurnIdeaIntoDraft,
}) => {
  const [subTab, setSubTab] = useState<"posts" | "ideas">("posts");
  const [search, setSearch] = useState("");
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [franchiseFilter, setFranchiseFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [creatingIdeaId, setCreatingIdeaId] = useState<string | null>(null);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-theme-main overflow-hidden self-start">
          <button
            type="button"
            onClick={() => setSubTab("posts")}
            className={`px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              subTab === "posts"
                ? "bg-theme-main text-theme-card"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            All Posts ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("ideas")}
            className={`px-3.5 py-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === "ideas"
                ? "bg-theme-main text-theme-card"
                : "text-theme-muted hover:text-theme-main"
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Idea Bank ({ideaBank.length})
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenContactSheet}
          className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-theme-main bg-theme-card text-theme-main hover:bg-theme-elevated inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Grid className="w-3.5 h-3.5" />
          <span>View 5×4 Contact Sheet</span>
        </button>
      </div>

      {subTab === "posts" ? (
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

            <select
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value)}
              aria-label="Filter by design family"
              className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main"
            >
              <option value="all">All Families</option>
              {(Object.keys(FAMILY_CODE) as MarketingDesignFamilyId[]).map((f) => (
                <option key={f} value={f}>
                  {FAMILY_CODE[f]}
                </option>
              ))}
            </select>

            <select
              value={franchiseFilter}
              onChange={(e) => setFranchiseFilter(e.target.value)}
              aria-label="Filter by franchise"
              className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main"
            >
              <option value="all">All Franchises</option>
              {(Object.keys(FRANCHISE_SHORT) as MarketingEditorialFranchise[]).map((f) => (
                <option key={f} value={f}>
                  {FRANCHISE_SHORT[f]}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main"
            >
              <option value="all">All Statuses</option>
              {(Object.keys(STATUS_LABEL) as MarketingContentStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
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
                    format="fb_feed_1x1"
                    cacheKey={`${item.updatedAt}_${item.headline}_${item.cta}_hv3`}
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
                    <h4 className="text-xs font-bold text-theme-main mt-1 line-clamp-2 leading-snug">
                      {item.title}
                    </h4>
                  </div>
                  <p className="text-[10px] text-theme-muted pt-1.5 border-t border-theme-main/50 tabular-nums">
                    {formatShortDate(item.plannedDate)} · FB 1:1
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ideaBank.map((idea) => (
            <div
              key={idea.id}
              className="bg-theme-card border border-theme-main rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E]">
                  {idea.pillar.replace(/_/g, " ")} · {FRANCHISE_SHORT[idea.franchise]}
                </p>
                <h4 className="text-sm font-bold text-theme-main leading-snug">{idea.title}</h4>
                <p className="text-xs text-theme-muted leading-relaxed">{idea.hook}</p>
                <p className="text-[11px] text-theme-main/90 italic pt-1">{idea.mainMessage}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-theme-main/60">
                <span className="text-[10px] font-mono text-theme-muted">
                  {FAMILY_CODE[idea.recommendedFamily]}
                </span>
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
