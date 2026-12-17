import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import type {
  ArtistFan,
  ArtistGrowthIntelligence,
  ArtistGrowthOverview,
  CuratorProfile,
  DiscoveryPlaylist,
  GrowthIntegrationStatus,
  PlaylistSubmission,
} from "../../types";
import {
  TrendingUp,
  Users,
  ListMusic,
  Handshake,
  Download,
  Send,
  Plus,
  Trash2,
  CheckCircle2,
  X,
  ExternalLink,
  Search,
  Sparkles,
  Lock,
  Plug,
  Mail,
} from "lucide-react";

export type GrowthHubSubTab = "growth" | "fans" | "playlists" | "collaborations";

export function ArtistGrowthHubView({
  initialTab = "growth",
  onNotify,
  onNavigateSection,
  onNavigateTab,
}: {
  initialTab?: GrowthHubSubTab;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
  onNavigateTab?: (tab: any) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { releases, workspaceNavIntent } = useWorkspace();
  const [subTab, setSubTab] = useState<GrowthHubSubTab>(
    workspaceNavIntent?.growthTab || initialTab
  );

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (workspaceNavIntent?.growthTab) {
      setSubTab(workspaceNavIntent.growthTab);
    }
  }, [workspaceNavIntent?.growthTab, workspaceNavIntent?.ts]);

  // Tab 1: Growth & Attribution
  const [overview, setOverview] = useState<ArtistGrowthOverview | null>(null);
  const [intelligence, setIntelligence] = useState<ArtistGrowthIntelligence | null>(null);
  const [attribution, setAttribution] = useState<any>(null);
  const [integrations, setIntegrations] = useState<GrowthIntegrationStatus[]>([]);
  const [loadingGrowth, setLoadingGrowth] = useState(true);
  const [enhancingAi, setEnhancingAi] = useState(false);

  // Manual DSP import (Pro)
  const [importReleaseId, setImportReleaseId] = useState("");
  const [importStreams, setImportStreams] = useState("");
  const [importPreSaves, setImportPreSaves] = useState("");
  const [importNotes, setImportNotes] = useState("");

  // Tab 2: Fan CRM
  const [fans, setFans] = useState<ArtistFan[]>([]);
  const [fanCounts, setFanCounts] = useState({ totalActive: 0, totalUnsubscribed: 0, followerCount: 0, freeLimit: 250, hasPaidEntitlement: false });
  const [fanSearch, setFanSearch] = useState("");
  const [fanEmail, setFanEmail] = useState("");
  const [fanName, setFanName] = useState("");
  const [fanCity, setFanCity] = useState("");
  const [fanTags, setFanTags] = useState("");
  const [alertSubject, setAlertSubject] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [alertTagFilter, setAlertTagFilter] = useState("");
  const [sendingAlert, setSendingAlert] = useState(false);

  // Tab 3: Playlists & Curators
  const [myPlaylists, setMyPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [publicCurators, setPublicCurators] = useState<any[]>([]);
  const [mySubmissions, setMySubmissions] = useState<PlaylistSubmission[]>([]);
  const [submissionQuota, setSubmissionQuota] = useState<{ usedThisMonth: number; monthlyLimit: number | null; hasPaidEntitlement: boolean } | null>(null);
  const [myCuratorProfile, setMyCuratorProfile] = useState<CuratorProfile | null>(null);
  const [curatorInbox, setCuratorInbox] = useState<PlaylistSubmission[]>([]);

  const [newPlTitle, setNewPlTitle] = useState("");
  const [newPlDesc, setNewPlDesc] = useState("");
  const [newPlGenres, setNewPlGenres] = useState("");
  const [newPlAccepting, setNewPlAccepting] = useState(true);
  const [pitchPlaylistId, setPitchPlaylistId] = useState("");
  const [pitchTrackTitle, setPitchTrackTitle] = useState("");
  const [pitchReleaseId, setPitchReleaseId] = useState("");
  const [pitchUrl, setPitchUrl] = useState("");
  const [pitchNote, setPitchNote] = useState("");
  const [curatorName, setCuratorName] = useState("");
  const [curatorBio, setCuratorBio] = useState("");
  const [curatorGenres, setCuratorGenres] = useState("");

  // Tab 4: Collaborations
  const [collabs, setCollabs] = useState<any[]>([]);
  const [collabSearch, setCollabSearch] = useState("");
  const [collabGenre, setCollabGenre] = useState("");
  const [collabRole, setCollabRole] = useState("");

  const activeReleases = releases.filter((r) => !r.archived && r.status !== "cancelled");

  const applyReleaseToPitchForm = useCallback(
    (relId: string) => {
      setPitchReleaseId(relId);
      const rel = activeReleases.find((r) => r.id === relId);
      if (!rel) return;

      const resolvedUrl =
        rel.smartLinks?.spotify ||
        rel.smartLinks?.appleMusic ||
        rel.smartLinks?.youtubeMusic ||
        rel.smartLinks?.presave ||
        (rel.publicEnabled && rel.publicSlug && typeof window !== "undefined"
          ? `${window.location.origin}/r/${rel.publicSlug}`
          : "");
      const suggestedNote = [
        rel.genre ? `Genre: ${rel.genre}.` : "",
        rel.songStory ? rel.songStory.slice(0, 180) : "",
      ]
        .filter(Boolean)
        .join(" ");

      setPitchTrackTitle((prev) =>
        !prev.trim() || activeReleases.some((r) => r.title === prev) ? rel.title : prev
      );
      if (resolvedUrl) {
        setPitchUrl((prev) =>
          !prev.trim() || prev.includes("/r/") || prev.includes("open.spotify.com")
            ? resolvedUrl
            : prev
        );
      }
      if (suggestedNote) {
        setPitchNote((prev) => (!prev.trim() ? suggestedNote : prev));
      }
    },
    [activeReleases]
  );

  useEffect(() => {
    if (workspaceNavIntent?.pitchReleaseId) {
      applyReleaseToPitchForm(workspaceNavIntent.pitchReleaseId);
    }
  }, [workspaceNavIntent?.pitchReleaseId, workspaceNavIntent?.ts]);

  const loadGrowth = useCallback(async (enhance = false) => {
    if (!activeWorkspace?.id) return;
    if (enhance) setEnhancingAi(true);
    else setLoadingGrowth(true);
    try {
      const [ovRes, attrRes, intRes, intelRes] = await Promise.all([
        api.growth.getOverview(activeWorkspace.id, enhance),
        api.growth.getAttribution(activeWorkspace.id),
        api.growth.getIntegrations(activeWorkspace.id),
        api.growth.getIntelligence(activeWorkspace.id).catch(() => ({ intelligence: null })),
      ]);
      setOverview(ovRes.overview);
      setAttribution(attrRes);
      setIntegrations(intRes.integrations || []);
      setIntelligence(intelRes.intelligence || null);
    } catch (err: any) {
      onNotify(err?.message || "Failed to load Growth Intelligence", "error");
    } finally {
      setLoadingGrowth(false);
      setEnhancingAi(false);
    }
  }, [activeWorkspace?.id, onNotify]);

  const loadFans = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    try {
      const res = await api.fans.list(activeWorkspace.id, { search: fanSearch || undefined });
      setFans(res.fans || []);
      setFanCounts({
        totalActive: res.totalActive,
        totalUnsubscribed: res.totalUnsubscribed,
        followerCount: res.followerCount,
        freeLimit: res.freeLimit,
        hasPaidEntitlement: res.hasPaidEntitlement,
      });
    } catch (err: any) {
      onNotify(err?.message || "Failed to load Fan CRM", "error");
    }
  }, [activeWorkspace?.id, fanSearch, onNotify]);

  const loadPlaylists = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    try {
      const [plRes, curRes, subRes, myCurRes, inboxRes] = await Promise.all([
        api.playlists.list(activeWorkspace.id),
        api.publicDiscovery.getCurators(),
        api.playlists.listSubmissions(activeWorkspace.id),
        api.curators.getMyProfile().catch(() => ({ profile: null })),
        api.curators.listInboxSubmissions().catch(() => ({ submissions: [] })),
      ]);
      setMyPlaylists(plRes.playlists || []);
      setPublicCurators(curRes.curators || []);
      setMySubmissions(subRes.submissions || []);
      setSubmissionQuota(subRes.quota || null);
      if (myCurRes.profile) {
        setMyCuratorProfile(myCurRes.profile);
        setCuratorName(myCurRes.profile.displayName || "");
        setCuratorBio(myCurRes.profile.bio || "");
        setCuratorGenres((myCurRes.profile.genres || []).join(", "));
      }
      setCuratorInbox(inboxRes.submissions || []);
    } catch (err: any) {
      onNotify(err?.message || "Failed to load playlists & curators", "error");
    }
  }, [activeWorkspace?.id, onNotify]);

  const loadCollabs = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    try {
      const res = await api.growth.discoverCollaborators(activeWorkspace.id, {
        q: collabSearch || undefined,
        genre: collabGenre || undefined,
        role: collabRole || undefined,
      });
      setCollabs(res.collaborators || []);
    } catch (err: any) {
      onNotify(err?.message || "Failed to search collaborators", "error");
    }
  }, [activeWorkspace?.id, collabSearch, collabGenre, collabRole, onNotify]);

  useEffect(() => {
    if (subTab === "growth") void loadGrowth(false);
    if (subTab === "fans") void loadFans();
    if (subTab === "playlists") void loadPlaylists();
    if (subTab === "collaborations") void loadCollabs();
  }, [subTab, loadGrowth, loadFans, loadPlaylists, loadCollabs]);

  const handleRecAction = async (recId: string, status: "completed" | "dismissed") => {
    if (!activeWorkspace?.id) return;
    try {
      await api.growth.setRecommendationStatus(activeWorkspace.id, recId, status);
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              recommendations: prev.recommendations.map((r) => (r.id === recId ? { ...r, status } : r)),
            }
          : prev
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to update recommendation", "error");
    }
  };

  const handleImportReach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !importReleaseId) return;
    try {
      await api.growth.importAttributionMetrics(activeWorkspace.id, {
        releaseId: importReleaseId,
        streamsEntered: Number(importStreams || 0),
        preSavesEntered: Number(importPreSaves || 0),
        notes: importNotes.trim() || undefined,
      });
      setImportStreams("");
      setImportPreSaves("");
      setImportNotes("");
      await loadGrowth(false);
      onNotify("Artist-entered DSP numbers saved to release.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save DSP reach metrics", "error");
    }
  };

  const handleAddFan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !fanEmail.trim()) return;
    try {
      await api.fans.create(activeWorkspace.id, {
        email: fanEmail.trim(),
        name: fanName.trim() || undefined,
        city: fanCity.trim() || undefined,
        tags: fanTags.split(",").map((s) => s.trim()).filter(Boolean),
        consentMarketing: true,
      });
      setFanEmail("");
      setFanName("");
      setFanCity("");
      setFanTags("");
      await loadFans();
      onNotify("Consented fan contact added to your Fan CRM.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to add fan contact", "error");
    }
  };

  const handleExportFansCsv = async () => {
    if (!activeWorkspace?.id) return;
    try {
      const csv = await api.fans.exportCsv(activeWorkspace.id);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "keedohub-fans.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify("Exported consented Fan CRM CSV.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Fan CSV export requires Artist Pro.", "error");
    }
  };

  const handleSendAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !alertSubject.trim() || !alertMessage.trim()) return;
    setSendingAlert(true);
    try {
      const res = await api.fans.sendReleaseAlert(activeWorkspace.id, {
        subject: alertSubject.trim(),
        message: alertMessage.trim(),
        tagFilter: alertTagFilter.trim() || undefined,
      });
      setAlertSubject("");
      setAlertMessage("");
      onNotify(`Queued alert for ${res.queuedCount} fan(s). ${res.deliveryNote}`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to queue release alert", "error");
    } finally {
      setSendingAlert(false);
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !newPlTitle.trim()) return;
    try {
      await api.playlists.create(activeWorkspace.id, {
        title: newPlTitle.trim(),
        description: newPlDesc.trim() || undefined,
        genres: newPlGenres.split(",").map((s) => s.trim()).filter(Boolean),
        visibility: "public",
        acceptingSubmissions: newPlAccepting,
      });
      setNewPlTitle("");
      setNewPlDesc("");
      setNewPlGenres("");
      await loadPlaylists();
      onNotify("Playlist published to KeedoHub Discovery.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to create playlist", "error");
    }
  };

  const handleSubmitToCurator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !pitchPlaylistId || !pitchTrackTitle.trim()) return;
    try {
      await api.playlists.submitTrack(activeWorkspace.id, {
        playlistId: pitchPlaylistId,
        trackTitle: pitchTrackTitle.trim(),
        releaseId: pitchReleaseId || undefined,
        listenUrl: pitchUrl.trim() || undefined,
        pitchNote: pitchNote.trim(),
      });
      setPitchTrackTitle("");
      setPitchUrl("");
      setPitchNote("");
      await loadPlaylists();
      onNotify("Track submitted to curator for review.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to submit track", "error");
    }
  };

  const handleSaveCuratorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curatorName.trim()) return;
    try {
      await api.curators.saveMyProfile({
        displayName: curatorName.trim(),
        bio: curatorBio.trim() || undefined,
        genres: curatorGenres.split(",").map((s) => s.trim()).filter(Boolean),
        acceptingSubmissions: true,
      });
      await loadPlaylists();
      onNotify("Curator profile saved. Admin verification unlocks submission decisions.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save curator profile", "error");
    }
  };

  const handleCuratorDecision = async (subId: string, status: "accepted" | "declined" | "under_review") => {
    try {
      await api.curators.decideSubmission(subId, {
        status,
        feedbackNote: status === "accepted" ? "Added to playlist rotation." : undefined,
      });
      await loadPlaylists();
      onNotify(`Submission marked ${status.replace(/_/g, " ")}.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Decision failed", "error");
    }
  };

  const availableCuratorPlaylists = publicCurators.flatMap((c) =>
    (c.playlists || []).map((p: any) => ({ ...p, curatorName: c.displayName }))
  );

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Sub-navigation bar */}
      <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { id: "growth", label: "Growth & Attribution", icon: <TrendingUp className="w-3.5 h-3.5" /> },
            { id: "fans", label: "Fan CRM & Alerts", icon: <Users className="w-3.5 h-3.5" /> },
            { id: "playlists", label: "Playlists & Curators", icon: <ListMusic className="w-3.5 h-3.5" /> },
            { id: "collaborations", label: "Collab Finder", icon: <Handshake className="w-3.5 h-3.5" /> },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                subTab === t.id
                  ? "bg-theme-accent text-white"
                  : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border border-[var(--bento-border)] hover:text-[var(--bento-text)]"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {onNavigateTab && (
          <button
            type="button"
            onClick={() => onNavigateTab("trending")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Open Public Discovery</span>
          </button>
        )}
      </div>

      {/* TAB 1: GROWTH, ATTRIBUTION & INTEGRATIONS */}
      {subTab === "growth" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div>
                <h2 className="text-base font-bold text-[var(--bento-text)]">
                  Artist Growth Intelligence &amp; Attribution
                </h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Measured KeedoHub link clicks &amp; fan captures stay strictly separated from artist-entered DSP stats.
                </p>
              </div>
              <button
                type="button"
                disabled={enhancingAi}
                onClick={() => void loadGrowth(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3.5 py-2 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{enhancingAi ? "Refreshing..." : "Refresh Growth Guidance"}</span>
              </button>
            </div>

            {loadingGrowth ? (
              <p className="text-xs text-[var(--bento-muted)] py-6 text-center">Loading growth data...</p>
            ) : (
              <>
                {attribution && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[var(--bento-text)]">Measured KeedoHub Signals</h3>
                        <span className="text-[10px] font-mono uppercase text-emerald-500">Provenance: Measured</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <p className="text-[10px] text-[var(--bento-subtle)]">Page Views</p>
                          <p className="text-base font-bold text-[var(--bento-text)]">{attribution.measuredEvents.byEventType.page_view || 0}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-subtle)]">Link Clicks</p>
                          <p className="text-base font-bold text-[var(--bento-text)]">{attribution.measuredEvents.byEventType.smart_link_click || 0}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-subtle)]">Fan Signups</p>
                          <p className="text-base font-bold text-[var(--bento-text)]">{attribution.measuredEvents.byEventType.fan_signup || 0}</p>
                        </div>
                      </div>
                      {attribution.measuredEvents.advancedBreakdownLocked ? (
                        <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5 flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 text-[var(--bento-muted)]">
                            <Lock className="w-3.5 h-3.5 text-amber-500" />
                            UTM source &amp; campaign breakdowns unlock on Artist Pro.
                          </span>
                          <button
                            type="button"
                            onClick={() => onNavigateSection("membership")}
                            className="font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer shrink-0"
                          >
                            Upgrade
                          </button>
                        </div>
                      ) : (
                        attribution.measuredEvents.topSources.length > 0 && (
                          <div className="text-[11px] text-[var(--bento-muted)] space-y-1 pt-1 border-t border-[var(--bento-border)]">
                            <p className="font-semibold text-[var(--bento-text)]">Top UTM / Referral Sources</p>
                            {attribution.measuredEvents.topSources.slice(0, 4).map((s: any) => (
                              <div key={s.source} className="flex justify-between tabular-nums">
                                <span>{s.source}</span>
                                <span className="font-bold text-[var(--bento-text)]">{s.count}</span>
                              </div>
                            ))}
                          </div>
                        )
                      )}
                    </div>

                    <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[var(--bento-text)]">Artist-Entered DSP &amp; Content Totals</h3>
                        <span className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Provenance: Artist-Entered</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                        <div>
                          <p className="text-[10px] text-[var(--bento-subtle)]">DSP Streams</p>
                          <p className="text-base font-bold text-[var(--bento-text)]">{attribution.artistEnteredSummary.releases.streamsEntered.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-subtle)]">Pre-Saves</p>
                          <p className="text-base font-bold text-[var(--bento-text)]">{attribution.artistEnteredSummary.releases.preSavesEntered.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-subtle)]">Post Views</p>
                          <p className="text-base font-bold text-[var(--bento-text)]">{attribution.artistEnteredSummary.content.views.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--bento-subtle)]">Post Saves</p>
                          <p className="text-base font-bold text-[var(--bento-text)]">{attribution.artistEnteredSummary.content.saves.toLocaleString()}</p>
                        </div>
                      </div>

                      {activeReleases.length > 0 && (
                        <form onSubmit={handleImportReach} className="pt-2 border-t border-[var(--bento-border)] grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <select
                            value={importReleaseId}
                            onChange={(e) => setImportReleaseId(e.target.value)}
                            className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2 py-1.5 text-[11px] text-[var(--bento-text)]"
                          >
                            <option value="">Release...</option>
                            {activeReleases.map((r) => (
                              <option key={r.id} value={r.id}>{r.title}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={0}
                            value={importStreams}
                            onChange={(e) => setImportStreams(e.target.value)}
                            placeholder="Streams"
                            className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2 py-1.5 text-[11px] text-[var(--bento-text)]"
                          />
                          <input
                            type="number"
                            min={0}
                            value={importPreSaves}
                            onChange={(e) => setImportPreSaves(e.target.value)}
                            placeholder="Pre-saves"
                            className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2 py-1.5 text-[11px] text-[var(--bento-text)]"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-theme-accent px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Import Log (Pro)
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                )}

                {intelligence && (
                  <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-[var(--bento-text)]">
                          Career Map &amp; Meaningful Progress
                        </h3>
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          {intelligence.careerMap.summary.activeGoals} active objective
                          {intelligence.careerMap.summary.activeGoals === 1 ? "" : "s"} ·{" "}
                          {intelligence.progress.systemDerived.creativeDeliverablesReady} creative deliverable
                          {intelligence.progress.systemDerived.creativeDeliverablesReady === 1 ? "" : "s"} ready ·{" "}
                          {intelligence.progress.systemDerived.plannedContentPublished} post
                          {intelligence.progress.systemDerived.plannedContentPublished === 1 ? "" : "s"} published
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSection("home")}
                        className="min-h-[36px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
                      >
                        Open Career Map
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                      <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5">
                        <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                          Career Objectives
                        </p>
                        <p className="text-sm font-bold text-[var(--bento-text)] mt-0.5">
                          {intelligence.careerMap.summary.achievedGoals}/
                          {intelligence.careerMap.summary.totalGoals} achieved
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5">
                        <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                          Milestones Done
                        </p>
                        <p className="text-sm font-bold text-[var(--bento-text)] mt-0.5">
                          {intelligence.careerMap.summary.completedMilestones}/
                          {intelligence.careerMap.summary.totalMilestones}
                          {intelligence.careerMap.summary.overdueMilestones > 0
                            ? ` (${intelligence.careerMap.summary.overdueMilestones} overdue)`
                            : ""}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5">
                        <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                          Artist-Entered Outcomes
                        </p>
                        <p className="text-sm font-bold text-[var(--bento-text)] mt-0.5">
                          {intelligence.progress.artistEntered.releasesWithOutcomesLogged} release
                          {intelligence.progress.artistEntered.releasesWithOutcomesLogged === 1 ? "" : "s"} logged
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-2.5">
                        <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                          External Providers
                        </p>
                        <p className="text-sm font-bold text-[var(--bento-muted)] mt-0.5">
                          {intelligence.progress.verifiedExternal.connectedProvidersCount === 0
                            ? "Not Connected"
                            : `${intelligence.progress.verifiedExternal.connectedProvidersCount} connected`}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {overview && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-subtle)]">
                      Actionable Growth Checklist
                    </h3>
                    {overview.recommendations.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                            <span className="text-[var(--accent-pill-text)] font-bold">{rec.category}</span>
                            <span>·</span>
                            <span>{rec.source === "gemini" ? "AI Enhanced" : "Workspace Signal"}</span>
                            {rec.status !== "active" && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-500 font-bold">{rec.status}</span>
                              </>
                            )}
                          </div>
                          <p className="text-xs font-bold text-[var(--bento-text)]">{rec.title}</p>
                          <p className="text-[11px] text-[var(--bento-muted)]">{rec.why}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onNavigateSection(rec.targetSection)}
                            className="rounded-lg bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                          >
                            {rec.actionLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRecAction(rec.id, "completed")}
                            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-emerald-500 cursor-pointer"
                            aria-label="Mark completed"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRecAction(rec.id, "dismissed")}
                            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                            aria-label="Dismiss"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Honest Integrations Panel */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plug className="w-4 h-4 text-[var(--accent-pill-text)]" />
                <h3 className="text-sm font-bold text-[var(--bento-text)]">
                  Connected Capabilities &amp; Channel Boundaries
                </h3>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab("integrations")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  Open Connected Music <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {integrations.map((intg) => (
                <div
                  key={intg.id}
                  className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--bento-text)]">{intg.name}</span>
                    <span
                      className={`text-[10px] font-mono font-bold uppercase shrink-0 ${
                        intg.status === "Connected"
                          ? "text-emerald-500"
                          : intg.status === "Needs authorization"
                          ? "text-amber-500"
                          : "text-[var(--bento-subtle)]"
                      }`}
                    >
                      {intg.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)]">{intg.honestNote}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FAN CRM & RELEASE ALERTS */}
      {subTab === "fans" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
              <div>
                <h2 className="text-base font-bold text-[var(--bento-text)]">Direct-to-Fan CRM</h2>
                <p className="text-xs text-[var(--bento-muted)]">
                  Consent-verified email contacts, page followers, tags, CSV export, and release alert queuing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleExportFansCsv()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV {!fanCounts.hasPaidEntitlement ? "(Pro)" : ""}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
                <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Active Fan Contacts</p>
                <p className="text-lg font-bold text-[var(--bento-text)]">
                  {fanCounts.totalActive}
                  {!fanCounts.hasPaidEntitlement ? ` / ${fanCounts.freeLimit}` : ""}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
                <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Public Page Followers</p>
                <p className="text-lg font-bold text-[var(--bento-text)]">{fanCounts.followerCount}</p>
              </div>
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
                <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Unsubscribed</p>
                <p className="text-lg font-bold text-[var(--bento-text)]">{fanCounts.totalUnsubscribed}</p>
              </div>
            </div>

            <form onSubmit={handleAddFan} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 grid grid-cols-1 sm:grid-cols-5 gap-2">
              <input
                type="email"
                required
                value={fanEmail}
                onChange={(e) => setFanEmail(e.target.value)}
                placeholder="Consented fan email *"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={fanName}
                onChange={(e) => setFanName(e.target.value)}
                placeholder="Name"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={fanCity}
                onChange={(e) => setFanCity(e.target.value)}
                placeholder="City"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={fanTags}
                onChange={(e) => setFanTags(e.target.value)}
                placeholder="Tags (vip, lagos)"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <button type="submit" className="rounded-lg bg-theme-accent px-3 py-2 text-xs font-bold text-white cursor-pointer">
                + Add Consented Fan
              </button>
            </form>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--bento-subtle)]" />
                <input
                  type="text"
                  value={fanSearch}
                  onChange={(e) => setFanSearch(e.target.value)}
                  placeholder="Search fan email, city, or tag..."
                  className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] pl-8 pr-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>
            </div>

            {fans.length === 0 ? (
              <p className="text-xs text-[var(--bento-muted)] py-6 text-center">
                No consented fan contacts yet. Share your public Artist or Release page to capture direct opt-ins.
              </p>
            ) : (
              <div className="divide-y divide-[var(--bento-border)] rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]">
                {fans.map((f) => (
                  <div key={f.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-[var(--bento-text)]">
                        {f.name ? `${f.name} · ` : ""}
                        {f.email}
                      </p>
                      <p className="text-[11px] text-[var(--bento-muted)]">
                        {[f.city, f.country, f.sourcePage, f.tags.join(", ")].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!activeWorkspace?.id) return;
                        await api.fans.remove(activeWorkspace.id, f.id);
                        await loadFans();
                      }}
                      className="p-1.5 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                      aria-label="Remove fan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSendAlert} className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Queue Release Alert to Consented Fans</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={alertSubject}
                onChange={(e) => setAlertSubject(e.target.value)}
                placeholder="Alert subject (e.g. New single Midnight Waves is out!)"
                className="sm:col-span-2 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={alertTagFilter}
                onChange={(e) => setAlertTagFilter(e.target.value)}
                placeholder="Optional tag filter (e.g. vip)"
                className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <textarea
              rows={2}
              required
              value={alertMessage}
              onChange={(e) => setAlertMessage(e.target.value)}
              placeholder="Write release note and smart-link URL for fans..."
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--bento-muted)]">
              <span>Respects unsubscribe tokens; queues into workspace notification outbox.</span>
              <button
                type="submit"
                disabled={sendingAlert}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingAlert ? "Queuing..." : "Queue Release Alert"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: PLAYLISTS & CURATOR NETWORK */}
      {subTab === "playlists" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Pitch a Track to Verified Curators */}
            <form onSubmit={handleSubmitToCurator} className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--bento-text)]">Pitch Track to Verified Curator Playlists</h3>
                {submissionQuota && (
                  <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
                    {submissionQuota.usedThisMonth}
                    {submissionQuota.monthlyLimit ? `/${submissionQuota.monthlyLimit} this month` : " (Unlimited Pro)"}
                  </span>
                )}
              </div>
              <select
                required
                value={pitchPlaylistId}
                onChange={(e) => setPitchPlaylistId(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="">Select Verified Curator Playlist...</option>
                {availableCuratorPlaylists.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.title} — {p.curatorName}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={pitchTrackTitle}
                  onChange={(e) => setPitchTrackTitle(e.target.value)}
                  placeholder="Track title *"
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
                <select
                  value={pitchReleaseId}
                  onChange={(e) => applyReleaseToPitchForm(e.target.value)}
                  className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                >
                  <option value="">Optional linked release</option>
                  {activeReleases.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </div>
              <input
                type="url"
                value={pitchUrl}
                onChange={(e) => setPitchUrl(e.target.value)}
                placeholder="Listening URL (https://...)"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <textarea
                rows={2}
                value={pitchNote}
                onChange={(e) => setPitchNote(e.target.value)}
                placeholder="Mood, tempo, and story context for the curator..."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <button type="submit" className="rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer">
                Submit Pitch
              </button>
            </form>

            {/* Create Workspace / Discovery Playlist */}
            <form onSubmit={handleCreatePlaylist} className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Create Native Discovery Playlist</h3>
              <input
                type="text"
                required
                value={newPlTitle}
                onChange={(e) => setNewPlTitle(e.target.value)}
                placeholder="Playlist title *"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={newPlGenres}
                onChange={(e) => setNewPlGenres(e.target.value)}
                placeholder="Genres (comma-separated, e.g. Afrobeats, Alté)"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <textarea
                rows={2}
                value={newPlDesc}
                onChange={(e) => setNewPlDesc(e.target.value)}
                placeholder="Describe mood and selection criteria..."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPlAccepting}
                    onChange={(e) => setNewPlAccepting(e.target.checked)}
                  />
                  <span>Open for track submissions</span>
                </label>
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> Create Playlist
                </button>
              </div>
            </form>
          </div>

          {/* My Playlists & Submission Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Your Playlists ({myPlaylists.length})</h3>
              {myPlaylists.length === 0 ? (
                <p className="text-xs text-[var(--bento-muted)]">No workspace playlists yet.</p>
              ) : (
                <div className="space-y-2">
                  {myPlaylists.map((pl) => (
                    <div key={pl.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--bento-text)] truncate">{pl.title}</p>
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          {pl.tracks.length} tracks · {pl.visibility} · {pl.acceptingSubmissions ? "Accepting pitches" : "Closed"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!activeWorkspace?.id) return;
                          await api.playlists.remove(activeWorkspace.id, pl.id);
                          await loadPlaylists();
                        }}
                        className="p-1 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                        aria-label="Delete playlist"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Your Track Pitches ({mySubmissions.length})</h3>
              {mySubmissions.length === 0 ? (
                <p className="text-xs text-[var(--bento-muted)]">No track submissions sent yet.</p>
              ) : (
                <div className="space-y-2">
                  {mySubmissions.map((s) => (
                    <div key={s.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--bento-text)]">{s.trackTitle}</span>
                        <span className="font-mono text-[10px] uppercase font-bold text-[var(--accent-pill-text)]">
                          {s.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--bento-muted)]">Playlist: {s.playlistTitle}</p>
                      {s.curatorFeedback && <p className="text-[11px] text-[var(--bento-subtle)]">Feedback: {s.curatorFeedback}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Curator Profile & Review Inbox */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--bento-text)]">Curator Profile &amp; Review Inbox</h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  {myCuratorProfile
                    ? myCuratorProfile.verificationStatus === "verified"
                      ? "Verified Curator — you can accept or decline pitches for your playlists."
                      : "Pending Admin Verification — your curator profile is saved and awaiting verification."
                    : "Register as a community curator to review submissions for playlists you create."}
                </p>
              </div>
            </div>
            <form onSubmit={handleSaveCuratorProfile} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                required
                value={curatorName}
                onChange={(e) => setCuratorName(e.target.value)}
                placeholder="Curator display name"
                className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={curatorGenres}
                onChange={(e) => setCuratorGenres(e.target.value)}
                placeholder="Curated genres"
                className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={curatorBio}
                onChange={(e) => setCuratorBio(e.target.value)}
                placeholder="Curator focus / guidelines"
                className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <button type="submit" className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-2 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer">
                Save Curator Profile
              </button>
            </form>

            {curatorInbox.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--bento-border)]">
                {curatorInbox.map((sub) => (
                  <div key={sub.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-[var(--bento-text)]">{sub.trackTitle} — {sub.artistName}</p>
                      <p className="text-[11px] text-[var(--bento-muted)]">{sub.pitchNote || "No pitch note"} · Status: {sub.status}</p>
                    </div>
                    {myCuratorProfile?.verificationStatus === "verified" && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCuratorDecision(sub.id, "accepted")}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Accept &amp; Add
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCuratorDecision(sub.id, "declined")}
                          className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-muted)] cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COLLABORATION FINDER */}
      {subTab === "collaborations" && (
        <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
            <div>
              <h2 className="text-base font-bold text-[var(--bento-text)]">Artist Collaboration Discovery</h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Only artists who explicitly opt in from Artist DNA &amp; Public Showcase appear here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection("profile")}
              className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
            >
              Manage My Collab Opt-In
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={collabSearch}
              onChange={(e) => setCollabSearch(e.target.value)}
              placeholder="Search artist or note..."
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={collabGenre}
              onChange={(e) => setCollabGenre(e.target.value)}
              placeholder="Filter genre (e.g. Afrobeats)"
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={collabRole}
              onChange={(e) => setCollabRole(e.target.value)}
              placeholder="Filter role (e.g. Producer, Vocalist)"
              className="rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>

          {collabs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--bento-border)] p-8 text-center text-xs text-[var(--bento-muted)]">
              No matching artists have opted into collaboration discovery yet. Enable &quot;Open to Collaborations&quot; inside your Artist DNA profile to appear in this directory.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {collabs.map((c) => (
                <div key={c.workspaceId} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[var(--bento-text)]">{c.name}</span>
                    <span className="font-mono text-[10px] text-[var(--accent-pill-text)] uppercase">{c.genre}</span>
                  </div>
                  {c.location && <p className="text-[11px] text-[var(--bento-subtle)]">{c.location}</p>}
                  {c.collaborationRoles?.length > 0 && (
                    <p className="text-[11px] text-[var(--bento-text)] font-medium">
                      Looking for: {c.collaborationRoles.join(" · ")}
                    </p>
                  )}
                  {c.collaborationNote && <p className="text-[11px] text-[var(--bento-muted)]">{c.collaborationNote}</p>}
                  <a
                    href={`/artist/${encodeURIComponent(c.slug)}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:underline pt-1"
                  >
                    <span>View Public Artist Page</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
