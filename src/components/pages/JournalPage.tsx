import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import {
  BookOpen,
  Sparkles,
  ArrowRight,
  Disc3,
  Building2,
  Brain,
  Clock,
  Calendar,
  Share2,
  CheckCircle2,
  TrendingUp,
  Tag,
  Search,
  ExternalLink,
  ChevronRight,
  UserCheck
} from "lucide-react";
import { JournalPageSkeleton } from "../skeletons/ModuleSkeletons";

export type JournalPillar = "all" | "artist" | "brand" | "creative_intelligence";

export interface JournalArticle {
  id: string;
  slug: string;
  pillar: "artist" | "brand" | "creative_intelligence";
  pillarLabel: string;
  title: string;
  subtitle: string;
  readTime: string;
  publishedAt: string;
  thumbnailSvg: string;
  author: {
    name: string;
    role: string;
    initials: string;
  };
  tags: string[];
  excerpt: string;
  content: string[];
  takeaways: string[];
  ctaText: string;
  ctaAction: "artist_signup" | "brand_signup";
}

export const JOURNAL_ARTICLES: JournalArticle[] = [
  {
    id: "art-1",
    slug: "post-release-momentum-strategy",
    pillar: "artist",
    pillarLabel: "Artist Operating System",
    title: "The 6-Week Post-Release Engine: Why 80% of Streaming Lifespan Happens After Release Day",
    subtitle: "Stop treating release day as the finish line. How modern independent artists build perpetual catalog momentum.",
    readTime: "6 min read",
    publishedAt: "September 2026",
    thumbnailSvg: "release",
    author: {
      name: "Dami Vanguard",
      role: "Lead Artist Architect, Keedohub",
      initials: "DV"
    },
    tags: ["Release Strategy", "Music Marketing", "Post-Release Growth", "DSP Strategy"],
    excerpt: "Most artists exhaust their energy, budget, and creative capacity on the 48 hours surrounding release day, leaving their master catalog stranded. Learn how to sequence Week 1 to 6 post-release assets.",
    content: [
      "Every Friday, over 100,000 new songs are uploaded to major streaming platforms. Algorithms like Spotify's Release Radar and Discover Weekly do not measure release-day vanity numbers; they measure algorithmic velocity, completion rates, save-to-listener ratios, and playlist-add momentum over a 28-day window.",
      "The fatal flaw of modern music rollout is treating release day as an arrival point. In reality, release day is simply minute zero. In the Artist Operating Environment, releases are engineered with a three-tier lifecycle: Pre-Release (Hook Discovery), Launch Window (Conversion), and Post-Release (Algorithmic Anchor).",
      "By setting up contextual Artist DNA before your audio hits distribution, you store your core audience personas, sound aesthetics, and lyric themes in Keedohub's Creative Brain. When week 3 hits, the system automatically suggests fresh narrative angles and contextual reels instead of desperate 'stream my song' posts."
    ],
    takeaways: [
      "Week 1: Focus purely on save-rate and organic listener retention over raw play counts.",
      "Week 2-3: Transition from audio announcement to lyric-story breakdown and community user-generated clips.",
      "Week 4-6: Pitch DSP editors with real 28-day retention metrics for editorial consideration.",
      "Anchor all promotional assets to your central Artist DNA to keep brand coherence intact."
    ],
    ctaText: "Setup your Artist DNA & 6-Week Release Engine",
    ctaAction: "artist_signup"
  },
  {
    id: "art-2",
    slug: "dsp-pitching-playbook",
    pillar: "artist",
    pillarLabel: "DSP Strategy",
    title: "The Direct-to-Editor DSP Pitch: How to Frame Your Metadata for Algorithmic & Human Placement",
    subtitle: "The exact framework Spotify for Artists and Apple Music editorial curators look for in 500-word pitches.",
    readTime: "5 min read",
    publishedAt: "August 2026",
    thumbnailSvg: "dsp",
    author: {
      name: "Marcus Cole",
      role: "Editorial & Music Curator",
      initials: "MC"
    },
    tags: ["DSP Pitch", "Spotify for Artists", "Metadata", "Music Marketing"],
    excerpt: "Editorial curators read hundreds of pitches every day. Generic marketing claims get skipped. Specific sound palettes, cultural hooks, and planned promo budgets get placed.",
    content: [
      "When editors open Spotify for Artists or Apple Music for Artists, they scan for three specific pillars: sonic reference points (who does this sit next to?), cultural context (what subculture or mood does this serve?), and the artist's confirmed marketing commit.",
      "Writing 'this is my best song yet' guarantees your pitch is ignored. Editors want objective sonic anchors: 'combines Nigerian Alté rhythms with UK Garage basslines, tailored for late-night driving and chill electronic playlists.'",
      "With Keedohub Studio, your Artist DNA and brand context inform every creative decision. Our production team ensures your metadata, genre tags, and pitch materials are professionally prepared for editorial consideration."
    ],
    takeaways: [
      "Submit your master audio and pitch at least 21 days prior to release date.",
      "Always list 2 specific marquee playlist targets and explain why your track fits the editorial sequence.",
      "Detail your external traffic commitment: mention planned Reels, TikTok sounds, and direct pre-save ads.",
      "Keep metadata (ISRC, UPC, clean explicit tags, producer credits) pristine and verified."
    ],
    ctaText: "Request Release Asset Kit in KeedoHub",
    ctaAction: "artist_signup"
  },
  {
    id: "brand-1",
    slug: "brand-operating-systems-vs-scattered-tools",
    pillar: "brand",
    pillarLabel: "Brand Operating System",
    title: "Beyond the CRM: Why High-Growth Businesses Are Moving to Operating Environments",
    subtitle: "When your positioning, business documents, contracts, and marketing share the same DNA, execution accelerates 10x.",
    readTime: "7 min read",
    publishedAt: "September 2026",
    thumbnailSvg: "brand",
    author: {
      name: "Elena Rostova",
      role: "Brand Strategy Director",
      initials: "ER"
    },
    tags: ["Branding", "Positioning", "Business Systems", "Operations"],
    excerpt: "Most creative agencies and modern brands juggle 7 different tools: Notion for notes, Google Docs for proposals, Stripe for billing, and Slack for chat. Here is why unifying your Brand DNA transforms delivery.",
    content: [
      "Disconnection is the silent killer of early and mid-stage businesses. The marketing team writes copy that contradicts sales agreements; proposals don't reflect updated pricing tiers; and invoice generation takes 45 minutes of manual back-and-forth.",
      "A true Brand Operating Environment unifies Brand DNA (positioning, value proposition, client personas, core offers) with Business Operations (proposals, contracts, invoices, and service deliveries).",
      "When a client requests a quote, Keedohub automatically pulls from your verified Products & Services catalog, applies your branded typography and voice, and issues a trackable proposal ready for instant e-signature."
    ],
    takeaways: [
      "Eliminate fragmented dashboards in favor of ONE central operating context.",
      "Anchor company letters, proposals, and contracts to immutable Brand DNA guidelines.",
      "Speed up the quote-to-cash lifecycle from 5 days to under 15 minutes.",
      "Ensure every outgoing artifact mirrors the brand's premium positioning."
    ],
    ctaText: "Operationalize Your Business with Brand OS",
    ctaAction: "brand_signup"
  },
  {
    id: "ci-1",
    slug: "contextual-ai-creative-intelligence",
    pillar: "creative_intelligence",
    pillarLabel: "Creative Intelligence",
    title: "Context Over Prompting: Why AI Without Deep DNA Produces Generic Creative Slop",
    subtitle: "The future of generative systems isn't writing longer prompts; it is feeding persistent operating memory into intelligent engines.",
    readTime: "8 min read",
    publishedAt: "September 2026",
    thumbnailSvg: "ai",
    author: {
      name: "Kaelen Vance",
      role: "AI & Creative Technology Lead",
      initials: "KV"
    },
    tags: ["Creative Intelligence", "AI Architecture", "Culture & Trends", "Creative Brain"],
    excerpt: "Every generic ChatGPT prompt yields the same corporate jargon. How Keedohub's Creative Brain fuses DNA, upcoming deadlines, and existing catalog to output high-conviction creative direction.",
    content: [
      "The novelty of generic text and image generation has faded. When every creator and company has access to the same foundational models, generic outputs blend into white noise. The differentiator is proprietary context.",
      "In Keedohub, the Creative Brain does not ask you for prompts. It already knows your target demographic, your sonic signatures, your competitive landscape, your current release stage, and your unresolved tasks.",
      "Formula: Artist/Brand DNA + Active Release/Project + Upcoming Deadlines + Catalog History = Operating Intelligence. The system simply surfaces the next best action."
    ],
    takeaways: [
      "Stop wasting hours crafting multi-paragraph prompts into isolated chatbots.",
      "Maintain a living creative memory that grows smarter with every release and project completed.",
      "Let intelligence handle operational grunt work so you focus entirely on high-taste creative execution."
    ],
    ctaText: "Experience Contextual Creative Brain",
    ctaAction: "artist_signup"
  }
];

interface JournalPageProps {
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist" | "brand") => void;
  onNavigateTab?: (tab: string) => void;
}

export const JournalPage: React.FC<JournalPageProps> = ({ onOpenAuth, onNavigateTab }) => {
  const [selectedPillar, setSelectedPillar] = useState<JournalPillar>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [articles, setArticles] = useState<JournalArticle[]>(JOURNAL_ARTICLES);
  const [blogLoading, setBlogLoading] = useState<boolean>(true);
  const [siteNotice, setSiteNotice] = useState<{ enabled: boolean; type: string; text: string } | null>(null);
  const [activeArticleSlug, setActiveArticleSlug] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const match = window.location.pathname.match(/^\/(?:journal|blog)\/([^/]+)\/?$/i);
    return match ? decodeURIComponent(match[1]) : null;
  });

  const activeArticle = activeArticleSlug
    ? articles.find((a) => a.slug === activeArticleSlug) || null
    : null;

  const openArticle = (article: JournalArticle) => {
    setActiveArticleSlug(article.slug);
    if (typeof window !== "undefined") {
      window.history.pushState(
        { tab: "journal", slug: article.slug },
        "",
        `/journal/${encodeURIComponent(article.slug)}`
      );
    }
  };

  const closeArticle = () => {
    setActiveArticleSlug(null);
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "journal" }, "", "/journal");
    }
  };

  useEffect(() => {
    let active = true;
    setBlogLoading(true);
    api.publicContent
      .getBlog()
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.posts) && res.posts.length > 0) {
          setArticles(res.posts);
        }
        if (res.systemNoticeBanner?.enabled && res.systemNoticeBanner.text) {
          setSiteNotice(res.systemNoticeBanner);
        }
        setBlogLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setBlogLoading(false);
      });

    const onPopState = () => {
      const match = window.location.pathname.match(/^\/(?:journal|blog)\/([^/]+)\/?$/i);
      setActiveArticleSlug(match ? decodeURIComponent(match[1]) : null);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      active = false;
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  const filteredArticles = articles.filter((article) => {
    const matchesPillar = selectedPillar === "all" || article.pillar === selectedPillar;
    const matchesSearch =
      article.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      article.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (article.tags || []).some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesPillar && matchesSearch;
  });

  const handleCtaClick = (article: JournalArticle) => {
    if (onOpenAuth) {
      onOpenAuth("signup", article.pillar === "brand" ? "brand" : "artist");
    } else if (onNavigateTab) {
      onNavigateTab("overview");
    }
  };

  return (
    <div className="w-full min-h-screen text-[var(--bento-text)] selection:bg-red-600 selection:text-white pb-20">
      {/* Top Editorial Banner */}
      <div className="relative rounded-3xl border border-[var(--bento-border)] bg-gradient-to-b from-[var(--bento-card)] to-[var(--bento-bg)] px-6 sm:px-10 py-10 sm:py-14 overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-red-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 -left-20 w-80 h-80 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-5xl mx-auto space-y-5 relative z-10 text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-[var(--accent-light)] border border-[var(--accent-border)] text-[var(--accent-pill-text)]">
            <BookOpen className="w-3.5 h-3.5" />
            <span>The Keedohub Blog & Intelligence</span>
          </div>

          <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--bento-text)] leading-tight">
            The Blueprint for Modern Music Artists & Creative Brands.
          </h1>

          <p className="text-sm sm:text-base text-[var(--bento-muted)] max-w-2xl leading-relaxed">
            In-depth operational essays, release strategies, and creative intelligence for independent innovators.
          </p>

          {/* Search & Pillar Filtering */}
          <div className="pt-4 flex flex-col sm:flex-row gap-3 items-center justify-between border-t border-[var(--bento-border)]">
            {/* Pillars */}
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSelectedPillar("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  selectedPillar === "all"
                    ? "bg-theme-accent text-white shadow-xs"
                    : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                All
              </button>

              <button
                type="button"
                onClick={() => setSelectedPillar("artist")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedPillar === "artist"
                    ? "bg-red-600 text-white shadow-xs"
                    : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                <Disc3 className="w-3 h-3 text-red-400" />
                Artists
              </button>

              <button
                type="button"
                onClick={() => setSelectedPillar("brand")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedPillar === "brand"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                <Building2 className="w-3 h-3 text-blue-400" />
                Brands
              </button>

              <button
                type="button"
                onClick={() => setSelectedPillar("creative_intelligence")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedPillar === "creative_intelligence"
                    ? "bg-purple-600 text-white shadow-xs"
                    : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                <Brain className="w-3 h-3 text-purple-400" />
                AI & Intelligence
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search articles..."
                className="w-full pl-8 pr-3 py-1.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500 transition-colors"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="pt-6 sm:pt-8 text-left space-y-5">
        {siteNotice?.enabled && siteNotice.text && (
          <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-4 py-3 text-xs font-medium text-[var(--bento-text)]">
            {siteNotice.text}
          </div>
        )}
        {/* Article Grid (responsive 1-col mobile, 2-col tablet+) */}
        {blogLoading && activeArticleSlug && !activeArticle ? (
          <JournalPageSkeleton />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 lg:gap-6">
          {filteredArticles.map((article) => {
            const isArtist = article.pillar === "artist";
            const isBrand = article.pillar === "brand";

            return (
              <article
                key={article.id}
                className="group bento-card relative flex flex-col justify-between rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden transition-all duration-300 shadow-xs hover:border-[var(--accent-border)]"
              >
                {/* Thumbnail Graphic Banner */}
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 flex items-center justify-center p-4">
                  <div className="absolute inset-0 bg-bento-grid opacity-20" />
                  <div className="relative z-10 flex flex-col items-center text-center space-y-1.5">
                    {article.thumbnailSvg === "release" && <Disc3 className="w-8 h-8 text-red-500" />}
                    {article.thumbnailSvg === "dsp" && <TrendingUp className="w-8 h-8 text-emerald-500" />}
                    {article.thumbnailSvg === "brand" && <Building2 className="w-8 h-8 text-blue-500" />}
                    {article.thumbnailSvg === "ai" && <Brain className="w-8 h-8 text-purple-500" />}
                    <span className="font-['Space_Grotesk'] text-[11px] sm:text-xs font-bold text-white tracking-wide line-clamp-1 px-2">
                      {article.pillarLabel}
                    </span>
                  </div>

                  <div className="absolute top-2.5 left-2.5">
                    <span
                      className={`inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full border shadow-sm ${
                        isArtist
                          ? "bg-red-950/80 text-red-300 border-red-500/40"
                          : isBrand
                          ? "bg-blue-950/80 text-blue-300 border-blue-500/40"
                          : "bg-purple-950/80 text-purple-300 border-purple-500/40"
                      }`}
                    >
                      {isArtist && <Disc3 className="w-2.5 h-2.5" />}
                      {isBrand && <Building2 className="w-2.5 h-2.5" />}
                      {!isArtist && !isBrand && <Brain className="w-2.5 h-2.5" />}
                      <span className="truncate max-w-[90px] sm:max-w-none">{article.pillarLabel}</span>
                    </span>
                  </div>
                </div>

                <div className="p-3.5 sm:p-5 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-[var(--bento-subtle)] font-mono">
                      <span>{article.publishedAt}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {article.readTime}
                      </span>
                    </div>

                    <h2
                      onClick={() => openArticle(article)}
                      className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors cursor-pointer leading-snug line-clamp-2"
                    >
                      {article.title}
                    </h2>

                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2">
                      {article.subtitle}
                    </p>
                  </div>

                  {/* Footer & Read Link */}
                  <div className="pt-2.5 mt-2.5 border-t border-[var(--bento-border)] flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="w-5 h-5 rounded-full border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] flex items-center justify-center text-[8px] font-mono font-bold shrink-0"
                      >
                        {article.author.initials}
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-medium text-[var(--bento-text)] truncate max-w-[80px] sm:max-w-none">{article.author.name}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openArticle(article)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline transition-colors cursor-pointer shrink-0"
                    >
                      <span>Read</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        )}

        {/* Acquisition Banner */}
        <div className="mt-8 relative overflow-hidden rounded-3xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-6 sm:p-10 text-center shadow-sm">
          <div className="max-w-xl mx-auto space-y-3 relative z-10">
            <span className="bento-pill text-xs uppercase tracking-wider">
              Ready to Operationalize
            </span>

            <h3 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
              Step into your dedicated Workspace.
            </h3>

            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              Define your Artist DNA or Brand DNA once. Keedohub fuses positioning with release lifecycles and creative support.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenAuth ? onOpenAuth("signup", "artist") : onNavigateTab?.("command-center")}
                className="w-full sm:w-auto px-5 py-2 rounded-xl bg-theme-accent text-white font-bold text-xs tracking-wide transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <Disc3 className="w-3.5 h-3.5" />
                <span>Artist Workspace</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth ? onOpenAuth("signup", "brand") : onNavigateTab?.("command-center")}
                className="w-full sm:w-auto px-5 py-2 rounded-xl bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] text-[var(--bento-text)] font-bold text-xs tracking-wide transition-all border border-[var(--bento-border)] cursor-pointer flex items-center justify-center gap-2"
              >
                <Building2 className="w-3.5 h-3.5 text-blue-500" />
                <span>Business Workspace</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Article Detail Modal */}
      {activeArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn" onClick={closeArticle}>
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-8 shadow-2xl space-y-5 text-left" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={closeArticle}
              aria-label="Close article"
              className="absolute top-5 right-5 p-2 rounded-xl bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
            >
              ✕
            </button>

            <div className="space-y-2.5 pr-8">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                {activeArticle.pillarLabel} • {activeArticle.readTime}
              </span>
              <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] leading-snug">
                {activeArticle.title}
              </h2>
              <p className="text-sm text-[var(--bento-muted)] italic">
                {activeArticle.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--bento-bg)] border border-[var(--bento-border)]">
              <span
                aria-hidden="true"
                className="w-9 h-9 rounded-full border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] flex items-center justify-center text-xs font-mono font-bold shrink-0"
              >
                {activeArticle.author.initials}
              </span>
              <div>
                <p className="text-xs font-bold text-[var(--bento-text)]">{activeArticle.author.name}</p>
                <p className="text-[11px] text-[var(--bento-muted)]">{activeArticle.author.role}</p>
              </div>
            </div>

            <div className="space-y-3.5 text-xs sm:text-sm text-[var(--bento-text)] leading-relaxed border-t border-[var(--bento-border)] pt-4">
              {activeArticle.content.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-4 space-y-2.5">
              <h4 className="text-xs font-bold text-[var(--accent-pill-text)] uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />
                Operational Takeaways
              </h4>
              <ul className="space-y-1.5 text-xs text-[var(--bento-text)]">
                {activeArticle.takeaways.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--bento-border)]">
              <div className="text-[11px] text-[var(--bento-muted)]">
                Apply this framework inside your workspace.
              </div>
              <button
                type="button"
                onClick={() => {
                  handleCtaClick(activeArticle);
                  closeArticle();
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-theme-accent text-white font-bold text-xs tracking-wide transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{activeArticle.ctaText}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default JournalPage;
