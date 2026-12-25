import React, { useEffect, useMemo, useState } from "react";
import type { CmsBlogPost, CultureFranchiseId, CultureThumbnailStyle } from "../../types";
import { resolveCultureCoverImage } from "./cultureAssets";

const FRANCHISE_LABELS: Record<CultureFranchiseId, string> = {
  the_creative_autopsy: "THE CREATIVE AUTOPSY",
  next_up: "NEXT UP",
  fix_this_brand: "IDENTITY & VISUAL AUDIT",
  kh_creative_challenge: "KH CREATIVE CHALLENGE",
  opportunity_radar: "OPPORTUNITY RADAR",
  creative_drop: "CREATIVE DROP",
  creative_futures: "CREATIVE FUTURES",
};

export function isSafeClientCoverUrl(raw?: string | null): boolean {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:image/svg") ||
    lower.startsWith("data:text/")
  ) {
    return false;
  }
  if (lower.startsWith("data:image/")) {
    return /^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=]+$/i.test(trimmed);
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  return lower.startsWith("https://") || lower.startsWith("http://");
}

function hashSlugSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface AdaptiveTitleLayout {
  lines: string[];
  fontSize: number;
  lineHeight: number;
}

function wrapLinesStrictly(words: string[], maxChars: number): string[] {
  const lines: string[] = [];
  let current = "";

  for (const rawWord of words) {
    // Split oversized single words safely only if they exceed safe column width
    if (rawWord.length > maxChars) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let i = 0; i < rawWord.length; i += maxChars) {
        lines.push(rawWord.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${rawWord}` : rawWord;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = rawWord;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Dynamically selects font scale and wrap width so short, medium, and long
 * article titles fit cleanly inside the 640px left column without clipping.
 */
function buildAdaptiveTitleLayout(title: string): AdaptiveTitleLayout {
  const clean = String(title || "KH / CULTURE").trim().replace(/\s+/g, " ");
  const words = clean.split(" ").filter(Boolean);
  if (words.length === 0) {
    return { lines: ["KH / CULTURE"], fontSize: 48, lineHeight: 58 };
  }

  const tiers: Array<{ maxChars: number; maxLines: number; fontSize: number; lineHeight: number }> = [
    { maxChars: 18, maxLines: 3, fontSize: 48, lineHeight: 58 },
    { maxChars: 22, maxLines: 4, fontSize: 42, lineHeight: 52 },
    { maxChars: 26, maxLines: 5, fontSize: 36, lineHeight: 45 },
    { maxChars: 31, maxLines: 6, fontSize: 31, lineHeight: 39 },
  ];

  for (const tier of tiers) {
    const wrapped = wrapLinesStrictly(words, tier.maxChars);
    if (wrapped.length <= tier.maxLines) {
      return {
        lines: wrapped,
        fontSize: tier.fontSize,
        lineHeight: tier.lineHeight,
      };
    }
  }

  const fallbackTier = tiers[tiers.length - 1];
  const allLines = wrapLinesStrictly(words, fallbackTier.maxChars);
  const clamped = allLines.slice(0, fallbackTier.maxLines);
  if (allLines.length > fallbackTier.maxLines) {
    const lastIdx = clamped.length - 1;
    clamped[lastIdx] = `${clamped[lastIdx].slice(0, Math.max(8, fallbackTier.maxChars - 3)).trim()}...`;
  }
  return {
    lines: clamped,
    fontSize: fallbackTier.fontSize,
    lineHeight: fallbackTier.lineHeight,
  };
}

export interface EditorialThumbnailProps {
  article: Pick<CmsBlogPost, "slug" | "title" | "pillar"> &
    Partial<
      Pick<
        CmsBlogPost,
        | "pillarLabel"
        | "franchise"
        | "readTime"
        | "author"
        | "coverImageUrl"
        | "coverImageKey"
        | "thumbnailSvg"
        | "thumbnailStyle"
        | "coverCaption"
      >
    >;
  aspectClassName?: string;
  className?: string;
  imgClassName?: string;
  lazy?: boolean;
  forceGenerated?: boolean;
  styleOverride?: CultureThumbnailStyle;
}

export const EditorialThumbnail: React.FC<EditorialThumbnailProps> = ({
  article,
  aspectClassName = "aspect-[16/10]",
  className = "",
  imgClassName = "",
  lazy = true,
  forceGenerated = false,
  styleOverride,
}) => {
  const [uploadedFailed, setUploadedFailed] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    setUploadedFailed(false);
    setPhotoFailed(false);
  }, [article.coverImageUrl, article.coverImageKey, article.slug, styleOverride]);

  const effectiveStyle: CultureThumbnailStyle = styleOverride || article.thumbnailStyle || "auto";
  const hasValidUpload = !forceGenerated && isSafeClientCoverUrl(article.coverImageUrl) && !uploadedFailed;
  const useStudioPhoto =
    !forceGenerated && !hasValidUpload && effectiveStyle === "editorial_photo" && !photoFailed;

  const studioAsset = useMemo(() => resolveCultureCoverImage(article), [article]);

  const generatedSpec = useMemo(() => {
    const seed = hashSlugSeed(article.slug || article.title || "kh-culture");
    const rawFranchise =
      (article.franchise && FRANCHISE_LABELS[article.franchise]) ||
      String(article.pillarLabel || "KH / CULTURE").toUpperCase();
    const franchiseLabel = rawFranchise.length > 26 ? `${rawFranchise.slice(0, 24).trim()}...` : rawFranchise;
    const titleLayout = buildAdaptiveTitleLayout(article.title);

    // Obsidian, Deep Black, Charcoal, and Midnight Slate editorial monograph palettes (all dark)
    const palettes = [
      {
        bg: "#080808",
        surface: "#171717",
        ink: "#FAFAFA",
        muted: "#A1A1AA",
        rule: "#252525",
        accent: "#FF1E1E",
      },
      {
        bg: "#0B0B0B",
        surface: "#171717",
        ink: "#F1EEE7",
        muted: "#B5B0A4",
        rule: "#2A2A2A",
        accent: "#FF1E1E",
      },
      {
        bg: "#171717",
        surface: "#252525",
        ink: "#FAFAFA",
        muted: "#A1A1AA",
        rule: "#333333",
        accent: "#FF1E1E",
      },
      {
        bg: "#111215",
        surface: "#1D1F24",
        ink: "#F5F2EB",
        muted: "#9CA3AF",
        rule: "#2D3039",
        accent: "#FF1E1E",
      },
    ];
    const palette = palettes[seed % palettes.length];
    const { bg, surface, ink, muted, rule, accent } = palette;

    const titleLower = (article.title || "").toLowerCase();
    const motif =
      titleLower.includes("radar") || article.franchise === "opportunity_radar"
        ? "radar"
        : titleLower.includes("wave") || titleLower.includes("audio") || titleLower.includes("acoustic") || article.franchise === "next_up"
        ? "wave"
        : titleLower.includes("agreement") || titleLower.includes("contract") || titleLower.includes("split") || titleLower.includes("proposal") || titleLower.includes("invoice") || titleLower.includes("document") || titleLower.includes("framework")
        ? "document"
        : titleLower.includes("brand") || titleLower.includes("identity") || titleLower.includes("system") || article.franchise === "fix_this_brand"
        ? "swiss_grid"
        : titleLower.includes("cover") || titleLower.includes("sleeve") || titleLower.includes("autopsy") || article.franchise === "the_creative_autopsy"
        ? "specimen"
        : seed % 3 === 0
        ? "monolith"
        : seed % 3 === 1
        ? "wave"
        : "swiss_grid";

    const issueIndex = String((seed % 89) + 10).padStart(2, "0");
    const authorText = `BY ${(article.author?.name || "KEEDOHUB EDITORIAL").toUpperCase()}`;
    const safeAuthorText = authorText.length > 34 ? `${authorText.slice(0, 31).trim()}...` : authorText;

    return {
      seed,
      franchiseLabel,
      titleLayout,
      safeAuthorText,
      bg,
      surface,
      ink,
      muted,
      rule,
      accent,
      motif,
      issueIndex,
    };
  }, [article.slug, article.title, article.franchise, article.pillarLabel, article.author?.name]);

  if (hasValidUpload && article.coverImageUrl) {
    return (
      <div className={`relative w-full overflow-hidden bg-[var(--bento-elevated)] ${aspectClassName} ${className}`}>
        <img
          src={article.coverImageUrl}
          alt={article.coverCaption || article.title}
          loading={lazy ? "lazy" : "eager"}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setUploadedFailed(true)}
          className={`w-full h-full object-cover object-center ${imgClassName}`}
        />
      </div>
    );
  }

  if (useStudioPhoto) {
    return (
      <div className={`relative w-full overflow-hidden bg-[var(--bento-elevated)] ${aspectClassName} ${className}`}>
        <img
          src={studioAsset.src}
          alt={article.coverCaption || studioAsset.alt}
          loading={lazy ? "lazy" : "eager"}
          decoding="async"
          onError={() => setPhotoFailed(true)}
          className={`w-full h-full object-cover object-center ${imgClassName}`}
        />
      </div>
    );
  }

  const {
    bg,
    surface,
    ink,
    muted,
    rule,
    accent,
    motif,
    titleLayout,
    franchiseLabel,
    safeAuthorText,
    seed,
    issueIndex,
  } = generatedSpec;

  // Content area vertically spans y=114..636 (height 522); vertically center multi-line headline cleanly
  const contentMidY = 375;
  const totalBlockHeight = (titleLayout.lines.length - 1) * titleLayout.lineHeight;
  const firstBaselineY = Math.round(contentMidY - totalBlockHeight / 2 + titleLayout.fontSize * 0.32);

  return (
    <div
      style={{ backgroundColor: bg }}
      className={`relative w-full overflow-hidden ${aspectClassName} ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1200 750"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={article.title}
        className={`w-full h-full block ${imgClassName}`}
      >
        <rect width="1200" height="750" fill={bg} />
        <rect x="24" y="24" width="1152" height="702" rx="8" fill="none" stroke={rule} strokeWidth="2" />
        <line x1="60" y1="104" x2="1140" y2="104" stroke={rule} strokeWidth="1.5" />
        <line x1="60" y1="646" x2="1140" y2="646" stroke={rule} strokeWidth="1.5" />

        {/* Bounded Right-Side Geometric Artwork Zone (x: 750..1136, y: 136..614) */}
        {motif === "radar" && (
          <g aria-hidden="true">
            <circle cx="945" cy="375" r="188" fill="none" stroke={rule} strokeWidth="1.5" />
            <circle
              cx="945"
              cy="375"
              r="130"
              fill="none"
              stroke={rule}
              strokeWidth="1.5"
              strokeDasharray="6 8"
            />
            <circle cx="945" cy="375" r="72" fill="none" stroke={accent} strokeWidth="2" />
            <line x1="746" y1="375" x2="1140" y2="375" stroke={rule} strokeWidth="1" />
            <line x1="945" y1="168" x2="945" y2="582" stroke={rule} strokeWidth="1" />
            <circle cx="1002" cy="318" r="10" fill={accent} />
          </g>
        )}

        {motif === "wave" && (
          <g aria-hidden="true">
            <rect x="760" y="185" width="376" height="380" fill="none" stroke={rule} strokeWidth="1.5" />
            {Array.from({ length: 13 }, (_, idx) => {
              const h = Math.max(48, Math.min(260, 48 + (((seed >> (idx % 12)) + idx * 41) % 240)));
              const x = 786 + idx * 25;
              const y = Math.max(210, 520 - h);
              const highlight = idx === 5 || idx === 9;
              return (
                <rect
                  key={idx}
                  x={x}
                  y={y}
                  width="14"
                  height={h}
                  fill={highlight ? accent : surface}
                  stroke={highlight ? accent : rule}
                  strokeWidth="1"
                />
              );
            })}
          </g>
        )}

        {motif === "swiss_grid" && (
          <g aria-hidden="true">
            <rect x="780" y="207" width="336" height="336" fill={surface} stroke={rule} strokeWidth="1.5" />
            <line x1="892" y1="207" x2="892" y2="543" stroke={rule} strokeWidth="1.2" />
            <line x1="1004" y1="207" x2="1004" y2="543" stroke={rule} strokeWidth="1.2" />
            <line x1="780" y1="319" x2="1116" y2="319" stroke={rule} strokeWidth="1.2" />
            <line x1="780" y1="431" x2="1116" y2="431" stroke={rule} strokeWidth="1.2" />
            <rect x="892" y="319" width="112" height="112" fill={accent} />
            <circle cx="836" cy="263" r="24" fill={ink} />
          </g>
        )}

        {motif === "monolith" && (
          <g aria-hidden="true">
            <polygon points="784,548 948,188 1112,548" fill={surface} stroke={rule} strokeWidth="1.5" />
            <rect x="842" y="286" width="212" height="212" fill="none" stroke={accent} strokeWidth="2" />
            <rect x="908" y="352" width="80" height="80" fill={accent} />
          </g>
        )}

        {motif === "specimen" && (
          <g aria-hidden="true">
            <rect x="774" y="198" width="348" height="354" fill={surface} stroke={rule} strokeWidth="1.5" />
            <line x1="774" y1="286" x2="1122" y2="286" stroke={rule} strokeWidth="1" />
            <line x1="948" y1="198" x2="948" y2="552" stroke={rule} strokeWidth="1" />
            <circle cx="948" cy="396" r="96" fill="none" stroke={accent} strokeWidth="2" />
            <circle cx="948" cy="396" r="14" fill={accent} />
          </g>
        )}

        {motif === "document" && (
          <g aria-hidden="true">
            <rect x="812" y="182" width="276" height="386" fill={surface} stroke={rule} strokeWidth="1.5" rx="4" />
            <rect x="844" y="218" width="128" height="12" fill={accent} rx="2" />
            <line x1="844" y1="262" x2="1056" y2="262" stroke={rule} strokeWidth="2" strokeDasharray="4 4" />
            <line x1="844" y1="294" x2="1028" y2="294" stroke={rule} strokeWidth="2" />
            <line x1="844" y1="326" x2="996" y2="326" stroke={rule} strokeWidth="2" />
            <rect x="844" y="372" width="212" height="136" fill={bg} stroke={rule} strokeWidth="1" />
            <circle cx="904" cy="440" r="24" fill={accent} />
          </g>
        )}

        {/* Top Editorial Masthead Row */}
        <rect x="60" y="52" width="14" height="14" fill={accent} />
        <text
          x="86"
          y="65"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="16"
          fontWeight="700"
          letterSpacing="3"
          fill={ink}
        >
          KH / CULTURE · NO.{issueIndex}
        </text>
        <text
          x="1140"
          y="65"
          textAnchor="end"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="15"
          fontWeight="700"
          letterSpacing="2"
          fill={accent}
        >
          {franchiseLabel}
        </text>

        {/* Left Safe Typography Column (x: 60..710, vertically centered) */}
        {titleLayout.lines.map((line, idx) => (
          <text
            key={idx}
            x="60"
            y={firstBaselineY + idx * titleLayout.lineHeight}
            fontFamily="Space Grotesk, system-ui, -apple-system, sans-serif"
            fontSize={titleLayout.fontSize}
            fontWeight="800"
            letterSpacing="-0.8"
            fill={ink}
          >
            {line}
          </text>
        ))}

        {/* Bottom Attribution Row */}
        <text
          x="60"
          y="694"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="16"
          fontWeight="600"
          letterSpacing="1.1"
          fill={muted}
        >
          {safeAuthorText}
        </text>
        <text
          x="1140"
          y="694"
          textAnchor="end"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="16"
          fontWeight="700"
          letterSpacing="1.4"
          fill={ink}
        >
          {(article.readTime || "5 MIN READ").toUpperCase()}
        </text>
      </svg>
    </div>
  );
};
