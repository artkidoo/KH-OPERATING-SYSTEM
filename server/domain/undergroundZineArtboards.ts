import type { ArtistStyleSignature } from "./artistStyleEngine.js";
import {
  buildHalftoneGridMvg,
  buildSilhouettePortraitMvg,
  buildTornHorizontalBandMvg,
  buildTranslucentTapeMvg,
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

export interface UndergroundZinePosterPlan {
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

export function isUndergroundZineKey(key: string): boolean {
  return String(key || "").startsWith("uz_");
}

/**
 * Generates an unmistakable raw photocopied zine / wheatpaste street poster
 * visual plan for the Underground Zine & Street Poster Suite (v5.0.0).
 * Keeps zero fake metrics, zero clipped text, and large legible headlines.
 */
export function buildUndergroundZinePosterPlan(
  ctx: StageArtboardContext
): UndergroundZinePosterPlan {
  const w = Math.max(240, Math.min(2000, Math.round(ctx.w)));
  const h = Math.max(240, Math.min(2400, Math.round(ctx.h)));
  const isLandscape = w > h * 1.15;
  const isTall = h >= w * 1.45;

  const sig = ctx.styleSignature;
  const pal = ctx.pal;
  const themeMode = ctx.themeMode || "dna";

  // Default to punchy warm newsprint / photocopied zine paper unless obsidian forced
  const isLight =
    themeMode === "obsidian"
      ? false
      : themeMode === "ivory"
      ? true
      : true;

  const bgHex = isLight
    ? themeMode === "ivory"
      ? "#F3EFE4"
      : isHexLight(pal.canvas)
      ? normalizeHex(pal.canvas, "#F2EDE1")
      : "#EFEAE0"
    : "#121210";

  const inkBlack = isLight ? "#101010" : "#F6F2E8";
  const inkMuted = isLight ? "#3E3B35" : "#C4BEB0";
  const sheetBg = isLight ? "#FBF8F1" : "#1B1A17";
  const rawAccent = normalizeHex(pal.accent || sig?.primaryHex, "#FF4D00");
  // Avoid washed-out accents on cream newsprint
  const accentHex =
    isLight && isHexLight(rawAccent) ? "#E63917" : rawAccent === "#000000" ? "#FF4D00" : rawAccent;
  const secondaryHex = normalizeHex(
    ctx.secondaryColor || sig?.secondaryHex,
    isLight ? "#1A1A1A" : "#F5C400"
  );
  const accentInk = contrastInkOnHex(accentHex);

  const displayFont = sig?.displayFont || ctx.displayFont || "Liberation-Sans-Narrow-Bold";
  const monoFont = sig?.monoFont || ctx.monoFont || "JetBrains-Mono-Bold";
  const bodyFont = sig?.bodyFont || ctx.bodyFont || "Liberation-Sans-Narrow";

  const artistName = (mvgText(ctx.artistName) || "INDEPENDENT ARTIST").toUpperCase();
  const releaseTitle = (mvgText(ctx.releaseTitle) || "NEW RELEASE").toUpperCase();
  const releaseType = (mvgText(ctx.releaseType) || "SINGLE").toUpperCase();
  const genre = (mvgText(ctx.genre) || "UNDERGROUND").toUpperCase();
  const rawDate = mvgText(ctx.releaseDate);
  const releaseDate = rawDate ? rawDate.toUpperCase() : "OUT SOON";
  const headline = (mvgText(ctx.headline) || releaseTitle).toUpperCase();
  const subline = mvgText(ctx.subline) || `${artistName} · ${genre}`;
  const ctaText = (mvgText(ctx.ctaText) || "LISTEN NOW").toUpperCase();
  const realLyrics = mvgText(ctx.lyrics || "").trim();
  const songStory = mvgText(ctx.songStory || "").trim();

  const hasCover = hasUsableFile(ctx.coverPath);
  const hasPhoto = hasUsableFile(ctx.artistPhotoPath);
  const coverSrc = hasCover ? ctx.coverPath! : hasPhoto ? ctx.artistPhotoPath! : null;
  const photoSrc = hasPhoto ? ctx.artistPhotoPath! : hasCover ? ctx.coverPath! : null;

  const plates: PlateBuildSpec[] = [];
  const prePlateMvg: string[] = [];
  const afterPlateMvg: Record<string, string[]> = {};
  const postPlateMvg: string[] = [];

  const pad = Math.round(Math.min(w, h) * 0.055);
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const rightEdge = w - pad;
  const key = ctx.deliverableKey || "uz_wheatpaste_hero";
  const seed = 88 + key.length * 7 + (ctx.versionNumber || 1);

  const pushPlate = (spec: PlateBuildSpec, after?: string[]) => {
    plates.push(spec);
    if (after && after.length > 0) afterPlateMvg[spec.id] = after;
  };

  // Heavy double-ruled photocopy poster frame shared across the whole suite
  const drawZineFrame = (issueLabel: string, rightTag: string) => {
    const borderThick = 6;
    prePlateMvg.push(
      `fill ${sheetBg} stroke ${inkBlack} stroke-width ${borderThick} rectangle ${pad},${pad} ${rightEdge},${h - pad}`,
      `fill none stroke ${inkBlack} stroke-width 2 rectangle ${pad + 10},${pad + 10} ${rightEdge - 10},${h - pad - 10}`,
      buildHalftoneGridMvg(pad + 16, pad + 60, 12, 5, 18, hexToRgba(inkBlack, isLight ? 0.14 : 0.18)),
      buildHalftoneGridMvg(
        Math.round(rightEdge - 240),
        Math.round(h - pad - 140),
        10,
        5,
        20,
        hexToRgba(accentHex, 0.24)
      )
    );
    // Bold header bar
    const headerH = Math.round(Math.max(46, h * 0.052));
    prePlateMvg.push(
      `fill ${inkBlack} stroke none rectangle ${pad + 10},${pad + 10} ${rightEdge - 10},${pad + 10 + headerH}`
    );
    postPlateMvg.push(
      `font ${monoFont} font-size 16 fill ${sheetBg} stroke none text ${pad + 26},${pad + 10 + Math.round(headerH * 0.66)} '${mvgText(issueLabel).toUpperCase()}'`,
      `font ${monoFont} font-size 16 fill ${accentHex} stroke none text ${rightEdge - Math.max(150, rightTag.length * 11) - 24},${pad + 10 + Math.round(headerH * 0.66)} '${mvgText(rightTag).toUpperCase()}'`
    );
    return pad + 10 + headerH;
  };

  const drawStampBox = (
    target: string[],
    x: number,
    y: number,
    label: string,
    fillHex: string,
    txtHex: string,
    fontSize = 18
  ) => {
    const clean = mvgText(label).toUpperCase();
    const bw = Math.max(136, Math.round(clean.length * fontSize * 0.72 + 40));
    const bh = Math.round(fontSize + 24);
    target.push(
      `fill ${inkBlack} stroke none rectangle ${Math.round(x + 5)},${Math.round(y + 5)} ${Math.round(x + bw + 5)},${Math.round(y + bh + 5)}`,
      `fill ${fillHex} stroke ${inkBlack} stroke-width 3 rectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + bw)},${Math.round(y + bh)}`,
      `font ${monoFont} font-size ${fontSize} fill ${txtHex} stroke none text ${Math.round(x + 20)},${Math.round(y + bh - 12)} '${clean}'`
    );
    return bw;
  };

  const drawFallbackPosterArt = (x: number, y: number, bw: number, bh: number, label: string) => {
    prePlateMvg.push(
      `fill ${inkBlack} stroke ${inkBlack} stroke-width 4 rectangle ${Math.round(x)},${Math.round(y)} ${Math.round(x + bw)},${Math.round(y + bh)}`,
      buildSilhouettePortraitMvg(
        Math.round(x + bw / 2),
        Math.round(y + bh * 0.48),
        Math.min(bw, bh) / 520,
        shiftHex(bgHex, -20),
        accentHex,
        secondaryHex
      ),
      `font ${displayFont} font-size ${fitCondensedFontSize(label, bw - 36, 36, 14, displayFont)} fill ${sheetBg} stroke none text ${Math.round(x + 18)},${Math.round(y + bh - 22)} '${mvgText(label)}'`
    );
  };

  const drawTape = (target: string[], x: number, y: number, tw: number, th: number, angle: number) => {
    target.push(buildTranslucentTapeMvg(Math.round(x), Math.round(y), Math.round(tw), Math.round(th), angle));
  };

  // Select layout rhythm by deliverable key so every post feels hand-pasted and unique
  const isLyricSheet = key === "uz_lyric_xerox_sheet" || key === "uz_quote_ransom_strip";
  const isStoryCut = key === "uz_story_cutout" || key === "uz_sound_check_flyer";
  const isDropBill = key === "uz_drop_bill_poster" || key === "uz_out_now_riot_bill";
  const isTeaser = key === "uz_countdown_stencil" || key === "uz_presave_tear_tab" || key === "uz_teaser_contact_sheet";

  const issueNumber = String((seed % 29) + 1).padStart(2, "0");
  const topHeader = isDropBill
    ? `ZINE NO.${issueNumber} // DROP BILL`
    : isLyricSheet
    ? `ZINE NO.${issueNumber} // LYRIC SHEET`
    : isTeaser
    ? `ZINE NO.${issueNumber} // STREET TEASER`
    : `ZINE NO.${issueNumber} // ${releaseType}`;

  const contentTop = drawZineFrame(topHeader, genre);

  const footerH = 62;
  const footerY = h - pad - 10 - footerH;
  postPlateMvg.push(
    `fill ${accentHex} stroke ${inkBlack} stroke-width 3 rectangle ${pad + 10},${footerY} ${rightEdge - 10},${h - pad - 10}`,
    `font ${monoFont} font-size ${fitCondensedFontSize(mvgText(`${artistName} // ${releaseDate}`), Math.round(innerW * 0.56), 16, 11, monoFont)} fill ${accentInk} stroke none text ${pad + 26},${footerY + Math.round(footerH * 0.62)} '${mvgText(`${artistName} // ${releaseDate}`)}'`,
    `font ${monoFont} font-size ${fitCondensedFontSize(ctaText, Math.round(innerW * 0.34), 16, 11, monoFont)} fill ${accentInk} stroke none text ${rightEdge - Math.min(Math.round(innerW * 0.36), Math.max(150, ctaText.length * 10)) - 24},${footerY + Math.round(footerH * 0.62)} '${ctaText}'`
  );

  const safeBottom = footerY - 22;
  const safeH = Math.max(180, safeBottom - contentTop - 16);

  if (isLyricSheet) {
    // Bold photocopied lyric sheet with oversized quote block + small cover stamp
    const artSize = Math.round(Math.min(innerW * 0.28, 220));
    const ax = rightEdge - artSize - 34;
    const ay = contentTop + 26;
    if (coverSrc) {
      pushPlate(
        {
          id: "uz_lyric_art",
          sourcePath: coverSrc,
          width: artSize,
          height: artSize,
          x: ax,
          y: ay,
          treatment: "monochrome_high_contrast",
          borderHex: inkBlack,
          borderWidth: 5,
          shadowOffset: 8,
        },
        [buildTranslucentTapeMvg(ax + Math.round(artSize * 0.5), ay, 74, 22, -6)]
      );
    } else {
      drawFallbackPosterArt(ax, ay, artSize, artSize, releaseTitle);
    }

    const headSize = fitCondensedFontSize(headline, innerW - artSize - 80, 64, 30);
    const headLines = wrapWords(headline, isLandscape ? 26 : 14, 2);
    headLines.forEach((ln, idx) => {
      postPlateMvg.push(
        `font ${displayFont} font-size ${headSize} fill ${inkBlack} stroke none text ${pad + 34},${contentTop + 74 + idx * (headSize + 4)} '${ln}'`
      );
    });

    const lyricSource =
      realLyrics.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 4).join(" / ") ||
      songStory ||
      `${releaseTitle} — WRITTEN & PERFORMED BY ${artistName}`;
    const quoteLines = wrapWords(lyricSource.toUpperCase(), isLandscape ? 42 : 24, 5);
    const quoteY = contentTop + artSize + 64;
    const bandH = Math.min(safeBottom - quoteY + 12, 260);
    prePlateMvg.push(
      buildTornHorizontalBandMvg(
        quoteY - 22,
        quoteY - 22 + bandH,
        w,
        isLight ? "#ECE5D4" : "#26241F",
        hexToRgba(inkBlack, 0.45),
        seed
      )
    );
    const qSize = isTall ? 38 : isLandscape ? 28 : 34;
    quoteLines.forEach((ln, idx) => {
      const ly = quoteY + 34 + idx * Math.round(qSize * 1.24);
      if (ly < safeBottom - 16) {
        postPlateMvg.push(
          `font ${displayFont} font-size ${qSize} fill ${idx === 0 ? accentHex : inkBlack} stroke none text ${pad + 42},${ly} '${mvgText(ln)}'`
        );
      }
    });
    drawStampBox(postPlateMvg, pad + 36, Math.min(safeBottom - 54, quoteY + 216), "OFFICIAL LYRIC", accentHex, accentInk, 16);
  } else if (isLandscape) {
    // Wide street bill split: poster cover on left, huge stacked headline on right
    const artSize = Math.min(safeH - 28, Math.round(innerW * 0.4));
    const ax = pad + 34;
    const ay = contentTop + Math.round((safeH - artSize) / 2);
    if (coverSrc) {
      pushPlate(
        {
          id: "uz_land_art",
          sourcePath: coverSrc,
          width: artSize,
          height: artSize,
          x: ax,
          y: ay,
          treatment: "full_color_grade",
          borderHex: inkBlack,
          borderWidth: 6,
          shadowOffset: 10,
        },
        [buildTranslucentTapeMvg(ax - 12, ay + 14, 70, 22, -26), buildTranslucentTapeMvg(ax + artSize - 56, ay + artSize - 10, 74, 22, -18)]
      );
    } else {
      drawFallbackPosterArt(ax, ay, artSize, artSize, releaseTitle);
    }

    const tx = ax + artSize + 44;
    const tw = rightEdge - tx - 30;
    const hSize = fitCondensedFontSize(headline, tw, 76, 36);
    const hLines = wrapWords(headline, 16, 3);
    hLines.forEach((ln, idx) => {
      postPlateMvg.push(
        `font ${displayFont} font-size ${hSize} fill ${idx === 1 ? accentHex : inkBlack} stroke none text ${tx},${ay + hSize + idx * (hSize + 2)} '${ln}'`
      );
    });
    const subLines = wrapWords(subline.toUpperCase(), 30, 2);
    subLines.forEach((ln, idx) => {
      postPlateMvg.push(
        `font ${bodyFont} font-size 22 fill ${inkMuted} stroke none text ${tx},${ay + hLines.length * (hSize + 4) + 38 + idx * 28} '${ln}'`
      );
    });
    drawStampBox(postPlateMvg, tx, safeBottom - 62, releaseDate, inkBlack, sheetBg, 16);
  } else {
    // Classic vertical/square wheatpaste street poster: giant taped cover + heavy headline band + stamped metadata
    const artSize = Math.round(Math.min(innerW - 88, safeH * (isTall ? 0.52 : 0.58)));
    const ax = Math.round((w - artSize) / 2);
    const ay = contentTop + (isTall ? 44 : 26);

    // Offset brutalist backing block behind cover
    prePlateMvg.push(
      `fill ${accentHex} stroke ${inkBlack} stroke-width 5 rectangle ${ax + 14},${ay + 14} ${ax + artSize + 14},${ay + artSize + 14}`
    );

    const activeSrc = isStoryCut ? photoSrc || coverSrc : coverSrc;
    if (activeSrc) {
      pushPlate(
        {
          id: "uz_hero_cover",
          sourcePath: activeSrc,
          width: artSize,
          height: artSize,
          x: ax,
          y: ay,
          treatment: isTeaser ? "duotone" : "full_color_grade",
          borderHex: inkBlack,
          borderWidth: 6,
          shadowOffset: 0,
        },
        [
          buildTranslucentTapeMvg(ax + 16, ay - 10, 88, 24, -8),
          buildTranslucentTapeMvg(ax + artSize - 100, ay + artSize - 12, 88, 24, 10),
        ]
      );
    } else {
      drawFallbackPosterArt(ax, ay, artSize, artSize, releaseTitle);
    }

    // Torn caption strip underneath the cover art, hugging headline + subtitle cleanly
    const stripY = ay + artSize + 28;
    const hSize = fitCondensedFontSize(headline, innerW - 92, isTall ? 74 : 62, 30);
    const hLines = wrapWords(headline, isTall ? 15 : 17, 2);
    const subY = stripY + hLines.length * (hSize + 2) + 34;
    const bandBot = Math.min(safeBottom - 76, Math.max(stripY + 96, subY + 28));
    prePlateMvg.push(
      buildTornHorizontalBandMvg(
        stripY,
        bandBot,
        w,
        isLight ? "#FFFFFF" : "#1F1D19",
        hexToRgba(inkBlack, 0.48),
        seed + 3
      )
    );

    hLines.forEach((ln, idx) => {
      postPlateMvg.push(
        `font ${displayFont} font-size ${hSize} fill ${idx === 0 ? inkBlack : accentHex} stroke none text ${pad + 44},${stripY + hSize + 4 + idx * (hSize + 2)} '${ln}'`
      );
    });

    if (subY < safeBottom - 16) {
      postPlateMvg.push(
        `font ${bodyFont} font-size ${fitCondensedFontSize(mvgText(subline).toUpperCase(), innerW - 88, 22, 14, bodyFont)} fill ${inkMuted} stroke none text ${pad + 44},${subY} '${mvgText(subline).toUpperCase()}'`
      );
    }

    // Ground the lower poster zone with bold street stamp + date tag when space exists above footer
    const stampZoneY = Math.max(subY + 18, safeBottom - 58);
    if (safeBottom - subY >= 64) {
      const wBadge = drawStampBox(postPlateMvg, pad + 44, stampZoneY, ctaText, inkBlack, sheetBg, 15);
      drawStampBox(postPlateMvg, pad + 60 + wBadge, stampZoneY, releaseDate, accentHex, accentInk, 15);
    } else if (isTall && safeBottom - subY > 44) {
      drawStampBox(postPlateMvg, pad + 44, safeBottom - 56, key.replace(/^uz_/, "").replace(/_/g, " ").slice(0, 18), inkBlack, sheetBg, 15);
    }
    if (!isTall) {
      drawTape(postPlateMvg, pad + 56, contentTop + 20, 72, 20, -14);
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
    spot1: [0.18, 0.2],
    spot2: [0.85, 0.82],
    plates,
    prePlateMvg,
    afterPlateMvg,
    postPlateMvg,
  };
}
