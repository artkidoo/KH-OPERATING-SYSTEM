import React, { useEffect, useMemo, useRef, useState } from "react";
import { Accessibility, Code2, FileImage, Pause, Play, RotateCcw } from "lucide-react";
import { BrandRoomMotionPresetId } from "../../types";
import {
  ArtboardBrandIdentity,
  cleanArtboardCopy,
  escapeXml,
  getInkContrastForHex,
  NeutralArtboard,
  NeutralArtboardFormat,
  NeutralArtboardPalette,
  NeutralArtboardSpec,
  slugifyArtboardFilename,
  triggerClientFileDownload,
} from "../../utils/creativeArtboardEngine";

interface BrandMotionPreviewProps {
  spec: NeutralArtboardSpec;
  format: NeutralArtboardFormat;
  palette: NeutralArtboardPalette;
  identity: ArtboardBrandIdentity;
  presetId: BrandRoomMotionPresetId;
  title: string;
  onExportPosterPng?: () => Promise<void>;
  onExportHtmlMotion?: () => Promise<void>;
  className?: string;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const p = clamp01(t);
  return 1 - Math.pow(1 - p, 3);
}

function easeInOutQuad(t: number): number {
  const p = clamp01(t);
  return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
}

export function computeMemberMotionFrame(
  presetId: BrandRoomMotionPresetId,
  progress: number,
  reducedMotion: boolean
) {
  if (reducedMotion) {
    return {
      veilClipPct: 0,
      scale: 1,
      shiftY: 0,
      opacity: 1,
      accentOpacity: 0.25,
      stutterDim: false,
    };
  }
  const t = clamp01(progress);
  switch (presetId) {
    case "editorial_sweep": {
      const s = easeInOutQuad(clamp01(t / 0.36));
      return {
        veilClipPct: Math.round((1 - s) * 14),
        scale: 0.97 + s * 0.03,
        shiftY: (1 - s) * 12,
        opacity: easeOutCubic(clamp01(t / 0.24)),
        accentOpacity: 0.24,
        stutterDim: false,
      };
    }
    case "brutalist_stutter": {
      const step = Math.floor(t * 8);
      return {
        veilClipPct: 0,
        scale: step % 2 === 0 && t < 0.35 ? 1.015 : 1,
        shiftY: t < 0.2 ? (step % 2 === 0 ? -4 : 4) : 0,
        opacity: t > 0.04 ? 1 : 0.3,
        accentOpacity: 0.35,
        stutterDim: step % 2 === 1 && t < 0.25,
      };
    }
    case "signal_pulse": {
      const pulse = Math.sin(t * Math.PI * 2);
      return {
        veilClipPct: 0,
        scale: 0.99 + pulse * 0.012,
        shiftY: (1 - easeOutCubic(clamp01(t / 0.25))) * 8,
        opacity: easeOutCubic(clamp01(t / 0.2)),
        accentOpacity: 0.16 + Math.abs(pulse) * 0.26,
        stutterDim: false,
      };
    }
    case "split_reveal": {
      const open = easeInOutQuad(clamp01(t / 0.4));
      return {
        veilClipPct: Math.round((1 - open) * 20),
        scale: 0.96 + open * 0.04,
        shiftY: 0,
        opacity: open,
        accentOpacity: 0.22,
        stutterDim: false,
      };
    }
    case "product_spotlight": {
      const focus = easeOutCubic(clamp01(t / 0.45));
      return {
        veilClipPct: 0,
        scale: 0.95 + focus * 0.05,
        shiftY: (1 - focus) * 10,
        opacity: focus,
        accentOpacity: 0.18 + focus * 0.14,
        stutterDim: false,
      };
    }
    case "kinetic_typography":
    default: {
      const enter = easeOutCubic(clamp01(t / 0.32));
      return {
        veilClipPct: 0,
        scale: 0.98 + enter * 0.02,
        shiftY: (1 - enter) * 14,
        opacity: enter,
        accentOpacity: 0.22,
        stutterDim: false,
      };
    }
  }
}

function buildPresetAnimationCss(presetId: BrandRoomMotionPresetId, durationSec: number, accentColor: string): string {
  switch (presetId) {
    case "editorial_sweep":
      return `
        .bar { animation: sweepBar ${durationSec}s cubic-bezier(0.22,1,0.36,1) infinite; }
        .headline { animation: sweepText ${durationSec}s cubic-bezier(0.22,1,0.36,1) infinite; }
        .sub { animation: sweepSub ${durationSec}s cubic-bezier(0.22,1,0.36,1) infinite; }
        @keyframes sweepBar { 0% { transform: scaleX(0); opacity: 0.4; } 45%, 88% { transform: scaleX(1); opacity: 1; } 100% { transform: scaleX(0.15); opacity: 0.4; } }
        @keyframes sweepText { 0% { opacity: 0; transform: translateX(-22px); } 25%, 88% { opacity: 1; transform: translateX(0); } 100% { opacity: 0.35; transform: translateX(8px); } }
        @keyframes sweepSub { 0%, 10% { opacity: 0; transform: translateX(-12px); } 34%, 88% { opacity: 1; transform: translateX(0); } 100% { opacity: 0.4; transform: translateX(4px); } }
      `;
    case "split_reveal":
      return `
        .bar { animation: splitBar ${durationSec}s ease-in-out infinite; }
        .headline { animation: splitReveal ${durationSec}s cubic-bezier(0.16,1,0.3,1) infinite; }
        .cta { animation: splitCta ${durationSec}s cubic-bezier(0.16,1,0.3,1) infinite; }
        @keyframes splitBar { 0%, 100% { transform: scaleX(0.15); } 40%, 80% { transform: scaleX(1); } }
        @keyframes splitReveal { 0% { opacity: 0; clip-path: inset(0 100% 0 0); } 30%, 88% { opacity: 1; clip-path: inset(0 0 0 0); } 100% { opacity: 0.3; clip-path: inset(0 0 0 25%); } }
        @keyframes splitCta { 0%, 18% { opacity: 0; transform: translateY(10px); } 40%, 88% { opacity: 1; transform: translateY(0); } 100% { opacity: 0.4; transform: translateY(4px); } }
      `;
    case "product_spotlight":
      return `
        .stage::before { content: ""; position: absolute; inset: -20%; background: radial-gradient(circle at 75% 32%, ${accentColor}33, transparent 58%); pointer-events: none; animation: spotGlow ${durationSec}s ease-in-out infinite; }
        .bar { animation: barReveal ${durationSec}s cubic-bezier(0.22,1,0.36,1) infinite; }
        .headline { animation: spotScale ${durationSec}s cubic-bezier(0.16,1,0.3,1) infinite; }
        @keyframes spotGlow { 0%, 100% { opacity: 0.25; transform: scale(0.92); } 50% { opacity: 0.9; transform: scale(1.06); } }
        @keyframes barReveal { 0% { transform: scaleX(0); } 35%, 90% { transform: scaleX(1); } 100% { transform: scaleX(0.12); } }
        @keyframes spotScale { 0% { opacity: 0; transform: scale(0.95) translateY(10px); } 24%, 86% { opacity: 1; transform: scale(1) translateY(0); } 100% { opacity: 0.45; transform: scale(0.98) translateY(-2px); } }
      `;
    case "signal_pulse":
      return `
        .bar { animation: barReveal ${durationSec}s linear infinite; }
        .eyebrow { animation: signalBlink ${durationSec}s ease-in-out infinite; }
        .headline { animation: headlineRise ${durationSec}s cubic-bezier(0.16,1,0.3,1) infinite; }
        .cta { animation: signalCta ${durationSec}s ease-in-out infinite; }
        @keyframes signalBlink { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }
        @keyframes signalCta { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.04); } }
        @keyframes barReveal { 0% { transform: scaleX(0); } 40%, 88% { transform: scaleX(1); } 100% { transform: scaleX(0.2); } }
        @keyframes headlineRise { 0% { opacity: 0; transform: translateY(14px); } 20%, 88% { opacity: 1; transform: translateY(0); } 100% { opacity: 0.4; transform: translateY(-3px); } }
      `;
    case "brutalist_stutter":
      return `
        .bar { animation: brutalBar ${durationSec}s steps(4, end) infinite; }
        .headline { animation: brutalSnap ${durationSec}s steps(3, end) infinite; }
        @keyframes brutalBar { 0% { transform: scaleX(0.1); } 25% { transform: scaleX(0.65); } 50%, 85% { transform: scaleX(1); } 100% { transform: scaleX(0.25); } }
        @keyframes brutalSnap { 0% { opacity: 0.15; transform: translateY(16px); } 20%, 72% { opacity: 1; transform: translateY(0); } 78% { opacity: 0.72; transform: translateX(-3px); } 84% { opacity: 1; transform: translateX(0); } 100% { opacity: 0.45; } }
      `;
    case "kinetic_typography":
    default:
      return `
        .bar { animation: barReveal ${durationSec}s cubic-bezier(0.22,1,0.36,1) infinite; }
        .headline { animation: headlineRise ${durationSec}s cubic-bezier(0.16,1,0.3,1) infinite; }
        @keyframes barReveal { 0% { transform: scaleX(0); } 35%, 90% { transform: scaleX(1); } 100% { transform: scaleX(0.12); } }
        @keyframes headlineRise { 0% { opacity: 0; transform: translateY(18px); } 20%, 88% { opacity: 1; transform: translateY(0); } 100% { opacity: 0.4; transform: translateY(-4px); } }
      `;
  }
}

const MOTION_PRESET_LABELS: Record<BrandRoomMotionPresetId, string> = {
  kinetic_typography: "Kinetic Typography",
  editorial_sweep: "Editorial Sweep",
  split_reveal: "Split Reveal",
  product_spotlight: "Product Spotlight",
  signal_pulse: "Signal Pulse",
  brutalist_stutter: "Brutalist Stutter",
};

export function buildMemberMotionHtmlPackage(params: {
  title: string;
  spec: NeutralArtboardSpec;
  format: NeutralArtboardFormat;
  palette: NeutralArtboardPalette;
  identity: ArtboardBrandIdentity;
  presetId: BrandRoomMotionPresetId;
  durationSec?: number;
}): string {
  const durationSec = params.durationSec || 6;
  const ctaInk = getInkContrastForHex(params.palette.accent);
  const brandUpper = (params.identity.brandName || "BRAND").toUpperCase();
  const safeTitle = escapeXml(params.title || brandUpper);
  const eyebrow = escapeXml(cleanArtboardCopy(params.spec.eyebrow || brandUpper));
  const headline = escapeXml(cleanArtboardCopy(params.spec.headline));
  const subheadline = escapeXml(cleanArtboardCopy(params.spec.subheadline));
  const ctaLabel = escapeXml(cleanArtboardCopy(params.spec.ctaLabel || "Explore Offer"));
  const footerLeft = escapeXml(cleanArtboardCopy(params.spec.footerLeftText || brandUpper));
  const presetLabel = MOTION_PRESET_LABELS[params.presetId] || "Kinetic Typography";
  const presetCss = buildPresetAnimationCss(params.presetId, durationSec, params.palette.accent);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle} — ${escapeXml(presetLabel)} Motion Poster</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    background: #09090B;
    color: ${params.palette.textPrimary};
    font-family: ${escapeXml(params.identity.bodyFont || "Plus Jakarta Sans")}, system-ui, -apple-system, sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }
  .stage {
    position: relative;
    width: min(92vw, ${Math.round((params.format.width / params.format.height) * 620)}px);
    aspect-ratio: ${params.format.width} / ${params.format.height};
    background: linear-gradient(135deg, ${params.palette.background}, ${params.palette.surface});
    border: 1px solid rgba(148,163,184,0.22);
    overflow: hidden;
    padding: 8%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .bar {
    position: absolute;
    left: 0;
    top: 0;
    height: 4px;
    width: 100%;
    background: ${params.palette.accent};
    transform-origin: left center;
  }
  .eyebrow {
    position: relative;
    z-index: 2;
    font-family: ui-monospace, Menlo, monospace;
    font-size: 12px;
    letter-spacing: 0.2em;
    color: ${params.palette.accent};
    font-weight: 700;
    text-transform: uppercase;
  }
  .headline {
    position: relative;
    z-index: 2;
    font-family: ${escapeXml(params.identity.headingFont || "Space Grotesk")}, system-ui, sans-serif;
    font-size: clamp(24px, 4.2vw, 48px);
    line-height: 1.05;
    font-weight: 800;
    letter-spacing: -0.025em;
    margin-top: 14px;
  }
  .sub {
    position: relative;
    z-index: 2;
    font-size: clamp(13px, 1.8vw, 18px);
    line-height: 1.45;
    color: ${params.palette.textMuted};
    margin-top: 14px;
  }
  .cta {
    position: relative;
    z-index: 2;
    display: inline-block;
    margin-top: 22px;
    padding: 11px 22px;
    border-radius: 8px;
    background: ${params.palette.accent};
    color: ${ctaInk};
    font-weight: 700;
    font-size: 13px;
  }
  .footer {
    position: relative;
    z-index: 2;
    border-top: 1px solid rgba(148,163,184,0.2);
    padding-top: 14px;
    display: flex;
    justify-content: space-between;
    font-family: ui-monospace, monospace;
    font-size: 11px;
    color: ${params.palette.textMuted};
  }
  ${presetCss}
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; clip-path: none !important; }
  }
</style>
</head>
<body>
  <article class="stage" data-motion-preset="${escapeXml(params.presetId)}" role="img" aria-label="${headline}">
    <div class="bar"></div>
    <div class="eyebrow">${escapeXml(brandUpper)} · ${eyebrow}</div>
    <div>
      <h1 class="headline">${headline}</h1>
      <p class="sub">${subheadline}</p>
      <span class="cta">${ctaLabel} &rarr;</span>
    </div>
    <div class="footer">
      <span>${footerLeft}</span>
      <span>${params.format.width}x${params.format.height} · ${escapeXml(presetLabel)}</span>
    </div>
  </article>
</body>
</html>`;
}

export function downloadMemberMotionHtml(params: {
  title: string;
  spec: NeutralArtboardSpec;
  format: NeutralArtboardFormat;
  palette: NeutralArtboardPalette;
  identity: ArtboardBrandIdentity;
  presetId: BrandRoomMotionPresetId;
}) {
  const html = buildMemberMotionHtmlPackage(params);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  triggerClientFileDownload(
    blob,
    `${slugifyArtboardFilename(params.title)}-${params.format.id}-motion.html`
  );
}

export const BrandMotionPreview: React.FC<BrandMotionPreviewProps> = ({
  spec,
  format,
  palette,
  identity,
  presetId,
  title,
  onExportPosterPng,
  onExportHtmlMotion,
  className = "",
}) => {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  });
  const [manualReduced, setManualReduced] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0.35);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listener = (e: MediaQueryListEvent) => setPrefersReduced(e.matches);
    mq.addEventListener?.("change", listener);
    return () => mq.removeEventListener?.("change", listener);
  }, []);

  const effectiveReduced = prefersReduced || manualReduced;

  useEffect(() => {
    if (!isPlaying || effectiveReduced) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
      return;
    }
    const durationMs = 5500;
    const tick = (now: number) => {
      if (lastTsRef.current === null) lastTsRef.current = now;
      const dt = now - lastTsRef.current;
      lastTsRef.current = now;
      setProgress((prev) => (prev + dt / durationMs) % 1);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
    };
  }, [isPlaying, effectiveReduced, presetId]);

  const frame = useMemo(
    () => computeMemberMotionFrame(presetId, progress, effectiveReduced),
    [presetId, progress, effectiveReduced]
  );

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
        {!effectiveReduced && isPlaying ? (
          <div
            style={{
              transform: `translateY(${frame.shiftY}px) scale(${frame.scale})`,
              opacity: frame.stutterDim ? 0.85 : frame.opacity,
              clipPath:
                frame.veilClipPct > 0
                  ? `inset(0 ${frame.veilClipPct}% 0 0)`
                  : undefined,
              transition: "none",
            }}
          >
            <NeutralArtboard
              spec={spec}
              format={format}
              palette={palette}
              identity={identity}
            />
          </div>
        ) : (
          /* Static Poster Frame Fallback when paused or reduced-motion active */
          <NeutralArtboard
            spec={spec}
            format={format}
            palette={palette}
            identity={identity}
          />
        )}

        <div className="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-900/90 px-3 py-1.5 text-[11px] font-mono text-zinc-400">
          <span>
            {effectiveReduced
              ? "REDUCED MOTION · STATIC POSTER FRAME"
              : isPlaying
              ? `MOTION ACTIVE · ${presetId.toUpperCase()} · ${Math.round(progress * 100)}%`
              : "PAUSED · STATIC POSTER FRAME"}
          </span>
          <span className="text-zinc-500">HTML5 + PNG POSTER</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlaying((v) => !v)}
            disabled={effectiveReduced}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            onClick={() => setProgress(0)}
            disabled={effectiveReduced}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
            title="Restart sequence"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setManualReduced((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              effectiveReduced
                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <Accessibility className="h-3.5 w-3.5" />
            {effectiveReduced ? "Static Fallback On" : "Reduced Motion"}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {onExportPosterPng && (
            <button
              type="button"
              onClick={onExportPosterPng}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <FileImage className="h-3.5 w-3.5" />
              Poster PNG
            </button>
          )}
          {onExportHtmlMotion && (
            <button
              type="button"
              onClick={onExportHtmlMotion}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Code2 className="h-3.5 w-3.5" />
              HTML5 Motion
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
