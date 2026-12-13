import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import type { ContentItem, ContentPlatform, ContentStatus } from "../../types";
import {
  CalendarClock,
  Sparkles,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  AlertTriangle,
  Disc3,
  Music,
  Send,
  Layers,
  Info,
} from "lucide-react";

const PLATFORMS: { id: ContentPlatform; label: string }[] = [
  { id: "instagram", label: "Instagram Reels / Stories" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube Shorts" },
  { id: "spotify", label: "Spotify Canvas / Clips" },
  { id: "x", label: "X (Twitter)" },
];

const OBJECTIVES = [
  "Pre-Save Momentum",
  "Release Day Push",
  "Lyric Storytelling",
  "Behind-the-Track Studio Session",
  "Live / Acoustic Performance",
  "Catalog Evergreen Discovery",
];

const STATUS_META: Record<string, { label: string; badge: string }> = {
  idea: { label: "Idea", badge: "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]" },
  draft: { label: "Draft", badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30" },
  drafted: { label: "Drafted", badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30" },
  ready: { label: "Ready to Post", badge: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
  scheduled: { label: "Planned Date", badge: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30" },
  approved: { label: "Approved", badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35" },
};

export function ArtistContentEngineView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { releases, activeRelease, refreshWorkspace } = useWorkspace();

  const [items, setItems] = useState<ContentItem[]>([]);
  const [pillars, setPillars] = useState<any[]>([]);
  const [gaps, setGaps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterReleaseId, setFilterReleaseId] = useState<string>("all");
  const [filterPillar, setFilterPillar] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [groupBy, setGroupBy] = useState<"cycle" | "release" | "pillar">("cycle");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Composer state
  const [formReleaseId, setFormReleaseId] = useState<string>(activeRelease?.id || releases[0]?.id || "");
  const [formTrackTitle, setFormTrackTitle] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formPlatform, setFormPlatform] = useState<ContentPlatform>("instagram");
  const [formObjective, setFormObjective] = useState(OBJECTIVES[0]);
  const [formPillar, setFormPillar] = useState("");
  const [formHook, setFormHook] = useState("");
  const [formCopy, setFormCopy] = useState("");
  const [formAudioCue, setFormAudioCue] = useState("");
  const [formCta, setFormCta] = useState("Stream / Save via Smart Link");
  const [formDate, setFormDate] = useState(() => new Date().toISOString().split("T")[0]);

  const visibleReleases = useMemo(
    () => releases.filter((r) => !r.archived && r.status !== "archived" && r.status !== "cancelled"),
    [releases]
  );

  const selectedFormRelease = useMemo(
    () => visibleReleases.find((r) => r.id === formReleaseId) || visibleReleases[0] || null,
    [visibleReleases, formReleaseId]
  );

  const availableTracks = useMemo(() => {
    if (!selectedFormRelease) return [];
    if (Array.isArray(selectedFormRelease.tracks) && selectedFormRelease.tracks.length > 0) {
      return selectedFormRelease.tracks.map((t) => t.title);
    }
    return [selectedFormRelease.title];
  }, [selectedFormRelease]);

  const loadEngine = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const [itemsRes, pillarsRes, gapsRes] = await Promise.all([
        api.contentItems.list(activeWorkspace.id),
        api.contentPillars.list(activeWorkspace.id).catch(() => ({ contentPillars: [] })),
        api.contentItems.getGaps(activeWorkspace.id).catch(() => ({ gaps: [], qualityIssues: [], summary: null })),
      ]);
      setItems(itemsRes.contentItems || []);
      setPillars(pillarsRes.contentPillars || []);
      setGaps(gapsRes.gaps || []);
    } catch (err: any) {
      onNotify(err?.message || "Failed to load Content Engine", "error");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, onNotify]);

  useEffect(() => {
    void loadEngine();
  }, [loadEngine]);

  useEffect(() => {
    if (!formReleaseId && visibleReleases[0]?.id) {
      setFormReleaseId(visibleReleases[0].id);
    }
  }, [formReleaseId, visibleReleases]);

  const pillarOptions = useMemo(() => {
    const names = new Set<string>(pillars.map((p) => p.name).filter(Boolean));
    items.forEach((i) => {
      if (i.contentPillar) names.add(i.contentPillar);
    });
    if (names.size === 0) {
      ["Studio & Process", "Lyric & Story", "Visual World", "Live & Community"].forEach((n) => names.add(n));
    }
    return Array.from(names);
  }, [pillars, items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterReleaseId !== "all" && item.releaseId !== filterReleaseId) return false;
      if (filterPillar !== "all" && (item.contentPillar || "General") !== filterPillar) return false;
      if (filterStatus !== "all" && item.status !== filterStatus) return false;
      return true;
    });
  }, [items, filterReleaseId, filterPillar, filterStatus]);

  const groupedItems = useMemo(() => {
    const groups: Record<string, ContentItem[]> = {};
    filteredItems.forEach((item) => {
      const key =
        groupBy === "release"
          ? item.releaseTitle ||
            visibleReleases.find((r) => r.id === item.releaseId)?.title ||
            "Catalog / Evergreen"
          : groupBy === "pillar"
          ? item.contentPillar || "General Theme"
          : item.scheduledDate || "Unscheduled Cycle";
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredItems, groupBy, visibleReleases]);

  const handleGenerateReleaseBatch = async () => {
    if (!activeWorkspace?.id) return;
    setIsGenerating(true);
    try {
      const targetRelease =
        visibleReleases.find((r) => r.id === filterReleaseId) || selectedFormRelease || visibleReleases[0];
      const gen = await api.contentItems.generateOpportunityBatch(activeWorkspace.id, {
        releaseId: targetRelease?.id,
        stage: targetRelease?.status === "released" ? "post-release" : "pre-release",
        platform: "instagram",
        count: 3,
      });
      const suggestions = gen.suggestions || [];
      if (suggestions.length === 0) {
        onNotify("No additional content gaps found right now.", "info");
        return;
      }
      const normalized = suggestions.map((s, idx) => ({
        title: s.title || `${targetRelease?.title || "Artist"} Promo Angle ${idx + 1}`,
        platform: (s.platform || "instagram") as ContentPlatform,
        contentType: s.contentType || "Reel / Short Concept",
        concept: s.concept || "",
        hook: s.hook || s.captionHook || "",
        captionHook: s.captionHook || s.hook || "",
        copy: s.copy || s.caption || "",
        cta: s.cta || s.callToAction || "Save & Stream Now",
        contentPillar: s.contentPillar || pillarOptions[0] || "Lyric & Story",
        releaseId: s.releaseId || targetRelease?.id,
        releaseTitle: s.releaseTitle || targetRelease?.title,
        scheduledDate: s.scheduledDate || new Date().toISOString().split("T")[0],
        status: "drafted" as ContentStatus,
        notes: formObjective,
      }));
      await api.contentItems.createBatch(activeWorkspace.id, normalized);
      await loadEngine();
      onNotify(`Generated ${normalized.length} release-aligned promo concepts.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to generate content batch", "error");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !formTitle.trim()) return;
    setIsSaving(true);
    try {
      await api.contentItems.create(activeWorkspace.id, {
        title: formTitle.trim(),
        platform: formPlatform,
        contentType: formObjective,
        concept: formTrackTitle ? `Track spotlight: ${formTrackTitle}` : formObjective,
        hook: formHook.trim(),
        captionHook: formHook.trim(),
        copy: formCopy.trim(),
        soundSnippet: formAudioCue.trim() || undefined,
        cta: formCta.trim() || undefined,
        contentPillar: formPillar || pillarOptions[0] || "Lyric & Story",
        releaseId: formReleaseId || undefined,
        releaseTitle: selectedFormRelease?.title,
        scheduledDate: formDate || new Date().toISOString().split("T")[0],
        status: "drafted",
        notes: [formTrackTitle ? `Song: ${formTrackTitle}` : "", `Objective: ${formObjective}`]
          .filter(Boolean)
          .join(" · "),
      });
      setFormTitle("");
      setFormHook("");
      setFormCopy("");
      setFormAudioCue("");
      setShowCreateForm(false);
      await loadEngine();
      onNotify("Promotional piece added to your Artist Content Engine.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save content item", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (item: ContentItem, nextStatus: ContentStatus) => {
    if (!activeWorkspace?.id) return;
    try {
      await api.contentItems.update(activeWorkspace.id, item.id, { status: nextStatus });
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, status: nextStatus } : it)));
    } catch (err: any) {
      onNotify(err?.message || "Failed to update status", "error");
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!activeWorkspace?.id) return;
    try {
      await api.contentItems.delete(activeWorkspace.id, itemId);
      setItems((prev) => prev.filter((it) => it.id !== itemId));
      onNotify("Content item removed.", "info");
    } catch (err: any) {
      onNotify(err?.message || "Failed to delete content item", "error");
    }
  };

  const handleCommissionGraphicForItem = async (item: ContentItem) => {
    if (!activeWorkspace?.id) return;
    try {
      await api.creativeRequests.create(activeWorkspace.id, {
        title: `Promo Visuals: ${item.title}`,
        requestType: "social_content",
        serviceName: "Social Content Visuals",
        releaseId: item.releaseId,
        briefDetails: [
          `Platform: ${item.platform}`,
          item.releaseTitle ? `Release: ${item.releaseTitle}` : "",
          item.contentPillar ? `Theme / Pillar: ${item.contentPillar}` : "",
          item.hook ? `Hook: ${item.hook}` : "",
          item.copy ? `Caption / Script: ${item.copy}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        metadata: { contentItemId: item.id, releaseId: item.releaseId },
      } as never);
      await refreshWorkspace();
      onNotify(`Sent visual production brief for "${item.title}" to Studio Requests.`, "success");
      onNavigateSection("requests");
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit studio brief", "error");
    }
  };

  const copyCaption = async (item: ContentItem) => {
    const text = [item.hook || item.captionHook, item.copy || item.caption, item.cta]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text || item.title);
      onNotify("Hook, caption, and CTA copied cleanly.", "success");
    } catch {
      onNotify("Copy unavailable in this browser context.", "info");
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Header & Honest Publishing Scope */}
      <div className="workspace-os-stage rounded-3xl p-5 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-[var(--accent-color)]" />
              <span>Artist Content Engine · Release &amp; Song Promotion</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
              Plan &amp; Organize Release Promotional Content
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
              Structure hooks, song cues, themes, objectives, and rollout cycles around your releases—and commission matching visual packs directly from any planned piece.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateReleaseBatch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGenerating ? "Generating..." : "Draft Release Batch"}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Promo Piece</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/70 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-[var(--bento-muted)]">
          <Info className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
          <span>
            KeedoHub organizes your campaign copy, audio snippet cues, and release calendar without connecting to third-party social auto-posters. Export/copy captions directly or commission Studio graphics per post.
          </span>
        </div>
      </div>

      {/* Content Gap Alerts (Real Server Analysis) */}
      {gaps.length > 0 && (
        <div className="workspace-os-glass rounded-2xl p-4 space-y-2 border border-amber-500/30 bg-amber-500/5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{gaps.length} Release Promotion Gap{gaps.length > 1 ? "s" : ""} Detected</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {gaps.slice(0, 2).map((g) => (
              <div
                key={g.id}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--bento-text)] truncate">{g.title}</p>
                  <p className="text-[11px] text-[var(--bento-muted)] line-clamp-1">{g.whatIsMissing}</p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateReleaseBatch}
                  className="rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-pill-text)] hover:border-[var(--accent-border)] cursor-pointer shrink-0"
                >
                  Fill Gap
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Promo Piece Form */}
      {showCreateForm && (
        <form onSubmit={handleCreateItem} className="workspace-os-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Add Release Promotional Piece</h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Release</label>
              <select
                value={formReleaseId}
                onChange={(e) => {
                  setFormReleaseId(e.target.value);
                  setFormTrackTitle("");
                }}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="">Evergreen / Artist Catalog</option>
                {visibleReleases.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Song / Track Focus</label>
              <select
                value={formTrackTitle}
                onChange={(e) => setFormTrackTitle(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="">General Release Focus</option>
                {availableTracks.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Theme / Pillar</label>
              <select
                value={formPillar}
                onChange={(e) => setFormPillar(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                {pillarOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Objective</label>
              <select
                value={formObjective}
                onChange={(e) => setFormObjective(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                {OBJECTIVES.map((obj) => (
                  <option key={obj} value={obj}>
                    {obj}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Title *</label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Chorus Hook Acoustic Teaser"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Channel / Format</label>
              <select
                value={formPlatform}
                onChange={(e) => setFormPlatform(e.target.value as ContentPlatform)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                {PLATFORMS.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Planned Cycle Date</label>
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Opening Hook / On-Screen Line</label>
              <input
                type="text"
                value={formHook}
                onChange={(e) => setFormHook(e.target.value)}
                placeholder="First 3 seconds visual/lyric hook"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Audio / Timestamp Cue</label>
              <input
                type="text"
                value={formAudioCue}
                onChange={(e) => setFormAudioCue(e.target.value)}
                placeholder="e.g. 0:42 Chorus drop · 15s cut"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">Caption / Script Notes</label>
            <textarea
              rows={2}
              value={formCopy}
              onChange={(e) => setFormCopy(e.target.value)}
              placeholder="Write story context, lyric lines, and credits..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <input
              type="text"
              value={formCta}
              onChange={(e) => setFormCta(e.target.value)}
              placeholder="CTA line"
              className="w-full max-w-sm rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-theme-accent px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {isSaving ? "Saving..." : "Save Promo Piece"}
            </button>
          </div>
        </form>
      )}

      {/* Filters & Organization Bar */}
      <div className="workspace-os-glass rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterReleaseId}
            onChange={(e) => setFilterReleaseId(e.target.value)}
            className="rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
          >
            <option value="all">All Releases ({items.length})</option>
            {visibleReleases.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>

          <select
            value={filterPillar}
            onChange={(e) => setFilterPillar(e.target.value)}
            className="rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
          >
            <option value="all">All Themes / Pillars</option>
            {pillarOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
          >
            <option value="all">All Statuses</option>
            <option value="idea">Idea</option>
            <option value="drafted">Drafted</option>
            <option value="ready">Ready to Post</option>
            <option value="scheduled">Planned Date</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono text-[var(--bento-subtle)] mr-1">Group by:</span>
          {([
            { id: "cycle", label: "Cycle / Date" },
            { id: "release", label: "Release" },
            { id: "pillar", label: "Theme / Pillar" },
          ] as const).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroupBy(g.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                groupBy === g.id
                  ? "bg-theme-accent text-white"
                  : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border border-[var(--bento-border)]"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Content Cards */}
      {loading ? (
        <div className="workspace-os-glass rounded-2xl p-8 text-center text-xs text-[var(--bento-muted)]">
          Loading Artist Content Engine...
        </div>
      ) : groupedItems.length === 0 ? (
        <div className="workspace-os-glass rounded-2xl border border-dashed border-[var(--bento-border)] p-10 text-center space-y-3">
          <CalendarClock className="w-8 h-8 text-[var(--accent-pill-text)] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[var(--bento-text)]">No promotional content items yet</p>
            <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
              Generate a release-aligned batch from your active release or create your first hook and song-cue post.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateReleaseBatch}
            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Draft First Release Promo Batch</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedItems.map(([groupLabel, groupRows]) => (
            <div key={groupLabel} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)] flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5" />
                  <span>{groupLabel}</span>
                </h3>
                <span className="text-[11px] font-mono text-[var(--bento-subtle)]">
                  {groupRows.length} item{groupRows.length > 1 ? "s" : ""}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {groupRows.map((item) => {
                  const st = STATUS_META[item.status] || STATUS_META.idea;
                  return (
                    <div
                      key={item.id}
                      className="workspace-os-glass rounded-2xl p-4 space-y-3 border border-[var(--bento-border)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)]">
                            <span className="font-bold text-[var(--accent-pill-text)]">{item.platform}</span>
                            {item.contentPillar && <span>· {item.contentPillar}</span>}
                            {item.scheduledDate && <span>· {item.scheduledDate}</span>}
                          </div>
                          <h4 className="text-sm font-bold text-[var(--bento-text)] truncate">{item.title}</h4>
                        </div>
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold shrink-0 ${st.badge}`}>
                          {st.label}
                        </span>
                      </div>

                      {(item.releaseTitle || item.notes || item.soundSnippet) && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--bento-muted)]">
                          {item.releaseTitle && (
                            <span className="inline-flex items-center gap-1">
                              <Disc3 className="w-3 h-3 text-[var(--accent-pill-text)]" />
                              {item.releaseTitle}
                            </span>
                          )}
                          {item.soundSnippet && (
                            <span className="inline-flex items-center gap-1">
                              <Music className="w-3 h-3 text-emerald-500" />
                              {item.soundSnippet}
                            </span>
                          )}
                        </div>
                      )}

                      {(item.hook || item.captionHook || item.copy) && (
                        <div className="rounded-xl bg-[var(--bento-bg)]/80 border border-[var(--bento-border)] p-3 space-y-1 text-xs">
                          {(item.hook || item.captionHook) && (
                            <p className="font-semibold text-[var(--bento-text)]">
                              Hook: {item.hook || item.captionHook}
                            </p>
                          )}
                          {(item.copy || item.caption) && (
                            <p className="text-[var(--bento-muted)] line-clamp-2">{item.copy || item.caption}</p>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--bento-border)]">
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Update content item status"
                            value={item.status}
                            onChange={(e) => handleStatusChange(item, e.target.value as ContentStatus)}
                            className="rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2 py-1 text-[11px] font-semibold text-[var(--bento-text)]"
                          >
                            <option value="idea">Idea</option>
                            <option value="drafted">Drafted</option>
                            <option value="ready">Ready to Post</option>
                            <option value="scheduled">Planned Date</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => copyCaption(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCommissionGraphicForItem(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-pill-text)] cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Brief Studio Visual</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id)}
                            className="p-1.5 rounded-lg text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                            aria-label="Delete content item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
