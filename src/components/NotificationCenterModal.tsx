import React, { useState, useEffect, useMemo } from "react";
import {
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  CheckCheck,
  Trash2,
  X,
  Radio,
  Disc3,
  Flame,
  Palette,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { NotificationItem, ActiveTab, WorkspaceNotificationPreferences } from "../types";
import { api } from "../services/api";

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId?: string;
  onNavigateTab: (tab: ActiveTab, entityId?: string) => void;
  onOpenAuth?: (mode: "login" | "signup") => void;
}

const PREFERENCE_ROWS: Array<{
  key: keyof WorkspaceNotificationPreferences;
  label: string;
  description: string;
}> = [
  {
    key: "clarificationAlerts",
    label: "Brief clarifications",
    description: "Notify when Studio Production requests extra details or assets.",
  },
  {
    key: "reviewReadyAlerts",
    label: "Proofs ready for review",
    description: "Alert when deliverables pass internal QC and enter Client Review.",
  },
  {
    key: "revisionAlerts",
    label: "Revision cycle updates",
    description: "Track revision handoffs and updated proof submissions.",
  },
  {
    key: "deliveryAlerts",
    label: "Final deliverables",
    description: "Alert when master files are finalized into your Workspace Library.",
  },
  {
    key: "blockedAlerts",
    label: "On-hold / blocked alerts",
    description: "Surface operational holds requiring client or studio dependency clearance.",
  },
  {
    key: "lifecycleUpdates",
    label: "Production lifecycle updates",
    description: "General stage changes, studio notes, and Creative Radar reminders.",
  },
];

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  workspaceId,
  onNavigateTab,
  onOpenAuth,
}) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [showResolved, setShowResolved] = useState<boolean>(false);
  const [showPreferences, setShowPreferences] = useState<boolean>(false);
  const [preferences, setPreferences] = useState<WorkspaceNotificationPreferences | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  const loadNotifications = async () => {
    if (!workspaceId) return;
    try {
      setIsLoading(true);
      const res = await api.workflow.getNotifications(workspaceId);
      if (res.notifications) {
        setNotifications(res.notifications);
      }
    } catch (err) {
      console.error("Failed to load notifications", err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadPreferences = async () => {
    if (!workspaceId) return;
    try {
      setPrefsError(null);
      const res = await api.notifications.getPreferences(workspaceId);
      setPreferences(res.preferences);
    } catch (err: unknown) {
      setPrefsError(err instanceof Error ? err.message : "Failed to load preferences.");
    }
  };

  useEffect(() => {
    if (isOpen && workspaceId) {
      loadNotifications();
      loadPreferences();
    }
  }, [isOpen, workspaceId]);

  const handleTogglePreference = async (
    patch: Partial<WorkspaceNotificationPreferences>
  ) => {
    if (!workspaceId) return;
    setSavingPrefs(true);
    setPrefsError(null);
    try {
      const res = await api.notifications.updatePreferences(workspaceId, patch);
      setPreferences(res.preferences);
    } catch (err: unknown) {
      setPrefsError(err instanceof Error ? err.message : "Failed to update notification preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleMarkRead = async (notifId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!workspaceId) return;
    try {
      await api.workflow.markNotificationRead(workspaceId, notifId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
      );
    } catch (err) {
      console.error("Failed to mark read", err);
    }
  };

  const handleResolve = async (notifId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!workspaceId) return;
    try {
      await api.workflow.markNotificationResolved(workspaceId, notifId);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notifId
            ? { ...n, resolved: true, read: true, resolvedAt: new Date().toISOString() }
            : n
        )
      );
    } catch (err) {
      console.error("Failed to resolve notification", err);
    }
  };

  const handleMarkAllRead = async () => {
    if (!workspaceId) return;
    try {
      await api.workflow.markAllNotificationsRead(workspaceId);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error("Failed to mark all read", err);
    }
  };

  const handleDismissAll = async () => {
    if (!workspaceId) return;
    try {
      await api.workflow.dismissAllNotifications(workspaceId);
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, resolved: true, read: true, resolvedAt: new Date().toISOString() }))
      );
    } catch (err) {
      console.error("Failed to dismiss all", err);
    }
  };

  const handleActionClick = (notif: NotificationItem) => {
    handleMarkRead(notif.id);
    onClose();

    if (notif.actionTab && (notif.actionTab as string) !== "studio") {
      if ((notif.actionTab as string) === "my-work") {
        onNavigateTab("command-center", "my-work" as any);
      } else {
        onNavigateTab(notif.actionTab, notif.entityId);
      }
    } else {
      switch (notif.category) {
        case "radar":
          onNavigateTab("command-center", "home" as any);
          break;
        case "approval":
        case "studio":
          onNavigateTab("command-center", "my-work" as any);
          break;
        case "release":
          onNavigateTab("command-center", "music" as any);
          break;
        case "campaign":
          onNavigateTab("command-center", "brand" as any);
          break;
        case "task":
        case "workflow":
          onNavigateTab("command-center", "projects" as any);
          break;
        default:
          onNavigateTab("command-center");
      }
    }
  };

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (!showResolved && n.resolved) return false;
      if (showResolved && !n.resolved) return false;
      if (filterCategory !== "all" && n.category !== filterCategory) return false;
      return true;
    });
  }, [notifications, filterCategory, showResolved]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read && !n.resolved).length,
    [notifications]
  );

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "radar":
        return <Radio className="w-4 h-4 text-rose-500" />;
      case "approval":
        return <ShieldCheck className="w-4 h-4 text-purple-500" />;
      case "studio":
        return <Palette className="w-4 h-4 text-blue-500" />;
      case "release":
        return <Disc3 className="w-4 h-4 text-emerald-500" />;
      case "campaign":
        return <Flame className="w-4 h-4 text-amber-500" />;
      case "task":
        return <CheckCircle2 className="w-4 h-4 text-cyan-500" />;
      default:
        return <Sparkles className="w-4 h-4 text-[var(--bento-muted)]" />;
    }
  };

  const getSeverityBadge = (severity?: string) => {
    switch (severity) {
      case "critical":
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30">
            CRITICAL
          </span>
        );
      case "warning":
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            ACTION NEEDED
          </span>
        );
      case "success":
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            COMPLETED
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
            INFO
          </span>
        );
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="notification-center-backdrop"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in"
      onClick={onClose}
    >
      <div
        id="notification-center-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notif-modal-title"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl bg-[var(--bento-card)] border border-[var(--bento-border)] shadow-2xl overflow-hidden text-[var(--bento-text)] text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-[var(--bento-border)] flex items-center justify-between bg-[var(--bento-elevated)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--accent-light)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-pill-text)]">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="notif-modal-title" className="text-base sm:text-lg font-bold tracking-tight text-[var(--bento-text)]">
                  Workspace Notifications
                </h2>
                {workspaceId && unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums bg-theme-accent text-white">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--bento-muted)] mt-0.5">
                {workspaceId
                  ? "Production updates, brief clarifications, creative reviews, and approvals."
                  : "Notifications are scoped to your signed-in KeedoHub workspace."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {workspaceId && (
              <>
                <button
                  type="button"
                  onClick={() => setShowPreferences((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    showPreferences
                      ? "bg-theme-accent text-white border-transparent"
                      : "bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)] border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                  title="Notification preferences"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Preferences</span>
                </button>
                <button
                  id="notif-refresh-btn"
                  type="button"
                  onClick={loadNotifications}
                  disabled={isLoading}
                  className="p-2 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
                  title="Refresh notifications"
                  aria-label="Refresh notifications"
                >
                  <RotateCcw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
                </button>
              </>
            )}
            <button
              id="notif-close-btn"
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
              title="Close (Esc)"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!workspaceId ? (
          <div className="p-8 sm:p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center mx-auto text-[var(--accent-pill-text)]">
              <Bell className="w-5 h-5" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                Sign in to view workspace notifications
              </h3>
              <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
                KeedoHub keeps production reviews, brief responses, and project reminders private to your artist or business workspace.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth?.("login");
                }}
                className="px-4 py-2.5 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth?.("signup");
                }}
                className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] text-xs font-semibold cursor-pointer"
              >
                Create workspace
              </button>
            </div>
          </div>
        ) : showPreferences ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Operational Notification Preferences</h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Control which production lifecycle alerts appear for this workspace.
              </p>
            </div>

            {prefsError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                {prefsError}
              </div>
            )}

            {preferences ? (
              <div className="space-y-2">
                {PREFERENCE_ROWS.map((row) => {
                  const enabled = Boolean(preferences[row.key]);
                  return (
                    <label
                      key={row.key}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-bold text-[var(--bento-text)]">{row.label}</p>
                        <p className="text-[11px] text-[var(--bento-muted)] mt-0.5">{row.description}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={enabled}
                        disabled={savingPrefs}
                        onChange={(e) => handleTogglePreference({ [row.key]: e.target.checked })}
                        className="h-4 w-4 accent-[var(--accent-color)] cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[var(--bento-muted)] py-6 text-center">Loading preferences...</p>
            )}
          </div>
        ) : (
          <>
            {/* Filter & Action Toolbar */}
            <div className="px-5 py-3 border-b border-[var(--bento-border)] bg-[var(--bento-bg)] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none text-xs">
                {[
                  { id: "all", label: "All Events" },
                  { id: "radar", label: "Radar" },
                  { id: "approval", label: "Approvals" },
                  { id: "studio", label: "Studio" },
                  { id: "release", label: "Releases" },
                  { id: "campaign", label: "Campaigns" },
                  { id: "task", label: "Tasks" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterCategory(tab.id)}
                    className={`px-3 py-1.5 rounded-xl font-medium transition-all whitespace-nowrap cursor-pointer ${
                      filterCategory === tab.id
                        ? "bg-theme-accent text-white font-bold shadow-sm"
                        : "bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-[var(--bento-border)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowResolved(!showResolved)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    showResolved
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35"
                      : "bg-[var(--bento-card)] text-[var(--bento-muted)] border-[var(--bento-border)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {showResolved ? "Showing Resolved" : "Active Only"}
                </button>

                {!showResolved && (
                  <>
                    <button
                      id="notif-mark-all-read-btn"
                      type="button"
                      onClick={handleMarkAllRead}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
                      title="Mark all active notifications as read"
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-blue-500" />
                      <span className="hidden sm:inline">Mark All Read</span>
                    </button>
                    <button
                      id="notif-dismiss-all-btn"
                      type="button"
                      onClick={handleDismissAll}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-xs text-[var(--bento-muted)] hover:text-red-500 transition-colors cursor-pointer"
                      title="Dismiss all active notifications"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Dismiss All</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Notification List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 scrollbar-thin">
              {isLoading ? (
                <div className="py-16 text-center text-[var(--bento-muted)]">
                  <div className="w-8 h-8 rounded-full border-2 border-[var(--accent-color)] border-t-transparent animate-spin mx-auto mb-3" />
                  <p className="text-xs">Synchronizing workspace signals...</p>
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="py-16 text-center text-[var(--bento-muted)]">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center mx-auto mb-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  </div>
                  <h3 className="text-sm font-bold text-[var(--bento-text)]">
                    {showResolved ? "No resolved notifications" : "All Caught Up"}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] mt-1 max-w-sm mx-auto">
                    {showResolved
                      ? "Completed and auto-resolved notifications appear here for reference."
                      : "Zero unread alerts across your projects, requests, and studio deliverables."}
                  </p>
                </div>
              ) : (
                filteredNotifications.map((item) => {
                  const ts = item.timestamp || (item as any).createdAt || Date.now();
                  return (
                    <div
                      key={item.id}
                      id={`notif-card-${item.id}`}
                      onClick={() => handleActionClick(item)}
                      className={`group relative p-4 rounded-2xl border transition-all cursor-pointer ${
                        !item.read
                          ? "bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border-[var(--accent-border)] shadow-xs"
                          : "bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] border-[var(--bento-border)]"
                      }`}
                    >
                      {!item.read && (
                        <span className="absolute top-4 right-4 w-2 h-2 rounded-full bg-[var(--accent-color)]" />
                      )}

                      <div className="flex items-start gap-3.5">
                        <div className="p-2.5 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] shrink-0 mt-0.5">
                          {getCategoryIcon(item.category)}
                        </div>

                        <div className="flex-1 min-w-0 pr-6">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="text-xs font-bold text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors">
                              {item.title}
                            </span>
                            {getSeverityBadge(item.severity)}
                            {item.resolved && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                                RESOLVED
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2">
                            {item.message}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 mt-2.5 pt-2 border-t border-[var(--bento-border)] text-[11px] text-[var(--bento-subtle)]">
                            <div className="flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3" />
                              <span>{new Date(ts).toLocaleString()}</span>
                            </div>

                            {item.entityTitle && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--bento-card)] text-[var(--bento-muted)] border border-[var(--bento-border)] text-[10px] font-mono truncate max-w-[200px]">
                                {item.entityType?.toUpperCase()}: {item.entityTitle}
                              </span>
                            )}

                            <div className="ml-auto flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleResolve(item.id);
                                }}
                                className="px-2 py-1 rounded-lg bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[10px] font-medium text-[var(--bento-muted)] hover:text-emerald-500 transition-colors cursor-pointer"
                                title="Resolve notification"
                              >
                                Resolve
                              </button>

                              <span className="flex items-center gap-1 font-bold text-[var(--accent-pill-text)] group-hover:translate-x-0.5 transition-transform text-[11px]">
                                {item.actionLabel || "Inspect Item"}
                                <ChevronRight className="w-3.5 h-3.5" />
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="p-3.5 border-t border-[var(--bento-border)] bg-[var(--bento-elevated)] flex items-center justify-between text-xs text-[var(--bento-muted)] shrink-0">
              <span>Synced with your workspace requests, projects, and deliverables</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateTab("command-center", "my-work" as any);
                }}
                className="text-[var(--accent-pill-text)] hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>Open My Work</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
