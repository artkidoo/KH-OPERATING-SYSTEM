import React from "react";
import {
  BrandRoomBrandKit,
  BrandRoomIllustrationId,
  BrandRoomPaletteMeta,
} from "../../types";

export interface IllustrationBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Primitive =
  | {
      kind: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      rx?: number;
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      strokeWidth?: number;
      strokeOpacity?: number;
      strokeDasharray?: string;
      transform?: string;
    }
  | {
      kind: "circle";
      cx: number;
      cy: number;
      r: number;
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      strokeWidth?: number;
      strokeOpacity?: number;
      strokeDasharray?: string;
    }
  | {
      kind: "ellipse";
      cx: number;
      cy: number;
      rx: number;
      ry: number;
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      strokeWidth?: number;
      strokeOpacity?: number;
      transform?: string;
    }
  | {
      kind: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      strokeWidth?: number;
      strokeOpacity?: number;
      strokeDasharray?: string;
      strokeLinecap?: "round" | "butt" | "square";
    }
  | {
      kind: "path";
      d: string;
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      strokeWidth?: number;
      strokeOpacity?: number;
      strokeDasharray?: string;
      strokeLinecap?: "round" | "butt" | "square";
    }
  | {
      kind: "polygon";
      points: string;
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      strokeWidth?: number;
      strokeOpacity?: number;
    }
  | {
      kind: "text";
      x: number;
      y: number;
      text: string;
      fill: string;
      fillOpacity?: number;
      fontSize: number;
      fontWeight?: number;
      letterSpacing?: number;
      textAnchor?: "start" | "middle" | "end";
      fontFamily?: "mono" | "display" | "sans";
    };

function escapeXml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function getInkContrastForHex(hex: string): "#FFFFFF" | "#0F172A" {
  const clean = String(hex || "").replace("#", "");
  if (clean.length !== 6) return "#FFFFFF";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#0F172A" : "#FFFFFF";
}

function softTint(palette: BrandRoomPaletteMeta): string {
  return getInkContrastForHex(palette.background) === "#0F172A" ? "#0F172A" : "#FFFFFF";
}

/**
 * Official KeedoHub Vector Logo Mark coordinates (from src/components/KeedohubLogo.tsx).
 * Rendered cleanly in both React DOM and serialized SVG exports.
 */
const KEEDO_LEFT_CHEVRON = "M 120 126 H 226 L 126 226 L 226 326 H 120 Z";
const KEEDO_MONOGRAM_PATH =
  "M 180 226 L 286 126 V 202 H 346 V 126 H 396 V 326 H 346 V 250 H 286 V 326 Z";

function resolveSecondaryLogoFill(palette: BrandRoomPaletteMeta, brandKit?: BrandRoomBrandKit): string {
  if (brandKit?.logoVariant === "official_kh_light") return "#F8FAFC";
  if (brandKit?.logoVariant === "official_kh_dark") return "#0F172A";
  return getInkContrastForHex(palette.background);
}

export const OfficialKeedoLogoMark: React.FC<{
  x: number;
  y: number;
  height: number;
  palette: BrandRoomPaletteMeta;
  brandKit?: BrandRoomBrandKit;
}> = ({ x, y, height, palette, brandKit }) => {
  const width = height * (295 / 220);
  if (brandKit?.customLogoUrl && brandKit.customLogoUrl.trim()) {
    return (
      <image
        href={brandKit.customLogoUrl.trim()}
        x={x}
        y={y}
        width={width}
        height={height}
        preserveAspectRatio="xMinYMid meet"
      />
    );
  }

  const secondaryFill = resolveSecondaryLogoFill(palette, brandKit);
  const scaleFactor = height / 220;

  return (
    <g transform={`translate(${x}, ${y}) scale(${scaleFactor}) translate(-110, -115)`}>
      <path d={KEEDO_LEFT_CHEVRON} fill="#DC2626" />
      <path d={KEEDO_MONOGRAM_PATH} fill={secondaryFill} />
    </g>
  );
};

export function buildOfficialKeedoLogoSvgMarkup(
  x: number,
  y: number,
  height: number,
  palette: BrandRoomPaletteMeta,
  brandKit?: BrandRoomBrandKit
): string {
  const width = height * (295 / 220);
  if (brandKit?.customLogoUrl && brandKit.customLogoUrl.trim()) {
    return `<image href="${escapeXml(brandKit.customLogoUrl.trim())}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" preserveAspectRatio="xMinYMid meet" />`;
  }

  const secondaryFill = resolveSecondaryLogoFill(palette, brandKit);
  const scaleFactor = height / 220;

  return `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scaleFactor.toFixed(4)}) translate(-110, -115)"><path d="${KEEDO_LEFT_CHEVRON}" fill="#DC2626" /><path d="${KEEDO_MONOGRAM_PATH}" fill="${secondaryFill}" /></g>`;
}

/**
 * Generates normalized 600x460 bespoke editorial vector illustration primitives.
 * Zero stock photography; crisp geometric storytelling adapted dynamically to the palette.
 */
function getIllustrationPrimitives(
  id: BrandRoomIllustrationId,
  palette: BrandRoomPaletteMeta
): Primitive[] {
  const ink = palette.textPrimary;
  const muted = palette.textMuted;
  const accent = palette.accent;
  const bg = palette.background;
  const surface = palette.surface;
  const highInk = softTint(palette);

  switch (id) {
    case "artist_studio_session":
      return [
        // Ambient studio glow
        { kind: "circle", cx: 390, cy: 205, r: 165, fill: accent, fillOpacity: 0.14 },
        { kind: "circle", cx: 390, cy: 205, r: 112, fill: accent, fillOpacity: 0.12 },
        // Acoustic diffuser wall slats
        ...[0, 1, 2, 3, 4, 5].map((i): Primitive => ({
          kind: "rect",
          x: 54 + i * 26,
          y: 52 + (i % 2) * 14,
          w: 16,
          h: 118 - (i % 3) * 16,
          rx: 4,
          fill: surface,
          stroke: muted,
          strokeOpacity: 0.35,
          strokeWidth: 1.5,
        })),
        // Turntable & Vinyl Disc
        { kind: "circle", cx: 390, cy: 205, r: 116, fill: bg, stroke: accent, strokeWidth: 3.5, strokeOpacity: 0.9 },
        { kind: "circle", cx: 390, cy: 205, r: 92, fill: "none", stroke: muted, strokeWidth: 1.5, strokeOpacity: 0.35, strokeDasharray: "10 6" },
        { kind: "circle", cx: 390, cy: 205, r: 66, fill: "none", stroke: muted, strokeWidth: 1.5, strokeOpacity: 0.25 },
        { kind: "circle", cx: 390, cy: 205, r: 40, fill: accent },
        { kind: "circle", cx: 390, cy: 205, r: 10, fill: bg },
        // Tonearm
        { kind: "circle", cx: 518, cy: 108, r: 16, fill: surface, stroke: ink, strokeWidth: 2.5 },
        { kind: "line", x1: 518, y1: 108, x2: 454, y2: 242, stroke: highInk, strokeWidth: 5, strokeLinecap: "round" },
        { kind: "rect", x: 438, y: 234, w: 22, h: 14, rx: 3, fill: accent, transform: "rotate(24 449 241)" },
        // Studio Console Desk & Motorized Faders
        { kind: "rect", x: 44, y: 292, w: 512, h: 122, rx: 16, fill: surface, stroke: ink, strokeOpacity: 0.28, strokeWidth: 2 },
        ...[0, 1, 2, 3, 4, 5, 6].map((i): Primitive => {
          const fx = 86 + i * 44;
          const knobs = [334, 314, 356, 306, 342, 320, 352];
          return {
            kind: "line",
            x1: fx,
            y1: 310,
            x2: fx,
            y2: 394,
            stroke: muted,
            strokeWidth: 3,
            strokeOpacity: 0.45,
            strokeLinecap: "round",
          };
        }),
        ...[0, 1, 2, 3, 4, 5, 6].map((i): Primitive => {
          const fx = 86 + i * 44;
          const knobs = [344, 322, 366, 316, 348, 326, 358];
          return {
            kind: "rect",
            x: fx - 10,
            y: knobs[i],
            w: 20,
            h: 12,
            rx: 3,
            fill: i === 3 || i === 5 ? accent : highInk,
          };
        }),
        // Studio Condenser Microphone Silhouette
        { kind: "rect", x: 164, y: 120, w: 46, h: 86, rx: 23, fill: surface, stroke: accent, strokeWidth: 3 },
        { kind: "line", x1: 168, y1: 148, x2: 206, y2: 148, stroke: muted, strokeWidth: 2, strokeOpacity: 0.55 },
        { kind: "line", x1: 168, y1: 166, x2: 206, y2: 166, stroke: muted, strokeWidth: 2, strokeOpacity: 0.55 },
        { kind: "path", d: "M 148 176 Q 148 228 187 228 Q 226 228 226 176", fill: "none", stroke: highInk, strokeWidth: 3.5, strokeLinecap: "round" },
        { kind: "line", x1: 187, y1: 228, x2: 187, y2: 292, stroke: highInk, strokeWidth: 4 },
        // Waveform monitor strip inside desk
        { kind: "rect", x: 392, y: 318, w: 138, h: 70, rx: 10, fill: bg, stroke: accent, strokeOpacity: 0.55, strokeWidth: 1.5 },
        { kind: "path", d: "M 406 353 L 422 336 L 436 372 L 452 328 L 468 378 L 484 340 L 500 364 L 516 353", fill: "none", stroke: accent, strokeWidth: 3, strokeLinecap: "round" },
      ];

    case "brand_identity_architecture":
      return [
        // Background drafting grid
        { kind: "rect", x: 52, y: 42, w: 496, h: 376, rx: 18, fill: surface, stroke: muted, strokeOpacity: 0.3, strokeWidth: 1.8 },
        { kind: "line", x1: 300, y1: 42, x2: 300, y2: 418, stroke: muted, strokeOpacity: 0.22, strokeWidth: 1.5, strokeDasharray: "6 6" },
        { kind: "line", x1: 52, y1: 230, x2: 548, y2: 230, stroke: muted, strokeOpacity: 0.22, strokeWidth: 1.5, strokeDasharray: "6 6" },
        // Primary Logo Construction Emblem Card
        { kind: "rect", x: 84, y: 74, w: 220, h: 220, rx: 16, fill: bg, stroke: ink, strokeOpacity: 0.35, strokeWidth: 2 },
        { kind: "circle", cx: 194, cy: 184, r: 78, fill: "none", stroke: accent, strokeWidth: 2.5, strokeDasharray: "8 6" },
        { kind: "circle", cx: 194, cy: 184, r: 50, fill: "none", stroke: muted, strokeWidth: 1.5, strokeOpacity: 0.55 },
        // Clean geometric specimen monogram inside guide
        { kind: "path", d: "M 148 134 H 192 L 152 184 L 192 234 H 148 Z", fill: accent },
        { kind: "path", d: "M 176 184 L 218 134 V 168 H 242 V 134 H 264 V 234 H 242 V 194 H 218 V 234 Z", fill: highInk },
        // Stacked Color Swatch Token Cards
        { kind: "rect", x: 334, y: 74, w: 184, h: 58, rx: 10, fill: accent },
        { kind: "text", x: 352, y: 109, text: "PRIMARY TOKEN", fill: "#FFFFFF", fontSize: 14, fontWeight: 700, fontFamily: "mono" },
        { kind: "rect", x: 334, y: 148, w: 184, h: 58, rx: 10, fill: bg, stroke: ink, strokeOpacity: 0.3, strokeWidth: 1.8 },
        { kind: "text", x: 352, y: 183, text: "OBSIDIAN BASE", fill: ink, fontSize: 14, fontWeight: 700, fontFamily: "mono" },
        { kind: "rect", x: 334, y: 222, w: 184, h: 72, rx: 10, fill: bg, stroke: muted, strokeOpacity: 0.4, strokeWidth: 1.5 },
        { kind: "text", x: 352, y: 254, text: "Aa Bb Cc", fill: ink, fontSize: 24, fontWeight: 800, fontFamily: "display" },
        { kind: "text", x: 352, y: 277, text: "SPACE GROTESK · SYSTEM", fill: muted, fontSize: 11, fontWeight: 700, fontFamily: "mono" },
        // Brand Guidelines Bottom Specimen Strip
        { kind: "rect", x: 84, y: 318, w: 434, h: 72, rx: 12, fill: bg, stroke: accent, strokeOpacity: 0.6, strokeWidth: 1.8 },
        { kind: "text", x: 106, y: 348, text: "BRAND DNA SPECIMEN", fill: accent, fontSize: 13, fontWeight: 700, fontFamily: "mono" },
        { kind: "text", x: 106, y: 373, text: "Identity + Typography + Tone + Exports", fill: ink, fontSize: 17, fontWeight: 700, fontFamily: "sans" },
      ];

    case "creative_ops_pipeline":
      return [
        // Flow Rail Connector
        { kind: "path", d: "M 105 140 C 175 140 165 230 235 230 C 305 230 295 140 365 140 C 435 140 425 265 495 265", fill: "none", stroke: accent, strokeWidth: 4, strokeDasharray: "10 6", strokeLinecap: "round" },
        // Node 1: BRIEF
        { kind: "rect", x: 46, y: 74, w: 158, h: 122, rx: 14, fill: surface, stroke: ink, strokeOpacity: 0.3, strokeWidth: 2 },
        { kind: "circle", cx: 74, cy: 104, r: 14, fill: accent },
        { kind: "text", x: 74, y: 109, text: "01", fill: "#FFFFFF", fontSize: 12, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 100, y: 109, text: "BRIEF", fill: ink, fontSize: 15, fontWeight: 800, fontFamily: "display" },
        { kind: "rect", x: 64, y: 132, w: 122, h: 10, rx: 5, fill: muted, fillOpacity: 0.35 },
        { kind: "rect", x: 64, y: 152, w: 92, h: 10, rx: 5, fill: muted, fillOpacity: 0.22 },
        // Node 2: STUDIO
        { kind: "rect", x: 168, y: 214, w: 164, h: 132, rx: 14, fill: bg, stroke: accent, strokeWidth: 2.5 },
        { kind: "circle", cx: 196, cy: 244, r: 14, fill: accent },
        { kind: "text", x: 196, y: 249, text: "02", fill: "#FFFFFF", fontSize: 12, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 222, y: 249, text: "STUDIO CRAFT", fill: ink, fontSize: 14, fontWeight: 800, fontFamily: "display" },
        { kind: "path", d: "M 192 290 L 222 272 L 246 306 L 274 268 L 306 296", fill: "none", stroke: accent, strokeWidth: 3.5, strokeLinecap: "round" },
        { kind: "rect", x: 186, y: 316, w: 126, h: 10, rx: 5, fill: muted, fillOpacity: 0.3 },
        // Node 3: QC GATE
        { kind: "rect", x: 306, y: 66, w: 160, h: 124, rx: 14, fill: surface, stroke: ink, strokeOpacity: 0.3, strokeWidth: 2 },
        { kind: "circle", cx: 334, cy: 96, r: 14, fill: highInk },
        { kind: "text", x: 334, y: 101, text: "03", fill: bg, fontSize: 12, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 360, y: 101, text: "QC GATE", fill: ink, fontSize: 15, fontWeight: 800, fontFamily: "display" },
        { kind: "circle", cx: 386, cy: 145, r: 24, fill: accent, fillOpacity: 0.16, stroke: accent, strokeWidth: 2.5 },
        { kind: "path", d: "M 374 145 L 383 154 L 400 135", fill: "none", stroke: accent, strokeWidth: 3.5, strokeLinecap: "round" },
        // Node 4: VAULT DELIVERY
        { kind: "rect", x: 392, y: 238, w: 164, h: 146, rx: 14, fill: surface, stroke: accent, strokeOpacity: 0.85, strokeWidth: 2.5 },
        { kind: "circle", cx: 420, cy: 268, r: 14, fill: accent },
        { kind: "text", x: 420, y: 273, text: "04", fill: "#FFFFFF", fontSize: 12, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 444, y: 273, text: "VAULT SHIP", fill: ink, fontSize: 14, fontWeight: 800, fontFamily: "display" },
        { kind: "rect", x: 412, y: 298, w: 124, h: 24, rx: 6, fill: accent, fillOpacity: 0.18, stroke: accent, strokeOpacity: 0.5, strokeWidth: 1.5 },
        { kind: "text", x: 474, y: 314, text: "MASTERS · EPK · PDF", fill: ink, fontSize: 10, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
        { kind: "rect", x: 412, y: 334, w: 124, h: 26, rx: 6, fill: accent },
        { kind: "text", x: 474, y: 351, text: "READY TO DEPLOY", fill: "#FFFFFF", fontSize: 10.5, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
      ];

    case "membership_ecosystem":
      return [
        // Orbital rings
        { kind: "circle", cx: 300, cy: 230, r: 170, fill: "none", stroke: muted, strokeOpacity: 0.25, strokeWidth: 2, strokeDasharray: "8 6" },
        { kind: "circle", cx: 300, cy: 230, r: 112, fill: accent, fillOpacity: 0.08, stroke: accent, strokeOpacity: 0.45, strokeWidth: 2 },
        // Connector spokes
        { kind: "line", x1: 300, y1: 230, x2: 126, y2: 106, stroke: accent, strokeOpacity: 0.45, strokeWidth: 2 },
        { kind: "line", x1: 300, y1: 230, x2: 474, y2: 106, stroke: accent, strokeOpacity: 0.45, strokeWidth: 2 },
        { kind: "line", x1: 300, y1: 230, x2: 112, y2: 336, stroke: accent, strokeOpacity: 0.45, strokeWidth: 2 },
        { kind: "line", x1: 300, y1: 230, x2: 486, y2: 336, stroke: accent, strokeOpacity: 0.45, strokeWidth: 2 },
        // Center Core Hub
        { kind: "circle", cx: 300, cy: 230, r: 58, fill: bg, stroke: accent, strokeWidth: 4 },
        { kind: "path", d: "M 272 204 H 298 L 274 230 L 298 256 H 272 Z", fill: "#DC2626" },
        { kind: "path", d: "M 288 230 L 312 204 V 222 H 326 V 204 H 338 V 256 H 326 V 236 H 312 V 256 Z", fill: highInk },
        // 4 Orbiting Resource Kit Nodes
        ...[
          { x: 52, y: 66, tag: "ARTIST KIT", title: "Covers + EPKs" },
          { x: 398, y: 66, tag: "BRAND KIT", title: "DNA + Logos" },
          { x: 44, y: 312, tag: "STUDIO OPS", title: "QA + Stems" },
          { x: 398, y: 312, tag: "DOCS VAULT", title: "Briefs + PDFs" },
        ].flatMap((node): Primitive[] => [
          { kind: "rect", x: node.x, y: node.y, w: 152, h: 74, rx: 14, fill: surface, stroke: ink, strokeOpacity: 0.3, strokeWidth: 2 },
          { kind: "text", x: node.x + 16, y: node.y + 28, text: node.tag, fill: accent, fontSize: 11, fontWeight: 700, fontFamily: "mono" },
          { kind: "text", x: node.x + 16, y: node.y + 53, text: node.title, fill: ink, fontSize: 15, fontWeight: 700, fontFamily: "display" },
        ]),
      ];

    case "creative_brain_network":
      return [
        // Ambient neural aura
        { kind: "circle", cx: 300, cy: 230, r: 175, fill: accent, fillOpacity: 0.1 },
        // Architectural Cortex / Brain Hemisphere Outline
        { kind: "path", d: "M 206 320 C 142 308 118 240 144 176 C 166 122 224 94 294 96 C 368 98 438 134 456 202 C 470 258 434 318 370 326 L 348 378 H 242 Z", fill: surface, stroke: accent, strokeWidth: 3 },
        // Constellation Synaptic Web
        { kind: "line", x1: 215, y1: 185, x2: 295, y2: 148, stroke: highInk, strokeOpacity: 0.5, strokeWidth: 2 },
        { kind: "line", x1: 295, y1: 148, x2: 382, y2: 192, stroke: highInk, strokeOpacity: 0.5, strokeWidth: 2 },
        { kind: "line", x1: 215, y1: 185, x2: 265, y2: 265, stroke: accent, strokeWidth: 2.5 },
        { kind: "line", x1: 265, y1: 265, x2: 382, y2: 192, stroke: accent, strokeWidth: 2.5 },
        { kind: "line", x1: 265, y1: 265, x2: 344, y2: 282, stroke: highInk, strokeOpacity: 0.5, strokeWidth: 2 },
        { kind: "line", x1: 295, y1: 148, x2: 302, y2: 224, stroke: accent, strokeWidth: 2.5 },
        // Memory Nodes
        { kind: "circle", cx: 215, cy: 185, r: 16, fill: bg, stroke: accent, strokeWidth: 3 },
        { kind: "circle", cx: 295, cy: 148, r: 18, fill: accent },
        { kind: "circle", cx: 382, cy: 192, r: 16, fill: bg, stroke: highInk, strokeWidth: 3 },
        { kind: "circle", cx: 265, cy: 265, r: 14, fill: bg, stroke: accent, strokeWidth: 3 },
        { kind: "circle", cx: 302, cy: 224, r: 22, fill: bg, stroke: accent, strokeWidth: 4 },
        { kind: "circle", cx: 302, cy: 224, r: 8, fill: accent },
        { kind: "circle", cx: 344, cy: 282, r: 12, fill: accent, fillOpacity: 0.7 },
        // Callout labels
        { kind: "rect", x: 56, y: 120, w: 122, h: 38, rx: 8, fill: bg, stroke: muted, strokeOpacity: 0.4, strokeWidth: 1.5 },
        { kind: "text", x: 117, y: 144, text: "SOUND DNA", fill: ink, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
        { kind: "rect", x: 422, y: 132, w: 124, h: 38, rx: 8, fill: bg, stroke: accent, strokeOpacity: 0.7, strokeWidth: 1.5 },
        { kind: "text", x: 484, y: 156, text: "BRAND CORE", fill: ink, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
        { kind: "rect", x: 204, y: 392, w: 192, h: 34, rx: 8, fill: accent },
        { kind: "text", x: 300, y: 414, text: "PERSISTENT MEMORY", fill: "#FFFFFF", fontSize: 12, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
      ];

    case "african_creative_futures":
      return [
        // Solar horizon orb
        { kind: "circle", cx: 300, cy: 210, r: 134, fill: accent, fillOpacity: 0.88 },
        { kind: "circle", cx: 300, cy: 210, r: 162, fill: "none", stroke: accent, strokeOpacity: 0.42, strokeWidth: 2.5, strokeDasharray: "12 8" },
        // Stepped Horizon & Monoliths
        { kind: "rect", x: 48, y: 268, w: 504, h: 146, rx: 14, fill: surface, stroke: ink, strokeOpacity: 0.25, strokeWidth: 1.8 },
        // Modernist Towers rising from horizon
        { kind: "rect", x: 108, y: 184, w: 68, h: 176, rx: 6, fill: bg, stroke: highInk, strokeWidth: 2.5 },
        { kind: "rect", x: 194, y: 122, w: 84, h: 238, rx: 6, fill: bg, stroke: accent, strokeWidth: 3 },
        { kind: "rect", x: 298, y: 154, w: 76, h: 206, rx: 6, fill: bg, stroke: highInk, strokeWidth: 2.5 },
        { kind: "rect", x: 394, y: 208, w: 86, h: 152, rx: 6, fill: bg, stroke: accent, strokeWidth: 2.5 },
        // Contemporary African geometric chevron & textile rhythm bands
        { kind: "polygon", points: "122,312 142,292 162,312 142,332", fill: accent },
        { kind: "polygon", points: "216,246 236,226 256,246 236,266", fill: accent },
        { kind: "polygon", points: "216,294 236,274 256,294 236,314", fill: highInk },
        { kind: "line", x1: 314, y1: 204, x2: 358, y2: 204, stroke: accent, strokeWidth: 5 },
        { kind: "line", x1: 314, y1: 224, x2: 358, y2: 224, stroke: highInk, strokeWidth: 5 },
        { kind: "line", x1: 314, y1: 244, x2: 358, y2: 244, stroke: accent, strokeWidth: 5 },
        // Ascending Kinetic Horizon Band
        { kind: "path", d: "M 72 384 L 180 356 L 300 374 L 420 340 L 528 360", fill: "none", stroke: accent, strokeWidth: 3.5, strokeLinecap: "round" },
        { kind: "text", x: 300, y: 404, text: "LAGOS · GLOBAL CREATIVE FUTURES", fill: muted, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
      ];

    case "release_rollout_stages":
      return [
        // Horizon grid
        { kind: "rect", x: 48, y: 58, w: 504, h: 344, rx: 18, fill: surface, stroke: muted, strokeOpacity: 0.28, strokeWidth: 1.8 },
        // Stepped timeline terraces
        { kind: "rect", x: 76, y: 280, w: 102, h: 90, rx: 8, fill: bg, stroke: muted, strokeOpacity: 0.45, strokeWidth: 1.8 },
        { kind: "rect", x: 190, y: 224, w: 102, h: 146, rx: 8, fill: bg, stroke: muted, strokeOpacity: 0.45, strokeWidth: 1.8 },
        { kind: "rect", x: 304, y: 154, w: 108, h: 216, rx: 8, fill: bg, stroke: accent, strokeWidth: 3 },
        { kind: "rect", x: 424, y: 196, w: 102, h: 174, rx: 8, fill: bg, stroke: highInk, strokeOpacity: 0.55, strokeWidth: 2 },
        // Momentum Curve
        { kind: "path", d: "M 92 262 Q 210 218 358 122 Q 430 144 508 172", fill: "none", stroke: accent, strokeWidth: 4.5, strokeLinecap: "round" },
        { kind: "circle", cx: 358, cy: 122, r: 12, fill: accent },
        { kind: "circle", cx: 358, cy: 122, r: 22, fill: "none", stroke: accent, strokeOpacity: 0.45, strokeWidth: 2 },
        // Terrace Labels
        { kind: "text", x: 127, y: 314, text: "T-6 WKS", fill: muted, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 127, y: 338, text: "Pre-Save", fill: ink, fontSize: 14, fontWeight: 700, textAnchor: "middle", fontFamily: "sans" },
        { kind: "text", x: 241, y: 260, text: "T-2 WKS", fill: muted, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 241, y: 284, text: "Teasers", fill: ink, fontSize: 14, fontWeight: 700, textAnchor: "middle", fontFamily: "sans" },
        { kind: "text", x: 358, y: 192, text: "LAUNCH", fill: accent, fontSize: 13, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 358, y: 218, text: "Release Day", fill: ink, fontSize: 15, fontWeight: 800, textAnchor: "middle", fontFamily: "display" },
        { kind: "text", x: 475, y: 232, text: "SUSTAIN", fill: muted, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
        { kind: "text", x: 475, y: 256, text: "DSP Loop", fill: ink, fontSize: 14, fontWeight: 700, textAnchor: "middle", fontFamily: "sans" },
      ];

    case "audio_mastering_waveform":
      return [
        // Frame
        { kind: "rect", x: 46, y: 54, w: 508, h: 352, rx: 18, fill: surface, stroke: muted, strokeOpacity: 0.3, strokeWidth: 1.8 },
        // Precision LUFS calibration arc dial (left)
        { kind: "circle", cx: 170, cy: 196, r: 84, fill: bg, stroke: muted, strokeOpacity: 0.3, strokeWidth: 2 },
        { kind: "path", d: "M 106 236 A 76 76 0 1 1 234 236", fill: "none", stroke: accent, strokeWidth: 8, strokeLinecap: "round" },
        { kind: "line", x1: 170, y1: 196, x2: 212, y2: 144, stroke: highInk, strokeWidth: 4, strokeLinecap: "round" },
        { kind: "circle", cx: 170, cy: 196, r: 10, fill: accent },
        { kind: "text", x: 170, y: 256, text: "-14.0 LUFS", fill: ink, fontSize: 14, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
        // Harmonic Spectrum Peak Bars (right)
        ...[0.35, 0.62, 0.85, 0.54, 0.94, 0.78, 0.48, 0.88, 0.68, 0.42, 0.72, 0.52].map((hRatio, idx): Primitive => {
          const barW = 14;
          const gap = 8;
          const bx = 290 + idx * (barW + gap);
          const bh = 152 * hRatio;
          const by = 236 - bh;
          return {
            kind: "rect",
            x: bx,
            y: by,
            w: barW,
            h: bh,
            rx: 4,
            fill: idx % 3 === 1 ? accent : highInk,
            fillOpacity: idx % 3 === 1 ? 0.95 : 0.35,
          };
        }),
        // Stereo Ribbon Bottom Wave
        { kind: "path", d: "M 76 340 Q 140 302 204 340 T 332 340 T 460 340 T 526 340", fill: "none", stroke: accent, strokeWidth: 3.5 },
        { kind: "path", d: "M 76 348 Q 140 378 204 348 T 332 348 T 460 348 T 526 348", fill: "none", stroke: muted, strokeOpacity: 0.45, strokeWidth: 2 },
      ];

    case "community_creative_circle":
      return [
        // Collaboration Constellation Halo
        { kind: "circle", cx: 300, cy: 222, r: 162, fill: "none", stroke: accent, strokeOpacity: 0.4, strokeWidth: 2.5, strokeDasharray: "10 6" },
        { kind: "circle", cx: 300, cy: 222, r: 102, fill: accent, fillOpacity: 0.1 },
        // Connection Arcs linking 3 Creator Silhouettes
        { kind: "line", x1: 168, y1: 194, x2: 300, y2: 148, stroke: highInk, strokeOpacity: 0.5, strokeWidth: 2.5 },
        { kind: "line", x1: 300, y1: 148, x2: 432, y2: 194, stroke: highInk, strokeOpacity: 0.5, strokeWidth: 2.5 },
        { kind: "line", x1: 168, y1: 194, x2: 432, y2: 194, stroke: accent, strokeOpacity: 0.65, strokeWidth: 2.5 },
        // Silhouette 1: Artist (Left)
        { kind: "circle", cx: 168, cy: 192, r: 32, fill: bg, stroke: accent, strokeWidth: 3.5 },
        { kind: "path", d: "M 110 348 C 110 278 226 278 226 348 Z", fill: surface, stroke: accent, strokeWidth: 3 },
        { kind: "text", x: 168, y: 382, text: "ARTISTS", fill: muted, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
        // Silhouette 2: Creative Lead (Center Hero)
        { kind: "circle", cx: 300, cy: 148, r: 38, fill: accent },
        { kind: "path", d: "M 232 348 C 232 256 368 256 368 348 Z", fill: bg, stroke: highInk, strokeWidth: 3.5 },
        { kind: "text", x: 300, y: 382, text: "STUDIO INFRASTRUCTURE", fill: ink, fontSize: 12, fontWeight: 800, textAnchor: "middle", fontFamily: "mono" },
        // Silhouette 3: Founder / Brand (Right)
        { kind: "circle", cx: 432, cy: 192, r: 32, fill: bg, stroke: highInk, strokeWidth: 3.5 },
        { kind: "path", d: "M 374 348 C 374 278 490 278 490 348 Z", fill: surface, stroke: highInk, strokeWidth: 3 },
        { kind: "text", x: 432, y: 382, text: "BUSINESSES", fill: muted, fontSize: 12, fontWeight: 700, textAnchor: "middle", fontFamily: "mono" },
      ];

    case "abstract_editorial_sculpture":
    default:
      return [
        // Bauhaus / Constructivist Editorial Plane
        { kind: "rect", x: 74, y: 64, w: 224, h: 332, rx: 14, fill: surface, stroke: muted, strokeOpacity: 0.35, strokeWidth: 2 },
        { kind: "circle", cx: 356, cy: 204, r: 124, fill: accent, fillOpacity: 0.9 },
        { kind: "circle", cx: 292, cy: 274, r: 94, fill: bg, stroke: highInk, strokeWidth: 4 },
        { kind: "polygon", points: "132,340 248,118 364,340", fill: "none", stroke: highInk, strokeOpacity: 0.72, strokeWidth: 3 },
        { kind: "rect", x: 352, y: 294, w: 162, h: 52, rx: 8, fill: surface, stroke: accent, strokeWidth: 2.5 },
        { kind: "line", x1: 58, y1: 204, x2: 542, y2: 204, stroke: muted, strokeOpacity: 0.45, strokeWidth: 1.5, strokeDasharray: "6 6" },
        { kind: "circle", cx: 434, cy: 320, r: 10, fill: accent },
      ];
  }
}

function renderPrimitiveReact(p: Primitive, idx: number) {
  switch (p.kind) {
    case "rect":
      return (
        <rect
          key={idx}
          x={p.x}
          y={p.y}
          width={p.w}
          height={p.h}
          rx={p.rx}
          fill={p.fill || "none"}
          fillOpacity={p.fillOpacity}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeOpacity={p.strokeOpacity}
          strokeDasharray={p.strokeDasharray}
          transform={p.transform}
        />
      );
    case "circle":
      return (
        <circle
          key={idx}
          cx={p.cx}
          cy={p.cy}
          r={p.r}
          fill={p.fill || "none"}
          fillOpacity={p.fillOpacity}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeOpacity={p.strokeOpacity}
          strokeDasharray={p.strokeDasharray}
        />
      );
    case "ellipse":
      return (
        <ellipse
          key={idx}
          cx={p.cx}
          cy={p.cy}
          rx={p.rx}
          ry={p.ry}
          fill={p.fill || "none"}
          fillOpacity={p.fillOpacity}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeOpacity={p.strokeOpacity}
          transform={p.transform}
        />
      );
    case "line":
      return (
        <line
          key={idx}
          x1={p.x1}
          y1={p.y1}
          x2={p.x2}
          y2={p.y2}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeOpacity={p.strokeOpacity}
          strokeDasharray={p.strokeDasharray}
          strokeLinecap={p.strokeLinecap}
        />
      );
    case "path":
      return (
        <path
          key={idx}
          d={p.d}
          fill={p.fill || "none"}
          fillOpacity={p.fillOpacity}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeOpacity={p.strokeOpacity}
          strokeDasharray={p.strokeDasharray}
          strokeLinecap={p.strokeLinecap}
        />
      );
    case "polygon":
      return (
        <polygon
          key={idx}
          points={p.points}
          fill={p.fill || "none"}
          fillOpacity={p.fillOpacity}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeOpacity={p.strokeOpacity}
        />
      );
    case "text": {
      const fam =
        p.fontFamily === "mono"
          ? "ui-monospace, SFMono-Regular, Menlo, monospace"
          : p.fontFamily === "display"
          ? "Space Grotesk, Plus Jakarta Sans, sans-serif"
          : "Plus Jakarta Sans, system-ui, sans-serif";
      return (
        <text
          key={idx}
          x={p.x}
          y={p.y}
          fill={p.fill}
          fillOpacity={p.fillOpacity}
          fontSize={p.fontSize}
          fontWeight={p.fontWeight || 600}
          letterSpacing={p.letterSpacing}
          textAnchor={p.textAnchor}
          fontFamily={fam}
        >
          {p.text}
        </text>
      );
    }
  }
}

function renderPrimitiveSvgMarkup(p: Primitive): string {
  switch (p.kind) {
    case "rect":
      return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" ${p.rx ? `rx="${p.rx}"` : ""} fill="${p.fill || "none"}" ${p.fillOpacity !== undefined ? `fill-opacity="${p.fillOpacity}"` : ""} ${p.stroke ? `stroke="${p.stroke}"` : ""} ${p.strokeWidth ? `stroke-width="${p.strokeWidth}"` : ""} ${p.strokeOpacity !== undefined ? `stroke-opacity="${p.strokeOpacity}"` : ""} ${p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : ""} ${p.transform ? `transform="${p.transform}"` : ""} />`;
    case "circle":
      return `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" fill="${p.fill || "none"}" ${p.fillOpacity !== undefined ? `fill-opacity="${p.fillOpacity}"` : ""} ${p.stroke ? `stroke="${p.stroke}"` : ""} ${p.strokeWidth ? `stroke-width="${p.strokeWidth}"` : ""} ${p.strokeOpacity !== undefined ? `stroke-opacity="${p.strokeOpacity}"` : ""} ${p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : ""} />`;
    case "ellipse":
      return `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" fill="${p.fill || "none"}" ${p.fillOpacity !== undefined ? `fill-opacity="${p.fillOpacity}"` : ""} ${p.stroke ? `stroke="${p.stroke}"` : ""} ${p.strokeWidth ? `stroke-width="${p.strokeWidth}"` : ""} ${p.strokeOpacity !== undefined ? `stroke-opacity="${p.strokeOpacity}"` : ""} ${p.transform ? `transform="${p.transform}"` : ""} />`;
    case "line":
      return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${p.stroke}" ${p.strokeWidth ? `stroke-width="${p.strokeWidth}"` : ""} ${p.strokeOpacity !== undefined ? `stroke-opacity="${p.strokeOpacity}"` : ""} ${p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : ""} ${p.strokeLinecap ? `stroke-linecap="${p.strokeLinecap}"` : ""} />`;
    case "path":
      return `<path d="${p.d}" fill="${p.fill || "none"}" ${p.fillOpacity !== undefined ? `fill-opacity="${p.fillOpacity}"` : ""} ${p.stroke ? `stroke="${p.stroke}"` : ""} ${p.strokeWidth ? `stroke-width="${p.strokeWidth}"` : ""} ${p.strokeOpacity !== undefined ? `stroke-opacity="${p.strokeOpacity}"` : ""} ${p.strokeDasharray ? `stroke-dasharray="${p.strokeDasharray}"` : ""} ${p.strokeLinecap ? `stroke-linecap="${p.strokeLinecap}"` : ""} />`;
    case "polygon":
      return `<polygon points="${p.points}" fill="${p.fill || "none"}" ${p.fillOpacity !== undefined ? `fill-opacity="${p.fillOpacity}"` : ""} ${p.stroke ? `stroke="${p.stroke}"` : ""} ${p.strokeWidth ? `stroke-width="${p.strokeWidth}"` : ""} ${p.strokeOpacity !== undefined ? `stroke-opacity="${p.strokeOpacity}"` : ""} />`;
    case "text": {
      const fam =
        p.fontFamily === "mono"
          ? "monospace"
          : p.fontFamily === "display"
          ? "Space Grotesk, Plus Jakarta Sans, sans-serif"
          : "Plus Jakarta Sans, system-ui, sans-serif";
      return `<text x="${p.x}" y="${p.y}" fill="${p.fill}" ${p.fillOpacity !== undefined ? `fill-opacity="${p.fillOpacity}"` : ""} font-size="${p.fontSize}" font-weight="${p.fontWeight || 600}" ${p.letterSpacing ? `letter-spacing="${p.letterSpacing}"` : ""} ${p.textAnchor ? `text-anchor="${p.textAnchor}"` : ""} font-family="${fam}">${escapeXml(p.text)}</text>`;
    }
  }
}

export const EditorialIllustrationStage: React.FC<{
  illustrationId: BrandRoomIllustrationId;
  box: IllustrationBox;
  palette: BrandRoomPaletteMeta;
  opacity?: number;
}> = ({ illustrationId, box, palette, opacity = 1 }) => {
  const primitives = getIllustrationPrimitives(illustrationId, palette);
  const sx = box.w / 600;
  const sy = box.h / 460;
  const fitScale = Math.min(sx, sy);
  const drawW = 600 * fitScale;
  const drawH = 460 * fitScale;
  const ox = box.x + (box.w - drawW) / 2;
  const oy = box.y + (box.h - drawH) / 2;

  return (
    <g opacity={opacity} transform={`translate(${ox}, ${oy}) scale(${fitScale})`}>
      {primitives.map((p, idx) => renderPrimitiveReact(p, idx))}
    </g>
  );
};

export function renderVectorIllustrationJsx(
  illustrationId: BrandRoomIllustrationId,
  colors: {
    accent: string;
    ink: string;
    muted: string;
    surface: string;
    background: string;
  }
): React.ReactNode {
  const syntheticPalette: BrandRoomPaletteMeta = {
    id: "obsidian_signal",
    name: "Dynamic",
    background: colors.background,
    surface: colors.surface,
    accent: colors.accent,
    textPrimary: colors.ink,
    textMuted: colors.muted,
  };
  const primitives = getIllustrationPrimitives(illustrationId, syntheticPalette);
  return <>{primitives.map((p, idx) => renderPrimitiveReact(p, idx))}</>;
}

export function buildIllustrationSvgMarkup(
  illustrationId: BrandRoomIllustrationId,
  box: IllustrationBox,
  palette: BrandRoomPaletteMeta,
  opacity = 1
): string {
  const primitives = getIllustrationPrimitives(illustrationId, palette);
  const sx = box.w / 600;
  const sy = box.h / 460;
  const fitScale = Math.min(sx, sy);
  const drawW = 600 * fitScale;
  const drawH = 460 * fitScale;
  const ox = box.x + (box.w - drawW) / 2;
  const oy = box.y + (box.h - drawH) / 2;
  const body = primitives.map((p) => renderPrimitiveSvgMarkup(p)).join("");

  return `<g opacity="${opacity}" transform="translate(${ox.toFixed(2)}, ${oy.toFixed(2)}) scale(${fitScale.toFixed(4)})">${body}</g>`;
}
