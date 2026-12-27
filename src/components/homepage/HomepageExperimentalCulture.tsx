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
  Send,
} from "lucide-react";
import {
  formatHomepageCurrency,
  formatHomepagePlanPrice,
  formatStorageQuotaLabel,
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

interface HomepageVariantProps {
  variantConfig: HomepageVariantConfig;
  sharedContent?: HomepageSharedContentBundle;
  setActiveTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
}

export const HomepageExperimentalCulture: React.FC<HomepageVariantProps> = ({
  variantConfig,
  sharedContent,
  setActiveTab,
  openBriefModal,
  openSignup,
}) => {
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();
  const activeRole = "artist" as const;
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [currency, setCurrency] = useState<BillingCurrency>("USD");
  const prefersReducedMotion = usePrefersReducedMotion();

  const animateTicker = !prefersReducedMotion;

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

  const headline = /artists?.*business|brand/i.test(variantConfig.artistHeadline)
    ? "Distribution puts your song online. Visual culture keeps it alive."
    : variantConfig.artistHeadline;
  const subheadline = variantConfig.artistSubheadline;

  const tickerPhrases = useMemo(() => {
    const capLabels = studioCapabilities.map((s) => s.label.toUpperCase());
    const base = [
      "CREATIVE INFRASTRUCTURE FOR MUSIC ARTISTS",
      "ARTIST RELEASES & VISUAL CULTURE",
      "POST-RELEASE CONTENT & PRESS SYSTEMS",
      ...capLabels,
    ];
    return [...base, ...base];
  }, [studioCapabilities]);

  return (
    <div
      data-homepage-variant="experimental_culture"
      className="relative overflow-x-clip pb-14 text-left"
    >
      <div className="space-y-8 sm:space-y-12">
        {/* Shared CMS Notice */}
        {hasNoticeBanner(sharedContent) && (
          <div className="border border-[#FF1E1E] bg-[var(--bento-card)] px-4 py-2 flex items-center justify-between gap-3 text-xs font-mono text-[var(--bento-text)]">
            <span className="truncate">{sharedContent?.systemNoticeBanner?.text}</span>
            <span className="font-bold uppercase tracking-widest text-[#FF1E1E] shrink-0">
              Dispatch
            </span>
          </div>
        )}

        {/* Avant-Garde Poster Grid Hero */}
        <section className="border-2 border-[var(--bento-border)] bg-[var(--bento-card)]">
          {/* Masthead Strip */}
          <div className="px-4 sm:px-7 py-3 border-b-2 border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="bg-[#FF1E1E] text-white font-mono text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-1">
                EDITION 03
              </span>
              <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[var(--bento-muted)]">
                {variantConfig.heroEyebrow}
              </span>
            </div>

            <div className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#FF1E1E]">
              Artist Workspace · Release &amp; Promo Ready
            </div>
          </div>

          {/* Typographic Poster Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Monumental Display Type Column */}
            <div className="lg:col-span-7 p-5 sm:p-8 lg:p-10 flex flex-col justify-between gap-8 border-b-2 lg:border-b-0 lg:border-r-2 border-[var(--bento-border)]">
              <div className="space-y-5">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-doc-prestige italic text-2xl sm:text-3xl text-[#FF1E1E]">
                    Sound built to stay seen.
                  </span>
                  <span className="hidden sm:inline font-mono text-[11px] text-[var(--bento-muted)]">
                    KEEDOHUB / 2026
                  </span>
                </div>

                <h1 className="font-['Space_Grotesk'] text-3xl sm:text-5xl lg:text-[54px] font-black tracking-[-0.03em] text-[var(--bento-text)] leading-[0.98] uppercase">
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
                    onClick={() => handleOpenWorkspace("artist")}
                    className="inline-flex min-h-12 items-center gap-2.5 bg-[#FF1E1E] px-6 py-3 text-xs sm:text-sm font-black uppercase tracking-wider text-white hover:bg-[#DC1414] transition-colors cursor-pointer"
                  >
                    <span>
                      {user
                        ? "Open Artist Workspace"
                        : variantConfig.primaryCtaLabel || "Launch Artist Workspace"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    id="hero-request-brief-btn"
                    type="button"
                    onClick={() => openBriefModal("artist")}
                    className="inline-flex min-h-12 items-center gap-2 border-2 border-[var(--bento-border)] px-5 py-3 text-xs sm:text-sm font-bold uppercase tracking-wider text-[var(--bento-text)] hover:border-[#FF1E1E] transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    <span>{variantConfig.secondaryCtaLabel || "Start Release Brief"}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[var(--bento-border)] font-mono text-[10px] sm:text-[11px] text-[var(--bento-muted)]">
                  <div>
                    <div className="font-bold text-[var(--bento-text)]">01 / SYSTEM</div>
                    <div>Artist Release OS</div>
                  </div>
                  <div>
                    <div className="font-bold text-[var(--bento-text)]">02 / STUDIO</div>
                    <div>Managed Production</div>
                  </div>
                  <div>
                    <div className="font-bold text-[var(--bento-text)]">03 / ARCHIVE</div>
                    <div>Zero-Slop Craft</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Exhibition Poster Column */}
            <div className="lg:col-span-5 dark-surface-preserve bg-[#0B0B0B] text-white p-5 sm:p-6 flex flex-col justify-between gap-4">
              {portfolioCards.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 flex-1">
                  <div
                    onClick={() => navigateToPortfolioSlug(portfolioCards[0].slug, setActiveTab)}
                    className="col-span-2 aspect-[16/10] overflow-hidden border border-white/15 relative group cursor-pointer"
                  >
                    <img
                      src={portfolioCards[0].image}
                      alt={portfolioCards[0].alt}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 left-3 bg-[#FF1E1E] text-white font-mono text-[9px] font-bold uppercase tracking-widest px-2 py-1">
                      {portfolioCards[0].badgeText}
                    </div>
                  </div>
                  {portfolioCards.slice(1, 3).map((card) => (
                    <div
                      key={card.id}
                      onClick={() => navigateToPortfolioSlug(card.slug, setActiveTab)}
                      className="aspect-square overflow-hidden border border-white/15 cursor-pointer relative group"
                    >
                      <img
                        src={card.image}
                        alt={card.alt}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-black/75 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-wider text-zinc-200 truncate">
                        {card.title}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 flex-1">
                  {studioCapabilities.slice(0, 4).map((cap, idx) => (
                    <div
                      key={cap.studio}
                      className="border border-white/15 bg-white/[0.03] p-3 flex flex-col justify-between gap-2"
                    >
                      <span className="font-mono text-[9px] uppercase tracking-widest text-[#FF1E1E]">
                        0{idx + 1} · {cap.studio.replace("_", " ")}
                      </span>
                      <div>
                        <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-white leading-snug">
                          {cap.label}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                          {cap.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-white/15 flex items-center justify-between font-mono text-[10px] text-zinc-400">
                <span>SWISS-LAGOS CREATIVE INDEX</span>
                <button
                  type="button"
                  onClick={() => setActiveTab("resources")}
                  className="text-white hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer font-bold"
                >
                  <span>RESOURCES</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Compositor-Only Kinetic Culture Ticker */}
          <div className="overflow-hidden border-t-2 border-[var(--bento-border)] bg-[#FF1E1E] text-white py-2.5">
            {animateTicker ? (
              <div className="kh-marquee-track font-mono text-[11px] font-bold uppercase tracking-[0.22em]">
                {tickerPhrases.map((phrase, idx) => (
                  <span key={`${phrase}-${idx}`} className="inline-flex items-center gap-6 pr-6">
                    <span>{phrase}</span>
                    <span aria-hidden="true">/</span>
                  </span>
                ))}
              </div>
            ) : (
              <div className="px-4 font-mono text-[11px] font-bold uppercase tracking-[0.2em] flex flex-wrap items-center gap-x-5 gap-y-1">
                {tickerPhrases.slice(0, 4).map((phrase, idx) => (
                  <span key={phrase} className="inline-flex items-center gap-4">
                    <span>{phrase}</span>
                    {idx < 3 && <span aria-hidden="true">/</span>}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* High-Contrast Manifesto Split (Artists vs Businesses) */}
        {showSection("tracks") && (
          <section className="grid grid-cols-1 md:grid-cols-2 border-2 border-[var(--bento-border)]">
            <article
              id="artists"
              className="bg-[var(--bento-card)] p-6 sm:p-9 border-b-2 md:border-b-0 md:border-r-2 border-[var(--bento-border)] flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-doc-prestige italic text-4xl text-[#FF1E1E]">I.</span>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--bento-muted)]">
                    ARTIST DIRECTION
                  </span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-[var(--bento-text)]">
                  Sonic Release Architecture
                </h2>
                <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
                  Cover art systems, Spotify Canvas loops, press biographies, split sheet registries, and organized promotional timelines built around every drop.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenWorkspace("artist")}
                className="self-start inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#FF1E1E] hover:underline cursor-pointer"
              >
                <span>{user ? "Open Artist Workspace" : "Enter Artist Track"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </article>

            <article
              id="post-release-momentum"
              className="dark-surface-preserve bg-[#09090B] text-white p-6 sm:p-9 flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-doc-prestige italic text-4xl text-[#FF1E1E]">II.</span>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                    POST-RELEASE ENGINE
                  </span>
                </div>
                <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white">
                  Ongoing Promotion &amp; Press Systems
                </h2>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Keep every release moving long after distribution with recurring promotional story hooks, lyric cutdowns, EPKs, and dedicated Creative Department fulfillment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("for-artists")}
                className="self-start inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:text-[#FF1E1E] cursor-pointer"
              >
                <span>See Artist Workflow</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FF1E1E]" />
              </button>
            </article>
          </section>
        )}

        {/* Asymmetric Portfolio Exhibition Mosaic (shown only when real approved work is published) */}
        {showSection("portfolio") && portfolioCards.length > 0 && (
          <section id="studio-specimens" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[var(--bento-border)] pb-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  Client-Approved Archive
                </span>
                <h2 className="font-['Space_Grotesk'] text-2xl sm:text-4xl font-black uppercase tracking-tight text-[var(--bento-text)]">
                  Visual Production Index
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("portfolio")}
                className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--bento-text)] hover:text-[#FF1E1E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>View Full Portfolio</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FF1E1E]" />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {portfolioCards.map((card, idx) => (
                <article
                  key={card.id}
                  onClick={() => navigateToPortfolioSlug(card.slug, setActiveTab)}
                  className="group cursor-pointer border-2 border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[#FF1E1E] transition-colors flex flex-col justify-between"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-black border-b border-[var(--bento-border)] relative">
                    <img
                      src={card.image}
                      alt={card.alt}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 right-2.5 bg-black/80 text-white font-mono text-[9px] px-2 py-0.5 border border-white/20">
                      0{idx + 1}
                    </span>
                  </div>
                  <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#FF1E1E] truncate">
                        {card.tag}
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                        {card.title}
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-2">
                        {card.subtitle}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[var(--bento-border)] flex items-center justify-between font-mono text-[10px] text-[var(--bento-muted)]">
                      <span>{card.badgeText}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Numbered Studio Pillars + Cultural Dispatches Ledger */}
        {(showSection("capabilities") || showSection("journal")) && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {showSection("capabilities") && (
              <div className="lg:col-span-6 border-2 border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-7 space-y-4">
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  Studio Capabilities
                </div>
                <h2 className="font-['Space_Grotesk'] text-2xl font-black uppercase text-[var(--bento-text)]">
                  Production Disciplines
                </h2>
                <div className="divide-y divide-[var(--bento-border)]">
                  {studioCapabilities.slice(0, 4).map((cap, idx) => (
                    <div key={cap.studio} className="py-3.5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)]">
                          <span className="font-mono text-[#FF1E1E] mr-2">0{idx + 1}</span>
                          {cap.label}
                        </div>
                        <p className="text-xs text-[var(--bento-muted)]">{cap.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openBriefModal(activeRole)}
                        className="shrink-0 font-mono text-[10px] font-bold uppercase border border-[var(--bento-border)] px-2.5 py-1 hover:border-[#FF1E1E] cursor-pointer"
                      >
                        Brief
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showSection("journal") && (
              <div className="lg:col-span-6 border-2 border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-7 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                    Cultural Dispatches
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab("journal")}
                    className="font-mono text-[10px] font-bold uppercase text-[var(--bento-text)] hover:text-[#FF1E1E] cursor-pointer"
                  >
                    All Essays →
                  </button>
                </div>
                <h2 className="font-['Space_Grotesk'] text-2xl font-black uppercase text-[var(--bento-text)]">
                  Editorial Intelligence
                </h2>
                <div className="divide-y divide-[var(--bento-border)]">
                  {journalCards.map((article) => (
                    <article
                      key={article.id}
                      onClick={() => navigateToJournalSlug(article.slug, setActiveTab)}
                      className="py-3.5 group cursor-pointer flex items-start justify-between gap-3"
                    >
                      <div className="w-24 shrink-0 overflow-hidden border border-[var(--bento-border)]">
                        <EditorialThumbnail article={article} aspectClassName="aspect-[16/10]" />
                      </div>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="font-mono text-[10px] font-bold uppercase text-[#FF1E1E] tabular-nums">
                          {article.pillarLabel} · {article.readTime}
                          {(article.viewCount || 0) > 0 ? ` · ${article.viewCount?.toLocaleString()} reads` : ""}
                        </div>
                        <h3 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)] group-hover:text-[#FF1E1E] transition-colors line-clamp-2">
                          {article.title}
                        </h3>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[var(--bento-muted)] group-hover:text-[#FF1E1E] shrink-0 mt-1" />
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Membership Ledger */}
        {showSection("membership") && (
          <section id="membership" className="border-2 border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  Infrastructure Access · Artist Plans
                </div>
                <h2 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-black uppercase text-[var(--bento-text)] mt-1">
                  Artist Pro &amp; Premier Tiers
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex border border-[var(--bento-border)] bg-[var(--bento-bg)] p-0.5 font-mono text-[10px]">
                  {(["monthly", "annual"] as const).map((intv) => (
                    <button
                      key={intv}
                      type="button"
                      onClick={() => setBillingInterval(intv)}
                      className={`px-2.5 py-1 uppercase font-bold cursor-pointer ${
                        billingInterval === intv
                          ? "bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                          : "text-[var(--bento-muted)]"
                      }`}
                    >
                      {intv}
                    </button>
                  ))}
                </div>
                <div className="inline-flex border border-[var(--bento-border)] bg-[var(--bento-bg)] p-0.5 font-mono text-[10px]">
                  {(["USD", "NGN"] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`px-2.5 py-1 uppercase font-bold cursor-pointer ${
                        currency === cur
                          ? "bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                          : "text-[var(--bento-muted)]"
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {[proPlan, premierPlan].map((plan) => {
                const isPremier = plan.plan === "artist_premier" || plan.tier === "premier";
                return (
                  <div
                    key={plan.plan}
                    className={`p-4 sm:p-6 border-2 flex flex-col justify-between gap-4 min-w-0 ${
                      isPremier
                        ? "border-[#FF1E1E] bg-[var(--bento-elevated)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)]"
                    }`}
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 font-mono text-xs">
                        <span className="font-bold uppercase text-[#FF1E1E]">{plan.label}</span>
                        <span className="font-bold text-[var(--bento-text)] tabular-nums">
                          {formatHomepagePlanPrice(plan, currency, billingInterval)}
                          {billingInterval === "annual" ? "/yr" : "/mo"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{plan.blurb}</p>
                      <div className="pt-2 font-mono text-[11px] text-[var(--bento-text)] tabular-nums">
                        <span className="text-emerald-500 font-bold">{isPremier ? "50% off" : "25% off"} Release Kits</span> ·{" "}
                        {plan.productionRequests} Briefs · {plan.revisions} Revisions
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openSignup(activeRole, "membership")}
                      className={`min-h-10 font-mono text-xs font-bold uppercase tracking-wider px-4 py-2 flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                        isPremier
                          ? "bg-[#FF1E1E] text-white hover:bg-[#DC1414]"
                          : "border border-[var(--bento-border)] text-[var(--bento-text)] hover:border-[#FF1E1E]"
                      }`}
                    >
                      <span>Choose {plan.label}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-2.5">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
                Pay-Per-Release Kits · Pro saves 25% · Premier saves 50%
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {activationTiers.map((pkgItem) => {
                  const listFee = currency === "NGN" ? pkgItem.priceNGN : pkgItem.priceUSD;
                  const proFee = currency === "NGN" ? Math.round(listFee * 0.75) : Math.round(listFee * 0.75 * 100) / 100;
                  const premierFee = currency === "NGN" ? Math.round(listFee * 0.5) : Math.round(listFee * 0.5 * 100) / 100;
                  return (
                    <div
                      key={pkgItem.key}
                      className="border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 space-y-0.5 min-w-0"
                    >
                      <div className="font-mono text-[10px] uppercase text-[var(--bento-muted)]">
                        {pkgItem.label} · {pkgItem.trackRangeLabel}
                      </div>
                      <div className="font-mono text-sm font-bold text-[var(--bento-text)] tabular-nums">
                        {pkgItem.isFromPrice ? "From " : ""}
                        {formatHomepageCurrency(listFee, currency)}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--bento-muted)] tabular-nums">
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
