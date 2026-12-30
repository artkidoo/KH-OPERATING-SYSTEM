import React, { useId } from "react";

export type BundleTone = "accent" | "emerald" | "indigo" | "amber" | "violet" | "cyan";

interface BundlePackThumbnailProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  countLabel?: string;
  tone?: BundleTone;
  compact?: boolean;
  className?: string;
}

const TONE_PALETTES: Record<
  BundleTone,
  {
    primary: string;
    secondary: string;
    glow: string;
    chipFill: string;
    chipText: string;
    lineAccent: string;
  }
> = {
  accent: {
    primary: "var(--accent-color)",
    secondary: "var(--accent-signal)",
    glow: "var(--accent-glow)",
    chipFill: "var(--accent-light)",
    chipText: "var(--accent-pill-text)",
    lineAccent: "var(--accent-color)",
  },
  emerald: {
    primary: "#10B981",
    secondary: "#34D399",
    glow: "rgba(16,185,129,0.22)",
    chipFill: "rgba(16,185,129,0.16)",
    chipText: "#059669",
    lineAccent: "#10B981",
  },
  indigo: {
    primary: "#6366F1",
    secondary: "#818CF8",
    glow: "rgba(99,102,241,0.22)",
    chipFill: "rgba(99,102,241,0.16)",
    chipText: "#4F46E5",
    lineAccent: "#6366F1",
  },
  amber: {
    primary: "#F59E0B",
    secondary: "#FBBF24",
    glow: "rgba(245,158,11,0.22)",
    chipFill: "rgba(245,158,11,0.16)",
    chipText: "#B45309",
    lineAccent: "#F59E0B",
  },
  violet: {
    primary: "#A855F7",
    secondary: "#C084FC",
    glow: "rgba(168,85,247,0.22)",
    chipFill: "rgba(168,85,247,0.16)",
    chipText: "#7C3AED",
    lineAccent: "#A855F7",
  },
  cyan: {
    primary: "#06B6D4",
    secondary: "#22D3EE",
    glow: "rgba(6,182,212,0.22)",
    chipFill: "rgba(6,182,212,0.16)",
    chipText: "#0891B2",
    lineAccent: "#06B6D4",
  },
};

function wrapTitleIntoLines(rawTitle: string, maxCharsPerLine = 22): [string, string] {
  const clean = (rawTitle || "Studio Bundle").trim().replace(/\s+/g, " ");
  if (clean.length <= maxCharsPerLine) return [clean, ""];
  const words = clean.split(" ");
  let line1 = "";
  let line2 = "";

  for (const w of words) {
    if ((line1 + (line1 ? " " : "") + w).length <= maxCharsPerLine && !line2) {
      line1 = line1 ? `${line1} ${w}` : w;
    } else {
      line2 = line2 ? `${line2} ${w}` : w;
    }
  }

  if (!line1) {
    line1 = clean.slice(0, maxCharsPerLine - 1) + "…";
    line2 = clean.slice(maxCharsPerLine - 1, maxCharsPerLine * 2 - 2);
  }
  if (line2.length > maxCharsPerLine) {
    line2 = line2.slice(0, maxCharsPerLine - 1).trimEnd() + "…";
  }
  return [line1, line2];
}

export function resolveBundleTone(categoryOrHint?: string): BundleTone {
  const h = (categoryOrHint || "").toLowerCase();
  if (h.includes("promo") || h.includes("10-post") || h.includes("social")) return "accent";
  if (h.includes("rollout") || h.includes("campaign") || h.includes("release")) return "emerald";
  if (h.includes("motion") || h.includes("video") || h.includes("reel") || h.includes("live")) return "violet";
  if (h.includes("press") || h.includes("lookbook") || h.includes("sync")) return "cyan";
  if (h.includes("artwork") || h.includes("visual") || h.includes("dsp")) return "indigo";
  return "amber";
}

export const BundlePackThumbnail: React.FC<BundlePackThumbnailProps> = ({
  title,
  subtitle = "STUDIO BUNDLE",
  badgeText = "PACK",
  countLabel,
  tone,
  compact = false,
  className = "",
}) => {
  const uid = useId().replace(/:/g, "");
  const resolvedTone = tone || resolveBundleTone(`${badgeText} ${subtitle} ${title}`);
  const pal = TONE_PALETTES[resolvedTone];
  const [line1, line2] = wrapTitleIntoLines(title, compact ? 18 : 22);
  const safeSub = (subtitle || "READY TO USE").slice(0, 28).toUpperCase();
  const safeBadge = (badgeText || "KIT").slice(0, 14).toUpperCase();
  const safeCount = countLabel ? countLabel.slice(0, 10).toUpperCase() : "";

  return (
    <svg
      viewBox="0 0 320 200"
      role="img"
      aria-label={`${title} bundle preview`}
      className={`block w-full h-auto select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`bg_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--bento-elevated)" />
          <stop offset="100%" stopColor="var(--bento-bg-deep)" />
        </linearGradient>
        <linearGradient id={`sleeve_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--bento-card)" />
          <stop offset="100%" stopColor="var(--bento-elevated)" />
        </linearGradient>
        <radialGradient id={`glow_${uid}`} cx="80%" cy="20%" r="68%">
          <stop offset="0%" stopColor={pal.glow} />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
      </defs>

      {/* Outer Theme-Aware Editorial Card */}
      <rect x="0" y="0" width="320" height="200" rx="18" fill={`url(#bg_${uid})`} />
      <rect x="0" y="0" width="320" height="200" rx="18" fill={`url(#glow_${uid})`} />
      <rect x="0.75" y="0.75" width="318.5" height="198.5" rx="17.25" fill="none" stroke="var(--bento-border)" strokeWidth="1.5" />

      {/* Background Layered Cards (Visual Bundle Stack) */}
      <g transform="translate(26, 22)">
        {/* Back Layer 3 */}
        <rect
          x="32"
          y="-6"
          width="234"
          height="138"
          rx="12"
          transform="rotate(3 140 60)"
          fill="var(--bento-card)"
          stroke="var(--bento-border)"
          strokeWidth="1"
          opacity="0.75"
        />
        {/* Mid Layer 2 */}
        <rect
          x="16"
          y="2"
          width="242"
          height="144"
          rx="13"
          transform="rotate(1.4 130 70)"
          fill="var(--bento-elevated)"
          stroke={pal.primary}
          strokeOpacity="0.4"
          strokeWidth="1.1"
        />

        {/* Peeking Disc / Studio Foil Edge */}
        <circle cx="242" cy="58" r="36" fill="var(--bento-bg-deep)" stroke={pal.secondary} strokeOpacity="0.5" strokeWidth="1.4" />
        <circle cx="242" cy="58" r="24" fill="none" stroke="var(--bento-border)" strokeWidth="0.9" strokeDasharray="3 3" />
        <circle cx="242" cy="58" r="9" fill={pal.primary} fillOpacity="0.92" />
        <circle cx="242" cy="58" r="3" fill="var(--bento-bg-deep)" />

        {/* Front Bundle Sleeve */}
        <rect
          x="0"
          y="12"
          width="246"
          height="148"
          rx="14"
          fill={`url(#sleeve_${uid})`}
          stroke="var(--bento-border)"
          strokeWidth="1.2"
        />

        {/* Sleeve Accent Spine */}
        <rect x="0" y="28" width="4" height="116" rx="2" fill={pal.lineAccent} />

        {/* Top Category Chip + Count Chip inside Sleeve */}
        <rect x="16" y="26" width="84" height="20" rx="6" fill={pal.chipFill} />
        <text
          x="58"
          y="39"
          textAnchor="middle"
          fill={pal.chipText}
          fontSize="9"
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="0.9"
        >
          {safeBadge}
        </text>

        {safeCount ? (
          <>
            <rect
              x="176"
              y="26"
              width="54"
              height="20"
              rx="6"
              fill="var(--bento-bg-deep)"
              stroke="var(--bento-border)"
              strokeWidth="0.9"
            />
            <text
              x="203"
              y="39"
              textAnchor="middle"
              fill="var(--bento-text)"
              fontSize="9"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {safeCount}
            </text>
          </>
        ) : (
          <g transform="translate(208, 28)">
            <rect x="0" y="0" width="22" height="16" rx="4" fill="var(--bento-bg-deep)" stroke="var(--bento-border)" strokeWidth="0.7" />
            <path d="M5 6h12M5 10h8" stroke={pal.chipText} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {/* Pack Title Embedded Cleanly Inside Vector Sleeve */}
        <text
          x="16"
          y={line2 ? "76" : "86"}
          fill="var(--bento-text)"
          fontSize={compact ? "16.5" : "15.5"}
          fontWeight="700"
          fontFamily="Space Grotesk, Inter, system-ui, sans-serif"
          letterSpacing="-0.2"
        >
          <tspan x="16">{line1}</tspan>
          {line2 && (
            <tspan x="16" dy="21">
              {line2}
            </tspan>
          )}
        </text>

        {/* Bottom Hairline & Format Subline */}
        <line x1="16" y1="125" x2="230" y2="125" stroke="var(--bento-border)" strokeWidth="1" />
        <text
          x="16"
          y="143"
          fill="var(--bento-muted)"
          fontSize="8.8"
          fontWeight="600"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="0.7"
        >
          {safeSub}
        </text>
      </g>
    </svg>
  );
};
