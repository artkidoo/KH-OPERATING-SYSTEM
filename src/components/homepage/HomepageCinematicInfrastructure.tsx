import React, { useMemo, useState } from "react";
import {
  ActiveTab,
  BillingCurrency,
  BillingInterval,
  HomepageSharedContentBundle,
  HomepageVariantConfig,
} from "../../types";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Disc3,
  FileText,
  Film,
  Fingerprint,
  Layers,
  Megaphone,
  Music2,
  Send,
  Sparkles,
} from "lucide-react";
import {
  formatHomepageCurrency,
  formatHomepagePlanPrice,
  hasNoticeBanner,
  navigateToJournalSlug,
  navigateToPortfolioSlug,
  resolveHomepageArtistPlans,
  resolveHomepageJournalCards,
  resolveHomepagePortfolioCards,
  resolveHomepageStudios,
  usePrefersReducedMotion,
} from "./HomepageSharedHelpers";
import { EditorialThumbnail } from "../culture/EditorialThumbnail";
import {
  HOMEPAGE_GRIDS,
  HomepageSectionIndicatorRail,
  HomepageSectionNavItem,
  StageStepIndicator,
} from "./HomepageGridSystem";

interface HomepageVariantProps {
  variantConfig: HomepageVariantConfig;
  sharedContent?: HomepageSharedContentBundle;
  setActiveTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
}

const STUDIO_ICON_MAP = {
  artwork: Fingerprint,
  brand_asset: Sparkles,
  motion: Film,
  document: FileText,
} as const;

const WORKFLOW_STEPS = [
  { step: "01", title: "Artist DNA & Brief", body: "Anchor sound and release identity." },
  { step: "02", title: "Studio Assignment", body: "Structured creative production QA." },
  { step: "03", title: "Preview & Revision", body: "Inspect proofs and request edits." },
  { step: "04", title: "Vault & Ship", body: "Approved files ready to ship." },
];

export const HomepageCinematicInfrastructure: React.FC<HomepageVariantProps> = ({
  variantConfig,
  sharedContent,
  setActiveTab,
  openBriefModal,
  openSignup,
}) => {
  const { user, workspaces, switchWorkspace } = useAuth();
  const activeRole = "artist" as const;
  const [stageIndex, setStageIndex] = useState(0);
  const [activeArchIdx, setActiveArchIdx] = useState(0);
  const [activeCapIdx, setActiveCapIdx] = useState(0);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [currency, setCurrency] = useState<BillingCurrency>("USD");
  const prefersReducedMotion = usePrefersReducedMotion();

  const shouldAnimate = !prefersReducedMotion;

  const portfolioCards = useMemo(
    () => resolveHomepagePortfolioCards(sharedContent?.portfolio, activeRole, 4),
    [sharedContent?.portfolio, activeRole]
  );

  const journalCards = useMemo(
    () => resolveHomepageJournalCards(sharedContent?.journalPosts, 3),
    [sharedContent?.journalPosts]
  );

  const studioCapabilities = useMemo(
    () => resolveHomepageStudios(sharedContent?.studios, activeRole),
    [sharedContent?.studios, activeRole]
  );

  const { proPlan, premierPlan, activationTiers } = useMemo(
    () =>
      resolveHomepageArtistPlans(
        sharedContent?.membershipPlans,
        sharedContent?.releaseActivationPackages
      ),
    [sharedContent?.membershipPlans, sharedContent?.releaseActivationPackages]
  );

  const activeStageItem =
    portfolioCards.length > 0 ? portfolioCards[stageIndex % portfolioCards.length] : null;

  const handleOpenWorkspace = (_identity: "artist" | "brand" = "artist") => {
    if (!user) {
      openSignup("artist");
      return;
    }
    const targetWs = workspaces.find((w) => w.identityType === "artist") || workspaces[0];
    if (targetWs) {
      switchWorkspace(targetWs.id);
    }
    setActiveTab("command-center");
  };

  const showSection = (id: HomepageVariantConfig["featuredSections"][number]) =>
    variantConfig.featuredSections.includes(id);

  const sectionNavItems = useMemo<HomepageSectionNavItem[]>(() => {
    const items: HomepageSectionNavItem[] = [];
    if (showSection("tracks")) items.push({ id: "artists", code: "01", label: "Tracks" });
    if (showSection("capabilities")) items.push({ id: "studio-matrix", code: "02", label: "Studio" });
    if (showSection("workflow")) items.push({ id: "shipping-pipeline", code: "03", label: "Pipeline" });
    if (showSection("membership")) items.push({ id: "membership", code: "04", label: "Plans" });
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantConfig.featuredSections]);

  const headline = /artists?.*business|brand/i.test(variantConfig.artistHeadline)
    ? "Turn every master release into a lasting visual campaign."
    : variantConfig.artistHeadline;
  const subheadline = variantConfig.artistSubheadline;
  const heroEyebrow = /artists?.*business|brand/i.test(variantConfig.heroEyebrow)
    ? "CREATIVE INFRASTRUCTURE FOR MUSIC ARTISTS"
    : variantConfig.heroEyebrow;

  const hasLivePortfolio = Boolean(
    sharedContent?.portfolio && sharedContent.portfolio.length > 0
  );

  const signalRedBorder =
    variantConfig.accentEmphasis === "signal_red"
      ? "border-[#FF1E1E]"
      : "border-[var(--accent-border)]";

  const visibleArchCaps = studioCapabilities.slice(0, 4);
  const selectedArchCap = visibleArchCaps[activeArchIdx % Math.max(1, visibleArchCaps.length)];

  return (
    <div
      data-homepage-variant="cinematic_infrastructure"
      className="relative overflow-x-clip pb-12 sm:pb-16 text-left"
    >
      <div className="space-y-7 sm:space-y-12">
        {/* Shared CMS Notice Banner */}
        {hasNoticeBanner(sharedContent) && (
          <div className="border-l-2 border-[#FF1E1E] bg-[var(--bento-card)] px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-mono text-[var(--bento-text)]">
            <span className="truncate">{sharedContent?.systemNoticeBanner?.text}</span>
            <span className="shrink-0 text-[10px] uppercase tracking-widest text-[#FF1E1E] font-bold">
              Notice
            </span>
          </div>
        )}

        {/* Widescreen Architectural Masthead */}
        <section
          className={`border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden ${
            shouldAnimate ? "kh-stage-reveal" : ""
          }`}
        >
          {/* Top Architectural Header */}
          <div className="px-4 sm:px-7 py-2.5 sm:py-3 border-b border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-5 sm:w-6 h-[2px] bg-[#FF1E1E] shrink-0" />
              <span className="font-mono text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--bento-muted)] truncate">
                {heroEyebrow}
              </span>
            </div>

            <div className="font-mono text-[9px] sm:text-[10px] uppercase tracking-wider font-bold text-[#FF1E1E]">
              RELEASE &amp; PROMO OS
            </div>
          </div>

          {/* 12-Col Asymmetric Cinema Stage Hero */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Architectural Column (6 cols) */}
            <div className="lg:col-span-6 p-4 sm:p-8 lg:p-10 flex flex-col justify-between gap-5 sm:gap-6 border-b lg:border-b-0 lg:border-r border-[var(--bento-border)]">
              <div className="space-y-4 sm:space-y-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
                  ARTIST RELEASE &amp; PROMO INFRASTRUCTURE
                </div>

                <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-[var(--bento-text)] leading-[1.06]">
                  {headline}
                </h1>

                <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-xl">
                  {subheadline}
                </p>
              </div>

              <div className="space-y-4 sm:space-y-5">
                <div className={HOMEPAGE_GRIDS.ctaGrid}>
                  <button
                    id="hero-primary-cta-btn"
                    type="button"
                    onClick={() => handleOpenWorkspace("artist")}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 bg-[#FF1E1E] px-3.5 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#DC1414] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className="truncate">
                      {user
                        ? "Open Workspace"
                        : variantConfig.primaryCtaLabel || "Open Workspace"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  </button>

                  <button
                    id="hero-request-brief-btn"
                    type="button"
                    onClick={() => openBriefModal("artist")}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--bento-text)] hover:border-[#FF1E1E] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0" />
                    <span className="truncate">{variantConfig.secondaryCtaLabel || "Start Release Brief"}</span>
                  </button>
                </div>

                <div className="pt-3.5 border-t border-[var(--bento-border)] grid grid-cols-3 gap-2 font-mono text-[9px] sm:text-[11px] text-[var(--bento-muted)]">
                  <span className="truncate">01 · Managed Studio</span>
                  <span className="truncate text-center">02 · Master Vaults</span>
                  <span className="truncate text-right">03 · Delivery QA</span>
                </div>
              </div>
            </div>

            {/* Right Cinema Stage Viewport (6 cols) */}
            <div className="lg:col-span-6 bg-[#0B0B0B] text-white p-4 sm:p-7 flex flex-col justify-between gap-3.5 sm:gap-4 relative">
              {activeStageItem ? (
                <>
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
                    <span>PRODUCTION STAGE</span>
                    <div className="flex items-center gap-2">
                      <StageStepIndicator
                        total={portfolioCards.length}
                        current={stageIndex}
                        onSelect={setStageIndex}
                        ariaLabel="Production stage selector"
                        darkSurface
                      />
                      {portfolioCards.length > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setStageIndex((prev) => (prev - 1 + portfolioCards.length) % portfolioCards.length)
                            }
                            aria-label="Previous stage work"
                            className="w-7 h-7 border border-white/15 flex items-center justify-center hover:border-[#FF1E1E] cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setStageIndex((prev) => (prev + 1) % portfolioCards.length)}
                            aria-label="Next stage work"
                            className="w-7 h-7 border border-white/15 flex items-center justify-center hover:border-[#FF1E1E] cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    onClick={() => navigateToPortfolioSlug(activeStageItem.slug, setActiveTab)}
                    className="group relative aspect-[16/10] w-full overflow-hidden border border-white/15 bg-black cursor-pointer"
                  >
                    <img
                      src={activeStageItem.image}
                      alt={activeStageItem.alt}
                      className={`h-full w-full object-cover ${
                        shouldAnimate
                          ? "transition-transform duration-500 group-hover:scale-[1.03]"
                          : ""
                      }`}
                    />
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 w-full h-full opacity-45"
                    >
                      <polyline points="2,10 2,2 10,2" fill="none" stroke="var(--accent-color)" strokeWidth="0.6" />
                      <polyline points="90,2 98,2 98,10" fill="none" stroke="var(--accent-color)" strokeWidth="0.6" />
                      <polyline points="2,90 2,98 10,98" fill="none" stroke="var(--accent-color)" strokeWidth="0.6" />
                      <polyline points="90,98 98,98 98,90" fill="none" stroke="var(--accent-color)" strokeWidth="0.6" />
                    </svg>

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3 sm:p-4 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[9px] sm:text-[10px] uppercase tracking-wider text-[#FF1E1E] truncate">
                          {activeStageItem.tag}
                        </div>
                        <div className="font-['Space_Grotesk'] text-sm sm:text-lg font-bold text-white truncate">
                          {activeStageItem.title}
                        </div>
                      </div>
                      <span className="shrink-0 w-8 h-8 border border-white/25 flex items-center justify-center group-hover:border-[#FF1E1E] group-hover:bg-[#FF1E1E] transition-colors">
                        <ArrowUpRight className="w-4 h-4 text-white" />
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {portfolioCards.map((item, idx) => {
                      const active = idx === stageIndex % portfolioCards.length;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setStageIndex(idx)}
                          className={`text-left p-2 border transition-colors cursor-pointer min-w-0 ${
                            active
                              ? "border-[#FF1E1E] bg-white/10"
                              : "border-white/10 bg-white/[0.03] hover:border-white/30"
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-[9px] text-zinc-400 uppercase">
                            <span>0{idx + 1}</span>
                            {active && <span className="w-3 h-0.5 bg-[#FF1E1E]" aria-hidden="true" />}
                          </div>
                          <div className="text-[11px] font-semibold text-white truncate mt-0.5">
                            {item.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
                    <span>STUDIO ARCHITECTURE</span>
                    <StageStepIndicator
                      total={visibleArchCaps.length}
                      current={activeArchIdx}
                      onSelect={setActiveArchIdx}
                      ariaLabel="Studio architecture step"
                      darkSurface
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 flex-1">
                    {visibleArchCaps.map((cap, idx) => {
                      const CapIcon =
                        STUDIO_ICON_MAP[cap.studio as keyof typeof STUDIO_ICON_MAP] || Layers;
                      const active = idx === activeArchIdx % Math.max(1, visibleArchCaps.length);
                      return (
                        <button
                          key={cap.studio}
                          type="button"
                          onClick={() => setActiveArchIdx(idx)}
                          className={`border p-3.5 sm:p-4 flex flex-col justify-between gap-3 text-left transition-colors cursor-pointer min-w-0 ${
                            active
                              ? "border-[#FF1E1E] bg-white/10"
                              : "border-white/15 bg-white/[0.03] hover:border-white/35"
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <CapIcon className="w-4 h-4 text-[#FF1E1E] shrink-0" />
                            <span className="font-mono text-[10px] text-[#FF1E1E] font-bold tabular-nums">
                              0{idx + 1}
                            </span>
                          </div>
                          <div className="space-y-1.5 w-full">
                            <div className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-white leading-snug">
                              {cap.label}
                            </div>
                            <span
                              aria-hidden="true"
                              className={`block h-0.5 transition-all ${
                                active ? "w-full bg-[#FF1E1E]" : "w-6 bg-white/20"
                              }`}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2 font-mono text-[10px] text-zinc-400">
                    <span className="truncate">{selectedArchCap?.description || "MANAGED CREATIVE PRODUCTION"}</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("resources")}
                      className="text-white hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer font-bold shrink-0"
                    >
                      <span>PATHWAYS</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Interactive Section Index & Scroll Indicator Rail */}
        <HomepageSectionIndicatorRail items={sectionNavItems} variant="cinematic" />

        {/* Dual Architectural Track Dossiers — forced 2-col on mobile */}
        {showSection("tracks") && (
          <section className="grid grid-cols-2 gap-2.5 sm:gap-6">
            <article
              id="artists"
              className={`border ${activeRole === "artist" ? signalRedBorder : "border-[var(--bento-border)]"} bg-[var(--bento-card)] p-3 sm:p-8 flex flex-col justify-between gap-3.5 sm:gap-5 min-w-0`}
            >
              <div className="space-y-2.5 sm:space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2 sm:pb-3 gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Music2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF1E1E] shrink-0" />
                    <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] text-[#FF1E1E] truncate">
                      01 · Releases
                    </span>
                  </div>
                  <span className="hidden sm:inline font-mono text-[10px] text-[var(--bento-muted)]">RELEASE INFRASTRUCTURE</span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-sm sm:text-2xl font-bold text-[var(--bento-text)] leading-snug">
                  Identity, artwork &amp; campaign rollouts.
                </h2>
                <p className="hidden sm:block text-xs sm:text-sm text-[var(--bento-muted)]">
                  Masters, covers, Canvas loops, and press kits together.
                </p>
                <ul className="space-y-1.5 sm:grid sm:grid-cols-2 sm:gap-2 sm:space-y-0 text-[11px] sm:text-xs text-[var(--bento-text)]">
                  {[
                    "3000×3000 DSP Cover",
                    "Canvas & Social Rollouts",
                    "EPKs & Press Dossiers",
                    "Split Sheet Readiness",
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-1.5">
                      <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span className="leading-snug">{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace("artist")}
                  className="w-full sm:w-auto inline-flex min-h-[40px] items-center justify-center gap-1.5 border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 sm:px-4 py-2 text-[11px] sm:text-xs font-bold text-[var(--bento-text)] hover:border-[#FF1E1E] transition-colors cursor-pointer"
                >
                  <span className="truncate">{user ? "Workspace" : "Start Release"}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0" />
                </button>
              </div>
            </article>

            <article
              id="post-release-momentum"
              className="border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 sm:p-8 flex flex-col justify-between gap-3.5 sm:gap-5 min-w-0"
            >
              <div className="space-y-2.5 sm:space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2 sm:pb-3 gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Megaphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF1E1E] shrink-0" />
                    <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] text-[#FF1E1E] truncate">
                      02 · Momentum
                    </span>
                  </div>
                  <span className="hidden sm:inline font-mono text-[10px] text-[var(--bento-muted)]">AFTER DISTRIBUTION</span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-sm sm:text-2xl font-bold text-[var(--bento-text)] leading-snug">
                  Consistent promo visuals &amp; press hooks.
                </h2>
                <p className="hidden sm:block text-xs sm:text-sm text-[var(--bento-muted)]">
                  Keep tracks circulating with promo hooks and clips.
                </p>
                <ul className="space-y-1.5 sm:grid sm:grid-cols-2 sm:gap-2 sm:space-y-0 text-[11px] sm:text-xs text-[var(--bento-text)]">
                  {[
                    "Post-Drop Content",
                    "Lyric Clips & Cuts",
                    "Public Artist Pages",
                    "Dedicated Studio QA",
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-1.5">
                      <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span className="leading-snug">{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setActiveTab("for-artists")}
                  className="w-full sm:w-auto inline-flex min-h-[40px] items-center justify-center gap-1.5 border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 sm:px-4 py-2 text-[11px] sm:text-xs font-bold text-[var(--bento-text)] hover:border-[#FF1E1E] transition-colors cursor-pointer"
                >
                  <span className="truncate">Artist Workflow</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0" />
                </button>
              </div>
            </article>
          </section>
        )}

        {/* Live Studio Capabilities Ledger — interactive 2x2 mobile / 4-col desktop matrix */}
        {showSection("capabilities") && (
          <section id="studio-matrix" className="border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden">
            <div className="px-4 sm:px-7 py-3.5 sm:py-4 border-b border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
                  Studio Capabilities Matrix
                </div>
                <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)] mt-0.5">
                  Structured Production Departments
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("resources")}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] sm:text-xs font-bold text-[var(--bento-text)] hover:text-[#FF1E1E] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#FF1E1E]" />
                <span>Resource Pathways</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--bento-border)]">
              {studioCapabilities.slice(0, 4).map((cap, idx) => {
                const CapIcon =
                  STUDIO_ICON_MAP[cap.studio as keyof typeof STUDIO_ICON_MAP] || Layers;
                const active = activeCapIdx === idx;
                return (
                  <button
                    key={cap.studio}
                    type="button"
                    onClick={() => setActiveCapIdx(idx)}
                    className={`p-3.5 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4 text-left transition-colors cursor-pointer min-w-0 ${
                      active
                        ? "bg-[var(--bento-elevated)]"
                        : "bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <CapIcon className="w-4 h-4 sm:w-5 sm:h-5 text-[#FF1E1E]" />
                      <span className="font-mono text-[9px] sm:text-[10px] font-bold text-[#FF1E1E] tabular-nums">
                        DEPT 0{idx + 1}
                      </span>
                    </div>
                    <div className="space-y-2 w-full">
                      <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                        {cap.label}
                      </h3>
                      <span
                        aria-hidden="true"
                        className={`block h-0.5 transition-all ${
                          active ? "w-full bg-[#FF1E1E]" : "w-6 bg-[var(--bento-border)]"
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Widescreen Portfolio Spotlight + 2-col Mobile Stack */}
        {showSection("portfolio") && hasLivePortfolio && portfolioCards.length > 0 && (
          <section id="studio-specimens" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  Client-Approved Archive
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)] mt-0.5">
                  Selected Client Production Work
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("portfolio")}
                className="inline-flex items-center gap-1.5 border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[#FF1E1E] transition-colors cursor-pointer"
              >
                <span>Full Archive</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FF1E1E]" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
              {portfolioCards[0] && (
                <article
                  onClick={() => navigateToPortfolioSlug(portfolioCards[0].slug, setActiveTab)}
                  className="lg:col-span-7 group cursor-pointer border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between hover:border-[#FF1E1E] transition-colors"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-black border-b border-[var(--bento-border)] relative">
                    <img
                      src={portfolioCards[0].image}
                      alt={portfolioCards[0].alt}
                      className={`h-full w-full object-cover ${
                        shouldAnimate
                          ? "transition-transform duration-500 group-hover:scale-[1.02]"
                          : ""
                      }`}
                    />
                    <span className="absolute top-2.5 left-2.5 bg-black/80 text-white font-mono text-[9px] font-bold px-2 py-0.5">
                      01
                    </span>
                  </div>
                  <div className="p-4 sm:p-6 space-y-1.5">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF1E1E]">
                      {portfolioCards[0].tag}
                    </div>
                    <h3 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)]">
                      {portfolioCards[0].title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--bento-muted)] line-clamp-2">
                      {portfolioCards[0].subtitle}
                    </p>
                  </div>
                </article>
              )}

              <div className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-2.5 sm:gap-3">
                {portfolioCards.slice(1, 4).map((card, idx) => (
                  <article
                    key={card.id}
                    onClick={() => navigateToPortfolioSlug(card.slug, setActiveTab)}
                    className="group cursor-pointer border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 sm:p-3.5 flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-4 hover:border-[#FF1E1E] transition-colors min-w-0"
                  >
                    <div className="w-full lg:w-28 aspect-[4/3] shrink-0 overflow-hidden bg-black border border-[var(--bento-border)] relative">
                      <img
                        src={card.image}
                        alt={card.alt}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1.5 left-1.5 bg-black/80 text-white font-mono text-[8px] font-bold px-1.5 py-0.5">
                        0{idx + 2}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#FF1E1E] truncate">
                        {card.tag}
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
                        {card.title}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-1 sm:line-clamp-2">
                        {card.subtitle}
                      </p>
                    </div>
                    <ArrowRight className="hidden lg:block w-4 h-4 text-[var(--bento-muted)] group-hover:text-[#FF1E1E] shrink-0" />
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Production Pipeline Workflow — forced 2x2 mobile / 4-col desktop + progress indicator */}
        {showSection("workflow") && (
          <section id="shipping-pipeline" className="bg-[#0B0B0B] text-white border border-white/15 p-4 sm:p-8 space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  Operational Workflow
                </div>
                <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-white mt-0.5">
                  How Every Project Ships Inside KeedoHub
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <StageStepIndicator
                  total={WORKFLOW_STEPS.length}
                  current={activeWorkflowIdx}
                  onSelect={setActiveWorkflowIdx}
                  ariaLabel="Workflow stage progress"
                  darkSurface
                />
                <Disc3 className="hidden sm:block w-5 h-5 text-[#FF1E1E]" />
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {WORKFLOW_STEPS.map((s, idx) => {
                const active = idx === activeWorkflowIdx;
                const passed = idx <= activeWorkflowIdx;
                return (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setActiveWorkflowIdx(idx)}
                    className={`border-t-2 pt-3 text-left space-y-1 cursor-pointer transition-colors ${
                      active
                        ? "border-[#FF1E1E]"
                        : passed
                        ? "border-white/50"
                        : "border-white/15 hover:border-white/35"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-xs font-bold">
                      <span className={active ? "text-[#FF1E1E]" : "text-zinc-400"}>{s.step}</span>
                      {active && <span className="text-[9px] uppercase tracking-wider text-[#FF1E1E]">Active</span>}
                    </div>
                    <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white">{s.title}</div>
                    <p className="text-[11px] sm:text-xs text-zinc-400 leading-snug">{s.body}</p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Journal Dispatches Shelf */}
        {showSection("journal") && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  KeedoHub Intelligence Journal
                </div>
                <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)] mt-0.5">
                  Field Notes on Creative Systems &amp; Culture
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("journal")}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[var(--bento-text)] hover:text-[#FF1E1E] cursor-pointer"
              >
                <span>All Dispatches</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FF1E1E]" />
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
              {journalCards.map((article, idx) => (
                <article
                  key={article.id}
                  onClick={() => navigateToJournalSlug(article.slug, setActiveTab)}
                  className="group cursor-pointer border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between hover:border-[#FF1E1E] transition-colors min-w-0"
                >
                  <div>
                    <div className="border-b border-[var(--bento-border)] overflow-hidden relative">
                      <EditorialThumbnail
                        article={article}
                        aspectClassName="aspect-[16/10]"
                        imgClassName="transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                      />
                      <span className="absolute top-2 left-2 bg-black/80 text-white font-mono text-[9px] font-bold px-1.5 py-0.5 tabular-nums">
                        0{idx + 1}
                      </span>
                    </div>
                    <div className="p-2.5 sm:p-5 space-y-1 sm:space-y-1.5">
                      <div className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#FF1E1E] tabular-nums truncate">
                        {article.pillarLabel} · {article.readTime}
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] group-hover:text-[#FF1E1E] transition-colors line-clamp-2">
                        {article.title}
                      </h3>
                    </div>
                  </div>
                  <div className="px-2.5 sm:px-5 py-2 sm:py-3.5 border-t border-[var(--bento-border)] flex items-center justify-between font-mono text-[9px] sm:text-[10px] text-[var(--bento-muted)]">
                    <span className="truncate">{article.publishedAt}</span>
                    <span className="text-[var(--bento-text)] font-bold shrink-0">Open →</span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Membership Infrastructure Allocation Matrix */}
        {showSection("membership") && (
          <section id="membership" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  Membership Allocation · Artist Plans
                </div>
                <h2 className="font-['Space_Grotesk'] text-lg sm:text-2xl font-bold text-[var(--bento-text)] mt-0.5">
                  Artist Pro &amp; Premier Membership
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <div className="grid grid-cols-2 sm:inline-flex border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-0.5 font-mono text-[10px]">
                  {(["monthly", "annual"] as const).map((intv) => (
                    <button
                      key={intv}
                      type="button"
                      onClick={() => setBillingInterval(intv)}
                      className={`px-2 py-1.5 uppercase font-bold cursor-pointer ${
                        billingInterval === intv
                          ? "bg-[var(--bento-card)] text-[var(--bento-text)]"
                          : "text-[var(--bento-muted)]"
                      }`}
                    >
                      {intv}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:inline-flex border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-0.5 font-mono text-[10px]">
                  {(["USD", "NGN"] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`px-2 py-1.5 uppercase font-bold cursor-pointer ${
                        currency === cur
                          ? "bg-[var(--bento-card)] text-[var(--bento-text)]"
                          : "text-[var(--bento-muted)]"
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-5">
              {[proPlan, premierPlan].map((plan, idx) => {
                const isPremier = plan.plan === "artist_premier" || plan.tier === "premier";
                return (
                  <div
                    key={plan.plan}
                    className={`border flex flex-col justify-between min-w-0 overflow-hidden ${
                      isPremier
                        ? "bg-[#0B0B0B] text-white border-[#FF1E1E]"
                        : "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-text)]"
                    }`}
                  >
                    <div aria-hidden="true" className={`h-1 w-full ${isPremier ? "bg-[#FF1E1E]" : "bg-[var(--bento-border)]"}`} />
                    <div className="p-3 sm:p-7 flex-1 flex flex-col justify-between gap-4 min-w-0">
                      <div className="space-y-2.5 sm:space-y-3 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
                          <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF1E1E] truncate">
                            0{idx + 1} · {isPremier ? "PREMIER" : "CORE OS"}
                          </span>
                          <span className="font-mono text-sm sm:text-base font-bold tabular-nums">
                            {formatHomepagePlanPrice(plan, currency, billingInterval)}
                            {billingInterval === "annual" ? "/yr" : "/mo"}
                          </span>
                        </div>
                        <h3 className="font-['Space_Grotesk'] text-sm sm:text-xl font-bold truncate">
                          {plan.label}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2 pt-2.5 border-t border-current/15 font-mono text-[10px] sm:text-[11px]">
                          <div className="flex sm:block items-center justify-between gap-1">
                            <div className="text-[9px] opacity-70 uppercase">Kits</div>
                            <div className="font-bold text-emerald-500 tabular-nums">{isPremier ? "50% off" : "25% off"}</div>
                          </div>
                          <div className="flex sm:block items-center justify-between gap-1">
                            <div className="text-[9px] opacity-70 uppercase">Briefs</div>
                            <div className="font-bold tabular-nums">{plan.productionRequests}/mo</div>
                          </div>
                          <div className="flex sm:block items-center justify-between gap-1">
                            <div className="text-[9px] opacity-70 uppercase">Revisions</div>
                            <div className="font-bold tabular-nums">{plan.revisions}x</div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openSignup(activeRole, "membership")}
                        className={`w-full min-h-[42px] font-bold text-[11px] sm:text-xs px-2.5 sm:px-4 py-2 flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          isPremier
                            ? "bg-[#FF1E1E] text-white hover:bg-[#DC1414]"
                            : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[#FF1E1E]"
                        }`}
                      >
                        <span className="truncate">Choose {plan.label}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 sm:p-5 space-y-3">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF1E1E]">
                Pay-Per-Release Campaign Kits · Pro 25% off · Premier 50% off
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                {activationTiers.map((pkgItem, idx) => {
                  const listFee = currency === "NGN" ? pkgItem.priceNGN : pkgItem.priceUSD;
                  const proFee = currency === "NGN" ? Math.round(listFee * 0.75) : Math.round(listFee * 0.75 * 100) / 100;
                  const premierFee = currency === "NGN" ? Math.round(listFee * 0.5) : Math.round(listFee * 0.5 * 100) / 100;
                  return (
                    <div
                      key={pkgItem.key}
                      className="border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2.5 sm:p-3 space-y-1 min-w-0"
                    >
                      <div className="flex items-center justify-between font-mono text-[9px] sm:text-[10px] text-[var(--bento-subtle)] uppercase">
                        <span className="truncate">{pkgItem.trackRangeLabel}</span>
                        <span className="text-[#FF1E1E] font-bold tabular-nums shrink-0">0{idx + 1}</span>
                      </div>
                      <div className="font-['Space_Grotesk'] text-xs font-bold text-[var(--bento-text)] truncate">
                        {pkgItem.label}
                      </div>
                      <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] tabular-nums">
                        {pkgItem.isFromPrice ? "From " : ""}
                        {formatHomepageCurrency(listFee, currency)}
                      </div>
                      <div className="font-mono text-[9px] sm:text-[10px] text-[var(--bento-muted)] tabular-nums truncate">
                        Pro {formatHomepageCurrency(proFee, currency)} · Premier {formatHomepageCurrency(premierFee, currency)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
