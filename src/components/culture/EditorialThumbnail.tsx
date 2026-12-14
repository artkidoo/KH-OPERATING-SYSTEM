import React, { useEffect, useMemo, useState } from "react";
import type { CmsBlogPost, CultureFranchiseId, CultureThumbnailStyle } from "../../types";
import { resolveCultureCoverImage } from "./cultureAssets";

const FRANCHISE_LABELS: Record<CultureFranchiseId, string> = {
  the_creative_autopsy: "THE CREATIVE AUTOPSY",
  next_up: "NEXT UP",
  fix_this_brand: "FIX THIS BRAND",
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

function wrapTitleLines(title: string, maxChars = 26, maxLines = 3): string[] {
  const words = String(title || "KH / CULTURE")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return ["KH / CULTURE"];
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  const used = lines.join(" ").split(/\s+/).filter(Boolean).length;
  const remainder = words.slice(used).join(" ");
  if (remainder) {
    lines.push(remainder.length > maxChars + 3 ? `${remainder.slice(0, maxChars).trim()}...` : remainder);
  } else if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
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
    const franchiseLabel =
      (article.franchise && FRANCHISE_LABELS[article.franchise]) ||
      String(article.pillarLabel || "KH / CULTURE").toUpperCase();
    const lines = wrapTitleLines(article.title, 22, 3);

    // Dark oxblood / burgundy red palette matching Pro Creative OS card aesthetic
    const bg = "#260E11";
    const surface = "#361519";
    const ink = "#FAFAFA";
    const muted = "#D4B6B9";
    const rule = "#682228";
    const accent = "#E03E3E";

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
    return {
      seed,
      franchiseLabel,
      lines,
      bg,
      surface,
      ink,
      muted,
      rule,
      accent,
      motif,
      issueIndex,
    };
  }, [article.slug, article.title, article.franchise, article.pillarLabel, article.pillar]);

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
          className={`w-full h-full object-cover ${imgClassName}`}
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
          className={`w-full h-full object-cover ${imgClassName}`}
        />
      </div>
    );
  }

  const { bg, surface, ink, muted, rule, accent, motif, lines, franchiseLabel, seed, issueIndex } =
    generatedSpec;
  const titleStartY = lines.length === 1 ? 265 : lines.length === 2 ? 232 : 204;

  return (
    <div className={`relative w-full overflow-hidden ${aspectClassName} ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1200 630"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={article.title}
        className={`w-full h-full block ${imgClassName}`}
      >
        <defs>
          <linearGradient id={`kh-thumb-bg-${seed}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2E1115" />
            <stop offset="100%" stopColor="#1D0A0C" />
          </linearGradient>
        </defs>
        <rect width="1200" height="630" fill={`url(#kh-thumb-bg-${seed})`} />
        <rect x="20" y="20" width="1160" height="590" rx="18" fill="none" stroke={rule} strokeWidth="2" />
        <line x1="64" y1="94" x2="1136" y2="94" stroke={rule} strokeWidth="1.5" />
        <line x1="64" y1="536" x2="1136" y2="536" stroke={rule} strokeWidth="1.5" />

        {motif === "radar" && (
          <g aria-hidden="true">
            <circle cx="965" cy="295" r="205" fill="none" stroke={rule} strokeWidth="1.5" />
            <circle
              cx="965"
              cy="295"
              r="142"
              fill="none"
              stroke={rule}
              strokeWidth="1.5"
              strokeDasharray="6 8"
            />
            <circle cx="965" cy="295" r="78" fill="none" stroke={accent} strokeWidth="2" />
            <line x1="740" y1="295" x2="1190" y2="295" stroke={rule} strokeWidth="1" />
            <line x1="965" y1="70" x2="965" y2="520" stroke={rule} strokeWidth="1" />
            <circle cx="1024" cy="236" r="10" fill={accent} />
          </g>
        )}

        {motif === "wave" && (
          <g aria-hidden="true">
            <rect x="768" y="132" width="368" height="292" fill="none" stroke={rule} strokeWidth="1.5" />
            {Array.from({ length: 13 }, (_, idx) => {
              const h = Math.max(42, Math.min(185, 42 + (((seed >> (idx % 12)) + idx * 37) % 185)));
              const x = 794 + idx * 25;
              const y = Math.max(132, 392 - h);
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
            <rect x="795" y="122" width="336" height="336" fill={surface} stroke={rule} strokeWidth="1.5" />
            <line x1="907" y1="122" x2="907" y2="458" stroke={rule} strokeWidth="1.2" />
            <line x1="1019" y1="122" x2="1019" y2="458" stroke={rule} strokeWidth="1.2" />
            <line x1="795" y1="234" x2="1131" y2="234" stroke={rule} strokeWidth="1.2" />
            <line x1="795" y1="346" x2="1131" y2="346" stroke={rule} strokeWidth="1.2" />
            <rect x="907" y="234" width="112" height="112" fill={accent} />
            <circle cx="851" cy="178" r="24" fill={ink} />
          </g>
        )}

        {motif === "monolith" && (
          <g aria-hidden="true">
            <polygon points="810,458 972,118 1134,458" fill={surface} stroke={rule} strokeWidth="1.5" />
            <rect x="866" y="206" width="212" height="212" fill="none" stroke={accent} strokeWidth="2" />
            <rect x="932" y="272" width="80" height="80" fill={accent} />
          </g>
        )}

        {motif === "specimen" && (
          <g aria-hidden="true">
            <rect x="786" y="124" width="346" height="328" fill={surface} stroke={rule} strokeWidth="1.5" />
            <line x1="786" y1="210" x2="1132" y2="210" stroke={rule} strokeWidth="1" />
            <line x1="959" y1="124" x2="959" y2="452" stroke={rule} strokeWidth="1" />
            <circle cx="959" cy="300" r="94" fill="none" stroke={accent} strokeWidth="2" />
            <circle cx="959" cy="300" r="14" fill={accent} />
          </g>
        )}

        {motif === "document" && (
          <g aria-hidden="true">
            <rect x="830" y="118" width="270" height="340" fill={surface} stroke={rule} strokeWidth="1.5" rx="4" />
            <rect x="860" y="150" width="120" height="12" fill={accent} rx="2" />
            <line x1="860" y1="190" x2="1070" y2="190" stroke={rule} strokeWidth="2" strokeDasharray="4 4" />
            <line x1="860" y1="220" x2="1040" y2="220" stroke={rule} strokeWidth="2" />
            <line x1="860" y1="250" x2="1010" y2="250" stroke={rule} strokeWidth="2" />
            <rect x="860" y="290" width="210" height="110" fill={bg} stroke={rule} strokeWidth="1" />
            <circle cx="910" cy="345" r="22" fill={accent} />
          </g>
        )}

        <rect x="64" y="42" width="14" height="14" fill={accent} />
        <text
          x="90"
          y="55"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="16"
          fontWeight="700"
          letterSpacing="3.2"
          fill={ink}
        >
          KH / CULTURE · NO.{issueIndex}
        </text>
        <text
          x="1136"
          y="55"
          textAnchor="end"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="15"
          fontWeight="700"
          letterSpacing="2.4"
          fill={accent}
        >
          {franchiseLabel}
        </text>

        {lines.map((line, idx) => (
          <text
            key={idx}
            x="64"
            y={titleStartY + idx * 62}
            fontFamily="Space Grotesk, system-ui, -apple-system, sans-serif"
            fontSize="48"
            fontWeight="800"
            letterSpacing="-1.1"
            fill={ink}
          >
            {line}
          </text>
        ))}

        <text
          x="64"
          y="580"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="16"
          fontWeight="600"
          letterSpacing="1.2"
          fill={muted}
        >
          BY {(article.author?.name || "KEEDOHUB EDITORIAL").toUpperCase()}
        </text>
        <text
          x="1136"
          y="580"
          textAnchor="end"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="16"
          fontWeight="700"
          letterSpacing="1.5"
          fill={ink}
        >
          {(article.readTime || "5 MIN READ").toUpperCase()}
        </text>
      </svg>
    </div>
  );
};
