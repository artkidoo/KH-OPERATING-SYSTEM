import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Compass,
  ExternalLink,
  Flame,
  Mail,
  Radar,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
} from "lucide-react";
import { JournalPageSkeleton } from "../skeletons/ModuleSkeletons";
import type {
  CmsBlogPost,
  CultureChallengeBrief,
  CultureFranchiseId,
  CultureFranchiseMeta,
  CultureRadarCategory,
  CultureRadarItem,
  CultureRecommendationItem,
  CultureResourceDrop,
  NativePromotionCampaign,
  UserCulturePreferences,
} from "../../types";
import { resolveCultureCoverImage } from "../culture/cultureAssets";
import { getCultureVisitorKey, NativePromotionSlot } from "../culture/NativePromotionSlot";
import { InteractiveToolsLab } from "../culture/InteractiveToolsLab";
import { CultureArticleView } from "../culture/CultureArticleView";
import { CultureParticipationHub } from "../culture/CultureParticipationHub";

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
      initials: "DV",
    },
    tags: ["Release Strategy", "Music Marketing", "Post-Release Growth", "DSP Strategy"],
    excerpt:
      "Most artists exhaust their energy, budget, and creative capacity on the 48 hours surrounding release day, leaving their master catalog stranded. Learn how to sequence Week 1 to 6 post-release assets.",
    content: [
      "Every Friday, over 100,000 new songs are uploaded to major streaming platforms. Algorithms like Spotify's Release Radar and Discover Weekly do not measure release-day vanity numbers; they measure algorithmic velocity, completion rates, save-to-listener ratios, and playlist-add momentum over a 28-day window.",
      "The fatal flaw of modern music rollout is treating release day as an arrival point. In reality, release day is simply minute zero. In the Artist Operating Environment, releases are engineered with a three-tier lifecycle: Pre-Release (Hook Discovery), Launch Window (Conversion), and Post-Release (Algorithmic Anchor).",
      "By setting up contextual Artist DNA before your audio hits distribution, you store your core audience personas, sound aesthetics, and lyric themes in Keedohub's Creative Brain. When week 3 hits, the system automatically suggests fresh narrative angles and contextual reels instead of desperate 'stream my song' posts.",
    ],
    takeaways: [
      "Week 1: Focus purely on save-rate and organic listener retention over raw play counts.",
      "Week 2-3: Transition from audio announcement to lyric-story breakdown and community user-generated clips.",
      "Week 4-6: Pitch DSP editors with real 28-day retention metrics for editorial consideration.",
      "Anchor all promotional assets to your central Artist DNA to keep brand coherence intact.",
    ],
    ctaText: "Setup your Artist DNA & 6-Week Release Engine",
    ctaAction: "artist_signup",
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
      initials: "MC",
    },
    tags: ["DSP Pitch", "Spotify for Artists", "Metadata", "Music Marketing"],
    excerpt:
      "Editorial curators read hundreds of pitches every day. Generic marketing claims get skipped. Specific sound palettes, cultural hooks, and planned promo budgets get placed.",
    content: [
      "When editors open Spotify for Artists or Apple Music for Artists, they scan for three specific pillars: sonic reference points (who does this sit next to?), cultural context (what subculture or mood does this serve?), and the artist's confirmed marketing commit.",
      "Writing 'this is my best song yet' guarantees your pitch is ignored. Editors want objective sonic anchors: 'combines Nigerian Alte rhythms with UK Garage basslines, tailored for late-night driving and chill electronic playlists.'",
      "With Keedohub Studio, your Artist DNA and brand context inform every creative decision. Our production team ensures your metadata, genre tags, and pitch materials are professionally prepared for editorial consideration.",
    ],
    takeaways: [
      "Submit your master audio and pitch at least 21 days prior to release date.",
      "Always list 2 specific marquee playlist targets and explain why your track fits the editorial sequence.",
      "Detail your external traffic commitment: mention planned Reels, TikTok sounds, and direct pre-save ads.",
      "Keep metadata (ISRC, UPC, clean explicit tags, producer credits) pristine and verified.",
    ],
    ctaText: "Request Release Asset Kit in KeedoHub",
    ctaAction: "artist_signup",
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
      initials: "ER",
    },
    tags: ["Branding", "Positioning", "Business Systems", "Operations"],
    excerpt:
      "Most creative agencies and modern brands juggle 7 different tools: Notion for notes, Google Docs for proposals, Stripe for billing, and Slack for chat. Here is why unifying your Brand DNA transforms delivery.",
    content: [
      "Disconnection is the silent killer of early and mid-stage businesses. The marketing team writes copy that contradicts sales agreements; proposals don't reflect updated pricing tiers; and invoice generation takes 45 minutes of manual back-and-forth.",
      "A true Brand Operating Environment unifies Brand DNA (positioning, value proposition, client personas, core offers) with Business Operations (proposals, contracts, invoices, and service deliveries).",
      "When a client requests a quote, Keedohub automatically pulls from your verified Products & Services catalog, applies your branded typography and voice, and issues a trackable proposal ready for instant e-signature.",
    ],
    takeaways: [
      "Eliminate fragmented dashboards in favor of ONE central operating context.",
      "Anchor company letters, proposals, and contracts to immutable Brand DNA guidelines.",
      "Speed up the quote-to-cash lifecycle from 5 days to under 15 minutes.",
      "Ensure every outgoing artifact mirrors the brand's premium positioning.",
    ],
    ctaText: "Operationalize Your Business with Brand OS",
    ctaAction: "brand_signup",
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
      initials: "KV",
    },
    tags: ["Creative Intelligence", "AI Architecture", "Culture & Trends", "Creative Brain"],
    excerpt:
      "Every generic ChatGPT prompt yields the same corporate jargon. How Keedohub's Creative Brain fuses DNA, upcoming deadlines, and existing catalog to output high-conviction creative direction.",
    content: [
      "The novelty of generic text and image generation has faded. When every creator and company has access to the same foundational models, generic outputs blend into white noise. The differentiator is proprietary context.",
      "In Keedohub, the Creative Brain does not ask you for prompts. It already knows your target demographic, your sonic signatures, your competitive landscape, your current release stage, and your unresolved tasks.",
      "Formula: Artist/Brand DNA + Active Release/Project + Upcoming Deadlines + Catalog History = Operating Intelligence. The system simply surfaces the next best action.",
    ],
    takeaways: [
      "Stop wasting hours crafting multi-paragraph prompts into isolated chatbots.",
      "Maintain a living creative memory that grows smarter with every release and project completed.",
      "Let intelligence handle operational grunt work so you focus entirely on high-taste creative execution.",
    ],
    ctaText: "Experience Contextual Creative Brain",
    ctaAction: "artist_signup",
  },
];

type CultureViewMode = "editorial" | "franchises" | "radar" | "tools" | "participation";

const LOCAL_PREFS_KEY = "keedohub_local_culture_prefs";

interface JournalPageProps {
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist" | "brand") => void;
  onNavigateTab?: (tab: string, section?: string) => void;
}

export const JournalPage: React.FC<JournalPageProps> = ({ onOpenAuth, onNavigateTab }) => {
  const { user, activeWorkspace } = useAuth();
  const [viewMode, setViewMode] = useState<CultureViewMode>("editorial");
  const [selectedPillar, setSelectedPillar] = useState<JournalPillar>("all");
  const [selectedFranchise, setSelectedFranchise] = useState<CultureFranchiseId | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [radarCategoryFilter, setRadarCategoryFilter] = useState<CultureRadarCategory | "all">("all");

  const [articles, setArticles] = useState<CmsBlogPost[]>(JOURNAL_ARTICLES as CmsBlogPost[]);
  const [franchises, setFranchises] = useState<CultureFranchiseMeta[]>([]);
  const [radarItems, setRadarItems] = useState<CultureRadarItem[]>([]);
  const [challenges, setChallenges] = useState<CultureChallengeBrief[]>([]);
  const [drops, setDrops] = useState<CultureResourceDrop[]>([]);
  const [recommended, setRecommended] = useState<CultureRecommendationItem[]>([]);
  const [siteNotice, setSiteNotice] = useState<{ enabled: boolean; type: string; text: string } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [prefs, setPrefs] = useState<Partial<UserCulturePreferences>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(LOCAL_PREFS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [activeArticleSlug, setActiveArticleSlug] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const match = window.location.pathname.match(/^\/(?:journal|blog)\/([^/]+)\/?$/i);
    return match ? decodeURIComponent(match[1]) : null;
  });
  const [articleDetailData, setArticleDetailData] = useState<{
    article: CmsBlogPost;
    relatedArticles: CmsBlogPost[];
    nativePromotion: NativePromotionCampaign | null;
  } | null>(null);

  // Newsletter state
  const [digestEmail, setDigestEmail] = useState(user?.email || "");
  const [digestFrequency, setDigestFrequency] = useState<"weekly" | "biweekly">("weekly");
  const [digestTrack, setDigestTrack] = useState<"artist" | "brand" | "all">("all");
  const [digestNotice, setDigestNotice] = useState<string | null>(null);
  const [digestBusy, setDigestBusy] = useState(false);

  const savedSlugs = prefs.savedArticleSlugs || [];
  const savedDropIds = prefs.savedDropIds || [];
  const followedFranchises = prefs.followedFranchises || [];

  const updateLocalOrRemotePrefs = async (patch: Partial<UserCulturePreferences>) => {
    const merged = { ...prefs, ...patch };
    setPrefs(merged);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage quota
      }
    }
    if (user) {
      try {
        const res = await api.culture.updatePreferences(patch);
        setPrefs(res.preferences);
      } catch {
        // non-blocking
      }
    }
  };

  const toggleSaveArticle = (slug: string) => {
    const next = savedSlugs.includes(slug)
      ? savedSlugs.filter((s) => s !== slug)
      : [...savedSlugs, slug];
    void updateLocalOrRemotePrefs({ savedArticleSlugs: next });
  };

  const toggleSaveDrop = (dropId: string) => {
    const next = savedDropIds.includes(dropId)
      ? savedDropIds.filter((s) => s !== dropId)
      : [...savedDropIds, dropId];
    void updateLocalOrRemotePrefs({ savedDropIds: next });
  };

  const toggleFollowFranchise = (franchiseId: CultureFranchiseId) => {
    const next = followedFranchises.includes(franchiseId)
      ? followedFranchises.filter((f) => f !== franchiseId)
      : [...followedFranchises, franchiseId];
    void updateLocalOrRemotePrefs({ followedFranchises: next });
  };

  const loadFeed = async () => {
    setLoading(true);
    try {
      const track =
        activeWorkspace?.identityType === "artist"
          ? "artist"
          : activeWorkspace?.identityType === "brand"
          ? "brand"
          : "all";
      const res = await api.publicContent.getCultureFeed(track);
      if (Array.isArray(res.posts) && res.posts.length > 0) setArticles(res.posts);
      if (Array.isArray(res.franchises)) setFranchises(res.franchises);
      if (Array.isArray(res.radar)) setRadarItems(res.radar);
      if (Array.isArray(res.challenges)) setChallenges(res.challenges);
      if (Array.isArray(res.drops)) setDrops(res.drops);
      if (Array.isArray(res.recommended)) setRecommended(res.recommended);
      if (res.preferences) setPrefs(res.preferences);
      if (res.systemNoticeBanner?.enabled && res.systemNoticeBanner.text) {
        setSiteNotice(res.systemNoticeBanner);
      }
    } catch {
      try {
        const blogRes = await api.publicContent.getBlog();
        if (Array.isArray(blogRes.posts) && blogRes.posts.length > 0) setArticles(blogRes.posts);
      } catch {
        // retain static baseline fallback
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeed();
    const onPopState = () => {
      const match = window.location.pathname.match(/^\/(?:journal|blog)\/([^/]+)\/?$/i);
      setActiveArticleSlug(match ? decodeURIComponent(match[1]) : null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [activeWorkspace?.identityType]);

  useEffect(() => {
    if (!activeArticleSlug) {
      setArticleDetailData(null);
      return;
    }
    let active = true;
    const visitorKey = getCultureVisitorKey();
    api.publicContent
      .getCultureArticle(activeArticleSlug, visitorKey)
      .then((res) => {
        if (!active) return;
        setArticleDetailData({
          article: res.article,
          relatedArticles: res.relatedArticles || [],
          nativePromotion: res.nativePromotion || null,
        });
      })
      .catch(() => {
        if (!active) return;
        const localMatch = articles.find((a) => a.slug === activeArticleSlug);
        if (localMatch) {
          setArticleDetailData({
            article: localMatch,
            relatedArticles: articles.filter((a) => a.slug !== localMatch.slug).slice(0, 3),
            nativePromotion: null,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [activeArticleSlug, articles.length]);

  const openArticle = (article: CmsBlogPost) => {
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
    setArticleDetailData(null);
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "journal" }, "", "/journal");
    }
  };

  const handleSubscribeNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!digestEmail.trim()) return;
    setDigestBusy(true);
    setDigestNotice(null);
    try {
      await api.publicContent.subscribeNewsletter({
        email: digestEmail.trim(),
        frequency: digestFrequency,
        preferredTrack: digestTrack,
        followedFranchises,
      });
      setDigestNotice("Subscribed to the KH / CULTURE briefing digest.");
    } catch (err: any) {
      setDigestNotice(err?.message || "Could not subscribe with that email.");
    } finally {
      setDigestBusy(false);
    }
  };

  const handleUnsubscribeNewsletter = async () => {
    if (!digestEmail.trim()) {
      setDigestNotice("Enter your email address above to unsubscribe immediately.");
      return;
    }
    setDigestBusy(true);
    try {
      await api.publicContent.unsubscribeNewsletter({ email: digestEmail.trim() });
      setDigestNotice("Unsubscribed cleanly. You will not receive future digests.");
    } catch {
      setDigestNotice("No active subscription found for that address.");
    } finally {
      setDigestBusy(false);
    }
  };

  const activeArticle =
    articleDetailData?.article ||
    (activeArticleSlug ? articles.find((a) => a.slug === activeArticleSlug) || null : null);

  if (activeArticleSlug && !activeArticle && loading) {
    return <JournalPageSkeleton />;
  }

  if (activeArticle) {
    return (
      <CultureArticleView
        article={activeArticle}
        relatedArticles={
          articleDetailData?.relatedArticles ||
          articles.filter((a) => a.slug !== activeArticle.slug).slice(0, 3)
        }
        franchises={franchises}
        nativePromotion={articleDetailData?.nativePromotion || null}
        isSaved={savedSlugs.includes(activeArticle.slug)}
        onToggleSave={toggleSaveArticle}
        onBack={closeArticle}
        onSelectArticle={openArticle}
        onOpenToolTab={() => {
          closeArticle();
          setViewMode("tools");
        }}
        onOpenAuth={onOpenAuth}
        onNavigateTab={onNavigateTab}
        activeWorkspaceId={activeWorkspace?.id}
      />
    );
  }

  const filteredArticles = articles.filter((article) => {
    const matchesPillar = selectedPillar === "all" || article.pillar === selectedPillar;
    const matchesFranchise =
      selectedFranchise === "all" || article.franchise === selectedFranchise;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      article.title.toLowerCase().includes(q) ||
      article.subtitle.toLowerCase().includes(q) ||
      (article.tags || []).some((t) => t.toLowerCase().includes(q));
    return matchesPillar && matchesFranchise && matchesSearch;
  });

  const leadArticle = filteredArticles.find((a) => a.featured) || filteredArticles[0] || null;
  const archiveArticles = leadArticle
    ? filteredArticles.filter((a) => a.id !== leadArticle.id)
    : [];

  const filteredRadar = radarItems.filter((item) => {
    const matchesCat = radarCategoryFilter === "all" || item.category === radarCategoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.sourceName.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  return (
    <div className="w-full min-h-screen text-[var(--bento-text)] pb-20 space-y-8 text-left">
      {/* Editorial Publication Header */}
      <header className="border-b border-[var(--bento-border)] pb-6 pt-2 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex items-center gap-3 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-5 bg-theme-accent shrink-0" />
              <span>KH / CULTURE · Editorial Intelligence &amp; Creative Radar</span>
            </div>
            <h1 className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.08]">
              Culture, Craft, Verified Opportunities &amp; Tools.
            </h1>
            <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-2xl">
              Independent reporting, brand and release teardowns, live funding &amp; curator radar, and working tools built for artists and creative enterprises.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search essays, radar, topics..."
              className="w-full pl-9 pr-3 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500 transition-colors"
            />
          </div>
        </div>

        {/* Navigation Sub-Bar */}
        <nav
          aria-label="KH Culture Sections"
          className="flex flex-wrap items-center justify-between gap-3 pt-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "editorial", label: "Editorial & Essays", icon: BookOpen },
                { id: "franchises", label: "7 Franchises", icon: Compass },
                { id: "radar", label: "Creative Radar", icon: Radar },
                { id: "tools", label: "6 Interactive Tools", icon: Sliders },
                { id: "participation", label: "Challenges & Drops", icon: Flame },
              ] as Array<{ id: CultureViewMode; label: string; icon: any }>
            ).map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-['Space_Grotesk'] font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-theme-accent text-white border-transparent shadow-sm"
                      : "bg-[var(--bento-card)] border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="font-mono text-[11px] text-[var(--bento-muted)]">
            {articles.length} Essays · {radarItems.length} Live Radar Signals · 6 Free Tools
          </div>
        </nav>
      </header>

      {siteNotice?.enabled && siteNotice.text && (
        <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-4 py-3 text-xs font-medium text-[var(--bento-text)]">
          {siteNotice.text}
        </div>
      )}

      {/* VIEW 1: EDITORIAL MAGAZINE FEED */}
      {viewMode === "editorial" && (
        <div className="space-y-10">
          {/* Pillar + Franchise Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "All Disciplines" },
                  { id: "artist", label: "Artists & Releases" },
                  { id: "brand", label: "Brands & Operations" },
                  { id: "creative_intelligence", label: "Creative Intelligence" },
                ] as Array<{ id: JournalPillar; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPillar(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    selectedPillar === p.id
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {franchises.length > 0 && (
              <select
                aria-label="Filter by Franchise"
                value={selectedFranchise}
                onChange={(e) => setSelectedFranchise(e.target.value as CultureFranchiseId | "all")}
                className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              >
                <option value="all">All Franchises</option>
                {franchises.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {loading ? (
            <JournalPageSkeleton />
          ) : (
            <>
              {/* Featured Lead Magazine Story */}
              {leadArticle && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden">
                  <div
                    onClick={() => openArticle(leadArticle)}
                    className="lg:col-span-7 cursor-pointer bg-zinc-950 overflow-hidden"
                  >
                    <img
                      src={resolveCultureCoverImage(leadArticle).src}
                      alt={leadArticle.title}
                      className="w-full h-full min-h-[240px] max-h-[420px] object-cover hover:scale-[1.02] transition-transform duration-500"
                    />
                  </div>
                  <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em]">
                        <span className="font-bold text-[var(--accent-pill-text)]">
                          LEAD DOSSIER · {leadArticle.pillarLabel}
                        </span>
                        <span className="text-[var(--bento-subtle)]">{leadArticle.readTime}</span>
                      </div>
                      <h2
                        onClick={() => openArticle(leadArticle)}
                        className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] leading-tight cursor-pointer hover:text-[var(--accent-pill-text)] transition-colors"
                      >
                        {leadArticle.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                        {leadArticle.excerpt}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[var(--bento-border)] flex items-center justify-between gap-3">
                      <div className="text-xs">
                        <div className="font-bold text-[var(--bento-text)]">
                          {leadArticle.author.name}
                        </div>
                        <div className="text-[11px] text-[var(--bento-muted)]">
                          {leadArticle.publishedAt}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openArticle(leadArticle)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
                      >
                        <span>Read Essay</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Secondary & Archive Editorial Tiers */}
              {archiveArticles.length > 0 && (
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {archiveArticles.map((article) => {
                    const cover = resolveCultureCoverImage(article);
                    const isSaved = savedSlugs.includes(article.slug);
                    const franchise = franchises.find((f) => f.id === article.franchise);
                    return (
                      <article
                        key={article.id}
                        className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between hover:border-[var(--accent-border)] transition-colors"
                      >
                        <div>
                          <div
                            onClick={() => openArticle(article)}
                            className="aspect-[16/10] overflow-hidden cursor-pointer bg-zinc-950"
                          >
                            <img
                              src={cover.src}
                              alt={cover.alt}
                              className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                            />
                          </div>
                          <div className="p-5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                              <span className="font-bold text-[var(--accent-pill-text)] truncate">
                                {franchise?.name || article.pillarLabel}
                              </span>
                              <span className="text-[var(--bento-subtle)] shrink-0">
                                {article.readTime}
                              </span>
                            </div>
                            <h3
                              onClick={() => openArticle(article)}
                              className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] leading-snug cursor-pointer hover:text-[var(--accent-pill-text)] line-clamp-2"
                            >
                              {article.title}
                            </h3>
                            <p className="text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2">
                              {article.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="px-5 py-3.5 border-t border-[var(--bento-border)] flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[var(--bento-muted)] truncate">
                            {article.author.name} · {article.publishedAt}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleSaveArticle(article.slug)}
                              aria-label={isSaved ? "Remove bookmark" : "Bookmark article"}
                              className={`p-1 rounded cursor-pointer ${
                                isSaved
                                  ? "text-[var(--accent-pill-text)]"
                                  : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                              }`}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openArticle(article)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer hover:underline"
                            >
                              <span>Read</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}

              {/* Explainable Recommendations & Live Radar Preview */}
              {recommended.length > 0 && (
                <section className="space-y-4 pt-4 border-t border-[var(--bento-border)]">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                        Explainable Curation
                      </div>
                      <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] mt-0.5">
                        Recommended For Your Next Session
                      </h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {recommended.slice(0, 3).map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold">
                            {rec.kind} · {rec.track}
                          </div>
                          <h3 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)]">
                            {rec.title}
                          </h3>
                          <p className="text-[11px] text-[var(--bento-muted)]">{rec.whyRecommended}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (rec.kind === "article") {
                              const found = articles.find((a) => a.slug === rec.slugOrId);
                              if (found) openArticle(found);
                            } else if (rec.kind === "radar") {
                              setViewMode("radar");
                            } else if (rec.kind === "drop") {
                              setViewMode("participation");
                            } else {
                              setViewMode("tools");
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer hover:underline w-fit"
                        >
                          <span>{rec.ctaLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Contextual Native Promotion Placement */}
              <NativePromotionSlot
                placement="editorial_native"
                audience={
                  selectedPillar === "brand"
                    ? "brand"
                    : selectedPillar === "artist"
                    ? "artist"
                    : "all"
                }
                surfacePath="/journal"
                workspaceId={activeWorkspace?.id}
                onNavigateTab={onNavigateTab}
                onOpenAuth={onOpenAuth}
              />
            </>
          )}
        </div>
      )}

      {/* VIEW 2: 7 EDITORIAL FRANCHISES */}
      {viewMode === "franchises" && (
        <section className="space-y-6">
          <div className="border-b border-[var(--bento-border)] pb-3">
            <h2 className="font-['Space_Grotesk'] text-2xl font-bold text-[var(--bento-text)]">
              Seven Recurring Editorial Franchises
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] mt-1">
              Follow specific series to shape your reading recommendations and digest briefings.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {franchises.map((fr) => {
              const isFollowed = followedFranchises.includes(fr.id);
              const count = articles.filter((a) => a.franchise === fr.id).length;
              return (
                <div
                  key={fr.id}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                      <span className="text-[var(--accent-pill-text)] font-bold">{fr.cadence}</span>
                      <span className="text-[var(--bento-subtle)]">{count} published</span>
                    </div>
                    <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                      {fr.name}
                    </h3>
                    <p className="text-xs font-medium text-[var(--bento-text)]">{fr.tagline}</p>
                    <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{fr.description}</p>
                  </div>

                  <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFollowFranchise(fr.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        isFollowed
                          ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                          : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {isFollowed ? "Following" : "Follow Franchise"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFranchise(fr.id);
                        setViewMode("editorial");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer hover:underline"
                    >
                      <span>View Issues</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* VIEW 3: CREATIVE RADAR */}
      {viewMode === "radar" && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                Verified Live Watchlist
              </div>
              <h2 className="font-['Space_Grotesk'] text-2xl font-bold text-[var(--bento-text)] mt-1">
                Creative Radar: Opportunities, Releases &amp; Shifts
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All Signals" },
                  { id: "opportunity", label: "Opportunities" },
                  { id: "artist_spotlight", label: "Artists" },
                  { id: "tool_resource", label: "Tools" },
                  { id: "culture_trend", label: "Trends" },
                  { id: "industry_shift", label: "Industry Shifts" },
                ] as Array<{ id: CultureRadarCategory | "all"; label: string }>
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setRadarCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    radarCategoryFilter === cat.id
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredRadar.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className="font-bold text-[var(--accent-pill-text)]">
                      {item.category.replace(/_/g, " ")} · {item.track}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-500">
                      <ShieldCheck className="w-3 h-3" />
                      {(item.freshness || "verified_fresh").replace(/_/g, " ")}
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{item.summary}</p>
                </div>

                <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-3 text-[11px]">
                  <div className="font-mono text-[var(--bento-subtle)]">
                    Source: {item.sourceName}
                    {item.expiresAt
                      ? ` · Expires ${new Date(item.expiresAt).toLocaleDateString()}`
                      : ""}
                  </div>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)] hover:underline"
                  >
                    <span>{item.actionLabel || "Inspect Source"}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* VIEW 4: 6 INTERACTIVE PUBLIC TOOLS */}
      {viewMode === "tools" && (
        <InteractiveToolsLab
          activeWorkspaceId={activeWorkspace?.id}
          isAuthenticated={Boolean(user)}
          onOpenAuth={onOpenAuth}
        />
      )}

      {/* VIEW 5: CHALLENGES, DROPS & COMMUNITY SUBMISSIONS */}
      {viewMode === "participation" && (
        <CultureParticipationHub
          challenges={challenges}
          drops={drops}
          savedDropIds={savedDropIds}
          onToggleSaveDrop={toggleSaveDrop}
          onDropDownloaded={(updated) =>
            setDrops((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
          }
          activeWorkspaceId={activeWorkspace?.id}
          userFullName={user?.fullName}
          userEmail={user?.email}
        />
      )}

      {/* Culture Briefing Newsletter & Unsubscribe Bar */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-8 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <Mail className="w-3.5 h-3.5" />
              <span>KH / CULTURE Briefing · Real Opt-In &amp; One-Click Unsubscribe</span>
            </div>
            <h3 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">
              Never Miss Verified Creative Opportunities &amp; New Drops.
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">
              Zero spam. Curated release architecture essays, verified radar deadlines, and new studio tools delivered on your chosen cadence.
            </p>
          </div>

          <form
            onSubmit={handleSubscribeNewsletter}
            className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto"
          >
            <input
              type="email"
              required
              value={digestEmail}
              onChange={(e) => setDigestEmail(e.target.value)}
              placeholder="you@studio.com"
              className="flex-1 sm:w-56 px-3.5 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
            />
            <select
              aria-label="Briefing track"
              value={digestTrack}
              onChange={(e) => setDigestTrack(e.target.value as "artist" | "brand" | "all")}
              className="px-3 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
            >
              <option value="all">All Tracks</option>
              <option value="artist">Artist Track</option>
              <option value="brand">Brand Track</option>
            </select>
            <select
              aria-label="Digest frequency"
              value={digestFrequency}
              onChange={(e) => setDigestFrequency(e.target.value as "weekly" | "biweekly")}
              className="px-3 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
            >
              <option value="weekly">Weekly</option>
              <option value="biweekly">Bi-weekly</option>
            </select>
            <button
              type="submit"
              disabled={digestBusy}
              className="px-4 py-2.5 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95 disabled:opacity-60"
            >
              {digestBusy ? "Saving..." : "Subscribe"}
            </button>
            <button
              type="button"
              onClick={handleUnsubscribeNewsletter}
              className="px-3 py-2.5 rounded-xl border border-[var(--bento-border)] text-xs text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              Unsubscribe
            </button>
          </form>
        </div>

        {digestNotice && (
          <div className="text-xs font-medium text-[var(--accent-pill-text)] pt-1">
            <Sparkles className="w-3.5 h-3.5 inline mr-1.5" />
            {digestNotice}
          </div>
        )}
      </section>
    </div>
  );
};

export default JournalPage;
