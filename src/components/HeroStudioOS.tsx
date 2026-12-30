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
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
  Disc3,
  FileText,
  Fingerprint,
  Headphones,
  Home,
  Megaphone,
  Palette,
  Send,
  TrendingUp,
} from "lucide-react";
import {
  computeHomepagePlanSavings,
  formatHomepageCurrency,
  formatHomepagePlanPrice,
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
  HomepageSectionIndicatorRail,
  HomepageSectionNavItem,
  StageStepIndicator,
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
    Icon: Fingerprint,
  },
  {
    code: "02",
    title: "Release Launch Room",
    Icon: Disc3,
  },
  {
    code: "03",
    title: "Artwork & Content Studio",
    Icon: Palette,
  },
  {
    code: "04",
    title: "Documents & Press Kits",
    Icon: FileText,
  },
];

const WORKSPACE_ROOMS = [
  { code: "01", label: "Home", summary: "Release hub & priority feed", Icon: Home },
  { code: "02", label: "Creative", summary: "Releases, studio & calls", Icon: Palette },
  { code: "03", label: "My Work", summary: "Briefs, proofs & library", Icon: Briefcase },
  { code: "04", label: "Documents", summary: "EPKs, press kits & splits", Icon: FileText },
  { code: "05", label: "Membership", summary: "Pro, Premier & release kits", Icon: CreditCard },
];

const GROWTH_STAGES = [
  { code: "01", label: "Release", hint: "Masters, art & metadata", Icon: Disc3 },
  { code: "02", label: "Create", hint: "Covers, canvas & EPK", Icon: Palette },
  { code: "03", label: "Promote", hint: "Always-on promo packs", Icon: Megaphone },
  { code: "04", label: "Discover", hint: "Curators & artist links", Icon: Compass },
  { code: "05", label: "Grow", hint: "Direct audience momentum", Icon: TrendingUp },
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
  const [blogPage, setBlogPage] = useState(0);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [currency, setCurrency] = useState<BillingCurrency>("USD");
  const [activeRoomIdx, setActiveRoomIdx] = useState(0);
  const [activeGrowthIdx, setActiveGrowthIdx] = useState(0);
  const itemsPerPage = 2;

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

  const sectionNavItems = useMemo<HomepageSectionNavItem[]>(() => {
    const list: HomepageSectionNavItem[] = [];
    if (showSection("workflow")) list.push({ id: "post-release-momentum", code: "01", label: "Flow" });
    if (showSection("capabilities")) list.push({ id: "capabilities", code: "02", label: "System" });
    if (showSection("journal")) list.push({ id: "kh-culture", code: "03", label: "Culture" });
    if (showSection("membership")) list.push({ id: "membership", code: "04", label: "Plans" });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantConfig?.featuredSections]);

  const heroCopy = {
    eyebrow: /artists?.*business|brand/i.test(variantConfig?.heroEyebrow || "")
      ? "KEEDOHUB — CREATIVE HOME FOR MUSIC ARTISTS"
      : variantConfig?.heroEyebrow || "KEEDOHUB — YOUR MUSIC CAREER, IN MOTION",
    headline: /artists?.*business|brand/i.test(variantConfig?.artistHeadline || "")
      ? "Your music career, in motion."
      : variantConfig?.artistHeadline || "Your music career, in motion.",
    subheadline:
      variantConfig?.artistSubheadline ||
      "Creative infrastructure for your Artist DNA, releases, covers, and press.",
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

  const selectedRoom = WORKSPACE_ROOMS[activeRoomIdx] || WORKSPACE_ROOMS[0];
  const selectedGrowth = GROWTH_STAGES[activeGrowthIdx] || GROWTH_STAGES[0];

  return (
    <div className="space-y-10 sm:space-y-16 pb-12 sm:pb-20 text-left">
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
          <div className="px-4 sm:px-8 py-2.5 sm:py-3 border-b border-[var(--bento-border)] bg-[var(--bento-bg)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 bg-[#FF1E1E] inline-block shrink-0" aria-hidden="true" />
              <span className="font-mono text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--bento-muted)] truncate">
                {heroCopy.eyebrow}
              </span>
            </div>
            <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
              Independent Artists &amp; Listeners
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left: Direct Positioning + Primary & Secondary CTAs */}
            <div className="lg:col-span-7 p-4 sm:p-10 lg:p-12 flex flex-col justify-between gap-6 sm:gap-8 border-b lg:border-b-0 lg:border-r border-[var(--bento-border)]">
              <div className="space-y-4 sm:space-y-5">
                <h1
                  id="homepage-hero-heading"
                  className="font-['Space_Grotesk'] text-3xl sm:text-5xl xl:text-[3.5rem] font-extrabold tracking-tight text-[var(--bento-text)] leading-[1.03] max-w-2xl"
                >
                  {heroCopy.headline}
                </h1>

                <p className="text-sm sm:text-base text-[var(--bento-muted)] max-w-xl leading-relaxed">
                  {heroCopy.subheadline}
                </p>

                {/* Clarity bar answering What / Who — forced 2-col on mobile */}
                <dl className="grid grid-cols-2 gap-3 sm:gap-6 pt-3.5 border-t border-[var(--bento-border)]">
                  <div className="min-w-0">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF1E1E] font-bold">
                      Who it is for
                    </dt>
                    <dd className="text-[11px] sm:text-xs text-[var(--bento-text)] mt-1 leading-snug">
                      Independent artists &amp; listeners
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FF1E1E] font-bold">
                      What it holds
                    </dt>
                    <dd className="text-[11px] sm:text-xs text-[var(--bento-text)] mt-1 leading-snug">
                      Covers, audio, promo &amp; press
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-3.5">
                {/* Forced 2-col CTA grid on mobile */}
                <div className={HOMEPAGE_GRIDS.ctaGrid}>
                  <button
                    id="hero-primary-artist-cta"
                    type="button"
                    onClick={handleOpenWorkspace}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-md bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs sm:text-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <span className="truncate">{heroCopy.primaryCta}</span>
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  </button>

                  <button
                    id="hero-secondary-discover-cta"
                    type="button"
                    onClick={() => setActiveTab("trending")}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-[var(--bento-text)] font-['Space_Grotesk'] font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Headphones className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF1E1E] shrink-0" />
                    <span className="truncate">{heroCopy.secondaryCta}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openBriefModal("artist")}
                    className="col-span-2 sm:col-span-1 inline-flex min-h-[40px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>Submit Studio Brief</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--bento-border)] text-[10px] font-mono text-[var(--bento-subtle)]">
                  <div className="truncate">01 · Full Ownership</div>
                  <div className="truncate text-center">02 · 3000px Covers</div>
                  <div className="truncate text-right">03 · Press Vaults</div>
                </div>
              </div>
            </div>

            {/* Right: Custom Editorial Vector Illustration + Interactive 5-Room Indicator Grid */}
            <div className="lg:col-span-5 bg-[var(--bento-bg-deep)] text-[var(--bento-text)] flex flex-col justify-between transition-colors">
              <div className="flex-1 flex items-center justify-center bg-[var(--bento-bg-deep)]">
                <HeroCareerSystemVector />
              </div>

              <div className="p-4 sm:p-5 border-t border-[var(--bento-border)] bg-[var(--bento-card)] space-y-2.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bento-muted)]">
                  <span>FIVE WORKSPACE ROOMS · {selectedRoom.code} / 05</span>
                  <span className="text-[var(--accent-pill-text)] font-bold truncate">{selectedRoom.summary}</span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5" role="tablist" aria-label="Workspace rooms preview">
                  {WORKSPACE_ROOMS.map((room, idx) => {
                    const RoomIcon = room.Icon;
                    const active = idx === activeRoomIdx;
                    return (
                      <button
                        key={room.code}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveRoomIdx(idx)}
                        className={`px-2 py-2 rounded border text-left transition-colors cursor-pointer min-w-0 ${
                          idx === 4 ? "col-span-3 sm:col-span-1" : ""
                        } ${
                          active
                            ? "border-[var(--accent-color)] bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                            : "border-[var(--bento-border)] bg-[var(--bento-bg-deep)] text-[var(--bento-muted)] hover:border-[var(--accent-border)] hover:text-[var(--bento-text)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <RoomIcon className={`w-3 h-3 shrink-0 ${active ? "text-[var(--accent-pill-text)]" : ""}`} />
                          <span className="font-mono text-[9px] font-bold tabular-nums">{room.code}</span>
                        </div>
                        <div className="font-['Space_Grotesk'] text-[11px] font-bold truncate mt-1">
                          {room.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Interactive Section Index & Live Scroll Indicator Rail */}
      <HomepageSectionIndicatorRail items={sectionNavItems} variant="classic" />

      {/* =================================================================
          B. THE ARTIST GROWTH SYSTEM — Vector + Interactive 5-Stage Mobile Grid
         ================================================================= */}
      {showSection("workflow") && (
        <section id="post-release-momentum" aria-labelledby="growth-system-heading" className="space-y-4 sm:space-y-6">
          <HomepageSectionHeader
            kicker="01 / THE ARTIST GROWTH SYSTEM"
            title="Release → Create → Promote → Discover → Grow"
            headingId="growth-system-heading"
            description="Creative & promo infrastructure around every release."
          />

          <ArtistGrowthSystemVector />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bento-muted)]">
              <span>Active Stage · {selectedGrowth.code} {selectedGrowth.label}</span>
              <StageStepIndicator
                total={GROWTH_STAGES.length}
                current={activeGrowthIdx}
                onSelect={setActiveGrowthIdx}
                ariaLabel="Growth system stages"
              />
            </div>

            <div className={HOMEPAGE_GRIDS.growthSystem} role="tablist" aria-label="Five career growth stages">
              {GROWTH_STAGES.map((stage, idx) => {
                const StageIcon = stage.Icon;
                const active = idx === activeGrowthIdx;
                const passed = idx <= activeGrowthIdx;
                return (
                  <button
                    key={stage.code}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveGrowthIdx(idx)}
                    className={`rounded-lg border p-3 text-left transition-colors cursor-pointer min-w-0 flex flex-col justify-between gap-2 ${
                      idx === 4 ? "col-span-2 md:col-span-1" : ""
                    } ${
                      active
                        ? "border-[#FF1E1E] bg-[var(--bento-elevated)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)]"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold text-[#FF1E1E] tabular-nums">
                          {stage.code}
                        </span>
                        <StageIcon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active ? "text-[#FF1E1E]" : "text-[var(--bento-subtle)]"
                          }`}
                        />
                      </div>
                      <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
                        {stage.label}
                      </div>
                      <div className="text-[11px] text-[var(--bento-muted)] truncate">
                        {stage.hint}
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`block h-0.5 w-full transition-colors ${
                        passed ? "bg-[#FF1E1E]" : "bg-[var(--bento-border)]"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* =================================================================
          C. CREATIVE INFRASTRUCTURE — 4 Concise Core Workflow Cards
         ================================================================= */}
      {showSection("capabilities") && (
        <section id="capabilities" aria-labelledby="infrastructure-heading" className="space-y-4 sm:space-y-6">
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
            {INFRASTRUCTURE_CAPABILITIES.map((cap) => {
              const CapIcon = cap.Icon;
              return (
                <button
                  key={cap.code}
                  type="button"
                  onClick={() => setActiveTab("for-artists")}
                  className={`${HOMEPAGE_CARD_BASE} group p-3.5 sm:p-5 gap-3 justify-between text-left hover:border-[#FF1E1E] cursor-pointer min-w-0`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] flex items-center justify-center text-[#FF1E1E]">
                      <CapIcon className="w-4 h-4" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] sm:text-[11px] font-bold text-[#FF1E1E] tabular-nums">
                        {cap.code}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--bento-subtle)] group-hover:text-[#FF1E1E] transition-colors" />
                    </div>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {cap.title}
                  </h3>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================
          D. KH CULTURE — Normalized Editorial Grid (Real Content Only)
         ================================================================= */}
      {showSection("journal") && (
        <section id="kh-culture" aria-labelledby="culture-heading" className="space-y-4 sm:space-y-6">
          <HomepageSectionHeader
            kicker="03 / KH CULTURE"
            title="Culture, Craft & Release Intelligence"
            headingId="culture-heading"
            action={
              <div className="flex flex-wrap items-center gap-3">
                {blogPosts.length > itemsPerPage && (
                  <div className="flex items-center gap-2">
                    <StageStepIndicator
                      total={totalPages}
                      current={blogPage}
                      onSelect={setBlogPage}
                      ariaLabel="Culture article pages"
                    />
                    <div className="flex items-center gap-1">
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
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab("journal")}
                  className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)] hover:text-[#FF1E1E] transition-colors cursor-pointer whitespace-nowrap"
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
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:gap-5">
              {currentBlogPosts.map((post, idx) => (
                <article
                  key={post.id}
                  className={`${HOMEPAGE_CARD_BASE} hover:border-[var(--accent-border)] overflow-hidden group min-w-0`}
                >
                  <button
                    type="button"
                    onClick={() => navigateToJournalSlug(post.slug, setActiveTab)}
                    className="text-left block w-full cursor-pointer flex-1"
                  >
                    <div className="border-b border-[var(--bento-border)] overflow-hidden relative">
                      <EditorialThumbnail
                        article={post}
                        aspectClassName="aspect-[16/10]"
                        imgClassName="transition-transform duration-500 group-hover:scale-[1.02]"
                      />
                      <span className="absolute top-2 left-2 bg-black/80 text-white font-mono text-[9px] font-bold px-1.5 py-0.5 tabular-nums">
                        0{blogPage * itemsPerPage + idx + 1}
                      </span>
                    </div>
                    <div className="p-2.5 sm:p-5 space-y-1.5 sm:space-y-2">
                      <div className="flex items-center justify-between gap-1.5 font-mono text-[9px] sm:text-[10px] uppercase tracking-wider">
                        <span className="text-[#FF1E1E] font-bold truncate">
                          {post.pillarLabel}
                        </span>
                        <span className="text-[var(--bento-subtle)] shrink-0 tabular-nums">{post.readTime}</span>
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-xs sm:text-base font-bold text-[var(--bento-text)] leading-snug line-clamp-2 group-hover:text-[var(--accent-pill-text)] transition-colors">
                        {post.title}
                      </h3>
                    </div>
                  </button>
                  <div className="px-2.5 sm:px-5 py-2 sm:py-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[10px] sm:text-[11px] font-mono text-[var(--bento-subtle)]">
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
            <div className={`${HOMEPAGE_CARD_BASE} p-4 sm:p-5 sm:flex-row sm:items-center gap-4`}>
              <div className="space-y-0.5">
                <div className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)]">
                  Editorial dispatches &amp; release playbooks live in KH / CULTURE
                </div>
                <p className="text-xs text-[var(--bento-muted)]">
                  Verified artist guides and release intelligence.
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
        <section id="membership" aria-labelledby="membership-heading" className="space-y-4 sm:space-y-6">
          <HomepageSectionHeader
            kicker="04 / MEMBERSHIP"
            title="Plans built for your release pace"
            headingId="membership-heading"
            description="Daily career tools plus 25%–50% off every Release Campaign Kit."
          />

          {/* Billing Controls — forced 2-col grid on mobile */}
          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2 sm:gap-3">
            <div className="grid grid-cols-2 sm:inline-flex items-center rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1">
              {(["monthly", "annual"] as const).map((interval) => (
                <button
                  key={interval}
                  type="button"
                  onClick={() => setBillingInterval(interval)}
                  className={`px-2 sm:px-3 py-1.5 rounded text-[10px] sm:text-[11px] font-['Space_Grotesk'] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                    billingInterval === interval
                      ? "bg-[var(--bento-card)] text-[var(--bento-text)] border border-[var(--bento-border)]"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {interval === "monthly" ? "Monthly" : "Annual (-17%)"}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:inline-flex items-center rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-1">
              {(["USD", "NGN"] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-2 sm:px-3 py-1.5 rounded font-mono text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
            <div className="space-y-4 sm:space-y-5">
              <div className={HOMEPAGE_GRIDS.membershipTwo}>
                {[proPlan, premierPlan].map((plan, idx) => {
                  const isPremier = plan.plan === "artist_premier" || plan.tier === "premier";
                  const savings = computeHomepagePlanSavings(plan, currency);
                  const studioLimit =
                    typeof plan.contentStudioMonthlyLimit === "number"
                      ? plan.contentStudioMonthlyLimit
                      : isPremier
                      ? 100
                      : 25;
                  const discountPct = isPremier ? 50 : 25;
                  const bullets = isPremier
                    ? [
                        "Everything in Artist Pro",
                        "Priority queue & teams",
                        "50% off every Release Kit",
                      ]
                    : [
                        "Unlimited curator pitches",
                        "Fan CRM & Pro EPKs",
                        "25% off every Release Kit",
                      ];

                  return (
                    <div
                      key={plan.plan}
                      className={`${HOMEPAGE_CARD_BASE} overflow-hidden min-w-0 ${
                        isPremier
                          ? "border-[#FF1E1E]/70 bg-[var(--bento-bg)]"
                          : "bg-[var(--bento-card)]"
                      }`}
                    >
                      {/* Top indicator bar */}
                      <div
                        aria-hidden="true"
                        className={`h-1 w-full ${isPremier ? "bg-[#FF1E1E]" : "bg-[var(--bento-border)]"}`}
                      />
                      <div className="p-3 sm:p-6 flex-1 flex flex-col justify-between gap-3.5 sm:gap-4 min-w-0">
                        <div className="space-y-3 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
                            <div className="min-w-0">
                              <span
                                className={`font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.14em] font-bold block truncate ${
                                  isPremier ? "text-[#FF1E1E]" : "text-[var(--bento-subtle)]"
                                }`}
                              >
                                0{idx + 1} · {isPremier ? "TEAMS & PRIORITY" : "CORE STUDIO"}
                              </span>
                              <h3 className="font-['Space_Grotesk'] text-sm sm:text-xl font-bold text-[var(--bento-text)] mt-0.5 truncate">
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
                                  Save {savings.pct}%
                                </span>
                              ) : savings.amount > 0 ? (
                                <span className="block font-mono text-[9px] sm:text-[10px] text-[var(--bento-subtle)] tabular-nums truncate">
                                  {formatHomepageCurrency(savings.annualAmount, currency)}/yr
                                </span>
                              ) : null}
                            </div>
                          </div>

                          {/* Metric indicators: inline key/value rows on mobile, 3-col centered on sm+ */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2 rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2 sm:p-2.5 text-left sm:text-center">
                            <div className="flex sm:block items-center justify-between gap-2">
                              <div className="font-mono text-[9px] uppercase text-[var(--bento-subtle)]">Release Kits</div>
                              <div className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-emerald-500 tabular-nums">
                                {discountPct}% off
                              </div>
                            </div>
                            <div className="flex sm:block items-center justify-between gap-2">
                              <div className="font-mono text-[9px] uppercase text-[var(--bento-subtle)]">Studio</div>
                              <div className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] tabular-nums">
                                {studioLimit}/mo
                              </div>
                            </div>
                            <div className="flex sm:block items-center justify-between gap-2">
                              <div className="font-mono text-[9px] uppercase text-[var(--bento-subtle)]">Briefs</div>
                              <div className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] tabular-nums">
                                {plan.productionRequests}/mo
                              </div>
                            </div>
                          </div>

                          <ul className="space-y-1.5 pt-2 border-t border-[var(--bento-border)] text-[11px] sm:text-xs text-[var(--bento-text)]">
                            {bullets.map((feat) => (
                              <li key={feat} className="flex items-start gap-1.5 sm:gap-2">
                                <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF1E1E] shrink-0 mt-0.5" />
                                <span className="leading-snug">{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          type="button"
                          onClick={() => openSignup("artist", "membership")}
                          className={`w-full min-h-[42px] py-2 px-2.5 sm:px-4 rounded-md text-[11px] sm:text-xs font-['Space_Grotesk'] font-bold transition-colors cursor-pointer truncate ${
                            isPremier
                              ? "bg-theme-accent text-white hover:opacity-95"
                              : "border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                          }`}
                        >
                          Choose {plan.label}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Separate Per-Release Campaign Activation Pricing */}
              <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)]/40 p-3.5 sm:p-6 space-y-3 sm:space-y-4">
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                    PER-RELEASE CAMPAIGN ACTIVATION
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-[var(--bento-text)]">
                    Pay only when you launch
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)]">
                    Planning is free. Pro saves 25%, Premier saves 50%. DSP separate.
                  </p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
                  {activationTiers.map((pkgItem, idx) => {
                    const fee = currency === "NGN" ? pkgItem.priceNGN : pkgItem.priceUSD;
                    const proFee = currency === "NGN" ? Math.round(fee * 0.75) : Math.round(fee * 0.75 * 100) / 100;
                    const premierFee = currency === "NGN" ? Math.round(fee * 0.5) : Math.round(fee * 0.5 * 100) / 100;
                    return (
                      <div
                        key={pkgItem.key}
                        className="rounded-md border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 sm:p-4 space-y-1.5 min-w-0"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                          <span className="truncate">{pkgItem.trackRangeLabel}</span>
                          <span className="text-[#FF1E1E] font-bold tabular-nums shrink-0">0{idx + 1}</span>
                        </div>
                        <div className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
                          {pkgItem.label}
                        </div>
                        <div className="font-['Space_Grotesk'] text-base sm:text-xl font-extrabold text-[var(--bento-text)] tabular-nums tracking-tight">
                          {pkgItem.isFromPrice ? "From " : ""}
                          {formatHomepageCurrency(fee, currency)}
                        </div>
                        <div className="font-mono text-[9px] sm:text-[10px] text-[var(--bento-muted)] tabular-nums truncate">
                          Pro {formatHomepageCurrency(proFee, currency)} · Premier {formatHomepageCurrency(premierFee, currency)}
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
        className="border border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-text)] rounded-lg p-5 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6 transition-colors"
      >
        <div className="space-y-1.5 sm:space-y-2 max-w-2xl">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--accent-pill-text)] font-bold">
            READY FOR YOUR NEXT RELEASE
          </div>
          <h2
            id="final-cta-heading"
            className="font-['Space_Grotesk'] text-xl sm:text-3xl font-extrabold text-[var(--bento-text)] tracking-tight"
          >
            Put your music career in motion.
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)]">
            Set up your Artist DNA and ship your next release.
          </p>
        </div>

        <div className={`${HOMEPAGE_GRIDS.ctaGrid} shrink-0`}>
          <button
            type="button"
            onClick={handleOpenWorkspace}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-md bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs sm:text-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <span className="truncate">{user ? "Go to Workspace" : "Create Workspace"}</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("journal")}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] text-[var(--bento-text)] font-['Space_Grotesk'] font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="truncate">Explore KH / CULTURE</span>
          </button>
        </div>
      </section>
    </div>
  );
};
