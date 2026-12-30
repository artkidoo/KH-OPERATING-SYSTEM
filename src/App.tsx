import React, { useState, useRef, Suspense } from "react";
import { ActiveTab } from "./types";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import { CreativeBrainProvider } from "./context/CreativeBrainContext";
import { Header } from "./components/Header";
import { HomepageRouter } from "./components/homepage/HomepageRouter";
import { Footer } from "./components/Footer";
import { SeoHead } from "./components/seo/SeoHead";
import {
  AppRouteSkeleton,
  AuthHydrationSkeleton,
} from "./components/skeletons/ModuleSkeletons";
import {
  lazyWithRetry,
  isDynamicImportError,
} from "./utils/lazyWithRetry";

class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode; onGoHome?: () => void },
  { hasError: boolean; errorMessage: string; retryKey: number }
> {
  constructor(props: { children: React.ReactNode; onGoHome?: () => void }) {
    super(props);
    this.state = { hasError: false, errorMessage: "", retryKey: 0 };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Failed to load view module.",
    };
  }

  componentDidCatch(error: Error) {
    console.warn(
      "[KeedoHub] Workspace view boundary caught error:",
      error?.name || "Error",
      error?.message || error
    );
  }

  render() {
    if (this.state.hasError) {
      const isChunkErr = isDynamicImportError(this.state.errorMessage);
      return (
        <div className="bento-card mx-auto my-10 max-w-lg rounded-3xl p-8 text-center space-y-4">
          <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-[var(--accent-pill-text)]">
            View Recovery
          </p>
          <h2 className="text-lg font-bold text-[var(--bento-text)]">
            {isChunkErr
              ? "Unable to load this workspace module right now"
              : "Something interrupted this view"}
          </h2>
          <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
            {isChunkErr ? (
              <>
                A temporary connection interruption or updated bundle prevented loading{" "}
                <span className="font-semibold text-[var(--bento-text)]">this section</span>. Retry
                below or reload the page to sync the latest build.
              </>
            ) : (
              <>
                An unexpected error occurred while displaying{" "}
                <span className="font-semibold text-[var(--bento-text)]">this section</span>. Retry
                below, reload the app, or return Home. Your saved releases and files are safe.
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                if (isChunkErr) {
                  window.location.reload();
                  return;
                }
                this.setState((prev) => ({
                  hasError: false,
                  errorMessage: "",
                  retryKey: prev.retryKey + 1,
                }));
              }}
              className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer"
            >
              Retry View
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
            >
              Reload App
            </button>
            {this.props.onGoHome && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: "", retryKey: 0 });
                  this.props.onGoHome?.();
                }}
                className="px-4 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Home
              </button>
            )}
          </div>
        </div>
      );
    }
    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

const ResourcesPage = lazyWithRetry(() =>
  import("./components/pages/ResourcesPage").then((m) => ({ default: m.ResourcesPage }))
);

const RemovedTools = lazyWithRetry(() =>
  import("./components/RemovedTools").then((m) => ({ default: m.RemovedTools }))
);
const OnboardingModal = lazyWithRetry(() =>
  import("./components/onboarding/OnboardingModal").then((m) => ({ default: m.OnboardingModal }))
);
import { Toast, ToastMessage } from "./components/Toast";
const AboutPage = lazyWithRetry(() =>
  import("./components/pages/AboutPage").then((m) => ({ default: m.AboutPage }))
);
const VisionPage = lazyWithRetry(() =>
  import("./components/pages/VisionPage").then((m) => ({ default: m.VisionPage }))
);
const StoryPage = lazyWithRetry(() =>
  import("./components/pages/StoryPage").then((m) => ({ default: m.StoryPage }))
);
const ContactPage = lazyWithRetry(() =>
  import("./components/pages/ContactPage").then((m) => ({ default: m.ContactPage }))
);
const FAQPage = lazyWithRetry(() =>
  import("./components/pages/FAQPage").then((m) => ({ default: m.FAQPage }))
);
const HelpCenterPage = lazyWithRetry(() =>
  import("./components/pages/HelpCenterPage").then((m) => ({ default: m.HelpCenterPage }))
);
const DocumentationPage = lazyWithRetry(() =>
  import("./components/pages/DocumentationPage").then((m) => ({ default: m.DocumentationPage }))
);
const PrivacyPolicyPage = lazyWithRetry(() =>
  import("./components/pages/PrivacyPolicyPage").then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsOfServicePage = lazyWithRetry(() =>
  import("./components/pages/TermsOfServicePage").then((m) => ({ default: m.TermsOfServicePage }))
);
const SecurityPage = lazyWithRetry(() =>
  import("./components/pages/SecurityPage").then((m) => ({ default: m.SecurityPage }))
);
const ForumPage = lazyWithRetry(() =>
  import("./components/pages/ForumPage").then((m) => ({ default: m.ForumPage }))
);
const TrendingPage = lazyWithRetry(() =>
  import("./components/pages/TrendingPage").then((m) => ({ default: m.TrendingPage }))
);
const JournalPage = lazyWithRetry(() =>
  import("./components/pages/JournalPage").then((m) => ({ default: m.JournalPage }))
);
const PortfolioPage = lazyWithRetry(() =>
  import("./components/pages/PortfolioPage").then((m) => ({ default: m.PortfolioPage }))
);
const ForArtistsPage = lazyWithRetry(() =>
  import("./components/pages/ForArtistsPage").then((m) => ({ default: m.ForArtistsPage }))
);
const HowItWorksPage = lazyWithRetry(() =>
  import("./components/pages/HowItWorksPage").then((m) => ({ default: m.HowItWorksPage }))
);
const PublicArtistPage = lazyWithRetry(() =>
  import("./components/pages/PublicArtistPage").then((m) => ({ default: m.PublicArtistPage }))
);
const PublicReleasePage = lazyWithRetry(() =>
  import("./components/pages/PublicReleasePage").then((m) => ({ default: m.PublicReleasePage }))
);
const CommandPalette = lazyWithRetry(() =>
  import("./components/CommandPalette").then((m) => ({ default: m.CommandPalette }))
);
const BriefModal = lazyWithRetry(() =>
  import("./components/BriefModal").then((m) => ({ default: m.BriefModal }))
);
const AuthModal = lazyWithRetry(() =>
  import("./components/AuthModal").then((m) => ({ default: m.AuthModal }))
);
const AuthGate = lazyWithRetry(() =>
  import("./components/auth/AuthGate").then((m) => ({ default: m.AuthGate }))
);
import type { ShellSection } from "./components/workspace/WorkspaceShell";
import {
  getTabFromPath,
  getPathFromTab,
  getSectionFromPath,
  isPublicTab,
} from "./utils/navigation";
import { hasAdminAccess } from "./utils/adminAccess";
import { api, getStoredToken } from "./services/api";
import { hasPendingStudioBriefDraft } from "./utils/studioBriefDraft";

// Code-split heavy workspace/admin views with retry resilience so the initial bundle stays small.
const AdminDashboard = lazyWithRetry(() =>
  import("./components/admin/AdminDashboard").then((m) => ({ default: m.AdminDashboard }))
);
const WorkspaceShell = lazyWithRetry(() =>
  import("./components/workspace/WorkspaceShell").then((m) => ({ default: m.WorkspaceShell }))
);
const IntegrationsHub = lazyWithRetry(() =>
  import("./components/integrations/IntegrationsHub").then((m) => ({ default: m.IntegrationsHub }))
);
const ProductionCenter = lazyWithRetry(() =>
  import("./components/ProductionCenter").then((m) => ({ default: m.ProductionCenter }))
);

// Kick off route-chunk preloading immediately on module load so chunks download in parallel with auth/API calls.
// Swallow transient preload rejections safely — lazyWithRetry + RouteErrorBoundary handle active navigation.
const safePreloadModule = (loader: () => Promise<unknown>) => {
  try {
    void loader().catch(() => {});
  } catch {
    // ignore synchronous module loader failures during speculative preload
  }
};

if (typeof window !== "undefined") {
  const path = window.location.pathname.toLowerCase();
  const hasToken = Boolean(getStoredToken());
  if (path.startsWith("/admin") && hasToken) {
    safePreloadModule(() => import("./components/admin/AdminDashboard"));
  } else if (
    hasToken ||
    path.startsWith("/workspace") ||
    path.startsWith("/releases") ||
    path.startsWith("/creative")
  ) {
    safePreloadModule(() => import("./components/workspace/WorkspaceShell"));
    safePreloadModule(() => import("./components/workspace/ArtistHome"));
  }
}

const LazyFallback = <AppRouteSkeleton />;

function MainAppContent() {
  const [activeTab, setActiveTabState] = useState<ActiveTab>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("view") === "membership" || params.get("billingCallback") === "1") {
        return "command-center";
      }
      return getTabFromPath(window.location.pathname);
    }
    return "overview";
  });
  const [workspaceSection, setWorkspaceSection] = useState<ShellSection>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("view") === "membership" || params.get("billingCallback") === "1") {
        return "membership";
      }
      return getSectionFromPath(window.location.pathname) as ShellSection;
    }
    return "home";
  });
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isBriefOpen, setIsBriefOpen] = useState(false);
  const [briefProjectType, setBriefProjectType] = useState<"artist">("artist");
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "signup" | "forgot">("login");
  const [authResetToken, setAuthResetToken] = useState<string | null>(null);
  const [authIdentity, setAuthIdentity] = useState<"artist">("artist");
  const [authSuccessDestination, setAuthSuccessDestination] = useState<"membership" | null>(null);
  const [authFromBrief, setAuthFromBrief] = useState(false);
  const authEntryActive = useRef(false);
  const authEntryRedirect = useRef<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const { activeWorkspace, user, isLoading: isAuthLoading, isOnboardingOpen, openOnboarding } = useAuth();


  // URL synchronization helper — guarantees ONE WORKSPACE ONLY
  // Second param accepts either a workspace ShellSection or a generic
  // entity id (e.g. WorkflowHub deep-links). Only valid shell sections
  // update workspace state / URL; entity ids are ignored for routing.
  const ALL_SHELL_SECTIONS: ShellSection[] = [
    "home",
    "creative-department",
    "my-work",
    "review",
    "projects",
    "music",
    "releases",
    "content-studio",
    "promotion-deliverables",
    "opportunities",
    "marketing",
    "content",
    "creative",
    "asset-kits",
    "library",
    "requests",
    "membership",
    "artist-dna",
    "profile",
    "account-preferences",
    "brand-kits",
    "presentations",
    "documents",
    "create",
  ];
  const isShellSection = (v: string | undefined): v is ShellSection =>
    !!v && (ALL_SHELL_SECTIONS as string[]).includes(v);

  const setActiveTab = (tab: ActiveTab | string, sectionOrEntityId?: ShellSection | string) => {
    let resolvedTab = tab;
    let targetSection: ShellSection | undefined = isShellSection(sectionOrEntityId)
      ? sectionOrEntityId
      : undefined;

    if (tab === "workspace-hub" || (tab as string) === "workspace" || (tab as string) === "creative-radar") {
      resolvedTab = "command-center";
      targetSection = targetSection || "home";
    } else if (tab === "artist-os" || tab === "artist-brain") {
      resolvedTab = "command-center";
      targetSection = targetSection || "releases";
    } else if (tab === "project-console" || (tab as string) === "workflow") {
      resolvedTab = "command-center";
      targetSection = targetSection || "projects";
    } else if (tab === "resource-vault") {
      resolvedTab = "command-center";
      targetSection = targetSection || "library";
    } else if ((tab as string) === "studio" && !hasAdminAccess(user?.systemRole)) {
      resolvedTab = "command-center";
      targetSection = targetSection || "requests";
    } else if (tab === "cover-studio" && !hasAdminAccess(user?.systemRole)) {
      resolvedTab = "command-center";
      targetSection = "releases";
    } else if (isShellSection(tab)) {
      resolvedTab = "command-center";
      targetSection = targetSection || tab;
    }

    if (targetSection) {
      setWorkspaceSection(targetSection);
    }
    setActiveTabState(resolvedTab as ActiveTab);
    if (typeof window !== "undefined") {
      const targetPath = getPathFromTab(resolvedTab, targetSection);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ tab: resolvedTab, section: targetSection }, "", targetPath);
      }
    }
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const navigatePath = (targetPath: string) => {
    const resolvedTab = getTabFromPath(targetPath);
    if (typeof window !== "undefined" && window.location.pathname !== targetPath) {
      window.history.pushState({ tab: resolvedTab }, "", targetPath);
    }
    setActiveTabState(resolvedTab);
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  React.useEffect(() => {
    const pathname = window.location.pathname.replace(/\/$/, "").toLowerCase();
    if (pathname !== "/login" && pathname !== "/signup") return;

    authEntryActive.current = true;
    const redirect = new URLSearchParams(window.location.search).get("redirect");
    authEntryRedirect.current =
      redirect?.startsWith("/") && !redirect.startsWith("//") && !redirect.includes("\\")
        ? redirect
        : null;
    setAuthModalMode(pathname === "/signup" ? "signup" : "login");
    setIsAuthModalOpen(true);
  }, []);

  // Handle emailed verification & password-reset links and strip tokens immediately from URL
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get("verifyEmail");
    const resetTokenParam = params.get("resetPassword");
    if (!verifyToken && !resetTokenParam) return;

    params.delete("verifyEmail");
    params.delete("resetPassword");
    const nextSearch = params.toString();
    const cleanedUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState(window.history.state, "", cleanedUrl);

    if (verifyToken && verifyToken.trim()) {
      api.auth
        .confirmVerification(verifyToken.trim())
        .then((res) => {
          addNotification(res.message || "Email address verified successfully.", "success");
        })
        .catch((err: any) => {
          addNotification(err?.message || "Invalid or expired email verification link.", "error");
        });
    } else if (resetTokenParam && resetTokenParam.trim()) {
      setAuthResetToken(resetTokenParam.trim());
      setAuthModalMode("forgot");
      setIsAuthModalOpen(true);
    }
  }, []);

  // Sync with browser back/forward buttons
  React.useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const tab = (e.state && e.state.tab) || getTabFromPath(window.location.pathname);
      const rawSection =
        (e.state && e.state.section) || (getSectionFromPath(window.location.pathname) as ShellSection);
      if (rawSection) {
        setWorkspaceSection(rawSection);
      }
      setActiveTabState(tab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const addNotification = (text: string, type: "success" | "info" | "error" = "info") => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const isPublicRoute = isPublicTab(activeTab);
  const isAdminRoute = activeTab === "admin";
  const isAuthorizedAdmin = hasAdminAccess(user?.systemRole);
  const isFullBleedAdmin = isAdminRoute && !isAuthLoading && isAuthorizedAdmin;

  React.useEffect(() => {
    if (isAuthLoading || !isAdminRoute) return;

    if (!user) {
      if (window.location.pathname !== "/login") {
        window.history.replaceState({ tab: "admin", redirect: "/admin" }, "", "/login?redirect=%2Fadmin");
      }
      setAuthModalMode("login");
      setIsAuthModalOpen(true);
      return;
    }

    if (window.location.pathname === "/login") {
      window.history.replaceState({ tab: "admin" }, "", "/admin");
    }
  }, [isAdminRoute, isAuthLoading, user]);

  return (
    <div className="min-h-screen bg-[var(--bento-bg)] text-[var(--bento-text)] flex flex-col font-['Plus_Jakarta_Sans'] selection:bg-[var(--accent-color)] selection:text-[var(--accent-text)] transition-colors duration-200">
      <SeoHead activeTab={activeTab} />
      {/* Global Command Palette */}
      {isCommandOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={isCommandOpen}
            onClose={() => setIsCommandOpen(false)}
            setActiveTab={setActiveTab}
            openBriefModal={() => setIsBriefOpen(true)}
          />
        </Suspense>
      )}

      {/* Global Quick Brief Modal */}
      {isBriefOpen && (
        <Suspense fallback={null}>
          <BriefModal
            isOpen={isBriefOpen}
            onClose={() => setIsBriefOpen(false)}
            onNotify={addNotification}
            initialProjectType={briefProjectType}
            onRequireAuth={(requestedMode) => {
              setIsBriefOpen(false);
              setAuthFromBrief(true);
              setAuthIdentity("artist");
              setAuthModalMode(requestedMode);
              setIsAuthModalOpen(true);
            }}
            onNavigateToWorkDesk={() => {
              setIsBriefOpen(false);
              setActiveTab("command-center", "my-work");
            }}
            onOpenOnboarding={() => {
              setIsBriefOpen(false);
              openOnboarding({
                defaultIdentity: "artist",
                existingWorkspaceId: activeWorkspace?.id,
              });
            }}
          />
        </Suspense>
      )}

      {/* Progressive Onboarding & Activation Layer */}
      {isOnboardingOpen && (
        <Suspense fallback={null}>
          <OnboardingModal />
        </Suspense>
      )}

      {/* Global Auth Modal */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => {
              setIsAuthModalOpen(false);
              setAuthResetToken(null);
              setAuthSuccessDestination(null);
              setAuthFromBrief(false);
              if (authEntryActive.current) {
                authEntryActive.current = false;
                authEntryRedirect.current = null;
                setActiveTab("overview");
              }
            }}
            initialMode={authModalMode}
            initialResetToken={authResetToken}
            initialIdentity={authIdentity}
            adminContext={isAdminRoute}
            skipOnboardingOnSignup={authFromBrief}
            contextNotice={
              authFromBrief
                ? "Your studio brief draft stays saved while you sign in or create an artist account."
                : null
            }
            onSuccess={(authedUser) => {
              const isAdminUser = hasAdminAccess(authedUser?.systemRole);
              if (authFromBrief) {
                setAuthFromBrief(false);
                if (isAdminUser) {
                  setActiveTab("admin");
                  return;
                }
                if (hasPendingStudioBriefDraft()) {
                  setIsBriefOpen(true);
                  return;
                }
              }
              if (authEntryActive.current) {
                const explicitRedirect = authEntryRedirect.current;
                const target = explicitRedirect || (isAdminUser ? "/admin" : "/workspace");
                authEntryActive.current = false;
                authEntryRedirect.current = null;
                const targetUrl = new URL(target, window.location.origin);
                if (targetUrl.origin !== window.location.origin) {
                  setActiveTab(isAdminUser ? "admin" : "command-center");
                  return;
                }
                const redirectedTab = getTabFromPath(targetUrl.pathname);
                setActiveTab(redirectedTab, getSectionFromPath(targetUrl.pathname) as ShellSection);
                return;
              }
              if (authSuccessDestination) {
                setAuthSuccessDestination(null);
                setActiveTab(authSuccessDestination);
                return;
              }
              if (isAdminUser && (isPublicRoute || isAdminRoute)) {
                setActiveTab("admin");
                return;
              }
              if (!isAdminUser && (isPublicRoute || isAdminRoute)) {
                setActiveTab("command-center");
              }
            }}
          />
        </Suspense>
      )}

      {/* Toast Notifications */}
      <Toast toasts={toasts} onDismiss={removeToast} />

      {/* Full-bleed Admin HQ skips public chrome cleanly */}
      {isFullBleedAdmin ? (
        <RouteErrorBoundary onGoHome={() => setActiveTab("overview")}>
          <Suspense fallback={LazyFallback}>
            <AdminDashboard
              onBackToApp={() => setActiveTab("command-center")}
              onOpenPublicHome={() => setActiveTab("overview")}
            />
          </Suspense>
        </RouteErrorBoundary>
      ) : (
        <>
          {/* Sticky OS Header */}
          <Header
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            openCommandPalette={() => setIsCommandOpen(true)}
            onResumePendingBrief={() => setIsBriefOpen(true)}
          />

          {/* Main Content Viewport */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {/* Private Route Protection: wait for persisted session hydration before deciding access. */}
            {isAuthLoading && !isPublicRoute ? (
              <AuthHydrationSkeleton />
            ) : !user && !isPublicRoute ? (
              <Suspense fallback={<AuthHydrationSkeleton />}>
                <AuthGate
                  areaName={isAdminRoute ? "Admin / Operations Control Center" : activeTab}
                  adminContext={isAdminRoute}
                  onOpenAuth={(mode) => {
                    setAuthModalMode(mode || "login");
                    setIsAuthModalOpen(true);
                  }}
                  onNavigatePublic={setActiveTab}
                />
              </Suspense>
            ) : (
              <RouteErrorBoundary onGoHome={() => setActiveTab("overview")}>
                <Suspense fallback={LazyFallback}>
                  <>
                {activeTab === "overview" && (
                  <HomepageRouter
                    setActiveTab={setActiveTab}
                    openBriefModal={(identity) => {
                      setBriefProjectType("artist");
                      setIsBriefOpen(true);
                    }}
                    openSignup={(identity, destination) => {
                      setAuthIdentity("artist");
                      setAuthModalMode("signup");
                      setAuthSuccessDestination(destination || null);
                      setIsAuthModalOpen(true);
                    }}
                  />
                )}

                {activeTab === "journal" && (
                  <JournalPage
                    onNavigateTab={(tab: string) => setActiveTab(tab as ActiveTab)}
                    onOpenAuth={(mode, defaultIdentity) => {
                      setAuthIdentity("artist");
                      setAuthModalMode(mode || "signup");
                      setIsAuthModalOpen(true);
                    }}
                  />
                )}

                {activeTab === "portfolio" && (
                  <PortfolioPage
                    onNavigateTab={setActiveTab}
                    openBriefModal={(identity) => {
                      setBriefProjectType("artist");
                      setIsBriefOpen(true);
                    }}
                  />
                )}

                {activeTab === "for-artists" && (
                  <ForArtistsPage
                    onNavigateTab={setActiveTab}
                    openBriefModal={(identity) => {
                      setBriefProjectType("artist");
                      setIsBriefOpen(true);
                    }}
                    openSignup={(identity, destination) => {
                      setAuthIdentity("artist");
                      setAuthModalMode("signup");
                      setAuthSuccessDestination(destination || null);
                      setIsAuthModalOpen(true);
                    }}
                  />
                )}

                {activeTab === "removed" && <RemovedTools />}

                {(activeTab === "command-center" ||
              activeTab === "workspace-hub" ||
              activeTab === "artist-os" ||
              activeTab === "project-console" ||
              activeTab === "resource-vault" ||
              activeTab === "requests" ||
              activeTab === "membership" ||
              activeTab === "profile") && (
              <WorkspaceShell
                onNotify={addNotification}
                onNavigateTab={setActiveTab}
                initialSection={workspaceSection}
                onSectionChange={(sec) => setActiveTab("command-center", sec)}
              />
            )}

            {/* Studio is the internal production engine. Customer-facing DIY tools
                (Cover Studio, Lyrics Studio, Mastering Inspector, Splits Calculator,
                Presave Hub, EPK Builder, Business Documents Studio, Content Engine)
                have been removed from public navigation and now surface under the
                "Removed tools" page. Useful engines are preserved internally and
                operated through the Admin production pipeline or the Request Centre. */}
            {activeTab === "studio" && (
              hasAdminAccess(user?.systemRole) ? (
                <ProductionCenter
                  onNotify={addNotification}
                />
              ) : (
                <WorkspaceShell
                  initialSection="requests"
                  onNotify={addNotification}
                  onNavigateTab={setActiveTab}
                />
              )
            )}

            {activeTab === "admin" && (
              <AdminDashboard
                onBackToApp={() => setActiveTab("command-center")}
                onOpenPublicHome={() => setActiveTab("overview")}
              />
            )}

            {activeTab === "integrations" && (
              <IntegrationsHub onNotify={addNotification} onNavigateTab={setActiveTab} />
            )}

            {activeTab === "how-it-works" && (
              <HowItWorksPage onNavigateTab={setActiveTab} openBriefModal={(id) => setIsBriefOpen(true)} />
            )}

            {activeTab === "about" && (
              <AboutPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "vision" && (
              <VisionPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "story" && (
              <StoryPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "contact" && (
              <ContactPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "faq" && (
              <FAQPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "help" && (
              <HelpCenterPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "docs" && (
              <DocumentationPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "resources" && (
              <ResourcesPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "privacy" && (
              <PrivacyPolicyPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "terms" && (
              <TermsOfServicePage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "security" && (
              <SecurityPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "forum" && (
              <ForumPage onNavigateTab={setActiveTab} openBriefModal={() => setIsBriefOpen(true)} />
            )}

            {activeTab === "trending" && (
              <TrendingPage
                onNavigateTab={setActiveTab}
                onNavigatePath={navigatePath}
                openBriefModal={() => setIsBriefOpen(true)}
              />
            )}

            {activeTab === "public-artist" && (
              <PublicArtistPage onNavigatePath={navigatePath} onNavigateTab={setActiveTab} />
            )}

            {activeTab === "public-release" && (
              <PublicReleasePage onNavigatePath={navigatePath} onNavigateTab={setActiveTab} />
            )}


                </>
                </Suspense>
              </RouteErrorBoundary>
            )}
          </main>

          {/* Footer */}
          <Footer
            setActiveTab={setActiveTab}
            openBriefModal={() => {
              setBriefProjectType("artist");
              setIsBriefOpen(true);
            }}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <WorkspaceProvider>
          <CreativeBrainProvider>
            <MainAppContent />
          </CreativeBrainProvider>
        </WorkspaceProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
