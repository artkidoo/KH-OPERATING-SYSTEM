import React, { useState, useEffect, useRef } from "react";
import { ActiveTab, IdentityType } from "../types";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { ThemeSelectorModal } from "./ThemeSelectorModal";
import { AuthModal } from "./AuthModal";
import { NotificationCenterModal } from "./NotificationCenterModal";
import { KeedohubLogo } from "./KeedohubLogo";
import { api } from "../services/api";
import {
  Sparkles,
  BookOpen,
  Search,
  Menu,
  X,
  Palette,
  Sun,
  Moon,
  ChevronDown,
  User as UserIcon,
  LogOut,
  Plus,
  CheckCircle2,
  Bell,
  HardDrive,
  ShieldAlert,
  Radio,
} from "lucide-react";
import { isPublicTab, isWorkspaceTab } from "../utils/navigation";
import { hasAdminAccess } from "../utils/adminAccess";

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  openCommandPalette: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  openCommandPalette,
}) => {
  const { themeMode, toggleThemeMode } = useTheme();
  const { user, workspaces, activeWorkspace, switchWorkspace, logout, openOnboarding, isDemo } = useAuth();

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "signup">("login");
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [isWorkspaceDropdownOpen, setIsWorkspaceDropdownOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const workspaceDropdownRef = useRef<HTMLDivElement>(null);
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
    const fetchUnread = async () => {
      try {
        const res = await api.workflow.getNotifications(activeWorkspace.id, {
          unreadOnly: true,
          resolved: false,
        });
        if (!cancelled && res.notifications) {
          setUnreadNotifCount(res.notifications.length);
        }
      } catch (err) {
        console.error("[Header] Failed to fetch unread notifications:", err);
      }
    };
    fetchUnread();
    const timer = setInterval(fetchUnread, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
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
      if (workspaceDropdownRef.current && !workspaceDropdownRef.current.contains(e.target as Node)) {
        setIsWorkspaceDropdownOpen(false);
      }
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
      setIsWorkspaceDropdownOpen(false);
      setIsUserMenuOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  const getIdentityBadge = (type?: IdentityType) => {
    switch (type) {
      case "artist":
        return (
          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/15 text-[var(--accent-pill-text)]">
            ARTIST
          </span>
        );
      case "brand":
      default:
        return (
          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/15 text-blue-500">
            BRAND
          </span>
        );
    }
  };

  return (
    <>
      <ThemeSelectorModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        initialMode={authModalMode}
        onSuccess={() => {
          setIsAuthModalOpen(false);
          if (isPublicPage) setActiveTab("command-center");
        }}
      />

      <NotificationCenterModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        workspaceId={user ? activeWorkspace?.id : undefined}
        onNavigateTab={setActiveTab}
        onOpenAuth={(mode) => openAuthModal(mode)}
      />

      <header
        id="app-global-header"
        className={`sticky top-0 z-40 transition-all duration-300 border-b ${
          isScrolled
            ? "bg-[var(--bento-bg)]/95 backdrop-blur-xl border-[var(--bento-border)] shadow-lg"
            : "bg-[var(--bento-bg)]/90 backdrop-blur-md border-[var(--bento-border)]/70"
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-15 sm:h-16 gap-1 sm:gap-3">
            {/* Left: Brand Logo & Active Workspace Switcher */}
            <div className="flex min-w-0 items-center gap-2 sm:gap-3 shrink-0">
              <button
                id="header-brand-logo-btn"
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setActiveTab("overview");
                }}
                className="flex items-center gap-1.5 sm:gap-2 group cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)] rounded-lg"
                aria-label="KeedoHub home"
                title="KeedoHub home"
              >
                <KeedohubLogo size="sm" showText={false} />
                <div className="flex items-center gap-1.5">
                  <span className="font-['Space_Grotesk'] text-sm sm:text-base font-bold tracking-tight text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors">
                    KEEDOHUB
                  </span>
                  <span className="hidden sm:inline-flex lg:hidden xl:inline-flex text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)] font-bold tracking-wider leading-none">
                    OS
                  </span>
                  {isDemo && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/40 font-bold tracking-wider leading-none">
                      DEMO
                    </span>
                  )}
                </div>
              </button>

              {/* Workspace Switcher Pill (Signed-in only; yields at 1024px lg so desktop nav stays single-row) */}
              {user && (
                <div className="relative hidden sm:block lg:hidden xl:block" ref={workspaceDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsWorkspaceDropdownOpen(!isWorkspaceDropdownOpen)}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] transition-all cursor-pointer max-w-[155px] xl:max-w-[180px]"
                    aria-expanded={isWorkspaceDropdownOpen}
                    aria-controls="header-workspace-menu"
                    aria-label={`Switch workspace, current workspace ${activeWorkspace?.name || "My Workspace"}`}
                  >
                    <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                    <span className="truncate font-semibold text-[var(--bento-text)]">
                      {activeWorkspace?.name || "My Workspace"}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--bento-muted)] shrink-0" />
                  </button>

                  {isWorkspaceDropdownOpen && (
                    <div
                      id="header-workspace-menu"
                      aria-label="Workspaces"
                      className="absolute left-0 mt-2 w-64 bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-2xl shadow-2xl p-2 z-50 animate-fade-in space-y-1"
                    >
                      <div className="px-2.5 py-1.5 text-[10px] font-mono font-bold text-[var(--bento-muted)] uppercase tracking-wider">
                        Active Workspaces ({workspaces.length})
                      </div>

                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {workspaces.map((ws) => {
                          const isCurrent = ws.id === activeWorkspace?.id;
                          return (
                            <button
                              key={ws.id}
                              type="button"
                              onClick={() => {
                                switchWorkspace(ws.id);
                                setIsWorkspaceDropdownOpen(false);
                              }}
                              className={`w-full flex items-center justify-between p-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                                isCurrent
                                  ? "bg-[var(--accent-light)] text-[var(--bento-text)] border border-[var(--accent-border)] font-bold"
                                  : "text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)] hover:text-[var(--bento-text)]"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                                <span className="truncate">{ws.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {getIdentityBadge(ws.identityType)}
                                {isCurrent && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="pt-2 border-t border-[var(--bento-border)] space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setIsWorkspaceDropdownOpen(false);
                            openOnboarding({
                              isNewAccount: false,
                              defaultIdentity: activeWorkspace?.identityType || "artist",
                            });
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-amber-500 hover:bg-[var(--bento-elevated)] transition-colors font-semibold cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Run OS Setup Wizard</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setIsWorkspaceDropdownOpen(false);
                            openAuthModal("login");
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--accent-pill-text)] hover:bg-[var(--bento-elevated)] transition-colors font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Switch account</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Center: Desktop Primary Navigation */}
            <nav
              aria-label="Public navigation"
              className="hidden lg:flex items-center gap-0.5 rounded-full bg-[var(--bento-card)]/90 border border-[var(--bento-border)] p-1"
            >
              <button
                id="header-nav-home"
                type="button"
                onClick={() => setActiveTab("overview")}
                aria-current={activeTab === "overview" ? "page" : undefined}
                className={`px-2.5 xl:px-3 py-1.5 rounded-full text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  activeTab === "overview"
                    ? "bg-theme-accent text-white font-bold shadow-xs"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]"
                }`}
              >
                Home
              </button>

              <button
                id="header-nav-artists"
                type="button"
                onClick={() => navigateToSection("artists")}
                className="px-2.5 xl:px-3 py-1.5 rounded-full text-xs text-[var(--bento-muted)] transition-all duration-200 cursor-pointer whitespace-nowrap hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]"
              >
                Artists
              </button>

              <button
                id="header-nav-businesses"
                type="button"
                onClick={() => navigateToSection("businesses")}
                className="px-2.5 xl:px-3 py-1.5 rounded-full text-xs text-[var(--bento-muted)] transition-all duration-200 cursor-pointer whitespace-nowrap hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]"
              >
                Businesses
              </button>

              <button
                id="header-nav-how-it-works"
                type="button"
                onClick={() => navigateToSection("how-it-works")}
                className="px-2.5 xl:px-3 py-1.5 rounded-full text-xs text-[var(--bento-muted)] transition-all duration-200 cursor-pointer whitespace-nowrap hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]"
              >
                How it works
              </button>

              <button
                id="header-nav-resources"
                type="button"
                onClick={() => setActiveTab("resources")}
                aria-current={activeTab === "resources" ? "page" : undefined}
                className={`px-2.5 xl:px-3 py-1.5 rounded-full text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  activeTab === "resources"
                    ? "bg-theme-accent text-white font-bold shadow-xs"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]"
                }`}
              >
                Resources
              </button>

              <button
                id="header-nav-journal"
                type="button"
                onClick={() => setActiveTab("journal")}
                aria-current={activeTab === "journal" ? "page" : undefined}
                className={`px-2.5 xl:px-3 py-1.5 rounded-full text-xs transition-all duration-200 cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "journal"
                    ? "bg-theme-accent text-white font-bold shadow-xs"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]"
                }`}
              >
                <BookOpen className="hidden xl:inline w-3 h-3 shrink-0 opacity-85" />
                <span>Journal</span>
              </button>

              <button
                id="header-nav-contact"
                type="button"
                onClick={() => setActiveTab("contact")}
                aria-current={activeTab === "contact" ? "page" : undefined}
                className={`px-2.5 xl:px-3 py-1.5 rounded-full text-xs transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  activeTab === "contact"
                    ? "bg-theme-accent text-white font-bold shadow-xs"
                    : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)]"
                }`}
              >
                Contact
              </button>
            </nav>

            {/* Right: Restrained Utilities + Auth / Workspace Actions */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {/* Notification Bell Trigger (honest auth-aware boundary) */}
              <button
                id="header-notification-center-btn"
                type="button"
                onClick={() => setIsNotificationModalOpen(true)}
                className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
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
                    className="absolute top-0.5 right-0.5 min-w-[14px] h-3.5 px-1 rounded-full bg-red-600 text-white text-[9px] font-mono font-bold flex items-center justify-center leading-none"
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
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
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
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-[var(--bento-muted)] hover:text-[var(--accent-pill-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                title="Studio theme & accent palette"
                aria-label="Open studio theme and accent palette"
                aria-haspopup="dialog"
                aria-expanded={isThemeModalOpen}
              >
                <Palette className="w-4 h-4" />
              </button>

              {/* Global Command Palette Trigger (authenticated workspace utility) */}
              {user && (
                <button
                  id="header-command-palette-btn"
                  type="button"
                  onClick={openCommandPalette}
                  className="hidden xl:flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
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
                      className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
                      title="Account menu"
                      aria-label="Open account menu"
                      aria-expanded={isUserMenuOpen}
                      aria-controls="header-account-menu"
                    >
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt=""
                          className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg object-cover"
                        />
                      ) : (
                        <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[var(--bento-elevated)] text-[var(--bento-text)] flex items-center justify-center">
                          <UserIcon className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <ChevronDown className="w-3 h-3 text-[var(--bento-muted)] mr-0.5 hidden sm:inline" />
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
                            id="user-menu-integrations-btn"
                            type="button"
                            onClick={() => {
                              setActiveTab("integrations");
                              setIsUserMenuOpen(false);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                          >
                            <Radio className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Integrations</span>
                          </button>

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

                          <button
                            type="button"
                            onClick={() => {
                              setIsUserMenuOpen(false);
                              openAuthModal("login");
                            }}
                            className="sm:hidden w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-blue-500" />
                            <span>Switch account</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              logout();
                              setIsUserMenuOpen(false);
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

                  <button
                    id="header-get-started-btn"
                    type="button"
                    onClick={() => setActiveTab("command-center")}
                    className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold font-['Space_Grotesk'] transition-all cursor-pointer border shrink-0 ${
                      isWorkspaceTab(activeTab)
                        ? "bg-red-600 text-white border-red-500"
                        : "bg-theme-accent text-white border-[var(--accent-border)]"
                    }`}
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>{isWorkspaceTab(activeTab) ? "Workspace" : "My workspace"}</span>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-1 sm:gap-1.5 ml-0.5">
                  <button
                    id="header-sign-in-btn"
                    type="button"
                    onClick={() => openAuthModal("login")}
                    className="inline-flex items-center rounded-xl border border-[var(--bento-border)] px-2 py-1 text-[11px] font-semibold text-[var(--bento-text)] transition-colors hover:bg-[var(--bento-elevated)] cursor-pointer sm:px-3 sm:py-1.5 sm:text-xs whitespace-nowrap"
                  >
                    Sign in
                  </button>
                  <button
                    id="header-get-started-btn"
                    type="button"
                    onClick={() => openAuthModal("signup")}
                    className="inline-flex items-center rounded-xl border border-[var(--accent-border)] bg-theme-accent px-2 py-1 text-[11px] font-bold text-white transition-colors hover:bg-theme-accent/90 cursor-pointer sm:px-3 sm:py-1.5 sm:text-xs whitespace-nowrap"
                  >
                    Join
                  </button>
                </div>
              )}

              {/* Mobile / Tablet Hamburger Toggle */}
              <button
                id="header-mobile-menu-toggle-btn"
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden w-7 h-7 sm:w-8 sm:h-8 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer flex items-center justify-center"
                aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileMenuOpen}
                aria-controls="header-mobile-navigation"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Responsive Drawer Navigation (< lg) */}
        {mobileMenuOpen && (
          <nav
            id="header-mobile-navigation"
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-[var(--bento-border)] bg-[var(--bento-bg)] px-4 py-4 shadow-xl"
          >
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("overview");
                  setMobileMenuOpen(false);
                }}
                className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => navigateToSection("artists")}
                className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                For artists
              </button>
              <button
                type="button"
                onClick={() => navigateToSection("businesses")}
                className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                For businesses
              </button>
              <button
                type="button"
                onClick={() => navigateToSection("how-it-works")}
                className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                How it works
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("resources");
                  setMobileMenuOpen(false);
                }}
                className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                Resources
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("journal");
                  setMobileMenuOpen(false);
                }}
                className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                Journal
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("contact");
                  setMobileMenuOpen(false);
                }}
                className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                Contact
              </button>
              {user && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("command-center");
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                  >
                    My workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("membership");
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                  >
                    Membership
                  </button>
                </>
              )}
            </div>
            {!user && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--bento-border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    openAuthModal("login");
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-11 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openAuthModal("signup");
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-11 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Create account
                </button>
              </div>
            )}
          </nav>
        )}
      </header>
    </>
  );
};
