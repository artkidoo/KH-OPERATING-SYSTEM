import React, { useEffect, useMemo, useState } from "react";
import {
  ActiveTab,
  HomepageSharedContentBundle,
  HomepageVariantConfig,
  PortfolioCaseStudy,
} from "../types";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Disc3,
  FileText,
  Layers,
  Music2,
  Send,
  Sparkles,
  Video,
} from "lucide-react";
import {
  formatMonthlyPriceSummary,
  formatStorageQuotaLabel,
  hasNoticeBanner,
  navigateToPortfolioSlug,
  resolveHomepagePlanPair,
  resolveHomepagePortfolioCards,
} from "./homepage/HomepageSharedHelpers";
import {
  MembershipGridSkeleton,
  ResourceCardGridSkeleton,
} from "./skeletons/ModuleSkeletons";

interface HeroStudioOSProps {
  setActiveTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
  isLoading?: boolean;
  variantConfig?: HomepageVariantConfig;
  sharedContent?: HomepageSharedContentBundle;
}

export const HeroStudioOS: React.FC<HeroStudioOSProps> = ({
  setActiveTab,
  openBriefModal,
  openSignup,
  isLoading = false,
  variantConfig,
  sharedContent,
}) => {
  const { currentThemeConfig } = useTheme();
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();
  const [activeRole, setActiveRole] = useState<"artist" | "brand">("artist");
  const [fetchedPortfolio, setFetchedPortfolio] = useState<PortfolioCaseStudy[]>([]);
  const [portfolioResolved, setPortfolioResolved] = useState<boolean>(
    sharedContent?.portfolio !== undefined
  );
  const [selectedStageTile, setSelectedStageTile] = useState(0);

  const rawPortfolio =
    sharedContent?.portfolio !== undefined ? sharedContent.portfolio : fetchedPortfolio;

  useEffect(() => {
    if (sharedContent?.portfolio !== undefined) {
      setPortfolioResolved(true);
      return;
    }
    let active = true;
    api.publicContent
      .getPortfolio()
      .then((res) => {
        if (!active) return;
        setFetchedPortfolio(Array.isArray(res.items) ? res.items : []);
        setPortfolioResolved(true);
      })
      .catch(() => {
        if (active) {
          setFetchedPortfolio([]);
          setPortfolioResolved(true);
        }
      });
    return () => {
      active = false;
    };
  }, [sharedContent?.portfolio]);

  const portfolioCards = useMemo(
    () => resolveHomepagePortfolioCards(rawPortfolio, activeRole, 4),
    [rawPortfolio, activeRole]
  );

  const { freePlan, proPlan } = useMemo(
    () => resolveHomepagePlanPair(sharedContent?.membershipPlans, activeRole),
    [sharedContent?.membershipPlans, activeRole]
  );

  const showSection = (id: HomepageVariantConfig["featuredSections"][number]) =>
    !variantConfig?.featuredSections?.length || variantConfig.featuredSections.includes(id);

  const roleConfigs = {
    artist: {
      eyebrow: "FOR ARTISTS",
      title:
        variantConfig?.artistHeadline ||
        "Creative infrastructure for every release and career move.",
      description:
        variantConfig?.artistSubheadline ||
        "Organize your artist identity, follow release milestones, and commission DSP cover artwork, social visuals, and press kits in one workspace.",
      stageCode: "ARTIST RELEASE OS",
      stageFocus: "Release Readiness & Cover Direction",
      stageTiles: [
        { code: "01", title: "Artist DNA", detail: "Bio, sound & visual direction" },
        { code: "02", title: "Cover 3000px", detail: "Milestone 1 DSP artwork" },
        { code: "03", title: "Rollout Kits", detail: "Canvas, teasers & press" },
        { code: "04", title: "Asset Vault", detail: "Approved master library" },
      ],
    },
    brand: {
      eyebrow: "FOR BUSINESSES",
      title:
        variantConfig?.brandHeadline ||
        "Creative infrastructure that keeps your brand ready to grow.",
      description:
        variantConfig?.brandSubheadline ||
        "Keep brand DNA, active offers, executive documents, and campaign production unified inside a dedicated creative department.",
      stageCode: "BRAND CREATIVE OS",
      stageFocus: "Identity Systems & Campaign Output",
      stageTiles: [
        { code: "01", title: "Brand DNA", detail: "Marks, palette & typography" },
        { code: "02", title: "Creative Studio", detail: "On-brand artboards & exports" },
        { code: "03", title: "Documents", detail: "Profiles, decks & proposals" },
        { code: "04", title: "Managed Desk", detail: "Dedicated studio production" },
      ],
    },
  };

  const handleOpenWorkspace = (identity: "artist" | "brand") => {
    if (!user) {
      openSignup(identity);
      return;
    }
    const targetWs = workspaces.find((w) => w.identityType === identity);
    if (!targetWs && activeWorkspace && activeWorkspace.identityType !== identity) {
      openBriefModal(identity);
      return;
    }
    if (targetWs) {
      switchWorkspace(targetWs.id);
    }
    setActiveTab("command-center");
  };

  const currentRole = roleConfigs[activeRole];
  const workspaceForRole = workspaces.some((workspace) => workspace.identityType === activeRole);
  const primaryCtaText = !user
    ? activeRole === "artist"
      ? "Artist Workspace"
      : "Business Workspace"
    : workspaceForRole
      ? "Open Workspace"
      : "Start Brief";
  const secondaryCtaText = "Start Brief";

  return (
    <div
      data-homepage-variant="studio_os_classic"
      className="relative overflow-x-clip pt-1 sm:pt-3 pb-8 sm:pb-12"
    >
      {/* Subtle architectural background grid */}
      <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-30" />
      <div
        className="pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[540px] h-[300px] sm:h-[540px] rounded-full blur-[110px] sm:blur-[140px] opacity-10"
        style={{ backgroundColor: currentThemeConfig.primaryColor }}
      />

      <div className="relative z-10 space-y-4 sm:space-y-7">
        {/* Shared CMS Notice Banner */}
        {hasNoticeBanner(sharedContent) && (
          <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2 flex items-center justify-between gap-3 text-xs font-mono text-[var(--bento-text)]">
            <span className="truncate">{sharedContent?.systemNoticeBanner?.text}</span>
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              Update
            </span>
          </div>
        )}

        {/* Creativity Mode Hero Showcase + Animated Vector Creative Workstation */}
        <section
          aria-label="KeedoHub Creativity Mode Showcase"
          className="relative overflow-hidden rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-4 sm:px-7 sm:py-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-4 md:gap-6">
            {/* Left Eyebrow */}
            <div className="md:col-span-5 lg:col-span-5 text-left min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span className="truncate">
                  {variantConfig?.heroEyebrow || "KEEDOHUB STUDIO OS"}
                </span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)] shrink-0">Creativity Mode</span>
              </div>
            </div>

            {/* Right Crisp Transparent Animated Vector Laptop Workstation */}
            <div className="md:col-span-7 lg:col-span-7 relative flex items-center justify-center md:justify-end">
              <svg
                role="img"
                aria-label="Animated vector creative workstation laptop"
                viewBox="0 0 380 232"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="kh-vector-laptop w-full max-w-[340px] sm:max-w-[370px] h-auto select-none"
              >
                {/* Subtle precision corner registration marks */}
                <path d="M18 14 H28 M18 14 V24" stroke="var(--bento-subtle)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
                <path d="M362 14 H352 M362 14 V24" stroke="var(--bento-subtle)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />

                {/* Vector Laptop Lid / Outer Shell */}
                <rect
                  x="48"
                  y="14"
                  width="284"
                  height="182"
                  rx="12"
                  fill="var(--bento-bg)"
                  stroke="var(--bento-border)"
                  strokeWidth="2"
                />
                {/* Inner Display Viewport */}
                <rect
                  x="58"
                  y="24"
                  width="264"
                  height="162"
                  rx="6"
                  fill="var(--bento-elevated)"
                  fillOpacity="0.55"
                  stroke="var(--bento-border)"
                  strokeWidth="1"
                />

                {/* Top App Toolbar Line */}
                <line x1="58" y1="42" x2="322" y2="42" stroke="var(--bento-border)" strokeWidth="1" />
                <circle cx="69" cy="33" r="2.2" fill="#FF1E1E" />
                <circle cx="77" cy="33" r="2.2" fill="var(--bento-subtle)" fillOpacity="0.6" />
                <circle cx="85" cy="33" r="2.2" fill="var(--bento-subtle)" fillOpacity="0.4" />
                <rect x="148" y="30" width="84" height="6" rx="3" fill="var(--bento-muted)" fillOpacity="0.22" />
                <rect x="292" y="29" width="20" height="8" rx="4" fill="#FF1E1E" fillOpacity="0.85" />

                {/* Left Layer Stack Panel */}
                <line x1="112" y1="42" x2="112" y2="164" stroke="var(--bento-border)" strokeWidth="1" />
                <rect x="66" y="54" width="38" height="10" rx="3" fill="#FF1E1E" fillOpacity="0.16" stroke="#FF1E1E" strokeOpacity="0.55" strokeWidth="0.9" />
                <rect x="70" y="57.5" width="22" height="3" rx="1.5" fill="var(--bento-text)" fillOpacity="0.85" />
                <rect x="66" y="70" width="38" height="10" rx="3" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="0.8" />
                <rect x="70" y="73.5" width="26" height="3" rx="1.5" fill="var(--bento-muted)" fillOpacity="0.55" className="kh-vec-layer-pulse" />
                <rect x="66" y="86" width="38" height="10" rx="3" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="0.8" />
                <rect x="70" y="89.5" width="18" height="3" rx="1.5" fill="var(--bento-muted)" fillOpacity="0.45" />
                <rect x="66" y="102" width="38" height="10" rx="3" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="0.8" />
                <rect x="70" y="105.5" width="28" height="3" rx="1.5" fill="var(--bento-muted)" fillOpacity="0.35" />

                {/* Center Vector Artboard */}
                <rect
                  x="124"
                  y="52"
                  width="136"
                  height="102"
                  rx="6"
                  fill="var(--bento-bg)"
                  stroke="var(--bento-border)"
                  strokeWidth="1.2"
                />
                {/* Artboard Grid Guides */}
                <line x1="192" y1="52" x2="192" y2="154" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />
                <line x1="124" y1="103" x2="260" y2="103" stroke="var(--bento-border)" strokeDasharray="3 3" strokeWidth="0.8" />

                {/* Left Cover / Identity Composition Frame inside Artboard */}
                <rect
                  x="134"
                  y="64"
                  width="54"
                  height="54"
                  rx="4"
                  fill="var(--bento-card)"
                  stroke="var(--bento-border)"
                  strokeWidth="1"
                />
                {/* Animated Rotating Orbital Vector Geometry */}
                <g className="kh-vec-orbit">
                  <circle
                    cx="161"
                    cy="91"
                    r="16"
                    stroke="var(--bento-text)"
                    strokeOpacity="0.7"
                    strokeWidth="1.2"
                    strokeDasharray="18 6"
                  />
                  <circle cx="177" cy="91" r="2.3" fill="#FF1E1E" />
                </g>
                <circle cx="161" cy="91" r="5" fill="#FF1E1E" />

                {/* Animated Vector Bezier Curve Drawing */}
                <path
                  d="M196 112 C206 72, 224 72, 234 94 C240 107, 246 80, 252 68"
                  stroke="#FF1E1E"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="kh-vec-draw"
                />
                <circle cx="196" cy="112" r="2.2" fill="var(--bento-text)" />
                <circle cx="252" cy="68" r="2.2" fill="#FF1E1E" />

                {/* Artboard Typography Placeholder Lines */}
                <rect x="196" y="124" width="48" height="5" rx="2.5" fill="var(--bento-text)" fillOpacity="0.85" />
                <rect x="196" y="133" width="34" height="3.5" rx="1.75" fill="var(--bento-muted)" fillOpacity="0.55" />
                <rect x="134" y="126" width="40" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.45" />
                <rect x="134" y="134" width="28" height="3" rx="1.5" fill="var(--bento-muted)" fillOpacity="0.3" />

                {/* Right Vector Inspector Panel */}
                <line x1="270" y1="42" x2="270" y2="164" stroke="var(--bento-border)" strokeWidth="1" />
                <rect x="278" y="54" width="36" height="18" rx="3" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="0.9" />
                <rect x="282" y="59" width="8" height="8" rx="2" fill="#FF1E1E" />
                <rect x="293" y="59" width="8" height="8" rx="2" fill="var(--bento-text)" fillOpacity="0.8" />
                <rect x="304" y="59" width="6" height="8" rx="1.5" fill="var(--bento-muted)" fillOpacity="0.4" />
                <rect x="278" y="80" width="36" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.5" />
                <rect x="278" y="88" width="28" height="4" rx="2" fill="var(--bento-muted)" fillOpacity="0.3" />
                <rect x="278" y="100" width="36" height="24" rx="3" fill="var(--bento-card)" stroke="var(--bento-border)" strokeWidth="0.9" />
                <path d="M283 116 L291 109 L298 114 L308 106" stroke="#FF1E1E" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />

                {/* Bottom Timeline Strip inside Vector Screen */}
                <line x1="58" y1="164" x2="322" y2="164" stroke="var(--bento-border)" strokeWidth="1" />
                <rect x="72" y="172" width="164" height="4" rx="2" fill="var(--bento-border)" />
                <g className="kh-vec-playhead">
                  <rect x="72" y="172" width="32" height="4" rx="2" fill="#FF1E1E" />
                  <circle cx="104" cy="174" r="3" fill="var(--bento-text)" />
                </g>
                <rect x="252" y="171" width="56" height="6" rx="3" fill="var(--bento-muted)" fillOpacity="0.3" />

                {/* Vector Laptop Aluminum Unibody Base */}
                <path
                  d="M22 198 H358 C362 198 364 202 362 205 L351 212 C348 214 344 215 339 215 H41 C36 215 32 214 29 212 L18 205 C16 202 18 198 22 198 Z"
                  fill="var(--bento-elevated)"
                  stroke="var(--bento-border)"
                  strokeWidth="1.6"
                />
                {/* Thumb Opening Notch */}
                <path
                  d="M164 198 H216 V201 C216 202.5 214.5 203.5 213 203.5 H167 C165.5 203.5 164 202.5 164 201 V198 Z"
                  fill="var(--bento-bg)"
                  stroke="var(--bento-border)"
                  strokeWidth="1"
                />
              </svg>
            </div>
          </div>
        </section>

        {/* Hero Matrix: Editorial Control + Studio Architecture Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* Left Stage: Track Toggle, Value Prop, Concise CTAs */}
          <div className="lg:col-span-7 bento-card p-4 sm:p-7 flex flex-col justify-between space-y-5 text-left relative overflow-hidden">
            <div className="space-y-4 relative z-10">
              {/* Role Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)]">
                {(["artist", "brand"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={activeRole === r}
                    aria-controls="homepage-visitor-path"
                    onClick={() => setActiveRole(r)}
                    className={`px-3 py-2 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer uppercase text-center truncate ${
                      activeRole === r
                        ? "bg-theme-accent font-bold text-white shadow-xs"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                    }`}
                  >
                    {r === "artist" ? "For Artists" : "For Businesses"}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                  <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                  <span>{currentRole.eyebrow}</span>
                </div>
                <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-[var(--bento-text)] leading-[1.08]">
                  {currentRole.title}
                </h1>
                <p className="text-xs sm:text-sm md:text-base text-[var(--bento-muted)] max-w-xl leading-relaxed">
                  {currentRole.description}
                </p>
              </div>
            </div>

            <div className="space-y-3 relative z-10">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  id="hero-primary-cta-btn"
                  type="button"
                  onClick={() => handleOpenWorkspace(activeRole)}
                  className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 px-3 sm:px-5 py-2.5 rounded-xl bg-theme-accent font-bold text-xs sm:text-sm font-['Space_Grotesk'] text-white shadow-sm transition-opacity hover:opacity-95 cursor-pointer"
                >
                  <span className="truncate">{primaryCtaText}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>

                <button
                  id="hero-request-brief-btn"
                  type="button"
                  onClick={() => openBriefModal(activeRole)}
                  className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 px-3 sm:px-5 py-2.5 rounded-xl bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] text-[var(--bento-text)] font-semibold text-xs sm:text-sm border border-[var(--bento-border)] transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 shrink-0 text-[var(--accent-pill-text)]" />
                  <span className="truncate">{secondaryCtaText}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Stage: Creative Studio Matrix Visual (Native Theme Surface, Static Selection, Blinking Green Indicator) */}
          <div className="lg:col-span-5 bento-card p-4 sm:p-6 flex flex-col justify-between gap-4 relative overflow-hidden">
            {/* Clean architectural top index */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                  {currentRole.stageCode}
                </div>
                <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] mt-0.5">
                  {currentRole.stageFocus}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("resources")}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Pathways</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            {/* 2x2 Creative OS Matrix (no auto-selection or move hover animation) */}
            <div className="grid grid-cols-2 gap-2.5 flex-1">
              {currentRole.stageTiles.map((tile, idx) => {
                const isFocused = selectedStageTile === idx;
                return (
                  <button
                    key={tile.code}
                    type="button"
                    onClick={() => setSelectedStageTile(idx)}
                    className={`rounded-xl border p-3 sm:p-3.5 flex flex-col justify-between gap-2 text-left transition-colors duration-150 cursor-pointer relative overflow-hidden ${
                      isFocused
                        ? "border-emerald-500/50 bg-[var(--bento-bg)] shadow-xs"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)]/70 hover:border-[var(--accent-border)] hover:bg-[var(--bento-bg)]"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-[var(--bento-subtle)]">
                      <span className="text-[var(--accent-pill-text)] font-bold tabular-nums">{tile.code}</span>
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${
                          isFocused ? "bg-emerald-500 kh-green-blink" : "bg-[var(--bento-border)]"
                        }`}
                      />
                    </div>
                    <div>
                      <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] leading-snug">
                        {tile.title}
                      </div>
                      <p className="text-[11px] text-[var(--bento-muted)] mt-0.5 leading-snug">
                        {tile.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Architectural Footer */}
            <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--bento-muted)]">
              <span>Brief → QA Review → Vault</span>
              <button
                type="button"
                onClick={() => handleOpenWorkspace(activeRole)}
                className="text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Launch</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Distinct Audience Tracks: Normalized 2-column grid on mobile & desktop */}
        {showSection("tracks") && (
          <div id="homepage-visitor-path" className="space-y-4 sm:space-y-6">
            <section className="grid grid-cols-2 gap-2.5 sm:gap-5">
              <article
                id="artists"
                className="bento-card scroll-mt-28 p-3.5 sm:p-6 text-left flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <span className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-[var(--accent-pill-text)] shrink-0">
                      <Music2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                        For artists
                      </p>
                      <h2 className="font-['Space_Grotesk'] text-sm sm:text-xl font-bold text-[var(--bento-text)] leading-tight">
                        Considered Releases
                      </h2>
                    </div>
                  </div>
                  <p className="text-[11px] sm:text-xs leading-relaxed text-[var(--bento-muted)] line-clamp-3 sm:line-clamp-none">
                    Organize your artist identity, follow structured release milestones, and commission artwork and press support.
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px] sm:text-xs text-[var(--bento-text)]">
                    {[
                      "3000×3000 cover artwork",
                      "Promo & social visuals",
                      "Press & artist identity",
                      "Release vault & milestones",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-pill-text)]" />
                        <span className="leading-tight">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace("artist")}
                  className="inline-flex w-full sm:w-fit min-h-10 items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 sm:px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
                >
                  <span className="truncate">{user ? "Open Artist" : "Artist OS"}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </article>

              <article
                id="businesses"
                className="bento-card scroll-mt-28 p-3.5 sm:p-6 text-left flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <span className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-500 shrink-0">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-500">
                        For businesses
                      </p>
                      <h2 className="font-['Space_Grotesk'] text-sm sm:text-xl font-bold text-[var(--bento-text)] leading-tight">
                        Consistent Brands
                      </h2>
                    </div>
                  </div>
                  <p className="text-[11px] sm:text-xs leading-relaxed text-[var(--bento-muted)] line-clamp-3 sm:line-clamp-none">
                    Keep brand DNA, active offers, executive documents, and creative campaigns unified like a real studio team.
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px] sm:text-xs text-[var(--bento-text)]">
                    {[
                      "Brand DNA & style rules",
                      "Campaign & promo kits",
                      "Proposals & launch decks",
                      "Industry creative studio",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                        <span className="leading-tight">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace("brand")}
                  className="inline-flex w-full sm:w-fit min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 sm:px-4 py-2 text-xs font-bold text-[var(--bento-text)] transition-colors hover:bg-[var(--bento-card-hover)] cursor-pointer"
                >
                  <span className="truncate">{user ? "Open Brand" : "Business OS"}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </article>
            </section>

            {/* Portfolio Showcase: Strictly hidden if no real approved portfolio exists */}
            {showSection("portfolio") && portfolioResolved && portfolioCards.length > 0 && (
              <section
                id="studio-specimens"
                className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="max-w-2xl space-y-1.5">
                    <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                      <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                      <span>CLIENT-APPROVED PORTFOLIO</span>
                    </div>
                    <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                      Selected Studio Work
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
                      Published projects cleared by client approval and confidentiality guardrails.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab("portfolio")}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer"
                    >
                      <span>View Portfolio</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                  {portfolioCards.map((item) => {
                    const isHighlightedTrack = item.track === activeRole;
                    return (
                      <article
                        key={item.id}
                        onClick={() => navigateToPortfolioSlug(item.slug, setActiveTab)}
                        className={`group cursor-pointer rounded-2xl border overflow-hidden flex flex-col justify-between bg-[var(--bento-bg)] transition-colors ${
                          isHighlightedTrack
                            ? "border-[var(--accent-border)]"
                            : "border-[var(--bento-border)] hover:border-[var(--accent-border)]"
                        }`}
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-950 border-b border-[var(--bento-border)]">
                          <img
                            src={item.image}
                            alt={item.alt}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </div>
                        <div className="p-3 sm:p-4 space-y-1.5 flex-1 flex flex-col justify-between text-left">
                          <div className="space-y-1">
                            <span className="block font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                              {item.tag}
                            </span>
                            <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] line-clamp-2">
                              {item.title}
                            </h3>
                            <p className="text-[10.5px] sm:text-xs leading-snug text-[var(--bento-muted)] line-clamp-2">
                              {item.subtitle}
                            </p>
                          </div>
                          <div className="pt-1.5 text-[9px] sm:text-[10px] font-mono text-[var(--bento-subtle)] uppercase flex items-center justify-between gap-1">
                            <span className="truncate">{item.badgeText}</span>
                            <ArrowRight className="w-3 h-3 shrink-0 opacity-60 group-hover:opacity-100" />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Curated Creative Resources & Pathways (Grid-First 2-Col Mobile -> 4-Col Desktop) */}
            {showSection("capabilities") && (
              <section
                id="creative-resources"
                className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="max-w-2xl space-y-1.5">
                    <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                      <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                      <span>CREATIVE PATHWAYS</span>
                    </div>
                    <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                      Resources &amp; Managed Studio
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
                      {activeRole === "artist"
                        ? "Release artwork, motion suites, press kits, and permanent master archives."
                        : "Brand guidelines, campaign kits, executive documents, and managed design support."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("resources")}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                    <span>All Resources</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                {isLoading ? (
                  <ResourceCardGridSkeleton />
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                    {(activeRole === "artist"
                      ? [
                          {
                            id: "art-res-cover",
                            icon: Disc3,
                            tag: "3000×3000 DSP",
                            title: "Cover Artwork",
                            desc: "Single, EP, and album sleeve direction formatted for every streaming platform.",
                            actionLabel: "Releases",
                            onAction: () => handleOpenWorkspace("artist"),
                          },
                          {
                            id: "art-res-campaign",
                            icon: Video,
                            tag: "Motion & Social",
                            title: "Campaign Suite",
                            desc: "Countdown loops, Spotify Canvas visualizers, and coordinated rollout visuals.",
                            actionLabel: "Start Brief",
                            onAction: () => openBriefModal("artist"),
                          },
                          {
                            id: "art-res-press",
                            icon: FileText,
                            tag: "EPK & Dossier",
                            title: "Press Materials",
                            desc: "Artist bios, press sheets, booking details, and release narratives ready to send.",
                            actionLabel: "Documents",
                            onAction: () =>
                              user ? setActiveTab("command-center", "documents") : openSignup("artist"),
                          },
                          {
                            id: "art-res-vault",
                            icon: Layers,
                            tag: "Catalog Vault",
                            title: "Asset Library",
                            desc: "Approved master covers, stems, and campaign assets stored securely in one place.",
                            actionLabel: "Library",
                            onAction: () =>
                              user ? setActiveTab("command-center", "library") : openSignup("artist"),
                          },
                        ]
                      : [
                          {
                            id: "brand-res-dna",
                            icon: Building2,
                            tag: "Identity OS",
                            title: "Brand DNA",
                            desc: "Vector marks, color tokens, typography rules, and visual identity guidelines.",
                            actionLabel: "Brand OS",
                            onAction: () => handleOpenWorkspace("brand"),
                          },
                          {
                            id: "brand-res-marketing",
                            icon: Sparkles,
                            tag: "Creative Studio",
                            title: "Campaign Kits",
                            desc: "Turnkey launch visuals, offer promos, and on-brand artboard exports.",
                            actionLabel: "Creative Dept",
                            onAction: () =>
                              user
                                ? setActiveTab("command-center", "creative-department")
                                : openSignup("brand"),
                          },
                          {
                            id: "brand-res-docs",
                            icon: FileText,
                            tag: "Executive Docs",
                            title: "Proposals & Decks",
                            desc: "Company profiles, client proposals, invoices, and pitch documents ready to export.",
                            actionLabel: "Documents",
                            onAction: () =>
                              user ? setActiveTab("command-center", "documents") : openSignup("brand"),
                          },
                          {
                            id: "brand-res-desk",
                            icon: Send,
                            tag: "Studio Production",
                            title: "Creative Desk",
                            desc: "Commission custom studio work, review drafts, and track delivery milestones.",
                            actionLabel: "Start Brief",
                            onAction: () => openBriefModal("brand"),
                          },
                        ]
                    ).map((res) => {
                      const Icon = res.icon;
                      return (
                        <div
                          key={res.id}
                          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 sm:p-4 flex flex-col justify-between text-left space-y-3 transition-colors hover:border-[var(--accent-border)]"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="w-8 h-8 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center text-[var(--accent-pill-text)] shrink-0">
                                <Icon className="w-4 h-4" />
                              </span>
                              <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] truncate">
                                {res.tag}
                              </span>
                            </div>
                            <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                              {res.title}
                            </h3>
                            <p className="text-[11px] sm:text-xs leading-snug text-[var(--bento-muted)] line-clamp-2 sm:line-clamp-3">
                              {res.desc}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={res.onAction}
                            className="w-full min-h-9 py-1.5 px-2.5 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[11px] font-semibold text-[var(--bento-text)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <span className="truncate">{res.actionLabel}</span>
                            <ArrowRight className="w-3 h-3 shrink-0" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* How Managed Production Works (2x2 Mobile -> 4-Col Desktop) */}
            {showSection("workflow") && (
              <section
                id="how-it-works"
                className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
              >
                <div className="max-w-2xl space-y-1.5">
                  <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                    <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                    <span>WORKFLOW</span>
                  </div>
                  <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                    From Brief to Approved Library
                  </h2>
                </div>
                <ol className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                  {[
                    [
                      "01",
                      "Set up workspace",
                      "Pick your Artist or Business track so identity, releases, and brand files stay separated.",
                    ],
                    [
                      "02",
                      "Use tools or brief",
                      "Customize self-serve resources or send a production brief to KeedoHub Studio.",
                    ],
                    [
                      "03",
                      "Production & QA",
                      "Studio directors craft your deliverables anchored to your verified Brand or Artist DNA.",
                    ],
                    [
                      "04",
                      "Approve & export",
                      "Review proofs in the Review Room, sign off, and keep clean masters in your Library.",
                    ],
                  ].map(([number, title, description]) => (
                    <li
                      key={number}
                      className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 sm:p-4 text-left flex flex-col justify-between"
                    >
                      <div>
                        <span className="font-mono text-xs font-bold text-[var(--accent-pill-text)]">
                          {number}
                        </span>
                        <h3 className="mt-1.5 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                          {title}
                        </h3>
                        <p className="mt-1 text-[11px] sm:text-xs leading-snug text-[var(--bento-muted)]">
                          {description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* Membership Grid */}
            {showSection("membership") && (
              <section
                id="membership"
                className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="max-w-2xl space-y-1.5">
                    <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                      <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                      <span>MEMBERSHIP</span>
                    </div>
                    <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                      Workspace Plans
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
                      Start free with core workspace organization. Upgrade for priority studio support and higher quotas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      user ? setActiveTab("membership") : openSignup(activeRole, "membership")
                    }
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-95 cursor-pointer self-start sm:self-auto"
                  >
                    <span>{user ? "Membership" : "Compare Plans"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {isLoading ? (
                  <MembershipGridSkeleton />
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-5">
                    {/* Free Plan */}
                    <div className="rounded-2xl p-3.5 sm:p-6 flex flex-col justify-between text-left space-y-3 border border-[var(--bento-border)] bg-[var(--bento-bg)]">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                            {freePlan.label}
                          </span>
                          <span className="font-mono text-[10px] font-bold text-[var(--bento-text)]">
                            {formatMonthlyPriceSummary(freePlan)}
                          </span>
                        </div>
                        <h3 className="font-['Space_Grotesk'] text-sm sm:text-xl font-bold text-[var(--bento-text)] leading-tight">
                          Free Workspace
                        </h3>
                        <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-2">
                          {freePlan.blurb}
                        </p>
                        <div className="pt-2 border-t border-[var(--bento-border)] space-y-1.5 text-[10.5px] sm:text-xs text-[var(--bento-muted)]">
                          <div className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                            <span>{formatStorageQuotaLabel(freePlan.storageMB)} library storage</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                            <span>{freePlan.productionRequests} requests · {freePlan.revisions} revisions</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                            <span>Curated release &amp; brand templates</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenWorkspace(activeRole)}
                        className="w-full min-h-10 py-2 px-3 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-xs font-bold text-[var(--bento-text)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span className="truncate">{user ? "Open Free" : "Start Free"}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>

                    {/* Pro Plan */}
                    <div className="rounded-2xl p-3.5 sm:p-6 flex flex-col justify-between text-left space-y-3 border border-[var(--accent-border)] bg-[var(--accent-light)]">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                            {proPlan.label}
                          </span>
                          <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)]">
                            {formatMonthlyPriceSummary(proPlan)}
                          </span>
                        </div>
                        <h3 className="font-['Space_Grotesk'] text-sm sm:text-xl font-bold text-[var(--bento-text)] leading-tight">
                          Pro Creative OS
                        </h3>
                        <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-2">
                          {proPlan.blurb}
                        </p>
                        <div className="pt-2 border-t border-[var(--accent-border)]/40 space-y-1.5 text-[10.5px] sm:text-xs text-[var(--bento-text)]">
                          <div className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-pill-text)]" />
                            <span>{formatStorageQuotaLabel(proPlan.storageMB)} library vault</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-pill-text)]" />
                            <span>{proPlan.productionRequests} requests · {proPlan.revisions} revisions</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-pill-text)]" />
                            <span>Priority studio &amp; full exports</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          user ? setActiveTab("membership") : openSignup(activeRole, "membership")
                        }
                        className="w-full min-h-10 py-2 px-3 rounded-xl bg-theme-accent hover:opacity-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition-opacity shadow-sm"
                      >
                        <span className="truncate">{user ? "Manage Pro" : "Go Pro"}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
