import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Bell,
  CheckCircle2,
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
  FileText,
  CreditCard,
  LifeBuoy,
  ArrowLeft,
  AlertCircle,
} from "lucide-react";
import {
  NotificationItem,
  AdminNotificationItem,
  ActiveTab,
  WorkspaceNotificationPreferences,
} from "../types";
import { api } from "../services/api";

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: "workspace" | "admin";
  workspaceId?: string;
  onNavigateTab?: (tab: ActiveTab | string, sectionOrEntityId?: string) => void;
  onAdminNavigate?: (targetTab: string, jobId?: string, workspaceId?: string) => void;
  onOpenAuth?: (mode: "login" | "signup") => void;
  onUnreadCountChange?: (count: number) => void;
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
    description: "Surface operational holds requiring client or studio action.",
  },
  {
    key: "lifecycleUpdates",
    label: "Workspace & document updates",
    description: "Document request approvals, stage updates, and studio notes.",
  },
];

function formatRelativeTime(value: string | number | undefined): string {
  if (!value) return "now";
  const ms = typeof value === "number" ? value : new Date(value).getTime();
  if (!Number.isFinite(ms)) return "now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatCategoryLabel(category?: string): string {
  switch (category) {
    case "approval":
      return "Review";
    case "studio":
    case "production":
      return "Studio";
    case "release":
      return "Release";
    case "documents":
      return "Documents";
    case "support":
      return "Support";
    case "billing":
      return "Billing";
    case "security":
      return "Security";
    case "campaign":
    case "brand":
      return "Brand";
    case "radar":
      return "Attention";
    default:
      return "Workspace";
  }
}

function getCategoryIcon(category?: string, severity?: string) {
  if (severity === "critical") {
    return <Radio className="w-4 h-4 text-red-500 shrink-0" />;
  }
  switch (category) {
    case "radar":
      return <Radio className="w-4 h-4 text-rose-500 shrink-0" />;
    case "approval":
      return <ShieldCheck className="w-4 h-4 text-violet-500 shrink-0" />;
    case "studio":
    case "production":
      return <Palette className="w-4 h-4 text-blue-500 shrink-0" />;
    case "release":
      return <Disc3 className="w-4 h-4 text-emerald-500 shrink-0" />;
    case "documents":
      return <FileText className="w-4 h-4 text-amber-500 shrink-0" />;
    case "support":
      return <LifeBuoy className="w-4 h-4 text-cyan-500 shrink-0" />;
    case "billing":
      return <CreditCard className="w-4 h-4 text-amber-500 shrink-0" />;
    case "campaign":
    case "brand":
      return <Flame className="w-4 h-4 text-amber-500 shrink-0" />;
    case "task":
      return <CheckCircle2 className="w-4 h-4 text-cyan-500 shrink-0" />;
    default:
      return <Sparkles className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />;
  }
}

function getNotifTimeMs(value: {
  timestamp?: string | number;
  createdAt?: string;
  updatedAt?: string;
}): number {
  const raw = value.timestamp ?? value.createdAt ?? value.updatedAt;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (typeof raw === "string" && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

function sortByRecent<
  T extends { timestamp?: string | number; createdAt?: string; updatedAt?: string }
>(items: T[]): T[] {
  return [...items].sort((a, b) => getNotifTimeMs(b) - getNotifTimeMs(a));
}

function emitNotificationsChanged(detail?: { count?: number; mode?: "workspace" | "admin" }) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("keedohub:notifications-changed", { detail }));
  }
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  mode = "workspace",
  workspaceId,
  onNavigateTab,
  onAdminNavigate,
  onOpenAuth,
  onUnreadCountChange,
}) => {
  const isAdminMode = mode === "admin";
  const [workspaceNotifs, setWorkspaceNotifs] = useState<NotificationItem[]>([]);
  const [adminNotifs, setAdminNotifs] = useState<AdminNotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [viewFilter, setViewFilter] = useState<"all" | "unread" | "done">("all");
  const [showPreferences, setShowPreferences] = useState(false);
  const [preferences, setPreferences] = useState<WorkspaceNotificationPreferences | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const activeFetchControllerRef = useRef<AbortController | null>(null);
  const silentPollControllerRef = useRef<AbortController | null>(null);
  const onUnreadCountChangeRef = useRef(onUnreadCountChange);
  onUnreadCountChangeRef.current = onUnreadCountChange;
  const showPreferencesRef = useRef(showPreferences);
  showPreferencesRef.current = showPreferences;
  const isLoadingRef = useRef(isLoading);
  isLoadingRef.current = isLoading;
  const workspaceNotifsRef = useRef(workspaceNotifs);
  workspaceNotifsRef.current = workspaceNotifs;
  const adminNotifsRef = useRef(adminNotifs);
  adminNotifsRef.current = adminNotifs;
  const requestSeqRef = useRef(0);

  useEffect(() => {
    setWorkspaceNotifs([]);
  }, [workspaceId]);

  const loadNotifications = useCallback(
    async (signal?: AbortSignal, options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        if (!silent) {
          setLoadError("You appear to be offline. Check your connection and retry.");
        }
        return;
      }

      const seq = silent ? requestSeqRef.current : ++requestSeqRef.current;

      if (isAdminMode) {
        try {
          if (!silent) {
            setIsLoading(true);
            setLoadError(null);
          }
          const res = await api.admin.notifications.list({ signal });
          if (!signal?.aborted) {
            const list = sortByRecent(res.notifications || []);
            setAdminNotifs(list);
            const nextUnread =
              typeof res.unreadCount === "number"
                ? res.unreadCount
                : list.filter((n) => !n.read).length;
            onUnreadCountChangeRef.current?.(nextUnread);
          }
        } catch (err) {
          if (signal?.aborted) return;
          const isAbort =
            (err instanceof DOMException && err.name === "AbortError") ||
            (err instanceof Error && err.name === "AbortError");
          const isTransientNetwork = err instanceof TypeError;
          if (!isAbort && !silent) {
            if (isTransientNetwork) {
              setLoadError("Connection temporarily interrupted. Click refresh to reload.");
            } else {
              console.warn("[Notifications] Unable to load admin notifications:", err);
              setLoadError("Unable to reach notifications right now.");
            }
          }
        } finally {
          if (!silent && requestSeqRef.current === seq) {
            setIsLoading(false);
          }
        }
        return;
      }

      if (!workspaceId) return;
      try {
        if (!silent) {
          setIsLoading(true);
          setLoadError(null);
        }
        const res = await api.workflow.getNotifications(workspaceId, undefined, { signal });
        if (!signal?.aborted) {
          const list = sortByRecent(res.notifications || []);
          setWorkspaceNotifs(list);
          const nextUnread =
            typeof res.unreadCount === "number"
              ? res.unreadCount
              : list.filter((n) => !n.read && !n.resolved).length;
          onUnreadCountChangeRef.current?.(nextUnread);
        }
      } catch (err) {
        if (signal?.aborted) return;
        const isAbort =
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError");
        const isTransientNetwork = err instanceof TypeError;
        if (!isAbort && !silent) {
          if (isTransientNetwork) {
            setLoadError("Connection temporarily interrupted. Click refresh to reload.");
          } else {
            console.warn("[Notifications] Unable to load workspace notifications:", err);
            setLoadError("Unable to reach notifications right now.");
          }
        }
      } finally {
        if (!silent && requestSeqRef.current === seq) {
          setIsLoading(false);
        }
      }
    },
    [isAdminMode, workspaceId]
  );

  const loadPreferences = useCallback(async (signal?: AbortSignal) => {
    if (isAdminMode || !workspaceId) return;
    try {
      setPrefsError(null);
      const res = await api.notifications.getPreferences(workspaceId, { signal });
      if (!signal?.aborted) {
        setPreferences(res.preferences);
      }
    } catch (err: unknown) {
      if (signal?.aborted) return;
      const isAbort =
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError");
      if (!isAbort) {
        setPrefsError(err instanceof Error ? err.message : "Failed to load preferences.");
      }
    }
  }, [isAdminMode, workspaceId]);

  useEffect(() => {
    if (!isAdminMode && !workspaceId) {
      setWorkspaceNotifs([]);
      setIsLoading(false);
      return;
    }

    if (!isOpen) {
      setShowPreferences(false);
      activeFetchControllerRef.current?.abort();
      silentPollControllerRef.current?.abort();

      // Warm notification cache silently so opening the modal renders immediately without clicking Refresh.
      const warmController = new AbortController();
      silentPollControllerRef.current = warmController;
      void loadNotifications(warmController.signal, { silent: true });

      const onChanged = () => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        silentPollControllerRef.current?.abort();
        const nextController = new AbortController();
        silentPollControllerRef.current = nextController;
        void loadNotifications(nextController.signal, { silent: true });
      };
      window.addEventListener("keedohub:notifications-changed", onChanged);
      return () => {
        warmController.abort();
        silentPollControllerRef.current?.abort();
        window.removeEventListener("keedohub:notifications-changed", onChanged);
      };
    }

    const controller = new AbortController();
    activeFetchControllerRef.current = controller;
    const hasWarmItems = isAdminMode
      ? adminNotifsRef.current.length > 0
      : workspaceNotifsRef.current.length > 0;
    void loadNotifications(controller.signal, { silent: hasWarmItems });

    const silentRefresh = () => {
      if (showPreferencesRef.current) return;
      if (isLoadingRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      silentPollControllerRef.current?.abort();
      const pollController = new AbortController();
      silentPollControllerRef.current = pollController;
      void loadNotifications(pollController.signal, { silent: true });
    };
    const timer = setInterval(silentRefresh, 10000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") silentRefresh();
    };
    window.addEventListener("focus", silentRefresh);
    window.addEventListener("keedohub:notifications-changed", silentRefresh);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      controller.abort();
      silentPollControllerRef.current?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", silentRefresh);
      window.removeEventListener("keedohub:notifications-changed", silentRefresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isOpen, isAdminMode, workspaceId, loadNotifications]);

  const handleManualRefresh = () => {
    if (isLoading) return;
    activeFetchControllerRef.current?.abort();
    silentPollControllerRef.current?.abort();
    const controller = new AbortController();
    activeFetchControllerRef.current = controller;
    if (showPreferences) {
      void loadPreferences(controller.signal);
    } else {
      void loadNotifications(controller.signal);
    }
  };

  const handleToggleShowPreferences = () => {
    setShowPreferences((prev) => {
      const next = !prev;
      if (next && !preferences) {
        void loadPreferences();
      }
      return next;
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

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

  const handleMarkWorkspaceRead = async (notifId: string) => {
    if (!workspaceId) return;
    activeFetchControllerRef.current?.abort();
    const prevSnapshot = workspaceNotifs;
    const nextList = workspaceNotifs.map((n) => (n.id === notifId ? { ...n, read: true } : n));
    const nextCount = nextList.filter((n) => !n.read && !n.resolved).length;
    setWorkspaceNotifs(nextList);
    onUnreadCountChange?.(nextCount);
    emitNotificationsChanged({ count: nextCount, mode: "workspace" });
    try {
      await api.workflow.markNotificationRead(workspaceId, notifId);
      emitNotificationsChanged({ count: nextCount, mode: "workspace" });
    } catch (err) {
      setWorkspaceNotifs(prevSnapshot);
      const prevCount = prevSnapshot.filter((n) => !n.read && !n.resolved).length;
      onUnreadCountChange?.(prevCount);
      emitNotificationsChanged({ count: prevCount, mode: "workspace" });
      console.error("Failed to mark read", err);
    }
  };

  const handleResolveWorkspace = async (notifId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!workspaceId) return;
    activeFetchControllerRef.current?.abort();
    const prevSnapshot = workspaceNotifs;
    const resolvedAt = new Date().toISOString();
    const nextList = workspaceNotifs.map((n) =>
      n.id === notifId ? { ...n, resolved: true, read: true, resolvedAt } : n
    );
    const nextCount = nextList.filter((n) => !n.read && !n.resolved).length;
    setWorkspaceNotifs(nextList);
    onUnreadCountChange?.(nextCount);
    emitNotificationsChanged({ count: nextCount, mode: "workspace" });
    try {
      await api.workflow.markNotificationResolved(workspaceId, notifId);
      emitNotificationsChanged({ count: nextCount, mode: "workspace" });
    } catch (err) {
      setWorkspaceNotifs(prevSnapshot);
      const prevCount = prevSnapshot.filter((n) => !n.read && !n.resolved).length;
      onUnreadCountChange?.(prevCount);
      emitNotificationsChanged({ count: prevCount, mode: "workspace" });
      console.error("Failed to resolve notification", err);
    }
  };

  const handleMarkAllRead = async () => {
    activeFetchControllerRef.current?.abort();
    if (isAdminMode) {
      const prevSnapshot = adminNotifs;
      setAdminNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
      onUnreadCountChange?.(0);
      emitNotificationsChanged({ count: 0, mode: "admin" });
      try {
        await api.admin.notifications.markRead({ all: true });
        emitNotificationsChanged({ count: 0, mode: "admin" });
      } catch (err) {
        setAdminNotifs(prevSnapshot);
        const prevCount = prevSnapshot.filter((n) => !n.read).length;
        onUnreadCountChange?.(prevCount);
        emitNotificationsChanged({ count: prevCount, mode: "admin" });
        console.error("Failed to mark admin notifications read", err);
      }
      return;
    }

    if (!workspaceId) return;
    const prevSnapshot = workspaceNotifs;
    setWorkspaceNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
    onUnreadCountChange?.(0);
    emitNotificationsChanged({ count: 0, mode: "workspace" });
    try {
      await api.workflow.markAllNotificationsRead(workspaceId);
      emitNotificationsChanged({ count: 0, mode: "workspace" });
    } catch (err) {
      setWorkspaceNotifs(prevSnapshot);
      const prevCount = prevSnapshot.filter((n) => !n.read && !n.resolved).length;
      onUnreadCountChange?.(prevCount);
      emitNotificationsChanged({ count: prevCount, mode: "workspace" });
      console.error("Failed to mark all read", err);
    }
  };

  const handleDismissAll = async () => {
    if (isAdminMode || !workspaceId) return;
    activeFetchControllerRef.current?.abort();
    const prevSnapshot = workspaceNotifs;
    const resolvedAt = new Date().toISOString();
    setWorkspaceNotifs((prev) =>
      prev.map((n) => ({
        ...n,
        resolved: true,
        read: true,
        resolvedAt: n.resolvedAt || resolvedAt,
      }))
    );
    onUnreadCountChange?.(0);
    emitNotificationsChanged({ count: 0, mode: "workspace" });
    try {
      await api.workflow.dismissAllNotifications(workspaceId);
      emitNotificationsChanged({ count: 0, mode: "workspace" });
    } catch (err) {
      setWorkspaceNotifs(prevSnapshot);
      const prevCount = prevSnapshot.filter((n) => !n.read && !n.resolved).length;
      onUnreadCountChange?.(prevCount);
      emitNotificationsChanged({ count: prevCount, mode: "workspace" });
      console.error("Failed to dismiss all", err);
    }
  };

  const handleWorkspaceItemClick = (notif: NotificationItem) => {
    void handleMarkWorkspaceRead(notif.id);
    onClose();
    if (!onNavigateTab) return;

    const rawTab = String(notif.actionTab || "").replace(/^\/+/, "");
    switch (rawTab) {
      case "overview":
      case "creative-radar":
        onNavigateTab("command-center", "home");
        break;
      case "my-work":
        onNavigateTab("command-center", "my-work");
        break;
      case "review":
        onNavigateTab("command-center", "review");
        break;
      case "projects":
      case "project-console":
      case "workflow":
        onNavigateTab("command-center", "projects");
        break;
      case "library":
      case "resource-vault":
        onNavigateTab("command-center", "library");
        break;
      case "requests":
      case "studio":
        onNavigateTab("command-center", "requests");
        break;
      case "documents":
        onNavigateTab("command-center", "documents");
        break;
      case "releases":
      case "music":
      case "artist-os":
        onNavigateTab("command-center", "releases");
        break;
      case "brand":
      case "brand-os":
      case "brand-profile":
        onNavigateTab("command-center", "brand-profile");
        break;
      case "membership":
        onNavigateTab("command-center", "membership");
        break;
      case "visual-identity":
      case "brand-dna":
        onNavigateTab("command-center", "visual-identity");
        break;
      case "profile":
      case "artist-dna":
        onNavigateTab("command-center", "profile");
        break;
      case "creative-department":
        onNavigateTab("command-center", "creative-department");
        break;
      default:
        if (notif.category === "approval") {
          onNavigateTab("command-center", "review");
        } else if (notif.category === "studio" || notif.category === "production") {
          onNavigateTab("command-center", "requests");
        } else if (notif.category === "release") {
          onNavigateTab("command-center", "releases");
        } else if (notif.category === "documents") {
          onNavigateTab("command-center", "documents");
        } else if (notif.category === "billing") {
          onNavigateTab("command-center", "membership");
        } else if (notif.category === "brand" || notif.category === "campaign") {
          onNavigateTab("command-center", "brand-profile");
        } else {
          onNavigateTab("command-center", "home");
        }
    }
  };

  const handleAdminItemClick = (item: AdminNotificationItem) => {
    if (!item.read) {
      const prevSnapshot = adminNotifs;
      const nextList = adminNotifs.map((n) => (n.id === item.id ? { ...n, read: true } : n));
      const nextCount = nextList.filter((n) => !n.read).length;
      setAdminNotifs(nextList);
      onUnreadCountChange?.(nextCount);
      emitNotificationsChanged({ count: nextCount, mode: "admin" });
      void api.admin.notifications
        .markRead({ ids: [item.id] })
        .then(() => {
          emitNotificationsChanged({ count: nextCount, mode: "admin" });
        })
        .catch(() => {
          setAdminNotifs(prevSnapshot);
          const prevCount = prevSnapshot.filter((n) => !n.read).length;
          onUnreadCountChange?.(prevCount);
          emitNotificationsChanged({ count: prevCount, mode: "admin" });
        });
    }
    onClose();
    onAdminNavigate?.(item.targetTab, item.jobId, item.workspaceId);
  };

  const visibleWorkspaceNotifs = useMemo(() => {
    return sortByRecent(
      workspaceNotifs.filter((n) => {
        if (viewFilter === "done") return Boolean(n.resolved);
        if (n.resolved) return false;
        if (viewFilter === "unread") return !n.read;
        return true;
      })
    );
  }, [workspaceNotifs, viewFilter]);

  const visibleAdminNotifs = useMemo(() => {
    const filtered = viewFilter === "unread" ? adminNotifs.filter((n) => !n.read) : adminNotifs;
    return sortByRecent(filtered);
  }, [adminNotifs, viewFilter]);

  const unreadCount = useMemo(() => {
    if (isAdminMode) return adminNotifs.filter((n) => !n.read).length;
    return workspaceNotifs.filter((n) => !n.read && !n.resolved).length;
  }, [isAdminMode, adminNotifs, workspaceNotifs]);

  const activeTotalCount = useMemo(() => {
    if (isAdminMode) return adminNotifs.length;
    return workspaceNotifs.filter((n) => !n.resolved).length;
  }, [isAdminMode, adminNotifs, workspaceNotifs]);

  if (!isOpen) return null;

  const isSignedOutWorkspace = !isAdminMode && !workspaceId;

  return (
    <div
      id="notification-center-backdrop"
      className="fixed inset-0 z-50 bg-black/35 sm:bg-black/20 flex items-start justify-center sm:justify-end pt-14 sm:pt-[62px] px-2.5 sm:pr-5 pb-3"
      onClick={onClose}
    >
      <div
        id="notification-center-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notif-modal-title"
        className="w-full max-w-[380px] max-h-[min(72vh,460px)] flex flex-col rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] shadow-xl overflow-hidden text-[var(--bento-text)] text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Slim Header */}
        <div className="px-3.5 py-2.5 border-b border-[var(--bento-border)] flex items-center justify-between gap-2 bg-[var(--bento-elevated)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {showPreferences && (
              <button
                type="button"
                onClick={() => setShowPreferences(false)}
                className="p-1 rounded-md text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)] transition-colors cursor-pointer"
                aria-label="Back to notifications"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
            <h2
              id="notif-modal-title"
              className="text-sm font-bold tracking-tight text-[var(--bento-text)] truncate"
            >
              {showPreferences
                ? "Alert Preferences"
                : isAdminMode
                ? "Admin Alerts"
                : "Notifications"}
            </h2>
            {!showPreferences && (isAdminMode || workspaceId) && unreadCount > 0 && (
              <span className="text-[11px] font-medium tabular-nums text-[var(--bento-muted)] shrink-0">
                · {unreadCount} unread
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(isAdminMode || workspaceId) && (
              <>
                {!isAdminMode && (
                  <button
                    type="button"
                    onClick={handleToggleShowPreferences}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      showPreferences
                        ? "bg-theme-accent text-white"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                    }`}
                    title="Notification preferences"
                    aria-label="Notification preferences"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  id="notif-refresh-btn"
                  type="button"
                  onClick={handleManualRefresh}
                  disabled={isLoading}
                  className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)] transition-colors cursor-pointer"
                  title="Refresh notifications"
                  aria-label="Refresh notifications"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                </button>
              </>
            )}
            <button
              id="notif-close-btn"
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)] transition-colors cursor-pointer"
              title="Close (Esc)"
              aria-label="Close notifications"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {isSignedOutWorkspace ? (
          <div className="p-5 text-center space-y-3">
            <Bell className="w-5 h-5 text-[var(--accent-pill-text)] mx-auto" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                Sign in for workspace alerts
              </h3>
              <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
                Reviews, document updates, and deliveries appear here once signed in.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth?.("login");
                }}
                className="px-3.5 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth?.("signup");
                }}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Create workspace
              </button>
            </div>
          </div>
        ) : showPreferences ? (
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--bento-border)]">
            {prefsError && (
              <div className="px-3.5 py-2 text-xs text-red-500 bg-red-500/10">{prefsError}</div>
            )}
            {preferences ? (
              PREFERENCE_ROWS.map((row) => (
                <label
                  key={row.key}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-[var(--bento-elevated)]/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--bento-text)]">{row.label}</p>
                    <p className="text-[11px] text-[var(--bento-muted)] leading-snug mt-0.5">
                      {row.description}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(preferences[row.key])}
                    disabled={savingPrefs}
                    onChange={(e) => handleTogglePreference({ [row.key]: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent-color)] cursor-pointer shrink-0"
                  />
                </label>
              ))
            ) : (
              <p className="text-xs text-[var(--bento-muted)] py-8 text-center">
                Loading preferences...
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Single-Row Toolbar */}
            <div className="px-3 py-1.5 border-b border-[var(--bento-border)] bg-[var(--bento-bg)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-0.5 bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-lg p-0.5 text-[11px]">
                {(
                  isAdminMode
                    ? [
                        { id: "all" as const, label: "All" },
                        { id: "unread" as const, label: "Unread" },
                      ]
                    : [
                        { id: "all" as const, label: "All" },
                        { id: "unread" as const, label: "Unread" },
                        { id: "done" as const, label: "Done" },
                      ]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      viewFilter === tab.id
                        ? "bg-theme-accent text-white font-semibold"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {viewFilter !== "done" && (
                <div className="flex items-center gap-2 shrink-0">
                  {unreadCount > 0 && (
                    <button
                      id="notif-mark-all-read-btn"
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckCheck className="w-3 h-3 text-blue-500" />
                      <span>Mark read</span>
                    </button>
                  )}
                  {!isAdminMode && activeTotalCount > 0 && (
                    <button
                      id="notif-dismiss-all-btn"
                      type="button"
                      onClick={() => void handleDismissAll()}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] font-medium text-[var(--bento-muted)] hover:text-red-500 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Compact Notification Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--bento-border)] scrollbar-thin">
              {isLoading ? (
                <div className="py-10 text-center text-[var(--bento-muted)]">
                  <div className="w-5 h-5 rounded-full border-2 border-[var(--accent-color)] border-t-transparent animate-spin mx-auto mb-2" />
                  <p className="text-xs">Loading...</p>
                </div>
              ) : loadError ? (
                <div className="py-10 px-4 text-center space-y-2.5 text-[var(--bento-muted)]">
                  <AlertCircle className="w-5 h-5 text-amber-400 mx-auto" />
                  <p className="text-xs font-semibold text-[var(--bento-text)]">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => void loadNotifications()}
                    className="px-3 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : isAdminMode ? (
                visibleAdminNotifs.length === 0 ? (
                  <div className="py-10 px-4 text-center text-[var(--bento-muted)]">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto mb-1.5" />
                    <p className="text-xs font-semibold text-[var(--bento-text)]">
                      {viewFilter === "unread" ? "No unread alerts" : "Queues clear"}
                    </p>
                    <p className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                      Real-time operations alerts appear automatically when work needs attention.
                    </p>
                  </div>
                ) : (
                  visibleAdminNotifs.map((item) => (
                    <div
                      key={item.id}
                      id={`notif-card-${item.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleAdminItemClick(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleAdminItemClick(item);
                        }
                      }}
                      className={`group px-3.5 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                        !item.read
                          ? "bg-[var(--bento-elevated)]/70 hover:bg-[var(--bento-card-hover)]"
                          : "hover:bg-[var(--bento-elevated)]/40"
                      }`}
                    >
                      <div className="mt-0.5">{getCategoryIcon(item.category, item.severity)}</div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`text-xs leading-snug truncate group-hover:text-[var(--accent-pill-text)] transition-colors ${
                              !item.read
                                ? "font-semibold text-[var(--bento-text)]"
                                : "font-medium text-[var(--bento-muted)]"
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="text-[11px] tabular-nums text-[var(--bento-subtle)] shrink-0">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>

                        <p className="text-[11.5px] text-[var(--bento-muted)] leading-snug line-clamp-2 mt-0.5">
                          {item.message}
                        </p>

                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-[var(--bento-subtle)]">
                          <span className="truncate">
                            {item.workspaceName ? `${item.workspaceName} · ` : ""}
                            {formatCategoryLabel(item.category)}
                            {item.severity === "critical" ? " · Urgent" : ""}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--accent-pill-text)] shrink-0">
                            {item.actionLabel}
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : visibleWorkspaceNotifs.length === 0 ? (
                <div className="py-10 px-4 text-center text-[var(--bento-muted)]">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto mb-1.5" />
                  <p className="text-xs font-semibold text-[var(--bento-text)]">
                    {viewFilter === "done"
                      ? "No completed alerts"
                      : viewFilter === "unread"
                      ? "No unread notifications"
                      : "All caught up"}
                  </p>
                  <p className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                    {viewFilter === "done"
                      ? "Resolved alerts appear here."
                      : "Updates from Studio, Documents, and Releases appear here."}
                  </p>
                </div>
              ) : (
                visibleWorkspaceNotifs.map((item) => {
                  const ts = item.timestamp || item.createdAt;
                  return (
                    <div
                      key={item.id}
                      id={`notif-card-${item.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleWorkspaceItemClick(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleWorkspaceItemClick(item);
                        }
                      }}
                      className={`group px-3.5 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                        !item.read
                          ? "bg-[var(--bento-elevated)]/70 hover:bg-[var(--bento-card-hover)]"
                          : "hover:bg-[var(--bento-elevated)]/40"
                      }`}
                    >
                      <div className="mt-0.5">{getCategoryIcon(item.category, item.severity)}</div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`text-xs leading-snug truncate group-hover:text-[var(--accent-pill-text)] transition-colors ${
                              !item.read
                                ? "font-semibold text-[var(--bento-text)]"
                                : "font-medium text-[var(--bento-muted)]"
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="text-[11px] tabular-nums text-[var(--bento-subtle)] shrink-0">
                            {formatRelativeTime(ts)}
                          </span>
                        </div>

                        <p className="text-[11.5px] text-[var(--bento-muted)] leading-snug line-clamp-2 mt-0.5">
                          {item.message}
                        </p>

                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px]">
                          <span className="text-[var(--bento-subtle)] truncate">
                            {formatCategoryLabel(item.category)}
                            {item.entityTitle ? ` · ${item.entityTitle}` : ""}
                          </span>

                          <div className="flex items-center gap-2 shrink-0">
                            {!item.resolved && (
                              <button
                                type="button"
                                onClick={(e) => void handleResolveWorkspace(item.id, e)}
                                className="text-[11px] font-medium text-[var(--bento-subtle)] hover:text-emerald-500 px-1 py-0.5 rounded hover:bg-[var(--bento-card)] transition-colors cursor-pointer"
                              >
                                Done
                              </button>
                            )}
                            <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--accent-pill-text)]">
                              {item.actionLabel || "Open"}
                              <ChevronRight className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Slim Footer */}
            <div className="px-3.5 py-2 border-t border-[var(--bento-border)] bg-[var(--bento-elevated)] flex items-center justify-between text-[11px] text-[var(--bento-muted)] shrink-0">
              <span className="tabular-nums">
                {activeTotalCount} {isAdminMode ? "live" : "active"}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (isAdminMode) {
                    onAdminNavigate?.("overview");
                  } else {
                    onNavigateTab?.("command-center", "my-work");
                  }
                }}
                className="text-[var(--accent-pill-text)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>{isAdminMode ? "Open Pulse" : "Open My Work"}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
