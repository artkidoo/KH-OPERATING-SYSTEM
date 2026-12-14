import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  Circle,
  Copy,
  ExternalLink,
  FileText,
  Globe2,
  ListChecks,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  ArtistReleasePlan,
  ContentItem,
  Milestone,
  Release,
} from "../../types";

type LaunchTab = "overview" | "timeline" | "creative" | "content" | "links" | "results";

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
  const [tab, setTab] = useState<LaunchTab>("overview");
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDate, setNewTaskDate] = useState(release.releaseDate || "");
  const [newContentTitle, setNewContentTitle] = useState("");
  const [newContentDate, setNewContentDate] = useState(release.releaseDate || "");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [milestoneRes, contentRes] = await Promise.all([
        api.milestones.list(workspaceId, undefined, release.id),
        api.contentItems.list(workspaceId),
      ]);
      setMilestones((milestoneRes.milestones || []).filter((item) => item.releaseId === release.id));
      setContentItems(
        (contentRes.contentItems || []).filter((item) => item.releaseId === release.id)
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to load this release workspace", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [workspaceId, release.id]);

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
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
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
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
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
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--bento-border)] p-3.5">
                  <p className="text-xs font-bold">Next meaningful action</p>
                  {upcomingTasks[0] ? (
                    <button type="button" onClick={() => setTab("timeline")} className="mt-2 text-left text-sm text-[var(--accent-pill-text)]">
                      {upcomingTasks[0].title} · {upcomingTasks[0].targetDate}
                    </button>
                  ) : (
                    <button type="button" onClick={() => setTab("timeline")} className="mt-2 text-left text-sm text-[var(--accent-pill-text)]">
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
            </div>
          )}

          {tab === "timeline" && (
            <div className="space-y-3">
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
                <button type="button" disabled={saving || !newTaskTitle.trim()} onClick={() => void addTask()} className="min-h-10 rounded-lg bg-theme-accent px-3 text-xs font-bold disabled:opacity-50">
                  <Plus className="mr-1 inline w-3.5 h-3.5" />Add task
                </button>
              </div>
              {milestones.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-xs text-[var(--bento-muted)]">
                  No release tasks yet. Add the first date-backed execution step.
                </p>
              ) : (
                <div className="space-y-2">
                  {[...milestones].sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || "")).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={saving}
                      onClick={() => void toggleTask(item)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 text-left"
                    >
                      {item.completed ? <Check className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4 text-[var(--bento-subtle)]" />}
                      <span className="flex-1 text-sm font-medium">{item.title}</span>
                      <span className="text-xs text-[var(--bento-muted)]">{item.targetDate}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "creative" && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--bento-muted)]">
                {plan?.stats.total
                  ? `${plan.stats.requested} requested · ${plan.stats.inProduction} in production · ${plan.stats.delivered} delivered`
                  : "No release-linked production work is currently persisted."}
              </p>
              <button type="button" onClick={() => onNavigateSection?.("creative-department")} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-theme-accent px-3 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />Open Creative Department
              </button>
            </div>
          )}

          {tab === "content" && (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_150px_auto]">
                <input value={newContentTitle} onChange={(event) => setNewContentTitle(event.target.value)} placeholder="Content item title" className="min-h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-sm" />
                <input type="date" value={newContentDate} onChange={(event) => setNewContentDate(event.target.value)} className="min-h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 text-sm" />
                <button type="button" disabled={saving || !newContentTitle.trim()} onClick={() => void addContent()} className="min-h-10 rounded-lg bg-theme-accent px-3 text-xs font-bold disabled:opacity-50">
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
                    <span className="text-xs text-[var(--bento-muted)]">{item.scheduledDate}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "links" && (
            <div className="space-y-3">
              {release.publicEnabled && shareUrl ? (
                <a href={`/r/${release.publicSlug || ""}`} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-between rounded-xl border border-[var(--bento-border)] px-3 text-sm">
                  Public release page <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <p className="text-xs text-[var(--bento-muted)]">Public release page is not enabled.</p>
              )}
              {Object.entries(release.smartLinks || {}).filter(([, value]) => Boolean(value)).map(([platform, value]) => (
                <button key={platform} type="button" onClick={() => void copyText(value, platform)} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-[var(--bento-border)] px-3 text-sm">
                  <span className="capitalize">{platform}</span><Copy className="w-4 h-4" />
                </button>
              ))}
              {Object.values(release.smartLinks || {}).every((value) => !value) && (
                <p className="rounded-xl border border-dashed border-[var(--bento-border)] p-4 text-xs text-[var(--bento-muted)]">
                  No verified destination references are persisted. Add links above; this interface does not claim provider synchronization.
                </p>
              )}
            </div>
          )}

          {tab === "results" && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--bento-muted)]">
                Only artist-entered data and explicitly tracked link/page activity are useful here. Platform-verified metrics are not claimed.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  ["Streams", release.growthPlan?.actualReachSummary?.streamsEntered],
                  ["Pre-saves", release.growthPlan?.actualReachSummary?.preSavesEntered],
                  ["Playlist adds", release.growthPlan?.actualReachSummary?.playlistAddsEntered],
                  ["Shares", release.growthPlan?.actualReachSummary?.sharesEntered],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-xl border border-[var(--bento-border)] p-3">
                    <p className="text-[10px] uppercase text-[var(--bento-subtle)]">{label}</p>
                    <p className="mt-1 text-lg font-bold">{value !== undefined && value !== null ? String(value) : "Not entered"}</p>
                  </div>
                ))}
              </div>
              {release.growthPlan?.actualOutcomeNotes && (
                <div className="rounded-xl border border-[var(--bento-border)] p-3 text-sm">{release.growthPlan.actualOutcomeNotes}</div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
