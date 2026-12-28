import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Layers,
  Loader2,
  Lock,
  Music,
  Palette,
  Play,
  Radio,
  Repeat,
  Rocket,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { AttentionBeacon } from "./AttentionBeacon";
import { api, getStoredToken } from "../../services/api";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  AudioSectionPreset,
  CampaignDeliverableItem,
  MotionPreset,
  Release,
  ReleaseActivationPackageItem,
  ReleaseCampaignPackage,
} from "../../types";
import { BundlePackThumbnail } from "./BundlePackThumbnail";
import {
  MOTION_STAGE_THEMES,
  MotionStageTheme,
  MotionVectorLoopPreview,
  resolveDefaultDspPlatformsForDeliverable,
  resolveDefaultStageThemeForDeliverable,
} from "./MotionVectorLoopPreview";
import {
  DspPlatformIcon,
  DspPlatformId,
  DSP_PLATFORM_CATALOG,
  STREAMING_DSP_CHOICES,
} from "./DspPlatformLogos";
import { ReleaseActivationDiscoveryCard } from "./ReleaseActivationDiscoveryCard";
import { recordLiveMotionClipBlob } from "../../utils/liveMotionVideoExporter";
import {
  buildSocialShareTargets,
  type DirectSharePlatformId,
  formatPlatformCaptionPack,
  isAfterReleaseDayDeliverable,
  isMotionDeliverableAsset,
  launchDirectSocialComposer,
  organizeHashtagClusters,
  performNativeAssetShare,
  resolveCanonicalReleaseLinks,
  resolveSafeTimezone,
} from "../../utils/releaseOperations";
import {
  DirectionSampleCover,
  ILLUSTRATED_IDENTITY_DIRECTIONS,
  resolveActiveArtistVisualIdentity,
} from "./artworkCatalog";
import { evaluateReleaseCampaignPrerequisites } from "../../utils/releaseCampaignPrerequisites";

function PdfFileIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M6 2.75h8.25L18.75 7.25v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-17.5a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M14 2.75v4.5h4.75"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect x="3" y="12.5" width="14" height="6.5" rx="1.4" fill="#FF1E1E" />
      <text
        x="10"
        y="17.3"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="4.9"
        fontWeight="800"
        fontFamily="system-ui, sans-serif"
      >
        PDF
      </text>
    </svg>
  );
}

function formatSecondsTimecode(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeIsoDateOnly(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function daysBetweenIsoDates(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.max(0, Math.round((toUtc - fromUtc) / 86400000));
}

function formatDropDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function CampaignAssetImage({
  src,
  alt,
  className = "",
  fallbackLabel = "Artwork loading soon",
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(() =>
    src ? "loading" : "error"
  );

  useEffect(() => {
    if (!src) {
      setStatus("error");
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setStatus("loaded");
      return;
    }
    setStatus("loading");
  }, [src]);

  if (!src || status === "error") {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#141418] via-[#18181f] to-[#1f0d12] p-3 text-center">
        <Palette className="w-5 h-5 text-zinc-500" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {status === "loading" && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#141418] animate-pulse flex flex-col items-center justify-center gap-1.5"
        >
          <Loader2 className="w-4 h-4 text-[var(--accent-color)] animate-spin" />
          <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
            Loading…
          </span>
        </div>
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading="eager"
        decoding="async"
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("error")}
        className={`${className} transition-opacity duration-300 ${
          status === "loaded" ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}

function PrepWatermarkOverlay({
  unlockDate,
}: {
  unlockDate?: string | null;
}) {
  const dateLabel = unlockDate
    ? formatDropDate(unlockDate).replace(/,\s*\d{4}$/, "")
    : "Tomorrow";
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-20 overflow-hidden flex items-center justify-center"
    >
      <span className="-rotate-24 font-mono text-[11px] sm:text-xs font-bold uppercase tracking-[0.26em] text-white/25 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] whitespace-nowrap">
        PREP PREVIEW
      </span>
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-black/75 px-2.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-200 whitespace-nowrap shadow-sm">
        <Lock className="w-2.5 h-2.5 shrink-0 text-amber-300" />
        <span>Unlocks {dateLabel}</span>
      </div>
    </div>
  );
}

export function ReleaseCampaignKitPanel({
  workspaceId,
  release,
  resolvedCoverUrl,
  trackCount,
  onRequestFixAssets,
  onRequestEditStoryAndLinks,
  onNotify,
  onUpdated,
}: {
  workspaceId: string;
  release: Release;
  resolvedCoverUrl?: string | null;
  trackCount?: number;
  onRequestFixAssets?: () => void;
  onRequestEditStoryAndLinks?: () => void;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onUpdated?: () => Promise<void> | void;
}) {
  const { artistDNA } = useWorkspace();
  const prereqCheck = useMemo(
    () =>
      evaluateReleaseCampaignPrerequisites(release, {
        resolvedCoverUrl,
        trackCount,
      }),
    [release, resolvedCoverUrl, trackCount]
  );
  const [pkg, setPkg] = useState<ReleaseCampaignPackage | null>(
    release.campaignPackage || null
  );
  const [activationState, setActivationState] = useState<{
    isActivated: boolean;
    reason?: string;
    statusLabel?: string;
    packages: ReleaseActivationPackageItem[];
    inferredPackageKey: "single" | "two_track" | "ep" | "album";
    distributionNote?: string;
  } | null>(null);
  const [loading, setLoading] = useState(() => !release.campaignPackage);
  const [requesting, setRequesting] = useState(false);
  const [upgradingVisuals, setUpgradingVisuals] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [prepSecondsRemaining, setPrepSecondsRemaining] = useState(20);
  const autoSetupAttempted = useRef(false);
  const autoUpgradeAttempted = useRef(false);
  const callbacksRef = useRef({ onNotify, onUpdated });
  callbacksRef.current = { onNotify, onUpdated };
  const [stageFilter, setStageFilter] = useState<
    "pre_release" | "launch" | "streaming_motion" | "post_release"
  >("pre_release");
  const [activeSuite, setActiveSuite] = useState<"rollout" | "promo_pack">("rollout");
  const [showPostedHistory, setShowPostedHistory] = useState(false);
  const [selectedVariantByKey, setSelectedVariantByKey] = useState<Record<string, string>>({});
  const [captionPlatformByKey, setCaptionPlatformByKey] = useState<Record<string, string>>({});
  const [scheduleTimezone, setScheduleTimezone] = useState<string>(() =>
    resolveSafeTimezone(artistDNA?.timezone)
  );
  const [sharingKey, setSharingKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [exportedKeys, setExportedKeys] = useState<Record<string, boolean>>({});
  const [previewItem, setPreviewItem] = useState<CampaignDeliverableItem | null>(null);
  const [promoModalPost, setPromoModalPost] = useState<any | null>(null);
  const [actionError, setActionError] = useState<{
    message: string;
    retry?: () => void;
  } | null>(null);
  const [lastUnlockedKey, setLastUnlockedKey] = useState<string | null>(null);
  const [lastCompletedInModalKey, setLastCompletedInModalKey] = useState<string | null>(null);
  const [variantBlobUrls, setVariantBlobUrls] = useState<Record<string, string>>({});
  const variantBlobUrlsRef = useRef<Record<string, string>>({});
  variantBlobUrlsRef.current = variantBlobUrls;
  const [loadingVariant, setLoadingVariant] = useState(false);
  const [prepPreviewErrorKey, setPrepPreviewErrorKey] = useState<string | null>(null);
  const [textOverridesByKey, setTextOverridesByKey] = useState<
    Record<
      string,
      {
        headline?: string;
        releaseDate?: string;
        cta?: string;
        headlinePosition?: "top" | "center" | "bottom";
        headlineAlign?: "left" | "center" | "right";
        headlineScale?: "sm" | "md" | "lg";
        showCustomPlacement?: boolean;
      }
    >
  >({});
  const [exportingZip, setExportingZip] = useState(false);
  const [showUnlockOverlay, setShowUnlockOverlay] = useState(false);
  const [postedCelebration, setPostedCelebration] = useState<{
    postedKey: string;
    postedTitle: string;
    postedStepIndex: number;
    totalSteps: number;
    postedCount: number;
    nextKey: string | null;
    nextTitle: string | null;
    completedAll: boolean;
    dailyCapReached: boolean;
    nextPostEligibleDate: string | null;
    dailyLimit: number;
    postedTodayCount: number;
  } | null>(null);
  const unlockCheckedKeyRef = useRef<string | null>(null);

  // Audio hook preview & motion trim state for motion deliverables
  const [hookSection, setHookSection] = useState<AudioSectionPreset>("chorus");
  const [hookStartSec, setHookStartSec] = useState<number>(0);
  const [hookDurationSec, setHookDurationSec] = useState<number>(8);
  const [hookMotionPreset, setHookMotionPreset] = useState<MotionPreset>("slow_push");
  const [hookAudioUrl, setHookAudioUrl] = useState<string | null>(null);
  const [hookTrackDuration, setHookTrackDuration] = useState<number>(0);
  const [isPlayingHook, setIsPlayingHook] = useState(false);
  const [isLoadingHookAudio, setIsLoadingHookAudio] = useState(false);
  const [hookCurrentSec, setHookCurrentSec] = useState<number>(0);
  const [renderingMotion, setRenderingMotion] = useState(false);
  const [motionStageByKey, setMotionStageByKey] = useState<Record<string, MotionStageTheme>>({});
  const [globalStageThemeOverride, setGlobalStageThemeOverride] = useState<MotionStageTheme | null>(null);
  const [motionDspsByKey, setMotionDspsByKey] = useState<Record<string, DspPlatformId[]>>({});
  const [showDspOverlayByKey, setShowDspOverlayByKey] = useState<Record<string, boolean>>({});
  const [previewStageModeByKey, setPreviewStageModeByKey] = useState<Record<string, "stage" | "mp4">>({});
  const [recordingLiveWebm, setRecordingLiveWebm] = useState(false);
  const [recordingProgressPct, setRecordingProgressPct] = useState(0);
  const hookAudioRef = useRef<HTMLAudioElement | null>(null);
  const hookStartRef = useRef<number>(0);
  const hookDurationRef = useRef<number>(8);
  hookStartRef.current = hookStartSec;
  hookDurationRef.current = hookDurationSec;

  const primaryAudioAssetId = useMemo(() => {
    const tracks = Array.isArray(release.tracks) ? release.tracks : [];
    const trackAsset = tracks.find((t: any) => t?.audioAssetId || t?.assetId);
    return (
      (trackAsset as any)?.audioAssetId ||
      (trackAsset as any)?.assetId ||
      release.masterAudioAssetId ||
      release.audioAssetId ||
      ""
    );
  }, [release]);

  const primaryTrackDurationHint = useMemo(() => {
    const tracks = Array.isArray(release.tracks) ? release.tracks : [];
    const first = tracks[0] as any;
    const dur = Number(first?.durationSeconds || (release as any)?.durationSeconds || 0);
    return Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0;
  }, [release]);

  const isMotionDeliverableItem = useCallback(
    (item: CampaignDeliverableItem | null) => isMotionDeliverableAsset(item),
    []
  );

  const isStreamingMotionShowcaseItem = useCallback(
    (item: CampaignDeliverableItem | null) =>
      Boolean(
        item &&
          (isMotionDeliverableAsset(item) ||
            item.key === "youtube_visualizer_thumb" ||
            item.key === "streaming_canvas_banners")
      ),
    []
  );

  const resolveStageThemeForItem = useCallback(
    (item: CampaignDeliverableItem): MotionStageTheme =>
      motionStageByKey[item.key] ||
      globalStageThemeOverride ||
      resolveDefaultStageThemeForDeliverable(item.key),
    [motionStageByKey, globalStageThemeOverride]
  );

  const resolveDspsForItem = useCallback(
    (item: CampaignDeliverableItem): DspPlatformId[] =>
      motionDspsByKey[item.key] || resolveDefaultDspPlatformsForDeliverable(item.key),
    [motionDspsByKey]
  );

  const stopHookAudio = useCallback(() => {
    if (hookAudioRef.current) {
      try {
        hookAudioRef.current.pause();
      } catch {
        /* ignore */
      }
    }
    setIsPlayingHook(false);
  }, []);

  const activeVisualIdentity = useMemo(
    () => resolveActiveArtistVisualIdentity(artistDNA as any),
    [artistDNA]
  );

  const syncedDirectionItem = useMemo(() => {
    const dirId =
      pkg?.contextBrief?.visualIdentityDirectionId || activeVisualIdentity.directionId;
    if (!dirId) return activeVisualIdentity.styleItem;
    return (
      ILLUSTRATED_IDENTITY_DIRECTIONS.find((d) => d.id === dirId) ||
      activeVisualIdentity.styleItem
    );
  }, [pkg?.contextBrief?.visualIdentityDirectionId, activeVisualIdentity]);

  const syncedPaletteList = useMemo(() => {
    const ctxPal = pkg?.contextBrief?.visualIdentityPalette;
    if (ctxPal && ctxPal.primary && activeVisualIdentity.source === "default") {
      return [ctxPal.primary, ctxPal.secondary, ctxPal.accent, ctxPal.canvas, ctxPal.ink].filter(Boolean);
    }
    if (activeVisualIdentity.source !== "default") {
      const p = activeVisualIdentity.palette;
      return [p.primary, p.secondary, p.accent, p.canvas, p.ink];
    }
    if (ctxPal && ctxPal.primary) {
      return [ctxPal.primary, ctxPal.secondary, ctxPal.accent, ctxPal.canvas, ctxPal.ink].filter(Boolean);
    }
    return Array.isArray(pkg?.contextBrief?.visualPalette)
      ? pkg.contextBrief.visualPalette.filter(Boolean).slice(0, 5)
      : [];
  }, [pkg?.contextBrief?.visualIdentityPalette, pkg?.contextBrief?.visualPalette, activeVisualIdentity]);

  const isVisualIdentityOutOfSync = useMemo(() => {
    if (!pkg || activeVisualIdentity.source === "default") return false;
    const ctx = pkg.contextBrief;
    if (!ctx) return true;
    const pkgDirId = ctx.visualIdentityDirectionId || "";
    const activeDirId = activeVisualIdentity.directionId || "";
    if (activeDirId && pkgDirId !== activeDirId) return true;
    if (
      activeVisualIdentity.source === "approved" &&
      ctx.visualIdentitySource !== "approved" &&
      !ctx.creativeIdentityVersionId
    ) {
      return true;
    }
    const pkgAccent = String(
      ctx.visualIdentityPalette?.accent || ctx.visualPalette?.[2] || ""
    )
      .trim()
      .toUpperCase();
    const pkgPrimary = String(
      ctx.visualIdentityPalette?.primary || ctx.visualPalette?.[0] || ""
    )
      .trim()
      .toUpperCase();
    if (pkgAccent && pkgAccent !== activeVisualIdentity.palette.accent) return true;
    if (pkgPrimary && pkgPrimary !== activeVisualIdentity.palette.primary) return true;
    return false;
  }, [pkg, activeVisualIdentity]);

  const dnaAccentHex = useMemo(() => {
    const raw =
      (activeVisualIdentity.source !== "default"
        ? activeVisualIdentity.palette.accent
        : "") ||
      pkg?.contextBrief?.visualIdentityPalette?.accent ||
      pkg?.contextBrief?.visualPalette?.[2] ||
      "#FF1E1E";
    return typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.trim())
      ? raw.trim().toUpperCase()
      : "#FF1E1E";
  }, [activeVisualIdentity, pkg?.contextBrief?.visualIdentityPalette, pkg?.contextBrief?.visualPalette]);

  const isLockedPlatformFormat = useCallback(
    (
      item: CampaignDeliverableItem,
      variant?: { aspectRatio?: string; width?: number; height?: number } | null
    ): boolean => {
      if (!variant || isMotionDeliverableItem(item)) return false;
      const ratio = String(variant.aspectRatio || "").trim();
      const w = Number(variant.width || 0);
      const h = Number(variant.height || 0);
      return (
        ratio === "4:5" ||
        ratio === "9:16" ||
        (w === 1080 && h === 1350) ||
        (w === 1080 && h === 1920)
      );
    },
    [isMotionDeliverableItem]
  );

  const resolveActiveVariant = useCallback(
    (item: CampaignDeliverableItem, selectedId?: string) => {
      const variants = Array.isArray(item.platformVariants) ? item.platformVariants : [];
      if (variants.length === 0) return undefined;
      const candidate = variants.find((v) => v.id === selectedId);
      if (candidate && !isLockedPlatformFormat(item, candidate)) return candidate;
      return variants.find((v) => !isLockedPlatformFormat(item, v)) || variants[0];
    },
    [isLockedPlatformFormat]
  );

  const activeOverridesForItem = useCallback(
    (key: string) => {
      const targetItem = pkg?.deliverables?.find((d) => d.key === key) || null;
      const hideReleaseDate = isAfterReleaseDayDeliverable(targetItem);
      const txt = textOverridesByKey[key] || {};
      return {
        themeMode: undefined,
        accentColor: undefined,
        headline: txt.headline?.trim() || undefined,
        releaseDate: hideReleaseDate ? undefined : txt.releaseDate?.trim() || undefined,
        cta: txt.cta?.trim() || undefined,
      };
    },
    [pkg?.deliverables, textOverridesByKey]
  );

  const buildPreviewCacheKey = useCallback(
    (item: CampaignDeliverableItem, variantId?: string) => {
      const ov = activeOverridesForItem(item.key);
      const variants = Array.isArray(item.platformVariants) ? item.platformVariants : [];
      const wm =
        item.sequenceState === "locked" ||
        (item.sequenceState === "unlocked" && Boolean(item.dailyPaceLocked));
      return JSON.stringify({
        key: item.key,
        v: variantId || variants[0]?.id || "master",
        wm,
        t: ov.themeMode || "dna",
        a: ov.accentColor || "",
        h: ov.headline || "",
        d: ov.releaseDate || "",
        c: ov.cta || "",
      });
    },
    [activeOverridesForItem]
  );

  useEffect(() => {
    return () => {
      if (hookAudioRef.current) {
        try {
          hookAudioRef.current.pause();
        } catch {
          /* ignore */
        }
        hookAudioRef.current = null;
      }
      Object.values(variantBlobUrlsRef.current).forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          /* ignore */
        }
      });
    };
  }, []);

  // Sync audio hook trim controls & preload track metadata when previewing a motion deliverable
  useEffect(() => {
    stopHookAudio();
    if (!previewItem || !isMotionDeliverableItem(previewItem)) {
      return;
    }
    const initStart =
      typeof previewItem.audioStartSeconds === "number" && Number.isFinite(previewItem.audioStartSeconds)
        ? Math.max(0, Math.round(previewItem.audioStartSeconds))
        : 0;
    const initDur =
      typeof previewItem.videoDurationSeconds === "number" && Number.isFinite(previewItem.videoDurationSeconds)
        ? Math.max(4, Math.min(15, Math.round(previewItem.videoDurationSeconds)))
        : typeof previewItem.storyboard?.durationSeconds === "number"
        ? Math.max(4, Math.min(15, Math.round(previewItem.storyboard.durationSeconds)))
        : 8;
    setHookSection(previewItem.audioSection || "chorus");
    setHookStartSec(initStart);
    setHookCurrentSec(initStart);
    setHookDurationSec(initDur);
    setHookMotionPreset(previewItem.motionPreset || "slow_push");

    if (!primaryAudioAssetId) {
      setHookAudioUrl(null);
      setHookTrackDuration(primaryTrackDurationHint);
      return;
    }

    let cancelled = false;
    setIsLoadingHookAudio(true);
    api.releases
      .getMasterAudioStreamUrl(workspaceId, primaryAudioAssetId)
      .then((res) => {
        if (cancelled) return;
        setHookAudioUrl(res.streamUrl);
        if (hookAudioRef.current) {
          try {
            hookAudioRef.current.pause();
          } catch {
            /* ignore */
          }
        }
        const audio = new Audio(res.streamUrl);
        audio.preload = "metadata";
        audio.onloadedmetadata = () => {
          if (cancelled) return;
          const dur = Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0;
          if (dur > 0) setHookTrackDuration(dur);
        };
        audio.ontimeupdate = () => {
          if (cancelled) return;
          setHookCurrentSec(audio.currentTime);
          const sliceEnd = hookStartRef.current + hookDurationRef.current;
          if (audio.currentTime >= sliceEnd) {
            audio.pause();
            audio.currentTime = hookStartRef.current;
            setIsPlayingHook(false);
            setHookCurrentSec(hookStartRef.current);
          }
        };
        audio.onended = () => {
          if (cancelled) return;
          setIsPlayingHook(false);
          setHookCurrentSec(hookStartRef.current);
        };
        hookAudioRef.current = audio;
      })
      .catch(() => {
        if (!cancelled) {
          setHookAudioUrl(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingHookAudio(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    previewItem?.key,
    workspaceId,
    primaryAudioAssetId,
    primaryTrackDurationHint,
    isMotionDeliverableItem,
    stopHookAudio,
  ]);

  const handleSelectHookPreset = (preset: AudioSectionPreset) => {
    setHookSection(preset);
    if (preset === "custom") return;
    const totalDur = hookTrackDuration || primaryTrackDurationHint || 180;
    const maxStart = Math.max(0, totalDur - hookDurationSec);
    const ratioByPreset: Record<Exclude<AudioSectionPreset, "custom">, number> = {
      intro: 0,
      verse: 0.18,
      pre_chorus: 0.32,
      chorus: 0.42,
      drop: 0.52,
      bridge: 0.68,
      outro: 0.85,
    };
    const nextStart =
      preset === "outro"
        ? Math.max(0, totalDur - hookDurationSec - 2)
        : Math.min(maxStart, Math.round(totalDur * ratioByPreset[preset]));
    setHookStartSec(nextStart);
    setHookCurrentSec(nextStart);
    if (hookAudioRef.current && isPlayingHook) {
      hookAudioRef.current.currentTime = nextStart;
    }
  };

  const handleToggleHookPlayback = async () => {
    if (isPlayingHook) {
      stopHookAudio();
      return;
    }
    if (!primaryAudioAssetId) {
      onNotify("Attach Master Audio (or load Demo Sample MP3) in Release Details first.", "info");
      return;
    }
    try {
      let audio = hookAudioRef.current;
      if (!audio || !hookAudioUrl) {
        setIsLoadingHookAudio(true);
        const res = await api.releases.getMasterAudioStreamUrl(workspaceId, primaryAudioAssetId);
        setHookAudioUrl(res.streamUrl);
        audio = new Audio(res.streamUrl);
        audio.onloadedmetadata = () => {
          const dur = Number.isFinite(audio!.duration) ? Math.floor(audio!.duration) : 0;
          if (dur > 0) setHookTrackDuration(dur);
        };
        audio.ontimeupdate = () => {
          setHookCurrentSec(audio!.currentTime);
          const sliceEnd = hookStartRef.current + hookDurationRef.current;
          if (audio!.currentTime >= sliceEnd) {
            audio!.pause();
            audio!.currentTime = hookStartRef.current;
            setIsPlayingHook(false);
            setHookCurrentSec(hookStartRef.current);
          }
        };
        audio.onended = () => {
          setIsPlayingHook(false);
          setHookCurrentSec(hookStartRef.current);
        };
        hookAudioRef.current = audio;
      }
      audio.currentTime = Math.max(0, hookStartSec);
      setHookCurrentSec(Math.max(0, hookStartSec));
      await audio.play();
      setIsPlayingHook(true);
    } catch (err: any) {
      stopHookAudio();
      onNotify(err?.message || "Unable to preview release audio hook.", "error");
    } finally {
      setIsLoadingHookAudio(false);
    }
  };

  const handleRenderMotionMp4 = async (item: CampaignDeliverableItem) => {
    if (renderingMotion) return;
    stopHookAudio();
    setRenderingMotion(true);
    try {
      const itemVariants = Array.isArray(item.platformVariants) ? item.platformVariants : [];
      const selectedVarId =
        selectedVariantByKey[item.key] || itemVariants[0]?.id;
      const res = await api.releases.renderCampaignDeliverableMotion(
        workspaceId,
        release.id,
        item.key,
        {
          audioSection: hookSection,
          startSeconds: hookStartSec,
          durationSeconds: hookDurationSec,
          motionPreset: hookMotionPreset,
          showWaveform: true,
          variantId: selectedVarId,
          overrides: activeOverridesForItem(item.key),
        }
      );
      setPkg(res.campaignPackage);
      setPreviewItem(res.deliverable);
      onNotify(
        `Rendered ${hookDurationSec}s Motion MP4 starting at ${formatSecondsTimecode(hookStartSec)}.`,
        "success"
      );
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Could not render Motion MP4.", "error");
    } finally {
      setRenderingMotion(false);
    }
  };

  const handleRecordLiveStageClip = async (item: CampaignDeliverableItem) => {
    if (recordingLiveWebm) return;
    const isSeqLockedItem = item.sequenceState === "locked";
    const isPrepLockedItem = item.sequenceState === "unlocked" && Boolean(item.dailyPaceLocked);
    if (isSeqLockedItem || isPrepLockedItem) {
      const unlockStr = item.nextPostEligibleDate
        ? formatDropDate(item.nextPostEligibleDate)
        : "tomorrow";
      onNotify(
        isSeqLockedItem
          ? `Complete "${item.prerequisiteDeliverableTitle || "the previous step"}" before exporting video.`
          : `Ready to prep only — video clip exports unlock on ${unlockStr}.`,
        "info"
      );
      return;
    }
    setRecordingLiveWebm(true);
    setRecordingProgressPct(0);
    try {
      const activeVar = resolveActiveVariant(item, selectedVariantByKey[item.key]);
      const ov = activeOverridesForItem(item.key);
      const { blob, extension } = await recordLiveMotionClipBlob({
        coverUrl: release.coverUrl || item.visualPreviewUrl,
        releaseTitle: ov.headline || release.title || item.title,
        artistName: release.artistName || "Artist",
        ctaLabel: ov.cta || item.cta || "Stream Now",
        stageTheme: resolveStageThemeForItem(item),
        dspPlatforms: resolveDspsForItem(item),
        showDspLockup: showDspOverlayByKey[item.key] !== false,
        aspectRatio: activeVar?.aspectRatio || item.primaryDimensions?.aspectRatio || "9:16",
        durationSeconds: Math.min(10, hookDurationSec || 8),
        accentColor: dnaAccentHex,
        onProgress: (pct) => setRecordingProgressPct(pct),
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `${(release.title || "release")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}-${item.key}-motion.${extension}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      setExportedKeys((prev) => ({ ...prev, [item.key]: true }));
      onNotify("Exported live animated motion clip (.webm).", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to record live motion clip.", "error");
    } finally {
      setRecordingLiveWebm(false);
      setRecordingProgressPct(0);
    }
  };

  useEffect(() => {
    if (artistDNA?.timezone) {
      setScheduleTimezone(resolveSafeTimezone(artistDNA.timezone));
    }
  }, [artistDNA?.timezone]);

  // Dynamically load customized PNG previews (format + theme + accent + headline/date/CTA) with light debounce
  useEffect(() => {
    if (!previewItem) return;
    const previewVariants = Array.isArray(previewItem.platformVariants)
      ? previewItem.platformVariants
      : [];
    const selectedVar = resolveActiveVariant(previewItem, selectedVariantByKey[previewItem.key]);
    const selectedId = selectedVar?.id;
    const ov = activeOverridesForItem(previewItem.key);
    const hasCustomOverrides = Boolean(ov.headline || ov.releaseDate || ov.cta);
    const isDefaultVariant = !selectedId || selectedId === previewVariants[0]?.id;
    const isPrepPreview =
      previewItem.sequenceState === "unlocked" && Boolean(previewItem.dailyPaceLocked);
    if (isDefaultVariant && !hasCustomOverrides && !isPrepPreview) {
      setLoadingVariant(false);
      return;
    }

    const cacheKey = buildPreviewCacheKey(previewItem, selectedId);
    if (variantBlobUrlsRef.current[cacheKey]) {
      setLoadingVariant(false);
      return;
    }

    let cancelled = false;
    setLoadingVariant(true);
    setPrepPreviewErrorKey((prev) => (prev === cacheKey ? null : prev));
    const delayMs = isPrepPreview && !hasCustomOverrides ? 0 : 240;
    const timer = window.setTimeout(async () => {
      try {
        const token = getStoredToken();
        const url = api.releases.getCampaignExportUrl(
          workspaceId,
          release.id,
          previewItem.key,
          "png",
          selectedId,
          { ...ov, preview: true }
        );
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok && !cancelled) {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          setVariantBlobUrls((prev) => ({ ...prev, [cacheKey]: objUrl }));
        } else if (!cancelled && isPrepPreview) {
          setPrepPreviewErrorKey(cacheKey);
        }
      } catch {
        if (!cancelled && isPrepPreview) {
          setPrepPreviewErrorKey(cacheKey);
        }
      } finally {
        if (!cancelled) setLoadingVariant(false);
      }
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    previewItem,
    selectedVariantByKey,
    workspaceId,
    release.id,
    activeOverridesForItem,
    buildPreviewCacheKey,
    resolveActiveVariant,
  ]);

  const isCoverPending =
    !release.coverUrl &&
    !release.coverAssetId &&
    release.coverStatus !== "approved" &&
    release.coverStatus !== "delivered";

  const isPreparingKit = !pkg && (loading || requesting) && !setupError && !isCoverPending;

  useEffect(() => {
    if (!isPreparingKit) {
      setPrepSecondsRemaining(20);
      return;
    }
    setPrepSecondsRemaining(requesting ? 18 : 12);
    const id = window.setInterval(() => {
      setPrepSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPreparingKit, requesting]);

  const loadCampaignKit = useCallback(async () => {
    setLoading((prev) => (pkg ? false : true));
    try {
      const res = await api.releases.getCampaignKit(workspaceId, release.id);
      const existingPackage = res.campaignPackage || null;
      const unlockedFlag = res.isActivated !== false;
      setActivationState({
        isActivated: unlockedFlag,
        reason: res.activationAccess?.reason,
        statusLabel: res.activationAccess?.statusLabel,
        packages: res.activationCatalog || [],
        inferredPackageKey: res.inferredPackageKey || "single",
        distributionNote: res.distributionNote,
      });
      setPkg(existingPackage);

      // When a real release campaign is locked, pause here for Discovery & Activation (no auto-generation or auto-upgrade)
      if (!unlockedFlag) {
        return;
      }

      const isStaleVersion = Boolean(
        existingPackage &&
          (res.needsVisualUpgrade ||
            (res.templateLibraryVersion &&
              existingPackage.templateLibraryVersion !== res.templateLibraryVersion))
      );

      if (
        isStaleVersion &&
        prereqCheck.ready &&
        !autoUpgradeAttempted.current &&
        release.status !== "cancelled" &&
        !release.archived
      ) {
        autoUpgradeAttempted.current = true;
        setUpgradingVisuals(true);
        try {
          const refreshed = await api.releases.requestCampaignKit(workspaceId, release.id, {
            forceRegenerate: true,
          });
          setPkg(refreshed.campaignPackage);
          setVariantBlobUrls({});
          callbacksRef.current.onNotify(
            "Updated all campaign cards with the latest studio art direction.",
            "success"
          );
          await callbacksRef.current.onUpdated?.();
        } catch (error: any) {
          callbacksRef.current.onNotify(
            error?.message || "Could not auto-refresh card designs right now.",
            "error"
          );
        } finally {
          setUpgradingVisuals(false);
        }
        return;
      }

      if (
        !existingPackage &&
        prereqCheck.ready &&
        !isCoverPending &&
        !autoSetupAttempted.current &&
        release.status !== "cancelled" &&
        !release.archived
      ) {
        autoSetupAttempted.current = true;
        setRequesting(true);
        setSetupError(null);
        try {
          const generated = await api.releases.requestCampaignKit(workspaceId, release.id);
          setPkg(generated.campaignPackage);
          // Only show a toast if still awaiting review; unlocked kits display the single Campaign Kit Unlocked modal.
          if (!generated.campaignPackage?.delivered) {
            callbacksRef.current.onNotify(
              "Your release campaign kit is being prepared and queued for Founder review.",
              "info"
            );
          }
          await callbacksRef.current.onUpdated?.();
        } catch (error: any) {
          setSetupError(error?.message || "Campaign setup could not be completed.");
          callbacksRef.current.onNotify(error?.message || "Campaign setup could not be completed.", "error");
        } finally {
          setRequesting(false);
        }
      }
    } catch (error: any) {
      setSetupError(error?.message || "Campaign setup could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, release.id, release.status, release.archived, isCoverPending, prereqCheck.ready]);

  useEffect(() => {
    void loadCampaignKit();
  }, [loadCampaignKit]);

  const handleRequestKit = async (opts?: { forceRegenerate?: boolean; remixSeed?: number }) => {
    setRequesting(true);
    setUpgradingVisuals(Boolean(opts?.forceRegenerate && pkg));
    setSetupError(null);
    setActionError(null);
    try {
      const res = await api.releases.requestCampaignKit(workspaceId, release.id, opts);
      setPkg(res.campaignPackage);
      setVariantBlobUrls({});
      if (opts?.remixSeed) {
        onNotify("Remixed your campaign visuals with a fresh aesthetic variation.", "success");
      } else if (opts?.forceRegenerate) {
        onNotify("Refreshed all card designs with the latest studio renderer.", "success");
      } else if (!res.campaignPackage?.delivered) {
        onNotify("Your campaign kit is queued for Founder review and delivery.", "info");
      }
      await onUpdated?.();
    } catch (err: any) {
      const msg = err?.message || "Unable to prepare this release campaign kit.";
      setSetupError(msg);
      if (pkg) {
        setActionError({
          message: msg,
          retry: () => void handleRequestKit(opts),
        });
      }
      onNotify(msg, "error");
    } finally {
      setRequesting(false);
      setUpgradingVisuals(false);
    }
  };

  const handleCopy = async (text: string, label: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      onNotify(`${label} copied.`, "success");
    } catch {
      onNotify("Copy unavailable in browser context.", "error");
    }
  };

  const fetchAssetFile = async (
    exportUrl: string,
    filename: string,
    fallbackMime: string
  ): Promise<File | null> => {
    try {
      const token = getStoredToken();
      const res = await fetch(exportUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return null;
      return new File([blob], filename, { type: blob.type || fallbackMime });
    } catch {
      return null;
    }
  };

  const handleShare = async (
    item: CampaignDeliverableItem,
    overrideCaption?: string,
    variantId?: string
  ) => {
    const isSeqLockedItem = item.sequenceState === "locked";
    const isPrepLockedItem = item.sequenceState === "unlocked" && Boolean(item.dailyPaceLocked);
    if (isSeqLockedItem || isPrepLockedItem) {
      const unlockStr = item.nextPostEligibleDate
        ? formatDropDate(item.nextPostEligibleDate)
        : "tomorrow";
      onNotify(
        isSeqLockedItem
          ? `Complete "${item.prerequisiteDeliverableTitle || "the previous step"}" before sharing.`
          : `Ready to prep only — sharing is locked until ${unlockStr}.`,
        "info"
      );
      return;
    }
    const activeCaption = overrideCaption || item.caption;
    const canonicalLinks = resolveCanonicalReleaseLinks(release, item.stage);
    const resolvedLink = /^https?:\/\//i.test(item.smartLinkUrl || "")
      ? item.smartLinkUrl
      : /^https?:\/\//i.test(canonicalLinks.activeLinkForStage || "")
      ? canonicalLinks.activeLinkForStage
      : typeof window !== "undefined" && canonicalLinks.publicHubPath
      ? `${window.location.origin}${canonicalLinks.publicHubPath}`
      : item.smartLinkUrl || "";
    const shareText = `${activeCaption}${
      item.hashtags?.length && !activeCaption.includes(item.hashtags[0])
        ? `\n\n${item.hashtags.join(" ")}`
        : ""
    }${resolvedLink && !activeCaption.includes(resolvedLink) ? `\n${resolvedLink}` : ""}`.trim();

    setSharingKey(item.key);
    try {
      const isMotion = isMotionDeliverableAsset(item);
      const hasMp4 = item.videoStatus === "rendered_mp4";

      if (isMotion && !hasMp4) {
        const outcome = await performNativeAssetShare({
          title: `${release.title} — ${item.title}`,
          text: shareText,
          url: /^https?:\/\//i.test(resolvedLink) ? resolvedLink : undefined,
        });
        if (outcome.cancelled) return;
        await handleCopy(
          shareText,
          "Caption copied — render Motion MP4 to attach video",
          `share_${item.key}`
        );
        return;
      }

      const fmt = hasMp4 ? "mp4" : "png";
      const mime = hasMp4 ? "video/mp4" : "image/png";
      const exportUrl = api.releases.getCampaignExportUrl(
        workspaceId,
        release.id,
        item.key,
        fmt,
        variantId,
        fmt === "png" ? activeOverridesForItem(item.key) : undefined
      );
      const file = await fetchAssetFile(
        exportUrl,
        `${release.title.replace(/[^a-z0-9]+/gi, "_")}_${item.key}.${fmt}`,
        mime
      );

      const outcome = await performNativeAssetShare({
        title: `${release.title} — ${item.title}`,
        text: shareText,
        url: /^https?:\/\//i.test(resolvedLink) ? resolvedLink : undefined,
        file,
      });

      if (outcome.cancelled) return;
      if (outcome.method === "native_file") {
        onNotify("Opened share sheet with media and caption.", "success");
        return;
      }
      if (outcome.method === "native_text") {
        await handleCopy(shareText, "Caption & hashtags", `share_${item.key}`);
        return;
      }
      // Browser fallback: copy caption pack + trigger asset download
      await handleCopy(shareText, "Share pack (caption + hashtags + link)", `share_${item.key}`);
      await handleDownloadExport(item, fmt, variantId);
    } finally {
      setSharingKey(null);
    }
  };

  const handleStatusChange = async (
    key: string,
    artistStatus: "not_started" | "in_progress" | "posted"
  ) => {
    setUpdatingKey(key);
    setActionError(null);
    try {
      const res = await api.releases.updateCampaignProgress(workspaceId, release.id, key, {
        artistStatus,
      });
      const updatedPkg = res.campaignPackage;
      setPkg(updatedPkg);
      const updatedDeliverables = Array.isArray(updatedPkg?.deliverables)
        ? updatedPkg.deliverables
        : [];
      setPreviewItem((prev) => {
        if (!prev || prev.key !== key) return prev;
        const refreshed = updatedDeliverables.find((d) => d.key === key);
        return refreshed || prev;
      });
      if (artistStatus === "posted") {
        const postedItem = updatedDeliverables.find((d) => d.key === key);
        const seq = updatedPkg?.sequentialProgress;
        const nextKey = seq?.currentDeliverableKey || null;
        const nextTitle = seq?.currentDeliverableTitle || null;
        const totalSteps = seq?.total || updatedDeliverables.length;
        const postedCountNext =
          typeof seq?.postedCount === "number"
            ? seq.postedCount
            : updatedDeliverables.filter((d) => d.artistStatus === "posted").length;
        const postedStepIndex =
          typeof postedItem?.sequenceIndex === "number"
            ? postedItem.sequenceIndex
            : postedCountNext;
        setLastUnlockedKey(nextKey);
        if (previewItem?.key === key) {
          setLastCompletedInModalKey(key);
        }
        // Auto-advance stage tab when the current stage has no remaining unlocked step
        const currentStageHasMore = updatedDeliverables.some(
          (d) =>
            d.artistStatus !== "posted" &&
            matchesStage(d, stageFilter) &&
            d.sequenceState === "unlocked"
        );
        if (nextKey && !currentStageHasMore) {
          const nextItem = updatedDeliverables.find((d) => d.key === nextKey);
          if (nextItem) {
            const targetStage = findStageForDeliverable(nextItem);
            if (targetStage && targetStage !== stageFilter) {
              setStageFilter(targetStage);
            }
          }
        }
        // Show sharp, persistent, manually-dismissible confirmation modal (no auto-dismiss)
        setPostedCelebration({
          postedKey: key,
          postedTitle: postedItem?.title || "Campaign Deliverable",
          postedStepIndex,
          totalSteps,
          postedCount: postedCountNext,
          nextKey,
          nextTitle,
          completedAll: Boolean(seq?.completedAll) || !nextKey,
          dailyCapReached: Boolean(seq?.dailyCapReached),
          nextPostEligibleDate: seq?.nextPostEligibleDate || null,
          dailyLimit: seq?.dailyLimit ?? 1,
          postedTodayCount: seq?.postedTodayCount ?? 1,
        });
      } else {
        if (lastCompletedInModalKey === key) setLastCompletedInModalKey(null);
        onNotify(`Updated step status to ${artistStatus.replace(/_/g, " ")}.`, "success");
      }
      await onUpdated?.();
    } catch (err: any) {
      const msg = err?.message || "Failed to update progress. Please try again.";
      setActionError({
        message: msg,
        retry: () => void handleStatusChange(key, artistStatus),
      });
      onNotify(msg, "error");
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleDownloadExport = async (
    item: CampaignDeliverableItem,
    format: "pdf" | "txt" | "json" | "png" | "mp4",
    variantId?: string
  ) => {
    const isSeqLockedItem = item.sequenceState === "locked";
    const isPrepLockedItem = item.sequenceState === "unlocked" && Boolean(item.dailyPaceLocked);
    if ((format === "png" || format === "mp4") && (isSeqLockedItem || isPrepLockedItem)) {
      const unlockStr = item.nextPostEligibleDate
        ? formatDropDate(item.nextPostEligibleDate)
        : "tomorrow";
      onNotify(
        isSeqLockedItem
          ? `Complete "${item.prerequisiteDeliverableTitle || "the previous step"}" before downloading.`
          : `Ready to prep only — clean artwork downloads unlock on ${unlockStr}.`,
        "info"
      );
      return;
    }
    const requestedVar =
      variantId && Array.isArray(item.platformVariants)
        ? item.platformVariants.find((v) => v.id === variantId)
        : undefined;
    if (format === "png" && requestedVar && isLockedPlatformFormat(item, requestedVar)) {
      onNotify("Instagram 4:5 and TikTok 9:16 export formats are currently locked.", "info");
      return;
    }
    const safeVariantId =
      format === "png" ? resolveActiveVariant(item, variantId)?.id : variantId;
    const busyId = `${item.key}_${format}_${safeVariantId || "master"}`;
    setDownloadingKey(busyId);
    try {
      const ovRaw = textOverridesByKey[item.key] || {};
      const overrides =
        format === "png" || format === "pdf" ? activeOverridesForItem(item.key) : undefined;
      // When custom headline placement overlay is enabled on a PNG export, composite it client-side so download matches live preview pixel-for-pixel
      if (format === "png" && ovRaw.showCustomPlacement && (ovRaw.headline?.trim() || item.headline)) {
        const previewCache = buildPreviewCacheKey(item, safeVariantId);
        const srcUrl = variantBlobUrlsRef.current[previewCache] || item.visualPreviewUrl;
        if (srcUrl) {
          const img = new Image();
          img.crossOrigin = "anonymous";
          await new Promise<void>((res, rej) => {
            img.onload = () => res();
            img.onerror = () => rej(new Error("Could not load artwork for headline compositing."));
            img.src = srcUrl;
          });
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 1080;
          canvas.height = img.naturalHeight || 1080;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const textStr = (ovRaw.headline?.trim() || item.headline || release.title || "").toUpperCase();
            const pos = ovRaw.headlinePosition || "bottom";
            const align = ovRaw.headlineAlign || "center";
            const scaleMul = ovRaw.headlineScale === "sm" ? 0.052 : ovRaw.headlineScale === "lg" ? 0.088 : 0.068;
            const fontSize = Math.max(28, Math.round(canvas.width * scaleMul));
            const padX = Math.round(canvas.width * 0.07);
            const padY = Math.round(canvas.height * 0.08);
            const bandH = Math.round(fontSize * 2.3 + (ovRaw.cta?.trim() ? fontSize * 0.7 : 0));
            const bandTop =
              pos === "top"
                ? 0
                : pos === "center"
                ? Math.round((canvas.height - bandH) / 2)
                : canvas.height - bandH - Math.round(padY * 0.25);

            const scrim = ctx.createLinearGradient(0, bandTop - 40, 0, bandTop + bandH + 40);
            scrim.addColorStop(0, "rgba(8,8,10,0.0)");
            scrim.addColorStop(0.25, "rgba(8,8,10,0.72)");
            scrim.addColorStop(0.75, "rgba(8,8,10,0.78)");
            scrim.addColorStop(1, "rgba(8,8,10,0.0)");
            ctx.fillStyle = scrim;
            ctx.fillRect(0, Math.max(0, bandTop - 40), canvas.width, bandH + 80);

            ctx.font = `900 ${fontSize}px 'Space Grotesk', system-ui, sans-serif`;
            ctx.textAlign = align;
            ctx.textBaseline = "middle";
            const textX =
              align === "left" ? padX : align === "right" ? canvas.width - padX : canvas.width / 2;
            const maxW = canvas.width - padX * 2;
            const words = textStr.split(/\s+/);
            const lines: string[] = [];
            let cur = "";
            for (const w of words) {
              const next = cur ? `${cur} ${w}` : w;
              if (ctx.measureText(next).width > maxW && cur) {
                lines.push(cur);
                cur = w;
              } else {
                cur = next;
              }
            }
            if (cur) lines.push(cur);
            const shownLines = lines.slice(0, 3);
            const lineH = fontSize * 1.12;
            const startY =
              bandTop +
              bandH / 2 -
              ((shownLines.length - 1) * lineH) / 2 -
              (ovRaw.cta?.trim() ? fontSize * 0.28 : 0);
            ctx.fillStyle = "#FFFFFF";
            ctx.shadowColor = "rgba(0,0,0,0.7)";
            ctx.shadowBlur = 14;
            shownLines.forEach((ln, idx) => {
              ctx.fillText(ln, textX, startY + idx * lineH, maxW);
            });
            ctx.shadowBlur = 0;
            if (ovRaw.cta?.trim()) {
              const ctaFont = Math.max(16, Math.round(canvas.width * 0.028));
              ctx.font = `700 ${ctaFont}px 'JetBrains Mono', monospace`;
              ctx.fillStyle = dnaAccentHex || "#FF4D00";
              ctx.fillText(
                ovRaw.cta.trim().toUpperCase(),
                textX,
                startY + shownLines.length * lineH + ctaFont * 0.25,
                maxW
              );
            }
            const a = document.createElement("a");
            a.download = `${(release.title || "release").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${item.key}.png`;
            a.href = canvas.toDataURL("image/png");
            a.click();
            setExportedKeys((prev) => ({ ...prev, [item.key]: true }));
            onNotify(`Exported ${item.title} with custom headline placement (PNG).`, "success");
            return;
          }
        }
      }
      await api.releases.downloadCampaignExport(
        workspaceId,
        release.id,
        item.key,
        format,
        safeVariantId,
        overrides
      );
      setExportedKeys((prev) => ({ ...prev, [item.key]: true }));
      onNotify(`Downloaded ${item.title} (${format.toUpperCase()}).`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to download campaign asset", "error");
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadZip = async () => {
    if (exportingZip) return;
    setExportingZip(true);
    try {
      await api.releases.downloadCampaignZipExport(workspaceId, release.id, {
        stage: stageFilter,
        includeAllFormats: false,
      });
      const stageLabels: Record<typeof stageFilter, string> = {
        pre_release: "Pre-Release",
        launch: "Release Day",
        streaming_motion: "Streaming & Motion",
        post_release: "Post-Release",
      };
      onNotify(`Downloaded ${stageLabels[stageFilter]} ZIP pack.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to export ZIP archive", "error");
    } finally {
      setExportingZip(false);
    }
  };

  const deliverables = useMemo(() => {
    if (!Array.isArray(pkg?.deliverables)) return [];
    return [...pkg.deliverables]
      .filter((d): d is CampaignDeliverableItem => Boolean(d))
      .sort((a, b) =>
        String(a?.scheduledDate || "").localeCompare(String(b?.scheduledDate || ""))
      );
  }, [pkg]);

  const matchesStage = useCallback(
    (
      d: CampaignDeliverableItem,
      stage: "pre_release" | "launch" | "streaming_motion" | "post_release"
    ): boolean => {
      const st = (d.stage || "").toLowerCase();
      if (stage === "pre_release") return st.includes("pre") || st.includes("foundation");
      if (stage === "launch") return st.includes("launch") || st.includes("release_day");
      if (stage === "post_release") return st.includes("post");
      const k = (d.key || "").toLowerCase();
      return (
        k === "spotify_canvas_vertical_loop" ||
        k === "apple_music_motion_artwork" ||
        k === "visualizer_short_loop" ||
        k === "streaming_canvas_banners" ||
        k === "youtube_visualizer_thumb"
      );
    },
    []
  );

  const findStageForDeliverable = useCallback(
    (
      d: CampaignDeliverableItem
    ): "pre_release" | "launch" | "streaming_motion" | "post_release" => {
      if (matchesStage(d, "pre_release")) return "pre_release";
      if (matchesStage(d, "launch")) return "launch";
      if (matchesStage(d, "post_release")) return "post_release";
      return "streaming_motion";
    },
    [matchesStage]
  );

  const handleJumpToActiveStep = useCallback(
    (openPreview = false) => {
      const targetKey = pkg?.sequentialProgress?.currentDeliverableKey;
      if (!targetKey) return;
      const target = deliverables.find((d) => d.key === targetKey);
      if (!target) return;
      const targetStage = findStageForDeliverable(target);
      setStageFilter(targetStage);
      setShowPostedHistory(false);
      setLastUnlockedKey(target.key);
      if (openPreview) {
        setLastCompletedInModalKey(null);
        setPreviewItem(target);
      }
    },
    [pkg?.sequentialProgress?.currentDeliverableKey, deliverables, findStageForDeliverable]
  );

  const getPriorityRank = useCallback(
    (
      d: CampaignDeliverableItem,
      stage: "pre_release" | "launch" | "streaming_motion" | "post_release"
    ): number => {
      const baseKey = (d.key || "").toLowerCase().replace(/_slide_\d+$/, "");
      const map: Record<string, number> =
        stage === "streaming_motion"
          ? {
              spotify_canvas_vertical_loop: 1,
              apple_music_motion_artwork: 2,
              visualizer_short_loop: 3,
              streaming_canvas_banners: 4,
              youtube_visualizer_thumb: 5,
            }
          : {
              // Pre-Release (Foundation + Pre-Release rollout priority)
              presave_smartlink_hero: 1,
              release_date_announcement: 2,
              pre_save_24h_reminder: 3,
              teaser_reel_storyboard_1: 4,
              countdown_7day_story: 5,
              dsp_curator_pitch_pack: 6,
              sound_dna_story_carousel: 7,
              cover_art_direction: 8,
              press_onesheet_bio: 9,
              // Release Day priority
              out_now_hero_poster: 1,
              streaming_canvas_banners: 2,
              youtube_visualizer_thumb: 3,
              spotify_canvas_vertical_loop: 4,
              apple_music_motion_artwork: 5,
              visualizer_short_loop: 6,
              // Post-Release priority
              fan_thank_you_card: 1,
              lyric_spotlight_quote: 2,
              performance_session_storyboard: 3,
              storytelling_track_breakdown: 4,
              listener_milestone_reaction: 5,
              month_one_recap_bridge: 6,
            };
      return map[baseKey] ?? 99;
    },
    []
  );

  const stageCounts = useMemo(() => {
    const unposted = deliverables.filter((d) => d.artistStatus !== "posted");
    return {
      pre_release: unposted.filter((d) => matchesStage(d, "pre_release")).length,
      launch: unposted.filter((d) => matchesStage(d, "launch")).length,
      streaming_motion: unposted.filter((d) => matchesStage(d, "streaming_motion")).length,
      post_release: unposted.filter((d) => matchesStage(d, "post_release")).length,
    };
  }, [deliverables, matchesStage]);

  const activeDeliverables = useMemo(() => {
    const filtered = deliverables.filter(
      (d) => d.artistStatus !== "posted" && matchesStage(d, stageFilter)
    );
    return filtered.sort((a, b) => {
      const aSeq = typeof a.sequenceIndex === "number" ? a.sequenceIndex : 9999;
      const bSeq = typeof b.sequenceIndex === "number" ? b.sequenceIndex : 9999;
      if (aSeq !== bSeq) return aSeq - bSeq;
      const rankDiff = getPriorityRank(a, stageFilter) - getPriorityRank(b, stageFilter);
      if (rankDiff !== 0) return rankDiff;
      const keyDiff = String(a?.key || "").localeCompare(String(b?.key || ""));
      if (keyDiff !== 0) return keyDiff;
      return String(a?.scheduledDate || "").localeCompare(String(b?.scheduledDate || ""));
    });
  }, [deliverables, stageFilter, matchesStage, getPriorityRank]);

  const postedDeliverables = useMemo(
    () => deliverables.filter((d) => d.artistStatus === "posted"),
    [deliverables]
  );

  const postedCount = postedDeliverables.length;

  // Delivery-date gate: hide campaign kit deliverables until the delivery day arrives
  const todayIso = getLocalTodayIso();
  const deliveryDateIso =
    normalizeIsoDateOnly(pkg?.deliveredAt) ||
    normalizeIsoDateOnly(pkg?.earliestScheduledDate) ||
    normalizeIsoDateOnly(release.releaseDate);
  const isBeforeDeliveryDay = Boolean(deliveryDateIso && todayIso < deliveryDateIso);
  const daysUntilDelivery =
    isBeforeDeliveryDay && deliveryDateIso ? daysBetweenIsoDates(todayIso, deliveryDateIso) : 0;

  const isKitFullyUnlocked = Boolean(
    pkg &&
      !isBeforeDeliveryDay &&
      (Boolean(pkg.delivered) ||
        pkg.status === "delivered" ||
        (pkg.deliverables?.length || 0) > 0)
  );
  const unlockSeenStorageKey = `kh_campaign_kit_unlocked_seen:${release.id}:${deliveryDateIso || "ready"}`;

  const dismissUnlockOverlay = useCallback(() => {
    try {
      localStorage.setItem(unlockSeenStorageKey, "1");
    } catch {
      /* ignore storage quota/privacy errors */
    }
    setShowUnlockOverlay(false);
  }, [unlockSeenStorageKey]);

  // Show celebratory unlock overlay once per release + delivery date when the kit drops
  useEffect(() => {
    if (!isKitFullyUnlocked) {
      setShowUnlockOverlay(false);
      return;
    }
    if (unlockCheckedKeyRef.current === unlockSeenStorageKey) return;
    unlockCheckedKeyRef.current = unlockSeenStorageKey;
    let alreadySeen = false;
    try {
      alreadySeen = localStorage.getItem(unlockSeenStorageKey) === "1";
    } catch {
      alreadySeen = false;
    }
    if (!alreadySeen) {
      setShowUnlockOverlay(true);
    }
  }, [isKitFullyUnlocked, unlockSeenStorageKey]);

  // Allow dismissing overlays with Escape key (no auto-dismiss countdown)
  useEffect(() => {
    if (!showUnlockOverlay && !postedCelebration && !promoModalPost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (promoModalPost) {
          setPromoModalPost(null);
        } else if (postedCelebration) {
          setPostedCelebration(null);
        } else {
          dismissUnlockOverlay();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showUnlockOverlay, postedCelebration, promoModalPost, dismissUnlockOverlay]);

  const isPackageLockedProjection = Boolean((pkg as any)?.locked === true);

  // Release Discovery & Activation UX: show package discovery & locked previews before payment
  if (activationState && !activationState.isActivated && activationState.packages.length > 0) {
    const safePreviews = Array.isArray((pkg as any)?.deliverables)
      ? (pkg as any).deliverables.map((d: any) => ({
          key: String(d.key || ""),
          title: String(d.title || "Campaign Asset"),
          stage: typeof d.stage === "string" ? d.stage : undefined,
          format: typeof d.format === "string" ? d.format : undefined,
          aspectRatio: typeof d.aspectRatio === "string" ? d.aspectRatio : undefined,
          captionExcerpt: typeof d.captionExcerpt === "string" ? d.captionExcerpt : undefined,
        }))
      : [];
    return (
      <ReleaseActivationDiscoveryCard
        workspaceId={workspaceId}
        release={release}
        packages={activationState.packages}
        inferredPackageKey={activationState.inferredPackageKey}
        statusReason={activationState.reason}
        statusLabel={activationState.statusLabel}
        distributionNote={activationState.distributionNote}
        lockedPreviewItems={safePreviews}
        onNotify={onNotify}
        onActivated={async () => {
          await loadCampaignKit();
          await onUpdated?.();
        }}
      />
    );
  }

  // If the release list payload already projected this campaign package as locked,
  // never pass preview-only deliverables into the unlocked deliverable grid while
  // activation options are still loading or recovering from a temporary request failure.
  if (isPackageLockedProjection || (activationState && !activationState.isActivated)) {
    return (
      <div className="bento-card p-5 space-y-3.5" aria-live="polite">
        <div className="flex items-start gap-3">
          <div className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-400">
            {setupError ? <Clock className="size-4" /> : <Lock className="size-4" />}
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400">
              {setupError
                ? "Activation Status Unavailable"
                : activationState?.statusLabel || "Release Campaign · Locked"}
            </p>
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              {setupError
                ? "Unable to load release activation options right now"
                : `Loading campaign activation for ${release.title}`}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
              {setupError
                ? setupError
                : "Your release campaign kit is protected and will display your activation options as soon as workspace status finishes syncing."}
            </p>
            {setupError && (
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setSetupError(null);
                  void loadCampaignKit();
                }}
                className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-lg bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="size-3.5" />
                <span>{loading ? "Retrying…" : "Retry Loading Options"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!prereqCheck.ready && release.status !== "cancelled" && !release.archived) {
    const items = [
      {
        key: "cover",
        label: "Cover Artwork",
        hint: prereqCheck.coverDone ? "Official cover artwork attached" : "Upload cover image or pick a dropped proof",
        done: prereqCheck.coverDone,
        onFix: onRequestFixAssets,
        fixLabel: "Add Cover",
      },
      {
        key: "audio",
        label: "Master Audio",
        hint: prereqCheck.audioDone ? "Master audio file uploaded" : "Upload WAV, MP3, FLAC, or M4A master track",
        done: prereqCheck.audioDone,
        onFix: onRequestFixAssets,
        fixLabel: "Upload Audio",
      },
      {
        key: "story",
        label: "Release Story",
        hint: prereqCheck.storyDone ? "Song narrative saved for captions & press" : "Add at least a short story about the song",
        done: prereqCheck.storyDone,
        onFix: onRequestEditStoryAndLinks,
        fixLabel: "Add Story",
      },
      {
        key: "links",
        label: "Pre-Save / Streaming Link",
        hint: prereqCheck.linksDone ? "Release destination link saved" : "Add your pre-save or main streaming URL",
        done: prereqCheck.linksDone,
        onFix: onRequestEditStoryAndLinks,
        fixLabel: "Add Links",
      },
    ];

    return (
      <div className="bento-card p-5 space-y-4 border-amber-500/35" aria-live="polite">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-400">
              <Lock className="size-4" />
              <span className="absolute -top-1 -right-1">
                <AttentionBeacon tone="amber" size="sm" />
              </span>
            </div>
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400 flex items-center gap-1.5">
                <AttentionBeacon tone="amber" size="xs" />
                <span>Action Required Before Kit Delivery</span>
              </p>
              <h3 className="text-base font-bold text-[var(--bento-text)]">
                Complete all required info to unlock {release.title}&apos;s Campaign Kit
              </h3>
              <p className="text-xs leading-relaxed text-[var(--bento-muted)] max-w-2xl">
                Campaign kits and promo posters only build and deliver once every release detail below is complete—so your graphics, smart links, and captions never ship incomplete.
              </p>
            </div>
          </div>
          {onRequestEditStoryAndLinks && !prereqCheck.step2Ready && (
            <button
              type="button"
              onClick={onRequestEditStoryAndLinks}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Complete 02 · Story &amp; Links</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {items.map((item) => (
            <div
              key={item.key}
              className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 ${
                item.done
                  ? "border-emerald-500/35 bg-emerald-500/[0.06]"
                  : "border-amber-500/35 bg-amber-500/[0.06]"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--bento-text)]">{item.label}</span>
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AttentionBeacon tone="amber" size="sm" />
                  )}
                </div>
                <p className="text-[11px] text-[var(--bento-muted)] leading-snug">{item.hint}</p>
              </div>
              {!item.done && item.onFix && (
                <button
                  type="button"
                  onClick={item.onFix}
                  className="self-start inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-[var(--bento-card)] hover:border-[var(--accent-color)] px-2.5 py-1 text-[11px] font-bold text-amber-300 cursor-pointer"
                >
                  <span>{item.fixLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Campaign setup happens once cover artwork is attached/approved; if cover is pending, pause clearly.
  if (!pkg) {
    const waitingForStudioCover =
      isCoverPending &&
      (release.coverStatus === "requested" ||
        release.coverStatus === "in_production" ||
        release.coverStatus === "awaiting_review" ||
        release.coverStatus === "revision_requested");

    const maxCountdown = requesting ? 18 : 12;
    const progressPct = Math.min(
      95,
      Math.max(12, Math.round(((maxCountdown - prepSecondsRemaining) / maxCountdown) * 90) + 12)
    );

    return (
      <div className="bento-card p-5 space-y-3.5" aria-live="polite">
        <div className="flex items-start gap-3">
          <div className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]">
            {setupError || isCoverPending ? <Clock className="size-4" /> : <Sparkles className="size-4 animate-pulse motion-reduce:animate-none" />}
            <span className="absolute -top-1 -right-1">
              <AttentionBeacon
                tone={setupError ? "red" : waitingForStudioCover || isCoverPending ? "amber" : "red"}
                size="sm"
              />
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)] flex items-center gap-2">
                <span>Release campaign · {release.title}</span>
              </p>
              {isPreparingKit && (
                <span className="font-mono text-[11px] font-bold text-[var(--accent-pill-text)] tabular-nums">
                  {prepSecondsRemaining > 0
                    ? `Preparing · ~${prepSecondsRemaining}s`
                    : "Finalizing renders…"}
                </span>
              )}
            </div>
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              {setupError
                ? "Campaign setup needs attention"
                : waitingForStudioCover
                ? release.coverStatus === "awaiting_review"
                  ? "Cover Artwork proof ready for your approval"
                  : "Release paused — waiting for Cover Artwork drop"
                : isCoverPending
                ? "Cover Artwork required before rollout begins"
                : requesting || loading
                ? "Preparing Release Campaign Kit"
                : "Campaign kit is being prepared"}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
              {setupError
                ? setupError
                : release.status === "cancelled" || release.archived
                ? "Archived or cancelled releases do not start new campaign setup."
                : waitingForStudioCover
                ? release.coverStatus === "awaiting_review"
                  ? "Your Studio Cover Artwork proof is ready below. Approve it to automatically build your release rollout campaign kit."
                  : "Your Cover Artwork request is in Artwork Studio. This release stays paused until the cover drops—or upload/use an available dropped cover above to resume immediately."
                : isCoverPending
                ? "Upload a Cover Artwork file, pick an available dropped cover, or request Studio Cover Artwork above. Your release campaign kit will assemble automatically once cover artwork is set."
                : "Our creative engine is rendering your release-specific campaign artboards, split-audio motion reels, and captions in parallel."}
            </p>
            {isPreparingKit && (
              <div className="pt-1.5 space-y-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bento-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-color)] transition-all duration-700"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 font-mono text-[10px] text-[var(--bento-subtle)]">
                  <span className={progressPct >= 15 ? "text-[var(--bento-text)] font-semibold" : ""}>
                    1. Syncing Artist DNA
                  </span>
                  <span className={progressPct >= 40 ? "text-[var(--bento-text)] font-semibold" : ""}>
                    2. Rendering 1080×1080 Suite
                  </span>
                  <span className={progressPct >= 70 ? "text-[var(--bento-text)] font-semibold" : ""}>
                    3. Mixing Audio Motion Reels
                  </span>
                </div>
              </div>
            )}
            {setupError && !isCoverPending && (
              <button
                type="button"
                disabled={requesting}
                onClick={() => void handleRequestKit()}
                className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-lg bg-theme-accent px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                <Layers className="size-4" />
                {requesting ? "Retrying setup…" : "Retry campaign setup"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // State B: Assembled & 0 items approved yet (locked until at least 1 release deliverable is approved)
  const unlockedRolloutCount = pkg.deliverables?.length || 0;
  const hasUnlockedContent =
    Boolean(pkg.delivered) ||
    pkg.status === "delivered" ||
    unlockedRolloutCount > 0;

  if (!hasUnlockedContent) {
    const totalSummaryCount = pkg.qcSummary?.totalDeliverables ?? 0;
    const approvedSummaryCount = pkg.qcSummary?.approvedCount ?? 0;
    const stageBreakdownList = Array.isArray(pkg.stageBreakdown) ? pkg.stageBreakdown : [];
    return (
      <div className="bento-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-4 max-w-[260px]">
            <BundlePackThumbnail
              title={`${release.title} Rollout`}
              subtitle={`${pkg.earliestScheduledDate || ""} → ${pkg.latestScheduledDate || ""}`}
              badgeText="LOCKED · REVIEW"
              countLabel={`${totalSummaryCount}`}
              tone="amber"
            />
          </div>
          <div className="md:col-span-8 space-y-2">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase text-amber-400">
              <AttentionBeacon tone="amber" size="xs" />
              <Clock className="w-3.5 h-3.5" />
              <span>Locked — Pending Admin Approval</span>
            </div>
            <h3 className="text-base font-bold text-[var(--bento-text)]">
              {totalSummaryCount}-Item Release Rollout Kit
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">
              {pkg.statusMessage || "Assembled and attached to this release. Each release deliverable unlocks immediately as Admin approves it."}
            </p>
            <p className="text-[11px] text-amber-300/90 font-medium">
              Lock reason: Pending Admin approval — individual items unlock here immediately as they are approved.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--bento-subtle)] pt-1">
              <span>{approvedSummaryCount} / {totalSummaryCount} Approved</span>
              <span>·</span>
              <span>DNA Readiness {pkg.dnaCompletenessScore ?? 0}%</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {stageBreakdownList.map((st) => (
            <div
              key={st.stage}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1"
            >
              <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                {st.windowLabel}
              </p>
              <p className="text-xs font-bold text-[var(--bento-text)]">{st.label}</p>
              <p className="text-[11px] text-[var(--bento-muted)] tabular-nums">
                {st.approvedCount}/{st.totalCount} reviewed
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // State B2: Sealed until the delivery date/day arrives (do not reveal deliverables early)
  if (isBeforeDeliveryDay && deliveryDateIso) {
    return (
      <div className="bento-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-4 max-w-[260px]">
            <BundlePackThumbnail
              title={`${release.title} Drop`}
              subtitle={`Unlocks ${formatDropDate(deliveryDateIso)}`}
              badgeText="SCHEDULED DROP"
              countLabel={daysUntilDelivery === 1 ? "1 DAY" : `${daysUntilDelivery} DAYS`}
              tone="amber"
            />
          </div>
          <div className="md:col-span-8 space-y-2.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Sealed Until Delivery Day</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[var(--bento-text)]">
              Campaign Kit drops on {formatDropDate(deliveryDateIso)}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--bento-muted)] max-w-xl">
              Your release rollout suite stays locked until your scheduled delivery day arrives. Come back on {formatDropDate(deliveryDateIso)} to unlock and launch your assets.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums pt-0.5">
              <span>
                {daysUntilDelivery === 1
                  ? "Unlocks tomorrow"
                  : `${daysUntilDelivery} days remaining`}
              </span>
              <span>·</span>
              <span>Pre-Release · Release Day · Post-Release</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // State C: Unlocked / Delivered Campaign Kit
  const totalCount = pkg.deliverables.length;
  const fullPackageTotal = pkg.qcSummary?.totalDeliverables || totalCount;
  const lockedList = pkg.lockedDeliverables || [];
  const pct = totalCount > 0 ? Math.round((postedCount / totalCount) * 100) : 0;
  const seqSummary = pkg.sequentialProgress;
  const promoPackData = pkg.promoPack as any;
  const promoPosts: any[] = Array.isArray(promoPackData?.posts) ? promoPackData.posts : [];
  const promoTotalCount =
    promoPackData?.qcSummary?.totalPosts || promoPackData?.postCount || promoPosts.length || 10;
  const hasUnlockedInStage =
    activeDeliverables.some((d) => d.sequenceState !== "locked") ||
    postedDeliverables.some((d) => matchesStage(d, stageFilter));

  return (
    <div className="bento-card p-3.5 sm:p-5 space-y-4 sm:space-y-5">
      {/* Header & Execution Progress */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 border-b border-[var(--bento-border)] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400 whitespace-nowrap">
              <AttentionBeacon tone={pkg.delivered ? "emerald" : "amber"} size="xs" />
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {pkg.delivered
                  ? "Approved / Final · Ready"
                  : `${totalCount}/${fullPackageTotal} Rollout Assets Ready`}
              </span>
            </div>
            <span
              className={`font-mono text-[10px] font-bold uppercase tracking-[0.12em] whitespace-nowrap rounded-md border px-2 py-0.5 ${
                pkg.templateSuiteId === "streaming_velocity"
                  ? "border-cyan-500/40 bg-cyan-950/40 text-cyan-300"
                  : pkg.templateSuiteId === "underground_zine"
                  ? "border-amber-500/40 bg-amber-950/40 text-amber-300"
                  : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)]"
              }`}
            >
              {pkg.templateSuiteId === "streaming_velocity"
                ? `Streaming Velocity · v${pkg.templateLibraryVersion}`
                : pkg.templateSuiteId === "underground_zine"
                ? `Underground Zine · v${pkg.templateLibraryVersion}`
                : `Editorial Launch · v${pkg.templateLibraryVersion}`}
            </span>
          </div>
          <h3 className="text-lg font-bold text-[var(--bento-text)]">
            {release.title} — Campaign Kit &amp; Schedule
          </h3>
          <p className="text-xs text-[var(--bento-muted)]">
            {pkg.earliestScheduledDate} → {pkg.latestScheduledDate} ({pkg.campaignSpanDays}-day schedule) · {postedCount} of {totalCount} unlocked items posted ({pct}%)
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1 text-[11px] text-[var(--bento-muted)]">
            {syncedDirectionItem && (
              <div className="w-7 h-7 rounded-md overflow-hidden border border-[var(--bento-border)] shrink-0">
                <DirectionSampleCover
                  directionId={syncedDirectionItem.id}
                  swatches={syncedDirectionItem.swatchHexes}
                  directionName={syncedDirectionItem.name}
                  releaseTitle={release.title || "SAMPLE"}
                  artistName={release.artistName || "Keedohub"}
                  typographyPairing={syncedDirectionItem.typographyPairing}
                  showTypography={false}
                  sampleMode="visual_identity"
                />
              </div>
            )}
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              {activeVisualIdentity.source === "approved"
                ? `Approved Identity${activeVisualIdentity.versionNumber ? ` v${activeVisualIdentity.versionNumber}` : ""}`
                : activeVisualIdentity.source === "selected_style"
                  ? "Selected Identity Style"
                  : activeVisualIdentity.source === "custom_dna"
                    ? "Artist DNA Palette"
                    : pkg.contextBrief?.styleSignature?.themeMode
                      ? `Campaign Vibe (${pkg.contextBrief.styleSignature.themeMode})`
                      : "Visual Identity"}
            </span>
            <span className="text-[var(--bento-text)] font-medium">
              {activeVisualIdentity.source !== "default"
                ? activeVisualIdentity.directionName
                : pkg.contextBrief?.visualIdentityDirectionName ||
                  pkg.contextBrief?.styleArchetypeName ||
                  "Custom Identity"}
            </span>
            {syncedPaletteList.length > 0 && (
              <span className="inline-flex items-center gap-1" aria-label="Visual Identity Palette">
                {syncedPaletteList.slice(0, 5).map((hex, i) => (
                  <span
                    key={`${hex}_${i}`}
                    title={hex}
                    className="w-2.5 h-2.5 rounded-full border border-white/20"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </span>
            )}
            <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
              {activeVisualIdentity.headingFont} / {activeVisualIdentity.bodyFont}
            </span>
            {isVisualIdentityOutOfSync && (
              <button
                type="button"
                disabled={upgradingVisuals || requesting}
                onClick={() => void handleRequestKit({ forceRegenerate: true })}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
              >
                {upgradingVisuals ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : (
                  <RotateCcw className="w-3 h-3 shrink-0" />
                )}
                <span>{upgradingVisuals ? "Syncing…" : "Sync Visual Identity"}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Campaign suites">
          <button
            type="button"
            role="tab"
            aria-selected={activeSuite === "rollout"}
            onClick={() => setActiveSuite("rollout")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap tabular-nums transition-colors ${
              activeSuite === "rollout"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] hover:border-[var(--accent-color)]"
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>
              {pkg.templateSuiteId === "streaming_velocity"
                ? `Streaming Velocity Kit (${totalCount})`
                : pkg.templateSuiteId === "underground_zine"
                ? `Underground Zine Kit (${totalCount})`
                : `30-Day Rollout Kit (${totalCount})`}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSuite === "promo_pack"}
            onClick={() => setActiveSuite("promo_pack")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap tabular-nums transition-colors ${
              activeSuite === "promo_pack"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] hover:border-[var(--accent-color)]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>10-Post Promo Pack ({promoPosts.length > 0 ? promoPosts.length : promoTotalCount})</span>
          </button>
        </div>
      </div>

      {/* 10-POST EVERGREEN ARTIST PROMO PACK VIEW */}
      {activeSuite === "promo_pack" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[#0B0B0F] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF1E1E]">
                  Evergreen Square Poster Suite · 1080×1080
                </p>
                <h4 className="text-base font-bold text-white">
                  10-Post Artist Promo Pack — Anytime Real-World Promotion
                </h4>
                <p className="text-xs text-zinc-300 max-w-3xl leading-relaxed">
                  While the <strong className="text-white">30-Day Rollout Kit</strong> guides your sequential song launch day by day (Pre-Release → Release Day → Post-Release), the <strong className="text-white">10-Post Promo Pack</strong> gives you 10 evergreen square posters for real-world moments — upcoming gigs, club nights, listening parties, booking contacts, weekend tours, DJ shoutouts, and milestone recaps. Post them whenever you have a show, booking push, or need fresh feed momentum.
                </p>
              </div>
              {promoPackData?.contactSheetUrl && (
                <a
                  href={promoPackData.contactSheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>Open Contact Sheet</span>
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/[0.07] text-[11px] text-zinc-300">
              <div className="rounded-xl border border-white/[0.07] bg-black/40 p-3">
                <p className="font-mono text-[10px] uppercase text-amber-300 font-bold mb-1">1. Before &amp; During Drop</p>
                <p>Share the Social Handle, Download Link, and Listening Party posters to pull fans off Instagram &amp; WhatsApp onto your music.</p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/40 p-3">
                <p className="font-mono text-[10px] uppercase text-emerald-300 font-bold mb-1">2. Gigs, Club &amp; Bookings</p>
                <p>Use the Gig Flyer, Club Night, Weekend Tour, and Booking Info cards to book real shows and keep promoters updated.</p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/40 p-3">
                <p className="font-mono text-[10px] uppercase text-sky-300 font-bold mb-1">3. Post-Drop Momentum</p>
                <p>Drop the Recap Highlight &amp; milestone posters after shows or radio plays to extend the track&apos;s life beyond 30 days.</p>
              </div>
            </div>

            {Array.isArray(promoPackData?.missingFields) && promoPackData.missingFields.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                <span className="font-bold">Optional details awaiting your info:</span>{" "}
                {promoPackData.missingFields.slice(0, 6).map((f: any) => f.label).join(", ")}
                {promoPackData.missingFields.length > 6 ? ` +${promoPackData.missingFields.length - 6} more` : ""}. Update your booking/show details in Studio or ask KeedoHub to swap them in before posting event flyers.
              </div>
            )}
          </div>

          {promoPosts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-8 text-center space-y-2">
              <Sparkles className="w-6 h-6 text-amber-400 mx-auto" />
              <p className="text-sm font-bold text-[var(--bento-text)]">
                10-Post Promo Pack Awaiting Admin Approval
              </p>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                Your 10 evergreen square promo posters are assembled alongside this release and unlock here automatically once approved in Creative Department → Campaign Kits.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {promoPosts.map((post: any, idx: number) => {
                const postTags = organizeHashtagClusters(
                  Array.isArray(post.hashtags) ? post.hashtags : []
                );
                const fullCaption = `${post.caption || ""}${
                  postTags.all.length > 0 &&
                  !(post.caption || "").includes(postTags.all[0])
                    ? `\n\n${postTags.all.join(" ")}`
                    : ""
                }`.trim();
                const postFilename = `${release.title
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")}-promo-${idx + 1}.png`;

                return (
                  <article
                    key={post.key || idx}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] overflow-hidden flex flex-col"
                  >
                    {/* Top Metadata Bar — Zero corner overlap on poster artwork */}
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--bento-border)] bg-[var(--bento-card)]">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] tabular-nums">
                        #{String(idx + 1).padStart(2, "0")} · 1080×1080
                      </span>
                      {post.hasPlaceholders ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[9.5px] font-bold text-amber-300 uppercase">
                          <AttentionBeacon tone="amber" size="xs" />
                          <span>Needs Info</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9.5px] font-bold text-emerald-300 uppercase">
                          Ready
                        </span>
                      )}
                    </div>

                    {/* Full Uncropped 1:1 Poster Frame */}
                    <button
                      type="button"
                      onClick={() => setPromoModalPost({ ...post, _idx: idx })}
                      className="group relative aspect-square w-full bg-[#09090D] border-b border-[var(--bento-border)] overflow-hidden cursor-pointer focus:outline-none"
                      title="Inspect full 1080×1080 poster and post options"
                    >
                      <CampaignAssetImage
                        src={post.visualPreviewUrl}
                        alt={post.title || `Promo Poster ${idx + 1}`}
                        className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.015]"
                        fallbackLabel={post.title || `Promo ${idx + 1}`}
                      />
                    </button>

                    <div className="p-3.5 space-y-3 flex-1 flex flex-col">
                      <div className="space-y-1">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-pill-text)] font-bold">
                          {post.category || post.slotLabel || "Promo Poster"}
                        </p>
                        <h5 className="text-sm font-bold text-[var(--bento-text)] leading-snug">
                          {post.title}
                        </h5>
                        {(post.purpose || post.caption) && (
                          <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                            {post.purpose || post.caption}
                          </p>
                        )}
                      </div>

                      {postTags.all.length > 0 && (
                        <p className="font-mono text-[10.5px] text-sky-400/90 leading-relaxed break-words">
                          {postTags.all.slice(0, 6).join(" ")}
                        </p>
                      )}

                      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--bento-border)]">
                        <button
                          type="button"
                          onClick={() => setPromoModalPost({ ...post, _idx: idx })}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-color)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Open</span>
                        </button>
                        {fullCaption && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                fullCaption,
                                `${post.title} caption`,
                                `promo-${post.key || idx}`
                              )
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-color)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === `promo-${post.key || idx}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const file = post.visualPreviewUrl
                              ? await fetchAssetFile(post.visualPreviewUrl, postFilename, "image/png")
                              : null;
                            const outcome = await performNativeAssetShare({
                              title: `${release.title} — ${post.title}`,
                              text: fullCaption || `${release.title} · ${post.title}`,
                              file,
                            });
                            if (outcome.cancelled) return;
                            if (outcome.method === "native_file") {
                              onNotify("Opened share sheet with poster & caption.", "success");
                            } else {
                              if (fullCaption) {
                                await handleCopy(fullCaption, "Poster caption", `promo-share-${post.key || idx}`);
                              }
                              setPromoModalPost({ ...post, _idx: idx });
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-color)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                          title="Share or post directly"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>Post</span>
                        </button>
                        {post.visualPreviewUrl && (
                          <a
                            href={post.visualPreviewUrl}
                            download={postFilename}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-theme-accent hover:opacity-90 px-2.5 py-1.5 text-[11px] font-bold text-white whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            <span>PNG</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className={activeSuite === "rollout" ? "space-y-4 sm:space-y-5" : "hidden"}>

      {/* Compact Horizontal 16:9 Release Campaign Card (Release-specific only; separate from Content Studio) */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.12] bg-[#080808] p-4 sm:p-5 transition-transform duration-200 hover:-translate-y-0.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          {/* 16:9 Release Visual Frame */}
          <div className="sm:col-span-5 lg:col-span-4 aspect-video w-full overflow-hidden rounded-xl border border-white/[0.1] bg-[#0C0C0C] relative">
            <CampaignAssetImage
              src={release.coverUrl || undefined}
              alt={`${release.title} campaign visual`}
              className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
              fallbackLabel="Campaign Visual"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none" />
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-white/90">
              <span>
                {stageFilter === "launch"
                  ? "Launch Day"
                  : stageFilter === "post_release"
                  ? "Post-Release"
                  : stageFilter === "streaming_motion"
                  ? "Streaming & Motion"
                  : "Pre-Release"}
              </span>
              <span className="tabular-nums">{totalCount} Steps</span>
            </div>
          </div>

          {/* Campaign Status & Action */}
          <div className="sm:col-span-7 lg:col-span-8 flex flex-col justify-between gap-3 min-w-0">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-emerald-400">
                Release-Specific Rollout · {Math.max(0, totalCount - postedCount)} remaining · {postedCount} posted
              </p>
              <h4 className="font-['Space_Grotesk'] text-base sm:text-lg font-bold text-white truncate">
                30-Day Campaign &amp; Schedule
              </h4>
            </div>

            <div className="space-y-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full bg-[#FF1E1E] transition-all duration-300"
                  style={{
                    width: `${totalCount > 0 ? Math.min(100, Math.round((postedCount / totalCount) * 100)) : 0}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                <span>
                  {totalCount > 0 ? Math.round((postedCount / totalCount) * 100) : 0}% complete
                </span>
                {seqSummary && !seqSummary.completedAll && seqSummary.currentDeliverableKey && (
                  <button
                    type="button"
                    onClick={() => handleJumpToActiveStep(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <span>{seqSummary.dailyCapReached ? "Preview Next Step" : "Open Active Step"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sequential Rollout Progression (Separate from Campaign Activation) */}
      {seqSummary && seqSummary.total > 0 && (
        <div
          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 space-y-2.5"
          aria-label="Sequential campaign progression"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-pill-text)]">
                  {seqSummary.completedAll
                    ? "Sequence Complete"
                    : seqSummary.dailyCapReached
                    ? `Step ${seqSummary.currentStepIndex ?? 1} of ${seqSummary.total} · Prep for Tomorrow`
                    : `Step ${seqSummary.currentStepIndex ?? 1} of ${seqSummary.total} Ready Today`}
                </p>
                {!seqSummary.completedAll && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider tabular-nums ${
                      seqSummary.dailyCapReached
                        ? "border border-amber-500/40 bg-amber-500/12 text-amber-300"
                        : "border border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                    }`}
                  >
                    {seqSummary.dailyCapReached ? (
                      <>
                        <Clock className="w-2.5 h-2.5" />
                        <span>
                          Today: {seqSummary.postedTodayCount ?? 1}/{seqSummary.dailyLimit ?? 1} Done
                        </span>
                      </>
                    ) : (
                      <span>
                        Today: {seqSummary.postedTodayCount ?? 0}/{seqSummary.dailyLimit ?? 1} Posted
                      </span>
                    )}
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                {seqSummary.completedAll
                  ? `All ${seqSummary.total} campaign deliverables marked posted`
                  : seqSummary.dailyCapReached && seqSummary.nextPostEligibleDate
                  ? `Next up: ${seqSummary.currentDeliverableTitle || "Next deliverable"} — Posting opens ${formatDropDate(seqSummary.nextPostEligibleDate)}`
                  : `Today's step: ${seqSummary.currentDeliverableTitle || "Next deliverable"}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono tabular-nums shrink-0">
              <span className="text-emerald-400 font-bold">{seqSummary.postedCount} Posted</span>
              <span className="text-[var(--accent-pill-text)] font-bold">{seqSummary.unlockedCount} Open</span>
              <span className="text-[var(--bento-muted)] flex items-center gap-1">
                <Lock className="w-3 h-3" />
                {seqSummary.lockedCount} Locked
              </span>
              {!seqSummary.completedAll && seqSummary.currentDeliverableKey && (
                <button
                  type="button"
                  onClick={() => handleJumpToActiveStep(false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-theme-accent px-2.5 py-1 text-[10.5px] font-sans font-bold text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  <span>{seqSummary.dailyCapReached ? "Prep Next" : "Jump to Active"}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${Math.round((seqSummary.postedCount / seqSummary.total) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Persistent Inline Error / Retry Banner */}
      {actionError && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-red-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
            <span className="break-words">{actionError.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {actionError.retry && (
              <button
                type="button"
                onClick={() => actionError.retry?.()}
                className="rounded-lg bg-red-600 hover:bg-red-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="p-1 rounded-lg text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Editorial 4-Phase Rollout Rail */}
      <div className="space-y-3">
        <div
          className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3"
          role="tablist"
          aria-label="Campaign rollout stages"
        >
          {(
            [
              {
                id: "pre_release",
                index: "01",
                label: "Pre-Release",
                tagline: "Build anticipation",
                count: stageCounts.pre_release,
                icon: Flame,
                activeClass:
                  "border-amber-400/70 bg-gradient-to-br from-amber-500/20 via-orange-500/10 to-transparent ring-1 ring-amber-400/40",
                countClass: "bg-amber-500 text-neutral-950",
                accentText: "text-amber-300",
                barClass: "bg-amber-400",
              },
              {
                id: "launch",
                index: "02",
                label: "Release Day",
                tagline: "Drop day takeover",
                count: stageCounts.launch,
                icon: Rocket,
                activeClass:
                  "border-emerald-400/70 bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-transparent ring-1 ring-emerald-400/40",
                countClass: "bg-emerald-400 text-neutral-950",
                accentText: "text-emerald-300",
                barClass: "bg-emerald-400",
              },
              {
                id: "streaming_motion",
                index: "03",
                label: "Streaming & Motion",
                tagline: "Loops & DSP visuals",
                count: stageCounts.streaming_motion,
                icon: Radio,
                activeClass:
                  "border-violet-400/70 bg-gradient-to-br from-violet-500/20 via-fuchsia-500/10 to-transparent ring-1 ring-violet-400/40",
                countClass: "bg-violet-400 text-neutral-950",
                accentText: "text-violet-300",
                barClass: "bg-violet-400",
              },
              {
                id: "post_release",
                index: "04",
                label: "Post-Release",
                tagline: "Keep momentum live",
                count: stageCounts.post_release,
                icon: Repeat,
                activeClass:
                  "border-sky-400/70 bg-gradient-to-br from-sky-500/20 via-cyan-500/10 to-transparent ring-1 ring-sky-400/40",
                countClass: "bg-sky-400 text-neutral-950",
                accentText: "text-sky-300",
                barClass: "bg-sky-400",
              },
            ] as const
          ).map((cat) => {
            const isSelected = stageFilter === cat.id && !showPostedHistory;
            const StageIcon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setShowPostedHistory(false);
                  setStageFilter(cat.id);
                }}
                className={`group relative overflow-hidden rounded-2xl border p-3.5 sm:p-4 text-left cursor-pointer transition-all duration-200 flex flex-col justify-between gap-3 min-h-[104px] ${
                  isSelected
                    ? `${cat.activeClass} shadow-lg`
                    : "border-[var(--bento-border)] bg-[var(--bento-elevated)]/70 hover:border-white/25 hover:bg-[var(--bento-elevated)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <StageIcon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? cat.accentText : "text-[var(--bento-subtle)] group-hover:text-[var(--bento-text)]"
                      }`}
                    />
                    <span
                      className={`font-mono text-[11px] font-bold tracking-[0.12em] tabular-nums ${
                        isSelected ? cat.accentText : "text-[var(--bento-subtle)]"
                      }`}
                    >
                      {cat.index}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center justify-center rounded-lg px-2.5 py-1 min-w-[34px] text-sm font-extrabold font-mono leading-none tabular-nums ${
                      isSelected
                        ? cat.countClass
                        : "bg-[var(--bento-bg)] text-[var(--bento-text)] border border-[var(--bento-border)]"
                    }`}
                  >
                    {cat.count}
                  </span>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <p className="font-['Space_Grotesk'] text-sm sm:text-base font-extrabold text-[var(--bento-text)] leading-tight whitespace-nowrap truncate">
                    {cat.label}
                  </p>
                  <p
                    className={`text-xs leading-snug truncate ${
                      isSelected ? "text-[var(--bento-text)]/80" : "text-[var(--bento-muted)]"
                    }`}
                  >
                    {cat.tagline}
                  </p>
                </div>

                {isSelected && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-[3px] ${cat.barClass}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Clean Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/60 px-3 py-2">
          <p className="text-xs sm:text-[13px] text-[var(--bento-muted)]">
            Showing{" "}
            <strong className="text-[var(--bento-text)] tabular-nums">
              {activeDeliverables.length}
            </strong>{" "}
            ready kit{activeDeliverables.length === 1 ? "" : "s"} in{" "}
            <strong className="text-[var(--bento-text)]">
              {stageFilter === "launch"
                ? "Release Day"
                : stageFilter === "post_release"
                ? "Post-Release"
                : stageFilter === "streaming_motion"
                ? "Streaming & Motion"
                : "Pre-Release"}
            </strong>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={postedDeliverables.length === 0}
              onClick={() => setShowPostedHistory((v) => !v)}
              title={
                postedDeliverables.length > 0
                  ? "View or undo previously posted deliverables"
                  : "Items appear here once you mark them as posted"
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer whitespace-nowrap tabular-nums transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                showPostedHistory
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                  : "border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] hover:border-emerald-500/50"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                {showPostedHistory
                  ? "Hide Posted"
                  : `Posted (${postedDeliverables.length})`}
              </span>
            </button>
            <button
              type="button"
              disabled={upgradingVisuals || requesting}
              onClick={() => void handleRequestKit({ forceRegenerate: true })}
              title="Re-render all campaign cards with the latest art direction and cover artwork"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 min-h-[38px] text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-color)] cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
            >
              {upgradingVisuals ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-color)] shrink-0" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{upgradingVisuals ? "Updating Cards…" : "Refresh Designs"}</span>
            </button>
            <button
              type="button"
              disabled={exportingZip || !hasUnlockedInStage}
              onClick={() => void handleDownloadZip()}
              title={
                hasUnlockedInStage
                  ? "Download unlocked deliverables in this stage as a ZIP pack"
                  : "Complete the previous step to unlock deliverables in this stage"
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 min-h-[38px] text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-color)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
            >
              {exportingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-color)] shrink-0" />
              ) : (
                <Archive className="w-3.5 h-3.5 text-[var(--accent-color)] shrink-0" />
              )}
              <span>{exportingZip ? "Building ZIP…" : "Export ZIP"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Posted History Panel (rendered immediately beneath toolbar when opened) */}
      {showPostedHistory && postedDeliverables.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/30 bg-[var(--bento-bg)] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[var(--bento-text)] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Completed &amp; Posted History ({postedDeliverables.length})</span>
            </p>
            <span className="font-mono text-[10px] uppercase text-emerald-400 font-bold">
              Auto-Archived From Active View
            </span>
          </div>
          <div className="divide-y divide-[var(--bento-border)]">
            {postedDeliverables.map((d) => (
              <div key={d.key} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[var(--bento-text)] truncate">{d.title}</p>
                  <p className="text-[11px] font-mono text-[var(--bento-subtle)]">
                    {d.stageLabel}
                    {!isAfterReleaseDayDeliverable(d) ? ` · ${d.scheduledDate}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLastCompletedInModalKey(null);
                      setPreviewItem(d);
                    }}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer hover:border-[var(--accent-color)]"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    disabled={updatingKey === d.key}
                    onClick={() => void handleStatusChange(d.key, "in_progress")}
                    title="Undo posted status if you need to correct this step without deleting your notes"
                    className="rounded-lg border border-[var(--bento-border)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                  >
                    {updatingKey === d.key ? "Saving…" : "Undo Posted"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {upgradingVisuals && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[var(--bento-text)]"
        >
          <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[var(--accent-color)]" />
          <span>
            Updating your card previews to the latest art direction and cover artwork…
          </span>
        </div>
      )}

      {/* Compact Campaign Asset Entry Cards (Full captions, hashtags, variants, share & export live in Asset Preview modal) */}
      {stageFilter === "streaming_motion" && !showPostedHistory && (
        <div className="rounded-2xl border border-[#2A2A34] bg-[#0B0B0F] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                Streaming &amp; Motion Stage
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                9:16 Reels · Canvas · DSP Storefront
              </span>
            </div>
            <p className="text-xs text-zinc-300">
              Live animated motion loops with spinning vinyl, frequency visualizers, and DSP platform lockups. Open any card to customize stage look, audio hook trim, or render video.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setGlobalStageThemeOverride(null)}
              className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold border cursor-pointer whitespace-nowrap transition-colors ${
                globalStageThemeOverride === null
                  ? "bg-theme-accent border-transparent text-white"
                  : "border-white/15 bg-white/[0.04] text-zinc-300 hover:text-white"
              }`}
            >
              Auto Mix
            </button>
            {MOTION_STAGE_THEMES.map((st) => (
              <button
                key={st.id}
                type="button"
                title={st.tagline}
                onClick={() => setGlobalStageThemeOverride(st.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold border cursor-pointer whitespace-nowrap transition-colors ${
                  globalStageThemeOverride === st.id
                    ? "bg-theme-accent border-transparent text-white"
                    : "border-white/15 bg-white/[0.04] text-zinc-300 hover:text-white"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
          {activeDeliverables.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-6 text-center space-y-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--bento-text)]">
                  All campaign deliverables in this category are marked posted
                </p>
                <p className="text-xs text-[var(--bento-muted)]">
                  Completed items automatically move out of active view into Posted History.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {seqSummary && !seqSummary.completedAll && seqSummary.currentDeliverableKey && (
                  <button
                    type="button"
                    onClick={() => handleJumpToActiveStep(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-90"
                  >
                    <span>Go to Next Unlocked Step</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {postedDeliverables.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPostedHistory(true)}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:border-emerald-500/50"
                  >
                    View Posted History ({postedDeliverables.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {activeDeliverables.map((d, idx) => {
                const itemVariants = Array.isArray(d.platformVariants) ? d.platformVariants : [];
                const primaryVar = itemVariants[0];
                const platformLabel = primaryVar?.platform || "Social Master";
                const isMotionAsset = isMotionDeliverableAsset(d);
                const hideAfterReleaseDate = isAfterReleaseDayDeliverable(d);
                const formatLabel =
                  d.videoStatus === "rendered_mp4"
                    ? `MP4 Loop${d.videoDurationSeconds ? ` · ${d.videoDurationSeconds}s` : ""}`
                    : isMotionAsset
                    ? `Motion Loop · ${primaryVar?.aspectRatio || "9:16"}`
                    : `${primaryVar?.width || d.primaryDimensions?.width || 1080}×${primaryVar?.height || d.primaryDimensions?.height || 1080} · ${primaryVar?.aspectRatio || "1:1"}`;
                const isSeqLocked = d.sequenceState === "locked";
                const isSeqUnlocked = d.sequenceState === "unlocked";
                const stepNum = typeof d.sequenceIndex === "number" ? d.sequenceIndex : idx + 1;
                const isDailyPaceLocked = isSeqUnlocked && Boolean(d.dailyPaceLocked);
                const unlockDateLabel = d.nextPostEligibleDate
                  ? formatDropDate(d.nextPostEligibleDate)
                  : "tomorrow";
                const statusText =
                  d.artistStatus === "posted"
                    ? "Posted"
                    : isSeqLocked
                    ? "Locked"
                    : isDailyPaceLocked
                    ? "Prep Next"
                    : d.artistStatus === "in_progress"
                    ? "In Progress"
                    : "Ready Today";
                const statusTextClass =
                  d.artistStatus === "posted"
                    ? "text-emerald-400"
                    : isSeqLocked
                    ? "text-[var(--bento-subtle)]"
                    : isDailyPaceLocked
                    ? "text-amber-300"
                    : d.artistStatus === "in_progress"
                    ? "text-amber-400"
                    : isSeqUnlocked && lastUnlockedKey === d.key
                    ? "text-emerald-400"
                    : "text-[var(--accent-pill-text)]";
                const isJustUnlocked = isSeqUnlocked && lastUnlockedKey === d.key;
                const quickCaptionPack = formatPlatformCaptionPack({
                  deliverableTitle: d.title,
                  stage: d.stage,
                  baseCaption: d.caption,
                  baseHashtags: d.hashtags,
                  baseCta: d.cta,
                  releaseTitle: release.title,
                  artistName: release.artistName,
                  genre: release.primaryGenre || release.genre,
                  releaseDate: hideAfterReleaseDate ? "" : release.releaseDate,
                  songStory: release.songStory,
                  artistLocation: artistDNA?.location,
                  canonicalLinks: resolveCanonicalReleaseLinks(release, d.stage),
                });
                const cardCopySnippet = (d.caption || quickCaptionPack.platformCaptions.instagram || "")
                  .split(/\n+/)
                  .map((s) => s.trim())
                  .filter(Boolean)[0] || "";

                return (
                  <article
                    key={d.key}
                    className={`group h-full rounded-2xl border p-3.5 sm:p-4 flex flex-col justify-between gap-3.5 min-w-0 transition-all duration-200 ${
                      isSeqLocked
                        ? "border-[var(--bento-border)] bg-[var(--bento-bg)]/60 opacity-80"
                        : isJustUnlocked
                        ? "border-emerald-500/80 bg-[var(--bento-bg)] ring-2 ring-emerald-500/35 shadow-[0_0_24px_-8px_rgba(16,185,129,0.55)]"
                        : isSeqUnlocked
                        ? "border-[var(--accent-border)] bg-[var(--bento-bg)] ring-1 ring-[var(--accent-color)]/25"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-white/30"
                    }`}
                  >
                    <div className="space-y-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (lastUnlockedKey === d.key) setLastUnlockedKey(null);
                          setLastCompletedInModalKey(null);
                          setPreviewItem(d);
                        }}
                        disabled={isSeqLocked}
                        className={`relative w-full aspect-square rounded-xl border border-[var(--bento-border)] bg-[#0E0E12] overflow-hidden block ${
                          isSeqLocked ? "cursor-not-allowed" : "cursor-pointer"
                        }`}
                        title={
                          isSeqLocked
                            ? `Locked — complete "${d.prerequisiteDeliverableTitle || "previous step"}" first`
                            : `Preview ${d.title}`
                        }
                      >
                        {isStreamingMotionShowcaseItem(d) && (stageFilter === "streaming_motion" || isMotionAsset) ? (
                          <div
                            className={`w-full h-full ${
                              isSeqLocked ? "grayscale opacity-45" : ""
                            }`}
                          >
                            <MotionVectorLoopPreview
                              src={d.visualPreviewUrl}
                              coverUrl={isDailyPaceLocked ? d.visualPreviewUrl : release.coverUrl || d.visualPreviewUrl}
                              alt={d.title}
                              deliverableKey={d.key}
                              releaseTitle={
                                textOverridesByKey[d.key]?.headline?.trim() || release.title || d.title
                              }
                              artistName={release.artistName || "Artist"}
                              ctaLabel={textOverridesByKey[d.key]?.cta?.trim() || d.cta}
                              motionPreset={d.motionPreset || (d.key === "streaming_canvas_banners" ? "vinyl_spin_split" : "slow_push")}
                              stageTheme={resolveStageThemeForItem(d)}
                              dspPlatforms={resolveDspsForItem(d)}
                              showDspLockup={showDspOverlayByKey[d.key] !== false}
                              aspectRatio={primaryVar?.aspectRatio || d.primaryDimensions?.aspectRatio || "9:16"}
                              durationSeconds={d.videoDurationSeconds || d.storyboard?.durationSeconds || 8}
                              accentColor={dnaAccentHex}
                              compactCardMode
                              paused={isSeqLocked}
                            />
                          </div>
                        ) : (
                          <CampaignAssetImage
                            key={d.visualPreviewUrl || d.key}
                            src={d.visualPreviewUrl}
                            alt={d.title}
                            fallbackLabel="Preview refreshing"
                            className={`w-full h-full object-contain transition-transform duration-500 ${
                              isSeqLocked
                                ? "grayscale opacity-45"
                                : "group-hover:scale-[1.03]"
                            }`}
                          />
                        )}
                        {isSeqLocked && (
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2 p-3 text-center z-20"
                          >
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/80 text-zinc-100">
                              <Lock className="w-5 h-5" />
                            </span>
                            <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                              Step {stepNum} Locked
                            </span>
                          </div>
                        )}
                        {!isSeqLocked && (isMotionAsset || isStreamingMotionShowcaseItem(d)) && (
                          <>
                            <span
                              aria-hidden="true"
                              className="absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1 rounded-lg border border-violet-400/50 bg-black/80 px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-violet-200"
                            >
                              {d.videoStatus === "rendered_mp4" ? "MP4" : "Motion"}
                            </span>
                            <span
                              aria-hidden="true"
                              className="absolute bottom-2.5 right-2.5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/80 border border-white/30 text-white"
                            >
                              {d.videoStatus === "rendered_mp4" ? (
                                <Play className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Film className="w-4 h-4" />
                              )}
                            </span>
                          </>
                        )}
                      </button>

                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                          <span className="text-[var(--accent-pill-text)] font-bold">
                            Step {String(stepNum).padStart(2, "0")}
                            {d.offsetLabel ? ` · ${d.offsetLabel}` : ""}
                          </span>
                          <span className={`font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${statusTextClass}`}>
                            {isSeqLocked && <Lock className="w-3 h-3" />}
                            {statusText}
                          </span>
                        </div>

                        <h4 className="font-['Space_Grotesk'] text-base sm:text-[17px] font-extrabold text-[var(--bento-text)] leading-snug">
                          {d.title}
                        </h4>

                        <p className="text-xs text-[var(--bento-muted)]">
                          {platformLabel} · {formatLabel}
                          {!hideAfterReleaseDate && d.scheduledDate ? ` · ${d.scheduledDate}` : ""}
                        </p>

                        {isSeqLocked ? (
                          <p className="text-xs sm:text-[13px] text-[var(--bento-subtle)] leading-relaxed">
                            Unlocks after: {d.prerequisiteDeliverableTitle || "previous step"}
                          </p>
                        ) : (
                          cardCopySnippet && (
                            <p className="text-[13px] text-[var(--bento-muted)] leading-relaxed line-clamp-2">
                              {cardCopySnippet}
                            </p>
                          )
                        )}
                      </div>
                    </div>

                    {isSeqLocked ? (
                      <button
                        type="button"
                        disabled
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/50 px-3 py-2.5 min-h-[42px] text-xs font-bold text-[var(--bento-subtle)] cursor-not-allowed whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Locked</span>
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(d)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2.5 min-h-[42px] text-xs sm:text-[13px] font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <Eye className="w-4 h-4 shrink-0" />
                          <span>Open &amp; Post</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              quickCaptionPack.platformCaptions.instagram,
                              `${d.title} full post`,
                              `card_copy_${d.key}`
                            )
                          }
                          title="Copy caption & hashtags"
                          aria-label={`Copy caption and hashtags for ${d.title}`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] px-3 py-2.5 min-h-[42px] text-xs font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap transition-colors"
                        >
                          {copiedId === `card_copy_${d.key}` ? (
                            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Copy className="w-4 h-4 shrink-0" />
                          )}
                          <span className="hidden sm:inline">
                            {copiedId === `card_copy_${d.key}` ? "Copied" : "Copy"}
                          </span>
                        </button>
                        {isSeqUnlocked && (
                          isDailyPaceLocked ? (
                            <button
                              type="button"
                              disabled
                              title={`Daily pace reached (1 post per day). Posting unlocks on ${unlockDateLabel}.`}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 min-h-[40px] text-xs font-bold text-amber-300 cursor-not-allowed whitespace-nowrap"
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>Posting unlocks {unlockDateLabel.replace(/,\s*\d{4}$/, "")}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingKey === d.key}
                              onClick={() => void handleStatusChange(d.key, "posted")}
                              title="Confirm you published today's step on your platform"
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 min-h-[40px] text-xs sm:text-[13px] font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                            >
                              {updatingKey === d.key ? (
                                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                              ) : (
                                <Check className="w-4 h-4 shrink-0" />
                              )}
                              <span>Mark Posted</span>
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {lockedList.length > 0 && (
            <div className="rounded-2xl border border-amber-500/25 bg-[var(--bento-bg)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <AttentionBeacon tone="amber" size="xs" />
                  <Clock className="w-3.5 h-3.5" />
                  <span>Awaiting Admin Approval ({lockedList.length} remaining items)</span>
                </p>
                <span className="text-[10px] font-mono text-[var(--bento-muted)]">
                  Unlocks individually as approved · Non-blocking across phases
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {lockedList.map((lk) => (
                  <div
                    key={lk.key}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/60 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="text-[var(--accent-pill-text)] font-bold">
                        {lk.offsetLabel} · {lk.stageLabel}
                      </span>
                      <span className="text-amber-400">Locked</span>
                    </div>
                    <p className="text-xs font-semibold text-[var(--bento-text)] truncate">{lk.title}</p>
                    <p className="text-[10px] text-[var(--bento-muted)] truncate">
                      {lk.lockReason || "Locked — Pending Admin Approval"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Full Asset Detail & Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewItem.title}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-4"
        >
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold tabular-nums">
                  {previewItem.stageLabel} · {previewItem.offsetLabel}
                  {!isAfterReleaseDayDeliverable(previewItem) ? ` · ${previewItem.scheduledDate}` : ""}
                </p>
                <h3 className="text-base font-bold text-[var(--bento-text)] truncate">{previewItem.title}</h3>
                {previewItem.provenanceLabel && (
                  <p className="text-[11px] text-[var(--bento-muted)]">{previewItem.provenanceLabel}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewItem.artistStatus === "posted" && (
                  <button
                    type="button"
                    disabled={updatingKey === previewItem.key}
                    onClick={() => void handleStatusChange(previewItem.key, "in_progress")}
                    title="Undo posted status if you need to correct this step without deleting your notes"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-amber-500/50 px-2.5 py-1.5 text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{updatingKey === previewItem.key ? "Saving…" : "Undo Posted"}</span>
                  </button>
                )}
                {previewItem.sequenceState === "unlocked" &&
                  (previewItem.dailyPaceLocked ? (
                    <span
                      title={
                        previewItem.dailyPaceReason ||
                        "Daily campaign limit reached — posting unlocks tomorrow."
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 whitespace-nowrap"
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Unlocks{" "}
                        {previewItem.nextPostEligibleDate
                          ? formatDropDate(previewItem.nextPostEligibleDate).replace(/,\s*\d{4}$/, "")
                          : "Tomorrow"}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingKey === previewItem.key}
                      onClick={() => void handleStatusChange(previewItem.key, "posted")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Posted</span>
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  aria-label="Close asset preview"
                  className="p-1.5 rounded-lg text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {previewItem.sequenceState === "locked" && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  This deliverable is locked in sequence. Complete and mark{" "}
                  <strong>{previewItem.prerequisiteDeliverableTitle || "the previous step"}</strong>{" "}
                  as posted to unlock downloads and tracking.
                </span>
              </div>
            )}

            {previewItem.sequenceState === "unlocked" && previewItem.dailyPaceLocked && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100 flex items-start gap-2.5">
                <Clock className="w-4 h-4 shrink-0 text-amber-300 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold text-amber-200">
                    Ready to prep — watermarked preview only until{" "}
                    {previewItem.nextPostEligibleDate
                      ? formatDropDate(previewItem.nextPostEligibleDate)
                      : "tomorrow"}
                  </p>
                  <p className="text-[11px] text-amber-100/85">
                    You already completed today&apos;s expected campaign post (1 per day). Customize poster text and prep your caption now — clean artwork downloads and social sharing unlock tomorrow.
                  </p>
                </div>
              </div>
            )}

            {lastCompletedInModalKey === previewItem.key &&
              previewItem.artistStatus === "posted" &&
              (() => {
                const nextKey = pkg?.sequentialProgress?.currentDeliverableKey;
                const nextDeliverable = nextKey
                  ? deliverables.find((d) => d.key === nextKey)
                  : undefined;
                if (!nextDeliverable) {
                  return (
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span>All campaign deliverables in this sequence are marked posted!</span>
                    </div>
                  );
                }
                return (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span className="truncate">
                        Posted! Next unlocked: <strong>{nextDeliverable.title}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLastCompletedInModalKey(null);
                        setStageFilter(findStageForDeliverable(nextDeliverable));
                        setPreviewItem(nextDeliverable);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Next Step</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })()}

            {(() => {
              const isPrepPreview =
                previewItem.sequenceState === "unlocked" && Boolean(previewItem.dailyPaceLocked);
              const activeVar = resolveActiveVariant(
                previewItem,
                selectedVariantByKey[previewItem.key]
              );
              const cacheKey = buildPreviewCacheKey(previewItem, activeVar?.id);
              const cachedBlobUrl = variantBlobUrls[cacheKey];
              const awaitingPrepWatermark =
                isPrepPreview && !cachedBlobUrl && prepPreviewErrorKey !== cacheKey;
              const isShowcaseMotion = isStreamingMotionShowcaseItem(previewItem);
              const hasRenderedMp4 = Boolean(
                previewItem.videoStatus === "rendered_mp4" && previewItem.videoPreviewUrl
              );
              const selectedPreviewMode =
                previewStageModeByKey[previewItem.key] ||
                (hasRenderedMp4 ? "mp4" : isShowcaseMotion ? "stage" : "stage");
              const ov = activeOverridesForItem(previewItem.key);
              const liveProgressPctModal =
                hookDurationSec > 0 && isPlayingHook
                  ? Math.min(100, Math.max(4, ((hookCurrentSec - hookStartSec) / hookDurationSec) * 100))
                  : 36;
              return (
                <div
                  onContextMenu={(e) => {
                    if (isPrepPreview) e.preventDefault();
                  }}
                  className="relative rounded-xl border border-[var(--bento-border)] bg-black p-3 flex flex-col items-center justify-center gap-3 overflow-hidden"
                >
                  {(hasRenderedMp4 || previewItem.key === "youtube_visualizer_thumb") && (
                    <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#121216] p-1 self-end z-20">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewStageModeByKey((prev) => ({
                            ...prev,
                            [previewItem.key]: "stage",
                          }))
                        }
                        className={`rounded-md px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                          selectedPreviewMode === "stage"
                            ? "bg-theme-accent text-white"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        Live Animated Stage
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewStageModeByKey((prev) => ({
                            ...prev,
                            [previewItem.key]: "mp4",
                          }))
                        }
                        className={`rounded-md px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                          selectedPreviewMode === "mp4"
                            ? "bg-theme-accent text-white"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {hasRenderedMp4 ? "Rendered MP4" : "Poster Still"}
                      </button>
                    </div>
                  )}

                  {hasRenderedMp4 && selectedPreviewMode === "mp4" ? (
                    <div className="w-full flex flex-col items-center gap-2">
                      <div className="relative inline-flex items-center justify-center rounded overflow-hidden">
                        <video
                          key={previewItem.videoPreviewUrl}
                          controls
                          controlsList={isPrepPreview ? "nodownload" : undefined}
                          autoPlay
                          muted
                          playsInline
                          loop
                          preload="metadata"
                          poster={previewItem.visualPreviewUrl}
                          src={previewItem.videoPreviewUrl}
                          className="max-h-80 w-auto max-w-full rounded border border-zinc-800 bg-zinc-950"
                        />
                        {isPrepPreview && (
                          <PrepWatermarkOverlay unlockDate={previewItem.nextPostEligibleDate} />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-mono text-purple-300 tabular-nums">
                        <Film className="w-3 h-3" />
                        <span>
                          Rendered MP4 · {previewItem.videoWidth || 720}×{previewItem.videoHeight || 1280}
                          {previewItem.videoDurationSeconds ? ` · ${previewItem.videoDurationSeconds}s` : ""}
                          {previewItem.audioSection ? ` · ${previewItem.audioSection.replace(/_/g, " ").toUpperCase()} @ ${formatSecondsTimecode(previewItem.audioStartSeconds || 0)}` : ""}
                          {previewItem.videoHasAudio ? " · Track Audio Muxed" : " · Silent Motion Loop"}
                        </span>
                      </div>
                    </div>
                  ) : isShowcaseMotion && selectedPreviewMode === "stage" ? (
                    <div className="relative w-full flex flex-col items-center justify-center">
                      <MotionVectorLoopPreview
                        src={
                          awaitingPrepWatermark
                            ? undefined
                            : cachedBlobUrl || previewItem.visualPreviewUrl
                        }
                        coverUrl={
                          isPrepPreview
                            ? cachedBlobUrl || undefined
                            : release.coverUrl || cachedBlobUrl || previewItem.visualPreviewUrl
                        }
                        alt={previewItem.title}
                        deliverableKey={previewItem.key}
                        releaseTitle={ov.headline || release.title || previewItem.title}
                        artistName={release.artistName || "Artist"}
                        ctaLabel={ov.cta || previewItem.cta}
                        motionPreset={hookMotionPreset}
                        stageTheme={resolveStageThemeForItem(previewItem)}
                        dspPlatforms={resolveDspsForItem(previewItem)}
                        showDspLockup={showDspOverlayByKey[previewItem.key] !== false}
                        aspectRatio={activeVar?.aspectRatio || previewItem.primaryDimensions?.aspectRatio || "9:16"}
                        durationSeconds={hookDurationSec}
                        accentColor={dnaAccentHex}
                        loading={loadingVariant || awaitingPrepWatermark}
                        audioPlaying={isPlayingHook}
                        audioProgressPct={liveProgressPctModal}
                        audioTimeLabel={
                          isPlayingHook
                            ? formatSecondsTimecode(Math.max(0, hookCurrentSec - hookStartSec))
                            : formatSecondsTimecode(Math.min(hookDurationSec, 3))
                        }
                      />
                      {isPrepPreview && !cachedBlobUrl && prepPreviewErrorKey === cacheKey && (
                        <PrepWatermarkOverlay unlockDate={previewItem.nextPostEligibleDate} />
                      )}
                    </div>
                  ) : (
                    <div className="relative flex items-center justify-center min-h-[220px] max-h-80 w-full overflow-hidden">
                      {(loadingVariant || awaitingPrepWatermark) && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-30 backdrop-blur-xs">
                          <div className="flex items-center gap-2 text-xs font-mono text-white/90">
                            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-color)]" />
                            <span>
                              {isPrepPreview ? "Loading prep preview…" : "Rendering format preview…"}
                            </span>
                          </div>
                        </div>
                      )}
                      {!awaitingPrepWatermark && (
                        <div className="relative inline-flex items-center justify-center max-h-80 max-w-full overflow-hidden rounded">
                          <CampaignAssetImage
                            src={cachedBlobUrl || previewItem.visualPreviewUrl}
                            alt={previewItem.title}
                            fallbackLabel="Preview unavailable"
                            className={`max-h-80 object-contain rounded transition-all duration-200 ${
                              isPrepPreview ? "select-none pointer-events-none" : ""
                            }`}
                          />
                          {(() => {
                            const placementOv = textOverridesByKey[previewItem.key];
                            if (!placementOv?.showCustomPlacement) return null;
                            const pos = placementOv.headlinePosition || "bottom";
                            const align = placementOv.headlineAlign || "center";
                            const sizeCls =
                              placementOv.headlineScale === "sm"
                                ? "text-sm"
                                : placementOv.headlineScale === "lg"
                                ? "text-xl"
                                : "text-base";
                            const posCls =
                              pos === "top"
                                ? "top-0 bg-gradient-to-b from-black/80 via-black/55 to-transparent pt-3 pb-6"
                                : pos === "center"
                                ? "inset-y-0 flex flex-col justify-center bg-black/45 px-4"
                                : "bottom-0 bg-gradient-to-t from-black/85 via-black/60 to-transparent pb-3 pt-6";
                            const alignCls =
                              align === "left"
                                ? "text-left"
                                : align === "right"
                                ? "text-right"
                                : "text-center";
                            return (
                              <div
                                className={`pointer-events-none absolute inset-x-0 px-3 ${posCls} ${alignCls}`}
                              >
                                <p
                                  className={`font-['Space_Grotesk'] font-extrabold uppercase tracking-tight text-white drop-shadow ${sizeCls} leading-tight`}
                                >
                                  {(placementOv.headline?.trim() || previewItem.headline || release.title).toUpperCase()}
                                </p>
                                {placementOv.cta?.trim() && (
                                  <p
                                    className="mt-1 font-mono text-[10px] font-bold uppercase tracking-widest"
                                    style={{ color: dnaAccentHex || "#FF4D00" }}
                                  >
                                    {placementOv.cta.trim().toUpperCase()}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                      {isPrepPreview && !cachedBlobUrl && prepPreviewErrorKey === cacheKey && (
                        <PrepWatermarkOverlay unlockDate={previewItem.nextPostEligibleDate} />
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {Array.isArray(previewItem.platformVariants) && previewItem.platformVariants.length > 0 && (() => {
              const previewVariants = previewItem.platformVariants;
              const selectedVariant = resolveActiveVariant(
                previewItem,
                selectedVariantByKey[previewItem.key]
              );
              const selectedId = selectedVariant?.id;
              const isExportRequirementFulfilled =
                previewItem.artistStatus === "posted" ||
                Boolean(exportedKeys[previewItem.key]) ||
                previewItem.videoStatus === "rendered_mp4";
              return (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-[var(--bento-text)]">
                      {isMotionDeliverableItem(previewItem)
                        ? "Motion Aspect Ratio & Framing"
                        : "Platform Export Formats"}
                    </p>
                    {!isMotionDeliverableItem(previewItem) && (
                      <span
                        className={`font-mono text-[9.5px] uppercase tracking-wider ${
                          isExportRequirementFulfilled
                            ? "text-emerald-400"
                            : "text-[var(--bento-subtle)]"
                        }`}
                      >
                        {isExportRequirementFulfilled
                          ? "1:1 Export Fulfilled · 4:5 & 9:16 Locked"
                          : "1:1 Active · 4:5 & 9:16 Locked"}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {previewVariants.map((v) => {
                      const locked = isLockedPlatformFormat(previewItem, v);
                      const isSelected = !locked && selectedId === v.id;
                      const showFulfilledGlow = locked && isExportRequirementFulfilled;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={locked}
                          aria-disabled={locked}
                          title={
                            showFulfilledGlow
                              ? "Export requirement fulfilled — format remains locked while X · 1:1 (1080×1080) is active"
                              : locked
                              ? "Format locked — X · 1:1 (1080×1080) is currently active"
                              : `${v.platform} · ${v.aspectRatio} (${v.width}×${v.height})`
                          }
                          onClick={() => {
                            if (locked) return;
                            setSelectedVariantByKey((prev) => ({
                              ...prev,
                              [previewItem.key]: v.id,
                            }));
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-bold transition-colors ${
                            showFulfilledGlow
                              ? "kh-locked-export-glow border border-emerald-500/45 bg-emerald-500/[0.08] text-emerald-300/90 opacity-90 cursor-not-allowed"
                              : locked
                              ? "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-subtle)] opacity-60 cursor-not-allowed"
                              : isSelected
                              ? "bg-theme-accent text-white cursor-pointer"
                              : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                          }`}
                        >
                          {locked && (
                            <Lock
                              className={`w-3 h-3 shrink-0 ${
                                showFulfilledGlow ? "text-emerald-400" : ""
                              }`}
                            />
                          )}
                          <span>
                            {v.platform} · {v.aspectRatio} ({v.width}×{v.height})
                          </span>
                          {locked && (
                            <span
                              className={`font-mono text-[9px] uppercase tracking-wider ${
                                showFulfilledGlow ? "text-emerald-400" : "opacity-80"
                              }`}
                            >
                              Locked
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {selectedVariant && (
                    <p className="text-[11px] font-mono text-[var(--bento-muted)]">
                      {selectedVariant.placement} — {selectedVariant.notes}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* DNA-Synced Poster Text Customization (no redundant theme/color selection) */}
            {(() => {
              const currentTextOverrides = textOverridesByKey[previewItem.key] || {};
              const hideReleaseDateField = isAfterReleaseDayDeliverable(previewItem);
              const hasTextOverride = Boolean(
                currentTextOverrides.headline ||
                  (!hideReleaseDateField && currentTextOverrides.releaseDate) ||
                  currentTextOverrides.cta
              );
              const dnaPalette = syncedPaletteList.slice(0, 5);
              return (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--bento-text)]">
                      <Palette className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                      <span>Poster Text</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-emerald-400">
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        <span>
                          {activeVisualIdentity.source === "approved"
                            ? `Synced · ${activeVisualIdentity.directionName}`
                            : activeVisualIdentity.source === "selected_style"
                              ? `Synced · ${activeVisualIdentity.directionName}`
                              : "Synced with Artist DNA"}
                        </span>
                        {dnaPalette.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 ml-0.5">
                            {dnaPalette.map((hex, i) => (
                              <span
                                key={`${hex}_${i}`}
                                title={hex}
                                className="w-2 h-2 rounded-full border border-white/25"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        )}
                      </span>
                      {hasTextOverride && (
                        <button
                          type="button"
                          onClick={() =>
                            setTextOverridesByKey((prev) => {
                              const next = { ...prev };
                              delete next[previewItem.key];
                              return next;
                            })
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset Text</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className={`grid grid-cols-1 ${hideReleaseDateField ? "sm:grid-cols-2" : "sm:grid-cols-3"} gap-2`}>
                    <label className="space-y-1">
                      <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                        Headline
                      </span>
                      <input
                        type="text"
                        maxLength={96}
                        value={currentTextOverrides.headline ?? ""}
                        placeholder={previewItem.headline}
                        onChange={(e) =>
                          setTextOverridesByKey((prev) => ({
                            ...prev,
                            [previewItem.key]: {
                              ...prev[previewItem.key],
                              headline: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--bento-text)] placeholder:text-[var(--bento-subtle)] focus:border-[var(--accent-color)] focus:outline-none"
                      />
                    </label>
                    {!hideReleaseDateField && (
                      <label className="space-y-1">
                        <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                          Release Date
                        </span>
                        <input
                          type="text"
                          maxLength={32}
                          value={currentTextOverrides.releaseDate ?? ""}
                          placeholder={release.releaseDate || "2026-01-01"}
                          onChange={(e) =>
                            setTextOverridesByKey((prev) => ({
                              ...prev,
                              [previewItem.key]: {
                                ...prev[previewItem.key],
                                releaseDate: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--bento-text)] placeholder:text-[var(--bento-subtle)] focus:border-[var(--accent-color)] focus:outline-none"
                        />
                      </label>
                    )}
                    <label className="space-y-1">
                      <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                        CTA Label
                      </span>
                      <input
                        type="text"
                        maxLength={36}
                        value={currentTextOverrides.cta ?? ""}
                        placeholder={previewItem.cta || "PRE-SAVE NOW"}
                        onChange={(e) =>
                          setTextOverridesByKey((prev) => ({
                            ...prev,
                            [previewItem.key]: {
                              ...prev[previewItem.key],
                              cta: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--bento-text)] placeholder:text-[var(--bento-subtle)] focus:border-[var(--accent-color)] focus:outline-none"
                      />
                    </label>
                  </div>

                  {/* Headline Placement Overlay Controls */}
                  {!isMotionDeliverableItem(previewItem) && (
                    <div className="pt-2 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(currentTextOverrides.showCustomPlacement)}
                          onChange={(e) =>
                            setTextOverridesByKey((prev) => ({
                              ...prev,
                              [previewItem.key]: {
                                ...prev[previewItem.key],
                                showCustomPlacement: e.target.checked,
                                headlinePosition: prev[previewItem.key]?.headlinePosition || "bottom",
                                headlineAlign: prev[previewItem.key]?.headlineAlign || "center",
                                headlineScale: prev[previewItem.key]?.headlineScale || "md",
                              },
                            }))
                          }
                          className="accent-[var(--accent-color)]"
                        />
                        <span>Custom Headline Overlay</span>
                      </label>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(["top", "center", "bottom"] as const).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() =>
                              setTextOverridesByKey((prev) => ({
                                ...prev,
                                [previewItem.key]: {
                                  ...prev[previewItem.key],
                                  showCustomPlacement: true,
                                  headlinePosition: pos,
                                },
                              }))
                            }
                            className={`rounded-md border px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                              (currentTextOverrides.headlinePosition || "bottom") === pos &&
                              currentTextOverrides.showCustomPlacement
                                ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                                : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                            }`}
                          >
                            {pos}
                          </button>
                        ))}
                        <span className="text-[var(--bento-border)]">|</span>
                        {(["left", "center", "right"] as const).map((al) => (
                          <button
                            key={al}
                            type="button"
                            onClick={() =>
                              setTextOverridesByKey((prev) => ({
                                ...prev,
                                [previewItem.key]: {
                                  ...prev[previewItem.key],
                                  showCustomPlacement: true,
                                  headlineAlign: al,
                                },
                              }))
                            }
                            className={`rounded-md border px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                              (currentTextOverrides.headlineAlign || "center") === al &&
                              currentTextOverrides.showCustomPlacement
                                ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                                : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                            }`}
                          >
                            {al[0]}
                          </button>
                        ))}
                        <span className="text-[var(--bento-border)]">|</span>
                        {(["sm", "md", "lg"] as const).map((sc) => (
                          <button
                            key={sc}
                            type="button"
                            onClick={() =>
                              setTextOverridesByKey((prev) => ({
                                ...prev,
                                [previewItem.key]: {
                                  ...prev[previewItem.key],
                                  showCustomPlacement: true,
                                  headlineScale: sc,
                                },
                              }))
                            }
                            className={`rounded-md border px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                              (currentTextOverrides.headlineScale || "md") === sc &&
                              currentTextOverrides.showCustomPlacement
                                ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                                : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                            }`}
                          >
                            {sc}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Motion Stage Design, DSP Logos & Audio Hook Studio */}
            {isStreamingMotionShowcaseItem(previewItem) && (() => {
              const effectiveTotalDur = Math.max(
                hookDurationSec + 5,
                hookTrackDuration || primaryTrackDurationHint || 180
              );
              const maxStartSec = Math.max(0, effectiveTotalDur - hookDurationSec);
              const clampedStart = Math.min(maxStartSec, Math.max(0, hookStartSec));
              const sliceEndSec = clampedStart + hookDurationSec;
              const liveProgressPct =
                hookDurationSec > 0
                  ? Math.min(100, Math.max(0, ((hookCurrentSec - clampedStart) / hookDurationSec) * 100))
                  : 0;
              const activeTheme = resolveStageThemeForItem(previewItem);
              const activeDsps = resolveDspsForItem(previewItem);
              const showDsps = showDspOverlayByKey[previewItem.key] !== false;
              const isSeqLockedStudio = previewItem.sequenceState === "locked";
              const isPrepLockedStudio =
                previewItem.sequenceState === "unlocked" && Boolean(previewItem.dailyPaceLocked);

              return (
                <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--bento-bg)] p-3 sm:p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--bento-text)]">
                      <Sliders className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                      <span>Motion Stage, DSP Logos &amp; Audio Hook</span>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)] tabular-nums">
                      {formatSecondsTimecode(clampedStart)} → {formatSecondsTimecode(sliceEndSec)} · {hookDurationSec}s
                    </span>
                  </div>

                  {/* Stage Design Theme Switcher */}
                  <div className="space-y-1.5">
                    <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                      Animated Stage Style
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {MOTION_STAGE_THEMES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setMotionStageByKey((prev) => ({
                              ...prev,
                              [previewItem.key]: st.id,
                            }));
                            setPreviewStageModeByKey((prev) => ({
                              ...prev,
                              [previewItem.key]: "stage",
                            }));
                          }}
                          className={`rounded-lg px-2 py-1.5 text-[10.5px] font-bold border cursor-pointer transition-colors text-center whitespace-nowrap ${
                            activeTheme === st.id
                              ? "bg-theme-accent border-transparent text-white"
                              : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* DSP Platform Logos Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                        DSP Platform Logos (Up to 4)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setShowDspOverlayByKey((prev) => ({
                            ...prev,
                            [previewItem.key]: !showDsps,
                          }))
                        }
                        className="text-[10px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                      >
                        {showDsps ? "Hide Logos" : "Show Logos"}
                      </button>
                    </div>
                    {showDsps && (
                      <div className="flex flex-wrap gap-1.5">
                        {STREAMING_DSP_CHOICES.map((dspId) => {
                          const isSelected = activeDsps.includes(dspId);
                          const meta = DSP_PLATFORM_CATALOG[dspId];
                          return (
                            <button
                              key={dspId}
                              type="button"
                              onClick={() => {
                                setMotionDspsByKey((prev) => {
                                  const curr = prev[previewItem.key] || activeDsps;
                                  if (curr.includes(dspId)) {
                                    if (curr.length <= 1) return prev;
                                    return {
                                      ...prev,
                                      [previewItem.key]: curr.filter((x) => x !== dspId),
                                    };
                                  }
                                  const next = [...curr.slice(-3), dspId];
                                  return { ...prev, [previewItem.key]: next };
                                });
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                                isSelected
                                  ? "border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--bento-text)]"
                                  : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] opacity-75 hover:opacity-100"
                              }`}
                            >
                              <DspPlatformIcon platform={dspId} className="w-3 h-3 shrink-0" />
                              <span>{meta.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {!primaryAudioAssetId ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
                      <Music className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                      <span>
                        Attach Master Audio (or click Use Sample MP3 in Release Details) to audition and mux your track hook.
                      </span>
                    </div>
                  ) : (
                    <>
                      {/* Section Presets */}
                      <div className="space-y-1.5">
                        <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                          Song Section Hook
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              { id: "intro", label: "Intro" },
                              { id: "verse", label: "Verse" },
                              { id: "chorus", label: "Chorus" },
                              { id: "drop", label: "Drop" },
                              { id: "bridge", label: "Bridge" },
                              { id: "outro", label: "Outro" },
                              { id: "custom", label: "Custom" },
                            ] as const
                          ).map((sec) => (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => handleSelectHookPreset(sec.id)}
                              className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                                hookSection === sec.id
                                  ? "bg-theme-accent text-white"
                                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                              }`}
                            >
                              {sec.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Start Time Scrubber & Audition Player */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                            Start Point ({formatSecondsTimecode(clampedStart)} / {formatSecondsTimecode(effectiveTotalDur)})
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[9px] text-[var(--bento-muted)] tabular-nums">
                            <Volume2 className="w-3 h-3 text-[var(--accent-color)]" />
                            {isPlayingHook
                              ? `Playing ${formatSecondsTimecode(hookCurrentSec)}`
                              : "Ready to audition"}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={isLoadingHookAudio}
                            onClick={() => void handleToggleHookPlayback()}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer shrink-0 transition-colors disabled:opacity-50 ${
                              isPlayingHook
                                ? "border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                                : "bg-theme-accent text-white"
                            }`}
                          >
                            {isLoadingHookAudio ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isPlayingHook ? (
                              <Square className="w-2.5 h-2.5 fill-current" />
                            ) : (
                              <Play className="w-3 h-3 fill-current" />
                            )}
                            <span>{isPlayingHook ? "Stop" : "Play Hook"}</span>
                          </button>

                          <div className="flex-1 space-y-1 min-w-0">
                            <input
                              type="range"
                              aria-label="Audio hook start time in seconds"
                              min={0}
                              max={maxStartSec}
                              step={1}
                              value={clampedStart}
                              onChange={(e) => {
                                const nextSec = Number(e.target.value);
                                setHookSection("custom");
                                setHookStartSec(nextSec);
                                setHookCurrentSec(nextSec);
                                if (hookAudioRef.current && isPlayingHook) {
                                  hookAudioRef.current.currentTime = nextSec;
                                }
                              }}
                              className="w-full accent-[var(--accent-color)] cursor-pointer"
                            />
                            <div className="h-1 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                              <div
                                className="h-full bg-[var(--accent-color)] transition-all duration-150"
                                style={{ width: `${isPlayingHook ? liveProgressPct : 0}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Clip Length & Motion Style + Render Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div className="space-y-1">
                      <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                        Clip Duration
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {[6, 8, 10, 12, 15].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => {
                              setHookDurationSec(sec);
                              if (hookTrackDuration > 0 && hookStartSec + sec > hookTrackDuration) {
                                setHookStartSec(Math.max(0, hookTrackDuration - sec));
                              }
                            }}
                            className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer tabular-nums ${
                              hookDurationSec === sec
                                ? "bg-theme-accent text-white"
                                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="space-y-1">
                      <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--bento-subtle)]">
                        Motion Direction
                      </span>
                      <select
                        value={hookMotionPreset}
                        onChange={(e) => setHookMotionPreset(e.target.value as MotionPreset)}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] cursor-pointer"
                      >
                        <option value="slow_push">Slow Push (Atmospheric)</option>
                        <option value="beat_pulse_cut">Beat Pulse Cut</option>
                        <option value="vinyl_spin_split">Vinyl Spin Split</option>
                        <option value="detail_macro_pan">Macro Detail Pan</option>
                        <option value="widescreen_glide">Widescreen Glide</option>
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
                    <span className="text-[10px] text-[var(--bento-muted)]">
                      Export the live animated DSP stage clip or render an audio-muxed MP4.
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={recordingLiveWebm || isSeqLockedStudio || isPrepLockedStudio}
                        onClick={() => void handleRecordLiveStageClip(previewItem)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-color)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {recordingLiveWebm ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-color)]" />
                        ) : (
                          <Download className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                        )}
                        <span>
                          {recordingLiveWebm
                            ? `Recording ${recordingProgressPct}%`
                            : "Export Live Clip (.webm)"}
                        </span>
                      </button>

                      {isMotionDeliverableItem(previewItem) && (
                        <button
                          type="button"
                          disabled={renderingMotion}
                          onClick={() => void handleRenderMotionMp4(previewItem)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {renderingMotion ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Film className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {renderingMotion
                              ? "Rendering MP4…"
                              : previewItem.videoStatus === "rendered_mp4"
                              ? "Re-render Motion MP4"
                              : "Render Motion MP4"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {previewItem.storyboard && (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2 text-xs">
                <p className="font-bold text-[var(--bento-text)]">
                  Shot-by-Shot Storyboard ({previewItem.storyboard.durationSeconds}s)
                </p>
                {previewItem.storyboard.shots.map((s, idx) => (
                  <div key={idx} className="text-[11px] text-[var(--bento-muted)]">
                    <span className="font-mono font-bold text-[var(--accent-pill-text)] mr-1.5">
                      [{s.timecode}]
                    </span>
                    <span>{s.visualAction} — </span>
                    <span className="italic">&ldquo;{s.textOverlay}&rdquo;</span>
                  </div>
                ))}
              </div>
            )}

            {/* Social Post Composer: Big Readable Captions, Organized Hashtag Clusters & Direct-to-App Share */}
            {(() => {
              const activePlat = (captionPlatformByKey[previewItem.key] || "instagram") as
                | "instagram"
                | "tiktok"
                | "x"
                | "threads"
                | "youtube";
              const hideAfterReleaseDate = isAfterReleaseDayDeliverable(previewItem);
              const richPack = formatPlatformCaptionPack({
                deliverableTitle: previewItem.title,
                stage: previewItem.stage,
                baseCaption: previewItem.caption,
                baseHashtags: previewItem.hashtags,
                baseCta: previewItem.cta,
                releaseTitle: release.title,
                artistName: release.artistName,
                genre: release.primaryGenre || release.genre,
                releaseDate: hideAfterReleaseDate ? "" : release.releaseDate,
                songStory: release.songStory,
                artistLocation: artistDNA?.location,
                canonicalLinks: resolveCanonicalReleaseLinks(release, previewItem.stage),
              });
              const hashtagInfo = organizeHashtagClusters({
                artistName: release.artistName,
                releaseTitle: release.title,
                genre: release.primaryGenre || release.genre,
                artistLocation: artistDNA?.location,
                stage: previewItem.stage,
                baseHashtags: previewItem.hashtags,
              });
              const allTagsList = hashtagInfo.all;
              const activeText =
                richPack.platformCaptions[activePlat] ||
                previewItem.platformCaptions?.[activePlat] ||
                previewItem.caption;

              const activeVar = resolveActiveVariant(
                previewItem,
                selectedVariantByKey[previewItem.key]
              );
              const activeVarId = activeVar?.id;
              const canonicalLinks = resolveCanonicalReleaseLinks(release, previewItem.stage);
              const fallbackOrigin =
                typeof window !== "undefined" ? window.location.origin : "https://keedohub.com";
              const shareUrl = /^https?:\/\//i.test(previewItem.smartLinkUrl || "")
                ? previewItem.smartLinkUrl
                : /^https?:\/\//i.test(canonicalLinks.activeLinkForStage || "")
                ? canonicalLinks.activeLinkForStage
                : canonicalLinks.publicHubPath
                ? `${fallbackOrigin}${canonicalLinks.publicHubPath}`
                : fallbackOrigin;
              const fullShareText = `${activeText}${
                allTagsList.length && !activeText.includes(allTagsList[0])
                  ? `\n\n${allTagsList.join(" ")}`
                  : ""
              }${shareUrl && !activeText.includes(shareUrl) ? `\n${shareUrl}` : ""}`.trim();
              const xBaseText = (richPack.platformCaptions.x || activeText || previewItem.headline || previewItem.title)
                .replace(/\n{3,}/g, "\n\n")
                .trim()
                .slice(0, 235);
              const shareTargets = buildSocialShareTargets({
                fullText: fullShareText,
                xText: xBaseText,
                shareUrl,
              });

              const isMotionAsset = isMotionDeliverableItem(previewItem);
              const hasMp4 = previewItem.videoStatus === "rendered_mp4";
              const mediaFmt: "mp4" | "png" = hasMp4 ? "mp4" : "png";
              const mediaLabel = hasMp4
                ? "MP4 Motion Loop"
                : isMotionAsset
                ? "MP4 Motion Loop"
                : activeVar
                ? `${activeVar.aspectRatio} PNG`
                : "PNG";

              const isSeqLockedItem = previewItem.sequenceState === "locked";
              const isPrepLockedItem =
                previewItem.sequenceState === "unlocked" && Boolean(previewItem.dailyPaceLocked);
              const isShareLocked = isSeqLockedItem || isPrepLockedItem;
              const shareUnlockLabel = previewItem.nextPostEligibleDate
                ? formatDropDate(previewItem.nextPostEligibleDate)
                : "tomorrow";
              const shareLockedTitle = isSeqLockedItem
                ? `Locked — complete "${previewItem.prerequisiteDeliverableTitle || "the previous step"}" first`
                : `Ready to prep — sharing unlocks on ${shareUnlockLabel}`;

              const handlePlatformDirectLaunch = (platId: DirectSharePlatformId) => {
                const target = shareTargets[platId];
                if (target.requiresMediaDownload && !(isMotionAsset && !hasMp4)) {
                  void handleCopy(
                    fullShareText,
                    `Post copied & ${mediaLabel} saved — opening ${target.label}`,
                    `share_${platId}_${previewItem.key}`
                  );
                  void handleDownloadExport(previewItem, mediaFmt, hasMp4 ? undefined : activeVarId);
                } else {
                  void handleCopy(
                    fullShareText,
                    isMotionAsset && !hasMp4 && target.requiresMediaDownload
                      ? `Post copied — render MP4 below for ${target.label} video`
                      : `Post copied — opening ${target.label} composer`,
                    `share_${platId}_${previewItem.key}`
                  );
                }
                launchDirectSocialComposer(target);
              };

              const shareButtonConfigs: Array<{
                id: DirectSharePlatformId;
                bgClass: string;
                icon: React.ReactNode;
              }> = [
                {
                  id: "instagram",
                  bgClass: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="5" />
                      <circle cx="12" cy="12" r="4" />
                      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                    </svg>
                  ),
                },
                {
                  id: "tiktok",
                  bgClass: "bg-neutral-900 border border-white/20 text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
                    </svg>
                  ),
                },
                {
                  id: "x",
                  bgClass: "bg-black border border-white/20 text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
                    </svg>
                  ),
                },
                {
                  id: "threads",
                  bgClass: "bg-zinc-900 border border-white/20 text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M19 12c0-4.4-3-7-7-7s-7 2.8-7 7 2.8 7 7 7c2.4 0 4.3-.8 5.5-2" />
                      <path d="M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" />
                      <path d="M14.5 12v1.5c0 1.4 1.1 2.2 2.2 2.2 1.3 0 2.3-1.2 2.3-3.7" />
                    </svg>
                  ),
                },
                {
                  id: "whatsapp",
                  bgClass: "bg-[#16A34A] text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M12.04 2a9.93 9.93 0 0 0-8.48 15.14L2 22l5-1.31a9.94 9.94 0 0 0 5.04 1.36h.01c5.48 0 9.95-4.47 9.95-9.95A9.95 9.95 0 0 0 12.04 2Zm5.79 14.12c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1-2.41.26-.29.58-.36.77-.36h.55c.18 0 .42-.07.65.5.24.58.82 2 .89 2.15.07.14.12.31.02.51-.1.2-.15.32-.29.49-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.74 1.22 1.6 1.98 1.1.98 2.02 1.29 2.31 1.43.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.68.79 1.97.94.29.14.48.21.55.34.07.12.07.72-.17 1.4Z" />
                    </svg>
                  ),
                },
                {
                  id: "facebook",
                  bgClass: "bg-[#1877F2] text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.3-1.5 1.6-1.5h1.7V4.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.2H7.5V14h2.7v8h3.3Z" />
                    </svg>
                  ),
                },
                {
                  id: "youtube",
                  bgClass: "bg-[#DC2626] text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9A28.4 28.4 0 0 0 2 12a28.4 28.4 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28.4 28.4 0 0 0 22 12a28.4 28.4 0 0 0-.4-4.8ZM10 15.2V8.8L15.4 12 10 15.2Z" />
                    </svg>
                  ),
                },
                {
                  id: "telegram",
                  bgClass: "bg-[#229ED9] text-white",
                  icon: (
                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M21.4 4.6 3.5 11.5c-.8.3-.8 1.4 0 1.7l4.6 1.4 1.8 5.4c.2.7 1.1.9 1.6.3l2.5-2.6 4.7 3.5c.7.5 1.6.1 1.8-.7l2.5-14.4c.2-.9-.7-1.8-1.6-1.5Zm-3.6 3.8-7.4 6.6-.3 3.2-1.2-3.9 8.9-5.9Z" />
                    </svg>
                  ),
                },
              ];

              return (
                <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 sm:p-5 space-y-4">
                  {/* Platform Caption Tabs */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <h4 className="font-['Space_Grotesk'] text-sm sm:text-base font-extrabold text-[var(--bento-text)]">
                        Ready-to-Post Caption
                      </h4>
                      {previewItem.suggestedTimeLocal && (
                        <p className="text-xs text-[var(--accent-pill-text)] font-medium mt-0.5 tabular-nums">
                          Best window: {!hideAfterReleaseDate ? `${previewItem.scheduledDate} · ` : ""}
                          {previewItem.suggestedTimeLocal} ({(previewItem.timezone || scheduleTimezone).split("/").pop()?.replace(/_/g, " ")})
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bento-bg)] p-1 border border-[var(--bento-border)]">
                      {(
                        [
                          { id: "instagram", label: "Instagram" },
                          { id: "tiktok", label: "TikTok" },
                          { id: "x", label: "X" },
                          { id: "threads", label: "Threads" },
                          { id: "youtube", label: "YouTube" },
                        ] as const
                      ).map((plat) => (
                        <button
                          key={plat.id}
                          type="button"
                          onClick={() =>
                            setCaptionPlatformByKey((prev) => ({ ...prev, [previewItem.key]: plat.id }))
                          }
                          className={`rounded-lg px-2.5 py-1.5 min-h-[34px] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                            activePlat === plat.id
                              ? "bg-theme-accent text-white shadow-sm"
                              : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                          }`}
                        >
                          {plat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Large Readable Caption Body */}
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-2.5">
                    {previewItem.headline && (
                      <p className="font-['Space_Grotesk'] text-base sm:text-lg font-extrabold text-[var(--bento-text)] leading-snug">
                        {previewItem.headline}
                      </p>
                    )}
                    <p className="text-sm sm:text-[15px] text-[var(--bento-text)]/90 leading-[1.7] whitespace-pre-line">
                      {activeText}
                    </p>
                  </div>

                  {/* Organized Hashtag Clusters */}
                  {hashtagInfo.groups.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--bento-subtle)]">
                          Organized Hashtags ({allTagsList.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(allTagsList.join(" "), "All hashtags", `prev_tags_all_${previewItem.key}`)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                        >
                          {copiedId === `prev_tags_all_${previewItem.key}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>Copy All Hashtags</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {hashtagInfo.groups.map((group) => (
                          <div
                            key={group.label}
                            className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/80 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-[var(--bento-subtle)]">
                                {group.label}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopy(
                                    group.tags.join(" "),
                                    `${group.label} hashtags`,
                                    `prev_grp_${group.label}_${previewItem.key}`
                                  )
                                }
                                className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                              >
                                {copiedId === `prev_grp_${group.label}_${previewItem.key}` ? "Copied" : "Copy"}
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {group.tags.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  title={`Copy ${tag}`}
                                  onClick={() => void handleCopy(tag, tag, `tag_${tag}_${previewItem.key}`)}
                                  className="rounded-md bg-[var(--bento-elevated)] border border-[var(--bento-border)] hover:border-[var(--accent-border)] px-2 py-1 font-mono text-xs font-semibold text-[var(--bento-text)] cursor-pointer transition-colors"
                                >
                                  {copiedId === `tag_${tag}_${previewItem.key}` ? "✓ " : ""}
                                  {tag}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Copy Action Strip */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(fullShareText, `Full ${activePlat.toUpperCase()} post`, `prev_full_${previewItem.key}`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 min-h-[42px] text-xs sm:text-[13px] font-bold text-white cursor-pointer hover:opacity-90 transition-opacity"
                    >
                      {copiedId === `prev_full_${previewItem.key}` ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>
                        {copiedId === `prev_full_${previewItem.key}`
                          ? "Full Post Copied"
                          : "Copy Full Post (Caption + Tags)"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(activeText, `${activePlat.toUpperCase()} caption`, `prev_cap_${previewItem.key}`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5 min-h-[42px] text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                    >
                      {copiedId === `prev_cap_${previewItem.key}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Caption Only</span>
                    </button>
                  </div>

                  {/* Direct-to-App Social Posting Grid */}
                  <div className="pt-4 border-t border-[var(--bento-border)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-['Space_Grotesk'] text-sm sm:text-base font-extrabold text-[var(--bento-text)]">
                          Post Directly to Your Apps
                        </h4>
                        <p className="text-xs sm:text-[13px] text-[var(--bento-muted)] mt-0.5">
                          {isPrepLockedItem
                            ? `Preview & prep now — posting unlocks on ${shareUnlockLabel}.`
                            : isSeqLockedItem
                            ? `Complete "${previewItem.prerequisiteDeliverableTitle || "the previous step"}" to unlock posting.`
                            : `Opens the app directly if installed (or web composer). For Instagram, TikTok & YouTube, your caption copies and ${mediaLabel} saves automatically so you just paste & post.`}
                        </p>
                      </div>
                      {isShareLocked && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300 shrink-0">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isPrepLockedItem
                              ? `Unlocks ${shareUnlockLabel.replace(/,\s*\d{4}$/, "")}`
                              : "Locked"}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {shareButtonConfigs.map((cfg) => {
                        const target = shareTargets[cfg.id];
                        if (isShareLocked) {
                          return (
                            <button
                              key={cfg.id}
                              type="button"
                              disabled
                              title={shareLockedTitle}
                              className="h-12 px-3 rounded-xl inline-flex items-center justify-between gap-2 text-xs sm:text-[13px] font-bold border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-subtle)] opacity-45 cursor-not-allowed"
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                {cfg.icon}
                                <span className="truncate">{target.label}</span>
                              </span>
                              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                            </button>
                          );
                        }
                        return (
                          <a
                            key={cfg.id}
                            href={target.webComposerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={target.actionHint}
                            onClick={() => handlePlatformDirectLaunch(cfg.id)}
                            className={`h-12 px-3 rounded-xl inline-flex items-center justify-between gap-2 text-xs sm:text-[13px] font-bold transition-all ${cfg.bgClass} hover:opacity-90 active:scale-[0.98] cursor-pointer shadow-sm`}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              {cfg.icon}
                              <span className="truncate">{target.label}</span>
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
                          </a>
                        );
                      })}
                    </div>

                    {!isShareLocked && (
                      <button
                        type="button"
                        disabled={sharingKey === previewItem.key}
                        onClick={() =>
                          void handleShare(previewItem, activeText, hasMp4 ? undefined : activeVarId)
                        }
                        className="w-full h-11 rounded-xl border border-[var(--accent-border)] bg-[var(--bento-bg)] hover:bg-[var(--accent-light)] text-[var(--bento-text)] inline-flex items-center justify-center gap-2 text-xs sm:text-[13px] font-bold cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <Share2 className="w-4 h-4 text-[var(--accent-color)]" />
                        <span>
                          {sharingKey === previewItem.key
                            ? "Opening Share Sheet…"
                            : `Open Device Share Sheet (${mediaLabel} + Full Caption)`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {(() => {
              const isSeqLockedFooter = previewItem.sequenceState === "locked";
              const isPrepLockedFooter =
                previewItem.sequenceState === "unlocked" && Boolean(previewItem.dailyPaceLocked);
              const isExportLockedFooter = isSeqLockedFooter || isPrepLockedFooter;
              const unlockShort = previewItem.nextPostEligibleDate
                ? formatDropDate(previewItem.nextPostEligibleDate).replace(/,\s*\d{4}$/, "")
                : "Tomorrow";
              return (
            <>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-2">
                {isMotionDeliverableItem(previewItem) ? (
                  previewItem.videoStatus === "rendered_mp4" ? (
                    <button
                      type="button"
                      disabled={Boolean(downloadingKey) || isExportLockedFooter}
                      title={
                        isPrepLockedFooter
                          ? `Ready to prep only — MP4 download unlocks on ${unlockShort}`
                          : undefined
                      }
                      onClick={() => void handleDownloadExport(previewItem, "mp4")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {isExportLockedFooter ? <Lock className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
                      <span>{isPrepLockedFooter ? `MP4 Locked (${unlockShort})` : "Download MP4"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={renderingMotion || isSeqLockedFooter}
                      onClick={() => void handleRenderMotionMp4(previewItem)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {renderingMotion ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Film className="w-3.5 h-3.5" />
                      )}
                      <span>{renderingMotion ? "Rendering MP4…" : "Render Motion MP4"}</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(downloadingKey) || isExportLockedFooter}
                    title={
                      isPrepLockedFooter
                        ? `Ready to prep only — clean artwork download unlocks on ${unlockShort}`
                        : undefined
                    }
                    onClick={() => {
                      const activeVar = resolveActiveVariant(
                        previewItem,
                        selectedVariantByKey[previewItem.key]
                      );
                      void handleDownloadExport(previewItem, "png", activeVar?.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {isExportLockedFooter ? <Lock className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    <span>
                      {(() => {
                        if (isPrepLockedFooter) return `PNG Locked (${unlockShort})`;
                        const activeVar = resolveActiveVariant(
                          previewItem,
                          selectedVariantByKey[previewItem.key]
                        );
                        return activeVar ? `Download ${activeVar.aspectRatio} PNG` : "Download PNG";
                      })()}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(downloadingKey) || isSeqLockedFooter}
                  onClick={() => void handleDownloadExport(previewItem, "pdf")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <PdfFileIcon className="w-4 h-4 shrink-0" />
                  <span>Brief (.pdf)</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="w-full sm:w-auto rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap"
              >
                Close
              </button>
            </div>

            {/* Mobile-First Sticky One-Thumb Posting Bar */}
            <div className="sm:hidden sticky bottom-0 -mx-4 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--bento-card)]/95 backdrop-blur-md border-t border-[var(--bento-border)] grid grid-cols-3 gap-2 z-20">
              <button
                type="button"
                onClick={() =>
                  void handleCopy(
                    [previewItem.caption, previewItem.hashtags.join(" ")].filter(Boolean).join("\n\n"),
                    "Caption & hashtags",
                    `mob_${previewItem.key}`
                  )
                }
                className="min-h-[44px] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[11px] font-bold text-[var(--bento-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                disabled={Boolean(downloadingKey) || isExportLockedFooter}
                onClick={() => {
                  if (isMotionDeliverableItem(previewItem) && previewItem.videoStatus === "rendered_mp4") {
                    void handleDownloadExport(previewItem, "mp4");
                  } else if (isMotionDeliverableItem(previewItem)) {
                    void handleRenderMotionMp4(previewItem);
                  } else {
                    const av = resolveActiveVariant(previewItem, selectedVariantByKey[previewItem.key]);
                    void handleDownloadExport(previewItem, "png", av?.id);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-theme-accent text-[11px] font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isMotionDeliverableItem(previewItem) && previewItem.videoStatus !== "rendered_mp4" ? "Render" : "Save"}</span>
              </button>
              <button
                type="button"
                disabled={updatingKey === previewItem.key || isSeqLockedFooter || isPrepLockedFooter}
                onClick={() =>
                  void handleStatusChange(
                    previewItem.key,
                    previewItem.artistStatus === "posted" ? "in_progress" : "posted"
                  )
                }
                className="min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-[11px] font-bold text-emerald-300 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{previewItem.artistStatus === "posted" ? "Posted" : "Mark"}</span>
              </button>
            </div>
            </>
              );
            })()}
          </div>
        </div>
      )}
      {/* Unlock Celebration Overlay — manual Dismiss only */}
      {showUnlockOverlay && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="campaign-kit-unlock-title"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-white/[0.14] bg-[#0B0B0E] shadow-2xl overflow-hidden">
            {/* Signal Red top accent bar */}
            <div className="h-1 w-full bg-[#FF1E1E]" />

            <button
              type="button"
              onClick={dismissUnlockOverlay}
              aria-label="Dismiss welcome note"
              className="absolute top-3.5 right-3.5 rounded-lg p-1.5 text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 sm:p-7 text-center space-y-5">
              <div className="mx-auto grid size-14 place-items-center rounded-2xl border border-[#FF1E1E]/40 bg-[#FF1E1E]/15 text-[#FF1E1E]">
                <Sparkles className="w-7 h-7" />
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF1E1E]">
                  It&apos;s Drop Day
                </p>
                <h2
                  id="campaign-kit-unlock-title"
                  className="font-['Space_Grotesk'] text-xl sm:text-2xl font-extrabold tracking-tight text-white"
                >
                  Campaign Kit Unlocked
                </h2>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Congratulations! Your{" "}
                  <span className="font-bold text-white">{release.title}</span> rollout suite is
                  now live with{" "}
                  <span className="font-bold text-[#F4EFE6] tabular-nums">{totalCount}</span>{" "}
                  ready-to-post deliverables.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={dismissUnlockOverlay}
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF1E1E] hover:bg-[#e01919] px-5 py-3 text-xs font-black uppercase tracking-wider text-white transition-colors cursor-pointer"
                >
                  <span>Explore Campaign Kit</span>
                </button>
                <button
                  type="button"
                  onClick={dismissUnlockOverlay}
                  className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-white/[0.16] bg-white/[0.04] hover:bg-white/[0.08] px-4 py-3 text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
                >
                  <span>Dismiss</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Sharp, Persistent "Marked as Posted" Celebration Modal — Manual Dismiss Only (No Auto-Dismiss) */}
      {postedCelebration && (
        <div
          className="fixed inset-0 z-[130] bg-black/82 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="marked-posted-modal-title"
        >
          <div className="relative w-full max-w-md rounded-xl border border-white/15 bg-[#09090B] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.94)] overflow-hidden kh-toast-pop">
            {/* Sharp dual-tone laser bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-[#FF1E1E] to-emerald-400" />

            <button
              type="button"
              onClick={() => setPostedCelebration(null)}
              aria-label="Dismiss posted confirmation"
              className="absolute top-3.5 right-3.5 rounded-lg p-1.5 text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 sm:p-7 space-y-5">
              <div className="flex items-start gap-4 pr-6">
                <div className="grid size-12 shrink-0 place-items-center rounded-lg border border-emerald-500/50 bg-emerald-500/15 text-emerald-400 shadow-[0_0_24px_-6px_rgba(16,185,129,0.6)]">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1 min-w-0">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400 tabular-nums">
                    {postedCelebration.completedAll
                      ? `Campaign Complete · ${postedCelebration.totalSteps}/${postedCelebration.totalSteps}`
                      : `Step ${postedCelebration.postedStepIndex} of ${postedCelebration.totalSteps} · Locked In`}
                  </p>
                  <h2
                    id="marked-posted-modal-title"
                    className="font-['Space_Grotesk'] text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-tight"
                  >
                    {postedCelebration.completedAll ? "All Steps Posted" : "Marked as Posted"}
                  </h2>
                  <p className="text-xs text-zinc-300 truncate">
                    {postedCelebration.postedTitle}
                  </p>
                </div>
              </div>

              {/* Crisp Progress Meter */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider tabular-nums">
                  <span className="text-zinc-400">Rollout Progress</span>
                  <span className="text-[#F4EFE6] font-bold">
                    {postedCelebration.postedCount} / {postedCelebration.totalSteps} (
                    {postedCelebration.totalSteps > 0
                      ? Math.round((postedCelebration.postedCount / postedCelebration.totalSteps) * 100)
                      : 100}
                    %)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-sm bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-500"
                    style={{
                      width: `${
                        postedCelebration.totalSteps > 0
                          ? Math.round((postedCelebration.postedCount / postedCelebration.totalSteps) * 100)
                          : 100
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Next Unlocked Step Callout */}
              {!postedCelebration.completedAll && postedCelebration.nextKey ? (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/[0.08] p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      <span>
                        Daily Pace: {postedCelebration.postedTodayCount}/{postedCelebration.dailyLimit} Done
                      </span>
                    </span>
                    {postedCelebration.dailyCapReached && postedCelebration.nextPostEligibleDate && (
                      <span className="text-emerald-300">
                        Opens {formatDropDate(postedCelebration.nextPostEligibleDate).replace(/,\s*\d{4}$/, "")}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-white leading-snug">
                    {postedCelebration.nextTitle || "Next campaign deliverable"}
                  </p>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    {postedCelebration.dailyCapReached && postedCelebration.nextPostEligibleDate
                      ? `Preview & prep tomorrow's post now. Marking it posted unlocks automatically on ${formatDropDate(postedCelebration.nextPostEligibleDate)} to keep your campaign on schedule.`
                      : "This step is now ready for you to execute."}
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-[#FF1E1E]/35 bg-[#FF1E1E]/[0.08] p-3.5 space-y-1">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF1E1E]">
                    Sequence Finished
                  </p>
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    Every deliverable in this rollout kit is now marked posted and archived in Posted History.
                  </p>
                </div>
              )}

              {/* Actions — Manual Dismiss Only */}
              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                {!postedCelebration.completedAll && postedCelebration.nextKey ? (
                  <button
                    type="button"
                    onClick={() => {
                      const nextKey = postedCelebration.nextKey;
                      setPostedCelebration(null);
                      const nextItem = deliverables.find((d) => d.key === nextKey);
                      if (nextItem) {
                        setStageFilter(findStageForDeliverable(nextItem));
                        setShowPostedHistory(false);
                        setLastUnlockedKey(null);
                        setLastCompletedInModalKey(null);
                        setPreviewItem(nextItem);
                      }
                    }}
                    className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors cursor-pointer"
                  >
                    <span>{postedCelebration.dailyCapReached ? "Prep Tomorrow's Step" : "Open Next Step"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPostedCelebration(null)}
                    className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors cursor-pointer"
                  >
                    <span>Done</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPostedCelebration(null)}
                  className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-white/[0.16] bg-white/[0.04] hover:bg-white/[0.09] px-4 py-2.5 text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
                >
                  <span>Dismiss</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full 1080×1080 Promo Poster Lightbox & Direct Post Modal */}
      {promoModalPost && (() => {
        const promoTags = organizeHashtagClusters(
          Array.isArray(promoModalPost.hashtags) ? promoModalPost.hashtags : []
        );
        const modalCanonicalLinks = resolveCanonicalReleaseLinks(release, "launch");
        const modalLink = /^https?:\/\//i.test(modalCanonicalLinks.activeLinkForStage || "")
          ? modalCanonicalLinks.activeLinkForStage
          : typeof window !== "undefined" && modalCanonicalLinks.publicHubPath
          ? `${window.location.origin}${modalCanonicalLinks.publicHubPath}`
          : "";
        const modalCaption = `${promoModalPost.caption || promoModalPost.purpose || ""}${
          promoTags.all.length > 0 ? `\n\n${promoTags.all.join(" ")}` : ""
        }${modalLink ? `\n${modalLink}` : ""}`.trim();
        const modalTargets = buildSocialShareTargets({
          fullText: modalCaption,
          xText: modalCaption.slice(0, 240),
          shareUrl: modalLink,
        });
        const modalFile = `${release.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-promo-${
          (promoModalPost._idx ?? 0) + 1
        }.png`;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${promoModalPost.title} Preview`}
            onClick={() => setPromoModalPost(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0C0C10] text-white shadow-2xl grid grid-cols-1 lg:grid-cols-12"
            >
              <div className="lg:col-span-6 bg-[#070709] border-b lg:border-b-0 lg:border-r border-white/10 p-4 flex items-center justify-center">
                <div className="aspect-square w-full max-w-[440px] rounded-xl overflow-hidden border border-white/10 bg-black">
                  <CampaignAssetImage
                    src={promoModalPost.visualPreviewUrl}
                    alt={promoModalPost.title || "Promo Poster"}
                    className="w-full h-full object-contain"
                    fallbackLabel={promoModalPost.title}
                  />
                </div>
              </div>

              <div className="lg:col-span-6 p-4 sm:p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF4040]">
                      #{String((promoModalPost._idx ?? 0) + 1).padStart(2, "0")} · 1080×1080 Promo Poster
                    </p>
                    <h4 className="text-lg font-bold text-white leading-snug">
                      {promoModalPost.title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPromoModalPost(null)}
                    aria-label="Close promo poster modal"
                    className="p-1.5 rounded-lg border border-white/10 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {promoModalPost.hasPlaceholders && Array.isArray(promoModalPost.missingPlaceholders) && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    Optional info missing: {promoModalPost.missingPlaceholders.join(", ")}. You can still share or update event details before posting.
                  </div>
                )}

                <div className="rounded-xl border border-white/10 bg-black/50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 font-bold">
                      Ready-to-Post Caption &amp; Hashtags
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(modalCaption, "Caption & hashtags", `promo-modal-${promoModalPost.key}`)
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/10 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedId === `promo-modal-${promoModalPost.key}` ? "Copied!" : "Copy All"}</span>
                    </button>
                  </div>
                  <p className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                    {modalCaption || "Add your personal announcement note before sharing."}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Post Directly to Social Apps
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Object.values(modalTargets).map((target) => (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => {
                          void handleCopy(modalCaption, "Caption copied — opening app", `modal_share_${target.id}`);
                          void launchDirectSocialComposer(target);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] hover:border-[#FF1E1E]/60 hover:bg-white/[0.1] px-2.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3 text-[#FF4040]" />
                        <span>{target.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/10">
                  {promoModalPost.visualPreviewUrl && (
                    <a
                      href={promoModalPost.visualPreviewUrl}
                      download={modalFile}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF1E1E] hover:opacity-95 px-4 py-2.5 text-xs font-bold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download 1080×1080 PNG</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setPromoModalPost(null)}
                    className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-bold text-zinc-200 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
