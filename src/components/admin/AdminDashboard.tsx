import React, { useState, useEffect } from "react";
import {
  ShieldAlert, ShieldCheck, Shield, LayoutDashboard, Users, HardDrive, Activity,
  LifeBuoy, Cpu, Sliders, Settings, RefreshCw, Sparkles, Lock, ArrowLeft, FileText,
  Factory, PanelLeftClose, PanelLeftOpen, Search, FolderOpen, Music, AudioLines,
  Database, Eye, Clock, Boxes, LogIn, LogOut, Info,
  Menu, X, CreditCard, Wand2, FileEdit, MailCheck, AlertTriangle
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { AdminOverviewStats, SystemAdminRole } from "../../types";
import { AuthModal } from "../AuthModal";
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
import { CmsAdminTab } from "./CmsAdminTab";
import { OutboxIntegrationsTab } from "./OutboxIntegrationsTab";
import { ProductionCenter } from "../ProductionCenter";
import { hasAdminAccess, hasFullAdminAccess, getEffectiveAdminRole } from "../../utils/adminAccess";
import { OpsConsole, OpsSection } from "./OpsConsole";

export type AdminSubTab =
  | OpsSection
  | "users"
  | "ws-mgmt"
  | "billing"
  | "overview"
  | "production-jobs"
  | "production-config"
  | "document-templates"
  | "brand-room"
  | "cms"
  | "comms-integrations"
  | "activity"
  | "support"
  | "system-health"
  | "feature-flags"
  | "settings";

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
  "brand-room": "brand-room",
  cms: "cms",
  "comms-integrations": "integrations",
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

function subTabFromPath(path: string): AdminSubTab {
  const slug = path.replace(/^\/+/, "").replace(/\/+$/, "").split("/")[1] || "";
  return PATH_TO_SUB_TAB[slug] || "overview";
}

interface AdminDashboardProps {
  onBackToApp?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToApp }) => {
  const { user, isLoading, logout } = useAuth();
  const [activeSubTab, setActiveSubTabState] = useState<AdminSubTab>(() =>
    typeof window !== "undefined" ? subTabFromPath(window.location.pathname) : "overview"
  );
  const [pendingJobId, setPendingJobId] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [navSearch, setNavSearch] = useState("");

  const effectiveRole: SystemAdminRole = getEffectiveAdminRole(user?.systemRole);
  const canAccessProduction = hasFullAdminAccess(effectiveRole);

  const setActiveSubTab = (tab: AdminSubTab) => {
    setActiveSubTabState(tab);
    if (typeof window !== "undefined") {
      const target = "/admin/" + SUB_TAB_PATH[tab];
      if (window.location.pathname !== target) {
        window.history.pushState({ tab: "admin", sub: tab }, "", target);
      }
    }
  };

  useEffect(() => {
    const handleBack = (e: PopStateEvent) => {
      const sub = (e.state && e.state.sub) || subTabFromPath(window.location.pathname);
      setActiveSubTabState(sub);
    };
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, []);

  if (isLoading) {
    return (
      <main className="min-h-screen bg-theme-main text-theme-main flex items-center justify-center p-6">
        <section className="bento-card w-full max-w-lg p-8 text-center">
          <RefreshCw className="mx-auto mb-4 size-8 text-theme-accent animate-spin" aria-hidden="true" />
          <h1 className="text-xl font-bold">Verifying operations authorization…</h1>
          <p className="mt-2 text-sm text-theme-muted">Checking your staff role with the server.</p>
        </section>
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
              This control center is restricted to authorized Keedohub operations roles (<span className="font-mono text-zinc-300">super_admin</span>, <span className="font-mono text-zinc-300">admin</span>, <span className="font-mono text-zinc-300">support</span>).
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
                <span className="w-4 h-4 rounded-full bg-theme-elevated text-center shrink-0 font-mono font-bold text-[10px] text-theme-main flex items-center justify-center mt-0.5">1</span>
                <span><strong>Staff Authentication:</strong> Sign in with an account holding an authorized <code className="text-purple-400">super_admin</code>, <code className="text-blue-400">admin</code>, or <code className="text-amber-400">support</code> role.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-theme-elevated text-center shrink-0 font-mono font-bold text-[10px] text-theme-main flex items-center justify-center mt-0.5">2</span>
                <span><strong>Environment Bootstrap:</strong> Configure <code className="text-emerald-400">ADMIN_BOOTSTRAP_EMAIL</code> and <code className="text-emerald-400">ADMIN_BOOTSTRAP_PASSWORD</code> in server environment settings to provision the initial Super Admin account at startup.</span>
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
  };

  useEffect(() => {
    if (hasAdminAccess(effectiveRole)) void fetchOverviewStats();
  }, [effectiveRole]);

  const getRoleBadge = (role: SystemAdminRole) => {
    switch (role) {
      case "super_admin":
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold font-mono bg-purple-500/20 text-purple-400 border border-purple-500/40 flex items-center gap-1.5 shadow-sm">
            <ShieldAlert className="w-3.5 h-3.5" /> SUPER ADMIN
          </span>
        );
      case "admin":
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold font-mono bg-blue-500/20 text-blue-400 border border-blue-500/40 flex items-center gap-1.5 shadow-sm">
            <Shield className="w-3.5 h-3.5" /> ADMIN
          </span>
        );
      case "support":
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold font-mono bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center gap-1.5 shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5" /> SUPPORT TIER
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-mono text-muted-foreground bg-accent/40 border border-border/40">
            STANDARD USER
          </span>
        );
    }
  };

  const alertsCount = stats?.operationalAlerts?.length || 0;

  // Consolidated 5-group Information Architecture (all legacy SUB_TAB_PATH deep links preserved)
  const navGroups: {
    label: string;
    items: {
      id: AdminSubTab;
      label: string;
      icon: React.ReactNode;
      badge?: string;
      productionOnly?: boolean;
    }[];
  }[] = [
    {
      label: "Operations HQ",
      items: [
        { id: "overview", label: "Operations Overview", icon: <Activity className="w-4 h-4" /> },
        { id: "operations", label: "Production Pipeline", icon: <LayoutDashboard className="w-4 h-4" /> },
        {
          id: "attention",
          label: "Attention Queue",
          icon: <AlertTriangle className="w-4 h-4" />,
          badge: alertsCount > 0 ? `${alertsCount}` : undefined,
        },
        { id: "search", label: "Admin Search", icon: <Search className="w-4 h-4" /> },
      ],
    },
    {
      label: "Customers & Workspaces",
      items: [
        {
          id: "users",
          label: "User Accounts & Roles",
          icon: <Users className="w-4 h-4" />,
          badge: stats ? `${stats.totalUsers}` : undefined,
        },
        {
          id: "ws-mgmt",
          label: "Workspaces & Governance",
          icon: <HardDrive className="w-4 h-4" />,
          badge: stats ? `${stats.totalWorkspaces}` : undefined,
        },
        { id: "customers", label: "Tenant Directory", icon: <Eye className="w-4 h-4" /> },
      ],
    },
    {
      label: "Production & Studio",
      items: [
        { id: "requests", label: "Creative Requests", icon: <FolderOpen className="w-4 h-4" /> },
        { id: "projects", label: "Production Projects", icon: <Boxes className="w-4 h-4" /> },
        { id: "queue", label: "Production Queue", icon: <Factory className="w-4 h-4" />, productionOnly: true },
        { id: "review", label: "QC & Client Review", icon: <Clock className="w-4 h-4" /> },
        { id: "deliveries", label: "Deliveries & Vault", icon: <Database className="w-4 h-4" /> },
        { id: "studio", label: "Creative Engines", icon: <Music className="w-4 h-4" /> },
        { id: "audio", label: "Audio QA", icon: <AudioLines className="w-4 h-4" /> },
        { id: "production-jobs", label: "Version Engine", icon: <Factory className="w-4 h-4" />, productionOnly: true },
        { id: "production-config", label: "Services & Quotas", icon: <Sparkles className="w-4 h-4" /> },
      ],
    },
    {
      label: "Growth & Content",
      items: [
        {
          id: "brand-room",
          label: "Brand Room Studio",
          icon: <Wand2 className="w-4 h-4" />,
          badge: stats?.brandRoomSummary ? `${stats.brandRoomSummary.totalAssets}` : undefined,
        },
        { id: "cms", label: "Blog & Public CMS", icon: <FileEdit className="w-4 h-4" /> },
        { id: "document-templates", label: "Documents & Templates", icon: <FileText className="w-4 h-4" /> },
      ],
    },
    {
      label: "Billing, Support & System",
      items: [
        { id: "billing", label: "Billing & Plans", icon: <CreditCard className="w-4 h-4" /> },
        {
          id: "support",
          label: "Support Queue",
          icon: <LifeBuoy className="w-4 h-4" />,
          badge: stats && stats.openSupportTickets > 0 ? `${stats.openSupportTickets}` : undefined,
        },
        {
          id: "comms-integrations",
          label: "Outbox & Integrations",
          icon: <MailCheck className="w-4 h-4" />,
          badge:
            stats?.operationalQueues && stats.operationalQueues.outboxFailed > 0
              ? `${stats.operationalQueues.outboxFailed}`
              : undefined,
        },
        { id: "activity", label: "Audit & Activity", icon: <Activity className="w-4 h-4" /> },
        { id: "feature-flags", label: "Feature Flags", icon: <Sliders className="w-4 h-4" /> },
        { id: "system-health", label: "System Health", icon: <Cpu className="w-4 h-4" /> },
        { id: "settings", label: "Platform Settings", icon: <Settings className="w-4 h-4" /> },
      ],
    },
  ];

  const TAB_METADATA: Record<string, { title: string; category: string; description: string }> = {
    overview: {
      title: "Operations Overview",
      category: "Operations HQ",
      description: "Live operational queues, alerts, Brand Room readiness, and administrative audit activity",
    },
    operations: {
      title: "Production Pipeline",
      category: "Operations HQ",
      description: "Real-time production pipeline, active studio requests, and operations dispatch",
    },
    attention: {
      title: "Attention Queue",
      category: "Operations HQ",
      description: "Bottlenecks, stale revisions, unassigned jobs, and operational alerts",
    },
    search: {
      title: "Admin Search",
      category: "Operations HQ",
      description: "Global operational index across users, workspaces, requests, and delivered files",
    },
    customers: {
      title: "Tenant Directory",
      category: "Customers & Workspaces",
      description: "Cross-tenant inspection roster for customers and active workspaces",
    },
    workspaces: {
      title: "Workspaces",
      category: "Customers & Workspaces",
      description: "Multi-tenant studio and brand workspaces summary",
    },
    users: {
      title: "User Accounts & Roles",
      category: "Customers & Workspaces",
      description: "System roles, staff privilege controls, account status, and workspace links",
    },
    "ws-mgmt": {
      title: "Workspaces & Governance",
      category: "Customers & Workspaces",
      description: "Tenant administration, storage quotas, diagnostics, and suspension governance",
    },
    requests: {
      title: "Creative Requests",
      category: "Production & Studio",
      description: "Client project and asset requests pending triage and studio assignment",
    },
    projects: {
      title: "Production Projects",
      category: "Production & Studio",
      description: "Active multi-discipline Artist and Brand production initiatives",
    },
    queue: {
      title: "Production Queue",
      category: "Production & Studio",
      description: "Live jobs passing through human & automated studio pipelines",
    },
    review: {
      title: "QC & Client Review",
      category: "Production & Studio",
      description: "Asset approvals, QA checks, client revisions, and final sign-offs",
    },
    deliveries: {
      title: "Deliveries & Vault",
      category: "Production & Studio",
      description: "Delivered releases, brand kits, and client asset vault records",
    },
    library: {
      title: "Asset Vault",
      category: "Production & Studio",
      description: "Centralized repository of master audio, vectors, covers, and documents",
    },
    studio: {
      title: "Creative Engines",
      category: "Production & Studio",
      description: "Internal operations tooling: audio analysis, stems, and cover pipeline",
    },
    audio: {
      title: "Audio QA",
      category: "Production & Studio",
      description: "LUFS normalization, True Peak analysis, and master delivery validation",
    },
    "production-jobs": {
      title: "Version Engine",
      category: "Production & Studio",
      description: "Deliverable version orchestration, QA checks, and client finalization",
    },
    "production-config": {
      title: "Services & Quotas",
      category: "Production & Studio",
      description: "Service catalog, pricing rules, SLA targets, and membership quota ceilings",
    },
    "brand-room": {
      title: "Brand Room Studio",
      category: "Growth & Content",
      description: "Internal KeedoHub creative marketing studio: art-directed multi-format visuals, copy packs, exports & distribution log",
    },
    cms: {
      title: "Blog & Public CMS",
      category: "Growth & Content",
      description: "Manage public /blog editorial articles and site-wide announcement banners",
    },
    "document-templates": {
      title: "Documents & Templates",
      category: "Growth & Content",
      description: "Official contracts, brand guidelines, and document generator presets",
    },
    billing: {
      title: "Billing & Plans",
      category: "Billing, Support & System",
      description: "Paystack/Flutterwave reconciliation, subscriptions, refunds, and audited tier overrides",
    },
    support: {
      title: "Support Queue",
      category: "Billing, Support & System",
      description: "Customer support tickets, inquiries, and operations resolution",
    },
    "comms-integrations": {
      title: "Outbox & Integrations",
      category: "Billing, Support & System",
      description: "Notification email outbox retries, payment gateways, AI readiness, and social publishing status",
    },
    activity: {
      title: "Audit & Activity",
      category: "Billing, Support & System",
      description: "Immutable audit trail of administrative actions, role updates, and workspace logs",
    },
    "feature-flags": {
      title: "Feature Flags",
      category: "Billing, Support & System",
      description: "Runtime capability toggles and controlled feature rollouts",
    },
    "system-health": {
      title: "System Health",
      category: "Billing, Support & System",
      description: "Runtime diagnostics, persistence engine telemetry, and AI availability",
    },
    settings: {
      title: "Platform Settings",
      category: "Billing, Support & System",
      description: "Global platform flags, upload ceilings, branding, and maintenance governance",
    },
  };

  const currentMeta = TAB_METADATA[activeSubTab] || {
    title: activeSubTab,
    category: "Operations HQ",
    description: "Operational management and system administration",
  };

  return (
    <div className="min-h-screen bg-theme-main text-theme-main flex flex-col antialiased">
      {/* TOP HEADER BAR */}
      <header className="sticky top-0 z-40 border-b border-theme-main bg-theme-card/95 backdrop-blur-md px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            onClick={() => setIsMobileDrawerOpen(true)}
            className="p-2 rounded-xl border border-theme-main hover:bg-theme-elevated text-theme-muted hover:text-theme-main lg:hidden transition-colors cursor-pointer shrink-0"
            aria-label="Open navigation menu"
            title="Browse all admin sections"
          >
            <Menu className="w-4 h-4 text-theme-accent" />
          </button>

          {onBackToApp && (
            <button
              onClick={onBackToApp}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-theme-main hover:bg-theme-elevated text-theme-muted hover:text-theme-main transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer"
              title="Return to Keedohub Workspace"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Workspace OS</span>
            </button>
          )}

          <div className="w-8 h-8 rounded-xl bg-theme-accent flex items-center justify-center font-bold shadow-md text-white shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="text-xs sm:text-sm font-extrabold tracking-tight text-theme-main uppercase font-['Space_Grotesk'] truncate">
                KEEDOHUB ADMIN HQ
              </h1>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-purple-500/20 text-purple-400 border border-purple-500/30 shrink-0">
                CONTROL
              </span>
            </div>
            <p className="text-[10px] text-theme-muted truncate hidden sm:block">
              Platform control, studio production, Brand Room &amp; governance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-theme-card border border-theme-main text-[11px] text-theme-main">
            <span className="text-theme-muted">Section:</span>
            <span className="font-semibold text-theme-main">{currentMeta.title}</span>
          </div>

          <div className="flex items-center gap-1.5 bg-theme-card p-1 sm:px-2 sm:py-1 rounded-xl border border-theme-main text-xs">
            {getRoleBadge(effectiveRole)}
          </div>
        </div>
      </header>

      {/* MAIN ADMIN SHELL */}
      <div
        id="admin-container"
        className={`flex-1 w-full overflow-hidden grid transition-all duration-200 ${
          sidebarCollapsed ? "is-collapsed" : ""
        }`}
      >
        <aside
          id="admin-sidebar"
          className="w-full min-w-0 border-r border-theme-main bg-theme-card flex flex-col h-[calc(100vh-57px)] sticky top-[57px] overflow-hidden z-20"
        >
          <div className="p-2 sm:p-2.5 border-b border-theme-main flex items-center justify-between gap-1">
            <button
              onClick={() => setIsMobileDrawerOpen(true)}
              className="md:hidden w-full flex items-center justify-center p-2 rounded-xl text-theme-muted hover:text-theme-main hover:bg-theme-elevated transition-colors cursor-pointer"
              title="Open full navigation list"
            >
              <Menu className="w-4 h-4 text-theme-accent" />
            </button>

            <div className="hidden md:flex items-center justify-between w-full">
              {!sidebarCollapsed && (
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-theme-muted pl-1">
                  Admin Control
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
          </div>

          <div className="flex-1 overflow-y-auto p-1.5 sm:p-2 space-y-4 scrollbar-thin">
            {navGroups.map((group) => {
              const visibleItems = group.items.filter(
                (item) => canAccessProduction || !item.productionOnly
              );
              if (!visibleItems.length) return null;

              return (
                <div key={group.label} className="space-y-1">
                  {!sidebarCollapsed && (
                    <div className="hidden md:block px-2.5 pt-2 pb-1 text-[10px] font-mono font-bold uppercase tracking-wider text-theme-muted truncate">
                      {group.label}
                    </div>
                  )}

                  {visibleItems.map((tab) => {
                    const isActive = activeSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveSubTab(tab.id)}
                        title={tab.label}
                        aria-current={isActive ? "page" : undefined}
                        className={`w-full group flex items-center rounded-xl transition-all cursor-pointer ${
                          sidebarCollapsed
                            ? "justify-center p-2.5"
                            : "justify-center md:justify-between p-2.5 md:px-3 md:py-2"
                        } ${
                          isActive
                            ? "bg-theme-accent text-white shadow-md font-semibold"
                            : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`shrink-0 transition-transform group-hover:scale-105 ${
                              isActive ? "text-white" : "text-theme-muted group-hover:text-theme-main"
                            }`}
                          >
                            {tab.icon}
                          </span>
                          {!sidebarCollapsed && (
                            <span className="hidden md:inline text-xs font-medium truncate">
                              {tab.label}
                            </span>
                          )}
                        </div>

                        {!sidebarCollapsed && tab.badge && (
                          <span
                            className={`hidden md:inline-block px-1.5 py-0.5 rounded text-[9px] font-mono tabular-nums font-bold shrink-0 ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-theme-elevated text-theme-muted group-hover:text-theme-main"
                            }`}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {!sidebarCollapsed && (
            <div className="p-3 border-t border-theme-main bg-theme-card/60 text-[11px] text-theme-muted space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-theme-main">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Role Scope</span>
              </div>
              <p className="text-[10px] text-theme-muted leading-tight">
                {effectiveRole === "super_admin" && "Root governance, role elevation, settings & billing."}
                {effectiveRole === "admin" && "Operations, Brand Room studio, CMS & production control."}
                {effectiveRole === "support" && "Support queue & read-only operations inspection."}
              </p>
            </div>
          )}
        </aside>

        <main
          id="admin-main-content"
          className="w-full min-w-0 h-[calc(100vh-57px)] overflow-y-auto bg-theme-main flex flex-col"
        >
          <div className="border-b border-theme-main bg-theme-card/40 px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-theme-muted font-medium">
                <span>Admin HQ</span>
                <span>/</span>
                <span className="text-theme-muted">{currentMeta.category}</span>
                <span>/</span>
                <span className="text-theme-accent font-semibold">{currentMeta.title}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold font-['Space_Grotesk'] text-theme-main mt-0.5 tracking-tight">
                {currentMeta.title}
              </h2>
              <p className="text-xs text-theme-muted mt-0.5">{currentMeta.description}</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => fetchOverviewStats()}
                disabled={loading}
                className="px-3 py-1.5 rounded-xl border border-theme-main hover:bg-theme-elevated text-xs font-semibold text-theme-muted hover:text-theme-main flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Refresh operations stats"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-theme-accent" : ""}`} />
                <span className="hidden sm:inline">Refresh Data</span>
              </button>
            </div>
          </div>

          <div className="flex-1 p-3 sm:p-6 lg:p-8 space-y-6">
            {OPS_SECTIONS.includes(activeSubTab as OpsSection) && (
              <OpsConsole
                section={activeSubTab as OpsSection}
                canProduction={canAccessProduction}
                openProduction={(jobId) => {
                  setPendingJobId(jobId);
                  setActiveSubTab("production-jobs");
                }}
              />
            )}
            {activeSubTab === "overview" && (
              <AdminOverviewTab
                stats={stats}
                loading={loading}
                onRefresh={fetchOverviewStats}
                onNavigateTab={(tabId) => setActiveSubTab(tabId as AdminSubTab)}
              />
            )}
            {activeSubTab === "brand-room" && (
              <BrandRoomTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
            )}
            {activeSubTab === "cms" && (
              <CmsAdminTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
            )}
            {activeSubTab === "comms-integrations" && (
              <OutboxIntegrationsTab currentUserRole={effectiveRole} onRefreshStats={fetchOverviewStats} />
            )}
            {activeSubTab === "production-jobs" && (
              <ProductionCenter
                onNotify={(_m, _t) => {}}
                initialJobId={pendingJobId}
                onClearJob={() => setPendingJobId(null)}
              />
            )}
            {activeSubTab === "users" && (
              <UserManagementTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
              />
            )}
            {activeSubTab === "ws-mgmt" && (
              <WorkspaceManagementTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
              />
            )}
            {activeSubTab === "billing" && (
              <BillingAdminTab
                currentUserRole={effectiveRole}
                onRefreshStats={fetchOverviewStats}
              />
            )}
            {activeSubTab === "activity" && (
              <PlatformActivityTab currentUserRole={effectiveRole} />
            )}
            {activeSubTab === "support" && (
              <SupportViewTab currentUserRole={effectiveRole} />
            )}
            {activeSubTab === "system-health" && <SystemHealthTab />}
            {activeSubTab === "feature-flags" && (
              <FeatureFlagsTab currentUserRole={effectiveRole} />
            )}
            {activeSubTab === "settings" && (
              <PlatformSettingsTab currentUserRole={effectiveRole} />
            )}
            {activeSubTab === "document-templates" && (
              <DocumentTemplateManagementTab currentUserRole={effectiveRole} />
            )}
            {activeSubTab === "production-config" && (
              <ProductionConfigTab currentUserRole={effectiveRole} />
            )}
          </div>
        </main>
      </div>

      {/* MOBILE DRAWER */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
            onClick={() => setIsMobileDrawerOpen(false)}
          />

          <div className="relative w-72 max-w-[85vw] bg-theme-card border-r border-theme-main flex flex-col h-full shadow-2xl z-10">
            <div className="p-4 border-b border-theme-main flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-theme-accent flex items-center justify-center text-white font-bold">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold font-['Space_Grotesk'] text-theme-main">
                    ADMIN NAVIGATION
                  </h3>
                  <p className="text-[10px] text-theme-muted">All Operations Sections</p>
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

            <div className="p-3 border-b border-theme-main">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-theme-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Filter sections…"
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-theme-input border border-theme-main text-xs text-theme-main placeholder:text-theme-muted focus:outline-none focus:border-theme-accent"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {navGroups.map((group) => {
                const visibleItems = group.items.filter(
                  (item) =>
                    (canAccessProduction || !item.productionOnly) &&
                    (!navSearch || item.label.toLowerCase().includes(navSearch.toLowerCase()))
                );
                if (!visibleItems.length) return null;

                return (
                  <div key={group.label} className="space-y-1">
                    <div className="px-2 pt-1 pb-1 text-[10px] font-mono font-bold uppercase tracking-wider text-theme-muted">
                      {group.label}
                    </div>
                    {visibleItems.map((tab) => {
                      const isActive = activeSubTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => {
                            setActiveSubTab(tab.id);
                            setIsMobileDrawerOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                            isActive
                              ? "bg-theme-accent text-white shadow-md font-bold"
                              : "text-theme-muted hover:text-theme-main hover:bg-theme-elevated"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className={isActive ? "text-white" : "text-theme-muted"}>
                              {tab.icon}
                            </span>
                            <span>{tab.label}</span>
                          </div>
                          {tab.badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono tabular-nums font-bold ${
                                isActive
                                  ? "bg-white/20 text-white"
                                  : "bg-theme-elevated text-theme-muted"
                              }`}
                            >
                              {tab.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};