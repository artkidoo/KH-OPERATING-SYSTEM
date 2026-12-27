import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
import type {
  ArtistOpportunityItem,
  ArtistOpportunityType,
  CuratorProfile,
  DiscoveryPlaylist,
  FeedAnnouncementItem,
  ModerationReportItem,
  SystemAdminRole,
} from "../../types";
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Flag,
  ListMusic,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  UserCheck,
} from "lucide-react";

export const AdminGrowthDiscoveryTab: React.FC<{
  currentUserRole?: SystemAdminRole;
  onRefreshStats?: () => void;
}> = ({ currentUserRole, onRefreshStats }) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [opportunities, setOpportunities] = useState<ArtistOpportunityItem[]>([]);
  const [curators, setCurators] = useState<CuratorProfile[]>([]);
  const [playlists, setPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [announcements, setAnnouncements] = useState<FeedAnnouncementItem[]>([]);
  const [health, setHealth] = useState<{
    opportunities: { total: number; published: number; verified: number; pendingReview: number; expiredPublished: number };
    curators: { total: number; verified: number; pendingReview: number; flaggedOrSuspended: number; staleVerificationCount: number };
    playlists: { total: number; active: number; editorial: number; sponsored: number; hidden: number };
    moderation: { openReports: number; totalReports: number };
    collaborations: { pendingRequests: number; acceptedRequests: number; totalRequests: number };
    attribution: { events30d: number; consentedFansTotal: number };
    warnings: string[];
  } | null>(null);

  // Announcement form state
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState("");
  const [annSummary, setAnnSummary] = useState("");
  const [annCategory, setAnnCategory] = useState<FeedAnnouncementItem["category"]>("platform_update");
  const [annCtaLabel, setAnnCtaLabel] = useState("");
  const [annCtaTarget, setAnnCtaTarget] = useState("");
  const [annGenres, setAnnGenres] = useState("");
  const [annStages, setAnnStages] = useState("");
  const [annPinned, setAnnPinned] = useState(false);
  const [annStatus, setAnnStatus] = useState<FeedAnnouncementItem["status"]>("published");
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  // Config
  const [freeMaxFans, setFreeMaxFans] = useState("250");
  const [freeMonthlySubmissions, setFreeMonthlySubmissions] = useState("3");
  const [requireCuratorVerification, setRequireCuratorVerification] = useState(true);
  const [autoPublishVerifiedOpportunities, setAutoPublishVerifiedOpportunities] = useState(true);

  // New editorial playlist form
  const [plTitle, setPlTitle] = useState("");
  const [plDesc, setPlDesc] = useState("");
  const [plGenres, setPlGenres] = useState("");
  const [plExternalUrl, setPlExternalUrl] = useState("");
  const [plCreating, setPlCreating] = useState(false);

  // New opportunity form
  const [oppTitle, setOppTitle] = useState("");
  const [oppOrganizer, setOppOrganizer] = useState("");
  const [oppSourceName, setOppSourceName] = useState("");
  const [oppType, setOppType] = useState<ArtistOpportunityType>("grant");
  const [oppSummary, setOppSummary] = useState("");
  const [oppGenres, setOppGenres] = useState("Afrobeats, Alté, Hip-Hop");
  const [oppLocation, setOppLocation] = useState("Global");
  const [oppDeadline, setOppDeadline] = useState("");
  const [oppUrl, setOppUrl] = useState("");
  const [oppVerified, setOppVerified] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [res, healthRes, annRes] = await Promise.all([
        api.adminGrowth.getOverview(),
        api.adminGrowth.getHealth().catch(() => null),
        canMutate ? api.adminGrowth.getAnnouncements().catch(() => null) : Promise.resolve(null),
      ]);
      setOpportunities(res.opportunities || []);
      setCurators(res.curators || []);
      setPlaylists(res.playlists || []);
      setReports(res.reports || []);
      if (healthRes?.health) {
        setHealth(healthRes.health);
      }
      if (annRes?.announcements) {
        setAnnouncements(annRes.announcements);
      }
      if (res.config) {
        setFreeMaxFans(String(res.config.freeMaxFans));
        setFreeMonthlySubmissions(String(res.config.freeMonthlySubmissions));
        setRequireCuratorVerification(Boolean(res.config.requireCuratorVerification));
        setAutoPublishVerifiedOpportunities(Boolean(res.config.autoPublishVerifiedOpportunities));
      }
    } catch (err: any) {
      setNotice(err?.message || "Failed to load Growth & Discovery ops");
    } finally {
      setLoading(false);
    }
  }, [canMutate]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const resetAnnouncementForm = () => {
    setEditingAnnouncementId(null);
    setAnnTitle("");
    setAnnSummary("");
    setAnnCategory("platform_update");
    setAnnCtaLabel("");
    setAnnCtaTarget("");
    setAnnGenres("");
    setAnnStages("");
    setAnnPinned(false);
    setAnnStatus("published");
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setNotice(null);
    setSavingAnnouncement(true);
    try {
      await api.adminGrowth.upsertAnnouncement({
        id: editingAnnouncementId || undefined,
        title: annTitle.trim(),
        summary: annSummary.trim(),
        category: annCategory,
        ctaLabel: annCtaLabel.trim() || undefined,
        ctaTarget: annCtaTarget.trim() || undefined,
        genres: annGenres.split(",").map((s) => s.trim()).filter(Boolean),
        stages: annStages.split(",").map((s) => s.trim()).filter(Boolean),
        pinned: annPinned,
        status: annStatus,
      });
      resetAnnouncementForm();
      await loadAll();
      onRefreshStats?.();
      setNotice(editingAnnouncementId ? "Artist feed announcement updated." : "Artist feed announcement published.");
    } catch (err: any) {
      setNotice(err?.message || "Failed to save artist feed announcement");
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const handleEditAnnouncement = (item: FeedAnnouncementItem) => {
    setEditingAnnouncementId(item.id);
    setAnnTitle(item.title);
    setAnnSummary(item.summary);
    setAnnCategory(item.category);
    setAnnCtaLabel(item.ctaLabel || "");
    setAnnCtaTarget(item.ctaTarget || "");
    setAnnGenres((item.genres || []).join(", "));
    setAnnStages((item.stages || []).join(", "));
    setAnnPinned(Boolean(item.pinned));
    setAnnStatus(item.status);
  };

  const handleCreateOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setNotice(null);
    try {
      await api.adminGrowth.createOpportunity({
        title: oppTitle.trim(),
        organizer: oppOrganizer.trim(),
        sourceName: oppSourceName.trim() || oppOrganizer.trim(),
        opportunityType: oppType,
        summary: oppSummary.trim(),
        genres: oppGenres.split(",").map((s) => s.trim()).filter(Boolean),
        location: oppLocation.trim() || "Global",
        deadline: oppDeadline.trim() || undefined,
        applicationUrl: oppUrl.trim() || undefined,
        verificationStatus: oppVerified ? "verified" : "pending_review",
        status: oppVerified ? "published" : "draft",
      });
      setOppTitle("");
      setOppOrganizer("");
      setOppSourceName("");
      setOppSummary("");
      setOppDeadline("");
      setOppUrl("");
      await loadAll();
      onRefreshStats?.();
      setNotice("Artist opportunity created and audited.");
    } catch (err: any) {
      setNotice(err?.message || "Unable to create opportunity");
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    try {
      await api.adminGrowth.updateConfig({
        freeMaxFans: Number(freeMaxFans) || 250,
        freeMonthlySubmissions: Number(freeMonthlySubmissions) || 3,
        requireCuratorVerification,
        autoPublishVerifiedOpportunities,
      });
      await loadAll();
      setNotice("Growth quotas & verification policies updated.");
    } catch (err: any) {
      setNotice(err?.message || "Failed to update growth policies");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-theme-main">Growth, Discovery &amp; Network Moderation</h2>
          <p className="text-xs text-theme-muted">
            Publish Artist Feed announcements, verify opportunities, approve playlist curators, resolve reports, and manage fair Starter limits.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!canMutate && (
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-mono text-amber-400">
              Read-Only Support View
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-400 font-medium">
          {notice}
        </div>
      )}

      {/* Growth & Integrity Health Telemetry */}
      {health && (
        <section className="workspace-os-glass rounded-2xl border border-[var(--bento-border)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
              <Activity className="w-4 h-4 text-[#FF1E1E]" />
              <span>Ecosystem Trust &amp; Growth Health</span>
            </div>
            <span className="text-[11px] font-mono text-[var(--bento-subtle)] tabular-nums">
              30d Measured Events: {health.attribution.events30d} · Consented Fans: {health.attribution.consentedFansTotal}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs tabular-nums">
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Opportunities</p>
              <p className="text-lg font-bold text-[var(--bento-text)]">
                {health.opportunities.published}/{health.opportunities.total}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {health.opportunities.expiredPublished} expired active
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Curators</p>
              <p className="text-lg font-bold text-[var(--bento-text)]">
                {health.curators.verified}/{health.curators.total}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {health.curators.staleVerificationCount} stale &gt;90d
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Playlists</p>
              <p className="text-lg font-bold text-[var(--bento-text)]">
                {health.playlists.active}/{health.playlists.total}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {health.playlists.sponsored} sponsored · {health.playlists.hidden} hidden
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Collaborations</p>
              <p className="text-lg font-bold text-[var(--bento-text)]">
                {health.collaborations.acceptedRequests}/{health.collaborations.totalRequests}
              </p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {health.collaborations.pendingRequests} pending invites
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
              <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">Moderation</p>
              <p className="text-lg font-bold text-[var(--bento-text)]">
                {health.moderation.openReports} open
              </p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {health.moderation.totalReports} total reports
              </p>
            </div>
          </div>

          {health.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1 text-xs text-amber-300">
              {health.warnings.map((w) => (
                <p key={w} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 0. Artist Feed Announcements */}
      <section className="workspace-os-glass rounded-2xl border border-[var(--bento-border)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
            <Megaphone className="w-4 h-4 text-[#FF1E1E]" />
            <span>Artist Feed Announcements ({announcements.length})</span>
          </div>
          <span className="text-[11px] text-[var(--bento-muted)]">
            Feeds directly into Artist Home Personalized Feed
          </span>
        </div>

        {!canMutate ? (
          <p className="text-xs text-[var(--bento-muted)]">
            Admin or Super Admin privileges are required to view and publish curated Artist Feed announcements.
          </p>
        ) : (
          <>
            <form
              onSubmit={handleSaveAnnouncement}
              className="grid grid-cols-1 md:grid-cols-3 gap-2.5 border border-[var(--bento-border)] rounded-xl p-4 bg-[var(--bento-bg)]"
            >
              <input
                type="text"
                required
                maxLength={180}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement headline *"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <select
                value={annCategory}
                onChange={(e) => setAnnCategory(e.target.value as FeedAnnouncementItem["category"])}
                aria-label="Announcement category"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="platform_update">Platform Update</option>
                <option value="editorial_spotlight">Editorial Spotlight</option>
                <option value="community_call">Community Call</option>
                <option value="career_guide">Career Guide</option>
              </select>
              <select
                value={annStatus}
                onChange={(e) => setAnnStatus(e.target.value as FeedAnnouncementItem["status"])}
                aria-label="Announcement status"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
              <input
                type="text"
                required
                maxLength={1000}
                value={annSummary}
                onChange={(e) => setAnnSummary(e.target.value)}
                placeholder="Announcement summary shown on artist feed *"
                className="md:col-span-3 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                maxLength={60}
                value={annCtaLabel}
                onChange={(e) => setAnnCtaLabel(e.target.value)}
                placeholder="CTA label (e.g. Open Release Room)"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                maxLength={300}
                value={annCtaTarget}
                onChange={(e) => setAnnCtaTarget(e.target.value)}
                placeholder="Target tab or URL (e.g. creative-dept)"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={annGenres}
                onChange={(e) => setAnnGenres(e.target.value)}
                placeholder="Target genres (comma-separated, optional)"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={annStages}
                onChange={(e) => setAnnStages(e.target.value)}
                placeholder="Career stages (e.g. emerging, growth)"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={annPinned}
                    onChange={(e) => setAnnPinned(e.target.checked)}
                  />
                  <span>Pin to top of artist feeds</span>
                </label>
                <div className="flex items-center gap-2">
                  {editingAnnouncementId && (
                    <button
                      type="button"
                      onClick={resetAnnouncementForm}
                      className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingAnnouncement}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent hover:brightness-110 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {savingAnnouncement
                      ? "Saving..."
                      : editingAnnouncementId
                      ? "Update Announcement"
                      : "Publish Announcement"}
                  </button>
                </div>
              </div>
            </form>

            {announcements.length === 0 ? (
              <p className="text-xs text-[var(--bento-muted)]">No curated feed announcements published yet.</p>
            ) : (
              <div className="space-y-2">
                {announcements.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5 flex-1">
                      <div className="flex items-center gap-2">
                        {item.pinned && <Pin className="w-3 h-3 text-[#FF1E1E] shrink-0" />}
                        <p className="font-bold text-[var(--bento-text)] truncate">{item.title}</p>
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[var(--bento-card)] border border-[var(--bento-border)] text-[var(--bento-muted)]">
                          {item.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--bento-muted)] line-clamp-2">{item.summary}</p>
                      <p className="text-[10px] font-mono text-[var(--bento-subtle)]">
                        {item.category}
                        {item.ctaLabel ? ` · CTA: ${item.ctaLabel}` : ""}
                        {item.genres?.length ? ` · Genres: ${item.genres.join(", ")}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditAnnouncement(item)}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-text)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminGrowth.deleteAnnouncement(item.id);
                          if (editingAnnouncementId === item.id) resetAnnouncementForm();
                          await loadAll();
                          setNotice("Announcement removed.");
                        }}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-rose-400 cursor-pointer"
                        aria-label={`Delete announcement ${item.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {/* 1. Opportunities Management */}
      <section className="workspace-os-glass rounded-2xl border border-[var(--bento-border)] p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
          <Award className="w-4 h-4 text-[#FF1E1E]" />
          <span>Verified Artist Opportunities ({opportunities.length})</span>
        </div>

        {canMutate && (
          <form onSubmit={handleCreateOpportunity} className="grid grid-cols-1 md:grid-cols-3 gap-2.5 border border-[var(--bento-border)] rounded-xl p-4 bg-[var(--bento-bg)]">
            <input
              type="text"
              required
              value={oppTitle}
              onChange={(e) => setOppTitle(e.target.value)}
              placeholder="Opportunity title *"
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              required
              value={oppOrganizer}
              onChange={(e) => setOppOrganizer(e.target.value)}
              placeholder="Organizer / Partner *"
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <select
              value={oppType}
              onChange={(e) => setOppType(e.target.value as ArtistOpportunityType)}
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            >
              <option value="grant">Grant</option>
              <option value="commission">Commission</option>
              <option value="live_show">Live Show / Showcase</option>
              <option value="open_call">Open Call</option>
              <option value="sync">Sync Brief</option>
              <option value="press">Press / Feature</option>
              <option value="competition">Competition</option>
              <option value="collaboration">Collaboration Call</option>
              <option value="local_event">Local Event</option>
              <option value="development_program">Development Program</option>
            </select>
            <input
              type="text"
              value={oppSourceName}
              onChange={(e) => setOppSourceName(e.target.value)}
              placeholder="Verification source / portal name"
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={oppGenres}
              onChange={(e) => setOppGenres(e.target.value)}
              placeholder="Genres (comma-separated)"
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={oppLocation}
              onChange={(e) => setOppLocation(e.target.value)}
              placeholder="Location / Territory"
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="url"
              value={oppUrl}
              onChange={(e) => setOppUrl(e.target.value)}
              placeholder="Official application URL (https://...)"
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="date"
              value={oppDeadline}
              onChange={(e) => setOppDeadline(e.target.value)}
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <input
              type="text"
              required
              value={oppSummary}
              onChange={(e) => setOppSummary(e.target.value)}
              placeholder="Summary & eligibility notes *"
              className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
                <input type="checkbox" checked={oppVerified} onChange={(e) => setOppVerified(e.target.checked)} />
                <span>Mark verified &amp; publish immediately</span>
              </label>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent hover:brightness-110 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Create Opportunity
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {opportunities.map((o) => (
            <div key={o.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold text-[var(--bento-text)]">
                  {o.title} <span className="text-[var(--bento-muted)] font-normal">by {o.organizer}</span>
                </p>
                <p className="text-[11px] font-mono text-[var(--bento-muted)]">
                  {o.opportunityType} · Status: {o.status} · Verification: {o.verificationStatus}
                  {o.sourceName ? ` · Source: ${o.sourceName}` : ""}
                  {o.lastCheckedAt ? ` · Checked ${o.lastCheckedAt.slice(0, 10)}` : ""}
                </p>
              </div>
              {canMutate && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={o.verificationStatus}
                    onChange={async (e) => {
                      const nextVer = e.target.value as any;
                      await api.adminGrowth.verifyOpportunity(
                        o.id,
                        nextVer === "verified",
                        nextVer === "verified" ? "published" : nextVer === "archived" ? "archived" : "draft",
                        { verificationStatus: nextVer }
                      );
                      await loadAll();
                    }}
                    aria-label={`Verification state for ${o.title}`}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] font-bold text-[var(--bento-text)]"
                  >
                    <option value="verified">Verified</option>
                    <option value="pending_review">Pending Review</option>
                    <option value="unverified">Unverified</option>
                    <option value="inactive">Inactive</option>
                    <option value="flagged">Flagged</option>
                    <option value="archived">Archived</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.adminGrowth.deleteOpportunity(o.id);
                      await loadAll();
                    }}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-rose-400 cursor-pointer"
                    aria-label="Delete opportunity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Curator Verification & Discovery Playlists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="workspace-os-glass rounded-2xl border border-[var(--bento-border)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span>Curator Verification ({curators.length})</span>
          </div>
          {curators.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)]">No curator profiles submitted yet.</p>
          ) : (
            <div className="space-y-2">
              {curators.map((c) => (
                <div key={c.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-[var(--bento-text)]">{c.displayName}</p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {c.verificationStatus} · {c.genres.join(", ") || "Multi-genre"}
                      {c.lastCheckedAt ? ` · Checked ${c.lastCheckedAt.slice(0, 10)}` : ""}
                    </p>
                  </div>
                  {canMutate && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={c.verificationStatus}
                        onChange={async (e) => {
                          const nextStatus = e.target.value as any;
                          await api.adminGrowth.verifyCurator(c.id, {
                            verified: nextStatus === "verified",
                            verificationStatus: nextStatus,
                            featured: Boolean(c.featured),
                          });
                          await loadAll();
                        }}
                        aria-label={`Verification status for ${c.displayName}`}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] font-bold text-[var(--bento-text)]"
                      >
                        <option value="verified">Verified</option>
                        <option value="pending_review">Pending Review</option>
                        <option value="unverified">Unverified</option>
                        <option value="inactive">Inactive</option>
                        <option value="flagged">Flagged</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="workspace-os-glass rounded-2xl border border-[var(--bento-border)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
            <ListMusic className="w-4 h-4 text-[#FF1E1E]" />
            <span>Discovery Playlists &amp; Disclosure ({playlists.length})</span>
          </div>
          {canMutate && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (plTitle.trim().length < 2) return;
                setPlCreating(true);
                setNotice(null);
                try {
                  await api.adminGrowth.createEditorialPlaylist({
                    title: plTitle.trim(),
                    description: plDesc.trim(),
                    genres: plGenres,
                    externalUrl: plExternalUrl.trim() || undefined,
                  });
                  setPlTitle("");
                  setPlDesc("");
                  setPlGenres("");
                  setPlExternalUrl("");
                  setNotice("Editorial playlist created.");
                  await loadAll();
                } catch (err: any) {
                  setNotice(err?.message || "Failed to create editorial playlist.");
                } finally {
                  setPlCreating(false);
                }
              }}
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
            >
              <input
                type="text"
                required
                value={plTitle}
                onChange={(e) => setPlTitle(e.target.value)}
                placeholder="Playlist title"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={plGenres}
                onChange={(e) => setPlGenres(e.target.value)}
                placeholder="Genres (comma-separated)"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[var(--bento-text)]"
              />
              <input
                type="url"
                value={plExternalUrl}
                onChange={(e) => setPlExternalUrl(e.target.value)}
                placeholder="Official listening URL (https://...)"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[var(--bento-text)] sm:col-span-2"
              />
              <input
                type="text"
                value={plDesc}
                onChange={(e) => setPlDesc(e.target.value)}
                placeholder="Short editorial description"
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[var(--bento-text)]"
              />
              <button
                type="submit"
                disabled={plCreating}
                className="rounded-lg bg-[#FF1E1E] px-3 py-1.5 font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {plCreating ? "Creating…" : "Create Editorial Playlist"}
              </button>
            </form>
          )}
          {playlists.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)]">No discovery playlists created yet.</p>
          ) : (
            <div className="space-y-2">
              {playlists.map((pl) => (
                <div key={pl.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--bento-text)] truncate">{pl.title}</p>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {pl.playlistKind} · {pl.status} {pl.sponsored ? `· Sponsored (${pl.sponsorLabel || "Disclosed"})` : ""}
                    </p>
                  </div>
                  {canMutate && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminGrowth.moderatePlaylist(pl.id, {
                            playlistKind:
                              pl.playlistKind === "keedohub_editorial" ? "artist_curated" : "keedohub_editorial",
                            featured: !pl.featured,
                          });
                          await loadAll();
                        }}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] font-bold text-emerald-400 cursor-pointer"
                      >
                        {pl.playlistKind === "keedohub_editorial" ? "Unmark Editorial" : "Make Editorial"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminGrowth.moderatePlaylist(pl.id, {
                            sponsored: !pl.sponsored,
                            sponsorLabel: !pl.sponsored ? "Sponsored" : "",
                          });
                          await loadAll();
                        }}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] font-bold text-amber-400 cursor-pointer"
                      >
                        {pl.sponsored ? "Unmark Sponsored" : "Flag Sponsored"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminGrowth.moderatePlaylist(pl.id, {
                            status: pl.status === "hidden" ? "active" : "hidden",
                          });
                          await loadAll();
                        }}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2 py-1 text-[11px] font-bold text-rose-400 cursor-pointer"
                      >
                        {pl.status === "hidden" ? "Restore" : "Hide"}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3. Moderation Reports & Policy Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="workspace-os-glass rounded-2xl border border-[var(--bento-border)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
            <Flag className="w-4 h-4 text-rose-400" />
            <span>Scam &amp; Moderation Reports ({reports.length})</span>
          </div>
          {reports.length === 0 ? (
            <p className="text-xs text-[var(--bento-muted)]">No moderation reports in queue.</p>
          ) : (
            <div className="space-y-2">
              {reports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--bento-text)]">
                      {rep.targetType}: {rep.targetTitle || rep.targetId}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-amber-400">{rep.status}</span>
                  </div>
                  <p className="text-[11px] text-[var(--bento-muted)]">{rep.reason}</p>
                  {canMutate && rep.status === "open" && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminGrowth.resolveReport(rep.id, {
                            status: "action_taken",
                            hideTarget: true,
                            resolutionNote: "Target hidden following moderation review.",
                          });
                          await loadAll();
                        }}
                        className="rounded-lg bg-theme-accent px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Hide Target &amp; Resolve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminGrowth.resolveReport(rep.id, {
                            status: "dismissed",
                            resolutionNote: "Reviewed — no violation found.",
                          });
                          await loadAll();
                        }}
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--bento-muted)] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <form onSubmit={handleSaveConfig} className="workspace-os-glass rounded-2xl border border-[var(--bento-border)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--bento-text)]">
            <Settings2 className="w-4 h-4 text-[#FF1E1E]" />
            <span>Fair Starter Quotas &amp; Trust Policies</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-muted)] mb-1">Starter Max Fans</label>
              <input
                type="number"
                min={10}
                disabled={!canMutate}
                value={freeMaxFans}
                onChange={(e) => setFreeMaxFans(e.target.value)}
                className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-muted)] mb-1">Starter Monthly Pitches</label>
              <input
                type="number"
                min={1}
                disabled={!canMutate}
                value={freeMonthlySubmissions}
                onChange={(e) => setFreeMonthlySubmissions(e.target.value)}
                className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-60"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canMutate}
              checked={requireCuratorVerification}
              onChange={(e) => setRequireCuratorVerification(e.target.checked)}
            />
            <span>Require Admin verification before curators review playlist pitches</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--bento-text)] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canMutate}
              checked={autoPublishVerifiedOpportunities}
              onChange={(e) => setAutoPublishVerifiedOpportunities(e.target.checked)}
            />
            <span>Auto-publish verified artist opportunities</span>
          </label>
          {canMutate && (
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent hover:brightness-110 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Save Growth Policies
            </button>
          )}
        </form>
      </div>
    </div>
  );
};

