import React from "react";
import { ArrowRight, Bookmark, Eye } from "lucide-react";
import type { CmsBlogPost, CultureFranchiseMeta } from "../../types";
import { EditorialThumbnail } from "./EditorialThumbnail";

export interface EditorialArticleCardProps {
  article: CmsBlogPost;
  franchises?: CultureFranchiseMeta[];
  variant?: "standard" | "wide" | "compact";
  isSaved?: boolean;
  onToggleSave?: (slug: string) => void;
  onSelect: (article: CmsBlogPost) => void;
}

export const EditorialArticleCard: React.FC<EditorialArticleCardProps> = ({
  article,
  franchises = [],
  variant = "standard",
  isSaved = false,
  onToggleSave,
  onSelect,
}) => {
  const franchiseMeta = franchises.find((f) => f.id === article.franchise);
  const categoryLabel = franchiseMeta?.name || article.pillarLabel;
  const views = typeof article.viewCount === "number" && article.viewCount > 0 ? article.viewCount : 0;

  if (variant === "wide") {
    return (
      <article className="group rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden hover:border-[var(--accent-border)] transition-colors grid grid-cols-1 md:grid-cols-12">
        <button
          type="button"
          onClick={() => onSelect(article)}
          aria-label={`Read ${article.title}`}
          className="md:col-span-5 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 overflow-hidden"
        >
          <EditorialThumbnail
            article={article}
            aspectClassName="aspect-[16/10] md:h-full md:aspect-auto min-h-[200px]"
            imgClassName="transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
          />
        </button>

        <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em]">
              <span className="font-bold text-[var(--accent-pill-text)]">{categoryLabel}</span>
              <span className="text-[var(--bento-subtle)]">·</span>
              <span className="text-[var(--bento-muted)]">{article.readTime}</span>
              {views > 0 && (
                <>
                  <span className="text-[var(--bento-subtle)]">·</span>
                  <span className="inline-flex items-center gap-1 text-[var(--bento-muted)] tabular-nums">
                    <Eye className="w-3 h-3" />
                    {views.toLocaleString()}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSelect(article)}
              className="text-left block cursor-pointer focus:outline-none focus-visible:underline"
            >
              <h3 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)] leading-snug group-hover:text-[var(--accent-pill-text)] transition-colors">
                {article.title}
              </h3>
            </button>

            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed line-clamp-2">
              {article.excerpt || article.subtitle}
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-3">
            <span className="text-[11px] text-[var(--bento-muted)] truncate">
              {article.author?.name || "KeedoHub Editorial"} · {article.publishedAt}
            </span>
            <div className="flex items-center gap-2.5 shrink-0">
              {onToggleSave && (
                <button
                  type="button"
                  onClick={() => onToggleSave(article.slug)}
                  aria-label={isSaved ? "Remove bookmark" : "Bookmark article"}
                  className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                    isSaved
                      ? "text-[var(--accent-pill-text)] bg-[var(--accent-light)]"
                      : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelect(article)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer hover:underline"
              >
                <span>Read</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between hover:border-[var(--accent-border)] transition-colors">
      <div>
        <button
          type="button"
          onClick={() => onSelect(article)}
          aria-label={`Read ${article.title}`}
          className="block w-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 overflow-hidden"
        >
          <EditorialThumbnail
            article={article}
            aspectClassName={variant === "compact" ? "aspect-[16/9]" : "aspect-[16/10]"}
            imgClassName="transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
          />
        </button>

        <div className={variant === "compact" ? "p-4 space-y-1.5" : "p-5 space-y-2.5"}>
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
            <span className="font-bold text-[var(--accent-pill-text)] truncate">{categoryLabel}</span>
            <div className="flex items-center gap-2 text-[var(--bento-subtle)] shrink-0 tabular-nums">
              <span>{article.readTime}</span>
              {views > 0 && (
                <span className="inline-flex items-center gap-1 text-[var(--bento-muted)]">
                  <Eye className="w-3 h-3" />
                  {views.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelect(article)}
            className="text-left block w-full cursor-pointer focus:outline-none focus-visible:underline"
          >
            <h3
              className={`font-['Space_Grotesk'] font-bold text-[var(--bento-text)] leading-snug group-hover:text-[var(--accent-pill-text)] transition-colors ${
                variant === "compact" ? "text-sm line-clamp-2" : "text-base line-clamp-2"
              }`}
            >
              {article.title}
            </h3>
          </button>

          {variant !== "compact" && (
            <p className="text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2">
              {article.subtitle || article.excerpt}
            </p>
          )}
        </div>
      </div>

      {variant !== "compact" && (
        <div className="px-5 py-3.5 border-t border-[var(--bento-border)] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--bento-muted)] truncate">
            {article.author?.name || "KeedoHub Editorial"} · {article.publishedAt}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(article.slug)}
                aria-label={isSaved ? "Remove bookmark" : "Bookmark article"}
                className={`p-1 rounded cursor-pointer ${
                  isSaved
                    ? "text-[var(--accent-pill-text)]"
                    : "text-[var(--bento-subtle)] hover:text-[var(--bento-text)]"
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelect(article)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer hover:underline"
            >
              <span>Read</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </article>
  );
};
