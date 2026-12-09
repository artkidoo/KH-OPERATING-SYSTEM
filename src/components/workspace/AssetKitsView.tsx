import React, { useState, useEffect } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { ArtistReleasePlan } from "../../types";
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Layers,
  Lock,
} from "lucide-react";

interface AssetKitItem {
  id: string;
  name: string;
  description: string;
  category: string;
  deliverables: string[];
  status: "Delivered" | "In Production" | "Review" | "Ready to Request";
  lastUpdated?: string;
  assetCount: number;
}

const REUSABLE_KITS: AssetKitItem[] = [
  {
    id: "release-kit",
    name: "Release Asset Kit",
    description:
      "Core release rollout package: 3000x3000px master artwork, animated cover, Spotify canvas, streaming banners, and press one-sheet.",
    category: "Release Rollout",
    deliverables: [
      "Master Cover Artwork (3000x3000px)",
      "Animated Cover Video (ProRes / MP4)",
      "Spotify 9:16 Canvas (8s loop)",
      "Streaming Platform Banners (Apple, Spotify, YouTube)",
      "Press One-Sheet PDF Summary",
      "Release Announcement Graphic",
    ],
    status: "Delivered",
    lastUpdated: "Recently updated",
    assetCount: 6,
  },
  {
    id: "social-kit",
    name: "Social Asset Kit",
    description:
      "Turnkey social media promotional templates and finished assets designed for Instagram, TikTok, Twitter/X, and YouTube.",
    category: "Social Media",
    deliverables: [
      "4:5 High-Engagement Carousel Frames",
      "9:16 Full-Screen Story Teasers",
      "1:1 Square Feed Tiles with Typography",
      "YouTube Header & Thumbnail Stills",
      "Twitter/X Release Banner & Promo Cards",
    ],
    status: "In Production",
    lastUpdated: "Studio working now",
    assetCount: 5,
  },
  {
    id: "brand-kit",
    name: "Artist Brand Kit",
    description:
      "Master visual identity assets: artist monogram, vector logotype, typography specimen, and signature color tokens.",
    category: "Visual Identity",
    deliverables: [
      "Primary Monogram / Logotype (SVG & PNG)",
      "Vector Watermark & Stage Stamp",
      "Color Palette Guidelines & Hex Tokens",
      "Typography Pairing & Headline Specimen",
      "Social Avatar & Favicon Icons",
    ],
    status: "Delivered",
    lastUpdated: "Master version",
    assetCount: 5,
  },
  {
    id: "epk-kit",
    name: "Electronic Press Kit (EPK)",
    description:
      "Comprehensive media kit containing high-res press photos, official artist biography, streaming achievements, and press quotes.",
    category: "Press & Media",
    deliverables: [
      "Master EPK Interactive PDF Dossier",
      "Curated High-Res Press Photography",
      "Official 200-Word & 500-Word Biographies",
      "Streaming Milestones & Media Quotes",
      "Booking & Management Contact Card",
    ],
    status: "Review",
    lastUpdated: "Draft awaiting review",
    assetCount: 4,
  },
  {
    id: "motion-kit",
    name: "Motion Kit",
    description:
      "Kinetic video teasers, audio waveform visualizers, and looping animated backdrops for stage screens and short-form video.",
    category: "Video & Motion",
    deliverables: [
      "9:16 Looping Audio Visualizer for Reels & TikTok",
      "15-Second Release Countdown Video",
      "Looping Stage Backdrop Visuals (1080p)",
      "Animated Social Stickers & Overlays",
    ],
    status: "In Production",
    lastUpdated: "In render queue",
    assetCount: 4,
  },
  {
    id: "lyric-kit",
    name: "Lyric Visual Kit",
    description:
      "Lyric cards for social carousels, kinetic typography snippets for chorus hooks, and full-length vertical lyric video visualizers.",
    category: "Music & Lyrics",
    deliverables: [
      "Hook Lyric Cards (1:1 & 4:5 Carousel Stills)",
      "Kinetic Typography Snippet for TikTok",
      "16:9 & 9:16 Full Track Lyric Visualizer",
      "High-Contrast Quote Cards for Stories",
    ],
    status: "Ready to Request",
    lastUpdated: "Available on demand",
    assetCount: 4,
  },
];

export function AssetKitsView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (section: string) => void;
}) {
  const { submitStudioRequest, assets, creativeRequests, activeRelease } = useWorkspace();
  const { activeWorkspace } = useAuth();
  const [selectedKitId, setSelectedKitId] = useState<string>("release-kit");
  const [isRequesting, setIsRequesting] = useState(false);
  const [activePlan, setActivePlan] = useState<ArtistReleasePlan | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!activeWorkspace?.id || !activeRelease?.id) {
      setActivePlan(null);
      return;
    }
    api.releases
      .getPlan(activeWorkspace.id, activeRelease.id)
      .then((res) => {
        if (!cancelled) setActivePlan(res.plan);
      })
      .catch(() => {
        if (!cancelled) setActivePlan(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace?.id, activeRelease?.id, activeRelease?.updatedAt, creativeRequests.length]);

  const RELEASE_SCOPED_KIT_IDS = new Set(["release-kit", "social-kit", "motion-kit", "lyric-kit"]);

  const kitsWithLiveStatus = REUSABLE_KITS.map((kit) => {
    const isReleaseScoped = RELEASE_SCOPED_KIT_IDS.has(kit.id);
    const matchingReq = creativeRequests.find((r) => {
      if (r.status === "cancelled") return false;
      if (isReleaseScoped && activeRelease?.id && r.releaseId !== activeRelease.id) {
        return false;
      }
      return (
        r.serviceId === `srv_${kit.id}` ||
        (r as any).metadata?.kitId === kit.id ||
        r.releaseAssetKey === kit.id
      );
    });
    const matchingAssets = assets.filter((a) => {
      if (isReleaseScoped && activeRelease?.id && a.releaseId !== activeRelease.id) {
        return false;
      }
      return (
        a.metadata?.kitId === kit.id ||
        a.metadata?.releaseAssetKey === kit.id
      );
    });
    let liveStatus: AssetKitItem["status"] = "Ready to Request";
    if (matchingAssets.length > 0 || matchingReq?.lifecycleStatus === "DELIVERED" || matchingReq?.status === "completed") {
      liveStatus = "Delivered";
    } else if (matchingReq?.lifecycleStatus === "CLIENT_REVIEW" || matchingReq?.status === "review") {
      liveStatus = "Review";
    } else if (matchingReq) {
      liveStatus = "In Production";
    }

    const coverLocked =
      isReleaseScoped &&
      Boolean(activeRelease) &&
      activeRelease?.status !== "cancelled" &&
      Boolean(activePlan) &&
      !activePlan!.coverMilestone.coverUnlocked;

    const cancelledReleaseLocked = isReleaseScoped && activeRelease?.status === "cancelled";

    return {
      ...kit,
      status: liveStatus,
      assetCount: matchingAssets.length > 0 ? matchingAssets.length : kit.deliverables.length,
      coverLocked,
      cancelledReleaseLocked,
    };
  });

  const selectedKit =
    kitsWithLiveStatus.find((k) => k.id === selectedKitId) || kitsWithLiveStatus[0];

  const handleRequestKit = async (kit: AssetKitItem) => {
    setIsRequesting(true);
    try {
      const targetReleaseId =
        kit.id === "release-kit" || kit.id === "motion-kit" || kit.id === "social-kit" || kit.id === "lyric-kit"
          ? activeRelease?.id
          : undefined;
      await submitStudioRequest({
        title: activeRelease && targetReleaseId ? `${kit.name}: ${activeRelease.title}` : `Request Asset Kit: ${kit.name}`,
        serviceId: `srv_${kit.id}`,
        serviceName: `${kit.name} Production`,
        releaseId: targetReleaseId,
        releaseAssetKey: targetReleaseId ? kit.id : undefined,
        briefDetails: `Artist requested complete production of ${kit.name}.\nIncludes:\n${kit.deliverables.join(
          "\n- "
        )}\n\nDeliver to artist Library upon completion.`,
        priority: "high",
        metadata: {
          kitId: kit.id,
          kitName: kit.name,
          releaseId: targetReleaseId,
          releaseAssetKey: targetReleaseId ? kit.id : undefined,
          deliverablesCount: kit.deliverables.length,
        },
      } as any);

      onNotify(
        `Production requested for ${kit.name}. KeedoHub Studio designers will deliver your completed assets.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err.message || "Failed to request kit", "error");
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
      <div className="bento-card-highlight p-4 sm:p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[var(--accent-pill-text)] uppercase">
              <span className="h-[1px] w-4 bg-[var(--accent-color)]" />
              <span>Delivered Production Assets</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-[var(--bento-text)]">
              Artist Asset Kits
            </h1>
            <p className="text-xs md:text-sm text-[var(--bento-muted)] max-w-2xl">
              Turnkey, studio-produced creative kits delivered directly to your
              workspace. KeedoHub Studio designers create every deliverable—no
              DIY design required.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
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
        {/* Left column: List of Reusable Kits */}
        <div className="lg:col-span-1 space-y-3">
          <h3 className="text-xs font-bold tracking-wider text-[var(--bento-muted)] uppercase px-1">
            Production Kits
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
                  <div className="flex items-center justify-between text-[10px] text-[var(--bento-subtle)] mt-2.5 sm:mt-3 pt-2 border-t border-[var(--bento-border)]">
                    <span className="tabular-nums">{kit.deliverables.length} Items</span>
                    <span className="hidden sm:inline">{kit.category}</span>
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
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-2.5 py-0.5 text-[10px] font-mono font-bold text-[var(--bento-muted)]">
                    {selectedKit.category}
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
              </div>

              <button
                onClick={() => handleRequestKit(selectedKit)}
                disabled={isRequesting || selectedKit.coverLocked || selectedKit.cancelledReleaseLocked}
                title={
                  selectedKit.cancelledReleaseLocked
                    ? "Cannot request kits for a cancelled release"
                    : selectedKit.coverLocked
                    ? "Approve Cover Artwork Milestone 1 first to unlock this kit"
                    : undefined
                }
                className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold transition-all shrink-0 ${
                  selectedKit.coverLocked || selectedKit.cancelledReleaseLocked
                    ? "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] cursor-not-allowed"
                    : "bg-theme-accent shadow-sm cursor-pointer disabled:opacity-50"
                }`}
              >
                {selectedKit.coverLocked || selectedKit.cancelledReleaseLocked ? (
                  <Lock className="w-4 h-4 text-amber-500" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {isRequesting
                    ? "Submitting..."
                    : selectedKit.cancelledReleaseLocked
                    ? "Release Cancelled"
                    : selectedKit.coverLocked
                    ? "Approve Cover Artwork First"
                    : selectedKit.status === "Delivered"
                    ? "Request Updated Kit"
                    : "Request This Kit from Studio"}
                </span>
              </button>
            </div>
            {(selectedKit.coverLocked || selectedKit.cancelledReleaseLocked) && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  {selectedKit.cancelledReleaseLocked
                    ? `Active release "${activeRelease?.title}" is cancelled. Select or create an active release before requesting release-scoped kits.`
                    : `Milestone 1 Cover Artwork must be approved for "${activeRelease?.title}" before downstream rollout kits can be commissioned.`}
                </p>
                <button
                  onClick={() => onNavigateSection?.("releases")}
                  className="text-xs font-bold text-amber-700 dark:text-amber-300 underline cursor-pointer shrink-0"
                >
                  Open Releases Hub
                </button>
              </div>
            )}

            {/* Deliverables Checklist */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <span>Included Deliverables in this Kit</span>
              </h3>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {selectedKit.deliverables.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3.5 flex items-start gap-2 sm:gap-3"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] sm:text-xs font-bold text-[var(--bento-text)] leading-snug">{item}</p>
                      <p className="text-[10px] text-[var(--bento-subtle)] mt-0.5 hidden sm:block">
                        Calibrated for master streaming & social specifications
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Studio Production Assurance */}
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[var(--bento-text)]">
                  Production by KeedoHub Designers
                </p>
                <p className="text-[11px] text-[var(--bento-muted)]">
                  Finished files are uploaded directly to your workspace Library
                  ready for high-resolution download.
                </p>
              </div>

              <button
                onClick={() => onNavigateSection?.("library")}
                className="rounded-xl bg-[var(--bento-elevated)] hover:opacity-85 border border-[var(--bento-border)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer shrink-0"
              >
                Open Library
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
