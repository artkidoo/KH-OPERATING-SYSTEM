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

interface PortfolioPageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: (identity?: "artist" | "brand") => void;
}

interface IllustrativeSpecimen {
  id: string;
  slug: string;
  track: "artist" | "brand";
  category: string;
  title: string;
  clientLabel: string;
  summary: string;
  challenge: string;
  approach: string;
  deliverables: string[];
  outcomeSummary: string;
  imageUrl: string;
  visibility?: "public" | "anonymized" | "confidential";
  isIllustrativeSpecimen: true;
}

const ILLUSTRATIVE_SPECIMENS: IllustrativeSpecimen[] = [
  {
    id: "spec-cover-art",
    slug: "specimen-master-cover-artwork",
    track: "artist",
    category: "Release Artwork Direction · 3000×3000 DSP",
    title: "Master Cover Artwork Direction",
    clientLabel: "Studio Format Specimen",
    summary:
      "DSP-ready single and EP sleeve architecture engineered for legibility at streaming thumbnail scale and high-res press usage.",
    challenge:
      "Independent releases often lose visual authority when crowded typography or compressed exports blur at 64px playlist size.",
    approach:
      "Anchored focal composition, strict typographic hierarchy, and calibrated 3000×3000 sRGB master exports alongside clean stems.",
    deliverables: [
      "3000×3000 sRGB Master Cover",
      "Clean Textless Variant",
      "Tracklist Back Sleeve",
      "Typography & Color Tokens",
    ],
    outcomeSummary: "Standardized format benchmark for Apple Music, Spotify, Audiomack, and press kits.",
    imageUrl: coverArtSpecimen,
    isIllustrativeSpecimen: true,
  },
  {
    id: "spec-release-campaign",
    slug: "specimen-release-campaign-suite",
    track: "artist",
    category: "Artist Rollout · Multi-Format Visuals",
    title: "Release Campaign Asset Suite",
    clientLabel: "Studio Format Specimen",
    summary:
      "Coordinated teaser frames, countdown cards, vertical story assets, and press announcement graphics tied to one release identity.",
    challenge:
      "Disjointed social announcements reduce listener recall between pre-save week and post-release momentum.",
    approach:
      "Shared modular grid spanning 1:1 feed tiles, 4:5 editorial carousels, and 9:16 story sequences mapped to rollout milestones.",
    deliverables: [
      "Pre-Save Announcement Tiles",
      "Countdown Story Sequences",
      "Spotify Canvas / Loop Direction",
      "Press Quote Graphic Frame",
    ],
    outcomeSummary: "Coherent multi-channel release presence ready across Instagram, X, and DSP pitches.",
    imageUrl: releaseCampaignSpecimen,
    isIllustrativeSpecimen: true,
  },
  {
    id: "spec-brand-identity",
    slug: "specimen-brand-identity-system",
    track: "brand",
    category: "Business Identity · Vector System",
    title: "Brand Identity & Style System",
    clientLabel: "Studio Format Specimen",
    summary:
      "Scalable vector wordmarks, calibrated color tokens, typography rules, and everyday operational templates for growing ventures.",
    challenge:
      "Fast-moving businesses frequently send proposals, decks, and social posts that look like different companies.",
    approach:
      "Unified primary mark lockups, clear contrast rules for light paper and dark screens, and locked starter collateral.",
    deliverables: [
      "Primary & Monogram Vector SVGs",
      "Color & Type System",
      "Stationery & Profile Starter",
      "Social Framing Grid",
    ],
    outcomeSummary: "Repeatable identity standard usable across sales documents, print, and social channels.",
    imageUrl: brandIdentitySpecimen,
    isIllustrativeSpecimen: true,
  },
  {
    id: "spec-executive-dossier",
    slug: "specimen-executive-dossier-kit",
    track: "brand",
    category: "Business Documents · Executive Deck",
    title: "Executive Dossier & Pitch Kit",
    clientLabel: "Studio Format Specimen",
    summary:
      "Editorial company profiles, commercial proposals, and partner presentation layouts structured for decision-makers.",
    challenge:
      "Dense credentials and pricing scopes often fail to land when formatted inside ad-hoc slide templates.",
    approach:
      "Clean architectural margins, structured proof tables, and disciplined narrative pacing tailored to institutional partners.",
    deliverables: [
      "Company Profile Layout",
      "Commercial Proposal Template",
      "Executive Pitch Deck",
      "Print-Ready PDF Package",
    ],
    outcomeSummary: "Client-ready executive documentation built for Lagos and international commercial pitches.",
    imageUrl: executiveDossierSpecimen,
    isIllustrativeSpecimen: true,
  },
];

type DisplayCaseItem =
  | (PortfolioCaseStudy & { isIllustrativeSpecimen?: false })
  | IllustrativeSpecimen;

function getFallbackSpecimenImage(track: "artist" | "brand", index: number): string {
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
  const displayItems: DisplayCaseItem[] = hasPublishedClientWork
    ? liveItems.map((item) => ({ ...item, isIllustrativeSpecimen: false }))
    : ILLUSTRATIVE_SPECIMENS;

  const filteredItems = displayItems.filter(
    (item) => trackFilter === "all" || item.track === trackFilter
  );

  const selectedItem = selectedSlug
    ? displayItems.find((item) => item.slug === selectedSlug) || null
    : null;

  const openDetail = (slug: string) => {
    setSelectedSlug(slug);
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "portfolio", slug }, "", `/portfolio/${encodeURIComponent(slug)}`);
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
      selectedItem.imageUrl || getFallbackSpecimenImage(selectedItem.track, 0);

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
            <span>Request similar scope</span>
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
                  {!selectedItem.isIllustrativeSpecimen &&
                  selectedItem.visibility === "anonymized"
                    ? " · Anonymized Client"
                    : selectedItem.isIllustrativeSpecimen
                      ? " · Illustrative Specimen"
                      : ""}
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
    <div className="space-y-8 sm:space-y-12 py-4 sm:py-8 text-left animate-fade-in">
      {/* Editorial Hero */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[#F7F4EE] dark:bg-[var(--bento-card)] p-6 sm:p-10 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              KeedoHub Studio Portfolio · Lagos &amp; Global
            </p>
            <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-900 dark:text-[var(--bento-text)] leading-[1.1]">
              Selected Studio Work &amp; Output Specimens.
            </h1>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-[var(--bento-muted)] leading-relaxed">
              Release artwork direction, campaign visual kits, brand identity systems, and executive business documents. Client projects publish here only after explicit client approval and confidentiality clearance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openBriefModal("artist")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer transition-opacity"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Commission a project</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("resources")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-[var(--bento-border)] bg-white dark:bg-[var(--bento-elevated)] px-4 py-2.5 text-xs font-semibold text-zinc-900 dark:text-[var(--bento-text)] hover:bg-zinc-50 dark:hover:bg-[var(--bento-card-hover)] cursor-pointer transition-colors"
            >
              <span>Explore pathways</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Disclosure & Track Controls */}
        <div className="pt-4 border-t border-black/10 dark:border-[var(--bento-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-[var(--bento-muted)]">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {hasPublishedClientWork
                ? `${liveItems.length} client-approved project${liveItems.length === 1 ? "" : "s"} published.`
                : "Showing illustrative studio format specimens — client work appears only when approved and cleared for public display."}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: "all", label: "All Work", icon: null },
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
                      : "bg-white dark:bg-[var(--bento-elevated)] border border-black/10 dark:border-[var(--bento-border)] text-zinc-700 dark:text-[var(--bento-muted)] hover:text-zinc-900 dark:hover:text-[var(--bento-text)]"
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-[var(--bento-text)]">
          {error}
        </div>
      )}

      {/* Portfolio Light-Editorial Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden animate-pulse"
            >
              <div className="aspect-[16/10] bg-[var(--bento-elevated)]" />
              <div className="p-5 space-y-2.5">
                <div className="h-3 w-40 rounded bg-[var(--bento-elevated)]" />
                <div className="h-5 w-3/4 rounded bg-[var(--bento-elevated)]" />
                <div className="h-3 w-full rounded bg-[var(--bento-elevated)]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredItems.map((item, idx) => {
            const thumb = item.imageUrl || getFallbackSpecimenImage(item.track, idx);
            return (
              <article
                key={item.id}
                onClick={() => openDetail(item.slug)}
                className="group cursor-pointer rounded-3xl border border-[var(--bento-border)] bg-white dark:bg-[var(--bento-card)] overflow-hidden transition-colors hover:border-[var(--accent-border)] flex flex-col justify-between"
              >
                <div className="bg-[#F4F0E8] dark:bg-[#141418] p-4 sm:p-5 border-b border-[var(--bento-border)]">
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-zinc-900">
                    <img
                      src={thumb}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                </div>

                <div className="p-5 sm:p-6 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                      {item.track === "artist" ? "Artist Track" : "Business Track"} · {item.category}
                      {!item.isIllustrativeSpecimen && item.visibility === "anonymized"
                        ? " · Anonymized"
                        : item.isIllustrativeSpecimen
                          ? " · Format Specimen"
                          : ""}
                    </div>
                    <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-zinc-900 dark:text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors">
                      {item.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-600 dark:text-[var(--bento-muted)] leading-relaxed line-clamp-3">
                      {item.summary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-3 text-xs">
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-[var(--bento-subtle)] truncate">
                      {item.clientLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)] shrink-0">
                      Inspect brief &amp; scope <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};

export default PortfolioPage;
