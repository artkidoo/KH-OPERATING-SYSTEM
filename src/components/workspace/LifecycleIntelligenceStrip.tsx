import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  FolderOpen,
  Layers,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import type {
  ContextualGuidanceItem,
  IdentityType,
  LifecycleWorkspaceSummary,
} from "../../types";

interface LifecycleIntelligenceStripProps {
  workspaceId?: string;
  identity: IdentityType;
  onNavigateSection: (section: string) => void;
  onNotify?: (message: string, type?: "success" | "info" | "error") => void;
}

export const LifecycleIntelligenceStrip: React.FC<LifecycleIntelligenceStripProps> = ({
  workspaceId,
  onNavigateSection,
  onNotify,
}) => {
  const { openOnboarding, isDemo } = useAuth();
  const [summary, setSummary] = useState<LifecycleWorkspaceSummary | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadLifecycle = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const res = await api.lifecycle.getSummary(workspaceId);
      setSummary(res.summary);
    } catch {
      setSummary(null);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadLifecycle();
  }, [loadLifecycle]);

  if (!workspaceId || !summary) return null;

  const handleDismiss = async (
    guidanceId: string,
    action: "dismissed" | "snoozed",
    snoozeDays?: number
  ) => {
    if (!workspaceId) return;
    setBusyId(guidanceId);
    try {
      const res = await api.lifecycle.dismissGuidance(workspaceId, guidanceId, {
        action,
        snoozeDays,
      });
      if (res.summary) {
        setSummary(res.summary);
      } else {
        await loadLifecycle();
      }
      onNotify?.(
        action === "snoozed" ? "Guidance snoozed for 7 days." : "Guidance dismissed.",
        "info"
      );
    } catch {
      onNotify?.("Could not update guidance state right now.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleGuidanceAction = (item: ContextualGuidanceItem) => {
    if (item.targetSection === "__open_onboarding__") {
      openOnboarding({
        existingWorkspaceId: workspaceId,
        defaultIdentity: "artist",
      });
      return;
    }
    if (item.targetSection) {
      onNavigateSection(item.targetSection);
    }
  };

  const showResumeBanner = !isDemo && !summary.onboarding.completed;
  const showActivationChecklist =
    !summary.activation.bannerDismissed && !summary.activation.isActivated;
  const hasSavedCulture =
    summary.savedCulture.savedArticles.length > 0 ||
    summary.savedCulture.savedDrops.length > 0 ||
    summary.savedCulture.followedFranchises.length > 0;
  const hasContinuityData =
    summary.continueWork.length > 0 ||
    summary.recentDeliverables.length > 0 ||
    hasSavedCulture;

  const nothingVisible =
    !showResumeBanner &&
    !showActivationChecklist &&
    summary.guidance.length === 0 &&
    !hasContinuityData &&
    !summary.membershipContext.upgradeRecommended;

  if (nothingVisible) return null;

  return (
    <section aria-label="Workspace Lifecycle & Guidance" className="space-y-4">
      {/* 1. Resume Incomplete or Skipped Onboarding Banner */}
      {showResumeBanner && (
        <div className="rounded-2xl border border-[#FF1E1E]/35 bg-[#FF1E1E]/[0.06] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF1E1E] tabular-nums">
              <span>Setup In Progress · Step {summary.onboarding.currentStep}/4</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span>{summary.onboarding.completenessPct}% Identity Complete</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
              {summary.onboarding.skipped
                ? "Pick up your Creative OS setup where you saved"
                : "Finish calibrating your workspace identity"}
            </h3>
            {summary.onboarding.missingEssentialFields.length > 0 && (
              <p className="text-xs text-[var(--bento-muted)]">
                Remaining details: {summary.onboarding.missingEssentialFields.slice(0, 3).join(", ")}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              openOnboarding({
                existingWorkspaceId: workspaceId,
                defaultIdentity: "artist",
              })
            }
            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF1E1E] hover:bg-[#e01818] px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Resume Setup</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. First-Value Activation Checklist + Contextual Guidance */}
      {(showActivationChecklist || summary.guidance.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {showActivationChecklist && (
            <div
              className={`${
                summary.guidance.length > 0 ? "lg:col-span-5" : "lg:col-span-12"
              } workspace-os-glass p-4 sm:p-5 space-y-3`}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
                <div className="space-y-0.5">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)] tabular-nums">
                    First-Value Milestones · {summary.activation.completedCount}/
                    {summary.activation.totalCount}
                  </div>
                  <h3 className="text-sm font-bold text-[var(--bento-text)]">
                    Activation Checklist ({summary.activation.score}%)
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={busyId === "activation_checklist_banner"}
                  onClick={() => void handleDismiss("activation_checklist_banner", "dismissed")}
                  className="text-[11px] font-semibold text-[var(--bento-subtle)] hover:text-[var(--bento-text)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  aria-label="Dismiss activation checklist"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Dismiss</span>
                </button>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[var(--bento-border)] overflow-hidden">
                <div
                  className="h-full bg-[#FF1E1E] transition-all duration-500"
                  style={{ width: `${summary.activation.score}%` }}
                />
              </div>

              <div className="divide-y divide-[var(--bento-border)]">
                {summary.activation.milestones.map((m) => (
                  <div
                    key={m.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {m.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--bento-subtle)] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`font-semibold truncate ${
                            m.completed
                              ? "text-[var(--bento-muted)] line-through"
                              : "text-[var(--bento-text)]"
                          }`}
                        >
                          {m.title}
                        </p>
                        {!m.completed && (
                          <p className="text-[11px] text-[var(--bento-subtle)] truncate">
                            {m.description}
                          </p>
                        )}
                      </div>
                    </div>
                    {!m.completed && (
                      <button
                        type="button"
                        onClick={() => onNavigateSection(m.actionSection)}
                        className="shrink-0 text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {m.actionLabel}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {summary.guidance.length > 0 && (
            <div
              className={`${
                showActivationChecklist ? "lg:col-span-7" : "lg:col-span-12"
              } workspace-os-glass p-4 sm:p-5 space-y-3`}
            >
              <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#FF1E1E]" />
                  <div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)]">
                      Contextual Next Steps
                    </h3>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Stage: <span className="font-mono uppercase">{summary.lifecycle.state.replace(/_/g, " ")}</span>
                    </p>
                  </div>
                </div>
              </div>

              <div
                className={`grid grid-cols-2 ${
                  showActivationChecklist ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-4"
                } gap-2.5 sm:gap-3`}
              >
                {summary.guidance.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 sm:p-3.5 flex flex-col justify-between gap-2.5 sm:gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 font-mono text-[9px] sm:text-[10px] uppercase tracking-wider">
                        <span className="font-bold text-[var(--accent-pill-text)] truncate">
                          {item.badge || item.category}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-[var(--bento-text)] leading-snug line-clamp-2">
                        {item.title}
                      </h4>
                      <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] leading-relaxed line-clamp-3">
                        {item.summary}
                      </p>
                      {item.reason && (
                        <p className="text-[9px] sm:text-[10px] font-mono text-[var(--bento-subtle)] pt-0.5 line-clamp-2">
                          Why: {item.reason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pt-2 border-t border-[var(--bento-border)]">
                      {item.targetTab === "journal" ? (
                        <a
                          href={
                            item.targetSlug
                              ? `/journal/${encodeURIComponent(item.targetSlug)}`
                              : "/journal"
                          }
                          className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[var(--accent-pill-text)] hover:underline truncate"
                        >
                          <span className="truncate">{item.ctaLabel}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleGuidanceAction(item)}
                          className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer truncate"
                        >
                          <span className="truncate">{item.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      )}

                      {item.dismissible && (
                        <div className="flex items-center gap-1.5 sm:gap-2 text-[9px] sm:text-[10px] text-[var(--bento-subtle)] shrink-0">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleDismiss(item.id, "snoozed", 7)}
                            className="hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                          >
                            Snooze
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleDismiss(item.id, "dismissed")}
                            className="hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                            aria-label={`Dismiss ${item.title}`}
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Continue Work, Recent Deliverables & Saved KH Culture Continuity */}
      {hasContinuityData && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {summary.continueWork.length > 0 && (
            <div className="workspace-os-glass p-4 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-[var(--bento-border)] pb-2">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-text)]">
                  Pick Up Where You Left Off
                </h4>
              </div>
              <div className="divide-y divide-[var(--bento-border)]">
                {summary.continueWork.slice(0, 3).map((work) => (
                  <button
                    key={work.id}
                    type="button"
                    onClick={() => onNavigateSection(work.targetSection)}
                    className="workspace-os-row w-full py-2 px-1 text-left flex items-center justify-between gap-2 rounded-lg cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--bento-text)] truncate">
                        {work.title}
                      </p>
                      <p className="text-[10px] text-[var(--bento-subtle)] truncate">
                        {work.subtitle} · {work.status.replace(/_/g, " ")}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {summary.recentDeliverables.length > 0 && (
            <div className="workspace-os-glass p-4 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-[var(--bento-border)] pb-2">
                <FolderOpen className="w-3.5 h-3.5 text-emerald-500" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-text)]">
                  Ready Deliverables &amp; Docs
                </h4>
              </div>
              <div className="divide-y divide-[var(--bento-border)]">
                {summary.recentDeliverables.slice(0, 3).map((del) => (
                  <button
                    key={del.id}
                    type="button"
                    onClick={() => onNavigateSection(del.targetSection)}
                    className="workspace-os-row w-full py-2 px-1 text-left flex items-center justify-between gap-2 rounded-lg cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--bento-text)] truncate">
                        {del.title}
                      </p>
                      <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">
                        {del.kind} {del.format ? `· ${del.format}` : ""}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {hasSavedCulture && (
            <div className="workspace-os-glass p-4 space-y-2.5">
              <div className="flex items-center gap-2 border-b border-[var(--bento-border)] pb-2">
                <Bookmark className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-text)]">
                  Saved KH / CULTURE Library
                </h4>
              </div>
              <div className="divide-y divide-[var(--bento-border)]">
                {summary.savedCulture.savedArticles.slice(0, 2).map((art) => (
                  <a
                    key={art.id}
                    href={`/journal/${encodeURIComponent(art.slug)}`}
                    className="workspace-os-row py-2 px-1 flex items-center justify-between gap-2 rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--bento-text)] truncate">
                        {art.title}
                      </p>
                      <p className="text-[10px] text-[var(--bento-subtle)]">{art.category}</p>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0" />
                  </a>
                ))}
                {summary.savedCulture.savedDrops.slice(0, 2).map((drop) => (
                  <a
                    key={drop.id}
                    href="/journal"
                    className="workspace-os-row py-2 px-1 flex items-center justify-between gap-2 rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--bento-text)] truncate">
                        {drop.title}
                      </p>
                      <p className="text-[10px] text-[var(--bento-subtle)] uppercase font-mono">
                        {drop.resourceType}
                      </p>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Honest Membership Headroom Hint (Only when usage / workflow naturally warrants Pro) */}
      {summary.membershipContext.upgradeRecommended && summary.membershipContext.upgradeReason && (
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs min-w-0">
            <Layers className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[var(--bento-text)]">
                Workspace Capacity &amp; Pro Availability
              </p>
              <p className="text-[var(--bento-muted)]">{summary.membershipContext.upgradeReason}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection("membership")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[#FF1E1E]/40 px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FF1E1E]" />
            <span>Compare Plans</span>
          </button>
        </div>
      )}
    </section>
  );
};

export default LifecycleIntelligenceStrip;
