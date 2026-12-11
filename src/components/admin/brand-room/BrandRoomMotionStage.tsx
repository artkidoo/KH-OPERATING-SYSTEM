import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Repeat,
  Download,
  Save,
  Plus,
  Trash2,
  Calendar,
  Sparkles,
  Accessibility,
  Film,
  CheckCircle2,
  FileImage,
  Code2,
} from "lucide-react";
import {
  BrandRoomAssetStatus,
  BrandRoomBrandKit,
  BrandRoomIllustrationId,
  BrandRoomIllustrationMeta,
  BrandRoomMotionAspectRatio,
  BrandRoomMotionComposition,
  BrandRoomMotionDirectionId,
  BrandRoomMotionDirectionMeta,
  BrandRoomMotionPresetId,
  BrandRoomMotionPresetMeta,
  BrandRoomPaletteMeta,
} from "../../../types";
import { renderVectorIllustrationJsx } from "../brandRoomIllustrations";

interface BrandRoomMotionStageProps {
  compositions: BrandRoomMotionComposition[];
  directions: BrandRoomMotionDirectionMeta[];
  presets: BrandRoomMotionPresetMeta[];
  palettes: BrandRoomPaletteMeta[];
  illustrations: BrandRoomIllustrationMeta[];
  brandKit: BrandRoomBrandKit;
  canMutate: boolean;
  draftSeed?: Partial<BrandRoomMotionComposition> | null;
  onClearDraftSeed?: () => void;
  onSaveComposition: (
    payload: Partial<BrandRoomMotionComposition> & { title: string },
    existingId?: string | null
  ) => Promise<BrandRoomMotionComposition | null>;
  onDeleteComposition: (id: string) => Promise<void>;
  onRecordExport: (id: string, format: "html_motion" | "poster_png" | "svg_frame") => Promise<void>;
  onScheduleInPlanner: (comp: BrandRoomMotionComposition) => void;
  onNotify: (notice: { type: "success" | "error" | "info"; text: string }) => void;
}

const ASPECT_DIMENSIONS: Record<BrandRoomMotionAspectRatio, { w: number; h: number; maxStageWidth: string }> = {
  "1:1": { w: 1080, h: 1080, maxStageWidth: "410px" },
  "4:5": { w: 1080, h: 1350, maxStageWidth: "355px" },
  "9:16": { w: 1080, h: 1920, maxStageWidth: "252px" },
  "16:9": { w: 1920, h: 1080, maxStageWidth: "560px" },
};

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

function computePresetMotionState(
  presetId: BrandRoomMotionPresetId,
  progress: number,
  wordCount: number,
  reducedMotion: boolean
) {
  if (reducedMotion) {
    return {
      veilClipInset: 0,
      headlineShiftY: 0,
      headlineOpacity: 1,
      subOpacity: 1,
      ctaOpacity: 1,
      radarScale: 1,
      radarOpacity: 0.25,
      wordIndex: 0,
      wordOpacity: 1,
      illustrationScale: 1,
      illustrationShiftX: 0,
      ruleScaleX: 1,
      stutterFlash: false,
      splitGapPx: 0,
    };
  }

  const t = clamp01(progress);
  const wordIdx = Math.min(Math.max(0, wordCount - 1), Math.floor(t * Math.max(1, wordCount)));
  const wordLocal = (t * Math.max(1, wordCount)) % 1;
  const wordOpacity = wordLocal < 0.14 ? easeOutCubic(wordLocal / 0.14) : wordLocal > 0.88 ? 1 - (wordLocal - 0.88) / 0.12 : 1;

  switch (presetId) {
    case "editorial_sweep": {
      const sweep = easeInOutQuad(clamp01(t / 0.35));
      return {
        veilClipInset: Math.round((1 - sweep) * 100),
        headlineShiftY: (1 - easeOutCubic(clamp01(t / 0.4))) * 22,
        headlineOpacity: easeOutCubic(clamp01((t - 0.08) / 0.25)),
        subOpacity: easeOutCubic(clamp01((t - 0.25) / 0.28)),
        ctaOpacity: easeOutCubic(clamp01((t - 0.42) / 0.25)),
        radarScale: 0.9 + Math.sin(t * Math.PI * 2) * 0.08,
        radarOpacity: 0.18,
        wordIndex: wordIdx,
        wordOpacity,
        illustrationScale: 0.94 + easeOutCubic(t) * 0.08,
        illustrationShiftX: (1 - sweep) * 24,
        ruleScaleX: sweep,
        stutterFlash: false,
        splitGapPx: 0,
      };
    }
    case "brutalist_stutter": {
      const step = Math.floor(t * 6);
      const stepPulse = step % 2 === 1 && t < 0.32;
      return {
        veilClipInset: 0,
        headlineShiftY: t < 0.18 ? (step % 2 === 0 ? -6 : 6) : 0,
        headlineOpacity: t > 0.05 ? 1 : 0.2,
        subOpacity: t > 0.28 ? 1 : 0.15,
        ctaOpacity: t > 0.48 ? 1 : 0.2,
        radarScale: 1 + (step % 3) * 0.07,
        radarOpacity: 0.22,
        wordIndex: wordIdx,
        wordOpacity: 1,
        illustrationScale: step % 2 === 0 ? 1.02 : 0.98,
        illustrationShiftX: 0,
        ruleScaleX: clamp01(t / 0.25),
        stutterFlash: stepPulse,
        splitGapPx: 0,
      };
    }
    case "signal_pulse": {
      const cycle = (t * 2) % 1;
      return {
        veilClipInset: 0,
        headlineShiftY: (1 - easeOutCubic(clamp01(t / 0.3))) * 14,
        headlineOpacity: easeOutCubic(clamp01(t / 0.22)),
        subOpacity: easeOutCubic(clamp01((t - 0.2) / 0.25)),
        ctaOpacity: easeOutCubic(clamp01((t - 0.35) / 0.25)),
        radarScale: 0.65 + cycle * 0.85,
        radarOpacity: (1 - cycle) * 0.48,
        wordIndex: wordIdx,
        wordOpacity,
        illustrationScale: 1 + Math.sin(t * Math.PI * 2) * 0.03,
        illustrationShiftX: 0,
        ruleScaleX: easeOutCubic(clamp01(t / 0.35)),
        stutterFlash: false,
        splitGapPx: 0,
      };
    }
    case "split_reveal": {
      const open = easeInOutQuad(clamp01(t / 0.38));
      return {
        veilClipInset: 0,
        headlineShiftY: 0,
        headlineOpacity: open,
        subOpacity: easeOutCubic(clamp01((t - 0.24) / 0.26)),
        ctaOpacity: easeOutCubic(clamp01((t - 0.42) / 0.24)),
        radarScale: 1,
        radarOpacity: 0.16,
        wordIndex: wordIdx,
        wordOpacity,
        illustrationScale: 0.92 + open * 0.08,
        illustrationShiftX: 0,
        ruleScaleX: open,
        stutterFlash: false,
        splitGapPx: Math.round((1 - open) * 50),
      };
    }
    case "product_spotlight": {
      const focus = easeOutCubic(clamp01(t / 0.4));
      return {
        veilClipInset: 0,
        headlineShiftY: (1 - focus) * 18,
        headlineOpacity: focus,
        subOpacity: easeOutCubic(clamp01((t - 0.22) / 0.25)),
        ctaOpacity: easeOutCubic(clamp01((t - 0.45) / 0.25)),
        radarScale: 0.9 + focus * 0.15,
        radarOpacity: 0.2,
        wordIndex: wordIdx,
        wordOpacity,
        illustrationScale: 0.88 + focus * 0.14,
        illustrationShiftX: 0,
        ruleScaleX: focus,
        stutterFlash: false,
        splitGapPx: 0,
      };
    }
    case "kinetic_typography":
    default: {
      const enter = easeOutCubic(clamp01(t / 0.3));
      return {
        veilClipInset: 0,
        headlineShiftY: (1 - enter) * 26,
        headlineOpacity: enter,
        subOpacity: easeOutCubic(clamp01((t - 0.2) / 0.25)),
        ctaOpacity: easeOutCubic(clamp01((t - 0.38) / 0.25)),
        radarScale: 0.95 + Math.sin(t * Math.PI * 2) * 0.05,
        radarOpacity: 0.22,
        wordIndex: wordIdx,
        wordOpacity,
        illustrationScale: 0.96 + enter * 0.05,
        illustrationShiftX: 0,
        ruleScaleX: easeOutCubic(clamp01(t / 0.25)),
        stutterFlash: false,
        splitGapPx: 0,
      };
    }
  }
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildStandaloneMotionHtml(params: {
  title: string;
  eyebrow: string;
  headline: string;
  subheadline: string;
  kineticWords: string[];
  ctaLabel: string;
  aspectRatio: BrandRoomMotionAspectRatio;
  palette: BrandRoomPaletteMeta;
  durationSec: number;
  loop: boolean;
  brandKit: BrandRoomBrandKit;
  showBrandKitFooter: boolean;
}): string {
  const { w, h } = ASPECT_DIMENSIONS[params.aspectRatio];
  const words = params.kineticWords.length ? params.kineticWords : ["KEEDOHUB"];
  const bg = params.palette.background || "#080808";
  const fg = params.palette.textPrimary || "#FAFAFA";
  const muted = params.palette.textMuted || "#A1A1AA";
  const accent = "#FF1E1E";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(params.title)} — KeedoHub Motion Export</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100vh;
    background: #050506;
    color: ${fg};
    font-family: 'Space Grotesk', system-ui, -apple-system, sans-serif;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }
  .canvas {
    position: relative;
    width: min(92vw, ${Math.round((w / h) * 640)}px);
    aspect-ratio: ${w} / ${h};
    background: ${bg};
    border: 1px solid rgba(255,255,255,0.14);
    overflow: hidden;
    padding: 7%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .accent-bar {
    position: absolute;
    left: 0;
    top: 0;
    height: 4px;
    width: 100%;
    background: ${accent};
    transform-origin: left center;
    animation: ruleDraw ${params.durationSec}s cubic-bezier(0.22,1,0.36,1) ${params.loop ? "infinite" : "forwards"};
  }
  .eyebrow {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    letter-spacing: 0.22em;
    color: ${accent};
    font-weight: 700;
    text-transform: uppercase;
  }
  .kinetic-band {
    font-size: clamp(20px, 3.8vw, 38px);
    font-weight: 800;
    letter-spacing: -0.02em;
    color: ${accent};
    animation: kineticPulse ${Math.max(1.2, params.durationSec / Math.max(1, words.length)).toFixed(2)}s ease-in-out ${params.loop ? "infinite" : "1"};
  }
  .headline {
    font-size: clamp(26px, 4.4vw, 52px);
    line-height: 1.02;
    font-weight: 800;
    letter-spacing: -0.03em;
    animation: riseIn ${params.durationSec}s cubic-bezier(0.16,1,0.3,1) ${params.loop ? "infinite" : "forwards"};
  }
  .sub {
    font-size: clamp(13px, 1.8vw, 18px);
    line-height: 1.45;
    color: ${muted};
    margin-top: 14px;
  }
  .cta {
    display: inline-block;
    margin-top: 22px;
    padding: 11px 22px;
    background: ${accent};
    color: #fff;
    font-weight: 700;
    font-size: 13px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .footer {
    border-top: 1px solid rgba(255,255,255,0.12);
    padding-top: 14px;
    display: flex;
    justify-content: space-between;
    font-family: ui-monospace, monospace;
    font-size: 11px;
    color: ${muted};
  }
  @keyframes ruleDraw {
    0% { transform: scaleX(0); }
    35%, 92% { transform: scaleX(1); }
    100% { transform: scaleX(0.1); }
  }
  @keyframes riseIn {
    0% { opacity: 0; transform: translateY(20px); }
    20%, 88% { opacity: 1; transform: translateY(0); }
    100% { opacity: 0.35; transform: translateY(-6px); }
  }
  @keyframes kineticPulse {
    0%, 100% { opacity: 0.35; transform: translateY(4px); }
    25%, 75% { opacity: 1; transform: translateY(0); }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; }
  }
</style>
</head>
<body>
  <article class="canvas" role="img" aria-label="${escapeHtml(params.headline)}">
    <div class="accent-bar"></div>
    <div class="eyebrow">${escapeHtml(params.eyebrow)} · ${escapeHtml(words.join(" / "))}</div>
    <div>
      <div class="kinetic-band" id="kw">${escapeHtml(words[0])}</div>
      <h1 class="headline">${escapeHtml(params.headline)}</h1>
      <p class="sub">${escapeHtml(params.subheadline)}</p>
      <span class="cta">${escapeHtml(params.ctaLabel)}</span>
    </div>
    ${
      params.showBrandKitFooter
        ? `<div class="footer"><span>${escapeHtml(params.brandKit.brandName)} · ${escapeHtml(params.brandKit.location)}</span><span>${escapeHtml(params.brandKit.websiteUrl || "keedohub.com.ng")}</span></div>`
        : `<div class="footer"><span>${escapeHtml(params.aspectRatio)}</span><span>KEEDOHUB MOTION</span></div>`
    }
  </article>
  <script>
    (function () {
      var words = ${JSON.stringify(words)};
      var el = document.getElementById("kw");
      if (!el || words.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      var i = 0;
      setInterval(function () {
        i = (i + 1) % words.length;
        el.textContent = words[i];
      }, ${Math.max(900, Math.round((params.durationSec * 1000) / Math.max(1, words.length)))});
    })();
  </script>
</body>
</html>`;
}

export const BrandRoomMotionStage: React.FC<BrandRoomMotionStageProps> = ({
  compositions,
  directions,
  presets,
  palettes,
  illustrations,
  brandKit,
  canMutate,
  draftSeed,
  onClearDraftSeed,
  onSaveComposition,
  onDeleteComposition,
  onRecordExport,
  onScheduleInPlanner,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(compositions[0]?.id || null);
  const [title, setTitle] = useState("Kinetic Manifesto Composition");
  const [directionId, setDirectionId] = useState<BrandRoomMotionDirectionId>("kinetic_typo_ad");
  const [presetId, setPresetId] = useState<BrandRoomMotionPresetId>("kinetic_typography");
  const [aspectRatio, setAspectRatio] = useState<BrandRoomMotionAspectRatio>("4:5");
  const [paletteId, setPaletteId] = useState<string>(palettes[0]?.id || "keedo_crimson_obsidian");
  const [illustrationId, setIllustrationId] = useState<BrandRoomIllustrationId>("brand_identity_architecture");
  const [eyebrow, setEyebrow] = useState("KEEDOHUB STUDIO");
  const [headline, setHeadline] = useState("YOUR CREATIVE DEPARTMENT, ALWAYS ON.");
  const [subheadline, setSubheadline] = useState(
    "One architectural system uniting release timelines, brand governance, and studio craft."
  );
  const [kineticWordsText, setKineticWordsText] = useState("DIRECTION, PRECISION, CADENCE");
  const [ctaLabel, setCtaLabel] = useState("Explore Workspace");
  const [durationSec, setDurationSec] = useState(6);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [loop, setLoop] = useState(true);
  const [showBrandKitFooter, setShowBrandKitFooter] = useState(true);
  const [status, setStatus] = useState<BrandRoomAssetStatus>("draft");

  // Timeline playback state
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0.28);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const svgExportRef = useRef<SVGSVGElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);

  const loadIntoEditor = (comp: BrandRoomMotionComposition) => {
    setSelectedId(comp.id);
    setTitle(comp.title);
    setDirectionId(comp.directionId);
    setPresetId(comp.presetId);
    setAspectRatio(comp.aspectRatio);
    setPaletteId(comp.paletteId);
    setIllustrationId(comp.illustrationId);
    setEyebrow(comp.eyebrow);
    setHeadline(comp.headline);
    setSubheadline(comp.subheadline);
    setKineticWordsText((comp.kineticWords || []).join(", "));
    setCtaLabel(comp.ctaLabel);
    setDurationSec(comp.durationSec || 6);
    setSpeed(comp.defaultSpeed || 1);
    setLoop(comp.loop !== false);
    setShowBrandKitFooter(comp.showBrandKitFooter !== false);
    setStatus(comp.status || "draft");
    setProgress(0);
    setIsPlaying(true);
  };

  useEffect(() => {
    if (!selectedId && compositions.length > 0 && !draftSeed) {
      loadIntoEditor(compositions[0]);
    }
  }, [compositions]);

  useEffect(() => {
    if (draftSeed) {
      setSelectedId(null);
      if (draftSeed.title) setTitle(draftSeed.title);
      if (draftSeed.directionId) setDirectionId(draftSeed.directionId);
      if (draftSeed.presetId) setPresetId(draftSeed.presetId);
      if (draftSeed.aspectRatio) setAspectRatio(draftSeed.aspectRatio);
      if (draftSeed.eyebrow) setEyebrow(draftSeed.eyebrow);
      if (draftSeed.headline) setHeadline(draftSeed.headline);
      if (draftSeed.subheadline) setSubheadline(draftSeed.subheadline);
      if (draftSeed.ctaLabel) setCtaLabel(draftSeed.ctaLabel);
      if (draftSeed.kineticWords?.length) setKineticWordsText(draftSeed.kineticWords.join(", "));
      setProgress(0);
      setIsPlaying(true);
      onClearDraftSeed?.();
    }
  }, [draftSeed]);

  // Listen to OS prefers-reduced-motion dynamically
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", listener);
    return () => mq.removeEventListener?.("change", listener);
  }, []);

  // Animation loop driven by requestAnimationFrame
  useEffect(() => {
    if (!isPlaying || reducedMotion) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const dtSec = (now - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = now;

      setProgress((prev) => {
        const delta = (dtSec * speed) / Math.max(2, durationSec);
        const next = prev + delta;
        if (next >= 1) {
          if (loop) {
            return next % 1;
          }
          setIsPlaying(false);
          return 1;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
    };
  }, [isPlaying, reducedMotion, durationSec, speed, loop]);

  const activePalette = useMemo(() => {
    const found = palettes.find((p) => p.id === paletteId);
    if (found) return found;
    return {
      id: "signal_black",
      name: "Signal Black & Crimson",
      background: "#080808",
      surface: "#121214",
      accent: "#FF1E1E",
      textPrimary: "#FAFAFA",
      textMuted: "#A1A1AA",
    };
  }, [palettes, paletteId]);

  const kineticWords = useMemo(
    () =>
      kineticWordsText
        .split(",")
        .map((w) => w.trim())
        .filter(Boolean)
        .slice(0, 6),
    [kineticWordsText]
  );

  const motionState = useMemo(
    () => computePresetMotionState(presetId, progress, kineticWords.length, reducedMotion),
    [presetId, progress, kineticWords.length, reducedMotion]
  );

  const stageDims = ASPECT_DIMENSIONS[aspectRatio];
  const currentSec = (progress * durationSec).toFixed(1);
  const currentPresetMeta = presets.find((p) => p.id === presetId);
  const currentDirectionMeta = directions.find((d) => d.id === directionId);
  const activeWord = kineticWords[motionState.wordIndex] || "KEEDOHUB";
  const selectedComp = compositions.find((c) => c.id === selectedId) || null;

  const handleSave = async () => {
    if (!canMutate) return;
    setSaving(true);
    try {
      const saved = await onSaveComposition(
        {
          title: title.trim() || "Untitled Motion Composition",
          directionId,
          presetId,
          aspectRatio,
          paletteId,
          illustrationId,
          eyebrow,
          headline,
          subheadline,
          kineticWords,
          ctaLabel,
          durationSec,
          defaultSpeed: speed,
          loop,
          showBrandKitFooter,
          status,
        },
        selectedId
      );
      if (saved) {
        setSelectedId(saved.id);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleNewComposition = () => {
    setSelectedId(null);
    setTitle("New Signal Motion Piece");
    setEyebrow("KEEDOHUB STUDIO");
    setHeadline("DESIGNED TO MOVE WITH AUTHORITY.");
    setSubheadline("Built cleanly in Motion Creative for high-impact campaign windows.");
    setKineticWordsText("INTENT, RHYTHM, LAUNCH");
    setCtaLabel("Explore System");
    setStatus("draft");
    setProgress(0);
    setIsPlaying(true);
  };

  const handleExportHtmlMotion = async () => {
    setExporting("html");
    try {
      const html = buildStandaloneMotionHtml({
        title,
        eyebrow,
        headline,
        subheadline,
        kineticWords,
        ctaLabel,
        aspectRatio,
        palette: activePalette,
        durationSec,
        loop,
        brandKit,
        showBrandKitFooter,
      });
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "keedohub-motion"}-${aspectRatio.replace(":", "x")}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (selectedId && canMutate) {
        await onRecordExport(selectedId, "html_motion");
      }
      onNotify({
        type: "success",
        text: "Downloaded playable standalone HTML/CSS motion bundle.",
      });
    } finally {
      setExporting(null);
    }
  };

  const handleExportPosterPng = async () => {
    if (!svgExportRef.current) return;
    setExporting("png");
    try {
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svgExportRef.current);
      const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = stageDims.w;
          canvas.height = stageDims.h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(svgUrl);
            reject(new Error("Canvas unavailable"));
            return;
          }
          ctx.drawImage(img, 0, 0, stageDims.w, stageDims.h);
          URL.revokeObjectURL(svgUrl);
          canvas.toBlob((blob) => {
            if (!blob) {
              reject(new Error("PNG generation failed"));
              return;
            }
            const pngUrl = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = pngUrl;
            a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "motion-frame"}-keyframe.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(pngUrl);
            resolve();
          }, "image/png");
        };
        img.onerror = () => {
          URL.revokeObjectURL(svgUrl);
          reject(new Error("Failed to rasterize SVG keyframe"));
        };
        img.src = svgUrl;
      });
      if (selectedId && canMutate) {
        await onRecordExport(selectedId, "poster_png");
      }
      onNotify({
        type: "success",
        text: `Exported ${stageDims.w}×${stageDims.h}px motion keyframe PNG.`,
      });
    } catch (err: any) {
      onNotify({ type: "error", text: err?.message || "Keyframe export failed." });
    } finally {
      setExporting(null);
    }
  };

  // Highlight signal red consistently while preserving palette polarity
  const stageBg = activePalette.background || "#080808";
  const stageAccent = "#FF1E1E";
  const stageText = activePalette.textPrimary || "#FAFAFA";
  const stageMuted = activePalette.textMuted || "#A1A1AA";

  return (
    <div className="space-y-6">
      {/* Top Studio Mode Bar + Saved Compositions Strip */}
      <div className="border-b border-[var(--bento-border)] pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--accent-color)] font-bold">
            <Film className="w-3.5 h-3.5" />
            <span>Motion Creative Studio</span>
          </div>
          <h4 className="text-lg sm:text-xl font-bold tracking-tight text-theme-main">
            Kinetic Typography, Motion Posters &amp; Social Loops
          </h4>
          <p className="text-xs text-theme-muted max-w-2xl">
            Real-time browser timeline playback, aspect ratio switching, and reusable KeedoHub motion presets. Exports playable HTML/SVG motion cards and keyframe PNG stills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canMutate && (
            <button
              type="button"
              onClick={handleNewComposition}
              className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              <span>New Motion Piece</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setReducedMotion((v) => !v)}
            aria-pressed={reducedMotion}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              reducedMotion
                ? "border-[var(--accent-color)] bg-[var(--accent-color)]/12 text-[var(--accent-color)]"
                : "border-[var(--bento-border)] bg-theme-card/30 text-theme-muted hover:text-theme-main"
            }`}
          >
            <Accessibility className="w-3.5 h-3.5" />
            <span>{reducedMotion ? "Reduced Motion On" : "Reduced Motion"}</span>
          </button>
        </div>
      </div>

      {/* Saved Motion Compositions Horizontal Selector */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-theme-muted">
          <span>Saved Motion Library ({compositions.length})</span>
          <span className="tabular-nums">Select piece to preview or customize</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {compositions.map((comp) => {
            const active = comp.id === selectedId;
            const dir = directions.find((d) => d.id === comp.directionId);
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => loadIntoEditor(comp)}
                className={`workspace-os-glass p-3.5 text-left cursor-pointer flex flex-col justify-between gap-2 ${
                  active
                    ? "!border-[var(--accent-color)]/70 !bg-[var(--accent-color)]/[0.06]"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className={active ? "text-[var(--accent-color)] font-bold uppercase" : "text-theme-muted uppercase"}>
                    {dir?.label || comp.directionId}
                  </span>
                  <span className="tabular-nums text-theme-muted">{comp.aspectRatio} · {comp.durationSec}s</span>
                </div>
                <div className="text-xs font-bold text-theme-main line-clamp-1">{comp.title}</div>
                <div className="text-[11px] text-theme-muted line-clamp-1">
                  {comp.presetId.replace(/_/g, " ")} · {comp.status}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Stage + Director Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: TRANSPARENT OS LIVE MOTION STAGE & TIMELINE TRANSPORT (7 cols) */}
        <div className="xl:col-span-7 workspace-os-stage p-4 sm:p-6 space-y-5">
          {/* Stage Top Bar: Aspect Ratios + Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--accent-color)] font-bold">
                {currentDirectionMeta?.label || "Motion Composition"} · {currentPresetMeta?.label}
              </div>
              <div className="text-xs font-mono tabular-nums text-theme-muted">
                {stageDims.w}×{stageDims.h}px · {aspectRatio} · {durationSec}s Loop
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 p-0.5 backdrop-blur-md">
              {(["1:1", "4:5", "9:16", "16:9"] as BrandRoomMotionAspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums cursor-pointer whitespace-nowrap transition-colors ${
                    aspectRatio === ratio
                      ? "bg-[var(--accent-color)] text-white font-bold"
                      : "text-theme-muted hover:text-theme-main"
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          {/* Live Viewport Canvas */}
          <div className="min-h-[380px] flex items-center justify-center py-4 px-3 rounded-2xl bg-bento-grid border border-[var(--bento-border)] overflow-hidden">
            <div
              className="w-full relative overflow-hidden rounded-lg border border-[var(--bento-border)] shadow-2xl transition-all duration-300"
              style={{
                maxWidth: stageDims.maxStageWidth,
                aspectRatio: `${stageDims.w} / ${stageDims.h}`,
                backgroundColor: motionState.stutterFlash ? stageAccent : stageBg,
              }}
            >
              <svg
                ref={svgExportRef}
                viewBox={`0 0 ${stageDims.w} ${stageDims.h}`}
                className="w-full h-full block select-none"
                role="img"
                aria-label={`${title} live motion composition`}
              >
                <defs>
                  <clipPath id="stage-sweep-clip">
                    <rect
                      x={0}
                      y={0}
                      width={stageDims.w * ((100 - motionState.veilClipInset) / 100)}
                      height={stageDims.h}
                    />
                  </clipPath>
                </defs>

                {/* Base plate */}
                <rect
                  x={0}
                  y={0}
                  width={stageDims.w}
                  height={stageDims.h}
                  fill={motionState.stutterFlash ? stageAccent : stageBg}
                />

                {/* Subtle architectural editorial grid lines */}
                <g opacity={0.14} stroke={stageText} strokeWidth={1.5}>
                  <line x1={stageDims.w * 0.08} y1={0} x2={stageDims.w * 0.08} y2={stageDims.h} />
                  <line x1={stageDims.w * 0.92} y1={0} x2={stageDims.w * 0.92} y2={stageDims.h} />
                  <line x1={0} y1={stageDims.h * 0.14} x2={stageDims.w} y2={stageDims.h * 0.14} />
                  <line x1={0} y1={stageDims.h * 0.86} x2={stageDims.w} y2={stageDims.h * 0.86} />
                </g>

                {/* Signal pulse / focal ring geometry */}
                <g
                  transform={`translate(${stageDims.w * 0.72}, ${stageDims.h * 0.36}) scale(${motionState.radarScale})`}
                  opacity={motionState.radarOpacity}
                >
                  <circle r={stageDims.w * 0.24} fill="none" stroke={stageAccent} strokeWidth={2.5} />
                  <circle r={stageDims.w * 0.15} fill="none" stroke={stageAccent} strokeWidth={1.5} />
                </g>

                {/* Top progress accent line */}
                <rect
                  x={0}
                  y={0}
                  width={stageDims.w * motionState.ruleScaleX}
                  height={8}
                  fill={motionState.stutterFlash ? "#080808" : stageAccent}
                />

                {/* Content Layer with Preset Reveal */}
                <g clipPath={presetId === "editorial_sweep" ? "url(#stage-sweep-clip)" : undefined}>
                  {/* Eyebrow + Word Counter */}
                  <text
                    x={stageDims.w * 0.08}
                    y={stageDims.h * 0.095}
                    fill={motionState.stutterFlash ? "#080808" : stageAccent}
                    fontSize={Math.round(stageDims.w * 0.024)}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    letterSpacing={4}
                  >
                    {eyebrow.toUpperCase().slice(0, 42)}
                  </text>

                  {/* Vector Artwork Centerpiece (positioned intelligently per ratio) */}
                  <g
                    transform={`translate(${
                      aspectRatio === "16:9" ? stageDims.w * 0.54 : stageDims.w * 0.45
                    }, ${
                      aspectRatio === "9:16" ? stageDims.h * 0.17 : stageDims.h * 0.16
                    }) scale(${
                      ((aspectRatio === "16:9" ? 0.62 : 0.76) * stageDims.w) / 600 * motionState.illustrationScale
                    }) translate(${motionState.illustrationShiftX}, 0)`}
                    opacity={directionId === "kinetic_typo_ad" ? 0.34 : 0.78}
                  >
                    {renderVectorIllustrationJsx(illustrationId, {
                      accent: motionState.stutterFlash ? "#FFFFFF" : stageAccent,
                      ink: stageText,
                      muted: stageMuted,
                      surface: activePalette.surface || "#141418",
                      background: stageBg,
                    })}
                  </g>

                  {/* Kinetic Rotating Hero Word Band */}
                  <text
                    x={stageDims.w * 0.08}
                    y={
                      aspectRatio === "9:16"
                        ? stageDims.h * 0.48
                        : aspectRatio === "16:9"
                        ? stageDims.h * 0.34
                        : stageDims.h * 0.42
                    }
                    fill={motionState.stutterFlash ? "#080808" : stageAccent}
                    opacity={motionState.wordOpacity}
                    fontSize={Math.round(stageDims.w * (aspectRatio === "16:9" ? 0.036 : 0.052))}
                    fontWeight={800}
                    fontFamily="'Space Grotesk', system-ui, sans-serif"
                    letterSpacing={-1}
                  >
                    {activeWord.toUpperCase()}
                  </text>

                  {/* Primary Headline (Wrapped cleanly) */}
                  {(() => {
                    const words = (headline || "KEEDOHUB STUDIO").split(/\s+/);
                    const lines: string[] = [];
                    const maxChars = aspectRatio === "16:9" ? 26 : 19;
                    let cur = "";
                    for (const w of words) {
                      if ((cur + " " + w).trim().length > maxChars && cur) {
                        lines.push(cur);
                        cur = w;
                      } else {
                        cur = (cur + " " + w).trim();
                      }
                    }
                    if (cur) lines.push(cur);
                    const clipped = lines.slice(0, 4);
                    const startY =
                      aspectRatio === "9:16"
                        ? stageDims.h * 0.55
                        : aspectRatio === "16:9"
                        ? stageDims.h * 0.44
                        : stageDims.h * 0.51;
                    const fontSize = Math.round(stageDims.w * (aspectRatio === "16:9" ? 0.044 : 0.062));

                    return clipped.map((line, i) => (
                      <text
                        key={i}
                        x={stageDims.w * 0.08}
                        y={startY + i * (fontSize * 1.12) + motionState.headlineShiftY}
                        fill={motionState.stutterFlash ? "#FFFFFF" : stageText}
                        opacity={motionState.headlineOpacity}
                        fontSize={fontSize}
                        fontWeight={800}
                        fontFamily="'Space Grotesk', system-ui, sans-serif"
                        letterSpacing={-1.5}
                      >
                        {line}
                      </text>
                    ));
                  })()}

                  {/* Subheadline */}
                  {(() => {
                    const words = (subheadline || "").split(/\s+/);
                    const lines: string[] = [];
                    const maxChars = aspectRatio === "16:9" ? 46 : 36;
                    let cur = "";
                    for (const w of words) {
                      if ((cur + " " + w).trim().length > maxChars && cur) {
                        lines.push(cur);
                        cur = w;
                      } else {
                        cur = (cur + " " + w).trim();
                      }
                    }
                    if (cur) lines.push(cur);
                    const baseSubY =
                      aspectRatio === "9:16"
                        ? stageDims.h * 0.72
                        : aspectRatio === "16:9"
                        ? stageDims.h * 0.69
                        : stageDims.h * 0.72;
                    const subFontSize = Math.round(stageDims.w * (aspectRatio === "16:9" ? 0.017 : 0.025));

                    return lines.slice(0, 2).map((line, i) => (
                      <text
                        key={i}
                        x={stageDims.w * 0.08}
                        y={baseSubY + i * (subFontSize * 1.4)}
                        fill={motionState.stutterFlash ? "#FFE4E6" : stageMuted}
                        opacity={motionState.subOpacity}
                        fontSize={subFontSize}
                        fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                      >
                        {line}
                      </text>
                    ));
                  })()}

                  {/* CTA Marker */}
                  <g
                    transform={`translate(${stageDims.w * 0.08}, ${stageDims.h * 0.79})`}
                    opacity={motionState.ctaOpacity}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.max(stageDims.w * 0.24, ctaLabel.length * stageDims.w * 0.016 + 44)}
                      height={stageDims.h * 0.048}
                      fill={motionState.stutterFlash ? "#080808" : stageAccent}
                    />
                    <text
                      x={22}
                      y={stageDims.h * 0.031}
                      fill="#FFFFFF"
                      fontSize={Math.round(stageDims.w * (aspectRatio === "16:9" ? 0.014 : 0.021))}
                      fontWeight={700}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      letterSpacing={1.5}
                    >
                      {(ctaLabel || "EXPLORE").toUpperCase()}
                    </text>
                  </g>
                </g>

                {/* Split Veil Curtain for Split Aperture Preset */}
                {presetId === "split_reveal" && motionState.splitGapPx > 1 && (
                  <g opacity={0.94}>
                    <rect
                      x={0}
                      y={0}
                      width={(stageDims.w * (motionState.splitGapPx / 100))}
                      height={stageDims.h}
                      fill="#080808"
                    />
                    <rect
                      x={stageDims.w - stageDims.w * (motionState.splitGapPx / 100)}
                      y={0}
                      width={stageDims.w * (motionState.splitGapPx / 100)}
                      height={stageDims.h}
                      fill={stageAccent}
                    />
                  </g>
                )}

                {/* Brand Kit Verified Footer Strip */}
                {showBrandKitFooter && (
                  <g transform={`translate(${stageDims.w * 0.08}, ${stageDims.h * 0.92})`}>
                    <text
                      x={0}
                      y={0}
                      fill={stageText}
                      fontSize={Math.round(stageDims.w * (aspectRatio === "16:9" ? 0.014 : 0.021))}
                      fontWeight={700}
                      fontFamily="ui-monospace, monospace"
                      letterSpacing={2}
                    >
                      {(brandKit.brandName || "KEEDOHUB").toUpperCase()} · {brandKit.location || "LAGOS"}
                    </text>
                    <text
                      x={stageDims.w * 0.84}
                      y={0}
                      textAnchor="end"
                      fill={stageMuted}
                      fontSize={Math.round(stageDims.w * (aspectRatio === "16:9" ? 0.013 : 0.019))}
                      fontFamily="ui-monospace, monospace"
                    >
                      {(brandKit.websiteUrl || "https://keedohub.com.ng").replace(/^https?:\/\//i, "")}
                    </text>
                  </g>
                )}
              </svg>
            </div>
          </div>

          {/* Real Timeline & Playback Transport Bar */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (reducedMotion) setReducedMotion(false);
                    if (progress >= 0.99 && !loop) setProgress(0);
                    setIsPlaying((p) => !p);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-opacity"
                >
                  {isPlaying && !reducedMotion ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProgress(0);
                    if (!reducedMotion) setIsPlaying(true);
                  }}
                  title="Restart composition"
                  className="px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs text-theme-main flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLoop((v) => !v)}
                  aria-pressed={loop}
                  className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                    loop
                      ? "border-[var(--accent-color)]/60 bg-[var(--accent-color)]/12 text-theme-main font-semibold"
                      : "border-[var(--bento-border)] bg-theme-card/25 text-theme-muted"
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>{loop ? "Loop" : "Once"}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-xl border border-[var(--bento-border)] bg-theme-card/30 p-0.5">
                  {([0.5, 1, 1.5] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                        speed === sp
                          ? "bg-[var(--accent-color)] text-white font-bold"
                          : "text-theme-muted hover:text-theme-main"
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono tabular-nums text-theme-muted min-w-[82px] text-right">
                  {currentSec}s / {durationSec.toFixed(1)}s
                </span>
              </div>
            </div>

            {/* Interactive Timeline Scrubber */}
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-mono uppercase tracking-wider text-theme-muted shrink-0">
                Timeline
              </span>
              <input
                type="range"
                aria-label="Motion timeline scrubber"
                min={0}
                max={1000}
                value={Math.round(progress * 1000)}
                onChange={(e) => {
                  setIsPlaying(false);
                  setProgress(Number(e.target.value) / 1000);
                }}
                className="w-full accent-[var(--accent-color)] cursor-pointer"
              />
            </div>

            {/* Export & Handoff Strip */}
            <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exporting === "html"}
                  onClick={() => void handleExportHtmlMotion()}
                  className="workspace-os-row px-3 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Code2 className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  <span>{exporting === "html" ? "Exporting…" : "Export Playable HTML Motion"}</span>
                </button>
                <button
                  type="button"
                  disabled={exporting === "png"}
                  onClick={() => void handleExportPosterPng()}
                  className="workspace-os-row px-3 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileImage className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{exporting === "png" ? "Rendering…" : "Export Poster Frame (PNG)"}</span>
                </button>
              </div>
              <span className="text-[11px] font-mono text-theme-muted">
                Playable HTML + high-res keyframe PNG exports active.
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT: FROSTED OS DIRECTOR INSPECTOR (5 cols) */}
        <div className="xl:col-span-5 workspace-os-glass p-5 space-y-5">
          {/* Motion Direction Selector */}
          <div className="space-y-2">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted">
              1 · Motion Direction
            </label>
            <div className="grid grid-cols-2 gap-2">
              {directions.map((dir) => {
                const selected = dir.id === directionId;
                return (
                  <button
                    key={dir.id}
                    type="button"
                    disabled={!canMutate}
                    onClick={() => {
                      setDirectionId(dir.id);
                      setPresetId(dir.defaultPresetId);
                      setAspectRatio(dir.defaultAspectRatio);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-[var(--accent-color)] bg-[var(--accent-color)]/10 text-theme-main"
                        : "border-[var(--bento-border)] bg-theme-card/25 text-theme-muted hover:text-theme-main"
                    }`}
                  >
                    <div className="text-[10px] font-mono uppercase text-[var(--accent-color)] font-bold">{dir.categoryLabel}</div>
                    <div className="text-xs font-bold text-theme-main mt-0.5">{dir.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reusable Motion Preset Selector */}
          <div className="space-y-2">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted">
              2 · Reusable Motion Preset
            </label>
            <select
              value={presetId}
              disabled={!canMutate}
              onChange={(e) => {
                const next = e.target.value as BrandRoomMotionPresetId;
                setPresetId(next);
                const meta = presets.find((p) => p.id === next);
                if (meta) setDurationSec(meta.durationSec);
                setProgress(0);
              }}
              className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main font-semibold"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.durationSec}s) — {p.pacing}
                </option>
              ))}
            </select>
            {currentPresetMeta && (
              <p className="text-[11px] text-theme-muted">{currentPresetMeta.description}</p>
            )}
          </div>

          {/* Composition Copy & Visual Token Controls */}
          <div className="space-y-3 pt-2 border-t border-[var(--bento-border)]">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                Composition Title
              </label>
              <input
                type="text"
                value={title}
                disabled={!canMutate}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                  Eyebrow Tag
                </label>
                <input
                  type="text"
                  value={eyebrow}
                  disabled={!canMutate}
                  onChange={(e) => setEyebrow(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                  CTA Label
                </label>
                <input
                  type="text"
                  value={ctaLabel}
                  disabled={!canMutate}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                Kinetic Beat Words (Comma Separated)
              </label>
              <input
                type="text"
                value={kineticWordsText}
                disabled={!canMutate}
                onChange={(e) => setKineticWordsText(e.target.value)}
                placeholder="DIRECTION, PRECISION, CADENCE"
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-mono text-theme-main"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                Display Headline
              </label>
              <input
                type="text"
                value={headline}
                disabled={!canMutate}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs font-bold text-theme-main"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                Supporting Subheadline
              </label>
              <textarea
                rows={2}
                value={subheadline}
                disabled={!canMutate}
                onChange={(e) => setSubheadline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                  Vector Artwork Layer
                </label>
                <select
                  value={illustrationId}
                  disabled={!canMutate}
                  onChange={(e) => setIllustrationId(e.target.value as BrandRoomIllustrationId)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                >
                  {illustrations.map((il) => (
                    <option key={il.id} value={il.id}>
                      {il.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                  Color Surface Palette
                </label>
                <select
                  value={paletteId}
                  disabled={!canMutate}
                  onChange={(e) => setPaletteId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-theme-input border border-[var(--bento-border)] text-xs text-theme-main"
                >
                  {palettes.map((pal) => (
                    <option key={pal.id} value={pal.id}>
                      {pal.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center pt-1">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-theme-muted mb-1">
                  Duration ({durationSec}s)
                </label>
                <input
                  type="range"
                  min={3}
                  max={12}
                  step={1}
                  value={durationSec}
                  disabled={!canMutate}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full accent-[var(--accent-color)]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-theme-main cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={showBrandKitFooter}
                  disabled={!canMutate}
                  onChange={(e) => setShowBrandKitFooter(e.target.checked)}
                  className="accent-[var(--accent-color)]"
                />
                <span>Include Brand Kit Footer</span>
              </label>
            </div>
          </div>

          {/* Actions: Save + Schedule + Approve + Delete */}
          <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {canMutate && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="px-4 py-2 rounded-xl bg-[var(--accent-color)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-opacity"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? "Saving…" : selectedId ? "Save Changes" : "Save Composition"}</span>
                </button>
              )}

              {selectedComp && (
                <button
                  type="button"
                  onClick={() => onScheduleInPlanner(selectedComp)}
                  className="px-3 py-2 rounded-xl border border-[var(--bento-border)] bg-theme-card/30 hover:border-[var(--accent-color)]/60 text-xs font-semibold text-theme-main flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Calendar className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  <span>Schedule in Planner</span>
                </button>
              )}
            </div>

            {canMutate && selectedComp && (
              <div className="flex items-center gap-2">
                {selectedComp.status !== "approved" && (
                  <button
                    type="button"
                    onClick={async () => {
                      setStatus("approved");
                      await onSaveComposition({ ...selectedComp, title, status: "approved" }, selectedComp.id);
                    }}
                    className="px-2.5 py-2 rounded-xl border border-emerald-500/40 text-emerald-500 hover:bg-emerald-500/10 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onDeleteComposition(selectedComp.id)}
                  title="Delete composition"
                  className="p-2 rounded-xl border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
