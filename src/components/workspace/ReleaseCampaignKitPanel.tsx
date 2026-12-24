import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Film,
  Layers,
  Loader2,
  Lock,
  Music,
  Palette,
  Play,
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
import { MotionVectorLoopPreview } from "./MotionVectorLoopPreview";
import { ReleaseActivationDiscoveryCard } from "./ReleaseActivationDiscoveryCard";
import {
  formatPlatformCaptionPack,
  isAfterReleaseDayDeliverable,
  isMotionDeliverableAsset,
  performNativeAssetShare,
  resolveCanonicalReleaseLinks,
  resolveSafeTimezone,
} from "../../utils/releaseOperations";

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

export function ReleaseCampaignKitPanel({
  workspaceId,
  release,
  onNotify,
  onUpdated,
}: {
  workspaceId: string;
  release: Release;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onUpdated?: () => Promise<void> | void;
}) {
  const { artistDNA } = useWorkspace();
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
  const [previewItem, setPreviewItem] = useState<CampaignDeliverableItem | null>(null);
  const [variantBlobUrls, setVariantBlobUrls] = useState<Record<string, string>>({});
  const variantBlobUrlsRef = useRef<Record<string, string>>({});
  variantBlobUrlsRef.current = variantBlobUrls;
  const [loadingVariant, setLoadingVariant] = useState(false);
  const [posterThemeMode, setPosterThemeMode] = useState<"dna" | "obsidian" | "ivory">("dna");
  const [posterAccentOverride, setPosterAccentOverride] = useState<string>("");
  const [textOverridesByKey, setTextOverridesByKey] = useState<
    Record<string, { headline?: string; releaseDate?: string; cta?: string }>
  >({});
  const [exportingZip, setExportingZip] = useState(false);
  const [showUnlockOverlay, setShowUnlockOverlay] = useState(false);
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

  const dnaAccentHex = useMemo(() => {
    const raw =
      pkg?.contextBrief?.visualPalette?.[2] ||
      (artistDNA as any)?.visualIdentity?.colorPalette?.accent ||
      (artistDNA as any)?.preferences?.preferredColours?.accent ||
      "#FF1E1E";
    return typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.trim())
      ? raw.trim().toUpperCase()
      : "#FF1E1E";
  }, [pkg?.contextBrief?.visualPalette, artistDNA]);

  const activeOverridesForItem = useCallback(
    (key: string) => {
      const targetItem = pkg?.deliverables?.find((d) => d.key === key) || null;
      const hideReleaseDate = isAfterReleaseDayDeliverable(targetItem);
      const txt = textOverridesByKey[key] || {};
      const accentColor =
        posterAccentOverride && /^#[0-9a-fA-F]{6}$/.test(posterAccentOverride)
          ? posterAccentOverride.toUpperCase()
          : undefined;
      return {
        themeMode: posterThemeMode !== "dna" ? posterThemeMode : undefined,
        accentColor,
        headline: txt.headline?.trim() || undefined,
        releaseDate: hideReleaseDate ? undefined : txt.releaseDate?.trim() || undefined,
        cta: txt.cta?.trim() || undefined,
      };
    },
    [pkg?.deliverables, posterThemeMode, posterAccentOverride, textOverridesByKey]
  );

  const buildPreviewCacheKey = useCallback(
    (item: CampaignDeliverableItem, variantId?: string) => {
      const ov = activeOverridesForItem(item.key);
      const variants = Array.isArray(item.platformVariants) ? item.platformVariants : [];
      return JSON.stringify({
        key: item.key,
        v: variantId || variants[0]?.id || "master",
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
    const selectedId =
      selectedVariantByKey[previewItem.key] || previewVariants[0]?.id;
    const ov = activeOverridesForItem(previewItem.key);
    const hasCustomOverrides = Boolean(
      ov.themeMode || ov.accentColor || ov.headline || ov.releaseDate || ov.cta
    );
    const isDefaultVariant = !selectedId || selectedId === previewVariants[0]?.id;
    if (isDefaultVariant && !hasCustomOverrides) {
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
    const timer = window.setTimeout(async () => {
      try {
        const token = getStoredToken();
        const url = api.releases.getCampaignExportUrl(
          workspaceId,
          release.id,
          previewItem.key,
          "png",
          selectedId,
          ov
        );
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok && !cancelled) {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          setVariantBlobUrls((prev) => ({ ...prev, [cacheKey]: objUrl }));
        }
      } catch {
        /* fallback to previewItem.visualPreviewUrl */
      } finally {
        if (!cancelled) setLoadingVariant(false);
      }
    }, 240);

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
          callbacksRef.current.onNotify(
            generated.campaignPackage?.delivered
              ? "Your release campaign kit is ready in this release."
              : "Your release campaign kit is being prepared and queued for Founder review.",
            "success"
          );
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
  }, [workspaceId, release.id, release.status, release.archived, isCoverPending]);

  useEffect(() => {
    void loadCampaignKit();
  }, [loadCampaignKit]);

  const handleRequestKit = async (opts?: { forceRegenerate?: boolean; remixSeed?: number }) => {
    setRequesting(true);
    setUpgradingVisuals(Boolean(opts?.forceRegenerate && pkg));
    setSetupError(null);
    try {
      const res = await api.releases.requestCampaignKit(workspaceId, release.id, opts);
      setPkg(res.campaignPackage);
      setVariantBlobUrls({});
      onNotify(
        opts?.remixSeed
          ? "Remixed your campaign visuals with a fresh aesthetic variation."
          : opts?.forceRegenerate
          ? "Refreshed all card designs with the latest studio renderer."
          : res.campaignPackage?.delivered
          ? "Your release campaign kit is ready in this release."
          : "Your campaign kit is queued for Founder review and delivery.",
        "success"
      );
      await onUpdated?.();
    } catch (err: any) {
      setSetupError(err?.message || "Unable to prepare this release campaign kit.");
      onNotify(err?.message || "Unable to prepare this release campaign kit.", "error");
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
    try {
      const res = await api.releases.updateCampaignProgress(workspaceId, release.id, key, {
        artistStatus,
      });
      setPkg(res.campaignPackage);
      setPreviewItem((prev) => {
        if (!prev || prev.key !== key) return prev;
        const refreshed = res.campaignPackage?.deliverables?.find((d) => d.key === key);
        return refreshed || prev;
      });
      if (artistStatus === "posted") {
        const nextTitle = res.campaignPackage?.sequentialProgress?.currentDeliverableTitle;
        onNotify(
          nextTitle
            ? `Marked posted. Next step unlocked: ${nextTitle}.`
            : "Marked posted. All campaign steps completed!",
          "success"
        );
      } else {
        onNotify(`Updated step status to ${artistStatus.replace(/_/g, " ")}.`, "success");
      }
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Failed to update progress", "error");
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleDownloadExport = async (
    item: CampaignDeliverableItem,
    format: "pdf" | "txt" | "json" | "png" | "mp4",
    variantId?: string
  ) => {
    const busyId = `${item.key}_${format}_${variantId || "master"}`;
    setDownloadingKey(busyId);
    try {
      const overrides =
        format === "png" || format === "pdf" ? activeOverridesForItem(item.key) : undefined;
      await api.releases.downloadCampaignExport(
        workspaceId,
        release.id,
        item.key,
        format,
        variantId,
        overrides
      );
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
      const accentColor =
        posterAccentOverride && /^#[0-9a-fA-F]{6}$/.test(posterAccentOverride)
          ? posterAccentOverride.toUpperCase()
          : undefined;
      await api.releases.downloadCampaignZipExport(workspaceId, release.id, {
        stage: stageFilter,
        includeAllFormats: true,
        overrides: {
          themeMode: posterThemeMode !== "dna" ? posterThemeMode : undefined,
          accentColor,
        },
      });
      const stageLabels: Record<typeof stageFilter, string> = {
        pre_release: "Pre-Release",
        launch: "Release Day",
        streaming_motion: "Streaming & Motion",
        post_release: "Post-Release",
      };
      onNotify(`Downloaded ${stageLabels[stageFilter]} ZIP pack (all 3 formats).`, "success");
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

  // Allow dismissing the unlock overlay with Escape key (no auto-dismiss countdown)
  useEffect(() => {
    if (!showUnlockOverlay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismissUnlockOverlay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showUnlockOverlay, dismissUnlockOverlay]);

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
  const hasUnlockedInStage =
    activeDeliverables.some((d) => d.sequenceState !== "locked") ||
    postedDeliverables.some((d) => matchesStage(d, stageFilter));

  return (
    <div className="bento-card p-3.5 sm:p-5 space-y-4 sm:space-y-5">
      {/* Header & Execution Progress */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 border-b border-[var(--bento-border)] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400 whitespace-nowrap">
            <AttentionBeacon tone={pkg.delivered ? "emerald" : "amber"} size="xs" />
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {pkg.delivered
                ? "Approved / Final · Ready"
                : `${totalCount}/${fullPackageTotal} Rollout Assets Ready`}
            </span>
          </div>
          <h3 className="text-lg font-bold text-[var(--bento-text)]">
            {release.title} — Campaign Kit &amp; Schedule
          </h3>
          <p className="text-xs text-[var(--bento-muted)]">
            {pkg.earliestScheduledDate} → {pkg.latestScheduledDate} ({pkg.campaignSpanDays}-day schedule) · {postedCount} of {totalCount} unlocked items posted ({pct}%)
          </p>
          {(pkg.contextBrief?.styleArchetypeName || (pkg.contextBrief?.visualPalette?.length || 0) > 0) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-[var(--bento-muted)]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                Vibe: {pkg.contextBrief.styleArchetypeName || "Custom Identity"}
                {pkg.contextBrief.styleSignature?.themeMode ? ` (${pkg.contextBrief.styleSignature.themeMode})` : ""}
              </span>
              <span className="inline-flex items-center gap-1">
                {(pkg.contextBrief.visualPalette || []).slice(0, 4).map((hex, i) => (
                  <span
                    key={`${hex}_${i}`}
                    title={hex}
                    className="w-2.5 h-2.5 rounded-full border border-white/20"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-xl bg-theme-accent px-3 py-1.5 text-xs font-bold text-white">
            <Layers className="w-3.5 h-3.5 inline mr-1" />
            Release Campaign Kit ({totalCount})
          </span>
        </div>
      </div>

      {/* Released Campaign Bundle Vector Overview (Release-specific only; permanent artist templates live in Artist Content Studio) */}
      <div className="grid grid-cols-1 gap-3">
        <div className="text-left rounded-2xl border border-[var(--accent-border)] bg-[var(--bento-bg)] p-3 flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
          <div className="w-full sm:w-36 shrink-0">
            <BundlePackThumbnail
              title="30-Day Rollout Kit"
              subtitle="Pre · Launch · Post"
              badgeText="ROLLOUT"
              countLabel={`${totalCount} ASSETS`}
              tone="emerald"
              compact
            />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase text-emerald-400 truncate">
              Release-Specific Rollout
            </p>
            <h4 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
              30-Day Campaign &amp; Schedule
            </h4>
            <p className="text-[11px] text-[var(--bento-muted)]">
              {totalCount - postedCount} remaining · {postedCount} posted across pre-release, launch day &amp; post-release. Permanent artist content templates live in Creative Dept → Artist Content Studio.
            </p>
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
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-pill-text)]">
                {seqSummary.completedAll
                  ? "Sequence Complete"
                  : `Step ${seqSummary.currentStepIndex ?? 1} of ${seqSummary.total} Unlocked`}
              </p>
              <p className="text-xs font-bold text-[var(--bento-text)] truncate">
                {seqSummary.completedAll
                  ? `All ${seqSummary.total} campaign deliverables marked posted`
                  : `Current step: ${seqSummary.currentDeliverableTitle || "Next deliverable"}`}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums shrink-0">
              <span className="text-emerald-400 font-bold">{seqSummary.postedCount} Posted</span>
              <span className="text-[var(--accent-pill-text)] font-bold">{seqSummary.unlockedCount} Open</span>
              <span className="text-[var(--bento-muted)] flex items-center gap-1">
                <Lock className="w-3 h-3" />
                {seqSummary.lockedCount} Locked
              </span>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${Math.round((seqSummary.postedCount / seqSummary.total) * 100)}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--bento-muted)]">
            Campaign activation unlocks your kit; deliverables progress sequentially. Publish on your platform and select <strong className="text-[var(--bento-text)]">Mark Posted</strong> to unlock the next step.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Campaign rollout stages">
            {(
              [
                { id: "pre_release", label: "Pre-Release", count: stageCounts.pre_release },
                { id: "launch", label: "Release Day", count: stageCounts.launch },
                { id: "streaming_motion", label: "Streaming & Motion", count: stageCounts.streaming_motion },
                { id: "post_release", label: "Post-Release", count: stageCounts.post_release },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={stageFilter === cat.id}
                onClick={() => setStageFilter(cat.id)}
                className={`rounded-lg px-2 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] font-bold cursor-pointer whitespace-nowrap tabular-nums transition-colors ${
                  stageFilter === cat.id
                    ? "bg-theme-accent text-white"
                    : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {cat.label} ({cat.count})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {postedDeliverables.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPostedHistory((v) => !v)}
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                {showPostedHistory
                  ? "Hide Posted History"
                  : `Posted History (${postedDeliverables.length})`}
              </button>
            )}
            <button
              type="button"
              disabled={upgradingVisuals || requesting}
              onClick={() => void handleRequestKit({ forceRegenerate: true })}
              title="Re-render all campaign cards with the latest art direction and cover artwork"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:border-[var(--accent-color)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {upgradingVisuals ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-color)]" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)] hover:border-[var(--accent-color)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {exportingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-color)]" />
              ) : (
                <Archive className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              )}
              <span>{exportingZip ? "Building ZIP…" : "Export Unlocked ZIP"}</span>
            </button>
          </div>
        </div>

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
      <div className="space-y-4">
          {activeDeliverables.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-bg)] p-6 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
              <p className="text-sm font-bold text-[var(--bento-text)]">
                All campaign deliverables in this category are marked posted
              </p>
              <p className="text-xs text-[var(--bento-muted)]">
                Completed items automatically move out of active view into Posted History.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4 items-stretch">
              {activeDeliverables.map((d, idx) => {
                const itemVariants = Array.isArray(d.platformVariants) ? d.platformVariants : [];
                const primaryVar = itemVariants[0];
                const platformLabel = primaryVar?.platform || "Social Master";
                const isMotionAsset = isMotionDeliverableAsset(d);
                const hideAfterReleaseDate = isAfterReleaseDayDeliverable(d);
                const formatLabel =
                  d.videoStatus === "rendered_mp4"
                    ? `MP4 Motion Loop${d.videoDurationSeconds ? ` · ${d.videoDurationSeconds}s` : ""}${
                        d.audioSection ? ` · ${d.audioSection.replace(/_/g, " ").toUpperCase()}` : ""
                      }`
                    : isMotionAsset
                    ? `Motion Loop · ${d.storyboard?.durationSeconds || d.videoDurationSeconds || 8}s · ${primaryVar?.aspectRatio || "9:16"}`
                    : `${primaryVar?.width || d.primaryDimensions?.width || 1080}×${primaryVar?.height || d.primaryDimensions?.height || 1080} · ${primaryVar?.aspectRatio || "1:1"}`;
                const isSeqLocked = d.sequenceState === "locked";
                const isSeqUnlocked = d.sequenceState === "unlocked";
                const stepNum = typeof d.sequenceIndex === "number" ? d.sequenceIndex : idx + 1;
                const statusText =
                  d.artistStatus === "posted"
                    ? "Posted"
                    : isSeqLocked
                    ? "Locked"
                    : d.artistStatus === "in_progress"
                    ? "In Progress"
                    : "Unlocked";
                const statusTextClass =
                  d.artistStatus === "posted"
                    ? "text-emerald-400"
                    : isSeqLocked
                    ? "text-[var(--bento-subtle)]"
                    : d.artistStatus === "in_progress"
                    ? "text-amber-400"
                    : "text-[var(--accent-pill-text)]";

                return (
                  <article
                    key={d.key}
                    className={`group h-full rounded-2xl border p-2 sm:p-3.5 flex flex-col justify-between gap-2 sm:gap-2.5 min-w-0 transition-colors ${
                      isSeqLocked
                        ? "border-[var(--bento-border)] bg-[var(--bento-bg)]/60 opacity-75"
                        : isSeqUnlocked
                        ? "border-[var(--accent-border)] bg-[var(--bento-bg)] ring-1 ring-[var(--accent-color)]/20"
                        : "border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)]"
                    }`}
                  >
                    <div className="space-y-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(d)}
                        disabled={isSeqLocked}
                        className={`relative w-full aspect-square rounded-xl border border-[var(--bento-border)] bg-[#141418] overflow-hidden block ${
                          isSeqLocked ? "cursor-not-allowed" : "cursor-pointer"
                        }`}
                        title={
                          isSeqLocked
                            ? `Locked — complete "${d.prerequisiteDeliverableTitle || "previous step"}" first`
                            : `Preview ${d.title}`
                        }
                      >
                        <CampaignAssetImage
                          key={d.visualPreviewUrl || d.key}
                          src={d.visualPreviewUrl}
                          alt={d.title}
                          fallbackLabel="Preview refreshing"
                          className={`w-full h-full object-contain transition-transform duration-700 ${
                            isSeqLocked
                              ? "grayscale opacity-45"
                              : isMotionAsset
                              ? "group-hover:scale-105"
                              : ""
                          }`}
                        />
                        {isSeqLocked && (
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-1 p-2 text-center"
                          >
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/75 text-zinc-200">
                              <Lock className="w-4 h-4" />
                            </span>
                            <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-zinc-200">
                              Step {stepNum} Locked
                            </span>
                          </div>
                        )}
                        {!isSeqLocked && isMotionAsset && (
                          <>
                            <span
                              aria-hidden="true"
                              className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md border border-purple-400/40 bg-black/80 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-purple-200"
                            >
                              {d.videoStatus === "rendered_mp4" ? "MP4" : "Motion"}
                            </span>
                            <span
                              aria-hidden="true"
                              className="absolute bottom-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/75 border border-white/25 text-white"
                            >
                              {d.videoStatus === "rendered_mp4" ? (
                                <Play className="w-3 h-3 fill-current" />
                              ) : (
                                <Film className="w-3.5 h-3.5" />
                              )}
                            </span>
                          </>
                        )}
                      </button>

                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.04em]">
                          <span className="text-[var(--accent-pill-text)] font-bold tabular-nums truncate">
                            {hideAfterReleaseDate ? (
                              <span>Step {stepNum} · {d.offsetLabel}</span>
                            ) : (
                              <>
                                <span className="sm:hidden">Step {stepNum} · {d.offsetLabel || "Scheduled"}{d.scheduledDate ? ` · ${String(d.scheduledDate).slice(5)}` : ""}</span>
                                <span className="hidden sm:inline">Step {stepNum} · {d.offsetLabel || "Scheduled"}{d.scheduledDate ? ` · ${d.scheduledDate}` : ""}</span>
                              </>
                            )}
                          </span>
                          <span className={`font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-0.5 ${statusTextClass}`}>
                            {isSeqLocked && <Lock className="w-2.5 h-2.5" />}
                            {statusText}
                          </span>
                        </div>

                        <h4 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-2 min-h-[2.4em]">
                          {d.title}
                        </h4>

                        {isSeqLocked ? (
                          <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] line-clamp-1">
                            Unlocks after: {d.prerequisiteDeliverableTitle || "previous step"}
                          </p>
                        ) : (
                          <p className="text-[10px] sm:text-[11px] font-mono text-[var(--bento-muted)] truncate">
                            {platformLabel} · {formatLabel}
                          </p>
                        )}
                      </div>
                    </div>

                    {isSeqLocked ? (
                      <button
                        type="button"
                        disabled
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/50 px-3 py-1.5 min-h-[36px] sm:min-h-[40px] text-[11px] sm:text-xs font-bold text-[var(--bento-subtle)] cursor-not-allowed whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Locked</span>
                      </button>
                    ) : (
                      <div className="flex flex-col sm:flex-row gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(d)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-2.5 py-1.5 min-h-[36px] sm:min-h-[40px] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>Preview</span>
                        </button>
                        {isSeqUnlocked && (
                          <button
                            type="button"
                            disabled={updatingKey === d.key}
                            onClick={() => void handleStatusChange(d.key, "posted")}
                            title="Confirm you published this step on your platform to unlock the next deliverable"
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 min-h-[36px] sm:min-h-[40px] text-[11px] sm:text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                          >
                            {updatingKey === d.key ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>Mark Posted</span>
                          </button>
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

          {showPostedHistory && postedDeliverables.length > 0 && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--bento-text)]">
                  Completed &amp; Posted History ({postedDeliverables.length})
                </p>
                <span className="font-mono text-[10px] uppercase text-emerald-400 font-bold">
                  Auto-Archived From Active View
                </span>
              </div>
              <div className="divide-y divide-[var(--bento-border)]">
                {postedDeliverables.map((d) => (
                  <div key={d.key} className="py-2 flex items-center justify-between gap-3 text-xs">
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
                        onClick={() => setPreviewItem(d)}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={updatingKey === d.key}
                        onClick={() => void handleStatusChange(d.key, "in_progress")}
                        title="Undo posted status if you need to correct this step without deleting your notes"
                        className="rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                      >
                        Undo Posted
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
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
                <select
                  aria-label="Deliverable status"
                  disabled={updatingKey === previewItem.key || previewItem.sequenceState === "locked"}
                  value={previewItem.artistStatus}
                  onChange={(e) => {
                    const nextStatus = e.target.value as "not_started" | "in_progress" | "posted";
                    void handleStatusChange(previewItem.key, nextStatus);
                  }}
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="not_started">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="posted">Posted</option>
                </select>
                {previewItem.sequenceState === "unlocked" && (
                  <button
                    type="button"
                    disabled={updatingKey === previewItem.key}
                    onClick={() => void handleStatusChange(previewItem.key, "posted")}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Mark Posted</span>
                  </button>
                )}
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

            <div className="rounded-xl border border-[var(--bento-border)] bg-black p-3 flex flex-col items-center justify-center gap-3">
              {previewItem.videoStatus === "rendered_mp4" && previewItem.videoPreviewUrl ? (
                <div className="w-full flex flex-col items-center gap-2">
                  <video
                    key={previewItem.videoPreviewUrl}
                    controls
                    autoPlay
                    muted
                    playsInline
                    loop
                    preload="metadata"
                    poster={previewItem.visualPreviewUrl}
                    src={previewItem.videoPreviewUrl}
                    className="max-h-80 w-auto max-w-full rounded border border-zinc-800 bg-zinc-950"
                  />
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
              ) : isMotionDeliverableItem(previewItem) ? (
                (() => {
                  const previewVariants = Array.isArray(previewItem.platformVariants)
                    ? previewItem.platformVariants
                    : [];
                  const selId =
                    selectedVariantByKey[previewItem.key] || previewVariants[0]?.id;
                  const activeVar =
                    previewVariants.find((v) => v.id === selId) ||
                    previewVariants[0];
                  const cacheKey = buildPreviewCacheKey(previewItem, selId);
                  return (
                    <MotionVectorLoopPreview
                      src={variantBlobUrls[cacheKey] || previewItem.visualPreviewUrl}
                      alt={previewItem.title}
                      motionPreset={hookMotionPreset}
                      aspectRatio={activeVar?.aspectRatio || "9:16"}
                      durationSeconds={hookDurationSec}
                      accentColor={posterAccentOverride || dnaAccentHex}
                      loading={loadingVariant}
                    />
                  );
                })()
              ) : (
                <div className="relative flex items-center justify-center min-h-[220px] max-h-80 w-full overflow-hidden">
                  {loadingVariant && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-10 backdrop-blur-xs">
                      <div className="flex items-center gap-2 text-xs font-mono text-white/90">
                        <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-color)]" />
                        <span>Rendering format preview…</span>
                      </div>
                    </div>
                  )}
                  <CampaignAssetImage
                    src={(() => {
                      const previewVariants = Array.isArray(previewItem.platformVariants)
                        ? previewItem.platformVariants
                        : [];
                      const selId =
                        selectedVariantByKey[previewItem.key] ||
                        previewVariants[0]?.id;
                      const cacheKey = buildPreviewCacheKey(previewItem, selId);
                      return variantBlobUrls[cacheKey] || previewItem.visualPreviewUrl;
                    })()}
                    alt={previewItem.title}
                    fallbackLabel="Preview unavailable"
                    className="max-h-80 object-contain rounded transition-all duration-200"
                  />
                </div>
              )}
            </div>

            {Array.isArray(previewItem.platformVariants) && previewItem.platformVariants.length > 0 && (() => {
              const previewVariants = previewItem.platformVariants;
              const selectedId =
                selectedVariantByKey[previewItem.key] || previewVariants[0]?.id;
              const selectedVariant =
                previewVariants.find((v) => v.id === selectedId) ||
                previewVariants[0];
              return (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--bento-text)]">
                    {isMotionDeliverableItem(previewItem)
                      ? "Motion Aspect Ratio & Framing"
                      : "Platform Export Formats"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {previewVariants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() =>
                          setSelectedVariantByKey((prev) => ({
                            ...prev,
                            [previewItem.key]: v.id,
                          }))
                        }
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                          selectedId === v.id
                            ? "bg-theme-accent text-white"
                            : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                        }`}
                      >
                        {v.platform} · {v.aspectRatio} ({v.width}×{v.height})
                      </button>
                    ))}
                  </div>
                  {selectedVariant && (
                    <p className="text-[11px] font-mono text-[var(--bento-muted)]">
                      {selectedVariant.placement} — {selectedVariant.notes}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Color, Theme & Inline Copy Customization */}
            {(() => {
              const currentTextOverrides = textOverridesByKey[previewItem.key] || {};
              const hideReleaseDateField = isAfterReleaseDayDeliverable(previewItem);
              const hasAnyOverride = Boolean(
                posterThemeMode !== "dna" ||
                  posterAccentOverride ||
                  currentTextOverrides.headline ||
                  (!hideReleaseDateField && currentTextOverrides.releaseDate) ||
                  currentTextOverrides.cta
              );
              const swatches = [
                { hex: dnaAccentHex, label: "Artist DNA" },
                { hex: "#FF1E1E", label: "Signal Red" },
                { hex: "#D97706", label: "Warm Amber" },
                { hex: "#10B981", label: "Emerald" },
                { hex: "#3B82F6", label: "Electric Blue" },
                { hex: "#8B5CF6", label: "Studio Violet" },
              ].filter((sw, idx, arr) => arr.findIndex((o) => o.hex === sw.hex) === idx);
              const activeAccent = posterAccentOverride || dnaAccentHex;
              return (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--bento-text)]">
                      <Palette className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                      <span>Theme, Color &amp; Poster Text</span>
                    </div>
                    {hasAnyOverride && (
                      <button
                        type="button"
                        onClick={() => {
                          setPosterThemeMode("dna");
                          setPosterAccentOverride("");
                          setTextOverridesByKey((prev) => {
                            const next = { ...prev };
                            delete next[previewItem.key];
                            return next;
                          });
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset to DNA</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "dna", label: "Artist DNA" },
                          { id: "obsidian", label: "Hero Obsidian" },
                          { id: "ivory", label: "Warm Ivory" },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setPosterThemeMode(mode.id)}
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                            posterThemeMode === mode.id
                              ? "bg-theme-accent text-white"
                              : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {swatches.map((sw) => {
                        const isSelected = activeAccent.toUpperCase() === sw.hex.toUpperCase();
                        return (
                          <button
                            key={sw.hex}
                            type="button"
                            title={`${sw.label} (${sw.hex})`}
                            aria-label={`${sw.label} accent color`}
                            onClick={() =>
                              setPosterAccentOverride(sw.hex === dnaAccentHex ? "" : sw.hex)
                            }
                            style={{ backgroundColor: sw.hex }}
                            className={`h-5 w-5 rounded-full cursor-pointer transition-transform ${
                              isSelected
                                ? "ring-2 ring-white ring-offset-1 ring-offset-black scale-110"
                                : "opacity-80 hover:opacity-100"
                            }`}
                          />
                        );
                      })}
                      <label
                        title="Custom accent color"
                        className="relative inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--bento-border)] bg-[var(--bento-elevated)] cursor-pointer overflow-hidden"
                      >
                        <input
                          type="color"
                          aria-label="Custom accent color"
                          value={activeAccent}
                          onChange={(e) => setPosterAccentOverride(e.target.value.toUpperCase())}
                          className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                        />
                        <span className="text-[10px] font-bold text-[var(--bento-text)]">+</span>
                      </label>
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
                </div>
              );
            })()}

            {/* Audio Hook Preview & Motion Trim Studio for Motion Reels */}
            {isMotionDeliverableItem(previewItem) && (() => {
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

              return (
                <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--bento-bg)] p-3 sm:p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--bento-text)]">
                      <Sliders className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                      <span>Audio Hook &amp; Motion Reel Trim</span>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-[var(--accent-pill-text)] tabular-nums">
                      {formatSecondsTimecode(clampedStart)} → {formatSecondsTimecode(sliceEndSec)} · {hookDurationSec}s
                    </span>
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

                  {/* Clip Length & Motion Style + Render Action */}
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

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--bento-border)]">
                    <span className="text-[10px] text-[var(--bento-muted)]">
                      {previewItem.videoStatus === "rendered_mp4"
                        ? "Re-render to apply your new audio timestamp or motion style."
                        : "Generate a downloadable MP4 motion reel synced to this audio slice."}
                    </span>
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

            {/* Caption, Platform & Hashtags inside Preview */}
            {(() => {
              const activePlat = captionPlatformByKey[previewItem.key] || "instagram";
              const hideAfterReleaseDate = isAfterReleaseDayDeliverable(previewItem);
              const computedPack =
                previewItem.platformCaptions ||
                formatPlatformCaptionPack({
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
                }).platformCaptions;
              const activeText = computedPack[activePlat] || previewItem.caption;
              return (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                      {(Array.isArray(previewItem.platformVariants) && previewItem.platformVariants[0]?.platform) || "Social"} Caption &amp; Hashtags
                    </span>
                    <div className="flex items-center gap-1">
                      {(["instagram", "tiktok", "x", "youtube"] as const).map((plat) => (
                        <button
                          key={plat}
                          type="button"
                          onClick={() =>
                            setCaptionPlatformByKey((prev) => ({ ...prev, [previewItem.key]: plat }))
                          }
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase cursor-pointer ${
                            activePlat === plat
                              ? "bg-theme-accent text-white"
                              : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-subtle)]"
                          }`}
                        >
                          {plat === "youtube" ? "YT" : plat === "instagram" ? "IG" : plat === "tiktok" ? "TT" : "X"}
                        </button>
                      ))}
                    </div>
                  </div>
                  {previewItem.suggestedTimeLocal && (
                    <p className="font-mono text-[10px] text-[var(--accent-pill-text)]">
                      Suggested window: {!hideAfterReleaseDate ? `${previewItem.scheduledDate} · ` : ""}
                      {previewItem.suggestedTimeLocal} ({(previewItem.timezone || scheduleTimezone).split("/").pop()?.replace(/_/g, " ")})
                    </p>
                  )}
                  <p className="font-bold text-[var(--bento-text)]">{previewItem.headline}</p>
                  <p className="text-[var(--bento-muted)] leading-relaxed whitespace-pre-line">{activeText}</p>
                  {previewItem.hashtags?.length > 0 && (
                    <p className="font-mono text-[10px] text-[var(--bento-subtle)]">
                      {previewItem.hashtags.join(" ")}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeText, `${activePlat.toUpperCase()} caption`, `prev_cap_${previewItem.key}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                    >
                      {copiedId === `prev_cap_${previewItem.key}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copy Caption</span>
                    </button>
                    {previewItem.hashtags?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(previewItem.hashtags.join(" "), "Hashtags", `prev_tag_${previewItem.key}`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                      >
                        {copiedId === `prev_tag_${previewItem.key}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copy Hashtags</span>
                      </button>
                    )}
                  </div>

                  {/* Direct Social Platform Sharing Panel (icon-first platform buttons) */}
                  {(() => {
                    const previewVariants = Array.isArray(previewItem.platformVariants)
                      ? previewItem.platformVariants
                      : [];
                    const activeVarId =
                      selectedVariantByKey[previewItem.key] || previewVariants[0]?.id;
                    const activeVar = previewVariants.find((v) => v.id === activeVarId);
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
                      previewItem.hashtags?.length && !activeText.includes(previewItem.hashtags[0])
                        ? `\n\n${previewItem.hashtags.join(" ")}`
                        : ""
                    }${shareUrl && !activeText.includes(shareUrl) ? `\n${shareUrl}` : ""}`.trim();
                    const xBaseText = (computedPack.x || activeText || previewItem.headline || previewItem.title)
                      .replace(/\s+/g, " ")
                      .trim()
                      .slice(0, 235);
                    const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                      shareUrl
                    )}&quote=${encodeURIComponent(fullShareText)}`;
                    const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
                      xBaseText
                    )}&url=${encodeURIComponent(shareUrl)}`;
                    const waHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
                      fullShareText
                    )}`;
                    const igHref = "https://www.instagram.com/";
                    const tiktokHref = "https://www.tiktok.com/upload";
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

                    return (
                      <div className="mt-3 pt-3 border-t border-[var(--bento-border)] space-y-2.5">
                        <div>
                          <h4 className="font-['Space_Grotesk'] text-xs sm:text-sm font-extrabold tracking-tight text-[var(--bento-text)]">
                            Share to Social Platforms
                          </h4>
                          <p className="text-[11px] text-[var(--bento-muted)] mt-0.5">
                            {isMotionAsset && !hasMp4
                              ? "Tap an icon to copy your caption and open the composer. Render Motion MP4 below before downloading your video loop for Instagram or TikTok."
                              : `Tap an icon to copy your caption, download the ${mediaLabel} for Instagram or TikTok, and open the composer.`}
                          </p>
                        </div>

                        <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                          <a
                            href={fbHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Share on Facebook"
                            title="Share on Facebook"
                            onClick={() =>
                              void handleCopy(fullShareText, "Facebook caption & link", `share_fb_${previewItem.key}`)
                            }
                            className="h-10 rounded-xl bg-[#1877F2] text-white inline-flex items-center justify-center hover:opacity-90 transition-opacity"
                          >
                            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                              <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.3-1.5 1.6-1.5h1.7V4.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.2H7.5V14h2.7v8h3.3Z" />
                            </svg>
                          </a>

                          <a
                            href={xHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Share on X"
                            title="Share on X"
                            onClick={() =>
                              void handleCopy(fullShareText, "X caption & link", `share_x_${previewItem.key}`)
                            }
                            className="h-10 rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 inline-flex items-center justify-center hover:opacity-90 transition-opacity"
                          >
                            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
                            </svg>
                          </a>

                          <a
                            href={igHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Share on Instagram"
                            title={
                              isMotionAsset && !hasMp4
                                ? "Copy caption & open Instagram (Render Motion MP4 below for video)"
                                : "Copy caption, download asset & open Instagram"
                            }
                            onClick={() => {
                              if (isMotionAsset && !hasMp4) {
                                void handleCopy(
                                  fullShareText,
                                  "Caption copied — render Motion MP4 below for Instagram video",
                                  `share_ig_${previewItem.key}`
                                );
                                return;
                              }
                              void handleCopy(
                                fullShareText,
                                `Caption copied & ${mediaLabel} downloaded for Instagram`,
                                `share_ig_${previewItem.key}`
                              );
                              void handleDownloadExport(previewItem, mediaFmt, hasMp4 ? undefined : activeVarId);
                            }}
                            className="h-10 rounded-xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white inline-flex items-center justify-center hover:opacity-90 transition-opacity"
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4" aria-hidden="true">
                              <rect x="3" y="3" width="18" height="18" rx="5" />
                              <circle cx="12" cy="12" r="4" />
                              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                            </svg>
                          </a>

                          <a
                            href={tiktokHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Share on TikTok"
                            title={
                              isMotionAsset && !hasMp4
                                ? "Copy caption & open TikTok (Render Motion MP4 below for video)"
                                : "Copy caption, download asset & open TikTok"
                            }
                            onClick={() => {
                              if (isMotionAsset && !hasMp4) {
                                void handleCopy(
                                  fullShareText,
                                  "Caption copied — render Motion MP4 below for TikTok video",
                                  `share_tt_${previewItem.key}`
                                );
                                return;
                              }
                              void handleCopy(
                                fullShareText,
                                `Caption copied & ${mediaLabel} downloaded for TikTok`,
                                `share_tt_${previewItem.key}`
                              );
                              void handleDownloadExport(previewItem, mediaFmt, hasMp4 ? undefined : activeVarId);
                            }}
                            className="h-10 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] inline-flex items-center justify-center hover:border-[var(--accent-border)] transition-colors"
                          >
                            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                              <path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
                            </svg>
                          </a>

                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Share on WhatsApp"
                            title="Share on WhatsApp"
                            onClick={() =>
                              void handleCopy(fullShareText, "WhatsApp share text", `share_wa_${previewItem.key}`)
                            }
                            className="h-10 rounded-xl bg-[#16A34A] text-white inline-flex items-center justify-center hover:opacity-90 transition-opacity"
                          >
                            <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                              <path d="M12.04 2a9.93 9.93 0 0 0-8.48 15.14L2 22l5-1.31a9.94 9.94 0 0 0 5.04 1.36h.01c5.48 0 9.95-4.47 9.95-9.95A9.95 9.95 0 0 0 12.04 2Zm5.79 14.12c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1-2.41.26-.29.58-.36.77-.36h.55c.18 0 .42-.07.65.5.24.58.82 2 .89 2.15.07.14.12.31.02.51-.1.2-.15.32-.29.49-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.74 1.22 1.6 1.98 1.1.98 2.02 1.29 2.31 1.43.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.68.79 1.97.94.29.14.48.21.55.34.07.12.07.72-.17 1.4Z" />
                            </svg>
                          </a>

                          <button
                            type="button"
                            disabled={sharingKey === previewItem.key}
                            aria-label="More share options"
                            title="Open device Share Sheet"
                            onClick={() =>
                              void handleShare(previewItem, activeText, hasMp4 ? undefined : activeVarId)
                            }
                            className="h-10 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-text)] inline-flex items-center justify-center hover:border-[var(--accent-border)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-2">
                {isMotionDeliverableItem(previewItem) ? (
                  previewItem.videoStatus === "rendered_mp4" ? (
                    <button
                      type="button"
                      disabled={Boolean(downloadingKey) || previewItem.sequenceState === "locked"}
                      onClick={() => void handleDownloadExport(previewItem, "mp4")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Download MP4</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={renderingMotion || previewItem.sequenceState === "locked"}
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
                    disabled={Boolean(downloadingKey) || previewItem.sequenceState === "locked"}
                    onClick={() => {
                      const previewVariants = Array.isArray(previewItem.platformVariants)
                        ? previewItem.platformVariants
                        : [];
                      void handleDownloadExport(
                        previewItem,
                        "png",
                        selectedVariantByKey[previewItem.key] || previewVariants[0]?.id
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {(() => {
                        const previewVariants = Array.isArray(previewItem.platformVariants)
                          ? previewItem.platformVariants
                          : [];
                        const vId = selectedVariantByKey[previewItem.key] || previewVariants[0]?.id;
                        const activeVar = previewVariants.find((v) => v.id === vId);
                        return activeVar ? `Download ${activeVar.aspectRatio} PNG` : "Download PNG";
                      })()}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(downloadingKey) || previewItem.sequenceState === "locked"}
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
    </div>
  );
}
