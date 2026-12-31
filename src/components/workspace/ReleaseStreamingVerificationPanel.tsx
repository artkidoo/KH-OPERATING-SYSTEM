import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Disc,
  ExternalLink,
  Link2,
  Music,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  ConnectedMusicCatalogItem,
  ConnectedMusicConnectionView,
  MusicProviderId,
  Release,
  ReleaseDestinationCandidateView,
  ReleaseDestinationIntelligenceStatus,
  ReleaseDestinationPlatform,
  ReleaseIntelligenceReport,
} from "../../types";

interface ReleaseStreamingVerificationPanelProps {
  workspaceId: string;
  release: Release;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
  onUpdated: () => Promise<void> | void;
}

const DESTINATION_DEFS: Array<{
  platform: ReleaseDestinationPlatform;
  providerId: MusicProviderId;
  label: string;
  placeholder: string;
}> = [
  {
    platform: "spotify",
    providerId: "spotify",
    label: "Spotify",
    placeholder: "https://open.spotify.com/track/...",
  },
  {
    platform: "appleMusic",
    providerId: "apple_music",
    label: "Apple Music",
    placeholder: "https://music.apple.com/...",
  },
  {
    platform: "youtubeMusic",
    providerId: "youtube_music",
    label: "YouTube Music",
    placeholder: "https://music.youtube.com/watch?v=...",
  },
];

function renderStatusBadge(status?: ReleaseDestinationIntelligenceStatus, hasUrl?: boolean) {
  const effective = status || (hasUrl ? "supplied" : undefined);
  if (effective === "verified") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
        <CheckCircle2 className="w-3 h-3" /> Verified
      </span>
    );
  }
  if (effective === "resolved") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/15 text-sky-400 border border-sky-500/30">
        <ShieldCheck className="w-3 h-3" /> Resolved
      </span>
    );
  }
  if (effective === "mismatch" || effective === "needs_review") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
        <AlertTriangle className="w-3 h-3" /> {effective === "mismatch" ? "Mismatch" : "Needs Review"}
      </span>
    );
  }
  if (effective === "unavailable") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
        <AlertTriangle className="w-3 h-3" /> Unavailable
      </span>
    );
  }
  if (hasUrl) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--bento-elevated)] text-[var(--bento-muted)] border border-[var(--bento-border)]">
        <Link2 className="w-3 h-3" /> Artist Supplied
      </span>
    );
  }
  return <span className="text-[10px] text-[var(--bento-subtle)]">Not Added</span>;
}

export const ReleaseStreamingVerificationPanel: React.FC<
  ReleaseStreamingVerificationPanelProps
> = ({ workspaceId, release, onNotify, onUpdated }) => {
  const [inputs, setInputs] = useState<Record<ReleaseDestinationPlatform, string>>({
    spotify: release.smartLinks?.spotify || release.dspLinks?.spotify || "",
    appleMusic: release.smartLinks?.appleMusic || release.dspLinks?.appleMusic || "",
    youtubeMusic: release.smartLinks?.youtubeMusic || release.dspLinks?.youtube || "",
  });
  const [connections, setConnections] = useState<ConnectedMusicConnectionView[]>([]);
  const [savingPlatform, setSavingPlatform] = useState<ReleaseDestinationPlatform | null>(null);
  const [verifyingAll, setVerifyingAll] = useState(false);
  const [applyingField, setApplyingField] = useState<string | null>(null);
  const [report, setReport] = useState<ReleaseIntelligenceReport | null>(null);
  const [lookupPlatform, setLookupPlatform] = useState<ReleaseDestinationPlatform | null>(null);
  const [lookupResults, setLookupResults] = useState<{
    platform: ReleaseDestinationPlatform;
    items: ConnectedMusicCatalogItem[];
  } | null>(null);
  const [generatingPack, setGeneratingPack] = useState(false);

  useEffect(() => {
    setInputs({
      spotify: release.smartLinks?.spotify || release.dspLinks?.spotify || "",
      appleMusic: release.smartLinks?.appleMusic || release.dspLinks?.appleMusic || "",
      youtubeMusic: release.smartLinks?.youtubeMusic || release.dspLinks?.youtube || "",
    });
  }, [
    release.id,
    release.smartLinks?.spotify,
    release.smartLinks?.appleMusic,
    release.smartLinks?.youtubeMusic,
    release.dspLinks?.spotify,
    release.dspLinks?.appleMusic,
    release.dspLinks?.youtube,
  ]);

  useEffect(() => {
    let active = true;
    api.connectedMusic
      .getDashboard(workspaceId)
      .then((res) => {
        if (active) setConnections(res.connections || []);
      })
      .catch(() => {
        if (active) setConnections([]);
      });
    api.musicIntelligence
      .getReleaseReport(workspaceId, release.id)
      .then((res) => {
        if (active && res.report) setReport(res.report);
      })
      .catch(() => {
        if (active) setReport(null);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, release.id, release.updatedAt]);

  const isProviderConnected = (providerId: MusicProviderId) =>
    connections.some((c) => c.provider === providerId && c.status === "connected");

  const renderIcon = (providerId: MusicProviderId) => {
    if (providerId === "spotify") return <Radio className="w-4 h-4 text-[#1DB954]" />;
    if (providerId === "apple_music") return <Music className="w-4 h-4 text-[#FA243C]" />;
    return <Disc className="w-4 h-4 text-[#FF1E1E]" />;
  };

  const handleSaveDestination = async (platform: ReleaseDestinationPlatform) => {
    const rawUrl = inputs[platform].trim();
    if (!rawUrl) {
      onNotify("Paste a valid https:// destination URL before saving.", "error");
      return;
    }
    setSavingPlatform(platform);
    try {
      await api.connectedMusic.attachReleaseDestination(workspaceId, release.id, {
        platform,
        url: rawUrl,
        source: "artist_supplied",
      });
      const latest = await api.musicIntelligence
        .getReleaseReport(workspaceId, release.id)
        .catch(() => null);
      if (latest?.report) setReport(latest.report);
      onNotify("Release destination link saved.", "success");
      await onUpdated();
    } catch (err: any) {
      onNotify(err?.message || "Failed to save destination link.", "error");
    } finally {
      setSavingPlatform(null);
    }
  };

  const handleVerifyAllAndDiscover = async () => {
    setVerifyingAll(true);
    try {
      const res = await api.musicIntelligence.verifyReleaseLinks(workspaceId, release.id, {
        forceRefresh: true,
      });
      setReport(res.report);
      if (res.report.discoveredCandidates.length > 0) {
        onNotify(
          `Checked links and found ${res.report.discoveredCandidates.length} official platform candidate(s).`,
          "success"
        );
      } else if (res.report.attentionCount > 0) {
        onNotify(
          `Checked release links — ${res.report.attentionCount} link(s) need attention.`,
          "info"
        );
      } else {
        onNotify("Release destination links verified against official catalogs.", "success");
      }
      await onUpdated();
    } catch (err: any) {
      onNotify(err?.message || "Link verification failed.", "error");
    } finally {
      setVerifyingAll(false);
    }
  };

  const handleApplyCandidate = async (candidate: ReleaseDestinationCandidateView) => {
    setApplyingField(`cand:${candidate.platform}:${candidate.externalId}`);
    try {
      const res = await api.musicIntelligence.applyReleaseSuggestions(workspaceId, release.id, {
        links: [
          {
            platform: candidate.platform,
            url: candidate.url,
            externalId: candidate.externalId,
            titleMatched: `${candidate.title} — ${candidate.artistName}`,
            source: "provider_verified",
          },
        ],
      });
      setInputs((prev) => ({ ...prev, [candidate.platform]: candidate.url }));
      setReport((prev) =>
        prev
          ? {
              ...res.report,
              discoveredCandidates: prev.discoveredCandidates.filter(
                (c) => c.platform !== candidate.platform
              ),
              optionalMetadataSuggestions: prev.optionalMetadataSuggestions,
              providerNotices: prev.providerNotices,
            }
          : res.report
      );
      onNotify(`Attached verified ${candidate.platform} link to "${release.title}".`, "success");
      await onUpdated();
    } catch (err: any) {
      onNotify(err?.message || "Failed to attach discovered link.", "error");
    } finally {
      setApplyingField(null);
    }
  };

  const handleApplyMetadataField = async (
    field: "isrc" | "upc" | "releaseDate",
    value: string
  ) => {
    setApplyingField(`meta:${field}`);
    try {
      const res = await api.musicIntelligence.applyReleaseSuggestions(workspaceId, release.id, {
        metadata: { [field]: value },
      });
      setReport((prev) =>
        prev
          ? {
              ...res.report,
              discoveredCandidates: prev.discoveredCandidates,
              providerNotices: prev.providerNotices,
            }
          : res.report
      );
      onNotify(`Applied ${field.toUpperCase()} (${value}) to "${release.title}".`, "success");
      await onUpdated();
    } catch (err: any) {
      onNotify(err?.message || `Failed to apply ${field}.`, "error");
    } finally {
      setApplyingField(null);
    }
  };

  const handleLookupProvider = async (
    platform: ReleaseDestinationPlatform,
    providerId: MusicProviderId
  ) => {
    setLookupPlatform(platform);
    try {
      let res = await api.connectedMusic.searchCatalog(
        workspaceId,
        providerId,
        release.title,
        "album"
      );
      if (!res.items || res.items.length === 0) {
        res = await api.connectedMusic.searchCatalog(
          workspaceId,
          providerId,
          release.title,
          "track"
        );
      }
      setLookupResults({ platform, items: (res.items || []).slice(0, 4) });
      if (!res.items || res.items.length === 0) {
        onNotify(
          `No automatic ${platform} catalogue match found for "${release.title}". Paste your official URL manually.`,
          "info"
        );
      }
    } catch (err: any) {
      onNotify(err?.message || "Catalogue lookup failed.", "error");
    } finally {
      setLookupPlatform(null);
    }
  };

  const handleSelectVerifiedMatch = async (
    platform: ReleaseDestinationPlatform,
    item: ConnectedMusicCatalogItem
  ) => {
    setSavingPlatform(platform);
    try {
      await api.connectedMusic.attachReleaseDestination(workspaceId, release.id, {
        platform,
        url: item.url,
        source: "provider_verified",
        externalId: item.externalId,
        titleMatched: `${item.title} — ${item.artistName}`,
      });
      setInputs((prev) => ({ ...prev, [platform]: item.url }));
      setLookupResults(null);
      const latest = await api.musicIntelligence
        .getReleaseReport(workspaceId, release.id)
        .catch(() => null);
      if (latest?.report) setReport(latest.report);
      onNotify("Verified streaming link attached to release.", "success");
      await onUpdated();
    } catch (err: any) {
      onNotify(err?.message || "Failed to attach verified link.", "error");
    } finally {
      setSavingPlatform(null);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied ${label}.`, "success");
    } catch {
      onNotify(`Copy failed for ${label}.`, "error");
    }
  };

  const handleGenerateDraftPack = async () => {
    setGeneratingPack(true);
    try {
      const res = await api.connectedMusic.generateReleaseCampaignDrafts(workspaceId, release.id);
      onNotify(`Created ${res.drafts.length} release promo drafts inside this release.`, "success");
      await onUpdated();
    } catch (err: any) {
      onNotify(err?.message || "Failed to create release promo draft pack.", "error");
    } finally {
      setGeneratingPack(false);
    }
  };

  const musicHubUrl =
    release.publicEnabled && release.publicSlug && typeof window !== "undefined"
      ? `${window.location.origin}/r/${release.publicSlug}`
      : release.publicEnabled && release.publicSlug
      ? `/r/${release.publicSlug}`
      : "";

  const metaSuggestions = report?.optionalMetadataSuggestions;
  const hasMetadataSuggestions = Boolean(
    metaSuggestions &&
      ((!release.isrc && metaSuggestions.isrc) ||
        (!release.upc && metaSuggestions.upc) ||
        (!release.releaseDate && metaSuggestions.releaseDate))
  );

  return (
    <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h4 className="text-sm font-bold text-[var(--bento-text)]">
            Streaming Destinations &amp; Link Verification
          </h4>
          <p className="text-[11px] text-[var(--bento-muted)]">
            Verify Spotify, Apple Music, and YouTube Music release links centrally — no personal platform login required.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={verifyingAll}
            onClick={() => void handleVerifyAllAndDiscover()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:border-[var(--accent-color)] text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
          >
            {verifyingAll ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>{verifyingAll ? "Checking..." : "Verify Links & Discover"}</span>
          </button>
          <button
            type="button"
            disabled={generatingPack}
            onClick={() => void handleGenerateDraftPack()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {generatingPack ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>Promo Draft Pack</span>
          </button>
        </div>
      </div>

      {musicHubUrl && (
        <div className="rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-[var(--bento-muted)] block">
              Public Release Music Hub
            </span>
            <span className="font-mono text-[var(--bento-text)] truncate block">
              /r/{release.publicSlug}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy(musicHubUrl, "Music Hub URL")}
              className="px-2.5 py-1 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              <Copy className="w-3 h-3" /> Copy URL
            </button>
            <a
              href={`/r/${release.publicSlug}`}
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[11px] font-semibold inline-flex items-center gap-1"
            >
              Open <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {report?.staleFallbackUsed && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
          Showing cached platform verification results due to a temporary upstream rate limit.
        </div>
      )}

      {Array.isArray(report?.providerNotices) && report.providerNotices.length > 0 && (
        <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 space-y-1 text-[11px] text-[var(--bento-muted)]">
          {report.providerNotices.map((n, idx) => (
            <div key={`${n.provider}_${idx}`}>
              <span className="font-mono uppercase text-[10px] text-[var(--bento-subtle)] mr-1.5">
                {n.provider.replace("_", " ")}:
              </span>
              <span>{n.message}</span>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {DESTINATION_DEFS.map((def) => {
          const reportEntry = report?.destinations?.[def.platform];
          const meta = reportEntry || release.destinationMetadata?.[def.platform];
          const currentUrl =
            inputs[def.platform]?.trim() ||
            release.smartLinks?.[def.platform] ||
            (def.platform === "youtubeMusic" ? release.dspLinks?.youtube : release.dspLinks?.[def.platform]) ||
            "";
          const connected = isProviderConnected(def.providerId);
          const isSaving = savingPlatform === def.platform;
          const isLookingUp = lookupPlatform === def.platform;

          return (
            <div
              key={def.platform}
              className="rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--bento-text)]">
                  {renderIcon(def.providerId)}
                  <span>{def.label}</span>
                  {meta?.linkRole === "distributor" && (
                    <span className="px-1.5 py-0.5 rounded text-[9.5px] font-mono uppercase border border-[var(--bento-border)] text-[var(--bento-muted)]">
                      Distributor Link
                    </span>
                  )}
                </div>
                {renderStatusBadge(meta?.intelligenceStatus, Boolean(currentUrl))}
              </div>

              {meta?.titleMatched && (
                <div className="text-[11px] text-[var(--bento-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    Matched: <strong className="text-[var(--bento-text)]">{meta.titleMatched}</strong>
                    {meta.artistMatched ? ` · ${meta.artistMatched}` : ""}
                  </span>
                  {typeof meta.confidenceScore === "number" && (
                    <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                      ({meta.confidenceScore}% match)
                    </span>
                  )}
                </div>
              )}

              {meta?.mismatchReason && (
                <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                  {meta.mismatchReason}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={inputs[def.platform]}
                  onChange={(e) =>
                    setInputs((prev) => ({ ...prev, [def.platform]: e.target.value }))
                  }
                  placeholder={def.placeholder}
                  className="flex-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-1.5 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)]"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveDestination(def.platform)}
                    className="px-3 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : "Save"}
                  </button>
                  {connected && (
                    <button
                      type="button"
                      disabled={isLookingUp}
                      onClick={() => void handleLookupProvider(def.platform, def.providerId)}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      {isLookingUp ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Search className="w-3 h-3" />
                      )}
                      <span>Lookup</span>
                    </button>
                  )}
                  {currentUrl && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(currentUrl, `${def.label} link`)}
                      className="p-1.5 rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                      title={`Copy ${def.label} link`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {lookupResults?.platform === def.platform && lookupResults.items.length > 0 && (
                <div className="rounded-lg bg-[var(--bento-bg)] border border-[var(--bento-border)] p-2 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase text-[var(--bento-muted)]">
                    Select Official Match
                  </div>
                  {lookupResults.items.map((item) => (
                    <div
                      key={item.externalId}
                      className="flex items-center justify-between gap-2 text-xs py-1 border-t border-[var(--bento-border)] first:border-t-0"
                    >
                      <span className="truncate text-[var(--bento-text)]">
                        {item.title} — {item.artistName}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSelectVerifiedMatch(def.platform, item)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        Verify &amp; Attach
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {Array.isArray(report?.discoveredCandidates) && report.discoveredCandidates.length > 0 && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Discovered Missing Platform Links ({report.discoveredCandidates.length})
            </span>
            <span className="text-[10px] text-[var(--bento-muted)]">
              Review before attaching
            </span>
          </div>
          <div className="space-y-2">
            {report.discoveredCandidates.map((cand) => {
              const busyKey = `cand:${cand.platform}:${cand.externalId}`;
              return (
                <div
                  key={`${cand.provider}_${cand.externalId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 font-semibold text-[var(--bento-text)]">
                      <span className="font-mono text-[10px] uppercase text-[var(--bento-muted)]">
                        {cand.provider.replace("_", " ")}
                      </span>
                      <span className="truncate">{cand.title}</span>
                      <span className="font-mono text-[10px] text-emerald-400 tabular-nums">
                        {cand.confidenceScore}%
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)] truncate">
                      {cand.artistName}
                      {cand.releaseDate ? ` · ${cand.releaseDate}` : ""}
                      {cand.isrc ? ` · ISRC ${cand.isrc}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={cand.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1"
                    >
                      Open <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      disabled={applyingField === busyKey}
                      onClick={() => void handleApplyCandidate(cand)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {applyingField === busyKey ? "Attaching..." : "Attach Link"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hasMetadataSuggestions && metaSuggestions && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.06] p-3.5 space-y-2">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400">
            Optional Missing Release Identifiers Detected{" "}
            {metaSuggestions.sourceLabel ? `(${metaSuggestions.sourceLabel})` : ""}
          </div>
          <div className="flex flex-wrap gap-2">
            {!release.isrc && metaSuggestions.isrc && (
              <button
                type="button"
                disabled={applyingField === "meta:isrc"}
                onClick={() => void handleApplyMetadataField("isrc", metaSuggestions.isrc!)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200 cursor-pointer disabled:opacity-50"
              >
                <span>Apply ISRC: {metaSuggestions.isrc}</span>
              </button>
            )}
            {!release.upc && metaSuggestions.upc && (
              <button
                type="button"
                disabled={applyingField === "meta:upc"}
                onClick={() => void handleApplyMetadataField("upc", metaSuggestions.upc!)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200 cursor-pointer disabled:opacity-50"
              >
                <span>Apply UPC: {metaSuggestions.upc}</span>
              </button>
            )}
            {!release.releaseDate && metaSuggestions.releaseDate && (
              <button
                type="button"
                disabled={applyingField === "meta:releaseDate"}
                onClick={() =>
                  void handleApplyMetadataField("releaseDate", metaSuggestions.releaseDate!)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200 cursor-pointer disabled:opacity-50"
              >
                <span>Apply Release Date: {metaSuggestions.releaseDate}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
