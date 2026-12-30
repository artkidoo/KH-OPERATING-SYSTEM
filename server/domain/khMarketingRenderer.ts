import fs from "node:fs";
import path from "node:path";
import type {
  MarketingContentItemRecord,
  MarketingPlatformFormat,
} from "../../src/types";
import {
  MARKETING_FRANCHISES,
  PLATFORM_FORMAT_SPECS,
} from "./khMarketingEngine";
import {
  ensureFilmGrainTilePath,
  mvgText,
  normalizeHex,
} from "./artworkPrimitives";
import { renderMagickArgsWithSharp } from "../audio/serverlessImageRenderer";

const ARCHIVO_BLACK_TTF = path.resolve(
  process.cwd(),
  "server/assets/fonts/ArchivoBlack-Regular.ttf"
);
const FONT_DISPLAY = fs.existsSync(ARCHIVO_BLACK_TTF)
  ? ARCHIVO_BLACK_TTF
  : "DejaVu-Sans-Bold";
const FONT_SANS = "DejaVu-Sans-Bold";
const FONT_BODY = "DejaVu-Sans";
const FONT_MONO = "JetBrains-Mono-Bold";

const ALLOWED_LOCAL_MEDIA_ROOT = path.resolve(process.cwd(), "uploads");

function resolveSafeLocalAttachedImage(item: MarketingContentItemRecord): string | null {
  const firstImg = (item.attachedAssets || []).find(
    (a) =>
      a &&
      typeof a.url === "string" &&
      ((a.url.startsWith("/uploads/") && /\.(png|jpe?g|webp)$/i.test(a.url)) ||
        /^\/api\/admin\/marketing\/media\/[a-zA-Z0-9_-]+\/file$/.test(a.url))
  );
  if (!firstImg) return null;
  if (firstImg.url.startsWith("/api/admin/marketing/media/")) {
    const m = firstImg.url.match(/^\/api\/admin\/marketing\/media\/([a-zA-Z0-9_-]+)\/file$/);
    if (!m) return null;
    try {
      // Dynamic require-free lookup via global cached path pattern is avoided;
      // route handlers attach local storageKey via mimeType or url `/uploads/kh-marketing/...`.
      // Fall through cleanly if only API url was stored.
      return null;
    } catch {
      return null;
    }
  }
  const rel = firstImg.url.replace(/^\/uploads\/+/, "");
  const resolved = path.resolve(ALLOWED_LOCAL_MEDIA_ROOT, rel);
  if (!resolved.startsWith(ALLOWED_LOCAL_MEDIA_ROOT + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile() || stat.size < 256 || stat.size > 20 * 1024 * 1024) return null;
    return resolved;
  } catch {
    return null;
  }
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = String(text || "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) {
        cur = "";
        break;
      }
      cur = w.length > maxChars ? `${w.slice(0, maxChars - 1)}…` : w;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

type HeroVectorScene =
  | "career_momentum_stairs"
  | "artist_blueprint_desk"
  | "release_rollout_orbit"
  | "campaign_ecosystem"
  | "amplified_release_bars"
  | "post_release_wave"
  | "song_story_waveform"
  | "multi_format_grid"
  | "broken_repeat_vs_system"
  | "vault_protection_shield"
  | "clarity_signal_filter"
  | "bottleneck_compass"
  | "five_workspace_hub"
  | "visual_world_palette"
  | "infrastructure_pillars"
  | "catalog_archive_shelf"
  | "readiness_checklist"
  | "exporter_pipeline"
  | "human_pulse_system"
  | "career_system_full";

/**
 * Matches each post's topic, starterKey, and copy directly to a dedicated
 * architectural vector illustration inspired by KeedoHub's HeroCareerSystemVector.
 */
function resolveHeroVectorScene(item: MarketingContentItemRecord): HeroVectorScene {
  const key = String(item.starterKey || "").toLowerCase();
  const keyMap: Record<string, HeroVectorScene> = {
    launch_d1: "career_system_full",
    launch_d2: "five_workspace_hub",
    launch_d3: "visual_world_palette",
    launch_d4: "readiness_checklist",
    launch_d5: "vault_protection_shield",
    launch_d6: "release_rollout_orbit",
    launch_d7: "infrastructure_pillars",
    w1_mon_wisdom: "career_momentum_stairs",
    w1_tue_calling: "artist_blueprint_desk",
    w1_wed_inside: "release_rollout_orbit",
    w1_thu_creative: "campaign_ecosystem",
    w1_fri_spotlight: "amplified_release_bars",
    w2_mon_wisdom: "post_release_wave",
    w2_tue_calling: "song_story_waveform",
    w2_wed_inside: "multi_format_grid",
    w2_thu_creative: "broken_repeat_vs_system",
    w2_fri_spotlight: "vault_protection_shield",
    w3_mon_wisdom: "clarity_signal_filter",
    w3_tue_calling: "bottleneck_compass",
    w3_wed_inside: "five_workspace_hub",
    w3_thu_creative: "visual_world_palette",
    w3_fri_spotlight: "infrastructure_pillars",
    w4_mon_wisdom: "catalog_archive_shelf",
    w4_tue_calling: "readiness_checklist",
    w4_wed_inside: "exporter_pipeline",
    w4_thu_creative: "human_pulse_system",
    w4_fri_spotlight: "career_system_full",
  };
  if (keyMap[key]) return keyMap[key];

  const hay = `${item.title || ""} ${item.headline || ""} ${item.mainMessage || ""} ${item.hook || ""}`.toLowerCase();
  if (/consist|disciplin|habit|step|attention/.test(hay)) return "career_momentum_stairs";
  if (/building this year|what are you building|goal/.test(hay)) return "artist_blueprint_desk";
  if (/next move|release is out|rollout|post-release/.test(hay)) return "release_rollout_orbit";
  if (/not the whole campaign|beginning|artwork/.test(hay)) return "campaign_ecosystem";
  if (/work harder|amplif|momentum|leverage/.test(hay)) return "amplified_release_bars";
  if (/friday|finish line|day one/.test(hay)) return "post_release_wave";
  if (/story behind|why does your|song exist|lyrics/.test(hay)) return "song_story_waveform";
  if (/every format|across format|ratio|crop/.test(hay)) return "multi_format_grid";
  if (/recycl|same square|repeat|template/.test(hay)) return "broken_repeat_vs_system";
  if (/document|protect|contract|split|rights|bio|epk/.test(hay)) return "vault_protection_shield";
  if (/clarity|noise|signal|focus/.test(hay)) return "clarity_signal_filter";
  if (/slow.*down|bottleneck|struggl|hardest part/.test(hay)) return "bottleneck_compass";
  if (/five workspace|zero clutter|5 destination|calm desk/.test(hay)) return "five_workspace_hub";
  if (/visual world|palette|color|aesthetic|brand world/.test(hay)) return "visual_world_palette";
  if (/infrastructure|craft|foundation|not just another app/.test(hay)) return "infrastructure_pillars";
  if (/catalog|cloud folder|archive|library/.test(hay)) return "catalog_archive_shelf";
  if (/readiness|checklist|4 essentials|preparing a drop/.test(hay)) return "readiness_checklist";
  if (/exporter|campaign kit|preview.*export/.test(hay)) return "exporter_pipeline";
  if (/human|automated|soul|authent/.test(hay)) return "human_pulse_system";
  return "career_system_full";
}

interface HeroPalette {
  outerBg: string;
  frameBg: string;
  panelBg: string;
  panelAlt: string;
  grid: string;
  stroke: string;
  strokeDim: string;
  ink: string;
  muted: string;
  dim: string;
  accent: string;
  accentInk: string;
  logoPrimary: string;
  logoSecondary: string;
  isLight: boolean;
}

/**
 * Cohesive KeedoHub Hero Vector palettes — rooted in HeroCareerSystemVector
 * (Obsidian #080808, Charcoal #171717, Warm Ivory #F1EEE7, Signal Red #FF1E1E),
 * with tasteful Ivory Paper and Signal Red brand editions so the grid breathes.
 */
function resolveHeroPalette(item: MarketingContentItemRecord): HeroPalette {
  const family = item.compositionSignature?.designFamily || "future_technology";
  const theme = item.themeOverride || "default";
  const accentOverride = item.accentOverride ? normalizeHex(item.accentOverride, "#FF1E1E") : "";

  const obsidianBase: HeroPalette = {
    outerBg: "#080808",
    frameBg: "#0B0B0B",
    panelBg: "#121215",
    panelAlt: "#17171B",
    grid: "#1A1A1F",
    stroke: "#2C2C32",
    strokeDim: "#1F1F24",
    ink: "#F1EEE7",
    muted: "#B4B1A8",
    dim: "#7D7A72",
    accent: accentOverride || "#FF1E1E",
    accentInk: "#FFFFFF",
    logoPrimary: accentOverride || "#FF1E1E",
    logoSecondary: "#F1EEE7",
    isLight: false,
  };

  const paperEdition: HeroPalette = {
    outerBg: "#F1EEE7",
    frameBg: "#F8F5EE",
    panelBg: "#0B0B0D",
    panelAlt: "#17171A",
    grid: "#E2DCD0",
    stroke: "#CBC3B4",
    strokeDim: "#DED7C9",
    ink: "#0A0A0C",
    muted: "#4A463E",
    dim: "#7A7368",
    accent: accentOverride || "#FF1E1E",
    accentInk: "#FFFFFF",
    logoPrimary: accentOverride || "#FF1E1E",
    logoSecondary: "#0A0A0C",
    isLight: true,
  };

  const crimsonEdition: HeroPalette = {
    outerBg: "#FF1E1E",
    frameBg: "#E61818",
    panelBg: "#0B0B0D",
    panelAlt: "#141418",
    grid: "#C91414",
    stroke: "#0B0B0D",
    strokeDim: "#BA1313",
    ink: "#FFFFFF",
    muted: "#FFE3E1",
    dim: "#FFBDB8",
    accent: "#FFFFFF",
    accentInk: "#0B0B0D",
    logoPrimary: "#FFFFFF",
    logoSecondary: "#0B0B0D",
    isLight: false,
  };

  if (theme === "paper") return paperEdition;
  if (theme === "red") return crimsonEdition;
  if (theme === "obsidian") return obsidianBase;

  // Give the 20-post slate rhythmic brand variety while staying unmistakably KeedoHub Hero Vector
  if (family === "culture_editorial") {
    return paperEdition;
  }
  if (family === "experimental_play" && item.starterKey === "w4_fri_spotlight") {
    return crimsonEdition;
  }
  return obsidianBase;
}

/**
 * Draws the official KeedoHub KH geometric monogram mark at (x, y) with height h.
 * Exact vertex geometry from src/components/KeedohubLogo.tsx:
 *   viewBox="110 115 295 220"
 *   Left chevron: (120,126) (226,126) (126,226) (226,326) (120,326)
 *   KH monogram:  (180,226) (286,126) (286,202) (346,202) (346,126) (396,126)
 *                 (396,326) (346,326) (346,250) (286,250) (286,326)
 */
function buildKhLogoPolyArgs(
  x: number,
  y: number,
  targetH: number,
  primaryFill: string,
  secondaryFill: string
): { args: string[]; markW: number } {
  const minX = 120;
  const minY = 126;
  const scale = targetH / 200; // height is 326 - 126 = 200
  const markW = Math.round((396 - 120) * scale);

  const pt = (px: number, py: number) =>
    `${Math.round(x + (px - minX) * scale)},${Math.round(y + (py - minY) * scale)}`;

  const chevronPts = [
    pt(120, 126),
    pt(226, 126),
    pt(126, 226),
    pt(226, 326),
    pt(120, 326),
  ].join(" ");

  const monogramPts = [
    pt(180, 226),
    pt(286, 126),
    pt(286, 202),
    pt(346, 202),
    pt(346, 126),
    pt(396, 126),
    pt(396, 326),
    pt(346, 326),
    pt(346, 250),
    pt(286, 250),
    pt(286, 326),
  ].join(" ");

  return {
    args: [
      "-gravity", "NorthWest",
      "-stroke", "none", "-strokewidth", "0",
      "-fill", primaryFill, "-draw", `polygon ${chevronPts}`,
      "-fill", secondaryFill, "-draw", `polygon ${monogramPts}`,
    ],
    markW,
  };
}

interface DrawCtx {
  args: string[];
  rect: (x0: number, y0: number, x1: number, y1: number, fill: string, stroke?: string, sw?: number, r?: number) => void;
  line: (x0: number, y0: number, x1: number, y1: number, stroke: string, sw?: number, dash?: string) => void;
  circle: (cx: number, cy: number, r: number, fill: string, stroke?: string, sw?: number, dash?: string) => void;
  poly: (pts: Array<[number, number]>, fill: string, stroke?: string, sw?: number) => void;
  polyline: (pts: Array<[number, number]>, stroke: string, sw?: number, dash?: string) => void;
  path: (d: string, fill: string, stroke?: string, sw?: number, dash?: string) => void;
  text: (x: number, y: number, txt: string, font: string, size: number, fill: string) => void;
  centerText: (cx: number, y: number, txt: string, font: string, size: number, fill: string) => void;
  rightText: (rightPad: number, y: number, txt: string, font: string, size: number, fill: string) => void;
}

function makeDrawCtx(args: string[], w: number): DrawCtx {
  const rect = (x0: number, y0: number, x1: number, y1: number, fill: string, stroke = "none", sw = 0, r = 0) => {
    args.push("-gravity", "NorthWest", "-fill", fill, "-stroke", stroke, "-strokewidth", String(sw));
    if (r > 0) {
      args.push("-draw", `roundrectangle ${Math.round(x0)},${Math.round(y0)} ${Math.round(x1)},${Math.round(y1)} ${r},${r}`);
    } else {
      args.push("-draw", `rectangle ${Math.round(x0)},${Math.round(y0)} ${Math.round(x1)},${Math.round(y1)}`);
    }
    args.push("-stroke", "none", "-strokewidth", "0");
  };

  const line = (x0: number, y0: number, x1: number, y1: number, stroke: string, sw = 1.5, dash?: string) => {
    args.push("-gravity", "NorthWest", "-fill", "none", "-stroke", stroke, "-strokewidth", String(sw));
    if (dash) args.push("-draw", `stroke-dasharray ${dash} line ${Math.round(x0)},${Math.round(y0)} ${Math.round(x1)},${Math.round(y1)}`);
    else args.push("-draw", `line ${Math.round(x0)},${Math.round(y0)} ${Math.round(x1)},${Math.round(y1)}`);
    args.push("-stroke", "none", "-strokewidth", "0");
  };

  const circle = (cx: number, cy: number, r: number, fill: string, stroke = "none", sw = 0, dash?: string) => {
    args.push("-gravity", "NorthWest", "-fill", fill, "-stroke", stroke, "-strokewidth", String(sw));
    if (dash) args.push("-draw", `stroke-dasharray ${dash} circle ${Math.round(cx)},${Math.round(cy)} ${Math.round(cx + r)},${Math.round(cy)}`);
    else args.push("-draw", `circle ${Math.round(cx)},${Math.round(cy)} ${Math.round(cx + r)},${Math.round(cy)}`);
    args.push("-stroke", "none", "-strokewidth", "0");
  };

  const poly = (pts: Array<[number, number]>, fill: string, stroke = "none", sw = 0) => {
    const p = pts.map(([px, py]) => `${Math.round(px)},${Math.round(py)}`).join(" ");
    args.push("-gravity", "NorthWest", "-fill", fill, "-stroke", stroke, "-strokewidth", String(sw));
    args.push("-draw", `polygon ${p}`);
    args.push("-stroke", "none", "-strokewidth", "0");
  };

  const polyline = (pts: Array<[number, number]>, stroke: string, sw = 2, dash?: string) => {
    const p = pts.map(([px, py]) => `${Math.round(px)},${Math.round(py)}`).join(" ");
    args.push("-gravity", "NorthWest", "-fill", "none", "-stroke", stroke, "-strokewidth", String(sw));
    if (dash) args.push("-draw", `stroke-dasharray ${dash} polyline ${p}`);
    else args.push("-draw", `polyline ${p}`);
    args.push("-stroke", "none", "-strokewidth", "0");
  };

  const drawPath = (d: string, fill: string, stroke = "none", sw = 0, dash?: string) => {
    args.push("-gravity", "NorthWest", "-fill", fill, "-stroke", stroke, "-strokewidth", String(sw));
    if (dash) args.push("-draw", `stroke-dasharray ${dash} path '${d}'`);
    else args.push("-draw", `path '${d}'`);
    args.push("-stroke", "none", "-strokewidth", "0");
  };

  const text = (x: number, y: number, txt: string, font: string, size: number, fill: string) => {
    const clean = mvgText(txt);
    if (!clean) return;
    args.push(
      "-gravity", "NorthWest",
      "-stroke", "none", "-strokewidth", "0",
      "-font", font, "-pointsize", String(Math.max(10, Math.round(size))),
      "-fill", fill,
      "-annotate", `+${Math.round(x)}+${Math.round(y)}`, clean
    );
  };

  const centerText = (cx: number, y: number, txt: string, font: string, size: number, fill: string) => {
    const clean = mvgText(txt);
    if (!clean) return;
    const offset = Math.round(cx - w / 2);
    args.push(
      "-gravity", "North",
      "-stroke", "none", "-strokewidth", "0",
      "-font", font, "-pointsize", String(Math.max(10, Math.round(size))),
      "-fill", fill,
      "-annotate", `${offset >= 0 ? "+" : ""}${offset}+${Math.round(y)}`, clean,
      "-gravity", "NorthWest"
    );
  };

  const rightText = (rightPad: number, y: number, txt: string, font: string, size: number, fill: string) => {
    const clean = mvgText(txt);
    if (!clean) return;
    args.push(
      "-gravity", "NorthEast",
      "-stroke", "none", "-strokewidth", "0",
      "-font", font, "-pointsize", String(Math.max(10, Math.round(size))),
      "-fill", fill,
      "-annotate", `+${Math.round(rightPad)}+${Math.round(y)}`, clean,
      "-gravity", "NorthWest"
    );
  };

  return { args, rect, line, circle, poly, polyline, path: drawPath, text, centerText, rightText };
}

/**
 * Renders one of 20 bespoke KeedoHub Hero Vector illustrations inside box (vx, vy, vw, vh).
 * Every visual lives in an obsidian architectural stage panel (#080808 / #0B0B0B) with
 * crisp registration ticks, hairline gridlines, warm ivory (#F1EEE7), and signal red (#FF1E1E),
 * directly matching HeroCareerSystemVector.tsx!
 */
function drawHeroVectorStage(
  ctx: DrawCtx,
  scene: HeroVectorScene,
  vx: number,
  vy: number,
  vw: number,
  vh: number,
  accentHex: string
) {
  const red = accentHex === "#FFFFFF" ? "#FF1E1E" : accentHex;
  const ivory = "#F1EEE7";
  const silver = "#A1A1AA";
  const muted = "#52525A";
  const grid = "#18181D";
  const panel = "#141418";
  const border = "#2A2A32";

  // Dark Hero Vector Stage Container (always crisp, high-contrast museum frame)
  ctx.rect(vx, vy, vx + vw, vy + vh, "#080808", border, 2, 10);

  // Subtle architectural grid inside the stage
  const vStep = Math.round(vw / 4);
  const hStep = Math.round(vh / 3);
  for (let i = 1; i < 4; i++) ctx.line(vx + i * vStep, vy + 10, vx + i * vStep, vy + vh - 10, grid, 1);
  for (let j = 1; j < 3; j++) ctx.line(vx + 10, vy + j * hStep, vx + vw - 10, vy + j * hStep, grid, 1);

  // Corner registration L-ticks
  const arm = 18;
  ctx.line(vx + 14, vy + 14, vx + 14 + arm, vy + 14, muted, 1.5);
  ctx.line(vx + 14, vy + 14, vx + 14, vy + 14 + arm, muted, 1.5);
  ctx.line(vx + vw - 14, vy + 14, vx + vw - 14 - arm, vy + 14, muted, 1.5);
  ctx.line(vx + vw - 14, vy + 14, vx + vw - 14, vy + 14 + arm, muted, 1.5);
  ctx.line(vx + 14, vy + vh - 14, vx + 14 + arm, vy + vh - 14, muted, 1.5);
  ctx.line(vx + 14, vy + vh - 14, vx + 14, vy + vh - 14 - arm, muted, 1.5);
  ctx.line(vx + vw - 14, vy + vh - 14, vx + vw - 14 - arm, vy + vh - 14, muted, 1.5);
  ctx.line(vx + vw - 14, vy + vh - 14, vx + vw - 14, vy + vh - 14 - arm, muted, 1.5);

  // Helper coordinate converters inside stage box (normalized 0..1000 x 0..420 space)
  const sx = (nx: number) => vx + (nx / 1000) * vw;
  const sy = (ny: number) => vy + (ny / 420) * vh;
  const sr = (nr: number) => Math.max(2, (nr / 1000) * Math.min(vw, vh * 2.2));

  // Helper: draw signature KeedoHub vinyl disc + sleeve
  const drawVinylDisc = (cxN: number, cyN: number, rN: number, redLabel = true) => {
    const cx = sx(cxN);
    const cy = sy(cyN);
    const r = sr(rN);
    ctx.circle(cx, cy, r, panel, "#383842", 2);
    ctx.circle(cx, cy, r * 0.78, "none", "#25252C", 1.2);
    ctx.circle(cx, cy, r * 0.58, "none", "#25252C", 1.2);
    ctx.circle(cx, cy, r * 0.30, redLabel ? red : ivory);
    ctx.circle(cx, cy, Math.max(3, r * 0.08), "#080808");
  };

  // Helper: draw waveform bar array
  const drawWaveform = (xStartN: number, yCenterN: number, heights: number[], barW = 7, gap = 6, hotIdx = -1) => {
    const startX = sx(xStartN);
    const cy = sy(yCenterN);
    heights.forEach((hVal, idx) => {
      const half = (hVal / 420) * vh * 0.5;
      const bx = startX + idx * (barW + gap);
      const col = idx === hotIdx ? red : idx % 3 === 0 ? ivory : "#6E6E78";
      ctx.rect(bx, cy - half, bx + barW, cy + half, col, "none", 0, 2);
    });
  };

  // Helper: subtle micro label inside stage
  const stageTag = (label: string, rightLabel: string) => {
    ctx.rect(vx + 24, vy + 22, vx + 33, vy + 31, red);
    ctx.text(vx + 42, vy + 20, label, FONT_MONO, Math.max(10, Math.round(vh * 0.036)), ivory);
    const rx = vx + vw - 24 - rightLabel.length * Math.round(vh * 0.023);
    ctx.text(rx, vy + 20, rightLabel, FONT_MONO, Math.max(10, Math.round(vh * 0.033)), silver);
  };

  // Subtle bottom stage baseline axis
  const drawAxisNodes = (labels: string[], activeIdx: number[]) => {
    const axisY = sy(362);
    ctx.line(sx(80), axisY, sx(920), axisY, "#2B2B33", 2);
    if (labels.length > 1) {
      labels.forEach((lbl, idx) => {
        const nx = 110 + (idx / (labels.length - 1)) * 780;
        const active = activeIdx.includes(idx);
        if (idx > 0 && active) {
          const prevNx = 110 + ((idx - 1) / (labels.length - 1)) * 780;
          ctx.line(sx(prevNx), axisY, sx(nx), axisY, ivory, 1.5);
        }
        ctx.circle(sx(nx), axisY, active ? 7 : 5, active ? red : "#121216", active ? red : ivory, 2);
        ctx.centerText(sx(nx), axisY + 13, lbl, FONT_MONO, Math.max(9, Math.round(vh * 0.030)), active ? ivory : silver);
      });
    }
  };

  if (scene === "career_momentum_stairs") {
    stageTag("CONSISTENCY INDEX", "DAY 01 -> WK 04");
    const steps = [
      { x: 100, h: 68, lbl: "WK 1", col: "#25252D" },
      { x: 260, h: 104, lbl: "WK 2", col: "#34343F" },
      { x: 420, h: 140, lbl: "WK 3", col: "#4F4F5C" },
      { x: 580, h: 178, lbl: "WK 4", col: ivory },
      { x: 740, h: 218, lbl: "CAREER", col: red },
    ];
    steps.forEach((st) => {
      ctx.rect(sx(st.x), sy(318 - st.h), sx(st.x + 126), sy(318), st.col, border, 1.2, 4);
      ctx.centerText(sx(st.x + 63), sy(328), st.lbl, FONT_MONO, 11, st.col === red ? ivory : silver);
    });
    // Rising dashed momentum curve
    ctx.polyline(
      [[sx(163), sy(236)], [sx(323), sy(196)], [sx(483), sy(160)], [sx(643), sy(122)], [sx(803), sy(82)]],
      ivory, 2, "6 6"
    );
    ctx.circle(sx(163), sy(236), 6, ivory);
    ctx.circle(sx(483), sy(160), 6, ivory);
    ctx.circle(sx(803), sy(82), 9, red, ivory, 2);
    // Metronome cadence ticks top left
    for (let i = 0; i < 8; i++) {
      const tx = sx(100 + i * 28);
      ctx.rect(tx, sy(88), tx + 6, sy(i % 2 === 0 ? 116 : 104), i === 7 ? red : muted);
    }
    ctx.text(sx(100), sy(126), "STEADY OUTPUT", FONT_MONO, 10, silver);
    drawAxisNodes(["START", "RELEASE", "RHYTHM", "TRUST", "CAREER"], [0, 4]);
  } else if (scene === "artist_blueprint_desk") {
    stageTag("OPEN CALL BLUEPRINT", "ARTIST DESK");
    // Concentric drafting target
    ctx.circle(sx(500), sy(204), sr(150), "none", "#25252E", 1.5);
    ctx.circle(sx(500), sy(204), sr(104), "none", "#32323D", 1.5, "5 6");
    ctx.circle(sx(500), sy(204), sr(54), panel, red, 2.2);
    ctx.line(sx(270), sy(204), sx(730), sy(204), "#2B2B34", 1.2);
    ctx.line(sx(500), sy(78), sx(500), sy(330), "#2B2B34", 1.2);
    // 4 quadrant blueprint modules
    const quads = [
      { x: 110, y: 112, tag: "01", lbl: "SOUND", nx: 292, ny: 146 },
      { x: 698, y: 112, tag: "02", lbl: "VISUALS", nx: 698, ny: 146 },
      { x: 110, y: 244, tag: "03", lbl: "AUDIENCE", nx: 292, ny: 274 },
      { x: 698, y: 244, tag: "04", lbl: "CATALOG", nx: 698, ny: 274 },
    ];
    quads.forEach((q, idx) => {
      ctx.rect(sx(q.x), sy(q.y), sx(q.x + 190), sy(q.y + 68), panel, idx === 0 ? red : "#34343F", 1.8, 6);
      ctx.text(sx(q.x + 18), sy(q.y + 15), q.tag, FONT_MONO, 11, red);
      ctx.text(sx(q.x + 18), sy(q.y + 36), q.lbl, FONT_SANS, 15, ivory);
      ctx.line(sx(q.nx), sy(q.ny), sx(500), sy(204), silver, 1.2, "4 5");
      ctx.circle(sx(q.nx), sy(q.ny), 5, idx === 0 ? red : ivory);
    });
    ctx.circle(sx(500), sy(204), 8, red);
    drawAxisNodes(["VISION", "PLAN", "SHIP", "GROW"], [0, 3]);
  } else if (scene === "release_rollout_orbit") {
    stageTag("RELEASE ROLLOUT SYSTEM", "3-STAGE WAVE");
    // Vinyl master sleeve on left
    drawVinylDisc(258, 200, 110, true);
    ctx.rect(sx(88), sy(108), sx(236), sy(292), panel, ivory, 2, 5);
    ctx.line(sx(108), sy(138), sx(206), sy(138), ivory, 2.5);
    ctx.line(sx(108), sy(158), sx(184), sy(158), silver, 1.8);
    ctx.rect(sx(108), sy(248), sx(132), sy(256), red);
    ctx.rect(sx(144), sy(248), sx(170), sy(256), "#33333D");
    ctx.rect(sx(178), sy(248), sx(204), sy(256), "#33333D");
    ctx.text(sx(108), sy(266), "MASTER", FONT_MONO, 10, silver);

    // Curved trajectory arrow out to 3 post-release stage cards
    ctx.polyline([[sx(356), sy(200)], [sx(440), sy(200)], [sx(495), sy(132)], [sx(610), sy(132)]], ivory, 1.8, "5 6");
    ctx.polyline([[sx(440), sy(200)], [sx(610), sy(200)]], red, 2);
    ctx.polyline([[sx(440), sy(200)], [sx(495), sy(268)], [sx(610), sy(268)]], ivory, 1.8, "5 6");

    const cards = [
      { y: 102, k: "01", title: "DROP ASSETS", hot: false },
      { y: 170, k: "02", title: "STORY + PRESS", hot: true },
      { y: 238, k: "03", title: "FAN RE-ENTRY", hot: false },
    ];
    cards.forEach((c) => {
      ctx.rect(sx(610), sy(c.y), sx(904), sy(c.y + 54), c.hot ? "#220E10" : panel, c.hot ? red : border, 1.8, 6);
      ctx.text(sx(632), sy(c.y + 18), c.k, FONT_MONO, 12, c.hot ? red : silver);
      ctx.text(sx(678), sy(c.y + 16), c.title, FONT_SANS, 14, ivory);
      ctx.circle(sx(610), sy(c.y + 27), 5, c.hot ? red : ivory);
    });
    drawAxisNodes(["PRE-DROP", "RELEASE DAY", "POST-RELEASE", "GROW"], [1, 2]);
  } else if (scene === "campaign_ecosystem") {
    stageTag("CAMPAIGN ARCHITECTURE", "1 COVER -> SYSTEM");
    // Central 1:1 album cover anchor
    ctx.rect(sx(398), sy(118), sx(602), sy(286), panel, ivory, 2.2, 6);
    ctx.circle(sx(500), sy(196), sr(64), "none", red, 2.4);
    ctx.circle(sx(500), sy(196), sr(16), ivory);
    ctx.line(sx(430), sy(256), sx(570), sy(256), "#34343F", 2);
    ctx.centerText(sx(500), sy(264), "COVER ART", FONT_MONO, 10, ivory);

    // 4 orbiting deliverable frames connected by dashed lines
    const nodes = [
      { x: 100, y: 104, w: 162, h: 86, lbl: "FEED 1:1", hot: true, cx: 262, cy: 147, tx: 398, ty: 165 },
      { x: 100, y: 218, w: 162, h: 86, lbl: "PRESS SHEET", hot: false, cx: 262, cy: 261, tx: 398, ty: 245 },
      { x: 738, y: 104, w: 162, h: 86, lbl: "STORY 9:16", hot: false, cx: 738, cy: 147, tx: 602, ty: 165 },
      { x: 738, y: 218, w: 162, h: 86, lbl: "AUDIO CLIP", hot: true, cx: 738, cy: 261, tx: 602, ty: 245 },
    ];
    nodes.forEach((n) => {
      ctx.line(sx(n.cx), sy(n.cy), sx(n.tx), sy(n.ty), ivory, 1.5, "5 5");
      ctx.rect(sx(n.x), sy(n.y), sx(n.x + n.w), sy(n.y + n.h), panel, n.hot ? red : border, 1.8, 6);
      ctx.rect(sx(n.x + 18), sy(n.y + 18), sx(n.x + 48), sy(n.y + 24), n.hot ? red : ivory);
      ctx.line(sx(n.x + 18), sy(n.y + 42), sx(n.x + n.w - 22), sy(n.y + 42), muted, 1.5);
      ctx.text(sx(n.x + 18), sy(n.y + 56), n.lbl, FONT_MONO, 10, silver);
      ctx.circle(sx(n.tx), sy(n.ty), 5, n.hot ? red : ivory);
    });
    drawAxisNodes(["COVER", "IDENTITY", "PROMO KIT", "ROLLOUT"], [0, 2]);
  } else if (scene === "amplified_release_bars") {
    stageTag("RELEASE LEVERAGE", "1 TRACK -> 5 CHANNELS");
    drawVinylDisc(220, 200, 128, true);
    ctx.line(sx(356), sy(200), sx(432), sy(200), red, 2.5);
    ctx.poly([[sx(424), sy(188)], [sx(450), sy(200)], [sx(424), sy(212)]], red);
    // Rising equalizer output bars representing amplified reach
    const bars = [
      { lbl: "SOCIAL", h: 90, col: "#2D2D36" },
      { lbl: "PRESS", h: 128, col: "#454552" },
      { lbl: "FANLIST", h: 168, col: "#6E6E78" },
      { lbl: "PLAYLIST", h: 204, col: ivory },
      { lbl: "MOMENTUM", h: 240, col: red },
    ];
    bars.forEach((b, i) => {
      const bx = 486 + i * 86;
      ctx.rect(sx(bx), sy(318 - b.h), sx(bx + 62), sy(318), b.col, border, 1, 4);
      ctx.centerText(sx(bx + 31), sy(328), b.lbl.slice(0, 6), FONT_MONO, 9, i === 4 ? red : silver);
    });
    ctx.circle(sx(861), sy(64), 8, red, ivory, 2);
    drawAxisNodes(["MASTER", "ASSETS", "OUTREACH", "PEAK"], [0, 3]);
  } else if (scene === "post_release_wave") {
    stageTag("LONG-TAIL MOMENTUM", "BEYOND FRIDAY");
    // Drop-day vertical flag line
    ctx.line(sx(240), sy(84), sx(240), sy(330), red, 2.5, "6 5");
    ctx.rect(sx(240), sy(84), sx(384), sy(118), red, "none", 0, 4);
    ctx.text(sx(258), sy(94), "DROP FRIDAY", FONT_MONO, 11, "#FFFFFF");

    // Multi-week wave trajectory stretching far past drop day
    ctx.polyline(
      [
        [sx(96), sy(280)],
        [sx(180), sy(248)],
        [sx(240), sy(168)],
        [sx(340), sy(210)],
        [sx(460), sy(142)],
        [sx(590), sy(182)],
        [sx(730), sy(118)],
        [sx(884), sy(100)],
      ],
      ivory, 2.6
    );
    const waveNodes: Array<[number, number, string, boolean]> = [
      [240, 168, "DAY 1", true],
      [460, 142, "WK 2", false],
      [730, 118, "WK 4", true],
      [884, 100, "ERA", true],
    ];
    waveNodes.forEach(([nx, ny, lbl, hot]) => {
      ctx.circle(sx(nx), sy(ny), hot ? 8 : 6, hot ? red : "#080808", hot ? ivory : ivory, 2);
      ctx.centerText(sx(nx), sy(ny + 22), lbl, FONT_MONO, 10, hot ? ivory : silver);
    });
    // Baseline week ticks
    for (let i = 0; i < 6; i++) {
      const tx = sx(120 + i * 150);
      ctx.line(tx, sy(310), tx, sy(328), muted, 1.5);
    }
    drawAxisNodes(["TEASE", "DROP", "STORY", "LIVE", "CATALOG"], [1, 4]);
  } else if (scene === "song_story_waveform") {
    stageTag("SONG STORY SESSION", "AUDIO + MEANING");
    // Studio mic capsule on left
    ctx.rect(sx(130), sy(116), sx(226), sy(232), panel, ivory, 2.2, 42);
    for (let i = 0; i < 5; i++) {
      ctx.line(sx(148), sy(142 + i * 14), sx(208), sy(142 + i * 14), muted, 1.5);
    }
    ctx.circle(sx(178), sy(172), sr(16), red);
    ctx.line(sx(178), sy(232), sx(178), sy(292), ivory, 2.5);
    ctx.line(sx(142), sy(292), sx(214), sy(292), ivory, 2.5);

    // Expressive symmetrical audio waveform stretching across middle
    const heights = [48, 86, 134, 96, 178, 118, 224, 152, 198, 92, 148, 72, 112, 62, 138, 82, 54];
    drawWaveform(292, 204, heights, Math.max(6, Math.round(vw * 0.011)), Math.max(5, Math.round(vw * 0.011)), 6);

    // Quote card badge right
    ctx.rect(sx(726), sy(126), sx(906), sy(278), panel, border, 1.8, 8);
    ctx.rect(sx(752), sy(154), sx(808), sy(162), red);
    ctx.line(sx(752), sy(188), sx(876), sy(188), ivory, 2);
    ctx.line(sx(752), sy(210), sx(858), sy(210), silver, 1.6);
    ctx.line(sx(752), sy(232), sx(834), sy(232), muted, 1.6);
    ctx.text(sx(752), sy(252), "ORIGIN", FONT_MONO, 10, red);
    drawAxisNodes(["VOICE", "STORY", "SOUND", "LISTENER"], [1, 3]);
  } else if (scene === "multi_format_grid") {
    stageTag("MULTI-FORMAT IDENTITY", "1 SYSTEM · ALL SIZES");
    const unit = Math.round(Math.min(vh * 0.44, vw * 0.19));
    const specs = [
      { fw: unit, fh: unit, lbl: "1:1 FEED", sub: "1080x1080", hot: true },
      { fw: Math.round(unit * 0.8), fh: unit, lbl: "4:5 POST", sub: "1080x1350", hot: false },
      { fw: Math.round(unit * 0.56), fh: unit, lbl: "9:16", sub: "STORY", hot: false },
      { fw: Math.round(unit * 1.48), fh: Math.round(unit * 0.83), lbl: "16:9 WIDE", sub: "HEADER", hot: false },
    ];
    const gap = Math.round(vw * 0.045);
    const totalW = specs.reduce((s, f) => s + f.fw, 0) + gap * (specs.length - 1);
    let curX = vx + Math.round((vw - totalW) / 2);
    const baseY = sy(286);
    specs.forEach((f) => {
      const top = baseY - f.fh;
      ctx.rect(curX, top, curX + f.fw, baseY, panel, f.hot ? red : ivory, f.hot ? 2.5 : 1.5, 6);
      const fcX = curX + Math.round(f.fw / 2);
      const fcY = top + Math.round(f.fh * 0.44);
      const rad = Math.max(12, Math.round(Math.min(f.fw, f.fh) * 0.24));
      ctx.circle(fcX, fcY, rad, "none", f.hot ? red : ivory, 2);
      ctx.circle(fcX, fcY, Math.max(5, Math.round(rad * 0.34)), red);
      ctx.line(curX + 16, baseY - 22, curX + f.fw - 16, baseY - 22, muted, 1.5);
      ctx.centerText(fcX, baseY + 11, f.lbl, FONT_MONO, 10, f.hot ? red : ivory);
      ctx.centerText(fcX, baseY + 26, f.sub, FONT_MONO, 9, silver);
      curX += f.fw + gap;
    });
    drawAxisNodes(["FB 1:1", "IG 4:5", "STORY 9:16", "WIDE 16:9"], [0]);
  } else if (scene === "broken_repeat_vs_system") {
    stageTag("CREATIVE VARIETY ENGINE", "AVOID REPETITION");
    // Left: 3 repetitive squares crossed out
    ctx.text(sx(120), sy(84), "RECYCLED", FONT_MONO, 11, silver);
    for (let i = 0; i < 3; i++) {
      const bx = 104 + i * 102;
      ctx.rect(sx(bx), sy(126), sx(bx + 84), sy(224), "#111114", "#32323A", 1.5, 4);
      ctx.line(sx(bx + 18), sy(146), sx(bx + 66), sy(204), "#662020", 2.2);
      ctx.line(sx(bx + 66), sy(146), sx(bx + 18), sy(204), "#662020", 2.2);
    }
    ctx.line(sx(438), sy(175), sx(504), sy(175), red, 2.5);
    ctx.poly([[sx(496), sy(164)], [sx(520), sy(175)], [sx(496), sy(186)]], red);

    // Right: Distinct varied Hero Vector family
    ctx.text(sx(546), sy(84), "SYSTEM VARIETY", FONT_MONO, 11, red);
    // Card 1: disc
    ctx.rect(sx(546), sy(122), sx(652), sy(228), panel, ivory, 1.8, 5);
    ctx.circle(sx(599), sy(175), sr(32), red);
    // Card 2: bars
    ctx.rect(sx(670), sy(108), sx(776), sy(242), panel, red, 2, 5);
    ctx.rect(sx(692), sy(196), sx(708), sy(224), muted);
    ctx.rect(sx(716), sy(168), sx(732), sy(224), ivory);
    ctx.rect(sx(740), sy(140), sx(756), sy(224), red);
    // Card 3: horizontal bands
    ctx.rect(sx(794), sy(122), sx(900), sy(228), panel, ivory, 1.8, 5);
    ctx.rect(sx(810), sy(142), sx(884), sy(162), red);
    ctx.rect(sx(810), sy(174), sx(884), sy(186), ivory);
    ctx.rect(sx(810), sy(198), sx(862), sy(208), silver);
    drawAxisNodes(["REPEAT", "SYSTEM", "FRESH", "TRUST"], [1, 2, 3]);
  } else if (scene === "vault_protection_shield") {
    stageTag("RIGHTS & DOCUMENTS VAULT", "PROTECT THE WORK");
    // Layered contract sheets behind shield
    ctx.rect(sx(144), sy(118), sx(352), sy(310), "#101014", "#2F2F38", 1.5, 6);
    ctx.rect(sx(172), sy(98), sx(380), sy(290), panel, ivory, 2, 6);
    ctx.rect(sx(196), sy(122), sx(256), sy(132), red);
    for (let i = 0; i < 5; i++) {
      ctx.line(sx(196), sy(156 + i * 24), sx(352 - (i % 2) * 32), sy(156 + i * 24), i === 0 ? ivory : muted, 1.8);
    }
    // Right: Geometric security seal shield + split wheel
    ctx.poly([[sx(636), sy(98)], [sx(776), sy(128)], [sx(760), sy(236)], [sx(636), sy(306)], [sx(512), sy(236)], [sx(496), sy(128)]], panel, red, 2.5);
    ctx.circle(sx(636), sy(194), sr(52), "#0A0A0D", ivory, 1.8);
    ctx.polyline([[sx(610), sy(196)], [sx(630), sy(214)], [sx(664), sy(176)]], red, 4);
    // Split ring badge far right
    ctx.circle(sx(844), sy(196), sr(48), "none", muted, 2);
    ctx.circle(sx(844), sy(196), sr(26), red);
    ctx.text(sx(806), sy(260), "SPLITS", FONT_MONO, 10, silver);
    ctx.line(sx(380), sy(194), sx(496), sy(194), ivory, 1.5, "5 5");
    drawAxisNodes(["CONTRACTS", "SPLITS", "PRESS KIT", "PROTECTED"], [0, 3]);
  } else if (scene === "clarity_signal_filter") {
    stageTag("SIGNAL OVER NOISE", "CLARITY FILTER");
    // Left chaotic noise lines
    const noiseY = [132, 166, 200, 234, 268];
    noiseY.forEach((ny, idx) => {
      ctx.polyline(
        [
          [sx(96), sy(ny + (idx % 2 === 0 ? 18 : -16))],
          [sx(186), sy(ny + (idx % 2 === 0 ? -24 : 20))],
          [sx(276), sy(ny + (idx % 2 === 0 ? 16 : -22))],
          [sx(380), sy(200)],
        ],
        "#484852", 1.8
      );
    });
    ctx.text(sx(120), sy(300), "NOISE", FONT_MONO, 11, muted);

    // Center Signal Red prism filter diamond
    ctx.poly([[sx(462), sy(104)], [sx(546), sy(200)], [sx(462), sy(296)], [sx(378), sy(200)]], red, ivory, 2.2);
    ctx.circle(sx(462), sy(200), sr(16), "#080808");

    // Right razor-sharp clear signal line + target node
    ctx.line(sx(546), sy(200), sx(866), sy(200), ivory, 3.2);
    ctx.circle(sx(706), sy(200), sr(12), ivory);
    ctx.circle(sx(866), sy(200), sr(18), red, ivory, 2.2);
    ctx.text(sx(768), sy(232), "CLARITY", FONT_MONO, 11, ivory);
    drawAxisNodes(["CLUTTER", "FILTER", "SIGNAL", "ACTION"], [2, 3]);
  } else if (scene === "bottleneck_compass") {
    stageTag("RELEASE DIAGNOSTIC", "IDENTIFY THE BLOCK");
    // Big diagnostic radar compass
    ctx.circle(sx(500), sy(204), sr(152), "none", "#2A2A34", 1.8);
    ctx.circle(sx(500), sy(204), sr(106), "none", "#393944", 1.5, "5 6");
    ctx.circle(sx(500), sy(204), sr(52), panel, red, 2.2);
    ctx.line(sx(312), sy(204), sx(688), sy(204), muted, 1.2);
    ctx.line(sx(500), sy(84), sx(500), sy(324), muted, 1.2);

    // Directional needle pointing at active bottleneck
    ctx.line(sx(500), sy(204), sx(616), sy(132), red, 3.5);
    ctx.circle(sx(616), sy(132), 8, red, ivory, 2);
    ctx.circle(sx(500), sy(204), 8, ivory);

    // 4 perimeter label tags
    ctx.rect(sx(108), sy(126), sx(260), sy(172), panel, border, 1.5, 5);
    ctx.text(sx(130), sy(141), "MIX & MASTER", FONT_MONO, 11, silver);
    ctx.rect(sx(740), sy(126), sx(896), sy(172), "#230E10", red, 1.8, 5);
    ctx.text(sx(766), sy(141), "ROLLOUT", FONT_MONO, 11, ivory);
    ctx.rect(sx(108), sy(236), sx(260), sy(282), panel, border, 1.5, 5);
    ctx.text(sx(130), sy(251), "ARTWORK", FONT_MONO, 11, silver);
    ctx.rect(sx(740), sy(236), sx(896), sy(282), panel, border, 1.5, 5);
    ctx.text(sx(766), sy(251), "PITCH / EPK", FONT_MONO, 11, silver);
    drawAxisNodes(["AUDIT", "PINPOINT", "UNBLOCK", "SHIP"], [1]);
  } else if (scene === "five_workspace_hub") {
    stageTag("5 CANONICAL DESTINATIONS", "ZERO CLUTTER");
    const hubs = [
      { idx: "01", lbl: "HOME", hot: false },
      { idx: "02", lbl: "CREATIVE", hot: true },
      { idx: "03", lbl: "MY WORK", hot: false },
      { idx: "04", lbl: "DOCS", hot: false },
      { idx: "05", lbl: "MEMBER", hot: false },
    ];
    // Horizontal bus connecting all 5 workspace cards
    ctx.line(sx(160), sy(210), sx(840), sy(210), ivory, 2, "5 6");
    hubs.forEach((h, i) => {
      const bx = 94 + i * 166;
      ctx.rect(sx(bx), sy(126), sx(bx + 148), sy(286), h.hot ? "#220D0F" : panel, h.hot ? red : ivory, h.hot ? 2.5 : 1.5, 8);
      ctx.text(sx(bx + 20), sy(148), h.idx, FONT_MONO, 14, h.hot ? red : silver);
      ctx.rect(sx(bx + 20), sy(182), sx(bx + 68), sy(190), h.hot ? red : muted);
      ctx.text(sx(bx + 20), sy(218), h.lbl, FONT_SANS, 14, ivory);
      ctx.line(sx(bx + 20), sy(248), sx(bx + 124), sy(248), "#2E2E38", 1.5);
      ctx.circle(sx(bx + 74), sy(286), 6, h.hot ? red : ivory);
    });
    drawAxisNodes(["CALM", "ORGANIZED", "FOCUSED", " artist-first".trim().toUpperCase()], [0, 3]);
  } else if (scene === "visual_world_palette") {
    stageTag("VISUAL IDENTITY SYSTEM", "ART DIRECTION");
    // Left moodboard poster frame
    ctx.rect(sx(98), sy(96), sx(398), sy(310), panel, ivory, 2, 6);
    ctx.rect(sx(122), sy(118), sx(374), sy(214), "#1E1E24", border, 1, 4);
    ctx.circle(sx(248), sy(166), sr(44), red);
    ctx.line(sx(122), sy(250), sx(374), sy(250), ivory, 2);
    ctx.line(sx(122), sy(272), sx(286), sy(272), silver, 1.5);
    ctx.text(sx(122), sy(284), "SIGNATURE FRAME", FONT_MONO, 10, silver);

    // Right swatches & typography lockup stack
    const swatches = [
      { hex: "#080808", name: "OBSIDIAN" },
      { hex: "#FF1E1E", name: "SIGNAL RED" },
      { hex: "#F1EEE7", name: "WARM IVORY" },
      { hex: "#383842", name: "GRAPHITE" },
    ];
    swatches.forEach((sw, i) => {
      const syTop = 98 + i * 54;
      ctx.rect(sx(456), sy(syTop), sx(526), sy(syTop + 42), sw.hex, border, 1.5, 5);
      ctx.text(sx(546), sy(syTop + 12), sw.name, FONT_MONO, 12, ivory);
      ctx.text(sx(788), sy(syTop + 12), sw.hex, FONT_MONO, 11, silver);
    });
    drawAxisNodes(["PALETTE", "TYPE", "GRID", "IDENTITY"], [0, 3]);
  } else if (scene === "infrastructure_pillars") {
    stageTag("BUILT TO LAST", "CAREER FOUNDATION");
    // Monumental architectural beam + 4 structural pillars
    ctx.rect(sx(110), sy(126), sx(890), sy(154), ivory, ivory, 0, 3);
    ctx.centerText(sx(500), sy(133), "ARTIST CAREER INFRASTRUCTURE", FONT_MONO, 11, "#080808");
    const pillars = ["RELEASES", "ARTWORK", "DOCUMENTS", "DISCOVERY"];
    pillars.forEach((pl, i) => {
      const px = 136 + i * 194;
      ctx.rect(sx(px), sy(154), sx(px + 132), sy(308), i === 1 ? "#220D0F" : panel, i === 1 ? red : "#3A3A44", 1.8);
      ctx.line(sx(px + 20), sy(172), sx(px + 20), sy(292), muted, 1.2);
      ctx.line(sx(px + 112), sy(172), sx(px + 112), sy(292), muted, 1.2);
      ctx.centerText(sx(px + 66), sy(222), pl, FONT_MONO, 11, i === 1 ? red : ivory);
    });
    ctx.rect(sx(88), sy(308), sx(912), sy(328), red);
    drawAxisNodes(["FOUNDATION", "STRUCTURE", "SCALE", "OWNERSHIP"], [0, 3]);
  } else if (scene === "catalog_archive_shelf") {
    stageTag("CATALOG ARCHIVE", "STRUCTURED DISCOGRAPHY");
    // Shelf with vinyl jackets & index spines
    ctx.line(sx(96), sy(310), sx(904), sy(310), ivory, 2.5);
    const records = [
      { x: 118, lbl: "LP 01", col: "#1A1A20", hot: false },
      { x: 268, lbl: "EP 02", col: "#222229", hot: false },
      { x: 418, lbl: "SG 03", col: "#250D0F", hot: true },
      { x: 568, lbl: "LP 04", col: "#1D1D23", hot: false },
      { x: 718, lbl: "LIVE", col: "#26262F", hot: false },
    ];
    records.forEach((rec) => {
      if (rec.hot) {
        // Active vinyl peeking out top!
        ctx.circle(sx(rec.x + 62), sy(132), sr(48), "#151519", ivory, 1.6);
        ctx.circle(sx(rec.x + 62), sy(132), sr(16), red);
      }
      ctx.rect(sx(rec.x), sy(rec.hot ? 132 : 162), sx(rec.x + 124), sy(308), rec.col, rec.hot ? red : ivory, rec.hot ? 2.5 : 1.5, 4);
      ctx.line(sx(rec.x + 18), sy(264), sx(rec.x + 106), sy(264), rec.hot ? red : muted, 2);
      ctx.text(sx(rec.x + 18), sy(274), rec.lbl, FONT_MONO, 11, ivory);
    });
    drawAxisNodes(["AUDIO", "COVERS", "CREDITS", "ARCHIVE"], [2, 3]);
  } else if (scene === "readiness_checklist") {
    stageTag("RELEASE READINESS", "4 ESSENTIALS");
    const checks = [
      { k: "01", lbl: "MASTER AUDIO & STEMS", done: true },
      { k: "02", lbl: "COVER ART & VISUALS", done: true },
      { k: "03", lbl: "BIO, CREDITS & EPK", done: true },
      { k: "04", lbl: "LAUNCH PACK READY", done: true },
    ];
    checks.forEach((ck, i) => {
      const cy = 96 + i * 56;
      ctx.rect(sx(120), sy(cy), sx(880), sy(cy + 44), panel, i === 3 ? red : border, 1.6, 6);
      ctx.rect(sx(138), sy(cy + 10), sx(174), sy(cy + 34), ck.done ? red : "#22222A", "none", 0, 4);
      ctx.polyline([[sx(147), sy(cy + 22)], [sx(154), sy(cy + 28)], [sx(166), sy(cy + 16)]], "#FFFFFF", 2.5);
      ctx.text(sx(198), sy(cy + 13), ck.k, FONT_MONO, 12, red);
      ctx.text(sx(242), sy(cy + 12), ck.lbl, FONT_SANS, 14, ivory);
      ctx.text(sx(786), sy(cy + 14), "READY", FONT_MONO, 11, ivory);
    });
    drawAxisNodes(["AUDIO", "ART", "DOCS", "LAUNCH"], [0, 1, 2, 3]);
  } else if (scene === "exporter_pipeline") {
    stageTag("CAMPAIGN EXPORTER", "AUTO-RENDERED");
    // Step 1: Source
    ctx.rect(sx(98), sy(132), sx(286), sy(266), panel, ivory, 1.8, 6);
    ctx.text(sx(124), sy(154), "01 · INPUT", FONT_MONO, 11, red);
    ctx.line(sx(124), sy(188), sx(256), sy(188), ivory, 2);
    ctx.line(sx(124), sy(210), sx(232), sy(210), silver, 1.5);
    ctx.rect(sx(124), sy(232), sx(206), sy(248), red, "none", 0, 3);
    // Arrow
    ctx.line(sx(286), sy(200), sx(366), sy(200), red, 2.5);
    ctx.poly([[sx(356), sy(188)], [sx(378), sy(200)], [sx(356), sy(212)]], red);
    // Step 2: KH Engine
    ctx.rect(sx(382), sy(116), sx(618), sy(284), "#220D0F", red, 2.4, 8);
    ctx.circle(sx(500), sy(196), sr(48), "#080808", ivory, 1.6);
    ctx.circle(sx(500), sy(196), sr(16), red);
    ctx.centerText(sx(500), sy(256), "KH ENGINE", FONT_MONO, 11, ivory);
    // Arrow
    ctx.line(sx(618), sy(200), sx(698), sy(200), red, 2.5);
    ctx.poly([[sx(688), sy(188)], [sx(710), sy(200)], [sx(688), sy(212)]], red);
    // Step 3: Output PNG
    ctx.rect(sx(714), sy(116), sx(902), sy(284), panel, ivory, 2, 6);
    ctx.text(sx(740), sy(138), "FB 1:1 PNG", FONT_MONO, 11, red);
    ctx.rect(sx(744), sy(166), sx(872), sy(248), "#19191F", border, 1.5, 4);
    ctx.circle(sx(808), sy(207), sr(24), red);
    ctx.text(sx(744), sy(256), "1080x1080", FONT_MONO, 10, silver);
    drawAxisNodes(["COPY", "SYSTEM", "PREVIEW", "EXPORT"], [0, 3]);
  } else if (scene === "human_pulse_system") {
    stageTag("SYSTEM + SOUL", "HUMAN FIRST");
    // Left half structured geometric grid
    ctx.rect(sx(108), sy(118), sx(412), sy(286), panel, "#353540", 1.8, 6);
    for (let i = 1; i < 4; i++) ctx.line(sx(108 + i * 76), sy(118), sx(108 + i * 76), sy(286), "#23232B", 1.2);
    for (let j = 1; j < 3; j++) ctx.line(sx(108), sy(118 + j * 56), sx(412), sy(118 + j * 56), "#23232B", 1.2);
    ctx.text(sx(130), sy(136), "STRUCTURE", FONT_MONO, 11, silver);

    // Center living pulse heartbeat line crossing from structure into soul!
    ctx.polyline(
      [
        [sx(128), sy(210)],
        [sx(320), sy(210)],
        [sx(422), sy(210)],
        [sx(462), sy(132)],
        [sx(504), sy(274)],
        [sx(548), sy(162)],
        [sx(584), sy(210)],
        [sx(872), sy(210)],
      ],
      red, 3.2
    );
    // Right half warm ivory acoustic rings
    ctx.circle(sx(726), sy(210), sr(108), "none", ivory, 1.5, "5 6");
    ctx.circle(sx(726), sy(210), sr(64), "none", ivory, 2);
    ctx.circle(sx(726), sy(210), sr(20), red);
    ctx.text(sx(686), sy(136), "HUMAN", FONT_MONO, 11, ivory);
    drawAxisNodes(["TOOLS", "VOICE", "STORY", "REAL"], [1, 3]);
  } else {
    // career_system_full — Direct HeroCareerSystemVector adaptation!
    stageTag("ARTIST CAREER INFRASTRUCTURE", "5-STAGE FLOW");
    // Trajectory connecting all 5 stages
    ctx.polyline(
      [[sx(196), sy(208)], [sx(340), sy(172)], [sx(470), sy(172)], [sx(615), sy(238)], [sx(776), sy(182)]],
      ivory, 1.6, "5 6"
    );
    // Stage 1: Vinyl & sleeve
    drawVinylDisc(228, 198, 92, true);
    ctx.rect(sx(90), sy(132), sx(212), sy(266), panel, ivory, 1.8, 4);
    ctx.line(sx(108), sy(156), sx(184), sy(156), ivory, 2);
    ctx.line(sx(108), sy(172), sx(166), sy(172), silver, 1.5);
    ctx.rect(sx(108), sy(232), sx(130), sy(240), red);
    ctx.rect(sx(136), sy(232), sx(158), sy(240), "#383842");
    drawWaveform(96, 304, [16, 32, 22, 42, 26, 34, 18], 6, 4, 3);

    // Stage 2 & 3: Artwork frame + reel frame + EPK card
    ctx.rect(sx(356), sy(118), sx(486), sy(208), panel, ivory, 1.6, 4);
    ctx.circle(sx(421), sy(163), sr(30), "none", red, 2);
    ctx.circle(sx(421), sy(163), sr(6), ivory);
    ctx.rect(sx(504), sy(134), sx(586), sy(232), panel, "#3F3F4A", 1.5, 4);
    ctx.poly([[sx(536), sy(168)], [sx(536), sy(196)], [sx(558), sy(182)]], red);
    ctx.rect(sx(372), sy(234), sx(510), sy(310), "#080808", "#353540", 1.5, 4);
    ctx.rect(sx(388), sy(248), sx(426), sy(256), red);
    ctx.line(sx(388), sy(270), sx(488), sy(270), ivory, 1.5);
    ctx.line(sx(388), sy(286), sx(466), sy(286), muted, 1.5);

    // Stage 4 & 5: Radar & momentum bars
    ctx.circle(sx(776), sy(182), sr(92), "none", "#2A2A32", 1.5);
    ctx.circle(sx(776), sy(182), sr(58), "none", "#393944", 1.5, "4 6");
    ctx.circle(sx(776), sy(182), sr(26), panel, red, 2.2);
    ctx.circle(sx(776), sy(182), 7, red);
    ctx.line(sx(776), sy(182), sx(706), sy(126), ivory, 1);
    ctx.line(sx(776), sy(182), sx(850), sy(136), ivory, 1);
    ctx.circle(sx(706), sy(126), 5, ivory);
    ctx.circle(sx(850), sy(136), 6, red);

    [22, 34, 46, 58, 72].forEach((bh, i) => {
      const bx = 696 + i * 34;
      ctx.rect(sx(bx), sy(326 - bh), sx(bx + 22), sy(326), i === 4 ? red : i === 3 ? ivory : "#32323D");
    });
    drawAxisNodes(["RELEASE", "CREATE", "PROMOTE", "DISCOVER", "GROW"], [0, 4]);
  }
}

function buildMagickPosterArgs(
  item: MarketingContentItemRecord,
  format: MarketingPlatformFormat,
  showSafeZones: boolean
): { args: string[]; w: number; h: number } {
  const spec = PLATFORM_FORMAT_SPECS[format] || PLATFORM_FORMAT_SPECS.fb_feed_1x1;
  const w = spec.width;
  const h = spec.height;
  const isWide = w > h * 1.15;
  const isTall = h >= w * 1.5;
  const isWhatsapp = format === "whatsapp_status_9x16";
  const isStory = format === "ig_story_9x16";

  const pal = resolveHeroPalette(item);
  const scene = resolveHeroVectorScene(item);
  const franchiseMeta = MARKETING_FRANCHISES.find((f) => f.id === item.franchise);
  const franchiseLabel = (franchiseMeta?.label || "KeedoHub Editorial").toUpperCase();
  const weekTag =
    item.campaignId === "mkt_camp_launch_week" || item.weekNumber === 0
      ? (item.dayLabel || "LAUNCH WK").toUpperCase()
      : item.weekNumber
      ? `WK 0${item.weekNumber}`
      : "CAMPAIGN";
  const headline = (item.headline || item.title || "KeedoHub").trim();
  const supporting = (item.supportingCopy || item.mainMessage || "").trim();
  const hook = (item.hook || "").trim();
  const cta = (item.cta || "Discover KeedoHub").trim();
  const dest = (item.suggestedDestination || "/").trim();
  const localImg = resolveSafeLocalAttachedImage(item);
  const grainPath = ensureFilmGrainTilePath();

  const outerPad = isWide ? 24 : 30;
  const innerPad = isWide ? 44 : 52;
  const safeTop = isWhatsapp ? 210 : isStory ? 195 : outerPad;
  const safeBottom = isWhatsapp ? 245 : isStory ? 225 : outerPad;
  const contentX = outerPad + innerPad;
  const contentRight = w - contentX;
  const contentW = contentRight - contentX;

  const args: string[] = ["-size", `${w}x${h}`, `xc:${pal.outerBg}`];
  const ctx = makeDrawCtx(args, w);

  // Subtle film grain texture for editorial tactility
  if (grainPath && !pal.isLight) {
    args.push(
      "(", "-size", `${w}x${h}`, `tile:${grainPath}`, ")",
      "-compose", "Overlay", "-define", "compose:args=10", "-composite", "-compose", "Over"
    );
  }

  // Outer Hero Registration Frame (signature KeedoHub architectural border)
  ctx.rect(outerPad, safeTop, w - outerPad, h - safeBottom, pal.frameBg, pal.stroke, 2, 14);

  // Top-edge micro accent strip (subtle editorial anchor)
  ctx.rect(outerPad + 28, safeTop, outerPad + 148, safeTop + 5, pal.accent);

  // Subtle architectural frame hairlines
  const mastBottom = safeTop + (isWide ? 72 : 84);
  ctx.line(outerPad, mastBottom, w - outerPad, mastBottom, pal.strokeDim, 1.5);

  // =========================================================================
  // OFFICIAL KEEDOHUB LOGO LOCKUP (PRESENT ON EVERY SINGLE POST!)
  // =========================================================================
  const logoH = isWide ? 26 : 32;
  const logoY = safeTop + Math.round((mastBottom - safeTop - logoH) / 2);
  const { args: logoArgs, markW } = buildKhLogoPolyArgs(
    contentX,
    logoY,
    logoH,
    pal.logoPrimary,
    pal.logoSecondary
  );
  args.push(...logoArgs);
  ctx.text(contentX + markW + 14, logoY + (isWide ? 3 : 5), "KEEDOHUB", FONT_DISPLAY, isWide ? 24 : 28, pal.ink);
  ctx.rightText(contentX, logoY + (isWide ? 7 : 9), `${franchiseLabel}  ·  ${weekTag}`, FONT_MONO, isWide ? 11 : 12, pal.dim);

  if (isWide) {
    // 16:9 Split: Left typography + Right Hero Vector stage
    const leftW = Math.round(contentW * 0.44);
    if (hook) {
      ctx.text(contentX, mastBottom + 34, hook.toUpperCase().slice(0, 46), FONT_MONO, 12, pal.accent);
    }
    const hLines = wrapText(headline.toUpperCase(), 16, 4);
    const afterH = hLines.reduce((y, ln) => {
      ctx.text(contentX, y, ln, FONT_DISPLAY, 40, pal.ink);
      return y + 48;
    }, mastBottom + 64);
    const sLines = wrapText(supporting, 32, 3);
    sLines.reduce((y, ln) => {
      ctx.text(contentX, y, ln, FONT_BODY, 18, pal.muted);
      return y + 26;
    }, afterH + 16);

    drawHeroVectorStage(
      ctx,
      scene,
      contentX + leftW + 30,
      mastBottom + 32,
      contentRight - (contentX + leftW + 30),
      h - safeBottom - 102 - (mastBottom + 32),
      pal.accent
    );
  } else {
    // FB 1:1 (PRIMARY DEFAULT) & Portrait 4:5 / 9:16 Layout
    // Crisp hook kicker + monumental bold display headline + supporting line
    let curY = mastBottom + (isTall ? 64 : 34);
    if (hook) {
      ctx.rect(contentX, curY + 4, contentX + 10, curY + 14, pal.accent);
      ctx.text(contentX + 20, curY, hook.toUpperCase().slice(0, 72), FONT_MONO, isTall ? 14 : 12, pal.accent);
      curY += isTall ? 42 : 32;
    }

    const upperHeadline = headline.toUpperCase();
    const isLongHead = upperHeadline.length > 42;
    const headSize = isTall
      ? isLongHead ? 48 : 54
      : h === w
      ? isLongHead ? 42 : 48
      : isLongHead ? 46 : 52;
    const headChars = isTall
      ? isLongHead ? 20 : 17
      : h === w
      ? isLongHead ? 25 : 22
      : isLongHead ? 22 : 19;
    const headLines = wrapText(upperHeadline, headChars, 4);
    const headStep = Math.round(headSize * 1.14);
    headLines.forEach((ln) => {
      ctx.text(contentX, curY, ln, FONT_DISPLAY, headSize, pal.ink);
      curY += headStep;
    });

    curY += 10;
    const subLines = wrapText(supporting, isTall ? 42 : 54, 2);
    subLines.forEach((ln) => {
      ctx.text(contentX, curY, ln, FONT_BODY, isTall ? 23 : 20, pal.muted);
      curY += isTall ? 32 : 28;
    });

    // Dedicated Hero Vector Illustration Stage — generous focal centerpiece!
    const footerTop = h - safeBottom - (isTall ? 104 : 92);
    const stageTop = curY + (isTall ? 38 : 22);
    const stageH = Math.max(250, footerTop - stageTop - (isTall ? 34 : 22));

    if (localImg) {
      // Optional attached photo framed cleanly in the same architectural stage
      ctx.rect(contentX, stageTop, contentRight, stageTop + stageH, "#080808", pal.stroke, 2, 10);
      args.push(
        "(", localImg, "-resize", `${Math.round(contentW - 12)}x${Math.round(stageH - 12)}^`, "-gravity", "center", "-extent", `${Math.round(contentW - 12)}x${Math.round(stageH - 12)}`, ")",
        "-gravity", "NorthWest", "-geometry", `+${Math.round(contentX + 6)}+${Math.round(stageTop + 6)}`, "-composite",
        "-geometry", "+0+0"
      );
      // Small KH badge corner anchor on top of photo
      ctx.rect(contentX + 20, stageTop + 20, contentX + 148, stageTop + 56, "rgba(8,8,8,0.78)", pal.stroke, 1, 5);
      const miniLogo = buildKhLogoPolyArgs(contentX + 30, stageTop + 28, 20, pal.accent, "#FFFFFF");
      args.push(...miniLogo.args);
      ctx.text(contentX + 30 + miniLogo.markW + 8, stageTop + 31, "KEEDOHUB", FONT_MONO, 11, "#FFFFFF");
    } else {
      drawHeroVectorStage(ctx, scene, contentX, stageTop, contentW, stageH, pal.accent);
    }
  }

  // Bottom Architectural Footer Bar with CTA + Site Domain + KH Logo Lockup
  const footerLineY = h - safeBottom - (isWide ? 72 : 84);
  ctx.line(outerPad, footerLineY, w - outerPad, footerLineY, pal.strokeDim, 1.5);

  const ctaText = mvgText(cta.toUpperCase()).slice(0, 38);
  const btnW = Math.max(230, Math.min(480, Math.round(ctaText.length * 10.2 + 52)));
  const btnH = 44;
  const btnY = footerLineY + Math.round((h - safeBottom - footerLineY - btnH) / 2);
  ctx.rect(contentX, btnY, contentX + btnW, btnY + btnH, pal.accent, "none", 0, 6);
  ctx.text(contentX + 22, btnY + 13, ctaText, FONT_MONO, 13, pal.accentInk);

  const domain = dest && dest !== "/" ? `keedohub.com.ng${dest}` : "keedohub.com.ng";
  ctx.rightText(contentX, btnY + 14, `${domain}  ·  ${spec.shortLabel.toUpperCase()}`, FONT_MONO, 12, pal.dim);

  // Optional safe-zone guide overlay for QA previews across all formats
  if (showSafeZones) {
    if (isWhatsapp || isStory) {
      ctx.rect(0, 0, w, safeTop, "rgba(255,30,30,0.22)", "#FF1E1E", 2);
      ctx.text(contentX, Math.round(safeTop / 2) - 10, `UI SAFE ZONE TOP (${safeTop}PX)`, FONT_MONO, 18, "#FFFFFF");
      ctx.rect(0, h - safeBottom, w, h, "rgba(255,30,30,0.22)", "#FF1E1E", 2);
      ctx.text(contentX, h - Math.round(safeBottom / 2) - 10, `UI SAFE ZONE BOTTOM (${safeBottom}PX)`, FONT_MONO, 18, "#FFFFFF");
    } else {
      const szL = Math.max(24, outerPad + 18);
      const szR = Math.max(24, outerPad + 18);
      const szT = Math.max(24, outerPad + 18);
      const szB = Math.max(24, outerPad + 18);
      ctx.rect(szL, szT, w - szR, h - szB, "none", "#FF1E1E", 2);
      ctx.text(szL + 12, szT + 10, `SAFE MARGIN ${szL}x${szT}PX · ${w}x${h}`, FONT_MONO, 12, "#FF1E1E");
    }
  }

  args.push("-strip", "png:-");
  return { args, w, h };
}

export async function renderMarketingItemPng(params: {
  item: MarketingContentItemRecord;
  format?: MarketingPlatformFormat;
  showSafeZones?: boolean;
}): Promise<{ buffer: Buffer; width: number; height: number; format: MarketingPlatformFormat }> {
  const format = params.format || "fb_feed_1x1";
  const { args, w, h } = buildMagickPosterArgs(params.item, format, Boolean(params.showSafeZones));
  const buffer = await renderMagickArgsWithSharp(w, h, args, "#080808");
  return { buffer, width: w, height: h, format };
}

export async function renderMarketingContactSheetPng(
  items: MarketingContentItemRecord[],
  opts?: { cols?: number; cellWidth?: number }
): Promise<{ buffer: Buffer; count: number; cols: number; rows: number }> {
  const list = items.slice(0, 20);
  const cols = Math.max(1, Math.min(5, opts?.cols || 5));
  const cellW = Math.max(220, Math.min(360, opts?.cellWidth || 280));
  const cellH = cellW; // 1:1 FB square contact sheet matching the unlocked default!
  const pad = 20;
  const labelH = 44;
  const headerH = 92;
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const totalW = pad + cols * (cellW + pad);
  const totalH = headerH + rows * (cellH + labelH + pad) + pad;

  const tmpDir = path.join(process.cwd(), ".tmp_mkt_sheet_" + Date.now());
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    const args: string[] = [
      "-size", `${totalW}x${totalH}`, "xc:#080808",
      "-gravity", "NorthWest",
      "-fill", "#FF1E1E", "-draw", `rectangle 0,0 ${totalW},5`,
    ];
    const headerLogo = buildKhLogoPolyArgs(pad, 26, 34, "#FF1E1E", "#F1EEE7");
    args.push(
      ...headerLogo.args,
      "-font", FONT_DISPLAY, "-pointsize", "30", "-fill", "#F1EEE7",
      "-annotate", `+${pad + headerLogo.markW + 14}+29`, "KEEDOHUB  /  MARKETING CONTACT SHEET",
      "-gravity", "NorthEast",
      "-font", FONT_MONO, "-pointsize", "13", "-fill", "#A1A1AA",
      "-annotate", `+${pad}+36`, `${list.length} CONCEPTS  ·  FB 1:1 (1080x1080)`,
      "-gravity", "NorthWest",
    );

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const rendered = await renderMarketingItemPng({ item, format: "fb_feed_1x1" });
      const tilePath = path.join(tmpDir, `tile_${i}.png`);
      fs.writeFileSync(tilePath, rendered.buffer);

      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = pad + c * (cellW + pad);
      const y = headerH + r * (cellH + labelH + pad);

      args.push(
        "-fill", "#111115", "-stroke", "#25252C", "-strokewidth", "1",
        "-draw", `rectangle ${x},${y} ${x + cellW},${y + cellH}`,
        "-stroke", "none",
        "(", tilePath, "-resize", `${cellW - 8}x${cellH - 8}`, ")",
        "-gravity", "NorthWest",
        "-geometry", `+${x + 4}+${y + 4}`,
        "-composite",
        "-geometry", "+0+0",
        "-font", FONT_MONO, "-pointsize", "11", "-fill", "#FF1E1E",
        "-annotate", `+${x + 4}+${y + cellH + 8}`,
        mvgText(`${String(i + 1).padStart(2, "0")} · ${(item.dayLabel || item.franchise).toUpperCase()}`),
        "-font", FONT_SANS, "-pointsize", "12", "-fill", "#F1EEE7",
        "-annotate", `+${x + 4}+${y + cellH + 24}`,
        mvgText((item.title || "").slice(0, 32))
      );
    }

    args.push("-strip", "png:-");
    const buffer = await renderMagickArgsWithSharp(totalW, totalH, args, "#080808");
    return { buffer, count: list.length, cols, rows };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore cleanup */
    }
  }
}
