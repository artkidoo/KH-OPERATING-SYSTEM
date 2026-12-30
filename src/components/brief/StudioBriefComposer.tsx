import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Palette,
  Layers,
  FolderKanban,
  FileAudio,
  Sparkles,
  Film,
  Newspaper,
  FileText,
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  Upload,
  Trash2,
  Music,
  ExternalLink,
  Calendar,
  File as FileIcon,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import {
  ClientBriefDirectionAssist,
  CreativeRequest,
  ProductionJob,
} from "../../types";
import {
  BRIEF_ATTACHMENT_LIMITS,
  PendingBriefAttachment,
  StudioBriefDraft,
  StudioBriefServiceId,
  StudioBriefStep,
  clearStudioBriefDraft,
  createBriefIdempotencyKey,
  createEmptyStudioBriefDraft,
  isValidReferenceUrl,
  readPendingBriefAttachments,
  readStudioBriefDraft,
  saveStudioBriefDraft,
  validateBriefReferenceFile,
  writePendingBriefAttachments,
} from "../../utils/studioBriefDraft";

export interface StudioBriefServiceOption {
  id: StudioBriefServiceId;
  label: string;
  shortTag: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  purposes: string[];
  ideaPlaceholder: string;
  recommendedStudio: string;
}

export const STUDIO_BRIEF_SERVICES: StudioBriefServiceOption[] = [
  {
    id: "single_artwork",
    label: "Single Artwork Brief",
    shortTag: "Cover Art · 3000px",
    description: "Release cover direction crafted to DSP specs by KeedoHub Studio.",
    icon: Palette,
    purposes: ["Upcoming Single Launch", "EP / Album Cover", "Deluxe / Remix Reissue", "Pre-Save Visual"],
    ideaPlaceholder:
      "Describe the song's emotion, visual world, color mood, lighting, or cover concept you want the studio to explore...",
    recommendedStudio: "artwork",
  },
  {
    id: "full_release_package",
    label: "Full Release Package",
    shortTag: "Cover + Campaign Kit",
    description: "Cohesive release artwork paired with social, DSP, and launch rollout assets.",
    icon: Layers,
    purposes: ["Full Single Campaign", "EP / Album Rollout", "Flagship Comeback Release"],
    ideaPlaceholder:
      "Share your release story, visual direction, and key rollout moments between pre-save and release week...",
    recommendedStudio: "artwork",
  },
  {
    id: "social_content",
    label: "Social Release Content",
    shortTag: "Reels · Teasers · Cards",
    description: "Short-form teaser frames, countdown graphics, and social campaign visuals.",
    icon: FolderKanban,
    purposes: ["Pre-Release Teasers", "Release Week Announcements", "Post-Release Momentum"],
    ideaPlaceholder:
      "Describe the clips, teaser series, quotes, or announcement moments you want audiences to see across feeds...",
    recommendedStudio: "content",
  },
  {
    id: "lyric_promo",
    label: "Lyric & Track Promo",
    shortTag: "Lyric Clips · Quote Cards",
    description: "Lyric spotlight visuals and track-focused story assets built around your hook.",
    icon: FileAudio,
    purposes: ["Chorus / Hook Spotlight", "Lyric Reveal Graphics", "Acoustic / Verse Storytelling"],
    ideaPlaceholder:
      "Paste the key lyrics or timestamp you want highlighted and describe the mood behind the words...",
    recommendedStudio: "lyrics",
  },
  {
    id: "brand_identity",
    label: "Creative Identity Request",
    shortTag: "Palette · Type · Direction",
    description: "A cohesive artist palette, typography pairing, and visual world for your catalog.",
    icon: Sparkles,
    purposes: ["New Era Visual Direction", "Debut Artist Identity", "Cohesive Cross-Release Look"],
    ideaPlaceholder:
      "Describe how listeners should feel seeing your name — references, textures, wardrobe tone, or typography style...",
    recommendedStudio: "artwork",
  },
  {
    id: "motion_visualizer",
    label: "Motion Visualizer",
    shortTag: "9:16 Loops · DSP Canvas",
    description: "Looping Spotify Canvas, Apple Motion artwork, and vertical visualizers.",
    icon: Film,
    purposes: ["Spotify Canvas Loop", "Apple Motion Art", "YouTube / Reels Loop"],
    ideaPlaceholder:
      "Describe the camera feel, subtle movement, texture motion, or visual pacing you want synced to your track...",
    recommendedStudio: "motion",
  },
  {
    id: "press_epk",
    label: "Press / EPK Materials",
    shortTag: "EPK · One-Sheet PDF",
    description: "Clean Electronic Press Kit and one-sheet ready for editors, promoters, and bookings.",
    icon: Newspaper,
    purposes: ["Editorial & Playlist Pitch", "Live Bookings & Festivals", "Label / Partner One-Sheet"],
    ideaPlaceholder:
      "Share your artist angle, recent press wins, notable performances, or story highlights for editors...",
    recommendedStudio: "epk",
  },
  {
    id: "custom_request",
    label: "Custom Request",
    shortTag: "Tailored Studio Scope",
    description: "Special artist creative briefs that fall outside a standard package.",
    icon: FileText,
    purposes: ["Tour / Show Graphics", "Merch Graphic Direction", "Special Multi-Format Brief"],
    ideaPlaceholder:
      "Outline what you need made, where it will live, and any creative constraints the studio should know...",
    recommendedStudio: "content",
  },
];

const TIMELINE_OPTIONS = [
  { id: "standard", label: "Standard (3–5 Days)", detail: "Recommended studio turnaround" },
  { id: "express", label: "Express (24–48 Hours)", detail: "Priority turnaround" },
  { id: "planned", label: "Future Rollout (1–2 Weeks)", detail: "Aligned to launch schedule" },
  { id: "custom", label: "Target Date", detail: "Pick an exact date" },
];

const PLATFORM_CHOICES = [
  "Instagram Reels",
  "TikTok",
  "YouTube Shorts",
  "Spotify Canvas",
  "Apple Motion",
  "X / Stories",
];

const OUTPUT_FORMAT_CHOICES = [
  "9:16 Vertical",
  "1:1 Square",
  "4:5 Portrait",
  "16:9 Widescreen",
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read reference file."));
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function mapStepLabel(step: StudioBriefStep): string {
  switch (step) {
    case 1:
      return "Service";
    case 2:
      return "Direction";
    case 3:
      return "References";
    case 4:
      return "Review";
  }
}

export interface StudioBriefComposerProps {
  mode?: "public-modal" | "workspace-modal";
  initialServiceId?: StudioBriefServiceId;
  initialReleaseId?: string;
  initialProjectId?: string;
  persistDraft?: boolean;
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
  onClose?: () => void;
  onRequireAuth?: (authMode: "login" | "signup") => void;
  onSubmitted?: (result: { request: CreativeRequest; job?: ProductionJob }) => void;
  onNavigateToWorkDesk?: () => void;
  onOpenOnboarding?: () => void;
}

export const StudioBriefComposer: React.FC<StudioBriefComposerProps> = ({
  mode = "public-modal",
  initialServiceId = "single_artwork",
  initialReleaseId = "",
  initialProjectId = "",
  persistDraft = true,
  onNotify,
  onClose,
  onRequireAuth,
  onSubmitted,
  onNavigateToWorkDesk,
  onOpenOnboarding,
}) => {
  const { user, activeWorkspace, isDemo } = useAuth();
  const {
    releases = [],
    projects = [],
    assets = [],
    refreshWorkspace,
  } = useWorkspace();

  const isSignedInRealArtist = Boolean(
    user && activeWorkspace?.id && activeWorkspace.identityType === "artist" && !isDemo
  );
  const isViewer = activeWorkspace?.role === "viewer";
  const hasCompletedOnboarding = Boolean((activeWorkspace?.settings as any)?.onboardingCompleted);

  const [draft, setDraft] = useState<StudioBriefDraft>(() => {
    if (persistDraft) {
      const saved = readStudioBriefDraft();
      if (saved) return saved;
    }
    return createEmptyStudioBriefDraft(initialServiceId, {
      releaseId: initialReleaseId,
      projectId: initialProjectId,
    });
  });

  const [attachments, setAttachments] = useState<PendingBriefAttachment[]>(() =>
    persistDraft ? readPendingBriefAttachments() : []
  );
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    request: CreativeRequest;
    job?: ProductionJob;
  } | null>(null);

  // Optional workspace art-direction readiness assist
  const [directionPreview, setDirectionPreview] = useState<ClientBriefDirectionAssist | null>(null);
  const [evaluatingBrief, setEvaluatingBrief] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Save draft changes smoothly while guest/in-progress
  useEffect(() => {
    if (!persistDraft || submittedResult) return;
    saveStudioBriefDraft({
      ...draft,
      attachmentNames: attachments.map((a) => a.name),
    });
  }, [attachments, draft, persistDraft, submittedResult]);

  useEffect(() => {
    if (!persistDraft || submittedResult) return;
    writePendingBriefAttachments(attachments);
  }, [attachments, persistDraft, submittedResult]);

  const activeService = useMemo(
    () =>
      STUDIO_BRIEF_SERVICES.find((s) => s.id === draft.serviceId) || STUDIO_BRIEF_SERVICES[0],
    [draft.serviceId]
  );

  const artistAudioAssets = useMemo(
    () => (assets || []).filter((a) => !a.archived && a.category === "audio"),
    [assets]
  );

  const lostFileNamesAfterReload = useMemo(() => {
    if (draft.attachmentNames.length === 0) return [];
    const currentNames = new Set(attachments.map((a) => a.name));
    return draft.attachmentNames.filter((n) => !currentNames.has(n));
  }, [attachments, draft.attachmentNames]);

  const updateDraft = (patch: Partial<StudioBriefDraft>) => {
    setStepError(null);
    setSubmitError(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectService = (serviceId: StudioBriefServiceId) => {
    const svc = STUDIO_BRIEF_SERVICES.find((s) => s.id === serviceId);
    const defaultPurpose = svc?.purposes[0] || "";
    updateDraft({
      serviceId,
      purpose: svc?.purposes.includes(draft.purpose) ? draft.purpose : defaultPurpose,
    });
  };

  const toggleStringInList = (field: "platforms" | "outputFormats", value: string) => {
    const current = draft[field];
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    updateDraft({ [field]: next } as Partial<StudioBriefDraft>);
  };

  const handleAddReferenceUrl = () => {
    const raw = urlInput.trim();
    if (!raw) return;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !/^https?:\/\//i.test(raw)) {
      setUrlError("Enter a valid public https:// or http:// link.");
      return;
    }
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (!isValidReferenceUrl(normalized)) {
      setUrlError("Enter a valid public https:// or http:// link.");
      return;
    }
    if (draft.referenceUrls.includes(normalized)) {
      setUrlError("That link is already added.");
      return;
    }
    if (draft.referenceUrls.length >= 8) {
      setUrlError("You can attach up to 8 reference links.");
      return;
    }
    setUrlError(null);
    setUrlInput("");
    updateDraft({ referenceUrls: [...draft.referenceUrls, normalized] });
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFileError(null);

    const remaining = BRIEF_ATTACHMENT_LIMITS.maxFiles - attachments.length;
    if (remaining <= 0) {
      setFileError(`Maximum ${BRIEF_ATTACHMENT_LIMITS.maxFiles} reference files per brief.`);
      return;
    }

    const picked = Array.from(files).slice(0, remaining);
    const nextItems: PendingBriefAttachment[] = [];

    for (const file of picked) {
      const check = validateBriefReferenceFile(file);
      if (!check.ok || "error" in check) {
        setFileError("error" in check ? check.error : "Unsupported reference file.");
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        nextItems.push({
          id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          size: file.size,
          mimeType: check.mimeType,
          category: check.category,
          dataUrl,
        });
      } catch (err: any) {
        setFileError(err?.message || `Could not attach ${file.name}.`);
      }
    }

    if (nextItems.length > 0) {
      setAttachments((prev) => [...prev, ...nextItems].slice(0, BRIEF_ATTACHMENT_LIMITS.maxFiles));
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const canProceedStep = (step: StudioBriefStep): boolean => {
    if (step === 2) {
      if (draft.title.trim().length < 2) {
        setStepError("Give this brief a short title (at least 2 characters).");
        return false;
      }
      if (draft.idea.trim().length < 10) {
        setStepError("Add a few words describing your creative idea and goal (10+ characters).");
        return false;
      }
    }
    if (step === 3 && draft.timeline === "custom" && !draft.customDeadline.trim()) {
      setStepError("Choose a target date or pick one of the studio turnaround options.");
      return false;
    }
    setStepError(null);
    return true;
  };

  const goToStep = (next: StudioBriefStep) => {
    if (next > draft.step) {
      for (let s = draft.step; s < next; s++) {
        if (!canProceedStep(s as StudioBriefStep)) return;
      }
    }
    updateDraft({ step: next });
  };

  const buildStructuredBriefText = (): string => {
    const sections: string[] = [];
    if (draft.purpose) sections.push(`Project Purpose: ${draft.purpose}`);
    sections.push(`Creative Vision:\n${draft.idea.trim()}`);

    const specLines: string[] = [];
    if (draft.serviceId === "single_artwork" || draft.serviceId === "full_release_package") {
      if (draft.releaseFormat) specLines.push(`Release Format: ${draft.releaseFormat}`);
      if (draft.visualDirectionCue.trim()) specLines.push(`Visual Mood: ${draft.visualDirectionCue.trim()}`);
      if (draft.coverTextPreference) specLines.push(`Cover Typography: ${draft.coverTextPreference}`);
      const linkedAudio = artistAudioAssets.find((a) => a.id === draft.sourceAudioAssetId);
      if (linkedAudio) specLines.push(`Attached Master Audio: ${linkedAudio.name}`);
    } else if (
      draft.serviceId === "social_content" ||
      draft.serviceId === "motion_visualizer" ||
      draft.serviceId === "lyric_promo"
    ) {
      if (draft.platforms.length > 0) specLines.push(`Target Platforms: ${draft.platforms.join(", ")}`);
      if (draft.outputFormats.length > 0) specLines.push(`Formats / Ratios: ${draft.outputFormats.join(", ")}`);
      if (draft.hookOrLyricFocus.trim()) specLines.push(`Hook / Lyric Focus: ${draft.hookOrLyricFocus.trim()}`);
    } else if (draft.serviceId === "brand_identity") {
      if (draft.identityScope) specLines.push(`Identity Scope: ${draft.identityScope}`);
      if (draft.visualKeywords.trim()) specLines.push(`Visual Keywords: ${draft.visualKeywords.trim()}`);
      if (draft.avoidNotes.trim()) specLines.push(`Avoid: ${draft.avoidNotes.trim()}`);
    } else if (draft.serviceId === "press_epk") {
      if (draft.pressObjective) specLines.push(`Press Goal: ${draft.pressObjective}`);
      if (draft.pressHighlights.trim()) specLines.push(`Career Highlights / Credits: ${draft.pressHighlights.trim()}`);
    } else if (draft.serviceId === "custom_request") {
      if (draft.deliverableNotes.trim()) specLines.push(`Expected Deliverables: ${draft.deliverableNotes.trim()}`);
    }

    if (specLines.length > 0) {
      sections.push(`Studio Specifications:\n${specLines.join("\n")}`);
    }

    if (draft.referenceUrls.length > 0) {
      sections.push(`Reference Links:\n${draft.referenceUrls.join("\n")}`);
    }
    if (attachments.length > 0) {
      sections.push(
        `Attached Reference Files:\n${attachments
          .map((a) => `${a.name} (${a.mimeType}, ${formatBytes(a.size)})`)
          .join("\n")}`
      );
    }

    const timelineLabel =
      draft.timeline === "custom" && draft.customDeadline
        ? `Target Date: ${draft.customDeadline}`
        : TIMELINE_OPTIONS.find((t) => t.id === draft.timeline)?.label || "Standard (3–5 Days)";
    sections.push(`Timeline: ${timelineLabel}`);

    return sections.join("\n\n");
  };

  const handleEvaluateDirection = async () => {
    if (!activeWorkspace?.id || isDemo) return;
    setEvaluatingBrief(true);
    try {
      const res = await api.intelligence.evaluateBriefDirection(activeWorkspace.id, {
        title: draft.title.trim() || activeService.label,
        briefText: `${draft.idea} ${draft.visualDirectionCue} ${draft.referenceUrls.join(" ")}`.trim(),
        serviceType: draft.serviceId,
        projectId: draft.projectId || undefined,
      });
      setDirectionPreview(res.direction);
    } catch (err: any) {
      onNotify(err?.message || "Could not evaluate brief readiness right now.", "error");
    } finally {
      setEvaluatingBrief(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!isSignedInRealArtist || !activeWorkspace?.id) {
      onRequireAuth?.("signup");
      return;
    }
    if (isViewer) {
      setSubmitError("Viewer members cannot submit studio requests in this workspace.");
      return;
    }
    if (!canProceedStep(2) || !canProceedStep(3)) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const uploadedAssetIds: string[] = [];
      for (const att of attachments) {
        const assetRes = await api.assets.create(activeWorkspace.id, {
          name: att.name,
          category: att.category === "document" ? "document" : att.category,
          url: att.dataUrl,
          size: att.size,
          mimeType: att.mimeType,
          tags: ["brief-reference", draft.serviceId],
          metadata: {
            source: "studio_brief_reference",
            briefIdempotencyKey: draft.idempotencyKey,
          },
          ...(draft.projectId ? { projectId: draft.projectId } : {}),
          ...(draft.releaseId ? { releaseId: draft.releaseId } : {}),
        });
        if (assetRes.asset?.id) {
          uploadedAssetIds.push(assetRes.asset.id);
        }
      }

      const deadlineValue =
        draft.timeline === "custom" && draft.customDeadline
          ? draft.customDeadline
          : TIMELINE_OPTIONS.find((t) => t.id === draft.timeline)?.label || "Standard (3–5 Days)";

      const structuredBrief = buildStructuredBriefText();
      const res = await api.creativeRequests.create(activeWorkspace.id, {
        serviceId: draft.serviceId,
        serviceName: activeService.label,
        requestType: draft.serviceId,
        title: draft.title.trim(),
        briefDetails: structuredBrief,
        description: structuredBrief,
        deadline: deadlineValue,
        references: draft.referenceUrls,
        ...(uploadedAssetIds.length > 0 ? { assetIds: uploadedAssetIds } : {}),
        ...(draft.projectId ? { projectId: draft.projectId } : {}),
        ...(draft.releaseId ? { releaseId: draft.releaseId } : {}),
        ...(draft.sourceAudioAssetId ? { sourceAudioAssetId: draft.sourceAudioAssetId } : {}),
        idempotencyKey: draft.idempotencyKey,
        metadata: {
          studioBrief: {
            purpose: draft.purpose,
            platforms: draft.platforms,
            outputFormats: draft.outputFormats,
            releaseFormat: draft.releaseFormat,
            visualDirectionCue: draft.visualDirectionCue,
            coverTextPreference: draft.coverTextPreference,
            hookOrLyricFocus: draft.hookOrLyricFocus,
            identityScope: draft.identityScope,
            visualKeywords: draft.visualKeywords,
            avoidNotes: draft.avoidNotes,
            pressObjective: draft.pressObjective,
            pressHighlights: draft.pressHighlights,
            deliverableNotes: draft.deliverableNotes,
            attachedFileCount: attachments.length,
          },
        },
      });

      if (persistDraft) {
        clearStudioBriefDraft();
      }
      setAttachments([]);
      setSubmittedResult({ request: res.request, job: res.job });
      onNotify(
        res.deduplicated
          ? "Your studio brief was already received."
          : "Studio brief submitted. Added to KeedoHub intake.",
        "success"
      );
      void refreshWorkspace?.();
      onSubmitted?.({ request: res.request, job: res.job });
    } catch (err: any) {
      const msg = err?.message || "Could not submit your brief right now. Your draft is safe.";
      setSubmitError(msg);
      onNotify(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedResult) {
    const req = submittedResult.request;
    return (
      <div className="space-y-6 py-2">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
              Submitted to studio intake
            </p>
            <h3 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)] tracking-tight">
              Your studio brief is in the queue
            </h3>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
              Our production team will review your direction, request any clarifications if needed, and share proofs straight to your Work Desk.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] divide-y divide-[var(--bento-border)] text-xs">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--bento-muted)]">Reference ID</span>
            <span className="font-mono font-bold text-[var(--bento-text)] tabular-nums">{req.id}</span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--bento-muted)]">Project</span>
            <span className="font-semibold text-[var(--bento-text)] truncate">{req.title || req.serviceName}</span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--bento-muted)]">Service</span>
            <span className="font-medium text-[var(--bento-text)]">{req.serviceName}</span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--bento-muted)]">Current status</span>
            <span className="font-semibold text-[var(--bento-text)]">Submitted</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToWorkDesk && (
              <button
                type="button"
                onClick={onNavigateToWorkDesk}
                className="px-4 py-2.5 rounded-xl bg-theme-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap"
              >
                <span>Open in Work Desk</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {!hasCompletedOnboarding && onOpenOnboarding && (
              <button
                type="button"
                onClick={onOpenOnboarding}
                className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
              >
                Complete Artist DNA setup
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSubmittedResult(null);
                setDraft(createEmptyStudioBriefDraft(initialServiceId));
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
            >
              Start another brief
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer"
              >
                Done
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Step Navigation */}
      <nav aria-label="Brief steps" className="grid grid-cols-4 gap-1.5 border-b border-[var(--bento-border)] pb-3.5">
        {([1, 2, 3, 4] as StudioBriefStep[]).map((s) => {
          const active = draft.step === s;
          const completed = draft.step > s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                if (s <= draft.step) updateDraft({ step: s });
                else goToStep(s);
              }}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--accent-light)] text-[var(--accent-pill-text)] font-bold border border-[var(--accent-border)]"
                  : completed
                  ? "text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] font-medium"
                  : "text-[var(--bento-muted)] hover:bg-[var(--bento-elevated)]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[10px] font-mono tabular-nums flex items-center justify-center shrink-0 ${
                  active
                    ? "bg-theme-accent font-bold"
                    : completed
                    ? "bg-emerald-500/20 text-emerald-500"
                    : "bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                }`}
              >
                {completed ? <Check className="w-2.5 h-2.5" /> : s}
              </span>
              <span className="truncate">{mapStepLabel(s)}</span>
            </button>
          );
        })}
      </nav>

      {stepError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{stepError}</span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      {/* STEP 1: SERVICE SELECTION */}
      {draft.step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              What do you need KeedoHub Studio to produce?
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">
              Pick one service so the next step only asks questions relevant to your deliverable.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {STUDIO_BRIEF_SERVICES.map((svc) => {
              const Icon = svc.icon;
              const selected = draft.serviceId === svc.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => handleSelectService(svc.id)}
                  className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer flex items-start gap-3 ${
                    selected
                      ? "border-[var(--accent-border)] bg-[var(--accent-light)] shadow-xs"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)]"
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      selected
                        ? "bg-theme-accent"
                        : "bg-[var(--bento-elevated)] text-[var(--bento-text)]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--bento-text)] truncate">
                        {svc.label}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[var(--accent-pill-text)]">
                      {svc.shortTag}
                    </p>
                    <p className="text-[11px] text-[var(--bento-muted)] leading-snug line-clamp-2">
                      {svc.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Signed-in optional Release / Project connection */}
          {isSignedInRealArtist && (releases.length > 0 || projects.length > 0) && (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {releases.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--bento-text)] mb-1">
                    Attach to a Release (optional)
                  </label>
                  <select
                    value={draft.releaseId}
                    onChange={(e) => {
                      const nextRelId = e.target.value;
                      const rel = releases.find((r) => r.id === nextRelId);
                      const linkedMaster = rel?.masterAudioAssetId || rel?.audioAssetId || "";
                      updateDraft({
                        releaseId: nextRelId,
                        sourceAudioAssetId: linkedMaster || draft.sourceAudioAssetId,
                      });
                    }}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                  >
                    <option value="">Standalone studio brief</option>
                    {releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} ({r.releaseType})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {projects.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--bento-text)] mb-1">
                    Folder / Project (optional)
                  </label>
                  <select
                    value={draft.projectId}
                    onChange={(e) => updateDraft({ projectId: e.target.value })}
                    className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)] cursor-pointer"
                  >
                    <option value="">No specific project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STEP 2: CONDITIONAL CREATIVE DIRECTION */}
      {draft.step === 2 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5">
            <div>
              <label
                htmlFor="brief-input-title"
                className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5"
              >
                Project title <span className="text-[var(--accent-pill-text)]">*</span>
              </label>
              <input
                id="brief-input-title"
                type="text"
                value={draft.title}
                onChange={(e) => updateDraft({ title: e.target.value })}
                placeholder={`e.g. ${activeService.label} for Midnight Rain`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] placeholder-[var(--bento-subtle)] text-sm focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                What is this brief for?
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeService.purposes.map((purpose) => {
                  const selected = draft.purpose === purpose;
                  return (
                    <button
                      key={purpose}
                      type="button"
                      onClick={() => updateDraft({ purpose })}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)] font-bold"
                          : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                      }`}
                    >
                      {purpose}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="brief-textarea-details"
                className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5"
              >
                Describe your creative idea &amp; direction <span className="text-[var(--accent-pill-text)]">*</span>
              </label>
              <textarea
                id="brief-textarea-details"
                rows={4}
                value={draft.idea}
                onChange={(e) => updateDraft({ idea: e.target.value })}
                placeholder={activeService.ideaPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] placeholder-[var(--bento-subtle)] text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>
          </div>

          {/* Conditional Service Specs */}
          <div className="pt-3 border-t border-[var(--bento-border)] space-y-3.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--bento-subtle)]">
              Details for {activeService.label}
            </p>

            {(draft.serviceId === "single_artwork" || draft.serviceId === "full_release_package") && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Release format
                    </label>
                    <select
                      value={draft.releaseFormat}
                      onChange={(e) => updateDraft({ releaseFormat: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                    >
                      <option value="Single">Single</option>
                      <option value="EP">EP (3–6 Tracks)</option>
                      <option value="Album">Album / LP</option>
                      <option value="Mixtape">Mixtape / Deluxe</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Text on artwork
                    </label>
                    <select
                      value={draft.coverTextPreference}
                      onChange={(e) => updateDraft({ coverTextPreference: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                    >
                      <option value="Artist name + title on cover">Artist name + title on cover</option>
                      <option value="Release title only">Release title only</option>
                      <option value="Clean artwork (no text)">Clean artwork (no text)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Visual atmosphere or palette cue (optional)
                  </label>
                  <input
                    type="text"
                    value={draft.visualDirectionCue}
                    onChange={(e) => updateDraft({ visualDirectionCue: e.target.value })}
                    placeholder="e.g. Warm noir flash photography, obsidian charcoal with crimson glow, minimal serif typography"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                {isSignedInRealArtist && artistAudioAssets.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Link workspace audio track (optional)
                    </label>
                    <select
                      value={draft.sourceAudioAssetId}
                      onChange={(e) => updateDraft({ sourceAudioAssetId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                    >
                      <option value="">No track linked</option>
                      {artistAudioAssets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {(draft.serviceId === "social_content" ||
              draft.serviceId === "motion_visualizer" ||
              draft.serviceId === "lyric_promo") && (
              <div className="space-y-3">
                <div>
                  <span className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    Target platforms
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PLATFORM_CHOICES.map((plat) => {
                      const active = draft.platforms.includes(plat);
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => toggleStringInList("platforms", plat)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)] font-bold"
                              : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                          }`}
                        >
                          {plat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[var(--bento-text)] mb-1.5">
                    Output aspect ratios
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {OUTPUT_FORMAT_CHOICES.map((fmt) => {
                      const active = draft.outputFormats.includes(fmt);
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => toggleStringInList("outputFormats", fmt)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)] font-bold"
                              : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
                          }`}
                        >
                          {fmt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    {draft.serviceId === "lyric_promo"
                      ? "Lyrics or verse to spotlight (optional)"
                      : "Key song timestamp or visual hook (optional)"}
                  </label>
                  <input
                    type="text"
                    value={draft.hookOrLyricFocus}
                    onChange={(e) => updateDraft({ hookOrLyricFocus: e.target.value })}
                    placeholder={
                      draft.serviceId === "lyric_promo"
                        ? "e.g. 'Neon lights still remember our name' (0:44 – 1:02)"
                        : "e.g. Chorus drop at 0:42 — slow zoom and atmospheric dust"
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>
            )}

            {draft.serviceId === "brand_identity" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Identity scope
                  </label>
                  <select
                    value={draft.identityScope}
                    onChange={(e) => updateDraft({ identityScope: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  >
                    <option value="Complete Visual Direction">Complete Visual Direction</option>
                    <option value="Color Palette & Aesthetic World">Color Palette &amp; Aesthetic World</option>
                    <option value="Typography & Wordmark Pairing">Typography &amp; Wordmark Pairing</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Visual keywords (optional)
                    </label>
                    <input
                      type="text"
                      value={draft.visualKeywords}
                      onChange={(e) => updateDraft({ visualKeywords: e.target.value })}
                      placeholder="e.g. Editorial, intimate, analog grain"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                      Anything to avoid (optional)
                    </label>
                    <input
                      type="text"
                      value={draft.avoidNotes}
                      onChange={(e) => updateDraft({ avoidNotes: e.target.value })}
                      placeholder="e.g. Neon gradients, heavy 3D chrome"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)]"
                    />
                  </div>
                </div>
              </div>
            )}

            {draft.serviceId === "press_epk" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Primary press target
                  </label>
                  <select
                    value={draft.pressObjective}
                    onChange={(e) => updateDraft({ pressObjective: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                  >
                    <option value="Editorial & Playlist Pitch">Editorial &amp; Playlist Pitch</option>
                    <option value="Bookings, Venues & Festivals">Bookings, Venues &amp; Festivals</option>
                    <option value="Partner & Press One-Sheet">Partner &amp; Press One-Sheet</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                    Key milestones, venues, or press quotes to include (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={draft.pressHighlights}
                    onChange={(e) => updateDraft({ pressHighlights: e.target.value })}
                    placeholder="e.g. BBC Introducing play, 120k organic streams on debut EP, headline set in Lagos..."
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)]"
                  />
                </div>
              </div>
            )}

            {draft.serviceId === "custom_request" && (
              <div>
                <label className="block text-xs font-semibold text-[var(--bento-text)] mb-1">
                  Deliverables or dimensions expected (optional)
                </label>
                <input
                  type="text"
                  value={draft.deliverableNotes}
                  onChange={(e) => updateDraft({ deliverableNotes: e.target.value })}
                  placeholder="e.g. 2 printable tour poster sizes + vertical story cutdown"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)]"
                />
              </div>
            )}
          </div>

          {isSignedInRealArtist && (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--bento-text)]">Direction &amp; brief check</p>
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    Preview recommended framing and readiness notes from your workspace profile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleEvaluateDirection}
                  disabled={evaluatingBrief}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-[11px] font-bold text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{evaluatingBrief ? "Checking..." : "Preview direction"}</span>
                </button>
              </div>
              {directionPreview && (
                <div className="pt-2 border-t border-[var(--bento-border)] space-y-1 text-[11px] text-[var(--bento-muted)]">
                  <p className="font-semibold text-[var(--bento-text)]">
                    Framing: {directionPreview.composition.recommended.family.name} ({directionPreview.composition.appliedAspectRatio})
                  </p>
                  <p>{directionPreview.composition.recommended.rationale.join(" ")}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STEP 3: REFERENCES, UPLOADS & TIMELINE */}
      {draft.step === 3 && (
        <div className="space-y-5">
          {/* Timeline */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Target delivery timing
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TIMELINE_OPTIONS.map((opt) => {
                const active = draft.timeline === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateDraft({ timeline: opt.id })}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--accent-border)] bg-[var(--accent-light)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)]"
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--bento-text)]">{opt.label}</div>
                    <div className="text-[11px] text-[var(--bento-muted)]">{opt.detail}</div>
                  </button>
                );
              })}
            </div>
            {draft.timeline === "custom" && (
              <div className="pt-1 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                <input
                  type="date"
                  value={draft.customDeadline}
                  onChange={(e) => updateDraft({ customDeadline: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            )}
          </div>

          {/* Reference Links */}
          <div className="space-y-2 pt-3 border-t border-[var(--bento-border)]">
            <label className="block text-xs font-semibold text-[var(--bento-text)]">
              Reference links (optional)
            </label>
            <p className="text-[11px] text-[var(--bento-muted)]">
              Share moodboards, private track links, Pinterest boards, or Drive folders.
            </p>
            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setUrlError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddReferenceUrl();
                  }
                }}
                placeholder="https://pinterest.com/..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]"
              />
              <button
                type="button"
                onClick={handleAddReferenceUrl}
                className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
              >
                Add link
              </button>
            </div>
            {urlError && <p className="text-[11px] text-red-500">{urlError}</p>}

            {draft.referenceUrls.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {draft.referenceUrls.map((url) => (
                  <div
                    key={url}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <LinkIcon className="w-3.5 h-3.5 text-[var(--accent-pill-text)] shrink-0" />
                      <span className="truncate text-[var(--bento-text)]">{url}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft({
                          referenceUrls: draft.referenceUrls.filter((u) => u !== url),
                        })
                      }
                      aria-label={`Remove ${url}`}
                      className="p-1 text-[var(--bento-muted)] hover:text-red-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Reference File Uploads */}
          <div className="space-y-2 pt-3 border-t border-[var(--bento-border)]">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--bento-text)]">
                Reference files (optional)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-[var(--bento-muted)]">
                {attachments.length}/{BRIEF_ATTACHMENT_LIMITS.maxFiles} files · max 8 MB each
              </span>
            </div>

            {lostFileNamesAfterReload.length > 0 && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                Your brief notes were restored, but browser reload cleared local files ({lostFileNamesAfterReload.join(", ")}). Re-attach them if still needed.
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,audio/*"
              onChange={(e) => void handleFilesSelected(e.target.files)}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] p-4 text-center transition-colors cursor-pointer space-y-1"
            >
              <Upload className="w-4 h-4 mx-auto text-[var(--accent-pill-text)]" />
              <div className="text-xs font-semibold text-[var(--bento-text)]">
                Upload images, audio demos, or PDF moodboards
              </div>
              <div className="text-[11px] text-[var(--bento-muted)]">
                PNG, JPG, WebP, PDF, MP3, WAV, M4A, or FLAC
              </div>
            </button>

            {fileError && <p className="text-[11px] text-red-500">{fileError}</p>}

            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {att.category === "image" ? (
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="w-9 h-9 rounded-lg object-cover border border-[var(--bento-border)] shrink-0"
                        />
                      ) : att.category === "audio" ? (
                        <div className="w-9 h-9 rounded-lg bg-[var(--bento-elevated)] flex items-center justify-center shrink-0">
                          <Music className="w-4 h-4 text-[var(--accent-pill-text)]" />
                        </div>
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-[var(--bento-elevated)] flex items-center justify-center shrink-0">
                          <FileIcon className="w-4 h-4 text-[var(--accent-pill-text)]" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--bento-text)] truncate">{att.name}</p>
                        <p className="text-[10px] font-mono text-[var(--bento-muted)] tabular-nums">
                          {formatBytes(att.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                      }
                      aria-label={`Remove ${att.name}`}
                      className="p-1 text-[var(--bento-muted)] hover:text-red-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 4: REVIEW & SUBMIT */}
      {draft.step === 4 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Review your studio brief</h3>
            <button
              type="button"
              onClick={() => updateDraft({ step: 2 })}
              className="text-xs font-semibold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              Edit details
            </button>
          </div>

          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] divide-y divide-[var(--bento-border)] text-xs">
            <div className="p-3.5 flex items-start justify-between gap-3">
              <span className="text-[var(--bento-muted)] shrink-0">Service</span>
              <span className="font-bold text-[var(--bento-text)] text-right">{activeService.label}</span>
            </div>
            <div className="p-3.5 flex items-start justify-between gap-3">
              <span className="text-[var(--bento-muted)] shrink-0">Project title</span>
              <span className="font-semibold text-[var(--bento-text)] text-right">{draft.title}</span>
            </div>
            {draft.purpose && (
              <div className="p-3.5 flex items-start justify-between gap-3">
                <span className="text-[var(--bento-muted)] shrink-0">Purpose</span>
                <span className="text-[var(--bento-text)] text-right">{draft.purpose}</span>
              </div>
            )}
            <div className="p-3.5 space-y-1">
              <span className="text-[var(--bento-muted)] block">Creative direction</span>
              <p className="text-[var(--bento-text)] whitespace-pre-wrap leading-relaxed">{draft.idea}</p>
            </div>
            <div className="p-3.5 flex items-start justify-between gap-3">
              <span className="text-[var(--bento-muted)] shrink-0">Target timing</span>
              <span className="text-[var(--bento-text)] text-right">
                {draft.timeline === "custom" && draft.customDeadline
                  ? draft.customDeadline
                  : TIMELINE_OPTIONS.find((t) => t.id === draft.timeline)?.label || "Standard"}
              </span>
            </div>
            {(draft.referenceUrls.length > 0 || attachments.length > 0) && (
              <div className="p-3.5 space-y-1">
                <span className="text-[var(--bento-muted)] block">References</span>
                <p className="text-[var(--bento-text)]">
                  {[
                    draft.referenceUrls.length > 0
                      ? `${draft.referenceUrls.length} reference link${draft.referenceUrls.length === 1 ? "" : "s"}`
                      : null,
                    attachments.length > 0
                      ? `${attachments.length} file${attachments.length === 1 ? "" : "s"} attached (${attachments.map((a) => a.name).join(", ")})`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            )}
          </div>

          {lostFileNamesAfterReload.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                Your brief notes were restored, but reloading the browser cleared local file
                {lostFileNamesAfterReload.length === 1 ? "" : "s"} ({lostFileNamesAfterReload.join(", ")}).
              </span>
              <button
                type="button"
                onClick={() => updateDraft({ step: 3 })}
                className="font-bold underline cursor-pointer shrink-0"
              >
                Re-attach files
              </button>
            </div>
          )}

          {/* Auth handoff / Viewer / Demo state guidance */}
          {!user ? (
            <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[var(--bento-text)]">
                  Create an artist account or sign in to submit this brief
                </p>
                <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed">
                  Everything you entered stays saved right here while you sign in, so your brief goes straight to KeedoHub Studio and your Work Desk.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRequireAuth?.("signup")}
                  className="px-4 py-2.5 rounded-xl bg-theme-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap"
                >
                  <span>Create artist account &amp; continue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRequireAuth?.("login")}
                  className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer whitespace-nowrap"
                >
                  Sign in instead
                </button>
              </div>
            </div>
          ) : isDemo ? (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5 text-xs">
              <p className="font-bold text-[var(--bento-text)]">
                Sandbox preview sessions cannot send live studio briefs
              </p>
              <p className="text-[var(--bento-muted)] leading-relaxed">
                Your draft is preserved. Create or sign in with a real artist account to submit briefs to KeedoHub Studio.
              </p>
              {onRequireAuth && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onRequireAuth("signup")}
                    className="px-3.5 py-2 rounded-xl bg-theme-accent text-xs font-bold cursor-pointer"
                  >
                    Create artist account
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequireAuth("login")}
                    className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              )}
            </div>
          ) : !activeWorkspace || activeWorkspace.identityType !== "artist" ? (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-[var(--bento-text)]">
              Switch to an Artist account to submit creative briefs to KeedoHub Studio.
            </div>
          ) : isViewer ? (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-[var(--bento-text)]">
              Your role in {activeWorkspace.name} is read-only. Ask the workspace owner to submit studio briefs.
            </div>
          ) : null}
        </div>
      )}

      {/* Navigation & Submit Footer */}
      <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2.5">
        <div>
          {draft.step > 1 ? (
            <button
              type="button"
              onClick={() => updateDraft({ step: (draft.step - 1) as StudioBriefStep })}
              className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-xs font-semibold text-[var(--bento-text)] hover:border-[var(--accent-border)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Cancel
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-2">
          {draft.step < 4 ? (
            <button
              type="button"
              onClick={() => goToStep((draft.step + 1) as StudioBriefStep)}
              className="px-5 py-2.5 rounded-xl bg-theme-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 shadow-sm whitespace-nowrap"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : isSignedInRealArtist && !isViewer ? (
            <button
              id={mode === "public-modal" ? "brief-submit-btn" : undefined}
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleFinalSubmit()}
              className="px-5 py-2.5 rounded-xl bg-theme-accent text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 disabled:opacity-50 shadow-sm whitespace-nowrap"
            >
              {isSubmitting ? (
                <>
                  <span className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Submitting Brief...</span>
                </>
              ) : (
                <>
                  <span>Submit Studio Brief</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-90" />
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
