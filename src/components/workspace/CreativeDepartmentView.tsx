import React, { useEffect, useState, Suspense } from "react";
import { ActiveTab } from "../../types";
import { WorkspaceModuleSkeleton } from "../skeletons/ModuleSkeletons";
import { NativePromotionSlot } from "../culture/NativePromotionSlot";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  Disc3,
  Award,
  Sparkles,
} from "lucide-react";

const ReleasesView = lazyWithRetry(() =>
  import("./ReleasesView").then((m) => ({ default: m.ReleasesView }))
);
const PromotionDeliverablesView = lazyWithRetry(() =>
  import("./PromotionDeliverablesView").then((m) => ({ default: m.PromotionDeliverablesView }))
);
const ArtistOpportunitiesPanel = lazyWithRetry(() =>
  import("./ArtistOpportunitiesPanel").then((m) => ({ default: m.ArtistOpportunitiesPanel }))
);

const CreativeSubViewFallback = <WorkspaceModuleSkeleton cards={4} />;

type ArtistSubTab = "releases" | "promotion-deliverables" | "opportunities";

function mapSectionToSubTab(initialSection: string): ArtistSubTab {
  if (
    initialSection === "promotion-deliverables" ||
    initialSection === "asset-kits" ||
    initialSection === "brand-kits" ||
    initialSection === "presentations" ||
    initialSection === "marketing" ||
    initialSection === "creative"
  ) {
    return "promotion-deliverables";
  }
  if (initialSection === "opportunities") {
    return "opportunities";
  }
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
  const { activeReleaseId, setWorkspaceNavIntent } = useWorkspace();
  const [artistTab, setArtistTab] = useState<ArtistSubTab>(() => mapSectionToSubTab(initialSection));

  useEffect(() => {
    setArtistTab(mapSectionToSubTab(initialSection));
    if (initialSection === "content") {
      setWorkspaceNavIntent({
        ...(activeReleaseId ? { releaseId: activeReleaseId } : {}),
        releaseTab: "content",
      });
    }
  }, [activeReleaseId, initialSection, setWorkspaceNavIntent]);

  const subTabs: { id: ArtistSubTab; label: string; shortLabel?: string; icon: React.ReactNode }[] = [
    { id: "releases", label: "Releases", icon: <Disc3 className="w-3.5 h-3.5 shrink-0" /> },
    {
      id: "promotion-deliverables",
      label: "Studio Asset Vault",
      shortLabel: "Asset Vault",
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
    },
    { id: "opportunities", label: "Opportunities", icon: <Award className="w-3.5 h-3.5 shrink-0" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Focused 3-Destination Artist Creative Department Navigation */}
      <div className="workspace-os-glass rounded-lg p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Creative Department Destinations">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={artistTab === t.id}
              onClick={() => setArtistTab(t.id)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                artistTab === t.id
                  ? "bg-theme-accent text-white"
                  : "bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] border border-[var(--bento-border)]"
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

        <span className="hidden sm:inline text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--bento-subtle)] px-2">
          Creative Dept
        </span>
      </div>

      <Suspense fallback={CreativeSubViewFallback}>
        {artistTab === "releases" && (
          <ReleasesView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
            onNavigateTab={onNavigateTab}
          />
        )}

        {artistTab === "promotion-deliverables" && (
          <PromotionDeliverablesView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
          />
        )}

        {artistTab === "opportunities" && (
          <ArtistOpportunitiesPanel
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
          />
        )}
      </Suspense>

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
