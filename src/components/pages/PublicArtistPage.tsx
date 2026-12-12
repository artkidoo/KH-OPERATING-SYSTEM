import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Disc3,
  Globe,
  Headphones,
  MapPin,
  Music2,
  Share2,
} from "lucide-react";
import { api } from "../../services/api";

interface PublicArtistReleaseSummary {
  id: string;
  slug: string;
  title: string;
  releaseType: string;
  releaseDate: string;
  genre: string;
  coverUrl?: string;
  streamingLink?: string;
  preSaveLink?: string;
}

interface PublicArtistPayload {
  slug: string;
  name: string;
  stageName: string;
  genre: string;
  subgenre?: string;
  location?: string;
  bio?: string;
  visualMood?: string;
  socialLinks: Record<string, string>;
  streamingLinks: Record<string, string>;
  website?: string;
  releases: PublicArtistReleaseSummary[];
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

export const PublicArtistPage: React.FC<{
  onNavigatePath: (path: string) => void;
  onNavigateTab: (tab: string) => void;
}> = ({ onNavigatePath, onNavigateTab }) => {
  const [slug, setSlug] = useState<string>(() => extractArtistSlug());
  const [artist, setArtist] = useState<PublicArtistPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);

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
    api.publicContent
      .getPublicArtistBySlug(slug)
      .then((res) => {
        if (cancelled) return;
        if (res?.artist) {
          setArtist(res.artist);
          setNotFound(false);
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
  }, [slug]);

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto py-14 space-y-6 animate-pulse">
        <div className="h-8 w-44 rounded-lg bg-[#23232A]" />
        <div className="rounded-2xl border border-zinc-800/80 bg-[#121218] p-8 space-y-4">
          <div className="h-10 w-72 rounded-lg bg-[#23232A]" />
          <div className="h-4 w-full max-w-xl rounded bg-[#23232A]" />
          <div className="h-4 w-2/3 rounded bg-[#23232A]" />
        </div>
      </div>
    );
  }

  if (notFound || !artist) {
    return (
      <div className="max-w-2xl mx-auto py-20 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#23232A] border border-zinc-800 flex items-center justify-center">
          <Music2 className="w-7 h-7 text-zinc-400" />
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-red-400">
            Artist Showcase Unavailable
          </p>
          <h1 className="text-2xl font-extrabold text-[var(--bento-text)]">
            This artist page is private or does not exist
          </h1>
          <p className="text-sm text-[var(--bento-muted)] max-w-md mx-auto">
            Artists on KeedoHub choose when to publish their showcase profile. Check the link spelling or explore KeedoHub.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab("overview")}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Return to KeedoHub
        </button>
      </div>
    );
  }

  const displayName = artist.stageName || artist.name;
  const websiteHref = sanitizeSafeExternalUrl(artist.website);
  const streamingEntries = Object.entries(artist.streamingLinks || {})
    .map(([label, url]) => [label, sanitizeSafeExternalUrl(url)] as const)
    .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));
  const socialEntries = Object.entries(artist.socialLinks || {})
    .map(([label, url]) => [label, sanitizeSafeExternalUrl(url)] as const)
    .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));

  return (
    <div className="max-w-5xl mx-auto py-8 sm:py-12 space-y-10">
      {/* Top editorial breadcrumb & share bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab("for-artists")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> KeedoHub Artist Directory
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
              <Share2 className="w-3.5 h-3.5 text-red-400" /> Share Artist Profile
            </>
          )}
        </button>
      </div>

      {/* Hero Editorial Card */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 sm:p-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-red-400">
              <span>Artist Showcase</span>
              {artist.genre && (
                <>
                  <span className="text-zinc-600">/</span>
                  <span className="text-[var(--bento-muted)]">
                    {artist.genre}
                    {artist.subgenre ? ` · ${artist.subgenre}` : ""}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[var(--bento-text)]">
              {displayName}
            </h1>
            {artist.location && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bento-muted)]">
                <MapPin className="w-3.5 h-3.5 text-red-400" />
                {artist.location}
              </p>
            )}
          </div>

          {websiteHref && (
            <a
              href={websiteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 self-start md:self-end px-4 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-bold transition-colors"
            >
              <Globe className="w-3.5 h-3.5" /> Official Site
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {artist.bio && (
          <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-3xl whitespace-pre-line">
            {artist.bio}
          </p>
        )}

        {artist.visualMood && (
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-3 text-xs text-[var(--bento-muted)]">
            <span className="font-bold text-[var(--bento-text)]">Creative Mood & Direction: </span>
            {artist.visualMood}
          </div>
        )}

        {/* Streaming & Social Links */}
        {(streamingEntries.length > 0 || socialEntries.length > 0) && (
          <div className="pt-2 flex flex-wrap gap-2.5">
            {streamingEntries.map(([platform, href]) => (
              <a
                key={`stream-${platform}`}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-900/40 bg-red-950/20 hover:bg-red-950/40 text-xs font-bold text-red-200 transition-colors capitalize"
              >
                <Headphones className="w-3.5 h-3.5 text-red-400" />
                {platform}
                <ArrowUpRight className="w-3 h-3" />
              </a>
            ))}
            {socialEntries.map(([platform, href]) => (
              <a
                key={`social-${platform}`}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-zinc-600 text-xs font-semibold text-[var(--bento-text)] transition-colors capitalize"
              >
                {platform}
                <ArrowUpRight className="w-3 h-3 text-[var(--bento-muted)]" />
              </a>
            ))}
          </div>
        )}
      </section>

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
              const streamHref = sanitizeSafeExternalUrl(rel.streamingLink || rel.preSaveLink);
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
                      <p className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                        {rel.releaseType} {rel.releaseDate ? `· ${rel.releaseDate}` : ""}
                      </p>
                      <h3 className="text-base font-bold text-[var(--bento-text)] mt-0.5 line-clamp-1">
                        {rel.title}
                      </h3>
                      {rel.genre && (
                        <p className="text-xs text-[var(--bento-muted)]">{rel.genre}</p>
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
                          className="text-[11px] font-semibold text-red-400 hover:underline inline-flex items-center gap-1"
                        >
                          Listen <Copy className="w-3 h-3 hidden" />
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
    </div>
  );
};
