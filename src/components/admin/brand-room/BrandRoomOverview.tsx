import React from "react";
import {
  ArrowRight,
  Calendar,
  Film,
  Layers,
  Palette,
  Sparkles,
  Wand2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  BrandRoomAsset,
  BrandRoomBrandKit,
  BrandRoomCollection,
  BrandRoomContentPlanItem,
  BrandRoomDailyRecommendation,
  BrandRoomFormatMeta,
  BrandRoomMemoryDiagnostics,
  BrandRoomMotionComposition,
  BrandRoomPaletteMeta,
} from "../../../types";
import { BrandRoomArtboard } from "../brandRoomRenderer";
import { renderVectorIllustrationJsx } from "../brandRoomIllustrations";
import { WorkspaceVectorScene } from "../../workspace/WorkspaceVectorScene";

export type StudioDestination =
  | "overview"
  | "planner"
  | "motion"
  | "library"
  | "studio"
  | "brand-kit";

interface BrandRoomOverviewProps {
  collections: BrandRoomCollection[];
  assets: BrandRoomAsset[];
  planItems: BrandRoomContentPlanItem[];
  motionCompositions: BrandRoomMotionComposition[];
  weeklyRecommendations: BrandRoomDailyRecommendation[];
  formats: BrandRoomFormatMeta[];
  palettes: BrandRoomPaletteMeta[];
  brandKit: BrandRoomBrandKit;
  memoryDiagnostics: BrandRoomMemoryDiagnostics | null;
  canMutate: boolean;
  onNavigate: (dest: StudioDestination) => void;
  onScheduleRecommendation: (rec: BrandRoomDailyRecommendation) => void;
  onDevelopRecommendation: (rec: BrandRoomDailyRecommendation) => void;
  onOpenAsset: (asset: BrandRoomAsset) => void;
}

export const BrandRoomOverview: React.FC<BrandRoomOverviewProps> = ({
  collections,
  assets,
  planItems,
  motionCompositions,
  weeklyRecommendations,
  formats,
  palettes,
  brandKit,
  memoryDiagnostics,
  canMutate,
  onNavigate,
  onScheduleRecommendation,
  onDevelopRecommendation,
  onOpenAsset,
}) => {
  const leadAsset = assets.find((a) => a.status === "approved") || assets[0] || null;
  const leadMotion = motionCompositions[0] || null;
  const upcomingPlans = [...planItems]
    .filter((p) => p.status !== "published")
    .slice(0, 4);

  const monWedFocus = weeklyRecommendations.slice(0, 3);
  const approvedAssetsCount = assets.filter((a) => a.status === "approved").length;

  return (
    <div className="space-y-6">
      {/* TRANSPARENT OS STUDIO HERO STAGE */}
      <div className="workspace-os-stage overflow-hidden grid grid-cols-1 xl:grid-cols-12">
        {/* LEFT: CREATIVE SYSTEM STAGE + ANIMATED TRANSPARENT VECTOR + LIVE SPOTLIGHT (7 cols) */}
        <div className="xl:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b xl:border-b-0 xl:border-r border-[var(--bento-border)] relative">
          <div className="space-y-3 relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.18em]">
              <span className="text-[var(--accent-color)] font-bold">KeedoHub Creative Studio</span>
              <span className="text-theme-muted">{brandKit.location || "Lagos, Nigeria"}</span>
            </div>

            <h3 className="text-2xl sm:text-3xl lg:text-[2.15rem] font-extrabold tracking-tight leading-[1.05] text-theme-main max-w-2xl">
              Editorial Systems, Motion Ads &amp; Campaign Governance.
            </h3>

            <p className="text-xs sm:text-sm text-theme-muted leading-relaxed max-w-xl">
              Direct Mon–Sun publishing cadence by industry, animate kinetic typography across native social ratios, and export vector-grounded deliverables locked to verified KeedoHub Brand Kit tokens.
            </p>
          </div>

          {/* Transparent Dual-Module Stage: Animated Studio OS Vector + Featured Live Deliverable */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch relative z-10">
            {/* Animated Transparent Studio Schematic */}
            <div className="lg:col-span-6 workspace-os-panel p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.16em] text-theme-muted">
                <span>Live OS Canvas</span>
                <span className="text-[var(--accent-color)] font-semibold">Vector · Motion</span>
              </div>
              <WorkspaceVectorScene variant="brand-room-os" />
            </div>

            {/* Interactive Featured Deliverable Spotlight */}
            <div className="lg:col-span-6 workspace-os-glass p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-24 sm:w-28 shrink-0 aspect-[4/4] rounded-xl border border-[var(--bento-border)] bg-bento-grid p-2 flex items-center justify-center overflow-hidden">
                  {leadAsset && formats.length > 0 && palettes.length > 0 ? (
                    <div className="w-full shadow-lg rounded overflow-hidden">
                      <BrandRoomArtboard
                        spec={{
                          eyebrow: leadAsset.eyebrow,
                          headline: leadAsset.headline,
                          subheadline: leadAsset.subheadline,
                          bodyCopy: leadAsset.bodyCopy,
                          ctaLabel: leadAsset.ctaLabel,
                          layoutId: leadAsset.layoutId,
                          illustrationId: leadAsset.illustrationId,
                          contactTreatment: leadAsset.contactTreatment,
                        }}
                        format={formats.find((f) => f.id === leadAsset.formatId) || formats[0]}
                        palette={palettes.find((p) => p.id === leadAsset.paletteId) || palettes[0]}
                        brandKit={brandKit}
                      />
                    </div>
                  ) : (
                    <svg viewBox="0 0 600 460" className="w-full h-full">
                      {renderVectorIllustrationJsx(leadMotion?.illustrationId || "brand_identity_architecture", {
                        accent: "var(--accent-color)",
                        ink: "var(--bento-text)",
                        muted: "var(--bento-muted)",
                        surface: "var(--bento-card)",
                        background: "transparent",
                      })}
                    </svg>
                  )}
                </div>

                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-color)] font-bold">
                    {leadAsset ? "Featured Studio Visual" : "Featured Motion Piece"}
                  </div>
                  <div className="text-sm font-bold text-theme-main leading-snug line-clamp-2">
                    {leadAsset ? leadAsset.title : leadMotion?.title || "Creative Infrastructure — Kinetic Manifesto"}
                  </div>
                  <p className="text-xs text-theme-muted line-clamp-2 leading-relaxed">
                    {leadAsset
                      ? leadAsset.headline
                      : leadMotion?.subheadline || "Playable kinetic typography compositions ready in 1:1, 4:5, 9:16, and 16:9."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--bento-border)]">
                {leadAsset ? (
                  <button
                    type="button"
                    onClick={() => onOpenAsset(leadAsset)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--accent-color)] text-white hover:opacity-90 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-opacity"
                  >
                    <span>Open in Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onNavigate("motion")}
                  className="px-3 py-1.5 rounded-xl border border-[var(--bento-border)] hover:border-[var(--accent-color)]/60 text-theme-main text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Film className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  <span>Motion Creative</span>
                </button>
              </div>
            </div>
          </div>

          {/* Primary OS Launch Dock */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1 relative z-10">
            <button
              type="button"
              onClick={() => onNavigate("planner")}
              className="px-4 py-2.5 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-opacity"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Open Content Planner</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("studio")}
              className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-theme-main text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>Studio Composer</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("library")}
              className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-theme-main text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>Library &amp; Curated Pillars</span>
            </button>
          </div>
        </div>

        {/* RIGHT: MONDAY–WEDNESDAY DAILY GUIDANCE & BRAND KIT GOVERNANCE (5 cols) */}
        <div className="xl:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-6 bg-theme-card/20">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--accent-color)] font-bold">
                  This Week&apos;s Focus · Mon–Wed
                </div>
                <h4 className="text-sm font-bold text-theme-main mt-0.5">
                  Recommended Daily Angles
                </h4>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("planner")}
                className="text-[11px] font-mono text-theme-muted hover:text-theme-main cursor-pointer flex items-center gap-1 transition-colors"
              >
                <span>Full Mon–Sun</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-[var(--bento-border)]">
              {monWedFocus.map((rec) => (
                <div key={rec.id} className="workspace-os-row py-3.5 px-2 -mx-2 rounded-xl first:pt-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-[var(--accent-color)] font-bold uppercase">
                      {rec.dayOfWeek} · {rec.platform}
                    </span>
                    <span className="text-theme-subtle tabular-nums">{rec.dateIso}</span>
                  </div>
                  <div className="text-xs font-bold text-theme-main leading-snug">{rec.title}</div>
                  <p className="text-[11px] text-theme-muted line-clamp-2">{rec.creativeAngle}</p>
                  <div className="pt-1 flex items-center gap-3">
                    {canMutate && (
                      <button
                        type="button"
                        onClick={() => onScheduleRecommendation(rec)}
                        className="text-[11px] font-bold text-[var(--accent-color)] hover:underline cursor-pointer"
                      >
                        + Add to Plan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDevelopRecommendation(rec)}
                      className="text-[11px] font-semibold text-theme-muted hover:text-theme-main cursor-pointer transition-colors"
                    >
                      Open in Studio
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Brand Kit Identity Integrity Strip */}
          <div className="pt-4 border-t border-[var(--bento-border)] space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="uppercase tracking-wider text-theme-muted">Brand Kit Governance</span>
              <button
                type="button"
                onClick={() => onNavigate("brand-kit")}
                className="text-[var(--accent-color)] hover:underline cursor-pointer flex items-center gap-1 font-semibold"
              >
                <Palette className="w-3 h-3" />
                <span>Configure</span>
              </button>
            </div>
            <div className="text-xs text-theme-muted flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold text-theme-main">{brandKit.brandName}</span>
              <span>·</span>
              <span className="font-mono">{brandKit.websiteUrl || "https://keedohub.com.ng"}</span>
              <span>·</span>
              <span className="font-mono tabular-nums">{brandKit.whatsappNumber}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              {brandKit.emailConfirmedByOwner ? (
                <span className="text-emerald-500 flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verified contact email active across exports</span>
                </span>
              ) : (
                <span className="text-amber-500 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Contact email pending confirmation (masked on exported artwork)</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FROSTED OS TELEMETRY LEDGER */}
      <div className="workspace-os-glass py-3.5 px-5 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono tabular-nums text-theme-muted">
          <span>
            <strong className="text-theme-main font-bold">{collections.length}</strong> Collections
          </span>
          <span>
            <strong className="text-theme-main font-bold">{assets.length}</strong> Library Visuals ({approvedAssetsCount} approved)
          </span>
          <span>
            <strong className="text-[var(--accent-color)] font-bold">{planItems.length}</strong> Content Plans
          </span>
          <span>
            <strong className="text-theme-main font-bold">{motionCompositions.length}</strong> Motion Pieces
          </span>
          {memoryDiagnostics && (
            <span>
              Originality Index <strong className="text-emerald-500">{memoryDiagnostics.freshnessPercent}%</strong>
            </span>
          )}
        </div>

        {upcomingPlans.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate("planner")}
            className="text-xs font-semibold text-theme-main hover:text-[var(--accent-color)] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-color)]" />
            <span className="tabular-nums">
              Next scheduled: {upcomingPlans[0].title} ({upcomingPlans[0].scheduledDate})
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
