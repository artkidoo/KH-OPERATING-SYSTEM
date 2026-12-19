import React, { useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useMembership } from "../../hooks/useMembership";
import { api } from "../../services/api";
import {
  Sparkles,
  Disc3,
  Palette,
  Film,
  Music,
  Fingerprint,
  FileText,
  CalendarClock,
  Award,
  Layers,
  Send,
  ArrowRight,
  CheckCircle2,
  Eye,
  Filter,
} from "lucide-react";

type DeliveryModel = "Included" | "Self-Serve" | "Managed Production" | "Paid Service";

interface ArtistCatalogOffering {
  id: string;
  needCategory: string;
  title: string;
  tagline: string;
  description: string;
  deliveryModels: DeliveryModel[];
  primaryMode: DeliveryModel;
  deliverablesPreview: string[];
  formats: string[];
  stageTag: string;
  requestType?: string;
  directSection?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ARTIST_CREATIVE_CATALOG: ArtistCatalogOffering[] = [
  {
    id: "release-campaign-pack",
    needCategory: "Release campaigns & promo packs",
    title: "Full Release Campaign & Promo Pack",
    tagline: "Coordinated launch visuals, teaser cuts, and DSP rollout assets",
    description:
      "End-to-end visual rollout synced to your active release schedule—cover adaptations, countdown graphics, tracklist cards, and launch day promo assets.",
    deliveryModels: ["Managed Production", "Included"],
    primaryMode: "Managed Production",
    deliverablesPreview: [
      "Square & 9:16 announcement cards",
      "Release day link-in-bio launch pack",
      "Tracklist & feature spotlight graphics",
    ],
    formats: ["PNG / JPG Masters", "9:16 Vertical", "1:1 & 4:5 Feed"],
    stageTag: "Pre-Release → Launch",
    requestType: "full_release_package",
    icon: Layers,
  },
  {
    id: "cover-artwork-visual-id",
    needCategory: "Cover artwork & visual identity",
    title: "Cover Artwork & Release Visual Direction",
    tagline: "3000×3000 DSP-ready cover system unlocked at Milestone 1",
    description:
      "Develop cover concepts directly in Artwork Studio using your Artist DNA or commission bespoke studio artwork production for your single, EP, or album.",
    deliveryModels: ["Self-Serve", "Managed Production"],
    primaryMode: "Self-Serve",
    deliverablesPreview: [
      "3000×3000px distributor-compliant master cover",
      "Title lockup & crop-safe typography pass",
      "Consistent color & texture language for downstream rollout",
    ],
    formats: ["3000×3000 PNG/JPG", "RGB DSP Master"],
    stageTag: "Foundation · Milestone 1",
    requestType: "single_artwork",
    directSection: "artwork",
    icon: Palette,
  },
  {
    id: "social-content-engine",
    needCategory: "Social content",
    title: "Release Social Content & Rollout Plan",
    tagline: "Structured hooks, story angles, and audio-paired short-form concepts",
    description:
      "Organize hooks, captions, sound cues, and call-to-actions per release and song in the Artist Content Engine, or brief the studio for custom social graphics.",
    deliveryModels: ["Self-Serve", "Included"],
    primaryMode: "Self-Serve",
    deliverablesPreview: [
      "Pre-save & teaser story scripts",
      "Audio snippet timing & CTA prompts",
      "Pillar-balanced weekly release calendar",
    ],
    formats: ["Structured Copy & Briefs", "9:16 / 4:5 Prompts"],
    stageTag: "Pre-Release → Post-Release",
    requestType: "social_content",
    directSection: "content",
    icon: Sparkles,
  },
  {
    id: "motion-visualizers",
    needCategory: "Motion & visualizers",
    title: "Canvas Loops & Track Visualizers",
    tagline: "Vertical motion loops and YouTube/Reels looping artwork cuts",
    description:
      "Commission bespoke Spotify Canvas 9:16 motion loops, animated cover teasers, and visualizer reels grounded in your approved release artwork.",
    deliveryModels: ["Managed Production", "Paid Service"],
    primaryMode: "Managed Production",
    deliverablesPreview: [
      "8-second seamless 9:16 Spotify Canvas loop",
      "Short-form Reel / TikTok animated backdrop",
      "Clean audio-ready launch teaser clip",
    ],
    formats: ["9:16 MP4 Loop", "16:9 Visualizer"],
    stageTag: "Launch · Milestone 2+",
    requestType: "motion_visualizer",
    icon: Film,
  },
  {
    id: "lyric-track-promotion",
    needCategory: "Lyric & track promotion",
    title: "Lyric Cards & Highlight Track Promos",
    tagline: "Quote spotlights, bridge focus graphics, and lyric visualizers",
    description:
      "Turn key song lyrics and track stories into shareable visual cards and post-release momentum promos connected directly to individual songs on your release.",
    deliveryModels: ["Managed Production", "Self-Serve"],
    primaryMode: "Managed Production",
    deliverablesPreview: [
      "Standout lyric quote carousel cards",
      "Song story & behind-the-lyrics visual",
      "Track spotlight audio cue concepts",
    ],
    formats: ["1:1 & 4:5 PNG Cards", "Lyric Text Briefs"],
    stageTag: "Post-Release Momentum",
    requestType: "lyric_promo",
    icon: Music,
  },
  {
    id: "artist-branding-identity",
    needCategory: "Artist branding",
    title: "Artist Wordmark, Visual System & DNA Kit",
    tagline: "Cohesive typography, wordmark direction, and signature aesthetic rules",
    description:
      "Establish an unmistakable artist identity—monogram/wordmark, visual mood principles, and recurring typography character stored cleanly in Artist DNA.",
    deliveryModels: ["Managed Production", "Included"],
    primaryMode: "Managed Production",
    deliverablesPreview: [
      "Artist wordmark / monogram variations",
      "Palette & visual mood calibration guide",
      "Avatar & DSP header profile set",
    ],
    formats: ["SVG / High-Res PNG", "Identity PDF"],
    stageTag: "Evergreen Career",
    requestType: "brand_identity",
    directSection: "profile",
    icon: Fingerprint,
  },
  {
    id: "press-professional-docs",
    needCategory: "Press & professional docs",
    title: "Press Kits (EPK), Bio Sheets & Split Agreements",
    tagline: "Curator-ready press packs, release fact sheets, and rights documents",
    description:
      "Generate and verify studio-formatted EPKs, one-sheets, songwriter split sheets, and booking fact sheets directly inside the Central Document Gallery.",
    deliveryModels: ["Included", "Managed Production"],
    primaryMode: "Included",
    deliverablesPreview: [
      "Official Artist EPK & press one-sheet",
      "Collaborator split sheet & credit record",
      "Release press release & media angle sheet",
    ],
    formats: ["Print-Ready PDF", "Clean HTML Export"],
    stageTag: "Media · Distribution Prep",
    requestType: "press_epk",
    directSection: "documents",
    icon: FileText,
  },
  {
    id: "ongoing-content-support",
    needCategory: "Ongoing content support",
    title: "Catalog Evergreen Content Cycles",
    tagline: "Keep past tracks moving between major release drops",
    description:
      "Plan acoustic clips, studio session reflections, and fan reaction cycles for your catalog using Content Engine gap detection so momentum never stalls.",
    deliveryModels: ["Self-Serve", "Included"],
    primaryMode: "Self-Serve",
    deliverablesPreview: [
      "Gap-driven catalog promo prompts",
      "Acoustic / live session story themes",
      "Cross-release playlist reminder schedule",
    ],
    formats: ["Campaign Calendar", "Copy & Cue Sheets"],
    stageTag: "Always-On Catalog",
    requestType: "social_content",
    directSection: "content",
    icon: CalendarClock,
  },
  {
    id: "career-opportunity-materials",
    needCategory: "Career & opportunity materials",
    title: "Grants, Showcase & Sync Pitch Packs",
    tagline: "Application packs tailored to live artist opportunities and playlists",
    description:
      "Pair curated artist opportunities with tailored pitch one-sheets, bio highlights, and showcase press packs ready for festivals, residencies, and editorial curators.",
    deliveryModels: ["Included", "Paid Service"],
    primaryMode: "Paid Service",
    deliverablesPreview: [
      "Showcase / festival pitch one-sheet",
      "Curated opportunity prep checklist",
      "Artist highlight reel & audio link sheet",
    ],
    formats: ["PDF Pitch Deck", "EPK Asset Bundle"],
    stageTag: "Career Development",
    requestType: "press_epk",
    directSection: "opportunities",
    icon: Award,
  },
];

function badgeClassForMode(mode: DeliveryModel): string {
  switch (mode) {
    case "Included":
      return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "Self-Serve":
      return "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30";
    case "Managed Production":
      return "bg-[var(--accent-light)] text-[var(--accent-pill-text)] border-[var(--accent-border)]";
    case "Paid Service":
      return "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30";
  }
}

export function ArtistCreativeCatalogView({
  onNotify,
  onNavigateSection,
  onOpenSubTab,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
  onOpenSubTab?: (tab: "releases" | "artwork" | "catalog" | "content-engine" | "opportunities" | "asset-kits" | "resources") => void;
}) {
  const { activeWorkspace } = useAuth();
  const { activeRelease, releases, artistDNA, refreshWorkspace } = useWorkspace();
  const { tier } = useMembership();

  const [modeFilter, setModeFilter] = useState<"ALL" | DeliveryModel>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewItem, setPreviewItem] = useState<ArtistCatalogOffering | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const selectedRelease = activeRelease || releases[0] || null;

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ARTIST_CREATIVE_CATALOG.filter((item) => {
      if (modeFilter !== "ALL" && !item.deliveryModels.includes(modeFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        item.needCategory.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.deliverablesPreview.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [modeFilter, searchQuery]);

  const handleCommission = async (item: ArtistCatalogOffering) => {
    if (!activeWorkspace?.id) {
      onNotify("Select an artist workspace first.", "error");
      return;
    }
    if (!item.requestType) return;

    setSubmittingId(item.id);
    try {
      const mood = artistDNA?.creativeDirection?.visualMood || "Artist DNA calibrated";
      await api.creativeRequests.create(activeWorkspace.id, {
        title: selectedRelease
          ? `${item.title} — ${selectedRelease.title}`
          : item.title,
        requestType: item.requestType,
        serviceName: item.title,
        releaseId: selectedRelease?.id,
        briefDetails: [
          `Need Category: ${item.needCategory}`,
          selectedRelease ? `Release: ${selectedRelease.title} (${selectedRelease.releaseType || "Single"})` : "Evergreen Artist Catalog",
          `Artist DNA Mood: ${mood}`,
          `Requested Deliverables: ${item.deliverablesPreview.join("; ")}`,
        ].join("\n"),
        metadata: {
          catalogOfferingId: item.id,
          needCategory: item.needCategory,
          primaryMode: item.primaryMode,
          ...(selectedRelease?.id ? { releaseId: selectedRelease.id } : {}),
        },
      } as never);
      await refreshWorkspace();
      onNotify(`Brief submitted for "${item.title}". Track progress in My Work -> Studio Requests.`, "success");
      onNavigateSection("requests");
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit studio brief", "error");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleOpenTool = (item: ArtistCatalogOffering) => {
    if (item.directSection === "artwork" && onOpenSubTab) {
      onOpenSubTab("artwork");
      return;
    }
    if (item.directSection === "content" && onOpenSubTab) {
      onOpenSubTab("content-engine");
      return;
    }
    if (item.directSection === "opportunities" && onOpenSubTab) {
      onOpenSubTab("opportunities");
      return;
    }
    if (item.directSection) {
      onNavigateSection(item.directSection);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Stage Header */}
      <div className="workspace-os-stage rounded-3xl p-5 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-[var(--accent-color)]" />
              <span>Artist Creative Supply · 9 Core Release &amp; Career Needs</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
              Artist Creative Catalog
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
              Organized around real artist release stages and ongoing career needs—with transparent Self-Serve, Included, Managed Production, and Paid Service access calibrated to{" "}
              <span className="font-semibold text-[var(--bento-text)]">
                {selectedRelease ? `"${selectedRelease.title}"` : "your Artist DNA"}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-[11px] font-mono font-bold text-[var(--bento-text)] uppercase">
              Tier: {tier === "pro" ? "Pro Artist" : "Starter Free"}
            </span>
            {onOpenSubTab && (
              <button
                type="button"
                onClick={() => onOpenSubTab("asset-kits")}
                className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-90 cursor-pointer"
              >
                Evergreen Career Kits
              </button>
            )}
          </div>
        </div>

        {/* Search + Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--bento-border)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[var(--bento-subtle)] mr-1" />
            {(["ALL", "Included", "Self-Serve", "Managed Production", "Paid Service"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  modeFilter === m
                    ? "bg-theme-accent text-white"
                    : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] border border-[var(--bento-border)]"
                }`}
              >
                {m === "ALL" ? "All Supply (9)" : m}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by release need or format..."
            className="w-full sm:w-64 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
          />
        </div>
      </div>

      {/* 9-Category Artist Supply Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredCatalog.map((item) => {
          const Icon = item.icon;
          const isBusy = submittingId === item.id;
          return (
            <div
              key={item.id}
              className="workspace-os-glass rounded-2xl p-5 flex flex-col justify-between gap-4 border border-[var(--bento-border)] hover:border-[var(--accent-border)] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[var(--accent-pill-text)]" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)] truncate">
                        {item.needCategory}
                      </span>
                      <span className="block text-[10px] text-[var(--bento-subtle)]">
                        {item.stageTag}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {item.deliveryModels.map((mode) => (
                    <span
                      key={mode}
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${badgeClassForMode(
                        mode
                      )}`}
                    >
                      {mode}
                    </span>
                  ))}
                </div>

                <div>
                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-[var(--bento-border)]">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--bento-subtle)] font-bold">
                    Deliverables Included
                  </p>
                  <ul className="space-y-1">
                    {item.deliverablesPreview.map((del) => (
                      <li key={del} className="flex items-start gap-1.5 text-[11px] text-[var(--bento-text)]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{del}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--bento-border)] space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {item.formats.map((fmt) => (
                    <span
                      key={fmt}
                      className="rounded-md bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2 py-0.5 text-[10px] font-mono text-[var(--bento-muted)]"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {item.directSection ? (
                    <button
                      type="button"
                      onClick={() => handleOpenTool(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-95"
                    >
                      <span>
                        {item.directSection === "artwork"
                          ? "Open Artwork Studio"
                          : item.directSection === "content"
                          ? "Open Content Engine"
                          : item.directSection === "documents"
                          ? "Open Documents"
                          : item.directSection === "opportunities"
                          ? "View Opportunities"
                          : "Open Artist DNA"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCommission(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-95 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isBusy ? "Submitting..." : "Commission Brief"}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                    title="Inspect scope & deliverables"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Specs</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Deliverable Specification Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="workspace-os-glass w-full max-w-lg rounded-3xl p-6 space-y-4 border border-[var(--bento-border)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                {previewItem.needCategory} · {previewItem.stageTag}
              </span>
              <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                {previewItem.title}
              </h3>
              <p className="text-xs text-[var(--bento-muted)]">{previewItem.description}</p>
            </div>

            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2">
              <p className="text-[11px] font-bold text-[var(--bento-text)]">
                Included Formats &amp; Production Outputs
              </p>
              <ul className="space-y-1.5 text-xs text-[var(--bento-muted)]">
                {previewItem.deliverablesPreview.map((d) => (
                  <li key={d} className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-[var(--bento-subtle)] pt-1">
                Output Formats: {previewItem.formats.join(" · ")}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
              >
                Close
              </button>
              {previewItem.requestType && (
                <button
                  type="button"
                  onClick={() => {
                    const target = previewItem;
                    setPreviewItem(null);
                    void handleCommission(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Commission with Active Release</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
