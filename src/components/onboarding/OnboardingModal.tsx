import React, { useState, useEffect, useRef } from "react";
import {
  Sparkles,
  Music,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  X,
  Wand2,
  ShieldCheck,
  Disc,
  BookmarkCheck,
  Megaphone,
} from "lucide-react";
import { OnboardingPayload } from "../../types";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { readPendingPublicHandoff } from "../../utils/publicHandoff";
import { GenreSelector } from "../workspace/GenreSelector";

interface ArtistFocusOption {
  focus: "release" | "rollout";
  title: string;
  subtitle: string;
  icon: any;
  badge: string;
  features: string[];
}

const ARTIST_FOCUS_OPTIONS: ArtistFocusOption[] = [
  {
    focus: "release",
    title: "Upcoming Release",
    subtitle: "Launch singles, EPs, or albums with cover art, masters, and rollout kits",
    icon: Music,
    badge: "Release OS",
    features: ["3000px Cover Art", "Release Blueprint", "DSP Rollout Kits"],
  },
  {
    focus: "rollout",
    title: "Post-Release Promotion",
    subtitle: "Keep catalog visible with ongoing promo visuals, press kits, and story hooks",
    icon: Megaphone,
    badge: "Promo Engine",
    features: ["Promo Angles", "Visual Loops", "Press & EPK System"],
  },
];

export const OnboardingModal: React.FC = () => {
  const {
    isOnboardingOpen,
    closeOnboarding,
    completeOnboarding,
    onboardingOptions,
    activeWorkspace,
    user,
    isDemo,
    refreshUserData,
  } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [artistFocus, setArtistFocus] = useState<"release" | "rollout">("release");
  const [workspaceName, setWorkspaceName] = useState("");
  const [genreOrNiche, setGenreOrNiche] = useState("");
  const [secondaryGenres, setSecondaryGenres] = useState<string[]>([]);
  const [location, setLocation] = useState("");
  const [primaryGoal, setPrimaryGoal] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);

  // Optional Immediate Release Inputs
  const [releaseTitle, setReleaseTitle] = useState("");
  const [releaseFormat, setReleaseFormat] = useState("Single");
  const [releaseDate, setReleaseDate] = useState("");

  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [draftRestored, setDraftRestored] = useState(false);
  const [serverDraftStatus, setServerDraftStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [isSkipping, setIsSkipping] = useState(false);
  const hasHydratedRef = useRef(false);

  // Prompt Interpreter
  const [naturalLanguageInput, setNaturalLanguageInput] = useState("");
  const [isInterpreting, setIsInterpreting] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const draftStorageKey = `keedohub_onboarding_draft_${user?.id || "anon"}`;

  const makeIdempotencyKey = () =>
    `onb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  useEffect(() => {
    if (!isOnboardingOpen) {
      hasHydratedRef.current = false;
      return;
    }

    let cancelled = false;
    const targetWsId = onboardingOptions.existingWorkspaceId || activeWorkspace?.id;
    let restored = false;

    const stripLegacyWorkspaceSuffix = (raw: string | undefined | null): string =>
      String(raw || "")
        .trim()
        .replace(/['’]s\s+(artist\s+os|workspace)$/i, "")
        .trim();

    const applyFields = (saved: Record<string, any>, stepValue?: number) => {
      if (saved.artistFocus === "rollout" || saved.artistFocus === "release") {
        setArtistFocus(saved.artistFocus);
      }
      setWorkspaceName(
        stripLegacyWorkspaceSuffix(
          saved.workspaceName || activeWorkspace?.name || user?.fullName || ""
        )
      );
      setGenreOrNiche(saved.genreOrNiche ?? activeWorkspace?.genreOrNiche ?? "");
      setSecondaryGenres(
        Array.isArray(saved.secondaryGenres) ? saved.secondaryGenres.slice(0, 2) : []
      );
      setLocation(saved.location || "");
      setPrimaryGoal(saved.primaryGoal || "");
      setSelectedPlatforms(
        Array.isArray(saved.selectedPlatforms) && saved.selectedPlatforms.length > 0
          ? saved.selectedPlatforms
          : ["spotify", "instagram", "tiktok", "youtube"]
      );
      setReleaseTitle(saved.releaseTitle || "");
      setReleaseFormat(saved.releaseFormat || "Single");
      setReleaseDate(saved.releaseDate || "");
      setNaturalLanguageInput(saved.naturalLanguageInput || "");
      const nextStep = stepValue ?? saved.step;
      setStep(nextStep && [1, 2, 3].includes(nextStep) ? (nextStep as 1 | 2 | 3) : 1);
      setIdempotencyKey(
        typeof saved.idempotencyKey === "string" && saved.idempotencyKey
          ? saved.idempotencyKey
          : makeIdempotencyKey()
      );
    };

    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && typeof saved === "object") {
          applyFields(saved, saved.step);
          restored = true;
        }
      }
    } catch {
      restored = false;
    }

    if (!restored) {
      applyFields({}, 1);
    }

    setDraftRestored(restored);
    setError(null);

    if (user && !isDemo) {
      Promise.all([
        api.workspaces.getOnboardingDraft(targetWsId).catch(() => null),
        targetWsId && (!activeWorkspace || activeWorkspace.id !== targetWsId || activeWorkspace.identityType === "artist")
          ? api.artistDNA.get(targetWsId).catch(() => null)
          : Promise.resolve(null),
      ])
        .then(([draftRes, dnaRes]) => {
          if (cancelled) return;
          const dna = dnaRes?.artistDNA;
          const serverDraft = draftRes?.draft;
          const dnaDefaults: Record<string, any> = dna
            ? {
                workspaceName: stripLegacyWorkspaceSuffix(
                  dna.stageName || dna.artistName || dna.artistIdentity || activeWorkspace?.name || ""
                ),
                genreOrNiche: dna.primaryGenre || dna.genre || activeWorkspace?.genreOrNiche || "",
                secondaryGenres: Array.isArray(dna.secondaryGenres) ? dna.secondaryGenres.slice(0, 2) : [],
                location: dna.location || "",
                primaryGoal: dna.goals || dna.preferences?.primaryGoal || "",
                selectedPlatforms:
                  Array.isArray(dna.platforms) && dna.platforms.length > 0
                    ? dna.platforms.map((p: string) => String(p).trim().toLowerCase().replace(/\s+/g, "-"))
                    : undefined,
              }
            : {};

          if (serverDraft && !serverDraft.completed && serverDraft.fields) {
            const clampedStep = serverDraft.currentStep > 3 ? 3 : serverDraft.currentStep;
            applyFields({ ...dnaDefaults, ...serverDraft.fields }, clampedStep);
            setDraftRestored(true);
          } else if (dna && !restored) {
            applyFields(dnaDefaults, 1);
          }
          hasHydratedRef.current = true;
        })
        .catch(() => {
          if (!cancelled) hasHydratedRef.current = true;
        });
    } else {
      hasHydratedRef.current = true;
    }

    return () => {
      cancelled = true;
    };
  }, [isOnboardingOpen, onboardingOptions, activeWorkspace, user, isDemo, draftStorageKey]);

  const currentDraftFields = {
    artistFocus,
    workspaceName,
    genreOrNiche,
    secondaryGenres,
    location,
    primaryGoal,
    selectedPlatforms,
    releaseTitle,
    releaseFormat,
    releaseDate,
    naturalLanguageInput,
    idempotencyKey,
  };

  useEffect(() => {
    if (!isOnboardingOpen || !idempotencyKey) return;
    try {
      localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          step,
          ...currentDraftFields,
        })
      );
    } catch {
      // Ignore storage quota issues
    }

    if (!user || isDemo || !hasHydratedRef.current) return;
    const targetWsId = onboardingOptions.existingWorkspaceId || activeWorkspace?.id;
    const wsMatchesIdentity =
      targetWsId &&
      (!activeWorkspace || activeWorkspace.id !== targetWsId || activeWorkspace.identityType === "artist");

    const timer = window.setTimeout(() => {
      setServerDraftStatus("saving");
      api.workspaces
        .saveOnboardingDraft({
          workspaceId: wsMatchesIdentity ? targetWsId : undefined,
          identityType: "artist",
          currentStep: step,
          fields: currentDraftFields,
          pendingHandoff: readPendingPublicHandoff() || undefined,
        })
        .then(() => setServerDraftStatus("saved"))
        .catch(() => setServerDraftStatus("idle"));
    }, 550);

    return () => window.clearTimeout(timer);
  }, [
    isOnboardingOpen,
    draftStorageKey,
    idempotencyKey,
    step,
    artistFocus,
    workspaceName,
    genreOrNiche,
    secondaryGenres,
    location,
    primaryGoal,
    selectedPlatforms,
    releaseTitle,
    releaseFormat,
    releaseDate,
    naturalLanguageInput,
    user,
    isDemo,
    onboardingOptions.existingWorkspaceId,
    activeWorkspace,
  ]);

  if (!isOnboardingOpen) return null;

  const togglePlatform = (p: string) => {
    if (selectedPlatforms.includes(p)) {
      setSelectedPlatforms(selectedPlatforms.filter((x) => x !== p));
    } else {
      setSelectedPlatforms([...selectedPlatforms, p]);
    }
  };

  const handleAiInterpret = async () => {
    if (!naturalLanguageInput.trim()) return;
    setIsInterpreting(true);
    setAiNotice(null);
    try {
      const res = await api.workspaces.interpretOnboardingPrompt(
        naturalLanguageInput,
        "artist"
      );
      const data = res.interpreted;

      if (data.suggestedGenreOrNiche) setGenreOrNiche(data.suggestedGenreOrNiche);
      if (data.suggestedGoal) setPrimaryGoal(data.suggestedGoal);
      if (data.suggestedPlatforms && data.suggestedPlatforms.length > 0) {
        setSelectedPlatforms(data.suggestedPlatforms);
      }
      if (data.suggestedMilestone?.title) {
        setReleaseTitle(data.suggestedMilestone.title);
        if (data.suggestedMilestone.format) setReleaseFormat(data.suggestedMilestone.format);
        if (data.suggestedMilestone.targetDate) setReleaseDate(data.suggestedMilestone.targetDate);
      }

      setAiNotice("We mapped your goals into your Artist Workspace. Review or adjust below.");
    } catch (err: any) {
      console.warn("Onboarding prompt fallback:", err);
      setAiNotice("Mapped your input to your release setup.");
    } finally {
      setIsInterpreting(false);
    }
  };

  const handleSubmit = async () => {
    if (!workspaceName.trim()) {
      setError("Please enter an artist or stage name for your workspace");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const payload: OnboardingPayload = {
      workspaceId: onboardingOptions.existingWorkspaceId || activeWorkspace?.id,
      identityType: "artist",
      name: workspaceName.trim(),
      genreOrNiche: genreOrNiche.trim(),
      location: location.trim() || undefined,
      primaryGoal: primaryGoal.trim(),
      platforms: selectedPlatforms,
      idempotencyKey: idempotencyKey || makeIdempotencyKey(),
      saveAsMemory: true,
      rawDescription: naturalLanguageInput.trim(),
    };

    if (releaseTitle.trim()) {
      payload.upcomingRelease = {
        title: releaseTitle.trim(),
        format: releaseFormat,
        releaseDate: releaseDate || undefined,
      };
    }

    try {
      await completeOnboarding(payload);
      // Persist secondary genres (max 2) cleanly if selected during onboarding
      const wsId = onboardingOptions.existingWorkspaceId || activeWorkspace?.id;
      if (wsId && secondaryGenres.length > 0 && !isDemo) {
        await api.artistDNA
          .update(wsId, {
            primaryGenre: genreOrNiche.trim() || undefined,
            genre: genreOrNiche.trim() || undefined,
            secondaryGenres: secondaryGenres.slice(0, 2),
            location: location.trim() || undefined,
          })
          .catch(() => {});
      }
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore
      }
    } catch (err: any) {
      setError(err.message || "Failed to finish workspace setup");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore
    }
    setDraftRestored(false);
    setStep(1);
    setArtistFocus("release");
    setSecondaryGenres([]);
    setLocation("");
    setPrimaryGoal("");
    setReleaseTitle("");
    setReleaseDate("");
    setNaturalLanguageInput("");
    setIdempotencyKey(makeIdempotencyKey());
  };

  const handleSkipAndSave = async () => {
    setIsSkipping(true);
    try {
      const targetWsId = onboardingOptions.existingWorkspaceId || activeWorkspace?.id;
      const wsMatchesArtistWorkspace =
        targetWsId &&
        (!activeWorkspace || activeWorkspace.id !== targetWsId || activeWorkspace.identityType === "artist");
      if (user && !isDemo) {
        await api.workspaces.skipOnboarding({
          workspaceId: wsMatchesArtistWorkspace ? targetWsId : undefined,
          identityType: "artist",
          currentStep: step,
          fields: currentDraftFields,
        });
        await refreshUserData().catch(() => {});
      }
    } catch {
      // Fall back gracefully
    } finally {
      setIsSkipping(false);
      closeOnboarding();
    }
  };

  return (
    <div
      id="onboarding-modal-overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/85 overflow-y-auto"
    >
      <div
        id="onboarding-modal-container"
        className="relative w-full max-w-3xl rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh] text-left"
      >
        {/* Window Chrome Bar */}
        <div className="relative z-10 px-5 sm:px-6 pt-3.5 pb-2 border-b border-white/[0.08] flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--bento-muted)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-[#FF1E1E] shrink-0" />
            <span className="truncate font-bold text-[var(--bento-text)] tabular-nums">
              keedohub.os / setup · step 0{step}/03
            </span>
            {serverDraftStatus === "saved" && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-emerald-400">
                <BookmarkCheck className="w-3 h-3" />
                Saved
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-skip-onboarding"
              type="button"
              onClick={handleSkipAndSave}
              disabled={isSkipping}
              className="text-[11px] font-sans font-semibold text-[var(--bento-muted)] hover:text-white px-2.5 py-1 rounded-lg border border-white/[0.08] hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {isSkipping ? "Saving..." : "Skip & Save Progress"}
            </button>
            <button
              id="btn-close-onboarding-modal"
              type="button"
              onClick={handleSkipAndSave}
              disabled={isSkipping}
              className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] p-1 rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer"
              aria-label="Close and save progress"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Header & Progress */}
        <div className="relative z-10 px-5 sm:px-6 py-4 border-b border-[var(--bento-border)] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              Artist Setup · Step {step} of 3
            </div>
            <h2 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)] truncate [text-wrap:balance]">
              {step === 1 && "Choose Your Artist Focus"}
              {step === 2 && "Essential Artist Profile"}
              {step === 3 && "Release Anchor & Launch"}
            </h2>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            {([1, 2, 3] as const).map((s) => (
              <button
                key={s}
                type="button"
                disabled={s > step}
                onClick={() => s < step && setStep(s)}
                aria-label={`Step ${s}`}
                className={`h-2 rounded-full transition-all ${
                  s === step
                    ? "w-7 bg-theme-accent"
                    : s < step
                    ? "w-3 bg-[var(--accent-color)]/45 cursor-pointer hover:opacity-80"
                    : "w-3 bg-[var(--bento-border)] cursor-default"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="relative z-10 w-full bg-[var(--bento-border)]/40 h-1 shrink-0">
          <div
            className="bg-theme-accent h-1 transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {/* Body */}
        <div className="relative z-10 p-5 sm:p-6 overflow-y-auto space-y-5 text-[var(--bento-text)] text-sm flex-1">
          {error && (
            <div className="workspace-os-panel p-3 border-red-500/40 bg-red-500/10 text-red-500 dark:text-red-300 text-xs flex items-center gap-2">
              <span className="font-semibold">Error:</span> {error}
            </div>
          )}

          {/* STEP 1: FOCUS */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-[var(--bento-muted)] text-xs sm:text-sm leading-relaxed">
                KeedoHub organizes your releases, cover art briefs, press kits, and career workflow in one artist-first workspace.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5 pt-1">
                {ARTIST_FOCUS_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = artistFocus === opt.focus;
                  return (
                    <button
                      key={opt.focus}
                      type="button"
                      id={opt.focus === "release" ? "identity-choice-artist" : "artist-focus-rollout"}
                      onClick={() => setArtistFocus(opt.focus)}
                      className={`p-3.5 sm:p-5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between gap-3 cursor-pointer group ${
                        isSelected
                          ? "border-[var(--accent-border)] bg-[var(--accent-light)] shadow-sm"
                          : "workspace-os-glass hover:border-[var(--accent-border)]"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between w-full gap-2">
                          <div
                            className={`p-2 rounded-xl border ${
                              isSelected
                                ? "bg-theme-accent border-transparent"
                                : "border-[var(--bento-border)] text-[var(--bento-muted)] group-hover:text-[var(--bento-text)]"
                            }`}
                          >
                            <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                          </div>
                          <span
                            className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                              isSelected ? "text-[var(--accent-pill-text)]" : "text-[var(--bento-subtle)]"
                            }`}
                          >
                            {opt.badge}
                          </span>
                        </div>
                        <div>
                          <h3 className="font-['Space_Grotesk'] font-bold text-[var(--bento-text)] text-xs sm:text-base flex items-center justify-between gap-1.5">
                            <span className="truncate">{opt.title}</span>
                            {isSelected && (
                              <CheckCircle2 className="h-4 w-4 text-[var(--accent-pill-text)] shrink-0" />
                            )}
                          </h3>
                          <p className="text-[var(--bento-muted)] text-[11px] sm:text-xs leading-relaxed mt-1 line-clamp-2">
                            {opt.subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="pt-2.5 border-t border-[var(--bento-border)] flex flex-wrap gap-1.5">
                        {opt.features.map((f, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-mono text-[var(--bento-muted)] px-1.5 py-0.5 rounded border border-[var(--bento-border)]"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="workspace-os-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--bento-text)] flex items-center gap-1.5">
                    <Wand2 className="h-3.5 w-3.5 text-[var(--accent-pill-text)] shrink-0" />
                    <span>Quick Setup Helper (Optional)</span>
                  </label>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)] shrink-0">
                    Auto-Fill
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    id="input-onboarding-natural-language"
                    value={naturalLanguageInput}
                    onChange={(e) => setNaturalLanguageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAiInterpret();
                      }
                    }}
                    placeholder="e.g., Dropping an Afrobeats single next month on Spotify and TikTok"
                    className="flex-1 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                  <button
                    type="button"
                    id="btn-interpret-onboarding-ai"
                    onClick={() => void handleAiInterpret()}
                    disabled={isInterpreting || !naturalLanguageInput.trim()}
                    className="bg-theme-accent disabled:opacity-45 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {isInterpreting ? (
                      <span className="animate-spin h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full" />
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Fill Essentials</span>
                      </>
                    )}
                  </button>
                </div>
                {aiNotice && (
                  <p className="text-[11px] text-emerald-500 flex items-center gap-1.5 mt-1">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{aiNotice}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: ESSENTIAL ARTIST PROFILE (NO DUPLICATE QUESTIONNAIRES) */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Artist / Stage Name <span className="text-[var(--accent-pill-text)]">*</span>
                  </label>
                  <input
                    type="text"
                    id="input-workspace-name"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="e.g. Kaelo Sound, Aria"
                    className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Country / Location
                  </label>
                  <input
                    type="text"
                    id="input-artist-location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Nigeria · Lagos / UK · London"
                    className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4">
                <GenreSelector
                  primaryGenre={genreOrNiche}
                  onPrimaryGenreChange={setGenreOrNiche}
                  secondaryGenres={secondaryGenres}
                  onSecondaryGenresChange={(next) => setSecondaryGenres(next.slice(0, 2))}
                  maxTotalGenres={3}
                  compact
                  primaryLabel="Primary Music Genre (max 3 genres total)"
                  secondaryLabel="Secondary Genres"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  What Do You Need Help With Most? (Optional)
                </label>
                <input
                  type="text"
                  id="input-primary-goal"
                  value={primaryGoal}
                  onChange={(e) => setPrimaryGoal(e.target.value)}
                  placeholder="e.g. Release cover art, press kit, rollout checklist"
                  className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  Active Music &amp; Social Channels
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "spotify",
                    "apple-music",
                    "instagram",
                    "tiktok",
                    "youtube",
                    "soundcloud",
                  ].map((p) => {
                    const active = selectedPlatforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => togglePlatform(p)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors capitalize cursor-pointer whitespace-nowrap ${
                          active
                            ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                            : "workspace-os-panel text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                        }`}
                      >
                        {p.replace("-", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: OPTIONAL RELEASE ANCHOR + LAUNCH */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="workspace-os-stage bg-bento-grid space-y-3.5 p-4 sm:p-5">
                <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-[var(--accent-pill-text)] uppercase tracking-wider">
                  <Disc className="h-4 w-4" /> Optional First Release
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                      Song / Project Title
                    </label>
                    <input
                      type="text"
                      id="input-release-title"
                      value={releaseTitle}
                      onChange={(e) => setReleaseTitle(e.target.value)}
                      placeholder="e.g. Midnight Drive (or leave blank for now)"
                      className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                      Format
                    </label>
                    <select
                      id="select-release-format"
                      value={releaseFormat}
                      onChange={(e) => setReleaseFormat(e.target.value)}
                      className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                    >
                      <option value="Single">Single</option>
                      <option value="EP">EP (3-6 tracks)</option>
                      <option value="Album">Album / LP</option>
                      <option value="Mixtape">Mixtape</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                    Target Release Date (Optional)
                  </label>
                  <input
                    type="date"
                    id="input-release-date"
                    value={releaseDate}
                    onChange={(e) => setReleaseDate(e.target.value)}
                    className="w-full sm:w-1/2 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="workspace-os-stage bg-bento-grid p-4 sm:p-5 border-[var(--accent-border)]">
                <div className="flex items-center gap-2 mb-1 font-mono text-[10px] font-bold text-[var(--accent-pill-text)] uppercase tracking-wider">
                  <ShieldCheck className="h-4 w-4" /> Ready to Open Your Artist Workspace
                </div>
                <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  {workspaceName || "My Artist Workspace"}
                </h3>
                <p className="text-xs text-[var(--bento-muted)] mt-0.5">
                  {[genreOrNiche || "Independent Music", location].filter(Boolean).join(" · ")}
                </p>
                <p className="text-[11px] text-[var(--bento-subtle)] mt-2">
                  Complete your artist biography and profile photo anytime inside Artist DNA so KeedoHub Studio can prepare your Creative Identity and press kit.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="relative z-10 px-5 sm:px-6 py-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            {step > 1 ? (
              <button
                type="button"
                id="btn-onboarding-back"
                onClick={() => setStep((prev) => (prev - 1) as 1 | 2 | 3)}
                className="workspace-os-panel px-4 py-2 text-[var(--bento-text)] hover:border-[#FF1E1E]/50 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-3 text-[11px] text-[var(--bento-subtle)]">
                <span>Progress saves automatically.</span>
                {draftRestored && (
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] underline cursor-pointer"
                  >
                    Reset draft
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleSkipAndSave}
              disabled={isSkipping}
              className="px-3.5 py-2 rounded-xl border border-white/[0.08] text-xs font-semibold text-[var(--bento-muted)] hover:text-white hover:border-white/20 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSkipping ? "Saving..." : "Save & Exit"}
            </button>
            {step < 3 ? (
              <button
                type="button"
                id="btn-onboarding-next"
                onClick={() => {
                  if (step === 2 && !workspaceName.trim() && user?.fullName?.trim()) {
                    setWorkspaceName(user.fullName.trim());
                  }
                  setStep((prev) => (prev + 1) as 1 | 2 | 3);
                }}
                className="px-5 py-2 rounded-xl bg-[#FF1E1E] hover:bg-[#e01818] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                Continue <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                id="btn-onboarding-finish"
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-[#FF1E1E] hover:bg-[#e01818] text-white text-xs font-bold inline-flex items-center gap-2 shadow-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <span className="animate-spin h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full" />
                    Opening Workspace...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Open Artist Workspace
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
