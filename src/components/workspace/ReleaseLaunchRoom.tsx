import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Copy,
  ExternalLink,
  FileText,
  Globe2,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { api } from "../../services/api";
import { useWorkspace } from "../../context/WorkspaceContext";
import type {
  ArtistGrowthIntelligence,
  ArtistReleasePlan,
  ContentItem,
  Milestone,
  Release,
  ReleaseDistributionReadinessReport,
  WorkspaceGoal,
} from "../../types";
import { ReleaseDestinationsPanel } from "./ReleaseDestinationsPanel";
import { ReleaseDistributionReadinessPanel } from "./ReleaseDistributionReadinessPanel";

type LaunchTab = "overview" | "readiness" | "timeline" | "creative" | "content" | "links" | "results";

export function ReleaseLaunchRoom({
  workspaceId,
  release,
  plan,
  onNotify,
  onNavigateSection,
  onRefresh,
}: {
  workspaceId: string;
  release: Release;
  plan: ArtistReleasePlan | null;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
  onNavigateSection?: (section: string) => void;
  onRefresh: () => Promise<void> | void;
}) {
  const { workspaceNavIntent, setWorkspaceNavIntent, setArtworkLaunchIntent } = useWorkspace();
  const [tab, setTab] = useState<LaunchTab>("overview");
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [goals, setGoals] = useState<WorkspaceGoal[]>([]);
  const [intelligence, setIntelligence] = useState<ArtistGrowthIntelligence | null>(null);
  const [spotlightStatus, setSpotlightStatus] = useState<{
    status: "none" | "draft" | "published";
    slug: string;
    title?: string;
    updatedAt?: string;
  } | null>(null);
  const [preflightReport, setPreflightReport] = useState<ReleaseDistributionReadinessReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDate, setNewTaskDate] = useState(release.releaseDate || "");
  const [newContentTitle, setNewContentTitle] = useState("");
  const [newContentDate, setNewContentDate] = useState(release.releaseDate || "");
  const [saving, setSaving] = useState(false);
  const [seedingStarter, setSeedingStarter] = useState(false);
  const [draftingSpotlight, setDraftingSpotlight] = useState(false);

  // Career Goal link state
  const [selectedGoalId, setSelectedGoalId] = useState<string>(
    release.growthPlan?.careerGoalId || ""
  );

  // Inline artist-entered outcome fields
  const [streamsEntered, setStreamsEntered] = useState<string>(
    release.growthPlan?.actualReachSummary?.streamsEntered !== undefined
      ? String(release.growthPlan.actualReachSummary.streamsEntered)
      : ""
  );
  const [preSavesEntered, setPreSavesEntered] = useState<string>(
    release.growthPlan?.actualReachSummary?.preSavesEntered !== undefined
      ? String(release.growthPlan.actualReachSummary.preSavesEntered)
      : ""
  );
  const [playlistAddsEntered, setPlaylistAddsEntered] = useState<string>(
    release.growthPlan?.actualReachSummary?.playlistAddsEntered !== undefined
      ? String(release.growthPlan.actualReachSummary.playlistAddsEntered)
      : ""
  );
  const [sharesEntered, setSharesEntered] = useState<string>(
    release.growthPlan?.actualReachSummary?.sharesEntered !== undefined
      ? String(release.growthPlan.actualReachSummary.sharesEntered)
      : ""
  );
  const [outcomeNotes, setOutcomeNotes] = useState<string>(
    release.growthPlan?.actualOutcomeNotes || ""
  );

  useEffect(() => {
    setSelectedGoalId(release.growthPlan?.careerGoalId || "");
    setStreamsEntered(
      release.growthPlan?.actualReachSummary?.streamsEntered !== undefined
        ? String(release.growthPlan.actualReachSummary.streamsEntered)
        : ""
    );
    setPreSavesEntered(
      release.growthPlan?.actualReachSummary?.preSavesEntered !== undefined
        ? String(release.growthPlan.actualReachSummary.preSavesEntered)
        : ""
    );
    setPlaylistAddsEntered(
      release.growthPlan?.actualReachSummary?.playlistAddsEntered !== undefined
        ? String(release.growthPlan.actualReachSummary.playlistAddsEntered)
        : ""
    );
    setSharesEntered(
      release.growthPlan?.actualReachSummary?.sharesEntered !== undefined
        ? String(release.growthPlan.actualReachSummary.sharesEntered)
        : ""
    );
    setOutcomeNotes(release.growthPlan?.actualOutcomeNotes || "");
  }, [release.id, release.updatedAt]);

  useEffect(() => {
    if (
      workspaceNavIntent?.releaseTab &&
      (!workspaceNavIntent.releaseId || workspaceNavIntent.releaseId === release.id)
    ) {
      setTab(workspaceNavIntent.releaseTab);
    }
  }, [workspaceNavIntent?.releaseId, workspaceNavIntent?.releaseTab, workspaceNavIntent?.ts, release.id]);

  const load = async () => {
    setLoading(true);
    try {
      const [milestoneRes, contentRes, goalsRes, intelRes, spotlightRes, readinessRes] = await Promise.all([
        api.milestones.list(workspaceId, undefined, release.id),
        api.contentItems.list(workspaceId),
        api.goals.list(workspaceId).catch(() => ({ goals: [] })),
        api.growth.getIntelligence(workspaceId).catch(() => null),
        api.releases.getEditorialDraftStatus(workspaceId, release.id).catch(() => null),
        api.releases.getDistributionReadiness(workspaceId, release.id).catch(() => null),
      ]);
      setMilestones((milestoneRes.milestones || []).filter((item) => item.releaseId === release.id));
      setContentItems(
        (contentRes.contentItems || []).filter((item) => item.releaseId === release.id)
      );
      setGoals(goalsRes.goals || []);
      setIntelligence(intelRes?.intelligence || null);
      setPreflightReport(readinessRes?.report || null);
      if (spotlightRes) {
        setSpotlightStatus({
          status: spotlightRes.status ?? "none",
          slug: spotlightRes.slug,
          title: release.title,
          updatedAt: spotlightRes.updatedAt || undefined,
        });
      }
    } catch (err: any) {
      onNotify(err?.message || "Unable to load this release workspace", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [workspaceId, release.id]);

  const releaseConnection = useMemo(() => {
    if (!intelligence) return null;
    return intelligence.releaseConnections.find((rc) => rc.releaseId === release.id) || null;
  }, [intelligence, release.id]);

  const completedTasks = milestones.filter((item) => item.completed).length;
  const upcomingTasks = milestones
    .filter((item) => !item.completed)
    .sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || ""));

  const readiness = useMemo(() => {
    const criteria = [
      { label: "Release date", complete: Boolean(release.releaseDate) },
      { label: "Artwork", complete: Boolean(release.coverUrl || release.coverAssetId) },
      { label: "Track audio", complete: Boolean(release.tracks?.length || release.masterAudioAssetId) },
      { label: "Public release page", complete: Boolean(release.publicEnabled) },
      { label: "Release links", complete: Object.values(release.smartLinks || {}).some((value) => Boolean(value)) },
    ];
    return {
      criteria,
      complete: criteria.filter((item) => item.complete).length,
      total: criteria.length,
    };
  }, [release]);

  const addTask = async () => {
    if (!newTaskTitle.trim()) return;
    setSaving(true);
    try {
      await api.milestones.create(workspaceId, {
        title: newTaskTitle.trim(),
        targetDate: newTaskDate,
        releaseId: release.id,
        goalId: releaseConnection?.linkedGoal?.id || selectedGoalId || undefined,
        status: "pending",
        completed: false,
      });
      setNewTaskTitle("");
      await load();
      await onRefresh();
      onNotify("Release task added.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to add release task", "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleTask = async (item: Milestone) => {
    setSaving(true);
    try {
      await api.milestones.update(workspaceId, item.id, {
        completed: !item.completed,
        status: item.completed ? "pending" : "achieved",
      });
      await load();
      await onRefresh();
    } catch (err: any) {
      onNotify(err?.message || "Unable to update release task", "error");
    } finally {
      setSaving(false);
    }
  };

  const addContent = async () => {
    if (!newContentTitle.trim()) return;
    setSaving(true);
    try {
      await api.contentItems.create(workspaceId, {
        title: newContentTitle.trim(),
        platform: "instagram",
        contentType: "Announcement",
        scheduledDate: newContentDate,
        status: "idea",
        priority: "MEDIUM",
        releaseId: release.id,
        releaseTitle: release.title,
      });
      setNewContentTitle("");
      await load();
      await onRefresh();
      onNotify("Release content planned.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to plan release content", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveLinkedCareerGoal = async (nextGoalId: string) => {
    setSelectedGoalId(nextGoalId);
    setSaving(true);
    try {
      await api.releases.saveGrowthPlan(workspaceId, release.id, {
        careerGoalId: nextGoalId || undefined,
      });
      await load();
      await onRefresh();
      onNotify(
        nextGoalId ? "Release connected to career objective." : "Career objective link cleared.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to update linked career objective", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveRecordedOutcomes = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const toOptNum = (v: string) => (v.trim() === "" ? undefined : Math.max(0, Number(v)));
      await api.releases.saveGrowthPlan(workspaceId, release.id, {
        careerGoalId: selectedGoalId || undefined,
        actualOutcomeNotes: outcomeNotes.trim(),
        actualReachSummary: {
          streamsEntered: toOptNum(streamsEntered),
          preSavesEntered: toOptNum(preSavesEntered),
          playlistAddsEntered: toOptNum(playlistAddsEntered),
          sharesEntered: toOptNum(sharesEntered),
          entrySource: "artist_entered",
          updatedAt: new Date().toISOString(),
        },
      });
      await load();
      await onRefresh();
      onNotify("Release outcomes saved (artist-entered).", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to save release outcomes", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncStarterWorkflow = async () => {
    setSeedingStarter(true);
    try {
      const res = await api.releases.syncStarterWorkflow(workspaceId, release.id, {
        includeMilestones: true,
        includeContent: true,
      });
      const milestonesCreated = res.createdMilestones?.length || 0;
      const contentDraftsCreated = res.createdContentItems?.length || 0;
      await load();
      await onRefresh();
      if (milestonesCreated === 0 && contentDraftsCreated === 0) {
        onNotify("Starter rollout timeline and promo drafts are already set up for this release.", "info");
      } else {
        onNotify(
          `Seeded ${milestonesCreated} rollout milestone${milestonesCreated === 1 ? "" : "s"} and ${contentDraftsCreated} starter promo draft${contentDraftsCreated === 1 ? "" : "s"}.`,
          "success"
        );
      }
    } catch (err: any) {
      onNotify(err?.message || "Unable to generate starter release workflow", "error");
    } finally {
      setSeedingStarter(false);
    }
  };

  const handleSaveEditorialSpotlightDraft = async () => {
    setDraftingSpotlight(true);
    try {
      const res = await api.releases.createEditorialDraft(workspaceId, release.id);
      await load();
      await onRefresh();
      onNotify(res.message || "KH / CULTURE editorial draft saved for human review.", "success");
    } catch (err: any) {
      onNotify(
        err?.message || "Add cover artwork or song story/genre first to draft a spotlight.",
        "error"
      );
    } finally {
      setDraftingSpotlight(false);
    }
  };

  const navigateWithReleaseContext = (targetSection: string) => {
    if (targetSection === "content") {
      setWorkspaceNavIntent({ contentFilterReleaseId: release.id });
    } else if (targetSection === "playlists") {
      setWorkspaceNavIntent({ growthTab: "playlists", pitchReleaseId: release.id });
    } else if (targetSection === "artwork") {
      setArtworkLaunchIntent({ releaseId: release.id, purpose: "cover_artwork" });
    }
    onNavigateSection?.(targetSection);
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied.`, "success");
    } catch {
      onNotify(`Unable to copy ${label.toLowerCase()}.`, "error");
    }
  };

  const tabs: { id: LaunchTab; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <Target className="w-3.5 h-3.5" /> },
    { id: "readiness", label: "Distribution Readiness", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: "timeline", label: "Timeline", icon: <CalendarDays className="w-3.5 h-3.5" /> },
    { id: "creative", label: "Creative", icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: "content", label: "Content", icon: <FileText className="w-3.5 h-3.5" /> },
    { id: "links", label: "Links", icon: <Globe2 className="w-3.5 h-3.5" /> },
    { id: "results", label: "Results", icon: <TrendingUp className="w-3.5 h-3.5" /> },
  ];

  const shareUrl =
    typeof window !== "undefined" && release.publicEnabled
      ? `${window.location.origin}/r/${release.publicSlug || release.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : "";

  const activeGoalRecord =
    goals.find((g) => g.id === (selectedGoalId || releaseConnection?.linkedGoal?.id)) || null;

  return (
    <section className="bento-card overflow-hidden" aria-label="Release Launch Room">
      <div className="border-b border-[var(--bento-border)] px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-bold">
              Release Launch Room
            </p>
            <h2 className="mt-1 text-base font-bold text-[var(--bento-text)]">{release.title}</h2>
          </div>
          {shareUrl && (
            <button
              type="button"
              onClick={() => void copyText(shareUrl, "Release link")}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 text-xs font-bold text-[var(--bento-text)]"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Copy share link</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto border-b border-[var(--bento-border)] px-3 py-2 no-scrollbar" role="tablist" aria-label="Release sections">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold cursor-pointer ${
              tab === item.id
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-5 text-xs text-[var(--bento-muted)]">Loading release execution state…</div>
      ) : (
        <div className="p-4 sm:p-5" role="tabpanel">
          {tab === "overview" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 tabular-nums">
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Preparation</p>
                  <p className="mt-1 text-lg font-bold">{readiness.complete}/{readiness.total}</p>
                  <p className="text-[10px] text-[var(--bento-muted)]">Persisted baseline criteria</p>
                </div>
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Tasks</p>
                  <p className="mt-1 text-lg font-bold">{completedTasks}/{milestones.length}</p>
                </div>
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Creative</p>
                  <p className="mt-1 text-lg font-bold">{plan?.stats.total || 0}</p>
                </div>
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Content</p>
                  <p className="mt-1 text-lg font-bold">{contentItems.length}</p>
                </div>
              </div>

              {preflightReport && (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                      <p className="text-xs font-bold text-[var(--bento-text)]">
                        Distribution Readiness Preflight
                      </p>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          preflightReport.overallStatus === "ready"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : preflightReport.overallStatus === "needs_attention"
                            ? "bg-rose-500/15 text-rose-400"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {preflightReport.overallStatus === "ready"
                          ? "Ready"
                          : preflightReport.overallStatus === "needs_attention"
                          ? "Needs attention"
                          : preflightReport.overallStatus === "requires_confirmation"
                          ? "Requires confirmation"
                          : "Not assessed"}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                      {preflightReport.counts.ready}/{preflightReport.counts.total} checks ready ·{" "}
                      {preflightReport.counts.needs_attention} needing attention ·{" "}
                      {preflightReport.counts.requires_confirmation} requiring confirmation (preparation only).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("readiness")}
                    className="shrink-0 min-h-9 inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--bento-bg)] px-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--accent-light)]"
                  >
                    <span>Inspect Readiness</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  </button>
                </div>
              )}

              {/* Career Objective Connection */}
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      Connected Career Objective
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateSection?.("home")}
                    className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                  >
                    Open Career Map →
                  </button>
                </div>

                {goals.length === 0 ? (
                  <p className="text-xs text-[var(--bento-muted)]">
                    No career goals created yet. Define an objective in Home → Career Map to connect this release to your broader roadmap.
                  </p>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <select
                      value={selectedGoalId}
                      disabled={saving}
                      onChange={(e) => void saveLinkedCareerGoal(e.target.value)}
                      className="flex-1 min-h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-xs text-[var(--bento-text)]"
                    >
                      <option value="">Not linked to a career goal</option>
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title} ({g.status.replace("_", " ")})
                        </option>
                      ))}
                    </select>
                    {activeGoalRecord?.targetOutcome && (
                      <span className="text-[11px] text-[var(--bento-muted)]">
                        Target: {activeGoalRecord.targetOutcome}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--bento-border)] p-3.5 space-y-2">
                  <p className="text-xs font-bold">Next meaningful action</p>
                  {upcomingTasks[0] ? (
                    <button type="button" onClick={() => setTab("timeline")} className="block text-left text-sm text-[var(--accent-pill-text)] cursor-pointer">
                      {upcomingTasks[0].title} · {upcomingTasks[0].targetDate}
                    </button>
                  ) : releaseConnection?.outcomeNextStep ? (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[var(--bento-text)]">
                        {releaseConnection.outcomeNextStep.title}
                      </p>
                      <p className="text-[11px] text-[var(--bento-muted)]">
                        {releaseConnection.outcomeNextStep.reason}
                      </p>
                      <button
                        type="button"
                        onClick={() => navigateWithReleaseContext(releaseConnection.outcomeNextStep.targetSection)}
                        className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>{releaseConnection.outcomeNextStep.actionLabel}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setTab("timeline")} className="block text-left text-sm text-[var(--accent-pill-text)] cursor-pointer">
                      Add the next deadline for this release
                    </button>
                  )}
                </div>

                <div className="rounded-xl border border-[var(--bento-border)] p-3.5">
                  <p className="text-xs font-bold">Preparation criteria</p>
                  <div className="mt-2 space-y-1.5">
                    {readiness.criteria.map((item) => (
                      <div key={item.label} className="flex items-center gap-2 text-xs text-[var(--bento-muted)]">
                        {item.complete ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Circle className="w-3.5 h-3.5" />}
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {(milestones.length === 0 || contentItems.length === 0) && (
                <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      Jumpstart Release Rollout &amp; Content Plan
                    </p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Seed date-anchored rollout milestones (T-21 to T+7) and 3 editable promo drafts in Content Engine without overwriting existing work.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={seedingStarter}
                    onClick={() => void handleSyncStarterWorkflow()}
                    className="shrink-0 min-h-10 inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{seedingStarter ? "Generating..." : "Seed Rollout & Promo Drafts"}</span>
                  </button>
                </div>
              )}

              {/* KH / CULTURE Spotlight Editorial Gate */}
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      KH / CULTURE Release Spotlight
                    </p>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        spotlightStatus?.status === "published"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : spotlightStatus?.status === "draft"
                          ? "bg-amber-500/15 text-amber-400"
                          : "bg-[var(--bento-bg)] text-[var(--bento-subtle)] border border-[var(--bento-border)]"
                      }`}
                    >
                      {spotlightStatus?.status === "published"
                        ? "Published"
                        : spotlightStatus?.status === "draft"
                        ? "Draft · Editor Review"
                        : "Not Drafted"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    {spotlightStatus?.status === "published"
                      ? "Approved by KeedoHub Editorial and live on public KH / CULTURE."
                      : spotlightStatus?.status === "draft"
                      ? "Draft saved in Admin CMS. Human editorial review & approval is required before public publication."
                      : "Prepare a human-reviewed editorial feature draft from this release's artwork, story, and links."}
                  </p>
                </div>

                {spotlightStatus?.status === "published" ? (
                  <a
                    href={`/journal/${encodeURIComponent(spotlightStatus.slug)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)]"
                  >
                    <span>View Published Feature</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={draftingSpotlight}
                    onClick={() => void handleSaveEditorialSpotlightDraft()}
                    className="shrink-0 min-h-10 inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--bento-bg)] hover:bg-[var(--accent-light)] px-3.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                  >
                    <FileText className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                    <span>
                      {draftingSpotlight
                        ? "Saving Draft..."
                        : spotlightStatus?.status === "draft"
                        ? "Refresh Spotlight Draft"
                        : "Save KH / CULTURE Draft"}
                    </span>
                  </button>
                )}
              </div>

              {/* Post-Release & Rollout Follow-Through */}
              {releaseConnection && (
                <div className="rounded-xl border border-[var(--bento-border)] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      Post-Release &amp; Growth Follow-Through
                    </p>
                    <span className="text-[10px] font-mono uppercase text-[var(--bento-subtle)] tabular-nums">
                      {releaseConnection.postReleaseActions.filter((a) => a.completed).length}/
                      {releaseConnection.postReleaseActions.length} completed
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--bento-border)]">
                    {releaseConnection.postReleaseActions.map((act) => (
                      <div key={act.id} className="py-2 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2 min-w-0">
                          {act.completed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--bento-text)]">{act.label}</p>
                            <p className="text-[11px] text-[var(--bento-muted)]">{act.reason}</p>
                          </div>
                        </div>
                        {!act.completed && (
                          <button
                            type="button"
                            onClick={() => {
                              if (act.id === "post_record_outcomes" || act.id.startsWith("post_outcomes_")) {
                                setTab("results");
                              } else {
                                navigateWithReleaseContext(act.targetSection);
                              }
                            }}
                            className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline shrink-0 cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "readiness" && (
            <ReleaseDistributionReadinessPanel
              workspaceId={workspaceId}
              release={release}
              onNotify={onNotify}
              onNavigateSection={navigateWithReleaseContext}
              onSelectReleaseTab={(nextTab) => setTab(nextTab)}
              onRefresh={async () => {
                await load();
                await onRefresh();
              }}
            />
          )}

          {tab === "timeline" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Tasks stay anchored to this release&apos;s target date ({release.releaseDate || "TBA"}).
                </p>
                {milestones.length === 0 && (
                  <button
                    type="button"
                    disabled={seedingStarter}
                    onClick={() => void handleSyncStarterWorkflow()}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 text-[11px] font-bold text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{seedingStarter ? "Seeding..." : "Seed T-21 to T+7 Rollout"}</span>
                  </button>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_150px_auto]">
                <input
                  value={newTaskTitle}
                  onChange={(event) => setNewTaskTitle(event.target.value)}
                  placeholder="Add release task"
                  className="min-h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-sm"
                />
                <input
                  type="date"
                  value={newTaskDate}
                  onChange={(event) => setNewTaskDate(event.target.value)}
                  className="min-h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-sm"
                />
                <button type="button" disabled={saving || !newTaskTitle.trim()} onClick={() => void addTask()} className="min-h-10 rounded-lg bg-theme-accent px-3 text-xs font-bold disabled:opacity-50 cursor-pointer">
                  <Plus className="mr-1 inline w-3.5 h-3.5" />Add task
                </button>
              </div>
              {milestones.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-xs text-[var(--bento-muted)]">
                  No release tasks yet. Add your first execution step above or seed the starter timeline.
                </p>
              ) : (
                <div className="space-y-2">
                  {[...milestones].sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || "")).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={saving}
                      onClick={() => void toggleTask(item)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 text-left cursor-pointer"
                    >
                      {item.completed ? <Check className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4 text-[var(--bento-subtle)]" />}
                      <span className="flex-1 text-sm font-medium">{item.title}</span>
                      <span className="text-xs text-[var(--bento-muted)] tabular-nums">{item.targetDate}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "creative" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Cover Artwork</p>
                  <p className="mt-1 text-sm font-bold text-[var(--bento-text)]">
                    {releaseConnection?.connectedCreative.coverReady || release.coverUrl ? "Ready" : "Missing"}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Master Audio</p>
                  <p className="mt-1 text-sm font-bold text-[var(--bento-text)]">
                    {releaseConnection?.connectedCreative.masterAudioCount ??
                      (release.tracks?.length || (release.masterAudioAssetId ? 1 : 0))}{" "}
                    track(s)
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Studio Active</p>
                  <p className="mt-1 text-sm font-bold text-[var(--bento-text)]">
                    {releaseConnection?.connectedCreative.inProgressCount ??
                      ((plan?.stats.requested || 0) + (plan?.stats.inProduction || 0))}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--bento-border)] p-3">
                  <p className="text-[10px] uppercase text-[var(--bento-subtle)]">Delivered</p>
                  <p className="mt-1 text-sm font-bold text-[var(--bento-text)]">
                    {releaseConnection?.connectedCreative.deliveredCount ?? (plan?.stats.delivered || 0)}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[var(--bento-muted)]">
                {plan?.stats.total
                  ? `${plan.stats.requested} requested · ${plan.stats.inProduction} in production · ${plan.stats.delivered} delivered`
                  : "No release-linked production work is currently persisted."}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => navigateWithReleaseContext("creative-department")} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-theme-accent px-3 text-xs font-bold cursor-pointer">
                  <Sparkles className="w-3.5 h-3.5" />Open Creative Department
                </button>
                <button type="button" onClick={() => navigateWithReleaseContext("artwork")} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer">
                  Open Artwork Studio
                </button>
                {(releaseConnection?.connectedCreative.pendingReviewCount || 0) > 0 && (
                  <button type="button" onClick={() => navigateWithReleaseContext("review")} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-amber-500/45 bg-[var(--bento-elevated)] px-3 text-xs font-bold text-amber-500 cursor-pointer">
                    Review Studio Proofs ({releaseConnection?.connectedCreative.pendingReviewCount})
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === "content" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Promotional hooks, captions, and schedule items linked to this release.
                </p>
                <button
                  type="button"
                  onClick={() => navigateWithReleaseContext("content")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <span>Open Full Content Engine</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_150px_auto]">
                <input value={newContentTitle} onChange={(event) => setNewContentTitle(event.target.value)} placeholder="Content item title" className="min-h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-sm" />
                <input type="date" value={newContentDate} onChange={(event) => setNewContentDate(event.target.value)} className="min-h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-sm" />
                <button type="button" disabled={saving || !newContentTitle.trim()} onClick={() => void addContent()} className="min-h-10 rounded-lg bg-theme-accent px-3 text-xs font-bold disabled:opacity-50 cursor-pointer">
                  <Plus className="mr-1 inline w-3.5 h-3.5" />Plan content
                </button>
              </div>
              {contentItems.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-xs text-[var(--bento-muted)]">
                  No content is linked to this release. Planning does not publish or guarantee distribution.
                </p>
              ) : (
                contentItems.map((item) => (
                  <div key={item.id} className="flex min-h-12 items-center gap-3 rounded-xl border border-[var(--bento-border)] px-3">
                    <FileText className="w-4 h-4 text-[var(--accent-pill-text)]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.title}</p>
                      <p className="text-[10px] text-[var(--bento-muted)]">{item.platform} · {item.status}</p>
                    </div>
                    <span className="text-xs text-[var(--bento-muted)] tabular-nums">{item.scheduledDate}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "links" && (
            <div className="space-y-4">
              <ReleaseDestinationsPanel
                workspaceId={workspaceId}
                release={release}
                onNotify={onNotify}
                onUpdated={async () => {
                  await load();
                  await onRefresh();
                }}
              />
              {release.publicEnabled && shareUrl ? (
                <a href={`/r/${release.publicSlug || ""}`} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-between rounded-xl border border-[var(--bento-border)] px-3 text-sm">
                  Public release page <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <p className="text-xs text-[var(--bento-muted)]">Public release page is not enabled.</p>
              )}
              {Object.entries(release.smartLinks || {})
                .filter(([platform, value]) => Boolean(value) && !["spotify", "appleMusic", "youtubeMusic"].includes(platform))
                .map(([platform, value]) => (
                  <button key={platform} type="button" onClick={() => void copyText(value, platform)} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-[var(--bento-border)] px-3 text-sm cursor-pointer">
                    <span className="capitalize">{platform}</span><Copy className="w-4 h-4" />
                  </button>
                ))}
            </div>
          )}

          {tab === "results" && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--bento-muted)]">
                Only artist-entered data and explicitly measured KeedoHub link/page activity appear here. External DSP sync is not connected.
              </p>

              {/* System-Measured KeedoHub Activity */}
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--bento-text)]">KeedoHub Smart Link &amp; Fan Activity</p>
                  <span className="font-mono text-[10px] uppercase text-emerald-500 font-bold">Measured</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div>
                    <p className="text-[10px] text-[var(--bento-subtle)]">Page Views</p>
                    <p className="text-base font-bold text-[var(--bento-text)]">
                      {releaseConnection?.recordedOutcomes.measuredPageViews ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[var(--bento-subtle)]">Link Clicks</p>
                    <p className="text-base font-bold text-[var(--bento-text)]">
                      {releaseConnection?.recordedOutcomes.measuredSmartLinkClicks ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[var(--bento-subtle)]">Fan Signups</p>
                    <p className="text-base font-bold text-[var(--bento-text)]">
                      {releaseConnection?.recordedOutcomes.measuredFanSignups ?? 0}
                    </p>
                  </div>
                </div>
              </div>

              {/* Editable Artist-Entered Outcomes */}
              <form onSubmit={saveRecordedOutcomes} className="rounded-xl border border-[var(--bento-border)] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--bento-text)]">Artist-Entered Release Outcomes</p>
                  <span className="font-mono text-[10px] uppercase text-[var(--accent-pill-text)] font-bold">Artist-Entered</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">Streams</label>
                    <input
                      type="number"
                      min={0}
                      value={streamsEntered}
                      onChange={(e) => setStreamsEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">Pre-saves</label>
                    <input
                      type="number"
                      min={0}
                      value={preSavesEntered}
                      onChange={(e) => setPreSavesEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">Playlist adds</label>
                    <input
                      type="number"
                      min={0}
                      value={playlistAddsEntered}
                      onChange={(e) => setPlaylistAddsEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">Shares</label>
                    <input
                      type="number"
                      min={0}
                      value={sharesEntered}
                      onChange={(e) => setSharesEntered(e.target.value)}
                      placeholder="Not entered"
                      className="w-full min-h-[38px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-[var(--bento-subtle)] mb-1">
                    Outcome &amp; Learning Notes
                  </label>
                  <textarea
                    rows={2}
                    value={outcomeNotes}
                    onChange={(e) => setOutcomeNotes(e.target.value)}
                    placeholder="Record press responses, audience feedback, or what worked best during launch..."
                    className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--bento-subtle)]">
                    External DSP sync: Not connected
                  </span>
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-theme-accent inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "Saving..." : "Save Outcomes"}</span>
                  </button>
                </div>
              </form>

              {/* Suggested Next Step Derived from Recorded Outcomes */}
              {releaseConnection?.outcomeNextStep && (
                <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--bento-elevated)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-wider font-bold text-[var(--accent-pill-text)]">
                      Suggested Next Step From Recorded State
                    </p>
                    <p className="text-xs font-bold text-[var(--bento-text)]">
                      {releaseConnection.outcomeNextStep.title}
                    </p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {releaseConnection.outcomeNextStep.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateWithReleaseContext(releaseConnection.outcomeNextStep.targetSection)}
                    className="shrink-0 min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-theme-accent px-3 text-xs font-bold cursor-pointer"
                  >
                    <span>{releaseConnection.outcomeNextStep.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
