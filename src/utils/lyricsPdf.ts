import { jsPDF } from "jspdf";

export interface LyricsPdfInput {
  songTitle: string;
  artistName: string;
  language: string;
  bpm: number;
  explicit: boolean;
  docStatus: string;
  timingStatusLabel: string;
  writers?: string;
  rawLyrics: string;
}

export interface LyricsPdfFonts {
  regularBase64: string;
  boldBase64: string;
}

const NOTO_REGULAR_URL = "/fonts/NotoSans-Regular.ttf";
const NOTO_BOLD_URL = "/fonts/NotoSans-Bold.ttf";
const FONT_FAMILY = "NotoSansUnicode";

let cachedFontsPromise: Promise<LyricsPdfFonts> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Unicode PDF font unavailable (${url} returned HTTP ${response.status}). Export .TXT for lossless UTF-8 text.`
    );
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength < 10000) {
    throw new Error(`Unicode PDF font payload is invalid (${url}).`);
  }
  return arrayBufferToBase64(buffer);
}

export async function loadBrowserNotoFonts(): Promise<LyricsPdfFonts> {
  if (!cachedFontsPromise) {
    cachedFontsPromise = Promise.all([
      fetchFontBase64(NOTO_REGULAR_URL),
      fetchFontBase64(NOTO_BOLD_URL),
    ]).then(([regularBase64, boldBase64]) => ({ regularBase64, boldBase64 }));
  }
  try {
    return await cachedFontsPromise;
  } catch (err) {
    cachedFontsPromise = null;
    throw err;
  }
}

function normalizeUnicode(text: string): string {
  return String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").normalize("NFC");
}

/**
 * Generates an A4 Unicode PDF lyric sheet using embedded SIL OFL 1.1 Noto Sans fonts.
 * Preserves Nigerian English, Nigerian Pidgin, Yoruba (Ọ/ọ/Ẹ/ẹ/Ṣ/ṣ + tonal marks),
 * Igbo (Ị/ị/Ụ/ụ/Ṅ/ṅ), and Hausa (Ɓ/ɓ/Ɗ/ɗ/Ƙ/ƙ/Ƴ/ƴ) without corrupting glyphs.
 */
export function buildUnicodeLyricsPdf(input: LyricsPdfInput, fonts: LyricsPdfFonts): jsPDF {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });

  pdf.addFileToVFS("NotoSans-Regular.ttf", fonts.regularBase64);
  pdf.addFont("NotoSans-Regular.ttf", FONT_FAMILY, "normal", "Identity-H");
  pdf.addFileToVFS("NotoSans-Bold.ttf", fonts.boldBase64);
  pdf.addFont("NotoSans-Bold.ttf", FONT_FAMILY, "bold", "Identity-H");

  const title = normalizeUnicode(input.songTitle || "Untitled Lyrics").toUpperCase();
  const artist = normalizeUnicode(input.artistName || "Artist");
  const language = normalizeUnicode(input.language || "English");
  const timingLabel = normalizeUnicode(input.timingStatusLabel || "Untimed");
  const writers = normalizeUnicode(input.writers || "").trim();
  const body = normalizeUnicode(input.rawLyrics);

  pdf.setFont(FONT_FAMILY, "bold");
  pdf.setFontSize(17);
  pdf.setTextColor(18);
  const titleLines = pdf.splitTextToSize(title, 495);
  let y = 56;
  for (const line of titleLines) {
    pdf.text(String(line), 48, y);
    y += 22;
  }

  pdf.setFont(FONT_FAMILY, "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(90);
  const metaLine = `${artist} · ${language} · ${input.bpm} BPM · ${input.explicit ? "Explicit" : "Clean"} · Status: ${String(input.docStatus || "draft").toUpperCase()} · Timing: ${timingLabel}`;
  const metaLines = pdf.splitTextToSize(metaLine, 495);
  for (const line of metaLines) {
    pdf.text(String(line), 48, y);
    y += 14;
  }

  if (writers) {
    const writerLines = pdf.splitTextToSize(`Songwriters: ${writers}`, 495);
    for (const line of writerLines) {
      pdf.text(String(line), 48, y);
      y += 14;
    }
  }

  y += 6;
  pdf.setDrawColor(210);
  pdf.line(48, y, 547, y);
  y += 22;

  pdf.setTextColor(25);
  pdf.setFontSize(11);
  const lines = body.split("\n");
  for (const rawLine of lines) {
    const isSectionHeader = /^\[.+\]$/.test(rawLine.trim());
    if (rawLine.trim() === "") {
      y += 10;
      if (y > 785) {
        pdf.addPage();
        y = 56;
      }
      continue;
    }
    pdf.setFont(FONT_FAMILY, isSectionHeader ? "bold" : "normal");
    pdf.setTextColor(isSectionHeader ? 18 : 30);
    const wrapped = pdf.splitTextToSize(rawLine, 495);
    for (const seg of wrapped) {
      if (y > 785) {
        pdf.addPage();
        y = 56;
      }
      pdf.text(String(seg), 48, y);
      y += 16;
    }
  }

  return pdf;
}

export async function exportUnicodeLyricsPdf(input: LyricsPdfInput): Promise<void> {
  const fonts = await loadBrowserNotoFonts();
  const pdf = buildUnicodeLyricsPdf(input, fonts);
  const slug = (input.songTitle || "lyrics")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "lyrics";
  pdf.save(`${slug}-lyric-sheet.pdf`);
}
