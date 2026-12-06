import React from "react";
import { jsPDF } from "jspdf";
import {
  BrandRoomFormatMeta,
  BrandRoomLayoutId,
  BrandRoomPaletteMeta,
} from "../../types";

export interface BrandRoomRenderSpec {
  eyebrow: string;
  headline: string;
  subheadline: string;
  bodyCopy: string;
  ctaLabel: string;
  layoutId: BrandRoomLayoutId;
  categoryLabel?: string;
}

function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cleanBrandCopy(str: string): string {
  return String(str || "").replace(/\s*\/\/\s*/g, " · ").replace(/\s+/g, " ").trim();
}

export function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (!cleaned || maxLines <= 0) return [];
  const safeMaxChars = Math.max(8, Math.floor(maxCharsPerLine));
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= safeMaxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (word.length > safeMaxChars) {
        current = word.slice(0, Math.max(4, safeMaxChars - 1)) + "…";
      } else {
        current = word;
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 4) {
    const last = lines[maxLines - 1];
    if (last && !last.endsWith("…")) {
      lines[maxLines - 1] = last.replace(/[.,;:!?]?$/, "") + "…";
    }
  }
  return lines;
}

function slugifyFilename(title: string): string {
  return (
    String(title || "keedohub-brand-asset")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) || "keedohub-brand-asset"
  );
}

interface ComputedLayout {
  w: number;
  h: number;
  isWide: boolean;
  isPortrait: boolean;
  isVertical9x16: boolean;
  isCentered: boolean;
  isSplit: boolean;
  isManifesto: boolean;
  padX: number;
  padYTop: number;
  padYBottom: number;
  scale: number;
  textAnchor: "start" | "middle";
  anchorX: number;
  textColumnX: number;
  availableTextWidth: number;
  topBarY: number;
  topRuleY: number;
  eyebrowY: number;
  eyebrowText: string;
  headlineStartY: number;
  headlineSize: number;
  headlineLineHeight: number;
  headlineLines: string[];
  afterHeadlineY: number;
  subSize: number;
  subLineHeight: number;
  subLines: string[];
  afterSubY: number;
  bodySize: number;
  bodyLineHeight: number;
  bodyLines: string[];
  eyebrowSize: number;
  specStripY: number;
  specStripH: number;
  ctaX: number;
  ctaY: number;
  ctaW: number;
  ctaH: number;
  footerY: number;
  splitX: number;
  categoryHeaderLabel: string;
}

function computeBrandRoomLayout(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta
): ComputedLayout {
  const w = Math.max(320, Number(format.width) || 1080);
  const h = Math.max(320, Number(format.height) || 1080);
  const isVertical9x16 = format.aspectRatio === "9:16";
  const isPortrait = h > w * 1.15;
  const isWide = w > h * 1.35;
  const scale = Math.min(w, h) / 1080;

  const isCentered = spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric";
  const isSplit = spec.layoutId === "split_showcase";
  const isManifesto = spec.layoutId === "manifesto_column";

  const padX = Math.round(w * 0.082);
  const letterboxH = spec.layoutId === "cinematic_banner" ? Math.round(h * 0.088) : 0;

  // Enforce generous vertical safe zones on 9:16 (Stories/Reels/TikTok) and letterbox formats
  const padYTop = isVertical9x16
    ? Math.round(h * 0.13)
    : spec.layoutId === "cinematic_banner"
    ? Math.max(Math.round(h * 0.115), letterboxH + Math.round(24 * scale))
    : Math.round(h * 0.08);
  const padYBottom = isVertical9x16
    ? Math.round(h * 0.13)
    : spec.layoutId === "cinematic_banner"
    ? Math.max(Math.round(h * 0.115), letterboxH + Math.round(24 * scale))
    : Math.round(h * 0.08);

  const splitX = isSplit ? Math.round(w * (isWide ? 0.57 : 0.61)) : w;
  const manifestoGutterOffset = isManifesto ? Math.round(44 * scale) : 0;
  const textColumnX = isCentered ? padX : padX + manifestoGutterOffset;
  const rightBoundary = isSplit ? splitX - Math.round(30 * scale) : w - padX;
  const availableTextWidth = Math.max(180, rightBoundary - textColumnX);

  const textAnchor: "start" | "middle" = isCentered ? "middle" : "start";
  const anchorX = isCentered ? w / 2 : textColumnX;

  const topBarY = padYTop;
  const topRuleY = topBarY + Math.round(38 * scale);
  const footerY = h - padYBottom;

  const ctaH = Math.round((isWide ? 52 : 56) * scale);
  const ctaLabelText = cleanBrandCopy(spec.ctaLabel || "Open Workspace");
  const ctaW = Math.min(
    isSplit ? availableTextWidth : w - padX * 2,
    Math.max(230 * scale, ctaLabelText.length * 13 * scale + 82 * scale)
  );
  const ctaY = footerY - Math.round(36 * scale) - ctaH;
  const ctaX = isCentered ? (w - ctaW) / 2 : textColumnX;

  const specStripH = spec.layoutId === "product_release_grid" ? Math.round((isWide ? 56 : 72) * scale) : 0;
  const specStripY = specStripH > 0 ? ctaY - specStripH - Math.round(20 * scale) : ctaY;
  const maxTextBottomY = (specStripH > 0 ? specStripY : ctaY) - Math.round(28 * scale);

  const contentMinTopY =
    spec.layoutId === "cinematic_banner"
      ? topRuleY + Math.round((isWide ? 58 : 180) * scale)
      : isCentered
      ? topRuleY + Math.round((isWide ? 56 : 115) * scale)
      : topRuleY + Math.round(52 * scale);

  let headlineSize = Math.round(
    (isWide ? 54 : isPortrait ? 68 : 64) *
      scale *
      (spec.layoutId === "monolith_quote" ? 0.92 : isSplit ? 0.88 : 1)
  );
  const subSize = Math.round((isWide ? 23 : 28) * scale);
  const bodySize = Math.round((isWide ? 18 : 21) * scale);
  const eyebrowSize = Math.round((isWide ? 17 : 18) * scale);

  const eyebrowText = cleanBrandCopy(spec.eyebrow || "KEEDOHUB · CREATIVE OS").toUpperCase();
  const categoryHeaderLabel = cleanBrandCopy(spec.categoryLabel || "STUDIO").toUpperCase();

  // Compute character capacities directly from availableTextWidth so no line ever overflows horizontally
  const calcChars = (pxSize: number, avgGlyphFactor: number) =>
    Math.max(10, Math.floor(availableTextWidth / (pxSize * avgGlyphFactor)));

  let maxHlLines = isWide ? 2 : 4;
  let maxSubLines = isWide ? 2 : 3;
  let maxBodyLines = isWide ? 0 : 3;

  let headlineLines: string[] = [];
  let subLines: string[] = [];
  let bodyLines: string[] = [];
  let headlineLineHeight = Math.round(headlineSize * 1.12);
  let subLineHeight = Math.round(subSize * 1.34);
  let bodyLineHeight = Math.round(bodySize * 1.38);

  // Adaptive vertical solver: shrinks body -> sub -> headline scale until guaranteed inside [contentMinTopY, maxTextBottomY]
  const safeHeadline = cleanBrandCopy(spec.headline || "KeedoHub Creative Operating System");
  const safeSub = cleanBrandCopy(spec.subheadline);
  const safeBody = cleanBrandCopy(spec.bodyCopy);

  for (let pass = 0; pass < 6; pass++) {
    const hlFactor = pass >= 4 ? 0.84 : pass >= 3 ? 0.92 : 1;
    const curHlSize = Math.round(headlineSize * hlFactor);
    headlineLineHeight = Math.round(curHlSize * 1.12);

    headlineLines = wrapTextLines(safeHeadline, calcChars(curHlSize, 0.54), maxHlLines);
    subLines = wrapTextLines(safeSub, calcChars(subSize, 0.51), maxSubLines);
    bodyLines = maxBodyLines > 0 ? wrapTextLines(safeBody, calcChars(bodySize, 0.49), maxBodyLines) : [];

    const totalNeeded =
      Math.round(52 * scale) +
      Math.max(1, headlineLines.length) * headlineLineHeight +
      (subLines.length > 0 ? Math.round(16 * scale) + subLines.length * subLineHeight : 0) +
      (bodyLines.length > 0 ? Math.round(16 * scale) + bodyLines.length * bodyLineHeight : 0);

    if (contentMinTopY + totalNeeded <= maxTextBottomY || pass === 5) {
      headlineSize = curHlSize;
      break;
    }

    if (maxBodyLines > 1) {
      maxBodyLines = 1;
    } else if (maxBodyLines === 1) {
      maxBodyLines = 0;
    } else if (maxSubLines > 1) {
      maxSubLines = 1;
    } else if (maxHlLines > 2 && pass >= 2) {
      maxHlLines = 3;
    }
  }

  // Re-center vertically inside available canvas stage for centered & portrait compositions
  const stackHeight =
    Math.round(52 * scale) +
    Math.max(1, headlineLines.length) * headlineLineHeight +
    (subLines.length > 0 ? Math.round(16 * scale) + subLines.length * subLineHeight : 0) +
    (bodyLines.length > 0 ? Math.round(16 * scale) + bodyLines.length * bodyLineHeight : 0);

  const availableZoneH = Math.max(0, maxTextBottomY - contentMinTopY);
  const eyebrowY =
    isCentered || isVertical9x16
      ? Math.round(contentMinTopY + Math.max(0, availableZoneH - stackHeight) * 0.42)
      : spec.layoutId === "cinematic_banner"
      ? Math.round(Math.max(contentMinTopY, maxTextBottomY - stackHeight - Math.round(18 * scale)))
      : contentMinTopY;

  const headlineStartY = eyebrowY + Math.round(52 * scale);
  const afterHeadlineY =
    headlineStartY + Math.max(1, headlineLines.length) * headlineLineHeight + Math.round(12 * scale);
  const afterSubY =
    afterHeadlineY +
    (subLines.length > 0 ? subLines.length * subLineHeight + Math.round(14 * scale) : 0);

  return {
    w,
    h,
    isWide,
    isPortrait,
    isVertical9x16,
    isCentered,
    isSplit,
    isManifesto,
    padX,
    padYTop,
    padYBottom,
    scale,
    textAnchor,
    anchorX,
    textColumnX,
    availableTextWidth,
    topBarY,
    topRuleY,
    eyebrowY,
    eyebrowText,
    headlineStartY,
    headlineSize,
    headlineLineHeight,
    headlineLines,
    afterHeadlineY,
    subSize,
    subLineHeight,
    subLines,
    afterSubY,
    bodySize,
    bodyLineHeight,
    bodyLines,
    eyebrowSize,
    specStripY,
    specStripH,
    ctaX,
    ctaY,
    ctaW,
    ctaH,
    footerY,
    splitX,
    categoryHeaderLabel,
  };
}

export const BrandRoomArtboard: React.FC<{
  spec: BrandRoomRenderSpec;
  format: BrandRoomFormatMeta;
  palette: BrandRoomPaletteMeta;
  showGuides?: boolean;
  className?: string;
}> = ({ spec, format, palette, showGuides = false, className = "" }) => {
  const L = computeBrandRoomLayout(spec, format);
  const s = L.scale;

  // Equalizer / waveform bar heights for kinetic_poster
  const kineticBars = [0.42, 0.78, 0.56, 0.94, 0.64, 0.86, 0.48, 0.7];

  return (
    <svg
      viewBox={`0 0 ${L.w} ${L.h}`}
      role="img"
      aria-label={`Brand Room preview for ${spec.headline || "KeedoHub campaign asset"}`}
      className={`w-full h-auto block select-none ${className}`}
    >
      <defs>
        <linearGradient id={`bg-${palette.id}-${spec.layoutId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.background} />
          <stop offset="100%" stopColor={palette.surface} />
        </linearGradient>
        <radialGradient id={`glow-${palette.id}-${spec.layoutId}`} cx="80%" cy="22%" r="65%">
          <stop offset="0%" stopColor={palette.accent} stopOpacity="0.28" />
          <stop offset="100%" stopColor={palette.background} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x={0} y={0} width={L.w} height={L.h} fill={`url(#bg-${palette.id}-${spec.layoutId})`} />
      <rect x={0} y={0} width={L.w} height={L.h} fill={`url(#glow-${palette.id}-${spec.layoutId})`} />

      {/* Layout Geometry Layers */}
      {spec.layoutId === "kinetic_poster" && (
        <g>
          <polygon
            points={`${L.w * 0.46},0 ${L.w},0 ${L.w},${L.h * 0.76} ${L.w * 0.14},${L.h}`}
            fill={palette.accent}
            opacity={0.14}
          />
          <line
            x1={0}
            y1={L.h * 0.8}
            x2={L.w}
            y2={L.h * 0.34}
            stroke={palette.accent}
            strokeOpacity={0.55}
            strokeWidth={3 * s}
          />
          {kineticBars.map((ratio, idx) => {
            const barW = 10 * s;
            const barGap = 8 * s;
            const barMaxH = 120 * s;
            const bx = L.w - L.padX - (kineticBars.length - idx) * (barW + barGap);
            const bh = barMaxH * ratio;
            const by = L.footerY - 40 * s - bh;
            return (
              <rect
                key={`kbar-${idx}`}
                x={bx}
                y={by}
                width={barW}
                height={bh}
                rx={3 * s}
                fill={idx % 2 === 0 ? palette.accent : palette.textMuted}
                opacity={idx % 2 === 0 ? 0.5 : 0.25}
              />
            );
          })}
        </g>
      )}

      {L.isSplit && (
        <g>
          <rect x={L.splitX} y={0} width={L.w - L.splitX} height={L.h} fill={palette.surface} opacity={0.88} />
          <line x1={L.splitX} y1={0} x2={L.splitX} y2={L.h} stroke={palette.accent} strokeWidth={3 * s} />
          {/* Right-column stylized KeedoHub OS Workspace System Stack */}
          {[
            { tag: "01", title: "DNA MEMORY", sub: "Synced Context", active: true },
            { tag: "02", title: "STUDIO BRIEF", sub: "Active Queue", active: false },
            { tag: "03", title: "DELIVERABLE", sub: "QC Approved", active: true },
          ].map((item, idx) => {
            const cardW = L.w - L.splitX - L.padX * 0.75;
            const cardX = L.splitX + (L.w - L.splitX - cardW) / 2;
            const cardH = Math.round((L.isWide ? 72 : 96) * s);
            const cardGap = Math.round(16 * s);
            const startY = Math.round(L.h * 0.5 - (cardH * 3 + cardGap * 2) / 2);
            const cy = startY + idx * (cardH + cardGap);
            return (
              <g key={item.tag}>
                <rect
                  x={cardX}
                  y={cy}
                  width={cardW}
                  height={cardH}
                  rx={12 * s}
                  fill={palette.background}
                  fillOpacity={0.75}
                  stroke={item.active ? palette.accent : palette.textMuted}
                  strokeOpacity={item.active ? 0.65 : 0.28}
                  strokeWidth={1.5 * s}
                />
                <text
                  x={cardX + 16 * s}
                  y={cy + 28 * s}
                  fill={palette.accent}
                  fontSize={13 * s}
                  fontWeight={700}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {item.tag} · OS NODE
                </text>
                <text
                  x={cardX + 16 * s}
                  y={cy + 52 * s}
                  fill={palette.textPrimary}
                  fontSize={16 * s}
                  fontWeight={700}
                  fontFamily="Space Grotesk, Inter, sans-serif"
                >
                  {item.title}
                </text>
                {!L.isWide && (
                  <text
                    x={cardX + 16 * s}
                    y={cy + 74 * s}
                    fill={palette.textMuted}
                    fontSize={13 * s}
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {item.sub}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}

      {(spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric") && (
        <g>
          <circle
            cx={L.w / 2}
            cy={L.h / 2}
            r={Math.min(L.w, L.h) * 0.36}
            fill="none"
            stroke={palette.accent}
            strokeOpacity={0.34}
            strokeWidth={2 * s}
            strokeDasharray={spec.layoutId === "monolith_quote" ? "10 8" : undefined}
          />
          {spec.layoutId === "spotlight_metric" && (
            <circle
              cx={L.w / 2}
              cy={L.h / 2}
              r={Math.min(L.w, L.h) * 0.25}
              fill="none"
              stroke={palette.textMuted}
              strokeOpacity={0.18}
              strokeWidth={1.5 * s}
            />
          )}
          <rect
            x={L.padX * 0.65}
            y={L.padYTop * 0.78}
            width={L.w - L.padX * 1.3}
            height={L.h - L.padYTop * 0.78 - L.padYBottom * 0.78}
            fill="none"
            stroke={palette.textMuted}
            strokeOpacity={0.26}
            strokeWidth={1.5 * s}
          />
          {spec.layoutId === "monolith_quote" && (
            <text
              x={L.w / 2}
              y={L.eyebrowY - 26 * s}
              textAnchor="middle"
              fill={palette.accent}
              fillOpacity={0.55}
              fontSize={64 * s}
              fontWeight={800}
              fontFamily="Georgia, serif"
            >
              “
            </text>
          )}
        </g>
      )}

      {(spec.layoutId === "swiss_editorial" || spec.layoutId === "product_release_grid") && (
        <g opacity={0.28}>
          <line x1={L.padX} y1={0} x2={L.padX} y2={L.h} stroke={palette.textMuted} strokeWidth={1 * s} />
          <line x1={L.w - L.padX} y1={0} x2={L.w - L.padX} y2={L.h} stroke={palette.textMuted} strokeWidth={1 * s} />
          {spec.layoutId === "product_release_grid" && (
            <line
              x1={L.w / 2}
              y1={L.topRuleY}
              x2={L.w / 2}
              y2={L.specStripY - 12 * s}
              stroke={palette.textMuted}
              strokeWidth={1 * s}
            />
          )}
        </g>
      )}

      {L.isManifesto && (
        <g>
          <line
            x1={L.padX + 20 * s}
            y1={L.topRuleY + 20 * s}
            x2={L.padX + 20 * s}
            y2={L.ctaY + L.ctaH}
            stroke={palette.accent}
            strokeOpacity={0.55}
            strokeWidth={2 * s}
          />
          <text x={L.padX} y={L.eyebrowY} fill={palette.accent} fontSize={14 * s} fontWeight={700} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
            01
          </text>
          <text x={L.padX} y={L.headlineStartY} fill={palette.textMuted} fontSize={14 * s} fontWeight={700} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
            02
          </text>
          {L.subLines.length > 0 && (
            <text x={L.padX} y={L.afterHeadlineY} fill={palette.textMuted} fontSize={14 * s} fontWeight={700} fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
              03
            </text>
          )}
        </g>
      )}

      {spec.layoutId === "cinematic_banner" && (
        <g>
          <rect x={0} y={0} width={L.w} height={Math.round(L.h * 0.088)} fill="#000000" opacity={0.78} />
          <rect x={0} y={L.h - Math.round(L.h * 0.088)} width={L.w} height={Math.round(L.h * 0.088)} fill="#000000" opacity={0.78} />
        </g>
      )}

      {/* Header Wordmark + Aspect Tag */}
      <g>
        <rect x={L.padX} y={L.topBarY - 2 * s} width={28 * s} height={28 * s} rx={6 * s} fill={palette.accent} />
        <text
          x={L.padX + 14 * s}
          y={L.topBarY + 18 * s}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={16 * s}
          fontWeight={800}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          K
        </text>
        <text
          x={L.padX + 40 * s}
          y={L.topBarY + 18 * s}
          fill={palette.textPrimary}
          fontSize={18 * s}
          fontWeight={700}
          letterSpacing={2 * s}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          KEEDOHUB
        </text>
        <text
          x={L.w - L.padX}
          y={L.topBarY + 18 * s}
          textAnchor="end"
          fill={palette.textMuted}
          fontSize={13 * s}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {format.aspectRatio} · {L.categoryHeaderLabel}
        </text>
        <line
          x1={L.padX}
          y1={L.topRuleY}
          x2={L.w - L.padX}
          y2={L.topRuleY}
          stroke={palette.textMuted}
          strokeOpacity={0.25}
          strokeWidth={1.5 * s}
        />
      </g>

      {/* Eyebrow */}
      <text
        x={L.anchorX}
        y={L.eyebrowY}
        textAnchor={L.textAnchor}
        fill={palette.accent}
        fontSize={L.eyebrowSize}
        fontWeight={700}
        letterSpacing={2 * s}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {L.eyebrowText}
      </text>

      {/* Display Headline */}
      {L.headlineLines.map((line, idx) => (
        <text
          key={`hl-${idx}`}
          x={L.anchorX}
          y={L.headlineStartY + idx * L.headlineLineHeight}
          textAnchor={L.textAnchor}
          fill={palette.textPrimary}
          fontSize={L.headlineSize}
          fontWeight={800}
          letterSpacing={-1.1 * s}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          {line}
        </text>
      ))}

      {/* Subheadline */}
      {L.subLines.map((line, idx) => (
        <text
          key={`sub-${idx}`}
          x={L.anchorX}
          y={L.afterHeadlineY + idx * L.subLineHeight}
          textAnchor={L.textAnchor}
          fill={palette.textMuted}
          fontSize={L.subSize}
          fontWeight={500}
          fontFamily="Inter, system-ui, sans-serif"
        >
          {line}
        </text>
      ))}

      {/* Supporting Body Copy */}
      {L.bodyLines.map((line, idx) => (
        <text
          key={`body-${idx}`}
          x={L.anchorX}
          y={L.afterSubY + idx * L.bodyLineHeight}
          textAnchor={L.textAnchor}
          fill={palette.textPrimary}
          opacity={0.78}
          fontSize={L.bodySize}
          fontWeight={400}
          fontFamily="Inter, system-ui, sans-serif"
        >
          {line}
        </text>
      ))}

      {/* Product Release Spec Strip */}
      {L.specStripH > 0 && (
        <g>
          {[
            { k: "ARTIST OS", v: "Releases + Covers" },
            { k: "BRAND OS", v: "Identity + Docs" },
            { k: "STUDIO QC", v: "Master Delivery" },
          ].map((cell, idx) => {
            const totalW = L.w - L.padX * 2;
            const gap = 12 * s;
            const cellW = (totalW - gap * 2) / 3;
            const cx = L.padX + idx * (cellW + gap);
            return (
              <g key={cell.k}>
                <rect
                  x={cx}
                  y={L.specStripY}
                  width={cellW}
                  height={L.specStripH}
                  rx={10 * s}
                  fill={palette.surface}
                  stroke={palette.textMuted}
                  strokeOpacity={0.25}
                  strokeWidth={1.2 * s}
                />
                <text
                  x={cx + 14 * s}
                  y={L.specStripY + 24 * s}
                  fill={palette.accent}
                  fontSize={12 * s}
                  fontWeight={700}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {cell.k}
                </text>
                <text
                  x={cx + 14 * s}
                  y={L.specStripY + (L.isWide ? 44 : 50) * s}
                  fill={palette.textPrimary}
                  fontSize={15 * s}
                  fontWeight={600}
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {cell.v}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* CTA Button */}
      <g>
        <rect x={L.ctaX} y={L.ctaY} width={L.ctaW} height={L.ctaH} rx={12 * s} fill={palette.accent} />
        <text
          x={L.ctaX + L.ctaW / 2}
          y={L.ctaY + L.ctaH / 2 + 7 * s}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={Math.round(19 * s)}
          fontWeight={700}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          {cleanBrandCopy(spec.ctaLabel || "Open Workspace")} →
        </text>
      </g>

      {/* Footer Strip */}
      <text
        x={L.padX}
        y={L.footerY}
        fill={palette.textMuted}
        fontSize={13 * s}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        KEEDOHUB.COM · ARTIST OS + BRAND OS
      </text>
      <text
        x={L.w - L.padX}
        y={L.footerY}
        textAnchor="end"
        fill={palette.textMuted}
        fontSize={13 * s}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {format.width}×{format.height}PX
      </text>

      {showGuides && (
        <g pointerEvents="none">
          <rect
            x={L.padX}
            y={L.padYTop}
            width={L.w - L.padX * 2}
            height={L.h - L.padYTop - L.padYBottom}
            fill="none"
            stroke="#38BDF8"
            strokeWidth={2 * s}
            strokeDasharray="10 8"
          />
          <line x1={L.w / 2} y1={0} x2={L.w / 2} y2={L.h} stroke="#38BDF8" strokeOpacity={0.4} strokeWidth={1.5 * s} strokeDasharray="6 6" />
          <line x1={0} y1={L.h / 2} x2={L.w} y2={L.h / 2} stroke="#38BDF8" strokeOpacity={0.4} strokeWidth={1.5 * s} strokeDasharray="6 6" />
        </g>
      )}
    </svg>
  );
};

export function buildBrandRoomSvgMarkup(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta
): string {
  const L = computeBrandRoomLayout(spec, format);
  const s = L.scale;
  const kineticBars = [0.42, 0.78, 0.56, 0.94, 0.64, 0.86, 0.48, 0.7];

  let geometrySvg = "";
  if (spec.layoutId === "kinetic_poster") {
    const barsXml = kineticBars
      .map((ratio, idx) => {
        const barW = 10 * s;
        const barGap = 8 * s;
        const barMaxH = 120 * s;
        const bx = L.w - L.padX - (kineticBars.length - idx) * (barW + barGap);
        const bh = barMaxH * ratio;
        const by = L.footerY - 40 * s - bh;
        return `<rect x="${bx}" y="${by}" width="${barW}" height="${bh}" rx="${3 * s}" fill="${idx % 2 === 0 ? palette.accent : palette.textMuted}" opacity="${idx % 2 === 0 ? 0.5 : 0.25}" />`;
      })
      .join("");
    geometrySvg = `<g><polygon points="${L.w * 0.46},0 ${L.w},0 ${L.w},${L.h * 0.76} ${L.w * 0.14},${L.h}" fill="${palette.accent}" opacity="0.14" /><line x1="0" y1="${L.h * 0.8}" x2="${L.w}" y2="${L.h * 0.34}" stroke="${palette.accent}" stroke-opacity="0.55" stroke-width="${3 * s}" />${barsXml}</g>`;
  } else if (L.isSplit) {
    const cardsXml = [
      { tag: "01", title: "DNA MEMORY", sub: "Synced Context", active: true },
      { tag: "02", title: "STUDIO BRIEF", sub: "Active Queue", active: false },
      { tag: "03", title: "DELIVERABLE", sub: "QC Approved", active: true },
    ]
      .map((item, idx) => {
        const cardW = L.w - L.splitX - L.padX * 0.75;
        const cardX = L.splitX + (L.w - L.splitX - cardW) / 2;
        const cardH = Math.round((L.isWide ? 72 : 96) * s);
        const cardGap = Math.round(16 * s);
        const startY = Math.round(L.h * 0.5 - (cardH * 3 + cardGap * 2) / 2);
        const cy = startY + idx * (cardH + cardGap);
        return `<rect x="${cardX}" y="${cy}" width="${cardW}" height="${cardH}" rx="${12 * s}" fill="${palette.background}" fill-opacity="0.75" stroke="${item.active ? palette.accent : palette.textMuted}" stroke-opacity="${item.active ? 0.65 : 0.28}" stroke-width="${1.5 * s}" /><text x="${cardX + 16 * s}" y="${cy + 28 * s}" fill="${palette.accent}" font-size="${13 * s}" font-weight="700" font-family="monospace">${item.tag} · OS NODE</text><text x="${cardX + 16 * s}" y="${cy + 52 * s}" fill="${palette.textPrimary}" font-size="${16 * s}" font-weight="700" font-family="Space Grotesk, Inter, sans-serif">${item.title}</text>${!L.isWide ? `<text x="${cardX + 16 * s}" y="${cy + 74 * s}" fill="${palette.textMuted}" font-size="${13 * s}" font-family="Inter, system-ui, sans-serif">${item.sub}</text>` : ""}`;
      })
      .join("");
    geometrySvg = `<g><rect x="${L.splitX}" y="0" width="${L.w - L.splitX}" height="${L.h}" fill="${palette.surface}" opacity="0.88" /><line x1="${L.splitX}" y1="0" x2="${L.splitX}" y2="${L.h}" stroke="${palette.accent}" stroke-width="${3 * s}" />${cardsXml}</g>`;
  } else if (spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric") {
    const innerCircle =
      spec.layoutId === "spotlight_metric"
        ? `<circle cx="${L.w / 2}" cy="${L.h / 2}" r="${Math.min(L.w, L.h) * 0.25}" fill="none" stroke="${palette.textMuted}" stroke-opacity="0.18" stroke-width="${1.5 * s}" />`
        : "";
    const quoteMark =
      spec.layoutId === "monolith_quote"
        ? `<text x="${L.w / 2}" y="${L.eyebrowY - 26 * s}" text-anchor="middle" fill="${palette.accent}" fill-opacity="0.55" font-size="${64 * s}" font-weight="800" font-family="Georgia, serif">&#8220;</text>`
        : "";
    geometrySvg = `<g><circle cx="${L.w / 2}" cy="${L.h / 2}" r="${Math.min(L.w, L.h) * 0.36}" fill="none" stroke="${palette.accent}" stroke-opacity="0.34" stroke-width="${2 * s}" ${spec.layoutId === "monolith_quote" ? 'stroke-dasharray="10 8"' : ""} />${innerCircle}<rect x="${L.padX * 0.65}" y="${L.padYTop * 0.78}" width="${L.w - L.padX * 1.3}" height="${L.h - L.padYTop * 0.78 - L.padYBottom * 0.78}" fill="none" stroke="${palette.textMuted}" stroke-opacity="0.26" stroke-width="${1.5 * s}" />${quoteMark}</g>`;
  } else if (L.isManifesto) {
    geometrySvg = `<g><line x1="${L.padX + 20 * s}" y1="${L.topRuleY + 20 * s}" x2="${L.padX + 20 * s}" y2="${L.ctaY + L.ctaH}" stroke="${palette.accent}" stroke-opacity="0.55" stroke-width="${2 * s}" /><text x="${L.padX}" y="${L.eyebrowY}" fill="${palette.accent}" font-size="${14 * s}" font-weight="700" font-family="monospace">01</text><text x="${L.padX}" y="${L.headlineStartY}" fill="${palette.textMuted}" font-size="${14 * s}" font-weight="700" font-family="monospace">02</text>${L.subLines.length > 0 ? `<text x="${L.padX}" y="${L.afterHeadlineY}" fill="${palette.textMuted}" font-size="${14 * s}" font-weight="700" font-family="monospace">03</text>` : ""}</g>`;
  } else if (spec.layoutId === "cinematic_banner") {
    geometrySvg = `<g><rect x="0" y="0" width="${L.w}" height="${Math.round(L.h * 0.088)}" fill="#000000" opacity="0.78" /><rect x="0" y="${L.h - Math.round(L.h * 0.088)}" width="${L.w}" height="${Math.round(L.h * 0.088)}" fill="#000000" opacity="0.78" /></g>`;
  } else {
    const midLine =
      spec.layoutId === "product_release_grid"
        ? `<line x1="${L.w / 2}" y1="${L.topRuleY}" x2="${L.w / 2}" y2="${L.specStripY - 12 * s}" stroke="${palette.textMuted}" stroke-width="${1 * s}" />`
        : "";
    geometrySvg = `<g opacity="0.28"><line x1="${L.padX}" y1="0" x2="${L.padX}" y2="${L.h}" stroke="${palette.textMuted}" stroke-width="${1 * s}" /><line x1="${L.w - L.padX}" y1="0" x2="${L.w - L.padX}" y2="${L.h}" stroke="${palette.textMuted}" stroke-width="${1 * s}" />${midLine}</g>`;
  }

  const hlSvg = L.headlineLines
    .map(
      (line, idx) =>
        `<text x="${L.anchorX}" y="${L.headlineStartY + idx * L.headlineLineHeight}" text-anchor="${L.textAnchor}" fill="${palette.textPrimary}" font-size="${L.headlineSize}" font-weight="800" font-family="Space Grotesk, Inter, sans-serif">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const subSvg = L.subLines
    .map(
      (line, idx) =>
        `<text x="${L.anchorX}" y="${L.afterHeadlineY + idx * L.subLineHeight}" text-anchor="${L.textAnchor}" fill="${palette.textMuted}" font-size="${L.subSize}" font-weight="500" font-family="Inter, system-ui, sans-serif">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const bodySvg = L.bodyLines
    .map(
      (line, idx) =>
        `<text x="${L.anchorX}" y="${L.afterSubY + idx * L.bodyLineHeight}" text-anchor="${L.textAnchor}" fill="${palette.textPrimary}" opacity="0.8" font-size="${L.bodySize}" font-family="Inter, system-ui, sans-serif">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const specStripSvg =
    L.specStripH > 0
      ? [
          { k: "ARTIST OS", v: "Releases + Covers" },
          { k: "BRAND OS", v: "Identity + Docs" },
          { k: "STUDIO QC", v: "Master Delivery" },
        ]
          .map((cell, idx) => {
            const totalW = L.w - L.padX * 2;
            const gap = 12 * s;
            const cellW = (totalW - gap * 2) / 3;
            const cx = L.padX + idx * (cellW + gap);
            return `<rect x="${cx}" y="${L.specStripY}" width="${cellW}" height="${L.specStripH}" rx="${10 * s}" fill="${palette.surface}" stroke="${palette.textMuted}" stroke-opacity="0.25" stroke-width="${1.2 * s}" /><text x="${cx + 14 * s}" y="${L.specStripY + 24 * s}" fill="${palette.accent}" font-size="${12 * s}" font-weight="700" font-family="monospace">${cell.k}</text><text x="${cx + 14 * s}" y="${L.specStripY + (L.isWide ? 44 : 50) * s}" fill="${palette.textPrimary}" font-size="${15 * s}" font-weight="600" font-family="Inter, system-ui, sans-serif">${cell.v}</text>`;
          })
          .join("\n  ")
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.w} ${L.h}" width="${L.w}" height="${L.h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.background}" />
      <stop offset="100%" stop-color="${palette.surface}" />
    </linearGradient>
    <radialGradient id="glow" cx="80%" cy="22%" r="65%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.28" />
      <stop offset="100%" stop-color="${palette.background}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${L.w}" height="${L.h}" fill="url(#bg)" />
  <rect width="${L.w}" height="${L.h}" fill="url(#glow)" />
  ${geometrySvg}
  <rect x="${L.padX}" y="${L.topBarY - 2 * s}" width="${28 * s}" height="${28 * s}" rx="${6 * s}" fill="${palette.accent}" />
  <text x="${L.padX + 14 * s}" y="${L.topBarY + 18 * s}" text-anchor="middle" fill="#FFFFFF" font-size="${16 * s}" font-weight="800" font-family="Space Grotesk, Inter, sans-serif">K</text>
  <text x="${L.padX + 40 * s}" y="${L.topBarY + 18 * s}" fill="${palette.textPrimary}" font-size="${18 * s}" font-weight="700" font-family="Space Grotesk, Inter, sans-serif">KEEDOHUB</text>
  <text x="${L.w - L.padX}" y="${L.topBarY + 18 * s}" text-anchor="end" fill="${palette.textMuted}" font-size="${13 * s}" font-family="monospace">${escapeXml(format.aspectRatio)} · ${escapeXml(L.categoryHeaderLabel)}</text>
  <line x1="${L.padX}" y1="${L.topRuleY}" x2="${L.w - L.padX}" y2="${L.topRuleY}" stroke="${palette.textMuted}" stroke-opacity="0.25" stroke-width="${1.5 * s}" />
  <text x="${L.anchorX}" y="${L.eyebrowY}" text-anchor="${L.textAnchor}" fill="${palette.accent}" font-size="${L.eyebrowSize}" font-weight="700" font-family="monospace">${escapeXml(L.eyebrowText)}</text>
  ${hlSvg}
  ${subSvg}
  ${bodySvg}
  ${specStripSvg}
  <rect x="${L.ctaX}" y="${L.ctaY}" width="${L.ctaW}" height="${L.ctaH}" rx="${12 * s}" fill="${palette.accent}" />
  <text x="${L.ctaX + L.ctaW / 2}" y="${L.ctaY + L.ctaH / 2 + 7 * s}" text-anchor="middle" fill="#FFFFFF" font-size="${Math.round(19 * s)}" font-weight="700" font-family="Space Grotesk, Inter, sans-serif">${escapeXml(cleanBrandCopy(spec.ctaLabel || "Open Workspace"))} &#8594;</text>
  <text x="${L.padX}" y="${L.footerY}" fill="${palette.textMuted}" font-size="${13 * s}" font-family="monospace">KEEDOHUB.COM · ARTIST OS + BRAND OS</text>
  <text x="${L.w - L.padX}" y="${L.footerY}" text-anchor="end" fill="${palette.textMuted}" font-size="${13 * s}" font-family="monospace">${L.w}x${L.h}PX</text>
</svg>`;
}

export async function renderBrandRoomToCanvas(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta
): Promise<HTMLCanvasElement> {
  const svgMarkup = buildBrandRoomSvgMarkup(spec, format, palette);
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Failed to rasterize SVG artwork"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = format.width;
    canvas.height = format.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, format.width, format.height);
    ctx.drawImage(img, 0, 0, format.width, format.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadBrandRoomPng(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string
) {
  const canvas = await renderBrandRoomToCanvas(spec, format, palette);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png");
  });
  triggerBlobDownload(blob, `${slugifyFilename(title)}-${format.id}.png`);
}

export async function downloadBrandRoomJpeg(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string
) {
  const canvas = await renderBrandRoomToCanvas(spec, format, palette);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("JPEG encoding failed"))), "image/jpeg", 0.94);
  });
  triggerBlobDownload(blob, `${slugifyFilename(title)}-${format.id}.jpg`);
}

export function downloadBrandRoomSvg(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string
) {
  const svgMarkup = buildBrandRoomSvgMarkup(spec, format, palette);
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  triggerBlobDownload(blob, `${slugifyFilename(title)}-${format.id}.svg`);
}

export async function downloadBrandRoomPdf(
  spec: BrandRoomRenderSpec,
  format: BrandRoomFormatMeta,
  palette: BrandRoomPaletteMeta,
  title: string
) {
  const canvas = await renderBrandRoomToCanvas(spec, format, palette);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const orientation = format.width >= format.height ? "landscape" : "portrait";
  const pdf = new jsPDF({
    orientation,
    unit: "px",
    format: [format.width, format.height],
  });
  pdf.addImage(dataUrl, "JPEG", 0, 0, format.width, format.height);
  pdf.save(`${slugifyFilename(title)}-${format.id}.pdf`);
}
