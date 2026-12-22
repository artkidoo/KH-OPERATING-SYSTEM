import React from "react";
import { Film } from "lucide-react";
import { MotionPreset } from "../../types";

interface MotionVectorLoopPreviewProps {
  src?: string | null;
  alt: string;
  motionPreset?: MotionPreset;
  aspectRatio?: string;
  durationSeconds?: number;
  accentColor?: string;
  loading?: boolean;
}

const MOTION_PRESET_LABELS: Record<MotionPreset, string> = {
  slow_push: "Slow Push",
  beat_pulse_cut: "Beat Pulse Cut",
  vinyl_spin_split: "Vinyl Spin Split",
  detail_macro_pan: "Macro Detail Pan",
  widescreen_glide: "Widescreen Glide",
};

function resolveMotionFrameClass(aspectRatio?: string): string {
  const ratio = String(aspectRatio || "9:16").trim();
  if (ratio === "9:16") return "aspect-[9/16] max-h-80 w-auto";
  if (ratio === "4:5") return "aspect-[4/5] max-h-80 w-auto";
  if (ratio === "16:9") return "aspect-[16/9] w-full max-w-md max-h-72";
  if (ratio === "3:4") return "aspect-[3/4] max-h-80 w-auto";
  return "aspect-square max-h-80 w-auto";
}

function resolveMotionAnimationClass(preset: MotionPreset): string {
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

export function MotionVectorLoopPreview({
  src,
  alt,
  motionPreset = "slow_push",
  aspectRatio = "9:16",
  durationSeconds = 8,
  accentColor = "#FF1E1E",
  loading = false,
}: MotionVectorLoopPreviewProps) {
  const frameClass = resolveMotionFrameClass(aspectRatio);
  const motionClass = resolveMotionAnimationClass(motionPreset);
  const presetLabel = MOTION_PRESET_LABELS[motionPreset] || "Slow Push";
  const eqHeights = [14, 24, 18, 28, 20, 30, 16, 26, 22, 15, 25, 19];

  return (
    <div className="w-full flex flex-col items-center gap-2">
      <div
        className={`relative ${frameClass} min-w-[168px] rounded-xl border border-zinc-800 bg-[#0B0B0E] overflow-hidden flex items-center justify-center shadow-xl`}
      >
        {loading && (
          <div className="absolute inset-0 bg-black/60 z-20 flex items-center justify-center">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-200">
              Updating motion frame…
            </span>
          </div>
        )}

        {/* Base Artwork Animated by Motion Preset */}
        {src ? (
          <img
            src={src}
            alt={alt}
            className={`w-full h-full object-cover ${motionClass}`}
          />
        ) : (
          <div className={`w-full h-full bg-gradient-to-br from-[#141418] via-[#18181f] to-[#260d14] ${motionClass}`} />
        )}

        {/* Subtle Dark Vignette for Vector Readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/45"
        />

        {/* Organized Animated SVG Vector Loop Overlay Matched to Motion Preset */}
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          fill="none"
          className="pointer-events-none absolute inset-0 w-full h-full"
        >
          {/* Outer corner reticle marks */}
          <path
            d="M16 32 V16 H32 M208 16 H224 V32 M16 208 V224 H32 M208 224 H224 V208"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />

          {motionPreset === "vinyl_spin_split" && (
            <g className="kh-vec-orbit" style={{ transformOrigin: "120px 112px" }}>
              <circle
                cx="120"
                cy="112"
                r="62"
                stroke={accentColor}
                strokeOpacity="0.6"
                strokeWidth="1.5"
                strokeDasharray="14 8"
              />
              <circle
                cx="120"
                cy="112"
                r="44"
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1"
                strokeDasharray="6 10"
              />
            </g>
          )}

          {motionPreset === "beat_pulse_cut" && (
            <g>
              <circle
                cx="120"
                cy="112"
                r="52"
                stroke={accentColor}
                strokeWidth="1.8"
                className="kh-vec-layer-pulse"
              />
              <circle
                cx="120"
                cy="112"
                r="70"
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1"
                strokeDasharray="8 6"
                className="kh-vec-orbit"
              />
            </g>
          )}

          {motionPreset === "detail_macro_pan" && (
            <g>
              <path
                d="M44 112 H196"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <path
                d="M52 178 C84 152, 114 176, 146 146 C164 130, 178 148, 192 136"
                stroke={accentColor}
                strokeWidth="2"
                strokeLinecap="round"
                pathLength={180}
                className="kh-vec-draw"
              />
            </g>
          )}

          {motionPreset === "widescreen_glide" && (
            <g>
              <rect
                x="24"
                y="186"
                width="192"
                height="2"
                rx="1"
                fill="rgba(255,255,255,0.22)"
              />
              <g className="kh-vec-playhead">
                <rect x="24" y="180" width="6" height="14" rx="2" fill={accentColor} />
              </g>
            </g>
          )}

          {motionPreset === "slow_push" && (
            <g>
              <circle
                cx="120"
                cy="112"
                r="58"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1"
                strokeDasharray="10 6"
                className="kh-vec-orbit"
              />
              <path
                d="M48 168 C82 146, 118 166, 152 148 C168 140, 182 148, 194 142"
                stroke={accentColor}
                strokeWidth="1.6"
                strokeLinecap="round"
                pathLength={180}
                className="kh-vec-draw"
              />
            </g>
          )}

          {/* Animated Audio Vector Waveform Bars (seamless staggered loop) */}
          <g transform="translate(54, 196)">
            {eqHeights.map((h, i) => (
              <rect
                key={i}
                x={i * 11}
                y={22 - h * 0.65}
                width="5"
                height={h * 0.65}
                rx="2.5"
                fill={i % 3 === 0 ? accentColor : "rgba(244,239,230,0.8)"}
                className="kh-motion-eq-bar"
                style={{
                  animationDelay: `${(i * 0.11).toFixed(2)}s`,
                }}
              />
            ))}
          </g>
        </svg>

        {/* Top-left motion loop badge */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-black/75 px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-white tabular-nums">
          <span
            className="h-1.5 w-1.5 rounded-full animate-pulse"
            style={{ backgroundColor: accentColor }}
          />
          <span>Motion Loop · {durationSeconds}s</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-mono text-zinc-400 tabular-nums">
        <Film className="w-3 h-3 text-purple-300" />
        <span>
          Live Vector Loop Preview ({presetLabel} · {aspectRatio}) — Render Motion MP4 below to export video file
        </span>
      </div>
    </div>
  );
}
