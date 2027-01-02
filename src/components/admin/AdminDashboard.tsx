import React, { Suspense, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookOpen,
  Briefcase,
  Boxes,
  Cpu,
  Flag,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { api } from "../../services/api";
import { subscribeToNotificationStream } from "../../services/notificationStream";
import { AdminOverviewStats, SystemAdminRole } from "../../types";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { AuthModal } from "../AuthModal";
import { KeedohubLogo } from "../KeedohubLogo";
import { NotificationCenterModal } from "../NotificationCenterModal";
import { ThemeSelectorModal } from "../ThemeSelectorModal";
import { AdminOverviewTab } from "./AdminOverviewTab";
import { AdminQuickJump } from "./AdminQuickJump";
import {
  AdminDomainId,
  AdminSubTab,
  SUB_TAB_PATH,
  buildAdminDomains,
  findDomainForTab,
  findItemForTab,
  resolveAdminPath,
  resolveAdminTarget,
  sanitizeTabForRole,
} from "./adminNavigation";
import { hasAdminAccess, hasFullAdminAccess, getEffectiveAdminRole } from "../../utils/adminAccess";
import { AdminPanelGridSkeleton, AuthHydrationSkeleton } from "../skeletons/ModuleSkeletons";
import { WorkspaceVectorScene } from "../workspace/WorkspaceVectorScene";
import type { KhMarketingSection } from "./marketing/KhMarketingStudio";

const UserManagementTab = lazyWithRetry(() =>
  import("./UserManagementTab").then((m) => ({ default: m.UserManagementTab }))
);
const WorkspaceManagementTab = lazyWithRetry(() =>
  import("./WorkspaceManagementTab").then((m) => ({ default: m.WorkspaceManagementTab }))
);
const PlatformActivityTab = lazyWithRetry(() =>
  import("./PlatformActivityTab").then((m) => ({ default: m.PlatformActivityTab }))
);
const SupportViewTab = lazyWithRetry(() =>
  import("./SupportViewTab").then((m) => ({ default: m.SupportViewTab }))
);
const SystemHealthTab = lazyWithRetry(() =>
  import("./SystemHealthTab").then((m) => ({ default: m.SystemHealthTab }))
);
const FeatureFlagsTab = lazyWithRetry(() =>
  import("./FeatureFlagsTab").then((m) => ({ default: m.FeatureFlagsTab }))
);
const PlatformSettingsTab = lazyWithRetry(() =>
  import("./PlatformSettingsTab").then((m) => ({ default: m.PlatformSettingsTab }))
);
const DocumentTemplateManagementTab = lazyWithRetry(() =>
  import("./DocumentTemplateManagementTab").then((m) => ({ default: m.DocumentTemplateManagementTab }))
);
const ProductionConfigTab = lazyWithRetry(() =>
  import("./ProductionConfigTab").then((m) => ({ default: m.ProductionConfigTab }))
);
const BillingAdminTab = lazyWithRetry(() =>
  import("./BillingAdminTab").then((m) => ({ default: m.BillingAdminTab }))
);
const ArtistArtworkAdminPanel = lazyWithRetry(() =>
  import("./ArtistArtworkAdminPanel").then((m) => ({ default: m.ArtistArtworkAdminPanel }))
);
const CoverArtEnginePanel = lazyWithRetry(() =>
  import("./CoverArtEnginePanel").then((m) => ({ default: m.CoverArtEnginePanel }))
);
const CmsAdminTab = lazyWithRetry(() =>
  import("./CmsAdminTab").then((m) => ({ default: m.CmsAdminTab }))
);
const HomepageExperienceTab = lazyWithRetry(() =>
  import("./HomepageExperienceTab").then((m) => ({ default: m.HomepageExperienceTab }))
);
const OutboxIntegrationsTab = lazyWithRetry(() =>
  import("./OutboxIntegrationsTab").then((m) => ({ default: m.OutboxIntegrationsTab }))
);
const EmailStudioPanel = lazyWithRetry(() =>
  import("./EmailStudioPanel").then((m) => ({ default: m.EmailStudioPanel }))
);
const SystemInventoryTab = lazyWithRetry(() =>
  import("./SystemInventoryTab").then((m) => ({ default: m.SystemInventoryTab }))
);
const LifecycleCommandTab = lazyWithRetry(() =>
  import("./LifecycleCommandTab").then((m) => ({ default: m.LifecycleCommandTab }))
);
const AdminGrowthDiscoveryTab = lazyWithRetry(() =>
  import("./AdminGrowthDiscoveryTab").then((m) => ({ default: m.AdminGrowthDiscoveryTab }))
);
const CultureGrowthStudio = lazyWithRetry(() =>
  import("./CultureGrowthStudio").then((m) => ({ default: m.CultureGrowthStudio }))
);
const AdminKhSessionsPanel = lazyWithRetry(() =>
  import("./AdminKhSessionsPanel").then((m) => ({ default: m.AdminKhSessionsPanel }))
);
const ProductIntelligencePanel = lazyWithRetry(() =>
  import("./ProductIntelligencePanel").then((m) => ({ default: m.ProductIntelligencePanel }))
);
const CharacterVisualStudioPanel = lazyWithRetry(() =>
  import("./CharacterVisualStudioPanel").then((m) => ({ default: m.CharacterVisualStudioPanel }))
);
const CreativeIdentityHub = lazyWithRetry(() =>
  import("./CreativeIdentityHub").then((m) => ({ default: m.CreativeIdentityHub }))
);
const LyricsStudioWorkbench = lazyWithRetry(() =>
  import("../studio/LyricsStudioWorkbench").then((m) => ({ default: m.LyricsStudioWorkbench }))
);
const KhMarketingStudio = lazyWithRetry(() =>
  import("./marketing/KhMarketingStudio").then((m) => ({ default: m.KhMarketingStudio }))
);
const OpsConsole = lazyWithRetry(() =>
  import("./OpsConsole").then((m) => ({ default: m.OpsConsole }))
);
const ReleasesDistributionView = lazyWithRetry(() =>
  import("./ReleasesDistributionView").then((m) => ({ default: m.ReleasesDistributionView }))
);
const ProductionDeliveryView = lazyWithRetry(() =>
  import("./ProductionDeliveryView").then((m) => ({ default: m.ProductionDeliveryView }))
);

export type { AdminSubTab, AdminDomainId };

interface AdminDashboardProps {
  onBackToApp?: () => void;
  onOpenPublicHome?: () => void;
}

const SegmentedSubNav: React.FC<{
  options: Array<{ id: AdminSubTab; label: string; icon: React.FC<{ className?: string }> }>;
  activeId: AdminSubTab;
  onSelect: (id: AdminSubTab) => void;
}> = ({ options, activeId, onSelect }) => (
  <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1">
    {options.map((item) => {
      const Icon = item.icon;
      const active = activeId === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => onSelect(item.id)}
          className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
            active
              ? "bg-theme-accent text-white font-semibold"
              : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          <span>{item.label}</span>
        </button>
      );
    })}
  </div>
);

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onBackToApp,
  onOpenPublicHome,
}) => {
  const { user, isLoading, isDemo, logout } = useAuth();
  const initialRoute = useMemo(
    () => (typeof window !== "undefined" ? resolveAdminPath(window.location.pathname) : { tab: "overview" as AdminSubTab }),
    []
  );

  const [activeSubTab, setActiveSubTabState] = useState<AdminSubTab>(initialRoute.tab);
  const [queueMode, setQueueMode] = useState<"jobs" | "requests">(initialRoute.queueView || "jobs");
  const [deliveryMode, setDeliveryMode] = useState<"review" | "deliveries" | "library">(
    initialRoute.deliveryView || "review"
  );
  const [pendingJobId, setPendingJobId] = useState<string | null>(null);
  const [contextWorkspaceId, setContextWorkspaceId] = useState<string | null>(null);
  const [contextSearch, setContextSearch] = useState<string | null>(null);
  const [artistContext, setArtistContext] = useState<{
    name: string;
    workspaceId?: string;
    email?: string;
  } | null>(null);

  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isQuickJumpOpen, setIsQuickJumpOpen] = useState(false);
  const { themeMode, toggleThemeMode, currentThemeConfig } = useTheme();
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isAdminNotifOpen, setIsAdminNotifOpen] = useState(false);
  const [adminUnreadCount, setAdminUnreadCount] = useState(0);
  const [dismissSandboxNotice, setDismissSandboxNotice] = useState(false);
  const [adminNotice, setAdminNotice] = useState<{
    msg: string;
    type?: "success" | "error" | "info";
  } | null>(null);

  const isMac = useMemo(
    () =>
      typeof navigator !== "undefined" &&
      /(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent || navigator.platform || ""),
    []
  );

  const effectiveRole: SystemAdminRole = getEffectiveAdminRole(user?.systemRole);
  const canAccessProduction = hasFullAdminAccess(effectiveRole);

  const notify = (msg: string, type?: "success" | "error" | "info") => {
    setAdminNotice({ msg, type: type === "error" || type === "success" ? type : "info" });
  };

  const navigateAdmin = (
    rawTab: string,
    opts?: {
      jobId?: string | null;
      workspaceId?: string | null;
      search?: string | null;
      releaseId?: string | null;
      queueView?: "jobs" | "requests";
      deliveryView?: "review" | "deliveries" | "library";
    }
  ) => {
    const resolved = resolveAdminTarget(rawTab);
    const safeTab = sanitizeTabForRole(resolved.tab, effectiveRole);
    if (opts?.queueView || resolved.queueView) setQueueMode(opts?.queueView || resolved.queueView!);
    if (opts?.deliveryView || resolved.deliveryView) setDeliveryMode(opts?.deliveryView || resolved.deliveryView!);
    if (opts?.jobId !== undefined) setPendingJobId(opts.jobId);
    if (opts?.workspaceId !== undefined) setContextWorkspaceId(opts.workspaceId);
    if (opts?.search !== undefined) setContextSearch(opts.search);

    setActiveSubTabState(safeTab);
    if (typeof window !== "undefined") {
      const target = "/admin/" + SUB_TAB_PATH[safeTab];
      if (window.location.pathname !== target) {
        window.history.pushState({ tab: "admin", sub: safeTab }, "", target);
      }
    }
  };

  useEffect(() => {
    const handlePop = (e: PopStateEvent) => {
      const raw = (e.state && e.state.sub) || window.location.pathname;
      const resolved =
        typeof raw === "string" && raw.startsWith("/admin")
          ? resolveAdminPath(raw)
          : resolveAdminTarget(String(raw || "overview"));
      const safe = sanitizeTabForRole(resolved.tab, effectiveRole);
      if (resolved.queueView) setQueueMode(resolved.queueView);
      if (resolved.deliveryView) setDeliveryMode(resolved.deliveryView);
      setActiveSubTabState(safe);
    };
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, [effectiveRole]);

  useEffect(() => {
    if (!isLoading && hasAdminAccess(effectiveRole)) {
      const safe = sanitizeTabForRole(activeSubTab, effectiveRole);
      if (safe !== activeSubTab) {
        setActiveSubTabState(safe);
        if (typeof window !== "undefined") {
          window.history.replaceState({ tab: "admin", sub: safe }, "", "/admin/" + SUB_TAB_PATH[safe]);
        }
      }
    }
  }, [isLoading, effectiveRole, activeSubTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsQuickJumpOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsQuickJumpOpen(false);
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const fetchAdminUnreadCount = async (signal?: AbortSignal) => {
    try {
      const res = await api.admin.notifications.list({ signal });
      if (!signal?.aborted) setAdminUnreadCount(res.unreadCount ?? 0);
    } catch {
      // Ignore transient notification fetch errors
    }
  };

  const fetchOverviewStats = async (includeUnread = false) => {
    setLoading(true);
    try {
      const res = await api.admin.getOverviewStats();
      if (res.stats) setStats(res.stats);
    } catch (err) {
      console.error("Failed to fetch admin stats", err);
    } finally {
      setLoading(false);
    }
    if (includeUnread) void fetchAdminUnreadCount();
  };

  useEffect(() => {
    if (!hasAdminAccess(effectiveRole)) return;
    const controller = new AbortController();
    void fetchOverviewStats(false);

    let latestReqId = 0;
    const runFetchUnread = async () => {
      const reqId = ++latestReqId;
      try {
        const res = await api.admin.notifications.list({ signal: controller.signal });
        if (!controller.signal.aborted && reqId === latestReqId) {
          setAdminUnreadCount(res.unreadCount ?? 0);
        }
      } catch {
        // Ignore transient errors
      }
    };

    let streamConnected = false;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    const resetTimer = () => {
      if (fallbackTimer) clearInterval(fallbackTimer);
      fallbackTimer = setInterval(() => void runFetchUnread(), streamConnected ? 10000 : 3000);
    };
    resetTimer();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const onChanged = (event: Event) => {
      const custom = event as CustomEvent<{ source?: string; count?: number; mode?: string } | undefined>;
      if (custom?.detail?.source === "sse") return;
      if (custom?.detail?.mode === "admin" && typeof custom?.detail?.count === "number") {
        latestReqId++;
        setAdminUnreadCount(custom.detail.count);
        return;
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => void runFetchUnread(), 50);
    };
    const onFocus = () => void runFetchUnread();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void runFetchUnread();
    };

    const unsubscribeStream = subscribeToNotificationStream({
      url: "/api/admin/notifications/stream",
      onUpdate: () => {
        void runFetchUnread();
        window.dispatchEvent(
          new CustomEvent("keedohub:notifications-changed", { detail: { source: "sse" } })
        );
      },
      onStatusChange: (connected) => {
        streamConnected = connected;
        resetTimer();
      },
    });

    window.addEventListener("keedohub:notifications-changed", onChanged);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unsubscribeStream();
      controller.abort();
      if (debounceTimer) clearTimeout(debounceTimer);
      if (fallbackTimer) clearInterval(fallbackTimer);
      window.removeEventListener("keedohub:notifications-changed", onChanged);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [effectiveRole]);

  const domains = useMemo(() => buildAdminDomains(stats, effectiveRole), [stats, effectiveRole]);
  const safeSubTab = sanitizeTabForRole(activeSubTab, effectiveRole);
  const activeDomain = useMemo(() => findDomainForTab(domains, safeSubTab), [domains, safeSubTab]);
  const activeItem = useMemo(() => findItemForTab(activeDomain, safeSubTab), [activeDomain, safeSubTab]);

  // Derived sub-views eliminate popstate desync
  const publicSiteView: "homepage" | "portfolio" = safeSubTab === "portfolio" ? "portfolio" : "homepage";
  const settingsView: "settings" | "feature-flags" = safeSubTab === "feature-flags" ? "feature-flags" : "settings";
  const diagnosticsView: "system-health" | "systems-inventory" =
    safeSubTab === "systems-inventory" ? "systems-inventory" : "system-health";

  if (isLoading) {
    return (
      <main className="min-h-screen bg-theme-main text-theme-main flex items-center justify-center p-6">
        <div className="w-full max-w-3xl">
          <AuthHydrationSkeleton />
        </div>
      </main>
    );
  }

  if (!hasAdminAccess(effectiveRole)) {
    return (
      <main className="relative min-h-screen bg-theme-main text-theme-main flex items-center justify-center p-4 sm:p-6">
        <div className="pointer-events-none fixed inset-0 bg-bento-dots opacity-20" />
        <section className="relative z-10 w-full max-w-xl rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-8 text-center space-y-6">
          <div className="max-w-[220px] mx-auto">
            <WorkspaceVectorScene variant="admin-os" />
          </div>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--accent-pill-text)]">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Operations Gateway</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Admin Access Required</h1>
            <p className="text-sm text-[var(--bento-muted)] max-w-md mx-auto">
              This console is restricted to authorized KeedoHub operations accounts (super_admin, admin, support).
            </p>
          </div>
          <div className="p-3.5 rounded-xl border border-[var(--bento-border)] text-left text-xs space-y-1">
            <div className="flex items-center justify-between text-[var(--bento-muted)]">
              <span>Active session</span>
              <span className="font-mono font-semibold text-[var(--bento-text)]">role: {effectiveRole}</span>
            </div>
            <div className="font-mono font-semibold text-[var(--bento-text)] truncate">
              {user?.email || "Not signed in"}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="w-full sm:flex-1 py-2.5 px-4 rounded-lg bg-theme-accent text-xs font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In with Staff Account</span>
            </button>
            <button
              onClick={() => void logout()}
              className="w-full sm:w-auto py-2.5 px-4 rounded-lg border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-muted)] hover:text-red-500 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
          {onBackToApp && (
            <button
              onClick={onBackToApp}
              className="text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Artist Workspace</span>
            </button>
          )}
        </section>
        <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} adminContext={true} />
      </main>
    );
  }

  const isDemoSession = Boolean(isDemo || user?.isDemo);

  return (
    <div className="relative min-h-screen bg-[var(--bento-bg)] text-[var(--bento-text)] flex flex-col antialiased">
      {/* Compact Top Command Bar */}
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--bento-border)] bg-[var(--bento-bg-deep)] px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(true)}
            className="p-2 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] md:hidden cursor-pointer shrink-0"
            aria-label="Open admin navigation"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => navigateAdmin("overview")}
            className="flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <KeedohubLogo showText={false} size="xs" animateOnHover={false} />
            <span className="text-xs sm:text-sm font-bold tracking-tight text-[var(--bento-text)]">
              KeedoHub Admin
            </span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="hidden md:flex items-center gap-1.5 text-xs text-[var(--bento-muted)] pl-2.5 border-l border-[var(--bento-border)] min-w-0"
          >
            <span className="truncate whitespace-nowrap">{activeDomain.label}</span>
            {activeItem && activeItem.label !== activeDomain.label && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-[var(--bento-text)] truncate whitespace-nowrap">
                  {activeItem.label}
                </span>
              </>
            )}
          </nav>

          <span
            className={`hidden lg:inline-block text-[11px] font-mono whitespace-nowrap shrink-0 ${
              isDemoSession ? "text-amber-500" : "text-emerald-500"
            }`}
          >
            · {isDemoSession ? "Demo Sandbox" : "Production"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsQuickJumpOpen(true)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] hover:border-[var(--accent-border)] text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title={`Quick jump (${isMac ? "⌘K" : "Ctrl+K"})`}
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Search</span>
            <kbd className="hidden xl:inline text-[10px] font-mono opacity-65">
              {isMac ? "⌘K" : "Ctrl+K"}
            </kbd>
          </button>

          <button
            id="admin-notification-center-btn"
            type="button"
            onClick={() => setIsAdminNotifOpen(true)}
            aria-label={adminUnreadCount > 0 ? `Admin alerts (${adminUnreadCount} unread)` : "Admin alerts"}
            className="relative p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            {adminUnreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-theme-accent text-[var(--accent-text)] text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                {adminUnreadCount > 9 ? "9+" : adminUnreadCount}
              </span>
            )}
          </button>

          <button
            id="admin-studio-theme-btn"
            type="button"
            onClick={() => setIsThemeModalOpen(true)}
            aria-label="Open studio theme palette"
            title={`Studio theme: ${currentThemeConfig.name}`}
            aria-haspopup="dialog"
            aria-expanded={isThemeModalOpen}
            className="relative p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--accent-pill-text)] cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5" />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-[var(--bento-bg)]"
              style={{ backgroundColor: currentThemeConfig.primaryColor }}
            />
          </button>

          <button
            id="admin-theme-toggle-btn"
            type="button"
            onClick={toggleThemeMode}
            aria-label={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            {themeMode === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => void fetchOverviewStats(true)}
            disabled={loading}
            aria-label="Refresh admin overview"
            className="p-1.5 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Artist App</span>
            </button>
          )}

          {onOpenPublicHome && (
            <button
              type="button"
              onClick={onOpenPublicHome}
              className="hidden xl:inline-flex px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Public Site</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-[var(--bento-border)] hover:border-red-500/40 text-xs font-medium text-[var(--bento-muted)] hover:text-red-400 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Demo sandbox notice */}
      {isDemoSession && !dismissSandboxNotice && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-400 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">
              <strong>Demo Sandbox:</strong> Non-production environment for testing Admin HQ. Demo admin access is disabled in production.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissSandboxNotice(true)}
            className="text-[11px] font-semibold hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 8-Destination Shell */}
      <div
        id="admin-container"
        className={`relative flex-1 w-full overflow-hidden grid transition-all duration-200 ${
          sidebarCollapsed ? "is-collapsed" : ""
        }`}
      >
        {/* Desktop Sidebar */}
        <aside
          id="admin-sidebar"
          className="w-full min-w-0 flex flex-col h-[calc(100vh-56px)] sticky top-[56px] overflow-hidden bg-[var(--bento-bg-deep)] border-r border-[var(--bento-border)]"
        >
          <div className="px-3 py-2.5 border-b border-[var(--bento-border)] flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <span className="text-[11px] font-semibold text-[var(--bento-muted)]">
                Operations
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40 ml-auto cursor-pointer"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <nav aria-label="Admin HQ primary destinations" className="flex-1 overflow-y-auto p-2 space-y-1">
            {domains.map((hub) => {
              const isActive = activeDomain.id === hub.id;
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => navigateAdmin(hub.defaultTab)}
                  aria-current={isActive ? "page" : undefined}
                  title={hub.label}
                  className={`w-full flex items-center rounded-lg transition-colors cursor-pointer ${
                    sidebarCollapsed ? "justify-center p-2.5" : "justify-between px-3 py-2"
                  } ${
                    isActive
                      ? "bg-[#FF1E1E] text-white font-semibold"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/45"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{hub.icon}</span>
                    {!sidebarCollapsed && (
                      <span className="text-[13px] truncate whitespace-nowrap">{hub.label}</span>
                    )}
                  </div>
                  {!sidebarCollapsed && hub.badge && (
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
                        isActive ? "text-white/90" : "text-[var(--bento-subtle)]"
                      }`}
                    >
                      {hub.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="p-3 border-t border-[var(--bento-border)] space-y-1 text-[11px]">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--bento-text)]">
                {effectiveRole === "super_admin" ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0" />
                ) : effectiveRole === "admin" ? (
                  <Shield className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
                <span>{effectiveRole.replace("_", " ")}</span>
              </div>
              <div className="font-mono text-[10px] text-[var(--bento-muted)] truncate" title={user?.email || ""}>
                {user?.email}
              </div>
            </div>
          )}
        </aside>

        {/* Main Content Pane */}
        <main
          id="admin-main-content"
          className="w-full min-w-0 h-[calc(100vh-56px)] overflow-y-auto bg-[var(--bento-bg)] flex flex-col"
        >
          {/* Destination Header + Subnavigation */}
          <div className="border-b border-[var(--bento-border)] bg-[var(--bento-bg-deep)] px-4 sm:px-6 lg:px-8 pt-4 pb-3 space-y-3 shrink-0">

            <div className="space-y-0.5 min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-[var(--bento-text)]">
                {activeItem?.label || activeDomain.label}
              </h1>
              <p className="text-xs text-[var(--bento-muted)]">
                {activeItem?.description || activeDomain.summary}
              </p>
            </div>

            {activeDomain.items.length > 1 && (
              <div
                role="tablist"
                aria-label={`${activeDomain.label} sections`}
                className="flex items-center gap-1 overflow-x-auto pb-0.5"
              >
                {activeDomain.items.map((tab) => {
                  const isActive =
                    safeSubTab === tab.id ||
                    (tab.id === "marketing-overview" && safeSubTab.startsWith("marketing-")) ||
                    (tab.id === "public-site" && (safeSubTab === "homepage" || safeSubTab === "portfolio")) ||
                    (tab.id === "settings" && safeSubTab === "feature-flags") ||
                    (tab.id === "diagnostics" &&
                      (safeSubTab === "system-health" || safeSubTab === "systems-inventory"));
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => navigateAdmin(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[var(--bento-elevated)] text-[var(--bento-text)] font-semibold border border-[var(--bento-border)]"
                          : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-transparent"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                      {tab.badge && (
                        <span className="font-mono tabular-nums text-[11px] opacity-75">
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Destination Body */}
          <div className="flex-1 w-full max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
            {adminNotice && (
              <div
                role="status"
                className={`rounded-lg border px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 ${
                  adminNotice.type === "error"
                    ? "border-red-500/40 bg-red-500/10 text-red-300"
                    : adminNotice.type === "success"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-text)]"
                }`}
              >
                <span>{adminNotice.msg}</span>
                <button
                  type="button"
                  onClick={() => setAdminNotice(null)}
                  aria-label="Dismiss notification"
                  className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <Suspense fallback={<AdminPanelGridSkeleton />}>
            {/* 1. COMMAND CENTRE */}
            {activeDomain.id === "overview" && (
              safeSubTab === "product-intelligence" ? (
                <ProductIntelligencePanel
                  currentUserRole={effectiveRole}
                  onNotify={notify}
                />
              ) : (
                <AdminOverviewTab
                  stats={stats}
                  loading={loading}
                  currentUserRole={effectiveRole}
                  onRefresh={() => void fetchOverviewStats(true)}
                  onNavigateTab={(tabId, opts) => navigateAdmin(tabId, opts)}
                />
              )
            )}

            {/* 2. KH MARKETING */}
            {activeDomain.id === "kh-marketing" && (
              <KhMarketingStudio
                section={
                  (safeSubTab.startsWith("marketing-")
                    ? safeSubTab.replace("marketing-", "")
                    : "overview") as KhMarketingSection
                }
                onChangeSection={(nextSection) => navigateAdmin(`marketing-${nextSection}`)}
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
              />
            )}

            {/* 3. ARTIST MANAGEMENT */}
            {activeDomain.id === "artists" && (
              <div className="space-y-4">
                {artistContext && (
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[var(--bento-muted)]">Selected artist:</span>
                      <span className="font-semibold text-[var(--bento-text)] truncate">{artistContext.name}</span>
                      {artistContext.email && (
                        <span className="font-mono text-[11px] text-[var(--bento-muted)] truncate">
                          ({artistContext.email})
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          navigateAdmin("creative-identity", { workspaceId: artistContext.workspaceId || null })
                        }
                        className="text-xs font-medium text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        Creative Identity
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigateAdmin("release-registry", { workspaceId: artistContext.workspaceId || null })
                        }
                        className="text-xs font-medium text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        Releases
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateAdmin("billing", { search: artistContext.name })}
                        className="text-xs font-medium text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        Billing
                      </button>
                      <button
                        type="button"
                        onClick={() => setArtistContext(null)}
                        aria-label="Clear artist context"
                        className="text-[var(--bento-muted)] hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {safeSubTab === "ws-mgmt" && (
                  <WorkspaceManagementTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialSearch={contextSearch}
                    onClearInitialSearch={() => setContextSearch(null)}
                    initialWorkspaceId={contextWorkspaceId}
                    onClearInitialWorkspace={() => setContextWorkspaceId(null)}
                    onOpenArtworkStudio={(wsId) => navigateAdmin("creative-identity", { workspaceId: wsId })}
                    onOpenOpsWorkspace={(wsId) => navigateAdmin("production-queue", { workspaceId: wsId })}
                    onOpenWorkspaceBilling={(wsName) => navigateAdmin("billing", { search: wsName })}
                    onOpenUserAccount={(email) => {
                      setArtistContext({ name: email, email });
                      navigateAdmin("users", { search: email });
                    }}
                    onOpenSupport={(wsName) => {
                      setArtistContext({ name: wsName });
                      navigateAdmin("support", { search: wsName });
                    }}
                  />
                )}

                {safeSubTab === "users" && (
                  <UserManagementTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialSearch={contextSearch}
                    onClearInitialSearch={() => setContextSearch(null)}
                    onOpenWorkspace={(wsName, wsId) => {
                      setArtistContext((prev) => ({ name: wsName, workspaceId: wsId, email: prev?.email }));
                      navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null });
                    }}
                    onOpenSupport={(email) => {
                      setArtistContext((prev) => ({ name: prev?.name || email, workspaceId: prev?.workspaceId, email }));
                      navigateAdmin("support", { search: email });
                    }}
                  />
                )}

                {safeSubTab === "lifecycle-command" && (
                  <LifecycleCommandTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                  />
                )}

                {safeSubTab === "support" && (
                  <SupportViewTab
                    currentUserRole={effectiveRole}
                    initialSearch={contextSearch}
                    onClearInitialSearch={() => setContextSearch(null)}
                    onOpenWorkspace={(wsName, wsId) => {
                      setArtistContext((prev) => ({ name: wsName, workspaceId: wsId, email: prev?.email }));
                      navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null });
                    }}
                  />
                )}
              </div>
            )}

            {/* 3. RELEASES & DISTRIBUTION */}
            {activeDomain.id === "releases" && (
              <ReleasesDistributionView
                mode={safeSubTab === "release-campaigns" ? "release-campaigns" : "release-registry"}
                currentUserRole={effectiveRole}
                initialSearch={contextSearch}
                initialWorkspaceId={contextWorkspaceId}
                onClearInitialFilters={() => {
                  setContextSearch(null);
                  setContextWorkspaceId(null);
                }}
                onOpenWorkspace={(wsName, wsId) => {
                  setArtistContext({ name: wsName, workspaceId: wsId });
                  navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId });
                }}
                onOpenCampaigns={() => navigateAdmin("release-campaigns")}
                onNotify={notify}
              />
            )}

            {/* 4. CREATIVE DEPARTMENT */}
            {activeDomain.id === "creative-department" && (
              <div className="space-y-4">
                {safeSubTab === "creative-identity" && (
                  <CreativeIdentityHub
                    currentUserRole={effectiveRole}
                    initialWorkspaceId={contextWorkspaceId}
                    onClearInitialWorkspace={() => setContextWorkspaceId(null)}
                    onOpenWorkspace={(wsName, wsId) => navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId })}
                    onNotify={notify}
                    onRefreshStats={fetchOverviewStats}
                  />
                )}
                {safeSubTab === "artist-artwork" && (
                  <CoverArtEnginePanel
                    onOpenWorkQueue={() => navigateAdmin("production-queue")}
                    onNotify={notify}
                  />
                )}
                {safeSubTab === "content-engine" && (
                  <ArtistArtworkAdminPanel
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialWorkspaceId={contextWorkspaceId}
                    lockedSubTab="content-engine"
                  />
                )}
                {safeSubTab === "lyrics-studio" && (
                  <LyricsStudioWorkbench
                    mode="admin"
                    initialWorkspaceId={contextWorkspaceId}
                    onOpenWorkQueue={() => navigateAdmin("production-queue")}
                    onNotify={notify}
                  />
                )}
                {safeSubTab === "kh-sessions" && (
                  <AdminKhSessionsPanel currentUserRole={effectiveRole} />
                )}
                {safeSubTab === "character-studio" && (
                  <CharacterVisualStudioPanel
                    currentUserRole={effectiveRole}
                    initialWorkspaceId={contextWorkspaceId}
                    onNotify={notify}
                  />
                )}
                {safeSubTab === "audio" && (
                  <OpsConsole
                    section="audio"
                    hideTopNav={true}
                    canProduction={canAccessProduction}
                    currentUserRole={effectiveRole}
                  />
                )}
                {safeSubTab === "document-studio" && (
                  <DocumentTemplateManagementTab currentUserRole={effectiveRole} />
                )}
                {safeSubTab === "production-config" && (
                  <ProductionConfigTab
                    currentUserRole={effectiveRole}
                    onOpenBillingCatalog={() => navigateAdmin("billing")}
                  />
                )}
              </div>
            )}

            {/* 5. PRODUCTION & DELIVERY (EXACTLY 3 PRIMARY SECTIONS) */}
            {activeDomain.id === "production" && (
              <ProductionDeliveryView
                section={
                  safeSubTab === "content-delivery" || safeSubTab === "performance-usage"
                    ? safeSubTab
                    : "production-queue"
                }
                currentUserRole={effectiveRole}
                canProduction={canAccessProduction}
                queueMode={queueMode}
                deliveryMode={deliveryMode}
                onChangeQueueMode={setQueueMode}
                onChangeDeliveryMode={setDeliveryMode}
                pendingJobId={pendingJobId}
                onClearJob={() => setPendingJobId(null)}
                onOpenJob={(jobId) => {
                  setQueueMode("jobs");
                  navigateAdmin("production-queue", { jobId });
                }}
                onOpenCreativeIdentity={(wsId) => navigateAdmin("creative-identity", { workspaceId: wsId })}
                onOpenWorkspaceBilling={(wsName) => navigateAdmin("billing", { search: wsName })}
                onOpenWorkspaceAdmin={(wsName, wsId) => navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null })}
                onNotify={notify}
              />
            )}

            {/* 6. CULTURE & OPPORTUNITIES */}
            {activeDomain.id === "culture" && (
              <div className="space-y-4">
                {safeSubTab === "cms" && (
                  <CmsAdminTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialMode="blog"
                    hideModeSwitcher={true}
                    onOpenPlatformSettings={() => navigateAdmin("settings")}
                  />
                )}
                {safeSubTab === "growth-discovery" && (
                  <div className="space-y-5">
                    <AdminGrowthDiscoveryTab
                      currentUserRole={effectiveRole}
                      onRefreshStats={fetchOverviewStats}
                    />
                    <div className="pt-4 border-t border-[var(--bento-border)]">
                      <CultureGrowthStudio
                        currentUserRole={effectiveRole}
                        posts={[]}
                        onPostsUpdated={() => {}}
                        onRefreshStats={fetchOverviewStats}
                        initialTab="radar"
                        hideTabStrip={true}
                      />
                    </div>
                  </div>
                )}
                {safeSubTab === "culture-community" && (
                  <CultureGrowthStudio
                    currentUserRole={effectiveRole}
                    posts={[]}
                    onPostsUpdated={() => {}}
                    onRefreshStats={fetchOverviewStats}
                    initialTab="submissions"
                    hideTabStrip={false}
                  />
                )}
                {safeSubTab === "culture-promotions" && (
                  <CultureGrowthStudio
                    currentUserRole={effectiveRole}
                    posts={[]}
                    onPostsUpdated={() => {}}
                    onRefreshStats={fetchOverviewStats}
                    initialTab="promotions"
                    hideTabStrip={true}
                  />
                )}
              </div>
            )}

            {/* 7. MEMBERSHIP & FINANCE */}
            {activeDomain.id === "finance" && (
              <BillingAdminTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                initialSearch={contextSearch}
                onOpenWorkspace={(wsName) => navigateAdmin("ws-mgmt", { search: wsName })}
              />
            )}

            {/* 8. PLATFORM & SECURITY */}
            {activeDomain.id === "platform" && (
              <div className="space-y-4">
                {safeSubTab === "email-studio" && (
                  <EmailStudioPanel
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    onNotify={notify}
                  />
                )}

                {safeSubTab === "comms-integrations" && (
                  <OutboxIntegrationsTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    onOpenInventory={() => navigateAdmin("systems-inventory")}
                    onOpenEmailStudio={() => navigateAdmin("email-studio")}
                  />
                )}

                {(safeSubTab === "public-site" || safeSubTab === "homepage" || safeSubTab === "portfolio") && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                      <SegmentedSubNav
                        activeId={publicSiteView}
                        onSelect={(id) => navigateAdmin(id)}
                        options={[
                          { id: "homepage", label: "Homepage", icon: BookOpen },
                          { id: "portfolio", label: "Portfolio", icon: Briefcase },
                        ]}
                      />
                      <button
                        type="button"
                        onClick={() => navigateAdmin("marketing-seo")}
                        className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        SEO &amp; Discoverability →
                      </button>
                    </div>
                    {publicSiteView === "homepage" ? (
                      <HomepageExperienceTab
                        currentUserRole={effectiveRole}
                        onRefreshStats={fetchOverviewStats}
                        onOpenPublicHome={onOpenPublicHome}
                      />
                    ) : (
                      <CmsAdminTab
                        currentUserRole={effectiveRole}
                        onRefreshStats={fetchOverviewStats}
                        initialMode="portfolio"
                        hideModeSwitcher={true}
                      />
                    )}
                  </div>
                )}

                {(safeSubTab === "settings" || safeSubTab === "feature-flags") && (
                  <div className="space-y-4">
                    <SegmentedSubNav
                      activeId={settingsView}
                      onSelect={(id) => navigateAdmin(id)}
                      options={[
                        { id: "settings", label: "Platform Settings", icon: Lock },
                        { id: "feature-flags", label: "Feature Flags", icon: Flag },
                      ]}
                    />
                    {settingsView === "settings" ? (
                      <PlatformSettingsTab currentUserRole={effectiveRole} />
                    ) : (
                      <FeatureFlagsTab currentUserRole={effectiveRole} />
                    )}
                  </div>
                )}

                {safeSubTab === "activity" && (
                  <PlatformActivityTab currentUserRole={effectiveRole} />
                )}

                {(safeSubTab === "diagnostics" ||
                  safeSubTab === "system-health" ||
                  safeSubTab === "systems-inventory") && (
                  <div className="space-y-4">
                    <SegmentedSubNav
                      activeId={diagnosticsView}
                      onSelect={(id) => navigateAdmin(id)}
                      options={[
                        { id: "system-health", label: "System Health", icon: Cpu },
                        { id: "systems-inventory", label: "System Inventory", icon: Boxes },
                      ]}
                    />
                    {diagnosticsView === "system-health" ? (
                      <SystemHealthTab />
                    ) : (
                      <SystemInventoryTab currentUserRole={effectiveRole} />
                    )}
                  </div>
                )}
              </div>
            )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Global Search / Command Palette */}
      <AdminQuickJump
        isOpen={isQuickJumpOpen}
        onClose={() => setIsQuickJumpOpen(false)}
        domains={domains}
        onNavigate={navigateAdmin}
      />

      {/* Mobile Navigation Drawer (All 8 Destinations) */}
      {isMobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin HQ navigation menu"
          className="fixed inset-0 z-50 flex md:hidden"
        >
          <div className="fixed inset-0 bg-black/75" onClick={() => setIsMobileDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[var(--bento-bg-deep)] border-r border-[var(--bento-border)] flex flex-col h-full shadow-2xl z-10">
            <div className="p-4 border-b border-[var(--bento-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeedohubLogo showText={false} size="xs" animateOnHover={false} />
                <span className="text-xs font-bold text-[var(--bento-text)]">KeedoHub Admin</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {domains.map((hub) => {
                const isActive = activeDomain.id === hub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      navigateAdmin(hub.defaultTab);
                      setIsMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium cursor-pointer ${
                      isActive
                        ? "bg-theme-accent text-[var(--accent-text)] font-semibold"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/45"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {hub.icon}
                      <span>{hub.label}</span>
                    </div>
                    {hub.badge && (
                      <span className="font-mono text-[11px] tabular-nums opacity-85">{hub.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <NotificationCenterModal
        isOpen={isAdminNotifOpen}
        onClose={() => setIsAdminNotifOpen(false)}
        mode="admin"
        onUnreadCountChange={setAdminUnreadCount}
        onAdminNavigate={(targetTab, jobId, workspaceId) => {
          navigateAdmin(targetTab || "overview", {
            jobId: jobId || null,
            workspaceId: workspaceId || undefined,
          });
        }}
      />
      <ThemeSelectorModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
      />
    </div>
  );
};