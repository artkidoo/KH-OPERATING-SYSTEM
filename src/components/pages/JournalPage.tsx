import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { savePendingPublicHandoff } from "../../utils/publicHandoff";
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
  Tv,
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
import { KhSessionsPublicView } from "../culture/KhSessionsPublicView";
import { PageVectorHero } from "./PageVectorHero";

import {
  JOURNAL_ARTICLES,
  type JournalArticle,
  type JournalPillar,
} from "../../data/journalArticlesData";

export { JOURNAL_ARTICLES, type JournalArticle, type JournalPillar };

type CultureViewMode = "editorial" | "sessions" | "franchises" | "radar" | "tools" | "participation";
type EditorialSortMode = "latest" | "most_read";

const LOCAL_PREFS_KEY = "keedohub_local_culture_prefs";
const PAGE_INCREMENT = 6;

interface JournalPageProps {
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist") => void;
  onNavigateTab?: (tab: string, section?: string) => void;
}

export const JournalPage: React.FC<JournalPageProps> = ({ onOpenAuth, onNavigateTab }) => {
  const { user, activeWorkspace } = useAuth();
  const [activeSessionSlug, setActiveSessionSlug] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const match = window.location.pathname.match(/^\/(?:culture\/)?sessions\/([^/]+)\/?$/i);
    return match ? decodeURIComponent(match[1]) : null;
  });
  const [viewMode, setViewMode] = useState<CultureViewMode>(() => {
    if (typeof window !== "undefined") {
      if (/^\/(?:culture\/)?sessions(?:\/|$)/i.test(window.location.pathname)) {
        return "sessions";
      }
    }
    return "editorial";
  });
  const [selectedPillar, setSelectedPillar] = useState<JournalPillar>("all");
  const [selectedFranchise, setSelectedFranchise] = useState<CultureFranchiseId | "all">("all");
  const [sortBy, setSortBy] = useState<EditorialSortMode>("latest");
  const [onlySaved, setOnlySaved] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_INCREMENT);
  const [searchQuery, setSearchQuery] = useState("");
  const [radarCategoryFilter, setRadarCategoryFilter] = useState<CultureRadarCategory | "all">("all");

  const [articles, setArticles] = useState<CmsBlogPost[]>([]);
  const [franchises, setFranchises] = useState<CultureFranchiseMeta[]>([]);
  const [radarItems, setRadarItems] = useState<CultureRadarItem[]>([]);
  const [challenges, setChallenges] = useState<CultureChallengeBrief[]>([]);
  const [drops, setDrops] = useState<CultureResourceDrop[]>([]);
  const [sessions, setSessions] = useState<import("../../types").PublicKhSessionEpisode[]>([]);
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
    linkedArtist?: { stageName: string; slug: string; location?: string; genre?: string; avatarUrl?: string } | null;
    linkedRelease?: { title: string; slug: string; releaseType?: string; releaseDate?: string; coverUrl?: string } | null;
    nativePromotion: NativePromotionCampaign | null;
  } | null>(null);

  // Newsletter state
  const [digestEmail, setDigestEmail] = useState(user?.email || "");
  const [digestFrequency, setDigestFrequency] = useState<"weekly" | "biweekly">("weekly");
  const [digestTrack, setDigestTrack] = useState<"artist" | "all">("all");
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
    if (!user) {
      savePendingPublicHandoff({
        source: "kh_culture",
        cultureSlug: slug,
        savedArticleSlugs: next,
      });
    }
    void updateLocalOrRemotePrefs({ savedArticleSlugs: next });
  };

  const toggleSaveDrop = (dropId: string) => {
    const next = savedDropIds.includes(dropId)
      ? savedDropIds.filter((s) => s !== dropId)
      : [...savedDropIds, dropId];
    if (!user) {
      savePendingPublicHandoff({
        source: "kh_culture_drops",
        savedDropIds: next,
      });
    }
    void updateLocalOrRemotePrefs({ savedDropIds: next });
  };

  const toggleFollowFranchise = (franchiseId: CultureFranchiseId) => {
    const next = followedFranchises.includes(franchiseId)
      ? followedFranchises.filter((f) => f !== franchiseId)
      : [...followedFranchises, franchiseId];
    if (!user) {
      savePendingPublicHandoff({
        source: "kh_culture_franchises",
        followedFranchises: next,
      });
    }
    void updateLocalOrRemotePrefs({ followedFranchises: next });
  };

  const loadFeed = async () => {
    setLoading(true);
    setFeedError(null);
    try {
      const track =
        activeWorkspace?.identityType === "artist"
          ? "artist"
          : "all";
      const res = await api.publicContent.getCultureFeed(track);
      if (Array.isArray(res.posts)) setArticles(res.posts);
      if (Array.isArray(res.franchises)) setFranchises(res.franchises);
      if (Array.isArray(res.radar)) setRadarItems(res.radar);
      if (Array.isArray(res.challenges)) setChallenges(res.challenges);
      if (Array.isArray(res.drops)) setDrops(res.drops);
      if (Array.isArray(res.sessions)) setSessions(res.sessions);
      if (Array.isArray(res.recommended)) setRecommended(res.recommended);
      if (res.preferences) setPrefs(res.preferences);
      if (res.systemNoticeBanner?.enabled && res.systemNoticeBanner.text) {
        setSiteNotice(res.systemNoticeBanner);
      }
    } catch {
      try {
        const blogRes = await api.publicContent.getBlog();
        if (Array.isArray(blogRes.posts)) {
          setArticles(blogRes.posts);
        } else {
          setFeedError("Could not load the latest publication feed right now.");
        }
      } catch {
        setFeedError("Could not reach the publication feed right now.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeed();
    const onPopState = () => {
      const path = window.location.pathname;
      const artMatch = path.match(/^\/(?:journal|blog)\/([^/]+)\/?$/i);
      const sessMatch = path.match(/^\/(?:culture\/)?sessions\/([^/]+)\/?$/i);
      setActiveArticleSlug(artMatch ? decodeURIComponent(artMatch[1]) : null);
      if (sessMatch) {
        setActiveSessionSlug(decodeURIComponent(sessMatch[1]));
        setViewMode("sessions");
      } else if (/^\/(?:culture\/)?sessions\/?$/i.test(path)) {
        setActiveSessionSlug(null);
        setViewMode("sessions");
      }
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
          linkedArtist: res.linkedArtist || null,
          linkedRelease: res.linkedRelease || null,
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
        linkedArtist={articleDetailData?.linkedArtist || null}
        linkedRelease={articleDetailData?.linkedRelease || null}
        onArticleViewRecorded={handleArticleViewRecorded}
      />
    );
  }

  const filteredArticles = articles
    .filter((article) => {
      if (article.pillar === "brand" || article.franchise === "fix_this_brand") return false;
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
    if (item.track === "brand") return false;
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
    <div className="w-full min-h-screen text-[var(--bento-text)] pb-20 space-y-6 text-left">
      <PageVectorHero
        kind="journal"
        eyebrow="KH / CULTURE · Editorial & Radar"
        title="Culture, Craft & Opportunities."
        description="Independent reporting, release teardowns, live radar, and working tools for music artists and creative teams."
        rightSlot={
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search essays, radar, topics"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search essays, radar, topics..."
              className="workspace-os-panel w-full pl-9 pr-9 py-2.5 rounded-xl text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)] transition-colors"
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
        }
      />

        {/* Navigation Sub-Bar */}
        <nav
          aria-label="KH Culture Sections"
          className="workspace-os-glass p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "editorial", label: "Culture Home", icon: BookOpen },
                { id: "sessions", label: "KH Sessions", icon: Tv },
                { id: "radar", label: "Discover & Radar", icon: Radar },
                { id: "participation", label: "Drops & Calls", icon: Flame },
                { id: "tools", label: "Creator Tools", icon: Sliders },
              ] as Array<{ id: CultureViewMode; label: string; icon: any }>
            ).map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setViewMode(tab.id);
                    if (tab.id === "sessions") {
                      setActiveSessionSlug(null);
                      if (typeof window !== "undefined") {
                        window.history.pushState({ tab: "journal" }, "", "/culture/sessions");
                      }
                    } else if (tab.id === "editorial" && typeof window !== "undefined") {
                      window.history.pushState({ tab: "journal" }, "", "/culture");
                    }
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-['Space_Grotesk'] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#FF1E1E] text-white border-transparent"
                      : "border-white/10 bg-[#0C0C0C] text-[#EBE6DF]/75 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-xs text-[#EBE6DF]/60 tabular-nums whitespace-nowrap">
            {articles.filter((a) => a.pillar !== "brand" && a.franchise !== "fix_this_brand").length} published
            {sessions.length > 0 ? ` · ${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}` : ""}
          </div>
        </nav>

        {viewMode === "sessions" && (
          <KhSessionsPublicView
            initialEpisodeSlug={activeSessionSlug}
            onSelectEpisode={(slug) => setActiveSessionSlug(slug)}
            onBackToCulture={() => {
              setActiveSessionSlug(null);
              setViewMode("editorial");
              if (typeof window !== "undefined") {
                window.history.pushState({ tab: "journal" }, "", "/culture");
              }
            }}
          />
        )}


      {siteNotice?.enabled && siteNotice.text && (
        <div className="workspace-os-panel rounded-xl border-[var(--accent-border)] bg-[var(--accent-light)] px-4 py-3 text-xs font-medium text-[var(--bento-text)]">
          {siteNotice.text}
        </div>
      )}

      {feedError && (
        <div className="workspace-os-panel rounded-xl border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--bento-text)]">
          <span>{feedError}</span>
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="workspace-os-panel inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold hover:border-[var(--accent-border)] cursor-pointer"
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
                  { id: "artist_releases", label: "Artist Releases" },
                  { id: "nigeria_radar", label: "Nigeria Radar" },
                  { id: "global_radar", label: "Global Radar" },
                  { id: "craft", label: "The Craft" },
                  { id: "opportunities", label: "Opportunities" },
                ] as Array<{ id: JournalPillar; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPillar(p.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                    selectedPillar === p.id
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                      : "workspace-os-panel text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {p.label}
                </button>
              ))}

              {savedSlugs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlySaved((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors tabular-nums whitespace-nowrap ${
                    onlySaved
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                      : "workspace-os-panel text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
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
                  className="workspace-os-panel px-3 py-1.5 rounded-xl text-xs text-[var(--bento-text)]"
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
                className="workspace-os-panel px-3 py-1.5 rounded-xl text-xs text-[var(--bento-text)]"
              >
                <option value="latest">Latest Editions</option>
                <option value="most_read">Most Read</option>
              </select>
            </div>
          </div>

          {loading ? (
            <JournalPageSkeleton />
          ) : filteredArticles.length === 0 ? (
            <div className="workspace-os-glass p-10 text-center space-y-4">
              <div className="text-xs font-semibold text-[#FF1E1E]">
                KEEDOHUB / CULTURE
              </div>
              <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">
                {articles.length === 0
                  ? "No published editorial stories yet."
                  : "No published stories match your current filter."}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-md mx-auto">
                {articles.length === 0
                  ? "Verified release announcements, artist stories, and KH Sessions appear here once approved and published by the editorial desk."
                  : "Clear the active discipline, franchise, or search query to inspect published editorial records."}
              </p>
              {articles.length > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
                >
                  <span>Reset All Filters</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* KH Sessions Spotlight — rendered strictly when real published episodes exist */}
              {sessions.length > 0 && isUnfilteredView && (
                <section className="rounded-xl border border-white/10 bg-[#0B0B0B] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#FF1E1E]">KH Sessions · New Published Episodes</div>
                    <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[#F7F4EE]">
                      {sessions[0].title}
                    </h2>
                    <p className="text-xs text-[#EBE6DF]/70">
                      Featuring {sessions[0].artistName}
                      {sessions[0].durationLabel ? ` · ${sessions[0].durationLabel}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSessionSlug(sessions[0].slug);
                      setViewMode("sessions");
                      if (typeof window !== "undefined") {
                        window.history.pushState({ tab: "journal" }, "", `/culture/sessions/${encodeURIComponent(sessions[0].slug)}`);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF1E1E] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:opacity-95"
                  >
                    <Tv className="w-3.5 h-3.5" />
                    <span>Watch KH Sessions</span>
                  </button>
                </section>
              )}

              {/* Magazine Spread Tier: Lead Feature + Popular / Desk Dispatch Column */}
              {leadArticle && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  <div className="lg:col-span-8 workspace-os-glass overflow-hidden grid grid-cols-1 md:grid-cols-12">
                    <button
                      type="button"
                      onClick={() => openArticle(leadArticle)}
                      aria-label={`Read lead dossier ${leadArticle.title}`}
                      className="md:col-span-7 text-left cursor-pointer bg-[#080808] overflow-hidden group focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 flex items-center"
                    >
                      <EditorialThumbnail
                        article={leadArticle}
                        aspectClassName="aspect-[16/10]"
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
                  <aside className="lg:col-span-4 workspace-os-glass p-5 flex flex-col justify-between gap-4">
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
                              className="workspace-os-row w-full py-3 first:pt-1 last:pb-1 px-1.5 rounded-lg text-left flex items-start gap-3 group cursor-pointer focus:outline-none focus-visible:underline"
                            >
                              <div className="w-24 shrink-0 rounded-lg overflow-hidden border border-[var(--bento-border)]">
                                <EditorialThumbnail article={item} aspectClassName="aspect-[16/10]" />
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
                        className="workspace-os-panel inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-['Space_Grotesk'] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer transition-colors tabular-nums"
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
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
                    {recommended.slice(0, 3).map((rec) => (
                      <div
                        key={rec.id}
                        className="workspace-os-glass p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3"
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
                    <div className="lg:col-span-7 workspace-os-glass p-5 sm:p-6 space-y-4">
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
                            className="workspace-os-row py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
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

                  <div className="lg:col-span-5 workspace-os-glass p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                        Working Studio Utilities
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                        6 Free Tools &amp; Downloadable Blueprints
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                        Run an instant Artist Identity Audit, Release Readiness check, or download verified rollout sheets from Creative Drops.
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
                        className="workspace-os-panel inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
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
                  selectedPillar === "artist"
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
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
            {franchises.map((fr) => {
              const isFollowed = followedFranchises.includes(fr.id);
              const count = articles.filter((a) => a.franchise === fr.id).length;
              return (
                <div
                  key={fr.id}
                  className="workspace-os-glass p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                      <span className="text-[var(--accent-pill-text)] font-bold">{fr.cadence}</span>
                      <span className="text-[var(--bento-subtle)] tabular-nums">{count} published</span>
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
                          : "workspace-os-panel text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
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
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    radarCategoryFilter === cat.id
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                      : "workspace-os-panel text-[var(--bento-muted)]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            {filteredRadar.map((item) => (
              <div
                key={item.id}
                className="workspace-os-glass p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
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
          drops={drops.filter((d) => (d as any).track !== "brand")}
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
      <section className="workspace-os-glass p-6 sm:p-8 space-y-4">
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
              className="workspace-os-panel flex-1 sm:w-56 px-3.5 py-2.5 rounded-xl text-xs text-[var(--bento-text)]"
            />
            <select
              aria-label="Briefing track"
              value={digestTrack}
              onChange={(e) => setDigestTrack(e.target.value as "artist" | "all")}
              className="workspace-os-panel px-3 py-2.5 rounded-xl text-xs text-[var(--bento-text)]"
            >
              <option value="all">All Briefing Topics</option>
              <option value="artist">Artist &amp; Release Track</option>
            </select>
            <select
              aria-label="Digest frequency"
              value={digestFrequency}
              onChange={(e) => setDigestFrequency(e.target.value as "weekly" | "biweekly")}
              className="workspace-os-panel px-3 py-2.5 rounded-xl text-xs text-[var(--bento-text)]"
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
