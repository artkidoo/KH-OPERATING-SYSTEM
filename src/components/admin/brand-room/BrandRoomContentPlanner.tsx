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
      <div className="border-b border-[var(--bento-border)] pb-4 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-color)] font-bold">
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
          <div className="inline-flex rounded-xl border border-[var(--bento-border)] bg-theme-card/30 p-0.5 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setCalendarMode("weekly")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                calendarMode === "weekly" ? "bg-[var(--accent-color)] text-white" : "text-theme-muted hover:text-theme-main"
              }`}
            >
              Weekly Mon–Sun
            </button>
            <button
              type="button"
              onClick={() => setCalendarMode("monthly")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                calendarMode === "monthly" ? "bg-[var(--accent-color)] text-white" : "text-theme-muted hover:text-theme-main"
              }`}
            >
              Monthly Calendar
            </button>
          </div>

          {canMutate && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showCreateForm ? "Close Form" : "Schedule Post"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Industry, Platform & Date Range Toolbar */}
      <div className="workspace-os-glass p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-4">
          <label className="block text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1">
            Business Type / Industry Lens
          </label>
          <select
            value={selectedIndustry}
            onChange={(e) => setSelectedIndustry(e.target.value as BrandRoomIndustryType)}
            className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main font-semibold"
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
            className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
            className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="p-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-theme-main cursor-pointer transition-colors"
                title="Previous Week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekStartDate(getMondayIso())}
                className="px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-mono tabular-nums text-theme-main cursor-pointer whitespace-nowrap transition-colors"
              >
                Week of {formatShortDay(weekStartDate)}
              </button>
              <button
                type="button"
                onClick={() => setWeekStartDate((w) => addDaysIso(w, 7))}
                className="p-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-theme-main cursor-pointer transition-colors"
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
                className="px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
              />
            </div>
          )}
        </div>
      </div>

      {/* Inline Custom Post Form */}
      {showCreateForm && canMutate && (
        <form
          onSubmit={handleCreateCustom}
          className="workspace-os-glass p-5 space-y-4 !border-[var(--accent-color)]/45"
        >
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Platform
              </label>
              <select
                value={newPlatform}
                onChange={(e) => setNewPlatform(e.target.value as BrandRoomPlatformChannel)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-theme-muted mb-1">
                Pillar Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as BrandRoomCategoryId)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] text-xs text-theme-muted hover:text-theme-main cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingNew}
              className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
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
                className={`workspace-os-glass flex flex-col justify-between min-h-[260px] overflow-hidden ${
                  isToday ? "!border-[var(--accent-color)]/70 !bg-[var(--accent-color)]/[0.04]" : ""
                }`}
              >
                <div className="p-3 space-y-2.5">
                  {/* Day Header */}
                  <div className="flex items-baseline justify-between border-b border-[var(--bento-border)] pb-2">
                    <span className="text-xs font-bold text-theme-main">{dayName.slice(0, 3)}</span>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isToday ? "text-[var(--accent-color)] font-bold" : "text-theme-muted"
                      }`}
                    >
                      {formatShortDay(dateIso)}
                    </span>
                  </div>

                  {/* Scheduled Plan Items */}
                  {dayPlans.map((plan) => {
                    const st = PLAN_STATUS_LABELS[plan.status] || PLAN_STATUS_LABELS.planned;
                    return (
                      <div
                        key={plan.id}
                        className="p-2.5 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                          <span className="text-[var(--accent-color)] font-bold uppercase truncate">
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
                              className="px-1.5 py-0.5 rounded-lg bg-theme-input border border-[var(--bento-border)] text-[10px] font-mono text-theme-main max-w-[115px]"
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
                              className="p-1 text-theme-muted hover:text-rose-500 cursor-pointer"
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
                      className="w-full p-2 rounded-xl border border-sky-500/30 bg-sky-500/10 text-left space-y-0.5 hover:border-sky-400 cursor-pointer transition-colors"
                    >
                      <div className="text-[10px] font-mono text-sky-500 uppercase">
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
                  <div className="px-3 py-2 border-t border-[var(--bento-border)] flex items-center justify-between gap-1 bg-theme-card/20">
                    <button
                      type="button"
                      onClick={() => setActiveRec(dayRec)}
                      className="text-[11px] font-semibold text-theme-muted hover:text-theme-main cursor-pointer transition-colors"
                    >
                      Inspect Idea
                    </button>
                    {canMutate && (
                      <button
                        type="button"
                        disabled={adoptingId === dayRec.id}
                        onClick={() => void handleAdoptRecommendation(dayRec)}
                        className="text-[11px] font-bold text-[var(--accent-color)] hover:underline cursor-pointer disabled:opacity-50"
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
        <div className="workspace-os-glass overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--bento-border)] bg-theme-card/25">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div
                key={d}
                className="px-2.5 py-2 text-[11px] font-mono uppercase tracking-wider text-theme-muted border-r last:border-r-0 border-[var(--bento-border)]"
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
                    className="min-h-[104px] border-r border-b border-[var(--bento-border)] bg-theme-card/10"
                  />
                );
              }
              const cPlans = filteredPlans.filter((p) => p.scheduledDate === cell.dateIso);
              const cAssets = assets.filter((a) => a.scheduledDate === cell.dateIso);
              const isToday = cell.dateIso === todayIso;
              return (
                <div
                  key={cell.dateIso}
                  className={`min-h-[104px] p-2 border-r border-b border-[var(--bento-border)] space-y-1.5 ${
                    isToday ? "bg-[var(--accent-color)]/[0.06]" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isToday ? "text-[var(--accent-color)] font-bold" : "text-theme-muted"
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
                        className="text-[11px] text-theme-muted hover:text-[var(--accent-color)] cursor-pointer"
                      >
                        +
                      </button>
                    )}
                  </div>
                  {cPlans.slice(0, 2).map((p) => (
                    <div
                      key={p.id}
                      className="px-1.5 py-1 rounded-md border border-[var(--bento-border)] bg-theme-card/30 text-[10px] truncate text-theme-main"
                      title={`${p.platform}: ${p.title} (${p.status})`}
                    >
                      <span className="text-[var(--accent-color)] font-bold">{p.platform}</span> · {p.title}
                    </div>
                  ))}
                  {cAssets.slice(0, 1).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onOpenAssetInStudio(a)}
                      className="w-full text-left px-1.5 py-1 rounded-md border border-sky-500/30 bg-sky-500/10 text-[10px] truncate text-sky-500 cursor-pointer"
                    >
                      {a.title}
                    </button>
                  ))}
                  {cPlans.length + cAssets.length > 3 && (
                    <div className="text-[10px] font-mono text-theme-muted tabular-nums">
                      +{cPlans.length + cAssets.length - 3} more
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TRANSPARENT OS DAILY DIRECTION ENGINE ("WHAT SHOULD I POST MON / TUE / WED?") */}
      <div className="workspace-os-stage p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-color)] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Daily Direction Engine · {selectedIndustryMeta?.label}</span>
            </div>
            <h5 className="text-base sm:text-lg font-bold text-theme-main">
              What Should You Publish Monday Through Sunday?
            </h5>
            <p className="text-xs text-theme-muted">
              {selectedIndustryMeta?.audienceSummary} — Tone: {selectedIndustryMeta?.editorialTone}
            </p>
          </div>
          {loadingRecs && (
            <span className="text-xs font-mono text-theme-muted">Refreshing cadence…</span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Day Selector List (Mon-Sun) */}
          <div className="lg:col-span-5 divide-y divide-[var(--bento-border)] rounded-2xl border border-[var(--bento-border)] overflow-hidden bg-theme-card/20">
            {recommendations.map((rec) => {
              const selected = activeRec?.id === rec.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setActiveRec(rec)}
                  className={`w-full px-3.5 py-3 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selected ? "bg-[var(--accent-color)]/12" : "workspace-os-row"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className={selected ? "text-[var(--accent-color)] font-bold uppercase" : "text-theme-muted uppercase"}>
                        {rec.dayOfWeek}
                      </span>
                      <span className="text-theme-subtle">·</span>
                      <span className="text-theme-muted">{rec.platform}</span>
                      <span className="text-theme-subtle">·</span>
                      <span className="text-theme-subtle tabular-nums">{rec.dateIso}</span>
                    </div>
                    <div className="text-xs font-bold text-theme-main truncate">{rec.title}</div>
                  </div>
                  <ChevronRight className={`w-4 h-4 shrink-0 ${selected ? "text-[var(--accent-color)]" : "text-theme-subtle"}`} />
                </button>
              );
            })}
          </div>

          {/* Active Daily Recommendation Brief & One-Click Workflows */}
          <div className="lg:col-span-7 workspace-os-glass p-5 space-y-4">
            {activeRec ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-[var(--accent-color)] font-bold uppercase">
                    {activeRec.dayOfWeek} · {activeRec.pillarLabel}
                  </span>
                  <span className="text-theme-muted tabular-nums">{activeRec.recommendedTiming}</span>
                </div>

                <div className="space-y-2">
                  <h6 className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug text-theme-main">
                    {activeRec.hookHeadline}
                  </h6>
                  <p className="text-xs sm:text-sm text-theme-muted leading-relaxed">
                    {activeRec.subheadline}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--bento-border)] text-xs">
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                      Strategic Angle
                    </div>
                    <p className="text-theme-main leading-relaxed">{activeRec.creativeAngle}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                      Visual &amp; Motion Direction
                    </div>
                    <p className="text-theme-main leading-relaxed">{activeRec.visualDirection}</p>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                    Caption Starter ({activeRec.platform})
                  </div>
                  <p className="text-xs text-theme-main leading-relaxed">{activeRec.captionStarter}</p>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-2">
                  {canMutate && (
                    <button
                      type="button"
                      disabled={adoptingId === activeRec.id}
                      onClick={() => void handleAdoptRecommendation(activeRec)}
                      className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-opacity"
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
                    className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                    <span>Develop Static Visual</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAnimateRecommendationInMotion(activeRec)}
                    className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-emerald-500/60 text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Film className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Animate in Motion Studio</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-theme-muted py-8 text-center">
                Select any day on the left to inspect its curated briefing.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* MANUAL DISTRIBUTION LOG COLLAPSIBLE SECTION */}
      <div className="workspace-os-glass overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDistributionLog((v) => !v)}
          className="workspace-os-row w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-theme-main">
            <Globe className="w-4 h-4 text-[var(--accent-color)]" />
            <span>Manual Publication &amp; URL Archive Log</span>
          </div>
          <span className="text-[11px] font-mono text-theme-muted">
            {showDistributionLog ? "Hide Log" : "Open Logger & History"}
          </span>
        </button>

        {showDistributionLog && (
          <div className="p-5 border-t border-[var(--bento-border)] grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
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
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
              <input
                type="text"
                value={pubNotes}
                disabled={!canMutate}
                onChange={(e) => setPubNotes(e.target.value)}
                placeholder="Campaign context or UTM note..."
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
              {canMutate && assets.length > 0 && (
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold cursor-pointer transition-opacity"
                >
                  Log Distribution Record
                </button>
              )}
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-theme-muted">
                Published &amp; Exported Asset Records
              </div>
              <div className="divide-y divide-[var(--bento-border)] max-h-[260px] overflow-y-auto rounded-xl border border-[var(--bento-border)] bg-theme-card/20">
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
                              <strong className="text-[var(--accent-color)] font-mono">{entry.platform}</strong> ·{" "}
                              {entry.status === "published_manual" ? "Published" : "Queued"}
                              {entry.notes ? ` — ${entry.notes}` : ""}
                            </span>
                            {entry.publishedUrl && (
                              <a
                                href={entry.publishedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[var(--accent-color)] hover:underline flex items-center gap-1"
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
