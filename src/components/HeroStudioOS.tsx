import React, { useMemo, useState } from "react";
import {
  ActiveTab,
  BillingCurrency,
  BillingInterval,
  HomepageSharedContentBundle,
  HomepageVariantConfig,
} from "../types";
import { useAuth } from "../context/AuthContext";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Send,
} from "lucide-react";
import {
  computeHomepagePlanSavings,
  formatHomepageCurrency,
  formatHomepagePlanPrice,
  formatStorageQuotaLabel,
  hasNoticeBanner,
  navigateToJournalSlug,
  resolveHomepageArtistPlans,
} from "./homepage/HomepageSharedHelpers";
import { EditorialThumbnail } from "./culture/EditorialThumbnail";
import { HeroCareerSystemVector } from "./homepage/HeroCareerSystemVector";
import { ArtistGrowthSystemVector } from "./homepage/ArtistGrowthSystemVector";
import {
  HOMEPAGE_CARD_BASE,
  HOMEPAGE_GRIDS,
  HomepageSectionHeader,
} from "./homepage/HomepageGridSystem";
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

const INFRASTRUCTURE_CAPABILITIES = [
  {
    code: "01",
    title: "Artist Identity & DNA",
    outputs: "Sonic profile · Visual mood · EPK base",
  },
  {
    code: "02",
    title: "Release Launch Room",
    outputs: "WAV masters · Metadata · Timeline",
  },
  {
    code: "03",
    title: "Artwork & Content Studio",
    outputs: "3000px covers · Promo reels",
  },
  {
    code: "04",
    title: "Documents & Press Kits",
    outputs: "EPKs · Split sheets · Press kits",
  },
];

export const HeroStudioOS: React.FC<HeroStudioOSProps> = ({
  setActiveTab,
  openBriefModal,
  openSignup,
  isLoading = false,
  variantConfig,
  sharedContent,
}) => {
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();
  const activeRole = "artist" as const;
  const [blogPage, setBlogPage] = useState(0);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [currency, setCurrency] = useState<BillingCurrency>("USD");
  const itemsPerPage = 2;

  // Real published KH / CULTURE posts only — omit legacy customer brand articles and never show placeholders when CMS returns []
  // The first lead/big blog card has been removed from the homepage culture section per design request, displaying a balanced 2-column editorial grid.
  const blogPosts = useMemo(() => {
    const source = Array.isArray(sharedContent?.journalPosts) ? sharedContent.journalPosts : [];
    const valid = source.filter((p) => p.pillar !== "brand");
    return valid.length > 1 ? valid.slice(1) : valid;
  }, [sharedContent?.journalPosts]);

  const totalPages = Math.max(1, Math.ceil(blogPosts.length / itemsPerPage));
  const currentBlogPosts = blogPosts.slice(blogPage * itemsPerPage, (blogPage + 1) * itemsPerPage);

  const { proPlan, premierPlan, activationTiers } = useMemo(
    () =>
      resolveHomepageArtistPlans(
        sharedContent?.membershipPlans,
        sharedContent?.releaseActivationPackages
      ),
    [sharedContent?.membershipPlans, sharedContent?.releaseActivationPackages]
  );

  const showSection = (id: HomepageVariantConfig["featuredSections"][number]) =>
    !variantConfig?.featuredSections?.length || variantConfig.featuredSections.includes(id);

  const heroCopy = {
    eyebrow: /artists?.*business|brand/i.test(variantConfig?.heroEyebrow || "")
      ? "KEEDOHUB — CREATIVE HOME FOR MUSIC ARTISTS"
      : variantConfig?.heroEyebrow || "KEEDOHUB — YOUR MUSIC CAREER, IN MOTION",
    headline: /artists?.*business|brand/i.test(variantConfig?.artistHeadline || "")
      ? "Your music career, in motion."
      : variantConfig?.artistHeadline || "Your music career, in motion.",
    subheadline:
      variantConfig?.artistSubheadline ||
      "One creative home for independent music artists. Organize your Artist DNA, ready every release, create 3000px covers and promo visuals, find verified opportunities, and grow your fans.",
    primaryCta: user ? "Open Artist Workspace" : variantConfig?.primaryCtaLabel || "Start Free Workspace",
    secondaryCta: "Explore Music & Artists",
  };

  const handleOpenWorkspace = () => {
    if (!user) {
      openSignup("artist");
      return;
    }
    const targetWs = workspaces.find((w) => w.identityType === "artist") || workspaces[0];
    if (targetWs && (!activeWorkspace || activeWorkspace.id !== targetWs.id)) {
      switchWorkspace(targetWs.id);
    }
    setActiveTab("command-center");
  };

  return (
    <div className="space-y-14 sm:space-y-20 pb-14 sm:pb-20 text-left">
      {/* Shared CMS Notice Banner */}
      {hasNoticeBanner(sharedContent) && (
        <div className="bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-mono text-[var(--bento-text)]">
          <span className="truncate">{sharedContent?.systemNoticeBanner?.text}</span>
          <span className="shrink-0 text-[10px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
            Notice
          </span>
        </div>
      )}

      {/* =================================================================
          A. HERO — Immediate Value, Audience Clarity, Custom Vector Visual
         ================================================================= */}
      {showSection("hero") && (
        <section
          aria-labelledby="homepage-hero-heading"
          className="border border-[var(--bento-border)] bg-[var(--bento-card)] rounded-lg overflow-hidden"
        >
          {/* Editorial Top Strip */}
          <div className="px-5 sm:px-8 py-3 border-b border-[var(--bento-border)] bg-[var(--bento-bg)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 bg-[#FF1E1E] inline-block shrink-0" aria-hidden="true" />
              <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--bento-muted)]">
                {heroCopy.eyebrow}
              </span>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
              For Independent Music Artists &amp; Listeners
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left: Direct Positioning + Primary & Secondary CTAs */}
            <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r border-[var(--bento-border)]">
              <div className="space-y-5">
                <h1
                  id="homepage-hero-heading"
                  className="font-['Space_Grotesk'] text-3xl sm:text-5xl xl:text-[3.5rem] font-extrabold tracking-tight text-[var(--bento-text)] leading-[1.03] max-w-2xl"
                >
                  {heroCopy.headline}
                </h1>

                <p className="text-sm sm:text-base text-[var(--bento-muted)] max-w-xl leading-relaxed">
                  {heroCopy.subheadline}
                </p>

                {/* Clarity bar answering What / Who */}
                <dl className="grid grid-cols-2 gap-x-4 sm:gap-x-6 gap-y-3 pt-4 border-t border-[var(--bento-border)]">
                  <div className="min-w-0">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF1E1E] font-bold">
                      Who it is for
                    </dt>
                    <dd className="text-[11px] sm:text-xs text-[var(--bento-text)] mt-1 leading-snug">
                      Independent artists building catalogs—plus listeners discovering new drops.
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF1E1E] font-bold">
                      What it solves
                    </dt>
                    <dd className="text-[11px] sm:text-xs text-[var(--bento-text)] mt-1 leading-snug">
                      Keeps cover art, audio masters, promo kits, and press ready in one place.
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    id="hero-primary-artist-cta"
                    type="button"
                    onClick={handleOpenWorkspace}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-sm hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <span>{heroCopy.primaryCta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    id="hero-secondary-discover-cta"
                    type="button"
                    onClick={() => setActiveTab("trending")}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-[var(--bento-text)] font-['Space_Grotesk'] font-semibold text-sm transition-colors cursor-pointer"
                  >
                    <Headphones className="w-4 h-4 text-[#FF1E1E]" />
                    <span>{heroCopy.secondaryCta}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openBriefModal("artist")}
                    className="inline-flex items-center gap-1.5 px-3 py-3 text-xs font-mono font-semibold uppercase tracking-wider text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit Studio Brief</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono text-[var(--bento-subtle)]">
                  <span>100% Artist Ownership</span>
                  <span aria-hidden="true">/</span>
                  <span>3000×3000 DSP Cover Spec</span>
                  <span aria-hidden="true">/</span>
                  <span>Managed Production &amp; Direct Fan Lists</span>
                </div>
              </div>
            </div>

            {/* Right: Custom Editorial Vector Illustration (RELEASE -> GROW) */}
            <div className="lg:col-span-5 bg-[#080808] text-[#F1EEE7] flex flex-col justify-between">
              <div className="flex-1 flex items-center justify-center bg-[#080808]">
                <HeroCareerSystemVector />
              </div>

              <div className="p-5 sm:p-6 border-t border-[#252525] bg-[#0B0B0B] space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#A1A1AA]">
                  <span>FIVE WORKSPACE ROOMS</span>
                  <span className="text-[#FF1E1E] font-bold">RELEASE → GROW</span>
                </div>
                <p className="text-xs text-[#F1EEE7] leading-relaxed">
                  Home, Creative Dept, My Work, Documents, and Membership—built so every release looks sharp and keeps growing after drop day.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================
          B. THE ARTIST GROWTH SYSTEM — Vector Architecture Flow
         ================================================================= */}
      {showSection("workflow") && (
        <section id="post-release-momentum" aria-labelledby="growth-system-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="01 / THE ARTIST GROWTH SYSTEM"
            title="Release → Create → Promote → Discover → Grow"
            headingId="growth-system-heading"
            description="Distribution gets your song on streaming platforms. KeedoHub powers the creative and promotional infrastructure around every release."
          />

          <ArtistGrowthSystemVector />
        </section>
      )}

      {/* =================================================================
          C. CREATIVE INFRASTRUCTURE — 4 Concise Core Workflow Cards
         ================================================================= */}
      {showSection("capabilities") && (
        <section id="capabilities" aria-labelledby="infrastructure-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="02 / CREATIVE INFRASTRUCTURE"
            title="Every core workflow an independent artist needs"
            headingId="infrastructure-heading"
            action={
              <button
                type="button"
                onClick={() => setActiveTab("for-artists")}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)] hover:text-[#FF1E1E] transition-colors cursor-pointer"
              >
                <span>Inspect Artist Workflows</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            }
          />

          <div className={HOMEPAGE_GRIDS.infrastructure}>
            {INFRASTRUCTURE_CAPABILITIES.map((cap) => (
              <div key={cap.code} className={`${HOMEPAGE_CARD_BASE} p-4 sm:p-5 gap-4`}>
                <div className="space-y-2">
                  <div className="font-mono text-[11px] font-bold text-[#FF1E1E]">{cap.code}</div>
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {cap.title}
                  </h3>
                </div>
                <div className="pt-3 border-t border-[var(--bento-border)] font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                  {cap.outputs}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================
          D. KH CULTURE — Normalized Editorial Grid (Real Content Only)
         ================================================================= */}
      {showSection("journal") && (
        <section id="kh-culture" aria-labelledby="culture-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="03 / KH CULTURE"
            title="Culture, Craft & Release Intelligence"
            headingId="culture-heading"
            action={
              <div className="flex items-center gap-3">
                {blogPosts.length > itemsPerPage && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBlogPage((prev) => (prev - 1 + totalPages) % totalPages)}
                      className="w-8 h-8 rounded border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] text-[var(--bento-text)] flex items-center justify-center transition-colors cursor-pointer"
                      aria-label="Previous articles"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlogPage((prev) => (prev + 1) % totalPages)}
                      className="w-8 h-8 rounded border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)] text-[var(--bento-text)] flex items-center justify-center transition-colors cursor-pointer"
                      aria-label="Next articles"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab("journal")}
                  className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)] hover:text-[#FF1E1E] transition-colors cursor-pointer"
                >
                  <span>Open KH / CULTURE</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            }
          />

          {isLoading ? (
            <ResourceCardGridSkeleton count={2} />
          ) : currentBlogPosts.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:gap-5">
              {currentBlogPosts.map((post) => (
                <article
                  key={post.id}
                  className={`${HOMEPAGE_CARD_BASE} hover:border-[var(--accent-border)] overflow-hidden group`}
                >
                  <button
                    type="button"
                    onClick={() => navigateToJournalSlug(post.slug, setActiveTab)}
                    className="text-left block w-full cursor-pointer flex-1"
                  >
                    <div className="border-b border-[var(--bento-border)] overflow-hidden">
                      <EditorialThumbnail
                        article={post}
                        aspectClassName="aspect-[16/10]"
                        imgClassName="transition-transform duration-500 group-hover:scale-[1.02]"
                      />
                    </div>
                    <div className="p-4 sm:p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                        <span className="text-[#FF1E1E] font-bold truncate">
                          {post.pillarLabel}
                        </span>
                        <span className="text-[var(--bento-subtle)] shrink-0">{post.readTime}</span>
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug line-clamp-2 group-hover:text-[var(--accent-pill-text)] transition-colors">
                        {post.title}
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                        {post.excerpt}
                      </p>
                    </div>
                  </button>
                  <div className="px-4 sm:px-5 py-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-subtle)]">
                    <span className="truncate">{post.author?.name || "KeedoHub Editorial"}</span>
                    <button
                      type="button"
                      onClick={() => navigateToJournalSlug(post.slug, setActiveTab)}
                      className="text-[var(--bento-text)] hover:text-[#FF1E1E] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>Read</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className={`${HOMEPAGE_CARD_BASE} p-6 sm:flex-row sm:items-center gap-4`}>
              <div className="space-y-1">
                <div className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                  Editorial dispatches &amp; release playbooks live in KH / CULTURE
                </div>
                <p className="text-xs text-[var(--bento-muted)]">
                  Read verified release intelligence, creative autopsies, and artist tooling guides published by KeedoHub Editorial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("journal")}
                className="px-4 py-2 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-xs font-bold text-[var(--bento-text)] cursor-pointer shrink-0"
              >
                Visit KH / CULTURE
              </button>
            </div>
          )}
        </section>
      )}

      {/* =================================================================
          E. MEMBERSHIP — Active Artist Pro & Premier + Release Activation
         ================================================================= */}
      {showSection("membership") && (
        <section id="membership" aria-labelledby="membership-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="04 / MEMBERSHIP"
            title="Plans built for your release pace"
            headingId="membership-heading"
            description="Choose Artist Pro or Artist Premier for your career operating workspace. Release campaign kits are activated separately only when you launch a single, EP, or album."
          />

          {/* Billing Controls — Scoped cleanly inside Membership section */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1">
              {(["monthly", "annual"] as const).map((interval) => (
                <button
                  key={interval}
                  type="button"
                  onClick={() => setBillingInterval(interval)}
                  className={`px-3 py-1.5 rounded text-[11px] font-['Space_Grotesk'] font-bold transition-colors cursor-pointer ${
                    billingInterval === interval
                      ? "bg-[var(--bento-card)] text-[var(--bento-text)] border border-[var(--bento-border)]"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {interval === "monthly" ? "Monthly" : "Annual (Save ~17%)"}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1">
              {(["USD", "NGN"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-3 py-1.5 rounded font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                    currency === cur
                      ? "bg-[var(--bento-card)] text-[var(--bento-text)] border border-[var(--bento-border)]"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {cur === "USD" ? "USD ($)" : "NGN (₦)"}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <MembershipGridSkeleton />
          ) : (
            <div className="space-y-5">
              <div className={HOMEPAGE_GRIDS.membershipTwo}>
                {[proPlan, premierPlan].map((plan) => {
                  const isPremier = plan.plan === "artist_premier" || plan.tier === "premier";
                  const savings = computeHomepagePlanSavings(plan, currency);
                  const studioLimit =
                    typeof plan.contentStudioMonthlyLimit === "number"
                      ? plan.contentStudioMonthlyLimit
                      : isPremier
                      ? 100
                      : 25;
                  const bullets =
                    Array.isArray(plan.features) && plan.features.length > 0
                      ? plan.features.slice(0, 4)
                      : isPremier
                      ? [
                          `${formatStorageQuotaLabel(plan.storageMB)} master release & asset vault`,
                          `${studioLimit} saved Artist Content Studio creations / mo`,
                          `${plan.productionRequests} briefs / cycle · ${plan.revisions} revision rounds`,
                          "Multi-collaborator sharing & priority queue",
                        ]
                      : [
                          `${formatStorageQuotaLabel(plan.storageMB)} master release & asset vault`,
                          `${studioLimit} saved Artist Content Studio creations / mo`,
                          `${plan.productionRequests} briefs / cycle · ${plan.revisions} revision rounds`,
                          "Full Opportunities & Release Launch Room access",
                        ];

                  return (
                    <div
                      key={plan.plan}
                      className={`${HOMEPAGE_CARD_BASE} p-3.5 sm:p-7 gap-4 sm:gap-5 min-w-0 ${
                        isPremier
                          ? "border-[#FF1E1E]/60 bg-[var(--bento-bg)]"
                          : "bg-[var(--bento-card)]"
                      }`}
                    >
                      <div className="space-y-3 sm:space-y-4 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
                          <div className="min-w-0">
                            <span
                              className={`font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.16em] font-bold block ${
                                isPremier ? "text-[#FF1E1E]" : "text-[var(--bento-subtle)]"
                              }`}
                            >
                              {isPremier ? "EXPANDED · TEAMS" : "CORE WORKSPACE"}
                            </span>
                            <h3 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)] mt-0.5 truncate">
                              {plan.label}
                            </h3>
                          </div>
                          <div className="sm:text-right shrink-0">
                            <div className="flex items-baseline gap-1 sm:justify-end">
                              <span className="font-['Space_Grotesk'] text-lg sm:text-2xl font-extrabold text-[var(--bento-text)] tabular-nums tracking-tight">
                                {formatHomepagePlanPrice(plan, currency, billingInterval)}
                              </span>
                              <span className="text-[10px] sm:text-xs text-[var(--bento-muted)]">
                                {billingInterval === "annual" ? "/yr" : "/mo"}
                              </span>
                            </div>
                            {billingInterval === "annual" && savings.amount > 0 ? (
                              <span className="block font-mono text-[9px] sm:text-[10px] font-semibold text-emerald-500 tabular-nums">
                                Save {formatHomepageCurrency(savings.amount, currency)} ({savings.pct}% off)
                              </span>
                            ) : savings.amount > 0 ? (
                              <span className="block font-mono text-[9px] sm:text-[10px] text-[var(--bento-subtle)] tabular-nums">
                                {formatHomepageCurrency(savings.annualAmount, currency)}/yr · save {savings.pct}%
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <p className="text-[11px] sm:text-sm text-[var(--bento-muted)] leading-relaxed line-clamp-2 sm:line-clamp-none">
                          {plan.blurb}
                        </p>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2 sm:p-2.5 text-center">
                          <div>
                            <div className="font-mono text-[9px] uppercase text-[var(--bento-subtle)]">Storage</div>
                            <div className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] tabular-nums">
                              {formatStorageQuotaLabel(plan.storageMB)}
                            </div>
                          </div>
                          <div>
                            <div className="font-mono text-[9px] uppercase text-[var(--bento-subtle)]">Briefs</div>
                            <div className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] tabular-nums">
                              {plan.productionRequests}/mo
                            </div>
                          </div>
                          <div>
                            <div className="font-mono text-[9px] uppercase text-[var(--bento-subtle)]">Revisions</div>
                            <div className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] tabular-nums">
                              {plan.revisions}
                            </div>
                          </div>
                          <div>
                            <div className="font-mono text-[9px] uppercase text-[var(--bento-subtle)]">Studio</div>
                            <div className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] tabular-nums">
                              {studioLimit}/mo
                            </div>
                          </div>
                        </div>

                        <ul className="space-y-1.5 sm:space-y-2 pt-2 border-t border-[var(--bento-border)] text-[11px] sm:text-xs text-[var(--bento-text)]">
                          {bullets.map((feat) => (
                            <li key={feat} className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                              <span className="leading-snug">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => openSignup("artist", "membership")}
                        className={`w-full py-2.5 px-3 sm:px-4 rounded-md text-[11px] sm:text-xs font-['Space_Grotesk'] font-bold transition-colors cursor-pointer ${
                          isPremier
                            ? "bg-theme-accent text-white hover:opacity-95"
                            : "border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                        }`}
                      >
                        Choose {plan.label}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Separate Per-Release Campaign Activation Pricing */}
              <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 p-4 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                      PER-RELEASE CAMPAIGN ACTIVATION
                    </div>
                    <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)]">
                      Separate from membership — pay only when activating a release campaign
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)]">
                      Creating &amp; viewing releases is always free. Same activation rate for Pro &amp; Premier. DSP distribution is separate.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {activationTiers.map((pkgItem) => {
                    const fee = currency === "NGN" ? pkgItem.priceNGN : pkgItem.priceUSD;
                    return (
                      <div
                        key={pkgItem.key}
                        className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 sm:p-4 space-y-1.5 min-w-0"
                      >
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)] truncate">
                          {pkgItem.trackRangeLabel}
                        </div>
                        <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
                          {pkgItem.label}
                        </div>
                        <div className="font-['Space_Grotesk'] text-lg sm:text-xl font-extrabold text-[var(--bento-text)] tabular-nums tracking-tight">
                          {pkgItem.isFromPrice ? "From " : ""}
                          {formatHomepageCurrency(fee, currency)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =================================================================
          H. FINAL CTA — Obsidian & Warm Ivory Invitation
         ================================================================= */}
      <section
        aria-labelledby="final-cta-heading"
        className="border border-[#252525] bg-[#0B0B0B] text-[#F1EEE7] rounded-lg p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="space-y-2 max-w-2xl">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
            READY FOR YOUR NEXT RELEASE
          </div>
          <h2
            id="final-cta-heading"
            className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-extrabold text-[#F1EEE7] tracking-tight"
          >
            Put your music career in motion.
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
            Set up your Artist DNA in minutes, launch your next single or EP inside the Launch Room, and build durable creative momentum beyond drop day.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleOpenWorkspace}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-sm hover:opacity-95 transition-opacity cursor-pointer"
          >
            <span>{user ? "Go to Workspace" : "Create Artist Workspace"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("journal")}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-[#252525] bg-[#171717] hover:bg-[#252525] text-[#F1EEE7] font-['Space_Grotesk'] font-semibold text-sm transition-colors cursor-pointer"
          >
            <span>Explore KH / CULTURE</span>
          </button>
        </div>
      </section>
    </div>
  );
};
