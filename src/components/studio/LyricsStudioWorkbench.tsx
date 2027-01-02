import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Disc3,
  Download,
  FileAudio,
  FileText,
  Film,
  Layers,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { api } from "../../services/api";
import { exportUnicodeLyricsPdf } from "../../utils/lyricsPdf";
import { exportVerticalLyricVideo } from "../../utils/lyricVideoExporter";
import {
  LYRIC_TIMING_STATUS_META,
  LYRIC_VISUAL_BRIEF_FORMATS,
  analyzeLyricIntelligence,
  exportLyricsCsv,
  exportLyricsLrc,
  exportLyricsSrt,
  exportLyricsTxt,
  exportLyricsVtt,
  resolveOverallTimingStatus,
  type LyricDocumentStatus,
  type LyricTimingStatus,
  type LyricVersionSnapshot,
  type LyricVisualBriefFormat,
} from "../../utils/lyricsIntelligence";
import {
  buildLyricsContentHash,
  clearScopedLyricsDraft,
  evaluateDraftRecovery,
  loadScopedLyricsDraft,
  saveScopedLyricsDraft,
  type DraftRecoveryEvaluation,
  type LyricsEditableStateSnapshot,
} from "../../utils/lyricsDraftStorage";
import type { Release } from "../../types";

export interface TimedLyricLine {
  id: string;
  text: string;
  section?: string;
  timeMs: number | null;
  endMs?: number | null;
  timingStatus?: LyricTimingStatus;
}

export interface LyricsStudioWorkbenchProps {
  mode: "artist" | "admin";
  workspaceId?: string;
  initialWorkspaceId?: string | null;
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
  onPackageToLyricsBrain?: (payload: {
    title: string;
    rawLyrics: string;
    capability: string;
    aspectRatio: "9:16" | "1:1" | "4:5" | "16:9";
    releaseId?: string | null;
  }) => Promise<void>;
  onOpenWorkQueue?: () => void;
}

type StudioSubTab = "write" | "sync" | "visual" | "export";
type VisualThemeId = "noir" | "bristol" | "crimson" | "dusk" | "emerald";
type VisualRatioId = "9:16" | "4:5" | "1:1" | "16:9";

interface AdminWorkspaceSummary {
  id: string;
  name: string;
  artistName: string;
  genre: string;
}

const LANGUAGES = [
  "English",
  "Nigerian Pidgin",
  "Yoruba",
  "Igbo",
  "Hausa",
  "French",
  "Spanish",
  "Patois",
  "Portuguese",
  "Multilingual",
];

const VISUAL_THEMES: Array<{
  id: VisualThemeId;
  label: string;
  bg: string;
  text: string;
  muted: string;
  accent: string;
}> = [
  { id: "noir", label: "Noir Stage", bg: "#09090B", text: "#F5F2EB", muted: "#A1A1AA", accent: "#FF1E1E" },
  { id: "bristol", label: "Bristol Ink Paper", bg: "#F4EFE6", text: "#111115", muted: "#57534E", accent: "#B91C1C" },
  { id: "crimson", label: "Crimson Spotlight", bg: "#2B080A", text: "#FEF2F2", muted: "#FCA5A5", accent: "#F59E0B" },
  { id: "dusk", label: "Lagos Dusk", bg: "#111827", text: "#F8FAFC", muted: "#94A3B8", accent: "#38BDF8" },
  { id: "emerald", label: "Acoustic Velvet", bg: "#06211A", text: "#ECFDF5", muted: "#A7F3D0", accent: "#34D399" },
];

const ASPECT_RATIO_DIMS: Record<VisualRatioId, { w: number; h: number; label: string }> = {
  "9:16": { w: 1080, h: 1920, label: "9:16 Reels / Canvas" },
  "4:5": { w: 1080, h: 1350, label: "4:5 Editorial Poster" },
  "1:1": { w: 1080, h: 1080, label: "1:1 Quote Card" },
  "16:9": { w: 1920, h: 1080, label: "16:9 Lyric Video" },
};

function formatLrcTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const cs = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function formatSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const remMs = safe % 1000;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(remMs).padStart(3, "0")}`;
}

function countWordSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "")
    .replace(/^y/, "");
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

function countLineSyllables(line: string): number {
  return line
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .reduce((acc, w) => acc + countWordSyllables(w), 0);
}

function extractEndRhymeKey(line: string): string | null {
  const cleanWords = line
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleanWords.length === 0) return null;
  const last = cleanWords[cleanWords.length - 1];
  const tailMatch = last.match(/[aeiouy]+[bcdfghjklmnpqrstvwxz]*$/);
  if (tailMatch && tailMatch[0].length >= 2) {
    return tailMatch[0].slice(-3);
  }
  return last.slice(-2);
}

function parseLyricsWithSections(
  rawText: string,
  previousTimed: TimedLyricLine[]
): TimedLyricLine[] {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const existingByText = new Map<string, number>();
  for (const prev of previousTimed) {
    if (prev.timeMs !== null) {
      const k = prev.text.trim().toLowerCase();
      if (!existingByText.has(k)) existingByText.set(k, prev.timeMs);
    }
  }

  let currentSection = "Verse";
  const result: TimedLyricLine[] = [];
  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const secMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      currentSection = secMatch[1].trim().slice(0, 32) || "Section";
      return;
    }
    // Check if user pasted raw .LRC timestamp `[mm:ss.xx] line text`
    const lrcMatch = trimmed.match(/^\[(\d{1,2}):(\d{2})(?:[.:](\d{2,3}))?\]\s*(.*)$/);
    if (lrcMatch) {
      const mins = Number(lrcMatch[1]) || 0;
      const secs = Number(lrcMatch[2]) || 0;
      const fracStr = lrcMatch[3] || "00";
      const fracMs = fracStr.length === 3 ? Number(fracStr) : Number(fracStr) * 10;
      const textOnly = (lrcMatch[4] || "").trim();
      if (!textOnly) return;
      result.push({
        id: `ln_${idx}_${textOnly.slice(0, 10)}`,
        text: textOnly,
        section: currentSection,
        timeMs: mins * 60000 + secs * 1000 + fracMs,
      });
      return;
    }

    const matchedTime =
      previousTimed[result.length]?.text.trim().toLowerCase() === trimmed.toLowerCase()
        ? previousTimed[result.length]?.timeMs ?? null
        : existingByText.get(trimmed.toLowerCase()) ?? null;

    result.push({
      id: `ln_${idx}_${trimmed.slice(0, 10)}`,
      text: trimmed,
      section: currentSection,
      timeMs: matchedTime,
    });
  });

  return result;
}

export const LyricsStudioWorkbench: React.FC<LyricsStudioWorkbenchProps> = ({
  mode,
  workspaceId: propWorkspaceId,
  initialWorkspaceId,
  onNotify,
  onPackageToLyricsBrain,
  onOpenWorkQueue,
}) => {
  const [studioTab, setStudioTab] = useState<StudioSubTab>("write");

  // Workspace & Release selection
  const [workspaces, setWorkspaces] = useState<AdminWorkspaceSummary[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    propWorkspaceId || initialWorkspaceId || ""
  );
  const [releases, setReleases] = useState<Release[]>([]);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string>("");
  const [loadingContext, setLoadingContext] = useState(false);

  // Core Manuscript & Release Credits
  const [songTitle, setSongTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [genre, setGenre] = useState("Afrobeats");
  const [language, setLanguage] = useState("English");
  const [bpm, setBpm] = useState<number>(112);
  const [explicit, setExplicit] = useState(false);
  const [writersText, setWritersText] = useState("");
  const [rawLyrics, setRawLyrics] = useState("");
  const [timedLines, setTimedLines] = useState<TimedLyricLine[]>([]);
  const [docStatus, setDocStatus] = useState<LyricDocumentStatus>("draft");
  const [versions, setVersions] = useState<LyricVersionSnapshot[]>([]);
  const [lastAutosaveLabel, setLastAutosaveLabel] = useState<string>("");
  const [hasUserEdits, setHasUserEdits] = useState(false);
  const [draftRecovery, setDraftRecovery] = useState<DraftRecoveryEvaluation | null>(null);
  const baseServerHashRef = useRef<string>("");
  const releaseRequestEpochRef = useRef<number>(0);
  const audioRequestEpochRef = useRef<number>(0);
  const dnaRequestEpochRef = useRef<number>(0);
  const [visualBriefFormat, setVisualBriefFormat] =
    useState<LyricVisualBriefFormat>("illustrated_lyric_poster");
  const [sendingVisualBrief, setSendingVisualBrief] = useState(false);

  // Songwriting / Topline AI Assistant (kept strictly separate from original manuscript)
  const [showAssistant, setShowAssistant] = useState(false);
  const [assistantSection, setAssistantSection] = useState<"verse" | "chorus" | "bridge" | "pre-chorus">("chorus");
  const [assistantTheme, setAssistantTheme] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantResult, setAssistantResult] = useState<{
    source: string;
    bpm?: number;
    keyTheme?: string;
    rhymeScheme?: string;
    lines?: Array<{ text: string; section?: string }>;
    hookVariations?: string[];
    syllableCadenceTip?: string;
  } | null>(null);

  // Audio Sync Deck State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string>("");
  const [audioLabel, setAudioLabel] = useState<string>("");
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<0.75 | 1 | 1.25>(1);
  const [focusedLineIdx, setFocusedLineIdx] = useState<number>(0);

  // Visual / Kinetic Poster State
  const [visualTheme, setVisualTheme] = useState<VisualThemeId>("noir");
  const [visualRatio, setVisualRatio] = useState<VisualRatioId>("9:16");
  const [useCoverBackdrop, setUseCoverBackdrop] = useState(true);
  const [visualPreviewPlaying, setVisualPreviewPlaying] = useState(false);
  const [selectedQuoteIdx, setSelectedQuoteIdx] = useState<number>(0);
  const [exportingVisual, setExportingVisual] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoExportPct, setVideoExportPct] = useState(0);

  // Saving & Brain Packaging
  const [savingRelease, setSavingRelease] = useState(false);
  const [packagingBrain, setPackagingBrain] = useState(false);
  const [brainCapability, setBrainCapability] = useState("lyric_to_motion");
  const [brainRightsChecked, setBrainRightsChecked] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [artistDna, setArtistDna] = useState<{
    artistName: string;
    genre: string;
    tone: string;
    palette: string[];
    directionName: string;
  } | null>(null);
  const [useDnaAccent, setUseDnaAccent] = useState(true);

  const selectedRelease = useMemo(
    () => releases.find((r) => r.id === selectedReleaseId) || null,
    [releases, selectedReleaseId]
  );

  const currentSnapshot = useMemo<LyricsEditableStateSnapshot>(
    () => ({
      songTitle,
      artistName,
      language,
      bpm,
      explicit,
      writersText,
      rawLyrics,
      docStatus,
      timedLines: timedLines.map((l) => ({
        id: l.id,
        text: l.text,
        section: l.section,
        timeMs: l.timeMs,
        ...(typeof l.endMs === "number" ? { endMs: l.endMs } : {}),
        ...(l.timingStatus ? { timingStatus: l.timingStatus } : {}),
      })),
    }),
    [artistName, bpm, docStatus, explicit, language, rawLyrics, songTitle, timedLines, writersText]
  );

  const hasUnsavedServerDiff = useMemo(() => {
    if (!activeWorkspaceId || !baseServerHashRef.current) return false;
    return buildLyricsContentHash(currentSnapshot) !== baseServerHashRef.current;
  }, [activeWorkspaceId, currentSnapshot]);

  // Sync rawLyrics -> timedLines automatically whenever raw text edits
  const handleRawLyricsChange = useCallback((nextText: string) => {
    setHasUserEdits(true);
    setRawLyrics(nextText);
    setTimedLines((prev) => parseLyricsWithSections(nextText, prev));
  }, []);

  // Load workspace list in admin mode
  useEffect(() => {
    if (mode === "artist") {
      if (propWorkspaceId) setActiveWorkspaceId(propWorkspaceId);
      return;
    }
    let mounted = true;
    setLoadingContext(true);
    api.adminArtworkStudio
      .getWorkspaces()
      .then((res) => {
        if (!mounted) return;
        const list = (res.workspaces || []).map((w) => ({
          id: w.id,
          name: w.name,
          artistName: w.artistName || w.name,
          genre: w.genre || "Afrobeats",
        }));
        setWorkspaces(list);
        if (list.length > 0 && !activeWorkspaceId) {
          setActiveWorkspaceId(initialWorkspaceId || list[0].id);
        }
      })
      .catch((err: any) => {
        if (mounted) onNotify(err?.message || "Could not load artist workspaces", "error");
      })
      .finally(() => {
        if (mounted) setLoadingContext(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeWorkspaceId, initialWorkspaceId, mode, onNotify, propWorkspaceId]);

  const hydrateFromRelease = useCallback(
    (
      rel: Release | null,
      wsId: string,
      fallbackArtistName?: string,
      fallbackGenre?: string
    ) => {
      // Stop any active audio stream from the previous release/workspace
      audioRequestEpochRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      setAudioSrc("");
      setAudioLabel("");
      setCurrentMs(0);
      setDurationMs(0);

      let nextSnapshot: LyricsEditableStateSnapshot;
      if (!rel) {
        nextSnapshot = {
          songTitle: "",
          artistName: fallbackArtistName || "",
          language: "English",
          bpm: 112,
          explicit: false,
          writersText: "",
          rawLyrics: "",
          docStatus: "draft",
          timedLines: [],
        };
        setGenre(fallbackGenre || "Afrobeats");
        setVersions([]);
      } else {
        setGenre(rel.primaryGenre || rel.genre || fallbackGenre || "Afrobeats");
        const lyr = rel.lyrics as any;
        if (lyr && typeof lyr === "object") {
          const text = String(lyr.fullText || lyr.plainText || "");
          const existingLines: TimedLyricLine[] = Array.isArray(lyr.lines)
            ? lyr.lines
                .filter((l: any) => l && typeof l.text === "string")
                .map((l: any, idx: number) => ({
                  id: `saved_${idx}`,
                  text: String(l.text),
                  section: l.section ? String(l.section) : "Verse",
                  timeMs: typeof l.timeMs === "number" ? l.timeMs : null,
                  ...(typeof l.endMs === "number" ? { endMs: l.endMs } : {}),
                  timingStatus:
                    l.timingStatus ||
                    (typeof l.timeMs === "number" && l.timeMs > 0
                      ? lyr.timingStatus || "manually_verified"
                      : "untimed"),
                }))
            : [];
          const resolvedText =
            text || existingLines.map((l: TimedLyricLine) => l.text).join("\n");
          const resolvedTimed =
            existingLines.length > 0
              ? existingLines
              : parseLyricsWithSections(resolvedText, []);
          const resolvedStatus: LyricDocumentStatus =
            lyr.status === "draft" || lyr.status === "in_review" || lyr.status === "final"
              ? lyr.status
              : "draft";
          nextSnapshot = {
            songTitle: rel.title || "",
            artistName: rel.artistName || fallbackArtistName || "",
            language: lyr.language ? String(lyr.language) : "English",
            bpm: typeof lyr.bpm === "number" ? lyr.bpm : 112,
            explicit:
              typeof lyr.explicit === "boolean"
                ? lyr.explicit
                : (rel as any).explicitContent === "explicit",
            writersText: Array.isArray(lyr.writers)
              ? lyr.writers.join(", ")
              : rel.songwriter || "",
            rawLyrics: resolvedText,
            docStatus: resolvedStatus,
            timedLines: resolvedTimed,
          };
          setVersions(Array.isArray(lyr.versions) ? lyr.versions.slice(0, 20) : []);
        } else {
          nextSnapshot = {
            songTitle: rel.title || "",
            artistName: rel.artistName || fallbackArtistName || "",
            language: "English",
            bpm: 112,
            explicit: (rel as any).explicitContent === "explicit",
            writersText: rel.songwriter || "",
            rawLyrics: "",
            docStatus: "draft",
            timedLines: [],
          };
          setVersions([]);
        }
      }

      setSongTitle(nextSnapshot.songTitle);
      setArtistName(nextSnapshot.artistName);
      setLanguage(nextSnapshot.language);
      setBpm(nextSnapshot.bpm);
      setExplicit(nextSnapshot.explicit);
      setWritersText(nextSnapshot.writersText);
      setRawLyrics(nextSnapshot.rawLyrics);
      setTimedLines(nextSnapshot.timedLines);
      setDocStatus(nextSnapshot.docStatus);
      setHasUserEdits(false);
      setLastAutosaveLabel("");
      setFocusedLineIdx(0);

      const localDraft = loadScopedLyricsDraft(wsId, rel?.id || null);
      const evaluation = evaluateDraftRecovery(localDraft, nextSnapshot);
      baseServerHashRef.current = evaluation.serverHash;
      setDraftRecovery(evaluation.mode === "none" ? null : evaluation);
    },
    []
  );

  // Load releases when activeWorkspaceId changes (race-safe via epoch guard)
  useEffect(() => {
    const epoch = ++releaseRequestEpochRef.current;
    if (!activeWorkspaceId) {
      setReleases([]);
      setSelectedReleaseId("");
      setDraftRecovery(null);
      baseServerHashRef.current = "";
      return;
    }
    setLoadingContext(true);
    api.releases
      .list(activeWorkspaceId)
      .then((res) => {
        if (epoch !== releaseRequestEpochRef.current) return;
        const list = res.releases || [];
        const ws = workspaces.find((w) => w.id === activeWorkspaceId);
        setReleases(list);
        if (list.length > 0) {
          setSelectedReleaseId(list[0].id);
          hydrateFromRelease(list[0], activeWorkspaceId, ws?.artistName, ws?.genre);
        } else {
          setSelectedReleaseId("");
          hydrateFromRelease(null, activeWorkspaceId, ws?.artistName, ws?.genre);
        }
      })
      .catch((err: any) => {
        if (epoch === releaseRequestEpochRef.current) {
          onNotify(err?.message || "Could not load workspace releases", "error");
        }
      })
      .finally(() => {
        if (epoch === releaseRequestEpochRef.current) setLoadingContext(false);
      });
  }, [activeWorkspaceId, hydrateFromRelease, onNotify, workspaces]);

  // Sync Artist DNA whenever activeWorkspaceId changes (race-safe via epoch guard)
  useEffect(() => {
    const epoch = ++dnaRequestEpochRef.current;
    if (!activeWorkspaceId) {
      setArtistDna(null);
      return;
    }
    api.artistDNA
      .get(activeWorkspaceId)
      .then((res) => {
        if (epoch !== dnaRequestEpochRef.current) return;
        const dna = res?.artistDNA || {};
        const stage = dna.artistName || dna.stageName || "";
        const dnaGenre = dna.primaryGenre || dna.genre || "";
        const tone = dna.brandTone || dna.voiceTone || dna.soundDescription || dna.aestheticDirection || "";
        const palette: string[] = Array.isArray(dna.brandColors)
          ? dna.brandColors.filter((c: any) => typeof c === "string")
          : Array.isArray(dna.colorPalette)
          ? dna.colorPalette.filter((c: any) => typeof c === "string")
          : Array.isArray(dna.visualIdentity?.paletteHexes)
          ? dna.visualIdentity.paletteHexes.filter((c: any) => typeof c === "string")
          : [];
        const directionName = dna.visualIdentity?.directionName || "";
        setArtistDna({
          artistName: stage,
          genre: dnaGenre,
          tone: typeof tone === "string" ? tone.slice(0, 90) : "",
          palette: palette.slice(0, 5),
          directionName,
        });
        if (stage) setArtistName((prev) => prev || stage);
        if (dnaGenre) setGenre((prev) => prev || dnaGenre);
      })
      .catch(() => {
        if (epoch === dnaRequestEpochRef.current) setArtistDna(null);
      });
  }, [activeWorkspaceId]);

  // Cleanup local blob URL on unmount/change
  useEffect(() => {
    return () => {
      if (audioSrc.startsWith("blob:")) {
        URL.revokeObjectURL(audioSrc);
      }
    };
  }, [audioSrc]);

  // Cadence & Rhyme analysis
  const analyzedLines = useMemo(() => {
    const rhymeMap = new Map<string, string>();
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let nextCode = 0;

    return timedLines.map((line, idx) => {
      const syllables = countLineSyllables(line.text);
      const rKey = extractEndRhymeKey(line.text);
      let rhymeGroup = "—";
      if (rKey) {
        if (!rhymeMap.has(rKey)) {
          rhymeMap.set(rKey, alphabet[nextCode % alphabet.length]);
          nextCode += 1;
        }
        rhymeGroup = rhymeMap.get(rKey)!;
      }
      return {
        ...line,
        idx,
        syllables,
        rhymeGroup,
        isQuoteCandidate: line.text.length >= 12 && line.text.length <= 96,
      };
    });
  }, [timedLines]);

  const intelligence = useMemo(
    () => analyzeLyricIntelligence(timedLines),
    [timedLines]
  );

  const overallTimingStatus: LyricTimingStatus = useMemo(
    () => resolveOverallTimingStatus(timedLines),
    [timedLines]
  );

  const metrics = useMemo(() => {
    const totalLines = analyzedLines.length;
    const wordCount = analyzedLines.reduce(
      (sum, l) => sum + l.text.trim().split(/\s+/).filter(Boolean).length,
      0
    );
    const totalSyllables = analyzedLines.reduce((sum, l) => sum + l.syllables, 0);
    const avgSyllables = totalLines > 0 ? (totalSyllables / totalLines).toFixed(1) : "0.0";
    const syncedCount = analyzedLines.filter((l) => l.timeMs !== null).length;
    const quoteCandidates = analyzedLines.filter((l) => l.isQuoteCandidate);
    const estReadSecs = Math.round((wordCount / 145) * 60);
    const isVerifiedSync =
      totalLines >= 2 &&
      syncedCount >= 2 &&
      LYRIC_TIMING_STATUS_META[overallTimingStatus].verified;
    return {
      totalLines,
      wordCount,
      avgSyllables,
      syncedCount,
      quoteCandidates,
      estReadLabel:
        estReadSecs >= 60
          ? `${Math.floor(estReadSecs / 60)}m ${estReadSecs % 60}s`
          : `${estReadSecs}s`,
      isLrcReady: isVerifiedSync,
    };
  }, [analyzedLines, overallTimingStatus]);

  const generatedLrc = useMemo(
    () =>
      exportLyricsLrc({
        title: songTitle,
        artistName,
        lines: timedLines,
        timingStatus: overallTimingStatus,
      }),
    [artistName, overallTimingStatus, songTitle, timedLines]
  );

  const generatedSrt = useMemo(
    () => exportLyricsSrt({ lines: timedLines, timingStatus: overallTimingStatus }),
    [overallTimingStatus, timedLines]
  );

  const generatedVtt = useMemo(
    () => exportLyricsVtt({ title: songTitle, lines: timedLines, timingStatus: overallTimingStatus }),
    [overallTimingStatus, songTitle, timedLines]
  );

  const generatedCsv = useMemo(
    () =>
      exportLyricsCsv({
        title: songTitle,
        artistName,
        lines: timedLines,
        overallTimingStatus,
      }),
    [artistName, overallTimingStatus, songTitle, timedLines]
  );

  // Audio playback events
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate]);

  const handleLoadReleaseAudio = async () => {
    if (!activeWorkspaceId || !selectedRelease) return;
    const assetId =
      selectedRelease.masterAudioAssetId ||
      selectedRelease.audioAssetId ||
      selectedRelease.tracks?.[0]?.audioAssetId;
    if (!assetId) {
      onNotify("No master audio uploaded on this release yet. You can load a local MP3/WAV file instead.", "info");
      return;
    }
    const epoch = ++audioRequestEpochRef.current;
    setLoadingAudio(true);
    try {
      const stream = await api.releases.getMasterAudioStreamUrl(activeWorkspaceId, assetId);
      if (epoch !== audioRequestEpochRef.current) return;
      setAudioSrc(stream.streamUrl);
      setAudioLabel(`${selectedRelease.title} (${stream.fileName})`);
      setIsPlaying(false);
      setCurrentMs(0);
      onNotify(`Loaded release audio: ${stream.fileName}`, "success");
    } catch (err: any) {
      if (epoch === audioRequestEpochRef.current) {
        onNotify(err?.message || "Could not load release audio stream", "error");
      }
    } finally {
      if (epoch === audioRequestEpochRef.current) setLoadingAudio(false);
    }
  };

  const handleLocalAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioSrc.startsWith("blob:")) {
      URL.revokeObjectURL(audioSrc);
    }
    const url = URL.createObjectURL(file);
    setAudioSrc(url);
    setAudioLabel(file.name);
    setIsPlaying(false);
    setCurrentMs(0);
    onNotify(`Loaded audio track: ${file.name}`, "success");
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !audioSrc) {
      onNotify("Load release master audio or a local MP3/WAV track first.", "info");
      return;
    }
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const seekByMs = (deltaMs: number) => {
    const el = audioRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(el.duration || 9999, el.currentTime + deltaMs / 1000));
    el.currentTime = next;
    setCurrentMs(Math.round(next * 1000));
  };

  const stampFocusedLine = useCallback(() => {
    if (timedLines.length === 0) return;
    const idx = Math.max(0, Math.min(timedLines.length - 1, focusedLineIdx));
    const el = audioRef.current;
    const ms = el && audioSrc ? Math.round(el.currentTime * 1000) : currentMs;
    setHasUserEdits(true);
    setTimedLines((prev) =>
      prev.map((l, i) =>
        i === idx ? { ...l, timeMs: ms, timingStatus: "manually_verified" } : l
      )
    );
    if (idx + 1 < timedLines.length) {
      setFocusedLineIdx(idx + 1);
    }
  }, [audioSrc, currentMs, focusedLineIdx, timedLines.length]);

  // Spacebar tap-to-sync shortcut when on Sync tab
  useEffect(() => {
    if (studioTab !== "sync") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.code === "Space") {
        e.preventDefault();
        stampFocusedLine();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stampFocusedLine, studioTab]);

  const nudgeLineTime = (idx: number, deltaMs: number) => {
    setHasUserEdits(true);
    setTimedLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const base = l.timeMs ?? 0;
        return {
          ...l,
          timeMs: Math.max(0, base + deltaMs),
          timingStatus: "manually_verified",
        };
      })
    );
  };

  const autoSpreadByBpm = () => {
    if (timedLines.length === 0) return;
    const msPerLine = Math.round(((60 / Math.max(50, Math.min(200, bpm))) * 4) * 1000);
    setHasUserEdits(true);
    setTimedLines((prev) =>
      prev.map((l, i) => ({
        ...l,
        timeMs: 2000 + i * msPerLine,
        timingStatus: "estimated",
      }))
    );
    onNotify(
      `Estimated timestamps at ${bpm} BPM (marked Estimated / Unverified — tap against audio to verify).`,
      "info"
    );
  };

  const handleRunAssistant = async () => {
    setAssistantLoading(true);
    try {
      const res = await api.ai.lyricsAssistant({
        ...(activeWorkspaceId ? { workspaceId: activeWorkspaceId } : {}),
        title: songTitle.trim() || "Untitled Release",
        artist: artistName.trim() || "Lead Artist",
        genre: genre.trim() || "Afrobeats",
        promptTheme: assistantTheme.trim() || "Late-night confidence, melody, and real storytelling",
        section: assistantSection,
      });
      setAssistantResult({
        source: res.source,
        ...res.data,
      });
      if (res.data?.bpm && Number.isFinite(res.data.bpm)) {
        setBpm(Math.round(res.data.bpm));
      }
      onNotify("Generated topline & cadence suggestions.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not run songwriting assistant.", "error");
    } finally {
      setAssistantLoading(false);
    }
  };

  const saveVersionSnapshot = useCallback(
    (source: LyricVersionSnapshot["source"] = "manual", label?: string) => {
      if (!rawLyrics.trim()) return;
      const snap: LyricVersionSnapshot = {
        id: `lv_${Date.now()}`,
        label: label || `${source === "ai_merge" ? "Before AI Append" : "Draft"} · v${versions.length + 1}`,
        rawLyrics,
        status: docStatus,
        timingStatus: overallTimingStatus,
        createdAt: new Date().toISOString(),
        source,
      };
      setVersions((prev) => [snap, ...prev].slice(0, 20));
      setLastAutosaveLabel(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      if (source === "manual") {
        onNotify(`Saved snapshot "${snap.label}".`, "success");
      }
    },
    [docStatus, onNotify, overallTimingStatus, rawLyrics, versions.length]
  );

  // Workspace+release scoped local draft autosave (only runs after real user edits, never on initial hydration)
  useEffect(() => {
    if (!hasUserEdits || !activeWorkspaceId) return;
    if (!rawLyrics.trim()) {
      clearScopedLyricsDraft(activeWorkspaceId, selectedReleaseId);
      setLastAutosaveLabel("");
      return;
    }
    const saved = saveScopedLyricsDraft({
      workspaceId: activeWorkspaceId,
      releaseId: selectedReleaseId,
      baseServerHash: baseServerHashRef.current,
      snapshot: currentSnapshot,
    });
    if (saved) {
      setLastAutosaveLabel(
        new Date(saved.updatedAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    }
  }, [activeWorkspaceId, currentSnapshot, hasUserEdits, rawLyrics, selectedReleaseId]);

  const handleRestoreLocalDraft = useCallback(() => {
    if (!draftRecovery || draftRecovery.mode === "none") return;
    const d = draftRecovery.localDraft;
    setSongTitle(d.songTitle);
    setArtistName(d.artistName);
    setLanguage(d.language);
    setBpm(d.bpm);
    setExplicit(d.explicit);
    setWritersText(d.writersText);
    setRawLyrics(d.rawLyrics);
    setDocStatus(d.docStatus);
    setTimedLines(
      Array.isArray(d.timedLines) && d.timedLines.length > 0
        ? d.timedLines
        : parseLyricsWithSections(d.rawLyrics, [])
    );
    setHasUserEdits(true);
    setDraftRecovery(null);
    onNotify("Restored your unsaved local draft into the editor. Save to Release when ready.", "info");
  }, [draftRecovery, onNotify]);

  const handleKeepServerVersion = useCallback(() => {
    if (!activeWorkspaceId) return;
    clearScopedLyricsDraft(activeWorkspaceId, selectedReleaseId);
    setDraftRecovery(null);
    setHasUserEdits(false);
    setLastAutosaveLabel("");
    onNotify("Kept saved server version and cleared local draft.", "info");
  }, [activeWorkspaceId, onNotify, selectedReleaseId]);

  const appendAssistantDraft = (lines: Array<{ text: string; section?: string }>) => {
    // Snapshot original lyrics BEFORE appending optional AI suggestion so original wording is never lost
    if (rawLyrics.trim()) {
      saveVersionSnapshot("ai_merge", "Original before AI suggestion");
    }
    const label = `[${assistantSection.charAt(0).toUpperCase() + assistantSection.slice(1)}]`;
    const draftBlock = [label, ...lines.map((l) => l.text)].join("\n");
    const next = rawLyrics.trim() ? `${rawLyrics.trim()}\n\n${draftBlock}` : draftBlock;
    handleRawLyricsChange(next);
    onNotify("AI suggestion appended below your preserved original draft (snapshot saved).", "success");
  };

  const handleImportLrcFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      const parsed = parseLyricsWithSections(content, []);
      const plain = parsed.map((l) => l.text).join("\n");
      setHasUserEdits(true);
      setRawLyrics(plain);
      setTimedLines(parsed);
      onNotify(`Imported ${parsed.length} lines from ${file.name}.`, "success");
    };
    reader.readAsText(file);
  };

  const handleSaveToRelease = async () => {
    if (!activeWorkspaceId || !selectedReleaseId) {
      onNotify("Select an artist workspace and release first.", "error");
      return;
    }
    if (!rawLyrics.trim()) {
      onNotify("Write or paste lyrics before saving to the release.", "error");
      return;
    }
    const saveWsId = activeWorkspaceId;
    const saveReleaseId = selectedReleaseId;
    const snapshotToSave: LyricsEditableStateSnapshot = {
      ...currentSnapshot,
    };
    const saveEpoch = releaseRequestEpochRef.current;
    setSavingRelease(true);
    try {
      const writers = writersText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const serializedLines = timedLines.map((l) => ({
        timeMs: l.timeMs ?? 0,
        ...(l.endMs && l.timeMs !== null && l.endMs > l.timeMs ? { endMs: l.endMs } : {}),
        timeFormatted: formatLrcTimestamp(l.timeMs ?? 0),
        text: l.text,
        section: l.section,
        timingStatus: l.timingStatus || (l.timeMs !== null ? overallTimingStatus : "untimed"),
      }));
      const snapshotList =
        versions.length > 0
          ? versions
          : [
              {
                id: `lv_${Date.now()}`,
                label: `Saved ${docStatus} v1`,
                rawLyrics,
                status: docStatus,
                timingStatus: overallTimingStatus,
                createdAt: new Date().toISOString(),
                source: "manual" as const,
              },
            ];
      const res = await api.releases.saveLyrics(saveWsId, saveReleaseId, {
        fullText: rawLyrics,
        lrcText: generatedLrc,
        language,
        writers,
        bpm,
        explicit,
        status: docStatus,
        timingStatus: overallTimingStatus,
        versions: snapshotList,
        lines: serializedLines,
      });

      // Clear local draft cleanly after server save succeeds
      clearScopedLyricsDraft(saveWsId, saveReleaseId);

      if (saveEpoch === releaseRequestEpochRef.current) {
        const nextHash = buildLyricsContentHash(snapshotToSave);
        baseServerHashRef.current = nextHash;
        setHasUserEdits(false);
        setDraftRecovery(null);
        setLastAutosaveLabel("");
        setVersions(snapshotList);
        setReleases((prev) =>
          prev.map((r) => (r.id === res.release.id ? res.release : r))
        );
      }

      onNotify(
        metrics.isLrcReady
          ? `Verified synced lyrics saved (${LYRIC_TIMING_STATUS_META[overallTimingStatus].label}).`
          : `Lyrics saved as ${docStatus} · Timing: ${LYRIC_TIMING_STATUS_META[overallTimingStatus].label}.`,
        "success"
      );
    } catch (err: any) {
      // Preserve local draft so zero work is lost if saving fails
      saveScopedLyricsDraft({
        workspaceId: saveWsId,
        releaseId: saveReleaseId,
        baseServerHash: baseServerHashRef.current,
        snapshot: snapshotToSave,
      });
      onNotify(
        err?.message
          ? `${err.message} (Your local draft remains safely backed up in this browser.)`
          : "Could not save lyrics to release. Local draft preserved.",
        "error"
      );
    } finally {
      setSavingRelease(false);
    }
  };

  const handleExportPdfSheet = async () => {
    if (!rawLyrics.trim()) return;
    try {
      await exportUnicodeLyricsPdf({
        songTitle: songTitle || "Untitled Lyrics",
        artistName: artistName || "Artist",
        language,
        bpm,
        explicit,
        docStatus,
        timingStatusLabel: LYRIC_TIMING_STATUS_META[overallTimingStatus].label,
        writers: writersText,
        rawLyrics,
      });
      onNotify("Exported Unicode PDF lyric sheet (Noto Sans).", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to export PDF lyric sheet.", "error");
    }
  };

  const handleSendVisualBriefToCoverArtBrain = async () => {
    if (!activeWorkspaceId) {
      onNotify("Select a workspace first.", "error");
      return;
    }
    const excerpt = (
      metrics.quoteCandidates[selectedQuoteIdx]?.text ||
      timedLines[0]?.text ||
      ""
    ).trim();
    if (!excerpt) {
      onNotify("Write lyrics first to anchor a visual brief.", "error");
      return;
    }
    const fmt =
      LYRIC_VISUAL_BRIEF_FORMATS.find((f) => f.id === visualBriefFormat) ||
      LYRIC_VISUAL_BRIEF_FORMATS[0];
    setSendingVisualBrief(true);
    try {
      await api.creativeIntelligence.createLyricVisualBrief(activeWorkspaceId, {
        title: songTitle.trim() || "Untitled Release",
        lyricExcerpt: excerpt,
        visualFormatLabel: fmt.label,
        aspectRatio: fmt.aspectRatio,
        mood: `${genre} · ${language} · ${fmt.description}`,
        releaseId: selectedReleaseId || undefined,
      });
      onNotify(
        `Sent "${fmt.label}" brief straight to the central Cover Art Brain.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not send lyric visual brief.", "error");
    } finally {
      setSendingVisualBrief(false);
    }
  };

  const downloadTextFile = (filename: string, content: string, mime = "text/plain;charset=utf-8") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`Copied ${label} to clipboard`, "success");
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onNotify(`Failed to copy ${label}`, "error");
    }
  };

  // Visual Preview timer (when visualPreviewPlaying without audio)
  useEffect(() => {
    if (!visualPreviewPlaying || isPlaying) return;
    const id = window.setInterval(() => {
      setCurrentMs((prev) => {
        const maxMs = Math.max(
          durationMs,
          (timedLines[timedLines.length - 1]?.timeMs ?? 0) + 4000,
          timedLines.length * 3000
        );
        const next = prev + 250;
        return next >= maxMs ? 0 : next;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [durationMs, isPlaying, timedLines, visualPreviewPlaying]);

  const activeVisualLineIndex = useMemo(() => {
    if (timedLines.length === 0) return -1;
    let chosen = 0;
    for (let i = 0; i < timedLines.length; i++) {
      const t = timedLines[i].timeMs ?? i * 3000;
      if (currentMs >= t) chosen = i;
    }
    return chosen;
  }, [currentMs, timedLines]);

  const handleExportVisualPng = async () => {
    const targetLines =
      metrics.quoteCandidates.length > 0
        ? [
            metrics.quoteCandidates[selectedQuoteIdx % metrics.quoteCandidates.length]?.text || "",
          ]
        : timedLines.slice(0, 3).map((l) => l.text);

    if (!targetLines[0]) {
      onNotify("Add at least one lyric line to export a visual card.", "info");
      return;
    }

    setExportingVisual(true);
    try {
      const theme = VISUAL_THEMES.find((t) => t.id === visualTheme) || VISUAL_THEMES[0];
      const { w, h } = ASPECT_RATIO_DIMS[visualRatio];
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");

      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, w, h);

      if (useCoverBackdrop && selectedRelease?.coverUrl) {
        try {
          const cover = new Image();
          cover.crossOrigin = "anonymous";
          await new Promise<void>((res, rej) => {
            cover.onload = () => res();
            cover.onerror = () => rej();
            cover.src = selectedRelease.coverUrl!;
          });
          ctx.save();
          ctx.globalAlpha = 0.22;
          const scale = Math.max(w / cover.width, h / cover.height);
          const cw = cover.width * scale;
          const ch = cover.height * scale;
          ctx.drawImage(cover, (w - cw) / 2, (h - ch) / 2, cw, ch);
          ctx.restore();
        } catch {
          // Graceful fallback if remote cover blocks CORS
        }
      }

      // Perimeter editorial hairline
      ctx.strokeStyle = theme.muted;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, w - 96, h - 96);
      ctx.globalAlpha = 1;

      // Top Track Metadata
      ctx.fillStyle = theme.accent;
      ctx.font = "700 24px monospace";
      ctx.textAlign = "left";
      ctx.fillText(
        `${(artistName || "ARTIST").toUpperCase()}  ·  ${(songTitle || "OFFICIAL LYRICS").toUpperCase()}`,
        84,
        118,
        w - 168
      );

      // Center Quote Typography with clean word-wrap
      const text = `“${targetLines.join(" / ")}”`;
      ctx.fillStyle = theme.text;
      const fontSize = w >= 1600 ? 64 : 56;
      ctx.font = `700 ${fontSize}px Georgia, serif`;
      const maxWidth = w - 168;
      const words = text.split(/\s+/);
      const wrapped: string[] = [];
      let current = "";
      for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && current) {
          wrapped.push(current);
          current = word;
        } else {
          current = test;
        }
      }
      if (current) wrapped.push(current);

      const lineH = fontSize * 1.32;
      const blockTop = (h - wrapped.length * lineH) / 2 + fontSize * 0.4;
      wrapped.forEach((ln, idx) => {
        ctx.fillText(ln, 84, blockTop + idx * lineH);
      });

      // Bottom Credit
      ctx.fillStyle = theme.muted;
      ctx.font = "600 22px monospace";
      const creditLine = [
        writersText ? `Written by ${writersText}` : "",
        language,
        `${bpm} BPM`,
      ]
        .filter(Boolean)
        .join("  ·  ");
      ctx.fillText(creditLine, 84, h - 88, w - 168);

      const link = document.createElement("a");
      link.download = `${(songTitle || "lyric-card").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${visualRatio.replace(":", "x")}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      onNotify("Exported high-resolution Lyric Quote PNG", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not export visual lyric PNG", "error");
    } finally {
      setExportingVisual(false);
    }
  };

  const handleExportVerticalVideo = async () => {
    const usableLines = timedLines.filter((l) => l.text.trim().length > 0);
    if (usableLines.length === 0) {
      onNotify("Add at least one lyric line before exporting a Reels / TikTok video.", "info");
      return;
    }
    setExportingVideo(true);
    setVideoExportPct(0);
    try {
      const theme = VISUAL_THEMES.find((t) => t.id === visualTheme) || VISUAL_THEMES[0];
      const accentHex =
        useDnaAccent && artistDna?.palette?.[0] ? artistDna.palette[0] : theme.accent;
      const result = await exportVerticalLyricVideo({
        lines: usableLines.map((l, idx) => ({
          text: l.text,
          timeMs: l.timeMs !== null ? l.timeMs : idx * 2800,
        })),
        songTitle: songTitle || "Official Lyrics",
        artistName: artistName || "Artist",
        bgHex: theme.bg,
        textHex: theme.text,
        mutedHex: theme.muted,
        accentHex,
        coverUrl: selectedRelease?.coverUrl || null,
        useCoverBackdrop,
        bpm: Number(bpm) || 96,
        audioElement: audioRef.current,
        maxDurationSeconds: 16,
        onProgress: (pct) => setVideoExportPct(pct),
      });
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.download = `${(songTitle || "lyric-video").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-9x16.${result.extension}`;
      a.href = url;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      onNotify(
        `Exported ${result.durationSec}s vertical lyric video (${result.extension.toUpperCase()}${result.hasAudio ? " with audio" : " · visual cut"}).`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not export vertical lyric video.", "error");
    } finally {
      setExportingVideo(false);
      setVideoExportPct(0);
    }
  };

  const activeTheme = VISUAL_THEMES.find((t) => t.id === visualTheme) || VISUAL_THEMES[0];
  const effectiveAccent =
    useDnaAccent && artistDna?.palette?.[0] ? artistDna.palette[0] : activeTheme.accent;
  const previewQuoteLine = useMemo(() => {
    const picked = metrics.quoteCandidates[selectedQuoteIdx] || metrics.quoteCandidates[0];
    if (picked?.text) return picked.text;
    if (analyzedLines[0]?.text) return analyzedLines[0].text;
    return songTitle
      ? `Write your first bar for “${songTitle}” and preview it live here.`
      : "Paste or write your lyrics on the left — your release lyric card updates live here.";
  }, [analyzedLines, metrics.quoteCandidates, selectedQuoteIdx, songTitle]);

  return (
    <div className="space-y-4">
      {/* Studio Context & Release Selector */}
      <div className="rounded-xl border border-white/10 bg-[#111115] p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
              {mode === "admin" ? "Creative Department · Lyrics Studio" : "Lyrics Brain & Sync Studio"}
            </p>
            <h3 className="text-base sm:text-lg font-semibold text-white">
              Songwriting, Cadence &amp; .LRC Sync Workbench
            </h3>
            <p className="text-xs text-white/55">
              Write or paste artist-supplied lyrics verbatim, inspect syllable pocket &amp; rhyme schemes, tap-sync `.LRC` timings to real master audio, preview kinetic lyric cards, and save straight to Release Readiness.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={savingRelease || !selectedReleaseId}
              onClick={() => void handleSaveToRelease()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:opacity-90 disabled:opacity-45 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              {savingRelease ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save to Release</span>
            </button>
            {mode === "admin" && onOpenWorkQueue && (
              <button
                type="button"
                onClick={onOpenWorkQueue}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF1E1E]" />
                <span>Open Work Queue</span>
              </button>
            )}
          </div>
        </div>

        {/* Workspace / Release Selector Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-3 border-t border-white/[0.07]">
          {mode === "admin" && (
            <label className="md:col-span-4 space-y-1 text-xs">
              <span className="text-[11px] font-semibold text-white/60">Artist Workspace</span>
              <select
                value={activeWorkspaceId}
                onChange={(e) => setActiveWorkspaceId(e.target.value)}
                disabled={loadingContext}
                className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
              >
                {workspaces.length === 0 && <option value="">Loading workspaces…</option>}
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.artistName} · {ws.genre}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={`${mode === "admin" ? "md:col-span-5" : "md:col-span-7"} space-y-1 text-xs`}>
            <span className="text-[11px] font-semibold text-white/60">Linked Release</span>
            <select
              value={selectedReleaseId}
              onChange={(e) => {
                const rid = e.target.value;
                setSelectedReleaseId(rid);
                const found = releases.find((r) => r.id === rid) || null;
                const ws = workspaces.find((w) => w.id === activeWorkspaceId);
                hydrateFromRelease(found, activeWorkspaceId, ws?.artistName, ws?.genre);
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white focus:outline-none focus:border-white/30"
            >
              {releases.length === 0 ? (
                <option value="">Standalone Draft (no release yet)</option>
              ) : (
                releases.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.releaseType}){r.lyrics?.synced ? " — .LRC Synced" : ""}
                  </option>
                ))
              )}
            </select>
          </label>
          <div className={`${mode === "admin" ? "md:col-span-3" : "md:col-span-5"} flex items-end justify-end gap-3 text-[11px] font-mono tabular-nums text-white/60 pb-1.5`}>
            <span>{metrics.totalLines} lines</span>
            <span>·</span>
            <span>{metrics.wordCount} words</span>
            <span>·</span>
            <span className={metrics.isLrcReady ? "text-emerald-400 font-bold" : "text-amber-300"}>
              {metrics.syncedCount} timed ({LYRIC_TIMING_STATUS_META[overallTimingStatus].shortLabel})
            </span>
          </div>
        </div>

        {/* Scoped Draft Recovery / Server Conflict Banner (never silently overwrites) */}
        {draftRecovery && draftRecovery.mode !== "none" && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-3.5 space-y-2.5 text-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-100">
                    {draftRecovery.mode === "conflict"
                      ? "Unsaved Local Draft Differs from Saved Release Lyrics"
                      : "Unsaved Local Draft Found for This Release"}
                  </p>
                  <p className="text-[11px] text-amber-200/80">
                    Local browser draft saved{" "}
                    {new Date(draftRecovery.localDraft.updatedAt).toLocaleString()} (
                    {draftRecovery.localDraft.timedLines?.length || 0} lines). Server copy has not been overwritten.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleRestoreLocalDraft}
                  className="rounded-lg bg-amber-400 hover:bg-amber-300 text-black px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                >
                  Restore Local Draft
                </button>
                <button
                  type="button"
                  onClick={handleKeepServerVersion}
                  className="rounded-lg border border-white/20 bg-[#0B0B0E] hover:border-white/40 text-white px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                >
                  {draftRecovery.mode === "conflict" ? "Keep Server Version" : "Discard Draft"}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-white/10 bg-[#0B0B0E] p-2.5 space-y-1">
                <div className="font-mono text-[10px] uppercase text-white/50">
                  Saved Server Version
                </div>
                {draftRecovery.serverPreviewLines.length > 0 ? (
                  <pre className="font-mono text-white/75 whitespace-pre-wrap leading-snug">
                    {draftRecovery.serverPreviewLines.join("\n")}
                  </pre>
                ) : (
                  <p className="text-white/45 italic">Empty on server</p>
                )}
              </div>
              <div className="rounded-lg border border-amber-400/25 bg-[#0B0B0E] p-2.5 space-y-1">
                <div className="font-mono text-[10px] uppercase text-amber-300">
                  Unsaved Local Draft
                </div>
                <pre className="font-mono text-amber-100 whitespace-pre-wrap leading-snug">
                  {draftRecovery.localPreviewLines.join("\n")}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* Artist DNA Sync Status Bar */}
        {artistDna && (artistDna.artistName || artistDna.palette.length > 0 || artistDna.tone) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400 shrink-0">
                <Sparkles className="w-3 h-3" />
                Artist DNA Synced
              </span>
              {artistDna.artistName && (
                <span className="font-semibold text-white">{artistDna.artistName}</span>
              )}
              {artistDna.directionName && (
                <span className="text-white/55 truncate">· {artistDna.directionName}</span>
              )}
              {artistDna.tone && (
                <span className="text-white/50 truncate hidden sm:inline">· {artistDna.tone}</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {artistDna.palette.length > 0 && (
                <span className="inline-flex items-center gap-1" title="Artist DNA Palette">
                  {artistDna.palette.map((hex, i) => (
                    <span
                      key={`${hex}_${i}`}
                      className="w-3 h-3 rounded-full border border-white/25"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              )}
              {artistDna.palette.length > 0 && (
                <button
                  type="button"
                  onClick={() => setUseDnaAccent((v) => !v)}
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold cursor-pointer ${
                    useDnaAccent
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                      : "border-white/15 text-white/60"
                  }`}
                >
                  {useDnaAccent ? "DNA Color ON" : "Use DNA Color"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.07]" role="tablist">
          {[
            { id: "write" as const, label: "1. Write & Cadence", icon: <FileText className="w-3.5 h-3.5" /> },
            { id: "sync" as const, label: "2. Audio & .LRC Sync", icon: <Clock className="w-3.5 h-3.5" /> },
            { id: "visual" as const, label: "3. Visual & Lyric Motion", icon: <Film className="w-3.5 h-3.5" /> },
            { id: "export" as const, label: "4. Export & Dispatch", icon: <Send className="w-3.5 h-3.5" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={studioTab === item.id}
              onClick={() => setStudioTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                studioTab === item.id
                  ? "bg-white text-black font-bold"
                  : "border border-white/10 bg-[#0B0B0E] text-white/65 hover:text-white"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: WRITE, TOPLINE ASSISTANT & CADENCE ANALYZER */}
      {studioTab === "write" && (
        <div className="space-y-4">
          {/* Songsheet Credits Bar */}
          <div className="rounded-xl border border-white/10 bg-[#111115] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
            <label className="lg:col-span-2 space-y-1">
              <span className="text-[11px] text-white/60">Song Title</span>
              <input
                type="text"
                value={songTitle}
                onChange={(e) => {
                  setHasUserEdits(true);
                  setSongTitle(e.target.value);
                }}
                placeholder="e.g. Lagos After Dark"
                className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/60">Artist</span>
              <input
                type="text"
                value={artistName}
                onChange={(e) => {
                  setHasUserEdits(true);
                  setArtistName(e.target.value);
                }}
                placeholder="Artist name"
                className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/60">Language</span>
              <select
                value={language}
                onChange={(e) => {
                  setHasUserEdits(true);
                  setLanguage(e.target.value);
                }}
                className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs text-white"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-white/60">BPM</span>
              <input
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => {
                  setHasUserEdits(true);
                  setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 112)));
                }}
                className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs font-mono tabular-nums text-white"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[11px] text-white/60">Status &amp; Advisory</span>
              <div className="flex gap-1.5">
                <select
                  value={docStatus}
                  onChange={(e) => {
                    setHasUserEdits(true);
                    setDocStatus(e.target.value as LyricDocumentStatus);
                  }}
                  className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0B0B0E] px-2 py-1.5 text-xs text-white"
                >
                  <option value="draft">Draft</option>
                  <option value="in_review">In Review</option>
                  <option value="final">Final</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setHasUserEdits(true);
                    setExplicit((v) => !v);
                  }}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    explicit
                      ? "border-[#FF1E1E]/60 bg-[#FF1E1E]/15 text-white"
                      : "border-white/10 bg-[#0B0B0E] text-white/70"
                  }`}
                >
                  {explicit ? "E" : "Clean"}
                </button>
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-white/55">
              <span>
                {hasUnsavedServerDiff
                  ? lastAutosaveLabel
                    ? `Unsaved edits · Local draft backed up ${lastAutosaveLabel}`
                    : "Unsaved changes — click Save to Release to publish"
                  : "Synced with release server record"}{" "}
                · {versions.length} snapshot{versions.length === 1 ? "" : "s"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!rawLyrics.trim()}
                  onClick={() => saveVersionSnapshot("manual")}
                  className="rounded-md border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Save Snapshot
                </button>
                {versions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const prev = versions[0];
                      saveVersionSnapshot("restore", "Before restore");
                      handleRawLyricsChange(prev.rawLyrics);
                      setDocStatus(prev.status);
                      onNotify(`Restored "${prev.label}".`, "info");
                    }}
                    className="rounded-md border border-white/10 bg-[#0B0B0E] hover:border-white/30 px-2.5 py-1 text-[11px] text-white/75 hover:text-white cursor-pointer"
                  >
                    Restore Latest
                  </button>
                )}
              </div>
            </div>
            <label className="sm:col-span-2 lg:col-span-6 space-y-1">
              <span className="text-[11px] text-white/60">
                Songwriters / Composers (comma separated — updates Publishing Readiness)
              </span>
              <input
                type="text"
                value={writersText}
                onChange={(e) => {
                  setHasUserEdits(true);
                  setWritersText(e.target.value);
                }}
                placeholder="e.g. Tunde Adebayo, Sarah Mensah"
                className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1.5 text-xs text-white"
              />
            </label>
          </div>

          {/* Collapsible Songwriting & Topline AI Co-Writer */}
          <div className="rounded-xl border border-white/10 bg-[#111115] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Wand2 className="w-4 h-4 text-[#FF1E1E]" />
                <span>Songwriting &amp; Topline Co-Writer</span>
                <span className="text-[11px] font-normal text-white/45">
                  Optional hook ideas, rhyme schemes &amp; pocket tips (never edits your text without permission)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAssistant((v) => !v)}
                className="rounded-lg border border-white/15 bg-[#0B0B0E] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                {showAssistant ? "Hide Co-Writer" : "Open Topline Co-Writer"}
              </button>
            </div>

            {showAssistant && (
              <div className="pt-2 border-t border-white/[0.07] space-y-3 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                  <select
                    value={assistantSection}
                    onChange={(e) => setAssistantSection(e.target.value as any)}
                    className="md:col-span-3 rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="chorus">Chorus / Main Hook</option>
                    <option value="verse">Verse</option>
                    <option value="pre-chorus">Pre-Chorus</option>
                    <option value="bridge">Bridge</option>
                  </select>
                  <input
                    type="text"
                    value={assistantTheme}
                    onChange={(e) => setAssistantTheme(e.target.value)}
                    placeholder="Theme, story, or emotion (e.g. midnight celebration after overcoming struggle)"
                    className="md:col-span-6 rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={assistantLoading}
                    onClick={() => void handleRunAssistant()}
                    className="md:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:opacity-90 disabled:opacity-50 px-3 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    {assistantLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Generate Ideas</span>
                  </button>
                </div>

                {assistantResult && (
                  <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-white/60">
                      <span>Rhyme: {assistantResult.rhymeScheme || "AABB / Pocket"}</span>
                      <span>{assistantResult.syllableCadenceTip}</span>
                    </div>
                    {Array.isArray(assistantResult.lines) && assistantResult.lines.length > 0 && (
                      <div className="space-y-1">
                        {assistantResult.lines.map((ln, idx) => (
                          <div key={idx} className="text-xs text-white/90 font-mono">
                            {ln.text}
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(assistantResult.hookVariations) && assistantResult.hookVariations.length > 0 && (
                      <div className="pt-1 border-t border-white/[0.07] space-y-1">
                        <div className="text-[10px] font-mono uppercase text-[#FF1E1E]">Hook Variations</div>
                        {assistantResult.hookVariations.map((h, i) => (
                          <div key={i} className="text-xs text-amber-200/90 italic">
                            “{h}”
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(assistantResult.lines) && assistantResult.lines.length > 0 && (
                      <button
                        type="button"
                        onClick={() => appendAssistantDraft(assistantResult.lines || [])}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/[0.05] hover:bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Insert Draft into Manuscript</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Two-Column Editor + Syllable / End-Rhyme Analyzer */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#111115] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {["[Intro]", "[Verse 1]", "[Pre-Chorus]", "[Chorus]", "[Bridge]", "[Outro]"].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        handleRawLyricsChange(rawLyrics.trim() ? `${rawLyrics.trim()}\n\n${tag}\n` : `${tag}\n`)
                      }
                      className="rounded border border-white/10 bg-[#0B0B0E] hover:border-white/30 px-2 py-1 text-[10px] font-mono text-white/75 cursor-pointer whitespace-nowrap"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#0B0B0E] hover:border-white/30 px-2 py-1 text-[10px] font-semibold text-white/80 cursor-pointer whitespace-nowrap">
                  <Upload className="w-3 h-3" />
                  <span>Import .LRC / .TXT</span>
                  <input
                    type="file"
                    accept=".lrc,.txt,.srt"
                    onChange={handleImportLrcFile}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={16}
                value={rawLyrics}
                onChange={(e) => handleRawLyricsChange(e.target.value)}
                placeholder={`[Verse 1]\nCity lights hum low across the lagoon\nKick drum pocket moving under the moon\n\n[Chorus]\nHold the chorus till the morning light\nWe built the signal from a spark in the night`}
                className="w-full rounded-xl border border-white/10 bg-[#0B0B0E] p-3.5 text-xs sm:text-sm font-mono leading-relaxed text-white placeholder:text-white/25 focus:outline-none focus:border-white/30"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-white/50">
                <span>Est. Vocal Read: {metrics.estReadLabel} · Avg {metrics.avgSyllables} syllables/line</span>
                {rawLyrics && (
                  <button
                    type="button"
                    onClick={() => handleRawLyricsChange("")}
                    className="inline-flex items-center gap-1 text-white/55 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Clear Manuscript</span>
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4 flex flex-col">
              {/* Live Editorial Lyric Card Preview */}
              <div className="rounded-xl border border-white/10 bg-[#111115] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-white/75">
                      Live Lyric Preview
                    </span>
                    <span className="text-[10px] font-mono text-white/40">
                      · {visualRatio}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStudioTab("visual")}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#FF1E1E] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <Film className="w-3 h-3" />
                    <span>Motion &amp; PNG →</span>
                  </button>
                </div>

                <div
                  className={`relative overflow-hidden rounded-xl border border-white/10 w-full flex flex-col justify-between p-5 ${
                    visualRatio === "16:9"
                      ? "aspect-video"
                      : visualRatio === "1:1"
                      ? "aspect-square max-h-[260px] mx-auto"
                      : visualRatio === "4:5"
                      ? "aspect-[4/5] max-h-[290px] mx-auto"
                      : "aspect-[9/16] max-h-[290px] mx-auto"
                  }`}
                  style={{ backgroundColor: activeTheme.bg, color: activeTheme.text }}
                >
                  {useCoverBackdrop && selectedRelease?.coverUrl && (
                    <>
                      <img
                        src={selectedRelease.coverUrl}
                        alt={songTitle || "Release cover"}
                        className="absolute inset-0 w-full h-full object-cover opacity-30"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(180deg, ${activeTheme.bg}dd 0%, ${activeTheme.bg}99 50%, ${activeTheme.bg}ee 100%)`,
                        }}
                      />
                    </>
                  )}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{ backgroundColor: effectiveAccent }}
                  />
                  <div className="relative z-10 flex items-center justify-between gap-2 text-[9px] font-mono uppercase tracking-[0.2em]" style={{ color: effectiveAccent }}>
                    <span className="truncate font-bold">
                      {artistName || artistDna?.artistName || "ARTIST"} · {songTitle || "UNTITLED"}
                    </span>
                    <span className="shrink-0 opacity-80">{bpm} BPM</span>
                  </div>
                  <div className="relative z-10 my-auto py-3">
                    <p
                      className="font-serif text-base sm:text-lg font-bold leading-snug tracking-tight"
                      style={{ color: activeTheme.text }}
                    >
                      “{previewQuoteLine}”
                    </p>
                  </div>
                  <div className="relative z-10 flex items-center justify-between gap-2 text-[8.5px] font-mono uppercase tracking-[0.16em]" style={{ color: activeTheme.muted }}>
                    <span className="truncate">
                      {writersText ? `Writers: ${writersText}` : genre || artistDna?.genre || language}
                    </span>
                    <span className="shrink-0">{explicit ? "EXPLICIT" : "CLEAN"}</span>
                  </div>
                </div>

                {/* Compact theme swatches & ratio switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {VISUAL_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        title={t.label}
                        onClick={() => setVisualTheme(t.id)}
                        className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                          visualTheme === t.id ? "border-white scale-110" : "border-white/25 opacity-75 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: t.bg }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {(["9:16", "4:5", "1:1", "16:9"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setVisualRatio(r)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold cursor-pointer ${
                          visualRatio === r
                            ? "bg-white text-black"
                            : "border border-white/10 text-white/55 hover:text-white"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Cadence, Syllables & End-Rhyme Map */}
              <div className="rounded-xl border border-white/10 bg-[#111115] p-4 space-y-2.5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Cadence, Syllables &amp; End-Rhyme Map
                  </span>
                  <span className="font-mono text-[10px] text-white/45 tabular-nums">
                    {metrics.quoteCandidates.length} quote hooks
                  </span>
                </div>

                {analyzedLines.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-5 text-xs text-white/45 border border-dashed border-white/10 rounded-xl">
                    <Music2 className="w-5 h-5 text-white/25 mb-2" />
                    <p>Paste or write lyrics on the left to inspect syllables per bar, end-rhyme grouping, and streaming quote lines.</p>
                  </div>
                ) : (
                  <div className="space-y-1 max-h-[260px] overflow-y-auto pr-1">
                    {analyzedLines.map((ln) => (
                      <div
                        key={ln.id}
                        className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-mono text-[10px] text-white/35 w-5 text-right tabular-nums shrink-0">
                            {ln.idx + 1}
                          </span>
                          <span className="font-mono text-[9.5px] uppercase text-[#FF1E1E] shrink-0 w-16 truncate">
                            {ln.section}
                          </span>
                          <span className="text-white/90 truncate">{ln.text}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums shrink-0">
                          <span className="text-white/60" title="Syllable count">
                            {ln.syllables}s
                          </span>
                          <span className="text-amber-300 font-bold w-3 text-center" title="End-rhyme scheme group">
                            {ln.rhymeGroup}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {analyzedLines.length > 0 && (
                  <div className="mt-2 pt-2.5 border-t border-white/[0.08] space-y-2 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        Lyric Intelligence · {intelligence.rhymePattern}
                      </span>
                      <span className="font-mono text-[10px] text-white/50 tabular-nums">
                        {intelligence.endRhymePairCount} end · {intelligence.internalRhymeLineCount} internal · {intelligence.multisyllabicRhymeCount} multi
                      </span>
                    </div>
                    <p className="text-white/70 leading-relaxed">{intelligence.cadenceAssessment}</p>
                    <p className="text-white/60 leading-relaxed">
                      <span className="text-white/85 font-semibold">Language &amp; Code-Switching:</span>{" "}
                      {intelligence.languageProfile.note}
                    </p>
                    <p className="text-white/60 leading-relaxed">
                      <span className="text-white/85 font-semibold">Story &amp; Imagery:</span>{" "}
                      {intelligence.storytellingNote}
                    </p>
                    {intelligence.inconsistencies.length > 0 && (
                      <div className="text-amber-300/90 space-y-0.5">
                        {intelligence.inconsistencies.map((msg, i) => (
                          <div key={i}>• {msg}</div>
                        ))}
                      </div>
                    )}
                    <p className="text-[10px] text-white/40 leading-snug">
                      {intelligence.confidenceNote}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUDIO PLAYBACK & LINE-BY-LINE .LRC TIME-SYNC */}
      {studioTab === "sync" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-white/10 bg-[#111115] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-white">
                  Master Audio Transport &amp; Tap-to-Sync Deck
                </div>
                <p className="text-[11px] text-white/50">
                  Play the song and press <span className="font-mono text-white">Space</span> (or click Stamp) to record manually verified timestamps. Current sync status:{" "}
                  <span className="text-white font-semibold">
                    {LYRIC_TIMING_STATUS_META[overallTimingStatus].label}
                  </span>
                  {!LYRIC_TIMING_STATUS_META[overallTimingStatus].verified && " — not verified for DSP release."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={loadingAudio || !selectedRelease}
                  onClick={() => void handleLoadReleaseAudio()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-45 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  {loadingAudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Disc3 className="w-3.5 h-3.5 text-[#FF1E1E]" />}
                  <span>Load Release Master</span>
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap">
                  <FileAudio className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>Load Local Track</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleLocalAudioUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <audio
              ref={audioRef}
              src={audioSrc || undefined}
              onTimeUpdate={() => {
                if (audioRef.current) setCurrentMs(Math.round(audioRef.current.currentTime * 1000));
              }}
              onLoadedMetadata={() => {
                if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
                  setDurationMs(Math.round(audioRef.current.duration * 1000));
                }
              }}
              onEnded={() => setIsPlaying(false)}
              className="hidden"
            />

            <div className="rounded-lg border border-white/[0.08] bg-[#0B0B0E] p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? "Pause" : "Play"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => seekByMs(-5000)}
                  className="rounded-lg border border-white/10 bg-[#111115] px-2.5 py-1.5 text-[11px] font-mono text-white/80 hover:text-white cursor-pointer"
                >
                  -5s
                </button>
                <button
                  type="button"
                  onClick={() => seekByMs(5000)}
                  className="rounded-lg border border-white/10 bg-[#111115] px-2.5 py-1.5 text-[11px] font-mono text-white/80 hover:text-white cursor-pointer"
                >
                  +5s
                </button>
                <span className="font-mono text-xs tabular-nums text-white ml-1">
                  {formatLrcTimestamp(currentMs)}
                  {durationMs > 0 ? ` / ${formatLrcTimestamp(durationMs)}` : ""}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {audioLabel && (
                  <span className="text-[11px] text-white/55 truncate max-w-[200px]">
                    {audioLabel}
                  </span>
                )}
                <div className="flex items-center gap-1 border border-white/10 rounded-lg p-0.5 bg-[#111115]">
                  {([0.75, 1, 1.25] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setPlaybackRate(rate)}
                      className={`rounded px-2 py-0.5 text-[10px] font-mono font-bold cursor-pointer ${
                        playbackRate === rate ? "bg-white text-black" : "text-white/60"
                      }`}
                    >
                      {rate}×
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={stampFocusedLine}
                  disabled={timedLines.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40 px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Stamp Line #{focusedLineIdx + 1} (Space)</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 rounded-xl border border-white/10 bg-[#111115] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  Lyric Timing Queue ({metrics.syncedCount}/{timedLines.length} timed · {LYRIC_TIMING_STATUS_META[overallTimingStatus].shortLabel})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={autoSpreadByBpm}
                    disabled={timedLines.length === 0}
                    className="rounded-lg border border-white/15 bg-[#0B0B0E] px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:text-white cursor-pointer"
                  >
                    Auto-Estimate ({bpm} BPM)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHasUserEdits(true);
                      setTimedLines((prev) =>
                        prev.map((l) => ({ ...l, timeMs: null, timingStatus: "untimed" }))
                      );
                    }}
                    className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1 text-[11px] font-semibold text-white/60 hover:text-white cursor-pointer"
                  >
                    Clear Times
                  </button>
                </div>
              </div>

              {timedLines.length === 0 ? (
                <div className="p-8 text-center text-xs text-white/50 border border-dashed border-white/10 rounded-xl">
                  Add lyrics in Step 1 (Write &amp; Cadence) first, then return here to sync timestamps.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                  {timedLines.map((ln, idx) => {
                    const isFocused = idx === focusedLineIdx;
                    return (
                      <div
                        key={ln.id}
                        onClick={() => setFocusedLineIdx(idx)}
                        className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isFocused
                            ? "border-[#FF1E1E] bg-[#FF1E1E]/10"
                            : "border-white/[0.07] bg-[#0B0B0E] hover:border-white/20"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="font-mono text-[10px] text-white/40 w-5 tabular-nums">
                            {idx + 1}
                          </span>
                          <span
                            className={`font-mono text-[11px] px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                              ln.timeMs !== null
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-white/[0.04] text-white/40 border border-white/10"
                            }`}
                          >
                            {ln.timeMs !== null ? `[${formatLrcTimestamp(ln.timeMs)}]` : "--:--.--"}
                          </span>
                          <span className="text-xs text-white truncate">{ln.text}</span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => nudgeLineTime(idx, -100)}
                            className="rounded border border-white/10 bg-[#111115] px-1.5 py-1 text-[10px] font-mono text-white/70 hover:text-white cursor-pointer"
                            title="Shift earlier by 100ms"
                          >
                            -0.1s
                          </button>
                          <button
                            type="button"
                            onClick={() => nudgeLineTime(idx, 100)}
                            className="rounded border border-white/10 bg-[#111115] px-1.5 py-1 text-[10px] font-mono text-white/70 hover:text-white cursor-pointer"
                            title="Shift later by 100ms"
                          >
                            +0.1s
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setHasUserEdits(true);
                              setFocusedLineIdx(idx);
                              const el = audioRef.current;
                              const ms = el && audioSrc ? Math.round(el.currentTime * 1000) : currentMs;
                              setTimedLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, timeMs: ms, timingStatus: "manually_verified" }
                                    : row
                                )
                              );
                            }}
                            className="rounded bg-white/10 hover:bg-white/20 px-2 py-1 text-[10px] font-semibold text-white cursor-pointer"
                          >
                            Stamp
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 rounded-xl border border-white/10 bg-[#111115] p-4 space-y-2.5 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Live .LRC Output</span>
                <button
                  type="button"
                  onClick={() => void handleCopyText("lrc", generatedLrc, ".LRC file text")}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF1E1E] cursor-pointer"
                >
                  {copiedKey === "lrc" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>Copy</span>
                </button>
              </div>
              <pre className="flex-1 rounded-lg border border-white/[0.08] bg-[#0B0B0E] p-3 text-[11px] font-mono text-white/80 overflow-auto max-h-[420px] whitespace-pre-wrap">
                {generatedLrc}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VISUAL QUOTE CARDS & KINETIC LYRIC MOTION PREVIEWER */}
      {studioTab === "visual" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#111115] p-4 space-y-4">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-white">Visual Direction &amp; Ratio</span>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {(Object.keys(ASPECT_RATIO_DIMS) as VisualRatioId[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setVisualRatio(r)}
                    className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold text-left cursor-pointer ${
                      visualRatio === r
                        ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-white"
                        : "border-white/10 bg-[#0B0B0E] text-white/65"
                    }`}
                  >
                    {ASPECT_RATIO_DIMS[r].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-white">Editorial Typography Palette</span>
              <div className="grid grid-cols-1 gap-1.5 pt-1">
                {VISUAL_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setVisualTheme(t.id)}
                    className={`rounded-lg border px-3 py-2 flex items-center justify-between text-xs cursor-pointer ${
                      visualTheme === t.id
                        ? "border-white/40 bg-white/[0.08] text-white font-semibold"
                        : "border-white/10 bg-[#0B0B0E] text-white/70"
                    }`}
                  >
                    <span>{t.label}</span>
                    <div className="flex items-center gap-1">
                      {[t.bg, t.text, t.accent].map((hex) => (
                        <span
                          key={hex}
                          className="w-3 h-3 rounded-sm border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {metrics.quoteCandidates.length > 0 && (
              <label className="block space-y-1 text-xs">
                <span className="text-[11px] font-semibold text-white/70">
                  Featured Quote Hook ({metrics.quoteCandidates.length} candidates)
                </span>
                <select
                  value={selectedQuoteIdx}
                  onChange={(e) => setSelectedQuoteIdx(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-2 text-xs text-white"
                >
                  {metrics.quoteCandidates.map((q, idx) => (
                    <option key={q.id} value={idx}>
                      “{q.text}”
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
              <input
                type="checkbox"
                checked={useCoverBackdrop}
                onChange={(e) => setUseCoverBackdrop(e.target.checked)}
                className="accent-[#FF1E1E]"
              />
              <span>Blend linked Release Cover Artwork behind typography</span>
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => setVisualPreviewPlaying((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {visualPreviewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{visualPreviewPlaying ? "Pause Kinetic Preview" : "Play Kinetic Sync"}</span>
              </button>
              <button
                type="button"
                disabled={exportingVisual}
                onClick={() => void handleExportVisualPng()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:opacity-90 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export {ASPECT_RATIO_DIMS[visualRatio].w}px PNG</span>
              </button>
              <button
                type="button"
                disabled={exportingVideo || timedLines.length === 0}
                onClick={() => void handleExportVerticalVideo()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.08] hover:bg-white/[0.14] px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-45"
              >
                {exportingVideo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF1E1E]" />
                ) : (
                  <Film className="w-3.5 h-3.5 text-[#FF1E1E]" />
                )}
                <span>
                  {exportingVideo
                    ? `Recording ${videoExportPct}%`
                    : "Export 9:16 Reels Video"}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#111115] p-5 flex items-center justify-center">
            <div
              className="relative overflow-hidden rounded-xl border border-white/15 flex flex-col justify-between p-6 shadow-2xl w-full"
              style={{
                backgroundColor: activeTheme.bg,
                color: activeTheme.text,
                maxWidth: visualRatio === "16:9" ? "560px" : visualRatio === "9:16" ? "300px" : "390px",
                aspectRatio: visualRatio.replace(":", " / "),
              }}
            >
              {useCoverBackdrop && selectedRelease?.coverUrl && (
                <img
                  src={selectedRelease.coverUrl}
                  alt={songTitle || "Cover art backdrop"}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
                />
              )}
              <div className="relative z-10 flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
                <span style={{ color: activeTheme.accent }} className="font-bold truncate">
                  {artistName || "ARTIST"} · {songTitle || "UNTITLED"}
                </span>
                <span style={{ color: activeTheme.muted }} className="tabular-nums shrink-0">
                  {formatLrcTimestamp(currentMs)}
                </span>
              </div>

              <div className="relative z-10 my-auto space-y-2.5 py-4">
                {timedLines.length === 0 ? (
                  <p className="text-sm font-serif italic opacity-60">
                    Add lyrics in Step 1 to preview kinetic timing and typographic quote cards.
                  </p>
                ) : visualPreviewPlaying || isPlaying ? (
                  [-1, 0, 1].map((offset) => {
                    const line = timedLines[activeVisualLineIndex + offset];
                    if (!line) return null;
                    const active = offset === 0;
                    return (
                      <p
                        key={line.id}
                        className={`font-['Cormorant_Garamond'] transition-all duration-300 leading-snug ${
                          active ? "text-2xl sm:text-3xl font-bold opacity-100" : "text-base opacity-35"
                        }`}
                      >
                        {line.text}
                      </p>
                    );
                  })
                ) : (
                  <p className="font-['Cormorant_Garamond'] text-2xl sm:text-3xl font-bold leading-snug">
                    “
                    {metrics.quoteCandidates[selectedQuoteIdx]?.text ||
                      timedLines[0]?.text ||
                      ""}
                    ”
                  </p>
                )}
              </div>

              <div
                className="relative z-10 flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider"
                style={{ color: activeTheme.muted }}
              >
                <span className="truncate">
                  {writersText ? `Written by ${writersText}` : "Official Lyric Card"}
                </span>
                <span className="shrink-0 tabular-nums">{bpm} BPM</span>
              </div>
            </div>

            {mode === "artist" && activeWorkspaceId && (
              <div className="rounded-xl border border-white/10 bg-[#111115] p-4 space-y-3 text-xs">
                <div>
                  <div className="font-semibold text-white">Route Brief to Central Cover Art Brain</div>
                  <p className="text-[11px] text-white/55 mt-0.5">
                    Creates an illustrated visual production brief using your verbatim lyric excerpt inside KeedoHub&apos;s single Cover Art Brain.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={visualBriefFormat}
                    onChange={(e) => setVisualBriefFormat(e.target.value as LyricVisualBriefFormat)}
                    className="flex-1 rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-2 text-xs text-white"
                  >
                    {LYRIC_VISUAL_BRIEF_FORMATS.map((fmt) => (
                      <option key={fmt.id} value={fmt.id}>
                        {fmt.label} ({fmt.aspectRatio})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={sendingVisualBrief || !rawLyrics.trim()}
                    onClick={() => void handleSendVisualBriefToCoverArtBrain()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] hover:opacity-90 disabled:opacity-45 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {sendingVisualBrief ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Send to Cover Art Brain</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: EXPORT FILES, RELEASE READINESS & MOTION BRAIN BRIDGE */}
      {studioTab === "export" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#111115] p-5 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-white">
                Distribution &amp; Release Readiness Sync
              </div>
              <p className="text-xs text-white/55 leading-relaxed">
                Save your lyrics, time-synced `.LRC` cues, songwriter credits, language, and explicit flag directly onto the selected release so Musixmatch/DSP readiness checks pass cleanly.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-white/70">Release Manuscript</span>
                <span className={metrics.totalLines > 0 ? "text-emerald-400 font-semibold" : "text-amber-300"}>
                  {metrics.totalLines > 0 ? `${metrics.totalLines} lines ready` : "Missing lines"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/70">Timed .LRC Cues</span>
                <span className={metrics.isLrcReady ? "text-emerald-400 font-semibold" : "text-amber-300"}>
                  {LYRIC_TIMING_STATUS_META[overallTimingStatus].label} ({metrics.syncedCount})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/70">Songwriters Documented</span>
                <span className={writersText.trim() ? "text-emerald-400 font-semibold" : "text-white/45"}>
                  {writersText.trim() || "Optional"}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={savingRelease || !selectedReleaseId || !rawLyrics.trim()}
              onClick={() => void handleSaveToRelease()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF1E1E] hover:opacity-90 disabled:opacity-45 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              {savingRelease ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Lyrics ({docStatus.toUpperCase()}) to Release Record</span>
            </button>

            <div className="pt-2 border-t border-white/[0.08] space-y-2">
              <div className="text-[11px] font-semibold text-white/70">
                Download UTF-8 Industry Formats
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!rawLyrics.trim()}
                  onClick={() =>
                    downloadTextFile(
                      `${(songTitle || "lyrics").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-sheet.txt`,
                      exportLyricsTxt({
                        title: songTitle,
                        artistName,
                        language,
                        writers: writersText,
                        bpm,
                        explicit,
                        status: docStatus,
                        rawLyrics,
                      })
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>.TXT Sheet</span>
                </button>
                <button
                  type="button"
                  disabled={!rawLyrics.trim()}
                  onClick={() => void handleExportPdfSheet()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>.PDF Sheet</span>
                </button>
                <button
                  type="button"
                  disabled={timedLines.length === 0}
                  onClick={() =>
                    downloadTextFile(
                      `${(songTitle || "lyrics").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.lrc`,
                      generatedLrc
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>.LRC (DSP)</span>
                </button>
                <button
                  type="button"
                  disabled={timedLines.length === 0}
                  onClick={() =>
                    downloadTextFile(
                      `${(songTitle || "lyrics").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.srt`,
                      generatedSrt
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>.SRT (Video)</span>
                </button>
                <button
                  type="button"
                  disabled={timedLines.length === 0}
                  onClick={() =>
                    downloadTextFile(
                      `${(songTitle || "lyrics").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.vtt`,
                      generatedVtt,
                      "text/vtt;charset=utf-8"
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>.VTT (Web)</span>
                </button>
                <button
                  type="button"
                  disabled={timedLines.length === 0}
                  onClick={() =>
                    downloadTextFile(
                      `${(songTitle || "lyrics").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-cues.csv`,
                      generatedCsv,
                      "text/csv;charset=utf-8"
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>.CSV Cues</span>
                </button>
              </div>
              {!LYRIC_TIMING_STATUS_META[overallTimingStatus].verified && timedLines.length > 0 && (
                <p className="text-[10.5px] text-amber-300/90 leading-snug">
                  Exported timing files include an explicit &ldquo;{LYRIC_TIMING_STATUS_META[overallTimingStatus].label}&rdquo; status note so unverified estimates are never mistaken for finalized sync.
                </p>
              )}
              <button
                type="button"
                disabled={exportingVideo || timedLines.length === 0}
                onClick={() => void handleExportVerticalVideo()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF1E1E] hover:opacity-90 disabled:opacity-45 px-3.5 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                {exportingVideo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Film className="w-3.5 h-3.5" />
                )}
                <span>
                  {exportingVideo
                    ? `Recording 9:16 Video (${videoExportPct}%)...`
                    : "Export 9:16 Lyric Video (Reels / TikTok)"}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#111115] p-5 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#FF1E1E]" />
                <span>Studio Production Packaging</span>
              </div>
              <p className="text-xs text-white/55 leading-relaxed">
                {onPackageToLyricsBrain
                  ? "Package these exact verbatim lyrics into your Lyrics Brain approval queue and link straight to Motion Brain storyboards for official lyric videos or Work Desk studio production."
                  : "Copy official formatted lyrics & timed cues to dispatch with Campaign Studio, Motion Brain, or human graphic production."}
              </p>
            </div>

            {onPackageToLyricsBrain ? (
              <div className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="text-[11px] text-white/65">Packaging Workflow</span>
                  <select
                    value={brainCapability}
                    onChange={(e) => setBrainCapability(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs text-white"
                  >
                    <option value="lyric_to_motion">Lyric-to-Motion Workflow (Links to Motion Brain)</option>
                    <option value="animated_lyric_video">Animated Lyric Video Storyboard</option>
                    <option value="lyric_posters">Lyric Posters</option>
                    <option value="quote_graphics">Quote Graphics</option>
                    <option value="official_lyric_document">Official Lyric Document</option>
                  </select>
                </label>

                <label className="flex items-start gap-2 text-[11px] text-white/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={brainRightsChecked}
                    onChange={(e) => setBrainRightsChecked(e.target.checked)}
                    className="mt-0.5 accent-[#FF1E1E]"
                  />
                  <span>
                    I confirm I hold rights or permission to use these lyrics. Lyrics Brain preserves wording verbatim and requires approval before Work Desk delivery.
                  </span>
                </label>

                <button
                  type="button"
                  disabled={packagingBrain || !brainRightsChecked || !rawLyrics.trim()}
                  onClick={async () => {
                    if (!songTitle.trim()) {
                      onNotify("Enter a song title before packaging.", "error");
                      return;
                    }
                    setPackagingBrain(true);
                    try {
                      await onPackageToLyricsBrain({
                        title: songTitle.trim(),
                        rawLyrics,
                        capability: brainCapability,
                        aspectRatio: visualRatio,
                        releaseId: selectedReleaseId || null,
                      });
                      setBrainRightsChecked(false);
                    } finally {
                      setPackagingBrain(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-45 px-4 py-2.5 text-xs font-bold cursor-pointer"
                >
                  {packagingBrain ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Package Verbatim to Lyrics Brain &amp; Motion</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <button
                  type="button"
                  disabled={!rawLyrics.trim()}
                  onClick={() =>
                    void handleCopyText(
                      "full-packet",
                      `${songTitle || "Untitled"} — ${artistName || "Artist"}\nWriters: ${writersText || "TBA"} | Language: ${language} | ${bpm} BPM\n\n${rawLyrics}\n\n[Timed LRC]\n${generatedLrc}`,
                      "Full Lyrics & LRC Packet"
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#0B0B0E] hover:border-white/35 disabled:opacity-40 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {copiedKey === "full-packet" ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>Copy Full Lyrics + .LRC Studio Packet</span>
                </button>
                <p className="text-[11px] text-white/45 leading-relaxed">
                  Tip: Saving to Release immediately unlocks Lyrics Readiness and Campaign Studio lyric spotlight cards inside the artist&apos;s workspace.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
