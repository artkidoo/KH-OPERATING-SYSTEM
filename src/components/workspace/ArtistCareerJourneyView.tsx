import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Compass,
  Info,
  Sparkles,
} from "lucide-react";
import type {
  ArtistCareerJourney,
  ArtistGrowthIntelligence,
  CareerJourneyDimension,
  Release,
} from "../../types";
import { ArtistCareerMapPanel } from "./ArtistCareerMapPanel";

interface ArtistCareerJourneyViewProps {
  journey: ArtistCareerJourney | null;
  loading: boolean;
  onNavigateTarget: (targetSection: string, targetSubTab?: string) => void;
  workspaceId?: string;
  intelligence?: ArtistGrowthIntelligence | null;
  releases?: Release[];
  onRefreshIntelligence?: () => Promise<void> | void;
  onNotify?: (message: string, type?: "success" | "info" | "error") => void;
}

type FilterState = "all" | "in_progress" | "upcoming" | "completed";

export const ArtistCareerJourneyView: React.FC<ArtistCareerJourneyViewProps> = ({
  journey,
  loading,
  onNavigateTarget,
  workspaceId,
  intelligence,
  releases = [],
  onRefreshIntelligence,
  onNotify,
}) => {
  const [filter, setFilter] = useState<FilterState>("all");
  const [showReadinessAudit, setShowReadinessAudit] = useState(!workspaceId);

  if (loading && !journey && !intelligence) {
    return (
      <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 space-y-4">
        <div className="h-5 w-48 rounded skeleton-pulse" />
        <div className="h-20 rounded-xl skeleton-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="h-32 rounded-xl skeleton-pulse" />
          <div className="h-32 rounded-xl skeleton-pulse" />
        </div>
      </div>
    );
  }

  if (!journey && !intelligence) {
    return (
      <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 text-center space-y-2">
        <p className="text-sm font-bold text-[var(--bento-text)]">Career Map Initializing</p>
        <p className="text-xs text-[var(--bento-muted)]">
          Add your Artist DNA or create your first release to track verified career milestones.
        </p>
        <button
          type="button"
          onClick={() => onNavigateTarget("profile")}
          className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold cursor-pointer min-h-[44px]"
        >
          <span>Set Up Artist DNA</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const visibleDimensions = !journey
    ? []
    : filter === "all"
    ? journey.dimensions
    : journey.dimensions.filter((d) => d.status === filter);

  const filterButtons: Array<{ id: FilterState; label: string; count: number }> = journey
    ? [
        { id: "all", label: "All Pillars", count: journey.dimensions.length },
        { id: "in_progress", label: "In Progress", count: journey.inProgressDimensions },
        {
          id: "upcoming",
          label: "Upcoming",
          count: journey.dimensions.filter((d) => d.status === "upcoming").length,
        },
        { id: "completed", label: "Ready", count: journey.completedDimensions },
      ]
    : [];

  const renderStatusLabel = (dim: CareerJourneyDimension) => {
    if (dim.status === "completed") {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Ready</span>
        </span>
      );
    }
    if (dim.status === "in_progress") {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
          <Sparkles className="w-3.5 h-3.5" />
          <span>In Progress · {Math.round(dim.completionRatio * 100)}%</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--bento-subtle)]">
        <Circle className="w-3.5 h-3.5" />
        <span>Upcoming</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {workspaceId && intelligence && onRefreshIntelligence && (
        <ArtistCareerMapPanel
          workspaceId={workspaceId}
          intelligence={intelligence}
          releases={releases}
          loading={loading}
          onRefresh={onRefreshIntelligence}
          onNavigateTarget={onNavigateTarget}
          onNotify={onNotify}
        />
      )}

      {journey && (
        <>
          {/* 10-Pillar Career Readiness Audit */}
          <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Workspace Readiness Audit · {journey.careerStage}</span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-[var(--bento-text)] tracking-tight">
                  {journey.artistName} — 10 Pillars of Sustainable Career Readiness
                </h2>
                <p className="text-xs text-[var(--bento-muted)] max-w-2xl leading-relaxed">
                  Tracks real Artist DNA records, releases, audience ownership, and active opportunities in your workspace.
                </p>
              </div>

              <div className="flex items-center gap-4 shrink-0 tabular-nums">
                <div className="text-right">
                  <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Pillars Ready</p>
                  <p className="text-2xl font-bold text-[var(--bento-text)]">
                    {journey.completedDimensions}/{journey.totalDimensions}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Audit</p>
                  <p className="text-2xl font-bold text-[var(--accent-pill-text)]">
                    {journey.overallCompletionPct}%
                  </p>
                </div>
                {workspaceId && (
                  <button
                    type="button"
                    onClick={() => setShowReadinessAudit((v) => !v)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                  >
                    <span>{showReadinessAudit ? "Collapse" : "Inspect 10 Pillars"}</span>
                    {showReadinessAudit ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {showReadinessAudit && (
              <>
                <div className="space-y-3">
                  <div className="h-2 w-full rounded-full bg-[var(--bento-elevated)] border border-[var(--bento-border)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent-color)] transition-all duration-500"
                      style={{ width: `${Math.max(4, journey.overallCompletionPct)}%` }}
                    />
                  </div>

                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                        Audit Focus · {journey.currentFocus.title}
                      </p>
                      <p className="text-xs sm:text-sm font-semibold text-[var(--bento-text)]">
                        {journey.currentFocus.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateTarget(
                          journey.currentFocus.targetSection,
                          journey.currentFocus.targetSubTab
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold shrink-0 cursor-pointer min-h-[44px]"
                    >
                      <span>{journey.currentFocus.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Filter Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter career pillars">
                    {filterButtons.map((btn) => {
                      const active = filter === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setFilter(btn.id)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer min-h-[40px] tabular-nums ${
                            active
                              ? "bg-theme-accent text-white"
                              : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                          }`}
                        >
                          {btn.label} ({btn.count})
                        </button>
                      );
                    })}
                  </div>

                  <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--bento-subtle)]">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>{journey.honestMethodologyNote}</span>
                  </p>
                </div>
              </>
            )}
          </section>

          {showReadinessAudit && (
            visibleDimensions.length === 0 ? (
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-8 text-center space-y-2">
                <p className="text-sm font-bold text-[var(--bento-text)]">No career pillars in this view</p>
                <p className="text-xs text-[var(--bento-muted)]">
                  Switch to All Pillars to inspect your full 10-stage roadmap.
                </p>
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer min-h-[44px] px-3"
                >
                  Show All Pillars
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleDimensions.map((dim) => (
                  <article
                    key={dim.id}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] tabular-nums">
                            Pillar {String(dim.order).padStart(2, "0")} · {dim.categoryLabel}
                          </p>
                          <h3 className="text-sm sm:text-base font-bold text-[var(--bento-text)]">
                            {dim.title}
                          </h3>
                        </div>
                        <div className="shrink-0 tabular-nums">{renderStatusLabel(dim)}</div>
                      </div>

                      <p className="text-xs font-medium text-[var(--bento-text)] leading-relaxed">
                        {dim.evidenceSummary}
                      </p>

                      <div className="space-y-1.5 text-xs">
                        {dim.completedChecks.map((check) => (
                          <div key={check} className="flex items-start gap-2 text-[var(--bento-muted)]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{check}</span>
                          </div>
                        ))}
                        {dim.remainingChecks.map((check) => (
                          <div key={check} className="flex items-start gap-2 text-[var(--bento-subtle)]">
                            <Circle className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0 mt-0.5" />
                            <span>{check}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-[11px] text-[var(--bento-subtle)] leading-snug max-w-xs">
                        {dim.whyItMatters}
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigateTarget(dim.targetSection, dim.targetSubTab)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] shrink-0 cursor-pointer min-h-[44px]"
                      >
                        <span>{dim.status === "completed" ? "Review" : dim.nextMilestoneLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
};
