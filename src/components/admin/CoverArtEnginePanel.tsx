import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  Layers,
  Loader2,
  Palette,
  PenTool,
  RotateCcw,
  Send,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import {
  COVER_ART_ENGINE_STYLES,
  type CoverArtEngineStyle,
  type CoverGenreFilter,
  type CoverMediumFilter,
} from "../../data/coverArtEngineStyles";
import { UNIFIED_CREATIVE_IDENTITY_STYLES } from "../../utils/creativeIdentityScale";
import { AdminReferenceLibraryPanel } from "./AdminReferenceLibraryPanel";

export interface CoverArtEnginePanelProps {
  onOpenWorkQueue?: () => void;
  onOpenCreativeIdentity?: () => void;
  onNotify?: (message: string, type?: "success" | "error" | "info") => void;
}

export type CoverTextureFinish =
  | "clean"
  | "film-35mm"
  | "vinyl-wear"
  | "bristol-paper"
  | "risograph-dots"
  | "vhs-chrome"
  | "jewel-case"
  | "wheatpaste-zine"
  | "metallic-foil";

export type CoverTextureIntensity = "subtle" | "medium" | "heavy";

export type CoverInkMode = "natural" | "pen-crosshatch" | "ink-monochrome";

const INK_MODES: Array<{
  id: CoverInkMode;
  label: string;
  note: string;
}> = [
  {
    id: "natural",
    label: "Full Color Ink",
    note: "Full pigment washes over hand-inked linework & matte print stock",
  },
  {
    id: "pen-crosshatch",
    label: "Pen Crosshatch",
    note: "Adds 45° nib-pen crosshatching and sharpens dark ink contours",
  },
  {
    id: "ink-monochrome",
    label: "India Ink B&W",
    note: "Pure black-and-white fountain pen drawing proof on rag paper",
  },
];

const TEXTURE_FINISHES: Array<{
  id: CoverTextureFinish;
  label: string;
  note: string;
}> = [
  { id: "film-35mm", label: "35mm Grain", note: "Dual silver-halide film grain, dust & warm corner halation" },
  { id: "vinyl-wear", label: "Vinyl Sleeve", note: "12-inch LP ring-wear, groove scuffs & aged sleeve patina" },
  { id: "bristol-paper", label: "Bristol Paper", note: "Cold-press cotton tooth, rag fibers & rich ink depth" },
  { id: "risograph-dots", label: "Halftone Press", note: "CMYK rotated Ben-Day dot screen & offset press grit" },
  { id: "vhs-chrome", label: "VHS Chrome", note: "CRT scanlines, RGB chromatic edge split & tape tracking" },
  { id: "jewel-case", label: "CD Jewel Case", note: "Fluted polycarbonate spine tray & diagonal specular glare" },
  { id: "wheatpaste-zine", label: "Wheatpaste Zine", note: "Quad-fold street poster creases, wrinkles & Xerox grain" },
  { id: "metallic-foil", label: "Metallic Foil", note: "Brushed silver-gold foil sheen & embossed rim gleam" },
  { id: "clean", label: "Clean Digital", note: "Unfiltered razor digital master" },
];

const TEXTURE_INTENSITIES: Array<{
  id: CoverTextureIntensity;
  label: string;
  multiplier: number;
}> = [
  { id: "subtle", label: "Subtle", multiplier: 0.58 },
  { id: "medium", label: "Studio", multiplier: 1.0 },
  { id: "heavy", label: "Heavy", multiplier: 1.48 },
];

interface AdminArtistWorkspaceSummary {
  id: string;
  name: string;
  artistName: string;
  genre: string;
  effectiveTier?: "free" | "pro" | "premier";
  releases: Array<{
    id: string;
    title: string;
    releaseType: string;
    releaseDate: string;
    status: string;
  }>;
}

const MEDIUM_FILTERS: Array<{ id: CoverMediumFilter; label: string }> = [
  { id: "cartoon", label: "Illustrated Presets" },
  { id: "all", label: "All (Incl. Archived)" },
  { id: "photo-composite", label: "Archived Photo-Composite" },
];

const GENRE_FILTERS: Array<{ id: CoverGenreFilter; label: string }> = [
  { id: "all", label: "All Genres" },
  { id: "afrobeats", label: "Afrobeats" },
  { id: "rnb-soul", label: "R&B / Soul" },
  { id: "hip-hop", label: "Hip-Hop" },
];

function getArtistMonogram(artist: string): string {
  const words = artist
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "KH";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || "K"}${words[1][0] || "H"}`.toUpperCase();
}

const ParentalAdvisoryBadge: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 220 138"
    role="img"
    aria-label="Parental Advisory Explicit Content"
    className={`select-none shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
      compact ? "w-[58px] h-[36px]" : "w-[86px] h-[54px]"
    }`}
  >
    {/* Distressed dark ink splatter backing */}
    <path
      d="M22 14 L58 11 L96 15 L142 10 L186 14 L201 18 L198 42 L205 64 L199 88 L203 116 L174 119 L170 129 L166 119 L136 121 L133 132 L129 120 L94 122 L90 130 L86 121 L48 122 L44 131 L40 120 L18 117 L21 90 L14 66 L20 40 Z"
      fill="#060608"
      fillOpacity="0.94"
    />
    {/* Subtle edge ink splatters */}
    <circle cx="11" cy="54" r="2.6" fill="#060608" />
    <circle cx="210" cy="48" r="2.4" fill="#060608" />
    <circle cx="14" cy="96" r="2.1" fill="#060608" />
    <circle cx="208" cy="94" r="2.2" fill="#060608" />
    <circle cx="26" cy="18" r="2.2" fill="#FFFFFF" fillOpacity="0.72" />
    <circle cx="192" cy="19" r="1.8" fill="#FFFFFF" fillOpacity="0.75" />
    <circle cx="12" cy="60" r="2.1" fill="#FFFFFF" fillOpacity="0.85" />
    <circle cx="212" cy="56" r="2.3" fill="#FFFFFF" fillOpacity="0.85" />
    <circle cx="18" cy="98" r="1.8" fill="#FFFFFF" fillOpacity="0.75" />
    <circle cx="202" cy="103" r="1.9" fill="#FFFFFF" fillOpacity="0.7" />
    <circle cx="72" cy="11" r="1.7" fill="#FFFFFF" fillOpacity="0.65" />
    <circle cx="148" cy="12" r="1.6" fill="#FFFFFF" fillOpacity="0.65" />

    {/* Top white PARENTAL */}
    <text
      x="110"
      y="34"
      textAnchor="middle"
      fill="#FFFFFF"
      fontFamily="'Anton', 'Impact', 'Arial Black', sans-serif"
      fontWeight="900"
      fontSize="21"
      letterSpacing="4.5"
      textLength="156"
      lengthAdjust="spacingAndGlyphs"
    >
      PARENTAL
    </text>

    {/* Center ragged paint-splashed white brush banner */}
    <path
      d="M14 44 L36 41 L64 43 L92 39 L126 43 L164 40 L198 43 L207 49 L203 63 L209 73 L203 85 L178 88 L174 96 L170 88 L138 89 L134 94 L130 89 L96 89 L92 97 L88 89 L52 90 L46 96 L42 89 L15 86 L11 71 L16 58 Z"
      fill="#FFFFFF"
    />
    {/* Small white ink drips under banner */}
    <rect x="64" y="88" width="3" height="8" rx="1.5" fill="#FFFFFF" />
    <rect x="115" y="88" width="2.5" height="9" rx="1.2" fill="#FFFFFF" />
    <rect x="155" y="88" width="3" height="7" rx="1.5" fill="#FFFFFF" />

    {/* Bold black ADVISORY inside white brush banner */}
    <text
      x="110"
      y="79"
      textAnchor="middle"
      fill="#09090B"
      fontFamily="'Anton', 'Impact', 'Arial Black', sans-serif"
      fontWeight="900"
      fontSize="40"
      textLength="168"
      lengthAdjust="spacingAndGlyphs"
    >
      ADVISORY
    </text>
    {/* Grunge distress flecks across banner */}
    <path
      d="M34 42 L36 52 M78 40 L79 49 M146 41 L145 50 M184 42 L183 51 M55 81 L54 89 M108 82 L109 89 M166 80 L165 89"
      stroke="#060608"
      strokeWidth="1.6"
      strokeLinecap="round"
      opacity="0.7"
    />
    <path
      d="M44 69 L50 67 M94 74 L98 73 M138 66 L143 68 M174 75 L179 73"
      stroke="#FFFFFF"
      strokeWidth="1.4"
      strokeLinecap="round"
      opacity="0.75"
    />

    {/* Bottom white EXPLICIT CONTENT */}
    <text
      x="110"
      y="112"
      textAnchor="middle"
      fill="#FFFFFF"
      fontFamily="'Anton', 'Impact', 'Arial Black', sans-serif"
      fontWeight="900"
      fontSize="16.5"
      textLength="164"
      lengthAdjust="spacingAndGlyphs"
    >
      EXPLICIT CONTENT
    </text>
    {/* Ink drip streaks at bottom */}
    <rect x="44" y="114" width="2.8" height="11" rx="1.4" fill="#FFFFFF" fillOpacity="0.88" />
    <rect x="78" y="114" width="2.4" height="8" rx="1.2" fill="#FFFFFF" fillOpacity="0.8" />
    <rect x="114" y="114" width="2.8" height="13" rx="1.4" fill="#FFFFFF" fillOpacity="0.9" />
    <rect x="148" y="114" width="2.4" height="9" rx="1.2" fill="#FFFFFF" fillOpacity="0.8" />
    <rect x="174" y="114" width="2.6" height="10" rx="1.3" fill="#FFFFFF" fillOpacity="0.85" />
  </svg>
);

const DspOutNowStrip: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <div className={`flex flex-col items-center ${compact ? "gap-0.5" : "gap-1"}`}>
    <span
      className={`font-['Space_Grotesk'] font-bold tracking-[0.22em] text-white drop-shadow ${
        compact ? "text-[10px]" : "text-sm"
      }`}
    >
      OUT NOW
    </span>
    <div
      className={`flex items-center justify-center gap-2 text-white/85 font-mono uppercase tracking-wider ${
        compact ? "text-[6px]" : "text-[8.5px]"
      }`}
    >
      <span>Spotify</span>
      <span>·</span>
      <span>Apple</span>
      <span>·</span>
      <span>Boomplay</span>
      <span>·</span>
      <span>Audiomack</span>
    </div>
  </div>
);

const TextureFinishOverlay: React.FC<{
  finish: CoverTextureFinish;
  intensity: CoverTextureIntensity;
  inkMode: CoverInkMode;
  monogram: string;
  showSleeveMarks: boolean;
  compact?: boolean;
}> = ({ finish, intensity, inkMode, monogram, showSleeveMarks, compact }) => {
  const uid = useId().replace(/[^a-z0-9]/gi, "");
  const mult =
    intensity === "subtle" ? 0.58 : intensity === "heavy" ? 1.48 : 1.0;
  const hasEffects = finish !== "clean" || inkMode !== "natural";

  return (
    <>
      {hasEffects && (
        <div
          className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 400 400"
            className="w-full h-full"
            preserveAspectRatio="none"
          >
            <defs>
              {/* Dual-frequency film / paper grain */}
              <filter id={`grain-${uid}`} x="0%" y="0%" width="100%" height="100%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency={
                    finish === "bristol-paper"
                      ? "1.15"
                      : finish === "wheatpaste-zine"
                        ? "0.85"
                        : "0.72"
                  }
                  numOctaves="3"
                  seed="17"
                  result="noise"
                />
                <feColorMatrix type="saturate" values="0" in="noise" result="mono" />
                <feComponentTransfer in="mono" result="contrastNoise">
                  <feFuncA
                    type="linear"
                    slope={String(
                      Number(
                        (
                          (finish === "film-35mm"
                            ? 0.44
                            : finish === "bristol-paper"
                              ? 0.48
                              : finish === "wheatpaste-zine"
                                ? 0.52
                                : 0.32) * mult
                        ).toFixed(2)
                      )
                    )}
                  />
                </feComponentTransfer>
              </filter>

              {/* Offset CMYK Ben-Day dual halftone screen */}
              <pattern
                id={`riso-cyan-${uid}`}
                width="6.5"
                height="6.5"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(18)"
              >
                <circle cx="2" cy="2" r="1.25" fill="#22D3EE" fillOpacity={String(Math.min(0.42, 0.24 * mult))} />
                <circle cx="5.2" cy="5.2" r="0.95" fill="#000000" fillOpacity={String(Math.min(0.48, 0.28 * mult))} />
              </pattern>
              <pattern
                id={`riso-magenta-${uid}`}
                width="7.5"
                height="7.5"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-15)"
              >
                <circle cx="3" cy="3" r="1.15" fill="#FB7185" fillOpacity={String(Math.min(0.36, 0.2 * mult))} />
                <circle cx="6" cy="6" r="0.85" fill="#FFFFFF" fillOpacity={String(Math.min(0.32, 0.18 * mult))} />
              </pattern>

              {/* Bristol cotton rag cross-weave + microscopic fibers */}
              <pattern
                id={`bristol-${uid}`}
                width="18"
                height="18"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 6 H18 M6 0 V18"
                  stroke="#FEF3C7"
                  strokeOpacity={String(Math.min(0.28, 0.15 * mult))}
                  strokeWidth="0.65"
                />
                <path
                  d="M2 14 Q7 11 13 15 M11 3 Q14 7 16 5"
                  stroke="#000000"
                  strokeOpacity={String(Math.min(0.22, 0.12 * mult))}
                  strokeWidth="0.55"
                  fill="none"
                />
              </pattern>

              {/* VHS CRT scanline lattice */}
              <pattern
                id={`vhs-scan-${uid}`}
                width="4"
                height="4"
                patternUnits="userSpaceOnUse"
              >
                <rect width="4" height="1.5" fill="#000000" fillOpacity={String(Math.min(0.55, 0.34 * mult))} />
                <rect y="2" width="4" height="0.8" fill="#FFFFFF" fillOpacity={String(Math.min(0.16, 0.08 * mult))} />
              </pattern>

              {/* CD jewel-case fluted transparent left tray spine */}
              <pattern
                id={`jewel-ribs-${uid}`}
                width="4"
                height="20"
                patternUnits="userSpaceOnUse"
              >
                <rect x="0" y="0" width="1.8" height="20" fill="#FFFFFF" fillOpacity={String(Math.min(0.42, 0.24 * mult))} />
                <rect x="2" y="0" width="1.6" height="20" fill="#000000" fillOpacity={String(Math.min(0.45, 0.26 * mult))} />
              </pattern>

              {/* Brushed metallic foil micro-lines */}
              <pattern
                id={`foil-brush-${uid}`}
                width="32"
                height="4"
                patternUnits="userSpaceOnUse"
              >
                <line x1="0" y1="1" x2="24" y2="1" stroke="#FFFFFF" strokeOpacity={String(Math.min(0.24, 0.13 * mult))} strokeWidth="0.5" />
                <line x1="8" y1="3" x2="32" y2="3" stroke="#FDE68A" strokeOpacity={String(Math.min(0.2, 0.11 * mult))} strokeWidth="0.5" />
              </pattern>

              {/* Hand-inked 45° & -45° fountain-pen crosshatch lines */}
              <pattern
                id={`pen-hatch-${uid}`}
                width="9"
                height="9"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(38)"
              >
                <line
                  x1="0"
                  y1="2.2"
                  x2="9"
                  y2="2.2"
                  stroke="#09090B"
                  strokeOpacity={inkMode === "ink-monochrome" ? "0.24" : "0.14"}
                  strokeWidth="0.65"
                />
                <line
                  x1="3"
                  y1="0"
                  x2="3"
                  y2="9"
                  stroke="#09090B"
                  strokeOpacity={inkMode === "ink-monochrome" ? "0.15" : "0.08"}
                  strokeWidth="0.5"
                />
              </pattern>

              {/* Gradients */}
              <radialGradient id={`ringwear-${uid}`} cx="50%" cy="50%" r="52%">
                <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="76%" stopColor="#F5EFE6" stopOpacity={String(Math.min(0.32, 0.18 * mult))} />
                <stop offset="86%" stopColor="#FFFFFF" stopOpacity={String(Math.min(0.44, 0.28 * mult))} />
                <stop offset="93%" stopColor="#E5D9C3" stopOpacity={String(Math.min(0.28, 0.16 * mult))} />
                <stop offset="97%" stopColor="#000000" stopOpacity={String(Math.min(0.45, 0.28 * mult))} />
                <stop offset="100%" stopColor="#000000" stopOpacity={String(Math.min(0.65, 0.45 * mult))} />
              </radialGradient>

              <radialGradient id={`halation-${uid}`} cx="84%" cy="14%" r="58%">
                <stop offset="0%" stopColor="#FB923C" stopOpacity={String(Math.min(0.46, 0.28 * mult))} />
                <stop offset="45%" stopColor="#EF4444" stopOpacity={String(Math.min(0.22, 0.12 * mult))} />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
              </radialGradient>

              <linearGradient id={`jewel-glare-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="32%" stopColor="#FFFFFF" stopOpacity={String(Math.min(0.34, 0.22 * mult))} />
                <stop offset="42%" stopColor="#FFFFFF" stopOpacity={String(Math.min(0.12, 0.06 * mult))} />
                <stop offset="68%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>

              <linearGradient id={`foil-sheen-${uid}`} x1="0%" y1="15%" x2="100%" y2="85%">
                <stop offset="0%" stopColor="#E2E8F0" stopOpacity={String(Math.min(0.36, 0.2 * mult))} />
                <stop offset="28%" stopColor="#FDE047" stopOpacity={String(Math.min(0.26, 0.14 * mult))} />
                <stop offset="52%" stopColor="#FFFFFF" stopOpacity={String(Math.min(0.44, 0.26 * mult))} />
                <stop offset="76%" stopColor="#38BDF8" stopOpacity={String(Math.min(0.24, 0.13 * mult))} />
                <stop offset="100%" stopColor="#C084FC" stopOpacity={String(Math.min(0.28, 0.16 * mult))} />
              </linearGradient>
            </defs>

            {/* Base organic grain pass for tactile finishes */}
            {(finish === "film-35mm" ||
              finish === "bristol-paper" ||
              finish === "vinyl-wear" ||
              finish === "wheatpaste-zine") && (
              <rect
                width="400"
                height="400"
                filter={`url(#grain-${uid})`}
                style={{ mixBlendMode: "overlay" }}
              />
            )}

            {/* 35MM FILM GRAIN + EMULSION DUST + CORNER HALATION */}
            {finish === "film-35mm" && (
              <>
                <rect width="400" height="400" fill={`url(#halation-${uid})`} style={{ mixBlendMode: "screen" }} />
                <g stroke="#FFFFFF" strokeOpacity={String(Math.min(0.5, 0.28 * mult))} strokeLinecap="round">
                  <path d="M58 92 L66 101" strokeWidth="0.7" />
                  <path d="M312 248 L307 262" strokeWidth="0.6" />
                  <circle cx="118" cy="304" r="0.9" fill="#FFFFFF" stroke="none" />
                  <circle cx="278" cy="76" r="0.8" fill="#FDE68A" stroke="none" />
                  <circle cx="84" cy="184" r="0.65" fill="#FFFFFF" stroke="none" />
                </g>
                <rect
                  width="400"
                  height="400"
                  fill="none"
                  stroke={`rgba(0,0,0,${Math.min(0.62, 0.44 * mult).toFixed(2)})`}
                  strokeWidth="20"
                />
              </>
            )}

            {/* VINYL SLEEVE RING WEAR + SCUFFS */}
            {finish === "vinyl-wear" && (
              <>
                <circle cx="200" cy="200" r="196" fill={`url(#ringwear-${uid})`} style={{ mixBlendMode: "screen" }} />
                <circle
                  cx="200"
                  cy="200"
                  r="176"
                  fill="none"
                  stroke="#F5EFE6"
                  strokeOpacity={String(Math.min(0.45, 0.26 * mult))}
                  strokeWidth="3"
                  strokeDasharray="24 7 5 9"
                />
                <circle
                  cx="200"
                  cy="200"
                  r="164"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity={String(Math.min(0.26, 0.14 * mult))}
                  strokeWidth="1.4"
                  strokeDasharray="10 14 2 8"
                />
                <path
                  d="M28 340 L110 388 M320 14 L388 74 M14 58 L72 16"
                  stroke="#F5EFE6"
                  strokeOpacity={String(Math.min(0.32, 0.18 * mult))}
                  strokeWidth="1.3"
                />
                <rect
                  x="2"
                  y="2"
                  width="396"
                  height="396"
                  fill="none"
                  stroke="#F5EFE6"
                  strokeOpacity={String(Math.min(0.46, 0.28 * mult))}
                  strokeWidth="5"
                />
              </>
            )}

            {/* BRISTOL ILLUSTRATION PAPER */}
            {finish === "bristol-paper" && (
              <>
                <rect
                  width="400"
                  height="400"
                  fill="#FBF5E8"
                  fillOpacity={String(Math.min(0.2, 0.1 * mult))}
                  style={{ mixBlendMode: "soft-light" }}
                />
                <rect width="400" height="400" fill={`url(#bristol-${uid})`} style={{ mixBlendMode: "overlay" }} />
                <rect
                  width="400"
                  height="400"
                  fill="none"
                  stroke={`rgba(41,30,18,${Math.min(0.35, 0.2 * mult).toFixed(2)})`}
                  strokeWidth="14"
                />
              </>
            )}

            {/* OFFSET HALFTONE BEN-DAY PRESS */}
            {finish === "risograph-dots" && (
              <>
                <rect width="400" height="400" fill={`url(#riso-cyan-${uid})`} style={{ mixBlendMode: "overlay" }} />
                <rect width="400" height="400" fill={`url(#riso-magenta-${uid})`} style={{ mixBlendMode: "screen" }} />
                <rect
                  width="400"
                  height="400"
                  filter={`url(#grain-${uid})`}
                  opacity="0.45"
                  style={{ mixBlendMode: "soft-light" }}
                />
              </>
            )}

            {/* VHS CHROME SCANLINES + RGB EDGE SPLIT */}
            {finish === "vhs-chrome" && (
              <>
                <rect width="400" height="400" fill={`url(#vhs-scan-${uid})`} />
                <rect
                  x="0"
                  y="328"
                  width="400"
                  height="16"
                  fill="#FFFFFF"
                  fillOpacity={String(Math.min(0.22, 0.12 * mult))}
                  style={{ mixBlendMode: "screen" }}
                />
                <rect
                  x="0"
                  y="0"
                  width="6"
                  height="400"
                  fill="#06B6D4"
                  fillOpacity={String(Math.min(0.45, 0.25 * mult))}
                  style={{ mixBlendMode: "screen" }}
                />
                <rect
                  x="394"
                  y="0"
                  width="6"
                  height="400"
                  fill="#EF4444"
                  fillOpacity={String(Math.min(0.45, 0.25 * mult))}
                  style={{ mixBlendMode: "screen" }}
                />
              </>
            )}

            {/* CD JEWEL CASE SPINE + GLOSS GLARE */}
            {finish === "jewel-case" && (
              <>
                <rect x="0" y="0" width="28" height="400" fill={`url(#jewel-ribs-${uid})`} />
                <line x1="28" y1="0" x2="28" y2="400" stroke="#FFFFFF" strokeOpacity="0.42" strokeWidth="1.2" />
                <line x1="29.5" y1="0" x2="29.5" y2="400" stroke="#000000" strokeOpacity="0.55" strokeWidth="1" />
                <polygon
                  points="28,0 285,0 140,400 28,400"
                  fill={`url(#jewel-glare-${uid})`}
                  style={{ mixBlendMode: "screen" }}
                />
                <rect x="31" y="4" width="365" height="392" fill="none" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1.5" />
              </>
            )}

            {/* WHEATPASTE POSTER QUAD-FOLD CREASES */}
            {finish === "wheatpaste-zine" && (
              <>
                {/* Horizontal & vertical fold crease highlights + shadows */}
                <line x1="0" y1="200" x2="400" y2="200" stroke="#000000" strokeOpacity={String(Math.min(0.55, 0.34 * mult))} strokeWidth="2.5" />
                <line x1="0" y1="202" x2="400" y2="202" stroke="#FFFFFF" strokeOpacity={String(Math.min(0.45, 0.28 * mult))} strokeWidth="1.4" />
                <line x1="200" y1="0" x2="200" y2="400" stroke="#000000" strokeOpacity={String(Math.min(0.55, 0.34 * mult))} strokeWidth="2.5" />
                <line x1="202" y1="0" x2="202" y2="400" stroke="#FFFFFF" strokeOpacity={String(Math.min(0.45, 0.28 * mult))} strokeWidth="1.4" />
                <path
                  d="M0 78 Q120 96 400 62 M40 400 Q175 265 360 0"
                  stroke="#FFFFFF"
                  strokeOpacity={String(Math.min(0.28, 0.16 * mult))}
                  strokeWidth="1.2"
                  fill="none"
                />
              </>
            )}

            {/* METALLIC FOIL IRIDESCENT SWEEP */}
            {finish === "metallic-foil" && (
              <>
                <rect
                  width="400"
                  height="400"
                  fill={`url(#foil-sheen-${uid})`}
                  style={{ mixBlendMode: "screen" }}
                />
                <rect
                  width="400"
                  height="400"
                  fill={`url(#foil-brush-${uid})`}
                  style={{ mixBlendMode: "overlay" }}
                />
                <rect
                  x="6"
                  y="6"
                  width="388"
                  height="388"
                  fill="none"
                  stroke="#FDE68A"
                  strokeOpacity={String(Math.min(0.5, 0.28 * mult))}
                  strokeWidth="2"
                />
              </>
            )}

            {/* PEN-AND-INK CROSSHATCH DRAWING OVERLAY */}
            {inkMode !== "natural" && (
              <rect
                width="400"
                height="400"
                fill={`url(#pen-hatch-${uid})`}
                style={{ mixBlendMode: "multiply" }}
              />
            )}
          </svg>
        </div>
      )}

      {showSleeveMarks && (
        <div className="pointer-events-none absolute inset-0 z-20">
          {/* Perimeter hairlines + editorial corner registration marks */}
          <div className="absolute inset-2 border border-white/15" />
          <div className="absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t border-l border-white/55" />
          <div className="absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t border-r border-white/55" />
          <div className="absolute bottom-1.5 left-1.5 w-2.5 h-2.5 border-b border-l border-white/55" />
          <div className="absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b border-r border-white/55" />
          {/* Bespoke Artist Monogram Seal */}
          <div
            className={`absolute top-2.5 right-2.5 rounded-full border border-white/45 bg-black/55 backdrop-blur-[2px] flex items-center justify-center font-mono font-bold text-white/90 ${
              compact ? "w-5 h-5 text-[7px]" : "w-7 h-7 text-[9px]"
            }`}
            title="Artist Release Seal"
          >
            {monogram}
          </div>
        </div>
      )}
    </>
  );
};

interface CoverArtworkFrameProps {
  styleDef: CoverArtEngineStyle;
  title: string;
  artist: string;
  credit: string;
  showOverlay: boolean;
  showAdvisory: boolean;
  showOutNow: boolean;
  textureFinish: CoverTextureFinish;
  textureIntensity: CoverTextureIntensity;
  inkMode: CoverInkMode;
  showSleeveMarks: boolean;
  size?: "card" | "modal";
}

const CoverArtworkFrame: React.FC<CoverArtworkFrameProps> = ({
  styleDef,
  title,
  artist,
  credit,
  showOverlay,
  showAdvisory,
  showOutNow,
  textureFinish,
  textureIntensity,
  inkMode,
  showSleeveMarks,
  size = "card",
}) => {
  const isModal = size === "modal";
  const effTitle = title.trim() || styleDef.defaultTitle;
  const effArtist = artist.trim() || styleDef.defaultArtist;
  const effCredit = credit.trim() || styleDef.defaultCredit;
  const monogram = getArtistMonogram(effArtist);
  const needsEdgeCrop = styleDef.id === "cartoon-trio-haze";
  const imgFilter =
    inkMode === "ink-monochrome"
      ? "grayscale(100%) contrast(1.42) brightness(1.06)"
      : inkMode === "pen-crosshatch"
        ? "contrast(1.12) saturate(0.88)"
        : undefined;

  return (
    <div className="relative aspect-square w-full overflow-hidden bg-[#0B0B0E] select-none">
      <img
        src={styleDef.imageUrl}
        alt={styleDef.name}
        referrerPolicy="no-referrer"
        style={imgFilter ? { filter: imgFilter } : undefined}
        className={`w-full h-full object-cover transition-transform duration-500 ${
          needsEdgeCrop ? "scale-[1.09] group-hover:scale-[1.12]" : "group-hover:scale-[1.03]"
        }`}
        loading="lazy"
      />
      <TextureFinishOverlay
        finish={textureFinish}
        intensity={textureIntensity}
        inkMode={inkMode}
        monogram={monogram}
        showSleeveMarks={showSleeveMarks}
        compact={!isModal}
      />

      {showOverlay && (
        <>
          {/* GOLDEN AURA */}
          {styleDef.layout === "golden-script-bottom" && (
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 flex flex-col justify-between p-3 sm:p-4 text-center">
              <span className={`font-mono uppercase tracking-[0.26em] text-amber-100/80 ${isModal ? "text-[10px]" : "text-[7px]"}`}>
                {effCredit}
              </span>
              <div className="flex flex-col items-center gap-1 pb-1">
                <div
                  className={`font-['Great_Vibes'] text-amber-300 leading-none ${
                    isModal ? "text-7xl" : "text-4xl sm:text-5xl"
                  }`}
                  style={{
                    textShadow: "0 2px 16px rgba(245,158,11,0.7), 0 4px 24px rgba(0,0,0,0.85)",
                  }}
                >
                  {effTitle}
                </div>
                <span className={`font-mono uppercase tracking-[0.3em] text-amber-100/90 ${isModal ? "text-xs" : "text-[8px]"}`}>
                  BY {effArtist}
                </span>
                {showOutNow && (
                  <div className={`mt-1 flex items-center gap-2.5 text-amber-200/80 font-mono ${isModal ? "text-[10px]" : "text-[7px]"}`}>
                    <span>⇄</span>
                    <span>⏮</span>
                    <span className="border border-amber-200/70 rounded-full px-1.5">▶</span>
                    <span>⏭</span>
                    <span>↻</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CRIMSON MOTION VERTICAL */}
          {styleDef.layout === "crimson-vertical-left" && (
            <div className="absolute inset-0 border-[10px] border-black/95 flex items-center justify-between">
              <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-transparent to-black/25 pointer-events-none" />
              <div className="absolute top-3 left-3 font-mono uppercase tracking-[0.22em] text-white/85 z-10 text-[7px] sm:text-[8px]">
                {effArtist}
              </div>
              <div
                className={`relative z-10 font-['Anton'] uppercase tracking-wide text-white/95 leading-none origin-center -rotate-90 whitespace-nowrap ${
                  isModal ? "text-7xl -ml-14" : "text-4xl -ml-8"
                }`}
                style={{ textShadow: "0 4px 20px rgba(0,0,0,0.7)" }}
              >
                {effTitle}
              </div>
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 text-center">
                <div className={`font-mono uppercase tracking-[0.28em] text-white/90 ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effCredit}
                </div>
              </div>
              {showAdvisory && (
                <div className="absolute bottom-2.5 right-2.5 z-10">
                  <ParentalAdvisoryBadge compact={!isModal} />
                </div>
              )}
            </div>
          )}

          {/* PAPER GRAIN GRAYSCALE */}
          {styleDef.layout === "paper-script-condensed" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="space-y-1.5 pt-1">
                <div className={`font-mono uppercase tracking-[0.32em] text-zinc-700/80 ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {effCredit}
                </div>
                <div className={`font-['Great_Vibes'] text-zinc-900 leading-none ${isModal ? "text-4xl" : "text-2xl"}`}>
                  {effArtist}
                </div>
                <div className={`font-['Anton'] uppercase tracking-tight text-zinc-950 leading-[0.9] ${isModal ? "text-6xl" : "text-3xl sm:text-4xl"}`}>
                  {effTitle}
                </div>
              </div>
              <div className="flex items-end justify-between w-full">
                <span className={`font-mono uppercase tracking-wider text-zinc-700 ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {showOutNow ? "OUT NOW" : "SINGLE"}
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* SUNSET FIRE-SKY HERO */}
          {styleDef.layout === "sunset-wordmark-top" && (
            <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/75 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-2 sm:pt-4">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.06em] text-white leading-none ${
                    isModal ? "text-7xl" : "text-4xl sm:text-5xl"
                  }`}
                  style={{ textShadow: "0 6px 24px rgba(124,45,18,0.55)" }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.36em] text-amber-100/95 mt-1 ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effCredit}
                </div>
              </div>
              <div className="flex flex-col items-center gap-1.5 pb-1">
                <div className={`font-['Space_Grotesk'] font-bold uppercase tracking-[0.3em] text-white ${isModal ? "text-xs" : "text-[8px]"}`}>
                  {effArtist}
                </div>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* CLEAN STUDIO FLAT-LAY & RED ACCENTS */}
          {styleDef.layout === "flatlay-red-script" && (
            <div className="absolute inset-0 p-3 sm:p-4 flex flex-col justify-between">
              <div className="flex justify-end">
                <span className={`font-mono uppercase tracking-[0.2em] text-zinc-600 ${isModal ? "text-[9px]" : "text-[6.5px]"}`}>
                  {effCredit}
                </span>
              </div>
              <div className="flex justify-center -mt-4 pl-10">
                <div
                  className={`font-['Great_Vibes'] text-[#DC2626] -rotate-6 leading-none ${
                    isModal ? "text-7xl" : "text-4xl sm:text-5xl"
                  }`}
                  style={{ textShadow: "0 3px 10px rgba(220,38,38,0.22)" }}
                >
                  {effTitle}
                </div>
              </div>
              <div className="flex items-end justify-between">
                {showAdvisory ? <ParentalAdvisoryBadge compact={!isModal} /> : <span />}
                <span className={`font-['Anton'] uppercase tracking-wider text-zinc-900 bg-white/80 backdrop-blur-[2px] px-2 py-0.5 rounded-sm ${isModal ? "text-base" : "text-[10px]"}`}>
                  {effArtist}
                </span>
              </div>
            </div>
          )}

          {/* ARCHITECTURAL SET & SPLIT-TYPE POP */}
          {styleDef.layout === "architectural-split-pop" && (
            <div className="absolute inset-0 p-3 sm:p-4 flex flex-col justify-between">
              <div className="text-center pt-1">
                <div
                  className={`font-['Cormorant_Garamond'] font-bold tracking-tight text-[#EA580C] leading-[0.82] ${
                    isModal ? "text-7xl" : "text-4xl sm:text-[42px]"
                  }`}
                >
                  {effTitle}
                </div>
                <div className="flex items-center justify-between px-1 mt-1.5">
                  <span className={`font-mono uppercase tracking-wider text-zinc-700 ${isModal ? "text-[9px]" : "text-[6.5px]"}`}>
                    {effCredit}
                  </span>
                  <span className={`font-['Great_Vibes'] text-zinc-900 ${isModal ? "text-3xl" : "text-lg"}`}>
                    {effArtist}
                  </span>
                </div>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* DOUBLE-EXPOSURE POSTER CARD */}
          {styleDef.layout === "double-exposure-card" && (
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-[17%]">
              <div className={`font-['Great_Vibes'] text-zinc-900 leading-none ${isModal ? "text-5xl" : "text-2xl sm:text-3xl"}`}>
                {effTitle}
              </div>
              <div className={`font-mono uppercase tracking-[0.28em] text-zinc-600 mt-0.5 ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                {effArtist}
              </div>
            </div>
          )}

          {/* SKY COMPOSITE & FOREGROUND BOTANICALS */}
          {styleDef.layout === "sky-condensed-back" && (
            <div className="absolute inset-0 bg-gradient-to-b from-slate-900/20 via-transparent to-black/60 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-2">
                <div className={`font-['Great_Vibes'] text-white leading-none ${isModal ? "text-4xl" : "text-2xl"}`} style={{ textShadow: "0 2px 10px rgba(0,0,0,0.4)" }}>
                  {effArtist}
                </div>
                <div
                  className={`font-['Anton'] uppercase tracking-tight text-slate-900/80 leading-[0.86] mix-blend-multiply ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.24em] text-white/85 mt-1 ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {effCredit}
                </div>
              </div>
              <div className="flex justify-center">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* GOSPEL CINEMATIC STORY */}
          {styleDef.layout === "gospel-script-corner" && (
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent flex flex-col justify-end items-end p-3.5 sm:p-5 text-right">
              <span className={`font-mono uppercase tracking-[0.28em] text-white/90 ${isModal ? "text-[10px]" : "text-[7px]"}`}>
                {effArtist}
              </span>
              <div
                className={`font-['Great_Vibes'] text-white leading-[0.88] ${
                  isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                }`}
                style={{ textShadow: "0 4px 18px rgba(0,0,0,0.75)" }}
              >
                {effTitle}
              </div>
              {showOutNow && (
                <span className={`font-mono uppercase tracking-[0.2em] text-emerald-200 mt-1 ${isModal ? "text-[9px]" : "text-[6.5px]"}`}>
                  {effCredit}
                </span>
              )}
            </div>
          )}

          {/* LUSH FLORAL MAGENTA STUDIO GLOW */}
          {styleDef.layout === "magenta-halo-script" && (
            <div className="absolute inset-0 bg-gradient-to-b from-fuchsia-950/35 via-transparent to-black/70 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-2">
                <div
                  className={`font-['Great_Vibes'] text-white/95 leading-none ${
                    isModal ? "text-7xl" : "text-4xl sm:text-5xl"
                  }`}
                  style={{ textShadow: "0 4px 24px rgba(131,24,67,0.75)" }}
                >
                  {effTitle}
                </div>
              </div>
              <div className="space-y-1">
                <div className={`font-['Space_Grotesk'] font-bold uppercase tracking-[0.34em] text-white ${isModal ? "text-xs" : "text-[8px]"}`}>
                  {effArtist}
                </div>
                {showOutNow && <DspOutNowStrip compact={!isModal} />}
              </div>
            </div>
          )}

          {/* ── CARTOON & ILLUSTRATED COVER OVERLAYS ── */}

          {/* 1. 1930s RUBBER-HOSE MASCOT */}
          {styleDef.layout === "cartoon-vintage-banner" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-0.5 space-y-0.5">
                <div className={`font-mono uppercase tracking-[0.28em] text-[#9A3412] font-bold ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist} · {effCredit}
                </div>
                <div
                  className={`font-['Anton'] uppercase tracking-wide text-zinc-950 leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{ textShadow: "3px 3px 0 rgba(194,65,12,0.45)" }}
                >
                  {effTitle}
                </div>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 2. INK STREET MASCOT LINE ART */}
          {styleDef.layout === "cartoon-vinyl-minimal" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="space-y-0.5 pt-0.5">
                <div className={`font-mono uppercase tracking-[0.26em] text-zinc-900 font-bold ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist} · {effCredit}
                </div>
                <div
                  className={`font-['Anton'] uppercase tracking-[0.12em] text-zinc-950 leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{ textShadow: "2.5px 2.5px 0 rgba(251,146,60,0.65)" }}
                >
                  {effTitle}
                </div>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 3. 90s OVA INK ANIME LINE ART */}
          {styleDef.layout === "cartoon-anime-neon" && (
            <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/25 via-transparent to-black/50 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-1.5 space-y-1">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.12em] text-[#FEF3C7] leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow: "3px 3px 0 #1E1B4B, -1px -1px 0 #1E1B4B",
                  }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.26em] text-amber-100 font-bold ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist} · {effCredit}
                </div>
              </div>
              <div className="flex items-end justify-between">
                {showOutNow ? <DspOutNowStrip compact={!isModal} /> : <span />}
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 4. POP-COMIC & BEN-DAY BURST */}
          {styleDef.layout === "cartoon-comic-burst" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`inline-block -rotate-3 bg-white border-[3px] border-black px-2.5 py-1 shadow-[4px_4px_0_#000]`}
                >
                  <div className={`font-['Anton'] uppercase tracking-wide text-black leading-none ${isModal ? "text-4xl" : "text-xl sm:text-2xl"}`}>
                    {effTitle}
                  </div>
                  <div className={`font-mono uppercase font-bold text-[#EC4899] leading-tight ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                    {effArtist}
                  </div>
                </div>
                <span className={`font-mono font-bold uppercase bg-black text-[#FACC15] px-1.5 py-0.5 border border-black ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {effCredit}
                </span>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 5. RAW SUMI INK GRIME PORTRAIT */}
          {styleDef.layout === "cartoon-grime-obsidian" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-1 space-y-1">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.06em] text-[#F5F5F4] leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{ textShadow: "3px 3px 0 #09090B, 5px 5px 0 #84CC16" }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.3em] text-lime-300 font-bold ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist}
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`font-mono uppercase tracking-[0.22em] text-white/80 ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {effCredit}
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 6. ACOUSTIC STORYBOOK PEN & INK (cream top margin above framed room art) */}
          {styleDef.layout === "cartoon-clay-cozy" && (
            <div className="absolute inset-0 flex flex-col justify-between px-3.5 py-2.5 sm:px-5 sm:py-3.5 text-center">
              <div className="pt-0.5 space-y-0.5">
                <div
                  className={`font-['Cormorant_Garamond'] italic font-bold text-zinc-950 leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{ textShadow: "1.5px 1.5px 0 rgba(180,83,9,0.22)" }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase font-bold tracking-[0.28em] text-[#9A3412] ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist}
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`font-mono uppercase tracking-[0.2em] text-[#F5F0E6] bg-black/65 px-1.5 py-0.5 ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {effCredit}
                </span>
                {showOutNow && <span className={`font-mono font-bold text-amber-200 bg-black/65 px-1.5 py-0.5 ${isModal ? "text-[9px]" : "text-[6px]"}`}>OUT NOW</span>}
              </div>
            </div>
          )}

          {/* 7. COMIC SKETCHBOOK CHARACTER (clean inked comic header box on cream paper) */}
          {styleDef.layout === "cartoon-chibi-bubble" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-1.5 sm:pt-2 space-y-0.5">
                <div
                  className={`font-['Anton'] uppercase tracking-wide text-zinc-950 leading-none ${
                    isModal ? "text-5xl" : "text-2xl sm:text-3xl"
                  }`}
                >
                  {effTitle}
                </div>
                <div className={`font-mono font-bold uppercase tracking-[0.24em] text-[#E11D48] ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist}
                </div>
              </div>
              <div className="flex justify-center">
                <span className={`font-mono uppercase tracking-[0.2em] text-zinc-900 bg-white/85 border border-zinc-900/20 px-2 py-0.5 font-bold ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {effCredit}
                </span>
              </div>
            </div>
          )}

          {/* 8. PSYCHEDELIC MELTING VINYL */}
          {styleDef.layout === "cartoon-psychedelic-arch" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-1 space-y-0.5">
                <div
                  className={`font-['Cormorant_Garamond'] font-bold uppercase tracking-[0.14em] text-[#FEF3C7] leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{ textShadow: "0 3px 16px rgba(49,46,129,0.85), 2px 2px 0 rgba(236,72,153,0.75)" }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.3em] text-amber-200 ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist}
                </div>
              </div>
              <div className="flex justify-center">
                <span className={`font-mono uppercase tracking-[0.22em] text-white bg-black/50 px-2 py-0.5 rounded-sm ${isModal ? "text-[9px]" : "text-[6px]"}`}>
                  {effCredit}
                </span>
              </div>
            </div>
          )}

          {/* 9. UNDERGROUND ZINE DOODLE INK */}
          {styleDef.layout === "cartoon-zine-stamp" && (
            <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-6 text-center">
              <div className="pt-1 space-y-0.5">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.08em] text-zinc-950 leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{ textShadow: "2px 2px 0 rgba(239,68,68,0.85)" }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase font-bold tracking-[0.26em] text-[#DC2626] ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist} · {effCredit}
                </div>
              </div>
              <div className="flex justify-end pr-2 pb-1">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 10. COZY LO-FI RAINY STUDIO */}
          {styleDef.layout === "cartoon-lofi-window" && (
            <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/30 via-transparent to-black/35 flex flex-col justify-between p-3.5 sm:p-5">
              <div className="space-y-0.5">
                <div
                  className={`font-['Cormorant_Garamond'] italic font-semibold text-amber-50 leading-none ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{ textShadow: "0 3px 16px rgba(30,27,75,0.8)" }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.3em] text-violet-100/90 ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist} · {effCredit}
                </div>
              </div>
              <div className="flex justify-end">
                {showOutNow && <span className={`font-mono uppercase tracking-[0.24em] text-amber-200 ${isModal ? "text-[9px]" : "text-[6px]"}`}>OUT NOW</span>}
              </div>
            </div>
          )}

          {/* 11. SESSION TRIO WARM HAZE CARICATURE */}
          {styleDef.layout === "cartoon-trio-marquee" && (
            <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/65 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="flex items-center justify-between gap-2 pt-0.5 pr-7">
                <span className={`font-mono uppercase tracking-[0.2em] text-amber-100/90 font-bold ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                  {effArtist}
                </span>
                <span className={`font-mono uppercase tracking-[0.2em] text-red-200/85 ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                  {effCredit}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <div className="flex-1 text-center">
                  <div
                    className={`font-['Anton'] uppercase tracking-[0.06em] text-[#FEF08A] leading-[0.88] ${
                      isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                    }`}
                    style={{
                      textShadow:
                        "3px 3px 0 #09090B, -1px -1px 0 #09090B, 1px -1px 0 #09090B, -1px 1px 0 #09090B",
                    }}
                  >
                    {effTitle}
                  </div>
                </div>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 12. BIOHAZARD NEON STUDIO DRIP */}
          {styleDef.layout === "cartoon-biohazard-warning" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between gap-2 pr-6">
                <div
                  className={`font-['Anton'] uppercase tracking-tight text-[#FACC15] leading-[0.84] ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow: "3px 3px 0 #09090B, -1px -1px 0 #09090B",
                  }}
                >
                  {effTitle}
                </div>
                <div className="text-right leading-tight pt-0.5">
                  <div className={`font-['Anton'] uppercase tracking-wide text-[#FEF08A] ${isModal ? "text-xl" : "text-xs"}`} style={{ textShadow: "1.5px 1.5px 0 #09090B" }}>
                    {effArtist}
                  </div>
                  <div className={`font-mono uppercase text-lime-300 font-bold ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                    {effCredit}
                  </div>
                </div>
              </div>
              <div className="flex justify-start">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 13. FISH-EYE ALLEY STOMP COMIC */}
          {styleDef.layout === "cartoon-fisheye-stencil" && (
            <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-transparent flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-0.5 space-y-0.5">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.06em] text-[#F97316] leading-[0.86] ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow: "3px 3px 0 #09090B, -1px -1px 0 #09090B, 0 0 14px rgba(249,115,22,0.45)",
                  }}
                >
                  {effTitle}
                </div>
                <div className="flex items-center justify-center gap-2">
                  <span className={`font-mono uppercase tracking-[0.22em] text-cyan-200 font-bold ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                    {effArtist} · {effCredit}
                  </span>
                </div>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 14. PRIVATE JET & SUPERCAR FLEX */}
          {styleDef.layout === "cartoon-jet-sky-block" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex flex-col items-start gap-1 pr-8">
                <span className={`inline-block bg-black text-white font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-sm ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                  {effArtist}
                </span>
                <div
                  className={`font-['Anton'] uppercase tracking-wide text-[#FACC15] -rotate-3 leading-[0.88] ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow: "3px 3px 0 #09090B, -1.5px -1.5px 0 #09090B, 1.5px -1.5px 0 #09090B",
                  }}
                >
                  {effTitle}
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`font-mono uppercase tracking-[0.2em] text-white bg-black/60 px-1.5 py-0.5 rounded-sm ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                  {effCredit}
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 15. CELESTIAL PEN-AND-INK ETCHING (open cream header band above framed etching) */}
          {styleDef.layout === "cartoon-cosmic-chrome" && (
            <div className="absolute inset-0 flex flex-col justify-between px-3.5 py-2.5 sm:px-5 sm:py-4 text-center">
              <div className="pt-1 space-y-1">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.06em] text-[#1E3A8A] leading-[0.88] ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow: "2.5px 2.5px 0 #D97706",
                  }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.24em] text-zinc-900 font-bold ${isModal ? "text-[10px]" : "text-[6.5px]"}`}>
                  {effArtist} · {effCredit}
                </div>
              </div>
              <div className="flex items-end justify-end pr-1 pb-1">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 16. STUDIO LOUNGE COUCH CARICATURE */}
          {styleDef.layout === "cartoon-lounge-bold" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-1 space-y-1">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.08em] text-[#FACC15] leading-[0.86] ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow: "3px 3px 0 #09090B, -1.5px -1.5px 0 #09090B",
                  }}
                >
                  {effTitle}
                </div>
                <div className="inline-flex items-center gap-1.5 bg-black/75 border border-white/20 px-2 py-0.5 rounded-sm">
                  <span className={`font-mono font-bold uppercase tracking-wider text-cyan-300 ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                    {effArtist}
                  </span>
                  <span className="text-white/40 text-[8px]">·</span>
                  <span className={`font-mono uppercase tracking-wider text-white/85 ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                    {effCredit}
                  </span>
                </div>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 17. SUNSET BLOCK CURB CARICATURE */}
          {styleDef.layout === "cartoon-block-sunset" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex flex-col items-center pt-0.5 space-y-0.5 text-center">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.04em] -rotate-2 leading-[0.84] bg-gradient-to-b from-[#FDE047] via-[#FACC15] to-[#F97316] bg-clip-text text-transparent ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    filter: "drop-shadow(3px 3px 0 #4C1D95) drop-shadow(-1.5px -1.5px 0 #09090B)",
                  }}
                >
                  {effTitle}
                </div>
                <div className="inline-flex items-center gap-1.5 bg-[#09090B]/75 border border-amber-300/35 px-2 py-0.5 rounded-sm">
                  <span className={`font-mono font-bold uppercase tracking-[0.18em] text-[#FEF08A] ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                    {effArtist}
                  </span>
                  <span className="text-white/40 text-[8px]">·</span>
                  <span className={`font-mono uppercase tracking-[0.16em] text-orange-200 ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                    {effCredit}
                  </span>
                </div>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 18. NO PEN JUST PAIN CONFESSION */}
          {styleDef.layout === "cartoon-lyric-pain" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="pt-0.5 text-center space-y-0.5">
                <div
                  className={`font-mono uppercase tracking-[0.26em] text-emerald-300 font-bold ${
                    isModal ? "text-[10px]" : "text-[6px]"
                  }`}
                  style={{ textShadow: "0 0 10px rgba(16,185,129,0.65)" }}
                >
                  {effCredit}
                </div>
                <div
                  className={`font-['Anton'] uppercase tracking-[0.06em] text-[#F5F2EB] leading-[0.86] ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow: "3px 3px 0 #09090B, 0 0 18px rgba(16,185,129,0.55)",
                  }}
                >
                  {effTitle}
                </div>
                <div className={`font-mono uppercase tracking-[0.22em] text-orange-300 font-semibold ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                  {effArtist}
                </div>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 19. BAG CHASE FORESHORTENED HUSTLE */}
          {styleDef.layout === "cartoon-bag-chase" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex flex-col items-start gap-1 pt-0.5 pr-6">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.05em] text-[#FACC15] -rotate-3 leading-[0.84] ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    textShadow:
                      "3.5px 3.5px 0 #09090B, -1.5px -1.5px 0 #09090B, 1.5px -1.5px 0 #09090B, -1.5px 1.5px 0 #09090B",
                  }}
                >
                  {effTitle}
                </div>
                <div className="inline-flex items-center gap-1.5 bg-[#09090B]/85 px-2 py-0.5 rounded-sm border border-cyan-400/40">
                  <span className={`font-mono font-bold uppercase tracking-[0.18em] text-cyan-300 ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                    {effArtist}
                  </span>
                  <span className="text-white/40 text-[8px]">·</span>
                  <span className={`font-mono uppercase tracking-[0.14em] text-amber-200 ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                    {effCredit}
                  </span>
                </div>
              </div>
              <div className="flex justify-start">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 20. BOOTH CONSOLE GREEN SMOKE DUO */}
          {styleDef.layout === "cartoon-booth-duo" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="pt-0.5 text-center space-y-0.5">
                <div className={`font-mono uppercase tracking-[0.24em] text-stone-900 font-bold bg-lime-300/90 inline-block px-2 py-0.5 rounded-sm ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                  {effArtist} · {effCredit}
                </div>
                <div
                  className={`font-['Anton'] uppercase tracking-[0.06em] -rotate-2 leading-[0.84] bg-gradient-to-b from-[#FEFCE8] via-[#FACC15] to-[#D97706] bg-clip-text text-transparent ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    filter: "drop-shadow(3px 3px 0 #09090B) drop-shadow(-1.5px -1.5px 0 #09090B)",
                  }}
                >
                  {effTitle}
                </div>
              </div>
              <div className="flex justify-start">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 21. DELUXE EMBLEM STOMP PORTRAIT */}
          {styleDef.layout === "cartoon-emblem-smoke" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4 text-center">
              <div className="pt-0.5 flex flex-col items-center gap-0.5">
                <span className={`font-mono uppercase tracking-[0.24em] text-amber-200/90 font-bold ${isModal ? "text-[10px]" : "text-[6px]"}`}>
                  {effArtist}
                </span>
                <div
                  className={`font-['Anton'] uppercase tracking-[0.04em] leading-[0.84] bg-gradient-to-b from-[#FDE047] via-[#F97316] to-[#DC2626] bg-clip-text text-transparent ${
                    isModal ? "text-6xl" : "text-3xl sm:text-4xl"
                  }`}
                  style={{
                    filter: "drop-shadow(3px 3px 0 #09090B) drop-shadow(-1px -1px 0 #09090B)",
                  }}
                >
                  {effTitle}
                </div>
                <span
                  className={`-rotate-3 inline-block bg-[#DC2626] border border-[#FACC15]/70 text-[#FEF08A] font-['Anton'] uppercase tracking-[0.14em] px-2 py-0.5 -mt-1.5 rounded-sm ${
                    isModal ? "text-xs" : "text-[7px]"
                  }`}
                  style={{ boxShadow: "2px 2px 0 #09090B" }}
                >
                  {effCredit}
                </span>
              </div>
              <div className="flex justify-end">
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 22. OBSIDIAN CHARCOAL THRONE */}
          {styleDef.layout === "cartoon-charcoal-throne" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between pt-2 sm:pt-3 px-0.5">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.04em] text-[#09090B] -rotate-[32deg] origin-top-left mt-6 sm:mt-8 leading-none ${
                    isModal ? "text-5xl" : "text-2xl sm:text-3xl"
                  }`}
                  style={{ textShadow: "1px 1px 0 rgba(245,240,230,0.65)" }}
                >
                  {effTitle}
                </div>
                <div
                  className={`font-serif italic font-bold tracking-tight text-[#09090B] rotate-[28deg] origin-top-right mt-6 sm:mt-8 leading-none ${
                    isModal ? "text-4xl" : "text-xl sm:text-2xl"
                  }`}
                  style={{ textShadow: "1px 1px 0 rgba(245,240,230,0.65)" }}
                >
                  {effArtist}
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`inline-flex items-center border border-[#09090B] bg-[#F5F0E6]/90 text-[#09090B] font-mono font-bold uppercase ${isModal ? "px-1.5 py-0.5 text-[9px] gap-1" : "px-1 py-[1px] text-[5.5px] gap-0.5"}`}>
                  <span className="border-r border-[#09090B] pr-1 font-black">R</span>
                  <span>RESTRICTED</span>
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 23. GRAPHITE WEEPING HALO BUST */}
          {styleDef.layout === "cartoon-ink-halo-bust" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between px-0.5 pt-1">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.05em] text-[#111111] -rotate-[18deg] origin-top-left leading-none ${
                    isModal ? "text-5xl" : "text-2xl sm:text-3xl"
                  }`}
                >
                  {effTitle}
                </div>
                <div className="text-right rotate-[14deg] origin-top-right">
                  <div className={`font-serif italic font-bold text-[#111111] leading-none ${isModal ? "text-3xl" : "text-lg sm:text-xl"}`}>
                    {effArtist}
                  </div>
                  <div className={`font-mono uppercase tracking-[0.2em] text-stone-700 font-bold mt-0.5 ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                    {effCredit}
                  </div>
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`inline-flex items-center border border-[#1C1917] bg-[#EFE9DC]/90 text-[#1C1917] font-mono font-bold uppercase ${isModal ? "px-1.5 py-0.5 text-[9px] gap-1" : "px-1 py-[1px] text-[5.5px] gap-0.5"}`}>
                  <span className="border-r border-[#1C1917] pr-1 font-black">R</span>
                  <span>INK</span>
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 24. ASHEN INK WINGS SILHOUETTE */}
          {styleDef.layout === "cartoon-charcoal-wings" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between px-0.5 pt-1">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.08em] text-[#09090B] -rotate-[10deg] origin-top-left leading-none ${
                    isModal ? "text-5xl" : "text-2xl sm:text-3xl"
                  }`}
                >
                  {effTitle}
                </div>
                <div className="text-right">
                  <div className={`font-serif italic font-bold text-[#09090B] rotate-[8deg] origin-top-right leading-none ${isModal ? "text-3xl" : "text-lg sm:text-xl"}`}>
                    {effArtist}
                  </div>
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`font-mono uppercase tracking-[0.24em] text-stone-800 font-bold bg-[#F4EDE0]/85 px-1.5 py-0.5 ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                  {effCredit}
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 25. MELANCHOLIC CHARCOAL PIANO */}
          {styleDef.layout === "cartoon-ink-grand-piano" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between px-0.5 pt-1">
                <div className="space-y-0.5">
                  <div
                    className={`font-['Anton'] uppercase tracking-[0.06em] text-[#111111] -rotate-[12deg] origin-top-left leading-none ${
                      isModal ? "text-5xl" : "text-2xl sm:text-3xl"
                    }`}
                  >
                    {effTitle}
                  </div>
                </div>
                <div className={`font-serif italic font-bold text-[#111111] rotate-[10deg] origin-top-right leading-none pt-1 ${isModal ? "text-3xl" : "text-lg sm:text-xl"}`}>
                  {effArtist}
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`font-mono uppercase tracking-[0.2em] text-[#111111] border border-[#111111]/70 bg-[#F7F1E3]/90 px-1.5 py-0.5 font-bold ${isModal ? "text-[9px]" : "text-[5.5px]"}`}>
                  {effCredit}
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}

          {/* 26. SPLIT CHARCOAL ECHO STUDY */}
          {styleDef.layout === "cartoon-charcoal-mirror" && (
            <div className="absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-start justify-between px-0.5 pt-3">
                <div
                  className={`font-['Anton'] uppercase tracking-[0.05em] text-[#09090B] -rotate-[28deg] origin-top-left mt-5 sm:mt-7 leading-none ${
                    isModal ? "text-5xl" : "text-2xl sm:text-3xl"
                  }`}
                >
                  {effTitle}
                </div>
                <div
                  className={`font-serif italic font-bold text-[#09090B] rotate-[24deg] origin-top-right mt-5 sm:mt-7 leading-none ${
                    isModal ? "text-3xl" : "text-lg sm:text-xl"
                  }`}
                >
                  {effArtist}
                </div>
              </div>
              <div className="flex items-end justify-between">
                <span className={`inline-flex items-center border border-[#09090B] bg-[#F5F2E9]/95 text-[#09090B] font-mono font-bold uppercase ${isModal ? "px-1.5 py-0.5 text-[9px] gap-1" : "px-1 py-[1px] text-[5.5px] gap-0.5"}`}>
                  <span className="border-r border-[#09090B] pr-1 font-black">R</span>
                  <span>RESTRICTED</span>
                </span>
                {showAdvisory && <ParentalAdvisoryBadge compact={!isModal} />}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export const CoverArtEnginePanel: React.FC<CoverArtEnginePanelProps> = ({
  onOpenWorkQueue,
  onOpenCreativeIdentity,
  onNotify,
}) => {
  const [studioSection, setStudioSection] = useState<"presets" | "references">("presets");
  const [mediumFilter, setMediumFilter] = useState<CoverMediumFilter>("cartoon");
  const [genreFilter, setGenreFilter] = useState<CoverGenreFilter>("all");
  const [customTitle, setCustomTitle] = useState("");
  const [customArtist, setCustomArtist] = useState("");
  const [customCredit, setCustomCredit] = useState("");
  const [showOverlay, setShowOverlay] = useState(true);
  const [showAdvisory, setShowAdvisory] = useState(true);
  const [showOutNow, setShowOutNow] = useState(true);
  const [textureFinish, setTextureFinish] = useState<CoverTextureFinish>("film-35mm");
  const [textureIntensity, setTextureIntensity] = useState<CoverTextureIntensity>("medium");
  const [inkMode, setInkMode] = useState<CoverInkMode>("natural");
  const [showSleeveMarks, setShowSleeveMarks] = useState(true);
  const [showTextureInkControls, setShowTextureInkControls] = useState(false);
  const [showArtistGuide, setShowArtistGuide] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Real artist workspace assignment modal state
  const [assignStyle, setAssignStyle] = useState<CoverArtEngineStyle | null>(null);
  const [artistWorkspaces, setArtistWorkspaces] = useState<AdminArtistWorkspaceSummary[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState("");
  const [selectedReleaseId, setSelectedReleaseId] = useState("");
  const [assignReleaseTitle, setAssignReleaseTitle] = useState("");
  const [assignMoodNotes, setAssignMoodNotes] = useState("");
  const [assignActionMode, setAssignActionMode] = useState<"brief" | "concept">("brief");
  const [assignPublishNow, setAssignPublishNow] = useState(true);
  const [assignSubmitting, setAssignSubmitting] = useState(false);
  const [assignResult, setAssignResult] = useState<{
    status: "success" | "error";
    message: string;
    detail?: string;
  } | null>(null);
  const [dnaSyncWorkspaceId, setDnaSyncWorkspaceId] = useState("");
  const [syncedDna, setSyncedDna] = useState<{
    artistName: string;
    genre: string;
    palette: string[];
    mood: string;
    releaseTitle: string;
  } | null>(null);
  const [loadingDna, setLoadingDna] = useState(false);

  const loadArtistWorkspaces = useCallback(async () => {
    setLoadingWorkspaces(true);
    try {
      const res = await api.adminArtworkStudio.getWorkspaces();
      const list = Array.isArray(res.workspaces) ? res.workspaces : [];
      setArtistWorkspaces(list);
      if (list.length > 0 && !selectedWorkspaceId) {
        setSelectedWorkspaceId(list[0].id);
        const firstRel = list[0].releases?.[0];
        if (firstRel) {
          setSelectedReleaseId(firstRel.id);
        }
      }
    } catch (err: any) {
      onNotify?.(err?.message || "Could not load artist workspaces", "error");
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [onNotify, selectedWorkspaceId]);

  useEffect(() => {
    void loadArtistWorkspaces();
  }, [loadArtistWorkspaces]);

  const handleSyncArtistDNA = useCallback(
    async (wsId: string) => {
      setDnaSyncWorkspaceId(wsId);
      if (!wsId) {
        setSyncedDna(null);
        return;
      }
      setLoadingDna(true);
      try {
        const ws = artistWorkspaces.find((w) => w.id === wsId);
        const res = await api.artistDNA.get(wsId);
        const dna = res?.artistDNA || {};
        const stage = dna.artistName || dna.stageName || ws?.artistName || ws?.name || "";
        const genre = dna.primaryGenre || dna.genre || ws?.genre || "";
        const firstRel = ws?.releases?.[0]?.title || "";
        const palette: string[] = Array.isArray(dna.brandColors)
          ? dna.brandColors.filter((c: any) => typeof c === "string")
          : Array.isArray(dna.colorPalette)
          ? dna.colorPalette.filter((c: any) => typeof c === "string")
          : Array.isArray(dna.visualIdentity?.paletteHexes)
          ? dna.visualIdentity.paletteHexes.filter((c: any) => typeof c === "string")
          : [];
        const mood = dna.soundDescription || dna.brandTone || dna.voiceTone || dna.aestheticDirection || "";
        setSyncedDna({ artistName: stage, genre, palette: palette.slice(0, 5), mood, releaseTitle: firstRel });
        if (stage) setCustomArtist(stage);
        if (firstRel) setCustomTitle(firstRel);
        if (genre) setCustomCredit(`${genre.toUpperCase()} · ARTIST DNA`);
        setSelectedWorkspaceId(wsId);
        if (ws?.releases?.[0]?.id) setSelectedReleaseId(ws.releases[0].id);
        onNotify?.(`Synced Artwork Engine with ${stage || "Artist"} DNA`, "success");
      } catch (err: any) {
        onNotify?.(err?.message || "Could not load Artist DNA", "error");
      } finally {
        setLoadingDna(false);
      }
    },
    [artistWorkspaces, onNotify]
  );

  const openAssignModal = useCallback(
    (styleDef: CoverArtEngineStyle) => {
      setAssignStyle(styleDef);
      setAssignResult(null);
      setAssignReleaseTitle(customTitle.trim() || styleDef.defaultTitle);
      setAssignMoodNotes(
        `${styleDef.name} (${styleDef.artistUseCase}). ${styleDef.artDirectionPrompt}`
      );
      setAssignActionMode("brief");
      setAssignPublishNow(true);
      if (artistWorkspaces.length === 0) {
        void loadArtistWorkspaces();
      }
    },
    [artistWorkspaces.length, customTitle, loadArtistWorkspaces]
  );

  useEffect(() => {
    if (!selectedWorkspaceId) return;
    const ws = artistWorkspaces.find((w) => w.id === selectedWorkspaceId);
    if (!ws) return;
    const matchingRelease = ws.releases.find((r) => r.id === selectedReleaseId);
    if (!matchingRelease) {
      const firstRel = ws.releases[0];
      setSelectedReleaseId(firstRel ? firstRel.id : "");
      if (firstRel && !customTitle.trim()) {
        setAssignReleaseTitle(firstRel.title);
      }
    }
  }, [artistWorkspaces, customTitle, selectedReleaseId, selectedWorkspaceId]);

  const handleAssignToArtist = useCallback(async () => {
    if (!assignStyle || !selectedWorkspaceId) return;
    const cleanTitle = assignReleaseTitle.trim() || assignStyle.defaultTitle;
    const inkLabel = INK_MODES.find((m) => m.id === inkMode)?.label || "Full Color Ink";
    const finishLabel =
      TEXTURE_FINISHES.find((t) => t.id === textureFinish)?.label || "Clean Digital";

    setAssignSubmitting(true);
    setAssignResult(null);
    try {
      if (assignActionMode === "brief") {
        await api.adminAiIntelligence.generateCoverBrief(selectedWorkspaceId, {
          releaseId: selectedReleaseId || undefined,
          releaseTitle: cleanTitle,
          moodOrTheme: `${assignMoodNotes.trim() || assignStyle.artDirectionPrompt} [Surface Finish: ${finishLabel}, Drawing Proof: ${inkLabel}]`.slice(0, 580),
          directionId: assignStyle.creativeDirectionId,
          internalAdminNotes: `Assigned from Artwork Engine style "${assignStyle.name}" (${assignStyle.id})`,
          publishImmediately: assignPublishNow,
        });
        setAssignResult({
          status: "success",
          message: `3-concept Cover Brief generated and ${
            assignPublishNow ? "published to the artist's Cover Art Studio" : "saved in the studio queue"
          }.`,
          detail: `Style: ${assignStyle.name} · Ink: ${inkLabel} · Finish: ${finishLabel}`,
        });
        onNotify?.(`Cover art brief dispatched for ${cleanTitle}`, "success");
      } else {
        await api.adminAiIntelligence.generateCoverConcept(selectedWorkspaceId, {
          releaseId: selectedReleaseId || undefined,
          releaseTitle: cleanTitle,
          prompt: `${assignMoodNotes.trim() || assignStyle.artDirectionPrompt} — Render with authentic ${inkLabel.toLowerCase()} & ${finishLabel.toLowerCase()}.`.slice(0, 1150),
          directionId: assignStyle.creativeDirectionId,
          aspectRatio: "1:1",
          confirmCreditUsage: true,
          internalAdminNotes: `Artwork Engine proof from "${assignStyle.name}" (${assignStyle.id})`,
          artistVisibleSummary: `${assignStyle.name} (${inkLabel}) prepared for "${cleanTitle}". Review in your Cover Art Studio.`,
          publishImmediately: assignPublishNow,
        });
        setAssignResult({
          status: "success",
          message: `Square visual concept proof generated and ${
            assignPublishNow ? "published to the artist's Cover Art Studio" : "staged for internal QA"
          }.`,
          detail: `Style: ${assignStyle.name} · Direction: ${assignStyle.creativeDirectionId}`,
        });
        onNotify?.(`Visual concept proof created for ${cleanTitle}`, "success");
      }
    } catch (err: any) {
      const msg = err?.message || "Could not dispatch to artist workspace";
      setAssignResult({
        status: "error",
        message: msg,
        detail:
          "If Gemini image/text credentials are not configured in this sandbox, you can immediately export the 1500px PNG or Copy Production Brief below for manual/illustrator delivery.",
      });
      onNotify?.(msg, "error");
    } finally {
      setAssignSubmitting(false);
    }
  }, [
    assignActionMode,
    assignMoodNotes,
    assignPublishNow,
    assignReleaseTitle,
    assignStyle,
    inkMode,
    onNotify,
    selectedReleaseId,
    selectedWorkspaceId,
    textureFinish,
  ]);

  const filteredStyles = useMemo(() => {
    return COVER_ART_ENGINE_STYLES.filter((s) => {
      if (mediumFilter !== "all" && s.medium !== mediumFilter) return false;
      if (genreFilter !== "all" && !s.genres.includes(genreFilter)) return false;
      return true;
    });
  }, [mediumFilter, genreFilter]);

  const handleCopyPrompt = useCallback(
    async (styleDef: CoverArtEngineStyle) => {
      const textureLabel =
        TEXTURE_FINISHES.find((t) => t.id === textureFinish)?.label || "Clean Digital";
      const intensityLabel =
        TEXTURE_INTENSITIES.find((t) => t.id === textureIntensity)?.label || "Studio";
      const inkLabel = INK_MODES.find((m) => m.id === inkMode)?.label || "Full Color Ink";
      const fullBrief = [
        `[KeedoHub Cover Art Direction — ${styleDef.name}]`,
        `Artist Use Case: ${styleDef.artistUseCase}`,
        `Release: "${customTitle.trim() || styleDef.defaultTitle}" — ${customArtist.trim() || styleDef.defaultArtist}`,
        `Palette: ${styleDef.swatchHexes.join(" / ")}`,
        `Drawing Proof: ${inkLabel}`,
        `Texture Finish: ${textureLabel} [${intensityLabel}] (${styleDef.textureStack})`,
        `Packaging Framing: ${showSleeveMarks ? "Corner Registration + Artist Monogram Seal" : "Edge-to-Edge Full Bleed"}`,
        `Lighting: ${styleDef.lightingSetup}`,
        `Compositing: ${styleDef.compositingTechniques.join("; ")}`,
        `Typography: ${styleDef.typographySpec}`,
        `Prompt: ${styleDef.artDirectionPrompt}`,
      ].join("\n");

      try {
        await navigator.clipboard.writeText(fullBrief);
        setCopiedId(styleDef.id);
        onNotify?.(`Copied cover art direction for ${styleDef.name}`, "success");
        window.setTimeout(() => setCopiedId(null), 1800);
      } catch {
        onNotify?.("Could not copy art direction brief", "error");
      }
    },
    [customArtist, customTitle, inkMode, onNotify, showSleeveMarks, textureFinish, textureIntensity]
  );

  const handleExportCompositedPng = useCallback(
    async (styleDef: CoverArtEngineStyle) => {
      setExportingPng(true);
      try {
        const size = 1500;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable");

        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not load cover artwork image"));
          img.src = styleDef.imageUrl;
        });

        ctx.filter =
          inkMode === "ink-monochrome"
            ? "grayscale(100%) contrast(1.42) brightness(1.06)"
            : inkMode === "pen-crosshatch"
              ? "contrast(1.12) saturate(0.88)"
              : "none";

        if (styleDef.id === "cartoon-trio-haze") {
          const pad = size * 0.045;
          ctx.drawImage(img, -pad, -pad, size + pad * 2, size + pad * 2);
        } else {
          ctx.drawImage(img, 0, 0, size, size);
        }
        ctx.filter = "none";

        if (inkMode !== "natural") {
          ctx.strokeStyle =
            inkMode === "ink-monochrome" ? "rgba(9,9,11,0.16)" : "rgba(9,9,11,0.09)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let offset = -size; offset < size * 2; offset += 22) {
            ctx.moveTo(offset, 0);
            ctx.lineTo(offset + size * 0.78, size);
          }
          ctx.stroke();
        }

        const mult =
          textureIntensity === "subtle" ? 0.58 : textureIntensity === "heavy" ? 1.48 : 1.0;

        // Apply authentic procedural texture & sleeve finish directly onto exported master PNG
        if (textureFinish === "film-35mm") {
          const halo = ctx.createRadialGradient(size * 0.86, size * 0.14, 20, size * 0.86, size * 0.14, size * 0.65);
          halo.addColorStop(0, `rgba(251, 146, 60, ${Math.min(0.42, 0.26 * mult).toFixed(2)})`);
          halo.addColorStop(0.55, `rgba(220, 38, 38, ${Math.min(0.2, 0.1 * mult).toFixed(2)})`);
          halo.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = halo;
          ctx.fillRect(0, 0, size, size);
          ctx.strokeStyle = `rgba(0, 0, 0, ${Math.min(0.55, 0.36 * mult).toFixed(2)})`;
          ctx.lineWidth = 60;
          ctx.strokeRect(0, 0, size, size);
        } else if (textureFinish === "vinyl-wear") {
          const ring = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.51);
          ring.addColorStop(0, "rgba(255,255,255,0)");
          ring.addColorStop(0.62, `rgba(245,239,230,${Math.min(0.32, 0.18 * mult).toFixed(2)})`);
          ring.addColorStop(0.82, `rgba(255,255,255,${Math.min(0.44, 0.26 * mult).toFixed(2)})`);
          ring.addColorStop(1, `rgba(0,0,0,${Math.min(0.56, 0.38 * mult).toFixed(2)})`);
          ctx.fillStyle = ring;
          ctx.fillRect(0, 0, size, size);
          ctx.strokeStyle = `rgba(245,239,230,${Math.min(0.42, 0.24 * mult).toFixed(2)})`;
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
          ctx.stroke();
        } else if (textureFinish === "bristol-paper") {
          ctx.fillStyle = `rgba(251, 245, 232, ${Math.min(0.18, 0.1 * mult).toFixed(2)})`;
          ctx.fillRect(0, 0, size, size);
          ctx.strokeStyle = `rgba(41, 30, 18, ${Math.min(0.28, 0.16 * mult).toFixed(2)})`;
          ctx.lineWidth = 44;
          ctx.strokeRect(0, 0, size, size);
        } else if (textureFinish === "risograph-dots") {
          for (let y = 12; y < size; y += 22) {
            for (let x = 12; x < size; x += 22) {
              ctx.fillStyle = `rgba(34,211,238,${Math.min(0.28, 0.16 * mult).toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(x, y, 2.6, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = `rgba(0,0,0,${Math.min(0.3, 0.18 * mult).toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(x + 9, y + 9, 2.0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (textureFinish === "vhs-chrome") {
          ctx.fillStyle = `rgba(0,0,0,${Math.min(0.45, 0.28 * mult).toFixed(2)})`;
          for (let y = 0; y < size; y += 10) {
            ctx.fillRect(0, y, size, 4);
          }
          ctx.fillStyle = `rgba(6,182,212,${Math.min(0.38, 0.22 * mult).toFixed(2)})`;
          ctx.fillRect(0, 0, 18, size);
          ctx.fillStyle = `rgba(239,68,68,${Math.min(0.38, 0.22 * mult).toFixed(2)})`;
          ctx.fillRect(size - 18, 0, 18, size);
        } else if (textureFinish === "jewel-case") {
          const spineW = Math.round(size * 0.07);
          for (let x = 0; x < spineW; x += 12) {
            ctx.fillStyle = `rgba(255,255,255,${Math.min(0.36, 0.22 * mult).toFixed(2)})`;
            ctx.fillRect(x, 0, 5, size);
            ctx.fillStyle = `rgba(0,0,0,${Math.min(0.38, 0.24 * mult).toFixed(2)})`;
            ctx.fillRect(x + 6, 0, 5, size);
          }
          const glare = ctx.createLinearGradient(0, 0, size, size);
          glare.addColorStop(0, "rgba(255,255,255,0)");
          glare.addColorStop(0.32, `rgba(255,255,255,${Math.min(0.28, 0.18 * mult).toFixed(2)})`);
          glare.addColorStop(0.62, "rgba(255,255,255,0)");
          ctx.fillStyle = glare;
          ctx.fillRect(spineW, 0, size - spineW, size);
        } else if (textureFinish === "wheatpaste-zine") {
          ctx.strokeStyle = `rgba(0,0,0,${Math.min(0.55, 0.34 * mult).toFixed(2)})`;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(0, size / 2);
          ctx.lineTo(size, size / 2);
          ctx.moveTo(size / 2, 0);
          ctx.lineTo(size / 2, size);
          ctx.stroke();
          ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.45, 0.28 * mult).toFixed(2)})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, size / 2 + 5);
          ctx.lineTo(size, size / 2 + 5);
          ctx.moveTo(size / 2 + 5, 0);
          ctx.lineTo(size / 2 + 5, size);
          ctx.stroke();
        } else if (textureFinish === "metallic-foil") {
          const foil = ctx.createLinearGradient(0, size * 0.15, size, size * 0.85);
          foil.addColorStop(0, `rgba(226,232,240,${Math.min(0.3, 0.18 * mult).toFixed(2)})`);
          foil.addColorStop(0.35, `rgba(253,224,71,${Math.min(0.24, 0.14 * mult).toFixed(2)})`);
          foil.addColorStop(0.65, `rgba(255,255,255,${Math.min(0.36, 0.22 * mult).toFixed(2)})`);
          foil.addColorStop(1, `rgba(56,189,248,${Math.min(0.24, 0.14 * mult).toFixed(2)})`);
          ctx.fillStyle = foil;
          ctx.fillRect(0, 0, size, size);
        }

        if (textureFinish !== "clean") {
          const speckCount = Math.round(7500 * mult);
          for (let i = 0; i < speckCount; i++) {
            const gx = Math.random() * size;
            const gy = Math.random() * size;
            ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
            ctx.fillRect(gx, gy, 2.5, 2.5);
          }
        }

        const effTitle = (customTitle.trim() || styleDef.defaultTitle).toUpperCase();
        const effArtist = (customArtist.trim() || styleDef.defaultArtist).toUpperCase();
        const effCredit = (customCredit.trim() || styleDef.defaultCredit).toUpperCase();

        if (showSleeveMarks) {
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = 2;
          ctx.strokeRect(30, 30, size - 60, size - 60);

          const mono = getArtistMonogram(effArtist);
          ctx.fillStyle = "rgba(9,9,11,0.72)";
          ctx.beginPath();
          ctx.arc(size - 86, 86, 36, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.65)";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 26px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(mono, size - 86, 87);
        }

        if (showOverlay) {
          const grad = ctx.createLinearGradient(0, size * 0.62, 0, size);
          grad.addColorStop(0, "rgba(0,0,0,0)");
          grad.addColorStop(1, "rgba(0,0,0,0.78)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, size * 0.62, size, size * 0.38);

          ctx.fillStyle = "#FFFFFF";
          ctx.shadowColor = "rgba(0,0,0,0.7)";
          ctx.shadowBlur = 24;
          ctx.textAlign = "center";
          ctx.textBaseline = "alphabetic";
          const displayFont =
            styleDef.layout.includes("script") || styleDef.layout === "gospel-script-corner"
              ? "italic 700 132px Georgia, serif"
              : "800 124px 'Anton', 'Space Grotesk', sans-serif";
          ctx.font = displayFont;
          ctx.fillText(effTitle, size / 2, size - 150, size - 180);

          ctx.shadowBlur = 0;
          ctx.font = "700 28px monospace";
          ctx.fillStyle = "rgba(248,250,252,0.92)";
          ctx.fillText(`${effArtist}  ·  ${effCredit}`, size / 2, size - 86, size - 220);

          if (showAdvisory && styleDef.showAdvisoryByDefault) {
            const bx = size - 236;
            const by = size - 152;
            const bw = 192;
            const bh = 120;
            const cx = bx + bw / 2;
            ctx.save();
            ctx.shadowColor = "rgba(0,0,0,0.85)";
            ctx.shadowBlur = 12;
            // Distressed dark ink backing
            ctx.fillStyle = "rgba(6, 6, 8, 0.94)";
            ctx.fillRect(bx + 12, by + 6, bw - 24, bh - 18);
            const splatters: Array<[number, number, number, string]> = [
              [bx + 8, by + 44, 3, "#060608"],
              [bx + bw - 8, by + 40, 2.8, "#060608"],
              [bx + 10, by + 84, 2.4, "#060608"],
              [bx + bw - 10, by + 82, 2.4, "#060608"],
              [bx + 10, by + 52, 2.5, "#FFFFFF"],
              [bx + bw - 9, by + 48, 2.6, "#FFFFFF"],
              [bx + 16, by + 86, 2.1, "#FFFFFF"],
              [bx + bw - 16, by + 90, 2.1, "#FFFFFF"],
            ];
            for (const [sx, sy, sr, col] of splatters) {
              ctx.fillStyle = col;
              ctx.beginPath();
              ctx.arc(sx, sy, sr, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.shadowBlur = 0;
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "900 18px 'Anton', 'Impact', 'Arial Black', sans-serif";
            ctx.fillText("PARENTAL", cx, by + 28, bw - 44);

            // Ragged white brush banner
            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            ctx.moveTo(bx + 10, by + 38);
            ctx.lineTo(bx + 42, by + 34);
            ctx.lineTo(bx + 96, by + 37);
            ctx.lineTo(bx + 148, by + 34);
            ctx.lineTo(bx + bw - 10, by + 39);
            ctx.lineTo(bx + bw - 13, by + 62);
            ctx.lineTo(bx + bw - 8, by + 76);
            ctx.lineTo(bx + 144, by + 78);
            ctx.lineTo(bx + 140, by + 85);
            ctx.lineTo(bx + 136, by + 78);
            ctx.lineTo(bx + 80, by + 79);
            ctx.lineTo(bx + 76, by + 86);
            ctx.lineTo(bx + 72, by + 78);
            ctx.lineTo(bx + 12, by + 77);
            ctx.lineTo(bx + 8, by + 57);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#09090B";
            ctx.font = "900 34px 'Anton', 'Impact', 'Arial Black', sans-serif";
            ctx.fillText("ADVISORY", cx, by + 69, bw - 34);

            ctx.fillStyle = "#FFFFFF";
            ctx.font = "900 14px 'Anton', 'Impact', 'Arial Black', sans-serif";
            ctx.fillText("EXPLICIT CONTENT", cx, by + 99, bw - 38);
            // Bottom drips
            for (const dx of [38, 72, 102, 134, 156]) {
              ctx.fillRect(bx + dx, by + 101, 2.5, dx === 102 ? 11 : 8);
            }
            ctx.restore();
          }
        }

        const link = document.createElement("a");
        link.download = `${styleDef.id}-${textureFinish}-${textureIntensity}-1500px.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
        onNotify?.(`Exported ${styleDef.name} master preview PNG`, "success");
      } catch (err: any) {
        onNotify?.(err?.message || "Could not export composited cover PNG", "error");
      } finally {
        setExportingPng(false);
      }
    },
    [customArtist, customCredit, customTitle, inkMode, onNotify, showAdvisory, showOverlay, showSleeveMarks, textureFinish, textureIntensity]
  );

  const resetControls = () => {
    setCustomTitle("");
    setCustomArtist("");
    setCustomCredit("");
    setShowOverlay(true);
    setShowAdvisory(true);
    setShowOutNow(true);
    setTextureFinish("film-35mm");
    setTextureIntensity("medium");
    setInkMode("natural");
    setShowSleeveMarks(true);
    setMediumFilter("all");
    setGenreFilter("all");
  };

  const inspectedStyle = useMemo(() => {
    if (!inspectedId) return null;
    const idx = COVER_ART_ENGINE_STYLES.findIndex((s) => s.id === inspectedId);
    if (idx < 0) return null;
    return {
      styleDef: COVER_ART_ENGINE_STYLES[idx],
      idx,
      prev: COVER_ART_ENGINE_STYLES[(idx - 1 + COVER_ART_ENGINE_STYLES.length) % COVER_ART_ENGINE_STYLES.length],
      next: COVER_ART_ENGINE_STYLES[(idx + 1) % COVER_ART_ENGINE_STYLES.length],
    };
  }, [inspectedId]);

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Focused Header */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/50">
            <Wand2 className="w-4 h-4 text-[#FF1E1E]" />
            <span>
              Unified Cover Art Brain · {COVER_ART_ENGINE_STYLES.filter((s) => s.medium === "cartoon").length} Active Illustrated Presets
            </span>
          </div>
          <h2 className="text-xl font-semibold text-white">
            Illustrated-First Cover Art Studio
          </h2>
          <p className="text-xs text-white/55 max-w-2xl">
            {COVER_ART_ENGINE_STYLES.filter((s) => s.medium === "cartoon").length} active hand-drawn &amp; illustrated presets organized into 5 canonical visual families (Character, Graphic Novel, Pen &amp; Ink, Surreal, Street). {COVER_ART_ENGINE_STYLES.filter((s) => s.medium === "photo-composite").length} legacy photo-composite presets remain archived below for historical compatibility without deletion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#0B0B0E]">
            <button
              type="button"
              onClick={() => setStudioSection("presets")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                studioSection === "presets"
                  ? "bg-[#FF1E1E] text-white"
                  : "text-white/65 hover:text-white"
              }`}
            >
              Style Presets
            </button>
            <button
              type="button"
              onClick={() => setStudioSection("references")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                studioSection === "references"
                  ? "bg-[#FF1E1E] text-white"
                  : "text-white/65 hover:text-white"
              }`}
            >
              Reference Library
            </button>
          </div>
          {studioSection === "presets" && (
            <button
              type="button"
              onClick={() => setShowArtistGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#FF1E1E]" />
              <span>How to Use for Artists</span>
              {showArtistGuide ? (
                <ChevronUp className="w-3.5 h-3.5 text-white/60" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-white/60" />
              )}
            </button>
          )}
          {onOpenCreativeIdentity && (
            <button
              type="button"
              onClick={onOpenCreativeIdentity}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <Palette className="w-3.5 h-3.5 text-[#FF1E1E]" />
              <span>Creative Identity ({UNIFIED_CREATIVE_IDENTITY_STYLES.length})</span>
            </button>
          )}
          {onOpenWorkQueue && (
            <button
              type="button"
              onClick={onOpenWorkQueue}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:opacity-90 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Open Work Queue</span>
            </button>
          )}
        </div>
      </div>

      {studioSection === "references" ? (
        <AdminReferenceLibraryPanel onNotify={onNotify} />
      ) : (
      <>
      {/* Collapsible 4-Step Studio Playbook */}
      {showArtistGuide && (
        <div className="rounded-2xl border border-[#FF1E1E]/25 bg-[#131318] p-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3 space-y-1">
            <div className="text-[10px] font-mono uppercase text-[#FF1E1E] font-bold">
              Step 01 · Choose Medium
            </div>
            <p className="font-semibold text-white">Photo vs. Ink Line Art</p>
            <p className="text-white/60 leading-relaxed">
              Use Photo-Composite for editorial artist portraits &amp; singles; pick the {COVER_ART_ENGINE_STYLES.filter((s) => s.medium === "cartoon").length} Cartoon &amp; Illustrated drawings for singles, mixtapes, deluxe editions, and lo-fi EPs.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3 space-y-1">
            <div className="text-[10px] font-mono uppercase text-[#FF1E1E] font-bold">
              Step 02 · Lock Finish &amp; Ink
            </div>
            <p className="font-semibold text-white">Preview Print &amp; Sketch Proof</p>
            <p className="text-white/60 leading-relaxed">
              Test the artist&apos;s real song title above, switch Drawing Proof to Pen Crosshatch or India Ink B&amp;W, and verify thumbnail legibility before commissioning.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3 space-y-1">
            <div className="text-[10px] font-mono uppercase text-[#FF1E1E] font-bold">
              Step 03 · Use for Artist
            </div>
            <p className="font-semibold text-white">Dispatch Directly to Workspace</p>
            <p className="text-white/60 leading-relaxed">
              Click <span className="text-white font-semibold">Use for Artist</span> on any style card to assign a 3-concept Cover Brief or visual proof directly to an artist&apos;s release and Cover Art Studio.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#0B0B0E] p-3 space-y-1">
            <div className="text-[10px] font-mono uppercase text-[#FF1E1E] font-bold">
              Step 04 · Studio Handoff
            </div>
            <p className="font-semibold text-white">Illustrator or DSP Master</p>
            <p className="text-white/60 leading-relaxed">
              Click <span className="text-white font-semibold">Brief</span> to hand exact palette swatches &amp; pen notes to a human illustrator, or <span className="text-white font-semibold">Export PNG</span> for a 1500px composited sleeve proof.
            </p>
          </div>
        </div>
      )}

      {/* Live Preview & Filter Bar */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider font-bold text-[#FF1E1E]">
              <Sparkles className="w-3 h-3" />
              Artist DNA Sync
            </span>
            <select
              value={dnaSyncWorkspaceId}
              onChange={(e) => void handleSyncArtistDNA(e.target.value)}
              aria-label="Sync artwork studio with Artist DNA"
              className="rounded-lg border border-white/15 bg-[#0B0B0E] px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-[#FF1E1E]/60"
            >
              <option value="">Select artist to sync DNA…</option>
              {artistWorkspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.artistName || ws.name} ({ws.releases?.length || 0} releases)
                </option>
              ))}
            </select>
            {loadingDna && <Loader2 className="w-3.5 h-3.5 animate-spin text-white/50" />}
          </div>
          {syncedDna && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/75">
              <span className="font-semibold text-white">{syncedDna.artistName}</span>
              {syncedDna.genre && <span className="font-mono text-[10px] text-white/50">· {syncedDna.genre}</span>}
              {syncedDna.palette.length > 0 && (
                <span className="inline-flex items-center gap-1" title="Artist DNA Palette">
                  {syncedDna.palette.map((hex, i) => (
                    <span
                      key={`${hex}_${i}`}
                      className="w-3 h-3 rounded-full border border-white/25"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Test release title (e.g. AURA)"
            aria-label="Test release title"
            className="rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
          />
          <input
            type="text"
            value={customArtist}
            onChange={(e) => setCustomArtist(e.target.value)}
            placeholder="Test artist name"
            aria-label="Test artist name"
            className="rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
          />
          <input
            type="text"
            value={customCredit}
            onChange={(e) => setCustomCredit(e.target.value)}
            placeholder="Sub-credit (e.g. PROD. BY ...)"
            aria-label="Test release credit"
            className="rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowOverlay((v) => !v)}
              className={`flex-1 rounded-lg border px-2.5 py-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                showOverlay
                  ? "border-[#FF1E1E]/60 bg-[#FF1E1E]/15 text-white"
                  : "border-white/10 bg-[#0B0B0E] text-white/60"
              }`}
            >
              {showOverlay ? "Type ON" : "Clean Art"}
            </button>
            <button
              type="button"
              onClick={() => setShowAdvisory((v) => !v)}
              className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                showAdvisory
                  ? "border-white/25 bg-white/10 text-white"
                  : "border-white/10 bg-[#0B0B0E] text-white/55"
              }`}
            >
              PA
            </button>
            <button
              type="button"
              onClick={() => setShowOutNow((v) => !v)}
              className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                showOutNow
                  ? "border-white/25 bg-white/10 text-white"
                  : "border-white/10 bg-[#0B0B0E] text-white/55"
              }`}
            >
              DSP
            </button>
            <button
              type="button"
              onClick={() => setShowSleeveMarks((v) => !v)}
              className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                showSleeveMarks
                  ? "border-white/25 bg-white/10 text-white"
                  : "border-white/10 bg-[#0B0B0E] text-white/55"
              }`}
              title="Toggle editorial registration framing & artist monogram seal"
            >
              Seal
            </button>
            {(customTitle || customArtist || customCredit || !showOverlay || textureFinish !== "film-35mm" || textureIntensity !== "medium" || inkMode !== "natural" || !showSleeveMarks || mediumFilter !== "all" || genreFilter !== "all") && (
              <button
                type="button"
                onClick={resetControls}
                className="rounded-lg border border-white/10 bg-[#0B0B0E] p-2 text-white/65 hover:text-white cursor-pointer"
                aria-label="Reset cover preview controls"
                title="Reset"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Drawing Proof & Texture Finish Stack (Collapsible) */}
        <div className="pt-2 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setShowTextureInkControls((v) => !v)}
            aria-expanded={showTextureInkControls}
            className="w-full flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer group py-0.5"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/75 group-hover:text-white">
                <Layers className="w-3.5 h-3.5 text-[#FF1E1E]" />
                <span>Texture Finish &amp; Ink</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-white/55">
                <span className="rounded border border-white/10 bg-[#0B0B0E] px-1.5 py-0.5">
                  {TEXTURE_FINISHES.find((t) => t.id === textureFinish)?.label || "35mm Film"}
                </span>
                <span className="rounded border border-white/10 bg-[#0B0B0E] px-1.5 py-0.5">
                  {INK_MODES.find((m) => m.id === inkMode)?.label || "Full Color Ink"}
                </span>
                <span className="rounded border border-white/10 bg-[#0B0B0E] px-1.5 py-0.5">
                  {TEXTURE_INTENSITIES.find((l) => l.id === textureIntensity)?.label || "Studio"}
                </span>
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/50 group-hover:text-white shrink-0">
              <span>{showTextureInkControls ? "Hide" : "Customize"}</span>
              {showTextureInkControls ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {showTextureInkControls && (
            <div className="space-y-2 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/60 mr-1">
                    <Layers className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    <span>Texture Finish:</span>
                  </span>
                  {TEXTURE_FINISHES.map((tf) => (
                    <button
                      key={tf.id}
                      type="button"
                      onClick={() => setTextureFinish(tf.id)}
                      title={tf.note}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        textureFinish === tf.id
                          ? "border-[#FF1E1E]/70 bg-[#FF1E1E]/15 text-white"
                          : "border-white/10 bg-[#0B0B0E] text-white/55 hover:text-white"
                      }`}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1 bg-[#0B0B0E] border border-white/10 rounded-lg p-0.5 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase text-white/45 px-1.5">
                      <PenTool className="w-3 h-3 text-[#FF1E1E]" />
                      <span>Ink</span>
                    </span>
                    {INK_MODES.map((im) => (
                      <button
                        key={im.id}
                        type="button"
                        onClick={() => setInkMode(im.id)}
                        title={im.note}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                          inkMode === im.id
                            ? "bg-white text-black"
                            : "text-white/55 hover:text-white"
                        }`}
                      >
                        {im.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 bg-[#0B0B0E] border border-white/10 rounded-lg p-0.5 shrink-0">
                    <span className="text-[10px] font-mono uppercase text-white/40 px-1.5">
                      Strength
                    </span>
                    {TEXTURE_INTENSITIES.map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setTextureIntensity(lvl.id)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer transition-colors ${
                          textureIntensity === lvl.id
                            ? "bg-[#FF1E1E] text-white"
                            : "text-white/55 hover:text-white"
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-white/45">
                {TEXTURE_FINISHES.find((t) => t.id === textureFinish)?.note} ·{" "}
                {INK_MODES.find((m) => m.id === inkMode)?.note}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-white/[0.06]">
          {/* Medium Split: All / Photo-Composite / Cartoon & Illustrated */}
          <div className="flex flex-wrap items-center gap-1.5">
            {MEDIUM_FILTERS.map((m) => {
              const count =
                m.id === "all"
                  ? COVER_ART_ENGINE_STYLES.length
                  : COVER_ART_ENGINE_STYLES.filter((s) => s.medium === m.id).length;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMediumFilter(m.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    mediumFilter === m.id
                      ? "bg-[#FF1E1E] text-white border-transparent"
                      : "border-white/10 bg-[#0B0B0E] text-white/65 hover:text-white"
                  }`}
                >
                  {m.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Genre Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {GENRE_FILTERS.map((f) => {
              const pool =
                mediumFilter === "all"
                  ? COVER_ART_ENGINE_STYLES
                  : COVER_ART_ENGINE_STYLES.filter((s) => s.medium === mediumFilter);
              const count =
                f.id === "all"
                  ? pool.length
                  : pool.filter((s) => s.genres.includes(f.id as any)).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGenreFilter(f.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    genreFilter === f.id
                      ? "border-white/35 bg-white/10 text-white"
                      : "border-white/10 bg-[#0B0B0E] text-white/55 hover:text-white"
                  }`}
                >
                  {f.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Curated Cover Art Style Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {filteredStyles.map((styleDef, index) => (
          <div
            key={styleDef.id}
            className="rounded-xl border border-white/[0.08] bg-[#111115] overflow-hidden flex flex-col justify-between hover:border-white/25 transition-colors"
          >
            <div>
              <button
                type="button"
                onClick={() => setInspectedId(styleDef.id)}
                className="group relative block w-full cursor-pointer text-left"
              >
                <CoverArtworkFrame
                  styleDef={styleDef}
                  title={customTitle}
                  artist={customArtist}
                  credit={customCredit}
                  showOverlay={showOverlay}
                  showAdvisory={showAdvisory && styleDef.showAdvisoryByDefault}
                  showOutNow={showOutNow && Boolean(styleDef.showOutNowByDefault)}
                  textureFinish={textureFinish}
                  textureIntensity={textureIntensity}
                  inkMode={inkMode}
                  showSleeveMarks={showSleeveMarks}
                  size="card"
                />
                <div className="absolute inset-0 z-30 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                  <span className="inline-flex items-center gap-1 rounded-md bg-black/80 border border-white/25 px-2.5 py-1 text-[11px] font-bold text-white">
                    <Eye className="w-3.5 h-3.5" />
                    <span>Inspect Recipe</span>
                  </span>
                </div>
              </button>

              <div className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-white/45 tabular-nums">
                  <span className="text-[#FF1E1E] font-semibold truncate">
                    {String(index + 1).padStart(2, "0")} · {styleDef.family}
                  </span>
                  <span className="shrink-0 text-white/55">
                    {styleDef.medium === "cartoon" ? "Ink Line Art" : "Photo"}
                  </span>
                </div>
                <h3 className="text-xs font-bold text-white leading-snug">{styleDef.name}</h3>
                <p className="text-[11px] text-white/55 line-clamp-2 leading-relaxed">
                  {styleDef.tagline}
                </p>
                <p className="text-[10px] text-white/40 line-clamp-1 pt-0.5">
                  Use: {styleDef.artistUseCase}
                </p>
              </div>
            </div>

            <div className="px-3 pb-3 pt-2 border-t border-white/[0.06] flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 shrink-0">
                {styleDef.swatchHexes.map((hex) => (
                  <span
                    key={hex}
                    className="w-2.5 h-2.5 rounded-sm border border-white/20"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(styleDef)}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#0B0B0E] px-1.5 py-1 text-[10px] font-semibold text-white/80 hover:border-white/30 cursor-pointer whitespace-nowrap"
                  title="Copy full cover art direction brief"
                >
                  {copiedId === styleDef.id ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>Brief</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAssignModal(styleDef)}
                  className="inline-flex items-center gap-1 rounded-md bg-white text-black hover:bg-zinc-200 px-2 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                  title="Send this concept directly to a music artist workspace"
                >
                  <Send className="w-2.5 h-2.5" />
                  <span>Use for Artist</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Full Cover Inspector & Production Recipe Modal */}
      {inspectedStyle && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${inspectedStyle.styleDef.name} cover art inspector`}
          onClick={() => setInspectedId(null)}
        >
          <div
            className="w-full max-w-5xl rounded-2xl border border-white/15 bg-[#111115] p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                  Cover Art Style {String(inspectedStyle.idx + 1).padStart(2, "0")} of{" "}
                  {COVER_ART_ENGINE_STYLES.length} · {inspectedStyle.styleDef.family}
                </p>
                <h3 className="text-lg font-bold text-white">
                  {inspectedStyle.styleDef.name}
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInspectedId(inspectedStyle.prev.id)}
                  className="rounded-lg border border-white/10 bg-[#0B0B0E] p-1.5 text-white/75 hover:text-white cursor-pointer"
                  aria-label="Previous cover art style"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedId(inspectedStyle.next.id)}
                  className="rounded-lg border border-white/10 bg-[#0B0B0E] p-1.5 text-white/75 hover:text-white cursor-pointer"
                  aria-label="Next cover art style"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedId(null)}
                  className="rounded-lg border border-white/10 bg-[#0B0B0E] p-1.5 text-white/75 hover:text-white cursor-pointer"
                  aria-label="Close inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-6 space-y-3">
                <div className="rounded-xl overflow-hidden border border-white/15 shadow-xl">
                  <CoverArtworkFrame
                    styleDef={inspectedStyle.styleDef}
                    title={customTitle}
                    artist={customArtist}
                    credit={customCredit}
                    showOverlay={showOverlay}
                    showAdvisory={showAdvisory}
                    showOutNow={showOutNow}
                    textureFinish={textureFinish}
                    textureIntensity={textureIntensity}
                    inkMode={inkMode}
                    showSleeveMarks={showSleeveMarks}
                    size="modal"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowOverlay((v) => !v)}
                      className="rounded-md border border-white/15 bg-[#0B0B0E] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      {showOverlay ? "Hide Type" : "Show Type"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAdvisory((v) => !v)}
                      className="rounded-md border border-white/15 bg-[#0B0B0E] px-2.5 py-1 text-[11px] font-semibold text-white/80 cursor-pointer"
                    >
                      PA: {showAdvisory ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSleeveMarks((v) => !v)}
                      className="rounded-md border border-white/15 bg-[#0B0B0E] px-2.5 py-1 text-[11px] font-semibold text-white/80 cursor-pointer"
                    >
                      Seal: {showSleeveMarks ? "ON" : "OFF"}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={exportingPng}
                      onClick={() => void handleExportCompositedPng(inspectedStyle.styleDef)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-white text-black hover:bg-zinc-200 disabled:opacity-50 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      {exportingPng ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Export PNG</span>
                    </button>
                    <a
                      href={inspectedStyle.styleDef.imageUrl}
                      download={`${inspectedStyle.styleDef.id}.jpg`}
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-2.5 py-1 text-[11px] font-semibold text-white/85"
                    >
                      <span>Clean Art</span>
                    </a>
                  </div>
                </div>

                {/* 300px Mobile DSP Thumbnail Legibility Check */}
                <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 flex items-center gap-3">
                  <div className="w-16 h-16 rounded-md overflow-hidden border border-white/15 shrink-0">
                    <CoverArtworkFrame
                      styleDef={inspectedStyle.styleDef}
                      title={customTitle}
                      artist={customArtist}
                      credit={customCredit}
                      showOverlay={showOverlay}
                      showAdvisory={showAdvisory}
                      showOutNow={showOutNow}
                      textureFinish={textureFinish}
                      textureIntensity={textureIntensity}
                      inkMode={inkMode}
                      showSleeveMarks={showSleeveMarks}
                      size="card"
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-semibold text-white">
                      Streaming Thumbnail Check (64px)
                    </div>
                    <p className="text-[11px] text-white/55 leading-snug">
                      Verifies focal silhouette and release title punch at Spotify / Apple Music phone list scale.
                    </p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-6 space-y-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-[#FF1E1E] font-bold">
                    Best For · Artist Rollout Use Case
                  </span>
                  <p className="text-white/90 font-medium leading-snug pt-0.5">
                    {inspectedStyle.styleDef.artistUseCase}
                  </p>
                  <p className="text-[11px] font-mono text-white/55">
                    {inspectedStyle.styleDef.genreLabels.join(" · ")}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50 font-bold">
                    Lighting Setup
                  </span>
                  <p className="text-white/80 leading-relaxed">
                    {inspectedStyle.styleDef.lightingSetup}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1.5">
                  <span className="text-[10px] font-mono uppercase text-white/50 font-bold">
                    Compositing Techniques
                  </span>
                  <ul className="space-y-1 text-white/80 list-disc list-inside">
                    {inspectedStyle.styleDef.compositingTechniques.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-white/50 font-bold">
                    Typography &amp; Texture Stack
                  </span>
                  <p className="text-white/80 leading-relaxed">
                    {inspectedStyle.styleDef.typographySpec}{" "}
                    <span className="text-white/60">
                      Texture: {inspectedStyle.styleDef.textureStack}
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3 space-y-1.5">
                  <span className="text-[10px] font-mono uppercase text-white/50 font-bold">
                    Production Prompt
                  </span>
                  <p className="text-[11px] font-mono text-white/75 leading-relaxed">
                    {inspectedStyle.styleDef.artDirectionPrompt}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    {inspectedStyle.styleDef.swatchHexes.map((hex) => (
                      <span
                        key={hex}
                        className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#0B0B0E] px-2 py-1 text-[10px] font-mono text-white"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                        {hex}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(inspectedStyle.styleDef)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] px-3 py-2 text-xs font-semibold text-white cursor-pointer hover:border-white/35 whitespace-nowrap"
                    >
                      {copiedId === inspectedStyle.styleDef.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Copy Brief</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = inspectedStyle.styleDef;
                        setInspectedId(null);
                        openAssignModal(chosen);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3.5 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-90 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Use for Artist</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Send Concept Directly to Music Artist Workspace Modal */}
      {assignStyle && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Assign ${assignStyle.name} to music artist`}
          onClick={() => setAssignStyle(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#111115] p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={assignStyle.imageUrl}
                  alt={assignStyle.name}
                  className="w-12 h-12 rounded-lg object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#FF1E1E] font-bold">
                    Apply Cover Concept to Artist
                  </p>
                  <h3 className="text-base font-bold text-white truncate">
                    {assignStyle.name}
                  </h3>
                  <p className="text-[11px] text-white/55 truncate">
                    {assignStyle.artistUseCase}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignStyle(null)}
                className="rounded-lg border border-white/10 bg-[#0B0B0E] p-1.5 text-white/75 hover:text-white cursor-pointer"
                aria-label="Close assignment modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingWorkspaces ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-white/65">
                <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
                <span>Loading artist workspaces...</span>
              </div>
            ) : artistWorkspaces.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-4 space-y-2 text-xs text-white/70">
                <p className="font-semibold text-white">No artist workspaces found yet.</p>
                <p>
                  You can still copy the full cover brief or export a 1500px composited PNG from the inspector to use externally with your illustrator or release team.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold text-white/75">
                      Target Music Artist
                    </span>
                    <select
                      value={selectedWorkspaceId}
                      onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    >
                      {artistWorkspaces.map((ws) => (
                        <option key={ws.id} value={ws.id}>
                          {ws.artistName || ws.name} · {ws.genre || "Artist"}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold text-white/75">
                      Linked Release
                    </span>
                    <select
                      value={selectedReleaseId}
                      onChange={(e) => {
                        const relId = e.target.value;
                        setSelectedReleaseId(relId);
                        const ws = artistWorkspaces.find((w) => w.id === selectedWorkspaceId);
                        const found = ws?.releases.find((r) => r.id === relId);
                        if (found) setAssignReleaseTitle(found.title);
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
                    >
                      <option value="">Standalone Single / Upcoming Release</option>
                      {(
                        artistWorkspaces.find((w) => w.id === selectedWorkspaceId)?.releases || []
                      ).map((rel) => (
                        <option key={rel.id} value={rel.id}>
                          {rel.title} ({rel.releaseType})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-white/75">
                    Release Title
                  </span>
                  <input
                    type="text"
                    value={assignReleaseTitle}
                    onChange={(e) => setAssignReleaseTitle(e.target.value)}
                    placeholder="e.g. Lagos Midnight"
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-white/75">
                    Delivery Action
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAssignActionMode("brief")}
                      className={`rounded-lg border p-2.5 text-left cursor-pointer transition-colors ${
                        assignActionMode === "brief"
                          ? "border-[#FF1E1E]/70 bg-[#FF1E1E]/15 text-white"
                          : "border-white/10 bg-[#0B0B0E] text-white/65 hover:text-white"
                      }`}
                    >
                      <div className="font-semibold">1. Create 3-Concept Cover Brief</div>
                      <div className="text-[10px] opacity-75 mt-0.5">
                        Builds wardrobe, typography, pen/lighting &amp; DSP specs for this artist
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignActionMode("concept")}
                      className={`rounded-lg border p-2.5 text-left cursor-pointer transition-colors ${
                        assignActionMode === "concept"
                          ? "border-[#FF1E1E]/70 bg-[#FF1E1E]/15 text-white"
                          : "border-white/10 bg-[#0B0B0E] text-white/65 hover:text-white"
                      }`}
                    >
                      <div className="font-semibold">2. Generate Visual Concept Proof</div>
                      <div className="text-[10px] opacity-75 mt-0.5">
                        Renders a 1:1 proof tied to this artist&apos;s DNA &amp; Cover Art Studio
                      </div>
                    </button>
                  </div>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-semibold text-white/75">
                    Custom Artist Direction Notes
                  </span>
                  <textarea
                    rows={3}
                    value={assignMoodNotes}
                    onChange={(e) => setAssignMoodNotes(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={assignPublishNow}
                    onChange={(e) => setAssignPublishNow(e.target.checked)}
                    className="accent-[#FF1E1E]"
                  />
                  <span>Publish immediately to the artist&apos;s Cover Art Studio for review</span>
                </label>

                {assignResult && (
                  <div
                    className={`rounded-xl border p-3 space-y-1 text-xs ${
                      assignResult.status === "success"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
                        : "border-amber-500/40 bg-amber-500/10 text-amber-100"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{assignResult.message}</span>
                    </div>
                    {assignResult.detail && (
                      <p className="text-[11px] opacity-80 leading-relaxed">{assignResult.detail}</p>
                    )}
                    {assignResult.status === "success" && onOpenWorkQueue && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssignStyle(null);
                          onOpenWorkQueue();
                        }}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold underline cursor-pointer"
                      >
                        <span>View in Studio Work Queue</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(assignStyle)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] px-3 py-2 text-xs font-semibold text-white/85 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Illustrator Brief</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleExportCompositedPng(assignStyle)}
                      disabled={exportingPng}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export 1500px PNG</span>
                    </button>
                    <button
                      type="button"
                      disabled={assignSubmitting || !selectedWorkspaceId}
                      onClick={() => void handleAssignToArtist()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:opacity-90 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      {assignSubmitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {assignActionMode === "brief"
                          ? "Send Cover Brief"
                          : "Generate Concept"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
