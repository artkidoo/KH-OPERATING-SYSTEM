import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { savePendingPublicHandoff } from "../../utils/publicHandoff";
import {
  ArrowRight,
  Bookmark,
  Eye,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { JournalPageSkeleton } from "../skeletons/ModuleSkeletons";
import type {
  CmsBlogPost,
  CultureFranchiseId,
  CultureFranchiseMeta,
  NativePromotionCampaign,
  UserCulturePreferences,
} from "../../types";
import { EditorialThumbnail } from "../culture/EditorialThumbnail";
import { EditorialArticleCard } from "../culture/EditorialArticleCard";
import { getCultureVisitorKey, NativePromotionSlot } from "../culture/NativePromotionSlot";
import { CultureArticleView } from "../culture/CultureArticleView";
import { PageVectorHero } from "./PageVectorHero";

import {
  JOURNAL_ARTICLES,
  type JournalArticle,
  type JournalPillar,
} from "../../data/journalArticlesData";

export { JOURNAL_ARTICLES, type JournalArticle, type JournalPillar };

type EditorialSortMode = "latest" | "most_read";

const LOCAL_PREFS_KEY = "keedohub_local_culture_prefs";
const PAGE_INCREMENT = 6;

interface JournalPageProps {
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist") => void;
  onNavigateTab?: (tab: string, section?: string) => void;
}

export const JournalPage: React.FC<JournalPageProps> = ({ onOpenAuth, onNavigateTab }) => {
  const { user, activeWorkspace } = useAuth();
  const [selectedPillar, setSelectedPillar] = useState<JournalPillar>("all");
  const [selectedFranchise, setSelectedFranchise] = useState<CultureFranchiseId | "all">("all");
  const [sortBy, setSortBy] = useState<EditorialSortMode>("latest");
  const [onlySaved, setOnlySaved] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_INCREMENT);
  const [searchQuery, setSearchQuery] = useState("");

  const [articles, setArticles] = useState<CmsBlogPost[]>([]);
  const [franchises, setFranchises] = useState<CultureFranchiseMeta[]>([]);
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

  const savedSlugs = prefs.savedArticleSlugs || [];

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

  const loadFeed = async () => {
    setLoading(true);
    setFeedError(null);
    try {
      const track = activeWorkspace?.identityType === "artist" ? "artist" : "all";
      const res = await api.publicContent.getCultureFeed(track);
      if (Array.isArray(res.posts)) setArticles(res.posts);
      if (Array.isArray(res.franchises)) setFranchises(res.franchises);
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
      setActiveArticleSlug(artMatch ? decodeURIComponent(artMatch[1]) : null);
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
        onOpenAuth={onOpenAuth}
        onNavigateTab={onNavigateTab}
        activeWorkspaceId={activeWorkspace?.id}
        linkedArtist={articleDetailData?.linkedArtist || null}
        linkedRelease={articleDetailData?.linkedRelease || null}
        onArticleViewRecorded={handleArticleViewRecorded}
      />
    );
  }

  const publishedArtistArticles = articles.filter(
    (article) => article.pillar !== "brand" && article.franchise !== "fix_this_brand"
  );

  const filteredArticles = publishedArtistArticles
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

  const hasGenuinePopularViews = publishedArtistArticles.some((a) => (a.viewCount || 0) > 0);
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

  return (
    <div className="w-full min-h-screen text-[var(--bento-text)] pb-20 space-y-8 text-left">
      <PageVectorHero
        kind="journal"
        eyebrow="KH / CULTURE · Editorial Publication"
        title="Culture, Craft & Stories."
        description="Essays, artist stories, and release playbooks for independent musicians."
        rightSlot={
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search essays and topics"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search essays and topics..."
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

      {/* Simplified Culture Home: Filter Bar + Editorial Stories */}
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "All Essays" },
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
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors tabular-nums whitespace-nowrap shrink-0 ${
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
            <span className="text-xs text-[var(--bento-subtle)] tabular-nums whitespace-nowrap mr-1">
              {filteredArticles.length} {filteredArticles.length === 1 ? "story" : "stories"}
            </span>

            {franchises.length > 0 && (
              <select
                aria-label="Filter by Series"
                value={selectedFranchise}
                onChange={(e) => setSelectedFranchise(e.target.value as CultureFranchiseId | "all")}
                className="workspace-os-panel px-3 py-1.5 rounded-lg text-xs text-[var(--bento-text)]"
              >
                <option value="all">All Series</option>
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
              className="workspace-os-panel px-3 py-1.5 rounded-lg text-xs text-[var(--bento-text)]"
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
            <div className="text-xs font-semibold text-[#FF1E1E]">KH / CULTURE</div>
            <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">
              {publishedArtistArticles.length === 0
                ? "No published stories yet."
                : "No published stories match your current filter."}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-md mx-auto">
              {publishedArtistArticles.length === 0
                ? "Verified release dispatches and artist stories appear here once published by the editorial desk."
                : "Clear the active topic filter or search query to read all published stories."}
            </p>
            {publishedArtistArticles.length > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
              >
                <span>Reset All Filters</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Lead Story + Compact Desk Index */}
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
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium">
                        <span className="font-bold text-[var(--accent-pill-text)]">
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
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
                      >
                        <span>Read Essay</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <aside className="lg:col-span-4 workspace-os-glass p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                        {hasGenuinePopularViews ? "Most Read" : "Editorial Index"}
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
                                0{idx + 1} ·{" "}
                                {franchises.find((f) => f.id === item.franchise)?.name ||
                                  item.pillarLabel}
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
                        Select another topic or reset filters to explore more stories.
                      </p>
                    )}
                  </div>
                </aside>
              </section>
            )}

            {/* Editorial Archive Grid */}
            {visibleArchive.length > 0 && (
              <section className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
                  <div>
                    <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">
                      More From KH / CULTURE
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
                      className="workspace-os-panel inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-xs font-['Space_Grotesk'] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer transition-colors tabular-nums"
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

            <NativePromotionSlot
              placement="editorial_native"
              audience={selectedPillar === "artist" ? "artist" : "all"}
              surfacePath="/journal"
              workspaceId={activeWorkspace?.id}
              onNavigateTab={onNavigateTab}
              onOpenAuth={onOpenAuth}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default JournalPage;
