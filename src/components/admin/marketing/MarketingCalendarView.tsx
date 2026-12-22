import React, { useMemo, useState } from "react";
import {
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Plus,
} from "lucide-react";
import type {
  MarketingCampaignRecord,
  MarketingContentItemRecord,
  MarketingContentStatus,
  MarketingEditorialFranchise,
} from "../../../types";
import { AuthMarketingImg } from "./AuthMarketingImg";
import {
  FRANCHISE_SHORT,
  STATUS_DOT_CLASS,
  STATUS_LABEL,
  addDays,
  formatShortDate,
  getMondayOfWeek,
  toDateKey,
} from "./marketingHelpers";

interface MarketingCalendarViewProps {
  items: MarketingContentItemRecord[];
  campaigns: MarketingCampaignRecord[];
  canMutate: boolean;
  onOpenWorkshop: (itemId: string) => void;
  onReschedule: (itemId: string, newDate: string) => Promise<void>;
  onDuplicate: (itemId: string) => Promise<void>;
  onStatusChange: (itemId: string, status: MarketingContentStatus, plannedDate?: string) => Promise<void>;
  onCreateNew: (plannedDate?: string) => void;
}

const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const MarketingCalendarView: React.FC<MarketingCalendarViewProps> = ({
  items,
  campaigns,
  canMutate,
  onOpenWorkshop,
  onReschedule,
  onDuplicate,
  onStatusChange,
  onCreateNew,
}) => {
  const [viewMode, setViewMode] = useState<"week" | "month">("week");
  const [franchiseFilter, setFranchiseFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [campaignFilter, setCampaignFilter] = useState<string>("all");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetDate, setDropTargetDate] = useState<string | null>(null);

  // Anchor defaults to the earliest scheduled item so the starter 4-week programme is immediately visible
  const initialAnchor = useMemo(() => {
    const dates = items
      .filter((i) => i.status !== "archived" && i.plannedDate)
      .map((i) => i.plannedDate as string)
      .sort();
    if (dates.length > 0) {
      const [y, m, d] = dates[0].split("-").map(Number);
      const parsed = new Date(y, m - 1, d);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  }, [items]);

  const [anchorDate, setAnchorDate] = useState<Date>(initialAnchor);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter === "all" && item.status === "archived") return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (franchiseFilter !== "all" && item.franchise !== franchiseFilter) return false;
      if (campaignFilter !== "all" && item.campaignId !== campaignFilter) return false;
      return true;
    });
  }, [items, statusFilter, franchiseFilter, campaignFilter]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, MarketingContentItemRecord[]>();
    for (const item of filteredItems) {
      if (!item.plannedDate) continue;
      const list = map.get(item.plannedDate) || [];
      list.push(item);
      map.set(item.plannedDate, list);
    }
    return map;
  }, [filteredItems]);

  const unscheduled = useMemo(
    () => filteredItems.filter((i) => !i.plannedDate),
    [filteredItems]
  );

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, idx) => addDays(mon, idx));
  }, [anchorDate]);

  const monthDays = useMemo(() => {
    const firstOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const start = getMondayOfWeek(firstOfMonth);
    return Array.from({ length: 35 }, (_, idx) => addDays(start, idx));
  }, [anchorDate]);

  const periodLabel =
    viewMode === "week"
      ? `${weekDays[0].toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${weekDays[6].toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
      : anchorDate.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  const handleShift = (dir: -1 | 1) => {
    if (viewMode === "week") {
      setAnchorDate(addDays(anchorDate, dir * 7));
    } else {
      setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + dir, 1));
    }
  };

  const handleDropOnDate = async (dateKey: string) => {
    setDropTargetDate(null);
    if (!canMutate || !draggedId) return;
    const id = draggedId;
    setDraggedId(null);
    await onReschedule(id, dateKey);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-theme-card border border-theme-main rounded-xl p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-theme-main overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "week"
                  ? "bg-theme-main text-theme-card"
                  : "bg-transparent text-theme-muted hover:text-theme-main"
              }`}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "month"
                  ? "bg-theme-main text-theme-card"
                  : "bg-transparent text-theme-muted hover:text-theme-main"
              }`}
            >
              Month
            </button>
          </div>

          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => handleShift(-1)}
              className="p-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main cursor-pointer"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-bold text-theme-main min-w-[148px] text-center tabular-nums">
              {periodLabel}
            </span>
            <button
              type="button"
              onClick={() => handleShift(1)}
              className="p-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main cursor-pointer"
              aria-label="Next period"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            <option value="all">Active Statuses</option>
            {(Object.keys(STATUS_LABEL) as MarketingContentStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>

          <select
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            aria-label="Filter by campaign"
            className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main max-w-[180px]"
          >
            <option value="all">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Week View */}
      {viewMode === "week" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 xl:grid-cols-7 gap-3">
          {weekDays.map((day, idx) => {
            const key = toDateKey(day);
            const dayItems = itemsByDate.get(key) || [];
            const isTarget = dropTargetDate === key;
            return (
              <div
                key={key}
                onDragOver={(e) => {
                  if (!canMutate) return;
                  e.preventDefault();
                  if (dropTargetDate !== key) setDropTargetDate(key);
                }}
                onDragLeave={() => {
                  if (dropTargetDate === key) setDropTargetDate(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnDate(key);
                }}
                className={`rounded-xl border min-h-[240px] flex flex-col bg-theme-card transition-colors ${
                  isTarget ? "border-[#FF1E1E] ring-1 ring-[#FF1E1E]/40" : "border-theme-main"
                }`}
              >
                <div className="px-3 py-2 border-b border-theme-main flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                      {WEEKDAY_NAMES[idx]}
                    </p>
                    <p className="text-sm font-bold text-theme-main tabular-nums leading-tight">
                      {day.getDate()} {day.toLocaleDateString("en-GB", { month: "short" })}
                    </p>
                  </div>
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => onCreateNew(key)}
                      className="p-1 rounded hover:bg-theme-elevated text-theme-muted hover:text-theme-main cursor-pointer"
                      aria-label={`Add draft on ${key}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="p-2 space-y-2 flex-1">
                  {dayItems.length === 0 ? (
                    <p className="text-[10px] text-theme-muted/70 text-center py-8">
                      {canMutate ? "Drop post here" : "Open slot"}
                    </p>
                  ) : (
                    dayItems.map((item) => (
                      <div
                        key={item.id}
                        draggable={canMutate}
                        onDragStart={() => setDraggedId(item.id)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDropTargetDate(null);
                        }}
                        className="rounded-lg border border-theme-main bg-theme-elevated/60 overflow-hidden space-y-2 pb-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenWorkshop(item.id)}
                          className="block w-full aspect-square bg-[#080808] overflow-hidden cursor-pointer"
                        >
                          <AuthMarketingImg
                            itemId={item.id}
                            format="fb_feed_1x1"
                            cacheKey={`${item.updatedAt}_${item.headline}_${item.cta}_hv3`}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <div className="px-2 space-y-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-theme-muted">
                            <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT_CLASS[item.status]}`} />
                            <span className="truncate">{STATUS_LABEL[item.status]}</span>
                          </div>
                          <p className="text-[11px] font-bold text-theme-main leading-snug line-clamp-2">
                            {item.title}
                          </p>
                          <p className="text-[10px] text-theme-muted tabular-nums">
                            {item.suggestedPublishTime || "09:00 WAT"}
                          </p>
                          {canMutate && (
                            <input
                              type="date"
                              value={item.plannedDate || ""}
                              aria-label={`Reschedule ${item.title}`}
                              onChange={(e) => {
                                if (e.target.value) onReschedule(item.id, e.target.value);
                              }}
                              className="w-full text-[10px] bg-theme-card border border-theme-main rounded px-1.5 py-0.5 text-theme-main mt-1"
                            />
                          )}
                          <div className="flex items-center justify-between pt-1 border-t border-theme-main/50">
                            <button
                              type="button"
                              onClick={() => onOpenWorkshop(item.id)}
                              className="text-[10px] font-semibold text-theme-main hover:text-[#FF1E1E] flex items-center gap-0.5 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </button>
                            {canMutate && (
                              <div className="flex items-center gap-1">
                                {item.status !== "approved" && item.status !== "scheduled" && (
                                  <button
                                    type="button"
                                    title="Approve"
                                    onClick={() => onStatusChange(item.id, "approved")}
                                    className="p-0.5 text-theme-muted hover:text-emerald-500 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Duplicate"
                                  onClick={() => onDuplicate(item.id)}
                                  className="p-0.5 text-theme-muted hover:text-theme-main cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  title="Archive"
                                  onClick={() => onStatusChange(item.id, "archived")}
                                  className="p-0.5 text-theme-muted hover:text-[#FF1E1E] cursor-pointer"
                                >
                                  <Archive className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Month View */}
      {viewMode === "month" && (
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[700px] border border-theme-main rounded-xl overflow-hidden bg-theme-card">
            <div className="grid grid-cols-7 border-b border-theme-main bg-theme-elevated/60">
              {WEEKDAY_NAMES.map((name) => (
                <div
                  key={name}
                  className="px-2 py-2 text-[10px] font-mono uppercase tracking-wider text-theme-muted"
                >
                  {name}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-theme-main/70">
              {monthDays.map((day) => {
                const key = toDateKey(day);
                const inMonth = day.getMonth() === anchorDate.getMonth();
                const dayItems = itemsByDate.get(key) || [];
                const isTarget = dropTargetDate === key;
                return (
                  <div
                    key={key}
                    onDragOver={(e) => {
                      if (!canMutate) return;
                      e.preventDefault();
                      if (dropTargetDate !== key) setDropTargetDate(key);
                    }}
                    onDragLeave={() => {
                      if (dropTargetDate === key) setDropTargetDate(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnDate(key);
                    }}
                    className={`min-h-[112px] p-2 space-y-1.5 transition-colors ${
                      inMonth ? "" : "opacity-45 bg-theme-elevated/30"
                    } ${isTarget ? "ring-2 ring-inset ring-[#FF1E1E]" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono font-bold tabular-nums text-theme-main">
                        {day.getDate()}
                      </span>
                      {canMutate && inMonth && (
                        <button
                          type="button"
                          onClick={() => onCreateNew(key)}
                          className="text-theme-muted hover:text-theme-main cursor-pointer"
                          aria-label={`Add draft on ${key}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {dayItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        draggable={canMutate}
                        onDragStart={() => setDraggedId(item.id)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDropTargetDate(null);
                        }}
                        onClick={() => onOpenWorkshop(item.id)}
                        className="w-full text-left px-1.5 py-1 rounded bg-theme-elevated border border-theme-main/80 hover:border-[#FF1E1E]/60 cursor-pointer space-y-0.5"
                      >
                        <div className="flex items-center gap-1 text-[9px] font-mono uppercase text-theme-muted">
                          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT_CLASS[item.status]}`} />
                          <span className="truncate">{item.dayLabel || FRANCHISE_SHORT[item.franchise]}</span>
                        </div>
                        <p className="text-[10px] font-semibold text-theme-main truncate">
                          {item.title}
                        </p>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Unscheduled Drawer */}
      {unscheduled.length > 0 && (
        <div className="bg-theme-card border border-theme-main rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-theme-main">
              Unscheduled Drafts & Duplicates ({unscheduled.length})
            </h4>
            <p className="text-[11px] text-theme-muted">
              Assign a date or drag onto a calendar slot.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {unscheduled.map((item) => (
              <div
                key={item.id}
                draggable={canMutate}
                onDragStart={() => setDraggedId(item.id)}
                className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-theme-main bg-theme-elevated/40"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-theme-main truncate">{item.title}</p>
                  <p className="text-[10px] text-theme-muted">
                    {FRANCHISE_SHORT[item.franchise]} · {STATUS_LABEL[item.status]} ·{" "}
                    {formatShortDate(item.plannedDate)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canMutate && (
                    <input
                      type="date"
                      aria-label={`Schedule ${item.title}`}
                      onChange={(e) => {
                        if (e.target.value) onReschedule(item.id, e.target.value);
                      }}
                      className="text-[10px] bg-theme-card border border-theme-main rounded px-1.5 py-1 text-theme-main"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenWorkshop(item.id)}
                    className="text-[10px] font-semibold px-2 py-1 rounded border border-theme-main hover:bg-theme-card text-theme-main cursor-pointer"
                  >
                    Open
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
