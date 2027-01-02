import type { ArtistStyleSignature } from "./artistStyleEngine.js";
import {
  contrastInkOnHex,
  fitCondensedFontSize,
  hasUsableFile,
  hexToRgba,
  isHexLight,
  mvgText,
  normalizeHex,
  shiftHex,
  wrapWords,
  type PlateBuildSpec,
} from "./artworkPrimitives.js";
import type { StageArtboardContext } from "./stageArtboardBuilders.js";

export interface VectorBlueprintPosterPlan {
  w: number;
  h: number;
  bgHex: string;
  primaryHex: string;
  accentHex: string;
  isLight: boolean;
  motif: ArtistStyleSignature["motif"];
  seed: number;
  spot1?: [number, number];
  spot2?: [number, number];
  plates: PlateBuildSpec[];
  prePlateMvg: string[];
  afterPlateMvg: Record<string, string[]>;
  postPlateMvg: string[];
}

export function isVectorBlueprintKey(key: string): boolean {
  return String(key || "").startsWith("vb_");
}

function buildBlueprintGridMvg(
  w: number,
  h: number,
  step: number,
  lineColor: string,
  dotColor: string
): string {
  const cmds: string[] = [];
  for (let x = 0; x <= w; x += step) {
    cmds.push(`stroke ${lineColor} stroke-width 1 line ${x},0 ${x},${h}`);
  }
  for (let y = 0; y <= h; y += step) {
    cmds.push(`stroke ${lineColor} stroke-width 1 line 0,${y} ${w},${y}`);
  }
  const major = step * 3;
  for (let x = major; x < w; x += major) {
    for (let y = major; y < h; y += major) {
      cmds.push(
        `stroke ${dotColor} stroke-width 1.5 line ${x - 5},${y} ${x + 5},${y}`,
        `stroke ${dotColor} stroke-width 1.5 line ${x},${y - 5} ${x},${y + 5}`
      );
    }
  }
  return cmds.join(" ");
}

function buildCornerBracketsMvg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  len: number,
  color: string,
  width = 3
): string {
  return [
    `fill none stroke ${color} stroke-width ${width}`,
    `line ${x1},${y1} ${x1 + len},${y1}`,
    `line ${x1},${y1} ${x1},${y1 + len}`,
    `line ${x2},${y1} ${x2 - len},${y1}`,
    `line ${x2},${y1} ${x2},${y1 + len}`,
    `line ${x1},${y2} ${x1 + len},${y2}`,
    `line ${x1},${y2} ${x1},${y2 - len}`,
    `line ${x2},${y2} ${x2 - len},${y2}`,
    `line ${x2},${y2} ${x2},${y2 - len}`,
  ].join(" ");
}

function buildWaveformBarsMvg(
  x: number,
  centerY: number,
  totalW: number,
  maxHalfH: number,
  bars: number,
  primaryHex: string,
  secondaryHex: string,
  seed: number
): string {
  const cmds: string[] = [];
  const gap = totalW / Math.max(1, bars);
  const bw = Math.max(2, Math.round(gap * 0.52));
  for (let i = 0; i < bars; i++) {
    const wave =
      Math.abs(Math.sin(seed * 0.41 + i * 0.58)) * 0.65 +
      Math.abs(Math.cos(seed * 0.23 + i * 0.91)) * 0.35;
    const h = Math.max(6, Math.round(wave * maxHalfH));
    const bx = Math.round(x + i * gap);
    const col = i % 4 === 0 ? primaryHex : secondaryHex;
    cmds.push(`fill ${col} stroke none rectangle ${bx},${centerY - h} ${bx + bw},${centerY + h}`);
  }
  return cmds.join(" ");
}

function buildOrbitalReticleMvg(
  cx: number,
  cy: number,
  rOuter: number,
  accentHex: string,
  subtleHex: string
): string {
  const rInner = Math.round(rOuter * 0.84);
  const tickIn = rOuter - 8;
  const tickOut = rOuter + 8;
  const cmds: string[] = [
    `fill none stroke ${subtleHex} stroke-width 1.5 circle ${cx},${cy} ${cx + rOuter},${cy}`,
    `fill none stroke ${hexToRgba(accentHex, 0.72)} stroke-width 2 stroke-dasharray 22 14 circle ${cx},${cy} ${cx + rInner},${cy}`,
    `fill none stroke ${subtleHex} stroke-width 1 line ${cx - rOuter - 28},${cy} ${cx - rInner + 14},${cy}`,
    `fill none stroke ${subtleHex} stroke-width 1 line ${cx + rInner - 14},${cy} ${cx + rOuter + 28},${cy}`,
    `fill none stroke ${subtleHex} stroke-width 1 line ${cx},${cy - rOuter - 28} ${cx},${cy - rInner + 14}`,
    `fill none stroke ${subtleHex} stroke-width 1 line ${cx},${cy + rInner - 14} ${cx},${cy + rOuter + 28}`,
  ];
  for (let deg = 0; deg < 360; deg += 30) {
    const rad = (deg * Math.PI) / 180;
    const x1 = Math.round(cx + Math.cos(rad) * tickIn);
    const y1 = Math.round(cy + Math.sin(rad) * tickIn);
    const x2 = Math.round(cx + Math.cos(rad) * tickOut);
    const y2 = Math.round(cy + Math.sin(rad) * tickOut);
    cmds.push(`stroke ${deg % 90 === 0 ? accentHex : subtleHex} stroke-width ${deg % 90 === 0 ? 2.5 : 1} line ${x1},${y1} ${x2},${y2}`);
  }
  return cmds.join(" ");
}

function resolveBlueprintDayTag(key: string): { code: string; phase: string } {
  const map: Record<string, { code: string; phase: string }> = {
    vb_dna_blueprint_hero: { code: "DAY 01 // T-14", phase: "SIGNAL INIT" },
    vb_sonic_spec_sheet: { code: "DAY 03 // T-12", phase: "SONIC SPEC" },
    vb_cover_grid_reveal: { code: "DAY 04 // T-11", phase: "COVER GRID" },
    vb_radar_countdown_10: { code: "DAY 05 // T-10", phase: "RADAR LOCK" },
    vb_teaser_wireframe: { code: "DAY 07 // T-08", phase: "HOOK TEASER" },
    vb_presave_schematic: { code: "DAY 08 // T-07", phase: "PRE-SAVE" },
    vb_countdown_7_hud: { code: "DAY 10 // T-05", phase: "COUNTDOWN" },
    vb_lyric_blueprint_cut: { code: "DAY 11 // T-04", phase: "LYRIC SHEET" },
    vb_studio_signal_chain: { code: "DAY 13 // T-02", phase: "SIGNAL CHAIN" },
    vb_eve_lock_poster: { code: "DAY 14 // T-01", phase: "FINAL LOCK" },
    vb_drop_day_takeover: { code: "DAY 15 // T+00", phase: "RELEASE DROP" },
    vb_now_playing_hud: { code: "DAY 15 // T+00", phase: "NOW PLAYING" },
    vb_spotify_canvas_hud: { code: "MOTION // 08S", phase: "CANVAS HUD" },
    vb_dsp_vector_banner: { code: "DAY 16 // T+01", phase: "DSP MATRIX" },
    vb_apple_spatial_vector: { code: "MOTION // SPATIAL", phase: "SPATIAL COVER" },
    vb_visualizer_oscilloscope: { code: "MOTION // LOOP", phase: "OSCILLOSCOPE" },
    vb_fan_clip_blueprint: { code: "DAY 18 // T+03", phase: "CREATOR CUE" },
    vb_tiktok_kinetic_loop: { code: "MOTION // 9:16", phase: "KINETIC CUT" },
    vb_youtube_waveform_banner: { code: "MOTION // 16:9", phase: "WAVEFORM LIVE" },
    vb_credits_architecture: { code: "DAY 22 // T+08", phase: "CREDITS SPEC" },
    vb_week_one_pulse: { code: "DAY 26 // T+14", phase: "MOMENTUM CUT" },
    vb_next_signal_bridge: { code: "DAY 30 // T+21", phase: "NEXT SIGNAL" },
  };
  return map[key] || { code: "KH // VECTOR", phase: "BLUEPRINT" };
}

/**
 * Generates an architectural vector blueprint / kinetic HUD visual plan for the
 * Vector Motion Blueprint Suite (v6.0.0 — Default 30-Day Campaign Suite).
 * Grounded purely in real artist/release metadata with zero fake metrics.
 */
export function buildVectorBlueprintPosterPlan(
  ctx: StageArtboardContext
): VectorBlueprintPosterPlan {
  const w = Math.max(240, Math.min(2000, Math.round(ctx.w)));
  const h = Math.max(240, Math.min(2400, Math.round(ctx.h)));
  const isLandscape = w > h * 1.15;
  const isTall = h >= w * 1.45;

  const sig = ctx.styleSignature;
  const pal = ctx.pal;
  const themeMode = ctx.themeMode || "dna";

  // Crisp obsidian blueprint by default; architectural drafting ivory when forced
  const isLight = themeMode === "ivory";

  const bgHex = isLight ? "#F3F5FA" : "#07090F";
  const panelHex = isLight ? "#FFFFFF" : "#0D121D";
  const inkPrimary = isLight ? "#0B1020" : "#F4F6FB";
  const inkMuted = isLight ? "#4B5568" : "#8E99AD";
  const rawAccent = normalizeHex(pal.accent || sig?.primaryHex, isLight ? "#2563EB" : "#38BDF8");
  const accentHex =
    isLight && isHexLight(rawAccent)
      ? "#1D4ED8"
      : !isLight && !isHexLight(rawAccent) && rawAccent === "#000000"
      ? "#38BDF8"
      : rawAccent;
  const secondaryHex = normalizeHex(
    ctx.secondaryColor || sig?.secondaryHex,
    isLight ? "#0F172A" : "#A78BFA"
  );
  const accentInk = contrastInkOnHex(accentHex);

  const gridLine = isLight ? "rgba(15,23,42,0.08)" : "rgba(148,163,184,0.10)";
  const gridDot = isLight ? "rgba(15,23,42,0.22)" : "rgba(148,163,184,0.26)";
  const ruleSubtle = isLight ? "rgba(15,23,42,0.24)" : "rgba(226,232,240,0.22)";

  const displayFont = sig?.displayFont || ctx.displayFont || "Liberation-Sans-Narrow-Bold";
  const monoFont = sig?.monoFont || ctx.monoFont || "JetBrains-Mono-Bold";
  const bodyFont = sig?.bodyFont || ctx.bodyFont || "Liberation-Sans-Narrow";

  const artistName = (mvgText(ctx.artistName) || "INDEPENDENT ARTIST").toUpperCase();
  const releaseTitle = (mvgText(ctx.releaseTitle) || "NEW RELEASE").toUpperCase();
  const releaseType = (mvgText(ctx.releaseType) || "SINGLE").toUpperCase();
  const genre = (mvgText(ctx.genre) || "SOUND").toUpperCase();
  const rawDate = mvgText(ctx.releaseDate);
  const releaseDate = rawDate ? rawDate.toUpperCase() : "TBA";
  const headline = (mvgText(ctx.headline) || releaseTitle).toUpperCase();
  const subline = mvgText(ctx.subline) || `${artistName} · ${genre}`;
  const ctaText = (mvgText(ctx.ctaText) || "LISTEN NOW").toUpperCase();
  const realLyrics = mvgText(ctx.lyrics || "").trim();
  const songStory = mvgText(ctx.songStory || "").trim();

  const hasCover = hasUsableFile(ctx.coverPath);
  const hasPhoto = hasUsableFile(ctx.artistPhotoPath);
  const coverSrc = hasCover ? ctx.coverPath! : hasPhoto ? ctx.artistPhotoPath! : null;
  const photoSrc = hasPhoto ? ctx.artistPhotoPath! : hasCover ? ctx.coverPath! : null;

  const key = ctx.deliverableKey || "vb_dna_blueprint_hero";
  const seed = 132 + key.length * 11 + (ctx.versionNumber || 1);
  const dayMeta = resolveBlueprintDayTag(key);

  const plates: PlateBuildSpec[] = [];
  const prePlateMvg: string[] = [];
  const afterPlateMvg: Record<string, string[]> = {};
  const postPlateMvg: string[] = [];

  const pad = Math.round(Math.min(w, h) * 0.055);
  const rightEdge = w - pad;
  const bottomEdge = h - pad;
  const innerW = w - pad * 2;
  const headerH = Math.round(Math.max(42, h * 0.048));
  const contentTop = pad + headerH + 18;
  const footerH = 44;
  const safeBottom = bottomEdge - footerH - 14;
  const safeH = Math.max(160, safeBottom - contentTop);

  const pushPlate = (spec: PlateBuildSpec, after?: string[]) => {
    plates.push(spec);
    if (after && after.length > 0) afterPlateMvg[spec.id] = after;
  };

  // Architectural blueprint canvas & outer crop frame
  prePlateMvg.push(
    buildBlueprintGridMvg(w, h, Math.round(Math.max(36, Math.min(w, h) / 18)), gridLine, gridDot),
    `fill none stroke ${ruleSubtle} stroke-width 1.5 rectangle ${pad},${pad} ${rightEdge},${bottomEdge}`,
    buildCornerBracketsMvg(pad - 6, pad - 6, rightEdge + 6, bottomEdge + 6, 26, accentHex, 3),
    // Top schematic header rail
    `fill ${panelHex} stroke ${ruleSubtle} stroke-width 1.5 rectangle ${pad},${pad} ${rightEdge},${pad + headerH}`,
    `fill ${accentHex} stroke none rectangle ${pad},${pad} ${pad + 10},${pad + headerH}`,
    // Bottom schematic footer rail
    `fill ${panelHex} stroke ${ruleSubtle} stroke-width 1.5 rectangle ${pad},${bottomEdge - footerH} ${rightEdge},${bottomEdge}`
  );

  // Header typography
  postPlateMvg.push(
    `font ${monoFont} font-size 15 fill ${inkPrimary} stroke none text ${pad + 24},${pad + Math.round(headerH * 0.65)} '${mvgText(dayMeta.code)}'`,
    `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${rightEdge - Math.max(145, dayMeta.phase.length * 10 + 18)},${pad + Math.round(headerH * 0.65)} '${mvgText(dayMeta.phase)}'`
  );

  // Footer typography
  postPlateMvg.push(
    `fill ${accentHex} stroke none circle ${pad + 22},${bottomEdge - footerH / 2} ${pad + 27},${bottomEdge - footerH / 2}`,
    `font ${monoFont} font-size ${fitCondensedFontSize(`${artistName}  //  ${releaseType}  //  ${genre}`, Math.round(innerW * 0.60), 13, 10, monoFont)} fill ${inkMuted} stroke none text ${pad + 38},${bottomEdge - 16} '${artistName}  //  ${releaseType}  //  ${genre}'`,
    `font ${monoFont} font-size ${fitCondensedFontSize(ctaText, Math.round(innerW * 0.30), 13, 10, monoFont)} fill ${inkPrimary} stroke none text ${rightEdge - Math.min(Math.round(innerW * 0.32), Math.max(115, ctaText.length * 9 + 14))},${bottomEdge - 16} '${ctaText}'`
  );

  const drawFallbackTile = (x: number, y: number, bw: number, bh: number, label: string) => {
    prePlateMvg.push(
      `fill ${panelHex} stroke ${accentHex} stroke-width 2 rectangle ${x},${y} ${x + bw},${y + bh}`,
      buildOrbitalReticleMvg(
        Math.round(x + bw / 2),
        Math.round(y + bh / 2),
        Math.round(Math.min(bw, bh) * 0.34),
        accentHex,
        ruleSubtle
      )
    );
    const fs = fitCondensedFontSize(label, bw - 36, 46, 22);
    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize(label, bw - 44, fs, 14, displayFont)} fill ${inkPrimary} stroke none text ${Math.round(x + 22)},${Math.round(y + bh / 2 + fs * 0.34)} '${mvgText(label)}'`
    );
  };

  const isLyricSheet = key === "vb_lyric_blueprint_cut";
  const isSignalChain =
    key === "vb_studio_signal_chain" ||
    key === "vb_sonic_spec_sheet" ||
    key === "vb_credits_architecture";
  const isMotionFrame =
    key === "vb_spotify_canvas_hud" ||
    key === "vb_apple_spatial_vector" ||
    key === "vb_visualizer_oscilloscope" ||
    key === "vb_tiktok_kinetic_loop" ||
    key === "vb_youtube_waveform_banner";
  const isNowPlaying = key === "vb_now_playing_hud" || key === "vb_presave_schematic";
  const isRadarCountdown =
    key === "vb_radar_countdown_10" ||
    key === "vb_countdown_7_hud" ||
    key === "vb_eve_lock_poster";

  if (isLandscape) {
    // Bold widescreen vector blueprint (DSP Banner / YouTube Waveform Motion)
    const artSize = Math.round(Math.min(safeH - 24, innerW * 0.36));
    const ax = pad + 26;
    const ay = contentTop + Math.round((safeH - artSize) / 2);

    prePlateMvg.push(
      buildOrbitalReticleMvg(
        Math.round(ax + artSize / 2),
        Math.round(ay + artSize / 2),
        Math.round(artSize * 0.56),
        accentHex,
        ruleSubtle
      ),
      buildCornerBracketsMvg(ax - 8, ay - 8, ax + artSize + 8, ay + artSize + 8, 18, inkPrimary, 2)
    );

    if (coverSrc) {
      pushPlate({
        id: "vb_land_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: ax,
        y: ay,
        treatment: "full_color_grade",
        borderHex: accentHex,
        borderWidth: 3,
        shadowOffset: 0,
      });
    } else {
      drawFallbackTile(ax, ay, artSize, artSize, releaseTitle);
    }

    const tx = ax + artSize + 52;
    const tw = Math.max(220, rightEdge - tx - 22);
    const titleSize = fitCondensedFontSize(headline, tw, 68, 30);
    const lines = wrapWords(headline, 18, 2);
    lines.forEach((ln, idx) => {
      postPlateMvg.push(
        `font ${displayFont} font-size ${titleSize} fill ${idx === 0 ? inkPrimary : accentHex} stroke none text ${tx},${contentTop + titleSize + 20 + idx * (titleSize + 4)} '${ln}'`
      );
    });
    const waveY = contentTop + safeH - 64;
    prePlateMvg.push(
      `stroke ${ruleSubtle} stroke-width 1.5 line ${tx},${waveY} ${tx + tw},${waveY}`,
      buildWaveformBarsMvg(tx, waveY, tw, 36, 36, accentHex, hexToRgba(inkPrimary, 0.58), seed)
    );
    postPlateMvg.push(
      `font ${bodyFont} font-size ${fitCondensedFontSize(mvgText(subline).toUpperCase(), innerW - 60, 20, 13, bodyFont)} fill ${inkMuted} stroke none text ${tx},${contentTop + titleSize * lines.length + 58} '${mvgText(subline).toUpperCase()}'`,
      `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${tx},${bottomEdge - footerH - 22} 'RELEASE // ${releaseDate}'`
    );
  } else if (isLyricSheet) {
    // Drafted lyric sheet with side-rail coordinate ticks & accent cut block
    const artSize = Math.round(Math.min(200, innerW * 0.25));
    const ax = rightEdge - artSize - 26;
    const ay = contentTop + 18;
    if (coverSrc) {
      pushPlate({
        id: "vb_lyric_thumb",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: ax,
        y: ay,
        treatment: "duotone",
        borderHex: accentHex,
        borderWidth: 2,
        shadowOffset: 0,
      });
    } else {
      drawFallbackTile(ax, ay, artSize, artSize, releaseTitle);
    }

    const headW = Math.max(240, ax - pad - 44);
    const hSize = fitCondensedFontSize(headline, headW, 56, 28);
    postPlateMvg.push(
      `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${pad + 26},${contentTop + 34} 'TRANSCRIPT // LYRIC SPEC'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(headline, innerW - 56, hSize, 20, displayFont)} fill ${inkPrimary} stroke none text ${pad + 26},${contentTop + 48 + hSize} '${headline}'`
    );

    const lyricBody = realLyrics || `${releaseTitle}\n${artistName}\n${subline}`;
    const lyricLines = lyricBody
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, isTall ? 10 : 7);

    const listTop = Math.max(contentTop + 140, ay + artSize + 34);
    const rowH = Math.min(72, Math.floor((safeBottom - listTop - 36) / Math.max(1, lyricLines.length)));
    lyricLines.forEach((ln, idx) => {
      const y = listTop + idx * rowH;
      prePlateMvg.push(
        `stroke ${ruleSubtle} stroke-width 1 line ${pad + 26},${y + rowH - 8} ${rightEdge - 26},${y + rowH - 8}`
      );
      postPlateMvg.push(
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${pad + 26},${y + Math.round(rowH * 0.56)} '${String(idx + 1).padStart(2, "0")}'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(mvgText(ln).toUpperCase(), innerW - 108, Math.min(34, Math.max(20, rowH - 18)), 14, displayFont)} fill ${idx % 2 === 0 ? inkPrimary : shiftHex(inkPrimary, isLight ? 25 : -25)} stroke none text ${pad + 68},${y + Math.round(rowH * 0.6)} '${mvgText(ln).toUpperCase()}'`
      );
    });
  } else if (isSignalChain) {
    // Connected node schematic for Sonic Spec / Signal Chain / Credits
    const nodes = [
      { code: "01", label: "ARTIST", value: artistName },
      { code: "02", label: "RELEASE", value: `${releaseTitle} (${releaseType})` },
      { code: "03", label: "GENRE", value: genre },
      {
        code: "04",
        label: key === "vb_credits_architecture" ? "DATE" : "SIGNAL",
        value:
          key === "vb_credits_architecture"
            ? releaseDate
            : (songStory || subline).toUpperCase().slice(0, 32),
      },
    ];

    const hSize = fitCondensedFontSize(headline, innerW - 52, 62, 30);
    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize(headline, innerW - 56, hSize, 20, displayFont)} fill ${inkPrimary} stroke none text ${pad + 26},${contentTop + hSize + 8} '${headline}'`
    );

    const artSize = Math.round(Math.min(innerW * 0.34, safeH * 0.38));
    const ax = rightEdge - artSize - 26;
    const ay = contentTop + hSize + 36;
    if (photoSrc) {
      pushPlate({
        id: "vb_node_art",
        sourcePath: photoSrc,
        width: artSize,
        height: artSize,
        x: ax,
        y: ay,
        treatment: "full_color_grade",
        borderHex: accentHex,
        borderWidth: 3,
        shadowOffset: 0,
      });
    } else {
      drawFallbackTile(ax, ay, artSize, artSize, artistName);
    }
    prePlateMvg.push(
      buildCornerBracketsMvg(ax - 8, ay - 8, ax + artSize + 8, ay + artSize + 8, 16, secondaryHex, 2)
    );

    const colW = Math.max(220, ax - pad - 54);
    const nodeStartY = ay;
    const nodeGap = Math.max(82, Math.floor((safeBottom - nodeStartY - 30) / nodes.length));
    nodes.forEach((n, idx) => {
      const ny = nodeStartY + idx * nodeGap;
      prePlateMvg.push(
        `fill ${panelHex} stroke ${idx === 1 ? accentHex : ruleSubtle} stroke-width ${idx === 1 ? 2 : 1.5} rectangle ${pad + 26},${ny} ${pad + 26 + colW},${ny + nodeGap - 14}`,
        `fill ${accentHex} stroke none rectangle ${pad + 26},${ny} ${pad + 34},${ny + nodeGap - 14}`
      );
      if (idx < nodes.length - 1) {
        prePlateMvg.push(
          `stroke ${accentHex} stroke-width 2 line ${pad + 54},${ny + nodeGap - 14} ${pad + 54},${ny + nodeGap}`
        );
      }
      postPlateMvg.push(
        `font ${monoFont} font-size 12 fill ${accentHex} stroke none text ${pad + 48},${ny + 22} '${n.code} // ${n.label}'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(mvgText(n.value), innerW - 96, 24, 14, displayFont)} fill ${inkPrimary} stroke none text ${pad + 48},${ny + Math.min(nodeGap - 26, 52)} '${mvgText(n.value)}'`
      );
    });
  } else if (isRadarCountdown) {
    // Bold radar crosshair countdown poster
    const cx = Math.round(w / 2);
    const cy = contentTop + Math.round(safeH * 0.42);
    const radius = Math.round(Math.min(innerW * 0.42, safeH * 0.34));
    const artSize = Math.round(radius * 1.18);
    const ax = cx - Math.round(artSize / 2);
    const ay = cy - Math.round(artSize / 2);

    prePlateMvg.push(
      buildOrbitalReticleMvg(cx, cy, radius, accentHex, ruleSubtle),
      `fill none stroke ${hexToRgba(secondaryHex, 0.42)} stroke-width 1.5 circle ${cx},${cy} ${cx + Math.round(radius * 1.14)},${cy}`
    );

    if (coverSrc) {
      pushPlate({
        id: "vb_radar_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: ax,
        y: ay,
        treatment: "full_color_grade",
        borderHex: accentHex,
        borderWidth: 3,
        shadowOffset: 0,
      });
    } else {
      drawFallbackTile(ax, ay, artSize, artSize, releaseTitle);
    }

    const countdownCode =
      key === "vb_radar_countdown_10"
        ? "T-10"
        : key === "vb_countdown_7_hud"
        ? "T-05"
        : "T-01";
    const bigY = cy + radius + 34;
    const bandH = Math.max(92, Math.min(138, safeBottom - bigY));
    prePlateMvg.push(
      `fill ${accentHex} stroke none rectangle ${pad + 26},${bigY} ${rightEdge - 26},${bigY + bandH}`
    );
    postPlateMvg.push(
      `font ${displayFont} font-size ${Math.min(78, bandH - 22)} fill ${accentInk} stroke none text ${pad + 48},${bigY + Math.round(bandH * 0.72)} '${countdownCode}'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 260, 44, 18, displayFont)} fill ${accentInk} stroke none text ${pad + 220},${bigY + Math.round(bandH * 0.48)} '${releaseTitle}'`,
      `font ${monoFont} font-size ${fitCondensedFontSize(`${releaseDate}  //  ${ctaText}`, innerW - 260, 16, 11, monoFont)} fill ${accentInk} stroke none text ${pad + 220},${bigY + Math.round(bandH * 0.78)} '${releaseDate}  //  ${ctaText}'`
    );
  } else if (isNowPlaying) {
    // High-contrast Now Playing / Pre-Save HUD with live scrubber rail
    const artSize = Math.round(Math.min(innerW * 0.62, safeH * 0.56));
    const ax = Math.round((w - artSize) / 2);
    const ay = contentTop + 26;

    prePlateMvg.push(
      buildCornerBracketsMvg(ax - 14, ay - 14, ax + artSize + 14, ay + artSize + 14, 24, accentHex, 3),
      buildOrbitalReticleMvg(
        Math.round(ax + artSize / 2),
        Math.round(ay + artSize / 2),
        Math.round(artSize * 0.58),
        accentHex,
        ruleSubtle
      )
    );
    if (coverSrc) {
      pushPlate({
        id: "vb_hud_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: ax,
        y: ay,
        treatment: "full_color_grade",
        borderHex: inkPrimary,
        borderWidth: 3,
        shadowOffset: 0,
      });
    } else {
      drawFallbackTile(ax, ay, artSize, artSize, releaseTitle);
    }

    const panelY = ay + artSize + 36;
    const hSize = fitCondensedFontSize(headline, innerW - 76, 52, 26);
    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize(headline, innerW - 72, hSize, 18, displayFont)} fill ${inkPrimary} stroke none text ${pad + 34},${panelY + hSize} '${headline}'`,
      `font ${bodyFont} font-size ${fitCondensedFontSize(mvgText(subline).toUpperCase(), innerW - 72, 20, 13, bodyFont)} fill ${inkMuted} stroke none text ${pad + 34},${panelY + hSize + 30} '${mvgText(subline).toUpperCase()}'`
    );

    const railY = Math.min(safeBottom - 36, panelY + hSize + 68);
    const railX1 = pad + 34;
    const railX2 = rightEdge - 34;
    const railFill = Math.round(railX1 + (railX2 - railX1) * 0.58);
    prePlateMvg.push(
      `fill ${ruleSubtle} stroke none rectangle ${railX1},${railY} ${railX2},${railY + 6}`,
      `fill ${accentHex} stroke none rectangle ${railX1},${railY} ${railFill},${railY + 6}`,
      `fill ${inkPrimary} stroke ${accentHex} stroke-width 2 circle ${railFill},${railY + 3} ${railFill + 9},${railY + 3}`,
      buildWaveformBarsMvg(railX1, railY - 18, railX2 - railX1, 14, 34, accentHex, hexToRgba(inkPrimary, 0.38), seed)
    );
  } else {
    // Flagship Hero / Drop Day / Motion Canvas Blueprint poster
    const cx = Math.round(w / 2);
    const artSize = Math.round(Math.min(innerW - 110, safeH * (isTall ? 0.48 : 0.56)));
    const ax = Math.round(cx - artSize / 2);
    const ay = contentTop + (isTall ? 54 : 26);

    // Double orbital reticle + drafting crosshairs behind main artwork
    prePlateMvg.push(
      buildOrbitalReticleMvg(
        cx,
        Math.round(ay + artSize / 2),
        Math.round(artSize * 0.6),
        accentHex,
        ruleSubtle
      ),
      buildCornerBracketsMvg(ax - 12, ay - 12, ax + artSize + 12, ay + artSize + 12, 22, accentHex, 3)
    );

    if (coverSrc) {
      pushPlate({
        id: "vb_hero_cover",
        sourcePath: coverSrc,
        width: artSize,
        height: artSize,
        x: ax,
        y: ay,
        treatment: key === "vb_cover_grid_reveal" ? "duotone" : "full_color_grade",
        borderHex: isMotionFrame ? accentHex : inkPrimary,
        borderWidth: 3,
        shadowOffset: 0,
      });
    } else {
      drawFallbackTile(ax, ay, artSize, artSize, releaseTitle);
    }

    // Rule-of-thirds overlay ticks for cover geometry reveal / motion canvas
    if (key === "vb_cover_grid_reveal" || isMotionFrame) {
      afterPlateMvg["vb_hero_cover"] = [
        `stroke ${hexToRgba(accentHex, 0.55)} stroke-width 1.5 line ${ax + Math.round(artSize / 3)},${ay} ${ax + Math.round(artSize / 3)},${ay + artSize}`,
        `stroke ${hexToRgba(accentHex, 0.55)} stroke-width 1.5 line ${ax + Math.round((artSize * 2) / 3)},${ay} ${ax + Math.round((artSize * 2) / 3)},${ay + artSize}`,
        `stroke ${hexToRgba(accentHex, 0.55)} stroke-width 1.5 line ${ax},${ay + Math.round(artSize / 3)} ${ax + artSize},${ay + Math.round(artSize / 3)}`,
        `stroke ${hexToRgba(accentHex, 0.55)} stroke-width 1.5 line ${ax},${ay + Math.round((artSize * 2) / 3)} ${ax + artSize},${ay + Math.round((artSize * 2) / 3)}`,
      ];
    }

    const stripY = ay + artSize + 36;
    const hSize = fitCondensedFontSize(headline, innerW - 60, isTall ? 72 : 60, 28);
    const hLines = wrapWords(headline, isTall ? 15 : 18, 2);
    hLines.forEach((ln, idx) => {
      postPlateMvg.push(
        `font ${displayFont} font-size ${hSize} fill ${idx === 0 ? inkPrimary : accentHex} stroke none text ${pad + 28},${stripY + hSize + idx * (hSize + 2)} '${ln}'`
      );
    });

    const waveY = Math.min(safeBottom - 26, stripY + hLines.length * (hSize + 2) + 52);
    if (waveY > stripY + hLines.length * (hSize + 2) + 18) {
      prePlateMvg.push(
        buildWaveformBarsMvg(pad + 28, waveY, innerW - 56, isMotionFrame ? 28 : 18, 34, accentHex, hexToRgba(inkPrimary, 0.45), seed)
      );
    }

    const subY = Math.min(safeBottom - 8, waveY + 34);
    if (subY <= safeBottom + 4) {
      postPlateMvg.push(
        `font ${monoFont} font-size ${fitCondensedFontSize(`${mvgText(subline).toUpperCase()}  //  ${releaseDate}`, innerW - 56, 14, 10, monoFont)} fill ${inkMuted} stroke none text ${pad + 28},${subY} '${mvgText(subline).toUpperCase()}  //  ${releaseDate}'`
      );
    }
    if (safeBottom - subY >= 42) {
      const telY = safeBottom - 16;
      const specBar = `${releaseType}  ·  ${genre}  ·  ${ctaText}`;
      postPlateMvg.push(
        `fill none stroke ${ruleSubtle} stroke-width 1 line ${pad + 28},${telY - 24} ${rightEdge - 28},${telY - 24}`,
        `font ${monoFont} font-size ${fitCondensedFontSize(specBar, innerW - 56, 13, 10, monoFont)} fill ${accentHex} stroke none text ${pad + 28},${telY} '${specBar}'`
      );
    }
  }

  return {
    w,
    h,
    bgHex,
    primaryHex: accentHex,
    accentHex: secondaryHex,
    isLight,
    motif: "swiss_crossgrid",
    seed,
    spot1: [0.22, 0.18],
    spot2: [0.82, 0.84],
    plates,
    prePlateMvg,
    afterPlateMvg,
    postPlateMvg,
  };
}
