import React, { useMemo, useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useMembership } from "../../hooks/useMembership";
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Layers,
  Disc3,
  Clock,
} from "lucide-react";

interface CareerKitItem {
  id: string;
  name: string;
  description: string;
  category: string;
  deliverables: string[];
  tierAccess: "included" | "pro_recommended";
  status: "Delivered" | "In Production" | "Review" | "Ready to Request";
  assetCount: number;
  recommendedReason?: string;
  isRecommended?: boolean;
}

const CAREER_IDENTITY_KITS: Omit<CareerKitItem, "status" | "assetCount" | "recommendedReason" | "isRecommended">[] = [
  {
    id: "epk-kit",
    name: "Electronic Press Kit (EPK)",
    description:
      "Press-ready interactive dossier containing official artist biography, press photography curation, streaming achievements, and booking details.",
    category: "Press & Booking",
    tierAccess: "included",
    deliverables: [
      "Master EPK Dossier Layout",
      "Curated Press Photo Sheet Specs",
      "200-Word & 500-Word Biographies",
      "Streaming Milestones & Press Highlights",
      "Management & Booking Contact Card",
    ],
  },
  {
    id: "artist-bio-kit",
    name: "Artist Biography Pack",
    description:
      "Cohesive narrative packaging across DSP profiles, editorial pitches, festival programs, and journalist one-pagers.",
    category: "Editorial & Story",
    tierAccess: "included",
    deliverables: [
      "Spotify & Apple Music Bio Copy",
      "Long-Form Press Narrative (500 words)",
      "Short Bio & Elevator Pitch (75 words)",
      "Interview Talking Points & Quote Bank",
    ],
  },
  {
    id: "booking-onesheet-kit",
    name: "Booking One-Sheet",
    description:
      "Single-page promoter & talent buyer presentation with audience stats, draw metrics, stage requirements, and routing contacts.",
    category: "Live & Touring",
    tierAccess: "included",
    deliverables: [
      "Print & PDF Booking One-Sheet",
      "Live Performance Highlights Summary",
      "Technical Rider & Stage Plot Outline",
      "Festival & Venue Contact Footer",
    ],
  },
  {
    id: "press-media-kit",
    name: "Press & Media Kit",
    description:
      "Publicity toolkit designed for music blogs, radio producers, playlist curators, and podcast appearances.",
    category: "Press & Media",
    tierAccess: "included",
    deliverables: [
      "Curated Hi-Res Photo Contact Sheet",
      "Fact Sheet & Discography Snapshot",
      "Editorial Q&A Prompt Sheet",
      "Pronunciation & Credit Guide",
    ],
  },
  {
    id: "brand-kit",
    name: "Artist Profile Identity Kit",
    description:
      "Reusable artist identity primitives: vector monogram/wordmark, profile headers, avatars, and typography direction.",
    category: "Artist Identity",
    tierAccess: "included",
    deliverables: [
      "Primary Wordmark & Monogram (SVG & PNG)",
      "DSP & Social Banner Headers",
      "Typography Pairing & Treatment Guide",
      "Clean Avatar & Watermark Lockups",
    ],
  },
  {
    id: "website-landing-kit",
    name: "Artist Website / Landing Spec",
    description:
      "Structured single-page hub architecture combining artist bio, featured catalog, tour dates, and direct mailing/booking capture.",
    category: "Digital Hub",
    tierAccess: "pro_recommended",
    deliverables: [
      "Single-Page Hub Wireframe & Copy",
      "Hero Visual & Embed Layout Spec",
      "Mailing List & Booking Routing Sections",
      "Mobile Smart-Bio Header Kit",
    ],
  },
  {
    id: "merch-graphics-kit",
    name: "Merch Graphics Suite",
    description:
      "Print-ready typographic lockups, graphic marks, and apparel mockups built for drops, pop-ups, and tour tables.",
    category: "Merch & Physical",
    tierAccess: "pro_recommended",
    deliverables: [
      "Front & Back Apparel Print Artwork",
      "Woven Neck Tag & Sticker Marks",
      "Tote Bag & Poster Lockups",
      "Colorway Print Separation Notes",
    ],
  },
  {
    id: "performance-promo-kit",
    name: "Performance Promotion Kit",
    description:
      "Reusable show flyers, gig announcement stories, stage backdrop stills, and live recap frames independent of a single release.",
    category: "Live & Touring",
    tierAccess: "included",
    deliverables: [
      "Modular Tour / Show Poster Template",
      "9:16 Ticket Announcement Frames",
      "Live Clip Lower-Third Titles",
      "Venue LED Stage Screen Backdrop",
    ],
  },
  {
    id: "career-presentation-kit",
    name: "Career & Sponsor Presentation Deck",
    description:
      "Multi-slide pitch deck for brand partnerships, sync licensing agencies, festival showcases, and strategic collaborators.",
    category: "Partnerships",
    tierAccess: "pro_recommended",
    deliverables: [
      "10-Slide Artist Partnership Deck",
      "Audience & Cultural Reach Overview",
      "Brand Collaboration & Sync Case Frames",
      "Executive Contact & Closing Slide",
    ],
  },
];

export function AssetKitsView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (section: string) => void;
}) {
  const { submitStudioRequest, assets, creativeRequests, artistDNA, activeRelease, releases } = useWorkspace();
  const { tier } = useMembership();
  const [selectedKitId, setSelectedKitId] = useState<string>("epk-kit");
  const [isRequesting, setIsRequesting] = useState(false);

  const kitsWithLiveStatus = useMemo(() => {
    const genreLabel = (artistDNA?.genre || artistDNA?.subgenre || "")?.trim();
    const hasBio = Boolean(artistDNA?.bio && artistDNA.bio.trim().length >= 30);
    const hasVisualIdentity = Boolean(
      artistDNA?.visualIdentity?.status === "approved" ||
        artistDNA?.logoUrl ||
        artistDNA?.creativeDirection?.visualMood ||
        artistDNA?.preferredColours?.primary
    );
    const hasActiveOrUpcomingRelease = Boolean(activeRelease || releases.length > 0);
    const releaseName = activeRelease?.title || releases[0]?.title;

    const scoreKit = (kitId: string): { score: number; reason?: string } => {
      if (kitId === "epk-kit") {
        return {
          score: hasActiveOrUpcomingRelease ? 95 : 85,
          reason: releaseName
            ? `Recommended alongside "${releaseName}" for press & playlist outreach`
            : "Core press package for curators & booking agents",
        };
      }
      if (kitId === "artist-bio-kit") {
        return {
          score: !hasBio ? 98 : 72,
          reason: !hasBio
            ? "Priority: Establish your DSP & editorial bio copy"
            : genreLabel
            ? `Tailored for ${genreLabel} editorial & DSP storytelling`
            : "Refines your cross-platform artist narrative",
        };
      }
      if (kitId === "brand-kit") {
        return {
          score: !hasVisualIdentity ? 96 : 68,
          reason: !hasVisualIdentity
            ? "Priority: Build your visual monogram, banners & type system"
            : "Keeps DSP & social profiles visually cohesive",
        };
      }
      if (kitId === "press-media-kit" && hasActiveOrUpcomingRelease) {
        return {
          score: 88,
          reason: releaseName
            ? `Prepares media & radio factsheets for "${releaseName}"`
            : "Ready for upcoming release press outreach",
        };
      }
      if (kitId === "booking-onesheet-kit" || kitId === "performance-promo-kit") {
        return {
          score: releases.length > 0 ? 78 : 60,
          reason: "Supports live bookings, showcases & performance flyers",
        };
      }
      if (kitId === "career-presentation-kit" && releases.length >= 2) {
        return {
          score: 82,
          reason: "Built for catalog artists pitching sponsors & sync agencies",
        };
      }
      return {
        score: 55,
        reason: genreLabel ? `Calibrated for ${genreLabel} artist positioning` : undefined,
      };
    };

    return CAREER_IDENTITY_KITS.map((kit) => {
      const matchingReq = creativeRequests
        .filter((r) => {
          if (r.status === "cancelled") return false;
          return (
            r.serviceId === `srv_${kit.id}` ||
            (r as any).metadata?.kitId === kit.id ||
            r.releaseAssetKey === kit.id
          );
        })
        .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""))[0];

      const matchingAssets = assets.filter(
        (a) => a.metadata?.kitId === kit.id || a.metadata?.releaseAssetKey === kit.id
      );

      let liveStatus: CareerKitItem["status"] = "Ready to Request";
      if (
        matchingAssets.length > 0 ||
        matchingReq?.lifecycleStatus === "DELIVERED" ||
        matchingReq?.status === "completed"
      ) {
        liveStatus = "Delivered";
      } else if (matchingReq?.lifecycleStatus === "CLIENT_REVIEW" || matchingReq?.status === "review") {
        liveStatus = "Review";
      } else if (matchingReq) {
        liveStatus = "In Production";
      }

      const { score, reason } = scoreKit(kit.id);
      return {
        ...kit,
        status: liveStatus,
        assetCount: matchingAssets.length > 0 ? matchingAssets.length : kit.deliverables.length,
        recommendedReason: reason,
        isRecommended: score >= 82,
        _rankScore: score,
      };
    })
      .sort((a, b) => b._rankScore - a._rankScore)
      .map(({ _rankScore: _ignored, ...rest }) => rest);
  }, [assets, creativeRequests, artistDNA, activeRelease, releases]);

  const selectedKit =
    kitsWithLiveStatus.find((k) => k.id === selectedKitId) || kitsWithLiveStatus[0];

  const isSelectedActiveBrief =
    selectedKit.status === "In Production" || selectedKit.status === "Review";

  const handleRequestKit = async (kit: CareerKitItem) => {
    if (kit.status === "In Production" || kit.status === "Review") {
      onNotify(`${kit.name} already has an active Studio brief.`, "info");
      return;
    }
    setIsRequesting(true);
    try {
      await submitStudioRequest({
        title: `Career Kit: ${kit.name}`,
        serviceId: `srv_${kit.id}`,
        serviceName: `${kit.name} Production`,
        briefDetails: `Artist requested reusable career & identity package: ${kit.name}.\nIncludes:\n- ${kit.deliverables.join(
          "\n- "
        )}\n\nCalibrate using Artist DNA and deliver finished files to workspace Library.`,
        priority: kit.tierAccess === "pro_recommended" && (tier === "pro" || tier === "premier") ? "high" : "medium",
        metadata: {
          kitId: kit.id,
          kitName: kit.name,
          kitScope: "career_identity",
          deliverablesCount: kit.deliverables.length,
        },
      } as any);

      onNotify(
        `Commissioned ${kit.name}. Track status in Studio Requests and download finished masters from Library.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err.message || "Failed to request career kit", "error");
    } finally {
      setIsRequesting(false);
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case "Delivered":
        return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
      case "In Production":
        return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
      case "Review":
        return "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30";
      default:
        return "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]";
    }
  };

  return (
    <div className="workspace-page space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="bento-card-highlight p-4 sm:p-6 md:p-8 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              <span className="h-[1px] w-4 bg-[var(--accent-color)]" />
              <span>
                {artistDNA?.genre || artistDNA?.subgenre
                  ? `${artistDNA.genre || artistDNA.subgenre} · Career Infrastructure`
                  : "Permanent Artist Infrastructure"}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-[var(--bento-text)]">
              Career &amp; Identity Kits
            </h1>
            <p className="text-xs md:text-sm text-[var(--bento-muted)] max-w-2xl">
              Reusable artist career kits—EPK, bios, booking one-sheets, merch, and presentation decks—prioritized from your Artist DNA and active releases.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection?.("releases")}
              className="flex items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-4 py-2.5 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-90 cursor-pointer"
            >
              <Disc3 className="w-4 h-4" />
              <span>Release Rollout Assets</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection?.("library")}
              className="flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer"
            >
              <span>View in Library</span>
              <ArrowRight className="w-4 h-4 text-[var(--bento-muted)]" />
            </button>
          </div>
        </div>
      </div>

      {/* Kit Grid and Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: List of Career & Identity Kits */}
        <div className="lg:col-span-1 space-y-3">
          <h3 className="text-xs font-bold tracking-wider text-[var(--bento-muted)] uppercase px-1">
            Career &amp; Press Packages
          </h3>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
            {kitsWithLiveStatus.map((kit) => {
              const isSelected = kit.id === selectedKitId;
              return (
                <div
                  key={kit.id}
                  onClick={() => setSelectedKitId(kit.id)}
                  className={`group rounded-2xl border p-3 sm:p-4 transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] shadow-sm"
                      : "border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-card-hover)]"
                  }`}
                >
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] group-hover:text-[var(--accent-pill-text)] transition-colors leading-snug">
                        {kit.name}
                      </h4>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[9px] font-mono font-bold border shrink-0 w-fit ${getStatusBadge(
                          kit.status
                        )}`}
                      >
                        {kit.status}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] mt-1 line-clamp-2">
                      {kit.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--bento-subtle)] mt-2.5 sm:mt-3 pt-2 border-t border-[var(--bento-border)]">
                    <span className="tabular-nums">
                      {kit.deliverables.length} Deliverables ·{" "}
                      {kit.tierAccess === "pro_recommended" && tier !== "pro" && tier !== "premier" ? "Pro Priority" : "Included"}
                    </span>
                    {kit.isRecommended ? (
                      <span className="font-bold text-amber-600 dark:text-amber-300">Recommended</span>
                    ) : (
                      <span className="hidden sm:inline">{kit.category}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right column: Selected Kit Dossier & Deliverables */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bento-card p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[var(--bento-border)]">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-0.5 text-[10px] font-mono font-bold text-[var(--bento-muted)]">
                    {selectedKit.category}
                  </span>
                  <span className="rounded-md bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-[var(--bento-muted)]">
                    Request Required · Studio Brief
                  </span>
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-[10px] font-mono font-bold border uppercase ${
                      selectedKit.tierAccess === "pro_recommended" && tier !== "pro" && tier !== "premier"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {selectedKit.tierAccess === "pro_recommended" && tier !== "pro" && tier !== "premier"
                      ? "Pro Recommended · Brief Eligible"
                      : "Included"}
                  </span>
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-[10px] font-mono font-bold border ${getStatusBadge(
                      selectedKit.status
                    )}`}
                  >
                    {selectedKit.status}
                  </span>
                </div>
                <h2 className="text-xl md:text-2xl font-bold text-[var(--bento-text)]">
                  {selectedKit.name}
                </h2>
                <p className="text-xs md:text-sm text-[var(--bento-muted)]">
                  {selectedKit.description}
                </p>
                {selectedKit.recommendedReason && (
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    {selectedKit.recommendedReason}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isSelectedActiveBrief ? (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateSection?.(selectedKit.status === "Review" ? "review" : "requests")
                    }
                    className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold transition-all bg-theme-accent shadow-sm cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    <span>
                      {selectedKit.status === "Review" ? "Open Client Review" : "Track Active Brief"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleRequestKit(selectedKit)}
                      disabled={isRequesting}
                      className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold transition-all bg-theme-accent shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {isRequesting
                          ? "Submitting..."
                          : selectedKit.status === "Delivered"
                          ? "Request Updated Kit"
                          : "Request Career Kit"}
                      </span>
                    </button>
                    {selectedKit.status === "Delivered" && onNavigateSection && (
                      <button
                        type="button"
                        onClick={() => onNavigateSection("library")}
                        className="flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                      >
                        <span>Open Masters</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Deliverables Checklist */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <span>Included Career Deliverables</span>
              </h3>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {selectedKit.deliverables.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3 flex items-start gap-2 min-w-0"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--bento-text)] leading-snug">{item}</p>
                      <p className="text-[10px] text-[var(--bento-subtle)] mt-0.5">
                        Synced to Artist DNA for press, touring &amp; brand partners
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Link to Release Rollouts vs Career Kits */}
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[var(--bento-text)]">
                  Looking for Single/EP cover art or launch teasers?
                </p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Release-specific cover artwork, pre-save visuals, launch graphics, and lyric clips live inside your Release Command Center.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateSection?.("releases")}
                className="rounded-xl bg-[var(--bento-elevated)] hover:opacity-85 border border-[var(--bento-border)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer shrink-0"
              >
                Open Releases Hub
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
