import React, { useEffect, useState } from "react";
import { ActiveTab, PortfolioCaseStudy } from "../../types";
import { api } from "../../services/api";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Music2,
  Send,
  ShieldCheck,
} from "lucide-react";
import coverArtSpecimen from "../../assets/images/cover_art_direction_1796392256034.jpg";
import releaseCampaignSpecimen from "../../assets/images/release_campaign_system_1796392257820.jpg";
import brandIdentitySpecimen from "../../assets/images/brand_identity_system_1796392258397.jpg";
import executiveDossierSpecimen from "../../assets/images/executive_dossier_system_1796392258545.jpg";
import { PortfolioPageSkeleton } from "../skeletons/ModuleSkeletons";

interface PortfolioPageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: (identity?: "artist" | "brand") => void;
}

function getFallbackCaseImage(track: "artist" | "brand", index: number): string {
  if (track === "artist") {
    return index % 2 === 0 ? coverArtSpecimen : releaseCampaignSpecimen;
  }
  return index % 2 === 0 ? brandIdentitySpecimen : executiveDossierSpecimen;
}

export const PortfolioPage: React.FC<PortfolioPageProps> = ({
  onNavigateTab,
  openBriefModal,
}) => {
  const [liveItems, setLiveItems] = useState<PortfolioCaseStudy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trackFilter, setTrackFilter] = useState<"all" | "artist" | "brand">("all");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const match = window.location.pathname.match(/^\/portfolio\/([^/]+)\/?$/i);
    return match ? decodeURIComponent(match[1]) : null;
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.publicContent
      .getPortfolio()
      .then((res) => {
        if (!active) return;
        setLiveItems(Array.isArray(res.items) ? res.items : []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to load published portfolio items.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const onPopState = () => {
      const match = window.location.pathname.match(/^\/portfolio\/([^/]+)\/?$/i);
      setSelectedSlug(match ? decodeURIComponent(match[1]) : null);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      active = false;
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  const hasPublishedClientWork = liveItems.length > 0;

  const filteredItems = liveItems.filter(
    (item) => trackFilter === "all" || item.track === trackFilter
  );

  const selectedItem = selectedSlug
    ? liveItems.find((item) => item.slug === selectedSlug) || null
    : null;

  const openDetail = (slug: string) => {
    setSelectedSlug(slug);
    if (typeof window !== "undefined") {
      window.history.pushState(
        { tab: "portfolio", slug },
        "",
        `/portfolio/${encodeURIComponent(slug)}`
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const closeDetail = () => {
    setSelectedSlug(null);
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "portfolio" }, "", "/portfolio");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (selectedItem) {
    const heroImage =
      selectedItem.imageUrl || getFallbackCaseImage(selectedItem.track, 0);

    return (
      <div className="space-y-8 py-4 sm:py-8 text-left animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeDetail}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All studio work</span>
          </button>

          <button
            type="button"
            onClick={() => openBriefModal(selectedItem.track)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer transition-opacity"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Start brief</span>
          </button>
        </div>

        <article className="overflow-hidden rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)]">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-6 bg-[#F4F0E8] dark:bg-[#141418] p-4 sm:p-8 flex items-center justify-center border-b lg:border-b-0 lg:border-r border-[var(--bento-border)]">
              <div className="w-full max-w-xl aspect-[4/3] overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-sm">
                <img
                  src={heroImage}
                  alt={selectedItem.title}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent-pill-text)]">
                  {selectedItem.track === "artist" ? "Artist Track" : "Business Track"} ·{" "}
                  {selectedItem.category}
                  {selectedItem.visibility === "anonymized" ? " · Anonymized Client" : ""}
                </div>

                <h1 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[var(--bento-text)] leading-tight">
                  {selectedItem.title}
                </h1>

                <p className="text-xs font-mono text-[var(--bento-subtle)]">
                  Client / Context: {selectedItem.clientLabel}
                </p>

                <p className="text-sm text-[var(--bento-muted)] leading-relaxed">
                  {selectedItem.summary}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--bento-border)]">
                  <div>
                    <h2 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                      Context &amp; Challenge
                    </h2>
                    <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                      {selectedItem.challenge}
                    </p>
                  </div>
                  <div>
                    <h2 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-1">
                      Studio Approach
                    </h2>
                    <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                      {selectedItem.approach}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-[var(--bento-border)]">
                <div>
                  <h2 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-subtle)] mb-2">
                    Deliverables Included
                  </h2>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[var(--bento-text)]">
                    {(selectedItem.deliverables || []).map((del) => (
                      <li key={del} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{del}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {selectedItem.outcomeSummary && (
                  <div className="rounded-2xl bg-[var(--bento-elevated)]/60 border border-[var(--bento-border)] p-3.5 text-xs text-[var(--bento-muted)]">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-text)] font-bold block mb-0.5">
                      Benchmark / Outcome
                    </span>
                    {selectedItem.outcomeSummary}
                  </div>
                )}
              </div>
            </div>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-8 sm:space-y-10 py-4 sm:py-8 text-left animate-fade-in">
      {/* Editorial Hero */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-10 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              KeedoHub Studio Portfolio
            </p>
            <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.1]">
              Approved Studio Work.
            </h1>
            <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed">
              Client work publishes here only after explicit client approval and confidentiality clearance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openBriefModal("artist")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer transition-opacity"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Start brief</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("resources")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] cursor-pointer transition-colors"
            >
              <span>Resources</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Disclosure & Track Controls */}
        {hasPublishedClientWork && (
          <div className="pt-4 border-t border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[var(--bento-muted)]">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                {liveItems.length} client-approved project{liveItems.length === 1 ? "" : "s"} published.
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { id: "all", label: "All", icon: null },
                { id: "artist", label: "Artists", icon: Music2 },
                { id: "brand", label: "Businesses", icon: Building2 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = trackFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrackFilter(tab.id as "all" | "artist" | "brand")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-theme-accent text-white shadow-xs"
                        : "bg-[var(--bento-bg)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                    }`}
                  >
                    {Icon && <Icon className="w-3.5 h-3.5" />}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-[var(--bento-text)]">
          {error}
        </div>
      )}

      {/* Published Portfolio Grid or Honest Empty State */}
      {loading ? (
        <PortfolioPageSkeleton />
      ) : hasPublishedClientWork && filteredItems.length > 0 ? (
        <section className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
          {filteredItems.map((item, idx) => {
            const thumb = item.imageUrl || getFallbackCaseImage(item.track, idx);
            return (
              <article
                key={item.id}
                onClick={() => openDetail(item.slug)}
                className="group cursor-pointer rounded-2xl sm:rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden transition-colors hover:border-[var(--accent-border)] flex flex-col justify-between"
              >
                <div className="bg-[var(--bento-elevated)] p-2.5 sm:p-4 border-b border-[var(--bento-border)]">
                  <div className="aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden rounded-xl sm:rounded-2xl border border-[var(--bento-border)] bg-zinc-900">
                    <img
                      src={thumb}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                </div>

                <div className="p-3 sm:p-5 space-y-2 sm:space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1 sm:space-y-2">
                    <div className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                      {item.track === "artist" ? "Artist" : "Business"} · {item.category}
                      {item.visibility === "anonymized" ? " · Anonymized" : ""}
                    </div>
                    <h2 className="font-['Space_Grotesk'] text-xs sm:text-lg font-bold text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors line-clamp-2">
                      {item.title}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2 sm:line-clamp-3">
                      {item.summary}
                    </p>
                  </div>

                  <div className="pt-2 sm:pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 text-[10px] sm:text-xs">
                    <span className="font-mono text-[var(--bento-subtle)] truncate">
                      {item.clientLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)] shrink-0">
                      <span className="hidden sm:inline">Inspect</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="rounded-3xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-8 sm:p-12 text-center space-y-3">
          <ShieldCheck className="w-8 h-8 text-[var(--bento-subtle)] mx-auto" />
          <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
            {hasPublishedClientWork ? "No matching projects in this track" : "No public portfolio published yet"}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-md mx-auto leading-relaxed">
            {hasPublishedClientWork
              ? "Switch the track filter above to view all approved client work."
              : "KeedoHub keeps client production private by default. Approved public projects appear here once cleared by both the client and studio."}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            {hasPublishedClientWork ? (
              <button
                type="button"
                onClick={() => setTrackFilter("all")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Show all published work
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openBriefModal("artist")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Start a brief</span>
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

export default PortfolioPage;
