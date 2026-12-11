import React, { useState, useEffect, useRef } from "react";
import {
  Sparkles,
  Music,
  Building2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  X,
  Wand2,
  ShieldCheck,
  Disc,
  Target,
  BookmarkCheck,
} from "lucide-react";
import { IdentityType, OnboardingPayload } from "../../types";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { readPendingPublicHandoff } from "../../utils/publicHandoff";

interface IdentityCardConfig {
  type: IdentityType;
  title: string;
  subtitle: string;
  icon: any;
  badge: string;
  features: string[];
}

const IDENTITY_OPTIONS: IdentityCardConfig[] = [
  {
    type: "artist",
    title: "Artist & Musician",
    subtitle: "Music releases, cover art, and studio-produced asset kits",
    icon: Music,
    badge: "Artist OS",
    features: ["Release Asset Kits", "Cover Art & Mastering", "Motion & Press EPK"],
  },
  {
    type: "brand",
    title: "Brand & Business",
    subtitle: "Brand identity, visual kits, executive docs, and campaigns",
    icon: Building2,
    badge: "Brand OS",
    features: ["Brand DNA Systems", "Pitch Decks & Profiles", "Multi-Channel Kits"],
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

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedIdentity, setSelectedIdentity] = useState<IdentityType>("artist");
  const [workspaceName, setWorkspaceName] = useState("");
  const [genreOrNiche, setGenreOrNiche] = useState("");
  const [stage, setStage] = useState("Emerging & Active");
  const [primaryGoal, setPrimaryGoal] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [positioning, setPositioning] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);

  // Specific Entity Inputs
  const [releaseTitle, setReleaseTitle] = useState("");
  const [releaseFormat, setReleaseFormat] = useState("Single");
  const [releaseDate, setReleaseDate] = useState("");

  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectTargetDate, setProjectTargetDate] = useState("");

  const [mainOffer, setMainOffer] = useState("");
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
    const defaultId = onboardingOptions.defaultIdentity || activeWorkspace?.identityType || "artist";
    let restored = false;

    const applyFields = (
      saved: Record<string, any>,
      identityFallback: IdentityType,
      stepValue?: number
    ) => {
      setSelectedIdentity(identityFallback);
      setWorkspaceName(
        saved.workspaceName || activeWorkspace?.name || (user?.fullName ? `${user.fullName}'s OS` : "")
      );
      setGenreOrNiche(saved.genreOrNiche ?? activeWorkspace?.genreOrNiche ?? "");
      setStage(saved.stage || "Emerging & Active");
      setPrimaryGoal(saved.primaryGoal || "");
      setTargetAudience(saved.targetAudience || "");
      setPositioning(saved.positioning ?? activeWorkspace?.bio ?? "");
      setSelectedPlatforms(
        Array.isArray(saved.selectedPlatforms) && saved.selectedPlatforms.length > 0
          ? saved.selectedPlatforms
          : identityFallback === "artist"
          ? ["spotify", "instagram", "tiktok", "youtube"]
          : ["instagram", "linkedin", "tiktok", "youtube"]
      );
      setReleaseTitle(saved.releaseTitle || "");
      setReleaseFormat(saved.releaseFormat || "Single");
      setReleaseDate(saved.releaseDate || "");
      setProjectTitle(saved.projectTitle || "");
      setProjectDescription(saved.projectDescription || "");
      setProjectTargetDate(saved.projectTargetDate || "");
      setMainOffer(saved.mainOffer || "");
      setNaturalLanguageInput(saved.naturalLanguageInput || "");
      const nextStep = stepValue ?? saved.step;
      setStep(nextStep && [1, 2, 3, 4].includes(nextStep) ? (nextStep as 1 | 2 | 3 | 4) : 1);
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
        if (
          saved &&
          typeof saved === "object" &&
          (!onboardingOptions.defaultIdentity ||
            saved.selectedIdentity === onboardingOptions.defaultIdentity)
        ) {
          applyFields(saved, saved.selectedIdentity || defaultId, saved.step);
          restored = true;
        }
      }
    } catch {
      restored = false;
    }

    if (!restored) {
      applyFields({}, defaultId, 1);
    }

    setDraftRestored(restored);
    setError(null);

    if (user && !isDemo) {
      api.workspaces
        .getOnboardingDraft(targetWsId)
        .then((res) => {
          if (cancelled) return;
          const serverDraft = res.draft;
          if (serverDraft && !serverDraft.completed && serverDraft.fields) {
            const draftIdentity =
              onboardingOptions.defaultIdentity ||
              serverDraft.identityType ||
              defaultId;
            applyFields(serverDraft.fields, draftIdentity, serverDraft.currentStep);
            setDraftRestored(true);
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
    workspaceName,
    genreOrNiche,
    stage,
    primaryGoal,
    targetAudience,
    positioning,
    selectedPlatforms,
    releaseTitle,
    releaseFormat,
    releaseDate,
    projectTitle,
    projectDescription,
    projectTargetDate,
    mainOffer,
    naturalLanguageInput,
    idempotencyKey,
  };

  // Persist draft locally + sync with server while modal is open
  useEffect(() => {
    if (!isOnboardingOpen || !idempotencyKey) return;
    try {
      localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          step,
          selectedIdentity,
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
      (!activeWorkspace || activeWorkspace.id !== targetWsId || activeWorkspace.identityType === selectedIdentity);

    const timer = window.setTimeout(() => {
      setServerDraftStatus("saving");
      api.workspaces
        .saveOnboardingDraft({
          workspaceId: wsMatchesIdentity ? targetWsId : undefined,
          identityType: selectedIdentity,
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
    selectedIdentity,
    workspaceName,
    genreOrNiche,
    stage,
    primaryGoal,
    targetAudience,
    positioning,
    selectedPlatforms,
    releaseTitle,
    releaseFormat,
    releaseDate,
    projectTitle,
    projectDescription,
    projectTargetDate,
    mainOffer,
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
        selectedIdentity
      );
      const data = res.interpreted;

      if (data.identityType) setSelectedIdentity(data.identityType);
      if (data.suggestedGenreOrNiche) setGenreOrNiche(data.suggestedGenreOrNiche);
      if (data.suggestedGoal) setPrimaryGoal(data.suggestedGoal);
      if (data.suggestedPlatforms && data.suggestedPlatforms.length > 0) {
        setSelectedPlatforms(data.suggestedPlatforms);
      }

      if (data.suggestedMilestone) {
        if (data.identityType === "artist" && data.suggestedMilestone.title) {
          setReleaseTitle(data.suggestedMilestone.title);
          if (data.suggestedMilestone.format) setReleaseFormat(data.suggestedMilestone.format);
          if (data.suggestedMilestone.targetDate) setReleaseDate(data.suggestedMilestone.targetDate);
        } else if (data.identityType === "brand" && data.suggestedMilestone.title) {
          setProjectTitle(data.suggestedMilestone.title);
          if (data.suggestedMilestone.goal) setProjectDescription(data.suggestedMilestone.goal);
          if (data.suggestedMilestone.targetDate)
            setProjectTargetDate(data.suggestedMilestone.targetDate);
        }
      }

      setAiNotice("Setup structured from your brief. Review or refine below.");
    } catch (err: any) {
      console.warn("Onboarding prompt fallback:", err);
      setAiNotice("Mapped your input to the workspace framework.");
    } finally {
      setIsInterpreting(false);
    }
  };

  const handleSubmit = async () => {
    if (!workspaceName.trim()) {
      setError("Please provide a name for your creative workspace");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const payload: OnboardingPayload = {
      workspaceId: onboardingOptions.existingWorkspaceId || activeWorkspace?.id,
      identityType: selectedIdentity,
      name: workspaceName.trim(),
      genreOrNiche: genreOrNiche.trim(),
      stage,
      primaryGoal: primaryGoal.trim(),
      targetAudience: targetAudience.trim(),
      positioning: positioning.trim(),
      platforms: selectedPlatforms,
      mainOffer: selectedIdentity === "brand" ? mainOffer.trim() || undefined : undefined,
      idempotencyKey: idempotencyKey || makeIdempotencyKey(),
      saveAsMemory: true,
      rawDescription: naturalLanguageInput.trim(),
    };

    if (selectedIdentity === "artist" && releaseTitle.trim()) {
      payload.upcomingRelease = {
        title: releaseTitle.trim(),
        format: releaseFormat,
        releaseDate: releaseDate || undefined,
      };
    } else if (selectedIdentity === "brand" && projectTitle.trim()) {
      payload.currentProject = {
        title: projectTitle.trim(),
        description: projectDescription.trim() || undefined,
        targetDate: projectTargetDate || undefined,
      };
    }

    try {
      await completeOnboarding(payload);
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore
      }
    } catch (err: any) {
      setError(err.message || "Failed to finalize workspace setup");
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
    setPrimaryGoal("");
    setTargetAudience("");
    setReleaseTitle("");
    setReleaseDate("");
    setProjectTitle("");
    setProjectDescription("");
    setProjectTargetDate("");
    setMainOffer("");
    setNaturalLanguageInput("");
    setIdempotencyKey(makeIdempotencyKey());
  };

  const handleSkipAndSave = async () => {
    setIsSkipping(true);
    try {
      const targetWsId = onboardingOptions.existingWorkspaceId || activeWorkspace?.id;
      const wsMatchesIdentity =
        targetWsId &&
        (!activeWorkspace || activeWorkspace.id !== targetWsId || activeWorkspace.identityType === selectedIdentity);
      if (user && !isDemo) {
        await api.workspaces.skipOnboarding({
          workspaceId: wsMatchesIdentity ? targetWsId : undefined,
          identityType: selectedIdentity,
          currentStep: step,
          fields: currentDraftFields,
        });
        await refreshUserData().catch(() => {});
      }
    } catch {
      // Fall back gracefully — local draft is preserved
    } finally {
      setIsSkipping(false);
      closeOnboarding();
    }
  };

  return (
    <div
      id="onboarding-modal-overlay"
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/80 backdrop-blur-xl overflow-y-auto"
    >
      <div
        id="onboarding-modal-container"
        className="relative w-full max-w-3xl rounded-3xl border border-white/[0.1] bg-[#0B0B0B]/95 backdrop-blur-2xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh] text-left"
      >
        <div className="pointer-events-none absolute inset-0 bg-bento-grid opacity-20" />

        {/* OS Window Chrome Bar */}
        <div className="relative z-10 px-5 sm:px-6 pt-3.5 pb-2 border-b border-white/[0.08] flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--bento-muted)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-[#FF1E1E] shrink-0" />
            <span className="truncate font-bold text-[var(--bento-text)] tabular-nums">
              keedohub.os / setup · step 0{step}/04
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

        {/* Header & Transparent OS Progress */}
        <div className="relative z-10 px-5 sm:px-6 py-4 border-b border-[var(--bento-border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 36 36" fill="none" className="w-6 h-6" aria-hidden="true">
                <g className="kh-vec-orbit">
                  <circle
                    cx="18"
                    cy="18"
                    r="12"
                    stroke="var(--bento-border)"
                    strokeWidth="1.2"
                    strokeDasharray="10 4"
                  />
                  <circle cx="30" cy="18" r="2" fill="var(--accent-color)" />
                </g>
                <rect
                  x="13"
                  y="13"
                  width="10"
                  height="10"
                  rx="2.5"
                  stroke="var(--accent-color)"
                  strokeWidth="1.6"
                  fill="var(--accent-color)"
                  fillOpacity="0.18"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                KeedoHub OS Setup · Step {step} of 4
              </div>
              <h2 className="font-['Space_Grotesk'] text-base sm:text-xl font-bold text-[var(--bento-text)] truncate [text-wrap:balance]">
                {step === 1 && "What are you building?"}
                {step === 2 && "Identity & Strategic Niche"}
                {step === 3 && "Immediate Milestone & Objectives"}
                {step === 4 && "Review & Deploy Creative OS"}
              </h2>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            {([1, 2, 3, 4] as const).map((s) => (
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

        {/* Continuous Progress Track */}
        <div className="relative z-10 w-full bg-[var(--bento-border)]/40 h-1 shrink-0">
          <div
            className="bg-theme-accent h-1 transition-all duration-300"
            style={{ width: `${(step / 4) * 100}%` }}
          />
        </div>

        {/* Scrollable Content Body */}
        <div className="relative z-10 p-5 sm:p-6 overflow-y-auto space-y-5 text-[var(--bento-text)] text-sm flex-1">
          {error && (
            <div className="workspace-os-panel p-3 border-red-500/40 bg-red-500/10 text-red-500 dark:text-red-300 text-xs flex items-center gap-2">
              <span className="font-semibold">Error:</span> {error}
            </div>
          )}

          {/* STEP 1: IDENTITY SELECTION */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-[var(--bento-muted)] text-xs sm:text-sm leading-relaxed">
                KeedoHub configures your workstation, release modules, and creative workflows around your exact track.
              </p>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 pt-1">
                {IDENTITY_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = selectedIdentity === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      id={`identity-choice-${opt.type}`}
                      onClick={() => setSelectedIdentity(opt.type)}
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
                              isSelected
                                ? "text-[var(--accent-pill-text)]"
                                : "text-[var(--bento-subtle)]"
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

              {/* Natural Language Setup Helper */}
              <div className="workspace-os-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--bento-text)] flex items-center gap-1.5">
                    <Wand2 className="h-3.5 w-3.5 text-[var(--accent-pill-text)] shrink-0" />
                    <span>Describe what you are building (Optional)</span>
                  </label>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)] shrink-0">
                    Auto-Structure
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
                        handleAiInterpret();
                      }
                    }}
                    placeholder={
                      selectedIdentity === "artist"
                        ? "e.g., Dropping a 4-track Afrobeats EP next month with cover art & visuals"
                        : "e.g., Streetwear brand launching capsule collection and growth campaign"
                    }
                    className="flex-1 bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                  <button
                    type="button"
                    id="btn-interpret-onboarding-ai"
                    onClick={handleAiInterpret}
                    disabled={isInterpreting || !naturalLanguageInput.trim()}
                    className="bg-theme-accent disabled:opacity-45 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {isInterpreting ? (
                      <span className="animate-spin h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full" />
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Structure Setup</span>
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

          {/* STEP 2: PROFILE & NICHE */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Workspace Name <span className="text-[var(--accent-pill-text)]">*</span>
                  </label>
                  <input
                    type="text"
                    id="input-workspace-name"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="e.g. Apex Sound Studio, Nova Apparel, TechPulse"
                    className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    {selectedIdentity === "artist"
                      ? "Primary Music Genre / Style"
                      : "Industry / Market Category"}
                  </label>
                  <input
                    type="text"
                    id="input-genre-niche"
                    value={genreOrNiche}
                    onChange={(e) => setGenreOrNiche(e.target.value)}
                    placeholder={
                      selectedIdentity === "artist"
                        ? "e.g. Melodic Rap, Afrobeats, Alté, Indie"
                        : "e.g. Direct-To-Consumer Apparel, Skincare, Fintech"
                    }
                    className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  Current Creative Stage
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: "Building Foundations", desc: "Setting up identity & first assets" },
                    { id: "Emerging & Active", desc: "Actively creating & planning drops" },
                    { id: "Scaling & Professional", desc: "Multi-channel operations & team" },
                  ].map((st) => {
                    const active = stage === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStage(st.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                            : "workspace-os-panel text-[var(--bento-muted)] hover:border-[var(--accent-border)]"
                        }`}
                      >
                        <div className="font-bold text-xs text-[var(--bento-text)]">{st.id}</div>
                        <div className="text-[10px] text-[var(--bento-muted)] mt-0.5 leading-snug">
                          {st.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  Target Audience / Core Demographic
                </label>
                <input
                  type="text"
                  id="input-target-audience"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  placeholder="e.g. Gen-Z music listeners, Early-adopter founders, Culture enthusiasts"
                  className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  Primary Channels &amp; Platforms
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "spotify",
                    "instagram",
                    "tiktok",
                    "youtube",
                    "twitter",
                    "linkedin",
                    "apple-music",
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

          {/* STEP 3: IMMEDIATE MILESTONE & VALUE */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="workspace-os-panel p-3.5 flex items-center gap-3">
                <div className="p-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)] shrink-0">
                  <Target className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[var(--bento-text)]">
                    Set up your first studio milestone
                  </h4>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    KeedoHub will generate a live blueprint so your Command Center starts organized.
                  </p>
                </div>
              </div>

              {/* ARTIST SPECIFIC */}
              {selectedIdentity === "artist" && (
                <div className="workspace-os-stage bg-bento-grid space-y-3.5 p-4 sm:p-5">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-[var(--accent-pill-text)] uppercase tracking-wider">
                    <Disc className="h-4 w-4" /> Next Music Release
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
                        placeholder="e.g. Midnight Drive, After Hours EP"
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                        Target Drop Date (Optional)
                      </label>
                      <input
                        type="date"
                        id="input-release-date"
                        value={releaseDate}
                        onChange={(e) => setReleaseDate(e.target.value)}
                        className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                        Primary Release Goal
                      </label>
                      <input
                        type="text"
                        id="input-primary-goal"
                        value={primaryGoal}
                        onChange={(e) => setPrimaryGoal(e.target.value)}
                        placeholder="e.g. 50,000 streams & editorial playlist pitch"
                        className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* BRAND SPECIFIC */}
              {selectedIdentity === "brand" && (
                <div className="workspace-os-stage bg-bento-grid space-y-3.5 p-4 sm:p-5">
                  <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-blue-500 uppercase tracking-wider">
                    <Building2 className="h-4 w-4" /> Next Brand Project &amp; Offer
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                        Project Title
                      </label>
                      <input
                        type="text"
                        id="input-project-title"
                        value={projectTitle}
                        onChange={(e) => setProjectTitle(e.target.value)}
                        placeholder="e.g. Brand Identity System, Summer Capsule Launch"
                        className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                        Main Product / Flagship Offer
                      </label>
                      <input
                        type="text"
                        id="input-main-offer"
                        value={mainOffer}
                        onChange={(e) => setMainOffer(e.target.value)}
                        placeholder="e.g. Bespoke Skincare Collection, SaaS Growth Retainer"
                        className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                        Project Description
                      </label>
                      <input
                        type="text"
                        id="input-project-desc"
                        value={projectDescription}
                        onChange={(e) => setProjectDescription(e.target.value)}
                        placeholder="e.g. Launch brand identity with new social kit"
                        className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block font-mono text-[10px] font-bold uppercase text-[var(--bento-muted)]">
                        Target Date
                      </label>
                      <input
                        type="date"
                        id="input-project-date"
                        value={projectTargetDate}
                        onChange={(e) => setProjectTargetDate(e.target.value)}
                        className="w-full bg-[var(--bento-input)] border border-[var(--bento-border)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 4: REVIEW & DEPLOY */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="workspace-os-stage bg-bento-grid p-4 sm:p-5 border-[var(--accent-border)]">
                <div className="flex items-center gap-2 mb-1.5 font-mono text-[10px] font-bold text-[var(--accent-pill-text)] uppercase tracking-wider">
                  <ShieldCheck className="h-4 w-4" /> Ready to initialize your OS
                </div>
                <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                  {workspaceName || "My Creative OS"}
                </h3>
                <p className="text-xs text-[var(--bento-muted)] mt-0.5">
                  Configured as{" "}
                  <span className="text-[var(--bento-text)] font-bold uppercase">
                    {selectedIdentity}
                  </span>{" "}
                  · {genreOrNiche || "General"}
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  What KeedoHub will configure:
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="workspace-os-panel p-3 flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-[var(--bento-text)]">
                        Identity Content Pillars
                      </div>
                      <div className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                        4 custom pillars mapped for audience retention
                      </div>
                    </div>
                  </div>

                  <div className="workspace-os-panel p-3 flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-[var(--bento-text)]">
                        Creative Memory Core
                      </div>
                      <div className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                        Persists your tone, rules, and goals across workspaces
                      </div>
                    </div>
                  </div>

                  <div className="workspace-os-panel p-3 flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-[var(--bento-text)]">
                        {selectedIdentity === "artist"
                          ? "Release Readiness Matrix"
                          : "Master Project Blueprint"}
                      </div>
                      <div className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                        {releaseTitle || projectTitle || mainOffer || "Actionable starter workflow"}
                      </div>
                    </div>
                  </div>

                  <div className="workspace-os-panel p-3 flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-[var(--bento-text)]">
                        Command Center View
                      </div>
                      <div className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                        Readiness score, milestones, and active deliverables
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="relative z-10 px-5 sm:px-6 py-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            {step > 1 ? (
              <button
                type="button"
                id="btn-onboarding-back"
                onClick={() => setStep((prev) => (prev - 1) as any)}
                className="workspace-os-panel px-4 py-2 text-[var(--bento-text)] hover:border-[#FF1E1E]/50 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-3 text-[11px] text-[var(--bento-subtle)]">
                <span>Progress saves automatically. Resume anytime from Home.</span>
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
            {step < 4 ? (
              <button
                type="button"
                id="btn-onboarding-next"
                onClick={() => {
                  if (step === 2 && !workspaceName.trim()) {
                    setWorkspaceName(
                      user?.fullName
                        ? `${user.fullName}'s OS`
                        : `${(selectedIdentity || "creative").toUpperCase()} OS`
                    );
                  }
                  setStep((prev) => (prev + 1) as any);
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
                    Initializing Operating System...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Launch Creative OS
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
