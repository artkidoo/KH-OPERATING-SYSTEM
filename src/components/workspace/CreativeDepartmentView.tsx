import React, { useEffect, useState, Suspense } from "react";
import { useMembership } from "../../hooks/useMembership";
import { useWorkspace } from "../../context/WorkspaceContext";
import { ActiveTab } from "../../types";
import { WorkspaceModuleSkeleton } from "../skeletons/ModuleSkeletons";
import { NativePromotionSlot } from "../culture/NativePromotionSlot";
import { WorkspaceVectorScene } from "./WorkspaceVectorScene";
import { lazyWithRetry } from "../../utils/lazyWithRetry";

const ReleasesView = lazyWithRetry(() =>
  import("./ReleasesView").then((m) => ({ default: m.ReleasesView }))
);
const AssetKitsView = lazyWithRetry(() =>
  import("./AssetKitsView").then((m) => ({ default: m.AssetKitsView }))
);
const ArtistArtworkStudio = lazyWithRetry(() =>
  import("./ArtistArtworkStudio").then((m) => ({ default: m.ArtistArtworkStudio }))
);
const BrandMarketingView = lazyWithRetry(() =>
  import("../brand/BrandMarketingView").then((m) => ({ default: m.BrandMarketingView }))
);
const BrandNeedsOverview = lazyWithRetry(() =>
  import("../brand/BrandNeedsOverview").then((m) => ({ default: m.BrandNeedsOverview }))
);
const BrandCreativeStudio = lazyWithRetry(() =>
  import("../brand/BrandCreativeStudio").then((m) => ({ default: m.BrandCreativeStudio }))
);

const CreativeSubViewFallback = <WorkspaceModuleSkeleton cards={4} />;
import {
  Disc3,
  Package,
  Palette,
  BookOpen,
  Sparkles,
  CheckSquare,
  Fingerprint,
  ArrowRight,
  Send,
  Wand2,
} from "lucide-react";

type ArtistSubTab = "releases" | "artwork" | "asset-kits" | "resources";
type BrandSubTab = "studio" | "strategy" | "foundations";

export function CreativeDepartmentView({
  initialSection,
  onNotify,
  onNavigateSection,
  onNavigateTab,
  onBrandRequest,
}: {
  initialSection: string;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
  onNavigateTab: (t: ActiveTab, sec?: any) => void;
  onBrandRequest: (reqType: string, title: string, metadata?: Record<string, any>) => void;
}) {
  const { identity } = useMembership();
  const { activeRelease } = useWorkspace();

  const [artistTab, setArtistTab] = useState<ArtistSubTab>(() =>
    initialSection === "artwork"
      ? "artwork"
      : initialSection === "asset-kits" || initialSection === "content" || initialSection === "creative"
      ? "asset-kits"
      : "releases"
  );
  const [brandTab, setBrandTab] = useState<BrandSubTab>(() =>
    initialSection === "marketing" ||
    initialSection === "brand-kits" ||
    initialSection === "presentations"
      ? "strategy"
      : "studio"
  );

  useEffect(() => {
    if (identity === "artist") {
      if (initialSection === "artwork") {
        setArtistTab("artwork");
      } else if (
        initialSection === "asset-kits" ||
        initialSection === "content" ||
        initialSection === "creative"
      ) {
        setArtistTab("asset-kits");
      } else if (initialSection === "releases" || initialSection === "music") {
        setArtistTab("releases");
      }
    } else if (identity === "brand") {
      if (initialSection === "brand-studio" || initialSection === "creative-department") {
        setBrandTab("studio");
      } else if (
        initialSection === "marketing" ||
        initialSection === "brand-kits" ||
        initialSection === "presentations"
      ) {
        setBrandTab("strategy");
      }
    }
  }, [initialSection, identity]);

  if (identity === "brand") {
    const marketingInitialTab =
      initialSection === "brand-kits"
        ? "kits"
        : initialSection === "presentations"
        ? "collateral"
        : "opportunities";

    return (
      <div className="space-y-5">
        {/* Unified Brand Creative Department Header Tabs */}
        <div className="workspace-os-glass rounded-2xl p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setBrandTab("studio")}
              className={`flex items-center justify-center sm:justify-start gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                brandTab === "studio"
                  ? "bg-theme-accent shadow-xs"
                  : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span>Creative Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setBrandTab("strategy")}
              className={`flex items-center justify-center sm:justify-start gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                brandTab === "strategy"
                  ? "bg-theme-accent shadow-xs"
                  : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Strategy &amp; Kits</span>
              <span className="hidden sm:inline">Strategy, Moments &amp; Kits</span>
            </button>
            <button
              type="button"
              onClick={() => setBrandTab("foundations")}
              className={`col-span-2 sm:col-span-1 flex items-center justify-center sm:justify-start gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                brandTab === "foundations"
                  ? "bg-theme-accent shadow-xs"
                  : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5 shrink-0" />
              <span>Brand Foundations</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection("brand-profile")}
            className="flex items-center justify-center sm:justify-start gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Fingerprint className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Brand DNA</span>
          </button>
        </div>

        <Suspense fallback={CreativeSubViewFallback}>
          {brandTab === "studio" ? (
            <BrandCreativeStudio
              onNotify={onNotify}
              onNavigateSection={onNavigateSection}
              onRequest={onBrandRequest}
            />
          ) : brandTab === "strategy" ? (
            <BrandMarketingView
              onNotify={onNotify}
              initialTab={marketingInitialTab}
              onNavigateSection={onNavigateSection}
              onRequest={onBrandRequest}
            />
          ) : (
            <BrandNeedsOverview
              brandMode
              onNotify={onNotify}
              onNavigateTab={(tab) => onNavigateSection(tab)}
            />
          )}
        </Suspense>

        <NativePromotionSlot
          placement="creative_dept"
          audience="brand"
          identityTrack="brand"
          surfacePath="/workspace/creative-department"
          compact
          onNavigateSection={onNavigateSection}
          onNavigateTab={onNavigateTab}
        />
      </div>
    );
  }

  // ARTIST TRACK — Releases & Rollout | Asset Kits | Release Prep Resources
  const artistResourcePlaybooks = [
    {
      id: "cover-spec",
      title: "Cover Artwork Milestone 1 Brief",
      category: "Visual Direction",
      description:
        "Square 3000x3000px master cover art calibrated to your Artist DNA palette, genre mood, and DSP crop safety margins.",
      actionLabel: "Open Release Plan",
      onAction: () => setArtistTab("releases"),
    },
    {
      id: "epk-spec",
      title: "Press One-Sheet & EPK Readiness",
      category: "Press & Media",
      description:
        "Prepare your official bio, press angles, and photo direction so KeedoHub Studio can assemble your release press kit.",
      actionLabel: "Open Documents",
      onAction: () => onNavigateSection("documents"),
    },
    {
      id: "kit-spec",
      title: "Turnkey Rollout & Motion Kits",
      category: "Social & DSP Rollout",
      description:
        "Once your cover artwork is approved, commission coordinated vertical Canvas loops, lyric cards, and launch graphics.",
      actionLabel: "Explore Career Kits",
      onAction: () => setArtistTab("asset-kits"),
    },
    {
      id: "guides-spec",
      title: "KeedoHub Artist Resource Guides",
      category: "Editorial Guides",
      description:
        "Read curated release timing checklists, split-sheet standards, and metadata preparation notes.",
      actionLabel: "Browse Public Guides",
      onAction: () => onNavigateTab("resources"),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Unified Artist Creative Department Header Tabs */}
      <div className="workspace-os-glass rounded-2xl p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setArtistTab("releases")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              artistTab === "releases"
                ? "bg-theme-accent shadow-xs"
                : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
            }`}
          >
            <Disc3 className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Releases</span>
            <span className="hidden sm:inline">Releases &amp; Rollout</span>
          </button>
          <button
            type="button"
            onClick={() => setArtistTab("artwork")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              artistTab === "artwork"
                ? "bg-theme-accent shadow-xs"
                : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" />
            <span>Artwork Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setArtistTab("asset-kits")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              artistTab === "asset-kits"
                ? "bg-theme-accent shadow-xs"
                : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
            }`}
          >
            <Package className="w-3.5 h-3.5 shrink-0" />
            <span>Career Kits</span>
          </button>
          <button
            type="button"
            onClick={() => setArtistTab("resources")}
            className={`flex items-center justify-center sm:justify-start gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              artistTab === "resources"
                ? "bg-theme-accent shadow-xs"
                : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Release Resources</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection("profile")}
          className="flex items-center justify-center sm:justify-start gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-card-hover)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Fingerprint className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
          <span>Artist DNA</span>
        </button>
      </div>

      <Suspense fallback={CreativeSubViewFallback}>
        {artistTab === "releases" && (
          <ReleasesView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
            onNavigateTab={onNavigateTab}
          />
        )}

        {artistTab === "artwork" && (
          <ArtistArtworkStudio
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
            initialReleaseId={activeRelease?.id}
          />
        )}

        {artistTab === "asset-kits" && (
          <AssetKitsView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
          />
        )}
      </Suspense>

      {artistTab === "resources" && (
        <div className="space-y-5 max-w-6xl mx-auto">
          <div className="workspace-os-stage rounded-3xl p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-[var(--accent-color)]" />
                <span>Curated Release Resources</span>
              </div>
              <h2 className="font-['Space_Grotesk'] text-xl md:text-2xl font-bold text-[var(--bento-text)]">
                Prepare Briefs &amp; Release Assets Without Guesswork
              </h2>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
                {activeRelease
                  ? `Curated workflow entry points calibrated for "${activeRelease.title}" and your Artist DNA.`
                  : "Guided release preparation standards connected directly to KeedoHub Studio requests."}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateSection("requests")}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold shrink-0 cursor-pointer shadow-sm whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Open Studio Requests</span>
                </button>
              </div>
            </div>

            <div className="w-full max-w-[180px] shrink-0 hidden sm:block">
              <WorkspaceVectorScene variant="creative-dept" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {artistResourcePlaybooks.map((item) => (
              <div
                key={item.id}
                className="workspace-os-glass rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
              >
                <div className="space-y-1.5 sm:space-y-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                    {item.category}
                  </span>
                  <h3 className="font-['Space_Grotesk'] text-sm sm:text-base font-bold text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs leading-relaxed text-[var(--bento-muted)]">
                    {item.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={item.onAction}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer w-fit"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <NativePromotionSlot
        placement="creative_dept"
        audience="artist"
        identityTrack="artist"
        surfacePath="/workspace/creative-department"
        compact
        onNavigateSection={onNavigateSection}
        onNavigateTab={onNavigateTab}
      />
    </div>
  );
}
