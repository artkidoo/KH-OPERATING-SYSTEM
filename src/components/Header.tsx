import React, { useState, useEffect, useRef } from "react";
import { ActiveTab } from "../types";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { KeedohubLogo } from "./KeedohubLogo";
import { api, getStoredToken } from "../services/api";
import { subscribeToNotificationStream } from "../services/notificationStream";
import { lazyWithRetry } from "../utils/lazyWithRetry";

import { NotificationCenterModal } from "./NotificationCenterModal";

const ThemeSelectorModal = lazyWithRetry(() =>
  import("./ThemeSelectorModal").then((m) => ({ default: m.ThemeSelectorModal }))
);
const AuthModal = lazyWithRetry(() =>
  import("./AuthModal").then((m) => ({ default: m.AuthModal }))
);
import {
  BookOpen,
  Search,
  Palette,
  Sun,
  Moon,
  ChevronDown,
  User as UserIcon,
  LogOut,
  Bell,
  HardDrive,
  ShieldAlert,
  SlidersHorizontal,
  Radio,
} from "lucide-react";
import { isPublicTab, isWorkspaceTab } from "../utils/navigation";
import { hasAdminAccess } from "../utils/adminAccess";
import { hasPendingStudioBriefDraft } from "../utils/studioBriefDraft";

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab, section?: any) => void;
  openCommandPalette: () => void;
  onResumePendingBrief?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  openCommandPalette,
  onResumePendingBrief,
}) => {
  const { themeMode, toggleThemeMode, currentThemeConfig } = useTheme();
  const { user, activeWorkspace, logout, isDemo } = useAuth();

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "signup">("login");
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const isPublicPage = isPublicTab(activeTab);

  const openAuthModal = (mode: "login" | "signup" = "login") => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  const navigateToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    const scrollToSection = () =>
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (document.getElementById(sectionId)) {
      scrollToSection();
      return;
    }
    setActiveTab("overview");
    window.requestAnimationFrame(() => window.requestAnimationFrame(scrollToSection));
  };

  // Fetch unread notifications strictly when authenticated with an active workspace
  useEffect(() => {
    if (!user || !activeWorkspace?.id) {
      setUnreadNotifCount(0);
      return;
    }
    let cancelled = false;
    let activeController: AbortController | null = null;
    let changeDebounceTimer: ReturnType<typeof setTimeout> | null = null;

    let latestReqId = 0;

    const fetchUnread = async () => {
      if (cancelled || !getStoredToken()) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

      const reqId = ++latestReqId;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      try {
        const res = await api.workflow.getNotifications(
          activeWorkspace.id,
          { unreadOnly: true, resolved: false },
          { signal: controller.signal }
        );
        if (!cancelled && !controller.signal.aborted && reqId === latestReqId && res.notifications) {
          const nextCount =
            typeof res.unreadCount === "number"
              ? res.unreadCount
              : res.notifications.filter((n) => !n.read && !n.resolved).length;
          setUnreadNotifCount(nextCount);
        }
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        const isAbort =
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError");
        const isTransientNetwork = err instanceof TypeError;
        if (!isAbort && !isTransientNetwork) {
          console.warn("[Header] Notification poll failed:", err);
        }
      }
    };

    let streamConnected = false;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    const resetFallbackTimer = () => {
      if (fallbackTimer) clearInterval(fallbackTimer);
      const intervalMs = streamConnected ? 10000 : 3000;
      fallbackTimer = setInterval(() => void fetchUnread(), intervalMs);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchUnread();
      }
    };

    const handleFocus = () => {
      void fetchUnread();
    };

    const handleNotificationsChanged = (event: Event) => {
      const custom = event as CustomEvent<{ source?: string; count?: number; mode?: string } | undefined>;
      if (custom?.detail?.source === "sse") return;
      if (custom?.detail?.mode === "workspace" && typeof custom?.detail?.count === "number") {
        latestReqId++;
        activeController?.abort();
        setUnreadNotifCount(custom.detail.count);
        return;
      }
      if (changeDebounceTimer) clearTimeout(changeDebounceTimer);
      changeDebounceTimer = setTimeout(() => {
        void fetchUnread();
      }, 50);
    };

    void fetchUnread();
    resetFallbackTimer();

    const unsubscribeStream = subscribeToNotificationStream({
      url: `/api/workspaces/${encodeURIComponent(activeWorkspace.id)}/workflow/notifications/stream`,
      onUpdate: () => {
        void fetchUnread();
        window.dispatchEvent(
          new CustomEvent("keedohub:notifications-changed", { detail: { source: "sse" } })
        );
      },
      onStatusChange: (connected) => {
        streamConnected = connected;
        resetFallbackTimer();
      },
    });

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("keedohub:notifications-changed", handleNotificationsChanged);

    return () => {
      cancelled = true;
      unsubscribeStream();
      activeController?.abort();
      if (changeDebounceTimer) clearTimeout(changeDebounceTimer);
      if (fallbackTimer) clearInterval(fallbackTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("keedohub:notifications-changed", handleNotificationsChanged);
    };
  }, [user, activeWorkspace?.id]);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMobileMenuOpen(false);
      setIsUserMenuOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  return (
    <>
      {isThemeModalOpen && (
        <React.Suspense fallback={null}>
          <ThemeSelectorModal
            isOpen={isThemeModalOpen}
            onClose={() => setIsThemeModalOpen(false)}
          />
        </React.Suspense>
      )}

      {isAuthModalOpen && (
        <React.Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            initialMode={authModalMode}
            skipOnboardingOnSignup={hasPendingStudioBriefDraft()}
            contextNotice={
              hasPendingStudioBriefDraft()
                ? "Your studio brief draft stays saved while you sign in or create an artist account."
                : null
            }
            onSuccess={(authedUser) => {
              setIsAuthModalOpen(false);
              if (hasAdminAccess(authedUser?.systemRole)) {
                setActiveTab("admin");
                return;
              }
              if (hasPendingStudioBriefDraft() && onResumePendingBrief) {
                onResumePendingBrief();
                return;
              }
              if (isPublicPage) setActiveTab("command-center");
            }}
          />
        </React.Suspense>
      )}

      <NotificationCenterModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        workspaceId={user ? activeWorkspace?.id : undefined}
        onNavigateTab={setActiveTab}
        onOpenAuth={(mode) => openAuthModal(mode)}
        onUnreadCountChange={setUnreadNotifCount}
      />

      <header
        id="app-global-header"
        className={`sticky top-0 z-40 transition-all duration-300 border-b ${
          isScrolled
            ? "bg-[var(--bento-bg)] border-[var(--bento-border)] shadow-md"
            : "bg-[var(--bento-bg)] border-[var(--bento-border)]"
        }`}
      >
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] h-14 sm:h-16 gap-1.5 sm:gap-3">
            {/* Left: Brand Logo & Active Workspace Switcher */}
            <div className="flex min-w-0 items-center justify-start lg:justify-self-start gap-1.5 sm:gap-3">
              <button
                id="header-brand-logo-btn"
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setActiveTab("overview");
                }}
                className="flex min-w-0 items-center gap-1.5 sm:gap-2 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)] rounded-lg"
                aria-label="KeedoHub home"
                title="KeedoHub home"
              >
                <KeedohubLogo size="sm" showText={false} />
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <span className="font-['Space_Grotesk'] text-xs sm:text-base font-bold tracking-tight text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors truncate">
                    KEEDOHUB
                  </span>
                  {isDemo && (
                    <span className="text-[8px] sm:text-[9px] font-mono px-1 sm:px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/40 font-bold tracking-wider leading-none shrink-0">
                      DEMO
                    </span>
                  )}
                </div>
              </button>

            </div>

            {/* Center: Desktop Primary Navigation (Public Marketing Only) */}
            {!isWorkspaceTab(activeTab) ? (
            <nav
              aria-label="Public navigation"
              className="hidden lg:flex items-center justify-center justify-self-center gap-1"
            >
              <button
                id="header-nav-home"
                type="button"
                onClick={() => setActiveTab("overview")}
                aria-current={activeTab === "overview" ? "page" : undefined}
                className={`px-3 py-2 rounded-md text-xs xl:text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                  activeTab === "overview"
                    ? "bg-[var(--bento-card)] border-[var(--bento-border)] border-b-2 border-b-[#FF1E1E] text-[var(--bento-text)] font-bold"
                    : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                }`}
              >
                Home
              </button>

              <button
                id="header-nav-artists"
                type="button"
                onClick={() => setActiveTab("for-artists")}
                aria-current={activeTab === "for-artists" ? "page" : undefined}
                className={`px-3 py-2 rounded-md text-xs xl:text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                  activeTab === "for-artists"
                    ? "bg-[var(--bento-card)] border-[var(--bento-border)] border-b-2 border-b-[#FF1E1E] text-[var(--bento-text)] font-bold"
                    : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                }`}
              >
                For artists
              </button>

              <button
                id="header-nav-how-it-works"
                type="button"
                onClick={() => setActiveTab("how-it-works")}
                aria-current={activeTab === "how-it-works" ? "page" : undefined}
                className={`px-3 py-2 rounded-md text-xs xl:text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                  activeTab === "how-it-works"
                    ? "bg-[var(--bento-card)] border-[var(--bento-border)] border-b-2 border-b-[#FF1E1E] text-[var(--bento-text)] font-bold"
                    : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                }`}
              >
                How it works
              </button>

              <button
                id="header-nav-portfolio"
                type="button"
                onClick={() => setActiveTab("portfolio")}
                aria-current={activeTab === "portfolio" ? "page" : undefined}
                className={`px-3 py-2 rounded-md text-xs xl:text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                  activeTab === "portfolio"
                    ? "bg-[var(--bento-card)] border-[var(--bento-border)] border-b-2 border-b-[#FF1E1E] text-[var(--bento-text)] font-bold"
                    : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                }`}
              >
                Portfolio
              </button>

              <button
                id="header-nav-resources"
                type="button"
                onClick={() => setActiveTab("resources")}
                aria-current={activeTab === "resources" ? "page" : undefined}
                className={`px-3 py-2 rounded-md text-xs xl:text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                  activeTab === "resources"
                    ? "bg-[var(--bento-card)] border-[var(--bento-border)] border-b-2 border-b-[#FF1E1E] text-[var(--bento-text)] font-bold"
                    : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                }`}
              >
                Resources
              </button>

              <button
                id="header-nav-journal"
                type="button"
                onClick={() => setActiveTab("journal")}
                aria-current={activeTab === "journal" ? "page" : undefined}
                className={`px-3 py-2 rounded-md text-xs xl:text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap flex items-center gap-1.5 border ${
                  activeTab === "journal"
                    ? "bg-[var(--bento-card)] border-[var(--bento-border)] border-b-2 border-b-[#FF1E1E] text-[var(--bento-text)] font-bold"
                    : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                }`}
              >
                <BookOpen className="hidden xl:inline w-3.5 h-3.5 shrink-0 opacity-85" />
                <span>Blog &amp; Discovery</span>
              </button>

              <button
                id="header-nav-contact"
                type="button"
                onClick={() => setActiveTab("contact")}
                aria-current={activeTab === "contact" ? "page" : undefined}
                className={`px-3 py-2 rounded-md text-xs xl:text-[13px] transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                  activeTab === "contact"
                    ? "bg-[var(--bento-card)] border-[var(--bento-border)] border-b-2 border-b-[#FF1E1E] text-[var(--bento-text)] font-bold"
                    : "border-transparent text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                }`}
              >
                Contact
              </button>
            </nav>
            ) : (
              <div className="hidden lg:block" aria-hidden="true" />
            )}

            {/* Right: Restrained Utilities + Auth / Workspace Actions */}
            <div className="flex shrink-0 items-center justify-end lg:justify-self-end gap-1 sm:gap-2">
              {/* Notification Bell Trigger (honest auth-aware boundary) */}
              <button
                id="header-notification-center-btn"
                type="button"
                onClick={() => setIsNotificationModalOpen(true)}
                className="flex relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                title={
                  user
                    ? unreadNotifCount > 0
                      ? `Notifications (${unreadNotifCount} unread)`
                      : "Notifications"
                    : "Notifications — sign in to view workspace alerts"
                }
                aria-label={
                  user && unreadNotifCount > 0
                    ? `Notifications (${unreadNotifCount} unread)`
                    : "Notifications"
                }
              >
                <Bell className="w-4 h-4" />
                {user && unreadNotifCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-0.5 min-w-[14px] h-3.5 px-1 rounded-full bg-theme-accent text-[var(--accent-text)] text-[9px] font-mono font-bold flex items-center justify-center leading-none"
                  >
                    {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                  </span>
                )}
              </button>

              {/* Direct Dark / Light Theme Mode Toggle */}
              <button
                id="header-theme-toggle-btn"
                type="button"
                onClick={toggleThemeMode}
                className="flex w-8 h-8 sm:w-9 sm:h-9 rounded-xl text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                title={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                aria-label={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                aria-pressed={themeMode === "light"}
              >
                {themeMode === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              {/* Direct Studio / Accent Theme Selector */}
              <button
                id="header-studio-theme-btn"
                type="button"
                onClick={() => setIsThemeModalOpen(true)}
                className="relative flex w-8 h-8 sm:w-9 sm:h-9 rounded-xl text-[var(--bento-muted)] hover:text-[var(--accent-pill-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                title={`Studio theme: ${currentThemeConfig.name}`}
                aria-label="Open studio theme palette"
                aria-haspopup="dialog"
                aria-expanded={isThemeModalOpen}
              >
                <Palette className="w-4 h-4" />
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 right-1 w-2 h-2 rounded-full ring-1 ring-[var(--bento-bg)]"
                  style={{ backgroundColor: currentThemeConfig.primaryColor }}
                />
              </button>

              {/* Global Command Palette Trigger (authenticated workspace utility) */}
              {user && (
                <button
                  id="header-command-palette-btn"
                  type="button"
                  onClick={openCommandPalette}
                  className="hidden xl:flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                  title="Search OS & Commands (⌘K)"
                  aria-label="Open command search"
                >
                  <Search className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  <span className="font-mono text-[11px]">⌘K</span>
                </button>
              )}

              {/* User / Auth Controls */}
              {user ? (
                <>
                  <div className="relative" ref={userMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                      className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
                      title="Account menu"
                      aria-label="Open account menu"
                      aria-expanded={isUserMenuOpen}
                      aria-controls="header-account-menu"
                    >
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt=""
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-cover"
                        />
                      ) : (
                        <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[var(--bento-elevated)] text-[var(--bento-text)] flex items-center justify-center">
                          <UserIcon className="w-4 h-4" />
                        </span>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--bento-muted)] mr-0.5 hidden sm:inline" />
                    </button>

                    {isUserMenuOpen && (
                      <div
                        id="header-account-menu"
                        aria-label="Account options"
                        className="absolute right-0 mt-2 w-56 bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-2xl shadow-2xl p-2.5 z-50 animate-fade-in space-y-2 text-left"
                      >
                        <div className="px-2 py-1">
                          <div className="text-xs font-bold text-[var(--bento-text)] truncate">
                            {user?.fullName || "Signed in"}
                          </div>
                          <div className="text-[10px] text-[var(--bento-muted)] truncate">
                            {user?.email}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[var(--bento-border)] space-y-1">
                          {hasAdminAccess(user?.systemRole) && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab("admin");
                                setIsUserMenuOpen(false);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--accent-pill-text)] hover:bg-[var(--accent-light)] transition-colors cursor-pointer font-semibold"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>Admin Control Center</span>
                            </button>
                          )}

                          <button
                            id="user-menu-profile-btn"
                            type="button"
                            onClick={() => {
                              setActiveTab("profile");
                              setIsUserMenuOpen(false);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                          >
                            <UserIcon className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                            <span>Profile & Identity</span>
                          </button>

                          <button
                            id="user-menu-account-preferences-btn"
                            type="button"
                            onClick={() => {
                              setActiveTab("command-center", "account-preferences");
                              setIsUserMenuOpen(false);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-[var(--accent-pill-text)]" />
                            <span className="truncate">Account Settings</span>
                          </button>

                          {!isWorkspaceTab(activeTab) ? (
                            <button
                              id="user-menu-workspace-btn"
                              type="button"
                              onClick={() => {
                                setActiveTab("command-center");
                                setIsUserMenuOpen(false);
                              }}
                              className="sm:hidden w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                            >
                              <HardDrive className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                              <span>My Workspace</span>
                            </button>
                          ) : (
                            <button
                              id="user-menu-public-site-btn"
                              type="button"
                              onClick={() => {
                                setActiveTab("overview");
                                setIsUserMenuOpen(false);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                              <span>Back to Website</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setIsUserMenuOpen(false);
                              void logout();
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--accent-pill-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer font-semibold"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Log Out</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {!isWorkspaceTab(activeTab) ? (
                    <button
                      id="header-get-started-btn"
                      type="button"
                      onClick={() => setActiveTab("command-center")}
                      className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold font-['Space_Grotesk'] transition-all cursor-pointer border shrink-0 bg-theme-accent text-[var(--accent-text)] border-[var(--accent-border)]"
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>My workspace</span>
                    </button>
                  ) : (
                    <button
                      id="header-exit-workspace-btn"
                      type="button"
                      onClick={() => setActiveTab("overview")}
                      className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] border border-[var(--bento-border)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      title="Return to public website"
                    >
                      <span>Back to Site</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-1.5 sm:gap-2 ml-0.5">
                  <button
                    id="header-sign-in-btn"
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="inline-flex items-center rounded-xl border border-[var(--bento-border)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-text)] transition-colors hover:bg-[var(--bento-elevated)] cursor-pointer sm:px-3.5 sm:py-2 whitespace-nowrap"
                  >
                    Sign in
                  </button>
                  <button
                    id="header-get-started-btn"
                    type="button"
                    onClick={() => openAuthModal("signup")}
                    className="inline-flex items-center rounded-xl border border-[var(--accent-border)] bg-theme-accent px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-theme-accent/90 cursor-pointer sm:px-4 sm:py-2 whitespace-nowrap"
                  >
                    Join
                  </button>
                </div>
              )}

            </div>
          </div>
        </div>

        {/* Mobile / Tablet Scrollable Header Menu Bar (< lg, Public Marketing Only) */}
        {!isWorkspaceTab(activeTab) && (
        <div className="lg:hidden border-t border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 overflow-x-auto scrollbar-none flex items-center justify-start sm:justify-center gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            aria-current={activeTab === "overview" ? "page" : undefined}
            className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium transition-colors duration-150 cursor-pointer min-h-[34px] flex items-center justify-center border ${
              activeTab === "overview"
                ? "bg-theme-accent border-[var(--accent-border)] text-white font-bold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-card)] border-[var(--bento-border)]"
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("for-artists")}
            aria-current={activeTab === "for-artists" ? "page" : undefined}
            className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium transition-colors duration-150 cursor-pointer min-h-[34px] flex items-center justify-center border ${
              activeTab === "for-artists"
                ? "bg-theme-accent border-[var(--accent-border)] text-white font-bold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-card)] border-[var(--bento-border)]"
            }`}
          >
            For artists
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("how-it-works");
              setMobileMenuOpen(false);
            }}
            aria-current={activeTab === "how-it-works" ? "page" : undefined}
            className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium transition-colors duration-150 cursor-pointer min-h-[34px] flex items-center justify-center border ${
              activeTab === "how-it-works"
                ? "bg-theme-accent border-[var(--accent-border)] text-white font-bold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-card)] border-[var(--bento-border)]"
            }`}
          >
            How it works
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("portfolio")}
            aria-current={activeTab === "portfolio" ? "page" : undefined}
            className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium transition-colors duration-150 cursor-pointer min-h-[34px] flex items-center justify-center border ${
              activeTab === "portfolio"
                ? "bg-theme-accent border-[var(--accent-border)] text-white font-bold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-card)] border-[var(--bento-border)]"
            }`}
          >
            Portfolio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("resources")}
            aria-current={activeTab === "resources" ? "page" : undefined}
            className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium transition-colors duration-150 cursor-pointer min-h-[34px] flex items-center justify-center border ${
              activeTab === "resources"
                ? "bg-theme-accent border-[var(--accent-border)] text-white font-bold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-card)] border-[var(--bento-border)]"
            }`}
          >
            Resources
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("journal")}
            aria-current={activeTab === "journal" ? "page" : undefined}
            className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium transition-colors duration-150 cursor-pointer min-h-[34px] flex items-center justify-center border ${
              activeTab === "journal"
                ? "bg-theme-accent border-[var(--accent-border)] text-white font-bold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-card)] border-[var(--bento-border)]"
            }`}
          >
            Blog
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("contact")}
            aria-current={activeTab === "contact" ? "page" : undefined}
            className={`px-3 py-1.5 rounded-md text-xs sm:text-[13px] font-medium transition-colors duration-150 cursor-pointer min-h-[34px] flex items-center justify-center border ${
              activeTab === "contact"
                ? "bg-theme-accent border-[var(--accent-border)] text-white font-bold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] bg-[var(--bento-card)] border-[var(--bento-border)]"
            }`}
          >
            Contact
          </button>
        </div>
        )}
      </header>
    </>
  );
};
