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

export function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (word.length > maxCharsPerLine) {
        current = word.slice(0, Math.max(4, maxCharsPerLine - 1)) + "…";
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
    lines[maxLines - 1] = last.replace(/[.,;:!?]?$/, "") + "…";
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

function getLayoutMetrics(format: BrandRoomFormatMeta, layoutId: BrandRoomLayoutId) {
  const w = format.width;
  const h = format.height;
  const isPortrait = h > w * 1.15;
  const isWide = w > h * 1.35;
  const padX = Math.round(w * 0.085);
  const padY = Math.round(h * 0.085);
  const scaleFactor = Math.min(w, h) / 1080;

  const headlineSize = Math.round(
    (isWide ? 56 : isPortrait ? 72 : 68) * scaleFactor * (layoutId === "monolith_quote" ? 0.92 : 1)
  );
  const subSize = Math.round((isWide ? 24 : 30) * scaleFactor);
  const bodySize = Math.round((isWide ? 18 : 22) * scaleFactor);
  const eyebrowSize = Math.round(18 * scaleFactor);

  const maxHeadlineChars = isWide ? 32 : isPortrait ? 18 : 21;
  const maxSubChars = isWide ? 58 : isPortrait ? 38 : 42;
  const maxBodyChars = isWide ? 68 : isPortrait ? 44 : 48;

  return {
    w,
    h,
    isPortrait,
    isWide,
    padX,
    padY,
    scaleFactor,
    headlineSize,
    subSize,
    bodySize,
    eyebrowSize,
    maxHeadlineChars,
    maxSubChars,
    maxBodyChars,
  };
}

export const BrandRoomArtboard: React.FC<{
  spec: BrandRoomRenderSpec;
  format: BrandRoomFormatMeta;
  palette: BrandRoomPaletteMeta;
  showGuides?: boolean;
  className?: string;
}> = ({ spec, format, palette, showGuides = false, className = "" }) => {
  const m = getLayoutMetrics(format, spec.layoutId);
  const headlineLines = wrapTextLines(spec.headline || "KeedoHub Creative Operating System", m.maxHeadlineChars, 4);
  const subLines = wrapTextLines(spec.subheadline, m.maxSubChars, 3);
  const bodyLines = wrapTextLines(spec.bodyCopy, m.maxBodyChars, 3);

  const isCentered = spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric";
  const textAnchor = isCentered ? "middle" : "start";
  const anchorX = isCentered ? m.w / 2 : m.padX;

  const topRuleY = m.padY + Math.round(28 * m.scaleFactor);
  const eyebrowY =
    spec.layoutId === "cinematic_banner"
      ? Math.round(m.h * 0.36)
      : isCentered
      ? Math.round(m.h * 0.25)
      : topRuleY + Math.round(52 * m.scaleFactor);

  const headlineStartY = eyebrowY + Math.round(62 * m.scaleFactor);
  const headlineLineHeight = Math.round(m.headlineSize * 1.12);
  const afterHeadlineY = headlineStartY + Math.max(1, headlineLines.length) * headlineLineHeight + Math.round(18 * m.scaleFactor);

  const subLineHeight = Math.round(m.subSize * 1.34);
  const afterSubY = afterHeadlineY + subLines.length * subLineHeight + Math.round(16 * m.scaleFactor);
  const bodyLineHeight = Math.round(m.bodySize * 1.38);

  const ctaW = Math.min(m.w - m.padX * 2, Math.max(240 * m.scaleFactor, (spec.ctaLabel || "Explore KeedoHub").length * 14 * m.scaleFactor + 88 * m.scaleFactor));
  const ctaH = Math.round(56 * m.scaleFactor);
  const ctaY = m.h - m.padY - ctaH - Math.round(48 * m.scaleFactor);
  const ctaX = isCentered ? (m.w - ctaW) / 2 : m.padX;
  const footerY = m.h - m.padY;

  return (
    <svg
      viewBox={`0 0 ${m.w} ${m.h}`}
      role="img"
      aria-label={`Brand Room preview for ${spec.headline || "KeedoHub campaign asset"}`}
      className={`w-full h-auto block select-none ${className}`}
    >
      <defs>
        <linearGradient id={`bg-${palette.id}-${spec.layoutId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.background} />
          <stop offset="100%" stopColor={palette.surface} />
        </linearGradient>
        <radialGradient id={`glow-${palette.id}-${spec.layoutId}`} cx="80%" cy="20%" r="65%">
          <stop offset="0%" stopColor={palette.accent} stopOpacity="0.28" />
          <stop offset="100%" stopColor={palette.background} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x={0} y={0} width={m.w} height={m.h} fill={`url(#bg-${palette.id}-${spec.layoutId})`} />
      <rect x={0} y={0} width={m.w} height={m.h} fill={`url(#glow-${palette.id}-${spec.layoutId})`} />

      {spec.layoutId === "kinetic_poster" && (
        <g opacity={0.35}>
          <polygon
            points={`${m.w * 0.48},0 ${m.w},0 ${m.w},${m.h * 0.72} ${m.w * 0.12},${m.h}`}
            fill={palette.accent}
            opacity={0.18}
          />
          <line x1={0} y1={m.h * 0.78} x2={m.w} y2={m.h * 0.35} stroke={palette.accent} strokeWidth={3 * m.scaleFactor} />
        </g>
      )}

      {spec.layoutId === "split_showcase" && (
        <g>
          <rect x={m.w * 0.62} y={0} width={m.w * 0.38} height={m.h} fill={palette.surface} opacity={0.75} />
          <line x1={m.w * 0.62} y1={0} x2={m.w * 0.62} y2={m.h} stroke={palette.accent} strokeWidth={3 * m.scaleFactor} />
        </g>
      )}

      {(spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric") && (
        <g opacity={0.38}>
          <circle
            cx={m.w / 2}
            cy={m.h / 2}
            r={Math.min(m.w, m.h) * 0.38}
            fill="none"
            stroke={palette.accent}
            strokeWidth={2 * m.scaleFactor}
            strokeDasharray={spec.layoutId === "monolith_quote" ? "8 8" : undefined}
          />
          <rect
            x={m.padX * 0.7}
            y={m.padY * 0.7}
            width={m.w - m.padX * 1.4}
            height={m.h - m.padY * 1.4}
            fill="none"
            stroke={palette.textMuted}
            strokeOpacity={0.28}
            strokeWidth={1.5 * m.scaleFactor}
          />
        </g>
      )}

      {(spec.layoutId === "swiss_editorial" || spec.layoutId === "product_release_grid" || spec.layoutId === "manifesto_column") && (
        <g opacity={0.22}>
          <line x1={m.padX} y1={0} x2={m.padX} y2={m.h} stroke={palette.textMuted} strokeWidth={1 * m.scaleFactor} />
          <line x1={m.w - m.padX} y1={0} x2={m.w - m.padX} y2={m.h} stroke={palette.textMuted} strokeWidth={1 * m.scaleFactor} />
          {spec.layoutId === "product_release_grid" && (
            <line x1={m.w / 2} y1={topRuleY} x2={m.w / 2} y2={footerY - 30 * m.scaleFactor} stroke={palette.textMuted} strokeWidth={1 * m.scaleFactor} />
          )}
        </g>
      )}

      {spec.layoutId === "cinematic_banner" && (
        <g>
          <rect x={0} y={0} width={m.w} height={Math.round(m.h * 0.09)} fill="#000000" opacity={0.65} />
          <rect x={0} y={m.h - Math.round(m.h * 0.09)} width={m.w} height={Math.round(m.h * 0.09)} fill="#000000" opacity={0.65} />
        </g>
      )}

      <g>
        <rect x={m.padX} y={m.padY - 4 * m.scaleFactor} width={28 * m.scaleFactor} height={28 * m.scaleFactor} rx={6 * m.scaleFactor} fill={palette.accent} />
        <text
          x={m.padX + 14 * m.scaleFactor}
          y={m.padY + 16 * m.scaleFactor}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={16 * m.scaleFactor}
          fontWeight={800}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          K
        </text>
        <text
          x={m.padX + 40 * m.scaleFactor}
          y={m.padY + 16 * m.scaleFactor}
          fill={palette.textPrimary}
          fontSize={18 * m.scaleFactor}
          fontWeight={700}
          letterSpacing={2 * m.scaleFactor}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          KEEDOHUB
        </text>
        <text
          x={m.w - m.padX}
          y={m.padY + 16 * m.scaleFactor}
          textAnchor="end"
          fill={palette.textMuted}
          fontSize={14 * m.scaleFactor}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {format.aspectRatio} // {spec.categoryLabel || "STUDIO"}
        </text>
        <line
          x1={m.padX}
          y1={topRuleY + 12 * m.scaleFactor}
          x2={m.w - m.padX}
          y2={topRuleY + 12 * m.scaleFactor}
          stroke={palette.textMuted}
          strokeOpacity={0.25}
          strokeWidth={1.5 * m.scaleFactor}
        />
      </g>

      <text
        x={anchorX}
        y={eyebrowY}
        textAnchor={textAnchor}
        fill={palette.accent}
        fontSize={m.eyebrowSize}
        fontWeight={700}
        letterSpacing={2.2 * m.scaleFactor}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {(spec.eyebrow || "KEEDOHUB // CREATIVE OS").toUpperCase()}
      </text>

      {headlineLines.map((line, idx) => (
        <text
          key={`hl-${idx}`}
          x={anchorX}
          y={headlineStartY + idx * headlineLineHeight}
          textAnchor={textAnchor}
          fill={palette.textPrimary}
          fontSize={m.headlineSize}
          fontWeight={800}
          letterSpacing={-1.2 * m.scaleFactor}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          {line}
        </text>
      ))}

      {subLines.map((line, idx) => (
        <text
          key={`sub-${idx}`}
          x={anchorX}
          y={afterHeadlineY + idx * subLineHeight}
          textAnchor={textAnchor}
          fill={palette.textMuted}
          fontSize={m.subSize}
          fontWeight={500}
          fontFamily="Inter, system-ui, sans-serif"
        >
          {line}
        </text>
      ))}

      {!m.isWide &&
        bodyLines.map((line, idx) => (
          <text
            key={`body-${idx}`}
            x={anchorX}
            y={afterSubY + idx * bodyLineHeight}
            textAnchor={textAnchor}
            fill={palette.textPrimary}
            opacity={0.78}
            fontSize={m.bodySize}
            fontWeight={400}
            fontFamily="Inter, system-ui, sans-serif"
          >
            {line}
          </text>
        ))}

      <g>
        <rect
          x={ctaX}
          y={ctaY}
          width={ctaW}
          height={ctaH}
          rx={12 * m.scaleFactor}
          fill={palette.accent}
        />
        <text
          x={ctaX + ctaW / 2}
          y={ctaY + ctaH / 2 + 7 * m.scaleFactor}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={Math.round(20 * m.scaleFactor)}
          fontWeight={700}
          fontFamily="Space Grotesk, Inter, sans-serif"
        >
          {spec.ctaLabel || "Open Workspace"} →
        </text>
      </g>

      <text
        x={m.padX}
        y={footerY}
        fill={palette.textMuted}
        fontSize={14 * m.scaleFactor}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        KEEDOHUB.COM // ARTIST OS + BRAND OS
      </text>
      <text
        x={m.w - m.padX}
        y={footerY}
        textAnchor="end"
        fill={palette.textMuted}
        fontSize={14 * m.scaleFactor}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {format.width}×{format.height}PX
      </text>

      {showGuides && (
        <g pointerEvents="none">
          <rect
            x={m.padX}
            y={m.padY}
            width={m.w - m.padX * 2}
            height={m.h - m.padY * 2}
            fill="none"
            stroke="#38BDF8"
            strokeWidth={2 * m.scaleFactor}
            strokeDasharray="10 8"
          />
          <line x1={m.w / 2} y1={0} x2={m.w / 2} y2={m.h} stroke="#38BDF8" strokeOpacity={0.4} strokeWidth={1.5 * m.scaleFactor} strokeDasharray="6 6" />
          <line x1={0} y1={m.h / 2} x2={m.w} y2={m.h / 2} stroke="#38BDF8" strokeOpacity={0.4} strokeWidth={1.5 * m.scaleFactor} strokeDasharray="6 6" />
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
  const m = getLayoutMetrics(format, spec.layoutId);
  const headlineLines = wrapTextLines(spec.headline || "KeedoHub Creative Operating System", m.maxHeadlineChars, 4);
  const subLines = wrapTextLines(spec.subheadline, m.maxSubChars, 3);
  const bodyLines = wrapTextLines(spec.bodyCopy, m.maxBodyChars, 3);

  const isCentered = spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric";
  const textAnchor = isCentered ? "middle" : "start";
  const anchorX = isCentered ? m.w / 2 : m.padX;

  const topRuleY = m.padY + Math.round(28 * m.scaleFactor);
  const eyebrowY =
    spec.layoutId === "cinematic_banner"
      ? Math.round(m.h * 0.36)
      : isCentered
      ? Math.round(m.h * 0.25)
      : topRuleY + Math.round(52 * m.scaleFactor);

  const headlineStartY = eyebrowY + Math.round(62 * m.scaleFactor);
  const headlineLineHeight = Math.round(m.headlineSize * 1.12);
  const afterHeadlineY = headlineStartY + Math.max(1, headlineLines.length) * headlineLineHeight + Math.round(18 * m.scaleFactor);

  const subLineHeight = Math.round(m.subSize * 1.34);
  const afterSubY = afterHeadlineY + subLines.length * subLineHeight + Math.round(16 * m.scaleFactor);
  const bodyLineHeight = Math.round(m.bodySize * 1.38);

  const ctaW = Math.min(m.w - m.padX * 2, Math.max(240 * m.scaleFactor, (spec.ctaLabel || "Explore KeedoHub").length * 14 * m.scaleFactor + 88 * m.scaleFactor));
  const ctaH = Math.round(56 * m.scaleFactor);
  const ctaY = m.h - m.padY - ctaH - Math.round(48 * m.scaleFactor);
  const ctaX = isCentered ? (m.w - ctaW) / 2 : m.padX;
  const footerY = m.h - m.padY;

  let geometrySvg = "";
  if (spec.layoutId === "kinetic_poster") {
    geometrySvg = `<g opacity="0.35"><polygon points="${m.w * 0.48},0 ${m.w},0 ${m.w},${m.h * 0.72} ${m.w * 0.12},${m.h}" fill="${palette.accent}" opacity="0.18" /><line x1="0" y1="${m.h * 0.78}" x2="${m.w}" y2="${m.h * 0.35}" stroke="${palette.accent}" stroke-width="${3 * m.scaleFactor}" /></g>`;
  } else if (spec.layoutId === "split_showcase") {
    geometrySvg = `<g><rect x="${m.w * 0.62}" y="0" width="${m.w * 0.38}" height="${m.h}" fill="${palette.surface}" opacity="0.75" /><line x1="${m.w * 0.62}" y1="0" x2="${m.w * 0.62}" y2="${m.h}" stroke="${palette.accent}" stroke-width="${3 * m.scaleFactor}" /></g>`;
  } else if (spec.layoutId === "monolith_quote" || spec.layoutId === "spotlight_metric") {
    geometrySvg = `<g opacity="0.38"><circle cx="${m.w / 2}" cy="${m.h / 2}" r="${Math.min(m.w, m.h) * 0.38}" fill="none" stroke="${palette.accent}" stroke-width="${2 * m.scaleFactor}" ${spec.layoutId === "monolith_quote" ? 'stroke-dasharray="8 8"' : ""} /><rect x="${m.padX * 0.7}" y="${m.padY * 0.7}" width="${m.w - m.padX * 1.4}" height="${m.h - m.padY * 1.4}" fill="none" stroke="${palette.textMuted}" stroke-opacity="0.28" stroke-width="${1.5 * m.scaleFactor}" /></g>`;
  } else if (spec.layoutId === "cinematic_banner") {
    geometrySvg = `<g><rect x="0" y="0" width="${m.w}" height="${Math.round(m.h * 0.09)}" fill="#000000" opacity="0.65" /><rect x="0" y="${m.h - Math.round(m.h * 0.09)}" width="${m.w}" height="${Math.round(m.h * 0.09)}" fill="#000000" opacity="0.65" /></g>`;
  } else {
    geometrySvg = `<g opacity="0.22"><line x1="${m.padX}" y1="0" x2="${m.padX}" y2="${m.h}" stroke="${palette.textMuted}" stroke-width="${1 * m.scaleFactor}" /><line x1="${m.w - m.padX}" y1="0" x2="${m.w - m.padX}" y2="${m.h}" stroke="${palette.textMuted}" stroke-width="${1 * m.scaleFactor}" /></g>`;
  }

  const hlSvg = headlineLines
    .map(
      (line, idx) =>
        `<text x="${anchorX}" y="${headlineStartY + idx * headlineLineHeight}" text-anchor="${textAnchor}" fill="${palette.textPrimary}" font-size="${m.headlineSize}" font-weight="800" font-family="Space Grotesk, Inter, sans-serif">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const subSvg = subLines
    .map(
      (line, idx) =>
        `<text x="${anchorX}" y="${afterHeadlineY + idx * subLineHeight}" text-anchor="${textAnchor}" fill="${palette.textMuted}" font-size="${m.subSize}" font-weight="500" font-family="Inter, system-ui, sans-serif">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const bodySvg = !m.isWide
    ? bodyLines
        .map(
          (line, idx) =>
            `<text x="${anchorX}" y="${afterSubY + idx * bodyLineHeight}" text-anchor="${textAnchor}" fill="${palette.textPrimary}" opacity="0.8" font-size="${m.bodySize}" font-family="Inter, system-ui, sans-serif">${escapeXml(line)}</text>`
        )
        .join("\n  ")
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.w} ${m.h}" width="${m.w}" height="${m.h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.background}" />
      <stop offset="100%" stop-color="${palette.surface}" />
    </linearGradient>
    <radialGradient id="glow" cx="80%" cy="20%" r="65%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.28" />
      <stop offset="100%" stop-color="${palette.background}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${m.w}" height="${m.h}" fill="url(#bg)" />
  <rect width="${m.w}" height="${m.h}" fill="url(#glow)" />
  ${geometrySvg}
  <rect x="${m.padX}" y="${m.padY - 4 * m.scaleFactor}" width="${28 * m.scaleFactor}" height="${28 * m.scaleFactor}" rx="${6 * m.scaleFactor}" fill="${palette.accent}" />
  <text x="${m.padX + 14 * m.scaleFactor}" y="${m.padY + 16 * m.scaleFactor}" text-anchor="middle" fill="#FFFFFF" font-size="${16 * m.scaleFactor}" font-weight="800" font-family="Space Grotesk, Inter, sans-serif">K</text>
  <text x="${m.padX + 40 * m.scaleFactor}" y="${m.padY + 16 * m.scaleFactor}" fill="${palette.textPrimary}" font-size="${18 * m.scaleFactor}" font-weight="700" font-family="Space Grotesk, Inter, sans-serif">KEEDOHUB</text>
  <text x="${m.w - m.padX}" y="${m.padY + 16 * m.scaleFactor}" text-anchor="end" fill="${palette.textMuted}" font-size="${14 * m.scaleFactor}" font-family="monospace">${escapeXml(format.aspectRatio)} // ${escapeXml(spec.categoryLabel || "STUDIO")}</text>
  <line x1="${m.padX}" y1="${topRuleY + 12 * m.scaleFactor}" x2="${m.w - m.padX}" y2="${topRuleY + 12 * m.scaleFactor}" stroke="${palette.textMuted}" stroke-opacity="0.25" stroke-width="${1.5 * m.scaleFactor}" />
  <text x="${anchorX}" y="${eyebrowY}" text-anchor="${textAnchor}" fill="${palette.accent}" font-size="${m.eyebrowSize}" font-weight="700" font-family="monospace">${escapeXml((spec.eyebrow || "KEEDOHUB // CREATIVE OS").toUpperCase())}</text>
  ${hlSvg}
  ${subSvg}
  ${bodySvg}
  <rect x="${ctaX}" y="${ctaY}" width="${ctaW}" height="${ctaH}" rx="${12 * m.scaleFactor}" fill="${palette.accent}" />
  <text x="${ctaX + ctaW / 2}" y="${ctaY + ctaH / 2 + 7 * m.scaleFactor}" text-anchor="middle" fill="#FFFFFF" font-size="${Math.round(20 * m.scaleFactor)}" font-weight="700" font-family="Space Grotesk, Inter, sans-serif">${escapeXml(spec.ctaLabel || "Open Workspace")} →</text>
  <text x="${m.padX}" y="${footerY}" fill="${palette.textMuted}" font-size="${14 * m.scaleFactor}" font-family="monospace">KEEDOHUB.COM // ARTIST OS + BRAND OS</text>
  <text x="${m.w - m.padX}" y="${footerY}" text-anchor="end" fill="${palette.textMuted}" font-size="${14 * m.scaleFactor}" font-family="monospace">${m.w}x${m.h}PX</text>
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
