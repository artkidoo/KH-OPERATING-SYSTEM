import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Edit3,
  Link2,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  ArtistGrowthIntelligence,
  CareerMapGoalView,
  CareerMapMilestoneItem,
  Release,
  WorkspaceGoalCategory,
  WorkspaceGoalStatus,
} from "../../types";
import { BrandLogoPreloader } from "../skeletons/ModuleSkeletons";

interface ArtistCareerMapPanelProps {
  workspaceId: string;
  intelligence: ArtistGrowthIntelligence | null;
  releases: Release[];
  loading: boolean;
  onRefresh: () => Promise<void> | void;
  onNavigateTarget: (targetSection: string, targetSubTab?: string) => void;
  onNotify?: (message: string, type?: "success" | "info" | "error") => void;
}

const GOAL_CATEGORIES: Array<{ value: WorkspaceGoalCategory; label: string }> = [
  { value: "release", label: "Release Launch" },
  { value: "audience", label: "Audience & Fan Ownership" },
  { value: "creative", label: "Creative & Visual Craft" },
  { value: "content", label: "Content Consistency" },
  { value: "identity", label: "Artist Identity & EPK" },
  { value: "opportunities", label: "Opportunities & Shows" },
  { value: "live", label: "Live Performance" },
  { value: "custom", label: "Custom Career Objective" },
];

const GOAL_STATUS_LABELS: Record<WorkspaceGoalStatus, string> = {
  on_track: "On Track",
  at_risk: "At Risk",
  behind: "Behind",
  achieved: "Achieved",
};

export const ArtistCareerMapPanel: React.FC<ArtistCareerMapPanelProps> = ({
  workspaceId,
  intelligence,
  releases,
  loading,
  onRefresh,
  onNavigateTarget,
  onNotify,
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create form state
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<WorkspaceGoalCategory>("release");
  const [newOutcome, setNewOutcome] = useState("");
  const [newTimeframe, setNewTimeframe] = useState("");
  const [newDeadline, setNewDeadline] = useState("");
  const [newReleaseId, setNewReleaseId] = useState("");

  // Edit goal state
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editOutcome, setEditOutcome] = useState("");
  const [editTimeframe, setEditTimeframe] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editReleaseId, setEditReleaseId] = useState("");
  const [editStatus, setEditStatus] = useState<WorkspaceGoalStatus>("on_track");

  // Per-goal quick milestone draft
  const [milestoneDrafts, setMilestoneDrafts] = useState<
    Record<string, { title: string; targetDate: string }>
  >({});

  // Standalone milestone draft
  const [standaloneTitle, setStandaloneTitle] = useState("");
  const [standaloneDate, setStandaloneDate] = useState("");

  const activeReleases = releases.filter(
    (r) => !r.archived && r.status !== "archived" && r.status !== "cancelled"
  );

  const notify = (msg: string, type: "success" | "info" | "error" = "info") => {
    onNotify?.(msg, type);
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    try {
      await api.goals.create(workspaceId, {
        title: newTitle.trim(),
        category: newCategory,
        objectiveArea:
          GOAL_CATEGORIES.find((c) => c.value === newCategory)?.label || "Career Objective",
        targetOutcome: newOutcome.trim() || undefined,
        timeframe: newTimeframe.trim() || undefined,
        deadline: newDeadline.trim() || undefined,
        releaseId: newReleaseId || undefined,
        targetMetric: "milestones",
        targetValue: 100,
        unit: "milestones",
        status: "on_track",
      });
      setNewTitle("");
      setNewOutcome("");
      setNewTimeframe("");
      setNewDeadline("");
      setNewReleaseId("");
      setShowCreateForm(false);
      await onRefresh();
      notify("Career objective added to your Career Map.", "success");
    } catch (err: any) {
      notify(err?.message || "Could not create career objective", "error");
    } finally {
      setSaving(false);
    }
  };

  const beginEditGoal = (item: CareerMapGoalView) => {
    setEditingGoalId(item.goal.id);
    setEditTitle(item.goal.title);
    setEditOutcome(item.goal.targetOutcome || "");
    setEditTimeframe(item.goal.timeframe || "");
    setEditDeadline(item.goal.deadline || "");
    setEditReleaseId(item.linkedRelease?.id || item.goal.releaseId || "");
    setEditStatus(item.goal.status);
  };

  const handleSaveEditGoal = async (goalId: string) => {
    if (!editTitle.trim()) return;
    setSaving(true);
    try {
      await api.goals.update(workspaceId, goalId, {
        title: editTitle.trim(),
        targetOutcome: editOutcome.trim(),
        timeframe: editTimeframe.trim(),
        deadline: editDeadline.trim(),
        releaseId: editReleaseId,
        status: editStatus,
      });
      setEditingGoalId(null);
      await onRefresh();
      notify("Career objective updated.", "success");
    } catch (err: any) {
      notify(err?.message || "Could not update career objective", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateGoalStatus = async (goalId: string, status: WorkspaceGoalStatus) => {
    setSaving(true);
    try {
      await api.goals.update(workspaceId, goalId, { status });
      await onRefresh();
      notify(`Objective marked ${GOAL_STATUS_LABELS[status]}.`, "success");
    } catch (err: any) {
      notify(err?.message || "Could not update goal status", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    setSaving(true);
    try {
      await api.goals.delete(workspaceId, goalId);
      await onRefresh();
      notify("Career objective removed.", "info");
    } catch (err: any) {
      notify(err?.message || "Could not remove objective", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddMilestoneToGoal = async (goalView: CareerMapGoalView) => {
    const draft = milestoneDrafts[goalView.goal.id];
    const title = draft?.title?.trim() || "";
    const targetDate = draft?.targetDate?.trim() || goalView.goal.deadline || "";
    if (!title || !targetDate) {
      notify("Enter both a milestone title and target date.", "info");
      return;
    }
    setSaving(true);
    try {
      await api.milestones.create(workspaceId, {
        title,
        targetDate,
        goalId: goalView.goal.id,
        releaseId: goalView.linkedRelease?.id || undefined,
        status: "pending",
        completed: false,
      });
      setMilestoneDrafts((prev) => ({
        ...prev,
        [goalView.goal.id]: { title: "", targetDate: "" },
      }));
      await onRefresh();
      notify("Milestone added to objective.", "success");
    } catch (err: any) {
      notify(err?.message || "Could not add milestone", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddStandaloneMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!standaloneTitle.trim() || !standaloneDate.trim()) {
      notify("Enter a milestone title and target date.", "info");
      return;
    }
    setSaving(true);
    try {
      await api.milestones.create(workspaceId, {
        title: standaloneTitle.trim(),
        targetDate: standaloneDate.trim(),
        status: "pending",
        completed: false,
      });
      setStandaloneTitle("");
      setStandaloneDate("");
      await onRefresh();
      notify("Career milestone scheduled.", "success");
    } catch (err: any) {
      notify(err?.message || "Could not create milestone", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMilestone = async (m: CareerMapMilestoneItem) => {
    setSaving(true);
    try {
      await api.milestones.update(workspaceId, m.id, {
        completed: !m.completed,
        status: m.completed ? "pending" : "achieved",
      });
      await onRefresh();
    } catch (err: any) {
      notify(err?.message || "Could not update milestone", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMilestone = async (milestoneId: string) => {
    setSaving(true);
    try {
      await api.milestones.delete(workspaceId, milestoneId);
      await onRefresh();
      notify("Milestone removed.", "info");
    } catch (err: any) {
      notify(err?.message || "Could not remove milestone", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !intelligence) {
    return <BrandLogoPreloader compact label="Loading Career Map" delayMs={80} />;
  }

  if (!intelligence) return null;

  const { careerMap, progress } = intelligence;

  return (
    <div className="space-y-4">
      {/* Career Map Header & Objective Creation */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <Compass className="w-3.5 h-3.5" />
              <span>Artist Career Map</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--bento-text)] tracking-tight">
              Objectives, Milestones &amp; Connected Execution
            </h2>
            <p className="text-xs text-[var(--bento-muted)] max-w-2xl leading-relaxed">
              Define what you are building next, break each goal into dated milestones, and connect your releases, creative deliverables, and content directly.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="bg-theme-accent inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shrink-0 cursor-pointer min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreateForm ? "Close Form" : "New Career Objective"}</span>
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
            <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Active Objectives</p>
            <p className="text-xl font-bold text-[var(--bento-text)] mt-0.5">
              {careerMap.summary.activeGoals}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              {careerMap.summary.achievedGoals} achieved
            </p>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
            <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Milestones Done</p>
            <p className="text-xl font-bold text-[var(--bento-text)] mt-0.5">
              {careerMap.summary.completedMilestones}/{careerMap.summary.totalMilestones}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">System-derived</p>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
            <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Overdue Actions</p>
            <p
              className={`text-xl font-bold mt-0.5 ${
                careerMap.summary.overdueMilestones > 0
                  ? "text-amber-500"
                  : "text-[var(--bento-text)]"
              }`}
            >
              {careerMap.summary.overdueMilestones}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              {careerMap.summary.overdueGoals} overdue goal{careerMap.summary.overdueGoals === 1 ? "" : "s"}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
            <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Needs Breakdown</p>
            <p className="text-xl font-bold text-[var(--bento-text)] mt-0.5">
              {careerMap.summary.goalsWithoutMilestones}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">Goals without milestones</p>
          </div>
        </div>

        {/* Create Goal Form */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateGoal}
            className="rounded-xl border border-[var(--accent-border)] bg-[var(--bento-elevated)] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Career Objective Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Launch Midnight Waves EP & grow 250 direct fans"
                  className="w-full min-h-[42px] rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Focus Area
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as WorkspaceGoalCategory)}
                  className="w-full min-h-[42px] rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                >
                  {GOAL_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Target Outcome
                </label>
                <input
                  type="text"
                  value={newOutcome}
                  onChange={(e) => setNewOutcome(e.target.value)}
                  placeholder="e.g. Complete artwork, EPK, and 6 launch clips"
                  className="w-full min-h-[42px] rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Timeframe
                </label>
                <input
                  type="text"
                  value={newTimeframe}
                  onChange={(e) => setNewTimeframe(e.target.value)}
                  placeholder="e.g. Q3 2026 / Next 60 days"
                  className="w-full min-h-[42px] rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Target Deadline (optional)
                </label>
                <input
                  type="date"
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1 max-w-sm">
                <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                  Connect to Release (optional)
                </label>
                <select
                  value={newReleaseId}
                  onChange={(e) => setNewReleaseId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                >
                  <option value="">Workspace-wide career goal</option>
                  {activeReleases.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.releaseType} · {r.releaseDate || "Date TBA"})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="min-h-[42px] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !newTitle.trim()}
                  className="bg-theme-accent min-h-[42px] rounded-xl px-4 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Objective"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Career Objectives List */}
        {careerMap.goals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2.5">
            <Target className="w-6 h-6 text-[var(--accent-pill-text)] mx-auto" />
            <p className="text-sm font-bold text-[var(--bento-text)]">No career objectives defined yet</p>
            <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
              Add your first concrete objective—such as preparing a single launch, completing your press kit, or growing direct fan signups—then break it into dated milestones.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Career Objective</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {careerMap.goals.map((item) => {
              const {
                goal,
                milestones,
                linkedRelease,
                linkedReleases = [],
                attribution,
                nextAction,
                completedMilestones,
                totalMilestones,
              } = item;
              const isEditing = editingGoalId === goal.id;
              const draft = milestoneDrafts[goal.id] || { title: "", targetDate: "" };

              return (
                <article
                  key={goal.id}
                  className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 sm:p-5 space-y-3.5"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Objective title"
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        />
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as WorkspaceGoalStatus)}
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        >
                          <option value="on_track">Status: On Track</option>
                          <option value="at_risk">Status: At Risk</option>
                          <option value="behind">Status: Behind</option>
                          <option value="achieved">Status: Achieved</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={editOutcome}
                          onChange={(e) => setEditOutcome(e.target.value)}
                          placeholder="Target outcome"
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        />
                        <input
                          type="text"
                          value={editTimeframe}
                          onChange={(e) => setEditTimeframe(e.target.value)}
                          placeholder="Timeframe"
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        />
                        <input
                          type="date"
                          value={editDeadline}
                          onChange={(e) => setEditDeadline(e.target.value)}
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={editReleaseId}
                          onChange={(e) => setEditReleaseId(e.target.value)}
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        >
                          <option value="">No release linked</option>
                          {activeReleases.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.title}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingGoalId(null)}
                            className="min-h-[38px] rounded-lg border border-[var(--bento-border)] px-3 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={saving || !editTitle.trim()}
                            onClick={() => void handleSaveEditGoal(goal.id)}
                            className="bg-theme-accent min-h-[38px] rounded-lg px-3.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider">
                            <span className="text-[var(--accent-pill-text)] font-bold">
                              {goal.objectiveArea || goal.category}
                            </span>
                            <span className="text-[var(--bento-subtle)]">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${
                                goal.status === "achieved"
                                  ? "text-emerald-500"
                                  : goal.status === "behind" || item.isOverdue
                                  ? "text-amber-500"
                                  : goal.status === "at_risk"
                                  ? "text-amber-500"
                                  : "text-[var(--bento-text)]"
                              }`}
                            >
                              {goal.status === "achieved" ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : item.isOverdue || goal.status === "behind" || goal.status === "at_risk" ? (
                                <AlertTriangle className="w-3.5 h-3.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {GOAL_STATUS_LABELS[goal.status]}
                                {item.isOverdue && goal.status !== "achieved" ? " (Overdue)" : ""}
                              </span>
                            </span>
                            {(goal.timeframe || goal.deadline) && (
                              <>
                                <span className="text-[var(--bento-subtle)]">·</span>
                                <span className="text-[var(--bento-muted)] tabular-nums">
                                  {[goal.timeframe, goal.deadline ? `Due ${goal.deadline}` : ""]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="text-sm sm:text-base font-bold text-[var(--bento-text)]">
                            {goal.title}
                          </h3>
                          {goal.targetOutcome && (
                            <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                              Target outcome: {goal.targetOutcome}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void handleUpdateGoalStatus(
                                goal.id,
                                goal.status === "achieved" ? "on_track" : "achieved"
                              )
                            }
                            className="min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                          >
                            {goal.status === "achieved" ? "Reopen" : "Mark Achieved"}
                          </button>
                          <button
                            type="button"
                            onClick={() => beginEditGoal(item)}
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                            aria-label="Edit career objective"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDeleteGoal(goal.id)}
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                            aria-label="Delete career objective"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Connected Release & Work Links */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--bento-muted)] tabular-nums">
                        <span className="font-semibold text-[var(--bento-text)]">
                          Milestones: {completedMilestones}/{totalMilestones} completed
                        </span>
                        {item.overdueMilestones > 0 && (
                          <span className="font-bold text-amber-500">
                            {item.overdueMilestones} overdue
                          </span>
                        )}
                        {linkedReleases.length > 0 ? (
                          linkedReleases.map((rel) => (
                            <button
                              key={rel.releaseId}
                              type="button"
                              onClick={() => onNavigateTarget("releases")}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer min-h-[32px]"
                            >
                              <Link2 className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Release: {rel.title} ({rel.checklistDone}/{rel.checklistTotal} prep ·{" "}
                                {rel.contentCount} content · {rel.creativeCount} creative)
                              </span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            </button>
                          ))
                        ) : (
                          linkedRelease && (
                            <button
                              type="button"
                              onClick={() => onNavigateTarget("releases")}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer min-h-[32px]"
                            >
                              <Link2 className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Release: {linkedRelease.title} ({item.linkedContentCount} content ·{" "}
                                {item.linkedCreativeCount} creative)
                              </span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            </button>
                          )
                        )}
                      </div>

                      {/* Goal Attribution Breakdown: System-Derived vs Artist-Entered vs Scope */}
                      {attribution && (
                        <div className="border-t border-[var(--bento-border)] pt-3 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs tabular-nums">
                          <div className="space-y-1">
                            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                              Measured Activity · System-Derived
                            </p>
                            <p className="text-[var(--bento-text)] font-semibold">
                              {attribution.linkedReleasesCount} linked release
                              {attribution.linkedReleasesCount === 1 ? "" : "s"} ·{" "}
                              {attribution.activeSmartLinksCount} smart link
                              {attribution.activeSmartLinksCount === 1 ? "" : "s"}
                            </p>
                            <p className="text-[var(--bento-muted)]">
                              {attribution.measuredPageViews} views ·{" "}
                              {attribution.measuredSmartLinkClicks} link clicks ·{" "}
                              {attribution.consentedFanSignups} fan opt-ins
                            </p>
                          </div>

                          <div className="space-y-1 md:border-l md:border-[var(--bento-border)] md:pl-3">
                            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                              Release Outcomes · Artist-Entered
                            </p>
                            {attribution.releasesWithOutcomesCount > 0 ? (
                              <>
                                <p className="text-[var(--bento-text)] font-semibold">
                                  {attribution.artistEnteredStreams.toLocaleString()} streams ·{" "}
                                  {attribution.artistEnteredPreSaves.toLocaleString()} pre-saves
                                </p>
                                <p className="text-[var(--bento-muted)]">
                                  {attribution.artistEnteredPlaylistAdds.toLocaleString()} playlist adds ·{" "}
                                  {attribution.releasesWithOutcomesCount}/{attribution.linkedReleasesCount} releases logged
                                </p>
                              </>
                            ) : (
                              <p className="text-[var(--bento-muted)]">
                                No release outcomes logged yet.{" "}
                                <button
                                  type="button"
                                  onClick={() => onNavigateTarget("releases")}
                                  className="font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                                >
                                  Record under Releases
                                </button>
                              </p>
                            )}
                          </div>

                          <div className="space-y-1 md:border-l md:border-[var(--bento-border)] md:pl-3">
                            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                              Attribution Scope · Not Connected
                            </p>
                            <p className="text-[var(--bento-muted)] leading-snug">
                              {attribution.attributionBasis}
                            </p>
                            <p className="text-[11px] text-[var(--bento-subtle)]">
                              External DSP / social feeds: Not Connected (clicks reflect KeedoHub link activity).
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Goal-specific Next Relevant Action */}
                      {nextAction && (
                        <div className="border-t border-[var(--bento-border)] pt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] mr-2">
                              Next Action · {nextAction.priority}
                            </span>
                            <span className="font-semibold text-[var(--bento-text)]">
                              {nextAction.title}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateTarget(nextAction.targetSection, nextAction.targetSubTab)
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-3 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer shrink-0"
                          >
                            <span>{nextAction.actionLabel}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}

                      {/* Milestones inside this objective */}
                      {milestones.length > 0 && (
                        <div className="divide-y divide-[var(--bento-border)] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)]">
                          {milestones.map((m) => (
                            <div
                              key={m.id}
                              className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3"
                            >
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleToggleMilestone(m)}
                                className="flex items-start sm:items-center gap-2.5 text-left min-w-0 flex-1 min-h-[36px] cursor-pointer"
                              >
                                {m.completed ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
                                ) : (
                                  <Circle className="w-4 h-4 text-[var(--bento-subtle)] shrink-0 mt-0.5 sm:mt-0" />
                                )}
                                <span
                                  className={`text-xs font-medium line-clamp-2 sm:truncate ${
                                    m.completed
                                      ? "line-through text-[var(--bento-subtle)]"
                                      : "text-[var(--bento-text)]"
                                  }`}
                                >
                                  {m.title}
                                </span>
                              </button>
                              <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pl-6 sm:pl-0 text-[11px] tabular-nums">
                                <span
                                  className={
                                    m.completed
                                      ? "text-emerald-500 font-semibold"
                                      : m.isOverdue
                                      ? "text-amber-500 font-bold"
                                      : m.isApproaching
                                      ? "text-[var(--accent-pill-text)] font-bold"
                                      : "text-[var(--bento-muted)]"
                                  }
                                >
                                  {m.completed
                                    ? "Completed"
                                    : m.isOverdue
                                    ? `Overdue · ${m.targetDate}`
                                    : m.isApproaching
                                    ? `Due Soon · ${m.targetDate}`
                                    : m.targetDate}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMilestone(m.id)}
                                  aria-label="Delete milestone"
                                  className="p-1 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Add Milestone inline */}
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-2">
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) =>
                            setMilestoneDrafts((prev) => ({
                              ...prev,
                              [goal.id]: { ...draft, title: e.target.value },
                            }))
                          }
                          placeholder="Add actionable milestone for this goal..."
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        />
                        <input
                          type="date"
                          value={draft.targetDate}
                          onChange={(e) =>
                            setMilestoneDrafts((prev) => ({
                              ...prev,
                              [goal.id]: { ...draft, targetDate: e.target.value },
                            }))
                          }
                          className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
                        />
                        <button
                          type="button"
                          disabled={saving || !draft.title.trim()}
                          onClick={() => void handleAddMilestoneToGoal(item)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] px-3.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Milestone</span>
                        </button>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Unassigned KeedoHub Activity (never fabricated into goal metrics) */}
        {careerMap.unassignedActivity &&
          (careerMap.unassignedActivity.unassignedReleasesCount > 0 ||
            careerMap.unassignedActivity.unassignedPageViews > 0 ||
            careerMap.unassignedActivity.unassignedSmartLinkClicks > 0 ||
            careerMap.unassignedActivity.unassignedFanSignups > 0) && (
            <div className="pt-3 border-t border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs tabular-nums">
              <div className="space-y-0.5">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                  Unassigned KeedoHub Activity · Not Linked To An Objective
                </p>
                <p className="text-[var(--bento-text)] font-semibold">
                  {careerMap.unassignedActivity.unassignedReleasesCount} unlinked release
                  {careerMap.unassignedActivity.unassignedReleasesCount === 1 ? "" : "s"} ·{" "}
                  {careerMap.unassignedActivity.unassignedPageViews} page views ·{" "}
                  {careerMap.unassignedActivity.unassignedSmartLinkClicks} link clicks ·{" "}
                  {careerMap.unassignedActivity.unassignedFanSignups} fan opt-ins
                </p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  {careerMap.unassignedActivity.note}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTarget("releases")}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer shrink-0"
              >
                <span>Link Releases</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        {/* Standalone / Release Milestones */}
        <div className="pt-3 border-t border-[var(--bento-border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-text)]">
                Other Scheduled Milestones ({careerMap.unassignedMilestones.length})
              </h3>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Release deadlines and general career milestones not yet attached to a specific objective.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAddStandaloneMilestone}
            className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-2"
          >
            <input
              type="text"
              value={standaloneTitle}
              onChange={(e) => setStandaloneTitle(e.target.value)}
              placeholder="Schedule a standalone milestone (e.g. Update EPK & live rider)"
              className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
            />
            <input
              type="date"
              value={standaloneDate}
              onChange={(e) => setStandaloneDate(e.target.value)}
              className="min-h-[40px] rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 text-xs text-[var(--bento-text)]"
            />
            <button
              type="submit"
              disabled={saving || !standaloneTitle.trim() || !standaloneDate.trim()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule</span>
            </button>
          </form>

          {careerMap.unassignedMilestones.length > 0 && (
            <div className="divide-y divide-[var(--bento-border)] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]">
              {careerMap.unassignedMilestones.map((m) => (
                <div
                  key={m.id}
                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3"
                >
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleToggleMilestone(m)}
                    className="flex items-start sm:items-center gap-2.5 text-left min-w-0 flex-1 min-h-[36px] cursor-pointer"
                  >
                    {m.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-[var(--bento-subtle)] shrink-0 mt-0.5 sm:mt-0" />
                    )}
                    <span
                      className={`text-xs font-medium line-clamp-2 sm:truncate ${
                        m.completed
                          ? "line-through text-[var(--bento-subtle)]"
                          : "text-[var(--bento-text)]"
                      }`}
                    >
                      {m.title}
                    </span>
                  </button>
                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pl-6 sm:pl-0 text-[11px] tabular-nums">
                    {m.releaseId && (
                      <button
                        type="button"
                        onClick={() => onNavigateTarget("releases")}
                        className="text-[var(--accent-pill-text)] font-semibold hover:underline cursor-pointer"
                      >
                        Release
                      </button>
                    )}
                    <span
                      className={
                        m.completed
                          ? "text-emerald-500 font-semibold"
                          : m.isOverdue
                          ? "text-amber-500 font-bold"
                          : "text-[var(--bento-muted)]"
                      }
                    >
                      {m.completed
                        ? "Completed"
                        : m.isOverdue
                        ? `Overdue · ${m.targetDate}`
                        : m.targetDate}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMilestone(m.id)}
                      aria-label="Delete milestone"
                      className="p-1 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Meaningful Progress with Explicit Data Provenance */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4">
        <div className="border-b border-[var(--bento-border)] pb-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
            Meaningful Progress &amp; Data Provenance
          </p>
          <h2 className="text-base sm:text-lg font-bold text-[var(--bento-text)] mt-0.5">
            What You Have Accomplished — Separated by Source
          </h2>
          <p className="text-xs text-[var(--bento-muted)] mt-0.5">
            System-derived execution, artist-entered DSP results, and unavailable third-party feeds are always displayed separately.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Column 1: System-Derived */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2">
              <h3 className="text-xs font-bold text-[var(--bento-text)]">
                Workspace Execution
              </h3>
              <span className="font-mono text-[10px] font-bold uppercase text-emerald-500">
                System-Derived
              </span>
            </div>
            <div className="divide-y divide-[var(--bento-border)] text-xs tabular-nums">
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Career objectives achieved</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.systemDerived.goalsAchieved}/{progress.systemDerived.goalsTotal}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Career milestones completed</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.systemDerived.careerMilestonesCompleted}/
                  {progress.systemDerived.careerMilestonesTotal}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Release prep milestones</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.systemDerived.releasePrepMilestonesCompleted}/
                  {progress.systemDerived.releasePrepMilestonesTotal}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Creative deliverables ready</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.systemDerived.creativeDeliverablesReady}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Planned content published</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.systemDerived.plannedContentPublished}/
                  {progress.systemDerived.plannedContentTotal}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Consented fans &amp; 30d clicks</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.systemDerived.directFansConsented} fans ·{" "}
                  {progress.systemDerived.measuredSmartLinkClicks30d} clicks
                </span>
              </div>
            </div>
          </div>

          {/* Column 2: Artist-Entered */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2">
              <h3 className="text-xs font-bold text-[var(--bento-text)]">
                Recorded Release &amp; Post Outcomes
              </h3>
              <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)]">
                Artist-Entered
              </span>
            </div>
            <div className="divide-y divide-[var(--bento-border)] text-xs tabular-nums">
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Releases with logged outcomes</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.artistEntered.releasesWithOutcomesLogged}/
                  {progress.artistEntered.releasesTotal}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Content posts with metrics</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.artistEntered.contentWithOutcomesLogged}/
                  {progress.artistEntered.contentTotal}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Entered streams total</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.artistEntered.totalStreamsEntered.toLocaleString()}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Entered pre-saves &amp; adds</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.artistEntered.totalPreSavesEntered.toLocaleString()} /{" "}
                  {progress.artistEntered.totalPlaylistAddsEntered.toLocaleString()}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--bento-muted)]">Entered post views &amp; saves</span>
                <span className="font-bold text-[var(--bento-text)]">
                  {progress.artistEntered.totalPostViewsEntered.toLocaleString()} /{" "}
                  {progress.artistEntered.totalPostSavesEntered.toLocaleString()}
                </span>
              </div>
            </div>
            {progress.artistEntered.latestOutcomeNote && (
              <p className="text-[11px] text-[var(--bento-muted)] border-t border-[var(--bento-border)] pt-2">
                Latest artist note: &ldquo;{progress.artistEntered.latestOutcomeNote}&rdquo;
              </p>
            )}
          </div>

          {/* Column 3: Verified External / Unavailable */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2">
              <h3 className="text-xs font-bold text-[var(--bento-text)]">
                External Analytics Feeds
              </h3>
              <span className="font-mono text-[10px] font-bold uppercase text-[var(--bento-subtle)]">
                Not Connected
              </span>
            </div>
            <div className="space-y-2.5 text-xs">
              {progress.verifiedExternal.providers.map((prov) => (
                <div key={prov.id} className="space-y-0.5 border-b border-[var(--bento-border)] pb-2 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--bento-text)]">{prov.name}</span>
                    <span className="font-mono text-[10px] uppercase text-[var(--bento-subtle)]">
                      {prov.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)] leading-snug">{prov.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
