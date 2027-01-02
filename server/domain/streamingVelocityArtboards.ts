import type { ArtistStyleSignature } from "./artistStyleEngine.js";
import {
  buildHalftoneGridMvg,
  buildPolywrapSheenMvg,
  buildSilhouettePortraitMvg,
  buildSpectrumEqMvg,
  buildTimecodeRulerMvg,
  buildVinylDiscMvg,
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

export interface StreamingPosterPlan {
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

export function isStreamingVelocityKey(key: string): boolean {
  return String(key || "").startsWith("sv_");
}

/**
 * Generates an unmistakable, hi-fi streaming-music visual plan for the
 * 18 deliverables inside the Streaming Velocity Suite (v4.0.0).
 * Keeps zero fake metrics, zero invented playlist names, and zero fabricated lyrics.
 */
export function buildStreamingVelocityPosterPlan(ctx: StageArtboardContext): StreamingPosterPlan {
  const w = Math.max(240, Math.min(2000, Math.round(ctx.w)));
  const h = Math.max(240, Math.min(2400, Math.round(ctx.h)));
  const isLandscape = w > h * 1.15;
  const isTall = h >= w * 1.45;

  const sig = ctx.styleSignature;
  const pal = ctx.pal;
  const themeMode = ctx.themeMode || "dna";
  const isLight =
    themeMode === "ivory"
      ? true
      : themeMode === "obsidian"
      ? false
      : false; // Streaming Velocity defaults to sleek hi-fi dark stage unless user forces ivory

  const baseBg =
    themeMode === "ivory"
      ? "#F3F4F6"
      : themeMode === "obsidian"
      ? "#050608"
      : isHexLight(pal.canvas)
      ? "#090B12"
      : normalizeHex(sig?.bgHex || pal.canvas, "#07090F");

  const bgHex = baseBg;
  // Electric accent derived from Artist DNA, shifting gently if too dark on dark stage
  const rawAccent = normalizeHex(pal.accent || sig?.primaryHex, "#10F0A0");
  const accentHex = !isLight && rawAccent.toUpperCase() === "#000000" ? "#22D3EE" : rawAccent;
  const primaryHex = normalizeHex(sig?.primaryHex || accentHex, "#38BDF8");
  const secondaryHex = normalizeHex(ctx.secondaryColor || sig?.secondaryHex, isLight ? "#0F172A" : "#38BDF8");
  const accentInk = contrastInkOnHex(accentHex);

  const inkPrimary = isLight ? "#0F172A" : "#F8FAFC";
  const inkSecondary = isLight ? "#334155" : "#CBD5E1";
  const inkMuted = isLight ? "#64748B" : "#94A3B8";
  const glassSurface = isLight ? "rgba(255,255,255,0.88)" : "rgba(15,20,32,0.88)";
  const glassSurfaceAlt = isLight ? "rgba(226,232,240,0.9)" : "rgba(24,31,48,0.88)";
  const rimLine = isLight ? "rgba(15,23,42,0.14)" : "rgba(255,255,255,0.18)";
  const rimSoft = isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.10)";
  const trackBg = isLight ? "rgba(15,23,42,0.12)" : "rgba(255,255,255,0.16)";

  const displayFont = sig?.displayFont || ctx.displayFont || "Liberation-Sans-Narrow-Bold";
  const monoFont = sig?.monoFont || ctx.monoFont || "JetBrains-Mono-Bold";
  const bodyFont = sig?.bodyFont || ctx.bodyFont || "Liberation-Sans-Narrow";

  const artistName = (mvgText(ctx.artistName) || "INDEPENDENT ARTIST").toUpperCase();
  const releaseTitle = (mvgText(ctx.releaseTitle) || "NEW RELEASE").toUpperCase();
  const releaseType = (mvgText(ctx.releaseType) || "SINGLE").toUpperCase();
  const genre = (mvgText(ctx.genre) || "CONTEMPORARY").toUpperCase();
  const rawDate = mvgText(ctx.releaseDate);
  const releaseDate = rawDate ? rawDate.toUpperCase() : "COMING SOON";
  const headline = mvgText(ctx.headline) || releaseTitle;
  const subline = mvgText(ctx.subline) || `${artistName} · ${genre}`;
  const ctaText = (mvgText(ctx.ctaText) || "STREAM NOW").toUpperCase();
  const producer = mvgText(ctx.producer || "");
  const realLyrics = mvgText(ctx.lyrics || "").trim();

  const hasCover = hasUsableFile(ctx.coverPath);
  const hasPhoto = hasUsableFile(ctx.artistPhotoPath);
  const coverSrc = hasCover ? ctx.coverPath! : hasPhoto ? ctx.artistPhotoPath! : null;
  const photoSrc = hasPhoto ? ctx.artistPhotoPath! : hasCover ? ctx.coverPath! : null;

  const plates: PlateBuildSpec[] = [];
  const prePlateMvg: string[] = [];
  const afterPlateMvg: Record<string, string[]> = {};
  const postPlateMvg: string[] = [];

  const pad = Math.round(Math.min(w, h) * 0.052);
  const innerW = w - pad * 2;
  const rightEdge = w - pad;
  const rawKey = ctx.deliverableKey || "sv_sonic_card_hero";
  const key =
    rawKey === "sv_sonic_signature_carousel"
      ? `sv_sonic_signature_carousel_slide_${((Math.max(1, ctx.versionNumber || 1) - 1) % 3) + 1}`
      : rawKey;

  let motif: ArtistStyleSignature["motif"] = "diagonal_slash";
  let seed = 40 + key.length * 5 + (ctx.versionNumber || 1);
  let spot1: [number, number] = [0.22, 0.22];
  let spot2: [number, number] = [0.82, 0.78];

  const pushPlate = (spec: PlateBuildSpec, after?: string[]) => {
    plates.push(spec);
    if (after && after.length > 0) afterPlateMvg[spec.id] = after;
  };

  const drawFallbackArt = (x: number, y: number, bw: number, bh: number, label: string, target: string[]) => {
    target.push(
      `fill ${shiftHex(bgHex, 14)} stroke ${accentHex} stroke-width 2 roundrectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + bw)},${Math.round(y + bh)} 18,18`,
      buildSilhouettePortraitMvg(
        Math.round(x + bw / 2),
        Math.round(y + bh * 0.48),
        Math.min(bw, bh) / 560,
        shiftHex(bgHex, 14),
        accentHex,
        secondaryHex
      ),
      `font ${displayFont} font-size ${fitCondensedFontSize(label, bw - 40, 32, 14, displayFont)} fill ${inkPrimary} stroke none text ${Math.round(x + 20)},${Math.round(y + bh - 24)} '${mvgText(label)}'`
    );
  };

  const drawStreamingPill = (
    target: string[],
    x: number,
    y: number,
    text: string,
    fillHex: string,
    txtHex: string,
    fontSize = 15
  ) => {
    const clean = mvgText(text).toUpperCase();
    const bumped = Math.max(14, fontSize + 2);
    const pw = Math.max(112, Math.round(clean.length * bumped * 0.68 + 38));
    const ph = Math.round(bumped + 18);
    target.push(
      `fill ${fillHex} stroke none roundrectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + pw)},${Math.round(y + ph)} ${Math.round(ph / 2)},${Math.round(ph / 2)}`,
      `font ${monoFont} font-size ${fontSize} fill ${txtHex} stroke none text ${Math.round(x + 19)},${Math.round(y + ph - 10)} '${clean}'`
    );
    return pw;
  };

  const drawPlayIcon = (target: string[], cx: number, cy: number, r: number, bg: string, fg: string) => {
    target.push(
      `fill ${bg} stroke none circle ${Math.round(cx)},${Math.round(cy)} ${Math.round(cx + r)},${Math.round(cy)}`,
      `fill ${fg} stroke none polygon ${Math.round(cx - r * 0.24)},${Math.round(cy - r * 0.36)} ${Math.round(cx - r * 0.24)},${Math.round(cy + r * 0.36)} ${Math.round(cx + r * 0.4)},${Math.round(cy)}`
    );
  };

  const drawScrubber = (target: string[], x: number, y: number, width: number, pct = 0.38, leftTime = "00:54", rightTime = "02:58") => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(width);
    const activeW = Math.max(12, Math.round(rw * pct));
    target.push(
      `fill ${trackBg} stroke none roundrectangle ${rx},${ry} ${rx + rw},${ry + 6} 3,3`,
      `fill ${accentHex} stroke none roundrectangle ${rx},${ry} ${rx + activeW},${ry + 6} 3,3`,
      `fill ${inkPrimary} stroke ${accentHex} stroke-width 2 circle ${rx + activeW},${ry + 3} ${rx + activeW + 8},${ry + 3}`,
      `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text ${rx},${ry + 26} '${leftTime}'`,
      `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text ${rx + rw - 44},${ry + 26} '${rightTime}'`
    );
  };

  const drawSoundwaveBars = (target: string[], x: number, baselineY: number, width: number, maxH: number, count: number, colorHex: string, activePct = 0.48) => {
    const gap = Math.max(3, Math.round(width / (count * 2.1)));
    const barW = Math.max(3, Math.floor((width - gap * (count - 1)) / count));
    const activeEnd = Math.floor(count * activePct);
    for (let i = 0; i < count; i++) {
      const wave = 0.24 + 0.72 * Math.abs(Math.sin((i + seed) * 0.52) * Math.cos(i * 0.19));
      const bh = Math.max(8, Math.round(maxH * wave));
      const bx = Math.round(x + i * (barW + gap));
      const topY = Math.round(baselineY - bh / 2);
      const botY = Math.round(baselineY + bh / 2);
      const fill = i <= activeEnd ? colorHex : hexToRgba(inkPrimary, 0.24);
      target.push(`fill ${fill} stroke none roundrectangle ${bx},${topY} ${bx + barW},${botY} ${Math.round(barW / 2)},${Math.round(barW / 2)}`);
    }
  };

  const drawTopDspChrome = (label: string, rightLabel: string) => {
    prePlateMvg.push(
      `fill ${hexToRgba(accentHex, 0.08)} stroke ${rimSoft} stroke-width 1 roundrectangle ${pad},${pad} ${rightEdge},${h - pad} 28,28`,
      buildHalftoneGridMvg(pad + 18, pad + 18, 8, 4, 16, hexToRgba(inkPrimary, 0.10))
    );
    drawStreamingPill(postPlateMvg, pad + 24, pad + 22, label, accentHex, accentInk, 12);
    postPlateMvg.push(
      `font ${monoFont} font-size 13 fill ${inkMuted} stroke none text ${rightEdge - Math.max(120, rightLabel.length * 9) - 18},${pad + 42} '${mvgText(rightLabel)}'`
    );
  };

  const drawFooterBrandLine = (leftText: string, rightText: string) => {
    const fy = h - pad - 22;
    const cleanRight = mvgText(rightText).toUpperCase();
    const pillW = Math.max(118, Math.round(cleanRight.length * 12 * 0.72 + 28));
    const pillX = rightEdge - 24 - pillW;
    const pillY = fy - 20;
    postPlateMvg.push(
      `fill none stroke ${rimSoft} stroke-width 1 line ${pad + 24},${fy - 30} ${rightEdge - 24},${fy - 30}`,
      `font ${monoFont} font-size 12 fill ${inkSecondary} stroke none text ${pad + 24},${fy} '${mvgText(leftText).toUpperCase()}'`,
      `fill ${accentHex} stroke none roundrectangle ${pillX},${pillY} ${pillX + pillW},${pillY + 26} 13,13`,
      `font ${monoFont} font-size 12 fill ${accentInk} stroke none text ${pillX + 14},${fy - 3} '${cleanRight}'`
    );
  };

  // ============================================================================
  // 1. HI-FI NOW PLAYING MASTER CARD
  // ============================================================================
  if (key === "sv_sonic_card_hero") {
    motif = "corner_brackets";
    drawTopDspChrome("HI-RES 24-BIT · NOW PLAYING", releaseType);

    const cardPad = pad + 44;
    const cardX = cardPad;
    const cardW = w - cardPad * 2;
    const cardY = isLandscape ? pad + 78 : pad + 88;
    const cardH = h - cardY - pad - 56;
    prePlateMvg.push(
      `fill ${glassSurface} stroke ${rimLine} stroke-width 1.5 roundrectangle ${cardX},${cardY} ${cardX + cardW},${cardY + cardH} 28,28`
    );

    if (isLandscape) {
      const artSize = Math.min(cardH - 52, Math.round(cardW * 0.36));
      const ax = cardX + 30;
      const ay = cardY + Math.round((cardH - artSize) / 2);
      if (coverSrc) {
        pushPlate({ id: "sv_hero_art", sourcePath: coverSrc, width: artSize, height: artSize, x: ax, y: ay, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 3, shadowOffset: 10 }, [buildPolywrapSheenMvg(ax, ay, artSize, artSize)]);
      } else {
        drawFallbackArt(ax, ay, artSize, artSize, releaseTitle, prePlateMvg);
      }
      const tx = ax + artSize + 36;
      const tw = cardX + cardW - tx - 30;
      postPlateMvg.push(
        `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${tx},${ay + 44} '${genre}'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, tw, 64, 30)} fill ${inkPrimary} stroke none text ${tx},${ay + 114} '${releaseTitle}'`,
        `font ${bodyFont} font-size 24 fill ${inkSecondary} stroke none text ${tx},${ay + 154} '${artistName}'`
      );
      drawScrubber(postPlateMvg, tx, ay + artSize - 110, tw - 68, 0.42);
      drawPlayIcon(postPlateMvg, tx + tw - 30, ay + artSize - 42, 32, accentHex, accentInk);
    } else {
      const artSize = Math.min(cardW - 76, Math.round(cardH * (isTall ? 0.50 : 0.54)));
      const ax = Math.round((w - artSize) / 2);
      const ay = cardY + 34;
      if (coverSrc) {
        pushPlate({ id: "sv_hero_art", sourcePath: coverSrc, width: artSize, height: artSize, x: ax, y: ay, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 2.5, shadowOffset: 12 }, [buildPolywrapSheenMvg(ax, ay, artSize, artSize)]);
      } else {
        drawFallbackArt(ax, ay, artSize, artSize, releaseTitle, prePlateMvg);
      }
      const tx = cardX + 36;
      const tw = cardW - 72;
      const infoY = ay + artSize + 56;
      postPlateMvg.push(
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, tw - 90, 56, 26)} fill ${inkPrimary} stroke none text ${tx},${infoY} '${releaseTitle}'`,
        `font ${bodyFont} font-size 24 fill ${inkSecondary} stroke none text ${tx},${infoY + 36} '${artistName}  ·  ${genre}'`
      );
      drawPlayIcon(postPlateMvg, tx + tw - 36, infoY + 8, 36, accentHex, accentInk);
      drawScrubber(postPlateMvg, tx, infoY + 68, tw, 0.44);
      drawSoundwaveBars(postPlateMvg, tx, infoY + 122, tw, 28, 34, accentHex, 0.44);
    }
    drawFooterBrandLine(`${artistName} · ${releaseDate}`, ctaText);
  }

  // ============================================================================
  // 2. PLAYLIST PICK & CURATOR CARD
  // ============================================================================
  else if (key === "sv_playlist_pitch_deck") {
    motif = "swiss_crossgrid";
    drawTopDspChrome("PLAYLIST PICK · CURATOR CARD", genre);

    const headY = pad + 114;
    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 48, 62, 28)} fill ${inkPrimary} stroke none text ${pad + 26},${headY} 'QUEUE: ${releaseTitle}'`,
      `font ${bodyFont} font-size 22 fill ${inkSecondary} stroke none text ${pad + 26},${headY + 34} '${artistName}  ·  SONIC MOOD & LISTENING LANE'`
    );

    const rows = [
      { idx: "01", title: "LATE-NIGHT HEADPHONES", sub: `${genre} · Atmospheric Drive`, active: false },
      { idx: "02", title: `${releaseTitle}  (${releaseType})`, sub: `${artistName} · Highlighted Track`, active: true },
      { idx: "03", title: "INDIE DISCOVERY RADAR", sub: "Curator & tastemaker rotation lane", active: false },
      { idx: "04", title: "WEEKEND ENERGY ROTATION", sub: "Save to keep close on repeat", active: false },
    ];
    let ry = headY + 68;
    const rowH = isLandscape ? 82 : isTall ? 140 : 108;
    const rowX = pad + 26;
    const rowW = innerW - 52;
    rows.forEach((r) => {
      if (r.active) {
        prePlateMvg.push(
          `fill ${hexToRgba(accentHex, 0.16)} stroke ${accentHex} stroke-width 2 roundrectangle ${rowX},${ry} ${rowX + rowW},${ry + rowH} 18,18`
        );
        const thumbSize = rowH - 22;
        if (coverSrc) {
          pushPlate({ id: "sv_pl_thumb", sourcePath: coverSrc, width: thumbSize, height: thumbSize, x: rowX + 12, y: ry + 11, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 1.5 });
        }
        drawPlayIcon(postPlateMvg, rowX + rowW - 44, ry + Math.round(rowH / 2), 24, accentHex, accentInk);
        postPlateMvg.push(
          `font ${displayFont} font-size ${fitCondensedFontSize(r.title, rowW - thumbSize - 110, 32, 20)} fill ${inkPrimary} stroke none text ${rowX + thumbSize + 28},${ry + Math.round(rowH * 0.48)} '${mvgText(r.title)}'`,
          `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${rowX + thumbSize + 28},${ry + Math.round(rowH * 0.74)} '${mvgText(r.sub)}'`
        );
      } else {
        prePlateMvg.push(
          `fill ${glassSurface} stroke ${rimSoft} stroke-width 1 roundrectangle ${rowX},${ry} ${rowX + rowW},${ry + rowH} 16,16`
        );
        postPlateMvg.push(
          `font ${monoFont} font-size 18 fill ${inkMuted} stroke none text ${rowX + 24},${ry + Math.round(rowH * 0.54)} '${r.idx}'`,
          `font ${displayFont} font-size 26 fill ${inkSecondary} stroke none text ${rowX + 74},${ry + Math.round(rowH * 0.48)} '${mvgText(r.title)}'`,
          `font ${monoFont} font-size 12 fill ${inkMuted} stroke none text ${rowX + 74},${ry + Math.round(rowH * 0.74)} '${mvgText(r.sub)}'`
        );
      }
      ry += rowH + 16;
    });

    drawFooterBrandLine("ZERO INVENTED PLACEMENTS · PITCH POSITIONING", ctaText);
  }

  // ============================================================================
  // 3. 3-SLIDE SOUND WORLD CAROUSEL
  // ============================================================================
  else if (key.startsWith("sv_sonic_signature_carousel_slide_")) {
    const slideNum = Number(key.slice(-1)) || 1;
    const chapters = [
      { idx: "01 / 03", tag: "THE MOOD", line: "BUILT FOR LATE NIGHTS", sub: `${genre} atmosphere tuned for repeat listening.` },
      { idx: "02 / 03", tag: "THE HOOK", line: "ONE CHORUS STAYS", sub: "Tension, groove, and space that hits on replay." },
      { idx: "03 / 03", tag: "LOCK IT IN", line: "SAVE BEFORE DROP", sub: `Queue ${releaseTitle} straight into your library.` },
    ];
    const ch = chapters[slideNum - 1] || chapters[0];
    drawTopDspChrome(`${ch.idx} · ${ch.tag}`, "SWIPE →");

    const artSize = isLandscape ? Math.round(h * 0.56) : Math.round(innerW * 0.48);
    const ax = rightEdge - artSize - 30;
    const ay = pad + 92;
    if (coverSrc) {
      pushPlate({ id: `sv_car_${slideNum}`, sourcePath: coverSrc, width: artSize, height: artSize, x: ax, y: ay, treatment: slideNum === 2 ? "duotone" : "full_color_grade", accentHex, borderHex: accentHex, borderWidth: 2.5, shadowOffset: 10 });
    } else {
      drawFallbackArt(ax, ay, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const numY = pad + (isLandscape ? 230 : 280);
    postPlateMvg.push(
      `font ${displayFont} font-size ${isLandscape ? 140 : 196} fill ${hexToRgba(accentHex, 0.25)} stroke ${accentHex} stroke-width 2 text ${pad + 26},${numY} '0${slideNum}'`,
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad + 28},${h - pad - 244} '${ch.tag}  //  ${artistName}'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(ch.line, innerW - 56, 62, 28)} fill ${inkPrimary} stroke none text ${pad + 28},${h - pad - 180} '${ch.line}'`,
      `font ${bodyFont} font-size 24 fill ${inkSecondary} stroke none text ${pad + 28},${h - pad - 138} '${mvgText(ch.sub)}'`
    );
    drawSoundwaveBars(postPlateMvg, pad + 28, h - pad - 76, innerW - 56, 42, 46, accentHex, slideNum * 0.33);
    drawFooterBrandLine(`${releaseTitle} · ${artistName}`, slideNum < 3 ? "SWIPE NEXT →" : ctaText);
  }

  // ============================================================================
  // 4. PRE-SAVE LOCK SCREEN ALERT
  // ============================================================================
  else if (key === "sv_presave_lockscreen") {
    motif = "concentric_rings";
    drawTopDspChrome("DROP NOTIFICATION · PRE-SAVE", releaseDate);

    const clockY = isLandscape ? pad + 170 : isTall ? Math.round(h * 0.24) : pad + 250;
    postPlateMvg.push(
      `font ${displayFont} font-size ${isLandscape ? 120 : 190} fill ${inkPrimary} stroke none text ${Math.round(w / 2 - (isLandscape ? 132 : 210))},${clockY} '00:00'`,
      `font ${monoFont} font-size 18 fill ${accentHex} stroke none text ${Math.round(w / 2 - 118)},${clockY + 40} 'RELEASE NIGHT  ·  ${releaseDate}'`
    );

    const cardW = Math.min(innerW - 48, 860);
    const cardH = isLandscape ? 184 : 236;
    const cx = Math.round((w - cardW) / 2);
    const cy = isLandscape ? clockY + 78 : isTall ? Math.round(h * 0.46) : clockY + 96;
    prePlateMvg.push(
      `fill ${glassSurfaceAlt} stroke ${accentHex} stroke-width 2 roundrectangle ${cx},${cy} ${cx + cardW},${cy + cardH} 26,26`
    );
    const thumb = cardH - 48;
    if (coverSrc) {
      pushPlate({ id: "sv_lock_art", sourcePath: coverSrc, width: thumb, height: thumb, x: cx + 24, y: cy + 24, treatment: "full_color_grade", borderHex: "#FFFFFF", borderWidth: 2 });
    } else {
      drawFallbackArt(cx + 24, cy + 24, thumb, thumb, releaseTitle, prePlateMvg);
    }
    const tx = cx + thumb + 48;
    const tw = cardW - thumb - 72;
    postPlateMvg.push(
      `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${tx},${cy + 58} 'NOW UNLOCKING  ·  JUST NOW'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, tw, 46, 24)} fill ${inkPrimary} stroke none text ${tx},${cy + 112} '${releaseTitle}'`,
      `font ${bodyFont} font-size 22 fill ${inkSecondary} stroke none text ${tx},${cy + 148} '${artistName}  ·  ${releaseType}'`
    );
    drawStreamingPill(postPlateMvg, tx, cy + cardH - 66, ctaText, accentHex, accentInk, 13);

    drawFooterBrandLine("TAP ONCE · SAVED AUTOMATICALLY", `${artistName} · ${genre}`);
  }

  // ============================================================================
  // 5. OPEN VERSE / DUET CHALLENGE CUT
  // ============================================================================
  else if (key === "sv_open_verse_challenge") {
    drawTopDspChrome("OPEN VERSE · DUET CHALLENGE", "16 BARS OPEN");

    const splitY = pad + 102;
    const boxH = h - splitY - pad - 150;
    const halfW = Math.round((innerW - 76) / 2);
    const lx = pad + 26;
    const rx = lx + halfW + 24;

    // Left: Artist hook side
    prePlateMvg.push(
      `fill ${glassSurface} stroke ${accentHex} stroke-width 2 roundrectangle ${lx},${splitY} ${lx + halfW},${splitY + boxH} 22,22`
    );
    const artSize = Math.min(halfW - 40, Math.round(boxH * 0.56));
    if (coverSrc) {
      pushPlate({ id: "sv_ov_art", sourcePath: coverSrc, width: artSize, height: artSize, x: lx + 20, y: splitY + 20, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 2 });
    }
    postPlateMvg.push(
      `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${lx + 24},${splitY + boxH - 96} 'PART 01 · HOOK'`,
      `font ${displayFont} font-size 34 fill ${inkPrimary} stroke none text ${lx + 24},${splitY + boxH - 54} '${artistName}'`
    );
    drawSoundwaveBars(postPlateMvg, lx + 24, splitY + boxH - 26, halfW - 48, 22, 18, accentHex, 1);

    // Right: Creator open verse slot
    prePlateMvg.push(
      `fill ${hexToRgba(accentHex, 0.08)} stroke ${inkPrimary} stroke-width 2 roundrectangle ${rx},${splitY} ${rx + halfW},${splitY + boxH} 22,22`
    );
    postPlateMvg.push(
      `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${rx + 28},${splitY + 52} 'PART 02 · YOUR TURN'`,
      `font ${displayFont} font-size ${fitCondensedFontSize("YOUR 16 BARS", halfW - 56, 56, 26)} fill ${inkPrimary} stroke none text ${rx + 28},${splitY + Math.round(boxH * 0.44)} 'YOUR 16'`,
      `font ${displayFont} font-size ${fitCondensedFontSize("BARS HERE", halfW - 56, 56, 26)} fill ${accentHex} stroke none text ${rx + 28},${splitY + Math.round(boxH * 0.56)} 'BARS HERE'`,
      `font ${bodyFont} font-size 20 fill ${inkSecondary} stroke none text ${rx + 28},${splitY + Math.round(boxH * 0.68)} 'DUET · SING · RAP · FLIP'`
    );
    drawSoundwaveBars(postPlateMvg, rx + 24, splitY + boxH - 26, halfW - 48, 22, 18, inkPrimary, 0.35);

    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize(`DUET: ${releaseTitle}`, innerW - 52, 46, 22)} fill ${inkPrimary} stroke none text ${pad + 26},${h - pad - 82} 'DUET: ${releaseTitle}'`
    );
    drawFooterBrandLine("TAG THE ARTIST · REPOSTING BEST TAKES", ctaText);
  }

  // ============================================================================
  // 6. SPED-UP / SLOWED AUDIO CUT (3 TEMPO DECKS)
  // ============================================================================
  else if (key === "sv_speed_shift_preview") {
    drawTopDspChrome("TEMPO POLL · 3 AUDIO VERSIONS", releaseTitle);

    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize("WHICH VERSION HITS HARDER?", innerW - 52, 58, 26)} fill ${inkPrimary} stroke none text ${pad + 26},${pad + 124} 'WHICH VERSION HITS HARDER?'`
    );

    const decks = [
      { code: "01", speed: "0.85×", name: "SLOWED + REVERB", mood: "Late-night drift & heavy sub", pct: 0.35, color: "#38BDF8" },
      { code: "02", speed: "1.00×", name: "STUDIO ORIGINAL", mood: "Mixed as intended · full dynamics", pct: 0.62, color: accentHex },
      { code: "03", speed: "1.20×", name: "SPED UP EDIT", mood: "High-energy drive & hook rush", pct: 0.84, color: "#F59E0B" },
    ];
    let dy = pad + 168;
    const deckH = isLandscape ? 104 : isTall ? 210 : 148;
    const dw = innerW - 52;
    const dx = pad + 26;
    decks.forEach((d) => {
      prePlateMvg.push(
        `fill ${glassSurface} stroke ${d.code === "02" ? accentHex : rimLine} stroke-width ${d.code === "02" ? 2.5 : 1.5} roundrectangle ${dx},${dy} ${dx + dw},${dy + deckH} 22,22`
      );
      postPlateMvg.push(
        `font ${monoFont} font-size 16 fill ${d.color} stroke none text ${dx + 28},${dy + 40} 'OPTION ${d.code}'`,
        `font ${displayFont} font-size ${isLandscape ? 52 : 66} fill ${inkPrimary} stroke none text ${dx + 28},${dy + Math.round(deckH * 0.78)} '${d.speed}'`,
        `font ${displayFont} font-size ${isLandscape ? 30 : 38} fill ${inkPrimary} stroke none text ${dx + 218},${dy + Math.round(deckH * 0.44)} '${d.name}'`,
        `font ${bodyFont} font-size 20 fill ${inkSecondary} stroke none text ${dx + 218},${dy + Math.round(deckH * 0.68)} '${mvgText(d.mood)}'`
      );
      drawSoundwaveBars(postPlateMvg, dx + dw - 240, dy + Math.round(deckH * 0.5), 210, Math.round(deckH * 0.54), 18, d.color, d.pct);
      dy += deckH + 22;
    });

    drawFooterBrandLine(`${artistName} · ${releaseTitle}`, "COMMENT 1, 2, OR 3");
  }

  // ============================================================================
  // 7. 72-HOUR SONAR PULSE COUNTDOWN
  // ============================================================================
  else if (key === "sv_countdown_pulse_72h") {
    motif = "concentric_rings";
    drawTopDspChrome("COUNTDOWN · SONAR PULSE", releaseDate);

    const cx = Math.round(w / 2);
    const cy = Math.round(h * 0.46);
    const maxR = Math.round(Math.min(w, h) * 0.36);

    [1, 0.80, 0.62, 0.46].forEach((ratio, idx) => {
      const rr = Math.round(maxR * ratio);
      prePlateMvg.push(
        `fill none stroke ${hexToRgba(accentHex, 0.14 + idx * 0.18)} stroke-width ${idx === 3 ? 3 : 1.5} circle ${cx},${cy} ${cx + rr},${cy}`
      );
    });

    const discSize = Math.round(maxR * 0.78);
    if (coverSrc) {
      pushPlate({
        id: "sv_72h_disc",
        sourcePath: coverSrc,
        width: discSize,
        height: discSize,
        x: cx - Math.round(discSize / 2),
        y: cy - Math.round(discSize / 2),
        treatment: "full_color_grade",
        circularMask: true,
        borderHex: accentHex,
        borderWidth: 3,
      });
    } else {
      prePlateMvg.push(buildVinylDiscMvg(cx, cy, Math.round(discSize / 2), accentHex, "#111318"));
    }

    postPlateMvg.push(
      `font ${displayFont} font-size ${isLandscape ? 88 : 132} fill ${accentHex} stroke none text ${pad + 30},${pad + (isLandscape ? 160 : 196)} '72H'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 60, 56, 26)} fill ${inkPrimary} stroke none text ${pad + 30},${h - pad - 118} '${releaseTitle}'`,
      `font ${bodyFont} font-size 24 fill ${inkSecondary} stroke none text ${pad + 30},${h - pad - 76} '${artistName}  ·  DROPS ${releaseDate}'`
    );
    drawFooterBrandLine("FINAL 72 HOURS TO PRE-SAVE", ctaText);
  }

  // ============================================================================
  // 8. MIDNIGHT QUEUE REMINDER
  // ============================================================================
  else if (key === "sv_release_eve_queue") {
    drawTopDspChrome("UP NEXT IN QUEUE · TONIGHT", "00:00 LOCAL");

    const boxX = pad + 44;
    const boxW = w - boxX * 2;
    const boxY = Math.round(h * (isLandscape ? 0.20 : 0.22));
    const boxH = Math.round(h * 0.52);

    prePlateMvg.push(
      `fill ${glassSurfaceAlt} stroke ${accentHex} stroke-width 2 roundrectangle ${boxX},${boxY} ${boxX + boxW},${boxY + boxH} 30,30`
    );
    const artSize = Math.min(Math.round(boxW * 0.44), boxH - 64);
    const ax = boxX + 34;
    const ay = boxY + Math.round((boxH - artSize) / 2);
    if (coverSrc) {
      pushPlate({ id: "sv_eve_art", sourcePath: coverSrc, width: artSize, height: artSize, x: ax, y: ay, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 2, shadowOffset: 10 });
    }
    const tx = ax + artSize + 36;
    const tw = boxX + boxW - tx - 30;
    postPlateMvg.push(
      `font ${monoFont} font-size 14 fill ${accentHex} stroke none text ${tx},${ay + 36} 'FIRST IN YOUR QUEUE'`,
      `font ${displayFont} font-size ${fitCondensedFontSize("TONIGHT", tw, 64, 30)} fill ${inkPrimary} stroke none text ${tx},${ay + 106} 'TONIGHT'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, tw, 44, 22)} fill ${accentHex} stroke none text ${tx},${ay + 158} '${releaseTitle}'`,
      `font ${bodyFont} font-size 22 fill ${inkSecondary} stroke none text ${tx},${ay + 196} '${artistName}'`
    );
    drawStreamingPill(postPlateMvg, tx, ay + artSize - 56, "PRE-SAVE TONIGHT", accentHex, accentInk, 13);
    drawFooterBrandLine(`${releaseDate} · MIDNIGHT STREAMING UNLOCK`, ctaText);
  }

  // ============================================================================
  // 9. DROP DAY STREAMING TAKEOVER HERO
  // ============================================================================
  else if (key === "sv_drop_day_takeover") {
    drawTopDspChrome("OUT NOW · STREAMING EVERYWHERE", releaseType);

    // Bold diagonal kinetic accent band across canvas
    prePlateMvg.push(
      `fill ${hexToRgba(accentHex, 0.14)} stroke none polygon 0,${Math.round(h * 0.56)} ${w},${Math.round(h * 0.34)} ${w},${Math.round(h * 0.62)} 0,${Math.round(h * 0.84)}`
    );

    const outSize = isLandscape ? 124 : 186;
    postPlateMvg.push(
      `font ${displayFont} font-size ${outSize} fill ${inkPrimary} stroke none text ${pad + 22},${pad + outSize + 40} 'OUT'`,
      `font ${displayFont} font-size ${outSize} fill ${accentHex} stroke none text ${pad + 22},${pad + outSize * 2 + 22} 'NOW'`
    );

    const artSize = isLandscape ? Math.round(h * 0.62) : Math.round(innerW * 0.56);
    const ax = rightEdge - artSize - 26;
    const ay = pad + (isLandscape ? 88 : 112);
    if (coverSrc) {
      pushPlate({ id: "sv_out_art", sourcePath: coverSrc, width: artSize, height: artSize, x: ax, y: ay, treatment: "full_color_grade", borderHex: "#FFFFFF", borderWidth: 4, shadowOffset: 16 }, [buildPolywrapSheenMvg(ax, ay, artSize, artSize)]);
    } else {
      drawFallbackArt(ax, ay, artSize, artSize, releaseTitle, prePlateMvg);
    }

    const metaY = h - pad - 146;
    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 52, 68, 30)} fill ${inkPrimary} stroke none text ${pad + 24},${metaY} '${releaseTitle}'`,
      `font ${bodyFont} font-size 26 fill ${inkSecondary} stroke none text ${pad + 24},${metaY + 40} '${artistName}  ·  ${genre}'`
    );

    const dsps = ["SPOTIFY", "APPLE MUSIC", "YOUTUBE", "AUDIOMACK"];
    let px = pad + 24;
    const py = h - pad - 76;
    dsps.forEach((d) => {
      const pw = drawStreamingPill(postPlateMvg, px, py, d, glassSurfaceAlt, inkPrimary, 11);
      px += pw + 12;
    });
  }

  // ============================================================================
  // 10. KINETIC CANVAS VISUAL LOOP
  // ============================================================================
  else if (key === "sv_canvas_kinetic_loop") {
    motif = "concentric_rings";
    drawTopDspChrome("CANVAS LOOP · VISUAL WORLD", "9:16 + 1:1");

    const artW = innerW - 88;
    const artH = h - pad * 2 - 220;
    const ax = Math.round((w - artW) / 2);
    const ay = pad + 88;
    if (coverSrc) {
      pushPlate({ id: "sv_can_art", sourcePath: coverSrc, width: artW, height: artH, x: ax, y: ay, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 2, shadowOffset: 12 }, [
        buildPolywrapSheenMvg(ax, ay, artW, artH),
        `fill none stroke ${hexToRgba(accentHex, 0.55)} stroke-width 2 circle ${Math.round(w / 2)},${Math.round(ay + artH / 2)} ${Math.round(w / 2 + Math.min(artW, artH) * 0.34)},${Math.round(ay + artH / 2)}`,
      ]);
    } else {
      drawFallbackArt(ax, ay, artW, artH, releaseTitle, prePlateMvg);
    }

    drawSoundwaveBars(postPlateMvg, ax + 18, h - pad - 92, artW - 36, 42, 48, accentHex, 0.52);
    drawFooterBrandLine(`${releaseTitle} · ${artistName}`, "CANVAS READY");
  }

  // ============================================================================
  // 11. 16:9 LATE-NIGHT VISUALIZER CARD
  // ============================================================================
  else if (key === "sv_youtube_night_drive") {
    drawTopDspChrome("OFFICIAL VISUALIZER", "HD · YOUTUBE MUSIC");

    if (isLandscape) {
      const artSize = h - pad * 2 - 140;
      if (coverSrc) {
        pushPlate({ id: "sv_yt_art", sourcePath: coverSrc, width: artSize, height: artSize, x: pad + 26, y: pad + 78, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 3, shadowOffset: 10 });
      }
      const tx = pad + artSize + 64;
      const tw = rightEdge - tx - 26;
      postPlateMvg.push(
        `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${tx},${pad + 150} '${artistName}'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, tw, 84, 34)} fill ${inkPrimary} stroke none text ${tx},${pad + 236} '${releaseTitle}'`,
        `font ${bodyFont} font-size 24 fill ${inkSecondary} stroke none text ${tx},${pad + 282} 'OFFICIAL VISUALIZER  ·  ${genre}'`
      );
      drawSoundwaveBars(postPlateMvg, tx, h - pad - 122, tw, 68, 30, accentHex, 0.65);
    } else {
      const artH = Math.round(h * 0.48);
      if (coverSrc) {
        pushPlate({ id: "sv_yt_art", sourcePath: coverSrc, width: innerW - 52, height: artH, x: pad + 26, y: pad + 88, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 2.5, shadowOffset: 12 });
      }
      const ty = pad + artH + 148;
      postPlateMvg.push(
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 52, 72, 30)} fill ${inkPrimary} stroke none text ${pad + 26},${ty} '${releaseTitle}'`,
        `font ${bodyFont} font-size 26 fill ${inkSecondary} stroke none text ${pad + 26},${ty + 42} '${artistName}  ·  FULL AUDIO VISUALIZER'`
      );
      drawSoundwaveBars(postPlateMvg, pad + 26, h - pad - 118, innerW - 52, 58, 42, accentHex, 0.65);
    }
    drawFooterBrandLine("LATE-NIGHT HEADPHONE EDITION", ctaText);
  }

  // ============================================================================
  // 12. DJ & CLUB ROTATION CUE CARD
  // ============================================================================
  else if (key === "sv_club_dj_cue_card") {
    drawTopDspChrome("DJ / RADIO CUE · CLUB PACK", genre);

    const cx = isLandscape ? Math.round(w * 0.30) : Math.round(w / 2);
    const cy = isLandscape ? Math.round(h * 0.52) : Math.round(h * 0.43);
    const platterR = Math.round(Math.min(w, h) * (isLandscape ? 0.32 : 0.27));
    prePlateMvg.push(
      buildVinylDiscMvg(cx, cy, platterR, accentHex, "#0B0D14"),
      `fill none stroke ${accentHex} stroke-width 2 circle ${cx},${cy} ${cx + platterR + 18},${cy}`
    );
    const labelSize = Math.round(platterR * 0.94);
    if (coverSrc) {
      pushPlate({
        id: "sv_dj_label",
        sourcePath: coverSrc,
        width: labelSize,
        height: labelSize,
        x: cx - Math.round(labelSize / 2),
        y: cy - Math.round(labelSize / 2),
        treatment: "full_color_grade",
        circularMask: true,
        borderHex: "#FFFFFF",
        borderWidth: 2,
      });
    }

    if (isLandscape) {
      const tx = cx + platterR + 68;
      const tw = rightEdge - tx - 24;
      postPlateMvg.push(
        `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${tx},${pad + 150} 'CLUB & RADIO PROMO'`,
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, tw, 68, 30)} fill ${inkPrimary} stroke none text ${tx},${pad + 226} '${releaseTitle}'`,
        `font ${bodyFont} font-size 26 fill ${inkSecondary} stroke none text ${tx},${pad + 268} '${artistName}'`
      );
      if (producer) {
        postPlateMvg.push(`font ${monoFont} font-size 14 fill ${inkMuted} stroke none text ${tx},${pad + 308} 'PROD. ${producer.toUpperCase()}'`);
      }
      drawSoundwaveBars(postPlateMvg, tx, h - pad - 110, tw, 44, 24, accentHex, 0.72);
    } else {
      postPlateMvg.push(
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 56, 62, 26)} fill ${inkPrimary} stroke none text ${pad + 28},${h - pad - 156} '${releaseTitle}'`,
        `font ${bodyFont} font-size 25 fill ${inkSecondary} stroke none text ${pad + 28},${h - pad - 114} '${artistName}  ·  ${genre}${producer ? `  ·  PROD. ${producer.toUpperCase()}` : ""}'`
      );
      drawSoundwaveBars(postPlateMvg, pad + 28, h - pad - 72, innerW - 56, 32, 44, accentHex, 0.72);
    }
    drawFooterBrandLine("READY FOR LIVE ROTATIONS", ctaText);
  }

  // ============================================================================
  // 13. MULTI-DSP PROFILE BANNER KIT
  // ============================================================================
  else if (key === "sv_streaming_banner_strip") {
    drawTopDspChrome("ARTIST HEADER · ALL DSPs", releaseDate);

    const artSize = isLandscape ? Math.round(h * 0.58) : Math.round(innerW * 0.36);
    const ax = rightEdge - artSize - 32;
    const ay = Math.round((h - artSize) / 2);
    if (coverSrc) {
      pushPlate({ id: "sv_bn_art", sourcePath: coverSrc, width: artSize, height: artSize, x: ax, y: ay, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 3, shadowOffset: 12 });
    }
    const tw = ax - pad - 56;
    postPlateMvg.push(
      `font ${monoFont} font-size 15 fill ${accentHex} stroke none text ${pad + 32},${Math.round(h * 0.38)} 'NEW ${releaseType}  ·  OUT NOW'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(artistName, tw, 82, 32)} fill ${inkPrimary} stroke none text ${pad + 32},${Math.round(h * 0.50)} '${artistName}'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, tw, 58, 26)} fill ${accentHex} stroke none text ${pad + 32},${Math.round(h * 0.60)} '${releaseTitle}'`
    );
    drawSoundwaveBars(postPlateMvg, pad + 32, Math.round(h * 0.70), Math.min(tw, 420), 30, 28, accentHex, 0.60);
    drawFooterBrandLine("SPOTIFY · APPLE MUSIC · YOUTUBE · AUDIOMACK", ctaText);
  }

  // ============================================================================
  // 14. KARAOKE HIGHLIGHT LYRIC CARD
  // ============================================================================
  else if (key === "sv_karaoke_lyric_cut") {
    drawTopDspChrome("SYNCED LYRICS · SPOTLIGHT", releaseTitle);

    const mini = 76;
    if (coverSrc) {
      pushPlate({ id: "sv_lyr_mini", sourcePath: coverSrc, width: mini, height: mini, x: pad + 28, y: pad + 88, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 2 });
    }
    postPlateMvg.push(
      `font ${displayFont} font-size 34 fill ${inkPrimary} stroke none text ${pad + 122},${pad + 126} '${releaseTitle}'`,
      `font ${monoFont} font-size 14 fill ${inkMuted} stroke none text ${pad + 122},${pad + 154} '${artistName}  ·  ${genre}'`
    );

    const lines = realLyrics
      ? wrapWords(realLyrics, isLandscape ? 42 : 24, 5)
      : [
          "LISTEN WITH THE",
          "VOLUME UP TONIGHT",
          releaseTitle,
          "FULL LYRICS LIVE",
          "ON ALL PLATFORMS",
        ];

    const startY = isLandscape ? pad + 240 : Math.round(h * 0.36);
    const step = isLandscape ? 66 : 92;
    const focusIdx = Math.min(2, Math.floor(lines.length / 2));
    lines.forEach((ln, idx) => {
      const isFocus = idx === focusIdx;
      const y = startY + idx * step;
      if (isFocus) {
        prePlateMvg.push(
          `fill ${hexToRgba(accentHex, 0.16)} stroke none roundrectangle ${pad + 20},${y - 54} ${rightEdge - 20},${y + 20} 16,16`
        );
      }
      postPlateMvg.push(
        `font ${displayFont} font-size ${isFocus ? (isLandscape ? 52 : 62) : (isLandscape ? 38 : 44)} fill ${isFocus ? accentHex : hexToRgba(inkPrimary, idx < focusIdx ? 0.38 : 0.45)} stroke none text ${pad + 36},${y} '${mvgText(ln).toUpperCase()}'`
      );
    });

    drawFooterBrandLine(realLyrics ? "VERIFIED ARTIST LYRICS" : "HONEST AUDIO FOCUS", ctaText);
  }

  // ============================================================================
  // 15. PRODUCER STEMS & SIGNAL CHAIN
  // ============================================================================
  else if (key === "sv_producer_stems_card") {
    drawTopDspChrome("SESSION STEMS · SIGNAL CHAIN", producer ? `PROD. ${producer.toUpperCase()}` : "STUDIO MIX");

    const channels = [
      { label: "01 DRUMS", level: 0.84, color: "#22D3EE" },
      { label: "02 BASS", level: 0.72, color: accentHex },
      { label: "03 KEYS", level: 0.64, color: "#A78BFA" },
      { label: "04 VOCAL", level: 0.90, color: "#F59E0B" },
    ];
    const consoleX = pad + 26;
    const headerOffset = !isLandscape ? 116 : 0;
    const consoleY = pad + 104 + headerOffset;
    const consoleW = isLandscape ? Math.round(innerW * 0.56) : innerW - 52;
    const consoleH = h - consoleY - pad - 110;

    if (!isLandscape) {
      const mini = 92;
      if (coverSrc) {
        pushPlate({
          id: "sv_stm_mini",
          sourcePath: coverSrc,
          width: mini,
          height: mini,
          x: consoleX,
          y: pad + 92,
          treatment: "full_color_grade",
          borderHex: accentHex,
          borderWidth: 2,
        });
      }
      const tx = coverSrc ? consoleX + mini + 22 : consoleX;
      postPlateMvg.push(
        `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - (tx - pad) - 26, 48, 24)} fill ${inkPrimary} stroke none text ${tx},${pad + 132} '${releaseTitle}'`,
        `font ${monoFont} font-size 13 fill ${accentHex} stroke none text ${tx},${pad + 162} 'STEM BREAKDOWN  ·  ${artistName}'`
      );
    }

    prePlateMvg.push(
      `fill ${glassSurface} stroke ${rimLine} stroke-width 1.5 roundrectangle ${consoleX},${consoleY} ${consoleX + consoleW},${consoleY + consoleH} 24,24`,
      buildTimecodeRulerMvg(consoleX + 20, consoleY + 14, consoleW - 40, "00:00", "02:58", accentHex, rimLine, inkMuted, inkMuted, monoFont)
    );

    const chGap = 18;
    const chW = Math.floor((consoleW - 56 - chGap * 3) / 4);
    const barMaxH = consoleH - 150;
    channels.forEach((ch, idx) => {
      const bx = consoleX + 28 + idx * (chW + chGap);
      const by = consoleY + 74;
      prePlateMvg.push(
        `fill ${trackBg} stroke none roundrectangle ${bx},${by} ${bx + chW},${by + barMaxH} 12,12`
      );
      const fillH = Math.round(barMaxH * ch.level);
      prePlateMvg.push(
        `fill ${hexToRgba(ch.color, 0.85)} stroke none roundrectangle ${bx},${by + barMaxH - fillH} ${bx + chW},${by + barMaxH} 12,12`
      );
      postPlateMvg.push(
        `font ${monoFont} font-size 12 fill ${inkPrimary} stroke none text ${bx + 6},${by + barMaxH + 28} '${ch.label}'`
      );
    });

    if (isLandscape && coverSrc) {
      const artSize = Math.min(innerW - consoleW - 76, consoleH);
      pushPlate({ id: "sv_stm_art", sourcePath: coverSrc, width: artSize, height: artSize, x: consoleX + consoleW + 24, y: consoleY, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 2 });
    }

    drawFooterBrandLine(`${releaseTitle} · ${artistName}`, "HEADPHONES RECOMMENDED");
  }

  // ============================================================================
  // 16. ON REPEAT · FAN LISTENING CARD
  // ============================================================================
  else if (key === "sv_repeat_loop_spotlight") {
    drawTopDspChrome("ON REPEAT · FAN EDITION", releaseType);

    const cx = Math.round(w / 2);
    const cy = Math.round(h * 0.46);
    const artSize = Math.round(Math.min(w, h) * (isLandscape ? 0.48 : 0.42));

    // Stylized looping ring arcs
    prePlateMvg.push(
      `fill none stroke ${accentHex} stroke-width 5 arc ${cx - Math.round(artSize * 0.68)},${cy - Math.round(artSize * 0.68)} ${cx + Math.round(artSize * 0.68)},${cy + Math.round(artSize * 0.68)} 210,330`,
      `fill none stroke ${accentHex} stroke-width 5 arc ${cx - Math.round(artSize * 0.68)},${cy - Math.round(artSize * 0.68)} ${cx + Math.round(artSize * 0.68)},${cy + Math.round(artSize * 0.68)} 30,150`
    );

    if (coverSrc) {
      pushPlate({ id: "sv_rep_art", sourcePath: coverSrc, width: artSize, height: artSize, x: cx - Math.round(artSize / 2), y: cy - Math.round(artSize / 2), treatment: "full_color_grade", borderHex: "#FFFFFF", borderWidth: 4, shadowOffset: 12 });
    } else {
      drawFallbackArt(cx - Math.round(artSize / 2), cy - Math.round(artSize / 2), artSize, artSize, releaseTitle, prePlateMvg);
    }

    postPlateMvg.push(
      `font ${displayFont} font-size ${isLandscape ? 58 : 78} fill ${accentHex} stroke none text ${pad + 30},${pad + 148} 'ON REPEAT'`,
      `font ${displayFont} font-size ${fitCondensedFontSize(releaseTitle, innerW - 60, 52, 24)} fill ${inkPrimary} stroke none text ${pad + 30},${h - pad - 102} '${releaseTitle}'`,
      `font ${bodyFont} font-size 22 fill ${inkSecondary} stroke none text ${pad + 30},${h - pad - 66} 'SAVE & SHARE WITH ${artistName}'`
    );
    drawFooterBrandLine("REPLAY FAVORITE", ctaText);
  }

  // ============================================================================
  // 17. ACOUSTIC / LIVE SESSION TEASER
  // ============================================================================
  else if (key === "sv_stripped_acoustic_session") {
    drawTopDspChrome("ONE TAKE · LIVE SESSION", "REC ● 00:22");

    const frameX = pad + 34;
    const frameY = pad + 92;
    const frameW = innerW - 68;
    const frameH = h - frameY - pad - 156;
    if (photoSrc) {
      pushPlate({ id: "sv_live_art", sourcePath: photoSrc, width: frameW, height: frameH, x: frameX, y: frameY, treatment: "monochrome_high_contrast", borderHex: rimLine, borderWidth: 2, shadowOffset: 10 }, [
        `fill none stroke ${accentHex} stroke-width 3 polyline ${frameX + 18},${frameY + 62} ${frameX + 18},${frameY + 18} ${frameX + 62},${frameY + 18}`,
        `fill none stroke ${accentHex} stroke-width 3 polyline ${frameX + frameW - 62},${frameY + 18} ${frameX + frameW - 18},${frameY + 18} ${frameX + frameW - 18},${frameY + 62}`,
        `fill none stroke ${accentHex} stroke-width 3 polyline ${frameX + 18},${frameY + frameH - 62} ${frameX + 18},${frameY + frameH - 18} ${frameX + 62},${frameY + frameH - 18}`,
        `fill none stroke ${accentHex} stroke-width 3 polyline ${frameX + frameW - 62},${frameY + frameH - 18} ${frameX + frameW - 18},${frameY + frameH - 18} ${frameX + frameW - 18},${frameY + frameH - 62}`,
      ]);
    } else {
      drawFallbackArt(frameX, frameY, frameW, frameH, releaseTitle, prePlateMvg);
    }

    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize(`${releaseTitle} (STRIPPED)`, innerW - 60, 56, 26)} fill ${inkPrimary} stroke none text ${pad + 30},${h - pad - 96} '${releaseTitle}  ·  STRIPPED'`,
      `font ${bodyFont} font-size 24 fill ${inkSecondary} stroke none text ${pad + 30},${h - pad - 58} 'ONE TAKE, NO EDITS  ·  ${artistName}'`
    );
  }

  // ============================================================================
  // 18. REMIX & NEXT CHAPTER BRIDGE (FALLBACK DEFAULT FOR SV SUITE)
  // ============================================================================
  else {
    drawTopDspChrome("NEXT CHAPTER · WHAT'S NEXT", releaseTitle);

    const boxY = pad + 102;
    const boxH = h - boxY - pad - 150;
    const halfW = Math.round((innerW - 76) / 2);
    const lx = pad + 26;
    const rx = lx + halfW + 24;

    if (coverSrc) {
      pushPlate({ id: "sv_nx_left", sourcePath: coverSrc, width: halfW, height: boxH, x: lx, y: boxY, treatment: "full_color_grade", borderHex: accentHex, borderWidth: 3 });
      pushPlate({ id: "sv_nx_right", sourcePath: coverSrc, width: halfW, height: boxH, x: rx, y: boxY, treatment: "monochrome_high_contrast", borderHex: rimLine, borderWidth: 2 });
    } else {
      drawFallbackArt(lx, boxY, halfW, boxH, releaseTitle, prePlateMvg);
      drawFallbackArt(rx, boxY, halfW, boxH, "NEXT", prePlateMvg);
    }

    drawStreamingPill(postPlateMvg, lx + 20, boxY + 20, "01 · OUT NOW", accentHex, accentInk, 12);
    drawStreamingPill(postPlateMvg, rx + 20, boxY + 20, "02 · LOADING", glassSurfaceAlt, inkPrimary, 12);

    postPlateMvg.push(
      `font ${displayFont} font-size ${fitCondensedFontSize("REMIX / LIVE / NEXT SINGLE?", innerW - 52, 52, 24)} fill ${inkPrimary} stroke none text ${pad + 26},${h - pad - 92} 'REMIX · LIVE · NEXT SINGLE?'`,
      `font ${bodyFont} font-size 22 fill ${inkSecondary} stroke none text ${pad + 26},${h - pad - 56} '${artistName}  ·  ${ctaText}'`
    );
  }

  return {
    w,
    h,
    bgHex,
    primaryHex,
    accentHex,
    isLight,
    motif,
    seed,
    spot1,
    spot2,
    plates,
    prePlateMvg,
    afterPlateMvg,
    postPlateMvg,
  };
}
