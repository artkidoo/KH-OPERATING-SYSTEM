import React, { Suspense } from "react";
import { ActiveTab } from "../../types";
import { useMembership } from "../../hooks/useMembership";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { workspaceNavFor } from "../../utils/navigation";
import { WorkspaceHome } from "./WorkspaceHome";
import type { MyWorkSubTab } from "./MyWorkView";
import { WorkspaceSectionSkeleton } from "../skeletons/ModuleSkeletons";
import { WorkspaceVectorScene } from "./WorkspaceVectorScene";
import { lazyWithRetry } from "../../utils/lazyWithRetry";

const CreativeDepartmentView = lazyWithRetry(() =>
  import("./CreativeDepartmentView").then((m) => ({ default: m.CreativeDepartmentView }))
);
const MyWorkView = lazyWithRetry(() =>
  import("./MyWorkView").then((m) => ({ default: m.MyWorkView }))
);
const DocumentsHub = lazyWithRetry(() =>
  import("./DocumentsHub").then((m) => ({ default: m.DocumentsHub }))
);
const BrandProfileView = lazyWithRetry(() =>
  import("../brand/BrandProfileView").then((m) => ({ default: m.BrandProfileView }))
);
const MembershipView = lazyWithRetry(() =>
  import("../MembershipView").then((m) => ({ default: m.MembershipView }))
);
const ProfileView = lazyWithRetry(() =>
  import("../ProfileView").then((m) => ({ default: m.ProfileView }))
);
const ArtistProfileView = lazyWithRetry(() =>
  import("./ArtistProfileView").then((m) => ({ default: m.ArtistProfileView }))
);

const SectionSuspenseFallback = <WorkspaceSectionSkeleton />;
import {
  Home,
  Briefcase,
  FileText,
  Crown,
  ChevronRight,
  Sparkles,
  Fingerprint,
  ArrowRight,
  Disc3,
  Package,
  ShieldCheck,
  LibraryBig,
  Wand2,
  Calendar,
  Palette,
} from "lucide-react";

export type ShellSection =
  | "home"
  | "creative-department"
  | "my-work"
  | "review"
  | "projects"
  | "music"
  | "releases"
  | "artwork"
  | "marketing"
  | "content"
  | "creative"
  | "asset-kits"
  | "library"
  | "requests"
  | "membership"
  | "profile"
  | "brand"
  | "brand-profile"
  | "brand-kits"
  | "presentations"
  | "business"
  | "documents"
  | "create";

const ICONS: Record<string, React.ReactNode> = {
  home: <Home className="w-4 h-4" />,
  "creative-department": <Sparkles className="w-4 h-4" />,
  "my-work": <Briefcase className="w-4 h-4" />,
  documents: <FileText className="w-4 h-4" />,
  membership: <Crown className="w-4 h-4" />,
};

const CREATIVE_SECTIONS = new Set<ShellSection>([
  "creative-department",
  "releases",
  "music",
  "artwork",
  "asset-kits",
  "content",
  "creative",
  "marketing",
  "brand-kits",
  "presentations",
  "create",
]);

const MY_WORK_SECTIONS = new Set<ShellSection>([
  "my-work",
  "review",
  "requests",
  "projects",
  "library",
]);

interface QuickAppShortcut {
  section: ShellSection;
  label: string;
  icon: React.ReactNode;
}

export function WorkspaceShell({
  onNotify,
  onNavigateTab,
  initialSection = "home",
  onSectionChange,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateTab: (t: ActiveTab, section?: ShellSection) => void;
  initialSection?: ShellSection;
  onSectionChange?: (s: ShellSection) => void;
}) {
  const { identity } = useMembership();
  const { activeWorkspace, workspaces, switchWorkspace, user } = useAuth();
  const { projects, creativeRequests, assets, refreshWorkspace } = useWorkspace();
  const [section, setSection] = React.useState<ShellSection>(initialSection);
  const [openProject, setOpenProject] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (initialSection && initialSection !== section) setSection(initialSection);
  }, [initialSection]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cbWsId = params.get("workspaceId");
    if (
      params.get("billingCallback") === "1" &&
      cbWsId &&
      activeWorkspace?.id !== cbWsId &&
      workspaces.some((w) => w.id === cbWsId)
    ) {
      switchWorkspace(cbWsId);
    }
  }, [activeWorkspace?.id, workspaces, switchWorkspace]);

  const nav = workspaceNavFor(identity);

  const quickApps: QuickAppShortcut[] =
    identity === "brand"
      ? [
          { section: "creative-department", label: "Creative Studio", icon: <Wand2 className="w-3.5 h-3.5" /> },
          { section: "marketing", label: "Strategy & Moments", icon: <Calendar className="w-3.5 h-3.5" /> },
          { section: "review", label: "Review Room", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          { section: "library", label: "Brand Vault", icon: <LibraryBig className="w-3.5 h-3.5" /> },
          { section: "brand-profile", label: "Brand DNA", icon: <Fingerprint className="w-3.5 h-3.5" /> },
        ]
      : [
          { section: "releases", label: "Releases", icon: <Disc3 className="w-3.5 h-3.5" /> },
          { section: "artwork", label: "Artwork Studio", icon: <Palette className="w-3.5 h-3.5" /> },
          { section: "asset-kits", label: "Career Kits", icon: <Package className="w-3.5 h-3.5" /> },
          { section: "review", label: "Review Room", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          { section: "library", label: "Asset Library", icon: <LibraryBig className="w-3.5 h-3.5" /> },
          { section: "profile", label: "Artist DNA", icon: <Fingerprint className="w-3.5 h-3.5" /> },
        ];

  // Everything in Brand Creative ultimately creates structured requests with Brand DNA metadata.
  const handleBrandRequest = async (
    reqType: string,
    title: string,
    metadata?: Record<string, any>
  ) => {
    try {
      const { api } = await import("../../services/api");
      const wsId = activeWorkspace?.id;
      if (!wsId) {
        onNotify("Select a workspace first.", "error");
        return;
      }
      await api.creativeRequests.create(wsId, {
        title: `${title} — Brand Request`,
        requestType: reqType,
        serviceName: reqType,
        briefDetails: `Brand OS request for ${title}. Studio should apply Brand DNA automatically.`,
        ...(metadata?.momentId ? { momentId: metadata.momentId } : {}),
        ...(metadata?.productId ? { productId: metadata.productId } : {}),
        ...(metadata?.brandOpportunityKey
          ? { brandOpportunityKey: metadata.brandOpportunityKey }
          : {}),
        ...(metadata ? { metadata } : {}),
      } as never);
      await refreshWorkspace();
      onNotify(`"${title}" sent to KeedoHub Studio.`, "success");
      setSection("requests");
      onSectionChange?.("requests");
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : "Request failed", "error");
    }
  };

  function BrandGuardNotice({ label, onBack }: { label: string; onBack: () => void }) {
    return (
      <div className="workspace-os-glass rounded-3xl p-8 text-center space-y-3">
        <p className="text-[11px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)]">
          BRAND WORKSPACE
        </p>
        <h2 className="text-lg font-bold text-[var(--bento-text)]">
          {label} is an artist-only tool
        </h2>
        <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
          Brand workspaces stay focused on Strategy &amp; Moments, Turnkey Brand Kits,
          Brand DNA, Executive Documents, Requests, Projects, and Delivered Library.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer"
        >
          Back to Brand Home
        </button>
      </div>
    );
  }

  const goProjects = (id?: string) => {
    if (id) setOpenProject(id);
    setSection("projects");
    onSectionChange?.("projects");
  };

  const navTo = (s: ShellSection) => {
    if (s !== "projects") setOpenProject(null);
    setSection(s);
    onSectionChange?.(s);
  };

  const primaryGroupForSection = (s: ShellSection): string => {
    if (s === "home") return "home";
    if (CREATIVE_SECTIONS.has(s)) return "creative-department";
    if (MY_WORK_SECTIONS.has(s)) return "my-work";
    if (s === "documents" || s === "business") return "documents";
    if (s === "membership") return "membership";
    return s;
  };

  const currentGroup = primaryGroupForSection(section);

  const myWorkSubTabForSection = (s: ShellSection): MyWorkSubTab => {
    if (s === "review") return "review";
    if (s === "projects") return "projects";
    if (s === "library") return "library";
    return "requests";
  };

  interface BreadcrumbItem {
    id: string;
    label: string;
    onClick?: () => void;
    icon?: React.ReactNode;
    active?: boolean;
  }

  const getBreadcrumbs = (): BreadcrumbItem[] => {
    const crumbs: BreadcrumbItem[] = [
      {
        id: "crumb-home",
        label: identity === "brand" ? "Brand OS" : "Artist OS",
        icon: <Home className="w-3.5 h-3.5" />,
        onClick:
          section === "home" && !openProject
            ? undefined
            : () => {
                setOpenProject(null);
                navTo("home");
              },
        active: section === "home" && !openProject,
      },
    ];

    if (section === "home") return crumbs;

    if (CREATIVE_SECTIONS.has(section)) {
      crumbs.push({
        id: "crumb-creative-dept",
        label: identity === "brand" ? "Brand Creative Dept" : "Artist Creative Dept",
        active: true,
      });
      return crumbs;
    }

    if (MY_WORK_SECTIONS.has(section)) {
      crumbs.push({
        id: "crumb-my-work",
        label: "My Work",
        onClick: openProject
          ? () => {
              setOpenProject(null);
              navTo("projects");
            }
          : undefined,
        active: !openProject,
      });
      if (openProject) {
        const proj = projects.find((p) => p.id === openProject);
        crumbs.push({
          id: "crumb-project-leaf",
          label: proj?.title || "Project Details",
          active: true,
        });
      }
      return crumbs;
    }

    if (section === "documents" || section === "business") {
      crumbs.push({
        id: "crumb-documents",
        label: "Documents",
        active: true,
      });
      return crumbs;
    }

    if (section === "membership") {
      crumbs.push({
        id: "crumb-membership",
        label: "Membership",
        active: true,
      });
      return crumbs;
    }

    if (section === "brand-profile" || section === "brand") {
      crumbs.push({
        id: "crumb-brand-dna",
        label: "Brand DNA & Guidelines",
        active: true,
      });
      return crumbs;
    }

    if (section === "profile") {
      crumbs.push({
        id: "crumb-profile",
        label: identity === "brand" ? "Brand DNA & Settings" : "Artist DNA & Settings",
        active: true,
      });
      return crumbs;
    }

    return crumbs;
  };

  const isBrandArtistViolation =
    identity === "brand" &&
    (section === "releases" ||
      section === "music" ||
      section === "artwork" ||
      section === "asset-kits" ||
      section === "content");

  const identityTarget: ShellSection = identity === "brand" ? "brand-profile" : "profile";
  const isIdentitySection =
    section === "profile" || section === "brand-profile" || section === "brand";

  const activeProjectsCount = projects.filter((p) => p.status !== "completed").length;
  const openRequestsCount = creativeRequests.filter(
    (r: any) => !["DELIVERED", "COMPLETED", "CANCELLED"].includes(String(r.lifecycleStatus || r.status || "").toUpperCase())
  ).length;

  if (!activeWorkspace) {
    const isAdminAccount =
      user?.systemRole === "super_admin" ||
      user?.systemRole === "admin" ||
      user?.systemRole === "support";
    return (
      <div className="workspace-os-glass mx-auto max-w-xl p-8 text-center space-y-4 my-8">
        <p className="text-[11px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
          {isAdminAccount ? "Operator Account" : "Workspace Setup"}
        </p>
        <h2 className="text-xl font-bold text-[var(--bento-text)]">
          {isAdminAccount
            ? "No personal tenant workspace is attached to this operator account"
            : "Select or create a workspace to begin"}
        </h2>
        <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
          {isAdminAccount
            ? "Platform Owner and Admin accounts manage all Artist and Brand tenants from Admin HQ. To explore a customer workspace UI directly, sign in with an Artist/Brand account or launch Sandbox Demo from the Customer portal."
            : "Your session is active, but no active Artist or Brand workspace is selected yet."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {isAdminAccount && (
            <button
              type="button"
              onClick={() => onNavigateTab("admin")}
              className="px-4 py-2.5 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer"
            >
              Open Admin HQ
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateTab("overview")}
            className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] bg-transparent text-xs font-semibold text-[var(--bento-text)] cursor-pointer hover:bg-[var(--bento-elevated)]/50"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="workspace-container relative">
      {/* Subtle ambient backdrop */}
      <div className="pointer-events-none fixed inset-0 bg-bento-dots opacity-10 -z-10" />

      <div className="workspace-shell-grid">
        {/* Left OS Navigation Rail — Core System Destinations + Direct App Dock */}
        <aside className="workspace-sidebar hidden lg:flex flex-col justify-between gap-4">
          <div className="space-y-4">
            {/* Window Header Chrome */}
            <div className="px-2 pt-0.5 pb-2.5 border-b border-[var(--bento-border)] space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent-color)]" />
                  <span className="w-2 h-2 rounded-full bg-[var(--bento-border)]" />
                  <span className="w-2 h-2 rounded-full bg-[var(--bento-border)]" />
                </div>
                <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)] uppercase">
                  {identity === "brand" ? "Brand OS" : "Artist OS"}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                  {activeWorkspace.name}
                </p>
                <p className="text-[10px] font-mono text-[var(--bento-subtle)] truncate">
                  {identity === "brand" ? "Identity & Campaign Desk" : "Release & Rollout Desk"}
                </p>
              </div>
            </div>

            {/* System Core */}
            <div className="space-y-1">
              <p className="px-2.5 pb-1 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
                System
              </p>
              <nav aria-label="Workspace Navigation" className="space-y-0.5">
                {nav.map((n) => {
                  const isSelected = currentGroup === n.key;
                  return (
                    <button
                      key={n.key}
                      type="button"
                      onClick={() => navTo(n.key as ShellSection)}
                      className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-theme-accent shadow-xs"
                          : "text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)]/55 hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {ICONS[n.key] || null}
                      <span className="truncate">{n.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* 1-Click OS App Shortcuts */}
            <div className="pt-3 border-t border-[var(--bento-border)] space-y-1">
              <p className="px-2.5 pb-1 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
                Studio Apps
              </p>
              <div className="space-y-0.5">
                {quickApps.map((app) => {
                  const isAppActive = section === app.section;
                  return (
                    <button
                      key={app.section}
                      type="button"
                      onClick={() => navTo(app.section)}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                        isAppActive
                          ? "text-[var(--accent-pill-text)] bg-[var(--accent-light)]"
                          : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]/40"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-[var(--accent-pill-text)] shrink-0 opacity-85">
                          {app.icon}
                        </span>
                        <span className="truncate">{app.label}</span>
                      </span>
                      <ChevronRight className="w-3 h-3 opacity-40 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Account & Creative DNA Footer Trigger */}
          <div className="pt-3 border-t border-[var(--bento-border)]">
            <button
              type="button"
              onClick={() => navTo(identityTarget)}
              className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                isIdentitySection
                  ? "bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)]"
                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] hover:border-[var(--accent-border)] hover:bg-[var(--bento-card-hover)]"
              }`}
            >
              <Fingerprint className="w-4 h-4 shrink-0 text-[var(--accent-pill-text)]" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate">
                  {identity === "brand" ? "Brand DNA" : "Artist DNA"}
                </p>
                <p className="text-[10px] text-[var(--bento-subtle)] truncate">
                  {user?.fullName || activeWorkspace?.name || "Account & Settings"}
                </p>
              </div>
            </button>
          </div>
        </aside>

        {/* Main Workspace Stage */}
        <main className="workspace-main min-w-0 space-y-4">
          {/* OS Command & Breadcrumb Bar */}
          <div className="workspace-toolbar">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="hidden sm:flex items-center gap-1 pr-2 border-r border-[var(--bento-border)] shrink-0">
                <span className="w-2 h-2 rounded-full bg-[var(--accent-color)]" />
                <span className="w-2 h-2 rounded-full bg-[var(--bento-border)]" />
                <span className="w-2 h-2 rounded-full bg-[var(--bento-border)]" />
              </div>

              {section !== "home" && (
                <button
                  id="workspace-return-hub-btn"
                  type="button"
                  onClick={() => {
                    setOpenProject(null);
                    navTo("home");
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] text-[var(--bento-text)] text-[11px] font-bold transition-all cursor-pointer border border-[var(--bento-border)] shrink-0"
                  title="Return to Workspace Home"
                >
                  <Home className="w-3 h-3 text-[var(--accent-pill-text)]" />
                  <span className="hidden sm:inline">Desktop</span>
                </button>
              )}

              <nav aria-label="Breadcrumbs" className="flex items-center gap-1.5 flex-wrap text-xs">
                {getBreadcrumbs().map((crumb, idx, arr) => {
                  const isLast = idx === arr.length - 1;
                  return (
                    <React.Fragment key={crumb.id}>
                      {idx > 0 && (
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0 select-none" />
                      )}
                      {crumb.onClick && !isLast ? (
                        <button
                          type="button"
                          onClick={crumb.onClick}
                          className="flex items-center gap-1 font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
                          title={`Go to ${crumb.label}`}
                        >
                          {crumb.icon}
                          <span className="truncate max-w-[120px] sm:max-w-[180px]">
                            {crumb.label}
                          </span>
                        </button>
                      ) : (
                        <span
                          className={`flex items-center gap-1 font-bold ${
                            isLast
                              ? "text-[var(--accent-pill-text)]"
                              : "text-[var(--bento-text)]"
                          }`}
                        >
                          {crumb.icon}
                          <span className="truncate max-w-[140px] sm:max-w-[220px]">
                            {crumb.label}
                          </span>
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </nav>
            </div>

            {/* Identity DNA Shortcut + Active Workspace Switcher */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navTo(identityTarget)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                  isIdentitySection
                    ? "bg-theme-accent border-transparent"
                    : "bg-[var(--bento-elevated)] border-[var(--bento-border)] text-[var(--bento-text)] hover:border-[var(--accent-border)] hover:bg-[var(--bento-card-hover)]"
                }`}
              >
                <Fingerprint className="w-3 h-3 text-[var(--accent-pill-text)]" />
                <span className="hidden sm:inline">
                  {identity === "brand" ? "Brand DNA" : "Artist DNA"}
                </span>
              </button>

              {workspaces.length > 1 ? (
                <select
                  value={activeWorkspace?.id || ""}
                  onChange={(e) => switchWorkspace(e.target.value)}
                  className="bg-[var(--bento-elevated)] border border-[var(--bento-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--bento-text)] font-bold cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.identityType === "brand" ? "Brand" : "Artist"})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)]">
                  <Sparkles className="w-3 h-3 text-[var(--accent-pill-text)]" />
                  <span className="truncate max-w-[150px]">
                    {activeWorkspace?.name ||
                      (identity === "brand" ? "Brand Workspace" : "Artist Workspace")}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Mobile / Tablet Horizontal Quick-Jump App Bar (<1024px) */}
          <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {quickApps.map((app) => {
              const isAppActive = section === app.section;
              return (
                <button
                  key={app.section}
                  type="button"
                  onClick={() => navTo(app.section)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isAppActive
                      ? "bg-[var(--accent-light)] border-[var(--accent-border)] text-[var(--accent-pill-text)]"
                      : "bg-[var(--bento-elevated)] border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)]"
                  }`}
                >
                  {app.icon}
                  <span>{app.label}</span>
                </button>
              );
            })}
          </div>

          {/* Route Content */}
          {section === "home" && (
            <WorkspaceHome
              onNav={(t) => navTo(t as ShellSection)}
              onOpenProject={goProjects}
              onNotify={onNotify}
            />
          )}

          {isBrandArtistViolation && (
            <BrandGuardNotice
              label={
                section === "artwork"
                  ? "Illustrated Artwork Studio"
                  : section === "asset-kits" || section === "content"
                  ? "Artist Asset Kits"
                  : "Releases"
              }
              onBack={() => navTo("home")}
            />
          )}

          <Suspense fallback={SectionSuspenseFallback}>
            {!isBrandArtistViolation && CREATIVE_SECTIONS.has(section) && (
              <CreativeDepartmentView
                initialSection={section}
                onNotify={onNotify}
                onNavigateSection={(sec) => navTo(sec as ShellSection)}
                onNavigateTab={onNavigateTab}
                onBrandRequest={(reqType, title, metadata) =>
                  handleBrandRequest(reqType, title, metadata)
                }
              />
            )}

            {MY_WORK_SECTIONS.has(section) && (
              <MyWorkView
                initialSubTab={myWorkSubTabForSection(section)}
                openProject={openProject}
                onOpenProject={setOpenProject}
                onNotify={onNotify}
                onNavigateSection={(sec) => navTo(sec as ShellSection)}
              />
            )}

            {(section === "documents" || section === "business") && (
              <DocumentsHub
                onNotify={onNotify}
                onNavigateSection={(sec) => navTo(sec as ShellSection)}
              />
            )}

            {section === "membership" && <MembershipView onNotify={onNotify} />}

            {(section === "brand-profile" || section === "brand") && (
              <BrandProfileView
                onNotify={onNotify}
                onNavigateSection={(s) => navTo(s as ShellSection)}
              />
            )}

            {section === "profile" &&
              (identity === "artist" ? (
                <div className="space-y-6">
                  <ArtistProfileView onNotify={onNotify} />
                  <ProfileView onNavigateSection={(s) => navTo(s as ShellSection)} />
                </div>
              ) : (
                <div className="space-y-6">
                  <BrandProfileView
                    onNotify={onNotify}
                    onNavigateSection={(s) => navTo(s as ShellSection)}
                  />
                  <ProfileView onNavigateSection={(s) => navTo(s as ShellSection)} />
                </div>
              ))}
          </Suspense>
        </main>

        {/* Right OS Context Dock (>=1280px) */}
        <aside className="hidden xl:block space-y-4 h-fit sticky top-20">
          <div className="workspace-os-glass p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-bold block">
                  Studio Desk
                </span>
                <h3 className="text-sm font-bold text-[var(--bento-text)]">Production Dock</h3>
              </div>
              <Sparkles className="w-4 h-4 text-[var(--accent-pill-text)]" />
            </div>

            {/* Compact Transparent OS Vector Schematic */}
            <div className="py-1">
              <WorkspaceVectorScene
                variant={CREATIVE_SECTIONS.has(section) ? "creative-dept" : "my-work"}
              />
            </div>

            <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
              {identity === "artist"
                ? "Commission cover artwork, rollout motion kits, lyric sheets, and EPKs linked to your catalog."
                : "Request campaign kits, presentation decks, and brand design deliverables grounded in Brand DNA."}
            </p>

            {/* Clean Unboxed Numeric Totals */}
            <div className="grid grid-cols-3 divide-x divide-[var(--bento-border)] border-y border-[var(--bento-border)] py-2.5 text-center tabular-nums">
              <div>
                <p className="text-sm font-bold text-[var(--bento-text)]">{activeProjectsCount}</p>
                <p className="text-[10px] text-[var(--bento-subtle)]">Projects</p>
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--bento-text)]">{openRequestsCount}</p>
                <p className="text-[10px] text-[var(--bento-subtle)]">Requests</p>
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--bento-text)]">{assets.length}</p>
                <p className="text-[10px] text-[var(--bento-subtle)]">Assets</p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => navTo("requests")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-theme-accent text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Submit Studio Brief</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => navTo("review")}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
              >
                Open Review Room
              </button>
            </div>
          </div>
        </aside>

        {/* Single Mobile Bottom Navigation (<1024px) */}
        <nav
          aria-label="Workspace Mobile Navigation"
          className="workspace-mobile-nav lg:hidden fixed bottom-0 left-0 right-0 z-40"
        >
          {nav.slice(0, 5).map((n) => {
            const isSelected = currentGroup === n.key;
            const shortLabel =
              n.key === "creative-department"
                ? "Creative"
                : n.key === "membership"
                ? "Member"
                : n.label;
            return (
              <button
                key={n.key}
                type="button"
                onClick={() => navTo(n.key as ShellSection)}
                aria-current={isSelected ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl cursor-pointer min-w-[54px] min-h-[44px] transition-colors ${
                  isSelected
                    ? "text-[var(--accent-pill-text)] font-bold"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {ICONS[n.key] || null}
                <span className="text-[10px] leading-none">{shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
