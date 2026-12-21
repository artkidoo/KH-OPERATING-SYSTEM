import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Film, Play, Share2, Tv } from "lucide-react";
import { api } from "../../services/api";
import type { PublicKhSessionEpisode } from "../../types";

interface KhSessionsPublicViewProps {
  initialEpisodeSlug?: string | null;
  onSelectEpisode?: (slug: string | null) => void;
  onBackToCulture?: () => void;
}

function isSafeHttpOrRelativeUrl(raw?: string | null): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("vbscript:") || lower.startsWith("data:image/svg")) {
    return false;
  }
  if (s.startsWith("/") && !s.startsWith("//")) return true;
  if (lower.startsWith("data:image/")) {
    return /^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=]+$/i.test(s);
  }
  return lower.startsWith("https://") || lower.startsWith("http://");
}

function formatDateLabel(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

export const KhSessionsPublicView: React.FC<KhSessionsPublicViewProps> = ({
  initialEpisodeSlug,
  onSelectEpisode,
  onBackToCulture,
}) => {
  const [episodes, setEpisodes] = useState<PublicKhSessionEpisode[]>([]);
  const [hostSummary, setHostSummary] = useState<{
    characterName: string;
    roleLabel: string;
    approvalStatus: "pending_reference" | "reference_submitted" | "approved";
    approvedCharacterUrl?: string;
  } | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialEpisodeSlug || null);
  const [detail, setDetail] = useState<{
    episode: PublicKhSessionEpisode;
    linkedArtist: { stageName: string; slug: string; location?: string; genre?: string; avatarUrl?: string } | null;
    associatedReleases: Array<{ id: string; title: string; releaseType?: string; releaseDate?: string; slug: string; coverUrl?: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSlug(initialEpisodeSlug || null);
  }, [initialEpisodeSlug]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api.khSessions
      .getPublicEpisodes()
      .then((res) => {
        if (!active) return;
        setEpisodes(Array.isArray(res.episodes) ? res.episodes : []);
        setHostSummary(res.hostSummary || null);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || "Could not load KH Sessions episodes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedSlug) {
      setDetail(null);
      return;
    }
    let active = true;
    api.khSessions
      .getPublicEpisode(selectedSlug)
      .then((res) => {
        if (!active) return;
        setDetail({
          episode: res.episode,
          linkedArtist: res.linkedArtist || null,
          associatedReleases: Array.isArray(res.associatedReleases) ? res.associatedReleases : [],
        });
        if (typeof document !== "undefined") {
          document.title = `${res.episode.title} — KH Sessions · KeedoHub`;
        }
      })
      .catch(() => {
        if (!active) return;
        setDetail(null);
      });
    return () => {
      active = false;
    };
  }, [selectedSlug]);

  const handleOpenEpisode = (slug: string) => {
    setSelectedSlug(slug);
    onSelectEpisode?.(slug);
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "journal", sessionSlug: slug }, "", `/culture/sessions/${encodeURIComponent(slug)}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleBackToIndex = () => {
    setSelectedSlug(null);
    setDetail(null);
    onSelectEpisode?.(null);
    if (typeof window !== "undefined") {
      window.history.pushState({ tab: "journal" }, "", "/culture/sessions");
    }
  };

  const handleShareEpisode = (slug: string) => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/culture/sessions/${encodeURIComponent(slug)}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2200);
    }).catch(() => {});
  };

  if (detail) {
    const ep = detail.episode;
    const hasSafeVideo = isSafeHttpOrRelativeUrl(ep.videoUrl);
    const hasSafeCover = isSafeHttpOrRelativeUrl(ep.coverImageUrl);
    const hasSafeCaptions = isSafeHttpOrRelativeUrl(ep.captionsUrl);

    return (
      <section className="w-full space-y-8 text-left">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <button
            type="button"
            onClick={handleBackToIndex}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#EBE6DF]/80 hover:text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All KH Sessions</span>
          </button>

          <button
            type="button"
            onClick={() => handleShareEpisode(ep.slug)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-[#0C0C0C] text-xs font-medium text-[#F7F4EE] hover:border-[#FF1E1E]/60 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            {copiedSlug === ep.slug ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copiedSlug === ep.slug ? "Link Copied" : "Share Episode"}</span>
          </button>
        </div>

        <header className="space-y-4 max-w-4xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#EBE6DF]/70">
            <span className="text-[#FF1E1E] font-semibold">KH Sessions</span>
            {ep.episodeNumber ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Episode {String(ep.episodeNumber).padStart(2, "0")}</span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span>{ep.artistName}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDateLabel(ep.publishedAt)}</span>
            {ep.durationLabel ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{ep.durationLabel}</span>
              </>
            ) : null}
          </div>

          <h1 className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[#F7F4EE] leading-[1.08] text-balance">
            {ep.title}
          </h1>
          {ep.subtitle && (
            <p className="text-base sm:text-lg text-[#EBE6DF]/75 leading-relaxed max-w-3xl">
              {ep.subtitle}
            </p>
          )}
        </header>

        {/* Responsive Media Player */}
        <div className="rounded-xl overflow-hidden border border-white/10 bg-[#080808]">
          {hasSafeVideo ? (
            <video
              controls
              playsInline
              preload="metadata"
              poster={hasSafeCover ? ep.coverImageUrl : undefined}
              className="w-full aspect-video bg-[#080808]"
            >
              <source src={ep.videoUrl} />
              {hasSafeCaptions && (
                <track kind="captions" src={ep.captionsUrl} label="Captions" default />
              )}
              Your browser does not support embedded video playback.
            </video>
          ) : hasSafeCover ? (
            <div className="relative aspect-video bg-[#0B0B0B]">
              <img
                src={ep.coverImageUrl}
                alt={ep.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
                <p className="text-xs text-[#EBE6DF]/85">Episode artwork published. Video file pending final delivery.</p>
              </div>
            </div>
          ) : (
            <div className="aspect-video bg-[#0B0B0B] flex flex-col items-center justify-center p-8 text-center gap-3">
              <Film className="w-8 h-8 text-[#FF1E1E]" />
              <p className="text-sm text-[#EBE6DF]/80">Episode media pending upload.</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-6">
            <div className="space-y-3 border-b border-white/10 pb-6">
              <h2 className="font-['Space_Grotesk'] text-lg font-semibold text-[#F7F4EE]">
                About This Session
              </h2>
              <p className="text-sm sm:text-base text-[#EBE6DF]/80 leading-relaxed max-w-prose">
                {ep.description}
              </p>
            </div>

            {ep.approvedTranscriptExcerpt && (
              <div className="space-y-3 border-b border-white/10 pb-6">
                <h2 className="font-['Space_Grotesk'] text-lg font-semibold text-[#F7F4EE]">
                  Approved Interview Notes
                </h2>
                <p className="text-sm text-[#EBE6DF]/75 leading-relaxed max-w-prose whitespace-pre-line">
                  {ep.approvedTranscriptExcerpt}
                </p>
              </div>
            )}

            {ep.publicDerivatives.length > 0 && (
              <div className="space-y-4">
                <h2 className="font-['Space_Grotesk'] text-lg font-semibold text-[#F7F4EE]">
                  Clips, Cutdowns &amp; Visuals
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {ep.publicDerivatives.map((asset) => (
                    <a
                      key={asset.id}
                      href={isSafeHttpOrRelativeUrl(asset.url) ? asset.url : "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-white/10 bg-[#0C0C0C] p-4 flex items-center justify-between gap-3 hover:border-[#FF1E1E]/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#EBE6DF]/60">
                          {asset.kind.replace(/_/g, " ")}
                          {asset.aspectRatio ? ` · ${asset.aspectRatio}` : ""}
                        </div>
                        <div className="text-sm font-medium text-[#F7F4EE] truncate">{asset.title}</div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[#FF1E1E] shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#0C0C0C] p-5 space-y-4">
              <div className="text-xs text-[#EBE6DF]/60">Featured Artist</div>
              <div className="space-y-1">
                <h3 className="font-['Space_Grotesk'] text-xl font-bold text-[#F7F4EE]">
                  {detail.linkedArtist?.stageName || ep.artistName}
                </h3>
                {(detail.linkedArtist?.genre || detail.linkedArtist?.location) && (
                  <p className="text-xs text-[#EBE6DF]/65">
                    {[detail.linkedArtist?.genre, detail.linkedArtist?.location].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              {detail.linkedArtist?.slug && (
                <a
                  href={`/artist/${encodeURIComponent(detail.linkedArtist.slug)}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF1E1E] hover:underline"
                >
                  <span>Visit Artist Profile</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {detail.associatedReleases.length > 0 && (
              <div className="rounded-xl border border-white/10 bg-[#0C0C0C] p-5 space-y-4">
                <div className="text-xs text-[#EBE6DF]/60">Associated Releases</div>
                <div className="space-y-3">
                  {detail.associatedReleases.map((rel) => (
                    <a
                      key={rel.id}
                      href={`/r/${encodeURIComponent(rel.slug)}`}
                      className="flex items-center gap-3 group"
                    >
                      <div className="w-12 h-12 rounded-md overflow-hidden bg-[#141414] border border-white/10 shrink-0 flex items-center justify-center">
                        {isSafeHttpOrRelativeUrl(rel.coverUrl) ? (
                          <img
                            src={rel.coverUrl}
                            alt={rel.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-4 h-4 text-[#EBE6DF]/40" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[#F7F4EE] truncate group-hover:text-[#FF1E1E] transition-colors">
                          {rel.title}
                        </div>
                        <div className="text-[11px] text-[#EBE6DF]/55">
                          {[rel.releaseType, rel.releaseDate].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#EBE6DF]/40 group-hover:text-[#FF1E1E] shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full space-y-10 text-left">
      <div className="border-b border-white/10 pb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-3 max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-[#FF1E1E] font-semibold">
            <Tv className="w-3.5 h-3.5" />
            <span>KH Sessions · Animated Artist Interviews</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[#F7F4EE] leading-[1.06] text-balance">
            Real artist conversations, brought into one visual world.
          </h2>
          <p className="text-sm sm:text-base text-[#EBE6DF]/75 leading-relaxed max-w-2xl">
            Every published episode pairs a real recorded interview with approved artist character representation and direct links to the artist&apos;s canonical releases.
          </p>
        </div>

        {onBackToCulture && (
          <button
            type="button"
            onClick={onBackToCulture}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#EBE6DF]/80 hover:text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Culture Home</span>
          </button>
        )}
      </div>

      {loading && (
        <div className="py-12 text-sm text-[#EBE6DF]/65">Loading published KH Sessions episodes...</div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-5 text-sm text-red-200">
          {error}
        </div>
      )}

      {!loading && !error && episodes.length === 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0B0B0B] p-8 sm:p-12 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#FF1E1E]/15 border border-[#FF1E1E]/30 flex items-center justify-center text-[#FF1E1E]">
            <Film className="w-5 h-5" />
          </div>
          <h3 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[#F7F4EE]">
            No published KH Sessions episodes yet.
          </h3>
          <p className="text-sm text-[#EBE6DF]/70 leading-relaxed max-w-2xl">
            Episodes appear here strictly after a real interview is recorded, edited, artist-reviewed with explicit likeness consent, and approved for publication.
            {hostSummary && hostSummary.approvalStatus !== "approved"
              ? " The recurring host character is currently awaiting explicit founder reference approval."
              : ""}
          </p>
        </div>
      )}

      {!loading && !error && episodes.length > 0 && (
        <div className="space-y-10">
          {/* Featured Lead Episode */}
          {(() => {
            const lead = episodes.find((e) => e.featured) || episodes[0];
            const rest = episodes.filter((e) => e.id !== lead.id);
            const hasCover = isSafeHttpOrRelativeUrl(lead.coverImageUrl);
            return (
              <>
                <article className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch border-b border-white/10 pb-10">
                  <button
                    type="button"
                    onClick={() => handleOpenEpisode(lead.slug)}
                    className="lg:col-span-7 relative rounded-xl overflow-hidden bg-[#0B0B0B] border border-white/10 aspect-video lg:h-full text-left group cursor-pointer"
                  >
                    {hasCover ? (
                      <img
                        src={lead.coverImageUrl}
                        alt={lead.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#0C0C0C]">
                        <Film className="w-10 h-10 text-[#FF1E1E]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end p-5">
                      <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FF1E1E] text-white text-xs font-semibold">
                        <Play className="w-3.5 h-3.5" />
                        <span>Watch Episode</span>
                      </span>
                    </div>
                  </button>

                  <div className="lg:col-span-5 flex flex-col justify-between gap-6 py-1">
                    <div className="space-y-3">
                      <div className="text-xs text-[#EBE6DF]/65">
                        <span className="text-[#FF1E1E] font-semibold">Featured Session</span>
                        {lead.episodeNumber ? ` · Episode ${String(lead.episodeNumber).padStart(2, "0")}` : ""}
                        {lead.durationLabel ? ` · ${lead.durationLabel}` : ""}
                      </div>
                      <h3 className="font-['Space_Grotesk'] text-2xl sm:text-3xl font-bold text-[#F7F4EE] leading-tight text-balance">
                        {lead.title}
                      </h3>
                      <p className="text-sm text-[#EBE6DF]/75 leading-relaxed line-clamp-4">
                        {lead.description}
                      </p>
                    </div>
                    <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#EBE6DF]/70">
                        {lead.artistName} · {formatDateLabel(lead.publishedAt)}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenEpisode(lead.slug)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF1E1E] hover:underline cursor-pointer"
                      >
                        <span>Open Session</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>

                {rest.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {rest.map((ep) => (
                      <article
                        key={ep.id}
                        className="rounded-xl overflow-hidden border border-white/10 bg-[#0C0C0C] flex flex-col justify-between group"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => handleOpenEpisode(ep.slug)}
                            className="block w-full aspect-video bg-[#080808] overflow-hidden cursor-pointer relative"
                          >
                            {isSafeHttpOrRelativeUrl(ep.coverImageUrl) ? (
                              <img
                                src={ep.coverImageUrl}
                                alt={ep.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Film className="w-7 h-7 text-[#FF1E1E]/80" />
                              </div>
                            )}
                          </button>
                          <div className="p-5 space-y-2">
                            <div className="text-xs text-[#EBE6DF]/60">
                              {ep.episodeNumber ? `Episode ${String(ep.episodeNumber).padStart(2, "0")} · ` : ""}
                              {ep.artistName}
                              {ep.durationLabel ? ` · ${ep.durationLabel}` : ""}
                            </div>
                            <h4 className="font-['Space_Grotesk'] text-lg font-bold text-[#F7F4EE] leading-snug line-clamp-2">
                              {ep.title}
                            </h4>
                            <p className="text-xs text-[#EBE6DF]/70 line-clamp-2 leading-relaxed">
                              {ep.description}
                            </p>
                          </div>
                        </div>
                        <div className="px-5 pb-5 pt-3 border-t border-white/10 flex items-center justify-between">
                          <span className="text-[11px] text-[#EBE6DF]/55">{formatDateLabel(ep.publishedAt)}</span>
                          <button
                            type="button"
                            onClick={() => handleOpenEpisode(ep.slug)}
                            className="text-xs font-semibold text-[#FF1E1E] hover:underline cursor-pointer"
                          >
                            Watch
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}
    </section>
  );
};
