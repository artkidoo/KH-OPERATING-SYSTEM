import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  Edit3,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { fetchCachedAuthorizedImageUrl } from "../../utils/smartImage";
import type {
  ArtistContentPlanPublicDTO,
  ArtistContentPlanSlot,
  ArtistContentStudioAspectRatio,
  ContentStudioFormat,
  ContentStudioGoal,
  ContentStudioPillarId,
  ContentStudioPillarMeta,
  ContentStudioPlatform,
  ContentStudioPlatformMeta,
  PresenceWorkspaceOverview,
} from "../../types";

interface PlannerContextSummary {
  artistName: string;
  primaryGenre: string;
  hasExplicitGenre: boolean;
  subgenres: string[];
  location: string;
  hasBio: boolean;
  moodKeywords: string[];
  approvedPhotosCount: number;
  catalogTitles: string[];
  savedStudioCount: number;
  missingFields: Array<{ field: string; label: string; suggestion: string }>;
}

interface SlotEditDraft {
  title: string;
  conceptSummary: string;
  pillarId: ContentStudioPillarId;
  objective: ContentStudioGoal;
  contentFormat: ContentStudioFormat;
  formatHint: ArtistContentStudioAspectRatio;
  recommendedDate: string;
  targetPlatforms: ContentStudioPlatform[];
}

const DAY_NAMES = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ASPECT_RATIO_OPTIONS: ArtistContentStudioAspectRatio[] = ["1:1", "4:5", "9:16"];
const CADENCE_OPTIONS: Array<3 | 4 | 5> = [3, 4, 5];

function formatShortDate(iso?: string): string {
  if (!iso) return "";
  const parsed = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

function decisionLabel(slot: ArtistContentPlanSlot): string {
  if (slot.linkedRequestId || slot.status === "requested") return "With Creative Team";
  if (slot.decision === "accepted") return "Accepted";
  if (slot.decision === "rejected" || slot.status === "skipped") return "Skipped";
  if (slot.status === "in_production") return "In Production";
  if (slot.status === "ready") return "Ready";
  if (slot.status === "published") return "Published";
  return "Planned";
}

function decisionColorClass(slot: ArtistContentPlanSlot): string {
  if (slot.linkedRequestId || slot.status === "requested" || slot.status === "in_production") {
    return "text-sky-300";
  }
  if (slot.decision === "accepted" || slot.status === "ready" || slot.status === "published") {
    return "text-emerald-400";
  }
  if (slot.decision === "rejected" || slot.status === "skipped") {
    return "text-zinc-500";
  }
  return "text-zinc-300";
}

export function ArtistContentPlannerPanel({
  onNotify,
  onNavigateSection,
  onActiveSlotCountChange,
  presenceOverview,
  onRefreshPresence,
  onShareIdea,
  onOpenCreativeLab,
  onOpenMyContent,
  onOpenPublishingDesk,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
  onActiveSlotCountChange?: (count: number) => void;
  presenceOverview?: PresenceWorkspaceOverview | null;
  onRefreshPresence?: () => void;
  onShareIdea?: () => void;
  onOpenCreativeLab?: () => void;
  onOpenMyContent?: () => void;
  onOpenPublishingDesk?: (itemId?: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const workspaceId = activeWorkspace?.id;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [preparing30d, setPreparing30d] = useState(false);
  const [horizonMode, setHorizonMode] = useState<"weekly" | "monthly_30d">("weekly");
  const [busySlotId, setBusySlotId] = useState<string | null>(null);

  const [pillars, setPillars] = useState<ContentStudioPillarMeta[]>([]);
  const [platforms, setPlatforms] = useState<ContentStudioPlatformMeta[]>([]);
  const [goals, setGoals] = useState<Array<{ id: ContentStudioGoal; label: string }>>([]);
  const [formatOptions, setFormatOptions] = useState<Array<{ id: ContentStudioFormat; label: string }>>([]);
  const [context, setContext] = useState<PlannerContextSummary | null>(null);
  const [plans, setPlans] = useState<ArtistContentPlanPublicDTO[]>([]);

  const [selectedWeekStart, setSelectedWeekStart] = useState<string>("");
  const [focusGoal, setFocusGoal] = useState<ContentStudioGoal>("stay_visible");
  const [daysPerWeek, setDaysPerWeek] = useState<3 | 4 | 5>(4);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "accepted" | "requested">("all");

  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<SlotEditDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline approval request handling for My Plan
  const [reviewingItemId, setReviewingItemId] = useState<string | null>(null);
  const [reviewAction, setReviewAction] = useState<"revision_requested" | "rejected" | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!workspaceId) return;
    const items = [
      ...(presenceOverview?.approvalRequests || []),
      ...(presenceOverview?.recentlyDeliveredItems || []),
    ];
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        items.map(async (item) => {
          const lead = item.assets?.[0];
          if (!lead || previewUrls[lead.id]) return;
          try {
            const cacheKey = `cs2:${workspaceId}:${lead.id}:thumb`;
            const url = await fetchCachedAuthorizedImageUrl(cacheKey, () =>
              api.contentStudio.producer.fetchPrivateAssetBlob(workspaceId, lead.id, false, "thumb")
            );
            next[lead.id] = url;
          } catch {
            // ignore unavailable preview
          }
        })
      );
      if (!cancelled && Object.keys(next).length > 0) {
        setPreviewUrls((prev) => ({ ...prev, ...next }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, presenceOverview?.approvalRequests, presenceOverview?.recentlyDeliveredItems]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleInlineReview = async (
    itemId: string,
    decision: "approved" | "revision_requested" | "rejected",
    note?: string
  ) => {
    if (!workspaceId) return;
    if ((decision === "revision_requested" || decision === "rejected") && (!note || note.trim().length < 3)) {
      onNotify("Please add a brief note so our Creative Department knows what to update.", "error");
      return;
    }
    setSubmittingReview(true);
    try {
      await api.contentStudio.producer.reviewItem(workspaceId, itemId, {
        decision,
        note: note?.trim() || undefined,
        readyToPublish: decision === "approved",
      });
      setReviewingItemId(null);
      setReviewAction(null);
      setReviewNote("");
      onNotify(
        decision === "approved"
          ? "Approved and moved to My Content & Publishing Desk."
          : decision === "revision_requested"
          ? "Change request sent to our Creative Department."
          : "Item declined and archived.",
        "success"
      );
      onRefreshPresence?.();
    } catch (err: any) {
      onNotify(err?.message || "Could not submit your decision.", "error");
    } finally {
      setSubmittingReview(false);
    }
  };

  const loadPlanner = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const [foundationRes, contextRes, plansRes] = await Promise.all([
        api.contentStudio.planner.getFoundation(workspaceId),
        api.contentStudio.planner.getContext(workspaceId),
        api.contentStudio.planner.listPlans(workspaceId),
      ]);

      setPillars(foundationRes.pillars || []);
      setPlatforms(foundationRes.platforms || []);
      setGoals(foundationRes.goals || []);
      setFormatOptions(contextRes.formatOptions || []);
      setContext(contextRes.context || null);
      const loadedPlans = [...(plansRes.plans || [])].sort((a, b) =>
        (b.weekStartDate || "").localeCompare(a.weekStartDate || "")
      );
      setPlans(loadedPlans);

      const defaultWeek = contextRes.currentWeekStart || "";
      setSelectedWeekStart((prev) => prev || defaultWeek);

      if (loadedPlans.length > 0) {
        const matchingWeek = loadedPlans.find((p) => p.weekStartDate === defaultWeek);
        const chosen = matchingWeek || loadedPlans[0];
        setActivePlanId((prev) => (prev && loadedPlans.some((p) => p.id === prev) ? prev : chosen.id));
        if (chosen.focusGoal) {
          setFocusGoal(chosen.focusGoal);
        }
      } else {
        setActivePlanId(null);
      }
    } catch (err: any) {
      const msg = err?.message || "Could not load your weekly content planner.";
      setError(msg);
      onNotify(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, onNotify]);

  useEffect(() => {
    void loadPlanner();
  }, [loadPlanner]);

  const activePlan = useMemo(() => {
    if (!activePlanId) return null;
    return plans.find((p) => p.id === activePlanId) || null;
  }, [plans, activePlanId]);

  const selectedWeekPlan = useMemo(() => {
    if (!selectedWeekStart) return null;
    return plans.find((p) => p.weekStartDate === selectedWeekStart) || null;
  }, [plans, selectedWeekStart]);

  useEffect(() => {
    if (!onActiveSlotCountChange) return;
    if (!activePlan) {
      onActiveSlotCountChange(0);
      return;
    }
    const count = activePlan.slots.filter((s) => s.decision !== "rejected" && s.status !== "skipped").length;
    onActiveSlotCountChange(count);
  }, [activePlan, onActiveSlotCountChange]);

  const pillarMap = useMemo(() => {
    const map = new Map<string, ContentStudioPillarMeta>();
    for (const p of pillars) map.set(p.id, p);
    return map;
  }, [pillars]);

  const platformLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of platforms) map.set(p.id, p.label);
    return map;
  }, [platforms]);

  const goalLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of goals) map.set(g.id, g.label);
    return map;
  }, [goals]);

  const formatLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of formatOptions) map.set(f.id, f.label);
    return map;
  }, [formatOptions]);

  const replacePlanInState = useCallback((updated: ArtistContentPlanPublicDTO) => {
    setPlans((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      const next = exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...prev];
      return [...next].sort((a, b) => (b.weekStartDate || "").localeCompare(a.weekStartDate || ""));
    });
    setActivePlanId(updated.id);
  }, []);

  const handleGenerateWeek = async (replaceExisting: boolean) => {
    if (!workspaceId) return;
    setGenerating(true);
    try {
      const res = await api.contentStudio.planner.generateWeeklyPlan(workspaceId, {
        weekStartDate: selectedWeekStart || undefined,
        focusGoal,
        daysPerWeek,
        replaceExisting,
      });
      replacePlanInState(res.plan);
      if (res.plan.weekStartDate) setSelectedWeekStart(res.plan.weekStartDate);
      setEditingSlotId(null);
      setEditDraft(null);
      setStatusFilter("all");
      onNotify(
        replaceExisting
          ? "Refreshed unaccepted slots. Accepted and edited ideas were kept."
          : res.reused
          ? "Loaded your existing plan for this week."
          : "Your personalized weekly content plan is ready.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not build your weekly plan.", "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleSlotDecision = async (
    planId: string,
    slot: ArtistContentPlanSlot,
    decision: "pending" | "accepted" | "rejected"
  ) => {
    if (!workspaceId) return;
    setBusySlotId(slot.id);
    try {
      const res = await api.contentStudio.planner.updateSlot(workspaceId, planId, slot.id, { decision });
      replacePlanInState(res.plan);
      onNotify(
        decision === "accepted"
          ? "Idea accepted for this week."
          : decision === "rejected"
          ? "Slot skipped."
          : "Slot restored.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not update slot.", "error");
    } finally {
      setBusySlotId(null);
    }
  };

  const handleSendToStudio = async (planId: string, slot: ArtistContentPlanSlot) => {
    if (!workspaceId || slot.linkedRequestId) return;
    setBusySlotId(slot.id);
    try {
      const res = await api.contentStudio.planner.updateSlot(workspaceId, planId, slot.id, {
        decision: "accepted",
        createRequest: true,
      });
      replacePlanInState(res.plan);
      onRefreshPresence?.();
      onNotify("Shared with our Creative Department for production.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not share this idea with the team.", "error");
    } finally {
      setBusySlotId(null);
    }
  };

  const handlePrepare30DayProgramme = async () => {
    if (!workspaceId) return;
    setPreparing30d(true);
    try {
      await api.contentStudio.v2.prepareRolling30DayProgramme(workspaceId, {
        startMonday: selectedWeekStart || undefined,
        postsPerWeek: daysPerWeek,
        proactivePrepared: false,
      });
      await loadPlanner();
      onRefreshPresence?.();
      setHorizonMode("monthly_30d");
      onNotify("Prepared your 4-week rolling 30-day presence programme.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not build 30-day presence programme.", "error");
    } finally {
      setPreparing30d(false);
    }
  };

  const handleRegenerateSlot = async (planId: string, slotId: string) => {
    if (!workspaceId) return;
    setBusySlotId(slotId);
    try {
      const res = await api.contentStudio.planner.regenerateSlot(workspaceId, planId, slotId);
      replacePlanInState(res.plan);
      if (editingSlotId === slotId) {
        setEditingSlotId(null);
        setEditDraft(null);
      }
      onNotify("Swapped in a fresh idea for this slot.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not generate an alternative idea.", "error");
    } finally {
      setBusySlotId(null);
    }
  };

  const startEditing = (slot: ArtistContentPlanSlot) => {
    setEditingSlotId(slot.id);
    setEditDraft({
      title: slot.title,
      conceptSummary: slot.conceptSummary,
      pillarId: slot.pillarId,
      objective: slot.objective || "stay_visible",
      contentFormat: slot.contentFormat || "text_prompt",
      formatHint: slot.formatHint || "1:1",
      recommendedDate: slot.recommendedDate || "",
      targetPlatforms: slot.targetPlatforms || ["instagram"],
    });
  };

  const toggleEditPlatform = (platformId: ContentStudioPlatform) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.targetPlatforms.includes(platformId);
      const next = exists
        ? prev.targetPlatforms.filter((p) => p !== platformId)
        : [...prev.targetPlatforms, platformId];
      return { ...prev, targetPlatforms: next.length > 0 ? next : [platformId] };
    });
  };

  const handleSaveEdit = async (planId: string, slotId: string) => {
    if (!workspaceId || !editDraft) return;
    if (!editDraft.title.trim() || !editDraft.conceptSummary.trim()) {
      onNotify("Title and concept summary are required.", "error");
      return;
    }
    setSavingEdit(true);
    try {
      const res = await api.contentStudio.planner.updateSlot(workspaceId, planId, slotId, {
        title: editDraft.title.trim(),
        conceptSummary: editDraft.conceptSummary.trim(),
        pillarId: editDraft.pillarId,
        objective: editDraft.objective,
        contentFormat: editDraft.contentFormat,
        formatHint: editDraft.formatHint,
        recommendedDate: editDraft.recommendedDate || undefined,
        targetPlatforms: editDraft.targetPlatforms,
      });
      replacePlanInState(res.plan);
      setEditingSlotId(null);
      setEditDraft(null);
      onNotify("Saved your edits to this post.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not save edits.", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const visibleSlots = useMemo(() => {
    if (!activePlan) return [];
    const slots = [...activePlan.slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
    if (statusFilter === "pending") {
      return slots.filter((s) => !s.linkedRequestId && (s.decision ?? "pending") === "pending");
    }
    if (statusFilter === "accepted") {
      return slots.filter((s) => s.decision === "accepted" && !s.linkedRequestId);
    }
    if (statusFilter === "requested") {
      return slots.filter((s) => Boolean(s.linkedRequestId) || s.status === "requested");
    }
    return slots;
  }, [activePlan, statusFilter]);

  const planSummary = useMemo(() => {
    if (!activePlan) return { accepted: 0, requested: 0, pending: 0, skipped: 0 };
    return activePlan.slots.reduce(
      (acc, slot) => {
        if (slot.linkedRequestId || slot.status === "requested") acc.requested += 1;
        else if (slot.decision === "accepted") acc.accepted += 1;
        else if (slot.decision === "rejected" || slot.status === "skipped") acc.skipped += 1;
        else acc.pending += 1;
        return acc;
      },
      { accepted: 0, requested: 0, pending: 0, skipped: 0 }
    );
  }, [activePlan]);

  if (loading) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-8 space-y-4">
        <div className="h-4 w-44 rounded bg-white/[0.06] animate-pulse" />
        <div className="h-10 w-full rounded bg-white/[0.04] animate-pulse" />
        <div className="space-y-3 pt-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 w-full rounded-lg bg-white/[0.03] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-[#0B0B0E] p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-red-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Unable to load weekly content planner</span>
        </div>
        <p className="text-xs text-zinc-400">{error}</p>
        <button
          type="button"
          onClick={() => void loadPlanner()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 py-1.5 text-xs font-bold text-white hover:bg-white/[0.09] transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Artist Grounding Bar & Plan Controls */}
      <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
              <CalendarDays className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0" />
              <span>Artist Presence Programme</span>
              <span className="text-zinc-600">·</span>
              <span>Weekly &amp; Rolling 30-Day View</span>
            </div>
            <h2 className="text-lg font-black tracking-tight text-white">
              My Presence Plan
            </h2>
            {context && (
              <p className="text-xs text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                <span className="text-zinc-200 font-semibold">{context.artistName}</span>
                <span className="text-zinc-600">·</span>
                <span>{context.hasExplicitGenre ? context.primaryGenre : "Genre not set"}</span>
                <span className="text-zinc-600">·</span>
                <span>
                  {context.approvedPhotosCount} approved photo{context.approvedPhotosCount === 1 ? "" : "s"}
                </span>
                <span className="text-zinc-600">·</span>
                <span>
                  {context.catalogTitles.length} released title{context.catalogTitles.length === 1 ? "" : "s"}
                </span>
                {context.location && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span>{context.location}</span>
                  </>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-white/[0.1] bg-[#141418] p-0.5">
              <button
                type="button"
                onClick={() => setHorizonMode("weekly")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                  horizonMode === "weekly" ? "bg-[#FF1E1E] text-white" : "text-zinc-400 hover:text-white"
                }`}
              >
                Weekly View
              </button>
              <button
                type="button"
                onClick={() => setHorizonMode("monthly_30d")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                  horizonMode === "monthly_30d" ? "bg-[#FF1E1E] text-white" : "text-zinc-400 hover:text-white"
                }`}
              >
                Rolling 30 Days ({presenceOverview?.rolling30DayProgramme?.weekPlans.length || plans.length} wks)
              </button>
            </div>
            <button
              type="button"
              disabled={preparing30d}
              onClick={() => void handlePrepare30DayProgramme()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF1E1E]" />
              <span>{preparing30d ? "Preparing 30 Days…" : "Prepare 30-Day Programme"}</span>
            </button>
          </div>
        </div>

        {/* Managed Service Action Hub: Answers all 5 questions immediately */}
        {(() => {
          const approvalItems = presenceOverview?.approvalRequests || [];
          const inProdItems = presenceOverview?.inProductionItems || [];
          const deliveredItems = presenceOverview?.recentlyDeliveredItems || [];
          const activeRequests = (presenceOverview?.recentRequests || []).filter(
            (r) => !["completed", "archived", "cancelled"].includes(r.status)
          );
          return (
            <div className="space-y-4 pt-2 border-t border-white/[0.06]">
              {/* 1. Needs Your Approval (inline Preview, Approve, Request Changes, Reject) */}
              {approvalItems.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-[#14110B] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-white">
                        Needs Your Approval ({approvalItems.length})
                      </h3>
                      <p className="text-[11px] text-amber-200/80">
                        Our Creative Department has finished these designs and is waiting for your sign-off.
                      </p>
                    </div>
                    {onOpenCreativeLab && (
                      <button
                        type="button"
                        onClick={onOpenCreativeLab}
                        className="text-xs font-bold text-amber-200 hover:text-white underline cursor-pointer"
                      >
                        Open Creative Lab
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {approvalItems.map((item) => {
                      const lead = item.assets?.[0];
                      const imgUrl = lead ? previewUrls[lead.id] : undefined;
                      const isCommenting = reviewingItemId === item.id && reviewAction !== null;
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-3.5 flex flex-col gap-3"
                        >
                          <div className="flex gap-3">
                            <div className="w-20 h-20 rounded-lg bg-[#15151C] border border-white/[0.08] shrink-0 overflow-hidden flex items-center justify-center">
                              {imgUrl ? (
                                <img src={imgUrl} alt={item.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                              ) : (
                                <Sparkles className="w-5 h-5 text-zinc-600" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                                Ready for your decision
                              </div>
                              <h4 className="text-sm font-bold text-white line-clamp-1">{item.title}</h4>
                              {item.captionDraft && (
                                <p className="text-xs text-zinc-400 line-clamp-2">{item.captionDraft}</p>
                              )}
                            </div>
                          </div>

                          {isCommenting ? (
                            <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                              <textarea
                                rows={2}
                                value={reviewNote}
                                onChange={(e) => setReviewNote(e.target.value)}
                                placeholder={
                                  reviewAction === "revision_requested"
                                    ? "Tell our team what you'd like changed…"
                                    : "Briefly share why you're declining this design…"
                                }
                                className="w-full rounded-lg border border-white/[0.12] bg-[#111115] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewingItemId(null);
                                    setReviewAction(null);
                                    setReviewNote("");
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-zinc-400 hover:text-white cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={submittingReview}
                                  onClick={() => void handleInlineReview(item.id, reviewAction!, reviewNote)}
                                  className="rounded-md bg-[#FF1E1E] hover:bg-[#e01919] px-3 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-60"
                                >
                                  {submittingReview ? "Sending…" : reviewAction === "revision_requested" ? "Send Request" : "Confirm Decline"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.06]">
                              <button
                                type="button"
                                disabled={submittingReview}
                                onClick={() => void handleInlineReview(item.id, "approved")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewingItemId(item.id);
                                  setReviewAction("revision_requested");
                                  setReviewNote("");
                                }}
                                className="rounded-lg border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                              >
                                Request changes
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewingItemId(item.id);
                                  setReviewAction("rejected");
                                  setReviewNote("");
                                }}
                                className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400 hover:text-red-300 cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Snapshot Grid: Being Prepared | Recently Ready | Need Something Special */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                {/* In Production / Active Requests */}
                <div className="rounded-xl border border-white/[0.07] bg-[#111115] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-300">
                      Being Prepared for You
                    </h4>
                    <span className="text-[11px] font-mono text-sky-300 tabular-nums">
                      {inProdItems.length + activeRequests.length}
                    </span>
                  </div>
                  {inProdItems.length === 0 && activeRequests.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 leading-relaxed">
                      Nothing is actively in production right now. Share an idea or send a planned post to our team to get started.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {inProdItems.slice(0, 3).map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-zinc-200 truncate">{item.title}</span>
                          <span className="text-sky-300 shrink-0 font-semibold">
                            {item.status === "revision_requested" ? "Updating" : "In Production"}
                          </span>
                        </li>
                      ))}
                      {activeRequests
                        .filter((r) => !inProdItems.some((i) => i.id === r.linkedContentItemId))
                        .slice(0, 3)
                        .map((req) => (
                          <li key={req.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-zinc-200 truncate">
                              {req.title}
                              {req.referenceCode ? (
                                <span className="text-zinc-500 font-mono ml-1.5">{req.referenceCode}</span>
                              ) : null}
                            </span>
                            <span className="text-zinc-300 shrink-0 font-semibold">
                              {req.artistStatusLabel || "Received"}
                            </span>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>

                {/* Ready / Delivered Work */}
                <div className="rounded-xl border border-white/[0.07] bg-[#111115] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-300">
                      Recently Delivered
                    </h4>
                    {onOpenMyContent && (
                      <button
                        type="button"
                        onClick={onOpenMyContent}
                        className="text-[11px] font-bold text-zinc-400 hover:text-white cursor-pointer"
                      >
                        View all
                      </button>
                    )}
                  </div>
                  {deliveredItems.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 leading-relaxed">
                      Approved designs and captions appear here and in My Content, ready for you to publish anytime.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {deliveredItems.slice(0, 3).map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-zinc-200 truncate">{item.title}</span>
                          <button
                            type="button"
                            onClick={() => onOpenPublishingDesk?.(item.id)}
                            className="text-emerald-400 hover:text-emerald-300 font-bold shrink-0 cursor-pointer"
                          >
                            {item.status === "published" ? "Published" : "Publish"}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Request Something Special */}
                <div className="rounded-xl border border-[#FF1E1E]/25 bg-[#160D0D] p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-white">
                      Need Something Special?
                    </h4>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      Share an idea, photo, gig announcement, or quote. Our Creative Department handles the design and sends it back for your approval.
                    </p>
                  </div>
                  {onShareIdea && (
                    <button
                      type="button"
                      onClick={onShareIdea}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Share a creative idea</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Clean, plain-English Identity & Preference note (no developer jargon) */}
              {(presenceOverview?.learnedMemory?.activePreferences?.length ||
                presenceOverview?.readOnlyCatalogContext?.approvedLyricTracks?.length) ? (
                <div className="rounded-lg border border-white/[0.06] bg-[#0F0F14] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                  <span>
                    {presenceOverview?.learnedMemory?.activePreferences?.length
                      ? `Tailored to your style: ${presenceOverview.learnedMemory.activePreferences.slice(0, 2).map((m) => m.title).join(", ")}.`
                      : "Your future creative plans adapt automatically as you approve or give feedback on designs."}
                  </span>
                  {presenceOverview?.readOnlyCatalogContext?.approvedLyricTracks?.length ? (
                    <span className="text-zinc-300">
                      {presenceOverview.readOnlyCatalogContext.approvedLyricTracks.length} released song lyric reference(s) available
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })()}

        {/* Missing Context Callout */}
        {context && context.missingFields.length > 0 && (
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.05] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-amber-200">
                  Add a few details to sharpen future ideas:{" "}
                  {context.missingFields.map((m) => m.label).join(", ")}
                </p>
                <p className="text-amber-200/70">
                  {context.missingFields[0].suggestion} Until then, slots use safe fact-free prompts and flag where your own input is needed.
                </p>
              </div>
            </div>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("artist-dna")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-400/20 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Open Artist DNA</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-1 border-t border-white/[0.07]">
          <label className="lg:col-span-3 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
              Week Starting
            </span>
            <input
              type="date"
              value={selectedWeekStart}
              onChange={(e) => {
                const nextWeek = e.target.value;
                setSelectedWeekStart(nextWeek);
                const match = plans.find((p) => p.weekStartDate === nextWeek);
                if (match) setActivePlanId(match.id);
              }}
              className="w-full rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E] tabular-nums"
            />
          </label>

          <label className="lg:col-span-4 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
              This Week&apos;s Goal
            </span>
            <select
              value={focusGoal}
              onChange={(e) => setFocusGoal(e.target.value as ContentStudioGoal)}
              className="w-full rounded-lg border border-white/[0.12] bg-[#141418] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
            >
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>

          <div className="lg:col-span-2 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400 block">
              Posts / Week
            </span>
            <div className="grid grid-cols-3 gap-1">
              {CADENCE_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setDaysPerWeek(n)}
                  className={`rounded-lg py-2 text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                    daysPerWeek === n
                      ? "bg-white text-[#0B0B0E]"
                      : "bg-white/[0.04] text-zinc-400 border border-white/[0.1] hover:text-white"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 flex items-end gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateWeek(Boolean(selectedWeekPlan))}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#e01919] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className={`w-3.5 h-3.5 ${generating ? "animate-pulse" : ""}`} />
              <span>
                {generating
                  ? "Building…"
                  : selectedWeekPlan
                  ? "Refresh Unaccepted"
                  : "Build My Week"}
              </span>
            </button>
          </div>
        </div>

        {/* Saved Weeks Switcher */}
        {plans.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 no-scrollbar">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mr-1 shrink-0">
              Saved Weeks
            </span>
            {plans.map((p) => {
              const selected = p.id === activePlanId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePlanId(p.id);
                    setSelectedWeekStart(p.weekStartDate);
                    if (p.focusGoal) setFocusGoal(p.focusGoal);
                    setEditingSlotId(null);
                    setEditDraft(null);
                  }}
                  className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                    selected
                      ? "bg-white/[0.14] text-white"
                      : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  {formatShortDate(p.weekStartDate)} – {formatShortDate(p.weekEndDate)}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Rolling 30-Day Monthly Programme Matrix */}
      {horizonMode === "monthly_30d" && (
        <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-white">Rolling 30-Day Monthly Programme</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                4 coordinated weekly chapters balanced across identity, story, music, and motion.
              </p>
            </div>
            {presenceOverview?.rolling30DayProgramme && (
              <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                {presenceOverview.rolling30DayProgramme.startDate} to {presenceOverview.rolling30DayProgramme.endDate} ·{" "}
                {presenceOverview.rolling30DayProgramme.totalSlots} total slots
              </div>
            )}
          </div>
          {presenceOverview?.rolling30DayProgramme?.categoryMix && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {presenceOverview.rolling30DayProgramme.categoryMix.map((c) => (
                <div key={c.category} className="rounded-lg border border-white/[0.07] bg-[#111115] p-2.5">
                  <div className="text-[10px] text-zinc-400 truncate">{c.label}</div>
                  <div className="text-base font-black text-white tabular-nums mt-0.5">{c.count}</div>
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {(presenceOverview?.rolling30DayProgramme?.weekPlans || plans.slice(0, 4)).map((wk, wIdx) => (
              <div key={wk.id} className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E]">
                      Week {wIdx + 1} · {formatShortDate(wk.weekStartDate)} – {formatShortDate(wk.weekEndDate)}
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">{wk.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePlanId(wk.id);
                      setSelectedWeekStart(wk.weekStartDate);
                      setHorizonMode("weekly");
                    }}
                    className="rounded-md border border-white/[0.14] px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:text-white cursor-pointer"
                  >
                    Open Week
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(wk.slots || []).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono text-zinc-500 mr-1.5">{DAY_NAMES[s.dayOfWeek] || "Day"}</span>
                        <span className="text-zinc-200 font-semibold">{s.title}</span>
                      </div>
                      <span className={`font-bold shrink-0 ${decisionColorClass(s)}`}>
                        {decisionLabel(s)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Plan Schedule */}
      {!activePlan ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-10 text-center space-y-3">
          <CalendarDays className="w-8 h-8 text-zinc-600 mx-auto" />
          <h3 className="text-sm font-black text-white">No weekly plan created yet</h3>
          <p className="text-xs text-zinc-400">
            Pick a focus goal above to build your weekly plan.
          </p>
        </div>
      ) : (
        <section className="rounded-xl border border-white/[0.08] bg-[#0B0B0E] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-sm font-black text-white">{activePlan.title}</h3>
              <p className="text-xs text-zinc-400">{activePlan.focusSummary}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums shrink-0">
              {(
                [
                  { id: "all" as const, label: `All (${activePlan.slots.length})` },
                  { id: "pending" as const, label: `Review (${planSummary.pending})` },
                  { id: "accepted" as const, label: `Accepted (${planSummary.accepted})` },
                  { id: "requested" as const, label: `In Studio (${planSummary.requested})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab.id
                      ? "text-white underline underline-offset-4 decoration-[#FF1E1E]"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleSlots.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No posts match this filter.{" "}
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className="text-white underline cursor-pointer"
              >
                Show all slots
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {visibleSlots.map((slot) => {
                const isBusy = busySlotId === slot.id;
                const isEditing = editingSlotId === slot.id && editDraft !== null;
                const pillarMeta = pillarMap.get(slot.pillarId);
                const isSkipped = slot.decision === "rejected" || slot.status === "skipped";
                const isSent = Boolean(slot.linkedRequestId) || slot.status === "requested";
                const formatText = slot.contentFormat
                  ? formatLabelMap.get(slot.contentFormat) || slot.contentFormat.replace(/_/g, " ")
                  : "Post";
                const platformText = (slot.targetPlatforms || [])
                  .map((p) => platformLabelMap.get(p) || p)
                  .join(" / ");

                return (
                  <article
                    key={slot.id}
                    className={`p-5 transition-colors ${isSkipped ? "opacity-60" : ""}`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                      {/* Day Column */}
                      <div className="lg:w-28 shrink-0 flex lg:flex-col items-baseline lg:items-start justify-between gap-1 tabular-nums">
                        <div>
                          <div className="text-xs font-black uppercase tracking-wider text-white">
                            {DAY_NAMES[slot.dayOfWeek] || `Day ${slot.dayOfWeek}`}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {formatShortDate(slot.recommendedDate)}
                          </div>
                        </div>
                        <span className={`text-[11px] font-bold ${decisionColorClass(slot)}`}>
                          {decisionLabel(slot)}
                        </span>
                      </div>

                      {/* Content Column */}
                      <div className="flex-1 min-w-0 space-y-2.5">
                        {isEditing && editDraft ? (
                          <div className="space-y-3 rounded-lg border border-white/[0.12] bg-white/[0.02] p-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <label className="space-y-1 sm:col-span-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  Post Headline
                                </span>
                                <input
                                  type="text"
                                  value={editDraft.title}
                                  onChange={(e) =>
                                    setEditDraft((prev) =>
                                      prev ? { ...prev, title: e.target.value } : prev
                                    )
                                  }
                                  className="w-full rounded-lg border border-white/[0.14] bg-[#0E0E13] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                                />
                              </label>
                              <label className="space-y-1 sm:col-span-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  Concept Summary
                                </span>
                                <textarea
                                  rows={3}
                                  value={editDraft.conceptSummary}
                                  onChange={(e) =>
                                    setEditDraft((prev) =>
                                      prev ? { ...prev, conceptSummary: e.target.value } : prev
                                    )
                                  }
                                  className="w-full rounded-lg border border-white/[0.14] bg-[#0E0E13] px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#FF1E1E]"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  Pillar
                                </span>
                                <select
                                  value={editDraft.pillarId}
                                  onChange={(e) =>
                                    setEditDraft((prev) =>
                                      prev
                                        ? { ...prev, pillarId: e.target.value as ContentStudioPillarId }
                                        : prev
                                    )
                                  }
                                  className="w-full rounded-lg border border-white/[0.14] bg-[#0E0E13] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                                >
                                  {pillars.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  Goal
                                </span>
                                <select
                                  value={editDraft.objective}
                                  onChange={(e) =>
                                    setEditDraft((prev) =>
                                      prev
                                        ? { ...prev, objective: e.target.value as ContentStudioGoal }
                                        : prev
                                    )
                                  }
                                  className="w-full rounded-lg border border-white/[0.14] bg-[#0E0E13] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                                >
                                  {goals.map((g) => (
                                    <option key={g.id} value={g.id}>
                                      {g.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  Content Format
                                </span>
                                <select
                                  value={editDraft.contentFormat}
                                  onChange={(e) =>
                                    setEditDraft((prev) =>
                                      prev
                                        ? { ...prev, contentFormat: e.target.value as ContentStudioFormat }
                                        : prev
                                    )
                                  }
                                  className="w-full rounded-lg border border-white/[0.14] bg-[#0E0E13] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                                >
                                  {formatOptions.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <div className="grid grid-cols-2 gap-2">
                                <label className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                    Ratio
                                  </span>
                                  <select
                                    value={editDraft.formatHint}
                                    onChange={(e) =>
                                      setEditDraft((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              formatHint: e.target.value as ArtistContentStudioAspectRatio,
                                            }
                                          : prev
                                      )
                                    }
                                    className="w-full rounded-lg border border-white/[0.14] bg-[#0E0E13] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E]"
                                  >
                                    {ASPECT_RATIO_OPTIONS.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="space-y-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                    Date
                                  </span>
                                  <input
                                    type="date"
                                    value={editDraft.recommendedDate}
                                    onChange={(e) =>
                                      setEditDraft((prev) =>
                                        prev ? { ...prev, recommendedDate: e.target.value } : prev
                                      )
                                    }
                                    className="w-full rounded-lg border border-white/[0.14] bg-[#0E0E13] px-2 py-2 text-xs text-white focus:outline-none focus:border-[#FF1E1E] tabular-nums"
                                  />
                                </label>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                                Target Platforms
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {platforms.map((p) => {
                                  const checked = editDraft.targetPlatforms.includes(p.id);
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => toggleEditPlatform(p.id)}
                                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                        checked
                                          ? "bg-white text-[#0B0B0E]"
                                          : "bg-white/[0.04] text-zinc-400 border border-white/[0.1] hover:text-white"
                                      }`}
                                    >
                                      {p.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSlotId(null);
                                  setEditDraft(null);
                                }}
                                className="rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => void handleSaveEdit(activePlan.id, slot.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#e01919] cursor-pointer disabled:opacity-60"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{savingEdit ? "Saving…" : "Save Changes"}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                              <span className="text-[#FF1E1E]">
                                {pillarMeta?.shortLabel || pillarMeta?.label || slot.pillarId}
                              </span>
                              <span className="text-zinc-600">·</span>
                              <span>
                                {slot.motionArtifactKind === "concept_storyboard"
                                  ? "Motion Concept Storyboard"
                                  : formatText}
                              </span>
                              <span className="text-zinc-600">·</span>
                              <span className="tabular-nums">{slot.formatHint}</span>
                              {slot.groundedLyricTrackTitle && (
                                <>
                                  <span className="text-zinc-600">·</span>
                                  <span className="text-emerald-400">Released Lyric: {slot.groundedLyricTrackTitle}</span>
                                </>
                              )}
                              {platformText && (
                                <>
                                  <span className="text-zinc-600">·</span>
                                  <span>{platformText}</span>
                                </>
                              )}
                              {slot.objective && (
                                <>
                                  <span className="text-zinc-600">·</span>
                                  <span className="text-zinc-500">
                                    {goalLabelMap.get(slot.objective) || slot.objective}
                                  </span>
                                </>
                              )}
                            </div>

                            <h4 className="text-sm font-bold text-white leading-snug">
                              {slot.title}
                            </h4>
                            <p className="text-xs text-zinc-300 leading-relaxed max-w-3xl">
                              {slot.conceptSummary}
                            </p>

                            {slot.whyRecommended && (
                              <div className="text-[11px] text-zinc-400 leading-relaxed pt-0.5">
                                <span className="font-semibold text-zinc-300">Why this fits you: </span>
                                {slot.whyRecommended}
                                {slot.groundingSignals && slot.groundingSignals.length > 0 && (
                                  <span className="text-zinc-500">
                                    {" "}
                                    ({slot.groundingSignals.join(" · ")})
                                  </span>
                                )}
                              </div>
                            )}

                            {slot.missingContextPrompt && (
                              <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.04] px-3 py-2 flex items-start gap-2 text-[11px] text-amber-200/85">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                                <span>{slot.missingContextPrompt}</span>
                              </div>
                            )}

                            {slot.artistEditedAt && (
                              <p className="text-[10px] text-zinc-500">
                                Edited by you — protected when refreshing unaccepted ideas.
                              </p>
                            )}

                            {/* Slot Actions */}
                            <div className="flex flex-wrap items-center gap-2 pt-2">
                              {!isSkipped && slot.decision !== "accepted" && !isSent && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleSlotDecision(activePlan.id, slot, "accepted")}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#0B0B0E] px-3 py-1.5 text-[11px] font-bold hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Accept</span>
                                </button>
                              )}

                              {!isSent ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleSendToStudio(activePlan.id, slot)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/[0.09] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>Have team create this</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300 px-1 py-1.5 whitespace-nowrap">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Shared with Creative Dept</span>
                                </span>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => startEditing(slot)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-transparent px-3 py-1.5 text-[11px] font-semibold text-zinc-300 hover:text-white hover:border-white/[0.2] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>

                              {!isSent && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleRegenerateSlot(activePlan.id, slot.id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-transparent px-3 py-1.5 text-[11px] font-semibold text-zinc-300 hover:text-white hover:border-white/[0.2] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                >
                                  <RefreshCw className={`w-3 h-3 ${isBusy ? "animate-spin" : ""}`} />
                                  <span>Alternative Idea</span>
                                </button>
                              )}

                              {!isSent && (
                                isSkipped ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleSlotDecision(activePlan.id, slot, "pending")}
                                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Restore</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleSlotDecision(activePlan.id, slot, "rejected")}
                                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                  >
                                    <X className="w-3 h-3" />
                                    <span>Skip</span>
                                  </button>
                                )
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default ArtistContentPlannerPanel;
