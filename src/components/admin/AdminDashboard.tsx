import React, { useState, useEffect, useMemo } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Shield,
  LayoutDashboard,
  Users,
  HardDrive,
  Activity,
  LifeBuoy,
  Cpu,
  Sliders,
  Settings,
  RefreshCw,
  Sparkles,
  Lock,
  ArrowLeft,
  FileText,
  Factory,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  FolderOpen,
  AudioLines,
  Database,
  Eye,
  Clock,
  Boxes,
  LogIn,
  LogOut,
  Info,
  Globe,
  Menu,
  X,
  CreditCard,
  Wand2,
  FileEdit,
  MailCheck,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Compass,
  Briefcase,
  Layers,
  Megaphone,
  Bell,
  Flag,
  TrendingUp,
  Award,
  Wrench,
  BookOpen,
  CheckCircle2,
  Palette,
  Tv,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { subscribeToNotificationStream } from "../../services/notificationStream";
import { AdminOverviewStats, SystemAdminRole } from "../../types";
import { AuthModal } from "../AuthModal";
import { KeedohubLogo } from "../KeedohubLogo";
import { NotificationCenterModal } from "../NotificationCenterModal";
import { AdminOverviewTab } from "./AdminOverviewTab";
import { UserManagementTab } from "./UserManagementTab";
import { WorkspaceManagementTab } from "./WorkspaceManagementTab";
import { PlatformActivityTab } from "./PlatformActivityTab";
import { SupportViewTab } from "./SupportViewTab";
import { SystemHealthTab } from "./SystemHealthTab";
import { FeatureFlagsTab } from "./FeatureFlagsTab";
import { PlatformSettingsTab } from "./PlatformSettingsTab";
import { DocumentTemplateManagementTab } from "./DocumentTemplateManagementTab";
import { ProductionConfigTab } from "./ProductionConfigTab";
import { BillingAdminTab } from "./BillingAdminTab";
import { ArtistArtworkAdminPanel } from "./ArtistArtworkAdminPanel";
import { CmsAdminTab } from "./CmsAdminTab";
import { HomepageExperienceTab } from "./HomepageExperienceTab";
import { OutboxIntegrationsTab } from "./OutboxIntegrationsTab";
import { SystemInventoryTab } from "./SystemInventoryTab";
import { LifecycleCommandTab } from "./LifecycleCommandTab";
import { AdminGrowthDiscoveryTab } from "./AdminGrowthDiscoveryTab";
import { CultureGrowthStudio } from "./CultureGrowthStudio";
import { AdminKhSessionsPanel } from "./AdminKhSessionsPanel";
import { CreativeIdentityHub } from "./CreativeIdentityHub";
import { TemplateIntelligencePanel } from "./TemplateIntelligencePanel";
import { KhMarketingStudio, type KhMarketingSection } from "./marketing/KhMarketingStudio";
import { ProductionCenter } from "../ProductionCenter";
import { hasAdminAccess, hasFullAdminAccess, getEffectiveAdminRole } from "../../utils/adminAccess";
import { OpsConsole, OpsSection } from "./OpsConsole";
import { AuthHydrationSkeleton } from "../skeletons/ModuleSkeletons";
import { WorkspaceVectorScene } from "../workspace/WorkspaceVectorScene";

export type AdminSubTab =
  | OpsSection
  | "users"
  | "ws-mgmt"
  | "lifecycle-command"
  | "billing"
  | "overview"
  | "production-jobs"
  | "production-config"
  | "document-templates"
  | "artist-artwork"
  | "cms"
  | "homepage"
  | "seo"
  | "portfolio"
  | "growth-discovery"
  | "comms-integrations"
  | "systems-inventory"
  | "activity"
  | "support"
  | "system-health"
  | "feature-flags"
  | "settings"
  | "campaigns"
  | "studio-tools"
  | "culture-community"
  | "public-site"
  | "culture-promotions"
  | "marketing-overview"
  | "marketing-calendar"
  | "marketing-kits"
  | "marketing-workshop"
  | "marketing-library"
  | "marketing-seo"
  | "diagnostics"
  | "creative-identity"
  | "templates-masters"
  | "content-engine"
  | "kh-sessions";

export type AdminDomainId =
  | "overview"
  | "artists"
  | "creative-department"
  | "production"
  | "culture"
  | "finance-settings";

const SUB_TAB_PATH: Record<AdminSubTab, string> = {
  operations: "command-center",
  customers: "customers",
  workspaces: "workspaces",
  requests: "requests",
  projects: "projects",
  queue: "production",
  review: "review",
  deliveries: "deliveries",
  library: "library",
  studio: "studio",
  audio: "audio",
  attention: "attention",
  search: "search",
  users: "account",
  "ws-mgmt": "workspace-mgmt",
  "lifecycle-command": "lifecycle",
  billing: "billing",
  overview: "pulse",
  "production-jobs": "production-engine",
  "production-config": "services",
  "document-templates": "templates",
  "artist-artwork": "artwork",
  cms: "cms",
  homepage: "homepage",
  seo: "seo",
  portfolio: "portfolio",
  "growth-discovery": "growth-discovery",
  "comms-integrations": "integrations",
  "systems-inventory": "inventory",
  activity: "activity",
  support: "support",
  "system-health": "system-health",
  "feature-flags": "feature-flags",
  settings: "settings",
  campaigns: "campaigns",
  "studio-tools": "studio-tools",
  "culture-community": "community",
  "public-site": "public-site",
  "culture-promotions": "promotions",
  "marketing-overview": "marketing",
  "marketing-calendar": "marketing-calendar",
  "marketing-kits": "marketing-kits",
  "marketing-workshop": "marketing-workshop",
  "marketing-library": "marketing-library",
  "marketing-seo": "marketing-seo",
  diagnostics: "diagnostics",
  "creative-identity": "creative-identity",
  "templates-masters": "design-masters",
  "content-engine": "content-studio",
  "kh-sessions": "kh-sessions",
};

const PATH_TO_SUB_TAB: Record<string, AdminSubTab> = Object.fromEntries(
  Object.entries(SUB_TAB_PATH).map(([k, v]) => [v, k as AdminSubTab])
);

const OPS_SECTIONS: OpsSection[] = [
  "operations",
  "customers",
  "workspaces",
  "requests",
  "projects",
  "queue",
  "review",
  "deliveries",
  "library",
  "studio",
  "audio",
  "attention",
  "search",
];

const PRODUCTION_ONLY_TABS = new Set<AdminSubTab>([
  "operations",
  "requests",
  "projects",
  "queue",
  "review",
  "deliveries",
  "library",
  "studio",
  "audio",
  "attention",
  "production-jobs",
  "production-config",
  "campaigns",
  "studio-tools",
  "content-engine",
  "production-jobs",
]);

function subTabFromPath(path: string): AdminSubTab {
  const slug = path.replace(/^\/+/, "").replace(/\/+$/, "").split("/")[1] || "";
  return PATH_TO_SUB_TAB[slug] || "overview";
}

interface DomainItem {
  id: AdminSubTab;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  badge?: string;
  productionOnly?: boolean;
  description: string;
}

interface DomainHub {
  id: AdminDomainId;
  label: string;
  icon: React.ReactNode;
  summary: string;
  defaultTab: AdminSubTab;
  badge?: string;
  items: DomainItem[];
}

interface AdminDashboardProps {
  onBackToApp?: () => void;
  onOpenPublicHome?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onBackToApp,
  onOpenPublicHome,
}) => {
  const { user, isLoading, isDemo, logout } = useAuth();
  const [activeSubTab, setActiveSubTabState] = useState<AdminSubTab>(() =>
    typeof window !== "undefined" ? subTabFromPath(window.location.pathname) : "overview"
  );
  const [pendingJobId, setPendingJobId] = useState<string | null>(null);
  const [contextWorkspaceId, setContextWorkspaceId] = useState<string | null>(null);
  const [contextSearch, setContextSearch] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isQuickJumpOpen, setIsQuickJumpOpen] = useState(false);
  const [selectedQuickIndex, setSelectedQuickIndex] = useState(0);
  const [navSearch, setNavSearch] = useState("");
  const [isAdminNotifOpen, setIsAdminNotifOpen] = useState(false);
  const [adminUnreadCount, setAdminUnreadCount] = useState(0);
  const [dismissSandboxNotice, setDismissSandboxNotice] = useState(false);
  const [showAdvancedOpsLedgers, setShowAdvancedOpsLedgers] = useState(false);

  // Sub-selector states for consolidated views
  const [publicSiteView, setPublicSiteView] = useState<"homepage" | "portfolio">("homepage");
  const [platformSettingsView, setPlatformSettingsView] = useState<"settings" | "feature-flags" | "activity">("settings");
  const [diagnosticsView, setDiagnosticsView] = useState<"system-health" | "systems-inventory">("system-health");
  const [quickArtists, setQuickArtists] = useState<
    Array<{ id: string; name: string; releases: Array<{ id: string; title: string }> }>
  >([]);

  // Cross-Navigation Artist Context
  const [artistContext, setArtistContext] = useState<{
    name: string;
    workspaceId?: string;
    email?: string;
  } | null>(null);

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

  const navigateAdmin = (
    tab: AdminSubTab,
    opts?: { jobId?: string | null; workspaceId?: string | null; search?: string | null }
  ) => {
    const safeTab =
      !canAccessProduction && PRODUCTION_ONLY_TABS.has(tab) ? "overview" : tab;
    if (opts?.jobId !== undefined) setPendingJobId(opts.jobId);
    if (opts?.workspaceId !== undefined) setContextWorkspaceId(opts.workspaceId);
    if (opts?.search !== undefined) setContextSearch(opts.search);

    // Normalize legacy redirects cleanly
    const normalizedTab: AdminSubTab =
      safeTab === "seo"
        ? "marketing-seo"
        : safeTab === "studio-tools"
        ? "artist-artwork"
        : safeTab;

    // Sync sub-selectors if direct subTab was triggered
    if (["homepage", "portfolio"].includes(normalizedTab)) {
      setPublicSiteView(normalizedTab as "homepage" | "portfolio");
    }
    if (["settings", "feature-flags", "activity"].includes(normalizedTab)) {
      setPlatformSettingsView(normalizedTab as "settings" | "feature-flags" | "activity");
    }
    if (["system-health", "systems-inventory"].includes(normalizedTab)) {
      setDiagnosticsView(normalizedTab as "system-health" | "systems-inventory");
    }

    setActiveSubTabState(normalizedTab);
    if (typeof window !== "undefined") {
      const target = "/admin/" + SUB_TAB_PATH[normalizedTab];
      if (window.location.pathname !== target) {
        window.history.pushState({ tab: "admin", sub: normalizedTab }, "", target);
      }
    }
  };

  const setActiveSubTab = (tab: AdminSubTab) => navigateAdmin(tab);

  useEffect(() => {
    const handleBack = (e: PopStateEvent) => {
      const sub: AdminSubTab = (e.state && e.state.sub) || subTabFromPath(window.location.pathname);
      setActiveSubTabState(
        !canAccessProduction && PRODUCTION_ONLY_TABS.has(sub) ? "overview" : sub
      );
    };
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, [canAccessProduction]);

  useEffect(() => {
    if (
      !isLoading &&
      hasAdminAccess(effectiveRole) &&
      !canAccessProduction &&
      PRODUCTION_ONLY_TABS.has(activeSubTab)
    ) {
      setActiveSubTabState("overview");
      if (typeof window !== "undefined") {
        window.history.replaceState(
          { tab: "admin", sub: "overview" },
          "",
          "/admin/" + SUB_TAB_PATH.overview
        );
      }
    }
  }, [isLoading, effectiveRole, canAccessProduction, activeSubTab]);

  useEffect(() => {
    if (isQuickJumpOpen) {
      setSelectedQuickIndex(0);
      if (quickArtists.length === 0 && hasAdminAccess(effectiveRole)) {
        api.admin
          .getWorkspaces()
          .then((res: any) => {
            const list = (res?.workspaces || res?.items || []) as any[];
            setQuickArtists(
              list.map((w) => ({
                id: w.id,
                name: w.artistName || w.name || "Artist Workspace",
                releases: Array.isArray(w.releases)
                  ? w.releases.map((r: any) => ({ id: r.id, title: r.title || "Untitled Release" }))
                  : [],
              }))
            );
          })
          .catch(() => {});
      }
    }
  }, [isQuickJumpOpen, quickArtists.length, effectiveRole]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsQuickJumpOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsQuickJumpOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const fetchAdminUnreadCount = async (signal?: AbortSignal) => {
    try {
      const res = await api.admin.notifications.list({ signal });
      if (!signal?.aborted) {
        setAdminUnreadCount(res.unreadCount ?? 0);
      }
    } catch {
      // Ignore transient fetch errors
    }
  };

  const fetchOverviewStats = async () => {
    setLoading(true);
    try {
      const res = await api.admin.getOverviewStats();
      if (res.stats) setStats(res.stats);
    } catch (err) {
      console.error("Failed to fetch admin stats", err);
    } finally {
      setLoading(false);
    }
    void fetchAdminUnreadCount();
  };

  useEffect(() => {
    if (!hasAdminAccess(effectiveRole)) return;
    const controller = new AbortController();
    void fetchOverviewStats();

    let latestReqId = 0;
    const runFetchAdminUnread = async () => {
      const reqId = ++latestReqId;
      try {
        const res = await api.admin.notifications.list({ signal: controller.signal });
        if (!controller.signal.aborted && reqId === latestReqId) {
          setAdminUnreadCount(res.unreadCount ?? 0);
        }
      } catch {
        // Ignore transient fetch errors
      }
    };

    let streamConnected = false;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;
    const resetFallbackTimer = () => {
      if (fallbackTimer) clearInterval(fallbackTimer);
      const intervalMs = streamConnected ? 10000 : 3000;
      fallbackTimer = setInterval(() => void runFetchAdminUnread(), intervalMs);
    };
    resetFallbackTimer();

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
      debounceTimer = setTimeout(() => void runFetchAdminUnread(), 50);
    };
    const onFocus = () => void runFetchAdminUnread();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void runFetchAdminUnread();
      }
    };

    const unsubscribeStream = subscribeToNotificationStream({
      url: "/api/admin/notifications/stream",
      onUpdate: () => {
        void runFetchAdminUnread();
        window.dispatchEvent(
          new CustomEvent("keedohub:notifications-changed", { detail: { source: "sse" } })
        );
      },
      onStatusChange: (connected) => {
        streamConnected = connected;
        resetFallbackTimer();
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

  const alertsCount = stats?.operationalAlerts?.length || 0;

  // CANONICAL 6-GROUP ADMIN HQ ARCHITECTURE
  const domainHubs: DomainHub[] = useMemo(
    () => [
      {
        id: "overview",
        label: "Command Centre",
        icon: <Compass className="w-4 h-4" />,
        summary: "Operational overview: pending approvals, blockers, support, and billing",
        defaultTab: "overview",
        badge: alertsCount > 0 ? `${alertsCount}` : undefined,
        items: [
          {
            id: "overview",
            label: "Command Centre",
            shortLabel: "Overview",
            icon: <Activity className="w-3.5 h-3.5" />,
            description: "Actionable triage for founder approvals, blockers, support, and billing issues",
          },
        ],
      },
      {
        id: "artists",
        label: "Artists",
        icon: <Users className="w-4 h-4" />,
        summary: "Artist accounts, workspaces, release blueprints, lifecycle, and support queue",
        defaultTab: "ws-mgmt",
        badge:
          stats && stats.openSupportTickets > 0
            ? `${stats.openSupportTickets}`
            : stats
            ? `${stats.totalUsers}`
            : undefined,
        items: [
          {
            id: "ws-mgmt",
            label: "Workspaces & Releases",
            shortLabel: "Workspaces",
            icon: <HardDrive className="w-3.5 h-3.5" />,
            badge: stats ? `${stats.totalWorkspaces}` : undefined,
            description: "Inspect artist workspaces, release blueprints, diagnostics, and status controls",
          },
          {
            id: "users",
            label: "Accounts & Roles",
            shortLabel: "Accounts",
            icon: <Users className="w-3.5 h-3.5" />,
            badge: stats ? `${stats.totalUsers}` : undefined,
            description: "Staff role governance, account status controls, and tenant memberships",
          },
          {
            id: "lifecycle-command",
            label: "Artist Lifecycle",
            shortLabel: "Lifecycle",
            icon: <TrendingUp className="w-3.5 h-3.5" />,
            description: "Onboarding funnel, activation states, and retention sweeps",
          },
          {
            id: "support",
            label: "Support",
            shortLabel: "Support",
            icon: <LifeBuoy className="w-3.5 h-3.5" />,
            badge: stats && stats.openSupportTickets > 0 ? `${stats.openSupportTickets}` : undefined,
            description: "Artist support tickets, sanitized diagnostics, and operator resolutions",
          },
        ],
      },
      {
        id: "creative-department",
        label: "Creative Department",
        icon: <Palette className="w-4 h-4" />,
        summary: "Creative Identity, Artwork Engine, Content Studio, Templates, KH Sessions, Audio QA, and Studio Config",
        defaultTab: "creative-identity",
        items: [
          {
            id: "creative-identity",
            label: "Creative Identity",
            shortLabel: "Identity",
            icon: <Palette className="w-3.5 h-3.5" />,
            description: "Develop visual directions, manage private notes, and publish proposals to artists",
          },
          {
            id: "artist-artwork",
            label: "Artwork Engine",
            shortLabel: "Artwork",
            icon: <Wand2 className="w-3.5 h-3.5" />,
            description: "Direct Cover Art Brain, visual directions, catalog, moderation, and render logs",
          },
          {
            id: "content-engine",
            label: "Artist Content Studio",
            shortLabel: "Content Studio",
            icon: <Sparkles className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Managed ongoing artist content queue, deliveries, and performance review",
          },
          {
            id: "templates-masters",
            label: "Design Masters",
            shortLabel: "Masters",
            icon: <Palette className="w-3.5 h-3.5" />,
            description: "50 shared release campaign & content studio design masters, selection intelligence, and QC",
          },
          {
            id: "document-templates",
            label: "Document Templates",
            shortLabel: "Templates",
            icon: <FileText className="w-3.5 h-3.5" />,
            description: "EPK and press kit layout templates powering artist document generation",
          },
          {
            id: "kh-sessions",
            label: "KH Sessions",
            shortLabel: "Sessions",
            icon: <Tv className="w-3.5 h-3.5" />,
            description: "Host identity, guest episodes, assets, and likeness consent approvals",
          },
          {
            id: "audio",
            label: "Audio QA",
            shortLabel: "Audio QA",
            icon: <AudioLines className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Inspect master audio uploads, loudness checks, and delivery readiness",
          },
          {
            id: "production-config",
            label: "Studio Config",
            shortLabel: "Config",
            icon: <Sliders className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Creative production service presets, turnaround settings, and pricing links",
          },
        ],
      },
      {
        id: "production",
        label: "Releases & Campaigns",
        icon: <Factory className="w-4 h-4" />,
        summary: "Release campaigns, creative requests, active production queue, and deliveries",
        defaultTab: canAccessProduction ? "campaigns" : "deliveries",
        badge: stats?.pendingApprovals ? `${stats.pendingApprovals}` : undefined,
        items: [
          {
            id: "campaigns",
            label: "Campaigns",
            shortLabel: "Campaigns",
            icon: <Sparkles className="w-3.5 h-3.5" />,
            badge: stats?.pendingApprovals ? `${stats.pendingApprovals}` : undefined,
            productionOnly: true,
            description: "30-day release campaign packages awaiting approval, QC review, and signoff",
          },
          {
            id: "requests",
            label: "Requests",
            shortLabel: "Requests",
            icon: <FolderOpen className="w-3.5 h-3.5" />,
            badge: stats?.operationalQueues?.unassignedRequests
              ? `${stats.operationalQueues.unassignedRequests}`
              : undefined,
            productionOnly: true,
            description: "Artist creative briefs and studio requests awaiting intake triage",
          },
          {
            id: "production-jobs",
            label: "Work Queue",
            shortLabel: "Queue",
            icon: <Wrench className="w-3.5 h-3.5" />,
            badge: stats?.activeProjects ? `${stats.activeProjects}` : undefined,
            productionOnly: true,
            description: "Active creative production jobs, art direction console, QC checklist, and proofs",
          },
          {
            id: "deliveries",
            label: "Deliveries",
            shortLabel: "Deliveries",
            icon: <CheckCircle2 className="w-3.5 h-3.5" />,
            badge: stats?.operationalQueues?.clientReviewJobs
              ? `${stats.operationalQueues.clientReviewJobs}`
              : undefined,
            productionOnly: true,
            description: "Items ready for delivery, final exports to artists, and delivery vault",
          },
        ],
      },
      {
        id: "culture",
        label: "KH Culture",
        icon: <Megaphone className="w-4 h-4" />,
        summary: "Editorial Journal, Opportunities & Radar, Community, Promotions, and KH Marketing",
        defaultTab: "cms",
        items: [
          {
            id: "cms",
            label: "Journal & Editorial",
            shortLabel: "Journal",
            icon: <FileEdit className="w-3.5 h-3.5" />,
            description: "Manage editorial articles, essays, and dossier monographs on /journal",
          },
          {
            id: "growth-discovery",
            label: "Opportunities & Radar",
            shortLabel: "Opportunities",
            icon: <Award className="w-3.5 h-3.5" />,
            description: "Curated artist opportunities, radar signals, and Artist Feed announcements",
          },
          {
            id: "culture-community",
            label: "Community & Submissions",
            shortLabel: "Community",
            icon: <Users className="w-3.5 h-3.5" />,
            description: "Community challenge submissions moderation, creative drops, and spotlights",
          },
          {
            id: "culture-promotions",
            label: "Promotions",
            shortLabel: "Promotions",
            icon: <Megaphone className="w-3.5 h-3.5" />,
            description: "First-party native promotion campaigns and honest deduplicated reach",
          },
          {
            id: "marketing-overview",
            label: "KH Marketing",
            shortLabel: "Marketing",
            icon: <Sparkles className="w-3.5 h-3.5" />,
            description: "Marketing calendar, campaign kits, creative workshop, library, and canonical SEO",
          },
        ],
      },
      {
        id: "finance-settings",
        label: "Finance & Platform",
        icon: <Settings className="w-4 h-4" />,
        summary: "Paystack billing, public homepage, integrations, settings, flags, and diagnostics",
        defaultTab: "billing",
        items: [
          {
            id: "billing",
            label: "Billing & Plans",
            shortLabel: "Billing",
            icon: <CreditCard className="w-3.5 h-3.5" />,
            description: "Paystack reconciliation, webhooks, Pro/Premier overrides, and plan catalog pricing",
          },
          {
            id: "public-site",
            label: "Homepage & Portfolio",
            shortLabel: "Public Site",
            icon: <Globe className="w-3.5 h-3.5" />,
            description: "Configure public homepage sections and showcase portfolio (SEO lives in KH Marketing)",
          },
          {
            id: "comms-integrations",
            label: "Integrations & Outbox",
            shortLabel: "Integrations",
            icon: <MailCheck className="w-3.5 h-3.5" />,
            description: "Actionable email outbox failures, Paystack status, and connector posture",
          },
          {
            id: "settings",
            label: "Settings, Flags & Audit",
            shortLabel: "Settings",
            icon: <Lock className="w-3.5 h-3.5" />,
            description: "Platform guardrails, maintenance gates, feature flags, and audit logs",
          },
          {
            id: "diagnostics",
            label: "Diagnostics & Inventory",
            shortLabel: "Diagnostics",
            icon: <Cpu className="w-3.5 h-3.5" />,
            description: "System health telemetry, database state, AI readiness, and complete system inventory",
          },
        ],
      },
    ],
    [stats, alertsCount, canAccessProduction]
  );

  const visibleDomains = useMemo(
    () =>
      domainHubs
        .map((hub) => {
          const items = hub.items.filter((item) => canAccessProduction || !item.productionOnly);
          const defaultTab = items.some((i) => i.id === hub.defaultTab)
            ? hub.defaultTab
            : items[0]?.id || hub.defaultTab;
          return {
            ...hub,
            defaultTab,
            items,
          };
        })
        .filter((hub) => hub.items.length > 0),
    [domainHubs, canAccessProduction]
  );

  const safeSubTab: AdminSubTab =
    !canAccessProduction && PRODUCTION_ONLY_TABS.has(activeSubTab)
      ? "overview"
      : activeSubTab === "seo"
      ? "marketing-seo"
      : activeSubTab;

  const activeDomain = useMemo(() => {
    if (safeSubTab === "overview") return visibleDomains.find((h) => h.id === "overview") || visibleDomains[0];
    if (["users", "ws-mgmt", "lifecycle-command", "support"].includes(safeSubTab)) {
      return visibleDomains.find((h) => h.id === "artists") || visibleDomains[0];
    }
    if (
      [
        "creative-identity",
        "templates-masters",
        "studio-tools",
        "artist-artwork",
        "content-engine",
        "document-templates",
        "kh-sessions",
        "audio",
        "production-config",
      ].includes(safeSubTab)
    ) {
      return visibleDomains.find((h) => h.id === "creative-department") || visibleDomains[0];
    }
    if (
      ["campaigns", "requests", "production-jobs", "deliveries", ...OPS_SECTIONS].includes(
        safeSubTab as any
      )
    ) {
      return visibleDomains.find((h) => h.id === "production") || visibleDomains[0];
    }
    if (
      [
        "cms",
        "growth-discovery",
        "culture-community",
        "culture-promotions",
        "marketing-overview",
        "marketing-calendar",
        "marketing-kits",
        "marketing-workshop",
        "marketing-library",
        "marketing-seo",
      ].includes(safeSubTab)
    ) {
      return visibleDomains.find((h) => h.id === "culture") || visibleDomains[0];
    }
    if (
      [
        "billing",
        "public-site",
        "homepage",
        "portfolio",
        "comms-integrations",
        "settings",
        "diagnostics",
        "system-health",
        "systems-inventory",
        "feature-flags",
        "activity",
      ].includes(safeSubTab)
    ) {
      return visibleDomains.find((h) => h.id === "finance-settings") || visibleDomains[0];
    }
    return (
      visibleDomains.find((hub) => hub.items.some((item) => item.id === safeSubTab)) ||
      visibleDomains[0]
    );
  }, [visibleDomains, safeSubTab]);

  const activeItem = useMemo(() => {
    const exact = activeDomain.items.find((item) => item.id === safeSubTab);
    if (exact) return exact;
    if (safeSubTab === "studio-tools") {
      return activeDomain.items.find((i) => i.id === "artist-artwork") || activeDomain.items[0];
    }
    if (safeSubTab.startsWith("marketing-")) {
      return activeDomain.items.find((i) => i.id === "marketing-overview") || activeDomain.items[0];
    }
    if (["queue", "review", "attention"].includes(safeSubTab)) {
      return activeDomain.items.find((i) => i.id === "production-jobs") || activeDomain.items[0];
    }
    if (["homepage", "portfolio"].includes(safeSubTab)) {
      return activeDomain.items.find((i) => i.id === "public-site") || activeDomain.items[0];
    }
    if (["feature-flags", "activity"].includes(safeSubTab)) {
      return activeDomain.items.find((i) => i.id === "settings") || activeDomain.items[0];
    }
    if (["system-health", "systems-inventory"].includes(safeSubTab)) {
      return activeDomain.items.find((i) => i.id === "diagnostics") || activeDomain.items[0];
    }
    if (OPS_SECTIONS.includes(safeSubTab as OpsSection)) {
      return activeDomain.items.find((i) => i.id === "production-jobs") || activeDomain.items[0];
    }
    return activeDomain.items[0];
  }, [activeDomain, safeSubTab]);

  type QuickJumpEntry = {
    key: string;
    id: AdminSubTab;
    label: string;
    description: string;
    domainLabel: string;
    icon: React.ReactNode;
    opts?: { workspaceId?: string | null; search?: string | null };
  };

  const allFlatItems: QuickJumpEntry[] = useMemo(() => {
    const primary: QuickJumpEntry[] = visibleDomains.flatMap((hub) =>
      hub.items.map((item) => ({
        key: `nav-${item.id}`,
        id: item.id,
        label: item.label,
        description: item.description,
        domainLabel: hub.label,
        icon: item.icon,
      }))
    );

    const nestedShortcuts: QuickJumpEntry[] = [
      {
        key: "sub-feature-flags",
        id: "feature-flags",
        label: "Feature Flags",
        description: "Toggle platform capabilities and controlled rollouts",
        domainLabel: "Finance & Platform",
        icon: <Flag className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-activity",
        id: "activity",
        label: "Audit & Activity Logs",
        description: "Track administrative changes, overrides, and platform events",
        domainLabel: "Finance & Platform",
        icon: <ShieldCheck className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-system-health",
        id: "system-health",
        label: "System Health Telemetry",
        description: "Runtime health, database status, and AI configuration",
        domainLabel: "Finance & Platform",
        icon: <Cpu className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-systems-inventory",
        id: "systems-inventory",
        label: "Complete Systems Inventory",
        description: "Full platform modules, endpoints, and capability catalog",
        domainLabel: "Finance & Platform",
        icon: <Boxes className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-homepage",
        id: "homepage",
        label: "Homepage Experience",
        description: "Public landing sections, editorial slots, and CTAs",
        domainLabel: "Finance & Platform",
        icon: <BookOpen className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-portfolio",
        id: "portfolio",
        label: "Portfolio Showcase",
        description: "Public showcase case studies and portfolio items",
        domainLabel: "Finance & Platform",
        icon: <Briefcase className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-marketing-calendar",
        id: "marketing-calendar",
        label: "Marketing Content Calendar",
        description: "Week and Month planning with drag-and-drop rescheduling and franchise filters",
        domainLabel: "KH Culture · Marketing",
        icon: <Clock className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-marketing-kits",
        id: "marketing-kits",
        label: "Marketing Kits",
        description: "Coordinated multi-asset campaign kits linking posts, stories, carousels, and reels",
        domainLabel: "KH Culture · Marketing",
        icon: <Layers className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-marketing-workshop",
        id: "marketing-workshop",
        label: "Creative Workshop",
        description: "Live PNG preview, WhatsApp Status safe zones, anti-repetition alerts, and approvals",
        domainLabel: "KH Culture · Marketing",
        icon: <Wand2 className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-marketing-library",
        id: "marketing-library",
        label: "Marketing Content Library",
        description: "All campaign posts, 9-pillar starter Idea Bank, and 5×4 contact sheet viewer",
        domainLabel: "KH Culture · Marketing",
        icon: <FolderOpen className="w-3.5 h-3.5" />,
      },
      {
        key: "sub-marketing-seo",
        id: "marketing-seo",
        label: "SEO & Discoverability",
        description: "Canonical platform meta audit, sitemap, and robots.txt controls",
        domainLabel: "KH Culture · Marketing",
        icon: <Globe className="w-3.5 h-3.5" />,
      },
    ];

    const entityEntries: QuickJumpEntry[] = quickArtists.flatMap((ws) => {
      const entries: QuickJumpEntry[] = [
        {
          key: `ws-${ws.id}`,
          id: "ws-mgmt",
          label: ws.name,
          description: `Open artist workspace (${ws.releases.length} release${ws.releases.length === 1 ? "" : "s"})`,
          domainLabel: "Artist",
          icon: <Users className="w-3.5 h-3.5" />,
          opts: { search: ws.name, workspaceId: ws.id },
        },
        {
          key: `ws-ci-${ws.id}`,
          id: "creative-identity",
          label: `${ws.name} — Creative Identity`,
          description: "Open artist visual identity proposal and version history",
          domainLabel: "Creative Department",
          icon: <Palette className="w-3.5 h-3.5" />,
          opts: { workspaceId: ws.id },
        },
      ];
      for (const rel of ws.releases) {
        entries.push({
          key: `rel-${rel.id}`,
          id: "ws-mgmt",
          label: rel.title,
          description: `Release by ${ws.name}`,
          domainLabel: "Release",
          icon: <Sparkles className="w-3.5 h-3.5" />,
          opts: { search: ws.name, workspaceId: ws.id },
        });
      }
      return entries;
    });

    return [...primary, ...nestedShortcuts, ...entityEntries];
  }, [visibleDomains, quickArtists]);

  const quickSearchMatches = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return allFlatItems.slice(0, 18);
    const score = (item: QuickJumpEntry) => {
      const lbl = item.label.toLowerCase();
      if (lbl === q) return 4;
      if (lbl.startsWith(q)) return 3;
      if (lbl.includes(q)) return 2;
      if (item.domainLabel.toLowerCase().includes(q)) return 1;
      return 0;
    };
    return allFlatItems
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.domainLabel.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q)
      )
      .sort((a, b) => score(b) - score(a))
      .slice(0, 24);
  }, [allFlatItems, navSearch]);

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
        <div className="pointer-events-none fixed inset-0 bg-bento-dots opacity-25" />
        <section className="workspace-os-glass relative z-10 w-full max-w-xl p-6 sm:p-8 text-center space-y-6">
          <div className="max-w-[240px] mx-auto">
            <WorkspaceVectorScene variant="admin-os" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent-pill-text)]">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Operations Gateway</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-['Space_Grotesk'] tracking-tight">
              Admin Access Required
            </h1>
            <p className="text-sm text-[var(--bento-muted)] max-w-md mx-auto">
              This control center is restricted to authorized KeedoHub operations roles (
              <span className="font-mono text-[var(--bento-text)]">super_admin</span>,{" "}
              <span className="font-mono text-[var(--bento-text)]">admin</span>,{" "}
              <span className="font-mono text-[var(--bento-text)]">support</span>).
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--bento-border)] bg-transparent text-left text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[var(--bento-muted)] font-medium">Currently signed in:</span>
              <span className="font-mono font-bold text-[11px] text-[var(--bento-text)]">
                role: {effectiveRole}
              </span>
            </div>
            <div className="font-mono text-[var(--bento-text)] truncate font-semibold">
              {user?.email || "anonymous / no active session"}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-theme-accent hover:opacity-95 text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-2 transition-opacity cursor-pointer shadow-lg"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In with Staff Account</span>
            </button>

            <button
              onClick={async () => {
                await logout();
              }}
              className="w-full sm:w-auto py-3 px-4 rounded-xl border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-semibold text-[var(--bento-muted)] hover:text-red-500 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          {onBackToApp && (
            <div className="pt-2 border-t border-[var(--bento-border)]">
              <button
                onClick={onBackToApp}
                className="text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center justify-center gap-1.5 mx-auto transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Artist Workspace</span>
              </button>
            </div>
          )}
        </section>

        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          adminContext={true}
        />
      </main>
    );
  }

  const isDemoSession = Boolean(isDemo || user?.isDemo);

  return (
    <div className="relative min-h-screen bg-theme-main text-theme-main flex flex-col antialiased">
      <div className="pointer-events-none fixed inset-0 bg-bento-dots opacity-25 z-0" />

      {/* SINGLE COMPACT OS TOP COMMAND BAR */}
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--bento-border)] bg-[var(--bento-card)] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setIsMobileDrawerOpen(true)}
            className="p-2 rounded-lg border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)]/50 text-[var(--bento-muted)] hover:text-[var(--bento-text)] md:hidden transition-colors cursor-pointer shrink-0"
            aria-label="Open admin menu"
            title="Browse Admin HQ destinations"
          >
            <Menu className="w-4 h-4 text-[var(--accent-pill-text)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("overview")}
            className="flex items-center gap-2 min-w-0 cursor-pointer group"
            title="Admin HQ Home"
          >
            <KeedohubLogo showText={false} size="xs" animateOnHover={false} />
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-[var(--bento-text)] uppercase font-['Space_Grotesk'] shrink-0">
              Admin HQ
            </span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-[var(--bento-muted)] min-w-0 pl-2 border-l border-[var(--bento-border)]">
            <span className="truncate">{activeDomain.label}</span>
            {activeItem && activeDomain.label !== activeItem.label && (
              <>
                <span>/</span>
                <span className="font-semibold text-[var(--bento-text)] truncate">{activeItem.label}</span>
              </>
            )}
          </div>

          {isDemoSession ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-amber-500/15 text-amber-500 border border-amber-500/35 shrink-0">
              Demo Sandbox
            </span>
          ) : (
            <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 shrink-0">
              Provisioned Admin
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNavSearch("");
              setIsQuickJumpOpen(true);
            }}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center gap-1.5 transition-colors cursor-pointer"
            title={`Quick jump (${isMac ? "⌘K" : "Ctrl+K"})`}
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Quick Jump</span>
            <kbd className="hidden xl:inline text-[10px] font-mono opacity-65 px-1 rounded border border-[var(--bento-border)]">
              {isMac ? "⌘K" : "Ctrl+K"}
            </kbd>
          </button>

          <button
            id="admin-notification-center-btn"
            type="button"
            onClick={() => setIsAdminNotifOpen(true)}
            className="relative p-1.5 rounded-lg border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center justify-center transition-colors cursor-pointer"
            title={adminUnreadCount > 0 ? `Admin Alerts (${adminUnreadCount})` : "Admin Alerts"}
            aria-label={adminUnreadCount > 0 ? `Admin Alerts (${adminUnreadCount})` : "Admin Alerts"}
          >
            <Bell className="w-3.5 h-3.5" />
            {adminUnreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-theme-accent text-[var(--accent-text)] text-[9px] font-mono font-bold flex items-center justify-center leading-none tabular-nums"
              >
                {adminUnreadCount > 9 ? "9+" : adminUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => fetchOverviewStats()}
            disabled={loading}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh platform data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[var(--accent-pill-text)]" : ""}`} />
            <span className="hidden xl:inline">Refresh</span>
          </button>

          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="hidden sm:flex px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] items-center gap-1.5 transition-colors cursor-pointer"
              title="Return to Artist Workspace"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Artist Workspace</span>
            </button>
          )}

          {onOpenPublicHome && (
            <button
              type="button"
              onClick={onOpenPublicHome}
              className="hidden md:flex px-2.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-transparent hover:bg-[var(--bento-elevated)]/45 text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] items-center gap-1.5 transition-colors cursor-pointer"
              title="Open KeedoHub public site"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Public Site</span>
            </button>
          )}

          <div className="hidden sm:flex items-center">
            {effectiveRole === "super_admin" ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-red-500/15 text-red-400 border border-red-500/40 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" /> SUPER ADMIN
              </span>
            ) : effectiveRole === "admin" ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-theme-elevated text-theme-main border border-theme-main flex items-center gap-1">
                <Shield className="w-3 h-3 text-theme-accent" /> ADMIN
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-amber-500/15 text-amber-400 border border-amber-500/40 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> SUPPORT
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void logout();
            }}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-[var(--bento-border)] bg-transparent hover:border-red-500/40 hover:bg-red-500/10 text-xs font-medium text-[var(--bento-muted)] hover:text-red-500 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Sign out of Admin HQ"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* DEMO SANDBOX ISOLATION NOTICE BANNER */}
      {isDemoSession && !dismissSandboxNotice && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-400 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
            <span className="truncate">
              <strong>Demo Super Admin Sandbox:</strong> Full non-production Admin HQ and Production Brain controls are enabled for testing. Demo admin login is strictly disabled in production.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissSandboxNotice(true)}
            className="text-[11px] font-semibold text-amber-300 hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* MAIN 6-GROUP OS LAYOUT */}
      <div
        id="admin-container"
        className={`relative z-10 flex-1 w-full overflow-hidden grid transition-all duration-200 ${
          sidebarCollapsed ? "is-collapsed" : ""
        }`}
      >
        {/* DESKTOP 6-GROUP SIDEBAR */}
        <aside
          id="admin-sidebar"
          className="w-full min-w-0 flex flex-col h-[calc(100vh-56px)] sticky top-[56px] overflow-hidden z-20 bg-[var(--bento-bg)] border-r border-[var(--bento-border)]"
        >
          <div className="px-3 py-2.5 border-b border-[var(--bento-border)] flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                Admin HQ
              </span>
            )}
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/50 transition-colors ml-auto cursor-pointer"
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={sidebarCollapsed ? "Expand admin navigation" : "Collapse admin navigation"}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <nav aria-label="Admin HQ primary destinations" className="flex-1 overflow-y-auto p-2 space-y-1">
            {visibleDomains.map((hub) => {
              const isHubActive = activeDomain.id === hub.id;
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => setActiveSubTab(hub.defaultTab)}
                  title={hub.label}
                  aria-current={isHubActive ? "page" : undefined}
                  className={`w-full group flex items-center rounded-xl transition-colors cursor-pointer ${
                    sidebarCollapsed ? "justify-center p-2.5" : "justify-between px-3 py-2.5"
                  } ${
                    isHubActive
                      ? "bg-theme-accent text-white shadow-sm font-semibold"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`shrink-0 ${
                        isHubActive ? "text-white" : "text-[var(--bento-muted)] group-hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {hub.icon}
                    </span>
                    {!sidebarCollapsed && (
                      <span className="text-[13px] font-semibold truncate">{hub.label}</span>
                    )}
                  </div>

                  {!sidebarCollapsed && hub.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold shrink-0 ${
                        isHubActive
                          ? "bg-white/20 text-white"
                          : "text-[var(--bento-muted)] group-hover:text-[var(--bento-text)]"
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
            <div className="p-3 border-t border-[var(--bento-border)] bg-transparent text-[11px] text-[var(--bento-muted)] space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[var(--bento-text)]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{effectiveRole.replace("_", " ").toUpperCase()}</span>
              </div>
              <div
                title={user?.email || ""}
                className="text-[10px] font-mono text-[var(--bento-muted)] break-all leading-snug"
              >
                {user?.email}
              </div>
              <p className="text-[10px] text-[var(--bento-subtle)] leading-tight pt-1">
                Press {isMac ? "⌘K" : "Ctrl+K"} for quick jump.
              </p>
            </div>
          )}
        </aside>

        {/* WORKSPACE CONTENT PANE */}
        <main
          id="admin-main-content"
          className="w-full min-w-0 h-[calc(100vh-56px)] overflow-y-auto flex flex-col"
        >
          {/* CONTEXTUAL ACTIVE DESTINATION HEADER */}
          <div className="border-b border-[var(--bento-border)] bg-[var(--bento-card)] px-4 sm:px-6 lg:px-8 pt-3.5 pb-3 space-y-3 shrink-0">
            {/* Mobile 6-Group Pill Strip (< md) */}
            <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              {visibleDomains.map((hub) => {
                const isHubActive = activeDomain.id === hub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => setActiveSubTab(hub.defaultTab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      isHubActive
                        ? "bg-theme-accent text-white"
                        : "bg-transparent border border-[var(--bento-border)] text-[var(--bento-muted)]"
                    }`}
                  >
                    {hub.icon}
                    <span>{hub.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("overview")}
                    className="hover:text-[var(--bento-text)] cursor-pointer"
                  >
                    Admin HQ
                  </button>
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab(activeDomain.defaultTab)}
                    className="hover:text-[var(--bento-text)] cursor-pointer"
                  >
                    {activeDomain.label}
                  </button>
                  {activeItem?.label && activeItem.label !== activeDomain.label && (
                    <>
                      <span>/</span>
                      <span className="text-[var(--accent-pill-text)] font-bold">
                        {activeItem.label}
                      </span>
                    </>
                  )}
                </div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-[var(--bento-text)] font-['Space_Grotesk']">
                  {activeItem?.label || activeDomain.label}
                </h1>
                <p className="text-xs text-[var(--bento-muted)]">
                  {activeItem?.description || activeDomain.summary}
                </p>
              </div>
            </div>

            {/* Horizontal Sub-Views Tabs (Shown for Destinations with >1 Sub-View) */}
            {activeDomain.items.length > 1 && (
              <div
                role="tablist"
                aria-label={`${activeDomain.label} sections`}
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin"
              >
                {activeDomain.items.map((tab) => {
                  const isActive =
                    activeSubTab === tab.id ||
                    (tab.id === "marketing-overview" &&
                      activeSubTab.startsWith("marketing-")) ||
                    (tab.id === "production-jobs" &&
                      ["queue", "review", "attention"].includes(activeSubTab)) ||
                    (tab.id === "public-site" &&
                      ["homepage", "portfolio"].includes(activeSubTab)) ||
                    (tab.id === "settings" &&
                      ["feature-flags", "activity"].includes(activeSubTab)) ||
                    (tab.id === "diagnostics" &&
                      ["system-health", "systems-inventory"].includes(activeSubTab));

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveSubTab(tab.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)] font-bold"
                          : "bg-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40 border border-transparent"
                      }`}
                    >
                      <span className={isActive ? "text-[var(--accent-pill-text)]" : "text-[var(--bento-muted)]"}>
                        {tab.icon}
                      </span>
                      <span>{tab.label}</span>
                      {tab.badge && (
                        <span className="font-mono tabular-nums text-[10px] opacity-80">
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex-1 w-full max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
            {adminNotice && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 ${
                  adminNotice.type === "error"
                    ? "border-red-500/40 bg-red-500/10 text-red-300"
                    : adminNotice.type === "success"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-theme-main bg-theme-card text-theme-main"
                }`}
              >
                <span>{adminNotice.msg}</span>
                <button
                  type="button"
                  onClick={() => setAdminNotice(null)}
                  className="text-theme-muted hover:text-theme-main p-0.5 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* 1. HQ HOME DESTINATION */}
            {activeDomain.id === "overview" && (
              <AdminOverviewTab
                stats={stats}
                loading={loading}
                onRefresh={fetchOverviewStats}
                onNavigateTab={(tabId, opts) => navigateAdmin(tabId as AdminSubTab, opts)}
              />
            )}

            {/* 2. ARTISTS DESTINATION */}
            {activeDomain.id === "artists" && (
              <div className="space-y-5 animate-fadeIn">
                {/* Connected Artist Context Bar */}
                {artistContext && (
                  <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] uppercase font-bold text-[var(--accent-pill-text)]">
                        Connected Artist Context:
                      </span>
                      <span className="font-bold text-[var(--bento-text)]">{artistContext.name}</span>
                      {artistContext.email && (
                        <span className="font-mono text-[11px] text-[var(--bento-muted)]">
                          ({artistContext.email})
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          navigateAdmin("users", {
                            search: artistContext.email || artistContext.name,
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          activeSubTab === "users"
                            ? "bg-theme-accent text-white"
                            : "border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)]"
                        }`}
                      >
                        Accounts &amp; Roles
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigateAdmin("ws-mgmt", {
                            search: artistContext.name,
                            workspaceId: artistContext.workspaceId || null,
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          activeSubTab === "ws-mgmt"
                            ? "bg-theme-accent text-white"
                            : "border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)]"
                        }`}
                      >
                        Workspaces &amp; Releases
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateAdmin("lifecycle-command")}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          activeSubTab === "lifecycle-command"
                            ? "bg-theme-accent text-white"
                            : "border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)]"
                        }`}
                      >
                        Artist Lifecycle
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigateAdmin("support", {
                            search: artistContext.name || artistContext.email,
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          activeSubTab === "support"
                            ? "bg-theme-accent text-white"
                            : "border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)]"
                        }`}
                      >
                        Support
                      </button>
                      <button
                        type="button"
                        onClick={() => setArtistContext(null)}
                        className="p-1 text-[var(--bento-muted)] hover:text-rose-500 cursor-pointer ml-1"
                        title="Clear connected artist context"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {activeSubTab === "users" && (
                  <UserManagementTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialSearch={contextSearch}
                    onClearInitialSearch={() => setContextSearch(null)}
                    onOpenWorkspace={(wsName, wsId) => {
                      setArtistContext((prev) => ({
                        name: wsName,
                        workspaceId: wsId,
                        email: prev?.email,
                      }));
                      navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null });
                    }}
                    onOpenSupport={(userEmail) => {
                      setArtistContext((prev) => ({
                        name: prev?.name || userEmail,
                        workspaceId: prev?.workspaceId,
                        email: userEmail,
                      }));
                      navigateAdmin("support", { search: userEmail });
                    }}
                  />
                )}

                {activeSubTab === "ws-mgmt" && (
                  <WorkspaceManagementTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialSearch={contextSearch}
                    onClearInitialSearch={() => setContextSearch(null)}
                    initialWorkspaceId={contextWorkspaceId}
                    onClearInitialWorkspace={() => setContextWorkspaceId(null)}
                    onOpenArtworkStudio={(wsId) => navigateAdmin("artist-artwork", { workspaceId: wsId })}
                    onOpenOpsWorkspace={(wsId) => navigateAdmin("operations", { workspaceId: wsId })}
                    onOpenWorkspaceBilling={(wsName) => navigateAdmin("billing", { search: wsName })}
                    onOpenUserAccount={(email) => {
                      setArtistContext((prev) => ({
                        name: prev?.name || email,
                        workspaceId: prev?.workspaceId,
                        email,
                      }));
                      navigateAdmin("users", { search: email });
                    }}
                    onOpenSupport={(wsName) => {
                      setArtistContext((prev) => ({
                        name: wsName,
                        workspaceId: prev?.workspaceId,
                        email: prev?.email,
                      }));
                      navigateAdmin("support", { search: wsName });
                    }}
                  />
                )}

                {activeSubTab === "lifecycle-command" && (
                  <LifecycleCommandTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                  />
                )}

                {activeSubTab === "support" && (
                  <SupportViewTab
                    currentUserRole={effectiveRole}
                    initialSearch={contextSearch}
                    onClearInitialSearch={() => setContextSearch(null)}
                    onOpenWorkspace={(wsName, wsId) => {
                      setArtistContext((prev) => ({
                        name: wsName,
                        workspaceId: wsId,
                        email: prev?.email,
                      }));
                      navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null });
                    }}
                  />
                )}
              </div>
            )}

            {/* 3. CREATIVE DEPARTMENT DESTINATION (Identity, Artwork Engine, Content Studio, Templates, KH Sessions, Audio QA, Studio Config) */}
            {activeDomain.id === "creative-department" && (
              <div className="space-y-5 animate-fadeIn">
                {activeSubTab === "creative-identity" && (
                  <CreativeIdentityHub
                    currentUserRole={effectiveRole}
                    initialWorkspaceId={contextWorkspaceId}
                    onClearInitialWorkspace={() => setContextWorkspaceId(null)}
                    onOpenWorkspace={(wsName, wsId) =>
                      navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId })
                    }
                    onOpenArtworkStudio={(wsId) =>
                      navigateAdmin("artist-artwork", { workspaceId: wsId })
                    }
                    onNotify={(m, t) =>
                      setAdminNotice({ msg: m, type: t === "error" || t === "success" ? t : "info" })
                    }
                    onRefreshStats={fetchOverviewStats}
                  />
                )}
                {(activeSubTab === "artist-artwork" || activeSubTab === "studio-tools") && (
                  <ArtistArtworkAdminPanel
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialWorkspaceId={contextWorkspaceId}
                    initialSubTab="studio"
                    hideContentEngineTab={true}
                  />
                )}
                {activeSubTab === "content-engine" && (
                  <ArtistArtworkAdminPanel
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialWorkspaceId={contextWorkspaceId}
                    lockedSubTab="content-engine"
                  />
                )}
                {activeSubTab === "templates-masters" && (
                  <TemplateIntelligencePanel
                    currentUserRole={effectiveRole}
                    initialWorkspaceId={contextWorkspaceId}
                    onNotify={(m, t) =>
                      setAdminNotice({ msg: m, type: t === "error" || t === "success" ? t : "info" })
                    }
                  />
                )}
                {activeSubTab === "document-templates" && (
                  <DocumentTemplateManagementTab currentUserRole={effectiveRole} />
                )}
                {activeSubTab === "kh-sessions" && (
                  <AdminKhSessionsPanel currentUserRole={effectiveRole} />
                )}
                {activeSubTab === "audio" && (
                  <OpsConsole
                    section="audio"
                    hideTopNav={true}
                    canProduction={canAccessProduction}
                    currentUserRole={effectiveRole}
                    onSelectSection={(sec) => navigateAdmin(sec)}
                  />
                )}
                {activeSubTab === "production-config" && (
                  <ProductionConfigTab
                    currentUserRole={effectiveRole}
                    onOpenBillingCatalog={() => navigateAdmin("billing")}
                  />
                )}
              </div>
            )}

            {/* 5. RELEASES & CAMPAIGNS DESTINATION */}
            {activeDomain.id === "production" && (
              <div className="space-y-5 animate-fadeIn">
                {/* Sub-View: Campaigns */}
                {activeSubTab === "campaigns" && (
                  <ProductionCenter
                    initialMode="campaigns"
                    hideModeSwitcher={true}
                    onNotify={(m, t) =>
                      setAdminNotice({ msg: m, type: t === "error" || t === "success" ? t : "info" })
                    }
                  />
                )}

                {/* Sub-View: Requests */}
                {activeSubTab === "requests" && (
                  <OpsConsole
                    section="requests"
                    hideTopNav={true}
                    canProduction={canAccessProduction}
                    currentUserRole={effectiveRole}
                    openProduction={(jobId) => navigateAdmin("production-jobs", { jobId })}
                    onOpenArtworkStudio={(wsId) => navigateAdmin("artist-artwork", { workspaceId: wsId })}
                    onOpenWorkspaceBilling={(wsName) => navigateAdmin("billing", { search: wsName })}
                    onOpenWorkspaceAdmin={(wsName, wsId) =>
                      navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null })
                    }
                  />
                )}

                {/* Sub-View: Work Queue */}
                {(activeSubTab === "production-jobs" ||
                  activeSubTab === "queue" ||
                  activeSubTab === "attention" ||
                  activeSubTab === "review") && (
                  <ProductionCenter
                    initialMode="jobs"
                    initialQueueFilter={
                      activeSubTab === "attention"
                        ? "attention"
                        : activeSubTab === "review"
                        ? "internal_review"
                        : undefined
                    }
                    hideModeSwitcher={true}
                    initialJobId={pendingJobId}
                    onClearJob={() => setPendingJobId(null)}
                    onNotify={(m, t) =>
                      setAdminNotice({ msg: m, type: t === "error" || t === "success" ? t : "info" })
                    }
                  />
                )}

                {/* Sub-View: Deliveries */}
                {activeSubTab === "deliveries" && (
                  <ProductionCenter
                    initialMode="deliveries"
                    hideModeSwitcher={true}
                    onNotify={(m, t) =>
                      setAdminNotice({ msg: m, type: t === "error" || t === "success" ? t : "info" })
                    }
                  />
                )}

                {/* Legacy Operations Ledgers (projects, library, studio, search, operations) */}
                {canAccessProduction &&
                  (OPS_SECTIONS.includes(safeSubTab as OpsSection) &&
                    safeSubTab !== "requests" &&
                    safeSubTab !== "audio" &&
                    safeSubTab !== "queue" &&
                    safeSubTab !== "review" &&
                    safeSubTab !== "attention" &&
                    safeSubTab !== "deliveries") && (
                    <OpsConsole
                      section={safeSubTab as OpsSection}
                      canProduction={canAccessProduction}
                      currentUserRole={effectiveRole}
                      onSelectSection={(sec) => navigateAdmin(sec)}
                      initialWorkspaceId={contextWorkspaceId}
                      onClearWorkspace={() => setContextWorkspaceId(null)}
                      openProduction={(jobId) => navigateAdmin("production-jobs", { jobId })}
                      onOpenArtworkStudio={(wsId) => navigateAdmin("artist-artwork", { workspaceId: wsId })}
                      onOpenWorkspaceBilling={(wsName) => navigateAdmin("billing", { search: wsName })}
                      onOpenWorkspaceAdmin={(wsName, wsId) =>
                        navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null })
                      }
                    />
                  )}

                {/* Collapsible Advanced: Operations Ledgers & Global Search (only inside Work Queue / Ops views) */}
                {canAccessProduction &&
                  (activeSubTab === "production-jobs" ||
                    activeSubTab === "queue" ||
                    activeSubTab === "operations") && (
                  <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedOpsLedgers((prev) => !prev)}
                      aria-expanded={showAdvancedOpsLedgers}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bento-elevated)]/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <Database className="w-4 h-4 text-theme-accent shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-theme-main">
                            Advanced: Operations Ledgers &amp; Global Search
                          </div>
                          <div className="text-[11px] text-theme-muted">
                            Historical project ledgers, delivered asset library, customer directory, and ops search.
                          </div>
                        </div>
                      </div>
                      {showAdvancedOpsLedgers ? (
                        <ChevronDown className="w-4 h-4 text-theme-muted shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-theme-muted shrink-0" />
                      )}
                    </button>

                    {showAdvancedOpsLedgers && (
                      <div className="border-t border-[var(--bento-border)] p-4">
                        <OpsConsole
                          section="projects"
                          canProduction={canAccessProduction}
                          currentUserRole={effectiveRole}
                          onSelectSection={(sec) => navigateAdmin(sec)}
                          openProduction={(jobId) => navigateAdmin("production-jobs", { jobId })}
                        />
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}

            {/* 4. KH / CULTURE DESTINATION */}
            {activeDomain.id === "culture" && (
              <div className="space-y-5 animate-fadeIn">
                {activeSubTab === "cms" && (
                  <CmsAdminTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialMode="blog"
                    hideModeSwitcher={true}
                    onOpenPlatformSettings={() => navigateAdmin("settings")}
                  />
                )}

                {activeSubTab === "growth-discovery" && (
                  <div className="space-y-5">
                    <AdminGrowthDiscoveryTab
                      currentUserRole={effectiveRole}
                      onRefreshStats={fetchOverviewStats}
                    />
                    <div className="pt-4 border-t border-theme-main">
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

                {activeSubTab === "culture-community" && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 text-xs">
                      <span className="text-[var(--bento-muted)]">
                        KH Sessions production tools now live directly in <strong className="text-[var(--bento-text)]">Creative Department</strong>.
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateAdmin("kh-sessions")}
                        className="text-[var(--accent-pill-text)] font-bold hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Open KH Sessions →
                      </button>
                    </div>
                    <CultureGrowthStudio
                      currentUserRole={effectiveRole}
                      posts={[]}
                      onPostsUpdated={() => {}}
                      onRefreshStats={fetchOverviewStats}
                      initialTab="submissions"
                      hideTabStrip={false}
                    />
                  </div>
                )}

                {activeSubTab === "culture-promotions" && (
                  <CultureGrowthStudio
                    currentUserRole={effectiveRole}
                    posts={[]}
                    onPostsUpdated={() => {}}
                    onRefreshStats={fetchOverviewStats}
                    initialTab="promotions"
                    hideTabStrip={true}
                  />
                )}
                {safeSubTab.startsWith("marketing-") && (
                  <KhMarketingStudio
                    section={safeSubTab.replace("marketing-", "") as KhMarketingSection}
                    onChangeSection={(nextSection) =>
                      navigateAdmin(`marketing-${nextSection}` as AdminSubTab)
                    }
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                  />
                )}
              </div>
            )}

            {/* 8. FINANCE & PLATFORM DESTINATION */}
            {activeDomain.id === "finance-settings" && (
              <div className="space-y-5 animate-fadeIn">
                {activeSubTab === "billing" && (
                  <BillingAdminTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    initialSearch={contextSearch}
                    onOpenWorkspace={(wsName) => navigateAdmin("ws-mgmt", { search: wsName })}
                  />
                )}

                {(activeSubTab === "public-site" ||
                  activeSubTab === "homepage" ||
                  activeSubTab === "portfolio") && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-main pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { id: "homepage" as const, label: "Homepage Experience", icon: BookOpen },
                          { id: "portfolio" as const, label: "Portfolio Showcase", icon: Briefcase },
                        ].map((t) => {
                          const Icon = t.icon;
                          const active = publicSiteView === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setPublicSiteView(t.id);
                                navigateAdmin(t.id);
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                                active
                                  ? "bg-theme-accent text-white font-bold"
                                  : "border border-theme-main text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{t.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateAdmin("marketing-seo")}
                        className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        SEO &amp; Discoverability (in KH Marketing) →
                      </button>
                    </div>

                    {publicSiteView === "homepage" && (
                      <HomepageExperienceTab
                        currentUserRole={effectiveRole}
                        onRefreshStats={fetchOverviewStats}
                        onOpenPublicHome={onOpenPublicHome}
                      />
                    )}
                    {publicSiteView === "portfolio" && (
                      <CmsAdminTab
                        currentUserRole={effectiveRole}
                        onRefreshStats={fetchOverviewStats}
                        initialMode="portfolio"
                        hideModeSwitcher={true}
                      />
                    )}
                  </div>
                )}

                {activeSubTab === "comms-integrations" && (
                  <OutboxIntegrationsTab
                    currentUserRole={effectiveRole}
                    onRefreshStats={fetchOverviewStats}
                    onOpenInventory={() => navigateAdmin("diagnostics")}
                  />
                )}

                {(activeSubTab === "settings" ||
                  activeSubTab === "feature-flags" ||
                  activeSubTab === "activity") && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 border-b border-theme-main pb-3">
                      {[
                        { id: "settings" as const, label: "Platform Guardrails", icon: Lock },
                        { id: "feature-flags" as const, label: "Feature Flags", icon: Flag },
                        { id: "activity" as const, label: "Audit & Activity Logs", icon: ShieldCheck },
                      ].map((t) => {
                        const Icon = t.icon;
                        const active = platformSettingsView === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setPlatformSettingsView(t.id);
                              navigateAdmin(t.id);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                              active
                                ? "bg-theme-accent text-white font-bold"
                                : "border border-theme-main text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{t.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {platformSettingsView === "settings" && (
                      <PlatformSettingsTab currentUserRole={effectiveRole} />
                    )}
                    {platformSettingsView === "feature-flags" && (
                      <FeatureFlagsTab currentUserRole={effectiveRole} />
                    )}
                    {platformSettingsView === "activity" && (
                      <PlatformActivityTab currentUserRole={effectiveRole} />
                    )}
                  </div>
                )}

                {(activeSubTab === "diagnostics" ||
                  activeSubTab === "system-health" ||
                  activeSubTab === "systems-inventory") && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 border-b border-theme-main pb-3">
                      {[
                        { id: "system-health" as const, label: "System Health Telemetry", icon: Cpu },
                        { id: "systems-inventory" as const, label: "Complete Systems Inventory", icon: Boxes },
                      ].map((t) => {
                        const Icon = t.icon;
                        const active = diagnosticsView === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setDiagnosticsView(t.id);
                              navigateAdmin(t.id);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                              active
                                ? "bg-theme-accent text-white font-bold"
                                : "border border-theme-main text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{t.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {diagnosticsView === "system-health" && <SystemHealthTab />}
                    {diagnosticsView === "systems-inventory" && (
                      <SystemInventoryTab currentUserRole={effectiveRole} />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* QUICK-JUMP COMMAND MODAL (⌘K / Ctrl+K) */}
      {isQuickJumpOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-start justify-center pt-20 p-4"
          onClick={() => setIsQuickJumpOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick jump to Admin capabilities"
            className="workspace-os-glass w-full max-w-lg shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-[var(--bento-border)] flex items-center gap-2">
              <Search className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
              <input
                type="text"
                autoFocus
                aria-label="Search Admin HQ capabilities"
                value={navSearch}
                onChange={(e) => {
                  setNavSearch(e.target.value);
                  setSelectedQuickIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSelectedQuickIndex((prev) =>
                      Math.min(prev + 1, Math.max(0, quickSearchMatches.length - 1))
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSelectedQuickIndex((prev) => Math.max(prev - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    const target = quickSearchMatches[selectedQuickIndex];
                    if (target) {
                      navigateAdmin(target.id, target.opts);
                      setIsQuickJumpOpen(false);
                    }
                  }
                }}
                placeholder="Search destinations, tools, artists, or releases..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-[var(--bento-text)] placeholder:text-[var(--bento-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsQuickJumpOpen(false)}
                className="text-[11px] font-mono text-[var(--bento-muted)] hover:text-[var(--bento-text)] px-2 py-0.5 rounded border border-[var(--bento-border)] cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div
              role="listbox"
              aria-label="Matching Admin HQ modules"
              className="max-h-80 overflow-y-auto divide-y divide-[var(--bento-border)]"
            >
              {quickSearchMatches.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--bento-muted)]">
                  No Admin modules or artists matched "{navSearch}".
                </div>
              ) : (
                quickSearchMatches.map((item, idx) => {
                  const isSelected = idx === selectedQuickIndex;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        navigateAdmin(item.id, item.opts);
                        setIsQuickJumpOpen(false);
                      }}
                      onMouseEnter={() => setSelectedQuickIndex(idx)}
                      className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[var(--accent-light)] text-[var(--bento-text)]"
                          : "hover:bg-[var(--bento-elevated)]/40"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[var(--accent-pill-text)] shrink-0">{item.icon}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--bento-text)] truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-[var(--bento-muted)] truncate">
                            {item.description}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-[var(--bento-subtle)] shrink-0">
                        {item.domainLabel}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE DRAWER (6 Primary Groups) */}
      {isMobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin HQ navigation menu"
          className="fixed inset-0 z-50 flex md:hidden"
        >
          <div
            className="fixed inset-0 bg-black/75 transition-opacity"
            onClick={() => setIsMobileDrawerOpen(false)}
          />

          <div className="relative w-72 max-w-[85vw] bg-[var(--bento-bg)] border-r border-[var(--bento-border)] flex flex-col h-full shadow-2xl z-10">
            <div className="p-4 border-b border-[var(--bento-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeedohubLogo showText={false} size="xs" animateOnHover={false} />
                <div>
                  <h3 className="text-xs font-bold font-['Space_Grotesk'] text-[var(--bento-text)]">
                    ADMIN HQ
                  </h3>
                  <p className="text-[10px] text-[var(--bento-muted)]">6 Primary Groups</p>
                </div>
              </div>
              <button
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/50 transition-colors cursor-pointer"
                title="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {visibleDomains.map((hub) => {
                const isHubActive = activeDomain.id === hub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setActiveSubTab(hub.defaultTab);
                      setIsMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isHubActive
                        ? "bg-theme-accent text-white shadow-md font-bold"
                        : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={isHubActive ? "text-white" : "text-theme-muted"}>
                        {hub.icon}
                      </span>
                      <span>{hub.label}</span>
                    </div>
                    {hub.badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono tabular-nums font-bold ${
                          isHubActive
                            ? "bg-white/20 text-white"
                            : "bg-theme-elevated text-theme-muted"
                        }`}
                      >
                        {hub.badge}
                      </span>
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
          navigateAdmin((targetTab as AdminSubTab) || "overview", {
            jobId: jobId || null,
            workspaceId: workspaceId || undefined,
          });
        }}
      />
    </div>
  );
};