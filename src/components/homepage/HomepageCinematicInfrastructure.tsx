import React, { useMemo, useState } from "react";
import {
  ActiveTab,
  HomepageSharedContentBundle,
  HomepageVariantConfig,
} from "../../types";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Disc3,
  Layers,
  Music2,
  Send,
} from "lucide-react";
import {
  formatMonthlyPriceSummary,
  formatStorageQuotaLabel,
  hasNoticeBanner,
  navigateToJournalSlug,
  navigateToPortfolioSlug,
  resolveHomepageJournalCards,
  resolveHomepagePlanPair,
  resolveHomepagePortfolioCards,
  resolveHomepageStudios,
  usePrefersReducedMotion,
} from "./HomepageSharedHelpers";
import { EditorialThumbnail } from "../culture/EditorialThumbnail";

interface HomepageVariantProps {
  variantConfig: HomepageVariantConfig;
  sharedContent?: HomepageSharedContentBundle;
  setActiveTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
}

export const HomepageCinematicInfrastructure: React.FC<HomepageVariantProps> = ({
  variantConfig,
  sharedContent,
  setActiveTab,
  openBriefModal,
  openSignup,
}) => {
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();
  const [activeRole, setActiveRole] = useState<"artist" | "brand">("artist");
  const [stageIndex, setStageIndex] = useState(0);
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

  const { freePlan, proPlan } = useMemo(
    () => resolveHomepagePlanPair(sharedContent?.membershipPlans, activeRole),
    [sharedContent?.membershipPlans, activeRole]
  );

  const activeStageItem =
    portfolioCards.length > 0 ? portfolioCards[stageIndex % portfolioCards.length] : null;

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

  const showSection = (id: HomepageVariantConfig["featuredSections"][number]) =>
    variantConfig.featuredSections.includes(id);

  const headline =
    activeRole === "artist"
      ? variantConfig.artistHeadline
      : variantConfig.brandHeadline;
  const subheadline =
    activeRole === "artist"
      ? variantConfig.artistSubheadline
      : variantConfig.brandSubheadline;

  const hasLivePortfolio = Boolean(
    sharedContent?.portfolio && sharedContent.portfolio.length > 0
  );

  const signalRedBorder =
    variantConfig.accentEmphasis === "signal_red"
      ? "border-[#FF1E1E]"
      : "border-[var(--accent-border)]";

  return (
    <div
      data-homepage-variant="cinematic_infrastructure"
      className="relative overflow-x-clip pb-12 sm:pb-16 text-left"
    >
      <div className="space-y-8 sm:space-y-12">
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
          {/* Top Architectural Telemetry Header */}
          <div className="px-4 sm:px-7 py-3 border-b border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-6 h-[2px] bg-[#991B1B] shrink-0" />
              <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--bento-muted)] truncate">
                {variantConfig.heroEyebrow}
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px]">
              {(["artist", "brand"] as const).map((role) => {
                const selected = activeRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setActiveRole(role);
                      setStageIndex(0);
                    }}
                    className={`px-3 py-1.5 transition-colors cursor-pointer uppercase tracking-wider font-bold border ${
                      selected
                        ? "bg-[#991B1B] text-white border-[#991B1B]"
                        : "bg-transparent text-[var(--bento-muted)] border-[var(--bento-border)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {role === "artist" ? "For Artists" : "For Businesses"}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 12-Col Asymmetric Cinema Stage Hero */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Architectural Column (6 cols) */}
            <div className="lg:col-span-6 p-5 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-[var(--bento-border)]">
              <div className="space-y-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#991B1B] font-bold">
                  {activeRole === "artist"
                    ? "TRACK 01 · ARTIST RELEASE SYSTEM"
                    : "TRACK 02 · BUSINESS CREATIVE SYSTEM"}
                </div>

                <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-[var(--bento-text)] leading-[1.06]">
                  {headline}
                </h1>

                <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-xl">
                  {subheadline}
                </p>
              </div>

              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    id="hero-primary-cta-btn"
                    type="button"
                    onClick={() => handleOpenWorkspace(activeRole)}
                    className="inline-flex min-h-11 items-center gap-2 bg-[#991B1B] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#e01818] transition-colors cursor-pointer"
                  >
                    <span>
                      {user
                        ? "Open workspace"
                        : variantConfig.primaryCtaLabel ||
                          (activeRole === "artist"
                            ? "Enter Artist Workspace"
                            : "Enter Business Workspace")}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    id="hero-request-brief-btn"
                    type="button"
                    onClick={() => openBriefModal(activeRole)}
                    className="inline-flex min-h-11 items-center gap-2 border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--bento-text)] hover:border-[#991B1B] transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-[#991B1B]" />
                    <span>{variantConfig.secondaryCtaLabel || "Commission Production"}</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-[var(--bento-border)] flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] sm:text-[11px] text-[var(--bento-muted)]">
                  <span>Managed Creative Production</span>
                  <span aria-hidden="true">·</span>
                  <span>Structured Brand &amp; Release Vaults</span>
                  <span aria-hidden="true">·</span>
                  <span>Dedicated Studio QA</span>
                </div>
              </div>
            </div>

            {/* Right Cinema Stage Viewport (6 cols) */}
            <div className="lg:col-span-6 dark-surface-preserve bg-[#08080A] text-white p-5 sm:p-7 flex flex-col justify-between gap-4 relative">
              {activeStageItem ? (
                <>
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
                    <span>PRODUCTION STAGE · 0{(stageIndex % portfolioCards.length) + 1}</span>
                    <span className="text-[#991B1B] font-bold">{activeStageItem.badgeText}</span>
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

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-4 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#991B1B]">
                          {activeStageItem.tag}
                        </div>
                        <div className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-white truncate">
                          {activeStageItem.title}
                        </div>
                      </div>
                      <span className="shrink-0 w-8 h-8 border border-white/25 flex items-center justify-center group-hover:border-[#991B1B] group-hover:bg-[#991B1B] transition-colors">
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
                          className={`text-left p-2 border transition-colors cursor-pointer ${
                            active
                              ? "border-[#991B1B] bg-white/10"
                              : "border-white/10 bg-white/[0.03] hover:border-white/30"
                          }`}
                        >
                          <div className="font-mono text-[9px] text-zinc-400 uppercase">
                            0{idx + 1} · {item.track === "artist" ? "Artist" : "Brand"}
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
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
                    <span>STUDIO SYSTEM ARCHITECTURE</span>
                    <span className="text-[#991B1B] font-bold">
                      {activeRole === "artist" ? "ARTIST OS" : "BRAND OS"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 flex-1">
                    {studioCapabilities.slice(0, 4).map((cap, idx) => (
                      <div
                        key={cap.studio}
                        className="border border-white/15 bg-white/[0.03] p-4 flex flex-col justify-between gap-2"
                      >
                        <div className="font-mono text-[10px] text-[#991B1B] font-bold">
                          0{idx + 1} · {cap.studio.replace("_", " ").toUpperCase()}
                        </div>
                        <div>
                          <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-white">
                            {cap.label}
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                            {cap.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-white/15 flex items-center justify-between font-mono text-[10px] text-zinc-400">
                    <span>MANAGED CREATIVE PRODUCTION</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("resources")}
                      className="text-white hover:text-[#991B1B] inline-flex items-center gap-1 cursor-pointer font-bold"
                    >
                      <span>EXPLORE PATHWAYS</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Dual Architectural Track Dossiers */}
        {showSection("tracks") && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            <article
              id="artists"
              className={`border ${activeRole === "artist" ? signalRedBorder : "border-[var(--bento-border)]"} bg-[var(--bento-card)] p-6 sm:p-8 flex flex-col justify-between gap-5`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
                  <div className="flex items-center gap-2.5">
                    <Music2 className="w-4 h-4 text-[#991B1B]" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                      01 · For Artists &amp; Labels
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--bento-muted)]">RELEASE INFRASTRUCTURE</span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
                  Release-ready identity, artwork &amp; campaign rollouts.
                </h2>
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                  Organize masters, lyrics, split terms, DSP artwork specs, Spotify Canvas loops, and electronic press kits inside one release command center.
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[var(--bento-text)]">
                  {[
                    "3000×3000 DSP Cover Direction",
                    "Canvas & Social Rollout Suites",
                    "EPKs & Press Dossiers",
                    "Split Sheet & Catalog Readiness",
                  ].map((pt) => (
                    <li key={pt} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace("artist")}
                  className="inline-flex items-center gap-2 border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[#991B1B] transition-colors cursor-pointer"
                >
                  <span>{user ? "Open Artist Workspace" : "Launch Artist Workspace"}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#991B1B]" />
                </button>
              </div>
            </article>

            <article
              id="businesses"
              className={`border ${activeRole === "brand" ? signalRedBorder : "border-[var(--bento-border)]"} bg-[var(--bento-card)] p-6 sm:p-8 flex flex-col justify-between gap-5`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
                  <div className="flex items-center gap-2.5">
                    <Building2 className="w-4 h-4 text-[#991B1B]" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                      02 · For Businesses &amp; Agencies
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--bento-muted)]">BRAND INFRASTRUCTURE</span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
                  Cohesive visual systems, campaigns &amp; executive documents.
                </h2>
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                  Operate with the discipline of an internal brand department—unified brand DNA, vector asset vaults, commercial proposals, and managed studio output.
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[var(--bento-text)]">
                  {[
                    "Brand Identity & Guidelines",
                    "Campaign & Social Creative Kits",
                    "Proposals, Invoices & Profiles",
                    "Dedicated Studio Governance",
                  ].map((pt) => (
                    <li key={pt} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace("brand")}
                  className="inline-flex items-center gap-2 border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[#991B1B] transition-colors cursor-pointer"
                >
                  <span>{user ? "Open Business Workspace" : "Launch Business Workspace"}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#991B1B]" />
                </button>
              </div>
            </article>
          </section>
        )}

        {/* Live Studio Capabilities Ledger */}
        {showSection("capabilities") && (
          <section className="border border-[var(--bento-border)] bg-[var(--bento-card)]">
            <div className="px-5 sm:px-7 py-4 border-b border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                  Studio Capabilities Matrix
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] mt-1">
                  Structured Production Departments
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("resources")}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[var(--bento-text)] hover:text-[#991B1B] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#991B1B]" />
                <span>Explore Resource Pathways</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bento-border)]">
              {studioCapabilities.slice(0, 4).map((cap, idx) => (
                <div key={cap.studio} className="p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between font-mono text-[10px] text-[var(--bento-muted)]">
                      <span>DEPT 0{idx + 1}</span>
                      <span className="uppercase text-[#991B1B]">{cap.studio.replace("_", " ")}</span>
                    </div>
                    <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                      {cap.label}
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                      {cap.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[var(--bento-border)] font-mono text-[10px] text-[var(--bento-muted)] truncate">
                    {cap.categories.slice(0, 3).join(" · ")}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Widescreen Portfolio Spotlight + Stack (only when real approved work exists) */}
        {showSection("portfolio") && hasLivePortfolio && portfolioCards.length > 0 && (
          <section id="studio-specimens" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                  Client-Approved Archive
                </div>
                <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] mt-1">
                  Selected Client Production Work
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("portfolio")}
                className="inline-flex items-center gap-1.5 border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[#991B1B] transition-colors cursor-pointer"
              >
                <span>Open Full Archive</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#991B1B]" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {portfolioCards[0] && (
                <article
                  onClick={() => navigateToPortfolioSlug(portfolioCards[0].slug, setActiveTab)}
                  className="lg:col-span-7 group cursor-pointer border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between hover:border-[#991B1B] transition-colors"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-black border-b border-[var(--bento-border)]">
                    <img
                      src={portfolioCards[0].image}
                      alt={portfolioCards[0].alt}
                      className={`h-full w-full object-cover ${
                        shouldAnimate
                          ? "transition-transform duration-500 group-hover:scale-[1.02]"
                          : ""
                      }`}
                    />
                  </div>
                  <div className="p-5 sm:p-6 space-y-2">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#991B1B]">
                      {portfolioCards[0].tag}
                    </div>
                    <h3 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                      {portfolioCards[0].title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--bento-muted)]">
                      {portfolioCards[0].subtitle}
                    </p>
                  </div>
                </article>
              )}

              <div className="lg:col-span-5 grid grid-cols-1 gap-3">
                {portfolioCards.slice(1, 4).map((card) => (
                  <article
                    key={card.id}
                    onClick={() => navigateToPortfolioSlug(card.slug, setActiveTab)}
                    className="group cursor-pointer border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 flex items-center gap-4 hover:border-[#991B1B] transition-colors"
                  >
                    <div className="w-24 sm:w-28 aspect-[4/3] shrink-0 overflow-hidden bg-black border border-[var(--bento-border)]">
                      <img
                        src={card.image}
                        alt={card.alt}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#991B1B] truncate">
                        {card.tag}
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)] truncate">
                        {card.title}
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-2">
                        {card.subtitle}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--bento-muted)] group-hover:text-[#991B1B] shrink-0" />
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Production Pipeline Workflow */}
        {showSection("workflow") && (
          <section className="dark-surface-preserve bg-[#0A0A0D] text-white border border-white/15 p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                  Operational Workflow
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-white mt-1">
                  How Every Project Ships Inside KeedoHub
                </h2>
              </div>
              <Disc3 className="w-5 h-5 text-[#991B1B]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  step: "01",
                  title: "Define Track & Brief",
                  body: "Anchor brand or artist DNA so every request inherits accurate specs.",
                },
                {
                  step: "02",
                  title: "Studio Assignment",
                  body: "Production moves through structured creative QA rather than ad-hoc chat.",
                },
                {
                  step: "03",
                  title: "Preview & Revision",
                  body: "Inspect deliverables directly in workspace dossiers with versioned feedback.",
                },
                {
                  step: "04",
                  title: "Vault Archive & Ship",
                  body: "Approved files stay organized across campaigns, DSPs, and partners.",
                },
              ].map((s) => (
                <div key={s.step} className="border-t border-white/15 pt-4 space-y-2">
                  <div className="font-mono text-xs font-bold text-[#991B1B]">{s.step}</div>
                  <div className="font-['Space_Grotesk'] text-sm font-bold text-white">{s.title}</div>
                  <p className="text-xs text-zinc-400 leading-relaxed">{s.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Journal Dispatches Shelf */}
        {showSection("journal") && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                  KeedoHub Intelligence Journal
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] mt-1">
                  Field Notes on Creative Systems &amp; Culture
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("journal")}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[var(--bento-text)] hover:text-[#991B1B] cursor-pointer"
              >
                <span>Read All Dispatches</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#991B1B]" />
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
              {journalCards.map((article) => (
                <article
                  key={article.id}
                  onClick={() => navigateToJournalSlug(article.slug, setActiveTab)}
                  className="group cursor-pointer border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between hover:border-[#991B1B] transition-colors"
                >
                  <div>
                    <div className="border-b border-[var(--bento-border)] overflow-hidden">
                      <EditorialThumbnail
                        article={article}
                        aspectClassName="aspect-[16/9]"
                        imgClassName="transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                      />
                    </div>
                    <div className="p-5 space-y-2">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#991B1B] tabular-nums">
                        {article.pillarLabel} · {article.readTime}
                        {(article.viewCount || 0) > 0 ? ` · ${article.viewCount?.toLocaleString()} reads` : ""}
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] group-hover:text-[#991B1B] transition-colors line-clamp-2">
                        {article.title}
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-2">
                        {article.excerpt}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 py-3.5 border-t border-[var(--bento-border)] flex items-center justify-between font-mono text-[10px] text-[var(--bento-muted)]">
                    <span>{article.publishedAt}</span>
                    <span className="text-[var(--bento-text)] font-bold">Open Dispatch →</span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Membership Infrastructure Allocation Matrix */}
        {showSection("membership") && (
          <section id="membership" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                  Membership Allocation · {activeRole === "artist" ? "Artist" : "Business"} Track
                </div>
                <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] mt-1">
                  Infrastructure Built for Every Stage
                </h2>
              </div>
              <button
                type="button"
                onClick={() => openSignup(activeRole, "membership")}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#991B1B] hover:underline cursor-pointer"
              >
                <span>Compare Plans</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              {[freePlan, proPlan].map((plan, idx) => {
                const isPro = idx === 1;
                return (
                  <div
                    key={plan.plan}
                    className={`p-6 sm:p-7 border flex flex-col justify-between gap-5 ${
                      isPro
                        ? "dark-surface-preserve bg-[#0B0B0E] text-white border-[#991B1B]"
                        : "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-text)]"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                          {isPro ? "PRO STUDIO ALLOCATION" : "FOUNDATION ALLOCATION"}
                        </span>
                        <span className="font-mono text-sm font-bold">
                          {formatMonthlyPriceSummary(plan)}
                        </span>
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-xl font-bold">
                        {plan.label}
                      </h3>
                      <p className={`text-xs sm:text-sm ${isPro ? "text-zinc-300" : "text-[var(--bento-muted)]"}`}>
                        {plan.blurb}
                      </p>
                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-current/15 font-mono text-[11px]">
                        <div>
                          <div className="text-[9px] opacity-70 uppercase">Vault Storage</div>
                          <div className="font-bold">{formatStorageQuotaLabel(plan.storageMB)}</div>
                        </div>
                        <div>
                          <div className="text-[9px] opacity-70 uppercase">Monthly Briefs</div>
                          <div className="font-bold">{plan.productionRequests}</div>
                        </div>
                        <div>
                          <div className="text-[9px] opacity-70 uppercase">QA Revisions</div>
                          <div className="font-bold">{plan.revisions} rounds</div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openSignup(activeRole, "membership")}
                      className={`w-full min-h-10 font-bold text-xs px-4 py-2.5 flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        isPro
                          ? "bg-[#991B1B] text-white hover:bg-[#7F1D1D]"
                          : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[#991B1B]"
                      }`}
                    >
                      <span>{isPro ? `Upgrade to ${plan.label}` : `Start with ${plan.label}`}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
