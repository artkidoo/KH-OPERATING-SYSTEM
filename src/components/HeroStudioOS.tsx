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
import heroCreativeVector from "../assets/images/hero_creative_vector.png";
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
  const [heroVectorError, setHeroVectorError] = useState(false);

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

        {/* Creativity Mode Hero Ads Banner (Compact Horizontal Strip + Transparent Vector) */}
        <section
          aria-label="KeedoHub Creativity Mode Showcase"
          className="relative overflow-hidden rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-3 sm:px-6 sm:py-3.5"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-3 md:gap-4">
            {/* Left Copy & Action */}
            <div className="md:col-span-6 lg:col-span-5 text-left space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span className="truncate">
                  {variantConfig?.heroEyebrow || "KEEDOHUB STUDIO OS"}
                </span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)] shrink-0">Creativity Mode</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <p className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug max-w-md">
                  {activeRole === "artist"
                    ? "Sketch your next release cover, rollout kit, and press sheet."
                    : "Compose campaigns, brand identity kits, and executive decks."}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("resources")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <span>Explore Studio</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>

            {/* Right Transparent PNG Hand + Pen + Keyboard Animation Stage */}
            <div className="md:col-span-6 lg:col-span-7 relative flex items-center justify-center md:justify-end min-h-[84px] sm:min-h-[108px]">
              {/* Subtle studio spotlight + animated creative pen stroke & keystroke pulse */}
              <div
                aria-hidden="true"
                className="kh-banner-spotlight pointer-events-none absolute inset-y-0 right-0 w-full md:w-[92%] rounded-xl opacity-80 dark:opacity-100"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 360 90"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-65"
                fill="none"
              >
                <path
                  d="M12 68 C 58 20, 128 84, 184 36"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  className="kh-pen-trace text-[var(--accent-pill-text)]"
                />
                <rect x="242" y="12" width="12" height="7" rx="2" className="kh-key-tap fill-[var(--accent-pill-text)]" />
                <rect x="258" y="12" width="12" height="7" rx="2" className="kh-key-tap kh-key-tap-delay-1 fill-[var(--bento-muted)]" />
                <rect x="274" y="12" width="22" height="7" rx="2" className="kh-key-tap kh-key-tap-delay-2 fill-[var(--accent-pill-text)]" />
              </svg>

              {!heroVectorError ? (
                <img
                  src={heroCreativeVector}
                  alt="Creative hand sketching with stylus pen beside a mechanical studio keyboard"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroVectorError(true)}
                  className="kh-hero-vector-float relative z-10 h-20 sm:h-24 lg:h-28 w-auto max-w-full object-contain select-none bg-transparent dark:drop-shadow-[0_1px_1px_rgba(255,255,255,0.22)]"
                />
              ) : (
                <div className="relative z-10 flex items-center gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2.5 text-xs font-mono text-[var(--bento-muted)]">
                  <span>Creativity Mode · Pen &amp; Keyboard Studio</span>
                </div>
              )}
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

          {/* Right Stage: Creative Studio Matrix Visual (Swiss-Lagos Dark Card) */}
          <div className="lg:col-span-5 dark-surface-preserve rounded-2xl sm:rounded-3xl border border-white/10 bg-[#0B0C10] text-white p-4 sm:p-6 flex flex-col justify-between gap-4 relative overflow-hidden">
            {/* Clean architectural top index */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF3B3B]">
                  {currentRole.stageCode}
                </div>
                <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-white mt-0.5">
                  {currentRole.stageFocus}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("resources")}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] font-semibold text-zinc-200 hover:border-[#FF3B3B] transition-colors cursor-pointer shrink-0"
              >
                <span>Pathways</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            {/* 2x2 Interactive Creative OS Matrix */}
            <div className="grid grid-cols-2 gap-2.5 flex-1">
              {currentRole.stageTiles.map((tile) => (
                <div
                  key={tile.code}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:p-3.5 flex flex-col justify-between gap-2 hover:border-white/25 transition-colors"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                    <span className="text-[#FF3B3B] font-bold">{tile.code}</span>
                    <Sparkles className="w-3 h-3 text-zinc-500" />
                  </div>
                  <div>
                    <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white leading-snug">
                      {tile.title}
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      {tile.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Architectural Footer */}
            <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2 font-mono text-[10px] text-zinc-400">
              <span>Brief → QA Review → Vault</span>
              <button
                type="button"
                onClick={() => handleOpenWorkspace(activeRole)}
                className="text-white hover:text-[#FF3B3B] font-bold inline-flex items-center gap-1 cursor-pointer"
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
