import React, { useEffect, useState, Suspense } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { ActiveTab } from "../../types";
import { WorkspaceModuleSkeleton } from "../skeletons/ModuleSkeletons";
import { NativePromotionSlot } from "../culture/NativePromotionSlot";
import { WorkspaceVectorScene } from "./WorkspaceVectorScene";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import {
  Disc3,
  Package,
  Palette,
  BookOpen,
  Fingerprint,
  ArrowRight,
  Send,
  LayoutGrid,
  CalendarClock,
  Award,
  TrendingUp,
} from "lucide-react";

const ReleasesView = lazyWithRetry(() =>
  import("./ReleasesView").then((m) => ({ default: m.ReleasesView }))
);
const AssetKitsView = lazyWithRetry(() =>
  import("./AssetKitsView").then((m) => ({ default: m.AssetKitsView }))
);
const ArtistArtworkStudio = lazyWithRetry(() =>
  import("./ArtistArtworkStudio").then((m) => ({ default: m.ArtistArtworkStudio }))
);
const ArtistCreativeCatalogView = lazyWithRetry(() =>
  import("./ArtistCreativeCatalogView").then((m) => ({ default: m.ArtistCreativeCatalogView }))
);
const ArtistContentEngineView = lazyWithRetry(() =>
  import("./ArtistContentEngineView").then((m) => ({ default: m.ArtistContentEngineView }))
);
const ArtistOpportunitiesPanel = lazyWithRetry(() =>
  import("./ArtistOpportunitiesPanel").then((m) => ({ default: m.ArtistOpportunitiesPanel }))
);
const ArtistGrowthHubView = lazyWithRetry(() =>
  import("./ArtistGrowthHubView").then((m) => ({ default: m.ArtistGrowthHubView }))
);

const CreativeSubViewFallback = <WorkspaceModuleSkeleton cards={4} />;

type ArtistSubTab =
  | "releases"
  | "artwork"
  | "catalog"
  | "content-engine"
  | "growth"
  | "opportunities"
  | "asset-kits"
  | "resources";

function mapSectionToSubTab(initialSection: string): ArtistSubTab {
  if (initialSection === "artwork") return "artwork";
  if (initialSection === "content") return "content-engine";
  if (
    initialSection === "growth" ||
    initialSection === "fans" ||
    initialSection === "playlists" ||
    initialSection === "collaborations"
  ) {
    return "growth";
  }
  if (initialSection === "creative" || initialSection === "catalog") return "catalog";
  if (initialSection === "opportunities") return "opportunities";
  if (initialSection === "asset-kits" || initialSection === "brand-kits" || initialSection === "presentations") {
    return "asset-kits";
  }
  if (initialSection === "resources") return "resources";
  return "releases";
}

export function CreativeDepartmentView({
  initialSection,
  onNotify,
  onNavigateSection,
  onNavigateTab,
}: {
  initialSection: string;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
  onNavigateTab: (t: ActiveTab, sec?: any) => void;
}) {
  const { activeRelease } = useWorkspace();
  const [artistTab, setArtistTab] = useState<ArtistSubTab>(() => mapSectionToSubTab(initialSection));

  useEffect(() => {
    setArtistTab(mapSectionToSubTab(initialSection));
  }, [initialSection]);

  const artistResourcePlaybooks = [
    {
      id: "cover-spec",
      title: "Cover Artwork Milestone 1 Brief",
      category: "Visual Direction",
      description:
        "Square 3000x3000px master cover art calibrated to your Artist DNA mood, genre direction, and DSP crop safety margins.",
      actionLabel: "Open Release Plan",
      onAction: () => setArtistTab("releases"),
    },
    {
      id: "content-spec",
      title: "Release Promotional Content Plan",
      category: "Content Engine",
      description:
        "Structure pre-save hooks, song lyric clips, studio snippets, and release-day rollouts directly around your release tracks.",
      actionLabel: "Open Content Engine",
      onAction: () => setArtistTab("content-engine"),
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
      title: "Turnkey Rollout & Opportunity Materials",
      category: "Catalog & Opportunities",
      description:
        "Browse the 9 artist supply categories or pair upcoming festivals and grants with dedicated pitch packs.",
      actionLabel: "Explore Creative Catalog",
      onAction: () => setArtistTab("catalog"),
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

  const subTabs: { id: ArtistSubTab; label: string; shortLabel?: string; icon: React.ReactNode }[] = [
    { id: "releases", label: "Releases & Rollout", shortLabel: "Releases", icon: <Disc3 className="w-3.5 h-3.5 shrink-0" /> },
    { id: "artwork", label: "Artwork Studio", icon: <Palette className="w-3.5 h-3.5 shrink-0" /> },
    { id: "catalog", label: "Creative Catalog", shortLabel: "Catalog", icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
    { id: "content-engine", label: "Content Engine", shortLabel: "Content", icon: <CalendarClock className="w-3.5 h-3.5 shrink-0" /> },
    { id: "growth", label: "Growth & Fans", shortLabel: "Growth", icon: <TrendingUp className="w-3.5 h-3.5 shrink-0" /> },
    { id: "opportunities", label: "Opportunities", icon: <Award className="w-3.5 h-3.5 shrink-0" /> },
    { id: "asset-kits", label: "Career Kits", icon: <Package className="w-3.5 h-3.5 shrink-0" /> },
    { id: "resources", label: "Resources", icon: <BookOpen className="w-3.5 h-3.5 shrink-0" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Unified Artist Creative Department Header Tabs */}
      <div className="workspace-os-glass rounded-2xl p-2.5 sm:p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setArtistTab(t.id)}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                artistTab === t.id
                  ? "bg-theme-accent text-white shadow-xs"
                  : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)]"
              }`}
            >
              {t.icon}
              {t.shortLabel ? (
                <>
                  <span className="sm:hidden">{t.shortLabel}</span>
                  <span className="hidden sm:inline">{t.label}</span>
                </>
              ) : (
                <span>{t.label}</span>
              )}
            </button>
          ))}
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

        {artistTab === "catalog" && (
          <ArtistCreativeCatalogView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
            onOpenSubTab={(next) => setArtistTab(next)}
          />
        )}

        {artistTab === "content-engine" && (
          <ArtistContentEngineView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
          />
        )}

        {artistTab === "growth" && (
          <ArtistGrowthHubView
            initialTab={
              initialSection === "fans" ||
              initialSection === "playlists" ||
              initialSection === "collaborations"
                ? initialSection
                : "growth"
            }
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
            onNavigateTab={onNavigateTab}
          />
        )}

        {artistTab === "opportunities" && (
          <ArtistOpportunitiesPanel
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
            onOpenCareerKits={() => setArtistTab("asset-kits")}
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
