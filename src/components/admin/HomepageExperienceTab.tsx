import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Eye,
  Globe,
  History,
  Layout,
  Maximize2,
  Monitor,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import {
  HomepageExperienceState,
  HomepageMotionIntensity,
  HomepageSectionId,
  HomepageVariantConfig,
  HomepageVariantId,
  PublicHomepageBundle,
  SystemAdminRole,
} from "../../types";
import { HomepageRouter } from "../homepage/HomepageRouter";
import {
  AdminPanelGridSkeleton,
  useDelayedLoading,
} from "../skeletons/ModuleSkeletons";

interface HomepageExperienceTabProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
  onOpenPublicHome?: () => void;
}

const SECTION_OPTIONS: { id: HomepageSectionId; label: string }[] = [
  { id: "tracks", label: "Artist / Brand Tracks" },
  { id: "capabilities", label: "Studio Capabilities" },
  { id: "portfolio", label: "Portfolio Archive" },
  { id: "workflow", label: "Production Workflow" },
  { id: "journal", label: "Journal Dispatches" },
  { id: "membership", label: "Membership Tiers" },
];

export const HomepageExperienceTab: React.FC<HomepageExperienceTabProps> = ({
  currentUserRole,
  onRefreshStats,
  onOpenPublicHome,
}) => {
  const canMutate =
    currentUserRole === "super_admin" || currentUserRole === "admin";

  const [state, setState] = useState<HomepageExperienceState | null>(null);
  const [selectedVariantId, setSelectedVariantId] =
    useState<HomepageVariantId>("studio_os_classic");
  const [draftConfig, setDraftConfig] = useState<HomepageVariantConfig | null>(null);
  const [previewBundle, setPreviewBundle] = useState<PublicHomepageBundle | null>(
    null
  );
  const [previewViewport, setPreviewViewport] = useState<
    "desktop" | "tablet" | "mobile"
  >("desktop");
  const [fullscreenPreviewOpen, setFullscreenPreviewOpen] = useState(false);
  const [publishNote, setPublishNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [reverting, setReverting] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const showSkeleton = useDelayedLoading(loading, 120);

  const loadState = useCallback(async (keepSelection = true) => {
    setLoading(true);
    try {
      const res = await api.admin.homepage.getState();
      setState(res.state);
      const nextId: HomepageVariantId = keepSelection
        ? (selectedVariantId || res.state.activeVariantId)
        : res.state.activeVariantId;
      setSelectedVariantId(nextId);
      setDraftConfig(
        res.state.variants[nextId] ||
          res.state.variants[res.state.activeVariantId]
      );
    } catch (err: any) {
      setNotice({
        type: "error",
        text: err?.message || "Failed to load Homepage Experience Manager.",
      });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadState(false);
  }, [loadState]);

  useEffect(() => {
    if (!fullscreenPreviewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFullscreenPreviewOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenPreviewOpen]);

  const loadPreviewBundle = useCallback(async (variantId: HomepageVariantId) => {
    setPreviewLoading(true);
    try {
      const bundle = await api.admin.homepage.previewVariant(variantId);
      setPreviewBundle(bundle);
    } catch {
      // Retain existing bundle if preview request fails cleanly
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!state) return;
    setDraftConfig(state.variants[selectedVariantId]);
    loadPreviewBundle(selectedVariantId);
  }, [selectedVariantId, state, loadPreviewBundle]);

  const activeVariantMeta = useMemo(() => {
    if (!state) return null;
    return state.variants[state.activeVariantId];
  }, [state]);

  const handleSaveConfig = async () => {
    if (!draftConfig || !canMutate) return;
    setSavingConfig(true);
    setNotice(null);
    try {
      const res = await api.admin.homepage.updateVariantConfig(
        selectedVariantId,
        draftConfig
      );
      setState(res.state);
      setDraftConfig(res.state.variants[selectedVariantId]);
      window.dispatchEvent(new CustomEvent("keedohub:homepage-updated"));
      onRefreshStats?.();
      setNotice({
        type: "success",
        text: `Saved presentation settings for ${draftConfig.name}.`,
      });
    } catch (err: any) {
      setNotice({
        type: "error",
        text: err?.message || "Failed to save variant configuration.",
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePublish = async (variantIdToPublish: HomepageVariantId) => {
    if (!canMutate) return;
    setPublishing(true);
    setNotice(null);
    try {
      if (
        variantIdToPublish === selectedVariantId &&
        draftConfig &&
        state &&
        JSON.stringify(draftConfig) !==
          JSON.stringify(state.variants[selectedVariantId])
      ) {
        await api.admin.homepage.updateVariantConfig(
          selectedVariantId,
          draftConfig
        );
      }
      const res = await api.admin.homepage.publish(
        variantIdToPublish,
        publishNote.trim() || undefined
      );
      setState(res.state);
      setPublishNote("");
      window.dispatchEvent(new CustomEvent("keedohub:homepage-updated"));
      onRefreshStats?.();
      setNotice({
        type: "success",
        text: `Published "${res.state.variants[variantIdToPublish].name}" live on the public homepage.`,
      });
    } catch (err: any) {
      setNotice({
        type: "error",
        text: err?.message || "Failed to publish homepage variant.",
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleRevert = async () => {
    if (!canMutate || !state?.previousVariantId) return;
    setReverting(true);
    setNotice(null);
    try {
      const res = await api.admin.homepage.revert();
      setState(res.state);
      setSelectedVariantId(res.state.activeVariantId);
      window.dispatchEvent(new CustomEvent("keedohub:homepage-updated"));
      onRefreshStats?.();
      setNotice({
        type: "success",
        text: `Reverted live homepage back to "${res.state.variants[res.state.activeVariantId].name}".`,
      });
    } catch (err: any) {
      setNotice({
        type: "error",
        text: err?.message || "Failed to revert homepage.",
      });
    } finally {
      setReverting(false);
    }
  };

  const toggleSection = (sectionId: HomepageSectionId) => {
    if (!draftConfig || !canMutate) return;
    const exists = draftConfig.featuredSections.includes(sectionId);
    const next = exists
      ? draftConfig.featuredSections.filter((s) => s !== sectionId)
      : [...draftConfig.featuredSections, sectionId];
    if (next.length === 0) return;
    setDraftConfig({ ...draftConfig, featuredSections: next });
  };

  if (loading && !state) {
    return showSkeleton ? <AdminPanelGridSkeleton panels={4} /> : null;
  }

  return (
    <div className="space-y-6 text-left">
      {/* Top Status & Controls Header */}
      <div className="bento-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[var(--bento-border)]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#FF1E1E]/15 border border-[#FF1E1E]/40 text-[#FF1E1E] font-mono text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              Active Live Homepage
            </span>
            <span className="font-mono text-xs font-bold text-[var(--bento-text)]">
              {activeVariantMeta?.name || "Classic Studio OS"}
            </span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            Homepage Experience Manager
          </h2>
          <p className="text-xs text-[var(--bento-muted)] max-w-2xl">
            Preview, tailor presentation copy, and switch safely between KeedoHub&apos;s three distinct homepage architectures. Every variant inherits shared Portfolio, Journal, Membership, and Studio CMS records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {state?.previousVariantId && (
            <button
              id="admin-homepage-revert-btn"
              type="button"
              disabled={!canMutate || reverting}
              onClick={handleRevert}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-400 hover:bg-amber-500/20 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {reverting
                  ? "Reverting…"
                  : `Revert to ${state.variants[state.previousVariantId]?.shortLabel || "Previous"}`}
              </span>
            </button>
          )}

          {onOpenPublicHome && (
            <button
              type="button"
              onClick={onOpenPublicHome}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[#FF1E1E] transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#FF1E1E]" />
              <span>Open Live Homepage</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => loadState(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {!canMutate && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
          Support role inspection mode: you can preview variants and audit publication history, while editing and publishing live homepages require Admin or Super Admin authority.
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
            notice.type === "error"
              ? "border-red-500/40 bg-red-500/10 text-red-300"
              : notice.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-text)]"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3-Variant Architecture Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(["studio_os_classic", "cinematic_infrastructure", "experimental_culture"] as HomepageVariantId[]).map(
          (variantId) => {
            const variant = state?.variants[variantId];
            if (!variant) return null;
            const isLive = state?.activeVariantId === variantId;
            const isPrevious = state?.previousVariantId === variantId;
            const isSelected = selectedVariantId === variantId;

            return (
              <article
                key={variantId}
                data-variant-card={variantId}
                className={`bento-card p-5 flex flex-col justify-between gap-4 border transition-colors ${
                  isSelected
                    ? "border-[#FF1E1E]"
                    : "border-[var(--bento-border)] hover:border-[var(--accent-border)]"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                      {variant.shortLabel}
                    </span>
                    {isLive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-mono text-[10px] font-bold uppercase">
                        <CheckCircle2 className="w-3 h-3" />
                        Live Active
                      </span>
                    ) : isPrevious ? (
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400 font-mono text-[10px] font-bold uppercase">
                        Previous Backup
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] font-mono text-[10px] uppercase">
                        Ready Draft
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                      {variant.name}
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                      {variant.tagline}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[var(--bento-border)] space-y-1 text-[11px] text-[var(--bento-muted)]">
                    <div>
                      <span className="font-semibold text-[var(--bento-text)]">Layout:</span>{" "}
                      {variant.layoutPattern}
                    </div>
                    <div>
                      <span className="font-semibold text-[var(--bento-text)]">Direction:</span>{" "}
                      {variant.creativeDirection}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedVariantId(variantId)}
                    className={`flex-1 min-h-9 rounded-xl px-3 py-1.5 text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-[var(--bento-text)] text-[var(--bento-bg)] border-transparent"
                        : "bg-[var(--bento-elevated)] border-[var(--bento-border)] text-[var(--bento-text)] hover:border-[#FF1E1E]"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isSelected ? "Inspecting" : "Preview & Edit"}</span>
                  </button>

                  {!isLive && (
                    <button
                      type="button"
                      data-publish-variant={variantId}
                      disabled={!canMutate || publishing}
                      onClick={() => handlePublish(variantId)}
                      className="min-h-9 rounded-xl bg-[#FF1E1E] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e01818] disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      Publish Live
                    </button>
                  )}
                </div>
              </article>
            );
          }
        )}
      </div>

      {/* Main Inspector: Presentation Editor (Left 5) + Live Viewport Preview (Right 7) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Presentation Settings Editor */}
        {draftConfig && (
          <div className="xl:col-span-5 bento-card p-5 sm:p-6 space-y-5 border border-[var(--bento-border)]">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF1E1E]">
                  Variant Configuration
                </div>
                <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  {draftConfig.name}
                </h3>
              </div>
              <Layout className="w-4 h-4 text-[var(--bento-muted)]" />
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                  Hero Eyebrow
                </label>
                <input
                  type="text"
                  value={draftConfig.heroEyebrow}
                  disabled={!canMutate}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, heroEyebrow: e.target.value })
                  }
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                  Artist Headline
                </label>
                <input
                  type="text"
                  value={draftConfig.artistHeadline}
                  disabled={!canMutate}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      artistHeadline: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                  Artist Subheadline
                </label>
                <textarea
                  rows={2}
                  value={draftConfig.artistSubheadline}
                  disabled={!canMutate}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      artistSubheadline: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                  Business Headline
                </label>
                <input
                  type="text"
                  value={draftConfig.brandHeadline}
                  disabled={!canMutate}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      brandHeadline: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                  Business Subheadline
                </label>
                <textarea
                  rows={2}
                  value={draftConfig.brandSubheadline}
                  disabled={!canMutate}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      brandSubheadline: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                    Primary CTA
                  </label>
                  <input
                    type="text"
                    value={draftConfig.primaryCtaLabel}
                    disabled={!canMutate}
                    onChange={(e) =>
                      setDraftConfig({
                        ...draftConfig,
                        primaryCtaLabel: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                    Secondary CTA
                  </label>
                  <input
                    type="text"
                    value={draftConfig.secondaryCtaLabel}
                    disabled={!canMutate}
                    onChange={(e) =>
                      setDraftConfig({
                        ...draftConfig,
                        secondaryCtaLabel: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                    Motion Level
                  </label>
                  <select
                    value={draftConfig.motionIntensity}
                    disabled={!canMutate}
                    onChange={(e) =>
                      setDraftConfig({
                        ...draftConfig,
                        motionIntensity: e.target.value as HomepageMotionIntensity,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  >
                    <option value="subtle">Subtle (Default)</option>
                    <option value="balanced">Balanced</option>
                    <option value="expressive">Expressive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                    Signal Accent
                  </label>
                  <select
                    value={draftConfig.accentEmphasis}
                    disabled={!canMutate}
                    onChange={(e) =>
                      setDraftConfig({
                        ...draftConfig,
                        accentEmphasis: e.target.value as HomepageVariantConfig["accentEmphasis"],
                      })
                    }
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
                  >
                    <option value="signal_red">Signal Red (#FF1E1E)</option>
                    <option value="obsidian_contrast">Obsidian Contrast</option>
                    <option value="editorial_mono">Editorial Monochrome</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-2">
                  Visible Shared CMS Sections
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {SECTION_OPTIONS.map((sec) => {
                    const enabled = draftConfig.featuredSections.includes(sec.id);
                    return (
                      <label
                        key={sec.id}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                          enabled
                            ? "border-[#FF1E1E]/50 bg-[#FF1E1E]/10 text-[var(--bento-text)]"
                            : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={enabled}
                          disabled={!canMutate}
                          onChange={() => toggleSection(sec.id)}
                          className="accent-[#FF1E1E]"
                        />
                        <span className="truncate">{sec.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--bento-muted)] mb-1">
                  Publish Audit Note (optional)
                </label>
                <input
                  type="text"
                  value={publishNote}
                  disabled={!canMutate}
                  placeholder="e.g. Q4 Brand Campaign Showcase Rollout"
                  onChange={(e) => setPublishNote(e.target.value)}
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  id="admin-homepage-save-btn"
                  type="button"
                  disabled={!canMutate || savingConfig}
                  onClick={handleSaveConfig}
                  className="flex-1 min-h-10 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[#FF1E1E] disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingConfig ? "Saving…" : "Save Config"}</span>
                </button>

                <button
                  id="admin-homepage-publish-selected-btn"
                  type="button"
                  disabled={!canMutate || publishing}
                  onClick={() => handlePublish(selectedVariantId)}
                  className="flex-1 min-h-10 rounded-xl bg-[#FF1E1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#e01818] disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {publishing
                      ? "Publishing…"
                      : state?.activeVariantId === selectedVariantId
                        ? "Update Live Homepage"
                        : "Publish Selected Live"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Right: Real-Time Interactive Variant Preview */}
        <div className="xl:col-span-7 bento-card overflow-hidden border border-[var(--bento-border)]">
          <div className="px-4 sm:px-5 py-3 border-b border-[var(--bento-border)] bg-[var(--bento-elevated)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 text-[#FF1E1E] shrink-0" />
              <span className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
                Live Preview · {draftConfig?.name || selectedVariantId}
              </span>
              {previewLoading && (
                <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                  Syncing CMS…
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "desktop", label: "Desktop", icon: Monitor },
                  { id: "tablet", label: "Tablet", icon: Tablet },
                  { id: "mobile", label: "Mobile", icon: Smartphone },
                ] as const
              ).map((vp) => {
                const Icon = vp.icon;
                const active = previewViewport === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => setPreviewViewport(vp.id)}
                    aria-label={`${vp.label} preview`}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer border ${
                      active
                        ? "bg-[#FF1E1E] text-white border-[#FF1E1E]"
                        : "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{vp.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setFullscreenPreviewOpen(true)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-text)] hover:border-[#FF1E1E] flex items-center gap-1 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Expand</span>
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-[var(--bento-bg)] overflow-x-auto max-h-[680px] overflow-y-auto">
            <div
              className="mx-auto transition-all duration-200 border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 sm:p-5"
              style={{
                width:
                  previewViewport === "mobile"
                    ? "390px"
                    : previewViewport === "tablet"
                      ? "768px"
                      : "100%",
                maxWidth: "100%",
              }}
            >
              {previewBundle && draftConfig && (
                <HomepageRouter
                  previewVariantId={selectedVariantId}
                  previewConfigOverride={draftConfig}
                  previewBundle={previewBundle}
                  setActiveTab={() => {}}
                  openBriefModal={() =>
                    setNotice({
                      type: "info",
                      text: "Interactive preview CTA clicked — live users open the Brief modal.",
                    })
                  }
                  openSignup={() =>
                    setNotice({
                      type: "info",
                      text: "Interactive preview workspace CTA clicked — live users enter Workspace onboarding.",
                    })
                  }
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Publication Audit Trail */}
      <div className="bento-card p-5 sm:p-6 space-y-4 border border-[var(--bento-border)]">
        <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#FF1E1E]" />
            <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
              Homepage Publication History
            </h3>
          </div>
          <span className="font-mono text-[10px] text-[var(--bento-muted)]">
            {state?.history?.length || 0} recorded events
          </span>
        </div>

        {!state?.history?.length ? (
          <p className="text-xs text-[var(--bento-muted)]">
            No homepage publications or switches have occurred yet. {activeVariantMeta?.name || "Experimental Creative Culture"} remains your default baseline.
          </p>
        ) : (
          <div className="divide-y divide-[var(--bento-border)]">
            {state.history.slice(0, 8).map((entry) => (
              <div
                key={entry.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-[var(--bento-text)]">
                    <span className="font-mono uppercase text-[10px] text-[#FF1E1E] mr-2">
                      {entry.action}
                    </span>
                    {state.variants[entry.variantId]?.name || entry.variantId}
                    {entry.previousVariantId
                      ? ` (from ${state.variants[entry.previousVariantId]?.shortLabel || entry.previousVariantId})`
                      : ""}
                  </div>
                  {entry.note && (
                    <div className="text-[11px] text-[var(--bento-muted)]">{entry.note}</div>
                  )}
                </div>
                <div className="font-mono text-[10px] text-[var(--bento-muted)] text-right">
                  <div>{entry.actorEmail}</div>
                  <div>{new Date(entry.timestamp).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Fullscreen Preview Modal */}
      {fullscreenPreviewOpen && previewBundle && draftConfig && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen homepage variant preview"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-3 sm:p-6 flex flex-col"
        >
          <div className="flex items-center justify-between bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-t-2xl px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider bg-[#FF1E1E] text-white px-2 py-0.5 rounded">
                Full Preview
              </span>
              <span className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)]">
                {draftConfig.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {canMutate && state?.activeVariantId !== selectedVariantId && (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={async () => {
                    await handlePublish(selectedVariantId);
                    setFullscreenPreviewOpen(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#FF1E1E] text-white text-xs font-bold cursor-pointer"
                >
                  Publish Live
                </button>
              )}
              <button
                type="button"
                onClick={() => setFullscreenPreviewOpen(false)}
                className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                aria-label="Close fullscreen preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-[var(--bento-bg)] border-x border-b border-[var(--bento-border)] rounded-b-2xl p-4 sm:p-8">
            <div className="max-w-7xl mx-auto">
              <HomepageRouter
                previewVariantId={selectedVariantId}
                previewConfigOverride={draftConfig}
                previewBundle={previewBundle}
                setActiveTab={() => {}}
                openBriefModal={() => {}}
                openSignup={() => {}}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
