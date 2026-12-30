import React, { useEffect, useState, Suspense } from "react";
import { ActiveTab } from "../../types";
import { WorkspaceModuleSkeleton } from "../skeletons/ModuleSkeletons";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { useWorkspace } from "../../context/WorkspaceContext";
import { AttentionBeacon } from "./AttentionBeacon";
import { evaluateReleaseCampaignPrerequisites } from "../../utils/releaseCampaignPrerequisites";
import {
  Disc3,
  Award,
  Sparkles,
  FileText,
} from "lucide-react";

const ReleasesView = lazyWithRetry(() =>
  import("./ReleasesView").then((m) => ({ default: m.ReleasesView }))
);
const ArtistContentStudioView = lazyWithRetry(() =>
  import("./ArtistContentStudioView").then((m) => ({ default: m.ArtistContentStudioView }))
);
const DocumentsHub = lazyWithRetry(() =>
  import("./DocumentsHub").then((m) => ({ default: m.DocumentsHub }))
);
const ArtistOpportunitiesPanel = lazyWithRetry(() =>
  import("./ArtistOpportunitiesPanel").then((m) => ({ default: m.ArtistOpportunitiesPanel }))
);

const CreativeSubViewFallback = <WorkspaceModuleSkeleton cards={4} />;

type ArtistSubTab = "releases" | "content-studio" | "documents" | "opportunities";

function mapSectionToSubTab(initialSection: string): ArtistSubTab {
  if (initialSection === "documents") {
    return "documents";
  }
  if (
    initialSection === "content-studio" ||
    initialSection === "promotion-deliverables" ||
    initialSection === "asset-kits" ||
    initialSection === "brand-kits" ||
    initialSection === "presentations" ||
    initialSection === "marketing" ||
    initialSection === "creative"
  ) {
    return "content-studio";
  }
  if (
    initialSection === "opportunities" ||
    initialSection === "playlists" ||
    initialSection === "collaborations"
  ) {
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
  const { activeReleaseId, setWorkspaceNavIntent, releases } = useWorkspace();
  const [artistTab, setArtistTab] = useState<ArtistSubTab>(() => mapSectionToSubTab(initialSection));

  const releasesAttention = React.useMemo(
    () =>
      (releases || []).some((rel) => {
        if (rel.archived || rel.status === "cancelled") return false;
        if (rel.coverStatus === "awaiting_review") return true;
        return !evaluateReleaseCampaignPrerequisites(rel).coreReady;
      }),
    [releases]
  );

  useEffect(() => {
    if (initialSection === "visual-identity") {
      onNavigateSection("visual-identity");
      return;
    }
    setArtistTab(mapSectionToSubTab(initialSection));
  }, [initialSection, onNavigateSection]);

  useEffect(() => {
    if (initialSection === "content") {
      setWorkspaceNavIntent({
        ...(activeReleaseId ? { releaseId: activeReleaseId } : {}),
        releaseTab: "creative",
      });
    } else if (initialSection === "playlists" || initialSection === "collaborations") {
      setWorkspaceNavIntent({ growthTab: initialSection });
    }
  }, [activeReleaseId, initialSection, setWorkspaceNavIntent]);

  const subTabs: {
    id: ArtistSubTab;
    label: string;
    icon: React.ReactNode;
    attention?: boolean;
  }[] = [
    {
      id: "releases",
      label: "Releases",
      icon: <Disc3 className="w-3.5 h-3.5 shrink-0" />,
      attention: releasesAttention,
    },
    {
      id: "content-studio",
      label: "Artist Presence Studio",
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
    },
    { id: "documents", label: "Documents", icon: <FileText className="w-3.5 h-3.5 shrink-0" /> },
    { id: "opportunities", label: "Opportunities", icon: <Award className="w-3.5 h-3.5 shrink-0" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Focused 4-Section Artist Creative Department Navigation */}
      <div className="workspace-os-glass rounded-lg p-2 flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin"
          role="tablist"
          aria-label="Creative Department Destinations"
        >
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={artistTab === t.id}
              onClick={() => {
                setArtistTab(t.id);
                onNavigateSection(t.id);
              }}
              className={`relative flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                artistTab === t.id
                  ? "bg-theme-accent text-white"
                  : "bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-border)] border border-[var(--bento-border)]"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.attention && (
                <AttentionBeacon
                  tone={artistTab === t.id ? "emerald" : "amber"}
                  size="xs"
                  title="Release setup or proof awaiting your attention"
                />
              )}
            </button>
          ))}
        </div>
      </div>

      <Suspense fallback={CreativeSubViewFallback}>
        {artistTab === "releases" && (
          <ReleasesView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
            onNavigateTab={onNavigateTab}
          />
        )}

        {artistTab === "content-studio" && (
          <ArtistContentStudioView
            onNotify={onNotify}
            onNavigateSection={onNavigateSection}
          />
        )}

        {artistTab === "documents" && (
          <DocumentsHub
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
    </div>
  );
}
