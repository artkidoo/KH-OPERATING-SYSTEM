import React, { useEffect, useMemo, useState } from "react";
import {
  ActiveTab,
  HomepageSharedContentBundle,
  HomepageVariantConfig,
  PortfolioCaseStudy,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Disc3,
  Headphones,
  Send,
} from "lucide-react";
import {
  formatMonthlyPriceSummary,
  formatStorageQuotaLabel,
  hasNoticeBanner,
  navigateToJournalSlug,
  navigateToPortfolioSlug,
  resolveHomepagePlanPair,
  resolveHomepagePortfolioCards,
} from "./homepage/HomepageSharedHelpers";
import { EditorialThumbnail } from "./culture/EditorialThumbnail";
import { HeroCareerSystemVector } from "./homepage/HeroCareerSystemVector";
import {
  HOMEPAGE_CARD_BASE,
  HOMEPAGE_CARD_INTERACTIVE,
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

const GROWTH_SYSTEM_STEPS = [
  {
    num: "01",
    stage: "Release",
    title: "Structure Release Architecture",
    detail:
      "Lock metadata, tracks, WAV masters, split sheets, and rollout dates inside the Release Launch Room.",
  },
  {
    num: "02",
    stage: "Create",
    title: "Produce Artwork & Promo Kits",
    detail:
      "Generate 3000×3000 DSP-ready cover direction, visualizers, and press assets matched to your Artist DNA.",
  },
  {
    num: "03",
    stage: "Promote",
    title: "Sustain Content Cadence",
    detail:
      "Plan hooks, teasers, and post-drop storytelling inside the Content Engine so momentum continues past week one.",
  },
  {
    num: "04",
    stage: "Discover",
    title: "Reach Curators & Listeners",
    detail:
      "Publish opt-in release showcases, pitch directly to verified curators, and answer vetted industry calls.",
  },
  {
    num: "05",
    stage: "Grow",
    title: "Convert Direct Audience",
    detail:
      "Build consented fan relationships, organize collaborator pitches, and follow clear next career actions.",
  },
];

const INFRASTRUCTURE_CAPABILITIES = [
  {
    code: "01",
    title: "Artist Identity & DNA",
    summary:
      "Unify stage positioning, genre palette, sonic references, biography variants, visual guardrails, and press kit anchors in one living record.",
    outputs: "Sonic profile · Visual mood · Press bio · EPK base",
  },
  {
    code: "02",
    title: "Release Launch Room",
    summary:
      "Manage singles, EPs, and albums across every stage—from pre-release cover approval through release-day delivery and follow-through.",
    outputs: "7-Pillar readiness · Tracklist & WAV vault · Timeline",
  },
  {
    code: "03",
    title: "Artwork & Creative Production",
    summary:
      "Commission studio-managed cover art and campaign deliverables or develop visual directions in Artwork Studio with full revision history.",
    outputs: "3000×3000 sRGB masters · Motion loops · Review rooms",
  },
  {
    code: "04",
    title: "Content Engine",
    summary:
      "Turn each track into structured pre-save teasers, acoustic cuts, behind-the-stem breakdowns, and calendar-ready promo angles.",
    outputs: "Release calendar · Gap detector · Platform hooks",
  },
  {
    code: "05",
    title: "Promotional Planning & Documents",
    summary:
      "Generate and store essential career paperwork—producer split sheets, management agreements, pitch decks, and electronic press kits.",
    outputs: "Split sheets · EPK dossiers · Contracts & pitches",
  },
  {
    code: "06",
    title: "Career Management & Next Actions",
    summary:
      "Surface prioritized career tasks, review deliverables in the Client Review Room, and track curator submissions and fan signups cleanly.",
    outputs: "Career map · Client Review Room · Fan CRM",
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

  const [fetchedPortfolio, setFetchedPortfolio] = useState<PortfolioCaseStudy[]>([]);
  const [portfolioResolved, setPortfolioResolved] = useState<boolean>(
    sharedContent?.portfolio !== undefined
  );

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

  const discoveredArtists = useMemo(
    () => (Array.isArray(sharedContent?.discoveredArtists) ? sharedContent.discoveredArtists : []),
    [sharedContent?.discoveredArtists]
  );

  const discoveredReleases = useMemo(
    () => (Array.isArray(sharedContent?.discoveredReleases) ? sharedContent.discoveredReleases : []),
    [sharedContent?.discoveredReleases]
  );

  const publishedOpportunities = useMemo(
    () =>
      Array.isArray(sharedContent?.publishedOpportunities)
        ? sharedContent.publishedOpportunities
        : [],
    [sharedContent?.publishedOpportunities]
  );

  const { freePlan, proPlan } = useMemo(
    () => resolveHomepagePlanPair(sharedContent?.membershipPlans, activeRole),
    [sharedContent?.membershipPlans, activeRole]
  );

  const showSection = (id: HomepageVariantConfig["featuredSections"][number]) =>
    !variantConfig?.featuredSections?.length || variantConfig.featuredSections.includes(id);

  const heroCopy = {
    eyebrow: /artists?.*business|brand/i.test(variantConfig?.heroEyebrow || "")
      ? "KEEDOHUB — ARTIST CAREER OPERATING PLATFORM"
      : variantConfig?.heroEyebrow || "KEEDOHUB — YOUR MUSIC CAREER, IN MOTION",
    headline: /artists?.*business|brand/i.test(variantConfig?.artistHeadline || "")
      ? "Your music career, in motion."
      : variantConfig?.artistHeadline || "Your music career, in motion.",
    subheadline:
      variantConfig?.artistSubheadline ||
      "The Artist Career Operating Platform for independent music artists. Structure your Artist DNA, prepare releases, produce 3000px cover artwork and promo campaigns, discover opportunities, and grow real audiences.",
    primaryCta: user ? "Open Artist Workspace" : variantConfig?.primaryCtaLabel || "Start as an Artist",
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

  const handleNavigatePublicArtist = (slug: string) => {
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "public-artist", slug }, "", `/artist/${encodeURIComponent(slug)}`);
    }
    setActiveTab("public-artist");
  };

  const handleNavigatePublicRelease = (slug: string) => {
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "public-release", slug }, "", `/r/${encodeURIComponent(slug)}`);
    }
    setActiveTab("public-release");
  };

  const hasDiscoveryItems =
    discoveredArtists.length > 0 || discoveredReleases.length > 0 || portfolioCards.length > 0;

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

                {/* Clarity bar answering What / Who / Problems Solved / Why Join */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-4 border-t border-[var(--bento-border)]">
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF1E1E] font-bold">
                      Who it is for
                    </dt>
                    <dd className="text-xs text-[var(--bento-text)] mt-1 leading-snug">
                      Independent &amp; emerging recording artists—plus listeners discovering new releases.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF1E1E] font-bold">
                      What it solves
                    </dt>
                    <dd className="text-xs text-[var(--bento-text)] mt-1 leading-snug">
                      Replaces scattered release docs, stalled post-drop promo, and disconnected creative briefs.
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

              <div className="p-5 sm:p-6 border-t border-[#252525] bg-[#0B0B0B] space-y-2.5">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#A1A1AA]">
                  <span>ONE CAREER SYSTEM</span>
                  <span className="text-[#FF1E1E] font-bold">RELEASE → GROW</span>
                </div>
                <p className="text-xs text-[#F1EEE7] leading-relaxed">
                  Unite Artist DNA, Launch Room timelines, visual production, ongoing promo content, curator outreach, and fan capture—without leaving your release hub.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================
          B. THE ARTIST GROWTH SYSTEM — Normalized 2 -> 3 -> 5 Responsive Grid
         ================================================================= */}
      {showSection("workflow") && (
        <section id="post-release-momentum" aria-labelledby="growth-system-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="01 / THE ARTIST GROWTH SYSTEM"
            title="Release → Create → Promote → Discover → Grow"
            headingId="growth-system-heading"
            description="Distribution gets your song on streaming platforms. KeedoHub powers the creative and promotional infrastructure around every release."
          />

          <div className={HOMEPAGE_GRIDS.growthSystem}>
            {GROWTH_SYSTEM_STEPS.map((item, idx) => (
              <div
                key={item.num}
                className={`${HOMEPAGE_CARD_BASE} p-4 sm:p-5 gap-4 hover:bg-[var(--bento-card-hover)] ${
                  idx === GROWTH_SYSTEM_STEPS.length - 1
                    ? "col-span-2 md:col-span-2 lg:col-span-1"
                    : ""
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-[11px] font-bold">
                    <span className="text-[#FF1E1E]">{item.num}</span>
                    <span className="uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
                      {item.stage}
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================
          C. CREATIVE INFRASTRUCTURE — Normalized 2 -> 3 Responsive Grid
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
              <div key={cap.code} className={`${HOMEPAGE_CARD_BASE} p-4 sm:p-6 gap-4`}>
                <div className="space-y-2">
                  <div className="font-mono text-[11px] font-bold text-[#FF1E1E]">{cap.code}</div>
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-lg font-bold text-[var(--bento-text)] leading-snug">
                    {cap.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                    {cap.summary}
                  </p>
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
          D. ARTIST DISCOVERY — Normalized 2 -> 4 Responsive Card Grids
         ================================================================= */}
      {showSection("portfolio") && (
        <section id="discovery" aria-labelledby="discovery-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="03 / ARTIST DISCOVERY"
            title="Artists, releases & approved visual direction"
            headingId="discovery-heading"
            action={
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab("trending")}
                  className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)] hover:text-[#FF1E1E] transition-colors cursor-pointer"
                >
                  <span>Open Discovery Network</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("portfolio")}
                  className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
                >
                  <span>Portfolio</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            }
          />

          {!portfolioResolved && !hasDiscoveryItems ? (
            <ResourceCardGridSkeleton count={4} />
          ) : hasDiscoveryItems ? (
            <div className="space-y-8">
              {/* Public Opted-In Releases */}
              {discoveredReleases.length > 0 && (
                <div className="space-y-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
                    Public Releases
                  </div>
                  <div className={HOMEPAGE_GRIDS.discoveryFour}>
                    {discoveredReleases.map((rel, idx) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => handleNavigatePublicRelease(rel.slug)}
                        className={`${HOMEPAGE_CARD_INTERACTIVE} overflow-hidden group ${
                          discoveredReleases.length % 2 === 1 && idx === discoveredReleases.length - 1
                            ? "col-span-2 lg:col-span-1"
                            : ""
                        }`}
                      >
                        <div className="w-full">
                          <div className="aspect-[16/10] w-full bg-[var(--bento-elevated)] border-b border-[var(--bento-border)] overflow-hidden flex items-center justify-center">
                            {rel.coverUrl ? (
                              <img
                                src={rel.coverUrl}
                                alt={`${rel.title} cover`}
                                className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                                loading="lazy"
                              />
                            ) : (
                              <Disc3 className="w-7 h-7 text-[#FF1E1E]" />
                            )}
                          </div>
                          <div className="p-4 space-y-1.5">
                            <div className="font-mono text-[10px] uppercase tracking-wider text-[#FF1E1E] font-bold truncate">
                              {rel.releaseType} · {rel.genre || "Music"}
                            </div>
                            <h3 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-1 group-hover:text-[var(--accent-pill-text)]">
                              {rel.title}
                            </h3>
                            <p className="text-xs text-[var(--bento-muted)] truncate">
                              {rel.artistName}
                            </p>
                          </div>
                        </div>
                        <div className="w-full px-4 py-2.5 border-t border-[var(--bento-border)] flex items-center justify-between font-mono text-[10px] text-[var(--bento-subtle)]">
                          <span>Open Release</span>
                          <ArrowUpRight className="w-3.5 h-3.5 group-hover:text-[#FF1E1E]" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Opt-In Artist Profiles */}
              {discoveredArtists.length > 0 && (
                <div className="space-y-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--bento-subtle)]">
                    Active Artist Profiles
                  </div>
                  <div className={HOMEPAGE_GRIDS.discoveryFour}>
                    {discoveredArtists.map((artist, idx) => (
                      <button
                        key={artist.workspaceId}
                        type="button"
                        onClick={() => handleNavigatePublicArtist(artist.slug)}
                        className={`${HOMEPAGE_CARD_INTERACTIVE} p-4 sm:p-5 gap-3 group ${
                          discoveredArtists.length % 2 === 1 && idx === discoveredArtists.length - 1
                            ? "col-span-2 lg:col-span-1"
                            : ""
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#FF1E1E] font-bold truncate">
                            {artist.genre || "Independent Artist"}
                          </div>
                          <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] truncate group-hover:text-[var(--accent-pill-text)]">
                            {artist.stageName}
                          </h3>
                          <p className="text-xs text-[var(--bento-muted)] truncate">
                            {artist.location || "Public Roster"}
                          </p>
                        </div>
                        <div className="pt-2.5 border-t border-[var(--bento-border)] flex items-center justify-between font-mono text-[10px] text-[var(--bento-subtle)]">
                          <span>
                            {artist.releasesCount} {artist.releasesCount === 1 ? "release" : "releases"}
                          </span>
                          <ArrowUpRight className="w-3.5 h-3.5 group-hover:text-[#FF1E1E]" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Approved Studio Portfolio Work */}
              {portfolioCards.length > 0 && (
                <div className={HOMEPAGE_GRIDS.discoveryFour}>
                  {portfolioCards.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateToPortfolioSlug(item.slug, setActiveTab)}
                      className={`${HOMEPAGE_CARD_INTERACTIVE} overflow-hidden group ${
                        portfolioCards.length % 2 === 1 && idx === portfolioCards.length - 1
                          ? "col-span-2 lg:col-span-1"
                          : ""
                      }`}
                    >
                      <div className="w-full">
                        <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--bento-bg)] border-b border-[var(--bento-border)]">
                          <img
                            src={item.image}
                            alt={item.alt}
                            className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                            loading="lazy"
                          />
                        </div>
                        <div className="p-4 space-y-1.5">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#FF1E1E] font-bold truncate">
                            {item.tag}
                          </div>
                          <h3 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-2">
                            {item.title}
                          </h3>
                          <p className="text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="w-full px-4 py-2.5 border-t border-[var(--bento-border)] flex items-center justify-between font-mono text-[10px] text-[var(--bento-subtle)]">
                        <span>View Case Study</span>
                        <ArrowRight className="w-3 h-3 group-hover:text-[#FF1E1E]" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className={`${HOMEPAGE_CARD_BASE} p-6 sm:p-8 sm:flex-row sm:items-center gap-6`}>
              <div className="space-y-2 max-w-xl">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                  Real Opt-In Roster
                </div>
                <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  KeedoHub showcases only verified, opted-in artists and releases
                </h3>
                <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                  We never display fabricated profiles or invented stream metrics. Publish your Artist DNA or enable public showcase on a scheduled release to appear across KeedoHub Discovery.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("trending")}
                  className="px-4 py-2.5 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer"
                >
                  Browse Discovery
                </button>
                <button
                  type="button"
                  onClick={handleOpenWorkspace}
                  className="px-4 py-2.5 rounded-md bg-theme-accent text-white text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  Publish Artist Profile
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =================================================================
          E. KH CULTURE — Normalized 2 -> 3 Editorial Grid (Real Content Only)
         ================================================================= */}
      {showSection("journal") && (
        <section id="kh-culture" aria-labelledby="culture-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="04 / KH CULTURE"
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
          F. OPPORTUNITIES — Normalized Responsive Grid
         ================================================================= */}
      <section id="opportunities" aria-labelledby="opportunities-heading" className="space-y-6">
        <HomepageSectionHeader
          kicker="05 / OPPORTUNITIES & CURATORS"
          title="Find verified opportunities, curators & collaborators"
          headingId="opportunities-heading"
          action={
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleOpenWorkspace}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-theme-accent text-white text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Open Opportunities</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("journal")}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
              >
                <span>Opportunity Radar</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        />

        {publishedOpportunities.length > 0 ? (
          <div
            className={
              publishedOpportunities.length >= 4
                ? HOMEPAGE_GRIDS.discoveryFour
                : HOMEPAGE_GRIDS.editorialThree
            }
          >
            {publishedOpportunities.map((opp, idx) => (
              <div
                key={opp.id}
                className={`${HOMEPAGE_CARD_BASE} p-4 sm:p-6 gap-4 ${
                  publishedOpportunities.length % 2 === 1 && idx === 0
                    ? "col-span-2 lg:col-span-1"
                    : ""
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className="text-[#FF1E1E] font-bold truncate">
                      {opp.opportunityType.replace(/_/g, " ")}
                    </span>
                    <span className="text-[var(--bento-subtle)] shrink-0 truncate">
                      {opp.organizationName}
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {opp.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] line-clamp-3 leading-relaxed">
                    {opp.summary}
                  </p>
                </div>
                <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                  <span>
                    {opp.deadline
                      ? `Deadline ${opp.deadline.slice(0, 10)}`
                      : opp.location || "Open Call"}
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenWorkspace}
                    className="text-[var(--bento-text)] hover:text-[#FF1E1E] font-bold cursor-pointer"
                  >
                    Apply →
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={HOMEPAGE_GRIDS.editorialThree}>
            {[
              {
                code: "01",
                type: "Verified Playlist Submissions",
                desc: "Pitch ready tracks from your Release Launch Room to verified editorial and independent curators with clear genre fit and feedback loops.",
                note: "Direct Launch Room Pitch",
              },
              {
                code: "02",
                type: "Editorial, Sync & Festival Calls",
                desc: "Track vetted sync briefs, live showcase applications, and artist grants curated by KeedoHub Growth & Culture without pay-for-placement promises.",
                note: "Vetted Eligibility",
              },
              {
                code: "03",
                type: "Collaborator Discovery",
                desc: "Mark your Artist DNA open for collaborations across vocals, production, mixing, songwriting, and visual direction.",
                note: "Opt-In Artist Network",
              },
            ].map((row, idx) => (
              <div
                key={row.type}
                className={`${HOMEPAGE_CARD_BASE} p-4 sm:p-6 gap-4 ${
                  idx === 2 ? "col-span-2 lg:col-span-1" : ""
                }`}
              >
                <div className="space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF1E1E] font-bold">
                    {row.code} · {row.type}
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                    {row.desc}
                  </p>
                </div>
                <div className="pt-3 border-t border-[var(--bento-border)] font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                  {row.note}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* =================================================================
          G. MEMBERSHIP — Normalized 2-Column Comparison Grid (Mobile + Desktop)
         ================================================================= */}
      {showSection("membership") && (
        <section id="membership" aria-labelledby="membership-heading" className="space-y-6">
          <HomepageSectionHeader
            kicker="06 / MEMBERSHIP"
            title="Transparent plans built for your release pace"
            headingId="membership-heading"
            description="Start free with full Release Launch Room & Artist DNA tooling. Upgrade to Artist Pro when your rollout demands higher studio throughput and vault capacity."
          />

          {isLoading ? (
            <MembershipGridSkeleton />
          ) : (
            <div className={HOMEPAGE_GRIDS.membershipTwo}>
              {/* Artist Free */}
              <div className={`${HOMEPAGE_CARD_BASE} p-4 sm:p-7 gap-5`}>
                <div className="space-y-3 sm:space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-3">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--bento-subtle)] block">
                        STARTER TIER
                      </span>
                      <h3 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)] mt-0.5">
                        {freePlan.label}
                      </h3>
                    </div>
                    <div className="font-['Space_Grotesk'] text-lg sm:text-2xl font-extrabold text-[var(--bento-text)]">
                      {formatMonthlyPriceSummary(freePlan)}
                    </div>
                  </div>
                  <p className="text-[11px] sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                    {freePlan.blurb}
                  </p>
                  <ul className="space-y-2 pt-3 border-t border-[var(--bento-border)] text-[11px] sm:text-xs text-[var(--bento-text)]">
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>{formatStorageQuotaLabel(freePlan.storageMB)} Master &amp; Asset Vault</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>Up to {freePlan.productionRequests} studio briefs / cycle</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>{freePlan.revisions} revision rounds per deliverable</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>Artist DNA, Launch Room &amp; EPK tools</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openSignup("artist")}
                  className="w-full py-2.5 px-3 sm:px-4 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-[11px] sm:text-xs font-['Space_Grotesk'] font-bold text-[var(--bento-text)] transition-colors cursor-pointer"
                >
                  Start with Artist Free
                </button>
              </div>

              {/* Artist Pro */}
              <div className={`${HOMEPAGE_CARD_BASE} bg-[var(--bento-bg)] p-4 sm:p-7 gap-5`}>
                <div className="space-y-3 sm:space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-3">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF1E1E] font-bold block">
                        RECOMMENDED · PRO
                      </span>
                      <h3 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)] mt-0.5">
                        {proPlan.label}
                      </h3>
                    </div>
                    <div className="font-['Space_Grotesk'] text-lg sm:text-2xl font-extrabold text-[var(--bento-text)]">
                      {formatMonthlyPriceSummary(proPlan)}
                    </div>
                  </div>
                  <p className="text-[11px] sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                    {proPlan.blurb}
                  </p>
                  <ul className="space-y-2 pt-3 border-t border-[var(--bento-border)] text-[11px] sm:text-xs text-[var(--bento-text)]">
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>{formatStorageQuotaLabel(proPlan.storageMB)} release &amp; stem vault</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>Up to {proPlan.productionRequests} managed studio requests</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>{proPlan.revisions} revisions + priority QA turnaround</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                      <span>Unlimited Fan CRM &amp; curator pitches</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openSignup("artist", "membership")}
                  className="w-full py-2.5 px-3 sm:px-4 rounded-md bg-theme-accent text-white text-[11px] sm:text-xs font-['Space_Grotesk'] font-bold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  Upgrade to {proPlan.label}
                </button>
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
