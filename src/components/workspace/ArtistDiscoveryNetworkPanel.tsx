import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
import type {
  CollaborationRequestItem,
  CuratorProfile,
  DiscoveryPlaylist,
  PlaylistSubmission,
  Release,
} from "../../types";
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  Handshake,
  ListMusic,
  Mail,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

interface CollaboratorResult {
  workspaceId: string;
  slug: string;
  name: string;
  genre: string;
  subgenre?: string;
  location?: string;
  collaborationRoles: string[];
  collaborationNote?: string;
  followerCount: number;
  connectionStatus?: "pending" | "accepted" | "declined" | "withdrawn" | null;
  connectionRequestId?: string | null;
}

export const ArtistDiscoveryNetworkPanel: React.FC<{
  workspaceId: string;
  releases: Release[];
  initialTab?: "playlists" | "collaborations";
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
}> = ({ workspaceId, releases, initialTab = "playlists", onNotify }) => {
  const [activeTab, setActiveTab] = useState<"playlists" | "collaborations">(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Playlists & Curators state
  const [playlistView, setPlaylistView] = useState<"discover" | "submissions" | "curator_desk">("discover");
  const [playlistSearch, setPlaylistSearch] = useState("");
  const [playlistGenre, setPlaylistGenre] = useState("");
  const [curators, setCurators] = useState<any[]>([]);
  const [editorialPlaylists, setEditorialPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [sponsoredPlaylists, setSponsoredPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [nonGuaranteeNotice, setNonGuaranteeNotice] = useState("");
  const [mySubmissions, setMySubmissions] = useState<PlaylistSubmission[]>([]);
  const [pitchQuota, setPitchQuota] = useState<{ usedThisMonth: number; monthlyLimit: number | null; hasPaidEntitlement: boolean }>({
    usedThisMonth: 0,
    monthlyLimit: 3,
    hasPaidEntitlement: false,
  });
  const [loadingPlaylists, setLoadingPlaylists] = useState(true);

  // Pitch modal
  const [pitchTarget, setPitchTarget] = useState<DiscoveryPlaylist | null>(null);
  const [pitchReleaseId, setPitchReleaseId] = useState("");
  const [pitchTitle, setPitchTitle] = useState("");
  const [pitchUrl, setPitchUrl] = useState("");
  const [pitchNote, setPitchNote] = useState("");
  const [pitchBusy, setPitchBusy] = useState(false);

  // Curator desk
  const [myCuratorProfile, setMyCuratorProfile] = useState<CuratorProfile | null>(null);
  const [curatorDisplayName, setCuratorDisplayName] = useState("");
  const [curatorBio, setCuratorBio] = useState("");
  const [curatorGenres, setCuratorGenres] = useState("");
  const [curatorSubUrl, setCuratorSubUrl] = useState("");
  const [curatorInbox, setCuratorInbox] = useState<PlaylistSubmission[]>([]);
  const [savingCurator, setSavingCurator] = useState(false);

  // Collaborations state
  const [collabQuery, setCollabQuery] = useState("");
  const [collabGenre, setCollabGenre] = useState("");
  const [collabRole, setCollabRole] = useState("");
  const [collabLocation, setCollabLocation] = useState("");
  const [collaborators, setCollaborators] = useState<CollaboratorResult[]>([]);
  const [incomingCollabs, setIncomingCollabs] = useState<CollaborationRequestItem[]>([]);
  const [outgoingCollabs, setOutgoingCollabs] = useState<CollaborationRequestItem[]>([]);
  const [loadingCollabs, setLoadingCollabs] = useState(true);

  // Collab invite modal
  const [inviteTarget, setInviteTarget] = useState<CollaboratorResult | null>(null);
  const [inviteProject, setInviteProject] = useState("");
  const [inviteRole, setInviteRole] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteReleaseId, setInviteReleaseId] = useState("");
  const [inviteContact, setInviteContact] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);

  // Accept invite contact prompt
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptContact, setAcceptContact] = useState("");
  const [acceptNote, setAcceptNote] = useState("");

  // Moderation report modal
  const [reportTarget, setReportTarget] = useState<{
    targetType: "playlist" | "curator" | "collaborator" | "collaboration";
    targetId: string;
    targetTitle: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportBusy, setReportBusy] = useState(false);

  const activeReleases = releases.filter((r) => !r.archived && r.status !== "cancelled");

  const loadPlaylistsAndCurators = useCallback(async () => {
    if (!workspaceId) return;
    setLoadingPlaylists(true);
    try {
      const [discRes, subRes, curProfRes, inboxRes] = await Promise.all([
        api.growth.getCuratorDiscovery(workspaceId, {
          q: playlistSearch.trim() || undefined,
          genre: playlistGenre.trim() || undefined,
        }),
        api.playlists.listSubmissions(workspaceId).catch(() => null),
        api.curators.getMyProfile().catch(() => null),
        api.curators.listInboxSubmissions().catch(() => null),
      ]);
      setCurators(discRes.curators || []);
      setEditorialPlaylists(discRes.editorialPlaylists || discRes.playlists?.filter((p) => !p.sponsored) || []);
      setSponsoredPlaylists(discRes.sponsoredPlaylists || discRes.playlists?.filter((p) => p.sponsored) || []);
      setNonGuaranteeNotice(
        discRes.nonGuaranteeNotice ||
          "KeedoHub never sells streams or guarantees playlist placement. Curators review submissions independently."
      );
      if (subRes) {
        setMySubmissions(subRes.submissions || []);
        if (subRes.quota) setPitchQuota(subRes.quota);
      }
      if (curProfRes?.profile) {
        setMyCuratorProfile(curProfRes.profile);
        setCuratorDisplayName(curProfRes.profile.displayName || "");
        setCuratorBio(curProfRes.profile.bio || "");
        setCuratorGenres((curProfRes.profile.genres || []).join(", "));
        setCuratorSubUrl(curProfRes.profile.officialSubmissionUrl || "");
      }
      if (inboxRes?.submissions) {
        setCuratorInbox(inboxRes.submissions);
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingPlaylists(false);
    }
  }, [workspaceId, playlistSearch, playlistGenre]);

  const loadCollaborations = useCallback(async () => {
    if (!workspaceId) return;
    setLoadingCollabs(true);
    try {
      const [discRes, reqRes] = await Promise.all([
        api.growth.discoverCollaborators(workspaceId, {
          q: collabQuery.trim() || undefined,
          genre: collabGenre.trim() || undefined,
          role: collabRole.trim() || undefined,
          location: collabLocation.trim() || undefined,
        }),
        api.growth.listCollabRequests(workspaceId),
      ]);
      setCollaborators(discRes.collaborators || []);
      setIncomingCollabs(reqRes.incoming || []);
      setOutgoingCollabs(reqRes.outgoing || []);
    } catch {
      // non-fatal
    } finally {
      setLoadingCollabs(false);
    }
  }, [workspaceId, collabQuery, collabGenre, collabRole, collabLocation]);

  useEffect(() => {
    if (activeTab === "playlists") {
      void loadPlaylistsAndCurators();
    } else {
      void loadCollaborations();
    }
  }, [activeTab, loadPlaylistsAndCurators, loadCollaborations]);

  const handlePitchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pitchTarget || !pitchTitle.trim()) return;
    setPitchBusy(true);
    try {
      await api.playlists.submitTrack(workspaceId, {
        playlistId: pitchTarget.id,
        trackTitle: pitchTitle.trim(),
        releaseId: pitchReleaseId || undefined,
        listenUrl: pitchUrl.trim() || undefined,
        genre: pitchTarget.genres?.[0] || "Independent",
        pitchNote: pitchNote.trim() || undefined,
      });
      setPitchTarget(null);
      setPitchTitle("");
      setPitchUrl("");
      setPitchNote("");
      await loadPlaylistsAndCurators();
      onNotify(`Pitch submitted to "${pitchTarget.title}".`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit track pitch", "error");
    } finally {
      setPitchBusy(false);
    }
  };

  const handleSaveCuratorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curatorDisplayName.trim()) return;
    setSavingCurator(true);
    try {
      await api.curators.saveMyProfile({
        displayName: curatorDisplayName.trim(),
        bio: curatorBio.trim(),
        genres: curatorGenres
          .split(",")
          .map((g) => g.trim())
          .filter(Boolean),
        officialSubmissionUrl: curatorSubUrl.trim() || undefined,
      });
      await loadPlaylistsAndCurators();
      onNotify("Curator profile updated for admin verification.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to save curator profile", "error");
    } finally {
      setSavingCurator(false);
    }
  };

  const handleSendCollabInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteTarget || !inviteProject.trim() || !inviteMessage.trim()) return;
    setInviteBusy(true);
    try {
      await api.growth.sendCollabRequest(workspaceId, {
        recipientWorkspaceId: inviteTarget.workspaceId,
        projectTitle: inviteProject.trim(),
        collaborationType: inviteRole.trim() || inviteTarget.collaborationRoles[0] || "Featured Artist",
        message: inviteMessage.trim(),
        releaseId: inviteReleaseId || undefined,
        sharedContact: inviteContact.trim() || undefined,
      });
      setInviteTarget(null);
      setInviteProject("");
      setInviteRole("");
      setInviteMessage("");
      setInviteContact("");
      await loadCollaborations();
      onNotify(`Collaboration request sent to ${inviteTarget.name}.`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to send collaboration request", "error");
    } finally {
      setInviteBusy(false);
    }
  };

  const handleRespondCollab = async (
    requestId: string,
    action: "accept" | "decline" | "withdraw",
    sharedContact?: string,
    responseNote?: string
  ) => {
    try {
      await api.growth.respondCollabRequest(workspaceId, requestId, {
        action,
        sharedContact: sharedContact?.trim() || undefined,
        responseNote: responseNote?.trim() || undefined,
      });
      setAcceptingId(null);
      setAcceptContact("");
      setAcceptNote("");
      await loadCollaborations();
      onNotify(
        action === "accept"
          ? "Collaboration accepted."
          : action === "decline"
          ? "Collaboration declined."
          : "Collaboration request withdrawn.",
        "info"
      );
    } catch (err: any) {
      onNotify(err?.message || "Unable to respond to collaboration request", "error");
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || reportReason.trim().length < 5) return;
    setReportBusy(true);
    try {
      await api.opportunities.reportConcern(workspaceId, {
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        targetTitle: reportTarget.targetTitle,
        reason: reportReason.trim(),
      });
      setReportTarget(null);
      setReportReason("");
      onNotify("Moderation report sent to KeedoHub Trust & Safety.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit report", "error");
    } finally {
      setReportBusy(false);
    }
  };

  const renderVerificationBadge = (status?: string, lastCheckedAt?: string) => {
    const label =
      status === "verified"
        ? "Verified"
        : status === "pending_review" || status === "pending"
        ? "Pending Review"
        : status === "inactive"
        ? "Inactive"
        : status === "flagged"
        ? "Flagged"
        : "Unverified";
    const cls =
      status === "verified"
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
        : status === "flagged"
        ? "border-rose-500/30 bg-rose-500/10 text-rose-400"
        : "border-amber-500/30 bg-amber-500/10 text-amber-400";
    return (
      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-mono ${cls}`}>
        <ShieldCheck className="w-3 h-3" />
        {label}
        {lastCheckedAt ? ` · Checked ${lastCheckedAt.slice(0, 10)}` : ""}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Network Discovery">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "playlists"}
            onClick={() => setActiveTab("playlists")}
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold cursor-pointer ${
              activeTab === "playlists"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Playlists &amp; Curators</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "collaborations"}
            onClick={() => setActiveTab("collaborations")}
            className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold cursor-pointer ${
              activeTab === "collaborations"
                ? "bg-theme-accent text-white"
                : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            <Handshake className="w-3.5 h-3.5" />
            <span>Collaborations ({incomingCollabs.filter((c) => c.status === "pending").length})</span>
          </button>
        </div>

        {activeTab === "playlists" && (
          <div className="text-[11px] font-mono text-[var(--bento-muted)] tabular-nums">
            Pitches this month: {pitchQuota.usedThisMonth}
            {pitchQuota.monthlyLimit !== null ? ` / ${pitchQuota.monthlyLimit} Starter` : " (Pro Unlimited)"}
          </div>
        )}
      </div>

      {/* PLAYLISTS & CURATORS TAB */}
      {activeTab === "playlists" && (
        <div className="space-y-4">
          {/* Honest Disclosure Banner */}
          <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                Transparent Playlist &amp; Curator Discovery
              </p>
              <p className="text-xs text-[var(--bento-muted)]">{nonGuaranteeNotice}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {(
                [
                  { id: "discover", label: "Curators & Playlists" },
                  { id: "submissions", label: `My Pitches (${mySubmissions.length})` },
                  { id: "curator_desk", label: `Curator Desk (${curatorInbox.length})` },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setPlaylistView(v.id)}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-bold cursor-pointer ${
                    playlistView === v.id
                      ? "bg-theme-accent text-white"
                      : "border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {playlistView === "discover" && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="relative md:col-span-2">
                  <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={playlistSearch}
                    onChange={(e) => setPlaylistSearch(e.target.value)}
                    placeholder="Search playlists, curators, moods, or requirements..."
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] pl-9 pr-3 py-2 text-xs text-[var(--bento-text)]"
                  />
                </div>
                <input
                  type="text"
                  value={playlistGenre}
                  onChange={(e) => setPlaylistGenre(e.target.value)}
                  placeholder="Filter by genre (e.g. Afrobeats, R&B)"
                  className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
                />
              </div>

              {loadingPlaylists ? (
                <p className="text-xs text-[var(--bento-muted)] text-center py-6">Loading curators and playlists...</p>
              ) : (
                <div className="space-y-5">
                  {/* Editorial & Organic Playlists */}
                  <section className="space-y-3">
                    <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#FF1E1E]" />
                      <span>Editorial &amp; Curator Playlists ({editorialPlaylists.length})</span>
                    </h3>
                    {editorialPlaylists.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-card)] p-6 text-center text-xs text-[var(--bento-muted)]">
                        No matching organic playlists yet. Check Curator Profiles below or clear your genre filter.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {editorialPlaylists.map((pl) => {
                          const extHref = safeExternalUrl(pl.officialDestinationUrl);
                          return (
                            <article
                              key={pl.id}
                              className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex flex-col justify-between gap-3"
                            >
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-pill-text)]">
                                    {pl.playlistKind === "keedohub_editorial"
                                      ? "KeedoHub Editorial"
                                      : pl.playlistKind === "curator_editorial"
                                      ? "Curator Editorial"
                                      : "Artist Curated"}{" "}
                                    · {(pl.genres || []).join(", ") || "Multi-Genre"}
                                  </span>
                                  {renderVerificationBadge(pl.verificationStatus, pl.lastCheckedAt)}
                                </div>
                                <h4 className="text-base font-bold text-[var(--bento-text)]">{pl.title}</h4>
                                <p className="text-xs text-[var(--bento-muted)] line-clamp-2">{pl.description}</p>
                                {pl.submissionRequirements && (
                                  <p className="text-[11px] text-[var(--bento-subtle)]">
                                    Requirements: {pl.submissionRequirements}
                                  </p>
                                )}
                              </div>
                              <div className="pt-3 border-t border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  {extHref && (
                                    <a
                                      href={extHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-bold text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                                    >
                                      Listen <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReportTarget({
                                        targetType: "playlist",
                                        targetId: pl.id,
                                        targetTitle: pl.title,
                                      })
                                    }
                                    className="rounded-lg border border-[var(--bento-border)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-400 cursor-pointer"
                                    aria-label={`Report playlist ${pl.title}`}
                                  >
                                    <Flag className="w-3 h-3" />
                                  </button>
                                </div>
                                {pl.acceptingSubmissions !== false ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPitchTarget(pl);
                                      setPitchReleaseId(activeReleases[0]?.id || "");
                                      setPitchTitle(activeReleases[0]?.title || "");
                                    }}
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 text-xs font-bold text-white cursor-pointer"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>Pitch Track</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-mono text-[var(--bento-subtle)]">
                                    Submissions Closed
                                  </span>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Disclosed Sponsored Playlists (Strictly Separated) */}
                  {sponsoredPlaylists.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="text-sm font-bold text-amber-400">
                        Disclosed Sponsored Playlists ({sponsoredPlaylists.length})
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {sponsoredPlaylists.map((pl) => (
                          <article
                            key={pl.id}
                            className="rounded-2xl border border-amber-500/30 bg-[var(--bento-card)] p-4 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-bold uppercase text-amber-400">
                                Sponsored · {pl.sponsorLabel || "Disclosed Partner"}
                              </span>
                              {renderVerificationBadge(pl.verificationStatus, pl.lastCheckedAt)}
                            </div>
                            <h4 className="text-sm font-bold text-[var(--bento-text)]">{pl.title}</h4>
                            <p className="text-[var(--bento-muted)]">{pl.description}</p>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Verified Curators Directory */}
                  <section className="space-y-3">
                    <h3 className="text-sm font-bold text-[var(--bento-text)]">
                      Curator Directory ({curators.length})
                    </h3>
                    {curators.length === 0 ? (
                      <p className="text-xs text-[var(--bento-muted)]">No curators listed yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {curators.map((cur) => {
                          const subHref = safeExternalUrl(cur.officialSubmissionUrl);
                          return (
                            <div
                              key={cur.id}
                              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h4 className="text-sm font-bold text-[var(--bento-text)]">{cur.displayName}</h4>
                                  <p className="text-[11px] text-[var(--bento-muted)]">
                                    {(cur.genres || []).join(", ") || "Multi-genre"} · {cur.playlistCount || 0} active playlists
                                  </p>
                                </div>
                                {renderVerificationBadge(cur.verificationStatus, cur.lastCheckedAt)}
                              </div>
                              <p className="text-[var(--bento-muted)] line-clamp-2">{cur.bio}</p>
                              {cur.contactRequirement && (
                                <p className="text-[11px] text-[var(--bento-subtle)]">
                                  Submission note: {cur.contactRequirement}
                                </p>
                              )}
                              <div className="flex items-center justify-between pt-2 border-t border-[var(--bento-border)]">
                                {subHref ? (
                                  <a
                                    href={subHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-[var(--accent-pill-text)]"
                                  >
                                    Official Portal <ExternalLink className="w-3 h-3" />
                                  </a>
                                ) : (
                                  <span className="text-[11px] text-[var(--bento-subtle)]">Direct in-app pitch review</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportTarget({
                                      targetType: "curator",
                                      targetId: cur.id,
                                      targetTitle: cur.displayName,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] text-[var(--bento-subtle)] hover:text-rose-400 cursor-pointer"
                                >
                                  <Flag className="w-3 h-3" /> Report
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </>
          )}

          {playlistView === "submissions" && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Your Sent Playlist Pitches</h3>
              {mySubmissions.length === 0 ? (
                <p className="text-xs text-[var(--bento-muted)]">No track pitches submitted yet.</p>
              ) : (
                <div className="space-y-2">
                  {mySubmissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[var(--bento-text)]">{sub.trackTitle}</p>
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          Submitted {sub.createdAt.slice(0, 10)}
                          {sub.curatorFeedback ? ` · Curator note: ${sub.curatorFeedback}` : ""}
                        </p>
                      </div>
                      <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded border border-[var(--bento-border)] text-[var(--bento-text)]">
                        {sub.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {playlistView === "curator_desk" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form
                onSubmit={handleSaveCuratorProfile}
                className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--bento-text)]">Curator Profile Application</h3>
                  {myCuratorProfile &&
                    renderVerificationBadge(myCuratorProfile.verificationStatus, myCuratorProfile.lastCheckedAt)}
                </div>
                <input
                  type="text"
                  required
                  value={curatorDisplayName}
                  onChange={(e) => setCuratorDisplayName(e.target.value)}
                  placeholder="Curator / Playlist Brand Name *"
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
                />
                <input
                  type="text"
                  value={curatorGenres}
                  onChange={(e) => setCuratorGenres(e.target.value)}
                  placeholder="Curated genres (comma-separated)"
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
                />
                <input
                  type="url"
                  value={curatorSubUrl}
                  onChange={(e) => setCuratorSubUrl(e.target.value)}
                  placeholder="Official playlist / submission link (https://...)"
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
                />
                <textarea
                  rows={3}
                  value={curatorBio}
                  onChange={(e) => setCuratorBio(e.target.value)}
                  placeholder="Curation editorial criteria and schedule..."
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-[var(--bento-text)]"
                />
                <button
                  type="submit"
                  disabled={savingCurator}
                  className="min-h-[40px] rounded-xl bg-theme-accent px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {savingCurator ? "Saving..." : "Save Curator Profile"}
                </button>
              </form>

              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-[var(--bento-text)]">
                  Curator Review Inbox ({curatorInbox.length})
                </h3>
                {curatorInbox.length === 0 ? (
                  <p className="text-[var(--bento-muted)]">
                    No pending pitches in your curator inbox. Verified curators can review artist pitches here.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {curatorInbox.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[var(--bento-text)]">{item.trackTitle}</span>
                          <span className="font-mono text-[10px] uppercase">{item.status}</span>
                        </div>
                        {item.pitchNote && <p className="text-[var(--bento-muted)]">{item.pitchNote}</p>}
                        {(item.status === "pending" || item.status === "under_review") && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.curators.decideSubmission(item.id, { status: "accepted" });
                                await loadPlaylistsAndCurators();
                              }}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.curators.decideSubmission(item.id, { status: "declined" });
                                await loadPlaylistsAndCurators();
                              }}
                              className="rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-muted)] cursor-pointer"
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
        </div>
      )}

      {/* COLLABORATIONS TAB */}
      {activeTab === "collaborations" && (
        <div className="space-y-4">
          {/* Active Collaboration Requests */}
          {(incomingCollabs.length > 0 || outgoingCollabs.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-3">
                <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                  <Handshake className="w-4 h-4 text-[#FF1E1E]" />
                  <span>Incoming Collaboration Invites ({incomingCollabs.length})</span>
                </h3>
                {incomingCollabs.length === 0 ? (
                  <p className="text-xs text-[var(--bento-muted)]">No incoming collaboration invitations yet.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {incomingCollabs.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-[var(--bento-text)]">
                              {req.projectTitle || req.collaborationType}
                            </p>
                            <p className="text-[11px] text-[var(--bento-muted)]">
                              From {req.senderArtistName} · Role: {req.collaborationType}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded border border-[var(--bento-border)] text-[var(--bento-text)]">
                            {req.status}
                          </span>
                        </div>
                        <p className="text-[var(--bento-muted)]">{req.message}</p>

                        {req.status === "accepted" && (req.senderSharedContact || req.recipientSharedContact) && (
                          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300 space-y-1">
                            {req.senderSharedContact && (
                              <p className="flex items-center gap-1.5">
                                <Mail className="w-3 h-3" />
                                <span>Sender Contact: {req.senderSharedContact}</span>
                              </p>
                            )}
                            {req.recipientSharedContact && (
                              <p className="flex items-center gap-1.5">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Your Shared Contact: {req.recipientSharedContact}</span>
                              </p>
                            )}
                          </div>
                        )}

                        {req.status === "pending" && (
                          <div className="space-y-2 pt-1">
                            {acceptingId === req.id ? (
                              <div className="space-y-2 border-t border-[var(--bento-border)] pt-2">
                                <input
                                  type="text"
                                  value={acceptContact}
                                  onChange={(e) => setAcceptContact(e.target.value)}
                                  placeholder="Optional contact handle/email to share upon acceptance"
                                  className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                                />
                                <input
                                  type="text"
                                  value={acceptNote}
                                  onChange={(e) => setAcceptNote(e.target.value)}
                                  placeholder="Optional reply note"
                                  className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleRespondCollab(req.id, "accept", acceptContact, acceptNote)}
                                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                                  >
                                    Confirm Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAcceptingId(null)}
                                    className="text-[11px] text-[var(--bento-muted)] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setAcceptingId(req.id)}
                                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRespondCollab(req.id, "decline")}
                                  className="rounded-lg border border-[var(--bento-border)] px-3 py-1.5 text-[11px] font-bold text-[var(--bento-muted)] cursor-pointer"
                                >
                                  Decline
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportTarget({
                                      targetType: "collaboration",
                                      targetId: req.id,
                                      targetTitle: req.projectTitle || req.collaborationType,
                                    })
                                  }
                                  className="rounded-lg border border-[var(--bento-border)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-400 cursor-pointer ml-auto"
                                  aria-label={`Report collaboration ${req.projectTitle || req.collaborationType}`}
                                >
                                  <Flag className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-3">
                <h3 className="text-sm font-bold text-[var(--bento-text)]">
                  Sent Collaboration Requests ({outgoingCollabs.length})
                </h3>
                {outgoingCollabs.length === 0 ? (
                  <p className="text-xs text-[var(--bento-muted)]">You have not sent any collaboration requests yet.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {outgoingCollabs.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-[var(--bento-text)]">
                              {req.projectTitle || req.collaborationType}
                            </p>
                            <p className="text-[11px] text-[var(--bento-muted)]">
                              To {req.recipientArtistName} · Role: {req.collaborationType}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded border border-[var(--bento-border)] text-[var(--bento-text)]">
                            {req.status}
                          </span>
                        </div>
                        {req.status === "accepted" && req.recipientSharedContact && (
                          <p className="text-[11px] text-emerald-400">
                            Shared contact from {req.recipientArtistName}: {req.recipientSharedContact}
                          </p>
                        )}
                        {req.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => void handleRespondCollab(req.id, "withdraw")}
                            className="rounded-lg border border-[var(--bento-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bento-muted)] cursor-pointer"
                          >
                            Withdraw Request
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Collaborator Discovery Filters */}
          <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--accent-pill-text)]">
                Opt-In Artist &amp; Creator Network
              </p>
              <h3 className="text-base font-bold text-[var(--bento-text)]">
                Discover Collaborators (Zero Private Contact Exposure)
              </h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Only artists who enable &ldquo;Open to Collaborations&rdquo; in Artist DNA appear here. Private contact details remain hidden unless explicitly shared after acceptance.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <input
                type="text"
                value={collabQuery}
                onChange={(e) => setCollabQuery(e.target.value)}
                placeholder="Search artist name or note..."
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={collabGenre}
                onChange={(e) => setCollabGenre(e.target.value)}
                placeholder="Genre (e.g. Afrobeats)"
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={collabRole}
                onChange={(e) => setCollabRole(e.target.value)}
                placeholder="Role (Producer, Feature, Mixing)"
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={collabLocation}
                onChange={(e) => setCollabLocation(e.target.value)}
                placeholder="City / Country"
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
              />
            </div>

            {loadingCollabs ? (
              <p className="text-xs text-[var(--bento-muted)] text-center py-6">Searching open collaborators...</p>
            ) : collaborators.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-elevated)] p-6 text-center space-y-1.5">
                <Users className="w-6 h-6 text-[var(--bento-muted)] mx-auto" />
                <p className="text-sm font-bold text-[var(--bento-text)]">No matching open collaborators</p>
                <p className="text-xs text-[var(--bento-muted)]">
                  Try widening your filters, or toggle &ldquo;Open to Collaborations&rdquo; inside your own Artist DNA profile so others can find you.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {collaborators.map((col) => (
                  <article
                    key={col.workspaceId}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 flex flex-col justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-[var(--bento-text)]">{col.name}</h4>
                          <p className="text-[11px] text-[var(--bento-muted)]">
                            {col.genre}
                            {col.subgenre ? ` · ${col.subgenre}` : ""}
                            {col.location ? ` · ${col.location}` : ""}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] text-[var(--bento-subtle)] tabular-nums">
                          {col.followerCount} followers
                        </span>
                      </div>
                      {col.collaborationRoles.length > 0 && (
                        <p className="font-mono text-[10px] text-[var(--accent-pill-text)]">
                          Roles: {col.collaborationRoles.join(" · ")}
                        </p>
                      )}
                      {col.collaborationNote && (
                        <p className="text-[var(--bento-muted)] line-clamp-2">{col.collaborationNote}</p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[var(--bento-border)] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            targetType: "collaborator",
                            targetId: col.workspaceId,
                            targetTitle: col.name,
                          })
                        }
                        className="rounded-lg border border-[var(--bento-border)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-400 cursor-pointer"
                        aria-label={`Report collaborator ${col.name}`}
                      >
                        <Flag className="w-3 h-3" />
                      </button>

                      {col.connectionStatus === "pending" ? (
                        <span className="font-mono text-[11px] text-amber-400">Request Pending</span>
                      ) : col.connectionStatus === "accepted" ? (
                        <span className="font-mono text-[11px] text-emerald-400">Connected</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setInviteTarget(col);
                            setInviteRole(col.collaborationRoles[0] || "Featured Collaborator");
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Invite to Collaborate</span>
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Pitch Modal */}
      {pitchTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handlePitchSubmit}
            className="w-full max-w-md rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Pitch to {pitchTarget.title}</h3>
              <button type="button" onClick={() => setPitchTarget(null)} className="cursor-pointer text-[var(--bento-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            {activeReleases.length > 0 && (
              <select
                value={pitchReleaseId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPitchReleaseId(id);
                  const found = activeReleases.find((r) => r.id === id);
                  if (found) setPitchTitle(found.title);
                }}
                aria-label="Select release to pitch"
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
              >
                <option value="">Custom track title</option>
                {activeReleases.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.releaseType})
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              required
              value={pitchTitle}
              onChange={(e) => setPitchTitle(e.target.value)}
              placeholder="Track title *"
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="url"
              value={pitchUrl}
              onChange={(e) => setPitchUrl(e.target.value)}
              placeholder="Streaming / Private listening URL (optional)"
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <textarea
              rows={3}
              value={pitchNote}
              onChange={(e) => setPitchNote(e.target.value)}
              placeholder="Why this track fits this playlist (tempo, story, release date)..."
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-[var(--bento-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPitchTarget(null)}
                className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-[var(--bento-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pitchBusy}
                className="rounded-xl bg-theme-accent px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {pitchBusy ? "Submitting..." : "Submit Pitch"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Collab Invite Modal */}
      {inviteTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendCollabInvite}
            className="w-full max-w-md rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                Invite {inviteTarget.name} to Collaborate
              </h3>
              <button type="button" onClick={() => setInviteTarget(null)} className="cursor-pointer text-[var(--bento-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={inviteProject}
              onChange={(e) => setInviteProject(e.target.value)}
              placeholder="Track / Project working title *"
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="text"
              required
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              placeholder="Role needed (e.g. Verse Feature, Co-Producer) *"
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            {activeReleases.length > 0 && (
              <select
                value={inviteReleaseId}
                onChange={(e) => setInviteReleaseId(e.target.value)}
                aria-label="Link collaboration invite to release"
                className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
              >
                <option value="">Not linked to a specific release</option>
                {activeReleases.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            )}
            <textarea
              required
              rows={3}
              value={inviteMessage}
              onChange={(e) => setInviteMessage(e.target.value)}
              placeholder="Describe the creative concept, timeline, and split expectations *"
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={inviteContact}
              onChange={(e) => setInviteContact(e.target.value)}
              placeholder="Optional contact handle/email (revealed ONLY if accepted)"
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInviteTarget(null)}
                className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-[var(--bento-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={inviteBusy}
                className="rounded-xl bg-theme-accent px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {inviteBusy ? "Sending..." : "Send Invitation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Concern Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Report: {reportTarget.targetTitle}</h3>
              <button type="button" onClick={() => setReportTarget(null)} className="cursor-pointer text-[var(--bento-muted)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              required
              minLength={5}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe pay-for-play, impersonation, spam, or safety concerns..."
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-[var(--bento-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-[var(--bento-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {reportBusy ? "Sending..." : "Submit Report"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
