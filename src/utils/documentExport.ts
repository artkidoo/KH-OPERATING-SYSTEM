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
  const tokens = resolveVisualTokens(template, identity, document.designFamily);
  const [ar, ag, ab] = hexToRgb(tokens.accent);
  const [sr, sg, sb] = hexToRgb(tokens.secondary);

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
  const displayName = String(identity.displayName || values.organizationName || values.stageName || "KeedoHub Workspace");
  const ownerName = String(identity.ownerName || values.issuedBy || "Authorized Signatory");
  const currency = values.currency || identity.currency || "USD";
  const refNum = values.reference || document.id;
  const issueDate = values.date || values.effectiveDate || values.dispatchDate || String(document.approvedAt || "").slice(0, 10);

  let y = 52;
  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 54) {
      pdf.addPage();
      y = 52;
      if (archetype.isDarkTheme) {
        pdf.setFillColor(17, 18, 22);
        pdf.rect(0, 0, pageWidth, pageHeight, "F");
      }
    }
  };

  if (archetype.isDarkTheme) {
    pdf.setFillColor(17, 18, 22);
    pdf.rect(0, 0, pageWidth, pageHeight, "F");
  }

  pdf.setFillColor(ar, ag, ab);
  pdf.rect(0, 0, pageWidth, 6, "F");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(ar, ag, ab);
  pdf.text(`${archetype.classificationCode}  ·  ${archetype.classificationLabel}`, margin, y);
  y += 16;

  pdf.setFontSize(20);
  pdf.setTextColor(archetype.isDarkTheme ? 248 : 15, archetype.isDarkTheme ? 250 : 23, archetype.isDarkTheme ? 252 : 42);
  const titleText = String(values.title || values.trackTitle || values.headline || document.title || template.name || displayName);
  pdf.text(titleText, margin, y);
  y += 18;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(archetype.isDarkTheme ? 160 : 100, archetype.isDarkTheme ? 174 : 116, archetype.isDarkTheme ? 192 : 139);
  pdf.text(`${displayName}  ·  Ref: ${refNum}  ·  ${issueDate}`, margin, y);
  y += 14;

  pdf.setDrawColor(ar, ag, ab);
  pdf.setLineWidth(1.5);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 22;

  const writeSection = (label: string, content: string) => {
    if (!content) return;
    ensureSpace(46);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(ar, ag, ab);
    pdf.text(label.toUpperCase(), margin, y);
    y += 13;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10.5);
    pdf.setTextColor(archetype.isDarkTheme ? 226 : 30, archetype.isDarkTheme ? 232 : 41, archetype.isDarkTheme ? 240 : 59);
    const lines = pdf.splitTextToSize(content, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(16);
      pdf.text(line, margin, y);
      y += 14;
    }
    y += 10;
  };

  if (archetype.layoutMode === "financial-table") {
    const summary = computeFinancialSummary(values.lineItems, values.taxRate, currency);
    writeSection("Counterparty / Client", `${values.clientName || "Client"}${values.clientEmail ? ` (${values.clientEmail})` : ""}`);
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
  } else if (archetype.layoutMode === "split-ledger") {
    const splits = parseSplitSheet(values.splitsTable, ownerName);
    ensureSpace(50);
    pdf.setFillColor(15, 23, 42);
    pdf.rect(margin, y, maxWidth, 22, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(255, 255, 255);
    pdf.text("CONTRIBUTOR", margin + 8, y + 14);
    pdf.text("ROLE", margin + 170, y + 14);
    pdf.text("PUB %", margin + maxWidth - 135, y + 14, { align: "right" });
    pdf.text("MASTER %", margin + maxWidth - 75, y + 14, { align: "right" });
    pdf.text("PRO", margin + maxWidth - 8, y + 14, { align: "right" });
    y += 26;
    pdf.setFont("helvetica", "normal");
    for (const r of splits.rows) {
      ensureSpace(22);
      pdf.setTextColor(15, 23, 42);
      pdf.text(r.name, margin + 8, y + 10);
      pdf.text(r.role, margin + 170, y + 10);
      pdf.text(`${r.publishingPct}%`, margin + maxWidth - 135, y + 10, { align: "right" });
      pdf.text(`${r.masterPct}%`, margin + maxWidth - 75, y + 10, { align: "right" });
      pdf.text(r.pro, margin + maxWidth - 8, y + 10, { align: "right" });
      y += 20;
    }
    y += 8;
    pdf.setFont("helvetica", "bold");
    pdf.text(
      `Ownership Verification: ${splits.totalPublishingPct}% Publishing / ${splits.totalMasterPct}% Master (${splits.isBalanced ? "100% Balanced" : "Check Imbalance"})`,
      margin,
      y
    );
    y += 22;
    if (values.ipTerms) writeSection("Master & Publishing Terms", values.ipTerms);
  } else if (archetype.layoutMode === "rollout-matrix") {
    const milestones = parseRolloutMilestones(values.milestones);
    for (const m of milestones) {
      writeSection(`${m.phase} (${m.timing})`, m.deliverable);
    }
    if (values.dspStrategy) writeSection("DSP & Editorial Strategy", values.dspStrategy);
    if (values.teamCredits) writeSection("Team Credits", values.teamCredits);
  } else if (archetype.layoutMode === "stationery-suite") {
    ensureSpace(160);
    pdf.setFillColor(sr, sg, sb);
    pdf.roundedRect(margin, y, 240, 136, 6, 6, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text(displayName, margin + 16, y + 32);
    y += 160;
  } else {
    for (const field of template.fields || []) {
      const val = values[field.key];
      if (!val) continue;
      writeSection(field.label, val);
    }
  }

  if (archetype.requiresSignatures) {
    ensureSpace(80);
    y += 12;
    pdf.setDrawColor(100, 116, 139);
    pdf.setLineWidth(0.75);
    pdf.line(margin, y + 24, margin + 190, y + 24);
    pdf.line(margin + 250, y + 24, margin + 440, y + 24);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(archetype.isDarkTheme ? 248 : 15, archetype.isDarkTheme ? 250 : 23, archetype.isDarkTheme ? 252 : 42);
    pdf.text(ownerName, margin, y + 38);
    pdf.text(values.clientName || values.receivedBy || "Counterparty Signatory", margin + 250, y + 38);
  }

  const pageCount = pdf.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    pdf.setPage(i);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(120, 128, 140);
    pdf.text(`${displayName} · Authorized ${document.id}`, margin, pageHeight - 24);
    pdf.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 24, { align: "right" });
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
