import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Disc3,
  Download,
  ExternalLink,
  ListMusic,
  Mail,
  MapPin,
  Share2,
  User as UserIcon,
} from "lucide-react";
import { api } from "../../services/api";

interface PressKitPromoAsset {
  key: string;
  label: string;
  format?: string;
  width?: number;
  height?: number;
  url: string;
}

interface PublicReleasePressKit {
  releaseId: string;
  slug: string;
  pressKitPath: string;
  releasePagePath: string;
  title: string;
  artistName: string;
  featuredArtists: string[];
  releaseType: string;
  genre: string;
  secondaryGenres: string[];
  releaseDate: string;
  distributionStatus: string;
  headlineNote?: string;
  coverUrl?: string;
  songStory?: string;
  artistBio?: string;
  location?: string;
  artistPublicSlug?: string;
  tracks: Array<{ trackNumber: number; title: string; durationSeconds?: number }>;
  collaboratorCredits: Array<{ id: string; name: string; role: string; handle?: string; platform?: string }>;
  streamingLinks: Record<string, string>;
  destinationVerification: Record<
    string,
    { source: "artist_supplied" | "provider_verified"; verificationStatus: "unverified" | "verified" | "mismatch" }
  >;
  socialLinks: Record<string, string>;
  approvedPromoAssets: PressKitPromoAsset[];
  approvedContact: null | {
    name?: string;
    email?: string;
    role?: string;
  };
  updatedAt: string;
}

function extractPressKitSlug(): string {
  if (typeof window === "undefined") return "";
  const match = window.location.pathname.match(/^\/r\/([^/]+)\/press-kit\/?$/i);
  return match ? decodeURIComponent(match[1]) : "";
}

function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

const PLATFORM_LABELS: Record<string, string> = {
  spotify: "Spotify",
  appleMusic: "Apple Music",
  youtubeMusic: "YouTube Music",
  audiomack: "Audiomack",
  boomplay: "Boomplay",
  deezer: "Deezer",
  tidal: "Tidal",
  presave: "Pre-Save",
};

export const PublicReleasePressKitPage: React.FC<{
  onNavigatePath: (path: string) => void;
  onNavigateTab: (tab: string) => void;
}> = ({ onNavigatePath }) => {
  const [slug, setSlug] = useState<string>(() => extractPressKitSlug());
  const [kit, setKit] = useState<PublicReleasePressKit | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedBio, setCopiedBio] = useState(false);

  useEffect(() => {
    const sync = () => setSlug(extractPressKitSlug());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  useEffect(() => {
    let active = true;
    if (!slug) {
      setKit(null);
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    api.publicContent
      .getPublicReleasePressKit(slug)
      .then((res) => {
        if (!active) return;
        if (res?.pressKit) {
          setKit(res.pressKit);
          setNotFound(false);
        } else {
          setKit(null);
          setNotFound(true);
        }
      })
      .catch(() => {
        if (active) {
          setKit(null);
          setNotFound(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      // Clipboard API unavailable
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <Disc3 className="w-7 h-7 mx-auto text-[#FF1E1E] animate-spin" />
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-400">
            Loading Release Press Kit
          </p>
        </div>
      </div>
    );
  }

  if (notFound || !kit) {
    return (
      <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-[#0C0C0C] p-6 text-center space-y-4">
          <Disc3 className="w-8 h-8 mx-auto text-zinc-500" />
          <h1 className="text-lg font-bold font-['Space_Grotesk']">Press Kit Not Available</h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            This release press kit has not been published yet or is disabled by the artist.
          </p>
          <button
            type="button"
            onClick={() => onNavigatePath(slug ? `/r/${encodeURIComponent(slug)}` : "/")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF1E1E] hover:bg-red-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{slug ? "Back to Release Page" : "Back Home"}</span>
          </button>
        </div>
      </div>
    );
  }

  const streamingEntries = Object.entries(kit.streamingLinks || {}).filter(([, url]) => Boolean(url));
  const socialEntries = Object.entries(kit.socialLinks || {}).filter(([, url]) => Boolean(url));
  const currentUrl = typeof window !== "undefined" ? window.location.href : "";

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigatePath(kit.releasePagePath)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#0C0C0C] hover:border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-300 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Smart Link Page</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void copyText(currentUrl, () => {
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 1800);
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#0C0C0C] hover:border-[#FF1E1E]/60 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5 text-[#FF1E1E]" />}
              <span>{copiedLink ? "Copied Link" : "Copy Press Kit Link"}</span>
            </button>
          </div>
        </div>

        {/* Hero Press Kit Card */}
        <section className="rounded-3xl border border-zinc-800 bg-[#0B0B0B] overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-[280px,1fr] gap-6 p-5 sm:p-8 items-start">
            <div className="space-y-3">
              <div className="aspect-square rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800">
                {kit.coverUrl ? (
                  <img
                    src={kit.coverUrl}
                    alt={`${kit.title} approved cover artwork`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-600">
                    <Disc3 className="w-12 h-12" />
                  </div>
                )}
              </div>
              {kit.coverUrl && (
                <a
                  href={kit.coverUrl}
                  download={`${kit.slug}-cover-artwork`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-[#141414] hover:border-[#FF1E1E]/60 px-3 py-2 text-xs font-bold text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>Download Cover Artwork</span>
                </a>
              )}
            </div>

            <div className="space-y-4 min-w-0">
              <div className="space-y-2">
                <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#FF1E1E] font-bold">
                  Official Release Press Kit · {kit.releaseType}
                </p>
                <h1 className="text-2xl sm:text-4xl font-extrabold font-['Space_Grotesk'] tracking-tight text-white">
                  {kit.title}
                </h1>
                <p className="text-sm sm:text-base font-semibold text-zinc-300">
                  {kit.artistName}
                  {kit.featuredArtists.length > 0 ? ` feat. ${kit.featuredArtists.join(", ")}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400 font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                  {kit.releaseDate || "Date TBA"}
                </span>
                {kit.genre && <span>{kit.genre}</span>}
                {kit.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                    {kit.location}
                  </span>
                )}
              </div>

              {kit.headlineNote && (
                <div className="rounded-xl border border-zinc-800 bg-[#121212] p-3.5 text-xs text-zinc-200 leading-relaxed">
                  {kit.headlineNote}
                </div>
              )}

              {/* Verified / Public Streaming Links */}
              {streamingEntries.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-500 font-bold">
                    Official Listening Links
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {streamingEntries.map(([plat, url]) => {
                      const ver = kit.destinationVerification?.[plat];
                      const isVerified = ver?.source === "provider_verified" && ver?.verificationStatus === "verified";
                      return (
                        <a
                          key={plat}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#141414] hover:border-[#FF1E1E] px-3 py-2 text-xs font-bold text-white transition-colors"
                        >
                          <span>{PLATFORM_LABELS[plat] || plat}</span>
                          {isVerified && (
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" aria-label="Provider verified" />
                          )}
                          <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Story & Approved Artist Bio */}
        {(kit.songStory || kit.artistBio) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {kit.songStory && (
              <div className="rounded-2xl border border-zinc-800 bg-[#0C0C0C] p-5 space-y-2.5">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                  About This Release
                </p>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
                  {kit.songStory}
                </p>
              </div>
            )}
            {kit.artistBio && (
              <div className="rounded-2xl border border-zinc-800 bg-[#0C0C0C] p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                    Approved Artist Bio
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(kit.artistBio || "", () => {
                        setCopiedBio(true);
                        setTimeout(() => setCopiedBio(false), 1800);
                      })
                    }
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {copiedBio ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedBio ? "Copied" : "Copy Bio"}</span>
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
                  {kit.artistBio}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Approved Promo Assets (Individual Downloads — NO Bulk ZIP) */}
        {kit.approvedPromoAssets.length > 0 && (
          <section className="rounded-2xl border border-zinc-800 bg-[#0C0C0C] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                  Approved Press Images
                </p>
                <p className="text-xs text-zinc-400">Download individual approved promotional visuals for press or social coverage.</p>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">
                {kit.approvedPromoAssets.length} asset(s)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {kit.approvedPromoAssets.map((asset) => (
                <div
                  key={asset.key}
                  className="rounded-xl border border-zinc-800 bg-[#121212] overflow-hidden flex flex-col"
                >
                  <div className="aspect-square bg-zinc-900 overflow-hidden">
                    <img
                      src={asset.url}
                      alt={asset.label}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2 mt-auto">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{asset.label}</p>
                      {asset.width && asset.height && (
                        <p className="text-[10px] font-mono text-zinc-500">
                          {asset.width} × {asset.height}
                        </p>
                      )}
                    </div>
                    <a
                      href={asset.url}
                      download={`${kit.slug}-${asset.key}`}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-zinc-800 hover:bg-[#FF1E1E] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tracklist & Credits */}
        {(kit.tracks.length > 0 || kit.collaboratorCredits.length > 0) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {kit.tracks.length > 0 && (
              <div className="rounded-2xl border border-zinc-800 bg-[#0C0C0C] p-5 space-y-3">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold inline-flex items-center gap-1.5">
                  <ListMusic className="w-3.5 h-3.5" />
                  Tracklist
                </p>
                <ol className="divide-y divide-zinc-800">
                  {kit.tracks.map((t) => (
                    <li key={`${t.trackNumber}-${t.title}`} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-zinc-500 w-5">{String(t.trackNumber).padStart(2, "0")}</span>
                        <span className="text-white font-semibold truncate">{t.title}</span>
                      </div>
                      {t.durationSeconds ? (
                        <span className="font-mono text-[11px] text-zinc-500">{formatDuration(t.durationSeconds)}</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {kit.collaboratorCredits.length > 0 && (
              <div className="rounded-2xl border border-zinc-800 bg-[#0C0C0C] p-5 space-y-3">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                  Approved Credits
                </p>
                <div className="flex flex-wrap gap-2">
                  {kit.collaboratorCredits.map((c) => (
                    <span
                      key={c.id}
                      className="rounded-lg border border-zinc-800 bg-[#141414] px-3 py-1.5 text-xs text-white"
                    >
                      <span className="font-semibold">{c.name}</span>
                      {c.role && <span className="text-zinc-400"> · {c.role}</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Opt-In Press Contact & Socials */}
        {(kit.approvedContact || socialEntries.length > 0 || kit.artistPublicSlug) && (
          <section className="rounded-2xl border border-zinc-800 bg-[#0C0C0C] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            {kit.approvedContact ? (
              <div className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                  Approved Press Contact
                </p>
                <p className="text-sm font-bold text-white">
                  {kit.approvedContact.name || "Press / Management"}
                  {kit.approvedContact.role ? ` · ${kit.approvedContact.role}` : ""}
                </p>
                {kit.approvedContact.email && (
                  <a
                    href={`mailto:${kit.approvedContact.email}`}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#FF1E1E]" />
                    <span>{kit.approvedContact.email}</span>
                  </a>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-500 font-bold">
                  Artist Links
                </p>
                <p className="text-xs text-zinc-400">Connect with {kit.artistName} on official channels.</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {kit.artistPublicSlug && (
                <button
                  type="button"
                  onClick={() => onNavigatePath(`/artist/${encodeURIComponent(kit.artistPublicSlug!)}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#141414] hover:border-zinc-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>Artist Profile</span>
                </button>
              )}
              {socialEntries.map(([plat, url]) => (
                <a
                  key={plat}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-[#141414] hover:border-zinc-600 px-3 py-1.5 text-xs font-semibold text-zinc-200 capitalize"
                >
                  <span>{plat}</span>
                  <ExternalLink className="w-3 h-3 text-zinc-500" />
                </a>
              ))}
            </div>
          </section>
        )}

        <footer className="text-center text-[10px] font-mono text-zinc-600 pt-2">
          Release press kit powered by KeedoHub · Approved public metadata only (no private master audio).
        </footer>
      </div>
    </div>
  );
};
