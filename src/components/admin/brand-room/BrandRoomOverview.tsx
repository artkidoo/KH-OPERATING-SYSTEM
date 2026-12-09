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
    <div className="space-y-8">
      {/* HERO EDITORIAL ASYMMETRIC SPLIT */}
      <div className="grid grid-cols-1 xl:grid-cols-12 border border-theme-main bg-[#080808] text-white">
        {/* LEFT: FEATURED CREATIVE DIRECTION CANVAS (7 cols) */}
        <div className="xl:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-8 border-b xl:border-b-0 xl:border-r border-white/10 relative overflow-hidden">
          <div className="space-y-4 relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.2em]">
              <span className="text-[#FF1E1E] font-bold">KeedoHub Internal Studio</span>
              <span className="text-zinc-400">{brandKit.location || "Lagos, Nigeria"}</span>
            </div>

            <h3 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-[1.04] max-w-2xl">
              Editorial Systems, Motion Ads &amp; Campaign Governance.
            </h3>

            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-xl">
              Plan Mon–Sun publishing cadence by industry, direct playable motion typography across native ratios, and export vector-grounded deliverables locked to verified KeedoHub Brand Kit tokens.
            </p>
          </div>

          {/* Interactive Spotlight Preview Strip */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center border border-white/10 bg-[#0d0d10] p-4 relative z-10">
            <div className="md:col-span-5 aspect-[4/3] bg-[#050506] border border-white/10 flex items-center justify-center overflow-hidden p-3">
              {leadAsset && formats.length > 0 && palettes.length > 0 ? (
                <div className="w-36 shadow-xl">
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
                    accent: "#FF1E1E",
                    ink: "#FAFAFA",
                    muted: "#A1A1AA",
                    surface: "#151518",
                    background: "#050506",
                  })}
                </svg>
              )}
            </div>

            <div className="md:col-span-7 space-y-2.5">
              <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#FF1E1E]">
                {leadAsset ? "Featured Studio Visual" : "Featured Motion Piece"}
              </div>
              <div className="text-sm sm:text-base font-bold text-white leading-snug">
                {leadAsset ? leadAsset.title : leadMotion?.title || "Creative Infrastructure — Kinetic Manifesto"}
              </div>
              <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                {leadAsset
                  ? leadAsset.headline
                  : leadMotion?.subheadline || "Playable kinetic typography compositions ready in 1:1, 4:5, 9:16, and 16:9."}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2">
                {leadAsset ? (
                  <button
                    type="button"
                    onClick={() => onOpenAsset(leadAsset)}
                    className="px-3 py-1.5 bg-white text-black hover:bg-zinc-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open in Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onNavigate("motion")}
                  className="px-3 py-1.5 bg-[#FF1E1E] hover:bg-[#e11616] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Open Motion Creative</span>
                </button>
              </div>
            </div>
          </div>

          {/* Primary Launch Links */}
          <div className="flex flex-wrap items-center gap-3 pt-1 relative z-10">
            <button
              type="button"
              onClick={() => onNavigate("planner")}
              className="px-4 py-2.5 bg-[#FF1E1E] hover:bg-[#e11616] text-white text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Open Content Planner</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("studio")}
              className="px-4 py-2.5 border border-white/20 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#FF1E1E]" />
              <span>Studio Composer</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("library")}
              className="px-4 py-2.5 border border-white/20 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Library &amp; Curated Pillars</span>
            </button>
          </div>
        </div>

        {/* RIGHT: MONDAY–WEDNESDAY DAILY GUIDANCE & UPCOMING AGENDA (5 cols) */}
        <div className="xl:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-6 bg-[#0b0b0d]">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#FF1E1E]">
                  This Week&apos;s Focus · Mon–Wed
                </div>
                <h4 className="text-sm font-bold text-white mt-0.5">
                  Recommended Daily Angles
                </h4>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("planner")}
                className="text-[11px] font-mono text-zinc-400 hover:text-white cursor-pointer flex items-center gap-1"
              >
                <span>Full Mon–Sun</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-white/10">
              {monWedFocus.map((rec) => (
                <div key={rec.id} className="py-3.5 first:pt-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-[#FF1E1E] font-bold uppercase">
                      {rec.dayOfWeek} · {rec.platform}
                    </span>
                    <span className="text-zinc-500 tabular-nums">{rec.dateIso}</span>
                  </div>
                  <div className="text-xs font-bold text-white leading-snug">{rec.title}</div>
                  <p className="text-[11px] text-zinc-400 line-clamp-2">{rec.creativeAngle}</p>
                  <div className="pt-1 flex items-center gap-3">
                    {canMutate && (
                      <button
                        type="button"
                        onClick={() => onScheduleRecommendation(rec)}
                        className="text-[11px] font-bold text-[#FF1E1E] hover:underline cursor-pointer"
                      >
                        + Add to Plan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDevelopRecommendation(rec)}
                      className="text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      Open in Studio
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Brand Kit Identity Integrity Strip */}
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="uppercase tracking-wider text-zinc-400">Brand Kit Governance</span>
              <button
                type="button"
                onClick={() => onNavigate("brand-kit")}
                className="text-[#FF1E1E] hover:underline cursor-pointer flex items-center gap-1"
              >
                <Palette className="w-3 h-3" />
                <span>Configure</span>
              </button>
            </div>
            <div className="text-xs text-zinc-300 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-white">{brandKit.brandName}</span>
              <span>·</span>
              <span className="font-mono">{brandKit.websiteUrl || "https://keedohub.com.ng"}</span>
              <span>·</span>
              <span className="font-mono">{brandKit.whatsappNumber}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              {brandKit.emailConfirmedByOwner ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verified contact email active across exports</span>
                </span>
              ) : (
                <span className="text-amber-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Contact email pending confirmation (masked on exported artwork)</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* QUIET HORIZONTAL INDEX LEDGER (NO BOXED STAT CARDS) */}
      <div className="border-y border-theme-main py-3.5 px-1 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono tabular-nums text-theme-muted">
          <span>
            <strong className="text-theme-main font-bold">{collections.length}</strong> Collections
          </span>
          <span>
            <strong className="text-theme-main font-bold">{assets.length}</strong> Library Visuals ({approvedAssetsCount} approved)
          </span>
          <span>
            <strong className="text-[#FF1E1E] font-bold">{planItems.length}</strong> Content Plans
          </span>
          <span>
            <strong className="text-theme-main font-bold">{motionCompositions.length}</strong> Motion Pieces
          </span>
          {memoryDiagnostics && (
            <span>
              Originality Index <strong className="text-emerald-400">{memoryDiagnostics.freshnessPercent}%</strong>
            </span>
          )}
        </div>

        {upcomingPlans.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate("planner")}
            className="text-xs font-semibold text-theme-main hover:text-[#FF1E1E] flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FF1E1E]" />
            <span>Next scheduled: {upcomingPlans[0].title} ({upcomingPlans[0].scheduledDate})</span>
          </button>
        )}
      </div>
    </div>
  );
};
