import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Sliders,
  Sparkles,
} from "lucide-react";
import type { CmsBlogPost, CultureFranchiseMeta, NativePromotionCampaign } from "../../types";
import { resolveCultureCoverImage } from "./cultureAssets";
import { NativePromotionSlot } from "./NativePromotionSlot";

interface CultureArticleViewProps {
  article: CmsBlogPost;
  relatedArticles: CmsBlogPost[];
  franchises: CultureFranchiseMeta[];
  nativePromotion: NativePromotionCampaign | null;
  isSaved: boolean;
  onToggleSave: (slug: string) => void;
  onBack: () => void;
  onSelectArticle: (article: CmsBlogPost) => void;
  onOpenToolTab: (toolId?: string) => void;
  onOpenAuth?: (mode: "login" | "signup", defaultIdentity?: "artist" | "brand") => void;
  onNavigateTab?: (tab: string, section?: string) => void;
  activeWorkspaceId?: string;
}

export const CultureArticleView: React.FC<CultureArticleViewProps> = ({
  article,
  relatedArticles,
  franchises,
  nativePromotion,
  isSaved,
  onToggleSave,
  onBack,
  onSelectArticle,
  onOpenToolTab,
  onOpenAuth,
  onNavigateTab,
  activeWorkspaceId,
}) => {
  const [scrollProgress, setScrollProgress] = useState(0);
  const cover = resolveCultureCoverImage(article);
  const franchiseMeta = franchises.find((f) => f.id === article.franchise);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    const handleScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight <= 0) {
        setScrollProgress(100);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))));
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [article.slug]);

  const handleWorkspaceAction = () => {
    if (article.linkedWorkspaceAction && onNavigateTab && activeWorkspaceId) {
      onNavigateTab("command-center", article.linkedWorkspaceAction.section);
      return;
    }
    if (onOpenAuth) {
      onOpenAuth("signup", article.pillar === "brand" ? "brand" : "artist");
    } else if (onNavigateTab) {
      onNavigateTab("overview");
    }
  };

  return (
    <article className="w-full pb-20 text-left animate-fadeIn">
      {/* Sticky Minimal Reading Progress Rule */}
      <div className="sticky top-0 z-30 h-[3px] w-full bg-[var(--bento-border)] mb-6">
        <div
          className="h-full bg-theme-accent transition-all duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Top Breadcrumb & Actions */}
      <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-[var(--bento-border)]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to KH / CULTURE</span>
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onToggleSave(article.slug)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              isSaved
                ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                : "border-[var(--bento-border)] bg-[var(--bento-card)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{isSaved ? "Saved to Reading List" : "Save Essay"}</span>
          </button>
        </div>
      </div>

      {/* Magazine Lead Header */}
      <header className="max-w-5xl mx-auto pt-8 pb-8 space-y-6">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent-pill-text)]">
          <span className="font-bold">
            {franchiseMeta?.name || article.pillarLabel}
          </span>
          <span className="text-[var(--bento-subtle)]">·</span>
          <span className="text-[var(--bento-muted)]">
            {(article.contentType || "editorial").replace(/_/g, " ")}
          </span>
          <span className="text-[var(--bento-subtle)]">·</span>
          <span className="text-[var(--bento-muted)]">{article.readTime}</span>
          <span className="text-[var(--bento-subtle)]">·</span>
          <span className="text-[var(--bento-muted)]">{article.publishedAt}</span>
        </div>

        <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.1]">
          {article.title}
        </h1>

        <p className="text-base sm:text-xl text-[var(--bento-muted)] leading-relaxed max-w-3xl">
          {article.subtitle}
        </p>

        {/* Author + Editorial Verification Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[var(--bento-border)]">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="w-10 h-10 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] flex items-center justify-center text-xs font-mono font-bold shrink-0"
            >
              {article.author.initials}
            </span>
            <div>
              <div className="text-xs font-bold text-[var(--bento-text)]">{article.author.name}</div>
              <div className="text-[11px] text-[var(--bento-muted)]">{article.author.role}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-wider text-[var(--bento-muted)]">
            {article.lastVerifiedAt && (
              <span className="inline-flex items-center gap-1 text-emerald-500">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified {new Date(article.lastVerifiedAt).toLocaleDateString()}
              </span>
            )}
            {article.sourceOrigin === "ai_assisted_human_reviewed" && (
              <span>Editorial AI Assist · Human Edited</span>
            )}
          </div>
        </div>

        {/* Cover Photography */}
        <div className="rounded-2xl overflow-hidden border border-[var(--bento-border)] bg-zinc-950">
          <img
            src={cover.src}
            alt={cover.alt}
            className="w-full aspect-[16/8] object-cover"
          />
        </div>
      </header>

      {/* Main Long-Form Editorial Column + Operational Rail */}
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        <div className="lg:col-span-8 space-y-6">
          <p className="text-base sm:text-lg font-medium text-[var(--bento-text)] leading-relaxed border-b border-[var(--bento-border)] pb-5">
            {article.excerpt}
          </p>

          <div className="space-y-5 text-sm sm:text-base text-[var(--bento-text)] leading-[1.8]">
            {article.content.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>

          {/* Primary Sources & Attribution */}
          {Array.isArray(article.sources) && article.sources.length > 0 && (
            <div className="pt-6 border-t border-[var(--bento-border)] space-y-3">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                Cited Sources &amp; Verification References
              </h3>
              <ul className="space-y-2">
                {article.sources.map((src, i) => (
                  <li key={i} className="text-xs flex items-center justify-between gap-3 py-2 border-b border-[var(--bento-border)]">
                    <span className="text-[var(--bento-text)] font-medium">{src.label}</span>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent-pill-text)] hover:underline shrink-0"
                    >
                      <span>Source</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Contextual Workspace / Utility Action */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent-pill-text)]">
                Apply This Framework
              </span>
              <h4 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                {article.ctaText}
              </h4>
            </div>
            <button
              type="button"
              onClick={handleWorkspaceAction}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs shrink-0 cursor-pointer hover:opacity-95"
            >
              <span>{article.linkedWorkspaceAction?.label || article.ctaText}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Side Operational Rail */}
        <aside className="lg:col-span-4 space-y-5">
          {article.takeaways && article.takeaways.length > 0 && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Operational Takeaways</span>
              </div>
              <ul className="space-y-2.5 text-xs text-[var(--bento-muted)] leading-relaxed">
                {article.takeaways.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {article.linkedToolId && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                <Sliders className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <span>Interactive Companion Tool</span>
              </div>
              <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                Put this essay into motion using the free interactive{" "}
                <strong className="text-[var(--bento-text)]">
                  {article.linkedToolId.replace(/_/g, " ")}
                </strong>{" "}
                in the Tools Lab.
              </p>
              <button
                type="button"
                onClick={() => onOpenToolTab(article.linkedToolId)}
                className="w-full py-2 px-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Open Interactive Tool</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Clearly Separated Native Promotion Below Editorial Content */}
      <div className="max-w-5xl mx-auto pt-10">
        <NativePromotionSlot
          placement="editorial_native"
          audience={article.pillar === "brand" ? "brand" : article.pillar === "artist" ? "artist" : "all"}
          preloadedCampaign={nativePromotion}
          surfacePath={`/journal/${article.slug}`}
          workspaceId={activeWorkspaceId}
          onNavigateTab={onNavigateTab}
          onOpenAuth={onOpenAuth}
        />
      </div>

      {/* Related Stories Tier */}
      {relatedArticles.length > 0 && (
        <section className="max-w-5xl mx-auto pt-10 mt-10 border-t border-[var(--bento-border)] space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
              Continue Reading in KH / CULTURE
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedArticles.map((rel) => {
              const relCover = resolveCultureCoverImage(rel);
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectArticle(rel)}
                  className="text-left rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden hover:border-[var(--accent-border)] transition-colors cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <img
                      src={relCover.src}
                      alt={relCover.alt}
                      className="w-full aspect-[16/9] object-cover"
                    />
                    <div className="p-4 space-y-1.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)]">
                        {rel.pillarLabel} · {rel.readTime}
                      </div>
                      <h4 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)] line-clamp-2">
                        {rel.title}
                      </h4>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </article>
  );
};
