import React, { Suspense } from "react";
import { ActiveTab } from "../../types";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { workspaceNavFor } from "../../utils/navigation";
import { WorkspaceHome } from "./WorkspaceHome";
import type { MyWorkSubTab } from "./MyWorkView";
import { WorkspaceSectionSkeleton } from "../skeletons/ModuleSkeletons";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { AttentionBeacon } from "./AttentionBeacon";
import { evaluateReleaseCampaignPrerequisites } from "../../utils/releaseCampaignPrerequisites";
import { api } from "../../services/api";

const CreativeDepartmentView = lazyWithRetry(() =>
  import("./CreativeDepartmentView").then((m) => ({ default: m.CreativeDepartmentView }))
);
const MyWorkView = lazyWithRetry(() =>
  import("./MyWorkView").then((m) => ({ default: m.MyWorkView }))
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
  Crown,
  ChevronRight,
  Sparkles,
  Fingerprint,
  SlidersHorizontal,
  MailCheck,
  X,
} from "lucide-react";

export type ShellSection =
  | "home"
  | "creative-department"
  | "my-work"
  | "review"
  | "projects"
  | "music"
  | "releases"
  | "content-studio"
  | "promotion-deliverables"
  | "artwork"
  | "marketing"
  | "content"
  | "growth"
  | "fans"
  | "playlists"
  | "collaborations"
  | "visual-identity"
  | "creative"
  | "catalog"
  | "opportunities"
  | "asset-kits"
  | "library"
  | "requests"
  | "membership"
  | "artist-dna"
  | "profile"
  | "account-preferences"
  | "brand-kits"
  | "presentations"
  | "documents"
  | "create";

const ICONS: Record<string, React.ReactNode> = {
  home: <Home className="w-4 h-4" />,
  "creative-department": <Sparkles className="w-4 h-4" />,
  "my-work": <Briefcase className="w-4 h-4" />,
  "artist-dna": <Fingerprint className="w-4 h-4" />,
  membership: <Crown className="w-4 h-4" />,
};

const CREATIVE_SECTIONS = new Set<ShellSection>([
  "creative-department",
  "releases",
  "content-studio",
  "promotion-deliverables",
  "documents",
  "music",
  "artwork",
  "asset-kits",
  "content",
  "growth",
  "fans",
  "playlists",
  "collaborations",
  "creative",
  "catalog",
  "opportunities",
  "marketing",
  "brand-kits",
  "presentations",
  "create",
]);

const IDENTITY_SECTIONS = new Set<ShellSection>([
  "artist-dna",
  "profile",
  "visual-identity",
]);

const MY_WORK_SECTIONS = new Set<ShellSection>([
  "my-work",
  "review",
  "requests",
  "projects",
  "library",
]);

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
  const { activeWorkspace, workspaces, switchWorkspace, user, isDemo } = useAuth();
  const { projects, creativeRequests, artistDNA, releases, activeReleaseId, setWorkspaceNavIntent, setActiveReleaseId } = useWorkspace();
  const [section, setSection] = React.useState<ShellSection>(initialSection);
  const [openProject, setOpenProject] = React.useState<string | null>(null);
  const [verifBannerDismissed, setVerifBannerDismissed] = React.useState(false);
  const [resendingVerif, setResendingVerif] = React.useState(false);
  const hasPendingIdentityApproval =
    artistDNA?.creativeIdentityStatus === "pending_artist_approval";
  const hasMissingDnaEssentials = Boolean(
    artistDNA && (!artistDNA.bio?.trim() || !artistDNA.genre?.trim())
  );
  const dnaAttention = hasPendingIdentityApproval || hasMissingDnaEssentials;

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

  const nav = workspaceNavFor();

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
    if (IDENTITY_SECTIONS.has(s)) return "artist-dna";
    if (s === "membership") return "membership";
    return s;
  };

  const currentGroup = primaryGroupForSection(section);

  const myWorkSubTabForSection = (s: ShellSection): MyWorkSubTab => {
    if (s === "library") return "library";
    if (s === "review") return "review";
    if (s === "projects") return "projects";
    if (s === "requests") return "requests";
    return "work-desk";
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
        label: "Artist Workspace",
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
      const subLabel =
        section === "documents"
          ? "Documents"
          : section === "promotion-deliverables"
          ? "Promotion & Deliverables"
          : section === "content-studio" ||
            section === "asset-kits" ||
            section === "brand-kits" ||
            section === "presentations" ||
            section === "marketing" ||
            section === "creative"
          ? "Artist Presence Studio"
          : section === "opportunities" ||
            section === "playlists" ||
            section === "collaborations"
          ? "Opportunities"
          : "Releases";
      const activeRel =
        subLabel === "Releases" && activeReleaseId
          ? releases.find((r) => r.id === activeReleaseId)
          : null;
      crumbs.push({
        id: "crumb-creative-dept",
        label: "Creative",
        onClick: () => navTo("creative-department"),
        active: false,
      });
      crumbs.push({
        id: "crumb-creative-sub",
        label: subLabel,
        active: !activeRel,
      });
      if (activeRel) {
        crumbs.push({
          id: "crumb-release-leaf",
          label: activeRel.title,
          active: true,
        });
      }
      return crumbs;
    }

    if (MY_WORK_SECTIONS.has(section)) {
      const mySubLabel =
        section === "library"
          ? "Library"
          : section === "review"
          ? "Review & Approvals"
          : section === "projects"
          ? "Projects"
          : section === "requests"
          ? "Requests"
          : "Work Desk";
      crumbs.push({
        id: "crumb-my-work",
        label: "My Work",
        onClick: () => {
          setOpenProject(null);
          navTo("my-work");
        },
        active: false,
      });
      crumbs.push({
        id: "crumb-my-work-sub",
        label: mySubLabel,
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

    if (section === "membership") {
      crumbs.push({
        id: "crumb-membership",
        label: "Member",
        active: true,
      });
      return crumbs;
    }

    if (section === "profile" || section === "visual-identity" || section === "artist-dna") {
      crumbs.push({
        id: "crumb-profile",
        label: "Artist Profile & Identity",
        onClick: section === "visual-identity" ? () => navTo("artist-dna") : undefined,
        active: section === "profile" || section === "artist-dna",
      });
      if (section === "visual-identity") {
        crumbs.push({
          id: "crumb-profile-identity",
          label: hasPendingIdentityApproval ? "Approval" : "Creative Identity",
          active: true,
        });
      }
      return crumbs;
    }

    if (section === "account-preferences") {
      crumbs.push({
        id: "crumb-account-preferences",
        label: "Account Settings",
        active: true,
      });
      return crumbs;
    }

    return crumbs;
  };

  const openRequestsCount = creativeRequests.filter(
    (r: any) => !["DELIVERED", "COMPLETED", "CANCELLED"].includes(String(r.lifecycleStatus || r.status || "").toUpperCase())
  ).length;

  const creativeAttentionCount = React.useMemo(
    () =>
      (releases || []).filter((r) => {
        if (r.archived || r.status === "cancelled") return false;
        if (r.coverStatus === "awaiting_review") return true;
        if (!evaluateReleaseCampaignPrerequisites(r).coreReady) return true;
        if (r.campaignPackage?.delivered && Array.isArray(r.campaignPackage?.deliverables)) {
          return r.campaignPackage.deliverables.some(
            (d) => d.artistStatus !== "posted" && d.sequenceState !== "locked"
          );
        }
        return false;
      }).length,
    [releases]
  );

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
            ? "Operator accounts manage artist workspaces from Admin HQ. To preview the artist workspace view, switch to an Artist account or try the Artist Demo."
            : "Your session is active, but no Artist workspace is selected yet."}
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
                  KeedoHub
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                  {activeWorkspace.name}
                </p>
                <p className="text-[10px] font-mono text-[var(--bento-subtle)] truncate">
                  Your Music Home
                </p>
              </div>
            </div>

            {/* System Core — 5 Canonical Destinations */}
            <div className="space-y-1">
              <p className="px-2.5 pb-1 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
                Workspace
              </p>
              <nav aria-label="Workspace Navigation" className="space-y-1">
                {nav.map((n) => {
                  const isSelected = currentGroup === n.key;
                  return (
                    <button
                      key={n.key}
                      type="button"
                      onClick={() => navTo(n.key as ShellSection)}
                      className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-theme-accent text-white"
                          : "text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {ICONS[n.key] || null}
                      <span className="truncate flex-1 text-left">{n.label}</span>
                      {n.key === "creative-department" && creativeAttentionCount > 0 && (
                        <AttentionBeacon
                          tone={isSelected ? "emerald" : "amber"}
                          size="xs"
                          title="Releases or campaign items need your attention"
                        />
                      )}
                      {n.key === "artist-dna" && dnaAttention && (
                        <AttentionBeacon
                          tone={hasPendingIdentityApproval ? "red" : "amber"}
                          size="xs"
                          title="Artist DNA profile or approval pending"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          {/* Account & Workspace Preferences Footer Trigger */}
          <div className="pt-3 border-t border-[var(--bento-border)]">
            <button
              type="button"
              onClick={() => navTo("account-preferences")}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                section === "account-preferences"
                  ? "bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)]"
                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] hover:border-[var(--accent-border)] hover:bg-[var(--bento-card-hover)]"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0 text-[var(--accent-pill-text)]" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate">
                  Account &amp; Settings
                </p>
                <p className="text-[10px] text-[var(--bento-subtle)] truncate">
                  {user?.fullName || activeWorkspace?.name || "Preferences"}
                </p>
              </div>
            </button>
          </div>
        </aside>

        {/* Main Workspace Stage */}
        <main className="workspace-main min-w-0 space-y-4 pb-20 lg:pb-0">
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
                  <span className="hidden sm:inline">Home</span>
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

            {/* Active Workspace Switcher */}
            <div className="flex items-center gap-2 shrink-0">
              {workspaces.length > 1 ? (
                <select
                  value={activeWorkspace?.id || ""}
                  onChange={(e) => switchWorkspace(e.target.value)}
                  className="bg-[var(--bento-elevated)] border border-[var(--bento-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--bento-text)] font-bold cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (Artist)
                    </option>
                  ))}
                </select>
              ) : (
                <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)]">
                  <Sparkles className="w-3 h-3 text-[var(--accent-pill-text)]" />
                  <span className="truncate max-w-[150px]">
                    {activeWorkspace?.name ||
                      "Artist Workspace"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {user && !user.emailVerified && !isDemo && !verifBannerDismissed && section !== "account-preferences" && (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <MailCheck className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                <span className="text-[var(--bento-muted)]">
                  Verify <strong className="text-[var(--bento-text)]">{user.email}</strong> to secure studio notifications and password recovery.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={resendingVerif}
                  onClick={async () => {
                    setResendingVerif(true);
                    try {
                      const res = await api.auth.requestVerification();
                      onNotify(res.message || "Verification email sent.", "success");
                    } catch (err: any) {
                      onNotify(err?.message || "Could not send verification email.", "error");
                    } finally {
                      setResendingVerif(false);
                    }
                  }}
                  className="font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {resendingVerif ? "Sending..." : "Resend link"}
                </button>
                <button
                  type="button"
                  onClick={() => navTo("account-preferences")}
                  className="rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
                >
                  Enter code
                </button>
                <button
                  type="button"
                  onClick={() => setVerifBannerDismissed(true)}
                  aria-label="Dismiss verification notice"
                  className="p-1 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Route Content (5 Canonical Destinations: Home, Creative, My Work, Artist DNA, Member) */}
          {section === "home" && (
            <WorkspaceHome
              onNav={(t) => navTo(t as ShellSection)}
              onOpenProject={goProjects}
              onNotify={onNotify}
            />
          )}

          <Suspense fallback={SectionSuspenseFallback}>
            {CREATIVE_SECTIONS.has(section) && (
              <CreativeDepartmentView
                initialSection={section}
                onNotify={onNotify}
                onNavigateSection={(sec) => navTo(sec as ShellSection)}
                onNavigateTab={onNavigateTab}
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

            {section === "membership" && <MembershipView onNotify={onNotify} />}

            {(section === "profile" || section === "visual-identity" || section === "artist-dna") && (
              <ArtistProfileView
                onNotify={onNotify}
                viewMode="both"
                defaultSection={
                  section === "visual-identity"
                    ? hasPendingIdentityApproval
                      ? "approval"
                      : "identity"
                    : "profile"
                }
                onNavigateSection={(s) => navTo(s as ShellSection)}
              />
            )}

            {section === "account-preferences" && (
              <ProfileView onNavigateSection={(s) => navTo(s as ShellSection)} />
            )}
          </Suspense>
        </main>

        {/* Single Mobile Bottom Navigation (<1024px) */}
        <nav
          aria-label="Workspace Mobile Navigation"
          className="workspace-mobile-nav lg:hidden fixed bottom-0 left-0 right-0 z-40"
        >
          {nav.slice(0, 5).map((n) => {
            const isSelected = currentGroup === n.key;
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
                <span className="relative inline-flex">
                  {ICONS[n.key] || null}
                  {n.key === "creative-department" && creativeAttentionCount > 0 && (
                    <span className="absolute -top-0.5 -right-1">
                      <AttentionBeacon tone="amber" size="xs" />
                    </span>
                  )}
                  {n.key === "artist-dna" && dnaAttention && (
                    <span className="absolute -top-0.5 -right-1">
                      <AttentionBeacon tone={hasPendingIdentityApproval ? "red" : "amber"} size="xs" />
                    </span>
                  )}
                </span>
                <span className="text-[10px] leading-none">{n.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
