import React from "react";
import {
  Activity,
  AudioLines,
  Award,
  BarChart3,
  BookOpen,
  Boxes,
  Briefcase,
  Compass,
  Cpu,
  CreditCard,
  Disc3,
  Factory,
  FileEdit,
  FileText,
  Flag,
  Globe,
  HardDrive,
  Layers,
  LifeBuoy,
  Lock,
  MailCheck,
  Megaphone,
  PackageCheck,
  Palette,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  Tv,
  Users,
  Wand2,
  ClipboardList,
} from "lucide-react";
import { AdminOverviewStats, SystemAdminRole } from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";

// Canonical Operational Destinations for KeedoHub Admin HQ.
export type AdminDomainId =
  | "overview"
  | "kh-marketing"
  | "artists"
  | "releases"
  | "creative-department"
  | "production"
  | "culture"
  | "finance"
  | "platform";

export type ProductionPrimarySection =
  | "production-queue"
  | "content-delivery"
  | "performance-usage";

export type AdminSubTab =
  // 1. Command Centre
  | "overview"
  | "product-intelligence"
  // 2. KH Marketing (9 Working Desks)
  | "marketing-overview"
  | "marketing-strategy"
  | "marketing-calendar"
  | "marketing-workshop"
  | "marketing-kits"
  | "marketing-library"
  | "marketing-publishing"
  | "marketing-seo"
  | "marketing-analytics"
  // 3. Artist Management
  | "ws-mgmt"
  | "users"
  | "lifecycle-command"
  | "support"
  // 4. Releases & Distribution
  | "release-registry"
  | "release-campaigns"
  // 5. Creative Department
  | "creative-identity"
  | "artist-artwork"
  | "content-engine"
  | "lyrics-studio"
  | "kh-sessions"
  | "character-studio"
  | "audio"
  | "document-studio"
  | "production-config"
  // 6. Production & Delivery (EXACTLY 3 primary sections)
  | ProductionPrimarySection
  // 7. Culture & Opportunities
  | "cms"
  | "growth-discovery"
  | "culture-community"
  | "culture-promotions"
  // 8. Membership & Finance
  | "billing"
  // 9. Platform & Security
  | "email-studio"
  | "comms-integrations"
  | "public-site"
  | "homepage"
  | "portfolio"
  | "settings"
  | "feature-flags"
  | "activity"
  | "diagnostics"
  | "system-health"
  | "systems-inventory";

// Canonical URL slugs for active destinations
export const SUB_TAB_PATH: Record<AdminSubTab, string> = {
  overview: "pulse",
  "product-intelligence": "product-intelligence",
  "ws-mgmt": "artists",
  users: "account",
  "lifecycle-command": "lifecycle",
  support: "support",
  "release-registry": "releases",
  "release-campaigns": "release-campaigns",
  "creative-identity": "creative-identity",
  "artist-artwork": "artwork",
  "content-engine": "content-studio",
  "lyrics-studio": "lyrics-studio",
  "kh-sessions": "kh-sessions",
  "character-studio": "character-studio",
  audio: "audio",
  "document-studio": "documents",
  "production-config": "services",
  "production-queue": "production-queue",
  "content-delivery": "content-delivery",
  "performance-usage": "performance-usage",
  cms: "cms",
  "growth-discovery": "growth-discovery",
  "culture-community": "community",
  "culture-promotions": "promotions",
  "marketing-overview": "marketing",
  "marketing-strategy": "marketing-strategy",
  "marketing-calendar": "marketing-calendar",
  "marketing-workshop": "marketing-workshop",
  "marketing-kits": "marketing-kits",
  "marketing-library": "marketing-library",
  "marketing-publishing": "marketing-publishing",
  "marketing-seo": "marketing-seo",
  "marketing-analytics": "marketing-analytics",
  billing: "billing",
  "email-studio": "email-studio",
  "comms-integrations": "integrations",
  "public-site": "public-site",
  homepage: "homepage",
  portfolio: "portfolio",
  settings: "settings",
  "feature-flags": "feature-flags",
  activity: "activity",
  diagnostics: "diagnostics",
  "system-health": "system-health",
  "systems-inventory": "inventory",
};

// Compatibility redirects for legacy deep links, emails, and notifications.
export const LEGACY_SLUG_REDIRECTS: Record<string, { tab: AdminSubTab; queueView?: "jobs" | "requests"; deliveryView?: "review" | "deliveries" | "library" }> = {
  "command-center": { tab: "overview" },
  operations: { tab: "production-queue", queueView: "jobs" },
  production: { tab: "production-queue", queueView: "jobs" },
  "production-engine": { tab: "production-queue", queueView: "jobs" },
  "production-jobs": { tab: "production-queue", queueView: "jobs" },
  requests: { tab: "production-queue", queueView: "requests" },
  projects: { tab: "production-queue", queueView: "jobs" },
  attention: { tab: "production-queue", queueView: "jobs" },
  queue: { tab: "production-queue", queueView: "jobs" },
  review: { tab: "content-delivery", deliveryView: "review" },
  deliveries: { tab: "content-delivery", deliveryView: "deliveries" },
  library: { tab: "content-delivery", deliveryView: "library" },
  studio: { tab: "artist-artwork" },
  "studio-tools": { tab: "artist-artwork" },
  campaigns: { tab: "release-campaigns" },
  customers: { tab: "ws-mgmt" },
  workspaces: { tab: "ws-mgmt" },
  "workspace-mgmt": { tab: "ws-mgmt" },
  search: { tab: "ws-mgmt" },
  seo: { tab: "marketing-seo" },
  "finance-settings": { tab: "billing" },
};

// Also map raw legacy AdminSubTab IDs sent by alerts, notifications, or components
export const LEGACY_TAB_ID_REDIRECTS: Record<string, { tab: AdminSubTab; queueView?: "jobs" | "requests"; deliveryView?: "review" | "deliveries" | "library" }> = {
  operations: { tab: "production-queue", queueView: "jobs" },
  "production-jobs": { tab: "production-queue", queueView: "jobs" },
  requests: { tab: "production-queue", queueView: "requests" },
  projects: { tab: "production-queue", queueView: "jobs" },
  attention: { tab: "production-queue", queueView: "jobs" },
  queue: { tab: "production-queue", queueView: "jobs" },
  review: { tab: "content-delivery", deliveryView: "review" },
  deliveries: { tab: "content-delivery", deliveryView: "deliveries" },
  library: { tab: "content-delivery", deliveryView: "library" },
  studio: { tab: "artist-artwork" },
  "studio-tools": { tab: "artist-artwork" },
  campaigns: { tab: "release-campaigns" },
  customers: { tab: "ws-mgmt" },
  workspaces: { tab: "ws-mgmt" },
  search: { tab: "ws-mgmt" },
  seo: { tab: "marketing-seo" },
  "finance-settings": { tab: "billing" },
};

const PATH_TO_SUB_TAB: Record<string, AdminSubTab> = Object.fromEntries(
  Object.entries(SUB_TAB_PATH).map(([k, v]) => [v, k as AdminSubTab])
) as Record<string, AdminSubTab>;

// Operations tabs that require full admin (super_admin or admin), hidden from support role.
export const FULL_ADMIN_ONLY_TABS = new Set<AdminSubTab>([
  "product-intelligence",
  "character-studio",
  "production-queue",
  "content-delivery",
  "performance-usage",
  "content-engine",
  "audio",
  "production-config",
]);

export function resolveAdminTarget(raw: string): {
  tab: AdminSubTab;
  queueView?: "jobs" | "requests";
  deliveryView?: "review" | "deliveries" | "library";
} {
  const clean = (raw || "").trim().toLowerCase();
  if (clean in PATH_TO_SUB_TAB) return { tab: PATH_TO_SUB_TAB[clean] };
  if (clean in SUB_TAB_PATH) return { tab: clean as AdminSubTab };
  if (clean in LEGACY_TAB_ID_REDIRECTS) return LEGACY_TAB_ID_REDIRECTS[clean];
  if (clean in LEGACY_SLUG_REDIRECTS) return LEGACY_SLUG_REDIRECTS[clean];
  return { tab: "overview" };
}

export function resolveAdminPath(pathname: string): {
  tab: AdminSubTab;
  queueView?: "jobs" | "requests";
  deliveryView?: "review" | "deliveries" | "library";
} {
  const slug = pathname.replace(/^\/+/, "").replace(/\/+$/, "").split("/")[1] || "";
  if (!slug) return { tab: "overview" };
  return resolveAdminTarget(slug);
}

export function sanitizeTabForRole(tab: AdminSubTab, role: SystemAdminRole): AdminSubTab {
  if (!hasFullAdminAccess(role) && FULL_ADMIN_ONLY_TABS.has(tab)) {
    return "overview";
  }
  return tab;
}

export interface AdminNavItem {
  id: AdminSubTab;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  badge?: string;
  fullAdminOnly?: boolean;
  description: string;
}

export interface AdminDomainConfig {
  id: AdminDomainId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  summary: string;
  defaultTab: AdminSubTab;
  badge?: string;
  items: AdminNavItem[];
}

export function buildAdminDomains(
  stats: AdminOverviewStats | null,
  role: SystemAdminRole
): AdminDomainConfig[] {
  const canFullAdmin = hasFullAdminAccess(role);
  const alertsCount = stats?.operationalAlerts?.length || 0;
  const queues = stats?.operationalQueues;
  const productionCount =
    (queues?.unassignedRequests ?? 0) +
    (queues?.pendingQcJobs ?? 0) +
    (queues?.blockedJobs ?? 0) +
    (queues?.overdueJobs ?? 0);
  const billingIssues =
    (queues?.failedPayments ?? 0) +
    (queues?.graceSubscriptions ?? 0) +
    (queues?.pastDueSubscriptions ?? 0);
  const platformAlerts = queues?.outboxFailed ?? 0;

  const all: AdminDomainConfig[] = [
    {
      id: "overview",
      label: "Command Centre",
      shortLabel: "Command",
      icon: React.createElement(Compass, { className: "w-4 h-4" }),
      summary: "Actionable triage across approvals, production, releases, billing, support, and delivery alerts",
      defaultTab: "overview",
      badge: alertsCount > 0 ? String(alertsCount) : undefined,
      items: [
        {
          id: "overview",
          label: "Command Centre",
          shortLabel: "Overview",
          icon: React.createElement(Activity, { className: "w-3.5 h-3.5" }),
          description: "Live operational overview powered by real workspace, production, billing, and delivery records",
        },
        {
          id: "product-intelligence",
          label: "Product Intelligence",
          shortLabel: "Strategy",
          icon: React.createElement(Compass, { className: "w-3.5 h-3.5" }),
          fullAdminOnly: true,
          description: "Internal market research, gap analysis, weighted opportunity ranking, decisions, and 1–3 year roadmap",
        },
      ],
    },
    {
      id: "kh-marketing",
      label: "KH Marketing",
      shortLabel: "Marketing",
      icon: React.createElement(Megaphone, { className: "w-4 h-4" }),
      summary: "Internal KeedoHub creative marketing operating system: strategy, campaigns, workshop, carousels, motion, publishing, SEO, and analytics",
      defaultTab: "marketing-overview",
      items: [
        {
          id: "marketing-overview",
          label: "Overview",
          shortLabel: "Overview",
          icon: React.createElement(Sparkles, { className: "w-3.5 h-3.5" }),
          description: "Live marketing command overview, approval queues, variety checks, and quick launch across all 9 desks",
        },
        {
          id: "marketing-strategy",
          label: "Strategy & Campaigns",
          shortLabel: "Strategy",
          icon: React.createElement(Compass, { className: "w-3.5 h-3.5" }),
          description: "Campaign planner, coordinated AI Marketing Team, and KeedoHub Brand Governance",
        },
        {
          id: "marketing-calendar",
          label: "Content Calendar",
          shortLabel: "Calendar",
          icon: React.createElement(ClipboardList, { className: "w-3.5 h-3.5" }),
          description: "Weekly and monthly editorial schedule with franchise cadence and quick rescheduling",
        },
        {
          id: "marketing-workshop",
          label: "Creative Workshop",
          shortLabel: "Workshop",
          icon: React.createElement(Wand2, { className: "w-3.5 h-3.5" }),
          description: "All 4 formats unlocked, safe zones, AI visuals, QC checks, Carousel Studio, and Motion MP4 Studio",
        },
        {
          id: "marketing-kits",
          label: "Templates & Kits",
          shortLabel: "Templates",
          icon: React.createElement(Layers, { className: "w-3.5 h-3.5" }),
          description: "Editable 14-category template library across 5 visual families plus reusable campaign kits",
        },
        {
          id: "marketing-library",
          label: "Marketing Library",
          shortLabel: "Library",
          icon: React.createElement(HardDrive, { className: "w-3.5 h-3.5" }),
          description: "Central home for posts, carousels, motion videos, generated media, ideas, and approved campaigns",
        },
        {
          id: "marketing-publishing",
          label: "Publishing Desk",
          shortLabel: "Publishing",
          icon: React.createElement(MailCheck, { className: "w-3.5 h-3.5" }),
          description: "Approval-gated publishing workflow, honest channel connector posture, and manual share handoff",
        },
        {
          id: "marketing-seo",
          label: "SEO & Growth",
          shortLabel: "SEO",
          icon: React.createElement(Globe, { className: "w-3.5 h-3.5" }),
          description: "Site metadata, sitemap, robots.txt, and Google Search Console readiness",
        },
        {
          id: "marketing-analytics",
          label: "Analytics",
          shortLabel: "Analytics",
          icon: React.createElement(BarChart3, { className: "w-3.5 h-3.5" }),
          description: "Real database activity metrics with source timestamps and honest external metric availability",
        },
      ],
    },
    {
      id: "artists",
      label: "Artist Management",
      shortLabel: "Artists",
      icon: React.createElement(Users, { className: "w-4 h-4" }),
      summary: "Artist directory, workspaces, Artist DNA, onboarding lifecycle, accounts, roles, and support cases",
      defaultTab: "ws-mgmt",
      badge:
        stats && stats.openSupportTickets > 0
          ? String(stats.openSupportTickets)
          : stats
          ? String(stats.totalWorkspaces)
          : undefined,
      items: [
        {
          id: "ws-mgmt",
          label: "Artist Directory & Workspaces",
          shortLabel: "Artists",
          icon: React.createElement(HardDrive, { className: "w-3.5 h-3.5" }),
          badge: stats ? String(stats.totalWorkspaces) : undefined,
          description: "Search artists, inspect workspaces, Artist DNA, releases, diagnostics, and status controls",
        },
        {
          id: "users",
          label: "Accounts & Roles",
          shortLabel: "Accounts",
          icon: React.createElement(Users, { className: "w-3.5 h-3.5" }),
          badge: stats ? String(stats.totalUsers) : undefined,
          description: "Account status controls, memberships, and super_admin-governed staff roles",
        },
        {
          id: "lifecycle-command",
          label: "Onboarding & Lifecycle",
          shortLabel: "Lifecycle",
          icon: React.createElement(TrendingUp, { className: "w-3.5 h-3.5" }),
          description: "Artist onboarding progress, activation states, and retention sweeps",
        },
        {
          id: "support",
          label: "Support Cases",
          shortLabel: "Support",
          icon: React.createElement(LifeBuoy, { className: "w-3.5 h-3.5" }),
          badge: stats && stats.openSupportTickets > 0 ? String(stats.openSupportTickets) : undefined,
          description: "Support queue, sanitized diagnostics, and operator resolution notes",
        },
      ],
    },
    {
      id: "releases",
      label: "Releases & Distribution",
      shortLabel: "Releases",
      icon: React.createElement(Disc3, { className: "w-4 h-4" }),
      summary: "Shared release registry, readiness, honest distribution status, and sequential campaign rollout kits",
      defaultTab: "release-registry",
      badge: stats && stats.activeReleases > 0 ? String(stats.activeReleases) : undefined,
      items: [
        {
          id: "release-registry",
          label: "Release Registry",
          shortLabel: "Registry",
          icon: React.createElement(Disc3, { className: "w-3.5 h-3.5" }),
          badge: stats ? String(stats.activeReleases) : undefined,
          description: "Inspect every release across workspaces, readiness checks, blueprints, and verified distribution status",
        },
        {
          id: "release-campaigns",
          label: "Campaign Kits",
          shortLabel: "Campaigns",
          icon: React.createElement(Megaphone, { className: "w-3.5 h-3.5" }),
          description: "Release-specific campaign activation, 30-day rollout kits, and sequential deliverable unlocking",
        },
      ],
    },
    {
      id: "creative-department",
      label: "Creative Department",
      shortLabel: "Creative",
      icon: React.createElement(Palette, { className: "w-4 h-4" }),
      summary: "Visual identity proposals, Cover Art Brain, Content Studio, Lyrics, KH Sessions, Audio QA, Document Templates, and presets",
      defaultTab: "creative-identity",
      items: [
        {
          id: "creative-identity",
          label: "Creative Identity Studio",
          shortLabel: "Identity",
          icon: React.createElement(Palette, { className: "w-3.5 h-3.5" }),
          description: "Artist visual identity proposals, version history, and artist-approval governance",
        },
        {
          id: "artist-artwork",
          label: "Cover Art Brain",
          shortLabel: "Artwork",
          icon: React.createElement(Wand2, { className: "w-3.5 h-3.5" }),
          description: "Admin-controlled cover art production and curated visual directions",
        },
        {
          id: "content-engine",
          label: "Artist Presence Studio",
          shortLabel: "Presence",
          icon: React.createElement(Sparkles, { className: "w-3.5 h-3.5" }),
          fullAdminOnly: true,
          description: "Artist Presence programmes, rolling 30-day pipelines, 10-point QC, and memory oversight",
        },
        {
          id: "lyrics-studio",
          label: "Lyrics Studio",
          shortLabel: "Lyrics",
          icon: React.createElement(FileText, { className: "w-3.5 h-3.5" }),
          description: "Lyrics authoring, .LRC audio sync, and release-linked lyric assets",
        },
        {
          id: "kh-sessions",
          label: "KH Sessions",
          shortLabel: "Sessions",
          icon: React.createElement(Tv, { className: "w-3.5 h-3.5" }),
          description: "Session episodes, host identity, assets, and likeness consent safeguards",
        },
        {
          id: "character-studio",
          label: "Character & Visual Studio",
          shortLabel: "Characters",
          icon: React.createElement(Layers, { className: "w-3.5 h-3.5" }),
          fullAdminOnly: true,
          description: "Character turnaround sheets, locked masters, visual consistency, outfits, poses, and storyboards",
        },
        {
          id: "audio",
          label: "Audio QA",
          shortLabel: "Audio QA",
          icon: React.createElement(AudioLines, { className: "w-3.5 h-3.5" }),
          fullAdminOnly: true,
          description: "Master audio inspection, format validation, and delivery readiness",
        },
        {
          id: "document-studio",
          label: "Document Templates",
          shortLabel: "Documents",
          icon: React.createElement(FileText, { className: "w-3.5 h-3.5" }),
          description: "Artist document templates, version history, document requests, and issued records",
        },
        {
          id: "production-config",
          label: "Studio Presets & Config",
          shortLabel: "Presets",
          icon: React.createElement(Sliders, { className: "w-3.5 h-3.5" }),
          fullAdminOnly: true,
          description: "Studio service configuration, priorities, categories, and turnaround presets",
        },
      ],
    },
    {
      id: "production",
      label: "Production & Delivery",
      shortLabel: "Production",
      icon: React.createElement(Factory, { className: "w-4 h-4" }),
      summary: "Three consolidated sections replacing the legacy 13-tab console: Queue, Content & Delivery, and Performance & Usage",
      defaultTab: "production-queue",
      badge: productionCount > 0 ? String(productionCount) : undefined,
      items: [
        {
          id: "production-queue",
          label: "Production Queue",
          shortLabel: "Queue",
          icon: React.createElement(ClipboardList, { className: "w-3.5 h-3.5" }),
          badge: productionCount > 0 ? String(productionCount) : undefined,
          fullAdminOnly: true,
          description: "Intake, briefs, triage, assignment, active jobs, priorities, due dates, blocked and overdue work",
        },
        {
          id: "content-delivery",
          label: "Content & Delivery",
          shortLabel: "Delivery",
          icon: React.createElement(PackageCheck, { className: "w-3.5 h-3.5" }),
          badge: stats && stats.pendingApprovals > 0 ? String(stats.pendingApprovals) : undefined,
          fullAdminOnly: true,
          description: "Production outputs, versions, internal QC, proofs, approvals, revisions, final delivery, and Library assets",
        },
        {
          id: "performance-usage",
          label: "Performance & Usage",
          shortLabel: "Performance",
          icon: React.createElement(BarChart3, { className: "w-3.5 h-3.5" }),
          fullAdminOnly: true,
          description: "Verified production activity, studio workload, completion counts, turnaround, and asset usage",
        },
      ],
    },
    {
      id: "culture",
      label: "Culture & Opportunities",
      shortLabel: "Culture",
      icon: React.createElement(Megaphone, { className: "w-4 h-4" }),
      summary: "Journal & editorial CMS, verified opportunities, community submissions, and native promotions",
      defaultTab: "cms",
      items: [
        {
          id: "cms",
          label: "Journal & Editorial",
          shortLabel: "Journal",
          icon: React.createElement(FileEdit, { className: "w-3.5 h-3.5" }),
          description: "Approval-controlled editorial articles and monographs published to /journal",
        },
        {
          id: "growth-discovery",
          label: "Opportunities & Radar",
          shortLabel: "Opportunities",
          icon: React.createElement(Award, { className: "w-3.5 h-3.5" }),
          description: "Verified artist opportunities, playlists/curators, deadlines, and Artist Feed announcements",
        },
        {
          id: "culture-community",
          label: "Community & Submissions",
          shortLabel: "Community",
          icon: React.createElement(Users, { className: "w-3.5 h-3.5" }),
          description: "Moderation queue for community submissions, drops, and artist spotlights",
        },
        {
          id: "culture-promotions",
          label: "Promotions",
          shortLabel: "Promotions",
          icon: React.createElement(Megaphone, { className: "w-3.5 h-3.5" }),
          description: "First-party native promotions and deduplicated reach tracking",
        },
      ],
    },
    {
      id: "finance",
      label: "Membership & Finance",
      shortLabel: "Finance",
      icon: React.createElement(CreditCard, { className: "w-4 h-4" }),
      summary: "Pro & Premier subscriptions, Paystack transactions, webhooks, release activations, reconciliation, and overrides",
      defaultTab: "billing",
      badge: billingIssues > 0 ? String(billingIssues) : undefined,
      items: [
        {
          id: "billing",
          label: "Billing, Paystack & Plans",
          shortLabel: "Billing",
          icon: React.createElement(CreditCard, { className: "w-3.5 h-3.5" }),
          badge: billingIssues > 0 ? String(billingIssues) : undefined,
          description: "Pro & Premier plans, Paystack reconciliation, release activation payments, overrides, and pricing catalog",
        },
      ],
    },
    {
      id: "platform",
      label: "Platform & Security",
      shortLabel: "Platform",
      icon: React.createElement(Settings, { className: "w-4 h-4" }),
      summary: "Email Studio, Resend delivery monitor, Paystack & OAuth integrations, public site, settings, audit logs, and diagnostics",
      defaultTab: "comms-integrations",
      badge: platformAlerts > 0 ? String(platformAlerts) : undefined,
      items: [
        {
          id: "email-studio",
          label: "Email Studio",
          shortLabel: "Email Studio",
          icon: React.createElement(MailCheck, { className: "w-3.5 h-3.5" }),
          badge: platformAlerts > 0 ? String(platformAlerts) : undefined,
          description: "Template library, editor, desktop/mobile preview, version history, safe test sending, and Resend delivery monitor",
        },
        {
          id: "comms-integrations",
          label: "Integrations & Music OAuth",
          shortLabel: "Integrations",
          icon: React.createElement(Globe, { className: "w-3.5 h-3.5" }),
          description: "Paystack gateway, Gemini AI, Connected Music OAuth readiness, and platform systems inventory",
        },
        {
          id: "public-site",
          label: "Homepage & Portfolio",
          shortLabel: "Public Site",
          icon: React.createElement(Globe, { className: "w-3.5 h-3.5" }),
          description: "Public landing sections and portfolio showcase configuration",
        },
        {
          id: "settings",
          label: "Settings & Feature Flags",
          shortLabel: "Settings",
          icon: React.createElement(Lock, { className: "w-3.5 h-3.5" }),
          description: "Platform guardrails, maintenance gates, and controlled feature rollouts",
        },
        {
          id: "activity",
          label: "Audit & Activity Logs",
          shortLabel: "Audit Logs",
          icon: React.createElement(ShieldCheck, { className: "w-3.5 h-3.5" }),
          description: "Immutable history of administrative actions, overrides, and role changes",
        },
        {
          id: "diagnostics",
          label: "System Health & Inventory",
          shortLabel: "Health",
          icon: React.createElement(Cpu, { className: "w-3.5 h-3.5" }),
          description: "Database readiness, runtime health, and complete platform system inventory",
        },
      ],
    },
  ];

  return all
    .map((hub) => {
      const items = hub.items.filter((item) => canFullAdmin || !item.fullAdminOnly);
      const defaultTab = items.some((i) => i.id === hub.defaultTab)
        ? hub.defaultTab
        : items[0]?.id || hub.defaultTab;
      return { ...hub, items, defaultTab };
    })
    .filter((hub) => hub.items.length > 0);
}

export function findDomainForTab(domains: AdminDomainConfig[], tab: AdminSubTab): AdminDomainConfig {
  if (tab.startsWith("marketing-")) {
    return domains.find((d) => d.id === "kh-marketing") || domains[0];
  }
  if (tab === "homepage" || tab === "portfolio") {
    return domains.find((d) => d.id === "platform") || domains[0];
  }
  if (tab === "feature-flags") {
    return domains.find((d) => d.id === "platform") || domains[0];
  }
  if (tab === "system-health" || tab === "systems-inventory") {
    return domains.find((d) => d.id === "platform") || domains[0];
  }
  return domains.find((d) => d.items.some((i) => i.id === tab)) || domains[0];
}

export function findItemForTab(domain: AdminDomainConfig, tab: AdminSubTab): AdminNavItem {
  const exact = domain.items.find((i) => i.id === tab);
  if (exact) return exact;
  if (tab.startsWith("marketing-")) {
    return domain.items.find((i) => i.id === "marketing-overview") || domain.items[0];
  }
  if (tab === "homepage" || tab === "portfolio") {
    return domain.items.find((i) => i.id === "public-site") || domain.items[0];
  }
  if (tab === "feature-flags") {
    return domain.items.find((i) => i.id === "settings") || domain.items[0];
  }
  if (tab === "system-health" || tab === "systems-inventory") {
    return domain.items.find((i) => i.id === "diagnostics") || domain.items[0];
  }
  return domain.items[0];
}

export interface QuickJumpShortcut {
  key: string;
  id: AdminSubTab;
  label: string;
  description: string;
  domainLabel: string;
  icon: React.ReactNode;
  opts?: { workspaceId?: string | null; search?: string | null; releaseId?: string | null };
}

export function buildNestedShortcuts(domains: AdminDomainConfig[]): QuickJumpShortcut[] {
  const shortcuts: QuickJumpShortcut[] = domains.flatMap((hub) =>
    hub.items.map((item) => ({
      key: `nav-${item.id}`,
      id: item.id,
      label: item.label,
      description: item.description,
      domainLabel: hub.label,
      icon: item.icon,
    }))
  );

  const subShortcuts: QuickJumpShortcut[] = [
    {
      key: "sub-feature-flags",
      id: "feature-flags",
      label: "Feature Flags",
      description: "Toggle platform capabilities and controlled rollouts",
      domainLabel: "Platform & Security",
      icon: React.createElement(Flag, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-system-health",
      id: "system-health",
      label: "System Health Telemetry",
      description: "Runtime health, database status, and AI configuration",
      domainLabel: "Platform & Security",
      icon: React.createElement(Cpu, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-systems-inventory",
      id: "systems-inventory",
      label: "Complete Systems Inventory",
      description: "Full platform modules, endpoints, and capability catalog",
      domainLabel: "Platform & Security",
      icon: React.createElement(Boxes, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-homepage",
      id: "homepage",
      label: "Homepage Experience",
      description: "Public landing sections, editorial slots, and CTAs",
      domainLabel: "Platform & Security",
      icon: React.createElement(BookOpen, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-portfolio",
      id: "portfolio",
      label: "Portfolio Showcase",
      description: "Public showcase case studies and portfolio items",
      domainLabel: "Platform & Security",
      icon: React.createElement(Briefcase, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-marketing-calendar",
      id: "marketing-calendar",
      label: "Marketing Content Calendar",
      description: "Schedule and filter KH Marketing content",
      domainLabel: "Culture · Marketing",
      icon: React.createElement(Layers, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-marketing-kits",
      id: "marketing-kits",
      label: "Marketing Kits",
      description: "Multi-asset marketing kits and rollout bundles",
      domainLabel: "Culture · Marketing",
      icon: React.createElement(Layers, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-marketing-workshop",
      id: "marketing-workshop",
      label: "Creative Workshop",
      description: "Live PNG preview, safe zones, and approvals",
      domainLabel: "Culture · Marketing",
      icon: React.createElement(Wand2, { className: "w-3.5 h-3.5" }),
    },
    {
      key: "sub-marketing-seo",
      id: "marketing-seo",
      label: "SEO & Discoverability",
      description: "Canonical meta tags, sitemap, and robots.txt controls",
      domainLabel: "Culture · Marketing",
      icon: React.createElement(Globe, { className: "w-3.5 h-3.5" }),
    },
  ];

  return [...shortcuts, ...subShortcuts];
}
