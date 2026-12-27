import React, { useEffect, useRef, useState } from "react";
import {
  emptyReleaseDraft,
  demoReleaseDraft,
  ReleaseBuilderDraft,
} from "../../domain/releaseBuilder";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  AudioUploadStage,
  validateAudioFileForUpload,
} from "../../utils/audioUploadClient";
import {
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Upload,
  CheckCircle2,
  Music,
  Disc,
  BookOpen,
  Link2,
  Palette,
  RotateCcw,
  FileAudio,
  Trash2,
  Image as ImageIcon,
} from "lucide-react";
import { GenreSelector } from "./GenreSelector";

const STEPS = [
  { id: "artist", title: "Artist Profile", icon: Music, desc: "Identity & background" },
  { id: "release", title: "Release Info", icon: Disc, desc: "Format, title & metadata" },
  { id: "story", title: "Story & Lyrics", icon: BookOpen, desc: "Narrative, mood & lyrics" },
  { id: "links", title: "Streaming Links", icon: Link2, desc: "DSP & presave routes" },
  { id: "visual", title: "Visual & Audio", icon: Palette, desc: "Cover art, audio & direction" },
];

export function ReleaseBuilder({
  onDone,
  onNotify,
}: {
  onDone: (projectId: string) => void;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
}) {
  const { activeWorkspace } = useAuth();
  const { createProject, refreshWorkspace, artistDNA } = useWorkspace();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ReleaseBuilderDraft>(emptyReleaseDraft());
  const [prefilledFromDna, setPrefilledFromDna] = useState(false);
  const [busy, setBusy] = useState(false);
  const [previewPalette, setPreviewPalette] = useState("Minimalist Noir");

  useEffect(() => {
    if (!artistDNA || prefilledFromDna) return;
    const dnaName = (artistDNA.stageName || artistDNA.artistName || "").trim();
    const dnaGenre = (artistDNA.genre || "").trim();
    const dnaPhoto = (artistDNA.pressPhotoUrl || "").trim();
    const dnaBio = (artistDNA.bio || "").trim();
    if (!dnaName && !dnaGenre && !dnaPhoto && !dnaBio) return;
    setDraft((prev) => {
      const dnaSocials = [
        artistDNA.socialLinks?.instagram,
        artistDNA.socialLinks?.tiktok,
        artistDNA.socialLinks?.twitter,
      ]
        .map((s) => (typeof s === "string" ? s.trim() : ""))
        .filter(Boolean);
      const hasExistingSocials = prev.socialLinks.some((s) => s.trim().length > 0);
      return {
        ...prev,
        artistName: prev.artistName || dnaName,
        genre: prev.genre || dnaGenre,
        profileImage: prev.profileImage || dnaPhoto,
        bio: prev.bio || dnaBio,
        website: prev.website || (artistDNA.socialLinks?.website || ""),
        socialLinks: hasExistingSocials || dnaSocials.length === 0 ? prev.socialLinks : dnaSocials,
        streaming: {
          ...prev.streaming,
          spotify: prev.streaming.spotify || (artistDNA.socialLinks?.spotify || ""),
          apple: prev.streaming.apple || (artistDNA.socialLinks?.appleMusic || ""),
          audiomack: prev.streaming.audiomack || (artistDNA.socialLinks?.audiomack || ""),
          youtube: prev.streaming.youtube || (artistDNA.socialLinks?.youtube || ""),
          website: prev.streaming.website || (artistDNA.socialLinks?.website || ""),
        },
      };
    });
    setPrefilledFromDna(true);
  }, [artistDNA, prefilledFromDna]);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [audioFiles, setAudioFiles] = useState<File[]>([]);
  const [audioPreviews, setAudioPreviews] = useState<Array<{ name: string; size: number; url: string }>>([]);
  const [step5Error, setStep5Error] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStage, setUploadStage] = useState<AudioUploadStage | null>(null);
  const finishLockRef = useRef(false);
  const pendingProjectIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  useEffect(() => {
    if (audioFiles.length === 0) {
      setAudioPreviews([]);
      return;
    }
    const previews = audioFiles.map((file) => ({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
    }));
    setAudioPreviews(previews);
    return () => previews.forEach((p) => URL.revokeObjectURL(p.url));
  }, [audioFiles]);

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error(`Unable to read "${file.name}"`));
      };
      reader.onerror = () => reject(new Error(`Unable to read "${file.name}"`));
      reader.readAsDataURL(file);
    });

  const loadSample = () => {
    const demo = demoReleaseDraft();
    setDraft(demo);
    setPreviewPalette("Minimalist Noir");
    onNotify("Populated metadata with demo data: KAYDO — 'LIGHT'. Attach cover & audio in Step 5 to launch.", "info");
  };

  const handleFinish = async () => {
    if (finishLockRef.current) return;
    setStep5Error(null);
    if (!draft.releaseTitle.trim() || !draft.artistName.trim()) {
      const msg = "Artist Name and Release Title are required.";
      setStep5Error(msg);
      onNotify(msg, "error");
      return;
    }
    if (!coverFile) {
      const msg = "Official Cover Artwork (PNG, JPG, or WEBP) is required before creating a release.";
      setStep5Error(msg);
      onNotify(msg, "error");
      return;
    }
    if (coverFile.name.toLowerCase().endsWith(".svg") || coverFile.type === "image/svg+xml") {
      const msg = "SVG files cannot be used as release cover artwork. Upload PNG, JPG, or WEBP.";
      setStep5Error(msg);
      onNotify(msg, "error");
      return;
    }
    if (audioFiles.length === 0) {
      const msg = "At least one Master Audio track (.wav, .mp3, .flac, .m4a, or .aac) is required.";
      setStep5Error(msg);
      onNotify(msg, "error");
      return;
    }
    for (const f of audioFiles) {
      const err = validateAudioFileForUpload(f);
      if (err) {
        setStep5Error(err);
        onNotify(err, "error");
        return;
      }
    }
    if (!activeWorkspace?.id) {
      setStep5Error("Active artist workspace not found.");
      return;
    }

    finishLockRef.current = true;
    setBusy(true);
    setUploadStage("validating");
    setUploadProgress(2);
    try {
      let projectId = pendingProjectIdRef.current;
      if (!projectId) {
        const project = await createProject({
          title: draft.releaseTitle.trim(),
          description: `${draft.releaseType.toUpperCase()} by ${draft.artistName} · ${draft.story.slice(0, 140)}`,
          category: "Release",
          status: "in-progress",
          priority: "high",
          sections: [
            "Release Information",
            "Artwork",
            "Photos",
            "Social Assets",
            "Motion",
            "Press",
            "EPK",
            "Copy",
            "Downloads",
          ],
        } as never);
        projectId = (project as { id: string }).id;
        pendingProjectIdRef.current = projectId;
      }
      setUploadProgress(8);

      const coverDataUrl = await readFileAsDataUrl(coverFile);
      const masterAudioTracks = audioFiles.map((f, index) => ({
        fileName: f.name,
        mimeType: f.type || "audio/mpeg",
        file: f,
        fileSizeBytes: f.size,
        trackTitle: f.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() || `Track ${index + 1}`,
        trackNumber: index + 1,
      }));

      const creativeNotesParts = [
        draft.artistNotes?.trim(),
        previewPalette ? `Visual Mood: ${previewPalette}` : "",
        draft.typography?.trim() ? `Typography: ${draft.typography.trim()}` : "",
        draft.styleReferences?.trim() ? `Visual References: ${draft.styleReferences.trim()}` : "",
      ].filter(Boolean);

      await api.releases.createWithAssets(
        activeWorkspace.id,
        {
          title: draft.releaseTitle.trim(),
          artistName: draft.artistName.trim(),
          releaseType: draft.releaseType,
          releaseDate: draft.releaseDate || new Date().toISOString().slice(0, 10),
          genre: draft.genre?.trim() || draft.trackGenre?.trim() || "Alternative",
          primaryGenre: draft.genre?.trim() || draft.trackGenre?.trim() || "Alternative",
          projectId,
          upc: draft.upc || undefined,
          isrc: draft.isrc || undefined,
          songStory: draft.story?.trim() || undefined,
          creativeNotes: creativeNotesParts.join("\n") || undefined,
          streamingLink: draft.streaming.spotify || draft.streaming.apple || draft.streaming.youtube || undefined,
          smartLinkUrl: draft.streaming.presave || draft.streaming.other || undefined,
          preSaveLink: draft.streaming.presave || undefined,
          autoSeedStarterWorkflow: true,
          coverArtwork: {
            mode: "upload",
            fileName: coverFile.name,
            dataUrl: coverDataUrl,
          },
          masterAudioTracks,
        },
        {
          onStageChange: (stage) => setUploadStage(stage),
          onProgress: (pct) => setUploadProgress(Math.max(8, pct)),
        }
      );

      pendingProjectIdRef.current = null;
      await refreshWorkspace();
      onNotify(`Release "${draft.releaseTitle}" created with cover artwork and master audio.`, "success");
      onDone(projectId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create release";
      setStep5Error(msg);
      onNotify(msg, "error");
    } finally {
      finishLockRef.current = false;
      setBusy(false);
      setUploadStage(null);
      setUploadProgress(null);
    }
  };

  const handleSaveDraft = async () => {
    if (finishLockRef.current) return;
    setStep5Error(null);
    if (!draft.releaseTitle.trim()) {
      const msg = "Enter a Release Title before saving a draft.";
      setStep5Error(msg);
      onNotify(msg, "error");
      return;
    }
    if (!activeWorkspace?.id) {
      setStep5Error("Active artist workspace not found.");
      return;
    }
    finishLockRef.current = true;
    setBusy(true);
    try {
      const res = await api.releases.create(activeWorkspace.id, {
        title: draft.releaseTitle.trim(),
        releaseType: draft.releaseType,
        releaseDate: draft.releaseDate || undefined,
        genre: draft.genre?.trim() || artistDNA?.primaryGenre || artistDNA?.genre || undefined,
        primaryGenre: draft.genre?.trim() || artistDNA?.primaryGenre || artistDNA?.genre || undefined,
        status: "draft",
        songStory: draft.story?.trim() || undefined,
        notes: draft.artistNotes?.trim() || undefined,
      } as never);
      await refreshWorkspace();
      onNotify(`Saved "${draft.releaseTitle.trim()}" as a draft. Add artwork & master audio whenever you're ready.`, "success");
      onDone((res as any)?.release?.id || pendingProjectIdRef.current || "");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save release draft.";
      setStep5Error(msg);
      onNotify(msg, "error");
    } finally {
      finishLockRef.current = false;
      setBusy(false);
    }
  };

  const currentStep = STEPS[step];

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-6">
      {/* Header with Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-900 to-[var(--accent-light)] p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1 text-[11px] font-bold tracking-widest text-[var(--accent-pill-text)] uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              Flagship Studio Experience
            </div>
            <h1 className="mt-2 text-2xl md:text-3xl font-bold text-white tracking-tight">
              Release Creative Builder
            </h1>
            <p className="mt-1 text-sm text-zinc-400 max-w-xl">
              Construct your complete release foundation. In 5 steps, KeedoHub synthesizes release metadata, streaming delivery links, narrative copy, and a full multi-format creative package.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto">
            <button
              id="release-builder-use-sample-btn"
              onClick={loadSample}
              type="button"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Use Sample Data
            </button>
            <button
              onClick={() => setDraft(emptyReleaseDraft())}
              type="button"
              title="Reset Draft"
              className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-2 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Step Indicator Bar */}
        <div className="mt-8 grid grid-cols-5 gap-2">
          {STEPS.map((s, idx) => {
            const isDone = idx < step;
            const isCurr = idx === step;
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                onClick={() => setStep(idx)}
                className={`group flex flex-col items-start rounded-xl p-2.5 text-left transition-all cursor-pointer ${
                  isCurr
                    ? "bg-[var(--accent-light)] border border-[var(--accent-border)]"
                    : isDone
                    ? "bg-zinc-900/60 border border-zinc-800 hover:border-zinc-700"
                    : "opacity-40 hover:opacity-75"
                }`}
              >
                <div className="flex items-center gap-1.5 w-full">
                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                      isCurr
                        ? "bg-theme-accent text-[var(--accent-text)]"
                        : isDone
                        ? "bg-emerald-500 text-white"
                        : "bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                  </div>
                  <span
                    className={`hidden sm:inline text-xs font-semibold truncate ${
                      isCurr ? "text-white" : isDone ? "text-zinc-200" : "text-zinc-400"
                    }`}
                  >
                    {s.title}
                  </span>
                </div>
                <span className="hidden md:block text-[10px] text-zinc-500 truncate mt-1">
                  {s.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Container */}
      <div className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 md:p-8 shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-light)] text-[var(--accent-pill-text)] border border-[var(--accent-border)]">
              <currentStep.icon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase">
                Step {step + 1} of 5
              </span>
              <h2 className="text-lg font-bold text-white">{currentStep.title}</h2>
            </div>
          </div>
          <span className="text-xs text-zinc-500 font-medium">{currentStep.desc}</span>
        </div>

        {/* STEP 1: ARTIST */}
        {step === 0 && (
          <div className="space-y-4">
            {prefilledFromDna && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Prefilled from your saved <strong>Artist DNA</strong>. Confirm below or adjust for this release only.
                </span>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Artist Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={draft.artistName}
                  onChange={(e) => setDraft({ ...draft, artistName: e.target.value })}
                  placeholder="e.g. KAYDO"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-[var(--accent-color)] focus:outline-none transition-colors"
                />
              </div>

              <div className="md:col-span-2">
                <GenreSelector
                  primaryGenre={draft.genre}
                  onPrimaryGenreChange={(value) => setDraft({ ...draft, genre: value })}
                  showSecondary={false}
                  primaryLabel="Primary Genre"
                  compact
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Profile Photo URL or Image Path
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={draft.profileImage}
                  onChange={(e) => setDraft({ ...draft, profileImage: e.target.value })}
                  placeholder="https://... (or select from library)"
                  className="flex-1 rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
                {draft.profileImage && (
                  <img
                    src={draft.profileImage}
                    alt="Preview"
                    className="h-10 w-10 rounded-xl object-cover border border-zinc-700"
                  />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Artist Bio & Background
              </label>
              <textarea
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                placeholder="Brief narrative of the artist journey, sound influences, and cultural roots..."
                rows={4}
                className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Social Links
                </label>
                <input
                  type="text"
                  value={draft.socialLinks.join(", ")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      socialLinks: e.target.value.split(",").map((s) => s.trim()),
                    })
                  }
                  placeholder="https://instagram.com/..., https://tiktok.com/..."
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Official Website / EPK Link
                </label>
                <input
                  type="text"
                  value={draft.website}
                  onChange={(e) => setDraft({ ...draft, website: e.target.value })}
                  placeholder="https://yourwebsite.com"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: RELEASE */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Release Format
                </label>
                <select
                  value={draft.releaseType}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      releaseType: e.target.value as "single" | "ep" | "album",
                    })
                  }
                  className="w-full rounded-xl bg-zinc-900 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="single">Single</option>
                  <option value="ep">EP (Extended Play)</option>
                  <option value="album">Studio Album</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Release Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={draft.releaseTitle}
                  onChange={(e) => setDraft({ ...draft, releaseTitle: e.target.value })}
                  placeholder="e.g. LIGHT"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Official Release Date
                </label>
                <input
                  type="date"
                  value={draft.releaseDate}
                  onChange={(e) => setDraft({ ...draft, releaseDate: e.target.value })}
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Track Sub-Genre / BPM
                </label>
                <input
                  type="text"
                  value={draft.trackGenre}
                  onChange={(e) => setDraft({ ...draft, trackGenre: e.target.value })}
                  placeholder="e.g. Afro-Fusion / 104 BPM"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Track Listing & Duration
              </label>
              <textarea
                value={draft.trackInfo}
                onChange={(e) => setDraft({ ...draft, trackInfo: e.target.value })}
                placeholder="1. LIGHT — 02:58 (Key: C#m)&#10;2. MORNING (Acoustic) — 03:12"
                rows={3}
                className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Master Credits (Producers, Writers, Engineers)
              </label>
              <input
                type="text"
                value={draft.credits}
                onChange={(e) => setDraft({ ...draft, credits: e.target.value })}
                placeholder="Produced by Keedo | Written by Kaydo | Mixed by..."
                className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  ISRC Code (Optional)
                </label>
                <input
                  type="text"
                  value={draft.isrc}
                  onChange={(e) => setDraft({ ...draft, isrc: e.target.value })}
                  placeholder="e.g. NG-KH1-26-00142"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  UPC / Barcode (Optional)
                </label>
                <input
                  type="text"
                  value={draft.upc}
                  onChange={(e) => setDraft({ ...draft, upc: e.target.value })}
                  placeholder="e.g. 198293849102"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: STORY */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Song Story & Conception
                </label>
                <textarea
                  value={draft.story}
                  onChange={(e) => setDraft({ ...draft, story: e.target.value })}
                  placeholder="What inspired this record? Where were you when you wrote it?"
                  rows={4}
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Core Meaning & Emotional Theme
                </label>
                <textarea
                  value={draft.meaning}
                  onChange={(e) => setDraft({ ...draft, meaning: e.target.value })}
                  placeholder="What does this release represent for your listeners?"
                  rows={4}
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Full Lyrics
              </label>
              <textarea
                value={draft.lyrics}
                onChange={(e) => setDraft({ ...draft, lyrics: e.target.value })}
                placeholder="[Verse 1]&#10;City lights fading...&#10;&#10;[Chorus]&#10;We are the light..."
                rows={6}
                className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors font-mono"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Mood & Energy
                </label>
                <input
                  type="text"
                  value={draft.mood}
                  onChange={(e) => setDraft({ ...draft, mood: e.target.value })}
                  placeholder="e.g. Cinematic, Triumphant, Soulful"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Key Message / Tagline
                </label>
                <input
                  type="text"
                  value={draft.keyMessage}
                  onChange={(e) => setDraft({ ...draft, keyMessage: e.target.value })}
                  placeholder="e.g. The light always breaks through"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Artist Direct Notes
                </label>
                <input
                  type="text"
                  value={draft.artistNotes}
                  onChange={(e) => setDraft({ ...draft, artistNotes: e.target.value })}
                  placeholder="e.g. Pitch targeting Afro Indie & NMF"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: LINKS */}
        {step === 3 && (
          <div className="space-y-4">
            <p className="text-xs text-zinc-400">
              Add your DSP streaming destinations and smart links. These will be automatically populated into DSP pitch cards, EPK one-sheets, and interactive presave banners.
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Spotify Link
                </label>
                <input
                  type="text"
                  value={draft.streaming.spotify}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      streaming: { ...draft.streaming, spotify: e.target.value },
                    })
                  }
                  placeholder="https://open.spotify.com/..."
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Apple Music Link
                </label>
                <input
                  type="text"
                  value={draft.streaming.apple}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      streaming: { ...draft.streaming, apple: e.target.value },
                    })
                  }
                  placeholder="https://music.apple.com/..."
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Audiomack Link
                </label>
                <input
                  type="text"
                  value={draft.streaming.audiomack}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      streaming: { ...draft.streaming, audiomack: e.target.value },
                    })
                  }
                  placeholder="https://audiomack.com/..."
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  YouTube Official Video / Audio Link
                </label>
                <input
                  type="text"
                  value={draft.streaming.youtube}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      streaming: { ...draft.streaming, youtube: e.target.value },
                    })
                  }
                  placeholder="https://youtube.com/watch?v=..."
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Pre-Save Smart Link URL
                </label>
                <input
                  type="text"
                  value={draft.streaming.presave}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      streaming: { ...draft.streaming, presave: e.target.value },
                    })
                  }
                  placeholder="https://keedohub.com/r/your-presave"
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  TikTok Sound / Additional Link
                </label>
                <input
                  type="text"
                  value={draft.streaming.other}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      streaming: { ...draft.streaming, other: e.target.value },
                    })
                  }
                  placeholder="https://tiktok.com/music/..."
                  className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: MANDATORY COVER ARTWORK & MASTER AUDIO */}
        {step === 4 && (
          <div className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Official Cover Artwork (PNG, JPG, WEBP) *
                  </label>
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="relative aspect-square w-24 overflow-hidden rounded-xl border border-zinc-700 bg-[#23232A] flex items-center justify-center shrink-0">
                        {coverPreviewUrl ? (
                          <img
                            src={coverPreviewUrl}
                            alt="Cover Preview"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-zinc-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            if (f && (f.name.toLowerCase().endsWith(".svg") || f.type === "image/svg+xml")) {
                              setCoverFile(null);
                              setStep5Error("SVG files cannot be used as cover artwork. Select PNG, JPG, or WEBP.");
                              return;
                            }
                            setCoverFile(f);
                            setStep5Error(null);
                          }}
                          className="block w-full text-xs text-zinc-300"
                        />
                        <p className="text-[11px] text-zinc-500">
                          Square master artwork required. SVG files are rejected.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Master Audio Track(s) (WAV, MP3, FLAC, M4A, AAC) *
                  </label>
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
                    <input
                      type="file"
                      multiple
                      accept=".mp3,.wav,.flac,.m4a,.aac,audio/mpeg,audio/wav,audio/flac,audio/mp4,audio/aac"
                      onChange={(e) => {
                        setAudioFiles(Array.from(e.target.files || []));
                        setStep5Error(null);
                      }}
                      className="block w-full text-xs text-zinc-300"
                    />
                    {audioPreviews.length > 0 && (
                      <div className="space-y-2">
                        {audioPreviews.map((tr, idx) => (
                          <div key={`${tr.name}-${idx}`} className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <FileAudio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span className="text-zinc-200 font-medium truncate">{tr.name}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setAudioFiles((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-zinc-400 hover:text-rose-400 cursor-pointer shrink-0"
                                aria-label={`Remove ${tr.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <audio controls preload="metadata" src={tr.url} className="w-full h-8" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Release Visual Mood
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      "Minimalist Noir",
                      "Warm 35mm Analog",
                      "High-Contrast Editorial",
                      "Vintage Soul & Vinyl",
                      "Afrofuturistic Neon",
                      "Soft Ethereal Film",
                    ].map((mood) => {
                      const selected = previewPalette === mood;
                      return (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => {
                            setPreviewPalette(mood);
                            setDraft({ ...draft, palette: mood });
                          }}
                          className={`rounded-xl p-2.5 border text-left cursor-pointer transition-all ${
                            selected
                              ? "border-[var(--accent-color)] bg-zinc-900 shadow-md text-white font-semibold"
                              : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 text-zinc-300"
                          }`}
                        >
                          <span className="text-xs truncate block">{mood}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Typography Character
                  </label>
                  <input
                    type="text"
                    value={draft.typography}
                    onChange={(e) => setDraft({ ...draft, typography: e.target.value })}
                    placeholder="e.g. Bold Grotesk Display, Editorial Serif"
                    className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-[var(--accent-color)] focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Visual Mood &amp; Imagery Notes
                  </label>
                  <textarea
                    value={draft.styleReferences}
                    onChange={(e) => setDraft({ ...draft, styleReferences: e.target.value })}
                    placeholder="e.g. 35mm film grain, portrait framing, editorial negative space..."
                    rows={3}
                    className="w-full rounded-xl bg-zinc-900/90 border border-zinc-700/80 px-4 py-2.5 text-sm text-white focus:border-[var(--accent-color)] focus:outline-none transition-colors"
                  />
                </div>
              </div>
            </div>

            {step5Error && (
              <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                {step5Error}
              </div>
            )}

            {uploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-300">
                  <span>
                    {uploadStage === "presigning"
                      ? "Preparing direct storage upload..."
                      : uploadStage === "completing"
                      ? "Verifying audio file & saving release..."
                      : uploadStage === "uploading"
                      ? "Uploading audio to secure storage..."
                      : "Uploading artwork & master audio..."}
                  </span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-[#FF1E1E] transition-all duration-150" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            )}

            {/* Live Synthesis Card */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-white">Release Command Center Ready</p>
                <p className="text-[11px] text-zinc-400">
                  Initializes your release dossier, staged rollout roadmap, and private multi-track audio vault.
                </p>
              </div>
              <span className="shrink-0 text-[11px] font-mono font-bold text-[var(--accent-pill-text)] bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1 rounded-md w-fit">
                Release Plan OS
              </span>
            </div>
          </div>
        )}

        {/* Navigation Actions */}
        <div className="mt-8 flex items-center justify-between border-t border-zinc-800/80 pt-6">
          <button
            type="button"
            disabled={step === 0 || busy}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-bold text-zinc-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveDraft()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:border-white/30 hover:text-white disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{busy ? "Saving..." : "Save as Draft"}</span>
            </button>
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(4, s + 1))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-5 py-2.5 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 transition-colors cursor-pointer shadow-md whitespace-nowrap"
              >
                Next Step
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                id="release-builder-finish-btn"
                type="button"
                disabled={busy || !coverFile || audioFiles.length === 0}
                title={
                  !coverFile && audioFiles.length === 0
                    ? "Save as Draft now, or upload Cover Artwork and Master Audio to activate your release"
                    : !coverFile
                    ? "Upload Cover Artwork to activate your release"
                    : audioFiles.length === 0
                    ? "Upload Master Audio to activate your release"
                    : undefined
                }
                onClick={handleFinish}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-lg whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                {busy ? "Creating Release..." : "Create & Attach Assets"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
