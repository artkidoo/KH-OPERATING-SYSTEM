import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Film,
  Grid,
  Layers,
  Loader2,
  Palette,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { AttentionBeacon } from "./AttentionBeacon";
import { api, getStoredToken } from "../../services/api";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  CampaignDeliverableItem,
  PromoPackDetails,
  PromoPackPostItem,
  Release,
  ReleaseCampaignPackage,
} from "../../types";
import { BundlePackThumbnail } from "./BundlePackThumbnail";
import {
  formatPlatformCaptionPack,
  performNativeAssetShare,
  resolveCanonicalReleaseLinks,
  resolveSafeTimezone,
} from "../../utils/releaseOperations";

const ARTIST_PROMO_FIELDS: Array<{ key: keyof PromoPackDetails; label: string; placeholder: string }> = [
  { key: "gigTitle", label: "Next Gig Headline", placeholder: "Show or event headline" },
  { key: "gigVenue", label: "Gig Venue Name", placeholder: "Confirmed venue" },
  { key: "gigCity", label: "Gig City", placeholder: "City" },
  { key: "gigDate", label: "Gig Date", placeholder: "e.g. FRI NOV 28" },
  { key: "gigDoorsTime", label: "Doors / Set Time", placeholder: "e.g. DOORS 8PM" },
  { key: "ticketUrl", label: "Ticket Link", placeholder: "tickets link" },
  { key: "clubName", label: "Nightclub / Venue", placeholder: "Confirmed club" },
  { key: "clubCity", label: "Club City", placeholder: "City" },
  { key: "clubDate", label: "Club Night Date", placeholder: "e.g. SAT DEC 06" },
  { key: "clubTime", label: "Club Set Time", placeholder: "e.g. 11:30 PM – 2:00 AM" },
  { key: "tourTitle", label: "Weekend Tour Title", placeholder: "Weekend run title" },
  { key: "tourDatesSummary", label: "Weekend Tour Dates", placeholder: "e.g. DEC 12 – 14" },
  { key: "tourCities", label: "Tour Cities", placeholder: "e.g. Abuja • Accra • Lagos" },
  { key: "bookingEmail", label: "Booking Email", placeholder: "bookings@..." },
  { key: "bookingPhone", label: "Booking Phone / WhatsApp", placeholder: "Direct rep phone" },
  { key: "bookingAgent", label: "Management / Agent", placeholder: "Agent or rep" },
  { key: "downloadUrl", label: "Mixtape / Download URL", placeholder: "Official download / smart link" },
  { key: "listeningPartyVenue", label: "Listening Party Venue", placeholder: "Venue or stream" },
  { key: "listeningPartyDate", label: "Listening Party Date", placeholder: "e.g. THU NOV 20" },
  { key: "listeningPartyTime", label: "Listening Party Time", placeholder: "e.g. 7:00 PM" },
  { key: "listeningPartyRsvp", label: "Listening Party RSVP", placeholder: "RSVP link or note" },
  { key: "socialHandle", label: "Official @Handle", placeholder: "@artistname" },
  { key: "recapHeadline", label: "Recap Headline", placeholder: "Real milestone headline" },
  { key: "recapVenueOrCity", label: "Recap Venue / City", placeholder: "City or venue" },
  { key: "recapSubline", label: "Recap Highlight Note", placeholder: "Authentic story note" },
];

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
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const autoSetupAttempted = useRef(false);
  const callbacksRef = useRef({ onNotify, onUpdated });
  callbacksRef.current = { onNotify, onUpdated };
  const [viewMode, setViewMode] = useState<"kit" | "promo_pack">("kit");
  const [stageFilter, setStageFilter] = useState<"all" | "pre_release" | "launch" | "post_release" | "streaming_motion">("all");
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
  const [previewPromoPost, setPreviewPromoPost] = useState<PromoPackPostItem | null>(null);
  const [showPromoDetails, setShowPromoDetails] = useState(false);
  const [savingPromoDetails, setSavingPromoDetails] = useState(false);
  const [promoDetailsForm, setPromoDetailsForm] = useState<PromoPackDetails>({});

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
      const txt = textOverridesByKey[key] || {};
      const accentColor =
        posterAccentOverride && /^#[0-9a-fA-F]{6}$/.test(posterAccentOverride)
          ? posterAccentOverride.toUpperCase()
          : undefined;
      return {
        themeMode: posterThemeMode !== "dna" ? posterThemeMode : undefined,
        accentColor,
        headline: txt.headline?.trim() || undefined,
        releaseDate: txt.releaseDate?.trim() || undefined,
        cta: txt.cta?.trim() || undefined,
      };
    },
    [posterThemeMode, posterAccentOverride, textOverridesByKey]
  );

  const buildPreviewCacheKey = useCallback(
    (item: CampaignDeliverableItem, variantId?: string) => {
      const ov = activeOverridesForItem(item.key);
      return JSON.stringify({
        key: item.key,
        v: variantId || item.platformVariants[0]?.id || "master",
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
      Object.values(variantBlobUrlsRef.current).forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          /* ignore */
        }
      });
    };
  }, []);

  useEffect(() => {
    setPromoDetailsForm(pkg?.promoPack?.promoDetails || {});
  }, [pkg?.promoPack?.updatedAt]);

  useEffect(() => {
    if (artistDNA?.timezone) {
      setScheduleTimezone(resolveSafeTimezone(artistDNA.timezone));
    }
  }, [artistDNA?.timezone]);

  // Dynamically load customized PNG previews (format + theme + accent + headline/date/CTA) with light debounce
  useEffect(() => {
    if (!previewItem) return;
    const selectedId =
      selectedVariantByKey[previewItem.key] || previewItem.platformVariants[0]?.id;
    const ov = activeOverridesForItem(previewItem.key);
    const hasCustomOverrides = Boolean(
      ov.themeMode || ov.accentColor || ov.headline || ov.releaseDate || ov.cta
    );
    const isDefaultVariant = !selectedId || selectedId === previewItem.platformVariants[0]?.id;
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

  const loadCampaignKit = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.releases.getCampaignKit(workspaceId, release.id);
      const existingPackage = res.campaignPackage || null;
      setPkg(existingPackage);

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
    setSetupError(null);
    try {
      const res = await api.releases.requestCampaignKit(workspaceId, release.id, opts);
      setPkg(res.campaignPackage);
      onNotify(
        opts?.remixSeed
          ? "Remixed your campaign visuals with a fresh aesthetic variation."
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

  const handleShare = async (item: CampaignDeliverableItem, overrideCaption?: string) => {
    const activeCaption = overrideCaption || item.caption;
    const shareText = `${activeCaption}\n\n${item.hashtags.join(" ")}${
      item.smartLinkUrl ? `\n${item.smartLinkUrl}` : ""
    }`.trim();
    setSharingKey(item.key);
    try {
      const hasMp4 = item.videoStatus === "rendered_mp4";
      const fmt = hasMp4 ? "mp4" : "png";
      const mime = hasMp4 ? "video/mp4" : "image/png";
      const exportUrl = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(
        release.id
      )}/campaign-kit/${encodeURIComponent(item.key)}/export?format=${fmt}`;
      const file = await fetchAssetFile(exportUrl, `${release.title.replace(/[^a-z0-9]+/gi, "_")}_${item.key}.${fmt}`, mime);

      const outcome = await performNativeAssetShare({
        title: `${release.title} — ${item.title}`,
        text: shareText,
        url: /^https?:\/\//i.test(item.smartLinkUrl || "") ? item.smartLinkUrl : undefined,
        file,
      });

      if (outcome.cancelled) return;
      if (outcome.method === "native_file") {
        onNotify("Opened native share sheet with media and caption.", "success");
        return;
      }
      if (outcome.method === "native_text") {
        await handleCopy(shareText, "Caption & hashtags", `share_${item.key}`);
        return;
      }
      // Browser fallback: copy caption pack + trigger asset download
      await handleCopy(shareText, "Share pack (caption + hashtags + link)", `share_${item.key}`);
      await handleDownloadExport(item, fmt);
    } finally {
      setSharingKey(null);
    }
  };

  const handleSharePromo = async (post: PromoPackPostItem) => {
    const canonical = resolveCanonicalReleaseLinks(release);
    const captionPack = formatPlatformCaptionPack({
      deliverableTitle: post.title,
      stage: "release_day",
      releaseTitle: release.title,
      artistName: release.artistName,
      genre: release.primaryGenre || release.genre,
      releaseDate: release.releaseDate,
      songStory: release.songStory,
      artistLocation: artistDNA?.location,
      canonicalLinks: canonical,
    });
    const shareText = `${captionPack.platformCaptions.instagram}\n\n${captionPack.hashtags.join(" ")}`.trim();
    setSharingKey(post.key);
    try {
      const exportUrl = `/api/workspaces/${encodeURIComponent(workspaceId)}/releases/${encodeURIComponent(
        release.id
      )}/promo-pack/${encodeURIComponent(post.key)}/export`;
      const file = await fetchAssetFile(
        exportUrl,
        `${release.title.replace(/[^a-z0-9]+/gi, "_")}_${post.key}.png`,
        "image/png"
      );
      const outcome = await performNativeAssetShare({
        title: `${release.title} — ${post.title}`,
        text: shareText,
        url: canonical.mainReleaseLink || undefined,
        file,
      });
      if (outcome.cancelled) return;
      if (outcome.method === "native_file") {
        onNotify("Opened native share sheet with 1080×1080 poster.", "success");
        return;
      }
      await handleCopy(shareText, "Promo caption & hashtags", `share_${post.key}`);
      await handleDownloadPromo("post", post);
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
      onNotify(`Marked campaign step as ${artistStatus.replace(/_/g, " ")}.`, "success");
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Failed to update progress", "error");
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleDownloadExport = async (
    item: CampaignDeliverableItem,
    format: "txt" | "json" | "png" | "mp4",
    variantId?: string
  ) => {
    const busyId = `${item.key}_${format}_${variantId || "master"}`;
    setDownloadingKey(busyId);
    try {
      const overrides = format === "png" ? activeOverridesForItem(item.key) : undefined;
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
        includeAllFormats: stageFilter !== "all",
        overrides: {
          themeMode: posterThemeMode !== "dna" ? posterThemeMode : undefined,
          accentColor,
        },
      });
      const label =
        stageFilter === "all"
          ? "Full campaign kit ZIP"
          : `${stageFilter.replace(/_/g, " ")} ZIP pack (all 3 formats)`;
      onNotify(`Downloaded ${label}.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to export ZIP archive", "error");
    } finally {
      setExportingZip(false);
    }
  };

  const handleSavePromoDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPromoDetails(true);
    try {
      const res = await api.releases.updatePromoPackDetails(workspaceId, release.id, promoDetailsForm);
      setPkg(res.campaignPackage);
      setShowPromoDetails(false);
      onNotify("Updated show & promo details across all 10 1080×1080 designs.", "success");
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Failed to update promo pack details", "error");
    } finally {
      setSavingPromoDetails(false);
    }
  };

  const handleDownloadPromo = async (
    kind: "contact_sheet" | "post",
    post?: PromoPackPostItem
  ) => {
    const dlKey = `artist_promo_${kind}_${post?.key || "all"}`;
    setDownloadingKey(dlKey);
    try {
      if (kind === "contact_sheet") {
        await api.releases.downloadPromoPackContactSheet(workspaceId, release.id);
        onNotify("Downloaded 10-Post Promo Pack Contact Sheet PNG.", "success");
      } else if (post) {
        await api.releases.downloadPromoPackPostPng(workspaceId, release.id, post.key);
        onNotify(`Downloaded #${post.index} ${post.title} (1080×1080 PNG).`, "success");
      }
    } catch (err: any) {
      onNotify(err?.message || "Download failed", "error");
    } finally {
      setDownloadingKey(null);
    }
  };

  const deliverables = useMemo(() => {
    if (!pkg?.deliverables) return [];
    return [...pkg.deliverables].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  }, [pkg]);

  const activeDeliverables = useMemo(
    () =>
      deliverables.filter((d) => {
        if (d.artistStatus === "posted") return false;
        if (stageFilter !== "all") {
          const st = (d.stage || "").toLowerCase();
          if (stageFilter === "pre_release" && !st.includes("pre")) return false;
          if (stageFilter === "launch" && !st.includes("launch") && !st.includes("release_day")) return false;
          if (stageFilter === "post_release" && !st.includes("post")) return false;
          if (stageFilter === "streaming_motion") {
            const k = (d.key || "").toLowerCase();
            const isStreamingMotion =
              k.includes("spotify_canvas") ||
              k.includes("apple_music_motion") ||
              k.includes("visualizer") ||
              k.includes("streaming") ||
              d.videoStatus === "rendered_mp4";
            if (!isStreamingMotion) return false;
          }
        }
        return true;
      }),
    [deliverables, stageFilter]
  );

  const postedDeliverables = useMemo(
    () => deliverables.filter((d) => d.artistStatus === "posted"),
    [deliverables]
  );

  const postedCount = postedDeliverables.length;

  // Campaign setup happens once cover artwork is attached/approved; if cover is pending, pause clearly.
  if (!pkg) {
    const waitingForStudioCover =
      isCoverPending &&
      (release.coverStatus === "requested" ||
        release.coverStatus === "in_production" ||
        release.coverStatus === "awaiting_review" ||
        release.coverStatus === "revision_requested");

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
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)] flex items-center gap-2">
              <span>Release campaign · {release.title}</span>
              {(requesting || loading) && !setupError && !isCoverPending && (
                <span className="inline-flex items-center gap-1 text-[var(--bento-subtle)]">
                  <AttentionBeacon tone="red" size="xs" />
                  <span>Assembling</span>
                </span>
              )}
            </p>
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
                ? "Building your campaign kit & 10-post promo pack"
                : "Campaign kit is being prepared"}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--bento-muted)]">
              {setupError
                ? setupError
                : release.status === "cancelled" || release.archived
                ? "Archived or cancelled releases do not start new campaign setup."
                : waitingForStudioCover
                ? release.coverStatus === "awaiting_review"
                  ? "Your Studio Cover Artwork proof is ready below. Approve it to automatically build your rollout campaign and 10-post promo pack."
                  : "Your Cover Artwork request is in Artwork Studio. This release stays paused until the cover drops—or upload/use an available dropped cover above to resume immediately."
                : isCoverPending
                ? "Upload a Cover Artwork file, pick an available dropped cover, or request Studio Cover Artwork above. Your campaign kit and promo pack will assemble automatically once cover artwork is set."
                : "Rendering your pre-release, release-day, post-release assets and 10-post promo suite from your cover art and Artist DNA. This runs in parallel and unlocks right here as soon as it finishes."}
            </p>
            {(requesting || loading) && !setupError && !isCoverPending && (
              <div className="pt-1 space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bento-elevated)]">
                  <div className="h-full w-2/3 rounded-full bg-[var(--accent-color)] animate-pulse motion-reduce:animate-none" />
                </div>
                <p className="font-mono text-[10px] text-[var(--bento-subtle)]">
                  Creating graphics, platform captions, and promo posters in parallel…
                </p>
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

  // State B: Assembled & 0 items approved yet (locked until at least 1 deliverable or promo poster is approved)
  const unlockedRolloutCount = pkg.deliverables?.length || 0;
  const unlockedPromoCount = pkg.promoPack?.posts?.length || 0;
  const hasUnlockedContent =
    Boolean(pkg.delivered) ||
    pkg.status === "delivered" ||
    unlockedRolloutCount > 0 ||
    unlockedPromoCount > 0;

  if (!hasUnlockedContent) {
    return (
      <div className="bento-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-4 max-w-[260px]">
            <BundlePackThumbnail
              title={`${release.title} Rollout`}
              subtitle={`${pkg.earliestScheduledDate} → ${pkg.latestScheduledDate}`}
              badgeText="LOCKED · REVIEW"
              countLabel={`${pkg.qcSummary.totalDeliverables} + 10`}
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
              {pkg.qcSummary.totalDeliverables}-Item Rollout Kit + 10-Post Promo Pack
            </h3>
            <p className="text-xs text-[var(--bento-muted)]">
              {pkg.statusMessage || "Assembled and attached to this release. Each asset and 1080×1080 promo poster unlocks immediately as Admin approves it."}
            </p>
            <p className="text-[11px] text-amber-300/90 font-medium">
              Lock reason: Pending Admin approval — individual items unlock here immediately as they are approved.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--bento-subtle)] pt-1">
              <span>{pkg.qcSummary.approvedCount} / {pkg.qcSummary.totalDeliverables} Approved</span>
              <span>·</span>
              <span>DNA Readiness {pkg.dnaCompletenessScore}%</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {pkg.stageBreakdown.map((st) => (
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

  // State C: Unlocked / Delivered Campaign Kit
  const totalCount = pkg.deliverables.length;
  const fullPackageTotal = pkg.qcSummary?.totalDeliverables || totalCount;
  const lockedList = pkg.lockedDeliverables || [];
  const pct = totalCount > 0 ? Math.round((postedCount / totalCount) * 100) : 0;

  return (
    <div className="bento-card p-5 space-y-5">
      {/* Header & Execution Progress */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--bento-border)] pb-4">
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
          <button
            type="button"
            onClick={() => setViewMode("kit")}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
              viewMode === "kit"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
            }`}
          >
            <Layers className="w-3.5 h-3.5 inline mr-1" />
            Campaign Kit ({totalCount})
          </button>
          {pkg.promoPack?.enabled && (
            <button
              type="button"
              onClick={() => setViewMode("promo_pack")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                viewMode === "promo_pack"
                  ? "bg-theme-accent text-white"
                  : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
              }`}
            >
              <Grid className="w-3.5 h-3.5 inline mr-1" />
              10-Post Promo Pack ({pkg.promoPack.posts.length}/{pkg.promoPack.qcSummary?.totalPosts || 10})
            </button>
          )}
        </div>
      </div>

      {/* Released Campaign Bundle Vector Overview */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={() => setViewMode("kit")}
          className={`text-left rounded-2xl border p-2.5 sm:p-3 transition-all cursor-pointer flex flex-col md:flex-row md:items-center gap-2 sm:gap-3.5 min-w-0 ${
            viewMode === "kit"
              ? "border-[var(--accent-border)] bg-[var(--bento-bg)]"
              : "border-[var(--bento-border)] bg-[var(--bento-bg)]/60 hover:border-[var(--accent-border)]"
          }`}
        >
          <div className="w-full md:w-36 shrink-0">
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
              Included With Release
            </p>
            <h4 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
              30-Day Campaign &amp; Schedule
            </h4>
            <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] line-clamp-2">
              {totalCount - postedCount} ready to publish · {postedCount} posted across pre-release, launch day &amp; post-release.
            </p>
          </div>
        </button>

        {pkg.promoPack?.enabled && (
          <button
            type="button"
            onClick={() => setViewMode("promo_pack")}
            className={`text-left rounded-2xl border p-2.5 sm:p-3 transition-all cursor-pointer flex flex-col md:flex-row md:items-center gap-2 sm:gap-3.5 min-w-0 ${
              viewMode === "promo_pack"
                ? "border-[var(--accent-border)] bg-[var(--bento-bg)]"
                : "border-[var(--bento-border)] bg-[var(--bento-bg)]/60 hover:border-[var(--accent-border)]"
            }`}
          >
            <div className="w-full md:w-36 shrink-0">
              <BundlePackThumbnail
                title="10-Post Promo Pack"
                subtitle="1080×1080 Social Suite"
                badgeText="PROMO PACK"
                countLabel={`${pkg.promoPack.posts.length} PNG`}
                tone="accent"
                compact
              />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="font-mono text-[9px] sm:text-[10px] font-bold uppercase text-[var(--accent-pill-text)] truncate">
                Ready to Download &amp; Share
              </p>
              <h4 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] truncate">
                10-Post Artist Promo Suite
              </h4>
              <p className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] line-clamp-2">
                Gig, club, tour, out-now, booking &amp; listening party 1080×1080 posters with instant ZIP &amp; share links.
              </p>
            </div>
          </button>
        )}
      </div>

      {viewMode === "kit" && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All Active" },
                { id: "pre_release", label: "Pre-Release" },
                { id: "launch", label: "Release Day" },
                { id: "streaming_motion", label: "Streaming & Motion" },
                { id: "post_release", label: "Post-Release" },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setStageFilter(cat.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  stageFilter === cat.id
                    ? "bg-theme-accent text-white"
                    : "border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {cat.label}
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
              disabled={exportingZip || deliverables.length === 0}
              onClick={() => void handleDownloadZip()}
              title={
                stageFilter === "all"
                  ? "Download all campaign assets and briefs as a ZIP pack"
                  : "Download this stage in 4:5, 1:1, and 9:16 with briefs as a ZIP pack"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)] hover:border-[var(--accent-color)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {exportingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-color)]" />
              ) : (
                <Archive className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              )}
              <span>
                {exportingZip
                  ? "Building ZIP…"
                  : stageFilter === "all"
                  ? "Export ZIP"
                  : "Export Stage ZIP"}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 10-Post 1080x1080 Artist Promo Pack View */}
      {viewMode === "promo_pack" && pkg.promoPack ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[var(--bento-text)]">
                  {pkg.promoPack.posts.length >= (pkg.promoPack.qcSummary?.totalPosts || 10)
                    ? "Complete 10-Post Artist Promo Pack · 1080×1080 Square Exports"
                    : `Artist Promo Pack · ${pkg.promoPack.posts.length}/10 Approved Posters Unlocked`}
                </h4>
                <p className="text-xs text-[var(--bento-muted)]">
                  {pkg.promoPack.posts.length >= (pkg.promoPack.qcSummary?.totalPosts || 10)
                    ? "Preview, copy captions, share, or download any design individually at full 1080×1080 resolution or grab the contact sheet."
                    : `${pkg.lockedPromoCount || (10 - pkg.promoPack.posts.length)} poster(s) still awaiting Admin approval. Approved posters below are ready to preview and download now.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPromoDetails((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{showPromoDetails ? "Close Details Form" : "Add Real Show / Tour Details"}</span>
                </button>
                {pkg.promoPack.posts.length >= (pkg.promoPack.qcSummary?.totalPosts || 10) && (
                  <button
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => void handleDownloadPromo("contact_sheet")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Contact Sheet</span>
                  </button>
                )}
              </div>
            </div>

            {pkg.promoPack.honestNotices.length > 0 && (
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 text-[11px] text-[var(--bento-muted)] space-y-1">
                {pkg.promoPack.honestNotices.map((n, idx) => (
                  <p key={idx}>• {n}</p>
                ))}
              </div>
            )}

            {showPromoDetails && (
              <form onSubmit={handleSavePromoDetails} className="rounded-xl border border-[var(--accent-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--bento-text)]">
                  Update Verified Show, Club, Tour &amp; Booking Details (Blank fields remain editable placeholders)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {ARTIST_PROMO_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label className="block text-[10px] font-mono uppercase text-[var(--bento-subtle)] mb-1">
                        {field.label}
                      </label>
                      <input
                        type="text"
                        value={(promoDetailsForm[field.key] as string) || ""}
                        onChange={(e) =>
                          setPromoDetailsForm((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--bento-border)]">
                  <button
                    type="button"
                    onClick={() => setShowPromoDetails(false)}
                    className="rounded-lg border border-[var(--bento-border)] px-3 py-1.5 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPromoDetails}
                    className="rounded-lg bg-theme-accent px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {savingPromoDetails ? "Updating All 10 Designs..." : "Apply Details & Refresh Pack"}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Contact Sheet Preview (shown when all 10 posters are unlocked) */}
          {pkg.promoPack.contactSheetUrl &&
            pkg.promoPack.posts.length >= (pkg.promoPack.qcSummary?.totalPosts || 10) && (
              <div className="rounded-2xl border border-[var(--bento-border)] bg-black overflow-hidden">
                <img
                  src={pkg.promoPack.contactSheetUrl}
                  alt={`${release.title} 10-Post Contact Sheet`}
                  className="w-full h-auto object-contain"
                />
              </div>
            )}

          {/* 10 Promo Post Cards (Compact Entry Cards) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5 items-stretch">
            {pkg.promoPack.posts.map((post) => (
              <article
                key={post.key}
                className="h-full rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3 flex flex-col justify-between gap-2.5 min-w-0 hover:border-[var(--accent-border)] transition-colors"
              >
                <div className="space-y-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPreviewPromoPost(post)}
                    className="w-full aspect-square rounded-xl border border-[var(--bento-border)] bg-[#141418] overflow-hidden cursor-pointer hover:opacity-95 block"
                    title={`Preview ${post.title}`}
                  >
                    <img
                      src={post.visualPreviewUrl}
                      alt={post.title}
                      className="w-full h-full object-contain"
                    />
                  </button>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.06em]">
                      <span className="text-[var(--accent-pill-text)] font-bold truncate">
                        Instagram · 1080×1080
                      </span>
                      <span className={post.hasPlaceholders ? "text-amber-400 font-bold shrink-0" : "text-emerald-400 font-bold shrink-0"}>
                        {post.hasPlaceholders ? "Editable" : "Ready"}
                      </span>
                    </div>
                    <h5 className="font-['Space_Grotesk'] text-xs font-bold text-[var(--bento-text)] leading-snug line-clamp-2 min-h-[2.4em]">
                      {post.title}
                    </h5>
                    <p className="text-[10px] font-mono text-[var(--bento-subtle)] tabular-nums truncate">
                      Poster #{String(post.index).padStart(2, "0")}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewPromoPost(post)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-2 min-h-[40px] text-[11px] font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>Preview</span>
                </button>
              </article>
            ))}
          </div>
        </div>
      ) : (
        /* Compact Campaign Asset Entry Cards (Full captions, hashtags, variants, share & export live in Asset Preview modal) */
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
              {activeDeliverables.map((d) => {
                const primaryVar = d.platformVariants[0];
                const platformLabel = primaryVar?.platform || "Multi-Platform";
                const formatLabel =
                  d.videoStatus === "rendered_mp4"
                    ? `MP4${d.videoDurationSeconds ? ` (${d.videoDurationSeconds}s)` : ""}`
                    : primaryVar?.aspectRatio || d.primaryDimensions?.aspectRatio || d.deliverableKind;
                const statusText =
                  d.artistStatus === "posted"
                    ? "Posted"
                    : d.artistStatus === "in_progress"
                    ? "In Progress"
                    : "To Do";
                const statusTextClass =
                  d.artistStatus === "posted"
                    ? "text-emerald-400"
                    : d.artistStatus === "in_progress"
                    ? "text-amber-400"
                    : "text-[var(--bento-muted)]";

                return (
                  <article
                    key={d.key}
                    className="h-full rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-[var(--accent-border)] transition-colors p-2 sm:p-3.5 flex flex-col justify-between gap-2 sm:gap-2.5 min-w-0"
                  >
                    <div className="space-y-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(d)}
                        className="w-full aspect-square rounded-xl border border-[var(--bento-border)] bg-[#141418] overflow-hidden cursor-pointer block"
                        title={`Preview ${d.title}`}
                      >
                        <img
                          src={d.visualPreviewUrl}
                          alt={d.title}
                          className="w-full h-full object-contain"
                        />
                      </button>

                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.04em]">
                          <span className="text-[var(--accent-pill-text)] font-bold tabular-nums truncate">
                            <span className="sm:hidden">{d.offsetLabel} · {d.scheduledDate.slice(5)}</span>
                            <span className="hidden sm:inline">{d.offsetLabel} · {d.scheduledDate}</span>
                          </span>
                          <span className={`font-bold whitespace-nowrap shrink-0 ${statusTextClass}`}>
                            {statusText}
                          </span>
                        </div>

                        <h4 className="font-['Space_Grotesk'] text-xs sm:text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-2 min-h-[2.4em]">
                          {d.title}
                        </h4>

                        <p className="text-[10px] sm:text-[11px] font-mono text-[var(--bento-muted)] truncate">
                          {platformLabel} · {formatLabel}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewItem(d)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3 py-1.5 min-h-[36px] sm:min-h-[40px] text-[11px] sm:text-xs font-bold text-[var(--bento-text)] cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span>Preview</span>
                    </button>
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
                        {d.stageLabel} · {d.scheduledDate}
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
                        onClick={() => void handleStatusChange(d.key, "not_started")}
                        className="rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bento-muted)] cursor-pointer"
                      >
                        Reopen
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full Asset Detail & Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewItem.title}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold tabular-nums">
                  {previewItem.stageLabel} · {previewItem.offsetLabel} · {previewItem.scheduledDate}
                </p>
                <h3 className="text-base font-bold text-[var(--bento-text)] truncate">{previewItem.title}</h3>
                {previewItem.provenanceLabel && (
                  <p className="text-[11px] text-[var(--bento-muted)]">{previewItem.provenanceLabel}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Deliverable status"
                  disabled={updatingKey === previewItem.key}
                  value={previewItem.artistStatus}
                  onChange={(e) => {
                    const nextStatus = e.target.value as "not_started" | "in_progress" | "posted";
                    setPreviewItem((prev) => (prev ? { ...prev, artistStatus: nextStatus } : null));
                    void handleStatusChange(previewItem.key, nextStatus);
                  }}
                  className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bento-text)] cursor-pointer"
                >
                  <option value="not_started">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="posted">Posted</option>
                </select>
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

            <div className="rounded-xl border border-[var(--bento-border)] bg-black p-3 flex flex-col items-center justify-center gap-3">
              {previewItem.videoStatus === "rendered_mp4" && previewItem.videoPreviewUrl ? (
                <div className="w-full flex flex-col items-center gap-2">
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    poster={previewItem.visualPreviewUrl}
                    src={previewItem.videoPreviewUrl}
                    className="max-h-80 w-auto max-w-full rounded border border-zinc-800 bg-zinc-950"
                  />
                  <div className="flex items-center gap-2 text-[10px] font-mono text-purple-300">
                    <Film className="w-3 h-3" />
                    <span>
                      Rendered MP4 · {previewItem.videoWidth || 720}×{previewItem.videoHeight || 1280}
                      {previewItem.videoDurationSeconds ? ` · ${previewItem.videoDurationSeconds}s` : ""}
                      {previewItem.videoHasAudio ? " · AAC Master Audio Muxed" : " · Silent Visual Reel"}
                    </span>
                  </div>
                </div>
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
                  <img
                    src={(() => {
                      const selId =
                        selectedVariantByKey[previewItem.key] ||
                        previewItem.platformVariants[0]?.id;
                      const cacheKey = buildPreviewCacheKey(previewItem, selId);
                      return variantBlobUrls[cacheKey] || previewItem.visualPreviewUrl;
                    })()}
                    alt={previewItem.title}
                    className="max-h-80 object-contain rounded transition-all duration-200"
                  />
                </div>
              )}
            </div>

            {previewItem.platformVariants.length > 0 && (() => {
              const selectedId =
                selectedVariantByKey[previewItem.key] || previewItem.platformVariants[0]?.id;
              const selectedVariant =
                previewItem.platformVariants.find((v) => v.id === selectedId) ||
                previewItem.platformVariants[0];
              return (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--bento-text)]">
                    Platform Export Formats
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {previewItem.platformVariants.map((v) => (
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
            {previewItem.videoStatus !== "rendered_mp4" && (() => {
              const currentTextOverrides = textOverridesByKey[previewItem.key] || {};
              const hasAnyOverride = Boolean(
                posterThemeMode !== "dna" ||
                  posterAccentOverride ||
                  currentTextOverrides.headline ||
                  currentTextOverrides.releaseDate ||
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

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                  releaseDate: release.releaseDate,
                  songStory: release.songStory,
                  artistLocation: artistDNA?.location,
                  canonicalLinks: resolveCanonicalReleaseLinks(release, previewItem.stage),
                }).platformCaptions;
              const activeText = computedPack[activePlat] || previewItem.caption;
              return (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
                      {previewItem.platformVariants[0]?.platform || "Social"} Caption &amp; Hashtags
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
                      Suggested window: {previewItem.scheduledDate} · {previewItem.suggestedTimeLocal} ({(previewItem.timezone || scheduleTimezone).split("/").pop()?.replace(/_/g, " ")})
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
                    <button
                      type="button"
                      onClick={() => void handleCopy(previewItem.smartLinkUrl, "Release link", `prev_lnk_${previewItem.key}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer"
                    >
                      {copiedId === `prev_lnk_${previewItem.key}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copy Release Link</span>
                    </button>
                    <button
                      type="button"
                      disabled={sharingKey === previewItem.key}
                      onClick={() => void handleShare(previewItem)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1 text-[10px] font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share Asset</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-2">
                {previewItem.videoStatus === "rendered_mp4" && (
                  <button
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => void handleDownloadExport(previewItem, "mp4")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-4 py-2 text-xs font-bold text-purple-200 hover:bg-purple-500/25 cursor-pointer disabled:opacity-50"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Download MP4</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() =>
                    void handleDownloadExport(
                      previewItem,
                      "png",
                      selectedVariantByKey[previewItem.key] || previewItem.platformVariants[0]?.id
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {(() => {
                      const vId = selectedVariantByKey[previewItem.key] || previewItem.platformVariants[0]?.id;
                      const activeVar = previewItem.platformVariants.find((v) => v.id === vId);
                      return activeVar
                        ? `Download ${activeVar.platform} (${activeVar.aspectRatio}) PNG`
                        : "Download Variant PNG";
                    })()}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadExport(previewItem, "txt")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Brief (.txt)</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Promo Pack 1080x1080 Poster Preview Modal */}
      {previewPromoPost && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                  Promo Post #{String(previewPromoPost.index).padStart(2, "0")} · 1080×1080 PNG
                </p>
                <h3 className="text-base font-bold text-[var(--bento-text)]">{previewPromoPost.title}</h3>
                <p className="text-xs text-[var(--bento-muted)]">{previewPromoPost.creativePurpose}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPromoPost(null)}
                className="text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[var(--bento-border)] bg-black p-3 flex justify-center">
              <img
                src={previewPromoPost.visualPreviewUrl}
                alt={previewPromoPost.title}
                className="max-h-96 object-contain rounded"
              />
            </div>

            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 text-xs space-y-1">
              <p className="font-bold text-[var(--bento-text)]">{previewPromoPost.compositionDirection}</p>
              {previewPromoPost.hasPlaceholders && (
                <p className="text-[11px] text-amber-400">
                  Editable placeholders included cleanly: {previewPromoPost.missingPlaceholders.join(", ")}. Use &ldquo;Add Real Show / Tour Details&rdquo; to populate them anytime.
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(downloadingKey)}
                  onClick={() => void handleDownloadPromo("post", previewPromoPost)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download 1080×1080 PNG</span>
                </button>
                <button
                  type="button"
                  disabled={sharingKey === previewPromoPost.key}
                  onClick={() => void handleSharePromo(previewPromoPost)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share Poster</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPromoPost(null)}
                className="rounded-xl border border-[var(--bento-border)] px-4 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
