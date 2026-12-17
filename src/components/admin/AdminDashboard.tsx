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
  Music,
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
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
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
import { SeoDiscoverabilityTab } from "./SeoDiscoverabilityTab";
import { OutboxIntegrationsTab } from "./OutboxIntegrationsTab";
import { SystemInventoryTab } from "./SystemInventoryTab";
import { LifecycleCommandTab } from "./LifecycleCommandTab";
import { AdminGrowthDiscoveryTab } from "./AdminGrowthDiscoveryTab";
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
  | "brand-room"
  | "cms"
  | "homepage"
  | "seo"
  | "growth-discovery"
  | "comms-integrations"
  | "systems-inventory"
  | "activity"
  | "support"
  | "system-health"
  | "feature-flags"
  | "settings";

export type AdminDomainId =
  | "overview"
  | "artists"
  | "operations"
  | "growth"
  | "finance"
  | "platform";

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
  "brand-room": "brand-room",
  cms: "cms",
  homepage: "homepage",
  seo: "seo",
  "growth-discovery": "growth-discovery",
  "comms-integrations": "integrations",
  "systems-inventory": "inventory",
  activity: "activity",
  support: "support",
  "system-health": "system-health",
  "feature-flags": "feature-flags",
  settings: "settings",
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
  const [expandedDomain, setExpandedDomain] = useState<AdminDomainId | null>(null);
  const [mobileExpandedDomain, setMobileExpandedDomain] = useState<
    AdminDomainId | "__none__" | null
  >(null);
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
    const normalized = tab === "brand-room" ? "artist-artwork" : tab;
    const safeTab =
      !canAccessProduction && PRODUCTION_ONLY_TABS.has(normalized) ? "overview" : normalized;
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
    }
  }, [isQuickJumpOpen]);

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
      // Ignore abort / transient fetch errors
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
    const timer = setInterval(() => void fetchAdminUnreadCount(controller.signal), 30000);
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const onChanged = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => void fetchAdminUnreadCount(controller.signal), 300);
    };
    window.addEventListener("keedohub:notifications-changed", onChanged);
    return () => {
      controller.abort();
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(timer);
      window.removeEventListener("keedohub:notifications-changed", onChanged);
    };
  }, [effectiveRole]);

  const alertsCount = stats?.operationalAlerts?.length || 0;

  // Unified 6-Domain Admin HQ Architecture (zero orphaned capabilities)
  const domainHubs: DomainHub[] = useMemo(
    () => [
      {
        id: "overview",
        label: "HQ Home",
        icon: <Compass className="w-4 h-4" />,
        summary: "Operational triage, blockers, live queues, and platform pulse",
        defaultTab: "overview",
        badge: alertsCount > 0 ? `${alertsCount}` : undefined,
        items: [
          {
            id: "overview",
            label: "Triage & Pulse",
            shortLabel: "Triage",
            icon: <Activity className="w-3.5 h-3.5" />,
            description: "Actionable studio, billing, moderation, support, and readiness triage",
          },
        ],
      },
      {
        id: "artists",
        label: "Artists & Support",
        icon: <Users className="w-4 h-4" />,
        summary: "Artist accounts, workspaces, releases, lifecycle telemetry, and support queue",
        defaultTab: "ws-mgmt",
        badge: stats && stats.openSupportTickets > 0 ? `${stats.openSupportTickets}` : stats ? `${stats.totalUsers}` : undefined,
        items: [
          {
            id: "users",
            label: "Accounts & Roles",
            shortLabel: "Accounts",
            icon: <Users className="w-3.5 h-3.5" />,
            badge: stats ? `${stats.totalUsers}` : undefined,
            description: "Staff role governance, account status controls, and workspace memberships",
          },
          {
            id: "ws-mgmt",
            label: "Workspaces & Releases",
            shortLabel: "Workspaces",
            icon: <HardDrive className="w-3.5 h-3.5" />,
            badge: stats ? `${stats.totalWorkspaces}` : undefined,
            description: "Inspect artist workspaces, release blueprints, diagnostics, and status controls",
          },
          {
            id: "lifecycle-command",
            label: "Lifecycle & Activation",
            shortLabel: "Lifecycle",
            icon: <TrendingUp className="w-3.5 h-3.5" />,
            description: "Artist onboarding funnel, 12-state activation distribution, and retention sweeps",
          },
          {
            id: "support",
            label: "Support Queue",
            shortLabel: "Support",
            icon: <LifeBuoy className="w-3.5 h-3.5" />,
            badge: stats && stats.openSupportTickets > 0 ? `${stats.openSupportTickets}` : undefined,
            description: "Artist support tickets, sanitized diagnostics, and operator resolutions",
          },
        ],
      },
      {
        id: "operations",
        label: "Studio & Production",
        icon: <Factory className="w-4 h-4" />,
        summary: "Ops pipeline, creative requests, production engine, artwork studio, and document templates",
        defaultTab: canAccessProduction ? "operations" : "artist-artwork",
        badge: stats?.pendingApprovals ? `${stats.pendingApprovals}` : undefined,
        items: [
          {
            id: "operations",
            label: "Ops Console",
            shortLabel: "Ops",
            icon: <LayoutDashboard className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Live dispatch, attention queue, review, deliveries, audio QA, and ops search",
          },
          {
            id: "requests",
            label: "Creative Requests",
            shortLabel: "Requests",
            icon: <FolderOpen className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Artist project and deliverable briefs awaiting studio triage and assignment",
          },
          {
            id: "production-jobs",
            label: "Production Engine",
            shortLabel: "Production",
            icon: <Wrench className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Job execution, art direction console, QC checklists, versions, and final delivery",
          },
          {
            id: "artist-artwork",
            label: "Artwork & Content Studio",
            shortLabel: "Artwork",
            icon: <Wand2 className="w-3.5 h-3.5" />,
            description: "Admin artwork studio, visual directions, master catalog, and workspace content engine",
          },
          {
            id: "document-templates",
            label: "Document Studio",
            shortLabel: "Documents",
            icon: <FileText className="w-3.5 h-3.5" />,
            description: "Document templates, live layout builder, artist doc requests, and issued deliverables",
          },
        ],
      },
      {
        id: "growth",
        label: "KH / CULTURE & Growth",
        icon: <Megaphone className="w-4 h-4" />,
        summary: "KH / CULTURE journal, portfolio, artist opportunities, feed announcements, homepage, and SEO",
        defaultTab: "cms",
        items: [
          {
            id: "cms",
            label: "Editorial & CMS",
            shortLabel: "Editorial",
            icon: <FileEdit className="w-3.5 h-3.5" />,
            description: "Manage KH / CULTURE journal articles, Culture Growth Studio, and portfolio case studies",
          },
          {
            id: "growth-discovery",
            label: "Opportunities & Feed",
            shortLabel: "Discovery",
            icon: <Award className="w-3.5 h-3.5" />,
            description: "Opportunities, artist feed announcements, curators, playlists, and moderation reports",
          },
          {
            id: "homepage",
            label: "Homepage Experience",
            shortLabel: "Homepage",
            icon: <BookOpen className="w-3.5 h-3.5" />,
            description: "Configure, preview, and publish live public homepage variants and sections",
          },
          {
            id: "seo",
            label: "SEO & Discoverability",
            shortLabel: "SEO",
            icon: <Globe className="w-3.5 h-3.5" />,
            description: "Canonical URLs, route metadata, sitemap, robots.txt, and JSON-LD schema audit",
          },
        ],
      },
      {
        id: "finance",
        label: "Billing & Plans",
        icon: <CreditCard className="w-4 h-4" />,
        summary: "Paystack/Flutterwave reconciliation, subscriptions, overrides, catalog pricing, and studios",
        defaultTab: "billing",
        items: [
          {
            id: "billing",
            label: "Subscriptions & Gateways",
            shortLabel: "Billing",
            icon: <CreditCard className="w-3.5 h-3.5" />,
            description: "Subscriptions, transaction reconciliation, webhooks, Pro overrides, and plan catalog",
          },
          {
            id: "production-config",
            label: "Studios & Plan Matrix",
            shortLabel: "Config",
            icon: <Sliders className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Production studio routing, priorities, request categories, and plan quota sync",
          },
        ],
      },
      {
        id: "platform",
        label: "Platform & Governance",
        icon: <Settings className="w-4 h-4" />,
        summary: "System health, outbox & integrations, connections inventory, feature flags, audit logs, and guardrails",
        defaultTab: "system-health",
        items: [
          {
            id: "system-health",
            label: "System Health",
            shortLabel: "Health",
            icon: <Cpu className="w-3.5 h-3.5" />,
            description: "Database telemetry, AI readiness, storage health, and deployment blockers",
          },
          {
            id: "comms-integrations",
            label: "Outbox & Integrations",
            shortLabel: "Integrations",
            icon: <MailCheck className="w-3.5 h-3.5" />,
            description: "Email outbox retries, payment gateways, AI status, and music connector posture",
          },
          {
            id: "systems-inventory",
            label: "Systems Inventory",
            shortLabel: "Inventory",
            icon: <Boxes className="w-3.5 h-3.5" />,
            description: "Complete runtime system & connector verification matrix",
          },
          {
            id: "feature-flags",
            label: "Feature Flags",
            shortLabel: "Flags",
            icon: <Flag className="w-3.5 h-3.5" />,
            description: "Toggle feature rollouts and progressive capability percentages",
          },
          {
            id: "activity",
            label: "Audit & Activity Logs",
            shortLabel: "Audit Logs",
            icon: <ShieldCheck className="w-3.5 h-3.5" />,
            description: "Immutable admin audit trail and platform-wide tenant activity feed",
          },
          {
            id: "settings",
            label: "Platform Guardrails",
            shortLabel: "Guardrails",
            icon: <Lock className="w-3.5 h-3.5" />,
            description: "Super-admin maintenance mode, signup gates, upload/AI limits, and demo reset",
          },
        ],
      },
    ],
    [stats, alertsCount, canAccessProduction]
  );

  // Filter items by role permission (`productionOnly`) and omit empty hubs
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
    activeSubTab === "brand-room"
      ? "artist-artwork"
      : !canAccessProduction && PRODUCTION_ONLY_TABS.has(activeSubTab)
      ? "overview"
      : activeSubTab;

  const activeDomain = useMemo(() => {
    if (OPS_SECTIONS.includes(safeSubTab as OpsSection) && safeSubTab !== "requests") {
      return visibleDomains.find((hub) => hub.id === "operations") || visibleDomains[0];
    }
    return (
      visibleDomains.find((hub) => hub.items.some((item) => item.id === safeSubTab)) ||
      visibleDomains[0]
    );
  }, [visibleDomains, safeSubTab]);

  const activeItem = useMemo(() => {
    const exact = activeDomain.items.find((item) => item.id === safeSubTab);
    if (exact) return exact;
    if (OPS_SECTIONS.includes(safeSubTab as OpsSection)) {
      return activeDomain.items.find((item) => item.id === "operations") || activeDomain.items[0];
    }
    return activeDomain.items[0];
  }, [activeDomain, safeSubTab]);

  const allFlatItems = useMemo(() => {
    const domainItems = visibleDomains.flatMap((hub) =>
      hub.items.map((item) => ({
        ...item,
        domainId: hub.id,
        domainLabel: hub.label,
      }))
    );
    if (!canAccessProduction) return domainItems;
    const opsSubShortcuts: Array<(typeof domainItems)[number]> = [
      { id: "attention", label: "Ops · Attention Queue", shortLabel: "Attention", icon: <AlertTriangle className="w-3.5 h-3.5" />, description: "Missing briefs, unassigned jobs, and overdue production items", domainId: "operations", domainLabel: "Studio & Production" },
      { id: "queue", label: "Ops · Production Queue", shortLabel: "Queue", icon: <Layers className="w-3.5 h-3.5" />, description: "Filter and transition active production jobs", domainId: "operations", domainLabel: "Studio & Production" },
      { id: "review", label: "Ops · QC & Review", shortLabel: "Review", icon: <Eye className="w-3.5 h-3.5" />, description: "Internal QC and client review approvals", domainId: "operations", domainLabel: "Studio & Production" },
      { id: "deliveries", label: "Ops · Deliveries Vault", shortLabel: "Deliveries", icon: <FolderOpen className="w-3.5 h-3.5" />, description: "Completed delivery history and delivered versions", domainId: "operations", domainLabel: "Studio & Production" },
      { id: "projects", label: "Ops · Global Projects", shortLabel: "Projects", icon: <Briefcase className="w-3.5 h-3.5" />, description: "Cross-workspace production project ledger", domainId: "operations", domainLabel: "Studio & Production" },
      { id: "library", label: "Ops · Delivered Assets", shortLabel: "Assets", icon: <Database className="w-3.5 h-3.5" />, description: "Global delivered customer asset ledger", domainId: "operations", domainLabel: "Studio & Production" },
      { id: "audio", label: "Ops · Audio QA Inspector", shortLabel: "Audio QA", icon: <AudioLines className="w-3.5 h-3.5" />, description: "Client-side audio sample rate, peak & clipping inspection", domainId: "operations", domainLabel: "Studio & Production" },
      { id: "search", label: "Ops · Global Search", shortLabel: "Search", icon: <Search className="w-3.5 h-3.5" />, description: "Search customers, workspaces, requests, projects & assets", domainId: "operations", domainLabel: "Studio & Production" },
    ];
    return [...domainItems, ...opsSubShortcuts];
  }, [visibleDomains, canAccessProduction]);

  const quickSearchMatches = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return allFlatItems;
    const score = (item: (typeof allFlatItems)[number]) => {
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
      .sort((a, b) => score(b) - score(a));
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
                <span>Return to Customer Workspace</span>
              </button>
            </div>
          )}

          <div className="pt-4 border-t border-[var(--bento-border)] text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-2 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
              <span>Authorized Staff Access</span>
            </h2>
            <ul className="text-xs text-[var(--bento-muted)] space-y-2 leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full border border-[var(--bento-border)] text-center shrink-0 font-mono font-bold text-[10px] text-[var(--bento-text)] flex items-center justify-center mt-0.5">
                  1
                </span>
                <span>
                  <strong>Staff Authentication:</strong> Sign in with an authorized{" "}
                  <code className="text-[var(--accent-pill-text)]">super_admin</code>,{" "}
                  <code className="text-[var(--bento-text)]">admin</code>, or{" "}
                  <code className="text-amber-500">support</code> account.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full border border-[var(--bento-border)] text-center shrink-0 font-mono font-bold text-[10px] text-[var(--bento-text)] flex items-center justify-center mt-0.5">
                  2
                </span>
                <span>
                  <strong>Environment Bootstrap:</strong> Configure{" "}
                  <code className="text-emerald-500">ADMIN_BOOTSTRAP_EMAIL</code> &amp;{" "}
                  <code className="text-emerald-500">ADMIN_BOOTSTRAP_PASSWORD</code> in runtime secrets.
                </span>
              </li>
            </ul>
          </div>
        </section>

        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          adminContext={true}
        />
      </main>
    );
  }

  const getRoleBadge = (role: SystemAdminRole) => {
    switch (role) {
      case "super_admin":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-red-500/15 text-red-400 border border-red-500/40 flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" /> SUPER ADMIN
          </span>
        );
      case "admin":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-theme-elevated text-theme-main border border-theme-main flex items-center gap-1">
            <Shield className="w-3 h-3 text-theme-accent" /> ADMIN
          </span>
        );
      case "support":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-amber-500/15 text-amber-400 border border-amber-500/40 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> SUPPORT
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono text-theme-muted bg-theme-elevated border border-theme-main">
            STANDARD
          </span>
        );
    }
  };

  return (
    <div className="relative min-h-screen bg-theme-main text-theme-main flex flex-col antialiased">
      {/* Subtle architectural dots backdrop behind transparent Admin OS surfaces */}
      <div className="pointer-events-none fixed inset-0 bg-bento-dots opacity-25 z-0" />

      {/* SINGLE COMPACT OS TOP COMMAND BAR (56px) */}
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--bento-border)] bg-[var(--bento-card)] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setIsMobileDrawerOpen(true)}
            className="p-2 rounded-lg border border-[var(--bento-border)] hover:bg-[var(--bento-elevated)]/50 text-[var(--bento-muted)] hover:text-[var(--bento-text)] md:hidden transition-colors cursor-pointer shrink-0"
            aria-label="Open admin menu"
            title="Browse Admin HQ domains"
          >
            <Menu className="w-4 h-4 text-[var(--accent-pill-text)]" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("overview")}
            className="flex items-center gap-2 min-w-0 cursor-pointer group"
            title="Admin HQ Overview"
          >
            <KeedohubLogo showText={false} size="xs" animateOnHover={false} />
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-[var(--bento-text)] uppercase font-['Space_Grotesk'] shrink-0">
              Admin HQ
            </span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-[var(--bento-muted)] min-w-0 pl-2 border-l border-[var(--bento-border)]">
            <span className="truncate">{activeDomain.label}</span>
            <span>/</span>
            <span className="font-semibold text-[var(--bento-text)] truncate">{activeItem?.label}</span>
          </div>

          {(isDemo || user?.isDemo) && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-amber-500/15 text-amber-500 border border-amber-500/35 shrink-0">
              Sandbox Demo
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
            title={`Quick jump to any Admin capability (${isMac ? "⌘K" : "Ctrl+K"})`}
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
            title={
              adminUnreadCount > 0
                ? `Admin Alerts (${adminUnreadCount} unread)`
                : "Admin Alerts"
            }
            aria-label={
              adminUnreadCount > 0
                ? `Admin Alerts (${adminUnreadCount} unread)`
                : "Admin Alerts"
            }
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
              title="Switch to Workspace OS view"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Workspace OS</span>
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

          <div className="hidden sm:flex items-center">{getRoleBadge(effectiveRole)}</div>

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

      {/* MAIN ADMIN OS SHELL */}
      <div
        id="admin-container"
        className={`relative z-10 flex-1 w-full overflow-hidden grid transition-all duration-200 ${
          sidebarCollapsed ? "is-collapsed" : ""
        }`}
      >
        {/* 6-DOMAIN OS SIDEBAR */}
        <aside
          id="admin-sidebar"
          className="w-full min-w-0 flex flex-col h-[calc(100vh-56px)] sticky top-[56px] overflow-hidden z-20 bg-[var(--bento-bg)] border-r border-[var(--bento-border)]"
        >
          <div className="px-3 py-2.5 border-b border-[var(--bento-border)] flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                OS Domains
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

          <nav aria-label="Admin HQ primary domains" className="flex-1 overflow-y-auto p-2 space-y-1">
            {visibleDomains.map((hub) => {
              const isHubActive = activeDomain.id === hub.id;
              const isExpanded = expandedDomain === hub.id;
              const hasMultiple = hub.items.length > 1;

              return (
                <div key={hub.id} className="space-y-0.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSubTab(hub.defaultTab);
                        if (hasMultiple && !sidebarCollapsed) {
                          setExpandedDomain(hub.id);
                        }
                      }}
                      title={hub.label}
                      aria-current={isHubActive ? "page" : undefined}
                      className={`flex-1 group flex items-center rounded-xl transition-colors cursor-pointer ${
                        sidebarCollapsed
                          ? "justify-center p-2.5"
                          : "justify-between px-3 py-2"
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

                    {!sidebarCollapsed && hasMultiple && (
                      <button
                        type="button"
                        onClick={() => setExpandedDomain(isExpanded ? null : hub.id)}
                        aria-label={`Toggle ${hub.label} submodules`}
                        className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/50 cursor-pointer shrink-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Optional Inline Sub-List When Expanded */}
                  {!sidebarCollapsed && isExpanded && hasMultiple && (
                    <div className="pl-3.5 pr-1 py-1 space-y-0.5 ml-3 border-l border-[var(--bento-border)]">
                      {hub.items.map((sub) => {
                        const subActive = activeSubTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setActiveSubTab(sub.id)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                              subActive
                                ? "text-[var(--accent-pill-text)] font-semibold bg-[var(--accent-light)]"
                                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40"
                            }`}
                          >
                            <span className="truncate">{sub.label}</span>
                            {sub.badge && (
                              <span className="text-[10px] font-mono tabular-nums text-[var(--bento-subtle)]">
                                {sub.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="p-3 border-t border-[var(--bento-border)] bg-transparent text-[11px] text-[var(--bento-muted)] space-y-1.5">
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
              <p className="text-[10px] text-[var(--bento-subtle)] leading-tight">
                Use domain tabs or {isMac ? "⌘K" : "Ctrl+K"} for quick jump.
              </p>
            </div>
          )}
        </aside>

        {/* WORKSPACE PANE */}
        <main
          id="admin-main-content"
          className="w-full min-w-0 h-[calc(100vh-56px)] overflow-y-auto flex flex-col"
        >
          {/* CONTEXTUAL DOMAIN HEADER & HORIZONTAL SUB-NAVIGATION */}
          <div className="border-b border-[var(--bento-border)] bg-[var(--bento-card)] px-4 sm:px-6 lg:px-8 pt-3 pb-2.5 space-y-2.5 shrink-0">
            {/* Mobile Compact 6-Domain Strip (Visible < md when sidebar hidden) */}
            <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              {visibleDomains.map((hub) => {
                const isHubActive = activeDomain.id === hub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => setActiveSubTab(hub.defaultTab)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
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
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-[var(--bento-text)] font-['Space_Grotesk']">
                  {activeDomain.label === activeItem?.label
                    ? activeDomain.label
                    : `${activeDomain.label} · ${activeItem?.label}`}
                </h1>
                <p className="text-xs text-[var(--bento-muted)]">
                  {activeItem?.description || activeDomain.summary}
                </p>
              </div>
            </div>

            {/* Domain Contextual Sub-Tabs (Shown whenever active domain has >=2 capabilities) */}
            {activeDomain.items.length > 1 && (
              <div
                role="tablist"
                aria-label={`${activeDomain.label} sections`}
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin"
              >
                {activeDomain.items.map((tab) => {
                  const isActive =
                    activeSubTab === tab.id ||
                    (tab.id === "operations" &&
                      OPS_SECTIONS.includes(safeSubTab as OpsSection) &&
                      safeSubTab !== "requests");
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveSubTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)]"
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
            {OPS_SECTIONS.includes(safeSubTab as OpsSection) && (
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
            {safeSubTab === "overview" && (
              <AdminOverviewTab
                stats={stats}
                loading={loading}
                onRefresh={fetchOverviewStats}
                onNavigateTab={(tabId, opts) => navigateAdmin(tabId as AdminSubTab, opts)}
              />
            )}
            {safeSubTab === "artist-artwork" && (
              <ArtistArtworkAdminPanel
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                initialWorkspaceId={contextWorkspaceId}
              />
            )}
            {safeSubTab === "cms" && (
              <CmsAdminTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                onOpenPlatformSettings={() => navigateAdmin("settings")}
              />
            )}
            {safeSubTab === "homepage" && (
              <HomepageExperienceTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                onOpenPublicHome={onOpenPublicHome}
              />
            )}
            {safeSubTab === "seo" && (
              <SeoDiscoverabilityTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
            )}
            {safeSubTab === "growth-discovery" && (
              <AdminGrowthDiscoveryTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
            )}
            {safeSubTab === "systems-inventory" && (
              <SystemInventoryTab currentUserRole={effectiveRole} />
            )}
            {safeSubTab === "comms-integrations" && (
              <OutboxIntegrationsTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                onOpenInventory={() => navigateAdmin("systems-inventory")}
              />
            )}
            {safeSubTab === "production-jobs" && (
              <ProductionCenter
                onNotify={(m, t) =>
                  setAdminNotice({ msg: m, type: t === "error" || t === "success" ? t : "info" })
                }
                initialJobId={pendingJobId}
                onClearJob={() => setPendingJobId(null)}
              />
            )}
            {safeSubTab === "users" && (
              <UserManagementTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                onOpenWorkspace={(wsName, wsId) =>
                  navigateAdmin("ws-mgmt", { search: wsName, workspaceId: wsId || null })
                }
              />
            )}
            {safeSubTab === "ws-mgmt" && (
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
              />
            )}
            {safeSubTab === "lifecycle-command" && (
              <LifecycleCommandTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
              />
            )}
            {safeSubTab === "billing" && (
              <BillingAdminTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                initialSearch={contextSearch}
                onOpenWorkspace={(wsName) => navigateAdmin("ws-mgmt", { search: wsName })}
              />
            )}
            {safeSubTab === "activity" && (
              <PlatformActivityTab currentUserRole={effectiveRole} />
            )}
            {safeSubTab === "support" && <SupportViewTab currentUserRole={effectiveRole} />}
            {safeSubTab === "system-health" && <SystemHealthTab />}
            {safeSubTab === "feature-flags" && (
              <FeatureFlagsTab currentUserRole={effectiveRole} />
            )}
            {safeSubTab === "settings" && (
              <PlatformSettingsTab currentUserRole={effectiveRole} />
            )}
            {safeSubTab === "document-templates" && (
              <DocumentTemplateManagementTab currentUserRole={effectiveRole} />
            )}
            {safeSubTab === "production-config" && (
              <ProductionConfigTab
                currentUserRole={effectiveRole}
                onOpenBillingCatalog={() => navigateAdmin("billing")}
              />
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
                      setActiveSubTab(target.id);
                      setIsQuickJumpOpen(false);
                    }
                  }
                }}
                placeholder="Jump to any Admin capability (e.g. Audio QA, Artist Catalog, Billing)..."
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
                  No Admin modules matched "{navSearch}".
                </div>
              ) : (
                quickSearchMatches.map((item, idx) => {
                  const isSelected = idx === selectedQuickIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setActiveSubTab(item.id);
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

      {/* MOBILE DRAWER (Compact 6 Domains + Accordion Expand) */}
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
                    ADMIN OS DOMAINS
                  </h3>
                  <p className="text-[10px] text-[var(--bento-muted)]">6 Operational Groups</p>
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
                const isMobileExpanded =
                  mobileExpandedDomain === "__none__"
                    ? false
                    : mobileExpandedDomain !== null
                    ? mobileExpandedDomain === hub.id
                    : isHubActive;
                const hasMultiple = hub.items.length > 1;
                return (
                  <div key={hub.id} className="space-y-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSubTab(hub.defaultTab);
                          setIsMobileDrawerOpen(false);
                        }}
                        className={`flex-1 flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          isHubActive
                            ? "bg-theme-accent text-white shadow-md font-bold"
                            : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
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
                      {hasMultiple && (
                        <button
                          type="button"
                          onClick={() =>
                            setMobileExpandedDomain(isMobileExpanded ? "__none__" : hub.id)
                          }
                          aria-label={`Toggle ${hub.label} sections`}
                          className="p-2 rounded-lg text-theme-muted hover:text-theme-main hover:bg-theme-elevated cursor-pointer shrink-0"
                        >
                          {isMobileExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    {isMobileExpanded && hasMultiple && (
                      <div className="pl-4 space-y-1 border-l border-theme-main ml-3">
                        {hub.items.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setActiveSubTab(sub.id);
                              setIsMobileDrawerOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                              safeSubTab === sub.id
                                ? "bg-theme-elevated text-theme-main font-semibold"
                                : "text-theme-muted hover:text-theme-main"
                            }`}
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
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
        onAdminNavigate={(targetTab, jobId) => {
          if (jobId) {
            setPendingJobId(jobId);
          }
          setActiveSubTab((targetTab as AdminSubTab) || "overview");
        }}
      />
    </div>
  );
};