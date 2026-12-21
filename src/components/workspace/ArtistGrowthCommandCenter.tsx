import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import type {
  ArtistCareerJourney,
  ArtistFeedCategory,
  ArtistFeedItem,
  ArtistFeedResponse,
  ArtistGrowthIntelligence,
  ArtistNextAction,
} from "../../types";
import { ArtistCareerJourneyView } from "./ArtistCareerJourneyView";
import { ArtistPersonalizedFeedView } from "./ArtistPersonalizedFeedView";
import { ArtistFanRelationshipPanel } from "./ArtistFanRelationshipPanel";
import { ArtistPerformanceIntelligencePanel } from "./ArtistPerformanceIntelligencePanel";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  RotateCcw,
  Sparkles,
  Target,
  Users,
  X,
} from "lucide-react";

type CommandSubView = "priorities" | "journey" | "feed" | "fans" | "performance";

export const ArtistGrowthCommandCenter: React.FC<{
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
  onNavigateTarget: (targetSection: string, targetSubTab?: string, targetReleaseId?: string) => void;
}> = ({ onNotify, onNavigateTarget }) => {
  const { activeWorkspace } = useAuth();
  const { releases, setWorkspaceNavIntent } = useWorkspace();
  const wsId = activeWorkspace?.id || "";

  const [subView, setSubView] = useState<CommandSubView>("priorities");
  const [intelligence, setIntelligence] = useState<ArtistGrowthIntelligence | null>(null);
  const [journey, setJourney] = useState<ArtistCareerJourney | null>(null);
  const [feed, setFeed] = useState<ArtistFeedResponse | null>(null);
  const [feedCategory, setFeedCategory] = useState<ArtistFeedCategory | "all">("all");
  const [includeDismissed, setIncludeDismissed] = useState(false);

  const [loadingIntel, setLoadingIntel] = useState(true);
  const [loadingJourney, setLoadingJourney] = useState(true);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [showManagedActions, setShowManagedActions] = useState(false);

  const refreshIntelligence = useCallback(async () => {
    if (!wsId) return;
    setLoadingIntel(true);
    try {
      const res = await api.growth.getIntelligence(wsId);
      setIntelligence(res.intelligence || null);
    } catch {
      // non-fatal
    } finally {
      setLoadingIntel(false);
    }
  }, [wsId]);

  const refreshJourney = useCallback(async () => {
    if (!wsId) return;
    setLoadingJourney(true);
    try {
      const res = await api.experience.getCareerJourney(wsId);
      setJourney(res.journey || null);
    } catch {
      // non-fatal
    } finally {
      setLoadingJourney(false);
    }
  }, [wsId]);

  const refreshFeed = useCallback(async () => {
    if (!wsId) return;
    setLoadingFeed(true);
    try {
      const res = await api.experience.getFeed(wsId, {
        category: feedCategory,
        includeDismissed,
      });
      setFeed(res.feed || null);
    } catch {
      // non-fatal
    } finally {
      setLoadingFeed(false);
    }
  }, [wsId, feedCategory, includeDismissed]);

  useEffect(() => {
    void refreshIntelligence();
    void refreshJourney();
  }, [refreshIntelligence, refreshJourney]);

  useEffect(() => {
    void refreshFeed();
  }, [refreshFeed]);

  const handleNextActionUpdate = async (
    actionId: string,
    payload: { action: "reopen" | "snooze" | "dismiss" | "complete"; snoozePreset?: "tomorrow" | "one_week" }
  ) => {
    if (!wsId) return;
    setActionBusyId(actionId);
    try {
      const res = await api.growth.updateNextAction(wsId, actionId, payload);
      if (res.intelligence) setIntelligence(res.intelligence);
      else await refreshIntelligence();
      onNotify(
        payload.action === "snooze"
          ? "Action snoozed."
          : payload.action === "dismiss"
          ? "Action dismissed — reopen anytime under Managed Actions."
          : payload.action === "complete"
          ? "Action marked complete."
          : "Action reopened.",
        "info"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to update next action", "error");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleActionNavigate = (item: ArtistNextAction) => {
    if (item.targetSubTab === "collaborations" || item.targetSubTab === "playlists") {
      setWorkspaceNavIntent({ growthTab: item.targetSubTab });
      onNavigateTarget("opportunities");
      return;
    }
    if (item.targetSection === "fans") {
      setSubView("fans");
      return;
    }
    if (item.targetSection === "growth") {
      setSubView("performance");
      return;
    }
    onNavigateTarget(item.targetSection, item.targetSubTab, item.targetReleaseId);
  };

  const handleFeedOpenItem = (item: ArtistFeedItem) => {
    if (item.targetSection === "sessions" || item.targetSection === "culture") {
      const ext = item.externalUrl;
      if (ext && ext.startsWith("/")) {
        window.history.pushState({}, "", ext);
        window.dispatchEvent(new PopStateEvent("popstate"));
        return;
      }
    }
    if (item.targetSubTab === "collaborations" || item.targetSubTab === "playlists") {
      setWorkspaceNavIntent({ growthTab: item.targetSubTab });
      onNavigateTarget("opportunities");
      return;
    }
    if (item.targetSection) {
      onNavigateTarget(item.targetSection, item.targetSubTab);
    }
  };

  if (!wsId) return null;

  const activeActions = intelligence?.nextActions || [];
  const managed = intelligence?.managedActions;
  const managedCount =
    (managed?.snoozed.length || 0) + (managed?.dismissed.length || 0) + (managed?.completed.length || 0);
  const progress = intelligence?.progress;

  return (
    <section aria-label="Artist Growth Ecosystem" className="space-y-4">
      {/* Unified Ecosystem Navigation Strip */}
      <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Growth Ecosystem Views">
          {(
            [
              { id: "priorities", label: `Growth Priorities (${activeActions.length})`, icon: <Target className="w-3.5 h-3.5" /> },
              { id: "journey", label: "Career Map & Pillars", icon: <Compass className="w-3.5 h-3.5" /> },
              { id: "feed", label: `Discovery Feed (${feed?.items.length || 0})`, icon: <Sparkles className="w-3.5 h-3.5" /> },
              { id: "fans", label: "Fans & Audience", icon: <Users className="w-3.5 h-3.5" /> },
              { id: "performance", label: "Release Intelligence", icon: <BarChart3 className="w-3.5 h-3.5" /> },
            ] as Array<{ id: CommandSubView; label: string; icon: React.ReactNode }>
          ).map((tab) => {
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubView(tab.id)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                  active
                    ? "bg-theme-accent text-white"
                    : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {journey && (
          <div className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums px-2">
            Stage: <strong className="text-[var(--bento-text)]">{journey.careerStage}</strong> · {journey.overallCompletionPct}% Readiness
          </div>
        )}
      </div>

      {/* 1. PRIORITIES & COMMAND */}
      {subView === "priorities" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                  Prioritized Career Actions
                </p>
                <h2 className="text-base font-bold text-[var(--bento-text)]">
                  What Needs Attention &amp; Why It Matters
                </h2>
              </div>
              {managedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowManagedActions((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer tabular-nums"
                >
                  <span>Managed ({managedCount})</span>
                  {showManagedActions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>

            {loadingIntel && !intelligence ? (
              <p className="text-xs text-[var(--bento-muted)] py-6 text-center">Evaluating workspace priorities...</p>
            ) : activeActions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-elevated)] p-6 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-[var(--bento-text)]">Your priority queue is clear</p>
                <p className="text-xs text-[var(--bento-muted)]">
                  Explore Career Map goals, verified opportunities, or collaborators from the tabs above.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeActions.map((item) => {
                  const busy = actionBusyId === item.id;
                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase">
                            <span
                              className={`px-2 py-0.5 rounded border font-bold ${
                                item.priority === "urgent"
                                  ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
                                  : item.priority === "high"
                                  ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                                  : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)]"
                              }`}
                            >
                              {item.priority}
                            </span>
                            {item.relatedEntityLabel && (
                              <span className="text-[var(--bento-subtle)]">{item.relatedEntityLabel}</span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-[var(--bento-text)]">{item.title}</h3>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleNextActionUpdate(item.id, { action: "snooze", snoozePreset: "tomorrow" })
                            }
                            title="Snooze until tomorrow"
                            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[10px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Clock className="w-3 h-3" /> Tomorrow
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleNextActionUpdate(item.id, { action: "dismiss" })}
                            title="Dismiss action"
                            aria-label={`Dismiss ${item.title}`}
                            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{item.reason}</p>
                      {item.intendedOutcome && (
                        <p className="text-[11px] text-[var(--bento-subtle)]">
                          <strong className="text-[var(--bento-text)]">Intended outcome:</strong> {item.intendedOutcome}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          {item.canComplete && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleNextActionUpdate(item.id, { action: "complete" })}
                              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-400 cursor-pointer"
                            >
                              Mark Done
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleActionNavigate(item)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <span>{item.actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Managed Actions Reopen Drawer */}
            {showManagedActions && managed && (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3 text-xs">
                <p className="font-bold text-[var(--bento-text)]">Snoozed, Dismissed &amp; Completed Actions</p>
                <div className="space-y-2">
                  {[
                    ...managed.snoozed.map((a) => ({ ...a, bucket: "Snoozed" })),
                    ...managed.dismissed.map((a) => ({ ...a, bucket: "Dismissed" })),
                    ...managed.completed.map((a) => ({ ...a, bucket: "Completed" })),
                  ].map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--bento-text)] truncate">{item.title}</p>
                        <p className="text-[10px] font-mono text-[var(--bento-subtle)] uppercase">{item.bucket}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleNextActionUpdate(item.id, { action: "reopen" })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-bold text-emerald-400 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" /> Reopen
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Meaningful Career Progress & Recent Activity */}
          <div className="space-y-4">
            {progress && (
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs tabular-nums">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                  Verified Workspace Progress
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
                    <p className="text-[10px] text-[var(--bento-subtle)]">Active Goals</p>
                    <p className="text-lg font-bold text-[var(--bento-text)]">
                      {progress.systemDerived.goalsAchieved}/{progress.systemDerived.goalsTotal}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
                    <p className="text-[10px] text-[var(--bento-subtle)]">Direct Fans</p>
                    <p className="text-lg font-bold text-[var(--bento-text)]">
                      {progress.systemDerived.directFansConsented}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
                    <p className="text-[10px] text-[var(--bento-subtle)]">Smart-Link Clicks</p>
                    <p className="text-lg font-bold text-[var(--bento-text)]">
                      {progress.systemDerived.measuredSmartLinkClicks30d}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
                    <p className="text-[10px] text-[var(--bento-subtle)]">Logged Streams</p>
                    <p className="text-lg font-bold text-[var(--bento-text)]">
                      {progress.artistEntered.totalStreamsEntered.toLocaleString()}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-[var(--bento-subtle)]">
                  Workspace counts &amp; smart-link events are system-measured; streams remain artist-entered.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-[var(--bento-text)]">
                <Activity className="w-3.5 h-3.5 text-[#FF1E1E]" />
                <span>Recent Career Activity</span>
              </div>
              {!intelligence?.recentActivity || intelligence.recentActivity.length === 0 ? (
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Recent releases, fan updates, collaborations, and submissions will appear here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {intelligence.recentActivity.slice(0, 6).map((act) => (
                    <div
                      key={act.id}
                      className="border-b border-[var(--bento-border)] pb-2 last:border-0 last:pb-0 space-y-0.5"
                    >
                      <p className="font-semibold text-[var(--bento-text)] line-clamp-1">{act.title}</p>
                      {act.detail && <p className="text-[11px] text-[var(--bento-muted)] line-clamp-1">{act.detail}</p>}
                      <p className="font-mono text-[10px] text-[var(--bento-subtle)]">
                        {act.timestamp.slice(0, 10)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. CAREER JOURNEY & CAREER MAP */}
      {subView === "journey" && (
        <ArtistCareerJourneyView
          journey={journey}
          loading={loadingJourney}
          onNavigateTarget={(sec, sub) => onNavigateTarget(sec, sub)}
          workspaceId={wsId}
          intelligence={intelligence}
          releases={releases}
          onRefreshIntelligence={refreshIntelligence}
          onNotify={onNotify}
        />
      )}

      {/* 3. PERSONALIZED FEED */}
      {subView === "feed" && (
        <ArtistPersonalizedFeedView
          feed={feed}
          loading={loadingFeed}
          selectedCategory={feedCategory}
          includeDismissed={includeDismissed}
          onSelectCategory={setFeedCategory}
          onToggleIncludeDismissed={setIncludeDismissed}
          onDismissItem={async (itemId, action = "dismissed") => {
            await api.experience.dismissFeedItem(wsId, itemId, action);
            await refreshFeed();
          }}
          onToggleSaveItem={async (itemId, saved) => {
            await api.experience.toggleSaveFeedItem(wsId, itemId, saved);
            await refreshFeed();
          }}
          onOpenItem={handleFeedOpenItem}
          onNavigateProfile={() => onNavigateTarget("profile")}
        />
      )}

      {/* 4. FANS & AUDIENCE */}
      {subView === "fans" && (
        <ArtistFanRelationshipPanel
          workspaceId={wsId}
          releases={releases}
          onNotify={onNotify}
          onNavigateTarget={(sec, sub) => onNavigateTarget(sec, sub)}
        />
      )}

      {/* 5. RELEASE INTELLIGENCE */}
      {subView === "performance" && (
        <ArtistPerformanceIntelligencePanel
          workspaceId={wsId}
          releases={releases}
          intelligence={intelligence}
          onRefreshIntelligence={refreshIntelligence}
          onNotify={onNotify}
          onNavigateTarget={onNavigateTarget}
        />
      )}
    </section>
  );
};
