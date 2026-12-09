import React, { useEffect, useState } from "react";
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
  Check,
  Music2,
  Building2,
  Send,
  Layers,
  Disc3,
  Sparkles,
  FileText,
  Video,
} from "lucide-react";
import coverArtSpecimen from "../assets/images/cover_art_direction_1796392256034.jpg";
import releaseCampaignSpecimen from "../assets/images/release_campaign_system_1796392257820.jpg";
import brandIdentitySpecimen from "../assets/images/brand_identity_system_1796392258397.jpg";
import executiveDossierSpecimen from "../assets/images/executive_dossier_system_1796392258545.jpg";
import {
  PortfolioGridSkeleton,
  ResourceCardGridSkeleton,
  MembershipGridSkeleton,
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

  const publishedPortfolio =
    sharedContent?.portfolio !== undefined ? sharedContent.portfolio : fetchedPortfolio;

  useEffect(() => {
    if (sharedContent?.portfolio !== undefined) return;
    let active = true;
    api.publicContent
      .getPortfolio()
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.items)) setFetchedPortfolio(res.items);
      })
      .catch(() => {
        // Offline/fallback cleanly keeps illustrative specimens
      });
    return () => {
      active = false;
    };
  }, [sharedContent?.portfolio]);

  const roleConfigs = {
    artist: {
      tag: "FOR ARTISTS",
      title:
        variantConfig?.artistHeadline ||
        "Creative infrastructure for every release and career move.",
      description:
        variantConfig?.artistSubheadline ||
        "Use curated release resources, organize your artist identity, and commission cover artwork, promotional visuals, and press materials—all managed alongside your projects.",
    },
    brand: {
      tag: "FOR BUSINESSES",
      title:
        variantConfig?.brandHeadline ||
        "Creative infrastructure that keeps your brand ready to grow.",
      description:
        variantConfig?.brandSubheadline ||
        "Structure your brand foundations, explore industry-relevant creative resources, and request visual identity, marketing materials, and business documents in one workspace.",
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

  const handleEnterWorkspace = () => handleOpenWorkspace(activeRole);

  const currentRole = roleConfigs[activeRole];
  const workspaceForRole = workspaces.some((workspace) => workspace.identityType === activeRole);
  const primaryCtaText = !user
    ? activeRole === "artist"
      ? variantConfig?.primaryCtaLabel || "Artist workspace"
      : "Business workspace"
    : workspaceForRole
      ? "Open workspace"
      : "Creative support";
  const secondaryCtaText = variantConfig?.secondaryCtaLabel || "Request support";

  return (
    <div
      data-homepage-variant="studio_os_classic"
      className="relative overflow-x-clip pt-1 sm:pt-3 pb-8 sm:pb-12"
    >
      {/* Background radial glow & subtle studio grid */}
      <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-35" />
      <div
        className="pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] sm:w-[560px] h-[320px] sm:h-[560px] rounded-full blur-[110px] sm:blur-[140px] opacity-15"
        style={{ backgroundColor: currentThemeConfig.primaryColor }}
      />

      <div className="relative z-10 space-y-5 sm:space-y-8">
        {/* Positioning Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3.5 px-3 sm:px-5 rounded-xl sm:rounded-2xl bg-[var(--bento-card)] border border-[var(--bento-border)] shadow-sm backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-mono text-[var(--bento-text)]">
            <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
            <span className="text-[var(--bento-muted)] font-semibold uppercase tracking-wider">
              KEEDOHUB
            </span>
            <span className="text-[var(--bento-text)] font-bold">
              The Creative Infrastructure for Artists and Businesses
            </span>
          </div>

          <span className="text-[10px] sm:text-[11px] font-mono text-[var(--bento-muted)]">
            Curated resources · Managed creative production
          </span>
        </div>

        {/* Hero Bento Matrix Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
          {/* Main Left Bento Card: Mission & Interactive Role Engine (7 cols) */}
          <div className="lg:col-span-7 bento-card p-4 sm:p-7 flex flex-col justify-center space-y-4 sm:space-y-6 text-left relative overflow-hidden">
            {/* Ambient Bento glow */}
            <div
              className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl to-transparent pointer-events-none rounded-tr-3xl opacity-15"
              style={{
                backgroundImage: `linear-gradient(to bottom left, ${currentThemeConfig.primaryColor}, transparent)`,
              }}
            />

            <div className="space-y-4 sm:space-y-5 relative z-10">
              {/* Role Switcher (Artist vs Business) */}
              <div className="flex items-center gap-1.5 p-1 sm:p-1.5 rounded-xl sm:rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)]">
                {(["artist", "brand"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={activeRole === r}
                    aria-controls="homepage-visitor-path"
                    onClick={() => setActiveRole(r)}
                    className={`flex-1 px-3 sm:px-4 py-2 rounded-lg sm:rounded-xl text-xs font-mono font-semibold transition-all cursor-pointer uppercase text-center truncate ${
                      activeRole === r
                        ? "bg-theme-accent font-bold text-white shadow-sm"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                    }`}
                  >
                    {r === "artist" ? "For Artists" : "For Businesses"}
                  </button>
                ))}
              </div>

              {/* Main Headline */}
              <div className="space-y-2 sm:space-y-3">
                <div className="bento-pill text-[10px] sm:text-xs">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: currentThemeConfig.primaryColor }}
                  />
                  <span>{currentRole.tag}</span>
                </div>
                <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.12]">
                  {currentRole.title}
                </h1>
                <p className="text-xs sm:text-sm md:text-base text-[var(--bento-muted)] max-w-xl leading-relaxed">
                  {currentRole.description}
                </p>
              </div>

              {/* Quick Action Buttons */}
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5 pt-1">
                <button
                  id="hero-primary-cta-btn"
                  type="button"
                  onClick={handleEnterWorkspace}
                  className="flex min-h-10 sm:min-h-11 min-w-0 items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-4.5 py-2 sm:py-2.5 rounded-xl bg-theme-accent font-bold text-xs font-['Space_Grotesk'] text-white shadow-md transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer border border-[var(--accent-border)]"
                >
                  <span className="truncate">{primaryCtaText}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>

                <button
                  id="hero-request-brief-btn"
                  type="button"
                  onClick={() => openBriefModal(activeRole)}
                  className="flex min-h-10 sm:min-h-11 min-w-0 items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[var(--bento-elevated)] hover:bg-[var(--bento-border)] text-[var(--bento-text)] font-semibold text-xs border border-[var(--bento-border)] transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 shrink-0 text-[var(--accent-pill-text)]" />
                  <span className="truncate">{secondaryCtaText}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Open laptop showing an illustrative KeedoHub workspace */}
          <div className="lg:col-span-5 flex items-center justify-center relative overflow-hidden px-1 sm:px-4 py-4 sm:py-7">
            <div className="w-full max-w-lg">
              <div className="relative mx-auto w-[92%]">
                <div className="dark-surface-preserve relative rounded-t-[14px] sm:rounded-t-[20px] border-[5px] sm:border-[7px] border-zinc-700 bg-zinc-950 p-1.5 sm:p-2 shadow-2xl">
                  <div className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-zinc-600" />
                  <div className="aspect-[16/10] overflow-hidden rounded-[5px] sm:rounded-[8px] bg-[#111116]">
                    <div className="flex h-full text-left">
                      <aside className="hidden sm:flex w-[24%] flex-col justify-between border-r border-white/10 bg-[#19191f] p-2.5">
                        <div>
                          <div className="mb-4 flex items-center gap-1.5 text-[8px] font-bold text-white">
                            <span className="h-2 w-2 rounded-sm bg-red-500" />
                            KEEDOHUB
                          </div>
                          <div className="space-y-2 text-[7px] font-mono text-zinc-400">
                            <div className="text-zinc-100">Workspace</div>
                            <div>{activeRole === "artist" ? "Releases" : "Brand"}</div>
                            <div>Library</div>
                            <div>Requests</div>
                          </div>
                        </div>
                        <div className="text-[7px] font-mono text-zinc-500">APPROVED FILES</div>
                      </aside>
                      <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-4">
                        <div className="flex items-center justify-between border-b border-white/10 pb-2">
                          <div>
                            <div className="text-[7px] font-mono uppercase tracking-widest text-red-400">
                              A TYPICAL PROJECT
                            </div>
                            <div className="mt-0.5 truncate text-[11px] sm:text-sm font-bold text-white">
                              {activeRole === "artist"
                                ? "Release creative support"
                                : "Business creative support"}
                            </div>
                          </div>
                          <span className="rounded border border-white/10 px-1.5 py-1 text-[6px] font-mono text-zinc-400">
                            ILLUSTRATIVE
                          </span>
                        </div>
                        <div className="grid min-h-0 flex-1 grid-cols-[1.4fr_1fr] gap-2.5 pt-3">
                          <div className="relative overflow-hidden rounded-md border border-white/10 bg-gradient-to-br from-red-950 via-zinc-900 to-black p-2.5">
                            <div className="absolute -right-5 -top-5 h-24 w-24 rounded-full border-[12px] border-red-500/20" />
                            <div className="relative flex h-full flex-col justify-between">
                              <span className="w-fit rounded bg-black/60 px-1 py-0.5 text-[6px] font-mono uppercase tracking-wider text-zinc-300">
                                CREATIVE DIRECTION
                              </span>
                              <div>
                                <div className="text-[7px] font-mono uppercase tracking-widest text-red-300">
                                  {activeRole === "artist"
                                    ? "ARTIST RELEASE"
                                    : "BUSINESS IDENTITY"}
                                </div>
                                <div className="mt-1 text-base sm:text-xl font-bold leading-none text-white">
                                  {activeRole === "artist" ? (
                                    <>
                                      ARTWORK
                                      <br />
                                      &amp; PRESS
                                    </>
                                  ) : (
                                    <>
                                      IDENTITY
                                      <br />
                                      &amp; PROMOTION
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="space-y-2">
                            <div className="rounded-md border border-white/10 bg-white/[0.04] p-2 text-[7px] font-mono text-zinc-400">
                              <div className="mb-1 text-zinc-200">MANAGED WORKFLOW</div>
                              <div className="space-y-1">
                                <div>01 · Share your brief</div>
                                <div>02 · Confirm direction</div>
                                <div>03 · Review drafts</div>
                                <div>04 · Approve &amp; keep</div>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 text-[7px] font-mono text-zinc-500">
                          Resources, managed requests and approved project files
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="h-1.5 bg-zinc-800 shadow-inner" />
                <div className="relative -mx-[7%] h-14 sm:h-20 rounded-b-[8px] sm:rounded-b-[14px] bg-gradient-to-b from-zinc-600 to-zinc-800 px-[13%] pt-2 shadow-2xl [clip-path:polygon(5%_0,95%_0,100%_100%,0_100%)]">
                  <div className="grid grid-cols-12 gap-0.5 sm:gap-1">
                    {Array.from({ length: 48 }).map((_, index) => (
                      <span
                        key={index}
                        className="h-1.5 sm:h-2 rounded-[2px] bg-zinc-950/70"
                      />
                    ))}
                  </div>
                  <div className="mx-auto mt-2 h-4 w-16 sm:h-6 sm:w-24 rounded border border-zinc-500/60 bg-zinc-700/50" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Distinct Audience Tracks: Artists vs Businesses */}
        <div id="homepage-visitor-path" className="space-y-5 sm:space-y-8">
          <section className="grid grid-cols-2 gap-2.5 sm:gap-5">
            <article id="artists" className="bento-card scroll-mt-28 p-3.5 sm:p-5 lg:p-7 text-left flex flex-col justify-between">
              <div>
                <div className="mb-2.5 sm:mb-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                  <span className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl border border-red-500/30 bg-red-500/10 text-[var(--accent-pill-text)] shrink-0">
                    <Music2 className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                  <div>
                    <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                      For artists
                    </p>
                    <h2 className="font-['Space_Grotesk'] text-sm sm:text-xl lg:text-2xl font-bold text-[var(--bento-text)] leading-tight">
                      Make every release feel considered.
                    </h2>
                  </div>
                </div>
                <p className="mb-2.5 sm:mb-4 max-w-xl text-[11px] sm:text-sm leading-snug sm:leading-relaxed text-[var(--bento-muted)] line-clamp-3 sm:line-clamp-none">
                  Stop chasing disconnected files before release week. Organize your artist identity, follow structured release milestones, and commission artwork and press support built around your catalog.
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-[var(--bento-text)]">
                  {[
                    "Cover artwork (3000×3000 DSP-ready)",
                    "Promotional and social visuals",
                    "Artist identity and press materials",
                    "Release milestones and approved library",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-1 sm:gap-2">
                      <Check className="mt-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-[var(--accent-pill-text)]" />
                      <span className="text-[10px] sm:text-xs leading-tight sm:leading-normal">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-3 sm:mt-5 pt-2">
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace("artist")}
                  className="inline-flex w-full sm:w-auto min-h-10 sm:min-h-11 items-center justify-center gap-1.5 sm:gap-2 rounded-xl bg-theme-accent px-2.5 sm:px-4 py-2 sm:py-2.5 text-xs font-bold text-white transition-colors hover:bg-theme-accent/90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                >
                  <span className="truncate">{user ? "Open workspace" : "Artist workspace"}</span>
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                </button>
              </div>
            </article>

            <article id="businesses" className="bento-card scroll-mt-28 p-3.5 sm:p-5 lg:p-7 text-left flex flex-col justify-between">
              <div>
                <div className="mb-2.5 sm:mb-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                  <span className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-500 shrink-0">
                    <Building2 className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                  <div>
                    <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-500">
                      For businesses
                    </p>
                    <h2 className="font-['Space_Grotesk'] text-sm sm:text-xl lg:text-2xl font-bold text-[var(--bento-text)] leading-tight">
                      Show up consistently, at every stage.
                    </h2>
                  </div>
                </div>
                <p className="mb-2.5 sm:mb-4 max-w-xl text-[11px] sm:text-sm leading-snug sm:leading-relaxed text-[var(--bento-muted)] line-clamp-3 sm:line-clamp-none">
                  Keep your brand foundations, offers, and creative requests in one place—like having a dedicated creative department instead of juggling mismatched templates or ad-hoc freelancers.
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-[var(--bento-text)]">
                  {[
                    "Brand DNA and visual guidelines",
                    "Campaign and promotional visuals",
                    "Proposals, documents and launch kits",
                    "Industry-aligned creative resources",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-1 sm:gap-2">
                      <Check className="mt-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-amber-500" />
                      <span className="text-[10px] sm:text-xs leading-tight sm:leading-normal">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-3 sm:mt-5 pt-2">
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace("brand")}
                  className="inline-flex w-full sm:w-auto min-h-10 sm:min-h-11 items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 sm:px-4 py-2 sm:py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors hover:bg-[var(--bento-card-hover)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]"
                >
                  <span className="truncate">{user ? "Open workspace" : "Business workspace"}</span>
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                </button>
              </div>
            </article>
          </section>

          {/* Studio Direction & Format Specimens / Published Portfolio Showcase */}
          <section
            id="studio-specimens"
            className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="max-w-2xl">
                <p className="bento-pill mb-2 text-[10px]">
                  {publishedPortfolio.length > 0
                    ? "CLIENT-APPROVED PORTFOLIO · KEEDOHUB STUDIO PRODUCTION"
                    : "ILLUSTRATIVE FORMAT SPECIMENS · KEEDOHUB STUDIO OUTPUT BENCHMARKS"}
                </p>
                <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                  {publishedPortfolio.length > 0
                    ? "Selected Client Work & Studio Direction"
                    : "Selected Studio Direction & Format Specimens"}
                </h2>
                <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
                  {publishedPortfolio.length > 0
                    ? "Published projects cleared by client approval and confidentiality guardrails."
                    : `Reference output formats produced inside KeedoHub Studio for ${
                        activeRole === "artist"
                          ? "upcoming music releases and artist campaigns"
                          : "business identities, executive decks, and brand launches"
                      }.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("portfolio")}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-red-500/40 transition-colors cursor-pointer"
                >
                  <span>View full portfolio</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                </button>
                <button
                  type="button"
                  onClick={() => openBriefModal(activeRole)}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-red-500/40 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                  <span>Request similar direction</span>
                </button>
              </div>
            </div>

            {isLoading ? (
              <PortfolioGridSkeleton />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {(publishedPortfolio.length > 0
                  ? publishedPortfolio.slice(0, 4).map((p, idx) => ({
                      id: p.id,
                      slug: p.slug,
                      track: p.track,
                      tag: `${p.track === "artist" ? "Artist Track" : "Business Track"} · ${p.category}`,
                      title: p.title,
                      subtitle: p.summary,
                      image:
                        p.imageUrl ||
                        (p.track === "artist"
                          ? idx % 2 === 0
                            ? coverArtSpecimen
                            : releaseCampaignSpecimen
                          : idx % 2 === 0
                            ? brandIdentitySpecimen
                            : executiveDossierSpecimen),
                      alt: p.title,
                      badgeText:
                        p.visibility === "anonymized" ? "Anonymized Client Work" : "Approved Client Work",
                    }))
                  : [
                      {
                        id: "cover-art",
                        slug: "specimen-master-cover-artwork",
                        track: "artist" as const,
                        tag: "Artist Release · 3000×3000",
                        title: "Master Cover Artwork Direction",
                        subtitle:
                          "DSP-ready single & EP sleeve architecture with clean typographic lockups.",
                        image: coverArtSpecimen,
                        alt: "Illustrative cover artwork direction specimen for single or EP release",
                        badgeText: "Illustrative Specimen",
                      },
                      {
                        id: "release-campaign",
                        slug: "specimen-release-campaign-suite",
                        track: "artist" as const,
                        tag: "Artist Rollout · Multi-Format",
                        title: "Release Campaign Asset Suite",
                        subtitle:
                          "Coordinated countdown posts, canvas loops, and press story visuals.",
                        image: releaseCampaignSpecimen,
                        alt: "Illustrative release campaign visual kit specimen across social formats",
                        badgeText: "Illustrative Specimen",
                      },
                      {
                        id: "brand-identity",
                        slug: "specimen-brand-identity-system",
                        track: "brand" as const,
                        tag: "Business Identity · Vector System",
                        title: "Brand Identity & Style System",
                        subtitle:
                          "Primary marks, color calibration tokens, typography rules, and packaging.",
                        image: brandIdentitySpecimen,
                        alt: "Illustrative brand identity system specimen with color tokens and stationery",
                        badgeText: "Illustrative Specimen",
                      },
                      {
                        id: "executive-dossier",
                        slug: "specimen-executive-dossier-kit",
                        track: "brand" as const,
                        tag: "Business Documents · Executive Deck",
                        title: "Executive Dossier & Pitch Kit",
                        subtitle:
                          "Editorial company profiles, proposals, and investor presentation layouts.",
                        image: executiveDossierSpecimen,
                        alt: "Illustrative executive dossier and presentation specimen layout",
                        badgeText: "Illustrative Specimen",
                      },
                    ]
                )
                  .sort((a, b) => (a.track === activeRole ? -1 : b.track === activeRole ? 1 : 0))
                  .map((item) => {
                    const isHighlightedTrack = item.track === activeRole;
                    return (
                      <article
                        key={item.id}
                        onClick={() => {
                          if (typeof window !== "undefined") {
                            window.history.pushState(
                              { tab: "portfolio", slug: item.slug },
                              "",
                              `/portfolio/${encodeURIComponent(item.slug)}`
                            );
                          }
                          setActiveTab("portfolio");
                        }}
                        className={`group cursor-pointer rounded-2xl border overflow-hidden flex flex-col justify-between bg-[var(--bento-bg)] transition-colors ${
                          isHighlightedTrack
                            ? "border-[var(--accent-border)]"
                            : "border-[var(--bento-border)] opacity-90 hover:opacity-100"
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
                            <span className="inline-block font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate max-w-full">
                              {item.tag}
                            </span>
                            <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] line-clamp-1 sm:line-clamp-none">
                              {item.title}
                            </h3>
                            <p className="text-[10.5px] sm:text-xs leading-snug sm:leading-relaxed text-[var(--bento-muted)] line-clamp-2 sm:line-clamp-none">
                              {item.subtitle}
                            </p>
                          </div>
                          <div className="pt-1.5 text-[9px] sm:text-[10px] font-mono text-[var(--bento-subtle)] uppercase flex items-center justify-between gap-1">
                            <span>{item.badgeText}</span>
                            <ArrowRight className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                          </div>
                        </div>
                      </article>
                    );
                  })}
              </div>
            )}
          </section>

          {/* Curated Creative Resources & Services Grid */}
          <section
            id="creative-resources"
            className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="max-w-2xl">
                <p className="bento-pill mb-2 text-[10px]">
                  CURATED CREATIVE PATHWAYS · ARTIST &amp; BRAND INFRASTRUCTURE
                </p>
                <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                  Creative Resources &amp; Managed Services
                </h2>
                <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
                  Explore organized creative pathways for{" "}
                  {activeRole === "artist"
                    ? "music releases, visual rollouts, and artist press"
                    : "brand identities, marketing collateral, and executive documents"}
                  . Request bespoke production or access your workspace library anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("resources")}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-red-500/40 transition-colors cursor-pointer self-start sm:self-auto"
              >
                <Layers className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <span>All resources</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {isLoading ? (
              <ResourceCardGridSkeleton />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {(activeRole === "artist"
                  ? [
                      {
                        id: "art-res-cover",
                        icon: Disc3,
                        tag: "3000×3000 DSP-Ready",
                        title: "Master Cover Artwork",
                        desc: "High-resolution single, EP, and album sleeve direction formatted for global DSP requirements.",
                        actionLabel: "Release workspace",
                        onAction: () => handleOpenWorkspace("artist"),
                      },
                      {
                        id: "art-res-campaign",
                        icon: Video,
                        tag: "Multi-Format Visuals",
                        title: "Release Campaign Suite",
                        desc: "Countdown motion loops, Spotify Canvas visualizers, and coordinated announcement visual kits.",
                        actionLabel: "Request support",
                        onAction: () => openBriefModal("artist"),
                      },
                      {
                        id: "art-res-press",
                        icon: FileText,
                        tag: "EPK & Press Dossier",
                        title: "Artist Press Materials",
                        desc: "Bio narratives, stream milestones, press imagery, and booking contact materials kept organized.",
                        actionLabel: "View documents",
                        onAction: () => (user ? setActiveTab("command-center", "documents") : openSignup("artist")),
                      },
                      {
                        id: "art-res-vault",
                        icon: Layers,
                        tag: "Approved Catalog Vault",
                        title: "Release Asset Library",
                        desc: "Master artwork files, vector monograms, audio assets, and permanent high-res catalog archives.",
                        actionLabel: "Catalog library",
                        onAction: () => (user ? setActiveTab("command-center", "library") : openSignup("artist")),
                      },
                    ]
                  : [
                      {
                        id: "brand-res-dna",
                        icon: Building2,
                        tag: "Vector Identity System",
                        title: "Brand DNA & Style Tokens",
                        desc: "Primary vector marks, color hex calibration, typography pairings, and usage rules in one place.",
                        actionLabel: "Brand workspace",
                        onAction: () => handleOpenWorkspace("brand"),
                      },
                      {
                        id: "brand-res-marketing",
                        icon: Sparkles,
                        tag: "Business Moments",
                        title: "Marketing & Launch Kits",
                        desc: "Turnkey promotional assets, product launches, seasonal campaigns, and social media kits.",
                        actionLabel: "Marketing plan",
                        onAction: () => (user ? setActiveTab("command-center", "marketing") : openSignup("brand")),
                      },
                      {
                        id: "brand-res-docs",
                        icon: FileText,
                        tag: "Corporate Collateral",
                        title: "Proposals & Decks",
                        desc: "Editorial company profiles, client proposals, pitch decks, and commercial invoices ready to use.",
                        actionLabel: "View documents",
                        onAction: () => (user ? setActiveTab("command-center", "documents") : openSignup("brand")),
                      },
                      {
                        id: "brand-res-desk",
                        icon: Send,
                        tag: "Managed Support",
                        title: "Dedicated Creative Desk",
                        desc: "Submit bespoke briefs, collaborate with studio directors, and review versioned drafts.",
                        actionLabel: "Request support",
                        onAction: () => openBriefModal("brand"),
                      },
                    ]
                ).map((res) => {
                  const Icon = res.icon;
                  return (
                    <div
                      key={res.id}
                      className="bento-card p-3 sm:p-4.5 flex flex-col justify-between text-left space-y-3 transition-colors hover:border-[var(--accent-border)]"
                    >
                      <div className="space-y-2">
                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-[var(--accent-pill-text)]">
                          <Icon className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                        </div>
                        <span className="block font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                          {res.tag}
                        </span>
                        <h3 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] line-clamp-1 sm:line-clamp-none">
                          {res.title}
                        </h3>
                        <p className="text-[10.5px] sm:text-xs leading-snug sm:leading-relaxed text-[var(--bento-muted)] line-clamp-2 sm:line-clamp-none">
                          {res.desc}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={res.onAction}
                        className="w-full min-h-9 py-1.5 px-2.5 rounded-xl bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[10px] sm:text-xs font-semibold text-[var(--bento-text)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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

          {/* How Managed Creative Production Works (Responsive 2x2 on Mobile, 4-col on Desktop) */}
          <section
            id="how-it-works"
            className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
          >
            <div className="max-w-2xl">
              <p className="bento-pill mb-2 text-[10px]">
                HOW MANAGED CREATIVE PRODUCTION WORKS
              </p>
              <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                From a clear brief to approved work you can keep using.
              </h2>
              <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
                KeedoHub combines curated creative resources with human-led production, structured client reviews, and permanent file delivery inside your workspace.
              </p>
            </div>
            <ol className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {[
                [
                  "01",
                  "Set up your workspace",
                  "Choose an Artist or Business path so your identity, references, and projects stay separated and organized.",
                ],
                [
                  "02",
                  "Explore resources or brief",
                  "Start with curated release or business resources, or submit a brief describing what you need produced.",
                ],
                [
                  "03",
                  "Production & creative QA",
                  "The KeedoHub team reviews your brief, confirms scope and direction, and produces work aligned to your identity.",
                ],
                [
                  "04",
                  "Review, approve & organize",
                  "Track progress, request revisions if needed, approve deliverables, and access approved files in your workspace library.",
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
                    <h3 className="mt-1.5 sm:mt-2 font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)]">
                      {title}
                    </h3>
                    <p className="mt-1 text-[10.5px] sm:text-xs leading-snug sm:leading-relaxed text-[var(--bento-muted)]">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Membership & Managed Support Offerings Grid */}
          <section
            id="membership"
            className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-7 text-left space-y-4 sm:space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="max-w-2xl">
                <p className="bento-pill mb-2 text-[10px]">
                  TRANSPARENT MEMBERSHIP INFRASTRUCTURE · NO SURPRISE FEES
                </p>
                <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">
                  Workspace Membership &amp; Managed Support Tiers
                </h2>
                <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm leading-relaxed text-[var(--bento-muted)]">
                  Start free with essential workspace operations. Upgrade through KeedoHub operations when you need expedited turnarounds and advanced release or brand tools.
                </p>
              </div>
              <button
                type="button"
                onClick={() => (user ? setActiveTab("membership") : openSignup(activeRole, "membership"))}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-theme-accent/90 cursor-pointer self-start sm:self-auto"
              >
                <span>{user ? "View your membership" : "Join membership"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {isLoading ? (
              <MembershipGridSkeleton />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 gap-2.5 sm:gap-5">
                {/* Free Member Plan */}
                <div className="bento-card p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between text-left space-y-3 sm:space-y-4 border border-[var(--bento-border)] bg-[var(--bento-bg)]">
                  <div className="space-y-2.5 sm:space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] truncate">
                        Standard Operations
                      </span>
                      <span className="self-start sm:self-auto rounded-full bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2 py-0.5 text-[9px] sm:text-[10px] font-bold text-[var(--bento-text)]">
                        Free Plan
                      </span>
                    </div>
                    <div>
                      <h3 className="font-['Space_Grotesk'] text-sm sm:text-base lg:text-xl font-bold text-[var(--bento-text)] leading-tight">
                        Free Workspace
                      </h3>
                      <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none">
                        Essential creative management for independent artists and emerging ventures.
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[var(--bento-border)] space-y-1.5 sm:space-y-2 text-[10px] sm:text-xs text-[var(--bento-text)]">
                      {[
                        "Basic workspace & project organization",
                        "Catalog asset library storage (2 GB quota)",
                        "Curated release & business templates",
                        "Standard studio request submissions",
                      ].map((item) => (
                        <div key={item} className="flex items-start gap-1 sm:gap-2">
                          <Check className="mt-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-emerald-500" />
                          <span className="text-[10px] sm:text-xs text-[var(--bento-muted)] leading-tight sm:leading-normal">{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenWorkspace(activeRole)}
                    className="w-full min-h-10 py-2 sm:py-2.5 px-2 sm:px-3 rounded-xl bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors"
                  >
                    <span className="truncate">{user ? "Open free" : "Start free"}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>

                {/* Pro Member Plan */}
                <div className="bento-card p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between text-left space-y-3 sm:space-y-4 border border-[var(--accent-border)] bg-[var(--accent-light)]">
                  <div className="space-y-2.5 sm:space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                        Managed Studio Priority
                      </span>
                      <span className="self-start sm:self-auto rounded-full bg-theme-accent px-2 py-0.5 text-[9px] sm:text-[10px] font-bold text-white shadow-xs">
                        Pro OS
                      </span>
                    </div>
                    <div>
                      <h3 className="font-['Space_Grotesk'] text-sm sm:text-base lg:text-xl font-bold text-[var(--bento-text)] leading-tight">
                        Pro Creative Infrastructure
                      </h3>
                      <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none">
                        Dedicated creative department support, accelerated delivery, and advanced release tools.
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[var(--accent-border)]/50 space-y-1.5 sm:space-y-2 text-[10px] sm:text-xs text-[var(--bento-text)]">
                      {[
                        "Priority Studio queue & expedited turnaround",
                        "Full Release Builder & Brand Marketing OS",
                        "Advanced executive documents & bulk exports (50 GB)",
                        "5 revision cycles & dedicated creative direction",
                      ].map((item) => (
                        <div key={item} className="flex items-start gap-1 sm:gap-2">
                          <Check className="mt-0.5 h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-[var(--accent-pill-text)]" />
                          <span className="text-[10px] sm:text-xs text-[var(--bento-text)] font-medium leading-tight sm:leading-normal">{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => (user ? setActiveTab("membership") : openSignup(activeRole, "membership"))}
                    className="w-full min-h-10 py-2 sm:py-2.5 px-2 sm:px-3 rounded-xl bg-theme-accent hover:brightness-110 text-[11px] sm:text-xs font-bold text-white flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-all shadow-sm"
                  >
                    <span className="truncate">{user ? "Manage Pro" : "Join Pro"}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
