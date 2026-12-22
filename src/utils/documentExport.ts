import { jsPDF } from "jspdf";
import { api, type GeneratedDocumentDto } from "../services/api";
import {
  computeFinancialSummary,
  formatMoney,
  isSafeHttpOrDataImageUrl,
  parseRolloutMilestones,
  parseSplitSheet,
  resolveDocumentArchetype,
  resolveVisualTokens,
} from "../data/documentLayoutSpecs";

function slugify(name: string): string {
  return (
    String(name || "keedohub-document")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "keedohub-document"
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = String(hex || "").replace("#", "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [Number.isNaN(r) ? 255 : r, Number.isNaN(g) ? 30 : g, Number.isNaN(b) ? 30 : b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [255, 30, 30];
}

function safeHref(raw?: string): string | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return s;
  return null;
}

function splitLines(raw?: string): string[] {
  return String(raw || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^[•*\-\d.)\s]+/, "").trim())
    .filter(Boolean);
}

async function loadImageAsDataUrl(
  url?: string
): Promise<{ dataUrl: string; format: "JPEG" | "PNG" | "WEBP" } | null> {
  if (!url || !isSafeHttpOrDataImageUrl(url)) return null;
  if (/^data:image\/(jpeg|jpg);base64,/i.test(url)) {
    return { dataUrl: url, format: "JPEG" };
  }
  if (/^data:image\/png;base64,/i.test(url)) {
    return { dataUrl: url, format: "PNG" };
  }
  if (/^data:image\/webp;base64,/i.test(url)) {
    return { dataUrl: url, format: "WEBP" };
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = url;
    });
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 600) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 600) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return null;
    ctx2d.drawImage(img, 0, 0, w, h);
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.88), format: "JPEG" };
  } catch {
    return null;
  }
}

function drawEpkChrome(
  pdf: jsPDF,
  pageW: number,
  pageH: number,
  pageNum: number,
  totalPages: number,
  leftHeader: string,
  rightHeader: string,
  footerLabel: string,
  dark: boolean
) {
  const margin = 46;
  const bg: [number, number, number] = dark
    ? pageNum % 2 === 1
      ? [8, 8, 8]
      : [11, 11, 11]
    : [241, 238, 231];
  const fg: [number, number, number] = dark ? [245, 242, 235] : [11, 11, 11];
  const muted: [number, number, number] = dark ? [150, 148, 142] : [98, 94, 88];
  const rule: [number, number, number] = dark ? [48, 48, 48] : [206, 200, 190];

  pdf.setFillColor(...bg);
  pdf.rect(0, 0, pageW, pageH, "F");
  pdf.setFillColor(255, 30, 30);
  pdf.rect(0, 0, pageW, 4, "F");

  pdf.setFont("courier", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(...fg);
  pdf.text(leftHeader.toUpperCase().slice(0, 48), margin, 32);
  pdf.setFont("courier", "normal");
  pdf.setTextColor(...muted);
  pdf.text(rightHeader.toUpperCase(), pageW - margin, 32, { align: "right" });

  pdf.setDrawColor(...rule);
  pdf.setLineWidth(0.6);
  pdf.line(margin, 40, pageW - margin, 40);

  // Footer
  pdf.line(margin, pageH - 42, pageW - margin, pageH - 42);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(...muted);
  pdf.text(footerLabel.toUpperCase(), margin, pageH - 26);
  pdf.setFont("courier", "bold");
  pdf.setTextColor(...fg);
  pdf.text(
    `${String(pageNum).padStart(2, "0")} / ${String(totalPages).padStart(2, "0")}`,
    pageW - margin,
    pageH - 26,
    { align: "right" }
  );
}

async function generateArtistEpkPdf(
  document: Partial<GeneratedDocumentDto> & Record<string, any>
): Promise<jsPDF> {
  const ctx = (document.identitySnapshot || {}) as Record<string, any>;
  const values = (document.resolvedValues || {}) as Record<string, string>;
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: document.pageFormat === "Letter" ? "letter" : "a4",
  });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 46;
  const CW = W - M * 2;
  const TOTAL = 8;

  const artistName = String(values.stageName || ctx.displayName || "Artist").trim();
  const headline = String(values.headline || ctx.tagline || ctx.positioning || "").trim();
  const genre = String(values.genre || ctx.sector || "").trim();
  const location = String(values.location || ctx.address || "").trim();
  const soundDesc = String(values.soundDescription || ctx.soundDescription || ctx.voiceSummary || "").trim();
  const positioning = String(ctx.positioning || ctx.tagline || "").trim();
  const audienceProfile = String(ctx.audienceProfile || ctx.audience || "").trim();
  const shortBio = String(values.bioShort || ctx.artistBioShort || "").trim();
  const extendedBio = String(values.bio || ctx.artistBioExtended || ctx.bio || "").trim();
  const effShortBio = shortBio || (extendedBio ? extendedBio.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ") : "");
  const effExtBio = extendedBio || shortBio;
  const discography = Array.isArray(ctx.discographyItems) ? ctx.discographyItems : [];
  const highlightsList =
    splitLines(values.highlights).length > 0
      ? splitLines(values.highlights)
      : Array.isArray(ctx.highlightsList)
      ? ctx.highlightsList
      : splitLines(ctx.highlights);
  const pressCoverage = Array.isArray(ctx.pressCoverage) ? ctx.pressCoverage : [];
  const approvedImages = (Array.isArray(ctx.approvedImages) ? ctx.approvedImages : []).filter((im: any) =>
    isSafeHttpOrDataImageUrl(im?.url)
  );
  const socialLinks = (Array.isArray(ctx.socialLinksList) ? ctx.socialLinksList : []).filter((l: any) =>
    safeHref(l?.url)
  );
  const heroUrl =
    (isSafeHttpOrDataImageUrl(ctx.logoUrl) ? ctx.logoUrl : "") ||
    approvedImages[0]?.url ||
    discography.find((d: any) => isSafeHttpOrDataImageUrl(d?.coverUrl))?.coverUrl ||
    "";
  const heroImg = await loadImageAsDataUrl(heroUrl);
  const editionDate = String(document.updatedAt || ctx.dnaUpdatedAt || new Date().toISOString()).slice(0, 10);
  const contactName = String(values.bookingContact || ctx.ownerName || artistName).trim();

  // PAGE 1 — COVER (Obsidian)
  drawEpkChrome(pdf, W, H, 1, TOTAL, artistName, "COVER · EPK", "Official Artist Press Dossier", true);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text(`ELECTRONIC PRESS KIT · EDITION ${editionDate.slice(0, 4)}`, M, 74);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(170, 168, 162);
  pdf.text([genre, location].filter(Boolean).join(" · ") || "INDEPENDENT ARTIST", M, 89);

  if (heroImg) {
    try {
      pdf.addImage(heroImg.dataUrl, heroImg.format, M, 120, CW * 0.66, 360, undefined, "FAST");
      pdf.setDrawColor(60, 60, 60);
      pdf.rect(M, 120, CW * 0.66, 360);
    } catch {
      // Fallback plate drawn below if addImage fails
      pdf.setFillColor(16, 16, 16);
      pdf.rect(M, 120, CW * 0.66, 360, "F");
    }
  } else {
    pdf.setFillColor(16, 16, 16);
    pdf.rect(M, 120, CW * 0.66, 360, "F");
    pdf.setDrawColor(50, 50, 50);
    pdf.rect(M, 120, CW * 0.66, 360);
    pdf.setFont("times", "bold");
    pdf.setFontSize(86);
    pdf.setTextColor(45, 45, 45);
    pdf.text(artistName.slice(0, 2).toUpperCase(), M + 36, 440);
  }

  // Right cover rail
  const rx = M + CW * 0.66 + 22;
  const rw = CW * 0.34 - 22;
  pdf.setFillColor(255, 30, 30);
  pdf.rect(rx, 320, 34, 2.5, "F");
  pdf.setFont("times", "italic");
  pdf.setFontSize(14);
  pdf.setTextColor(235, 232, 224);
  const hlLines = pdf.splitTextToSize(headline ? `"${headline}"` : "Official Artist Press Dossier", rw) as string[];
  pdf.text(hlLines.slice(0, 5), rx, 344);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(150, 148, 142);
  pdf.text(`${discography.length} CATALOG RELEASES`, rx, 444);
  pdf.text(`${approvedImages.length} PRESS IMAGES`, rx, 458);
  pdf.text(`UPDATED ${editionDate}`, rx, 472);

  // Monumental Artist Name
  pdf.setDrawColor(50, 50, 50);
  pdf.line(M, H - 180, W - M, H - 180);
  pdf.setFont("times", "bold");
  pdf.setFontSize(52);
  pdf.setTextColor(245, 242, 235);
  const nameLines = pdf.splitTextToSize(artistName, CW) as string[];
  pdf.text(nameLines.slice(0, 2), M, H - 122);

  // PAGE 2 — ARTIST INTRODUCTION (Paper)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 2, TOTAL, artistName, "INTRODUCTION · EPK", "Official Artist Press Dossier", false);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("SECTION I · ARTIST INTRODUCTION", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(11, 11, 11);
  pdf.text(pdf.splitTextToSize("Sonic Identity & Artistic Point of View", CW) as string[], M, 112);

  const mainW = CW * 0.65;
  let y = 186;
  if (positioning || headline) {
    pdf.setFont("times", "italic");
    pdf.setFontSize(16);
    pdf.setTextColor(11, 11, 11);
    const lines = pdf.splitTextToSize(positioning || headline, mainW) as string[];
    pdf.text(lines, M, y);
    y += lines.length * 22 + 20;
  }
  if (soundDesc) {
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(255, 30, 30);
    pdf.text("SOUND & AESTHETIC", M, y);
    y += 16;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    pdf.setTextColor(32, 30, 28);
    const sLines = pdf.splitTextToSize(soundDesc, mainW) as string[];
    pdf.text(sLines, M, y);
    y += sLines.length * 15 + 22;
  }
  if (audienceProfile) {
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(90, 86, 80);
    pdf.text("AUDIENCE & TERRITORY", M, y);
    y += 16;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(45, 42, 38);
    pdf.text(pdf.splitTextToSize(audienceProfile, mainW) as string[], M, y);
  }
  // Right rail facts
  const sx = M + mainW + 24;
  const sw = CW - mainW - 24;
  pdf.setDrawColor(200, 194, 184);
  pdf.line(sx - 12, 178, sx - 12, H - 110);
  const introFacts = [
    ["ARTIST", artistName],
    ["GENRE", genre || "—"],
    ["BASE / ORIGIN", location || "—"],
    ["REPRESENTATION", contactName],
    ["RELEASES", String(discography.length)],
  ];
  let sy = 192;
  for (const [k, v] of introFacts) {
    pdf.setFont("courier", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(115, 110, 102);
    pdf.text(k, sx, sy);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(11, 11, 11);
    const vl = pdf.splitTextToSize(v, sw) as string[];
    pdf.text(vl, sx, sy + 13);
    sy += 24 + vl.length * 12;
  }

  // PAGE 3 — BIOGRAPHY (Obsidian)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 3, TOTAL, artistName, "BIOGRAPHY · EPK", "Official Artist Press Dossier", true);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("SECTION II · PRESS BIOGRAPHY", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(245, 242, 235);
  pdf.text(`The Story of ${artistName}`, M, 114);

  let by = 160;
  pdf.setFont("courier", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(150, 148, 142);
  pdf.text("SHORT PRESS BIO", M, by);
  by += 18;
  pdf.setFont("times", "italic");
  pdf.setFontSize(14.5);
  pdf.setTextColor(245, 242, 235);
  const sbLines = pdf.splitTextToSize(effShortBio || "Add your short press bio in Artist DNA.", CW) as string[];
  pdf.text(sbLines, M, by);
  by += sbLines.length * 20 + 28;
  pdf.setDrawColor(50, 50, 50);
  pdf.line(M, by - 12, W - M, by - 12);

  pdf.setFont("courier", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(255, 30, 30);
  pdf.text("EXTENDED BIOGRAPHY", M, by + 6);
  by += 26;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10.5);
  pdf.setTextColor(215, 212, 206);
  const ebLines = pdf.splitTextToSize(effExtBio || "Extended biography pending in Artist DNA.", CW) as string[];
  for (const line of ebLines) {
    if (by > H - 68) break;
    pdf.text(line, M, by);
    by += 16;
  }

  // PAGE 4 — DISCOGRAPHY (Paper)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 4, TOTAL, artistName, "DISCOGRAPHY · EPK", "Official Artist Press Dossier", false);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("SECTION III · MUSIC & DISCOGRAPHY", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(11, 11, 11);
  pdf.text("Selected Releases", M, 114);

  let dy = 152;
  if (discography.length === 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor(90, 86, 80);
    pdf.text("No canonical releases added yet.", M, dy);
  } else {
    for (const rel of discography.slice(0, 6)) {
      if (dy > H - 120) break;
      const cover = await loadImageAsDataUrl(rel.coverUrl);
      if (cover) {
        try {
          pdf.addImage(cover.dataUrl, cover.format, M, dy, 66, 66, undefined, "FAST");
        } catch {
          pdf.setFillColor(18, 18, 18);
          pdf.rect(M, dy, 66, 66, "F");
        }
      } else {
        pdf.setFillColor(18, 18, 18);
        pdf.rect(M, dy, 66, 66, "F");
      }
      pdf.setFont("courier", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(105, 100, 92);
      pdf.text(`${rel.releaseType || "Release"} · ${rel.releaseDate || "TBA"}${rel.genre ? ` · ${rel.genre}` : ""}`.toUpperCase(), M + 80, dy + 14);
      pdf.setFont("times", "bold");
      pdf.setFontSize(16);
      pdf.setTextColor(11, 11, 11);
      pdf.text(String(rel.title || "Untitled"), M + 80, dy + 34);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(72, 68, 62);
      pdf.text(`${rel.trackCount || 0} ${(rel.trackCount || 0) === 1 ? "track" : "tracks"}`, M + 80, dy + 50);
      const firstDsp = Array.isArray(rel.dspLinks) ? rel.dspLinks.find((l: any) => safeHref(l?.url)) : null;
      if (firstDsp) {
        pdf.setFont("courier", "bold");
        pdf.setFontSize(8);
        pdf.setTextColor(255, 30, 30);
        pdf.textWithLink(`${firstDsp.platform} ->`, W - M - 70, dy + 34, { url: firstDsp.url });
      }
      dy += 84;
      pdf.setDrawColor(208, 202, 192);
      pdf.line(M, dy - 10, W - M, dy - 10);
    }
  }

  // PAGE 5 — HIGHLIGHTS (Obsidian)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 5, TOTAL, artistName, "HIGHLIGHTS · EPK", "Official Artist Press Dossier", true);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("SECTION IV · MILESTONES & HIGHLIGHTS", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(245, 242, 235);
  pdf.text("Career Markers", M, 114);

  let hy = 160;
  if (highlightsList.length === 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor(160, 158, 152);
    pdf.text("Verified career milestones and achievements not yet added to Artist DNA.", M, hy);
  } else {
    highlightsList.slice(0, 10).forEach((item: string, idx: number) => {
      if (hy > H - 100) return;
      pdf.setFont("times", "bold");
      pdf.setFontSize(18);
      pdf.setTextColor(255, 30, 30);
      pdf.text(String(idx + 1).padStart(2, "0"), M, hy);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(11);
      pdf.setTextColor(235, 232, 224);
      const lines = pdf.splitTextToSize(item, CW - 44) as string[];
      pdf.text(lines, M + 38, hy - 2);
      hy += lines.length * 16 + 18;
      pdf.setDrawColor(42, 42, 42);
      pdf.line(M, hy - 8, W - M, hy - 8);
    });
  }

  // PAGE 6 — PRESS & RECOGNITION (Paper)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 6, TOTAL, artistName, "PRESS & RECOGNITION · EPK", "Official Artist Press Dossier", false);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("SECTION V · PRESS & RECOGNITION", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(11, 11, 11);
  pdf.text("Selected Coverage", M, 114);

  let py = 160;
  if (pressCoverage.length === 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor(92, 88, 82);
    pdf.text("No confirmed press quotes or editorial mentions recorded yet.", M, py);
    pdf.setFontSize(9.5);
    pdf.setTextColor(125, 120, 112);
    pdf.text("KeedoHub never fabricates press quotes, publication features, or streaming figures.", M, py + 22);
  } else {
    for (const m of pressCoverage.slice(0, 6)) {
      if (py > H - 100) break;
      pdf.setFont("courier", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(11, 11, 11);
      pdf.text(String(m.publication || "PRESS").toUpperCase(), M, py);
      if (m.date) pdf.text(String(m.date), W - M, py, { align: "right" });
      py += 18;
      pdf.setFont("times", m.quote ? "italic" : "bold");
      pdf.setFontSize(15);
      const qLines = pdf.splitTextToSize(m.quote ? `"${m.quote}"` : String(m.headline || ""), CW) as string[];
      pdf.text(qLines, M, py);
      py += qLines.length * 20 + 6;
      const u = safeHref(m.url);
      if (u) {
        pdf.setFont("courier", "bold");
        pdf.setFontSize(8);
        pdf.setTextColor(255, 30, 30);
        pdf.textWithLink("READ ARTICLE ->", M, py, { url: u });
        py += 14;
      }
      pdf.setDrawColor(206, 200, 190);
      pdf.line(M, py + 4, W - M, py + 4);
      py += 24;
    }
  }

  // PAGE 7 — VISUAL IDENTITY (Obsidian)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 7, TOTAL, artistName, "VISUAL IDENTITY · EPK", "Official Artist Press Dossier", true);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("SECTION VI · VISUAL IDENTITY & IMAGERY", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(245, 242, 235);
  pdf.text("Art Direction & Plates", M, 114);

  const swatches = [
    ["PRIMARY", String(ctx.primaryColor || "#FF1E1E")],
    ["SECONDARY", String(ctx.secondaryColor || "#080808")],
    ["ACCENT", String(ctx.accentColor || "#F1EEE7")],
  ];
  const swW = (CW - 24) / 3;
  swatches.forEach(([label, hex], i) => {
    const sx2 = M + i * (swW + 12);
    const [r, g, b] = hexToRgb(hex);
    pdf.setFillColor(r, g, b);
    pdf.rect(sx2, 146, swW, 54, "F");
    pdf.setDrawColor(65, 65, 65);
    pdf.rect(sx2, 146, swW, 54);
    pdf.setFont("courier", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(175, 172, 166);
    pdf.text(`${label} · ${hex.toUpperCase()}`, sx2, 214);
  });

  if (ctx.visualDirection || ctx.visualIdentity) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(215, 212, 206);
    pdf.text(pdf.splitTextToSize(String(ctx.visualDirection || ctx.visualIdentity), CW).slice(0, 6) as string[], M, 246);
  }

  let imgY = 336;
  const cellW = (CW - 16) / 2;
  const cellH = 165;
  for (let i = 0; i < Math.min(4, approvedImages.length); i++) {
    const loaded = await loadImageAsDataUrl(approvedImages[i].url);
    const col = i % 2;
    const row = Math.floor(i / 2);
    const ix = M + col * (cellW + 16);
    const iy = imgY + row * (cellH + 34);
    if (loaded) {
      try {
        pdf.addImage(loaded.dataUrl, loaded.format, ix, iy, cellW, cellH, undefined, "FAST");
      } catch {
        pdf.setFillColor(18, 18, 18);
        pdf.rect(ix, iy, cellW, cellH, "F");
      }
      pdf.setFont("courier", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(160, 158, 152);
      pdf.text(`FIG. 0${i + 1} · ${String(approvedImages[i].caption || "PRESS PLATE").toUpperCase().slice(0, 28)}`, ix, iy + cellH + 12);
    }
  }

  // PAGE 8 — CONTACT & BOOKING (Obsidian)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 8, TOTAL, artistName, "CONTACT & BOOKING · EPK", "Official Artist Press Dossier", true);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("SECTION VII · REPRESENTATION & PRESS DESK", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(245, 242, 235);
  pdf.text("Bookings, Press & Links", M, 114);

  let cy = 176;
  const contactRows: Array<[string, string, string?]> = [
    ["CONTACT", contactName],
    ["EMAIL", String(ctx.email || "Not set"), ctx.email ? `mailto:${ctx.email}` : undefined],
    ...(ctx.phone ? [["TELEPHONE", String(ctx.phone)] as [string, string]] : []),
    ...(safeHref(ctx.website) ? [["WEBSITE", String(ctx.website), safeHref(ctx.website)!] as [string, string, string]] : []),
  ];
  for (const [k, v, href] of contactRows) {
    pdf.setFont("courier", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(145, 142, 136);
    pdf.text(k, M, cy);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(href ? 255 : 245, href ? 30 : 242, href ? 30 : 235);
    if (href) {
      pdf.textWithLink(v, M, cy + 16, { url: href });
    } else {
      pdf.text(v, M, cy + 16);
    }
    cy += 42;
    pdf.setDrawColor(42, 42, 42);
    pdf.line(M, cy - 14, M + CW * 0.46, cy - 14);
  }

  let ly = 176;
  const lx = M + CW * 0.54;
  pdf.setFont("courier", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(145, 142, 136);
  pdf.text("OFFICIAL PLATFORMS", lx, ly);
  ly += 20;
  for (const lnk of socialLinks.slice(0, 10)) {
    const href = safeHref(lnk.url);
    if (!href) continue;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(245, 242, 235);
    pdf.text(String(lnk.label || "Link"), lx, ly);
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(255, 30, 30);
    pdf.textWithLink("OPEN ->", W - M - 40, ly, { url: href });
    ly += 28;
    pdf.setDrawColor(42, 42, 42);
    pdf.line(lx, ly - 10, W - M, ly - 10);
  }

  pdf.setDrawColor(60, 60, 60);
  pdf.line(M, H - 118, W - M, H - 118);
  pdf.setFont("times", "bold");
  pdf.setFontSize(30);
  pdf.setTextColor(245, 242, 235);
  pdf.text(artistName, M, H - 78);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(150, 148, 142);
  pdf.text(`PUBLISHED VIA KEEDOHUB · ${editionDate}`, W - M, H - 78, { align: "right" });

  return pdf;
}

async function generateReleaseEpkPdf(
  document: Partial<GeneratedDocumentDto> & Record<string, any>
): Promise<jsPDF> {
  const ctx = (document.identitySnapshot || {}) as Record<string, any>;
  const values = (document.resolvedValues || {}) as Record<string, string>;
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: document.pageFormat === "Letter" ? "letter" : "a4",
  });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 46;
  const CW = W - M * 2;
  const TOTAL = 4;

  const artistName = String(values.stageName || ctx.releaseArtistName || ctx.displayName || "Artist").trim();
  const releaseTitle = String(values.releaseTitle || ctx.releaseTitle || "Untitled Release").trim();
  const releaseType = String(values.releaseType || ctx.releaseType || "Release").trim();
  const releaseDate = String(values.releaseDate || ctx.releaseDate || "Date TBA").trim();
  const genre = String(values.genre || ctx.releaseGenre || ctx.sector || "").trim();
  const isrc = String(values.isrc || ctx.releaseIsrc || "").trim();
  const narrative = String(values.dspStrategy || values.releaseNarrative || ctx.releaseNarrative || "").trim();
  const tracks = Array.isArray(ctx.releaseTracks) ? ctx.releaseTracks : [];
  const credits = Array.isArray(ctx.releaseCredits) ? ctx.releaseCredits : [];
  const links = [
    ...(Array.isArray(ctx.releaseDspLinks) ? ctx.releaseDspLinks : []),
    ...(Array.isArray(ctx.releaseSmartLinks) ? ctx.releaseSmartLinks : []),
  ].filter((l: any) => safeHref(l?.url));
  const coverImg = await loadImageAsDataUrl(ctx.releaseCoverUrl);
  const shortBio = String(ctx.artistBioShort || ctx.bio || "").trim();

  // PAGE 1 — COVER SPREAD (Obsidian)
  drawEpkChrome(pdf, W, H, 1, TOTAL, `${artistName} · ${releaseTitle}`, "COVER · RELEASE EPK", "Official Release Press Kit", true);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text(`${releaseType.toUpperCase()} · OFFICIAL RELEASE EPK`, M, 74);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(165, 162, 156);
  pdf.text([releaseDate, genre].filter(Boolean).join(" · "), M, 90);

  const sq = Math.min(340, CW);
  const sqX = (W - sq) / 2;
  if (coverImg) {
    try {
      pdf.addImage(coverImg.dataUrl, coverImg.format, sqX, 145, sq, sq, undefined, "FAST");
      pdf.setDrawColor(65, 65, 65);
      pdf.rect(sqX, 145, sq, sq);
    } catch {
      pdf.setFillColor(18, 18, 18);
      pdf.rect(sqX, 145, sq, sq, "F");
    }
  } else {
    pdf.setFillColor(18, 18, 18);
    pdf.rect(sqX, 145, sq, sq, "F");
    pdf.setDrawColor(65, 65, 65);
    pdf.rect(sqX, 145, sq, sq);
  }

  pdf.setDrawColor(50, 50, 50);
  pdf.line(M, H - 180, W - M, H - 180);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(175, 172, 166);
  pdf.text(artistName.toUpperCase(), M, H - 156);
  pdf.setFont("times", "bold");
  pdf.setFontSize(46);
  pdf.setTextColor(245, 242, 235);
  pdf.text(pdf.splitTextToSize(releaseTitle, CW).slice(0, 2) as string[], M, H - 108);

  // PAGE 2 — FACT SHEET & STORY (Paper)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 2, TOTAL, `${artistName} · ${releaseTitle}`, "FACT SHEET · RELEASE EPK", "Official Release Press Kit", false);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("OFFICIAL RELEASE INFORMATION", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(11, 11, 11);
  pdf.text("Fact Sheet & Narrative", M, 114);

  const facts = [
    ["RELEASE TITLE", releaseTitle],
    ["PRIMARY ARTIST", artistName],
    ["FORMAT", releaseType],
    ["RELEASE DATE", releaseDate],
    ["GENRE", genre || "—"],
    ["ISRC / CODE", isrc || "Not assigned"],
    ["TRACK COUNT", String(tracks.length)],
    ["STATUS", String(ctx.releaseStatus || "In Progress").replace(/_/g, " ")],
  ];
  const colW = CW / 2;
  let fy = 156;
  facts.forEach(([k, v], i) => {
    const fx = M + (i % 2) * colW;
    if (i > 0 && i % 2 === 0) fy += 46;
    pdf.setFont("courier", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(110, 105, 98);
    pdf.text(k, fx, fy);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(11, 11, 11);
    pdf.text(v.slice(0, 34), fx, fy + 16);
  });
  fy += 54;
  pdf.setDrawColor(200, 194, 184);
  pdf.line(M, fy, W - M, fy);
  fy += 28;
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(255, 30, 30);
  pdf.text("EDITORIAL PITCH & RELEASE STORY", M, fy);
  fy += 20;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10.5);
  pdf.setTextColor(32, 30, 28);
  const nLines = pdf.splitTextToSize(narrative || "No release narrative added yet.", CW) as string[];
  pdf.text(nLines.slice(0, 20), M, fy);

  // PAGE 3 — TRACKLIST, CREDITS & LINKS (Obsidian)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 3, TOTAL, `${artistName} · ${releaseTitle}`, "TRACKS & CREDITS · RELEASE EPK", "Official Release Press Kit", true);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("CANONICAL RELEASE RECORD", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(245, 242, 235);
  pdf.text("Tracklist, Credits & Links", M, 114);

  let ty = 158;
  pdf.setFont("courier", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(145, 142, 136);
  pdf.text("#", M, ty);
  pdf.text("TRACK TITLE", M + 28, ty);
  pdf.text("ISRC", W - M - 135, ty);
  pdf.text("DURATION", W - M, ty, { align: "right" });
  ty += 8;
  pdf.setDrawColor(65, 65, 65);
  pdf.line(M, ty, W - M, ty);
  ty += 18;
  for (const t of tracks.slice(0, 14)) {
    pdf.setFont("courier", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(150, 148, 142);
    pdf.text(String(t.trackNumber || 1).padStart(2, "0"), M, ty);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(245, 242, 235);
    pdf.text(String(t.title || "Track").slice(0, 46), M + 28, ty);
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(150, 148, 142);
    pdf.text(String(t.isrc || "—"), W - M - 135, ty);
    pdf.text(String(t.duration || "—"), W - M, ty, { align: "right" });
    ty += 22;
    pdf.setDrawColor(38, 38, 38);
    pdf.line(M, ty - 10, W - M, ty - 10);
  }

  ty += 22;
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(255, 30, 30);
  pdf.text("CREDITS", M, ty);
  ty += 18;
  if (credits.length > 0) {
    for (const c of credits.slice(0, 8)) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(235, 232, 224);
      pdf.text(`${c.name} — ${c.role}`, M, ty);
      ty += 16;
    }
  } else if (values.teamCredits) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(220, 218, 212);
    pdf.text(pdf.splitTextToSize(values.teamCredits, CW).slice(0, 6) as string[], M, ty);
    ty += 48;
  } else {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(145, 142, 136);
    pdf.text("No verified contributor credits recorded yet.", M, ty);
    ty += 24;
  }

  if (links.length > 0) {
    ty += 18;
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(255, 30, 30);
    pdf.text("OFFICIAL LISTENING LINKS", M, ty);
    ty += 18;
    for (const lnk of links.slice(0, 6)) {
      const href = safeHref(lnk.url);
      if (!href) continue;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(245, 242, 235);
      pdf.textWithLink(`${lnk.label} -> ${href}`, M, ty, { url: href });
      ty += 18;
    }
  }

  // PAGE 4 — ABOUT THE ARTIST & PRESS DESK (Paper)
  pdf.addPage();
  drawEpkChrome(pdf, W, H, 4, TOTAL, `${artistName} · ${releaseTitle}`, "ARTIST & PRESS · RELEASE EPK", "Official Release Press Kit", false);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("ABOUT THE ARTIST", M, 76);
  pdf.setFont("times", "bold");
  pdf.setFontSize(34);
  pdf.setTextColor(11, 11, 11);
  pdf.text(artistName, M, 114);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(32, 30, 28);
  pdf.text(pdf.splitTextToSize(shortBio || "Add your artist biography in Artist DNA.", CW).slice(0, 20) as string[], M, 160);

  pdf.setDrawColor(200, 194, 184);
  pdf.line(M, H - 150, W - M, H - 150);
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 30, 30);
  pdf.text("PRESS, RADIO & BOOKING INQUIRIES", M, H - 126);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(11, 11, 11);
  pdf.text(String(ctx.ownerName || artistName), M, H - 102);
  if (ctx.email) {
    pdf.textWithLink(String(ctx.email), M + 180, H - 102, { url: `mailto:${ctx.email}` });
  }
  if (safeHref(ctx.website)) {
    pdf.textWithLink(String(ctx.website), M + 360, H - 102, { url: safeHref(ctx.website)! });
  }

  return pdf;
}

export async function exportGeneratedDocumentPdf(
  document: Partial<GeneratedDocumentDto> & Record<string, any>
): Promise<void> {
  const template = (document.templateSnapshot || {}) as any;
  const archetype = resolveDocumentArchetype(template.id || document.templateId, template.documentType);

  if (archetype.id === "artist-epk") {
    const pdf = await generateArtistEpkPdf(document);
    pdf.save(`${slugify(document.title || "artist-epk")}.pdf`);
    return;
  }

  if (archetype.id === "artist-release-onesheet") {
    const pdf = await generateReleaseEpkPdf(document);
    pdf.save(`${slugify(document.title || "release-epk")}.pdf`);
    return;
  }

  const identity = (document.identitySnapshot || {}) as any;
  const values = (document.resolvedValues || {}) as Record<string, string>;
  const getVal = (key: string) => String(values[key] ?? "").trim();
  const tokens = resolveVisualTokens(template, identity, document.designFamily);
  const [ar, ag, ab] = hexToRgb(tokens.accent);
  const [sr, sg, sb] = hexToRgb(tokens.secondary);
  const [bgR, bgG, bgB] = hexToRgb(tokens.family.surfaceTint || "#FFFFFF");

  const isLetter = document.pageFormat === "Letter";
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: isLetter ? "letter" : "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  const displayName = String(identity.displayName || getVal("organizationName") || getVal("stageName") || "KeedoHub Workspace");
  const ownerName = String(identity.ownerName || getVal("issuedBy") || "Authorized Signatory");
  const currency = getVal("currency") || identity.currency || "USD";
  const refNum = getVal("reference") || document.id || "DRAFT";
  const issueDate =
    getVal("date") ||
    getVal("effectiveDate") ||
    getVal("dispatchDate") ||
    String(document.approvedAt || document.updatedAt || new Date().toISOString()).slice(0, 10);
  const isDark = archetype.isDarkTheme;
  const inkRgb: [number, number, number] = isDark ? [245, 242, 235] : [15, 23, 42];
  const bodyInkRgb: [number, number, number] = isDark ? [220, 224, 232] : [30, 41, 59];
  const mutedRgb: [number, number, number] = isDark ? [154, 163, 178] : [100, 116, 139];
  const hairlineRgb: [number, number, number] = isDark ? [55, 65, 81] : [214, 219, 226];

  const paintPageBackground = () => {
    if (isDark) {
      pdf.setFillColor(17, 18, 22);
      pdf.rect(0, 0, pageWidth, pageHeight, "F");
    } else if (bgR !== 255 || bgG !== 255 || bgB !== 255) {
      pdf.setFillColor(bgR, bgG, bgB);
      pdf.rect(0, 0, pageWidth, pageHeight, "F");
    }
    pdf.setFillColor(ar, ag, ab);
    pdf.rect(0, 0, pageWidth, 5, "F");
  };

  paintPageBackground();

  let y = 46;
  const ensureSpace = (needed = 44) => {
    if (y + needed > pageHeight - 56) {
      pdf.addPage();
      paintPageBackground();
      y = 46;
    }
  };

  const drawWrappedText = (
    text: string,
    x: number,
    startY: number,
    width: number,
    lineHeight = 14.5,
    fontSize = 10,
    color: [number, number, number] = bodyInkRgb,
    style: "normal" | "bold" | "italic" = "normal",
    fontName: "helvetica" | "times" | "courier" = "helvetica"
  ): number => {
    if (!text) return startY;
    pdf.setFont(fontName, style);
    pdf.setFontSize(fontSize);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(text, width) as string[];
    let curY = startY;
    for (const line of lines) {
      if (curY + lineHeight > pageHeight - 56) {
        pdf.addPage();
        paintPageBackground();
        curY = 46;
        pdf.setFont(fontName, style);
        pdf.setFontSize(fontSize);
        pdf.setTextColor(...color);
      }
      pdf.text(line, x, curY);
      curY += lineHeight;
    }
    return curY;
  };

  const drawDoubleRule = (atY: number) => {
    pdf.setDrawColor(ar, ag, ab);
    pdf.setLineWidth(1.8);
    pdf.line(margin, atY, pageWidth - margin, atY);
    pdf.setDrawColor(sr, sg, sb);
    pdf.setLineWidth(0.7);
    pdf.line(margin, atY + 4, pageWidth - margin, atY + 4);
  };

  const drawDualSignatures = (
    leftName: string,
    leftRole: string,
    rightName: string,
    rightRole: string
  ) => {
    ensureSpace(88);
    y += 14;
    const colW = (maxWidth - 36) / 2;
    const rx = margin + colW + 36;
    pdf.setDrawColor(...mutedRgb);
    pdf.setLineWidth(0.8);
    pdf.line(margin, y + 28, margin + colW, y + 28);
    pdf.line(rx, y + 28, rx + colW, y + 28);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(...inkRgb);
    pdf.text(leftName || "Authorized Party", margin, y + 43);
    pdf.text(rightName || "Counterparty Signatory", rx, y + 43);
    pdf.setFont("courier", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(leftRole, margin, y + 55);
    pdf.text(rightRole, rx, y + 55);
    y += 66;
  };

  const writeLabelBlock = (label: string, content: string, x = margin, w = maxWidth) => {
    if (!content) return;
    ensureSpace(46);
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(label.toUpperCase(), x, y);
    y += 13;
    y = drawWrappedText(content, x, y, w, 14.5, 10, bodyInkRgb, "normal", "helvetica");
    y += 10;
  };

  if (archetype.layoutMode === "editorial-monograph") {
    // AR-02 Professional Artist Biography — Two-Column Monograph + Right Rail
    const portrait = await loadImageAsDataUrl(identity.logoUrl || identity.approvedImages?.[0]?.url);
    const headerTextW = portrait ? maxWidth - 96 : maxWidth;

    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · ${(getVal("genre") || identity.sector || "RECORDING ARTIST").toUpperCase()}`, margin, y);
    y += 22;

    pdf.setFont("times", "bold");
    pdf.setFontSize(26);
    pdf.setTextColor(...inkRgb);
    const nameLines = pdf.splitTextToSize(getVal("stageName") || displayName, headerTextW) as string[];
    pdf.text(nameLines, margin, y);
    if (portrait) {
      try {
        pdf.addImage(portrait.dataUrl, portrait.format, pageWidth - margin - 76, 36, 76, 76, undefined, "FAST");
        pdf.setDrawColor(ar, ag, ab);
        pdf.setLineWidth(1);
        pdf.rect(pageWidth - margin - 76, 36, 76, 76);
      } catch {
        // Ignore broken image frame cleanly
      }
    }
    y += nameLines.length * 26 + 4;
    if (identity.tagline || identity.address) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(...mutedRgb);
      pdf.text([identity.tagline, identity.address].filter(Boolean).join(" · "), margin, y);
      y += 14;
    }
    const ruleY = Math.max(y + 4, portrait ? 124 : y + 4);
    pdf.setDrawColor(ar, ag, ab);
    pdf.setLineWidth(1.6);
    pdf.line(margin, ruleY, pageWidth - margin, ruleY);
    y = ruleY + 24;

    const leftW = maxWidth * 0.62;
    const rightX = margin + leftW + 22;
    const rightW = maxWidth - leftW - 22;
    let rightY = y;

    const drawRailCard = (title: string, text: string) => {
      if (!text) return;
      pdf.setFont("courier", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(ar, ag, ab);
      const bodyLines = pdf.splitTextToSize(text, rightW - 20) as string[];
      const cardH = Math.max(54, 28 + bodyLines.length * 12.5);
      if (rightY + cardH > pageHeight - 60) return;
      pdf.setDrawColor(...hairlineRgb);
      pdf.setFillColor(isDark ? 26 : 255, isDark ? 28 : 255, isDark ? 34 : 255);
      pdf.roundedRect(rightX, rightY, rightW, cardH, 4, 4, "FD");
      pdf.text(title.toUpperCase(), rightX + 10, rightY + 15);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(...bodyInkRgb);
      pdf.text(bodyLines, rightX + 10, rightY + 28);
      rightY += cardH + 12;
    };

    drawRailCard("Discography", getVal("discography") || identity.discography || "Selected Releases");
    if (identity.highlights) {
      drawRailCard("Career Highlights", identity.highlights);
    }
    drawRailCard(
      "Representation",
      [getVal("bookingContact") || ownerName, identity.email, identity.phone, identity.website].filter(Boolean).join("\n")
    );

    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(ar, ag, ab);
    pdf.text("ARTISTIC NARRATIVE & POSITIONING", margin, y);
    y += 14;
    y = drawWrappedText(getVal("bio") || identity.bio || "—", margin, y, leftW, 14.5, 10, bodyInkRgb, "normal", "helvetica");
    y += 16;

    const sonicText =
      getVal("sonicSignature") ||
      [identity.soundDescription, identity.visualDirection].filter(Boolean).join("\n\n");
    if (sonicText) {
      ensureSpace(46);
      pdf.setFont("courier", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(ar, ag, ab);
      pdf.text("SONIC & VISUAL WORLDBUILDING", margin, y);
      y += 14;
      y = drawWrappedText(sonicText, margin, y, leftW, 14.5, 10, bodyInkRgb, "normal", "helvetica");
    }
    y = Math.max(y, rightY);
  } else if (archetype.layoutMode === "press-wire") {
    // AR-03 Official Press Release — Newsroom Header + Artwork + Media Wire Box
    const coverThumb = await loadImageAsDataUrl(identity.releaseCoverUrl);
    pdf.setFillColor(ar, ag, ab);
    pdf.roundedRect(margin, y - 10, 142, 20, 2, 2, "F");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(255, 255, 255);
    pdf.text("FOR IMMEDIATE RELEASE", margin + 8, y + 3);

    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(`${issueDate} · ${getVal("stageName") || displayName}`, pageWidth - margin, y + 3, { align: "right" });
    y += 20;
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(1.6);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 24;

    const headW = coverThumb ? maxWidth - 96 : maxWidth;
    if (coverThumb) {
      try {
        pdf.addImage(coverThumb.dataUrl, coverThumb.format, pageWidth - margin - 82, y - 10, 82, 82, undefined, "FAST");
        pdf.setDrawColor(...hairlineRgb);
        pdf.rect(pageWidth - margin - 82, y - 10, 82, 82);
      } catch {
        // ignore broken image
      }
    }

    y = drawWrappedText(
      getVal("headline") || getVal("title") || document.title || template.name || displayName,
      margin,
      y,
      headW,
      24,
      20,
      inkRgb,
      "bold",
      "times"
    );
    if (getVal("subheadline")) {
      y += 4;
      y = drawWrappedText(getVal("subheadline"), margin, y, headW, 16, 11.5, mutedRgb, "italic", "times");
    }
    if (coverThumb && y < 185) y = 185;
    y += 14;
    pdf.setDrawColor(...hairlineRgb);
    pdf.setLineWidth(0.6);
    pdf.line(margin, y - 6, pageWidth - margin, y - 6);
    y += 8;

    y = drawWrappedText(getVal("pressBody") || "—", margin, y, maxWidth, 15, 10.5, bodyInkRgb, "normal", "helvetica");
    y += 16;

    const mediaBlock = getVal("mediaAssets");
    if (mediaBlock) {
      const mLines = pdf.splitTextToSize(mediaBlock, maxWidth - 24) as string[];
      const boxH = 34 + mLines.length * 14;
      ensureSpace(boxH + 12);
      pdf.setFillColor(241, 244, 248);
      pdf.rect(margin, y, maxWidth, boxH, "F");
      pdf.setFillColor(ar, ag, ab);
      pdf.rect(margin, y, 3.5, boxH, "F");
      pdf.setFont("courier", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(ar, ag, ab);
      pdf.text("APPROVED MEDIA & AUDIO LINKS", margin + 14, y + 16);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(...bodyInkRgb);
      let my = y + 30;
      for (const ml of mLines) {
        const urlMatch = ml.match(/https?:\/\/\S+/i);
        if (urlMatch && safeHref(urlMatch[0])) {
          pdf.textWithLink(ml, margin + 14, my, { url: safeHref(urlMatch[0])! });
        } else {
          pdf.text(ml, margin + 14, my);
        }
        my += 14;
      }
      y += boxH + 12;
    }
  } else if (archetype.layoutMode === "legal-covenant") {
    // AR-05 Music Collaboration Agreement, AR-07 Artist Management Agreement & Legal Covenants
    const counterparty = getVal("clientName") || getVal("recipientName") || "Counterparty";
    const docHeading = getVal("title") || template.name || displayName;
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · ${archetype.classificationLabel}`, pageWidth / 2, y, { align: "center" });
    y += 20;
    pdf.setFont("times", "bold");
    pdf.setFontSize(20);
    pdf.setTextColor(...inkRgb);
    const titleLines = pdf.splitTextToSize(docHeading, maxWidth) as string[];
    pdf.text(titleLines, pageWidth / 2, y, { align: "center" });
    y += titleLines.length * 22;
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(`Ref ${refNum} · Effective ${issueDate}`, pageWidth / 2, y, { align: "center" });
    y += 12;
    drawDoubleRule(y);
    y += 22;

    y = drawWrappedText(
      `Entered between ${displayName} ("First Party") and ${counterparty} ("Counterparty") on ${issueDate}.`,
      margin,
      y,
      maxWidth,
      14.5,
      10,
      inkRgb,
      "normal",
      "helvetica"
    );
    y += 12;

    const clauses =
      archetype.id === "brand-nda"
        ? [
            { n: "Clause 1 — Confidential Purpose", t: getVal("purpose") || "Protection of confidential business, product, and creative assets." },
            { n: "Clause 2 — Non-Disclosure Covenant", t: getVal("confidentiality") || "Receiving Party agrees not to disclose or reproduce Confidential Information outside authorized team members." },
            { n: "Clause 3 — Survival & Term", t: `Confidentiality covenant binds parties for ${getVal("termYears") || getVal("term") || "3 Years"} from ${issueDate}.` },
            { n: "Clause 4 — Governing Law", t: `Governed by the laws of ${getVal("jurisdiction") || "agreed jurisdiction"}.` },
          ]
        : archetype.id === "artist-collaboration-agreement"
        ? [
            { n: "Clause 1 — Creative Deliverables", t: getVal("deliverables") || getVal("scope") || "Agreed songwriting, vocal, production, and visual master contributions." },
            { n: "Clause 2 — Fees & Royalty Splits", t: getVal("fees") || getVal("compensation") || "Production compensation and publishing/master participation." },
            { n: "Clause 3 — Ownership & Credits", t: getVal("ipTerms") || "Ownership remains apportioned per executed split sheet." },
            { n: "Clause 4 — Dispute Resolution", t: getVal("disputeVenue") || "Mediation followed by binding arbitration." },
          ]
        : [
            { n: "Clause 1 — Scope & Mandate", t: getVal("scope") || "Defined creative or managerial engagement scope." },
            { n: "Clause 2 — Compensation & Accounting", t: getVal("paymentTerms") || getVal("compensation") || "Payment schedule, commission rates, and statement intervals." },
            { n: "Clause 3 — Intellectual Property", t: getVal("ipClause") || getVal("ipTerms") || "Transfer/licensing of rights upon full settlement." },
            { n: "Clause 4 — Term & Termination", t: getVal("termination") || getVal("confidentiality") || "Notice period and survival of accrued obligations." },
          ];

    for (const c of clauses) {
      ensureSpace(48);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(ar, ag, ab);
      pdf.text(c.n, margin, y);
      y += 14;
      y = drawWrappedText(c.t, margin, y, maxWidth, 14, 9.8, bodyInkRgb, "normal", "helvetica");
      y += 6;
      pdf.setDrawColor(...hairlineRgb);
      pdf.setLineWidth(0.5);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 14;
    }

    drawDualSignatures(ownerName, `For ${displayName}`, counterparty, "Authorized Execution");
  } else if (archetype.layoutMode === "split-ledger") {
    // AR-06 Track Credits & Split Sheet
    const splits = parseSplitSheet(getVal("splitsTable"), ownerName);
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · SONGWRITER & MASTER SPLIT SHEET`, pageWidth / 2, y, { align: "center" });
    y += 20;
    pdf.setFont("times", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(...inkRgb);
    pdf.text(getVal("trackTitle") || identity.releaseTitle || "Musical Work", pageWidth / 2, y, { align: "center" });
    y += 16;
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(`Ref: ${refNum} · Date: ${issueDate} · ${getVal("stageName") || displayName}`, pageWidth / 2, y, { align: "center" });
    y += 12;
    drawDoubleRule(y);
    y += 20;

    ensureSpace(64);
    pdf.setFillColor(15, 23, 42);
    pdf.rect(margin, y, maxWidth, 24, "F");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(255, 255, 255);
    pdf.text("CONTRIBUTOR", margin + 8, y + 15);
    pdf.text("ROLE", margin + 172, y + 15);
    pdf.text("PUB %", margin + maxWidth - 135, y + 15, { align: "right" });
    pdf.text("MASTER %", margin + maxWidth - 75, y + 15, { align: "right" });
    pdf.text("PRO", margin + maxWidth - 8, y + 15, { align: "right" });
    y += 24;

    for (const r of splits.rows) {
      ensureSpace(24);
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(...hairlineRgb);
      pdf.rect(margin, y, maxWidth, 22, "FD");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text(r.name.slice(0, 26), margin + 8, y + 14);
      pdf.setFont("helvetica", "normal");
      pdf.text(r.role.slice(0, 24), margin + 172, y + 14);
      pdf.text(`${r.publishingPct}%`, margin + maxWidth - 135, y + 14, { align: "right" });
      pdf.text(`${r.masterPct}%`, margin + maxWidth - 75, y + 14, { align: "right" });
      pdf.setFont("courier", "normal");
      pdf.setFontSize(8.5);
      pdf.text((r.pro || "—").slice(0, 12), margin + maxWidth - 8, y + 14, { align: "right" });
      y += 22;
    }

    ensureSpace(28);
    pdf.setFillColor(241, 245, 249);
    pdf.setDrawColor(...hairlineRgb);
    pdf.rect(margin, y, maxWidth, 24, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(
      `Ownership Totals (${splits.isBalanced ? "100% Balanced" : "Check Imbalance"})`,
      margin + 8,
      y + 15
    );
    pdf.text(`${splits.totalPublishingPct}%`, margin + maxWidth - 135, y + 15, { align: "right" });
    pdf.text(`${splits.totalMasterPct}%`, margin + maxWidth - 75, y + 15, { align: "right" });
    y += 38;

    if (getVal("ipTerms")) {
      pdf.setDrawColor(...hairlineRgb);
      const tLines = pdf.splitTextToSize(getVal("ipTerms"), maxWidth - 20) as string[];
      const bH = 30 + tLines.length * 13.5;
      ensureSpace(bH + 12);
      pdf.roundedRect(margin, y, maxWidth, bH, 4, 4);
      pdf.setFont("courier", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(ar, ag, ab);
      pdf.text("ADMINISTRATION TERMS", margin + 10, y + 15);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(...bodyInkRgb);
      pdf.text(tLines, margin + 10, y + 28);
      y += bH + 12;
    }

    drawDualSignatures(
      splits.rows[0]?.name || ownerName,
      `Contributor 1 (${splits.rows[0]?.publishingPct || 50}% / ${splits.rows[0]?.masterPct || 50}%)`,
      splits.rows[1]?.name || "Collaborator",
      splits.rows[1]
        ? `Contributor 2 (${splits.rows[1].publishingPct}% / ${splits.rows[1].masterPct}%)`
        : "Counterparty Execution"
    );
  } else if (archetype.layoutMode === "performance-contract") {
    // AR-08 Performance Agreement — Centered Masthead + 2-Col Event Cards + Fee/Rider Cards + Signatures
    const counterparty = getVal("clientName") || getVal("recipientName") || "Promoter";
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · LIVE APPEARANCE CONTRACT`, pageWidth / 2, y, { align: "center" });
    y += 20;
    pdf.setFont("times", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(...inkRgb);
    pdf.text("Performance Agreement", pageWidth / 2, y, { align: "center" });
    y += 16;
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(`Booking #${refNum} · Artist: ${getVal("stageName") || displayName}`, pageWidth / 2, y, { align: "center" });
    y += 12;
    drawDoubleRule(y);
    y += 22;

    const cardW = (maxWidth - 14) / 2;
    pdf.setDrawColor(...hairlineRgb);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(margin, y, cardW, 56, 4, 4, "FD");
    pdf.roundedRect(margin + cardW + 14, y, cardW, 56, 4, 4, "FD");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text("DATE & CALL TIME", margin + 12, y + 16);
    pdf.text("VENUE & TERRITORY", margin + cardW + 26, y + 16);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(...inkRgb);
    pdf.text(pdf.splitTextToSize(getVal("eventDate") || "TBA", cardW - 24).slice(0, 2) as string[], margin + 12, y + 32);
    pdf.text(pdf.splitTextToSize(getVal("venue") || "TBA", cardW - 24).slice(0, 2) as string[], margin + cardW + 26, y + 32);
    y += 72;

    const drawBoxedSection = (title: string, text: string) => {
      if (!text) return;
      const lines = pdf.splitTextToSize(text, maxWidth - 24) as string[];
      const boxH = 34 + lines.length * 14;
      ensureSpace(boxH + 12);
      pdf.setDrawColor(...hairlineRgb);
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(margin, y, maxWidth, boxH, 4, 4, "FD");
      pdf.setFont("courier", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(ar, ag, ab);
      pdf.text(title.toUpperCase(), margin + 12, y + 17);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.8);
      pdf.setTextColor(...bodyInkRgb);
      pdf.text(lines, margin + 12, y + 32);
      y += boxH + 14;
    };

    drawBoxedSection("Fee, Deposit & Travel Terms", getVal("feeAndTerms") || "—");
    drawBoxedSection("Stage, Audio & Hospitality Rider", getVal("techRider"));
    drawDualSignatures(
      getVal("stageName") || ownerName,
      "Artist / Authorized Agent",
      counterparty,
      "Authorized Venue / Promoter"
    );
  } else if (archetype.layoutMode === "commercial-proposal") {
    // AR-09 Booking & Performance Profile — Vertical Accent Spine + Numbered 01..04 Sections + Signatures
    const counterparty = getVal("clientName") || getVal("recipientName");
    const spineW = 18;
    const drawSpine = () => {
      pdf.setFillColor(ar, ag, ab);
      pdf.rect(margin, 36, spineW, pageHeight - 92, "F");
      pdf.setFont("courier", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(255, 255, 255);
      pdf.text(archetype.classificationCode, margin + 12, 54 + 48, { angle: 90 });
    };
    drawSpine();

    const contentX = margin + spineW + 18;
    const contentW = maxWidth - spineW - 18;
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationLabel} · VALID: ${getVal("validity") || "30 Days"}`, contentX, y);
    y += 20;
    y = drawWrappedText(getVal("title") || document.title || template.name || displayName, contentX, y, contentW, 24, 19, inkRgb, "bold", "times");
    if (counterparty) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(...mutedRgb);
      pdf.text(`Prepared for ${counterparty}`, contentX, y);
      y += 16;
    } else {
      y += 8;
    }

    // 01 Strategic Objective card
    const objText = getVal("summary") || getVal("executiveSummary") || identity.valueProposition || identity.bio || "—";
    const objLines = pdf.splitTextToSize(objText, contentW - 22) as string[];
    const objH = 34 + objLines.length * 14;
    ensureSpace(objH + 14);
    pdf.setDrawColor(...hairlineRgb);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(contentX, y, contentW, objH, 4, 4, "FD");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(ar, ag, ab);
    pdf.text("01 · STRATEGIC OBJECTIVE & SUMMARY", contentX + 11, y + 17);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.8);
    pdf.setTextColor(...bodyInkRgb);
    pdf.text(objLines, contentX + 11, y + 32);
    y += objH + 14;

    // 02 & 03 Side-by-Side Cards
    const halfW = (contentW - 12) / 2;
    const scopeLines = pdf.splitTextToSize(getVal("scope") || "—", halfW - 20) as string[];
    const timeLines = pdf.splitTextToSize(getVal("timeline") || "—", halfW - 20) as string[];
    const gridH = Math.max(70, 34 + Math.max(scopeLines.length, timeLines.length) * 13.5);
    ensureSpace(gridH + 14);
    pdf.setDrawColor(...hairlineRgb);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(contentX, y, halfW, gridH, 4, 4, "FD");
    pdf.roundedRect(contentX + halfW + 12, y, halfW, gridH, 4, 4, "FD");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text("02 · SCOPE & DELIVERABLES", contentX + 10, y + 16);
    pdf.text("03 · ROLLOUT & MILESTONES", contentX + halfW + 22, y + 16);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.2);
    pdf.setTextColor(...bodyInkRgb);
    pdf.text(scopeLines, contentX + 10, y + 30);
    pdf.text(timeLines, contentX + halfW + 22, y + 30);
    y += gridH + 14;

    // 04 Investment Shaded Callout
    const invText = getVal("pricing") || getVal("investment") || getVal("paymentTerms") || "As itemized in approved brief.";
    const invLines = pdf.splitTextToSize(invText, contentW - 26) as string[];
    const invH = 34 + invLines.length * 14;
    ensureSpace(invH + 20);
    pdf.setFillColor(241, 244, 248);
    pdf.rect(contentX, y, contentW, invH, "F");
    pdf.setFillColor(ar, ag, ab);
    pdf.rect(contentX, y, 4, invH, "F");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(ar, ag, ab);
    pdf.text("04 · COMMERCIAL INVESTMENT & TERMS", contentX + 14, y + 17);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.8);
    pdf.setTextColor(...inkRgb);
    pdf.text(invLines, contentX + 14, y + 32);
    y += invH + 18;

    drawDualSignatures(
      ownerName,
      `For ${displayName}`,
      counterparty || "Client Authorized Signatory",
      "Acceptance Signature"
    );
  } else if (archetype.layoutMode === "technical-rider") {
    // AR-10 Artist Tour and Technical Rider — Bold Underline + Checkboxes + Hospitality Notes + Technical Sign-off
    const counterparty = getVal("clientName") || getVal("recipientName") || "Production Contact";
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · STAGE & TECHNICAL RIDER`, margin, y);
    y += 20;
    pdf.setFont("times", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(...inkRgb);
    pdf.text(`${getVal("stageName") || displayName} — Production Manifest`, margin, y);
    y += 16;
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(`Ref ${refNum} · Venue / Promoter: ${counterparty}`, margin, y);
    y += 10;
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(1.8);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 22;

    const items = (getVal("manifest") || getVal("lineItems") || "Stage Plot, FOH Mixing Console, In-Ear Monitoring & Backline")
      .split(/\r?\n/)
      .filter(Boolean);
    for (const itemLine of items) {
      const wrapped = pdf.splitTextToSize(itemLine, maxWidth - 26) as string[];
      ensureSpace(wrapped.length * 14 + 14);
      pdf.setDrawColor(ar, ag, ab);
      pdf.setLineWidth(1.3);
      pdf.rect(margin, y - 8, 9, 9);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(...bodyInkRgb);
      pdf.text(wrapped, margin + 18, y);
      y += wrapped.length * 14 + 6;
      pdf.setDrawColor(...hairlineRgb);
      pdf.setLineWidth(0.5);
      pdf.line(margin, y - 2, pageWidth - margin, y - 2);
      y += 8;
    }

    if (getVal("notes")) {
      y += 8;
      const nLines = pdf.splitTextToSize(getVal("notes"), maxWidth - 22) as string[];
      const bH = 34 + nLines.length * 14;
      ensureSpace(bH + 12);
      pdf.setDrawColor(...hairlineRgb);
      pdf.roundedRect(margin, y, maxWidth, bH, 4, 4);
      pdf.setFont("courier", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(ar, ag, ab);
      pdf.text("HOSPITALITY, SECURITY & SOUNDCHECK NOTES", margin + 11, y + 16);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(...bodyInkRgb);
      pdf.text(nLines, margin + 11, y + 30);
      y += bH + 10;
    }

    drawDualSignatures(
      ownerName,
      "Tour / Production Manager",
      getVal("receivedBy") || counterparty || "Venue Technical Lead",
      "Site Technical Sign-Off"
    );
  } else if (archetype.layoutMode === "financial-table") {
    const summary = computeFinancialSummary(getVal("lineItems"), getVal("taxRate"), currency);
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · ${archetype.defaultBadge}`, margin, y);
    y += 18;
    pdf.setFont("times", "bold");
    pdf.setFontSize(20);
    pdf.setTextColor(...inkRgb);
    pdf.text(displayName, margin, y);
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(`Ref: ${refNum} · Date: ${issueDate}`, pageWidth - margin, y, { align: "right" });
    y += 14;
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(1.5);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 18;

    writeLabelBlock("Counterparty / Client", `${getVal("clientName") || getVal("recipientName") || "Client"}${getVal("clientEmail") || getVal("recipientEmail") ? ` (${getVal("clientEmail") || getVal("recipientEmail")})` : ""}`);
    ensureSpace(50);
    pdf.setFillColor(15, 23, 42);
    pdf.rect(margin, y, maxWidth, 22, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(255, 255, 255);
    pdf.text("DESCRIPTION", margin + 8, y + 14);
    pdf.text("QTY", margin + maxWidth - 190, y + 14, { align: "right" });
    pdf.text("RATE", margin + maxWidth - 95, y + 14, { align: "right" });
    pdf.text("TOTAL", margin + maxWidth - 8, y + 14, { align: "right" });
    y += 26;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    for (const row of summary.rows) {
      ensureSpace(22);
      pdf.setTextColor(15, 23, 42);
      const descLines = pdf.splitTextToSize(row.description, maxWidth - 220) as string[];
      pdf.text(descLines[0] || row.description, margin + 8, y + 10);
      pdf.text(String(row.qty), margin + maxWidth - 190, y + 10, { align: "right" });
      pdf.text(formatMoney(row.unitPrice, summary.currency), margin + maxWidth - 95, y + 10, { align: "right" });
      pdf.text(formatMoney(row.lineTotal, summary.currency), margin + maxWidth - 8, y + 10, { align: "right" });
      y += 20;
    }
    y += 12;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(`Grand Total: ${formatMoney(summary.grandTotal, summary.currency)}`, pageWidth - margin, y, { align: "right" });
    y += 24;
  } else if (archetype.layoutMode === "settlement-voucher") {
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · SETTLEMENT VOUCHER`, margin, y);
    y += 18;
    pdf.setFont("times", "bold");
    pdf.setFontSize(20);
    pdf.setTextColor(...inkRgb);
    pdf.text(displayName, margin, y);
    y += 22;
    writeLabelBlock("Amount Settled", getVal("amountPaid") || formatMoney(0, currency));
    writeLabelBlock("Received From", getVal("clientName") || getVal("recipientName") || "Payer");
    writeLabelBlock("Payment Purpose", getVal("paymentPurpose") || getVal("paymentFor") || "—");
    drawDualSignatures(ownerName, `Issuing Officer · ${displayName}`, getVal("clientName") || "Payer", "Acknowledged");
  } else if (archetype.layoutMode === "stationery-suite") {
    pdf.setFont("courier", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · IDENTITY STATIONERY SUITE`, margin, y);
    y += 24;
    ensureSpace(160);
    pdf.setFillColor(sr, sg, sb);
    pdf.roundedRect(margin, y, 250, 142, 6, 6, "F");
    pdf.setFillColor(ar, ag, ab);
    pdf.rect(margin, y, 250, 4, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text(displayName, margin + 18, y + 36);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.text(identity.tagline || "Artist Identity", margin + 18, y + 96);
    y += 168;
  } else {
    pdf.setFont("courier", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(`${archetype.classificationCode} · ${archetype.classificationLabel}`, margin, y);
    y += 18;
    pdf.setFont("times", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(...inkRgb);
    const titleText = String(getVal("title") || getVal("trackTitle") || getVal("headline") || document.title || template.name || displayName);
    y = drawWrappedText(titleText, margin, y, maxWidth, 24, 20, inkRgb, "bold", "times");
    pdf.setFont("courier", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(...mutedRgb);
    pdf.text(`${displayName} · Ref: ${refNum} · ${issueDate}`, margin, y + 4);
    y += 18;
    pdf.setDrawColor(ar, ag, ab);
    pdf.setLineWidth(1.5);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 22;

    for (const field of template.fields || []) {
      const val = getVal(field.key);
      if (!val) continue;
      writeLabelBlock(field.label, val);
    }
    if (archetype.requiresSignatures) {
      drawDualSignatures(ownerName, `For ${displayName}`, getVal("clientName") || getVal("recipientName") || "Counterparty Signatory", "Authorized Execution");
    }
  }

  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    pdf.setPage(i);
    pdf.setDrawColor(...hairlineRgb);
    pdf.setLineWidth(0.5);
    pdf.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);
    pdf.setFont("courier", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(...mutedRgb);
    pdf.text(
      `${identity.email || identity.website || displayName} · Auth ${document.id || refNum}`,
      margin,
      pageHeight - 22
    );
    pdf.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 22, { align: "right" });
  }

  pdf.save(`${slugify(document.title || "keedohub-document")}.pdf`);
}

export async function exportAuthorizedDocumentPdf(
  workspaceId: string,
  docId: string,
  _element?: HTMLElement | null
): Promise<void> {
  const { document } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  await exportGeneratedDocumentPdf(document);
}

export async function downloadAuthorizedDocumentHtmlFile(
  workspaceId: string,
  docId: string
): Promise<void> {
  const { document, html } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement("a");
  a.href = url;
  a.download = `${slugify(document.title)}.html`;
  window.document.body.appendChild(a);
  a.click();
  window.document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function printAuthorizedDocumentById(
  workspaceId: string,
  docId: string
): Promise<void> {
  const { html } = await api.documentStudio.downloadGeneratedDocument(workspaceId, docId);
  const iframe = window.document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.srcdoc = html;
  window.document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  };
}
