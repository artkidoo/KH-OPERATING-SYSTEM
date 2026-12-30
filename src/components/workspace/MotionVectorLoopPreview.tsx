import React from "react";
import { Film } from "lucide-react";
import { MotionPreset } from "../../types";
import {
  DspPlatformIcon,
  DspPlatformId,
  DspPlatformStrip,
  SOCIAL_REEL_PLATFORMS,
} from "./DspPlatformLogos";

export type MotionStageTheme =
  | "vector_hud"
  | "vinyl_sleeve"
  | "turntable_dark"
  | "frequency_neon"
  | "spatial_prism";

export const MOTION_STAGE_THEMES: Array<{
  id: MotionStageTheme;
  label: string;
  tagline: string;
}> = [
  {
    id: "vector_hud",
    label: "Vector HUD",
    tagline: "Blueprint grid, dual counter-orbits, radar sweep & oscilloscope",
  },
  {
    id: "vinyl_sleeve",
    label: "Vinyl Sleeve",
    tagline: "Spinning record peek + social top bar",
  },
  {
    id: "turntable_dark",
    label: "Obsidian Disc",
    tagline: "Spotlight sleeve + turntable disc",
  },
  {
    id: "frequency_neon",
    label: "Frequency Frame",
    tagline: "Radiating side EQ + scrubber + DSP tiles",
  },
  {
    id: "spatial_prism",
    label: "Spatial Canvas",
    tagline: "3D polywrap sheen + orbital motion",
  },
];

export function resolveDefaultStageThemeForDeliverable(key?: string): MotionStageTheme {
  const clean = String(key || "").trim().toLowerCase();
  if (clean.startsWith("vb_")) return "vector_hud";
  if (clean === "visualizer_short_loop") return "frequency_neon";
  if (clean === "apple_music_motion_artwork") return "turntable_dark";
  if (clean === "streaming_canvas_banners") return "vinyl_sleeve";
  if (clean === "youtube_visualizer_thumb") return "frequency_neon";
  if (clean === "spotify_canvas_vertical_loop") return "spatial_prism";
  return "vector_hud";
}

export function resolveDefaultDspPlatformsForDeliverable(key?: string): DspPlatformId[] {
  const clean = String(key || "").trim().toLowerCase();
  if (clean === "spotify_canvas_vertical_loop" || clean === "vb_spotify_canvas_hud") return ["spotify"];
  if (clean === "apple_music_motion_artwork" || clean === "vb_apple_spatial_vector") return ["apple_music"];
  if (clean === "youtube_visualizer_thumb" || clean === "vb_youtube_waveform_banner") {
    return ["youtube_music", "spotify", "apple_music"];
  }
  return ["spotify", "apple_music", "youtube_music", "deezer"];
}

interface MotionVectorLoopPreviewProps {
  src?: string | null;
  coverUrl?: string | null;
  alt: string;
  deliverableKey?: string;
  releaseTitle?: string;
  artistName?: string;
  ctaLabel?: string;
  motionPreset?: MotionPreset;
  stageTheme?: MotionStageTheme;
  dspPlatforms?: DspPlatformId[];
  showDspLockup?: boolean;
  aspectRatio?: string;
  durationSeconds?: number;
  accentColor?: string;
  loading?: boolean;
  compactCardMode?: boolean;
  paused?: boolean;
  audioPlaying?: boolean;
  audioProgressPct?: number;
  audioTimeLabel?: string;
}

const MOTION_PRESET_LABELS: Record<MotionPreset, string> = {
  slow_push: "Slow Push",
  beat_pulse_cut: "Beat Pulse Cut",
  vinyl_spin_split: "Vinyl Spin Split",
  detail_macro_pan: "Macro Detail Pan",
  widescreen_glide: "Widescreen Glide",
};

function resolveMotionFrameClass(aspectRatio?: string, compact?: boolean): string {
  if (compact) return "w-full h-full";
  const ratio = String(aspectRatio || "9:16").trim();
  if (ratio === "9:16") return "aspect-[9/16] max-h-[380px] w-auto";
  if (ratio === "4:5") return "aspect-[4/5] max-h-[360px] w-auto";
  if (ratio === "16:9") return "aspect-[16/9] w-full max-w-md max-h-72";
  if (ratio === "3:4") return "aspect-[3/4] max-h-[360px] w-auto";
  return "aspect-square max-h-80 w-auto";
}

function resolveMotionAnimationClass(preset: MotionPreset, paused?: boolean): string {
  if (paused) return "";
  switch (preset) {
    case "beat_pulse_cut":
      return "kh-motion-beat-pulse";
    case "detail_macro_pan":
      return "kh-motion-macro-pan";
    case "widescreen_glide":
      return "kh-motion-widescreen-glide";
    case "vinyl_spin_split":
      return "kh-motion-slow-push";
    case "slow_push":
    default:
      return "kh-motion-slow-push";
  }
}

function formatMiniTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function MotionVectorLoopPreview({
  src,
  coverUrl,
  alt,
  deliverableKey,
  releaseTitle,
  artistName,
  ctaLabel,
  motionPreset = "slow_push",
  stageTheme,
  dspPlatforms,
  showDspLockup = true,
  aspectRatio = "9:16",
  durationSeconds = 8,
  accentColor = "#FF1E1E",
  loading = false,
  compactCardMode = false,
  paused = false,
  audioPlaying = false,
  audioProgressPct = 36,
  audioTimeLabel,
}: MotionVectorLoopPreviewProps) {
  const frameClass = resolveMotionFrameClass(aspectRatio, compactCardMode);
  const motionClass = resolveMotionAnimationClass(motionPreset, paused);
  const presetLabel = MOTION_PRESET_LABELS[motionPreset] || "Slow Push";
  const resolvedTheme: MotionStageTheme =
    stageTheme || resolveDefaultStageThemeForDeliverable(deliverableKey);
  const resolvedDsps =
    dspPlatforms && dspPlatforms.length > 0
      ? dspPlatforms
      : resolveDefaultDspPlatformsForDeliverable(deliverableKey);

  const artworkSrc = coverUrl || src || null;
  const backdropSrc = src || coverUrl || null;
  const cleanTitle = (releaseTitle || alt || "New Single").trim();
  const cleanArtist = (artistName || "Artist").trim();
  const cleanCta = (ctaLabel || "Stream Now").trim();
  const isLandscape = aspectRatio === "16:9";

  const topEqHeights = [26, 46, 70, 38, 86, 54, 96, 60, 40, 82, 50, 92, 62, 42, 76, 44, 28];
  const sideEqWidths = [34, 62, 92, 50, 100, 74, 44, 86, 56, 32];

  const renderVinylDisc = (sizeClass: string, peekAnimation = false) => (
    <div
      aria-hidden="true"
      className={`${sizeClass} relative shrink-0 ${peekAnimation && !paused ? "kh-vinyl-peek" : ""}`}
    >
      <div
        className={`w-full h-full rounded-full relative overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.85)] border border-white/15 ${
          paused ? "" : "kh-vinyl-spin"
        }`}
        style={{
          animationDuration: audioPlaying ? "3.2s" : "6.4s",
          background:
            "repeating-radial-gradient(circle at center, #09090c 0px, #09090c 2px, #191920 3px, #0d0d11 4.5px)",
        }}
      >
        {/* Specular conical vinyl highlight */}
        <div
          className="absolute inset-0 rounded-full opacity-35"
          style={{
            background:
              "conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.48) 38deg, transparent 82deg, transparent 180deg, rgba(255,255,255,0.34) 218deg, transparent 268deg)",
          }}
        />
        {/* Accent rim groove */}
        <div
          className="absolute inset-[14%] rounded-full border opacity-45"
          style={{ borderColor: accentColor }}
        />
        {/* Vinyl center label carrying the release artwork */}
        <div
          className="absolute inset-[31%] rounded-full overflow-hidden border-2 shadow-inner bg-[#141418]"
          style={{ borderColor: accentColor }}
        >
          {artworkSrc ? (
            <img
              src={artworkSrc}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background: `radial-gradient(circle, ${accentColor}, #111116)`,
              }}
            />
          )}
          <div className="absolute inset-[40%] rounded-full bg-[#08080A] border border-white/30" />
        </div>
      </div>
    </div>
  );

  const renderArtworkPlate = (plateClass: string) => (
    <div
      className={`relative overflow-hidden rounded-lg border border-white/25 bg-[#121216] shadow-[0_14px_34px_rgba(0,0,0,0.75)] ${plateClass}`}
    >
      {artworkSrc ? (
        <img
          src={artworkSrc}
          alt={cleanTitle}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover ${motionClass}`}
        />
      ) : (
        <div
          className={`w-full h-full flex items-center justify-center p-2 text-center bg-gradient-to-br from-[#191920] via-[#121217] to-[#260e14] ${motionClass}`}
        >
          <span className="font-['Space_Grotesk'] text-[11px] font-bold text-white/85 line-clamp-2">
            {cleanTitle}
          </span>
        </div>
      )}
      {!paused && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-8 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent kh-polywrap-sheen"
        />
      )}
    </div>
  );

  return (
    <div className={`w-full ${compactCardMode ? "h-full" : "flex flex-col items-center gap-2"}`}>
      <div
        className={`dark-surface-preserve relative ${frameClass} ${
          compactCardMode ? "rounded-xl" : "min-w-[188px] rounded-2xl shadow-2xl"
        } border border-white/15 bg-[#08080B] overflow-hidden flex items-center justify-center select-none`}
      >
        {loading && (
          <div className="absolute inset-0 bg-black/65 z-30 flex items-center justify-center">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-200">
              Updating motion frame…
            </span>
          </div>
        )}

        {/* 1. ATMOSPHERIC BLURRED COVER BACKDROP (Always grounded in actual release art) */}
        {backdropSrc ? (
          <img
            src={backdropSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover scale-125 blur-xl opacity-55 ${motionClass}`}
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 34%, ${accentColor}44 0%, #0d0d12 58%, #060608 100%)`,
            }}
          />
        )}

        {/* Contrast scrim & spotlight gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              resolvedTheme === "turntable_dark"
                ? "radial-gradient(circle at 50% 48%, rgba(16,16,20,0.28) 0%, rgba(7,7,10,0.92) 82%)"
                : resolvedTheme === "frequency_neon"
                ? `radial-gradient(circle at 50% 38%, ${accentColor}26 0%, rgba(7,8,12,0.88) 76%)`
                : `linear-gradient(180deg, rgba(8,8,11,0.58) 0%, rgba(8,8,11,0.25) 42%, rgba(8,8,11,0.92) 100%)`,
          }}
        />

        {/* Ambient floating luminous motes */}
        {!paused && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {[
              { left: "14%", top: "24%", delay: "0s" },
              { left: "82%", top: "20%", delay: "1.1s" },
              { left: "22%", top: "74%", delay: "2.2s" },
              { left: "78%", top: "68%", delay: "0.6s" },
            ].map((mote, i) => (
              <span
                key={i}
                className="absolute w-1 h-1 rounded-full kh-mote-float"
                style={{
                  left: mote.left,
                  top: mote.top,
                  animationDelay: mote.delay,
                  backgroundColor: i % 2 === 0 ? accentColor : "#F1EEE7",
                }}
              />
            ))}
          </div>
        )}

        {/* =================================================================
            STAGE THEME 1: VINYL SLEEVE SLIDE (Blurred Glow + Social Top + Spinning Record Peek + DSP Row)
            ================================================================= */}
        {resolvedTheme === "vinyl_sleeve" && (
          <div
            className={`relative z-10 w-full h-full flex flex-col justify-between ${
              compactCardMode ? "p-2.5" : "p-4"
            }`}
          >
            {/* Top Social Destination Bar + Floating Top Spectrum */}
            <div className="space-y-1.5">
              {!isLandscape && (
                <div className="flex items-center justify-between gap-1 text-white/85">
                  {SOCIAL_REEL_PLATFORMS.map((soc) => (
                    <span
                      key={soc}
                      className={`inline-flex items-center gap-1 font-semibold ${
                        compactCardMode ? "text-[7px]" : "text-[9px]"
                      }`}
                    >
                      <DspPlatformIcon
                        platform={soc}
                        className={compactCardMode ? "w-2.5 h-2.5" : "w-3 h-3"}
                      />
                      <span>
                        {soc === "tiktok" ? "TikTok" : soc === "instagram" ? "Reels" : "Shorts"}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {/* Top Horizontal Spectrum Rail */}
              <div
                aria-hidden="true"
                className={`flex items-end justify-center gap-[3px] ${
                  compactCardMode ? "h-4" : "h-6"
                }`}
              >
                {topEqHeights.map((h, i) => (
                  <span
                    key={i}
                    className={`w-[2.5px] rounded-full ${paused ? "" : "kh-motion-eq-bar"}`}
                    style={{
                      height: `${Math.max(22, h)}%`,
                      backgroundColor: i % 4 === 2 ? accentColor : "rgba(241,238,231,0.82)",
                      animationDelay: `${(i * 0.08).toFixed(2)}s`,
                      animationDuration: audioPlaying ? "0.62s" : "1.15s",
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Center Vinyl Sleeve + Emerging Spinning Disc */}
            <div className="flex items-center justify-center my-auto">
              <div
                className={`relative flex items-center justify-center ${
                  isLandscape ? "w-[68%] max-w-[230px]" : compactCardMode ? "w-[78%]" : "w-[82%]"
                }`}
              >
                {/* Peeking spinning vinyl disc behind right edge of cover */}
                <div className="absolute right-[2%] z-0 w-[60%] aspect-square flex items-center justify-center">
                  {renderVinylDisc("w-full h-full", true)}
                </div>
                {/* Foreground cover sleeve */}
                <div className="relative z-10 w-[64%] aspect-square -translate-x-[15%]">
                  {renderArtworkPlate("w-full h-full")}
                </div>
              </div>
            </div>

            {/* Title, Artist, CTA + Bottom DSP Logos */}
            <div className={`text-center ${compactCardMode ? "space-y-1" : "space-y-2"}`}>
              <div>
                <h4
                  className={`font-['Space_Grotesk'] font-extrabold text-white tracking-tight leading-none truncate drop-shadow ${
                    compactCardMode ? "text-xs" : "text-lg"
                  }`}
                >
                  {cleanTitle}
                </h4>
                <p
                  className={`font-medium text-white/80 truncate mt-0.5 ${
                    compactCardMode ? "text-[9px]" : "text-xs"
                  }`}
                >
                  {cleanArtist}
                </p>
              </div>

              {!compactCardMode && (
                <div
                  className="inline-flex items-center justify-center rounded-full px-3 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  {cleanCta}
                </div>
              )}

              {showDspLockup && (
                <DspPlatformStrip
                  platforms={resolvedDsps}
                  variant="inline"
                  accentColor={accentColor}
                  compact={compactCardMode}
                />
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            STAGE THEME 2: OBSIDIAN TURNTABLE (Editorial Top Title + Tilted Sleeve + Vinyl Orbit + Available On)
            ================================================================= */}
        {resolvedTheme === "turntable_dark" && (
          <div
            className={`relative z-10 w-full h-full flex flex-col justify-between ${
              compactCardMode ? "p-2.5" : "p-4"
            }`}
          >
            {/* Top Editorial Title Lockup */}
            <div className="text-center space-y-0.5 pt-0.5">
              <h4
                className={`font-['Space_Grotesk'] font-extrabold uppercase tracking-[0.06em] text-[#F1EEE7] leading-tight truncate ${
                  compactCardMode ? "text-[11px]" : "text-base"
                }`}
              >
                {cleanTitle}
              </h4>
              <p
                className={`font-mono uppercase tracking-[0.2em] text-zinc-400 truncate ${
                  compactCardMode ? "text-[7.5px]" : "text-[10px]"
                }`}
              >
                {cleanArtist}
              </p>
            </div>

            {/* Center Turntable Disc + Floating 3D-Tilted Album Jacket */}
            <div className="relative flex items-center justify-center my-auto">
              <div
                className={`relative flex items-center justify-center ${
                  isLandscape ? "w-[58%] max-w-[205px]" : compactCardMode ? "w-[80%]" : "w-[84%]"
                }`}
              >
                <div className="relative z-0 -translate-x-[16%] w-[60%] aspect-square">
                  {renderVinylDisc("w-full h-full", false)}
                </div>
                <div
                  className={`relative z-10 translate-x-[16%] w-[60%] aspect-square ${
                    paused ? "" : "kh-sleeve-tilt"
                  }`}
                >
                  {renderArtworkPlate("w-full h-full")}
                </div>
              </div>
            </div>

            {/* Footer: AVAILABLE ON + Monochrome/Crisp DSP Logos */}
            <div className={`text-center ${compactCardMode ? "space-y-1" : "space-y-1.5"}`}>
              <div className="flex items-center justify-center gap-2">
                <span className="h-px flex-1 bg-white/15" />
                <span
                  className={`font-mono uppercase tracking-[0.22em] text-zinc-400 whitespace-nowrap ${
                    compactCardMode ? "text-[6.5px]" : "text-[8.5px]"
                  }`}
                >
                  Available On
                </span>
                <span className="h-px flex-1 bg-white/15" />
              </div>
              {showDspLockup && (
                <DspPlatformStrip
                  platforms={resolvedDsps}
                  variant="inline"
                  monochrome={deliverableKey === "apple_music_motion_artwork"}
                  accentColor={accentColor}
                  compact={compactCardMode}
                />
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            STAGE THEME 3: FREQUENCY FRAME (Framed Cover + Radiating Left/Right EQ + Live Scrubber + DSP Tiles)
            ================================================================= */}
        {resolvedTheme === "frequency_neon" && (
          <div
            className={`relative z-10 w-full h-full flex flex-col justify-between ${
              compactCardMode ? "p-2.5" : "p-4"
            }`}
          >
            {/* Center Artwork Frame Flanked by Symmetrical Radiating Horizontal Spectrum Bars */}
            <div className="flex items-center justify-center gap-1.5 my-auto pt-1">
              {/* Left Radiating Equalizer */}
              <div
                aria-hidden="true"
                className={`flex flex-col justify-center gap-[3px] ${
                  compactCardMode ? "w-5" : "w-8"
                }`}
              >
                {sideEqWidths.map((wPct, i) => (
                  <div key={i} className="flex justify-end">
                    <span
                      className={`h-[2px] rounded-full ${paused ? "" : "kh-side-eq-left"}`}
                      style={{
                        width: `${wPct}%`,
                        backgroundColor: i % 3 === 1 ? "#F1EEE7" : accentColor,
                        animationDelay: `${(i * 0.09).toFixed(2)}s`,
                        animationDuration: audioPlaying ? "0.55s" : "1.05s",
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Framed Cover Plate */}
              <div
                className={`relative p-1 rounded-lg border ${
                  isLandscape
                    ? "w-24 h-24"
                    : compactCardMode
                    ? "w-[50%] aspect-square"
                    : "w-[56%] aspect-square"
                }`}
                style={{
                  borderColor: `${accentColor}99`,
                  boxShadow: `0 0 24px -6px ${accentColor}88`,
                }}
              >
                {renderArtworkPlate("w-full h-full")}
              </div>

              {/* Right Radiating Equalizer */}
              <div
                aria-hidden="true"
                className={`flex flex-col justify-center gap-[3px] ${
                  compactCardMode ? "w-5" : "w-8"
                }`}
              >
                {sideEqWidths.map((wPct, i) => (
                  <div key={i} className="flex justify-start">
                    <span
                      className={`h-[2px] rounded-full ${paused ? "" : "kh-side-eq-right"}`}
                      style={{
                        width: `${wPct}%`,
                        backgroundColor: i % 3 === 1 ? "#F1EEE7" : accentColor,
                        animationDelay: `${((sideEqWidths.length - i) * 0.09).toFixed(2)}s`,
                        animationDuration: audioPlaying ? "0.55s" : "1.05s",
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Artist Capsule + Luminous Track Title + Playback Scrubber */}
            <div className={`text-center ${compactCardMode ? "space-y-1" : "space-y-2"}`}>
              <div className="inline-flex items-center justify-center rounded-full border border-white/25 bg-black/55 px-2.5 py-0.5 max-w-full">
                <span
                  className={`font-mono font-semibold text-white/90 truncate ${
                    compactCardMode ? "text-[7px]" : "text-[9px]"
                  }`}
                >
                  {cleanArtist}
                </span>
              </div>

              <h4
                className={`font-['Space_Grotesk'] font-extrabold text-white leading-none truncate ${
                  compactCardMode ? "text-xs" : "text-lg"
                }`}
                style={{
                  textShadow: `0 0 18px ${accentColor}AA`,
                }}
              >
                {cleanTitle}
              </h4>

              {/* Animated Playback Scrubber Bar */}
              <div className="flex items-center gap-1.5 px-1">
                <span
                  className={`font-mono text-zinc-400 tabular-nums shrink-0 ${
                    compactCardMode ? "text-[6.5px]" : "text-[8.5px]"
                  }`}
                >
                  {audioTimeLabel || "00:08"}
                </span>
                <div className="relative flex-1 h-1 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.max(8, audioProgressPct))}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                </div>
                <span
                  className={`font-mono text-zinc-400 tabular-nums shrink-0 ${
                    compactCardMode ? "text-[6.5px]" : "text-[8.5px]"
                  }`}
                >
                  {formatMiniTime(durationSeconds)}
                </span>
              </div>

              {showDspLockup && (
                <div className="space-y-1 pt-0.5">
                  <p
                    className={`font-mono font-bold uppercase tracking-[0.2em] ${
                      compactCardMode ? "text-[6.5px]" : "text-[8.5px]"
                    }`}
                    style={{ color: accentColor }}
                  >
                    Available
                  </p>
                  <DspPlatformStrip
                    platforms={resolvedDsps}
                    variant="tiles"
                    accentColor={accentColor}
                    compact={compactCardMode}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            STAGE THEME 4: SPATIAL PRISM CANVAS (Spotify Canvas & Apple Spatial Living Cover)
            ================================================================= */}
        {resolvedTheme === "spatial_prism" && (
          <div
            className={`relative z-10 w-full h-full flex flex-col justify-between ${
              compactCardMode ? "p-2.5" : "p-4"
            }`}
          >
            {/* Subtle Spatial DSP Mark Top Row */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/65 px-2 py-0.5">
                <DspPlatformIcon
                  platform={resolvedDsps[0] || "spotify"}
                  className={compactCardMode ? "w-2.5 h-2.5" : "w-3 h-3"}
                />
                <span
                  className={`font-mono font-bold uppercase tracking-wider text-white/90 ${
                    compactCardMode ? "text-[7px]" : "text-[8.5px]"
                  }`}
                >
                  {deliverableKey === "spotify_canvas_vertical_loop"
                    ? "Canvas 8s"
                    : deliverableKey === "apple_music_motion_artwork"
                    ? "Spatial Motion"
                    : "Living Cover"}
                </span>
              </div>
              <span
                className={`font-mono font-bold uppercase tracking-wider text-white/60 tabular-nums ${
                  compactCardMode ? "text-[7px]" : "text-[8.5px]"
                }`}
              >
                {durationSeconds}s Loop
              </span>
            </div>

            {/* Center Orbiting Spatial Rings + 3D Tilted Living Artwork Sleeve */}
            <div className="relative flex items-center justify-center my-auto">
              <svg
                aria-hidden="true"
                viewBox="0 0 200 200"
                className="pointer-events-none absolute w-[92%] h-[92%] opacity-65"
              >
                <circle
                  cx="100"
                  cy="100"
                  r="86"
                  fill="none"
                  stroke={accentColor}
                  strokeOpacity="0.65"
                  strokeWidth="1.5"
                  strokeDasharray="16 10"
                  className={paused ? "" : "kh-vec-orbit"}
                />
                <circle
                  cx="100"
                  cy="100"
                  r="72"
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1"
                  strokeDasharray="6 12"
                />
              </svg>

              <div
                className={`relative z-10 ${
                  isLandscape
                    ? "w-28 h-28"
                    : compactCardMode
                    ? "w-[58%] aspect-square"
                    : "w-[66%] aspect-square"
                } ${paused ? "" : "kh-sleeve-tilt"}`}
              >
                {renderArtworkPlate("w-full h-full")}
              </div>
            </div>

            {/* Bottom Living HUD & Equalizer Wave */}
            <div className="space-y-1.5">
              <div className="flex items-end justify-center gap-[3px] h-4" aria-hidden="true">
                {topEqHeights.slice(0, 12).map((h, i) => (
                  <span
                    key={i}
                    className={`w-[3px] rounded-full ${paused ? "" : "kh-motion-eq-bar"}`}
                    style={{
                      height: `${Math.max(25, h)}%`,
                      backgroundColor: i % 3 === 0 ? accentColor : "rgba(241,238,231,0.78)",
                      animationDelay: `${(i * 0.1).toFixed(2)}s`,
                      animationDuration: audioPlaying ? "0.6s" : "1.1s",
                    }}
                  />
                ))}
              </div>
              {showDspLockup && (
                <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-1.5">
                  <span
                    className={`font-semibold text-white/90 truncate ${
                      compactCardMode ? "text-[8px]" : "text-[10px]"
                    }`}
                  >
                    {cleanTitle} · {cleanArtist}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {resolvedDsps.slice(0, 3).map((p) => (
                      <DspPlatformIcon
                        key={p}
                        platform={p}
                        className={compactCardMode ? "w-2.5 h-2.5" : "w-3 h-3"}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            STAGE THEME 0: VECTOR HUD (Signature Blueprint · Dual Orbits · Radar Sweep · Oscilloscope)
            ================================================================= */}
        {resolvedTheme === "vector_hud" && (
          <div
            className={`relative z-10 w-full h-full flex flex-col justify-between overflow-hidden ${
              compactCardMode ? "p-2.5" : "p-4"
            }`}
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(226,232,240,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(226,232,240,0.08) 1px, transparent 1px)",
              backgroundSize: compactCardMode ? "18px 18px" : "24px 24px",
            }}
          >
            {/* Dark blueprint vignette */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 44%, ${accentColor}26 0%, rgba(7,9,15,0.68) 62%, rgba(7,9,15,0.92) 100%)`,
              }}
            />

            {/* Animated vertical scanline beam */}
            {!paused && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1/3 kh-vec-scan"
                style={{
                  background: `linear-gradient(to bottom, transparent 0%, ${accentColor}22 72%, ${accentColor}88 99%, transparent 100%)`,
                }}
              />
            )}

            {/* Corner registration reticle brackets */}
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-1.5 w-[calc(100%-12px)] h-[calc(100%-12px)] opacity-80"
            >
              <path d="M0,10 L0,0 L10,0" fill="none" stroke={accentColor} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
              <path d="M90,0 L100,0 L100,10" fill="none" stroke={accentColor} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
              <path d="M0,90 L0,100 L10,100" fill="none" stroke={accentColor} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
              <path d="M90,100 L100,100 L100,90" fill="none" stroke={accentColor} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            </svg>

            {/* Top Blueprint Rail */}
            <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/15 pb-1">
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${paused ? "" : "animate-pulse"}`}
                  style={{ backgroundColor: accentColor }}
                />
                <span
                  className={`font-mono font-bold uppercase tracking-[0.14em] text-white truncate ${
                    compactCardMode ? "text-[6.5px]" : "text-[8.5px]"
                  }`}
                >
                  {deliverableKey === "vb_spotify_canvas_hud"
                    ? "CANVAS // 08S"
                    : deliverableKey === "vb_apple_spatial_vector"
                    ? "SPATIAL // VECTOR"
                    : deliverableKey === "vb_visualizer_oscilloscope"
                    ? "OSC // LIVE"
                    : deliverableKey === "vb_tiktok_kinetic_loop"
                    ? "KINETIC // 9:16"
                    : deliverableKey === "vb_youtube_waveform_banner"
                    ? "WAVEFORM // 16:9"
                    : "KH // VECTOR HUD"}
                </span>
              </div>
              <span
                className={`font-mono font-bold uppercase tracking-wider text-white/60 tabular-nums shrink-0 ${
                  compactCardMode ? "text-[6.5px]" : "text-[8px]"
                }`}
              >
                {durationSeconds}S
              </span>
            </div>

            {/* Centerpiece: Radar Sweep + Dual Counter-Rotating Orbital Rings + Artwork */}
            <div className="relative z-10 flex items-center justify-center my-auto py-1">
              {/* Conic Radar Sweep behind orbital frame */}
              {!paused && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute rounded-full opacity-55 kh-vec-radar-sweep ${
                    isLandscape ? "h-[148px] w-[148px]" : compactCardMode ? "w-[86%] aspect-square" : "w-[88%] aspect-square"
                  }`}
                  style={{
                    background: `conic-gradient(from 0deg, ${accentColor}55 0deg, ${accentColor}12 42deg, transparent 78deg, transparent 360deg)`,
                    animationDuration: audioPlaying ? "3.2s" : "5.8s",
                  }}
                />
              )}

              {/* Dual Counter-Rotating SVG Schematic Reticles */}
              <svg
                aria-hidden="true"
                viewBox="0 0 220 220"
                className={`pointer-events-none absolute ${
                  isLandscape ? "w-44 h-44" : "w-[96%] h-[96%]"
                }`}
              >
                {/* Breathing outer pulse ring */}
                <circle
                  cx="110"
                  cy="110"
                  r="102"
                  fill="none"
                  stroke={accentColor}
                  strokeOpacity="0.32"
                  strokeWidth="1"
                  className={paused ? "" : "kh-vec-ring-breathe"}
                />
                {/* Outer clockwise dashed reticle */}
                <g className={paused ? "" : "kh-vec-orbit"} style={{ animationDuration: audioPlaying ? "10s" : "18s" }}>
                  <circle
                    cx="110"
                    cy="110"
                    r="94"
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="1.25"
                    strokeDasharray="18 10 4 10"
                  />
                  {[0, 90, 180, 270].map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    const x1 = 110 + Math.cos(rad) * 86;
                    const y1 = 110 + Math.sin(rad) * 86;
                    const x2 = 110 + Math.cos(rad) * 101;
                    const y2 = 110 + Math.sin(rad) * 101;
                    return (
                      <line
                        key={deg}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={accentColor}
                        strokeWidth="2.4"
                      />
                    );
                  })}
                </g>
                {/* Inner counter-rotating accent arc */}
                <g className={paused ? "" : "kh-vec-orbit-reverse"} style={{ animationDuration: audioPlaying ? "7s" : "13s" }}>
                  <circle
                    cx="110"
                    cy="110"
                    r="82"
                    fill="none"
                    stroke={accentColor}
                    strokeOpacity="0.88"
                    strokeWidth="2"
                    strokeDasharray="46 28 14 28"
                  />
                  <circle cx="192" cy="110" r="3.5" fill="#FFFFFF" />
                  <circle cx="28" cy="110" r="3" fill={accentColor} />
                </g>
                {/* Static crosshair axis lines */}
                <line x1="6" y1="110" x2="28" y2="110" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                <line x1="192" y1="110" x2="214" y2="110" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                <line x1="110" y1="6" x2="110" y2="28" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                <line x1="110" y1="192" x2="110" y2="214" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
              </svg>

              {/* Center Sleeve + Optional Vinyl Peek */}
              <div
                className={`relative z-10 flex items-center justify-center ${
                  isLandscape ? "w-28 h-28" : compactCardMode ? "w-[56%] aspect-square" : "w-[62%] aspect-square"
                } ${paused ? "" : "kh-sleeve-tilt"}`}
              >
                <div
                  className="absolute -inset-1.5 rounded-xl border opacity-60"
                  style={{ borderColor: accentColor }}
                  aria-hidden="true"
                />
                {renderArtworkPlate("w-full h-full")}
              </div>
            </div>

            {/* Bottom Oscilloscope Waveform + Mirrored EQ + Timecode Scrubber */}
            <div className={`relative z-10 ${compactCardMode ? "space-y-1" : "space-y-1.5"}`}>
              {/* Flowing Oscilloscope SVG Line */}
              <svg
                aria-hidden="true"
                viewBox="0 0 240 24"
                preserveAspectRatio="none"
                className={`w-full ${compactCardMode ? "h-3" : "h-4"} overflow-visible`}
              >
                <path
                  d="M0,12 Q15,2 30,12 T60,12 T90,12 T120,12 T150,12 T180,12 T210,12 T240,12"
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1.2"
                />
                <path
                  d="M0,12 L18,12 L26,4 L34,20 L42,8 L50,16 L58,12 L78,12 L86,3 L94,21 L102,6 L110,18 L118,12 L140,12 L148,5 L156,19 L164,7 L172,17 L180,12 L202,12 L210,4 L218,20 L226,12 L240,12"
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="1.8"
                  strokeDasharray="60 12"
                  className={paused ? "" : "kh-vec-dash-flow"}
                  style={{ animationDuration: audioPlaying ? "1.6s" : "3.2s" }}
                />
              </svg>

              {/* Mirrored High-Energy EQ Bars */}
              <div className="flex items-center justify-between gap-[2px] h-3.5" aria-hidden="true">
                {topEqHeights.map((eqH, i) => (
                  <span
                    key={i}
                    className={`flex-1 rounded-full ${paused ? "" : "kh-vec-eq-spike"}`}
                    style={{
                      height: `${Math.max(26, eqH)}%`,
                      backgroundColor: i % 4 === 0 ? "#FFFFFF" : accentColor,
                      animationDelay: `${(i * 0.065).toFixed(3)}s`,
                      animationDuration: audioPlaying ? "0.55s" : "0.95s",
                    }}
                  />
                ))}
              </div>

              {/* Release Title + Scrubber Bar */}
              <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-white/15">
                <div className="min-w-0">
                  <p
                    className={`font-['Space_Grotesk'] font-extrabold uppercase tracking-tight text-white truncate leading-tight ${
                      compactCardMode ? "text-[9px]" : "text-xs"
                    }`}
                  >
                    {cleanTitle}
                  </p>
                  {!compactCardMode && (
                    <p className="font-mono text-[8.5px] uppercase tracking-wider text-white/60 truncate">
                      {cleanArtist} · {cleanCta}
                    </p>
                  )}
                </div>
                <span
                  className={`font-mono font-bold tabular-nums shrink-0 ${
                    compactCardMode ? "text-[6.5px]" : "text-[8.5px]"
                  }`}
                  style={{ color: accentColor }}
                >
                  {audioTimeLabel || "00:08"} / {formatMiniTime(durationSeconds)}
                </span>
              </div>

              <div className="relative h-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${Math.min(100, Math.max(12, audioProgressPct))}%`,
                    backgroundColor: accentColor,
                  }}
                />
              </div>

              {showDspLockup && !compactCardMode && (
                <div className="flex items-center justify-end gap-1.5 pt-0.5">
                  {resolvedDsps.slice(0, 4).map((p) => (
                    <DspPlatformIcon key={p} platform={p} className="w-3 h-3" />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Top-left live motion badge (Modal only so grid cards stay ultra crisp) */}
        {!compactCardMode && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-black/75 px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-white tabular-nums">
            <span
              className={`h-1.5 w-1.5 rounded-full ${paused ? "" : "animate-pulse"}`}
              style={{ backgroundColor: accentColor }}
            />
            <span>{audioPlaying ? "Audio Live" : `Motion · ${durationSeconds}s`}</span>
          </div>
        )}
      </div>

      {!compactCardMode && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-mono text-zinc-400 tabular-nums">
          <Film className="w-3 h-3 text-purple-300" />
          <span>
            Live Animated Stage ({MOTION_STAGE_THEMES.find((t) => t.id === resolvedTheme)?.label} · {presetLabel} · {aspectRatio})
          </span>
        </div>
      )}
    </div>
  );
}
