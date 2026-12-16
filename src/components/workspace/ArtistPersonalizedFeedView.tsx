import React, { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Eye,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import type { ArtistFeedCategory, ArtistFeedItem, ArtistFeedResponse } from "../../types";

interface ArtistPersonalizedFeedViewProps {
  feed: ArtistFeedResponse | null;
  loading: boolean;
  selectedCategory: ArtistFeedCategory | "all";
  includeDismissed: boolean;
  onSelectCategory: (cat: ArtistFeedCategory | "all") => void;
  onToggleIncludeDismissed: (next: boolean) => void;
  onDismissItem: (itemId: string, action?: "dismissed" | "restore") => void;
  onToggleSaveItem: (itemId: string, saved: boolean) => void;
  onOpenItem: (item: ArtistFeedItem) => void;
  onNavigateProfile: () => void;
}

const CATEGORY_TABS: Array<{ id: ArtistFeedCategory | "all"; label: string }> = [
  { id: "all", label: "All For You" },
  { id: "opportunity", label: "Opportunities" },
  { id: "collaborator", label: "Collaborators" },
  { id: "playlist", label: "Playlists" },
  { id: "release_creative", label: "Release & Creative" },
  { id: "guide_update", label: "Guides & Updates" },
];

export const ArtistPersonalizedFeedView: React.FC<ArtistPersonalizedFeedViewProps> = ({
  feed,
  loading,
  selectedCategory,
  includeDismissed,
  onSelectCategory,
  onToggleIncludeDismissed,
  onDismissItem,
  onToggleSaveItem,
  onOpenItem,
  onNavigateProfile,
}) => {
  const [savedOnly, setSavedOnly] = useState(false);

  if (loading && !feed) {
    return (
      <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 space-y-4">
        <div className="h-5 w-52 rounded skeleton-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-2 gap-2.5 sm:gap-3">
          <div className="h-36 rounded-xl skeleton-pulse" />
          <div className="h-36 rounded-xl skeleton-pulse" />
        </div>
      </div>
    );
  }

  const profile = feed?.matchingProfile;
  const rawItems = feed?.items || [];
  const items = savedOnly ? rawItems.filter((it) => it.isSaved) : rawItems;

  return (
    <div className="space-y-4">
      {/* Personalization Context & Filter Header */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Personalized Artist Feed</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--bento-text)] tracking-tight">
              Curated Opportunities, Collaborators &amp; Studio Prompts
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Matched for{" "}
              <strong className="text-[var(--bento-text)]">
                {profile?.artistName || "your workspace"}
              </strong>
              {profile?.genre ? ` · ${profile.genre}` : ""}
              {profile?.location ? ` · ${profile.location}` : ""}
              {profile?.stage ? ` · ${profile.stage}` : ""}
              {profile?.interests && profile.interests.length > 0
                ? ` · Focus: ${profile.interests.slice(0, 3).join(", ")}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateProfile}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer min-h-[44px]"
            >
              Tune Matching DNA
            </button>
          </div>
        </div>

        {/* Category Filter Tabs & Saved / Dismissed Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Feed categories">
            {CATEGORY_TABS.map((tab) => {
              const active = selectedCategory === tab.id;
              const count = feed?.categoryCounts?.[tab.id] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectCategory(tab.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer min-h-[40px] tabular-nums ${
                    active
                      ? "bg-theme-accent text-white"
                      : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer min-h-[40px] tabular-nums ${
                savedOnly
                  ? "border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Saved ({feed?.savedCount || 0})</span>
            </button>

            {(feed?.dismissedCount || 0) > 0 && (
              <button
                type="button"
                onClick={() => onToggleIncludeDismissed(!includeDismissed)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer min-h-[40px] tabular-nums ${
                  includeDismissed
                    ? "border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                    : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {includeDismissed ? "Hide Dismissed" : `Dismissed (${feed?.dismissedCount || 0})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Feed Grid */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-8 text-center space-y-3">
          <p className="text-sm font-bold text-[var(--bento-text)]">
            {savedOnly
              ? "No saved items in this feed view yet"
              : "No matching feed items for this category yet"}
          </p>
          <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
            {savedOnly
              ? "Bookmark opportunities, playlists, or collaborator profiles you want to return to."
              : "Update your genre, city, and career interests in Artist DNA or switch back to All For You."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {savedOnly && (
              <button
                type="button"
                onClick={() => setSavedOnly(false)}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer min-h-[44px]"
              >
                Show All Matches
              </button>
            )}
            {selectedCategory !== "all" && (
              <button
                type="button"
                onClick={() => onSelectCategory("all")}
                className="rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold cursor-pointer min-h-[44px]"
              >
                View All Feed Categories
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-2 gap-2.5 sm:gap-4">
          {items.map((item) => (
            <article
              key={item.id}
              className={`rounded-2xl border p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 transition-colors ${
                item.isDismissed
                  ? "border-[var(--bento-border)] bg-[var(--bento-elevated)] opacity-80"
                  : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-border)]"
              }`}
            >
              <div className="space-y-2 sm:space-y-2.5">
                <div className="flex items-start justify-between gap-1.5 sm:gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                      {item.categoryLabel}
                      {item.pinned ? " · Pinned" : ""}
                      {item.metaLabel ? ` · ${item.metaLabel}` : ""}
                    </p>
                    <h3 className="text-xs sm:text-sm md:text-base font-bold text-[var(--bento-text)] leading-snug line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs font-medium text-[var(--bento-muted)] line-clamp-1">
                      {item.subtitle}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleSaveItem(item.id, !item.isSaved)}
                      aria-label={item.isSaved ? "Remove bookmark" : "Save item"}
                      title={item.isSaved ? "Saved" : "Save for later"}
                      className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border transition-colors cursor-pointer min-w-[32px] min-h-[32px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center ${
                        item.isSaved
                          ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                          : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>

                    {item.isDismissed ? (
                      <button
                        type="button"
                        onClick={() => onDismissItem(item.id, "restore")}
                        aria-label="Restore item"
                        title="Restore to feed"
                        className="p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-emerald-500 hover:border-emerald-500/50 cursor-pointer min-w-[32px] min-h-[32px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onDismissItem(item.id, "dismissed")}
                        aria-label="Dismiss item"
                        title="Dismiss"
                        className="p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer min-w-[32px] min-h-[32px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2 sm:line-clamp-3">
                  {item.summary}
                </p>

                <div className="pt-1 text-[10px] sm:text-[11px] text-[var(--bento-subtle)] space-y-1">
                  <p className="line-clamp-2">
                    <strong className="text-[var(--bento-text)] font-semibold">Why you see this:</strong>{" "}
                    {item.whyRecommended}
                  </p>
                  {item.matchSignals.length > 0 && (
                    <p className="font-mono text-[9px] sm:text-[10px] text-[var(--bento-subtle)] truncate">
                      {item.matchSignals.join(" · ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-2.5 sm:pt-3 border-t border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[10px] sm:text-[11px] text-[var(--bento-subtle)] tabular-nums truncate">
                  {item.deadline ? `Closes ${item.deadline.slice(0, 10)}` : "Active match"}
                </span>

                {item.externalUrl && !item.targetSection ? (
                  <a
                    href={item.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 rounded-lg sm:rounded-xl bg-theme-accent px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold min-h-[34px] sm:min-h-[44px] w-full sm:w-auto"
                  >
                    <span className="truncate">{item.ctaLabel}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenItem(item)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg sm:rounded-xl bg-theme-accent px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold cursor-pointer min-h-[34px] sm:min-h-[44px] w-full sm:w-auto"
                  >
                    <span className="truncate">{item.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
