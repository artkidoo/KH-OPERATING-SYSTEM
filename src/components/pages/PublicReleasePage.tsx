import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Calendar,
  Check,
  Copy,
  Disc3,
  Download,
  Headphones,
  ListMusic,
  MapPin,
  QrCode,
  Share2,
  User as UserIcon,
} from "lucide-react";
import { api } from "../../services/api";
import { buildQrSvgString } from "../../utils/qrSvg";
import {
  normalizeDistributionStatus,
  ReleaseDistributionStatus,
  resolveCanonicalReleaseLinks,
} from "../../utils/releaseOperations";

interface PublicReleaseTrack {
  trackNumber: number;
  title: string;
  durationSeconds?: number;
}

interface PublicReleasePayload {
  id: string;
  slug: string;
  title: string;
  artistName: string;
  featuredArtists: string[];
  releaseType: string;
  genre: string;
  primaryGenre?: string;
  secondaryGenres?: string[];
  releaseDate: string;
  coverUrl?: string;
  songStory?: string;
  tracks: PublicReleaseTrack[];
  streamingLink?: string;
  preSaveLink?: string;
  distributionStatus?: ReleaseDistributionStatus;
  preSaveUrl?: string;
  smartLinkUrl?: string;
  dspLinks?: Record<string, string | undefined>;
  collaboratorCredits?: Array<{ id: string; name: string; role: string; handle?: string; platform?: string }>;
  smartLinks: Record<string, string>;
  destinationVerification?: Record<string, { source: "artist_supplied" | "provider_verified"; verificationStatus: "unverified" | "verified" | "mismatch" }>;
  pressKitEnabled?: boolean;
  pressKitUrl?: string;
  artistPublicSlug?: string;
  artistBio?: string;
  location?: string;
}

function sanitizeSafeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function extractReleaseSlug(): string {
  if (typeof window === "undefined") return "";
  const match = window.location.pathname.match(/^\/r\/([^/]+)\/?$/i);
  return match ? decodeURIComponent(match[1]) : "";
}

function readUtmParams(): { utmSource?: string; utmMedium?: string; utmCampaign?: string } {
  if (typeof window === "undefined") return {};
  const qs = new URLSearchParams(window.location.search);
  return {
    utmSource: qs.get("utm_source") || undefined,
    utmMedium: qs.get("utm_medium") || undefined,
    utmCampaign: qs.get("utm_campaign") || undefined,
  };
}

export const PublicReleasePage: React.FC<{
  onNavigatePath: (path: string) => void;
  onNavigateTab: (tab: string) => void;
}> = ({ onNavigatePath, onNavigateTab }) => {
  const [slug, setSlug] = useState<string>(() => extractReleaseSlug());
  const [release, setRelease] = useState<PublicReleasePayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [copiedPress, setCopiedPress] = useState<boolean>(false);

  // Direct fan opt-in bound to artistPublicSlug
  const [fanEmail, setFanEmail] = useState("");
  const [fanName, setFanName] = useState("");
  const [consentMarketing, setConsentMarketing] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribeNotice, setSubscribeNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const syncSlug = () => setSlug(extractReleaseSlug());
    window.addEventListener("popstate", syncSlug);
    return () => window.removeEventListener("popstate", syncSlug);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!slug) {
      setRelease(null);
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setSubscribeNotice(null);
    api.publicContent
      .getPublicReleaseBySlug(slug)
      .then((res) => {
        if (cancelled) return;
        if (res?.release) {
          setRelease(res.release);
          setNotFound(false);

          const utms = readUtmParams();
          void api.publicDiscovery
            .trackEvent({
              targetType: "release",
              targetSlug: res.release.slug,
              targetId: res.release.id,
              eventType: "page_view",
              ...utms,
            })
            .catch(() => {});
        } else {
          setRelease(null);
          setNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRelease(null);
          setNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const canonicalHref =
    typeof window !== "undefined" ? window.location.href : `https://keedohub.com/r/${slug}`;

  const qrSvg = useMemo(
    () => buildQrSvgString(canonicalHref, { size: 176, fg: "#0B0B0F", bg: "#FFFFFF" }),
    [canonicalHref]
  );

  const qrDataUri = useMemo(
    () => `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`,
    [qrSvg]
  );

  const handleTrackSmartLink = (platform: string, kind: "smart_link_click" | "presave_click" = "smart_link_click") => {
    if (!release) return;
    const utms = readUtmParams();
    void api.publicDiscovery
      .trackEvent({
        targetType: "release",
        targetSlug: release.slug,
        targetId: release.id,
        eventType: kind,
        platform,
        ...utms,
      })
      .catch(() => {});
  };

  const handleFanSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!release?.artistPublicSlug || subscribing) return;
    setSubscribeNotice(null);
    if (!consentMarketing) {
      setSubscribeNotice({
        type: "error",
        text: "Please check the consent box to receive release alerts from this artist.",
      });
      return;
    }
    setSubscribing(true);
    try {
      const utms = readUtmParams();
      const res = await api.publicDiscovery.subscribeFan(release.artistPublicSlug, {
        email: fanEmail.trim(),
        name: fanName.trim() || undefined,
        consentMarketing,
        releaseId: release.id,
        releaseTitle: release.title,
        ...utms,
      });
      setFanEmail("");
      setFanName("");
      setSubscribeNotice({
        type: "success",
        text: res.message || "You are subscribed for release & tour updates.",
      });
    } catch (err: any) {
      setSubscribeNotice({
        type: "error",
        text: err?.message || "Unable to complete fan signup right now.",
      });
    } finally {
      setSubscribing(false);
    }
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(canonicalHref);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard denied cleanly
    }
  };

  const handleCopyPressSnippet = async () => {
    if (!release) return;
    const pressLines = [
      `${release.artistName} — "${release.title}" (${release.releaseType})`,
      release.releaseDate ? `Release Date: ${release.releaseDate}` : "",
      release.genre ? `Genre: ${release.genre}` : "",
      release.songStory || "",
      `Listen / Smart Page: ${canonicalHref}`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(pressLines);
      setCopiedPress(true);
      setTimeout(() => setCopiedPress(false), 2000);
    } catch {
      // Ignore cleanly
    }
  };

  const handleDownloadQrSvg = () => {
    if (!release) return;
    const blob = new Blob([qrSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${release.slug || "release"}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto py-14 animate-pulse grid md:grid-cols-[340px_1fr] gap-8">
        <div className="aspect-square rounded-3xl bg-[var(--bento-elevated)]" />
        <div className="space-y-4 py-4">
          <div className="h-5 w-36 rounded bg-[var(--bento-elevated)]" />
          <div className="h-10 w-72 rounded bg-[var(--bento-elevated)]" />
          <div className="h-24 w-full rounded-xl bg-[var(--bento-elevated)]" />
        </div>
      </div>
    );
  }

  if (notFound || !release) {
    return (
      <div className="max-w-2xl mx-auto py-20 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center">
          <Disc3 className="w-7 h-7 text-[var(--bento-muted)]" />
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-red-400">
            Release Showcase Unavailable
          </p>
          <h1 className="text-2xl font-extrabold text-[var(--bento-text)]">
            This release link is private or unavailable
          </h1>
          <p className="text-sm text-[var(--bento-muted)] max-w-md mx-auto">
            Draft, archived, or private releases are not publicly exposed on KeedoHub.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab("trending")}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Explore KeedoHub Discovery
        </button>
      </div>
    );
  }

  const canonicalLinks = resolveCanonicalReleaseLinks(release);
  const primaryListenUrl = sanitizeSafeExternalUrl(canonicalLinks.mainReleaseLink || undefined);
  const preSaveUrl = sanitizeSafeExternalUrl(canonicalLinks.preSaveLink || undefined);
  const rawDspEntries: Array<[string, string | undefined]> = [
    ["spotify", release.dspLinks?.spotify || release.smartLinks?.spotify],
    ["appleMusic", release.dspLinks?.appleMusic || release.smartLinks?.appleMusic],
    ["youtube", release.dspLinks?.youtube || release.smartLinks?.youtubeMusic || release.smartLinks?.youtube],
    ["audiomack", release.dspLinks?.audiomack || release.smartLinks?.audiomack],
    ["boomplay", release.dspLinks?.boomplay || release.smartLinks?.boomplay],
    ["deezer", release.dspLinks?.deezer || release.smartLinks?.deezer],
    ["tidal", release.dspLinks?.tidal || release.smartLinks?.tidal],
    ["distributor", release.dspLinks?.distributorUrl],
    ...Object.entries(release.smartLinks || {}).filter(
      ([k]) => !["spotify", "appleMusic", "youtube", "youtubeMusic", "audiomack", "boomplay", "deezer", "tidal", "presave", "custom"].includes(k)
    ),
  ];
  const seenHrefSet = new Set<string>();
  const smartLinkEntries = rawDspEntries
    .map(([label, raw]) => [label, sanitizeSafeExternalUrl(raw)] as const)
    .filter((item): item is readonly [string, string] => {
      if (!item[1] || seenHrefSet.has(item[1])) return false;
      seenHrefSet.add(item[1]);
      return true;
    });
  const displayGenres = Array.from(
    new Set(
      [
        release.primaryGenre || release.genre,
        ...(Array.isArray(release.secondaryGenres) ? release.secondaryGenres : []),
      ]
        .map((g) => (typeof g === "string" ? g.trim() : ""))
        .filter(Boolean)
    )
  );
  const normalizedDist = normalizeDistributionStatus(release.distributionStatus);
  const distributionBadgeLabel =
    normalizedDist === "live" && primaryListenUrl
      ? "Live on DSPs"
      : normalizedDist === "processing"
        ? "Processing"
        : normalizedDist === "submitted"
          ? "Submitted to DSPs"
          : normalizedDist === "delayed"
            ? "Delivery Delayed"
            : normalizedDist === "rejected"
              ? "Distribution Update Needed"
              : preSaveUrl
                ? "Pre-Save Active"
                : null;

  return (
    <div className="max-w-5xl mx-auto py-8 sm:py-12 space-y-8">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {release.artistPublicSlug ? (
          <button
            type="button"
            onClick={() => onNavigatePath(`/artist/${encodeURIComponent(release.artistPublicSlug!)}`)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {release.artistName} Artist Profile
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigateTab("trending")}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> KeedoHub Discovery
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyPressSnippet()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-semibold text-[var(--bento-text)] hover:border-zinc-600 cursor-pointer"
          >
            {copiedPress ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Press Bio Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[var(--bento-muted)]" /> Copy Press Snippet
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyShareUrl()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-bold cursor-pointer"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5" /> Link Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" /> Share Release
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Showcase Split */}
      <div className="grid grid-cols-1 md:grid-cols-[340px_1fr] gap-8 items-start">
        {/* Artwork + QR Share Card */}
        <div className="space-y-5">
          <div className="aspect-square rounded-3xl overflow-hidden border border-[var(--bento-border)] bg-[#23232A] shadow-xl">
            {release.coverUrl ? (
              <img
                src={release.coverUrl}
                alt={`${release.title} cover artwork`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#23232A]">
                <Disc3 className="w-14 h-14 text-zinc-400 mb-3" />
                <p className="text-base font-bold text-zinc-100">{release.title}</p>
                <p className="text-xs text-zinc-400 mt-1">{release.artistName}</p>
              </div>
            )}
          </div>

          {/* QR Share & Download */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex items-center gap-4">
            <div className="w-20 h-20 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
              <img
                src={qrDataUri}
                alt={`QR code for ${release.title}`}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 space-y-2 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--bento-text)]">
                <QrCode className="w-3.5 h-3.5 text-red-400" />
                <span>Release QR Pass</span>
              </div>
              <p className="text-[11px] text-[var(--bento-muted)] leading-snug">
                Print on posters, merch tags, or show flyers to direct fans here.
              </p>
              <button
                type="button"
                onClick={handleDownloadQrSvg}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-red-400 hover:text-red-300 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download QR SVG
              </button>
            </div>
          </div>
        </div>

        {/* Details, Smart Links, Fan Capture & Tracklist */}
        <div className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-8 space-y-6">
          <div className="space-y-3 border-b border-[var(--bento-border)] pb-6">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-red-400">
              <span>{release.releaseType}</span>
              {displayGenres.length > 0 && (
                <>
                  <span className="text-zinc-600">·</span>
                  <span className="text-[var(--bento-muted)]">{displayGenres.join(" · ")}</span>
                </>
              )}
              {distributionBadgeLabel && (
                <span className="ml-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-0.5 text-[10px] font-mono tracking-wider text-emerald-400">
                  {distributionBadgeLabel}
                </span>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--bento-text)]">
              {release.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--bento-muted)]">
              {release.artistPublicSlug ? (
                <button
                  type="button"
                  onClick={() => onNavigatePath(`/artist/${encodeURIComponent(release.artistPublicSlug!)}`)}
                  className="inline-flex items-center gap-1.5 font-bold text-[var(--bento-text)] hover:text-red-400 cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-red-400" />
                  {release.artistName}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--bento-text)]">
                  <UserIcon className="w-3.5 h-3.5 text-red-400" />
                  {release.artistName}
                </span>
              )}
              {release.featuredArtists && release.featuredArtists.length > 0 && (
                <span>feat. {release.featuredArtists.join(", ")}</span>
              )}
              {release.releaseDate && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {release.releaseDate}
                </span>
              )}
              {release.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {release.location}
                </span>
              )}
            </div>
          </div>

          {/* Primary Listen / Pre-save & Smart Links */}
          {primaryListenUrl || preSaveUrl || smartLinkEntries.length > 0 ? (
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                Listen &amp; Smart Links
              </p>
              <div className="flex flex-wrap gap-2.5">
                {primaryListenUrl && (
                  <a
                    href={primaryListenUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleTrackSmartLink("primary_stream", "smart_link_click")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-bold transition-colors"
                  >
                    <Headphones className="w-4 h-4" /> Stream Now
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}
                {preSaveUrl && (
                  <a
                    href={preSaveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleTrackSmartLink("pre_save", "presave_click")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-800/50 bg-red-950/25 hover:bg-red-950/40 text-xs font-bold text-red-200 transition-colors"
                  >
                    Pre-Save Release
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}
                {smartLinkEntries.map(([dsp, href]) => {
                  const displayLabel =
                    dsp === "appleMusic"
                      ? "Apple Music"
                      : dsp === "youtube" || dsp === "youtubeMusic"
                        ? "YouTube Music"
                        : dsp === "spotify"
                          ? "Spotify"
                          : dsp === "distributor"
                            ? "Official Store"
                            : dsp;
                  const ver = release.destinationVerification?.[dsp];
                  const isVerified = ver?.source === "provider_verified" && ver?.verificationStatus === "verified";
                  return (
                    <a
                      key={dsp}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleTrackSmartLink(dsp, "smart_link_click")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-zinc-500 text-xs font-semibold text-[var(--bento-text)] capitalize transition-colors"
                    >
                      <span>{displayLabel}</span>
                      {isVerified && (
                        <Check className="w-3 h-3 text-emerald-400" aria-label="Verified store destination" />
                      )}
                      <ArrowUpRight className="w-3 h-3 text-[var(--bento-muted)]" />
                    </a>
                  );
                })}
                {release.pressKitEnabled && release.pressKitUrl && (
                  <button
                    type="button"
                    onClick={() => onNavigatePath(release.pressKitUrl!)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-red-800/40 bg-red-950/20 hover:bg-red-950/35 text-xs font-semibold text-red-200 transition-colors cursor-pointer"
                  >
                    <span>Official Press Kit</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/70 px-4 py-3 text-xs text-[var(--bento-muted)] leading-relaxed space-y-2">
              <div>
                <span className="font-semibold text-[var(--bento-text)]">Streaming links coming soon.</span>{" "}
                {normalizedDist === "submitted" || normalizedDist === "processing"
                  ? "This release has been submitted for distribution and links will appear here once approved by stores."
                  : normalizedDist === "accepted" || normalizedDist === "scheduled"
                    ? `This release is ${normalizedDist} for store delivery${release.releaseDate ? ` (${release.releaseDate})` : ""}.`
                    : normalizedDist === "delayed"
                      ? "Distribution delivery is currently delayed. Check back or subscribe below for the live link."
                      : normalizedDist === "failed" || normalizedDist === "rejected"
                        ? "Streaming links are not yet published for this release. Check back for updates."
                        : release.releaseDate
                          ? `Scheduled for ${release.releaseDate} — streaming links will appear here once this release goes live.`
                          : "Streaming links will appear here once this release goes live."}
              </div>
              {release.pressKitEnabled && release.pressKitUrl && (
                <button
                  type="button"
                  onClick={() => onNavigatePath(release.pressKitUrl!)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-red-400 hover:text-red-300 cursor-pointer"
                >
                  <span>Open Official Press Kit</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {/* Direct Release & Tour Opt-In (when artist public page is enabled) */}
          {release.artistPublicSlug && (
            <form
              onSubmit={handleFanSubscribe}
              className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--bento-text)]">
                <Bell className="w-3.5 h-3.5 text-red-400" />
                <span>Get Direct Release &amp; Tour Updates from {release.artistName}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="email"
                  required
                  value={fanEmail}
                  onChange={(e) => setFanEmail(e.target.value)}
                  placeholder="Your email *"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={fanName}
                  onChange={(e) => setFanName(e.target.value)}
                  placeholder="Name (optional)"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <button
                  type="submit"
                  disabled={subscribing}
                  className="rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {subscribing ? "Saving..." : "Join Fan List"}
                </button>
              </div>
              <label className="inline-flex items-start gap-2 text-[11px] text-[var(--bento-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentMarketing}
                  onChange={(e) => setConsentMarketing(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I agree to receive direct music release and show emails from {release.artistName}.
                </span>
              </label>
              {subscribeNotice && (
                <p
                  className={`text-xs font-medium ${
                    subscribeNotice.type === "success" ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {subscribeNotice.text}
                </p>
              )}
            </form>
          )}

          {/* Tracklist Metadata Only */}
          {release.tracks && release.tracks.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)] inline-flex items-center gap-1.5">
                  <ListMusic className="w-3.5 h-3.5 text-red-400" />
                  Tracklist
                </p>
                <span className="text-[11px] font-mono text-[var(--bento-muted)] tabular-nums">
                  {release.tracks.length} {release.tracks.length === 1 ? "Track" : "Tracks"}
                </span>
              </div>
              <ol className="divide-y divide-[var(--bento-border)] rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]">
                {release.tracks.map((track) => (
                  <li
                    key={`${track.trackNumber}-${track.title}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 font-mono text-[var(--bento-muted)] tabular-nums">
                        {String(track.trackNumber).padStart(2, "0")}
                      </span>
                      <span className="font-semibold text-[var(--bento-text)] truncate">
                        {track.title}
                      </span>
                    </div>
                    {track.durationSeconds ? (
                      <span className="font-mono text-[11px] text-[var(--bento-muted)] tabular-nums shrink-0">
                        {formatDuration(track.durationSeconds)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Story / Editorial Notes */}
          {release.songStory && (
            <div className="space-y-2 pt-2 border-t border-[var(--bento-border)]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                About This Release
              </p>
              <p className="text-sm text-[var(--bento-muted)] leading-relaxed whitespace-pre-line">
                {release.songStory}
              </p>
            </div>
          )}

          {/* Release Collaborators & Credits */}
          {release.collaboratorCredits && release.collaboratorCredits.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[var(--bento-border)]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                Credits &amp; Collaborators
              </p>
              <div className="flex flex-wrap gap-2">
                {release.collaboratorCredits.map((credit) => (
                  <span
                    key={credit.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
                  >
                    <span className="font-semibold">{credit.name}</span>
                    {credit.role && (
                      <span className="text-[11px] text-[var(--bento-muted)]">· {credit.role}</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
