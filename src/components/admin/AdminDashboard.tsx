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
import { BrandRoomTab } from "./BrandRoomTab";
import { CreativeCatalogTab } from "./CreativeCatalogTab";
import { CmsAdminTab } from "./CmsAdminTab";
import { HomepageExperienceTab } from "./HomepageExperienceTab";
import { SeoDiscoverabilityTab } from "./SeoDiscoverabilityTab";
import { OutboxIntegrationsTab } from "./OutboxIntegrationsTab";
import { SystemInventoryTab } from "./SystemInventoryTab";
import { ProductionCenter } from "../ProductionCenter";
import { hasAdminAccess, hasFullAdminAccess, getEffectiveAdminRole } from "../../utils/adminAccess";
import { OpsConsole, OpsSection } from "./OpsConsole";
import { AuthHydrationSkeleton } from "../skeletons/ModuleSkeletons";

export type AdminSubTab =
  | OpsSection
  | "users"
  | "ws-mgmt"
  | "billing"
  | "overview"
  | "production-jobs"
  | "production-config"
  | "document-templates"
  | "brand-catalog"
  | "brand-room"
  | "cms"
  | "homepage"
  | "seo"
  | "comms-integrations"
  | "systems-inventory"
  | "activity"
  | "support"
  | "system-health"
  | "feature-flags"
  | "settings";

export type AdminDomainId =
  | "overview"
  | "people"
  | "operations"
  | "creative"
  | "growth"
  | "business"
  | "system";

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
  billing: "billing",
  overview: "pulse",
  "production-jobs": "production-engine",
  "production-config": "services",
  "document-templates": "templates",
  "brand-catalog": "brand-catalog",
  "brand-room": "brand-room",
  cms: "cms",
  homepage: "homepage",
  seo: "seo",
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

  const setActiveSubTab = (tab: AdminSubTab) => {
    const safeTab =
      !canAccessProduction && PRODUCTION_ONLY_TABS.has(tab) ? "overview" : tab;
    setActiveSubTabState(safeTab);
    if (typeof window !== "undefined") {
      const target = "/admin/" + SUB_TAB_PATH[safeTab];
      if (window.location.pathname !== target) {
        window.history.pushState({ tab: "admin", sub: safeTab }, "", target);
      }
    }
  };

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
    const onChanged = () => void fetchAdminUnreadCount();
    window.addEventListener("keedohub:notifications-changed", onChanged);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("keedohub:notifications-changed", onChanged);
    };
  }, [effectiveRole]);

  const alertsCount = stats?.operationalAlerts?.length || 0;

  // Compact 7-Domain Information Architecture consolidating all 28 capabilities
  const domainHubs: DomainHub[] = useMemo(
    () => [
      {
        id: "overview",
        label: "Overview",
        icon: <Compass className="w-4 h-4" />,
        summary: "Operational pulse, queues, alerts, and daily launch readiness",
        defaultTab: "overview",
        items: [
          {
            id: "overview",
            label: "Command Overview",
            shortLabel: "Pulse",
            icon: <Activity className="w-3.5 h-3.5" />,
            description: "Live operational queues, alerts, Brand Room readiness, and audit activity",
          },
        ],
      },
      {
        id: "people",
        label: "People",
        icon: <Users className="w-4 h-4" />,
        summary: "Accounts, staff governance, Artist & Brand workspaces, and tenant health",
        defaultTab: "users",
        badge: stats ? `${stats.totalUsers}` : undefined,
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
            label: "Workspaces",
            shortLabel: "Workspaces",
            icon: <HardDrive className="w-3.5 h-3.5" />,
            badge: stats ? `${stats.totalWorkspaces}` : undefined,
            description: "Storage quotas, suspension governance, and tenant workspace overview",
          },
          {
            id: "customers",
            label: "Tenant Directory",
            shortLabel: "Directory",
            icon: <Eye className="w-3.5 h-3.5" />,
            description: "Cross-tenant customer & workspace inspection roster",
          },
          {
            id: "workspaces",
            label: "Workspace Summary",
            shortLabel: "Summary",
            icon: <Layers className="w-3.5 h-3.5" />,
            description: "Active Artist OS & Brand OS workspace health breakdown",
          },
        ],
      },
      {
        id: "operations",
        label: "Operations",
        icon: <Factory className="w-4 h-4" />,
        summary: "Requests, studio pipeline, QC review, deliveries, and bottleneck alerts",
        defaultTab: "operations",
        badge: alertsCount > 0 ? `${alertsCount}` : undefined,
        items: [
          {
            id: "operations",
            label: "Production Pipeline",
            shortLabel: "Pipeline",
            icon: <LayoutDashboard className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Live production dispatch and multi-stage queue visibility",
          },
          {
            id: "requests",
            label: "Creative Requests",
            shortLabel: "Requests",
            icon: <FolderOpen className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Client project and asset briefs awaiting studio triage",
          },
          {
            id: "projects",
            label: "Production Projects",
            shortLabel: "Projects",
            icon: <Boxes className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Active Artist and Brand production initiatives",
          },
          {
            id: "queue",
            label: "Production Queue",
            shortLabel: "Queue",
            icon: <Factory className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Live internal producer queue assignments",
          },
          {
            id: "review",
            label: "QC & Client Review",
            shortLabel: "QC & Review",
            icon: <Clock className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Proof reviews, quality checks, and client approvals",
          },
          {
            id: "deliveries",
            label: "Deliveries & Vault",
            shortLabel: "Deliveries",
            icon: <Database className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Finalized deliverables and encrypted vault transfers",
          },
          {
            id: "attention",
            label: "Attention Queue",
            shortLabel: "Alerts",
            icon: <AlertTriangle className="w-3.5 h-3.5" />,
            badge: alertsCount > 0 ? `${alertsCount}` : undefined,
            productionOnly: true,
            description: "Stale revisions, unassigned briefs, and operational bottlenecks",
          },
          {
            id: "production-jobs",
            label: "Version Engine",
            shortLabel: "Versions",
            icon: <Factory className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Deliverable version orchestration and client sign-off control",
          },
        ],
      },
      {
        id: "creative",
        label: "Creative",
        icon: <Layers className="w-4 h-4" />,
        summary: "Services catalog, document templates, creative engines, audio QA & asset vault",
        defaultTab: "studio",
        items: [
          {
            id: "studio",
            label: "Creative Engines",
            shortLabel: "Engines",
            icon: <Music className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Internal operations tooling for audio analysis, stems, and cover workflow",
          },
          {
            id: "audio",
            label: "Audio QA",
            shortLabel: "Audio QA",
            icon: <AudioLines className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "LUFS normalization, True Peak analysis, and master delivery checks",
          },
          {
            id: "library",
            label: "Asset Vault",
            shortLabel: "Asset Vault",
            icon: <Database className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Repository of master audio, vectors, covers, and deliverables",
          },
          {
            id: "production-config",
            label: "Services & Quotas",
            shortLabel: "Services",
            icon: <Sparkles className="w-3.5 h-3.5" />,
            productionOnly: true,
            description: "Managed studio catalog, pricing rules, and membership quotas",
          },
          {
            id: "document-templates",
            label: "Documents & Templates",
            shortLabel: "Documents",
            icon: <FileText className="w-3.5 h-3.5" />,
            description: "Contract presets, brand guideline layouts, and business doc templates",
          },
          {
            id: "brand-catalog",
            label: "Brand Creative Catalog",
            shortLabel: "Catalog",
            icon: <Wand2 className="w-3.5 h-3.5" />,
            description:
              "Curated member creative collections, directions, staging preview & quota tiers",
          },
        ],
      },
      {
        id: "growth",
        label: "Growth",
        icon: <Megaphone className="w-4 h-4" />,
        summary: "Internal Brand Room Marketing Studio, Content Calendar, Blog & Public CMS",
        defaultTab: "brand-room",
        badge: stats?.brandRoomSummary ? `${stats.brandRoomSummary.totalAssets}` : undefined,
        items: [
          {
            id: "brand-room",
            label: "Brand Room Studio",
            shortLabel: "Brand Room",
            icon: <Wand2 className="w-3.5 h-3.5" />,
            badge: stats?.brandRoomSummary ? `${stats.brandRoomSummary.totalAssets}` : undefined,
            description:
              "Internal KeedoHub creative marketing studio: custom vector illustrations, multi-format exports, calendar & Brand Kit",
          },
          {
            id: "cms",
            label: "Portfolio & Blog CMS",
            shortLabel: "Public CMS",
            icon: <FileEdit className="w-3.5 h-3.5" />,
            description: "Manage Portfolio Case Studies, confidentiality guards, public /journal articles & announcements",
          },
          {
            id: "homepage",
            label: "Homepage Experience",
            shortLabel: "Homepage",
            icon: <Globe className="w-3.5 h-3.5" />,
            description:
              "Preview, customize, publish & safely revert KeedoHub's switchable homepage architectures",
          },
          {
            id: "seo",
            label: "SEO & Discoverability",
            shortLabel: "SEO / GEO",
            icon: <Search className="w-3.5 h-3.5" />,
            description: "Canonical URLs, per-route metadata, Schema.org JSON-LD, /robots.txt & /sitemap.xml audits",
          },
        ],
      },
      {
        id: "business",
        label: "Business",
        icon: <Briefcase className="w-4 h-4" />,
        summary: "Subscriptions, Paystack/Flutterwave reconciliation, and customer support",
        defaultTab: "billing",
        badge: stats && stats.openSupportTickets > 0 ? `${stats.openSupportTickets}` : undefined,
        items: [
          {
            id: "billing",
            label: "Billing & Plans",
            shortLabel: "Billing",
            icon: <CreditCard className="w-3.5 h-3.5" />,
            description: "Subscriptions, transactions, and audited plan tier overrides",
          },
          {
            id: "support",
            label: "Support Queue",
            shortLabel: "Support",
            icon: <LifeBuoy className="w-3.5 h-3.5" />,
            badge: stats && stats.openSupportTickets > 0 ? `${stats.openSupportTickets}` : undefined,
            description: "Customer tickets, billing questions, and operator resolutions",
          },
        ],
      },
      {
        id: "system",
        label: "System",
        icon: <Settings className="w-4 h-4" />,
        summary: "Integrations, outbox retries, audit logs, feature flags, health & settings",
        defaultTab: "activity",
        badge:
          stats?.operationalQueues && stats.operationalQueues.outboxFailed > 0
            ? `${stats.operationalQueues.outboxFailed}`
            : undefined,
        items: [
          {
            id: "activity",
            label: "Audit & Activity",
            shortLabel: "Audit Log",
            icon: <Activity className="w-3.5 h-3.5" />,
            description: "Immutable trail of admin actions, role updates, and workspace events",
          },
          {
            id: "systems-inventory",
            label: "Platform Systems Inventory",
            shortLabel: "Inventory",
            icon: <Boxes className="w-3.5 h-3.5" />,
            description: "Complete repository subsystems, dependency chains, credentials presence & safe verification checks",
          },
          {
            id: "comms-integrations",
            label: "Outbox & Integrations",
            shortLabel: "Integrations",
            icon: <MailCheck className="w-3.5 h-3.5" />,
            badge:
              stats?.operationalQueues && stats.operationalQueues.outboxFailed > 0
                ? `${stats.operationalQueues.outboxFailed}`
                : undefined,
            description: "Email outbox retries, Paystack/Flutterwave readiness, and Gemini config",
          },
          {
            id: "feature-flags",
            label: "Feature Flags",
            shortLabel: "Flags",
            icon: <Sliders className="w-3.5 h-3.5" />,
            description: "Runtime feature toggles and staged capability rollouts",
          },
          {
            id: "system-health",
            label: "System Health",
            shortLabel: "Health",
            icon: <Cpu className="w-3.5 h-3.5" />,
            description: "Database telemetry, storage readiness, and runtime status",
          },
          {
            id: "settings",
            label: "Platform Settings",
            shortLabel: "Settings",
            icon: <Settings className="w-3.5 h-3.5" />,
            description: "Global upload ceilings, branding, and maintenance governance",
          },
          {
            id: "search",
            label: "Global Search",
            shortLabel: "Search",
            icon: <Search className="w-3.5 h-3.5" />,
            description: "Cross-platform search across users, workspaces, requests, and assets",
          },
        ],
      },
    ],
    [stats, alertsCount]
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
    !canAccessProduction && PRODUCTION_ONLY_TABS.has(activeSubTab) ? "overview" : activeSubTab;

  const activeDomain = useMemo(() => {
    return (
      visibleDomains.find((hub) => hub.items.some((item) => item.id === safeSubTab)) ||
      visibleDomains[0]
    );
  }, [visibleDomains, safeSubTab]);

  const activeItem = useMemo(
    () => activeDomain.items.find((item) => item.id === safeSubTab) || activeDomain.items[0],
    [activeDomain, safeSubTab]
  );

  const allFlatItems = useMemo(
    () =>
      visibleDomains.flatMap((hub) =>
        hub.items.map((item) => ({
          ...item,
          domainId: hub.id,
          domainLabel: hub.label,
        }))
      ),
    [visibleDomains]
  );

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
      <main className="min-h-screen bg-theme-main text-theme-main flex items-center justify-center p-4 sm:p-6">
        <section className="bento-card w-full max-w-xl p-6 sm:p-8 text-center space-y-6 border-amber-500/30 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400 shadow-inner">
            <Lock className="size-8" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>OPERATIONS GATEWAY</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-['Space_Grotesk'] tracking-tight">
              Admin Access Required
            </h1>
            <p className="text-sm text-theme-muted max-w-md mx-auto">
              This control center is restricted to authorized KeedoHub operations roles (
              <span className="font-mono text-zinc-300">super_admin</span>,{" "}
              <span className="font-mono text-zinc-300">admin</span>,{" "}
              <span className="font-mono text-zinc-300">support</span>).
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-900/70 border border-zinc-800 text-left text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-theme-muted font-medium">Currently signed in:</span>
              <span className="font-mono font-bold px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                role: {effectiveRole}
              </span>
            </div>
            <div className="font-mono text-zinc-200 truncate font-semibold">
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
              className="w-full sm:w-auto py-3 px-4 rounded-xl border border-zinc-800 hover:bg-zinc-900 text-xs font-semibold text-zinc-400 hover:text-red-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          {onBackToApp && (
            <div className="pt-2 border-t border-theme-border/60">
              <button
                onClick={onBackToApp}
                className="text-xs text-theme-muted hover:text-theme-main flex items-center justify-center gap-1.5 mx-auto transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Customer Workspace</span>
              </button>
            </div>
          )}

          <div className="pt-4 border-t border-theme-border/40 text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-theme-muted mb-2 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-theme-accent" />
              <span>Authorized Staff Access</span>
            </h2>
            <ul className="text-xs text-theme-muted space-y-2 leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-theme-elevated text-center shrink-0 font-mono font-bold text-[10px] text-theme-main flex items-center justify-center mt-0.5">
                  1
                </span>
                <span>
                  <strong>Staff Authentication:</strong> Sign in with an authorized{" "}
                  <code className="text-red-400">super_admin</code>,{" "}
                  <code className="text-zinc-200">admin</code>, or{" "}
                  <code className="text-amber-400">support</code> account.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-theme-elevated text-center shrink-0 font-mono font-bold text-[10px] text-theme-main flex items-center justify-center mt-0.5">
                  2
                </span>
                <span>
                  <strong>Environment Bootstrap:</strong> Configure{" "}
                  <code className="text-emerald-400">ADMIN_BOOTSTRAP_EMAIL</code> &amp;{" "}
                  <code className="text-emerald-400">ADMIN_BOOTSTRAP_PASSWORD</code> in runtime secrets.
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
    <div className="min-h-screen bg-theme-main text-theme-main flex flex-col antialiased">
      {/* SINGLE COMPACT TOP UTILITY BAR (56px) */}
      <header className="sticky top-0 z-40 h-14 border-b border-theme-main bg-theme-card/95 backdrop-blur-md px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setIsMobileDrawerOpen(true)}
            className="p-2 rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-muted hover:text-theme-main md:hidden transition-colors cursor-pointer shrink-0"
            aria-label="Open admin menu"
            title="Browse Admin HQ domains"
          >
            <Menu className="w-4 h-4 text-theme-accent" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("overview")}
            className="flex items-center gap-2 min-w-0 cursor-pointer group"
            title="Admin HQ Overview"
          >
            <KeedohubLogo showText={false} size="xs" animateOnHover={false} />
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-theme-main uppercase font-['Space_Grotesk'] shrink-0">
              Admin HQ
            </span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-theme-muted min-w-0 pl-2 border-l border-theme-main">
            <span className="truncate">{activeDomain.label}</span>
            <span>/</span>
            <span className="font-semibold text-theme-main truncate">{activeItem?.label}</span>
          </div>

          {(isDemo || user?.isDemo) && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/35 shrink-0">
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
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-xs font-medium text-theme-muted hover:text-theme-main flex items-center gap-1.5 transition-colors cursor-pointer"
            title={`Quick jump to any Admin capability (${isMac ? "⌘K" : "Ctrl+K"})`}
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Quick Jump</span>
            <kbd className="hidden xl:inline text-[10px] font-mono opacity-60 px-1 rounded bg-theme-elevated border border-theme-main">
              {isMac ? "⌘K" : "Ctrl+K"}
            </kbd>
          </button>

          <button
            id="admin-notification-center-btn"
            type="button"
            onClick={() => setIsAdminNotifOpen(true)}
            className="relative p-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-muted hover:text-theme-main flex items-center justify-center transition-colors cursor-pointer"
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
                className="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-red-600 text-white text-[9px] font-mono font-bold flex items-center justify-center leading-none tabular-nums"
              >
                {adminUnreadCount > 9 ? "9+" : adminUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => fetchOverviewStats()}
            disabled={loading}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-xs font-medium text-theme-muted hover:text-theme-main flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh platform data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-theme-accent" : ""}`} />
            <span className="hidden xl:inline">Refresh</span>
          </button>

          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="hidden sm:flex px-2.5 py-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-xs font-medium text-theme-muted hover:text-theme-main items-center gap-1.5 transition-colors cursor-pointer"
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
              className="hidden md:flex px-2.5 py-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-xs font-medium text-theme-muted hover:text-theme-main items-center gap-1.5 transition-colors cursor-pointer"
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
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-theme-main hover:border-red-500/40 hover:bg-red-500/10 text-xs font-medium text-theme-muted hover:text-red-400 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Sign out of Admin HQ"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* MAIN ADMIN SHELL */}
      <div
        id="admin-container"
        className={`flex-1 w-full overflow-hidden grid transition-all duration-200 ${
          sidebarCollapsed ? "is-collapsed" : ""
        }`}
      >
        {/* COMPACT 7-DOMAIN SIDEBAR */}
        <aside
          id="admin-sidebar"
          className="w-full min-w-0 border-r border-theme-main bg-theme-card flex flex-col h-[calc(100vh-56px)] sticky top-[56px] overflow-hidden z-20"
        >
          <div className="px-3 py-2.5 border-b border-theme-main flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-theme-muted">
                7 Domain Hubs
              </span>
            )}
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-1.5 rounded-lg text-theme-muted hover:text-theme-main hover:bg-theme-elevated transition-colors ml-auto cursor-pointer"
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
                          : "justify-between px-3 py-2.5"
                      } ${
                        isHubActive
                          ? "bg-theme-accent text-white shadow-sm font-semibold"
                          : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`shrink-0 ${
                            isHubActive ? "text-white" : "text-theme-muted group-hover:text-theme-main"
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
                              : "bg-theme-elevated text-theme-muted group-hover:text-theme-main"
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
                        className="p-1.5 rounded-lg text-theme-muted hover:text-theme-main hover:bg-theme-elevated cursor-pointer shrink-0"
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
                    <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-theme-main ml-4">
                      {hub.items.map((sub) => {
                        const subActive = activeSubTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setActiveSubTab(sub.id)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                              subActive
                                ? "text-theme-main font-semibold bg-theme-elevated"
                                : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated/60"
                            }`}
                          >
                            <span className="truncate">{sub.label}</span>
                            {sub.badge && (
                              <span className="text-[10px] font-mono tabular-nums text-theme-muted">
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
            <div className="p-3 border-t border-theme-main bg-theme-card/80 text-[11px] text-theme-muted space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-theme-main">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{effectiveRole.replace("_", " ").toUpperCase()}</span>
              </div>
              <div
                title={user?.email || ""}
                className="text-[10px] font-mono text-theme-muted break-all leading-snug"
              >
                {user?.email}
              </div>
              <p className="text-[10px] text-theme-muted leading-tight">
                Use top domain tabs or {isMac ? "⌘K" : "Ctrl+K"} to switch between tools cleanly.
              </p>
            </div>
          )}
        </aside>

        {/* WORKSPACE PANE */}
        <main
          id="admin-main-content"
          className="w-full min-w-0 h-[calc(100vh-56px)] overflow-y-auto bg-theme-main flex flex-col"
        >
          {/* CONTEXTUAL DOMAIN HEADER & HORIZONTAL SUB-NAVIGATION */}
          <div className="border-b border-theme-main bg-theme-card/55 px-4 sm:px-6 lg:px-8 pt-3 pb-2.5 space-y-2.5 shrink-0">
            {/* Mobile Compact 7-Domain Strip (Visible < md when sidebar hidden) */}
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
                        : "bg-theme-card border border-theme-main text-theme-muted"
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
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-theme-main font-['Space_Grotesk']">
                  {activeDomain.label === activeItem?.label
                    ? activeDomain.label
                    : `${activeDomain.label} · ${activeItem?.label}`}
                </h1>
                <p className="text-xs text-theme-muted">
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
                  const isActive = activeSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveSubTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isActive
                          ? "bg-theme-elevated text-theme-main border border-theme-accent/60 shadow-sm"
                          : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated/60 border border-transparent"
                      }`}
                    >
                      <span className={isActive ? "text-theme-accent" : "text-theme-muted"}>
                        {tab.icon}
                      </span>
                      <span>{tab.label}</span>
                      {tab.badge && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums bg-theme-card border border-theme-main text-theme-muted">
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
                openProduction={(jobId) => {
                  setPendingJobId(jobId);
                  setActiveSubTab("production-jobs");
                }}
              />
            )}
            {safeSubTab === "overview" && (
              <AdminOverviewTab
                stats={stats}
                loading={loading}
                onRefresh={fetchOverviewStats}
                onNavigateTab={(tabId) => setActiveSubTab(tabId as AdminSubTab)}
              />
            )}
            {safeSubTab === "brand-catalog" && (
              <CreativeCatalogTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
            )}
            {safeSubTab === "brand-room" && (
              <BrandRoomTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
            )}
            {safeSubTab === "cms" && (
              <CmsAdminTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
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
            {safeSubTab === "systems-inventory" && (
              <SystemInventoryTab currentUserRole={effectiveRole} />
            )}
            {safeSubTab === "comms-integrations" && (
              <OutboxIntegrationsTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
                onOpenInventory={() => setActiveSubTab("systems-inventory")}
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
              />
            )}
            {safeSubTab === "ws-mgmt" && (
              <WorkspaceManagementTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
              />
            )}
            {safeSubTab === "billing" && (
              <BillingAdminTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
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
              <ProductionConfigTab currentUserRole={effectiveRole} />
            )}
          </div>
        </main>
      </div>

      {/* QUICK-JUMP COMMAND MODAL (⌘K / Ctrl+K) */}
      {isQuickJumpOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
          onClick={() => setIsQuickJumpOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick jump to Admin capabilities"
            className="w-full max-w-lg rounded-2xl border border-theme-main bg-theme-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-theme-main flex items-center gap-2">
              <Search className="w-4 h-4 text-theme-accent shrink-0" />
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
                placeholder="Jump to any Admin capability (e.g. Audio QA, Brand Room, Billing)..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-theme-main placeholder:text-theme-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsQuickJumpOpen(false)}
                className="text-[11px] font-mono text-theme-muted hover:text-theme-main px-2 py-0.5 rounded border border-theme-main cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div
              role="listbox"
              aria-label="Matching Admin HQ modules"
              className="max-h-80 overflow-y-auto divide-y divide-theme-main/40"
            >
              {quickSearchMatches.length === 0 ? (
                <div className="p-6 text-center text-xs text-theme-muted">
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
                          ? "bg-theme-elevated border-l-2 border-theme-accent"
                          : "hover:bg-theme-elevated/70"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-theme-accent shrink-0">{item.icon}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-theme-main truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-theme-muted truncate">
                            {item.description}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-theme-muted px-2 py-0.5 rounded bg-theme-main border border-theme-main shrink-0">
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

      {/* MOBILE DRAWER (Compact 7 Domains + Accordion Expand) */}
      {isMobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin HQ navigation menu"
          className="fixed inset-0 z-50 flex md:hidden"
        >
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
            onClick={() => setIsMobileDrawerOpen(false)}
          />

          <div className="relative w-72 max-w-[85vw] bg-theme-card border-r border-theme-main flex flex-col h-full shadow-2xl z-10">
            <div className="p-4 border-b border-theme-main flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeedohubLogo showText={false} size="xs" animateOnHover={false} />
                <div>
                  <h3 className="text-xs font-bold font-['Space_Grotesk'] text-theme-main">
                    ADMIN HQ DOMAINS
                  </h3>
                  <p className="text-[10px] text-theme-muted">7 Operational Hubs</p>
                </div>
              </div>
              <button
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg text-theme-muted hover:text-theme-main hover:bg-theme-elevated transition-colors cursor-pointer"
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