import React, { useCallback, useEffect, useState } from "react";
import { ActiveTab, CultureRadarItem, DiscoveryPlaylist } from "../../types";
import { api } from "../../services/api";
import {
  ArrowRight,
  ArrowUpRight,
  Disc3,
  ExternalLink,
  Flag,
  ListMusic,
  MapPin,
  Music2,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { PageTitleBar } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  onNavigatePath?: (path: string) => void;
  openBriefModal: () => void;
}

function sanitizeSafeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

export const TrendingPage: React.FC<PageProps> = ({ onNavigateTab, onNavigatePath }) => {
  const [liveRadar, setLiveRadar] = useState<CultureRadarItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState("");
  const [moodFilter, setMoodFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "artists" | "releases" | "playlists">("all");

  const [artists, setArtists] = useState<any[]>([]);
  const [releases, setReleases] = useState<any[]>([]);
  const [editorialPlaylists, setEditorialPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [sponsoredPlaylists, setSponsoredPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [allPlaylists, setAllPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [curators, setCurators] = useState<any[]>([]);
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);

  const [previewPlaylist, setPreviewPlaylist] = useState<DiscoveryPlaylist | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: "playlist" | "curator" | "artist_page";
    targetId: string;
    targetTitle: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const navigatePublicPath = (path: string) => {
    if (onNavigatePath) {
      onNavigatePath(path);
    } else if (typeof window !== "undefined") {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  const loadDiscovery = useCallback(async () => {
    setLoadingDiscovery(true);
    try {
      const [discRes, curRes] = await Promise.all([
        api.publicDiscovery.discover({
          q: searchQuery.trim() || undefined,
          genre: genreFilter.trim() || undefined,
          mood: moodFilter.trim() || undefined,
          type: typeFilter,
        }),
        api.publicDiscovery.getCurators(),
      ]);
      setArtists(discRes.artists || []);
      setReleases(discRes.releases || []);
      setEditorialPlaylists(discRes.editorialPlaylists || []);
      setSponsoredPlaylists(discRes.sponsoredPlaylists || []);
      setAllPlaylists(discRes.playlists || []);
      setCurators(curRes.curators || []);
    } catch {
      // keep existing state cleanly
    } finally {
      setLoadingDiscovery(false);
    }
  }, [searchQuery, genreFilter, moodFilter, typeFilter]);

  useEffect(() => {
    void loadDiscovery();
  }, [loadDiscovery]);

  useEffect(() => {
    let active = true;
    api.publicContent
      .getCultureRadar()
      .then((res) => {
        if (active && Array.isArray(res.items)) {
          setLiveRadar(res.items.slice(0, 6));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleOpenPlaylistPreview = (pl: DiscoveryPlaylist) => {
    setPreviewPlaylist(pl);
    void api.publicDiscovery
      .trackEvent({
        targetType: "playlist",
        targetSlug: pl.slug,
        targetId: pl.id,
        eventType: "playlist_click",
      })
      .catch(() => {});
  };

  const handleSubmitPublicReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || reportReason.trim().length < 5 || reportBusy) return;
    setReportBusy(true);
    try {
      await api.publicDiscovery.reportConcern({
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        targetTitle: reportTarget.targetTitle,
        reason: reportReason.trim(),
      });
      setReportTarget(null);
      setReportReason("");
      setReportNotice("Thank you. Your moderation report has been submitted for KeedoHub review.");
    } catch (err: any) {
      setReportNotice(err?.message || "Unable to submit report right now.");
    } finally {
      setReportBusy(false);
    }
  };

  const communityPlaylists = allPlaylists.filter(
    (p) => !p.sponsored && p.playlistKind === "artist_curated"
  );

  return (
    <div className="space-y-8 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left">
      <PageTitleBar
        kicker="KeedoHub Blog & Discovery"
        title="Discover Artists, Releases & Curated Sounds."
        description="Explore independent artists, published releases, verified playlist curators, and live industry radar—free from algorithmic pay-to-play."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="px-4 py-2 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Radar className="w-4 h-4" />
              <span>KH / CULTURE</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("command-center")}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2 text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:border-[var(--accent-border)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Artist Workspace
            </button>
          </>
        }
      />

      {reportNotice && (
        <div className="rounded-2xl border border-emerald-500/40 bg-[var(--bento-card)] px-4 py-3 text-xs text-emerald-400 flex items-center justify-between gap-2">
          <span>{reportNotice}</span>
          <button type="button" onClick={() => setReportNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filter Controls */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All Discovery" },
                { id: "artists", label: `Artists (${artists.length})` },
                { id: "releases", label: `Releases (${releases.length})` },
                { id: "playlists", label: `Playlists (${allPlaylists.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  typeFilter === tab.id
                    ? "bg-theme-accent text-white"
                    : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-mono text-[var(--bento-subtle)]">
            Only public artist profiles, active releases &amp; active playlists appear
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-[var(--bento-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search artists, releases, or playlists..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] pl-8 pr-3 py-2.5 text-xs text-[var(--bento-text)]"
            />
          </div>
          <input
            type="text"
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
            placeholder="Filter genre (e.g. Afrobeats, Alté, Hip-Hop)"
            className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)]"
          />
          <input
            type="text"
            value={moodFilter}
            onChange={(e) => setMoodFilter(e.target.value)}
            placeholder="Filter mood (e.g. Nocturnal, Uplifting)"
            className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2.5 text-xs text-[var(--bento-text)]"
          />
        </div>
      </section>

      {/* Public Artists */}
      {(typeFilter === "all" || typeFilter === "artists") && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                Public Artists
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--bento-muted)] tabular-nums">
              {artists.length}
            </span>
          </div>

          {loadingDiscovery ? (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 text-xs text-[var(--bento-muted)]">
              Loading public artists...
            </div>
          ) : artists.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-6 text-xs text-[var(--bento-muted)]">
              No public artists match your filters yet. Artists appear here when they enable their public showcase profile in Artist DNA.
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {artists.map((a) => (
                <div
                  key={a.workspaceId}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                      <span className="font-bold text-[var(--accent-pill-text)]">
                        {a.genre || "Independent"}
                      </span>
                      <span className="text-[var(--bento-subtle)] tabular-nums">
                        {a.followerCount || 0} followers
                      </span>
                    </div>
                    <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                      {a.stageName || a.name}
                    </h3>
                    {a.location && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-[var(--bento-subtle)]">
                        <MapPin className="w-3 h-3" /> {a.location}
                      </p>
                    )}
                    {a.bio && (
                      <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{a.bio}</p>
                    )}
                  </div>
                  <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigatePublicPath(`/artist/${encodeURIComponent(a.slug)}`)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                    >
                      View Artist Page <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReportTarget({
                          targetType: "artist_page",
                          targetId: a.workspaceId,
                          targetTitle: a.stageName || a.name,
                        })
                      }
                      className="text-[11px] text-[var(--bento-subtle)] hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                      aria-label={`Report ${a.stageName || a.name}`}
                    >
                      <Flag className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Published Releases */}
      {(typeFilter === "all" || typeFilter === "releases") && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <div className="flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                Published Releases
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--bento-muted)] tabular-nums">
              {releases.length}
            </span>
          </div>

          {releases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-6 text-xs text-[var(--bento-muted)]">
              No public releases match your search filters right now.
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {releases.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => navigatePublicPath(`/r/${encodeURIComponent(r.slug)}`)}
                    className="aspect-video w-full bg-[var(--bento-elevated)] overflow-hidden text-left cursor-pointer"
                  >
                    {r.coverUrl ? (
                      <img src={r.coverUrl} alt={r.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Music2 className="w-8 h-8 text-[var(--bento-subtle)]" />
                      </div>
                    )}
                  </button>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                        {r.releaseType} {r.genre ? `· ${r.genre}` : ""}
                      </p>
                      <h3 className="text-sm font-bold text-[var(--bento-text)] mt-0.5 truncate">
                        {r.title}
                      </h3>
                      <p className="text-xs text-[var(--bento-muted)] truncate">{r.artistName}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigatePublicPath(`/r/${encodeURIComponent(r.slug)}`)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)] cursor-pointer"
                    >
                      Open Smart Page <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Curated Playlists: Editorial vs Sponsored */}
      {(typeFilter === "all" || typeFilter === "playlists") && (
        <section className="space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <div className="flex items-center gap-2">
              <ListMusic className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                Curated &amp; Community Playlists
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--bento-muted)] tabular-nums">
              {allPlaylists.length}
            </span>
          </div>

          {editorialPlaylists.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Editorial Picks (Non-Sponsored)</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
                {editorialPlaylists.map((pl) => (
                  <div
                    key={pl.id}
                    className="rounded-2xl border border-emerald-500/30 bg-[var(--bento-card)] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                        <span className="text-emerald-400 font-bold">
                          {pl.playlistKind === "keedohub_editorial" ? "KeedoHub Editorial" : "Curator Editorial"}
                        </span>
                        <span className="text-[var(--bento-subtle)] tabular-nums">
                          {pl.tracks.length} tracks
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--bento-text)]">{pl.title}</h3>
                      {pl.curatorName && (
                        <p className="text-[11px] text-[var(--bento-subtle)]">Curated by {pl.curatorName}</p>
                      )}
                      {pl.description && (
                        <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{pl.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--bento-border)]">
                      <button
                        type="button"
                        onClick={() => handleOpenPlaylistPreview(pl)}
                        className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
                      >
                        Preview Tracklist
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({ targetType: "playlist", targetId: pl.id, targetTitle: pl.title })
                        }
                        className="text-[11px] text-[var(--bento-subtle)] hover:text-rose-400 cursor-pointer"
                        aria-label={`Report playlist ${pl.title}`}
                      >
                        <Flag className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sponsoredPlaylists.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                <span>Sponsored Collections (Clearly Disclosed)</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
                {sponsoredPlaylists.map((pl) => (
                  <div
                    key={pl.id}
                    className="rounded-2xl border border-amber-500/40 bg-[var(--bento-card)] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-400 font-bold">
                          {pl.sponsorLabel || "Sponsored"}
                        </span>
                        <span className="text-[var(--bento-subtle)] tabular-nums">
                          {pl.tracks.length} tracks
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--bento-text)]">{pl.title}</h3>
                      {pl.description && (
                        <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{pl.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPlaylistPreview(pl)}
                      className="text-left text-xs font-bold text-amber-400 hover:underline cursor-pointer pt-2 border-t border-[var(--bento-border)]"
                    >
                      Preview Tracklist
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {communityPlaylists.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                Artist-Curated Playlists
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
                {communityPlaylists.map((pl) => (
                  <div
                    key={pl.id}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                        <span>{pl.genres.slice(0, 2).join(" · ") || "Discovery"}</span>
                        <span className="tabular-nums">{pl.tracks.length} tracks</span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--bento-text)]">{pl.title}</h3>
                      {pl.description && (
                        <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{pl.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPlaylistPreview(pl)}
                      className="text-left text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer pt-2 border-t border-[var(--bento-border)]"
                    >
                      Preview Tracklist
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {allPlaylists.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-6 text-xs text-[var(--bento-muted)]">
              No public playlists match your current search. Artists and verified curators can publish playlists inside Growth Hub.
            </div>
          )}
        </section>
      )}

      {/* Verified Curators Directory */}
      {curators.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--bento-border)] pb-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                Verified Playlist Curators
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--bento-muted)] tabular-nums">
              {curators.length}
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
            {curators.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 sm:p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--bento-text)]">{c.displayName}</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase text-emerald-500 font-bold">
                    <ShieldCheck className="w-3 h-3" /> Verified
                  </span>
                </div>
                {c.genres?.length > 0 && (
                  <p className="text-[11px] font-mono text-[var(--accent-pill-text)]">
                    {c.genres.join(" · ")}
                  </p>
                )}
                {c.bio && <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{c.bio}</p>}
                {c.playlists?.length > 0 && (
                  <p className="text-[11px] text-[var(--bento-subtle)]">
                    Accepting pitches for: {c.playlists.map((p: any) => p.title).join(", ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Verified Radar Signals */}
      {liveRadar.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent-pill-text)]">
                Live Verified Intelligence
              </div>
              <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
                Active Grants, Spotlights &amp; Industry Signals
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              Filter All in KH / CULTURE
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
            {liveRadar.map((sig) => (
              <div
                key={sig.id}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className="font-bold text-[var(--accent-pill-text)]">
                      {sig.category.replace(/_/g, " ")}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-500">
                      <ShieldCheck className="w-3 h-3" />
                      {(sig.freshness || "verified_fresh").replace(/_/g, " ")}
                    </span>
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)] leading-snug">
                    {sig.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{sig.summary}</p>
                </div>
                <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[var(--bento-subtle)] truncate">
                    {sig.sourceName}
                  </span>
                  <a
                    href={sig.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)] hover:underline shrink-0"
                  >
                    <span>{sig.actionLabel || "Source"}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Playlist Tracklist Preview Modal */}
      {previewPlaylist && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div>
                <p className="text-[10px] font-mono uppercase text-[var(--accent-pill-text)] font-bold">
                  {previewPlaylist.sponsored
                    ? previewPlaylist.sponsorLabel || "Sponsored Collection"
                    : previewPlaylist.playlistKind.replace(/_/g, " ")}
                </p>
                <h3 className="text-lg font-bold text-[var(--bento-text)]">{previewPlaylist.title}</h3>
                {previewPlaylist.description && (
                  <p className="text-xs text-[var(--bento-muted)] mt-1">{previewPlaylist.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPlaylist(null)}
                className="p-1 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                aria-label="Close tracklist preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewPlaylist.tracks.length === 0 ? (
              <p className="text-xs text-[var(--bento-muted)] py-6 text-center">
                This playlist currently has no tracks added yet.
              </p>
            ) : (
              <ol className="divide-y divide-[var(--bento-border)] max-h-80 overflow-y-auto rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]">
                {previewPlaylist.tracks.map((trk, idx) => {
                  const streamHref = sanitizeSafeExternalUrl(trk.streamUrl);
                  return (
                    <li key={trk.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--bento-text)] truncate">
                          {idx + 1}. {trk.title}
                        </p>
                        <p className="text-[11px] text-[var(--bento-muted)] truncate">{trk.artistName}</p>
                      </div>
                      {streamHref && (
                        <a
                          href={streamHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-pill-text)] hover:underline shrink-0"
                        >
                          Listen <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      )}

      {/* Moderation Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPublicReport}
            className="w-full max-w-md rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                Report Concern: {reportTarget.targetTitle}
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="text-[var(--bento-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              required
              minLength={5}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe why this listing violates KeedoHub rules (pay-for-play, impersonation, spam, etc.)..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] p-3 text-xs text-[var(--bento-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {reportBusy ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
