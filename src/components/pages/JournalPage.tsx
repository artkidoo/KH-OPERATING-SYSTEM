import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Compass,
  Download,
  ExternalLink,
  Eye,
  Flame,
  Mail,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  X,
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
import { EditorialThumbnail } from "../culture/EditorialThumbnail";
import { EditorialArticleCard } from "../culture/EditorialArticleCard";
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
type EditorialSortMode = "latest" | "most_read";

const LOCAL_PREFS_KEY = "keedohub_local_culture_prefs";
const PAGE_INCREMENT = 6;

interface JournalPageProps {
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist" | "brand") => void;
  onNavigateTab?: (tab: string, section?: string) => void;
}

export const JournalPage: React.FC<JournalPageProps> = ({ onOpenAuth, onNavigateTab }) => {
  const { user, activeWorkspace } = useAuth();
  const [viewMode, setViewMode] = useState<CultureViewMode>("editorial");
  const [selectedPillar, setSelectedPillar] = useState<JournalPillar>("all");
  const [selectedFranchise, setSelectedFranchise] = useState<CultureFranchiseId | "all">("all");
  const [sortBy, setSortBy] = useState<EditorialSortMode>("latest");
  const [onlySaved, setOnlySaved] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_INCREMENT);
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
  const [feedError, setFeedError] = useState<string | null>(null);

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
    setFeedError(null);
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
        if (Array.isArray(blogRes.posts) && blogRes.posts.length > 0) {
          setArticles(blogRes.posts);
        } else {
          setFeedError("Could not load the latest publication feed. Showing cached archive baseline.");
        }
      } catch {
        setFeedError("Could not reach the publication feed right now. Showing offline archive baseline.");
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
    setVisibleCount(PAGE_INCREMENT);
  }, [selectedPillar, selectedFranchise, searchQuery, sortBy, onlySaved]);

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

  const handleArticleViewRecorded = (slug: string, viewCount: number, uniqueViewCount: number) => {
    setArticles((prev) =>
      prev.map((a) => (a.slug === slug ? { ...a, viewCount, uniqueViewCount } : a))
    );
    setArticleDetailData((prev) =>
      prev && prev.article.slug === slug
        ? { ...prev, article: { ...prev.article, viewCount, uniqueViewCount } }
        : prev
    );
  };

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

  const resetFilters = () => {
    setSelectedPillar("all");
    setSelectedFranchise("all");
    setSortBy("latest");
    setOnlySaved(false);
    setSearchQuery("");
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
        onArticleViewRecorded={handleArticleViewRecorded}
      />
    );
  }

  const filteredArticles = articles
    .filter((article) => {
      const matchesPillar = selectedPillar === "all" || article.pillar === selectedPillar;
      const matchesFranchise =
        selectedFranchise === "all" || article.franchise === selectedFranchise;
      const matchesSaved = !onlySaved || savedSlugs.includes(article.slug);
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        article.title.toLowerCase().includes(q) ||
        article.subtitle.toLowerCase().includes(q) ||
        (article.excerpt || "").toLowerCase().includes(q) ||
        (article.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchesPillar && matchesFranchise && matchesSaved && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === "most_read") {
        const diff = (b.viewCount || 0) - (a.viewCount || 0);
        if (diff !== 0) return diff;
      }
      return (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "");
    });

  const leadArticle =
    sortBy === "latest"
      ? filteredArticles.find((a) => a.featured) || filteredArticles[0] || null
      : filteredArticles[0] || null;
  const archiveArticles = leadArticle
    ? filteredArticles.filter((a) => a.id !== leadArticle.id)
    : [];

  const hasGenuinePopularViews = articles.some((a) => (a.viewCount || 0) > 0);
  const dispatchRailArticles = [...archiveArticles]
    .sort((a, b) => {
      if (hasGenuinePopularViews) {
        const diff = (b.viewCount || 0) - (a.viewCount || 0);
        if (diff !== 0) return diff;
      }
      return (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "");
    })
    .slice(0, 3);

  const visibleArchive = archiveArticles.slice(0, visibleCount);
  const hasMoreArchive = archiveArticles.length > visibleArchive.length;
  const isUnfilteredView =
    selectedPillar === "all" &&
    selectedFranchise === "all" &&
    !onlySaved &&
    !searchQuery.trim();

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
      <header className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-9 lg:p-11 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span>KH / CULTURE</span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)]">Editorial Intelligence &amp; Creative Radar</span>
              </div>

              <h1
                className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.06]"
                style={{ textWrap: "balance" }}
              >
                Culture, Craft, Verified Opportunities &amp; Tools.
              </h1>

              <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                Independent reporting, brand and release teardowns, live funding &amp; curator radar, and working tools built for artists and creative enterprises.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search essays, radar, topics"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search essays, radar, topics..."
                className="w-full pl-9 pr-9 py-2.5 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--bento-subtle)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Transparent Animated Vector Journal Showcase */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-transparent text-[var(--bento-text)] p-5 sm:p-6 flex flex-col justify-between items-center relative overflow-hidden min-h-[300px]">
            <div className="absolute top-3 left-3 flex items-center gap-1.5 font-mono text-[10px] text-[var(--bento-muted)] uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-red-500 kh-green-blink" />
              <span>KH / CULTURE · Editorial Press</span>
            </div>

            <div className="w-full max-w-[260px] aspect-square flex items-center justify-center relative my-auto">
              <svg viewBox="0 0 240 240" fill="none" className="w-full h-full drop-shadow-xl" aria-label="Animated Journal Press Vector">
                <circle cx="120" cy="120" r="85" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="6 6" className="kh-vec-orbit" />
                <rect x="75" y="70" width="90" height="100" rx="10" stroke="rgba(255,30,30,0.25)" strokeWidth="1.2" className="kh-vec-orbit" style={{ animationDuration: "22s" }} />
                <rect x="90" y="85" width="60" height="12" rx="3" fill="#FF1E1E" fillOpacity="0.85" className="kh-vec-layer-pulse" />
                <rect x="90" y="105" width="40" height="8" rx="2" fill="rgba(255,255,255,0.3)" />
                <rect x="90" y="125" width="60" height="8" rx="2" fill="rgba(255,255,255,0.2)" />
                <rect x="90" y="145" width="50" height="8" rx="2" fill="rgba(255,255,255,0.15)" className="kh-vec-layer-pulse" style={{ animationDelay: "0.6s" }} />
              </svg>
            </div>

            <div className="w-full pt-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
              <span>Editorial Intelligence</span>
              <span className="text-[var(--bento-text)] font-bold">Transparent Vector</span>
            </div>
          </div>
        </div>
      </header>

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

          <div className="font-mono text-[11px] text-[var(--bento-muted)] tabular-nums">
            {articles.length} Essays · {radarItems.length} Live Radar Signals · 6 Free Tools
          </div>
        </nav>


      {siteNotice?.enabled && siteNotice.text && (
        <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-4 py-3 text-xs font-medium text-[var(--bento-text)]">
          {siteNotice.text}
        </div>
      )}

      {feedError && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--bento-text)]">
          <span>{feedError}</span>
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-bold hover:border-[var(--accent-border)] cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry Live Feed</span>
          </button>
        </div>
      )}

      {/* VIEW 1: EDITORIAL MAGAZINE FEED */}
      {viewMode === "editorial" && (
        <div className="space-y-10">
          {/* Discipline Tabs + Franchise + Sort Controls */}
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

              {savedSlugs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlySaved((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors tabular-nums ${
                    onlySaved
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                      : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  <Bookmark className="w-3 h-3" />
                  <span>Saved ({savedSlugs.length})</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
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

              <select
                aria-label="Sort essays"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as EditorialSortMode)}
                className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] text-xs text-[var(--bento-text)]"
              >
                <option value="latest">Latest Editions</option>
                <option value="most_read">Most Read</option>
              </select>
            </div>
          </div>

          {loading ? (
            <JournalPageSkeleton />
          ) : filteredArticles.length === 0 ? (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-10 text-center space-y-4">
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent-pill-text)] font-bold">
                KH / CULTURE Archive
              </div>
              <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">
                No published essays match your current filter.
              </h2>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-md mx-auto">
                Clear the active discipline, franchise, or search query to inspect the complete editorial catalog.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
              >
                <span>Reset All Filters</span>
              </button>
            </div>
          ) : (
            <>
              {/* Magazine Spread Tier: Lead Feature + Popular / Desk Dispatch Column */}
              {leadArticle && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-8 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
                    <button
                      type="button"
                      onClick={() => openArticle(leadArticle)}
                      aria-label={`Read lead dossier ${leadArticle.title}`}
                      className="md:col-span-7 text-left cursor-pointer bg-zinc-950 overflow-hidden group focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      <EditorialThumbnail
                        article={leadArticle}
                        aspectClassName="aspect-[16/10] md:h-full md:aspect-auto min-h-[250px]"
                        lazy={false}
                        imgClassName="transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                      />
                    </button>

                    <div className="md:col-span-5 p-6 flex flex-col justify-between gap-5">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.16em]">
                          <span className="font-bold text-[var(--accent-pill-text)]">
                            LEAD DOSSIER ·{" "}
                            {franchises.find((f) => f.id === leadArticle.franchise)?.name ||
                              leadArticle.pillarLabel}
                          </span>
                          <span className="text-[var(--bento-subtle)] tabular-nums">
                            {leadArticle.readTime}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => openArticle(leadArticle)}
                          className="text-left block cursor-pointer focus:outline-none focus-visible:underline"
                        >
                          <h2 className="font-['Space_Grotesk'] text-2xl sm:text-[26px] font-bold text-[var(--bento-text)] leading-[1.15] hover:text-[var(--accent-pill-text)] transition-colors">
                            {leadArticle.title}
                          </h2>
                        </button>

                        <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed line-clamp-4">
                          {leadArticle.excerpt || leadArticle.subtitle}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-[var(--bento-border)] space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-[var(--bento-text)]">
                              {leadArticle.author.name}
                            </div>
                            <div className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                              {leadArticle.publishedAt}
                              {(leadArticle.viewCount || 0) > 0
                                ? ` · ${(leadArticle.viewCount || 0).toLocaleString()} reads`
                                : ""}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleSaveArticle(leadArticle.slug)}
                            aria-label={
                              savedSlugs.includes(leadArticle.slug)
                                ? "Remove bookmark"
                                : "Bookmark lead dossier"
                            }
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              savedSlugs.includes(leadArticle.slug)
                                ? "text-[var(--accent-pill-text)] bg-[var(--accent-light)]"
                                : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                            }`}
                          >
                            <Bookmark className="w-4 h-4" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => openArticle(leadArticle)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
                        >
                          <span>Read Lead Essay</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Magazine Index Column */}
                  <aside className="lg:col-span-4 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                          {hasGenuinePopularViews ? "Most Read In KH / CULTURE" : "Editorial Desk Index"}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                          {dispatchRailArticles.length} Dispatches
                        </span>
                      </div>

                      {dispatchRailArticles.length > 0 ? (
                        <div className="divide-y divide-[var(--bento-border)]">
                          {dispatchRailArticles.map((item, idx) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => openArticle(item)}
                              className="w-full py-3 first:pt-1 last:pb-1 text-left flex items-start gap-3 group cursor-pointer focus:outline-none focus-visible:underline"
                            >
                              <div className="w-20 shrink-0 rounded-lg overflow-hidden border border-[var(--bento-border)]">
                                <EditorialThumbnail article={item} aspectClassName="aspect-[4/3]" />
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="font-mono text-[9px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold truncate tabular-nums">
                                  0{idx + 1} · {franchises.find((f) => f.id === item.franchise)?.name || item.pillarLabel}
                                </div>
                                <h3 className="font-['Space_Grotesk'] text-xs sm:text-[13px] font-bold text-[var(--bento-text)] leading-snug line-clamp-2 group-hover:text-[var(--accent-pill-text)] transition-colors">
                                  {item.title}
                                </h3>
                                <div className="font-mono text-[10px] text-[var(--bento-subtle)] flex items-center gap-2 tabular-nums">
                                  <span>{item.readTime}</span>
                                  {(item.viewCount || 0) > 0 && (
                                    <span className="inline-flex items-center gap-1">
                                      <Eye className="w-2.5 h-2.5" />
                                      {(item.viewCount || 0).toLocaleString()}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--bento-muted)]">
                          Select another discipline or reset filters to compare additional dispatches.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setViewMode("franchises")}
                      className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      <span>Explore 7 Editorial Franchises</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </aside>
                </section>
              )}

              {/* Asymmetric Editorial Grid + Pagination */}
              {visibleArchive.length > 0 && (
                <section className="space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                        Publication Archive
                      </div>
                      <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] mt-0.5">
                        Recent Essays, Teardowns &amp; Frameworks
                      </h2>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--bento-subtle)] tabular-nums">
                      Showing {visibleArchive.length + 1} of {filteredArticles.length} stories
                    </span>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                    {visibleArchive.map((article) => (
                      <EditorialArticleCard
                        key={article.id}
                        article={article}
                        franchises={franchises}
                        variant="standard"
                        isSaved={savedSlugs.includes(article.slug)}
                        onToggleSave={toggleSaveArticle}
                        onSelect={openArticle}
                      />
                    ))}
                  </div>

                  {hasMoreArchive && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + PAGE_INCREMENT)}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-['Space_Grotesk'] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer transition-colors tabular-nums"
                      >
                        <span>
                          Load More Essays ({archiveArticles.length - visibleArchive.length} remaining)
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* Explainable Recommendations */}
              {recommended.length > 0 && (
                <section className="space-y-4 pt-6 border-t border-[var(--bento-border)]">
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
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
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

              {/* Magazine Discovery Pacing: Radar Watchlist + Interactive Tools & Drops Preview */}
              {isUnfilteredView && (radarItems.length > 0 || drops.length > 0) && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-[var(--bento-border)]">
                  {radarItems.length > 0 && (
                    <div className="lg:col-span-7 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                            Verified Signal Watchlist
                          </div>
                          <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                            Creative Radar Highlights
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewMode("radar")}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                        >
                          <span>Full Radar</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="divide-y divide-[var(--bento-border)]">
                        {radarItems.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                                {item.category.replace(/_/g, " ")} · {item.sourceName}
                              </div>
                              <div className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)] truncate">
                                {item.title}
                              </div>
                            </div>
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline shrink-0"
                            >
                              <span>Inspect</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                        Working Studio Utilities
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                        6 Free Tools &amp; Downloadable Blueprints
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                        Run an instant Brand Audit, Release Readiness check, or download verified rollout sheets from Creative Drops.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setViewMode("tools")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Launch Tools Lab</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("participation")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Creative Drops ({drops.length})</span>
                      </button>
                    </div>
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
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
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

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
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
