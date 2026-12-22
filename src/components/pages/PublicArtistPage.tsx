import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  Calendar,
  Check,
  Copy,
  Disc3,
  Globe,
  Handshake,
  Headphones,
  Heart,
  Link2,
  MapPin,
  Megaphone,
  Mic2,
  Music2,
  Share2,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { api } from "../../services/api";
import {
  normalizeDistributionStatus,
  ReleaseDistributionStatus,
  resolveCanonicalReleaseLinks,
} from "../../utils/releaseOperations";

interface PublicArtistReleaseSummary {
  id: string;
  slug: string;
  title: string;
  releaseType: string;
  releaseDate: string;
  genre: string;
  primaryGenre?: string;
  secondaryGenres?: string[];
  coverUrl?: string;
  streamingLink?: string;
  preSaveLink?: string;
  distributionStatus?: ReleaseDistributionStatus;
  preSaveUrl?: string;
  smartLinkUrl?: string;
  dspLinks?: Record<string, string | undefined>;
}

interface PublicArtistPayload {
  workspaceId?: string;
  slug: string;
  name: string;
  stageName: string;
  genre: string;
  primaryGenre?: string;
  secondaryGenres?: string[];
  subgenre?: string;
  location?: string;
  bio?: string;
  tagline?: string;
  visualMood?: string;
  highlights?: string[];
  pressCoverage?: Array<{
    id?: string;
    publication: string;
    headline: string;
    date?: string;
    quote?: string;
    url?: string;
  }>;
  socialLinks: Record<string, string>;
  streamingLinks: Record<string, string>;
  website?: string;
  followerCount?: number;
  upcomingShows?: Array<{
    id: string;
    title: string;
    venue: string;
    city: string;
    date: string;
    ticketUrl?: string;
  }>;
  announcements?: Array<{
    id: string;
    title: string;
    body: string;
    createdAt: string;
    linkUrl?: string;
  }>;
  featuredLinks?: Array<{
    id: string;
    label: string;
    url: string;
  }>;
  supportCta?: { label: string; url: string; note?: string } | null;
  openToCollaborations?: boolean;
  collaborationNote?: string;
  releases: PublicArtistReleaseSummary[];
  cultureStories?: Array<{
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    editorialKind?: string;
    publishedAt: string;
    readTime: string;
  }>;
  khSessions?: Array<{
    id: string;
    slug: string;
    episodeNumber?: number;
    title: string;
    subtitle?: string;
    publishedAt: string;
    durationLabel?: string;
    coverImageUrl?: string;
  }>;
}

function sanitizeSafeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function extractArtistSlug(): string {
  if (typeof window === "undefined") return "";
  const match = window.location.pathname.match(/^\/artist\/([^/]+)\/?$/i);
  return match ? decodeURIComponent(match[1]) : "";
}

function getOrCreateVisitorKey(): string {
  if (typeof window === "undefined") return "guest_ssr";
  try {
    const existing = window.localStorage.getItem("kh_visitor_key");
    if (existing && existing.length >= 6) return existing;
    const created = `khv_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    window.localStorage.setItem("kh_visitor_key", created);
    return created;
  } catch {
    return `khv_${Math.random().toString(36).slice(2, 12)}`;
  }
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

export const PublicArtistPage: React.FC<{
  onNavigatePath: (path: string) => void;
  onNavigateTab: (tab: string) => void;
}> = ({ onNavigatePath, onNavigateTab }) => {
  const [slug, setSlug] = useState<string>(() => extractArtistSlug());
  const [artist, setArtist] = useState<PublicArtistPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);

  // Follow state
  const [visitorKey] = useState<string>(() => getOrCreateVisitorKey());
  const [followerCount, setFollowerCount] = useState<number>(0);
  const [following, setFollowing] = useState<boolean>(false);
  const [followBusy, setFollowBusy] = useState<boolean>(false);

  // Direct fan signup form
  const [fanEmail, setFanEmail] = useState("");
  const [fanName, setFanName] = useState("");
  const [fanCity, setFanCity] = useState("");
  const [fanPhone, setFanPhone] = useState("");
  const [consentMarketing, setConsentMarketing] = useState(false);
  const [consentSms, setConsentSms] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribeNotice, setSubscribeNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const syncSlug = () => setSlug(extractArtistSlug());
    window.addEventListener("popstate", syncSlug);
    return () => window.removeEventListener("popstate", syncSlug);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!slug) {
      setArtist(null);
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setSubscribeNotice(null);

    api.publicContent
      .getPublicArtistBySlug(slug)
      .then((res) => {
        if (cancelled) return;
        if (res?.artist) {
          setArtist(res.artist);
          setFollowerCount(res.artist.followerCount || 0);
          setNotFound(false);

          const utms = readUtmParams();
          void api.publicDiscovery
            .trackEvent({
              targetType: "artist",
              targetSlug: res.artist.slug,
              eventType: "page_view",
              ...utms,
            })
            .catch(() => {});

          void api.publicDiscovery
            .getArtistFollowState(res.artist.slug, visitorKey)
            .then((fRes) => {
              if (!cancelled && fRes?.success) {
                setFollowerCount(fRes.followerCount);
                setFollowing(fRes.following);
              }
            })
            .catch(() => {});
        } else {
          setArtist(null);
          setNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setArtist(null);
          setNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, visitorKey]);

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleToggleFollow = async () => {
    if (!artist || followBusy) return;
    setFollowBusy(true);
    try {
      const res = await api.publicDiscovery.toggleArtistFollow(artist.slug, visitorKey);
      if (res?.success) {
        setFollowing(res.following);
        setFollowerCount(res.followerCount);
      }
    } catch {
      // ignore gracefully
    } finally {
      setFollowBusy(false);
    }
  };

  const handleTrackOutbound = (platform: string) => {
    if (!artist) return;
    const utms = readUtmParams();
    void api.publicDiscovery
      .trackEvent({
        targetType: "artist",
        targetSlug: artist.slug,
        eventType: "smart_link_click",
        platform,
        ...utms,
      })
      .catch(() => {});
  };

  const handleFanSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artist || subscribing) return;
    setSubscribeNotice(null);
    if (!consentMarketing) {
      setSubscribeNotice({
        type: "error",
        text: "Please check the consent box so the artist can send you release and tour updates.",
      });
      return;
    }
    setSubscribing(true);
    try {
      const utms = readUtmParams();
      const res = await api.publicDiscovery.subscribeFan(artist.slug, {
        email: fanEmail.trim(),
        name: fanName.trim() || undefined,
        city: fanCity.trim() || undefined,
        phone: consentSms && fanPhone.trim() ? fanPhone.trim() : undefined,
        consentMarketing,
        consentSms,
        ...utms,
      });
      setFanEmail("");
      setFanName("");
      setFanCity("");
      setFanPhone("");
      setConsentSms(false);
      setSubscribeNotice({
        type: "success",
        text: res.message || "Subscribed for direct artist updates.",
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

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto py-14 space-y-6 animate-pulse">
        <div className="h-8 w-44 rounded-lg bg-[var(--bento-elevated)]" />
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-8 space-y-4">
          <div className="h-10 w-72 rounded-lg bg-[var(--bento-elevated)]" />
          <div className="h-4 w-full max-w-xl rounded bg-[var(--bento-elevated)]" />
          <div className="h-4 w-2/3 rounded bg-[var(--bento-elevated)]" />
        </div>
      </div>
    );
  }

  if (notFound || !artist) {
    return (
      <div className="max-w-2xl mx-auto py-20 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center">
          <Music2 className="w-7 h-7 text-[var(--bento-muted)]" />
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-red-400">
            Artist Showcase Unavailable
          </p>
          <h1 className="text-2xl font-extrabold text-[var(--bento-text)]">
            This artist page is private or does not exist
          </h1>
          <p className="text-sm text-[var(--bento-muted)] max-w-md mx-auto">
            Artists on KeedoHub choose when to publish their showcase profile. Check the link spelling or explore KeedoHub Discovery.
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

  const displayName = artist.stageName || artist.name;
  const websiteHref = sanitizeSafeExternalUrl(artist.website);
  const supportHref = sanitizeSafeExternalUrl(artist.supportCta?.url);
  const streamingEntries = Object.entries(artist.streamingLinks || {})
    .map(([label, url]) => [label, sanitizeSafeExternalUrl(url)] as const)
    .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));
  const socialEntries = Object.entries(artist.socialLinks || {})
    .map(([label, url]) => [label, sanitizeSafeExternalUrl(url)] as const)
    .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));
  const shows = artist.upcomingShows || [];
  const announcements = artist.announcements || [];
  const featuredLinks = (artist.featuredLinks || [])
    .map((l) => ({ ...l, safeUrl: sanitizeSafeExternalUrl(l.url) }))
    .filter((l) => Boolean(l.safeUrl));

  return (
    <div className="max-w-5xl mx-auto py-8 sm:py-12 space-y-8">
      {/* Top editorial breadcrumb & share bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab("trending")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> KeedoHub Discovery Network
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={followBusy}
            onClick={() => void handleToggleFollow()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer tabular-nums ${
              following
                ? "border-emerald-500/40 bg-emerald-600/15 text-emerald-500"
                : "border-[var(--accent-border)] bg-theme-accent text-white"
            }`}
          >
            {following ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>{following ? "Following" : "Follow Artist"}</span>
            <span className="font-mono text-[11px] opacity-90">({followerCount})</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyShareUrl()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] text-xs font-semibold text-[var(--bento-text)] hover:border-red-800/60 transition-colors cursor-pointer"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Link Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-red-400" /> Share Profile
              </>
            )}
          </button>
        </div>
      </div>

      {/* Hero Editorial Card */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-red-400">
              <span>Artist Showcase</span>
              {(artist.primaryGenre || artist.genre) && (
                <>
                  <span className="text-zinc-600">/</span>
                  <span className="text-[var(--bento-muted)]">
                    {artist.primaryGenre || artist.genre}
                    {Array.isArray(artist.secondaryGenres) && artist.secondaryGenres.length > 0
                      ? ` · ${artist.secondaryGenres.join(" · ")}`
                      : artist.subgenre
                        ? ` · ${artist.subgenre}`
                        : ""}
                  </span>
                </>
              )}
              {artist.openToCollaborations && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono text-emerald-400 tracking-wider">
                  <Handshake className="w-3 h-3" /> Open to Collabs
                </span>
              )}
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--bento-text)]">
              {displayName}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--bento-muted)]">
              {artist.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-red-400" />
                  {artist.location}
                </span>
              )}
              <span className="font-mono tabular-nums text-[var(--bento-subtle)]">
                {followerCount} {followerCount === 1 ? "Follower" : "Followers"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-end">
            {supportHref && artist.supportCta?.label && (
              <a
                href={supportHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleTrackOutbound("support_cta")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-bold transition-colors"
              >
                <Heart className="w-3.5 h-3.5" /> {artist.supportCta.label}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            )}
            {websiteHref && (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleTrackOutbound("official_site")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-bold transition-colors"
              >
                <Globe className="w-3.5 h-3.5" /> Official Site
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {artist.bio && (
          <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-3xl whitespace-pre-line">
            {artist.bio}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {artist.visualMood && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-3 text-xs text-[var(--bento-muted)]">
              <span className="font-bold text-[var(--bento-text)]">Creative Mood &amp; Direction: </span>
              {artist.visualMood}
            </div>
          )}
          {artist.openToCollaborations && artist.collaborationNote && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-3 text-xs text-[var(--bento-muted)]">
              <span className="font-bold text-[var(--bento-text)]">Collaboration Note: </span>
              {artist.collaborationNote}
            </div>
          )}
        </div>

        {/* Streaming & Social Links */}
        {(streamingEntries.length > 0 || socialEntries.length > 0 || featuredLinks.length > 0) && (
          <div className="pt-2 flex flex-wrap gap-2.5">
            {streamingEntries.map(([platform, href]) => {
              const displayLabel =
                platform === "appleMusic"
                  ? "Apple Music"
                  : platform === "youtubeMusic"
                  ? "YouTube Music"
                  : platform === "spotify"
                  ? "Spotify"
                  : platform;
              return (
                <a
                  key={`stream-${platform}`}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleTrackOutbound(platform)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-900/40 bg-red-950/20 hover:bg-red-950/40 text-xs font-bold text-red-200 transition-colors capitalize"
                >
                  <Headphones className="w-3.5 h-3.5 text-red-400" />
                  {displayLabel}
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              );
            })}
            {socialEntries.map(([platform, href]) => (
              <a
                key={`social-${platform}`}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleTrackOutbound(platform)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-zinc-600 text-xs font-semibold text-[var(--bento-text)] transition-colors capitalize"
              >
                {platform}
                <ArrowUpRight className="w-3 h-3 text-[var(--bento-muted)]" />
              </a>
            ))}
            {featuredLinks.map((lnk) => (
              <a
                key={lnk.id}
                href={lnk.safeUrl!}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleTrackOutbound(`featured:${lnk.label}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] text-xs font-bold text-[var(--accent-pill-text)] transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" />
                {lnk.label}
                <ArrowUpRight className="w-3 h-3" />
              </a>
            ))}
          </div>
        )}
      </section>

      {/* Direct-to-Fan Opt-In Club */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-400">
              <Bell className="w-3.5 h-3.5" /> Direct Fan Updates
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--bento-text)]">
              Join {displayName}&apos;s Release &amp; Tour List
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Receive direct release alerts, pre-save links, and tour announcements—no algorithmic feed required.
            </p>
          </div>
        </div>

        <form onSubmit={handleFanSubscribe} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="email"
              required
              value={fanEmail}
              onChange={(e) => setFanEmail(e.target.value)}
              placeholder="Your email address *"
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={fanName}
              onChange={(e) => setFanName(e.target.value)}
              placeholder="Name (optional)"
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={fanCity}
              onChange={(e) => setFanCity(e.target.value)}
              placeholder="City (for tour alerts)"
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3.5 py-2.5 text-xs text-[var(--bento-text)]"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {subscribing ? "Joining..." : "Get Updates"}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-[var(--bento-muted)]">
            <label className="inline-flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={consentMarketing}
                onChange={(e) => setConsentMarketing(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Yes, I consent to receive direct music and live show emails from {displayName}. Unsubscribe anytime.
              </span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={consentSms}
                onChange={(e) => setConsentSms(e.target.checked)}
              />
              <span>Also allow SMS drop alerts</span>
            </label>
            {consentSms && (
              <input
                type="tel"
                value={fanPhone}
                onChange={(e) => setFanPhone(e.target.value)}
                placeholder="Mobile number (+234...)"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
              />
            )}
          </div>

          {subscribeNotice && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                subscribeNotice.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-400"
              }`}
            >
              {subscribeNotice.text}
            </div>
          )}
        </form>
      </section>

      {/* Upcoming Shows & Announcements */}
      {(shows.length > 0 || announcements.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {shows.length > 0 && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
                <Calendar className="w-4 h-4 text-red-400" />
                <span>Upcoming Shows &amp; Sessions</span>
              </div>
              <div className="space-y-2.5">
                {shows.map((sh) => {
                  const ticketHref = sanitizeSafeExternalUrl(sh.ticketUrl);
                  return (
                    <div
                      key={sh.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--bento-text)] truncate">{sh.title}</p>
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          {sh.date} · {sh.venue ? `${sh.venue} · ` : ""}
                          {sh.city}
                        </p>
                      </div>
                      {ticketHref && (
                        <a
                          href={ticketHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleTrackOutbound(`ticket:${sh.title}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#991B1B] px-3 py-1.5 text-[11px] font-bold text-white shrink-0"
                        >
                          Tickets <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {announcements.length > 0 && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
                <Megaphone className="w-4 h-4 text-red-400" />
                <span>Artist Announcements</span>
              </div>
              <div className="space-y-2.5">
                {announcements.map((ann) => {
                  const annHref = sanitizeSafeExternalUrl(ann.linkUrl);
                  return (
                    <div
                      key={ann.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-[var(--bento-text)]">{ann.title}</p>
                        <span className="font-mono text-[10px] text-[var(--bento-subtle)] shrink-0">
                          {ann.createdAt ? ann.createdAt.slice(0, 10) : ""}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--bento-muted)] leading-relaxed">{ann.body}</p>
                      {annHref && (
                        <a
                          href={annHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-red-400 hover:underline"
                        >
                          Read More <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Verified Highlights & Press Clippings */}
      {((artist.highlights && artist.highlights.length > 0) ||
        (artist.pressCoverage && artist.pressCoverage.length > 0)) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {artist.highlights && artist.highlights.length > 0 && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
                <BookOpen className="w-4 h-4 text-red-400" />
                <span>Career Highlights</span>
              </div>
              <ul className="space-y-2 text-xs text-[var(--bento-muted)]">
                {artist.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono text-[10px] font-bold text-red-400 tabular-nums shrink-0 mt-0.5">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[var(--bento-text)] leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {artist.pressCoverage && artist.pressCoverage.length > 0 && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
                <Mic2 className="w-4 h-4 text-red-400" />
                <span>Selected Press</span>
              </div>
              <div className="space-y-2.5">
                {artist.pressCoverage.map((mention, idx) => {
                  const pressHref = sanitizeSafeExternalUrl(mention.url);
                  return (
                    <div
                      key={mention.id || idx}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-red-400 font-bold">
                        <span>{mention.publication}</span>
                        {mention.date && <span className="text-[var(--bento-subtle)]">{mention.date}</span>}
                      </div>
                      <p className="font-semibold text-[var(--bento-text)] leading-snug">
                        {mention.quote ? `“${mention.quote}”` : mention.headline}
                      </p>
                      {mention.quote && (
                        <p className="text-[11px] text-[var(--bento-muted)]">{mention.headline}</p>
                      )}
                      {pressHref && (
                        <a
                          href={pressHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-red-400 hover:underline"
                        >
                          Read Feature <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Public Discography */}
      <section className="space-y-5">
        <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--bento-text)]">
              Published Releases
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Click any release for tracklist details, smart links, and share cards.
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--bento-muted)] tabular-nums">
            {artist.releases.length} {artist.releases.length === 1 ? "Release" : "Releases"}
          </span>
        </div>

        {artist.releases.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-10 text-center space-y-2">
            <Disc3 className="w-7 h-7 mx-auto text-[var(--bento-muted)]" />
            <p className="text-sm font-semibold text-[var(--bento-text)]">
              No public releases listed yet
            </p>
            <p className="text-xs text-[var(--bento-muted)]">
              Upcoming music will appear here once enabled for public showcase.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {artist.releases.map((rel) => {
              const releasePath = `/r/${encodeURIComponent(rel.slug)}`;
              const relCanonical = resolveCanonicalReleaseLinks(rel);
              const streamHref = sanitizeSafeExternalUrl(
                relCanonical.mainReleaseLink || relCanonical.preSaveLink || undefined
              );
              const relGenres = Array.from(
                new Set(
                  [
                    rel.primaryGenre || rel.genre,
                    ...(Array.isArray(rel.secondaryGenres) ? rel.secondaryGenres : []),
                  ]
                    .map((g) => (typeof g === "string" ? g.trim() : ""))
                    .filter(Boolean)
                )
              );
              const relDist = normalizeDistributionStatus(rel.distributionStatus);
              const distLabel =
                relDist === "live" && relCanonical.hasMainReleaseLink
                  ? "Live"
                  : relDist === "processing"
                    ? "Processing"
                    : relDist === "submitted"
                      ? "Submitted"
                      : relDist === "delayed"
                        ? "Delayed"
                        : relCanonical.hasPreSaveLink
                          ? "Pre-Save"
                          : null;
              return (
                <article
                  key={rel.id}
                  className="group rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col hover:border-red-900/60 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onNavigatePath(releasePath)}
                    className="block w-full aspect-square bg-[#23232A] relative overflow-hidden text-left cursor-pointer"
                    aria-label={`View release ${rel.title}`}
                  >
                    {rel.coverUrl ? (
                      <img
                        src={rel.coverUrl}
                        alt={`${rel.title} cover artwork`}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#23232A]">
                        <Disc3 className="w-10 h-10 text-zinc-400 mb-2" />
                        <span className="text-xs font-bold text-zinc-200 line-clamp-2">
                          {rel.title}
                        </span>
                        <span className="text-[10px] uppercase tracking-widest text-zinc-400 mt-1">
                          {rel.releaseType}
                        </span>
                      </div>
                    )}
                  </button>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                          {rel.releaseType} {rel.releaseDate ? `· ${rel.releaseDate}` : ""}
                        </p>
                        {distLabel && (
                          <span className="text-[10px] font-mono uppercase text-emerald-400">
                            {distLabel}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[var(--bento-text)] mt-0.5 line-clamp-1">
                        {rel.title}
                      </h3>
                      {relGenres.length > 0 && (
                        <p className="text-xs text-[var(--bento-muted)]">{relGenres.join(" · ")}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigatePath(releasePath)}
                        className="text-xs font-bold text-[var(--bento-text)] hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
                      >
                        Open Release Page <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      {streamHref && (
                        <a
                          href={streamHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleTrackOutbound(`release_listen:${rel.title}`)}
                          className="text-[11px] font-semibold text-red-400 hover:underline inline-flex items-center gap-1"
                        >
                          {rel.distributionStatus !== "live" && (rel.preSaveUrl || rel.preSaveLink) ? "Pre-Save" : "Listen"}{" "}
                          <Copy className="w-3 h-3 hidden" />
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* KH Culture Stories & KH Sessions Episodes */}
      {((artist.cultureStories && artist.cultureStories.length > 0) ||
        (artist.khSessions && artist.khSessions.length > 0)) && (
        <section className="space-y-5">
          <div className="border-b border-[var(--bento-border)] pb-3">
            <h2 className="text-lg sm:text-xl font-bold text-[var(--bento-text)]">
              KH Culture Stories &amp; KH Sessions
            </h2>
            <p className="text-xs text-[var(--bento-muted)]">
              Published editorial spotlights, release announcements, and animated artist interviews.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(artist.khSessions || []).map((ep) => {
              const sessionPath = `/sessions/${encodeURIComponent(ep.slug)}`;
              return (
                <article
                  key={ep.id}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-red-400">
                      <Mic2 className="w-3 h-3" />
                      <span>
                        KH Sessions{ep.episodeNumber ? ` #${ep.episodeNumber}` : ""}
                        {ep.durationLabel ? ` · ${ep.durationLabel}` : ""}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[var(--bento-text)] line-clamp-1">{ep.title}</h3>
                    {ep.subtitle && (
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{ep.subtitle}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigatePath(sessionPath)}
                      className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-red-400 hover:underline cursor-pointer"
                    >
                      Watch Episode <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                </article>
              );
            })}

            {(artist.cultureStories || []).map((story) => {
              const storyPath = `/journal/${encodeURIComponent(story.slug)}`;
              return (
                <article
                  key={story.id}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-1.5"
                >
                  <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-red-400">
                    <BookOpen className="w-3 h-3" />
                    <span>
                      KH Culture{story.readTime ? ` · ${story.readTime}` : ""}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[var(--bento-text)] line-clamp-1">{story.title}</h3>
                  <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{story.subtitle}</p>
                  <button
                    type="button"
                    onClick={() => onNavigatePath(storyPath)}
                    className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-red-400 hover:underline cursor-pointer"
                  >
                    Read Story <ArrowUpRight className="w-3 h-3" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
