import React, { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { api } from "../../services/api";
import type { CultureRecommendationItem, NativePromotionPlacement } from "../../types";
import { EditorialThumbnail } from "./EditorialThumbnail";
import { NativePromotionSlot } from "./NativePromotionSlot";
import { ArtistCulturePanel } from "../workspace/ArtistCulturePanel";

interface WorkspaceCulturePulseProps {
  identity: "artist";
  workspaceId?: string;
  placement?: NativePromotionPlacement;
  onNavigateSection?: (section: string) => void;
  onNavigateTab?: (tab: any, section?: string) => void;
}

export const WorkspaceCulturePulse: React.FC<WorkspaceCulturePulseProps> = ({
  identity,
  workspaceId,
  placement = "workspace_contextual",
  onNavigateSection,
  onNavigateTab,
}) => {
  const [recommendations, setRecommendations] = useState<CultureRecommendationItem[]>([]);

  useEffect(() => {
    let active = true;
    api.culture
      .getRecommendations(identity)
      .then((res) => {
        if (active && Array.isArray(res.recommended)) {
          setRecommendations(res.recommended.slice(0, 2));
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, [identity]);

  return (
    <div className="space-y-4">
      <NativePromotionSlot
        placement={placement}
        audience={identity}
        workspaceId={workspaceId}
        identityTrack={identity}
        surfacePath={`/workspace/${identity}`}
        compact
        onNavigateSection={onNavigateSection}
        onNavigateTab={onNavigateTab}
      />

      {recommendations.length > 0 && (
        <div className="workspace-os-glass p-4 sm:p-5 space-y-3 text-left">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2.5">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>From KH / CULTURE · Recommended Intelligence</span>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className="workspace-os-row rounded-xl border border-[var(--bento-border)] p-3.5 flex items-start gap-3 justify-between"
              >
                {rec.kind === "article" && (
                  <div className="w-24 shrink-0 rounded-lg overflow-hidden border border-[var(--bento-border)]">
                    <EditorialThumbnail
                      article={{
                        slug: rec.slugOrId,
                        title: rec.title,
                        pillar:
                          rec.track === "brand"
                            ? "brand"
                            : rec.track === "artist"
                            ? "artist"
                            : "creative_intelligence",
                        pillarLabel: "KH / CULTURE",
                        readTime: "Dispatch",
                        author: { name: "KeedoHub", role: "Editorial", initials: "KH" },
                      }}
                      aspectClassName="aspect-[16/10]"
                      forceGenerated
                    />
                  </div>
                )}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <div className="font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                      {rec.kind} · {rec.whyRecommended}
                    </div>
                    <h4 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] line-clamp-1">
                      {rec.title}
                    </h4>
                    <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">{rec.subtitle}</p>
                  </div>
                  <a
                    href={rec.kind === "article" ? `/journal/${encodeURIComponent(rec.slugOrId)}` : "/journal"}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline w-fit"
                  >
                    <span>{rec.ctaLabel}</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {workspaceId && <ArtistCulturePanel workspaceId={workspaceId} />}
    </div>
  );
};

