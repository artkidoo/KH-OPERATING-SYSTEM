import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Wand2,
  Film,
  Trash2,
  ExternalLink,
  Check,
  Clock,
  Globe,
  SlidersHorizontal,
} from "lucide-react";
import {
  BrandRoomAsset,
  BrandRoomCategoryId,
  BrandRoomCategoryMeta,
  BrandRoomContentPlanItem,
  BrandRoomContentPlanStatus,
  BrandRoomDailyRecommendation,
  BrandRoomFormatId,
  BrandRoomFormatMeta,
  BrandRoomIndustryMeta,
  BrandRoomIndustryType,
  BrandRoomMotionComposition,
  BrandRoomPlatformChannel,
} from "../../../types";

interface BrandRoomContentPlannerProps {
  planItems: BrandRoomContentPlanItem[];
  assets: BrandRoomAsset[];
  motionCompositions: BrandRoomMotionComposition[];
  industries: BrandRoomIndustryMeta[];
  platforms: BrandRoomPlatformChannel[];
  formats: BrandRoomFormatMeta[];
  categories: BrandRoomCategoryMeta[];
  canMutate: boolean;
  onFetchRecommendations: (params: {
    industry: BrandRoomIndustryType;
    weekStartDate: string;
    platformFocus?: string;
  }) => Promise<BrandRoomDailyRecommendation[]>;
  onCreatePlan: (payload: Partial<BrandRoomContentPlanItem> & { title: string }) => Promise<BrandRoomContentPlanItem | null>;
  onUpdatePlan: (itemId: string, updates: Partial<BrandRoomContentPlanItem>) => Promise<void>;
  onDeletePlan: (itemId: string) => Promise<void>;
  onOpenAssetInStudio: (asset: BrandRoomAsset) => void;
  onDevelopRecommendationInStudio: (rec: BrandRoomDailyRecommendation) => void;
  onAnimateRecommendationInMotion: (rec: BrandRoomDailyRecommendation) => void;
  onRecordAssetPublication: (
    assetId: string,
    payload: {
      platform: string;
      status: "scheduled_manual" | "published_manual";
      scheduledFor?: string;
      publishedUrl?: string;
      notes?: string;
    }
  ) => Promise<void>;
}

const PLAN_STATUS_LABELS: Record<BrandRoomContentPlanStatus, { label: string; colorClass: string }> = {
  planned: { label: "Planned", colorClass: "text-zinc-300 border-zinc-600/50" },
  draft: { label: "Draft", colorClass: "text-sky-400 border-sky-500/40" },
  in_production: { label: "In Production", colorClass: "text-amber-400 border-amber-500/40" },
  approved: { label: "Approved", colorClass: "text-emerald-400 border-emerald-500/40" },
  published: { label: "Published", colorClass: "text-[#FF1E1E] border-[#FF1E1E]/50" },
};

function getMondayIso(referenceIso?: string): string {
  const base = referenceIso ? new Date(`${referenceIso}T12:00:00Z`) : new Date();
  const day = base.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  base.setUTCDate(base.getUTCDate() + diff);
  return base.toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatShortDay(isoDate: string): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export const BrandRoomContentPlanner: React.FC<BrandRoomContentPlannerProps> = ({
  planItems,
  assets,
  motionCompositions,
  industries,
  platforms,
  formats,
  categories,
  canMutate,
  onFetchRecommendations,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onOpenAssetInStudio,
  onDevelopRecommendationInStudio,
  onAnimateRecommendationInMotion,
  onRecordAssetPublication,
}) => {
  const [calendarMode, setCalendarMode] = useState<"weekly" | "monthly">("weekly");
  const [weekStartDate, setWeekStartDate] = useState<string>(() => getMondayIso());
  const [monthCursor, setMonthCursor] = useState<string>(() => new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [selectedIndustry, setSelectedIndustry] = useState<BrandRoomIndustryType>("keedohub_platform");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [recommendations, setRecommendations] = useState<BrandRoomDailyRecommendation[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [activeRec, setActiveRec] = useState<BrandRoomDailyRecommendation | null>(null);
  const [adoptingId, setAdoptingId] = useState<string | null>(null);

  // Custom post composer drawer
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPlatform, setNewPlatform] = useState<BrandRoomPlatformChannel>("Instagram");
  const [newFormatId, setNewFormatId] = useState<BrandRoomFormatId>("ig_feed");
  const [newCategory, setNewCategory] = useState<BrandRoomCategoryId>("platform_awareness");
  const [newHeadline, setNewHeadline] = useState("");
  const [newObjective, setNewObjective] = useState("");
  const [newDirection, setNewDirection] = useState("");
  const [newLinkedAssetId, setNewLinkedAssetId] = useState("");
  const [newLinkedMotionId, setNewLinkedMotionId] = useState("");
  const [submittingNew, setSubmittingNew] = useState(false);

  // Distribution log panel toggle
  const [showDistributionLog, setShowDistributionLog] = useState(false);
  const [pubAssetId, setPubAssetId] = useState(assets[0]?.id || "");
  const [pubPlatform, setPubPlatform] = useState("Instagram");
  const [pubStatus, setPubStatus] = useState<"scheduled_manual" | "published_manual">("published_manual");
  const [pubUrl, setPubUrl] = useState("");
  const [pubNotes, setPubNotes] = useState("");

  useEffect(() => {
    if (!pubAssetId && assets.length > 0) setPubAssetId(assets[0].id);
  }, [assets]);

  useEffect(() => {
    let cancelled = false;
    setLoadingRecs(true);
    void onFetchRecommendations({
      industry: selectedIndustry,
      weekStartDate,
      platformFocus: platformFilter !== "all" ? platformFilter : undefined,
    })
      .then((recs) => {
        if (!cancelled) {
          setRecommendations(recs);
          if (recs.length > 0 && (!activeRec || activeRec.industry !== selectedIndustry)) {
            setActiveRec(recs[0]);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRecs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedIndustry, weekStartDate, platformFilter]);

  const weekDays = useMemo(() => {
    const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
    return names.map((dayName, i) => ({
      dayName,
      dateIso: addDaysIso(weekStartDate, i),
    }));
  }, [weekStartDate]);

  const monthlyCells = useMemo(() => {
    const [yrStr, moStr] = monthCursor.split("-");
    const year = Number(yrStr);
    const monthIdx = Number(moStr) - 1;
    const firstDay = new Date(Date.UTC(year, monthIdx, 1));
    const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
    // Mon-first leading pad (0=Mon..6=Sun)
    const jsDay = firstDay.getUTCDay();
    const leadingEmpty = jsDay === 0 ? 6 : jsDay - 1;
    const cells: Array<{ dateIso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < leadingEmpty; i++) cells.push({ dateIso: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, "0");
      cells.push({ dateIso: `${yrStr}-${moStr}-${dd}`, dayNum: d });
    }
    return cells;
  }, [monthCursor]);

  const filteredPlans = useMemo(() => {
    return planItems.filter((item) => {
      if (platformFilter !== "all" && item.platform !== platformFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      return true;
    });
  }, [planItems, platformFilter, statusFilter]);

  const handleAdoptRecommendation = async (rec: BrandRoomDailyRecommendation) => {
    if (!canMutate) return;
    setAdoptingId(rec.id);
    try {
      await onCreatePlan({
        title: rec.title,
        scheduledDate: rec.dateIso,
        platform: rec.platform,
        industry: rec.industry,
        formatId: rec.formatId,
        category: rec.category,
        status: "planned",
        objective: `${rec.pillarLabel} · ${rec.recommendedTiming}`,
        headline: rec.hookHeadline,
        creativeDirection: rec.creativeAngle,
        visualNote: rec.visualDirection,
        caption: rec.captionStarter,
        ctaLabel: rec.ctaLabel,
        recommendationId: rec.id,
      });
    } finally {
      setAdoptingId(null);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !newTitle.trim()) return;
    setSubmittingNew(true);
    try {
      const created = await onCreatePlan({
        title: newTitle.trim(),
        scheduledDate: newDate,
        platform: newPlatform,
        industry: selectedIndustry,
        formatId: newFormatId,
        category: newCategory,
        status: "planned",
        headline: newHeadline.trim() || newTitle.trim(),
        objective: newObjective.trim() || "Campaign schedule milestone",
        creativeDirection: newDirection.trim(),
        linkedAssetId: newLinkedAssetId || undefined,
        linkedMotionId: newLinkedMotionId || undefined,
      });
      if (created) {
        setNewTitle("");
        setNewHeadline("");
        setNewObjective("");
        setNewDirection("");
        setShowCreateForm(false);
      }
    } finally {
      setSubmittingNew(false);
    }
  };

  const selectedIndustryMeta = industries.find((i) => i.id === selectedIndustry);
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Top Planner Control Strip */}
      <div className="border-b border-theme-main pb-4 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#FF1E1E]">
            <Calendar className="w-3.5 h-3.5" />
            <span>Editorial Content Planner &amp; Weekly Guidance</span>
          </div>
          <h4 className="text-lg sm:text-xl font-bold tracking-tight text-theme-main">
            Mon–Sun Publishing Cadence &amp; Industry Playbooks
          </h4>
          <p className="text-xs text-theme-muted max-w-2xl">
            Schedule planned, draft, in-production, approved, and published content across Instagram, LinkedIn, X, TikTok, YouTube, Newsletter, and Blog. Direct social API auto-posting is not connected; manual distribution logs stay synchronized below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Calendar View Switcher */}
          <div className="inline-flex border border-theme-main bg-theme-card p-0.5">
            <button
              type="button"
              onClick={() => setCalendarMode("weekly")}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                calendarMode === "weekly" ? "bg-[#FF1E1E] text-white" : "text-theme-muted hover:text-theme-main"
              }`}
            >
              Weekly Mon–Sun
            </button>
            <button
              type="button"
              onClick={() => setCalendarMode("monthly")}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                calendarMode === "monthly" ? "bg-[#FF1E1E] text-white" : "text-theme-muted hover:text-theme-main"
              }`}
            >
              Monthly Calendar
            </button>
          </div>

          {canMutate && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="px-3.5 py-2 bg-[#FF1E1E] hover:bg-[#e11616] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showCreateForm ? "Close Form" : "Schedule Post"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Industry, Platform & Date Range Toolbar */}
      <div className="border border-theme-main bg-theme-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-4">
          <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
            Business Type / Industry Lens
          </label>
          <select
            value={selectedIndustry}
            onChange={(e) => setSelectedIndustry(e.target.value as BrandRoomIndustryType)}
            className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main font-semibold"
          >
            {industries.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
            Platform Focus
          </label>
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
          >
            <option value="all">All Platforms</option>
            {platforms.map((pl) => (
              <option key={pl} value={pl}>
                {pl}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
            Workflow State
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
          >
            <option value="all">All States ({planItems.length})</option>
            <option value="planned">Planned</option>
            <option value="draft">Draft</option>
            <option value="in_production">In Production</option>
            <option value="approved">Approved</option>
            <option value="published">Published</option>
          </select>
        </div>

        <div className="lg:col-span-4 flex items-center justify-between gap-2">
          {calendarMode === "weekly" ? (
            <div className="flex items-center gap-1.5 w-full justify-end">
              <button
                type="button"
                onClick={() => setWeekStartDate((w) => addDaysIso(w, -7))}
                className="p-2 border border-theme-main bg-theme-main/50 hover:bg-theme-elevated text-theme-main cursor-pointer"
                title="Previous Week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekStartDate(getMondayIso())}
                className="px-3 py-2 border border-theme-main bg-theme-main/50 hover:bg-theme-elevated text-xs font-mono tabular-nums text-theme-main cursor-pointer whitespace-nowrap"
              >
                Week of {formatShortDay(weekStartDate)}
              </button>
              <button
                type="button"
                onClick={() => setWeekStartDate((w) => addDaysIso(w, 7))}
                className="p-2 border border-theme-main bg-theme-main/50 hover:bg-theme-elevated text-theme-main cursor-pointer"
                title="Next Week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 w-full justify-end">
              <input
                type="month"
                value={monthCursor}
                onChange={(e) => setMonthCursor(e.target.value || monthCursor)}
                className="px-3 py-2 bg-theme-input border border-theme-main text-xs font-mono text-theme-main"
              />
            </div>
          )}
        </div>
      </div>

      {/* Inline Custom Post Form */}
      {showCreateForm && canMutate && (
        <form
          onSubmit={handleCreateCustom}
          className="border border-[#FF1E1E]/40 bg-theme-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-theme-main pb-2.5">
            <h5 className="text-sm font-bold text-theme-main">Schedule Content Plan Entry</h5>
            <span className="text-[11px] font-mono text-theme-muted">
              Industry: {selectedIndustryMeta?.label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Entry Title
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Wednesday Release Drop Reel"
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Scheduled Date
              </label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Platform
              </label>
              <select
                value={newPlatform}
                onChange={(e) => setNewPlatform(e.target.value as BrandRoomPlatformChannel)}
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                {platforms.map((pl) => (
                  <option key={pl} value={pl}>
                    {pl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Format Spec
              </label>
              <select
                value={newFormatId}
                onChange={(e) => setNewFormatId(e.target.value as BrandRoomFormatId)}
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                {formats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Hook Headline
              </label>
              <input
                type="text"
                value={newHeadline}
                onChange={(e) => setNewHeadline(e.target.value)}
                placeholder="Primary editorial line..."
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Pillar Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as BrandRoomCategoryId)}
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Creative Objective
              </label>
              <input
                type="text"
                value={newObjective}
                onChange={(e) => setNewObjective(e.target.value)}
                placeholder="e.g. Drive waitlist visits"
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Link Existing Studio Visual (Optional)
              </label>
              <select
                value={newLinkedAssetId}
                onChange={(e) => setNewLinkedAssetId(e.target.value)}
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="">None</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Link Motion Piece (Optional)
              </label>
              <select
                value={newLinkedMotionId}
                onChange={(e) => setNewLinkedMotionId(e.target.value)}
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                <option value="">None</option>
                {motionCompositions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.aspectRatio})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
              Creative Direction &amp; Execution Notes
            </label>
            <textarea
              rows={2}
              value={newDirection}
              onChange={(e) => setNewDirection(e.target.value)}
              placeholder="Visual art direction, audio reference, or caption cue..."
              className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3.5 py-2 border border-theme-main text-xs text-theme-muted hover:text-theme-main cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingNew}
              className="px-4 py-2 bg-[#FF1E1E] hover:bg-[#e11616] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submittingNew ? "Saving…" : "Save to Content Plan"}
            </button>
          </div>
        </form>
      )}

      {/* WEEKLY CALENDAR (MON–SUN) OR MONTHLY CALENDAR */}
      {calendarMode === "weekly" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
          {weekDays.map(({ dayName, dateIso }) => {
            const dayPlans = filteredPlans.filter((p) => p.scheduledDate === dateIso);
            const dayAssets = assets.filter((a) => a.scheduledDate === dateIso);
            const dayRec = recommendations.find((r) => r.dateIso === dateIso);
            const isToday = dateIso === todayIso;

            return (
              <div
                key={dateIso}
                className={`border flex flex-col justify-between min-h-[260px] ${
                  isToday
                    ? "border-[#FF1E1E] bg-[#FF1E1E]/[0.04]"
                    : "border-theme-main bg-theme-card"
                }`}
              >
                <div className="p-3 space-y-2.5">
                  {/* Day Header */}
                  <div className="flex items-baseline justify-between border-b border-theme-main pb-2">
                    <span className="text-xs font-bold text-theme-main">{dayName.slice(0, 3)}</span>
                    <span className={`text-[11px] font-mono tabular-nums ${isToday ? "text-[#FF1E1E] font-bold" : "text-theme-muted"}`}>
                      {formatShortDay(dateIso)}
                    </span>
                  </div>

                  {/* Scheduled Plan Items */}
                  {dayPlans.map((plan) => {
                    const st = PLAN_STATUS_LABELS[plan.status] || PLAN_STATUS_LABELS.planned;
                    return (
                      <div
                        key={plan.id}
                        className="p-2.5 border border-theme-main bg-theme-main/50 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                          <span className="text-[#FF1E1E] font-bold uppercase truncate">
                            {plan.platform}
                          </span>
                          <span className={`uppercase font-semibold ${st.colorClass}`}>
                            {st.label}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-theme-main leading-snug line-clamp-2">
                          {plan.title}
                        </div>
                        {canMutate && (
                          <div className="pt-1 flex items-center justify-between gap-1">
                            <select
                              aria-label={`Status for ${plan.title}`}
                              value={plan.status}
                              onChange={(e) =>
                                void onUpdatePlan(plan.id, {
                                  status: e.target.value as BrandRoomContentPlanStatus,
                                })
                              }
                              className="px-1.5 py-0.5 bg-theme-input border border-theme-main text-[10px] font-mono text-theme-main max-w-[115px]"
                            >
                              <option value="planned">Planned</option>
                              <option value="draft">Draft</option>
                              <option value="in_production">In Prod</option>
                              <option value="approved">Approved</option>
                              <option value="published">Published</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => void onDeletePlan(plan.id)}
                              title="Remove plan entry"
                              className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Scheduled Brand Room Visual Assets */}
                  {dayAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => onOpenAssetInStudio(asset)}
                      className="w-full p-2 border border-sky-500/30 bg-sky-950/20 text-left space-y-0.5 hover:border-sky-400 cursor-pointer"
                    >
                      <div className="text-[10px] font-mono text-sky-400 uppercase">
                        Studio Asset · {asset.status}
                      </div>
                      <div className="text-xs font-semibold text-theme-main line-clamp-1">
                        {asset.title}
                      </div>
                    </button>
                  ))}

                  {/* Inline Daily Recommendation Preview when Slot Open */}
                  {dayPlans.length === 0 && dayAssets.length === 0 && dayRec && (
                    <div className="pt-1 space-y-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                        Suggested · {dayRec.platform}
                      </div>
                      <p className="text-xs font-semibold text-theme-main leading-snug line-clamp-2">
                        {dayRec.title}
                      </p>
                      <p className="text-[11px] text-theme-muted line-clamp-2">
                        {dayRec.creativeAngle}
                      </p>
                    </div>
                  )}
                </div>

                {/* Day Quick Footer */}
                {dayRec && (
                  <div className="px-3 py-2 border-t border-theme-main/70 flex items-center justify-between gap-1 bg-theme-main/20">
                    <button
                      type="button"
                      onClick={() => setActiveRec(dayRec)}
                      className="text-[11px] font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
                    >
                      Inspect Idea
                    </button>
                    {canMutate && (
                      <button
                        type="button"
                        disabled={adoptingId === dayRec.id}
                        onClick={() => void handleAdoptRecommendation(dayRec)}
                        className="text-[11px] font-bold text-[#FF1E1E] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {adoptingId === dayRec.id ? "Adding…" : "+ Plan"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* MONTHLY CALENDAR VIEW */
        <div className="border border-theme-main bg-theme-card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-theme-main bg-theme-main/40">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div
                key={d}
                className="px-2.5 py-2 text-[11px] font-mono uppercase tracking-wider text-theme-muted border-r last:border-r-0 border-theme-main"
              >
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthlyCells.map((cell, idx) => {
              if (!cell.dateIso) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[104px] border-r border-b border-theme-main bg-theme-main/20"
                  />
                );
              }
              const cPlans = filteredPlans.filter((p) => p.scheduledDate === cell.dateIso);
              const cAssets = assets.filter((a) => a.scheduledDate === cell.dateIso);
              const isToday = cell.dateIso === todayIso;
              return (
                <div
                  key={cell.dateIso}
                  className={`min-h-[104px] p-2 border-r border-b border-theme-main space-y-1.5 ${
                    isToday ? "bg-[#FF1E1E]/[0.06]" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isToday ? "text-[#FF1E1E] font-bold" : "text-theme-muted"
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {canMutate && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewDate(cell.dateIso!);
                          setShowCreateForm(true);
                        }}
                        title={`Schedule on ${cell.dateIso}`}
                        className="text-[11px] text-theme-muted hover:text-[#FF1E1E] cursor-pointer"
                      >
                        +
                      </button>
                    )}
                  </div>
                  {cPlans.slice(0, 2).map((p) => (
                    <div
                      key={p.id}
                      className="px-1.5 py-1 border border-theme-main bg-theme-main/60 text-[10px] truncate"
                      title={`${p.platform}: ${p.title} (${p.status})`}
                    >
                      <span className="text-[#FF1E1E] font-bold">{p.platform}</span> · {p.title}
                    </div>
                  ))}
                  {cAssets.slice(0, 1).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onOpenAssetInStudio(a)}
                      className="w-full text-left px-1.5 py-1 border border-sky-500/30 bg-sky-950/30 text-[10px] truncate text-sky-300 cursor-pointer"
                    >
                      {a.title}
                    </button>
                  ))}
                  {cPlans.length + cAssets.length > 3 && (
                    <div className="text-[10px] font-mono text-theme-muted">
                      +{cPlans.length + cAssets.length - 3} more
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CURATED DAILY RECOMMENDATIONS ENGINE ("WHAT SHOULD I POST MON / TUE / WED?") */}
      <div className="border border-theme-main bg-[#080808] text-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#FF1E1E]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Daily Direction Engine · {selectedIndustryMeta?.label}</span>
            </div>
            <h5 className="text-base sm:text-lg font-bold">
              What Should You Publish Monday Through Sunday?
            </h5>
            <p className="text-xs text-zinc-400">
              {selectedIndustryMeta?.audienceSummary} — Tone: {selectedIndustryMeta?.editorialTone}
            </p>
          </div>
          {loadingRecs && (
            <span className="text-xs font-mono text-zinc-400">Refreshing cadence…</span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Day Selector List (Mon-Sun) */}
          <div className="lg:col-span-5 divide-y divide-white/10 border border-white/10">
            {recommendations.map((rec) => {
              const selected = activeRec?.id === rec.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setActiveRec(rec)}
                  className={`w-full px-3.5 py-3 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selected ? "bg-[#FF1E1E]/15" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className={selected ? "text-[#FF1E1E] font-bold uppercase" : "text-zinc-400 uppercase"}>
                        {rec.dayOfWeek}
                      </span>
                      <span className="text-zinc-600">·</span>
                      <span className="text-zinc-300">{rec.platform}</span>
                      <span className="text-zinc-600">·</span>
                      <span className="text-zinc-400 tabular-nums">{rec.dateIso}</span>
                    </div>
                    <div className="text-xs font-bold text-white truncate">{rec.title}</div>
                  </div>
                  <ChevronRight className={`w-4 h-4 shrink-0 ${selected ? "text-[#FF1E1E]" : "text-zinc-500"}`} />
                </button>
              );
            })}
          </div>

          {/* Active Daily Recommendation Brief & One-Click Workflows */}
          <div className="lg:col-span-7 border border-white/15 bg-[#0e0e11] p-5 space-y-4">
            {activeRec ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[#FF1E1E] font-bold uppercase">
                    {activeRec.dayOfWeek} · {activeRec.pillarLabel}
                  </span>
                  <span className="text-zinc-400 tabular-nums">{activeRec.recommendedTiming}</span>
                </div>

                <div className="space-y-2">
                  <h6 className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug text-white">
                    {activeRec.hookHeadline}
                  </h6>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    {activeRec.subheadline}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      Strategic Angle
                    </div>
                    <p className="text-zinc-200 leading-relaxed">{activeRec.creativeAngle}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      Visual &amp; Motion Direction
                    </div>
                    <p className="text-zinc-200 leading-relaxed">{activeRec.visualDirection}</p>
                  </div>
                </div>

                <div className="p-3 border border-white/10 bg-black/50 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    Caption Starter ({activeRec.platform})
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">{activeRec.captionStarter}</p>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-2">
                  {canMutate && (
                    <button
                      type="button"
                      disabled={adoptingId === activeRec.id}
                      onClick={() => void handleAdoptRecommendation(activeRec)}
                      className="px-4 py-2 bg-[#FF1E1E] hover:bg-[#e11616] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {adoptingId === activeRec.id
                          ? "Scheduling…"
                          : `Add to ${activeRec.dayOfWeek} Plan`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDevelopRecommendationInStudio(activeRec)}
                    className="px-3.5 py-2 border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    <span>Develop Static Visual</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAnimateRecommendationInMotion(activeRec)}
                    className="px-3.5 py-2 border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Animate in Motion Studio</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-zinc-400 py-8 text-center">
                Select any day on the left to inspect its curated briefing.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* MANUAL DISTRIBUTION LOG COLLAPSIBLE SECTION */}
      <div className="border border-theme-main bg-theme-card">
        <button
          type="button"
          onClick={() => setShowDistributionLog((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-theme-main/30"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-theme-main">
            <Globe className="w-4 h-4 text-[#FF1E1E]" />
            <span>Manual Publication &amp; URL Archive Log</span>
          </div>
          <span className="text-[11px] font-mono text-theme-muted">
            {showDistributionLog ? "Hide Log" : "Open Logger & History"}
          </span>
        </button>

        {showDistributionLog && (
          <div className="p-5 border-t border-theme-main grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!canMutate || !pubAssetId) return;
                await onRecordAssetPublication(pubAssetId, {
                  platform: pubPlatform,
                  status: pubStatus,
                  publishedUrl: pubUrl || undefined,
                  notes: pubNotes || undefined,
                });
                setPubUrl("");
                setPubNotes("");
              }}
              className="lg:col-span-5 space-y-3"
            >
              <p className="text-xs text-theme-muted">
                Social network OAuth auto-publishing is disabled. Log live post URLs manually once published from exported assets.
              </p>
              <select
                value={pubAssetId}
                disabled={!canMutate || assets.length === 0}
                onChange={(e) => setPubAssetId(e.target.value)}
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              >
                {assets.length === 0 ? (
                  <option value="">Save at least one visual asset first</option>
                ) : (
                  assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.status})
                    </option>
                  ))
                )}
              </select>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={pubPlatform}
                  disabled={!canMutate}
                  onChange={(e) => setPubPlatform(e.target.value)}
                  className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  {platforms.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
                <select
                  value={pubStatus}
                  disabled={!canMutate}
                  onChange={(e) => setPubStatus(e.target.value as "scheduled_manual" | "published_manual")}
                  className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
                >
                  <option value="published_manual">Published Manually</option>
                  <option value="scheduled_manual">Queued Externally</option>
                </select>
              </div>
              <input
                type="url"
                value={pubUrl}
                disabled={!canMutate}
                onChange={(e) => setPubUrl(e.target.value)}
                placeholder="https://instagram.com/p/..."
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              />
              <input
                type="text"
                value={pubNotes}
                disabled={!canMutate}
                onChange={(e) => setPubNotes(e.target.value)}
                placeholder="Campaign context or UTM note..."
                className="w-full px-3 py-2 bg-theme-input border border-theme-main text-xs text-theme-main"
              />
              {canMutate && assets.length > 0 && (
                <button
                  type="submit"
                  className="w-full py-2 bg-[#FF1E1E] text-white text-xs font-bold cursor-pointer"
                >
                  Log Distribution Record
                </button>
              )}
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-theme-muted">
                Published &amp; Exported Asset Records
              </div>
              <div className="divide-y divide-theme-main max-h-[260px] overflow-y-auto border border-theme-main">
                {assets.filter((a) => (a.publicationLog?.length || 0) > 0).length === 0 ? (
                  <p className="text-xs text-theme-muted py-6 text-center">
                    No manual social publications logged yet.
                  </p>
                ) : (
                  assets
                    .filter((a) => (a.publicationLog?.length || 0) > 0)
                    .map((a) => (
                      <div key={a.id} className="p-3 space-y-1">
                        <div className="text-xs font-bold text-theme-main">{a.title}</div>
                        {(a.publicationLog || []).map((entry) => (
                          <div key={entry.id} className="flex items-center justify-between text-[11px] text-theme-muted">
                            <span>
                              <strong className="text-[#FF1E1E] font-mono">{entry.platform}</strong> ·{" "}
                              {entry.status === "published_manual" ? "Published" : "Queued"}
                              {entry.notes ? ` — ${entry.notes}` : ""}
                            </span>
                            {entry.publishedUrl && (
                              <a
                                href={entry.publishedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#FF1E1E] hover:underline flex items-center gap-1"
                              >
                                <span>Open</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
