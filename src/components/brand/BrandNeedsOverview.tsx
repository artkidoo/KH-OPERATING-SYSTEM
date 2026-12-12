import React, { useMemo, useState } from "react";
import { ArrowUpRight, Building2, CheckCircle2, Circle, Clock3, X, Zap } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { BrandIndustry, brandNeedCategories, getBrandIndustry, getIndustryLabel, getNeedStatus, getRecommendedNeeds, NeedStatus, analyzeBrandNeed, getBrandRecommendations, BrandNeedAnalysis, NeedPriority } from "../../data/brandNeeds";
import { ActiveTab } from "../../types";

interface BrandNeedsOverviewProps {
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
  onNavigateTab?: (tab: string) => void;
  brandMode?: boolean;
}

const industries: BrandIndustry[] = ["automotive", "startup", "business", "brand", "creator", "restaurant", "other"];

const statusConfig: Record<NeedStatus, { label: string; className: string; icon: React.ElementType }> = {
  complete: { label: "Complete", className: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20", icon: CheckCircle2 },
  attention: { label: "Needs Attention", className: "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/20", icon: Clock3 },
  not_started: { label: "Not Started", className: "text-[var(--bento-muted)] bg-[var(--bento-elevated)] border-[var(--bento-border)]", icon: Circle },
};

export const BrandNeedsOverview: React.FC<BrandNeedsOverviewProps> = ({ onNotify, onNavigateTab, brandMode = false }) => {
  const { workspace, brandCore, products, assets, contentItems, updateCurrentWorkspace } = useWorkspace();
  const [isSavingIndustry, setIsSavingIndustry] = useState(false);
  const [selectedNeed, setSelectedNeed] = useState<BrandNeedAnalysis | null>(null);
  const industry = brandMode && workspace?.identityType === "artist" ? "business" : getBrandIndustry(workspace, brandCore);
  const data = { workspace, brandCore, products, assets, contentItems };

  const statuses = useMemo(
    () => new Map(brandNeedCategories.flatMap((category) => category.needs.map((need) => [need.id, getNeedStatus(need, data)]))),
    [workspace, brandCore, products, assets, contentItems],
  );
  const allNeeds = brandNeedCategories.flatMap((category) =>
    category.needs.filter((need) => !brandMode || !need.recommendedFor?.length || !need.recommendedFor.every((item) => item === "artist")),
  );
  const analyses = allNeeds.map((need) => analyzeBrandNeed(need, industry, data));
  const recommendations = getBrandRecommendations(analyses);
  const missingNeeds = analyses.filter((analysis) => analysis.status !== "complete");
  const recommendedNeeds = getRecommendedNeeds(industry).filter((need) => statuses.get(need.id) !== "complete").slice(0, 3);
  const priorityNeeds = recommendations.slice(0, 5);
  const completeCount = allNeeds.filter((need) => statuses.get(need.id) === "complete").length;
  const attentionCount = allNeeds.filter((need) => statuses.get(need.id) === "attention").length;
  const notStartedCount = allNeeds.filter((need) => statuses.get(need.id) === "not_started").length;
  const completedNeeds = allNeeds.filter((need) => statuses.get(need.id) === "complete").slice(0, 4);
  const businessName = brandCore?.brandName || workspace?.name || "Your business";

  const changeIndustry = async (nextIndustry: BrandIndustry) => {
    setIsSavingIndustry(true);
    try {
      await updateCurrentWorkspace({ genreOrNiche: nextIndustry === "other" ? "" : nextIndustry });
      onNotify("Business category updated.", "success");
    } catch {
      onNotify("We could not update the business category.", "error");
    } finally {
      setIsSavingIndustry(false);
    }
  };

  const navigateNeed = (need: { id?: string; actionTab?: ActiveTab; studioServiceCategory?: string }) => {
    if (!onNavigateTab) return;
    if (need.actionTab === "studio") {
      if (need.studioServiceCategory === "business_documents") {
        onNavigateTab("documents");
        return;
      }
      onNavigateTab("creative-department");
      return;
    }
    if (need.actionTab === "brand-os") {
      if (
        need.id &&
        [
          "logo",
          "colors",
          "typography",
          "guidelines",
          "website",
          "social-profiles",
          "google-business",
          "whatsapp-business",
        ].includes(need.id)
      ) {
        onNavigateTab("brand-profile");
        return;
      }
      onNavigateTab("marketing");
      return;
    }
    if (need.actionTab === "command-center") {
      onNavigateTab("home");
      return;
    }
    onNavigateTab("creative-department");
  };

  return (
    <div className="workspace-page space-y-6 max-w-6xl mx-auto">
      <section className="bento-card p-4 sm:p-6 lg:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <Building2 className="h-4 w-4" /> Business Identity
            </div>
            <h2 className="font-['Space_Grotesk'] text-2xl sm:text-4xl font-black tracking-tight text-[var(--bento-text)]">{businessName}</h2>
            <p className="mt-2 max-w-2xl text-xs sm:text-sm leading-6 text-[var(--bento-muted)]">
              Your Brand OS identifies the foundations your business needs to look professional, become visible, and grow.
            </p>
          </div>
          <label className="w-full max-w-xs text-xs font-semibold text-[var(--bento-muted)]">
            Business type / industry
            <select
              value={industry}
              disabled={isSavingIndustry}
              onChange={(event) => void changeIndustry(event.target.value as BrandIndustry)}
              className="mt-2 w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2.5 text-sm text-[var(--bento-text)] outline-none focus:border-[var(--accent-color)]"
            >
              {industries.map((item) => <option key={item} value={item}>{getIndustryLabel(item)}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-5 sm:mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {[
            ["Description", brandMode && workspace?.identityType === "artist" ? "Add a short description of your business and the customers you serve." : workspace?.bio || "Add a short description in your business profile."],
            ["Main goal", brandMode && workspace?.identityType === "artist" ? "Define the outcome your business is working toward." : brandCore?.positioning?.valueProposition || "Define what you want the business to achieve."],
            ["Current progress", `${completeCount} completed · ${attentionCount} need attention · ${notStartedCount} not started`],
          ].map(([label, value], idx) => (
            <div key={label} className={`rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 sm:p-4 ${idx === 2 ? "col-span-2 sm:col-span-1" : ""}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">{label}</p>
              <p className="mt-1.5 sm:mt-2 line-clamp-2 text-xs sm:text-sm text-[var(--bento-text)]">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3">
        <div className="bento-card-highlight p-4 sm:p-5 sm:col-span-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">Brand OS Health</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xl sm:text-2xl font-black text-[var(--bento-text)] tabular-nums">{completeCount} needs completed</p><p className="text-xs sm:text-sm text-[var(--bento-muted)] tabular-nums">{attentionCount} need attention · {notStartedCount} not started</p></div>
          <span className="text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-300">{missingNeeds.length ? "Your business foundation is taking shape." : "Your foundation is ready."}</span>
          </div>
        </div>
        <div className="bento-card p-4 sm:p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--bento-subtle)]">Your next move</p>
          <p className="mt-2 sm:mt-3 text-base sm:text-lg font-bold text-[var(--bento-text)]">{priorityNeeds[0]?.title || "Review your setup"}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--bento-muted)]">{priorityNeeds[0]?.reason || "Your core setup is ready for review."}</p>
          <button onClick={() => { const next = priorityNeeds[0] && analyses.find((analysis) => analysis.need.id === priorityNeeds[0].needId); if (next) navigateNeed(next.need); }} className="mt-3 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer">Start <ArrowUpRight className="ml-1 inline h-3.5 w-3.5" /></button>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-[var(--bento-subtle)]">Overview</p><h3 className="mt-1 text-xl font-bold text-[var(--bento-text)]">Business needs by category</h3></div><span className="text-xs text-[var(--bento-subtle)] tabular-nums">{completeCount} complete</span></div>
        <div className="grid gap-2.5 sm:gap-4 grid-cols-2 xl:grid-cols-3">
          {brandNeedCategories.map((category) => {
            const visibleNeeds = category.needs.filter((need) => !brandMode || !need.recommendedFor?.length || !need.recommendedFor.every((item) => item === "artist"));
            const categoryMissing = visibleNeeds.filter((need) => statuses.get(need.id) !== "complete").length;
            return <div key={category.id} className="bento-card rounded-2xl p-3 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3"><div><h4 className="text-xs sm:text-base font-bold text-[var(--bento-text)]">{category.id}</h4><p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs leading-4 sm:leading-5 text-[var(--bento-muted)] line-clamp-2">{category.description}</p></div><span className={`rounded-md px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold shrink-0 w-fit ${categoryMissing ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"}`}>{categoryMissing ? "Needs Attention" : "Complete"}</span></div>
              <div className="mt-3 sm:mt-4 space-y-1.5 sm:space-y-2">{visibleNeeds.slice(0, 4).map((need) => { const status = statuses.get(need.id) || "not_started"; const config = statusConfig[status]; const Icon = config.icon; return <button key={need.id} onClick={() => setSelectedNeed(analyses.find((analysis) => analysis.need.id === need.id) || null)} className="flex flex-col sm:flex-row w-full sm:items-center justify-between gap-1 sm:gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 sm:px-3 py-1.5 sm:py-2 text-left hover:border-[var(--accent-border)] cursor-pointer transition-colors"><span className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-[var(--bento-text)] min-w-0"><Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" /><span className="truncate">{need.label}</span></span><span className={`rounded-md border px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-mono shrink-0 w-fit ${config.className}`}>{config.label}</span></button>; })}</div>
              {visibleNeeds.length > 4 && <p className="mt-2.5 sm:mt-3 text-[10px] sm:text-[11px] text-[var(--bento-subtle)]">+ {visibleNeeds.length - 4} more</p>}
            </div>;
          })}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="bento-card rounded-2xl p-4 sm:p-5"><div className="flex items-center gap-2"><Zap className="h-4 w-4 text-amber-500" /><h3 className="font-bold text-[var(--bento-text)]">Priority items</h3></div><p className="mt-1 text-xs text-[var(--bento-muted)]">Important work ordered by foundation, industry relevance, and current status.</p><div className="mt-4 space-y-3">{priorityNeeds.map((recommendation) => <button key={recommendation.needId} onClick={() => setSelectedNeed(analyses.find((analysis) => analysis.need.id === recommendation.needId) || null)} className="flex w-full items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3 text-left last:border-0 last:pb-0 cursor-pointer"><div><p className="text-sm font-semibold text-[var(--bento-text)]">{recommendation.title}</p><p className="text-xs text-[var(--bento-muted)]">{recommendation.impact}</p></div><span className={`rounded-md px-2 py-0.5 text-[10px] font-mono font-bold shrink-0 ${recommendation.priority === "high" ? "bg-red-500/10 text-[var(--accent-pill-text)]" : recommendation.priority === "medium" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-[var(--bento-elevated)] text-[var(--bento-muted)]"}`}>{recommendation.priority}</span></button>)}</div></div>
        <div className="bento-card-highlight rounded-2xl p-4 sm:p-5"><h3 className="font-bold text-[var(--bento-text)]">Recommended by KeedoHub</h3><p className="mt-1 text-xs leading-5 text-[var(--bento-muted)]">Build the essentials first. These recommendations are based on your category and the evidence currently in your workspace.</p><div className="mt-4 space-y-3">{recommendedNeeds.length ? recommendedNeeds.map((need) => <button key={need.id} onClick={() => navigateNeed(need)} className="flex w-full items-center justify-between rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 text-left hover:border-[var(--accent-border)] cursor-pointer transition-colors"><span><span className="block text-sm font-semibold text-[var(--bento-text)]">{need.label}</span><span className="text-xs text-[var(--bento-muted)]">{need.description}</span></span><ArrowUpRight className="h-4 w-4 text-[var(--accent-pill-text)] shrink-0" /></button>) : <p className="text-sm text-[var(--bento-muted)]">Your core setup is in good shape. Review the full checklist for what is next.</p>}</div></div>
      </section>

      {completedNeeds.length > 0 && (
        <section className="bento-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--bento-subtle)]">Recent completed work</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {completedNeeds.map((need) => <span key={need.id} className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />{need.label}</span>)}
          </div>
        </section>
      )}

      {selectedNeed && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="brand-need-detail-title">
          <div className="w-full max-w-lg rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">{selectedNeed.need.category || "Business need"}</p>
                <h3 id="brand-need-detail-title" className="mt-2 text-2xl font-black text-[var(--bento-text)]">{selectedNeed.need.label}</h3>
              </div>
              <button onClick={() => setSelectedNeed(null)} aria-label="Close need details" className="rounded-lg p-2 text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className={`rounded-md border px-2.5 py-1 text-xs font-mono font-bold ${statusConfig[selectedNeed.status].className}`}>{statusConfig[selectedNeed.status].label}</span>
              <span className={`rounded-md px-2.5 py-1 text-xs font-mono font-bold ${selectedNeed.priority === "high" ? "bg-red-500/10 text-[var(--accent-pill-text)]" : selectedNeed.priority === "medium" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-[var(--bento-elevated)] text-[var(--bento-muted)]"}`}>{selectedNeed.priority} priority</span>
            </div>
            <div className="mt-6 space-y-4 text-sm">
              <div><p className="font-bold text-[var(--bento-text)]">Why this matters</p><p className="mt-1 leading-6 text-[var(--bento-muted)]">{selectedNeed.impact}</p></div>
              <div><p className="font-bold text-[var(--bento-text)]">Why KeedoHub recommends it</p><p className="mt-1 leading-6 text-[var(--bento-muted)]">{selectedNeed.whyRecommended}</p></div>
              <div><p className="font-bold text-[var(--bento-text)]">What completing it unlocks</p><p className="mt-1 leading-6 text-[var(--bento-muted)]">A stronger foundation for the next stage of your business visibility and customer experience.</p></div>
            </div>
            <button onClick={() => { navigateNeed(selectedNeed.need); setSelectedNeed(null); }} className="mt-6 w-full rounded-xl bg-theme-accent px-4 py-3 text-sm font-bold cursor-pointer">{selectedNeed.action} with KeedoHub <ArrowUpRight className="ml-1 inline h-4 w-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
};
