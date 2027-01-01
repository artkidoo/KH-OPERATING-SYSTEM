/**
 * KeedoHub Lyrics Intelligence, Sectioning, Timing Honesty & UTF-8 Export Engine
 * -------------------------------------------------------------------------------
 * Shared pure TypeScript engine used by both client (LyricsStudioWorkbench) and server/tests.
 *
 * Key guarantees:
 * - Preserves exact artist wording and UTF-8 diacritics (Nigerian English, Pidgin, Yoruba,
 *   Igbo, Hausa, and code-switching).
 * - Never flags slang, Pidgin, or local Nigerian languages as grammar/spelling errors.
 * - Strictly distinguishes timing provenance: untimed, estimated, manually_verified,
 *   machine_aligned, and final_approved. Heuristic/BPM estimates are NEVER labeled verified.
 * - Discloses honestly that text-based rhyme/syllable analysis is deterministic heuristics,
 *   not acoustic forced alignment or phonetic transcription.
 */

export type LyricSectionType =
  | "intro"
  | "verse"
  | "pre_chorus"
  | "chorus"
  | "hook"
  | "bridge"
  | "outro"
  | "ad_libs"
  | "other";

export const LYRIC_SECTION_LABELS: Record<LyricSectionType, string> = {
  intro: "Intro",
  verse: "Verse",
  pre_chorus: "Pre-Chorus",
  chorus: "Chorus",
  hook: "Hook",
  bridge: "Bridge",
  outro: "Outro",
  ad_libs: "Ad-libs",
  other: "Section",
};

export type LyricTimingStatus =
  | "untimed"
  | "estimated"
  | "manually_verified"
  | "machine_aligned"
  | "final_approved";

export const LYRIC_TIMING_STATUS_META: Record<
  LyricTimingStatus,
  { label: string; shortLabel: string; verified: boolean; description: string }
> = {
  untimed: {
    label: "Untimed",
    shortLabel: "Untimed",
    verified: false,
    description: "No timestamps assigned yet.",
  },
  estimated: {
    label: "Estimated (Unverified)",
    shortLabel: "Estimated",
    verified: false,
    description: "Generated from BPM/heuristic spacing — must be verified against audio.",
  },
  manually_verified: {
    label: "Manually Verified",
    shortLabel: "Verified",
    verified: true,
    description: "Tapped or adjusted directly against audio playback by a human.",
  },
  machine_aligned: {
    label: "Machine-Aligned (Review)",
    shortLabel: "Aligned",
    verified: false,
    description: "Produced by an automated aligner — review before marking final.",
  },
  final_approved: {
    label: "Final Approved",
    shortLabel: "Final",
    verified: true,
    description: "Explicitly reviewed and approved for release exports.",
  },
};

export type LyricDocumentStatus = "draft" | "in_review" | "final";

export interface LyricWordCue {
  word: string;
  startMs: number;
  endMs?: number;
  status?: LyricTimingStatus;
}

export interface StructuredLyricLine {
  id: string;
  text: string;
  section?: string;
  sectionType?: LyricSectionType;
  timeMs: number | null;
  endMs?: number | null;
  timingStatus?: LyricTimingStatus;
  wordCues?: LyricWordCue[];
}

export interface StructuredLyricSection {
  id: string;
  type: LyricSectionType;
  label: string;
  lines: string[];
}

export interface LyricVersionSnapshot {
  id: string;
  label: string;
  rawLyrics: string;
  status: LyricDocumentStatus;
  timingStatus: LyricTimingStatus;
  createdAt: string;
  note?: string;
  source: "manual" | "autosave" | "ai_merge" | "restore";
}

export type LyricVisualBriefFormat =
  | "lyric_quote_artwork"
  | "illustrated_lyric_poster"
  | "social_lyric_graphic"
  | "typography_led_artwork"
  | "animated_lyric_concept"
  | "lyric_video_assets";

export const LYRIC_VISUAL_BRIEF_FORMATS: Array<{
  id: LyricVisualBriefFormat;
  label: string;
  aspectRatio: "1:1" | "4:5" | "9:16" | "16:9";
  description: string;
}> = [
  {
    id: "lyric_quote_artwork",
    label: "Lyric Quote Artwork",
    aspectRatio: "1:1",
    description: "Square illustrated quote card anchored in one standout lyric line.",
  },
  {
    id: "illustrated_lyric_poster",
    label: "Illustrated Lyric Poster",
    aspectRatio: "4:5",
    description: "Editorial 4:5 poster pairing key verses with an illustrated scene.",
  },
  {
    id: "social_lyric_graphic",
    label: "Social Lyric Graphic",
    aspectRatio: "9:16",
    description: "Vertical story/reel visual spotlighting hook lines cleanly.",
  },
  {
    id: "typography_led_artwork",
    label: "Typography-Led Artwork",
    aspectRatio: "4:5",
    description: "Bold display lettering framed inside illustrated ink/paper texture.",
  },
  {
    id: "animated_lyric_concept",
    label: "Animated Lyric Concept",
    aspectRatio: "9:16",
    description: "Storyboard concept linking verbatim lyric cues to motion pacing.",
  },
  {
    id: "lyric_video_assets",
    label: "Lyric Video Asset Pack",
    aspectRatio: "16:9",
    description: "Widescreen backdrop and scene key art brief routed to Cover Art Brain.",
  },
];

// ---------------------------------------------------------------------------
// Section Parsing & Serialization
// ---------------------------------------------------------------------------

export function inferSectionType(rawLabel: string): LyricSectionType {
  const clean = rawLabel.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim();
  if (/^intro/.test(clean)) return "intro";
  if (/pre[\s-]*chorus|pre[\s-]*hook/.test(clean)) return "pre_chorus";
  if (/^chorus/.test(clean)) return "chorus";
  if (/^hook|refrain/.test(clean)) return "hook";
  if (/^bridge|breakdown/.test(clean)) return "bridge";
  if (/^outro|ending/.test(clean)) return "outro";
  if (/ad[\s-]*lib|background|vox/.test(clean)) return "ad_libs";
  if (/^verse|^part|^v\d/.test(clean)) return "verse";
  return "other";
}

export function parseStructuredSections(rawText: string): StructuredLyricSection[] {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const sections: StructuredLyricSection[] = [];
  let current: StructuredLyricSection | null = null;
  let counter = 1;

  const ensureSection = (label: string) => {
    const cleanLabel = label.trim() || "Verse 1";
    current = {
      id: `sec_${counter++}`,
      type: inferSectionType(cleanLabel),
      label: cleanLabel,
      lines: [],
    };
    sections.push(current);
  };

  for (const raw of lines) {
    const trimmed = raw.trim();
    const bracketHeader = trimmed.match(/^\[([A-Za-z][^\]]{0,42})\]$/);
    if (bracketHeader && !/^\d{1,2}:\d{2}/.test(bracketHeader[1])) {
      ensureSection(bracketHeader[1]);
      continue;
    }
    if (!trimmed) {
      // Blank line closes section only if current already has lines and next is non-blank
      if (current && current.lines.length > 0) {
        current = null;
      }
      continue;
    }
    if (!current) {
      ensureSection(`Verse ${sections.filter((s) => s.type === "verse").length + 1}`);
    }
    // Strip optional LRC timestamp prefix while preserving exact lyric text
    const stripped = trimmed.replace(/^\[\d{1,2}:\d{2}(?:[.:]\d{2,3})?\]\s*/, "");
    if (stripped) current!.lines.push(stripped);
  }

  return sections.filter((s) => s.lines.length > 0 || sections.length === 1);
}

export function serializeStructuredSections(sections: StructuredLyricSection[]): string {
  return sections
    .map((sec) => {
      const header = `[${sec.label.trim() || LYRIC_SECTION_LABELS[sec.type]}]`;
      const body = sec.lines.map((l) => l.trimEnd()).filter(Boolean);
      return body.length > 0 ? `${header}\n${body.join("\n")}` : header;
    })
    .join("\n\n");
}

// ---------------------------------------------------------------------------
// Multilingual & Nigerian Linguistic Awareness (No false error flagging!)
// ---------------------------------------------------------------------------

const LANGUAGE_MARKERS: Record<string, RegExp> = {
  "Nigerian Pidgin":
    /\b(abeg|abi|wahala|sabi|dey|wetin|no\s+be|oga|shey|omo|gbese|japa|na\s+so|wey|una|pikin|comot|kpai|palava|shebi|biko|ehen)\b/i,
  Yoruba:
    /\b(oluwa|ore|ife|aye|owo|omo|jowo|e\s+se|bawo|gbogbo|ori|alaye|agba|sisi|baba|iya|kilo|daju|wa|nibo)\b|[ẹọṣ]/i,
  Igbo:
    /\b(chineke|nwanne|biko|onye|ego|obi|ndu|eze|nwata|kedu|imela|daalu|nna|nne|chukwu)\b|[ịụṅ]/i,
  Hausa:
    /\b(allah|ina|yaya|sannu|gaskiya|kudi|gida|zo|tafi|mutum|zuciya|haka|lafiya|nagode)\b|[ɓɗƙ]/i,
};

export interface DetectedLanguageProfile {
  languages: string[];
  codeSwitchingDetected: boolean;
  note: string;
}

export function detectNigerianLanguageProfile(text: string): DetectedLanguageProfile {
  const matched: string[] = [];
  for (const [lang, pattern] of Object.entries(LANGUAGE_MARKERS)) {
    if (pattern.test(text)) matched.push(lang);
  }
  const hasEnglish = /\b(the|you|my|me|love|night|life|time|know|got|come|all|we|is|are|for|in|on|to)\b/i.test(text);
  if (hasEnglish && matched.length > 0) {
    matched.unshift("English");
  } else if (matched.length === 0 && text.trim().length > 0) {
    matched.push("English");
  }
  const codeSwitchingDetected = matched.length >= 2;
  return {
    languages: matched,
    codeSwitchingDetected,
    note: codeSwitchingDetected
      ? `Code-switching recognized (${matched.join(" + ")}). Local phrasing, Pidgin, and diacritics are preserved and never flagged as errors.`
      : `${matched[0] || "English"} phrasing detected. Slang, Pidgin, Yoruba, Igbo, and Hausa terms are preserved without auto-correction.`,
  };
}

// ---------------------------------------------------------------------------
// Phonetic Heuristic Helpers (Explicitly labeled heuristic — NOT forced alignment)
// ---------------------------------------------------------------------------

function normalizeUnicodeForRhyme(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip combining accents strictly for rhyme matching
    .replace(/[^a-z']/g, "");
}

export function countWordSyllablesHeuristic(word: string): number {
  const clean = normalizeUnicodeForRhyme(word).replace(/'/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return matches ? Math.max(1, matches.length) : 1;
}

export function countLineSyllablesHeuristic(line: string): number {
  const words = line.trim().split(/\s+/).filter(Boolean);
  return words.reduce((sum, w) => sum + countWordSyllablesHeuristic(w), 0);
}

export function extractEndRhymeKey(line: string): string | null {
  const words = line
    .trim()
    .split(/\s+/)
    .map((w) => normalizeUnicodeForRhyme(w).replace(/'/g, ""))
    .filter(Boolean);
  if (words.length === 0) return null;
  const last = words[words.length - 1];
  if (last.length <= 2) return last;
  const vowelIdx = last.search(/[aeiouy][^aeiouy]*$/);
  if (vowelIdx >= 0) return last.slice(vowelIdx);
  return last.slice(-2);
}

function extractMultiSyllableKey(line: string): string | null {
  const words = line
    .trim()
    .split(/\s+/)
    .map((w) => normalizeUnicodeForRhyme(w).replace(/'/g, ""))
    .filter(Boolean);
  if (words.length === 0) return null;
  const tail = words.slice(-2).join("");
  const vowelMatches = Array.from(tail.matchAll(/[aeiouy]+/g));
  if (vowelMatches.length < 2) return null;
  const start = vowelMatches[vowelMatches.length - 2].index ?? 0;
  const key = tail.slice(start);
  return key.length >= 4 ? key : null;
}

function findInternalRhymes(line: string): string[] {
  const words = line
    .split(/\s+/)
    .map((w) => ({ raw: w.replace(/[^A-Za-zÀ-ÿẹọṣịụṅɓɗƙ'-]/gi, ""), clean: normalizeUnicodeForRhyme(w) }))
    .filter((w) => w.clean.length >= 3);
  const byKey = new Map<string, string[]>();
  for (const w of words) {
    const key = extractEndRhymeKey(w.clean);
    if (!key || key.length < 2) continue;
    const arr = byKey.get(key) || [];
    if (!arr.some((x) => x.toLowerCase() === w.raw.toLowerCase())) {
      arr.push(w.raw);
    }
    byKey.set(key, arr);
  }
  const pairs: string[] = [];
  for (const wordsArr of byKey.values()) {
    if (wordsArr.length >= 2) {
      pairs.push(wordsArr.slice(0, 3).join(" / "));
    }
  }
  return pairs.slice(0, 3);
}

const IMAGERY_CUES = /\b(night|midnight|moon|sun|rain|fire|smoke|gold|silver|shadow|street|lagos|london|sky|ocean|glass|crown|light|dark|blood|neon|mirror|window|highway|heart|eyes|hands|star|stars|wind|dust|thunder|rose|flame|ice|concrete|city)\b/i;

export interface LyricLineIntelligence {
  idx: number;
  text: string;
  section?: string;
  syllables: number;
  rhymeGroup: string;
  multiSyllableGroup: string | null;
  internalRhymes: string[];
  hasImageryCue: boolean;
  isQuoteCandidate: boolean;
  wordCount: number;
}

export interface LyricIntelligenceReport {
  analysisMethod: "deterministic_text_heuristic";
  confidenceNote: string;
  languageProfile: DetectedLanguageProfile;
  rhymePattern: string;
  rhymeSchemeSequence: string;
  endRhymePairCount: number;
  internalRhymeLineCount: number;
  multisyllabicRhymeCount: number;
  avgSyllablesPerLine: number;
  syllableVariance: number;
  cadenceAssessment: string;
  repeatedLines: Array<{ text: string; count: number }>;
  repeatedContentWords: Array<{ word: string; count: number }>;
  imageryLineCount: number;
  imageryHighlights: string[];
  storytellingNote: string;
  structureSummary: string;
  inconsistencies: string[];
  lineAnalysis: LyricLineIntelligence[];
}

export function analyzeLyricIntelligence(
  lines: Array<{ text: string; section?: string }>
): LyricIntelligenceReport {
  const cleanLines = lines.filter((l) => l && l.text && l.text.trim().length > 0);
  const fullText = cleanLines.map((l) => l.text).join("\n");
  const languageProfile = detectNigerianLanguageProfile(fullText);

  const rhymeMap = new Map<string, string>();
  const multiMap = new Map<string, number[]>();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let nextCode = 0;

  const lineAnalysis: LyricLineIntelligence[] = cleanLines.map((l, idx) => {
    const syllables = countLineSyllablesHeuristic(l.text);
    const rKey = extractEndRhymeKey(l.text);
    let rhymeGroup = "—";
    if (rKey) {
      if (!rhymeMap.has(rKey)) {
        rhymeMap.set(rKey, alphabet[nextCode % alphabet.length]);
        nextCode += 1;
      }
      rhymeGroup = rhymeMap.get(rKey)!;
    }

    const mKey = extractMultiSyllableKey(l.text);
    if (mKey) {
      const list = multiMap.get(mKey) || [];
      list.push(idx);
      multiMap.set(mKey, list);
    }

    const internalRhymes = findInternalRhymes(l.text);
    const wordCount = l.text.trim().split(/\s+/).filter(Boolean).length;
    return {
      idx,
      text: l.text,
      section: l.section,
      syllables,
      rhymeGroup,
      multiSyllableGroup: null,
      internalRhymes,
      hasImageryCue: IMAGERY_CUES.test(l.text),
      isQuoteCandidate: l.text.trim().length >= 12 && l.text.trim().length <= 96,
      wordCount,
    };
  });

  // Tag multisyllabic rhymes that repeat on 2+ lines
  let multisyllabicRhymeCount = 0;
  let mLabelIdx = 1;
  for (const [, indices] of multiMap.entries()) {
    if (indices.length >= 2) {
      const label = `M${mLabelIdx++}`;
      multisyllabicRhymeCount += indices.length;
      for (const i of indices) {
        if (lineAnalysis[i]) lineAnalysis[i].multiSyllableGroup = label;
      }
    }
  }

  // Rhyme scheme pattern classification (inspect first 8 valid rhyme letters)
  const rhymeSeq = lineAnalysis.map((l) => l.rhymeGroup).filter((g) => g !== "—");
  const sample4 = rhymeSeq.slice(0, 4).join("");
  let rhymePattern = "Free / Organic";
  if (sample4.length >= 4) {
    if (sample4[0] === sample4[1] && sample4[2] === sample4[3] && sample4[0] !== sample4[2]) {
      rhymePattern = "AABB (Couplets)";
    } else if (sample4[0] === sample4[2] && sample4[1] === sample4[3] && sample4[0] !== sample4[1]) {
      rhymePattern = "ABAB (Alternating)";
    } else if (sample4[0] === sample4[3] && sample4[1] === sample4[2]) {
      rhymePattern = "ABBA (Enclosed)";
    } else if (sample4[1] === sample4[3]) {
      rhymePattern = "ABCB (Ballad / Hook)";
    } else if (new Set(sample4.split("")).size === 1) {
      rhymePattern = "AAAA (Monorhyme Pocket)";
    } else {
      rhymePattern = "Mixed / Internal-Driven";
    }
  }

  const rhymeCounts = new Map<string, number>();
  for (const g of rhymeSeq) rhymeCounts.set(g, (rhymeCounts.get(g) || 0) + 1);
  const endRhymePairCount = Array.from(rhymeCounts.values()).filter((c) => c >= 2).length;
  const internalRhymeLineCount = lineAnalysis.filter((l) => l.internalRhymes.length > 0).length;

  // Syllable density & cadence
  const sylls = lineAnalysis.map((l) => l.syllables);
  const avgSyllables =
    sylls.length > 0 ? Math.round((sylls.reduce((a, b) => a + b, 0) / sylls.length) * 10) / 10 : 0;
  const variance =
    sylls.length > 0
      ? Math.round(
          Math.sqrt(sylls.reduce((s, x) => s + Math.pow(x - avgSyllables, 2), 0) / sylls.length) * 10
        ) / 10
      : 0;

  let cadenceAssessment = "Add lyrics to inspect cadence and pocket balance.";
  if (sylls.length >= 2) {
    if (variance <= 2.2) {
      cadenceAssessment = `Tight, even pocket (avg ${avgSyllables} syl/line, low drift ±${variance}). Strong for rhythmic bounce and crowd hooks.`;
    } else if (variance <= 4.5) {
      cadenceAssessment = `Conversational flow with moderate contrast (avg ${avgSyllables} syl/line, ±${variance}). Natural phrasing between verses and hooks.`;
    } else {
      cadenceAssessment = `Wide dynamic range (avg ${avgSyllables} syl/line, ±${variance}). Check longer lines for breath control against the beat.`;
    }
  }

  // Repetition analysis
  const lineFreq = new Map<string, { text: string; count: number }>();
  for (const l of cleanLines) {
    const key = l.text.trim().toLowerCase();
    const cur = lineFreq.get(key) || { text: l.text.trim(), count: 0 };
    cur.count += 1;
    lineFreq.set(key, cur);
  }
  const repeatedLines = Array.from(lineFreq.values())
    .filter((x) => x.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const stopWords = new Set([
    "the", "and", "for", "that", "with", "this", "from", "you", "your", "are", "was", "were",
    "have", "has", "not", "but", "all", "can", "will", "just", "got", "don't", "out", "now",
  ]);
  const wordFreq = new Map<string, number>();
  for (const l of cleanLines) {
    for (const raw of l.text.split(/\s+/)) {
      const clean = normalizeUnicodeForRhyme(raw);
      if (clean.length < 4 || stopWords.has(clean)) continue;
      wordFreq.set(clean, (wordFreq.get(clean) || 0) + 1);
    }
  }
  const repeatedContentWords = Array.from(wordFreq.entries())
    .filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));

  // Imagery & storytelling
  const imageryLines = lineAnalysis.filter((l) => l.hasImageryCue);
  const imageryHighlights = imageryLines.map((l) => l.text).slice(0, 4);
  const uniqueSections = Array.from(new Set(cleanLines.map((l) => l.section || "Verse")));
  const structureSummary =
    uniqueSections.length > 0
      ? `${uniqueSections.length} section group${uniqueSections.length === 1 ? "" : "s"} (${uniqueSections.slice(0, 6).join(" → ")})`
      : "No sections labeled yet.";

  const storytellingNote =
    imageryLines.length >= 3
      ? `Strong visual imagery (${imageryLines.length} sensory lines) — rich anchor material for Lyric Visuals & illustrated posters.`
      : imageryLines.length > 0
      ? `Grounded imagery present (${imageryLines.length} line${imageryLines.length === 1 ? "" : "s"}). Adding concrete places, colors, or objects sharpens recall.`
      : "Few concrete visual cues detected yet. Optional imagery details can elevate both songwriting and cover visual briefs.";

  // Honest structural inconsistency notes (NEVER flags Pidgin/local languages as errors!)
  const inconsistencies: string[] = [];
  if (cleanLines.length >= 6 && !uniqueSections.some((s) => /chorus|hook/i.test(s))) {
    inconsistencies.push("No [Chorus] or [Hook] section labeled yet — consider marking the central refrain for structure clarity.");
  }
  const veryLongLines = lineAnalysis.filter((l) => l.syllables >= 20);
  if (veryLongLines.length > 0) {
    inconsistencies.push(
      `${veryLongLines.length} line${veryLongLines.length === 1 ? "" : "s"} exceed 20 estimated syllables (check breath control on fast delivery).`
    );
  }
  if (cleanLines.length >= 4 && endRhymePairCount === 0 && internalRhymeLineCount === 0) {
    inconsistencies.push("No recurring end/internal rhyme pattern detected heuristically (acceptable for spoken-word or melodic prose; verify by ear).");
  }

  return {
    analysisMethod: "deterministic_text_heuristic",
    confidenceNote:
      "Text heuristics estimate syllables and spelling-based rhymes (not true phonetic transcription or acoustic forced alignment). Always judge cadence and slant rhymes by ear, especially for Pidgin, Yoruba, Igbo, Hausa, and tonal code-switching.",
    languageProfile,
    rhymePattern,
    rhymeSchemeSequence: rhymeSeq.slice(0, 16).join(" "),
    endRhymePairCount,
    internalRhymeLineCount,
    multisyllabicRhymeCount,
    avgSyllablesPerLine: avgSyllables,
    syllableVariance: variance,
    cadenceAssessment,
    repeatedLines,
    repeatedContentWords,
    imageryLineCount: imageryLines.length,
    imageryHighlights,
    storytellingNote,
    structureSummary,
    inconsistencies,
    lineAnalysis,
  };
}

// ---------------------------------------------------------------------------
// Timing Status Derivation (Honest Provenance)
// ---------------------------------------------------------------------------

export function resolveOverallTimingStatus(
  lines: Array<{ timeMs: number | null; timingStatus?: LyricTimingStatus }>
): LyricTimingStatus {
  const timed = lines.filter((l) => l.timeMs !== null && Number.isFinite(l.timeMs));
  if (timed.length === 0) return "untimed";
  const statuses = timed.map((l) => l.timingStatus || "untimed");
  if (statuses.every((s) => s === "final_approved")) return "final_approved";
  if (statuses.every((s) => s === "manually_verified" || s === "final_approved")) {
    return "manually_verified";
  }
  if (statuses.some((s) => s === "estimated")) return "estimated";
  if (statuses.some((s) => s === "machine_aligned")) return "machine_aligned";
  return "untimed";
}

// ---------------------------------------------------------------------------
// UTF-8 Safe Exporters (TXT, LRC, SRT, VTT, CSV)
// ---------------------------------------------------------------------------

export function formatLrcTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const cs = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function formatSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const rem = safe % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

export function formatVttTimestamp(ms: number): string {
  return formatSrtTimestamp(ms).replace(",", ".");
}

export function exportLyricsTxt(params: {
  title: string;
  artistName: string;
  language?: string;
  writers?: string;
  bpm?: number;
  explicit?: boolean;
  status?: LyricDocumentStatus;
  rawLyrics: string;
}): string {
  const header = [
    params.title ? `${params.title.toUpperCase()}` : "UNTITLED LYRICS",
    params.artistName ? `Artist: ${params.artistName}` : "",
    params.language ? `Language: ${params.language}` : "",
    params.writers ? `Songwriters: ${params.writers}` : "",
    params.bpm ? `BPM: ${params.bpm}` : "",
    params.explicit ? "Content: Explicit" : "Content: Clean",
    params.status ? `Status: ${params.status.toUpperCase()}` : "",
    "----------------------------------------",
    "",
  ]
    .filter((l, i, arr) => l !== "" || i === arr.length - 1)
    .join("\n");
  return `${header}${params.rawLyrics.replace(/\r\n/g, "\n").trim()}\n`;
}

export function exportLyricsLrc(params: {
  title: string;
  artistName: string;
  lines: StructuredLyricLine[];
  timingStatus?: LyricTimingStatus;
}): string {
  const overall = params.timingStatus || resolveOverallTimingStatus(params.lines);
  const headers = [
    params.title ? `[ti:${params.title}]` : "",
    params.artistName ? `[ar:${params.artistName}]` : "",
    "[re:KeedoHub Lyrics Studio]",
    `[kh_timing_status:${overall}]`,
    !LYRIC_TIMING_STATUS_META[overall].verified
      ? `[kh_notice:Timestamps are ${LYRIC_TIMING_STATUS_META[overall].label} — do not submit as verified DSP sync]`
      : "",
  ].filter(Boolean);
  const body = params.lines.map((l) => {
    const ts = l.timeMs !== null ? formatLrcTimestamp(l.timeMs) : "00:00.00";
    return `[${ts}]${l.text}`;
  });
  return [...headers, ...body].join("\n");
}

export function exportLyricsSrt(params: {
  lines: StructuredLyricLine[];
  timingStatus?: LyricTimingStatus;
}): string {
  return params.lines
    .map((l, idx) => {
      const start = l.timeMs !== null ? l.timeMs : idx * 3000;
      const nextLine = params.lines[idx + 1];
      const end =
        l.endMs && l.endMs > start
          ? l.endMs
          : nextLine && nextLine.timeMs !== null && nextLine.timeMs > start
          ? nextLine.timeMs - 80
          : start + 2800;
      return `${idx + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${l.text}\n`;
    })
    .join("\n");
}

export function exportLyricsVtt(params: {
  title?: string;
  lines: StructuredLyricLine[];
  timingStatus?: LyricTimingStatus;
}): string {
  const overall = params.timingStatus || resolveOverallTimingStatus(params.lines);
  const header = [
    "WEBVTT",
    params.title ? `NOTE Title: ${params.title}` : "",
    `NOTE Timing status: ${LYRIC_TIMING_STATUS_META[overall].label}`,
    "",
  ]
    .filter((l, i, arr) => l !== "" || i === arr.length - 1)
    .join("\n");
  const cues = params.lines
    .map((l, idx) => {
      const start = l.timeMs !== null ? l.timeMs : idx * 3000;
      const nextLine = params.lines[idx + 1];
      const end =
        l.endMs && l.endMs > start
          ? l.endMs
          : nextLine && nextLine.timeMs !== null && nextLine.timeMs > start
          ? nextLine.timeMs - 80
          : start + 2800;
      return `${idx + 1}\n${formatVttTimestamp(start)} --> ${formatVttTimestamp(end)}\n${l.text}`;
    })
    .join("\n\n");
  return `${header}\n${cues}\n`;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLyricsCsv(params: {
  title?: string;
  artistName?: string;
  lines: StructuredLyricLine[];
  overallTimingStatus?: LyricTimingStatus;
}): string {
  const overall = params.overallTimingStatus || resolveOverallTimingStatus(params.lines);
  const analyzed = analyzeLyricIntelligence(params.lines);
  const rows = [
    [
      "Line",
      "Section",
      "Lyric Text",
      "Start (ms)",
      "End (ms)",
      "LRC Time",
      "Timing Status",
      "Verified",
      "Est. Syllables (Heuristic)",
      "Rhyme Group (Heuristic)",
      "Word Cues",
    ].join(","),
  ];

  params.lines.forEach((l, idx) => {
    const start = l.timeMs !== null ? l.timeMs : "";
    const nextLine = params.lines[idx + 1];
    const end =
      l.endMs && l.timeMs !== null && l.endMs > l.timeMs
        ? l.endMs
        : l.timeMs !== null && nextLine && nextLine.timeMs !== null && nextLine.timeMs > l.timeMs
        ? nextLine.timeMs - 80
        : "";
    const lineStatus = l.timingStatus || (l.timeMs !== null ? overall : "untimed");
    const verified = LYRIC_TIMING_STATUS_META[lineStatus].verified ? "yes" : "no";
    const info = analyzed.lineAnalysis[idx];
    const wordCuesText = Array.isArray(l.wordCues) && l.wordCues.length > 0
      ? l.wordCues.map((w) => `${w.word}@${w.startMs}`).join(" ")
      : "";
    rows.push(
      [
        idx + 1,
        escapeCsvCell(l.section || "Verse"),
        escapeCsvCell(l.text),
        escapeCsvCell(start),
        escapeCsvCell(end),
        escapeCsvCell(l.timeMs !== null ? formatLrcTimestamp(l.timeMs) : ""),
        escapeCsvCell(LYRIC_TIMING_STATUS_META[lineStatus].label),
        escapeCsvCell(verified),
        escapeCsvCell(info?.syllables ?? countLineSyllablesHeuristic(l.text)),
        escapeCsvCell(info?.rhymeGroup ?? "—"),
        escapeCsvCell(wordCuesText),
      ].join(",")
    );
  });

  // Prefix UTF-8 BOM so Excel/Sheets opens Yoruba, Igbo, Hausa diacritics cleanly
  return `\uFEFF${rows.join("\n")}\n`;
}
